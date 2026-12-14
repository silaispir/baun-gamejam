import { CalendarClock, ShieldCheck, Trash2 } from "lucide-react";
import { requireAdmin } from "@/lib/authz";
import { fmtDate } from "@/lib/format";
import { Card, CardBody, EmptyState, Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
import { purgeTranscriptsAction } from "@/server/admin";
import { RETENTION_DEFAULT_DAYS, retentionCandidates } from "@/server/retention";

const mb = (b: number) => `${(b / 1024 / 1024).toFixed(2)} MB`;

export default async function RetentionPage({ searchParams }: { searchParams: Promise<{ gun?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const days = Math.min(3650, Math.max(30, Number(sp.gun) || RETENTION_DEFAULT_DAYS));
  const { cutoff, rows, files } = await retentionCandidates(days);
  const total = files.reduce((s, f) => s + f.size, 0);
  const due = rows.filter((r) => r.files || r.parsed);
  const maxBytes = Math.max(1, ...due.map((r) => r.bytes));

  return (
    <>
      <PageHeader eyebrow="Sistem yönetimi" title="Kişisel veri saklama"
        description="Arşivlenmiş etkinliklerde, sonuç tarihinden itibaren saklama süresi dolan transkript dosyaları silinir ve transkriptten ayrıştırılan veriler temizlenir. Başvuru kayıtları ve puanlar korunur." />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="dolan-baslik" className="order-2 min-w-0 lg:order-1">
          <div className="sec-head"><span className="sec-no">02</span><h2 id="dolan-baslik">Süresi dolan transkriptler</h2></div>
          <p className="mb-5 flex items-center gap-2 text-[13px] text-muted"><ShieldCheck className="h-4 w-4 shrink-0 text-[rgb(var(--coral-text))]" aria-hidden />{`Sonuç tarihi ${fmtDate(cutoff)} öncesi olan arşivlenmiş etkinlikler`}</p>
          {due.length === 0 ? (
            <EmptyState title="Silinecek transkript yok" description="Saklama süresi dolan arşivlenmiş etkinlik bulunmuyor." />
          ) : (
            <ul className="stagger grid gap-3">
              {due.map((r, i) => (
                <li key={r.id} className="tile tile-hover" style={{ ["--i" as string]: Math.min(i, 10) }}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-display text-[17px] font-semibold tracking-tight">{r.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted">Sonuç tarihi {fmtDate(r.resultsAt)}</p>
                    </div>
                    <p className="big-num text-[24px]">{mb(r.bytes)}</p>
                  </div>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden><div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${(r.bytes / maxBytes) * 100}%`, animationDelay: `${150 + Math.min(i, 10) * 70}ms` }} /></div>
                  <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
                    <div><dt className="font-mono text-[10px] uppercase tracking-wider text-muted">Başvuru</dt><dd className="tabular-nums">{r.applications}</dd></div>
                    <div><dt className="font-mono text-[10px] uppercase tracking-wider text-muted">Dosya</dt><dd className="tabular-nums">{r.files}</dd></div>
                    <div><dt className="font-mono text-[10px] uppercase tracking-wider text-muted">Boyut</dt><dd className="tabular-nums">{mb(r.bytes)}</dd></div>
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="order-1 space-y-8 lg:sticky lg:top-20 lg:order-2">
          <section aria-labelledby="sure-baslik">
            <div className="sec-head"><span className="sec-no">01</span><h2 id="sure-baslik">Saklama süresi</h2></div>
            <Card>
              <CardBody>
                <div className="mb-4 flex items-center gap-3">
                  <span className="kit-ico h-10 w-10"><CalendarClock className="h-4 w-4" aria-hidden /></span>
                  <p><span className="big-num text-[34px]">{days}</span><span className="ml-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">gün</span></p>
                </div>
                <form className="space-y-3">
                  <Field label="Gün (sonuç tarihinden itibaren)" htmlFor="gun" hint="30 – 3650 gün; varsayılan 365">
                    <input id="gun" name="gun" type="number" min={30} max={3650} defaultValue={days} className="input" />
                  </Field>
                  <button className="btn-secondary w-full">Önizle</button>
                </form>
              </CardBody>
            </Card>
          </section>

          <section className="ink-panel p-6" aria-labelledby="temizlik-baslik">
            <p className="ink-chip"><Trash2 className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> {due.length} etkinlik</p>
            <h2 id="temizlik-baslik" className="mt-4 font-display text-[22px] font-semibold tracking-tight">Temizlik</h2>
            <p className="big-num mt-3 text-[56px] text-[rgb(var(--coral))]"><CountUp value={files.length} duration={1000} /></p>
            <p className="ink-muted mt-1 font-mono text-[10.5px] uppercase tracking-[0.14em]">{`${files.length} dosya · ${mb(total)}`}</p>
            <div className="mt-6">
              {due.length === 0 ? (
                <button type="button" className="btn-secondary w-full" disabled><Trash2 className="h-4 w-4" /> Silinecek dosya yok</button>
              ) : (
                <ActionForm action={purgeTranscriptsAction} className="[&_.alert]:!bg-surface" confirm={`${files.length} transkript dosyası kalıcı olarak silinecek ve ${due.length} etkinliğin ayrıştırılmış transkript verisi temizlenecek. Bu işlem geri alınamaz. Onaylıyor musunuz?`}>
                  <input type="hidden" name="days" value={days} />
                  <SubmitButton className="btn w-full rounded-full bg-danger text-white hover:brightness-110"><Trash2 className="h-4 w-4" /> Süresi dolanları sil</SubmitButton>
                </ActionForm>
              )}
            </div>
            <p className="ink-muted mt-4 text-xs leading-relaxed">İşlem denetim kayıtlarına yazılır. Süresi dolmamış başka bir başvuruda kullanılan dosyalar silinmez.</p>
          </section>
        </aside>
      </div>
    </>
  );
}
