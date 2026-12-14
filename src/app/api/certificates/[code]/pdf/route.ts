import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { hasEventRole } from "@/lib/authz";
import { buildCertificatePdf } from "@/server/cert-pdf";
import { limitOr429 } from "@/lib/ratelimit";
import { clientIp } from "@/lib/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const limited = await limitOr429(`cert-pdf:${await clientIp()}`, 60, 600);
  if (limited) return limited;
  const { code } = await params;
  if (!/^[A-Za-z0-9-]{6,40}$/.test(code)) return new Response("Bulunamadı", { status: 404 });
  const u = await getCurrentUser();
  if (!u) return new Response("Oturum açmanız gerekiyor.", { status: 401 });
  const cert = await db.certificate.findUnique({ where: { code: code.toUpperCase() }, include: { user: { select: { name: true } }, event: true } });
  // Yetkisiz erişimde varlık sızdırmamak için 404
  if (!cert || (cert.userId !== u.id && !hasEventRole(u, cert.eventId, ["ORGANIZER"]))) return new Response("Bulunamadı", { status: 404 });
  if (cert.revokedAt) return new Response("Bu belge iptal edilmiştir.", { status: 410 });
  const theme = await db.eventTheme.findFirst({ where: { eventId: cert.eventId, isActive: true } });
  const bytes = await buildCertificatePdf({
    code: cert.code, type: cert.type, title: cert.title, issuedAt: cert.issuedAt, userName: cert.user.name,
    eventName: cert.event.name, eventYear: cert.event.year, theme,
  });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${cert.code}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
