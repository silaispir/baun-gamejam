import Link from "next/link";
import { clsx } from "clsx";
import type { ReactNode, ComponentProps } from "react";
import { Inbox } from "lucide-react";
import { CountUp } from "@/components/home/motion";

export const cn = clsx;

export function Card({ className, children, ...p }: ComponentProps<"div">) {
  return <div className={cn("card", className)} {...p}>{children}</div>;
}
export function CardHeader({ title, description, action, icon }: { title: ReactNode; description?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card-head flex flex-wrap items-start justify-between gap-3 border-b-2 border-border px-5 py-4">
      <div className="flex min-w-0 items-start gap-3">
        {icon && <div className="kit-ico mt-0.5 h-9 w-9 [&_svg]:h-4 [&_svg]:w-4">{icon}</div>}
        <div className="min-w-0">
          <h3 className="font-display text-[26px] leading-none">{title}</h3>
          {description && <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}
export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("p-5", className)}>{children}</div>;
}

/** Sayfa başlığı: büyük piksel başlık, altında tek cümle açıklama. */
export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="page-title font-display text-[44px] sm:text-[60px]">{title}</h1>
        {eyebrow && <p className="mt-2 text-[16px] font-semibold">{eyebrow}</p>}
        {description && <div className="mt-3 max-w-[68ch] text-[16px] leading-relaxed text-muted">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const tones = {
  gray: "bg-surface-2 text-muted border-border [--dot:rgb(var(--muted))]",
  brand: "bg-brand/[0.07] text-brand border-brand/35 [--dot:rgb(var(--brand))]",
  green: "bg-success/[0.08] text-success border-success/35 [--dot:rgb(var(--success))]",
  yellow: "bg-warning/[0.08] text-warning border-warning/35 [--dot:rgb(var(--warning))]",
  red: "bg-danger/[0.07] text-danger border-danger/35 [--dot:rgb(var(--danger))]",
  orange: "bg-accent/[0.08] text-accent border-accent/35 [--dot:rgb(var(--accent))]",
} as const;
export type Tone = keyof typeof tones;
export function Badge({ tone = "gray", children, className, dot = false }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap border px-2 py-0.5 text-[13px] font-medium", tones[tone], className)}>
      {dot && <span className="h-2 w-2 bg-[var(--dot)]" aria-hidden />}
      {children}
    </span>
  );
}

export const STATUS_TONE: Record<string, Tone> = {
  DRAFT: "gray", PUBLISHED: "green", ARCHIVED: "brand",
  SUBMITTED: "yellow", ACCEPTED: "green", WAITLIST: "orange", REJECTED: "red", WITHDRAWN: "gray",
  PENDING: "yellow", CONFIRMED: "green", DECLINED: "red", EXPIRED: "gray",
  APPROVED: "brand", PAID: "green", SENT: "green", FAILED: "red",
  PRESENT: "green", LATE: "yellow", EXCUSED: "brand", ABSENT: "red",
  OPEN: "yellow", IN_PROGRESS: "brand", RESOLVED: "green", TODO: "gray", DOING: "brand", DONE: "green",
  VISIBLE: "green", HIDDEN: "red",
};
export function StatusBadge({ status, labels }: { status: string; labels: Record<string, string> }) {
  return <Badge dot tone={STATUS_TONE[status] ?? "gray"}>{labels[status] ?? status}</Badge>;
}

/** Gösterge kartı: etiket, büyük piksel sayı, kısa not. */
export function Stat({ label, value, hint, icon, tone = "brand" }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: "brand" | "accent" | "success" | "danger" }) {
  const t = { brand: "kit-ico", accent: "kit-ico", success: "kit-ico kit-ico-success", danger: "kit-ico kit-ico-danger" }[tone];
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="text-[15px] font-medium leading-snug">{label}</span>
        {icon && <span className={cn("h-8 w-8 [&_svg]:h-4 [&_svg]:w-4", t)}>{icon}</span>}
      </div>
      <div className="mt-2 break-words font-display text-[clamp(38px,3.6vw,54px)] leading-[0.9]">{typeof value === "number" ? <CountUp value={value} duration={900} /> : value}</div>
      {hint && <div className="mt-2 text-[13.5px] text-muted">{hint}</div>}
    </div>
  );
}

