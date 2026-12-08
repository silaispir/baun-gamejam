"use client";
import { useState } from "react";

/** Renk seçici + #RRGGBB metin alanı (eşzamanlı). Gönderilen değer metin alanındaki `name` alanıdır. */
export function ColorField({ name, defaultValue = "", id, disabled }: { name: string; defaultValue?: string; id?: string; disabled?: boolean }) {
  const [v, setV] = useState(defaultValue);
  const valid = /^#[0-9a-fA-F]{6}$/.test(v);
  return (
    <div className="flex items-center gap-2">
      <input type="color" aria-label="Renk seç" disabled={disabled} value={valid ? v.toLowerCase() : "#2540c8"} onChange={(e) => setV(e.target.value)}
        className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-border bg-surface-2 p-1 disabled:opacity-60" />
      <input id={id} name={name} type="text" className="input font-mono" placeholder="#RRGGBB" maxLength={7} disabled={disabled} value={v}
        onChange={(e) => setV(e.target.value.trim())} pattern={v === "" ? undefined : "#[0-9a-fA-F]{6}"} title="#RRGGBB biçiminde (ör. #2540c8)" />
    </div>
  );
}
