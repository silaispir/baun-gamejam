import Link from "next/link";
import { Reveal } from "@/components/home/motion";
import { CampusStrip } from "@/components/scene/Campus";
import type { Metadata } from "next";
import { Archive, CalendarDays, MapPin, Search } from "lucide-react";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { EmptyState, Badge } from "@/components/ui";
import { loadTheme } from "@/components/events/data";
import { safeAssetUrl } from "@/components/events/theme";
import { ci } from "@/lib/db-search";

export const metadata: Metadata = { title: "Arşiv", description: "Geçmiş Game Jam ve oyun geliştirme kampı etkinlikleri" };
export const dynamic = "force-dynamic";

export default async function ArchivePage({ searchParams }: { searchParams: Promise<{ yil?: string; q?: string }> }) {
  const sp = await searchParams;
  const now = new Date();
  const base = { OR: [{ status: "ARCHIVED" }, { status: "PUBLISHED", resultsAt: { lt: now } }] };
  const year = /^\d{4}$/.test(sp.yil ?? "") ? Number(sp.yil) : undefined;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const [years, events] = await Promise.all([
    db.event.findMany({ where: base, select: { year: true }, distinct: ["year"], orderBy: { year: "desc" } }),
    db.event.findMany({
      where: { AND: [base, ...(year ? [{ year }] : []), ...(q ? [{ OR: [{ name: ci(q) }, { description: ci(q) }, { location: { contains: q } }] }] : [])] },
      orderBy: [{ year: "desc" }, { jamStart: "desc" }],
    }),
  ]);
  const themes = new Map(await Promise.all(events.map(async (e) => [e.id, await loadTheme(e.id)] as const)));
  const counts = new Map(await Promise.all(events.map(async (e) => [e.id, await db.game.count({ where: { eventId: e.id, published: true } })] as const)));

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <div className="mb-8">
        <h1 className="font-display text-[56px] leading-[0.95] sm:text-[80px]">Geçmiş etkinlikler</h1>
        <p className="mt-3 max-w-[60ch] text-[17px] text-muted">Tamamlanan kamp ve Game Jam etkinlikleri; takımlar, oyunlar ve ödüller kendi görsel temalarıyla saklanır.</p>
      </div>
      <form method="get" className="card mb-8 flex flex-wrap items-end gap-3 p-4" role="search">
        <div className="min-w-[200px] flex-1">
          <label htmlFor="q" className="label">Ara</label>
          <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input id="q" name="q" defaultValue={q} placeholder="Etkinlik adı, konum…" className="input pl-9" maxLength={80} /></div>
        </div>
        <div>
          <label htmlFor="yil" className="label">Yıl</label>
          <select id="yil" name="yil" defaultValue={year ? String(year) : ""} className="input">
            <option value="">Tüm yıllar</option>
            {years.map((y) => <option key={y.year} value={y.year}>{y.year}</option>)}
          </select>
        </div>
        <button className="btn-primary">Filtrele</button>
        {(year || q) && <Link href="/arsiv" className="btn-ghost">Temizle</Link>}
      </form>

      {events.length === 0 ? (
        <EmptyState icon={<Archive className="h-5 w-5" />} title="Etkinlik bulunamadı" description={year || q ? "Filtrelerinize uyan arşivlenmiş etkinlik yok." : "Henüz tamamlanmış etkinlik bulunmuyor."} action={(year || q) ? <Link href="/arsiv" className="btn-secondary btn-sm">Filtreleri temizle</Link> : undefined} />
      ) : (
        <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {events.map((e, i) => {
            const t = themes.get(e.id)!;
            const cover = safeAssetUrl(t.coverUrl);
            const href = e.status === "ARCHIVED" ? `/arsiv/${e.slug}` : `/etkinlik/${e.slug}`;
            return (
              <Reveal as="li" key={e.id} delay={(i % 3) * 80}>
                <Link href={href} className="lift card group flex h-full flex-col overflow-hidden transition hover:border-fg/25 hover:shadow-pop">
                  <div className="relative h-40 overflow-hidden" style={{ background: t.primaryColor }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {cover ? <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <CampusStrip hour={8 + ((i * 5) % 15)} roof={t.primaryColor} className="h-full" />}
                    <span className="absolute left-0 top-0 bg-night px-3 py-1.5 font-display text-[30px] leading-none text-white">{e.year}</span>
                      {e.status !== "ARCHIVED" && <Badge tone="green" className="absolute right-3 top-3 bg-surface">Tamamlandı</Badge>}
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h2 className="font-display text-[34px] leading-[0.95] group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">{e.name}</h2>
                    <p className="mt-1 line-clamp-2 text-[15px] text-muted">{e.description}</p>
                    <div className="mt-auto space-y-1 pt-4 text-[14px] text-muted">
                      <div className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" aria-hidden /> {fmtDate(e.jamStart)}</div>
                      <div className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" aria-hidden /> {e.location}</div>
                      <div>{counts.get(e.id)} yayınlanmış oyun</div>
                    </div>
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </ul>
      )}
    </div>
  );
}
