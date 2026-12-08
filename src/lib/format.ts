const tz = "Europe/Istanbul";
export const fmtDate = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleDateString("tr-TR", { timeZone: tz, day: "2-digit", month: "long", year: "numeric" }) : "—");
export const fmtDateTime = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleString("tr-TR", { timeZone: tz, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
export const fmtTime = (d: Date | string) => new Date(d).toLocaleTimeString("tr-TR", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
export const fmtMoney = (kurus: number) => (kurus / 100).toLocaleString("tr-TR", { style: "currency", currency: "TRY" });
export const fmtMinutes = (m: number) => `${Math.floor(m / 60)} sa ${m % 60 ? `${m % 60} dk` : ""}`.trim();
/** datetime-local input değeri (yerel saat) */
export const toLocalInput = (d: Date | string | null | undefined) => {
  if (!d) return "";
  const x = new Date(d);
  const off = x.getTimezoneOffset();
  return new Date(x.getTime() - off * 6e4).toISOString().slice(0, 16);
};
export const slugify = (s: string) =>
  s.toLocaleLowerCase("tr-TR").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toLocaleUpperCase("tr-TR")).join("");
