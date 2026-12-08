import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Github } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Badge, Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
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

  return (
    <>
      <Link href={`/panel/e/${eventId}/juri`} className="link text-sm">← Oyun listesi</Link>
      <PageHeader title={game.title} eyebrow={`${game.team.name} • kesin sürüm v${fv}`}
        actions={<Badge tone={review?.status === "SUBMITTED" ? "green" : review ? "yellow" : "gray"}>{review?.status === "SUBMITTED" ? "Gönderildi" : review ? "Taslak" : "Henüz başlanmadı"}</Badge>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
        <div className="space-y-6">
          {sub.html5Dir ? <GamePlayer src={gamePlayUrl(sub.id)} title={game.title} /> : (
            <Card><CardBody><p className="text-sm text-muted">Bu sürüm tarayıcıda oynanabilir bir HTML5 paketi içermiyor. Oyunu indirerek değerlendirin.</p></CardBody></Card>
          )}
          <div className="flex flex-wrap gap-2">
            {sub.fileId && <a href={fileUrl(sub.fileId)} download className="btn-secondary"><Download className="h-4 w-4" /> ZIP indir (v{fv})</a>}
            {game.downloadUrl && <a href={game.downloadUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn-secondary"><Download className="h-4 w-4" /> Harici indirme</a>}
            {game.repoUrl && <a href={game.repoUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn-secondary"><Github className="h-4 w-4" /> Kaynak kod</a>}
          </div>
          <Card>
            <CardHeader title="Oyun özeti" description={`${game.genre} • ${game.engine}${game.technologies ? ` • ${game.technologies}` : ""}`} />
            <CardBody className="space-y-4 text-sm">
              <p className="whitespace-pre-line leading-relaxed">{game.description}</p>
              {game.instructions && <div><h4 className="mb-1 font-semibold">Nasıl oynanır?</h4><p className="whitespace-pre-line text-muted">{game.instructions}</p></div>}
              {sub.note && <div><h4 className="mb-1 font-semibold">Sürüm notu</h4><p className="text-muted">{sub.note}</p></div>}
              {yt ? (
                <div className="aspect-video overflow-hidden rounded-xl"><iframe src={`https://www.youtube-nocookie.com/embed/${yt}`} title="Tanıtım videosu" className="h-full w-full border-0" loading="lazy" sandbox="allow-scripts allow-same-origin allow-presentation" allowFullScreen /></div>
              ) : game.videoUrl ? <a href={game.videoUrl} target="_blank" rel="noopener noreferrer nofollow" className="link break-all">{game.videoUrl}</a> : null}
              {shots.length > 0 && (
                <ul className="grid grid-cols-3 gap-2">
                  {shots.map((s, i) => (
                    <li key={s}><a href={s} target="_blank" rel="noopener noreferrer">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={s} alt={`Ekran görüntüsü ${i + 1}`} loading="lazy" className="aspect-video w-full rounded-lg object-cover" /></a></li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
        <aside>
          <Card className="lg:sticky lg:top-20">
            <CardHeader title="Değerlendirme" description="Puanlar yalnızca size görünür." />
            <CardBody>
              {criteria.length === 0 ? (
                <p className="text-sm text-muted">Organizatör henüz jüri kriteri tanımlamadı.</p>
              ) : (
                <ReviewForm eventId={eventId} gameId={gameId} feedback={review?.feedback ?? ""} locked={review?.status === "SUBMITTED" || ctx.event.resultsPublished}
                  criteria={criteria.map((c) => ({ id: c.id, name: c.name, weight: c.weight, minScore: c.minScore, maxScore: c.maxScore, value: sc.get(c.id) ?? null }))} />
              )}
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}
