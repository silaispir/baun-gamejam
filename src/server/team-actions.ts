"use server";
import { z } from "zod";
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { formObj, dateInput } from "@/lib/validators";
import { teamConfigSchema, creativeConfigSchema, parseCfg } from "@/lib/settings";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { generateTeams, type SnapshotTeam, type TeamRole } from "@/server/teams";
import { loadPool, currentSnapshot } from "@/server/team-data";

type R = Promise<ActionResult<unknown>>;
const reasonSchema = z.string().trim().min(5, "Gerekçe en az 5 karakter olmalı.").max(300, "Gerekçe en fazla 300 karakter olabilir.");
const path = (eventId: string) => `/panel/e/${eventId}/takimlar`;

export async function saveTeamConfig(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string(), teamCount: z.coerce.number().int(), programmersPerTeam: z.coerce.number().int(), designersPerTeam: z.coerce.number().int() }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const cfg = teamConfigSchema.parse({ teamCount: d.teamCount, programmersPerTeam: d.programmersPerTeam, designersPerTeam: d.designersPerTeam });
    if (cfg.programmersPerTeam + cfg.designersPerTeam < 1) throw new AppError("Takım başına en az bir üye olmalı.");
    await db.event.update({ where: { id: d.eventId }, data: { teamConfig: JSON.stringify(cfg) } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "TEAM_CONFIG_SAVE", entity: "Event", entityId: d.eventId, data: cfg });
    revalidatePath(path(d.eventId));
    return { ok: true, message: "Takım yapılandırması kaydedildi." };
  });
}

export async function saveCreativeConfig(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const o = formObj(fd);
    const { eventId } = z.object({ eventId: z.string() }).parse(o);
    const ctx = await eventAction(eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const fields = (["CONCEPT", "COLOR", "SENTENCE"] as const).map((kind) => ({
      kind,
      count: z.coerce.number().int().min(0, "Alan sayısı 0-10 arası olmalı.").max(10, "Alan sayısı 0-10 arası olmalı.").parse(o[`count_${kind}`] ?? "0"),
      label: (o[`label_${kind}`] ?? "").trim() || { CONCEPT: "Kavram", COLOR: "Renk", SENTENCE: "Cümle" }[kind],
    })).filter((f) => f.count > 0);
    const deadline = o.deadline ? dateInput.parse(o.deadline).toISOString() : null;
    const cfg = creativeConfigSchema.parse({ fields, deadline });
    await db.event.update({ where: { id: eventId }, data: { creativeConfig: JSON.stringify(cfg) } });
    await audit({ actorId: ctx.user.id, eventId, action: "CREATIVE_CONFIG_SAVE", entity: "Event", entityId: eventId, data: cfg });
    revalidatePath(path(eventId)); revalidatePath(`/panel/e/${eventId}/yaratici`);
    return { ok: true, message: "Yaratıcı girdi ayarları kaydedildi." };
  });
}

/** Önizleme oluştur / yeniden oluştur (her çağrıda yeni seed). Takım YAZILMAZ; yalnızca TeamGeneration (applied=false). */
export async function createPreview(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const { eventId } = z.object({ eventId: z.string() }).parse(formObj(fd));
    const ctx = await eventAction(eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const cfg = parseCfg(teamConfigSchema, ctx.event.teamConfig);
    const pool = await loadPool(eventId);
    const seed = randomInt(1, 2 ** 31 - 1);
    const snapshot = generateTeams(pool.programmers.map((p) => p.id), pool.designers.map((p) => p.id), cfg, seed);
    const g = await db.teamGeneration.create({ data: { eventId, createdById: ctx.user.id, seed, config: JSON.stringify(cfg), snapshot: JSON.stringify(snapshot), applied: false } });
    await audit({ actorId: ctx.user.id, eventId, action: "TEAM_PREVIEW", entity: "TeamGeneration", entityId: g.id, data: { seed } });
    revalidatePath(path(eventId));
    return { ok: true, message: "Önizleme oluşturuldu. İncelemeden sonra uygulayabilirsiniz." };
  });
}

