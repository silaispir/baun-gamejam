import Link from "next/link";
import { ArrowRight, CalendarDays, CalendarPlus, ExternalLink, Gamepad2, Inbox, MapPin, Users } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { EVENT_STATUS_LABEL } from "@/lib/constants";
import { eventPhase, PHASE_LABEL } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, EmptyState, Field, PageHeader, StatusBadge } from "@/components/ui";
import { CountUp } from "@/components/home/motion";
import { SCHEDULE_FIELDS } from "@/components/events/schedule";
import { loadTheme } from "@/components/events/data";
import { createEventAction } from "@/server/admin";

const ORDER = ["UPCOMING", "APPLICATION", "SELECTION", "TRAINING", "JAM", "JUDGING", "COMPLETED", "ARCHIVED"];
const STEPS = ["Başvuru", "Seçim", "Eğitim", "Jam", "Sonuç"];

export default async function AdminEventsPage() {
  await requireAdmin();
  const events = await db.event.findMany({
    orderBy: [{ year: "desc" }, { createdAt: "desc" }],
    include: { _count: { select: { applications: true, teams: true, games: true } }, roles: { where: { role: "ORGANIZER", active: true }, select: { user: { select: { name: true } } } } },
  });
  const yearNow = new Date().getFullYear();
  const [users, apps, games] = await Promise.all([db.user.count(), db.application.count(), db.game.count()]);
  const live = events.filter((e) => e.status === "PUBLISHED").length;
  // Yalnızca görsel: kart şeridi için etkinlik tema rengi (yoksa mercan)
  const themes = new Map(await Promise.all(events.map(async (e) => [e.id, (await loadTheme(e.id).catch(() => null))?.primaryColor] as const)));

  return (
    <>
      <PageHeader eyebrow="Sistem yönetimi" title="Etkinlikler" description="Tüm etkinlikleri yönetin, yeni etkinlik oluşturun veya önceki etkinlikten ayarları kopyalayın." />

      <section className="ink-panel mb-10 p-6 sm:p-8" aria-label="Sistem özeti">
        <div className="grid items-end gap-8 lg:grid-cols-[auto_1fr]">
          <div>
            <p className="ink-chip"><span className="live-dot" aria-hidden /> {`${live} yayında`}</p>
            <p className="big-num mt-4 text-[72px] text-[rgb(var(--coral))] sm:text-[96px]"><CountUp value={events.length} duration={1000} /></p>
            <p className="ink-muted mt-1 flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em]"><CalendarDays className="h-3.5 w-3.5" aria-hidden /> Etkinlik</p>
          </div>
          <dl className="stagger grid gap-x-4 gap-y-5 sm:grid-cols-3 lg:justify-self-end">
            {[{ l: "Kullanıcı", v: users, icon: <Users className="h-3.5 w-3.5" aria-hidden /> }, { l: "Toplam başvuru", v: apps, icon: <Inbox className="h-3.5 w-3.5" aria-hidden /> }, { l: "Teslim edilen oyun", v: games, icon: <Gamepad2 className="h-3.5 w-3.5" aria-hidden /> }].map((x, i) => (
              <div key={x.l} className="ink-stat lg:min-w-[150px]" style={{ ["--i" as string]: i }}>
                <dd className="big-num text-[38px] sm:text-[44px]"><CountUp value={x.v} duration={1100} /></dd>
                <dt className="ink-muted mt-1.5 flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em]">{x.icon}{x.l}</dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mb-12" aria-labelledby="tum-baslik">
        <div className="sec-head"><span className="sec-no">01</span><h2 id="tum-baslik">Tüm etkinlikler</h2></div>
        <p className="mb-5 text-[13px] text-muted">Taslak, yayında ve arşivlenmiş etkinlikler; yıl ve oluşturma sırasına göre</p>
        {events.length === 0 ? <EmptyState title="Henüz etkinlik yok" description="Aşağıdaki formla ilk etkinliği oluşturun." /> : (
          <ul className="grid gap-4 xl:grid-cols-2">
            {events.map((e) => {
              const orgs = [...new Set(e.roles.map((r) => r.user.name))];
              const ph = eventPhase(e);
              const step = Math.max(0, Math.min(5, ORDER.indexOf(ph)));
              return (
                <li key={e.id} className="ws-card card lift flex flex-col p-5 pl-7" style={{ ["--ev" as string]: themes.get(e.id) }}>
                  <div className="flex items-start gap-4">
                    <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[rgb(var(--mark-ink))] text-center leading-none text-[#fffdf9] dark:bg-white/10">
                      <span className="font-display text-[15px] font-semibold">{e.year}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="break-words font-display text-[19px] font-semibold leading-tight tracking-tight">{e.name}</h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={e.status} labels={EVENT_STATUS_LABEL} />
                        <Badge>{PHASE_LABEL[ph]}</Badge>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted">
                    <span className="font-mono">/{e.slug}</span>
                    <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" aria-hidden /> Jam {fmtDate(e.jamStart)}</span>
                    {e.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" aria-hidden /> <span className="max-w-[220px] truncate">{e.location}</span></span>}
                  </div>
                  <div className="mt-1 text-xs">{orgs.length ? <span className="text-muted">Organizatör: <span className="text-fg/80">{orgs.join(", ")}</span></span> : <span className="text-warning">Organizatör atanmadı</span>}</div>

                  <div className="mt-5" aria-label={`Aşama: ${PHASE_LABEL[ph]}`}>
                    <div className="flex gap-1.5">{STEPS.map((l, i) => <span key={l} className="ws-step">{i < step && <i style={{ animationDelay: `${250 + i * 110}ms` }} />}</span>)}</div>
                    <div className="mt-2 grid grid-cols-5 gap-1.5 font-mono text-[9.5px] uppercase tracking-wider text-muted">{STEPS.map((l, i) => <span key={l} className={i === step - 1 ? "font-semibold text-fg" : ""}>{l}</span>)}</div>
                  </div>

                  <div className="mt-5 flex flex-1 flex-wrap items-end justify-between gap-4 border-t border-border/70 pt-4">
                    <dl className="flex gap-6">
                      {[["Başvuru", e._count.applications], ["Takım", e._count.teams], ["Oyun", e._count.games]].map(([l, n]) => (
                        <div key={l as string}><dd className="big-num text-[24px]">{n}</dd><dt className="mt-1 font-mono text-[10px] uppercase tracking-wider text-muted">{l}</dt></div>
                      ))}
                    </dl>
                    <div className="flex shrink-0 items-center gap-1">
                      <Link href={`/panel/e/${e.id}`} className="btn-secondary btn-sm group">Yönet <ArrowRight className="nudge h-3.5 w-3.5" aria-hidden /></Link>
                      <Link href={`/etkinlik/${e.slug}${e.status === "DRAFT" ? "?onizleme=1" : ""}`} className="btn-ghost btn-sm" aria-label={`${e.name} sayfasını aç`} title="Etkinlik sayfası"><ExternalLink className="h-3.5 w-3.5" /></Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="yeni-baslik">
        <div className="sec-head"><span className="sec-no">02</span><h2 id="yeni-baslik">Yeni etkinlik</h2></div>
        <Card>
          <CardBody className="sm:p-7">
            <div className="mb-7 flex items-start gap-3">
              <span className="kit-ico h-10 w-10"><CalendarPlus className="h-4 w-4" aria-hidden /></span>
              <p className="max-w-2xl text-[13px] leading-relaxed text-muted">Etkinlik taslak olarak açılır. Aynı yılda birden fazla etkinlik oluşturulabilir. Oluşturan yönetici otomatik organizatör olmaz.</p>
            </div>
            <ActionForm action={createEventAction} confirm="Yeni etkinlik taslak olarak oluşturulacak. Devam edilsin mi?" className="space-y-8">
              <div>
                <p className="eyebrow mb-3 flex items-center gap-2"><span className="text-[rgb(var(--coral-deep))]">A</span> Kimlik</p>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Etkinlik adı" htmlFor="name" required className="sm:col-span-2"><input id="name" name="name" required minLength={3} maxLength={120} className="input" /></Field>
                  <Field label="Yıl" htmlFor="year" required><input id="year" name="year" type="number" min={2000} max={2100} defaultValue={yearNow} required className="input" /></Field>
                  <Field label="Adres (slug)" htmlFor="slug" hint="Boş bırakılırsa addan üretilir" className="sm:col-span-1"><input id="slug" name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" className="input font-mono" /></Field>
                  <Field label="Önceki etkinlikten kopyala" htmlFor="copyFromId" hint="Ayarlar, JSON yapılandırmalar, aktif tema (v1), SSS, form alanları, ölçütler ve genel ücret tarifeleri kopyalanır. Katılımcı/başvuru/takım kopyalanmaz." className="sm:col-span-2">
                    <select id="copyFromId" name="copyFromId" className="input" defaultValue=""><option value="">Sıfırdan oluştur</option>{events.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.year})</option>)}</select>
                  </Field>
                </div>
              </div>
              <div className="rounded-2xl bg-surface-2/50 p-4 sm:p-5">
                <h3 className="eyebrow mb-3 flex items-center gap-2"><span className="text-[rgb(var(--coral-deep))]">B</span> Takvim (Türkiye saati)</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {SCHEDULE_FIELDS.map((f) => <Field key={f.key} label={f.label} htmlFor={`n-${f.key}`} required><input id={`n-${f.key}`} name={f.key} type="datetime-local" required className="input" /></Field>)}
                </div>
              </div>
              <div>
                <p className="eyebrow mb-3 flex items-center gap-2"><span className="text-[rgb(var(--coral-deep))]">C</span> Ayrıntılar</p>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Açıklama" htmlFor="description" hint="Kopyalamada boşsa kaynaktan alınır" className="sm:col-span-3"><textarea id="description" name="description" rows={3} maxLength={5000} className="input" /></Field>
                  <Field label="Konum" htmlFor="location"><input id="location" name="location" maxLength={160} className="input" /></Field>
                  <Field label="İletişim" htmlFor="contact"><input id="contact" name="contact" maxLength={300} className="input" /></Field>
                  <Field label="Organizatör e-postası" htmlFor="organizerEmail" hint="İsteğe bağlı; kayıtlı kullanıcı olmalı"><input id="organizerEmail" name="organizerEmail" type="email" className="input" /></Field>
                  <Field label="Programcı kontenjanı" htmlFor="programmerQuota"><input id="programmerQuota" name="programmerQuota" type="number" min={0} max={500} className="input" placeholder="Örn. 16" /></Field>
                  <Field label="Tasarımcı kontenjanı" htmlFor="designerQuota"><input id="designerQuota" name="designerQuota" type="number" min={0} max={500} className="input" placeholder="Örn. 8" /></Field>
                  <Field label="Onay süresi (gün)" htmlFor="confirmDeadlineDays"><input id="confirmDeadlineDays" name="confirmDeadlineDays" type="number" min={1} max={30} className="input" placeholder="Örn. 3" /></Field>
                </div>
              </div>
              <SubmitButton pendingText="Oluşturuluyor…">Etkinliği oluştur</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      </section>
    </>
  );
}
