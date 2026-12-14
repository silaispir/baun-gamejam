import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Gavel, PencilLine, Sparkles } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { CountUp } from "@/components/home/motion";
import { CoverArt } from "@/components/games/GameCard";
import { safeAssetUrl } from "@/components/events/theme";
import { fmtDateTime } from "@/lib/format";
import { eligibleGames } from "@/server/results";

export const metadata = { title: "Jüri değerlendirme" };

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const ctx = await eventPage(eventId, ["JURY"]);
  const { items } = await eligibleGames(eventId);
  // Jüri yalnızca kendi incelemelerini okur
  const mine = await db.juryReview.findMany({ where: { juryId: ctx.user.id, game: { eventId } } });
  const status = new Map(mine.map((r) => [r.gameId, r.status]));
  const done = items.filter((i) => status.get(i.game.id) === "SUBMITTED").length;
  const crit = await db.criterion.findMany({ where: { eventId, scope: "JURY" } });
  const criteria = crit.length;
  // Kendi puanlarımdan ağırlıklı (0-100) puan — yalnızca oturumdaki jürinin puanları okunur
  const myScores = await db.juryScore.findMany({ where: { juryId: ctx.user.id, game: { eventId } } });
  const wsum = crit.reduce((n, c) => n + c.weight, 0);
  const myScore = (gameId: string) => {
    const sc = myScores.filter((x) => x.gameId === gameId);
    if (!sc.length || !wsum) return null;
    let acc = 0;
    for (const c of crit) { const v = sc.find((x) => x.criterionId === c.id); if (v && c.maxScore > c.minScore) acc += c.weight * ((v.score - c.minScore) / (c.maxScore - c.minScore)); }
    return Math.round((acc / wsum) * 1000) / 10;
  };
  const drafts = items.filter((i) => status.get(i.game.id) === "DRAFT").length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;
  // Sıradaki oyun: önce taslaklar, sonra hiç başlanmamışlar
  const nextUp = items.find((i) => status.get(i.game.id) === "DRAFT") ?? items.find((i) => !status.get(i.game.id));
  const R = 52, C = 2 * Math.PI * R;

  return (
    <>
      <PageHeader eyebrow="Game Jam" title="Jüri değerlendirme" description="Her oyunun kesinleştirilmiş sürümünü oynayın ve kriterlere göre puanlayın. Gönderilen değerlendirmeler değiştirilemez." />

      <div className={`mb-8 grid items-stretch gap-4 ${nextUp ? "lg:grid-cols-[1.7fr_1fr]" : ""}`}>
        <section className="ink-panel p-6 sm:p-8" aria-label="Değerlendirme ilerlemesi">
          <div className="grid items-center gap-8 sm:grid-cols-[auto_1fr]">
            <div className="relative mx-auto h-40 w-40 shrink-0 sm:mx-0" role="progressbar" aria-label="Gönderilen değerlendirme oranı" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <svg viewBox="0 0 120 120" className="donut-in h-full w-full -rotate-90" aria-hidden>
                <circle cx="60" cy="60" r={R} fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth="10" />
                <circle cx="60" cy="60" r={R} fill="none" stroke="rgb(var(--coral))" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(pct / 100) * C} ${C}`} />
              </svg>
              <div className="absolute inset-0 grid place-content-center text-center">
                <span className="big-num text-[38px]">%{pct}</span>
                <span className="ink-muted mt-1 font-mono text-[10px] uppercase tracking-[0.14em]">tamamlandı</span>
              </div>
            </div>
            <div className="min-w-0">
              <p className="ink-chip"><Gavel className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> {criteria} kriter · toplam ağırlık {wsum}</p>
              <p className="big-num mt-4 text-[48px] sm:text-[60px]"><CountUp value={done} duration={900} /><span className="text-white/40"> / {items.length}</span></p>
              <p className="ink-muted mt-1 text-sm">oyun için değerlendirme gönderildi</p>
              <p className="ink-muted mt-4 inline-flex items-center gap-1.5 font-mono text-[11px]"><Clock className="h-3.5 w-3.5" aria-hidden /> Sonuçlar: {fmtDateTime(ctx.event.resultsAt)}</p>
            </div>
          </div>
          <dl className="stagger mt-8 grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
            <div className="ink-stat" style={{ ["--i" as string]: 0 }}>
              <dd className="big-num text-[30px]"><CountUp value={items.length} duration={900} /></dd>
              <dt className="ink-muted mt-1.5 flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.1em]"><Gavel className="hidden h-3 w-3 sm:block" aria-hidden /> Değerlendirilecek</dt>
            </div>
            <div className="ink-stat" style={{ ["--i" as string]: 1 }}>
              <dd className="big-num text-[30px]"><CountUp value={done} duration={900} /></dd>
              <dt className="ink-muted mt-1.5 flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.1em]"><CheckCircle2 className="hidden h-3 w-3 sm:block" aria-hidden /> Gönderilen</dt>
            </div>
            <div className="ink-stat" style={{ ["--i" as string]: 2 }}>
              <dd className="big-num text-[30px]">{`${drafts} / ${items.length - done - drafts}`}</dd>
              <dt className="ink-muted mt-1.5 flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.1em]"><PencilLine className="hidden h-3 w-3 sm:block" aria-hidden /> Taslak / bekleyen</dt>
            </div>
          </dl>
        </section>

        {nextUp && (
          <section className="next-card flex flex-col justify-between gap-5 p-6" aria-labelledby="siradaki-baslik">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em]"><Sparkles className="h-3.5 w-3.5" aria-hidden /> Sıradaki oyun</p>
              <h2 id="siradaki-baslik" className="mt-3 break-words font-display text-[26px] font-semibold leading-[1.08] tracking-tight">{nextUp.game.title}</h2>
              <p className="mt-2 text-[14px] font-medium leading-relaxed opacity-80">{nextUp.teamName} · v{nextUp.finalVersion} — {status.get(nextUp.game.id) === "DRAFT" ? "taslağınız kayıtlı, tamamlayıp gönderin." : "henüz puanlamadınız."}</p>
            </div>
            <Link href={`/panel/e/${eventId}/juri/${nextUp.game.id}`} className="btn group w-fit rounded-full bg-[rgb(var(--mark-ink))] px-5 py-2.5 text-[#fffdf9] hover:bg-[rgb(var(--mark-ink)/0.88)]">{status.get(nextUp.game.id) === "DRAFT" ? "Taslağa dön" : "Değerlendirmeye başla"} <ArrowRight className="nudge h-4 w-4" aria-hidden /></Link>
          </section>
        )}
      </div>

      {criteria === 0 && <p className="mb-6 alert alert-warning text-sm text-warning">Organizatör henüz jüri kriterlerini tanımlamadı; puanlama kriterler eklenince açılır.</p>}

      <div className="sec-head"><span className="sec-no">01</span><h2>Oyunlar</h2></div>
      {items.length === 0 ? (
        <EmptyState icon={<Gavel className="h-5 w-5" />} title="Değerlendirilecek oyun yok" description="Takımlar kesin sürümlerini belirledikten (veya teslim süresi bittikten) sonra oyunlar burada listelenir." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((i) => {
            const st = status.get(i.game.id);
            const sc = myScore(i.game.id);
            const cover = safeAssetUrl(i.game.coverUrl);
            return (
              <Link key={i.game.id} href={`/panel/e/${eventId}/juri/${i.game.id}`} className="tile group flex flex-col overflow-hidden !p-0">
                <div className="relative aspect-[16/8] overflow-hidden border-b border-border bg-surface-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <div className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.05]">{cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : <CoverArt seed={i.game.slug} title="" />}</div>
                  <span className="absolute left-3 top-3"><Badge dot tone={st === "SUBMITTED" ? "green" : st === "DRAFT" ? "yellow" : "gray"} className="bg-surface">{st === "SUBMITTED" ? "Gönderildi" : st === "DRAFT" ? "Taslak" : "Bekliyor"}</Badge></span>
                </div>
                <div className="flex flex-1 items-end justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-[17px] font-semibold tracking-tight">{i.game.title}</h3>
                    <p className="mt-0.5 truncate text-sm text-muted">{i.teamName} · v{i.finalVersion}</p>
                    <p className="mt-2 font-mono text-[10.5px] uppercase tracking-wider text-muted">{i.game.genre} · {i.game.engine}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    {sc != null ? <><div className="big-num text-[30px]">{sc}</div><div className="mt-1 font-mono text-[10px] uppercase tracking-wider text-muted">puanım</div></>
                      : <span className="inline-flex items-center gap-1.5 rounded-full border border-fg/15 px-3 py-1.5 text-sm font-medium transition-colors duration-300 group-hover:border-transparent group-hover:bg-[rgb(var(--coral))] group-hover:text-[rgb(var(--mark-ink))]">Puanla <ArrowRight className="nudge h-3.5 w-3.5" /></span>}
                  </div>
                </div>
                <div className="h-1 bg-surface-2" aria-hidden>{sc != null && <div className={`bar-fill h-full ${st === "SUBMITTED" ? "bg-[rgb(var(--coral))]" : "bg-fg/30"}`} style={{ width: `${Math.max(0, Math.min(100, sc))}%` }} />}</div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
