import Link from "next/link";
import { BellRing, ClipboardList, History, QrCode, Settings2, Users } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Badge, Card, CardBody, CardHeader, EmptyState, Field, PageHeader, ProgressBar, StatusBadge, TableWrap, Tabs } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { QrPanel } from "@/components/training/QrPanel";
import { fmtDateTime } from "@/lib/format";
import { ATTENDANCE_LABEL, ATTENDANCE_STATUS } from "@/lib/constants";
import { attendanceStats, getAttendanceConfig, generateQr, setAttendance, saveAttendanceConfig, sendAttendanceWarnings } from "@/server/attendance";

export const metadata = { title: "Yoklama yönetimi" };

export default async function AttendancePage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ tab?: string; oturum?: string }> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const ctx = await eventPage(eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"]);
  const isOrg = ctx.is("ORGANIZER");
  const allowedTabs = isOrg ? ["oturum", "rapor", "ayar", "gecmis"] : ["oturum", "gecmis"];
  const tab = allowedTabs.includes(sp.tab ?? "") ? sp.tab! : "oturum";
  const base = `/panel/e/${eventId}/yoklama`;

  // Eğitmen/yardımcı yalnızca kendi oturumlarını görür
  const sessions = await db.trainingSession.findMany({
    where: { eventId, ...(isOrg ? {} : { staff: { some: { userId: ctx.user.id } } }) },
    orderBy: { startsAt: "desc" }, select: { id: true, title: true, startsAt: true },
  });
  const now = Date.now();
  const defaultSession = sessions.filter((s) => s.startsAt.getTime() <= now + 3600e3).at(0) ?? sessions.at(-1);
  const selected = sessions.find((s) => s.id === sp.oturum) ?? defaultSession;
  const q = (extra: string) => `${base}?${extra}`;

  const tabs = [
    { key: "oturum", label: "Yoklama al", href: q(`tab=oturum${selected ? `&oturum=${selected.id}` : ""}`) },
    ...(isOrg ? [{ key: "rapor", label: "Devam raporu", href: q("tab=rapor") }, { key: "ayar", label: "Devam koşulu", href: q("tab=ayar") }] : []),
    { key: "gecmis", label: "Değişiklik geçmişi", href: q("tab=gecmis") },
  ];

  return (
    <>
      <PageHeader eyebrow="Eğitim kampı" title="Yoklama yönetimi" description="Süreli QR ile veya manuel yoklama alın, devam oranlarını izleyin." />
      <Tabs active={tab} items={tabs} />

      {tab === "oturum" && (
        sessions.length === 0 ? <EmptyState icon={<ClipboardList className="h-5 w-5" />} title="Yoklama alınacak oturum yok" description={isOrg ? "Önce Eğitimler bölümünden oturum oluşturun." : "Size atanmış eğitim oturumu bulunmuyor."} /> : selected && (
          <div className="space-y-6">
            <div className="flex flex-wrap gap-2" role="list" aria-label="Oturumlar">
              {sessions.map((s) => (
                <Link key={s.id} role="listitem" href={q(`tab=oturum&oturum=${s.id}`)} aria-current={s.id === selected.id ? "page" : undefined}
                  className={`rounded-xl border px-3 py-2 text-sm transition ${s.id === selected.id ? "border-brand bg-brand/10 font-semibold text-brand" : "border-border text-muted hover:bg-surface-2"}`}>
                  {s.title}<span className="block text-xs font-normal opacity-70">{fmtDateTime(s.startsAt)}</span>
                </Link>
              ))}
            </div>
            <Card>
              <CardHeader icon={<QrCode className="h-5 w-5" />} title="Süreli QR ile yoklama" description={`${selected.title} · ${fmtDateTime(selected.startsAt)}`} />
              <CardBody><QrPanel key={selected.id} action={generateQr} eventId={eventId} sessionId={selected.id} /></CardBody>
            </Card>
            <ManualTable eventId={eventId} sessionId={selected.id} />
          </div>
        )
      )}

      {tab === "rapor" && isOrg && <Report eventId={eventId} />}
      {tab === "ayar" && isOrg && <Config eventId={eventId} />}
      {tab === "gecmis" && <HistoryTab sessionIds={sessions.map((s) => s.id)} />}
    </>
  );
}

