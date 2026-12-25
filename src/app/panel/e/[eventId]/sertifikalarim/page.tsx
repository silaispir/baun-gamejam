import Link from "next/link";
import { Award, Download, ShieldCheck } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { CERT_TYPE_LABEL } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { PageHeader, Badge, EmptyState } from "@/components/ui";
import { CountUp } from "@/components/home/motion";

export const dynamic = "force-dynamic";

type C = { id: string; code: string; type: string; title: string; issuedAt: Date; revokedAt: Date | null };
/** Kâğıt belge görünümlü kartlar: çift çerçeve, mühür, altta koparma çizgisi. */
function CertList({ items, eventLabel }: { items: (C & { event?: { name: string; year: number } })[]; eventLabel?: boolean }) {
  return (
    <div className=" grid gap-5 sm:grid-cols-2">
      {items.map((c, i) => (
        <article key={c.id} className={`card lift relative overflow-hidden p-2 ${c.revokedAt ? "opacity-80" : ""}`} style={{ ["--i" as string]: Math.min(i, 8) }}>
          <div className={`relative h-full border-2 border-double px-5 pb-5 pt-6 ${c.revokedAt ? "border-danger/40": "border-[rgb(var(--lamp)/0.55)]"}`}>
            <span aria-hidden className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 bg-[rgb(var(--lamp)/0.1)]" />
            <div className="relative flex items-start justify-between gap-3">
              <span className={`kit-ico h-12 w-12 [&_svg]:h-5 [&_svg]:w-5 ${c.revokedAt ? "kit-ico-danger" : ""}`}><Award aria-hidden /></span>
              {c.revokedAt ? <Badge tone="red" dot>İptal edildi</Badge> : <Badge tone="green" dot>Geçerli</Badge>}
            </div>
            <p className="relative mt-5 text-[13px] text-muted">Belge</p>
            <div className={`relative mt-1 font-display text-[33px] leading-[1.08] ${c.revokedAt ? "line-through decoration-danger/50": ""}`}>{CERT_TYPE_LABEL[c.type] ?? c.type}</div>
            {(c.type === "AWARD" || eventLabel) && <div className="relative mt-1.5 text-sm text-muted">{c.type === "AWARD" ? c.title : ""}{eventLabel && c.event ? `${c.type === "AWARD" ? " • " : ""}${c.event.name} (${c.event.year})` : ""}</div>}
            <span aria-hidden className="relative mt-4 block h-[3px] w-14 bg-[rgb(var(--lamp))]" />
            <dl className="relative mt-5 grid grid-cols-2 gap-3 border-t border-dashed border-fg/20 pt-4 text-xs">
              <div><dt className="text-[13px] text-muted">Düzenlenme</dt><dd className="mt-1 text-[13px] font-medium">{fmtDate(c.issuedAt)}</dd></div>
              <div className="min-w-0"><dt className="text-[13px] text-muted">Belge kodu</dt><dd className="mt-1 break-all text-[13px] font-medium">{c.code}</dd></div>
            </dl>
            <div className="relative mt-5 flex flex-wrap gap-2">
              {!c.revokedAt && <a href={`/api/certificates/${c.code}/pdf`} target="_blank" rel="noopener" className="btn-primary btn-sm"><Download className="h-3.5 w-3.5" /> PDF indir</a>}
              <Link href={`/dogrula/${c.code}`} target="_blank" className="btn-secondary btn-sm"><ShieldCheck className="h-3.5 w-3.5" /> Doğrulama</Link>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventPage(eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"]);
  const [mine, past] = await Promise.all([
    db.certificate.findMany({ where: { userId: ctx.user.id, eventId }, orderBy: { issuedAt: "desc" } }),
    db.certificate.findMany({ where: { userId: ctx.user.id, eventId: { not: eventId } }, orderBy: { issuedAt: "desc" }, include: { event: { select: { name: true, year: true } } } }),
  ]);
  const all = [...mine, ...past];
  const summary = [
    { l: "Bu etkinlik", v: mine.length },
    { l: "Geçmiş etkinlikler", v: past.length },
    { l: "Geçerli belge", v: all.filter((c) => !c.revokedAt).length },
  ];
  return (
    <>
      <PageHeader title="Belgelerim" description="Katılım, teşekkür ve ödül belgelerinizi indirin; belge kodu ile herkes doğrulayabilir." />
      <div className="space-y-10">
      {all.length > 0 && (
        <section className="ink-panel p-6 sm:p-8" aria-label="Belge özeti">
          <div className="grid items-center gap-6 md:grid-cols-[1fr_auto]">
            <div className="flex min-w-0 items-center gap-4">
              <span className="pop-in grid h-14 w-14 shrink-0 place-items-center bg-[rgb(var(--lamp))] text-[rgb(var(--night))]"><Award className="h-6 w-6" aria-hidden /></span>
              <div className="min-w-0">
                <p className="text-[13px] ink-muted">Belge dosyam</p>
                <p className="mt-1.5 font-display text-[33px] leading-[1.1] sm:text-[41px]">Toplam <span className="text-[rgb(var(--lamp))]">{all.length} belge</span></p>
              </div>
            </div>
            <dl className=" flex flex-wrap gap-x-7 gap-y-4">
              {summary.map((s, i) => (
                <div key={s.l} className="ink-stat">
                  <dd className="big-num text-[44px]"><CountUp value={s.v} duration={900} /></dd>
                  <dt className="mt-1.5 text-[13px] ink-muted">{s.l}</dt>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}
      <section>
        <div className="sec-head"><h2>{ctx.event.name}</h2></div>
        {mine.length === 0 ? <EmptyState title="Bu etkinlik için belgeniz yok" description="Belgeler etkinlik tamamlandığında organizatörler tarafından tanımlanır." icon={<Award className="h-5 w-5" />} /> : <CertList items={mine} />}
      </section>
      {past.length > 0 && (
        <section>
          <div className="sec-head"><h2>Geçmiş etkinliklerdeki belgelerim</h2></div>
          <CertList items={past} eventLabel />
        </section>
      )}
      </div>
    </>
  );
}
