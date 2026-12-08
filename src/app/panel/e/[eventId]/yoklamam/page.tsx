import { AlertTriangle, CalendarCheck, CheckCircle2 } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, ProgressBar, Stat, StatusBadge, TableWrap } from "@/components/ui";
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
  return (
    <>
      <PageHeader eyebrow="Eğitim kampı" title="Devam durumum" description={`Devam koşulu: en az %${cfg.threshold}. Geç katılım ${cfg.lateCountsAs} oturum, mazeretli ${cfg.excusedCountsAs} oturum sayılır.`} />
      {below && (
        <div role="alert" className={`mb-6 flex items-start gap-3 rounded-xl border p-4 text-sm ${me.meets ? "border-warning/30 bg-warning/10 text-warning" : "border-danger/30 bg-danger/10 text-danger"}`}>
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>{me.meets ? `Devam oranınız (%${me.rate}) uyarı eşiğinin (%${cfg.warnBelow}) altında; koşula yaklaşıyorsunuz.` : `Devam oranınız (%${me.rate}) gerekli koşulun (%${cfg.threshold}) altında. Sonraki oturumlara katılmaya özen gösterin.`}</div>
        </div>
      )}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Devam oranı" value={`%${me.rate}`} tone={me.meets ? "success" : "danger"} icon={<CheckCircle2 className="h-4 w-4" />} hint={`Eşik: %${cfg.threshold}`} />
        <Stat label="Katıldı" value={me.present} hint={`${me.total} başlamış oturumdan`} />
        <Stat label="Geç / mazeretli" value={`${me.late} / ${me.excused}`} tone="accent" />
        <Stat label="Devamsız" value={me.absent} tone="danger" />
      </div>
      <Card className="mb-6"><CardBody className="space-y-2">
        <div className="flex items-center justify-between text-sm"><span className="font-medium">İlerleme</span>{me.total === 0 ? <Badge>Henüz oturum başlamadı</Badge> : me.meets ? <Badge tone="green">Koşulu karşılıyor</Badge> : <Badge tone="red">Koşul altında</Badge>}</div>
        <ProgressBar value={me.rate} tone={me.meets ? "success" : "danger"} />
        <div className="relative h-4 text-xs text-muted"><span className="absolute -translate-x-1/2" style={{ left: `${cfg.threshold}%` }}>▲ %{cfg.threshold}</span></div>
      </CardBody></Card>
      <Card>
        <CardHeader title="Oturum bazında durum" />
        {sessions.length === 0 ? <CardBody><EmptyState title="Henüz oturum yok" /></CardBody> : (
          <TableWrap><table className="table"><thead><tr><th>Oturum</th><th>Zaman</th><th>Durum</th></tr></thead><tbody>
            {sessions.map((s) => {
              const a = rec.get(s.id);
              const started = s.startsAt.getTime() <= now;
              return <tr key={s.id}><td className="font-medium">{s.title}</td><td className="whitespace-nowrap">{fmtDateTime(s.startsAt)}</td>
                <td>{a ? <><StatusBadge status={a.status} labels={ATTENDANCE_LABEL} /> <span className="text-xs text-muted">{a.method === "QR" ? "QR ile" : "Eğitmen girdi"}</span></> : started ? <StatusBadge status="ABSENT" labels={ATTENDANCE_LABEL} /> : <Badge>Yaklaşan</Badge>}</td></tr>;
            })}
          </tbody></table></TableWrap>
        )}
      </Card>
    </>
  );
}
