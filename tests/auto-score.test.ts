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

describe("transkript tabanlı kriterler", async () => {
  const { autoCriterionValue, appliesTo } = await import("@/server/auto-score");
  const { parseBaunTranscript } = await import("@/server/transcript");
  const { synthTranscriptLines } = await import("@/server/transcript-synth");
  const tr = parseBaunTranscript(synthTranscriptLines({
    studentNo: "202399900022", firstName: "Ada", lastName: "Sentetik", faculty: "Mühendislik Fakültesi", program: "Bilgisayar Mühendisliği", classYear: 2, gpa: 3, issued: "01.12.2026",
    terms: [{ title: "2025-2026 Güz Dönemi", courses: [{ code: "BIL1103", name: "Programlama I", grade: "BA" }, { code: "MAT1101", name: "Matematik I", grade: "CC" }] }],
  }).join("\n"));
  it("PROG: programlama dersleri ortalaması/4×100; transkript yoksa 0", () => {
    expect(autoCriterionValue("PROG", { gpa: 3, githubSummary: null, transcriptData: JSON.stringify(tr) })).toBe(87.5);
    expect(autoCriterionValue("PROG", { gpa: 3, githubSummary: null, transcriptData: null })).toBe(0);
  });
  it("kategoriye özel kriter yalnızca o kategoriye uygulanır", () => {
    expect(appliesTo({ category: "PROGRAMMER" }, "PROGRAMMER")).toBe(true);
    expect(appliesTo({ category: "PROGRAMMER" }, "DESIGNER")).toBe(false);
    expect(appliesTo({ category: "ALL" }, "DESIGNER")).toBe(true);
  });
});
