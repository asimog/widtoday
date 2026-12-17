import { createParser } from "@openuidev/lang-core";
import { statementsOf } from "./check";
import { specs } from "./libraries";

/** Parts of a world. Bulbs and the like are inside a Circuit, so they are never added on their own. */
const PARTS = new Set(["Thing", "Surface", "Pin", "Join", "Push", "Gravity", "Air", "Water", "RealBody", "Amount", "Flow", "Wheel", "Link", "Motor", "Crank", "Warm", "Touch", "Heater", "HeatPump", "Room", "Circuit", "Lamp", "Lens", "Mirror", "Clear", "Ripples", "Tapper", "Gap", "Jar", "Gas"]);
/** Parts that have a name, and parts that use one. */
const NAMED = new Set(["Thing", "Surface", "Pin", "Amount", "Wheel", "Warm", "Bulb", "Resistor", "CircuitSwitch", "Lamp", "Lens", "Mirror", "Clear", "Tapper", "Gas"]);
const POINTS = new Set(["Join", "Push", "Flow", "Link", "Motor", "Crank", "Touch", "Heater", "HeatPump", "Meter", "Graph", "Thing"]);
const STEERS = new Set(["Dial", "Slider", "Switch", "Choice", "Meter", "Graph", "Guess", "Callout"]);

/** Adds names to the list the root keeps its sliders and meters in, or takes some out of it. */
function inControls(source: string, change: (names: string[]) => string[]) {
  const root = statementsOf(source).find((each) => each.name === "root");
  if (root?.node.k !== "Comp") return source;
  const list = root.node.args[4];
  const now = list?.k === "Arr" ? list.els.flatMap((each) => (each.k === "Ref" ? [each.n] : [])) : [];
  if (list && list.k !== "Null" && (list.k !== "Arr" || now.length !== list.els.length)) return source;
  const next = `[${change(now).join(", ")}]`;
  const text = list?.k === "Arr" ? root.text.replace(/\[[^\]]*\](?=\s*\)\s*$)/, next) : root.text.replace(/(?:,\s*null)?\s*\)\s*$/, `, ${next})`);
  return source.replace(root.text, () => text);
}

/** Puts in what was written and then left out: a law that isn't in the World, or a Meter that isn't on the screen. */
export function mendLab(source: string): string {
  const { schema, root } = specs.discover;
  const left = createParser(schema, root).parse(source).meta.orphaned;
  const named = new Map(statementsOf(source).map((each) => [each.name, each.node]));
  const kind = (name: string) => {
    const node = named.get(name);
    return node?.k === "Comp" ? node.name : "";
  };
  // The short name of a statement, where the name of the thing was meant.
  const called = new Map([...named].flatMap(([name, node]) => (node.k === "Comp" && NAMED.has(node.name) && node.args[0]?.k === "Str" && node.args[0].v !== name ? [[name, node.args[0].v] as const] : [])));
  const real = new Set([...named.values()].flatMap((node) => (node.k === "Comp" && NAMED.has(node.name) && node.args[0]?.k === "Str" ? [node.args[0].v] : [])));
  const parts = left.filter((name) => PARTS.has(kind(name)));
  const steers = left.filter((name) => STEERS.has(kind(name)));
  let mended = source;
  // With two worlds it can't be known which one it belongs in.
  if (parts.length && source.match(/\bWorld\(\[/g)?.length === 1) mended = mended.replace(/\bWorld\(\[/, () => `World([${parts.join(", ")}, `);
  if (steers.length) mended = inControls(mended, (now) => [...now, ...steers]);
  for (const { node, text } of statementsOf(mended)) {
    if (node.k !== "Comp" || !POINTS.has(node.name)) continue;
    const right = text.replace(/"([^"]+)"/g, (whole, name: string) => (!real.has(name) && called.has(name) ? JSON.stringify(called.get(name)) : whole));
    if (right !== text) mended = mended.replace(text, () => right);
  }
  return mended;
}
