import Link from "next/link";
import { Trophy } from "lucide-react";
import { Badge } from "@/components/ui";

// Kapak paletleri: [gökyüzü üst, gökyüzü alt, güneş, uzak tepe, orta tepe, yakın tepe]
const PALETTES = [
  ["#141238", "#f2956b", "#ffd49a", "#5b3f86", "#35285f", "#1d1640"],
  ["#0b2a3a", "#5fd0c0", "#fff3b0", "#1f6f78", "#165163", "#0c3340"],
  ["#2a0f2e", "#f06a6a", "#ffe0a3", "#8a2d4f", "#5a1f3d", "#320f26"],
  ["#0d1530", "#4f7cff", "#c7e1ff", "#2b3f8f", "#1d2b66", "#101a40"],
  ["#10251a", "#9bd77a", "#fff6c2", "#2f6b3e", "#1f4d2d", "#11301c"],
  ["#2b1036", "#ff8fc7", "#ffe4f2", "#7a2f7f", "#521f5c", "#2d1035"],
];

function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

/** Kapak görseli olmayan oyunlar için slug'dan türetilen deterministik vektör kapak (katmanlı manzara). */
export function CoverArt({ seed, title }: { seed: string; title: string }) {
  const h = hash(seed);
  const [top, bottom, sun, far, mid, near] = PALETTES[h % PALETTES.length]!;
  let r = h;
  const rnd = () => { r = Math.imul(r ^ (r >>> 13), 1274126177) >>> 0; return (r % 1000) / 1000; };
  const hill = (base: number, amp: number) => {
    let d = `M0 ${(base - rnd() * amp * 0.4).toFixed(1)}`;
    for (let x = 40; x <= 320; x += 40) d += ` Q ${x - 20} ${(base - rnd() * amp).toFixed(1)} ${x} ${(base - rnd() * amp * 0.4).toFixed(1)}`;
    return `${d} V180 H0 Z`;
  };
  const sx = 70 + rnd() * 180, sy = 54 + rnd() * 30;
  const night = h % 3 === 0;
  const pines = Array.from({ length: 6 }, () => ({ x: rnd() * 320, s: 0.7 + rnd() * 0.6 }));
  const id = `c${h}`;
  return (
    <div className="relative h-full w-full overflow-hidden" style={{ background: top }}>
      <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={top} /><stop offset="1" stopColor={bottom} /></linearGradient>
          <radialGradient id={`${id}g`}><stop offset="0" stopColor={sun} stopOpacity="0.8" /><stop offset="1" stopColor={sun} stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="320" height="180" fill={`url(#${id}s)`} />
        {night && Array.from({ length: 14 }, (_, i) => <circle key={i} cx={rnd() * 320} cy={rnd() * 70} r={0.6 + rnd() * 0.8} fill="#fff" opacity={0.4 + rnd() * 0.5} />)}
        <circle cx={sx} cy={sy} r="46" fill={`url(#${id}g)`} />
        <circle cx={sx} cy={sy} r="16" fill={sun} />
        <path d={hill(118, 34)} fill={far} opacity="0.9" />
        <path d={hill(138, 26)} fill={mid} />
        {pines.map((p, i) => <path key={i} d={`M${p.x.toFixed(1)} ${(150 - 26 * p.s).toFixed(1)} l ${(7 * p.s).toFixed(1)} ${(26 * p.s).toFixed(1)} h ${(-14 * p.s).toFixed(1)} z`} fill={near} />)}
        <path d={hill(158, 14)} fill={near} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/45 to-transparent" aria-hidden />
      <div className="absolute bottom-3 left-4 max-w-[70%] font-display text-xl font-semibold leading-tight text-white drop-shadow">{title}</div>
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
        ) : <CoverArt seed={slug} title={title} />}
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
