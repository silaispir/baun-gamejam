import { z } from "zod";
import { AppError } from "@/lib/errors";

/** Tarihler Türkiye saatiyle (UTC+3, yaz saati uygulaması yok) girilir/gösterilir; sunucu saat diliminden bağımsızdır. */
export const toIstanbulInput = (d: Date | string | null | undefined) =>
  d ? new Date(new Date(d).getTime() + 3 * 36e5).toISOString().slice(0, 16) : "";

export function parseIstanbul(s: string, label = "Tarih"): Date {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec((s ?? "").trim());
  const d = m ? new Date(`${m[1]}T${m[2]}:00+03:00`) : null;
  if (!d || isNaN(d.getTime())) throw new AppError(`${label}: geçersiz tarih.`);
  return d;
}

export const SCHEDULE_FIELDS = [
  { key: "applicationStart", label: "Başvuru başlangıcı" },
  { key: "applicationEnd", label: "Başvuru bitişi" },
  { key: "trainingStart", label: "Eğitim başlangıcı" },
  { key: "trainingEnd", label: "Eğitim bitişi" },
  { key: "jamStart", label: "Game Jam başlangıcı" },
  { key: "jamEnd", label: "Game Jam bitişi" },
  { key: "resultsAt", label: "Sonuç ilanı" },
] as const;
export type ScheduleKey = (typeof SCHEDULE_FIELDS)[number]["key"];
export type Schedule = Record<ScheduleKey, Date>;

/** applicationStart < applicationEnd <= trainingStart <= trainingEnd <= jamStart < jamEnd <= resultsAt */
export function parseSchedule(raw: Record<string, string | undefined>): Schedule {
  const s = {} as Schedule;
  for (const f of SCHEDULE_FIELDS) s[f.key] = parseIstanbul(raw[f.key] ?? "", f.label);
  if (!(s.applicationStart < s.applicationEnd)) throw new AppError("Başvuru bitişi, başvuru başlangıcından sonra olmalı.");
  if (!(s.applicationEnd <= s.trainingStart)) throw new AppError("Eğitim, başvuru bitişinden önce başlayamaz.");
  if (!(s.trainingStart <= s.trainingEnd)) throw new AppError("Eğitim bitişi, eğitim başlangıcından önce olamaz.");
  if (!(s.trainingEnd <= s.jamStart)) throw new AppError("Game Jam, eğitim bitişinden önce başlayamaz.");
  if (!(s.jamStart < s.jamEnd)) throw new AppError("Game Jam bitişi, başlangıcından sonra olmalı.");
  if (!(s.jamEnd <= s.resultsAt)) throw new AppError("Sonuç ilanı, Game Jam bitişinden önce olamaz.");
  return s;
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const slugSchema = z.string().trim().toLowerCase().min(3, "Adres en az 3 karakter.").max(60).regex(SLUG_RE, "Adres yalnızca küçük harf, rakam ve tire içerebilir.");
