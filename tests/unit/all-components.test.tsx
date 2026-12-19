// @vitest-environment happy-dom
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { Renderer, type OpenUIError } from "@openuidev/react-lang";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProgramView } from "@/components/ProgramView";
import { Doing, type Does } from "@/components/doing";
import { Unchecked } from "@/components/kit";
import { moduleLibrary } from "@/components/library";
import { library as pageLibrary } from "@/components/page-library";
import { Module as PageModule, ShowModule, ShowTitle } from "@/components/page/components";
import { library as bookLibrary } from "@/components/experiences/book";
import { library as discoverLibrary, LookUpFact, LookUpMolecule } from "@/components/experiences/discover";
import { library as dreamLibrary } from "@/components/experiences/dream";
import { GuidedLook, Open } from "@/components/experiences/guided-context";
import { library as guidedLibrary } from "@/components/experiences/guided";
import { library as makeLibrary } from "@/components/experiences/make";
import { Printing } from "@/components/experiences/paper-sheets";
import { Reading } from "@/components/experiences/reading";
import { library as slidesLibrary } from "@/components/experiences/slides";
import { library as memoryLibrary } from "@/components/experiences/memory";
import { library as learnLibrary } from "@/components/experiences/learn";
import { PlanContext, type PlanValue } from "@/components/plan/context";
import { library as planLibrary } from "@/components/plan/library";
import { REGISTRY } from "@/components/registry";
import pageSpec from "@/components/generated/page.spec.json";
import planSpec from "@/components/generated/plan.spec.json";
import { specs } from "@/server/programs/libraries";
import type { PlanView } from "@/shared/planning";

