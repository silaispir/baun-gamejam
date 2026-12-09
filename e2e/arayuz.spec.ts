import { test, expect } from "@playwright/test";
import { USERS, eventId, login } from "./helpers";

test.describe("Arayüz (madde 25)", () => {
  test("koyu tema seçimi uygulanır ve sayfa yenilense de korunur", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Koyu temaya geç" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.getByRole("button", { name: "Açık temaya geç" })).toBeVisible();
  });

  test("mobilde üst menü açılır ve bağlantılar çalışır", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    await page.locator("header details > summary").click();
    const nav = page.getByRole("navigation", { name: "Mobil menü" });
    await expect(nav).toBeVisible();
    await nav.getByRole("link", { name: "Oyunlar" }).click();
    await expect(page).toHaveURL(/\/oyunlar/);
  });

  test("mobilde panel menüsü çekmece olarak açılır ve Esc ile kapanır", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await login(page, USERS.participant);
    await page.getByRole("button", { name: "Menüyü aç" }).click();
    const nav = page.getByRole("dialog", { name: "Panel menüsü" });
    await expect(nav).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(nav).toBeHidden();
  });

  test("katılımcı kendi devam durumunu görür (mobil yoklama deneyimi)", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await login(page, USERS.participant);
    const id = await eventId(page, "Kış Kampı");
    await page.goto(`/panel/e/${id}/yoklamam`);
    await expect(page.getByText(/%/).first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "yatay taşma olmamalı").toBeLessThanOrEqual(1);
  });

  test("klavye ile giriş formu doldurulup gönderilebilir", async ({ page }) => {
    await page.goto("/giris");
    await page.getByLabel("E-posta").focus();
    await page.keyboard.type(USERS.participant);
    await page.keyboard.press("Tab");
    await page.keyboard.type("Demo12345!");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/panel/);
  });

  test("katılımcı başarımlarını gerçek verilerden görür", async ({ page }) => {
    await login(page, USERS.participant);
    const id = await eventId(page, "Kış Kampı");
    await page.goto(`/panel/e/${id}`);
    const section = page.locator("section[aria-labelledby=basarimlar]");
    await expect(section.getByRole("heading", { name: "Başarımlar" })).toBeVisible();
    await expect(section.getByText(/\d+ \/ 10 kazanıldı/)).toBeVisible();
    await expect(section.getByText("Takım oyuncusu")).toBeVisible();
  });

  test("ana sayfa seviye çizelgesi şu anki aşamayı işaretler", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Başvurudan belgeye beş seviye" })).toBeVisible();
    await expect(page.getByText("Şu an bu seviyede")).toHaveCount(1);
  });

  test("hareketi azalt tercihinde animasyonlar kapanır", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto("/");
    const dur = await page.locator(".page-enter").evaluate((el) => parseFloat(getComputedStyle(el).animationDuration));
    expect(dur).toBeLessThan(0.01);
    await ctx.close();
  });
});
