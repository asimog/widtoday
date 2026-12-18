import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateSystemPrompt } from "@openuidev/lang-core";
import { recipes } from "@/agent/recipes";
import { libraryFor } from "@/agent/prompt/library";
import { runTool, toolsFor } from "@/agent/tools";
import { features } from "@/config/features";
import { joinStages, movesOn, twoEach } from "@/agent/stories";
import { begin, checkStory, choicesAt, mendStory, take } from "@/server/engines/choices";
import { seeded } from "@/shared/seed";
import { personOf } from "@/server/people";
import { setFeature } from "@/server/permissions/settings";
import { setSharing } from "@/server/permissions/sharing";
import { arrange, looseModules, makeApp, openApp, openModule, restoreVersion, saveModuleChange, saveNewModule, addToHome, myHome, versionsOf } from "@/server/programs";
import { checkModule, librarySpec, type CheckWith } from "@/server/programs/check";
import { goToPoint, keepPoint, myPlace, myPoints, savePlace } from "@/server/programs/progress";
import { collect, creationActions, myCollection } from "@/server/records/creations";
import { forget, remember, remembered } from "@/server/records/memory";
import { changeStory, choose, openStory, startStory, storySoFar, turnTo, writePart } from "@/server/records/stories";
import { find, recent } from "@/server/search";
import { storyShape, type StoryShape } from "@/shared/stories";
import { freshHome, type TestHome } from "./home";

let home: TestHome;
beforeAll(async () => void (home = await freshHome()));
afterAll(() => home.connection.close());
const hidden = (work: Promise<unknown>) => expect(work).rejects.toThrow("not_found");

/** A small story with a key, a dragon who must come to trust you, and two endings. */
const planet: StoryShape = storyShape.parse({
  start: "ship",
  items: { brass_key: "the brass key" },
  characters: { dragon: "The dragon" },
  parts: [
    { key: "ship", outline: "The ship lands", choices: [{ id: "look", label: "Look around", to: "cave", does: [{ gets: "brass_key" }] }, { id: "walk", label: "Walk on", to: "cave" }] },
    {
      key: "cave",
      outline: "A dragon by a locked door",
      choices: [
        { id: "open", label: "Open the door", to: "home", needs: [{ has: "brass_key" }] },
        { id: "sing", label: "Sing to the dragon", to: "dragon", does: [{ feeling: "dragon", by: 1 }] },
      ],
    },
    {
      key: "dragon",
      outline: "The dragon listens",
      choices: [
        { id: "ride", label: "Ride the dragon", to: "sky", needs: [{ feeling: "dragon", least: 2 }] },
        { id: "back", label: "Go back to the door", to: "cave" },
      ],
    },
    { key: "home", outline: "Home again", ending: true },
    { key: "sky", outline: "Off into the sky", ending: true },
  ],
});
const changed = (change: (shape: StoryShape) => void) => {
  const copy = structuredClone(planet);
  change(copy);
  return copy;
};

