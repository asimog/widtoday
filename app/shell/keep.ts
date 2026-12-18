"use client";

import { useEffect, useState } from "react";

/**
 * Keeps the last view of recent pages on this device, for when the server can't be reached. Messages,
 * documents and private planning are never kept. Copies belong to one person: when someone else uses
 * the device, or it is signed out, they are thrown away first.
 */
const KEPT = "widtoday-kept";
const WHO = "widtoday-kept-for";
const MOST_PAGES = 30;
const OFTEN_ENOUGH = 5 * 60 * 1000;
const MAY_KEEP = /^\/$|^\/explore$|^\/more\/emergency$|^\/(open|app|story)\/[0-9a-f-]+$/;
const supported = () => "caches" in window && "serviceWorker" in navigator;
const lastKept = new Map<string, number>();

export async function forgetKept() {
  if (!supported()) return;
  lastKept.clear();
  localStorage.removeItem(WHO);
  await caches.delete(KEPT);
}

async function keepPage(path: string, who: string) {
  if (localStorage.getItem(WHO) !== who) {
    await forgetKept();
    localStorage.setItem(WHO, who);
  }
  if (!MAY_KEEP.test(path) || Date.now() - (lastKept.get(path) ?? 0) < OFTEN_ENOUGH) return;
  const response = await fetch(path, { headers: { accept: "text/html" } });
  // Signed out, or switched to someone else, while it was loading.
  if (!response.ok || response.redirected || localStorage.getItem(WHO) !== who) return;
  // All of it, before the copy from last time goes. Losing touch halfway must not lose both.
  const words = await response.text();
  lastKept.set(path, Date.now());
  const cache = await caches.open(KEPT);
  await cache.delete(path);
  await cache.put(path, new Response(words, { headers: { "content-type": "text/html; charset=utf-8" } }));
  // The page needs its scripts and styles too, even if it was never opened here. Loading them once is
  // enough: the worker keeps every one it sees.
  const parts = new Set(words.match(/\/_next\/static\/[\w./~-]+\.(?:js|css)/g) ?? []);
  await Promise.all([...parts].map((each) => fetch(each).then((part) => part.blob()).catch(() => {})));
  const pages = (await cache.keys()).filter((each) => MAY_KEEP.test(new URL(each.url).pathname) && !["/", "/more/emergency"].includes(new URL(each.url).pathname));
  await Promise.all(pages.slice(0, Math.max(0, pages.length - MOST_PAGES)).map((each) => cache.delete(each)));
}

/** Keeps the page being looked at, and always who to call in an emergency. */
export function useKeeping(on: boolean, path: string, who: string, reached: boolean) {
  useEffect(() => {
    if (!on || !supported() || !reached) return;
    void navigator.serviceWorker.register("/keep.js").catch(() => {});
    let gone = false;
    let soon: ReturnType<typeof setTimeout> | undefined;
    // Clear another person's cached responses immediately so early tool reads aren't wiped later.
    void (async () => {
      if (localStorage.getItem(WHO) !== who) {
        await forgetKept();
        if (gone) return;
        localStorage.setItem(WHO, who);
      }
      soon = setTimeout(() => {
        void navigator.serviceWorker.ready
          .then(() => keepPage(path, who))
          .then(() => keepPage("/more/emergency", who))
          .catch(() => {});
      }, 2500);
    })();
    return () => {
      gone = true;
      clearTimeout(soon);
    };
  }, [on, path, reached, who]);
}

const LOST = "widtoday-lost";
/** Anything that couldn't reach the server says so, and the whole app shows it. */
export const lostTouch = () => window.dispatchEvent(new Event(LOST));

/** Whether the server can be reached. It asks again by itself only while it can't. */
export function useReached(onBack: () => void) {
  const [reached, setReached] = useState(true);
  useEffect(() => {
    let again: ReturnType<typeof setTimeout> | undefined;
    let away = false;
    const look = async () => {
      clearTimeout(again);
      const there = await fetch("/api/here", { cache: "no-store" }).then((response) => response.ok, () => false);
      if (there && away) onBack();
      away = !there;
      setReached(there);
      if (!there) again = setTimeout(() => void look(), 8000);
    };
    const check = () => void look();
    void look();
    for (const name of [LOST, "offline", "online"]) addEventListener(name, check);
    return () => {
      clearTimeout(again);
      for (const name of [LOST, "offline", "online"]) removeEventListener(name, check);
    };
  }, [onBack]);
  return reached;
}
