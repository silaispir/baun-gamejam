import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { readStored } from "@/lib/files";
import { authorizeFile } from "@/lib/file-access";
import { limitOr429 } from "@/lib/ratelimit";
import { clientIp } from "@/lib/request";

export const dynamic = "force-dynamic";

const CACHE = { long: "public, max-age=86400, immutable", short: "public, max-age=60, must-revalidate", private: "private, no-store" } as const;
const DENY = { 401: "Yetkisiz", 403: "Bu dosyaya erişim yetkiniz yok.", 404: "Bulunamadı" } as const;

/**
 * Dosya servis noktası. Erişim kararı src/lib/file-access.ts içindedir: genel görseller herkese; transkript/materyal
 * sahibine ve ilgili etkinlik rollerine; medya gönderinin görünürlüğüne (PUBLIC / yalnızca etkinlik üyeleri / gizlenmiş);
 * oyun ZIP'i yayın durumuna göre açılır. IDOR koruması: dosya kimliği bilinse bile sahiplik/rol kontrolü yapılır.
 * Kısıtlı içerik `private, no-store` ile döner (paylaşılan önbelleklerde kalmaz).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await limitOr429(`files:${await clientIp()}`, 900, 60);
  if (limited) return limited;
  const { id } = await params;
  const f = await db.storedFile.findUnique({ where: { id } });
  if (!f) return new Response("Bulunamadı", { status: 404 });

  const access = await authorizeFile(f, getCurrentUser);
  if (!access.ok) return new Response(DENY[access.status], { status: access.status, headers: { "Cache-Control": "private, no-store" } });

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
      "Cache-Control": CACHE[access.cache],
    },
  });
}
