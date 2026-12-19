/**
 * End to end: makes every surface with the real AI, keeps the OpenUI Lang it wrote and the tools
 * it used, opens each screen in a real browser at desktop and phone sizes, screenshots it, and
 * checks the things a person needs: the screen has a title, words, a visible action of a real size,
 * no sideways scrolling, and no placeholder text. The report and screenshots are in
 * `.data/e2e/<run>`. Autofix is switched off for this run.
 *
 * Usage: npm run test:e2e [--runs 2]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import sharp from "sharp";
import { launchBrowser } from "../browser/launch";
import { ask, type Trace } from "@/agent/run";
import { finishUpload, receiveUpload, startUpload } from "@/server/files";
import { createHousehold, openSession, signIn } from "@/server/people";
import { connect, setConnection } from "@/server/platform/database";
import { addItem, createList } from "@/server/records/lists";
import { addEvent } from "@/server/records/events";
import { openStory } from "@/server/records/stories";
import { checkProgram, type CheckWith } from "@/server/programs/check";
import { saveNewModule } from "@/server/programs";
import type { AskEvent } from "@/shared/programs";

const runs = Number(process.argv[2] ?? 1);
const PORT = 3112;
const address = `http://localhost:${PORT}`;
const stamp = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
const folder = `.data/e2e/${stamp}`;
const shots = `${folder}/shots`;
const programs = `${folder}/openui`;
mkdirSync(shots, { recursive: true });
mkdirSync(programs, { recursive: true });

type Check = { name: string; ok: boolean; detail: string };
type Surface = {
  name: string;
  request: string;
  url: string;
  kind: "story" | "screen";
  title: string;
  source: string;
  tools: string[];
  checks: Check[];
  desktop?: string;
  mobile?: string;
  threeD?: string;
  lightbox?: string;
  folded?: string;
  book?: string;
  scroll?: string;
};
const surfaces: Surface[] = [];

const connection = await connect(`.data/e2e/${stamp}/db`);
await connection.migrate();
setConnection(connection);
const home = await createHousehold(connection.db, {
  name: "End to end", currency: "INR", timeZone: "Asia/Kolkata",
  people: [{ name: "Nora", role: "owner" }, { name: "Kabir", role: "owner_delegate" }, { name: "Leo", role: "child" }, { name: "Papa", role: "grandparent" }],
});
const session = async (name: string) => (await openSession(connection.db, (await signIn(connection.db, home.people.find((each) => each.name === name)!.id, `e2e ${name}`)).secret))!;
const nora = await session("Nora");
const leo = await session("Leo");
const everyone = [{ person: "everyone" as const, can: "add" as const }];
const groceries = await createList(nora, { name: "Groceries", share_with: everyone });
for (const name of ["Milk", "Bread"]) await addItem(nora, { list: groceries.id, name });
await addEvent(nora, { name: "Dentist", date: "2026-12-24", share_with: everyone });

/* Three real photos, made with sharp from drawings, through the app's own upload path. A photo is
 * shared with everyone at home by startUpload itself, and finishUpload only lets it be opened once
 * the bytes really arrived. */
const garden = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe3f7"/><stop offset="1" stop-color="#f2f7dd"/></linearGradient></defs>
  <rect width="640" height="480" fill="url(#sky)"/>
  <circle cx="540" cy="92" r="42" fill="#ffd66b"/>
  <path d="M0 322q160-44 320-4t320-10v172H0Z" fill="#8fbf6a"/>
  <path d="M0 386q180-34 340 2t300-14v106H0Z" fill="#74a954"/>
  <rect x="248" y="152" width="28" height="206" rx="9" fill="#8a5a3b"/>
  <circle cx="262" cy="138" r="78" fill="#5f9b4a"/>
  <circle cx="200" cy="174" r="52" fill="#6fae57"/>
  <circle cx="324" cy="176" r="50" fill="#6fae57"/>
  <g stroke="#9b6a44" stroke-width="12" stroke-linecap="round" fill="none">
    <path d="M170 336v38M292 336v38M148 336h166M160 354h142M156 372h148"/>
  </g>
  <path d="M0 438q160-22 320-2t320-8" stroke="#e6d8ae" stroke-width="22" fill="none"/>
