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
      <p className="text-[16px] font-semibold">{label}</p>
      <div className="mt-3 flex gap-5 sm:gap-7" role="timer" aria-label={`${label}: ${parts.map((p) => `${p.v} ${p.l}`).join(" ")}`}>
        {parts.map((p) => {
          const s = now === null ? "--" : String(p.v).padStart(2, "0");
          return (
            <div key={p.l} aria-hidden>
              <div className="flex font-display text-[60px] leading-[0.8] tabular-nums sm:text-[76px]">
                {[...s].map((d, i) => <span key={`${i}-${d}`} className="roll-digit inline-block">{d}</span>)}
              </div>
              <div className="mt-2 text-[14.5px]">{p.l}</div>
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
    <div className="divide-y-2 divide-border border-y-2 border-border">
      {items.map((it, i) => {
        const on = open === i;
        return (
          <div key={it.q} className="faq-item" data-open={on ? "" : undefined}>
            <h3>
              <button type="button" id={`${id}-q${i}`} aria-expanded={on} aria-controls={`${id}-a${i}`} onClick={() => setOpen(on ? -1 : i)}
                className="flex w-full items-center justify-between gap-6 py-5 text-left text-[18px] font-semibold hover:underline hover:decoration-2 hover:underline-offset-4">
                {it.q}
                <span className="faq-icon grid h-9 w-9 shrink-0 place-items-center bg-surface"><Plus className="h-4 w-4" aria-hidden /></span>
              </button>
            </h3>
            <div id={`${id}-a${i}`} role="region" aria-labelledby={`${id}-q${i}`} className="faq-panel">
              <div className="overflow-hidden"><p className="max-w-2xl pb-6 text-[16px] leading-relaxed text-muted">{it.a}</p></div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
