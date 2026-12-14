import Link from "next/link";
import { ArrowDown, ArrowUp, Check, Lock, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { eventPage } from "@/lib/event-context";
import { EVENT_STATUS_LABEL } from "@/lib/constants";
import { attendanceConfigSchema, certificateConfigSchema, parseCfg, selectionConfigSchema, visibilityConfigSchema } from "@/lib/settings";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { EmptyState, Field, PageHeader, StatusBadge, Tabs } from "@/components/ui";
import { SCHEDULE_FIELDS, toIstanbulInput } from "@/components/events/schedule";
import {
  changeStatusAction, deleteFaqAction, moveFaqAction, saveFaqAction, updateConfigAction,
  updateGeneralAction, updateQuotaAction, updateScheduleAction,
} from "@/server/events";

const TABS = [
  { key: "genel", label: "Genel" }, { key: "takvim", label: "Takvim" }, { key: "kontenjan", label: "Kontenjan" },
  { key: "yapilandirma", label: "Yapılandırma" }, { key: "sss", label: "SSS" }, { key: "gorunurluk", label: "Görünürlük" },
];

/** Ayar satırı: solda numara + başlık + açıklama, sağda denetimler. */
function Row({ no, title, description, children }: { no: string; title: string; description?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-4 border-t border-fg/10 pt-8 first:border-t-0 first:pt-0 lg:grid-cols-[260px_minmax(0,1fr)]">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <span className="font-mono text-[11px] text-[rgb(var(--coral-text))]">{no}</span>
        <h2 className="mt-1 font-display text-[21px] font-semibold leading-tight tracking-[-0.02em]">{title}</h2>
        {description && <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{description}</p>}
      </div>
      <div className="card min-w-0 p-5 sm:p-6">{children}</div>
    </section>
  );
}

export default async function SettingsPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const [{ eventId }, sp] = await Promise.all([params, searchParams]);
  const { event: e } = await eventPage(eventId, ["ORGANIZER"]);
  const tab = TABS.some((t) => t.key === sp.tab) ? sp.tab! : "genel";
  const archived = e.status === "ARCHIVED";
  const H = ({ n }: { n: string }) => <input type="hidden" name="eventId" value={n} />;
  const STAGES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
  const stage = Math.max(0, STAGES.indexOf(e.status as (typeof STAGES)[number]));

  return (
    <>
      <PageHeader title="Etkinlik ayarları" description="Bilgiler, takvim, kontenjan ve görünürlük. Değişiklikler denetim kaydına işlenir." actions={<StatusBadge status={e.status} labels={EVENT_STATUS_LABEL} />} />
      {archived && <p role="status" className="mb-6 flex items-center gap-2 alert alert-brand text-sm text-brand"><Lock className="h-4 w-4" aria-hidden /> Bu etkinlik arşivlendi; geçmiş kayıt bütünlüğü için düzenlenemez.</p>}
      <Tabs active={tab} items={TABS.map((t) => ({ ...t, href: `/panel/e/${eventId}/ayarlar?tab=${t.key}` }))} />

      <fieldset disabled={archived} className="min-w-0 border-0 p-0">
        {tab === "genel" && (
          <div className="space-y-10">
            {/* Yayın durumu */}
            <section className="ink-panel p-6 sm:p-8" aria-labelledby="yayin-baslik">
              <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
                <div>
                  <h2 id="yayin-baslik" className="ink-muted font-mono text-[11px] uppercase tracking-[0.16em]">Yayın durumu</h2>
                  <p className="big-num pop-in mt-3 text-[44px] sm:text-[60px]">{EVENT_STATUS_LABEL[e.status] ?? e.status}</p>
                  <p className="ink-muted mt-3 max-w-xl text-sm leading-relaxed">Taslak → Yayında → Arşiv. Geri dönüş yoktur; her geçiş denetim kaydına işlenir.</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge status={e.status} labels={EVENT_STATUS_LABEL} />
                  {e.status === "DRAFT" && (
                    <>
                      <ActionButton action={changeStatusAction} fields={{ eventId, to: "PUBLISHED" }} className="btn rounded-full bg-[rgb(var(--coral))] px-5 font-semibold text-[rgb(var(--mark-ink))] hover:brightness-105" confirm="Etkinlik herkese açık olarak yayınlanacak. Devam edilsin mi?">Yayınla</ActionButton>
                      <Link href={`/etkinlik/${e.slug}?onizleme=1`} className="text-sm font-medium text-white underline decoration-[rgb(var(--coral))] underline-offset-4">Önizle</Link>
                    </>
                  )}
                  {e.status === "PUBLISHED" && (
                    <ActionButton action={changeStatusAction} fields={{ eventId, to: "ARCHIVED" }} className="btn-danger btn-sm" confirm="Etkinlik arşivlenecek ve ARTIK DÜZENLENEMEYECEK. Bu işlem geri alınamaz. Emin misiniz?">Arşivle</ActionButton>
                  )}
                </div>
              </div>
              <ol className="mt-8 grid grid-cols-3 gap-2" aria-label="Yayın aşamaları">
                {STAGES.map((s, i) => (
                  <li key={s} aria-current={i === stage ? "step" : undefined}>
                    <span className="block h-1.5 overflow-hidden rounded-full bg-white/15">{i <= stage && <span className="bar-fill block h-full rounded-full bg-[rgb(var(--coral))]" style={{ animationDelay: `${250 + i * 160}ms` }} />}</span>
                    <span className={`mt-2.5 flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] ${i === stage ? "text-white" : "ink-muted"}`}>{i < stage && <Check className="h-3 w-3 text-[rgb(var(--coral))]" aria-hidden />}{EVENT_STATUS_LABEL[s] ?? s}</span>
                  </li>
                ))}
              </ol>
            </section>

            <ActionForm action={updateGeneralAction} className="space-y-8">
              <H n={eventId} />
              <Row no="01" title="Genel bilgiler" description="Etkinliğin adı, yılı ve herkese açık adresi.">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Etkinlik adı" htmlFor="name" required className="sm:col-span-2"><input id="name" name="name" defaultValue={e.name} required minLength={3} maxLength={120} className="input" /></Field>
                  <Field label="Yıl" htmlFor="year" required><input id="year" name="year" type="number" min={2000} max={2100} defaultValue={e.year} required className="input" /></Field>
                  <Field label="Adres (slug)" htmlFor="slug" required hint={`/etkinlik/${e.slug}`}><input id="slug" name="slug" defaultValue={e.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" className="input font-mono" /></Field>
                </div>
              </Row>
              <Row no="02" title="Tanıtım" description="Etkinlik sayfasında görünen açıklama, konum ve iletişim bilgisi.">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Açıklama" htmlFor="description" required className="sm:col-span-2"><textarea id="description" name="description" rows={5} defaultValue={e.description} required minLength={10} maxLength={5000} className="input" /></Field>
                  <Field label="Konum" htmlFor="location" required><input id="location" name="location" defaultValue={e.location} required className="input" /></Field>
                  <Field label="İletişim" htmlFor="contact" required><input id="contact" name="contact" defaultValue={e.contact} required className="input" /></Field>
                </div>
              </Row>
              <Row no="03" title="Kurallar" description="Katılımcıların uyması gereken genel etkinlik kuralları.">
                <Field label="Kurallar" htmlFor="rules"><textarea id="rules" name="rules" rows={6} defaultValue={e.rules} maxLength={10000} className="input" /></Field>
              </Row>
              <div className="flex justify-end border-t border-fg/10 pt-6"><SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton></div>
            </ActionForm>
          </div>
        )}

        {tab === "takvim" && (
          <Row no="01" title="Takvim" description="Saatler Türkiye saatidir. Sıra: başvuru başlangıcı < bitişi ≤ eğitim başlangıcı ≤ bitişi ≤ jam başlangıcı < bitişi ≤ sonuç ilanı.">
            <ActionForm action={updateScheduleAction} className="space-y-6">
              <H n={eventId} />
              <ol className="tl">
                {SCHEDULE_FIELDS.map((f, i) => (
                  <li key={f.key} data-on={e[f.key] && e[f.key] <= new Date() ? "" : undefined} style={{ ["--i" as string]: i }}>
                    <Field label={f.label} htmlFor={f.key} required className="max-w-sm"><input id={f.key} name={f.key} type="datetime-local" defaultValue={toIstanbulInput(e[f.key])} required className="input" /></Field>
                  </li>
                ))}
              </ol>
              <div><SubmitButton pendingText="Kaydediliyor…">Takvimi kaydet</SubmitButton></div>
            </ActionForm>
          </Row>
        )}

        {tab === "kontenjan" && (
          <Row no="01" title="Kontenjan ve onay süresi" description="Kategori başına kabul edilecek katılımcı sayısı ve kabul edilenlerin yanıt süresi.">
            <ActionForm action={updateQuotaAction} className="grid gap-4 sm:grid-cols-3">
              <H n={eventId} />
              <Field label="Programcı kontenjanı" htmlFor="programmerQuota" required><input id="programmerQuota" name="programmerQuota" type="number" min={0} max={500} defaultValue={e.programmerQuota} required className="input font-mono text-[17px]" /></Field>
              <Field label="Tasarımcı kontenjanı" htmlFor="designerQuota" required><input id="designerQuota" name="designerQuota" type="number" min={0} max={500} defaultValue={e.designerQuota} required className="input font-mono text-[17px]" /></Field>
              <Field label="Katılım onay süresi (gün)" htmlFor="confirmDeadlineDays" required hint="Kabul edilenlerin yanıt verme süresi"><input id="confirmDeadlineDays" name="confirmDeadlineDays" type="number" min={1} max={30} defaultValue={e.confirmDeadlineDays} required className="input font-mono text-[17px]" /></Field>
              <div className="sm:col-span-3"><SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton></div>
            </ActionForm>
          </Row>
        )}

        {tab === "yapilandirma" && <ConfigTab eventId={eventId} e={e} />}

        {tab === "gorunurluk" && (
          <Row no="01" title="Herkese açık sayfa görünürlüğü" description="Etkinlik sayfasında hangi bölümlerin gösterileceği.">
            {(() => {
              const v = parseCfg(visibilityConfigSchema, e.visibilityConfig);
              const items: [keyof typeof v, string][] = [["showOrganizers", "Organizatörleri göster"], ["showInstructors", "Eğitmenleri göster"], ["showSponsors", "Sponsorları göster"], ["showFaq", "SSS bölümünü göster"], ["showCountdown", "Geri sayımı göster"]];
              return (
                <ActionForm action={updateConfigAction} className="space-y-5">
                  <H n={eventId} /><input type="hidden" name="kind" value="visibility" />
                  <div className="stagger grid gap-2.5 sm:grid-cols-2">
                    {items.map(([k, label], i) => (
                      <label key={k} style={{ ["--i" as string]: i }} className="flex cursor-pointer items-center gap-3 rounded-2xl border border-fg/10 p-3.5 text-sm transition-colors hover:border-[rgb(var(--coral)/0.6)] has-[:checked]:border-[rgb(var(--coral)/0.6)] has-[:checked]:bg-[rgb(var(--coral)/0.07)]"><input type="checkbox" name={k} defaultChecked={v[k]} className="h-4 w-4 accent-[rgb(var(--coral))]" /> {label}</label>
                    ))}
                  </div>
                  <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
                </ActionForm>
              );
            })()}
          </Row>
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
    <div className="space-y-8">
      <Row no="01" title="Seçim puanlaması" description="Başvuru sıralamasında kullanılan bonuslar.">
        <ActionForm action={updateConfigAction} className="space-y-4">
          {hid("selection")}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Öncelikli sınıflar" htmlFor="priorityYears" hint="Virgülle ayırın, örn. 2,3"><input id="priorityYears" name="priorityYears" defaultValue={sel.priorityYears.join(",")} className="input" /></Field>
            <Field label="Öncelik bonusu (puan)" htmlFor="priorityBonus"><input id="priorityBonus" name="priorityBonus" type="number" step={step} min={0} max={100} defaultValue={sel.priorityBonus} className="input" /></Field>
            <Field label="Önceden reddedilmiş bonusu (puan)" htmlFor="rejectedBonus"><input id="rejectedBonus" name="rejectedBonus" type="number" step={step} min={0} max={100} defaultValue={sel.rejectedBonus} className="input" /></Field>
          </div>
          <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
        </ActionForm>
      </Row>
      <Row no="02" title="Devam (yoklama) kuralları" description="Devam oranının nasıl hesaplanacağı ve kimlerin uyarılacağı.">
        <ActionForm action={updateConfigAction} className="space-y-4">
          {hid("attendance")}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Devam eşiği (%)" htmlFor="threshold"><input id="threshold" name="threshold" type="number" step={step} min={0} max={100} defaultValue={att.threshold} className="input" /></Field>
            <Field label="Uyarı eşiği (%)" htmlFor="warnBelow" hint="Bu orandan düşük devam edenler uyarılır"><input id="warnBelow" name="warnBelow" type="number" step={step} min={0} max={100} defaultValue={att.warnBelow} className="input" /></Field>
            <Field label="Geç kalma katsayısı (0–1)" htmlFor="lateCountsAs"><input id="lateCountsAs" name="lateCountsAs" type="number" step={step} min={0} max={1} defaultValue={att.lateCountsAs} className="input" /></Field>
            <Field label="Mazeretli katsayısı (0–1)" htmlFor="excusedCountsAs"><input id="excusedCountsAs" name="excusedCountsAs" type="number" step={step} min={0} max={1} defaultValue={att.excusedCountsAs} className="input" /></Field>
            <Field label="Geç sayılma süresi (dk)" htmlFor="lateAfterMin" hint="Oturum başlangıcından bu kadar dakika sonra QR okutan “geç katıldı” sayılır" className="sm:col-span-2"><input id="lateAfterMin" name="lateAfterMin" type="number" step={1} min={0} max={240} defaultValue={att.lateAfterMin} className="input sm:max-w-[calc(50%-0.5rem)]" /></Field>
          </div>
          <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
        </ActionForm>
      </Row>
      <Row no="03" title="Belge (sertifika) koşulları" description="Katılım belgesi almak için gereken asgari koşullar.">
        <ActionForm action={updateConfigAction} className="grid gap-4 sm:grid-cols-2">
          {hid("certificate")}
          <Field label="Katılım belgesi için en az devam (%)" htmlFor="participantMinAttendance"><input id="participantMinAttendance" name="participantMinAttendance" type="number" step={step} min={0} max={100} defaultValue={cert.participantMinAttendance} className="input" /></Field>
          <label className="flex cursor-pointer items-center gap-3 self-end rounded-2xl border border-fg/10 p-3 text-sm transition-colors has-[:checked]:border-[rgb(var(--coral)/0.6)] has-[:checked]:bg-[rgb(var(--coral)/0.07)]"><input type="checkbox" name="requireSubmission" defaultChecked={cert.requireSubmission} className="h-4 w-4 accent-[rgb(var(--coral))]" /> Oyun teslimi şartı</label>
          <div className="sm:col-span-2"><SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton></div>
        </ActionForm>
      </Row>
    </div>
  );
}

async function FaqTab({ eventId }: { eventId: string }) {
  const faqs = await db.faq.findMany({ where: { eventId }, orderBy: [{ order: "asc" }, { id: "asc" }] });
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 lg:order-1">
        <div className="sec-head"><span className="sec-no">01</span><h2>Sorular</h2></div>
        {faqs.length === 0 ? <EmptyState title="Henüz soru yok" description="Sık sorulan soruları ekleyin; etkinlik sayfasında akordeon olarak görünür." /> : (
          <ul className="stagger space-y-3">
            {faqs.map((f, i) => (
              <li key={f.id} className="card grid gap-4 p-4 sm:grid-cols-[auto_1fr] sm:p-5" style={{ ["--i" as string]: Math.min(i, 8) }}>
                <span className="big-num text-[28px] text-fg/20" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
                <div className="min-w-0">
                  <ActionForm action={saveFaqAction} className="space-y-3">
                    <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="id" value={f.id} />
                    <Field label={`Soru ${i + 1}`} htmlFor={`q-${f.id}`}><input id={`q-${f.id}`} name="question" defaultValue={f.question} required maxLength={300} className="input" /></Field>
                    <Field label="Cevap" htmlFor={`a-${f.id}`}><textarea id={`a-${f.id}`} name="answer" rows={3} defaultValue={f.answer} required maxLength={3000} className="input" /></Field>
                    <SubmitButton className="btn-secondary btn-sm" pendingText="Kaydediliyor…">Güncelle</SubmitButton>
                  </ActionForm>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-dashed border-fg/15 pt-3">
                    <ActionButton action={moveFaqAction} fields={{ eventId, id: f.id, dir: "up" }} className="btn-ghost btn-sm"><ArrowUp className="h-3.5 w-3.5" aria-label="Yukarı taşı" /></ActionButton>
                    <ActionButton action={moveFaqAction} fields={{ eventId, id: f.id, dir: "down" }} className="btn-ghost btn-sm"><ArrowDown className="h-3.5 w-3.5" aria-label="Aşağı taşı" /></ActionButton>
                    <span className="ml-auto" />
                    <ActionButton action={deleteFaqAction} fields={{ eventId, id: f.id }} className="btn-danger btn-sm" confirm="Bu soru silinecek. Emin misiniz?"><Trash2 className="h-3.5 w-3.5" aria-hidden /> Sil</ActionButton>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <aside className="card p-5 sm:p-6 lg:sticky lg:top-24 lg:order-2" aria-labelledby="yeni-soru-baslik">
        <h2 id="yeni-soru-baslik" className="mb-5 font-display text-[19px] font-semibold tracking-tight">Yeni soru ekle</h2>
        <ActionForm action={saveFaqAction} resetOnSuccess className="space-y-4">
          <input type="hidden" name="eventId" value={eventId} />
          <Field label="Soru" htmlFor="q-new" required><input id="q-new" name="question" required maxLength={300} className="input" /></Field>
          <Field label="Cevap" htmlFor="a-new" required><textarea id="a-new" name="answer" rows={3} required maxLength={3000} className="input" /></Field>
          <SubmitButton pendingText="Ekleniyor…">Ekle</SubmitButton>
        </ActionForm>
      </aside>
    </div>
  );
}
