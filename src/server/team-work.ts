"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { requireTeamAccess } from "@/lib/authz";
import { formObj } from "@/lib/validators";
import { saveUpload, fileUrl } from "@/lib/files";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";

type R = Promise<ActionResult<unknown>>;
const ids = z.object({ eventId: z.string().min(1), teamId: z.string().min(1) });

/** Ortak koruma: PARTICIPANT rolü + takımın aktif üyesi + takım bu etkinliğe ait + arşivlenmemiş. */
async function guard(eventId: string, teamId: string) {
  const ctx = await eventAction(eventId, ["PARTICIPANT"]);
  assertNotArchived(ctx.event);
  const { team, isMember, user } = await requireTeamAccess(teamId);
  if (!isMember || team.eventId !== eventId) throw new AppError("Bu takımda değişiklik yapamazsınız.", 403);
  return { ctx, team, user };
}
const refresh = (eventId: string) => revalidatePath(`/panel/e/${eventId}/takim`);
const GITHUB_REPO = /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}\/?$/;

export async function updateTeamProfile(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = ids.extend({
      name: z.string().trim().min(2, "Takım adı en az 2 karakter olmalı.").max(40, "Takım adı en fazla 40 karakter olabilir."),
      profile: z.string().trim().max(1000, "Profil en fazla 1000 karakter olabilir.").optional(),
      repoUrl: z.string().trim().max(200).optional(),
    }).parse(formObj(fd));
    const { team, user } = await guard(d.eventId, d.teamId);
    if (d.repoUrl && !GITHUB_REPO.test(d.repoUrl)) throw new AppError("GitHub repo adresi https://github.com/kullanici/depo biçiminde olmalı.");
    await db.team.update({ where: { id: team.id }, data: { name: d.name, profile: d.profile || null, repoUrl: d.repoUrl ? d.repoUrl.replace(/\/$/, "") : null } });
    await audit({ actorId: user.id, eventId: d.eventId, action: "TEAM_PROFILE_UPDATE", entity: "Team", entityId: team.id });
    refresh(d.eventId);
    return { ok: true, message: "Takım bilgileri kaydedildi." };
  });
}

export async function uploadTeamLogo(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = ids.parse(formObj(fd));
    const { team, user } = await guard(d.eventId, d.teamId);
    const file = fd.get("logo");
    if (!(file instanceof File)) throw new AppError("Dosya seçilmedi.");
    const f = await saveUpload(file, "IMAGE", user.id);
    await db.team.update({ where: { id: team.id }, data: { logoUrl: fileUrl(f.id) } });
    await audit({ actorId: user.id, eventId: d.eventId, action: "TEAM_LOGO_UPDATE", entity: "Team", entityId: team.id });
    refresh(d.eventId);
    return { ok: true, message: "Logo güncellendi." };
  });
}

export async function setMemberTask(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = ids.extend({ memberId: z.string(), task: z.string().trim().max(80, "Görev en fazla 80 karakter olabilir.").optional() }).parse(formObj(fd));
    const { team } = await guard(d.eventId, d.teamId);
    const r = await db.teamMember.updateMany({ where: { id: d.memberId, teamId: team.id, leftAt: null }, data: { task: d.task || null } });
    if (r.count !== 1) throw new AppError("Üye bulunamadı.");
    refresh(d.eventId);
    return { ok: true, message: "Görev kaydedildi." };
  });
}

async function assertAssignee(teamId: string, assigneeId: string | undefined) {
  if (!assigneeId) return null;
  const m = await db.teamMember.findFirst({ where: { teamId, userId: assigneeId, leftAt: null } });
  if (!m) throw new AppError("Atanan kişi takımın aktif üyesi değil.");
  return assigneeId;
}

export async function createTeamTask(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = ids.extend({ title: z.string().trim().min(2, "Görev başlığı en az 2 karakter olmalı.").max(120, "Görev başlığı en fazla 120 karakter olabilir."), assigneeId: z.string().optional() }).parse(formObj(fd));
    const { team } = await guard(d.eventId, d.teamId);
    const assigneeId = await assertAssignee(team.id, d.assigneeId);
    if ((await db.teamTask.count({ where: { teamId: team.id } })) >= 200) throw new AppError("Görev sınırına ulaşıldı.");
    await db.teamTask.create({ data: { teamId: team.id, title: d.title, assigneeId } });
    refresh(d.eventId);
    return { ok: true, message: "Görev eklendi." };
  });
}

export async function updateTeamTask(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = ids.extend({ taskId: z.string(), status: z.enum(["TODO", "DOING", "DONE"]), assigneeId: z.string().optional() }).parse(formObj(fd));
    const { team } = await guard(d.eventId, d.teamId);
    const assigneeId = await assertAssignee(team.id, d.assigneeId);
    const r = await db.teamTask.updateMany({ where: { id: d.taskId, teamId: team.id }, data: { status: d.status, assigneeId } });
    if (r.count !== 1) throw new AppError("Görev bulunamadı.");
    refresh(d.eventId);
    return { ok: true };
  });
}

export async function deleteTeamTask(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = ids.extend({ taskId: z.string() }).parse(formObj(fd));
    const { team } = await guard(d.eventId, d.teamId);
    const r = await db.teamTask.deleteMany({ where: { id: d.taskId, teamId: team.id } });
    if (r.count !== 1) throw new AppError("Görev bulunamadı.");
    refresh(d.eventId);
    return { ok: true };
  });
}

export async function createDevlog(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = ids.extend({
      title: z.string().trim().min(3, "Başlık en az 3 karakter olmalı.").max(120, "Başlık en fazla 120 karakter olabilir."),
      body: z.string().trim().min(10, "Metin en az 10 karakter olmalı.").max(5000, "Metin en fazla 5000 karakter olabilir."),
    }).parse(formObj(fd));
    const { team, user } = await guard(d.eventId, d.teamId);
    await db.devlog.create({ data: { teamId: team.id, authorId: user.id, title: d.title, body: d.body } });
    refresh(d.eventId);
    return { ok: true, message: "Devlog yayınlandı." };
  });
}

export async function deleteDevlog(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = ids.extend({ devlogId: z.string() }).parse(formObj(fd));
    const { team, user } = await guard(d.eventId, d.teamId);
    const r = await db.devlog.deleteMany({ where: { id: d.devlogId, teamId: team.id, authorId: user.id } });
    if (r.count !== 1) throw new AppError("Yalnızca kendi devlog yazınızı silebilirsiniz.");
    refresh(d.eventId);
    return { ok: true };
  });
}