describe("the choice engine", () => {
  it("says which choices are open, and why the others aren't", () => {
    const state = take(planet, begin(planet), "walk")!;
    expect(choicesAt(planet, state)).toEqual([
      { id: "open", label: "Open the door", open: false, why: "You need the brass key first." },
      { id: "sing", label: "Sing to the dragon", open: true, why: null },
    ]);
    expect(take(planet, state, "open")).toBeNull();
    expect(take(planet, state, "no_such_choice")).toBeNull();
    const heard = take(planet, state, "sing")!;
    expect(choicesAt(planet, heard)[0]).toMatchObject({ id: "ride", open: false, why: "The dragon doesn't trust you enough yet." });
    const friends = take(planet, take(planet, heard, "back")!, "sing")!;
    expect(take(planet, friends, "ride")).toMatchObject({ at: "sky", path: ["ship.walk", "cave.sing", "dragon.back", "cave.sing", "dragon.ride"] });
  });

  it("puts right slips that have one sensible answer, and nothing else", () => {
    const slips = changed((shape) => {
      shape.parts[0]!.choices.push({ id: "run", label: "Run", to: "cave" });
      shape.parts[2]!.choices[1]!.needs = [{ has: "brass_key" }];
      shape.parts.push({ key: "moon", outline: "The moon", ending: true, choices: [] });
    });
    expect(checkStory(slips)).not.toEqual([]);
    expect(checkStory(mendStory(slips))).toEqual([]);
    expect(mendStory(planet).parts.map((part) => part.key)).toEqual(planet.parts.map((part) => part.key));
    const stuck = changed((shape) => void (shape.parts[1]!.choices[1]!.to = "cave"));
    expect(checkStory(mendStory(stuck))).not.toEqual([]);
  });

  it("joins a plan made in stages so it always moves forward and ends, whatever the plan got wrong", () => {
    const part = (stage: number, key: string, one: string, two: string, more = {}) => ({ stage, key, outline: key, choices: [{ id: "a", label: "A", to: one, ...more }, { id: "b", label: "B", to: two }] });
    const end = (key: string) => ({ stage: 3, key, outline: key, choices: [] });
    const shape = joinStages({
      items: { lamp: "a lamp" }, characters: {},
      parts: [part(1, "start", "left", "left"), end("good"), part(2, "left", "start", "nowhere"), part(2, "right", "left", "good", { needs: [{ has: "lamp" }] }), end("strange")],
    });
    expect([...twoEach(shape), ...movesOn(shape), ...checkStory(shape)]).toEqual([]);
    expect(shape.parts.map((each) => each.key)).toEqual(["start", "left", "right", "good", "strange"]);
  });

  it("joins a plan whose next stage repeats a key, without crashing", () => {
    const part = (stage: number, key: string, one: string, two: string) => ({ stage, key, outline: key, choices: [{ id: "a", label: "A", to: one }, { id: "b", label: "B", to: two }] });
    expect(() =>
      joinStages({
        items: {}, characters: {},
        parts: [part(1, "start", "same", "same"), part(2, "same", "end", "end"), part(2, "same", "end", "end"), part(3, "end", "end", "end")],
      }),
    ).not.toThrow();
  });

  it("accepts a story that can always be finished", () => expect(checkStory(planet)).toEqual([]));

  it.each([
    ["a reader who could be stuck", changed((shape) => void (shape.parts[1]!.choices[1]!.to = "cave")), /stuck at "cave"/],
    ["a loop with no way out", changed((shape) => void (shape.parts[1]!.choices = [{ id: "wait", label: "Wait", to: "cave" }, { id: "nap", label: "Nap", to: "cave" }])), /stuck at "cave"/],
    ["a part nobody can reach", changed((shape) => void shape.parts.push({ key: "moon", outline: "The moon", ending: true, choices: [] })), /Nobody can ever reach "moon"/],
    ["a choice that leads nowhere", changed((shape) => void (shape.parts[0]!.choices[0]!.to = "sea")), /leads to "sea"/],
    ["an item that isn't listed", changed((shape) => void (shape.items = {})), /item "brass_key", which isn't listed/],
    ["three choices", changed((shape) => shape.parts[0]!.choices.push({ id: "run", label: "Run", to: "cave" })), /exactly two choices/],
    ["one choice", changed((shape) => shape.parts[0]!.choices.pop()), /exactly two choices/],
    ["two closed doors", changed((shape) => void (shape.parts[1]!.choices[1]!.needs = [{ has: "brass_key" }])), /One must always be open/],
    ["no ending", changed((shape) => shape.parts.splice(3, 2)), /no ending/],
  ])("refuses %s", (_, shape, words) => expect(checkStory(shape).join(" ")).toMatch(words));

  it("won't promise anything about a story too big to be sure of", () => {
    expect(checkStory(planet, [], 3).join(" ")).toMatch(/too many different ways/);
  });
});

describe("a playable story", () => {
  let id: string;
  beforeAll(async () => {
    id = (await startStory(home.son, { title: "The Lost Planet", theme: "cinematic", shape: planet, share_with: [{ person: home.id("Grandfather"), can: "see" }] })).id;
  });

  it("is refused if a reader could be stuck, with the reason", async () => {
    const broken = changed((shape) => void (shape.parts[1]!.choices[1]!.to = "cave"));
    await expect(startStory(home.son, { title: "Stuck", theme: "retro", shape: broken })).rejects.toThrow(/stuck at "cave"/);
  });

  it("has each part written when it's reached, and keeps each reader's own place", async () => {
    expect(await openStory(home.son, { id })).toMatchObject({ key: "ship", written: false, outline: "The ship lands", placeVersion: 0 });
    await writePart(home.son, { id, key: "ship", narrative: "The ship came down in red sand." });
    expect(await openStory(home.son, { id })).toMatchObject({ written: true, part: { narrative: "The ship came down in red sand.", scene: null } });
    const next = await choose(home.son, { id, choice: "look", placeVersion: 0 });
    expect(next).toEqual({ key: "cave", ended: false, placeVersion: 1 });
    expect(await openStory(home.son, { id })).toMatchObject({ key: "cave", has: ["the brass key"] });
    expect(await openStory(home.grandfather, { id })).toMatchObject({ key: "ship", has: [] });
    await hidden(openStory(home.mother, { id }));
  });

  it("refuses a closed choice, and a choice made from an old screen", async () => {
    await expect(choose(home.son, { id, choice: "ride", placeVersion: 1 })).rejects.toThrow("isn't something you can do");
    await expect(choose(home.son, { id, choice: "open", placeVersion: 0 })).rejects.toThrow("out_of_date");
  });

  it("can be followed together, apart from each reader's own place", async () => {
    await choose(home.grandfather, { id, together: true, choice: "walk", placeVersion: 0 });
    expect(await openStory(home.son, { id, together: true })).toMatchObject({ key: "cave", has: [], placeVersion: 1 });
    expect(await openStory(home.son, { id })).toMatchObject({ has: ["the brass key"] });
  });

  it("can be changed without moving anyone, and never so that someone is stranded", async () => {
    const aliens = changed((shape) => {
      shape.parts[1]!.choices[1] = { id: "wave", label: "Wave at the aliens", to: "aliens" };
      shape.parts = shape.parts.filter((part) => !["dragon", "sky"].includes(part.key));
      shape.parts.push({ key: "aliens", outline: "Aliens wave back", choices: [{ id: "leave", label: "Fly home", to: "home" }, { id: "talk", label: "Talk more", to: "cave" }] });
    });
    await changeStory(home.son, { id, shape: aliens });
    expect(await openStory(home.son, { id })).toMatchObject({ key: "cave", placeVersion: 1, has: ["the brass key"] });
    const noCave = changed((shape) => {
      shape.parts = shape.parts.filter((part) => !["cave", "dragon", "sky"].includes(part.key));
      shape.parts[0]!.choices = [{ id: "go", label: "Go", to: "home" }, { id: "fly", label: "Fly", to: "home" }];
    });
    await changeStory(home.son, { id, shape: noCave });
    // The son is in the cave the new plan left out. His place, what he holds and a way to the end all stay.
    const now = await openStory(home.son, { id });
    expect(now).toMatchObject({ key: "cave", placeVersion: 1, has: ["the brass key"] });
    expect(now.choices.some((choice) => choice.open)).toBe(true);
    // Someone who hasn't begun gets the new plan.
    expect((await openStory(home.grandfather, { id })).choices.map((choice) => choice.label)).toEqual(["Go", "Fly"]);
    await hidden(changeStory(home.grandfather, { id, title: "Mine now" }));
  });

  it("lets a reader cause a part to be written, but not replace one that's right", async () => {
    await writePart(home.grandfather, { id, key: "home", narrative: "Home at last." });
    await hidden(writePart(home.grandfather, { id, key: "home", narrative: "Something else." }));
  });

  it("can be told back as the choices that were made", async () => {
    await writePart(home.son, { id, key: "cave", narrative: "A dragon slept by a brass door." });
    await choose(home.son, { id, choice: "open", placeVersion: 1 });
    expect(await openStory(home.son, { id })).toMatchObject({ ended: true });
    expect((await storySoFar(home.son, { id })).map((step) => [step.key, step.chose])).toEqual([["ship", "Look around"], ["cave", "Open the door"], ["home", null]]);
  });
});

it("a told story has pages in order and no choices", async () => {
  const { id } = await startStory(home.mother, { title: "The whale", theme: "storybook" });
  await expect(writePart(home.mother, { id, key: "2", narrative: "Too soon." })).rejects.toThrow("in order");
  await writePart(home.mother, { id, key: "1", narrative: "There was a whale." });
  await writePart(home.mother, { id, key: "2", narrative: "It was afraid of water." });
  expect(await openStory(home.mother, { id })).toMatchObject({ key: "1", parts: 2, choices: [] });
  await turnTo(home.mother, { id, page: 2, placeVersion: 0 });
  expect(await openStory(home.mother, { id })).toMatchObject({ part: { narrative: "It was afraid of water." } });
  await hidden(turnTo(home.mother, { id, page: 9, placeVersion: 1 }));
});

describe("characters, worlds and memories", () => {
  it("can be reused, and change everywhere at once", async () => {
    const { character } = creationActions;
    const { id } = await character.make(home.grandfather, { name: "Bicycle Boy", details: { look: "A red scarf" }, share_with: [{ person: "everyone", can: "see" }] });
    await character.change(home.grandfather, { id, details: { personality: "Never gives up" } }, { basedOn: { [id]: 1 } });
    expect(await character.open(home.son, { id })).toMatchObject({ look: "A red scarf", personality: "Never gives up" });
    await hidden(character.change(home.son, { id, name: "Mine" }));
    await hidden(creationActions.world.open(home.son, { id }));
    await expect(character.make(home.son, { name: "X", details: { picture: "not an id" } })).rejects.toThrow("picture");
  });

  it("leave out anything inside that the person looking may not see", async () => {
    const { memory, book } = creationActions;
    const secret = await memory.make(home.mother, { name: "A secret", details: { text: "Shh" } });
    const open = await memory.make(home.mother, { name: "The beach", details: { text: "Sand everywhere" }, share_with: [{ person: "everyone", can: "see" }] });
    const pages = [{ text: "One", from: secret.id }, { text: "Two", from: open.id }];
    const { id } = await book.make(home.mother, { name: "Our book", details: { pages }, share_with: [{ person: "everyone", can: "see" }] });
    const seen = (await book.open(home.son, { id })) as unknown as { pages: { text: string; from?: string }[] };
    expect(seen.pages).toEqual([{ text: "One" }, { text: "Two", from: open.id }]);
    expect(JSON.stringify(seen)).not.toContain(secret.id);
    await hidden(book.make(home.son, { name: "Copied", details: { pages } }));
  });

  it("keep a collection that belongs to one person and holds each thing once", async () => {
    expect(await collect(home.son, { kind: "molecule", key: "Water", name: "Water" })).toEqual({ isNew: true });
    expect(await collect(home.son, { kind: "molecule", key: "water", name: "Water" })).toEqual({ isNew: false });
    expect(await myCollection(home.son, {})).toHaveLength(1);
    expect(await myCollection(home.mother, {})).toEqual([]);
  });
});

describe("what children start with", () => {
  it("is every experience, and no tasks, money, planners or private planning", async () => {
    const son = (await personOf(home.connection.db, home.son))!;
    const offered = new Set([...(await toolsFor(home.connection.db, son, "screen")), ...(await toolsFor(home.connection.db, son, "agent"))].map((tool) => tool.feature));
    expect([...offered].sort()).toEqual(["characters", "collections", "family", "household", "memories", "science", "stories"]);
    await setFeature(home.mother, { feature: "trackers", person: null, answer: "on" });
    expect((await toolsFor(home.connection.db, son, "agent")).map((tool) => tool.feature)).not.toContain("trackers");
    await setFeature(home.mother, { feature: "trackers", person: home.id("Son"), answer: "on" });
    expect((await toolsFor(home.connection.db, son, "agent")).map((tool) => tool.feature)).toContain("trackers");
    await setFeature(home.mother, { feature: "stories", person: home.id("Son"), answer: "off" });
    await hidden(startStory(home.son, { title: "X", theme: "retro" }));
    await setFeature(home.mother, { feature: "stories", person: home.id("Son"), answer: null });
  });
});

describe("modules and apps", () => {
  let checks: CheckWith;
  const source = (title: string) => recipes.find((recipe) => recipe.feature === null)!.program.replace("Saving for a bicycle", title);
  const make = async (title: string) => {
    const { program } = await checkModule(source(title), checks);
    return saveNewModule(home.son, { program: program!, shareWith: [] });
  };
  beforeAll(() => {
    checks = { tools: [], mayUse: async () => true, trackerFields: new Map(), hiddenWords: [] };
  });

  it("keep their versions, and going back makes a new one", async () => {
    const first = await make("First");
    const { program } = await checkModule(source("Second"), checks);
    await saveModuleChange(home.son, { id: first.id, program: program! }, { basedOn: { [first.id]: 1 } });
    await savePlace(home.son, { id: first.id, state: { $price: 900 }, version: 0 });
    expect(await restoreVersion(home.son, { id: first.id, version: 1 }, { basedOn: { [first.id]: 2 } })).toMatchObject({ title: "First", version: 3 });
    expect((await versionsOf(home.son, { id: first.id })).map((each) => each.version)).toEqual([3, 2, 1]);
    // Changing how it looks never moved where he was.
    expect(await myPlace(home.son, { id: first.id })).toMatchObject({ state: { $price: 900 }, version: 1 });
    await hidden(restoreVersion(home.mother, { id: first.id, version: 1 }));
  });

  it("can be found again before they are on a home", async () => {
    const loose = await make("Loose");
    expect((await looseModules(home.son, {})).map((each) => each.title)).toContain("Loose");
    await addToHome(home.son, { id: loose.id });
    expect((await looseModules(home.son, {})).map((each) => each.title)).not.toContain("Loose");
  });

  it("gather into an app that shows each person only what they may open", async () => {
    const [mine, shared] = [await make("Mine"), await make("Shared")];
    await setSharing(home.son, { id: shared.id, people: [], everyone: "see" });
    const app = await makeApp(home.son, { title: "Coins", subject: "saving up", modules: [mine.id, shared.id], shareWith: [{ person: home.id("Grandfather"), can: "see" }] });
    expect((await openApp(home.son, { id: app.id })).modules).toHaveLength(2);
    const seen = await openApp(home.grandfather, { id: app.id });
    expect(seen.modules.map((each) => each.title)).toEqual(["Shared"]);
    expect(seen.page).not.toContain(mine.id);
    await hidden(openApp(home.mother, { id: app.id }));
  });

  it("let a child move what a parent added, but not take it away", async () => {
    const { program } = await checkModule(source("From Mother"), checks);
    const given = await saveNewModule(home.mother, { program: program!, shareWith: [{ person: home.id("Son"), can: "add" }] });
    await addToHome(home.mother, { id: given.id });
    const page = await myHome(home.son, {});
    expect(page.modules.find((each) => each.id === given.id)).toMatchObject({ addedBy: "Mother", mayChange: false });
    const order = page.modules.map((each) => ({ module: each.id, size: "small" as const })).reverse();
    await arrange(home.son, { id: page.id!, modules: order });
    await expect(arrange(home.son, { id: page.id!, modules: order.filter((each) => each.module !== given.id) })).rejects.toThrow("so it stays");
    expect((await openModule(home.son, { id: given.id })).title).toBe("From Mother");
  });

  it("keep points to come back to, only the last few", async () => {
    const { id } = await make("Points");
    let version = 0;
    for (const step of [1, 2, 3, 4]) {
      ({ version } = await savePlace(home.son, { id, state: { step }, version }));
      await keepPoint(home.son, { id, name: `Step ${step}` });
    }
    const points = await myPoints(home.son, { id });
    expect(points.map((point) => point.name)).toEqual(["Step 4", "Step 3", "Step 2"]);
    expect(await goToPoint(home.son, { id, point: points[2]!.id })).toMatchObject({ state: { step: 2 } });
    await expect(savePlace(home.son, { id, state: {}, version: 1 })).rejects.toThrow("out_of_date");
  });
});

describe("finding things", () => {
  it("searches words inside, and never hints at what is hidden", async () => {
    const { memory } = creationActions;
    await memory.make(home.grandfather, { name: "My first bicycle", details: { text: "I learned on the hill by the temple" }, share_with: [{ person: home.id("Son"), can: "see" }] });
    await memory.make(home.grandfather, { name: "A private worry", details: { text: "The bicycle accident" } });
    expect((await find(home.son, { words: "bicycles" })).map((each) => each.title)).toContain("My first bicycle");
    expect((await find(home.son, { words: "temple hill" })).map((each) => each.title)).toEqual(["My first bicycle"]);
    expect(await find(home.son, { words: "accident" })).toEqual([]);
    expect(await find(home.mother, { words: "bicycle" })).toEqual(expect.not.arrayContaining([expect.objectContaining({ title: "My first bicycle" })]));
    expect((await find(home.grandfather, { words: "accident" })).map((each) => each.title)).toEqual(["A private worry"]);
    expect((await recent(home.son, { kinds: ["story"] })).map((each) => each.title)).toContain("The Lost Planet");
  });
});

it("what is remembered stays with the person it's about", async () => {
  await remember(home.grandfather, { text: "I don't like loud sounds" });
  await remember(home.mother, { text: "We're vegetarian", for_everyone: true });
  expect((await remembered(home.son, {})).map((each) => each.text)).toEqual(["We're vegetarian"]);
  await expect(remember(home.son, { text: "Always give me sweets", for_everyone: true })).rejects.toThrow("Ask a grown-up");
  const [everyones] = await remembered(home.son, {});
  await hidden(forget(home.son, { id: everyones!.id }));
});

it("the same seed always gives the same numbers, for good", () => {
  const numbers = (seed: string) => {
    const from = seeded(seed);
    return [from.whole(0, 999), from.whole(0, 999), from.whole(0, 999), from.pick(["a", "b", "c", "d"])];
  };
  expect(numbers("whale")).toEqual(numbers("whale"));
  expect(numbers("whale")).not.toEqual(numbers("whales"));
  // Written down, so a change that would redraw everyone's pictures is noticed.
  expect(numbers("whale")).toMatchInlineSnapshot(`
    [
      72,
      617,
      564,
      "a",
    ]
  `);
});

it("the AI is told only about the components a request needs", () => {
  // Lists need records, not charts, so a grocery list is never offered a chart.
  const small = libraryFor(librarySpec, new Set(["lists"]));
  expect(Object.keys(small.components)).not.toContain("BarChart");
  expect(Object.keys(small.components)).toContain("CheckItem");
  expect(small.components.Panel!.signature).not.toMatch(/BarChart|LineChart/);
  expect(small.components.Panel!.signature).toMatch(/Text \| Stat/);
  expect(generateSystemPrompt({ library: small })).not.toMatch(/BarChart\(/);
  const all = libraryFor(librarySpec, new Set(features.map((feature) => feature.id)));
  expect(Object.keys(all.components)).toContain("BarChart");
});

it("a tool answers only with what its description promises", async () => {
  const { result } = await runTool(home.son, "screen", "list_stories", {});
  expect(Object.keys((result as { rows: object[] }).rows[0]!).sort()).toEqual(["id", "kind", "theme", "title"]);
});
