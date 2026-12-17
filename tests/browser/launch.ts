import { chromium } from "@playwright/test";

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
