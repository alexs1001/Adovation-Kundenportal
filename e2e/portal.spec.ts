import { expect, test, type BrowserContext } from "@playwright/test";
import { login, openAccountMenu, postLead, SEED, skipTour } from "./helpers";

const unique = Date.now().toString(36);
const leadName = `E2E Kunde ${unique}`;
const messageTitle = `Betriebsferien ${unique}`;
const chatText = `Hallo aus dem Test ${unique}`;

/** Session of client A, reused later: Supabase limits how often one address gets a login mail. */
let clientSession: Awaited<ReturnType<BrowserContext["storageState"]>>;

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
    "/dashboard",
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
  // The dashboard is the start page and only knows own leads.
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Thomas");
  const attention = page.locator("section", { has: page.getByRole("heading", { name: "Handlungsbedarf" }) });
  await expect(attention.getByRole("link", { name: leadName, exact: true })).toBeVisible();
  await expect(page.getByText("Sabine Dach")).toHaveCount(0);

  // Changing the period keeps the page and updates the address.
  await page.getByRole("button", { name: /^Zeitraum:/ }).click();
  await page.getByRole("button", { name: "Letzte 7 Tage" }).click();
  await expect(page).toHaveURL(/\/dashboard\?.*7/);

  // Global search finds own leads only.
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: /Leads, Seiten und Aktionen/ });
  await search.fill("Sabine");
  await expect(page.getByText(/Nichts gefunden/)).toBeVisible();
  await search.fill(leadName);
  await expect(page.getByRole("option", { name: new RegExp(leadName) })).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/\/leads\/[0-9a-f-]{36}$/);

  // "Heute zu tun": the new lead waits for a call, others' leads do not show up.
  await page.goto("/dashboard");
  await attention.getByRole("link", { name: "Heute zu tun" }).click();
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

  // The dashboard names it too.
  await page.goto("/dashboard");
  await expect(attention.getByRole("listitem").filter({ hasText: leadName })).toContainText(
    "Wiedervorlage heute",
  );

  await page.goto("/leads");
  await expect(page.getByRole("heading", { name: "Leads", exact: true })).toBeVisible();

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
  await card("Max Muster").hover(); // waits until the wide layout has settled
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
    await expect(page).toHaveURL(/\/dashboard$/);
  }

  // Campaigns and website are separate, each with its own figures.
  await page.goto("/campaigns");
  await page.getByRole("link", { name: "Keller abdichten", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Keller abdichten" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Vom Besuch zur Anfrage" })).toBeVisible();
  await page.goto("/website");
  await expect(page.getByRole("heading", { name: "Beliebte Seiten" })).toBeVisible();
  await page.goto("/performance");
  await expect(page).toHaveURL(/\/campaigns$/);

  clientSession = await page.context().storageState();
});

