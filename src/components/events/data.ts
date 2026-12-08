import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { hasEventRole } from "@/lib/authz";
import { normalizeTheme, type ThemeData } from "./theme";

export const canManage = (u: CurrentUser | null, eventId: string) => !!u && hasEventRole(u, eventId, ["ORGANIZER"]);

/** İstenen tema versiyonu (yalnızca bu etkinliğe ait), yoksa aktif tema, yoksa son versiyon, yoksa varsayılan. */
export async function loadTheme(eventId: string, themeId?: string | null): Promise<ThemeData & { id: string | null; version: number }> {
  const row =
    (themeId ? await db.eventTheme.findFirst({ where: { id: themeId, eventId } }) : null) ??
    (await db.eventTheme.findFirst({ where: { eventId, isActive: true }, orderBy: { version: "desc" } })) ??
    (await db.eventTheme.findFirst({ where: { eventId }, orderBy: { version: "desc" } }));
  return { ...normalizeTheme(row), id: row?.id ?? null, version: row?.version ?? 0 };
}

/** Herkese açık kişi listesi: yalnızca ad (e-posta/telefon asla seçilmez). */
export async function loadPeople(eventId: string) {
  const rows = await db.eventRole.findMany({
    where: { eventId, active: true, role: { in: ["ORGANIZER", "INSTRUCTOR", "ASSISTANT", "JURY"] } },
    select: { role: true, user: { select: { id: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });
  const by = (r: string) => {
    const seen = new Set<string>();
    return rows.filter((x) => x.role === r && !seen.has(x.user.id) && seen.add(x.user.id)).map((x) => x.user.name);
  };
  return { organizers: by("ORGANIZER"), instructors: by("INSTRUCTOR"), assistants: by("ASSISTANT"), jury: by("JURY") };
}

export async function loadSponsors(eventId: string) {
  const rows = await db.sponsor.findMany({ where: { eventId }, select: { id: true, name: true, logoUrl: true, url: true, category: true }, orderBy: { name: "asc" } });
  const groups = new Map<string, typeof rows>();
  for (const r of rows) groups.set(r.category, [...(groups.get(r.category) ?? []), r]);
  const rank = ["Ana", "Altın", "Gümüş", "Bronz"];
  return [...groups.entries()].sort((a, b) => (rank.findIndex((x) => a[0].startsWith(x)) + 99) % 99 - (rank.findIndex((x) => b[0].startsWith(x)) + 99) % 99);
}

type E = { applicationStart: Date; applicationEnd: Date; trainingStart: Date; trainingEnd: Date; jamStart: Date; jamEnd: Date; resultsAt: Date };
export function milestones(e: E) {
  return [
    { key: "applicationStart", label: "Başvurular açılıyor", at: e.applicationStart },
    { key: "applicationEnd", label: "Başvurular kapanıyor", at: e.applicationEnd },
    { key: "trainingStart", label: "Eğitim kampı başlıyor", at: e.trainingStart },
    { key: "trainingEnd", label: "Eğitim kampı bitiyor", at: e.trainingEnd },
    { key: "jamStart", label: "Game Jam başlıyor", at: e.jamStart },
    { key: "jamEnd", label: "Game Jam bitiyor", at: e.jamEnd },
    { key: "resultsAt", label: "Sonuçlar açıklanıyor", at: e.resultsAt },
  ];
}
export const nextMilestone = (e: E, now = new Date()) => milestones(e).find((m) => m.at > now) ?? null;
export const isSafeHttp = (u: string | null | undefined) => !!u && /^https?:\/\//i.test(u);
export const mediaSrc = (m: { fileId: string | null; url: string | null }) => (m.fileId ? `/api/files/${m.fileId}` : isSafeHttp(m.url) ? m.url! : null);
