import { addDays } from "./repeat";

/** Worked out each time a screen opens, so "this month" is still right next month. */
export const PERIODS = ["today", "this_week", "this_month", "this_year"] as const;
export const COMING = ["today", "this_week", "next_7_days", "this_month", "next_30_days", "this_year"] as const;
export type Period = (typeof PERIODS)[number] | (typeof COMING)[number];

/** Today where the household lives. */
export const todayIn = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());

/** The day and time now where the household lives, such as 2026-12-16 and 17:30. */
export function nowIn(timeZone: string, at = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(at);
  const part = (type: string) => parts.find((each) => each.type === type)!.value;
  return { date: `${part("year")}-${part("month")}-${part("day")}`, time: `${part("hour")}:${part("minute")}` };
}

const monday = (date: string) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

/** The first and last day of a period. Weeks start on Monday. */
export function daysOf(period: Period, today: string): { from: string; to: string } {
  switch (period) {
    case "today":
      return { from: today, to: today };
    case "this_week":
      return { from: monday(today), to: addDays(monday(today), 6) };
    case "next_7_days":
      return { from: today, to: addDays(today, 6) };
    case "this_month": {
      const [year, month] = today.split("-").map(Number) as [number, number];
      return { from: `${today.slice(0, 7)}-01`, to: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) };
    }
    case "next_30_days":
      return { from: today, to: addDays(today, 29) };
    case "this_year":
      return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` };
  }
}

export const startOf = (period: Period, today: string) => daysOf(period, today).from;

/** A date the way people say it: Today, Tomorrow, 3 Dec, or 3 Dec 2025. */
export function dayInWords(date: string, today: string) {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  if (date === addDays(today, 1)) return "Tomorrow";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
  }).format(new Date(`${date}T00:00:00Z`));
}
