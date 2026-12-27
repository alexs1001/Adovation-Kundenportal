import type { DemoData } from "./data";
import { callDemoFunction } from "./functions";

/**
 * Answers the requests of the Supabase client from the demo data, in place of `fetch`.
 * Covers the part of the PostgREST query language the portal uses: embedded tables,
 * filters, order, limit and exact counts. Anything else is an error, and every attempt
 * to write is refused. Nothing here ever reaches the network.
 */

type Row = Record<string, unknown>;
type Table = keyof DemoData["tables"];

/** Foreign keys: `[table, own column, column there, many?]`. */
const RELATIONS: Partial<Record<Table, Partial<Record<Table, [own: string, other: string, many: boolean]>>>> =
  {
    leads: {
      clients: ["client_id", "id", false],
      tracking_sites: ["site_id", "id", false],
      lead_events: ["id", "lead_id", true],
    },
    lead_events: { leads: ["lead_id", "id", false], profiles: ["actor", "id", false] },
    tracking_sites: { campaigns: ["campaign_id", "id", false], clients: ["client_id", "id", false] },
    campaigns: { tracking_sites: ["id", "campaign_id", true] },
    messages: { message_reads: ["id", "message_id", true] },
    chat_messages: { chat_reactions: ["id", "message_id", true] },
  };

class Unsupported extends Error {}

interface Embed {
  key: string;
  table: Table;
  inner: boolean;
  select: Selection;
}
interface Selection {
  columns: string[];
  embeds: Embed[];
}

/** Splits at commas outside of parentheses. */
function splitList(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= list.length; i++) {
    if (i === list.length || (list[i] === "," && depth === 0)) {
      if (i > start) parts.push(list.slice(start, i));
      start = i + 1;
    } else if (list[i] === "(") depth++;
    else if (list[i] === ")") depth--;
  }
  return parts;
}

