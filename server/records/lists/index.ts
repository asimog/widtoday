import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import type { Database } from "@/server/platform/database";
import { createThing, guarded } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import type { Share } from "@/server/permissions/sharing";
import { index } from "@/server/search/entries";
import { listItems, lists } from "./tables";

const listOfItem = async (id: string, db: Database) => {
  const [item] = await db
    .select({ list: listItems.listId })
    .from(listItems)
    .where(and(eq(listItems.id, id), isNull(listItems.deletedAt)));
  return item ? { id: item.list, access: "add" as const } : null;
};

function nameFrom(given: string) {
  const name = given.trim();
  if (!name) throw new NotValid("Type something first.");
  return name;
}

export const myLists = guarded(
  { name: "see_lists", feature: "lists", kind: "read" },
  ({ db, mayUse }) =>
    db
      .select({ id: lists.id, name: lists.name })
      .from(lists)
      .where(mayUse(lists.id, "see"))
      .orderBy(asc(lists.name))
      .limit(limits().rowsPerQuery),
);

export const createList = guarded(
  {
    name: "create_list",
    feature: "lists",
    kind: "save",
    begins: {
      what: (input: { name: string; share_with?: Share[] }) => `make a list called "${input.name}"`,
      affects: (input) => (input.share_with ?? []).map((share) => share.person),
    },
  },
  async (context, input) => {
    const name = nameFrom(input.name);
    const id = await createThing(context, "list", input.share_with);
    await context.db.insert(lists).values({ id, name });
    await index(context, { id, kind: "list", title: input.name.trim() });
    return { id, name };
  },
);

export const itemsOfList = guarded(
  {
    name: "see_list",
    feature: "lists",
    kind: "read",
    touches: async (input: { list: string }) => ({ id: input.list, access: "see" }),
  },
  ({ db }, { list }) =>
    db
      .select({ id: listItems.id, name: listItems.name, done: listItems.done, version: listItems.version })
      .from(listItems)
      .where(and(eq(listItems.listId, list), isNull(listItems.deletedAt)))
      .orderBy(asc(listItems.createdAt), asc(listItems.id))
      .limit(limits().rowsPerQuery),
);

export const addItem = guarded(
  {
    name: "add_to_list",
    feature: "lists",
    kind: "save",
    touches: async (input: { list: string; name: string }) => ({ id: input.list, access: "add" }),
  },
  async ({ db, person }, input) => {
    const [item] = await db
      .insert(listItems)
      .values({ listId: input.list, name: nameFrom(input.name), addedBy: person.id })
      .returning({ id: listItems.id, version: listItems.version });
    return item!;
  },
);

/** Loads one item for a change, locked until the save ends. */
async function itemToChange(db: Database, id: string) {
  const [item] = await db.select().from(listItems).where(eq(listItems.id, id)).for("update");
  if (!item || item.deletedAt) throw new NotFound();
  return item;
}

const changed = { version: sql`${listItems.version} + 1`, changedAt: sql`now()` };

export const toggleItem = guarded(
  {
    name: "tick_list_item",
    feature: "lists",
    kind: "save",
    touches: (input: { id: string }, db) => listOfItem(input.id, db),
  },
  async ({ db, expectVersion }, { id }) => {
    const item = await itemToChange(db, id);
    expectVersion(id, item.version);
    const [saved] = await db
      .update(listItems)
      .set({ done: !item.done, ...changed })
      .where(eq(listItems.id, id))
      .returning({ id: listItems.id, done: listItems.done, version: listItems.version });
    return saved!;
  },
);

export const removeItem = guarded(
  {
    name: "remove_list_item",
    feature: "lists",
    kind: "save",
    touches: (input: { id: string }, db) => listOfItem(input.id, db),
  },
  async ({ db, expectVersion }, { id }) => {
    const item = await itemToChange(db, id);
    expectVersion(id, item.version);
    await db.update(listItems).set({ deletedAt: new Date(), ...changed }).where(eq(listItems.id, id));
    return { id };
  },
);
