import { randomUUID } from "node:crypto";
import { and, asc, eq, gte, isNull, sql, type SQL } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { env } from "@/config/env";
import { limits } from "@/config/limits";
import { plainColumns, tables } from "@/server/backup";
import { removeMadeFor } from "@/server/made";
import { logFailure } from "@/server/log";
import { signIn } from "@/server/people";
import { signedInAs } from "@/server/people/manage";
import { households, people } from "@/server/people/households";
import { guarded } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { database, type Database } from "@/server/platform/database";
import { files as store } from "@/server/platform/files";
import { seal, unseal } from "@/server/platform/secrets";
import { addDays } from "@/shared/repeat";
import { realHouseholds, SAMPLE_BESIDE_REAL } from "./apart";

/**
 * An install that shows a made-up family gives every visitor a copy of their own. None of this runs
 * unless SAMPLE_FAMILY is on and a family was loaded as the starting one, so a real home never has it.
 */

type Row = Record<string, unknown>;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const DAY = /(?<![\d-])\d{4}-\d{2}-\d{2}(?!\d)/g;

/** Which rows of a table belong to one household: directly, or through what they point to. */
function belongs(table: PgTable, household: string, seen: string[] = []): SQL | null {
  const { name, columns, foreignKeys } = getTableConfig(table);
  if (name === "households") return sql`id = ${household}`;
  if (columns.some((column) => column.name === "household_id")) return sql`household_id = ${household}`;
  for (const key of foreignKeys) {
    const { columns: from, foreignColumns: to, foreignTable } = key.reference();
    const parent = getTableConfig(foreignTable);
    if (from.length !== 1 || !from[0]!.notNull || parent.name === name || seen.includes(parent.name)) continue;
    const inside = belongs(foreignTable, household, [...seen, name]);
    if (inside) return sql`${sql.identifier(from[0]!.name)} in (select ${sql.identifier(to[0]!.name)} from ${foreignTable} where ${inside})`;
  }
  return null;
}
/** Tables that belong to no home, such as facts. A test names them, so a new one can't be missed. */
export const sharedTables = () => tables.filter((table) => !belongs(table, "")).map((table) => getTableConfig(table).name);

/** Ways in belong to the family that was loaded, not to a copy. Files from a service are made again. */
const NOT_COPIED = ["sign_ins", "invitations", "saved_requests", "made_files"];

async function read(db: Database, household: string) {
  const found: { table: PgTable; name: string; rows: Row[] }[] = [];
  for (const table of tables) {
    const { name } = getTableConfig(table);
    const mine = belongs(table, household);
    if (NOT_COPIED.includes(name) || !mine) continue;
    const { rows } = (await db.execute(sql`select to_jsonb(t) as row from ${table} t where ${mine}`)) as unknown as { rows: { row: Row }[] };
    if (rows.length) found.push({ table, name, rows: rows.map((each) => each.row) });
  }
  return found;
}

/** Runs the same thing for each table, and again for those that were waiting for another table. */
async function inAnyOrder<T>(db: Database, all: T[], run: (db: Database, each: T) => Promise<unknown>) {
  let left = all;
  while (left.length) {
    const next: T[] = [];
    for (const each of left) {
      try {
        await db.transaction((inner) => run(inner, each));
      } catch (error) {
        const code = (error as { code?: string }).code ?? (error as { cause?: { code?: string } }).cause?.code;
        if (code !== "23503") throw error;
        next.push(each);
      }
    }
    if (next.length === left.length) throw new Error("Some records of the sample family point to each other in a circle.");
    left = next;
  }
}

/** Copies the starting family. Every id is new, and days move on, so "tomorrow" is still tomorrow. */
async function copyFamily(db: Database) {
  const [start] = await db.select().from(households).where(eq(households.sample, "start")).orderBy(asc(households.createdAt)).limit(1);
  if (!start) throw new NotFound();
  await db.execute(sql`select pg_advisory_xact_lock(hashtext('widtoday-sample'))`);
  const [{ count } = { count: 0 }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(households)
    .where(and(eq(households.sample, "copy"), gte(households.createdAt, sql`now() - interval '1 day'`)));
  if (count >= limits().sampleCopiesPerDay) throw new NotValid("Too many people are looking at the sample family today. Please come back tomorrow.");

  const ids = new Map<string, string>();
  const on = (at: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: start.timeZone }).format(at);
  const passed = Math.round((Date.parse(on(new Date())) - Date.parse(on(start.createdAt))) / 86_400_000);
  const recent = start.createdAt.getFullYear() - 1;
  const moved = (text: string) =>
    text
      .replace(UUID, (id) => ids.get(id) ?? (ids.set(id, randomUUID()), ids.get(id)!))
      // Long ago stays as it was.
      .replace(DAY, (day) => (passed && Number(day.slice(0, 4)) >= recent ? addDays(day, passed) : day));
  const change = (value: unknown, name = ""): unknown => {
    if (typeof value === "string") {
      if (name === "sealed") return seal(change(unseal(value)));
      // Two people's ids in order, so each pair has one chat.
      return name === "pair" ? moved(value).split(" ").sort().join(" ") : moved(value);
    }
    if (Array.isArray(value)) return value.map((each) => change(each));
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, each]) => [moved(key), change(each, key)]));
    return value;
  };

  const found = await read(db, start.id);
  const copies = found.map(({ table, name, rows }) => ({ table, name, rows: rows.map((row) => change(row) as Row) }));
  for (const { name, rows } of copies) if (name === "households") Object.assign(rows[0]!, { sample: "copy", created_at: new Date().toISOString() });
  await inAnyOrder(db, copies, async (inner, { table, name, rows }) => {
    const columns = sql.raw((await plainColumns(inner, name)).map((each) => `"${each}"`).join(", "));
    await inner.execute(sql`insert into ${table} (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, ${JSON.stringify(rows)}::jsonb)`);
  });
  const household = ids.get(start.id)!;
  const pictures = (found.find((each) => each.name === "files")?.rows ?? []) as { id: string; type: string; preview_type: string | null; preview_bytes: number }[];
  return {
    household,
    /** After the records are in, so a failure here leaves a home with a missing picture and not a broken one. */
    copyFiles: () =>
      Promise.all(
        pictures.flatMap((file) =>
          [{ part: "file", type: file.type }, ...(file.preview_bytes ? [{ part: "preview", type: file.preview_type! }] : [])].map(async ({ part, type }) => {
            const kept = await store().read(`${start.id}/${file.id}/${part}`);
            if (kept) await store().put(`${household}/${ids.get(file.id)}/${part}`, new Uint8Array(await new Response(kept.body).arrayBuffer()), type);
          }),
        ),
      ),
  };
}

