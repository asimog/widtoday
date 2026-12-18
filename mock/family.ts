/**
 * Fills a new, empty home with a made-up family, to try WidToday or to show it. The app never reads
 * this folder and works without it.
 *
 *   npm run mock -- [database address]      (.data/mock by default)
 *
 * With SAMPLE_FAMILY=on, every visitor then gets their own copy of it, without a link.
 */
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { eq, inArray } from "drizzle-orm";
import sharp from "sharp";
import { env } from "@/config/env";
import { connect, isPostgresAddress, setConnection } from "@/server/platform/database";
import { createHousehold, openSession, signIn, type Session } from "@/server/people";
import { households, signIns } from "@/server/people/tables";
import { newCode } from "@/server/people/join";
import { personOf } from "@/server/people";
import { finishUpload, receiveUpload, startUpload } from "@/server/files";
import { checkProgram } from "@/server/programs/check";
import { LEGACY } from "@/components/registry";
import { addToHome, makeApp, recentMade, saveNewModule } from "@/server/programs";
import { toolsFor } from "@/agent/tools";
import { checkIn, planCheckin } from "@/server/records/checkins";
import { creationActions } from "@/server/records/creations";
import { addEvent } from "@/server/records/events";
import { createMoneyBook } from "@/server/records/expenses";
import { addItem, createList } from "@/server/records/lists";
import { addMedicine, checkMedicine } from "@/server/records/medicines";
import { startStory, writePart, choose } from "@/server/records/stories";
import { addDecision } from "@/server/records/planning";
import { createTaskList } from "@/server/records/tasks";
import { addEntry, createTracker } from "@/server/records/trackers";
import { addReminder } from "@/server/reminders";
import { addComment, castVote, makePost, makeVote, react, sendMessage, startGroup } from "@/server/family";
import type { LibraryId } from "@/shared/experiences";
import { addDays } from "@/shared/repeat";
import type { Share } from "@/server/permissions/sharing";
import { recordFamily } from "@/server/records/history";
import { link } from "@/server/records/links";
import { keepStart } from "@/server/programs/starts";
import { placements } from "@/server/programs/tables";
import { recentUse } from "@/server/search/tables";
import { keepRecap, offerToStorybook } from "@/server/family";
import { setFeature } from "@/server/permissions/settings";
import { creations, discoveries, modules, packing, planet, told, watch, week } from "./programs";

const address = process.argv[2] ?? ".data/mock";
// A folder is emptied only when this loader made it: it leaves a mark beside it. Any other folder is left alone.
const mark = `${address.replace(/[\\/]+$/, "")}.sample-family`;
if (!isPostgresAddress(address) && existsSync(address)) {
  if (!existsSync(mark)) throw new Error(`${address} was not made by this loader, so it is left alone. Choose a new folder.`);
  rmSync(address, { recursive: true, force: true });
}
const connection = await connect(address);
await connection.migrate();
setConnection(connection);
const { db } = connection;
if (!isPostgresAddress(address)) writeFileSync(mark, "The folder beside this one holds the made-up sample family. npm run mock may empty it.\n");
// Never beside a real family: the loader refuses any database that already has a household.
if ((await db.select({ id: households.id }).from(households)).length > 0) {
  await connection.close();
  throw new Error("This database already has a household. The sample family needs an empty database of its own.");
}

const zone = "Asia/Kolkata";
const { id: sampleHome, people } = await createHousehold(db, {
  name: "Emma's home", currency: "INR", timeZone: zone,
  people: [{ name: "Emma", role: "owner" }, { name: "Raj", role: "owner_delegate" }, { name: "Aarav", role: "child" }, { name: "Grandpa", role: "grandparent" }],
});
const id = (name: string) => people.find((each) => each.name === name)!.id;
const as = async (name: string) => (await openSession(db, (await signIn(db, id(name), "Sample")).secret))!;
const [emma, raj, aarav, grandpa] = [await as("Emma"), await as("Raj"), await as("Aarav"), await as("Grandpa")];
const all: Share[] = [{ person: "everyone", can: "add" }];
const today = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date());
const day = (away: number) => addDays(today, away);
const firstOfMonth = `${today.slice(0, 8)}01`;

