"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { rm } from "node:fs/promises";
import path from "node:path";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { activeTeamOf } from "@/lib/authz";
import { formObj, optionalUrl } from "@/lib/validators";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { saveUpload, readStored, fileUrl, STORAGE_ROOT } from "@/lib/files";
import { extractHtml5, removeExtracted } from "@/lib/game-sandbox";
import { randomToken } from "@/lib/crypto";
import { rateLimit } from "@/lib/ratelimit";
import { slugify } from "@/lib/format";
import { deadlineOf, isPastDeadline, parseShots } from "./game-utils";

type Ctx = Awaited<ReturnType<typeof eventAction>>;

/** Katılımcının takımı + kilit kontrolü. Organizatör/admin son tarih kilidinden muaf. */
async function participantGuard(eventId: string, opts: { requireGame?: boolean } = {}) {
  const ctx: Ctx = await eventAction(eventId, ["PARTICIPANT"]);
  assertNotArchived(ctx.event);
  const team = await activeTeamOf(ctx.user.id, eventId);
  if (!team) throw new AppError("Oyun teslimi için bir takımın aktif üyesi olmalısınız.");
  const privileged = ctx.admin || ctx.roles.includes("ORGANIZER");
  if (!privileged && isPastDeadline(ctx.event)) {
    throw new AppError("Teslim süresi doldu; artık değişiklik yapılamaz.", 403);
  }
  const game = await db.game.findUnique({ where: { teamId: team.id } });
  if (opts.requireGame && !game) throw new AppError("Önce oyun bilgilerini kaydedin.");
  return { ctx, team, game, privileged };
}

async function uniqueSlug(title: string) {
  const base = slugify(title) || "oyun";
  for (let i = 0; i < 20; i++) {
    const cand = i === 0 ? base : i < 10 ? `${base}-${i + 1}` : `${base}-${randomToken(3).toLowerCase().replace(/[^a-z0-9]/g, "x")}`;
    if (!(await db.game.findUnique({ where: { slug: cand }, select: { id: true } }))) return cand;
  }
  return `${base}-${randomToken(6).toLowerCase().replace(/[^a-z0-9]/g, "x")}`;
}

const infoSchema = z.object({
  eventId: z.string().min(1),
  title: z.string().trim().min(2, "Oyun adı en az 2 karakter olmalı.").max(80),
  description: z.string().trim().min(20, "Açıklama en az 20 karakter olmalı.").max(4000),
  genre: z.string().trim().min(2, "Tür gerekli.").max(40),
  engine: z.string().trim().min(2, "Oyun motoru gerekli.").max(40),
  technologies: z.string().trim().max(300).default(""),
  videoUrl: optionalUrl,
  repoUrl: optionalUrl,
  downloadUrl: optionalUrl,
  instructions: z.string().trim().max(3000).default(""),
});

function isFile(v: FormDataEntryValue | null): v is File {
  return !!v && typeof v !== "string" && (v as File).size > 0;
}

export async function saveGameInfo(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const d = infoSchema.parse(formObj(fd));
    const { ctx, team, game } = await participantGuard(d.eventId);
    await rateLimit(`game-info:${ctx.user.id}`, 60, 3600);

    const cover = fd.get("cover");
    let coverUrl = game?.coverUrl ?? null;
    if (fd.get("removeCover") === "1") coverUrl = null;
    if (isFile(cover)) coverUrl = fileUrl((await saveUpload(cover, "IMAGE", ctx.user.id)).id);

    let shots = parseShots(game?.screenshots);
    const remove = new Set(fd.getAll("removeShot").map(String));
    shots = shots.filter((s) => !remove.has(s));
    const newShots = fd.getAll("screenshots").filter(isFile);
    if (shots.length + newShots.length > 6) throw new AppError(`En fazla 6 ekran görüntüsü yükleyebilirsiniz (şu an ${shots.length}).`);
    for (const f of newShots) shots.push(fileUrl((await saveUpload(f, "IMAGE", ctx.user.id)).id));

    const data = {
      title: d.title, description: d.description, genre: d.genre, engine: d.engine, technologies: d.technologies,
      videoUrl: d.videoUrl, repoUrl: d.repoUrl, downloadUrl: d.downloadUrl, instructions: d.instructions,
      coverUrl, screenshots: JSON.stringify(shots),
    };
    let id: string;
    if (game) {
      await db.game.update({ where: { id: game.id }, data });
      id = game.id;
    } else {
      const slug = await uniqueSlug(d.title);
      id = (await db.game.create({ data: { ...data, slug, eventId: d.eventId, teamId: team.id } })).id;
    }
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: game ? "GAME_UPDATE" : "GAME_CREATE", entity: "Game", entityId: id });
    revalidatePath(`/panel/e/${d.eventId}/oyun`);
    revalidatePath("/oyunlar");
    return { ok: true, message: "Oyun bilgileri kaydedildi." };
  });
}

