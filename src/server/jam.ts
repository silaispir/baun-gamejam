import { hasEventRole } from "@/lib/authz";
import type { CurrentUser } from "@/lib/auth";

type JamEvent = { id: string; jamTheme: string | null; themeRevealAt: Date | null; jamStart: Date };
type JamUser = Pick<CurrentUser, "systemRole" | "eventRoles"> | null | undefined;

/**
 * Jam temasını yalnızca açıklanma zamanı geldiyse döndürür (organizatör/admin her zaman görür).
 * themeRevealAt boşsa tema jamStart anında açıklanır. Açıklanmadıysa `theme` DAİMA null'dır;
 * çağıran taraf bu değeri istemciye göndermekten sorumludur (null'ı gönderin, ham event.jamTheme'i değil).
 */
export function getJamTheme(event: JamEvent, user?: JamUser, now = new Date()): { revealed: boolean; theme: string | null; revealAt: Date } {
  const revealAt = event.themeRevealAt ?? event.jamStart;
  const revealed = now.getTime() >= revealAt.getTime();
  const privileged = !!user && hasEventRole(user as CurrentUser, event.id, ["ORGANIZER"]);
  return { revealed, theme: revealed || privileged ? event.jamTheme : null, revealAt };
}

/** Teslim son tarihi: submissionDeadline ?? jamEnd. */
export function submissionDeadline(event: { submissionDeadline: Date | null; jamEnd: Date }): Date {
  return event.submissionDeadline ?? event.jamEnd;
}
