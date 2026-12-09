import type { CSSProperties } from "react";

/**
 * Etkinlik banner'ları için "oyun ekranı" arka planı: yanıp sönen piksel ızgarası, yükselen jetonlar,
 * zemin karoları ve zemin üzerinde zıplayarak yürüyen özgün bir piksel karakter.
 * Saf CSS animasyonu (istemci JS yok); seed ile deterministik. prefers-reduced-motion'da tamamen durur.
 */

// Özgün 9x9 karakter: anten + kutu gövde + gözler + bacaklar.  1 = gövde, 2 = göz/vurgu, 3 = anten ucu
const SPRITE = [
  "....3....",
  "....1....",
  ".1111111.",
  "112111211",
  "111111111",
  "111222111",
  ".1111111.",
  ".11...11.",
  ".1.....1.",
];

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

export function PixelStage({ seed, primary, accent, walker = true, className = "" }: { seed: string; primary: string; accent: string; walker?: boolean; className?: string }) {
  let r = hash(seed);
  const rnd = () => { r = Math.imul(r ^ (r >>> 15), 2246822519) >>> 0; r = Math.imul(r ^ (r >>> 13), 3266489917) >>> 0; return (r >>> 0) / 4294967296; };
  const COLS = 36, ROWS = 12;
  const cells: { x: number; y: number; c: string; d: number; t: number }[] = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const v = rnd();
    if (v < 0.11) cells.push({ x, y, c: v < 0.035 ? accent : primary, d: Math.round(rnd() * 6000), t: 3200 + Math.round(rnd() * 3200) });
  }
  const coins = Array.from({ length: 5 }, (_, i) => ({ left: 8 + i * 19 + Math.round(rnd() * 8), d: Math.round(rnd() * 5000), t: 4200 + Math.round(rnd() * 2500) }));

  return (
    <div className={`px-anim pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      {/* Tema rengiyle hafif aydınlatma */}
      <div className="absolute inset-0" style={{ background: `radial-gradient(120% 90% at 85% 10%, ${primary}55, transparent 60%), radial-gradient(80% 70% at 0% 100%, ${accent}22, transparent 60%)` }} />
      {/* Piksel ızgarası */}
      <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${COLS} ${ROWS}`} preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges">
        {cells.map((c, i) => (
          <rect key={i} x={c.x + 0.12} y={c.y + 0.12} width="0.76" height="0.76" fill={c.c} className="px-blink" style={{ animationDelay: `${c.d}ms`, animationDuration: `${c.t}ms` } as CSSProperties} />
        ))}
      </svg>
      {/* Tarama çizgileri */}
      <div className="absolute inset-0 opacity-[0.07] [background-image:repeating-linear-gradient(0deg,#fff_0_1px,transparent_1px_3px)]" />
      {/* Yükselen jetonlar */}
      {coins.map((c, i) => (
        <span key={i} className="px-coin absolute bottom-8 h-2 w-2" style={{ left: `${c.left}%`, background: accent, animationDelay: `${c.d}ms`, animationDuration: `${c.t}ms`, boxShadow: `0 0 8px ${accent}` } as CSSProperties} />
      ))}
      {/* Zemin karoları */}
      <div className="absolute inset-x-0 bottom-0 h-3" style={{ backgroundImage: `linear-gradient(90deg, ${primary} 0 14px, ${primary}aa 14px 16px)`, backgroundSize: "16px 100%", opacity: 0.9 }} />
      <div className="absolute inset-x-0 bottom-3 h-px bg-white/20" />
      {/* Yürüyen karakter */}
      {walker && (
        <div className="px-walk absolute bottom-3 left-0 w-full">
          <svg viewBox="0 0 9 9" className="px-hop h-7 w-7" shapeRendering="crispEdges">
            {SPRITE.flatMap((row, y) => [...row].map((ch, x) => ch === "." ? null : (
              <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={ch === "1" ? "#f8fafc" : ch === "2" ? "#0b1120" : accent} />
            )))}
          </svg>
        </div>
      )}
    </div>
  );
}
