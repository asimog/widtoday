import { isNull } from "drizzle-orm";
import { env } from "@/config/env";
import { households } from "@/server/people/households";
import type { Database } from "@/server/platform/database";

/**
 * The made-up family lives in a deployment and database of its own. These checks keep it apart from
 * a real family's home, whichever way round the mistake is made.
 */

/** How many households in this database are real: not the sample family's start and not a visitor's copy. */
export async function realHouseholds(db: Database) {
  return (await db.select({ id: households.id }).from(households).where(isNull(households.sample))).length;
}

export const SAMPLE_BESIDE_REAL =
  "SAMPLE_FAMILY is on, but this database holds a real household. The sample family needs a deployment and database of its own.";

/** Refuses to start an install that would show the sample family from a database with a real home in it. */
export async function refuseSampleBesideReal(db: Database, on = env().sampleFamily) {
  if (!on) return;
  if ((await realHouseholds(db)) > 0) throw new Error(SAMPLE_BESIDE_REAL);
}