function parseSelect(select: string): Selection {
  const selection: Selection = { columns: [], embeds: [] };
  for (const part of splitList(select)) {
    const embed = /^(?:(\w+):)?(\w+)(!inner)?\((.*)\)$/.exec(part);
    if (embed) {
      const [, alias, table, inner, columns] = embed;
      selection.embeds.push({
        key: alias ?? table!,
        table: table as Table,
        inner: Boolean(inner),
        select: parseSelect(columns!),
      });
    } else if (/^(\w+|\*)$/.test(part)) selection.columns.push(part);
    else throw new Unsupported(`select ${part}`);
  }
  return selection;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T/;

function compare(a: unknown, b: unknown): number {
  if (typeof a === "number") return a - Number(b);
  const [x, y] = [String(a), String(b)];
  if (ISO_DATE.test(x) && ISO_DATE.test(y)) return Date.parse(x) - Date.parse(y);
  return x < y ? -1 : x > y ? 1 : 0;
}

const likePattern = (pattern: string) =>
  new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/[%*]/g, ".*")}$`, "is");

/** One filter such as "gte.2026-01-01" or "not.in.(lost,invalid)". Null never matches, as in SQL. */
function parseFilter(column: string, filter: string): (row: Row) => boolean {
  if (filter.startsWith("not.")) {
    const positive = parseFilter(column, filter.slice(4));
    const nullTest = filter.startsWith("not.is.");
    return (row) => (nullTest || row[column] != null) && !positive(row);
  }
  const dot = filter.indexOf(".");
  const op = filter.slice(0, dot);
  const value = filter.slice(dot + 1);
  const on = (test: (v: unknown) => boolean) => (row: Row) => row[column] != null && test(row[column]);
  switch (op) {
    case "eq":
      return on((v) => compare(v, value) === 0);
    case "neq":
      return on((v) => compare(v, value) !== 0);
    case "gt":
      return on((v) => compare(v, value) > 0);
    case "gte":
      return on((v) => compare(v, value) >= 0);
    case "lt":
      return on((v) => compare(v, value) < 0);
    case "lte":
      return on((v) => compare(v, value) <= 0);
    case "in": {
      const list = splitList(value.slice(1, -1)).map((v) => v.replace(/^"(.*)"$/, "$1"));
      return on((v) => list.includes(String(v)));
    }
    case "ilike": {
      const pattern = likePattern(value);
      return on((v) => pattern.test(String(v)));
    }
    case "match": {
      const pattern = new RegExp(value);
      return on((v) => pattern.test(String(v)));
    }
    case "is":
      if (value === "null") return (row) => row[column] == null;
  }
  throw new Unsupported(`filter ${column}=${filter}`);
}

function parseOr(value: string): (row: Row) => boolean {
  const tests = splitList(value.slice(1, -1)).map((part) => {
    const dot = part.indexOf(".");
    return parseFilter(part.slice(0, dot), part.slice(dot + 1));
  });
  return (row) => tests.some((test) => test(row));
}

function sortRows(rows: Row[], order: string): Row[] {
  const keys = order.split(",").map((part) => {
    const [column, ...flags] = part.split(".");
    const descending = flags.includes("desc");
    // Postgres: nulls are the largest values.
    const nullsFirst = flags.includes("nullsfirst") || (descending && !flags.includes("nullslast"));
    return { column: column!, descending, nullsFirst };
  });
  return [...rows].sort((a, b) => {
    for (const { column, descending, nullsFirst } of keys) {
      const [x, y] = [a[column], b[column]];
      if (x == null && y == null) continue;
      if (x == null || y == null) return (x == null) === nullsFirst ? -1 : 1;
      const result = compare(x, y);
      if (result !== 0) return descending ? -result : result;
    }
    return 0;
  });
}

/** Runs a query on one table; `params` are the URL parameters without a table prefix. */
function query(
  data: DemoData,
  table: Table,
  source: readonly Row[],
  selection: Selection,
  params: [string, string][],
): { rows: Row[]; total: number } {
  const own: [string, string][] = [];
  const nested = new Map<string, [string, string][]>(selection.embeds.map((e) => [e.key, []]));
  for (const [name, value] of params) {
    const dot = name.indexOf(".");
    if (dot < 0) own.push([name, value]);
    else {
      const prefix = name.slice(0, dot);
      const embed = selection.embeds.find((e) => e.key === prefix || e.table === prefix);
      if (!embed) throw new Unsupported(`parameter ${name}`);
      nested.get(embed.key)!.push([name.slice(dot + 1), value]);
    }
  }

  let order: string | null = null;
  let limit = Infinity;
  let offset = 0;
  const tests: ((row: Row) => boolean)[] = [];
  for (const [name, value] of own) {
    if (name === "order") order = value;
    else if (name === "limit") limit = Number(value);
    else if (name === "offset") offset = Number(value);
    else if (name === "or") tests.push(parseOr(value));
    else tests.push(parseFilter(name, value));
  }

  let rows = source.filter((row) => tests.every((test) => test(row)));
  const embedded = selection.embeds.map((embed) => {
    const relation = RELATIONS[table]?.[embed.table];
    if (!relation) throw new Unsupported(`${table} with ${embed.table}`);
    const [ownColumn, otherColumn, many] = relation;
    const index = new Map<unknown, Row[]>();
    for (const row of data.tables[embed.table] as readonly Row[]) {
      const key = row[otherColumn];
      index.set(key, [...(index.get(key) ?? []), row]);
    }
    const load = (row: Row) =>
      query(data, embed.table, index.get(row[ownColumn]) ?? [], embed.select, nested.get(embed.key)!).rows;
    if (embed.inner) rows = rows.filter((row) => load(row).length > 0);
    return { key: embed.key, load: (row: Row) => (many ? load(row) : (load(row)[0] ?? null)) };
  });

  const total = rows.length;
  if (order) rows = sortRows(rows, order);
  rows = rows.slice(offset, offset + limit).map((row) => {
    const out: Row = {};
    for (const column of selection.columns) {
      if (column === "*") Object.assign(out, row);
      else out[column] = row[column] ?? null;
    }
    for (const { key, load } of embedded) out[key] = load(row);
    return out;
  });
  return { rows, total };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
const refuse = () => json({ code: "42501", message: "read-only demo", details: null, hint: null }, 403);

/** `fetch` for a Supabase client that only knows the demo data. */
export function demoFetch(getData: () => DemoData): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const [, resource, name] = /^\/rest\/v1\/(?:(rpc)\/)?(\w+)$/.exec(url.pathname) ?? [];
    if (!name) return refuse();

    if (resource === "rpc") {
      if (request.method !== "POST") return refuse();
      const result = callDemoFunction(getData(), name, await request.json());
      return result ? json(result) : refuse();
    }

    if (request.method !== "GET" && request.method !== "HEAD") return refuse();
    try {
      const data = getData();
      if (!Object.hasOwn(data.tables, name)) throw new Unsupported(`table ${name}`);
      const table = name as Table;
      const { select = "*", ...rest } = Object.fromEntries(url.searchParams);
      // The same column can be filtered twice (from, to), so not from the object above.
      const params = [...url.searchParams].filter(([key]) => key in rest);
      const { rows, total } = query(data, table, data.tables[table], parseSelect(select), params);
      const headers = { "content-range": `${rows.length > 0 ? `0-${rows.length - 1}` : "*"}/${total}` };
      return request.method === "HEAD" ? new Response(null, { headers }) : json(rows, 200, headers);
    } catch (error) {
      if (!(error instanceof Unsupported)) throw error;
      console.error(JSON.stringify({ event: "demo_query_unsupported", detail: error.message }));
      return json({ code: "DEMO", message: error.message, details: null, hint: null }, 400);
    }
  };
}
