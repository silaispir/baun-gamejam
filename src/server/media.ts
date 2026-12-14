"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { formObj } from "@/lib/validators";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { saveUpload, fileUrl, deleteStored } from "@/lib/files";
import { rateLimit } from "@/lib/ratelimit";

const ALL_ROLES = ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"] as const;
type R = Promise<ActionResult<unknown>>;
const path = (eventId: string) => `/panel/e/${eventId}/medya`;

/** Gönderi bu etkinliğe ait ve (organizatör değilse) görünür olmalı. */
async function loadPost(eventId: string, postId: string, isOrganizer: boolean) {
  const p = await db.mediaPost.findFirst({ where: { id: postId, eventId } });
  if (!p || (p.status === "HIDDEN" && !isOrganizer)) throw new AppError("Gönderi bulunamadı.", 404);
  return p;
}

export async function uploadMedia(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({
      eventId: z.string().min(1),
      caption: z.string().trim().max(500, "Açıklama en fazla 500 karakter.").default(""),
      visibility: z.enum(["PUBLIC", "EVENT"]),
      albumId: z.string().optional(),
    }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ALL_ROLES);
    assertNotArchived(ctx.event);
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new AppError("Bir fotoğraf veya video seçin.");
    await rateLimit(`media-upload:${ctx.user.id}`, 30, 3600);
    if (d.albumId) {
      const al = await db.album.findFirst({ where: { id: d.albumId, eventId: d.eventId }, select: { id: true } });
      if (!al) throw new AppError("Albüm bulunamadı.");
    }
    // Etiketler: yalnızca bu etkinliğin üyeleri ve takımları; etiket adı sunucuda DB'den çözülür (istemciye güvenilmez).
    const raw = fd.getAll("tags").filter((x): x is string => typeof x === "string").slice(0, 20);
    const userIds = raw.filter((t) => t.startsWith("user:")).map((t) => t.slice(5));
    const teamIds = raw.filter((t) => t.startsWith("team:")).map((t) => t.slice(5));
    const [users, teams] = await Promise.all([
      userIds.length ? db.eventRole.findMany({ where: { eventId: d.eventId, active: true, userId: { in: userIds } }, select: { user: { select: { id: true, name: true } } } }) : [],
      teamIds.length ? db.team.findMany({ where: { eventId: d.eventId, id: { in: teamIds } }, select: { id: true, name: true } }) : [],
    ]);
    const seen = new Set<string>();
    const tags: { type: "user" | "team"; id: string; label: string }[] = [];
    for (const u of users) if (!seen.has(u.user.id)) { seen.add(u.user.id); tags.push({ type: "user", id: u.user.id, label: u.user.name }); }
    for (const t of teams) tags.push({ type: "team", id: t.id, label: t.name });

    const stored = await saveUpload(file, "MEDIA", ctx.user.id);
    const post = await db.mediaPost.create({
      data: {
        eventId: d.eventId, authorId: ctx.user.id, fileId: stored.id, url: fileUrl(stored.id),
        mediaType: stored.mime.startsWith("video/") ? "VIDEO" : "IMAGE",
        caption: d.caption, tags: JSON.stringify(tags), visibility: d.visibility, albumId: d.albumId || null,
      },
    });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "MEDIA_UPLOAD", entity: "MediaPost", entityId: post.id, data: { visibility: d.visibility } });
    revalidatePath(path(d.eventId));
    return { ok: true, message: "Paylaşıldı." };
  });
}

export async function toggleLike(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), postId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ALL_ROLES);
    await loadPost(d.eventId, d.postId, ctx.is("ORGANIZER"));
    const del = await db.mediaLike.deleteMany({ where: { postId: d.postId, userId: ctx.user.id } });
    if (del.count === 0) await db.mediaLike.create({ data: { postId: d.postId, userId: ctx.user.id } }); // unique: eş zamanlı çift beğeni engellenir
    revalidatePath(path(d.eventId));
    return { ok: true };
  });
}

export async function addComment(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), postId: z.string().min(1), body: z.string().trim().min(1, "Yorum boş olamaz.").max(500, "Yorum en fazla 500 karakter.") }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ALL_ROLES);
    assertNotArchived(ctx.event);
    await loadPost(d.eventId, d.postId, ctx.is("ORGANIZER"));
    await rateLimit(`media-comment:${ctx.user.id}`, 30, 600);
    await db.mediaComment.create({ data: { postId: d.postId, userId: ctx.user.id, body: d.body } });
    revalidatePath(path(d.eventId));
    return { ok: true, message: "Yorum eklendi." };
  });
}

export async function deleteComment(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), id: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ALL_ROLES);
    const c = await db.mediaComment.findFirst({ where: { id: d.id, post: { eventId: d.eventId } } });
    if (!c) throw new AppError("Yorum bulunamadı.");
    if (c.userId !== ctx.user.id && !ctx.is("ORGANIZER")) throw new AppError("Bu yorumu silemezsiniz.", 403);
    await db.mediaComment.delete({ where: { id: c.id } });
    revalidatePath(path(d.eventId));
    return { ok: true };
  });
}

