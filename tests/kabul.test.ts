import { describe, it, expect, vi, afterAll, afterEach } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { zipSync, strToU8 } from "fflate";

/**
 * Kritik kabul testleri — gerçek server action / route handler'lar çağrılır.
 * Oturum (çerez) yerine `oturum.userId` ile "giriş yapmış kullanıcı" belirlenir; yetki kontrollerinin
 * tamamı (eventAction, requireTeamAccess, rol sorguları) gerçek kodla ve gerçek test veritabanıyla çalışır.
 */
const oturum = vi.hoisted(() => ({ userId: null as string | null }));

vi.mock("@/lib/auth", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/lib/auth")>();
  const { db } = await import("@/lib/db");
  const getCurrentUser = async () => {
    if (!oturum.userId) return null;
    const u = await db.user.findUnique({ where: { id: oturum.userId }, include: { eventRoles: { where: { active: true }, select: { eventId: true, role: true } } } });
    if (!u || !u.isActive) return null;
    const { passwordHash: _ph, ...user } = u;
    return user;
  };
  const requireUser = async () => {
    const u = await getCurrentUser();
    if (!u) throw new Error("NEXT_REDIRECT:/giris");
    return u;
  };
  return { ...orig, getCurrentUser, requireUser };
});
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => {}, notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));
vi.mock("@/lib/request", () => ({ clientIp: async () => "test", ipHash: async () => "test-ip-hash" }));
// Arka plan gönderimi testler arasında yarışmasın: kuyruk yalnızca testin açıkça çağırdığı processOutbox ile işlenir
vi.mock("@/lib/mail", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/mail")>()), kickOutbox: () => {} }));

import { db } from "@/lib/db";
import { sha256, randomToken } from "@/lib/crypto";
import { processOutbox } from "@/lib/mail";
import { saveUpload, deleteStored } from "@/lib/files";
import { requireTeamAccess, activeTeamOf } from "@/lib/authz";
import { ForbiddenError, type ActionResult } from "@/lib/errors";
import { extractHtml5, removeExtracted, GAMES_ROOT, GAME_CSP } from "@/lib/game-sandbox";
import { submitApplication, refreshGithub } from "@/server/applications";
import { acceptApplication } from "@/server/invitations";
import { joinByQr } from "@/server/attendance";
import { memberLeft } from "@/server/team-actions";
import { saveGameInfo, uploadSubmission, setFinalVersion } from "@/server/games";
import { saveReview, saveCriterion } from "@/server/jury";
import { createCriterion } from "@/server/selection";
import { saveRateCard, approveActualMinutes, approvePayout, recalcPending, correctPayout } from "@/server/payouts";
import { fetchGithubSummary, getGithubSummary } from "@/server/github";
import { castVote } from "@/server/votes";
import { synthTranscriptPdf, type SynthTranscript } from "@/server/transcript-synth";
import { GET as dosyaGET } from "@/app/api/files/[id]/route";
import { GET as oyunGET } from "@/app/play/[submissionId]/[...path]/route";
import { makeApplication, makeEvent, makeUser, uid } from "./helpers";

const D = 864e5;
type Res = ActionResult<unknown>;
const girisYap = (u: { id: string } | null) => { oturum.userId = u?.id ?? null; };
const form = (o: Record<string, string | File>) => { const fd = new FormData(); for (const [k, v] of Object.entries(o)) fd.set(k, v); return fd; };
const hata = (r: Res) => (r.ok ? "" : r.error);
const rolVer = (eventId: string, userId: string, role: string) => db.eventRole.create({ data: { eventId, userId, role } });
async function kullaniciRol(eventId: string, role: string) { const u = await makeUser(); await rolVer(eventId, u.id, role); return u; }

let ogrSayac = 0;
const ogrenciNo = () => `2023${String(Date.now()).slice(-6)}${String(ogrSayac++).padStart(2, "0")}`;
// Tamamen sentetik transkript — gerçek öğrenci verisi yok
async function transkriptDosyasi(studentNo: string) {
  const t: SynthTranscript = {
    studentNo, firstName: "Deniz", lastName: "Örnekoğlu", faculty: "Mühendislik Fakültesi", program: "Bilgisayar Mühendisliği",
    classYear: 3, semester: 5, gpa: 3.12, credits: 92, issued: "01.12.2026",
    terms: [{ title: "2025-2026 Güz Dönemi", courses: [{ code: "BIL1103", name: "Programlama I", grade: "AA" }, { code: "MAT1101", name: "Matematik I", grade: "CC" }] }],
  };
  return new File([new Uint8Array(await synthTranscriptPdf(t))], "transkript.pdf", { type: "application/pdf" });
}
const basvur = (eventId: string, transcript: File) => submitApplication(null, form({ eventId, phone: "0532 123 45 67", category: "PROGRAMMER", github: "", transcript }));

const zipDosyasi = (files: Record<string, string>, name = "oyun.zip") =>
  new File([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))], name, { type: "application/zip" });
const HTML = "<!doctype html><html><body><script src=\"game.js\"></script></body></html>";

