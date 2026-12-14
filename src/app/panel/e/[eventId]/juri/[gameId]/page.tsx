import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Gamepad2, Gavel, Github, StickyNote } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Badge, PageHeader } from "@/components/ui";
import { GamePlayer } from "@/components/games/GamePlayer";
import { ReviewForm } from "@/components/games/ReviewForm";
import { gamePlayUrl } from "@/lib/game-sandbox";
import { fileUrl } from "@/lib/files";
import { effectiveFinalVersion, parseShots, youtubeId } from "@/server/game-utils";

export default async function Page({ params }: { params: Promise<{ eventId: string; gameId: string }> }) {
  const { eventId, gameId } = await params;
  const ctx = await eventPage(eventId, ["JURY"]);
  const game = await db.game.findUnique({ where: { id: gameId }, include: { team: { select: { name: true } }, submissions: { orderBy: { version: "desc" } } } });
  if (!game || game.eventId !== eventId) notFound();
  const fv = effectiveFinalVersion(game, game.submissions, ctx.event);
  if (fv == null) notFound();
  const sub = game.submissions.find((s) => s.version === fv)!;

  const criteria = await db.criterion.findMany({ where: { eventId, scope: "JURY" }, orderBy: [{ order: "asc" }, { name: "asc" }] });
  // Yalnızca oturumdaki jürinin kendi kaydı
  const [review, scores] = await Promise.all([
    db.juryReview.findUnique({ where: { gameId_juryId: { gameId, juryId: ctx.user.id } } }),
    db.juryScore.findMany({ where: { gameId, juryId: ctx.user.id } }),
  ]);
  const sc = new Map(scores.map((s) => [s.criterionId, s.score]));
  const shots = parseShots(game.screenshots);
  const yt = youtubeId(game.videoUrl);

  const state = review?.status === "SUBMITTED" ? "Gönderildi" : review ? "Taslak" : "Henüz başlanmadı";
  const scored = criteria.filter((c) => sc.has(c.id)).length;

  return (
    <>
      <Link href={`/panel/e/${eventId}/juri`} className="group mb-5 inline-flex items-center gap-2 rounded-full border border-fg/12 bg-surface px-3.5 py-1.5 text-sm font-medium transition-colors hover:border-[rgb(var(--coral)/0.6)]">← Oyun listesi</Link>
      <PageHeader title={game.title} eyebrow={`${game.team.name} • kesin sürüm v${fv}`}
        actions={<Badge dot tone={review?.status === "SUBMITTED" ? "green" : review ? "yellow" : "gray"}>{state}</Badge>} />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-8">
          <section aria-label="Oyun">
            <div className="overflow-hidden rounded-[20px] border-[2.5px] border-[rgb(var(--mark-ink))] shadow-[0_24px_50px_-30px_rgb(18_18_28/0.6)] dark:border-white/10 [&>div]:rounded-none [&>div]:border-0">
              {sub.html5Dir ? <GamePlayer src={gamePlayUrl(sub.id)} title={game.title} /> : (
                <div className="bg-surface p-6"><p className="text-sm text-muted">Bu sürüm tarayıcıda oynanabilir bir HTML5 paketi içermiyor. Oyunu indirerek değerlendirin.</p></div>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {sub.fileId && <a href={fileUrl(sub.fileId)} download className="btn-secondary"><Download className="h-4 w-4" /> ZIP indir (v{fv})</a>}
              {game.downloadUrl && <a href={game.downloadUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn-secondary"><Download className="h-4 w-4" /> Harici indirme</a>}
              {game.repoUrl && <a href={game.repoUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn-secondary"><Github className="h-4 w-4" /> Kaynak kod</a>}
            </div>
          </section>

          <section aria-labelledby="ozet-baslik">
            <div className="sec-head"><span className="sec-no">01</span><h2 id="ozet-baslik">Oyun özeti</h2></div>
            <div className="mb-4 flex flex-wrap gap-1.5">
              <Badge tone="orange">{game.genre}</Badge><Badge>{game.engine}</Badge>{game.technologies && <Badge>{game.technologies}</Badge>}
            </div>
            <p className="whitespace-pre-line text-[15px] leading-relaxed">{game.description}</p>
          </section>

          {(game.instructions || sub.note) && (
            <div className="stagger grid gap-4 sm:grid-cols-2">
              {game.instructions && <div className="tile" style={{ ["--i" as string]: 0 }}><h3 className="mb-2 flex items-center gap-2 font-display text-[16px] font-semibold tracking-tight"><span className="kit-ico h-7 w-7"><Gamepad2 className="h-3.5 w-3.5" aria-hidden /></span>Nasıl oynanır?</h3><p className="whitespace-pre-line text-sm leading-relaxed text-muted">{game.instructions}</p></div>}
              {sub.note && <div className="tile" style={{ ["--i" as string]: 1 }}><h3 className="mb-2 flex items-center gap-2 font-display text-[16px] font-semibold tracking-tight"><span className="kit-ico h-7 w-7"><StickyNote className="h-3.5 w-3.5" aria-hidden /></span>Sürüm notu</h3><p className="text-sm leading-relaxed text-muted">{sub.note}</p></div>}
            </div>
          )}

          {(yt || game.videoUrl || shots.length > 0) && (
            <section aria-labelledby="gorsel-baslik">
              <div className="sec-head"><span className="sec-no">02</span><h2 id="gorsel-baslik">Görseller</h2></div>
              <div className="space-y-4 text-sm">
                {yt ? (
                  <div className="aspect-video overflow-hidden rounded-2xl border border-border"><iframe src={`https://www.youtube-nocookie.com/embed/${yt}`} title="Tanıtım videosu" className="h-full w-full border-0" loading="lazy" sandbox="allow-scripts allow-same-origin allow-presentation" allowFullScreen /></div>
                ) : game.videoUrl ? <a href={game.videoUrl} target="_blank" rel="noopener noreferrer nofollow" className="link break-all">{game.videoUrl}</a> : null}
                {shots.length > 0 && (
                  <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {shots.map((s, i) => (
                      <li key={s}><a href={s} target="_blank" rel="noopener noreferrer" className="lift block overflow-hidden rounded-xl border border-border">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={s} alt={`Ekran görüntüsü ${i + 1}`} loading="lazy" className="aspect-video w-full object-cover" /></a></li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}
        </div>

        <aside className="min-w-0 lg:sticky lg:top-20">
          <div className="overflow-hidden rounded-[22px] border border-fg/10 bg-surface shadow-[0_18px_40px_-32px_rgb(18_18_28/0.35)]">
            <div className="ink-panel !rounded-none p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-[20px] font-semibold tracking-tight">Değerlendirme</h2>
                  <p className="ink-muted mt-0.5 text-[13px]">Puanlar yalnızca size görünür.</p>
                </div>
                <span className="ink-chip shrink-0"><Gavel className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> {state}</span>
              </div>
              {criteria.length > 0 && (
                <>
                  <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden><div className="bar-fill h-full rounded-full bg-[rgb(var(--coral))]" style={{ width: `${(scored / criteria.length) * 100}%` }} /></div>
                  <p className="ink-muted mt-2 font-mono text-[10.5px] uppercase tracking-[0.12em]">{scored} / {criteria.length} kriter kayıtlı</p>
                </>
              )}
            </div>
            <div className="p-5">
              {criteria.length === 0 ? (
                <p className="text-sm text-muted">Organizatör henüz jüri kriteri tanımlamadı.</p>
              ) : (
                <ReviewForm eventId={eventId} gameId={gameId} feedback={review?.feedback ?? ""} locked={review?.status === "SUBMITTED" || ctx.event.resultsPublished}
                  criteria={criteria.map((c) => ({ id: c.id, name: c.name, weight: c.weight, minScore: c.minScore, maxScore: c.maxScore, value: sc.get(c.id) ?? null }))} />
              )}
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}
