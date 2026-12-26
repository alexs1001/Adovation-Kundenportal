import { describe, expect, it } from "vitest";
import { checkCode, isPrivateAddress, type SiteCheckDeps } from "./site-check";

const site = { site_id: "muster-0123456789", domains: ["www.muster.de"], path: "/keller" };

function deps(pages: Record<string, () => Response>, ip = "93.184.216.34") {
  const asked: string[] = [];
  const d: SiteCheckDeps = {
    async fetch(url) {
      asked.push(url);
      const page = pages[url];
      if (!page) throw new Error("no such host");
      return page();
    },
    async resolve() {
      return [ip];
    },
  };
  return { d, asked };
}
const html = (body: string) => () => new Response(body);
const redirect = (location: string) => () => new Response(null, { status: 308, headers: { location } });

describe("checkCode", () => {
  it("finds the site id on the page, also behind a redirect on the same domain", async () => {
    const { d } = deps({
      "https://www.muster.de/keller": redirect("http://muster.de/keller/"),
      "https://muster.de/keller/": html(`<script data-site="${site.site_id}"></script>`),
    });
    expect(await checkCode(site, d)).toEqual({ state: "found" });
  });

  it("reports missing code, errors and unknown hosts", async () => {
    const url = "https://www.muster.de/keller";
    expect(await checkCode(site, deps({ [url]: html("<html></html>") }).d)).toEqual({ state: "missing" });
    expect(await checkCode(site, deps({ [url]: () => new Response("", { status: 404 }) }).d)).toEqual({
      state: "unreachable",
      status: 404,
    });
    expect(await checkCode(site, deps({}).d)).toEqual({ state: "unreachable", status: null });
  });

  it("does not follow a redirect to another domain", async () => {
    const { d, asked } = deps({ "https://www.muster.de/keller": redirect("https://anderswo.de/") });
    expect(await checkCode(site, d)).toEqual({ state: "moved", host: "anderswo.de" });
    expect(asked).toHaveLength(1);
  });

  it("gives up on redirect loops and never asks private addresses", async () => {
    const url = "https://www.muster.de/keller";
    expect(await checkCode(site, deps({ [url]: redirect(url) }).d)).toEqual({
      state: "unreachable",
      status: null,
    });
    const internal = deps({ [url]: html(site.site_id) }, "10.0.0.5");
    expect(await checkCode(site, internal.d)).toEqual({ state: "unreachable", status: null });
    expect(internal.asked).toEqual([]);
  });

  it("knows private addresses", () => {
    for (const ip of [
      "127.0.0.1",
      "10.1.2.3",
      "172.20.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
    ])
      expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ["93.184.216.34", "172.32.0.1", "2606:2800:220:1::1"])
      expect(isPrivateAddress(ip), ip).toBe(false);
  });
});
