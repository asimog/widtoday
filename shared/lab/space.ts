import * as Sky from "astronomy-engine";
import { number, ofKind, point, shapeOf, word, type Item, type Looking, type Panel, type Shape, type Solver, type Vec } from "./types";

const AU = 149_597_870_700;
const DAY = 86_400;
const G = 6.6743e-11;
/** How hard each pulls (its mass times G), how wide it is, and its colour. Where it is comes from Astronomy Engine, for any day. */
const KNOWN: Record<string, { pulls: number; km: number; colour: string; circles?: string }> = {
  Sun: { pulls: 1.32712440018e20, km: 695_700, colour: "#ffd24d" }, Mercury: { pulls: 2.2032e13, km: 2439, colour: "#b9aca0" }, Venus: { pulls: 3.24859e14, km: 6052, colour: "#e8c98f" },
  Earth: { pulls: 3.986004e14, km: 6371, colour: "#5a9ee8" }, Moon: { pulls: 4.9028e12, km: 1737, colour: "#cfd1dd", circles: "Earth" }, Mars: { pulls: 4.282837e13, km: 3390, colour: "#d9764f" },
  Jupiter: { pulls: 1.26686534e17, km: 69_911, colour: "#ddb58a" }, Io: { pulls: 5.9599e12, km: 1822, colour: "#e8d75a", circles: "Jupiter" }, Europa: { pulls: 3.2027e12, km: 1561, colour: "#d9cbb5", circles: "Jupiter" },
  Ganymede: { pulls: 9.8878e12, km: 2634, colour: "#a99c8c", circles: "Jupiter" }, Callisto: { pulls: 7.1793e12, km: 2410, colour: "#857a70", circles: "Jupiter" },
  Saturn: { pulls: 3.7931187e16, km: 58_232, colour: "#ead39c" }, Uranus: { pulls: 5.793939e15, km: 25_362, colour: "#a1d8dc" }, Neptune: { pulls: 6.836529e15, km: 24_622, colour: "#5b78e8" }, Pluto: { pulls: 8.71e11, km: 1188, colour: "#d1b79b" },
};
export const REAL_BODIES = Object.keys(KNOWN) as [string, ...string[]];

type Three = [number, number, number];
type Body = { id: string; pulls: number; r: Three; v: Three; km: number; colour: string; emoji: string; circles: string | null; trail: Vec[]; gone: boolean };
const add = (a: Three, b: Three): Three => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const take = (a: Three, b: Three): Three => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a: Three, by: number): Three => [a[0] * by, a[1] * by, a[2] * by];
const long = (a: Three) => Math.hypot(a[0], a[1], a[2]);

type State = { r: Three; v: Three };
/** Astronomy Engine counts from Earth's tilt. This turns it so that the planets go round on a flat page. */
function flat(found: Sky.StateVector): State {
  const turned = Sky.RotateState(Sky.Rotation_EQJ_ECL(), found);
  return { r: [turned.x * AU, turned.y * AU, turned.z * AU], v: [(turned.vx * AU) / DAY, (turned.vy * AU) / DAY, (turned.vz * AU) / DAY] };
}
const both = (a: State, b: State): State => ({ r: add(a.r, b.r), v: add(a.v, b.v) });
function realState(name: string, when: Sky.AstroTime): State {
  if (name === "Moon") return both(flat(Sky.BaryState(Sky.Body.Earth, when)), flat(Sky.GeoMoonState(when)));
  if (KNOWN[name]!.circles === "Jupiter") return both(flat(Sky.BaryState(Sky.Body.Jupiter, when)), flat(Sky.JupiterMoons(when)[name.toLowerCase() as "io" | "europa" | "ganymede" | "callisto"]));
  return flat(Sky.BaryState(Sky.Body[name as keyof typeof Sky.Body], when));
}

