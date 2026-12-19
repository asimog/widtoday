import type { Feeling, Look, PoseName } from "@/shared/looks";
import {
  ADULT_BODY, ADULT_HEAD, assemble, blouse, build, CANON, CHILD_BODY, CHILD_HEAD, coatBody, contrapposto, dimsFromCanon, hairCap, neckline,
  planWalk, reach, rigFor, shorts, SIDES, sleeve, softSleeve, stand, trouserLeg, walkAt,
  type Camera, type CanonRow, type Ell, type FigureSpec, type Mark, type Part, type Pose, type Scene, type V3,
} from "@/vendor/anidoodle/anidoodle.mjs";

/**
 * A cast with no limit: anyone can be drawn from their age, hair, clothes and colours. The bones,
 * faces and drawing styles come from anidoodle. The same look always gives the same person.
 */
/** A storybook grown-up: the head is a little large, so a face can be read on a phone. */
function grownUp(heads: number): CanonRow {
  const real = CANON.adult;
  const k = (heads - 1.02) / (real.heads - 1.02);
  const down = Object.fromEntries(
    (["root", "hip", "knee", "ankle", "lumbar", "chest", "neckBase", "shoulder", "upperArm", "forearm", "hand", "foot", "heel"] as const).map((key) => [key, real[key] * k]),
  );
  return { ...real, ...down, id: `storybook-${heads}`, stylised: true, heads, pivot: real.neckBase * k + 0.48, hipX: real.hipX * 0.94, shoulderX: real.shoulderX * 1.04 };
}
const BUILD: Record<Look["age"], { canon: CanonRow; height: number; child: boolean }> = {
  child: { canon: CANON.storybookChild, height: 1.18, child: true },
  teen: { canon: grownUp(5.9), height: 1.52, child: false },
  adult: { canon: grownUp(6.2), height: 1.68, child: false },
  elder: { canon: grownUp(5.9), height: 1.58, child: false },
};

const spec = ({ age }: Look): FigureSpec => {
  const { canon, height, child } = BUILD[age];
  return {
    canon, height, body: child ? CHILD_BODY : ADULT_BODY, head: child ? CHILD_HEAD : ADULT_HEAD,
    roles: { skin: "skin", torso: "top", hips: "bottom", upperArm: "top", foot: "shoes" },
    inflate: { torso: 0.03, hips: 0.04, foot: 0.05 },
  };
};

const FACES: Record<Feeling, Record<string, number>> = {
  happy: { smile: 0.9, cheek: 0.6, lidLower: 0.2, browRaise: 0.25 },
  sad: { smile: -0.7, browSad: 0.9, lidUpper: 0.25, lookY: -0.4 },
  surprised: { browRaise: 1, mouthOpen: 0.6, mouthWide: -0.5 },
  worried: { browSad: 0.7, smile: -0.25, lookX: 0.4 },
  cross: { browFurrow: 1, smile: -0.5, lidUpper: 0.2 },
  calm: { smile: 0.35, cheek: 0.15 },
  // Looking away and up, with the brows pulled in: a person working something out.
  thinking: { browRaise: 0.2, browFurrow: 0.45, lookX: 0.55, lookY: -0.35, smile: -0.15, lidUpper: 0.14 },
  // Almost closed eyes and a small, easy mouth.
  sleepy: { lidUpper: 0.78, lidLower: 0.15, smile: 0.2, browRaise: 0.05, lookY: 0.15, mouthWide: -0.25 },
};

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const turned = (yaw: number) => (v: V3): V3 => {
  const [c, s] = [Math.cos(radians(yaw)), Math.sin(radians(yaw))];
  return [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]];
};

