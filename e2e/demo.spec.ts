import { expect, test, type Page } from "@playwright/test";
import { openAccountMenu, SEED } from "./helpers";

/** The demo must work for anybody with the link, and lead nowhere else. */

async function openDemo(page: Page) {
  await page.goto("/demo");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("button", { name: "Animation überspringen" }).click();
  await expect(page.getByRole("dialog")).toContainText("Willkommen bei LeadWon");
}

test("opens with cursors that build the dashboard, then the tour starts", async ({ page }) => {
  await page.goto("/demo");
  const opening = page.locator("[data-opening-cover]");
  await expect(opening).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toContainText("Willkommen bei LeadWon", { timeout: 25_000 });
  await expect(opening).toHaveCount(0);
  // Nothing of the animation stays behind on the page.
  expect(
    await page.evaluate(
      () =>
        [...document.querySelectorAll("[data-intro], [data-intro] li")].filter((el) => {
          const { opacity, clipPath, transform } = getComputedStyle(el);
          return opacity !== "1" || clipPath !== "none" || transform !== "none";
        }).length,
    ),
  ).toBe(0);
});

test("the opening plays once per tab, also after the demo link was left", async ({ page, context }) => {
  await openDemo(page);
  await lookAround(page);
  const opening = page.locator("[data-opening-cover]");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Handlungsbedarf" })).toBeVisible();
  await expect(opening).toHaveCount(0);

  const tab = await context.newPage();
  await tab.goto("/dashboard");
  await tab.getByRole("button", { name: "Animation überspringen" }).click();
  await expect(tab.locator("[data-opening-cover]")).toHaveCount(0);

  // Entered through a link to another page: no opening later on.
  const direct = await context.newPage();
  await direct.goto("/leads");
  await direct
    .getByRole("navigation", { name: "Hauptmenü" })
    .getByRole("link", { name: "Dashboard" })
    .click();
  await expect(direct.getByRole("heading", { name: "Handlungsbedarf" })).toBeVisible();
  await expect(direct.locator("[data-opening-cover]")).toHaveCount(0);
});

test("starts with the tour right away for visitors who want less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/demo");
  await expect(page.getByRole("dialog")).toContainText("Willkommen bei LeadWon");
  await expect(page.locator("[data-opening-cover]")).toHaveCount(0);
});

/** Skips the tour and confirms the message that opens after it. */
async function lookAround(page: Page) {
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Überspringen" }).click();
  await dialog.getByRole("button", { name: "Verstanden" }).click();
  await expect(dialog).toHaveCount(0);
}

/** The page behind a dialog stays still, but is never locked itself: a lock could be left behind. */
async function expectPageHeld(page: Page) {
  // While a dialog still slides in, the browser does not ask it about gestures yet.
  await page
    .getByRole("dialog")
    .evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  // On the dialog, and at the top where a sheet leaves the page visible behind its backdrop.
  for (const y of [200, 40]) {
    await page.mouse.move(200, y);
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(300);
  }
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(
    await page.evaluate(() =>
      [document.documentElement, document.body].map((el) => getComputedStyle(el).overflowY),
    ),
  ).toEqual(["visible", "visible"]);
}

async function expectPageScrolls(page: Page) {
  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
}

test("the page scrolls again after the tour was skipped", async ({ page }) => {
  await openDemo(page);
  await expectPageHeld(page);
  await lookAround(page);
  await expectPageScrolls(page);
});