/** Etkinlik + takım + aktif üye (PARTICIPANT rolüyle) + oyun kaydı. */
async function takimVeOyun(eventExtra: Record<string, unknown> = {}, gameExtra: Record<string, unknown> = {}) {
  const e = await makeEvent(eventExtra);
  const uye = await kullaniciRol(e.id, "PARTICIPANT");
  const team = await db.team.create({ data: { eventId: e.id, name: `Takım ${uid()}` } });
  const member = await db.teamMember.create({ data: { teamId: team.id, userId: uye.id, role: "PROGRAMMER" } });
  const game = await db.game.create({ data: { eventId: e.id, teamId: team.id, slug: `g-${uid()}`, title: "Oyun", description: "Sentetik test oyunu açıklaması", genre: "Platform", engine: "Godot", ...gameExtra } });
  return { e, uye, team, member, game };
}

const elleCikarilan: string[] = [];
afterEach(() => { girisYap(null); vi.unstubAllGlobals(); });
afterAll(async () => {
  // Testlerin diske yazdığı dosyaları temizle (test veritabanı her çalıştırmada sıfırlanır; buradaki kayıtlar yalnızca bu koşuya ait)
  for (const f of await db.storedFile.findMany({ where: { NOT: { storageKey: { startsWith: "t-" } } } })) await deleteStored(f).catch(() => undefined);
  for (const s of await db.gameSubmission.findMany({ where: { html5Dir: { not: null } } })) await removeExtracted(s.html5Dir!);
  for (const d of elleCikarilan) await removeExtracted(d);
});

describe("Başvuru (01, 03)", () => {
  it("01: mükerrer başvuru action seviyesinde reddedilir (aynı kullanıcı ve aynı öğrenci no)", async () => {
    const e = await makeEvent(); const u = await makeUser(); const baska = await makeUser();
    const pdf = await transkriptDosyasi(ogrenciNo());
    girisYap(u);
    expect(await basvur(e.id, pdf)).toMatchObject({ ok: true });
    const tekrar = await basvur(e.id, pdf);
    expect(tekrar.ok).toBe(false);
    expect(hata(tekrar)).toMatch(/zaten başvurdunuz/);
    girisYap(baska);
    const ayniNo = await basvur(e.id, pdf);
    expect(ayniNo.ok).toBe(false);
    expect(hata(ayniNo)).toMatch(/öğrenci numarasıyla bu etkinliğe zaten başvuru/);
    expect(await db.application.count({ where: { eventId: e.id } })).toBe(1);
    expect(await db.application.count({ where: { userId: baska.id } })).toBe(0);
  });

  it("03: önceki yıl reddedilen aday tanınır ve başvurusu işaretlenir (hesap veya öğrenci no üzerinden)", async () => {
    const eski = await makeEvent({ year: 2025, status: "ARCHIVED" }); const yeni = await makeEvent();
    // a) aynı hesap geçen yıl reddedilmiş
    const u = await makeUser();
    await makeApplication(eski.id, u.id, { status: "REJECTED" });
    girisYap(u);
    expect(await basvur(yeni.id, await transkriptDosyasi(ogrenciNo()))).toMatchObject({ ok: true });
    expect((await db.application.findFirst({ where: { eventId: yeni.id, userId: u.id } }))!.previouslyRejected).toBe(true);
    // b) farklı hesap, aynı öğrenci numarası geçen yıl reddedilmiş
    const no = ogrenciNo(); const u2 = await makeUser();
    await makeApplication(eski.id, (await makeUser()).id, { status: "REJECTED", studentNo: no });
    girisYap(u2);
    expect(await basvur(yeni.id, await transkriptDosyasi(no))).toMatchObject({ ok: true });
    expect((await db.application.findFirst({ where: { eventId: yeni.id, userId: u2.id } }))!.previouslyRejected).toBe(true);
    // c) geçmişte reddi olmayan (yalnızca kabul edilmiş) aday işaretlenmez
    const u3 = await makeUser();
    await makeApplication(eski.id, u3.id, { status: "ACCEPTED" });
    girisYap(u3);
    expect(await basvur(yeni.id, await transkriptDosyasi(ogrenciNo()))).toMatchObject({ ok: true });
    expect((await db.application.findFirst({ where: { eventId: yeni.id, userId: u3.id } }))!.previouslyRejected).toBe(false);
  });
});

describe("E-posta kuyruğu (04)", () => {
  it("04: gönderim hatasında kabul kaydı korunur, e-posta bekleme süresinden sonra yeniden denenip gönderilir", async () => {
    while ((await processOutbox(100)).sent > 0) { /* önceki testlerden kalan kuyruğu boşalt */ }
    const e = await makeEvent({ programmerQuota: 5 });
    const a = await makeApplication(e.id, (await makeUser()).id);
    await acceptApplication(a.id, (await makeUser()).id, null, e.id);
    const kuyruk = () => db.emailOutbox.findMany({ where: { to: a.email } });
    expect((await kuyruk()).length).toBeGreaterThan(0);

    process.env.MAIL_SIMULATE_FAILURE = "1";
    try { expect((await processOutbox(100)).failed).toBeGreaterThan(0); } finally { delete process.env.MAIL_SIMULATE_FAILURE; }
    for (const m of await kuyruk()) {
      expect(m).toMatchObject({ status: "FAILED", attempts: 1, sentAt: null });
      expect(m.lastError).toMatch(/SMTP/);
      expect(m.nextTryAt.getTime()).toBeGreaterThan(Date.now());
    }
    // SMTP hatası iş kaydını geri almaz
    expect((await db.application.findUnique({ where: { id: a.id } }))!.status).toBe("ACCEPTED");
    expect(await db.invitation.count({ where: { applicationId: a.id, status: "PENDING" } })).toBe(1);

    // Bekleme süresi dolmadan yeniden denenmez
    await processOutbox(100);
    expect((await kuyruk()).every((m) => m.status === "FAILED" && m.attempts === 1)).toBe(true);
    // Süre dolunca (SMTP düzelmiş) yeniden denenir ve gönderilir
    await db.emailOutbox.updateMany({ where: { to: a.email }, data: { nextTryAt: new Date(Date.now() - 1000) } });
    await processOutbox(100);
    for (const m of await kuyruk()) {
      expect(m).toMatchObject({ status: "SENT", attempts: 2, lastError: null });
      expect(m.sentAt).not.toBeNull();
    }
  });
});

