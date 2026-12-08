/**
 * BAÜN e-Devlet "NOT DÖKÜM BELGESİ" (transkript) ayrıştırıcı — saf fonksiyonlar, test edilebilir.
 *
 * PDF'ten çıkarılan metinden öğrenci no, ad soyad, fakülte, program, sınıf/dönem, öğrenim durumu,
 * GNO, başarılan kredi, belge tarihi/barkodu ve ders satırlarını okur.
 *
 * KVKK: T.C. kimlik numarası ve doğum tarihi bilinçli olarak OKUNMAZ ve SAKLANMAZ.
 * Not: Metin katmanı sahte üretilebilir; asıl doğrulama barkod numarasıyla
 * turkiye.gov.tr/belge-dogrulama üzerinden organizatör tarafından yapılır.
 */

export const GRADE_POINTS: Record<string, number> = { AA: 4, BA: 3.5, BB: 3, CB: 2.5, CC: 2, DC: 1.5, DD: 1, FD: 0.5, FF: 0 };

export type TranscriptCourse = {
  code: string; name: string; term: string; status: "Z" | "S"; credit: number; ects: number;
  grade: string; passed: boolean; inGpa: boolean;
};

export type Transcript = {
  studentNo: string; firstName: string; lastName: string; fullName: string;
  faculty: string; program: string; degree: string | null;
  classYear: number; semester: number | null; active: boolean; statusText: string;
  gpa: number; credits: number | null; issuedAt: string | null; barcode: string | null;
  courses: TranscriptCourse[];
};

export class TranscriptError extends Error {}

const TR_UP: Record<string, string> = { i: "İ", ı: "I" };
const trUpper = (s: string) => s.replace(/[iı]/g, (c) => TR_UP[c]).toUpperCase();
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const titleCase = (s: string) => clean(s).toLocaleLowerCase("tr-TR").replace(/(^|[\s-])(\p{L})/gu, (_, a, b: string) => a + b.toLocaleUpperCase("tr-TR"));

const COURSE_CODE = /^(\*\s*)?([A-ZÇĞİÖŞÜ]{2,6}[0-9]{0,2}[A-Z]{0,4}\d{1,4})\s+(.+)$/;
// "Z Tr 3 0 3 5 7.5CB G" | "Z Tr 0 0 0 4 0YT G" | "Z Tr 0 0 0 3 - --"
const COURSE_ROW = /^([ZS])\s+(\S+)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(?:(\d+(?:\.\d+)?)\s*([A-Z]{2})|-\s*(--))(?:\s+(.*))?$/;
const TERM = /^(\d{4}-\d{4})\s+(Güz|Bahar|Yaz)\s+Dönemi/;

function pick(text: string, ...res: RegExp[]): string | null {
  for (const re of res) { const m = text.match(re); if (m?.[1]) return clean(m[1]); }
  return null;
}

