import type { Mark, P, Part } from "@/vendor/anidoodle/anidoodle.mjs";
import { lighter, mix, shadeOf } from "./colour";

/**
 * Rooms, streets and countryside made of the same parts as people, so any drawing style can draw
 * them and everything on a page matches. A place is 1200 by 900, with the floor starting at `floor`.
 */
export const W = 1200;
export const H = 900;
export const PLACES = [
  "kitchen", "bedroom", "living room", "classroom", "library", "shop", "hospital", "train", "castle", "cave", "ship", "spaceship",
  "street", "market", "garden", "park", "beach", "sea", "underwater", "forest", "mountains", "desert", "snow", "farm", "river", "sky", "space",
  "balcony", "terrace", "attic", "nursery", "workshop", "bus",
] as const;
export type PlaceName = (typeof PLACES)[number];
export const TIMES = ["morning", "day", "evening", "night"] as const;
export type Time = (typeof TIMES)[number];
export type Random = { between: (from: number, to: number) => number; whole: (from: number, to: number) => number; pick: <T>(list: readonly T[]) => T; chance: (share: number) => boolean };
export type Place = { parts: Part[]; colours: Record<string, string>; sky: string; floor: number; ground: string; indoors: boolean };

const SKY: Record<Time, string> = { morning: "#fbdcb8", day: "#bfe3f2", evening: "#f2b59a", night: "#2b3263" };

