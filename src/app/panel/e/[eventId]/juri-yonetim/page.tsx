import Link from "next/link";
import { Bell, Check, Minus, Trophy, Wand2 } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, EmptyState, Field, PageHeader, ProgressBar, Tabs, TableWrap } from "@/components/ui";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import {
  assignAward, autoAssignTop3, deleteAward, deleteCriterion, remindJury, saveAward, saveCriterion,
  setGamePublished, setResultsPublished, setVoting,
} from "@/server/jury";
import { eligibleGames, loadResults } from "@/server/results";
import { deadlineOf, isPastDeadline } from "@/server/game-utils";

export const metadata = { title: "Jüri ve sonuçlar" };
const TABS = ["kriterler", "ilerleme", "sonuclar", "oyunlar"] as const;
type Tab = (typeof TABS)[number];

export default async function Page({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const ctx = await eventPage(eventId, ["ORGANIZER"]);
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "kriterler";
  const base = `/panel/e/${eventId}/juri-yonetim`;

  return (
    <>
      <PageHeader title="Jüri ve sonuçlar" description="Kriterleri tanımlayın, jüri ilerlemesini izleyin, sonuçları ve ödülleri yönetin." />
      <Tabs active={tab} items={[
        { key: "kriterler", label: "Kriterler", href: `${base}?tab=kriterler` },
        { key: "ilerleme", label: "İlerleme", href: `${base}?tab=ilerleme` },
        { key: "sonuclar", label: "Sonuçlar ve ödüller", href: `${base}?tab=sonuclar` },
        { key: "oyunlar", label: "Oyunlar", href: `${base}?tab=oyunlar` },
      ]} />
      {tab === "kriterler" && <Criteria eventId={eventId} />}
      {tab === "ilerleme" && <Progress eventId={eventId} />}
      {tab === "sonuclar" && <Results eventId={eventId} />}
      {tab === "oyunlar" && <Games eventId={eventId} deadline={deadlineOf(ctx.event)} past={isPastDeadline(ctx.event)} />}
    </>
  );
}

async function Criteria({ eventId }: { eventId: string }) {
  const [criteria, scoreCounts] = await Promise.all([
    db.criterion.findMany({ where: { eventId, scope: "JURY" }, orderBy: [{ order: "asc" }, { name: "asc" }] }),
    db.juryScore.groupBy({ by: ["criterionId"], where: { game: { eventId } }, _count: { _all: true } }),
  ]);
  const used = new Set(scoreCounts.map((s) => s.criterionId));
  const totalW = criteria.reduce((s, c) => s + c.weight, 0);
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Jüri kriterleri" description={`Toplam ağırlık: ${totalW}. Oyun puanı = Σ(ağırlık × normalize puan) / Σ ağırlık × 100. Puan girilmiş kriterin aralığı değiştirilemez ve silinemez.`} />
        <CardBody className="divide-y divide-border p-0">
          {criteria.length === 0 && <div className="p-5"><EmptyState title="Henüz kriter yok" description="Aşağıdan ilk kriteri ekleyin (ör. Oynanış, Özgünlük, Görsellik)." /></div>}
          {criteria.map((c, i) => (
            <div key={c.id} className="flex flex-wrap items-end gap-3 px-5 py-4">
              <span className="mb-2.5 w-6 font-mono text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
              <ActionForm action={saveCriterion} className="grid flex-1 items-end gap-3 sm:grid-cols-[minmax(0,2.2fr)_repeat(4,minmax(0,1fr))_auto]">
                <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="id" value={c.id} />
                <Field label="Ad"><input name="name" className="input" defaultValue={c.name} required maxLength={60} /></Field>
                <Field label="Ağırlık"><input name="weight" type="number" step="0.1" min="0.1" max="100" className="input" defaultValue={c.weight} required /></Field>
                <Field label="Min"><input name="minScore" type="number" className="input" defaultValue={c.minScore} required disabled={used.has(c.id)} /></Field>
                <Field label="Maks"><input name="maxScore" type="number" className="input" defaultValue={c.maxScore} required disabled={used.has(c.id)} /></Field>
                <Field label="Sıra"><input name="order" type="number" className="input" defaultValue={c.order} /></Field>
                {used.has(c.id) && <><input type="hidden" name="minScore" value={c.minScore} /><input type="hidden" name="maxScore" value={c.maxScore} /></>}
                <SubmitButton className="btn-secondary btn-sm mb-0.5" pendingText="Kaydediliyor…">Kaydet</SubmitButton>
              </ActionForm>
              <div className="mb-0.5 w-[72px]">
                {used.has(c.id)
                  ? <Badge tone="yellow">Puanlı</Badge>
                  : <ActionButton action={deleteCriterion} fields={{ eventId, id: c.id }} className="btn-danger btn-sm" confirm={`"${c.name}" kriteri silinsin mi?`}>Sil</ActionButton>}
              </div>
            </div>
          ))}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Yeni kriter" />
        <CardBody>
          <ActionForm action={saveCriterion} resetOnSuccess className="grid gap-3 sm:grid-cols-6">
            <input type="hidden" name="eventId" value={eventId} />
            <Field label="Ad" className="sm:col-span-2" required><input name="name" className="input" required maxLength={60} /></Field>
            <Field label="Ağırlık" required><input name="weight" type="number" step="0.1" min="0.1" max="100" defaultValue={1} className="input" required /></Field>
            <Field label="Min" required><input name="minScore" type="number" defaultValue={0} className="input" required /></Field>
            <Field label="Maks" required><input name="maxScore" type="number" defaultValue={10} className="input" required /></Field>
            <Field label="Sıra"><input name="order" type="number" defaultValue={criteria.length + 1} className="input" /></Field>
            <div className="sm:col-span-6"><SubmitButton pendingText="Ekleniyor…">Kriter ekle</SubmitButton></div>
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}

async function Progress({ eventId }: { eventId: string }) {
  const [{ items }, juries, reviews] = await Promise.all([
    eligibleGames(eventId),
    db.eventRole.findMany({ where: { eventId, role: "JURY", active: true }, include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } }),
    db.juryReview.findMany({ where: { game: { eventId } }, select: { gameId: true, juryId: true, status: true } }),
  ]);
  const st = new Map(reviews.map((r) => [`${r.gameId}:${r.juryId}`, r.status]));
  const total = items.length * juries.length;
  const done = reviews.filter((r) => r.status === "SUBMITTED" && items.some((i) => i.game.id === r.gameId) && juries.some((j) => j.userId === r.juryId)).length;
  if (!juries.length || !items.length) {
    return <EmptyState title={!juries.length ? "Jüri üyesi atanmamış" : "Değerlendirilecek oyun yok"} description={!juries.length ? "Ekip ve roller bölümünden JÜRİ rolü atayın." : "Kesin sürümü olan oyun bulunmuyor."} />;
  }
  return (
    <div className="space-y-6">
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-[220px] flex-1">
            <div className="mb-2 flex justify-between text-sm"><span className="font-medium">Genel ilerleme</span><span className="text-muted">{done} / {total}</span></div>
            <ProgressBar value={total ? (done / total) * 100 : 0} tone="success" />
          </div>
          <ActionForm action={remindJury} confirm="Eksik değerlendirmesi olan tüm jüri üyelerine bildirim gönderilsin mi?">
            <input type="hidden" name="eventId" value={eventId} />
            <SubmitButton className="btn-secondary" pendingText="Gönderiliyor…"><Bell className="h-4 w-4" /> Hatırlatma gönder</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>
      <Card>
        <TableWrap>
          <table className="table">
            <thead><tr><th>Oyun</th>{juries.map((j) => <th key={j.id} className="text-center">{j.user.name}</th>)}<th className="text-center">Tamamlanan</th></tr></thead>
            <tbody>
              {items.map((i) => {
                const n = juries.filter((j) => st.get(`${i.game.id}:${j.userId}`) === "SUBMITTED").length;
                return (
                  <tr key={i.game.id}>
                    <td><div className="font-medium">{i.game.title}</div><div className="text-xs text-muted">{i.teamName}</div></td>
                    {juries.map((j) => {
                      const s = st.get(`${i.game.id}:${j.userId}`);
                      return <td key={j.id} className="text-center">{s === "SUBMITTED" ? <Check className="mx-auto h-4 w-4 text-success" aria-label="Gönderildi" /> : s === "DRAFT" ? <Badge tone="yellow">Taslak</Badge> : <Minus className="mx-auto h-4 w-4 text-muted" aria-label="Eksik" />}</td>;
                    })}
                    <td className="text-center"><Badge tone={n === juries.length ? "green" : "gray"}>{n}/{juries.length}</Badge></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      </Card>
    </div>
  );
}

async function Results({ eventId }: { eventId: string }) {
  const [{ event, rows, criteria }, awards] = await Promise.all([
    loadResults(eventId),
    db.award.findMany({ where: { eventId }, orderBy: [{ rank: "asc" }, { name: "asc" }], include: { game: { select: { title: true } } } }),
  ]);
  const allGames = await db.game.findMany({ where: { eventId }, select: { id: true, title: true }, orderBy: { title: "asc" } });
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div><p className="font-semibold">Halk oylaması</p><p className="text-sm text-muted">{event.votingOpen ? "Açık — ziyaretçiler favori oyuna oy verebilir." : "Kapalı."}</p></div>
            <ActionForm action={setVoting} confirm={event.votingOpen ? "Halk oylaması kapatılsın mı?" : "Halk oylaması açılsın mı?"}>
              <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="open" value={event.votingOpen ? "0" : "1"} />
              <SubmitButton className={event.votingOpen ? "btn-danger" : "btn-primary"}>{event.votingOpen ? "Kapat" : "Aç"}</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <div><p className="font-semibold">Sonuçların yayını</p><p className="text-sm text-muted">{event.resultsPublished ? `Yayınlandı — ${fmtDateTime(event.resultsAt)} itibarıyla herkese görünür.` : `Gizli. Planlanan zaman: ${fmtDateTime(event.resultsAt)}`}</p></div>
            <ActionForm action={setResultsPublished} confirm={event.resultsPublished ? "Sonuçlar gizlensin mi?" : "Sonuçlar yayınlansın mı? Yayınlandıktan sonra jüri değerlendirmeleri kilitlenir."}>
              <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="publish" value={event.resultsPublished ? "0" : "1"} />
              <SubmitButton className={event.resultsPublished ? "btn-danger" : "btn-primary"}>{event.resultsPublished ? "Gizle" : "Yayınla"}</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Nihai sıralama" icon={<Trophy className="h-4 w-4" />}
          description={criteria.length ? "Eşitlikte: 1) daha fazla halk oyu 2) daha erken kesin sürüm 3) alfabetik." : "Önce jüri kriteri tanımlayın."}
          action={rows.some((r) => r.score !== null) && (
            <ActionForm action={autoAssignTop3} confirm="İlk 3 oyun 1./2./3. sıra ödüllerine atanacak (mevcut atamaların üzerine yazılır). Devam edilsin mi?">
              <input type="hidden" name="eventId" value={eventId} />
              <SubmitButton className="btn-secondary btn-sm"><Wand2 className="h-3.5 w-3.5" /> İlk 3&apos;ü otomatik ata</SubmitButton>
            </ActionForm>
          )} />
        {rows.length === 0 ? <CardBody><EmptyState title="Sıralanacak oyun yok" /></CardBody> : (
          <TableWrap>
            <table className="table">
              <thead><tr><th>#</th><th>Oyun</th><th>Takım</th><th className="text-right">Puan</th><th className="text-right">İnceleme</th><th className="text-right">Halk oyu</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.gameId}>
                    <td className="font-semibold">{r.rank}</td><td className="font-medium">{r.game.title}</td><td className="text-muted">{r.teamName}</td>
                    <td className="text-right tabular-nums">{r.score === null ? "—" : r.score.toFixed(2)}</td>
                    <td className="text-right tabular-nums">{r.reviewCount}</td><td className="text-right tabular-nums">{r.votes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      <Card>
        <CardHeader title="Ödül kategorileri" description="Ad ve sıra tanımlayın, ardından oyuna atayın." />
        <CardBody className="space-y-4">
          {awards.length === 0 && <p className="text-sm text-muted">Henüz ödül kategorisi yok.</p>}
          {awards.map((a) => (
            <div key={a.id} className="grid gap-3 rounded-xl border border-border p-4 lg:grid-cols-[1fr_1fr_auto]">
              <ActionForm action={saveAward} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="id" value={a.id} />
                <Field label="Ad" className="min-w-[160px] flex-1"><input name="name" className="input" defaultValue={a.name} required maxLength={80} /></Field>
                <Field label="Sıra" className="w-20"><input name="rank" type="number" min={1} max={99} className="input" defaultValue={a.rank} required /></Field>
                <SubmitButton className="btn-secondary btn-sm">Kaydet</SubmitButton>
              </ActionForm>
              <ActionForm action={assignAward} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="id" value={a.id} />
                <Field label="Kazanan oyun" className="min-w-[160px] flex-1">
                  <select name="gameId" className="input" defaultValue={a.gameId ?? ""}><option value="">— Atanmadı —</option>{allGames.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</select>
                </Field>
                <SubmitButton className="btn-secondary btn-sm">Ata</SubmitButton>
              </ActionForm>
              <div className="flex items-end"><ActionButton action={deleteAward} fields={{ eventId, id: a.id }} className="btn-danger btn-sm" confirm={`"${a.name}" ödülü silinsin mi?`}>Sil</ActionButton></div>
            </div>
          ))}
          <ActionForm action={saveAward} resetOnSuccess className="flex flex-wrap items-end gap-2 border-t border-border pt-4">
            <input type="hidden" name="eventId" value={eventId} />
            <Field label="Yeni ödül adı" className="min-w-[200px] flex-1"><input name="name" className="input" required maxLength={80} placeholder="Örn. En İyi Sanat" /></Field>
            <Field label="Sıra" className="w-20"><input name="rank" type="number" min={1} max={99} defaultValue={awards.length + 1} className="input" required /></Field>
            <SubmitButton pendingText="Ekleniyor…">Ödül ekle</SubmitButton>
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}

async function Games({ eventId, deadline, past }: { eventId: string; deadline: Date; past: boolean }) {
  const [{ items }, games] = await Promise.all([
    eligibleGames(eventId),
    db.game.findMany({ where: { eventId }, include: { team: { select: { name: true } }, submissions: { select: { version: true, html5Dir: true } } }, orderBy: { createdAt: "asc" } }),
  ]);
  const finals = new Map(items.map((i) => [i.game.id, i.finalVersion]));
  const teamsWithout = await db.team.findMany({ where: { eventId, game: null }, select: { name: true } });
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">Teslim son tarihi: <strong>{fmtDateTime(deadline)}</strong> {past ? <Badge tone="red">Geçti</Badge> : <Badge tone="green">Devam ediyor</Badge>}</p>
      {games.length === 0 ? <EmptyState title="Henüz oyun kaydı yok" description="Takımlar oyun bilgilerini kaydettiğinde burada listelenir." /> : (
        <Card>
          <TableWrap>
            <table className="table">
              <thead><tr><th>Oyun</th><th>Takım</th><th>Sürüm</th><th>Kesin</th><th>Durum</th><th /></tr></thead>
              <tbody>
                {games.map((g) => {
                  const fv = finals.get(g.id);
                  return (
                    <tr key={g.id}>
                      <td className="font-medium">{g.title}{g.submissions.some((s) => s.html5Dir) && <Badge tone="brand" className="ml-2">HTML5</Badge>}</td>
                      <td className="text-muted">{g.team.name}</td>
                      <td>{g.submissions.length ? `v${Math.max(...g.submissions.map((s) => s.version))}` : <Badge tone="red">Teslim yok</Badge>}</td>
                      <td>{fv ? `v${fv}${g.finalVersion == null ? " (otomatik)" : ""}` : "—"}</td>
                      <td>{g.published ? <Badge tone="green">Yayında</Badge> : <Badge>Yayınlanmadı</Badge>}</td>
                      <td className="whitespace-nowrap text-right">
                        <Link href={`/oyun/${g.slug}?onizleme=1`} className="btn-ghost btn-sm">Önizle</Link>
                        <ActionForm action={setGamePublished} className="inline" showSuccess={false} confirm={g.published ? `"${g.title}" yayından kaldırılsın mı?` : `"${g.title}" herkese açık olarak yayınlansın mı?`}>
                          <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="gameId" value={g.id} /><input type="hidden" name="publish" value={g.published ? "0" : "1"} />
                          <SubmitButton className={g.published ? "btn-danger btn-sm" : "btn-primary btn-sm"}>{g.published ? "Yayından kaldır" : "Yayınla"}</SubmitButton>
                        </ActionForm>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      )}
      {teamsWithout.length > 0 && (
        <Card><CardHeader title="Oyun kaydı olmayan takımlar" /><CardBody><div className="flex flex-wrap gap-2">{teamsWithout.map((t) => <Badge key={t.name} tone="red">{t.name}</Badge>)}</div></CardBody></Card>
      )}
    </div>
  );
}