export function parseBaunTranscript(text: string): Transcript {
  const t = text.replace(/\r/g, "");
  const upper = trUpper(t);
  if (!upper.includes("BALIKESİR ÜNİVERSİTESİ") || !upper.includes("NOT DÖKÜM BELGESİ")) {
    throw new TranscriptError("Yüklenen dosya Balıkesir Üniversitesi not döküm belgesi (e-Devlet transkripti) değil.");
  }
  const lines = t.split("\n").map(clean).filter(Boolean);

  // Kimlik bloğu: etiketler ("Öğrenci No", "T.C. Kimlik No", "Adı", "Doğum Tarihi") ardından değerler aynı sırayla gelir.
  let studentNo = pick(t, /Öğrenci No\s*:\s*(\d{9,12})\b/);
  let firstName = pick(t, /\bAdı\s*:\s*([^\n(:]+)/);
  const di = lines.findIndex((l) => l === "Doğum Tarihi");
  if (di >= 0 && (!studentNo || !firstName)) {
    const vals = lines.slice(di + 1, di + 5);
    if (!studentNo && /^\d{9,12}$/.test(vals[0] ?? "")) studentNo = vals[0];
    if (!firstName && vals[2] && !/^[\d:/]/.test(vals[2])) firstName = vals[2];
  }
  const lastName = pick(t, /:\s*Soyadı\s+([^\n(]+)/, /Soyadı\s*(?:\(Surname\))?\s*:\s*([^\n(]+)/);
  if (!studentNo || !firstName || !lastName) throw new TranscriptError("Transkriptte öğrenci numarası veya ad soyad okunamadı. Lütfen e-Devlet'ten indirdiğiniz PDF'i (fotoğraf/tarama değil) yükleyin.");

  const faculty = pick(t, /Eğitim Birimi\s*:\s*([^\n(]+)/);
  const programRaw = pick(t, /Programı\/ABD\/ASD\s*:\s*([^\n(]+)/);
  if (!faculty || !programRaw) throw new TranscriptError("Transkriptte fakülte/program bilgisi okunamadı.");
  const program = programRaw.replace(/\s+(Pr|Prog|Programı)\.?$/i, "").trim();
  const degree = pick(t, /Akademik Derece Türü\s*:\s*([^\n(]+)/);

  const statusText = pick(t, /(Aktif Öğrenci|Pasif Öğrenci|Mezun|Kayıt Dondurmuş|İlişiği Kesilmiş)/) ?? "Bilinmiyor";
  const active = statusText === "Aktif Öğrenci";

  const cls = t.match(/Sınıfı\s*\/\s*Dönemi\s*:\s*(?:(\d)\.\s*Sınıf|(Hazırlık))\s*(?:\/\s*(\d+)\s*Dönem)?/);
  if (!cls) throw new TranscriptError("Transkriptte sınıf bilgisi okunamadı.");
  const classYear = cls[2] ? 0 : Number(cls[1]);
  const semester = cls[3] ? Number(cls[3]) : null;

  const gpaStr = pick(t, /GNO\s*:\s*(\d(?:[.,]\d+)?)/, /(\d(?:[.,]\d+)?)\s*:\s*\n?\s*Genel Not Ortalaması/, /Genel Not Ortalaması\s*:\s*(\d(?:[.,]\d+)?)/);
  const gpa = gpaStr ? Number(gpaStr.replace(",", ".")) : NaN;
  if (!Number.isFinite(gpa) || gpa < 0 || gpa > 4) throw new TranscriptError("Transkriptte genel not ortalaması (GNO) okunamadı.");

  const credStr = pick(t, /Başarılan Kredi\s*:?\s*(\d+(?:\.\d+)?)/);
  const issuedAt = pick(t, /(\d{2}\.\d{2}\.\d{4})\s*Belge Tarihi/, /Belge Tarihi\s*:?\s*(\d{2}\.\d{2}\.\d{4})/);
  const barcode = pick(t, /\b(YOKTR[A-Z0-9]{6,})\b/, /\b([A-Z0-9]{16,24})\b(?=[\s\S]*belge-dogrulama)/);

  // Ders satırları: kod+ad satırı, (İngilizce ad), ardından durum/kredi/not satırı
  const courses: TranscriptCourse[] = [];
  let term = "";
  let pending: { code: string; name: string; excluded: boolean } | null = null;
  for (const l of lines) {
    const tm = l.match(TERM);
    if (tm) { term = `${tm[1]} ${tm[2]}`; pending = null; continue; }
    const cm = l.match(COURSE_CODE);
    if (cm && !COURSE_ROW.test(l)) { pending = { code: cm[2], name: cm[3], excluded: !!cm[1] }; continue; }
    const rm = l.match(COURSE_ROW);
    if (rm && pending) {
      const grade = rm[8] ?? "--";
      const note = rm[10] ?? "";
      courses.push({
        code: pending.code, name: clean(pending.name), term, status: rm[1] as "Z" | "S",
        credit: Number(rm[5]), ects: Number(rm[6]), grade,
        passed: grade in GRADE_POINTS ? GRADE_POINTS[grade] >= 1 && !/\bKL\b/.test(note) : grade === "YT" || grade === "G",
        inGpa: !pending.excluded && grade in GRADE_POINTS,
      });
      pending = null;
    }
  }

  return {
    studentNo, firstName: titleCase(firstName), lastName: titleCase(lastName), fullName: `${titleCase(firstName)} ${titleCase(lastName)}`,
    faculty: titleCase(faculty), program: titleCase(program), degree, classYear, semester, active, statusText,
    gpa: Math.round(gpa * 100) / 100, credits: credStr ? Number(credStr) : null, issuedAt, barcode, courses,
  };
}

/** Başvuru kuralları: yalnızca aktif, hazırlık dışı BAÜN öğrencisi. */
export function assertTranscriptEligible(tr: Transcript) {
  if (!tr.active) throw new TranscriptError(`Transkripte göre öğrenim durumunuz "${tr.statusText}". Yalnızca aktif öğrenciler başvurabilir.`);
  if (tr.classYear < 1) throw new TranscriptError("Hazırlık sınıfı öğrencileri başvuramaz.");
}

/** Belge tarihi (gg.aa.yyyy) bugünden kaç gün önce. */
export function transcriptAgeDays(tr: Pick<Transcript, "issuedAt">, now = new Date()): number | null {
  const m = tr.issuedAt?.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return null;
  return Math.floor((now.getTime() - new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime()) / 864e5);
}

/** Her dersin yalnızca son denemesi (tekrar edilen derslerde son not geçerlidir). */
export function latestAttempts(courses: TranscriptCourse[]): TranscriptCourse[] {
  const map = new Map<string, TranscriptCourse>();
  for (const c of courses) map.set(c.code, c);
  return [...map.values()];
}

/** Programlama/yazılım ile ilgili ders adları (oyun geliştirme için teknik yetkinlik göstergesi). */
export const PROGRAMMING_COURSE = /program|algoritma|veri yap|yazilim|veritaban|nesne|oyun|web|internet|mobil|yapay zek|makine ogren|bilgisayar grafi|python|java|c\+\+|c#|unity|isletim sistem/;

/** Türkçe harfleri ASCII'ye katlayıp küçültür ("İşletim" → "isletim"). */
export const fold = (s: string) => s.toLocaleLowerCase("tr-TR").replace(/ı/g, "i").normalize("NFD").replace(/\p{M}/gu, "");

export function isProgrammingCourse(c: Pick<TranscriptCourse, "name">) { return PROGRAMMING_COURSE.test(fold(c.name)); }

export type ProgrammingSummary = { avg: number | null; score: number; courses: { code: string; name: string; grade: string; ects: number }[]; failedAttempts: number };

/**
 * Programlama dersleri puanı (0-100): ilgili derslerin son denemelerinin AKTS ağırlıklı not ortalaması / 4 × 100.
 * Notu harfli olmayan (G/YT/devam eden) dersler hesaba girmez. Hiç ders yoksa 0.
 */
export function programmingSummary(courses: TranscriptCourse[]): ProgrammingSummary {
  const prog = latestAttempts(courses).filter((c) => isProgrammingCourse(c) && c.grade in GRADE_POINTS);
  const failedAttempts = courses.filter((c) => isProgrammingCourse(c) && c.grade in GRADE_POINTS && !c.passed).length;
  const w = prog.reduce((s, c) => s + (c.ects || c.credit || 1), 0);
  const avg = w > 0 ? prog.reduce((s, c) => s + GRADE_POINTS[c.grade] * (c.ects || c.credit || 1), 0) / w : null;
  return {
    avg: avg === null ? null : Math.round(avg * 100) / 100,
    score: avg === null ? 0 : Math.round((avg / 4) * 1000) / 10,
    courses: prog.map((c) => ({ code: c.code, name: c.name, grade: c.grade, ects: c.ects })),
    failedAttempts,
  };
}

/** Veritabanında saklanan biçim (JSON) — kimlik numarası/doğum tarihi içermez. */
export type StoredTranscript = Omit<Transcript, never> & { parsedAt: string };

export function parseStoredTranscript(raw: string | null | undefined): StoredTranscript | null {
  if (!raw) return null;
  try { const j = JSON.parse(raw); return j && typeof j.studentNo === "string" && Array.isArray(j.courses) ? j : null; } catch { return null; }
}

/** Türkçe karakter/büyük-küçük harf duyarsız eşleştirme anahtarı (fakülte/bölüm eşleme için). */
export function nameKey(s: string) {
  return fold(s).replace(/\b(pr|prog|programi|bolumu)\.?$/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

/** Başvuru formunda gösterilen özet. */
export function transcriptPreview(tr: Transcript) {
  const prog = programmingSummary(tr.courses);
  return {
    fullName: tr.fullName, studentNo: tr.studentNo, faculty: tr.faculty, program: tr.program, classYear: tr.classYear, semester: tr.semester,
    gpa: tr.gpa, credits: tr.credits, statusText: tr.statusText, issuedAt: tr.issuedAt, courseCount: tr.courses.length,
    progAvg: prog.avg, progCourses: prog.courses.map((c) => `${c.name} (${c.grade})`),
  };
}
