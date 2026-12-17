import { and, eq, inArray } from "drizzle-orm";
import { limits } from "@/config/limits";
import { householdPeople, namesOf } from "@/server/people";
import { guarded, hasAccess, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { things } from "@/server/permissions/things";
import { creationActions, keptOf } from "@/server/records/creations";
import { datesPast } from "@/server/records/events";
import { familyLinks, link } from "@/server/records/links";
import type { LinkEnd } from "@/shared/links";

/** The family's history, put together from what was already kept. Nothing here has records of its own. */

const feature = "memories";
export type Relation = "parent" | "child" | "partner";

type Relative = { id: string; name: string; born?: string; died?: string; note?: string; photos?: string[] };
const lived = ({ born, died }: Pick<Relative, "born" | "died">) => [born && (died ? born : `born ${born}`), died && (born ? `to ${died}` : `died ${died}`)].filter(Boolean).join(" ");

/** Everyone in the family tree, and who is whose parent or partner. Everyone at home sees the same tree. */
export const familyTree = guarded({ name: "see_family_tree", feature, kind: "read" }, async (context) => {
  const here = await householdPeople(context.db, context.person.household.id);
  const others = (await keptOf(context, "relative", limits().rowsPerQuery)) as unknown as Relative[];
  const known = new Set([...here, ...others].map((each) => each.id));
  const links = (await familyLinks(context)).filter((each) => known.has(each.from) && known.has(each.to));
  return [...here.map((each) => ({ id: each.id, name: each.name, dates: "", note: "", at_home: true })), ...others.map((each) => ({ id: each.id, name: each.name, dates: lived(each), note: each.note ?? "", at_home: false }))].map((each) => ({
    ...each,
    parents: links.filter((one) => one.kind === "parent_of" && one.to === each.id).map((one) => one.from),
    partners: links.filter((one) => one.kind === "partner_of" && (one.from === each.id || one.to === each.id)).map((one) => (one.from === each.id ? one.to : one.from)),
  }));
});

/** Which kind of end an id is: someone at home, or a relative who was added. */
async function endOf(context: Context, id: string): Promise<LinkEnd> {
  if ((await householdPeople(context.db, context.person.household.id)).some((each) => each.id === id)) return { person: id };
  if (!(await hasAccess(context.db, context.person, id, "see"))) throw new NotFound();
  return { thing: id };
}

async function relate(context: Context, person: string, relation: Relation, of: string) {
  if (person === of) throw new NotValid("Choose two different people.");
  const [from, to] = [await endOf(context, person), await endOf(context, of)];
  const already = await familyLinks(context);
  const parents = (id: string): string[] => already.filter((each) => each.kind === "parent_of" && each.to === id).map((each) => each.from);
  const above = (id: string, seen = new Set<string>()): Set<string> => {
    for (const each of parents(id)) if (!seen.has(each)) above(each, seen.add(each));
    return seen;
  };
  const [older, younger] = relation === "parent" ? [person, of] : [of, person];
  // Nobody is their own grandparent. A tree drawn from a circle would never end.
  if (relation !== "partner" && above(older).has(younger)) throw new NotValid("They are already the other way round in the tree.");
  await link.inside(context, relation === "partner" ? { from, kind: "partner_of", to } : relation === "parent" ? { from, kind: "parent_of", to } : { from: to, kind: "parent_of", to: from });
}

export const relatePeople = guarded(
  { name: "relate_people", feature, kind: "save" },
  async (context, { person, relation, of }: { person: string; relation: Relation; of: string }) => {
    await relate(context, person, relation, of);
    return { id: person };
  },
);

type NewRelative = { name: string; born?: string | null; died?: string | null; note?: string | null };
const make = async (context: Context, { name, ...given }: NewRelative) => {
  const details = Object.fromEntries(Object.entries(given).flatMap(([key, value]) => (value?.trim() ? [[key, value.trim()]] : [])));
  return (await creationActions.relative.make.inside(context, { name, details, share_with: [{ person: "everyone", can: "add" }] })).id;
};

export const addRelative = guarded(
  { name: "add_relative", feature, kind: "save" },
  async (context, { relation, of, ...given }: NewRelative & { relation: Relation; of: string }) => {
    const id = await make(context, given);
    await relate(context, id, relation, of);
    return { id };
  },
);

/** Keeps what someone said about their family, by name. A name nobody at home has becomes a relative, once. */
export const recordFamily = guarded(
  { name: "record_family", feature, kind: "save" },
  async (context, { relatives = [], relations }: { relatives?: NewRelative[]; relations: { name: string; is: Relation; of: string }[] }) => {
    const ids = new Map<string, string>();
    const key = (name: string) => name.trim().toLowerCase();
    for (const each of (await keptOf(context, "relative", limits().rowsPerQuery)) as unknown as Relative[]) ids.set(key(each.name), each.id);
    for (const each of await householdPeople(context.db, context.person.household.id)) ids.set(key(each.name), each.id);
    const idOf = async (given: NewRelative) => {
      if (!key(given.name)) throw new NotValid("Someone in the family needs a name.");
      if (!ids.has(key(given.name))) ids.set(key(given.name), await make(context, given));
      return ids.get(key(given.name))!;
    };
    const named = new Map<string, string>();
    for (const each of relatives) named.set(each.name.trim(), await idOf(each));
    for (const { name, is, of } of relations) {
      const [one, other] = [await idOf({ name }), await idOf({ name: of })];
      named.set(name.trim(), one).set(of.trim(), other);
      await relate(context, one, is, other);
    }
    return { people: [...named].map(([name, id]) => ({ id, name })) };
  },
);

export type Moment = { id: string; kind: "memory" | "milestone" | "date" | "treasure" | "birth"; title: string; text: string; when: string; year: number; who: string; photo: string; recording: string };
/** A year in some words, such as "summer 1974". Two digits or "long ago" stay unknown instead of being guessed. */
const yearIn = (words: string | undefined) => Number(/\b(1[5-9]\d\d|20\d\d)\b/.exec(words ?? "")?.[1] ?? 0);
const inWords = (date: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

type Kept = { id: string; name: string; text?: string; when?: string; place?: string; recording?: string; photos?: string[]; person?: string; date?: string; note?: string; description?: string; came_from?: string };

/** One line of history, oldest first. Things nobody dated come at the end, under no date. */
export const familyTimeline = guarded({ name: "see_family_timeline", feature, kind: "read" }, async (context, { person: about }: { person?: string | null }) => {
  const most = limits().rowsPerQuery;
  const [memories, milestones, treasures, relatives] = (await Promise.all([keptOf(context, "memory", most), keptOf(context, "milestone", most), keptOf(context, "object", most), keptOf(context, "relative", most)])) as unknown as [Kept[], Kept[], Kept[], Relative[]];
  const dates = await datesPast(context);
  const ids = [...memories, ...treasures].map((each) => each.id);
  const owners = ids.length ? await context.db.select({ id: things.id, owner: things.ownerId }).from(things).where(and(inArray(things.id, ids), eq(things.householdId, context.person.household.id))) : [];
  const ownerOf = new Map(owners.map((each) => [each.id, each.owner]));
  const names = await namesOf(context.db, [...owners.map((each) => each.owner), ...milestones.flatMap((each) => each.person ?? [])]);
  const row = (kind: Moment["kind"], { id, name }: { id: string; name: string }, more: Partial<Moment> & { people?: (string | undefined)[]; day?: string }) => ({
    id, kind, title: name, text: "", when: "", year: 0, who: "", photo: "", recording: "", day: "", people: [] as (string | undefined)[], ...more,
  });
  const rows = [
    ...memories.map((each) => row("memory", each, { text: each.text ?? "", when: each.when ?? "", year: yearIn(each.when), who: names.get(ownerOf.get(each.id) ?? "") ?? "", photo: each.photos?.[0] ?? "", recording: each.recording ?? "", people: [ownerOf.get(each.id)] })),
    ...milestones.filter((each) => each.date).map((each) => row("milestone", each, { text: each.note ?? "", when: inWords(each.date!), year: yearIn(each.date), day: each.date!, who: names.get(each.person ?? "") ?? "", photo: each.photos?.[0] ?? "", people: [each.person] })),
    ...treasures.map((each) => row("treasure", each, { text: [each.description, each.came_from && `From ${each.came_from}.`].filter(Boolean).join(" "), who: names.get(ownerOf.get(each.id) ?? "") ?? "", photo: each.photos?.[0] ?? "", people: [ownerOf.get(each.id)] })),
    ...relatives.filter((each) => each.born || each.note).map((each) => row("birth", each, { text: each.note ?? "", when: lived(each), year: yearIn(each.born), who: each.name, photo: each.photos?.[0] ?? "", people: [each.id] })),
    ...dates.map((each) => row(each.kind === "birthday" ? "birth" : "date", each, { text: [each.note, each.place].filter(Boolean).join(" "), when: inWords(each.date), year: yearIn(each.date), day: each.date })),
  ];
  // One person's life: what is theirs, and what says their name.
  let name = "";
  if (about) {
    name = (await householdPeople(context.db, context.person.household.id)).find((each) => each.id === about)?.name ?? relatives.find((each) => each.id === about)?.name ?? "";
    if (!name) throw new NotFound();
  }
  const says = name && new RegExp(`(^|[^\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`, "iu");
  return rows
    .filter((each) => !says || each.people.includes(about!) || says.test(`${each.title} ${each.text}`))
    .sort((a, b) => (a.year || 9999) - (b.year || 9999) || a.day.localeCompare(b.day))
    .map(({ id, kind, title, text, when, year, who, photo, recording }): Moment => ({ id, kind, title, text, when, year, who, photo, recording }));
});
