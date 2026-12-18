"use client";

import { useEffect, useRef, useState } from "react";
import { draw, type Picture } from "./doodle/draw";

/** Drawings already made, so turning back a page shows it at once. */
const kept = new Map<string, OffscreenCanvas | HTMLCanvasElement>();
const MOST = 40;

/** Shows a drawn picture. It never loads anything: our own code draws it, the same way every time. */
export function DrawnPicture({ picture, width = 900, label, className }: { picture: Picture; width?: number; label?: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify([picture, width]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    // After the next paint, so words appear first and a slow phone never feels stuck.
    const frame = requestAnimationFrame(() => {
      try {
        let ready = kept.get(key);
        if (!ready) {
          ready = document.createElement("canvas");
          const [given, wide] = JSON.parse(key) as [Picture, number];
          draw(ready, given, wide);
          if (kept.size >= MOST) kept.delete(kept.keys().next().value!);
          kept.set(key, ready);
        }
        canvas.width = ready.width;
        canvas.height = ready.height;
        canvas.getContext("2d")?.drawImage(ready, 0, 0);
        canvas.dataset.drawn = "true";
      } catch {
        setFailed(true);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [key]);
  if (failed) return <span className={className} role="img" aria-label={label} data-empty />;
  return <canvas ref={ref} className={className} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} />;
}
