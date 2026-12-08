import Link from "next/link";
import { Banknote, CheckCircle2, Clock, Wallet } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Card, CardBody, CardHeader, EmptyState, PageHeader, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { fmtDate, fmtDateTime, fmtMinutes, fmtMoney } from "@/lib/format";
import { PAYOUT_STATUS_LABEL, ROLE_LABEL } from "@/lib/constants";

export const metadata = { title: "Hakedişlerim" };

export default async function MyPayoutsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventPage(eventId, ["INSTRUCTOR", "ASSISTANT"]);
  // YALNIZCA oturumdaki kullanıcının kendi hakedişleri
  const payouts = await db.payout.findMany({
    where: { userId: ctx.user.id, session: { eventId } },
    include: { session: { select: { id: true, title: true, startsAt: true } } },
    orderBy: { session: { startsAt: "desc" } },
  });
  const waiting = await db.trainingSession.findMany({
    where: { eventId, startsAt: { lte: new Date() }, actualApprovedAt: null, staff: { some: { userId: ctx.user.id } } },
    select: { id: true, title: true, startsAt: true }, orderBy: { startsAt: "desc" },
  });
  const sum = (f: (s: string) => boolean) => payouts.filter((p) => f(p.status)).reduce((a, p) => a + p.amount, 0);
  const minutes = payouts.reduce((a, p) => a + p.minutes, 0);

  return (
    <>
      <PageHeader eyebrow="Eğitim kampı" title="Hakedişlerim" description="Onaylanan eğitim sürelerine göre oluşan ücret kayıtlarınız." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Toplam süre" value={fmtMinutes(minutes)} icon={<Clock className="h-4 w-4" />} />
        <Stat label="Toplam hakediş" value={fmtMoney(sum(() => true))} icon={<Wallet className="h-4 w-4" />} />
        <Stat label="Ödenen" value={fmtMoney(sum((s) => s === "PAID"))} tone="success" icon={<CheckCircle2 className="h-4 w-4" />} />
        <Stat label="Ödeme bekleyen" value={fmtMoney(sum((s) => s !== "PAID"))} tone="accent" icon={<Banknote className="h-4 w-4" />} hint="Bekleyen + onaylı" />
      </div>
      {waiting.length > 0 && (
        <div className="mb-6 rounded-xl border border-border bg-surface-2 p-4 text-sm text-muted">
          Süre onayı bekleyen oturumlarınız: {waiting.map((s, i) => <span key={s.id}>{i > 0 && ", "}<Link href={`/panel/e/${eventId}/egitimler/${s.id}`} className="link">{s.title}</Link></span>)}. Organizatör gerçekleşen süreyi onayladığında hakediş oluşur.
        </div>
      )}
      <Card>
        <CardHeader title="Hakediş kayıtları" />
        {payouts.length === 0 ? <CardBody><EmptyState icon={<Wallet className="h-5 w-5" />} title="Henüz hakediş kaydı yok" description="Oturum süreniz onaylandığında burada görünür." /></CardBody> : (
          <TableWrap><table className="table">
            <thead><tr><th>Oturum</th><th>Rol</th><th>Süre</th><th>Saatlik</th><th>Tutar</th><th>Durum</th></tr></thead>
            <tbody>
              {payouts.map((p) => (
                <tr key={p.id}>
                  <td><Link className="link" href={`/panel/e/${eventId}/egitimler/${p.session.id}`}>{p.session.title}</Link><div className="text-xs text-muted">{fmtDateTime(p.session.startsAt)}</div></td>
                  <td>{ROLE_LABEL[p.role]}</td>
                  <td className="whitespace-nowrap tabular-nums">{fmtMinutes(p.minutes)}</td>
                  <td className="whitespace-nowrap tabular-nums">{fmtMoney(p.hourlyRate)}</td>
                  <td className="whitespace-nowrap font-semibold tabular-nums">{fmtMoney(p.amount)}</td>
                  <td><StatusBadge status={p.status} labels={PAYOUT_STATUS_LABEL} />{p.paidAt && <div className="mt-1 text-xs text-muted">{fmtDate(p.paidAt)}{p.paymentNote && ` · ${p.paymentNote}`}</div>}</td>
                </tr>
              ))}
            </tbody>
          </table></TableWrap>
        )}
      </Card>
    </>
  );
}
