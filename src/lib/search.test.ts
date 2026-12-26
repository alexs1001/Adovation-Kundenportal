import { expect, it } from "vitest";
import { matchesQuery } from "./search";

it("matches the beginning of words in any order", () => {
  expect(matchesQuery("Neue Leads anzeigen", "le neu")).toBe(true);
  expect(matchesQuery("Page-Performance", "perf")).toBe(true);
  expect(matchesQuery("Übersicht", "über")).toBe(true);
  expect(matchesQuery("Neue Leads", "ads")).toBe(false);
  expect(matchesQuery("Neue Leads", "")).toBe(true);
});
