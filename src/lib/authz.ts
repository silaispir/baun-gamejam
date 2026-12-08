import "server-only";
import { db } from "./db";
import { ForbiddenError, NotFoundError } from "./errors";
import { requireUser, type CurrentUser } from "./auth";
import type { EventRoleName } from "./constants";

/**
 * Sunucu tarafı yetkilendirme. Tüm kontroller oturumdaki kullanıcıya göre yapılır;
 * istemciden gelen rol/kimlik bilgisine asla güvenilmez.
 */
export const isAdmin = (u: Pick<CurrentUser, "systemRole">) => u.systemRole === "ADMIN";

export function hasEventRole(u: CurrentUser, eventId: string, roles: readonly EventRoleName[]) {
  if (isAdmin(u)) return true;
  return u.eventRoles.some((r) => r.eventId === eventId && (roles as readonly string[]).includes(r.role));
}

export function eventRolesOf(u: CurrentUser | null, eventId: string): string[] {
  if (!u) return [];
  return u.eventRoles.filter((r) => r.eventId === eventId).map((r) => r.role);
}

/** Kullanıcı bu etkinlikte belirtilen rollerden birine sahip değilse ForbiddenError. Admin her zaman geçer. */
export async function requireEventRole(eventId: string, roles: readonly EventRoleName[]) {
  const u = await requireUser();
  if (!hasEventRole(u, eventId, roles)) throw new ForbiddenError();
  return u;
}

export async function requireAdmin() {
  const u = await requireUser();
  if (!isAdmin(u)) throw new ForbiddenError();
  return u;
}

/** Organizatörün veya adminin yönetebileceği etkinlikler. */
export async function managedEvents(u: CurrentUser) {
  if (isAdmin(u)) return db.event.findMany({ orderBy: [{ year: "desc" }, { createdAt: "desc" }] });
  const ids = u.eventRoles.filter((r) => r.role === "ORGANIZER").map((r) => r.eventId);
  return db.event.findMany({ where: { id: { in: ids } }, orderBy: [{ year: "desc" }, { createdAt: "desc" }] });
}

export async function getEventOr404(idOrSlug: string) {
  const e = await db.event.findFirst({ where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] } });
  if (!e) throw new NotFoundError("Etkinlik bulunamadı.");
  return e;
}

/** Kullanıcının bu etkinlikteki aktif takımı (ayrılmış üyelik sayılmaz). */
export async function activeTeamOf(userId: string, eventId: string) {
  const m = await db.teamMember.findFirst({ where: { userId, leftAt: null, team: { eventId } }, include: { team: true } });
  return m?.team ?? null;
}

/** Takım kaynağına erişim: aktif üye, etkinlik organizatörü, eğitmen/yardımcı (destek için) veya admin. */
export async function requireTeamAccess(teamId: string, opts: { staffCanRead?: boolean } = {}) {
  const u = await requireUser();
  const team = await db.team.findUnique({ where: { id: teamId } });
  if (!team) throw new NotFoundError("Takım bulunamadı.");
  const member = await db.teamMember.findFirst({ where: { teamId, userId: u.id, leftAt: null } });
  if (member) return { user: u, team, isMember: true };
  const staffRoles: EventRoleName[] = opts.staffCanRead ? ["ORGANIZER", "INSTRUCTOR", "ASSISTANT"] : ["ORGANIZER"];
  if (hasEventRole(u, team.eventId, staffRoles)) return { user: u, team, isMember: false };
  throw new ForbiddenError();
}