describe("Dosya erişimi (06)", () => {
  it("06: başka kullanıcının transkripti okunamaz; sahibi ve yalnızca o etkinliğin organizatörü okuyabilir", async () => {
    const e = await makeEvent(); const sahip = await makeUser(); const yabanci = await makeUser();
    const org = await kullaniciRol(e.id, "ORGANIZER");
    const baskaOrg = await kullaniciRol((await makeEvent()).id, "ORGANIZER");
    const katilimci = await kullaniciRol(e.id, "PARTICIPANT");
    const f = await saveUpload(await transkriptDosyasi(ogrenciNo()), "TRANSCRIPT", sahip.id);
    await makeApplication(e.id, sahip.id, { transcriptId: f.id });
    const oku = async (u: { id: string } | null) => { girisYap(u); return dosyaGET(new Request(`http://localhost/api/files/${f.id}`), { params: Promise.resolve({ id: f.id }) }); };

    expect((await oku(null)).status).toBe(401);
    for (const u of [yabanci, baskaOrg, katilimci]) {
      const r = await oku(u);
      expect(r.status).toBe(403);
      expect(await r.text()).not.toContain("%PDF");
    }
    for (const u of [sahip, org]) {
      const r = await oku(u);
      expect(r.status).toBe(200);
      expect(r.headers.get("Content-Type")).toBe("application/pdf");
      expect(r.headers.get("Cache-Control")).toBe("private, no-store");
      expect(Buffer.from(await r.arrayBuffer()).subarray(0, 5).toString("latin1")).toBe("%PDF-");
    }
  });
});

describe("QR yoklama (08, 09)", () => {
  async function oturumVeKod(expiresInMs: number) {
    const e = await makeEvent();
    const s = await db.trainingSession.create({ data: { eventId: e.id, title: "Eğitim", location: "Lab", startsAt: new Date(), plannedMinutes: 60 } });
    const token = randomToken(24);
    await db.attendanceToken.create({ data: { sessionId: s.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + expiresInMs) } });
    return { e, s, token };
  }

  it("08: süresi dolmuş QR kodu reddedilir, yoklama kaydı oluşmaz", async () => {
    const { e, s, token } = await oturumVeKod(-1000);
    const u = await kullaniciRol(e.id, "PARTICIPANT");
    girisYap(u);
    const r = await joinByQr(null, form({ token }));
    expect(r.ok).toBe(false);
    expect(hata(r)).toMatch(/süresi dolmuş/);
    const gecersiz = await joinByQr(null, form({ token: randomToken(24) }));
    expect(hata(gecersiz)).toMatch(/Geçersiz yoklama kodu/);
    expect(await db.attendance.count({ where: { sessionId: s.id } })).toBe(0);
  });

  it("09: aynı katılımcı aynı oturuma ikinci kez (eş zamanlı dahil) yoklama veremez", async () => {
    const { e, s, token } = await oturumVeKod(5 * 60e3);
    const u = await kullaniciRol(e.id, "PARTICIPANT");
    girisYap(u);
    expect(await joinByQr(null, form({ token }))).toMatchObject({ ok: true });
    const ikinci = await joinByQr(null, form({ token }));
    expect(ikinci.ok).toBe(false);
    expect(hata(ikinci)).toMatch(/zaten kaydedildi/);
    await Promise.all([joinByQr(null, form({ token })), joinByQr(null, form({ token }))]);
    expect(await db.attendance.count({ where: { sessionId: s.id, userId: u.id } })).toBe(1);
    expect(await db.attendanceHistory.count({ where: { attendance: { sessionId: s.id } } })).toBe(1);
    // Etkinliğin katılımcısı olmayan kullanıcı geçerli kodla da yoklama veremez
    girisYap(await makeUser());
    expect((await joinByQr(null, form({ token }))).ok).toBe(false);
    expect(await db.attendance.count({ where: { sessionId: s.id } })).toBe(1);
  });
});