async function make(session: Session, source: string, library: LibraryId = "module", shareWith: Share[] = [], place = true) {
  const person = (await personOf(db, session))!;
  const tools = library === "module" ? await toolsFor(db, person, "screen") : [];
  // These stand for screens the family made before the earlier parts were retired, so a saved screen keeps them.
  const { program, problems } = await checkProgram(source, { tools, mayUse: async () => true, trackerFields: new Map(), hiddenWords: [], kept: LEGACY }, library);
  if (!program) throw new Error(`${source.slice(0, 60)}\n${problems.map((each) => each.message).join("\n")}`);
  const made = await saveNewModule(session, { program, library, shareWith });
  if (place) await addToHome(session, { id: made.id });
  return made.id;
}

// Looks, so everyone is drawn the same everywhere.
const look = { clothes: "trousers", bottom: "#33406f", shoes: "#5a4636", glasses: false } as const;
const looks = {
  Emma: { ...look, age: "adult", hair: "bob", skin: "#eec2a0", hairColour: "#7b4630", top: "#2f9e8f" },
  Raj: { ...look, age: "adult", hair: "short", skin: "#a06a44", hairColour: "#2b2024", top: "#4a6fd8" },
  Aarav: { ...look, age: "child", hair: "curly", skin: "#c48a60", hairColour: "#2b2024", top: "#f2b134", clothes: "shorts" },
  Grandpa: { ...look, age: "elder", hair: "short", skin: "#eec2a0", hairColour: "#d9d6d2", top: "#8a5cd1", glasses: true },
} as const;
for (const [name, drawn] of Object.entries(looks)) await creationActions.character.make(emma, { name, details: { drawn }, share_with: [{ person: "everyone", can: "see" }] });

// Photos. Drawn here, because a made-up family has no real ones.
const photoIds: string[] = [];
const pictures = [["🚲", "The bicycle, 1962", "#f4d9a8"], ["🌻", "Grandma's garden", "#cfe8c0"], ["🏖️", "Goa", "#bfe3f2"], ["🎂", "Aarav turns 8", "#f7cfd8"], ["🐕", "Biscuit", "#e6dcc8"], ["🪁", "Kite day", "#cfe0f7"], ["🌄", "Up early", "#f9d6b0"], ["🎄", "All together", "#cfe3d4"]] as const;
for (const [emoji, caption, colour] of pictures) {
  const [width, height] = emoji.length % 3 === 0 ? [900, 1200] : [1200, 900];
  const picture = (size: number) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${colour}"/><circle cx="50%" cy="46%" r="30%" fill="#fff" opacity=".55"/><text x="50%" y="60%" font-size="${height / 3}" text-anchor="middle">${emoji}</text></svg>`)).resize(size).webp().toBuffer();
  const [whole, small] = [await picture(1200), await picture(400)];
  const started = await startUpload(grandpa, { kind: "photo", type: "image/webp", bytes: whole.byteLength, width, height, caption, previewType: "image/webp", previewBytes: small.byteLength });
  await receiveUpload(grandpa, { id: started.id, part: "file", body: whole });
  await receiveUpload(grandpa, { id: started.id, part: "preview", body: small });
  await finishUpload(grandpa, { id: started.id });
  photoIds.push(started.id);
}

// Everyday life
const month = { every: "month" } as const;
const entry = (kind: "income" | "spending" | "bill", name: string, amount: number, by: string) => ({ kind, name, amount, category: name, date: firstOfMonth, paid_by: id(by), repeats: month });
const money = await createMoneyBook(emma, {
  name: "Home", share_with: [{ person: id("Raj"), can: "change" }],
  entries: [
    entry("income", "Raj's salary", 70000, "Raj"), entry("income", "Emma's work", 25000, "Emma"), entry("bill", "Rent", 22000, "Raj"), entry("spending", "Groceries", 14500, "Emma"),
    entry("spending", "School fees", 12000, "Emma"), entry("bill", "Loan", 9800, "Raj"), entry("spending", "Medicine", 4200, "Raj"), entry("spending", "Travel", 6500, "Raj"),
  ],
});
const groceries = await createList(emma, { name: "Groceries", share_with: all });
for (const name of ["Milk", "Rice", "Tomatoes", "Bread"]) await addItem(emma, { list: groceries.id, name });
const chores = await createTaskList(emma, {
  name: "Chores", share_with: all,
  tasks: [
    { name: "Water the plants", person: id("Aarav"), due: today, repeats: { every: "week" } }, { name: "Take the bins out", person: id("Raj"), due: day(1), repeats: { every: "week" } },
    { name: "Pay the school fees", person: id("Emma"), due: day(5), repeats: month }, { name: "Collect Grandpa's medicine", person: id("Raj"), due: day(3), repeats: month },
  ],
});
for (const [name, date] of [["Aarav's birthday", day(40)], ["Grandpa's birthday", day(12)]] as const) await addEvent(emma, { name, date, kind: "birthday", share_with: all });

