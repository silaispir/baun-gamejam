import "server-only";
import { db } from "@/lib/db";
import { parseCfg, attendanceConfigSchema } from "@/lib/settings";
import { attendanceRates } from "./rates";
import { budgetSummary } from "./budget-core";

export type Cat = "PROGRAMMER" | "DESIGNER" | undefined;
const tally = (xs: string[]) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
};

/** Tüm rapor verisi. Kişisel iletişim verisi (öğrenci no/telefon/e-posta) DÖNDÜRMEZ. */
export async function loadReport(eventId: string, category?: Cat) {
  const event = await db.event.findUniqueOrThrow({ where: { id: eventId } });
  const catWhere = category ? { category } : {};
  const apps = await db.application.findMany({
    where: { eventId, ...catWhere },
    select: { id: true, userId: true, studentNo: true, status: true, category: true, classYear: true, previouslyRejected: true, faculty: { select: { name: true } }, department: { select: { name: true } } },
  });
  // Tekrar başvuru: previouslyRejected veya aynı öğrenci no başka etkinlikte başvurmuş
  const prevNos = new Set((await db.application.findMany({ where: { eventId: { not: eventId }, studentNo: { in: apps.map((a) => a.studentNo) } }, select: { studentNo: true } })).map((p) => p.studentNo));
  const repeat = apps.filter((a) => a.previouslyRejected || prevNos.has(a.studentNo)).length;
  const status = (s: string) => apps.filter((a) => a.status === s).length;
  const applications = {
    total: apps.length, accepted: status("ACCEPTED"), rejected: status("REJECTED"), waitlist: status("WAITLIST"), submitted: status("SUBMITTED"), withdrawn: status("WITHDRAWN"), repeat,
    programmers: apps.filter((a) => a.category === "PROGRAMMER").length, designers: apps.filter((a) => a.category === "DESIGNER").length,
    byFaculty: tally(apps.map((a) => a.faculty.name)), byDepartment: tally(apps.map((a) => `${a.faculty.name} / ${a.department.name}`)).slice(0, 15),
    byClass: tally(apps.map((a) => `${a.classYear}. sınıf`)).sort((a, b) => a.label.localeCompare(b.label, "tr")),
  };

  // Devam
  const attCfg = parseCfg(attendanceConfigSchema, event.attendanceConfig);
  const roleRows = await db.eventRole.findMany({ where: { eventId, role: "PARTICIPANT", active: true }, select: { user: { select: { id: true, name: true } } } });
  const catByUser = new Map((await db.application.findMany({ where: { eventId }, select: { userId: true, category: true } })).map((a) => [a.userId, a.category]));
  const parts = roleRows.map((r) => r.user).filter((u) => !category || catByUser.get(u.id) === category);
  const { rates, heldSessions } = await attendanceRates(eventId, parts.map((p) => p.id));
  const attendanceRows = parts.map((p) => ({ name: p.name, category: catByUser.get(p.id) ?? "", rate: Math.round((rates.get(p.id) ?? 0) * 10) / 10 })).sort((a, b) => a.rate - b.rate);
  const avg = attendanceRows.length ? attendanceRows.reduce((s, r) => s + r.rate, 0) / attendanceRows.length : 0;
  const attendance = { rows: attendanceRows, average: Math.round(avg * 10) / 10, belowThreshold: attendanceRows.filter((r) => r.rate < attCfg.threshold).length, threshold: attCfg.threshold, heldSessions };

  // Eğitim saatleri
  const sessions = await db.trainingSession.findMany({ where: { eventId }, select: { plannedMinutes: true, actualMinutes: true, actualApprovedAt: true } });
  const training = {
    count: sessions.length,
    plannedMinutes: sessions.reduce((s, x) => s + x.plannedMinutes, 0),
    actualMinutes: sessions.filter((x) => x.actualApprovedAt).reduce((s, x) => s + (x.actualMinutes ?? 0), 0),
  };

  // Hakedişler
  const payouts = await db.payout.findMany({ where: { session: { eventId } }, select: { userId: true, role: true, minutes: true, hourlyRate: true, amount: true, status: true, user: { select: { name: true } }, session: { select: { title: true } } }, orderBy: { createdAt: "asc" } });
  const payoutBy: Record<string, number> = { PENDING: 0, APPROVED: 0, PAID: 0 };
  for (const p of payouts) payoutBy[p.status] = (payoutBy[p.status] ?? 0) + p.amount;

  // Takım / teslim
  const teams = await db.team.findMany({ where: { eventId }, orderBy: { name: "asc" }, select: { name: true, _count: { select: { members: { where: { leftAt: null } } } }, game: { select: { title: true, published: true, finalVersion: true, _count: { select: { submissions: true } } } } } });
  const teamStats = { total: teams.length, withGame: teams.filter((t) => t.game).length, submitted: teams.filter((t) => (t.game?._count.submissions ?? 0) > 0).length, rows: teams };

  // Jüri ilerleme
  const gameCount = await db.game.count({ where: { eventId } });
  const juryRoles = await db.eventRole.findMany({ where: { eventId, role: "JURY", active: true }, select: { user: { select: { id: true, name: true } } } });
  const submittedRev = await db.juryReview.groupBy({ by: ["juryId"], where: { status: "SUBMITTED", game: { eventId } }, _count: { _all: true } });
  const sm = new Map(submittedRev.map((r) => [r.juryId, r._count._all]));
  const jury = { gameCount, rows: juryRoles.map((j) => ({ name: j.user.name, done: sm.get(j.user.id) ?? 0, total: gameCount })) };

  // Sonuçlar
  const awards = await db.award.findMany({ where: { eventId }, orderBy: { rank: "asc" }, include: { game: { select: { title: true, team: { select: { name: true } } } } } });
  const results = awards.map((a) => ({ award: a.name, rank: a.rank, game: a.game?.title ?? null, team: a.game?.team.name ?? null }));

  const budget = await budgetSummary(eventId);
  return { event, category, applications, attendance, training, payouts: { rows: payouts, ...{ by: payoutBy } }, teams: teamStats, jury, results, budget: { income: budget.income, expense: budget.expense, balance: budget.balance, payoutTotal: budget.payoutTotal } };
}
export type ReportData = Awaited<ReturnType<typeof loadReport>>;

/** Yıllar arası karşılaştırma (tüm etkinlikler). */
export async function yearComparison() {
  const events = await db.event.findMany({ orderBy: [{ year: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, year: true } });
  const [apps, parts, games] = await Promise.all([
    db.application.groupBy({ by: ["eventId", "status"], _count: { _all: true } }),
    db.eventRole.groupBy({ by: ["eventId"], where: { role: "PARTICIPANT", active: true }, _count: { _all: true } }),
    db.game.groupBy({ by: ["eventId"], _count: { _all: true } }),
  ]);
  return events.map((e) => {
    const mine = apps.filter((a) => a.eventId === e.id);
    return {
      id: e.id, name: e.name, year: e.year,
      applications: mine.reduce((s, a) => s + a._count._all, 0),
      accepted: mine.filter((a) => a.status === "ACCEPTED").reduce((s, a) => s + a._count._all, 0),
      participants: parts.find((p) => p.eventId === e.id)?._count._all ?? 0,
      games: games.find((g) => g.eventId === e.id)?._count._all ?? 0,
    };
  });
}
