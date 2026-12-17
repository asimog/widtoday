import { and, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import { householdPeople } from "@/server/people";
import { guarded, hasAccess, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import type { LinkEnd, LinkKind } from "@/shared/links";
import { recordLinks } from "./tables";

const feature = "household";
const runsHome = ({ person }: Context) => person.role === "owner" || person.role === "owner_delegate";
const personIn = (end: LinkEnd) => ("person" in end ? end.person : null);
const thingIn = (end: LinkEnd) => ("thing" in end ? end.thing : null);

async function mustKnow(context: Context, end: LinkEnd) {
  const { db, person } = context;
  if ("thing" in end) {
    if (!(await hasAccess(db, person, end.thing, "see"))) throw new NotFound();
  } else if (!(await householdPeople(db, person.household.id)).some((each) => each.id === end.person)) {
    throw new NotFound();
  }
}

/** Connects two records the person can see. Saying it twice changes nothing. */
export const link = guarded(
  { name: "link_records", feature, kind: "save" },
  async (context, input: { from: LinkEnd; kind: LinkKind; to: LinkEnd; source?: "recorded" | "inferred" }) => {
    await mustKnow(context, input.from);
    await mustKnow(context, input.to);
    if (JSON.stringify(input.from) === JSON.stringify(input.to)) throw new NotValid("Something can't be linked to itself.");
    await context.db
      .insert(recordLinks)
      .values({
        householdId: context.person.household.id,
        fromPerson: personIn(input.from),
        fromThing: thingIn(input.from),
        kind: input.kind,
        toPerson: personIn(input.to),
        toThing: thingIn(input.to),
        source: input.source ?? "recorded",
        madeBy: context.person.id,
      })
      .onConflictDoNothing();
    return {};
  },
);

const at = (end: LinkEnd, side: "from" | "to"): SQL => {
  const [person, thing] =
    side === "from" ? [recordLinks.fromPerson, recordLinks.fromThing] : [recordLinks.toPerson, recordLinks.toThing];
  return "person" in end ? eq(person, end.person) : and(eq(thing, end.thing), isNull(person))!;
};

/**
 * What something is connected to. A link shows only when the person may see both ends. One between
 * two people, such as who cares for whom, shows only to them, to whoever recorded it, and to the
 * people who run the household.
 */
export const linksOf = guarded(
  { name: "see_links", feature, kind: "read" },
  async (context, input: { of: LinkEnd; kind?: LinkKind }) => {
    const { db, person } = context;
    await mustKnow(context, input.of);
    const found = await db
      .select()
      .from(recordLinks)
      .where(
        and(
          eq(recordLinks.householdId, person.household.id),
          or(at(input.of, "from"), at(input.of, "to")),
          input.kind && eq(recordLinks.kind, input.kind),
        ),
      );
    const shown = [];
    for (const each of found) {
      const ends = [each.fromThing, each.toThing].filter((id): id is string => id !== null);
      const mayOpen = await Promise.all(ends.map((id) => hasAccess(db, person, id, "see")));
      const between = [each.fromPerson, each.toPerson];
      if (mayOpen.includes(false)) continue;
      if (!ends.length && !between.includes(person.id) && each.madeBy !== person.id && !runsHome(context)) continue;
      shown.push({
        id: each.id,
        kind: each.kind,
        from: (each.fromPerson ? { person: each.fromPerson } : { thing: each.fromThing! }) as LinkEnd,
        to: (each.toPerson ? { person: each.toPerson } : { thing: each.toThing! }) as LinkEnd,
        source: each.source,
      });
    }
    return shown;
  },
);

export const unlink = guarded(
  { name: "unlink_records", feature, kind: "save" },
  async (context, { id }: { id: string }) => {
    const { db, person } = context;
    const [found] = await db
      .select()
      .from(recordLinks)
      .where(and(eq(recordLinks.id, id), eq(recordLinks.householdId, person.household.id)));
    if (!found || (found.madeBy !== person.id && !runsHome(context))) throw new NotFound();
    const ends = [found.fromThing, found.toThing].filter((each): each is string => each !== null);
    if ((await Promise.all(ends.map((each) => hasAccess(db, person, each, "see")))).includes(false)) throw new NotFound();
    await db.delete(recordLinks).where(eq(recordLinks.id, id));
    return { id };
  },
);

/**
 * Who is whose parent or partner, for the family tree. Everyone at home sees the same tree, so unlike
 * the other links between two people these aren't kept to the two of them.
 */
export async function familyLinks({ db, person }: Context) {
  const found = await db
    .select()
    .from(recordLinks)
    .where(and(eq(recordLinks.householdId, person.household.id), inArray(recordLinks.kind, ["parent_of", "partner_of"])));
  return found.map((each) => ({ id: each.id, kind: each.kind as "parent_of" | "partner_of", from: (each.fromPerson ?? each.fromThing)!, to: (each.toPerson ?? each.toThing)! }));
}

/** What something was made from that this person may see, such as the memory behind a story. */
export async function madeFrom({ db, person }: Pick<Context, "db" | "person">, id: string) {
  const found = await db.select({ to: recordLinks.toThing }).from(recordLinks).where(and(eq(recordLinks.fromThing, id), eq(recordLinks.kind, "made_from")));
  const ids: string[] = [];
  for (const { to } of found) if (to && (await hasAccess(db, person, to, "see"))) ids.push(to);
  return ids;
}
