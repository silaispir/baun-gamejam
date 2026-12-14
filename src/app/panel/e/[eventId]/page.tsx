import Link from "next/link";
import { AlertTriangle, Megaphone, Inbox, UserCheck, Users, Gamepad2, CheckCircle2 } from "lucide-react";
import { db } from "@/lib/db";
import { eventPage } from "@/lib/event-context";
import { EVENT_SECTIONS } from "@/lib/nav";
import { fmtDate, fmtDateTime, fmtMoney } from "@/lib/format";
import { eventPhase, PHASE_LABEL } from "@/lib/settings";
import { Card, CardBody, CardHeader, EmptyState, Stat } from "@/components/ui";
import { Countdown } from "@/components/ui/client";
import { Timeline } from "@/components/events/sections";
import { loadTheme, nextMilestone } from "@/components/events/data";
import { EventStage } from "@/components/events/EventStage";
import { resultsVisible } from "@/server/game-utils";
import { Achievements, type Achievement } from "@/components/panel/Achievements";
import { CalendarDays, MapPin } from "lucide-react";
import { Icon } from "@/components/layout/Icon";
import { attendanceStats, getAttendanceConfig } from "@/server/attendance";
import { creativeFieldsOf } from "@/server/teams";
import { eligibleGames } from "@/server/results";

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
  const theme = await loadTheme(eventId);
  const links = EVENT_SECTIONS.filter((s) => s.key && (ctx.admin || s.roles.some((r) => ctx.roles.includes(r))));
  const participant = ctx.roles.includes("PARTICIPANT");
  const mine = participant ? await (async () => {
    const [stats, cfg, member, inputs, devlogs, certs, voted] = await Promise.all([
      attendanceStats(eventId), getAttendanceConfig(eventId),
      db.teamMember.findFirst({ where: { userId: ctx.user.id, leftAt: null, team: { eventId } }, select: { team: { select: { name: true, game: { select: { title: true, finalVersion: true, _count: { select: { submissions: true, awards: true } } } } } } } }),
      db.creativeInput.count({ where: { eventId, userId: ctx.user.id, value: { not: "" } } }),
      db.devlog.count({ where: { authorId: ctx.user.id, team: { eventId } } }),
      db.certificate.count({ where: { eventId, userId: ctx.user.id, revokedAt: null } }),
      db.vote.count({ where: { eventId, voterId: ctx.user.id } }),
    ]);
    const me = stats.find((x) => x.userId === ctx.user.id);
    const inputTotal = creativeFieldsOf(event.creativeConfig).fields.reduce((n, f) => n + f.count, 0);
    const team = member?.team ?? null;
    const game = team?.game ?? null;
    const attended = !!me && me.total > 0;
    const achievements: Achievement[] = [
      { key: "team", icon: "Users", title: "Takım oyuncusu", earned: !!team, earnedText: `${team?.name ?? ""} takımındasın.`, howTo: "Takımlar oluşturulduğunda bir takıma katıl." },
      { key: "creative", icon: "Palette", title: "Yaratıcı kıvılcım", earned: inputTotal > 0 && inputs >= inputTotal, earnedText: "Tüm yaratıcı girdilerini gönderdin.", howTo: `Yaratıcı girdilerini tamamla (${inputs}/${inputTotal}).`, progress: inputTotal ? inputs / inputTotal : 0 },
      { key: "attendance", icon: "CalendarCheck", title: "Devam koşulu", earned: attended && me!.meets, earnedText: `Devam koşulunu karşıladın (%${me?.rate ?? 0}).`, howTo: `Oturumlara katıl; koşul %${cfg.threshold}.`, progress: attended ? me!.rate / Math.max(1, cfg.threshold) : 0 },
      { key: "perfect", icon: "Sparkles", title: "Tam devam", earned: attended && me!.rate >= 100, earnedText: "Tüm oturumlara katıldın.", howTo: "Hiç oturum kaçırma.", progress: attended ? me!.rate / 100 : 0 },
      { key: "devlog", icon: "NotebookPen", title: "Günlük yazarı", earned: devlogs > 0, earnedText: `${devlogs} Devlog yazısı paylaştın.`, howTo: "Takım çalışma alanında bir Devlog yaz." },
      { key: "first", icon: "Rocket", title: "İlk sürüm", earned: (game?._count.submissions ?? 0) > 0, earnedText: `${game?._count.submissions ?? 0} sürüm teslim edildi.`, howTo: "Oyununun ilk sürümünü yükle." },
      { key: "final", icon: "Flag", title: "Jüriye hazır", earned: game?.finalVersion != null, earnedText: `v${game?.finalVersion ?? ""} jüriye sunuldu.`, howTo: "Jüriye sunulacak sürümü kesinleştir." },
      { key: "vote", icon: "Vote", title: "Halkın sesi", earned: voted > 0, earnedText: "Halkın favorisi oylamasına katıldın.", howTo: "Oylama açıldığında favori oyununa oy ver." },
      { key: "award", icon: "Trophy", title: "Ödüllü", earned: resultsVisible(event) && (game?._count.awards ?? 0) > 0, earnedText: "Takımının oyunu ödül aldı.", howTo: "Sonuçlar açıklandığında ödül kazan." },
      { key: "cert", icon: "ScrollText", title: "Belge sahibi", earned: certs > 0, earnedText: "Doğrulanabilir belgen düzenlendi.", howTo: "Katılım koşullarını tamamla, belgen otomatik düzenlenir." },
    ];
    return { me, cfg, team, inputs, inputTotal, achievements };
  })() : null;
  const staff = !org && (ctx.roles.includes("INSTRUCTOR") || ctx.roles.includes("ASSISTANT"));
  const teach = staff ? await (async () => {
    const [sessions, upcoming, openQ, payouts, tickets] = await Promise.all([
      db.trainingStaff.count({ where: { userId: ctx.user.id, session: { eventId } } }),
      db.trainingSession.findFirst({ where: { eventId, startsAt: { gte: now }, staff: { some: { userId: ctx.user.id } } }, orderBy: { startsAt: "asc" }, select: { id: true, title: true, startsAt: true } }),
      db.question.count({ where: { answer: null, session: { eventId, staff: { some: { userId: ctx.user.id } } } } }),
      db.payout.findMany({ where: { userId: ctx.user.id, session: { eventId } }, select: { amount: true, status: true } }),
      db.supportTicket.count({ where: { eventId, status: { not: "RESOLVED" } } }),
    ]);
    const total = payouts.reduce((n, x) => n + x.amount, 0);
    const waiting = payouts.filter((x) => x.status !== "PAID").reduce((n, x) => n + x.amount, 0);
    return { sessions, upcoming, openQ, total, waiting, tickets };
  })() : null;
  const jury = !org && ctx.roles.includes("JURY") ? await (async () => {
    const [{ items }, reviews] = await Promise.all([
      eligibleGames(eventId),
      db.juryReview.findMany({ where: { juryId: ctx.user.id, game: { eventId } }, select: { gameId: true, status: true } }),
    ]);
    const st = new Map(reviews.map((r) => [r.gameId, r.status]));
    const done = items.filter((i) => st.get(i.game.id) === "SUBMITTED").length;
    const drafts = items.filter((i) => st.get(i.game.id) === "DRAFT").length;
    return { total: items.length, done, drafts, waiting: items.length - done - drafts };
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
      <section className="relative mb-8 overflow-hidden rounded-2xl border border-white/10 bg-[#14110f] text-white shadow-pop" aria-label="Etkinlik özeti">
        <EventStage seed={event.id} primary={theme.primaryColor} accent={theme.accentColor} />
        <div className="pointer-events-none absolute inset-y-0 left-0 w-full bg-gradient-to-r from-[#14110f] via-[#14110f]/80 to-transparent sm:w-3/4" aria-hidden />
        <div className="relative grid items-end gap-6 px-6 pb-14 pt-7 sm:px-8 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/[0.06] px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.16em] text-white/80 backdrop-blur">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: theme.accentColor }} />{PHASE_LABEL[eventPhase(event)]}
            </span>
            <h1 className="mt-4 font-display text-3xl font-semibold leading-[1.05] tracking-tight sm:text-[42px]">{event.name}</h1>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/65">
              <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" aria-hidden /> Jam {fmtDate(event.jamStart)} – {fmtDate(event.jamEnd)}</span>
              {event.location && <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" aria-hidden /> {event.location}</span>}
            </div>
          </div>
          {next && (
            <div className="rounded-xl border border-white/10 bg-black/30 px-5 py-4 backdrop-blur-sm">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-white/55">Sıradaki · {next.label}</p>
              <Countdown to={next.at.toISOString()} className="mt-2" />
            </div>
          )}
        </div>
      </section>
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

      {mine && <Achievements items={mine.achievements} />}

      {jury && (
        <section aria-label="Benim durumum" className="mb-8">
          <h2 className="eyebrow mb-3">Benim durumum</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MyTile href={`/panel/e/${eventId}/juri`} icon="Gavel" label="Değerlendirme"
              value={`${jury.done} / ${jury.total}`} note={jury.total === 0 ? "Henüz jüriye sunulan oyun yok" : jury.done === jury.total ? "Tüm değerlendirmeler gönderildi" : "Gönderilen değerlendirme"}
              tone={jury.total === 0 ? "muted" : jury.done === jury.total ? "success" : "brand"} progress={jury.total ? (jury.done / jury.total) * 100 : undefined} />
            <MyTile href={`/panel/e/${eventId}/juri`} icon="FileText" label="Taslak" value={String(jury.drafts)} note={jury.drafts ? "Gönderilmeyi bekliyor" : "Taslak yok"} tone={jury.drafts ? "warning" : "muted"} />
            <MyTile href={`/panel/e/${eventId}/juri`} icon="Gamepad2" label="Başlanmamış" value={String(jury.waiting)} note={jury.waiting ? "Henüz puanlanmadı" : "Hepsine başlandı"} tone={jury.waiting ? "warning" : "success"} />
            <MyTile href={`/etkinlik/${event.slug}/sonuclar`} icon="Trophy" label="Sonuç ilanı" value={fmtDate(event.resultsAt)} note={event.resultsAt > now ? "Planlanan açıklama zamanı" : "Sonuçlar açıklandı"} tone={event.resultsAt > now ? "brand" : "success"} />
          </div>
        </section>
      )}

      {teach && (
        <section aria-label="Benim durumum" className="mb-8">
          <h2 className="eyebrow mb-3">Benim durumum</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MyTile href={teach.upcoming ? `/panel/e/${eventId}/egitimler/${teach.upcoming.id}` : `/panel/e/${eventId}/egitimler`} icon="GraduationCap" label="Oturumlarım"
              value={`${teach.sessions} oturum`} note={teach.upcoming ? `Sıradaki: ${teach.upcoming.title} · ${fmtDateTime(teach.upcoming.startsAt)}` : "Yaklaşan oturumunuz yok"} tone={teach.upcoming ? "brand" : "muted"} />
            <MyTile href={`/panel/e/${eventId}/egitimler`} icon="MessageSquare" label="Cevap bekleyen soru"
              value={String(teach.openQ)} note={teach.openQ ? "Oturum sayfalarından yanıtlayın" : "Tüm sorular yanıtlandı"} tone={teach.openQ ? "warning" : "success"} />
            <MyTile href={`/panel/e/${eventId}/hakedis`} icon="Wallet" label="Hakedişim"
              value={fmtMoney(teach.total)} note={teach.waiting ? `${fmtMoney(teach.waiting)} ödeme bekliyor` : teach.total ? "Tümü ödendi" : "Henüz hakediş yok"} tone={teach.waiting ? "warning" : teach.total ? "success" : "muted"} />
            <MyTile href={`/panel/e/${eventId}/destek`} icon="LifeBuoy" label="Açık destek talebi"
              value={String(teach.tickets)} note={teach.tickets ? "Takımlar yardım bekliyor" : "Açık talep yok"} tone={teach.tickets ? "warning" : "success"} />
          </div>
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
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
    <Link href={href} className="lift card group flex flex-col p-4 transition-colors hover:border-fg/25">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">{label}</span>
        <span className="icon-chip h-7 w-7 group-hover:text-fg"><Icon name={icon} className="h-3.5 w-3.5" /></span>
      </div>
      <p className="mt-3 truncate font-display text-2xl font-semibold tracking-tight">{value}</p>
      {progress !== undefined && <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-2"><div className={`bar-fill h-full rounded-full ${BAR[tone]}`} style={{ width: `${Math.max(2, Math.min(100, progress))}%` }} /></div>}
      <p className={`mt-2 text-xs ${TONE[tone]}`}>{note}</p>
    </Link>
  );
}
