/**
 * Plain calendar dates (YYYY-MM-DD) in UK time. Study plans are about days,
 * not instants, so these avoid time-zone drift by doing arithmetic at noon UTC.
 */

const at = (d: string) => new Date(`${d}T12:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Today's date in the UK. */
export function londonToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(date: string, days: number): string {
  const d = at(date);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
}

/** The Monday of the week containing `date`. */
export function mondayOf(date: string): string {
  const dow = (at(date).getUTCDay() + 6) % 7; // Mon = 0
  return addDays(date, -dow);
}

export function isIsoDate(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(at(v).getTime()) && iso(at(v)) === v;
}

/** "Mon 29 Dec" */
export function dayLabel(date: string): string {
  return at(date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

/** "29 Dec – 4 Jan 2027" */
export function weekLabel(monday: string): string {
  const end = addDays(monday, 6);
  const a = at(monday).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const b = at(end).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return `${a} – ${b}`;
}
