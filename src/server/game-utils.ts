/** Oyun modülü için saf yardımcılar ("use server" dosyaları yalnızca async export edebildiği için ayrı). */

export const GENRES = ["Aksiyon", "Macera", "Bulmaca", "Platform", "Strateji", "Hayatta kalma", "Yarış", "Korku", "Rol yapma (RPG)", "Simülasyon", "Atari / Arcade", "Eğitici", "Diğer"];
export const ENGINES = ["Unity", "Godot", "Unreal Engine", "GameMaker", "Construct", "Phaser", "Three.js", "PlayCanvas", "Pygame", "Özel / Diğer"];

type EventDates = { submissionDeadline: Date | null; jamEnd: Date };
export const deadlineOf = (e: EventDates): Date => e.submissionDeadline ?? e.jamEnd;
export const isPastDeadline = (e: EventDates, now = new Date()) => now.getTime() > deadlineOf(e).getTime();

/** Kesin sürüm: açıkça seçilmişse o; seçilmemişse son tarih geçtikten sonra en son sürüm (okurken hesaplanır). */
export function effectiveFinalVersion(
  game: { finalVersion: number | null },
  versions: { version: number }[],
  event: EventDates,
  now = new Date(),
): number | null {
  if (game.finalVersion != null && versions.some((v) => v.version === game.finalVersion)) return game.finalVersion;
  if (!versions.length) return null;
  if (isPastDeadline(event, now)) return Math.max(...versions.map((v) => v.version));
  return null;
}

export function parseShots(raw: string | null | undefined): string[] {
  try {
    const a = JSON.parse(raw ?? "[]");
    return Array.isArray(a) ? a.filter((x): x is string => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}

/** YouTube bağlantısından video kimliği; değilse null. */
export function youtubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const h = u.hostname.replace(/^www\./, "").replace(/^m\./, "");
    let id: string | null = null;
    if (h === "youtu.be") id = u.pathname.slice(1).split("/")[0] ?? null;
    else if (h === "youtube.com" || h === "youtube-nocookie.com") {
      if (u.pathname === "/watch") id = u.searchParams.get("v");
      else {
        const m = u.pathname.match(/^\/(embed|shorts|live)\/([^/]+)/);
        if (m) id = m[2]!;
      }
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** Sonuçlar herkese ne zaman görünür: yayınlanmış VE planlanan zaman geldi. */
export const resultsVisible = (e: { resultsPublished: boolean; resultsAt: Date }, now = new Date()) =>
  e.resultsPublished && now.getTime() >= e.resultsAt.getTime();
