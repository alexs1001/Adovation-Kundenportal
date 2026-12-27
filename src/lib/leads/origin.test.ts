import { describe, expect, it } from "vitest";
import { leadOrigin } from "./origin";

describe("leadOrigin", () => {
  it("prefers the campaign name of the portal over what the page sent", () => {
    const site = { label: "LP Keller", kind: "landing_page" as const, campaigns: { name: "Keller 2027" } };
    expect(leadOrigin({ campaign: "kw-keller", tracking_sites: site })).toEqual({
      kind: "campaign",
      name: "Keller 2027",
    });
    expect(leadOrigin({ campaign: "kw-keller", tracking_sites: null })).toEqual({
      kind: "campaign",
      name: "kw-keller",
    });
  });

  it("names the website for its contact requests and nothing if unknown", () => {
    const site = { label: "Hauptseite", kind: "website" as const, campaigns: null };
    expect(leadOrigin({ campaign: "x", tracking_sites: site })).toEqual({
      kind: "website",
      name: "Hauptseite",
    });
    expect(leadOrigin({ campaign: null, tracking_sites: null })).toBeNull();
  });
});
