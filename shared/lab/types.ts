/**
 * The science simulator. A world holds things and laws; each law that has something to act on is
 * worked out by its own solver, and all of them share one clock. Nothing here draws, fetches or asks
 * the time, so the same world runs in a browser and on the server, and always the same way.
 */
export type Vec = [number, number];
/** One thing or law, as a program wrote it. */
export type Item = { is: string } & Record<string, unknown>;
export type World = { items: Item[]; pace?: number | null };

/** What a solver would like drawn, in its own units. A painter turns it into pixels. */
export type Shape =
  | { s: "ball"; at: Vec; r: number; colour: string; glow?: boolean }
  | { s: "pic"; at: Vec; size: Vec; emoji: string; turn?: number }
  | { s: "box"; at: Vec; size: Vec; colour: string; turn?: number; round?: boolean }
  | { s: "line"; points: Vec[]; colour: string; wide?: number; dash?: boolean; fade?: boolean }
  | { s: "area"; points: Vec[]; colour: string }
  | { s: "arrow"; from: Vec; by: Vec; colour: string }
  | { s: "word"; at: Vec; text: string; colour?: string; size?: number }
  | { s: "wheel"; at: Vec; r: number; teeth: number; turn: number; colour: string }
  /** Many small things at once. */
  | { s: "dots"; points: Vec[]; r: number; colour: string }
  /** Heights on a grid, such as water with ripples on it. */
  | { s: "field"; across: number; down: number; values: Float32Array; from: Vec; to: Vec };
export type Panel = {
  from: Vec; to: Vec; back: "air" | "space" | "plain" | "dark"; shapes: Shape[];
  /** Things someone can press to learn about. */
  named: { id: string; at: Vec; r: number }[];
};
export type Looking = { forces: boolean; trails: boolean };

export interface Solver {
  /** In the solver's own unit of time, a step no longer than `longest`. */
  step(by: number): void;
  longest(): number;
  /** How much of its time passes in one real second, unless the world says. */
  pace: number;
  read(id: string, measure: Measure): number | null;
  panel(look: Looking): Panel;
  /** Takes new values while it runs. False when it has to begin again. */
  tune(items: Item[]): boolean;
  /** What happened that someone should be told, such as two planets meeting. */
  said: string[];
  /** Why this world can't work. Found as it is built. */
  wrong: string[];
  /** What has had no part in anything so far, such as a ramp that nothing has touched. */
  idle?(): string[];
}

/** What a Meter can measure, and its unit. An empty unit is the amount's own. */
export const MEASURES = {
  speed: "m/s", height: "m", "highest point": "m", "distance travelled": "m", "time to land": "s", "time for one swing": "s", "energy of moving": "J", "energy of height": "J", "how much is under water": "%",
  "orbit time": "days", "distance from what it circles": "million km", "orbit speed": "km/s",
  amount: "", "how fast it changes": "", "turns a minute": "", "turning strength": "times the motor", temperature: "°C", brightness: "watts", current: "amps",
  "where its light meets": "cm", "wave length": "cm", pressure: "% of the start",
} as const;
export type Measure = keyof typeof MEASURES;
export const MEASURE_NAMES = Object.keys(MEASURES) as [Measure, ...Measure[]];

export const number = (value: unknown, otherwise: number) => (typeof value === "number" && Number.isFinite(value) ? value : otherwise);
export const word = (value: unknown) => (value === null || value === undefined ? "" : String(value));
export const point = (value: unknown, otherwise: Vec = [0, 0]): Vec => (Array.isArray(value) && value.length > 1 ? [number(value[0], otherwise[0]), number(value[1], otherwise[1])] : otherwise);
export const within = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));
export const ofKind = (items: Item[], ...kinds: string[]) => items.filter((each) => kinds.includes(each.is));
/** Everything about the items except the values someone can slide. The same shape can be tuned; a new one begins again. */
export const shapeOf = (items: Item[], live: string[]) => JSON.stringify(items.map((each) => Object.entries(each).filter(([key, value]) => !live.includes(key) && value !== null && value !== undefined)));
