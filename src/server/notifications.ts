"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { safeAction, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { formObj } from "@/lib/validators";
import { db } from "@/lib/db";

export async function markNotificationRead(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const u = await requireUser();
    const d = z.object({ id: z.string().min(1) }).parse(formObj(fd));
    await db.notification.updateMany({ where: { id: d.id, userId: u.id, readAt: null }, data: { readAt: new Date() } }); // yalnızca kendi bildirimi
    revalidatePath("/panel", "layout");
    return { ok: true };
  });
}

export async function markAllNotificationsRead(_: ActionResult<unknown> | null, _fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const u = await requireUser();
    const r = await db.notification.updateMany({ where: { userId: u.id, readAt: null }, data: { readAt: new Date() } });
    revalidatePath("/panel", "layout");
    return { ok: true, message: `${r.count} bildirim okundu işaretlendi.` };
  });
}
