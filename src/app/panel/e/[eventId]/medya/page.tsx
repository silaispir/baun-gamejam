import Link from "next/link";
import { Images, FolderPlus, Pencil, Trash2, Flag, Tv } from "lucide-react";
import { eventPage } from "@/lib/event-context";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, EmptyState, Pagination, Badge, Field, cn } from "@/components/ui";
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

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Etkinlik" title="Medya" description="Etkinlikten fotoğraf ve videoları paylaşın, beğenin ve yorumlayın."
        actions={<Link href={`/etkinlik/${ctx.event.slug}/duvar`} target="_blank" className="btn-secondary btn-sm"><Tv className="h-4 w-4" /> Canlı duvar</Link>} />

      {!archived && (
        <Card>
          <CardHeader icon={<Images className="h-4 w-4" />} title="Yeni paylaşım" />
          <CardBody><UploadForm eventId={eventId} albums={albums.map((a) => ({ id: a.id, name: a.name }))} users={uniqUsers} teams={teams} /></CardBody>
        </Card>
      )}

      <Card>
        <CardBody>
          <form method="get" className="flex flex-wrap items-end gap-3" aria-label="Medya filtresi">
            <Field label="Albüm" htmlFor="f-alb">
              <select id="f-alb" name="album" className="input" defaultValue={albumFilter ?? ""}>
                <option value="">Tümü</option><option value="none">Albümsüz</option>
                {albums.map((a) => <option key={a.id} value={a.id}>{a.name} ({a._count.posts})</option>)}
              </select>
            </Field>
            <Field label="Başlangıç" htmlFor="f-from"><input id="f-from" type="date" name="from" defaultValue={from} className="input" /></Field>
            <Field label="Bitiş" htmlFor="f-to"><input id="f-to" type="date" name="to" defaultValue={to} className="input" /></Field>
            {onlyReported && <input type="hidden" name="rapor" value="1" />}
            <button className="btn-primary btn-sm" type="submit">Filtrele</button>
            {(albumFilter || from || to) && <Link className="btn-ghost btn-sm" href={q({ album: undefined, from: undefined, to: undefined })}>Temizle</Link>}
          </form>
          {isOrg && (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <Link href={q({ rapor: onlyReported ? undefined : "1" })} className={cn("btn-sm", onlyReported ? "btn-primary" : "btn-secondary")}><Flag className="h-3.5 w-3.5" /> Bildirilenler {openReportPosts > 0 && <Badge tone="red">{openReportPosts}</Badge>}</Link>
            </div>
          )}
        </CardBody>
      </Card>

      {posts.length === 0 ? (
        <EmptyState title="Gösterilecek paylaşım yok" description={albumFilter || from || to || onlyReported ? "Filtreyi değiştirmeyi deneyin." : "İlk fotoğrafı ya da videoyu siz paylaşın."} icon={<Images className="h-5 w-5" />} />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {posts.map((p) => <MediaCard key={p.id} post={p} eventId={eventId} userId={ctx.user.id} isOrganizer={isOrg} />)}
          </div>
          <Card><Pagination page={page} pageCount={pageCount} makeHref={(n) => q({ sayfa: String(n) })} /></Card>
        </>
      )}

      {isOrg && (
        <Card>
          <CardHeader icon={<FolderPlus className="h-4 w-4" />} title="Albümler" description="Gönderileri düzenlemek için albüm oluşturun. Albüm silinirse gönderiler korunur." />
          <CardBody className="space-y-4">
            <ActionForm action={createAlbum} resetOnSuccess className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="eventId" value={eventId} />
              <Field label="Yeni albüm adı" htmlFor="al-new" className="min-w-[220px] flex-1"><input id="al-new" name="name" className="input" required minLength={2} maxLength={60} /></Field>
              <SubmitButton>Albüm ekle</SubmitButton>
            </ActionForm>
            {albums.length === 0 ? <p className="text-sm text-muted">Henüz albüm yok.</p> : (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {albums.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-3 p-3">
                    <ActionForm action={renameAlbum} showSuccess={false} className="flex flex-1 flex-wrap items-center gap-2">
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
          </CardBody>
        </Card>
      )}
    </div>
  );
}
