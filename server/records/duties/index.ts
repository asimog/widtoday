import { householdPeople } from "@/server/people";
import { featuresFor, guarded, type Context } from "@/server/permissions/guard";
import { keptOf } from "@/server/records/creations";
import { monthlyMoney } from "@/server/records/expenses";
import { repeatingTasks } from "@/server/records/tasks";
import { dayInWords, nowIn } from "@/shared/days";
import type { CreationKind } from "@/shared/creations";

export type Duty = {
  /** The record it comes from. Two needs of one person share it. */
  id: string;
  kind: "care" | "job" | "bill" | "home" | "pet";
  what: string;
  /** People by id. Whoever is cared for may not live here, and then only `for_whom` is there. */
  forId: string | null; doneId: string | null; standId: string | null;
  for_whom: string; done_by: string; stand_in: string;
  how_often: string; next: string; next_date: string | null;
  source: "recorded" | "inferred";
  amount: number | null;
};
type Row = { id: string; name: string } & Record<string, unknown>;

/** Everything someone does for the home, wherever it is written down, as this person may see it. Planning and the rota both read this. */
export async function dutiesOf(context: Context): Promise<Duty[]> {
  const { db, person } = context;
  const today = nowIn(person.household.timeZone).date;
  const on = new Set((await featuresFor(db, person)).filter((each) => each.answer !== "off").map((each) => each.id));
  const names = new Map((await householdPeople(db, person.household.id)).map((each) => [each.id, each.name]));
  const kept = async (kind: CreationKind, feature: string) => (on.has(feature) ? ((await keptOf(context, kind)) as unknown as Row[]) : []);
  const [dependents, jobs, pets, tasks, money] = await Promise.all([
    kept("dependent", "dependents"), kept("responsibility", "information"), kept("pet", "dependents"),
    on.has("tasks") ? repeatingTasks(context, today) : [], on.has("expenses") ? monthlyMoney(context) : null,
  ]);
  const known = (id: unknown) => (names.has(String(id)) ? String(id) : null);
  const duty = (given: Pick<Duty, "id" | "kind" | "what"> & Partial<Duty>): Duty => {
    const full = { forId: null, doneId: null, standId: null, for_whom: "", how_often: "", next_date: null, source: "recorded" as const, amount: null, ...given };
    const called = (id: string | null) => (id ? (names.get(id) ?? "") : "");
    return { ...full, for_whom: full.for_whom || called(full.forId), done_by: called(full.doneId), stand_in: called(full.standId), next: full.next_date ? dayInWords(full.next_date, today) : "" };
  };
  return [
    ...dependents.flatMap((each) =>
      ((each.needs as { what: string; how_often?: string; done_by?: string; stand_in?: string }[]) ?? []).map((need) =>
        duty({ id: each.id, kind: "care", what: need.what, forId: known(each.person), for_whom: each.name, doneId: known(need.done_by), standId: known(need.stand_in), how_often: need.how_often ?? "" }),
      ),
    ),
    ...pets.filter((each) => each.done_by || each.stand_in).map((each) => duty({ id: each.id, kind: "pet", what: `Looking after ${each.name}`, for_whom: each.name, doneId: known(each.done_by), standId: known(each.stand_in) })),
    ...jobs.map((each) => duty({ id: each.id, kind: "home", what: each.name, doneId: known(each.done_by), standId: known(each.stand_in), how_often: String(each.how_often ?? "") })),
    ...tasks.map((each) => duty({ id: each.id, kind: "job", what: each.name, doneId: known(each.person), standId: known(each.others[0]), next_date: each.next })),
    // Whoever has been paying a bill is taken to be the one who pays it. They can put that right.
    ...(money?.bills ?? []).map((each) => duty({ id: each.id, kind: "bill", what: each.name, doneId: known(each.paidBy), next_date: each.next, source: "inferred", amount: each.amount })),
  ];
}
export const listDuties = guarded({ name: "see_duties", feature: "information", kind: "read" }, (context) => dutiesOf(context));
