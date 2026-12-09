"use client";

import { useEffect, useId, useState } from "react";
import { Plus } from "lucide-react";

/** Kayan rakamlı geri sayım: değişen her rakam alttan kayarak gelir. */
export function RollingCountdown({ to, label }: { to: string; label: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const diff = Math.max(0, new Date(to).getTime() - (now ?? 0));
  const parts = [
    { v: Math.floor(diff / 864e5), l: "gün" },
    { v: Math.floor((diff / 36e5) % 24), l: "saat" },
    { v: Math.floor((diff / 6e4) % 60), l: "dakika" },
    { v: Math.floor((diff / 1e3) % 60), l: "saniye" },
  ];
  return (
    <div>
      <div className="eyebrow mb-2.5">{label}</div>
      <div className="grid grid-cols-4 gap-2" role="timer" aria-label={`${label}: ${parts.map((p) => `${p.v} ${p.l}`).join(" ")}`}>
        {parts.map((p) => {
          const s = now === null ? "--" : String(p.v).padStart(2, "0");
          return (
            <div key={p.l} className="rounded-xl border border-border bg-bg/70 px-2 py-2.5 text-center" aria-hidden>
              <div className="flex justify-center overflow-hidden font-display text-[30px] font-semibold leading-none tabular-nums tracking-tight sm:text-[34px]">
                {[...s].map((d, i) => <span key={`${i}-${d}`} className="roll-digit inline-block">{d}</span>)}
              </div>
              <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{p.l}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Akıcı açılıp kapanan SSS (tek seferde bir soru açık); ızgara satırı yüksekliğiyle canlandırılır. */
export function Faq({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState(0);
  const id = useId();
  return (
    <div className="divide-y divide-border border-y border-border">
      {items.map((it, i) => {
        const on = open === i;
        return (
          <div key={it.q} className="faq-item" data-open={on ? "" : undefined}>
            <h3>
              <button type="button" id={`${id}-q${i}`} aria-expanded={on} aria-controls={`${id}-a${i}`} onClick={() => setOpen(on ? -1 : i)}
                className="group flex w-full items-center justify-between gap-6 py-5 text-left text-[17px] font-medium transition-colors hover:text-brand">
                {it.q}
                <span className="faq-icon grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border transition-colors group-hover:border-brand/40"><Plus className="h-4 w-4" aria-hidden /></span>
              </button>
            </h3>
            <div id={`${id}-a${i}`} role="region" aria-labelledby={`${id}-q${i}`} className="faq-panel">
              <div className="overflow-hidden"><p className="max-w-2xl pb-6 text-[15px] leading-relaxed text-muted">{it.a}</p></div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
