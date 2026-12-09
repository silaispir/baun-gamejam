import Link from "next/link";
import { Trophy } from "lucide-react";
import { Badge } from "@/components/ui";

const PALETTES = [["#1f40c4", "#e8561e"], ["#0f766e", "#facc15"], ["#7c2d12", "#fb923c"], ["#312e81", "#22d3ee"], ["#3f3f46", "#a3e635"], ["#831843", "#f9a8d4"]];

function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

/** Kapak görseli olmayan oyunlar için slug'dan türetilen deterministik piksel kapak. */
export function PixelCover({ seed, title }: { seed: string; title: string }) {
  const h = hash(seed);
  const [bg, fg] = PALETTES[h % PALETTES.length]!;
  const cells: { x: number; y: number; a: boolean }[] = [];
  let r = h;
  for (let y = 0; y < 6; y++) for (let x = 0; x < 5; x++) {
    r = Math.imul(r ^ (r >>> 13), 1274126177) >>> 0;
    if (r % 3 === 0) { cells.push({ x, y, a: r % 7 === 0 }); cells.push({ x: 9 - x, y, a: r % 7 === 0 }); }
  }
  return (
    <div className="relative h-full w-full" style={{ background: bg }}>
      <svg viewBox="0 0 10 6" className="absolute right-4 top-1/2 h-[62%] -translate-y-1/2 opacity-90" shapeRendering="crispEdges" aria-hidden>
        {cells.map((c, i) => <rect key={i} x={c.x} y={c.y} width="1" height="1" fill={c.a ? fg : "rgba(255,255,255,.85)"} />)}
      </svg>
      <div className="absolute bottom-3 left-4 max-w-[55%] font-display text-xl font-semibold leading-tight text-white">{title}</div>
    </div>
  );
}

export function GameCard({ slug, title, cover, genre, engine, team, eventName, awards }: {
  slug: string; title: string; cover: string | null; genre: string; engine: string; team: string; eventName?: string; awards?: string[];
}) {
  return (
    <Link href={`/oyun/${slug}`} className="lift card group overflow-hidden transition hover:border-fg/25 hover:shadow-pop">
      <div className="relative aspect-video overflow-hidden border-b border-border bg-surface-2">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt={`${title} kapak görseli`} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
        ) : <PixelCover seed={slug} title={title} />}
        {awards && awards.length > 0 && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-xs font-semibold text-neutral-900 shadow"><Trophy className="h-3 w-3 text-amber-600" /> {awards[0]}</span>
        )}
      </div>
      <div className="p-4">
        <h3 className="truncate font-sans text-[15px] font-semibold group-hover:text-brand">{title}</h3>
        <p className="mt-0.5 truncate text-sm text-muted">{team}{eventName ? ` · ${eventName}` : ""}</p>
        <div className="mt-3 flex flex-wrap gap-1.5"><Badge tone="brand">{genre}</Badge><Badge>{engine}</Badge></div>
      </div>
    </Link>
  );
}
