import { Palette, Lock, Clock } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { PageHeader, Card, CardHeader, CardBody, Field, EmptyState, Badge } from "@/components/ui";
import { ActionForm, SubmitButton, Countdown } from "@/components/ui/client";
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

  return (
    <>
      <PageHeader eyebrow="Eğitim kampı" title="Yaratıcı girdiler" description="Takımlar oluşturulduktan sonra bu girdiler yalnızca kendi takım arkadaşlarınızla paylaşılır; diğer katılımcılar görmez. Fikirlerinizi game jam için ilham olarak kullanabilirsiniz." />
      {total === 0 ? (
        <EmptyState icon={<Palette className="h-5 w-5" />} title="Henüz girdi alanı tanımlanmamış" description="Organizatörler yaratıcı girdi alanlarını tanımladığında burada görünecek." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <Card>
              <CardHeader icon={<Palette className="h-4 w-4" />} title="Girdilerim" description={`${filled} / ${total} alan dolduruldu`}
                action={readOnly ? <Badge tone="gray"><Lock className="h-3 w-3" /> Salt okunur</Badge> : <Badge tone="green">Düzenlenebilir</Badge>} />
              <CardBody>
                <ActionForm action={saveCreativeInputs} className="space-y-6">
                  <input type="hidden" name="eventId" value={eventId} />
                  {fields.map((f) => (
                    <fieldset key={f.kind} className="space-y-3">
                      <legend className="mb-2 text-sm font-semibold">{f.label}{f.count > 1 ? "ler" : ""}</legend>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {Array.from({ length: f.count }).map((_, i) => {
                          const id = `v_${f.kind}_${i}`;
                          const dv = val.get(`${f.kind}_${i}`) ?? "";
                          return (
                            <Field key={id} label={`${f.label} ${i + 1}`} htmlFor={id}
                              hint={f.kind === "CONCEPT" ? "En fazla 40 karakter" : f.kind === "SENTENCE" ? "En fazla 200 karakter" : "Renk seçin veya #RRGGBB yazın"}
                              className={f.kind === "SENTENCE" ? "sm:col-span-2" : undefined}>
                              {f.kind === "COLOR" ? <ColorField id={id} name={id} defaultValue={dv} disabled={readOnly} />
                                : f.kind === "SENTENCE" ? <textarea id={id} name={id} rows={3} maxLength={200} defaultValue={dv} disabled={readOnly} className="input" placeholder="Bir cümle yazın…" />
                                : <input id={id} name={id} type="text" maxLength={40} defaultValue={dv} disabled={readOnly} className="input" placeholder="Bir kavram yazın…" />}
                            </Field>
                          );
                        })}
                      </div>
                    </fieldset>
                  ))}
                  {!readOnly && <SubmitButton pendingText="Kaydediliyor…">Girdilerimi kaydet</SubmitButton>}
                </ActionForm>
              </CardBody>
            </Card>
          </div>
          <aside className="space-y-4">
            <Card>
              <CardBody className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold"><Clock className="h-4 w-4 text-brand" /> Son tarih</div>
                {deadline ? (
                  <>
                    <p className="text-sm text-muted">{fmtDateTime(deadline)}</p>
                    {closed ? <p className="text-sm text-danger">Süre doldu; girdileriniz salt okunur.</p> : <div className="rounded-xl bg-gray-900 p-3 text-white"><Countdown to={deadline.toISOString()} /></div>}
                  </>
                ) : <p className="text-sm text-muted">Son tarih belirlenmemiş; takımlar oluşturulana kadar düzenleyebilirsiniz.</p>}
              </CardBody>
            </Card>
          </aside>
        </div>
      )}
    </>
  );
}
