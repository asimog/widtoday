import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { env } from "@/config/env";

/** Any Postgres: the in-app one for testing, or a real server. Same tables, same queries. */
export type Database = PgDatabase<PgQueryResultHKT>;

export type Connection = {
  db: Database;
  migrate: () => Promise<void>;
  close: () => Promise<void>;
};

const migrationsFolder = path.join(process.cwd(), "drizzle");

export const isPostgresAddress = (url: string) => /^postgres(ql)?:\/\//.test(url);

/**
 * Two programs opening one in-app database folder would damage it, so the first one leaves a note
 * beside it saying which program it is.
 */
function claim(folder: string) {
  const note = `${folder.replace(/[\\/]+$/, "")}.in-use`;
  try {
    writeFileSync(note, String(process.pid), { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    const other = Number(readFileSync(note, "utf8"));
    if (other !== process.pid && isRunning(other)) {
      throw new Error("WidToday is already using this database. Stop it first, then try again.");
    }
    writeFileSync(note, String(process.pid));
  }
  return () => rmSync(note, { force: true });
}

function isRunning(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** A Postgres address, a folder for the in-app database, or "memory://". */
export async function connect(url: string): Promise<Connection> {
  if (isPostgresAddress(url)) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const pool = new Pool({ connectionString: url });
    const db = drizzle(pool);
    return { db, migrate: () => migrate(db, { migrationsFolder }), close: () => pool.end() };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  let letGo = () => {};
  if (!url.startsWith("memory://")) {
    mkdirSync(url, { recursive: true });
    letGo = claim(url);
  }
  const client = await PGlite.create(url);
  const db = drizzle(client);
  return { db, migrate: () => migrate(db, { migrationsFolder }), close: () => client.close().finally(letGo) };
}

// Kept on globalThis because the development server reloads modules, and only one
// connection may open an in-app database folder.
const shared = globalThis as { widtodayDatabase?: Promise<Connection> };

async function open(): Promise<Connection> {
  const { databaseUrl } = env();
  const connection = await connect(databaseUrl);
  // A real server's tables are changed by `npm run migrate`, before the new version starts.
  if (!isPostgresAddress(databaseUrl)) await connection.migrate();
  return connection;
}

export async function database(): Promise<Database> {
  shared.widtodayDatabase ??= open().catch((error) => {
    shared.widtodayDatabase = undefined;
    throw error;
  });
  return (await shared.widtodayDatabase).db;
}

/** Lets tests and scripts choose the connection. */
export function setConnection(connection: Connection | undefined) {
  shared.widtodayDatabase = connection && Promise.resolve(connection);
}
