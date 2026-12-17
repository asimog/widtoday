import { number, ofKind, point, shapeOf, within, word, type Item, type Panel, type Shape, type Solver, type Vec } from "./types";

/** How much each slows light. Blue is slowed a little more than red, which is what makes a rainbow. */
export const CLEAR = { glass: 1.52, water: 1.33, diamond: 2.42, ice: 1.31 } as const;
export const CLEARS = Object.keys(CLEAR) as [keyof typeof CLEAR, ...(keyof typeof CLEAR)[]];
const RAINBOW: [string, number][] = [["#ff3b30", -0.012], ["#ff9500", -0.007], ["#ffe14d", -0.002], ["#34c759", 0.004], ["#32ade6", 0.011], ["#5856d6", 0.018], ["#af52de", 0.025]];
type Ray = { points: Vec[]; colour: string };

/** Light goes straight until something bends it or sends it back. Distances are in centimetres. */
export function light(given: Item[]): Solver {
  let items = given;
  const wrong: string[] = [];
  if (!ofKind(items, "Lamp").length) wrong.push("Light needs a Lamp to come from.");
  let rays: Ray[] = [];
  let meets: number | null = null;

  const cornersOf = (each: Item): Vec[] => {
    const at = point(each.at);
    const size = within(number(each.size, 6), 0.5, 100);
    const turn = (number(each.tilt, 0) * Math.PI) / 180;
    const kind = word(each.shape);
    const plain: Vec[] = kind === "prism" ? [0, 1, 2].map((corner) => [Math.sin((corner * 2 * Math.PI) / 3) * size * 0.58, Math.cos((corner * 2 * Math.PI) / 3) * size * 0.58])
      : kind === "drop" ? Array.from({ length: 72 }, (_, step) => [Math.cos((step / 72) * 2 * Math.PI) * (size / 2), Math.sin((step / 72) * 2 * Math.PI) * (size / 2)])
      : [[-size / 4, -size / 2], [size / 4, -size / 2], [size / 4, size / 2], [-size / 4, size / 2]];
    return plain.map(([x, y]) => [at[0] + x * Math.cos(turn) - y * Math.sin(turn), at[1] + x * Math.sin(turn) + y * Math.cos(turn)]);
  };
  type Edge = { a: Vec; b: Vec; kind: "mirror" | "lens" | "clear" | "wall"; bends: number };
  const edges = (): Edge[] => [
    ...ofKind(items, "Clear").flatMap((each) => {
      const corners = cornersOf(each);
      return corners.map((a, index): Edge => ({ a, b: corners[(index + 1) % corners.length]!, kind: "clear", bends: CLEAR[(word(each.stuff) || "glass") as keyof typeof CLEAR] ?? 1.52 }));
    }),
    ...ofKind(items, "Mirror", "Lens", "Wall").map((each): Edge => {
      const at = point(each.at);
      const half = within(number(each.size, 10), 0.5, 200) / 2;
      const turn = ((number(each.tilt, 0) + 90) * Math.PI) / 180;
      return { a: [at[0] - Math.cos(turn) * half, at[1] - Math.sin(turn) * half], b: [at[0] + Math.cos(turn) * half, at[1] + Math.sin(turn) * half], kind: each.is === "Mirror" ? "mirror" : each.is === "Lens" ? "lens" : "wall", bends: number(each.focus, 10) };
    }),
  ];
  function trace() {
    rays = [];
    const all = edges();
    const ends: { from: Vec; way: Vec }[] = [];
    const reach = Math.max(60, ...items.map((each) => Math.hypot(...point(each.at)) * 2.2));
    for (const lamp of ofKind(items, "Lamp")) {
      const at = point(lamp.at);
      const count = within(Math.round(number(lamp.rays, 5)), 1, 15);
      const angle = (number(lamp.tilt, 0) * Math.PI) / 180;
      const wide = within(number(lamp.wide, 6), 0, 100);
      for (let one = 0; one < count; one++) {
        const part = count === 1 ? 0 : one / (count - 1) - 0.5;
        const spread = word(lamp.kind) === "all ways";
        const start: Vec = spread ? at : [at[0] - Math.sin(angle) * part * wide, at[1] + Math.cos(angle) * part * wide];
        const out = angle + (spread ? part * 1.5 : 0);
        for (const [colour, extra] of word(lamp.colour) === "white" && count < 4 && all.some((each) => each.kind === "clear") ? RAINBOW : ([[word(lamp.colour) === "white" || !word(lamp.colour) ? "#ffe27a" : word(lamp.colour), 0]] as [string, number][])) {
          let from = start;
          let way: Vec = [Math.cos(out), Math.sin(out)];
          const points: Vec[] = [from];
          for (let turns = 0; turns < 8; turns++) {
            let near: { far: number; edge: Edge; at: Vec } | null = null;
            for (const edge of all) {
              const [ex, ey] = [edge.b[0] - edge.a[0], edge.b[1] - edge.a[1]];
              const cross = way[0] * ey - way[1] * ex;
              if (Math.abs(cross) < 1e-12) continue;
              const far = ((edge.a[0] - from[0]) * ey - (edge.a[1] - from[1]) * ex) / cross;
              const along = ((edge.a[0] - from[0]) * way[1] - (edge.a[1] - from[1]) * way[0]) / cross;
              if (far > 1e-6 && along >= 0 && along <= 1 && (!near || far < near.far)) near = { far, edge, at: [from[0] + way[0] * far, from[1] + way[1] * far] };
            }
            if (!near) break;
            points.push(near.at);
            const { a, b, kind, bends } = near.edge;
            if (kind === "wall") {
              way = [0, 0];
              break;
            }
            const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
            const along: Vec = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
            let flat: Vec = [along[1], -along[0]];
            let into = way[0] * flat[0] + way[1] * flat[1];
            if (into > 0) [flat, into] = [[-flat[0], -flat[1]], -into];
            if (kind === "mirror") way = [way[0] - 2 * into * flat[0], way[1] - 2 * into * flat[1]];
            else if (kind === "lens") {
              // A thin lens turns light more the further from its middle it passes.
              const off = (near.at[0] - (a[0] + b[0]) / 2) * along[0] + (near.at[1] - (a[1] + b[1]) / 2) * along[1];
              const [across, up] = [-into, way[0] * along[0] + way[1] * along[1]];
              const slope = up / across - off / (bends || 1e-6);
              const size = Math.hypot(1, slope);
              way = [(-flat[0] + along[0] * slope) / size, (-flat[1] + along[1] * slope) / size];
            } else {
              // Going in or coming out: the corners go round to the left, so this says which side we are on.
              const inside = (b[0] - a[0]) * way[1] - (b[1] - a[1]) * way[0] < 0 === (turnsLeft(all, near.edge));
              const ratio = inside ? bends + extra * 2 : 1 / (bends + extra * 2);
              const sin2 = ratio * ratio * (1 - into * into);
              // Too slanted to get out, so it stays in, like in a drop of rain.
              way = sin2 > 1 ? [way[0] - 2 * into * flat[0], way[1] - 2 * into * flat[1]]
                : [ratio * way[0] + (-ratio * into - Math.sqrt(1 - sin2)) * flat[0], ratio * way[1] + (-ratio * into - Math.sqrt(1 - sin2)) * flat[1]];
            }
            from = near.at;
          }
          if (way[0] || way[1]) {
            points.push([from[0] + way[0] * reach, from[1] + way[1] * reach]);
            if (points.length > 2) ends.push({ from, way });
          }
          // Until something bends it, every colour goes together, and together they are white.
          const together = extra !== 0 || colour === "#ffe14d";
          if (together && points.length > 2) rays.push({ points: points.slice(0, 2), colour: "#ffffff" }, { points: points.slice(1), colour });
          else rays.push({ points, colour: together ? "#ffffff" : colour });
        }
      }
    }
    // Where the bent rays cross, if they do, measured from the last thing that bent them.
    const [first, last] = [ends[0], ends.at(-1)];
    meets = null;
    if (first && last && first !== last) {
      const cross = first.way[0] * last.way[1] - first.way[1] * last.way[0];
      const far = Math.abs(cross) < 1e-9 ? -1 : ((last.from[0] - first.from[0]) * last.way[1] - (last.from[1] - first.from[1]) * last.way[0]) / cross;
      if (far > 0) meets = Math.abs(first.from[0] + first.way[0] * far - (first.from[0] + last.from[0]) / 2);
    }
  }
  trace();
  return {
    pace: 1, wrong, said: [],
    longest: () => 1,
    step: () => {},
    tune(next) {
      items = next;
      trace();
      return true;
    },
    read: (_, measure) => (measure === "where its light meets" ? meets : null),
    panel(): Panel {
      const shapes: Shape[] = [];
      const spots: Vec[] = [...items.filter((each) => Array.isArray(each.at)).map((each) => point(each.at))];
      for (const each of ofKind(items, "Clear")) {
        const corners = cornersOf(each);
        spots.push(...corners);
        shapes.push({ s: "area", points: corners, colour: "rgb(150 215 255 / 38%)" }, { s: "line", points: [...corners, corners[0]!], colour: "#9fdcff", wide: 2 });
      }
      for (const each of edges()) {
        if (each.kind === "clear") continue;
        spots.push(each.a, each.b);
        const bow = (way: number): Vec[] => Array.from({ length: 13 }, (_, at): Vec => {
          const part = at / 12;
          const out = Math.sin(part * Math.PI) * Math.hypot(each.b[0] - each.a[0], each.b[1] - each.a[1]) * 0.07 * way * Math.sign(each.bends);
          const [ex, ey] = [each.b[0] - each.a[0], each.b[1] - each.a[1]];
          const long = Math.hypot(ex, ey);
          return [each.a[0] + ex * part + (ey / long) * out, each.a[1] + ey * part - (ex / long) * out];
        });
        if (each.kind === "lens") shapes.push({ s: "area", points: [...bow(1), ...bow(-1).reverse()], colour: "rgb(150 215 255 / 55%)" }, { s: "line", points: [each.a, each.b], colour: "#9fdcff", wide: 2 });
        else shapes.push({ s: "line", points: [each.a, each.b], colour: each.kind === "mirror" ? "#dfe6ff" : "#8d8a86", wide: 6 });
      }
      for (const ray of rays) shapes.push({ s: "line", points: ray.points, colour: ray.colour, wide: 2 });
      for (const lamp of ofKind(items, "Lamp")) shapes.push({ s: "ball", at: point(lamp.at), r: 0.8, colour: "#ffe27a", glow: true });
      const focus = Math.max(0, ...ofKind(items, "Lens").map((each) => Math.max(...[point(each.at)[0] + Math.min(Math.abs(number(each.focus, 10)), 60) * 1.4])));
      const xs = [...spots.map((each) => each[0]), focus];
      const ys = spots.map((each) => each[1]);
      const half = Math.max((Math.max(...xs) - Math.min(...xs)) / 2 + 4, (Math.max(...ys) - Math.min(...ys)) / 2 + 3, 8);
      const middle: Vec = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
      const tall = Math.max((Math.max(...ys) - Math.min(...ys)) / 2 + 4, half * 0.55);
      return { from: [middle[0] - half, middle[1] - tall], to: [middle[0] + half, middle[1] + tall], back: "dark", shapes, named: items.filter((each) => word(each.id) && Array.isArray(each.at)).map((each) => ({ id: word(each.id), at: point(each.at), r: 2 })) };
    },
  };
  /** Whether the corners of the shape this edge belongs to go round to the left. */
  function turnsLeft(all: Edge[], edge: Edge) {
    let sum = 0;
    let now: Edge | undefined = edge;
    for (let count = 0; now && count < 100; count++) {
      sum += now.a[0] * now.b[1] - now.b[0] * now.a[1];
      const end: Vec = now.b;
      now = all.find((each) => each.kind === "clear" && each.a === end);
      if (now === edge) break;
    }
    return sum < 0;
  }
}