async function ManualTable({ eventId, sessionId }: { eventId: string; sessionId: string }) {
  const [roles, records] = await Promise.all([
    db.eventRole.findMany({ where: { eventId, role: "PARTICIPANT", active: true }, include: { user: { select: { id: true, name: true } } }, orderBy: { user: { name: "asc" } } }),
    db.attendance.findMany({ where: { sessionId } }),
  ]);
  const rec = new Map(records.map((r) => [r.userId, r]));
  const counts = ATTENDANCE_STATUS.map((s) => [s, records.filter((r) => r.status === s).length] as const);
  return (
    <Card>
      <CardHeader icon={<Users className="h-5 w-5" />} title="Manuel yoklama" description={`${records.length} / ${roles.length} katılımcı için kayıt var. Kayıtsız katılımcılar devam hesabında “mazeretsiz” sayılır. Mevcut kaydı değiştirirken gerekçe zorunludur.`}
        action={<div className="flex flex-wrap gap-1">{counts.map(([s, n]) => <Badge key={s} tone={s === "PRESENT" ? "green" : s === "LATE" ? "yellow" : s === "EXCUSED" ? "brand" : "red"}>{ATTENDANCE_LABEL[s]}: {n}</Badge>)}</div>} />
      {roles.length === 0 ? <CardBody><EmptyState title="Aktif katılımcı yok" /></CardBody> : (
        <ul className="divide-y divide-border">
          {roles.map((r) => {
            const a = rec.get(r.userId);
            return (
              <li key={r.userId} className="px-5 py-3">
                <ActionForm action={setAttendance} showSuccess={false} className="grid items-center gap-3 sm:grid-cols-[minmax(140px,1fr)_160px_minmax(160px,1.2fr)_auto]">
                  <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="sessionId" value={sessionId} /><input type="hidden" name="userId" value={r.userId} />
                  <div className="flex items-center gap-2 font-medium">{r.user.name}{a && <StatusBadge status={a.status} labels={ATTENDANCE_LABEL} />}{a && <span className="text-xs font-normal text-muted">{a.method === "QR" ? "QR" : "Manuel"}</span>}</div>
                  <select name="status" defaultValue={a?.status ?? "PRESENT"} className="input" aria-label={`${r.user.name} durumu`}>{ATTENDANCE_STATUS.map((s) => <option key={s} value={s}>{ATTENDANCE_LABEL[s]}</option>)}</select>
                  <input name="reason" maxLength={300} className="input" placeholder={a ? "Gerekçe (zorunlu)" : "Gerekçe (isteğe bağlı)"} aria-label="Gerekçe" required={!!a} />
                  <SubmitButton className="btn-secondary btn-sm" pendingText="…">Kaydet</SubmitButton>
                </ActionForm>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

async function Report({ eventId }: { eventId: string }) {
  const [stats, cfg] = await Promise.all([attendanceStats(eventId), getAttendanceConfig(eventId)]);
  const failing = stats.filter((s) => !s.meets).length;
  const warn = stats.filter((s) => s.total > 0 && s.rate < cfg.warnBelow).length;
  return (
    <Card>
      <CardHeader icon={<ClipboardList className="h-5 w-5" />} title="Devam raporu"
        description={`Koşul: en az %${cfg.threshold} · uyarı eşiği: %${cfg.warnBelow} · geç = ${cfg.lateCountsAs}, mazeretli = ${cfg.excusedCountsAs}. ${failing} kişi koşulu karşılamıyor.`}
        action={
          <ActionForm action={sendAttendanceWarnings} className="text-right" confirm={`Devam oranı %${cfg.warnBelow} altındaki ${warn} katılımcıya bildirim ve e-posta gönderilecek. Devam?`}>
            <input type="hidden" name="eventId" value={eventId} />
            <SubmitButton className="btn-secondary btn-sm" pendingText="Gönderiliyor…"><BellRing className="h-4 w-4" /> Uyarı gönder ({warn})</SubmitButton>
          </ActionForm>} />
      {stats.length === 0 ? <CardBody><EmptyState title="Aktif katılımcı yok" /></CardBody> : stats[0]!.total === 0 ? <CardBody><EmptyState title="Henüz başlamış oturum yok" description="İlk oturum başladığında devam oranları hesaplanır." /></CardBody> : (
        <TableWrap><table className="table">
          <thead><tr><th>Katılımcı</th><th>Katıldı</th><th>Geç</th><th>Mazeretli</th><th>Devamsız</th><th className="min-w-[160px]">Devam oranı</th><th>Durum</th></tr></thead>
          <tbody>
            {[...stats].sort((a, b) => a.rate - b.rate).map((s) => (
              <tr key={s.userId} className={s.meets ? "" : "bg-danger/5"}>
                <td className="font-medium">{s.name}</td>
                <td className="tabular-nums">{s.present}</td><td className="tabular-nums">{s.late}</td><td className="tabular-nums">{s.excused}</td><td className="tabular-nums">{s.absent}</td>
                <td><div className="flex items-center gap-2"><div className="w-24"><ProgressBar value={s.rate} tone={s.meets ? "success" : "danger"} /></div><span className="font-semibold tabular-nums">%{s.rate}</span></div></td>
                <td>{s.meets ? <Badge tone="green">Koşulu karşılıyor</Badge> : <Badge tone="red">Koşul altında</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table></TableWrap>
      )}
    </Card>
  );
}

async function Config({ eventId }: { eventId: string }) {
  const cfg = await getAttendanceConfig(eventId);
  return (
    <Card>
      <CardHeader icon={<Settings2 className="h-5 w-5" />} title="Devam koşulu" description="Oran = (Katıldı + Geç × geç katsayısı + Mazeretli × mazeret katsayısı) / başlamış oturum sayısı × 100" />
      <CardBody>
        <ActionForm action={saveAttendanceConfig} className="space-y-4">
          <input type="hidden" name="eventId" value={eventId} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Devam koşulu (en az %)" htmlFor="cfg-th" required hint="Belge/sertifika için alt sınır"><input id="cfg-th" name="threshold" type="number" min={0} max={100} step="0.5" required defaultValue={cfg.threshold} className="input" /></Field>
            <Field label="Uyarı eşiği (%)" htmlFor="cfg-wb" required hint="Bu oranın altındakilere uyarı gönderilir (koşuldan küçük olamaz)"><input id="cfg-wb" name="warnBelow" type="number" min={0} max={100} step="0.5" required defaultValue={cfg.warnBelow} className="input" /></Field>
            <Field label="Geç katılım katsayısı (%)" htmlFor="cfg-late" required hint="50 = geç gelen yarım oturum sayılır"><input id="cfg-late" name="latePct" type="number" min={0} max={100} required defaultValue={Math.round(cfg.lateCountsAs * 100)} className="input" /></Field>
            <Field label="Mazeretli katsayısı (%)" htmlFor="cfg-exc" required hint="100 = mazeretli tam sayılır"><input id="cfg-exc" name="excusedPct" type="number" min={0} max={100} required defaultValue={Math.round(cfg.excusedCountsAs * 100)} className="input" /></Field>
          </div>
          <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
        </ActionForm>
      </CardBody>
    </Card>
  );
}

async function HistoryTab({ sessionIds }: { sessionIds: string[] }) {
  const rows = await db.attendanceHistory.findMany({
    where: { attendance: { sessionId: { in: sessionIds } } },
    include: { attendance: { select: { userId: true, session: { select: { title: true } } } } },
    orderBy: { createdAt: "desc" }, take: 150,
  });
  const ids = [...new Set(rows.flatMap((r) => [r.changedById, r.attendance.userId]))];
  const users = ids.length ? await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
  const nm = (id: string) => users.find((u) => u.id === id)?.name ?? "—";
  return (
    <Card>
      <CardHeader icon={<History className="h-5 w-5" />} title="Değişiklik geçmişi" description="Son 150 yoklama değişikliği (kim, ne zaman, eski → yeni, gerekçe)." />
      {rows.length === 0 ? <CardBody><EmptyState title="Henüz kayıt yok" /></CardBody> : (
        <TableWrap><table className="table">
          <thead><tr><th>Zaman</th><th>Oturum</th><th>Katılımcı</th><th>Değişiklik</th><th>Değiştiren</th><th>Gerekçe</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td className="whitespace-nowrap text-xs">{fmtDateTime(r.createdAt)}</td>
              <td>{r.attendance.session.title}</td><td>{nm(r.attendance.userId)}</td>
              <td className="whitespace-nowrap">{r.oldStatus ? <StatusBadge status={r.oldStatus} labels={ATTENDANCE_LABEL} /> : <span className="text-muted">—</span>} → <StatusBadge status={r.newStatus} labels={ATTENDANCE_LABEL} /></td>
              <td>{nm(r.changedById)}</td><td className="text-sm text-muted">{r.reason ?? "—"}</td>
            </tr>
          ))}</tbody>
        </table></TableWrap>
      )}
    </Card>
  );
}
