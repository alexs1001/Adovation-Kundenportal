import { describe, expect, it } from "vitest";
import { attentionReason } from "./attention";
import { dashboardMetrics, firstResponses, type DashboardRows } from "./metrics";
import { parseDashboardRange } from "./range";
import { waitingText, weekSummary } from "./summary";
import { addDays, berlinToday } from "@/lib/tracking/range";
import { comparisonText, mainMetrics } from "./view";

const NOW = new Date("2026-12-26T10:30:00Z"); // 11:30 in Berlin

describe("parseDashboardRange", () => {
  it("defaults to 30 days up to today, compared with the 30 days before", () => {
    const r = parseDashboardRange({}, NOW);
    expect([r.period, r.firstDay, r.lastDay, r.buckets.length]).toEqual([
      "30",
      "2026-11-27",
      "2026-12-26",
      30,
    ]);
    expect([r.previous.firstDay, r.previous.lastDay]).toEqual(["2026-10-28", "2026-11-26"]);
    expect(parseDashboardRange({ period: "custom", from: "2026-02-31", to: "x" }, NOW).period).toBe("30");
  });

  it("compares today with yesterday up to the same time, hour by hour", () => {
    const r = parseDashboardRange({ period: "heute" }, NOW);
    expect(r.buckets).toHaveLength(24);
    expect(r.buckets[8]!.label).toBe("8 Uhr");
    expect(r.previous.to).toBe("2026-12-25T10:30:00.000Z");
    expect(r.previous.buckets).toHaveLength(24);
  });

  it("compares this month with the same days of the month before", () => {
    const r = parseDashboardRange({ period: "month" }, NOW);
    expect([r.firstDay, r.lastDay]).toEqual(["2026-12-01", "2026-12-26"]);
    expect([r.previous.firstDay, r.previous.lastDay]).toEqual(["2026-11-01", "2026-11-26"]);
    // March 31 has no counterpart in February.
    const march = parseDashboardRange({ period: "month" }, new Date("2026-03-31T10:00:00Z"));
    expect(march.previous.lastDay).toBe("2026-02-28");
  });

  it("takes whole months for last month", () => {
    const r = parseDashboardRange({ period: "last_month" }, NOW);
    expect([r.firstDay, r.lastDay]).toEqual(["2026-11-01", "2026-11-30"]);
    expect([r.previous.firstDay, r.previous.lastDay]).toEqual(["2026-10-01", "2026-10-31"]);
  });

  it("groups days into about ten steps for the small trends, without a short last one", () => {
    const month = parseDashboardRange({ period: "month" }, NOW); // 26 days in threes
    expect(month.trendBuckets).toHaveLength(9);
    expect(month.trendBuckets[0]!.to - month.trendBuckets[0]!.from).toBe(2 * 86_400_000);
    expect(month.trendBuckets.at(-1)!.label).toBe("24. Dez. – 26. Dez.");
    expect(parseDashboardRange({ period: "7" }, NOW).trendBuckets).toHaveLength(7);
  });

  it("orders custom days, cuts them at today and counts long ranges in weeks", () => {
    const r = parseDashboardRange({ period: "custom", from: "2027-01-05", to: "2026-10-01" }, NOW);
    expect([r.firstDay, r.lastDay, r.unit]).toEqual(["2026-10-01", "2026-12-26", "week"]);
    expect(r.buckets.at(-1)!.to).toBe(Date.parse(r.to));
  });
});

