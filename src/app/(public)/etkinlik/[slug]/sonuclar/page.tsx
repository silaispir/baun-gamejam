import Link from "next/link";
import { notFound } from "next/navigation";
import { Heart, Medal, Trophy } from "lucide-react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { hasEventRole } from "@/lib/authz";
import { fmtDateTime } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, EmptyState } from "@/components/ui";
import { Countdown } from "@/components/ui/client";
import { loadResults } from "@/server/results";
import { resultsVisible } from "@/server/game-utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sonuçlar" };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await db.event.findUnique({ where: { slug } });
  if (!event) notFound();
  if (event.status === "DRAFT") {
    const u = await getCurrentUser();
    if (!u || !hasEventRole(u, event.id, ["ORGANIZER"])) notFound();
  }

  const header = (
    <div className="mb-8">
      <Link href={`/etkinlik/${event.slug}`} className="link text-sm">← {event.name}</Link>
      <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Sonuçlar</h1>
    </div>
  );

  if (!resultsVisible(event)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        {header}
        <div className="card overflow-hidden p-8 text-center">
          <Trophy className="mx-auto mb-3 h-10 w-10 text-brand" aria-hidden />
          <h2 className="text-xl font-semibold">Sonuçlar {fmtDateTime(event.resultsAt)} tarihinde açıklanacak</h2>
          <p className="mt-1 text-sm text-muted">{event.resultsPublished ? "Sonuçlar hazır; planlanan zamanda otomatik görünür olacak." : "Jüri değerlendirmesi sürüyor."}</p>
          {event.resultsAt.getTime() > Date.now() && (
            <div className="mt-6 flex justify-center rounded-2xl bg-gradient-to-br from-brand to-accent p-5 text-white"><Countdown to={event.resultsAt.toISOString()} /></div>
          )}
        </div>
      </div>
    );
  }

  const { rows } = await loadResults(event.id, { publishedOnly: true });
  const awards = await db.award.findMany({ where: { eventId: event.id, gameId: { not: null } }, orderBy: [{ rank: "asc" }, { name: "asc" }], include: { game: { select: { slug: true, title: true, coverUrl: true, team: { select: { name: true } }, published: true } } } });
  const scored = rows.filter((r) => r.score !== null);
  const byVotes = [...rows].filter((r) => r.votes > 0).sort((a, b) => b.votes - a.votes || a.rank - b.rank);
  const fav = byVotes[0];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      {header}
      {awards.length === 0 && scored.length === 0 && byVotes.length === 0 ? (
        <EmptyState icon={<Trophy className="h-5 w-5" />} title="Sonuç verisi bulunmuyor" description="Bu etkinlik için henüz açıklanacak sonuç girilmedi." />
      ) : (
        <div className="space-y-8">
          {awards.length > 0 && (
            <section aria-labelledby="oduller">
              <h2 id="oduller" className="mb-4 text-xl font-semibold">Ödüller</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {awards.filter((a) => a.game?.published).map((a) => (
                  <Link key={a.id} href={`/oyun/${a.game!.slug}`} className="card overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
                    <div className="flex items-center gap-2 bg-gradient-to-r from-brand to-accent px-4 py-2 text-sm font-semibold text-white"><Medal className="h-4 w-4" /> {a.name}</div>
                    <div className="p-4">
                      <h3 className="font-semibold">{a.game!.title}</h3>
                      <p className="text-sm text-muted">{a.game!.team.name}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {fav && (
            <section aria-labelledby="favori">
              <Card>
                <CardHeader title={<span id="favori">Halkın favorisi</span>} icon={<Heart className="h-4 w-4" />} />
                <CardBody className="flex flex-wrap items-center justify-between gap-3">
                  <div><Link href={`/oyun/${fav.game.slug}`} className="text-lg font-semibold hover:text-brand">{fav.game.title}</Link><p className="text-sm text-muted">{fav.teamName}</p></div>
                  <Badge tone="orange">{fav.votes} oy</Badge>
                </CardBody>
              </Card>
            </section>
          )}

          {scored.length > 0 && (
            <section aria-labelledby="siralama">
              <h2 id="siralama" className="mb-4 text-xl font-semibold">Genel sıralama</h2>
              <Card>
                <ol className="divide-y divide-border">
                  {scored.map((r) => (
                    <li key={r.gameId} className="flex items-center gap-4 px-5 py-3.5">
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${r.rank <= 3 ? "bg-accent text-white" : "bg-surface-2 text-muted"}`}>{r.rank}</span>
                      <div className="min-w-0 flex-1">
                        <Link href={`/oyun/${r.game.slug}`} className="block truncate font-medium hover:text-brand">{r.game.title}</Link>
                        <p className="truncate text-xs text-muted">{r.teamName}</p>
                      </div>
                      <div className="text-right"><div className="font-semibold tabular-nums">{r.score!.toFixed(2)}</div><div className="text-xs text-muted">{r.votes} halk oyu</div></div>
                    </li>
                  ))}
                </ol>
              </Card>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
