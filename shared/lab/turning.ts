import { number, ofKind, point, shapeOf, within, word, type Item, type Panel, type Shape, type Solver, type Vec } from "./types";

const COLOURS = ["#e08a1e", "#2f3cf0", "#1d8a3c", "#d9487d", "#6d4df2", "#1496a8"];
type Wheel = { id: string; r: number; at: Vec; angle: number; /** Turns a minute. Below zero is clockwise. */ speed: number; strong: number; teeth: number; colour: string };

/**
 * Gears, belts, axles and cranks. Nobody says how fast the second wheel goes: it follows from how
 * they touch. Teeth turn each other opposite ways, a chain the same way, and an axle just alike.
 */
export function turning(given: Item[]): Solver {
  let items = given;
  const wrong: string[] = [];
  const said: string[] = [];
  const wheels = new Map<string, Wheel>();
  ofKind(items, "Wheel").forEach((each, index) => {
    const r = within(number(each.radius, 1), 0.05, 50);
    wheels.set(word(each.id), { id: word(each.id), r, at: point(each.at), angle: 0, speed: 0, strong: 0, teeth: 0, colour: COLOURS[index % COLOURS.length]! });
  });
  const links = () => ofKind(items, "Link");
  for (const each of links()) for (const end of [word(each.from), word(each.to)]) if (!wheels.has(end)) wrong.push(`A Link names "${end}", which isn't a Wheel here.`);
  for (const each of ofKind(items, "Motor", "Crank")) if (!wheels.has(word(each.wheel))) wrong.push(`${each.is} names "${word(each.wheel)}", which isn't a Wheel here.`);
  const motors = () => ofKind(items, "Motor");
  if (!motors().length) wrong.push("Something has to turn the first wheel. Add a Motor.");

  if (!wrong.length) {
    // Wheels whose teeth touch are moved until they really do, and ones on an axle share their middle.
    const placed = new Set<string>([word(motors()[0]!.wheel)]);
    for (let again = 0; again < wheels.size; again++) {
      for (const each of links()) {
        let [from, to] = [wheels.get(word(each.from))!, wheels.get(word(each.to))!];
        if (!placed.has(from.id)) [from, to] = [to, from];
        if (!placed.has(from.id) || placed.has(to.id)) continue;
        placed.add(to.id);
        const [dx, dy] = [to.at[0] - from.at[0], to.at[1] - from.at[1]];
        const long = Math.hypot(dx, dy);
        const way: Vec = long > 1e-6 ? [dx / long, dy / long] : [1, 0];
        const apart = word(each.kind) === "teeth" ? from.r + to.r : word(each.kind) === "axle" ? 0 : Math.max(long, (from.r + to.r) * 1.25);
        to.at = [from.at[0] + way[0] * apart, from.at[1] + way[1] * apart];
      }
    }
    // Every wheel has teeth of the same size, so the number of teeth says how big it is.
    const least = Math.min(...[...wheels.values()].map((each) => each.r));
    for (const each of wheels.values()) each.teeth = Math.max(8, Math.round((each.r / least) * 12));
  }

  /** Follows the links from each motor. Two ways round that don't agree can't turn at all. */
  function settle() {
    for (const each of wheels.values()) Object.assign(each, { speed: 0, strong: 0 });
    said.length = 0;
    if (wrong.length) return;
    const known = new Map<string, { speed: number; strong: number }>();
    const queue: string[] = [];
    for (const each of motors()) {
      known.set(word(each.wheel), { speed: -number(each.turns_a_minute, 10), strong: 1 });
      queue.push(word(each.wheel));
    }
    for (const id of queue) {
      const one = wheels.get(id)!;
      const { speed, strong } = known.get(id)!;
      for (const each of links()) {
        const ends = [word(each.from), word(each.to)];
        if (!ends.includes(id)) continue;
        const other = wheels.get(ends[0] === id ? ends[1]! : ends[0]!)!;
        const kind = word(each.kind);
        const by = kind === "axle" ? 1 : one.r / other.r;
        const next = { speed: speed * by * (kind === "teeth" ? -1 : 1), strong: strong / by };
        const now = known.get(other.id);
        if (!now) {
          known.set(other.id, next);
          queue.push(other.id);
        } else if (Math.abs(now.speed - next.speed) > Math.abs(now.speed) * 0.01 + 1e-6) {
          said.push(`It is stuck: ${one.id} and ${other.id} are trying to turn each other two ways at once.`);
          return;
        }
      }
    }
    for (const [id, { speed, strong }] of known) Object.assign(wheels.get(id)!, { speed, strong });
  }
  settle();
  const shape = shapeOf(items, ["turns_a_minute"]);

  const pinOf = (each: Item) => {
    const wheel = wheels.get(word(each.wheel))!;
    const reach = within(number(each.reach, wheel.r * 0.7), 0, wheel.r * 1.5);
    const rod = Math.max(number(each.rod, wheel.r * 2.5), reach * 1.05);
    const pin: Vec = [wheel.at[0] + Math.sin(wheel.angle) * reach, wheel.at[1] + Math.cos(wheel.angle) * reach];
    // The rod always keeps its length, which is what makes the piston go up and down.
    return { pin, rod, top: [wheel.at[0], pin[1] + Math.sqrt(rod * rod - (pin[0] - wheel.at[0]) ** 2)] as Vec, wheel };
  };

  return {
    pace: 1, wrong, said,
    longest: () => 0.05,
    step(by) {
      for (const each of wheels.values()) each.angle -= (each.speed / 60) * Math.PI * 2 * by;
    },
    tune(next) {
      if (shapeOf(next, ["turns_a_minute"]) !== shape) return false;
      items = next;
      settle();
      return true;
    },
    read(id, measure) {
      const wheel = wheels.get(id);
      if (wheel) return measure === "turns a minute" ? Math.abs(wheel.speed) : measure === "turning strength" ? wheel.strong : null;
      const crank = ofKind(items, "Crank").find((each) => word(each.id) === id);
      return crank && measure === "height" ? pinOf(crank).top[1] : null;
    },
    panel(): Panel {
      const shapes: Shape[] = [];
      const all = [...wheels.values()];
      const spots: [Vec, number][] = all.map((each) => [each.at, each.r * 1.12]);
      for (const each of links()) {
        if (word(each.kind) !== "chain") continue;
        const [a, b] = [wheels.get(word(each.from)), wheels.get(word(each.to))];
        if (!a || !b) continue;
        const way = Math.atan2(b.at[1] - a.at[1], b.at[0] - a.at[0]);
        const lean = Math.acos(within((a.r - b.r) / (Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]) || 1), -1, 1));
        const edge = (wheel: Wheel, at: number): Vec => [wheel.at[0] + Math.cos(at) * wheel.r, wheel.at[1] + Math.sin(at) * wheel.r];
        const round = (wheel: Wheel, from: number, to: number) => Array.from({ length: 15 }, (_, step) => edge(wheel, from + ((to - from) * step) / 14));
        shapes.push({ s: "line", colour: "#3f4557", wide: 5, points: [...round(a, way + lean, way + Math.PI * 2 - lean), ...round(b, way - lean, way + lean), edge(a, way + lean)] });
      }
      // The largest is at the back, so a small one on the same axle can be seen.
      for (const each of [...all].sort((a, b) => b.r - a.r)) shapes.push({ s: "wheel", at: each.at, r: each.r, teeth: each.teeth, turn: each.angle, colour: each.colour });
      for (const each of ofKind(items, "Crank")) {
        if (wrong.length) break;
        const { pin, top, wheel, rod } = pinOf(each);
        const wide = wheel.r * 0.9;
        const highest = wheel.at[1] + rod + wheel.r;
        spots.push([[wheel.at[0], highest], wide]);
        shapes.push(
          { s: "line", points: [[wheel.at[0] - wide * 0.56, highest + wide * 0.5], [wheel.at[0] - wide * 0.56, wheel.at[1] + rod - wheel.r]], colour: "#8d93a8", wide: 4 },
          { s: "line", points: [[wheel.at[0] + wide * 0.56, highest + wide * 0.5], [wheel.at[0] + wide * 0.56, wheel.at[1] + rod - wheel.r]], colour: "#8d93a8", wide: 4 },
          { s: "line", points: [pin, top], colour: "#55547a", wide: 7 },
          { s: "box", at: top, size: [wide, wide * 0.6], colour: "#9aa3b5", round: true }, { s: "ball", at: pin, r: wheel.r * 0.08, colour: "#14124a" },
        );
        if (word(each.id)) shapes.push({ s: "word", at: [top[0], top[1]], text: word(each.id), size: 12 });
      }
      for (const each of all) shapes.push({ s: "word", at: [each.at[0], each.at[1] - each.r * 1.12], text: each.id, size: 13 });
      const from: Vec = [Math.min(...spots.map(([at, r]) => at[0] - r)), Math.min(...spots.map(([at, r]) => at[1] - r * 1.25))];
      const to: Vec = [Math.max(...spots.map(([at, r]) => at[0] + r)), Math.max(...spots.map(([at, r]) => at[1] + r))];
      const edge = Math.max(to[0] - from[0], to[1] - from[1]) * 0.06;
      return { from: [from[0] - edge, from[1] - edge], to: [to[0] + edge, to[1] + edge], back: "plain", shapes, named: all.map((each) => ({ id: each.id, at: each.at, r: each.r })) };
    },
  };
}