const ACROSS = 96;
const DOWN = 72;
const POOL = 120;
/** Ripples from one place or more, and what happens where they meet or squeeze through a gap. Distances are in centimetres. */
export function ripples(given: Item[]): Solver {
  let items = given;
  let time = 0;
  const wrong: string[] = [];
  const values = new Float32Array(ACROSS * DOWN);
  const high = (POOL * DOWN) / ACROSS;
  const law = (): Item => ofKind(items, "Ripples")[0] ?? { is: "Ripples" };
  const speed = () => within(number(law().speed, 30), 1, 1000);
  const often = (each: Item) => within(number(each.times_a_second, 2), 0.05, 50);
  const sources = () => ofKind(items, "Tapper");
  if (!sources().length) wrong.push("Ripples need a Tapper to make them.");
  const shape = shapeOf(items, ["times_a_second", "speed", "at", "gap", "how_hard"]);
  function fill() {
    // A wall with gaps: each gap makes ripples of its own, as Huygens worked out.
    const wall = ofKind(items, "Gap")[0];
    const at = wall ? number(wall.across, 45) : Infinity;
    const gaps = wall ? (number(wall.how_many, 1) >= 2 ? [high / 2 - number(wall.apart, 20) / 2, high / 2 + number(wall.apart, 20) / 2] : [high / 2]) : [];
    const each = sources().map((one) => ({ x: point(one.at, [POOL / 4, high / 2])[0], y: point(one.at, [POOL / 4, high / 2])[1], turn: often(one) * 2 * Math.PI, hard: number(one.how_hard, 1) }));
    const through = wall ? gaps.flatMap((y) => Array.from({ length: 5 }, (_, step) => ({ x: at, y: y + (step / 4 - 0.5) * number(wall.wide, 4) }))) : [];
    const wave = (one: { x: number; y: number; turn: number; hard: number }, x: number, y: number) => {
      const far = Math.hypot(x - one.x, y - one.y);
      const age = time - far / speed();
      return age < 0 ? 0 : (one.hard * Math.sin(one.turn * age)) / Math.sqrt(1 + far * 0.18);
    };
    for (let row = 0; row < DOWN; row++) {
      for (let column = 0; column < ACROSS; column++) {
        const [x, y] = [(column / (ACROSS - 1)) * POOL, (row / (DOWN - 1)) * high];
        let sum = 0;
        if (x <= at) for (const one of each) sum += wave(one, x, y);
        else for (const gap of through) for (const one of each) {
          const first = Math.hypot(gap.x - one.x, gap.y - one.y);
          const age = time - (first + Math.hypot(x - gap.x, y - gap.y)) / speed();
          if (age > 0) sum += (one.hard * Math.sin(one.turn * age)) / Math.sqrt(1 + first * 0.18) / Math.sqrt(1 + Math.hypot(x - gap.x, y - gap.y) * 0.18) / 2.5;
        }
        values[row * ACROSS + column] = sum;
      }
    }
  }
  return {
    pace: 1, wrong, said: [],
    longest: () => 0.1,
    step: (by) => void (time += by),
    tune(next) {
      if (shapeOf(next, ["times_a_second", "speed", "at", "gap", "how_hard"]) !== shape) return false;
      items = next;
      return true;
    },
    read(id, measure) {
      const one = sources().find((each) => word(each.id) === id) ?? sources()[0];
      return one && measure === "wave length" ? speed() / often(one) : one && measure === "speed" ? speed() / 100 : null;
    },
    panel(): Panel {
      fill();
      const shapes: Shape[] = [{ s: "field", across: ACROSS, down: DOWN, values, from: [0, 0], to: [POOL, high] }];
      const wall = ofKind(items, "Gap")[0];
      if (wall) {
        const x = number(wall.across, 45);
        const half = number(wall.wide, 4) / 2;
        const gaps = number(wall.how_many, 1) >= 2 ? [high / 2 - number(wall.apart, 20) / 2, high / 2 + number(wall.apart, 20) / 2] : [high / 2];
        let from = 0;
        for (const gap of [...gaps, high + half]) {
          shapes.push({ s: "line", points: [[x, from], [x, gap - half]], colour: "#e9e4f5", wide: 7 });
          from = gap + half;
        }
      }
      for (const each of sources()) shapes.push({ s: "ball", at: point(each.at, [POOL / 4, high / 2]), r: 1.6, colour: "#ffd45c" });
      return { from: [0, 0], to: [POOL, high], back: "dark", shapes, named: sources().map((each) => ({ id: word(each.id), at: point(each.at, [POOL / 4, high / 2]), r: 3 })) };
    },
  };
}

