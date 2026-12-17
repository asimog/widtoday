import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { lookUpFact } from "@/server/records/facts";
import { madeForStory, seeStudio, tidyMade } from "@/server/made";
import { madeFiles } from "@/server/made/tables";
import { setStore, type FileStore } from "@/server/platform/files";
import { inPieces } from "@/server/platform/studio";
import { setFeature } from "@/server/permissions/settings";
import { shareThing } from "@/server/programs";
import type { CheckedProgram } from "@/server/programs/check";
import { startStory, writePart } from "@/server/records/stories";
import { setChoice } from "@/server/safety";
import { freshHome, type TestHome } from "./home";

const PICTURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SOUND = Buffer.from("ID3 sound");
const asked: { path: string; body: Record<string, unknown> }[] = [];
let broken = false;
let service: Server;
let home: TestHome;
let story: string;
const kept = new Map<string, Uint8Array>();
const store: FileStore = {
  uploadTo: async () => null,
  put: async (key, body) => void kept.set(key, body),
  read: async (key) => (kept.has(key) ? { body: new Response(kept.get(key) as BodyInit).body!, bytes: kept.get(key)!.byteLength } : null),
  remove: async (key) => void kept.delete(key),
};

beforeAll(async () => {
  service = createServer((request, response) => {
    let body = "";
    request.on("data", (part) => (body += part));
    request.on("end", () => {
      asked.push({ path: request.url!, body: JSON.parse(body) });
      if (broken) return void response.writeHead(500).end();
      if (request.url === "/v1/audio/speech") return void response.end(SOUND);
      response.end(JSON.stringify({ data: [{ b64_json: PICTURE.toString("base64") }] }));
    });
  });
  await new Promise<void>((resolve) => service.listen(0, "127.0.0.1", resolve));
  const address = `http://127.0.0.1:${(service.address() as AddressInfo).port}/v1`;
  for (const [name, value] of Object.entries({
    PICTURE_BASE_URL: address, PICTURE_API_KEY: "test", PICTURE_MODEL: "painter", PICTURE_PRICE: "0.04", PICTURE_MONTHLY_SPEND_LIMIT: "0.1",
    NARRATION_BASE_URL: address, NARRATION_API_KEY: "test", NARRATION_MODEL: "reader", NARRATION_VOICE: "warm", NARRATION_PRICE: "15", NARRATION_MONTHLY_SPEND_LIMIT: "1",
  })) vi.stubEnv(name, value);
  setStore(store);
  home = await freshHome();
  story = (await startStory(home.mother, { title: "The canoe", theme: "storybook" })).id;
  const scene = `root = SketchbookStory("The canoe", [p1])\np1 = BookPage("Pip found a canoe.", s1)\ns1 = Scene("river", "day", [Animal("otter", "happy", "left", "Pip")], "Pip by the river")\ns2 = Scene("river", "day", [], "The second")\ns3 = Scene("river", "day", [], "The third")` as CheckedProgram;
  await writePart(home.mother, { id: story, key: "1", narrative: "Pip found a canoe.", scene });
});
afterAll(async () => {
  setStore(undefined);
  service.close();
  await home.connection.close();
});

const picture = (who = home.mother, scene = "Pip by the river") => madeForStory(who, { story, part: "1", kind: "picture", scene });

describe("pictures and narration from a service", () => {
  it("stay off until the Owner turns them on", async () => {
    expect(await picture()).toBeNull();
    expect(asked).toEqual([]);
    await expect(setChoice(home.aunt, { name: "ai_pictures", person: null, value: true })).rejects.toThrow("not_found");
  });

  it("make each thing once, for whoever may see the story", async () => {
    await setChoice(home.mother, { name: "ai_pictures", person: null, value: true });
    await setChoice(home.mother, { name: "ai_pictures", person: home.id("Aunt"), value: false });
    expect(await picture()).toMatchObject({ type: "image/png" });
    expect(await picture()).toMatchObject({ type: "image/png" });
    expect(asked).toHaveLength(1);
    expect(String(asked[0]!.body.prompt)).toContain("Pip by the river");
    await expect(picture(home.father)).rejects.toThrow("not_found");
    await shareThing(home.mother, { id: story, people: [], everyone: "see" });
    expect(await picture(home.father)).toMatchObject({ type: "image/png" });
    expect(await picture(home.aunt)).toBeNull();
  });

  it("paint only what is in the story", async () => {
    await expect(picture(home.mother, "Something someone typed")).rejects.toThrow("not_found");
  });

  it("give way when they fail, and cost nothing then", async () => {
    broken = true;
    expect(await picture(home.mother, "The second")).toBeNull();
    broken = false;
    // It isn't asked for again straight away.
    const before = asked.length;
    expect(await picture(home.mother, "The second")).toBeNull();
    expect(asked).toHaveLength(before);
    expect(await seeStudio(home.mother, {})).toMatchObject({ pictures: { dollars: 0.04, most: 0.1 } });
  });

  it("stop at the monthly limit", async () => {
    expect(await picture(home.mother, "The third")).not.toBeNull();
    const before = asked.length;
    expect(await picture(home.mother, "The canoe")).toBeNull();
    expect(asked).toHaveLength(before);
  });

  it("read a part aloud", async () => {
    await setChoice(home.mother, { name: "ai_narration", person: null, value: true });
    expect(await madeForStory(home.mother, { story, part: "1", kind: "narration" })).toMatchObject({ type: "audio/mpeg" });
    expect(asked.at(-1)).toMatchObject({ path: "/v1/audio/speech", body: { voice: "warm", input: "Pip found a canoe." } });
  });

  it("are tidied away after a while", async () => {
    await home.connection.db.update(madeFiles).set({ at: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000) });
    expect((await tidyMade()).removed).toBeGreaterThan(2);
    expect(kept.size).toBe(0);
  });
});

it("cuts long words between sentences, and loses none", () => {
  const words = `${"One short sentence. ".repeat(400)}"Really?" she said. The end`;
  const pieces = inPieces(words, 500);
  expect(pieces.every((each) => each.length <= 500)).toBe(true);
  expect(pieces.join(" ").replace(/\s+/g, " ")).toBe(words.replace(/\s+/g, " "));
});

it("gives facts about a planet with their source, and says when there is none", async () => {
  expect(await lookUpFact(home.son, { kind: "planet", name: "Mars" })).toMatchObject({ found: true, source: "NASA", title: "Mars" });
  expect(await lookUpFact(home.son, { kind: "planet", name: "Vulcan" })).toMatchObject({ found: false, source: "NASA" });
  await setFeature(home.mother, { feature: "science", person: home.id("Son"), answer: "off" });
});
