import { CalendarDays, MapPin, Mail, ChevronDown } from "lucide-react";
import { PixelStage } from "./PixelStage";
import { Avatar, Badge, cn } from "@/components/ui";
import { Countdown } from "@/components/ui/client";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { PHASE_LABEL, type EventPhase } from "@/lib/settings";
import { safeAssetUrl, type ThemeData } from "./theme";
import { isSafeHttp } from "./data";

type Dates = { applicationStart: Date; applicationEnd: Date; trainingStart: Date; trainingEnd: Date; jamStart: Date; jamEnd: Date; resultsAt: Date };

export function PhaseBadge({ phase }: { phase: EventPhase }) {
  const tone = phase === "APPLICATION" || phase === "JAM" ? "green" : phase === "TRAINING" ? "orange" : phase === "COMPLETED" || phase === "ARCHIVED" ? "gray" : "brand";
  return <Badge dot tone={tone}>{PHASE_LABEL[phase]}</Badge>;
}

export function EventHero({ event, theme, phase, cta, nextLabel, nextAt, showCountdown }: {
  event: { name: string; year: number; location: string; jamStart: Date; jamEnd: Date; description: string };
  theme: ThemeData; phase: EventPhase; cta?: React.ReactNode; nextLabel?: string; nextAt?: Date | null; showCountdown?: boolean;
}) {
  const cover = safeAssetUrl(theme.coverUrl), logo = safeAssetUrl(theme.logoUrl);
  const meta = (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <PhaseBadge phase={phase} />
      <span className="inline-flex items-center gap-1 text-muted"><MapPin className="h-3.5 w-3.5" aria-hidden /> {event.location}</span>
      <span className="inline-flex items-center gap-1 text-muted"><CalendarDays className="h-3.5 w-3.5" aria-hidden /> {fmtDate(event.jamStart)} – {fmtDate(event.jamEnd)}</span>
    </div>
  );
  const cd = showCountdown && nextAt && nextAt > new Date() ? <Countdown to={nextAt.toISOString()} label={nextLabel} className="mt-6" /> : null;
  const title = (cls: string) => (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {logo && <img src={logo} alt={`${event.name} logosu`} className="mb-5 h-16 w-auto max-w-[220px] object-contain" />}
      <h1 className={cn("font-display font-semibold leading-[1.02] tracking-tight", theme.font === "Press Start 2P" ? "text-3xl sm:text-4xl" : "text-4xl sm:text-6xl", cls)}>{event.name}</h1>
    </>
  );
  if (theme.layout === "minimal") {
    return (
      <header className="border-b border-border">
        <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
          {title("")}
          <div className="mt-4">{meta}</div>
          {cd}
          {cta && <div className="mt-6 flex flex-wrap gap-3">{cta}</div>}
        </div>
      </header>
    );
  }
  if (theme.layout === "split") {
    return (
      <header className="relative overflow-hidden border-b border-border">
                <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:py-20">
          <div>
            {title("")}
            <div className="mt-4">{meta}</div>
            {cd}
            {cta && <div className="mt-6 flex flex-wrap gap-3">{cta}</div>}
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : <div className="absolute inset-0 bg-[#0b1120]"><PixelStage seed={event.name} primary={theme.primaryColor} accent={theme.accentColor} /></div>}
          </div>
        </div>
      </header>
    );
  }
  return (
    <header className="relative isolate overflow-hidden border-b border-border">
      <div className="absolute inset-x-0 top-0 -z-10 h-1.5 bg-brand" aria-hidden />
      <div className="dot-grid absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black,transparent)]" aria-hidden />
      <div className="mx-auto grid max-w-7xl items-end gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.4fr_1fr] lg:py-24">
        <div>
          <div className="eyebrow mb-5 flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden />Balıkesir Üniversitesi · {event.year}</div>
          {title("")}
          <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-muted line-clamp-3">{event.description}</p>
          <div className="mt-6">{meta}</div>
          {cta && <div className="mt-8 flex flex-wrap gap-3">{cta}</div>}
        </div>
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          <div className="relative aspect-[16/10] bg-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : <div className="absolute inset-0 bg-[#0b1120]"><PixelStage seed={event.name} primary={theme.primaryColor} accent={theme.accentColor} /></div>}
            {!cover && <div className="absolute left-5 top-4 font-display text-3xl font-semibold text-white drop-shadow">{fmtDate(event.jamStart)}</div>}
          </div>
          {cd && <div className="border-t border-border px-5 pb-5">{cd}</div>}
        </div>
      </div>
    </header>
  );
}

