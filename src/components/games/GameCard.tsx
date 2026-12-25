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

/** Oyunun başında duran küçük kahramanlar (8×8) */
const HEROES = [
  ["..xxxx..", ".xxxxxx.", ".xoxxox.", ".xxxxxx.", "..xxxx..", ".xxxxxx.", ".x.xx.x.", "..x..x.."],
  ["x......x", ".x....x.", ".xxxxxx.", "xxoxxoxx", "xxxxxxxx", "x.xxxx.x", "x.x..x.x", "..xx.xx."],
  ["...xx...", "..xxxx..", ".xxxxxx.", "xoxxxxox", "xxxxxxxx", ".xxxxxx.", "..x..x..", ".xx..xx."],
];
const U = 4; // bir piksel = 4 birim (320×180 tuval, 80×45 piksel)

/**
 * Kapak görseli olmayan oyunlar için slug'dan türetilen piksel kapak: basamaklı tepeler farklı hızlarda kayar,
 * küçük bir kahraman önünde yürür. Saf SVG + CSS; hareketi azalt tercihinde durağan.
 */
export function CoverArt({ seed, title }: { seed: string; title: string }) {
  const h = hash(seed);
  const [top, bottom, sun, far, mid, near] = PALETTES[h % PALETTES.length]!;
  let r = h;
  const rnd = () => { r = Math.imul(r ^ (r >>> 13), 1274126177) >>> 0; return (r % 1000) / 1000; };
  const mixHex = (a: string, b: string, t: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
  // 80 sütunluk basamaklı tepe; dalgalar tam tur attığı için iki kopya kesintisiz kayar
  const hill = (base: number, amp: number, k: number) => {
    const p1 = rnd() * 6, p2 = rnd() * 6;
    let d = "M0 180";
    for (let x = 0; x < 80; x += 2) {
      const a = (x / 80) * Math.PI * 2, y = Math.round(base - amp * (0.5 + 0.5 * Math.sin(a * k + p1)) - amp * 0.3 * Math.sin(a * (k * 2 + 1) + p2));
      d += `V${y * U}H${(x + 2) * U}`;
    }
    return `${d}V180Z`;
  };
  const farD = hill(30, 9, 1), midD = hill(35, 7, 2), nearD = hill(40, 3, 3);
  const night = h % 3 === 0;
  const sx = Math.round(20 + rnd() * 44) * U, sy = Math.round(12 + rnd() * 6) * U;
  const disc = [[-3, 6], [-5, 10], [-6, 12], [-7, 14], [-7, 14], [-7, 14], [-7, 14], [-7, 14], [-6, 12], [-5, 10], [-3, 6]];
  const stars = Array.from({ length: 22 }, () => ({ x: Math.floor(rnd() * 80) * U, y: Math.floor(rnd() * 24) * U, d: rnd() * 3 }));
  const clouds = Array.from({ length: 3 }, (_, i) => ({ x: Math.floor(i * 26 + rnd() * 10) * U, y: Math.floor(4 + rnd() * 10) * U }));
  const pines = Array.from({ length: 7 }, (_, i) => Math.floor(i * 11 + rnd() * 6) * U);
  const pair = (node: React.ReactNode) => <>{node}<g transform="translate(320 0)">{node}</g></>;
  const hero = HEROES[(h >>> 4) % HEROES.length]!;
  return (
    <div className="cover-art relative h-full w-full overflow-hidden" style={{ background: top }}>
      <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" shapeRendering="crispEdges" aria-hidden>
        {Array.from({ length: 8 }, (_, i) => <rect key={i} y={i * 20} width="320" height="20" fill={mixHex(top!, bottom!, i / 7)} />)}
        {night && stars.map((s, i) => <rect key={i} className="cv-star" x={s.x} y={s.y} width={U} height={U} fill="#fff" opacity="0.85" style={{ animationDelay: `-${s.d.toFixed(1)}s` }} />)}
        {disc.map(([x, w], i) => <rect key={i} x={sx + x! * U} y={sy + (i - 5) * U} width={w! * U} height={U} fill={sun} />)}
        {!night && <g className="cv-drift cv-clouds" fill="#fff" opacity="0.7">{pair(clouds.map((c, i) => <g key={i}><rect x={c.x} y={c.y} width="48" height="8" /><rect x={c.x + 12} y={c.y - 8} width="24" height="8" /></g>))}</g>}
        <g className="cv-drift cv-far">{pair(<path d={farD} fill={far} />)}</g>
        <g className="cv-drift cv-mid">{pair(<path d={midD} fill={mid} />)}</g>
        <g className="cv-drift cv-near" fill={near}>{pair(<>
          {pines.map((x) => <g key={x}><rect x={x} y="124" width="4" height="8" /><rect x={x - 4} y="132" width="12" height="8" /><rect x={x - 8} y="140" width="20" height="20" /></g>)}
          <path d={nearD} />
        </>)}</g>
        <g className="cv-hero"><g className="cv-hop">
          {hero.flatMap((row, y) => [...row].map((c, x) => c === "." ? null : <rect key={`${x}-${y}`} x={(x - 4) * 3} y={(y - 8) * 3} width="3" height="3" fill={c === "x" ? sun : near} />))}
        </g></g>
      </svg>
      {title && <div className="absolute left-4 top-1/2 max-w-[75%] -translate-y-full font-display text-[36px] leading-[0.9] text-white [text-shadow:3px_3px_0_rgb(0_0_0/0.45)]">{title}</div>}
    </div>
  );
}

export function GameCard({ slug, title, cover, genre, engine, team, eventName, awards }: {
  slug: string; title: string; cover: string | null; genre: string; engine: string; team: string; eventName?: string; awards?: string[];
}) {
  return (
    <Link href={`/oyun/${slug}`} className="lift card group block overflow-hidden">
      <div className="relative aspect-video overflow-hidden bg-surface-2">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt={`${title} kapak görseli`} loading="lazy" className="h-full w-full object-cover" />
        ) : <CoverArt seed={slug} title="" />}
        {awards && awards.length > 0 && (
          <span className="absolute left-0 top-0 inline-flex items-center gap-1.5 bg-lamp px-2.5 py-1.5 text-[14px] font-semibold text-night"><Trophy className="h-3.5 w-3.5" /> {awards[0]}</span>
        )}
      </div>
      <div className="p-4">
        <h3 className="truncate font-sans text-[17px] font-semibold group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">{title}</h3>
        <p className="mt-0.5 truncate text-[14.5px] text-muted">{team}{eventName ? `, ${eventName}` : ""}</p>
        <div className="mt-3 flex flex-wrap gap-1.5"><Badge tone="brand">{genre}</Badge><Badge>{engine}</Badge></div>
      </div>
    </Link>
  );
}