</svg>`;
const beach = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480">
  <defs><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8c9a6"/><stop offset="1" stop-color="#fde7c4"/></linearGradient></defs>
  <rect width="640" height="480" fill="url(#dusk)"/>
  <circle cx="330" cy="238" r="54" fill="#ff9d5c"/>
  <rect y="250" width="640" height="132" fill="#3e9cc4"/>
  <path d="M0 286q80-10 160 0t160 0 160 0 160 0" stroke="#8bd3e8" stroke-width="10" fill="none"/>
  <path d="M0 318q90-12 180 0t180 0 180 0 100 0" stroke="#8bd3e8" stroke-width="8" fill="none"/>
  <path d="M0 382q160-26 320-8t320-6v112H0Z" fill="#f4e3b8"/>
  <path d="M470 306v100" stroke="#6d5138" stroke-width="8"/>
  <path d="M410 312q60-76 120 0" fill="#e2574c"/>
  <path d="M418 306h104" stroke="#f6d9a0" stroke-width="10"/>
  <path d="M150 420q22-16 44 0" stroke="#d9b98c" stroke-width="8" fill="none"/>
  <circle cx="110" cy="438" r="9" fill="#fff1d6"/>
  <circle cx="560" cy="430" r="7" fill="#fff1d6"/>
</svg>`;
const kitchen = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480">
  <rect width="640" height="480" fill="#efe3cf"/>
  <rect y="292" width="640" height="188" fill="#b98b5e"/>
  <path d="M0 292h640" stroke="#8b623d" stroke-width="10"/>
  <ellipse cx="320" cy="356" rx="176" ry="38" fill="#fffaf0"/>
  <path d="M244 290q0-60 76-60t76 60z" fill="#e8eef3"/>
  <path d="M300 214q20 18 40 0" stroke="#9aaab5" stroke-width="8" fill="none"/>
  <circle cx="240" cy="260" r="16" fill="#c98c5d"/>
  <circle cx="402" cy="252" r="14" fill="#c98c5d"/>
  <circle cx="426" cy="268" r="10" fill="#c98c5d"/>
  <path d="M256 348q10-22 24 0" stroke="#d9a66b" stroke-width="6" fill="none"/>
  <rect x="386" y="322" width="70" height="34" rx="8" fill="#f6e7cf" stroke="#d6b98d" stroke-width="4"/>
  <rect x="396" y="332" width="50" height="6" rx="3" fill="#d6b98d"/>
  <path d="M360 360q30 18 60 0" stroke="#cfae86" stroke-width="6" fill="none"/>
  <circle cx="150" cy="300" r="6" fill="#d9a66b"/>
  <rect x="80" y="120" width="150" height="120" rx="8" fill="#f8f1e2" stroke="#c9a87c" stroke-width="6"/>
  <path d="M120 190q16-30 34-8t36-12" stroke="#8fbf6a" stroke-width="6" fill="none"/>
