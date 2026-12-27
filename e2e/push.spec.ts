import { expect, test } from "@playwright/test";
import { login, openAccountMenu, SEED } from "./helpers";

test("the portal can be installed as an app without being logged in", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  expect(await manifest.json()).toMatchObject({ name: "LeadWon", display: "standalone" });

  const worker = await request.get("/sw.js", { maxRedirects: 0 });
  expect(worker.status()).toBe(200);
  expect(worker.headers()["content-type"]).toContain("javascript");
});

test("iPhones get the steps for the home screen first", async ({ page }) => {
  // The tests run with an iPhone user agent in a normal browser tab.
  await login(page, SEED.clientA2);
  // Not on the dashboard, where an unread message of another test may lie over the menu.
  await page.goto("/leads");
  await openAccountMenu(page);
  await page.getByRole("link", { name: "Push aufs Handy" }).click();
  await expect(page.getByRole("heading", { name: "Push aufs Handy" })).toBeVisible();
  await expect(page.getByText(/Zum Home-Bildschirm/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Push einschalten" })).toHaveCount(0);

  // The hint in the lead list stays away once it is closed.
  await page.goto("/leads");
  await page.getByRole("button", { name: "Hinweis schließen" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Leads" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Neue Leads aufs Handy bekommen" })).toHaveCount(0);
});
