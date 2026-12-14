import Link from "next/link";
import { FileBadge, Sparkles, Download, Ban } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { CERT_TYPE_LABEL } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { Avatar, PageHeader, Badge, EmptyState, Pagination, cn } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
import { generateCertificates, revokeCertificate, certificatePreview } from "@/server/certificates";

export const dynamic = "force-dynamic";
const PER = 25;

export default async function Page({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ tur?: string; sayfa?: string }> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const ctx = await eventPage(eventId, ["ORGANIZER"]);
  const type = sp.tur && sp.tur in CERT_TYPE_LABEL ? sp.tur : undefined;
  const page = Math.max(1, Number(sp.sayfa) || 1);
  const where = { eventId, ...(type ? { type } : {}) };
  const [preview, total, certs, counts] = await Promise.all([
    certificatePreview(eventId),
    db.certificate.count({ where }),
    db.certificate.findMany({ where, orderBy: [{ issuedAt: "desc" }, { id: "asc" }], skip: (page - 1) * PER, take: PER, include: { user: { select: { name: true } } } }),
    db.certificate.groupBy({ by: ["type"], where: { eventId, revokedAt: null }, _count: { _all: true } }),
  ]);
  const cnt = new Map(counts.map((c) => [c.type, c._count._all]));
  const totalFresh = Object.values(preview).reduce((s, p) => s + p.fresh, 0);
  const href = (t: string | undefined, p = 1) => `/panel/e/${eventId}/sertifikalar?${t ? `tur=${t}&` : ""}sayfa=${p}`;
  const archived = ctx.event.status === "ARCHIVED";
  const activeTotal = counts.reduce((s, c) => s + c._count._all, 0);

  return (
    <div>
      <PageHeader eyebrow="Kapanış" title="Belge yönetimi" description="Katılım, teşekkür ve ödül belgelerini etkinlik verilerine göre otomatik tanımlayın; gerekirse iptal edin." />

      <section className="ink-panel p-6 sm:p-8" aria-labelledby="otomatik-baslik">
        <div className="grid items-end gap-8 lg:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <p className="ink-chip"><Sparkles className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> {activeTotal} aktif belge</p>
            <h2 id="otomatik-baslik" className="mt-4 font-display text-[26px] font-semibold tracking-[-0.03em] sm:text-[32px]">Otomatik belge tanımla</h2>
            <p className="ink-muted mt-2 max-w-2xl text-sm leading-relaxed">Kurallar Etkinlik ayarlarındaki devam eşiği ve teslim şartına göre uygulanır. Tekrar çalıştırmak mükerrer belge üretmez; iptal edilen belgeler yeniden açılmaz.</p>
            <div className="mt-6">
              {archived ? <p className="ink-muted text-sm">Arşivlenmiş etkinlikte belge tanımlanamaz.</p> : (
                <ActionForm action={generateCertificates} className="[&_.alert]:!bg-surface" confirm={`${totalFresh} yeni belge tanımlanacak. Devam edilsin mi?`}>
                  <input type="hidden" name="eventId" value={eventId} />
                  <SubmitButton pendingText="Tanımlanıyor…" className="btn rounded-full bg-[rgb(var(--coral))] px-5 py-2.5 text-[rgb(var(--mark-ink))] hover:brightness-105"><Sparkles className="h-4 w-4" /> Otomatik belge tanımla ({totalFresh} yeni)</SubmitButton>
                </ActionForm>
              )}
            </div>
          </div>
          <div className="lg:text-right">
            <p className="big-num text-[72px] text-[rgb(var(--coral))] sm:text-[96px]"><CountUp value={totalFresh} duration={1000} /></p>
            <p className="ink-muted mt-1 font-mono text-[10.5px] uppercase tracking-[0.14em]">tanımlanmayı bekleyen yeni belge</p>
          </div>
        </div>
      </section>

      <section className="mt-10" aria-labelledby="tur-baslik">
        <div className="sec-head"><span className="sec-no">01</span><h2 id="tur-baslik">Belge türleri</h2></div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {Object.entries(CERT_TYPE_LABEL).map(([t, label], i) => {
            const eligible = preview[t]?.eligible ?? 0, fresh = preview[t]?.fresh ?? 0, active = cnt.get(t) ?? 0;
            return (
              <li key={t} className={cn("tile tile-hover flex flex-col", type === t && "!border-[rgb(var(--coral))]")}>
                <div className="flex items-center justify-between gap-2">
                  <span className="kit-ico h-9 w-9"><FileBadge className="h-4 w-4" aria-hidden /></span>
                  {fresh > 0 && <span className="pop-in rounded-full bg-[rgb(var(--coral))] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[rgb(var(--mark-ink))]">+{fresh}</span>}
                </div>
                <p className="eyebrow mt-4">{label}</p>
                <p className="big-num mt-2 text-[40px]"><CountUp value={eligible} duration={1000} /></p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden><div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${eligible > 0 ? Math.min(100, (active / eligible) * 100) : 0}%`, animationDelay: `${200 + i * 80}ms` }} /></div>
                <p className="mt-2.5 text-xs text-muted">{`${fresh} yeni • ${active} aktif belge`}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-10" aria-labelledby="liste-baslik">
        <div className="sec-head"><span className="sec-no">02</span><h2 id="liste-baslik">Tanımlı belgeler</h2></div>
        <div className="mb-5 flex flex-wrap gap-2">
          <Link href={href(undefined)} className={cn("btn-sm", !type ? "btn-primary" : "btn-secondary")}>Tümü</Link>
          {Object.entries(CERT_TYPE_LABEL).map(([t, l]) => <Link key={t} href={href(t)} className={cn("btn-sm", type === t ? "btn-primary" : "btn-secondary")}>{l}</Link>)}
        </div>

        {certs.length === 0 ? (
          <EmptyState title="Belge yok" description="Yukarıdaki düğmeyle uygun kişiler için belge tanımlayabilirsiniz." icon={<FileBadge className="h-5 w-5" />} />
        ) : (
          <>
            <ul className="stagger grid gap-2.5">
              {certs.map((c, i) => (
                <li key={c.id} className={cn("tile tile-hover !p-4", c.revokedAt && "opacity-80")} style={{ ["--i" as string]: Math.min(i, 10) }}>
                  <div className="grid items-center gap-x-5 gap-y-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_auto_auto]">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={c.user.name} size={36} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{c.user.name}</p>
                        <p className="mt-0.5"><Badge tone="orange">{CERT_TYPE_LABEL[c.type] ?? c.type}</Badge></p>
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p className="break-words text-sm text-muted">{c.title}</p>
                      <p className="mt-1 break-all font-mono text-xs">{c.code}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-end lg:gap-1">
                      {c.revokedAt ? <Badge tone="red" className="whitespace-nowrap">İptal: {fmtDate(c.revokedAt)}</Badge> : <Badge dot tone="green">Geçerli</Badge>}
                      <span className="font-mono text-[11px] text-muted">{fmtDate(c.issuedAt)}</span>
                    </div>
                    <div className="lg:text-right">
                      {c.revokedAt ? <span className="block max-w-[240px] break-words text-xs text-muted" title={c.revokeReason ?? ""}>{c.revokeReason}</span> : (
                        <a href={`/api/certificates/${c.code}/pdf`} target="_blank" rel="noopener" className="btn-secondary btn-sm"><Download className="h-3.5 w-3.5" /> PDF</a>
                      )}
                    </div>
                  </div>
                  {!c.revokedAt && !archived && (
                    <details className="mt-3 border-t border-border/70 pt-2">
                      <summary className="btn-ghost btn-sm cursor-pointer list-none text-danger [&::-webkit-details-marker]:hidden"><Ban className="h-3.5 w-3.5" /> İptal</summary>
                      <div className="mt-2 max-w-md rounded-xl border border-border bg-surface-2/40 p-3 text-left">
                        <ActionForm action={revokeCertificate} className="space-y-2" confirm="Belge iptal edilecek ve doğrulama sayfasında geçersiz görünecek. Emin misiniz?">
                          <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="id" value={c.id} />
                          <label className="label" htmlFor={`rv-${c.id}`}>İptal gerekçesi (zorunlu)</label>
                          <textarea id={`rv-${c.id}`} name="reason" className="input min-h-[70px]" required minLength={5} maxLength={300} />
                          <SubmitButton className="btn-danger btn-sm" pendingText="İptal ediliyor…">Belgeyi iptal et</SubmitButton>
                        </ActionForm>
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>
            {total > PER && <div className="card mt-4 overflow-hidden [&>div]:border-t-0"><Pagination page={page} pageCount={Math.max(1, Math.ceil(total / PER))} makeHref={(p) => href(type, p)} /></div>}
          </>
        )}
      </section>
    </div>
  );
}
