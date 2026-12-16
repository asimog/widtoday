import { z } from "zod/v4";

export const trackerField = z.object({
  key: z
    .string()
    .regex(/^[a-z][a-z0-9_]{0,39}$/)
    .describe("short lower-case name used in values and rows, such as plant"),
  label: z.string().min(1).max(60).describe("what people see, such as Plant"),
  type: z.enum(["text", "number", "date", "yes_no"]),
  required: z.boolean().optional().describe("true only if an entry makes no sense without it"),
});

export type TrackerField = z.infer<typeof trackerField>;
export type TrackerValue = string | number | boolean | null;

/** Every row already has these, so a tracker can't have fields with the same names. */
export const BUILT_IN_FIELDS = ["id", "date", "day", "version"];

/** Worked out each time a screen opens, so "this month" is still right next month. */
export const PERIODS = ["today", "this_week", "this_month", "this_year"] as const;
export type Period = (typeof PERIODS)[number];

/** The first day of a period, as a date. Weeks start on Monday. */
export function startOf(period: Period, today: string): string {
  if (period === "today") return today;
  if (period === "this_month") return `${today.slice(0, 7)}-01`;
  if (period === "this_year") return `${today.slice(0, 4)}-01-01`;
  const day = new Date(`${today}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

const isDate = (text: string) => z.iso.date().safeParse(text).success;

/** Turns what was typed into the kind of value the field holds. Returns undefined if it can't. */
export function readValue(field: TrackerField, given: unknown): TrackerValue | undefined {
  if (given === undefined || given === null) return null;
  if (typeof given === "string" && !given.trim()) return null;
  switch (field.type) {
    case "text":
      return typeof given === "string" || typeof given === "number" ? String(given).trim() : undefined;
    case "number": {
      const number = typeof given === "string" ? Number(given.trim().replace(/,/g, "")) : given;
      return typeof number === "number" && Number.isFinite(number) ? number : undefined;
    }
    case "date":
      return typeof given === "string" && isDate(given.trim()) ? given.trim() : undefined;
    case "yes_no":
      if (typeof given === "boolean") return given;
      if (typeof given !== "string") return undefined;
      return /^(yes|true)$/i.test(given.trim()) ? true : /^(no|false)$/i.test(given.trim()) ? false : undefined;
  }
}
