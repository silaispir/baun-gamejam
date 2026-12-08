import Link from "next/link";
import { CalendarPlus, ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { EVENT_STATUS_LABEL } from "@/lib/constants";
import { eventPhase, PHASE_LABEL } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { Badge, Card, CardBody, CardHeader, EmptyState, Field, PageHeader, StatusBadge, TableWrap } from "@/components/ui";
import { SCHEDULE_FIELDS } from "@/components/events/schedule";
import { createEventAction } from "@/server/admin";

export default async function AdminEventsPage() {
  await requireAdmin();
  const events = await db.event.findMany({
    orderBy: [{ year: "desc" }, { createdAt: "desc" }],
    include: { _count: { select: { applications: true, teams: true, games: true } }, roles: { where: { role: "ORGANIZER", active: true }, select: { user: { select: { name: true } } } } },
  });
  const yearNow = new Date().getFullYear();

  return (
    <>
      <PageHeader eyebrow="Sistem yönetimi" title="Etkinlikler" description="Tüm etkinlikleri yönetin, yeni etkinlik oluşturun veya önceki etkinlikten ayarları kopyalayın." />
      <Card className="mb-8">
        <TableWrap>
          {events.length === 0 ? <CardBody><EmptyState title="Henüz etkinlik yok" description="Aşağıdaki formla ilk etkinliği oluşturun." /></CardBody> : (
            <table className="table">
              <thead><tr><th>Etkinlik</th><th>Yıl</th><th>Durum</th><th>Aşama</th><th>Organizatör</th><th className="text-right">Başvuru</th><th className="text-right">Takım</th><th className="text-right">Oyun</th><th /></tr></thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id}>
                    <td><div className="font-medium">{e.name}</div><div className="text-xs text-muted">/{e.slug} · Jam {fmtDate(e.jamStart)}</div></td>
                    <td>{e.year}</td>
                    <td><StatusBadge status={e.status} labels={EVENT_STATUS_LABEL} /></td>
                    <td><Badge>{PHASE_LABEL[eventPhase(e)]}</Badge></td>
                    <td className="max-w-[200px] text-xs">{e.roles.length ? [...new Set(e.roles.map((r) => r.user.name))].join(", ") : <span className="text-warning">Atanmadı</span>}</td>
                    <td className="text-right tabular-nums">{e._count.applications}</td><td className="text-right tabular-nums">{e._count.teams}</td><td className="text-right tabular-nums">{e._count.games}</td>
                    <td className="whitespace-nowrap text-right">
                      <Link href={`/panel/e/${e.id}`} className="btn-secondary btn-sm">Yönet</Link>{" "}
                      <Link href={`/etkinlik/${e.slug}${e.status === "DRAFT" ? "?onizleme=1" : ""}`} className="btn-ghost btn-sm" aria-label={`${e.name} sayfasını aç`}><ExternalLink className="h-3.5 w-3.5" /></Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </TableWrap>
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
