import { describe, expect, it } from "vitest";
import { safeNextPath } from "./next-path";

describe("safeNextPath", () => {
  it.each([
    "/leads",
    "/leads?status=new&q=M%C3%BCller",
    "/leads/20000000-0000-4000-a000-0000000000b1",
    "/leads/board",
    "/dashboard?period=7",
    "/admin/clients/20000000-0000-4000-a000-0000000000b1/performance",
  ])("keeps %s", (path) => expect(safeNextPath(path)).toBe(path));

  it.each([
    null,
    ["/leads"],
    "",
    "leads",
    "//evil.example",
    "/\\evil.example",
    "/leads//evil.example",
    "/leads/../auth/signout",
    "https://evil.example/leads",
    "/leads@evil.example",
    "/auth/signout",
    "/leads/export?status=all",
    "/leads?x=\\evil",
    `/leads?q=${"x".repeat(600)}`,
  ])("falls back to the start page for %s", (path) => expect(safeNextPath(path)).toBe("/"));
});
