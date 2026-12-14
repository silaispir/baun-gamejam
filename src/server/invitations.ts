import "server-only";
// NOT: Bu dosya bilerek "use server" DEĞİLDİR — buradaki işlevler istemciden çağrılamaz;
// yalnızca yetkisi doğrulanmış server action'lar (selection.ts) tarafından kullanılır.
import { db } from "@/lib/db";
import { AppError, NotFoundError } from "@/lib/errors";
import { queueEmail, kickOutbox } from "@/lib/mail";
import { audit } from "@/lib/audit";
import { fmtDateTime } from "@/lib/format";
import { parseCfg, selectionConfigSchema } from "@/lib/settings";
import { autoCriterionValue, appliesTo } from "@/server/auto-score";

const APP_URL = () => process.env.APP_URL ?? "http://localhost:3000";
type Category = "PROGRAMMER" | "DESIGNER";

type DbLike = Pick<typeof db, "application">;
const quotaOf = (e: { programmerQuota: number; designerQuota: number }, c: string) => (c === "PROGRAMMER" ? e.programmerQuota : e.designerQuota);

/** Kontenjanı dolduran başvurular: ACCEPTED ve daveti reddedilmemiş/süresi dolmamış. */
export function countOccupied(client: DbLike, eventId: string, category: string) {
  return client.application.count({
    where: { eventId, category, status: "ACCEPTED", OR: [{ invitation: { is: null } }, { invitation: { is: { status: { notIn: ["DECLINED", "EXPIRED"] } } } }] },
  });
}

/**
 * KABUL. Kontenjan kontrolü + durum güncellemesi + davet + e-posta (outbox) + bildirim TEK transaction'da.
 * Eşzamanlılık: transaction başında etkinlik satırı yazma kilidiyle serileştirilir; ayrıca güncellemeden sonra
 * tekrar sayım yapılır ve kota aşıldıysa rollback edilir. SMTP hatası kaydı geri almaz (outbox deseni).
 */
export async function acceptApplication(appId: string, actorId: string | null, reason?: string | null, expectEventId?: string) {
  const result = await db.$transaction(async (tx) => {
    const pre = await tx.application.findUnique({ where: { id: appId }, select: { eventId: true } });
    if (!pre || (expectEventId && pre.eventId !== expectEventId)) throw new NotFoundError("Başvuru bulunamadı.");
    // Kilit: aynı etkinlik için eşzamanlı kabulleri sıraya sokar (SQLite'ta DB yazma kilidi, PostgreSQL'de satır kilidi).
    await tx.event.update({ where: { id: pre.eventId }, data: { programmerQuota: { increment: 0 } } });
    const event = await tx.event.findUniqueOrThrow({ where: { id: pre.eventId } });
    if (event.status === "ARCHIVED") throw new AppError("Arşivlenmiş etkinlikte işlem yapılamaz.");
    const app = await tx.application.findUniqueOrThrow({ where: { id: appId } });
    if (!["SUBMITTED", "WAITLIST"].includes(app.status)) throw new AppError("Bu başvuru kabul edilemez (durumu uygun değil).");
    const quota = quotaOf(event, app.category);
    if ((await countOccupied(tx, event.id, app.category)) >= quota) throw new AppError("Kontenjan dolu");
    const upd = await tx.application.updateMany({
      where: { id: appId, status: { in: ["SUBMITTED", "WAITLIST"] } },
      data: { status: "ACCEPTED", decidedById: actorId, decidedAt: new Date(), manualReason: reason ?? app.manualReason },
    });
    if (upd.count !== 1) throw new AppError("Başvuru durumu değişmiş; sayfayı yenileyip tekrar deneyin.");
    if ((await countOccupied(tx, event.id, app.category)) > quota) throw new AppError("Kontenjan dolu");

    const deadline = new Date(Date.now() + event.confirmDeadlineDays * 864e5);
    await tx.invitation.upsert({
      where: { applicationId: appId },
      create: { applicationId: appId, deadline, status: "PENDING" },
      update: { deadline, status: "PENDING", respondedAt: null },
    });
    await queueEmail({
      to: app.email, template: "ACCEPTED", eventId: event.id,
      vars: { name: app.fullName, event: event.name, link: `${APP_URL()}/panel/basvurularim`, deadline: fmtDateTime(deadline) },
      fallbackSubject: "{{event}} — Başvurunuz kabul edildi",
      fallbackBody: "Merhaba {{name}},\n\n{{event}} etkinliğine başvurunuz kabul edildi. Katılımınızı {{deadline}} tarihine kadar aşağıdaki bağlantıdan onaylamanız gerekir:\n{{link}}\n\nSüre içinde onaylamazsanız hakkınız yedek adaylara devredilir.",
    }, tx);
    await tx.notification.create({
      data: { userId: app.userId, title: "Başvurunuz kabul edildi", body: `${event.name} için katılımınızı ${fmtDateTime(deadline)} tarihine kadar onaylayın.`, link: "/panel/basvurularim" },
    });
    return { eventId: event.id, category: app.category, deadline };
  });
  kickOutbox();
  await audit({ actorId, eventId: result.eventId, action: "APPLICATION_ACCEPTED", entity: "Application", entityId: appId, data: { category: result.category, manual: !!reason } });
  return result;
}

