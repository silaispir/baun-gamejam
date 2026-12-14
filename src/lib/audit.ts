import { db } from "./db";
import { ipHash } from "./request";

/** Kritik işlem denetim kaydı. `data` alanına şifre/token/transkript gibi gizli veri KOYMAYIN. */
/** `tx` verilirse kayıt iş kaydıyla AYNI transaction'da yazılır (iş geri alınırsa denetim kaydı da alınır, tersi de). */
export async function audit(
  p: { actorId?: string | null; eventId?: string | null; action: string; entity: string; entityId?: string | null; data?: unknown },
  tx: Pick<typeof db, "auditLog"> = db,
) {
  let ip: string | null = null;
  try { ip = await ipHash(); } catch { /* request dışı bağlam (seed/cron) */ }
  await tx.auditLog.create({
    data: { actorId: p.actorId ?? null, eventId: p.eventId ?? null, action: p.action, entity: p.entity, entityId: p.entityId ?? null, data: p.data ? JSON.stringify(p.data) : null, ip },
  });
}
