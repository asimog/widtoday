import { getTableColumns, getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { RUNS_HOUSEHOLD } from "@/server/people/manage";
import { database, type Database } from "@/server/platform/database";
import { files as store } from "@/server/platform/files";
import { canEncrypt, decrypt, encrypt } from "@/server/platform/secrets";
import { guarded } from "@/server/permissions/guard";
import { NotValid } from "@/server/permissions/refusals";
import * as all from "./all-tables";

/**
 * A copy of the whole home: every record and every file, one sealed line at a time. It is encrypted
 * with DATA_KEY, so whoever saves it can't read what other people keep private, and it can only be
 * restored by a home that has the same key.
 */
export const tables = (Object.values(all) as unknown[]).filter((each): each is PgTable => is(each, PgTable));
const FORMAT = 1;
const line = (value: unknown) => `${Buffer.from(encrypt(Buffer.from(JSON.stringify(value)))).toString("base64")}\n`;

/** Says whether a backup may be made, and notes that it was. The copy itself is made by `backupLines`. */
export const startBackup = guarded(
  { name: "back_up", feature: "household", kind: "save", roles: RUNS_HOUSEHOLD },
  async ({ person }) => {
    // It would hold every visitor's copy.
    if (person.household.sample) throw new NotValid("The sample family can't be backed up.");
    if (!canEncrypt()) throw new NotValid("A backup can't be made safely yet. DATA_KEY needs to be set first.");
    return { household: person.household.id, at: new Date().toISOString() };
  },
);

export async function* backupLines(): AsyncGenerator<string> {
  const db = await database();
  yield line({ widtoday: FORMAT, at: new Date().toISOString() });
  for (const table of tables) {
    const name = getTableName(table);
    for (let offset = 0; ; offset += 500) {
      const { rows } = (await db.execute(sql`select to_jsonb(t) as row from ${table} t order by t.ctid limit 500 offset ${offset}`)) as unknown as { rows: { row: unknown }[] };
      if (rows.length) yield line({ table: name, rows: rows.map((each) => each.row) });
      if (rows.length < 500) break;
    }
  }
  const { rows: kept } = (await db.execute(
    sql`select id, household_id, preview_bytes, type, preview_type, kind from files where state = 'ready'`,
  )) as unknown as { rows: { id: string; household_id: string; preview_bytes: number; type: string; preview_type: string | null; kind: string }[] };
  for (const file of kept) {
    for (const part of ["file", ...(file.preview_bytes ? ["preview"] : [])]) {
      const key = `${file.household_id}/${file.id}/${part}`;
      const found = await store().read(key);
      if (!found) continue;
      const bytes = Buffer.from(await new Response(found.body).arrayBuffer());
      const type = file.kind === "document" ? "application/octet-stream" : part === "file" ? file.type : file.preview_type!;
      yield line({ file: key, type, bytes: bytes.toString("base64") });
    }
  }
  yield line({ end: true });
}

const known = new Map<string, string[]>();
/** The columns that are stored, leaving out any the database works out for itself. */
export async function plainColumns(db: Database, table: string) {
  if (!known.has(table)) {
    const { rows } = (await db.execute(
      sql`select column_name as name from information_schema.columns where table_schema = 'public' and table_name = ${table} and is_generated = 'NEVER'`,
    )) as unknown as { rows: { name: string }[] };
    known.set(table, rows.map((each) => each.name));
  }
  return known.get(table)!;
}

/** Puts a backup into an empty home. It refuses to touch one that already has people in it. */
export async function restore(db: Database, lines: AsyncIterable<string>) {
  const [{ count } = { count: 0 }] = ((await db.execute(sql`select count(*)::int as count from households`)) as unknown as { rows: { count: number }[] }).rows;
  if (count) throw new Error("This home already has people in it. Restore into an empty one.");
  let ended = false;
  let records = 0;
  let files = 0;
  const pictures: { file: string; type: string; bytes: string }[] = [];
  await db.transaction(async (tx) => {
    // Rows can point to each other in either direction, so the checks wait until everything is in.
    const waiting: { name: string; row: Record<string, unknown> }[] = [];
    for await (const each of lines) {
      if (!each.trim()) continue;
      const value = JSON.parse(Buffer.from(decrypt(Buffer.from(each.trim(), "base64"))).toString("utf8"));
      if (value.end) ended = true;
      else if (value.table) waiting.push(...value.rows.map((row: Record<string, unknown>) => ({ name: value.table, row })));
      else if (value.file) pictures.push(value);
      else if (value.widtoday !== FORMAT) throw new Error("This backup was made in a way that isn't known.");
    }
    if (!ended) throw new Error("This backup was cut off before it finished, so nothing was restored.");
    let left = waiting;
    while (left.length) {
      const next: typeof left = [];
      for (const { name, row } of left) {
        const table = tables.find((each) => getTableName(each) === name);
        if (!table) throw new Error(`This backup has "${name}", which this version doesn't know.`);
        try {
          const columns = sql.raw((await plainColumns(tx, name)).map((each) => `"${each}"`).join(", "));
          await tx.transaction((inner) =>
            inner.execute(sql`insert into ${table} (${columns}) select ${columns} from jsonb_populate_record(null::${table}, ${JSON.stringify(row)}::jsonb)`),
          );
          records++;
        } catch (error) {
          const code = (error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code;
          // It points to a row that isn't in yet. Try again after the others.
          if (code !== "23503") throw error;
          next.push({ name, row });
        }
      }
      if (next.length === left.length) throw new Error("Some records in this backup point to others that are missing.");
      left = next;
    }
  });
  for (const { file, type, bytes } of pictures) {
    await store().put(file, Buffer.from(bytes, "base64"), type);
    files++;
  }
  return { records, files };
}

/** Every table, for a test that none was forgotten. */
export const backedUp = () => tables.map((table) => ({ name: getTableName(table), columns: Object.keys(getTableColumns(table)).length }));
