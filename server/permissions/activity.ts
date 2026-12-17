import type { Person } from "@/server/people";
import type { Database } from "@/server/platform/database";
import { activity } from "./tables";

export type Recorded =
  | "joined"
  | "invited"
  | "paused"
  | "welcomed_back"
  | "removed"
  | "signed_out_device"
  | "shared"
  | "added_to_home"
  | "put_away"
  | "brought_back"
  | "changed_feature"
  | "changed_role"
  | "agreed"
  | "refused";

/** Notes an important action. It takes ids only, so it can't hold a name, a title or contents. */
export async function record(
  { db, person }: { db: Database; person: Pick<Person, "id"> & { household: { id: string } } },
  action: Recorded,
  about: { kind?: string; thingId?: string; personId?: string } = {},
) {
  await db.insert(activity).values({ householdId: person.household.id, by: person.id, action, ...about });
}
