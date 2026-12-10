/**
 * SENTETİK demo verisi — gerçek öğrenci verisi içermez.
 * 4 etkinlik: (1) başvurusu açık, (2) Game Jam aşamasında, (3) tamamlanmış, (4) arşivlenmiş.
 * Tüm demo hesapların şifresi: Demo12345!
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes, createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { synthTranscriptPdf, synthTranscriptLines, type SynthTranscript, type SynthCourse } from "../src/server/transcript-synth";
import { parseBaunTranscript } from "../src/server/transcript";

const PRIVATE_DIR = path.join(process.cwd(), "storage", "private");
mkdirSync(PRIVATE_DIR, { recursive: true });
const db = new PrismaClient();
const DAY = 864e5;
const now = Date.now();
const d = (days: number, hour = 10) => { const x = new Date(now + days * DAY); x.setHours(hour, 0, 0, 0); return x; };

let s = 42;
const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]!;

const FIRST = ["Ahmet", "Ayşe", "Mehmet", "Zeynep", "Emre", "Elif", "Can", "Selin", "Burak", "Ece", "Mert", "İrem", "Kerem", "Duru", "Onur", "Defne", "Arda", "Sude", "Barış", "Ceren", "Yusuf", "Nehir", "Eren", "Melis", "Kaan", "Buse", "Ozan", "Gizem", "Tolga", "Şevval", "Umut", "Pelin", "Cem", "Derin", "Efe", "İpek", "Alp", "Ilgın", "Batu", "Ezgi"];
const LAST = ["Yılmaz", "Kaya", "Demir", "Şahin", "Çelik", "Yıldız", "Aydın", "Öztürk", "Arslan", "Doğan", "Kılıç", "Aslan", "Çetin", "Koç", "Kurt", "Özdemir", "Polat", "Erdoğan", "Güneş", "Aksoy"];

const FACULTIES: Record<string, string[]> = {
  "Mühendislik Fakültesi": ["Bilgisayar Mühendisliği", "Elektrik-Elektronik Mühendisliği", "Endüstri Mühendisliği", "Makine Mühendisliği"],
  "Güzel Sanatlar Fakültesi": ["Grafik Tasarımı", "Resim", "Geleneksel Türk Sanatları"],
  "Fen Edebiyat Fakültesi": ["Matematik", "Fizik", "Türk Dili ve Edebiyatı"],
  "Necatibey Eğitim Fakültesi": ["Bilgisayar ve Öğretim Teknolojileri Eğitimi", "Matematik Eğitimi"],
  "Balıkesir Meslek Yüksekokulu": ["Bilgisayar Programcılığı", "Grafik Tasarımı"],
};


// ── Sentetik transkript üretimi (BAÜN e-Devlet not döküm belgesi formatında; gerçek veri yok) ──
const GRADES = ["AA", "BA", "BB", "CB", "CC", "DC", "DD", "FF"];
const GP: Record<string, number> = { AA: 4, BA: 3.5, BB: 3, CB: 2.5, CC: 2, DC: 1.5, DD: 1, FF: 0 };
const gradeFor = (level: number) => GRADES[Math.max(0, Math.min(7, Math.round((1 - level) * 5 + (rnd() - 0.5) * 3)))]!;
const CS_TERMS: [string, string, boolean?][][] = [
  [["BIL1103", "Programlama I", true], ["BIL1105", "Lineer Cebir"], ["MAT1101", "Matematik I"], ["FIZ1101", "Fizik I"], ["TDI1101", "Türk Dili I"]],
  [["BIL1208", "Programlama II", true], ["BIL1206", "Ayrık Matematik"], ["MAT1202", "Matematik II"], ["IST1202", "İstatistik"]],
  [["BIL2107", "Veri Yapıları ve Algoritmalar", true], ["BIL2109", "Nesneye Yönelik Programlama", true], ["BIL2103", "Elektronik Devreler"], ["BIL2101", "Diferansiyel Denklemler"]],
  [["BIL2206", "Görsel Programlama", true], ["BIL2210", "İnternet Programlama", true], ["BIL2208", "Nümerik Analiz"], ["BIL2202", "Sayısal Tasarım"]],
  [["BIL3109", "Veritabanı Yönetim Sistemleri", true], ["BMM3105", "Python Programlama", true], ["BIL3103", "Bilgisayar Ağları"], ["BIL3101", "Bilgisayar Organizasyonu"]],
  [["BIL3208", "İşletim Sistemleri", true], ["BIL3210", "Algoritma Analizi", true], ["BIL3202", "Mikroişlemciler ve Denetleyiciler"]],
  [["BIL4101", "Oyun Programlama", true], ["BIL4103", "Yapay Zeka", true], ["BIL4105", "Yazılım Mühendisliği", true]],
];
const OTHER_TERMS: [string, string, boolean?][][] = [
  [["MAT1101", "Matematik I"], ["BIL1001", "Temel Bilgi Teknolojileri"], ["TDI1101", "Türk Dili I"], ["YDI1101", "Yabancı Dil I"]],
  [["MAT1202", "Matematik II"], ["PRG1202", "Algoritma ve Programlamaya Giriş", true], ["TDI1201", "Türk Dili II"]],
  [["GRT2101", "Temel Tasarım"], ["GRT2103", "Tipografi"], ["GRT2105", "Desen"]],
  [["GRT2202", "Dijital Görüntü İşleme"], ["WEB2204", "Web Tasarımı", true], ["GRT2206", "İllüstrasyon"]],
  [["GRT3101", "Hareketli Grafik"], ["GRT3103", "3B Modelleme"], ["MOB3105", "Mobil Uygulama Geliştirme", true]],
  [["GRT3202", "Kullanıcı Arayüzü Tasarımı"], ["GRT3204", "Animasyon"]],
  [["GRT4101", "Oyun Sanatı ve Karakter Tasarımı"], ["GRT4103", "Portfolyo"]],
];
export function makeTranscript(st: { studentNo: string; name: string; year: number; dep: string; cat: string }, faculty: string, skill: number, gpaHint?: number): SynthTranscript {
  const cs = /Bilgisayar|Programcılığı/.test(st.dep);
  const pool = cs ? CS_TERMS : OTHER_TERMS;
  const nTerms = Math.min(pool.length, Math.max(1, st.year * 2 - 1));
  const terms: SynthTranscript["terms"] = [];
  const all: SynthCourse[] = [];
  for (let i = 0; i < nTerms; i++) {
    const y = 2026 - st.year + Math.floor(i / 2);
    const courses: SynthCourse[] = pool[i]!.map(([code, name, prog]) => ({ code, name, grade: gradeFor(prog ? skill : (gpaHint ?? 3) / 4) }));
    terms.push({ title: `${y}-${y + 1} ${i % 2 === 0 ? "Güz" : "Bahar"} Dönemi`, courses });
    all.push(...courses);
  }
  // Kalınan dersler bir sonraki dönemde tekrar alınır
  const failed = all.filter((c) => c.grade === "FF");
  if (failed.length && terms.length > 1) terms[terms.length - 1]!.courses.push(...failed.map((c) => ({ ...c, grade: gradeFor(skill) === "FF" ? "DD" : gradeFor(skill) })));
  const last = new Map<string, string>();
  for (const t of terms) for (const c of t.courses) last.set(c.code, c.grade);
  const gs = [...last.values()];
  const gpa = Math.round((gs.reduce((a, g) => a + GP[g]!, 0) / gs.length) * 100) / 100;
  const [firstName, ...rest] = st.name.split(" ");
  return {
    studentNo: st.studentNo, firstName: firstName!, lastName: rest.join(" ") || "Öğrenci", faculty, program: st.dep, classYear: st.year, semester: st.year * 2 - 1,
    gpa, credits: gs.filter((g) => g !== "FF").length * 3, issued: new Date(now - 3 * DAY).toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" }), terms,
  };
}

async function main() {
  console.log("Veritabanı temizleniyor…");
  // Bağımlılık sırasına göre temizlik (cascade çoğunu halleder)
  await db.auditLog.deleteMany(); await db.emailOutbox.deleteMany(); await db.emailTemplate.deleteMany();
  await db.event.deleteMany(); await db.user.deleteMany(); await db.department.deleteMany(); await db.faculty.deleteMany();
  await db.storedFile.deleteMany(); await db.rateLimit.deleteMany();

  const hash = await bcrypt.hash("Demo12345!", 10);

  // Fakülte/bölümler
  const deps: { id: string; facultyId: string; name: string }[] = [];
  for (const [f, ds] of Object.entries(FACULTIES)) {
    const fac = await db.faculty.create({ data: { name: f } });
    for (const name of ds) deps.push(await db.department.create({ data: { name, facultyId: fac.id } }));
  }
  const depBy = (name: string) => deps.find((x) => x.name === name)!;
  const facName = new Map((await db.faculty.findMany()).map((f) => [f.id, f.name]));

  // Personel
  const mk = (email: string, name: string, extra: Record<string, unknown> = {}) =>
    db.user.create({ data: { email, name, passwordHash: hash, emailVerifiedAt: new Date(), ...extra } });
  const admin = await mk("admin@balikesir.edu.tr", "Sistem Yöneticisi", { systemRole: "ADMIN" });
  const org1 = await mk("organizator@balikesir.edu.tr", "Dr. Öğr. Üyesi Deniz Aksoy");
  const org2 = await mk("organizator2@balikesir.edu.tr", "Arş. Gör. Gökhan Tuna");
  const ins1 = await mk("egitmen@balikesir.edu.tr", "Volkan Er (Unity)");
  const ins2 = await mk("egitmen2@example.com", "Nazlı Ekin (Oyun Tasarımı)");
  const ast1 = await mk("yardimci@balikesir.edu.tr", "Berk Sarı (Yardımcı Eğitmen)");
  const jury1 = await mk("juri@example.com", "Hakan Oral (Jüri)");
  const jury2 = await mk("juri2@example.com", "Seda Uçar (Jüri)");

  // Öğrenciler
  const students: { id: string; name: string; email: string; studentNo: string; cat: string; year: number; gpa: number; dep: string; skill: number }[] = [];
  for (let i = 0; i < 40; i++) {
    const name = `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`;
    const studentNo = `2022${String(100000 + i * 37).slice(-5)}${i % 10}`.slice(0, 10);
    const email = `${studentNo}@ogr.balikesir.edu.tr`;
    const cat = i % 3 === 2 ? "DESIGNER" : "PROGRAMMER";
    const dep = cat === "DESIGNER" ? pick(["Grafik Tasarımı", "Resim", "Bilgisayar ve Öğretim Teknolojileri Eğitimi"]) : pick(["Bilgisayar Mühendisliği", "Bilgisayar Mühendisliği", "Elektrik-Elektronik Mühendisliği", "Bilgisayar Programcılığı", "Matematik"]);
    const u = await mk(email, name, { studentNo, phone: `05${30 + (i % 9)}${String(1000000 + i * 7919).slice(-7)}` });
    students.push({ id: u.id, name, email, studentNo, cat, year: 1 + (i % 4), gpa: Math.round((2 + rnd() * 2) * 100) / 100, dep, skill: 0.25 + rnd() * 0.75 });
  }
  const demoStudent = await mk("ogrenci@ogr.balikesir.edu.tr", "Demo Öğrenci", { studentNo: "202299999" });
  const demoParticipant = students[0]!; // Jam etkinliğinde katılımcı
  await db.user.update({ where: { id: demoParticipant.id }, data: { email: "katilimci@ogr.balikesir.edu.tr" } });
  demoParticipant.email = "katilimci@ogr.balikesir.edu.tr";

  // Genel e-posta şablonları
  await db.emailTemplate.createMany({ data: [
    { key: "APPLICATION_RECEIVED", subject: "{{event}} başvurunuz alındı", body: "Merhaba {{name}},\n\n{{event}} başvurunuz başarıyla alındı. Başvuru durumunuzu panelinizden takip edebilirsiniz:\n{{link}}" },
    { key: "ACCEPTED", subject: "Tebrikler! {{event}} için kabul edildiniz", body: "Merhaba {{name}},\n\n{{event}} etkinliğine kabul edildiniz. Lütfen son tarihten önce katılımınızı onaylayın:\n{{link}}" },
    { key: "WAITLIST", subject: "{{event}} — yedek listedesiniz", body: "Merhaba {{name}},\n\nBaşvurunuz yedek listeye alındı. Kontenjan açılırsa size haber vereceğiz." },
    { key: "REJECTED", subject: "{{event}} başvuru sonucu", body: "Merhaba {{name}},\n\nBu yıl başvurunuzu kabul edemedik. Gelecek etkinliklerde önceliklendirileceksiniz." },
  ] });

  // ── Etkinlik fabrikası ──
  type EvOpts = { slug: string; name: string; year: number; status: string; off: number; theme: { primary: string; accent: string; bg: string; text: string; font: string; layout: string }; jamTheme: string };
  async function createEvent(o: EvOpts) {
    const e = await db.event.create({
      data: {
        slug: o.slug, name: o.name, year: o.year, status: o.status,
        description: "Balıkesir Üniversitesi öğrencilerine yönelik, eğitim kampıyla başlayıp 48 saatlik Game Jam ile sona eren oyun geliştirme etkinliği. Programcılar ve tasarımcılar karma takımlarda bir araya gelerek sıfırdan oyun geliştirir.",
        location: "BAÜN Çağış Yerleşkesi, Mühendislik Fakültesi B Blok", contact: "gamejam@balikesir.edu.tr",
        rules: "• Oyunlar etkinlik süresince sıfırdan geliştirilmelidir.\n• Hazır varlıklar (asset) lisansına uygun kullanılmalı ve belirtilmelidir.\n• Takımlar 2 programcı ve 1 tasarımcıdan oluşur.\n• Teslim son tarihinden sonra yapılan değişiklikler değerlendirilmez.",
        applicationStart: d(o.off - 40), applicationEnd: d(o.off - 25), trainingStart: d(o.off - 20, 9), trainingEnd: d(o.off - 6, 18),
        jamStart: d(o.off - 2, 9), jamEnd: d(o.off, 9), resultsAt: d(o.off + 1, 15), submissionDeadline: d(o.off, 9),
        programmerQuota: 12, designerQuota: 6, teamConfig: JSON.stringify({ teamCount: 6, programmersPerTeam: 2, designersPerTeam: 1 }),
        jamTheme: o.jamTheme, themeRevealAt: d(o.off - 2, 9), jamRules: "48 saat. Tema açılış töreninde açıklanır. Takım başına bir oyun.",
        creativeConfig: JSON.stringify({ fields: [{ kind: "CONCEPT", count: 2, label: "Kavram" }, { kind: "COLOR", count: 2, label: "Renk" }, { kind: "SENTENCE", count: 1, label: "Cümle" }], deadline: d(o.off - 5).toISOString() }),
      },
    });
    await db.eventTheme.create({ data: { eventId: e.id, version: 1, isActive: true, primaryColor: o.theme.primary, accentColor: o.theme.accent, bgColor: o.theme.bg, textColor: o.theme.text, font: o.theme.font, layout: o.theme.layout } });
    for (const [userId, role] of [[org1.id, "ORGANIZER"], [org2.id, "ORGANIZER"], [ins1.id, "INSTRUCTOR"], [ins2.id, "INSTRUCTOR"], [ast1.id, "ASSISTANT"], [jury1.id, "JURY"], [jury2.id, "JURY"]] as const)
      await db.eventRole.create({ data: { eventId: e.id, userId, role } });
    await db.faq.createMany({ data: [
      { eventId: e.id, question: "Kimler başvurabilir?", answer: "Balıkesir Üniversitesi'nin tüm fakülte ve yüksekokullarında kayıtlı öğrenciler.", order: 1 },
      { eventId: e.id, question: "Daha önce oyun geliştirmiş olmam gerekiyor mu?", answer: "Hayır. Eğitim kampı temel konuları kapsar; motivasyonunuz ve öğrenme isteğiniz önemlidir.", order: 2 },
      { eventId: e.id, question: "Ücretli mi?", answer: "Etkinlik tamamen ücretsizdir. Yemek ve ikram sponsorlarımız tarafından karşılanır.", order: 3 },
    ] });
    const sp1 = await db.sponsor.create({ data: { eventId: e.id, name: "Pixel Forge Studio", category: "Ana Sponsor", url: "https://example.com", cashAmount: 2500000 } });
    await db.sponsor.create({ data: { eventId: e.id, name: "Balıkesir Teknokent", category: "Destekçi", inKind: "Çalışma alanı ve internet" } });
    await db.budgetItem.createMany({ data: [
      { eventId: e.id, type: "INCOME", category: "Sponsorluk", amount: 2500000, description: "Pixel Forge Studio nakdi destek", sponsorId: sp1.id },
      { eventId: e.id, type: "EXPENSE", category: "Yemek/İkram", amount: 860000, description: "Jam süresince yemek" },
      { eventId: e.id, type: "EXPENSE", category: "Ödül", amount: 600000, description: "Ödül kartları" },
    ] });
    // Kriterler
    for (const [i, [n, w, src, cat]] of ([["Motivasyon", 2, "MANUAL", "ALL"], ["Teknik yetkinlik / Portfolyo", 3, "MANUAL", "ALL"], ["GitHub aktivitesi", 2, "GITHUB", "PROGRAMMER"], ["Programlama dersleri (transkript)", 2, "PROG", "PROGRAMMER"], ["Akademik başarı (GNO)", 1, "GPA", "ALL"]] as const).entries())
      await db.criterion.create({ data: { eventId: e.id, scope: "SELECTION", source: src, category: cat, name: n, weight: w, order: i } });
    for (const [i, [n, w]] of ([["Temaya uygunluk", 2], ["Oynanış", 3], ["Görsel/işitsel", 2], ["Özgünlük", 2], ["Teknik", 1]] as const).entries())
      await db.criterion.create({ data: { eventId: e.id, scope: "JURY", name: n, weight: w, order: i } });
    // Tarifeler (kuruş/saat)
    await db.rateCard.createMany({ data: [{ eventId: e.id, role: "INSTRUCTOR", hourlyRate: 150000 }, { eventId: e.id, role: "ASSISTANT", hourlyRate: 60000 }, { eventId: e.id, role: "INSTRUCTOR", userId: ins1.id, hourlyRate: 200000 }] });
    return e;
  }

  async function addApplication(eventId: string, st: (typeof students)[number], status: string, extra: Record<string, unknown> = {}) {
    const dep = depBy(st.dep);
    const synth = makeTranscript(st, facName.get(dep.facultyId)!, st.skill, st.gpa);
    const tr = parseBaunTranscript(synthTranscriptLines(synth).join("\n"));
    st.gpa = tr.gpa;
    const pdf = await synthTranscriptPdf(synth);
    const storageKey = `seed-${randomBytes(8).toString("hex")}.pdf`;
    writeFileSync(path.join(PRIVATE_DIR, storageKey), pdf);
    const f = await db.storedFile.create({ data: { ownerId: st.id, kind: "TRANSCRIPT", visibility: "PRIVATE", storageKey, originalName: "not-doküm-belgesi.pdf", mime: "application/pdf", size: pdf.length, sha256: createHash("sha256").update(pdf).digest("hex") } });
    return db.application.create({ data: {
      eventId, userId: st.id, fullName: tr.fullName, studentNo: st.studentNo, phone: "05300000000", email: st.email, facultyId: dep.facultyId, departmentId: dep.id,
      classYear: tr.classYear, gpa: tr.gpa, transcriptData: JSON.stringify({ ...tr, parsedAt: new Date().toISOString() }), category: st.cat, transcriptId: f.id, github: st.cat === "PROGRAMMER" ? "https://github.com/octocat" : null,
      portfolio: st.cat === "DESIGNER" ? "https://www.behance.net/" : null, experience: pick(["Unity ile küçük bir platform oyunu yaptım.", "Daha önce oyun geliştirmedim ama Python biliyorum.", "Godot ile 2 jam'e katıldım.", "Illustrator ve Aseprite ile piksel sanat çalışıyorum."]),
      tools: st.cat === "PROGRAMMER" ? "C#, Unity, Git" : "Figma, Aseprite, Blender", motivation: "Takım halinde gerçek bir oyun üretme deneyimi kazanmak istiyorum.",
      status, studentVerified: status !== "SUBMITTED", ...extra,
    } });
  }

  // ── (4) Arşivlenmiş 2024 ──
  const ev4 = await createEvent({ slug: "game-jam-2024", name: "BAÜN Game Jam 2024", year: 2024, status: "ARCHIVED", off: -700, jamTheme: "Tek Tuş", theme: { primary: "#334155", accent: "#e11d48", bg: "#f4f4f2", text: "#111827", font: "Space Grotesk", layout: "minimal" } });
  // ── (3) Tamamlanmış 2025 ──
  const ev3 = await createEvent({ slug: "game-jam-2025", name: "BAÜN Game Jam 2025", year: 2025, status: "PUBLISHED", off: -330, jamTheme: "Döngü", theme: { primary: "#0f766e", accent: "#d97706", bg: "#f5f6f3", text: "#0f1c1a", font: "Outfit", layout: "split" } });
  // ── (2) Jam aşamasında ──
  const ev2 = await createEvent({ slug: "kis-kampi-2026", name: "Kış Kampı & Game Jam 2026", year: 2026, status: "PUBLISHED", off: 1, jamTheme: "Yankı", theme: { primary: "#4f6bff", accent: "#ff8048", bg: "#0e1320", text: "#e8ebf2", font: "Space Grotesk", layout: "hero" } });
  // ── (1) Başvurusu açık ──
  const ev1 = await createEvent({ slug: "bahar-jam-2027", name: "Bahar Game Jam 2027", year: 2027, status: "PUBLISHED", off: 60, jamTheme: "Gizli", theme: { primary: "#2540c8", accent: "#e06228", bg: "#f7f8fa", text: "#0f172a", font: "Space Grotesk", layout: "hero" } });
  await db.event.update({ where: { id: ev1.id }, data: { applicationStart: d(-5), applicationEnd: d(12, 23) } });
  // Taslak etkinlik (yayın önizlemesi için)
  await createEvent({ slug: "yaz-okulu-2027", name: "Yaz Oyun Okulu 2027 (Taslak)", year: 2027, status: "DRAFT", off: 200, jamTheme: "—", theme: { primary: "#b45309", accent: "#1f40c4", bg: "#faf7f2", text: "#1c1410", font: "Rubik", layout: "split" } });

  // Geçmiş etkinlikler: bazı öğrenciler reddedilmiş → yeni başvurularında öncelik
  for (const [i, st] of students.slice(18, 30).entries()) await addApplication(ev3.id, st, i % 2 ? "REJECTED" : "ACCEPTED");
  for (const st of students.slice(30, 36)) await addApplication(ev4.id, st, "ACCEPTED");

  // Demo öğrencinin 2025'te reddedilmiş başvurusu → 2027 başvurusunda "önceki ret" önceliği alır
  await addApplication(ev3.id, { id: demoStudent.id, name: demoStudent.name, email: demoStudent.email, studentNo: "202299999", cat: "PROGRAMMER", year: 2, gpa: 2.9, dep: "Bilgisayar Mühendisliği", skill: 0.6 }, "REJECTED");

  // Demo öğrencinin başvuru formunda yükleyebileceği SENTETİK transkript (bir yıl sonrası: 3. sınıf)
  const demoPdf = await synthTranscriptPdf(makeTranscript({ studentNo: "202299999", name: "Demo Öğrenci", year: 3, dep: "Bilgisayar Mühendisliği", cat: "PROGRAMMER" }, "Mühendislik Fakültesi", 0.85, 3.2));
  mkdirSync(path.join(process.cwd(), "public", "demo"), { recursive: true });
  writeFileSync(path.join(process.cwd(), "public", "demo", "sentetik-transkript-demo-ogrenci.pdf"), demoPdf);

  // Başvurusu açık etkinlik: 24 başvuru (bazıları önceki ret), iki organizatörün bağımsız puanları, önbellekli GitHub özetleri
  const ev1Manual = await db.criterion.findMany({ where: { eventId: ev1.id, scope: "SELECTION", source: "MANUAL" } });
  const LANGS = ["C#", "Python", "JavaScript", "C++", "GDScript", "TypeScript", "Lua"];
  for (const [k, st] of students.slice(16, 40).entries()) {
    const prevRejected = await db.application.count({ where: { studentNo: st.studentNo, status: "REJECTED" } });
    const repos = Math.floor(rnd() * 25);
    const gh = st.cat === "PROGRAMMER" ? JSON.stringify({ login: "octocat", name: st.name, profileUrl: "https://github.com/octocat", publicRepos: repos, followers: Math.floor(rnd() * 30),
      languages: LANGS.slice(0, 1 + Math.floor(rnd() * 5)).map((name, i) => ({ name, count: 5 - i })), lastActivity: new Date(now - Math.floor(rnd() * 400) * DAY).toISOString(), fetchedAt: new Date().toISOString() }) : null;
    const app = await addApplication(ev1.id, st, "SUBMITTED", { previouslyRejected: prevRejected > 0, githubSummary: gh, studentVerified: k % 4 !== 0 });
    if (k % 6 === 5) continue; // bazı başvurular henüz puanlanmamış
    for (const org of k % 3 === 0 ? [org1] : [org1, org2])
      for (const c of ev1Manual) await db.applicationScore.create({ data: { applicationId: app.id, organizerId: org.id, criterionId: c.id, score: 3 + Math.floor(rnd() * 8) } });
    if (k % 5 === 0) await db.applicationNote.create({ data: { applicationId: app.id, authorId: org1.id, body: "Motivasyon mektubu güçlü; mülakatta takım deneyimi sorulmalı." } });
  }

  // ── Jam aşamasındaki etkinlik: 18 kabul + katılımcı, takımlar, eğitimler ──
  const progs = students.filter((x) => x.cat === "PROGRAMMER").slice(0, 12);
  const desg = students.filter((x) => x.cat === "DESIGNER").slice(0, 6);
  const participants = [...progs, ...desg];
  for (const st of participants) {
    const app = await addApplication(ev2.id, st, "ACCEPTED", { computedScore: Math.round(60 + rnd() * 35) });
    await db.invitation.create({ data: { applicationId: app.id, status: "CONFIRMED", deadline: d(-20), respondedAt: d(-22) } });
    await db.eventRole.create({ data: { eventId: ev2.id, userId: st.id, role: "PARTICIPANT" } });
  }
  for (const st of students.filter((x) => !participants.includes(x)).slice(0, 4)) await addApplication(ev2.id, st, pick(["WAITLIST", "REJECTED"]));

  // Eğitimler
  const topics = [["Unity'ye giriş", ins1.id], ["Oyun tasarımının temelleri", ins2.id], ["2D fizik ve çarpışmalar", ins1.id], ["Piksel sanat ve animasyon", ins2.id], ["Ses ve müzik entegrasyonu", ins1.id], ["Jam stratejileri ve kapsam yönetimi", ins2.id]] as const;
  for (const [i, [title, insId]] of topics.entries()) {
    const startsAt = d(-18 + i * 2, 13);
    const ses = await db.trainingSession.create({ data: { eventId: ev2.id, title, description: `${title} üzerine uygulamalı atölye.`, location: "B Blok Lab-3", startsAt, plannedMinutes: 180, actualMinutes: 170 + i * 5, actualApprovedAt: d(-17 + i * 2), actualApprovedById: org1.id } });
    await db.trainingStaff.createMany({ data: [{ sessionId: ses.id, userId: insId, role: "INSTRUCTOR" }, { sessionId: ses.id, userId: ast1.id, role: "ASSISTANT" }] });
    await db.material.create({ data: { sessionId: ses.id, uploaderId: insId, title: "Ders notları", type: "NOTE", body: `${title} — özet notlar ve kaynak bağlantıları.` } });
    await db.material.create({ data: { sessionId: ses.id, uploaderId: insId, title: "Örnek proje deposu", type: "LINK", url: "https://github.com/" } });
    for (const [uid, rate] of [[insId, insId === ins1.id ? 200000 : 150000], [ast1.id, 60000]] as const) {
      const minutes = 170 + i * 5;
      await db.payout.create({ data: { sessionId: ses.id, userId: uid, role: uid === ast1.id ? "ASSISTANT" : "INSTRUCTOR", minutes, hourlyRate: rate, amount: Math.round((minutes * rate) / 60), status: i < 2 ? "PAID" : i < 4 ? "APPROVED" : "PENDING", paidAt: i < 2 ? d(-5) : null, paymentNote: i < 2 ? "Banka havalesi" : null } });
    }
    for (const [j, p] of participants.entries()) {
      const r = (j * 7 + i * 3) % 10;
      const status = r < 7 ? "PRESENT" : r < 8 ? "LATE" : r < 9 ? "EXCUSED" : "ABSENT";
      await db.attendance.create({ data: { sessionId: ses.id, userId: p.id, status, method: status === "PRESENT" ? "QR" : "MANUAL" } });
    }
    await db.question.create({ data: { sessionId: ses.id, authorId: participants[i]!.id, body: "Bu konuyu jam sırasında nasıl hızlıca uygulayabiliriz?", answer: i % 2 ? "Örnek projedeki şablonu temel alabilirsiniz." : null, answeredById: i % 2 ? insId : null, answeredAt: i % 2 ? d(-10) : null } });
  }
  // Yaratıcı girdiler
  const concepts = ["zaman", "yalnızlık", "ışık", "deniz", "rüya", "makine", "orman", "hafıza", "rüzgar", "yansıma"];
  for (const [j, p] of participants.entries()) {
    await db.creativeInput.createMany({ data: [
      { eventId: ev2.id, userId: p.id, kind: "CONCEPT", index: 0, value: concepts[j % 10]! },
      { eventId: ev2.id, userId: p.id, kind: "CONCEPT", index: 1, value: concepts[(j + 3) % 10]! },
      { eventId: ev2.id, userId: p.id, kind: "COLOR", index: 0, value: pick(["#ff6b6b", "#4ecdc4", "#ffe66d", "#1a535c", "#a06cd5"]) },
      { eventId: ev2.id, userId: p.id, kind: "COLOR", index: 1, value: pick(["#f7fff7", "#ff9f1c", "#2ec4b6", "#e71d36", "#011627"]) },
      ...(j % 5 === 4 ? [] : [{ eventId: ev2.id, userId: p.id, kind: "SENTENCE", index: 0, value: "Her yankı bir öncekinden biraz farklı döner." }]),
    ] });
  }
  // Takımlar (2 programcı + 1 tasarımcı)
  const teamNames = ["Piksel Korsanları", "Null Pointer", "Kayıp Kare", "Mor Ejder", "Bit Bükücüler", "Yankı Odası"];
  const snapshot: { name: string; members: { userId: string; role: string }[] }[] = [];
  const ev2Teams = [];
  for (let t = 0; t < 6; t++) {
    const members = [{ userId: progs[t * 2]!.id, role: "PROGRAMMER" }, { userId: progs[t * 2 + 1]!.id, role: "PROGRAMMER" }, { userId: desg[t]!.id, role: "DESIGNER" }];
    snapshot.push({ name: teamNames[t]!, members });
    const team = await db.team.create({ data: { eventId: ev2.id, name: teamNames[t]!, profile: "Yankı temasıyla deneysel bir oyun geliştiriyoruz.", repoUrl: "https://github.com/octocat/Hello-World", workspace: `B Blok · Lab ${1 + Math.floor(t / 4)} · Masa ${(t % 4) + 1}`, members: { create: members.map((m, k) => ({ ...m, task: m.role === "DESIGNER" ? "Görsel tasarım, UI" : k === 0 ? "Oynanış programlama" : "Seviye ve ses sistemi" })) } } });
    ev2Teams.push(team);
    await db.teamTask.createMany({ data: [{ teamId: team.id, title: "Oyun döngüsü prototipi", status: "DONE" }, { teamId: team.id, title: "Karakter sprite'ları", status: "DOING" }, { teamId: team.id, title: "Menü ve ses", status: "TODO" }] });
    await db.devlog.create({ data: { teamId: team.id, authorId: members[0]!.userId, title: "Gün 1: Fikir netleşti", body: "Temayı yankı mekaniğiyle yorumlamaya karar verdik. İlk prototip çalışıyor." } });
    if (t < 4) {
      const game = await db.game.create({ data: { eventId: ev2.id, teamId: team.id, slug: `kis-2026-${t + 1}`, title: ["Yankı Labirenti", "Son Ses", "Eko", "Duvarlar Konuşur"][t]!, description: "Ses dalgalarıyla karanlık bir labirentte yol bulduğunuz bir bulmaca-macera oyunu.", genre: "Bulmaca", engine: pick(["Unity", "Godot"]), technologies: "C#, Aseprite, FMOD" } });
      await db.gameSubmission.create({ data: { gameId: game.id, version: 1, note: "İlk oynanabilir sürüm", createdById: members[0]!.userId } });
    }
  }
  await db.teamGeneration.create({ data: { eventId: ev2.id, createdById: org1.id, seed: 1234, config: ev2.teamConfig, snapshot: JSON.stringify(snapshot), applied: true } });
  await db.supportTicket.create({ data: { eventId: ev2.id, teamId: ev2Teams[0]!.id, authorId: progs[0]!.id, title: "Build WebGL'de çöküyor", body: "WebGL build açılışta beyaz ekranda kalıyor.", status: "OPEN" } });

  // ── Tamamlanmış 2025: takımlar, yayınlanmış oyunlar, jüri, ödüller, oylar, sertifikalar ──
  const ev3Accepted = await db.application.findMany({ where: { eventId: ev3.id, status: "ACCEPTED" } });
  const ev3Teams = [];
  for (let t = 0; t < 3; t++) {
    const mem = ev3Accepted.slice(t * 2, t * 2 + 2);
    for (const m of mem) await db.eventRole.upsert({ where: { eventId_userId_role: { eventId: ev3.id, userId: m.userId, role: "PARTICIPANT" } }, create: { eventId: ev3.id, userId: m.userId, role: "PARTICIPANT" }, update: {} });
    const team = await db.team.create({ data: { eventId: ev3.id, name: ["Döngü Ustaları", "Sonsuz Kare", "Geri Sarım"][t]!, members: { create: mem.map((m) => ({ userId: m.userId, role: m.category })) } } });
    const game = await db.game.create({ data: { eventId: ev3.id, teamId: team.id, slug: `jam-2025-${t + 1}`, title: ["Loop Hero Jr.", "Zaman Kuyusu", "Rewind Runner"][t]!, description: "Döngü temasını zaman manipülasyonu ile işleyen bir oyun.", genre: pick(["Platform", "Aksiyon", "Bulmaca"]), engine: "Unity", technologies: "C#", published: true, publishedAt: d(-329), finalVersion: 1, instructions: "Ok tuşları ile hareket, Space ile zıpla, R ile zamanı geri sar." } });
    await db.gameSubmission.create({ data: { gameId: game.id, version: 1, createdById: mem[0]!.userId, createdAt: d(-331) } });
    ev3Teams.push({ team, game, mem });
  }
  const jCrit = await db.criterion.findMany({ where: { eventId: ev3.id, scope: "JURY" } });
  for (const { game } of ev3Teams) for (const j of [jury1, jury2]) {
    await db.juryReview.create({ data: { gameId: game.id, juryId: j.id, status: "SUBMITTED", feedback: "Temaya güçlü bir yorum, oynanış akıcı.", submittedAt: d(-329) } });
    for (const c of jCrit) await db.juryScore.create({ data: { gameId: game.id, juryId: j.id, criterionId: c.id, score: 5 + Math.floor(rnd() * 5) } });
  }
  await db.event.update({ where: { id: ev3.id }, data: { resultsPublished: true } });
  for (const [i, n] of ["Birincilik", "İkincilik", "Üçüncülük"].entries()) await db.award.create({ data: { eventId: ev3.id, name: n, rank: i + 1, gameId: ev3Teams[i]!.game.id } });
  for (const [i, st] of students.slice(0, 12).entries()) await db.vote.create({ data: { eventId: ev3.id, gameId: ev3Teams[i % 3]!.game.id, voterId: st.id, ipHash: `seed${i}` } });
  for (const { mem } of ev3Teams) for (const m of mem)
    await db.certificate.create({ data: { eventId: ev3.id, userId: m.userId, type: "PARTICIPANT", title: "Katılım Belgesi", code: `BAUN-2025-${randomBytes(2).toString("hex").toUpperCase()}-${randomBytes(2).toString("hex").toUpperCase()}` } });
  await db.certificate.create({ data: { eventId: ev3.id, userId: ins1.id, type: "INSTRUCTOR", title: "Eğitmen Teşekkür Belgesi", code: "BAUN-2025-DEMO-0001" } });
  await db.certificate.create({ data: { eventId: ev3.id, userId: ins2.id, type: "INSTRUCTOR", title: "Eğitmen Teşekkür Belgesi", code: "BAUN-2025-IPTL-0002", revokedAt: d(-300), revokeReason: "Hatalı düzenlendi, yeniden basıldı." } });

  // Arşiv 2024 takım/oyun
  const ev4Acc = await db.application.findMany({ where: { eventId: ev4.id } });
  for (let t = 0; t < 2; t++) {
    const mem = ev4Acc.slice(t * 3, t * 3 + 3);
    const team = await db.team.create({ data: { eventId: ev4.id, name: ["Tek Tık", "Buton Kardeşler"][t]!, members: { create: mem.map((m) => ({ userId: m.userId, role: m.category })) } } });
    const game = await db.game.create({ data: { eventId: ev4.id, teamId: team.id, slug: `jam-2024-${t + 1}`, title: ["Bir Tuş Bir Dünya", "Basılı Tut"][t]!, description: "Yalnızca tek tuşla oynanan bir oyun.", genre: "Arcade", engine: "Godot", published: true, publishedAt: d(-698), finalVersion: 1 } });
    await db.gameSubmission.create({ data: { gameId: game.id, version: 1, createdById: mem[0]!.userId } });
    await db.award.create({ data: { eventId: ev4.id, name: t === 0 ? "Birincilik" : "Jüri Özel Ödülü", rank: t + 1, gameId: game.id } });
  }

  // Duyurular & bildirimler
  await db.announcement.create({ data: { eventId: ev2.id, title: "Jam teması açıklandı!", body: "Bu yılın teması: Yankı. Başarılar!", audience: "PARTICIPANT", createdById: org1.id, publishAt: d(-1), dispatched: true } });
  await db.announcement.create({ data: { eventId: ev2.id, title: "Teslim hatırlatması", body: "Oyun teslimleri yarın 09:00'da kapanıyor. Kesin sürümünüzü işaretlemeyi unutmayın.", audience: "ALL", createdById: org1.id, publishAt: d(0, 8), dispatched: true } });
  await db.notification.create({ data: { userId: demoParticipant.id, title: "Takımın oluşturuldu", body: "Piksel Korsanları takımına atandın.", link: `/panel/e/${ev2.id}/takim` } });
  await db.orgTask.createMany({ data: [{ eventId: ev2.id, title: "Ödül kartlarını teslim al", assigneeId: org2.id, status: "TODO", dueAt: d(1) }, { eventId: ev2.id, title: "Jüri davetlerini gönder", assigneeId: org1.id, status: "DONE" }] });
  await db.equipment.createMany({ data: [{ eventId: ev2.id, name: "Dizüstü bilgisayar #1", serialNo: "LT-001", teamId: ev2Teams[0]!.id }, { eventId: ev2.id, name: "Çizim tableti", serialNo: "TB-004", teamId: ev2Teams[1]!.id }] });
  await db.mealPlan.createMany({ data: [{ eventId: ev2.id, date: d(-1, 13), meal: "Öğle yemeği", headcount: 30, cost: 270000 }, { eventId: ev2.id, date: d(-1, 19), meal: "Akşam yemeği", headcount: 30, cost: 330000 }] });
  const album = await db.album.create({ data: { eventId: ev2.id, name: "Açılış" } });
  void album;

  console.log("\n✔ Seed tamamlandı. Demo hesaplar (şifre: Demo12345!):");
  console.table([
    { rol: "Sistem yöneticisi", eposta: admin.email },
    { rol: "Organizatör", eposta: org1.email },
    { rol: "Eğitmen", eposta: ins1.email },
    { rol: "Yardımcı eğitmen", eposta: ast1.email },
    { rol: "Jüri", eposta: jury1.email },
    { rol: "Katılımcı (Jam)", eposta: demoParticipant.email },
    { rol: "Başvuru sahibi", eposta: demoStudent.email },
  ]);
}

// Yalnızca doğrudan çalıştırıldığında seed eder (prisma/boot.ts makeTranscript için içe aktarır)
if (/seed\.ts$/.test(process.argv[1] ?? "")) main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