describe("Takım yetkileri (12)", () => {
  it("12: takımdan ayrılan üye takım yetkilerini kaybeder, kalan üye etkilenmez", async () => {
    const { e, uye, team, member } = await takimVeOyun();
    const kalan = await kullaniciRol(e.id, "PARTICIPANT");
    await db.teamMember.create({ data: { teamId: team.id, userId: kalan.id, role: "DESIGNER" } });
    const org = await kullaniciRol(e.id, "ORGANIZER");
    const bilgi = () => saveGameInfo(null, form({ eventId: e.id, title: "Yeni Ad", description: "Yeterince uzun bir oyun açıklaması.", genre: "Platform", engine: "Godot" }));

    girisYap(uye);
    expect(await requireTeamAccess(team.id)).toMatchObject({ isMember: true });
    expect(await bilgi()).toMatchObject({ ok: true });
    // Üye kendi kendini / başkasını "ayrıldı" işaretleyemez
    expect((await memberLeft(null, form({ eventId: e.id, memberId: member.id, reason: "Kendi isteğiyle" }))).ok).toBe(false);

    girisYap(org);
    expect(await memberLeft(null, form({ eventId: e.id, memberId: member.id, reason: "Etkinlikten ayrıldı" }))).toMatchObject({ ok: true });

    girisYap(uye);
    await expect(requireTeamAccess(team.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(requireTeamAccess(team.id, { staffCanRead: true })).rejects.toBeInstanceOf(ForbiddenError);
    expect(await activeTeamOf(uye.id, e.id)).toBeNull();
    const r = await bilgi();
    expect(r.ok).toBe(false);
    expect(hata(r)).toMatch(/yetkiniz yok/);
    expect(await db.eventRole.count({ where: { eventId: e.id, userId: uye.id, role: "PARTICIPANT", active: true } })).toBe(0);

    girisYap(kalan);
    expect(await requireTeamAccess(team.id)).toMatchObject({ isMember: true });
  });
});

describe("Oyun teslimi (13, 19, 23)", () => {
  it("13: teslim süresi dolduktan sonra yükleme, bilgi düzenleme ve kesin sürüm seçimi engellenir", async () => {
    const { e, uye, game } = await takimVeOyun({ submissionDeadline: new Date(Date.now() + D) });
    girisYap(uye);
    const yukle = () => uploadSubmission(null, form({ eventId: e.id, file: zipDosyasi({ "index.html": HTML, "game.js": "console.log(1)" }) }));
    expect(await yukle()).toMatchObject({ ok: true });
    expect(await db.gameSubmission.count({ where: { gameId: game.id } })).toBe(1);

    await db.event.update({ where: { id: e.id }, data: { submissionDeadline: new Date(Date.now() - 60e3) } });
    for (const r of [
      await yukle(),
      await saveGameInfo(null, form({ eventId: e.id, title: "Geç Değişiklik", description: "Süre dolduktan sonra yapılan değişiklik.", genre: "Platform", engine: "Godot" })),
      await setFinalVersion(null, form({ eventId: e.id, version: "1" })),
    ]) {
      expect(r.ok).toBe(false);
      expect(hata(r)).toMatch(/Teslim süresi doldu/);
    }
    expect(await db.gameSubmission.count({ where: { gameId: game.id } })).toBe(1);
    expect((await db.game.findUnique({ where: { id: game.id } }))).toMatchObject({ title: "Oyun", finalVersion: null });
  });

  it("13: özel son tarih yoksa jam bitişi son tarihtir", async () => {
    const n = Date.now();
    const { e, uye, game } = await takimVeOyun({ jamStart: new Date(n - 3 * D), jamEnd: new Date(n - 60e3) });
    girisYap(uye);
    const r = await uploadSubmission(null, form({ eventId: e.id, file: zipDosyasi({ "index.html": HTML }) }));
    expect(hata(r)).toMatch(/Teslim süresi doldu/);
    expect(await db.gameSubmission.count({ where: { gameId: game.id } })).toBe(0);
  });

  it("19: oyun paketi olarak ZIP olmayan dosya ve izinsiz uzantı içeren HTML5 paketi reddedilir", async () => {
    const { e, uye, game } = await takimVeOyun();
    girisYap(uye);
    const exe = await uploadSubmission(null, form({ eventId: e.id, file: new File([Buffer.from("MZ\x90\x00 sahte exe")], "oyun.zip", { type: "application/zip" }) }));
    expect(hata(exe)).toMatch(/İzin verilmeyen dosya türü/);
    const kotu = await uploadSubmission(null, form({ eventId: e.id, file: zipDosyasi({ "index.html": HTML, "tools/setup.exe": "MZ", "run.php": "<?php ?>" }) }));
    expect(kotu.ok).toBe(false);
    expect(hata(kotu)).toMatch(/izin verilmeyen dosya türleri var: .*exe/);
    expect(await db.gameSubmission.count({ where: { gameId: game.id } })).toBe(0);
    expect(await db.storedFile.count({ where: { ownerId: uye.id, kind: "GAME" } })).toBe(0);
  });

  it("19: ZIP çıkarma — uzantı beyaz listesi ve yol geçişi; reddedilen paketten diske hiçbir şey yazılmaz", async () => {
    const zip = (files: Record<string, string>) => Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));
    const id = () => { const d = `k${uid()}xxxxxx`; elleCikarilan.push(d); return d; };
    for (const [files, mesaj] of [
      [{ "index.html": HTML, "virus.exe": "MZ" }, /izin verilmeyen dosya türleri/],
      [{ "index.html": HTML, "shell.sh": "#!/bin/sh" }, /izin verilmeyen dosya türleri/],
      [{ "index.html": HTML, "server.php": "<?php ?>" }, /izin verilmeyen dosya türleri/],
      [{ "index.html": HTML, "../../kacis.js": "x" }, /güvensiz dosya yolu/],
    ] as const) {
      const d = id();
      await expect(extractHtml5(zip(files), d)).rejects.toThrow(mesaj);
      expect(existsSync(path.join(GAMES_ROOT, d))).toBe(false);
    }
    await expect(extractHtml5(Buffer.from("PK bozuk zip"), id())).rejects.toThrow(/ZIP/);
    const iyi = id();
    expect(await extractHtml5(zip({ "index.html": HTML, "game.js": "1", "assets/a.png": "x" }), iyi)).toBe(true);
    expect(existsSync(path.join(GAMES_ROOT, iyi, "assets", "a.png"))).toBe(true);
    expect(existsSync(path.join(GAMES_ROOT, "kacis.js"))).toBe(false);
  });

  it("23: /play yanıtı sandbox CSP başlığı taşır (hata yanıtları dahil); yayınlanmamış oyun sunulmaz", async () => {
    const { e, uye, game } = await takimVeOyun({ submissionDeadline: new Date(Date.now() + D) });
    girisYap(uye);
    expect(await uploadSubmission(null, form({ eventId: e.id, file: zipDosyasi({ "index.html": HTML, "game.js": "console.log(1)" }) }))).toMatchObject({ ok: true });
    const sub = (await db.gameSubmission.findFirst({ where: { gameId: game.id } }))!;
    expect(sub.html5Dir).toBe(sub.id);
    girisYap(null); // rota anonimdir
    const iste = (id: string, ...p: string[]) => oyunGET(new Request(`http://localhost/play/${id}/${p.join("/")}`), { params: Promise.resolve({ submissionId: id, path: p }) });
    const csp = (r: Response) => r.headers.get("Content-Security-Policy") ?? "";

    const gizli = await iste(sub.id, "index.html");
    expect(gizli.status).toBe(404); // yayınlanmamış ve kesinleşmemiş
    expect(csp(gizli)).toBe(GAME_CSP);

    await db.game.update({ where: { id: game.id }, data: { published: true } });
    for (const [dosya, tur] of [["index.html", "text/html"], ["game.js", "text/javascript"]] as const) {
      const r = await iste(sub.id, dosya);
      expect(r.status).toBe(200);
      expect(r.headers.get("Content-Type")).toContain(tur);
      expect(csp(r)).toBe(GAME_CSP);
      expect(csp(r)).toMatch(/^sandbox allow-scripts/);
      expect(csp(r)).not.toContain("allow-same-origin");
      expect(csp(r)).not.toContain("allow-top-navigation");
      expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(r.headers.get("Set-Cookie")).toBeNull();
    }
    expect(await (await iste(sub.id, "index.html")).text()).toBe(HTML);
    for (const r of [await iste(sub.id, "yok.js"), await iste(sub.id, "..", "..", "private", "x.pdf"), await iste("olmayan-kimlik", "index.html")]) {
      expect(r.status).toBe(404);
      expect(csp(r)).toBe(GAME_CSP);
    }
  });
});

