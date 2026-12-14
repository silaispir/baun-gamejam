import Link from "next/link";
import { BellRing, ClipboardList, History, QrCode, Settings2, Users } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Avatar, Badge, Card, CardBody, EmptyState, Field, PageHeader, ProgressBar, StatusBadge, TableWrap, Tabs } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
import { QrPanel } from "@/components/training/QrPanel";
import { fmtDateTime } from "@/lib/format";
import { ATTENDANCE_LABEL, ATTENDANCE_STATUS } from "@/lib/constants";
import { attendanceStats, getAttendanceConfig, generateQr, setAttendance, saveAttendanceConfig, sendAttendanceWarnings } from "@/server/attendance";

export const metadata = { title: "Yoklama yönetimi" };

const STATUS_DOT: Record<string, string> = { PRESENT: "bg-success", LATE: "bg-warning", EXCUSED: "bg-[rgb(var(--coral))]", ABSENT: "bg-danger" };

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
          <div className="grid items-start gap-6 xl:grid-cols-[250px_minmax(0,1fr)]">
            {/* Oturum seçici: dar ekranda yatay kayar, geniş ekranda yapışkan sütun */}
            <div className="min-w-0 xl:sticky xl:top-20">
              <p className="eyebrow mb-3">Oturumlar</p>
              <div className="stagger -mx-1 flex gap-2 overflow-x-auto px-1 pb-2 xl:mx-0 xl:max-h-[70vh] xl:flex-col xl:overflow-y-auto xl:overflow-x-visible xl:px-0 xl:pb-0" role="list" aria-label="Oturumlar">
                {sessions.map((s, i) => {
                  const on = s.id === selected.id;
                  return (
                    <Link key={s.id} role="listitem" href={q(`tab=oturum&oturum=${s.id}`)} aria-current={on ? "page" : undefined} style={{ ["--i" as string]: Math.min(i, 8) }}
                      className={`tile min-w-[200px] shrink-0 !px-4 !py-3 text-sm xl:min-w-0 ${on ? "!border-[rgb(var(--coral))] bg-[rgb(var(--coral)/0.1)] font-semibold" : "text-muted"}`}>
                      <span className="flex items-center gap-2">{on && <span className="live-dot shrink-0" aria-hidden />}<span className="truncate text-fg">{s.title}</span></span>
                      <span className="mt-0.5 block font-mono text-[11px] font-normal opacity-75">{fmtDateTime(s.startsAt)}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
            <SessionBoard eventId={eventId} session={selected} />
          </div>
        )
      )}

      {tab === "rapor" && isOrg && <Report eventId={eventId} />}
      {tab === "ayar" && isOrg && <Config eventId={eventId} />}
      {tab === "gecmis" && <HistoryTab sessionIds={sessions.map((s) => s.id)} />}
    </>
  );
}

