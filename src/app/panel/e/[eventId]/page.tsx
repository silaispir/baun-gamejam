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
import { attendanceStats, getAttendanceConfig } from "@/server/attendance";
import { creativeFieldsOf } from "@/server/teams";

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
  const participant = ctx.roles.includes("PARTICIPANT");
  const mine = participant ? await (async () => {
    const [stats, cfg, member, inputs] = await Promise.all([
      attendanceStats(eventId), getAttendanceConfig(eventId),
      db.teamMember.findFirst({ where: { userId: ctx.user.id, leftAt: null, team: { eventId } }, select: { team: { select: { name: true, game: { select: { title: true, finalVersion: true, _count: { select: { submissions: true } } } } } } } }),
      db.creativeInput.count({ where: { eventId, userId: ctx.user.id, value: { not: "" } } }),
    ]);
    const me = stats.find((x) => x.userId === ctx.user.id);
    return { me, cfg, team: member?.team ?? null, inputs, inputTotal: creativeFieldsOf(event.creativeConfig).fields.reduce((n, f) => n + f.count, 0) };
  })() : null;
  const pending = org ? await Promise.all([
    db.application.count({ where: { eventId, status: "SUBMITTED" } }),
    db.invitation.count({ where: { status: "PENDING", application: { eventId } } }),
    db.supportTicket.count({ where: { eventId, status: { not: "RESOLVED" } } }),
    db.payout.count({ where: { status: "PENDING", session: { eventId } } }),
    db.mediaReport.count({ where: { resolved: false, post: { eventId } } }),
    db.orgTask.count({ where: { eventId, status: { not: "DONE" } } }),
  ]) : null;
  const todo = pending ? [
    { n: pending[0], label: "Değerlendirme bekleyen başvuru", href: "basvurular", icon: "Inbox" },
    { n: pending[1], label: "Yanıt bekleyen katılım daveti", href: "secim", icon: "ListChecks" },
    { n: pending[2], label: "Açık destek talebi", href: "destek", icon: "LifeBuoy" },
    { n: pending[3], label: "Onay bekleyen hakediş", href: "ucretler", icon: "Banknote" },
    { n: pending[4], label: "İncelenmemiş medya şikâyeti", href: "medya", icon: "Images" },
    { n: pending[5], label: "Açık organizasyon görevi", href: "butce", icon: "ListChecks" },
  ] : [];

  return (
    <>
      <PageHeader eyebrow={PHASE_LABEL[eventPhase(event)]} title={event.name} description="Etkinlik genel bakışı: aşamalar, duyurular ve rolünüze özel kısayollar." />
      {sp.yetkisiz === "1" && (
        <p role="alert" className="mb-6 flex items-start gap-2 alert alert-warning text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> Girmeye çalıştığınız sayfa için bu etkinlikte yetkiniz bulunmuyor.
        </p>
      )}

      {counts && (
        <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <Stat label="Başvuru" value={counts[0]} icon={<Inbox className="h-4 w-4" />} />
          <Stat label="Kabul edilen" value={counts[1]} icon={<CheckCircle2 className="h-4 w-4" />} tone="success" />
          <Stat label="Katılımcı" value={counts[2]} icon={<UserCheck className="h-4 w-4" />} tone="accent" />
          <Stat label="Takım" value={counts[3]} icon={<Users className="h-4 w-4" />} />
          <Stat label="Oyun" value={counts[4]} icon={<Gamepad2 className="h-4 w-4" />} tone="accent" />
        </div>
      )}

      {mine && (
        <section aria-label="Benim durumum" className="mb-8">
          <h2 className="eyebrow mb-3">Benim durumum</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MyTile href={`/panel/e/${eventId}/yoklamam`} icon="CalendarCheck" label="Devam oranı"
              value={mine.me && mine.me.total > 0 ? `%${mine.me.rate}` : "—"}
              note={mine.me && mine.me.total > 0 ? (mine.me.meets ? `Koşul karşılanıyor (en az %${mine.cfg.threshold})` : `Koşulun altında (en az %${mine.cfg.threshold})`) : "Henüz oturum yapılmadı"}
              tone={!mine.me || mine.me.total === 0 ? "muted" : mine.me.meets ? "success" : "danger"}
              progress={mine.me && mine.me.total > 0 ? mine.me.rate : undefined} />
            <MyTile href={`/panel/e/${eventId}/takim`} icon="Users" label="Takımım"
              value={mine.team?.name ?? "Atanmadı"} note={mine.team ? "Takım çalışma alanına git" : "Takımlar oluşturulduğunda burada görünür"} tone={mine.team ? "brand" : "muted"} />
            <MyTile href={`/panel/e/${eventId}/oyun`} icon="Gamepad2" label="Oyun teslimi"
              value={!mine.team?.game ? "Kayıt yok" : mine.team.game.finalVersion ? `v${mine.team.game.finalVersion} kesin` : `${mine.team.game._count.submissions} sürüm`}
              note={!mine.team?.game ? "Oyun kaydı oluşturulmadı" : mine.team.game.finalVersion ? "Jüriye sunulacak sürüm belirlendi" : "Jüri sürümü henüz seçilmedi"}
              tone={!mine.team?.game ? "muted" : mine.team.game.finalVersion ? "success" : "warning"} />
            <MyTile href={`/panel/e/${eventId}/yaratici`} icon="Palette" label="Yaratıcı girdiler"
              value={`${Math.min(mine.inputs, mine.inputTotal)} / ${mine.inputTotal}`} note={mine.inputs >= mine.inputTotal ? "Tüm girdiler tamam" : "Eksik girdi var"}
              tone={mine.inputs >= mine.inputTotal ? "success" : "warning"} progress={mine.inputTotal ? (Math.min(mine.inputs, mine.inputTotal) / mine.inputTotal) * 100 : undefined} />
          </div>
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {next && (
            <div className="flex flex-wrap items-end justify-between gap-6 rounded-xl border border-border bg-[#0f172a] p-6 text-white">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] opacity-60">Sıradaki kilometre taşı</p>
                <p className="mt-2 font-display text-2xl font-semibold">{next.label}</p>
                <p className="mt-1 text-sm opacity-60">{fmtDateTime(next.at)}</p>
              </div>
              <Countdown to={next.at.toISOString()} />
            </div>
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

        <aside className="space-y-6" aria-label="İş takibi">
          {org ? (
            <Card>
              <CardHeader title="Bekleyen işler" description="Bu etkinlikte sizi bekleyen işlemler" />
              <ul className="divide-y divide-border">
                {todo.map((t) => (
                  <li key={t.label}>
                    <Link href={`/panel/e/${eventId}/${t.href}`} className="group flex items-center gap-3 px-5 py-3 text-sm transition-colors hover:bg-surface-2/60">
                      <span className="icon-chip h-8 w-8"><Icon name={t.icon} className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1 leading-snug text-fg/85 group-hover:text-fg">{t.label}</span>
                      <span className={`min-w-[2rem] rounded-md px-2 py-0.5 text-center font-mono text-xs font-semibold ${t.n > 0 ? "bg-accent/10 text-accent" : "bg-surface-2 text-muted"}`}>{t.n}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <Card>
              <CardHeader title="Kısayollar" description="Rolünüze açık modüller" />
              <ul className="p-2">
                {links.map((l) => (
                  <li key={l.key}>
                    <Link href={`/panel/e/${eventId}/${l.key}`} className="group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-surface-2/70">
                      <span className="icon-chip h-7 w-7"><Icon name={l.icon} className="h-3.5 w-3.5" /></span>{l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}

const TONE = { success: "text-success", danger: "text-danger", warning: "text-warning", brand: "text-brand", muted: "text-muted" } as const;
const BAR = { success: "bg-success", danger: "bg-danger", warning: "bg-warning", brand: "bg-brand", muted: "bg-muted" } as const;

function MyTile({ href, icon, label, value, note, tone, progress }: { href: string; icon: string; label: string; value: string; note: string; tone: keyof typeof TONE; progress?: number }) {
  return (
    <Link href={href} className="card group flex flex-col p-4 transition-colors hover:border-fg/25">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">{label}</span>
        <span className="icon-chip h-7 w-7 group-hover:text-fg"><Icon name={icon} className="h-3.5 w-3.5" /></span>
      </div>
      <p className="mt-3 truncate font-display text-2xl font-semibold tracking-tight">{value}</p>
      {progress !== undefined && <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-2"><div className={`h-full rounded-full ${BAR[tone]}`} style={{ width: `${Math.max(2, Math.min(100, progress))}%` }} /></div>}
      <p className={`mt-2 text-xs ${TONE[tone]}`}>{note}</p>
    </Link>
  );
}