describe("dashboardMetrics", () => {
  const range = parseDashboardRange({ period: "7" }, NOW);
  const rows: DashboardRows = {
    leads: [
      { createdAt: "2026-12-26T09:00:00Z", status: "new" },
      { createdAt: "2026-12-25T09:00:00Z", status: "won" },
      { createdAt: "2026-12-25T10:00:00Z", status: "invalid" },
      { createdAt: "2026-12-15T10:00:00Z", status: "contacted" },
    ],
    orders: [
      { closedAt: "2026-12-26T08:00:00Z", value: 5000 },
      { closedAt: "2026-12-24T08:00:00Z", value: null },
      { closedAt: "2026-12-14T08:00:00Z", value: 2500 },
    ],
    responses: [
      { createdAt: "2026-12-25T09:00:00Z", respondedAt: "2026-12-25T09:30:00Z" },
      { createdAt: "2026-12-15T10:00:00Z", respondedAt: "2026-12-15T12:00:00Z" },
    ],
    visits: null,
  };
  const { metrics } = dashboardMetrics(rows, range, NOW);

  it("counts leads by arrival, without spam", () => {
    expect(metrics.leads).toMatchObject({ current: 2, previous: 1, change: { kind: "percent", value: 100 } });
    expect(metrics.leads!.series).toEqual([0, 0, 0, 0, 0, 1, 1]);
    expect(metrics.contacted!.current).toBe(0.5);
  });

  it("counts orders by the day they were won", () => {
    expect(metrics.orders).toMatchObject({ current: 2, previous: 1 });
    expect(metrics.value).toMatchObject({ current: 5000, previous: 2500 });
  });

  it("averages the time to the first response, with gaps on days without one", () => {
    expect(metrics.response).toMatchObject({ current: 30, previous: 120 });
    expect(metrics.response!.series[0]).toBeNull();
    expect(metrics.response!.change).toEqual({ kind: "percent", value: -75 });
  });

  it("leaves out page visits unless they are measured", () => {
    expect(metrics.visits).toBeUndefined();
    const row = {
      source: null,
      device: "mobile",
      variant: null,
      formViews: 0,
      bookingViews: 0,
      bookings: 0,
    };
    const measured = dashboardMetrics(
      {
        ...rows,
        visits: {
          area: "campaigns",
          current: [{ ...row, day: "2026-12-25", visits: 50, formSubmits: 2 }],
          previous: [],
        },
      },
      range,
      NOW,
    ).metrics;
    expect(measured.conversion).toMatchObject({ current: 0.04, previous: null });
    expect(measured.visits!.series).toEqual([0, 0, 0, 0, 0, 50, 0]);
  });

  it("shows hours that are still to come as gaps", () => {
    const today = parseDashboardRange({ period: "heute" }, NOW);
    const { series } = dashboardMetrics(rows, today, NOW).metrics.leads!;
    expect(series[11]).toBe(0);
    expect(series[12]).toBeNull();
    expect(series[10]).toBe(1);
  });
});

it("firstResponses keeps the earliest change per lead", () => {
  const createdAt = "2026-12-01T00:00:00Z";
  expect(
    firstResponses([
      { leadId: "a", createdAt, respondedAt: "2026-12-03T00:00:00Z" },
      { leadId: "a", createdAt, respondedAt: "2026-12-02T00:00:00Z" },
    ]),
  ).toEqual([{ createdAt, respondedAt: "2026-12-02T00:00:00Z" }]);
});

describe("attentionReason", () => {
  const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();
  const lead = { createdAt: ago(300), lastEventAt: null, dealValue: null, followUpOn: null };
  it("flags new leads, more urgently after a day", () => {
    expect(attentionReason({ ...lead, status: "new", createdAt: ago(1) }, NOW)).toBe("new");
    expect(attentionReason({ ...lead, status: "new", createdAt: ago(25) }, NOW)).toBe("overdue");
  });
  it("asks to follow up when nothing happened for a while", () => {
    expect(attentionReason({ ...lead, status: "contacted", lastEventAt: ago(24 * 8) }, NOW)).toBe("stale");
    expect(attentionReason({ ...lead, status: "contacted", lastEventAt: ago(24 * 2) }, NOW)).toBeNull();
    expect(attentionReason({ ...lead, status: "appointment", lastEventAt: ago(24 * 8) }, NOW)).toBeNull();
  });
  it("waits for the planned day of a follow-up, whatever else is true", () => {
    const today = berlinToday(NOW);
    for (const status of ["new", "contacted", "appointment"] as const) {
      expect(attentionReason({ ...lead, status, followUpOn: addDays(today, 1) }, NOW)).toBeNull();
      expect(attentionReason({ ...lead, status, followUpOn: today }, NOW)).toBe("follow_up");
      expect(attentionReason({ ...lead, status, followUpOn: addDays(today, -3) }, NOW)).toBe(
        "follow_up_late",
      );
    }
  });
  it("asks for the value of an order, but accepts zero", () => {
    expect(attentionReason({ ...lead, status: "won" }, NOW)).toBe("no_value");
    expect(attentionReason({ ...lead, status: "won", dealValue: 0 }, NOW)).toBeNull();
    expect(attentionReason({ ...lead, status: "lost" }, NOW)).toBeNull();
  });
});

