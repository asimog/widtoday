import { and, eq } from "drizzle-orm";
import { guarded } from "@/server/permissions/guard";
import { NotValid } from "@/server/permissions/refusals";
import { factCards } from "./cards";
import { molecules } from "./molecules";
import { facts } from "./tables";

/** One trusted place to get one kind of fact from. Adding a kind means adding one of these. */
export type FactSource = {
  kind: string;
  /** Named on the screen. */
  source: string;
  /** Null if the source has nothing by that name. */
  fetch: (key: string) => Promise<{ value: Record<string, unknown>; page: string } | null>;
};

const sources: FactSource[] = [molecules, ...factCards];
export const factKinds = () => sources.map(({ kind }) => kind);

/** A fact with its source, from what is kept here or from the source itself. The AI never makes one up. */
export const lookUpFact = guarded(
  { name: "look_up_fact", feature: "science", kind: "read" },
  async ({ db }, input: { kind: string; name: string }) => {
    const from = sources.find((each) => each.kind === input.kind);
    if (!from) throw new NotValid("There is no trusted source for that yet.");
    const key = input.name.trim().toLowerCase().slice(0, 120);
    if (!key) throw new NotValid("Say what to look up first.");
    const [kept] = await db.select().from(facts).where(and(eq(facts.kind, from.kind), eq(facts.key, key)));
    if (kept) return { found: true, source: kept.source, page: kept.page, ...(kept.value as Record<string, unknown>) };
    const fetched = await from.fetch(key);
    if (!fetched) return { found: false, source: from.source, page: "" };
    await db.insert(facts).values({ kind: from.kind, key, value: fetched.value, source: from.source, page: fetched.page }).onConflictDoNothing();
    return { found: true, source: from.source, page: fetched.page, ...fetched.value };
  },
);