describe("Jüri (14, 15)", () => {
  it("14: jüri üyesi başka jürinin puanını değiştiremez; gönderilen değerlendirme kilitlenir", async () => {
    const { e, game } = await takimVeOyun({}, { finalVersion: 1 });
    await db.gameSubmission.create({ data: { gameId: game.id, version: 1, createdById: "test" } });
    const c = await db.criterion.create({ data: { eventId: e.id, scope: "JURY", name: "Oynanış", weight: 1, minScore: 0, maxScore: 10 } });
    const j1 = await kullaniciRol(e.id, "JURY"); const j2 = await kullaniciRol(e.id, "JURY");
    const puanla = (score: string, intent: string, extra: Record<string, string> = {}) =>
      saveReview(null, form({ eventId: e.id, gameId: game.id, intent, [`score_${c.id}`]: score, ...extra }));
    const puan = async (juryId: string) => (await db.juryScore.findUnique({ where: { gameId_juryId_criterionId: { gameId: game.id, juryId, criterionId: c.id } } }))?.score;

    girisYap(j1);
    expect(await puanla("9", "submit")).toMatchObject({ ok: true });
    // j2, isteğe j1'in kimliğini ekleyerek puan yazmayı dener: yalnızca kendi kaydı oluşur
    girisYap(j2);
    expect(await puanla("1", "draft", { juryId: j1.id, userId: j1.id })).toMatchObject({ ok: true });
    expect(await puan(j1.id)).toBe(9);
    expect(await puan(j2.id)).toBe(1);
    expect((await db.juryReview.findUnique({ where: { gameId_juryId: { gameId: game.id, juryId: j1.id } } }))!.status).toBe("SUBMITTED");
    expect(await db.juryScore.count({ where: { gameId: game.id } })).toBe(2);
    // Gönderilmiş değerlendirme sahibi tarafından da değiştirilemez
    girisYap(j1);
    const tekrar = await puanla("2", "submit");
    expect(hata(tekrar)).toMatch(/Gönderilmiş değerlendirme değiştirilemez/);
    expect(await puan(j1.id)).toBe(9);
    // Jüri olmayan (katılımcı, başka etkinliğin jürisi) hiç puan yazamaz; aralık dışı puan reddedilir
    for (const u of [await kullaniciRol(e.id, "PARTICIPANT"), await kullaniciRol((await makeEvent()).id, "JURY")]) {
      girisYap(u);
      expect(hata(await puanla("5", "submit"))).toMatch(/yetkiniz yok/);
    }
    girisYap(j2);
    expect((await puanla("11", "draft")).ok).toBe(false);
    expect(await db.juryScore.count({ where: { gameId: game.id } })).toBe(2);
    expect(await puan(j2.id)).toBe(1);
  });

  it("15: geçersiz kriter ağırlıkları reddedilir (jüri ve seçim kriterleri)", async () => {
    const e = await makeEvent();
    girisYap(await kullaniciRol(e.id, "ORGANIZER"));
    const juri = (weight: string, extra: Record<string, string> = {}) => saveCriterion(null, form({ eventId: e.id, name: "Görsellik", weight, minScore: "0", maxScore: "10", ...extra }));
    const secim = (weight: string, extra: Record<string, string> = {}) => createCriterion(null, form({ eventId: e.id, name: "Motivasyon", weight, minScore: "0", maxScore: "10", ...extra }));
    for (const w of ["0", "-1", "101", "abc", "NaN", "Infinity"]) expect((await juri(w)).ok, `jüri ağırlık ${w}`).toBe(false);
    for (const w of ["0", "-5", "1001", "abc", "NaN", "Infinity"]) expect((await secim(w)).ok, `seçim ağırlık ${w}`).toBe(false);
    expect(hata(await juri("0"))).toMatch(/0'dan büyük/);
    expect(hata(await secim("0"))).toMatch(/0'dan büyük/);
    // Ters puan aralığı da reddedilir
    expect((await juri("2", { minScore: "10", maxScore: "5" })).ok).toBe(false);
    expect((await secim("2", { minScore: "10", maxScore: "10" })).ok).toBe(false);
    expect(await db.criterion.count({ where: { eventId: e.id } })).toBe(0);

    expect(await juri("2.5")).toMatchObject({ ok: true });
    expect(await secim("3")).toMatchObject({ ok: true });
    // Mevcut kriter geçersiz ağırlıkla güncellenemez
    const c = (await db.criterion.findFirst({ where: { eventId: e.id, scope: "JURY" } }))!;
    expect((await juri("0", { id: c.id })).ok).toBe(false);
    expect((await db.criterion.findUnique({ where: { id: c.id } }))!.weight).toBe(2.5);
    // Organizatör olmayan kriter ekleyemez
    girisYap(await kullaniciRol(e.id, "JURY"));
    expect(hata(await juri("1"))).toMatch(/yetkiniz yok/);
    expect(await db.criterion.count({ where: { eventId: e.id } })).toBe(2);
  });
});

describe("Hakediş (16, 17)", () => {
  /** 100 TL/saat tarife, 90 dk onaylı süre → iki eğitmen için 150 TL bekleyen hakediş; ilki onaylanır. */
  async function hakedisSenaryosu() {
    const e = await makeEvent();
    const org = await kullaniciRol(e.id, "ORGANIZER");
    const e1 = await kullaniciRol(e.id, "INSTRUCTOR"); const e2 = await kullaniciRol(e.id, "INSTRUCTOR");
    const s = await db.trainingSession.create({ data: { eventId: e.id, title: "Eğitim", location: "Lab", startsAt: new Date(Date.now() - D), plannedMinutes: 90, staff: { create: [{ userId: e1.id, role: "INSTRUCTOR" }, { userId: e2.id, role: "INSTRUCTOR" }] } } });
    girisYap(org);
    expect(await saveRateCard(null, form({ eventId: e.id, role: "INSTRUCTOR", hourlyTl: "100" }))).toMatchObject({ ok: true });
    expect(await approveActualMinutes(null, form({ eventId: e.id, sessionId: s.id, minutes: "90" }))).toMatchObject({ ok: true });
    const bul = (userId: string) => db.payout.findUniqueOrThrow({ where: { sessionId_userId: { sessionId: s.id, userId } } });
    const onayli = await bul(e1.id);
    expect(onayli).toMatchObject({ status: "PENDING", minutes: 90, hourlyRate: 10000, amount: 15000 });
    expect(await approvePayout(null, form({ eventId: e.id, payoutId: onayli.id }))).toMatchObject({ ok: true });
    const card = (await db.rateCard.findFirst({ where: { eventId: e.id } }))!;
    return { e, org, e1, e2, s, card, bul, onayliId: onayli.id };
  }

  it("16: tarife değişince onaylı hakediş korunur, yalnızca bekleyen yeniden hesaplanır", async () => {
    const { e, e1, e2, card, bul } = await hakedisSenaryosu();
    expect(await saveRateCard(null, form({ eventId: e.id, id: card.id, role: "INSTRUCTOR", hourlyTl: "200" }))).toMatchObject({ ok: true });
    expect(await recalcPending(null, form({ eventId: e.id }))).toMatchObject({ ok: true });
    expect(await bul(e1.id)).toMatchObject({ status: "APPROVED", minutes: 90, hourlyRate: 10000, amount: 15000 });
    expect(await bul(e2.id)).toMatchObject({ status: "PENDING", minutes: 90, hourlyRate: 20000, amount: 30000 });
    const log = await db.auditLog.findFirst({ where: { eventId: e.id, action: "RATECARD_UPDATE", entityId: card.id } });
    expect(JSON.parse(log!.data!)).toEqual({ old: 10000, new: 20000 });
  });

  it("17: süre düzeltmesi denetim kaydına yazılır; onaylı hakediş yalnızca gerekçeli düzeltmeyle değişir", async () => {
    const { e, org, e1, e2, s, bul, onayliId } = await hakedisSenaryosu();
    // Oturumun gerçekleşen süresi 90 → 120 dk olarak düzeltilir
    expect(await approveActualMinutes(null, form({ eventId: e.id, sessionId: s.id, minutes: "120" }))).toMatchObject({ ok: true });
    const sureLog = (await db.auditLog.findMany({ where: { eventId: e.id, action: "ACTUAL_MINUTES_APPROVE", entityId: s.id }, orderBy: { createdAt: "asc" } })).map((l) => ({ actorId: l.actorId, ...JSON.parse(l.data!) }));
    expect(sureLog).toHaveLength(2);
    expect(sureLog[0]).toMatchObject({ actorId: org.id, old: null, new: 90 });
    expect(sureLog[1]).toMatchObject({ actorId: org.id, old: 90, new: 120 });
    expect(await bul(e2.id)).toMatchObject({ status: "PENDING", minutes: 120, amount: 20000 });
    expect(await bul(e1.id)).toMatchObject({ status: "APPROVED", minutes: 90, amount: 15000 }); // onaylı kayıt kendiliğinden değişmez

    // Gerekçesiz düzeltme reddedilir
    const gerekcesiz = await correctPayout(null, form({ eventId: e.id, payoutId: onayliId, minutes: "120", hourlyTl: "100", reason: "" }));
    expect(hata(gerekcesiz)).toMatch(/gerekçesi zorunlu/);
    expect(await db.auditLog.count({ where: { action: "PAYOUT_CORRECTION", entityId: onayliId } })).toBe(0);
    // Organizatör olmayan düzeltemez
    girisYap(e1);
    expect(hata(await correctPayout(null, form({ eventId: e.id, payoutId: onayliId, minutes: "600", hourlyTl: "100", reason: "Kendi lehime düzeltme" })))).toMatch(/yetkiniz yok/);
    expect(await bul(e1.id)).toMatchObject({ minutes: 90, amount: 15000 });

    girisYap(org);
    expect(await correctPayout(null, form({ eventId: e.id, payoutId: onayliId, minutes: "120", hourlyTl: "100", reason: "Oturum 30 dk uzadı" }))).toMatchObject({ ok: true });
    expect(await bul(e1.id)).toMatchObject({ status: "APPROVED", minutes: 120, hourlyRate: 10000, amount: 20000 });
    const logs = await db.auditLog.findMany({ where: { action: "PAYOUT_CORRECTION", entityId: onayliId } });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ actorId: org.id, eventId: e.id, entity: "Payout" });
    expect(JSON.parse(logs[0]!.data!)).toEqual({ old: { minutes: 90, hourlyRate: 10000, amount: 15000 }, new: { minutes: 120, hourlyRate: 10000, amount: 20000 }, reason: "Oturum 30 dk uzadı" });
    expect(await db.notification.count({ where: { userId: e1.id, title: "Hakedişiniz düzeltildi" } })).toBe(1);
  });
});

