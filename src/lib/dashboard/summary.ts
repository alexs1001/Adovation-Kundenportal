/** The line below the greeting: who is waiting, not how the figures are. */
export function waitingText({
  dueCount,
  newCount,
  staleCount,
}: {
  /** Follow-ups planned for today or earlier. */
  dueCount: number;
  newCount: number;
  staleCount: number;
}): string {
  if (dueCount > 0) {
    if (newCount === 0)
      return dueCount === 1 ? "Ein Lead ist heute wieder dran." : `${dueCount} Leads sind heute wieder dran.`;
    const due = dueCount === 1 ? "einer ist" : `${dueCount} sind`;
    return newCount === 1
      ? `Ein neuer Lead wartet auf Ihren Anruf, ${due} heute wieder dran.`
      : `${newCount} neue Leads warten auf Ihren Anruf, ${due} heute wieder dran.`;
  }
  if (newCount > 0)
    return newCount === 1
      ? "Ein neuer Lead wartet auf Ihren Anruf."
      : `${newCount} neue Leads warten auf Ihren Anruf.`;
  if (staleCount > 0)
    return staleCount === 1
      ? "Keine neuen Leads. Bei einem Lead lohnt es sich nachzuhaken."
      : `Keine neuen Leads. Bei ${staleCount} Leads lohnt es sich nachzuhaken.`;
  return "Gerade wartet niemand auf Ihren Anruf.";
}

/** The last week in one sentence, above all figures. */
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
