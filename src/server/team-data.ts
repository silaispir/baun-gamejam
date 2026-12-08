import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { SnapshotTeam, TeamRole } from "@/server/teams";

type Client = Prisma.TransactionClient | typeof db;
export type PoolPerson = { id: string; name: string };

/** Katılımcı havuzu: etkinlikte aktif PARTICIPANT rolündekiler; kategori, kabul edilmiş başvurudan. */
export async function loadPool(eventId: string, client: Client = db) {
  const [roles, apps] = await Promise.all([
    client.eventRole.findMany({ where: { eventId, role: "PARTICIPANT", active: true }, include: { user: { select: { id: true, name: true } } } }),
    client.application.findMany({ where: { eventId, status: "ACCEPTED" }, select: { userId: true, category: true } }),
  ]);
  const cat = new Map(apps.map((a) => [a.userId, a.category]));
  const programmers: PoolPerson[] = [], designers: PoolPerson[] = [], uncategorized: PoolPerson[] = [];
  for (const r of roles) {
    const p = { id: r.user.id, name: r.user.name };
    const c = cat.get(r.userId);
    (c === "PROGRAMMER" ? programmers : c === "DESIGNER" ? designers : uncategorized).push(p);
  }
  return { programmers, designers, uncategorized };
}

/** Mevcut (ayrılmamış üyeler) takım durumunun JSON anlık görüntüsü. */
export async function currentSnapshot(eventId: string, client: Client = db): Promise<SnapshotTeam[]> {
  const teams = await client.team.findMany({ where: { eventId }, orderBy: { createdAt: "asc" }, include: { members: { where: { leftAt: null } } } });
  return teams.map((t) => ({ name: t.name, members: t.members.map((m) => ({ userId: m.userId, role: m.role as TeamRole })) }));
}

export const natural = (a: string, b: string) => a.localeCompare(b, "tr", { numeric: true });