export function EmptyState({ title, description, action, icon }: { title: string; description?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="empty-state flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="kit-ico mb-5 h-14 w-14 [&_svg]:h-6 [&_svg]:w-6">{icon ?? <Inbox className="h-5 w-5" />}</div>
      <h3 className="font-display text-[30px] leading-none">{title}</h3>
      {description && <p className="mt-2.5 max-w-md text-[15px] leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Field({ label, htmlFor, hint, error, required, children, className }: { label: string; htmlFor?: string; hint?: ReactNode; error?: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="label">
        {label} {required && <span className="text-danger" aria-hidden>*</span>}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p className="mt-1 text-xs text-danger" role="alert">{error}</p>}
    </div>
  );
}

export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>;
}

export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <nav className="-mt-2 mb-7 flex max-w-full gap-1 overflow-x-auto overflow-y-hidden border-b-4 border-night dark:border-border" aria-label="Sekmeler">
      {items.map((i) => (
        <Link key={i.key} href={i.href} aria-current={i.key === active ? "page" : undefined}
          className={cn("whitespace-nowrap px-4 py-2.5 text-[15px] font-semibold -outline-offset-4", i.key === active ? "bg-lamp text-night" : "text-muted hover:bg-surface-2 hover:text-fg")}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function Pagination({ page, pageCount, makeHref }: { page: number; pageCount: number; makeHref: (p: number) => string }) {
  if (pageCount <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm">
      <span className="text-muted">Sayfa {page} / {pageCount}</span>
      <div className="flex gap-2">
        {page > 1 ? <Link className="btn-secondary btn-sm" href={makeHref(page - 1)}>Önceki</Link> : <span className="btn-secondary btn-sm opacity-40">Önceki</span>}
        {page < pageCount ? <Link className="btn-secondary btn-sm" href={makeHref(page + 1)}>Sonraki</Link> : <span className="btn-secondary btn-sm opacity-40">Sonraki</span>}
      </div>
    </div>
  );
}

// Beyaz yazıyla en az 4.5:1 kontrast
const AVATAR_BG = ["#b4422e", "#207452", "#925808", "#3a49a8", "#53609c", "#7a4bb0", "#a83a6a"];
export function Avatar({ name, src, size = 36 }: { name: string; src?: string | null; size?: number }) {
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toLocaleUpperCase("tr-TR")).join("");
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={size} height={size} className=" object-cover" style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden className="grid shrink-0 place-items-center font-semibold text-white" style={{ width: size, height: size, fontSize: size * 0.36, background: AVATAR_BG[ini.charCodeAt(0) % AVATAR_BG.length] }}>{ini}</span>
  );
}

export function ProgressBar({ value, tone = "brand" }: { value: number; tone?: "brand" | "success" | "danger" | "warning" }) {
  const c = { brand: "bg-brand", success: "bg-success", danger: "bg-danger", warning: "bg-warning" }[tone];
  return (
    <div className="h-2.5 w-full overflow-hidden bg-surface-2" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("bar-fill h-full transition-all", c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

/** Basit, bağımlılıksız yatay bar grafik (sunucu bileşeni). */
export function BarChart({ data, format = (n: number) => String(n) }: { data: { label: string; value: number }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return <p className="text-sm text-muted">Veri yok.</p>;
  return (
    <ul className="space-y-2.5">
      {data.map((d, i) => (
        <li key={d.label} className="grid grid-cols-[minmax(90px,38%)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-muted" title={d.label}>{d.label}</span>
          <div className="h-4 overflow-hidden bg-surface-2"><div className="bar-fill h-full bg-brand" style={{ width: `${(d.value / max) * 100}%`, animationDelay: `${150 + i * 70}ms` }} /></div>
          <span className="w-16 text-right font-medium tabular-nums">{format(d.value)}</span>
        </li>
      ))}
    </ul>
  );
}

export function DonutChart({ data }: { data: { label: string; value: number; color: string }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  let acc = 0;
  const r = 40, c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-6">
      <svg viewBox="0 0 100 100" className=" h-32 w-32 -rotate-90" role="img" aria-label="Dağılım grafiği">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgb(var(--surface-2))" strokeWidth="14" />
        {total > 0 && data.map((d) => {
          const len = (d.value / total) * c;
          const el = <circle key={d.label} cx="50" cy="50" r={r} fill="none" stroke={d.color} strokeWidth="14" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-acc} />;
          acc += len;
          return el;
        })}
      </svg>
      <ul className="space-y-1.5 text-sm">
        {data.map((d) => (
          <li key={d.label} className="flex items-center gap-2"><span className="h-2.5 w-2.5" style={{ background: d.color }} />{d.label}<span className="ml-auto pl-4 font-semibold tabular-nums">{d.value}</span></li>
        ))}
      </ul>
    </div>
  );
}
