import { and, count, desc, eq, isNull, or } from "drizzle-orm";
import { limits } from "@/config/limits";
import { guarded } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { agentMemory } from "./tables";

const feature = "household";

/** What is remembered for this person, and for everyone. Nobody sees what is remembered for another. */
export const remembered = guarded({ name: "see_remembered", feature, kind: "read" }, async ({ db, person }) => {
  const found = await db
    .select()
    .from(agentMemory)
    .where(
      and(eq(agentMemory.householdId, person.household.id), or(isNull(agentMemory.personId), eq(agentMemory.personId, person.id))),
    )
    .orderBy(desc(agentMemory.createdAt))
    .limit(limits().memoriesKept * 2);
  return found.map(({ id, text, personId }) => ({ id, text, forEveryone: personId === null }));
});

export const remember = guarded(
  { name: "remember", feature, kind: "save" },
  async ({ db, person }, { text, for_everyone }: { text: string; for_everyone?: boolean }) => {
    const words = text.trim();
    if (!words) throw new NotValid("Say what to remember first.");
    // What is remembered for everyone reaches everyone's requests, so it is for adults to decide.
    if (for_everyone && person.role === "child") throw new NotValid("Ask a grown-up to have something remembered for everyone.");
    const personId = for_everyone ? null : person.id;
    const mine = and(
      eq(agentMemory.householdId, person.household.id),
      personId ? eq(agentMemory.personId, personId) : isNull(agentMemory.personId),
    );
    const [kept] = await db.select({ count: count() }).from(agentMemory).where(mine);
    if (kept!.count >= limits().memoriesKept) throw new NotValid("There is no room to remember more. Forget something first.");
    const [added] = await db
      .insert(agentMemory)
      .values({ householdId: person.household.id, personId, text: words, madeBy: person.id })
      .returning({ id: agentMemory.id });
    return added!;
  },
);

export const forget = guarded(
  { name: "forget", feature, kind: "save" },
  async ({ db, person }, { id }: { id: string }) => {
    const runsHome = person.role === "owner" || person.role === "owner_delegate";
    const [gone] = await db
      .delete(agentMemory)
      .where(
        and(
          eq(agentMemory.id, id),
          eq(agentMemory.householdId, person.household.id),
          or(
            eq(agentMemory.personId, person.id),
            and(isNull(agentMemory.personId), runsHome ? undefined : eq(agentMemory.madeBy, person.id)),
          ),
        ),
      )
      .returning({ id: agentMemory.id });
    if (!gone) throw new NotFound();
    return gone;
  },
);
