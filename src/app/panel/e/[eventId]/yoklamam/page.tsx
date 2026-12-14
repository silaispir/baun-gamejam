import { AlertTriangle, CalendarCheck, CheckCircle2 } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Badge, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { CountUp } from "@/components/home/motion";
import { fmtDateTime } from "@/lib/format";
import { ATTENDANCE_LABEL } from "@/lib/constants";
import { attendanceStats, getAttendanceConfig } from "@/server/attendance";

export const metadata = { title: "Devam durumum" };

export default async function MyAttendancePage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventPage(eventId, ["PARTICIPANT"]);
  const [stats, cfg, sessions, mine] = await Promise.all([
    attendanceStats(eventId), getAttendanceConfig(eventId),
    db.trainingSession.findMany({ where: { eventId }, orderBy: { startsAt: "asc" }, select: { id: true, title: true, startsAt: true } }),
    db.attendance.findMany({ where: { userId: ctx.user.id, session: { eventId } } }),
  ]);
  const me = stats.find((s) => s.userId === ctx.user.id);
  const rec = new Map(mine.map((a) => [a.sessionId, a]));
  const now = Date.now();

  if (!me) return <><PageHeader title="Devam durumum" /><EmptyState icon={<CalendarCheck className="h-5 w-5" />} title="Katılımcı kaydı bulunamadı" description="Bu etkinlikte aktif katılımcı değilsiniz." /></>;

  const below = me.total > 0 && me.rate < cfg.warnBelow;
  const pct = Math.max(0, Math.min(100, me.rate));
  const R = 52, C = 2 * Math.PI * R;
  const ringColor = me.total === 0 ? "rgb(255 255 255 / 0.35)" : me.meets ? "rgb(var(--success))" : "rgb(var(--danger))";
  // Eşik işareti halkanın üzerinde (saat 12'den başlayıp saat yönünde)
  const ta = (cfg.threshold / 100) * 2 * Math.PI - Math.PI / 2;
  return (
    <>
      <PageHeader eyebrow="Eğitim kampı" title="Devam durumum" description={`Devam koşulu: en az %${cfg.threshold}. Geç katılım ${cfg.lateCountsAs} oturum, mazeretli ${cfg.excusedCountsAs} oturum sayılır.`} />
      {below && (
        <div role="alert" className={`pop-in mb-6 flex items-start gap-3 rounded-[16px] border p-4 text-sm ${me.meets ? "border-warning/30 bg-warning/10 text-warning" : "border-danger/30 bg-danger/10 text-danger"}`}>
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>{me.meets ? `Devam oranınız (%${me.rate}) uyarı eşiğinin (%${cfg.warnBelow}) altında; koşula yaklaşıyorsunuz.` : `Devam oranınız (%${me.rate}) gerekli koşulun (%${cfg.threshold}) altında. Sonraki oturumlara katılmaya özen gösterin.`}</div>
        </div>
      )}

      <section className="ink-panel mb-10 p-6 sm:p-8" aria-label="Devam özeti">
        <div className="grid items-center gap-8 md:grid-cols-[auto_1fr]">
          <div className="relative mx-auto h-44 w-44 shrink-0 sm:h-52 sm:w-52">
            <svg viewBox="0 0 120 120" className="donut-in h-full w-full" aria-hidden>
              <circle cx="60" cy="60" r={R} fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth="9" />
              <circle cx="60" cy="60" r={R} fill="none" stroke={ringColor} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(pct / 100) * C} ${C}`} transform="rotate(-90 60 60)" />
              <circle cx={60 + R * Math.cos(ta)} cy={60 + R * Math.sin(ta)} r="3.2" fill="#fffdf9" stroke="rgb(var(--mark-ink))" strokeWidth="1.5" />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="big-num text-[46px] sm:text-[54px]">%{me.rate}</p>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] ink-muted">Devam oranı</p>
              </div>
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] ink-muted">İlerleme</span>
              {me.total === 0 ? <span className="ink-chip">Henüz oturum başlamadı</span>
                : me.meets ? <span className="ink-chip"><CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden />Koşulu karşılıyor</span>
                : <span className="ink-chip"><AlertTriangle className="h-3.5 w-3.5 text-danger" aria-hidden />Koşul altında</span>}
              <span className="ink-chip">Eşik: %{cfg.threshold}</span>
            </div>
            <div className="mt-5">
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Devam oranı" aria-valuenow={Math.round(me.rate)} aria-valuemin={0} aria-valuemax={100}>
                <div className="bar-fill h-full rounded-full" style={{ width: `${pct}%`, background: ringColor }} />
              </div>
              <div className="relative h-5 font-mono text-[10.5px] ink-muted"><span className="absolute top-1 -translate-x-1/2 whitespace-nowrap" style={{ left: `${cfg.threshold}%` }}>▲ %{cfg.threshold}</span></div>
            </div>
            <dl className="stagger mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div className="ink-stat" style={{ ["--i" as string]: 0 }}>
                <dd className="big-num text-[30px] sm:text-[34px]"><CountUp value={me.present} duration={1000} /></dd>
                <dt className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted">Katıldı</dt>
                <dd className="mt-1 text-[11px] ink-muted">{me.total} başlamış oturumdan</dd>
              </div>
              <div className="ink-stat" style={{ ["--i" as string]: 1 }}>
                <dd className="big-num text-[30px] sm:text-[34px]">{me.late} / {me.excused}</dd>
                <dt className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted">Geç / mazeretli</dt>
              </div>
              <div className="ink-stat" style={{ ["--i" as string]: 2 }}>
                <dd className="big-num text-[30px] sm:text-[34px]"><CountUp value={me.absent} duration={1000} /></dd>
                <dt className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted">Devamsız</dt>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <section aria-labelledby="sec-oturum">
        <div className="sec-head"><span className="sec-no">01</span><h2 id="sec-oturum">Oturum bazında durum</h2></div>
        {sessions.length === 0 ? <EmptyState title="Henüz oturum yok" /> : (
          <ol className="tl">
            {sessions.map((s, i) => {
              const a = rec.get(s.id);
              const started = s.startsAt.getTime() <= now;
              const on = !!a && a.status !== "ABSENT";
              return (
                <li key={s.id} data-on={on ? "" : undefined} className="min-w-0" style={{ ["--i" as string]: Math.min(i, 10) }}>
                  <div className={`tile tile-hover ${!started ? "border-dashed" : ""}`}>
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                      <div className="min-w-0">
                        <p className="break-words font-display text-[16px] font-semibold tracking-tight">{s.title}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-muted">{fmtDateTime(s.startsAt)}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {a ? <><StatusBadge status={a.status} labels={ATTENDANCE_LABEL} /> <span className="text-xs text-muted">{a.method === "QR" ? "QR ile" : "Eğitmen girdi"}</span></> : started ? <StatusBadge status="ABSENT" labels={ATTENDANCE_LABEL} /> : <Badge>Yaklaşan</Badge>}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </>
  );
}
