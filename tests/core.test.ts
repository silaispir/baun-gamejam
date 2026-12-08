import { describe, it, expect } from "vitest";
import { toCsv } from "@/lib/csv";
import { eventPhase, parseCfg, teamConfigSchema, selectionConfigSchema } from "@/lib/settings";
import { isUniversityEmail, phoneSchema, studentNoSchema, githubUrl } from "@/lib/validators";
import { safeDisplayName } from "@/lib/files";
import { escapeHtml, renderTemplate } from "@/lib/mail";
import { safeAction, AppError } from "@/lib/errors";

describe("Doğrulama", () => {
  it("yalnızca BAÜN e-posta alan adlarını kabul eder", () => {
    expect(isUniversityEmail("202212345@ogr.balikesir.edu.tr")).toBe(true);
    expect(isUniversityEmail("hoca@balikesir.edu.tr")).toBe(true);
    expect(isUniversityEmail("biri@gmail.com")).toBe(false);
    expect(isUniversityEmail("x@ogr.balikesir.edu.tr.evil.com")).toBe(false);
  });
  it("telefon, öğrenci no ve GitHub biçimlerini doğrular", () => {
    expect(phoneSchema.safeParse("0532 123 45 67").success).toBe(true);
    expect(phoneSchema.safeParse("12345").success).toBe(false);
    expect(studentNoSchema.safeParse("202212345").success).toBe(true);
    expect(studentNoSchema.safeParse("abc").success).toBe(false);
    expect(githubUrl.safeParse("https://github.com/octocat").success).toBe(true);
    expect(githubUrl.safeParse("javascript:alert(1)").success).toBe(false);
  });
});

describe("Güvenlik yardımcıları", () => {
  it("CSV formül enjeksiyonunu nötrler", () => {
    const csv = toCsv([{ a: "=HYPERLINK(\"http://x\")", b: "+1", c: "normal" }]);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("'+1");
  });
  it("dosya adındaki yol karakterlerini temizler", () => {
    expect(safeDisplayName("../../etc/passwd")).not.toContain("/");
    expect(safeDisplayName("..\\..\\win.ini")).not.toContain("\\");
  });
  it("e-posta şablon değişkenlerini HTML-escape eder", () => {
    expect(escapeHtml("<script>")).toBe("&lt;script&gt;");
    expect(renderTemplate("Merhaba {{name}}", { name: "<img src=x onerror=1>" })).not.toContain("<img");
  });
  it("beklenmeyen hataları maskeler, iş hatalarını gösterir", async () => {
    const r1 = await safeAction(async () => { throw new Error("db password leaked"); });
    expect(r1.ok).toBe(false);
    expect(!r1.ok && r1.error).not.toContain("password");
    const r2 = await safeAction(async () => { throw new AppError("Kontenjan dolu"); });
    expect(!r2.ok && r2.error).toBe("Kontenjan dolu");
  });
});

describe("Yapılandırma", () => {
  it("bozuk JSON yapılandırmasında varsayılanlara döner", () => {
    expect(parseCfg(selectionConfigSchema, "{bozuk").priorityYears).toEqual([2, 3]);
  });
  it("geçersiz takım ayarını reddeder", () => {
    expect(teamConfigSchema.safeParse({ teamCount: 0, programmersPerTeam: 2, designersPerTeam: 1 }).success).toBe(false);
  });
  it("etkinlik aşamasını tarihlere göre hesaplar", () => {
    const D = 864e5, n = Date.now();
    const base = { status: "PUBLISHED", applicationStart: new Date(n - 2 * D), applicationEnd: new Date(n + D), trainingStart: new Date(n + 2 * D), trainingEnd: new Date(n + 3 * D), jamStart: new Date(n + 4 * D), jamEnd: new Date(n + 5 * D), resultsAt: new Date(n + 6 * D) };
    expect(eventPhase(base)).toBe("APPLICATION");
    expect(eventPhase({ ...base, status: "DRAFT" })).toBe("DRAFT");
    expect(eventPhase(base, new Date(n + 4.5 * D))).toBe("JAM");
    expect(eventPhase(base, new Date(n + 7 * D))).toBe("COMPLETED");
  });
});
