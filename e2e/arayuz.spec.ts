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

  test("ana sayfa süreç şeridi sabitlenip yatay kayar ve şu anki aşamayı işaretler", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const track = page.locator("section#surec");
    await expect(track.getByRole("heading", { name: /Başvurudan belgeye/ })).toBeVisible();
    await expect(track.getByRole("listitem").filter({ hasText: "şu an bu aşamada" })).toContainText("Başvuru");
    const lastX = () => track.locator(".stage-card").last().evaluate((el) => el.getBoundingClientRect().left);
    await track.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + 5));
    await expect(track).toHaveClass(/is-pinned/);
    const before = await lastX();
    await page.mouse.wheel(0, 1600);
    await expect.poll(lastX).toBeLessThan(before - 300);
  });

  test("jam dünyası aşama düğmeleriyle değişir, yatay taşma yapmaz", async ({ page }) => {
    await page.goto("/");
    const steps = page.getByRole("group", { name: "Dünyanın aşaması" });
    await expect(page.locator(".jam-world[data-ready]")).toBeVisible();
    await steps.getByRole("button", { name: /Prototip/ }).click();
    await expect(steps.getByRole("button", { name: /Prototip/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Gri kutular oynanır hâle gelir.")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test("jam stüdyosu tanıtımı duraklatılır ve zaman çizelgesi klavyeyle sarılır", async ({ page }) => {
    await page.goto("/");
    const studio = page.getByRole("region", { name: /48 saatte fikirden oynanabilir oyuna/ });
    await studio.scrollIntoViewIfNeeded();
    await studio.getByRole("button", { name: "Tanıtımı duraklat" }).click();
    await expect(studio.getByRole("button", { name: "Tanıtımı oynat" })).toBeVisible();
    const time = studio.getByRole("slider", { name: /Jam zaman çizelgesi/ });
    await time.focus();
    await page.keyboard.press("End");
    await expect(time).toHaveAttribute("aria-valuetext", /Oyun aşaması/);
    await expect(studio.getByText("v3 jüriye teslim edildi")).toBeVisible();
    await page.keyboard.press("Home");
    await expect(time).toHaveAttribute("aria-valuetext", /Fikir aşaması/);
  });

  test("roller sekmeleri klavyeyle değişir, SSS açılıp kapanır", async ({ page }) => {
    await page.goto("/");
    const tab = page.getByRole("tab", { name: "Katılımcı" });
    await tab.scrollIntoViewIfNeeded();
    await tab.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Organizatör" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel")).toContainText("Etkinliği uçtan uca");
    const q = page.getByRole("button", { name: "Takımları kim kuruyor?" });
    await q.click();
    await expect(q).toHaveAttribute("aria-expanded", "true");
    await q.click();
    await expect(q).toHaveAttribute("aria-expanded", "false");
  });

  test("hareketi azalt tercihinde animasyonlar kapanır", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto("/");
    const dur = await page.locator(".page-enter").evaluate((el) => parseFloat(getComputedStyle(el).animationDuration));
    expect(dur).toBeLessThan(0.01);
    // başlık kelimeleri gizlenmez, süreç şeridi sabitlenmez (dikey liste)
    expect(await page.locator("h1 .wi-in").first().evaluate((el) => getComputedStyle(el).transform)).toBe("none");
    await expect(page.locator("section#surec")).not.toHaveClass(/is-pinned/);
    // tanıtım kendiliğinden oynamaz, bitmiş oyunu gösterir
    await expect(page.getByRole("button", { name: "Tanıtımı oynat" })).toBeVisible();
    await expect(page.getByText("v3 jüriye teslim edildi")).toBeVisible();
    await ctx.close();
  });
});