describe("weekSummary", () => {
  it.each([
    [12, 9, "In den letzten 7 Tagen sind 12 neue Anfragen eingegangen, 3 mehr als in den 7 Tagen davor."],
    [1, 4, "In den letzten 7 Tagen ist eine neue Anfrage eingegangen, 3 weniger als in den 7 Tagen davor."],
    [2, 2, "In den letzten 7 Tagen sind 2 neue Anfragen eingegangen, wie in den 7 Tagen davor."],
    [3, 0, "In den letzten 7 Tagen sind 3 neue Anfragen eingegangen."],
    [0, 0, "In den letzten 7 Tagen ist keine neue Anfrage eingegangen."],
    [0, 1, "In den letzten 7 Tagen ist keine neue Anfrage eingegangen, in den 7 Tagen davor war es eine."],
  ])("%i after %i", (week, before, text) => expect(weekSummary(week, before)).toBe(text));
});

describe("waitingText", () => {
  it.each([
    [0, 2, 1, "2 neue Leads warten auf Ihren Anruf."],
    [0, 1, 0, "Ein neuer Lead wartet auf Ihren Anruf."],
    [1, 2, 0, "2 neue Leads warten auf Ihren Anruf, einer ist heute wieder dran."],
    [3, 1, 0, "Ein neuer Lead wartet auf Ihren Anruf, 3 sind heute wieder dran."],
    [1, 0, 4, "Ein Lead ist heute wieder dran."],
    [2, 0, 0, "2 Leads sind heute wieder dran."],
    [0, 0, 1, "Keine neuen Leads. Bei einem Lead lohnt es sich nachzuhaken."],
    [0, 0, 0, "Gerade wartet niemand auf Ihren Anruf."],
  ])("%i due, %i new, %i without news", (dueCount, newCount, staleCount, text) =>
    expect(waitingText({ dueCount, newCount, staleCount })).toBe(text),
  );
});

describe("the three main figures", () => {
  const rows: DashboardRows = {
    leads: [
      { createdAt: "2026-12-26T08:00:00Z", status: "new" },
      { createdAt: "2026-12-25T08:00:00Z", status: "new" },
    ],
    orders: [{ closedAt: "2026-12-25T09:00:00Z", value: 1200 }],
    responses: [],
    visits: null,
  };
  const range = parseDashboardRange({ period: "heute" }, NOW);
  const main = mainMetrics(dashboardMetrics(rows, range, NOW));

  it("are leads, orders and their value", () => {
    expect(main.map((m) => m.key)).toEqual(["leads", "orders", "value"]);
  });

  it("are compared in words", () => {
    expect(main.map((m) => comparisonText(m, "heute").replace(/\u00a0/g, " "))).toEqual([
      "genauso viel wie gestern um diese Zeit",
      "1 weniger als gestern um diese Zeit",
      "1.200 € weniger als gestern um diese Zeit",
    ]);
    expect(comparisonText({ ...main[0]!, current: 9 }, "30")).toBe("8 mehr als in den 30 Tagen davor");
  });
});
