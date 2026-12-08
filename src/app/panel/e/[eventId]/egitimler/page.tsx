import Link from "next/link";
import { CalendarClock, Clock, MapPin, Plus, Pencil, Trash2, Users, ChevronRight } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, Tabs } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { fmtDateTime, fmtMinutes } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/constants";
import { saveSession, deleteSession } from "@/server/training";
import { SessionFormFields } from "@/components/training/SessionFormFields";
import { CalendarView, type ScheduleItem } from "@/components/training/ScheduleView";

export const metadata = { title: "Eğitimler" };

export default async function TrainingListPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ gorunum?: string }> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const ctx = await eventPage(eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "PARTICIPANT"]);
  const isOrg = ctx.is("ORGANIZER");
  const view = sp.gorunum === "takvim" ? "takvim" : "liste";
  const base = `/panel/e/${eventId}/egitimler`;

  const sessions = await db.trainingSession.findMany({ where: { eventId }, orderBy: { startsAt: "asc" }, include: { staff: true } });
  const userIds = [...new Set(sessions.flatMap((s) => s.staff.map((x) => x.userId)))];
  const users = userIds.length ? await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } }) : [];
  const nameOf = new Map(users.map((u) => [u.id, u.name]));

  let instructors: { id: string; name: string }[] = [], assistants: { id: string; name: string }[] = [];
  if (isOrg) {
    const roles = await db.eventRole.findMany({ where: { eventId, active: true, role: { in: ["INSTRUCTOR", "ASSISTANT"] } }, include: { user: { select: { id: true, name: true } } }, orderBy: { user: { name: "asc" } } });
    instructors = roles.filter((r) => r.role === "INSTRUCTOR").map((r) => ({ id: r.user.id, name: r.user.name }));
    assistants = roles.filter((r) => r.role === "ASSISTANT").map((r) => ({ id: r.user.id, name: r.user.name }));
  }

  const items: ScheduleItem[] = sessions.map((s) => ({
    id: s.id, title: s.title, location: s.location, startsAt: s.startsAt, plannedMinutes: s.plannedMinutes,
    done: !!s.actualApprovedAt, mine: s.staff.some((x) => x.userId === ctx.user.id),
    staffNames: s.staff.map((x) => nameOf.get(x.userId) ?? "—"),
  }));
  const now = Date.now();

  return (
    <>
      <PageHeader eyebrow="Eğitim kampı" title="Eğitim programı" description="Oturumları liste veya takvim olarak görüntüleyin; ayrıntıdan materyallere, sorulara ve değerlendirmeye ulaşın." />
      <Tabs active={view} items={[{ key: "liste", label: "Liste", href: `${base}?gorunum=liste` }, { key: "takvim", label: "Takvim", href: `${base}?gorunum=takvim` }]} />

      {isOrg && (
        <Card className="mb-6">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 font-semibold">
              <span className="inline-flex items-center gap-2"><Plus className="h-4 w-4 text-brand" /> Yeni oturum oluştur</span>
              <ChevronRight className="h-4 w-4 transition group-open:rotate-90" />
            </summary>
            <div className="border-t border-border p-5">
              <ActionForm action={saveSession} resetOnSuccess className="space-y-4">
                <SessionFormFields eventId={eventId} instructors={instructors} assistants={assistants} idp="new" />
                <SubmitButton pendingText="Kaydediliyor…">Oturumu oluştur</SubmitButton>
              </ActionForm>
            </div>
          </details>
        </Card>
      )}

      {sessions.length === 0 ? (
        <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="Henüz eğitim oturumu yok" description={isOrg ? "Yukarıdan ilk oturumu oluşturun." : "Program yayınlandığında burada görünecek."} />
      ) : view === "takvim" ? (
        <CalendarView items={items} base={base} />
      ) : (
        <div className="space-y-4">
          {sessions.map((s) => {
            const started = s.startsAt.getTime() <= now;
            const staffLine = s.staff.map((x) => ({ name: nameOf.get(x.userId) ?? "—", role: x.role }));
            return (
              <Card key={s.id}>
                <div className="flex flex-wrap items-start justify-between gap-3 p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`${base}/${s.id}`} className="text-lg font-semibold hover:text-brand">{s.title}</Link>
                      {s.actualApprovedAt ? <Badge tone="green">Tamamlandı</Badge> : started ? <Badge tone="yellow">Başladı</Badge> : <Badge>Yaklaşan</Badge>}
                      {s.staff.some((x) => x.userId === ctx.user.id) && <Badge tone="brand">Görevim</Badge>}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                      <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" />{fmtDateTime(s.startsAt)} · {fmtMinutes(s.plannedMinutes)}</span>
                      <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" />{s.location}</span>
                    </div>
                    {staffLine.length > 0 && (
                      <div className="mt-2 flex items-start gap-1.5 text-sm"><Users className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                        <span>{staffLine.map((x, i) => <span key={i}>{i > 0 && ", "}{x.name} <span className="text-xs text-muted">({ROLE_LABEL[x.role]})</span></span>)}</span>
                      </div>
                    )}
                    {s.description && <p className="mt-2 line-clamp-2 max-w-3xl text-sm text-muted">{s.description}</p>}
                  </div>
                  <Link href={`${base}/${s.id}`} className="btn-secondary btn-sm">Ayrıntı <ChevronRight className="h-4 w-4" /></Link>
                </div>
                {isOrg && (
                  <details className="border-t border-border">
                    <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm font-medium text-brand"><Pencil className="h-4 w-4" /> Düzenle / sil</summary>
                    <div className="space-y-4 border-t border-border p-5">
                      <ActionForm action={saveSession} className="space-y-4">
                        <SessionFormFields eventId={eventId} instructors={instructors} assistants={assistants} session={s} idp={s.id} />
                        <SubmitButton pendingText="Kaydediliyor…">Değişiklikleri kaydet</SubmitButton>
                      </ActionForm>
                      <ActionForm action={deleteSession} confirm={`«${s.title}» oturumu ve tüm materyal, soru, yoklama kayıtları silinecek; katılımcılara iptal bildirimi gönderilecek. Bu işlem geri alınamaz. Devam edilsin mi?`} className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
                        <input type="hidden" name="eventId" value={eventId} />
                        <input type="hidden" name="sessionId" value={s.id} />
                        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="emailNotify" className="h-4 w-4 accent-[rgb(var(--brand))]" /> İptal için e-posta da gönder</label>
                        <SubmitButton className="btn-danger btn-sm"><Trash2 className="h-4 w-4" /> Oturumu sil</SubmitButton>
                      </ActionForm>
                    </div>
                  </details>
                )}
              </Card>
            );
          })}
        </div>
      )}
      {!isOrg && sessions.length > 0 && (
        <Card className="mt-6"><CardHeader title="İpucu" /><CardBody><p className="text-sm text-muted">Oturum ayrıntısında materyallere erişebilir, eğitmene soru sorabilir ve oturum başladıktan sonra değerlendirme yapabilirsiniz.</p></CardBody></Card>
      )}
    </>
  );
}
