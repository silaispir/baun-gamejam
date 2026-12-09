import { expect, type Page } from "@playwright/test";

export const PASSWORD = "Demo12345!"; // seed'deki sentetik demo hesaplarının ortak şifresi
export const USERS = {
  admin: "admin@balikesir.edu.tr",
  organizer: "organizator@balikesir.edu.tr",
  instructor: "egitmen@balikesir.edu.tr",
  assistant: "yardimci@balikesir.edu.tr",
  jury: "juri@example.com",
  participant: "katilimci@ogr.balikesir.edu.tr",
  applicant: "ogrenci@ogr.balikesir.edu.tr",
} as const;

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/giris");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
  await expect(page).toHaveURL(/\/panel/);
}

/** Paneldeki etkinlik kartından etkinliğin panel kimliğini (cuid) bulur; seed her çalıştırmada yeni kimlik üretir. */
export async function eventId(page: Page, name: string) {
  await page.goto("/panel");
  const href = await page.getByRole("link", { name: new RegExp(name) }).first().getAttribute("href");
  const id = href?.match(/\/panel\/e\/([^/?#]+)/)?.[1];
  expect(id, `${name} için panel bağlantısı`).toBeTruthy();
  return id!;
}
