import {
  camera, Gfx, PENCIL, project, renderMarker, renderPixel, renderScratch, renderStorybook, renderSumi,
  type Env, type P, type Part, type Scene,
} from "@/vendor/anidoodle/anidoodle.mjs";
import type { Feeling, Look, PoseName } from "@/shared/looks";
import { seeded } from "@/shared/seed";
import { lighter, mix, shadeOf } from "./colour";
import { coloursOf, person } from "./people";
import { H, place, W, type PlaceName, type Time } from "./places";

/** How a picture is drawn. One for each kind of experience, so everything in it matches. */
export const STYLES = ["storybook", "comic", "pixel", "ink", "scratchboard"] as const;
export type Style = (typeof STYLES)[number];

/** Which way the room is lit. The drawings keep their paper either way; the light and grain change. */
export type Theme = "light" | "dark";

export type Standing = {
  look: Look;
  pose?: PoseName;
  feeling?: Feeling;
  /** Across the picture, from 0 at the left to 1 at the right. */
  at: number;
  /** Which way they face. */
  faces?: "left" | "right" | "us";
};

const surface = (w: number, h: number) => {
  const canvas = typeof OffscreenCanvas === "undefined" ? Object.assign(document.createElement("canvas"), { width: w, height: h }) : new OffscreenCanvas(w, h);
  return { canvas, ctx: canvas.getContext("2d") as CanvasRenderingContext2D };
};
const YAW = { left: -32, right: 32, us: -10 };
const HEIGHT = 1.68;

/** Where someone stands: feet a little into the floor, tall enough to read on a phone. */
function standing(one: Standing, floor: number) {
  const feet = Math.min(H - 70, floor + 120);
  const tall = 560;
  // A long lens far away, so nobody is stretched at the edges.
  const distance = 9;
  return camera([0, 0.8, distance], [0, 0.8, 0], (tall / HEIGHT) * distance, W * (0.12 + one.at * 0.76), feet - (0.8 * tall) / HEIGHT);
}

/**
 * Everyone in a picture as parts, each person's kept apart so two can wear the same colour
 * differently. Glasses hide the eyes when a face is a few pixels wide, so `plain` leaves them off.
 */
function cast(people: Standing[], floor: number, plain: boolean) {
  const colours: Record<string, string> = {};
  const parts: Part[] = [];
  let shadow: P[] = [];
  const shadows: P[][] = [];
  people.forEach((one, index) => {
    const scene = person(plain ? { ...one.look, glasses: false } : one.look, { pose: one.pose, feeling: one.feeling, yaw: YAW[one.faces ?? "us"] }, standing(one, floor), project);
    const own = (name: string) => `p${index}-${name}`;
    for (const [role, colour] of Object.entries(coloursOf(one.look))) colours[own(role)] = colour;
    const role = (name: string) => (name === "line" ? name : own(name));
    parts.push(
      ...scene.parts.map((part) => ({
        ...part,
        id: own(part.id),
        role: role(part.role),
        marks: part.marks.map((mark) => ({ ...mark, role: role(mark.role) })),
        over: part.over?.map(own),
        clipTo: part.clipTo && own(part.clipTo),
        seams: part.seams?.map((seam) => ({ ...seam, with: own(seam.with) })),
      })),
    );
    if (scene.ground?.shadow.length) shadows.push(scene.ground.shadow);
    if (index === 0) shadow = scene.ground?.shadow ?? [];
  });
  return { parts, colours, shadow, shadows };
}

const all = <T>(colours: Record<string, string>, to: (colour: string) => T) =>
  Object.fromEntries(Object.entries(colours).map(([role, colour]) => [role, to(colour)]));

/** What to draw: the place, the people, or both. Apart, the people can move in front of the place. */
export type Picture = { style: Style; place: PlaceName; time: Time; people: Standing[]; layer: "place" | "people" | "both" };

/** People can move by themselves only in styles that leave the paper around them empty. */
export const canMove = (style: Style) => style === "storybook" || style === "comic" || style === "pixel";

const CELL = 7;

/** Where a standing person's face is in the open sky, and how much of the picture it fills. */
export function faceIn(age: Look["age"]) {
  const tall = { child: 1.18, teen: 1.52, adult: 1.68, elder: 1.58 }[age];
  const feet = H - 70;
  return { x: 0.5, y: (feet - (tall - 0.12) * (560 / HEIGHT)) / H, size: 170 / W };
}

