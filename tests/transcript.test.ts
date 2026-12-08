import { describe, it, expect } from "vitest";
import { parseBaunTranscript, assertTranscriptEligible, programmingSummary, latestAttempts, TranscriptError, nameKey, transcriptAgeDays } from "@/server/transcript";
import { synthTranscriptLines, synthTranscriptPdf, type SynthTranscript } from "@/server/transcript-synth";
import { readTranscriptPdf } from "@/server/transcript-pdf";

// Tamamen sentetik öğrenci — gerçek veri yok
const base: SynthTranscript = {
  studentNo: "202399900011", firstName: "Deniz", lastName: "Örnekoğlu",
  faculty: "Mühendislik Fakültesi", program: "Bilgisayar Mühendisliği", classYear: 3, semester: 5, gpa: 3.12, credits: 92, issued: "01.12.2026",
  terms: [
    { title: "2024-2025 Güz Dönemi", courses: [
      { code: "BIL1103", name: "Programlama I", grade: "FF" },
      { code: "MAT1101", name: "Matematik I", grade: "CC" },
      { code: "TDI1101", name: "Türk Dili I", grade: "AA", credit: 2, ects: 2 },
    ] },
    { title: "2024-2025 Bahar Dönemi", courses: [
      { code: "BIL1208", name: "Programlama II", grade: "BA" },
      { code: "BIL2107", name: "Veri Yapıları ve Algoritmalar", grade: "CB" },
    ] },
    { title: "2025-2026 Güz Dönemi", courses: [
      { code: "BIL1103", name: "Programlama I", grade: "AA" },
      { code: "BIL3208", name: "İşletim Sistemleri", grade: "BB" },
      { code: "BMM3105", name: "Python Programlama", grade: "AA", elective: true },
    ] },
  ],
};
const text = (o: Partial<SynthTranscript> = {}) => synthTranscriptLines({ ...base, ...o }).join("\n");

describe("BAÜN transkript ayrıştırıcı", () => {
  it("kimlik, akademik bilgi ve GNO'yu okur; TC kimlik no saklanmaz", () => {
    const t = parseBaunTranscript(text());
    expect(t).toMatchObject({
      studentNo: "202399900011", fullName: "Deniz Örnekoğlu", faculty: "Mühendislik Fakültesi", program: "Bilgisayar Mühendisliği",
      classYear: 3, semester: 5, active: true, gpa: 3.12, credits: 92, issuedAt: "01.12.2026",
    });
    expect(JSON.stringify(t)).not.toContain("00000000000");
    expect(JSON.stringify(t)).not.toContain("01/01/2004");
  });

  it("ders satırlarını, tekrar edilen dersleri ve seçmelileri çözer", () => {
    const t = parseBaunTranscript(text());
    expect(t.courses).toHaveLength(8);
    const first = t.courses.find((c) => c.code === "BIL1103")!;
    expect(first).toMatchObject({ grade: "FF", passed: false, term: "2024-2025 Güz" });
    expect(latestAttempts(t.courses).find((c) => c.code === "BIL1103")!.grade).toBe("AA");
    expect(t.courses.find((c) => c.code === "BMM3105")!.status).toBe("S");
  });

  it("programlama dersleri puanı: son denemeler, AKTS ağırlıklı, Türkçe harf duyarsız", () => {
    const p = programmingSummary(parseBaunTranscript(text()).courses);
    // Programlama I (AA), Programlama II (BA), Veri Yapıları (CB), İşletim Sistemleri (BB), Python (AA) — hepsi 5 AKTS
    expect(p.courses.map((c) => c.code).sort()).toEqual(["BIL1103", "BIL1208", "BIL2107", "BIL3208", "BMM3105"]);
    expect(p.avg).toBe(3.4);
    expect(p.score).toBe(85);
    expect(p.failedAttempts).toBe(1);
    expect(programmingSummary([]).score).toBe(0);
  });

  it("başka üniversite / transkript olmayan belge reddedilir", () => {
    expect(() => parseBaunTranscript(text({ university: "ÖRNEK ÜNİVERSİTESİ" }))).toThrow(TranscriptError);
    expect(() => parseBaunTranscript("Rastgele bir PDF metni")).toThrow(/not döküm/);
  });

  it("aktif olmayan ve hazırlık öğrencileri başvuramaz", () => {
    expect(() => assertTranscriptEligible(parseBaunTranscript(text({ status: "Mezun" })))).toThrow(/aktif/);
    expect(() => assertTranscriptEligible(parseBaunTranscript(text({ classYear: "Hazırlık" })))).toThrow(/Hazırlık/);
    expect(() => assertTranscriptEligible(parseBaunTranscript(text()))).not.toThrow();
  });

  it("gerçek PDF dosyasından (metin katmanı) uçtan uca okur", async () => {
    const pdf = await synthTranscriptPdf(base);
    const t = await readTranscriptPdf(pdf);
    expect(t.studentNo).toBe("202399900011");
    expect(t.gpa).toBe(3.12);
    expect(t.courses).toHaveLength(8);
  });

  it("yardımcılar: ad eşleme anahtarı ve belge yaşı", () => {
    expect(nameKey("Bilgisayar Mühendisliği Pr.")).toBe(nameKey("BİLGİSAYAR MÜHENDİSLİĞİ"));
    expect(transcriptAgeDays({ issuedAt: "01.12.2026" }, new Date(2026, 11, 8))).toBe(7);
  });
});
