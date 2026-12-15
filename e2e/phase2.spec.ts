import { expect, test } from "@playwright/test";
import { createActionToken } from "../src/lib/mail/action-links";
import { login, SEED } from "./helpers";

test.describe.configure({ mode: "serial" });

const linkSecret = process.env.MAIL_LINK_SECRET ?? "";
const expires = () => Math.floor(Date.now() / 1000) + 3600;

test("status link from the e-mail needs a tap and works once", async ({ page }) => {
  test.skip(linkSecret.length < 32, "MAIL_LINK_SECRET not set");
  const token = createActionToken(
    { leadId: SEED.leadOfB, status: "contacted", fromStatus: "new", expires: expires() },
    linkSecret,
  );

  // Opening the link alone changes nothing (mail scanners open links too).
  await page.goto(`/l/${token}`);
  await expect(page.getByRole("heading", { name: "Sabine Dach" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Ja, „Kontaktiert“" })).toBeVisible();

  await page.getByRole("button", { name: "Ja, „Kontaktiert“" }).click();
  await expect(page.getByRole("heading", { name: "Gespeichert" })).toBeVisible();

  // A second link issued for the old status no longer applies.
  const stale = createActionToken(
    { leadId: SEED.leadOfB, status: "lost", fromStatus: "new", expires: expires() },
    linkSecret,
  );
  await page.goto(`/l/${stale}`);
  await expect(page.getByRole("heading", { name: "Schon bearbeitet" })).toBeVisible();

  await page.goto(`/l/${token.slice(0, -2)}xx`);
  await expect(page.getByRole("heading", { name: "Link nicht mehr gültig" })).toBeVisible();
});

test("a client sees the report and downloads own leads as CSV", async ({ page }) => {
  // Client B: portal.spec.ts logs in as client A and admin, and Supabase limits
  // how often one address can request a login mail.
  await login(page, SEED.clientB);
  await page.goto("/reports?period=all");
  await expect(page.getByRole("heading", { name: "Auswertung" })).toBeVisible();
  await expect(page.getByText("Leads pro Monat")).toBeVisible();
  await expect(page.getByText("Nach Kunde")).toHaveCount(0);

  await page.goto("/leads?status=all");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Als CSV herunterladen" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^leads-dachbau-beispiel-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = (await (await download.createReadStream()).toArray()).join("");
  expect(csv.startsWith("﻿Eingang;Name;Telefon")).toBe(true);
  expect(csv).toContain("Sabine Dach");
  expect(csv).toContain("Jürgen Ziegel");
  expect(csv).not.toContain("Max Muster");
});

test("cron route rejects calls without the secret", async ({ request }) => {
  expect((await request.get("/api/cron/reminders")).status()).toBe(401);
  const ok = await request.get("/api/cron/reminders", {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
  });
  expect(ok.status()).toBe(200);
});
