import { describe, expect, it } from "vitest";
import { checkItems, isConnected } from "./check-view";
import { connectInstructions } from "./connect";

const base = {
  appUrl: "https://portal.adovation.de/",
  site: {
    site_id: "muster-0123456789",
    label: "Landingpage Keller",
    domains: ["www.muster.de"],
    path: "/keller",
    kind: "landing_page" as const,
  },
  campaign: "Keller abdichten",
  fields: [
    { key: "problem", label: "Problem", type: "text" as const, required: true },
    {
      key: "gebaeudetyp",
      label: "Gebäudetyp",
      type: "select" as const,
      required: false,
      options: ["Haus", "Halle"],
    },
  ],
};

describe("connectInstructions", () => {
  it("contains everything the page needs, but never a key", () => {
    const text = connectInstructions(base);
    expect(text).toContain(
      '<script defer src="https://portal.adovation.de/t.js" data-site="muster-0123456789">',
    );
    expect(text).toContain("https://www.muster.de/keller");
    expect(text).toContain('"campaign": "Keller abdichten"');
    expect(text).toContain('"problem": Problem (Text, Pflicht)');
    expect(text).toContain("Auswahl: Haus | Halle");
    expect(text).toContain("page_step_view");
    expect(text).toContain("PORTAL_API_KEY");
    expect(text).not.toContain("adv_live_");
  });

  it("leaves campaign and quiz steps out for a website", () => {
    const text = connectInstructions({
      ...base,
      site: { ...base.site, kind: "website", path: "/" },
      campaign: null,
      fields: [],
    });
    expect(text).not.toContain("Kampagne");
    expect(text).not.toContain("page_step_view");
    expect(text).toContain("lass fields leer");
  });
});

describe("checkItems", () => {
  const site = { kind: "landing_page" as const, hasKey: true };
  const date = (iso: string) => iso;
  const done = (items: ReturnType<typeof checkItems>) => items.map((i) => i.done);

  it("takes a counted visit as proof that the code is there", () => {
    const items = checkItems({ code: null, firstVisitAt: "heute", lastLeadAt: null }, site, date);
    expect(done(items)).toEqual([true, true, false]);
    expect(isConnected(items, "landing_page")).toBe(false);
    expect(isConnected(items, "website")).toBe(true);
  });

  it("says what is missing", () => {
    const text = (state: Parameters<typeof checkItems>[0], s = site) =>
      checkItems(state, s, date)
        .map((i) => i.text)
        .join("\n");
    const none = { firstVisitAt: null, lastLeadAt: null };
    expect(text({ code: { state: "missing" }, ...none })).toContain("noch nicht auf der Seite");
    expect(text({ code: { state: "moved", host: "neu.de" }, ...none })).toContain("neu.de");
    expect(text({ code: { state: "unreachable", status: 404 }, ...none })).toContain("404");
    expect(text({ code: { state: "found" }, ...none })).toContain("ohne Werbeblocker");
    expect(text({ code: null, ...none }, { ...site, hasKey: false })).toContain(
      "fehlt noch der geheime Schlüssel",
    );
  });
});
