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

  test("kampüsün saati klavyeyle sarılır ve durdurulur, yatay taşma yapmaz", async ({ page }) => {
    await page.goto("/");
    const time = page.getByRole("slider", { name: "Jam'in hangi saati" });
    await page.getByRole("button", { name: "Zamanı durdur" }).click();
    await expect(page.getByRole("button", { name: "Zamanı akıt" })).toBeVisible();
    await time.focus();
    await page.keyboard.press("End");
    await expect(time).toHaveAttribute("aria-valuetext", /Teslim kapandı/);
    await page.keyboard.press("Home");
    await expect(time).toHaveAttribute("aria-valuetext", /Tema açıklanıyor/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test("jam masasında çizilen bölüm prototipte ve oyunda oynanır", async ({ page }) => {
    await page.goto("/");
    const lab = page.locator("#jam-masasi");
    const stage = lab.getByRole("group", { name: "Oyunun aşaması" });
    await lab.scrollIntoViewIfNeeded();
    // eskiz: ışık aracıyla ikinci kareye ışık as (5 ışık olur), klavyeyle geri sil
    const paper = lab.getByRole("application", { name: "Çizim alanı" });
    await lab.getByRole("button", { name: "Işık", exact: true }).click();
    const box = (await paper.boundingBox())!;
    await paper.click({ position: { x: (box.width * 2.5) / 20, y: (box.height * 9.5) / 11 } });
    await expect(lab.getByRole("button", { name: "Hazır bölüme dön" })).toBeVisible();
    await lab.getByRole("button", { name: "Prototipi dene" }).click();
    await expect(stage.getByRole("button", { name: /Prototip/ })).toHaveAttribute("aria-pressed", "true");
    await expect(lab.getByText("0 / 5 ışık")).toBeVisible();
    // elle oyna: sağa yürüyünce ilk ışık toplanır
    const field = lab.getByRole("application", { name: "Oyun alanı" });
    await expect(field).toBeFocused();
    await lab.getByRole("button", { name: "Oyna", exact: true }).click();
    await expect(field).toBeFocused();
    await expect(lab.getByRole("button", { name: "Oyna", exact: true })).toHaveCount(0);
    await page.keyboard.down("ArrowRight");
    await expect(lab.getByText("1 / 5 ışık")).toBeVisible();
    await page.keyboard.up("ArrowRight");
    // sıçrama kısılınca test oyuncusu bitiremez
    await lab.getByRole("slider", { name: /Sıçrama/ }).focus();
    await page.keyboard.press("Home");
    await lab.getByRole("button", { name: "Test oyuncusu denesin" }).click();
    await expect(lab.getByRole("status")).toContainText("bitiremedi");
    // yeterli sıçramayla bitmiş oyunu sonuna kadar oynar
    await lab.getByRole("slider", { name: /Sıçrama/ }).fill("3.4");
    await lab.getByRole("button", { name: "Oyunu aç" }).click();
    await lab.getByRole("button", { name: "Test oyuncusu denesin" }).click();
    await expect(lab.getByRole("heading", { name: /sn sürdü/ })).toBeVisible({ timeout: 20_000 });
    await expect(lab.getByText("5 / 5 ışık")).toBeVisible();
    // sıra ziyaretçiye geçer: oyun baştan başlar, klavye çalışır
    await lab.getByRole("button", { name: "Şimdi sen oyna" }).click();
    await expect(lab.getByText("0 / 5 ışık")).toBeVisible();
    await page.keyboard.down("ArrowRight");
    await expect(lab.getByText("1 / 5 ışık")).toBeVisible();
    await page.keyboard.up("ArrowRight");
  });

  test("telefonda jam masası ekrandaki düğmelerle oynanır", async ({ browser }) => {
    const phone = await browser.newContext({ hasTouch: true, isMobile: true });
    const page = await phone.newPage();
    await page.emulateMedia({ reducedMotion: "reduce" }); // sayfa kayarken basmamak için
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    const lab = page.locator("#jam-masasi");
    await lab.getByRole("button", { name: "Prototipi dene" }).click();
    await expect(lab.getByRole("application", { name: "Oyun alanı" })).toBeInViewport({ ratio: 0.6 });
    await expect(lab.getByText("0,0 sn")).toBeVisible(); // süre ilk harekete kadar bekler
    await lab.getByRole("button", { name: "Sağa yürü" }).click({ delay: 400 });
    await expect(lab.getByText("0,0 sn")).toHaveCount(0);
    await phone.close();
  });

  test("bilgisayarda jam masası klavyeyle oynanır, ekranda yön düğmesi çıkmaz", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const lab = page.locator("#jam-masasi");
    await lab.locator(".frame").evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 90));
    await lab.getByRole("button", { name: "Hemen oyna" }).click();
    await expect(lab.getByRole("button", { name: "Sağa yürü" })).toBeHidden();
    await expect(lab.getByRole("button", { name: "Oyna", exact: true })).toHaveCount(0); // beklemeden başlar
    const title = (await lab.getByRole("heading", { name: "Işıkları yak" }).boundingBox())!;
    await page.mouse.click(title.x + 20, title.y + 15); // dışarı tıklayınca durur (fareyle: sayfa kaymadan)
    await expect(lab.getByRole("button", { name: "Oyna", exact: true })).toBeVisible();
    await page.keyboard.press("ArrowRight", { delay: 300 }); // yeniden tıklamadan sürer
    await expect(lab.getByText("0,0 sn")).toHaveCount(0);
    await page.mouse.click(title.x + 20, title.y + 15);
    await expect(lab.getByRole("button", { name: "Devam et" })).toBeVisible();
    await page.keyboard.press("ArrowRight", { delay: 300 });
    await expect(lab.getByRole("button", { name: "Devam et" })).toHaveCount(0);
  });

  test("üst menü dar masaüstü genişliklerinde tek satırda kalır", async ({ page }) => {
    for (const width of [1024, 1200, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      const heights = await page.getByRole("navigation", { name: "Ana menü" }).getByRole("link").evaluateAll((a) => a.map((x) => x.getBoundingClientRect().height));
      expect(Math.max(...heights), `${width}px`).toBeLessThan(32);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}px taşma`).toBeLessThanOrEqual(0);
    }
  });

  test("binadaki odalara basınca ışık yanar ve o odanın işi anlatılır", async ({ page }) => {
    await page.goto("/");
    const rooms = page.getByRole("group", { name: "Binadaki odalar" });
    await expect(rooms.getByRole("button", { name: /Kayıt ofisi/ })).toHaveAttribute("aria-pressed", "true");
    await rooms.getByRole("button", { name: /Jüri odası/ }).click();
    await expect(rooms.getByRole("button", { name: /Jüri odası/ })).toHaveAttribute("aria-pressed", "true");
    await expect(rooms.getByRole("button", { name: /Kayıt ofisi/ })).toHaveAttribute("aria-pressed", "false");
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
    // süreç yolu sabitlenmez (dikey liste), kampüsün saati kendiliğinden akmaz
    await expect(page.locator("section#surec")).not.toHaveClass(/is-pinned/);
    await expect(page.getByRole("button", { name: "Zamanı akıt" })).toBeVisible();
    await ctx.close();
  });
});