export async function saveMemberTasks(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const { eventId } = z.object({ eventId: z.string().min(1) }).parse(formObj(fd));
    const { ctx, team } = await participantGuard(eventId);
    const members = await db.teamMember.findMany({ where: { teamId: team.id, leftAt: null } });
    const raw = formObj(fd);
    await db.$transaction(
      members.flatMap((m) => {
        const key = `task_${m.id}`;
        if (!(key in raw)) return [];
        const task = z.string().trim().max(80, "Görev en fazla 80 karakter olabilir.").parse(raw[key]);
        return [db.teamMember.update({ where: { id: m.id }, data: { task: task || null } })];
      }),
    );
    await audit({ actorId: ctx.user.id, eventId, action: "TEAM_TASKS_UPDATE", entity: "Team", entityId: team.id });
    revalidatePath(`/panel/e/${eventId}/oyun`);
    return { ok: true, message: "Görevler kaydedildi." };
  });
}

export async function uploadSubmission(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), note: z.string().trim().max(500).optional() }).parse(formObj(fd));
    const { ctx, game } = await participantGuard(d.eventId, { requireGame: true });
    await rateLimit(`game-upload:${ctx.user.id}`, 20, 3600);
    const file = fd.get("file");
    if (!isFile(file)) throw new AppError("ZIP dosyası seçin.");

    const stored = await saveUpload(file, "GAME", ctx.user.id);
    const dirId = `s${randomToken(12).replace(/[^A-Za-z0-9]/g, "x")}`;
    let html5 = false;
    try {
      html5 = await extractHtml5(await readStored(stored), dirId);
    } catch (e) {
      await db.storedFile.delete({ where: { id: stored.id } }).catch(() => {});
      await rm(path.join(STORAGE_ROOT, "public", stored.storageKey), { force: true }).catch(() => {});
      throw e;
    }
    try {
      const sub = await db.$transaction(async (tx) => {
        const max = await tx.gameSubmission.aggregate({ where: { gameId: game!.id }, _max: { version: true } });
        return tx.gameSubmission.create({
          data: { id: dirId, gameId: game!.id, version: (max._max.version ?? 0) + 1, fileId: stored.id, html5Dir: html5 ? dirId : null, note: d.note || null, createdById: ctx.user.id },
        });
      });
      await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "GAME_SUBMISSION", entity: "GameSubmission", entityId: sub.id, data: { version: sub.version, html5 } });
      revalidatePath(`/panel/e/${d.eventId}/oyun`);
      return { ok: true, message: `Sürüm ${sub.version} yüklendi${html5 ? " (tarayıcıda oynanabilir HTML5 paketi algılandı)." : "."}` };
    } catch (e) {
      await removeExtracted(dirId);
      throw e;
    }
  });
}

export async function setFinalVersion(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), version: z.coerce.number().int().min(1) }).parse(formObj(fd));
    const { ctx, game } = await participantGuard(d.eventId, { requireGame: true });
    const sub = await db.gameSubmission.findUnique({ where: { gameId_version: { gameId: game!.id, version: d.version } } });
    if (!sub) throw new AppError("Sürüm bulunamadı.");
    await db.game.update({ where: { id: game!.id }, data: { finalVersion: d.version } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "GAME_FINALIZE", entity: "Game", entityId: game!.id, data: { version: d.version, deadline: deadlineOf(ctx.event) } });
    revalidatePath(`/panel/e/${d.eventId}/oyun`);
    return { ok: true, message: `Sürüm ${d.version} jüriye sunulacak kesin sürüm olarak belirlendi.` };
  });
}
