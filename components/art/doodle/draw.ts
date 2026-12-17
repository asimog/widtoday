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
    if (index === 0) shadow = scene.ground?.shadow ?? [];
  });
  return { parts, colours, shadow };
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

/** Draws a picture. Only code, no service, and the same picture every time. */
export function draw(canvas: HTMLCanvasElement | OffscreenCanvas, picture: Picture, width = W) {
  const { style, time, layer } = picture;
  // Pixels are whole squares, so a small pixel picture is drawn at a size its squares fit.
  const scale = style === "pixel" ? Math.max(1, Math.round((width / W) * CELL)) / CELL : width / W;
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  const where = place(picture.place, time, seeded(`place ${picture.place}`));
  const people = cast(picture.people, where.floor, style === "pixel");
  const withPlace = layer !== "people";
  const scene: Scene = {
    parts: [...(withPlace ? where.parts : []), ...(layer === "place" ? [] : people.parts)],
    light: [-0.62, -0.78],
    ground: layer !== "place" && people.shadow.length ? { y: 0, shadow: people.shadow } : null,
    px: 90,
    meta: {},
  };
  const colours = { ...where.colours, ...people.colours };
  const env: Env = { W, H, scale, cache: new Map(), canvas: surface };
  const g = new Gfx(ctx, env, 0, PENCIL);
  const clear = "rgba(0,0,0,0)";
  switch (style) {
    case "storybook": {
      if (withPlace) {
        ctx.fillStyle = "#fbf6ea";
        ctx.fillRect(0, 0, W, H);
      }
      renderStorybook(g, scene, all(colours, (base) => ({ base: withPlace ? lighter(base, 0.06) : base, shade: shadeOf(base, 0.2) })), { weight: 0.95 });
      if (withPlace) g.paper("paper", 0.12);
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
    case "ink":
      renderSumi(g, env, scene, all(colours, (base) => [mix(base, "#8a8f98", 0.25), 0.5] as [string, number]), { horizon: where.floor });
      return;
    case "scratchboard":
      renderScratch(g, env, scene, all(colours, (base) => lighter(base, 0.25)), { horizon: where.floor });
  }
}
