import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { AutoRefresh } from "@/components/media/AutoRefresh";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Canlı duvar" };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await db.event.findUnique({ where: { slug } });
  if (!event || event.status === "DRAFT") notFound();
  const [theme, posts] = await Promise.all([
    db.eventTheme.findFirst({ where: { eventId: event.id, isActive: true } }),
    db.mediaPost.findMany({ where: { eventId: event.id, visibility: "PUBLIC", status: "VISIBLE" }, orderBy: { createdAt: "desc" }, take: 60, select: { id: true, url: true, mediaType: true, caption: true } }),
  ]);
  const accent = theme?.accentColor ?? "#f59e0b";
  const primary = theme?.primaryColor ?? "#7c3aed";

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-[#07070d] text-white">
      <AutoRefresh seconds={15} />
      <header className="sticky top-0 z-10 flex items-center gap-4 border-b border-white/10 bg-[#07070d]/90 px-6 py-4 backdrop-blur" style={{ borderBottomColor: `${primary}55` }}>
        {theme?.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={theme.logoUrl} alt="" className="h-12 w-12 rounded-xl object-contain" />
        )}
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold sm:text-3xl">{event.name}</h1>
          <p className="text-sm text-white/60">Canlı paylaşım duvarı • otomatik güncellenir</p>
        </div>
        <span className="ml-auto inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest" style={{ color: accent }}>
          <span className="h-2.5 w-2.5 animate-pulse rounded-full" style={{ background: accent }} /> Canlı
        </span>
      </header>
      {posts.length === 0 ? (
        <div className="grid min-h-[60vh] place-items-center px-6 text-center text-white/60">
          <div><div className="text-5xl" aria-hidden>📸</div><p className="mt-4 text-xl font-semibold text-white">Henüz paylaşım yok</p><p className="mt-1 text-sm">Herkese açık paylaşımlar burada anında görünecek.</p></div>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 p-4 sm:gap-4 sm:p-6 md:grid-cols-3 xl:grid-cols-5">
          {posts.map((p) => p.url && (
            <li key={p.id} className="group relative aspect-square overflow-hidden rounded-xl bg-white/5">
              {p.mediaType === "VIDEO" ? (
                <video src={p.url} autoPlay muted loop playsInline preload="metadata" className="h-full w-full object-cover" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.url} alt={p.caption || "Etkinlik fotoğrafı"} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
              )}
              {p.caption && <p className="absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-black/80 to-transparent p-3 pt-8 text-sm">{p.caption}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