/** Many small things flying about in a box: what air is, why it pushes, and how a smell spreads. */
export function gas(given: Item[]): Solver {
  let items = given;
  const wrong: string[] = [];
  const box = (): Item => ofKind(items, "Jar")[0] ?? { is: "Jar" };
  const wide = () => within(number(box().wide, 10), 2, 30);
  const TALL = 8;
  const R = 0.12;
  const warm = () => Math.sqrt((within(number(box().degrees, 20), -270, 5000) + 273.15) / 293.15);
  let heat = warm();
  let knocks = 0;
  let pressure: number | null = null;
  let first: number | null = null;
  let since = 0;
  type Speck = { x: number; y: number; vx: number; vy: number; m: number; kind: number };
  let seed = 7;
  // The same every time, so the same world always goes the same way.
  const chance = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
  const kinds = ofKind(items, "Gas");
  if (!kinds.length) wrong.push("A Jar needs some Gas in it.");
  const specks: Speck[] = kinds.flatMap((each, kind) => Array.from({ length: within(Math.round(number(each.how_many, 60)), 1, 220) }, () => {
    const half = word(each.begins) === "left" ? [0, 0.48] : word(each.begins) === "right" ? [0.52, 1] : [0, 1];
    const m = within(number(each.weight, 1), 0.2, 50);
    const turn = chance() * Math.PI * 2;
    const fast = (6 * heat * Math.sqrt(-Math.log(1 - chance() * 0.98))) / Math.sqrt(m);
    return { x: R + (half[0]! + chance() * (half[1]! - half[0]!)) * (wide() - 2 * R), y: R + chance() * (TALL - 2 * R), vx: Math.cos(turn) * fast, vy: Math.sin(turn) * fast, m, kind };
  }));
  const shape = shapeOf(items, ["wide", "degrees"]);
  return {
    pace: 1, wrong, said: [],
    longest: () => 1 / 90,
    step(by) {
      const w = wide();
      for (const each of specks) {
        each.x += each.vx * by;
        each.y += each.vy * by;
        if (each.x < R || each.x > w - R) {
          knocks += 2 * each.m * Math.abs(each.vx);
          each.vx = each.x < R ? Math.abs(each.vx) : -Math.abs(each.vx);
          each.x = within(each.x, R, w - R);
        }
        if (each.y < R || each.y > TALL - R) {
          knocks += 2 * each.m * Math.abs(each.vy);
          each.vy = each.y < R ? Math.abs(each.vy) : -Math.abs(each.vy);
          each.y = within(each.y, R, TALL - R);
        }
      }
      // Two that meet swap what they carry along the line between them.
      for (let a = 0; a < specks.length; a++) {
        for (let b = a + 1; b < specks.length; b++) {
          const [one, two] = [specks[a]!, specks[b]!];
          const [dx, dy] = [two.x - one.x, two.y - one.y];
          const far = dx * dx + dy * dy;
          if (far > 4 * R * R || far === 0) continue;
          const closing = ((one.vx - two.vx) * dx + (one.vy - two.vy) * dy) / far;
          if (closing <= 0) continue;
          const part = (2 * closing) / (one.m + two.m);
          one.vx -= part * two.m * dx;
          one.vy -= part * two.m * dy;
          two.vx += part * one.m * dx;
          two.vy += part * one.m * dy;
        }
      }
      since += by;
      if (since > 1.5) {
        pressure = knocks / since / (2 * (w + TALL));
        first ??= pressure;
        knocks = since = 0;
      }
    },
    tune(next) {
      if (shapeOf(next, ["wide", "degrees"]) !== shape) return false;
      items = next;
      const now = warm();
      for (const each of specks) Object.assign(each, { vx: (each.vx * now) / heat, vy: (each.vy * now) / heat, x: Math.min(each.x, wide() - R) });
      heat = now;
      knocks = since = 0;
      return true;
    },
    read(id, measure) {
      if (measure === "pressure") return pressure && first ? (pressure / first) * 100 : null;
      if (measure === "temperature") return number(box().degrees, 20);
      const kind = kinds.findIndex((each) => word(each.id) === id);
      // How far it has spread: the share of it in the right half, out of all of it.
      if (measure === "amount" && kind >= 0) {
        const mine = specks.filter((each) => each.kind === kind);
        return (mine.filter((each) => each.x > wide() / 2).length / mine.length) * 100;
      }
      return null;
    },
    panel(): Panel {
      const colours = ["#2f3cf0", "#e0562f", "#1d8a3c"];
      const w = wide();
      const most = Math.max(w, 10);
      const shapes: Shape[] = [{ s: "box", at: [w / 2, TALL / 2], size: [w, TALL], colour: "#ffffff" }, { s: "line", points: [[0, 0], [w, 0], [w, TALL], [0, TALL], [0, 0]], colour: "#55547a", wide: 4 }];
      kinds.forEach((each, kind) => shapes.push({ s: "dots", r: R * Math.cbrt(within(number(each.weight, 1), 0.5, 8)), colour: colours[kind % 3]!, points: specks.filter((one) => one.kind === kind).map((one): Vec => [one.x, one.y]) }));
      kinds.forEach((each, kind) => shapes.push({ s: "word", at: [(most * (kind + 1)) / (kinds.length + 1), TALL + 0.55], text: word(each.id), colour: colours[kind % 3], size: 13 }));
      return { from: [-0.4, -0.4], to: [most + 0.4, TALL + 1.1], back: "plain", shapes, named: [] };
    },
  };
}
