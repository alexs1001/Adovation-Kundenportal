import { describe, expect, it } from "vitest";
import { moveLead, type Board, type BoardLead } from "./board";

const lead = (over: Partial<BoardLead>): BoardLead => ({
  id: "a",
  status: "new",
  title: "Max Muster",
  problem: null,
  postalCode: null,
  phone: null,
  clientName: null,
  isTest: false,
  createdAt: "2026-12-20T10:00:00Z",
  age: "gestern",
  dealValue: null,
  ...over,
});

const fresh = lead({ id: "fresh", createdAt: "2026-12-20T10:00:00Z" });
const older = lead({ id: "older", status: "contacted", createdAt: "2026-12-01T10:00:00Z" });
const newer = lead({ id: "newer", status: "contacted", createdAt: "2026-12-21T10:00:00Z" });
const order = lead({ id: "order", status: "won", dealValue: 5000 });

const board: Board = {
  columns: {
    new: { leads: [fresh], total: 1, value: 0 },
    contacted: { leads: [newer, older], total: 2, value: 0 },
    appointment: { leads: [], total: 0, value: 0 },
    won: { leads: [order], total: 80, value: 90_000 },
  },
  exits: { lost: 3, invalid: 1 },
};

const ids = (b: Board, column: keyof Board["columns"]) => b.columns[column].leads.map((l) => l.id);

describe("moveLead", () => {
  it("moves a card and keeps the target column sorted by newest first", () => {
    const next = moveLead(board, { lead: fresh, to: "contacted", dealValue: null });
    expect(ids(next, "new")).toEqual([]);
    expect(next.columns.new.total).toBe(0);
    expect(ids(next, "contacted")).toEqual(["newer", "fresh", "older"]);
    expect(next.columns.contacted.total).toBe(3);
    expect(next.columns.contacted.leads[1]!.status).toBe("contacted");
  });

  it("adds the order value to the column of orders", () => {
    const next = moveLead(board, { lead: fresh, to: "won", dealValue: 12_500 });
    expect(next.columns.won.total).toBe(81);
    expect(next.columns.won.value).toBe(102_500);
  });

  it("drops the order value when an order is taken back", () => {
    const next = moveLead(board, { lead: order, to: "appointment", dealValue: 5000 });
    expect(next.columns.won.value).toBe(85_000);
    expect(next.columns.appointment.value).toBe(0);
    expect(next.columns.appointment.leads[0]!.dealValue).toBeNull();
  });

  it("takes cards off the board and back again (undo)", () => {
    const gone = moveLead(board, { lead: fresh, to: "lost", dealValue: null });
    expect(ids(gone, "new")).toEqual([]);
    expect(gone.exits).toEqual({ lost: 4, invalid: 1 });
    const back = moveLead(gone, { lead: { ...fresh, status: "lost" }, to: "new", dealValue: null });
    expect(back).toEqual(board);
  });

  it("ignores a drop on the same column", () => {
    expect(moveLead(board, { lead: fresh, to: "new", dealValue: null })).toBe(board);
  });
});
