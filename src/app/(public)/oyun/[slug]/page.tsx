import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Github, Trophy, Video, Users, Vote, Eye } from "lucide-react";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { hasEventRole } from "@/lib/authz";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui";
import { ActionButton } from "@/components/ui/client";
import { GamePlayer } from "@/components/games/GamePlayer";
import { gamePlayUrl } from "@/lib/game-sandbox";
import { fileUrl } from "@/lib/files";
import { fmtDate } from "@/lib/format";
import { castVote } from "@/server/votes";
import { effectiveFinalVersion, parseShots, resultsVisible, youtubeId } from "@/server/game-utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const g = await db.game.findUnique({ where: { slug }, select: { title: true, description: true, published: true } });
  if (!g?.published) return { title: "Oyun" };
  return { title: g.title, description: g.description.slice(0, 160) };
}

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ onizleme?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const user = await getCurrentUser();
  const game = await db.game.findUnique({
    where: { slug },
    include: {
      event: true, team: { select: { id: true, name: true } }, submissions: { orderBy: { version: "desc" } },
      awards: { orderBy: { rank: "asc" } },
    },
  });
  if (!game) notFound();

  let preview = false;
  if (!game.published || game.event.status === "DRAFT") {
    if (sp.onizleme !== "1" || !user) notFound();
    const member = await db.teamMember.findFirst({ where: { teamId: game.teamId, userId: user.id, leftAt: null }, select: { id: true } });
    if (!member && !hasEventRole(user, game.eventId, ["ORGANIZER"])) notFound();
    preview = true;
  }

  const members = await db.teamMember.findMany({ where: { teamId: game.teamId, leftAt: null }, include: { user: { select: { name: true } } }, orderBy: { joinedAt: "asc" } });
  const finalV = effectiveFinalVersion(game, game.submissions, game.event);
  const finalSub = game.submissions.find((s) => s.version === finalV) ?? null;
  const playable = finalSub?.html5Dir ? finalSub : null;
  const shots = parseShots(game.screenshots);
  const yt = youtubeId(game.videoUrl);
  const techs = game.technologies.split(",").map((t) => t.trim()).filter(Boolean);
  const showResults = resultsVisible(game.event);
  const awards = showResults ? game.awards : [];
  const voteCount = showResults ? await db.vote.count({ where: { gameId: game.id } }) : null;

  // Oy durumu
  let voteUi: React.ReactNode = null;
  if (game.published && game.event.status !== "ARCHIVED") {
    if (!game.event.votingOpen) {
      voteUi = <p className="text-sm text-muted">Halkın favorisi oylaması şu anda kapalı.</p>;
    } else if (!user) {
      voteUi = (<><p className="mb-3 text-sm text-muted">Oy vermek için giriş yapmalısınız.</p><Link href="/giris" className="btn-primary">Giriş yap</Link></>);
    } else {
      const [own, existing] = await Promise.all([
        db.teamMember.findFirst({ where: { teamId: game.teamId, userId: user.id, leftAt: null }, select: { id: true } }),
        db.vote.findUnique({ where: { eventId_voterId: { eventId: game.eventId, voterId: user.id } } }),
      ]);
      if (own) voteUi = <p className="text-sm text-muted">Kendi takımınızın oyuna oy veremezsiniz.</p>;
      else if (existing?.gameId === game.id) voteUi = <Badge tone="green">Favori oyunuz bu oyun</Badge>;
      else voteUi = (
        <>
          <p className="mb-3 text-sm text-muted">{existing ? "Etkinlik başına tek oy hakkınız var; oyunuzu bu oyuna taşıyabilirsiniz." : "Etkinlik başına tek oy hakkınız var."}</p>
          <ActionButton action={castVote} fields={{ eventId: game.eventId, gameId: game.id }} className="btn-primary"
            confirm={existing ? "Mevcut oyunuz geri alınıp bu oyuna verilecek. Onaylıyor musunuz?" : `"${game.title}" oyununa favori oyunuzu vermek istiyor musunuz?`}>
            <Vote className="h-4 w-4" /> {existing ? "Oyumu buna taşı" : "Favorim bu oyun"}
          </ActionButton>
        </>
      );
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {preview && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning"><Eye className="h-4 w-4" /> Önizleme: Bu oyun henüz herkese açık yayınlanmadı.</div>
      )}
      <Link href="/oyunlar" className="link text-sm">← Tüm oyunlar</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">{game.title}</h1>
          <p className="mt-1 text-muted">{game.team.name} • <Link className="link" href={`/etkinlik/${game.event.slug}`}>{game.event.name}</Link></p>
          <div className="mt-3 flex flex-wrap gap-1.5"><Badge tone="brand">{game.genre}</Badge><Badge>{game.engine}</Badge>{techs.map((t) => <Badge key={t}>{t}</Badge>)}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {game.repoUrl && <a href={game.repoUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn-secondary"><Github className="h-4 w-4" /> Kaynak kod</a>}
          {game.downloadUrl && <a href={game.downloadUrl} target="_blank" rel="noopener noreferrer nofollow" className="btn-secondary"><Download className="h-4 w-4" /> İndir</a>}
          {finalSub?.fileId && <a href={fileUrl(finalSub.fileId)} className="btn-secondary" download><Download className="h-4 w-4" /> ZIP (v{finalSub.version})</a>}
        </div>
      </div>

      {awards.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2">
          {awards.map((a) => <span key={a.id} className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-sm font-semibold text-white"><Trophy className="h-3.5 w-3.5" /> {a.name}</span>)}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {playable ? (
            <GamePlayer src={gamePlayUrl(playable.id)} title={game.title} />
          ) : game.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={game.coverUrl} alt={`${game.title} kapak görseli`} className="aspect-video w-full rounded-2xl border border-border object-cover" />
          ) : null}

          <Card><CardHeader title="Hakkında" /><CardBody><p className="whitespace-pre-line text-sm leading-relaxed">{game.description}</p></CardBody></Card>
          {game.instructions && <Card><CardHeader title="Nasıl oynanır?" /><CardBody><p className="whitespace-pre-line text-sm leading-relaxed">{game.instructions}</p></CardBody></Card>}

          {shots.length > 0 && (
            <Card>
              <CardHeader title="Ekran görüntüleri" />
              <CardBody>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {shots.map((s, i) => (
                    <li key={s}>
                      <a href={s} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-border">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={s} alt={`${game.title} ekran görüntüsü ${i + 1}`} loading="lazy" className="aspect-video w-full object-cover transition hover:scale-105" />
                      </a>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}

          {game.videoUrl && (
            <Card>
              <CardHeader title="Tanıtım videosu" icon={<Video className="h-4 w-4" />} />
              <CardBody>
                {yt ? (
                  <div className="aspect-video overflow-hidden rounded-xl">
                    <iframe src={`https://www.youtube-nocookie.com/embed/${yt}`} title={`${game.title} tanıtım videosu`} className="h-full w-full border-0" loading="lazy" referrerPolicy="strict-origin-when-cross-origin"
                      sandbox="allow-scripts allow-same-origin allow-presentation" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
                  </div>
                ) : (
                  <a href={game.videoUrl} target="_blank" rel="noopener noreferrer nofollow" className="link break-all">{game.videoUrl}</a>
                )}
              </CardBody>
            </Card>
          )}
        </div>

        <aside className="space-y-6">
          <Card>
            <CardHeader title="Takım" icon={<Users className="h-4 w-4" />} description={game.team.name} />
            <CardBody>
              <ul className="space-y-2.5 text-sm">
                {members.map((m) => (
                  <li key={m.id} className="flex flex-col"><span className="font-medium">{m.user.name}</span>{m.task && <span className="text-xs text-muted">{m.task}</span>}</li>
                ))}
              </ul>
            </CardBody>
          </Card>
          {game.published && (
            <Card>
              <CardHeader title="Halkın favorisi" icon={<Vote className="h-4 w-4" />} />
              <CardBody>
                {voteUi}
                {voteCount !== null && <p className="mt-3 text-sm"><span className="font-semibold">{voteCount}</span> oy aldı.</p>}
              </CardBody>
            </Card>
          )}
          {game.publishedAt && <p className="text-xs text-muted">Yayın tarihi: {fmtDate(game.publishedAt)}</p>}
        </aside>
      </div>
    </div>
  );
}
