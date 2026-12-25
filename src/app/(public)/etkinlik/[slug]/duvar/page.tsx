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
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-night text-white">
      <AutoRefresh seconds={15} />
      <header className="sticky top-0 z-10 flex items-center gap-4 border-b border-white/10 bg-night px-6 py-4" style={{ borderBottomColor: `${primary}55` }}>
        {theme?.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={theme.logoUrl} alt="" className="h-12 w-12 object-contain" />
        )}
        <div className="min-w-0">
          <h1 className="font-display truncate text-[45px] sm:text-[53px]">{event.name}</h1>
          <p className="text-sm text-[#cfd8f5]">Canlı paylaşım duvarı, kendiliğinden yenilenir</p>
        </div>
        <span className="ml-auto inline-flex items-center gap-2 text-[13px] font-semibold" style={{ color: accent }}>
          <span className="h-2.5 w-2.5 animate-pulse" style={{ background: accent }} /> Canlı
        </span>
      </header>
      {posts.length === 0 ? (
        <div className="grid min-h-[60vh] place-items-center px-6 text-center text-[#cfd8f5]">
          <div><p className="font-display text-[52px] leading-none text-white">Henüz paylaşım yok</p><p className="mt-3 text-[16px]">Herkese açık paylaşımlar burada anında görünecek.</p></div>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 p-4 sm:gap-4 sm:p-6 md:grid-cols-3 xl:grid-cols-5">
          {posts.map((p) => p.url && (
            <li key={p.id} className="group relative aspect-square overflow-hidden bg-white/5">
              {p.mediaType === "VIDEO" ? (
                <video src={p.url} autoPlay muted loop playsInline preload="metadata" className="h-full w-full object-cover" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.url} alt={p.caption || "Etkinlik fotoğrafı"} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
              )}
              {p.caption && <p className="absolute inset-x-0 bottom-0 line-clamp-2 bg-night/90 p-3 text-sm text-white">{p.caption}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
