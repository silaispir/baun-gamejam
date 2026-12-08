import { Timer, Eye, EyeOff, Activity } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { fmtDateTime, toLocalInput } from "@/lib/format";
import { PageHeader, Card, CardHeader, CardBody, Field, EmptyState, Badge, TableWrap, ProgressBar } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/ui/client";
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

  return (
    <>
      <PageHeader eyebrow="Game Jam" title="Jam yönetimi" description="Yarışma teması, kurallar, teslim süresi ve takım ilerleme izleme." />
      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader icon={<Timer className="h-4 w-4" />} title="Jam ayarları"
            action={theme.revealed ? <Badge tone="green"><Eye className="h-3 w-3" /> Tema açıklandı</Badge> : <Badge tone="yellow"><EyeOff className="h-3 w-3" /> Tema gizli · {fmtDateTime(theme.revealAt)}</Badge>} />
          <CardBody>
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
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Süre uzat" description={`Geçerli teslim: ${fmtDateTime(deadline)}`} />
          <CardBody>
            <ActionForm action={extendDeadline} className="space-y-3" resetOnSuccess confirm="Teslim süresi uzatılacak ve tüm katılımcılara bildirim gönderilecek. Onaylıyor musunuz?">
              <input type="hidden" name="eventId" value={eventId} />
              <Field label="Yeni son tarih" htmlFor="newDeadline" required><input id="newDeadline" name="newDeadline" type="datetime-local" required className="input" /></Field>
              <Field label="Gerekçe" htmlFor="reason" required hint="Katılımcılara iletilir ve denetim kaydına yazılır."><textarea id="reason" name="reason" rows={3} required minLength={5} maxLength={300} className="input" /></Field>
              <SubmitButton className="btn-danger" pendingText="Uzatılıyor…">Süreyi uzat</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader icon={<Activity className="h-4 w-4" />} title="Takım izleme" description="Oyun kayıtları yalnızca okunur; teslim işlemleri oyun modülündedir." />
        {teams.length === 0 ? <CardBody><EmptyState title="Takım yok" description="Takımlar oluşturulduğunda ilerleme burada izlenir." /></CardBody> : (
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
                      <td className="font-medium">{t.name}</td>
                      <td>{memberN.get(t.id) ?? 0}</td>
                      <td className="whitespace-nowrap text-muted">{fmtDateTime(logAt.get(t.id))}</td>
                      <td><div className="space-y-1"><span className="text-xs text-muted">{done} / {total}</span><ProgressBar value={total ? (done / total) * 100 : 0} tone="success" /></div></td>
                      <td>{open ? <Badge tone="yellow">{open}</Badge> : <span className="text-muted">0</span>}</td>
                      <td>{t.game ? <Badge tone="green">Var</Badge> : <Badge>Yok</Badge>}</td>
                      <td className="whitespace-nowrap">{sub ? <>v{sub.version} <span className="text-xs text-muted">{fmtDateTime(sub.createdAt)}</span></> : "—"}</td>
                      <td>{t.game?.finalVersion ? `v${t.game.finalVersion}` : "—"}</td>
                      <td>{t.game?.published ? <Badge tone="green">Yayında</Badge> : <Badge>Yayında değil</Badge>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>
    </>
  );
}
