/*
 * Shows the last saved view when the server can't be reached. It only ever answers after the network
 * has failed, and it never sends or changes anything. The page decides what is kept (app/shell/keep.ts);
 * what must not be kept, such as messages and planning, is never marked for keeping by the server.
 */
const KEPT = "widtoday-kept";
const PARTS = "widtoday-parts";
const MOST_PARTS = 400;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const NOT_KEPT = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>WidToday</title>
<body style="font:1.125rem/1.5 system-ui;background:#faf7f2;color:#14124a;display:grid;place-content:center;min-height:90vh;text-align:center;padding:1.5rem">
<h1 style="font-size:1.75rem">We can't reach your home right now</h1><p>This page isn't kept on this device. Everything you have saved is safe.</p>
<p><a style="color:#2f3cf0;font-weight:600" href="/">Go to your home</a> or <a style="color:#2f3cf0;font-weight:600" href="/more/emergency">who to call</a></p></body></html>`;

async function page(request) {
  try {
    return await fetch(request);
  } catch {
    const kept = await (await caches.open(KEPT)).match(new URL(request.url).pathname, { ignoreVary: true });
    return kept ?? new Response(NOT_KEPT, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
  }
}

/** Parts of the app itself have a new name whenever they change, so a copy is never out of date. */
async function part(request) {
  const cache = await caches.open(PARTS);
  const found = await cache.match(request);
  if (found) return found;
  const response = await fetch(request);
  if (response.ok && response.status === 200) {
    await cache.put(request, response.clone());
    const names = await cache.keys();
    if (names.length > MOST_PARTS) await Promise.all(names.slice(0, names.length - MOST_PARTS).map((each) => cache.delete(each)));
  }
  return response;
}

/** What a screen loaded. The key a press of a button gets is left out, so the same question has one copy. */
async function records(request) {
  const { input } = await request.clone().json();
  const name = `${new URL(request.url).pathname}?${encodeURIComponent(JSON.stringify(input))}`;
  return keptOr(request, name);
}

async function keptOr(request, name) {
  const cache = await caches.open(KEPT);
  try {
    const response = await fetch(request);
    if (response.ok && response.headers.get("x-keep") === "yes") await cache.put(name, response.clone());
    return response;
  } catch (error) {
    const kept = await cache.match(name, { ignoreVary: true });
    if (kept) return kept;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") return event.respondWith(page(request));
  if (request.method === "GET" && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/space/"))) return event.respondWith(part(request));
  if (request.method === "GET" && url.pathname.startsWith("/api/files/") && url.searchParams.has("preview")) return event.respondWith(keptOr(request, url.pathname + url.search));
  if (request.method === "POST" && url.pathname.startsWith("/api/tools/")) return event.respondWith(records(request));
});
