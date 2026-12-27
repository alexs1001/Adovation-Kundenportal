import { expect, test } from "@playwright/test";
import { loginWithLink, openAccountMenu, SEED, skipTour } from "./helpers";

const PASSWORD = "Keller blau Sonne 7";

test("first link login offers a password, which then works for the next login", async ({ page }) => {
  test.setTimeout(120_000); // walks through every step of the guided tour
  await loginWithLink(page, SEED.clientA2);

  // First login by link: the portal asks for a password.
  await expect(page).toHaveURL(/\/konto\?willkommen=1/);
  await expect(page.getByRole("heading", { name: "Willkommen" })).toBeVisible();

  // Rules are checked before anything is saved.
  await page.getByLabel("Passwort", { exact: true }).fill("kurz");
  await page.getByLabel("Passwort wiederholen").fill("kurz");
  await page.getByRole("button", { name: "Passwort speichern" }).click();
  await expect(page.getByText(/mindestens 10 Zeichen/)).toBeVisible();

  await page.getByLabel("Passwort", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Passwort wiederholen").fill(PASSWORD);
  await page.getByRole("button", { name: "Passwort speichern" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // A new account is shown around once, across pages, and can repeat the tour later.
  const tour = page.getByRole("dialog");
  await expect(tour.getByRole("heading", { name: "Willkommen bei LeadWon" })).toBeVisible();
  const count = Number(/von (\d+)/.exec((await tour.getByText(/^Schritt 1 von/).textContent())!)![1]);
  for (let step = 2; step <= count; step++) {
    await tour.getByRole("button", { name: "Weiter" }).click();
    await expect(tour.getByText(`Schritt ${step} von ${count}`)).toBeVisible();
    // On the way to another section the buttons are gone until its page is there.
    await expect(tour.getByRole("button", { name: /Weiter|Fertig/ })).toBeVisible({ timeout: 10_000 });
    // Every step points at something; it would be missing if a page lost its marker.
    await expect(tour.locator("[data-tour-spotlight]")).toBeInViewport();
  }
  await tour.getByRole("button", { name: "Fertig" }).click();
  await expect(tour).toHaveCount(0);
  await expect(page).toHaveURL(/\/dashboard$/);

  await openAccountMenu(page);
  await page.getByRole("button", { name: "Rundgang starten" }).click();
  await skipTour(page);

  await openAccountMenu(page);
  await expect(page.getByRole("link", { name: "Mein Zugang" })).toBeVisible();

  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(page).toHaveURL(/\/login/);

  // A direct link survives the login.
  await page.goto("/reports?period=all");
  await expect(page).toHaveURL(/\/login\?next=/);

  // Link login is the default; returning users switch to the password form.
  await expect(page.getByRole("button", { name: "Anmeldelink senden" })).toBeVisible();
  await page.getByRole("button", { name: "Mit Passwort anmelden" }).click();

  // Wrong password: generic message, no hint whether the address exists.
  await page.getByLabel("E-Mail-Adresse").fill(SEED.clientA2);
  await page.getByLabel("Passwort", { exact: true }).fill("falsches Passwort 1");
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(page.getByText(/E-Mail-Adresse oder Passwort stimmen nicht/)).toBeVisible();

  await page.getByLabel("Passwort", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Anmelden", exact: true }).click();
  await expect(page).toHaveURL(/\/reports\?period=all$/);

  // The tour does not start by itself again.
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Later changes happen under "Mein Zugang".
  await openAccountMenu(page);
  await page.getByRole("link", { name: "Mein Zugang" }).click();
  await expect(page.getByRole("heading", { name: "Mein Zugang" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Passwort ändern" })).toBeVisible();

  // The menu closes after navigating; the chosen theme survives a reload.
  await expect(page.getByRole("button", { name: "Abmelden" })).toBeHidden();
  await openAccountMenu(page);
  await page.getByRole("dialog").getByRole("switch", { name: "Dunkle Ansicht" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