/** Yedek listesine alır veya reddeder (yalnızca SUBMITTED/WAITLIST). E-posta aynı transaction'da kuyruğa yazılır. */
export async function decideApplication(appId: string, actorId: string, decision: "WAITLIST" | "REJECTED", reason?: string | null, expectEventId?: string) {
  const from = decision === "WAITLIST" ? ["SUBMITTED"] : ["SUBMITTED", "WAITLIST"];
  const eventId = await db.$transaction(async (tx) => {
    const app = await tx.application.findUnique({ where: { id: appId }, include: { event: { select: { id: true, name: true, status: true } } } });
    if (!app || (expectEventId && app.eventId !== expectEventId)) throw new NotFoundError("Başvuru bulunamadı.");
    if (app.event.status === "ARCHIVED") throw new AppError("Arşivlenmiş etkinlikte işlem yapılamaz.");
    const upd = await tx.application.updateMany({
      where: { id: appId, status: { in: from } },
      data: { status: decision, decidedById: actorId, decidedAt: new Date(), manualReason: reason ?? app.manualReason },
    });
    if (upd.count !== 1) throw new AppError("Başvuru durumu bu işlem için uygun değil.");
    const isWait = decision === "WAITLIST";
    await queueEmail({
      to: app.email, template: decision, eventId: app.eventId,
      vars: { name: app.fullName, event: app.event.name, link: `${APP_URL()}/panel/basvurularim` },
      fallbackSubject: isWait ? "{{event}} — Yedek listesindesiniz" : "{{event}} — Başvuru sonucunuz",
      fallbackBody: isWait
        ? "Merhaba {{name}},\n\n{{event}} etkinliği için başvurunuz yedek listesine alındı. Boş kontenjan oluşursa size e-posta ile bildirilecektir.\n{{link}}"
        : "Merhaba {{name}},\n\n{{event}} etkinliğine gösterdiğiniz ilgi için teşekkür ederiz. Maalesef bu dönem başvurunuz kabul edilememiştir. Gelecek etkinliklerde görüşmek dileğiyle.\n{{link}}",
    }, tx);
    await tx.notification.create({
      data: { userId: app.userId, title: isWait ? "Yedek listesine alındınız" : "Başvuru sonucunuz açıklandı", body: `${app.event.name} başvuru sonucunuzu görüntüleyin.`, link: "/panel/basvurularim" },
    });
    return app.eventId;
  });
  kickOutbox();
  await audit({ actorId, eventId, action: decision === "WAITLIST" ? "APPLICATION_WAITLISTED" : "APPLICATION_REJECTED", entity: "Application", entityId: appId, data: { manual: !!reason } });
}