/**
 * A drawing is kept finer than the box it is shown in, so it stays crisp on a 2x screen and while a
 * story page turns. The largest pictures stop short of 2x so one page never holds a huge bitmap.
 */
const detailFor = (width: number) => Math.min(2, Math.max(1.25, 1680 / width));

/**
 * Ink and scratchboard are texture first: their brushes already look soft, and drawing them at 2x
 * only makes a slow page slower. Storybook and comic, where clean edges are the point, take the
 * full detail.
 */
const detailOf = (style: Style, width: number) =>
  style === "pixel" ? 1 : style === "ink" ? Math.min(1.2, detailFor(width)) : style === "scratchboard" ? Math.min(1.25, detailFor(width)) : detailFor(width);

/* ---------- the paper, the light and the grain on top ---------- */

/** A tile of paper grain, made once. The same seed gives the same grain on every device. */
let grainTile: HTMLCanvasElement | OffscreenCanvas | null = null;
function paperGrain() {
  if (grainTile) return grainTile;
  const size = 144;
  const canvas = typeof OffscreenCanvas === "undefined" ? Object.assign(document.createElement("canvas"), { width: size, height: size }) : new OffscreenCanvas(size, size);
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) return canvas;
  const image = ctx.createImageData(size, size);
  const random = seeded("storybook paper grain");
  for (let pixel = 0; pixel < size * size; pixel++) {
    // Mid grey is neutral under `overlay`; the light and dark specks are the paper.
    const tone = 118 + random.whole(-46, 46);
    const at = pixel * 4;
    image.data[at] = tone;
    image.data[at + 1] = tone;
    image.data[at + 2] = tone;
    image.data[at + 3] = random.chance(0.72) ? 255 : 0;
  }
  ctx.putImageData(image, 0, 0);
  grainTile = canvas;
  return canvas;
}

const warmPaper = (ctx: CanvasRenderingContext2D, theme: Theme) => {
  // Both themes keep a light page: ink and coloured washes need it. The dark look only takes the glare off.
  const paper = ctx.createLinearGradient(0, 0, 0, H);
  paper.addColorStop(0, theme === "dark" ? "#f4ead8" : "#fdf9ef");
  paper.addColorStop(0.62, theme === "dark" ? "#eee2cd" : "#fbf6ea");
  paper.addColorStop(1, theme === "dark" ? "#e6d8bf" : "#f6eedc");
  ctx.fillStyle = paper;
  ctx.fillRect(-1, -1, W + 2, H + 2);
};

