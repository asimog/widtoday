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
import { launchBrowser } from "../browser/launch";
import { ask, type Trace } from "@/agent/run";
import { createHousehold, openSession, signIn } from "@/server/people";
import { connect, setConnection } from "@/server/platform/database";
import { addItem, createList } from "@/server/records/lists";
import { addEvent } from "@/server/records/events";
import { openStory } from "@/server/records/stories";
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
  await make(`memory-${run}`, "Keep the memory of the day we drove to the sea and it rained", "memory");
  await make(`family-${run}`, "Show me our family, with a card for each person");
  await make(`recipe-${run}`, "Our dal recipe: lentils and turmeric. Wash the lentils, then boil until soft. Show it as a recipe card.");
  await make(`list-${run}`, "What's left on the shopping list? Let me tick things off");
  await make(`search-${run}`, "Look up why Mars is red, and show me with a fact", "discover");
  if (run === 1) await make(`child-${run}`, "A page of my own stories and things I made", undefined, undefined, leo);
}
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

  // The falling-ball Discover world should offer its 3D view; press it and prove a Rapier canvas appears.
  const fall = surfaces.find((surface) => surface.name.startsWith("drop")) ?? surfaces.find((surface) => surface.name.startsWith("discover"));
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
    "",
  ]),
].join("\n");
writeFileSync(`${folder}/REPORT.md`, report);
console.log(`\n${wrong.length ? `${wrong.length} went wrong.` : "All right."}\nScreenshots and report in ${folder}`);
process.exit(wrong.length ? 1 : 0);
