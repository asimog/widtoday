import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { features } from "@/config/features";
import { openSession, type Session } from "@/server/people";
import { join, ownerLink, whoseLink } from "@/server/people/join";
import {
  addPerson,
  everyone,
  knowNewDevices,
  makeLink,
  myDevices,
  newDevices,
  setStanding,
  signOutDevice,
} from "@/server/people/manage";
import { invitations, people } from "@/server/people/tables";
import { decide, giveBackYes, myAsks, seenAnswer, waitingForYes } from "@/server/permissions/approvals";
import { seeActivity, seeFeatures, setFeature } from "@/server/permissions/settings";
import { activity, approvals, featureRules } from "@/server/permissions/tables";
import { createList, itemsOfList, myLists, addItem } from "@/server/records/lists";
import { createTracker } from "@/server/records/trackers";
import { emptyDatabase, freshHome, type TestHome } from "./home";

let home: TestHome;
beforeAll(async () => void (home = await freshHome()));
afterAll(() => home.connection.close());

const db = () => home.connection.db;
const enter = async (code: string, device = "Phone"): Promise<Session | null> => {
  const signedIn = await join(db(), code, device);
  return signedIn && openSession(db(), signedIn.secret);
};
const others = () => [home.aunt, home.son, home.grandfather];
const refused = (work: Promise<unknown>) => expect(work).rejects.toThrow("not_found");

describe("a link", () => {
  it("shows whose it is without being used up, then works exactly once", async () => {
    const { code } = await makeLink(home.mother, { person: home.id("Aunt") });
    expect(await whoseLink(db(), code)).toEqual({ name: "Aunt" });
    expect(await whoseLink(db(), code)).toEqual({ name: "Aunt" });
    const tries = await Promise.all([enter(code), enter(code), enter(code)]);
    expect(tries.filter(Boolean)).toHaveLength(1);
    expect(await whoseLink(db(), code)).toBeNull();
  });

  it("stops working when it runs out, or when a newer one is made", async () => {
    const older = await makeLink(home.mother, { person: home.id("Aunt") });
    const newer = await makeLink(home.mother, { person: home.id("Aunt") });
    expect(await enter(older.code)).toBeNull();
    await db().update(invitations).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await enter(newer.code)).toBeNull();
    expect(await enter("made-up")).toBeNull();
  });

  it("is never kept in a form that could be used", async () => {
    const { code } = await makeLink(home.aunt, { person: home.id("Aunt") });
    expect(JSON.stringify(await db().select().from(invitations))).not.toContain(code);
  });

  it("can be made for yourself by anyone, but for others only by the people who run the home", async () => {
    for (const person of others()) await refused(makeLink(person, { person: home.id("Father") }));
    for (const [session, name] of [[home.son, "Son"], [home.father, "Father"], [home.mother, "Mother"]] as const) {
      expect((await makeLink(session, { person: home.id(name) })).code).toBeTruthy();
    }
    expect((await makeLink(home.father, { person: home.id("Son") })).code).toBeTruthy();
  });

  it("can never be made for the Owner by someone else", async () => {
    await refused(makeLink(home.father, { person: home.id("Mother") }));
  });

  it("ends the sign-in this device had before", async () => {
    const first = (await join(db(), (await makeLink(home.mother, { person: home.id("Aunt") })).code, "Tablet"))!;
    const second = await join(db(), (await makeLink(home.mother, { person: home.id("Son") })).code, "Tablet", first.secret);
    expect(second).not.toBeNull();
    expect(await openSession(db(), first.secret)).toBeNull();
  });
});

