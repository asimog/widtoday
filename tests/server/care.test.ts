import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { runTool, toolsFor } from "@/agent/tools";
import { personOf } from "@/server/people";
import { seal, unseal } from "@/server/platform/secrets";
import { checkIn, planCheckin, seeCheckins } from "@/server/records/checkins";
import { creationActions, routineToday, tickStep } from "@/server/records/creations";
import { creations } from "@/server/records/creations/tables";
import { addMedicine, changeMedicine, checkMedicine, dosesToday, listMedicines, markDose } from "@/server/records/medicines";
import { medicines } from "@/server/records/medicines/tables";
import { createTaskList } from "@/server/records/tasks";
import { addReminder, dealWith, listReminders, whatIsDue } from "@/server/reminders";
import { freshHome, type TestHome } from "./home";

// 12:30 on a Wednesday in India.
const NOON = new Date("2026-12-16T07:00:00Z");
let home: TestHome;
beforeAll(async () => {
  home = await freshHome();
  vi.useFakeTimers({ now: NOON, toFake: ["Date"] });
});
beforeEach(() => void vi.setSystemTime(NOON));
afterAll(async () => {
  vi.useRealTimers();
  await home.connection.close();
});
const hidden = (work: Promise<unknown>) => expect(work).rejects.toThrow("not_found");

describe("medicines", () => {
  let id: string;
  beforeAll(async () => {
    vi.setSystemTime(new Date("2026-12-15T02:00:00Z"));
    id = (await addMedicine(home.grandfather, { name: "Amlodipine", dose: "One tablet, 5 mg", times: ["20:00", "08:00"], prescribed_by: "Dr Rao", left: 5, refill_at: 4 })).id;
  });

  it("are private to the person, and kept encrypted", async () => {
    expect(await listMedicines(home.grandfather, {})).toMatchObject([{ dose: "One tablet, 5 mg", times: ["08:00", "20:00"], checked: "Not checked yet", mine: true }]);
    for (const other of [home.mother, home.father, home.son]) expect(await listMedicines(other, {})).toEqual([]);
    const [kept] = await home.connection.db.select().from(medicines);
    expect(JSON.stringify(kept)).not.toMatch(/Amlodipine|tablet|Rao/);
  });

  it("never say a dose was taken until someone says so, and keep late apart from on time", async () => {
    const states = async () => (await dosesToday(home.grandfather, {})).map((dose) => dose.state);
    expect(await states()).toEqual(["due", "to_come"]);
    await markDose(home.grandfather, { id, date: "2026-12-16", time: "08:00", answer: "taken" });
    expect(await states()).toEqual(["late", "to_come"]);
    expect((await listMedicines(home.grandfather, {}))[0]).toMatchObject({ left: 4, low: true });
    await markDose(home.grandfather, { id, date: "2026-12-16", time: "08:00", answer: "skipped" });
    expect(await states()).toEqual(["skipped", "to_come"]);
    expect((await listMedicines(home.grandfather, {}))[0]).toMatchObject({ left: 5 });
    await expect(markDose(home.grandfather, { id, date: "2026-12-17", time: "08:00", answer: "taken" })).rejects.toThrow("too early");
    await hidden(markDose(home.grandfather, { id, date: "2026-12-16", time: "09:00", answer: "taken" }));
    await hidden(markDose(home.mother, { id, date: "2026-12-16", time: "08:00", answer: "taken" }));
  });

  it("go back to not checked when what was recorded changes", async () => {
    await checkMedicine(home.grandfather, { id });
    expect((await listMedicines(home.grandfather, {}))[0]!.checked).toMatch(/^Checked by Grandfather/);
    await changeMedicine(home.grandfather, { id, left: 30 });
    expect((await listMedicines(home.grandfather, {}))[0]!.checked).toMatch(/^Checked/);
    await changeMedicine(home.grandfather, { id, dose: "Two tablets" });
    expect((await listMedicines(home.grandfather, {}))[0]).toMatchObject({ dose: "Two tablets", checked: "Not checked yet" });
  });

  it("can't be written by the AI while it works", async () => {
    const person = (await personOf(home.connection.db, home.grandfather))!;
    expect((await toolsFor(home.connection.db, person, "agent")).filter((tool) => tool.feature === "medicines")).toEqual([]);
  });

  it("can be added from a screen, with times as they are typed", async () => {
    await runTool(home.aunt, "screen", "add_medicine", { name: "Vitamin D", dose: "One drop", times: "09:00, 21:00", person: "" });
    expect((await listMedicines(home.aunt, {}))[0]).toMatchObject({ times: ["09:00", "21:00"] });
    await expect(runTool(home.aunt, "screen", "add_medicine", { name: "X", dose: "One", times: "morning" })).rejects.toThrow("like 08:00");
  });
});