/** Seçili oturum: mürekkep panelde QR + canlı sayılar, altında katılımcı karoları. */
async function SessionBoard({ eventId, session }: { eventId: string; session: { id: string; title: string; startsAt: Date } }) {
  const sessionId = session.id;
  const [roles, records] = await Promise.all([
    db.eventRole.findMany({ where: { eventId, role: "PARTICIPANT", active: true }, include: { user: { select: { id: true, name: true } } }, orderBy: { user: { name: "asc" } } }),
    db.attendance.findMany({ where: { sessionId } }),
  ]);
  const rec = new Map(records.map((r) => [r.userId, r]));
  const counts = ATTENDANCE_STATUS.map((s) => [s, records.filter((r) => r.status === s).length] as const);
  const pct = roles.length ? Math.round((records.length / roles.length) * 100) : 0;
  return (
    <div className="min-w-0 space-y-8">
      <section className="ink-panel p-6 sm:p-8" aria-labelledby="qr-baslik">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="ink-chip"><QrCode className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> Süreli QR ile yoklama</p>
            <h2 id="qr-baslik" className="mt-4 font-display text-[26px] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[34px]">{session.title}</h2>
            <p className="ink-muted mt-2 font-mono text-[12px]">{fmtDateTime(session.startsAt)}</p>
          </div>
          <div className="text-right">
            <p className="big-num text-[44px] sm:text-[56px]"><CountUp value={records.length} duration={900} /><span className="text-white/40"> / {roles.length}</span></p>
            <p className="ink-muted mt-1 font-mono text-[10.5px] uppercase tracking-[0.14em]">kayıt alındı · %{pct}</p>
          </div>
        </div>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Kayıt alınan katılımcı oranı" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-8"><QrPanel key={sessionId} action={generateQr} eventId={eventId} sessionId={sessionId} /></div>
        <dl className="stagger mt-8 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-white/10 pt-6 sm:grid-cols-4">
          {counts.map(([s, n], i) => (
            <div key={s} className="ink-stat" style={{ ["--i" as string]: i }}>
              <dd className="big-num text-[34px]"><CountUp value={n} duration={900} /></dd>
              <dt className="ink-muted mt-1.5 flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em]"><span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[s] ?? "bg-white/40"}`} aria-hidden />{ATTENDANCE_LABEL[s]}</dt>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="manuel-baslik">
        <div className="sec-head"><span className="sec-no">02</span><h2 id="manuel-baslik">Manuel yoklama</h2></div>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <p className="max-w-2xl text-[13px] leading-relaxed text-muted"><Users className="mr-1.5 inline h-4 w-4 align-[-3px]" aria-hidden />{`${records.length} / ${roles.length} katılımcı için kayıt var. Kayıtsız katılımcılar devam hesabında “mazeretsiz” sayılır. Mevcut kaydı değiştirirken gerekçe zorunludur.`}</p>
          <div className="flex flex-wrap gap-1">{counts.map(([s, n]) => <Badge key={s} tone={s === "PRESENT" ? "green" : s === "LATE" ? "yellow" : s === "EXCUSED" ? "brand" : "red"}>{ATTENDANCE_LABEL[s]}: {n}</Badge>)}</div>
        </div>
        {roles.length === 0 ? <EmptyState title="Aktif katılımcı yok" /> : (
          <ul className="stagger grid gap-2.5">
            {roles.map((r, i) => {
              const a = rec.get(r.userId);
              return (
                <li key={r.userId} className="tile tile-hover !p-3.5 sm:!px-4" style={{ ["--i" as string]: Math.min(i, 10) }}>
                  <ActionForm action={setAttendance} showSuccess={false} className="grid items-center gap-3 lg:grid-cols-[minmax(170px,1fr)_150px_minmax(150px,1.1fr)_auto]">
                    <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="sessionId" value={sessionId} /><input type="hidden" name="userId" value={r.userId} />
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={r.user.name} size={34} />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{r.user.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          {a ? <StatusBadge status={a.status} labels={ATTENDANCE_LABEL} /> : <span className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Kayıt yok</span>}
                          {a && <span className="text-xs font-normal text-muted">{a.method === "QR" ? "QR" : "Manuel"}</span>}
                        </div>
                      </div>
                    </div>
                    <select name="status" defaultValue={a?.status ?? "PRESENT"} className="input" aria-label={`${r.user.name} durumu`}>{ATTENDANCE_STATUS.map((s) => <option key={s} value={s}>{ATTENDANCE_LABEL[s]}</option>)}</select>
                    <input name="reason" maxLength={300} className="input" placeholder={a ? "Gerekçe (zorunlu)" : "Gerekçe (isteğe bağlı)"} aria-label="Gerekçe" required={!!a} />
                    <SubmitButton className="btn-secondary btn-sm" pendingText="…">Kaydet</SubmitButton>
                  </ActionForm>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

async function Report({ eventId }: { eventId: string }) {
  const [stats, cfg] = await Promise.all([attendanceStats(eventId), getAttendanceConfig(eventId)]);
  const failing = stats.filter((s) => !s.meets).length;
  const warn = stats.filter((s) => s.total > 0 && s.rate < cfg.warnBelow).length;
  const ok = stats.length - failing;
  const okPct = stats.length ? Math.round((ok / stats.length) * 100) : 0;
  return (
    <div className="space-y-8">
      <div className="grid items-stretch gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="ink-panel p-6 sm:p-8" aria-labelledby="rapor-baslik">
          <p className="ink-chip"><ClipboardList className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> Koşul: en az %{cfg.threshold}</p>
          <h2 id="rapor-baslik" className="mt-4 font-display text-[26px] font-semibold tracking-[-0.03em] sm:text-[32px]">Devam raporu</h2>
          <p className="ink-muted mt-2 max-w-xl text-[13.5px] leading-relaxed">{`Koşul: en az %${cfg.threshold} · uyarı eşiği: %${cfg.warnBelow} · geç = ${cfg.lateCountsAs}, mazeretli = ${cfg.excusedCountsAs}. ${failing} kişi koşulu karşılamıyor.`}</p>
          <dl className="stagger mt-7 grid grid-cols-3 gap-4">
            {[{ l: "Katılımcı", v: stats.length }, { l: "Koşulu karşılıyor", v: ok }, { l: "Koşul altında", v: failing }].map((x, i) => (
              <div key={x.l} className="ink-stat" style={{ ["--i" as string]: i }}>
                <dd className="big-num text-[38px] sm:text-[46px]"><CountUp value={x.v} duration={900} /></dd>
                <dt className="ink-muted mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em]">{x.l}</dt>
              </div>
            ))}
          </dl>
          <div className="mt-6 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Koşulu karşılayanların oranı" aria-valuenow={okPct} aria-valuemin={0} aria-valuemax={100}>
            <div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${okPct}%` }} />
          </div>
        </section>
        <section className="next-card flex flex-col justify-between gap-5 p-6" aria-labelledby="uyari-baslik">
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em]"><BellRing className="h-3.5 w-3.5" aria-hidden /> Uyarı eşiği %{cfg.warnBelow}</p>
            <p className="big-num mt-3 text-[64px]"><CountUp value={warn} duration={900} /></p>
            <h3 id="uyari-baslik" className="mt-1 text-[14px] font-medium leading-relaxed opacity-80">katılımcı uyarı eşiğinin altında. Bildirim ve e-posta ile haber verin.</h3>
          </div>
          <ActionForm action={sendAttendanceWarnings} className="[&_.alert]:!bg-surface" confirm={`Devam oranı %${cfg.warnBelow} altındaki ${warn} katılımcıya bildirim ve e-posta gönderilecek. Devam?`}>
            <input type="hidden" name="eventId" value={eventId} />
            <SubmitButton className="btn rounded-full bg-[rgb(var(--mark-ink))] px-5 py-2.5 text-[#fffdf9] hover:bg-[rgb(var(--mark-ink)/0.88)]" pendingText="Gönderiliyor…"><BellRing className="h-4 w-4" /> Uyarı gönder ({warn})</SubmitButton>
          </ActionForm>
        </section>
      </div>

      <section aria-labelledby="rapor-liste">
        <div className="sec-head"><span className="sec-no">01</span><h2 id="rapor-liste">Katılımcı bazında devam</h2></div>
        {stats.length === 0 ? <EmptyState title="Aktif katılımcı yok" /> : stats[0]!.total === 0 ? <EmptyState title="Henüz başlamış oturum yok" description="İlk oturum başladığında devam oranları hesaplanır." /> : (
          <Card>
            <TableWrap><table className="table">
              <thead><tr><th>Katılımcı</th><th>Katıldı</th><th>Geç</th><th>Mazeretli</th><th>Devamsız</th><th className="min-w-[180px]">Devam oranı</th><th>Durum</th></tr></thead>
              <tbody>
                {[...stats].sort((a, b) => a.rate - b.rate).map((s) => (
                  <tr key={s.userId} className={s.meets ? "" : "bg-danger/5"}>
                    <td className="font-medium"><span className="flex items-center gap-2.5"><Avatar name={s.name} size={28} /><span className="whitespace-nowrap">{s.name}</span></span></td>
                    <td className="tabular-nums">{s.present}</td><td className="tabular-nums">{s.late}</td><td className="tabular-nums">{s.excused}</td><td className="tabular-nums">{s.absent}</td>
                    <td><div className="flex items-center gap-2.5"><div className="w-28"><ProgressBar value={s.rate} tone={s.meets ? "success" : "danger"} /></div><span className="font-display text-[15px] font-semibold tabular-nums">%{s.rate}</span></div></td>
                    <td>{s.meets ? <Badge tone="green">Koşulu karşılıyor</Badge> : <Badge tone="red">Koşul altında</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table></TableWrap>
          </Card>
        )}
      </section>
    </div>
  );
}

async function Config({ eventId }: { eventId: string }) {
  const cfg = await getAttendanceConfig(eventId);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card className="order-2 lg:order-1">
        <CardBody className="sm:p-7">
          <ActionForm action={saveAttendanceConfig} className="space-y-8">
            <input type="hidden" name="eventId" value={eventId} />
            <div>
              <div className="sec-head"><span className="sec-no">01</span><h2>Eşikler</h2></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Devam koşulu (en az %)" htmlFor="cfg-th" required hint="Belge/sertifika için alt sınır"><input id="cfg-th" name="threshold" type="number" min={0} max={100} step="0.5" required defaultValue={cfg.threshold} className="input" /></Field>
                <Field label="Uyarı eşiği (%)" htmlFor="cfg-wb" required hint="Bu oranın altındakilere uyarı gönderilir (koşuldan küçük olamaz)"><input id="cfg-wb" name="warnBelow" type="number" min={0} max={100} step="0.5" required defaultValue={cfg.warnBelow} className="input" /></Field>
              </div>
            </div>
            <div>
              <div className="sec-head"><span className="sec-no">02</span><h2>Katsayılar</h2></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Geç katılım katsayısı (%)" htmlFor="cfg-late" required hint="50 = geç gelen yarım oturum sayılır"><input id="cfg-late" name="latePct" type="number" min={0} max={100} required defaultValue={Math.round(cfg.lateCountsAs * 100)} className="input" /></Field>
                <Field label="Mazeretli katsayısı (%)" htmlFor="cfg-exc" required hint="100 = mazeretli tam sayılır"><input id="cfg-exc" name="excusedPct" type="number" min={0} max={100} required defaultValue={Math.round(cfg.excusedCountsAs * 100)} className="input" /></Field>
              </div>
            </div>
            <div>
              <div className="sec-head"><span className="sec-no">03</span><h2>Geç sayılma</h2></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Geç sayılma süresi (dk)" htmlFor="cfg-lam" required hint="Oturum başlangıcından bu kadar dakika sonra QR okutan “geç katıldı” sayılır"><input id="cfg-lam" name="lateAfterMin" type="number" min={0} max={240} step={1} required defaultValue={cfg.lateAfterMin} className="input" /></Field>
              </div>
            </div>
            <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>
      <aside className="ink-panel order-1 p-6 lg:sticky lg:top-20 lg:order-2" aria-labelledby="kosul-baslik">
        <p className="ink-chip"><Settings2 className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> Geçerli ayar</p>
        <h2 id="kosul-baslik" className="mt-4 font-display text-[22px] font-semibold tracking-tight">Devam koşulu</h2>
        <p className="big-num mt-3 text-[72px] text-[rgb(var(--coral))]">%{cfg.threshold}</p>
        <div className="relative mt-4 h-2 rounded-full bg-white/10" aria-hidden>
          <div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${Math.max(0, Math.min(100, cfg.threshold))}%` }} />
          <span className="absolute -top-1 h-4 w-0.5 rounded bg-white/70" style={{ left: `${Math.max(0, Math.min(100, cfg.warnBelow))}%` }} />
        </div>
        <p className="ink-muted mt-2 font-mono text-[10.5px] uppercase tracking-[0.12em]">uyarı eşiği %{cfg.warnBelow}</p>
        <p className="ink-muted mt-6 border-t border-white/10 pt-4 text-[12.5px] leading-relaxed">Oran = (Katıldı + Geç × geç katsayısı + Mazeretli × mazeret katsayısı) / başlamış oturum sayısı × 100</p>
      </aside>
    </div>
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
    <section aria-labelledby="gecmis-baslik" className="max-w-4xl">
      <div className="sec-head"><span className="sec-no"><History className="h-3.5 w-3.5" aria-hidden /></span><h2 id="gecmis-baslik">Değişiklik geçmişi</h2></div>
      <p className="mb-6 text-[13px] text-muted">Son 150 yoklama değişikliği (kim, ne zaman, eski → yeni, gerekçe).</p>
      {rows.length === 0 ? <EmptyState title="Henüz kayıt yok" /> : (
        <ol className="tl">
          {rows.map((r, i) => (
            <li key={r.id} data-on={i === 0 ? "" : undefined} style={{ ["--i" as string]: Math.min(i, 10) }}>
              <p className="font-mono text-[11px] text-muted">{fmtDateTime(r.createdAt)}</p>
              <div className="tile mt-1.5 !p-4">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <div className="min-w-0">
                    <p className="font-medium">{nm(r.attendance.userId)}</p>
                    <p className="text-xs text-muted">{r.attendance.session.title}</p>
                  </div>
                  <div className="flex items-center gap-1.5 whitespace-nowrap">{r.oldStatus ? <StatusBadge status={r.oldStatus} labels={ATTENDANCE_LABEL} /> : <span className="text-muted">—</span>} → <StatusBadge status={r.newStatus} labels={ATTENDANCE_LABEL} /></div>
                </div>
                <dl className="mt-3 grid gap-x-6 gap-y-1 border-t border-border/70 pt-3 text-sm sm:grid-cols-[auto_1fr]">
                  <div className="flex gap-2"><dt className="font-mono text-[10.5px] uppercase leading-5 tracking-wider text-muted">Değiştiren</dt><dd>{nm(r.changedById)}</dd></div>
                  <div className="flex gap-2"><dt className="font-mono text-[10.5px] uppercase leading-5 tracking-wider text-muted">Gerekçe</dt><dd className="min-w-0 break-words text-muted">{r.reason ?? "—"}</dd></div>
                </dl>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
