/**
 * Opens every screen of the made-up family at phone size, as each person, and keeps a picture of it.
 * It fails on any error in the browser, on anything wider than the phone, and on an empty page. No AI is used.
 *
 * Usage: npm run test:screens [-- part of a screen's name]
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium, type Page } from "@playwright/test";

const only = process.argv[2] ?? "";
const PORT = 3111;
const address = `http://localhost:${PORT}`;
const pictures = ".data/browser/screens";
mkdirSync(pictures, { recursive: true });
const databaseUrl = `.data/browser/mock-${Date.now()}`;
const env = { ...process.env, DATABASE_URL: databaseUrl, APP_ADDRESS: address, SAMPLE_FAMILY: "on" };
execFileSync(process.execPath, ["--import", "tsx", "mock/family.ts", databaseUrl], { env });

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env, stdio: ["ignore", "ignore", "inherit"] });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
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
        await page.getByRole("button", { name: "Group settings" }).click();
        await page.getByLabel("Aarav").check();
        await look(page, "emma-group");
        await page.getByRole("button", { name: "Keep this" }).click();
        await page.getByText("Only Emma, Raj, Grandpa, Aarav can see this.").or(page.getByText(/Only .*Aarav.* can see this/)).waitFor();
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
        await page.goto(address);
        await page.getByRole("button", { name: "Ask", exact: true }).click();
        await look(page, "emma-ask", 1500);
      }
      if (!only || "emma-arrange".includes(only)) {
        await page.goto(address);
        await page.getByRole("button", { name: "Move things around" }).click();
        await look(page, "emma-arrange");
      }
      if (!only || "emma-planning-result".includes(only)) {
        await page.goto(`${address}/more/planning`);
        await page.getByRole("button", { name: "Show what would be left" }).click();
        await page.getByRole("heading", { name: /What would be left|Nothing would be left/ }).waitFor();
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
        await page.getByRole("button", { name: "Open Reading with Grandpa" }).click();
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
      await page.goto(`${address}/explore`);
      const made = await page.getByRole("link").evaluateAll((all) => all.map((each) => [each.getAttribute("href")!, each.textContent ?? ""] as const).filter(([href]) => /^\/(open|story)\//.test(href)));
      for (const [href, title] of made) {
        const plain = title.replace(/(You choose|Sit back and read)$/, "").toLowerCase().replace(/[^a-z]+/g, "-").replace(/-$/, "");
        await go(page, href, `aarav${href.startsWith("/open") ? "-made" : "-story"}-${plain}`, /mars/.test(plain) ? 9000 : 5000);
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
    const kept = `caches.open("widtoday-kept").then((cache) => cache.keys()).then((all) => ["/", "/more/emergency"].every((path) => all.some((each) => new URL(each.url).pathname === path)))`;
    await page.waitForFunction(kept, null, { timeout: 30_000 });
    await page.goto(address);
    await page.getByLabel("Milk").waitFor();
    // Long enough for the second copy to be taken.
    await page.waitForTimeout(8000);
    server.kill();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    at = "offline";
    const before = problems.length;
    await page.reload();
    await page.getByText("This was saved earlier").waitFor();
    await page.getByLabel("Milk").waitFor();
    if (await page.getByRole("button", { name: "Ask", exact: true }).isEnabled()) problems.push("offline: Ask can still be pressed");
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
  problems.push(`${at}: stopped. ${(error as Error).message.split("\n").slice(0, 3).join(" ")}`);
} finally {
  await browser.close();
  server.kill();
  for (const each of new Set(problems)) console.error(`PROBLEM  ${each}`);
}
process.exitCode = problems.length ? 1 : 0;
