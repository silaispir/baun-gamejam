import { db } from "@/lib/db";
import { effectiveFinalVersion } from "./game-utils";

export type ResultCriterion = { id: string; weight: number; minScore: number; maxScore: number };
export type ResultGame = { id: string; title: string; finalAt: Date | null };
export type ResultReview = { gameId: string; juryId: string; status: string; scores: { criterionId: string; score: number }[] };
export type ResultRow = { gameId: string; title: string; score: number | null; reviewCount: number; votes: number; finalAt: Date | null; rank: number };

/** Tek bir gönderilmiş inceleme için 0-100 puan: Σ(w·(s-min)/(max-min)) / Σw · 100. */
export function reviewScore(criteria: ResultCriterion[], scores: { criterionId: string; score: number }[]): number | null {
  const byId = new Map(scores.map((s) => [s.criterionId, s.score]));
  let num = 0, den = 0;
  for (const c of criteria) {
    const s = byId.get(c.id);
    if (s === undefined || c.maxScore <= c.minScore || c.weight <= 0) continue;
    const norm = Math.min(1, Math.max(0, (s - c.minScore) / (c.maxScore - c.minScore)));
    num += c.weight * norm;
    den += c.weight;
  }
  return den > 0 ? (num / den) * 100 : null;
}

const r4 = (n: number) => Math.round(n * 1e4) / 1e4;

/**
 * Nihai sıralama (saf fonksiyon, testlenebilir).
 * Oyun puanı = SUBMITTED incelemelerin ortalaması. Eşitlik: 1) daha fazla halk oyu 2) daha erken kesin sürüm zamanı 3) alfabetik.
 * İncelemesi olmayan oyunlar sona düşer (yine aynı eşitlik kurallarıyla).
 */
export function computeResults(input: { criteria: ResultCriterion[]; games: ResultGame[]; reviews: ResultReview[]; votes: Record<string, number> }): ResultRow[] {
  const rows = input.games.map((g) => {
    const per = input.reviews
      .filter((r) => r.gameId === g.id && r.status === "SUBMITTED")
      .map((r) => reviewScore(input.criteria, r.scores))
      .filter((x): x is number => x !== null);
    const score = per.length ? r4(per.reduce((a, b) => a + b, 0) / per.length) : null;
    return { gameId: g.id, title: g.title, score, reviewCount: per.length, votes: input.votes[g.id] ?? 0, finalAt: g.finalAt };
  });
  rows.sort((a, b) => {
    if ((a.score === null) !== (b.score === null)) return a.score === null ? 1 : -1;
    if (a.score !== null && b.score !== null && a.score !== b.score) return b.score - a.score;
    if (a.votes !== b.votes) return b.votes - a.votes;
    const ta = a.finalAt?.getTime() ?? Infinity, tb = b.finalAt?.getTime() ?? Infinity;
    if (ta !== tb) return ta - tb;
    return a.title.localeCompare(b.title, "tr");
  });
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}

/** Etkinliğin jüriye açık (kesin sürümü olan) oyunları. */
export async function eligibleGames(eventId: string) {
  const event = await db.event.findUniqueOrThrow({ where: { id: eventId } });
  const games = await db.game.findMany({
    where: { eventId },
    include: { team: { select: { name: true } }, submissions: { orderBy: { version: "asc" } } },
    orderBy: { title: "asc" },
  });
  const out = games.flatMap((g) => {
    const fv = effectiveFinalVersion(g, g.submissions, event);
    if (fv == null) return [];
    const sub = g.submissions.find((s) => s.version === fv)!;
    return [{ game: g, teamName: g.team.name, finalVersion: fv, finalSubmission: sub }];
  });
  return { event, items: out };
}

/** Veritabanından sonuç hesaplar. publishedOnly: herkese açık sayfa için yalnızca yayınlanmış oyunlar. */
export async function loadResults(eventId: string, opts: { publishedOnly?: boolean } = {}) {
  const [{ event, items }, criteria, reviews, voteGroups] = await Promise.all([
    eligibleGames(eventId),
    db.criterion.findMany({ where: { eventId, scope: "JURY" }, orderBy: { order: "asc" } }),
    db.juryReview.findMany({ where: { game: { eventId } } }),
    db.vote.groupBy({ by: ["gameId"], where: { eventId }, _count: { _all: true } }),
  ]);
  const scores = await db.juryScore.findMany({ where: { game: { eventId } } });
  const list = opts.publishedOnly ? items.filter((i) => i.game.published) : items;
  const ids = new Set(list.map((i) => i.game.id));
  const rev: ResultReview[] = reviews.filter((r) => ids.has(r.gameId)).map((r) => ({
    gameId: r.gameId, juryId: r.juryId, status: r.status,
    scores: scores.filter((s) => s.gameId === r.gameId && s.juryId === r.juryId).map((s) => ({ criterionId: s.criterionId, score: s.score })),
  }));
  const votes: Record<string, number> = {};
  for (const v of voteGroups) votes[v.gameId] = v._count._all;
  const rows = computeResults({
    criteria: criteria.map((c) => ({ id: c.id, weight: c.weight, minScore: c.minScore, maxScore: c.maxScore })),
    games: list.map((i) => ({ id: i.game.id, title: i.game.title, finalAt: i.finalSubmission.createdAt })),
    reviews: rev,
    votes,
  });
  const meta = new Map(list.map((i) => [i.game.id, i]));
  return { event, criteria, rows: rows.map((r) => ({ ...r, game: meta.get(r.gameId)!.game, teamName: meta.get(r.gameId)!.teamName })), votes };
}
