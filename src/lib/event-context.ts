import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { requireUser } from "./auth";
import { isAdmin } from "./authz";
import type { EventRoleName } from "./constants";
import { ForbiddenError } from "./errors";

/**
 * Etkinlik çalışma alanı sayfaları için bağlam. Sayfa erişimi için `need` rollerinden biri gerekir.
 * Kullanım (sayfa):  const ctx = await eventPage(eventId, ["ORGANIZER"]);
 */
export const loadEventCtx = cache(async (eventId: string) => {
  const user = await requireUser();
  const event = await db.event.findUnique({ where: { id: eventId } });
  if (!event) notFound();
  const roles = user.eventRoles.filter((r) => r.eventId === eventId).map((r) => r.role as EventRoleName);
  const admin = isAdmin(user);
  return {
    user, event, roles, admin,
    is: (...r: EventRoleName[]) => admin || r.some((x) => roles.includes(x)),
  };
});
export type EventCtx = Awaited<ReturnType<typeof loadEventCtx>>;

/** Sayfa bileşenlerinde: yetkisizse panele yönlendirir. */
export async function eventPage(eventId: string, need: readonly EventRoleName[]) {
  const ctx = await loadEventCtx(eventId);
  if (!ctx.is(...need)) redirect(`/panel/e/${eventId}?yetkisiz=1`);
  return ctx;
}

/** Server action'larda: yetkisizse ForbiddenError (safeAction bunu mesaja çevirir). */
export async function eventAction(eventId: string, need: readonly EventRoleName[]) {
  const ctx = await loadEventCtx(eventId);
  if (!ctx.is(...need)) throw new ForbiddenError();
  return ctx;
}

/** Arşivlenmiş etkinliklerde değişiklik yapılamaz (geçmiş kayıt bütünlüğü). */
export function assertNotArchived(event: { status: string }) {
  if (event.status === "ARCHIVED") throw new ForbiddenError("Arşivlenmiş etkinlik değiştirilemez.");
}