describe("Dosya yükleme güvenliği (19)", () => {
  it("19: izinsiz tür, sahte uzantı, boyut aşımı ve zararlı içerik reddedilir; hiçbir kayıt oluşmaz", async () => {
    const u = await makeUser();
    const pdf = (govde: string) => Buffer.from(`%PDF-1.4\n${govde}\n%%EOF`);
    const png = (govde: string) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(govde)]);
    const dene = (b: Buffer | Uint8Array, name: string, type: string, kind: "TRANSCRIPT" | "IMAGE" | "GAME" | "MEDIA") => saveUpload(new File([new Uint8Array(b)], name, { type }), kind, u.id);

    // Tür: içerik imzasına bakılır — uzantı/MIME beyanı tek başına yetmez
    await expect(dene(Buffer.from("MZ\x90\x00\x03 çalıştırılabilir"), "transkript.pdf", "application/pdf", "TRANSCRIPT")).rejects.toThrow(/İzin verilmeyen dosya türü/);
    await expect(dene(Buffer.from("<html><script>alert(1)</script></html>"), "kapak.png", "image/png", "IMAGE")).rejects.toThrow(/İzin verilmeyen dosya türü/);
    await expect(dene(png("gerçek png imzası"), "transkript.pdf", "application/pdf", "TRANSCRIPT")).rejects.toThrow(/İzin verilmeyen dosya türü/);
    await expect(dene(pdf("geçerli pdf"), "oyun.zip", "application/zip", "GAME")).rejects.toThrow(/İzin verilmeyen dosya türü/);
    // Boyut
    const buyuk = new Uint8Array(10 * 1024 * 1024 + 1); buyuk.set(Buffer.from("%PDF-1.4\n"));
    await expect(dene(buyuk, "buyuk.pdf", "application/pdf", "TRANSCRIPT")).rejects.toThrow(/en fazla 10 MB/);
    await expect(dene(Buffer.alloc(0), "bos.pdf", "application/pdf", "TRANSCRIPT")).rejects.toThrow(/Dosya seçilmedi/);
    // Zararlı içerik
    await expect(dene(pdf("1 0 obj << /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >> endobj"), "t.pdf", "application/pdf", "TRANSCRIPT")).rejects.toThrow(/güvenlik kontrolünden geçemedi/);
    await expect(dene(pdf("1 0 obj << /S /Launch /F (cmd.exe) >> endobj"), "t.pdf", "application/pdf", "TRANSCRIPT")).rejects.toThrow(/güvenlik kontrolünden geçemedi/);
    await expect(dene(png("IDAT<script>alert(1)</script>"), "kapak.png", "image/png", "IMAGE")).rejects.toThrow(/güvenlik kontrolünden geçemedi/);
    await expect(dene(png("<?php system($_GET['c']); ?>"), "foto.png", "image/png", "MEDIA")).rejects.toThrow(/güvenlik kontrolünden geçemedi/);

    expect(await db.storedFile.count({ where: { ownerId: u.id } })).toBe(0);
    // Kontrol: temiz PDF kabul edilir, disk adı rastgele üretilir, görünen ad temizlenir
    const ok = await saveUpload(new File([new Uint8Array(pdf("temiz içerik"))], "../../etc/not dökümü.pdf", { type: "application/pdf" }), "TRANSCRIPT", u.id);
    expect(ok).toMatchObject({ visibility: "PRIVATE", mime: "application/pdf" });
    expect(ok.storageKey).toMatch(/^[A-Za-z0-9_-]+\.pdf$/);
    expect(ok.originalName).not.toMatch(/[\\/]/);
  });
});

