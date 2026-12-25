import { test, expect } from "@playwright/test";
import { USERS, eventId, login } from "./helpers";

test.describe("Kimlik doğrulama", () => {
  test("hatalı şifre genel bir hata mesajıyla reddedilir", async ({ page }) => {
    await page.goto("/giris");
    await page.getByLabel("E-posta").fill(USERS.participant);
    await page.getByLabel("Şifre", { exact: true }).fill("YanlisSifre1!");
    await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
    await expect(page.getByText("E-posta veya şifre hatalı.")).toBeVisible();
    await expect(page).toHaveURL(/\/giris/);
  });

  test("giriş ve çıkış; çıkıştan sonra panel kapanır", async ({ page }) => {
    await login(page, USERS.participant);
    await expect(page.getByRole("heading", { name: /Günaydın|İyi (günler|akşamlar|geceler)/ })).toBeVisible();
    await page.getByRole("button", { name: "Çıkış yap" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/panel"));
    await page.goto("/panel");
    await expect(page).toHaveURL(/\/giris/);
  });
});

test.describe("Yetkilendirme (kabul testleri 06–07, 11, 18)", () => {
  test("katılımcı organizatör sayfasına giremez", async ({ page }) => {
    await login(page, USERS.participant);
    const id = await eventId(page, "Kış Kampı");
    for (const s of ["basvurular", "secim", "ucretler", "juri-yonetim", "raporlar"]) {
      await page.goto(`/panel/e/${id}/${s}`);
      await expect(page, s).toHaveURL(new RegExp(`/panel/e/${id}\\?yetkisiz=1`));
      await expect(page.getByRole("alert").filter({ hasText: "yetkiniz bulunmuyor" })).toBeVisible();
    }
  });

  test("katılımcı başvuru dışa aktarma API'sine erişemez (403)", async ({ page }) => {
    await login(page, USERS.participant);
    const id = await eventId(page, "Kış Kampı");
    const res = await page.request.get(`/api/events/${id}/applications/export`);
    expect(res.status()).toBe(403);
  });

  test("yarışma teması açıklanma zamanından önce okunamaz", async ({ page, request }) => {
    await login(page, USERS.organizer);
    const id = await eventId(page, "Bahar Game Jam 2027");
    const anon = await request.get(`/api/events/${id}/jam-theme`, { headers: { cookie: "" } });
    const body = await anon.json();
    expect(body.revealed).toBe(false);
    expect(body.theme).toBeNull();
  });

  test("eğitmen yalnızca kendi hakedişini görür, ücret yönetimine giremez", async ({ page }) => {
    await login(page, USERS.instructor);
    const id = await eventId(page, "Kış Kampı");
    await page.goto(`/panel/e/${id}/hakedis`);
    await expect(page.getByRole("heading", { name: "Hakedişlerim" })).toBeVisible();
    await expect(page.getByText("Toplam hakediş", { exact: false }).first()).toBeVisible();
    await page.goto(`/panel/e/${id}/ucretler`);
    await expect(page).toHaveURL(/yetkisiz=1/);
  });

  test("sistem yöneticisi kullanıcı ve denetim kayıtlarını görür; organizatör göremez", async ({ page }) => {
    await login(page, USERS.admin);
    await page.goto("/panel/admin/kullanicilar?q=katilimci");
    await expect(page.getByText(USERS.participant)).toBeVisible();
    await page.goto("/panel/admin/denetim");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.getByRole("button", { name: "Çıkış yap" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/panel"));
    await login(page, USERS.organizer);
    await page.goto("/panel/admin/kullanicilar?q=katilimci");
    await expect(page.getByText(USERS.participant)).toHaveCount(0);
  });
});
