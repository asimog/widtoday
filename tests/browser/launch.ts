import { chromium, type Page } from "@playwright/test";

/**
 * Opens the browser with the computer's own graphics card, the faster one if there are two. Drawing in
 * software makes the 3D and the turning books so slow that a test can jam. Says which card it got.
 */
export async function launchBrowser(args: string[] = []) {
  const card = process.platform === "win32" ? ["--use-angle=d3d11"] : [];
  // The full browser, because the small one Playwright uses without a window can't reach the card.
  const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--force_high_performance_gpu", ...card, ...args] });
  const page = await browser.newPage();
  const name = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl");
    const more = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && more ? String(gl.getParameter(more.UNMASKED_RENDERER_WEBGL)) : "none";
  });
  await page.close();
  console.log(`    drawing with: ${name}`);
  return browser;
}

/**
 * Asks WidToday the way a person does now: in a new chat, with the message box and Send. The Ask
 * button and its dialog are gone.
 */
export async function askWidToday(page: Page, address: string, words: string) {
  await page.goto(`${address}/chat/new`);
  await page.getByRole("textbox", { name: "Message" }).fill(words);
  await page.getByRole("button", { name: "Send", exact: true }).click();
}

/** The bar on Home that opens a chat to ask in. It is there only for someone who may make things. */
export const askBar = (page: Page) => page.getByRole("button", { name: /^Ask for anything/ });

/** Waits until WidToday has finished answering in a chat, and fails with its own words if it couldn't. */
export async function answered(page: Page) {
  await page.getByRole("button", { name: "Stop", exact: true }).waitFor({ timeout: 10_000 }).catch(() => {});
  await page.getByRole("button", { name: "Send", exact: true }).waitFor({ timeout: 240_000 });
  const trouble = page.locator('[data-trouble="true"]').last();
  if (await trouble.count()) throw new Error(`WidToday said: ${(await trouble.innerText()).replace(/\s+/g, " ")}`);
}
