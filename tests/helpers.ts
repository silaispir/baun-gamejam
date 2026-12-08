import { db } from "@/lib/db";
let n = 0;
export const uid = () => `${Date.now().toString(36)}${(n++).toString(36)}`;
export async function makeUser(extra: Record<string, unknown> = {}) {
  const id = uid();
  return db.user.create({ data: { email: `u${id}@ogr.balikesir.edu.tr`, name: `Test Kullanıcı ${id}`, passwordHash: "x", emailVerifiedAt: new Date(), ...extra } });
}
export async function makeEvent(extra: Record<string, unknown> = {}) {
  const now = Date.now(), D = 864e5;
  return db.event.create({ data: {
    slug: `ev-${uid()}`, name: "Test Etkinliği", year: 2026, description: "x", location: "x", contact: "x", status: "PUBLISHED",
    applicationStart: new Date(now - 5 * D), applicationEnd: new Date(now + 5 * D), trainingStart: new Date(now + 6 * D), trainingEnd: new Date(now + 10 * D),
    jamStart: new Date(now + 11 * D), jamEnd: new Date(now + 13 * D), resultsAt: new Date(now + 14 * D), ...extra,
  } });
}
export async function makeApplication(eventId: string, userId: string, extra: Record<string, unknown> = {}) {
  const fac = await db.faculty.upsert({ where: { name: "Test Fakültesi" }, create: { name: "Test Fakültesi" }, update: {} });
  const dep = await db.department.upsert({ where: { facultyId_name: { facultyId: fac.id, name: "Test Bölümü" } }, create: { name: "Test Bölümü", facultyId: fac.id }, update: {} });
  const f = await db.storedFile.create({ data: { ownerId: userId, kind: "TRANSCRIPT", visibility: "PRIVATE", storageKey: `t-${uid()}.pdf`, originalName: "t.pdf", mime: "application/pdf", size: 10, sha256: "x" } });
  return db.application.create({ data: {
    eventId, userId, fullName: "Test", studentNo: String(100000000 + Math.floor(Math.random() * 899999999)), phone: "05300000000", email: `${uid()}@ogr.balikesir.edu.tr`,
    facultyId: fac.id, departmentId: dep.id, classYear: 2, gpa: 3, category: "PROGRAMMER", transcriptId: f.id, ...extra,
  } });
}