/** A soft shadow on the floor, made of a wide ambient pool and a closer one under the feet. */
function contactShadow(ctx: CanvasRenderingContext2D, points: P[], theme: Theme) {
  if (!points.length) return;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const rx = Math.max(36, (x1 - x0) / 2);
  const ry = Math.max(12, (y1 - y0) / 2);
  const ink = theme === "dark" ? "rgba(34,27,52," : "rgba(80,64,104,";
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, Math.max(0.16, ry / rx));
  const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  pool.addColorStop(0, `${ink}0.3)`);
  pool.addColorStop(0.52, `${ink}0.15)`);
  pool.addColorStop(1, `${ink}0)`);
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  // A second, tighter shadow where a body meets the floor.
  ctx.scale(1.9, 1);
  const contact = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * 0.48);
  contact.addColorStop(0, `${ink}0.34)`);
  contact.addColorStop(1, `${ink}0)`);
  ctx.fillStyle = contact;
  ctx.beginPath();
  ctx.arc(0, 0, rx * 0.48, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The last layer: a warm light from the upper left, a gentle vignette, and paper grain. */
function finishPaper(ctx: CanvasRenderingContext2D, theme: Theme) {
  ctx.save();
  const light = ctx.createLinearGradient(0, 0, W, H);
  light.addColorStop(0, theme === "dark" ? "rgba(255,238,206,0.1)" : "rgba(255,244,214,0.16)");
  light.addColorStop(0.55, "rgba(255,255,255,0)");
  light.addColorStop(1, theme === "dark" ? "rgba(62,50,78,0.1)" : "rgba(85,64,92,0.08)");
  ctx.globalCompositeOperation = "soft-light";
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, W, H);

  ctx.globalCompositeOperation = "source-over";
  const edge = ctx.createRadialGradient(W / 2, H * 0.44, W * 0.18, W / 2, H * 0.44, W * 0.74);
  edge.addColorStop(0, "rgba(0,0,0,0)");
  edge.addColorStop(1, theme === "dark" ? "rgba(38,30,50,0.18)" : "rgba(74,54,40,0.13)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, W, H);

  ctx.globalCompositeOperation = "overlay";
  ctx.globalAlpha = theme === "dark" ? 0.075 : 0.055;
  ctx.fillStyle = ctx.createPattern(paperGrain(), "repeat") ?? "transparent";
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/** Draws a picture. Only code, no service, and the same picture every time. */
export function draw(canvas: HTMLCanvasElement | OffscreenCanvas, picture: Picture, width = W, theme: Theme = "light") {
  const { style, time, layer } = picture;
  // Pixels are whole squares, so a small pixel picture is drawn at a size its squares fit.
  const detail = detailOf(style, width);
  const base = width / W;
  const scale = style === "pixel" ? Math.max(1, Math.round(base * CELL)) / CELL : base * detail;
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | null;
  if (!ctx) throw new Error("This canvas cannot be drawn on.");
  const where = place(picture.place, time, seeded(`place ${picture.place}`));
  const people = cast(picture.people, where.floor, style === "pixel");
  const withPlace = layer !== "people";
  const withPeople = layer !== "place";
  const scene: Scene = {
    parts: [...(withPlace ? where.parts : []), ...(withPeople ? people.parts : [])],
    light: [-0.62, -0.78],
    ground: layer !== "place" && people.shadow.length ? { y: 0, shadow: people.shadow } : null,
    px: 90,
    meta: {},
  };
  const colours = { ...where.colours, ...people.colours };
  const env: Env = { W, H, scale, cache: new Map(), canvas: surface };
  const g = new Gfx(ctx, env, 0, PENCIL);
  const clear = "rgba(0,0,0,0)";

  /** The parts one layer at a time, so a soft shadow can sit between the floor and the feet. */
  const storybook = (parts: Part[]) => renderStorybook(g, { ...scene, parts, ground: null }, all(colours, (base) => ({ base: lighter(base, 0.07), shade: shadeOf(base, 0.22) })), { weight: 1, paintAlpha: 0.98 });

  switch (style) {
    case "storybook": {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      if (withPlace) warmPaper(ctx, theme);
      if (withPlace) storybook(where.parts);
      if (withPeople) {
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        people.shadows.forEach((points) => contactShadow(ctx, points, theme));
        storybook(people.parts);
      }
      if (withPlace) {
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        finishPaper(ctx, theme);
      }
      return;
    }
    case "comic": {
      if (withPlace) {
        ctx.fillStyle = where.sky;
        ctx.fillRect(0, 0, W, H);
      }
      renderMarker(g, scene, all(colours, (base) => ({ base, shade: shadeOf(base, 0.3) })));
      return;
    }
    case "pixel": {
      renderPixel(
        g, env, scene,
        {
          bg: withPlace ? where.sky : clear, ground: withPlace ? where.ground : clear, groundShadow: withPlace ? shadeOf(where.ground) : "rgba(20,18,74,.35)", outline: "#2b1d2e",
          roles: all(colours, (base) => [base, shadeOf(base, 0.3)] as [string, string]),
        },
        { cell: CELL, horizon: where.floor },
      );
      return;
    }
    case "ink": {
      renderSumi(g, env, scene, all(colours, (base) => [mix(base, "#8a8f98", 0.25), 0.5] as [string, number]), { horizon: where.floor });
      // The ink has its own paper and seal. Only a little grain goes on top, so it belongs beside the storybook.
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.save();
      ctx.globalCompositeOperation = "overlay";
      ctx.globalAlpha = theme === "dark" ? 0.06 : 0.04;
      ctx.fillStyle = ctx.createPattern(paperGrain(), "repeat") ?? "transparent";
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      return;
    }
    case "scratchboard":
      renderScratch(g, env, scene, all(colours, (base) => lighter(base, 0.25)), { horizon: where.floor });
  }
}
