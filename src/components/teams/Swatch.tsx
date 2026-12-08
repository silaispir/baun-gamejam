import { isHex } from "@/server/teams";

/** Yalnızca doğrulanmış #RRGGBB değeri stile yazılır. */
export function Swatch({ value, label }: { value: string; label?: string }) {
  if (!isHex(value)) return <span className="text-xs text-muted">geçersiz renk</span>;
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-2 py-1 pl-1 pr-3 text-xs">
      <span className="h-5 w-5 rounded-full border border-border" style={{ background: value }} aria-hidden />
      <span className="font-mono">{value.toLowerCase()}</span>
      {label && <span className="text-muted">{label}</span>}
    </span>
  );
}
