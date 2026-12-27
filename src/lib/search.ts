import type { LeadStatus } from "@/lib/database.types";

/** Result of GET /search, shown in the command palette. */
export type SearchHit =
  | { kind: "lead"; id: string; title: string; detail: string; status: LeadStatus }
  | { kind: "client"; id: string; title: string; detail: string };

/** Every typed word has to start a word of the entry: "neue le" finds "Neue Leads". */
export function matchesQuery(text: string, query: string): boolean {
  const words = text.toLocaleLowerCase("de").split(/[\s,-]+/);
  return query
    .toLocaleLowerCase("de")
    .split(/\s+/)
    .filter(Boolean)
    .every((part) => words.some((w) => w.startsWith(part)));
}