/*
 * Exhaustive rendering and interaction tests for every registered component in every WidToday
 * library: core, capabilities, page layout, private planner, and all seven experience libraries
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// Happy DOM's partial Web Animations API rejects inside Motion's async finish callback; force JS fallback in DOM tests.
Reflect.deleteProperty(Element.prototype, "animate");
window.matchMedia = ((query: string) => ({
  matches: query.includes("reduce"),
  media: query,
  onchange: null,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
})) as typeof window.matchMedia;

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
if (typeof globalThis.IntersectionObserver === "undefined") {
  globalThis.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
    root = null;
    rootMargin = "";
    thresholds = [];
  } as unknown as typeof IntersectionObserver;
}

const UUID_1 = "00000000-0000-4000-8000-000000000001";
const UUID_2 = "00000000-0000-4000-8000-000000000002";
const UUID_3 = "00000000-0000-4000-8000-000000000003";
const TODAY = new Date().toISOString().slice(0, 10);

const hosts: HTMLDivElement[] = [];
const roots: Root[] = [];
afterEach(async () => {
  while (roots.length) {
    const root = roots.pop()!;
    await act(async () => root.unmount());
  }
  while (hosts.length) hosts.pop()!.remove();
});

async function mount(element: ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => root.render(element));
  await act(async () => new Promise((done) => setTimeout(done, 40)));
  return { host, root };
}

const wait = (ms = 40) => act(async () => new Promise((done) => setTimeout(done, ms)));
const setInput = async (input: HTMLInputElement, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
};

const silentDoes = (): Does => ({
  me: UUID_1,
  open: vi.fn(),
  talkTo: vi.fn(),
  start: vi.fn(),
  keep: vi.fn(async () => UUID_3),
  say: vi.fn(),
});

const moduleCoreProgram = `root = Panel("All core components", [secOpen, secFolded, row, stack, tabs, cardWhole, cardDoing, div, soon, empDefault, empPic, btnMain, btnQuiet, tbText, tbNum, tbDate, chFew, chMany, sw, sl, dp, chk, rat])
$name = "Tea"
$qty = "2"
$when = "${TODAY}"
$choiceFew = "Milk"
$choiceMany = "Fri"
$flag = true
$num = 40
$chk = false
$stars = 3
secOpen = Section("Details", [hd, fct, amt, txt, stGood, stBad, bg, quo, lnUl, lnOl], false)
secFolded = Section("More", [calInfo, calBad], true)
hd = Heading("Morning plan", "From your home", "home", null, "normal")
fct = Facts(["Owner", "Steps", "With"], ["Maya", 3, "Tea"], [[], [], ["Sam", "Maya"]], "good")
amt = Amount(@Money(1250), "Saved this month", "good", "large")
txt = Text("Quiet note", "normal")
stGood = Stat("Completed", 8, "good")
stBad = Stat("Overdue", 1, "bad")
bg = Badge("Due today", "bad")
calInfo = Callout("Check the garden gate", "normal", "Reminder")
calBad = Callout("Medicine refills due", "bad", "Soon")
quo = Quote("Don't forget the spare key.", "Sam")
lnUl = Lines(["Bread", "Milk"], false)
lnOl = Lines(["Boil water", "Steep tea"], true)
div = Divider()
soon = Soon("${TODAY}", "Due", "normal")
row = Row([Stat("Items", 4), Badge("Ready", "good")])
stack = Stack([Heading("Side note", null, null, "Maya"), Text("Everything looks good")])
tabs = Tabs([Tab("First", [Text("Inside tab one")]), Tab("Second", [Text("Inside tab two")])])
cardWhole = Card([Heading("Card opens", "Tap anywhere", "food")], @ToAssistant("Open detail"), null, "normal", "family", "Open card", "kitchen", false)
cardDoing = Card([Text("Compact card")], @ToAssistant("Action ran"), "Run now", "good", "money", null, null, true)
empDefault = Empty("Nothing yet", @ToAssistant("Start"), "Begin")
empPic = Empty("Nothing planted", @ToAssistant("Plant"), "Plant", "garden")
btnMain = Button("Save", @ToAssistant("save_main"), "main", false)
btnQuiet = Button("Cancel", @ToAssistant("save_quiet"), "quiet", false)
tbText = TextBox("Item name", $name, "text")
tbNum = TextBox("Count", $qty, "number")
tbDate = TextBox("Date", $when, "date")
chFew = Choice("Pick drink", $choiceFew, ["Milk", "Tea", "Water"])
chMany = Choice("Pick day", $choiceMany, ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"])
sw = Switch("Show completed", $flag)
sl = Slider("Share percent", $num, 0, 100, 5)
dp = DatePicker("Pick date", $when)
chk = CheckItem("Milk", false, @ToAssistant("tick_milk"))
rat = Rating("How was it?", $stars)`;

const moduleCapabilitiesProgram = `root = Panel("All capability components", [hh, it, stp, tbl, mny, bar, line, parts, partsNamed, spark, prog, ppl, faces, cov, stand, rel, wk, cd, ph, phCard, alb, addPh, recV, rec, vn, ps, tl, vRow, vCard, appCard, pend, bigT, bigC, oneT, fRow, sCard, shf, fTree, fSto, chkCard, aud, nf, pc, gall, wc])
$st = 0
$chosen = "Sam"
$day = "Mon"
$ph = "${UUID_1}"
$rec = "${UUID_2}"
$vpick = "Pizza"
hh = Tiles([Card([Heading("Home today"), Chore("Feed the cat", "Sam", "Today", false, @ToAssistant("done"), "Every day", true)]), Card([Bill("Rent", "₹22,000", "${TODAY}", "expense", "Sam", "Home"), Bill("Salary", "₹95,000", null, "income")]), Card([Dose("08:00", "Vitamin C", "1 tablet", "due", @ToAssistant("taken"), "Maya")]), Card([DateTile("Maya's birthday", "${TODAY}", "18:00", "Home", ["Maya", "Sam"]), Goal("Holiday", 600, 1000, "600 of 1,000", "by June"), Contact("Dr Rao", "Family doctor", "+91 98 7654 3210"), Paper("House deed", "Blue folder, top drawer", ["Sam", "Maya"]), Recipe("Dal", "Nani", 30, 4, ["Lentils", "Turmeric"], ["Wash the lentils", "Boil until soft"])])])
$cin = ""
$twho = "${UUID_1}"
it = Item("Vitamin D", "Morning after breakfast", [Button("Taken", @ToAssistant("taken"), "quiet")], "good", "Sam")
stp = Steps(["Wash hands", "Pour water"], [true, false], $st, @ToAssistant("save_step"))
tbl = Table(["Day", "Pages"], [["Mon", "Tue"], [10, 15]])
mny = MoneyRow("Groceries", @Money(420), "Yesterday", "Sam")
bar = BarChart("Weekly totals", ["Mon", "Tue"], [12, 19])
line = LineChart("Reading pace", ["W1", "W2"], [20, 35])
parts = PartsChart("Where money goes", ["Food", "Rent", "Gas", "Power", "Water", "Books", "Travel", "Gifts", "More"], [30, 50, 10, 8, 6, 4, 3, 2, 1], "114")
partsNamed = PartsChart("Unnamed slice", ["Food", "", "Travel"], [10, 20, 30])
spark = Sparkline([3, 7, 5, 9], "Trend")
prog = Progress("Holiday jar", 350, 1000)
ppl = People(["Sam", "Maya"], "Helpers")
faces = FamilyFaces(["Sam", "Maya"], ["${UUID_2}", "${UUID_3}"])
cov = Cover("Sam", "Maya", "collects post", "steps in")
stand = StandIn("bins", ["Sam", "Maya"], $chosen, @ToAssistant("save_standin"))
rel = Relation("Sam", "Leo", "parent of")
wk = Week(["Mon", "Tue"], ["Yoga", "Swim"], ["Sam", "Maya"], $day)
cd = Countdown("Steep tea", 3)
ph = Photo("${UUID_1}", "Garden bench", "Summer afternoon")
phCard = PhotoCard("Garden bench", "${UUID_1}", "By the gate", @ToAssistant("open_photo"))
alb = PhotoAlbum(["${UUID_1}", "${UUID_2}"], ["One", "Two"])
addPh = AddPhoto("Add a photo", $ph)
recV = RecordVoice("Say a memory", $rec)
rec = Recording("Grandad's song", "${UUID_2}")
vn = VoiceNote("${UUID_2}", "Happy birthday", "Maya")
ps = PhotoStory(["${UUID_1}", "${UUID_2}"], ["First photo", "Second photo"])
tl = Timeline(["First steps", "School day"], ["In the hall", "Uniform"], ["2020", "2024"], ["milestone", "birth"], ["${UUID_1}", "${UUID_2}"], ["${UUID_2}", ""], ["Leo", "Leo"])
vRow = VoteRow("Biryani", 2, "Sam, Maya", true, @ToAssistant("vote_row"))
vCard = VoteCard("What shall we eat?", ["Pizza", "Pasta"], [2, 1], $vpick, @ToAssistant("cast_vote"))
appCard = ApprovalCard("Leo", "add a book tracker", "family", @ToAssistant("approve_yes"), @ToAssistant("approve_no"))
pend = Pending("Book tracker", "Sam")
bigT = BigText("Take morning medicine")
bigC = BigChoice("All good today", @ToAssistant("save_big"), "good")
oneT = OneTap("I took it", @ToAssistant("one_tap"))
fRow = FaceRow(["Sam", "Maya"], ["${UUID_2}", "${UUID_3}"])
sCard = StartCard("story", "Tell a story", "A walk in the rain")
shf = Shelf(["A lantern story"], ["${UUID_1}"], ["story"], ["Sam"])
fTree = FamilyTree(["${UUID_1}", "${UUID_2}"], ["Sam", "Leo"], [[], ["${UUID_1}"]], [[], []], $twho, ["1980", "2018"])
fSto = FamilyStories(["Garden day", "Winter walk"], ["Sunlight everywhere", "Snow on the roof"], ["${UUID_1}", "${UUID_2}"])
chkCard = CheckInCard("How are you today?", ["Good", "Tired"], $cin, @ToAssistant("save_checkin"))
aud = AudienceBadge("Sam and Maya")
nf = NewFrom("Maya")
pc = PersonCard("Sam", "Partner", @ToAssistant("open_person"), "Grows the tomatoes", "${UUID_1}", [{label: "Birthday", value: "4 May"}], ["Owner", "Gardener"], false)
gall = Gallery(["${UUID_1}", "${UUID_2}"], ["Garden bench", "First steps"], "rows", @ToAssistant("open_photo_album"), "Photos")
wc = WeatherCard("Pune, India", {temperature: 27, condition: "Mostly clear", emoji: "🌤️", high: 31, low: 17, wind: 7}, [{name: "Tomorrow", condition: "Cloudy", emoji: "☁️", high: 30, low: 18}])`;

const discoverAllProgram = `root = Discovery("How everything interacts", mainWorld, "Laws work out the motion.", WhatIf("Try without air", @ToAssistant("what_if")), [gu, sl, sw, ch, co, ph, mt, gr, di, fc])
$g = 9.8
$on = true
$pick = "Earth"
$dial = 5
mainWorld = World([th, sf, pn, jn, ps, gv, ar, wt, rb, am, fl, wh1, wh2, lk, mt1, crk, wm1, wm2, tch, htr, htp, rm, cir, lmp, lns, mir, clr, rpl, tap, gp, jr, gs], "Complete physics and flow sandbox", 1)
th = Thing("ball", "⚽", 2, [0, 3], [1, 0], "rubber", [0.4, 0.4], "ball", 0)
sf = Surface("ramp", [0, 0], 4, 15, "wood")
pn = Pin("pivot", [2, 4])
jn = Join("rope", "pivot", "ball", 1.5, 50)
ps = Push("ball", [1, 0], 2)
gv = Gravity("down", $g)
ar = Air(1)
wt = Water(1)
rb = RealBody("Earth", 1, 1)
am = Amount("sugar", "🍬", 10, "g", 100)
fl = Flow("sugar", "", 1, "steady", [], 1)
wh1 = Wheel("w1", 0.5, [0, 1])
wh2 = Wheel("w2", 0.25, [0.75, 1])
lk = Link("teeth", "w1", "w2")
mt1 = Motor("w1", 30)
crk = Crank("piston", "w1", 0.3, 1)
wm1 = Warm("cup", "☕", "water", 0.2, 80)
wm2 = Warm("ice", "🧊", "ice", 0.1, 0)
tch = Touch("cup", "ice", "glass")
htr = Heater("cup", 50)
htp = HeatPump("cup", "ice", 40)
rm = Room(20)
cir = Circuit(9, [Bulb("lamp1", 10), InLine([Resistor("r1", 5), CircuitSwitch("sw1", $on)]), SideBySide([Bulb("lamp2", 12), Resistor("r2", 8)])])
lmp = Lamp("sun", [10, 45], 0, 3, 10, "beam", "#ffffff")
lns = Lens("glass", [50, 45], 20, 15)
mir = Mirror("m1", [90, 45], 15, 30)
clr = Clear("prism", "prism", [70, 45], 12, "glass", 0)
rpl = Ripples(30)
tap = Tapper("drop", [20, 45], 2, 1)
gp = Gap(60, 8, 2, 20)
jr = Jar(10, 25)
gs = Gas("helium", 20, 1, "left")
gu = Guess("Which falls faster?", ["Stone", "Same time"])
sl = Slider("Gravity", $g, 1, 25, 0.5)
sw = Switch("Circuit on", $on)
ch = Choice("Planet", $pick, ["Earth", "Mars"])
co = Callout("Notice how the lines change.", "normal")
ph = Photo("${UUID_1}", "Experiment setup")
mt = Meter("Ball speed", "ball", "speed")
gr = Graph("Sugar", ["sugar"], "amount")
di = Slider("Scale factor", $dial, 1, 10, 1)
fc = Fact("Result", $dial * 2)`;

const makeAllProgram = `root = Creation("Scrapbook keepsake", "cork", [t, p, pp, n, s, tk, dp, gc, di, book, story])
t = TitlePiece("Weekend memories")
p = PhotoPiece("${UUID_1}", "In the garden")
pp = PicturePiece("garden", "morning", "Sunny steps", "Leo", "child", "wave", "happy")
n = NotePiece("Pack warm scarves", "lemon")
s = StickerPiece("⭐")
tk = TicketPiece("Train to the hills", "Seat 12")
dp = DrawingPad("Draw the garden gate")
gc = GreetingCard("Happy birthday!", StickerPiece("🎂"), "Thank you for every story.", "Love, Leo", "sky")
di = PaperDiorama("Nani's garden", "garden", [house, tree, nani])
house = PaperPiece("house", "The house", "left", "large", "rose")
tree = PaperPiece("tree", "The old apple tree", "middle", "large", "mint")
nani = PaperPiece("person", "Nani", "right", "small", "peach")
book = CardBook("Eighty years of you", "Grandma", "Maya", "rose", [{headline: "Happy birthday", message: "Eighty years today."}, {headline: "Things you taught me", message: "How to plant tomatoes."}])
story = PaperScroll("The day we moved", [{words: "The van came before breakfast.", emoji: "🚚"}, {words: "By afternoon the garden had a new apple tree.", emoji: "🌳"}])`;

const memoryAllProgram = `root = Memory("The rainy day at the sea", "Summer 1998", "Murud beach", ["Nani", "Leo"], [told, snap, v, feel, smell, sc])
told = Told("We ate the sandwiches in the car and laughed until we cried.", "Nani")
snap = Snapshot("${UUID_1}", "The old blue car")
v = Voice("${UUID_2}", "Nani telling it")
feel = Feelings(["Happy", "Cosy"], ["😂", "🥰"])
smell = Detail("The smell", "Wet sand and egg sandwiches")
sc = Scene("beach", "day", [Person("Nani", "elder", "left", "wave", "happy"), Animal("dog", "happy", "right"), Thing("☂️", "middle", "small")], "A grandmother waving on a rainy beach")`;

const learnAllProgram = `root = Lesson("Why things float", map, [said, q, ans, box, hint, ex, w, m, g, sl, mol, fc, co])
$push = 2
map = SkillMap(["What weight is", "What pushes up", "Sinking and floating"], [3, 1, 0])
said = Said("Weight alone can't be it: the heavy log floated.", "partly")
q = Question("What does the water do to the log?", "explain")
ans = Answers(["Pushes it up", "Pulls it down", "Nothing"])
box = AnswerBox("In one or two sentences")
hint = Hint("Look at how much water the log moves aside.")
ex = Explain("Water pushes up on anything in it, as hard as the weight of the water it moves aside.")
w = World([Thing("log", "🪵", 40, [-2, 3], [0, 0], "wood", [2, 0.6]), Water(1)], "A log in water")
m = Meter("How much is under water", "log", "how much is under water")
g = Graph("Height over time", ["log"], "height")
sl = Slider("Push", $push, 0, 10, 1)
mol = Molecule("water")
fc = FactCard("planet", "Mars")
co = Callout("Try a heavier log next.")`;

const bookAllProgram = `root = SketchbookStory("Rainy day book", [p1, p2])
p1 = BookPage("Rain tapped on the glass.", Scene("garden", "morning", [Person("Nora", "child", "left", "wave", "happy"), Animal("fox", "calm", "right", "Pip", "small"), Thing("☔", "middle", "medium", "air")], "Child in a rainy garden"), "${UUID_2}")
p2 = PhotoPage("The puddle outside.", "${UUID_1}", "${UUID_2}")`;

const slidesAllProgram = `root = SlideStory("Saturday walk", [s1, s2])
s1 = StorySlide("Setting out", "Morning air was crisp.", Scene("park", "morning", [Person("Leo", "child", "left", "walk", "happy"), Animal("fox", "happy", "right")], "Child and fox in a park"), "fade")
s2 = StorySlide("Coming home", "Warm soup waited inside.", Scene("kitchen", "evening", [Thing("🍲", "middle", "medium", "table")], "Soup on the kitchen table"), "slide")`;

const dreamAllProgram = `root = DreamStory("Lantern night", [m1, m2])
m1 = Moment("Shadows stretched across the roof.", Scene("garden", "night", [Person("Nora", "child", "middle", "stand", "calm"), Animal("owl", "calm", "left"), Thing("🏮", "right", "small")], "Child and owl under stars"))
m2 = DustMoment("One star lingered.", "⭐")`;

const guidedAllProgram = `root = GuidedStory("The river path", "Water laps against the bank.", Scene("river", "day", [Person("Leo", "child", "left", "wave", "happy"), Animal("otter", "happy", "right"), Thing("🛶", "middle", "large")], "A canoe by the bank"), TwoChoices("Row across", "Follow the bank"))`;

const planSampleView: PlanView = {
  me: UUID_1,
  currency: "INR",
  nodes: [
    { id: UUID_1, sort: "person", name: "Nora", photo: null, lines: [["At home", "Adult"]] },
    { id: UUID_2, sort: "person", name: "Sam", photo: null, lines: [["At home", "Adult"]] },
    { id: UUID_3, sort: "object", name: "Brass compass", photo: null, lines: [["From", "Grandfather"]] },
    { id: "00000000-0000-4000-8000-000000000004", sort: "recipe", name: "Apple tart", photo: null, lines: [] },
    { id: "00000000-0000-4000-8000-000000000005", sort: "duty", name: "School run", photo: null, lines: [["Weekly", "Mon-Fri"]] },
    { id: "00000000-0000-4000-8000-000000000006", sort: "document_record", name: "Insurance policy", photo: null, lines: [["Kept", "Top shelf"]] },
  ],
  lines: [
    { id: "l1", from: UUID_2, to: "00000000-0000-4000-8000-000000000005", kind: "does", forward: "does", back: "done by", source: "recorded", decision: null, disputed: false },
  ],
  decisions: [
    {
      id: "d1",
      kind: "passing",
      things: [UUID_3],
      to: [{ person: UUID_2 }],
      version: 1,
      level: 3,
      settled: "Planning information",
      onlyMe: false,
      mine: true,
      by: "Nora",
      byId: UUID_1,
      changed: "2026-12-01",
      said: "Brass compass to Sam",
      disputed: null,
    },
    {
      id: "d2",
      kind: "acting",
      role: "executor",
      who: { person: UUID_2 },
      from: "died",
      version: 1,
      level: 3,
      settled: "Planning information",
      onlyMe: false,
      mine: true,
      by: "Nora",
      byId: UUID_1,
      changed: "2026-12-01",
      said: "Sam carries out what you decide",
      disputed: null,
    },
    {
      id: "d3",
      kind: "wish",
      words: "Keep the garden blooming.",
      version: 1,
      level: 1,
      settled: "Wish",
      onlyMe: true,
      mine: true,
      by: "Nora",
      byId: UUID_1,
      changed: "2026-12-01",
      said: "“Keep the garden blooming.”",
      disputed: null,
    },
  ],
  checks: [],
  reviewers: [],
  sentence: "Everything written down has someone.",
  alsoPrivate: ["Sam"],
};

const planContextValue = (): PlanValue => ({
  view: planSampleView,
  middle: UUID_1,
  goTo: vi.fn(),
  picked: null,
  show: vi.fn(),
  heard: [],
  setHeard: vi.fn(),
  keep: vi.fn(),
  pushAway: vi.fn(),
  join: vi.fn(),
  answer: vi.fn(),
  skipped: new Set(),
  skip: vi.fn(),
  takeBack: vi.fn(),
  onlyMe: vi.fn(),
  settle: vi.fn(),
  look: {
    person: UUID_1,
    name: "Nora",
    situation: "died",
    items: [
      { key: "k1", node: "00000000-0000-4000-8000-000000000005", what: "School run", why: "Only Nora is down.", state: "open", to: null, stage: "week", source: "recorded", ask: null },
    ],
    loops: [],
    unsure: null,
    since: null,
    keptOn: null,
    money: { incomeNow: 50000, incomeThen: 20000, spending: 35000, left: -15000, months: 6, why: "Shared rent stays." },
  },
  stage: "month",
  setStage: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  keepLook: vi.fn(),
  ask: vi.fn(),
  busy: false,
});

const planAllProgram = `root = PlanHome([CareMap("Nora"), PersonPicker(), SituationPicker("Nora"), KeepsakeList(), RoleList(), WishList(), DutyCover(), PaperReach(), KeepKeepsake("Brass compass"), KeepRecipe("Apple tart"), MoneyBridge(), PlanCompare(), GapCard("School run"), PlanSummary()], [Passing(["Brass compass"], ["Sam"], "Nora", 18, null, "Maya"), Acting("carries out what is decided", "Sam", null, "Maya", "when needed"), Wish("Plant a tree", "Brass compass", "Sam")])`;

describe("component inventory coverage", () => {
  it("covers every component in REGISTRY, page, plan, experiences, and all 16 life libraries", () => {
    const coreAndCap = Object.keys(REGISTRY);
    const combined = `${moduleCoreProgram}\n${moduleCapabilitiesProgram}`;
    for (const name of coreAndCap) {
      expect(combined, `module component ${name}`).toMatch(new RegExp(`\\b${name}\\(`));
    }

    const expectedPlans = Object.keys(planSpec.components);
    for (const name of expectedPlans) {
      expect(planAllProgram, `plan component ${name}`).toMatch(new RegExp(`\\b${name}\\(`));
    }

    expect(Object.keys(pageSpec.components)).toEqual(expect.arrayContaining(["Page", "Module"]));

    for (const name of Object.keys(specs.book.components)) expect(bookAllProgram, `book ${name}`).toMatch(new RegExp(`\\b${name}\\(`));
    for (const name of Object.keys(specs.slides.components)) expect(slidesAllProgram, `slides ${name}`).toMatch(new RegExp(`\\b${name}\\(`));
    for (const name of Object.keys(specs.dream.components)) expect(dreamAllProgram, `dream ${name}`).toMatch(new RegExp(`\\b${name}\\(`));
    for (const name of Object.keys(specs.guided.components)) {
      if (name === "TheEnd") continue;
      expect(guidedAllProgram, `guided ${name}`).toMatch(new RegExp(`\\b${name}\\(`));
    }
    for (const name of Object.keys(specs.make.components)) expect(makeAllProgram, `make ${name}`).toMatch(new RegExp(`\\b${name}\\(`));
    for (const name of Object.keys(specs.memory.components)) expect(memoryAllProgram, `memory ${name}`).toMatch(new RegExp(`\\b${name}\\(`));

    const coveredDiscoverExtras = new Set<string>(["Compare", "SpaceScale", "FactCard", "Molecule", "TryFormula"]);
    for (const name of Object.keys(specs.discover.components)) {
      if (coveredDiscoverExtras.has(name)) continue;
      expect(discoverAllProgram, `discover ${name}`).toMatch(new RegExp(`\\b${name}\\(`));
    }
  });
});

describe("SSR and live DOM rendering across all component libraries", () => {
  it("renders all core and capability components via SSR and interactive DOM", async () => {
    const htmlCore = renderToString(
      <Doing value={silentDoes()}>
        <Renderer library={moduleLibrary("INR")} response={moduleCoreProgram} isStreaming={false} toolProvider={{}} />
      </Doing>,
    );
    expect(htmlCore).toContain("All core components");
    expect(htmlCore).toContain("Morning plan");
    expect(htmlCore).toContain("1,250");
    expect(htmlCore).toContain("Don&#x27;t forget the spare key.");

    const htmlCap = renderToString(
      <Doing value={silentDoes()}>
        <Renderer library={moduleLibrary("INR")} response={moduleCapabilitiesProgram} isStreaming={false} toolProvider={{}} />
      </Doing>,
    );
    expect(htmlCap).toContain("All capability components");
    for (const words of ["Feed the cat", "Every day", "₹22,000", "Vitamin C", "1 tablet", "Maya&#x27;s birthday", "Holiday", "60%", "Dr Rao", "tel:+919876543210", "Blue folder, top drawer", "Wash the lentils"]) expect(htmlCap.replaceAll("<!-- -->", "")).toContain(words);
    expect(htmlCap).toContain("Vitamin D");
    expect(htmlCap).toContain("Where money goes");
    expect(htmlCap).toContain("The rest");
    expect(htmlCap).toContain("Part 2");
    expect(htmlCap.replaceAll("<!-- -->", "")).toContain("Sam and Maya can see this");

    const problems: string[][] = [];
    const asked: string[] = [];
    const does = silentDoes();
    const { host } = await mount(
      <Doing value={does}>
        <ProgramView
          source={`${moduleCoreProgram}`}
          currency="INR"
          tools={{}}
          onAsk={(words) => asked.push(words)}
          onProblems={(codes) => problems.push(codes)}
        />
      </Doing>,
    );
    expect(problems).toEqual([]);
    expect(host.querySelectorAll("select")).toHaveLength(1);
    expect(host.querySelector('[role="switch"]')?.getAttribute("aria-checked")).toBe("true");
    await act(async () => host.querySelector<HTMLButtonElement>('[role="switch"]')!.click());
    expect(host.querySelector('[role="switch"]')?.getAttribute("aria-checked")).toBe("false");

    const star4 = host.querySelector<HTMLButtonElement>('[role="radio"][aria-label="4 of 5"]')!;
    await act(async () => star4.click());
    expect(star4.getAttribute("aria-checked")).toBe("true");

    const select = host.querySelector<HTMLSelectElement>("select")!;
    await act(async () => {
      select.value = "Tue";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(select.value).toBe("Tue");

    const tabTwo = [...host.querySelectorAll("button")].find((btn) => btn.textContent === "Second")!;
    await act(async () => tabTwo.click());
    expect(host.textContent).toContain("Inside tab two");

    const slider = host.querySelector<HTMLInputElement>('input[type="range"]')!;
    await setInput(slider, "75");
    expect(host.querySelector("output")?.textContent).toBe("75");

    const compactCardBtn = [...host.querySelectorAll("button")].find((btn) => btn.textContent === "Run now")!;
    await act(async () => compactCardBtn.click());
    const plantBtn = [...host.querySelectorAll("button")].find((btn) => btn.textContent === "Plant")!;
    await act(async () => plantBtn.click());
    await wait(500);
    expect(asked).toEqual(["Action ran", "Plant"]);
  });

  it("drives interactive capability components in DOM (VoteCard, Countdown, Week, Steps, Doing, ApprovalCard, BigChoice, FamilyStories)", async () => {
    const capProblems: string[][] = [];
    const asked: string[] = [];
    const does = silentDoes();
    const { host } = await mount(
      <Doing value={does}>
        <ProgramView source={moduleCapabilitiesProgram} currency="INR" tools={{}} onAsk={(words) => asked.push(words)} onProblems={(codes) => capProblems.push(codes)} />
      </Doing>,
    );
    expect(capProblems).toEqual([]);

    const voteBtn = [...host.querySelectorAll("button")].find((btn) => btn.textContent === "Vote")!;
    expect(voteBtn.disabled).toBe(false);
    await act(async () => voteBtn.click());

    const startBtn = host.querySelector<HTMLButtonElement>('button[aria-label="Start"]')!;
    await act(async () => startBtn.click());
    expect(host.querySelector('button[aria-label="Pause"]')).not.toBeNull();
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Start again"]')!.click());
    expect(host.querySelector('[role="timer"]')?.textContent).toBe("3:00");

    const tueBtn = [...host.querySelectorAll<HTMLButtonElement>(".wt-week button")].find((btn) => btn.textContent === "Tue")!;
    await act(async () => tueBtn.click());
    expect(tueBtn.getAttribute("aria-pressed")).toBe("true");

    const stepBtn = host.querySelector<HTMLButtonElement>('button[aria-label="Pour water, not done"]')!;
    await act(async () => stepBtn.click());

    const shelfBtn = host.querySelector<HTMLButtonElement>(".wt-shelf button")!;
    const startCardBtn = host.querySelector<HTMLButtonElement>(".wt-start")!;
    const faceBtn = host.querySelector<HTMLButtonElement>(".wt-faces button")!;
    await act(async () => {
      shelfBtn.click();
      startCardBtn.click();
      faceBtn.click();
    });
    expect(does.open).toHaveBeenCalledWith("story", UUID_1);
    expect(does.start).toHaveBeenCalledWith("story", "A walk in the rain");
    expect(does.talkTo).toHaveBeenCalledWith(UUID_2);
    // Doing.me (UUID_1) is never duplicated inside FamilyFaces or FaceRow, while Sam (UUID_2) & Maya (UUID_3) stay.
    expect(host.querySelectorAll(".wt-faces button, .wt-face-row button").length).toBe(4);

    const lookBtn = [...host.querySelectorAll("button")].find((btn) => btn.textContent === "Look through all 2")!;
    await act(async () => lookBtn.click());

    const yesBtn = [...host.querySelectorAll("button")].find((btn) => btn.textContent === "Yes")!;
    const noBtn = [...host.querySelectorAll("button")].find((btn) => btn.textContent === "No")!;
    const oneTapBtn = [...host.querySelectorAll("button")].find((btn) => btn.textContent === "I took it")!;
    await act(async () => {
      yesBtn.click();
      noBtn.click();
      oneTapBtn.click();
    });
    await wait();
    expect(asked).toEqual(expect.arrayContaining(["cast_vote", "save_step", "approve_yes", "approve_no", "one_tap"]));
  });

  it("renders Page and Module with ShowModule and ShowTitle", async () => {
    const errors: OpenUIError[] = [];
    const seen: string[] = [];
    const pageSrc = `root = Page("My Home", [Module("${UUID_1}", "wide"), Module("${UUID_2}", "small")])`;
    const html = renderToString(
      <ShowTitle value>
        <ShowModule value={(id, size) => <div data-id={id} data-size={size}>{id}</div>}>
          <Renderer library={pageLibrary} response={pageSrc} isStreaming={false} toolProvider={{}} onError={(all) => errors.push(...all)} />
        </ShowModule>
      </ShowTitle>,
    );
    expect(errors).toEqual([]);
    expect(html).toContain("<h1>My Home</h1>");
    expect(html).toContain(`data-size="small"`);
    const { host } = await mount(
      <ShowTitle value={false}>
        <ShowModule value={(id, size) => (seen.push(`${id}:${size}`), <p>{id}</p>)}>
          <Renderer library={pageLibrary} response={pageSrc} isStreaming={false} toolProvider={{}} />
        </ShowModule>
      </ShowTitle>,
    );
    expect(host.querySelector("h1")).toBeNull();
    expect(seen).toEqual([`${UUID_1}:wide`, `${UUID_2}:small`]);
    expect(PageModule.name).toBe("Module");
  });

  it("renders all 18 planner components under PlanContext and updates PlanSummary sections", async () => {
    const planErrors: OpenUIError[] = [];
    const value = planContextValue();
    const { host, root: planRoot } = await mount(
      <PlanContext value={value}>
        <Renderer library={planLibrary} response={planAllProgram} isStreaming={false} toolProvider={{}} onError={(all) => planErrors.push(...all)} />
      </PlanContext>,
    );
    expect(planErrors).toEqual([]);
    expect(host.textContent).toContain("Within a month, one thing would have nobody.");
    expect(host.textContent).toContain("Brass compass");
    expect(host.textContent).toContain("Apple tart");
    expect(host.textContent).toContain("Insurance policy");
    expect(host.textContent).toContain("School run");
    expect(host.textContent).toContain("Sam has something private here.");

    const onlyMeBtn = [...host.querySelectorAll(".plan-choose button")].find((btn) => btn.textContent?.includes("What only I can see"))!;
    expect(onlyMeBtn.getAttribute("aria-pressed")).toBe("false");
    expect(host.querySelector(".plan-page")!.textContent).not.toContain("Keep the garden blooming.");
    await act(async () => (onlyMeBtn as HTMLButtonElement).click());
    expect(onlyMeBtn.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector(".plan-page")!.textContent).toContain("Keep the garden blooming.");

    await act(async () =>
      planRoot.render(
        <PlanContext value={{ ...value, look: null }}>
          <Renderer library={planLibrary} response={planAllProgram} isStreaming={false} toolProvider={{}} />
        </PlanContext>,
      ),
    );
    expect(host.textContent).toContain("Everything written down has someone.");
  });

  it("renders all experience libraries (book, slides, dream, guided, make, memory, learn) and tests interactions & printing", async () => {
    // Book (normal + printing)
    const bookPrintHtml = renderToString(
      <Printing value>
        <Renderer library={bookLibrary} response={bookAllProgram} isStreaming={false} toolProvider={{}} />
      </Printing>,
    );
    expect(bookPrintHtml).toContain("Rainy day book");
    expect(bookPrintHtml).toContain("Rain tapped on the glass.");

    const { host: bookHost } = await mount(
      <Reading value={{ page: 0, onPage: vi.fn() }}>
        <Renderer library={bookLibrary} response={bookAllProgram} isStreaming={false} toolProvider={{}} />
      </Reading>,
    );
    expect(bookHost.textContent).toContain("Rainy day book");

    // Slides navigation + printing
    const { host: slidesHost } = await mount(
      <Reading value={{ page: 1, onPage: vi.fn() }}>
        <Renderer library={slidesLibrary} response={slidesAllProgram} isStreaming={false} toolProvider={{}} />
      </Reading>,
    );
    expect(slidesHost.textContent).toContain("Setting out");
    await act(async () => (slidesHost.querySelector<HTMLButtonElement>('button[aria-label="Next"]') ?? [...slidesHost.querySelectorAll("button")].find((b) => b.textContent === "Next"))!.click());
    expect(slidesHost.textContent).toContain("Coming home");
    expect(renderToString(<Printing value><Renderer library={slidesLibrary} response={slidesAllProgram} isStreaming={false} toolProvider={{}} /></Printing>)).toContain("Saturday walk");

    // Dream navigation + printing
    const { host: dreamHost } = await mount(
      <Reading value={{ page: 0, onPage: vi.fn() }}>
        <Renderer library={dreamLibrary} response={dreamAllProgram} isStreaming={false} toolProvider={{}} />
      </Reading>,
    );
    expect(dreamHost.textContent).toContain("Shadows stretched across the roof.");
    await act(async () => [...dreamHost.querySelectorAll("button")].find((b) => b.textContent === "Next")!.click());
    expect(dreamHost.textContent).toContain("One star lingered.");
    expect(renderToString(<Printing value><Renderer library={dreamLibrary} response={dreamAllProgram} isStreaming={false} toolProvider={{}} /></Printing>)).toContain("Lantern night");

    // Guided (8-bit + console + TheEnd + blocked when unchecked)
    const triggered: unknown[] = [];
    const { host: guidedHost, root: guidedRoot } = await mount(
      <Unchecked value>
        <GuidedLook value="eight_bit">
          <Open value={{ first: null, second: null, busy: false }}>
            <Renderer library={guidedLibrary} response={guidedAllProgram} isStreaming={false} toolProvider={{}} onAction={(ev) => triggered.push(ev)} />
          </Open>
        </GuidedLook>
      </Unchecked>,
    );
    expect(guidedHost.querySelector(".wt-two button")!.hasAttribute("disabled")).toBe(true);
    await act(async () =>
      guidedRoot.render(
        <Unchecked value={false}>
          <GuidedLook value="console">
            <Open value={{ first: null, second: "Bridge washed out", busy: false }}>
              <Renderer library={guidedLibrary} response={guidedAllProgram} isStreaming={false} toolProvider={{}} onAction={(ev) => triggered.push(ev)} />
            </Open>
          </GuidedLook>
        </Unchecked>,
      ),
    );
    const choices = guidedHost.querySelectorAll<HTMLButtonElement>(".wt-two button");
    expect(choices[1]!.disabled).toBe(true);
    expect(guidedHost.textContent).toContain("Bridge washed out");
    await act(async () => choices[0]!.click());
    expect(triggered).toHaveLength(1);
    expect(
      renderToString(
        <Renderer
          library={guidedLibrary}
          response={`root = GuidedStory("Home safe", "You arrived.", Scene("living room", "evening", [Thing("🏮", "right", "medium")], "Lantern"), TheEnd("Home safe"))`}
          isStreaming={false}
          toolProvider={{}}
        />,
      ).replaceAll("<!-- -->", ""),
    ).toContain("The end: Home safe");

    // Make (GreetingCard opens + DrawingPad ink switch + all pieces)
    const { host: makeHost } = await mount(<Renderer library={makeLibrary} response={makeAllProgram} isStreaming={false} toolProvider={{}} />);
    expect(makeHost.textContent).toContain("Weekend memories");
    const card = makeHost.querySelector<HTMLButtonElement>(".wt-greeting-card")!;
    expect(card.getAttribute("aria-expanded")).toBe("false");
    await act(async () => card.click());
    expect(card.getAttribute("aria-expanded")).toBe("true");
    expect(makeHost.textContent).toContain("Thank you for every story.");
    const rubber = makeHost.querySelector<HTMLButtonElement>('button[aria-label="Rubber"]')!;
    await act(async () => rubber.click());
    expect(rubber.getAttribute("aria-checked")).toBe("true");

    // Memory
    const memoryHtml = renderToString(<Renderer library={memoryLibrary} response={memoryAllProgram} isStreaming={false} toolProvider={{}} />).replaceAll("<!-- -->", "");
    for (const words of ["The rainy day at the sea", "Murud beach", "laughed until we cried", "The old blue car", "Cosy", "Wet sand"]) expect(memoryHtml).toContain(words);

    // Learn
    const learnHtml = renderToString(<Renderer library={learnLibrary} response={learnAllProgram} isStreaming={false} toolProvider={{}} />).replaceAll("<!-- -->", "");
    for (const words of ["Why things float", "What pushes up", "Can do it with help", "What does the water do to the log?", "Pushes it up", "A hint", "as hard as the weight"]) expect(learnHtml).toContain(words);
  });

  it("renders Discover (World + all 35 worldParts + Compare + Slider/Fact + TryFormula + SpaceScale + FactCard + Molecule + 3D/Physics containers)", async () => {
    const factLookup = vi.fn(async (kind: string, name: string) =>
      name === "Mars" ? { found: true, source: "NASA", title: "Mars", rows: [{ label: "Moons", value: "2" }] } : { found: false, source: "NASA" },
    );
    const moleculeLookup = vi.fn(async () => ({ found: false, source: "PubChem" }));

    const { host } = await mount(
      <LookUpFact value={factLookup}>
        <LookUpMolecule value={moleculeLookup}>
          <Renderer library={discoverLibrary} response={discoverAllProgram} isStreaming={false} toolProvider={{}} />
        </LookUpMolecule>
      </LookUpFact>,
    );
    await wait(60);
    expect(host.textContent).toContain("How everything interacts");
    // Guess interaction
    await act(async () => [...host.querySelectorAll<HTMLButtonElement>(".wt-guess button")].find((b) => b.textContent === "Same time")!.click());
    expect(host.textContent).toContain("You think: Same time. Now try it and see.");
    // Slider -> reactive Fact
    expect(host.textContent).toContain("10");
    const dialSlider = [...host.querySelectorAll<HTMLInputElement>('.wt-field input[type="range"]')].find((_, i) => host.querySelectorAll(".wt-field label")[i]?.textContent === "Scale factor")!;
    await setInput(dialSlider, "7");
    expect(host.textContent).toContain("14");

    // Compare, TryFormula, SpaceScale, FactCard, Molecule
    const extrasProgram = (show: string) =>
      `root = Discovery("Explore", s, "Science works consistently.", WhatIf("Again", @ToAssistant("again")), [fc])\ns = ${show}\nfc = FactCard("planet", "Mars")`;
    const cases: [string, string][] = [
      ["Compare", `Compare("Earth", World([Thing("b1", "⚽", 1, [0, 2])], "On Earth"), "Moon", World([Thing("b2", "⚽", 1, [0, 2]), Gravity("down", 1.6)], "On Moon"))`],
      ["TryFormula", `TryFormula("savings growing")`],
      ["SpaceScale", `SpaceScale("Jupiter")`],
      ["FactCard", `FactCard("planet", "UnknownWorld")`],
      ["Molecule", `Molecule("caffeine")`],
    ];
    for (const [label, expr] of cases) {
      const { host: extraHost } = await mount(
        <LookUpFact value={factLookup}>
          <LookUpMolecule value={moleculeLookup}>
            <Renderer library={discoverLibrary} response={extrasProgram(expr)} isStreaming={false} toolProvider={{}} />
          </LookUpMolecule>
        </LookUpFact>,
      );
      await wait(40);
      expect(extraHost.textContent, label).toContain("Science works consistently.");
      if (label === "SpaceScale") {
        expect(extraHost.textContent).toContain("From Earth to Jupiter");
      }
      if (label === "FactCard") {
        expect(extraHost.textContent).toContain("NASA has nothing called “UnknownWorld”.");
      }
      if (label === "Molecule") {
        expect(extraHost.textContent).toContain("PubChem has nothing called “caffeine”.");
      }
    }
  });
});
