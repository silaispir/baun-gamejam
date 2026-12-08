import { describe, it, expect } from "vitest";
import { githubScore, autoCriterionValue } from "@/server/auto-score";

const base = { login: "x", name: null, profileUrl: "", followers: 0, languages: [], lastActivity: null, fetchedAt: "" };
describe("Otomatik seçim kriterleri (04)", () => {
  it("GitHub puanı: aktif ve çok dilli profil yüksek, boş profil düşük", () => {
    const now = Date.now();
    const strong = githubScore({ ...base, publicRepos: 25, followers: 30, languages: [1, 2, 3, 4].map((i) => ({ name: `L${i}`, count: 1 })), lastActivity: new Date(now - 5 * 864e5).toISOString() }, now)!;
    expect(strong.total).toBe(100);
    expect(githubScore({ ...base, publicRepos: 0 }, now)!.total).toBe(0);
    expect(githubScore(null)).toBeNull();
  });
  it("GNO 4 üzerinden 0-100'e çevrilir; GitHub verisi yoksa 0; manuel kriter null", () => {
    expect(autoCriterionValue("GPA", { gpa: 3, githubSummary: null })).toBe(75);
    expect(autoCriterionValue("GITHUB", { gpa: 3, githubSummary: null })).toBe(0);
    expect(autoCriterionValue("MANUAL", { gpa: 3, githubSummary: null })).toBeNull();
  });
});