const box = (x: number, y: number, w: number, h: number): P[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const round = (x: number, y: number, rx: number, ry = rx, from = 0, to = Math.PI * 2): P[] =>
  Array.from({ length: 28 }, (_, step) => {
    const turn = from + ((to - from) * step) / 27;
    return [x + Math.cos(turn) * rx, y + Math.sin(turn) * ry];
  });
/** A line of hills, waves or ground, closed along the bottom of the picture. */
const ridge = (y: number, height: number, random: Random, bumps: number, sharp = false): P[] => {
  const phase = random.between(0, 6);
  const tops: P[] = [];
  const steps = sharp ? bumps * 2 : 40;
  for (let step = 0; step <= steps; step++) {
    const x = (step / steps) * (W + 80) - 40;
    const up = sharp ? (step % 2 ? random.between(0.55, 1) : random.between(0, 0.2)) : 0.5 + 0.35 * Math.sin(phase + (x / W) * bumps * 3) + 0.15 * Math.sin(phase * 2 + (x / W) * bumps * 7);
    tops.push([x, y - up * height]);
  }
  return [...tops, [W + 40, H + 20], [-40, H + 20]];
};

/** Collects parts from back to front, each with its own colour. */
function scenery() {
  const parts: Part[] = [];
  const colours: Record<string, string> = {};
  const add = (colour: string, polys: P[][], { marks = [], line = true }: { marks?: Mark[]; line?: boolean } = {}) => {
    const role = `c${colour.slice(1)}`;
    colours[role] = colour;
    parts.push({ id: `place${parts.length}`, role, depth: 1000 - parts.length, polys, size: 14, marks, outline: line });
  };
  const lines = (colour: string, all: P[][], w = 2.4): Mark[] => {
    const role = `c${colour.slice(1)}`;
    colours[role] = colour;
    return all.map((pts) => ({ kind: "line", pts, role, w, alpha: 0.7 }));
  };
  return { parts, colours, add, lines };
}
type Maker = ReturnType<typeof scenery>;

/* ---------- things found in places ---------- */
const window = ({ add, lines }: Maker, x: number, y: number, w: number, h: number, sky: string) => {
  add("#f3ead9", [box(x - 14, y - 14, w + 28, h + 28)]);
  add(sky, [box(x, y, w, h)], { marks: lines("#f3ead9", [[[x + w / 2, y], [x + w / 2, y + h]], [[x, y + h / 2], [x + w, y + h / 2]]], 8) });
};
const door = ({ add }: Maker, x: number, floor: number, colour: string) => {
  add(colour, [box(x, floor - 400, 170, 400)]);
  add(shadeOf(colour, 0.16), [box(x + 24, floor - 370, 122, 140), box(x + 24, floor - 200, 122, 160)]);
  add("#e0b955", [round(x + 148, floor - 190, 9)]);
};
const table = ({ add }: Maker, x: number, y: number, w: number, colour: string) => {
  add(shadeOf(colour, 0.2), [box(x + 24, y, 22, 130), box(x + w - 46, y, 22, 130)]);
  add(colour, [box(x, y - 22, w, 26)]);
};
const shelf = ({ add }: Maker, x: number, y: number, w: number, random: Random, of: "books" | "jars") => {
  add("#a9774a", [box(x, y, w, 16)]);
  for (let at = x + 10; at < x + w - 34; ) {
    const wide = of === "books" ? random.between(16, 30) : 34;
    const tall = of === "books" ? random.between(60, 96) : random.between(44, 60);
    add(random.pick(["#d9604c", "#e9b44c", "#4f8fb8", "#6d9c5c", "#8c6bb1", "#e8dcc4"]), [box(at, y - tall, wide, tall)]);
    at += wide + (of === "books" ? 2 : 14);
  }
};
const lamp = ({ add }: Maker, x: number, top: number, colour: string) => {
  add("#6d5a4a", [box(x - 3, 0, 6, top)]);
  add(colour, [[[x - 34, top], [x + 34, top], [x + 62, top + 56], [x - 62, top + 56]]]);
};
const picture = ({ add }: Maker, x: number, y: number, random: Random) => {
  add("#b98952", [box(x, y, 130, 100)]);
  add(random.pick(["#cfe6ee", "#f7dfb5", "#e8d3e6"]), [box(x + 12, y + 12, 106, 76)]);
  add(random.pick(["#7ba86a", "#5f8fb4", "#d98a5f"]), [[[x + 12, y + 88], [x + 44, y + 50], [x + 70, y + 74], [x + 96, y + 40], [x + 118, y + 88]]]);
};
const plant = ({ add }: Maker, x: number, y: number, size: number) => {
  add("#5f9a5a", [-0.9, -0.45, 0, 0.45, 0.9].map((lean) => [[x - 7, y], [x + lean * size * 0.7, y - size * (1.15 - Math.abs(lean) * 0.35)], [x + 7, y]] as P[]));
  add("#c8704a", [[[x - size * 0.28, y - 6], [x + size * 0.28, y - 6], [x + size * 0.2, y + size * 0.42], [x - size * 0.2, y + size * 0.42]]]);
};
const tree = ({ add }: Maker, x: number, y: number, size: number, random: Random, colour: string) => {
  add("#8a6246", [[[x - size * 0.07, y], [x - size * 0.04, y - size * 0.55], [x + size * 0.04, y - size * 0.55], [x + size * 0.07, y]]]);
  add(colour, [
    round(x, y - size * 0.86, size * 0.34, size * 0.3),
    round(x - size * 0.24, y - size * 0.66, size * random.between(0.22, 0.28)),
    round(x + size * 0.24, y - size * 0.68, size * random.between(0.22, 0.28)),
  ]);
};
const pine = ({ add }: Maker, x: number, y: number, size: number, colour: string) => {
  add("#7b5740", [box(x - size * 0.04, y - size * 0.16, size * 0.08, size * 0.16)]);
  add(colour, [0, 1, 2].map((tier) => [[x - size * (0.3 - tier * 0.06), y - size * (0.12 + tier * 0.24)], [x, y - size * (0.52 + tier * 0.24)], [x + size * (0.3 - tier * 0.06), y - size * (0.12 + tier * 0.24)]] as P[]));
};
const cloud = ({ add }: Maker, x: number, y: number, size: number, colour: string) =>
  add(colour, [round(x, y, size * 0.5, size * 0.26), round(x - size * 0.34, y + size * 0.08, size * 0.3, size * 0.18), round(x + size * 0.36, y + size * 0.07, size * 0.34, size * 0.19)], { line: false });
const house = ({ add }: Maker, x: number, y: number, w: number, h: number, random: Random, lit: boolean) => {
  const wall = random.pick(["#f0d9b5", "#e9b9a0", "#cfdbe0", "#f2e6c9", "#d8c3dd", "#c9d9b8"]);
  add(wall, [box(x, y - h, w, h)]);
  add(random.pick(["#b5563f", "#7d5a6b", "#5f7a8c"]), [[[x - 14, y - h], [x + w / 2, y - h - w * 0.42], [x + w + 14, y - h]]]);
  add(lit ? "#ffd97a" : "#8fb3c4", [box(x + w * 0.16, y - h * 0.78, w * 0.24, h * 0.22), box(x + w * 0.6, y - h * 0.78, w * 0.24, h * 0.22)]);
  add(random.pick(["#7a4a38", "#3f6b63", "#8a3f4a"]), [box(x + w * 0.38, y - h * 0.42, w * 0.24, h * 0.42)]);
};
const sunOrMoon = (make: Maker, time: Time, random: Random, horizon: number) => {
  const x = random.between(760, 1060);
  if (time === "night") {
    make.add("#fff6d8", Array.from({ length: 26 }, () => round(random.between(0, W), random.between(10, horizon - 60), random.between(1.5, 4))), { line: false });
    make.add("#fdf2c8", [round(x, 130, 48)], { line: false });
  } else make.add(time === "day" ? "#ffdf7a" : "#ffb85c", [round(x, time === "day" ? 120 : horizon - 60, 52)], { line: false });
};

/** Draws one place. The same place, time and seed always look the same. */
export function place(name: PlaceName, time: Time, random: Random): Place {
  const make = scenery();
  const { add, lines, parts, colours } = make;
  const sky = SKY[time];
  const dark = time === "night" ? 0.42 : time === "evening" ? 0.1 : 0;
  const at = (colour: string) => (dark ? mix(colour, "#252a55", dark) : colour);
  const done = (floor: number, back: string, ground: string, indoors: boolean): Place => ({ parts, colours, sky: back, floor, ground, indoors });

  /** Four walls and a floor, with boards running away from us. */
  const room = (wall: string, ground: string, floor = 620) => {
    add(wall, [box(-20, -20, W + 40, floor + 20)], { line: false });
    add(ground, [box(-20, floor, W + 40, H - floor + 20)], {
      marks: lines(shadeOf(ground, 0.2), Array.from({ length: 9 }, (_, step) => [[(step / 8) * W, floor], [(step / 8) * W * 1.7 - W * 0.35, H]] as P[]), 1.6),
    });
    add(lighter(wall, 0.35), [box(-20, floor - 20, W + 40, 22)]);
    return floor;
  };
  const outside = (horizon: number) => {
    add(sky, [box(-20, -20, W + 40, H + 40)], { line: false });
    sunOrMoon(make, time, random, horizon);
    if (time !== "night") for (let count = random.whole(1, 3); count > 0; count--) cloud(make, random.between(80, 1100), random.between(70, 210), random.between(110, 190), lighter(sky, 0.6));
  };

  switch (name) {
    case "kitchen": {
      const floor = room("#f7e7c8", "#d9a877");
      window(make, 460, 130, 250, 200, sky);
      shelf(make, 820, 250, 280, random, "jars");
      add("#e8efe9", [box(40, 190, 190, 430)], { marks: lines("#9fb0ac", [[[40, 340], [230, 340]], [[210, 240], [210, 310]], [[210, 370], [210, 480]]], 3) });
      add("#6f9f97", [box(270, 440, 830, 180)], { marks: lines("#4f7a73", [[[470, 440], [470, 620]], [[680, 440], [680, 620]], [[890, 440], [890, 620]]], 2.6) });
      add("#f3ead9", [box(256, 418, 860, 26)]);
      add("#5c6470", [box(700, 396, 170, 22)]);
      add("#d9604c", [box(742, 346, 84, 50)]);
      plant(make, 350, 392, 74);
      return done(floor, "#f7e7c8", "#d9a877", true);
    }
    case "bedroom": {
      const floor = room(time === "night" ? "#8f92c4" : "#dfe3f5", "#c49a75");
      window(make, 120, 120, 230, 230, sky);
      picture(make, 470, 150, random);
      add("#9a6a48", [box(640, 330, 26, 330), box(1130, 400, 26, 260)]);
      add("#fff7ea", [box(660, 470, 480, 130)]);
      add(random.pick(["#7aa5d8", "#e08a7a", "#8fb87a", "#b795d6"]), [box(800, 460, 344, 160)]);
      add("#ffffff", [round(728, 462, 66, 34)]);
      add("#a9774a", [box(520, 520, 90, 120)]);
      add("#ffe08a", [[[538, 470], [592, 470], [610, 520], [520, 520]]]);
      return done(floor, "#dfe3f5", "#c49a75", true);
    }
    case "living room": {
      const floor = room("#f2d9c4", "#b98a64");
      window(make, 90, 110, 260, 230, sky);
      picture(make, 560, 130, random);
      picture(make, 730, 160, random);
      shelf(make, 930, 230, 230, random, "books");
      shelf(make, 930, 370, 230, random, "books");
      add("#b5563f", [round(600, 800, 380, 62)]);
      const sofa = random.pick(["#4f7f8f", "#8a6fb0", "#6d9063"]);
      add(sofa, [box(430, 400, 460, 130), box(400, 450, 60, 170), box(860, 450, 60, 170)]);
      add(lighter(sofa, 0.16), [box(460, 510, 400, 90)]);
      plant(make, 340, 580, 120);
      lamp(make, 240, 0, "#f2b84b");
      return done(floor, "#f2d9c4", "#b98a64", true);
    }
    case "classroom": {
      const floor = room("#e6efd8", "#d4ae80");
      add("#8a6246", [box(300, 90, 620, 290)]);
      add("#3f6256", [box(318, 108, 584, 254)], { marks: lines("#e8f0e8", [[[360, 180], [560, 176]], [[360, 230], [640, 226]], [[360, 280], [500, 278]], [[720, 170], [800, 300], [640, 300], [720, 170]]], 4) });
      window(make, 60, 130, 170, 210, sky);
      table(make, 120, 600, 240, "#c98f5a");
      table(make, 840, 600, 240, "#c98f5a");
      return done(floor, "#e6efd8", "#d4ae80", true);
    }
    case "library": {
      const floor = room("#e3cfae", "#9c6f4e");
      for (const y of [170, 300, 430, 560]) {
        shelf(make, 40, y, 420, random, "books");
        shelf(make, 740, y, 420, random, "books");
      }
      window(make, 500, 120, 200, 280, sky);
      lamp(make, 600, 20, "#4f8f7a");
      return done(floor, "#e3cfae", "#9c6f4e", true);
    }
    case "shop":
    case "market": {
      const inside = name === "shop";
      const floor = inside ? room("#f4e3c3", "#c9a27a") : (outside(420), 600);
      if (!inside) {
        for (let x = -30; x < W; x += 230) house(make, x, 610, 200, random.between(220, 320), random, time === "night");
        add(at("#d9c4a0"), [box(-20, 600, W + 40, 320)], { line: false });
      }
      for (const [x, colour] of [[90, "#d9604c"], [480, "#3f8f86"], [870, "#e0a03c"]] as const) {
        add("#8a6246", [box(x, 330, 14, 320), box(x + 246, 330, 14, 320)]);
        add(colour, [[[x - 20, 400], [x + 20, 310], [x + 240, 310], [x + 280, 400]]], { marks: lines("#fff6e4", [0.25, 0.5, 0.75].map((part) => [[x - 20 + 300 * part, 400], [x + 20 + 220 * part, 310]] as P[]), 9) });
        add("#b98655", [box(x - 6, 560, 272, 90)]);
        add(random.pick(["#e8604c", "#f2a33c", "#7fb04f"]), Array.from({ length: 8 }, (_, count) => round(x + 22 + count * 32, 552, 18)));
      }
      return done(floor, inside ? "#f4e3c3" : sky, "#d9c4a0", inside);
    }
    case "hospital": {
      const floor = room("#e2f0ee", "#c8d6d4");
      window(make, 120, 130, 240, 210, sky);
      door(make, 380, 620, "#8fb3b0");
      add("#ffffff", [box(920, 130, 120, 120)]);
      add("#d9534f", [box(966, 150, 28, 80), box(940, 176, 80, 28)]);
      add("#9fb3b8", [box(520, 380, 16, 260), box(1080, 440, 16, 200)]);
      add("#ffffff", [box(530, 490, 560, 80)]);
      add("#8fc1c9", [box(700, 480, 394, 100)]);
      add("#fdfdfd", [round(606, 486, 70, 30)]);
      return done(floor, "#e2f0ee", "#c8d6d4", true);
    }
    case "train": {
      const floor = room("#d8c5a3", "#8f6a52", 660);
      for (const x of [60, 450, 840]) window(make, x, 150, 300, 220, sky);
      for (const x of [40, 620]) {
        add("#a8483f", [box(x, 420, 520, 120)]);
        add("#c25d4f", [box(x, 530, 520, 90)]);
      }
      add("#b98952", [box(-20, 90, W + 40, 18)]);
      add("#6f8aa0", [box(180, 46, 120, 44)]);
      add("#b5713f", [box(760, 36, 150, 54)]);
      return done(floor, "#d8c5a3", "#8f6a52", true);
    }
    case "castle": {
      const floor = room("#b9b3ad", "#8d8580");
      for (let y = 60; y < 600; y += 76) for (let x = (y / 76) % 2 ? 0 : -60; x < W; x += 170) if (random.chance(0.28)) add(shadeOf("#b9b3ad", 0.1), [box(x + 10, y, 130, 56)], { line: false });
      for (const x of [170, 930]) {
        add(sky, [[...round(x + 50, 230, 50, 70, Math.PI, Math.PI * 2), [x + 100, 370], [x, 370]]]);
        add("#b03a48", [[[x + 170, 120], [x + 270, 120], [x + 270, 360], [x + 220, 320], [x + 170, 360]]]);
      }
      add("#8c2f3c", [[[500, floor], [700, floor], [820, H + 10], [380, H + 10]]]);
      add("#d9a440", [box(520, 330, 160, 290)]);
      add("#8c2f3c", [box(540, 370, 120, 170)]);
      return done(floor, "#b9b3ad", "#8d8580", true);
    }
    case "cave": {
      add("#4a4458", [box(-20, -20, W + 40, H + 40)], { line: false });
      add("#8f86a8", [[...round(620, 430, 330, 270, Math.PI, Math.PI * 2), [980, 660], [250, 660]]], { line: false });
      add(sky, [[...round(640, 440, 190, 170, Math.PI, Math.PI * 2), [836, 640], [440, 640]]]);
      add("#3b3648", [90, 260, 430, 820, 1010, 1130].map((x) => [[x - 40, -10], [x + random.between(-10, 10), random.between(120, 250)], [x + 40, -10]] as P[]));
      add("#6b6480", [ridge(680, 40, random, 2)]);
      add("#7fd6d0", [180, 320, 1000].map((x) => [[x, 700], [x + 16, 640], [x + 36, 700]] as P[]));
      return done(650, "#4a4458", "#6b6480", true);
    }
    case "ship": {
      outside(430);
      add(at("#3f86a8"), [ridge(430, 26, random, 5)]);
      add("#8a5f40", [box(590, 0, 26, 620)]);
      add("#fbf1dc", [[[640, 40], [1010, 120], [980, 380], [640, 430]]]);
      add("#c79a6a", [box(-20, 610, W + 40, 310)], { marks: lines("#9a7048", [690, 770, 850].map((y) => [[0, y], [W, y]] as P[]), 2) });
      add("#8a5f40", [box(-20, 520, W + 40, 18), ...[40, 200, 360, 840, 1000, 1150].map((x) => box(x, 530, 18, 90))]);
      return done(630, sky, "#c79a6a", false);
    }
    case "spaceship": {
      const floor = room("#39406e", "#5a6396");
      add("#141a3f", [round(600, 260, 380, 190)], { marks: lines("#8c95c9", [round(600, 260, 396, 206)], 10) });
      add("#fff6d8", Array.from({ length: 22 }, () => round(random.between(300, 900), random.between(120, 400), random.between(1.5, 4))), { line: false });
      add(random.pick(["#e08a4a", "#7ac1b8", "#c98fd0"]), [round(random.between(440, 760), 280, 78)]);
      add("#7a84bd", [[[120, 620], [1080, 620], [980, 500], [220, 500]]]);
      add("#ff9f5c", [260, 340, 420, 780, 860, 940].map((x) => round(x, 560, 15)));
      add("#7fe0c8", [box(520, 530, 160, 56)]);
      return done(floor, "#39406e", "#5a6396", true);
    }
    case "street": {
      outside(470);
      for (let x = -40; x < W; ) {
        const wide = random.between(180, 260);
        house(make, x, 610, wide, random.between(240, 380), random, time === "night");
        x += wide + 6;
      }
      add(at("#b8b2ae"), [box(-20, 600, W + 40, 80)]);
      add(at("#7d7b86"), [box(-20, 676, W + 40, 260)], { marks: lines("#f3ead9", [0, 1, 2, 3, 4].map((count) => [[60 + count * 250, 790], [180 + count * 250, 790]] as P[]), 9) });
      tree(make, 1060, 640, 260, random, at("#6fa05a"));
      return done(650, sky, "#b8b2ae", false);
    }
    case "garden":
    case "park":
    case "farm": {
      outside(460);
      add(at("#a9cf95"), [ridge(500, 90, random, 2)]);
      if (name === "farm") {
        add(at("#b5453c"), [box(760, 320, 260, 230)]);
        add(at("#7d3a38"), [[[740, 320], [800, 230], [980, 230], [1040, 320]]]);
        add("#f3ead9", [box(850, 430, 80, 120)], { marks: lines("#b5453c", [[[850, 430], [930, 550]], [[930, 430], [850, 550]]], 5) });
        add(at("#e6c15c"), [ridge(590, 40, random, 3)]);
      }
      if (name === "garden") house(make, 720, 580, 340, 260, random, time === "night");
      tree(make, 190, 620, 420, random, at("#6fa55c"));
      if (name === "park") tree(make, 980, 600, 340, random, at("#83b365"));
      add(at("#8cc07a"), [ridge(640, 30, random, 2)]);
      if (name !== "farm") add("#f3ead9", Array.from({ length: 13 }, (_, count) => [[count * 98 - 20, 650], [count * 98 + 10, 566], [count * 98 + 40, 650]] as P[]).slice(0, name === "garden" ? 13 : 0));
      for (let count = 0; count < 16; count++) {
        const [x, y] = [random.between(20, W - 20), random.between(700, 880)];
        add(random.pick(["#f2889b", "#ffd45c", "#ffffff", "#a98be0"]), [round(x, y, random.between(6, 11))], { line: false });
      }
      return done(690, sky, "#8cc07a", false);
    }
    case "beach":
    case "sea": {
      outside(440);
      add(at("#4f9fc4"), [ridge(440, 10, random, 4)]);
      add(at("#6fb8d4"), [ridge(540, 22, random, 5)], { marks: lines("#f2fbff", [0, 1, 2].map((count) => [[120 + count * 360, 500 + count * 8], [200 + count * 360, 492 + count * 8], [290 + count * 360, 502 + count * 8]] as P[]), 4) });
      if (name === "sea") {
        add(at("#3d86ae"), [ridge(680, 30, random, 5)]);
        return done(720, sky, "#3d86ae", false);
      }
      add("#f7f2e2", [ridge(634, 18, random, 3)], { line: false });
      add(at("#f0d6a0"), [ridge(656, 20, random, 2)]);
      add("#8a6246", [[[60, 720], [110, 380], [140, 384], [104, 720]]]);
      add(at("#5f9f58"), [-1.4, -0.7, 0, 0.7, 1.5].map((lean) => [[124, 384], [124 + lean * 130, 330 - Math.abs(1 - Math.abs(lean)) * 50], [124 + lean * 170, 420]] as P[]));
      add("#e8604c", [round(820, 796, 26, 14)]);
      return done(700, sky, "#f0d6a0", false);
    }
    case "underwater": {
      add("#2f7fa6", [box(-20, -20, W + 40, H + 40)], { line: false });
      add("#4b9cc0", [[[180, -20], [360, -20], [620, H], [260, H]], [[700, -20], [820, -20], [1080, H], [820, H]]], { line: false });
      add("#1f6688", [ridge(690, 130, random, 2)]);
      for (let count = 0; count < 7; count++) {
        const x = random.between(30, W - 30);
        add(random.pick(["#3f9a72", "#e0705c", "#d99be0", "#f2b34c"]), [0, 1, 2].map((blade) => [[x + blade * 26, 800], [x + blade * 26 + random.between(-34, 34), 800 - random.between(110, 260)], [x + blade * 26 + 24, 800]] as P[]));
      }
      add("#e6cf98", [ridge(806, 34, random, 2)]);
      add("#d8f1fa", Array.from({ length: 16 }, () => round(random.between(0, W), random.between(60, 640), random.between(4, 12))), { line: false });
      return done(800, "#2f7fa6", "#e6cf98", false);
    }
    case "forest": {
      outside(420);
      add(at("#8db389"), [ridge(520, 120, random, 3)], { line: false });
      for (let x = 40; x < W; x += random.between(110, 170)) pine(make, x, 600, random.between(300, 420), at(random.pick(["#4f8a63", "#3f7a5c", "#5d9668"])));
      add(at("#7fa868"), [ridge(650, 34, random, 2)]);
      tree(make, 70, 780, 560, random, at("#5a9355"));
      tree(make, 1130, 780, 600, random, at("#659a58"));
      add("#d9574c", [[...round(880, 800, 26, 20, Math.PI, Math.PI * 2)]]);
      add("#f7efe0", [box(872, 800, 16, 24)]);
      return done(700, sky, "#7fa868", false);
    }
    case "mountains": {
      outside(380);
      add(at("#9fb2c9"), [ridge(520, 300, random, 4, true)]);
      add(at("#7b90ad"), [ridge(610, 270, random, 5, true)]);
      for (let x = 60; x < W; x += random.between(170, 260)) pine(make, x, 690, random.between(150, 230), at("#4f8063"));
      add(at("#93b97d"), [ridge(690, 36, random, 2)]);
      return done(720, sky, "#93b97d", false);
    }
    case "desert": {
      outside(430);
      add(at("#e6b980"), [ridge(560, 130, random, 2)]);
      add(at("#f0cd94"), [ridge(680, 80, random, 2)]);
      for (const x of [170, 980]) add("#5f9a6b", [round(x, 620, 26, 100), [...round(x + 52, 590, 15, 46)], [...round(x - 48, 610, 15, 40)], box(x - 48, 630, 96, 22)]);
      return done(720, sky, "#f0cd94", false);
    }
    case "snow": {
      outside(430);
      add(at("#c7d6e8"), [ridge(540, 190, random, 4, true)]);
      for (let x = 70; x < W; x += random.between(190, 280)) pine(make, x, 650, random.between(200, 300), at("#6f9a8c"));
      add(at("#f5f9ff"), [ridge(670, 44, random, 2)]);
      add("#ffffff", Array.from({ length: 34 }, () => round(random.between(0, W), random.between(0, H), random.between(3, 7))), { line: false });
      return done(710, sky, "#f5f9ff", false);
    }
    case "river": {
      outside(430);
      add(at("#9cc48a"), [ridge(520, 100, random, 3)]);
      add(at("#86b674"), [ridge(600, 30, random, 2)]);
      add(at("#5fa9cc"), [[[520, 590], [640, 590], [760, 700], [1120, H + 10], [160, H + 10], [420, 700]]], { marks: lines("#e6f6fc", [[[480, 720], [560, 712]], [[640, 790], [760, 780]], [[420, 850], [540, 842]]], 4) });
      tree(make, 150, 660, 360, random, at("#6ca05a"));
      tree(make, 1060, 650, 320, random, at("#7cad62"));
      return done(700, sky, "#86b674", false);
    }
    case "sky": {
      outside(700);
      for (let count = 0; count < 6; count++) cloud(make, random.between(60, W - 60), random.between(260, 820), random.between(220, 420), lighter(sky, 0.7));
      return done(760, sky, lighter(sky, 0.5), false);
    }
    case "space": {
      add("#1b1f4b", [box(-20, -20, W + 40, H + 40)], { line: false });
      add("#fff6d8", Array.from({ length: 70 }, () => round(random.between(0, W), random.between(0, H), random.between(1, 4))), { line: false });
      const planet = random.pick(["#e08a4a", "#7ac1b8", "#c98fd0", "#e6c45c"]);
      add(planet, [round(930, 240, 130)], { marks: lines(lighter(planet, 0.4), [round(930, 240, 210, 40)], 9) });
      add("#b9bfd9", [round(220, 170, 52)]);
      add("#8f96c4", [[...round(600, 1180, 1000, 480, Math.PI, Math.PI * 2)]], { marks: lines("#6f77ab", [round(300, 800, 60, 16), round(820, 770, 80, 18), round(560, 850, 46, 12)], 4) });
      return done(740, "#1b1f4b", "#8f96c4", false);
    }
    case "balcony": {
      outside(430);
      // The house behind, with one window looking the same way we are.
      add(at("#e8dcc4"), [box(-20, 140, 360, 480)]);
      window(make, 50, 250, 210, 180, sky);
      add(at("#d6c3a4"), [box(-20, 600, 360, 60)]);
      // A low wall, and the railing above it.
      add(at("#d8c7ae"), [box(300, 560, W - 280, 90)]);
      add("#6f7a83", [box(290, 446, W - 270, 16), box(290, 446, 14, 130), box(W - 34, 446, 14, 130)]);
      for (let x = 324; x < W - 50; x += 52) add("#7d8790", [box(x, 462, 7, 100)]);
      add(at("#c9b28e"), [box(-20, 650, W + 40, 270)], { marks: lines(shadeOf("#c9b28e", 0.2), [[[-20, 740], [W + 20, 700]], [[-20, 830], [W + 20, 790]]], 1.4) });
      table(make, 690, 560, 250, "#a9775a");
      add("#a9775a", [box(700, 590, 34, 60), box(900, 590, 34, 60)]);
      plant(make, 500, 660, 94);
      plant(make, 1090, 660, 116);
      return done(650, sky, "#c9b28e", false);
    }
    case "terrace": {
      outside(440);
      // A low garden wall, then warm paving.
      add(at("#b7ac9a"), [box(-20, 560, W + 40, 92)]);
      for (let x = 0; x < W; x += 74) add("#a89d8b", [box(x + 8, 548, 52, 16)]);
      add(at("#cdbda3"), [box(-20, 650, W + 40, 270)], { marks: lines(shadeOf("#cdbda3", 0.18), [[[60, 740], [W, 700]], [[-20, 820], [W + 20, 780]]], 1.4) });
      // One parasol over a long table.
      add("#8a6246", [box(636, 250, 12, 400)]);
      add(random.pick(["#e8604c", "#3f8f86", "#e0a03c"]), [[[370, 300], [900, 300], [980, 170], [310, 170]]], { marks: lines("#fff6e4", [[[636, 170], [636, 300]], [[450, 180], [636, 292]], [[820, 180], [636, 292]]], 5) });
      table(make, 500, 620, 270, "#9a6b4a");
      plant(make, 190, 660, 100);
      plant(make, 1090, 660, 118);
      // Warm bulbs strung along the wall.
      add("#ffe08a", [140, 340, 540, 740, 940].map((x) => round(x, 470 - Math.abs(600 - x) * 0.05, 9)), { line: false });
      return done(650, sky, "#cdbda3", false);
    }
    case "attic": {
      const floor = room("#d8c7ae", "#9a7a5c", 650);
      // Sloping rafters under the roof, and a round window in the gable.
      add("#6d5848", [[[-20, 340], [560, 10], [588, 10], [-20, 380]]]);
      add("#6d5848", [[[W + 20, 360], [650, 10], [622, 10], [W + 20, 400]]]);
      add("#7a624e", [box(-20, 40, W + 40, 26)]);
      add("#f3ead9", [round(600, 168, 96)]);
      add(sky, [round(600, 168, 76)]);
      add("#f3ead9", [box(593, 66, 14, 204), box(508, 161, 198, 14)]);
      // Boxes and a trunk, stacked the way an attic keeps things.
      add(random.pick(["#c98a5a", "#b5724a"]), [box(56, 470, 230, 180)]);
      add("#e0c39a", [box(84, 500, 174, 34)]);
      add(random.pick(["#8f9a7a", "#a98b6a"]), [box(300, 520, 180, 130)]);
      add("#6f5a48", [box(760, 470, 300, 180)]);
      add("#8a6f56", [box(780, 494, 260, 18), box(890, 470, 20, 180)]);
      add("#e0b955", [round(880, 528, 16)]);
      lamp(make, 430, 120, "#f2b84b");
      // Dust in the one beam of light.
      add("#fff2c8", Array.from({ length: 24 }, () => round(random.between(520, 900), random.between(180, 560), random.between(1.5, 4))), { line: false });
      return done(floor, "#d8c7ae", "#9a7a5c", true);
    }
    case "nursery": {
      const floor = room("#f7e6ee", "#d8b49a");
      window(make, 780, 130, 230, 190, sky);
      // Stars on the wall.
      add("#f0c75e", [180, 250, 330, 720, 980].map((x) => round(x, random.between(170, 280), random.between(6, 10))), { line: false });
      // A cot with a soft blanket, and a mobile above it.
      add("#c98a6a", [box(100, 430, 430, 26), box(100, 470, 430, 200)]);
      add("#f7f0e6", [box(128, 482, 374, 160)]);
      for (let x = 140; x < 500; x += 54) add("#c98a6a", [box(x, 470, 8, 160)]);
      add("#e88f9f", [round(310, 500, 68, 26)]);
      add("#fff7ea", [round(222, 486, 52, 28)]);
      add("#8a6246", [box(820, 0, 6, 250)]);
      add("#8a6246", [box(724, 246, 192, 8)]);
      for (const x of [742, 820, 898]) {
        add("#8a6246", [box(x - 1, 254, 2, 32)]);
        add(random.pick(["#f0c75e", "#e88f9f", "#7ac1b8"]), [round(x, 296, 13)], { line: false });
      }
      // A rug and two blocks left out.
      add("#cfe0c0", [round(700, 830, 300, 54)], { line: false });
      add("#e88f9f", [box(560, 760, 64, 64)]);
      add("#7ac1b8", [box(640, 720, 56, 56)]);
      return done(floor, "#f7e6ee", "#d8b49a", true);
    }
    case "workshop": {
      const floor = room("#cdbfa8", "#8f6d4e");
      // A pegboard with the tools that are not being used.
      add("#b9a282", [box(40, 120, 440, 300)], { marks: lines("#8f7a5c", [[[40, 220], [480, 220]], [[40, 320], [480, 320]]], 1.6) });
      add("#5c6470", [box(120, 158, 18, 130), box(96, 140, 66, 24)]);
      add("#8a6246", [box(260, 160, 18, 120)]);
      add("#9aa2a8", [[[240, 282], [300, 282], [320, 300], [292, 320], [246, 318], [236, 302]]]);
      add("#c98f5a", [[[382, 168], [430, 168], [452, 280], [408, 280]]]);
      // A heavy bench, with a vice at one end.
      add("#6e4c33", [box(520, 600, 22, 160), box(1080, 600, 22, 160)]);
      add("#8a6246", [box(500, 558, 620, 44)]);
      add("#b98a64", [box(520, 520, 580, 40)]);
      add("#5c6470", [box(1010, 470, 80, 54)], { marks: lines("#3f474c", [[[1010, 494], [1090, 494]]], 6) });
      // Planks leaning on the wall, and sawdust on the floor.
      add("#c98f5a", [[[120, 650], [156, 390], [200, 390], [168, 650]]]);
      add("#b58252", [[[212, 650], [252, 420], [292, 420], [256, 650]]]);
      add("#d9c4a0", Array.from({ length: 26 }, () => round(random.between(480, 1120), random.between(670, 860), random.between(2, 5))), { line: false });
      return done(floor, "#cdbfa8", "#8f6d4e", true);
    }
    case "bus": {
      const floor = room("#dfd1b5", "#8e7a63", 660);
      for (const x of [40, 430, 820]) window(make, x, 140, 300, 190, sky);
      // Two long benches with a narrow aisle between them.
      for (const x of [24, 618]) {
        add("#a8483f", [box(x, 402, 476, 116)]);
        add("#c25d4f", [box(x + 18, 518, 438, 70)]);
        add("#8f3c36", [box(x + 18, 588, 438, 22)]);
        add("#8f3c36", [box(x + 44, 588, 18, 72), box(x + 414, 588, 18, 72)]);
      }
      // The rail along the ceiling, its hanging straps, and the stop button.
      add("#8f979c", [box(-20, 82, W + 40, 12), box(130, 82, 10, 110), box(1080, 82, 10, 110)]);
      for (const x of [220, 460, 700, 940]) add("#5c6470", [[[x - 10, 94], [x + 10, 94], [x + 10, 150], [x, 172], [x - 10, 150]]]);
      add("#e6b44c", [round(1080, 430, 24)]);
      add("#d9534f", [round(1090, 452, 8)], { line: false });
      add("#a89d8b", [box(-20, 660, W + 40, 16)]);
      return done(floor, "#dfd1b5", "#8e7a63", true);
    }
  }
}