</svg>`;

async function seedPhoto(caption: string, place: string, svg: string) {
  const photo = await sharp(Buffer.from(svg)).jpeg({ quality: 84 }).toBuffer();
  const preview = await sharp(photo).resize({ width: 400, height: 400, fit: "inside" }).jpeg({ quality: 72 }).toBuffer();
  const started = await startUpload(nora, {
    kind: "photo",
    type: "image/jpeg",
    bytes: photo.byteLength,
    previewType: "image/jpeg",
    previewBytes: preview.byteLength,
    width: 640,
    height: 480,
    caption,
    place,
  });
  const send = async (part: "file" | "preview", body: Buffer, slot: { url: string; headers: Record<string, string> } | null) => {
    if (slot) {
      const answer = await fetch(slot.url, { method: "PUT", headers: slot.headers, body: new Blob([new Uint8Array(body)]) });
      if (!answer.ok) throw new Error(`The photo store answered with error ${answer.status}.`);
    } else {
      // A folder store has nowhere for the browser to send it, so the bytes come through here.
      await receiveUpload(nora, { id: started.id, part, body: new Uint8Array(body) });
    }
  };
  await send("file", photo, started.file);
  await send("preview", preview, started.preview);
  await finishUpload(nora, { id: started.id });
  return started.id;
}

const photos = [
  await seedPhoto("The bench under the old tree in our garden", "Our garden", garden),
  await seedPhoto("The sea at sunset, from the beach in Goa", "Goa", beach),
  await seedPhoto("Tea and biscuits on the kitchen table", "The kitchen", kitchen),
];
console.log(`Seeded ${photos.length} real photos through the upload path.`);

async function make(name: string, request: string, card?: "story" | "guided" | "discover" | "learn" | "make" | "memory", style?: string, who = nora) {
  let events: AskEvent[] = [];
  let traces: Trace[] = [];
  let saved: Awaited<ReturnType<typeof ask>> = null;
  let last: AskEvent | undefined;
  let turns = 0;
  for (; turns < 2; turns++) {
    events = [];
    traces = [];
    saved = await ask(who, { request, ...(card ? { card } : { makeNew: true }), ...(style ? { style } : {}) }, { send: (event) => void events.push(event), onTrace: (trace) => void traces.push(trace) });
    last = events.at(-1);
    if (saved || last?.type === "saved" || last?.type === "story") break;
  }
  const trace = traces.at(-1);
  const savedModule = saved ?? (last?.type === "saved" ? last.module : null);
  const story = last?.type === "story" ? last : undefined;
  const shown = story ? (await openStory(who, { id: story.id })).part?.scene : null;
  const source = shown ?? savedModule?.source ?? trace?.source ?? "";
  const tools = trace?.steps.flatMap((step) => step.tools.map((each) => each.name)) ?? [];
  const entry: Surface = {
    name, request, kind: story ? "story" : "screen",
    url: story ? `${address}/story/${story.id}` : savedModule ? `${address}/open/${savedModule.id}` : "",
    title: story?.title ?? savedModule?.title ?? "nothing was made",
    source, tools, checks: [],
  };
  writeFileSync(`${programs}/${name}.openui`, source || "(nothing)");
  surfaces.push(entry);
  console.log(`${source ? "ok  " : "WRONG"} ${name}: ${entry.title}${trace?.secondTry ? " (second try)" : ""}${trace?.repaired ? " (repaired)" : ""}${turns ? " (asked again)" : ""} tools ${tools.join(", ") || "none"}`);
  return entry;
}

for (let run = 1; run <= runs; run++) {
  await make(`book-${run}`, "Tell me a picture book about a lost red kite, 10 pages, with my family in it", "story", "book");
  await make(`choices-${run}`, "A mystery in our house, with Papa as the detective", "guided", "retro");
  await make(`discover-${run}`, "Why do things fall slower on the Moon?", "discover");
  await make(`drop-${run}`, "Drop a ball from the top of a tower on the Moon, and show what happens.", "discover");
  await make(`learn-${run}`, "Teach me why things float", "learn");
  await make(`make-${run}`, "A birthday card for Grandma with a garden on it", "make");
  await make(`paper-${run}`, "Make a paper diorama of Nani's garden: a pink house, an old apple tree, Nani, and a dog", "make");
  await make(`cardbook-${run}`, "Make a birthday card book for Grandma with three short pages", "make");
  await make(`scroll-${run}`, "Make a paper scroll story about the day we moved, in three scenes", "make");
  await make(`memory-${run}`, "Keep the memory of the day we drove to the sea and it rained", "memory");
  await make(`family-${run}`, "Make me a page of the family, one PersonCard for each person");
  // Two real things, with no card: a gallery of the seeded photos, and the weather for a named place.
  await make(`photos-${run}`, "Show our family photos");
  await make(`weather-${run}`, "What's the weather in Pune this week?");
  await make(`recipe-${run}`, "Our dal recipe: lentils and turmeric. Wash the lentils, then boil until soft. Show it as a recipe card.");
  await make(`list-${run}`, "What's left on the shopping list? Let me tick things off");
  await make(`search-${run}`, "Look up why Mars is red, and show me with a fact", "discover");
  if (run === 1) await make(`child-${run}`, "A page of my own stories and things I made", undefined, undefined, leo);
}

// A deterministic 3D fixture: the AI's drop world varies, but the 3D toggle is a fixed capability.
const fixtureChecks: CheckWith = { tools: [], mayUse: async () => true, trackerFields: new Map(), hiddenWords: [] };
const threeSource = `root = Discovery("What happens when a ball falls on the Moon?", world, "The Moon pulls less than Earth, so the same ball falls more slowly and takes longer to land.", next, [guess])
world = World([Thing("ball", "⚽", 1, [0, 5], [0, 0], "rubber", [0.35, 0.35]), Gravity("down", 1.6), Surface("ground", [-10, 0], 20, 0, "stone")], "A ball five metres above the Moon")
next = WhatIf("Would it fall faster on Earth?", @ToAssistant("Show the same ball falling on Earth"))
guess = Guess("Will it land sooner or later than on Earth?", ["Sooner", "Later"])`;
const threeChecked = await checkProgram(threeSource, fixtureChecks, "discover");
if (!threeChecked.program) throw new Error(`the 3D fixture does not pass: ${threeChecked.problems.map((each) => each.message).join(" ")}`);
const threeMade = await saveNewModule(nora, { program: threeChecked.program, library: "discover", shareWith: [] });
surfaces.push({ name: "three-fixture", request: "A deterministic falling ball", kind: "screen", url: `${address}/open/${threeMade.id}`, title: "A ball on the Moon", source: threeSource, tools: [], checks: [] });

const secret = (await signIn(connection.db, home.people[0]!.id, "e2e browser")).secret;
await connection.close();

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
  env: { ...process.env, DATABASE_URL: `.data/e2e/${stamp}/db`, APP_ADDRESS: address, REPAIR_API_KEY: "", REPAIR_BASE_URL: "", OPENUI_DEBUGGER: "off" },
  stdio: "ignore",
});
const browser = await launchBrowser();

const measures = async (page: import("@playwright/test").Page): Promise<Check[]> => {
  await page.waitForTimeout(1200);
  const body = (await page.locator("body").innerText()).replace(/\s+/g, " ").trim();
  const title = await page.locator("h1, h2").first().textContent().catch(() => null);
  const overflow = await page.evaluate(() => {
    const widest = [...document.querySelectorAll("body *")].reduce((most, each) => Math.max(most, each.getBoundingClientRect().right), 0);
    return Math.round(widest) - document.documentElement.clientWidth;
  });
  const action = page.locator("button:visible, [role=checkbox]:visible, [role=switch]:visible, [role=slider]:visible, input:visible").first();
  const box = (await action.count()) ? await action.boundingBox() : null;
  const visible = box ? box.width >= 28 && box.height >= 28 && box.y < page.viewportSize()!.height + 40 : false;
  const placeholder = /undefined|\[object Object\]|NaN|null/.test(body);
  return [
    { name: "a title", ok: Boolean(title?.trim()), detail: title?.trim() || "none" },
    { name: "words", ok: body.length > 12, detail: `${body.length} characters` },
    { name: "a visible action of a real size", ok: Boolean(visible), detail: box ? `${Math.round(box.width)}x${Math.round(box.height)} at y=${Math.round(box.y)}` : "no button, tick, switch, slider or input" },
    { name: "no sideways scrolling", ok: overflow <= 1, detail: `${overflow} px past the edge` },
    { name: "no placeholder text", ok: !placeholder, detail: placeholder ? "undefined, NaN or [object Object] on the screen" : "none" },
    { name: "the screen is not a refusal", ok: !/couldn't make|nothing you already had|not turned on/i.test(body), detail: body.slice(0, 90) },
  ];
};

try {
  for (let tries = 0; tries < 120 && !(await fetch(address).then((each) => each.ok, () => false)); tries++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const open = async (viewport: { width: number; height: number }, mobile = false) => {
    const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile });
    await context.addCookies([{ name: "widtoday", value: secret, url: address }]);
    const page = await context.newPage();
    page.setDefaultTimeout(45_000);
    return { context, page };
  };
  for (const surface of surfaces) {
    if (!surface.url) {
      surface.checks.push({ name: "something was made", ok: false, detail: "no screen or story" });
      continue;
    }
    // Desktop.
    const desktop = await open({ width: 1180, height: 900 });
    await desktop.page.goto(surface.url);
    if (surface.kind === "story") await desktop.page.locator(".sb, .wt-guided, .wt-panel").first().waitFor({ timeout: 60_000 });
    else await desktop.page.waitForTimeout(3500);
    surface.checks.push(...(await measures(desktop.page)));
    surface.desktop = `${shots}/${surface.name}-desktop.png`;
    await desktop.page.screenshot({ path: surface.desktop, fullPage: true });
    await desktop.context.close();

    // Phone.
    const mobile = await open({ width: 390, height: 844 }, true);
    await mobile.page.goto(surface.url);
    if (surface.kind === "story") await mobile.page.locator(".sb, .wt-guided, .wt-panel").first().waitFor({ timeout: 60_000 });
    else await mobile.page.waitForTimeout(3500);
    const phoneChecks = await measures(mobile.page);
    const overflow = phoneChecks.find((each) => each.name === "no sideways scrolling")!;
    surface.checks.push({ name: "fits a phone", ok: overflow.ok, detail: overflow.detail });
    surface.mobile = `${shots}/${surface.name}-mobile.png`;
    await mobile.page.screenshot({ path: surface.mobile, fullPage: true });
    await mobile.context.close();
    console.log(`${surface.checks.every((each) => each.ok) ? "ok  " : "WRONG"} ${surface.name}: ${surface.checks.filter((each) => !each.ok).map((each) => `${each.name} (${each.detail})`).join("; ") || "every check passed"}`);
  }

  // The photos screen, if the AI wrote one: real files must load, and the lightbox must close with
  // Escape and put focus back where it was.
  const album = surfaces.find((surface) => surface.name.startsWith("photos"));
  if (album?.url) {
    const looked = await open({ width: 1180, height: 900 });
    await looked.page.goto(album.url);
    const screen = looked.page.locator(".wt-gallery, .react-photo-album").first();
    const there = await screen.waitFor({ timeout: 45_000 }).then(() => true, () => false);
    const used = /Gallery\(/.test(album.source) ? "Gallery" : /PhotoAlbum\(/.test(album.source) ? "PhotoAlbum" : "neither";
    album.checks.push({ name: "uses Gallery or PhotoAlbum", ok: used !== "neither", detail: used });
    if (there) {
      await looked.page.waitForTimeout(1500);
      const images = await looked.page.evaluate(() => {
        const found = [...document.querySelectorAll<HTMLImageElement>(".wt-gallery img, .react-photo-album img")];
        return {
          count: found.length,
          loaded: found.filter((each) => each.complete && each.naturalWidth > 0).length,
          broken: found.filter((each) => each.complete && each.naturalWidth === 0).length,
        };
      });
      album.checks.push({ name: "real photos through /api/files", ok: images.count >= 2 && images.loaded >= images.count && images.broken === 0, detail: `${images.loaded}/${images.count} loaded, ${images.broken} broken` });

      const first = screen.locator(".react-photo-album--photo").first();
      const pressable = await first.count() > 0;
      if (pressable) {
        await first.click();
        const box = looked.page.locator(".yarl__root");
        const opened = await box.waitFor({ timeout: 15_000 }).then(() => true, () => false);
        if (opened) {
          await looked.page.waitForTimeout(700);
          album.lightbox = `${shots}/${album.name}-lightbox.png`;
          await looked.page.screenshot({ path: album.lightbox });
          await looked.page.keyboard.press("Escape");
          const closed = await box.waitFor({ state: "hidden", timeout: 10_000 }).then(() => true, () => false);
          await looked.page.waitForTimeout(500);
          const focus = await looked.page.evaluate(() => {
            const active = document.activeElement as HTMLElement | null;
            return { tag: active?.tagName ?? "none", inside: Boolean(active?.closest(".wt-gallery, .react-photo-album")) };
          });
          album.checks.push({ name: "a photo opens large", ok: true, detail: "the lightbox opened" });
          album.checks.push({ name: "Escape closes the photo and focus comes back", ok: closed && focus.inside, detail: `${closed ? "closed" : "stayed open"}; focus on ${focus.tag}${focus.inside ? " inside the gallery" : " outside the gallery"}` });
        } else {
          album.checks.push({ name: "a photo opens large", ok: false, detail: "the lightbox did not open" });
        }
      } else {
        album.checks.push({ name: "a photo opens large", ok: false, detail: "no pressable photo" });
      }
    }
    console.log(`${album.checks.every((each) => each.ok) ? "ok  " : "WRONG"} ${album.name} photos: ${album.checks.filter((each) => !each.ok).map((each) => `${each.name} (${each.detail})`).join("; ") || "every check passed"}`);
    await looked.context.close();
  }

  // The weather screen must use the weather tool and show a real temperature, never a made-up one.
  const weather = surfaces.find((surface) => surface.name.startsWith("weather"));
  if (weather?.url) {
    const asked = await open({ width: 1180, height: 900 });
    await asked.page.goto(weather.url);
    const card = asked.page.locator(".wt-weather-card").first();
    const there = await card.waitFor({ timeout: 30_000 }).then(() => true, () => false);
    // The card draws its empty line first, then the Query's real reading replaces it.
    await asked.page.locator(".wt-weather-now b").first().waitFor({ timeout: 25_000 }).catch(() => {});
    const body = (await asked.page.locator("body").innerText()).replace(/\s+/g, " ");
    const used = /WeatherCard\(/.test(weather.source);
    const called = /Query\("weather"/.test(weather.source) || weather.tools.some((name) => name.includes("weather"));
    weather.checks.push({ name: "uses the weather tool", ok: used && called, detail: `${used ? "WeatherCard" : "no WeatherCard"}; ${called ? "the weather tool was asked" : "the weather tool was not asked"}` });
    weather.checks.push({ name: "a real reading for the named place", ok: there && /Pune/i.test(body) && /\d+°/.test(body), detail: there ? body.slice(0, 120) : "no weather card appeared" });
    console.log(`${weather.checks.every((each) => each.ok) ? "ok  " : "WRONG"} ${weather.name} weather: ${weather.checks.filter((each) => !each.ok).map((each) => `${each.name} (${each.detail})`).join("; ") || "every check passed"}`);
    await asked.context.close();
  }

  // The paper diorama must stand, fold, and stand again.
  const paper = surfaces.find((surface) => surface.name.startsWith("paper"));
  if (paper?.url) {
    const page = await open({ width: 1180, height: 900 });
    await page.page.goto(paper.url);
    const stage = page.page.locator(".wt-diorama-stage");
    const there = await stage.waitFor({ timeout: 30_000 }).then(() => true, () => false);
    const fold = page.page.getByRole("button", { name: /Fold it flat/ });
    const folded = (await fold.count()) > 0 && (await fold.click().then(() => true, () => false));
    await page.page.waitForTimeout(1000);
    const standing = await stage.getAttribute("data-standing").catch(() => null);
    paper.folded = `${shots}/${paper.name}-folded.png`;
    await page.page.screenshot({ path: paper.folded });
    paper.checks.push({ name: "a paper diorama that folds", ok: there && folded && standing === "false", detail: there ? `${folded ? "folded" : "no fold control"}; standing=${standing}` : "no diorama" });
    console.log(`${paper.checks.every((each) => each.ok) ? "ok  " : "WRONG"} ${paper.name} paper: ${paper.checks.filter((each) => !each.ok).map((each) => `${each.name} (${each.detail})`).join("; ") || "every check passed"}`);
    await page.context.close();
  }

  // The card book must open on its cover and turn to the next spread.
  const cardbook = surfaces.find((surface) => surface.name.startsWith("cardbook"));
  if (cardbook?.url) {
    const page = await open({ width: 1180, height: 900 });
    await page.page.goto(cardbook.url);
    const cover = page.page.locator(".wt-cardbook-cover");
    const there = await cover.waitFor({ timeout: 30_000 }).then(() => true, () => false);
    const opened = there && (await cover.click().then(() => true, () => false));
    await page.page.waitForTimeout(700);
    const next = page.page.locator('.wt-paper-tool[data-kind="next"]');
    const turned = opened && (await next.count()) > 0 && (await next.click().then(() => true, () => false));
    await page.page.waitForTimeout(700);
    const body = (await page.page.locator("body").innerText()).replace(/\s+/g, " ");
    cardbook.book = `${shots}/${cardbook.name}-open.png`;
    await page.page.screenshot({ path: cardbook.book });
    cardbook.checks.push({ name: "a card book that opens and turns", ok: there && opened && turned && /Page \d+ of \d+/.test(body), detail: there ? `${opened ? "opened" : "did not open"}; ${turned ? "turned" : "did not turn"}` : "no card book" });
    console.log(`${cardbook.checks.every((each) => each.ok) ? "ok  " : "WRONG"} ${cardbook.name} book: ${cardbook.checks.filter((each) => !each.ok).map((each) => `${each.name} (${each.detail})`).join("; ") || "every check passed"}`);
    await page.context.close();
  }

  // The paper scroll story must keep its stage while the scenes pass.
  const scroll = surfaces.find((surface) => surface.name.startsWith("scroll"));
  if (scroll?.url) {
    const page = await open({ width: 1180, height: 900 });
    await page.page.goto(scroll.url);
    const stage = page.page.locator(".wt-paper-scroll-stage");
    const there = await stage.waitFor({ timeout: 30_000 }).then(() => true, () => false);
    const scenes = page.page.locator(".wt-paper-scroll-scene");
    const count = await scenes.count();
    if (count > 0) await scenes.last().scrollIntoViewIfNeeded();
    await page.page.waitForTimeout(900);
    const box = await stage.boundingBox();
    const held = Boolean(box && box.y > -40 && box.y < 260);
    scroll.scroll = `${shots}/${scroll.name}-scrolled.png`;
    await page.page.screenshot({ path: scroll.scroll });
    scroll.checks.push({ name: "a paper scroll story", ok: there && count >= 2 && held, detail: `${count} scenes; stage at y=${box ? Math.round(box.y) : "gone"}` });
    console.log(`${scroll.checks.every((each) => each.ok) ? "ok  " : "WRONG"} ${scroll.name} scroll: ${scroll.checks.filter((each) => !each.ok).map((each) => `${each.name} (${each.detail})`).join("; ") || "every check passed"}`);
    await page.context.close();
  }

  // The falling-ball Discover world should offer its 3D view; press it and prove a Rapier canvas appears.
  const fall = surfaces.find((surface) => surface.name.startsWith("three")) ?? surfaces.find((surface) => surface.name.startsWith("drop")) ?? surfaces.find((surface) => surface.name.startsWith("discover"));
  if (fall?.url) {
    const three = await open({ width: 1180, height: 900 });
    await three.page.goto(fall.url);
    const button = three.page.getByRole("button", { name: "3D", exact: true });
    const offered = await button.waitFor({ timeout: 15000 }).then(() => true, () => false);
    if (offered) {
      await button.click();
      const canvas = three.page.locator(".wt-world3d canvas");
      const shown = await canvas.waitFor({ timeout: 30000 }).then(() => true, () => false);
      await three.page.waitForTimeout(2500);
      fall.threeD = `${shots}/${fall.name}-3d.png`;
      await three.page.screenshot({ path: fall.threeD });
      fall.checks.push({ name: "a 3D view", ok: shown, detail: shown ? "Rapier canvas appeared" : "the 3D view did not appear" });
    } else {
      fall.checks.push({ name: "a 3D view", ok: false, detail: "this world did not match the 3D subset" });
    }
    console.log(`${fall.checks.every((each) => each.ok) ? "ok  " : "WRONG"} ${fall.name} 3D: ${fall.checks.filter((each) => !each.ok).map((each) => each.detail).join("; ") || "shown"}`);
    await three.context.close();
  }
} finally {
  await browser.close();
  server.kill();
}

const wrong = surfaces.flatMap((surface) => surface.checks.filter((each) => !each.ok).map((each) => `${surface.name}: ${each.name} — ${each.detail}`));
const report = [
  `# End to end, ${stamp}`,
  "",
  `${surfaces.length} surfaces, ${runs} run${runs === 1 ? "" : "s"}. ${wrong.length ? `${wrong.length} checks went wrong.` : "Every check passed."}`,
  "Autofix was switched off for this run.",
  "",
  "| Surface | Made | Tools | Desktop | Phone |",
  "|---|---|---|---|---|",
  ...surfaces.map((surface) => `| ${surface.name} | ${surface.title} | ${surface.tools.join(", ") || "none"} | ${surface.desktop ? `[shot](${surface.desktop.replace(folder, ".")})` : "—"} | ${surface.mobile ? `[shot](${surface.mobile.replace(folder, ".")})` : "—"} |`),
  "",
  ...(wrong.length ? ["## What went wrong", "", ...wrong.map((each) => `- ${each}`), ""] : []),
  ...surfaces.flatMap((surface) => [
    `## ${surface.name}`,
    "",
    `The request was "${surface.request}". It made **${surface.title}**${surface.tools.length ? `, using ${surface.tools.join(", ")}` : ", using no tools"}.`,
    "",
    "```openui-lang",
    surface.source || "(nothing)",
    "```",
    "",
    ...surface.checks.map((each) => `- ${each.ok ? "ok" : "WRONG"} ${each.name}: ${each.detail}`),
    ...(surface.threeD ? ["", `[3D shot](${surface.threeD.replace(folder, ".")})`] : []),
    ...(surface.lightbox ? ["", `[Open photo](${surface.lightbox.replace(folder, ".")})`] : []),
    ...(surface.folded ? ["", `[Folded](${surface.folded.replace(folder, ".")})`] : []),
    ...(surface.book ? ["", `[Card book](${surface.book.replace(folder, ".")})`] : []),
    ...(surface.scroll ? ["", `[Scroll story](${surface.scroll.replace(folder, ".")})`] : []),
    "",
  ]),
].join("\n");
writeFileSync(`${folder}/REPORT.md`, report);
console.log(`\n${wrong.length ? `${wrong.length} went wrong.` : "All right."}\nScreenshots and report in ${folder}`);
process.exit(wrong.length ? 1 : 0);
