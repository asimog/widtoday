import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addComment, castVote, changeGroup, chatFaces, feed, leaveGroup, makePost, makeVote, openChat, react, readChat, removeMessage, seeVote, sendMessage, sharedBetween, startGroup } from "@/server/family";
import { putAway, setSharing } from "@/server/permissions/sharing";
import { creationActions } from "@/server/records/creations";
import { find } from "@/server/search";
import { freshHome, type TestHome } from "./home";

let home: TestHome;
beforeAll(async () => void (home = await freshHome()));
afterAll(() => home.connection.close());
const hidden = (work: Promise<unknown>) => expect(work).rejects.toThrow("not_found");
const texts = async (session: TestHome["mother"], chat: Parameters<typeof openChat>[1]["chat"]) => (await openChat(session, { chat })).messages.map((each) => each.text);

describe("private chats", () => {
  it("are seen by the two people in them and nobody else, the Owner included", async () => {
    await sendMessage(home.son, { chat: { person: home.id("Grandfather") }, text: "Hello Grandpa" });
    await sendMessage(home.grandfather, { chat: { person: home.id("Son") }, text: "Hello my boy" });
    expect(await texts(home.son, { person: home.id("Grandfather") })).toEqual(["Hello Grandpa", "Hello my boy"]);
    const { id } = await openChat(home.son, { chat: { person: home.id("Grandfather") } });
    await hidden(openChat(home.mother, { chat: { group: id! } }));
    expect(await texts(home.mother, { person: home.id("Son") })).toEqual([]);
    expect(JSON.stringify(await find(home.mother, { words: "Hello" }))).not.toContain("Hello");
  });

  it("show a dot for something new, and never what it says", async () => {
    const dot = async () => (await chatFaces(home.son, {})).find((each) => each.name === "Grandfather")!;
    expect(await dot()).toMatchObject({ isNew: true });
    expect(JSON.stringify(await chatFaces(home.son, {}))).not.toContain("my boy");
    await readChat(home.son, { chat: { person: home.id("Grandfather") } });
    expect(await dot()).toMatchObject({ isNew: false });
  });

  it("let the other person see what is sent, from then on and no sooner", async () => {
    const { id } = await creationActions.memory.make(home.grandfather, { name: "My bicycle", details: { text: "It was red" } });
    await hidden(creationActions.memory.open(home.son, { id }));
    await sendMessage(home.grandfather, { chat: { person: home.id("Son") }, thing: id });
    expect(await creationActions.memory.open(home.son, { id })).toMatchObject({ text: "It was red" });
    await hidden(creationActions.memory.open(home.mother, { id }));
    // Someone it was shown to can't pass it on.
    await sendMessage(home.son, { chat: { person: home.id("Mother") }, thing: id });
    await hidden(creationActions.memory.open(home.mother, { id }));
    expect((await openChat(home.mother, { chat: { person: home.id("Son") } })).messages[0]!.about).toEqual({ id: null, kind: "gone", title: "" });
    expect((await sharedBetween(home.son, { person: home.id("Grandfather") })).map((each) => each.title)).toEqual(["My bicycle"]);
  });

  it("only let someone take back their own words", async () => {
    const { messages } = await openChat(home.son, { chat: { person: home.id("Grandfather") } });
    await hidden(removeMessage(home.grandfather, { id: messages[0]!.id }));
    await removeMessage(home.son, { id: messages[0]!.id });
    expect(await texts(home.grandfather, { person: home.id("Son") })).not.toContain("Hello Grandpa");
  });
});

describe("groups", () => {
  it("show someone added later only what comes after", async () => {
    const { id } = await startGroup(home.mother, { name: "Sunday lunch", people: [home.id("Father")] });
    await sendMessage(home.mother, { chat: { group: id }, text: "Before" });
    await hidden(openChat(home.son, { chat: { group: id } }));
    await hidden(changeGroup(home.father, { group: id, people: [home.id("Son")] }));
    await changeGroup(home.mother, { group: id, people: [home.id("Father"), home.id("Son")] });
    await sendMessage(home.father, { chat: { group: id }, text: "After" });
    expect(await texts(home.son, { group: id })).toEqual(["After"]);
    expect(await texts(home.father, { group: id })).toEqual(["Before", "After"]);
    await leaveGroup(home.son, { group: id });
    await hidden(openChat(home.son, { chat: { group: id } }));
  });

  it("can't be started by a child", () => hidden(startGroup(home.son, { name: "Mine", people: [home.id("Mother")] })));
});

describe("the feed", () => {
  it("points to the real thing, and stops showing it to someone who loses access", async () => {
    const { id: story } = await creationActions.memory.make(home.mother, { name: "The beach", details: { text: "Sand" } });
    const { id: post } = await makePost(home.mother, { text: "Remember this?", about: story });
    expect((await feed(home.son, {})).posts[0]).toMatchObject({ by: "Mother", text: "Remember this?", about: { id: story, title: "The beach" } });
    await setSharing(home.mother, { id: story, people: [], everyone: null });
    expect((await feed(home.son, {})).posts[0]).toMatchObject({ text: "Remember this?", about: { id: null, title: "" } });
    await putAway(home.mother, { id: post });
    expect((await feed(home.son, {})).posts).toEqual([]);
  });

  it("reaches only the people chosen, who can react and comment", async () => {
    const { id: post } = await makePost(home.father, { text: "A surprise for Mother", people: [home.id("Aunt")] });
    expect((await feed(home.mother, {})).posts).toEqual([]);
    await hidden(react(home.mother, { post, emoji: "❤️" }));
    await react(home.aunt, { post, emoji: "❤️" });
    await react(home.aunt, { post, emoji: "🎉" });
    await addComment(home.aunt, { post, text: "Lovely" });
    expect((await feed(home.father, {})).posts[0]).toMatchObject({ reactions: [{ emoji: "🎉", by: "Aunt" }], comments: [{ text: "Lovely" }] });
    await react(home.aunt, { post, emoji: "🎉" });
    expect((await feed(home.father, {})).posts[0]!.reactions).toEqual([]);
  });
});

it("a vote counts each person once, and lets them change their mind", async () => {
  const { id } = await makeVote(home.mother, { question: "What for lunch?", options: ["Dosa", "Pasta"], share_with: [{ person: "everyone", can: "see" }] });
  await castVote(home.son, { id, option: "Pasta" });
  await castVote(home.son, { id, option: "Dosa" });
  await castVote(home.father, { id, option: "Dosa" });
  expect((await seeVote(home.mother, { id })).rows).toMatchObject([{ name: "Dosa", count: 2 }, { name: "Pasta", count: 0 }]);
  await hidden(castVote(home.son, { id, option: "Pizza" }));
});
