/** Shared date formatting. All rendered dates go through here so spacing
 *  and punctuation are identical everywhere (no JSX whitespace surprises). */

export function prettyDate(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d + "T00:00:00") : d;
  return date.toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
}

/** "Dec 14, 2026 to Dec 16, 2026" — a leave range with real spaces. */
export function leaveRange(startIso: string, endIso: string): string {
  return `${prettyDate(startIso)} to ${prettyDate(endIso)}`;
}
