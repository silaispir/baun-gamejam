"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { eventAction, assertNotArchived } from "@/lib/event-context";
import { formObj, hexColor } from "@/lib/validators";
import { creativeFieldsOf } from "@/server/teams";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";

const MAX_LEN: Record<string, number> = { CONCEPT: 40, SENTENCE: 200 };

export async function saveCreativeInputs(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const o = formObj(fd);
    const { eventId } = z.object({ eventId: z.string().min(1) }).parse(o);
    const ctx = await eventAction(eventId, ["PARTICIPANT"]);
    assertNotArchived(ctx.event);
    const { fields, deadline } = creativeFieldsOf(ctx.event.creativeConfig);
    if (deadline && Date.now() > deadline.getTime()) throw new AppError("Yaratıcı girdi son tarihi geçti; girdiler artık düzenlenemez.");

    const upserts: { kind: string; index: number; value: string }[] = [];
    const removals: { kind: string; index: number }[] = [];
    for (const f of fields) {
      for (let i = 0; i < f.count; i++) {
        const raw = (o[`v_${f.kind}_${i}`] ?? "").trim();
        if (!raw) { removals.push({ kind: f.kind, index: i }); continue; }
        if (f.kind === "COLOR") {
          const r = hexColor.safeParse(raw);
          if (!r.success) throw new AppError(`${f.label} ${i + 1}: ${r.error.issues[0]!.message}`);
          upserts.push({ kind: f.kind, index: i, value: raw.toLowerCase() });
        } else {
          const max = MAX_LEN[f.kind]!;
          if (raw.length > max) throw new AppError(`${f.label} ${i + 1} en fazla ${max} karakter olabilir.`);
          upserts.push({ kind: f.kind, index: i, value: raw });
        }
      }
    }
    await db.$transaction([
      ...upserts.map((u) => db.creativeInput.upsert({
        where: { eventId_userId_kind_index: { eventId, userId: ctx.user.id, kind: u.kind, index: u.index } },
        create: { eventId, userId: ctx.user.id, kind: u.kind, index: u.index, value: u.value },
        update: { value: u.value },
      })),
      ...removals.map((r) => db.creativeInput.deleteMany({ where: { eventId, userId: ctx.user.id, kind: r.kind, index: r.index } })),
    ]);
    await audit({ actorId: ctx.user.id, eventId, action: "CREATIVE_SAVE", entity: "CreativeInput", data: { filled: upserts.length } });
    revalidatePath(`/panel/e/${eventId}/yaratici`);
    return { ok: true, message: `${upserts.length} girdi kaydedildi.` };
  });
}