export async function reportPost(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), postId: z.string().min(1), reason: z.string().trim().min(3, "Lütfen kısa bir gerekçe yazın.").max(300) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ALL_ROLES);
    await loadPost(d.eventId, d.postId, ctx.is("ORGANIZER"));
    await rateLimit(`media-report:${ctx.user.id}`, 20, 3600);
    const ex = await db.mediaReport.findUnique({ where: { postId_userId: { postId: d.postId, userId: ctx.user.id } } });
    if (ex) throw new AppError("Bu gönderiyi zaten bildirdiniz.");
    await db.mediaReport.create({ data: { postId: d.postId, userId: ctx.user.id, reason: d.reason } });
    revalidatePath(path(d.eventId));
    return { ok: true, message: "Bildiriminiz organizatörlere iletildi." };
  });
}

// ───────── Moderasyon (ORGANIZER) ─────────

export async function setPostStatus(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), postId: z.string().min(1), status: z.enum(["VISIBLE", "HIDDEN"]) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    const r = await db.mediaPost.updateMany({ where: { id: d.postId, eventId: d.eventId }, data: { status: d.status } });
    if (r.count !== 1) throw new AppError("Gönderi bulunamadı.");
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: d.status === "HIDDEN" ? "MEDIA_HIDE" : "MEDIA_SHOW", entity: "MediaPost", entityId: d.postId });
    revalidatePath(path(d.eventId));
    return { ok: true };
  });
}

export async function resolveReports(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), postId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    const r = await db.mediaReport.updateMany({ where: { postId: d.postId, resolved: false, post: { eventId: d.eventId } }, data: { resolved: true } });
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "MEDIA_REPORTS_RESOLVE", entity: "MediaPost", entityId: d.postId, data: { count: r.count } });
    revalidatePath(path(d.eventId));
    return { ok: true, message: "Raporlar çözüldü." };
  });
}

export async function deletePost(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), postId: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ALL_ROLES);
    const p = await db.mediaPost.findFirst({ where: { id: d.postId, eventId: d.eventId } });
    if (!p) throw new AppError("Gönderi bulunamadı.");
    if (p.authorId !== ctx.user.id && !ctx.is("ORGANIZER")) throw new AppError("Bu gönderiyi silemezsiniz.", 403);
    await db.mediaPost.delete({ where: { id: p.id } });
    // Gönderiyle birlikte dosya kaydı ve diskteki dosya da kaldırılır (URL'si bilinen silinmiş içerik erişilebilir kalmaz).
    if (p.fileId && (await db.mediaPost.count({ where: { fileId: p.fileId } })) === 0) {
      const f = await db.storedFile.findFirst({ where: { id: p.fileId, kind: "MEDIA" } });
      if (f) {
        await db.storedFile.delete({ where: { id: f.id } });
        await deleteStored(f);
      }
    }
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "MEDIA_DELETE", entity: "MediaPost", entityId: p.id });
    revalidatePath(path(d.eventId));
    return { ok: true, message: "Gönderi silindi." };
  });
}

const albumName = z.string().trim().min(2, "Albüm adı en az 2 karakter.").max(60);

export async function createAlbum(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), name: albumName }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    assertNotArchived(ctx.event);
    await db.album.create({ data: { eventId: d.eventId, name: d.name } });
    revalidatePath(path(d.eventId));
    return { ok: true, message: "Albüm oluşturuldu." };
  });
}

export async function renameAlbum(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), id: z.string().min(1), name: albumName }).parse(formObj(fd));
    await eventAction(d.eventId, ["ORGANIZER"]);
    const r = await db.album.updateMany({ where: { id: d.id, eventId: d.eventId }, data: { name: d.name } });
    if (r.count !== 1) throw new AppError("Albüm bulunamadı.");
    revalidatePath(path(d.eventId));
    return { ok: true, message: "Albüm güncellendi." };
  });
}

export async function deleteAlbum(_: ActionResult<unknown> | null, fd: FormData): R {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), id: z.string().min(1) }).parse(formObj(fd));
    const ctx = await eventAction(d.eventId, ["ORGANIZER"]);
    const r = await db.album.deleteMany({ where: { id: d.id, eventId: d.eventId } }); // gönderiler albümsüz kalır (SetNull)
    if (r.count !== 1) throw new AppError("Albüm bulunamadı.");
    await audit({ actorId: ctx.user.id, eventId: d.eventId, action: "ALBUM_DELETE", entity: "Album", entityId: d.id });
    revalidatePath(path(d.eventId));
    return { ok: true, message: "Albüm silindi; gönderiler korundu." };
  });
}
