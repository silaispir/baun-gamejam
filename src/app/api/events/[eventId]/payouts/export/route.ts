import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { limitOr429 } from "@/lib/ratelimit";
import { hasEventRole } from "@/lib/authz";
import { toCsv, csvResponse } from "@/lib/csv";
import { audit } from "@/lib/audit";
import { PAYOUT_STATUS_LABEL, ROLE_LABEL } from "@/lib/constants";

export const dynamic = "force-dynamic";

const money = (k: number) => (k / 100).toFixed(2).replace(".", ",");

/** Hakediş CSV dışa aktarımı — yalnızca etkinlik organizatörü (veya admin). */
export async function GET(_req: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const u = await getCurrentUser();
  if (!u) return new Response("Yetkisiz", { status: 401 });
  const limited = await limitOr429(`export-payouts:${u.id}`, 60, 600);
  if (limited) return limited;
  if (!hasEventRole(u, eventId, ["ORGANIZER"])) return new Response("Bu işlem için yetkiniz yok.", { status: 403 });
  const event = await db.event.findUnique({ where: { id: eventId }, select: { slug: true } });
  if (!event) return new Response("Bulunamadı", { status: 404 });

  const payouts = await db.payout.findMany({
    where: { session: { eventId } },
    include: { user: { select: { name: true } }, session: { select: { title: true, startsAt: true } } },
    orderBy: [{ session: { startsAt: "asc" } }, { createdAt: "asc" }],
  });
  const rows = payouts.map((p) => ({
    kisi: p.user.name, rol: ROLE_LABEL[p.role] ?? p.role, oturum: p.session.title,
    tarih: p.session.startsAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }),
    dakika: p.minutes, saatlik: money(p.hourlyRate), tutar: money(p.amount),
    durum: PAYOUT_STATUS_LABEL[p.status] ?? p.status,
    odemeTarihi: p.paidAt ? p.paidAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }) : "", aciklama: p.paymentNote ?? "",
  }));
  await audit({ actorId: u.id, eventId, action: "PAYOUT_EXPORT", entity: "Payout", data: { rows: rows.length } });
  const csv = toCsv(rows, [
    { key: "kisi", label: "Kişi" }, { key: "rol", label: "Rol" }, { key: "oturum", label: "Oturum" }, { key: "tarih", label: "Tarih" },
    { key: "dakika", label: "Süre (dk)" }, { key: "saatlik", label: "Saatlik ücret (TL)" }, { key: "tutar", label: "Tutar (TL)" },
    { key: "durum", label: "Durum" }, { key: "odemeTarihi", label: "Ödeme tarihi" }, { key: "aciklama", label: "Ödeme açıklaması" },
  ]);
  return csvResponse(csv, `hakedis-${event.slug}.csv`);
}
