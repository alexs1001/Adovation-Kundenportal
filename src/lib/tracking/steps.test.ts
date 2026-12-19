import { describe, expect, it } from "vitest";
import { formatSeconds, funnelSteps, segmentFunnels, visitCount, type StepRow } from "./steps";

const r = (p: Partial<StepRow> & Pick<StepRow, "step" | "visits" | "ended" | "positionSum">): StepRow => ({
  kind: "page",
  source: "google",
  device: "mobile",
  variant: null,
  timeSum: 0,
  timeCount: 0,
  ...p,
});

// 100 visits on phones, 50 on computers.
const rows: StepRow[] = [
  r({ step: "Landingpage", visits: 100, ended: 50, positionSum: 100, timeSum: 3000, timeCount: 50 }),
  r({ step: "Quiz: Problem", visits: 50, ended: 30, positionSum: 100, timeSum: 600, timeCount: 20 }),
  r({ step: "Formular abgeschickt", kind: "form_submit", visits: 20, ended: 5, positionSum: 60 }),
  r({ step: "Termin gebucht", kind: "booking", visits: 15, ended: 15, positionSum: 60 }),
  r({ step: "Landingpage", device: "desktop", visits: 50, ended: 10, positionSum: 50 }),
  r({ step: "Quiz: Problem", device: "desktop", visits: 40, ended: 10, positionSum: 80 }),
  r({
    step: "Formular abgeschickt",
    device: "desktop",
    kind: "form_submit",
    visits: 30,
    ended: 10,
    positionSum: 90,
  }),
  r({ step: "Termin gebucht", device: "desktop", kind: "booking", visits: 20, ended: 20, positionSum: 80 }),
  // Typo page reached by one visit: below 1 %, left out.
  r({ step: "/tset", visits: 1, ended: 0, positionSum: 2 }),
];

describe("step funnel", () => {
  it("counts visits by their last step", () => {
    expect(visitCount(rows)).toBe(150);
  });

  it("orders steps, computes reach, drop-off and time, and names the bottleneck", () => {
    const steps = funnelSteps(rows, 150);
    expect(steps.map((s) => s.label)).toEqual([
      "Landingpage",
      "Quiz: Problem",
      "Formular abgeschickt",
      "Termin gebucht",
    ]);
    const [landing, quiz, form, booked] = steps;
    expect(landing).toMatchObject({
      visits: 150,
      ended: 60,
      dropOff: 0.4,
      avgSeconds: 60,
      bottleneck: false,
    });
    expect(quiz).toMatchObject({ visits: 90, ended: 40, avgSeconds: 30, bottleneck: true });
    expect(quiz!.dropOff).toBeCloseTo(40 / 90);
    expect(quiz!.ofStart).toBeCloseTo(0.6);
    expect(form).toMatchObject({ visits: 50, ended: 15, dropOff: 0.3, avgSeconds: null });
    expect(booked).toMatchObject({ dropOff: null, bottleneck: false });
  });

  it("names no bottleneck without enough data", () => {
    const tiny = funnelSteps(
      [
        r({ step: "A", visits: 5, ended: 2, positionSum: 5 }),
        r({ step: "B", visits: 3, ended: 3, positionSum: 6 }),
      ],
      5,
    );
    expect(tiny.some((s) => s.bottleneck)).toBe(false);
    expect(funnelSteps([], 0)).toEqual([]);
  });

  it("compares segments step by step", () => {
    const segs = segmentFunnels(rows, "device");
    expect(segs.map((s) => [s.label, s.visits])).toEqual([
      ["Handy", 100],
      ["Computer", 50],
    ]);
    expect(segs[0]!.reach.get("booking:Termin gebucht")).toBeCloseTo(0.15);
    expect(segs[1]!.reach.get("booking:Termin gebucht")).toBeCloseTo(0.4);
  });

  it("formats durations", () => {
    expect(formatSeconds(42.4)).toBe("0:42");
    expect(formatSeconds(185)).toBe("3:05");
    expect(formatSeconds(null)).toBe("–");
  });
});
