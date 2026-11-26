/* Game time. A game day runs 3:00am to 2:59am America/Los_Angeles.
   Matches the SQL: (now() at time zone 'America/Los_Angeles' - interval '3 hours')::date
   (wall-clock minus 3 hours, then take the date). Weeks run Monday to Sunday. */
export const GROUP_TZ = "America/Los_Angeles";
export const DAY_START_HOUR = 3;

export type Ymd = string; // "YYYY-MM-DD"

export function wallClock(now: Date, tz = GROUP_TZ) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find(p => p.type === t)!.value);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), min: get("minute") };
}

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (y: number, m: number, d: number): Ymd => `${y}-${pad(m)}-${pad(d)}`;

/** Add whole days to a calendar date (no time zone involved). */
export function addDays(day: Ymd, n: number): Ymd {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

export function gameDay(now: Date, tz = GROUP_TZ): Ymd {
  const w = wallClock(now, tz);
  const day = ymd(w.y, w.m, w.d);
  return w.h < DAY_START_HOUR ? addDays(day, -1) : day;
}

/** ISO day of week: Monday = 1 ... Sunday = 7. */
export function isoDow(day: Ymd): number {
  const [y, m, d] = day.split("-").map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}

export const weekStart = (day: Ymd): Ymd => addDays(day, 1 - isoDow(day));
export const weekEnd = (day: Ymd): Ymd => addDays(weekStart(day), 6);

export function daysBetween(a: Ymd, b: Ymd): number {
  const [y1, m1, d1] = a.split("-").map(Number), [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export const DOW_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DOW_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function prettyDay(day: Ymd): string {
  const [, m, d] = day.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/** Time-of-day phase from the viewer's own clock. */
export type Phase = "sunrise" | "day" | "afternoon" | "night";
export function phaseForHour(h: number): Phase {
  return h >= 5 && h < 8 ? "sunrise" : h >= 8 && h < 15 ? "day" : h >= 15 && h < 19 ? "afternoon" : "night";
}