// Grandpa's care
const morning = await addMedicine(grandpa, { name: "Amlodipine", dose: "One tablet, 5 mg", times: ["08:00", "20:00"], how: "After food", prescribed_by: "Dr Rao", left: 12, refill_at: 6, share_with: [{ person: id("Emma"), can: "change" }] });
await addMedicine(grandpa, { name: "Vitamin D", dose: "One capsule", times: ["09:00"], share_with: [{ person: id("Emma"), can: "change" }] });
await checkMedicine(emma, { id: morning.id });
await creationActions.visit.make(grandpa, { name: "Dr Rao", details: { date: day(1), time: "10:00", place: "City clinic", bring: ["The blood test"], questions: ["Can I go back to morning walks?"] }, share_with: [{ person: id("Emma"), can: "change" }] });
await planCheckin(grandpa, { time: "09:00", seen_by: [id("Emma")], tell_if_missed: true });
await checkIn(grandpa, { feeling: "good", note: "Slept well" });
await addReminder(grandpa, { text: "Call your sister", person: id("Grandpa"), date: today, time: "00:05" });

// Who to call, and what to know
for (const [name, phone, what_for, emergency] of [["Ambulance", "108", "Any emergency", 1], ["Dr Rao", "+91 00000 00001", "Grandpa's doctor", 2], ["Meera next door", "+91 00000 00002", "Has a spare key", 3], ["Plumber", "+91 00000 00003", "Leaks", undefined]] as const)
  await creationActions.contact.make(emma, { name, details: { phone, what_for, ...(emergency ? { emergency } : {}) }, share_with: all.map((each) => ({ ...each, can: "see" as const })) });
await creationActions.about_person.make(grandpa, { name: "About Grandpa", details: { person: id("Grandpa"), blood_group: "B+", allergies: "Penicillin", conditions: "High blood pressure", doctor: "Dr Rao", hospital: "City clinic" }, share_with: [{ person: id("Emma"), can: "change" }, { person: id("Raj"), can: "see" }] });

// Memories and milestones
for (const [name, text, when, photo] of [["The red bicycle", "I saved for a whole summer. The first ride ended in the river.", "Summer 1962", 0], ["The night train", "Your grandmother shared her oranges with everyone in the carriage.", "The winter of 1974", null], ["The mango tree", "We planted it the week your mother was born.", "1986", 1]] as const)
  await creationActions.memory.make(grandpa, { name, details: { text, when, ...(photo === null ? {} : { photos: [photoIds[photo]!] }) }, share_with: [{ person: "everyone", can: "see" }] });
// Who is related to whom, and the ones who aren't here
await recordFamily(emma, {
  relatives: [
    { name: "Grandma Lila", born: "1948", died: "2016", note: "She grew tomatoes, and sang while she cooked." },
    { name: "Great-grandpa Tom", born: "1919", died: "1994", note: "He kept the trains on time for thirty years." },
    { name: "Dadi Meera", born: "1952", note: "She lives in Jaipur and calls every Sunday." },
  ],
  relations: [
    { name: "Emma", is: "partner", of: "Raj" }, { name: "Aarav", is: "child", of: "Emma" }, { name: "Aarav", is: "child", of: "Raj" },
    { name: "Grandpa", is: "parent", of: "Emma" }, { name: "Grandma Lila", is: "parent", of: "Emma" }, { name: "Grandma Lila", is: "partner", of: "Grandpa" },
    { name: "Great-grandpa Tom", is: "parent", of: "Grandpa" }, { name: "Dadi Meera", is: "parent", of: "Raj" },
  ],
});
const { id: treasured } = await creationActions.object.make(grandpa, { name: "Grandpa's watch", details: { came_from: "His father", description: "It still runs, a little slow." }, share_with: [{ person: id("Emma"), can: "see" }] });
for (const [name, date] of [["First steps", "2019-09-02"], ["Lost a tooth", "2024-05-11"], ["Rode without help", day(-20)]] as const)
  await creationActions.milestone.make(emma, { name, details: { person: id("Aarav"), date }, share_with: [{ person: "everyone", can: "see" }] });
await creationActions.document_record.make(emma, { name: "House insurance", details: { type: "insurance", kept_at: "Blue folder, top shelf", who_knows: [id("Emma")] } });
await creationActions.dependent.make(emma, { name: "Aarav", details: { person: id("Aarav"), needs: [{ what: "School run", how_often: "Every weekday", done_by: id("Emma") }] }, share_with: [{ person: id("Raj"), can: "change" }] });

