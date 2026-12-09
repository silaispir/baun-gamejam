import Link from "next/link";
import { Gamepad2 } from "lucide-react";
import { db } from "@/lib/db";
import { EmptyState, Pagination } from "@/components/ui";
import { GameCard } from "@/components/games/GameCard";
import { Reveal, Tilt } from "@/components/home/motion";
import { resultsVisible } from "@/server/game-utils";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Oyunlar", description: "BAÜN Game Jam'de geliştirilen yayınlanmış oyunlar." };
export const dynamic = "force-dynamic";
const PER = 12;

export default async function Page({ searchParams }: { searchParams: Promise<{ etkinlik?: string; yil?: string; tur?: string; sayfa?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.sayfa ?? "1", 10) || 1);
  const yil = Number.parseInt(sp.yil ?? "", 10);
  const baseWhere: Prisma.GameWhereInput = { published: true, event: { status: { in: ["PUBLISHED", "ARCHIVED"] } } };
  const where: Prisma.GameWhereInput = {
    ...baseWhere,
    ...(sp.etkinlik ? { event: { slug: sp.etkinlik, status: { in: ["PUBLISHED", "ARCHIVED"] } } } : {}),
    ...(Number.isFinite(yil) ? { event: { year: yil, ...(sp.etkinlik ? { slug: sp.etkinlik } : {}), status: { in: ["PUBLISHED", "ARCHIVED"] } } } : {}),
    ...(sp.tur ? { genre: sp.tur } : {}),
  };
  const [total, games, events, genres] = await Promise.all([
    db.game.count({ where }),
    db.game.findMany({
      where, orderBy: [{ publishedAt: "desc" }, { title: "asc" }], skip: (page - 1) * PER, take: PER,
      include: { team: { select: { name: true } }, event: { select: { name: true, resultsPublished: true, resultsAt: true } }, awards: { select: { name: true, rank: true }, orderBy: { rank: "asc" } } },
    }),
    db.event.findMany({ where: { status: { in: ["PUBLISHED", "ARCHIVED"] }, games: { some: { published: true } } }, select: { slug: true, name: true, year: true }, orderBy: { year: "desc" } }),
    db.game.findMany({ where: baseWhere, select: { genre: true }, distinct: ["genre"], orderBy: { genre: "asc" } }),
  ]);
  const years = [...new Set(events.map((e) => e.year))];
  const pageCount = Math.max(1, Math.ceil(total / PER));
  const href = (p: number) => {
    const q = new URLSearchParams();
    if (sp.etkinlik) q.set("etkinlik", sp.etkinlik);
    if (sp.yil) q.set("yil", sp.yil);
    if (sp.tur) q.set("tur", sp.tur);
    if (p > 1) q.set("sayfa", String(p));
    const s = q.toString();
    return `/oyunlar${s ? `?${s}` : ""}`;
  };
  const filtered = !!(sp.etkinlik || sp.yil || sp.tur);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <div className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-brand">Galeri</div>
        <h1 className="text-3xl font-semibold sm:text-4xl">Oyunlar</h1>
        <p className="mt-2 max-w-2xl text-muted">Game Jam sürecinde takımlarımızın geliştirdiği ve yayınlanan oyunlar.</p>
      </div>

      <form method="get" className="card mb-8 grid gap-3 p-4 sm:grid-cols-4" aria-label="Oyun filtreleri">
        <div>
          <label htmlFor="f-etkinlik" className="label">Etkinlik</label>
          <select id="f-etkinlik" name="etkinlik" defaultValue={sp.etkinlik ?? ""} className="input">
            <option value="">Tümü</option>
            {events.map((e) => <option key={e.slug} value={e.slug}>{e.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="f-yil" className="label">Yıl</label>
          <select id="f-yil" name="yil" defaultValue={sp.yil ?? ""} className="input">
            <option value="">Tümü</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="f-tur" className="label">Tür</label>
          <select id="f-tur" name="tur" defaultValue={sp.tur ?? ""} className="input">
            <option value="">Tümü</option>
            {genres.map((g) => <option key={g.genre} value={g.genre}>{g.genre}</option>)}
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" className="btn-primary flex-1">Filtrele</button>
          {filtered && <Link href="/oyunlar" className="btn-secondary">Temizle</Link>}
        </div>
      </form>

      {games.length === 0 ? (
        <EmptyState icon={<Gamepad2 className="h-5 w-5" />} title={filtered ? "Filtreyle eşleşen oyun yok" : "Henüz yayınlanmış oyun yok"} description={filtered ? "Filtreleri değiştirerek tekrar deneyin." : "Oyunlar yayınlandığında burada görünecek."} action={filtered ? <Link href="/oyunlar" className="btn-secondary">Filtreleri temizle</Link> : undefined} />
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">{total} oyun</p>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {games.map((g, i) => (
              <Reveal key={g.id} delay={(i % 4) * 70}>
                <Tilt><GameCard slug={g.slug} title={g.title} cover={g.coverUrl} genre={g.genre} engine={g.engine} team={g.team.name} eventName={g.event.name} awards={resultsVisible(g.event) ? g.awards.map((a) => a.name) : []} /></Tilt>
              </Reveal>
            ))}
          </div>
          <div className="card mt-8 overflow-hidden"><Pagination page={Math.min(page, pageCount)} pageCount={pageCount} makeHref={href} /></div>
        </>
      )}
    </div>
  );
}
