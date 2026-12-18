/**
 * Opens every screen of the made-up family at phone size, as each person, and keeps a picture of it.
 * It fails on any error in the browser, on anything wider than the phone, and on an empty page. No AI is used.
 *
 * Usage: npm run test:screens [-- part of a screen's name]
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { type Page } from "@playwright/test";
import { launchBrowser } from "./launch";

const only = process.argv[2] ?? "";
const PORT = 3111;
const address = `http://localhost:${PORT}`;
const pictures = ".data/browser/screens";
mkdirSync(pictures, { recursive: true });
const databaseUrl = `.data/browser/mock-${Date.now()}`;
const env = { ...process.env, DATABASE_URL: databaseUrl, APP_ADDRESS: address, SAMPLE_FAMILY: "on" };
execFileSync(process.execPath, ["--import", "tsx", "mock/family.ts", databaseUrl], { env });

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env, stdio: ["ignore", "ignore", "inherit"] });
const browser = await launchBrowser();
const problems: string[] = [];
let at = "";

const look = async (page: Page, name: string, wait = 900) => {
  if (only && !name.includes(only)) return;
  await page.waitForTimeout(wait);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 1) problems.push(`${name}: ${wide}px wider than the phone`);
  if ((await page.locator("body").innerText()).trim().length < 20) problems.push(`${name}: nearly empty`);
  if (await page.getByText("Part of this couldn't be shown").count()) problems.push(`${name}: part of it couldn't be shown`);
  // A page turned in 3D can't always be joined up into one long picture, so this falls back to the window.
  const path = `${pictures}/${name}.png`;
  await page.screenshot({ path, fullPage: true, timeout: 8000 }).catch(() => page.screenshot({ path, timeout: 8000 })).catch(() => console.log(`    ${name}: the tool couldn't take a picture, so look at this one yourself`));
  console.log(`ok  ${name}`);
};

try {
  for (let tries = 0; tries < 60 && !(await fetch(address).then((each) => each.ok, () => false)); tries++) await new Promise((resolve) => setTimeout(resolve, 500));
  const enter = async (name: string) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    page.on("pageerror", (error) => problems.push(`${name} ${at}: ${(error.stack ?? error.message).slice(0, 500)}`));
    page.on("console", (message) => message.type() === "error" && problems.push(`${name} ${at}: ${message.text().slice(0, 300)}`));
    // As a judge does: no sign-in, then a tap on a face.
    await page.goto(address);
    await page.getByRole("heading", { name: "Emma's home" }).waitFor({ timeout: 60_000 });
    if (name !== "Emma") await page.getByRole("group", { name: "See it as" }).getByRole("button", { name }).click();
    await page.getByRole("heading", { name: `${name}'s home` }).waitFor();
    return page;
  };
  const go = async (page: Page, path: string, name: string, wait?: number) => {
    if (only && !name.includes(only)) return;
    at = path;
    await page.goto(address + path);
    await look(page, name, wait);
  };

  if (!only || "start-again".includes(only)) {
    const page = await enter("Aarav");
    const other = await enter("Emma");
    at = "start again";
    const before = await page.evaluate(() => document.querySelector("article")!.id);
    await page.getByRole("button", { name: "Start again" }).click();
    await look(page, "start-again-question");
    const began = Date.now();
    await page.getByRole("dialog").getByRole("button", { name: "Start again" }).click();
    await page.waitForFunction((id) => document.querySelector("article") && document.querySelector("article")!.id !== id, before, { timeout: 60_000 });
    await page.getByRole("heading", { name: "Aarav's home" }).waitFor();
    console.log(`    starting again took ${((Date.now() - began) / 1000).toFixed(1)} s`);
    // Someone else's copy is untouched.
    await other.reload();
    await other.getByRole("heading", { name: "Emma's home" }).waitFor();
    for (const each of [page, other]) await each.context().close();
  }

  for (const name of ["Emma", "Raj", "Aarav", "Grandpa"]) {
    const page = await enter(name);
    const who = name.toLowerCase();
    await look(page, `${who}-home`, 2000);
    for (const path of ["/family", "/explore", "/more"]) await go(page, path, who + path.replace("/", "-"), 1500);
    if (name === "Emma") {
      for (const path of ["people", "features", "children", "activity", "house", "planning", "devices", "you", "away", "care", "photos", "emergency"]) await go(page, `/more/${path}`, `emma-more-${path}`);
      await go(page, "/find", "emma-find");
      if (!only || "emma-find-results".includes(only)) {
        await page.goto(`${address}/find`);
        await page.getByRole("searchbox").fill("Groceries");
        await page.getByRole("button", { name: "Find" }).click();
        await page.getByRole("heading", { name: "For “Groceries”" }).waitFor();
        await look(page, "emma-find-results");
        await page.getByRole("button", { name: "Groceries list" }).click();
        await page.getByRole("link", { name: "Open “Groceries”" }).waitFor();
        await look(page, "emma-find-list");
      }
      if (!only || "emma-group".includes(only)) {
        await page.goto(`${address}/family`);
        await page.getByLabel("Who to talk to").getByRole("button", { name: "Sunday lunch" }).click();
        await page.getByRole("button", { name: "Who is here, and more" }).click();
        await page.getByLabel("Aarav").check();
        await look(page, "emma-group");
        await page.getByRole("button", { name: "Add them" }).click();
        await page.getByText(/Emma.*Aarav.*can see this/).waitFor();
      }
      if (!only || "emma-role".includes(only)) {
        await page.goto(`${address}/more/people`);
        await page.getByLabel("In this home, Grandpa is").selectOption("adult");
        await look(page, "emma-role");
        await page.getByRole("button", { name: "Change it" }).click();
        await page.getByRole("group", { name: "Change what Grandpa is?" }).waitFor({ state: "detached" });
        if ((await page.getByLabel("In this home, Grandpa is").inputValue()) !== "adult") problems.push("emma-role: Grandpa's role didn't change");
      }
      if (!only || "emma-ask".includes(only)) {
        await page.goto(`${address}/chat/new`);
        await page.getByRole("textbox", { name: "Message" }).waitFor();
        await look(page, "emma-ask", 1500);
      }
      if (!only || "emma-tidy".includes(only)) {
        await page.goto(address);
        await page.getByText("You haven't used Packing for Goa").waitFor();
        await page.getByRole("button", { name: "Tidy it away" }).click();
        await page.locator("article").getByRole("heading", { name: "Packing for Goa" }).waitFor({ state: "detached" });
        await page.goto(`${address}/more/away`);
        await page.getByText("Packing for Goa").first().waitFor();
        await look(page, "emma-tidy");
      }
      if (!only || "emma-storybook".includes(only)) {
        await page.goto(address);
        await page.getByRole("button", { name: "Yes, put it there" }).click();
        await page.getByRole("button", { name: "Yes, put it there" }).waitFor({ state: "detached" });
        await page.goto(`${address}/family`);
        await page.getByRole("link", { name: "The Family Storybook" }).click();
        await page.getByRole("button", { name: /The night the lights went out/ }).waitFor();
        await page.getByRole("button", { name: /The red bicycle/ }).waitFor();
        await look(page, "emma-storybook", 1500);
        await page.getByRole("button", { name: /The red bicycle/ }).click();
        await page.waitForURL(/\/(chat|story)\//);
      }
      if (!only || "emma-history".includes(only)) {
        await page.goto(`${address}/family/history`);
        const tree = page.getByRole("region", { name: "Family tree" });
        for (const each of ["Great-grandpa Tom", "Grandpa", "Grandma Lila", "Dadi Meera", "Emma", "Raj", "Aarav"]) await tree.getByRole("button", { name: each, exact: false }).first().waitFor();
        if (await page.getByText("Not joined to the tree yet").count()) problems.push("emma-history: someone isn't in the tree");
        await look(page, "emma-history", 2500);
        await page.getByRole("heading", { name: "The night train" }).waitFor();
        await tree.getByRole("button", { name: /Grandma Lila/ }).click();
        await page.getByText("The life of Grandma Lila").waitFor();
        await page.getByRole("heading", { name: "The night train" }).waitFor({ state: "detached" });
        await look(page, "emma-history-one-life");
        await page.getByRole("button", { name: "Add someone to the tree" }).click();
        await page.getByLabel("Their name").fill("Aunt Rosa");
        await page.getByLabel("Born, such as 1938").fill("1979");
        await page.getByRole("radio", { name: "child" }).check({ force: true });
        await page.getByLabel("of", { exact: true }).selectOption({ label: "Grandma Lila" });
        await page.getByRole("button", { name: "Add them" }).click();
        // Press Aunt Rosa on her branch so the tree redraws around her, showing Grandma Lila and both children.
        await page.getByRole("button", { name: /Aunt Rosa/ }).click();
        await tree.getByRole("button", { name: /Aunt Rosa/ }).waitFor();
        await tree.getByRole("button", { name: /Grandma Lila/ }).waitFor();
        await tree.getByRole("button", { name: /Emma/ }).waitFor();
        await look(page, "emma-history-added");
      }
      if (!only || "emma-with".includes(only)) {
        await page.goto(`${address}/family`);
        await page.getByLabel("Who to talk to").getByRole("button", { name: "Grandpa" }).click();
        await page.getByRole("button", { name: "Who is here, and more" }).click();
        await page.getByRole("link", { name: "Everything you and Grandpa share" }).click();
        await page.getByRole("heading", { name: "You and Grandpa" }).last().waitFor();
        await page.getByText("A memory from Grandpa").first().waitFor();
        await look(page, "emma-with", 2000);
      }
      if (!only || "emma-week".includes(only)) {
        await page.goto(`${address}/family`);
        await page.getByRole("region", { name: "Our week" }).getByRole("link").click();
        await page.getByText("No hands held").waitFor();
        await look(page, "emma-week", 1500);
      }
      if (!only || "emma-reset".includes(only)) {
        await page.goto(address);
        const names = () => page.locator("article .wt-panel > h2").allInnerTexts();
        await page.getByRole("button", { name: "Move things around" }).click();
        await page.getByRole("button", { name: "Take Groceries off my home" }).click();
        await page.getByRole("button", { name: "Keep this" }).click();
        await page.locator("article").getByRole("heading", { name: "Groceries" }).waitFor({ state: "detached" });
        await page.locator("article").getByRole("heading", { name: "Chores this week" }).waitFor();
        const before = await names();
        await page.getByRole("button", { name: "Move things around" }).click();
        await page.getByRole("button", { name: "Reset my page" }).click();
        await look(page, "emma-reset-question");
        await page.getByRole("button", { name: "Yes, reset my page" }).click();
        await page.getByText("Your page is back to how it began").waitFor();
        await page.locator("article").getByRole("heading", { name: "Groceries" }).waitFor();
        await look(page, "emma-reset");
        await page.getByRole("button", { name: "Undo" }).click();
        await page.locator("article").getByRole("heading", { name: "Groceries" }).waitFor({ state: "detached" });
        if ((await names()).join() !== before.join()) problems.push(`emma-reset: undo gave ${await names()} instead of ${before}`);
      }
      if (!only || "emma-arrange".includes(only)) {
        await page.goto(address);
        await page.getByRole("button", { name: "Move things around" }).click();
        await look(page, "emma-arrange");
      }
      if (!only || "emma-planning-result".includes(only)) {
        // The planner is one living picture and one box, never a form.
        await page.goto(`${address}/more/planning`);
        await page.getByRole("textbox", { name: "Say it in your own words" }).waitFor();
        if ((await page.locator("main form, main input:not([type=hidden])").count()) > 1) problems.push("emma-planning-result: the planner shows more than one box");
        await look(page, "emma-planning-result");
      }
    }
    if (name === "Grandpa") await go(page, "/more/care", "grandpa-more-care");
    if (name === "Aarav") {
      if (!only || "aarav-chat".includes(only)) {
        await page.goto(`${address}/family`);
        await page.getByLabel("Who to talk to").getByRole("button", { name: "Grandpa" }).click();
        await page.getByText("How is the new tooth?").waitFor();
        await look(page, "aarav-chat");
      }
      if (!only || "aarav-app aarav-offer".includes(only)) {
        await page.goto(address);
        await page.getByRole("navigation", { name: "Apps" }).getByRole("link", { name: "Molecules" }).click();
        await page.getByRole("heading", { name: "Molecules", level: 1 }).waitFor();
        await look(page, "aarav-app", 4000);
        await page.goto(address);
        await page.locator("[data-opens] h2", { hasText: "Reading with Grandpa" }).click();
        await page.getByRole("button", { name: "What you can do here" }).click();
        await page.getByRole("button", { name: "Put it on someone's home" }).click();
        await page.getByRole("listitem").filter({ hasText: "Grandpa" }).getByRole("button", { name: "Ask first" }).click();
        await page.getByText("Waiting for a yes").waitFor();
        await look(page, "aarav-offer");
        // The other side of it, on the same copy.
        await page.goto(address);
        await look(page, "aarav-offered");
        await page.getByRole("group", { name: "See it as" }).getByRole("button", { name: "Grandpa" }).click();
        await page.getByRole("heading", { name: "Grandpa's home" }).waitFor();
        await look(page, "grandpa-asked");
        await page.getByRole("button", { name: "Yes, put it there" }).click();
        await page.locator("article").getByText("New from Aarav").waitFor();
        await page.getByRole("group", { name: "See it as" }).getByRole("button", { name: "Aarav" }).click();
        await page.getByText("Grandpa said yes").waitFor();
      }
      if (!only || "aarav-print".includes(only)) {
        await page.goto(`${address}/explore`);
        await page.getByRole("link", { name: /The red bicycle/ }).click();
        await page.getByRole("button", { name: "What you can do here" }).click();
        await look(page, "aarav-story-more", 1200);
        await page.getByRole("button", { name: "Print it as a book" }).click();
        await page.waitForURL(/\/print$/);
        await page.locator(".wt-sheet").nth(3).waitFor();
        await look(page, "aarav-print", 1500);
        const paper = (await page.pdf({ path: `${pictures}/aarav-print.pdf`, format: "A5", printBackground: true })).toString("latin1");
        const sheets = paper.match(/\/Type\s*\/Page[^s]/g)?.length ?? 0;
        if (sheets !== 4) problems.push(`aarav-print: the book has ${sheets} sheets of paper instead of 4`);
      }
      await page.goto(`${address}/explore`);
      const made = await page.getByRole("link").evaluateAll((all) => all.map((each) => [each.getAttribute("href")!, each.textContent ?? ""] as const).filter(([href]) => /^\/(open|story)\//.test(href)));
      for (const [href, title] of made) {
        const plain = title.replace(/(You choose|Sit back and read)$/, "").toLowerCase().replace(/[^a-z]+/g, "-").replace(/-$/, "");
        await go(page, href, `aarav${href.startsWith("/open") ? "-made" : "-story"}-${plain}`, /mars/.test(plain) ? 9000 : 5000);
        if (/watch/.test(plain) && (!only || `aarav-made-${plain}`.includes(only))) {
          await page.getByRole("button", { name: "The other side" }).click();
          await look(page, "aarav-watch-behind", 2500);
        }
        // Turns one page, to see that it can be read on and not only opened.
        const next = page.getByRole("button", { name: "Next", exact: true });
        if (href.startsWith("/story") && (!only || `aarav-story-${plain}`.includes(only)) && (await next.count())) {
          await next.click();
          await page.waitForTimeout(1500);
          const frames = await page.evaluate<number>(
            // As text, because the runner adds helpers to functions that the page doesn't have.
            `new Promise((done) => { let count = 0; const until = performance.now() + 1000; const tick = () => (performance.now() > until ? done(count) : (count++, requestAnimationFrame(tick))); requestAnimationFrame(tick); })`,
          );
          console.log(`    ${plain}: ${frames} frames a second with a page open`);
          await look(page, `aarav-story-${plain}-page-2`, 1500);
        }
      }
    }
    await page.context().close();
  }

  // Last, because it stops the server.
  if (!only || "offline".includes(only)) {
    const page = await enter("Emma");
    const hasKept = async (check: (paths: string[]) => boolean, ms: number, what: string) => {
      for (let end = Date.now() + ms; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 250))) {
        const paths = await page.evaluate(async () => (await (await caches.open("widtoday-kept")).keys()).map((each) => new URL(each.url).pathname));
        if (check(paths)) return;
      }
      throw new Error(what);
    };
    await hasKept((paths) => ["/", "/more/emergency"].every((path) => paths.includes(path)), 30_000, "Home and emergency pages were not cached");
    await page.goto(address);
    await page.getByLabel("Milk").waitFor();
    await hasKept((paths) => ["/", "/more/emergency"].every((path) => paths.includes(path)) && paths.some((path) => path.startsWith("/api/tools/")), 15_000, "Tool reads were not cached");
    at = "offline";
    const before = problems.length;
    server.kill();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await page.reload();
    await page.getByText("This was saved earlier").waitFor();
    await page.getByLabel("Milk").waitFor();
    if (await page.getByRole("button", { name: /^Ask for anything/ }).isEnabled()) problems.push("offline: Ask can still be pressed");
    await look(page, "offline-home");
    await page.goto(`${address}/more/emergency`);
    await page.getByRole("link", { name: /Ambulance/ }).waitFor();
    await look(page, "offline-emergency");
    await page.goto(`${address}/family`);
    await page.getByRole("heading", { name: "We can't reach your home right now" }).waitFor();
    const copies = await page.evaluate(async () => {
      const cache = await caches.open("widtoday-kept");
      return Promise.all((await cache.keys()).map(async (each) => `${each.url} ${await (await cache.match(each))!.text()}`));
    });
    for (const each of copies) if (/Who is cooking on Sunday|House insurance|Blue folder/.test(each)) problems.push(`offline: something private was kept: ${each.slice(0, 80)}`);
    console.log(`    ${copies.length} things were kept on the device`);
    // The browser itself says each failed request is an error. Here that is what was meant to happen.
    problems.splice(before, problems.length, ...problems.slice(before).filter((each) => !/Failed to load resource|ERR_CONNECTION|Failed to fetch/.test(each)));
    await page.context().close();
  }
} catch (error) {
  // Said here, so what else was found is still told.
  for (const page of browser.contexts().flatMap((each) => each.pages())) await page.screenshot({ path: `${pictures}/stopped.png` }).catch(() => {});
  problems.push(`${at}: stopped. ${(error as Error).message.split("\n").slice(0, 3).join(" ")}`);
} finally {
  await browser.close();
  server.kill();
  for (const each of new Set(problems)) console.error(`PROBLEM  ${each}`);
}
process.exitCode = problems.length ? 1 : 0;