/** Süresi geçmiş PENDING davetleri EXPIRED yapar, başvuruyu WITHDRAWN'a çeker. İşlenen sayıyı döner. */
export async function expireInvitations(eventId: string) {
  const now = new Date();
  const due = await db.invitation.findMany({ where: { status: "PENDING", deadline: { lt: now }, application: { eventId } }, select: { id: true, applicationId: true, application: { select: { userId: true } } } });
  let n = 0;
  for (const inv of due) {
    const ok = await db.$transaction(async (tx) => {
      const r = await tx.invitation.updateMany({ where: { id: inv.id, status: "PENDING", deadline: { lt: now } }, data: { status: "EXPIRED", respondedAt: now } });
      if (r.count !== 1) return false;
      await tx.application.updateMany({ where: { id: inv.applicationId, status: "ACCEPTED" }, data: { status: "WITHDRAWN" } });
      await tx.notification.create({ data: { userId: inv.application.userId, title: "Katılım onay süresi doldu", body: "Süresi içinde onaylamadığınız için kontenjan hakkınız sona erdi.", link: "/panel/basvurularim" } });
      return true;
    });
    if (ok) {
      n++;
      await audit({ eventId, action: "INVITATION_EXPIRED", entity: "Invitation", entityId: inv.id });
    }
  }
  return n;
}

/** Boş kontenjan varsa en yüksek puanlı yedeği davet eder. Davet edilen başvuru kimliğini döner. actorId null: zamanlanmış iş (sistem). */
export async function inviteNextFromWaitlist(eventId: string, category: Category, actorId: string | null) {
  const event = await db.event.findUnique({ where: { id: eventId } });
  if (!event) throw new NotFoundError("Etkinlik bulunamadı.");
  if ((await countOccupied(db, eventId, category)) >= quotaOf(event, category)) throw new AppError("Bu kategoride boş kontenjan yok.");
  const list = await db.application.findMany({ where: { eventId, category, status: "WAITLIST" }, select: { id: true, computedScore: true, gpa: true, createdAt: true } });
  list.sort((a, b) => (b.computedScore ?? -1) - (a.computedScore ?? -1) || b.gpa - a.gpa || a.createdAt.getTime() - b.createdAt.getTime());
  if (list.length === 0) throw new AppError("Yedek listesinde başvuru yok.");
  let lastErr: unknown = null;
  for (const c of list) {
    try {
      await acceptApplication(c.id, actorId, "Yedek listesinden otomatik davet", eventId);
      return c.id;
    } catch (e) {
      lastErr = e;
      if (e instanceof AppError && e.message === "Kontenjan dolu") break;
    }
  }
  throw lastErr instanceof AppError ? lastErr : new AppError("Davet gönderilemedi.");
}

// ───────────────────────── Puanlama / sıralama ─────────────────────────

export type RankRow = {
  id: string; fullName: string; studentNo: string; classYear: number; gpa: number; category: string; status: string;
  previouslyRejected: boolean; studentVerified: boolean; manualReason: string | null; computedScore: number | null;
  base: number; bonus: number; total: number; scoredCount: number; manualCount: number; rank: number; suggestion: "ASIL" | "YEDEK" | null;
  parts: { name: string; value: number | null; weight: number; auto: boolean }[]; hasGithub: boolean;
  invitationStatus: string | null;
};