/** Takes a visitor's copy away for good. It can only ever remove a copy. */
async function removeCopy(db: Database, household: string) {
  if ((await db.select({ sample: households.sample }).from(households).where(eq(households.id, household)))[0]?.sample === "copy") await removeMadeFor(db, household);
  const pictures = await db.transaction(async (tx) => {
    const [copy] = await tx.select({ id: households.id }).from(households).where(and(eq(households.id, household), eq(households.sample, "copy"))).for("update");
    if (!copy) return [];
    const { rows } = (await tx.execute(sql`select id, preview_bytes from files where household_id = ${household}`)) as unknown as { rows: { id: string; preview_bytes: number }[] };
    const theirs = tables.flatMap((table) => ({ table, where: belongs(table, household) })).filter((each) => each.where);
    await inAnyOrder(tx, theirs.reverse(), (inner, { table, where }) => inner.execute(sql`delete from ${table} where ${where}`));
    return rows;
  });
  for (const file of pictures) {
    await store().remove(`${household}/${file.id}/file`);
    if (file.preview_bytes) await store().remove(`${household}/${file.id}/preview`);
  }
}

/** Whether this install shows the made-up family, and one is loaded. */
export async function showsSample() {
  if (!env().sampleFamily) return false;
  if ((await realHouseholds(await database())) > 0) {
    logFailure("Showing the sample family", new Error(SAMPLE_BESIDE_REAL));
    return false;
  }
  const [start] = await (await database()).select({ id: households.id }).from(households).where(eq(households.sample, "start")).limit(1);
  return Boolean(start);
}

/** Gives a visitor their own copy and signs them in as its Owner, or as the person with this name. */
export async function enterSample(device: string, as?: string) {
  if (!(await showsSample())) throw new NotFound();
  const db = await database();
  const { household, copyFiles } = await db.transaction(copyFamily);
  await copyFiles();
  const here = await db.select().from(people).where(eq(people.householdId, household));
  const person = here.find((each) => each.name === as) ?? here.find((each) => each.role === "owner")!;
  return signIn(db, person.id, device);
}

/** The faces above the screen. Null in a real family's home. */
export const sampleFaces = guarded({ name: "see_sample_faces", feature: "household", kind: "read" }, async ({ db, person }) => {
  if (!env().sampleFamily || person.household.sample !== "copy") return null;
  const here = await db
    .select({ id: people.id, name: people.name, role: people.role })
    .from(people)
    .where(and(eq(people.householdId, person.household.id), isNull(people.pausedAt), isNull(people.removedAt)))
    .orderBy(asc(people.createdAt), asc(people.name));
  const order = ["owner", "owner_delegate", "adult", "child", "grandparent"];
  return here.sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role)).map((each) => ({ ...each, me: each.id === person.id }));
});

/** Looks at the home as someone else in it, with that person's real permissions. */
export const switchFace = guarded({ name: "switch_face", feature: "household", kind: "save" }, async (context, { person: to }: { person: string }) => {
  if (!env().sampleFamily || context.person.household.sample !== "copy") throw new NotFound();
  await signedInAs(context, to);
  return {};
});

/** Throws this copy away and starts a new one, as the same person. */
export const leaveCopy = guarded({ name: "leave_sample", feature: "household", kind: "read" }, async ({ person }) => {
  if (!env().sampleFamily || person.household.sample !== "copy") throw new NotFound();
  return { name: person.name, remove: () => database().then((db) => removeCopy(db, person.household.id)) };
});

/** Part of the daily tidy: copies nobody has opened for a while. */
export async function tidySample() {
  const db = await database();
  const days = limits().sampleCopyDays;
  const { rows } = (await db.execute(sql`
    select h.id from households h where h.sample = 'copy' and h.created_at < now() - make_interval(days => ${days})
    and not exists (select 1 from sign_ins s join people p on p.id = s.person_id where p.household_id = h.id and s.last_used_at > now() - make_interval(days => ${days}))
    limit 200`)) as unknown as { rows: { id: string }[] };
  let failed = 0;
  for (const { id } of rows) await removeCopy(db, id).catch((error) => (failed++, logFailure("Removing a copy of the sample family", error)));
  return { removed: rows.length - failed, failed };
}
