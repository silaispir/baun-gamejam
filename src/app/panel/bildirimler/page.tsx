import Link from "next/link";
import { Bell, BellRing, CheckCheck, ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { cn, PageHeader, EmptyState, Pagination, Badge } from "@/components/ui";
import { ActionButton } from "@/components/ui/client";
import { CountUp } from "@/components/home/motion";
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

  // Aynı güne ait bildirimler tek başlık altında toplanır (sıralama zaten yeni → eski)
  const days: { day: string; list: typeof items }[] = [];
  for (const n of items) {
    const day = fmtDate(n.createdAt);
    const last = days[days.length - 1];
    if (last && last.day === day) last.list.push(n); else days.push({ day, list: [n] });
  }
  const today = fmtDate(new Date());

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow="Hesap"
        title="Bildirimler"
        description={unread ? `${unread} okunmamış bildiriminiz var.` : "Tüm bildirimleri okudunuz."}
        actions={unread > 0 ? <ActionButton action={markAllNotificationsRead} className="btn-secondary btn-sm"><CheckCheck className="h-4 w-4" /> Hepsini okundu işaretle</ActionButton> : undefined}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[280px_1fr]">
        <aside className="grid gap-4 lg:sticky lg:top-6">
          <section className="ink-panel p-6" aria-label="Bildirim özeti">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-[rgb(var(--coral))] text-[rgb(var(--mark-ink))]">{unread > 0 ? <BellRing className="h-5 w-5" aria-hidden /> : <Bell className="h-5 w-5" aria-hidden />}</span>
            <p className="big-num mt-5 text-[64px]"><CountUp value={unread} duration={900} /></p>
            <p className="mt-2 font-mono text-[10.5px] uppercase tracking-[0.14em] ink-muted">Okunmamış</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="ink-chip">{unreadOnly ? "Okunmamış" : "Tümü"}: {total}</span>
              <span className="ink-chip">Sayfa {page} / {pageCount}</span>
            </div>
          </section>
          <div className="flex w-fit gap-1 rounded-full border border-fg/10 bg-surface p-1 text-sm">
            <Link href="/panel/bildirimler" aria-current={!unreadOnly ? "page" : undefined} className={cn("btn-sm", !unreadOnly ? "btn-primary" : "btn-ghost")}>Tümü</Link>
            <Link href="/panel/bildirimler?filtre=okunmamis" aria-current={unreadOnly ? "page" : undefined} className={cn("btn-sm", unreadOnly ? "btn-primary" : "btn-ghost")}>Okunmamış</Link>
          </div>
        </aside>

        <div className="min-w-0">
          {items.length === 0 ? (
            <EmptyState title={unreadOnly ? "Okunmamış bildirim yok" : "Henüz bildirim yok"} description="Yeni gelişmelerde burada bilgilendirileceksiniz." icon={<Bell className="h-5 w-5" />} />
          ) : (
            <div className="space-y-8">
              {days.map((g, gi) => (
                <section key={g.day} aria-label={g.day}>
                  <div className="sec-head"><span className="sec-no">{String(gi + 1).padStart(2, "0")}</span><h2>{g.day === today ? "Bugün" : g.day}</h2></div>
                  <ol className="tl">
                    {g.list.map((n, i) => (
                      <li key={n.id} data-on={n.readAt ? undefined : ""} style={{ ["--i" as string]: i }}>
                        <div className={cn("tile", !n.readAt && "border-[rgb(var(--coral)/0.5)] bg-[rgb(var(--coral)/0.07)]")}>
                          <div className="flex flex-wrap items-start gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={cn("font-display text-[16px] tracking-tight", n.readAt ? "font-medium" : "font-semibold")}>{n.title}</span>
                                {!n.readAt && <Badge tone="orange" dot>Yeni</Badge>}
                              </div>
                              <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-muted">{n.body}</p>
                              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted">
                                <span>{fmtDateTime(n.createdAt)}</span>
                                {n.readAt && <span>Okundu: {fmtDateTime(n.readAt)}</span>}
                                {n.link?.startsWith("/") && <Link href={n.link} className="link inline-flex items-center gap-1 font-sans text-xs">Aç <ExternalLink className="h-3 w-3" /></Link>}
                              </div>
                            </div>
                            {!n.readAt && <ActionButton action={markNotificationRead} fields={{ id: n.id }} className="btn-ghost btn-sm">Okundu</ActionButton>}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
              {pageCount > 1 && <div className="card overflow-hidden [&>div]:border-t-0"><Pagination page={page} pageCount={pageCount} makeHref={href} /></div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