// What a home owns, and what the two of them have begun to decide. Planning reads the first and keeps only the second.
const both: Share[] = [{ person: id("Raj"), can: "change" }];
const owns = async (kind: "account" | "property" | "pension" | "document_record" | "contact" | "responsibility", name: string, details: Record<string, unknown>) => (await creationActions[kind].make(emma, { name, details, share_with: both })).id;
await owns("property", "Our flat", { type: "Flat", holders: [id("Emma"), id("Raj")], held: "together, and it passes to the other" });
const piano = await owns("property", "Grandma's piano", { type: "Piano", holders: [id("Emma")], held: "alone" });
await owns("account", "Everyday account", { type: "Bank", holders: [id("Emma"), id("Raj")], passes_to_holder: true, kept_at: "Password book, top drawer", who_knows: [id("Emma"), id("Raj")] });
const savings = await owns("account", "Emma's savings", { type: "Savings", holders: [id("Emma")], named: "Dadi Meera", kept_at: "Password book, top drawer", who_knows: [id("Emma")] });
await owns("pension", "Raj's work pension", { provider: "City Works", whose: id("Raj"), named: "Emma", who_knows: [id("Raj")] });
const power = await owns("document_record", "Power of attorney", { type: "instructions", kept_at: "Blue folder, top shelf", who_knows: [id("Emma"), id("Raj")], signed: "In front of two neighbours", last_checked: day(-60) });
await owns("document_record", "Emma's will", { type: "will", kept_at: "With Anita Desai", who_knows: [id("Emma"), id("Raj")], signed: "12 March 2021", last_checked: "2022-01-10" });
await owns("contact", "Anita Desai", { phone: "+91 00000 00004", what_for: "Lawyer", professional: true });
await owns("responsibility", "Grandpa's clinic visits", { done_by: id("Raj"), how_often: "Every month" });
await addDecision(emma, { decision: { kind: "passing", things: [treasured], to: [{ person: id("Aarav") }], held_by: { person: id("Raj") }, until_age: 18 } });
await addDecision(emma, { decision: { kind: "passing", things: [savings], to: [{ person: id("Aarav") }], held_by: { person: id("Raj") }, until_age: 18 } });
await addDecision(emma, { decision: { kind: "acting", role: "money", who: { person: id("Raj") }, for: { person: id("Emma") }, from: "unable", decides: "Dr Rao and Grandpa agree", paper: power, agreed: "yes" } });
await addDecision(raj, { decision: { kind: "wish", words: "Keep the piano in tune, even if nobody plays it.", about: { thing: piano } } });
await addDecision(emma, { decision: { kind: "wish", words: "If I'm gone, I hope you find someone who makes you laugh." }, only_me: true });

// Homes
const goa = await createList(emma, { name: "Goa", share_with: [] });
for (const name of ["Sun cream", "Swimming things", "The blue kite"]) await addItem(emma, { list: goa.id, name });
const unused = await make(emma, packing(goa.id));
const start = async (session: Session, ids: string[]) => keepStart(session, { page: "home", modules: ids });
// The newest goes first on a home, so the order here is the other way round.
await start(emma, [await make(emma, modules.groceries(groceries.id), "module", [{ person: id("Raj"), can: "add" }]), await make(emma, modules.chores(chores.id)), await make(emma, modules.month(money.id), "module", [])].reverse());
// Nobody has looked at the packing list since the holiday.
const longAgo = new Date(Date.now() - 90 * 86_400_000);
await db.update(placements).set({ createdAt: longAgo }).where(eq(placements.moduleId, unused));
await db.update(recentUse).set({ at: longAgo }).where(eq(recentUse.thingId, unused));
await setFeature(emma, { feature: "trackers", person: id("Aarav"), answer: "on" });
const reading = await createTracker(aarav, { name: "Reading", fields: [{ key: "pages", label: "Pages", type: "number" }], share_with: [{ person: id("Grandpa"), can: "add" }] });
for (const [index, pages] of [4, 6, 5, 9, 12].entries()) await addEntry(aarav, { tracker: reading.id, date: day(index - 5), values: { pages } });
await start(aarav, [await make(aarav, modules.stars(reading.id)), await make(aarav, discoveries.water, "discover")].reverse());
for (const source of [discoveries.falling, discoveries.mars, discoveries.floating, discoveries.gold]) await make(aarav, source, "discover", [], false);
for (const source of [creations.card, creations.music]) await make(aarav, source, "make", [], false);
await start(grandpa, [await make(grandpa, modules.memories()), await make(grandpa, modules.photos()), await make(grandpa, modules.medicines())].reverse());
const turned = await make(grandpa, watch(photoIds[0]!), "treasure", [{ person: "everyone", can: "see" }], false);
await link(grandpa, { from: { thing: turned }, kind: "about", to: { thing: treasured } });

