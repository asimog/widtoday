import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startBackup } from "@/server/backup";
import { openChat, sendMessage } from "@/server/family";
import { files } from "@/server/files/tables";
import { openSession, personOf, type Session } from "@/server/people";
import { listHousehold } from "@/server/people/manage";
import { households } from "@/server/people/tables";
import { NotValid } from "@/server/permissions/refusals";
import { setStore, type FileStore } from "@/server/platform/files";
import { addToHome, myHome, saveNewModule } from "@/server/programs";
import type { CheckedProgram } from "@/server/programs/check";
import { addEvent, eventsIn } from "@/server/records/events";
import { createList, myLists } from "@/server/records/lists";
import { addMedicine, listMedicines } from "@/server/records/medicines";
import { enterSample, leaveCopy, sampleFaces, sharedTables, showsSample, switchFace, tidySample } from "@/server/sample";
import { finishUpload, receiveUpload, startUpload } from "@/server/files";
import { addDays } from "@/shared/repeat";
import { freshHome, type TestHome } from "./home";

vi.stubEnv("SAMPLE_FAMILY", "on");
vi.stubEnv("SAMPLE_COPIES_PER_DAY", "4");

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const kept = new Map<string, Uint8Array>();
const store: FileStore = {
  uploadTo: async () => null,
  put: async (key, body) => void kept.set(key, body),
  read: async (key) => (kept.has(key) ? { body: new Response(kept.get(key) as BodyInit).body!, bytes: kept.get(key)!.byteLength } : null),
  remove: async (key) => void kept.delete(key),
};
let home: TestHome;
let groceries: string;
const hidden = (work: Promise<unknown>) => expect(work).rejects.toThrow("not_found");
const enter = async (as?: string): Promise<Session> => (await openSession(home.connection.db, (await enterSample("Test", as)).secret))!;
const nameOf = async (session: Session) => (await personOf(home.connection.db, session))?.name;

beforeAll(async () => {
  setStore(store);
  home = await freshHome();
  groceries = (await createList(home.mother, { name: "Groceries", share_with: [{ person: "everyone", can: "add" }] })).id;
  const made = await saveNewModule(home.mother, { program: `root = Stack([Text("Groceries")])\nlist = Query("items_of_list", {list: "${groceries}"}, [])` as CheckedProgram, shareWith: [] });
  await addToHome(home.mother, { id: made.id });
  await addMedicine(home.grandfather, { name: "Amlodipine", dose: "One", times: ["08:00"], share_with: [{ person: home.id("Mother"), can: "change" }] });
  await sendMessage(home.grandfather, { chat: { person: home.id("Son") }, text: "Hello" });
  const photo = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]);
  const { id } = await startUpload(home.grandfather, { kind: "photo", type: "image/jpeg", bytes: photo.byteLength, caption: "The bicycle" });
  await receiveUpload(home.grandfather, { id, part: "file", body: photo });
  await finishUpload(home.grandfather, { id });
});
afterAll(async () => {
  setStore(undefined);
  await home.connection.close();
});

describe("a real home", () => {
  it("has no faces, no switching and no starting again, even where the setting is on", async () => {
    expect(await showsSample()).toBe(false);
    expect(await sampleFaces(home.mother, {})).toBeNull();
    await hidden(switchFace(home.mother, { person: home.id("Son") }));
    await hidden(leaveCopy(home.mother, {}));
    await hidden(enterSample("Test"));
  });
});

describe("the sample family", () => {
  let first: Session;
  let second: Session;
  beforeAll(async () => {
    await home.connection.db.update(households).set({ sample: "start" });
    await addEvent(home.mother, { name: "Doctor", date: addDays(today, 1) });
    // As if it had been loaded ten days before someone looks at it.
    await home.connection.db.update(households).set({ createdAt: sql`now() - interval '10 days'` });
    first = await enter();
    second = await enter("Son");
  }, 60_000);

  it("knows which home every table's rows belong to", () => {
    expect(sharedTables()).toEqual(["facts"]);
  });

  it("gives each visitor everything, with ids of its own", async () => {
    expect(await nameOf(first)).toBe("Mother");
    const [list] = await myLists(first, {});
    expect(list).toMatchObject({ name: "Groceries" });
    expect(list!.id).not.toBe(groceries);
    const mine = await myHome(first, {});
    expect(mine.modules).toHaveLength(1);
    // What a screen points to was changed too.
    expect(mine.modules[0]!.source).toContain(list!.id);
    expect(mine.modules[0]!.source).not.toContain(groceries);
    expect(await listMedicines(first, {})).toMatchObject([{ dose: "One" }]);
    const pictures = await home.connection.db.select().from(files);
    expect(pictures).toHaveLength(3);
    for (const each of pictures) expect(kept.has(`${each.householdId}/${each.id}/file`)).toBe(true);
  });

  it("moves days on, so what was soon still is", async () => {
    expect(await eventsIn(first, {})).toMatchObject([{ name: "Doctor", date: addDays(today, 11), day: expect.any(String) }]);
  });

  it("keeps visitors apart", async () => {
    await createList(first, { name: "Only mine", share_with: [{ person: "everyone", can: "add" }] });
    expect((await myLists(second, {})).map((each) => each.name)).toEqual(["Groceries"]);
    const [someone] = await listHousehold(first, {});
    await hidden(switchFace(second, { person: someone!.id }));
  });

  it("switches to another face with that person's own permissions, and only theirs", async () => {
    const faces = (await sampleFaces(second, {}))!;
    expect(faces.find((each) => each.me)?.name).toBe("Son");
    const to = (name: string) => faces.find((each) => each.name === name)!.id;
    expect((await openChat(second, { chat: { person: to("Grandfather") } })).messages).toHaveLength(1);
    await hidden(startBackup(second, {}));
    await switchFace(second, { person: to("Mother") });
    expect(await nameOf(second)).toBe("Mother");
    expect((await openChat(second, { chat: { person: to("Grandfather") } })).messages).toHaveLength(0);
    await expect(startBackup(second, {})).rejects.toThrow(NotValid);
  });

  it("starts again with the first records, and takes the old copy away whole", async () => {
    const { name, remove } = await leaveCopy(first, {});
    const again = await enter(name);
    await remove();
    expect(await nameOf(first)).toBeUndefined();
    expect((await myLists(again, {})).map((each) => each.name)).toEqual(["Groceries"]);
    expect(await home.connection.db.select().from(households)).toHaveLength(3);
    expect(kept.size).toBe(3);
  });

  it("limits how many copies are made in a day, and tidies away the old ones only", async () => {
    await enter();
    await enter();
    await expect(enter()).rejects.toThrow(NotValid);
    await home.connection.db.update(households).set({ createdAt: sql`now() - interval '30 days'` }).where(eq(households.sample, "copy"));
    await home.connection.db.execute(sql`update sign_ins set last_used_at = now() - interval '30 days'`);
    expect(await tidySample()).toMatchObject({ removed: 4, failed: 0 });
    expect(await home.connection.db.select().from(households)).toMatchObject([{ sample: "start" }]);
    expect(await nameOf(home.mother)).toBe("Mother");
  });
});
