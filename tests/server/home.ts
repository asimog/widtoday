import { randomBytes } from "node:crypto";
import { Client } from "pg";
import { connect, setConnection, type Connection } from "@/server/platform/database";
import { createHousehold, openSession, signIn, type Session } from "@/server/people";

/**
 * A new, empty database with the tables in it. In memory by default. With TEST_DATABASE_URL it makes
 * a new one on that Postgres server for each test file, and takes it away afterwards.
 */
export async function emptyDatabase(): Promise<Connection> {
  const server = process.env.TEST_DATABASE_URL;
  if (!server) {
    const connection = await connect("memory://");
    await connection.migrate();
    return connection;
  }
  const name = `widtoday_test_${randomBytes(6).toString("hex")}`;
  const onServer = async (statement: string) => {
    const client = new Client({ connectionString: server });
    await client.connect();
    await client.query(statement).finally(() => client.end());
  };
  await onServer(`create database ${name}`);
  const address = new URL(server);
  address.pathname = `/${name}`;
  const connection = await connect(address.href);
  await connection.migrate();
  return { ...connection, close: () => connection.close().then(() => onServer(`drop database ${name}`)) };
}

/** A fresh database with one made-up household. Each person gets a real sign-in. */
export async function freshHome() {
  const connection = await emptyDatabase();
  setConnection(connection);
  const home = await createHousehold(connection.db, {
    name: "Test home",
    currency: "INR",
    timeZone: "Asia/Kolkata",
    people: [
      { name: "Mother", role: "owner" },
      { name: "Father", role: "owner_delegate" },
      { name: "Aunt", role: "adult" },
      { name: "Son", role: "child" },
      { name: "Grandfather", role: "grandparent" },
    ],
  });
  const session = async (name: string): Promise<Session> => {
    const person = home.people.find((each) => each.name === name)!;
    const { secret } = await signIn(connection.db, person.id, "Test");
    return (await openSession(connection.db, secret))!;
  };
  const [mother, father, aunt, son, grandfather] = await Promise.all(
    ["Mother", "Father", "Aunt", "Son", "Grandfather"].map(session),
  );
  const id = (name: string) => home.people.find((each) => each.name === name)!.id;
  return { connection, id, mother: mother!, father: father!, aunt: aunt!, son: son!, grandfather: grandfather! };
}

export type TestHome = Awaited<ReturnType<typeof freshHome>>;
