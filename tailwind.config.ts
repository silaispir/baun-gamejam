import type { Config } from "tailwindcss";
const token = (n: string) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    // Piksel dünya: köşe yuvarlanmaz, bulanık gölge yok
    borderRadius: { none: "0", sm: "0", DEFAULT: "0", md: "0", lg: "0", xl: "0", "2xl": "0", "3xl": "0", full: "0" },
    boxShadow: { none: "none", sm: "none", DEFAULT: "none", md: "none", lg: "none", xl: "none", "2xl": "none", card: "none", pop: "0 0 0 2px rgb(var(--fg)), 8px 8px 0 rgb(var(--night) / 0.25)" },
    extend: {
      colors: {
        bg: token("bg"), surface: token("surface"), "surface-2": token("surface-2"), border: token("border"),
        fg: token("fg"), muted: token("muted"), accent: token("accent"),
        brand: { DEFAULT: token("brand"), fg: token("brand-fg") },
        success: token("success"), warning: token("warning"), danger: token("danger"),
        lamp: token("lamp"), night: token("night"),
      },
      fontSize: { xs: ["13px", "1.5"] }, // en küçük yazı 13px
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "sans-serif"],
        mono: ["var(--font-sans)", "system-ui", "sans-serif"], // tek gövde yazısı; sayılar tabular-nums ile hizalanır
      },
    },
  },
  plugins: [],
} satisfies Config;
