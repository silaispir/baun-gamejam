import Link from "next/link";
import { Banknote, CheckCircle2, Clock, Hourglass, Wallet } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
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
  const total = sum(() => true), paid = sum((s) => s === "PAID"), open = sum((s) => s !== "PAID");
  const paidPct = total > 0 ? Math.round((paid / total) * 100) : 0;
  const maxAmount = Math.max(1, ...payouts.map((p) => p.amount));

  return (
    <>
      <PageHeader eyebrow="Eğitim kampı" title="Hakedişlerim" description="Onaylanan eğitim sürelerine göre oluşan ücret kayıtlarınız." />

      <div className={`mb-10 grid items-stretch gap-4 ${waiting.length > 0 ? "lg:grid-cols-[1.6fr_1fr]" : ""}`}>
        <section className="ink-panel p-6 sm:p-8" aria-label="Hakediş özeti">
          <p className="ink-chip"><Wallet className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> Toplam hakediş</p>
          <p className="big-num mt-4 break-words text-[46px] sm:text-[68px]">{fmtMoney(total)}</p>
          <div className="mt-6 flex h-3 gap-0.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Ödenen hakediş oranı" aria-valuenow={paidPct} aria-valuemin={0} aria-valuemax={100}>
            <div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${paidPct}%`, animationDelay: "250ms" }} />
          </div>
          <p className="ink-muted mt-2 font-mono text-[10.5px] uppercase tracking-[0.12em]">%{paidPct} ödendi</p>
          <dl className="stagger mt-7 grid gap-x-4 gap-y-5 sm:grid-cols-3">
            <div className="ink-stat" style={{ ["--i" as string]: 0 }}>
              <dt className="ink-muted flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em]"><Clock className="h-3.5 w-3.5" aria-hidden /> Toplam süre</dt>
              <dd className="mt-1.5 font-display text-[24px] font-semibold tabular-nums tracking-tight">{fmtMinutes(minutes)}</dd>
            </div>
            <div className="ink-stat" style={{ ["--i" as string]: 1 }}>
              <dt className="ink-muted flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em]"><CheckCircle2 className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> Ödenen</dt>
              <dd className="mt-1.5 font-display text-[24px] font-semibold tabular-nums tracking-tight">{fmtMoney(paid)}</dd>
            </div>
            <div className="ink-stat" style={{ ["--i" as string]: 2 }}>
              <dt className="ink-muted flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em]"><Banknote className="h-3.5 w-3.5" aria-hidden /> Ödeme bekleyen</dt>
              <dd className="mt-1.5 font-display text-[24px] font-semibold tabular-nums tracking-tight">{fmtMoney(open)}</dd>
              <dd className="ink-muted text-xs">Bekleyen + onaylı</dd>
            </div>
          </dl>
        </section>

        {waiting.length > 0 && (
          <section className="next-card flex flex-col p-6" aria-labelledby="bekleyen-baslik">
            <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em]"><Hourglass className="h-3.5 w-3.5" aria-hidden /> Süre onayı</p>
            <h2 id="bekleyen-baslik" className="mt-3 font-display text-[22px] font-semibold leading-[1.12] tracking-tight">{waiting.length} oturumunuz onay bekliyor</h2>
            <p className="mt-3 text-[14px] font-medium leading-relaxed">
              Süre onayı bekleyen oturumlarınız: {waiting.map((s, i) => <span key={s.id}>{i > 0 && ", "}<Link href={`/panel/e/${eventId}/egitimler/${s.id}`} className="font-semibold underline decoration-[rgb(var(--mark-ink)/0.4)] underline-offset-4 hover:decoration-[rgb(var(--mark-ink))]">{s.title}</Link></span>)}. Organizatör gerçekleşen süreyi onayladığında hakediş oluşur.
            </p>
          </section>
        )}
      </div>

      <section aria-labelledby="kayit-baslik">
        <div className="sec-head"><span className="sec-no">01</span><h2 id="kayit-baslik">Hakediş kayıtları</h2></div>
        {payouts.length === 0 ? <EmptyState icon={<Wallet className="h-5 w-5" />} title="Henüz hakediş kaydı yok" description="Oturum süreniz onaylandığında burada görünür." /> : (
          <ul className="stagger grid gap-3">
            {payouts.map((p, i) => (
              <li key={p.id} className="tile tile-hover" style={{ ["--i" as string]: Math.min(i, 10) }}>
                <div className="grid items-center gap-x-6 gap-y-3 md:grid-cols-[minmax(0,1.5fr)_auto_auto]">
                  <div className="min-w-0">
                    <Link className="link" href={`/panel/e/${eventId}/egitimler/${p.session.id}`}>{p.session.title}</Link>
                    <div className="mt-0.5 font-mono text-[11px] text-muted">{fmtDateTime(p.session.startsAt)}</div>
                  </div>
                  <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                    <div><dt className="font-mono text-[10px] uppercase tracking-wider text-muted">Rol</dt><dd>{ROLE_LABEL[p.role]}</dd></div>
                    <div><dt className="font-mono text-[10px] uppercase tracking-wider text-muted">Süre</dt><dd className="whitespace-nowrap tabular-nums">{fmtMinutes(p.minutes)}</dd></div>
                    <div><dt className="font-mono text-[10px] uppercase tracking-wider text-muted">Saatlik</dt><dd className="whitespace-nowrap tabular-nums">{fmtMoney(p.hourlyRate)}</dd></div>
                  </dl>
                  <div className="flex items-center justify-between gap-4 md:justify-end">
                    <div className="md:text-right"><div className="font-mono text-[10px] uppercase tracking-wider text-muted">Tutar</div><div className="big-num whitespace-nowrap text-[24px]">{fmtMoney(p.amount)}</div></div>
                    <div className="text-right"><StatusBadge status={p.status} labels={PAYOUT_STATUS_LABEL} />{p.paidAt && <div className="mt-1 text-xs text-muted">{fmtDate(p.paidAt)}{p.paymentNote && ` · ${p.paymentNote}`}</div>}</div>
                  </div>
                </div>
                <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                  <div className={`bar-fill h-full rounded-full ${p.status === "PAID" ? "bg-[rgb(var(--coral))]" : "bg-fg/30"}`} style={{ width: `${(p.amount / maxAmount) * 100}%`, animationDelay: `${200 + Math.min(i, 10) * 60}ms` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
