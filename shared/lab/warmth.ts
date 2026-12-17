import { number, ofKind, shapeOf, within, word, type Item, type Panel, type Shape, type Solver, type Vec } from "./types";

/** How much heat a kilogram takes to warm by one degree, and how well heat goes through it. */
export const HEAT_STUFF = { water: [4186, 0.6], ice: [2100, 2.2], air: [1005, 0.03], iron: [450, 80], copper: [385, 400], aluminium: [900, 237], wood: [1700, 0.15], glass: [840, 1], stone: [800, 2.5], oil: [2000, 0.15], chocolate: [1700, 0.2], wool: [1300, 0.04], rubber: [2000, 0.16], plastic: [1500, 0.2], paper: [1400, 0.05], brick: [840, 0.7], food: [3500, 0.5], skin: [3400, 0.4] } as const;
export const HEAT_STUFFS = Object.keys(HEAT_STUFF) as [keyof typeof HEAT_STUFF, ...(keyof typeof HEAT_STUFF)[]];
/** Where each melts, and the heat that takes; where it boils, and the heat that takes. */
const TURNS: Record<string, { melts: number; melting: number; boils?: number; boiling?: number }> = { water: { melts: 0, melting: 334_000, boils: 100, boiling: 2_256_000 }, ice: { melts: 0, melting: 334_000, boils: 100, boiling: 2_256_000 }, chocolate: { melts: 34, melting: 45_000 } };

type Warm = { id: string; looks: string; stuff: keyof typeof HEAT_STUFF; kilograms: number; degrees: number; /** Share that has melted, and share that has boiled away. */ melted: number; gone: number; at: Vec };

