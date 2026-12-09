import Link from "next/link";

/** Marka işareti: 3×3 piksel ızgara (oyun) — bir piksel vurgu renginde. */
export function LogoMark({ className = "h-8 w-8", inverted = false }: { className?: string; inverted?: boolean }) {
  const on = [0, 1, 2, 3, 5, 6, 7];
  return (
    <svg viewBox="0 0 30 30" className={className} aria-hidden>
      <rect width="30" height="30" rx="6" className={inverted ? "fill-white" : "fill-fg"} />
      {Array.from({ length: 9 }, (_, i) => {
        const x = 6 + (i % 3) * 6.5, y = 6 + Math.floor(i / 3) * 6.5;
        if (i === 8) return <rect key={i} x={x} y={y} width="5" height="5" rx="1" fill="rgb(var(--accent))" />;
        return on.includes(i) ? <rect key={i} x={x} y={y} width="5" height="5" rx="1" className={inverted ? "fill-[#0b1120]" : "fill-bg"} /> : null;
      })}
    </svg>
  );
}

export function Logo({ href = "/", inverted = false }: { href?: string; inverted?: boolean }) {
  return (
    <Link href={href} className="group flex shrink-0 items-center gap-2.5 whitespace-nowrap" aria-label="BAÜN Game Jam ana sayfa">
      <LogoMark inverted={inverted} className="h-8 w-8 transition-transform group-hover:-rotate-6" />
      <span className="leading-none">
        <span className={`block font-display text-[16px] font-semibold tracking-tight ${inverted ? "text-white" : ""}`}>BAÜN Game Jam</span>
        <span className={`mt-1 block font-mono text-[9.5px] uppercase tracking-[0.12em] min-[400px]:tracking-[0.16em] ${inverted ? "text-white/60" : "text-muted"}`}>Oyun Geliştirme Kampı</span>
      </span>
    </Link>
  );
}
