import { z } from "zod";

/** Etkinlik JSON yapılandırmalarının şemaları — hem okuma hem panelden yazma bunlarla doğrulanır. */
export const selectionConfigSchema = z.object({
  priorityYears: z.array(z.number().int().min(1).max(6)).default([2, 3]),
  priorityBonus: z.number().min(0).max(100).default(10),
  rejectedBonus: z.number().min(0).max(100).default(5),
});
export const attendanceConfigSchema = z.object({
  threshold: z.number().min(0).max(100).default(70),
  lateCountsAs: z.number().min(0).max(1).default(0.5),
  excusedCountsAs: z.number().min(0).max(1).default(1),
  warnBelow: z.number().min(0).max(100).default(80),
  /** Oturum başlangıcından kaç dakika sonra QR ile gelen "geç katıldı" sayılır. */
  lateAfterMin: z.number().int().min(0).max(240).default(15),
});
export const teamConfigSchema = z.object({
  teamCount: z.number().int().min(1).max(200),
  programmersPerTeam: z.number().int().min(0).max(20),
  designersPerTeam: z.number().int().min(0).max(20),
});
export const creativeConfigSchema = z.object({
  fields: z.array(z.object({ kind: z.enum(["CONCEPT", "COLOR", "SENTENCE"]), count: z.number().int().min(0).max(10), label: z.string().min(1).max(40) })),
  deadline: z.string().datetime().nullable().default(null),
});
export const certificateConfigSchema = z.object({
  participantMinAttendance: z.number().min(0).max(100).default(70),
  requireSubmission: z.boolean().default(true),
});
export const visibilityConfigSchema = z.object({
  showInstructors: z.boolean().default(true),
  showOrganizers: z.boolean().default(true),
  showSponsors: z.boolean().default(true),
  showFaq: z.boolean().default(true),
  showCountdown: z.boolean().default(true),
});

export function parseCfg<T extends z.ZodTypeAny>(schema: T, raw: string | null | undefined): z.infer<T> {
  try {
    return schema.parse(JSON.parse(raw ?? "{}"));
  } catch {
    return schema.parse({});
  }
}

export type EventPhase = "DRAFT" | "UPCOMING" | "APPLICATION" | "SELECTION" | "TRAINING" | "JAM" | "JUDGING" | "COMPLETED" | "ARCHIVED";
export const PHASE_LABEL: Record<EventPhase, string> = {
  DRAFT: "Taslak",
  UPCOMING: "Yakında",
  APPLICATION: "Başvurular açık",
  SELECTION: "Değerlendirme",
  TRAINING: "Eğitim kampı",
  JAM: "Game Jam",
  JUDGING: "Jüri değerlendirmesi",
  COMPLETED: "Tamamlandı",
  ARCHIVED: "Arşivlendi",
};

type Dated = { status: string; applicationStart: Date; applicationEnd: Date; trainingStart: Date; trainingEnd: Date; jamStart: Date; jamEnd: Date; resultsAt: Date };
export function eventPhase(e: Dated, now = new Date()): EventPhase {
  if (e.status === "DRAFT") return "DRAFT";
  if (e.status === "ARCHIVED") return "ARCHIVED";
  if (now < e.applicationStart) return "UPCOMING";
  if (now <= e.applicationEnd) return "APPLICATION";
  if (now < e.trainingStart) return "SELECTION";
  if (now <= e.trainingEnd) return "TRAINING";
  if (now < e.jamStart) return "TRAINING";
  if (now <= e.jamEnd) return "JAM";
  if (now < e.resultsAt) return "JUDGING";
  return "COMPLETED";
}