// An app about one subject
await makeApp(aarav, { title: "Molecules", subject: "molecules", icon: "🧪", modules: [(await recentMade(aarav, {})).find((each) => each.title.includes("water"))!.id] });

// Stories
const see: Share[] = [{ person: "everyone", can: "see" }];
const toldIds: Partial<Record<"storybook" | "cinematic" | "dream", string>> = {};
for (const { title, theme, words, scene } of Object.values(told)) {
  const owner = theme === "storybook" ? grandpa : emma;
  const { id: story } = await startStory(owner, { title, theme, share_with: see });
  toldIds[theme] = story;
  const library = { storybook: "book", cinematic: "slides", dream: "dream" } as const;
  const { program, problems } = await checkProgram(scene, { tools: [], mayUse: async () => true, trackerFields: new Map(), hiddenWords: [] }, library[theme]);
  if (!program) throw new Error(problems.map((each) => each.message).join("\n"));
  await writePart(owner, { id: story, key: "1", narrative: words, scene: program });
}
// The family's shelf, and one thing waiting for its maker to say yes
await offerToStorybook(grandpa, { id: toldIds.storybook! });
await offerToStorybook(aarav, { id: toldIds.cinematic! });
const { program: ours, problems: wrong } = await checkProgram(week.scene, { tools: [], mayUse: async () => true, trackerFields: new Map(), hiddenWords: [] }, "slides");
if (!ours) throw new Error(wrong.map((each) => each.message).join("\n"));
const { id: weekly } = await startStory(emma, { title: "Our week", theme: "cinematic", share_with: see });
await writePart(emma, { id: weekly, key: "1", narrative: week.words, scene: ours });
await keepRecap(emma, { story: weekly });
const { id: lost } = await startStory(aarav, { title: planet.title, theme: planet.theme, shape: planet.shape, share_with: see });
for (const key of Object.keys(planet.parts)) {
  const { program, problems } = await checkProgram(planet.source(key), { tools: [], mayUse: async () => true, trackerFields: new Map(), hiddenWords: [] }, "guided");
  if (!program) throw new Error(problems.map((each) => each.message).join("\n"));
  await writePart(aarav, { id: lost, key, narrative: planet.parts[key]![0], scene: program });
}
await choose(aarav, { id: lost, choice: "look", placeVersion: 0 });

// The family together
await sendMessage(grandpa, { chat: { person: id("Aarav") }, text: "How is the new tooth?" });
await sendMessage(aarav, { chat: { person: id("Grandpa") }, text: "Wobbly! Can we read tonight?" });
const { id: group } = await startGroup(emma, { name: "Sunday lunch", people: [id("Raj"), id("Grandpa")] });
await sendMessage(emma, { chat: { group }, text: "Who is cooking on Sunday?" });
await sendMessage(raj, { chat: { group }, text: "Let's vote." });
const { id: vote } = await makeVote(raj, { question: "What shall we have on Sunday?", options: ["Biryani", "Pasta", "Dosa"], share_with: [{ person: id("Emma"), can: "see" }, { person: id("Grandpa"), can: "see" }] });
await castVote(raj, { id: vote, option: "Biryani" });
await start(raj, [await make(raj, modules.lunch(vote))]);
const { id: post } = await makePost(emma, { text: "Aarav rode his bicycle without any help today!" });
await react(grandpa, { post, emoji: "❤️" });
await addComment(grandpa, { post, text: "Just like me, and I hope he stays out of the river." });

// The sign-ins used to fill the home belong to nobody.
await db.delete(signIns).where(inArray(signIns.personId, people.map((each) => each.id)));
// Every visitor's copy starts from this one, and only from this one.
await db.update(households).set({ sample: "start" }).where(eq(households.id, sampleHome));

console.log("\nThe sample family is ready. Each link works once:\n");
for (const each of people) console.log(`  ${each.name.padEnd(8)} ${env().appAddress}/join/${(await newCode(db, each.id, id("Emma"))).code}`);
await connection.close();
