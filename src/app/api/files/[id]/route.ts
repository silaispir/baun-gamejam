import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { hasEventRole, isAdmin } from "@/lib/authz";
import { readStored } from "@/lib/files";

/**
 * Dosya servis noktası. PUBLIC dosyalar herkese; PRIVATE dosyalar yalnızca sahibine
 * ve ilgili etkinliğin organizatörlerine (transkript) / katılımcı-eğitmenlerine (materyal) açılır.
 * IDOR koruması: dosya kimliği bilinse bile sahiplik/rol kontrolü yapılır.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await db.storedFile.findUnique({ where: { id } });
  if (!f) return new Response("Bulunamadı", { status: 404 });

  if (f.visibility === "PRIVATE") {
    const u = await getCurrentUser();
    if (!u) return new Response("Yetkisiz", { status: 401 });
    let allowed = isAdmin(u) || f.ownerId === u.id;
    if (!allowed && f.kind === "TRANSCRIPT") {
      const apps = await db.application.findMany({ where: { transcriptId: f.id }, select: { eventId: true } });
      allowed = apps.some((a) => hasEventRole(u, a.eventId, ["ORGANIZER"]));
    }
    if (!allowed && f.kind === "MATERIAL") {
      const m = await db.material.findFirst({ where: { fileId: f.id }, include: { session: { select: { eventId: true } } } });
      allowed = !!m && hasEventRole(u, m.session.eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "PARTICIPANT"]);
    }
    if (!allowed) return new Response("Bu dosyaya erişim yetkiniz yok.", { status: 403 });
  }
  const buf = await readStored(f).catch(() => null);
  if (!buf) return new Response("Bulunamadı", { status: 404 });
  const inline = f.mime.startsWith("image/") || f.mime === "application/pdf" || f.mime.startsWith("video/");
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": f.mime,
      "Content-Length": String(buf.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.originalName)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'",
      "Cache-Control": f.visibility === "PUBLIC" ? "public, max-age=86400, immutable" : "private, no-store",
    },
  });
}
