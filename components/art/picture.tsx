"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { draw, type Picture, type Theme } from "./doodle/draw";

/** Each drawing already made, so turning back a page shows it at once. */
type Drawn = { canvas: HTMLCanvasElement | OffscreenCanvas; width: number; height: number };
const kept = new Map<string, Drawn>();
/** A few large pages, or more small pictures: about 100 MB of bitmaps at the very most. */
const MOST = 48;
const PIXELS = 26_000_000;

const themeOf = (): Theme => (typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? "dark" : "light");

const watchers = new Set<() => void>();
let themeWatch: MutationObserver | null = null;

/** One watcher for every drawing: changing the look repaints pictures without a reload. */
function watchTheme(notify: () => void) {
  watchers.add(notify);
  if (!themeWatch && typeof MutationObserver !== "undefined") {
    themeWatch = new MutationObserver(() => watchers.forEach((each) => each()));
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
  }
  return () => {
    watchers.delete(notify);
    if (!watchers.size) {
      themeWatch?.disconnect();
      themeWatch = null;
    }
  };
}

const useTheme = () => useSyncExternalStore(watchTheme, themeOf, () => "light" as const);

function remember(key: string, one: Drawn) {
  kept.delete(key);
  kept.set(key, one);
  let pixels = 0;
  for (const each of kept.values()) pixels += each.width * each.height;
  while (kept.size > MOST || pixels > PIXELS) {
    const oldest = kept.keys().next().value;
    if (!oldest) break;
    const gone = kept.get(oldest);
    kept.delete(oldest);
    pixels -= gone ? gone.width * gone.height : 0;
  }
}

/** Shows a drawn picture. It never loads anything: our own code draws it, the same way every time. */
export function DrawnPicture({ picture, width = 900, label, className }: { picture: Picture; width?: number; label?: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();
  const key = `${theme}|${JSON.stringify([picture, width])}`;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    setFailed(false);
    // After the next paint, so words appear first and a slow phone never feels stuck.
    const raf: (run: FrameRequestCallback) => number = typeof requestAnimationFrame === "function" ? requestAnimationFrame : (run) => setTimeout(() => run(Date.now()), 16) as unknown as number;
    const caf: (handle: number) => void = typeof cancelAnimationFrame === "function" ? cancelAnimationFrame : (handle) => clearTimeout(handle);
    const frame = raf(() => {
      try {
        let ready = kept.get(key);
        if (!ready) {
          const made = document.createElement("canvas");
          const [given, wide] = JSON.parse(key.slice(key.indexOf("|") + 1)) as [Picture, number];
          draw(made, given, wide, theme);
          ready = { canvas: made, width: made.width, height: made.height };
          remember(key, ready);
        } else {
          remember(key, ready);
        }
        canvas.width = ready.width;
        canvas.height = ready.height;
        canvas.getContext("2d")?.drawImage(ready.canvas, 0, 0);
        canvas.dataset.drawn = "true";
      } catch {
        setFailed(true);
      }
    });
    return () => caf(frame);
  }, [key, theme]);
  if (failed) return <span className={className} role="img" aria-label={label} data-empty />;
  return <canvas ref={ref} className={className} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} />;
}
