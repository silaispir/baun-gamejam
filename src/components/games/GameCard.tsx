import Link from "next/link";
import { Gamepad2, Trophy } from "lucide-react";
import { Badge } from "@/components/ui";

export function GameCard({ slug, title, cover, genre, engine, team, eventName, awards }: {
  slug: string; title: string; cover: string | null; genre: string; engine: string; team: string; eventName?: string; awards?: string[];
}) {
  return (
    <Link href={`/oyun/${slug}`} className="card group overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative aspect-video bg-gradient-to-br from-brand/25 to-accent/20">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt={`${title} kapak görseli`} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-[1.03]" />
        ) : (
          <div className="grid h-full place-items-center text-brand/60"><Gamepad2 className="h-10 w-10" aria-hidden /></div>
        )}
        {awards && awards.length > 0 && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-white shadow"><Trophy className="h-3 w-3" /> {awards[0]}</span>
        )}
      </div>
      <div className="p-4">
        <h3 className="truncate text-base font-semibold group-hover:text-brand">{title}</h3>
        <p className="mt-0.5 truncate text-sm text-muted">{team}{eventName ? ` • ${eventName}` : ""}</p>
        <div className="mt-3 flex flex-wrap gap-1.5"><Badge tone="brand">{genre}</Badge><Badge>{engine}</Badge></div>
      </div>
    </Link>
  );
}
