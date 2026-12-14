import "server-only";
import { db } from "./db";
import type { CurrentUser } from "./auth";
import { hasEventRole, isAdmin } from "./authz";
import { effectiveFinalVersion } from "@/server/game-utils";

/**
 * Dosya erişim kararı (src/app/api/files/[id]/route.ts kullanır). Diskteki klasör (public/private) erişimi BELİRLEMEZ;
 * karar dosyanın bağlı olduğu kaydın güncel durumuna göre her istekte verilir:
 *  - MEDIA: gönderi PUBLIC + VISIBLE ise herkese; EVENT ise yalnızca etkinlik üyelerine; moderasyonla gizlenmişse
 *    yalnızca organizatör/yönetici ve gönderi sahibine. Gönderisi olmayan (yetim) dosya yalnızca sahibine.
 *  - GAME (ZIP): oyun yayınlandıysa herkese; yayınlanmadıysa takım üyeleri, organizatör ve (kesin sürüm için) jüriye.
 *  - TRANSCRIPT / MATERIAL (PRIVATE): sahibi, ilgili etkinliğin organizatörü / eğitim üyeleri.
 *  - IMAGE (logo, kapak, ekran görüntüsü): herkese açık.
 * cache: "long" değişmez genel içerik; "short" sonradan gizlenebilecek genel içerik; "private" kişiye özel (no-store).
 */
export type FileAccess = { ok: true; cache: "long" | "short" | "private" } | { ok: false; status: 401 | 403 | 404 };
type FileRef = { id: string; ownerId: string | null; kind: string; visibility: string };
const MEMBERS = ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"] as const;
const PRIVATE_OK: FileAccess = { ok: true, cache: "private" };

export async function authorizeFile(f: FileRef, getUser: () => Promise<CurrentUser | null>): Promise<FileAccess> {
  if (f.kind === "MEDIA") {
    const posts = await db.mediaPost.findMany({ where: { fileId: f.id }, select: { eventId: true, authorId: true, visibility: true, status: true } });
    if (posts.some((p) => p.status === "VISIBLE" && p.visibility === "PUBLIC")) return { ok: true, cache: "short" };
    const u = await getUser();
    if (!u) return { ok: false, status: 401 };
    if (isAdmin(u)) return PRIVATE_OK;
    if (!posts.length) return f.ownerId === u.id ? PRIVATE_OK : { ok: false, status: 404 };
    const allowed = posts.some((p) =>
      p.authorId === u.id || hasEventRole(u, p.eventId, ["ORGANIZER"]) || (p.status === "VISIBLE" && hasEventRole(u, p.eventId, MEMBERS)));
    // Gizlenmiş gönderinin varlığı sızdırılmaz (404); etkinliğe özel gönderide 403
    return allowed ? PRIVATE_OK : { ok: false, status: posts.some((p) => p.status === "VISIBLE") ? 403 : 404 };
  }

  if (f.kind === "GAME") {
    const sub = await db.gameSubmission.findFirst({ where: { fileId: f.id }, include: { game: { include: { event: true, submissions: { select: { version: true } } } } } });
    if (sub?.game.published && sub.game.event.status !== "DRAFT") return { ok: true, cache: "short" };
    const u = await getUser();
    if (!u) return { ok: false, status: 401 };
    if (isAdmin(u)) return PRIVATE_OK;
    if (!sub) return f.ownerId === u.id ? PRIVATE_OK : { ok: false, status: 404 };
    const g = sub.game;
    if (hasEventRole(u, g.eventId, ["ORGANIZER"])) return PRIVATE_OK;
    if (hasEventRole(u, g.eventId, ["JURY"]) && effectiveFinalVersion(g, g.submissions, g.event) === sub.version) return PRIVATE_OK;
    const member = await db.teamMember.findFirst({ where: { teamId: g.teamId, userId: u.id, leftAt: null }, select: { id: true } });
    return member ? PRIVATE_OK : { ok: false, status: 403 };
  }

  if (f.visibility !== "PRIVATE") return { ok: true, cache: "long" };

  const u = await getUser();
  if (!u) return { ok: false, status: 401 };
  let allowed = isAdmin(u) || f.ownerId === u.id;
  if (!allowed && f.kind === "TRANSCRIPT") {
    const apps = await db.application.findMany({ where: { transcriptId: f.id }, select: { eventId: true } });
    allowed = apps.some((a) => hasEventRole(u, a.eventId, ["ORGANIZER"]));
  }
  if (!allowed && f.kind === "MATERIAL") {
    const m = await db.material.findFirst({ where: { fileId: f.id }, include: { session: { select: { eventId: true } } } });
    allowed = !!m && hasEventRole(u, m.session.eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "PARTICIPANT"]);
  }
  return allowed ? PRIVATE_OK : { ok: false, status: 403 };
}
