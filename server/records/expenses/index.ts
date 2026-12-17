import { and, asc, eq, isNull, lte, or, gte, isNotNull } from "drizzle-orm";
import { limits } from "@/config/limits";
import { byCategory, fromHundredths, toHundredths, totals, whoOwes, type Entry } from "@/server/engines/money";
import { householdPeople, namesOf } from "@/server/people";
import type { Database } from "@/server/platform/database";
import { createThing, guarded, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import type { Share } from "@/server/permissions/sharing";
import { index } from "@/server/search/entries";
import { dayInWords, daysOf, todayIn, type Period } from "@/shared/days";
import { addDays, daysItFallsOn, repeatInWords, type RepeatRule } from "@/shared/repeat";
import { moneyBooks, moneyEntries } from "./tables";

const feature = "expenses";
const MOST = 999_999_999_999;

export type NewMoney = {
  kind: Entry["kind"];
  name: string;
  amount: number | string;
  category?: string | null;
  date?: string | null;
  repeats?: RepeatRule | null;
  paid_by?: string | null;
  shared_by?: string[];
  unsure?: string[];
};

async function clean({ db, person }: Context, given: NewMoney) {
  const name = given.name.trim();
  if (!name) throw new NotValid("Say what it was for first.");
  const amount = typeof given.amount === "string" ? Number(given.amount.replace(/[,\s]/g, "")) : given.amount;
  if (!Number.isFinite(amount) || amount <= 0 || amount > MOST) throw new NotValid("The amount needs to be a number above zero.");
  const people = [given.paid_by, ...(given.shared_by ?? [])].filter((id): id is string => Boolean(id));
  const known = new Set((await householdPeople(db, person.household.id)).map((each) => each.id));
  if (people.some((id) => !known.has(id))) throw new NotFound();
  if (given.kind === "paid_back" && (given.shared_by?.length !== 1 || !given.paid_by || given.shared_by[0] === given.paid_by)) {
    throw new NotValid("Say who paid it back, and to whom.");
  }
  return {
    kind: given.kind,
    name,
    amount: fromHundredths(toHundredths(amount)).toFixed(2),
    category: given.category?.trim() || null,
    date: given.date ?? todayIn(person.household.timeZone),
    repeats: given.repeats ?? null,
    paidBy: given.paid_by ?? null,
    sharedBy: [...new Set(given.shared_by ?? [])],
    unsure: given.unsure ?? [],
  };
}

export const myMoneyBooks = guarded({ name: "see_money_books", feature, kind: "read" }, ({ db, mayUse }) =>
  db
    .select({ id: moneyBooks.id, name: moneyBooks.name })
    .from(moneyBooks)
    .where(mayUse(moneyBooks.id, "see"))
    .orderBy(asc(moneyBooks.name))
    .limit(limits().rowsPerQuery),
);

export const createMoneyBook = guarded(
  {
    name: "create_money_book",
    feature,
    kind: "save",
    begins: {
      what: (input: { name: string; entries?: NewMoney[]; share_with?: Share[] }) => `keep money records called "${input.name}"`,
      affects: (input) => (input.share_with ?? []).map((share) => share.person),
    },
  },
  async (context, input) => {
    const name = input.name.trim();
    if (!name) throw new NotValid("Give it a name first.");
    const id = await createThing(context, "money book", input.share_with);
    await context.db.insert(moneyBooks).values({ id, name });
    for (const entry of input.entries ?? []) {
      await context.db.insert(moneyEntries).values({ ...(await clean(context, entry)), bookId: id, addedBy: context.person.id });
    }
    await index(context, { id, kind: "money book", title: name });
    return { id, name };
  },
);

type Dated = { row: typeof moneyEntries.$inferSelect; date: string };

/** Everything in a period. Something that repeats, such as rent, is there once for each time. */
async function entriesIn(db: Database, book: string, period: Period | undefined, today: string): Promise<Dated[]> {
  const within = period && daysOf(period, today);
  const found = await db
    .select()
    .from(moneyEntries)
    .where(
      and(
        eq(moneyEntries.bookId, book),
        isNull(moneyEntries.deletedAt),
        within && lte(moneyEntries.date, within.to),
        within && or(isNotNull(moneyEntries.repeats), gte(moneyEntries.date, within.from)),
      ),
    )
    .limit(limits().rowsPerQuery);
  return found
    .flatMap((row) =>
      // Without a period, something that repeats counts up to today.
      daysItFallsOn(row.date, row.repeats, within?.from ?? row.date, within?.to ?? (row.repeats ? today : row.date)).map((date) => ({ row, date })),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || a.row.name.localeCompare(b.row.name));
}

const asEntry = ({ row }: Dated): Entry => ({ ...row, amount: toHundredths(row.amount) });
const inBook = async (input: { book: string; period?: Period }) => ({ id: input.book, access: "see" as const });

export const entriesOfBook = guarded(
  { name: "see_money", feature, kind: "read", touches: inBook },
  async ({ db, person }, { book, period }) => {
    const today = todayIn(person.household.timeZone);
    const found = await entriesIn(db, book, period, today);
    const names = await namesOf(db, found.flatMap(({ row }) => [row.paidBy ?? [], row.sharedBy].flat()));
    return found.map(({ row, date }) => ({
      id: row.id,
      kind: row.kind,
      name: row.name,
      category: row.category ?? "Other",
      amount: Number(row.amount),
      date,
      day: dayInWords(date, today),
      paid_by: row.paidBy ? (names.get(row.paidBy) ?? "") : "",
      shared_by: row.sharedBy.map((id) => names.get(id) ?? "").join(", "),
      repeats: repeatInWords(row.repeats),
      to_check: row.unsure.join(", "),
      version: row.version,
    }));
  },
);

/** What came in, what went out, what's left, and where it went. Worked out by code, never by the AI. */
export const moneySummary = guarded(
  { name: "see_money_summary", feature, kind: "read", touches: inBook },
  async ({ db, person }, { book, period }) => {
    const entries = (await entriesIn(db, book, period, todayIn(person.household.timeZone))).map(asEntry);
    const { income, spent, saved, left } = totals(entries);
    return {
      income: fromHundredths(income),
      spent: fromHundredths(spent),
      saved: fromHundredths(saved),
      left: fromHundredths(left),
      rows: byCategory(entries).map(({ name, amount }) => ({ name, amount: fromHundredths(amount) })),
    };
  },
);

export const moneyOwed = guarded(
  { name: "see_money_owed", feature, kind: "read", touches: inBook },
  async ({ db, person }, { book }) => {
    const payments = whoOwes((await entriesIn(db, book, undefined, todayIn(person.household.timeZone))).map(asEntry));
    const names = await namesOf(db, payments.flatMap(({ from, to }) => [from, to]));
    return payments.map(({ from, to, amount }) => ({
      from: names.get(from) ?? "",
      to: names.get(to) ?? "",
      from_id: from,
      to_id: to,
      amount: fromHundredths(amount),
    }));
  },
);

export const addMoney = guarded(
  {
    name: "add_money",
    feature,
    kind: "save",
    touches: async (input: NewMoney & { book: string }) => ({ id: input.book, access: "add" }),
  },
  async (context, { book, ...given }) => {
    const [added] = await context.db
      .insert(moneyEntries)
      .values({ ...(await clean(context, given)), bookId: book, addedBy: context.person.id })
      .returning({ id: moneyEntries.id, version: moneyEntries.version });
    return added!;
  },
);

const bookOf = async (input: { id: string }, db: Database) => {
  const [entry] = await db
    .select({ book: moneyEntries.bookId })
    .from(moneyEntries)
    .where(and(eq(moneyEntries.id, input.id), isNull(moneyEntries.deletedAt)));
  return entry ? { id: entry.book, access: "add" as const } : null;
};

export const changeMoney = guarded(
  {
    name: "change_money",
    feature,
    kind: "save",
    touches: (input: { id: string } & Partial<NewMoney>, db) => bookOf(input, db),
  },
  async (context, { id, ...given }) => {
    const { db, expectVersion } = context;
    const [entry] = await db.select().from(moneyEntries).where(eq(moneyEntries.id, id)).for("update");
    if (!entry || entry.deletedAt) throw new NotFound();
    expectVersion(id, entry.version);
    const next = await clean(context, {
      ...entry,
      paid_by: entry.paidBy,
      shared_by: entry.sharedBy,
      // Changing something is also checking it.
      unsure: [],
      ...Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined)),
    });
    const version = entry.version + 1;
    await db.update(moneyEntries).set({ ...next, version, changedAt: new Date() }).where(eq(moneyEntries.id, id));
    return { id, version };
  },
);

