import { Heart, MessageCircle, Flag, EyeOff, Eye, Trash2, Globe, Lock, CheckCircle2 } from "lucide-react";
import { Badge, Avatar } from "@/components/ui";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/client";
import { fmtDateTime } from "@/lib/format";
import { toggleLike, addComment, deleteComment, reportPost, setPostStatus, resolveReports, deletePost } from "@/server/media";

export type MediaCardPost = {
  id: string; authorId: string; url: string | null; mediaType: string; caption: string; visibility: string; status: string; createdAt: Date;
  authorName: string; albumName: string | null; tags: { type: string; id: string; label: string }[];
  likeCount: number; liked: boolean; reported: boolean; openReports: string[];
  comments: { id: string; userId: string; name: string; body: string; createdAt: Date }[];
  commentCount: number;
};

export function MediaCard({ post: p, eventId, userId, isOrganizer }: { post: MediaCardPost; eventId: string; userId: string; isOrganizer: boolean }) {
  const f = { eventId, postId: p.id };
  return (
    <article className="card flex flex-col overflow-hidden" aria-label={p.caption || "Medya gönderisi"}>
      <div className="relative aspect-square bg-surface-2">
        {p.url && (p.mediaType === "VIDEO" ? (
          <video src={p.url} controls preload="metadata" playsInline className="h-full w-full object-cover" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.url} alt={p.caption || "Paylaşılan fotoğraf"} loading="lazy" decoding="async" className="h-full w-full object-cover" />
        ))}
        <div className="absolute left-2 top-2 flex gap-1.5">
          {p.status === "HIDDEN" && <Badge tone="red"><EyeOff className="h-3 w-3" /> Gizli</Badge>}
          <Badge tone="gray" className="bg-surface/90 backdrop-blur">{p.visibility === "PUBLIC" ? <><Globe className="h-3 w-3" /> Herkese açık</> : <><Lock className="h-3 w-3" /> Etkinlik</>}</Badge>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-center gap-2.5">
          <Avatar name={p.authorName} size={30} />
          <div className="min-w-0 text-sm"><div className="truncate font-medium">{p.authorName}</div><div className="text-xs text-muted">{fmtDateTime(p.createdAt)}{p.albumName ? ` • ${p.albumName}` : ""}</div></div>
        </div>
        {p.caption && <p className="whitespace-pre-line text-sm">{p.caption}</p>}
        {p.tags.length > 0 && <div className="flex flex-wrap gap-1.5">{p.tags.map((t) => <Badge key={`${t.type}${t.id}`} tone={t.type === "team" ? "orange" : "brand"}>{t.type === "team" ? "Takım: " : "@"}{t.label}</Badge>)}</div>}

        <div className="flex flex-wrap items-center gap-2">
          <ActionButton action={toggleLike} fields={f} className={p.liked ? "btn-primary btn-sm" : "btn-secondary btn-sm"}><Heart className={p.liked ? "h-3.5 w-3.5 fill-current" : "h-3.5 w-3.5"} /> {p.likeCount}</ActionButton>
          <span className="inline-flex items-center gap-1 text-xs text-muted"><MessageCircle className="h-3.5 w-3.5" /> {p.commentCount}</span>
          <div className="ml-auto flex items-center gap-1">
            {!p.reported ? (
              <details className="relative">
                <summary className="btn-ghost btn-sm cursor-pointer list-none" aria-label="Uygunsuz içerik bildir"><Flag className="h-3.5 w-3.5" /></summary>
                <div className="absolute right-0 z-10 mt-1 w-64 rounded-xl border border-border bg-surface p-3 shadow-pop">
                  <ActionForm action={reportPost} className="space-y-2" confirm="Bu gönderi uygunsuz içerik olarak bildirilsin mi?">
                    <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="postId" value={p.id} />
                    <label className="label" htmlFor={`r-${p.id}`}>Bildirim gerekçesi</label>
                    <textarea id={`r-${p.id}`} name="reason" className="input min-h-[60px]" required minLength={3} maxLength={300} />
                    <SubmitButton className="btn-danger btn-sm">Bildir</SubmitButton>
                  </ActionForm>
                </div>
              </details>
            ) : <span className="text-xs text-muted" title="Bu gönderiyi bildirdiniz"><Flag className="inline h-3.5 w-3.5" /> Bildirildi</span>}
            {p.authorId === userId && !isOrganizer && <ActionButton action={deletePost} fields={f} className="btn-ghost btn-sm text-danger" confirm="Gönderiniz silinsin mi?"><Trash2 className="h-3.5 w-3.5" /></ActionButton>}
          </div>
        </div>

        {p.comments.length > 0 && (
          <ul className="space-y-1.5 border-t border-border pt-3 text-sm">
            {p.comments.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-2">
                <span><span className="font-medium">{c.name}</span> <span className="text-muted">{c.body}</span></span>
                {(c.userId === userId || isOrganizer) && <ActionButton action={deleteComment} fields={{ eventId, id: c.id }} className="btn-ghost btn-sm !px-1.5 text-muted" confirm="Yorum silinsin mi?"><Trash2 className="h-3 w-3" /></ActionButton>}
              </li>
            ))}
            {p.commentCount > p.comments.length && <li className="text-xs text-muted">Son {p.comments.length} yorum gösteriliyor.</li>}
          </ul>
        )}
        <ActionForm action={addComment} resetOnSuccess showSuccess={false} className="mt-auto">
          <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="postId" value={p.id} />
          <div className="flex gap-2">
            <label htmlFor={`c-${p.id}`} className="sr-only">Yorum yaz</label>
            <input id={`c-${p.id}`} name="body" className="input" placeholder="Yorum yaz…" required maxLength={500} />
            <SubmitButton className="btn-secondary btn-sm">Gönder</SubmitButton>
          </div>
        </ActionForm>

        {isOrganizer && (
          <div className="space-y-2 rounded-xl border border-dashed border-border bg-surface-2/50 p-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted">Moderasyon</div>
            {p.openReports.length > 0 && (
              <div className="rounded-lg border border-danger/25 bg-danger/10 p-2 text-xs text-danger">
                <div className="font-semibold">{p.openReports.length} açık rapor</div>
                <ul className="mt-1 list-inside list-disc">{p.openReports.slice(0, 5).map((r, i) => <li key={i}>{r}</li>)}</ul>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {p.status === "VISIBLE"
                ? <ActionButton action={setPostStatus} fields={{ ...f, status: "HIDDEN" }} confirm="Gönderi gizlensin mi?"><EyeOff className="h-3.5 w-3.5" /> Gizle</ActionButton>
                : <ActionButton action={setPostStatus} fields={{ ...f, status: "VISIBLE" }}><Eye className="h-3.5 w-3.5" /> Göster</ActionButton>}
              {p.openReports.length > 0 && <ActionButton action={resolveReports} fields={f}><CheckCircle2 className="h-3.5 w-3.5" /> Raporları çöz</ActionButton>}
              <ActionButton action={deletePost} fields={f} className="btn-danger btn-sm" confirm="Gönderi kalıcı olarak silinsin mi? Bu işlem geri alınamaz."><Trash2 className="h-3.5 w-3.5" /> Sil</ActionButton>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
