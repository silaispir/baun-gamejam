import type { ReactNode } from "react";
import { Card, CardHeader, CardBody, TableWrap } from "@/components/ui";

export function Section({ title, description, icon, children }: { title: string; description?: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} description={description} icon={icon} />
      <CardBody>{children}</CardBody>
    </Card>
  );
}

export function MiniTable({ head, rows, empty = "Veri yok." }: { head: string[]; rows: ReactNode[][]; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <TableWrap>
      <table className="table">
        <thead><tr>{head.map((h, i) => <th key={i} className={i > 0 ? "text-right" : ""}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j > 0 ? "text-right tabular-nums" : ""}>{c}</td>)}</tr>)}</tbody>
      </table>
    </TableWrap>
  );
}

export function KeyVal({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="stagger grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-3">
      {items.map((i) => (
        <div key={i.label} className="rounded-2xl border border-fg/10 bg-surface-2/50 p-3.5"><dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">{i.label}</dt><dd className="big-num mt-2 break-words text-[22px]">{i.value}</dd></div>
      ))}
    </dl>
  );
}