/** Everything pulls on everything else. Time is in days. */
export function space(given: Item[], now: Date): Solver {
  const wrong: string[] = [];
  const said: string[] = [];
  const when = new Sky.AstroTime(now);
  const bodies: Body[] = [];
  const real = ofKind(given, "RealBody");
  const has = (name: string) => real.some((each) => word(each.name) === name);
  const pullsOf = (each: Item) => KNOWN[word(each.name)]!.pulls * Math.max(0, number(each.weight_times, 1));
  for (const each of real) {
    const name = word(each.name);
    const known = KNOWN[name];
    if (!known) {
      wrong.push(`There is no real body called "${name}" here. There are: ${REAL_BODIES.join(", ")}.`);
      continue;
    }
    let { r, v } = realState(name, when);
    const home = known.circles && has(known.circles) ? known.circles : name !== "Sun" && has("Sun") ? "Sun" : null;
    const far = Math.max(0.01, number(each.distance_times, 1));
    if (home && far !== 1) {
      // Moved along the same line, at the speed that keeps it circling there.
      const from = realState(home, when);
      r = add(from.r, times(take(r, from.r), far));
      v = add(from.v, times(take(v, from.v), 1 / Math.sqrt(far)));
    }
    bodies.push({ id: name, pulls: pullsOf(each), r, v, km: known.km, colour: known.colour, emoji: "", circles: home, trail: [], gone: false });
  }
  const heaviest = () => bodies.filter((each) => !each.gone).reduce<Body | null>((most, each) => (!most || each.pulls > most.pulls ? each : most), null);
  // Everything is counted from the heaviest, so Earth and its Moon alone stay in the middle.
  const middle = heaviest();
  if (middle) {
    const { r, v } = { ...middle };
    for (const each of bodies) Object.assign(each, { r: take(each.r, r), v: take(each.v, v) });
  }
  for (const each of ofKind(given, "Thing")) {
    const [at, v] = [point(each.at), point(each.moving)];
    bodies.push({ id: word(each.id), pulls: G * number(each.kilograms, 1), r: [at[0] * 1e9, at[1] * 1e9, 0], v: [v[0] * 1000, v[1] * 1000, 0], km: Array.isArray(each.size) ? point(each.size)[0] / 2 : 1000, colour: "#f2b134", emoji: word(each.looks), circles: null, trail: [], gone: false });
  }
  if (bodies.length < 2) wrong.push("Gravity between things needs at least two of them.");
  // The whole family drifts nowhere, so the picture holds still.
  const total = bodies.reduce((sum, each) => sum + each.pulls, 0) || 1;
  const drift = bodies.reduce<Three>((sum, each) => add(sum, times(each.v, each.pulls / total)), [0, 0, 0]);
  for (const each of bodies) each.v = take(each.v, drift);

  const homeOf = (one: Body) => {
    const most = heaviest();
    return bodies.find((each) => each.id === one.circles && !each.gone) ?? (most === one ? null : most);
  };
  /** The path it is on now: how far, how fast, and how long once round takes, or null when it never comes back. */
  const orbit = (one: Body) => {
    const home = homeOf(one);
    if (!home) return null;
    const [far, fast] = [long(take(one.r, home.r)), long(take(one.v, home.v))];
    const pull = home.pulls + one.pulls;
    const wide = 1 / (2 / far - (fast * fast) / pull);
    return { far, fast, days: wide > 0 ? (2 * Math.PI * Math.sqrt(wide ** 3 / pull)) / DAY : null };
  };
  const periods = () => bodies.filter((each) => !each.gone).flatMap((each) => orbit(each)?.days ?? []);
  const slowest = Math.max(...periods(), 1);
  const widest = Math.max(...bodies.map((each) => long(each.r)), 1e6);
  let shortest = Math.min(...periods(), 4000);
  let age = 0;
  let since = 0;
  const pull = () =>
    bodies.map((one): Three => {
      let sum: Three = [0, 0, 0];
      if (one.gone) return sum;
      for (const other of bodies) {
        if (other === one || other.gone || !other.pulls) continue;
        const apart = take(other.r, one.r);
        sum = add(sum, times(apart, other.pulls / (long(apart) || 1) ** 3));
      }
      return sum;
    });
  let pulling = pull();
  const shape = shapeOf(given, ["weight_times"]);

  return {
    wrong, said,
    // The slowest takes about half a minute, unless something close in would then be a blur.
    pace: Math.min(slowest / 24, shortest / 2.5),
    longest: () => Math.max(shortest / 240, 1e-4),
    step(by) {
      const h = by * DAY;
      bodies.forEach((each, index) => {
        each.v = add(each.v, times(pulling[index]!, h / 2));
        each.r = add(each.r, times(each.v, h));
      });
      pulling = pull();
      bodies.forEach((each, index) => void (each.v = add(each.v, times(pulling[index]!, h / 2))));
      age += by;
      since += by;
      for (const one of bodies) {
        for (const other of bodies) {
          if (one === other || one.gone || other.gone || one.pulls > other.pulls || long(take(one.r, other.r)) > (one.km + other.km) * 1000) continue;
          const all = one.pulls + other.pulls || 1;
          other.v = add(times(other.v, other.pulls / all), times(one.v, one.pulls / all));
          other.pulls = all;
          one.gone = true;
          said.push(`${one.id} fell into ${other.id}.`);
        }
      }
      if (since > shortest / 60) {
        since = 0;
        shortest = Math.min(...periods(), 4000);
        for (const each of bodies) {
          if (each.gone) continue;
          each.trail.push([each.r[0], each.r[1]]);
          if (each.trail.length > 600) each.trail.shift();
        }
      }
    },
    tune(next) {
      if (shapeOf(next, ["weight_times"]) !== shape) return false;
      for (const each of ofKind(next, "RealBody")) {
        const one = bodies.find((body) => body.id === word(each.name));
        if (one) one.pulls = pullsOf(each);
      }
      pulling = pull();
      return true;
    },
    read(id, measure) {
      const one = bodies.find((each) => each.id === id);
      const path = one && !one.gone ? orbit(one) : null;
      if (!path) return null;
      if (measure === "orbit time") return path.days;
      if (measure === "distance from what it circles") return path.far / 1e9;
      if (measure === "orbit speed") return path.fast / 1000;
      return measure === "speed" ? path.fast : null;
    },
    panel(look: Looking): Panel {
      const alive = bodies.filter((each) => !each.gone);
      const far = widest * 1.14;
      const shapes: Shape[] = [];
      // Drawn far larger than they are, or none of them could be seen.
      const size = (km: number) => far * Math.min(0.075, Math.max(0.014, 0.0068 * Math.log10(km / 300 + 1) ** 2.4));
      if (look.trails) for (const each of alive) if (each.trail.length > 1) shapes.push({ s: "line", points: each.trail, colour: each.colour, wide: 1.5, fade: true });
      for (const each of alive) {
        const at: Vec = [each.r[0], each.r[1]];
        const r = size(each.km);
        shapes.push(each.emoji ? { s: "pic", at, size: [r * 3, r * 3], emoji: each.emoji } : { s: "ball", at, r, colour: each.colour, glow: each.id === "Sun" });
        // Those bunched up in the middle would write over each other.
        if (long(each.r) > widest * 0.09 || each === heaviest() || alive.length < 5) shapes.push({ s: "word", at: [at[0], at[1] - r - far * 0.035], text: each.id, colour: "#e8e6ff", size: 12 });
      }
      shapes.push({ s: "word", at: [0, far * 0.93], text: age < 730 ? `${Math.round(age)} days` : `${(age / 365.25).toFixed(1)} years`, colour: "#bdbaf0", size: 13 });
      return { from: [-far, -far], to: [far, far], back: "space", shapes, named: alive.map((each) => ({ id: each.id, at: [each.r[0], each.r[1]], r: size(each.km) })) };
    },
  };
}
