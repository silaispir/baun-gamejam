import Link from "next/link";
import { CalendarDays, CalendarPlus, ExternalLink, Gamepad2, Inbox, MapPin, Users } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { EVENT_STATUS_LABEL } from "@/lib/constants";
import { eventPhase, PHASE_LABEL } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, CardHeader, EmptyState, Field, PageHeader, Stat, StatusBadge } from "@/components/ui";
import { SCHEDULE_FIELDS } from "@/components/events/schedule";
import { createEventAction } from "@/server/admin";

export default async function AdminEventsPage() {
  await requireAdmin();
  const events = await db.event.findMany({
    orderBy: [{ year: "desc" }, { createdAt: "desc" }],
    include: { _count: { select: { applications: true, teams: true, games: true } }, roles: { where: { role: "ORGANIZER", active: true }, select: { user: { select: { name: true } } } } },
  });
  const yearNow = new Date().getFullYear();
  const [users, apps, games] = await Promise.all([db.user.count(), db.application.count(), db.game.count()]);
  const live = events.filter((e) => e.status === "PUBLISHED").length;

  return (
    <>
      <PageHeader eyebrow="Sistem yönetimi" title="Etkinlikler" description="Tüm etkinlikleri yönetin, yeni etkinlik oluşturun veya önceki etkinlikten ayarları kopyalayın." />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Etkinlik" value={events.length} icon={<CalendarDays className="h-4 w-4" />} hint={`${live} yayında`} />
        <Stat label="Kullanıcı" value={users} icon={<Users className="h-4 w-4" />} tone="accent" />
        <Stat label="Toplam başvuru" value={apps} icon={<Inbox className="h-4 w-4" />} />
        <Stat label="Teslim edilen oyun" value={games} icon={<Gamepad2 className="h-4 w-4" />} tone="success" />
      </div>

      <Card className="mb-8">
        <CardHeader title="Tüm etkinlikler" description="Taslak, yayında ve arşivlenmiş etkinlikler; yıl ve oluşturma sırasına göre" />
        {events.length === 0 ? <CardBody><EmptyState title="Henüz etkinlik yok" description="Aşağıdaki formla ilk etkinliği oluşturun." /></CardBody> : (
          <ul className="divide-y divide-border">
            {events.map((e) => {
              const orgs = [...new Set(e.roles.map((r) => r.user.name))];
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-lg border border-border bg-surface-2/60 text-center leading-none">
                    <span className="font-display text-sm font-semibold">{e.year}</span>
                  </div>
                  <div className="min-w-0 flex-1 basis-56">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{e.name}</span>
                      <StatusBadge status={e.status} labels={EVENT_STATUS_LABEL} />
                      <Badge>{PHASE_LABEL[eventPhase(e)]}</Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted">
                      <span className="font-mono">/{e.slug}</span>
                      <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" aria-hidden /> Jam {fmtDate(e.jamStart)}</span>
                      {e.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" aria-hidden /> <span className="max-w-[220px] truncate">{e.location}</span></span>}
                    </div>
                    <div className="mt-1 text-xs">{orgs.length ? <span className="text-muted">Organizatör: <span className="text-fg/80">{orgs.join(", ")}</span></span> : <span className="text-warning">Organizatör atanmadı</span>}</div>
                  </div>
                  <dl className="flex gap-5 text-center">
                    {[["Başvuru", e._count.applications], ["Takım", e._count.teams], ["Oyun", e._count.games]].map(([l, n]) => (
                      <div key={l as string}><dd className="font-display text-lg font-semibold tabular-nums leading-none">{n}</dd><dt className="mt-1 font-mono text-[10px] uppercase tracking-wider text-muted">{l}</dt></div>
                    ))}
                  </dl>
                  <div className="flex shrink-0 items-center gap-1">
                    <Link href={`/panel/e/${e.id}`} className="btn-secondary btn-sm">Yönet</Link>
                    <Link href={`/etkinlik/${e.slug}${e.status === "DRAFT" ? "?onizleme=1" : ""}`} className="btn-ghost btn-sm" aria-label={`${e.name} sayfasını aç`} title="Etkinlik sayfası"><ExternalLink className="h-3.5 w-3.5" /></Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title="Yeni etkinlik" icon={<CalendarPlus className="h-4 w-4" />} description="Etkinlik taslak olarak açılır. Aynı yılda birden fazla etkinlik oluşturulabilir. Oluşturan yönetici otomatik organizatör olmaz." />
        <CardBody>
          <ActionForm action={createEventAction} confirm="Yeni etkinlik taslak olarak oluşturulacak. Devam edilsin mi?" className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Etkinlik adı" htmlFor="name" required className="sm:col-span-2"><input id="name" name="name" required minLength={3} maxLength={120} className="input" /></Field>
              <Field label="Yıl" htmlFor="year" required><input id="year" name="year" type="number" min={2000} max={2100} defaultValue={yearNow} required className="input" /></Field>
              <Field label="Adres (slug)" htmlFor="slug" hint="Boş bırakılırsa addan üretilir" className="sm:col-span-1"><input id="slug" name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" className="input font-mono" /></Field>
              <Field label="Önceki etkinlikten kopyala" htmlFor="copyFromId" hint="Ayarlar, JSON yapılandırmalar, aktif tema (v1), SSS, form alanları, ölçütler ve genel ücret tarifeleri kopyalanır. Katılımcı/başvuru/takım kopyalanmaz." className="sm:col-span-2">
                <select id="copyFromId" name="copyFromId" className="input" defaultValue=""><option value="">Sıfırdan oluştur</option>{events.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.year})</option>)}</select>
              </Field>
            </div>
            <div>
              <h3 className="mb-3 text-sm font-semibold">Takvim (Türkiye saati)</h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {SCHEDULE_FIELDS.map((f) => <Field key={f.key} label={f.label} htmlFor={`n-${f.key}`} required><input id={`n-${f.key}`} name={f.key} type="datetime-local" required className="input" /></Field>)}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Açıklama" htmlFor="description" hint="Kopyalamada boşsa kaynaktan alınır" className="sm:col-span-3"><textarea id="description" name="description" rows={3} maxLength={5000} className="input" /></Field>
              <Field label="Konum" htmlFor="location"><input id="location" name="location" maxLength={160} className="input" /></Field>
              <Field label="İletişim" htmlFor="contact"><input id="contact" name="contact" maxLength={300} className="input" /></Field>
              <Field label="Organizatör e-postası" htmlFor="organizerEmail" hint="İsteğe bağlı; kayıtlı kullanıcı olmalı"><input id="organizerEmail" name="organizerEmail" type="email" className="input" /></Field>
              <Field label="Programcı kontenjanı" htmlFor="programmerQuota"><input id="programmerQuota" name="programmerQuota" type="number" min={0} max={500} className="input" placeholder="Örn. 16" /></Field>
              <Field label="Tasarımcı kontenjanı" htmlFor="designerQuota"><input id="designerQuota" name="designerQuota" type="number" min={0} max={500} className="input" placeholder="Örn. 8" /></Field>
              <Field label="Onay süresi (gün)" htmlFor="confirmDeadlineDays"><input id="confirmDeadlineDays" name="confirmDeadlineDays" type="number" min={1} max={30} className="input" placeholder="Örn. 3" /></Field>
            </div>
            <SubmitButton pendingText="Oluşturuluyor…">Etkinliği oluştur</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>
    </>
  );
}
