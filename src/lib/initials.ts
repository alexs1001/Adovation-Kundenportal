/**
 * Two characters for the square next to a person or company. Only letters and
 * digits count, and additions in brackets are left out, so "Adovation (Website)"
 * becomes "AD" and never "A(".
 */
export function initials(name: string): string {
  const wordsOf = (text: string) => text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? [];
  const main = wordsOf(name.replace(/\([^)]*(\)|$)/g, " "));
  const words = main.length > 0 ? main : wordsOf(name);
  const letters =
    words.length > 1 ? [...words[0]!][0]! + [...words[1]!][0]! : [...(words[0] ?? "")].slice(0, 2).join("");
  return letters.toLocaleUpperCase("de") || "–";
}