function poseOf(figure: FigureSpec, name: PoseName, feeling: Feeling, yaw: number): Pose {
  const dims = dimsFromCanon(figure.canon, figure.height);
  const T = turned(yaw);
  const base = (joints: Record<string, number> = {}): Pose => ({
    root: [0, dims.root, 0], yaw, plant: true, expression: FACES[feeling], hands: { L: "relaxed", R: "relaxed" },
    joints: { shoulderRaiseL: 9, shoulderRaiseR: 9, shoulderSwingL: 18, shoulderSwingR: 18, elbowL: 14, elbowR: 14, ...joints },
  });
  const apart = dims.hh * 0.32;
  switch (name) {
    case "wave":
      return { ...base({ shoulderRaiseR: 128, shoulderSwingR: 20, shoulderTwistR: 30, elbowR: 62, pronationR: 25, headTilt: -8, spineSide: -4, clavLiftR: 12 }), hands: { L: "relaxed", R: "wave" } };
    case "cheer":
      return {
        ...base({ shoulderRaiseR: 140, shoulderRaiseL: 140, shoulderSwingR: 25, shoulderSwingL: 25, elbowR: 28, elbowL: 28, clavLiftR: 16, clavLiftL: 16, spineBend: -5, headNod: -8 }),
        hands: { L: "open", R: "open" },
      };
    case "walk": {
      const plan = planWalk({ t0: 0, s0: 0, step: figure.height * 0.3, cycle: 30, n: 8, first: "L", lateral: dims.hh * 0.22 });
      const dir: V3 = [Math.sin(radians(yaw)), 0, Math.cos(radians(yaw))];
      return walkAt(dims, plan, 60, base(), { origin: [-dir[0] * plan.rootS(60), 0, -dir[2] * plan.rootS(60)], dir }).pose;
    }
    case "reach": {
      const pose = base({ shoulderRaiseR: 70, shoulderSwingR: 60, elbowR: 20, spineTwist: 8 });
      return { ...reach(dims, pose, "R", T([-dims.hh * 1.9, dims.root + dims.hh * 1.1, dims.hh * 1.2])), hands: { L: "relaxed", R: "point" } };
    }
    case "crouch": {
      let pose: Pose = { ...base({ spineBend: 20, headNod: -8, toeL: 34, toeR: 34 }), root: T([0, figure.height * 0.28, -0.02]), plant: false };
      pose = stand(dims, pose, { L: T([apart, dims.ankleH + 0.05, 0.1]), R: T([-apart, dims.ankleH + 0.05, 0.06]) }, null, { L: -34, R: -34 }, 4);
      return pose;
    }
    case "think": {
      const pose = base({ ...contrapposto("L", 0.6), headTilt: 8, shoulderRaiseR: 30, shoulderSwingR: 70, elbowR: 130 });
      const chin = rigFor(figure, { ...pose, plant: false }).head.p;
      return { ...reach(dims, pose, "R", [chin[0] + T([-0.04, 0, dims.hh * 0.5])[0], chin[1] - dims.hh * 0.12, chin[2] + T([-0.04, 0, dims.hh * 0.5])[2]]), hands: { L: "relaxed", R: "fist" } };
    }
    case "sit": {
      // Hips low and feet well out in front, so the legs fold like someone on a low seat.
      const low: Pose = { ...base({ spineBend: -3, headNod: 2, toeL: 6, toeR: 6 }), root: T([0, figure.height * 0.26, 0.04]), plant: false };
      return stand(dims, low, { L: T([apart * 0.78, dims.ankleH + 0.02, 0.8]), R: T([-apart * 0.78, dims.ankleH + 0.02, 0.7]) }, null, { L: -6, R: -6 }, 6, 0);
    }
    case "kneel": {
      // One foot planted in front, the other tucked behind with the toes down: a knee rests near the floor.
      const low: Pose = { ...base({ spineBend: 5, headNod: -3, toeR: 50 }), root: T([0, figure.height * 0.3, 0]), plant: false };
      return stand(dims, low, { L: T([apart, dims.ankleH, 0.44]), R: T([-apart * 0.88, dims.ankleH, -0.36]) }, null, { L: 2, R: -44 }, 6, 0);
    }
    default:
      return base(contrapposto("L", 0.5));
  }
}