describe("devices", () => {
  it("are told about when someone else comes in as you", async () => {
    await knowNewDevices(home.grandfather, {});
    const { code } = await makeLink(home.mother, { person: home.id("Grandfather") });
    const sneaky = (await enter(code, "Mother's phone"))!;
    expect(await newDevices(home.grandfather, {})).toMatchObject([{ device: "Mother's phone" }]);
    // The new device can't hide the notice from the person it belongs to.
    await knowNewDevices(sneaky, {});
    const told = await newDevices(home.grandfather, {});
    expect(told).toMatchObject([{ device: "Mother's phone" }]);
    await signOutDevice(home.grandfather, { id: told[0]!.id });
    await expect(myLists(sneaky, {})).rejects.toThrow("signed_out");
    expect(await newDevices(home.grandfather, {})).toEqual([]);
  });

  it("can only be seen and signed out by the person they belong to", async () => {
    const [mine] = await myDevices(home.son, {});
    await refused(signOutDevice(home.mother, { id: mine!.id }));
    expect((await myDevices(home.mother, {})).map((each) => each.id)).not.toContain(mine!.id);
    expect((await myDevices(home.son, {})).filter((each) => each.thisOne)).toHaveLength(1);
  });
});

describe("running the household", () => {
  it("is only for the Owner and OwnerDelegate", async () => {
    for (const person of others()) {
      await refused(everyone(person, {}));
      await refused(addPerson(person, { name: "Friend", role: "adult" }));
      await refused(setStanding(person, { person: home.id("Grandfather"), standing: "removed" }));
      await refused(seeFeatures(person, {}));
      await refused(setFeature(person, { feature: "lists", person: null, answer: "off" }));
      await refused(seeActivity(person, {}));
      await refused(waitingForYes(person, {}));
      await refused(decide(person, { id: crypto.randomUUID(), decision: "always" }));
    }
    for (const person of [home.mother, home.father]) expect(await everyone(person, {})).toHaveLength(5);
  });

  it("can't pause, remove or limit the Owner", async () => {
    const owner = home.id("Mother");
    for (const standing of ["paused", "removed"] as const) await refused(setStanding(home.father, { person: owner, standing }));
    await refused(setFeature(home.father, { feature: "lists", person: owner, answer: "off" }));
    await refused(setStanding(home.mother, { person: owner, standing: "removed" }));
  });

  it("has one Owner and one OwnerDelegate", async () => {
    await expect(addPerson(home.mother, { name: "Friend", role: "owner_delegate" })).rejects.toThrow("already helps run");
  });

  it("pausing ends every sign-in and link at once, keeps what they made, and can be undone", async () => {
    const list = await createList(home.aunt, { name: "Aunt's films", share_with: [{ person: home.id("Mother"), can: "see" }] });
    await addItem(home.aunt, { list: list.id, name: "Pather Panchali" });
    const { code } = await makeLink(home.aunt, { person: home.id("Aunt") });
    await setStanding(home.father, { person: home.id("Aunt"), standing: "paused" });
    await expect(myLists(home.aunt, {})).rejects.toThrow("signed_out");
    expect(await enter(code)).toBeNull();
    await expect(makeLink(home.mother, { person: home.id("Aunt") })).rejects.toThrow("Let Aunt back in first");
    expect(await itemsOfList(home.mother, { list: list.id })).toHaveLength(1);

    await setStanding(home.father, { person: home.id("Aunt"), standing: "here" });
    await expect(myLists(home.aunt, {})).rejects.toThrow("signed_out");
    home.aunt = (await enter((await makeLink(home.father, { person: home.id("Aunt") })).code))!;
    expect((await myLists(home.aunt, {})).map((each) => each.id)).toContain(list.id);
  });

  it("adds someone who can come in, and nobody can share with someone who was removed", async () => {
    const { id, code } = await addPerson(home.mother, { name: "  Cousin ", role: "adult" });
    const cousin = (await enter(code))!;
    expect(await everyone(home.mother, {})).toContainEqual(expect.objectContaining({ id, name: "Cousin", joined: true, standing: "here" }));
    await setStanding(home.mother, { person: id, standing: "removed" });
    await expect(myLists(cousin, {})).rejects.toThrow("signed_out");
    await refused(createList(home.mother, { name: "X", share_with: [{ person: id, can: "add" }] }));
  });
});