export async function applyGeneration(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string(), generationId: z.string(), reason: z.string().trim().max(300).optional() }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const count = await db.$transaction(async (tx) => {
      const gen = await tx.teamGeneration.findFirst({ where: { id: d.generationId, eventId: d.eventId } });
      if (!gen) throw new AppError("Önizleme bulunamadı.");
      if (gen.applied) throw new AppError("Bu önizleme zaten uygulanmış.");
      const existing = await tx.team.findMany({ where: { eventId: d.eventId }, include: { game: { select: { id: true } } } });
      if (existing.some((t) => t.game)) throw new AppError("Oyun kaydı oluşturulmuş takımlar var; takımlar yeniden oluşturulamaz.");
      if (existing.length > 0 && (d.reason?.length ?? 0) < 5) throw new AppError("Mevcut takımlar silineceği için gerekçe zorunludur (en az 5 karakter).");
      const snapshot = JSON.parse(gen.snapshot) as SnapshotTeam[];
      // Havuz önizlemeden sonra değişmiş olabilir: her üye hâlâ aktif katılımcı ve doğru kategoride mi?
      const pool = await loadPool(d.eventId, tx);
      const okP = new Set(pool.programmers.map((p) => p.id)), okD = new Set(pool.designers.map((p) => p.id));
      for (const t of snapshot) for (const m of t.members) {
        if (!(m.role === "PROGRAMMER" ? okP : okD).has(m.userId)) throw new AppError("Katılımcı havuzu önizlemeden sonra değişti. Lütfen yeniden önizleme oluşturun.");
      }
      const claim = await tx.teamGeneration.updateMany({ where: { id: gen.id, applied: false }, data: { applied: true, reason: d.reason || null } });
      if (claim.count !== 1) throw new AppError("Bu önizleme başka bir işlemle uygulandı.");
      await tx.team.deleteMany({ where: { eventId: d.eventId } });
      for (const t of snapshot) {
        const team = await tx.team.create({ data: { eventId: d.eventId, name: t.name } });
        await tx.teamMember.createMany({ data: t.members.map((m) => ({ teamId: team.id, userId: m.userId, role: m.role })) });
        await tx.notification.createMany({ data: t.members.map((m) => ({ userId: m.userId, title: "Takımınız belirlendi", body: `${ctx.event.name} için ${t.name} takımına yerleştirildiniz.`, link: `/panel/e/${d.eventId}/takim` })) });
      }
      return existing.length;
    }, { timeout: 20000 });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "TEAM_APPLY", entity: "TeamGeneration", entityId: d.generationId, data: { replacedTeams: count, reason: d.reason || null } });
    revalidatePath(path(d.eventId)); revalidatePath(`/panel/e/${d.eventId}/takim`);
    return { ok: true, message: "Takımlar oluşturuldu ve üyelere bildirim gönderildi." };
  });
}

async function recordManual(eventId: string, userId: string, reason: string, tag: string) {
  const snapshot = await currentSnapshot(eventId);
  await db.teamGeneration.create({ data: { eventId, createdById: userId, seed: 0, config: JSON.stringify({ manual: tag }), snapshot: JSON.stringify(snapshot), applied: true, reason: `MANUAL: ${reason}` } });
}

/** Takıma çalışma alanı (salon / laboratuvar / masa) tahsis eder. Aynı alan iki takıma verilemez. */
export async function saveWorkspace(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string(), teamId: z.string(), workspace: z.string().trim().max(80, "Çalışma alanı en fazla 80 karakter olabilir.") }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const team = await db.team.findFirst({ where: { id: d.teamId, eventId: d.eventId } });
    if (!team) throw new AppError("Takım bulunamadı.");
    const ws = d.workspace || null;
    if (ws) {
      const key = ws.toLocaleLowerCase("tr");
      const others = await db.team.findMany({ where: { eventId: d.eventId, id: { not: team.id }, workspace: { not: null } }, select: { name: true, workspace: true } });
      const clash = others.find((o) => o.workspace!.toLocaleLowerCase("tr") === key);
      if (clash) throw new AppError(`Bu çalışma alanı zaten ${clash.name} takımına tahsis edilmiş.`);
    }
    await db.team.update({ where: { id: team.id }, data: { workspace: ws } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "TEAM_WORKSPACE", entity: "Team", entityId: team.id, data: { from: team.workspace, to: ws } });
    if (ws) {
      const members = await db.teamMember.findMany({ where: { teamId: team.id, leftAt: null }, select: { userId: true } });
      await db.notification.createMany({ data: members.map((m) => ({ userId: m.userId, title: "Çalışma alanınız belirlendi", body: `${team.name} takımının çalışma alanı: ${ws}`, link: `/panel/e/${d.eventId}/takim` })) });
    }
    revalidatePath(path(d.eventId));
    return { ok: true, message: ws ? `${team.name} → ${ws}` : "Çalışma alanı kaldırıldı." };
  });
}

