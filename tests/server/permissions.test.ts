import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import { runTool, toolNamesToOpen, toolsFor, toolWork } from "@/agent/tools";
import { checksFor, gather } from "@/agent/context";
import { systemPrompt } from "@/agent/prompt";
import { features } from "@/config/features";
import { people, signIns } from "@/server/people/tables";
import { openSession, personOf } from "@/server/people";
import { guarded } from "@/server/permissions/guard";
import { approvals, featureRules, personRules, shares, things } from "@/server/permissions/tables";
import { setFeature } from "@/server/permissions/settings";
import { decide, waitingForYes } from "@/server/permissions/approvals";
import { NotFound } from "@/server/permissions/refusals";
import { checkModule } from "@/server/programs/check";
import { addItem, createList, itemsOfList, myLists, removeItem, toggleItem } from "@/server/records/lists";
import { freshHome, type TestHome } from "./home";

let home: TestHome;
beforeAll(async () => void (home = await freshHome()));
afterAll(() => home.connection.close());

const newList = (can: "see" | "add" = "add") =>
  createList(home.mother, { name: "Groceries", share_with: [{ person: home.id("Father"), can }] });

describe("who may use a list", () => {
  it("lets the owner and the people it's shared with in, and nobody else", async () => {
    const { id } = await newList();
    await addItem(home.father, { list: id, name: "Milk" });
    expect(await itemsOfList(home.mother, { list: id })).toMatchObject([{ name: "Milk", done: false }]);
    for (const other of [home.aunt, home.son, home.grandfather]) {
      await expect(itemsOfList(other, { list: id })).rejects.toThrow("not_found");
      await expect(addItem(other, { list: id, name: "Sweets" })).rejects.toThrow("not_found");
      expect((await myLists(other, {})).map((list) => list.id)).not.toContain(id);
    }
  });

  it("gives the same answer for a hidden list and one that doesn't exist", async () => {
    const { id } = await newList();
    const refusal = (list: string) => itemsOfList(home.son, { list }).catch((error: Error) => [error.name, error.message]);
    expect(await refusal(id)).toEqual(await refusal(crypto.randomUUID()));
  });

  it("lets someone who can only see it look but not change it", async () => {
    const { id } = await newList("see");
    const item = await addItem(home.mother, { list: id, name: "Milk" });
    expect(await itemsOfList(home.father, { list: id })).toHaveLength(1);
    await expect(addItem(home.father, { list: id, name: "Eggs" })).rejects.toThrow(NotFound);
    await expect(toggleItem(home.father, { id: item.id })).rejects.toThrow(NotFound);
  });

  it("stops at once when sharing is taken away", async () => {
    const { id } = await newList();
    expect(await itemsOfList(home.father, { list: id })).toEqual([]);
    await home.connection.db.delete(shares).where(eq(shares.thingId, id));
    await expect(itemsOfList(home.father, { list: id })).rejects.toThrow(NotFound);
  });

  it("never reaches another household", async () => {
    const { createHousehold, signIn } = await import("@/server/people");
    const { db } = home.connection;
    const next = await createHousehold(db, {
      name: "Next door", currency: "INR", timeZone: "Asia/Kolkata", people: [{ name: "Neighbour", role: "owner" }],
    });
    const neighbour = (await openSession(db, (await signIn(db, next.people[0]!.id, "Test")).secret))!;
    const { id } = await newList();
    await expect(itemsOfList(neighbour, { list: id })).rejects.toThrow(NotFound);
    await expect(
      createList(home.mother, { name: "X", share_with: [{ person: next.people[0]!.id, can: "add" }] }),
    ).rejects.toThrow(NotFound);
  });
});

describe("the checks before that", () => {
  it("refuses a wrong, ended or paused sign-in", async () => {
    const { db } = home.connection;
    expect(await openSession(db, "made-up")).toBeNull();
    const fresh = await freshHomeSession("Aunt");
    await db.update(signIns).set({ endedAt: new Date() }).where(eq(signIns.id, fresh.signInId));
    await expect(myLists(fresh, {})).rejects.toThrow("signed_out");

    const again = await freshHomeSession("Aunt");
    await db.update(people).set({ pausedAt: new Date() }).where(eq(people.id, home.id("Aunt")));
    await expect(myLists(again, {})).rejects.toThrow("signed_out");
    await db.update(people).set({ pausedAt: null }).where(eq(people.id, home.id("Aunt")));
  });

  it("keeps things made with a feature that's off open, but unchangeable and unoffered", async () => {
    const { db } = home.connection;
    const { id } = await newList();
    const me = (await personOf(db, home.mother))!;
    await db.insert(featureRules).values({ householdId: me.household.id, personId: home.id("Father"), feature: "lists", answer: "off" });
    expect(await itemsOfList(home.father, { list: id })).toEqual([]);
    await expect(addItem(home.father, { list: id, name: "Milk" })).rejects.toThrow(NotFound);
    const father = (await personOf(db, home.father))!;
    expect((await toolsFor(db, father, "screen")).map((tool) => tool.feature)).not.toContain("lists");
    expect(await toolNamesToOpen(db, father)).toContain("list_items");
    expect(await toolNamesToOpen(db, father)).not.toContain("add_item");
    await db.delete(featureRules);
  });

  it("follows a rule set for one person, and uses a yes only once, for exactly that", async () => {
    const { db } = home.connection;
    const person = home.id("Son");
    await setFeature(home.mother, { feature: "lists", person, answer: "on" });
    await db.insert(personRules).values({ personId: person, action: "create_list", answer: "ask" });
    await expect(createList(home.son, { name: "Toys" })).rejects.toThrow("ask_first");

    const [ask] = await waitingForYes(home.mother, {});
    expect(ask).toMatchObject({ who: "Son", what: 'make a list called "Toys"' });
    await decide(home.mother, { id: ask!.id, decision: "once" });
    await expect(createList(home.son, { name: "Games" })).rejects.toThrow("ask_first");
    expect(await createList(home.son, { name: "Toys" })).toMatchObject({ name: "Toys" });
    await expect(createList(home.son, { name: "Toys" })).rejects.toThrow("ask_first");

    await db.update(personRules).set({ answer: "no" });
    await expect(createList(home.son, { name: "Toys" })).rejects.toThrow("not_found");
    await db.delete(personRules);
    await db.delete(approvals);
  });
});

