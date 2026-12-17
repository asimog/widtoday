import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openSession, personOf, signIn, type Role, type Session } from "@/server/people";
import { changeRole, setChildMode, setStanding } from "@/server/people/manage";
import { addToApp, makeApp, myApps, myHome, openApp, saveNewModule, shareThing } from "@/server/programs";
import type { CheckedProgram } from "@/server/programs/check";
import { answerOffer, myOffers, offerForPage, offersToAnswer, pagesToOffer, seenOffer } from "@/server/programs/offers";
import { createList, myLists } from "@/server/records/lists";
import { seePlans } from "@/server/records/planning";
import { startStory } from "@/server/records/stories";
import { openChat, startGroup } from "@/server/family";
import { setFeature } from "@/server/permissions/settings";
import { freshHome, type TestHome } from "./home";

let home: TestHome;
/** What a browser always sends: the versions it was showing, even when there are none. */
const SENT = { basedOn: {} };
const hidden = (work: Promise<unknown>) => expect(work).rejects.toThrow("not_found");
const moduleFor = async (session: Session, name: string) => {
  const list = await createList(session, { name });
  const made = await saveNewModule(session, { program: `root = Panel("${name}", [])\nitems = Query("list_items", {list: "${list.id}"}, {rows: []})` as CheckedProgram, shareWith: [] });
  return { list: list.id, id: made.id };
};
const titles = async (session: Session) => (await myHome(session, {})).modules.map((each) => each.title);
const listNames = async (session: Session) => (await myLists(session, {})).map((each) => each.name);
beforeAll(async () => {
  home = await freshHome();
  // Children start without lists.
  await setFeature(home.mother, { feature: "lists", person: home.id("Son"), answer: "on" });
});
afterAll(() => home.connection.close());

describe("putting something on someone else's page", () => {
  it("needs no yes from the Owner, or from an adult for a child, and brings the records with it", async () => {
    const mother = await moduleFor(home.mother, "From mother");
    expect(await offerForPage(home.mother, { id: mother.id, person: home.id("Aunt"), can: "add" }, SENT)).toEqual({ asked: false });
    expect(await titles(home.aunt)).toEqual(["From mother"]);
    expect((await myHome(home.aunt, {})).modules[0]!.addedBy).toBe("Mother");
    expect(await listNames(home.aunt)).toContain("From mother");
    const aunt = await moduleFor(home.aunt, "From aunt");
    expect(await offerForPage(home.aunt, { id: aunt.id, person: home.id("Son"), can: "see" })).toEqual({ asked: false });
    expect(await titles(home.son)).toEqual(["From aunt"]);
  });

  it("asks another adult, and shares nothing until they agree", async () => {
    const { id } = await moduleFor(home.aunt, "Walks");
    expect(await offerForPage(home.aunt, { id, person: home.id("Grandfather"), can: "add" })).toEqual({ asked: true });
    await expect(offerForPage(home.aunt, { id, person: home.id("Grandfather"), can: "add" })).rejects.toThrow("already asked");
    expect((await pagesToOffer(home.aunt, { id })).find((each) => each.name === "Grandfather")).toMatchObject({ asks: true, state: "asked" });
    expect(await titles(home.grandfather)).toEqual([]);
    expect(await listNames(home.grandfather)).not.toContain("Walks");
    // The Owner isn't asked about another adult's page, and can't answer for them.
    const [offer] = await offersToAnswer(home.grandfather, {});
    expect(offer).toMatchObject({ who: "Aunt", title: "Walks", page: null });
    expect(await offersToAnswer(home.mother, {})).toEqual([]);
    for (const other of [home.mother, home.aunt, home.son]) await hidden(answerOffer(other, { id: offer!.id, yes: true }));
    await answerOffer(home.grandfather, { id: offer!.id, yes: true, note: "Lovely" }, SENT);
    expect(await titles(home.grandfather)).toEqual(["Walks"]);
    expect((await myHome(home.grandfather, {})).modules[0]!.addedBy).toBe("Aunt");
    expect(await listNames(home.grandfather)).toContain("Walks");
    expect(await myOffers(home.aunt, {})).toMatchObject([{ page: "Grandfather", answer: "yes", note: "Lovely", by: "Grandfather" }]);
    await seenOffer(home.aunt, { id: offer!.id });
    expect(await myOffers(home.aunt, {})).toEqual([]);
  });

  it("leaves everything as it was after a no, and can be asked again", async () => {
    const { id } = await moduleFor(home.son, "Jokes");
    await offerForPage(home.son, { id, person: home.id("Aunt"), can: "see" });
    const [offer] = await offersToAnswer(home.aunt, {});
    await answerOffer(home.aunt, { id: offer!.id, yes: false });
    expect(await titles(home.aunt)).not.toContain("Jokes");
    expect(await offerForPage(home.son, { id, person: home.id("Aunt"), can: "see" })).toEqual({ asked: true });
    // For someone else's thing, or for a page of nobody here, there is nothing to offer.
    await hidden(offerForPage(home.father, { id, person: home.id("Aunt"), can: "see" }));
    await hidden(offerForPage(home.son, { id, person: "00000000-0000-4000-8000-000000000000", can: "see" }));
  });

  it("asks the people who run the home about a child's page", async () => {
    const { id } = await moduleFor(home.grandfather, "Old songs");
    expect(await offerForPage(home.grandfather, { id, person: home.id("Son"), can: "see" })).toEqual({ asked: true });
    expect(await offersToAnswer(home.son, {})).toEqual([]);
    const [offer] = (await offersToAnswer(home.father, {})).filter((each) => each.title === "Old songs");
    expect(offer).toMatchObject({ who: "Grandfather", page: "Son" });
    await answerOffer(home.father, { id: offer!.id, yes: true });
    expect(await titles(home.son)).toContain("Old songs");
  });
});

