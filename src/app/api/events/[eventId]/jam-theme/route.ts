import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { hasEventRole } from "@/lib/authz";
import { getJamTheme } from "@/server/jam";

export const dynamic = "force-dynamic";

/** Açıklanma zamanından önce tema ASLA döndürülmez (organizatör/admin hariç). */
export async function GET(_req: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const headers = { "Cache-Control": "no-store" };
  const event = await db.event.findUnique({ where: { id: eventId }, select: { id: true, status: true, jamTheme: true, themeRevealAt: true, jamStart: true } });
  if (!event) return Response.json({ error: "Etkinlik bulunamadı." }, { status: 404, headers });
  const user = await getCurrentUser();
  const privileged = !!user && hasEventRole(user, event.id, ["ORGANIZER"]);
  const r = getJamTheme(event, user);
  // Taslak etkinliğin teması yetkisiz kullanıcıya verilmez.
  if (event.status === "DRAFT" && !privileged) return Response.json({ revealed: false, theme: null, revealAt: r.revealAt.toISOString() }, { headers });
  return Response.json({ revealed: r.revealed, theme: r.theme, revealAt: r.revealAt.toISOString() }, { headers });
}