/** Aşama zaman çizelgesi: geçmiş / sürüyor / yaklaşıyor. */
export function Timeline({ e, now = new Date() }: { e: Dates; now?: Date }) {
  const stages = [
    { label: "Başvuru dönemi", from: e.applicationStart, to: e.applicationEnd },
    { label: "Eğitim kampı", from: e.trainingStart, to: e.trainingEnd },
    { label: "Game Jam", from: e.jamStart, to: e.jamEnd },
    { label: "Sonuçların ilanı", from: e.resultsAt, to: null as Date | null },
  ];
  return (
    <ol className="relative space-y-4 border-l border-border pl-6">
      {stages.map((s) => {
        const state = (s.to ? now > s.to : now >= s.from) ? "done" : now >= s.from ? "now" : "next";
        return (
          <li key={s.label} className="relative">
            <span className={cn("absolute -left-[31px] top-1.5 h-3 w-3 rounded-full border-2", state === "done" ? "border-success bg-success" : state === "now" ? "animate-pulse border-brand bg-brand" : "border-border bg-bg")} aria-hidden />
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">{s.label}</h3>
              {state === "now" && <Badge tone="green">Şu an</Badge>}
              {state === "done" && <Badge tone="gray">Tamamlandı</Badge>}
            </div>
            <p className="text-sm text-muted">{s.to ? `${fmtDateTime(s.from)} – ${fmtDateTime(s.to)}` : fmtDateTime(s.from)}</p>
          </li>
        );
      })}
    </ol>
  );
}

export function PeopleGroup({ title, names }: { title: string; names: string[] }) {
  if (!names.length) return null;
  return (
    <div>
      <h3 className="eyebrow mb-3">{title}</h3>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {names.map((n) => (
          <li key={n} className="card flex items-center gap-3 p-3"><Avatar name={n} size={40} /><span className="font-medium">{n}</span></li>
        ))}
      </ul>
    </div>
  );
}

export function SponsorGroups({ groups }: { groups: [string, { id: string; name: string; logoUrl: string | null; url: string | null }[]][] }) {
  return (
    <div className="space-y-6">
      {groups.map(([cat, list]) => (
        <div key={cat}>
          <h3 className="eyebrow mb-3">{cat}</h3>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {list.map((s) => {
              const logo = safeAssetUrl(s.logoUrl) ?? (isSafeHttp(s.logoUrl) ? s.logoUrl : null);
              const inner = (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {logo ? <img src={logo} alt="" className="h-12 max-w-full object-contain" /> : null}
                  <span className="text-sm font-semibold">{s.name}</span>
                </>
              );
              return (
                <li key={s.id} className="card flex flex-col items-center justify-center gap-2 p-4 text-center">
                  {isSafeHttp(s.url) ? <a href={s.url!} target="_blank" rel="noopener noreferrer nofollow" className="flex flex-col items-center gap-2 hover:opacity-80">{inner}</a> : inner}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function FaqList({ items }: { items: { id: string; question: string; answer: string }[] }) {
  return (
    <div className="space-y-3">
      {items.map((f) => (
        <details key={f.id} className="card group p-0">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 font-semibold [&::-webkit-details-marker]:hidden">
            {f.question}
            <ChevronDown className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" aria-hidden />
          </summary>
          <p className="whitespace-pre-line px-5 pb-5 text-sm leading-relaxed text-muted">{f.answer}</p>
        </details>
      ))}
    </div>
  );
}

export function SectionTitle({ id, eyebrow, title, children }: { id?: string; eyebrow?: string; title: string; children?: React.ReactNode }) {
  return (
    <div id={id} className="mb-6 scroll-mt-24">
      {eyebrow && <div className="eyebrow mb-3 flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden />{eyebrow}</div>}
      <h2 className="text-[28px] font-semibold leading-tight sm:text-[34px]">{title}</h2>
      {children}
    </div>
  );
}

export function ContactLine({ contact }: { contact: string }) {
  const isMail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim());
  return isMail
    ? <a className="link inline-flex items-center gap-1.5" href={`mailto:${contact.trim()}`}><Mail className="h-4 w-4" aria-hidden /> {contact}</a>
    : <span className="inline-flex items-center gap-1.5"><Mail className="h-4 w-4" aria-hidden /> {contact}</span>;
}

