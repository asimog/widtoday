"use client";

import { useEffect, useRef } from "react";
import { useCalm } from "@/components/kit";
import { seeded } from "@/shared/seed";
import type { PlaceName, Time } from "./doodle/places";

/**
 * What moves by itself in a scene: rain on a window, snow, waves, fireflies, stars, lights on a ship.
 * The place and the time of day decide it, so the AI never has to ask. It is drawn on its own layer
 * over the place and under nobody's face, and no animation engine touches it.
 */
type Kind = "stars" | "snow" | "leaves" | "waves" | "bubbles" | "fireflies" | "dust" | "sand" | "lights" | "embers" | "birds";

function kindsFor(place: PlaceName, time: Time): Kind[] {
  const night = time === "night";
  const open: Kind[] = night ? ["stars", "fireflies"] : ["birds", "leaves"];
  if (place === "space") return ["stars"];
  if (place === "spaceship") return ["stars", "lights"];
  if (place === "snow" || place === "mountains") return night ? ["stars", "snow"] : ["snow"];
  if (place === "sea" || place === "ship" || place === "beach" || place === "river") return night ? ["stars", "waves"] : ["birds", "waves"];
  if (place === "underwater") return ["bubbles"];
  if (place === "desert") return night ? ["stars", "sand"] : ["sand"];
  if (place === "cave" || place === "castle") return ["embers"];
  if (place === "sky") return night ? ["stars"] : ["birds"];
  if (["forest", "garden", "park", "farm"].includes(place)) return open;
  if (["street", "market"].includes(place)) return night ? ["stars"] : ["birds"];
  return ["dust"];
}

type Bit = { x: number; y: number; a: number; b: number; c: number };
const COUNT: Record<Kind, number> = { stars: 46, snow: 54, leaves: 12, waves: 9, bubbles: 26, fireflies: 16, dust: 20, sand: 34, lights: 8, embers: 26, birds: 4 };
const wrap = (value: number) => ((value % 1) + 1) % 1;

function drawKind(ctx: CanvasRenderingContext2D, kind: Kind, bits: Bit[], time: number, wide: number, high: number) {
  const unit = wide / 100;
  const dot = (x: number, y: number, size: number, colour: string, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x * wide, y * high, Math.max(0.4, size * unit), 0, Math.PI * 2);
    ctx.fill();
  };
  for (const { x, y, a, b, c } of bits) {
    if (kind === "stars") dot(wrap(x + time * 0.003 * a), y * 0.5, 0.2 + b * 0.28, "#fff8dc", 0.25 + 0.65 * Math.abs(Math.sin(time * (0.5 + a) + b * 9)));
    if (kind === "snow") dot(wrap(x + Math.sin(time * 0.6 + a * 9) * 0.03), wrap(y + time * (0.05 + b * 0.06)), 0.35 + c * 0.45, "#ffffff", 0.9);
    if (kind === "dust") dot(wrap(x + time * 0.006 * (a - 0.5)), wrap(y - time * 0.008 * b), 0.22 + c * 0.22, "#fff3cf", 0.25 + 0.35 * Math.abs(Math.sin(time * 0.6 + a * 8)));
    if (kind === "sand") dot(wrap(x + time * (0.08 + a * 0.12)), 0.66 + y * 0.32 + Math.sin(time * 2 + b * 9) * 0.006, 0.22, "#f6dda0", 0.65);
    if (kind === "bubbles") dot(x + Math.sin(time * 1.4 + a * 9) * 0.012, wrap(y - time * (0.05 + b * 0.07)), 0.35 + c * 0.8, "#e6fbff", 0.5);
    if (kind === "embers") dot(x + Math.sin(time * 1.2 + a * 9) * 0.015, 1 - wrap(y + time * (0.04 + b * 0.05)) * 0.8, 0.22 + c * 0.22, "#ffb347", 0.75 * Math.abs(Math.sin(time * 2 + a * 9)));
    if (kind === "fireflies") dot(x + Math.sin(time * 0.5 + a * 9) * 0.05, 0.45 + y * 0.45 + Math.cos(time * 0.7 + b * 9) * 0.03, 0.4, "#e8ff7a", Math.max(0, Math.sin(time * 1.6 + c * 12)));
    if (kind === "lights") dot(0.08 + x * 0.84, 0.72 + y * 0.16, 0.7, ["#ff6b5e", "#ffd84a", "#7be0c0"][Math.floor(a * 3)] ?? "#ffd84a", Math.sin(time * (2 + b * 3) + c * 9) > 0 ? 0.95 : 0.15);
    if (kind === "waves") {
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = unit * 0.45;
      ctx.lineCap = "round";
      const at = wrap(x + Math.sin(time * 0.5 + a * 9) * 0.04);
      ctx.beginPath();
      ctx.moveTo(at * wide, (0.7 + y * 0.26) * high);
      ctx.quadraticCurveTo((at + 0.035) * wide, (0.69 + y * 0.26 - Math.abs(Math.sin(time + b * 9)) * 0.02) * high, (at + 0.07 + c * 0.04) * wide, (0.7 + y * 0.26) * high);
      ctx.stroke();
    }
    if (kind === "leaves") {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = ["#7a9e4f", "#d58b3a", "#c9593f"][Math.floor(a * 3)] ?? "#7a9e4f";
      ctx.save();
      ctx.translate(wrap(x + time * 0.018 + Math.sin(time + b * 9) * 0.03) * wide, wrap(y + time * (0.035 + c * 0.03)) * high);
      ctx.rotate(time * (0.6 + b) + a * 6);
      ctx.beginPath();
      ctx.ellipse(0, 0, unit * 0.95, unit * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (kind === "birds") {
      const flap = Math.sin(time * 6 + a * 9) * unit * 0.9;
      const [at, up] = [wrap(x + time * (0.016 + b * 0.012)) * wide, (0.1 + y * 0.2) * high];
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = "#3d3437";
      ctx.lineWidth = unit * 0.3;
      ctx.beginPath();
      ctx.moveTo(at - unit * 1.5, up - flap);
      ctx.quadraticCurveTo(at - unit * 0.5, up - unit * 0.5, at, up);
      ctx.quadraticCurveTo(at + unit * 0.5, up - unit * 0.5, at + unit * 1.5, up - flap);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

export function Living({ place, time, pixels }: { place: PlaceName; time: Time; pixels: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const calm = useCalm();
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (calm || !canvas || !ctx) return;
    const random = seeded(`living ${place} ${time}`);
    const layers = kindsFor(place, time).map((kind) => ({ kind, bits: Array.from({ length: COUNT[kind] }, (): Bit => ({ x: random.between(0, 1), y: random.between(0, 1), a: random.between(0, 1), b: random.between(0, 1), c: random.between(0, 1) })) }));
    // An 8-bit scene is made of big squares, and so is what moves in it.
    const [wide, high] = pixels ? [128, 96] : [480, 360];
    canvas.width = wide;
    canvas.height = high;
    let near = true;
    let frame = 0;
    let last = 0;
    const watch = new IntersectionObserver(([seen]) => void (near = seen?.isIntersecting ?? true));
    watch.observe(canvas);
    const tick = (now: number) => {
      if (near && !document.hidden && now - last > (pixels ? 120 : 40)) {
        last = now;
        ctx.clearRect(0, 0, wide, high);
        for (const { kind, bits } of layers) drawKind(ctx, kind, bits, now / 1000, wide, high);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [calm, pixels, place, time]);
  return calm ? null : <canvas ref={ref} className="wt-layer" aria-hidden />;
}
