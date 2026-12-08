import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().email("Geçerli bir e-posta girin.").max(160);
export const passwordSchema = z.string().min(10, "Şifre en az 10 karakter olmalı.").max(128).regex(/\d/, "Şifre en az bir rakam içermeli.").regex(/[^\d\s]/, "Şifre en az bir harf içermeli.");
export const nameSchema = z.string().trim().min(3, "Ad soyad en az 3 karakter.").max(80);
export const phoneSchema = z.string().trim().regex(/^(\+90|0)?\s?5\d{2}\s?\d{3}\s?\d{2}\s?\d{2}$/, "Geçerli bir cep telefonu girin (5xx xxx xx xx).");
export const studentNoSchema = z.string().trim().regex(/^\d{9,12}$/, "Öğrenci numarası 9-12 haneli olmalı.");
export const urlSchema = z.string().trim().url("Geçerli bir URL girin.").max(300).refine((u) => /^https?:\/\//i.test(u), "Yalnızca http(s) bağlantıları.");
export const optionalUrl = z.union([z.literal(""), urlSchema]).optional().transform((v) => (v ? v : null));
export const githubUrl = z.union([z.literal(""), z.string().trim().regex(/^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/?$/, "GitHub profil adresi https://github.com/kullanici biçiminde olmalı.")])
  .optional().transform((v) => (v ? v.replace(/\/$/, "") : null));
export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Renk #RRGGBB biçiminde olmalı.");
export const dateInput = z.string().min(1, "Tarih gerekli.").transform((s, ctx) => {
  const d = new Date(s);
  if (isNaN(d.getTime())) { ctx.addIssue({ code: "custom", message: "Geçersiz tarih." }); return z.NEVER; }
  return d;
});
export const intInput = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

export function allowedEmailDomains() {
  return (process.env.UNIVERSITY_EMAIL_DOMAINS ?? "ogr.balikesir.edu.tr,balikesir.edu.tr").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
}
export function isUniversityEmail(email: string) {
  const domain = email.toLowerCase().split("@")[1] ?? "";
  return allowedEmailDomains().includes(domain);
}

/** FormData → düz nesne (dosyalar hariç). */
export function formObj(fd: FormData) {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") o[k] = v;
  return o;
}
