import { NextResponse, type NextRequest } from "next/server";

/*
 * Genel Content-Security-Policy. Çalışma anında üretilir: GAME_ORIGIN derlemede değil, sunucunun ortamından okunur.
 * - script-src 'unsafe-inline': Next.js'in satır içi önyükleme betikleri ve tema betiği için (nonce kullanılmıyor); 'unsafe-eval' yalnızca geliştirmede.
 * - frame-src: izole oyun origin'i + tanıtım videosu (youtube-nocookie). E-posta önizlemesi srcdoc + sandbox iframe'dir.
 * - fonts.googleapis.com / fonts.gstatic.com: etkinlik teması yazı tipleri (src/components/events/theme.ts › fontHref).
 * /play/* ve /api/files/* kendi daha sıkı sandbox CSP'lerini route içinde verir; bu yüzden eşleşmenin dışındadır.
 */
const dev = process.env.NODE_ENV !== "production";

function gameOrigin() {
  try {
    const u = new URL(process.env.GAME_ORIGIN ?? "");
    return u.protocol === "http:" || u.protocol === "https:" ? u.origin : "";
  } catch {
    return "";
  }
}

function csp() {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "font-src 'self' data: https://fonts.gstatic.com",
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "worker-src 'self' blob:",
    ["frame-src 'self'", gameOrigin(), "https://www.youtube-nocookie.com"].filter(Boolean).join(" "),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");
}

export function middleware(_req: NextRequest) {
  const res = NextResponse.next();
  res.headers.set("Content-Security-Policy", csp());
  return res;
}

// Sunucu eylemleri (next-action başlıklı POST'lar, büyük dosya yüklemeleri dahil) ara katmandan geçmez: gövde burada tamponlanmaz.
export const config = { matcher: [{ source: "/((?!play/|api/files/|_next/static|_next/image|favicon.ico).*)", missing: [{ type: "header", key: "next-action" }] }] };
