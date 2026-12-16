import { z } from "zod/v4";

/** How something repeats. Dates are plain days, such as 2026-12-16, with no time zone to go wrong. */
export const repeatRule = z.object({
  every: z.enum(["day", "week", "month", "year"]),
  times: z.number().int().min(1).max(30).optional().describe("2 with week means every two weeks; left out means every one"),
  on: z
    .array(z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]))
    .min(1)
    .optional()
    .describe("only for week: which days"),
  until: z.iso.date().optional(),
});
export type RepeatRule = z.infer<typeof repeatRule>;

const DAY = 86_400_000;
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const at = (date: string) => Date.parse(`${date}T00:00:00Z`);
const text = (time: number) => new Date(time).toISOString().slice(0, 10);

export const addDays = (date: string, days: number) => text(at(date) + days * DAY);
export const daysBetween = (from: string, to: string) => Math.round((at(to) - at(from)) / DAY);

/** The same day some months later. The 31st becomes the last day of a shorter month. */
function addMonths(date: string, months: number) {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return text(Date.UTC(year, month - 1 + months, Math.min(day, last)));
}

/** Every day something falls on, from `from` to `to`, both included. */
export function daysItFallsOn(start: string, rule: RepeatRule | null, from: string, to: string): string[] {
  if (!rule) return start >= from && start <= to ? [start] : [];
  const step = rule.times ?? 1;
  const end = rule.until && rule.until < to ? rule.until : to;
  const found: string[] = [];
  const keep = (date: string) => {
    if (date >= start && date >= from && date <= end) found.push(date);
  };
  if (rule.every === "day") {
    const skip = Math.max(0, Math.ceil(daysBetween(start, from) / step)) * step;
    for (let date = addDays(start, skip); date <= end; date = addDays(date, step)) keep(date);
  } else if (rule.every === "week") {
    const days = rule.on ?? [WEEKDAYS[new Date(at(start)).getUTCDay()]!];
    const monday = addDays(start, -((new Date(at(start)).getUTCDay() + 6) % 7));
    const skip = Math.max(0, Math.floor(daysBetween(monday, from) / (7 * step))) * 7 * step;
    for (let week = addDays(monday, skip); week <= end; week = addDays(week, 7 * step)) {
      for (let day = 0; day < 7; day++) {
        const date = addDays(week, day);
        if (days.includes(WEEKDAYS[new Date(at(date)).getUTCDay()]!)) keep(date);
      }
    }
  } else {
    const months = step * (rule.every === "year" ? 12 : 1);
    const apart = (Number(from.slice(0, 4)) - Number(start.slice(0, 4))) * 12 + Number(from.slice(5, 7)) - Number(start.slice(5, 7));
    // Always counted from the start, so the 31st doesn't drift to the 28th for good.
    for (let turn = Math.max(0, Math.floor(apart / months)); ; turn++) {
      const date = addMonths(start, turn * months);
      if (date > end) break;
      keep(date);
    }
  }
  return found;
}

/** How many times it has fallen before this day, for taking turns. */
export const turnOn = (start: string, rule: RepeatRule, date: string) =>
  daysItFallsOn(start, rule, start, date).length - 1;

export function repeatInWords(rule: RepeatRule | null): string | null {
  if (!rule) return null;
  const step = rule.times ?? 1;
  const names = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
  const days = rule.every === "week" && rule.on ? ` on ${rule.on.map((day) => names[day]).join(", ")}` : "";
  return `${step === 1 ? `Every ${rule.every}` : `Every ${step} ${rule.every}s`}${days}`;
}