/** Üyeyi başka takıma taşı (veya takımsız yedeği yerleştir). Gerekçe zorunlu. */
export async function placeMember(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string(), userId: z.string(), toTeamId: z.string().min(1, "Hedef takımı seçin."), reason: reasonSchema }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const toTeam = await db.team.findFirst({ where: { id: d.toTeamId, eventId: d.eventId } });
    if (!toTeam) throw new AppError("Hedef takım bulunamadı.");
    const pool = await loadPool(d.eventId);
    const role: TeamRole | null = pool.programmers.some((p) => p.id === d.userId) ? "PROGRAMMER" : pool.designers.some((p) => p.id === d.userId) ? "DESIGNER" : null;
    if (!role) throw new AppError("Kullanıcı etkinlikte aktif ve kategorisi belirli bir katılımcı değil.");
    const cur = await db.teamMember.findFirst({ where: { userId: d.userId, leftAt: null, team: { eventId: d.eventId } }, include: { team: true } });
    if (cur?.teamId === toTeam.id) throw new AppError("Üye zaten bu takımda.");
    await db.$transaction(async (tx) => {
      if (cur) {
        const r = await tx.teamMember.updateMany({ where: { id: cur.id, leftAt: null }, data: { teamId: toTeam.id, task: null } });
        if (r.count !== 1) throw new AppError("Üyelik değişmiş; sayfayı yenileyin.");
      } else {
        await tx.teamMember.create({ data: { teamId: toTeam.id, userId: d.userId, role } });
      }
      await tx.notification.create({ data: { userId: d.userId, title: "Takım değişikliği", body: `${toTeam.name} takımına yerleştirildiniz.`, link: `/panel/e/${d.eventId}/takim` } });
    });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "TEAM_MEMBER_MOVE", entity: "TeamMember", entityId: cur?.id ?? null, data: { userId: d.userId, from: cur?.team.name ?? null, to: toTeam.name, reason: d.reason } });
    await recordManual(d.eventId, ctx.user.id, d.reason, "MOVE");
    revalidatePath(path(d.eventId));
    return { ok: true, message: `Üye ${toTeam.name} takımına yerleştirildi.` };
  });
}

/** Katılımcı ayrıldı: üyelik kapanır, PARTICIPANT rolü pasifleşir → takım kaynaklarına erişim otomatik kesilir. */
export async function memberLeft(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string(), memberId: z.string(), reason: reasonSchema }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    const m = await db.teamMember.findFirst({ where: { id: d.memberId, leftAt: null, team: { eventId: d.eventId } }, include: { team: true } });
    if (!m) throw new AppError("Aktif üye bulunamadı.");
    await db.$transaction(async (tx) => {
      const r = await tx.teamMember.updateMany({ where: { id: m.id, leftAt: null }, data: { leftAt: new Date() } });
      if (r.count !== 1) throw new AppError("Üye zaten ayrılmış.");
      await tx.eventRole.updateMany({ where: { eventId: d.eventId, userId: m.userId, role: "PARTICIPANT" }, data: { active: false } });
      await tx.teamTask.updateMany({ where: { teamId: m.teamId, assigneeId: m.userId, status: { not: "DONE" } }, data: { assigneeId: null } });
      const rest = await tx.teamMember.findMany({ where: { teamId: m.teamId, leftAt: null }, select: { userId: true } });
      await tx.notification.createMany({ data: [
        { userId: m.userId, title: "Etkinlikten ayrıldınız", body: `${ctx.event.name} etkinliğindeki katılımınız sonlandırıldı.`, link: null },
        ...rest.map((x) => ({ userId: x.userId, title: "Takım üyesi ayrıldı", body: `${m.team.name} takımından bir üye ayrıldı.`, link: `/panel/e/${d.eventId}/takim` })),
      ] });
    });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "TEAM_MEMBER_LEFT", entity: "TeamMember", entityId: m.id, data: { userId: m.userId, team: m.team.name, reason: d.reason } });
    await recordManual(d.eventId, ctx.user.id, d.reason, "LEFT");
    revalidatePath(path(d.eventId));
    return { ok: true, message: "Üye ayrıldı olarak işaretlendi. Boşluğu doldurma önerilerini inceleyin." };
  });
}