describe("asking an adult", () => {
  const request = "Track my reading";
  const fields = [{ key: "book", label: "Book", type: "text" as const }];
  // The AI may word the details differently each time, so the yes follows the person's own words.
  const tracker = (name: string, jobId: string, words = request) =>
    createTracker(home.son, { name, fields }, { asked: { request: words, jobId } });

  beforeEach(async () => {
    await db().delete(approvals);
    await db().delete(featureRules);
    await setFeature(home.mother, { feature: "trackers", person: home.id("Son"), answer: "ask" });
  });

  it("puts the question once, and a yes works once for exactly that request", async () => {
    await expect(tracker("Reading", "job-1")).rejects.toThrow("ask_first");
    await expect(tracker("My books", "job-2")).rejects.toThrow("ask_first");
    const waiting = await waitingForYes(home.father, {});
    expect(waiting).toMatchObject([{ who: "Son", request }]);
    expect(await myAsks(home.son, {})).toMatchObject([{ what: request, answer: null }]);

    await decide(home.father, { id: waiting[0]!.id, decision: "once", note: "Have fun" });
    expect(await myAsks(home.son, {})).toMatchObject([{ answer: "yes", by: "Father", note: "Have fun" }]);
    await expect(tracker("Reading", "job-3", "Track my brother's reading")).rejects.toThrow("ask_first");
    expect(await tracker("Books I read", "job-4")).toMatchObject({ name: "Books I read" });
    await expect(tracker("Books I read", "job-5")).rejects.toThrow("ask_first");
  });

  it("gives the yes back if the request that used it failed", async () => {
    await expect(tracker("Reading", "job-1")).rejects.toThrow("ask_first");
    const [ask] = await waitingForYes(home.mother, {});
    await decide(home.mother, { id: ask!.id, decision: "once" });
    await tracker("Reading", "job-2");
    await giveBackYes(home.son, { jobId: "job-2" });
    expect(await tracker("Reading", "job-3")).toMatchObject({ name: "Reading" });
  });

  it("stops accepting a yes that has run out", async () => {
    await expect(tracker("Reading", "job-1")).rejects.toThrow("ask_first");
    const [ask] = await waitingForYes(home.mother, {});
    await decide(home.mother, { id: ask!.id, decision: "once" });
    await db().update(approvals).set({ expiresAt: new Date(Date.now() - 1000) });
    await expect(tracker("Reading", "job-2")).rejects.toThrow("ask_first");
  });

  it("says when it would be shared with the whole family", async () => {
    const shared = { name: "Reading", fields, share_with: [{ person: "everyone", can: "see" as const }, { person: home.id("Aunt"), can: "see" as const }] };
    await expect(createTracker(home.son, shared)).rejects.toThrow("ask_first");
    expect(await waitingForYes(home.mother, {})).toMatchObject([{ affects: ["the whole family"] }]);
  });

  it("stops asking after Always, for that person and feature only", async () => {
    await setFeature(home.mother, { feature: "trackers", person: null, answer: "ask" });
    await expect(tracker("Reading", "job-1")).rejects.toThrow("ask_first");
    const [ask] = await waitingForYes(home.mother, {});
    await decide(home.mother, { id: ask!.id, decision: "always" });
    await tracker("Reading", "job-2");
    await tracker("Running", "job-3", "Track my running");
    await expect(createTracker(home.grandfather, { name: "Walks", fields })).rejects.toThrow("ask_first");
  });

  it("gives a no with its note, until it has been seen", async () => {
    await expect(tracker("Reading", "job-1")).rejects.toThrow("ask_first");
    const [ask] = await waitingForYes(home.mother, {});
    await decide(home.mother, { id: ask!.id, decision: "no", note: "Let's talk about it tonight" });
    await expect(decide(home.father, { id: ask!.id, decision: "always" })).rejects.toThrow("already answered");
    const [answer] = await myAsks(home.son, {});
    expect(answer).toMatchObject({ answer: "no", note: "Let's talk about it tonight" });
    await refused(seenAnswer(home.grandfather, { id: answer!.id }));
    await seenAnswer(home.son, { id: answer!.id });
    expect(await myAsks(home.son, {})).toEqual([]);
  });

  it("can't be answered by the person who asked", async () => {
    await setFeature(home.mother, { feature: "trackers", person: home.id("Father"), answer: "ask" });
    await expect(createTracker(home.father, { name: "Runs", fields })).rejects.toThrow("ask_first");
    expect(await waitingForYes(home.father, {})).toEqual([]);
    const [ask] = await waitingForYes(home.mother, {});
    await refused(decide(home.father, { id: ask!.id, decision: "once" }));
  });

  it("doesn't let the adult into what the child made", async () => {
    await setFeature(home.mother, { feature: "lists", person: home.id("Son"), answer: "ask" });
    await expect(createList(home.son, { name: "Secrets" })).rejects.toThrow("ask_first");
    const [ask] = await waitingForYes(home.mother, {});
    await decide(home.mother, { id: ask!.id, decision: "once" });
    const list = await createList(home.son, { name: "Secrets" });
    await refused(itemsOfList(home.mother, { list: list.id }));
  });
});

