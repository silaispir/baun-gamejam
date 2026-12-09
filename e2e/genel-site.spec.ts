import { test, expect } from "@playwright/test";
import { USERS, login } from "./helpers";

test.describe("Genel site (ziyaretçi)", () => {
  test("ana sayfa yayındaki etkinlikleri ve oyunları listeler", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Bahar Game Jam 2027").first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Loop Hero Jr/ }).first()).toBeVisible();
  });

  test("başvurusu açık etkinlikte Başvur düğmesi girişe yönlendirir ve geri döner", async ({ page }) => {
    await page.goto("/etkinlik/bahar-jam-2027");
    await page.getByRole("link", { name: "Başvur" }).first().click();
    await expect(page).toHaveURL(/\/giris\?next=%2Fetkinlik%2Fbahar-jam-2027%2Fbasvuru/);
  });

  test("korumalı panel oturumsuz açılamaz", async ({ page }) => {
    await page.goto("/panel");
    await expect(page).toHaveURL(/\/giris/);
  });

  test("tamamlanan etkinliğin sonuçları ve arşiv sayfası görüntülenir", async ({ page }) => {
    await page.goto("/etkinlik/game-jam-2025/sonuclar");
    await expect(page.getByText("Genel sıralama")).toBeVisible();
    await page.goto("/arsiv/game-jam-2024");
    await expect(page.getByRole("heading", { name: "BAÜN Game Jam 2024" })).toBeVisible();
  });

  test("bilinmeyen adres Türkçe 404 sayfası gösterir", async ({ page }) => {
    const res = await page.goto("/boyle-bir-sayfa-yok");
    expect(res?.status()).toBe(404);
    await expect(page.getByText("Sayfa bulunamadı")).toBeVisible();
  });
});

test.describe("Belge doğrulama (kabul testi 22)", () => {
  test("geçerli belge doğrulanır", async ({ page }) => {
    await page.goto("/dogrula/BAUN-2025-DEMO-0001");
    await expect(page.getByText("Belge geçerli")).toBeVisible();
  });
  test("iptal edilmiş belge geçersiz görünür; PDF oturumsuz 401, yetkiliye 410 döner", async ({ page, request }) => {
    await page.goto("/dogrula/BAUN-2025-IPTL-0002");
    await expect(page.getByText(/GEÇERSİZ — iptal edildi/)).toBeVisible();
    expect((await request.get("/api/certificates/BAUN-2025-IPTL-0002/pdf")).status()).toBe(401);
    await login(page, USERS.admin);
    expect((await page.request.get("/api/certificates/BAUN-2025-IPTL-0002/pdf")).status()).toBe(410);
  });
  test("olmayan belge kodu bulunamaz", async ({ page }) => {
    await page.goto("/dogrula/BAUN-2025-YOKK-9999");
    await expect(page.getByText("Belge bulunamadı")).toBeVisible();
  });
});

test("güvenlik başlıkları gönderilir", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("SAMEORIGIN");
  expect(h["referrer-policy"]).toBeTruthy();
  expect(h["strict-transport-security"]).toContain("max-age");
});
