import { electric } from "./electric";
import { flows } from "./flows";
import { motion } from "./motion";
import { space } from "./space";
import { turning } from "./turning";
import { ofKind, word, type Item, type Looking, type Measure, type Panel, type Solver, type World } from "./types";
import { warmth } from "./warmth";
import { gas, light, ripples } from "./waves";

export * from "./types";

/** Which kinds each law works on. A world may hold more than one, and they all keep the same time. */
const MOVES = ["Thing", "Surface", "Pin", "Join", "Push", "Gravity", "Air", "Water"];
const KINDS = {
  space: ["RealBody", "Thing", "Gravity"], flows: ["Amount", "Flow"], turning: ["Wheel", "Link", "Motor", "Crank"], warmth: ["Warm", "Touch", "Heater", "HeatPump", "Room"],
  electric: ["Circuit"], light: ["Lamp", "Lens", "Mirror", "Clear", "Wall"], ripples: ["Ripples", "Tapper", "Gap"], gas: ["Jar", "Gas"],
};
type Law = "motion" | keyof typeof KINDS;

function lawsIn(items: Item[]): Law[] {
  const has = (...kinds: string[]) => ofKind(items, ...kinds).length > 0;
  const far = has("RealBody") || ofKind(items, "Gravity").some((each) => word(each.kind) === "between things");
  return [
    ...(far ? (["space"] as const) : has("Thing") ? (["motion"] as const) : []),
    ...(has("Wheel", "Motor", "Crank") ? (["turning"] as const) : []), ...(has("Circuit") ? (["electric"] as const) : []), ...(has("Amount", "Flow") ? (["flows"] as const) : []),
    ...(has("Warm", "Heater") ? (["warmth"] as const) : []), ...(has("Lamp", "Lens", "Mirror", "Clear") ? (["light"] as const) : []), ...(has("Ripples", "Tapper") ? (["ripples"] as const) : []), ...(has("Jar", "Gas") ? (["gas"] as const) : []),
  ];
}
/** What joins or moves things by name. While a world is still being written, the thing it names may not be there yet. */
const NAMES: Record<string, string[]> = { Join: ["from", "to"], Flow: ["from", "to"], Link: ["from", "to"], Touch: ["from", "to"], HeatPump: ["from", "to"], Push: ["thing"], Motor: ["wheel"], Crank: ["wheel"], Heater: ["warms"] };
/** Leaves out what can't work yet, so a world runs from its first line and grows as the rest arrives. */
export function usable(items: Item[]): Item[] {
  const there = new Set(items.map((each) => word(each.id)).filter(Boolean));
  const seen = new Set<string>();
  return items.flatMap((each): Item[] => {
    const id = word(each.id);
    if (id && ["Thing", "Surface", "Pin", "Amount", "Wheel", "Warm"].includes(each.is)) {
      if (seen.has(id)) return [];
      seen.add(id);
    }
    const names = (NAMES[each.is] ?? []).map((key) => word(each[key]));
    if (each.is === "Flow" ? names.every((name) => !name) || names.some((name) => name && !there.has(name)) : names.some((name) => !there.has(name))) return [];
    if (each.is === "Flow" && Array.isArray(each.needs)) return [{ ...each, needs: each.needs.filter((name) => there.has(word(name))) }];
    return word(each.on) && each.is === "Thing" && !there.has(word(each.on)) ? [{ ...each, on: null }] : [each];
  });
}
const partOf = (law: Law, items: Item[]) => ofKind(items, ...(law === "motion" ? MOVES : KINDS[law]));

/** The physics engine for things that move. It is loaded once, and only when something needs it. */
let engine: Promise<typeof import("@dimforge/rapier3d-compat").default> | null = null;
const rapier = () => (engine ??= import("@dimforge/rapier3d-compat").then(async ({ default: R }) => (await R.init(), R)));

/** One running world. `now` is the moment real planets start from, so nothing in here asks for the time. */
export class Lab {
  private solvers: { law: Law; solver: Solver }[] = [];
  /** Seconds of the world's own running, at its own pace. */
  ran = 0;
  private world: World;
  private constructor(world: World, private now: Date, private R: typeof import("@dimforge/rapier3d-compat").default | null) {
    this.world = { ...world, items: usable(world.items) };
    this.build();
  }
  static async start(world: World, now: Date) {
    return new Lab(world, now, lawsIn(world.items).includes("motion") ? await rapier() : null);
  }
  private build() {
    this.ran = 0;
    this.solvers = lawsIn(this.world.items).map((law) => {
      const items = partOf(law, this.world.items);
      const solver =
        law === "motion" ? motion(this.R!, items) : law === "space" ? space(items, this.now) : law === "flows" ? flows(items) : law === "turning" ? turning(items) : law === "warmth" ? warmth(items)
        : law === "electric" ? electric(items) : law === "light" ? light(items) : law === "ripples" ? ripples(items) : gas(items);
      return { law, solver };
    });
  }
  get wrong() {
    return this.solvers.length ? this.solvers.flatMap((each) => each.solver.wrong) : ["There is nothing in this world."];
  }
  get said() {
    return this.solvers.flatMap((each) => each.solver.said);
  }
  get idle() {
    return this.solvers.flatMap((each) => each.solver.idle?.() ?? []);
  }
  get laws() {
    return this.solvers.map((each) => each.law);
  }
  restart() {
    this.build();
  }
  /** Takes a changed world. Values that were only slid reach what is running; anything else begins again. */
  async change(given: World): Promise<"tuned" | "again"> {
    const world = { ...given, items: usable(given.items) };
    const same = lawsIn(world.items).join() === this.laws.join();
    this.world = world;
    if (same && this.solvers.every(({ law, solver }) => solver.tune(partOf(law, world.items)))) return "tuned";
    if (lawsIn(world.items).includes("motion")) this.R ??= await rapier();
    this.build();
    return "again";
  }
  /** How much of its time one solver lives through in a real second. */
  paceOf(solver: Solver) {
    const given = this.world.pace;
    return typeof given === "number" && given > 0 && this.solvers[0]?.solver === solver ? given : solver.pace;
  }
  /** Lets this many real seconds go by. It stops early when that would take too long to work out, so a slow phone runs slower, never wrong. */
  run(seconds: number, most = 12_000) {
    this.ran += seconds;
    for (const { solver } of this.solvers) {
      let left = seconds * this.paceOf(solver);
      for (let steps = 0; left > 1e-12 && steps < most; steps++) {
        const by = Math.min(left, solver.longest());
        solver.step(by);
        left -= by;
      }
    }
  }
  read(id: string, measure: Measure): number | null {
    for (const { solver } of this.solvers) {
      const found = solver.read(id, measure);
      if (found !== null && Number.isFinite(found)) return found;
    }
    return null;
  }
  panels(look: Looking): Panel[] {
    return this.solvers.map(({ solver }) => solver.panel(look));
  }
}