/** Hair as soft volumes around the head. Numbers are in head heights from the chin. */
const VOLUMES: Record<Look["hair"], { cap: { front?: number; side?: number; back?: number; lift?: number; sideburn?: number }; volume: Ell[] } | null> = {
  short: { cap: { front: 0.84, side: 0.58, back: 0.3, lift: 0.045, sideburn: 0.1 }, volume: [{ c: [0, 0.96, 0.12], r: [0.34, 0.1, 0.26] }] },
  bob: { cap: { front: 0.82, side: 0.3, back: 0.06, lift: 0.06 }, volume: [{ c: [0.4, 0.34, -0.24], r: [0.09, 0.32, 0.16] }, { c: [-0.4, 0.34, -0.24], r: [0.09, 0.32, 0.16] }] },
  long: {
    cap: { front: 0.84, side: 0.3, back: 0, lift: 0.05 },
    volume: [{ c: [0.42, 0.1, -0.25], r: [0.09, 0.52, 0.16] }, { c: [-0.42, 0.1, -0.25], r: [0.09, 0.52, 0.16] }],
  },
  bun: { cap: { front: 0.8, side: 0.46, back: 0.22, lift: 0.03 }, volume: [{ c: [0, 1.06, -0.22], r: [0.18, 0.16, 0.18] }] },
  curly: {
    cap: { front: 0.78, side: 0.3, back: 0.14, lift: 0.1 },
    volume: [[0, 1.02, 0.08], [0.26, 0.96, 0], [-0.26, 0.96, 0], [0.4, 0.74, -0.06], [-0.4, 0.74, -0.06], [0.42, 0.5, -0.1], [-0.42, 0.5, -0.1]].map((c) => ({ c: c as V3, r: [0.19, 0.17, 0.2] })),
  },
  bald: null,
};

function glasses(head: { hh: number; M: (q: V3) => V3 }, cam: Camera, eyeLine: number, toScreen: (cam: Camera, at: V3) => { x: number; y: number; s: number }): Part {
  const marks: Mark[] = [];
  const at = (x: number, y: number, z: number) => toScreen(cam, head.M([x, y, z]));
  const size = at(0, eyeLine, 0.4).s * head.hh;
  for (const side of [-1, 1]) {
    const ring = Array.from({ length: 21 }, (_, step) => {
      const turn = (step / 20) * Math.PI * 2;
      const point = at(side * 0.17 + Math.cos(turn) * 0.125, eyeLine + Math.sin(turn) * 0.12, 0.45 - Math.abs(side * 0.17 + Math.cos(turn) * 0.125) * 0.22);
      return [point.x, point.y] as [number, number];
    });
    marks.push({ kind: "line", pts: ring, role: "glasses", w: Math.max(1.4, size * 0.028), closed: true });
  }
  const [left, right] = [at(-0.05, eyeLine + 0.02, 0.46), at(0.05, eyeLine + 0.02, 0.46)];
  marks.push({ kind: "line", pts: [[left.x, left.y], [right.x, right.y]], role: "glasses", w: Math.max(1.4, size * 0.028) });
  return { id: "glasses", role: "glasses", depth: -1, polys: [], size: 1, marks, over: ["head", "hair"] };
}

/** Somebody in a pose, ready for any drawing style. `cam` decides where they stand and how big they are. */
export function person(look: Look, { pose = "stand", feeling = "calm", yaw = -18 }: { pose?: PoseName; feeling?: Feeling; yaw?: number }, cam: Camera, toScreen: (cam: Camera, at: V3) => { x: number; y: number; s: number }): Scene {
  const figure = spec(look);
  const posed = poseOf(figure, pose, feeling, yaw);
  const built = build(figure, posed, cam);
  const { rig } = built;
  const body = figure.body;
  const torso = built.parts.find((part) => part.id === "torso");
  for (const side of SIDES) built.parts.push(softSleeve(rig, body, side, { role: "top", len: look.age === "elder" ? 0.9 : 0.5, ease: 0.04 }));
  if (look.age === "elder") for (const side of SIDES) built.parts.push({ ...sleeve(rig, body, side, { role: "top", to: 1.8, inflate: 0.03, flare: 0.02 }), id: `long${side}` });
  if (look.clothes === "dress") {
    built.parts.push(coatBody(rig, body, { role: "top", inflate: 0.05, hemBelowHip: 1.0, hemFlare: 0.12 }));
  } else {
    const tucked = blouse(rig, { role: "top", ease: 0.03 });
    if (torso) {
      torso.groups.push({ blobs: [tucked.ring], mode: "each" });
      torso.marksFn = tucked.marksFn;
    }
    built.parts.push(shorts(rig, body, { role: "bottom", ease: 0.04 }));
    for (const side of SIDES) {
      built.parts.push(trouserLeg(rig, body, side, look.clothes === "shorts" ? { role: "bottom", to: 0.8, inflate: 0.05, flare: 0.03 } : { role: "bottom", to: 1.86, inflate: 0.045, flare: 0.03 }));
    }
  }
  const face = { line: "line", pupil: "pupil", white: "white", blush: "blush", brow: look.hair === "bald" ? "line" : "hair", mouth: "mouth", lip: "lip" };
  return assemble(cam, built, posed, face, { who: look.age }, () => {
    const extra: Part[] = [];
    const hair = VOLUMES[look.hair];
    if (hair) extra.push(hairCap(built.head, "hair", { ...hair.cap, front: (hair.cap.front ?? 0.8) + (look.age === "child" ? 0.06 : 0), volume: hair.volume }));
    const neck = look.clothes === "dress" ? null : neckline(rig, cam, { skin: "skin", spec: body, ease: 0.025 });
    if (neck) extra.push(neck);
    if (look.glasses) extra.push(glasses(built.head, cam, figure.canon.eyeLine, toScreen));
    return extra;
  });
}

