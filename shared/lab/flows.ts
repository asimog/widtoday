import { number, ofKind, shapeOf, within, word, type Item, type Panel, type Shape, type Solver, type Vec } from "./types";

const LIVE = ["start", "rate", "most"];
const COLOURS = ["#2f3cf0", "#1d8a3c", "#d9487d", "#e08a1e", "#6d4df2", "#1496a8", "#b5532e", "#55547a"];
type Pot = { id: string; looks: string; unit: string; has: number; first: number; most: number | null; at: Vec; colour: string; changing: number };

/**
 * Things that fill, empty, grow and spread: sugar in a leaf, blood, a cold, rabbits and foxes, money.
 * Each Flow moves something from one Amount to another, as fast as its own rule says.
 */
export function flows(given: Item[]): Solver {
  let items = given;
  let moved = 0;
  const wrong: string[] = [];
  const pots = new Map<string, Pot>();
  const read = (each: Item, index: number): Pot => ({
    id: word(each.id), looks: word(each.looks), unit: word(each.unit), has: Math.max(0, number(each.start, 0)), first: Math.max(0, number(each.start, 0)),
    most: typeof each.most === "number" ? each.most : null, at: [0, 0], colour: COLOURS[index % COLOURS.length]!, changing: 0,
  });
  ofKind(items, "Amount").forEach((each, index) => {
    if (pots.has(word(each.id))) wrong.push(`Two amounts are called "${word(each.id)}".`);
    pots.set(word(each.id), read(each, index));
  });
  const list = () => ofKind(items, "Flow");
  const needs = (each: Item) => (Array.isArray(each.needs) ? each.needs.map(word) : []);
  for (const each of list()) {
    for (const name of [word(each.from), word(each.to), ...needs(each)]) if (name && !pots.has(name)) wrong.push(`A Flow names "${name}", which isn't an Amount here.`);
    if (!word(each.from) && !word(each.to)) wrong.push("A Flow needs somewhere to come from or go to.");
  }

  /** How fast one goes now, for each unit of time. */
  const speedOf = (each: Item) => {
    const [from, to] = [pots.get(word(each.from)), pots.get(word(each.to))];
    const rate = Math.max(0, number(each.rate, 1));
    const how = word(each.how) || "steady";
    let fast = rate;
    if (how === "share") fast = rate * (from ?? to)!.has;
    if (how === "meeting" && from && to) {
      // The more there are of both, the more often they meet. Counted against how many there were to begin with.
      const whole = [...pots.values()].filter((one) => one.unit === from.unit).reduce((sum, one) => sum + one.first, 0) || 1;
      fast = (rate * from.has * to.has) / whole;
    }
    for (const name of needs(each)) {
      const pot = pots.get(name);
      if (pot) fast *= within(pot.has / (pot.most ?? Math.max(pot.first, 1e-9)), 0, 1);
    }
    return fast;
  };

  /** Everything in one circle, such as blood, in the order it goes. Null when it isn't one. */
  function circle(): Pot[] | null {
    const next = new Map<string, string>();
    for (const each of list()) {
      const [from, to] = [word(each.from), word(each.to)];
      if (!from || !to) continue;
      if (next.has(from)) return null;
      next.set(from, to);
    }
    const found: Pot[] = [];
    for (let at = pots.values().next().value; at && !found.includes(at); at = pots.get(next.get(at.id) ?? "")) found.push(at);
    return found.length > 2 && found.length === pots.size && next.get(found.at(-1)!.id) === found[0]!.id ? found : null;
  }

  function arrange() {
    const round = circle();
    if (round) {
      const far = 1.75 / Math.sin(Math.PI / round.length);
      // Begins at the top and goes the way a clock does. Four stand as a square.
      round.forEach((pot, index) => {
        const turn = Math.PI / 2 + (round.length === 4 ? Math.PI / 4 : 0) - (index / round.length) * Math.PI * 2;
        pot.at = [Math.cos(turn) * far, Math.sin(turn) * far];
      });
      return;
    }
    // From where things come, down to where they end up. What something needs stands above it.
    const all = [...pots.values()];
    const depth = new Map(all.map((pot) => [pot.id, 0]));
    for (let turn = 0; turn < all.length; turn++) {
      for (const each of list()) {
        const to = word(each.to);
        for (const from of [word(each.from), ...needs(each)]) {
          if (!to || !from || from === to || !depth.has(from)) continue;
          const next = depth.get(from)! + 1;
          if (next > depth.get(to)! && next < Math.min(all.length, 4)) depth.set(to, next);
        }
      }
    }
    const rows = [...new Set(depth.values())].sort((a, b) => a - b).flatMap((row) => {
      const here = all.filter((pot) => depth.get(pot.id) === row);
      // Three across is as many as a phone can show.
      return here.length > 3 ? [here.slice(0, Math.ceil(here.length / 2)), here.slice(Math.ceil(here.length / 2))] : [here];
    });
    // One thing after another goes across, where a phone has the room.
    if (rows.length < 4 && rows.every((row) => row.length === 1)) return rows.forEach(([pot], x) => void (pot!.at = [(x - (rows.length - 1) / 2) * 3.2, 0]));
    rows.forEach((row, y) => row.forEach((pot, x) => void (pot.at = [(x - (row.length - 1) / 2) * 3.2, (rows.length - 1 - y) * 3.4])));
  }
  arrange();
  const shape = shapeOf(items, LIVE);

  return {
    pace: 1, wrong, said: [],
    longest: () => 0.02,
    step(by) {
      const before = new Map([...pots.values()].map((pot) => [pot.id, pot.has]));
      for (const each of list()) {
        const [from, to] = [pots.get(word(each.from)), pots.get(word(each.to))];
        let amount = speedOf(each) * by;
        if (from) amount = Math.min(amount, from.has);
        if (to?.most !== null && to?.most !== undefined) amount = Math.min(amount, Math.max(0, to.most - to.has));
        if (from) from.has -= amount;
        // One of these may make more or less than one of those, such as a fox from many rabbits.
        if (to) to.has += amount * number(each.makes, 1);
      }
      for (const pot of pots.values()) pot.changing += ((pot.has - before.get(pot.id)!) / by - pot.changing) * 0.2;
      moved += by;
    },
    tune(next) {
      if (shapeOf(next, LIVE) !== shape) return false;
      const was = new Map(ofKind(items, "Amount").map((each) => [word(each.id), number(each.start, 0)]));
      items = next;
      for (const each of ofKind(next, "Amount")) {
        const pot = pots.get(word(each.id))!;
        const start = number(each.start, 0);
        pot.most = typeof each.most === "number" ? each.most : null;
        // Sliding how much there is to begin with pours some in or takes some out now.
        pot.has = Math.max(0, pot.has + start - (was.get(pot.id) ?? start));
        pot.first = Math.max(pot.first, start);
      }
      return true;
    },
    read(id, measure) {
      const pot = pots.get(id);
      if (!pot) return null;
      return measure === "amount" ? pot.has : measure === "how fast it changes" ? pot.changing : null;
    },
    panel(): Panel {
      const shapes: Shape[] = [];
      const all = [...pots.values()];
      const fastest = Math.max(...list().map(speedOf), 1e-9);
      const outside = (pot: Pot, way: 1 | -1): Vec => [pot.at[0] + way * 1.5, pot.at[1] + 1.1];
      list().forEach((each, index) => {
        const [from, to] = [pots.get(word(each.from)), pots.get(word(each.to))];
        const a = from?.at ?? outside(to!, -1);
        const b = to?.at ?? outside(from!, 1);
        const fast = speedOf(each);
        // Two that go both ways between the same pots bend apart.
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        const long = Math.hypot(dx, dy) || 1;
        const middle: Vec = [(a[0] + b[0]) / 2 - (dy / long) * 0.45, (a[1] + b[1]) / 2 + (dx / long) * 0.45];
        const along = (at: number): Vec => [(1 - at) ** 2 * a[0] + 2 * at * (1 - at) * middle[0] + at * at * b[0], (1 - at) ** 2 * a[1] + 2 * at * (1 - at) * middle[1] + at * at * b[1]];
        const colour = from?.colour ?? to!.colour;
        shapes.push({ s: "line", points: Array.from({ length: 17 }, (_, at) => along(at / 16)), colour: fast > 0 ? `${colour}55` : "#c9c7dd", wide: 3 + 6 * Math.sqrt(fast / fastest) });
        // Dots go along it as fast as it goes, and stop when it stops.
        if (fast > fastest * 1e-4) shapes.push({ s: "dots", r: 0.1, colour, points: Array.from({ length: 6 }, (_, at) => along((at / 6 + moved * 0.25 * (0.3 + 0.7 * Math.sqrt(fast / fastest)) * paceOfDots + index * 0.07) % 1)) });
        for (const name of needs(each)) {
          const pot = pots.get(name);
          if (pot && pot !== from && pot !== to) shapes.push({ s: "line", points: [pot.at, middle], colour: pot.has > 0 ? pot.colour : "#c9c7dd", wide: 2, dash: true });
        }
      });
      for (const pot of all) {
        const full = pot.most ?? Math.max(pot.first, ...all.filter((one) => one.unit === pot.unit).map((one) => Math.max(one.has, one.first)), 1e-9);
        const level = within(pot.has / full, 0, 1);
        const [x, y] = pot.at;
        shapes.push(
          { s: "box", at: [x, y], size: [1.9, 1.9], colour: "#ffffff", round: true },
          { s: "box", at: [x, y - 0.95 + level * 0.95], size: [1.9, 1.9 * level], colour: `${pot.colour}44`, round: level > 0.2 },
          { s: "pic", at: [x, y + 0.1], size: [1.1, 1.1], emoji: pot.looks },
          { s: "word", at: [x, y - 0.72], text: `${tidy(pot.has)}${pot.unit ? ` ${pot.unit}` : ""}`, size: 13 },
          { s: "word", at: [x, y - 1.28], text: pot.id, size: 13 },
        );
      }
      const wide = Math.max(...all.map((pot) => Math.abs(pot.at[0])), 0) + (list().some((each) => !word(each.from) || !word(each.to)) ? 1.9 : 1.3);
      const ups = all.map((pot) => pot.at[1]);
      return { from: [-Math.max(wide, 2.6), Math.min(...ups, 0) - 1.7], to: [Math.max(wide, 2.6), Math.max(...ups, 0) + 1.4], back: "plain", shapes, named: all.map((pot) => ({ id: pot.id, at: pot.at, r: 0.95 })) };
    },
  };
}
const paceOfDots = 1.4;
export const tidy = (value: number) => {
  const size = Math.abs(value);
  return size >= 1e6 ? Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value) : value.toLocaleString("en", { maximumFractionDigits: size >= 100 ? 0 : size >= 10 ? 1 : 2 });
};
