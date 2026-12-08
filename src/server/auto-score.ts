/**
 * Otomatik seçim kriterleri — organizatör puanlamaz, sistem hesaplar (0-100).
 *  GITHUB: GitHub API özetinden (herkese açık depo, son aktivite, dil çeşitliliği, takipçi)
 *  GPA:    genel not ortalaması (4'lük sistem; transkriptten okunur)
 *  PROG:   transkriptteki programlama derslerinin AKTS ağırlıklı not ortalaması (son denemeler)
 * Saf fonksiyonlar: test edilebilir, kriter ağırlığı ile ağırlıklı ortalamaya girer.
 */
import type { GithubSummary } from "./github";
import { parseStoredTranscript, programmingSummary } from "./transcript";

export const CRITERION_SOURCES = ["MANUAL", "GITHUB", "GPA", "PROG"] as const;
export type CriterionSource = (typeof CRITERION_SOURCES)[number];
export const SOURCE_LABEL: Record<string, string> = { MANUAL: "Organizatör puanı", GITHUB: "GitHub (otomatik)", GPA: "GNO (transkript, otomatik)", PROG: "Programlama dersleri (transkript, otomatik)" };
export const CRITERION_CATEGORIES = ["ALL", "PROGRAMMER", "DESIGNER"] as const;
export const CRITERION_CATEGORY_LABEL: Record<string, string> = { ALL: "Tüm adaylar", PROGRAMMER: "Yalnızca programcılar", DESIGNER: "Yalnızca tasarımcılar" };
export const appliesTo = (c: { category: string }, cat: string) => c.category === "ALL" || c.category === cat;

export type GithubBreakdown = { total: number; repos: number; activity: number; languages: number; followers: number };

export function githubScore(s: GithubSummary | null, now = Date.now()): GithubBreakdown | null {
  if (!s) return null;
  const repos = Math.min(s.publicRepos, 20) / 20 * 35;
  const days = s.lastActivity ? (now - new Date(s.lastActivity).getTime()) / 864e5 : Infinity;
  const activity = days <= 30 ? 30 : days <= 180 ? 20 : days <= 365 ? 10 : 0;
  const languages = Math.min(s.languages.length, 4) / 4 * 20;
  const followers = Math.min(s.followers, 20) / 20 * 15;
  const r = (n: number) => Math.round(n * 10) / 10;
  return { total: r(repos + activity + languages + followers), repos: r(repos), activity, languages: r(languages), followers: r(followers) };
}

export function parseGithubSummary(raw: string | null): GithubSummary | null {
  if (!raw) return null;
  try { const j = JSON.parse(raw); return j && typeof j.login === "string" ? (j as GithubSummary) : null; } catch { return null; }
}

/** Otomatik kriter değeri (0-100). GitHub bağlantısı/verisi yoksa 0. */
export function autoCriterionValue(source: string, app: { gpa: number; githubSummary: string | null; transcriptData?: string | null }): number | null {
  if (source === "PROG") { const tr = parseStoredTranscript(app.transcriptData); return tr ? programmingSummary(tr.courses).score : 0; }
  if (source === "GPA") return Math.max(0, Math.min(100, (app.gpa / 4) * 100));
  if (source === "GITHUB") return githubScore(parseGithubSummary(app.githubSummary))?.total ?? 0;
  return null;
}
