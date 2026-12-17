import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod/v4";
import { ageBands, STARTING_BAND, startingSubjects, worryingWords, type AgeBand, type Subject } from "@/config/safety";
import { limits } from "@/config/limits";
import { householdPeople, namesOf, type Person } from "@/server/people";
import { RUNS_HOUSEHOLD } from "@/server/people/manage";
import type { Database } from "@/server/platform/database";
import { guarded, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { choices, reports } from "./tables";

const feature = "household";

/** Everything that can be chosen, who for, and what a good answer looks like. */
const shapes = {
  /** Ids from the starting list that are turned off, and the family's own words. */
  subjects: { for: ["everyone", "child"], shape: z.object({ allowed: z.array(z.string().max(40)).max(40), added: z.array(z.string().trim().min(2).max(60)).max(60) }) },
  age_band: { for: ["child"], shape: z.enum(Object.keys(ageBands) as [AgeBand, ...AgeBand[]]) },
  /** US dollars a month. Never more than the deployment allows. */
  monthly_spend: { for: ["everyone"], shape: z.number().nonnegative().max(10_000) },
  ai_pictures: { for: ["everyone", "person"], shape: z.boolean() },
  ai_narration: { for: ["everyone", "person"], shape: z.boolean() },
  /** Chosen by each person for themselves. */
  easier_to_read: { for: ["self"], shape: z.boolean() },
} as const;
export type ChoiceName = keyof typeof shapes;
type Value<Name extends ChoiceName> = z.infer<(typeof shapes)[Name]["shape"]>;

/** What was chosen: for this person if there is one, otherwise for everyone. */
export async function chosen<Name extends ChoiceName>(db: Database, householdId: string, name: Name, personId?: string): Promise<Value<Name> | null> {
  const found = await db
    .select()
    .from(choices)
    .where(
      and(
        eq(choices.householdId, householdId),
        eq(choices.name, name),
        personId ? or(isNull(choices.personId), eq(choices.personId, personId)) : isNull(choices.personId),
      ),
    );
  const best = found.find((each) => each.personId) ?? found[0];
  const value = best && shapes[name].shape.safeParse(best.value);
  return value?.success ? (value.data as Value<Name>) : null;
}

const runs = ({ person }: Context) => (RUNS_HOUSEHOLD as readonly string[]).includes(person.role);

export const setChoice = guarded(
  { name: "set_choice", feature, kind: "save" },
  async (context, input: { name: string; person: string | null; value: unknown }) => {
    const { db, person } = context;
    const found = Object.hasOwn(shapes, input.name) ? shapes[input.name as ChoiceName] : null;
    if (!found) throw new NotFound();
    const own = (found.for as readonly string[]).includes("self");
    if (own ? input.person !== person.id : !runs(context)) throw new NotFound();
    if (!own) {
      const target = input.person && (await householdPeople(db, person.household.id)).find((each) => each.id === input.person);
      const kind = !input.person ? "everyone" : !target ? null : target.role === "child" ? "child" : "person";
      const allowed = found.for as readonly string[];
      if (!kind || !(allowed.includes(kind) || (kind === "child" && allowed.includes("person")))) throw new NotFound();
    }
    const where = and(eq(choices.householdId, person.household.id), eq(choices.name, input.name), input.person ? eq(choices.personId, input.person) : isNull(choices.personId));
    await db.delete(choices).where(where);
    if (input.value === null) return {};
    const value = found.shape.safeParse(input.value);
    if (!value.success) throw new NotValid("That can't be used. Check it and try again.");
    if (input.name === "monthly_spend" && limits().aiMonthlySpend !== null && (value.data as number) > limits().aiMonthlySpend!) {
      throw new NotValid(`The most this home can spend is $${limits().aiMonthlySpend} a month.`);
    }
    await db.insert(choices).values({ householdId: person.household.id, personId: input.person, name: input.name, value: value.data });
    return {};
  },
);

/** Everything chosen for the children, with the starting list, for the people who run the household. */
export const seeSafety = guarded({ name: "see_safety", feature, kind: "read", roles: RUNS_HOUSEHOLD }, async ({ db, person }) => {
  const people = (await householdPeople(db, person.household.id)).filter((each) => each.role === "child");
  const home = person.household.id;
  return {
    starting: startingSubjects.map(({ id, name }) => ({ id, name })),
    bands: Object.entries(ageBands).map(([id, { name }]) => ({ id, name })),
    everyone: (await chosen(db, home, "subjects")) ?? { allowed: [], added: [] },
    children: await Promise.all(
      people.map(async (each) => ({
        id: each.id,
        name: each.name,
        band: (await chosen(db, home, "age_band", each.id)) ?? STARTING_BAND,
        subjects: (await chosen(db, home, "subjects", each.id)) ?? { allowed: [], added: [] },
      })),
    ),
  };
});

/** Who the pictures and the reading voice from a service are on for. No person means for everyone. */
export const studioChoices = guarded({ name: "see_studio_choices", feature, kind: "read", roles: RUNS_HOUSEHOLD }, async ({ db, person }) => {
  const found = await db.select().from(choices).where(and(eq(choices.householdId, person.household.id), inArray(choices.name, ["ai_pictures", "ai_narration"])));
  return found.map(({ name, personId, value }) => ({ name, person: personId, on: value === true }));
});

export type Safety = { reading: string; blocked: Subject[] };

/** What applies to someone. Null for anyone who isn't a child. */
export async function safetyFor(db: Database, person: Pick<Person, "id" | "role" | "household">): Promise<Safety | null> {
  if (person.role !== "child") return null;
  const subjects = (await chosen(db, person.household.id, "subjects", person.id)) ?? { allowed: [], added: [] };
  const band = (await chosen(db, person.household.id, "age_band", person.id)) ?? STARTING_BAND;
  return {
    reading: ageBands[band].reading,
    blocked: [
      ...startingSubjects.filter((each) => !subjects.allowed.includes(each.id)),
      ...subjects.added.map((word) => ({ id: word, name: word, words: [word] })),
    ],
  };
}

const plain = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}'-]+/gu, " ")} `;
const holds = (text: string, word: string) => text.includes(plain(word));

