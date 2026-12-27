import { describe, expect, it } from "vitest";
import {
  generateSiteId,
  hostAllowed,
  normalizeDomain,
  parseDomainList,
  parsePageAddress,
  SITE_ID_PATTERN,
  siteUrl,
  snippetFor,
} from "./sites";

describe("tracking sites", () => {
  it("generates readable, valid and distinct site ids", () => {
    const a = generateSiteId("elastic-io");
    const b = generateSiteId("elastic-io");
    expect(a).toMatch(/^elastic-io-[0-9a-f]{10}$/);
    expect(a).not.toBe(b);
    expect(SITE_ID_PATTERN.test(generateSiteId("--Äöü weird--"))).toBe(true);
    expect(generateSiteId("")).toMatch(/^site-[0-9a-f]{10}$/);
  });

  it("normalizes what admins type as domain", () => {
    expect(normalizeDomain("https://www.Example.de/pfad?x=1")).toBe("www.example.de");
    expect(normalizeDomain(" landing.beispiel.com ")).toBe("landing.beispiel.com");
    expect(normalizeDomain("elastic-campaign.vercel.app")).toBe("elastic-campaign.vercel.app");
    for (const bad of ["localhost", "127.0.0.1", "nur text", "", "http://"]) {
      expect(normalizeDomain(bad)).toBeNull();
    }
  });

  it("splits a pasted address into domain and path", () => {
    expect(parsePageAddress("https://www.Beispiel.de/keller/?gclid=1#top")).toEqual({
      domain: "www.beispiel.de",
      path: "/keller",
    });
    expect(parsePageAddress(" beispiel.de ")).toEqual({ domain: "beispiel.de", path: "/" });
    expect(parsePageAddress("Keller Landingpage")).toBeNull();
    expect(parsePageAddress("")).toBeNull();
    expect(siteUrl({ domains: ["beispiel.de"], path: "/keller" })).toBe("https://beispiel.de/keller");
    expect(siteUrl({ domains: ["beispiel.de"], path: "/" })).toBe("https://beispiel.de");
    expect(siteUrl({ domains: [], path: "/" })).toBeNull();
  });

  it("parses a list and reports invalid entries", () => {
    expect(parseDomainList("www.a.de, b.de\nhttps://www.a.de\n\nfoo")).toEqual({
      domains: ["www.a.de", "b.de"],
      invalid: ["foo"],
    });
  });

  it("treats www. as the same host, nothing else", () => {
    expect(hostAllowed("elastic.example", ["www.elastic.example"])).toBe(true);
    expect(hostAllowed("www.elastic.example", ["elastic.example"])).toBe(true);
    expect(hostAllowed("shop.elastic.example", ["elastic.example"])).toBe(false);
    expect(hostAllowed("elastic.example.evil.com", ["elastic.example"])).toBe(false);
    expect(hostAllowed("elastic.example", [])).toBe(false);
  });

  it("builds the snippet", () => {
    expect(snippetFor("https://portal.adovation.de/", "elastic-io-0123456789")).toBe(
      '<script defer src="https://portal.adovation.de/t.js" data-site="elastic-io-0123456789"></script>',
    );
  });
});
