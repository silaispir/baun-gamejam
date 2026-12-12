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

/**
 * Kapak görseli olmayan oyunlar için slug'dan türetilen deterministik, canlı vektör kapak:
 * tepe katmanları farklı hızlarda kayar (paralaks), güneş/ay nabız gibi parlar, gece yıldızlar
 * kırpışır ve kayan yıldız geçer, gündüz bulutlar ve kuşlar süzülür, küçük bir gezgin tepede zıplar.
 * Saf SVG + CSS; hareketi azalt tercihinde durağan.
 */
export function CoverArt({ seed, title }: { seed: string; title: string }) {
  const h = hash(seed);
  const [top, bottom, sun, far, mid, near] = PALETTES[h % PALETTES.length]!;
  let r = h;
  const rnd = () => { r = Math.imul(r ^ (r >>> 13), 1274126177) >>> 0; return (r % 1000) / 1000; };
  // 0–320 arası, iki ucu aynı yükseklikte biter: yan yana iki kopya kesintisiz kayar
  const hill = (base: number, amp: number) => {
    const y0 = (base - rnd() * amp * 0.4).toFixed(1);
    let d = `M0 ${y0}`;
    for (let x = 40; x <= 320; x += 40) d += ` Q ${x - 20} ${(base - rnd() * amp).toFixed(1)} ${x} ${x === 320 ? y0 : (base - rnd() * amp * 0.4).toFixed(1)}`;
    return `${d} V180 H0 Z`;
  };
  const sx = 70 + rnd() * 180, sy = 50 + rnd() * 26;
  const night = h % 3 === 0;
  const pines = Array.from({ length: 6 }, () => ({ x: 10 + rnd() * 300, s: 0.7 + rnd() * 0.6 }));
  const stars = Array.from({ length: 18 }, () => ({ x: rnd() * 320, y: rnd() * 80, r: 0.6 + rnd() * 0.9, d: rnd() * 4 }));
  const clouds = Array.from({ length: 3 }, () => ({ x: rnd() * 320, y: 18 + rnd() * 40, s: 0.7 + rnd() * 0.7 }));
  const farD = hill(118, 34), midD = hill(138, 26), nearD = hill(158, 14);
  const id = `c${h}`;
  const pair = (node: React.ReactNode) => <>{node}<g transform="translate(320 0)">{node}</g></>;
  return (
    <div className="cover-art relative h-full w-full overflow-hidden" style={{ background: top }}>
      <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" className="cv-scene absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={top} /><stop offset="1" stopColor={bottom} /></linearGradient>
          <radialGradient id={`${id}g`}><stop offset="0" stopColor={sun} stopOpacity="0.85" /><stop offset="1" stopColor={sun} stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="320" height="180" fill={`url(#${id}s)`} />
        {night ? (
          <>
            {stars.map((st, i) => <circle key={i} className="cv-star" cx={st.x} cy={st.y} r={st.r} fill="#fff" style={{ animationDelay: `-${st.d.toFixed(2)}s` }} />)}
            <g className="cv-shoot" style={{ animationDelay: `-${(h % 7).toString()}s` }}><path d="M0 0 L-34 -12" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity="0.9" /></g>
          </>
        ) : (
          <>
            <g className="cv-drift cv-clouds">{pair(clouds.map((c, i) => <g key={i} transform={`translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) scale(${c.s.toFixed(2)})`} fill="#fff" opacity="0.55"><ellipse cx="0" cy="0" rx="18" ry="6" /><ellipse cx="9" cy="-4" rx="10" ry="6" /></g>))}</g>
            <g className="cv-birds" fill="none" stroke={near} strokeWidth="1.2" strokeLinecap="round"><path d="M0 0 q3 -3 6 0 q3 -3 6 0" /><path d="M14 8 q2.5 -2.5 5 0 q2.5 -2.5 5 0" /></g>
          </>
        )}
        <g className="cv-sun" style={{ transformOrigin: `${sx.toFixed(1)}px ${sy.toFixed(1)}px` }}>
          <circle cx={sx} cy={sy} r="48" fill={`url(#${id}g)`} />
          <circle cx={sx} cy={sy} r="16" fill={sun} />
        </g>
        <g className="cv-drift cv-far">{pair(<path d={farD} fill={far} opacity="0.9" />)}</g>
        <g className="cv-drift cv-mid">{pair(<path d={midD} fill={mid} />)}</g>
        <g className="cv-drift cv-near">{pair(<>
          {pines.map((p, i) => <path key={i} d={`M${p.x.toFixed(1)} ${(150 - 26 * p.s).toFixed(1)} l ${(7 * p.s).toFixed(1)} ${(26 * p.s).toFixed(1)} h ${(-14 * p.s).toFixed(1)} z`} fill={near} />)}
          <path d={nearD} fill={near} />
        </>)}</g>
        <g className="cv-hero"><g className="cv-hop"><rect x="-4" y="-11" width="8" height="9" rx="2" fill={sun} /><rect x="-2" y="-8" width="1.6" height="1.6" fill={near} /><rect x="1" y="-8" width="1.6" height="1.6" fill={near} /></g></g>
      </svg>
      <span className="cv-shine" aria-hidden />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/50 to-transparent" aria-hidden />
      <div className="cv-title absolute bottom-3 left-4 max-w-[70%] font-display text-xl font-semibold leading-tight text-white drop-shadow">{title}</div>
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
