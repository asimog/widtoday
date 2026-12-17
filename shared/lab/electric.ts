import { number, ofKind, word, within, type Item, type Panel, type Shape, type Solver, type Vec } from "./types";

/** A part of a circuit, with what is inside it when it holds others. */
type Node = { item: Item; inside: Node[]; ohms: number; amps: number; volts: number };
const NEVER = 1e12;

/**
 * Batteries, bulbs and switches. Parts are put in a line or side by side, so the circuit always
 * joins up, and how much flows through each is worked out from that.
 */
export function electric(given: Item[]): Solver {
  let items = given;
  let time = 0;
  const wrong: string[] = [];
  const said: string[] = [];
  let top: Node | null = null;
  const parts = new Map<string, Node>();

  const build = (item: Item): Node => {
    const inside = (Array.isArray(item.parts) ? (item.parts as Item[]) : []).map(build);
    const sum = (list: Node[]) => list.reduce((total, each) => total + each.ohms, 0);
    const ohms =
      item.is === "InLine" ? sum(inside)
      : item.is === "SideBySide" ? 1 / (inside.reduce((total, each) => total + 1 / Math.max(each.ohms, 1e-6), 0) || 1 / NEVER)
      : item.is === "CircuitSwitch" ? (item.on === false ? NEVER : 0.001)
      : Math.max(0.001, number(item.ohms, 10));
    const node: Node = { item, inside, ohms, amps: 0, volts: 0 };
    if (word(item.id)) parts.set(word(item.id), node);
    return node;
  };
  const share = (node: Node, volts: number, amps: number) => {
    Object.assign(node, { volts, amps });
    for (const each of node.inside) {
      if (node.item.is === "InLine") share(each, amps * each.ohms, amps);
      else share(each, volts, volts / Math.max(each.ohms, 1e-6));
    }
  };
  function settle() {
    parts.clear();
    said.length = 0;
    const circuit = ofKind(items, "Circuit")[0]!;
    top = build({ is: "InLine", parts: circuit.parts });
    if (!top.inside.length) wrong.push("A Circuit needs something in it, such as a Bulb.");
    const volts = number(circuit.volts, 9);
    // A battery can only push so much, even through a plain wire.
    const amps = volts / (top.ohms + 0.05);
    if (amps > 50) said.push("That is a short circuit: nothing slows the current, so the battery and wires would get dangerously hot.");
    share(top, amps * top.ohms, amps);
  }
  settle();

  /** Places each part on a grid: a line goes across, and side by side goes down. */
  const sizeOf = (node: Node): Vec => {
    const sizes = node.inside.map(sizeOf);
    if (node.item.is === "InLine") return [sizes.reduce((sum, each) => sum + each[0], 0), Math.max(...sizes.map((each) => each[1]), 1)];
    if (node.item.is === "SideBySide") return [Math.max(...sizes.map((each) => each[0]), 1) + 0.6, sizes.reduce((sum, each) => sum + each[1], 0)];
    return [1.7, 1.7];
  };

  return {
    pace: 1, wrong, said,
    longest: () => 0.1,
    step: (by) => void (time += by),
    tune(next) {
      items = next;
      wrong.length = 0;
      settle();
      return true;
    },
    read(id, measure) {
      const node = id === "battery" || id === word(ofKind(items, "Circuit")[0]?.id) ? top : parts.get(id);
      if (!node) return null;
      return measure === "current" ? node.amps : measure === "brightness" ? node.amps * node.volts : null;
    },
    panel(): Panel {
      const shapes: Shape[] = [];
      const named: Panel["named"] = [];
      const moving = (points: Vec[], amps: number) => {
        shapes.push({ s: "line", points, colour: "#55547a", wide: 4 });
        if (amps < 1e-4) return;
        const lengths = points.slice(1).map((each, at) => Math.hypot(each[0] - points[at]![0], each[1] - points[at]![1]));
        const whole = lengths.reduce((sum, each) => sum + each, 0);
        const count = Math.max(1, Math.round(whole / 0.55));
        shapes.push({ s: "dots", r: 0.07, colour: "#ffb703", points: Array.from({ length: count }, (_, at): Vec => {
          let far = ((at / count + (time * within(amps, 0.05, 3) * 0.9) / whole) % 1) * whole;
          let piece = 0;
          while (piece < lengths.length - 1 && far > lengths[piece]!) far -= lengths[piece++]!;
          const part = far / (lengths[piece] || 1);
          return [points[piece]![0] + (points[piece + 1]![0] - points[piece]![0]) * part, points[piece]![1] + (points[piece + 1]![1] - points[piece]![1]) * part];
        }) });
      };
      const draw = (node: Node, left: number, middle: number, wide: number): void => {
        const { item, inside } = node;
        if (item.is === "InLine") {
          const sizes = inside.map((each) => sizeOf(each)[0]);
          const spare = (wide - sizes.reduce((sum, each) => sum + each, 0)) / Math.max(inside.length, 1);
          let x = left;
          inside.forEach((each, at) => {
            draw(each, x, middle, sizes[at]! + spare);
            x += sizes[at]! + spare;
          });
          return;
        }
        if (item.is === "SideBySide") {
          const sizes = inside.map((each) => sizeOf(each)[1]);
          let y = middle + sizes.reduce((sum, each) => sum + each, 0) / 2;
          inside.forEach((each, at) => {
            const row = y - sizes[at]! / 2;
            if (Math.abs(row - middle) > 0.01) {
              moving([[left + 0.15, middle], [left + 0.15, row]], each.amps);
              moving([[left + wide - 0.15, row], [left + wide - 0.15, middle]], each.amps);
            }
            moving([[left, middle], [left + 0.15, middle]], node.amps);
            moving([[left + 0.15, row], [left + 0.3, row]], each.amps);
            draw(each, left + 0.3, row, wide - 0.6);
            moving([[left + wide - 0.3, row], [left + wide - 0.15, row]], each.amps);
            y -= sizes[at]!;
          });
          return;
        }
        const at: Vec = [left + wide / 2, middle];
        moving([[left, middle], [left + wide, middle]], node.amps);
        const watts = node.amps * node.volts;
        if (item.is === "Bulb") {
          const bright = within(Math.sqrt(watts / 6), 0, 1);
          if (bright > 0.03) shapes.push({ s: "ball", at: [at[0], at[1] + 0.1], r: 0.3 + bright * 0.12, colour: `rgb(255 205 40 / ${Math.round(15 + bright * 60)}%)`, glow: true });
          shapes.push({ s: "ball", at, r: 0.42, colour: bright > 0.03 ? "#fff3b0" : "#d9d7e8" }, { s: "pic", at, size: [0.75, 0.75], emoji: "💡" });
        } else if (item.is === "CircuitSwitch") {
          shapes.push({ s: "box", at, size: [0.9, 0.5], colour: "#ffffff" }, { s: "line", points: [[at[0] - 0.4, at[1]], [at[0] + 0.35, at[1] + (item.on === false ? 0.45 : 0)]], colour: "#14124a", wide: 5 });
        } else shapes.push({ s: "box", at, size: [0.95, 0.45], colour: "#d9b27c", round: true });
        shapes.push({ s: "word", at: [at[0], at[1] - 0.68], text: word(item.id), size: 12 });
        named.push({ id: word(item.id), at, r: 0.5 });
      };
      const [wide, high] = sizeOf(top!);
      const width = Math.max(wide, 4.4);
      const down = high / 2 + 1.5;
      draw(top!, -width / 2, 0, width);
      moving([[width / 2, 0], [width / 2 + 0.5, 0], [width / 2 + 0.5, -down], [-width / 2 - 0.5, -down], [-width / 2 - 0.5, 0], [-width / 2, 0]], top!.amps);
      shapes.push({ s: "box", at: [0, -down], size: [1.5, 0.75], colour: "#2f3cf0", round: true }, { s: "word", at: [0, -down], text: `${number(ofKind(items, "Circuit")[0]?.volts, 9)} volts`, colour: "#ffffff", size: 13 });
      return { from: [-width / 2 - 1, -down - 0.8], to: [width / 2 + 1, high / 2 + 0.4], back: "plain", shapes, named };
    },
  };
}
