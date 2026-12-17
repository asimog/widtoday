import type RapierModule from "@dimforge/rapier3d-compat";
import { number, ofKind, point, shapeOf, within, word, type Item, type Looking, type Measure, type Panel, type Shape, type Solver, type Vec } from "./types";

/** What things are made of: how well they grip, how much they bounce, and how they look. */
export const STUFF = {
  wood: [0.4, 0.3, "#b9834e"], metal: [0.3, 0.2, "#9aa3b5"], rubber: [0.9, 0.8, "#3f4557"], ice: [0.03, 0.1, "#bfe8f5"], stone: [0.6, 0.1, "#8d8a86"], clay: [0.8, 0, "#b5694a"],
  grass: [0.7, 0.2, "#7fae6a"], glass: [0.3, 0.4, "#b9dfe8"], feather: [0.5, 0, "#e9e4f5"], foam: [0.7, 0.3, "#f2c9d8"], wool: [0.7, 0.1, "#d8cfe8"], plastic: [0.3, 0.4, "#6fc3df"], paper: [0.5, 0.1, "#f5f0e2"], skin: [0.7, 0.1, "#e0ac7e"], sand: [0.9, 0, "#e3c98f"],
} as const satisfies Record<string, readonly [number, number, string]>;
export const STUFFS = Object.keys(STUFF) as [keyof typeof STUFF, ...(keyof typeof STUFF)[]];
const stuffOf = (value: unknown): readonly [number, number, string] => STUFF[(word(value) || "wood") as keyof typeof STUFF] ?? STUFF.wood;

const STEP = 1 / 240;
/** A cubic metre of each, in kilograms. */
const AIR = 1.2;
const WATER = 1000;
const LIVE = ["kilograms", "strength", "thickness", "length", "by", "seconds", "level", "charge", "stuff"];

type Moving = {
  id: string; item: Item; body: RapierModule.RigidBody; size: Vec; ball: boolean; volume: number; start: Vec; highest: number; landed: number | null; trail: Vec[]; force: Vec;
  /** For finding one swing: the speed a moment ago, when it last turned round, and whether it has gone back since. */
  swings: { was: number | null; turned: number | null; back: boolean; takes: number | null; moved: number }[];
};

