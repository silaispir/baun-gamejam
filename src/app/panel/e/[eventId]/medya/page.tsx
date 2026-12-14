import Link from "next/link";
import { Images, FolderPlus, Pencil, Trash2, Flag, Tv } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Card, PageHeader, EmptyState, Pagination, Badge, Field, cn } from "@/components/ui";
import { CountUp } from "@/components/home/motion";
import { ActionForm, ActionButton, SubmitButton } from "@/components/ui/client";
import { UploadForm } from "@/components/media/UploadForm";
import { MediaCard, type MediaCardPost } from "@/components/media/MediaCard";
import { createAlbum, renameAlbum, deleteAlbum } from "@/server/media";

export const dynamic = "force-dynamic";
const PER = 12;

type SP = { album?: string; from?: string; to?: string; sayfa?: string; rapor?: string };

export default async function Page({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<SP> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  const ctx = await eventPage(eventId, ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY", "PARTICIPANT"]);
  const isOrg = ctx.is("ORGANIZER");
  const page = Math.max(1, Number(sp.sayfa) || 1);

  const albums = await db.album.findMany({ where: { eventId }, orderBy: { name: "asc" }, include: { _count: { select: { posts: true } } } });
  const albumIds = new Set(albums.map((a) => a.id));
  const albumFilter = sp.album && (sp.album === "none" || albumIds.has(sp.album)) ? sp.album : undefined;
  const dateOk = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);
  const from = dateOk(sp.from), to = dateOk(sp.to);
  const onlyReported = isOrg && sp.rapor === "1";

  const where = {
    eventId,
    ...(isOrg ? {} : { status: "VISIBLE" }),
    ...(albumFilter ? { albumId: albumFilter === "none" ? null : albumFilter } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: new Date(`${from}T00:00:00+03:00`) } : {}), ...(to ? { lt: new Date(new Date(`${to}T00:00:00+03:00`).getTime() + 864e5) } : {}) } } : {}),
    ...(onlyReported ? { reports: { some: { resolved: false } } } : {}),
  };

  const [total, openReportPosts, rows, members, teams] = await Promise.all([
    db.mediaPost.count({ where }),
    isOrg ? db.mediaPost.count({ where: { eventId, reports: { some: { resolved: false } } } }) : Promise.resolve(0),
    db.mediaPost.findMany({
      where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER,
      include: {
        album: { select: { name: true } },
        _count: { select: { likes: true, comments: true } },
        likes: { where: { userId: ctx.user.id }, select: { id: true } },
        reports: { select: { userId: true, reason: true, resolved: true } },
        comments: { orderBy: { createdAt: "desc" }, take: 5 },
      },
    }),
    db.eventRole.findMany({ where: { eventId, active: true }, select: { user: { select: { id: true, name: true } } } }),
    db.team.findMany({ where: { eventId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const userMap = new Map<string, string>();
  for (const m of members) userMap.set(m.user.id, m.user.name);
  const needIds = new Set<string>();
  for (const r of rows) { needIds.add(r.authorId); r.comments.forEach((c) => needIds.add(c.userId)); }
  const missing = [...needIds].filter((i) => !userMap.has(i));
  if (missing.length) for (const u of await db.user.findMany({ where: { id: { in: missing } }, select: { id: true, name: true } })) userMap.set(u.id, u.name);
  const uniqUsers = [...userMap.entries()].filter(([id]) => members.some((m) => m.user.id === id)).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "tr"));

  const posts: MediaCardPost[] = rows.map((r) => {
    let tags: MediaCardPost["tags"] = [];
    try { const t = JSON.parse(r.tags); if (Array.isArray(t)) tags = t.filter((x) => x && typeof x.label === "string").slice(0, 20); } catch { /* bozuk etiket */ }
    return {
      id: r.id, authorId: r.authorId, url: r.url, mediaType: r.mediaType, caption: r.caption, visibility: r.visibility, status: r.status, createdAt: r.createdAt,
      authorName: userMap.get(r.authorId) ?? "Kullanıcı", albumName: r.album?.name ?? null, tags,
      likeCount: r._count.likes, liked: r.likes.length > 0, reported: r.reports.some((x) => x.userId === ctx.user.id),
      openReports: isOrg ? r.reports.filter((x) => !x.resolved).map((x) => x.reason) : [],
      commentCount: r._count.comments,
      comments: [...r.comments].reverse().map((c) => ({ id: c.id, userId: c.userId, name: userMap.get(c.userId) ?? "Kullanıcı", body: c.body, createdAt: c.createdAt })),
    };
  });

  const q = (over: Partial<SP>) => {
    const m = { album: albumFilter, from, to, rapor: onlyReported ? "1" : undefined, ...over };
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(m)) if (v) u.set(k, String(v));
    const s = u.toString();
    return `/panel/e/${eventId}/medya${s ? `?${s}` : ""}`;
  };
  const pageCount = Math.max(1, Math.ceil(total / PER));
  const archived = ctx.event.status === "ARCHIVED";

  const label = "ink-muted font-mono text-[10.5px] uppercase tracking-[0.14em]";
  const filtered = !!(albumFilter || from || to);

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Etkinlik" title="Medya" description="Etkinlikten fotoğraf ve videoları paylaşın, beğenin ve yorumlayın."
        actions={<Link href={`/etkinlik/${ctx.event.slug}/duvar`} target="_blank" className="btn-secondary btn-sm"><Tv className="h-4 w-4" /> Canlı duvar</Link>} />

      <div className={cn("!mt-0 grid items-stretch gap-5", !archived && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]")}>
        {/* Özet */}
        <section className="ink-panel flex flex-col justify-between gap-8 p-6 sm:p-8" aria-label="Medya özeti">
          <div>
            <p className={`${label} flex items-center gap-2`}><Images className="h-3.5 w-3.5" aria-hidden />{filtered || onlyReported ? "Filtreye uyan paylaşım" : "Paylaşım"}</p>
            <p className="big-num mt-3 text-[72px] sm:text-[88px]"><CountUp value={total} duration={1200} /></p>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-4">
            <div className="ink-stat"><dd className="big-num text-[30px]"><CountUp value={albums.length} duration={1000} /></dd><dt className={`${label} mt-1.5`}>Albüm</dt></div>
            {isOrg && <div className="ink-stat"><dd className={cn("big-num text-[30px]", openReportPosts > 0 && "text-[rgb(var(--coral))]")}><CountUp value={openReportPosts} duration={1000} /></dd><dt className={`${label} mt-1.5`}>Açık bildirim</dt></div>}
          </dl>
        </section>

        {!archived && (
          <section className="card p-5 sm:p-6" aria-labelledby="yeni-paylasim-baslik">
            <div className="mb-5 flex items-center gap-3">
              <span className="kit-ico h-10 w-10"><Images className="h-4 w-4" aria-hidden /></span>
              <h2 id="yeni-paylasim-baslik" className="font-display text-[19px] font-semibold tracking-tight">Yeni paylaşım</h2>
            </div>
            <UploadForm eventId={eventId} albums={albums.map((a) => ({ id: a.id, name: a.name }))} users={uniqUsers} teams={teams} />
          </section>
        )}
      </div>

      <section aria-labelledby="galeri-baslik">
        <div className="sec-head"><span className="sec-no">01</span><h2 id="galeri-baslik">Galeri</h2></div>

        {/* Filtre çubuğu */}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-[22px] border border-fg/10 bg-surface p-4">
          <form method="get" className="flex flex-wrap items-end gap-3 [&_.input]:!rounded-full [&_.label]:text-xs [&_.label]:text-muted" aria-label="Medya filtresi">
            <Field label="Albüm" htmlFor="f-alb">
              <select id="f-alb" name="album" className="input" defaultValue={albumFilter ?? ""}>
                <option value="">Tümü</option><option value="none">Albümsüz</option>
                {albums.map((a) => <option key={a.id} value={a.id}>{a.name} ({a._count.posts})</option>)}
              </select>
            </Field>
            <Field label="Başlangıç" htmlFor="f-from"><input id="f-from" type="date" name="from" defaultValue={from} className="input" /></Field>
            <Field label="Bitiş" htmlFor="f-to"><input id="f-to" type="date" name="to" defaultValue={to} className="input" /></Field>
            {onlyReported && <input type="hidden" name="rapor" value="1" />}
            <button className="btn-primary" type="submit">Filtrele</button>
            {filtered && <Link className="btn-ghost" href={q({ album: undefined, from: undefined, to: undefined })}>Temizle</Link>}
          </form>
          {isOrg && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Link href={q({ rapor: onlyReported ? undefined : "1" })} className={cn("btn-sm", onlyReported ? "btn-primary" : "btn-secondary")}><Flag className="h-3.5 w-3.5" /> Bildirilenler {openReportPosts > 0 && <Badge tone="red">{openReportPosts}</Badge>}</Link>
            </div>
          )}
        </div>

        {posts.length === 0 ? (
          <EmptyState title="Gösterilecek paylaşım yok" description={albumFilter || from || to || onlyReported ? "Filtreyi değiştirmeyi deneyin." : "İlk fotoğrafı ya da videoyu siz paylaşın."} icon={<Images className="h-5 w-5" />} />
        ) : (
          <>
            <div className="stagger gap-5 sm:columns-2 xl:columns-3">
              {posts.map((p, i) => (
                <div key={p.id} className="mb-5 break-inside-avoid" style={{ ["--i" as string]: Math.min(i, 11) }}>
                  <div className="lift rounded-2xl"><MediaCard post={p} eventId={eventId} userId={ctx.user.id} isOrganizer={isOrg} /></div>
                </div>
              ))}
            </div>
            <Card className="mt-2"><Pagination page={page} pageCount={pageCount} makeHref={(n) => q({ sayfa: String(n) })} /></Card>
          </>
        )}
      </section>

      {isOrg && (
        <section aria-labelledby="album-baslik">
          <div className="sec-head"><span className="sec-no">02</span><h2 id="album-baslik">Albümler</h2></div>
          <p className="-mt-1 mb-5 flex items-start gap-2.5 text-sm text-muted"><FolderPlus className="mt-0.5 h-4 w-4 shrink-0 text-[rgb(var(--coral-text))]" aria-hidden />Gönderileri düzenlemek için albüm oluşturun. Albüm silinirse gönderiler korunur.</p>
          <div className="grid items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
            <ActionForm action={createAlbum} resetOnSuccess className="card flex flex-wrap items-end gap-3 p-5">
              <input type="hidden" name="eventId" value={eventId} />
              <Field label="Yeni albüm adı" htmlFor="al-new" className="min-w-[200px] flex-1"><input id="al-new" name="name" className="input" required minLength={2} maxLength={60} /></Field>
              <SubmitButton>Albüm ekle</SubmitButton>
            </ActionForm>
            {albums.length === 0 ? <p className="card p-5 text-sm text-muted">Henüz albüm yok.</p> : (
              <ul className="stagger grid gap-2.5">
                {albums.map((a, i) => (
                  <li key={a.id} className="tile flex flex-wrap items-center gap-3 !py-3" style={{ ["--i" as string]: Math.min(i, 8) }}>
                    <ActionForm action={renameAlbum} showSuccess={false} className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="id" value={a.id} />
                      <label className="sr-only" htmlFor={`al-${a.id}`}>Albüm adı</label>
                      <input id={`al-${a.id}`} name="name" defaultValue={a.name} className="input max-w-xs" required minLength={2} maxLength={60} />
                      <SubmitButton className="btn-secondary btn-sm"><Pencil className="h-3.5 w-3.5" /> Kaydet</SubmitButton>
                      <Badge>{a._count.posts} gönderi</Badge>
                    </ActionForm>
                    <ActionButton action={deleteAlbum} fields={{ eventId, id: a.id }} className="btn-danger btn-sm" confirm={`"${a.name}" albümü silinsin mi? Gönderiler silinmez.`}><Trash2 className="h-3.5 w-3.5" /> Sil</ActionButton>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
