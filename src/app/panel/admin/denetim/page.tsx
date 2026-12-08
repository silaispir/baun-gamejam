import Link from "next/link";
import { AUDIT_LABEL, auditTone } from "@/lib/audit-labels";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/authz";
import { fmtDateTime } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader, Pagination, TableWrap } from "@/components/ui";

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
      <form method="get" role="search" className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <div><label htmlFor="action" className="label">İşlem</label><input id="action" name="action" defaultValue={action} placeholder="örn. LOGIN" className="input" /></div>
        <div><label htmlFor="entity" className="label">Varlık</label>
          <select id="entity" name="entity" defaultValue={entity} className="input"><option value="">Tümü</option>{entities.map((e) => <option key={e.entity}>{e.entity}</option>)}</select></div>
        <button className="btn-primary">Filtrele</button>{(action || entity) && <Link href="/panel/admin/denetim" className="btn-ghost">Temizle</Link>}
      </form>
      <Card>
        {logs.length === 0 ? <div className="p-5"><EmptyState title="Kayıt bulunamadı" /></div> : (
          <TableWrap>
            <table className="table">
              <thead><tr><th>Zaman</th><th>Kullanıcı</th><th>İşlem</th><th>Varlık</th><th>Etkinlik</th><th>Ayrıntı</th></tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(l.createdAt)}</td>
                    <td>{l.actorId ? an.get(l.actorId) ?? <span className="font-mono text-xs text-muted">{l.actorId.slice(0, 8)}</span> : <span className="text-muted">Sistem</span>}</td>
                    <td><Badge tone={auditTone(l.action)}>{AUDIT_LABEL[l.action] ?? l.action}</Badge><code className="mt-1 block font-mono text-[10px] text-muted">{l.action}</code></td>
                    <td className="text-xs">{l.entity}{l.entityId && <span className="block font-mono text-muted">{l.entityId.slice(0, 10)}</span>}</td>
                    <td className="text-xs">{l.eventId ? en.get(l.eventId) ?? "—" : "—"}</td>
                    <td className="max-w-[260px] break-all font-mono text-[11px] text-muted">{l.data ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
        <Pagination page={page} pageCount={pageCount} makeHref={href} />
      </Card>
    </>
  );
}
