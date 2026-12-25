import Link from "next/link";

/** Marka işareti: gece penceresi. Dört camdan üçü yanıyor. */
export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 10 10" className={className} shapeRendering="crispEdges" aria-hidden>
      <rect width="10" height="10" fill="#1d2347" /><rect x="1" y="1" width="8" height="8" fill="#e2a83c" />
      <rect x="1" y="1" width="4" height="4" fill="#ffe08a" /><rect x="6" y="1" width="3" height="4" fill="#ffe08a" />
      <rect x="1" y="6" width="4" height="3" fill="#ffe08a" /><rect x="6" y="6" width="3" height="3" fill="#53609c" />
      <rect x="5" y="1" width="1" height="8" fill="#1d2347" /><rect x="1" y="5" width="8" height="1" fill="#1d2347" />
    </svg>
  );
}

export function Logo({ href = "/", className = "" }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={`flex shrink-0 items-center gap-2.5 whitespace-nowrap ${className}`} aria-label="BAÜN Game Jam ana sayfa">
      <LogoMark />
      <span className="font-display text-[25px] leading-none sm:text-[29px]">BAÜN Game Jam</span>
    </Link>
  );
}
