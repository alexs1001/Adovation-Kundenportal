// Pure model of the pipeline board. Free of server-only imports: the server builds it,
// the browser moves cards in it before the server has answered.
import type { LeadStatus } from "@/lib/database.types";

/** Columns of the board: the way from lead to order. */
export const BOARD_COLUMNS = ["new", "contacted", "appointment", "won"] as const satisfies LeadStatus[];
/** Ends of the pipeline without an order. They have no column, only a count and a drop target. */
export const BOARD_EXITS = ["lost", "invalid"] as const satisfies LeadStatus[];

export type BoardColumnStatus = (typeof BOARD_COLUMNS)[number];
export type BoardExitStatus = (typeof BOARD_EXITS)[number];

/** Cards loaded per column; the totals always count every lead. */
export const COLUMN_LIMIT = 50;

export interface BoardLead {
  id: string;
  status: LeadStatus;
  title: string;
  problem: string | null;
  postalCode: string | null;
  phone: string | null;
  clientName: string | null;
  isTest: boolean;
  createdAt: string;
  /** Age as text, formatted on the server so both renders agree. */
  age: string;
  dealValue: number | null;
}

export interface BoardColumn {
  /** Newest first, at most COLUMN_LIMIT from the server. */
  leads: BoardLead[];
  total: number;
  /** Sum of the order values; only leads in "won" have one. */
  value: number;
}

export interface Board {
  columns: Record<BoardColumnStatus, BoardColumn>;
  exits: Record<BoardExitStatus, number>;
}

export interface BoardMove {
  /** The card as it was before the move; its status names the column it leaves. */
  lead: BoardLead;
  to: LeadStatus;
  dealValue: number | null;
}

export const isBoardColumn = (status: LeadStatus): status is BoardColumnStatus =>
  (BOARD_COLUMNS as readonly LeadStatus[]).includes(status);

/** The board after a move. Does not change the board passed in. */
export function moveLead(board: Board, { lead, to, dealValue }: BoardMove): Board {
  const from = lead.status;
  if (from === to) return board;
  const columns = { ...board.columns };
  const exits = { ...board.exits };

  if (isBoardColumn(from)) {
    const column = columns[from];
    columns[from] = {
      leads: column.leads.filter((l) => l.id !== lead.id),
      total: column.total - 1,
      value: column.value - (lead.dealValue ?? 0),
    };
  } else {
    exits[from] -= 1;
  }

  if (isBoardColumn(to)) {
    const column = columns[to];
    // Same rule as set_lead_status(): only orders keep a value.
    const moved: BoardLead = { ...lead, status: to, dealValue: to === "won" ? dealValue : null };
    columns[to] = {
      leads: [...column.leads, moved].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
      total: column.total + 1,
      value: column.value + (moved.dealValue ?? 0),
    };
  } else {
    exits[to] += 1;
  }

  return { columns, exits };
}
