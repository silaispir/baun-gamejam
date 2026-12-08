import Link from "next/link";
import { Bell, CheckCheck, ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { cn, Card, PageHeader, EmptyState, Pagination, Badge } from "@/components/ui";
import { ActionButton } from "@/components/ui/client";
import { markNotificationRead, markAllNotificationsRead } from "@/server/notifications";

export const dynamic = "force-dynamic";
const PER = 20;

export default async function Page({ searchParams }: { searchParams: Promise<{ sayfa?: string; filtre?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const page = Math.max(1, Number(sp.sayfa) || 1);
  const unreadOnly = sp.filtre === "okunmamis";
  const where = { userId: user.id, ...(unreadOnly ? { readAt: null } : {}) };
  const [total, unread, items] = await Promise.all([
    db.notification.count({ where }),
    db.notification.count({ where: { userId: user.id, readAt: null } }),
    db.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / PER));
  const href = (p: number) => `/panel/bildirimler?${unreadOnly ? "filtre=okunmamis&" : ""}sayfa=${p}`;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Hesap"
        title="Bildirimler"
        description={unread ? `${unread} okunmamış bildiriminiz var.` : "Tüm bildirimleri okudunuz."}
        actions={unread > 0 ? <ActionButton action={markAllNotificationsRead} className="btn-secondary btn-sm"><CheckCheck className="h-4 w-4" /> Hepsini okundu işaretle</ActionButton> : undefined}
      />
      <div className="mb-4 flex gap-2 text-sm">
        <Link href="/panel/bildirimler" className={cn("btn-sm", !unreadOnly ? "btn-primary" : "btn-secondary")}>Tümü</Link>
        <Link href="/panel/bildirimler?filtre=okunmamis" className={cn("btn-sm", unreadOnly ? "btn-primary" : "btn-secondary")}>Okunmamış</Link>
      </div>
      {items.length === 0 ? (
        <EmptyState title={unreadOnly ? "Okunmamış bildirim yok" : "Henüz bildirim yok"} description="Yeni gelişmelerde burada bilgilendirileceksiniz." icon={<Bell className="h-5 w-5" />} />
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {items.map((n) => (
              <li key={n.id} className={cn("flex flex-wrap items-start gap-3 px-5 py-4", !n.readAt && "bg-brand/5")}>
                <span aria-hidden className={cn("mt-2 h-2 w-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-brand")} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("text-sm", n.readAt ? "font-medium" : "font-semibold")}>{n.title}</span>
                    {!n.readAt && <Badge tone="brand">Yeni</Badge>}
                  </div>
                  <p className="mt-0.5 whitespace-pre-line text-sm text-muted">{n.body}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted">
                    <span>{fmtDateTime(n.createdAt)}</span>
                    {n.readAt && <span>Okundu: {fmtDateTime(n.readAt)}</span>}
                    {n.link?.startsWith("/") && <Link href={n.link} className="link inline-flex items-center gap-1">Aç <ExternalLink className="h-3 w-3" /></Link>}
                  </div>
                </div>
                {!n.readAt && <ActionButton action={markNotificationRead} fields={{ id: n.id }} className="btn-ghost btn-sm">Okundu</ActionButton>}
              </li>
            ))}
          </ul>
          <Pagination page={page} pageCount={pageCount} makeHref={href} />
        </Card>
      )}
    </div>
  );
}
