import type { MetricKey, VisitArea } from "./metrics";

/** Names and explanations of the figures, in the words of the portal. */
export const METRIC_LABELS: Record<MetricKey, string> = {
  leads: "Neue Leads",
  contacted: "Kontaktiert",
  response: "Erste Reaktion",
  orders: "Aufträge",
  value: "Auftragswert",
  visits: "Besucher",
  conversion: "Conversion-Rate",
};

export const METRIC_HINTS: Record<MetricKey, string> = {
  leads: "Anfragen, die im Zeitraum eingegangen sind. Test-Leads und Spam zählen nicht mit.",
  contacted: "Anteil der Leads aus dem Zeitraum, bei denen sich seit dem Eingang etwas getan hat.",
  response:
    "Durchschnittliche Zeit vom Eingang bis zum ersten Statuswechsel. Kürzer ist besser. Leads ohne Reaktion zählen noch nicht mit.",
  orders: "Leads, die im Zeitraum zum Auftrag wurden, auch wenn sie früher eingegangen sind.",
  value: "Summe der eingetragenen Auftragswerte (netto) der Aufträge aus dem Zeitraum.",
  visits: "Jeder Besucher zählt einmal pro Tag.",
  conversion: "Anteil der Besucher, die das Formular abgeschickt haben.",
};
export const CONVERSION_BOOKING_HINT = "Anteil der Besucher, die einen Termin gebucht haben.";

/** Added to both: which pages were counted. */
export const AREA_HINTS: Record<VisitArea, string> = {
  campaigns: "Gezählt werden nur die Landingpages Ihrer Kampagnen.",
  website: "Gezählt wird Ihre Website.",
};

/** Shorter is better, so a fall is good news. */
export const LOWER_IS_BETTER: ReadonlySet<MetricKey> = new Set(["response"]);
