import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Gavel, PencilLine } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Badge, Card, CardBody, EmptyState, PageHeader, ProgressBar, Stat } from "@/components/ui";
import { PixelCover } from "@/components/games/GameCard";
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

  return (
    <>
      <PageHeader eyebrow="Game Jam" title="Jüri değerlendirme" description="Her oyunun kesinleştirilmiş sürümünü oynayın ve kriterlere göre puanlayın. Gönderilen değerlendirmeler değiştirilemez." />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Değerlendirilecek" value={items.length} icon={<Gavel className="h-4 w-4" />} hint={`${criteria} kriter · toplam ağırlık ${wsum}`} />
        <Stat label="Gönderilen" value={done} tone="success" icon={<CheckCircle2 className="h-4 w-4" />} hint={<ProgressBar value={items.length ? (done / items.length) * 100 : 0} tone="success" />} />
        <Stat label="Taslak / bekleyen" value={`${drafts} / ${items.length - done - drafts}`} tone="accent" icon={<PencilLine className="h-4 w-4" />} hint={<span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> Sonuçlar: {fmtDateTime(ctx.event.resultsAt)}</span>} />
      </div>
      {criteria === 0 && <p className="mb-4 alert alert-warning text-sm text-warning">Organizatör henüz jüri kriterlerini tanımlamadı; puanlama kriterler eklenince açılır.</p>}
      {items.length === 0 ? (
        <EmptyState icon={<Gavel className="h-5 w-5" />} title="Değerlendirilecek oyun yok" description="Takımlar kesin sürümlerini belirledikten (veya teslim süresi bittikten) sonra oyunlar burada listelenir." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((i) => {
            const st = status.get(i.game.id);
            const sc = myScore(i.game.id);
            const cover = safeAssetUrl(i.game.coverUrl);
            return (
              <Link key={i.game.id} href={`/panel/e/${eventId}/juri/${i.game.id}`} className="lift card group flex flex-col overflow-hidden transition hover:border-fg/25 hover:shadow-pop">
                <div className="relative aspect-[16/8] overflow-hidden border-b border-border bg-surface-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : <PixelCover seed={i.game.slug} title="" />}
                  <span className="absolute left-3 top-3"><Badge dot tone={st === "SUBMITTED" ? "green" : st === "DRAFT" ? "yellow" : "gray"} className="bg-surface">{st === "SUBMITTED" ? "Gönderildi" : st === "DRAFT" ? "Taslak" : "Bekliyor"}</Badge></span>
                </div>
                <div className="flex flex-1 items-end justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold">{i.game.title}</h3>
                    <p className="mt-0.5 truncate text-sm text-muted">{i.teamName} · v{i.finalVersion}</p>
                    <p className="mt-2 font-mono text-[10.5px] uppercase tracking-wider text-muted">{i.game.genre} · {i.game.engine}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    {sc != null ? <><div className="font-display text-2xl font-semibold tabular-nums leading-none">{sc}</div><div className="mt-1 font-mono text-[10px] uppercase tracking-wider text-muted">puanım</div></>
                      : <span className="inline-flex items-center gap-1 text-sm font-medium text-brand">Puanla <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></span>}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
