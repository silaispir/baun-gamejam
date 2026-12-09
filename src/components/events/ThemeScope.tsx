import type { ReactNode } from "react";
import { cn } from "@/components/ui";
import { fontHref, safeAssetUrl, themeStyle, type ThemeData } from "./theme";

/** Etkinlik temasını (renk, font, arka plan) CSS değişkenleri olarak alt ağaca uygular. */
export function ThemeScope({ theme, children, className }: { theme: ThemeData; children: ReactNode; className?: string }) {
  const bg = safeAssetUrl(theme.backgroundUrl);
  // Zemin/metin renkleri --ev-* olarak taşınır; yalnızca açık modda uygulanır (globals.css .ev-scope).
  // Koyu modda sitenin koyu paleti geçerli kalır, etkinliğin marka renkleri ve fontu korunur.
  const base = themeStyle(theme) as Record<string, string>;
  const SURFACE = ["--bg", "--fg", "--surface", "--surface-2", "--border", "--muted"];
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(base)) {
    if (k === "colorScheme") continue;
    vars[SURFACE.includes(k) ? k.replace("--", "--ev-") : k] = v;
  }
  const style = { ...vars, ...(bg ? { backgroundImage: `linear-gradient(rgb(var(--bg) / .86), rgb(var(--bg) / .94)), url("${bg}")`, backgroundSize: "cover", backgroundAttachment: "fixed" } : {}) };
  return (
    <div className={cn("ev-scope bg-bg font-sans text-fg", className)} style={style}>
      <link rel="stylesheet" href={fontHref(theme.font)} precedence="event-theme" />
      {children}
    </div>
  );
}
