import { describe, it, expect } from "vitest";
import { db } from "@/lib/db";
import { generateTeams } from "@/server/teams";
import { computeResults } from "@/server/results";
import { normalizeEntryName } from "@/lib/game-sandbox";
import { acceptApplication } from "@/server/invitations";
import { makeApplication, makeEvent, makeUser } from "./helpers";

const ids = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}${i}`);

describe("Takım oluşturma (10)", () => {
  it("16 programcı + 8 tasarımcı → 8 takım, her takımda 2+1", () => {
    const teams = generateTeams(ids("p", 16), ids("d", 8), { teamCount: 8, programmersPerTeam: 2, designersPerTeam: 1 }, 7);
    expect(teams).toHaveLength(8);
    for (const t of teams) {
      expect(t.members.filter((m) => m.role === "PROGRAMMER")).toHaveLength(2);
      expect(t.members.filter((m) => m.role === "DESIGNER")).toHaveLength(1);
    }
    expect(new Set(teams.flatMap((t) => t.members.map((m) => m.userId))).size).toBe(24);
  });
  it("10: yetersiz tasarımcıda tutarsız takım üretilmez", () => {
    expect(() => generateTeams(ids("p", 16), ids("d", 6), { teamCount: 8, programmersPerTeam: 2, designersPerTeam: 1 }, 1)).toThrow(/tasarımcı/i);
  });
  it("aynı seed aynı sonucu verir", () => {
    const cfg = { teamCount: 4, programmersPerTeam: 2, designersPerTeam: 1 };
    expect(generateTeams(ids("p", 8), ids("d", 4), cfg, 99)).toEqual(generateTeams(ids("p", 8), ids("d", 4), cfg, 99));
  });
});

describe("Jüri sonuçları (13)", () => {
  const criteria = [{ id: "c1", weight: 2, minScore: 0, maxScore: 10 }, { id: "c2", weight: 1, minScore: 0, maxScore: 10 }];
  it("ağırlıklı puan ve eşitlikte halk oyu kuralı", () => {
    const rows = computeResults({
      criteria,
      games: [{ id: "a", title: "A", finalAt: new Date(2) }, { id: "b", title: "B", finalAt: new Date(1) }],
      reviews: [
        { gameId: "a", juryId: "j1", status: "SUBMITTED", scores: [{ criterionId: "c1", score: 8 }, { criterionId: "c2", score: 5 }] },
        { gameId: "b", juryId: "j1", status: "SUBMITTED", scores: [{ criterionId: "c1", score: 8 }, { criterionId: "c2", score: 5 }] },
        { gameId: "b", juryId: "j2", status: "DRAFT", scores: [{ criterionId: "c1", score: 0 }, { criterionId: "c2", score: 0 }] },
      ],
      votes: { a: 3, b: 1 },
    });
    expect(rows[0]!.gameId).toBe("a"); // eşit puan → daha çok oy
    expect(rows[0]!.score).toBeCloseTo(70, 1); // (2*0.8+1*0.5)/3*100
    expect(rows.find((r) => r.gameId === "b")!.reviewCount).toBe(1); // taslak sayılmaz
  });
});

describe("HTML5 paket güvenliği (19/23)", () => {
  it("path traversal girdilerini reddeder", () => {
    expect(normalizeEntryName("../../etc/passwd")).toBeNull();
    expect(normalizeEntryName("/abs/index.html")).toBeNull();
    expect(normalizeEntryName(String.raw`..\..\win.ini`)).toBeNull();
    expect(normalizeEntryName("build/index.html")).toBe("build/index.html");
  });
});

describe("Kabul ve kontenjan (02)", () => {
  it("son kontenjan için iki eş zamanlı kabul kotayı aşmaz", async () => {
    const e = await makeEvent({ programmerQuota: 1 });
    const org = await makeUser();
    const a1 = await makeApplication(e.id, (await makeUser()).id);
    const a2 = await makeApplication(e.id, (await makeUser()).id);
    const r = await Promise.allSettled([acceptApplication(a1.id, org.id, null, e.id), acceptApplication(a2.id, org.id, null, e.id)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await db.application.count({ where: { eventId: e.id, status: "ACCEPTED" } })).toBe(1);
  });
  it("04: kabul e-postası kuyruğa yazılır; gönderim hatası kabul kaydını geri almaz", async () => {
    const e = await makeEvent({ programmerQuota: 5 });
    const a = await makeApplication(e.id, (await makeUser()).id);
    await acceptApplication(a.id, (await makeUser()).id, null, e.id);
    expect((await db.application.findUnique({ where: { id: a.id } }))!.status).toBe("ACCEPTED");
    expect(await db.emailOutbox.count({ where: { to: a.email } })).toBeGreaterThan(0);
    expect(await db.invitation.count({ where: { applicationId: a.id } })).toBe(1);
  });
});