/** Heat always goes from the warmer to the cooler, faster the more they differ. Time is in seconds. */
export function warmth(given: Item[]): Solver {
  let items = given;
  let time = 0;
  const wrong: string[] = [];
  const all = new Map<string, Warm>();
  const list = ofKind(items, "Warm");
  list.forEach((each, index) => {
    const stuff = (word(each.stuff) || "water") as keyof typeof HEAT_STUFF;
    const degrees = number(each.degrees, 20);
    const turns = TURNS[stuff];
    const across = Math.min(list.length, list.length === 4 ? 2 : 3);
    all.set(word(each.id), {
      id: word(each.id), looks: word(each.looks), stuff, kilograms: within(number(each.kilograms, 1), 0.001, 1e6), degrees, melted: turns && degrees <= turns.melts && stuff !== "water" ? 0 : turns && degrees < turns.melts ? 0 : 1, gone: 0,
      at: [((index % across) - (across - 1) / 2) * 3, -Math.floor(index / across) * 3.2],
    });
  });
  const touches = () => ofKind(items, "Touch");
  for (const each of touches()) for (const end of [word(each.from), word(each.to)]) if (!all.has(end)) wrong.push(`Touch names "${end}", which isn't something Warm here.`);
  for (const each of ofKind(items, "HeatPump")) for (const end of [word(each.from), word(each.to)]) if (!all.has(end)) wrong.push(`HeatPump names "${end}", which isn't something Warm here.`);
  for (const each of ofKind(items, "Heater")) if (!all.has(word(each.warms))) wrong.push(`Heater names "${word(each.warms)}", which isn't something Warm here.`);
  const room = () => ofKind(items, "Room")[0];

  /** Puts heat in, or takes it out when it is below zero. What melting or boiling doesn't use goes on to warm it. */
  function give(one: Warm, joules: number) {
    const turns = TURNS[one.stuff];
    // Melted ice is water, and warms like it.
    const takes = HEAT_STUFF[one.stuff === "ice" && one.melted >= 1 ? "water" : one.stuff][0];
    const left = Math.max(one.kilograms * (1 - one.gone), 1e-6);
    const to = (degrees: number) => (degrees - one.degrees) * left * takes;
    if (turns && joules > 0 && one.melted < 1 && joules > to(turns.melts)) {
      const spare = joules - to(turns.melts);
      const used = Math.min(spare, (1 - one.melted) * left * turns.melting);
      one.degrees = turns.melts;
      one.melted = used < spare ? 1 : one.melted + used / (left * turns.melting);
      if (used < spare) give(one, spare - used);
      return;
    }
    if (turns && joules < 0 && one.melted > 0 && joules < to(turns.melts)) {
      const spare = joules - to(turns.melts);
      const used = Math.max(spare, -one.melted * left * turns.melting);
      one.degrees = turns.melts;
      one.melted = used > spare ? 0 : one.melted + used / (left * turns.melting);
      if (used > spare) give(one, spare - used);
      return;
    }
    if (turns?.boils !== undefined && joules > to(turns.boils)) {
      one.gone = within(one.gone + (joules - to(turns.boils)) / (one.kilograms * turns.boiling!), 0, 0.999);
      one.degrees = turns.boils;
      return;
    }
    one.degrees += joules / (left * takes);
  }
  const THICK = 0.02;
  /** Watts for each degree between them. Poor carriers, such as wool, hold it back. */
  const carries = (a: Warm, b: Warm, through: unknown) => {
    const wide = 0.06 * Math.cbrt(Math.min(a.kilograms, b.kilograms)) ** 2 + 0.005;
    // Water and oil stir themselves, so they carry heat far better than when they are still.
    const well = (stuff: keyof typeof HEAT_STUFF) => (stuff === "water" || stuff === "oil" ? 8 : (HEAT_STUFF[stuff]?.[1] ?? 1));
    const slowest = Math.min(well(a.stuff), well(b.stuff), word(through) ? (HEAT_STUFF[word(through) as keyof typeof HEAT_STUFF]?.[1] ?? 1) : Infinity);
    return (Math.min(slowest, 40) * wide) / THICK;
  };
  const shape = shapeOf(items, ["degrees", "watts", "kilograms"]);
  const state = (one: Warm) => (!TURNS[one.stuff] ? "" : one.gone > 0.02 ? "boiling away" : one.melted >= 1 ? "liquid" : one.melted > 0 ? "melting" : "solid");

  return {
    pace: 20, wrong, said: [],
    longest: () => 0.25,
    step(by) {
      const gains = new Map<string, number>();
      const gain = (id: string, joules: number) => gains.set(id, (gains.get(id) ?? 0) + joules);
      for (const each of touches()) {
        const [a, b] = [all.get(word(each.from))!, all.get(word(each.to))!];
        const size = (one: Warm) => one.kilograms * HEAT_STUFF[one.stuff][0];
        // Never more than would make the two alike.
        const most = ((a.degrees - b.degrees) * size(a) * size(b)) / (size(a) + size(b)) / 2;
        const flow = within(carries(a, b, each.through) * (a.degrees - b.degrees) * by, -Math.abs(most), Math.abs(most));
        gain(a.id, -flow);
        gain(b.id, flow);
      }
      for (const each of ofKind(items, "Heater")) gain(word(each.warms), number(each.watts, 1000) * by);
      for (const each of ofKind(items, "HeatPump")) {
        // Work can carry heat the wrong way, from the cooler to the warmer, as long as there is any left to take.
        const [from, to] = [all.get(word(each.from))!, all.get(word(each.to))!];
        const watts = from.degrees > -40 ? Math.max(0, number(each.watts, 100)) : 0;
        gain(from.id, -watts * by);
        // What drives the pump ends up as heat too, about a third as much again.
        gain(to.id, watts * 1.33 * by);
      }
      const air = room();
      if (air) for (const one of all.values()) gain(one.id, 10 * 0.06 * Math.cbrt(one.kilograms) ** 2 * 6 * (number(air.degrees, 20) - one.degrees) * by);
      for (const [id, joules] of gains) give(all.get(id)!, joules);
      time += by;
    },
    tune(next) {
      if (shapeOf(next, ["degrees", "watts", "kilograms"]) !== shape) return false;
      const was = new Map(ofKind(items, "Warm").map((each) => [word(each.id), each]));
      // A new starting warmth begins again. A hotter heater or a colder room doesn't.
      if (ofKind(next, "Warm").some((each) => each.degrees !== was.get(word(each.id))?.degrees || each.kilograms !== was.get(word(each.id))?.kilograms)) return false;
      items = next;
      return true;
    },
    read(id, measure) {
      const one = all.get(id);
      return one && measure === "temperature" ? one.degrees : one && measure === "amount" ? one.kilograms * (1 - one.gone) : null;
    },
    panel(): Panel {
      const shapes: Shape[] = [];
      const colour = (degrees: number) => {
        const warm = within((degrees + 10) / 110, 0, 1);
        return `hsl(${Math.round(215 - warm * 205)} 78% ${Math.round(80 - warm * 14)}%)`;
      };
      for (const each of touches()) {
        const [a, b] = [all.get(word(each.from)), all.get(word(each.to))];
        if (!a || !b) continue;
        shapes.push({ s: "line", points: [a.at, b.at], colour: "#b9b6d6", wide: 8 });
        const gap = a.degrees - b.degrees;
        if (Math.abs(gap) < 0.3) continue;
        const [from, to] = gap > 0 ? [a.at, b.at] : [b.at, a.at];
        shapes.push({ s: "dots", r: 0.11, colour: "#e0562f", points: Array.from({ length: 5 }, (_, at): Vec => {
          const along = (at / 5 + (time / 20) * 0.35 * within(Math.abs(gap) / 30, 0.15, 1)) % 1;
          return [from[0] + (to[0] - from[0]) * along, from[1] + (to[1] - from[1]) * along];
        }) });
      }
      for (const each of ofKind(items, "HeatPump")) {
        const [a, b] = [all.get(word(each.from)), all.get(word(each.to))];
        if (!a || !b) continue;
        shapes.push({ s: "line", points: [a.at, b.at], colour: "#2f3cf0", wide: 4, dash: true });
        if (number(each.watts, 100) > 0) shapes.push({ s: "dots", r: 0.13, colour: "#2f3cf0", points: [0, 1, 2].map((at): Vec => {
          const along = (at / 3 + (time / 20) * 0.3) % 1;
          return [a.at[0] + (b.at[0] - a.at[0]) * along, a.at[1] + (b.at[1] - a.at[1]) * along + 0.25];
        }) });
      }
      for (const each of ofKind(items, "Heater")) {
        const one = all.get(word(each.warms));
        if (one && number(each.watts, 1000) > 0) shapes.push({ s: "pic", at: [one.at[0], one.at[1] - 1.3], size: [0.7, 0.7], emoji: "🔥" });
      }
      for (const one of all.values()) {
        shapes.push(
          { s: "box", at: one.at, size: [2, 2], colour: colour(one.degrees), round: true }, { s: "pic", at: [one.at[0], one.at[1] + 0.2], size: [1.1, 1.1], emoji: one.looks },
          { s: "word", at: [one.at[0], one.at[1] - 0.68], text: `${Math.round(one.degrees)}°C${state(one) ? `, ${state(one)}` : ""}`, size: 12 }, { s: "word", at: [one.at[0], one.at[1] + 1.22], text: one.id, size: 13 },
        );
      }
      const spots = [...all.values()].map((one) => one.at);
      const wide = Math.max(...spots.map((at) => Math.abs(at[0])), 0) + 1.5;
      return { from: [-Math.max(wide, 2.4), Math.min(...spots.map((at) => at[1])) - 1.9], to: [Math.max(wide, 2.4), 1.7], back: "plain", shapes, named: [...all.values()].map((one) => ({ id: one.id, at: one.at, r: 1 })) };
    },
  };
}
