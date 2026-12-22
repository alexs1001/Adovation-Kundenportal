import { expect, test } from "@playwright/test";
import { loginWithLink, openAccountMenu, SEED } from "./helpers";

const PASSWORD = "Keller blau Sonne 7";

test("first link login offers a password, which then works for the next login", async ({ page }) => {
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
  await expect(page).toHaveURL(/\/leads$/);
  await openAccountMenu(page);
  await expect(page.getByRole("link", { name: "Passwort ändern" })).toBeVisible();

  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(page).toHaveURL(/\/login/);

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
  await expect(page).toHaveURL(/\/leads$/);

  // Later changes happen under "Mein Zugang".
  await openAccountMenu(page);
  await page.getByRole("link", { name: "Passwort ändern" }).click();
  await expect(page.getByRole("heading", { name: "Mein Zugang" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Passwort ändern" })).toBeVisible();

  // The menu closes after navigating; the chosen theme survives a reload.
  await expect(page.getByRole("button", { name: "Abmelden" })).toBeHidden();
  await openAccountMenu(page);
  await page.getByRole("button", { name: "Dunkle Ansicht" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
