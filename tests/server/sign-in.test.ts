import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openSession } from "@/server/people";
import { needsSetUp, setMyLogin, setUpHome, signInWithPassword } from "@/server/people/passwords";
import { myProfile, setMyName, setMyPhoto } from "@/server/people/profile";
import type { Connection } from "@/server/platform/database";
import { setConnection } from "@/server/platform/database";
import { emptyDatabase, freshHome, type TestHome } from "./home";

const owner = { name: "Asha", username: "Asha", password: "a long secret", currency: "INR", timeZone: "Asia/Kolkata" };

describe("setting up a new install", () => {
  let connection: Connection;
  beforeAll(async () => {
    connection = await emptyDatabase();
    setConnection(connection);
  });
  afterAll(() => connection.close());

  it("lets the first person set up the home as its Owner, and signs them in", async () => {
    expect(await needsSetUp(connection.db)).toBe(true);
    const signedIn = await setUpHome(connection.db, owner, "Laptop");
    const session = await openSession(connection.db, signedIn.secret);
    expect(session).not.toBeNull();
    expect(await needsSetUp(connection.db)).toBe(false);
  });

  it("refuses a second setup once a home exists", async () => {
    await expect(setUpHome(connection.db, { ...owner, username: "someone" }, "Laptop")).rejects.toThrow("already set up");
  });

  it("signs in with the username in any case, and never says which part was wrong", async () => {
    expect(await signInWithPassword(connection.db, { username: " ASHA ", password: owner.password }, "Phone")).toHaveProperty("secret");
    await expect(signInWithPassword(connection.db, { username: "asha", password: "wrong one!" }, "Phone")).rejects.toThrow("don't match");
    await expect(signInWithPassword(connection.db, { username: "nobody", password: owner.password }, "Phone")).rejects.toThrow("don't match");
  });

  it("stops guessing after five wrong tries", async () => {
    for (let tries = 0; tries < 4; tries++) await expect(signInWithPassword(connection.db, { username: "asha", password: "guess it" }, "Phone")).rejects.toThrow();
    await expect(signInWithPassword(connection.db, { username: "asha", password: owner.password }, "Phone")).rejects.toThrow("Too many tries");
  });

  it("refuses a short password or a username with spaces", async () => {
    const fresh = await emptyDatabase();
    await expect(setUpHome(fresh.db, { ...owner, password: "short" }, "Laptop")).rejects.toThrow("8 characters");
    await expect(setUpHome(fresh.db, { ...owner, username: "two words" }, "Laptop")).rejects.toThrow("username");
    await fresh.close();
  });
});

describe("a person's own profile", () => {
  let home: TestHome;
  beforeAll(async () => void (home = await freshHome()));
  afterAll(() => home.connection.close());

  it("lets someone choose a username nobody else has, and sign in with it", async () => {
    await setMyLogin(home.son, { username: "son", password: "my own secret" });
    await expect(setMyLogin(home.father, { username: "SON", password: "another secret" })).rejects.toThrow("already has that username");
    expect(await signInWithPassword(home.connection.db, { username: "son", password: "my own secret" }, "Tablet")).toHaveProperty("secret");
    expect(await myProfile(home.son, {})).toMatchObject({ name: "Son", username: "son", photo: null });
  });

  it("changes the name everyone sees, and refuses a photo that isn't theirs", async () => {
    await setMyName(home.aunt, { name: "  Auntie  " });
    expect(await myProfile(home.aunt, {})).toMatchObject({ name: "Auntie" });
    await expect(setMyName(home.aunt, { name: "   " })).rejects.toThrow("Write a name");
    await expect(setMyPhoto(home.aunt, { photo: crypto.randomUUID() })).rejects.toThrow("can't be used");
    expect(await setMyPhoto(home.aunt, { photo: null })).toEqual({ photo: null });
  });
});