test("the tour leads through every section and ends with a message", async ({ page }) => {
  test.setTimeout(90_000); // stops at the menu before every new section
  await openDemo(page);
  const tour = page.getByRole("dialog");
  await expect(tour).toContainText("gespeichert wird nichts");

  const total = Number(/von (\d+)/.exec((await tour.textContent()) ?? "")![1]);
  const ways: string[] = [];
  for (let step = 1; step < total; step++) {
    await expect(tour).toContainText(`Schritt ${step} von ${total}`);
    const before = page.url();
    await tour.getByRole("button", { name: "Weiter" }).click();
    await expect(tour).toContainText(`Schritt ${step + 1} von ${total}`);
    // A new page is never just there: first the tour shows where it is opened.
    const way = await tour.getByRole("heading", { name: /^Weiter zu|^Einen Lead öffnen/ }).allTextContents();
    await expect(tour.getByRole("button", { name: /Weiter|Fertig/ })).toBeVisible({ timeout: 10_000 });
    expect(way.length, `way to step ${step + 1}`).toBe(page.url() === before ? 0 : 1);
    ways.push(...way);
  }
  expect(ways).toContain("Weiter zu „Leads“");
  expect(ways).toContain("Einen Lead öffnen");
  await expect(tour).toContainText("Jetzt sind Sie dran");
  await tour.getByRole("button", { name: "Fertig" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(tour).toContainText("So erreichen wir Sie im Portal");
  await expectPageHeld(page);
  await tour.getByRole("button", { name: "Verstanden" }).click();
  await expect(tour).toHaveCount(0);
  await expectPageScrolls(page);

  // Seen is seen, until the link is opened again.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Handlungsbedarf" })).toBeVisible();
  await expect(tour).toHaveCount(0);
  await openDemo(page);
});

test("the tour comes to rest where the scroll position is reported late, as on iPhones", async ({ page }) => {
  await page.addInitScript(() => {
    const read = Object.getOwnPropertyDescriptor(window, "scrollY")!.get!;
    const past: number[] = [];
    (function note() {
      past.push(Math.floor(read.call(window) as number));
      if (past.length > 4) past.shift();
      requestAnimationFrame(note);
    })();
    Object.defineProperty(window, "scrollY", { get: () => past[0] ?? 0 });
  });
  await openDemo(page);
  const tour = page.getByRole("dialog");
  for (const title of ["Ihr Menü", "Wer wartet auf Sie?", "Ihre Zahlen"]) {
    await tour.getByRole("button", { name: "Weiter" }).click();
    await expect(tour.getByRole("heading", { name: title })).toBeVisible();
  }
  await page.waitForTimeout(1500);
  const top = () => page.evaluate(() => document.documentElement.getBoundingClientRect().top);
  const rest = await top();
  expect(rest).toBeLessThan(0); // it did scroll
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(50);
    expect(await top()).toBe(rest);
  }
});

test("the tour also leads back, and shows the way without motion", async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/demo");
  const tour = page.getByRole("dialog");
  const next = tour.getByRole("button", { name: "Weiter" });
  for (const title of ["Ihr Menü", "Wer wartet auf Sie?", "Ihre Zahlen", "Alles schnell finden"]) {
    await next.click();
    await expect(tour.getByRole("heading", { name: title })).toBeVisible();
  }
  await next.click();
  await expect(tour.getByRole("heading", { name: "Weiter zu „Heute zu tun“" })).toBeVisible();
  // Tapping the menu entry oneself is quicker than waiting for it.
  await tour.locator("[data-tour-spotlight]").click();
  await expect(tour.getByRole("heading", { name: "Heute zu tun", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/heute$/);

  await tour.getByRole("button", { name: "Zurück" }).click();
  await expect(tour.getByRole("heading", { name: "Alles schnell finden" })).toBeVisible();
  await tour.getByRole("button", { name: "Zurück" }).click();
  await expect(tour.getByRole("heading", { name: "Zurück zu „Dashboard“" })).toBeVisible();
  await expect(tour.getByRole("heading", { name: "Ihre Zahlen" })).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("on phones the tour also shows the tap inside the Mehr menu", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 664 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/demo");
  const tour = page.getByRole("dialog");
  const next = tour.getByRole("button", { name: "Weiter" });
  for (const title of ["Ihr Menü", "Wer wartet auf Sie?", "Ihre Zahlen", "Alles schnell finden"]) {
    await next.click();
    await expect(tour.getByRole("heading", { name: title })).toBeVisible();
  }
  await next.click();
  await expect(tour.getByRole("heading", { name: "Weiter zu „Heute zu tun“" })).toBeVisible();

  // First "Mehr", then the entry in the open menu, both before the page changes.
  const spotlight = tour.locator("[data-tour-spotlight]");
  const lit = (selector: string) =>
    page.evaluate((selector) => {
      const hole = document.querySelector("[data-tour-spotlight]")!.getBoundingClientRect();
      const x = hole.left + hole.width / 2;
      const y = hole.top + hole.height / 2;
      return [...document.querySelectorAll(selector)].some((element) => {
        const box = element.getBoundingClientRect();
        return box.left < x && x < box.right && box.top < y && y < box.bottom;
      });
    }, selector);
  await expect(spotlight).toBeInViewport();
  await expect.poll(() => lit('[data-tour="account"]'), { intervals: [50] }).toBe(true);
  await expect.poll(() => lit('[data-tour="more-menu"] a[href="/heute"]'), { intervals: [50] }).toBe(true);
  await expect(page).toHaveURL(/\/dashboard$/);

  await expect(tour.getByRole("heading", { name: "Heute zu tun", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/heute$/);
});

test("shows filled pages everywhere, but saves nothing", async ({ page }) => {
  await openDemo(page);
  await lookAround(page);

  for (const [path, text] of [
    ["/heute", "Rückruf ab 17 Uhr"],
    ["/campaigns", "Kellerabdichtung Rhein-Main"],
    ["/website", "Beliebte Seiten"],
    ["/reports", "Auftragswert aus"],
    ["/messages", "Neu: Leads als Board"],
    ["/leads/board", "Nichts geworden:"],
    ["/handy", "In der Demo geht das nicht."],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("main").getByText(text).first()).toBeVisible();
  }

  await page.goto("/chat");
  await page
    .getByRole("main")
    .getByRole("link", { name: /Allgemein/ })
    .first()
    .click();
  await expect(page.getByText("Aufträge im Raum Darmstadt").first()).toBeVisible();
  await page.getByRole("main").getByRole("textbox").fill("Nur ein Versuch");
  await page.getByRole("button", { name: "Senden" }).click();
  await expect(page.getByText("hier wird nichts gespeichert").first()).toBeVisible();

  await page.goto("/heute");
  await page.getByRole("button", { name: "Morgen wieder" }).first().click();
  await expect(page.getByRole("status")).toContainText("hier wird nichts gespeichert");

  await page.goto("/leads?status=new");
  await page.getByRole("main").locator('a[href^="/leads/de300000"]').first().click();
  await expect(page.getByRole("heading", { name: "Wie ist der Stand?" })).toBeVisible();
  await page.getByRole("button", { name: "Kontaktiert" }).click();
  await expect(page.getByRole("status")).toContainText("hier wird nichts gespeichert");
  await page.getByLabel("Neue Notiz").fill("Darf nicht gespeichert werden");
  await page.getByRole("button", { name: "Notiz speichern" }).click();
  await expect(page.getByRole("status")).toContainText("hier wird nichts gespeichert");
  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: "Neu" }).first()).toHaveAttribute(
    "aria-current",
    "step",
  );
  await expect(page.getByText("Darf nicht gespeichert werden")).toHaveCount(0);
});

test("the dashboard starts calm and keeps everything one tap away", async ({ page }) => {
  await openDemo(page);
  await lookAround(page);
  const main = page.getByRole("main");
  await expect(main.getByText("Erste Reaktion")).toBeHidden();
  await main.getByText("Alle Zahlen und Verlauf").click();
  await expect(main.getByText("Erste Reaktion")).toBeVisible();
  await expect(main.getByRole("region", { name: "Verlauf" })).toBeVisible();
  await expect(main.getByRole("link", { name: "Leads als CSV" })).toBeVisible();

  await main.getByRole("button", { name: "Letzte Aktivität" }).click();
  await expect(main.getByText("ist als neuer Lead eingegangen").first()).toBeVisible();

  // Another period keeps the figures open.
  await main.getByRole("button", { name: /^Zeitraum:/ }).click();
  await page.getByRole("button", { name: "Letzte 7 Tage" }).click();
  await expect(main.getByText(/in den 7 Tagen davor/).first()).toBeVisible();
  await expect(main.getByText("Erste Reaktion")).toBeVisible();
});

test("leads neither to the administration nor to real data", async ({ page }) => {
  await openDemo(page);
  await lookAround(page);

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/dashboard$/);
  const csv = await (await page.request.get("/leads/export?status=all")).text();
  expect(csv).toContain("@example.com");
  expect(csv).not.toContain("Max Muster");

  // A link to a real lead asks for the login instead of showing the demo.
  await page.goto(`/leads/${SEED.leadOfB}`);
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("can be left", async ({ page }) => {
  await openDemo(page);
  await lookAround(page);
  await openAccountMenu(page);
  await page.getByRole("button", { name: "Demo beenden" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/leads");
  await expect(page).toHaveURL(/\/login/);
});
