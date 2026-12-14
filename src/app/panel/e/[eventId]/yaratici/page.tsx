import { Palette, Lock, Clock, PencilLine } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, Field, EmptyState, Badge } from "@/components/ui";
import { ActionForm, SubmitButton, Countdown } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
import { ColorField } from "@/components/teams/ColorField";
import { creativeFieldsOf } from "@/server/teams";
import { saveCreativeInputs } from "@/server/creative";

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventPage(eventId, ["PARTICIPANT"]);
  const { fields, deadline } = creativeFieldsOf(ctx.event.creativeConfig);
  // Yalnızca OTURUMDAKİ kullanıcının girdileri okunur; başkalarının girdileri bu sayfaya hiç yüklenmez.
  const mine = await db.creativeInput.findMany({ where: { eventId, userId: ctx.user.id } });
  const val = new Map(mine.map((m) => [`${m.kind}_${m.index}`, m.value]));
  const closed = !!deadline && Date.now() > deadline.getTime();
  const readOnly = closed || ctx.event.status === "ARCHIVED";
  const total = fields.reduce((s, f) => s + f.count, 0);
  const filled = fields.reduce((s, f) => s + Array.from({ length: f.count }).filter((_, i) => val.get(`${f.kind}_${i}`)).length, 0);
  const pct = total ? Math.round((filled / total) * 100) : 0;

  return (
    <>
      <PageHeader eyebrow="Eğitim kampı" title="Yaratıcı girdiler" description="Takımlar oluşturulduktan sonra bu girdiler yalnızca kendi takım arkadaşlarınızla paylaşılır; diğer katılımcılar görmez. Fikirlerinizi game jam için ilham olarak kullanabilirsiniz." />
      {total === 0 ? (
        <EmptyState icon={<Palette className="h-5 w-5" />} title="Henüz girdi alanı tanımlanmamış" description="Organizatörler yaratıcı girdi alanlarını tanımladığında burada görünecek." />
      ) : (
        <>
          <section className="ink-panel mb-10 p-6 sm:p-8" aria-label="Girdi özeti">
            <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] ink-muted"><Palette className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> Girdilerim</p>
                <p className="mt-3 flex flex-wrap items-end gap-x-3 gap-y-1">
                  <span className="big-num text-[60px] sm:text-[76px]"><CountUp value={filled} duration={900} /><span className="text-white/35"> / {total}</span></span>
                  <span className="pb-2 text-sm ink-muted">alan dolduruldu</span>
                </p>
                <span className="sr-only">{`${filled} / ${total} alan dolduruldu`}</span>
                <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Doldurulan alanlar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  {readOnly ? <span className="ink-chip"><Lock className="h-3 w-3" aria-hidden /> Salt okunur</span> : <span className="ink-chip"><PencilLine className="h-3 w-3 text-[rgb(var(--coral))]" aria-hidden /> Düzenlenebilir</span>}
                  {fields.map((f) => <span key={f.kind} className="ink-chip">{f.count} × {f.label}</span>)}
                </div>
              </div>
              <div className="min-w-0 lg:border-l lg:border-white/15 lg:pl-8">
                <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] ink-muted"><Clock className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> Son tarih</div>
                {deadline ? (
                  <>
                    <p className="mt-2 text-sm ink-muted">{fmtDateTime(deadline)}</p>
                    {closed ? <p className="mt-3 text-sm font-medium text-[rgb(var(--coral))]">Süre doldu; girdileriniz salt okunur.</p> : <Countdown to={deadline.toISOString()} className="mt-4" />}
                  </>
                ) : <p className="mt-2 text-sm leading-relaxed ink-muted">Son tarih belirlenmemiş; takımlar oluşturulana kadar düzenleyebilirsiniz.</p>}
              </div>
            </div>
          </section>

          <ActionForm action={saveCreativeInputs} className="space-y-10">
            <input type="hidden" name="eventId" value={eventId} />
            {fields.map((f, fi) => {
              const done = Array.from({ length: f.count }).filter((_, i) => val.get(`${f.kind}_${i}`)).length;
              return (
                <fieldset key={f.kind} className="min-w-0">
                  <legend className="sr-only">{f.label}{f.count > 1 ? "ler" : ""}</legend>
                  <div className="sec-head" aria-hidden><span className="sec-no">{String(fi + 1).padStart(2, "0")}</span><h2>{f.label}{f.count > 1 ? "ler" : ""}</h2><Badge tone={done === f.count ? "green" : "gray"}>{done} / {f.count}</Badge></div>
                  <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: f.count }).map((_, i) => {
                      const id = `v_${f.kind}_${i}`;
                      const dv = val.get(`${f.kind}_${i}`) ?? "";
                      return (
                        <div key={id} className={`tile ${f.kind === "SENTENCE" ? "sm:col-span-2 lg:col-span-3" : ""} ${dv ? "" : "border-dashed"}`} style={{ ["--i" as string]: Math.min(i, 8) }}>
                          <Field label={`${f.label} ${i + 1}`} htmlFor={id}
                            hint={f.kind === "CONCEPT" ? "En fazla 40 karakter" : f.kind === "SENTENCE" ? "En fazla 200 karakter" : "Renk seçin veya #RRGGBB yazın"}>
                            {f.kind === "COLOR" ? <ColorField id={id} name={id} defaultValue={dv} disabled={readOnly} />
                              : f.kind === "SENTENCE" ? <textarea id={id} name={id} rows={3} maxLength={200} defaultValue={dv} disabled={readOnly} className="input" placeholder="Bir cümle yazın…" />
                              : <input id={id} name={id} type="text" maxLength={40} defaultValue={dv} disabled={readOnly} className="input" placeholder="Bir kavram yazın…" />}
                          </Field>
                        </div>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })}
            {!readOnly && <SubmitButton pendingText="Kaydediliyor…">Girdilerimi kaydet</SubmitButton>}
          </ActionForm>
        </>
      )}
    </>
  );
}
