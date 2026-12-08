import Link from "next/link";
export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="group flex items-center gap-2.5" aria-label="BAÜN Game Jam ana sayfa">
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-accent text-white shadow-lg shadow-brand/30 transition group-hover:rotate-6">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden><path d="M7 6h10a5 5 0 0 1 0 10h-1l-2 2h-4l-2-2H7A5 5 0 0 1 7 6Zm1 3v2H6v2h2v2h2v-2h2v-2h-2V9H8Zm8.5 1a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z" /></svg>
      </span>
      <span className="leading-tight">
        <span className="block font-display text-[15px] font-bold">BAÜN Game Jam</span>
        <span className="block text-[11px] text-muted">Oyun Geliştirme Kampı</span>
      </span>
    </Link>
  );
}