/** Skor: her kriter için organizatör ortalaması → (avg-min)/(max-min)*100, ağırlıklı ortalama + öncelik/ret bonusları. */
export async function computeRanking(eventId: string) {
  const event = await db.event.findUnique({ where: { id: eventId } });
  if (!event) throw new NotFoundError("Etkinlik bulunamadı.");
  const cfg = parseCfg(selectionConfigSchema, event.selectionConfig);
  const criteria = await db.criterion.findMany({ where: { eventId, scope: "SELECTION" }, orderBy: [{ order: "asc" }, { name: "asc" }] });
  const apps = await db.application.findMany({
    where: { eventId, status: { in: ["SUBMITTED", "WAITLIST", "ACCEPTED", "REJECTED"] } },
    select: {
      id: true, fullName: true, studentNo: true, classYear: true, gpa: true, category: true, status: true, previouslyRejected: true, studentVerified: true,
      manualReason: true, computedScore: true, createdAt: true, github: true, githubSummary: true, transcriptData: true, scores: { select: { criterionId: true, score: true } }, invitation: { select: { status: true } },
    },
  });
  const rows = apps.map((a) => {
    // Kriter kategoriye özel olabilir (örn. "Programlama dersleri" yalnızca programcı adaylarına uygulanır)
    const crit = criteria.filter((c) => appliesTo(c, a.category));
    const wsum = crit.reduce((s, c) => s + c.weight, 0);
    const manualCriteria = crit.filter((c) => c.source === "MANUAL");
    let acc = 0;
    const parts: RankRow["parts"] = [];
    for (const c of crit) {
      // Otomatik kriterler (GitHub/GNO) sistemce 0-100 hesaplanır; manuel kriterlerde organizatörlerin bağımsız puanlarının ortalaması normalize edilir
      let v: number | null = autoCriterionValue(c.source, a);
      if (v === null) {
        const sc = a.scores.filter((s) => s.criterionId === c.id);
        const range = c.maxScore - c.minScore;
        if (sc.length && range > 0) {
          const avg = sc.reduce((s, x) => s + x.score, 0) / sc.length;
          v = Math.max(0, Math.min(100, ((avg - c.minScore) / range) * 100));
        }
      }
      if (v !== null) acc += c.weight * v;
      parts.push({ name: c.name, value: v === null ? null : Math.round(v * 10) / 10, weight: c.weight, auto: c.source !== "MANUAL" });
    }
    const base = wsum > 0 ? acc / wsum : 0;
    const bonus = (cfg.priorityYears.includes(a.classYear) ? cfg.priorityBonus : 0) + (a.previouslyRejected ? cfg.rejectedBonus : 0);
    const total = Math.round((base + bonus) * 100) / 100;
    const scoredCount = manualCriteria.filter((c) => a.scores.some((s) => s.criterionId === c.id)).length;
    return { a, base: Math.round(base * 100) / 100, bonus, total, scoredCount, manualCount: manualCriteria.length, parts };
  });
  const out: RankRow[] = [];
  const quotas: Record<string, { quota: number; occupied: number; free: number }> = {};
  for (const cat of ["PROGRAMMER", "DESIGNER"] as const) {
    const occupied = await countOccupied(db, eventId, cat);
    const quota = quotaOf(event, cat);
    const free = Math.max(0, quota - occupied);
    quotas[cat] = { quota, occupied, free };
    const list = rows.filter((r) => r.a.category === cat).sort((x, y) => {
      const rejX = x.a.status === "REJECTED" ? 1 : 0, rejY = y.a.status === "REJECTED" ? 1 : 0;
      return rejX - rejY || y.total - x.total || y.a.gpa - x.a.gpa || x.a.createdAt.getTime() - y.a.createdAt.getTime();
    });
    let k = 0;
    list.forEach((r, i) => {
      let suggestion: RankRow["suggestion"] = null;
      if (r.a.status === "SUBMITTED" || r.a.status === "WAITLIST") suggestion = k++ < free ? "ASIL" : "YEDEK";
      out.push({
        id: r.a.id, fullName: r.a.fullName, studentNo: r.a.studentNo, classYear: r.a.classYear, gpa: r.a.gpa, category: cat, status: r.a.status,
        previouslyRejected: r.a.previouslyRejected, studentVerified: r.a.studentVerified, manualReason: r.a.manualReason, computedScore: r.a.computedScore,
        base: r.base, bonus: r.bonus, total: r.total, scoredCount: r.scoredCount, manualCount: r.manualCount, parts: r.parts, hasGithub: !!r.a.github, rank: i + 1, suggestion, invitationStatus: r.a.invitation?.status ?? null,
      });
    });
  }
  return { event, cfg, criteria, rows: out, quotas };
}
