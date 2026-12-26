import { describe, expect, it } from "vitest";
import { linkAddress, messageSchema } from "./messages";

const valid = {
  title: "Betriebsferien",
  body: "Wir sind ab 7. Januar wieder da.",
  linkLabel: "",
  linkUrl: "",
  audience: "all" as const,
  clientIds: [],
};
const errors = (patch: object) => {
  const r = messageSchema.safeParse({ ...valid, ...patch });
  return r.success ? [] : r.error.issues.map((i) => i.path[0]);
};

describe("messages", () => {
  it("accepts a plain message and one with a button", () => {
    expect(errors({})).toEqual([]);
    expect(errors({ linkLabel: "Termin", linkUrl: "www.adovation.de/termin" })).toEqual([]);
  });

  it("asks for what is missing", () => {
    expect(errors({ title: "  ", body: "" })).toEqual(["title", "body"]);
    expect(errors({ linkLabel: "Termin" })).toEqual(["linkUrl"]);
    expect(errors({ linkUrl: "adovation.de" })).toEqual(["linkLabel"]);
    expect(errors({ audience: "some" })).toEqual(["clientIds"]);
  });

  it("only links to https addresses", () => {
    expect(linkAddress("www.adovation.de")).toBe("https://www.adovation.de/");
    expect(linkAddress("https://adovation.de/a?b=1")).toBe("https://adovation.de/a?b=1");
    for (const bad of ["", "termin", "http://adovation.de", "javascript:alert(1)", "https://a@b.de"]) {
      expect(linkAddress(bad), bad).toBeNull();
    }
  });
});
