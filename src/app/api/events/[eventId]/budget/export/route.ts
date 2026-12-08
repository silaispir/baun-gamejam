import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { hasEventRole } from "@/lib/authz";
import { toCsv, csvResponse } from "@/lib/csv";
import { budgetCsvRows, BUDGET_CSV_COLUMNS } from "@/server/budget-core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const u = await getCurrentUser();
  if (!u) return new Response("Oturum açmanız gerekiyor.", { status: 401 });
  if (!hasEventRole(u, eventId, ["ORGANIZER"])) return new Response("Yetkiniz yok.", { status: 403 });
  const ev = await db.event.findUnique({ where: { id: eventId }, select: { slug: true } });
  if (!ev) return new Response("Bulunamadı", { status: 404 });
  return csvResponse(toCsv(await budgetCsvRows(eventId), BUDGET_CSV_COLUMNS), `maliyet-raporu-${ev.slug}.csv`);
}