async function freshHomeSession(name: string) {
  const { signIn } = await import("@/server/people");
  const { db } = home.connection;
  return (await openSession(db, (await signIn(db, home.id(name), "Test")).secret))!;
}

describe("saving", () => {
  it("does the same press of a button once, even after the thing is gone", async () => {
    const { id } = await newList();
    const requestKey = crypto.randomUUID();
    const first = await addItem(home.mother, { list: id, name: "Milk" }, { requestKey });
    const [second, third] = await Promise.all([
      addItem(home.mother, { list: id, name: "Milk" }, { requestKey }),
      addItem(home.mother, { list: id, name: "Milk" }, { requestKey }),
    ]);
    expect([second, third]).toEqual([first, first]);
    expect(await itemsOfList(home.mother, { list: id })).toHaveLength(1);

    const removal = { requestKey: crypto.randomUUID(), basedOn: { [first.id]: 1 } };
    await removeItem(home.mother, { id: first.id }, removal);
    expect(await removeItem(home.mother, { id: first.id }, removal)).toEqual({ id: first.id });
  });

  it("refuses a save based on an older version and says what the version is now", async () => {
    const { id } = await newList();
    const item = await addItem(home.mother, { list: id, name: "Milk" });
    await toggleItem(home.father, { id: item.id }, { basedOn: { [item.id]: 1 } });
    await expect(toggleItem(home.mother, { id: item.id }, { basedOn: { [item.id]: 1 } })).rejects.toMatchObject({
      message: "out_of_date",
      current: { [item.id]: 2 },
    });
    // A screen that doesn't say what it was based on is refused too.
    await expect(toggleItem(home.mother, { id: item.id }, { basedOn: {} })).rejects.toThrow("out_of_date");
    expect(await itemsOfList(home.mother, { list: id })).toMatchObject([{ done: true, version: 2 }]);
  });

  it("leaves nothing behind when a save fails halfway", async () => {
    const before = (await home.connection.db.select().from(things)).length;
    await expect(
      createList(home.mother, { name: "X", share_with: [{ person: crypto.randomUUID(), can: "add" }] }),
    ).rejects.toThrow(NotFound);
    expect(await home.connection.db.select().from(things)).toHaveLength(before);
  });
});

describe("a private feature", () => {
  // Made up here, because the real private tools have no screens yet. Without one that works for the
  // Owner, showing that a child can't see it would prove nothing.
  const tool = {
    name: "sealed_envelope",
    description: "Reads the sealed envelope.",
    feature: "envelope",
    kind: "read" as const,
    usedBy: "screen" as const,
    input: z.object({}),
    output: z.object({ rows: z.array(z.object({ id: z.string() })) }),
  };
  const roles = ["owner", "owner_delegate"] as const;
  const action = { name: "see_envelope", feature: "envelope", kind: "read" as const, roles };

  beforeAll(() => {
    const read = guarded(action, async () => ({ rows: [{ id: "letter" }] }));
    features.push({ group: "private", id: "envelope", name: "Sealed envelope", onlyFor: roles, privateWords: ["envelope"] });
    toolWork.push({ tool, action, run: (session, input, call) => read(session, input, call) });
  });
  afterAll(() => {
    features.pop();
    toolWork.pop();
  });

  it("works for the Owner and OwnerDelegate", async () => {
    for (const session of [home.mother, home.father]) {
      expect((await runTool(session, "screen", "sealed_envelope", {})).result).toEqual({ rows: [{ id: "letter" }] });
      expect(systemPrompt((await gather(session)).screenTools)).toContain("sealed_envelope");
    }
  });

  it("leaves no trace for anyone else", async () => {
    const { db } = home.connection;
    for (const session of [home.son, home.aunt, home.grandfather]) {
      const person = (await personOf(db, session))!;
      const given = await gather(session);
      const everything = JSON.stringify([
        given,
        systemPrompt(given.screenTools),
        await toolNamesToOpen(db, person),
        await toolsFor(db, person, "agent"),
      ]);
      expect(everything).not.toMatch(/envelope/i);

      const refusal = (name: string) => runTool(session, "screen", name, {}).catch((error: Error) => [error.name, error.message]);
      expect(await refusal("sealed_envelope")).toEqual(await refusal("no_such_tool"));

      const checks = await checksFor(session, given.screenTools);
      const source = `root = Panel("Look", [t])\nq = Query("sealed_envelope", {}, {rows: []})\nt = Stat("How many", @Count(q.rows))`;
      expect((await checkModule(source, checks)).program).toBeNull();
      const words = `root = Panel("The sealed envelope", [t])\n$a = 1\nt = Slider("Try", $a, 0, 10)`;
      expect((await checkModule(words, checks)).program).toBeNull();
    }
  });
});
