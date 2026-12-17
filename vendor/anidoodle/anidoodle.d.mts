/** The parts of anidoodle we use, described by hand. */
export type P = [number, number];
export type V3 = [number, number, number];
export type Camera = { readonly eye: V3 };
export type Frame = { readonly p: V3 };
export type Side = "L" | "R";
export type Mark =
  | { kind: "line"; pts: P[]; role: string; w: number; closed?: boolean; alpha?: number }
  | { kind: "fill"; pts: P[]; role: string; alpha?: number; line?: number }
  | { kind: "dot"; at: P; rx: number; ry: number; rot: number; role: string; alpha?: number };
export type Part = {
  id: string; role: string; depth: number; polys: P[][]; size: number; marks: Mark[];
  outline?: boolean; fill?: boolean; over?: string[]; clipTo?: string; keepLine?: (p: P) => boolean;
  seams?: { at: P; r: number; with: string }[];
};
export type Scene = { parts: Part[]; light: P; ground: { y: number; shadow: P[] } | null; px: number; meta: Record<string, string | number> };
export type Pose = {
  root: V3; yaw: number; joints: Record<string, number>; expression: Record<string, number>;
  hands?: { L?: string | Record<string, number>; R?: string | Record<string, number> }; plant?: boolean;
};
export type CanonRow = {
  id: string; label: string; age: number; stylised: boolean; note: string; heads: number; eyeLine: number; root: number; hip: number; knee: number;
  ankle: number; lumbar: number; chest: number; neckBase: number; pivot: number; shoulder: number; hipX: number; shoulderX: number;
  upperArm: number; forearm: number; hand: number; foot: number; heel: number; build: number;
};
export type Ell = { c: V3; r: V3 };
export type HeadSpec = { readonly skull: Ell[]; readonly freckles?: P[] };
export type BodySpec = { readonly torso: unknown[] };
export type Dims = { readonly root: number; readonly hh: number; readonly ankleH: number };
export type Rig = { readonly dims: Dims; readonly head: Frame; readonly chest: Frame; readonly joints: Record<string, V3> };
export type HeadCtx = { readonly hh: number; readonly M: (q: V3) => V3 };
export type BlobPart = { id: string; role: string; groups: { blobs: unknown[]; mode: "chain" | "hull" | "each" }[]; marksFn?: (cam: Camera) => Mark[] };
export type FigureSpec = {
  canon: CanonRow; height: number; body: BodySpec; head: HeadSpec; roles?: Record<string, string>; inflate?: Record<string, number>;
};
export type Built = { rig: Rig; dims: Dims; head: HeadCtx; parts: BlobPart[] };
export type Canvas2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Layer = { canvas: OffscreenCanvas | HTMLCanvasElement; ctx: Canvas2D };
export type Env = { W: number; H: number; scale: number; cache: Map<string, unknown>; canvas: (w: number, h: number) => Layer };
export type Medium = { readonly nib: number };
export class Gfx {
  constructor(main: Canvas2D, env: Env, frame: number, medium: Medium);
  cur: Canvas2D;
  group(name: string, draw: () => void): void;
  wash(pts: P[], colour: string, options: { alpha?: number; seed?: number }): void;
  fill(pts: P[], colour: string, alpha?: number): void;
  touch(x0: number, y0: number, x1: number, y1: number): void;
  paper(group: string, amount: number): void;
}
export const PENCIL: Medium;
export function rng(seed: number): () => number;
export function camera(eye: V3, target: V3, f: number, cx: number, cy: number): Camera;
export function project(camera: Camera, point: V3): { x: number; y: number; z: number; s: number };
export function apply(frame: Frame, local: V3): V3;
export function toPart(camera: Camera, part: BlobPart): Part;
export const CANON: { adult: CanonRow; storybookChild: CanonRow };
export function headsForAge(age: number): number;
export function eyeLineForAge(age: number): number;
export const ADULT_BODY: BodySpec;
export const CHILD_BODY: BodySpec;
export const ADULT_HEAD: HeadSpec;
export const CHILD_HEAD: HeadSpec;
export function blob(rig: Rig, shape: [string, V3, V3], side: Side, inflate?: number): unknown;
export const EXPRESSIONS: Record<string, Record<string, number>>;
export function hairCap(
  head: HeadCtx, role: string,
  options?: { lift?: number; front?: number; side?: number; back?: number; sideburn?: number; volume?: Ell[] },
): Part;
export function onFace(head: HeadCtx, x: number, y: number, lift?: number): unknown;
export function rigFor(spec: FigureSpec, pose: Pose): Rig;
export function build(spec: FigureSpec, pose: Pose, camera: Camera): Built;
export function assemble(
  camera: Camera, built: Built, pose: Pose,
  face: { line: string; pupil: string; white: string; blush: string; brow: string; mouth: string; lip: string },
  meta?: Record<string, string | number>, post?: (parts: Part[]) => Part[],
): Scene;
export function coatBody(rig: Rig, spec: BodySpec, options: { role: string; inflate: number; hemBelowHip: number; hemFlare: number }): BlobPart;
export function sleeve(rig: Rig, spec: BodySpec, side: Side, options: { role: string; to: number; inflate: number; flare?: number }): BlobPart;
export function trouserLeg(rig: Rig, spec: BodySpec, side: Side, options: { role: string; to: number; inflate: number; flare?: number }): BlobPart;
export function softSleeve(rig: Rig, spec: BodySpec, side: Side, options: { role: string; len: number; ease: number }): BlobPart;
export function shorts(rig: Rig, spec: BodySpec, options: { role: string; ease: number }): BlobPart;
export function blouse(rig: Rig, options: { role: string; ease: number }): { ring: unknown; marksFn: (camera: Camera) => Mark[] };
export function neckline(rig: Rig, camera: Camera, options: { skin: string; spec: BodySpec; ease: number }): Part | null;
export const SIDES: Side[];
export function dimsFromCanon(canon: CanonRow, height: number): Dims;
export function contrapposto(weight: Side, amount?: number): Record<string, number>;
export function reach(dims: Dims, pose: Pose, side: Side, target: V3): Pose;
export function stand(
  dims: Dims, pose: Pose, feet: Record<Side, V3>, over: P | null, pitch?: Partial<Record<Side, number>>, iterations?: number, floor?: number,
): Pose;
export type WalkPlan = { rootS: (t: number) => number };
export function planWalk(options: { t0: number; s0: number; step: number; cycle: number; n: number; first: Side; lateral: number }): WalkPlan;
export function walkAt(dims: Dims, plan: WalkPlan, t: number, base: Pose, path: { origin: V3; dir: V3 }): { pose: Pose };
export type Swatch = { base: string; shade: string };
export function renderStorybook(g: Gfx, scene: Scene, palette: Record<string, Swatch>, options?: { weight?: number; paintAlpha?: number }): void;
export function renderMarker(g: Gfx, scene: Scene, palette: Record<string, Swatch>, options?: { weight?: number }): void;
export function renderPencil(g: Gfx, env: Env, scene: Scene, palette: Record<string, Swatch>, options: { horizon: number; ground?: string }): void;
export function renderPixel(
  g: Gfx, env: Env, scene: Scene,
  palette: { bg: string; ground: string; groundShadow: string; outline: string; roles: Record<string, [string, string]> },
  options: { cell: number; horizon: number },
): void;
export function renderWoodcut(g: Gfx, env: Env, scene: Scene, palette: Record<string, string>, options: { horizon: number; sky: string; ground: string }): void;
export function renderSumi(g: Gfx, env: Env, scene: Scene, wash: Record<string, [string, number]>, options: { horizon: number; inkRoles?: string[] }): void;
export function renderScratch(g: Gfx, env: Env, scene: Scene, tint: Record<string, string>, options: { horizon: number }): void;
