import { describe, expect, it } from "vitest";
import { describeDue, formatDayLong, isValidFollowUpDay } from "./follow-up";

const TODAY = "2026-12-30";

describe("describeDue", () => {
  it.each([
    ["2026-12-30", "heute"],
    ["2026-12-31", "morgen"],
    ["2026-12-29", "seit gestern überfällig"],
    ["2026-12-20", "seit 10 Tagen überfällig"],
    ["2027-01-04", "Mo., 04.01."],
  ])("%s is %s", (day, text) => {
    expect(describeDue(day, TODAY)).toBe(text);
  });

  it("counts calendar days across a clock change", () => {
    expect(describeDue("2026-03-28", "2026-03-30")).toBe("seit 2 Tagen überfällig");
  });
});

it("formats the long day without shifting it", () => {
  expect(formatDayLong("2026-12-22")).toBe("Dienstag, 22. Dezember");
});

describe("isValidFollowUpDay", () => {
  it("accepts today and later days", () => {
    expect(isValidFollowUpDay(TODAY, TODAY)).toBe(true);
    expect(isValidFollowUpDay("2027-02-28", TODAY)).toBe(true);
  });
  it.each(["2026-12-29", "2027-02-30", "2030-01-01", "30.12.2026", "", "2026-13-01"])("rejects %s", (day) => {
    expect(isValidFollowUpDay(day, TODAY)).toBe(false);
  });
});