describe("GitHub kesintisi (21)", () => {
  it("21: GitHub erişilemezken (ağ hatası / 500) sistem çalışmaya devam eder, önbellekteki özet korunur", async () => {
    const e = await makeEvent(); const org = await kullaniciRol(e.id, "ORGANIZER");
    const onbellek = { login: "octocat", name: "Sentetik", profileUrl: "https://github.com/octocat", publicRepos: 3, followers: 1, languages: [], lastActivity: null, fetchedAt: new Date(Date.now() - 3 * D).toISOString() };
    const bos = await makeApplication(e.id, (await makeUser()).id, { github: "https://github.com/octocat" });
    const eskimis = await makeApplication(e.id, (await makeUser()).id, { github: "https://github.com/octocat", githubSummary: JSON.stringify(onbellek) });

    for (const kesinti of [
      vi.fn(async () => { throw new TypeError("fetch failed"); }),
      vi.fn(async () => new Response("upstream error", { status: 500 })),
      vi.fn(async () => new Response("<html>bakım</html>", { status: 200 })), // JSON olmayan yanıt
    ]) {
      vi.stubGlobal("fetch", kesinti);
      expect(await fetchGithubSummary("octocat")).toBeNull();
      expect(await getGithubSummary(bos)).toEqual({ summary: null, stale: false, unavailable: true });
      expect(await getGithubSummary(eskimis)).toEqual({ summary: onbellek, stale: true, unavailable: true });
      expect(kesinti).toHaveBeenCalled();
      // Organizatörün "yenile" işlemi çökmez; anlaşılır hata döner ve başvuru kaydı bozulmaz
      girisYap(org);
      const r = await refreshGithub(null, form({ eventId: e.id, appId: eskimis.id }));
      expect(r.ok).toBe(false);
      expect(hata(r)).toMatch(/GitHub'a şu an ulaşılamıyor/);
    }
    expect((await db.application.findUnique({ where: { id: eskimis.id } }))!.githubSummary).toBe(JSON.stringify(onbellek));
    expect((await db.application.findUnique({ where: { id: bos.id } }))).toMatchObject({ githubSummary: null, status: "SUBMITTED" });
    // GitHub adresi olmayan başvuruda ağa hiç çıkılmaz
    const cagri = vi.fn(async () => { throw new Error("çağrılmamalı"); });
    vi.stubGlobal("fetch", cagri);
    expect(await getGithubSummary({ id: bos.id, github: null, githubSummary: null })).toEqual({ summary: null, stale: false, unavailable: false });
    expect(cagri).not.toHaveBeenCalled();
  });
});

describe("Halk oylaması (24)", () => {
  async function oylama() {
    const a = await takimVeOyun({ votingOpen: true }, { published: true });
    const team2 = await db.team.create({ data: { eventId: a.e.id, name: `Takım ${uid()}` } });
    const game2 = await db.game.create({ data: { eventId: a.e.id, teamId: team2.id, slug: `g-${uid()}`, title: "Oyun 2", description: "d", genre: "x", engine: "x", published: true } });
    return { ...a, game2 };
  }

  it("24: castVote ile eş zamanlı gelen mükerrer oylardan yalnızca biri kaydedilir", async () => {
    const { e, game } = await oylama();
    const secmen = await makeUser();
    girisYap(secmen);
    const r = await Promise.all(Array.from({ length: 6 }, () => castVote(null, form({ eventId: e.id, gameId: game.id }))));
    expect(r.some((x) => x.ok)).toBe(true);
    expect(await db.vote.count({ where: { eventId: e.id, voterId: secmen.id } })).toBe(1);
    expect(await db.vote.count({ where: { gameId: game.id } })).toBe(1);
    // Sonradan aynı oyuna tekrar oy: sayı değişmez
    expect(await castVote(null, form({ eventId: e.id, gameId: game.id }))).toMatchObject({ ok: true });
    expect(await db.vote.count({ where: { gameId: game.id } })).toBe(1);
  });

  it("24: eş zamanlı oy değiştirme isteklerinde kişi başı tek oy kalır; kendi takımına ve kapalı oylamaya oy yok", async () => {
    const { e, uye, game, game2 } = await oylama();
    const secmen = await makeUser();
    girisYap(secmen);
    expect(await castVote(null, form({ eventId: e.id, gameId: game.id }))).toMatchObject({ ok: true });
    await Promise.all([game2, game, game2, game, game2].map((g) => castVote(null, form({ eventId: e.id, gameId: g.id }))));
    expect(await db.vote.count({ where: { eventId: e.id, voterId: secmen.id } })).toBe(1);
    expect(await db.vote.count({ where: { eventId: e.id } })).toBe(1);

    girisYap(uye);
    expect(hata(await castVote(null, form({ eventId: e.id, gameId: game.id })))).toMatch(/Kendi takımınızın/);
    await db.event.update({ where: { id: e.id }, data: { votingOpen: false } });
    girisYap(await makeUser());
    expect(hata(await castVote(null, form({ eventId: e.id, gameId: game2.id })))).toMatch(/Oylama şu anda kapalı/);
    expect(await db.vote.count({ where: { eventId: e.id } })).toBe(1);
  });
});