test("admin connects a landing page, receives its leads, sends a message and deletes a client", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  await login(page, SEED.admin);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("link", { name: "Abdichtung Muster GmbH", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Dachbau Beispiel KG", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Dachbau Beispiel KG", exact: true }).click();
  await page.getByRole("navigation", { name: "Bereiche des Kunden" }).getByText("Kampagnen").click();
  await page.getByLabel("Name der Kampagne").fill(`Kampagne ${unique}`);
  await page.getByRole("button", { name: "Kampagne anlegen" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Kampagne ${unique}` })).toBeVisible();

  // Without an address there is nothing to connect.
  await page.getByLabel("Name der Landingpage").fill(`E2E ${unique}`);
  await page.getByLabel("Webadresse").fill("keine Adresse");
  await page.getByRole("button", { name: "Landingpage anbinden" }).click();
  await expect(page.getByText(/Bitte die Adresse der Seite eintragen/)).toBeVisible();
  await page.getByLabel("Name der Landingpage").fill(`E2E ${unique}`);
  await page.getByLabel("Webadresse").fill("https://www.dachbau-beispiel.example/dach/?gclid=1");
  await page.getByRole("button", { name: "Landingpage anbinden" }).click();
  await expect(page).toHaveURL(/\/sites\/[0-9a-f-]{36}$/);
  const sitePage = page.url();

  // The instruction names the page and its fields, the key is only shown once and separately.
  await page.getByText("Anleitung ansehen").click();
  const instructions = page.locator("pre", { hasText: "Binde diese Landingpage" });
  await expect(instructions).toContainText("dachbau-beispiel.example/dach");
  await expect(instructions).toContainText("dachart");
  await expect(instructions).not.toContainText("adv_live_");
  await page.getByRole("button", { name: "Schlüssel erzeugen" }).click();
  const notice = page.getByRole("status").filter({ hasText: "nur dieses eine Mal" });
  await expect(notice).toBeVisible();
  const key = (await notice
    .locator("code", { hasText: /^adv_live_/ })
    .first()
    .textContent())!.trim();
  expect(key).toMatch(/^adv_live_[A-Za-z0-9_-]{43}$/);

  // The live check ticks off the test lead without a reload.
  const check = page.getByRole("listitem").filter({ hasText: "Test-Lead angekommen" });
  await expect(check).toContainText("offen");
  expect((await postLead(request, key, { name: "Test", phone: "089 5550009" })).status()).toBe(201);
  await expect(check).toContainText("erledigt", { timeout: 20_000 });

  const res = await postLead(request, key, {
    name: `Dach ${unique}`,
    phone: "089 5550000",
    fields: { dachart: "Flachdach" },
  });
  expect(res.status()).toBe(201);

  await page.goto("/leads?status=all");
  await expect(page.getByText(`Dach ${unique}`)).toBeVisible();
  await expect(page.getByText(leadName)).toBeVisible();
  // The lead names its campaign.
  await expect(page.getByText(`Ohne PLZ · Kampagne ${unique}`)).toBeVisible();

  // Instant filters: ticking "Test-Leads zeigen" applies without a submit button.
  await page.getByLabel("Test-Leads zeigen").check();
  await expect(page).toHaveURL(/tests=1/);

  // Revoke the key; it must stop working.
  await page.goto(sitePage);
  await page.getByRole("button", { name: "Sperren" }).click();
  await page.getByText(/Gesperrte Schlüssel/).click();
  await expect(page.getByRole("listitem").filter({ hasText: "gesperrt am" })).toBeVisible();
  expect((await postLead(request, key, { phone: "089 5550001" })).status()).toBe(401);

  // A message to one client, seen as preview first.
  await page.goto("/admin/messages");
  await page.getByRole("link", { name: "Neue Ankündigung" }).click();
  await page.getByLabel("Titel").fill(messageTitle);
  await page.getByLabel("Text", { exact: true }).fill("Wir sind ab dem 7. Januar wieder da.");
  await page.getByLabel("Nur bestimmte Kunden").check();
  await page.getByRole("button", { name: "Vorschau ansehen" }).click();
  await expect(page.getByText("Bitte mindestens einen Kunden auswählen")).toBeVisible();
  await page.getByLabel("Abdichtung Muster GmbH").check();
  await page.getByRole("button", { name: "Vorschau ansehen" }).click();
  const preview = page.getByRole("dialog", { name: messageTitle });
  await expect(preview.getByText("Ankündigung vom Adovation-Team")).toBeVisible();
  await preview.getByRole("button", { name: "Jetzt verschicken" }).click();
  await expect(page).toHaveURL(/\/admin\/messages\?gesendet=1$/);
  await expect(page.getByRole("article", { name: messageTitle })).toContainText("Gelesen von 0 von 1");

  // The chat with the same client, with a picture.
  await page.goto("/chat");
  await page.getByRole("link", { name: /Abdichtung Muster GmbH/ }).click();
  await page.getByRole("link", { name: "Allgemein" }).click();
  await page.getByRole("textbox", { name: "Nachricht" }).fill(chatText);
  await page.getByLabel("Datei auswählen").setInputFiles("public/adovation-logo.png");
  await page.getByRole("button", { name: "Senden" }).click();
  await expect(page.getByRole("img", { name: "adovation-logo.png" })).toBeVisible();
  await expect(page.getByText("wird gesendet")).toHaveCount(0);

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

  // Into the demo and back, without a new login.
  await openAccountMenu(page);
  await page.getByRole("link", { name: "Demo öffnen" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await skipTour(page, "Verstanden");
  await openAccountMenu(page);
  await expect(page.getByRole("link", { name: "Demo öffnen" })).toHaveCount(0);
  await page.getByRole("button", { name: "Demo beenden" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("link", { name: "Abdichtung Muster GmbH", exact: true })).toBeVisible();
});

test("a message opens big on the client's dashboard until it is confirmed", async ({ browser }) => {
  const context = await browser.newContext({ storageState: clientSession });
  const page = await context.newPage();
  await page.goto("/dashboard");
  const dialog = page.getByRole("dialog", { name: messageTitle });

  // A new tab starts with the opening; the message waits for its end.
  const skip = page.getByRole("button", { name: "Animation überspringen" });
  await expect(skip).toBeVisible();
  await expect(dialog).toBeHidden();
  await skip.click();
  await expect(dialog.getByText("Wir sind ab dem 7. Januar wieder da.")).toBeVisible();

  // Closing it without confirming only hides it for now.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.reload();
  await dialog.getByRole("button", { name: "Verstanden" }).click();
  await expect(dialog).toBeHidden();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Handlungsbedarf" })).toBeVisible();
  await expect(dialog).toHaveCount(0);

  // It can be read again later.
  await page.goto("/messages");
  await expect(page.getByRole("article", { name: messageTitle })).toBeVisible();

  // The chat shows what the team wrote, and the answer quotes it.
  const chatTab = page.getByRole("navigation", { name: "Hauptmenü" }).getByRole("link", { name: /Chat$/ });
  await expect(chatTab).toContainText("1 neu");
  await chatTab.click();
  const fromTeam = page.getByRole("listitem").filter({ hasText: chatText });
  await expect(fromTeam).toContainText("Adovation");
  const picture = fromTeam.getByRole("img");
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(100);
  await fromTeam.getByRole("button", { name: "Antworten und mehr" }).click();
  await page.getByRole("button", { name: "Antworten", exact: true }).click();
  await page.getByRole("textbox", { name: "Nachricht" }).fill("Danke, passt!");
  await page.getByRole("button", { name: "Senden" }).click();
  const answer = page.getByRole("listitem").filter({ hasText: "Danke, passt!" });
  await expect(answer).toContainText(`Admin Lokal ${chatText}`);
  await expect(page.getByText("Wird gesendet")).toHaveCount(0);

  // Other websites cannot write in the name of a logged-in user.
  const foreign = await page.request.post("/chat/send", {
    headers: { origin: "https://evil.example" },
    multipart: { id: "x" },
  });
  expect(foreign.status()).toBe(403);
  await context.close();
});
