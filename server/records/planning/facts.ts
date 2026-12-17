import { householdPeople } from "@/server/people";
import { featuresFor, type Context } from "@/server/permissions/guard";
import { keptOf } from "@/server/records/creations";
import { dutiesOf } from "@/server/records/duties";
import { monthlyMoney } from "@/server/records/expenses";
import { limits } from "@/config/limits";
import { creationKinds, type CreationKind } from "@/shared/creations";
import { dayInWords, nowIn } from "@/shared/days";
import type { PlanFacts, PlanThing, ThingSort } from "@/shared/planning";

type Row = { id: string; name: string } & Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const ids = (value: unknown) => (Array.isArray(value) ? value.map(String) : value ? [String(value)] : []);

/** What each everyday record tells planning. A fixed, read-only set: nothing else of it is ever passed on. */
const FEEDS: { [Sort in ThingSort]: (row: Row, day: (date: unknown) => string | null) => Omit<Partial<PlanThing>, "lines"> & { lines: [string, string | null][] } } = {
  object: (row) => ({ photo: ids(row.photos)[0] ?? null, lines: [["From", text(row.came_from)], ["Kept", text(row.kept_at)]] }),
  recipe: (row) => ({ photo: text(row.photo), lines: [["From", text(row.from)]] }),
  property: (row) => ({ holders: ids(row.holders), passesItself: row.held === "together, and it passes to the other", lines: [["What it is", text(row.type)], ["Held", text(row.held)]] }),
  account: (row) => ({ holders: ids(row.holders), passesItself: row.passes_to_holder === true, named: text(row.named), knownBy: ids(row.who_knows), lines: [["What it is", text(row.type)], ["The way in is kept", text(row.kept_at)]] }),
  policy: (row, day) => ({ knownBy: ids(row.who_knows), lines: [["With", text(row.provider)], ["Papers", text(row.kept_at)], ["Renews", day(row.renews)]] }),
  pension: (row) => ({ holders: ids(row.whose), named: text(row.named), knownBy: ids(row.who_knows), lines: [["With", text(row.provider)]] }),
  loan: (row) => ({ lines: [["With", text(row.with)], ["Which way", text(row.way)], ["Later", row.forgive === true ? "needn't be paid back" : null]] }),
  document_record: (row, day) => ({
    holders: ids(row.belongs_to), knownBy: ids(row.who_knows), expires: text(row.expires), checked: text(row.last_checked),
    lines: [["Kept", text(row.kept_at)], ["Signed", text(row.signed)], ["Original with", text(row.original_with)], ["Last checked", day(row.last_checked)], ["Runs out", day(row.expires)]],
  }),
  subscription: (row, day) => ({ lines: [["Renews", day(row.renews)], ["To stop it", text(row.how_to_stop)]] }),
  key: (row) => ({ knownBy: ids(row.who_has), lines: [["Also has one", text(row.also)], ["Spare", text(row.spare)]] }),
  home_system: (row) => ({ photo: text(row.photo), knownBy: ids(row.who_knows), lines: [["Where", text(row.where)]] }),
};

/** A duty is known by where it is written down and what it is, because two needs of one person share a record. */
export const dutyKey = (id: string, what: string) => `${id} ${what}`.slice(0, 250);

/**
 * Everything planning reads, as this person may see it. What they may not see simply isn't there, so
 * nothing hints at it. A feature that is off feeds nothing.
 */
export async function planFacts(context: Context): Promise<PlanFacts> {
  const { db, person } = context;
  const today = nowIn(person.household.timeZone).date;
  const on = new Set((await featuresFor(db, person)).filter((each) => each.answer !== "off").map((each) => each.id));
  const kept = async (kind: CreationKind) => (on.has(creationKinds[kind].feature) ? ((await keptOf(context, kind, limits().rowsPerQuery)) as unknown as Row[]) : []);
  const day = (date: unknown) => (text(date) ? dayInWords(String(date), today) : null);
  const sorts = Object.keys(FEEDS) as ThingSort[];
  const [people, duties, cards, contacts, milestones, money, ...found] = await Promise.all([
    householdPeople(db, person.household.id), dutiesOf(context), kept("about_person"), kept("contact"), kept("milestone"), on.has("expenses") ? monthlyMoney(context) : null, ...sorts.map(kept),
  ]);
  const here = new Set(people.map((each) => each.id));
  const ages = new Map(cards.flatMap((each) => (text(each.birthday) ? [[String(each.person), yearsSince(String(each.birthday), today)] as const] : [])));
  return {
    today,
    people: people.map((each) => ({ ...each, age: ages.get(each.id) ?? null })),
    reviewers: contacts.filter((each) => each.professional === true).map((each) => ({ id: each.id, name: each.name, what: text(each.what_for) ?? "" })),
    things: sorts.flatMap((sort, at) =>
      found[at]!.map((row): PlanThing => {
        const { lines, holders = [], knownBy = null, ...more } = FEEDS[sort](row, day);
        return {
          id: row.id, sort, name: row.name, photo: null, passesItself: false, named: null, expires: null, checked: null, ...more,
          holders: holders.filter((id) => here.has(id)), knownBy: knownBy && knownBy.filter((id) => here.has(id)),
          lines: lines.filter((line): line is [string, string] => line[1] !== null),
        };
      }),
    ),
    duties: duties.map((each) => ({
      key: dutyKey(each.id, each.what), kind: each.kind, what: each.what, forId: each.forId, forWhom: each.for_whom, doneId: each.doneId, standId: each.standId, howOften: each.how_often, next: each.next_date, source: each.source, amount: each.amount,
    })),
    money: money && { income: money.income, spending: money.spending, savings: money.savings },
    changes: milestones.filter((each) => each.changes === true && text(each.date) && String(each.date) <= today).map((each) => ({ name: each.name, date: String(each.date) })),
  };
}

function yearsSince(birthday: string, today: string) {
  const years = Number(today.slice(0, 4)) - Number(birthday.slice(0, 4));
  return Math.max(0, today.slice(5) < birthday.slice(5) ? years - 1 : years);
}
