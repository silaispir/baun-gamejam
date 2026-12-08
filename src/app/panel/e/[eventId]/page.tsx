import Link from "next/link";
import { AlertTriangle, Megaphone, Inbox, UserCheck, Users, Gamepad2, CheckCircle2 } from "lucide-react";
import { db } from "@/lib/db";
import { eventPage } from "@/lib/event-context";
import { EVENT_SECTIONS } from "@/lib/nav";
import { fmtDateTime } from "@/lib/format";
import { eventPhase, PHASE_LABEL } from "@/lib/settings";
import { Card, CardBody, CardHeader, EmptyState, PageHeader, Stat } from "@/components/ui";
import { Countdown } from "@/components/ui/client";
import { Timeline } from "@/components/events/sections";
import { nextMilestone } from "@/components/events/data";
import { Icon } from "@/components/layout/Icon";

export default async function EventOverview({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ yetkisiz?: string }> }) {
  const [{ eventId }, sp] = await Promise.all([params, searchParams]);
  const ctx = await eventPage(eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"]);
  const { event } = ctx;
  const now = new Date();
  const audiences = ctx.admin ? undefined : ["ALL", ...ctx.roles];
  const announcements = await db.announcement.findMany({
    where: { OR: [{ eventId }, { eventId: null }], publishAt: { lte: now }, ...(audiences ? { audience: { in: audiences } } : {}) },
    orderBy: { publishAt: "desc" }, take: 3,
  });
  const org = ctx.is("ORGANIZER");
  const counts = org ? await Promise.all([
    db.application.count({ where: { eventId } }),
    db.application.count({ where: { eventId, status: "ACCEPTED" } }),
    db.eventRole.count({ where: { eventId, role: "PARTICIPANT", active: true } }),
    db.team.count({ where: { eventId } }),
    db.game.count({ where: { eventId } }),
  ]) : null;
  const next = nextMilestone(event, now);
  const links = EVENT_SECTIONS.filter((s) => s.key && (ctx.admin || s.roles.some((r) => ctx.roles.includes(r))));
  const groups = [...new Set(links.map((l) => l.group))];

  return (
    <>
      <PageHeader eyebrow={PHASE_LABEL[eventPhase(event)]} title={event.name} description="Etkinlik genel bakışı: aşamalar, duyurular ve rolünüze özel kısayollar." />
      {sp.yetkisiz === "1" && (
        <p role="alert" className="mb-6 flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> Girmeye çalıştığınız sayfa için bu etkinlikte yetkiniz bulunmuyor.
        </p>
      )}

      {counts && (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <Stat label="Başvuru" value={counts[0]} icon={<Inbox className="h-4 w-4" />} />
          <Stat label="Kabul edilen" value={counts[1]} icon={<CheckCircle2 className="h-4 w-4" />} tone="success" />
          <Stat label="Katılımcı" value={counts[2]} icon={<UserCheck className="h-4 w-4" />} tone="accent" />
          <Stat label="Takım" value={counts[3]} icon={<Users className="h-4 w-4" />} />
          <Stat label="Oyun" value={counts[4]} icon={<Gamepad2 className="h-4 w-4" />} tone="accent" />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {next && (
            <Card>
              <CardBody className="bg-gradient-to-br from-brand/15 to-accent/10">
                <p className="text-sm text-muted">Sıradaki kilometre taşı</p>
                <p className="text-xl font-bold">{next.label}</p>
                <p className="mb-4 text-sm text-muted">{fmtDateTime(next.at)}</p>
                <Countdown to={next.at.toISOString()} />
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title="Aşamalar" description="Etkinlik takvimi" />
            <CardBody><Timeline e={event} now={now} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Son duyurular" icon={<Megaphone className="h-4 w-4" />} action={<Link href={`/panel/e/${eventId}/duyurular`} className="link text-sm">Tümü</Link>} />
            <CardBody>
              {announcements.length === 0 ? <EmptyState title="Duyuru yok" description="Yayınlanmış duyuru bulunmuyor." /> : (
                <ul className="divide-y divide-border">
                  {announcements.map((a) => (
                    <li key={a.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-baseline justify-between gap-3"><h4 className="font-semibold">{a.title}</h4><time className="shrink-0 text-xs text-muted">{fmtDateTime(a.publishAt)}</time></div>
                      <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-muted">{a.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        <aside className="space-y-6" aria-label="Hızlı bağlantılar">
          {groups.map((g) => (
            <Card key={g}>
              <CardHeader title={g} />
              <ul className="p-2">
                {links.filter((l) => l.group === g).map((l) => (
                  <li key={l.key}>
                    <Link href={`/panel/e/${eventId}/${l.key}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition hover:bg-surface-2">
                      <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand/10 text-brand"><Icon name={l.icon} className="h-4 w-4" /></span>{l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </aside>
      </div>
    </>
  );
}
