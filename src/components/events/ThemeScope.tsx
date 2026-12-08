import type { ReactNode } from "react";
import { cn } from "@/components/ui";
import { fontHref, safeAssetUrl, themeStyle, type ThemeData } from "./theme";

/** Etkinlik temasını (renk, font, arka plan) CSS değişkenleri olarak alt ağaca uygular. */
export function ThemeScope({ theme, children, className }: { theme: ThemeData; children: ReactNode; className?: string }) {
  const bg = safeAssetUrl(theme.backgroundUrl);
  const style = { ...themeStyle(theme), ...(bg ? { backgroundImage: `linear-gradient(rgb(var(--bg) / .86), rgb(var(--bg) / .94)), url("${bg}")`, backgroundSize: "cover", backgroundAttachment: "fixed" } : {}) };
  return (
    <div className={cn("bg-bg font-sans text-fg", className)} style={style}>
      <link rel="stylesheet" href={fontHref(theme.font)} precedence="event-theme" />
      {children}
    </div>
  );
}
