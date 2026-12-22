import { expect, test } from "@playwright/test";
import { login, postLead, SEED } from "./helpers";

const unique = Date.now().toString(36);
const leadName = `E2E Kunde ${unique}`;

test.describe.configure({ mode: "serial" });

test("lead API: rejects bad keys, validates, accepts and deduplicates", async ({ request }) => {
  const body = {
    name: leadName,
    phone: "0170 5550000",
    email: `e2e-${unique}@example.de`,
    postal_code: "63128",
    fields: {
      gebaeudetyp: "Einfamilienhaus",
      eigentum: "Eigentümer",
      problem: "Feuchter Keller",
      unbekannt: "x",
    },
    meta: {
      landing_page: "https://lp.example/keller",
      campaign: "e2e",
      gclid: `gclid-${unique}`,
      external_id: unique,
    },
    website: "",
  };

  expect((await postLead(request, null, body)).status()).toBe(401);
  expect((await postLead(request, "adv_live_" + "x".repeat(43), body)).status()).toBe(401);

  const invalid = await postLead(request, SEED.keyA, { name: "Ohne Kontakt" });
  expect(invalid.status()).toBe(422);

  const created = await postLead(request, SEED.keyA, body);
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  expect(id).toMatch(/^[0-9a-f-]{36}$/);

  const again = await postLead(request, SEED.keyA, body);
  expect(again.status()).toBe(200);
  expect(await again.json()).toEqual({ id, duplicate: true });
});

test("redirects logged-out visitors to the login page", async ({ page }) => {
  for (const path of [
    "/leads",
    "/admin",
    "/admin/clients/new",
    `/admin/clients/${SEED.clientBId}`,
    "/reports",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: "Anmelden" })).toBeVisible();
  }
});

test("logged-out requests get no data from export or cron", async ({ request }) => {
  const exported = await request.get("/leads/export?status=all", { maxRedirects: 0 });
  expect([302, 303, 307]).toContain(exported.status());
  expect(exported.headers()["location"]).toContain("/login");
  expect((await request.get("/api/cron/reminders")).status()).toBe(401);
  expect(
    (await request.get("/api/cron/reminders", { headers: { authorization: "Bearer falsch" } })).status(),
  ).toBe(401);
});