/** What each part of a person is coloured. Every drawing style makes its own version of these. */
export const coloursOf = (look: Look): Record<string, string> => ({
  skin: look.skin, hair: look.hair === "bald" ? look.skin : look.hairColour, top: look.top, bottom: look.bottom, shoes: look.shoes,
  glasses: "#3a3350", pupil: "#352b33", white: "#fffaf3", blush: "#ec8f8a", mouth: "#8c3b3b", lip: "#d27a76", nail: "#f6dccb",
});

const SKINS = ["#f7d5bb", "#eec2a0", "#dba57c", "#c48a60", "#a06a44", "#7a4c31"];
const HAIRS = ["#2b2024", "#4a3026", "#7b4630", "#a8693a", "#d9a44e"];
const TOPS = ["#e8604c", "#f2b134", "#2f9e8f", "#4a6fd8", "#8a5cd1", "#e57ba0", "#5aa84f", "#f7f0e2"];
const BOTTOMS = ["#33406f", "#6a4b3a", "#4d6b57", "#7a3f55", "#8c8fa3"];
const GREY = ["#d9d6d2", "#b9b5b3", "#efece6"];

/** Someone made up from a name, for a person nobody has described. The same name is always the same person. */
export function lookFrom(name: string, pick: (seed: string) => { whole: (from: number, to: number) => number; chance: (share: number) => boolean }, age: Look["age"] = "adult"): Look {
  const random = pick(`person ${name.trim().toLowerCase()}`);
  const one = <T,>(list: readonly T[]) => list[random.whole(0, list.length - 1)]!;
  const dark = random.whole(0, SKINS.length - 1);
  return {
    age,
    skin: SKINS[dark]!,
    hair: one(age === "elder" ? (["short", "bun", "bald", "bob"] as const) : (["short", "bob", "long", "bun", "curly"] as const)),
    // Fair hair and dark skin are left for someone to choose, not guessed.
    hairColour: age === "elder" ? one(GREY) : HAIRS[random.whole(0, dark > 2 ? 1 : HAIRS.length - 1)]!,
    clothes: one(["trousers", "trousers", "dress", "shorts"] as const),
    top: one(TOPS),
    bottom: one(BOTTOMS),
    shoes: one(["#5a4636", "#f2efe8", "#4ea79d", "#b54a3c"]),
    glasses: random.chance(age === "elder" ? 0.7 : 0.25),
  };
}

/**
 * How someone looks in one picture. The family's own description wins, and the story decides their
 * age: in a story about Grandad as a boy, he is a boy with the same face and colours.
 */
export function lookIn(known: Record<string, Look>, name: string, pick: Parameters<typeof lookFrom>[1], age?: Look["age"]): Look {
  const mine = known[name.trim().toLowerCase()];
  if (!mine) return lookFrom(name, pick, age);
  if (!age || age === mine.age) return mine;
  if (mine.age === "elder") return { ...mine, age, hair: mine.hair === "bald" ? "short" : mine.hair, hairColour: lookFrom(name, pick, "adult").hairColour, glasses: false };
  return { ...mine, age, ...(age === "elder" ? { hairColour: lookFrom(name, pick, "elder").hairColour } : {}) };
}
