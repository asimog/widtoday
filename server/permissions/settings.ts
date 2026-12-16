import { and, desc, eq, isNull } from "drizzle-orm";
import { features, startsOn } from "@/config/features";
import { limits } from "@/config/limits";
import { householdPeople, namesOf } from "@/server/people";
import { RUNS_HOUSEHOLD } from "@/server/people/manage";
import type { Database } from "@/server/platform/database";
import { record } from "./activity";
import { guarded, type Answer } from "./guard";
import { NotFound } from "./refusals";
import { activity, featureRules } from "./tables";

const feature = "household";

/** Chooses for one person, or for everyone when `personId` is null. `null` forgets the choice. */
export async function setRule(db: Database, householdId: string, personId: string | null, id: string, answer: Answer | null) {
  await db.delete(featureRules).where(
    and(
      eq(featureRules.householdId, householdId),
      eq(featureRules.feature, id),
      personId ? eq(featureRules.personId, personId) : isNull(featureRules.personId),
    ),
  );
  if (answer) await db.insert(featureRules).values({ householdId, personId, feature: id, answer });
}

/** The features that can be turned on and off, with what was chosen for everyone and for each person. */
export const seeFeatures = guarded(
  { name: "see_features", feature, kind: "read", roles: RUNS_HOUSEHOLD },
  async ({ db, person }) => {
    const rules = await db.select().from(featureRules).where(eq(featureRules.householdId, person.household.id));
    const people = await householdPeople(db, person.household.id);
    return features
      .filter((each) => each.group !== "core" && (!each.onlyFor || each.onlyFor.includes(person.role)))
      .map((each) => {
        const chosen = (personId: string | null) =>
          rules.find((rule) => rule.feature === each.id && rule.personId === personId)?.answer ?? null;
        return {
          id: each.id,
          name: each.name,
          group: each.group,
          everyone: chosen(null) ?? ("on" as Answer),
          people: people
            .filter((one) => one.role !== "owner" && (!each.onlyFor || each.onlyFor.includes(one.role)))
            .map((one) => ({
              id: one.id,
              name: one.name,
              answer: chosen(one.id),
              // Choices for everyone don't reach a child for things children start without.
              startsOff: !startsOn(each, one.role),
            })),
        };
      });
  },
);

export const setFeature = guarded(
  { name: "set_feature", feature, kind: "save", roles: RUNS_HOUSEHOLD },
  async (context, input: { feature: string; person: string | null; answer: Answer | null }) => {
    const { db, person } = context;
    const found = features.find((each) => each.id === input.feature);
    if (!found || found.group === "core" || (found.onlyFor && !found.onlyFor.includes(person.role))) throw new NotFound();
    if (input.person) {
      const known = await householdPeople(db, person.household.id);
      const target = known.find((each) => each.id === input.person);
      // Nobody can limit the Owner.
      if (!target || target.role === "owner") throw new NotFound();
    }
    await setRule(db, person.household.id, input.person, found.id, input.answer);
    await record(context, "changed_feature", { personId: input.person ?? undefined });
    return {};
  },
);

/** Important actions, newest first. Says who and what kind of thing, never what was in it. */
export const seeActivity = guarded(
  { name: "see_activity", feature, kind: "read", roles: RUNS_HOUSEHOLD },
  async ({ db, person }) => {
    const found = await db
      .select()
      .from(activity)
      .where(eq(activity.householdId, person.household.id))
      .orderBy(desc(activity.at))
      .limit(limits().itemsPerPage);
    const names = await namesOf(db, found.flatMap((each) => [each.by, each.personId ?? []].flat()));
    return found.map((each) => ({
      id: each.id,
      at: each.at,
      action: each.action,
      kind: each.kind,
      by: names.get(each.by) ?? "",
      person: each.personId && each.personId !== each.by ? (names.get(each.personId) ?? null) : null,
    }));
  },
);
