import type { CSSProperties } from "react";

/** Etkinlik görsel teması yardımcıları (sunucu ve istemci tarafından kullanılabilir). */
export const THEME_FONTS = ["Jersey 15", "Space Grotesk", "Inter", "Poppins", "Press Start 2P", "Rubik", "Outfit"] as const;
export const LAYOUTS = ["hero", "split", "minimal"] as const;
export const LAYOUT_LABEL: Record<string, string> = { hero: "Geniş kapak (hero)", split: "İki sütun (split)", minimal: "Sade (minimal)" };

export type ThemeData = {
  primaryColor: string; accentColor: string; bgColor: string; textColor: string;
  font: string; layout: string; logoUrl: string | null; coverUrl: string | null; backgroundUrl: string | null;
};
export const DEFAULT_THEME: ThemeData = {
  primaryColor: "#3a49a8", accentColor: "#d9573f", bgColor: "#e9f3f7", textColor: "#1d2347",
  font: "Jersey 15", layout: "hero", logoUrl: null, coverUrl: null, backgroundUrl: null,
};

export const isHex = (s: unknown): s is string => typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s);
const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
export const hexToTriplet = (hex: string) => rgb(hex).join(" ");
const mix = (a: [number, number, number], b: [number, number, number], t: number) => a.map((v, i) => Math.round(v * (1 - t) + b[i]! * t)).join(" ");
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG kontrast oranı (1–21). */
export function contrast(a: string, b: string) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Yalnızca platformun kendi yüklediği görseller CSS/img içinde kullanılır (enjeksiyon önlemi). */
export const safeAssetUrl = (u: string | null | undefined) => (u && /^\/api\/files\/[A-Za-z0-9_-]+$/.test(u) ? u : null);

export function normalizeTheme(t: Partial<ThemeData> | null | undefined): ThemeData {
  const d = DEFAULT_THEME;
  return {
    primaryColor: isHex(t?.primaryColor) ? t!.primaryColor! : d.primaryColor,
    accentColor: isHex(t?.accentColor) ? t!.accentColor! : d.accentColor,
    bgColor: isHex(t?.bgColor) ? t!.bgColor! : d.bgColor,
    textColor: isHex(t?.textColor) ? t!.textColor! : d.textColor,
    font: (THEME_FONTS as readonly string[]).includes(t?.font ?? "") ? t!.font! : d.font,
    layout: (LAYOUTS as readonly string[]).includes(t?.layout ?? "") ? t!.layout! : d.layout,
    logoUrl: safeAssetUrl(t?.logoUrl), coverUrl: safeAssetUrl(t?.coverUrl), backgroundUrl: safeAssetUrl(t?.backgroundUrl),
  };
}

export function fontHref(font: string) {
  const f = (THEME_FONTS as readonly string[]).includes(font) ? font : DEFAULT_THEME.font;
  const fam = f.replace(/ /g, "+");
  return `https://fonts.googleapis.com/css2?family=${fam}${f === "Press Start 2P" || f === "Jersey 15" ? "" : ":wght@400;500;600;700"}&display=swap`;
}

/** Tema renklerini projenin CSS değişkenlerine ("R G B" üçlüsü) çevirir. */
export function themeStyle(raw: Partial<ThemeData>): CSSProperties {
  const t = normalizeTheme(raw);
  const bg = rgb(t.bgColor), fg = rgb(t.textColor);
  const dark = lum(t.bgColor) < 0.4;
  const brandFg = lum(t.primaryColor) > 0.45 ? "17 17 24" : "255 255 255";
  const family = `"${t.font}", system-ui, sans-serif`;
  const vars: Record<string, string> = {
    "--bg": hexToTriplet(t.bgColor), "--fg": hexToTriplet(t.textColor),
    "--surface": mix(bg, fg, 0.06), "--surface-2": mix(bg, fg, 0.12), "--border": mix(bg, fg, 0.2), "--muted": mix(fg, bg, 0.38),
    "--brand": hexToTriplet(t.primaryColor), "--brand-fg": brandFg, "--accent": hexToTriplet(t.accentColor),
    "--font-display": family,
    colorScheme: dark ? "dark" : "light",
  };
  // Gövde metni platform fontunda kalır; etkinlik fontu başlıklara uygulanır — okunurluk ve tutarlılık için
  return vars as CSSProperties;
}