/** Movement, weight, grip, bounce, ropes, springs, air, water, pushes and static. Rapier works out the contacts and the joins. */
export function motion(R: typeof RapierModule, given: Item[]): Solver {
  let items = given;
  let time = 0;
  let steps = 0;
  let spare = 0;
  const wrong: string[] = [];
  const law = (name: string) => ofKind(items, name)[0];
  const gravity = () => number(law("Gravity")?.strength, 9.81);
  const world = new R.World({ x: 0, y: -gravity(), z: 0 });
  world.timestep = STEP;
  const spin = (degrees: number) => ({ x: 0, y: 0, z: Math.sin((degrees * Math.PI) / 360), w: Math.cos((degrees * Math.PI) / 360) });

  const fixed = new Map<string, { body: RapierModule.RigidBody; at: Vec }>();
  const touched = new Set<string>();
  const floor = stuffOf("grass");
  world.createCollider(R.ColliderDesc.cuboid(5000, 5, 50).setTranslation(0, -5, 0).setFriction(floor[0]).setRestitution(floor[1]), world.createRigidBody(R.RigidBodyDesc.fixed()));
  for (const each of ofKind(items, "Surface")) {
    const at = point(each.at);
    const length = within(number(each.length, 4), 0.1, 200);
    const tilt = number(each.tilt, 0);
    const turn = (tilt * Math.PI) / 180;
    const [grip, bounce] = stuffOf(each.stuff);
    // `at` is the left end of its top side, so it lies just under the line that is drawn.
    const body = world.createRigidBody(
      R.RigidBodyDesc.fixed().setTranslation(at[0] + (Math.cos(turn) * length) / 2 + Math.sin(turn) * 0.05, at[1] + (Math.sin(turn) * length) / 2 - Math.cos(turn) * 0.05, 0).setRotation(spin(tilt)),
    );
    world.createCollider(R.ColliderDesc.cuboid(length / 2, 0.05, 5).setFriction(grip).setRestitution(bounce), body);
    fixed.set(word(each.id), { body, at });
  }
  for (const each of ofKind(items, "Pin")) {
    const at = point(each.at);
    fixed.set(word(each.id), { body: world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(at[0], at[1], 0)), at });
  }

  const moving = new Map<string, Moving>();
  for (const each of ofKind(items, "Thing")) {
    const id = word(each.id);
    if (moving.has(id) || fixed.has(id)) wrong.push(`Two things are called "${id}". Give each its own name.`);
    const mass = within(number(each.kilograms, 1), 0.0001, 1e9);
    const ball = word(each.shape) !== "box";
    // With no size given, more of the same stuff takes more room.
    const side = within(Math.cbrt(mass / 500) * 1.2, 0.15, 4);
    const size: Vec = Array.isArray(each.size) ? (point(each.size, [side, side]).map((one) => within(one, 0.02, 400)) as Vec) : [side, side];
    const tall = ball ? size[0] : size[1];
    const under = ofKind(items, "Surface").find((one) => word(one.id) === word(each.on) && word(each.on));
    if (word(each.on) && !under) wrong.push(`"${id}" is on "${word(each.on)}", which isn't a Surface here.`);
    const lean = under ? (number(under.tilt, 0) * Math.PI) / 180 : 0;
    const along = under ? within(number(each.along, number(under.tilt, 0) > 0 ? number(under.length, 4) - size[0] / 2 : size[0] / 2), 0, number(under.length, 4)) : 0;
    // Resting on something, it starts just touching it, whichever way that leans.
    const at = under ? ([point(under.at)[0] + Math.cos(lean) * along - Math.sin(lean) * (tall / 2 + 0.002), point(under.at)[1] + Math.sin(lean) * along + Math.cos(lean) * (tall / 2 + 0.002)] as Vec) : point(each.at, [0, 2]);
    const start: Vec = [at[0], Math.max(at[1], tall / 2)];
    const v = point(each.moving);
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic().enabledTranslations(true, true, false).enabledRotations(false, false, true).setCanSleep(false).setTranslation(start[0], start[1], 0).setRotation(spin(under && !ball ? number(under.tilt, 0) : 0)).setLinvel(v[0], v[1], 0).setCcdEnabled(true),
    );
    const [grip, bounce] = stuffOf(each.stuff);
    const shape = ball ? R.ColliderDesc.ball(size[0] / 2) : R.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[0] / 2);
    world.createCollider(shape.setMass(mass).setFriction(grip).setRestitution(bounce).setRestitutionCombineRule(R.CoefficientCombineRule.Max), body);
    moving.set(id, {
      id, item: each, body, size: ball ? [size[0], size[0]] : size, ball, volume: ball ? (Math.PI / 6) * size[0] ** 3 : size[0] * size[1] * size[0], start, highest: start[1], landed: null, trail: [], force: [0, 0],
      swings: [0, 1].map(() => ({ was: null, turned: null, back: false, takes: null, moved: 0 })),
    });
  }
  if (!moving.size) wrong.push("Nothing in this world can move. Add a Thing.");

  const zero = { x: 0, y: 0, z: 0 };
  const bodyOf = (id: string) => moving.get(id)?.body ?? fixed.get(id)?.body;
  const placeOf = (id: string): Vec | null => {
    const still = fixed.get(id)?.at;
    const now = moving.get(id)?.body.translation();
    return still ?? (now ? [now.x, now.y] : null);
  };
  const joints = new Map<number, RapierModule.ImpulseJoint>();
  function join(each: Item, index: number) {
    let [from, to] = [word(each.from), word(each.to)];
    // Whatever can move is the one that hangs.
    if (!moving.has(to)) [from, to] = [to, from];
    const [a, b] = [bodyOf(from), moving.get(to)?.body];
    const [p, q] = [placeOf(from), placeOf(to)];
    if (!a || !b || !p || !q) return void wrong.push(`Join needs two things that are in this world, and one of them has to be able to move: "${word(each.from)}" and "${word(each.to)}".`);
    const old = joints.get(index);
    if (old) world.removeImpulseJoint(old, true);
    const apart = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6;
    const length = within(number(each.length, apart), 0.05, 500);
    const kind = word(each.kind) || "rope";
    if (kind !== "spring" && Math.abs(apart - length) > 1e-4 && (kind === "rod" || apart > length || !old)) {
      // Hung at its length in the direction it was placed, keeping how fast it goes.
      const next = { x: p[0] + ((q[0] - p[0]) / apart) * length, y: p[1] + ((q[1] - p[1]) / apart) * length, z: 0 };
      b.setTranslation(next, true);
      if (!old) moving.get(to)!.start = [next.x, next.y];
    }
    const now = b.translation();
    // Where it is held, seen from the body that holds it.
    const turn = a.rotation();
    const angle = -2 * Math.atan2(turn.z, turn.w);
    const off: Vec = [p[0] - a.translation().x, p[1] - a.translation().y];
    const hold = { x: off[0] * Math.cos(angle) - off[1] * Math.sin(angle), y: off[0] * Math.sin(angle) + off[1] * Math.cos(angle), z: 0 };
    if (kind === "rod") b.setRotation(spin(0), true);
    const data =
      kind === "spring" ? R.JointData.spring(length, within(number(each.strength, 50), 0.1, 1e6), 0, hold, zero)
      : kind === "rod" ? R.JointData.revolute(hold, { x: p[0] - now.x, y: p[1] - now.y, z: 0 }, { x: 0, y: 0, z: 1 })
      : R.JointData.rope(length, hold, zero);
    joints.set(index, world.createImpulseJoint(data, a, b, true));
  }
  ofKind(items, "Join").forEach(join);
  for (const each of ofKind(items, "Push")) if (!moving.has(word(each.thing))) wrong.push(`Push needs a Thing that is in this world. "${word(each.thing)}" isn't.`);

  const under = (one: Moving, level: number) => {
    const deep = within((level - (one.body.translation().y - one.size[1] / 2)) / one.size[1], 0, 1);
    return one.ball ? deep * deep * (3 - 2 * deep) : deep;
  };

  function push() {
    const air = number(law("Air")?.thickness, 0) * AIR;
    const level = law("Water") ? number(law("Water")!.level, 1) : -Infinity;
    const pushes = ofKind(items, "Push");
    const all = [...moving.values()];
    for (const one of all) {
      const v = one.body.linvel();
      const speed = Math.hypot(v.x, v.y);
      const wet = under(one, level);
      const area = one.ball ? (Math.PI / 4) * one.size[0] ** 2 : one.size[0] * one.size[0];
      // Half of how thick the air is, times how wide the thing is, times speed times speed. Never enough to turn it back.
      const slow = Math.min(0.5 * (air * (1 - wet) + WATER * wet) * (one.ball ? 0.47 : 1.1) * area * speed * speed + wet * WATER * one.volume * speed * 0.8, (one.body.mass() * speed) / STEP / 2);
      let x = speed ? (-slow * v.x) / speed : 0;
      let y = (speed ? (-slow * v.y) / speed : 0) + WATER * gravity() * one.volume * wet;
      for (const each of pushes) {
        if (word(each.thing) !== one.id || time > number(each.seconds, Infinity)) continue;
        const by = point(each.by);
        x += by[0];
        y += by[1];
      }
      const charge = number(one.item.charge, 0);
      if (charge) {
        for (const other of all) {
          const q = number(other.item.charge, 0);
          if (other === one || !q) continue;
          const [p, o] = [one.body.translation(), other.body.translation()];
          const apart = Math.max(Math.hypot(p.x - o.x, p.y - o.y), 0.05);
          // Coulomb's law, with charges in microcoulombs.
          const force = (8.99e-3 * charge * q) / apart ** 2;
          x += (force * (p.x - o.x)) / apart;
          y += (force * (p.y - o.y)) / apart;
        }
      }
      one.force = [x, y];
      one.body.resetForces(true);
      one.body.addForce({ x, y, z: 0 }, true);
    }
  }

  function watch() {
    for (const one of moving.values()) {
      const at = one.body.translation();
      const v = one.body.linvel();
      one.highest = Math.max(one.highest, at.y);
      if (one.landed === null && one.start[1] - one.size[1] / 2 > 0.05 && at.y - one.size[1] / 2 <= 0.02) one.landed = time;
      // One swing is from one end back to the same end, found from when it turns round.
      one.swings.forEach((swing, axis) => {
        const value = axis ? v.y : v.x;
        swing.moved += value * value;
        if (value < -1e-3) swing.back = true;
        if (swing.was !== null && swing.was < 0 && value >= 0 && swing.back) {
          const when = time - (STEP * value) / (value - swing.was || 1);
          if (swing.turned !== null) swing.takes = when - swing.turned;
          swing.turned = when;
          swing.back = false;
        }
        swing.was = value;
      });
      if (steps % 12 === 0) {
        for (const [id, { body }] of fixed) if (body.numColliders() && !touched.has(id)) world.contactPair(one.body.collider(0), body.collider(0), () => void touched.add(id));
        one.trail.push([at.x, at.y]);
        if (one.trail.length > 240) one.trail.shift();
      }
    }
  }

  const shape = shapeOf(items, LIVE);
  return {
    pace: 1, wrong, said: [],
    longest: () => 0.1,
    idle: () => {
      const held = new Set(ofKind(items, "Join").flatMap((each) => [word(each.from), word(each.to)]));
      return ofKind(items, "Surface", "Pin").map((each) => word(each.id)).filter((id) => !touched.has(id) && !held.has(id));
    },
    step(by) {
      spare += by;
      while (spare >= STEP) {
        spare -= STEP;
        push();
        world.step();
        time += STEP;
        steps++;
        watch();
      }
    },
    tune(next) {
      if (shapeOf(next, LIVE) !== shape) return false;
      const before = items;
      items = next;
      world.gravity = { x: 0, y: -gravity(), z: 0 };
      for (const each of ofKind(next, "Thing")) {
        const one = moving.get(word(each.id));
        if (!one) continue;
        one.item = each;
        const collider = one.body.collider(0);
        collider.setMass(within(number(each.kilograms, 1), 0.0001, 1e9));
        one.body.recomputeMassPropertiesFromColliders();
        const [grip, bounce] = stuffOf(each.stuff);
        collider.setFriction(grip);
        collider.setRestitution(bounce);
        for (const swing of one.swings) Object.assign(swing, { turned: null, takes: null, back: false });
      }
      const joins = ofKind(next, "Join");
      ofKind(before, "Join").forEach((was, index) => {
        if (JSON.stringify(was) !== JSON.stringify(joins[index])) join(joins[index]!, index);
      });
      return true;
    },
    read(id, measure: Measure) {
      const one = moving.get(id);
      if (!one) return null;
      const at = one.body.translation();
      const v = one.body.linvel();
      const speed = Math.hypot(v.x, v.y);
      const height = Math.max(0, at.y - one.size[1] / 2);
      switch (measure) {
        case "speed": return speed;
        case "height": return height;
        case "highest point": return Math.max(0, one.highest - one.size[1] / 2);
        case "distance travelled": return Math.abs(at.x - one.start[0]);
        case "time to land": return one.landed;
        case "time for one swing": return (one.swings[0]!.moved >= one.swings[1]!.moved ? one.swings[0]! : one.swings[1]!).takes;
        case "energy of moving": return 0.5 * one.body.mass() * speed * speed;
        case "energy of height": return one.body.mass() * gravity() * height;
        case "how much is under water": return law("Water") ? under(one, number(law("Water")!.level, 1)) * 100 : null;
        default: return null;
      }
    },
    panel(look: Looking): Panel {
      const shapes: Shape[] = [];
      const all = [...moving.values()];
      const spots: Vec[] = [...all.flatMap((one) => [placeOf(one.id)!, one.start]), ...[...fixed.values()].map((one) => one.at)];
      const water = law("Water");
      for (const each of ofKind(items, "Surface")) {
        const at = point(each.at);
        const length = number(each.length, 4);
        const turn = (number(each.tilt, 0) * Math.PI) / 180;
        const end: Vec = [at[0] + Math.cos(turn) * length, at[1] + Math.sin(turn) * length];
        spots.push(end);
        shapes.push({ s: "line", points: [at, end], colour: stuffOf(each.stuff)[2], wide: 8 });
      }
      const size = Math.max(...all.map((one) => Math.max(...one.size)), 0.3);
      const xs = spots.map((each) => each[0]);
      const top = Math.max(...spots.map((each) => each[1]), number(water?.level, 0)) + size;
      const half = Math.max((Math.max(...xs) - Math.min(...xs)) / 2 + size * 1.5, (top * 1.1) / 2, 0.6);
      const middle = (Math.max(...xs) + Math.min(...xs)) / 2;
      const from: Vec = [middle - half, -Math.max(top * 0.08, 0.1)];
      const to: Vec = [middle + half, Math.max(top * 1.08, half)];
      const behind: Shape[] = [{ s: "box", at: [middle, -half * 5], size: [half * 40, half * 10], colour: floor[2] }];
      if (water) behind.push({ s: "box", at: [middle, number(water.level, 1) / 2], size: [half * 40, number(water.level, 1)], colour: "rgb(70 160 215 / 70%)" });
      for (const each of ofKind(items, "Join")) {
        const [p, q] = [placeOf(word(each.from)), placeOf(word(each.to))];
        if (!p || !q) continue;
        if (word(each.kind) !== "spring") {
          shapes.push({ s: "line", points: [p, q], colour: word(each.kind) === "rod" ? "#8d93a8" : "#a9794a", wide: word(each.kind) === "rod" ? 6 : 3 });
          continue;
        }
        const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
        const long = Math.hypot(dx, dy) || 1;
        shapes.push({
          s: "line", colour: "#6d4df2", wide: 3,
          points: Array.from({ length: 25 }, (_, at): Vec => {
            const out = at === 0 || at === 24 ? 0 : (at % 2 ? 1 : -1) * size * 0.28;
            return [p[0] + (dx * at) / 24 - (dy / long) * out, p[1] + (dy * at) / 24 + (dx / long) * out];
          }),
        });
      }
      for (const each of ofKind(items, "Pin")) shapes.push({ s: "ball", at: point(each.at), r: half * 0.018, colour: "#55547a" });
      for (const one of all) {
        const [x, y] = placeOf(one.id)!;
        const turned = one.body.rotation();
        const angle = 2 * Math.atan2(turned.z, turned.w);
        if (look.trails && one.trail.length > 1) shapes.push({ s: "line", points: [...one.trail, [x, y]], colour: "#6d4df2", wide: 2, fade: true });
        const emoji = word(one.item.looks);
        const colour = stuffOf(one.item.stuff)[2];
        // A long box, such as a boat, is drawn as what it really is, with its picture on it.
        const plain = !emoji || one.size[0] / one.size[1] > 1.6 || one.size[1] / one.size[0] > 1.6;
        if (plain) shapes.push(one.ball ? { s: "ball", at: [x, y], r: one.size[0] / 2, colour } : { s: "box", at: [x, y], size: one.size, colour, turn: angle, round: true });
        if (emoji) shapes.push({ s: "pic", at: [x, y], size: plain ? [Math.min(...one.size), Math.min(...one.size)] : one.size, emoji, turn: one.ball ? 0 : angle });
        if (look.forces) {
          const heavy = one.body.mass() * gravity();
          const scale = (half * 0.4) / Math.max(heavy, Math.hypot(...one.force), 1e-9);
          shapes.push({ s: "arrow", from: [x, y], by: [0, -heavy * scale], colour: "#d9487d" });
          if (Math.hypot(...one.force) * scale > half * 0.01) shapes.push({ s: "arrow", from: [x, y], by: [one.force[0] * scale, one.force[1] * scale], colour: "#2f3cf0" });
        }
      }
      return { from, to, back: "air", shapes: [...behind, ...shapes], named: all.map((one) => ({ id: one.id, at: placeOf(one.id)!, r: Math.max(...one.size) / 2 })) };
    },
  };
}