test("pages send security headers", async ({ request }) => {
  const res = await request.get("/login");
  const headers = res.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("client A sees and works on own leads only", async ({ page }) => {
  await login(page, SEED.clientA);

  // Clients start on "Heute zu tun": the new lead waits for a call, others' leads do not show up.
  await expect(page).toHaveURL(/\/heute$/);
  const fresh = page.getByRole("region", { name: "Neue Leads" });
  const row = fresh.getByRole("listitem").filter({ hasText: leadName });
  await expect(row).toBeVisible();
  await expect(page.getByText("Sabine Dach")).toHaveCount(0);

  // Not reached: put it off until tomorrow, it moves to the later follow-ups.
  await row.getByRole("button", { name: "Morgen wieder" }).click();
  await expect(row).toHaveCount(0);
  await page.getByText(/^Später dran/).click();
  await page.getByRole("link", { name: leadName, exact: true }).click();
  await expect(page.getByText(/^Wiedervorlage am \d{2}\.\d{2}\.\d{4}$/)).toBeVisible();

  // Change it to today with a note, then it is due.
  await page.getByRole("button", { name: "Ändern" }).click();
  await page.getByRole("button", { name: /^Heute/ }).click();
  await page.getByLabel("Was ist zu tun?").fill("Angebot nachfassen");
  await page.getByRole("button", { name: "Wiedervorlage speichern" }).click();
  await expect(page.getByText(/^Wiedervorlage am .*: Angebot nachfassen$/)).toBeVisible();
  await page.goto("/heute");
  const due = page
    .getByRole("region", { name: "Heute dran" })
    .getByRole("listitem")
    .filter({ hasText: leadName });
  await expect(due).toContainText("Angebot nachfassen");

  await page.goto("/leads");
  await expect(page.getByRole("heading", { name: "Leads" })).toBeVisible();

  // Own new lead is listed, client B's lead and test leads are not.
  await expect(page.getByText(leadName)).toBeVisible();
  await expect(page.getByText("Sabine Dach")).toHaveCount(0);
  await expect(page.getByText("(Test)")).toHaveCount(0);

  await page.getByText(leadName).click();
  await expect(page.getByRole("heading", { name: leadName })).toBeVisible();
  await expect(page.getByRole("link", { name: /Anrufen: 0170 5550000/ })).toHaveAttribute(
    "href",
    "tel:01705550000",
  );
  // Next keeps the previous list mounted but hidden, so look at the lead's own details.
  await expect(page.getByRole("definition").filter({ hasText: /^Feuchter Keller$/ })).toBeVisible();

  await page.getByRole("button", { name: "Kontaktiert", exact: true }).click();
  await expect(page.getByText("Status: Neu → Kontaktiert")).toBeVisible();
  // The status change settles the follow-up that was due today.
  await expect(page.getByRole("button", { name: "Wiedervorlage speichern" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ändern" })).toHaveCount(0);

  await page.getByPlaceholder(/Notiz hinzufügen/).fill("Rückruf vereinbart");
  await page.getByRole("button", { name: "Notiz speichern" }).click();
  await expect(page.getByText("Rückruf vereinbart")).toBeVisible();

  await page.getByRole("button", { name: "Auftrag", exact: true }).click();
  await page.getByLabel("Auftragswert (€, netto)").fill("12500");
  await page.getByRole("button", { name: "Als Auftrag speichern" }).click();
  await expect(page.getByText(/Auftragswert: 12\.500,00/)).toBeVisible();

  // Direct access to another client's lead shows "not found" (the HTTP status is
  // 200 because the page shell is streamed before the lookup finishes).
  await page.goto(`/leads/${SEED.leadOfB}`);
  await expect(page.getByRole("heading", { name: "Nicht gefunden" })).toBeVisible();
  await expect(page.getByText("Sabine Dach")).toHaveCount(0);

  // Phone search ignores spaces in the stored number ("0170 1234567").
  await page.goto("/leads?q=01701234567&status=all");
  await expect(page.getByText("Max Muster")).toBeVisible();

  // Pipeline board: move with the select, undo, then drag to "Auftrag" with an order value.
  await page.goto("/leads/board");
  const column = (name: string) => page.getByRole("region", { name, exact: true });
  const card = (name: string) => page.getByRole("link", { name, exact: true });
  await expect(column("Neu")).toBeVisible();
  await expect(card("Sabine Dach")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Max Muster verschieben" }).selectOption("contacted");
  await expect(page.getByText("Max Muster: Kontaktiert")).toBeVisible();
  await expect(column("Kontaktiert").getByRole("link", { name: "Max Muster", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.getByText("Max Muster: Neu")).toBeVisible();

  const phone = page.viewportSize()!;
  await page.setViewportSize({ width: 1440, height: 900 });
  const from = (await card("Max Muster").boundingBox())!;
  const to = (await column("Auftrag").boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 20, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + 200, { steps: 10 });
  await page.mouse.up();
  await page.getByRole("dialog").getByLabel("Auftragswert (€, netto)").fill("7.500");
  await page.getByRole("button", { name: "Als Auftrag speichern" }).click();
  await expect(page.getByText("Max Muster: Auftrag")).toBeVisible();
  await page.reload();
  await expect(column("Auftrag").getByRole("link", { name: "Max Muster", exact: true })).toBeVisible();
  await expect(column("Auftrag").getByText(/7\.500,00/)).toBeVisible();
  await page.setViewportSize(phone);

  // The CSV export only contains own leads, even when asking for client B.
  const csv = await (await page.request.get(`/leads/export?status=all&client=${SEED.clientBId}`)).text();
  expect(csv).toContain(leadName);
  expect(csv).not.toContain("Sabine Dach");

  // Admin pages are not reachable.
  for (const path of ["/admin", "/admin/clients/new", `/admin/clients/${SEED.clientBId}`]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/leads$/);
  }
});

test("admin sees all clients, creates a key, receives a lead with it and deletes a client", async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  await login(page, SEED.admin);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("link", { name: "Abdichtung Muster GmbH", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Dachbau Beispiel KG", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Dachbau Beispiel KG", exact: true }).click();
  await page.getByLabel("Name der Landingpage").fill(`E2E ${unique}`);
  await page.getByRole("button", { name: "Schlüssel erzeugen" }).click();
  const notice = page.getByRole("status").filter({ hasText: "nur dieses eine Mal" });
  await expect(notice).toBeVisible();
  const key = (await notice
    .locator("code", { hasText: /^adv_live_/ })
    .first()
    .textContent())!.trim();
  expect(key).toMatch(/^adv_live_[A-Za-z0-9_-]{43}$/);

  const res = await postLead(request, key, {
    name: `Dach ${unique}`,
    phone: "089 5550000",
    fields: { dachart: "Flachdach" },
  });
  expect(res.status()).toBe(201);

  await page.goto("/leads?status=all");
  await expect(page.getByText(`Dach ${unique}`)).toBeVisible();
  await expect(page.getByText(leadName)).toBeVisible();

  // Instant filters: ticking "Test-Leads zeigen" applies without a submit button.
  await page.getByLabel("Test-Leads zeigen").check();
  await expect(page).toHaveURL(/tests=1/);

  // Revoke the key; it must stop working.
  await page.goto("/admin");
  await page.getByRole("link", { name: "Dachbau Beispiel KG", exact: true }).click();
  await page
    .getByRole("listitem")
    .filter({ hasText: `E2E ${unique}` })
    .getByRole("button", { name: "Sperren" })
    .click();
  await page.getByText(/Gesperrte Schlüssel/).click();
  await expect(page.getByRole("listitem").filter({ hasText: `E2E ${unique}` })).toContainText("gesperrt");
  expect((await postLead(request, key, { phone: "089 5550001" })).status()).toBe(401);

  // Delete a client completely (same session: a second link login would hit the mail rate limit).
  // Bounded action timeouts so a stuck step reports where it stuck instead of the whole test timing out.
  page.setDefaultTimeout(10_000);
  const name = `Loeschtest ${unique}`;
  const slug = `loeschtest-${unique}`;
  await page.goto("/admin/clients/new");
  await page.getByLabel("Firmenname").fill(name);
  await page.getByRole("button", { name: "Kunde anlegen" }).click();
  await expect(page).toHaveURL(/\/admin\/clients\/[0-9a-f-]{36}$/);

  await page.getByText("Kunden löschen …", { exact: true }).click();
  const confirmation = page.getByLabel("Bestätigung Kunden löschen");
  await confirmation.fill("falsch");
  await page.getByRole("button", { name: "Kunden endgültig löschen" }).click();
  await expect(page.getByText("Die Bestätigung stimmt nicht.").last()).toBeVisible();

  await confirmation.fill(slug);
  await page.getByRole("button", { name: "Kunden endgültig löschen" }).click();
  await expect(page).toHaveURL(/\/admin\?kunde=geloescht$/);
  await expect(page.getByRole("status")).toContainText("Der Kunde wurde");
  await expect(page.getByRole("link", { name })).toHaveCount(0);
  // Seed clients are untouched.
  await expect(page.getByRole("link", { name: "Abdichtung Muster GmbH", exact: true })).toBeVisible();
});