export const removeMoney = guarded(
  { name: "remove_money", feature, kind: "save", touches: bookOf },
  async ({ db, expectVersion }, { id }) => {
    const [entry] = await db.select().from(moneyEntries).where(eq(moneyEntries.id, id)).for("update");
    if (!entry || entry.deletedAt) throw new NotFound();
    expectVersion(id, entry.version);
    await db.update(moneyEntries).set({ deletedAt: new Date(), version: entry.version + 1 }).where(eq(moneyEntries.id, id));
    return { id };
  },
);

/**
 * What comes in and goes out in an ordinary month, from what repeats in the books this person may
 * see. For private planning.
 */
export async function monthlyMoney({ db, person, mayUse }: Context) {
  const today = todayIn(person.household.timeZone);
  const found = await db
    .select()
    .from(moneyEntries)
    .where(and(mayUse(moneyEntries.bookId, "see"), isNull(moneyEntries.deletedAt)))
    .limit(limits().rowsPerQuery);
  const year = { from: addDays(today, -364), to: today };
  const aYear = (row: (typeof found)[number]) =>
    (row.repeats ? daysItFallsOn(today, { ...row.repeats, on: undefined, until: undefined }, today, addDays(today, 364)).length : 0) * Number(row.amount);
  const live = found.filter((row) => row.repeats && (!row.repeats.until || row.repeats.until >= today));
  const once = found.filter((row) => !row.repeats && row.kind === "spending" && row.date >= year.from && row.date <= year.to);
  const savings = found.filter((row) => row.kind === "saving");
  const total = (rows: typeof found, of: (row: (typeof found)[number]) => number) => rows.reduce((sum, row) => sum + of(row), 0);
  // One-off spending is spread over the months it was recorded in.
  const months = once.length ? Math.max(1, Math.ceil((Date.parse(today) - Date.parse(once.map((row) => row.date).sort()[0]!)) / 86_400_000 / 30)) : 1;
  const round = (amount: number) => Math.round(amount * 100) / 100;
  return {
    income: live.filter((row) => row.kind === "income" && row.paidBy).map((row) => ({ name: row.name, by: row.paidBy!, amount: round(aYear(row) / 12) })),
    spending: round(total(live.filter((row) => ["bill", "loan", "spending"].includes(row.kind)), aYear) / 12 + total(once, (row) => Number(row.amount)) / months),
    savings: savings.length
      ? round(total(savings, (row) => Number(row.amount) * (row.repeats ? daysItFallsOn(row.date, row.repeats, row.date, today).length : 1)))
      : null,
    bills: live
      .filter((row) => (row.kind === "bill" || row.kind === "loan") && row.paidBy)
      .map((row) => ({
        id: row.id, name: row.name, paidBy: row.paidBy!, amount: Number(row.amount),
        next: daysItFallsOn(row.date, row.repeats, today, addDays(today, 366))[0] ?? null,
      })),
  };
}
