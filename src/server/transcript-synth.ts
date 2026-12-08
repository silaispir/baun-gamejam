/**
 * SENTETİK transkript üretici — seed ve testler içindir.
 * BAÜN e-Devlet "Not Döküm Belgesi" düzenini taklit eder; gerçek öğrenci verisi KULLANILMAZ
 * (T.C. kimlik no alanı her zaman "00000000000", barkod "SENTETIK" ile başlar).
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

export type SynthCourse = { code: string; name: string; grade: string; credit?: number; ects?: number; elective?: boolean };
export type SynthTranscript = {
  studentNo: string; firstName: string; lastName: string;
  faculty: string; program: string; classYear: number | "Hazırlık"; semester?: number;
  status?: string; gpa: number; credits?: number; issued?: string; university?: string;
  terms: { title: string; courses: SynthCourse[] }[];
};

const POINTS: Record<string, number> = { AA: 4, BA: 3.5, BB: 3, CB: 2.5, CC: 2, DC: 1.5, DD: 1, FF: 0 };

/** Belgenin metin katmanı — gerçek belgedeki satır düzeniyle aynı. */
export function synthTranscriptLines(s: SynthTranscript): string[] {
  const out: string[] = [];
  const header = () => out.push(
    "Öğrenci No", "T.C. Kimlik No", "Adı", "Doğum Tarihi", s.studentNo, "00000000000", s.firstName.toLocaleUpperCase("tr-TR"), "01/01/2004", ":", ":", ":", ":",
    `(Surname) :Soyadı ${s.lastName.toLocaleUpperCase("tr-TR")}`,
    s.university ?? "BALIKESİR ÜNİVERSİTESİ", "NOT DÖKÜM BELGESİ", `${s.issued ?? "01.12.2026"}Belge Tarihi`, ":", `SENTETIK${s.studentNo.slice(-6)}XX`,
  );
  header();
  const cls = s.classYear === "Hazırlık" ? "Hazırlık" : `${s.classYear}. Sınıf`;
  out.push(
    `Eğitim Birimi :${s.faculty}`, `Programı/ABD/ASD :${s.program} Pr.`, "Akademik Derece Türü :Lisans",
    s.status ?? "Aktif Öğrenci", ":", "Öğrenim Durumu",
    `Sınıfı / Dönemi :${cls} / ${s.semester ?? 1} Dönem`, "Not Sistemi 4`lük Not Sistemi",
    `${s.gpa.toFixed(2)}:`, "Genel Not Ortalaması", `Başarılan Kredi ${s.credits ?? 60}:(Credits Completed)`,
  );
  s.terms.forEach((t, i) => {
    if (i > 0 && i % 2 === 0) { out.push(`${Math.ceil(i / 2)} 4/`); header(); }
    out.push(t.title, "Dersin Statüsü", "Not", "Puan", "Açıklama");
    for (const c of t.courses) {
      const cr = c.credit ?? 3, ects = c.ects ?? 5;
      const p = POINTS[c.grade];
      out.push(`${c.code} ${c.name}`, `(${c.name})`, `${c.elective ? "S" : "Z"} Tr ${cr} 0 ${cr} ${ects} ${p === undefined ? "0" : String(p * cr)}${c.grade} ${c.grade === "FF" ? "TKR KL" : "G"}`);
    }
  });
  out.push("GNO:", s.gpa.toFixed(2), "Bu belgenin doğruluğunu barkod numarası ile https://www.turkiye.gov.tr/belge-dogrulama adresinden kontrol edilebilir.");
  return out;
}

/** Sentetik transkripti metin katmanlı gerçek bir PDF olarak üretir (DejaVu, Türkçe karakter destekli). */
export async function synthTranscriptPdf(s: SynthTranscript): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(await readFile(path.join(process.cwd(), "assets", "fonts", "DejaVuSans.ttf")), { subset: true });
  const lines = synthTranscriptLines(s);
  let page = pdf.addPage([595, 842]);
  let y = 810;
  for (const l of lines) {
    if (y < 30) { page = pdf.addPage([595, 842]); y = 810; }
    page.drawText(l, { x: 36, y, size: 8, font });
    y -= 11;
  }
  page.drawText("SENTETİK BELGE — gerçek öğrenci verisi değildir", { x: 36, y: 14, size: 7, font });
  return Buffer.from(await pdf.save());
}