/** The blocked subjects found in some words. Whole words only, so "Essex" is not a problem. */
export function blockedIn(text: string, safety: Safety | null): string[] {
  if (!safety) return [];
  const words = plain(text);
  return safety.blocked.filter((subject) => subject.words.some((word) => holds(words, word))).map((subject) => subject.name);
}

/** Whether a child said something that a trusted grown-up should hear about from them. */
export const soundsWorried = (text: string) => worryingWords.some((word) => holds(plain(text), word));

/* Something feels wrong */

export const reportWrong = guarded(
  { name: "report", feature, kind: "save" },
  async ({ db, person }, input: { about?: string | null; words?: string | null }) => {
    await db.insert(reports).values({ householdId: person.household.id, by: person.id, thingId: input.about, words: input.words?.trim() || null });
    return {};
  },
);

export const openReports = guarded({ name: "see_reports", feature, kind: "read", roles: RUNS_HOUSEHOLD }, async ({ db, person }) => {
  const found = await db
    .select()
    .from(reports)
    .where(and(eq(reports.householdId, person.household.id), isNull(reports.closedAt)))
    .orderBy(desc(reports.at))
    .limit(limits().itemsPerPage);
  const names = await namesOf(db, found.map((each) => each.by));
  return found.map(({ id, by, words, at }) => ({ id, by: names.get(by) ?? "", words: words ?? "", at: at.toISOString() }));
});

export const closeReport = guarded({ name: "close_report", feature, kind: "save", roles: RUNS_HOUSEHOLD }, async ({ db, person }, { id }: { id: string }) => {
  const [closed] = await db
    .update(reports)
    .set({ closedAt: new Date() })
    .where(and(eq(reports.id, id), eq(reports.householdId, person.household.id)))
    .returning({ id: reports.id });
  if (!closed) throw new NotFound();
  return closed;
});

/** What someone chose for themselves. */
export const myChoices = guarded({ name: "see_my_choices", feature, kind: "read" }, async ({ db, person }) => ({
  easier_to_read: (await chosen(db, person.household.id, "easier_to_read", person.id)) ?? false,
}));