describe("sharing a screen", () => {
  it("lets people into what it shows, and out again, but not while something else still shows it", async () => {
    const { id, list } = await moduleFor(home.mother, "Trip");
    const second = await saveNewModule(home.mother, { program: `root = Panel("Trip again", [])\nitems = Query("list_items", {list: "${list}"}, {rows: []})` as CheckedProgram, shareWith: [] });
    const withAunt = [{ person: home.id("Aunt"), can: "see" as const }];
    await shareThing(home.mother, { id, people: withAunt, everyone: null });
    await shareThing(home.mother, { id: second.id, people: withAunt, everyone: null });
    expect(await listNames(home.aunt)).toContain("Trip");
    await shareThing(home.mother, { id, people: [], everyone: null });
    expect(await listNames(home.aunt)).toContain("Trip");
    await shareThing(home.mother, { id: second.id, people: [], everyone: null });
    expect(await listNames(home.aunt)).not.toContain("Trip");
    await shareThing(home.mother, { id, people: [], everyone: "see" });
    expect(await listNames(home.grandfather)).toContain("Trip");
    await shareThing(home.mother, { id, people: [], everyone: null });
    expect(await listNames(home.grandfather)).not.toContain("Trip");
  });

  it("never opens someone else's records", async () => {
    const { list } = await moduleFor(home.mother, "Mother's own");
    const sneaky = await saveNewModule(home.father, { program: `root = Panel("Look", [])\nitems = Query("list_items", {list: "${list}"}, {rows: []})` as CheckedProgram, shareWith: [] });
    await shareThing(home.father, { id: sneaky.id, people: [], everyone: "change" });
    expect(await listNames(home.aunt)).not.toContain("Mother's own");
  });
});

describe("apps", () => {
  it("hold modules and stories, and whoever has the app can open what is added", async () => {
    const app = await makeApp(home.son, { title: "Dinosaurs", subject: "dinosaurs", icon: "🦕", shareWith: [{ person: home.id("Grandfather"), can: "see" }] });
    const { id } = await moduleFor(home.son, "Dinosaur facts");
    const story = await startStory(home.son, { title: "The small one", theme: "storybook" });
    await addToApp(home.son, { app: app.id, thing: id });
    await addToApp(home.son, { app: app.id, thing: story.id }, SENT);
    const seen = await openApp(home.grandfather, { id: app.id });
    expect(seen).toMatchObject({ icon: "🦕", mayChange: false, stories: [{ title: "The small one" }], modules: [{ title: "Dinosaur facts" }] });
    expect(await listNames(home.grandfather)).toContain("Dinosaur facts");
    expect((await myApps(home.grandfather, {})).map((each) => each.title)).toEqual(["Dinosaurs"]);
    await hidden(addToApp(home.grandfather, { app: app.id, thing: id }));
    await hidden(openApp(home.mother, { id: app.id }));
  });
});

describe("changing what someone is", () => {
  const roleOf = async (session: Session) => (await personOf(home.connection.db, session))?.role;
  it("is only for the people who run the home, and never for the Owner or themselves", async () => {
    for (const other of [home.aunt, home.son, home.grandfather]) await hidden(changeRole(other, { person: home.id("Aunt"), role: "child" }));
    await hidden(changeRole(home.father, { person: home.id("Mother"), role: "adult" }));
    await hidden(changeRole(home.father, { person: home.id("Father"), role: "adult" }));
  });

  it("allows one helper at a time, and planning comes and goes with it", async () => {
    await expect(changeRole(home.mother, { person: home.id("Aunt"), role: "owner_delegate" })).rejects.toThrow("Father already helps");
    expect(await seePlans(home.father, {})).toBeDefined();
    await changeRole(home.mother, { person: home.id("Father"), role: "adult" });
    await hidden(seePlans(home.father, {}));
    await changeRole(home.mother, { person: home.id("Aunt"), role: "owner_delegate" });
    expect(await seePlans(home.aunt, {})).toBeDefined();
    // Someone who left as the helper can't come back as a second one.
    await setStanding(home.mother, { person: home.id("Aunt"), standing: "removed" });
    await changeRole(home.mother, { person: home.id("Father"), role: "owner_delegate" });
    await expect(setStanding(home.mother, { person: home.id("Aunt"), standing: "here" })).rejects.toThrow("already helps");
  });

  it("gives a tablet in children's mode back to its grown-up", async () => {
    const tablet = (await openSession(home.connection.db, (await signIn(home.connection.db, home.id("Mother"), "Tablet")).secret))!;
    await setChildMode(home.mother, { device: tablet.signInId, child: home.id("Son") });
    expect(await roleOf(tablet)).toBe("child" satisfies Role);
    await changeRole(home.mother, { person: home.id("Son"), role: "adult" });
    expect(await personOf(home.connection.db, tablet)).toMatchObject({ name: "Mother", childMode: false });
    expect(await roleOf(home.son)).toBe("adult");
  });
});

describe("a group's settings", () => {
  it("say who is in it, and who may change it", async () => {
    const { id } = await startGroup(home.mother, { name: "Trip", people: [home.id("Father")] });
    expect(await openChat(home.mother, { chat: { group: id } })).toMatchObject({ mayChange: true, members: expect.arrayContaining([{ id: home.id("Father"), name: "Father", me: false }]) });
    expect(await openChat(home.father, { chat: { group: id } })).toMatchObject({ mayChange: false });
  });
});
