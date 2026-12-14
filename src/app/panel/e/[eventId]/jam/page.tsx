import { Timer, Eye, EyeOff, Activity, Hourglass } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { fmtDateTime, toLocalInput } from "@/lib/format";
import { PageHeader, Card, Field, EmptyState, Badge, TableWrap, ProgressBar } from "@/components/ui";
import { ActionForm, SubmitButton, Countdown } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
import { getJamTheme, submissionDeadline } from "@/server/jam";
import { natural } from "@/server/team-data";
import { saveJamSettings, extendDeadline } from "@/server/jam-actions";

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventPage(eventId, ["ORGANIZER"]);
  const e = ctx.event;
  const deadline = submissionDeadline(e);
  const theme = getJamTheme(e, ctx.user);

  const teams = await db.team.findMany({ where: { eventId }, include: { game: { include: { submissions: { orderBy: { version: "desc" }, take: 1 } } } } });
  teams.sort((a, b) => natural(a.name, b.name));
  const teamIds = teams.map((t) => t.id);
  const [members, lastLogs, tasks, tickets] = await Promise.all([
    db.teamMember.groupBy({ by: ["teamId"], where: { teamId: { in: teamIds }, leftAt: null }, _count: true }),
    db.devlog.groupBy({ by: ["teamId"], where: { teamId: { in: teamIds } }, _max: { createdAt: true } }),
    db.teamTask.groupBy({ by: ["teamId", "status"], where: { teamId: { in: teamIds } }, _count: true }),
    db.supportTicket.groupBy({ by: ["teamId"], where: { teamId: { in: teamIds }, status: { not: "RESOLVED" } }, _count: true }),
  ]);
  const memberN = new Map(members.map((m) => [m.teamId, m._count]));
  const logAt = new Map(lastLogs.map((m) => [m.teamId, m._max.createdAt]));
  const ticketN = new Map(tickets.map((m) => [m.teamId, m._count]));
  const taskN = (id: string, s?: string) => tasks.filter((t) => t.teamId === id && (!s || t.status === s)).reduce((a, t) => a + t._count, 0);
  const withGame = teams.filter((t) => t.game).length;
  const submitted = teams.filter((t) => t.game?.submissions[0]).length;
  const published = teams.filter((t) => t.game?.published).length;
  const label = "ink-muted font-mono text-[10.5px] uppercase tracking-[0.14em]";

  return (
    <>
      <PageHeader eyebrow="Game Jam" title="Jam yönetimi" description="Yarışma teması, kurallar, teslim süresi ve takım ilerleme izleme." />

      {/* Geri sayım + tema */}
      <section className="ink-panel mb-10 p-6 sm:p-8" aria-label="Jam durumu">
        <div className="grid gap-8 lg:grid-cols-[auto_1fr] lg:gap-12">
          <div>
            <Countdown to={deadline.toISOString()} label="Teslime kalan süre" className="[&_.text-3xl]:!text-[40px] sm:[&_.text-3xl]:!text-[56px]" />
            <p className="ink-muted mt-4 text-sm">Geçerli teslim: <strong className="text-white">{fmtDateTime(deadline)}</strong></p>
          </div>
          <div className="lg:border-l lg:border-white/15 lg:pl-12">
            <p className={label}>Yarışma teması</p>
            {theme.revealed ? (
              <>
                <p className="pop-in mt-3 break-words font-display text-[30px] font-semibold leading-[1.08] tracking-[-0.03em] text-[rgb(var(--coral))] sm:text-[40px]">{e.jamTheme || "—"}</p>
                <span className="ink-chip mt-4"><Eye className="h-3.5 w-3.5" aria-hidden /> Tema açıklandı</span>
              </>
            ) : (
              <>
                <p className="mt-3 select-none font-display text-[30px] font-semibold leading-[1.08] tracking-[0.2em] text-white/25 sm:text-[40px]" aria-hidden>● ● ● ● ●</p>
                <span className="ink-chip mt-4"><EyeOff className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> Tema gizli · {fmtDateTime(theme.revealAt)}</span>
              </>
            )}
          </div>
        </div>
        <dl className="stagger mt-8 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-white/10 pt-6 sm:grid-cols-4">
          {[{ l: "Takım", v: teams.length }, { l: "Oyun oluşturan", v: withGame }, { l: "Teslim yapan", v: submitted }, { l: "Yayında", v: published }].map((s, i) => (
            <div key={s.l} className="ink-stat" style={{ ["--i" as string]: i }}>
              <dd className="big-num text-[34px]"><CountUp value={s.v} duration={1100} /></dd>
              <dt className={`${label} mt-1.5`}>{s.l}</dt>
            </div>
          ))}
        </dl>
      </section>

      <div className="mb-10 grid items-start gap-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section aria-labelledby="jam-ayar-baslik">
          <div className="sec-head"><span className="sec-no">01</span><h2 id="jam-ayar-baslik">Jam ayarları</h2></div>
          <div className="card p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <span className="kit-ico h-9 w-9"><Timer className="h-4 w-4" aria-hidden /></span>
              {theme.revealed ? <Badge tone="green"><Eye className="h-3 w-3" /> Tema açıklandı</Badge> : <Badge tone="yellow"><EyeOff className="h-3 w-3" /> Tema gizli · {fmtDateTime(theme.revealAt)}</Badge>}
            </div>
            <ActionForm action={saveJamSettings} className="space-y-4">
              <input type="hidden" name="eventId" value={eventId} />
              <Field label="Yarışma teması" htmlFor="jamTheme" hint="Açıklanma zamanına kadar katılımcılara sunucu tarafında bile gönderilmez."><input id="jamTheme" name="jamTheme" maxLength={200} defaultValue={e.jamTheme ?? ""} className="input" /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Tema açıklanma zamanı" htmlFor="themeRevealAt" hint="Boşsa jam başlangıcında açıklanır."><input id="themeRevealAt" name="themeRevealAt" type="datetime-local" defaultValue={toLocalInput(e.themeRevealAt)} className="input" /></Field>
                <Field label="Teslim son tarihi" htmlFor="submissionDeadline" hint={`Boşsa jam bitişi: ${fmtDateTime(e.jamEnd)}`}><input id="submissionDeadline" name="submissionDeadline" type="datetime-local" defaultValue={toLocalInput(e.submissionDeadline)} className="input" /></Field>
              </div>
              <Field label="Jam kuralları" htmlFor="jamRules"><textarea id="jamRules" name="jamRules" rows={6} maxLength={10000} defaultValue={e.jamRules} className="input" /></Field>
              <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>
            </ActionForm>
          </div>
        </section>

        <section aria-labelledby="sure-baslik" className="lg:sticky lg:top-24">
          <div className="sec-head"><span className="sec-no">02</span><h2 id="sure-baslik">Süre uzat</h2></div>
          <div className="card border-dashed !border-danger/30 p-5 sm:p-6">
            <p className="mb-5 flex items-center gap-3 text-sm text-muted"><span className="kit-ico kit-ico-danger h-9 w-9"><Hourglass className="h-4 w-4" aria-hidden /></span>{`Geçerli teslim: ${fmtDateTime(deadline)}`}</p>
            <ActionForm action={extendDeadline} className="space-y-3" resetOnSuccess confirm="Teslim süresi uzatılacak ve tüm katılımcılara bildirim gönderilecek. Onaylıyor musunuz?">
              <input type="hidden" name="eventId" value={eventId} />
              <Field label="Yeni son tarih" htmlFor="newDeadline" required><input id="newDeadline" name="newDeadline" type="datetime-local" required className="input" /></Field>
              <Field label="Gerekçe" htmlFor="reason" required hint="Katılımcılara iletilir ve denetim kaydına yazılır."><textarea id="reason" name="reason" rows={3} required minLength={5} maxLength={300} className="input" /></Field>
              <SubmitButton className="btn-danger" pendingText="Uzatılıyor…">Süreyi uzat</SubmitButton>
            </ActionForm>
          </div>
        </section>
      </div>

      <section aria-labelledby="izleme-baslik">
        <div className="sec-head"><span className="sec-no">03</span><h2 id="izleme-baslik">Takım izleme</h2></div>
        <p className="-mt-1 mb-4 flex items-center gap-2.5 text-sm text-muted"><Activity className="h-4 w-4 shrink-0 text-[rgb(var(--coral-text))]" aria-hidden />Oyun kayıtları yalnızca okunur; teslim işlemleri oyun modülündedir.</p>
        {teams.length === 0 ? <EmptyState title="Takım yok" description="Takımlar oluşturulduğunda ilerleme burada izlenir." /> : (
          <Card>
            <TableWrap>
              <table className="table">
                <thead><tr><th>Takım</th><th>Üye</th><th>Son devlog</th><th className="min-w-[140px]">Görevler</th><th>Açık talep</th><th>Oyun</th><th>Son sürüm</th><th>Kesin sürüm</th><th>Yayın</th></tr></thead>
                <tbody>
                  {teams.map((t) => {
                    const total = taskN(t.id), done = taskN(t.id, "DONE");
                    const sub = t.game?.submissions[0];
                    const open = ticketN.get(t.id) ?? 0;
                    return (
                      <tr key={t.id}>
                        <td className="whitespace-nowrap font-display text-[15px] font-semibold tracking-tight">{t.name}</td>
                        <td className="font-mono tabular-nums">{memberN.get(t.id) ?? 0}</td>
                        <td className="whitespace-nowrap text-muted">{fmtDateTime(logAt.get(t.id))}</td>
                        <td><div className="space-y-1"><span className="font-mono text-xs text-muted">{done} / {total}</span><ProgressBar value={total ? (done / total) * 100 : 0} tone="success" /></div></td>
                        <td>{open ? <Badge tone="yellow">{open}</Badge> : <span className="text-muted">0</span>}</td>
                        <td>{t.game ? <Badge dot tone="green">Var</Badge> : <Badge>Yok</Badge>}</td>
                        <td className="whitespace-nowrap">{sub ? <><span className="font-mono">v{sub.version}</span> <span className="text-xs text-muted">{fmtDateTime(sub.createdAt)}</span></> : "—"}</td>
                        <td className="font-mono">{t.game?.finalVersion ? `v${t.game.finalVersion}` : "—"}</td>
                        <td>{t.game?.published ? <Badge dot tone="green">Yayında</Badge> : <Badge>Yayında değil</Badge>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          </Card>
        )}
      </section>
    </>
  );
}
