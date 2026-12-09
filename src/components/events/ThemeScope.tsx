import type { ReactNode } from "react";
import { cn } from "@/components/ui";
import { fontHref, safeAssetUrl, themeStyle, type ThemeData } from "./theme";

/** Etkinlik temasını (renk, font, arka plan) CSS değişkenleri olarak alt ağaca uygular. */
export function ThemeScope({ theme, children, className }: { theme: ThemeData; children: ReactNode; className?: string }) {
  const bg = safeAssetUrl(theme.backgroundUrl);
  // Zemin/metin renkleri --ev-* olarak taşınır; yalnızca açık modda uygulanır (globals.css .ev-scope).
  // Koyu modda sitenin koyu paleti geçerli kalır, etkinliğin marka renkleri ve fontu korunur.
  const base = themeStyle(theme) as Record<string, string>;
  const SURFACE = ["--bg", "--fg", "--surface", "--surface-2", "--border", "--muted", "--brand", "--accent"];
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(base)) {
    if (k === "colorScheme") continue;
    vars[SURFACE.includes(k) ? k.replace("--", "--ev-") : k] = v;
  }
  // Koyu modda okunurluk: koyu marka/vurgu renklerini beyaza doğru açar (WCAG kontrastı için)
  vars["--ev-brand-dark"] = liftForDark(theme.primaryColor);
  vars["--ev-accent-dark"] = liftForDark(theme.accentColor);
  const style = { ...vars, ...(bg ? { backgroundImage: `linear-gradient(rgb(var(--bg) / .86), rgb(var(--bg) / .94)), url("${bg}")`, backgroundSize: "cover", backgroundAttachment: "fixed" } : {}) };
  return (
    <div className={cn("ev-scope bg-bg font-sans text-fg", className)} style={style}>
      <link rel="stylesheet" href={fontHref(theme.font)} precedence="event-theme" />
      {children}
    </div>
  );
}

function liftForDark(hex: string): string {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0);
  const lin = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  const L = (rgb: number[]) => 0.2126 * lin(rgb[0]!) + 0.7152 * lin(rgb[1]!) + 0.0722 * lin(rgb[2]!);
  let rgb = c;
  // Koyu zemin (~#0b1120) üzerinde en az ~4.5:1 için hedef bağıl parlaklık ≈ 0.22
  for (let t = 0; t <= 1 && L(rgb) < 0.22; t += 0.05) rgb = c.map((v) => Math.round(v + (255 - v) * t));
  return rgb.join(" ");
}
