import Link from "next/link";
import { Bell, Check, Eye, Megaphone, Minus, Plus, Scale, Trophy, Vote, Wand2 } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { Avatar, Badge, Card, CardBody, EmptyState, Field, PageHeader, Tabs, TableWrap } from "@/components/ui";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
import {
  assignAward, autoAssignTop3, deleteAward, deleteCriterion, remindJury, saveAward, saveCriterion,
  setGamePublished, setResultsPublished, setVoting,
} from "@/server/jury";
import { eligibleGames, loadResults } from "@/server/results";
import { deadlineOf, isPastDeadline } from "@/server/game-utils";

export const metadata = { title: "Jüri ve sonuçlar" };
const TABS = ["kriterler", "ilerleme", "sonuclar", "oyunlar"] as const;
type Tab = (typeof TABS)[number];

const CORAL_BTN = "btn rounded-full bg-[rgb(var(--coral))] px-5 text-[rgb(var(--mark-ink))] hover:brightness-105";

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
  const share = (w: number) => (totalW > 0 ? (w / totalW) * 100 : 0);
  return (
    <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section aria-labelledby="kriter-baslik" className="order-2 min-w-0 xl:order-1">
        <div className="sec-head"><span className="sec-no">01</span><h2 id="kriter-baslik">Jüri kriterleri</h2></div>
        {criteria.length === 0 && <EmptyState title="Henüz kriter yok" description="Aşağıdan ilk kriteri ekleyin (ör. Oynanış, Özgünlük, Görsellik)." />}
        <ul className="stagger grid gap-3">
          {criteria.map((c, i) => (
            <li key={c.id} className="tile tile-hover" style={{ ["--i" as string]: Math.min(i, 10) }}>
              <div className="mb-4 flex items-center gap-3">
                <span className="font-mono text-xs text-[rgb(var(--coral-deep))]">{String(i + 1).padStart(2, "0")}</span>
                <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={`${c.name} ağırlık payı`} aria-valuenow={Math.round(share(c.weight))} aria-valuemin={0} aria-valuemax={100}>
                  <div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${share(c.weight)}%`, animationDelay: `${150 + Math.min(i, 10) * 70}ms` }} />
                </div>
                <span className="font-display text-[15px] font-semibold tabular-nums">%{Math.round(share(c.weight))}</span>
                <div className="shrink-0">
                  {used.has(c.id)
                    ? <Badge tone="yellow">Puanlı</Badge>
                    : <ActionButton action={deleteCriterion} fields={{ eventId, id: c.id }} className="btn-danger btn-sm" confirm={`"${c.name}" kriteri silinsin mi?`}>Sil</ActionButton>}
                </div>
              </div>
              <ActionForm action={saveCriterion} className="grid items-end gap-3 sm:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto]">
                <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="id" value={c.id} />
                <Field label="Ad"><input name="name" className="input" defaultValue={c.name} required maxLength={60} /></Field>
                <Field label="Ağırlık"><input name="weight" type="number" step="0.1" min="0.1" max="100" className="input" defaultValue={c.weight} required /></Field>
                <Field label="Min"><input name="minScore" type="number" className="input" defaultValue={c.minScore} required disabled={used.has(c.id)} /></Field>
                <Field label="Maks"><input name="maxScore" type="number" className="input" defaultValue={c.maxScore} required disabled={used.has(c.id)} /></Field>
                <Field label="Sıra"><input name="order" type="number" className="input" defaultValue={c.order} /></Field>
                {used.has(c.id) && <><input type="hidden" name="minScore" value={c.minScore} /><input type="hidden" name="maxScore" value={c.maxScore} /></>}
                <SubmitButton className="btn-secondary btn-sm mb-0.5" pendingText="Kaydediliyor…">Kaydet</SubmitButton>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>

      <aside className="order-1 space-y-6 xl:sticky xl:top-20 xl:order-2">
        <section className="ink-panel p-6" aria-label="Ağırlık özeti">
          <p className="ink-chip"><Scale className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> {criteria.length} kriter</p>
          <p className="big-num mt-4 text-[64px] text-[rgb(var(--coral))]">{totalW}</p>
          <p className="ink-muted mt-1 font-mono text-[10.5px] uppercase tracking-[0.14em]">Toplam ağırlık</p>
          {criteria.length > 0 && (
            <div className="mt-5 flex h-3 gap-0.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
              {criteria.map((c, i) => <div key={c.id} className="bar-fill h-full bg-[rgb(var(--coral))]" style={{ width: `${share(c.weight)}%`, opacity: Math.max(0.3, 1 - i * 0.14), animationDelay: `${200 + Math.min(i, 10) * 90}ms` }} />)}
            </div>
          )}
          <p className="ink-muted mt-5 border-t border-white/10 pt-4 text-[12.5px] leading-relaxed">{`Toplam ağırlık: ${totalW}. Oyun puanı = Σ(ağırlık × normalize puan) / Σ ağırlık × 100. Puan girilmiş kriterin aralığı değiştirilemez ve silinemez.`}</p>
        </section>

        <Card>
          <CardBody>
            <h2 className="mb-4 flex items-center gap-2.5 font-display text-[17px] font-semibold tracking-tight"><span className="kit-ico h-8 w-8"><Plus className="h-4 w-4" aria-hidden /></span>Yeni kriter</h2>
            <ActionForm action={saveCriterion} resetOnSuccess className="grid grid-cols-2 gap-3">
              <input type="hidden" name="eventId" value={eventId} />
              <Field label="Ad" className="col-span-2" required><input name="name" className="input" required maxLength={60} /></Field>
              <Field label="Ağırlık" required><input name="weight" type="number" step="0.1" min="0.1" max="100" defaultValue={1} className="input" required /></Field>
              <Field label="Sıra"><input name="order" type="number" defaultValue={criteria.length + 1} className="input" /></Field>
              <Field label="Min" required><input name="minScore" type="number" defaultValue={0} className="input" required /></Field>
              <Field label="Maks" required><input name="maxScore" type="number" defaultValue={10} className="input" required /></Field>
              <div className="col-span-2"><SubmitButton pendingText="Ekleniyor…">Kriter ekle</SubmitButton></div>
            </ActionForm>
          </CardBody>
        </Card>
      </aside>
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
  const pct = total ? Math.round((done / total) * 100) : 0;
  const R = 52, C = 2 * Math.PI * R;
  return (
    <div className="space-y-8">
      <section className="ink-panel p-6 sm:p-8" aria-label="Genel ilerleme">
        <div className="grid items-center gap-8 md:grid-cols-[auto_1fr_auto]">
          <div className="relative mx-auto h-36 w-36 shrink-0 md:mx-0" role="progressbar" aria-label="Genel ilerleme" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <svg viewBox="0 0 120 120" className="donut-in h-full w-full -rotate-90" aria-hidden>
              <circle cx="60" cy="60" r={R} fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth="10" />
              <circle cx="60" cy="60" r={R} fill="none" stroke="rgb(var(--coral))" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(pct / 100) * C} ${C}`} />
            </svg>
            <div className="absolute inset-0 grid place-content-center text-center"><span className="big-num text-[34px]">%{pct}</span></div>
          </div>
          <div className="min-w-0">
            <p className="ink-muted font-mono text-[10.5px] uppercase tracking-[0.14em]">Genel ilerleme</p>
            <p className="big-num mt-2 text-[48px] sm:text-[60px]"><CountUp value={done} duration={900} /><span className="text-white/40"> / {total}</span></p>
            <p className="ink-muted mt-2 text-sm">{items.length} oyun × {juries.length} jüri üyesi</p>
          </div>
          <ActionForm action={remindJury} className="[&_.alert]:!bg-surface" confirm="Eksik değerlendirmesi olan tüm jüri üyelerine bildirim gönderilsin mi?">
            <input type="hidden" name="eventId" value={eventId} />
            <SubmitButton className={CORAL_BTN} pendingText="Gönderiliyor…"><Bell className="h-4 w-4" /> Hatırlatma gönder</SubmitButton>
          </ActionForm>
        </div>
      </section>

      <section aria-labelledby="juri-uyeler">
        <div className="sec-head"><span className="sec-no">01</span><h2 id="juri-uyeler">Jüri üyeleri</h2></div>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {juries.map((j, i) => {
            const n = items.filter((it) => st.get(`${it.game.id}:${j.userId}`) === "SUBMITTED").length;
            const d = items.filter((it) => st.get(`${it.game.id}:${j.userId}`) === "DRAFT").length;
            return (
              <li key={j.id} className="tile tile-hover">
                <div className="flex items-center gap-3">
                  <Avatar name={j.user.name} size={38} />
                  <div className="min-w-0 flex-1"><p className="truncate font-medium">{j.user.name}</p><p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">{d} taslak · {items.length - n - d} eksik</p></div>
                  <p className="big-num text-[26px]">{n}<span className="text-[15px] text-muted">/{items.length}</span></p>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden><div className={`bar-fill h-full rounded-full ${n === items.length ? "bg-success" : "bg-[rgb(var(--coral))]"}`} style={{ width: `${(n / items.length) * 100}%`, animationDelay: `${150 + Math.min(i, 10) * 70}ms` }} /></div>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="matris-baslik">
        <div className="sec-head"><span className="sec-no">02</span><h2 id="matris-baslik">Değerlendirme matrisi</h2></div>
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
                        return <td key={j.id} className="text-center">{s === "SUBMITTED" ? <span className="pop-in mx-auto grid h-7 w-7 place-items-center rounded-full bg-success/[0.12]"><Check className="h-4 w-4 text-success" aria-label="Gönderildi" /></span> : s === "DRAFT" ? <Badge tone="yellow">Taslak</Badge> : <Minus className="mx-auto h-4 w-4 text-muted" aria-label="Eksik" />}</td>;
                      })}
                      <td className="text-center"><Badge tone={n === juries.length ? "green" : "gray"}>{n}/{juries.length}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      </section>
    </div>
  );
}

async function Results({ eventId }: { eventId: string }) {
  const [{ event, rows, criteria }, awards] = await Promise.all([
    loadResults(eventId),
    db.award.findMany({ where: { eventId }, orderBy: [{ rank: "asc" }, { name: "asc" }], include: { game: { select: { title: true } } } }),
  ]);
  const allGames = await db.game.findMany({ where: { eventId }, select: { id: true, title: true }, orderBy: { title: "asc" } });
  const podium = rows.filter((r) => r.score !== null).slice(0, 3);
  // Kürsü dizilimi: 2 – 1 – 3 (geniş ekranda), dar ekranda sırayla
  const POD = [
    { order: "sm:order-2", h: "sm:pt-10", tone: "bg-[rgb(var(--coral))] text-[rgb(var(--mark-ink))] border-[rgb(var(--mark-ink))] dark:border-transparent" },
    { order: "sm:order-1", h: "sm:mt-8", tone: "bg-surface border-fg/15" },
    { order: "sm:order-3", h: "sm:mt-14", tone: "bg-surface border-fg/15" },
  ];
  return (
    <div className="space-y-10">
      <div className="grid items-stretch gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="ink-panel flex flex-col justify-between gap-6 p-6 sm:p-8" aria-labelledby="yayin-baslik">
          <div>
            <p className="ink-chip"><Megaphone className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> {event.resultsPublished ? "Yayında" : "Gizli"}</p>
            <h2 id="yayin-baslik" className="mt-4 font-display text-[26px] font-semibold tracking-[-0.03em] sm:text-[32px]">Sonuçların yayını</h2>
            <p className="ink-muted mt-2 max-w-lg text-sm leading-relaxed">{event.resultsPublished ? `Yayınlandı — ${fmtDateTime(event.resultsAt)} itibarıyla herkese görünür.` : `Gizli. Planlanan zaman: ${fmtDateTime(event.resultsAt)}`}</p>
          </div>
          <ActionForm action={setResultsPublished} className="[&_.alert]:!bg-surface" confirm={event.resultsPublished ? "Sonuçlar gizlensin mi?" : "Sonuçlar yayınlansın mı? Yayınlandıktan sonra jüri değerlendirmeleri kilitlenir."}>
            <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="publish" value={event.resultsPublished ? "0" : "1"} />
            <SubmitButton className={event.resultsPublished ? "btn-secondary" : CORAL_BTN}>{event.resultsPublished ? "Gizle" : "Yayınla"}</SubmitButton>
          </ActionForm>
        </section>
        <section className="tile flex flex-col justify-between gap-6 !p-6" aria-labelledby="oylama-baslik">
          <div>
            <p className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">{event.votingOpen ? <span className="live-dot" aria-hidden /> : <Vote className="h-3.5 w-3.5" aria-hidden />}{event.votingOpen ? "Açık" : "Kapalı"}</p>
            <h2 id="oylama-baslik" className="mt-3 font-display text-[22px] font-semibold tracking-tight">Halk oylaması</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{event.votingOpen ? "Açık — ziyaretçiler favori oyuna oy verebilir." : "Kapalı."}</p>
          </div>
          <ActionForm action={setVoting} confirm={event.votingOpen ? "Halk oylaması kapatılsın mı?" : "Halk oylaması açılsın mı?"}>
            <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="open" value={event.votingOpen ? "0" : "1"} />
            <SubmitButton className={event.votingOpen ? "btn-danger" : "btn-primary"}>{event.votingOpen ? "Kapat" : "Aç"}</SubmitButton>
          </ActionForm>
        </section>
      </div>

      <section aria-labelledby="siralama-baslik">
        <div className="sec-head"><span className="sec-no">01</span><h2 id="siralama-baslik">Nihai sıralama</h2></div>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <p className="flex max-w-2xl items-start gap-2 text-[13px] leading-relaxed text-muted"><Trophy className="mt-0.5 h-4 w-4 shrink-0 text-[rgb(var(--coral-text))]" aria-hidden />{criteria.length ? "Eşitlikte: 1) daha fazla halk oyu 2) daha erken kesin sürüm 3) alfabetik." : "Önce jüri kriteri tanımlayın."}</p>
          {rows.some((r) => r.score !== null) && (
            <ActionForm action={autoAssignTop3} confirm="İlk 3 oyun 1./2./3. sıra ödüllerine atanacak (mevcut atamaların üzerine yazılır). Devam edilsin mi?">
              <input type="hidden" name="eventId" value={eventId} />
              <SubmitButton className="btn-secondary btn-sm"><Wand2 className="h-3.5 w-3.5" /> İlk 3&apos;ü otomatik ata</SubmitButton>
            </ActionForm>
          )}
        </div>
        {rows.length === 0 ? <EmptyState title="Sıralanacak oyun yok" /> : (
          <>
            {podium.length > 0 && (
              <ol className="stagger mb-6 grid items-end gap-3 sm:grid-cols-3" aria-label="İlk üç">
                {podium.map((r, i) => (
                  <li key={r.gameId} className={`${POD[i]!.order} ${POD[i]!.h}`} style={{ ["--i" as string]: i === 0 ? 2 : i === 1 ? 1 : 0 }}>
                    <div className={`lift rounded-[22px] border-[2.5px] p-5 ${POD[i]!.tone} ${i === 0 ? "sm:pb-9" : ""}`}>
                      <div className="flex items-start justify-between gap-3">
                        <span className="big-num text-[52px]">{r.rank}</span>
                        {i === 0 ? <Trophy className="h-6 w-6" aria-hidden /> : <span className="font-mono text-[10.5px] uppercase tracking-wider opacity-60">{r.votes} halk oyu</span>}
                      </div>
                      <p className="mt-3 break-words font-display text-[19px] font-semibold leading-tight tracking-tight">{r.game.title}</p>
                      <p className="mt-0.5 truncate text-sm opacity-70">{r.teamName}</p>
                      <p className="mt-4 font-display text-[26px] font-semibold tabular-nums leading-none">{r.score!.toFixed(2)}<span className="ml-1.5 font-mono text-[10.5px] font-normal uppercase tracking-wider opacity-60">puan</span></p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <Card>
              <TableWrap>
                <table className="table">
                  <thead><tr><th>#</th><th>Oyun</th><th>Takım</th><th className="text-right">Puan</th><th className="text-right">İnceleme</th><th className="text-right">Halk oyu</th></tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.gameId}>
                        <td className="font-display font-semibold">{r.rank}</td><td className="font-medium">{r.game.title}</td><td className="text-muted">{r.teamName}</td>
                        <td className="text-right font-semibold tabular-nums">{r.score === null ? "—" : r.score.toFixed(2)}</td>
                        <td className="text-right tabular-nums">{r.reviewCount}</td><td className="text-right tabular-nums">{r.votes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            </Card>
          </>
        )}
      </section>

      <section aria-labelledby="odul-baslik">
        <div className="sec-head"><span className="sec-no">02</span><h2 id="odul-baslik">Ödül kategorileri</h2></div>
        <p className="mb-5 text-[13px] text-muted">Ad ve sıra tanımlayın, ardından oyuna atayın.</p>
        {awards.length === 0 && <p className="mb-4 text-sm text-muted">Henüz ödül kategorisi yok.</p>}
        <ul className="stagger grid gap-3">
          {awards.map((a, i) => (
            <li key={a.id} className="tile tile-hover grid gap-4 lg:grid-cols-[auto_1fr_1fr_auto]" style={{ ["--i" as string]: Math.min(i, 10) }}>
              <span className={`grid h-11 w-11 shrink-0 place-items-center self-end rounded-full font-display text-[17px] font-semibold ${a.gameId ? "bg-[rgb(var(--coral))] text-[rgb(var(--mark-ink))]" : "bg-surface-2 text-muted"}`} aria-hidden>{a.rank}</span>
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
            </li>
          ))}
        </ul>
        <div className="mt-4 rounded-[18px] border border-dashed border-fg/20 bg-surface/60 p-5">
          <ActionForm action={saveAward} resetOnSuccess className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="eventId" value={eventId} />
            <Field label="Yeni ödül adı" className="min-w-[200px] flex-1"><input name="name" className="input" required maxLength={80} placeholder="Örn. En İyi Sanat" /></Field>
            <Field label="Sıra" className="w-20"><input name="rank" type="number" min={1} max={99} defaultValue={awards.length + 1} className="input" required /></Field>
            <SubmitButton pendingText="Ekleniyor…">Ödül ekle</SubmitButton>
          </ActionForm>
        </div>
      </section>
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
  const live = games.filter((g) => g.published).length;
  return (
    <div className="space-y-8">
      <section className="ink-panel p-6 sm:p-8" aria-label="Teslim durumu">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0">
            <p className="ink-muted font-mono text-[10.5px] uppercase tracking-[0.14em]">Teslim son tarihi:</p>
            <p className="mt-2 font-display text-[26px] font-semibold tracking-[-0.03em] sm:text-[34px]"><strong className="font-semibold">{fmtDateTime(deadline)}</strong></p>
            <p className="mt-3">{past ? <span className="ink-chip">Geçti</span> : <span className="ink-chip"><span className="live-dot" aria-hidden />Devam ediyor</span>}</p>
          </div>
          <dl className="stagger flex flex-wrap gap-x-6 gap-y-4">
            {[{ l: "Oyun", v: games.length }, { l: "Kesin sürümlü", v: finals.size }, { l: "Yayında", v: live }].map((x, i) => (
              <div key={x.l} className="ink-stat" style={{ ["--i" as string]: i }}>
                <dd className="big-num text-[38px]"><CountUp value={x.v} duration={900} /></dd>
                <dt className="ink-muted mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em]">{x.l}</dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {games.length === 0 ? <EmptyState title="Henüz oyun kaydı yok" description="Takımlar oyun bilgilerini kaydettiğinde burada listelenir." /> : (
        <section aria-labelledby="oyun-liste">
          <div className="sec-head"><span className="sec-no">01</span><h2 id="oyun-liste">Oyunlar</h2></div>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {games.map((g) => {
              const fv = finals.get(g.id);
              return (
                <li key={g.id} className="tile tile-hover flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="break-words font-display text-[17px] font-semibold leading-tight tracking-tight">{g.title}{g.submissions.some((s) => s.html5Dir) && <Badge tone="brand" className="ml-2 align-middle">HTML5</Badge>}</h3>
                      <p className="mt-0.5 truncate text-sm text-muted">{g.team.name}</p>
                    </div>
                    {g.published ? <Badge dot tone="green">Yayında</Badge> : <Badge>Yayınlanmadı</Badge>}
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border/70 pt-3 text-sm">
                    <div><dt className="font-mono text-[10px] uppercase tracking-wider text-muted">Sürüm</dt><dd className="mt-0.5">{g.submissions.length ? `v${Math.max(...g.submissions.map((s) => s.version))}` : <Badge tone="red">Teslim yok</Badge>}</dd></div>
                    <div><dt className="font-mono text-[10px] uppercase tracking-wider text-muted">Kesin</dt><dd className="mt-0.5">{fv ? `v${fv}${g.finalVersion == null ? " (otomatik)" : ""}` : "—"}</dd></div>
                  </dl>
                  <div className="mt-4 flex flex-1 flex-wrap items-end gap-2">
                    <Link href={`/oyun/${g.slug}?onizleme=1`} className="btn-ghost btn-sm"><Eye className="h-3.5 w-3.5" aria-hidden /> Önizle</Link>
                    <ActionForm action={setGamePublished} className="inline" showSuccess={false} confirm={g.published ? `"${g.title}" yayından kaldırılsın mı?` : `"${g.title}" herkese açık olarak yayınlansın mı?`}>
                      <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="gameId" value={g.id} /><input type="hidden" name="publish" value={g.published ? "0" : "1"} />
                      <SubmitButton className={g.published ? "btn-danger btn-sm" : "btn-primary btn-sm"}>{g.published ? "Yayından kaldır" : "Yayınla"}</SubmitButton>
                    </ActionForm>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {teamsWithout.length > 0 && (
        <section aria-labelledby="oyunsuz-baslik">
          <div className="sec-head"><span className="sec-no">02</span><h2 id="oyunsuz-baslik">Oyun kaydı olmayan takımlar</h2></div>
          <div className="stagger flex flex-wrap gap-2">{teamsWithout.map((t, i) => <span key={t.name} style={{ ["--i" as string]: Math.min(i, 10) }}><Badge tone="red">{t.name}</Badge></span>)}</div>
        </section>
      )}
    </div>
  );
}
