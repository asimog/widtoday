import { connect, setConnection, type Connection } from "@/server/platform/database";
import { createHousehold, openSession, signIn, type Session } from "@/server/people";

/** A fresh database with one made-up household. Each person gets a real sign-in. */
export async function freshHome() {
  const connection: Connection = await connect(process.env.TEST_DATABASE_URL ?? "memory://");
  await connection.migrate();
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
