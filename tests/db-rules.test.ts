import { describe, it, expect } from "vitest";
import { db } from "@/lib/db";
import { consumeToken } from "@/lib/auth";
import { randomToken, sha256 } from "@/lib/crypto";
import { makeApplication, makeEvent, makeUser } from "./helpers";

describe("Kabul testleri — veritabanı kuralları", () => {
  it("01: mükerrer başvuru DB seviyesinde engellenir (aynı kullanıcı ve aynı öğrenci no)", async () => {
    const e = await makeEvent(); const u = await makeUser(); const u2 = await makeUser();
    const a = await makeApplication(e.id, u.id);
    await expect(makeApplication(e.id, u.id)).rejects.toMatchObject({ code: "P2002" });
    await expect(makeApplication(e.id, u2.id, { studentNo: a.studentNo })).rejects.toMatchObject({ code: "P2002" });
  });

  it("05: geçici kimlik/aktivasyon token'ı yeniden kullanılamaz (eş zamanlı iki istek dahil)", async () => {
    const u = await makeUser();
    const token = randomToken();
    await db.authToken.create({ data: { userId: u.id, type: "ACTIVATION", tokenHash: sha256(token), expiresAt: new Date(Date.now() + 6e5) } });
    const results = await Promise.allSettled([consumeToken(token, "ACTIVATION"), consumeToken(token, "ACTIVATION")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await expect(consumeToken(token, "ACTIVATION")).rejects.toThrow();
  });

  it("süresi dolmuş token reddedilir", async () => {
    const u = await makeUser(); const token = randomToken();
    await db.authToken.create({ data: { userId: u.id, type: "PASSWORD_RESET", tokenHash: sha256(token), expiresAt: new Date(Date.now() - 1000) } });
    await expect(consumeToken(token, "PASSWORD_RESET")).rejects.toThrow();
  });

  it("09: mükerrer yoklama reddedilir", async () => {
    const e = await makeEvent(); const u = await makeUser();
    const s = await db.trainingSession.create({ data: { eventId: e.id, title: "T", location: "L", startsAt: new Date(), plannedMinutes: 60 } });
    await db.attendance.create({ data: { sessionId: s.id, userId: u.id, status: "PRESENT", method: "QR" } });
    await expect(db.attendance.create({ data: { sessionId: s.id, userId: u.id, status: "PRESENT", method: "QR" } })).rejects.toMatchObject({ code: "P2002" });
  });

  it("24: eş zamanlı oylar tutarlı kalır (kişi başı tek oy)", async () => {
    const e = await makeEvent(); const voter = await makeUser(); const owner = await makeUser();
    const team = await db.team.create({ data: { eventId: e.id, name: "T" } });
    const g = await db.game.create({ data: { eventId: e.id, teamId: team.id, slug: `g-${e.id}`, title: "G", description: "d", genre: "x", engine: "x" } });
    void owner;
    const r = await Promise.allSettled(Array.from({ length: 5 }, () => db.vote.create({ data: { eventId: e.id, gameId: g.id, voterId: voter.id, ipHash: "h" } })));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await db.vote.count({ where: { gameId: g.id } })).toBe(1);
  });

  it("20: yeni tema versiyonu eski versiyonu değiştirmez", async () => {
    const e = await makeEvent();
    const v1 = await db.eventTheme.create({ data: { eventId: e.id, version: 1, isActive: true, primaryColor: "#111111" } });
    await db.eventTheme.create({ data: { eventId: e.id, version: 2, isActive: false, primaryColor: "#222222" } });
    await expect(db.eventTheme.create({ data: { eventId: e.id, version: 2, primaryColor: "#333333" } })).rejects.toMatchObject({ code: "P2002" });
    expect((await db.eventTheme.findUnique({ where: { id: v1.id } }))!.primaryColor).toBe("#111111");
  });
});
