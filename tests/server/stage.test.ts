import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addToThread, answerIn, closeThread, moveToOwnChat, openThread, saidBefore, sayIn, showAgain, startThread, threadAbout } from "@/server/family";
import { saveNewModule } from "@/server/programs";
import { checkModule, type CheckWith } from "@/server/programs/check";
import { setSharing } from "@/server/permissions/sharing";
import { freshHome, type TestHome } from "./home";

let home: TestHome;
beforeAll(async () => void (home = await freshHome()));
afterAll(() => home.connection.close());
const hidden = (work: Promise<unknown>) => expect(work).rejects.toThrow("not_found");

const checks: CheckWith = { tools: [], mayUse: async () => true, trackerFields: new Map(), hiddenWords: [] };
const make = async (title: string) => {
  const { program } = await checkModule(`root = Panel("${title}", [box])\n$x = 1\nbox = Slider("How many", $x, 1, 9, 1)`, checks);
  return (await saveNewModule(home.mother, { program: program!, shareWith: [] }, { requestKey: crypto.randomUUID() })).id;
};

describe("a chat that is one screen", () => {
  it("is about what it shows now, and anything it showed before can come back", async () => {
    const { id } = await startThread(home.mother, { title: "tigers" });
    expect((await saidBefore(home.mother, { thread: id })).stage).toBeNull();
    const [tigers, shopping] = [await make("Tigers"), await make("Shopping")];
    await answerIn(home.mother, { thread: id, thing: tigers });
    expect((await saidBefore(home.mother, { thread: id })).stage).toMatchObject({ id: tigers, kind: "module", title: "Tigers" });
    await answerIn(home.mother, { thread: id, thing: shopping });
    expect((await saidBefore(home.mother, { thread: id })).stage).toMatchObject({ id: shopping });
    await showAgain(home.mother, { id, thing: tigers });
    expect((await saidBefore(home.mother, { thread: id })).stage).toMatchObject({ id: tigers });
    await hidden(showAgain(home.mother, { id, thing: await make("Never shown here") }));
    await hidden(showAgain(home.father, { id, thing: tigers }));
  });

  it("keeps a thing's own chat about that thing, and moves anything else where only the asker sees it", async () => {
    const groceries = await make("Groceries");
    await setSharing(home.mother, { id: groceries, everyone: null, people: [{ person: home.id("Father"), can: "add" }] });
    const { id: thread } = await threadAbout(home.mother, { id: groceries });
    await threadAbout(home.father, { id: groceries });
    const { id: said } = await sayIn(home.mother, { thread, text: "A surprise party for Father" });
    const party = await make("The party");
    const own = await moveToOwnChat(home.mother, { said, text: "A surprise party for Father", thing: party, line: null, reply: null });
    expect(JSON.stringify(await openThread(home.father, { id: thread }))).not.toMatch(/surprise|party/i);
    expect((await openThread(home.mother, { id: own.id })).messages.at(-1)!.shown).toMatchObject({ kind: "screen" });
    await hidden(openThread(home.father, { id: own.id }));
    expect((await saidBefore(home.mother, { thread })).stage).toMatchObject({ id: groceries });
  });
});

it("a group whose starter leaves goes to the grown-up who has been in it longest", async () => {
  const { id } = await startThread(home.mother, { title: "The trip" });
  await addToThread(home.mother, { id, people: [home.id("Son")] });
  await addToThread(home.mother, { id, people: [home.id("Aunt")] });
  await addToThread(home.mother, { id, people: [home.id("Father")] });
  await hidden(addToThread(home.aunt, { id, people: [home.id("Grandfather")] }));
  await closeThread(home.mother, { id });
  await hidden(addToThread(home.father, { id, people: [home.id("Grandfather")] }));
  await addToThread(home.aunt, { id, people: [home.id("Grandfather")] });
  expect((await openThread(home.aunt, { id })).thread.people.map((each) => each.name).sort()).toEqual(["Aunt", "Father", "Grandfather", "Son"]);
});
