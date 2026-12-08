import Link from "next/link";
import { ArrowDown, ArrowUp, Lock, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { eventPage } from "@/lib/event-context";
import { EVENT_STATUS_LABEL } from "@/lib/constants";
import { attendanceConfigSchema, certificateConfigSchema, parseCfg, selectionConfigSchema, visibilityConfigSchema } from "@/lib/settings";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { Card, CardBody, CardHeader, EmptyState, Field, PageHeader, StatusBadge, Tabs } from "@/components/ui";
import { SCHEDULE_FIELDS, toIstanbulInput } from "@/components/events/schedule";
import {
  changeStatusAction, deleteFaqAction, moveFaqAction, saveFaqAction, updateConfigAction,
  updateGeneralAction, updateQuotaAction, updateScheduleAction,
} from "@/server/events";

const TABS = [
  { key: "genel", label: "Genel" }, { key: "takvim", label: "Takvim" }, { key: "kontenjan", label: "Kontenjan" },
  { key: "yapilandirma", label: "Yapılandırma" }, { key: "sss", label: "SSS" }, { key: "gorunurluk", label: "Görünürlük" },
];

export default async function SettingsPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const [{ eventId }, sp] = await Promise.all([params, searchParams]);
  const { event: e } = await eventPage(eventId, ["ORGANIZER"]);
  const tab = TABS.some((t) => t.key === sp.tab) ? sp.tab! : "genel";
  const archived = e.status === "ARCHIVED";
  const H = ({ n }: { n: string }) => <input type="hidden" name="eventId" value={n} />;

  return (
    <>
      <PageHeader title="Etkinlik ayarları" description="Bilgiler, takvim, kontenjan ve görünürlük. Değişiklikler denetim kaydına işlenir." actions={<StatusBadge status={e.status} labels={EVENT_STATUS_LABEL} />} />
      {archived && <p role="status" className="mb-6 flex items-center gap-2 rounded-xl border border-brand/25 bg-brand/10 px-4 py-3 text-sm text-brand"><Lock className="h-4 w-4" aria-hidden /> Bu etkinlik arşivlendi; geçmiş kayıt bütünlüğü için düzenlenemez.</p>}
      <Tabs active={tab} items={TABS.map((t) => ({ ...t, href: `/panel/e/${eventId}/ayarlar?tab=${t.key}` }))} />

      <fieldset disabled={archived} className="min-w-0 border-0 p-0">
        {tab === "genel" && (
          <div className="space-y-6">
            <Card>
              <CardHeader title="Yayın durumu" description="Taslak → Yayında → Arşiv. Geri dönüş yoktur; her geçiş denetim kaydına işlenir." />
              <CardBody className="flex flex-wrap items-center gap-3">
                <StatusBadge status={e.status} labels={EVENT_STATUS_LABEL} />
                {e.status === "DRAFT" && (
                  <>
                    <ActionButton action={changeStatusAction} fields={{ eventId, to: "PUBLISHED" }} className="btn-primary btn-sm" confirm="Etkinlik herkese açık olarak yayınlanacak. Devam edilsin mi?">Yayınla</ActionButton>
                    <Link href={`/etkinlik/${e.slug}?onizleme=1`} className="link text-sm">Önizle</Link>
                  </>
                )}
                {e.status === "PUBLISHED" && (
                  <ActionButton action={changeStatusAction} fields={{ eventId, to: "ARCHIVED" }} className="btn-danger btn-sm" confirm="Etkinlik arşivlenecek ve ARTIK DÜZENLENEMEYECEK. Bu işlem geri alınamaz. Emin misiniz?">Arşivle</ActionButton>
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Genel bilgiler" />
              <CardBody>
                <ActionForm action={updateGeneralAction} className="grid gap-4 sm:grid-cols-2">
                  <H n={eventId} />
                  <Field label="Etkinlik adı" htmlFor="name" required className="sm:col-span-2"><input id="name" name="name" defaultValue={e.name} required minLength={3} maxLength={120} className="input" /></Field>
                  <Field label="Yıl" htmlFor="year" required><input id="year" name="year" type="number" min={2000} max={2100} defaultValue={e.year} required className="input" /></Field>
                  <Field label="Adres (slug)" htmlFor="slug" required hint={`/etkinlik/${e.slug}`}><input id="slug" name="slug" defaultValue={e.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" className="input font-mono" /></Field>
                  <Field label="Açıklama" htmlFor="description" required className="sm:col-span-2"><textarea id="description" name="description" rows={5} defaultValue={e.description} required minLength={10} maxLength={5000} className="input" /></Field>
                  <Field label="Konum" htmlFor="location" required><input id="location" name="location" defaultValue={e.location} required className="input" /></Field>
                  <Field label="İletişim" htmlFor="contact" required><input id="contact" name="contact" defaultValue={e.contact} required className="input" /></Field>
                  <Field label="Kurallar" htmlFor="rules" className="sm:col-span-2"><textarea id="rules" name="rules" rows={6} defaultValue={e.rules} maxLength={10000} className="input" /></Field>
                  <div className="sm:col-span-2"><SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton></div>
                </ActionForm>
              </CardBody>
            </Card>
          </div>
        )}

        {tab === "takvim" && (
          <Card>
            <CardHeader title="Takvim" description="Saatler Türkiye saatidir. Sıra: başvuru başlangıcı < bitişi ≤ eğitim başlangıcı ≤ bitişi ≤ jam başlangıcı < bitişi ≤ sonuç ilanı." />
            <CardBody>
              <ActionForm action={updateScheduleAction} className="grid gap-4 sm:grid-cols-2">
                <H n={eventId} />
                {SCHEDULE_FIELDS.map((f) => (
                  <Field key={f.key} label={f.label} htmlFor={f.key} required><input id={f.key} name={f.key} type="datetime-local" defaultValue={toIstanbulInput(e[f.key])} required className="input" /></Field>
                ))}
                <div className="sm:col-span-2"><SubmitButton pendingText="Kaydediliyor…">Takvimi kaydet</SubmitButton></div>
              </ActionForm>
            </CardBody>
          </Card>
        )}

        {tab === "kontenjan" && (
          <Card>
            <CardHeader title="Kontenjan ve onay süresi" />
            <CardBody>
              <ActionForm action={updateQuotaAction} className="grid gap-4 sm:grid-cols-3">
                <H n={eventId} />
                <Field label="Programcı kontenjanı" htmlFor="programmerQuota" required><input id="programmerQuota" name="programmerQuota" type="number" min={0} max={500} defaultValue={e.programmerQuota} required className="input" /></Field>
                <Field label="Tasarımcı kontenjanı" htmlFor="designerQuota" required><input id="designerQuota" name="designerQuota" type="number" min={0} max={500} defaultValue={e.designerQuota} required className="input" /></Field>
                <Field label="Katılım onay süresi (gün)" htmlFor="confirmDeadlineDays" required hint="Kabul edilenlerin yanıt verme süresi"><input id="confirmDeadlineDays" name="confirmDeadlineDays" type="number" min={1} max={30} defaultValue={e.confirmDeadlineDays} required className="input" /></Field>
                <div className="sm:col-span-3"><SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton></div>
              </ActionForm>
            </CardBody>
          </Card>
        )}

        {tab === "yapilandirma" && <ConfigTab eventId={eventId} e={e} />}

        {tab === "gorunurluk" && (
          <Card>
            <CardHeader title="Herkese açık sayfa görünürlüğü" description="Etkinlik sayfasında hangi bölümlerin gösterileceği." />
            <CardBody>
              {(() => {
                const v = parseCfg(visibilityConfigSchema, e.visibilityConfig);
                const items: [keyof typeof v, string][] = [["showOrganizers", "Organizatörleri göster"], ["showInstructors", "Eğitmenleri göster"], ["showSponsors", "Sponsorları göster"], ["showFaq", "SSS bölümünü göster"], ["showCountdown", "Geri sayımı göster"]];
                return (
                  <ActionForm action={updateConfigAction} className="space-y-3">
                    <H n={eventId} /><input type="hidden" name="kind" value="visibility" />
                    {items.map(([k, label]) => (
                      <label key={k} className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm"><input type="checkbox" name={k} defaultChecked={v[k]} className="h-4 w-4 accent-[rgb(var(--brand))]" /> {label}</label>
                    ))}
                    <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
                  </ActionForm>
                );
              })()}
            </CardBody>
          </Card>
        )}

        {tab === "sss" && <FaqTab eventId={eventId} />}
      </fieldset>
    </>
  );
}

function ConfigTab({ eventId, e }: { eventId: string; e: { selectionConfig: string; attendanceConfig: string; certificateConfig: string } }) {
  const sel = parseCfg(selectionConfigSchema, e.selectionConfig), att = parseCfg(attendanceConfigSchema, e.attendanceConfig), cert = parseCfg(certificateConfigSchema, e.certificateConfig);
  const hid = (kind: string) => (<><input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="kind" value={kind} /></>);
  const step = "any";
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Seçim puanlaması" description="Başvuru sıralamasında kullanılan bonuslar." />
        <CardBody>
          <ActionForm action={updateConfigAction} className="space-y-4">
            {hid("selection")}
            <Field label="Öncelikli sınıflar" htmlFor="priorityYears" hint="Virgülle ayırın, örn. 2,3"><input id="priorityYears" name="priorityYears" defaultValue={sel.priorityYears.join(",")} className="input" /></Field>
            <Field label="Öncelik bonusu (puan)" htmlFor="priorityBonus"><input id="priorityBonus" name="priorityBonus" type="number" step={step} min={0} max={100} defaultValue={sel.priorityBonus} className="input" /></Field>
            <Field label="Önceden reddedilmiş bonusu (puan)" htmlFor="rejectedBonus"><input id="rejectedBonus" name="rejectedBonus" type="number" step={step} min={0} max={100} defaultValue={sel.rejectedBonus} className="input" /></Field>
            <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Devam (yoklama) kuralları" />
        <CardBody>
          <ActionForm action={updateConfigAction} className="space-y-4">
            {hid("attendance")}
            <Field label="Devam eşiği (%)" htmlFor="threshold"><input id="threshold" name="threshold" type="number" step={step} min={0} max={100} defaultValue={att.threshold} className="input" /></Field>
            <Field label="Uyarı eşiği (%)" htmlFor="warnBelow" hint="Bu orandan düşük devam edenler uyarılır"><input id="warnBelow" name="warnBelow" type="number" step={step} min={0} max={100} defaultValue={att.warnBelow} className="input" /></Field>
            <Field label="Geç kalma katsayısı (0–1)" htmlFor="lateCountsAs"><input id="lateCountsAs" name="lateCountsAs" type="number" step={step} min={0} max={1} defaultValue={att.lateCountsAs} className="input" /></Field>
            <Field label="Mazeretli katsayısı (0–1)" htmlFor="excusedCountsAs"><input id="excusedCountsAs" name="excusedCountsAs" type="number" step={step} min={0} max={1} defaultValue={att.excusedCountsAs} className="input" /></Field>
            <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader title="Belge (sertifika) koşulları" />
        <CardBody>
          <ActionForm action={updateConfigAction} className="grid gap-4 sm:grid-cols-2">
            {hid("certificate")}
            <Field label="Katılım belgesi için en az devam (%)" htmlFor="participantMinAttendance"><input id="participantMinAttendance" name="participantMinAttendance" type="number" step={step} min={0} max={100} defaultValue={cert.participantMinAttendance} className="input" /></Field>
            <label className="flex items-center gap-3 self-end rounded-xl border border-border p-3 text-sm"><input type="checkbox" name="requireSubmission" defaultChecked={cert.requireSubmission} className="h-4 w-4 accent-[rgb(var(--brand))]" /> Oyun teslimi şartı</label>
            <div className="sm:col-span-2"><SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton></div>
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}

async function FaqTab({ eventId }: { eventId: string }) {
  const faqs = await db.faq.findMany({ where: { eventId }, orderBy: [{ order: "asc" }, { id: "asc" }] });
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Yeni soru ekle" />
        <CardBody>
          <ActionForm action={saveFaqAction} resetOnSuccess className="space-y-4">
            <input type="hidden" name="eventId" value={eventId} />
            <Field label="Soru" htmlFor="q-new" required><input id="q-new" name="question" required maxLength={300} className="input" /></Field>
            <Field label="Cevap" htmlFor="a-new" required><textarea id="a-new" name="answer" rows={3} required maxLength={3000} className="input" /></Field>
            <SubmitButton pendingText="Ekleniyor…">Ekle</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>
      {faqs.length === 0 ? <EmptyState title="Henüz soru yok" description="Sık sorulan soruları ekleyin; etkinlik sayfasında akordeon olarak görünür." /> : (
        <ul className="space-y-3">
          {faqs.map((f, i) => (
            <li key={f.id} className="card p-4">
              <ActionForm action={saveFaqAction} className="space-y-3">
                <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="id" value={f.id} />
                <Field label={`Soru ${i + 1}`} htmlFor={`q-${f.id}`}><input id={`q-${f.id}`} name="question" defaultValue={f.question} required maxLength={300} className="input" /></Field>
                <Field label="Cevap" htmlFor={`a-${f.id}`}><textarea id={`a-${f.id}`} name="answer" rows={3} defaultValue={f.answer} required maxLength={3000} className="input" /></Field>
                <SubmitButton className="btn-secondary btn-sm" pendingText="Kaydediliyor…">Güncelle</SubmitButton>
              </ActionForm>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <ActionButton action={moveFaqAction} fields={{ eventId, id: f.id, dir: "up" }} className="btn-ghost btn-sm"><ArrowUp className="h-3.5 w-3.5" aria-label="Yukarı taşı" /></ActionButton>
                <ActionButton action={moveFaqAction} fields={{ eventId, id: f.id, dir: "down" }} className="btn-ghost btn-sm"><ArrowDown className="h-3.5 w-3.5" aria-label="Aşağı taşı" /></ActionButton>
                <span className="ml-auto" />
                <ActionButton action={deleteFaqAction} fields={{ eventId, id: f.id }} className="btn-danger btn-sm" confirm="Bu soru silinecek. Emin misiniz?"><Trash2 className="h-3.5 w-3.5" aria-hidden /> Sil</ActionButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
