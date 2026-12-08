import Link from "next/link";
import { CalendarClock, Clock, MapPin, Users } from "lucide-react";
import { Badge, EmptyState } from "@/components/ui";
import { fmtTime, fmtMinutes } from "@/lib/format";
import { istanbulDayKey } from "@/server/training";

export type ScheduleItem = { id: string; title: string; location: string; startsAt: Date; plannedMinutes: number; done: boolean; mine: boolean; staffNames: string[] };

const dayLabel = (key: string) => new Date(`${key}T12:00:00+03:00`).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul", weekday: "long", day: "numeric", month: "long" });

function weekStart(key: string) {
  const d = new Date(`${key}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}
const weekLabel = (ws: string) => {
  const a = new Date(`${ws}T12:00:00+03:00`), b = new Date(a.getTime() + 6 * 864e5);
  const f = (d: Date) => d.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long" });
  return `${f(a)} – ${f(b)}`;
};

export function ScheduleCard({ s, href }: { s: ScheduleItem; href: string }) {
  return (
    <Link href={href} className="block rounded-xl border border-border bg-surface p-3 transition hover:border-brand/50 hover:shadow">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-brand">
        <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{fmtTime(s.startsAt)}</span>
        <span className="text-muted">{fmtMinutes(s.plannedMinutes)}</span>
      </div>
      <div className="mt-1 font-semibold leading-snug">{s.title}</div>
      <div className="mt-1 flex items-center gap-1 text-xs text-muted"><MapPin className="h-3.5 w-3.5 shrink-0" />{s.location}</div>
      {s.staffNames.length > 0 && <div className="mt-1 flex items-start gap-1 text-xs text-muted"><Users className="mt-0.5 h-3.5 w-3.5 shrink-0" />{s.staffNames.join(", ")}</div>}
      {(s.mine || s.done) && <div className="mt-2 flex gap-1">{s.mine && <Badge tone="brand">Görevim</Badge>}{s.done && <Badge tone="green">Tamamlandı</Badge>}</div>}
    </Link>
  );
}

/** Haftalara ve günlere göre gruplanmış takvim görünümü (gün sütunları). */
export function CalendarView({ items, base }: { items: ScheduleItem[]; base: string }) {
  if (!items.length) return <EmptyState title="Henüz eğitim oturumu yok" description="Oturumlar eklendiğinde burada gün gün listelenir." icon={<CalendarClock className="h-5 w-5" />} />;
  const days = new Map<string, ScheduleItem[]>();
  for (const it of [...items].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())) {
    const k = istanbulDayKey(it.startsAt);
    days.set(k, [...(days.get(k) ?? []), it]);
  }
  const weeks = new Map<string, [string, ScheduleItem[]][]>();
  for (const [k, v] of days) { const w = weekStart(k); weeks.set(w, [...(weeks.get(w) ?? []), [k, v]]); }
  const today = istanbulDayKey(new Date());
  return (
    <div className="space-y-8">
      {[...weeks].map(([w, ds]) => (
        <section key={w} aria-label={`Hafta ${weekLabel(w)}`}>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">{weekLabel(w)}</h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {ds.map(([k, list]) => (
              <div key={k} className={`rounded-2xl border p-3 ${k === today ? "border-brand/60 bg-brand/5" : "border-border bg-surface-2/40"}`}>
                <div className="mb-2 flex items-center justify-between text-sm font-semibold capitalize">{dayLabel(k)}{k === today && <Badge tone="brand">Bugün</Badge>}</div>
                <div className="space-y-2">{list.map((s) => <ScheduleCard key={s.id} s={s} href={`${base}/${s.id}`} />)}</div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
