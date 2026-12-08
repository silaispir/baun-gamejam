import { AppError } from "@/lib/errors";
import { parseCfg, creativeConfigSchema } from "@/lib/settings";

/** Saf (yan etkisiz) takım oluşturma mantığı — `"use server"` DEĞİL, testlenebilir. */
export type TeamCfg = { teamCount: number; programmersPerTeam: number; designersPerTeam: number };
export type TeamRole = "PROGRAMMER" | "DESIGNER";
export type SnapshotMember = { userId: string; role: TeamRole };
export type SnapshotTeam = { name: string; members: SnapshotMember[] };

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates; girdi sıralanır, böylece sonuç yalnızca (küme, seed) çiftine bağlıdır. */
export function seededShuffle<T extends string>(items: readonly T[], seed: number): T[] {
  const arr = Array.from(new Set(items)).sort();
  const rnd = mulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

/**
 * Yetersiz programcı/tasarımcı varsa AppError fırlatır (tutarsız takım ÜRETİLMEZ).
 * Fazla katılımcılar round-robin ile dağıtılır; takımların rol sayıları ve toplam boyutları arasındaki fark ≤ 1.
 */
export function generateTeams(programmers: string[], designers: string[], cfg: TeamCfg, seed: number): SnapshotTeam[] {
  const { teamCount, programmersPerTeam: pp, designersPerTeam: dp } = cfg;
  if (!Number.isInteger(teamCount) || teamCount < 1) throw new AppError("Takım sayısı en az 1 olmalı.");
  const needP = teamCount * pp, needD = teamCount * dp;
  const P = seededShuffle(programmers, seed), D = seededShuffle(designers, seed ^ 0x9e3779b9);
  const missing: string[] = [];
  if (P.length < needP) missing.push(`Yetersiz programcı: ${needP} gerekli, ${P.length} mevcut`);
  if (D.length < needD) missing.push(`Yetersiz tasarımcı: ${needD} gerekli, ${D.length} mevcut`);
  if (missing.length) throw new AppError(missing.join("; ") + ".");
  if (needP + needD === 0) throw new AppError("Takım başına en az bir üye gerekli.");

  const teams: SnapshotTeam[] = Array.from({ length: teamCount }, (_, i) => ({ name: `Takım ${i + 1}`, members: [] }));
  // Zorunlu kontenjan
  for (let t = 0; t < teamCount; t++) {
    for (let k = 0; k < pp; k++) teams[t]!.members.push({ userId: P[t * pp + k]!, role: "PROGRAMMER" });
    for (let k = 0; k < dp; k++) teams[t]!.members.push({ userId: D[t * dp + k]!, role: "DESIGNER" });
  }
  // Fazlalar: round-robin; tasarımcı fazlaları programcı fazlalarının bittiği takımdan devam eder → toplam fark ≤ 1
  const extraP = P.slice(needP), extraD = D.slice(needD);
  extraP.forEach((u, j) => teams[j % teamCount]!.members.push({ userId: u, role: "PROGRAMMER" }));
  extraD.forEach((u, j) => teams[(extraP.length + j) % teamCount]!.members.push({ userId: u, role: "DESIGNER" }));
  return teams;
}

/** Takım başına eksik/fazla rol sayısı ve doldurma önerileri (yedek havuz veya fazlası olan takım). */
export type FillSuggestion = { teamName: string; teamId: string; role: TeamRole; missing: number; fromReserve: string[]; fromTeams: { teamName: string; userId: string }[] };
export function suggestFill(
  teams: { id: string; name: string; members: { userId: string; role: string }[] }[],
  reserve: { userId: string; role: string }[],
  cfg: TeamCfg,
): FillSuggestion[] {
  const out: FillSuggestion[] = [];
  const per: Record<TeamRole, number> = { PROGRAMMER: cfg.programmersPerTeam, DESIGNER: cfg.designersPerTeam };
  for (const role of ["PROGRAMMER", "DESIGNER"] as TeamRole[]) {
    const donors = teams
      .map((t) => ({ t, extra: t.members.filter((m) => m.role === role).length - per[role] }))
      .filter((x) => x.extra > 0);
    for (const t of teams) {
      const missing = per[role] - t.members.filter((m) => m.role === role).length;
      if (missing <= 0) continue;
      const fromTeams = donors.filter((d) => d.t.id !== t.id).flatMap((d) => d.t.members.filter((m) => m.role === role).slice(0, d.extra).map((m) => ({ teamName: d.t.name, userId: m.userId })));
      out.push({ teamName: t.name, teamId: t.id, role, missing, fromReserve: reserve.filter((r) => r.role === role).map((r) => r.userId), fromTeams });
    }
  }
  return out;
}

const KIND_DEFAULT = [
  { kind: "CONCEPT" as const, count: 2, label: "Kavram" }, { kind: "COLOR" as const, count: 2, label: "Renk" }, { kind: "SENTENCE" as const, count: 1, label: "Cümle" },
];
/** Etkinlik yapılandırmasından tür başına (ilk tanım) alan sayısı ve etiketi; yapılandırma boşsa varsayılan. */
export function creativeFieldsOf(creativeConfig: string) {
  const cfg = parseCfg(creativeConfigSchema, creativeConfig);
  const fields = cfg.fields.length ? cfg.fields : KIND_DEFAULT;
  const out: { kind: "CONCEPT" | "COLOR" | "SENTENCE"; count: number; label: string }[] = [];
  for (const f of fields) if (!out.some((o) => o.kind === f.kind)) out.push(f);
  return { fields: out.filter((f) => f.count > 0), deadline: cfg.deadline ? new Date(cfg.deadline) : null };
}
export const isHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v);
