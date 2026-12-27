import { expect, type APIRequestContext, type Page } from "@playwright/test";

const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

export const SEED = {
  admin: "admin@adovation.test",
  clientA: "kunde-a@example.com",
  clientB: "kunde-b@example.com",
  clientA2: "kunde-a2@example.com",
  keyA: "adv_live_seedKeyClientA_localDevelopmentOnly_000000A",
  keyB: "adv_live_seedKeyClientB_localDevelopmentOnly_000000B",
  leadOfB: "20000000-0000-4000-a000-0000000000b1",
  clientBId: "10000000-0000-4000-a000-00000000000b",
};

interface MailpitSummary {
  ID: string;
  To: { Address: string }[];
  Created: string;
}

/** Waits for a new magic-link mail to `email` and returns the link. */
async function magicLinkFor(request: APIRequestContext, email: string, after: number): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await request.get(`${MAILPIT}/api/v1/messages?limit=50`);
    const { messages } = (await res.json()) as { messages: MailpitSummary[] };
    const match = messages.find(
      (m) =>
        m.To.some((t) => t.Address.toLowerCase() === email) && new Date(m.Created).getTime() >= after - 2000,
    );
    if (match) {
      const detail = (await (await request.get(`${MAILPIT}/api/v1/message/${match.ID}`)).json()) as {
        HTML: string;
      };
      const href = /href="([^"]*\/auth\/confirm\?[^"]+)"/.exec(detail.HTML)?.[1];
      if (href) return href.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No magic link mail for ${email}`);
}

/** Logs in by e-mail link and lands on the first portal page. */
export async function loginWithLink(page: Page, email: string) {
  await skipOpening(page);
  const started = Date.now();
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(email);
  await page.getByRole("button", { name: "Anmeldelink senden" }).click();
  await expect(page.getByText("Bitte prüfen Sie Ihr Postfach.")).toBeVisible();
  const link = await magicLinkFor(page.request, email, started);
  // The link points at the configured site URL; follow it on the app under test.
  const url = new URL(link);
  await page.goto(url.pathname + url.search);
}

/** Starts as if this tab had shown the portal before, without the opening animation. */
export async function skipOpening(page: Page) {
  await page.addInitScript(() => sessionStorage.setItem("opened", "1"));
}

/** Closes the guided tour that starts by itself for accounts that have not seen it. */
export async function skipTour(page: Page, thenConfirm?: string) {
  await page.getByRole("dialog").getByRole("button", { name: "Überspringen" }).click();
  // In the demo a message opens right after the tour.
  if (thenConfirm) await page.getByRole("dialog").getByRole("button", { name: thenConfirm }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

/** Logs in by e-mail link and skips what a first login asks for: password and guided tour. */
export async function login(page: Page, email: string) {
  await loginWithLink(page, email);
  if (/\/konto\?willkommen=1/.test(page.url())) {
    await page.getByRole("button", { name: "Später festlegen" }).click();
    await expect(page).not.toHaveURL(/\/konto/);
    await skipTour(page);
  }
}

export async function postLead(request: APIRequestContext, key: string | null, body: unknown, headers = {}) {
  return request.post("/api/leads", {
    headers: {
      ...(key ? { authorization: `Bearer ${key}` } : {}),
      "content-type": "application/json",
      ...headers,
    },
    data: body,
  });
}

/** Opens the sheet behind the last tab on phones (account, theme, tour, sign-out). */
export async function openAccountMenu(page: Page) {
  await page.getByRole("button", { name: "Mehr", exact: true }).click();
}