describe("the catch-up list", () => {
  it("shows what came due while the app was closed, at its original time, and never makes it twice", async () => {
    await addReminder(home.father, { text: "Collect the parcel", person: home.id("Mother"), date: "2026-12-14", time: "17:30" });
    await addReminder(home.mother, { text: "Call the bank", date: "2026-12-16", time: "18:00" });
    await createTaskList(home.father, { name: "Jobs", tasks: [{ name: "Book the dentist", person: home.id("Mother"), due: "2026-12-15" }] });
    const due = await whatIsDue(home.mother, {});
    expect(due.missed.map((item) => [item.title, item.day, item.time, item.note])).toEqual([
      ["Collect the parcel", "14 Dec", "17:30", "From Father"],
      ["Book the dentist", "Yesterday", "", ""],
    ]);
    expect(due.coming.map((item) => item.title)).toEqual(["Call the bank"]);
    expect((await whatIsDue(home.mother, {})).missed).toEqual(due.missed);
    await dealWith(home.mother, { key: due.missed[0]!.key });
    expect((await whatIsDue(home.mother, {})).missed.map((item) => item.title)).toEqual(["Book the dentist"]);
  });

  it("keeps an unanswered dose as not confirmed, even when it is put aside", async () => {
    const dose = (await whatIsDue(home.grandfather, {})).missed.find((item) => item.kind === "medicine" && item.date === "2026-12-15")!;
    await dealWith(home.grandfather, { key: dose.key });
    vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
    expect((await dosesToday(home.grandfather, {})).map((each) => each.state)).toEqual(["due", "due"]);
  });

  it("tells whoever set a reminder apart from who it is for", async () => {
    expect((await listReminders(home.mother, {})).map((each) => each.text)).toEqual(["Call the bank"]);
    await hidden(addReminder(home.son, { text: "Give me sweets" }));
  });
});

describe("check-ins", () => {
  it("are seen only by those the person chose, who are told only if the person wants that", async () => {
    vi.setSystemTime(new Date("2026-12-15T02:00:00Z"));
    await planCheckin(home.grandfather, { time: "09:00", seen_by: [home.id("Mother")] });
    vi.setSystemTime(NOON);
    expect((await whatIsDue(home.grandfather, {})).missed.filter((item) => item.kind === "checkin")).toHaveLength(1);
    const told = async () => (await whatIsDue(home.mother, {})).missed.filter((item) => item.kind === "checkin").map((item) => item.title);
    expect(await told()).toEqual([]);
    await planCheckin(home.grandfather, { time: "09:00", seen_by: [home.id("Mother")], tell_if_missed: true });
    expect(await told()).toEqual(["Grandfather hasn't checked in", "Grandfather hasn't checked in"]);
    await checkIn(home.grandfather, { feeling: "good", note: "Slept well" });
    expect(await told()).toHaveLength(1);
    expect(await seeCheckins(home.mother, {})).toMatchObject([{ who: "Grandfather", today: true, feeling: "good", note: "Slept well" }]);
    expect(await seeCheckins(home.father, {})).toEqual([]);
  });
});

describe("health, papers and cards about people", () => {
  it("are encrypted, opened only by those who may see them, and found only by name", async () => {
    const { visit, document_record } = creationActions;
    const { id } = await visit.make(home.grandfather, { name: "Heart check", details: { date: "2026-12-20", questions: ["Why am I tired?"] }, share_with: [{ person: home.id("Mother"), can: "see" }] });
    expect(await visit.open(home.mother, { id })).toMatchObject({ questions: ["Why am I tired?"] });
    await hidden(visit.open(home.father, { id }));
    const kept = JSON.stringify(await home.connection.db.select().from(creations));
    expect(kept).not.toContain("tired");
    await visit.change(home.grandfather, { id, details: { said: "Rest more" } });
    expect(await visit.open(home.grandfather, { id })).toMatchObject({ said: "Rest more", questions: ["Why am I tired?"] });
    await document_record.make(home.mother, { name: "House insurance", details: { type: "insurance", kept_at: "Blue folder", who_knows: [home.id("Mother")] } });
    expect((await document_record.list(home.mother, {}))[0]).toMatchObject({ kept_at: "Blue folder", who_knows: [home.id("Mother")] });
  });

  it("can't be read without the key", () => {
    expect(unseal(seal({ a: 1 }))).toEqual({ a: 1 });
    expect(() => unseal(seal({ a: 1 }).replace(/^./, "Z"))).toThrow();
  });
});

describe("steps", () => {
  it("of a dream can be ticked by whoever may add to it", async () => {
    const { id } = await creationActions.dream.make(home.mother, {
      name: "Northern lights", details: { steps: [{ name: "Save" }, { name: "Book" }] }, share_with: [{ person: home.id("Father"), can: "add" }, { person: home.id("Aunt"), can: "see" }],
    });
    await tickStep(home.father, { id, step: 0 });
    expect(await creationActions.dream.open(home.mother, { id })).toMatchObject({ steps: [{ name: "Save", done: true }, { name: "Book" }] });
    await hidden(tickStep(home.aunt, { id, step: 1 }));
    await hidden(tickStep(home.mother, { id, step: 7 }));
  });

  it("of a routine start again each day, and belong to whoever ticked them", async () => {
    const { id } = await creationActions.routine.make(home.grandfather, { name: "Morning", details: { steps: [{ name: "Walk", time: "07:00" }] }, share_with: [{ person: "everyone", can: "see" }] });
    await tickStep(home.grandfather, { id, step: 0 });
    expect(await routineToday(home.grandfather, { id })).toMatchObject([{ name: "Walk", done: true }]);
    expect(await routineToday(home.mother, { id })).toMatchObject([{ done: false }]);
    vi.setSystemTime(new Date("2026-12-17T07:00:00Z"));
    expect(await routineToday(home.grandfather, { id })).toMatchObject([{ done: false }]);
  });
});
