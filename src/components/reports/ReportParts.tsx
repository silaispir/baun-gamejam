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
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="rounded-xl bg-surface-2 p-3"><dt className="text-xs text-muted">{i.label}</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{i.value}</dd></div>
      ))}
    </dl>
  );
}
