/** The one sentence below the greeting. */
export function weekSummary(week: number, weekBefore: number): string {
  if (week === 0) {
    return weekBefore === 0
      ? "In den letzten 7 Tagen ist keine neue Anfrage eingegangen."
      : `In den letzten 7 Tagen ist keine neue Anfrage eingegangen, in den 7 Tagen davor ${
          weekBefore === 1 ? "war es eine" : `waren es ${weekBefore}`
        }.`;
  }
  const came =
    week === 1
      ? "In den letzten 7 Tagen ist eine neue Anfrage eingegangen"
      : `In den letzten 7 Tagen sind ${week} neue Anfragen eingegangen`;
  const diff = week - weekBefore;
  if (weekBefore === 0) return `${came}.`;
  if (diff === 0) return `${came}, wie in den 7 Tagen davor.`;
  return `${came}, ${Math.abs(diff)} ${diff > 0 ? "mehr" : "weniger"} als in den 7 Tagen davor.`;
}
