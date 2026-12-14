import Link from "next/link";
import { Filter, ScrollText } from "lucide-react";
import { AUDIT_LABEL, auditTone } from "@/lib/audit-labels";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { fmtDateTime } from "@/lib/format";
import { Avatar, Badge, EmptyState, PageHeader, Pagination } from "@/components/ui";
import { CountUp } from "@/components/home/motion";

const PER = 30;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; entity?: string; sayfa?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const action = (sp.action ?? "").trim().slice(0, 60).toUpperCase();
  const entity = (sp.entity ?? "").trim().slice(0, 60);
  const where = { ...(action ? { action: { contains: action } } : {}), ...(entity ? { entity } : {}) };
  const [total, entities] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({ select: { entity: true }, distinct: ["entity"], orderBy: { entity: "asc" } }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / PER));
  const page = Math.min(pageCount, Math.max(1, Number(sp.sayfa) || 1));
  const logs = await db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER });
  const actorIds = [...new Set(logs.map((l) => l.actorId).filter((x): x is string => !!x))];
  const eventIds = [...new Set(logs.map((l) => l.eventId).filter((x): x is string => !!x))];
  const [actors, events] = await Promise.all([
    db.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } }),
    db.event.findMany({ where: { id: { in: eventIds } }, select: { id: true, name: true } }),
  ]);
  const an = new Map(actors.map((a) => [a.id, a.name])), en = new Map(events.map((e) => [e.id, e.name]));
  const href = (p: number) => `/panel/admin/denetim?${new URLSearchParams({ ...(action ? { action } : {}), ...(entity ? { entity } : {}), sayfa: String(p) })}`;

  return (
    <>
      <PageHeader eyebrow="Sistem yönetimi" title="Denetim kayıtları" description={`${total} kayıt. Kritik işlemler değiştirilemez şekilde burada tutulur.`} />
      <div className="grid items-start gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-4 lg:sticky lg:top-20">
          <section className="ink-panel p-6" aria-label="Kayıt özeti">
            <p className="ink-chip"><ScrollText className="h-3.5 w-3.5 text-[rgb(var(--coral))]" aria-hidden /> {action || entity ? "Filtrelenmiş" : "Tüm kayıtlar"}</p>
            <p className="big-num mt-4 text-[56px]"><CountUp value={total} duration={1000} /></p>
            <p className="ink-muted mt-1 font-mono text-[10.5px] uppercase tracking-[0.14em]">kayıt · sayfa {page} / {pageCount}</p>
          </section>
          <form method="get" role="search" className="card space-y-3 p-5">
            <p className="eyebrow flex items-center gap-1.5"><Filter className="h-3.5 w-3.5" aria-hidden /> Filtre</p>
            <div><label htmlFor="action" className="label">İşlem</label><input id="action" name="action" defaultValue={action} placeholder="örn. LOGIN" className="input" /></div>
            <div><label htmlFor="entity" className="label">Varlık</label>
              <select id="entity" name="entity" defaultValue={entity} className="input"><option value="">Tümü</option>{entities.map((e) => <option key={e.entity}>{e.entity}</option>)}</select></div>
            <div className="flex flex-wrap gap-2 pt-1"><button className="btn-primary">Filtrele</button>{(action || entity) && <Link href="/panel/admin/denetim" className="btn-ghost">Temizle</Link>}</div>
          </form>
        </aside>

        <section aria-labelledby="akis-baslik" className="min-w-0">
          <div className="sec-head"><span className="sec-no">01</span><h2 id="akis-baslik">Kayıt akışı</h2></div>
          {logs.length === 0 ? <EmptyState title="Kayıt bulunamadı" /> : (
            <ol className="tl">
              {logs.map((l, i) => {
                const tone = auditTone(l.action);
                return (
                  <li key={l.id} data-on={tone === "red" ? "" : undefined} style={{ ["--i" as string]: Math.min(i, 10) }}>
                    <p className="whitespace-nowrap font-mono text-[11px] text-muted">{fmtDateTime(l.createdAt)}</p>
                    <div className="tile tile-hover mt-1.5 !p-4">
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {l.actorId && an.get(l.actorId) ? <Avatar name={an.get(l.actorId)!} size={28} /> : <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 font-mono text-[10px] text-muted" aria-hidden>SYS</span>}
                          <span className="min-w-0 truncate font-medium">{l.actorId ? an.get(l.actorId) ?? <span className="font-mono text-xs text-muted">{l.actorId.slice(0, 8)}</span> : <span className="text-muted">Sistem</span>}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2"><Badge dot tone={tone}>{AUDIT_LABEL[l.action] ?? l.action}</Badge><code className="font-mono text-[10px] text-muted">{l.action}</code></div>
                      </div>
                      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 border-t border-border/70 pt-3 text-xs">
                        <div className="flex gap-2"><dt className="font-mono text-[10px] uppercase leading-4 tracking-wider text-muted">Varlık</dt><dd>{l.entity}{l.entityId && <span className="ml-1.5 font-mono text-muted">{l.entityId.slice(0, 10)}</span>}</dd></div>
                        <div className="flex gap-2"><dt className="font-mono text-[10px] uppercase leading-4 tracking-wider text-muted">Etkinlik</dt><dd>{l.eventId ? en.get(l.eventId) ?? "—" : "—"}</dd></div>
                      </dl>
                      {l.data && <p className="mt-2.5 break-all rounded-lg bg-surface-2/60 px-3 py-2 font-mono text-[11px] leading-relaxed text-muted">{l.data}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {pageCount > 1 && <div className="card mt-6 overflow-hidden [&>div]:border-t-0"><Pagination page={page} pageCount={pageCount} makeHref={href} /></div>}
        </section>
      </div>
    </>
  );
}