describe("the activity log", () => {
  it("says who did what, and keeps no names, titles or contents", async () => {
    await createList(home.mother, { name: "Surprise party", share_with: [{ person: home.id("Aunt"), can: "add" }] });
    const [latest] = await seeActivity(home.father, {});
    expect(latest).toMatchObject({ action: "shared", by: "Mother", person: "Aunt", kind: "list" });
    expect(JSON.stringify(await db().select().from(activity))).not.toMatch(/Surprise|Mother|Aunt|reading|tonight/i);
  });
});

describe("the list of features", () => {
  it("leaves out what can't be turned off, and never shows a private one to anyone else", async () => {
    features.push({ group: "private", id: "envelope", name: "Sealed envelope", onlyFor: ["owner", "owner_delegate"] });
    try {
      const shown = await seeFeatures(home.mother, {});
      expect(shown.map((each) => each.id)).toEqual([...features.filter((each) => each.group !== "core").map((each) => each.id)]);
      expect(shown.map((each) => each.id)).not.toContain("household");
      // Nobody it must stay hidden from is listed next to it.
      expect(shown.at(-1)!.people.map((each) => each.name)).toEqual(["Father"]);
      await refused(seeFeatures(home.son, {}));
    } finally {
      features.pop();
    }
  });
});

describe("the owner link", () => {
  it("sets up a new install, then makes fresh links for the same Owner", async () => {
    const connection = await emptyDatabase();
    const here = connection.db;
    expect(await ownerLink(here)).toBeNull();
    const first = (await ownerLink(here, { name: "Nora", currency: "INR", timeZone: "Asia/Kolkata" }))!;
    const second = (await ownerLink(here, { name: "Someone else", currency: "USD", timeZone: "UTC" }))!;
    expect(second.name).toBe("Nora");
    expect(await here.select({ role: people.role }).from(people).where(eq(people.name, "Someone else"))).toEqual([]);
    expect(await join(here, first.code, "Phone")).toBeNull();
    expect(await join(here, second.code, "Phone")).not.toBeNull();
    await connection.close();
  });
});

describe("a device", () => {
  it("is signed out when its time runs out", async () => {
    const { code } = await makeLink(home.mother, { person: home.id("Son") });
    const { secret, expiresAt } = (await join(db(), code, "Phone"))!;
    expect(await openSession(db(), secret)).not.toBeNull();
    vi.setSystemTime(new Date(expiresAt.getTime() + 1000));
    expect(await openSession(db(), secret)).toBeNull();
    vi.useRealTimers();
  });
});
