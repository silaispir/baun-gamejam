"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { safeAction, AppError, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { formObj } from "@/lib/validators";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/request";

/**
 * Halkın favorisi oyu. Kurallar sunucuda uygulanır: giriş, açık oylama, yayınlanmış oyun,
 * kendi takımına oy yok, etkinlik başına tek oy (DB unique eventId+voterId → eşzamanlı istekte P2002).
 * Oyu değiştirme: eski oyu sil + yenisini ekle (tek transaction).
 */
export async function castVote(_: ActionResult<unknown> | null, fd: FormData): Promise<ActionResult<unknown>> {
  return safeAction(async () => {
    const d = z.object({ eventId: z.string().min(1), gameId: z.string().min(1) }).parse(formObj(fd));
    const user = await requireUser();
    const hash = await ipHash();
    await rateLimit(`vote:${hash}`, 20, 86400);

    const game = await db.game.findUnique({ where: { id: d.gameId }, include: { event: true } });
    if (!game || game.eventId !== d.eventId || !game.published) throw new AppError("Oyun bulunamadı veya yayında değil.");
    if (game.event.status === "ARCHIVED") throw new AppError("Arşivlenmiş etkinlikte oy kullanılamaz.");
    if (!game.event.votingOpen) throw new AppError("Oylama şu anda kapalı.");

    const own = await db.teamMember.findFirst({ where: { userId: user.id, teamId: game.teamId, leftAt: null }, select: { id: true } });
    if (own) throw new AppError("Kendi takımınızın oyuna oy veremezsiniz.");

    const existing = await db.vote.findUnique({ where: { eventId_voterId: { eventId: d.eventId, voterId: user.id } } });
    if (existing?.gameId === d.gameId) return { ok: true, message: "Oyunuz zaten bu oyun için kayıtlı." };

    await db.$transaction(async (tx) => {
      if (existing) {
        const del = await tx.vote.deleteMany({ where: { id: existing.id, voterId: user.id } });
        if (del.count !== 1) throw new AppError("Oy güncellenemedi, lütfen tekrar deneyin.");
      }
      await tx.vote.create({ data: { eventId: d.eventId, gameId: d.gameId, voterId: user.id, ipHash: hash } });
    });
    await audit({ actorId: user.id, eventId: d.eventId, action: existing ? "VOTE_CHANGE" : "VOTE_CAST", entity: "Vote", entityId: d.gameId });
    revalidatePath(`/oyun/${game.slug}`);
    return { ok: true, message: existing ? "Oyunuz güncellendi." : "Oyunuz kaydedildi. Teşekkürler!" };
  });
}
