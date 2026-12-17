"use client";

/**
 * The 3D views behind Discover's "look inside" engines. React Three Fiber draws them, and anime.js
 * eases the change when something is taken apart or the camera flies. Loaded only when one is opened.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { animate } from "animejs";
import * as THREE from "three";
import { useCalm } from "@/components/kit";
import { SPACE_STOPS, type SpaceStop } from "@/shared/science";

type V3 = [number, number, number];
const TAU = Math.PI * 2;
/** Looks random and is always the same, so every device draws the same stars. */
const chance = (index: number) => {
  const found = Math.sin(index * 12.9898 + 4.1414) * 43758.5453;
  return found - Math.floor(found);
};
/** A picture painted once and used as a surface or a soft glow. */
function usePainted(wide: number, high: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = wide;
    canvas.height = high;
    paint(canvas.getContext("2d")!);
    const made = new THREE.CanvasTexture(canvas);
    made.colorSpace = THREE.SRGBColorSpace;
    return made;
  }, [high, paint, wide]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}
const glow = (ctx: CanvasRenderingContext2D) => {
  const soft = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  soft.addColorStop(0, "rgb(255 255 255 / 90%)");
  soft.addColorStop(0.4, "rgb(255 255 255 / 32%)");
  soft.addColorStop(1, "rgb(255 255 255 / 0%)");
  ctx.fillStyle = soft;
  ctx.fillRect(0, 0, 128, 128);
};
const bands = (ctx: CanvasRenderingContext2D) => {
  const colours = ["#b98a63", "#e8cfae", "#c79a72", "#f0dcc0", "#b07a52", "#ead2b2", "#c99d76", "#e2c39d", "#a9764f"];
  colours.forEach((colour, index) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, (index / colours.length) * 128, 256, 128 / colours.length + 1);
  });
  ctx.fillStyle = "#b5533a";
  ctx.beginPath();
  ctx.ellipse(170, 82, 17, 8, 0, 0, TAU);
  ctx.fill();
};
const vectors = (points: V3[]) => points.map((each) => new THREE.Vector3(...each));

/** Eases a number to where a slider was moved, so parts glide instead of jumping. */
function useEased(to: number, calm: boolean): RefObject<number> {
  const now = useRef({ value: to });
  const out = useRef(to);
  const draw = useThree((state) => state.invalidate);
  useEffect(() => {
    if (calm) {
      now.current.value = to;
      out.current = to;
      draw();
      return;
    }
    const run = animate(now.current, { value: to, duration: 700, ease: "out(3)", onUpdate: () => void (out.current = now.current.value) });
    return () => void run.pause();
  }, [calm, draw, to]);
  return out;
}

/** A quiet stage. It stops drawing when it is off the screen, and stands still for people who asked for less movement. */
function Stage({ children, looks, camera, background = "#1b1960", fixed = false }: { children: (calm: boolean) => ReactNode; looks: string; camera: V3; background?: string; fixed?: boolean }) {
  const calm = useCalm();
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(true);
  useEffect(() => {
    const watch = new IntersectionObserver(([seen]) => setNear(seen?.isIntersecting ?? true));
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} className="wt-stage" role="img" aria-label={looks} style={{ background }}>
      <Canvas dpr={[1, 2]} camera={{ position: camera, fov: 38 }} frameloop={!near ? "never" : calm ? "demand" : "always"}>
        <hemisphereLight args={["#ffffff", "#4a4790", 1.5]} />
        <directionalLight position={[4, 7, 6]} intensity={2.4} />
        <directionalLight position={[-5, 2, -4]} intensity={0.7} color="#9db4ff" />
        {children(calm)}
        {/* Turning only. Pinching and scrolling belong to the page. */}
        {!fixed && <OrbitControls makeDefault enablePan={false} enableZoom={false} minPolarAngle={0.5} maxPolarAngle={1.75} />}
      </Canvas>
    </div>
  );
}

/** A name beside a part, always facing whoever looks. Drawn in the scene, so it turns with it. */
function Name({ words, at, size = 0.42, show }: { words: string; at: V3; size?: number; show?: RefObject<number> }) {
  const { texture, wide } = useMemo(() => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    const font = "700 54px system-ui, sans-serif";
    ctx.font = font;
    canvas.width = Math.ceil(ctx.measureText(words).width) + 48;
    canvas.height = 84;
    ctx.font = font;
    ctx.fillStyle = "rgb(20 18 74 / 82%)";
    ctx.beginPath();
    ctx.roundRect(0, 0, canvas.width, 84, 42);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "middle";
    ctx.fillText(words, 24, 45);
    const made = new THREE.CanvasTexture(canvas);
    made.colorSpace = THREE.SRGBColorSpace;
    return { texture: made, wide: canvas.width / 84 };
  }, [words]);
  const ref = useRef<THREE.Sprite>(null);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(() => {
    if (ref.current && show) ref.current.material.opacity = THREE.MathUtils.clamp((show.current - 0.35) * 3, 0, 1);
  });
  return <sprite ref={ref} position={at} scale={[size * wide, size, 1]} renderOrder={5}><spriteMaterial map={texture} transparent depthTest={false} opacity={show ? 0 : 1} /></sprite>;
}

/** Many small balls moving along a path, such as blood, water or a current. One draw for all of them. */
function Flow({ points, colour, count = 26, size = 0.07, speed }: { points: V3[]; colour: string; count?: number; size?: number; speed: RefObject<number> | number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  // A path that ends where it began goes round and round, such as a chain.
  const curve = useMemo(() => {
    const all = vectors(points);
    const closed = all.length > 3 && all[0]!.distanceTo(all.at(-1)!) < 0.01;
    return new THREE.CatmullRomCurve3(closed ? all.slice(0, -1) : all, closed);
  }, [points]);
  const gone = useRef(0);
  const spare = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, seconds) => {
    gone.current += Math.min(seconds, 0.05) * (typeof speed === "number" ? speed : speed.current) * 0.25;
    for (let index = 0; index < count; index++) {
      curve.getPointAt((((index / count + gone.current) % 1) + 1) % 1, spare.position);
      spare.updateMatrix();
      ref.current?.setMatrixAt(index, spare.matrix);
    }
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}><sphereGeometry args={[size, 10, 8]} /><meshStandardMaterial color={colour} emissive={colour} emissiveIntensity={0.5} /></instancedMesh>;
}

function Tube({ points, thick, colour, opacity = 1 }: { points: V3[]; thick: number; colour: string; opacity?: number }) {
  const geometry = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vectors(points)), 48, thick, 14), [points, thick]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry}><meshStandardMaterial color={colour} roughness={0.5} transparent={opacity < 1} opacity={opacity} depthWrite={opacity === 1} side={THREE.DoubleSide} /></mesh>;
}

/* A four-stroke engine */

const THROW = 0.55;
const ROD = 1.75;
const STROKE_COLOURS = ["#6db7ff", "#a58bff", "#ff8a3c", "#9a9bb5"];
/** Firing order 1, 3, 4, 2: how many strokes ahead each cylinder is. */
const AHEAD = [0, 3, 1, 2];
const within = (angle: number) => (((angle % (2 * TAU)) + 2 * TAU) % (2 * TAU)) / Math.PI;

function Cylinder({ x, ahead, turn, apart }: { x: number; ahead: number; turn: RefObject<number>; apart: RefObject<number> }) {
  const piston = useRef<THREE.Group>(null);
  const rod = useRef<THREE.Mesh>(null);
  const gas = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>(null);
  const valves = useRef<(THREE.Group | null)[]>([]);
  const spark = useRef<THREE.PointLight>(null);
  const shell = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const angle = turn.current + ahead * Math.PI;
    const open = apart.current;
    const along = within(angle);
    const stroke = Math.floor(along) % 4;
    // The crank pin goes round. The piston can only go up and down, at the far end of the rod.
    const z = THROW * Math.sin(angle);
    const y = THROW * Math.cos(angle);
    const top = y + Math.sqrt(ROD * ROD - z * z);
    piston.current?.position.set(x, top + open * 0.5, 0);
    if (rod.current) {
      rod.current.position.set(x, (top + y) / 2 + open * 0.15, z / 2);
      rod.current.rotation.x = -Math.asin(z / ROD);
    }
    if (gas.current) {
      const high = Math.max(0.05, 2.95 - top - 0.28);
      const bang = stroke === 2 ? Math.max(0, 1 - (along - 2) * 1.6) : 0;
      gas.current.position.set(x, top + 0.28 + high / 2, 0);
      gas.current.scale.y = high;
      gas.current.material.color.set(STROKE_COLOURS[stroke]!);
      gas.current.material.emissiveIntensity = bang * 2.4;
      gas.current.material.opacity = 0.62 * (1 - open);
      if (spark.current) spark.current.intensity = bang * 9 * (1 - open);
    }
    valves.current.forEach((each, which) => each?.position.set(x + (which ? 0.17 : -0.17), 3.1 + open * 0.75 - ((which ? 3 : 0) === stroke ? 0.16 : 0), 0));
    shell.current?.position.set(x, 2.1, -open * 1.5);
  });
  return (
    <>
      <mesh ref={shell} rotation={[0, Math.PI / 2, 0]}><cylinderGeometry args={[0.47, 0.47, 1.75, 32, 1, true, 0, Math.PI]} /><meshStandardMaterial color="#9aa3d6" metalness={0.5} roughness={0.35} side={THREE.DoubleSide} /></mesh>
      <mesh ref={gas}><cylinderGeometry args={[0.4, 0.4, 1, 28]} /><meshStandardMaterial emissive="#ff7a1a" emissiveIntensity={0} transparent opacity={0.62} depthWrite={false} /></mesh>
      <pointLight ref={spark} position={[x, 2.7, 0.3]} color="#ffb25c" distance={4} intensity={0} />
      <group ref={piston}>
        <mesh><cylinderGeometry args={[0.43, 0.43, 0.5, 32]} /><meshStandardMaterial color="#f2b134" metalness={0.45} roughness={0.35} /></mesh>
        {[0.05, 0.15].map((y) => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.43, 0.02, 8, 32]} /><meshStandardMaterial color="#7a5312" /></mesh>)}
      </group>
      <mesh ref={rod}><boxGeometry args={[0.16, ROD, 0.13]} /><meshStandardMaterial color="#e6e8f7" metalness={0.6} roughness={0.3} /></mesh>
      {[0, 1].map((which) => (
        <group key={which} ref={(each) => void (valves.current[which] = each)}>
          <mesh position={[0, 0.3, 0]}><cylinderGeometry args={[0.035, 0.035, 0.65, 10]} /><meshStandardMaterial color="#dfe3ff" /></mesh>
          <mesh><cylinderGeometry args={[0.15, 0.12, 0.06, 20]} /><meshStandardMaterial color={which ? "#ff9b73" : "#6db7ff"} /></mesh>
        </group>
      ))}
    </>
  );
}

const CYLINDERS = [-1.8, -0.6, 0.6, 1.8];
function EngineParts({ speed, apart: given, calm, onStroke }: { speed: number; apart: number; calm: boolean; onStroke: (stroke: number) => void }) {
  const turn = useRef(0.9);
  const apart = useEased(given, calm);
  const crank = useRef<THREE.Group>(null);
  const told = useRef(-1);
  useFrame((_, seconds) => {
    if (!calm) turn.current += Math.min(seconds, 0.05) * speed * 2.2;
    if (crank.current) {
      crank.current.rotation.x = turn.current;
      crank.current.position.y = -apart.current * 0.75;
    }
    const stroke = Math.floor(within(turn.current)) % 4;
    if (stroke === told.current) return;
    told.current = stroke;
    onStroke(stroke);
  });
  return (
    <group position={[0, -1.35, 0]}>
      {CYLINDERS.map((x, index) => <Cylinder key={x} x={x} ahead={AHEAD[index]!} turn={turn} apart={apart} />)}
      <group ref={crank}>
        {CYLINDERS.map((x, index) => (
          <group key={x} rotation={[AHEAD[index]! % 2 ? Math.PI : 0, 0, 0]}>
            {[-0.17, 0.17].map((off) => <mesh key={off} position={[x + off, THROW * 0.2, 0]}><boxGeometry args={[0.1, THROW * 2.3, 0.42]} /><meshStandardMaterial color="#ff7a59" metalness={0.3} roughness={0.4} /></mesh>)}
            <mesh position={[x, THROW, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.12, 0.12, 0.3, 18]} /><meshStandardMaterial color="#c8cbe8" metalness={0.7} roughness={0.25} /></mesh>
          </group>
        ))}
        {[-2.4, -1.2, 0, 1.2, 2.4].map((x) => <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.14, 0.14, 0.75, 18]} /><meshStandardMaterial color="#c8cbe8" metalness={0.7} roughness={0.25} /></mesh>)}
        <mesh position={[2.95, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.95, 0.95, 0.22, 48]} /><meshStandardMaterial color="#6d74b8" metalness={0.5} roughness={0.35} /></mesh>
        <mesh position={[2.95, 0.62, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.1, 0.1, 0.24, 18]} /><meshStandardMaterial color="#1b1960" /></mesh>
      </group>
      <Name words="Piston" at={[-2.7, 2.2, 0.4]} show={apart} />
      <Name words="Valves" at={[-2.75, 4.2, 0.2]} show={apart} />
      <Name words="Crankshaft" at={[-1.2, -1.75, 0.6]} show={apart} />
      <Name words="Flywheel" at={[2.9, -2.1, 0.3]} show={apart} />
    </group>
  );
}

export function EngineView({ speed, apart, onStroke }: { speed: number; apart: number; onStroke: (stroke: number) => void }) {
  return <Stage looks="A four-cylinder engine, cut open. Pistons go up and down and turn a shaft." camera={[3.4, 2.6, 11]}>{(calm) => <EngineParts speed={speed} apart={apart} calm={calm} onStroke={onStroke} />}</Stage>;
}

/* A simplified heart. Left and right are the person's own, as a doctor says them. */

const BLUE = "#4d74e8";
const RED = "#e2483d";
const IN_BODY: V3[] = [[-1.15, 2.7, -0.1], [-1.05, 1.6, 0], [-0.85, 0.75, 0.1], [-0.6, -0.3, 0.35], [-0.35, -0.95, 0.5], [-0.15, 0.1, 0.65], [0.05, 1.2, 0.55], [0.35, 1.9, 0.2], [1.5, 2.15, -0.2]];
const OUT_BODY: V3[] = [[2.1, 1.1, -0.7], [1.2, 0.95, -0.35], [0.8, 0.55, -0.1], [0.65, -0.4, 0.15], [0.45, -1.2, 0.25], [0.3, 0.1, 0], [0.05, 1.35, -0.15], [-0.1, 2.35, -0.25], [0.55, 2.75, -0.6], [1.05, 2.1, -0.95], [1.1, -2, -1]];
const VESSELS: { points: V3[]; thick: number; colour: string }[] = [
  { points: [[-1.15, 2.7, -0.1], [-1.08, 1.8, -0.05], [-0.95, 1.1, 0.05]], thick: 0.24, colour: BLUE },
  { points: [[-0.1, 0.35, 0.6], [0.05, 1.2, 0.55], [0.35, 1.9, 0.2], [1.5, 2.15, -0.2]], thick: 0.26, colour: BLUE },
  { points: [[2.1, 1.1, -0.7], [1.5, 1, -0.45], [1, 0.85, -0.25]], thick: 0.18, colour: RED },
  { points: [[0.25, 0.3, 0], [0.05, 1.35, -0.15], [-0.1, 2.35, -0.25], [0.55, 2.75, -0.6], [1.05, 2.1, -0.95], [1.1, -2, -1]], thick: 0.29, colour: RED },
];
type Beat = RefObject<{ upper: number; lower: number }>;
const CHAMBERS: { at: V3; size: V3; colour: string; away: V3; weight: "upper" | "lower" }[] = [
  { at: [-0.85, 0.75, 0.1], size: [0.72, 0.68, 0.66], colour: BLUE, away: [-1.05, 0.5, 0], weight: "upper" },
  { at: [0.8, 0.6, -0.15], size: [0.7, 0.64, 0.62], colour: RED, away: [1.05, 0.5, 0], weight: "upper" },
  { at: [-0.5, -0.6, 0.4], size: [0.78, 1.1, 0.72], colour: BLUE, away: [-1, -0.55, 0], weight: "lower" },
  { at: [0.5, -0.75, 0.1], size: [0.86, 1.28, 0.84], colour: RED, away: [1, -0.55, 0], weight: "lower" },
];

function Chamber({ at, size, colour, away, weight, apart, beat }: (typeof CHAMBERS)[number] & { apart: RefObject<number>; beat: Beat }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const squeeze = beat.current[weight];
    const pinch = 1 - squeeze * (weight === "lower" ? 0.16 : 0.12);
    const open = apart.current;
    ref.current?.position.set(at[0] + away[0] * open, at[1] + away[1] * open, at[2] + away[2] * open);
    ref.current?.scale.set(size[0] * pinch, size[1] * (1 - squeeze * 0.07), size[2] * pinch);
  });
  return <mesh ref={ref} renderOrder={1}><sphereGeometry args={[1, 40, 28]} /><meshPhysicalMaterial color={colour} transparent opacity={0.48} roughness={0.35} clearcoat={0.5} depthWrite={false} /></mesh>;
}

function HeartParts({ beats, apart: given, calm, onBeat }: { beats: number; apart: number; calm: boolean; onBeat: (phase: number) => void }) {
  const apart = useEased(given, calm);
  const beat: Beat = useRef({ upper: 0, lower: 0 });
  const flow = useRef(0);
  const at = useRef(0);
  const told = useRef(-1);
  const all = useRef<THREE.Group>(null);
  const blood = useRef<THREE.Group>(null);
  useFrame((_, seconds) => {
    if (!calm) at.current = (at.current + (Math.min(seconds, 0.05) * beats) / 60) % 1;
    // The upper chambers squeeze first, then the lower ones, then it rests.
    const bump = (from: number, long: number) => (at.current >= from && at.current < from + long ? Math.sin(((at.current - from) / long) * Math.PI) : 0);
    beat.current = { upper: bump(0, 0.16), lower: bump(0.17, 0.32) };
    if (blood.current) blood.current.visible = apart.current < 0.25;
    flow.current = calm ? 0 : (beats / 60) * (0.35 + beat.current.lower * 2.2 + beat.current.upper * 0.8);
    if (all.current) all.current.rotation.z = -0.22 + beat.current.lower * 0.035;
    const phase = at.current < 0.17 ? 0 : at.current < 0.5 ? 1 : 2;
    if (phase === told.current) return;
    told.current = phase;
    onBeat(phase);
  });
  return (
    <group ref={all} position={[0, -0.35, 0]} scale={0.92}>
      {CHAMBERS.map((each, index) => <Chamber key={index} {...each} apart={apart} beat={beat} />)}
      {VESSELS.map((each, index) => <Tube key={index} {...each} opacity={0.5} />)}
      <group ref={blood}>
      <Flow points={IN_BODY} colour="#7f9dff" speed={flow} count={34} size={0.075} />
      <Flow points={OUT_BODY} colour="#ff7d6e" speed={flow} count={40} size={0.075} />
      </group>
      <Name words="Right atrium" at={[-2.35, 1.35, 0.6]} size={0.4} show={apart} />
      <Name words="Left atrium" at={[2.35, 1.5, 0.6]} size={0.4} show={apart} />
      <Name words="Right ventricle" at={[-1.9, -1.9, 0.9]} size={0.4} show={apart} />
      <Name words="Left ventricle" at={[2.1, -2.2, 0.9]} size={0.4} show={apart} />
      <Name words="Aorta" at={[-0.35, 3.1, 0]} size={0.4} show={apart} />
    </group>
  );
}

export function HeartView({ beats, apart, onBeat }: { beats: number; apart: number; onBeat: (phase: number) => void }) {
  return <Stage looks="A simplified heart you can see through. Blue blood goes to the lungs and red blood to the body." camera={[0.6, 0.6, 10.2]} background="#231536">{(calm) => <HeartParts beats={beats} apart={apart} calm={calm} onBeat={onBeat} />}</Stage>;
}

/* A volcano, cut open */

const EMBERS = 260;
const PUFFS = 70;
/** Fixed paths, so it looks the same on every device and nothing is made while it runs. */
const PATHS = Array.from({ length: EMBERS }, (_, index) => ({ turn: index * 2.39996, out: 0.35 + ((index * 37) % 100) / 90, up: 2.2 + ((index * 53) % 100) / 45, late: ((index * 71) % 100) / 100 }));

function Erupting({ force, calm }: { force: RefObject<number>; calm: boolean }) {
  const lava = useRef<THREE.InstancedMesh>(null);
  const ash = useRef<THREE.InstancedMesh>(null);
  const spare = useMemo(() => new THREE.Object3D(), []);
  const time = useRef(0.4);
  useFrame((_, seconds) => {
    if (!calm) time.current += Math.min(seconds, 0.05);
    const power = THREE.MathUtils.clamp((force.current - 0.5) * 2, 0, 1);
    PATHS.forEach((path, index) => {
      const age = ((time.current * 0.55 + path.late) % 1) * 1.7;
      const high = 1.25 + path.up * (0.5 + power * 0.8) * age - 2.4 * age * age;
      const far = 0.12 + path.out * age * (0.4 + power);
      // It stops where the mountain's side is.
      const side = 1.25 - Math.max(0, far - 0.35) * 1.05;
      spare.position.set(Math.cos(path.turn) * far, Math.max(side, high), Math.sin(path.turn) * far);
      spare.scale.setScalar(index / EMBERS < power ? 0.055 * (1.35 - age * 0.55) : 0);
      spare.updateMatrix();
      lava.current?.setMatrixAt(index, spare.matrix);
    });
    for (let index = 0; index < PUFFS; index++) {
      const age = (time.current * 0.12 + index / PUFFS) % 1;
      const wide = 0.12 + age * (0.5 + power);
      spare.position.set(Math.sin(index * 2.4) * wide + age * 0.7, 1.35 + age * (1.2 + power * 1.9), Math.cos(index * 2.4) * wide * 0.8);
      spare.scale.setScalar((0.09 + age * 0.42) * Math.min(1, (1 - age) * 3) * (0.25 + power * 0.95));
      spare.updateMatrix();
      ash.current?.setMatrixAt(index, spare.matrix);
    }
    if (lava.current) lava.current.instanceMatrix.needsUpdate = true;
    if (ash.current) ash.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={lava} args={[undefined, undefined, EMBERS]} frustumCulled={false}><icosahedronGeometry args={[1, 0]} /><meshBasicMaterial color="#ffa02e" toneMapped={false} /></instancedMesh>
      <instancedMesh ref={ash} args={[undefined, undefined, PUFFS]} frustumCulled={false}><icosahedronGeometry args={[1, 1]} /><meshStandardMaterial color="#8d8799" transparent opacity={0.6} depthWrite={false} flatShading /></instancedMesh>
    </>
  );
}

const ROCK: [string, number][] = [["#6b4a3f", 0], ["#8a5f4b", 0.14], ["#70493b", 0.28], ["#a0765c", 0.42]];
function VolcanoParts({ pressure, open: given, calm }: { pressure: number; open: boolean; calm: boolean }) {
  const open = useEased(given ? 1 : 0, calm);
  const force = useEased(pressure, calm);
  const magma = useRef<THREE.MeshStandardMaterial>(null);
  const column = useRef<THREE.Mesh>(null);
  const room = useRef<THREE.Mesh>(null);
  const front = useRef<THREE.Group>(null);
  // Half a mountain each, so the inside shows when the front half is slid away.
  const layers = useMemo(() => ROCK.map(([, inset]) => new THREE.LatheGeometry([[0.22, 1.25], [0.5 - inset * 0.3, 1.2 - inset * 0.4], [1.25 - inset, 0.2], [2.5 - inset * 1.6, -0.95]].map(([x, y]) => new THREE.Vector2(x, y)), 48, Math.PI / 2, Math.PI)), []);
  useEffect(() => () => layers.forEach((each) => each.dispose()), [layers]);
  useFrame(({ clock }) => {
    const now = force.current;
    if (magma.current) magma.current.emissiveIntensity = 0.6 + now * 1.6 + (calm ? 0 : Math.sin(clock.elapsedTime * 2.4) * 0.12);
    // Magma climbs the pipe as the pressure grows, and reaches the top half way along.
    const high = THREE.MathUtils.clamp(now * 2, 0.08, 1) * 3.1;
    column.current?.scale.set(1, high, 1);
    column.current?.position.set(0, -1.85 + high / 2, 0);
    room.current?.scale.set(1.15 + now * 0.22, 0.52 + now * 0.16, 1.05 + now * 0.2);
    front.current?.position.setZ(open.current * 4);
    front.current?.scale.setScalar(Math.max(0.001, 1 - open.current));
  });
  return (
    <group position={[0, 0.1, 0]} rotation={[0, 0.3, 0]}>
      {layers.map((geometry, index) => <mesh key={index} geometry={geometry}><meshStandardMaterial color={ROCK[index]![0]} roughness={0.95} side={THREE.DoubleSide} flatShading /></mesh>)}
      <group ref={front}><mesh geometry={layers[0]} rotation={[0, Math.PI, 0]}><meshStandardMaterial color={ROCK[0]![0]} roughness={0.95} side={THREE.DoubleSide} flatShading /></mesh></group>
      <mesh position={[0, -1.72, -0.75]}><boxGeometry args={[5.4, 1.6, 1.5]} /><meshStandardMaterial color="#4b3a44" roughness={1} /></mesh>
      <mesh position={[0, -0.94, -0.75]}><boxGeometry args={[5.4, 0.08, 1.52]} /><meshStandardMaterial color="#5d8a52" /></mesh>
      <mesh ref={column}><cylinderGeometry args={[0.17, 0.2, 1, 20]} /><meshStandardMaterial color="#ff5a1f" emissive="#ff4a10" emissiveIntensity={1.2} /></mesh>
      <mesh ref={room} position={[0, -2, 0]}><sphereGeometry args={[1, 36, 24]} /><meshStandardMaterial ref={magma} color="#ff5a1f" emissive="#ff3c00" /></mesh>
      <Erupting force={force} calm={calm} />
      <Name words="Magma chamber" at={[1.75, -2.05, 0.9]} size={0.38} show={open} />
      <Name words="Pipe" at={[0.75, -0.35, 0.6]} size={0.38} show={open} />
      <Name words="Layers of old lava" at={[-1.7, 0.75, 0.6]} size={0.38} show={open} />
    </group>
  );
}

export function VolcanoView({ pressure, open }: { pressure: number; open: boolean }) {
  return <Stage looks="A volcano. Magma rises from a chamber under it, through a pipe, and out of the top." camera={[0.4, 1.4, 10]} background="#2a2140">{(calm) => <VolcanoParts pressure={pressure} open={open} calm={calm} />}</Stage>;
}

/* From the Moon to another galaxy */

const GAP = 9;

function Galaxy({ colour, calm }: { colour: string; calm: boolean }) {
  const ref = useRef<THREE.Points>(null);
  const geometry = useMemo(() => {
    const places: number[] = [];
    const colours: number[] = [];
    const core = new THREE.Color("#fff3d6");
    const arm = new THREE.Color(colour);
    for (let index = 0; index < 5200; index++) {
      const far = Math.pow(chance(index), 0.62) * 3;
      const wobble = (chance(index + 0.37) + chance(index + 0.71) - 1) * (0.42 + far * 0.2);
      const turn = (index % 2) * Math.PI + far * 1.75 + wobble;
      places.push(Math.cos(turn) * far, (chance(index + 0.13) - 0.5) * 0.3 * Math.exp(-far), Math.sin(turn) * far);
      const mixed = core.clone().lerp(arm, Math.min(1, far / 1.6));
      colours.push(mixed.r, mixed.g, mixed.b);
    }
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(places, 3)).setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  }, [colour]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame((_, seconds) => {
    if (!calm && ref.current) ref.current.rotation.y += Math.min(seconds, 0.05) * 0.08;
  });
  return <group rotation={[0.95, 0, 0.35]}><points ref={ref} geometry={geometry}><pointsMaterial size={0.035} vertexColors transparent opacity={0.95} depthWrite={false} blending={THREE.AdditiveBlending} /></points></group>;
}

function Stars({ count, spread, size }: { count: number; spread: number; size: number }) {
  const geometry = useMemo(() => new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: count * 3 }, (_, index) => (chance(index + spread) - 0.5) * spread * 2), 3)), [count, spread]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <points geometry={geometry}><pointsMaterial size={size} color="#dfe6ff" transparent opacity={0.85} depthWrite={false} /></points>;
}

function Cloud({ colour }: { colour: string }) {
  const soft = usePainted(128, 128, glow);
  return (
    <group>
      {Array.from({ length: 26 }, (_, index) => (
        <sprite key={index} position={[(chance(index) - 0.5) * 3.4, (chance(index + 0.3) - 0.5) * 2, (chance(index + 0.6) - 0.5) * 1.4]} scale={1.3 + chance(index + 0.9) * 1.9}>
          <spriteMaterial map={soft} color={[colour, "#ff8fbf", "#7aa2ff"][index % 3]} transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      ))}
      <Stars count={46} spread={1.5} size={0.07} />
    </group>
  );
}

function Jupiter({ size }: { size: number }) {
  const surface = usePainted(256, 128, bands);
  return <mesh rotation={[0.05, 0.6, -0.05]}><sphereGeometry args={[size, 48, 32]} /><meshStandardMaterial map={surface} roughness={0.9} /></mesh>;
}

function Far({ stop, calm }: { stop: SpaceStop; calm: boolean }) {
  if (stop.kind === "galaxy") return <Galaxy colour={stop.colour} calm={calm} />;
  if (stop.kind === "cloud") return <Cloud colour={stop.colour} />;
  if (stop.name === "Jupiter") return <Jupiter size={stop.size} />;
  const star = stop.kind === "star";
  return (
    <group>
      <mesh><sphereGeometry args={[stop.size, 48, 32]} />{star ? <meshBasicMaterial color={stop.colour} toneMapped={false} /> : <meshStandardMaterial color={stop.colour} roughness={0.9} />}</mesh>
      {star && <mesh><sphereGeometry args={[stop.size * 1.35, 32, 24]} /><meshBasicMaterial color={stop.colour} transparent opacity={0.18} depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>}
    </group>
  );
}

const LAND: V3[] = [[0.35, 0.35, 0.62], [-0.3, -0.1, 0.72], [0.45, -0.35, 0.56]];
function Journey({ at, calm }: { at: number; calm: boolean }) {
  const camera = useThree((state) => state.camera);
  const draw = useThree((state) => state.invalidate);
  const light = useRef<THREE.Mesh>(null);
  const from = useRef({ x: GAP * 0.5, z: 11 });
  useEffect(() => {
    // Each stop is as far along the line as the last, though every one is many times further away.
    const wide = SPACE_STOPS[at]!.kind === "galaxy";
    const to = { x: (at + 1) * GAP - (wide ? 0.4 : 1.2), z: wide ? 11.5 : 8 };
    const look = () => {
      camera.position.set(from.current.x, 1.1, from.current.z);
      camera.lookAt(from.current.x, 0, 0);
      draw();
    };
    if (calm) {
      from.current = to;
      return look();
    }
    const run = animate(from.current, { ...to, duration: 1900, ease: "inOut(3)", onUpdate: look });
    return () => void run.pause();
  }, [at, calm, camera, draw]);
  useFrame(({ clock }) => {
    const way = (at + 1) * GAP;
    if (light.current) light.current.position.x = way - ((clock.elapsedTime * 2.6) % way);
  });
  const way = (at + 1) * GAP;
  return (
    <>
      <group position={[GAP * 4, 0, -14]}><Stars count={900} spread={46} size={0.09} /></group>
      <mesh><sphereGeometry args={[0.8, 48, 32]} /><meshStandardMaterial color="#3f8cff" roughness={0.8} /></mesh>
      {LAND.map((each, index) => <mesh key={index} position={each} scale={[0.34, 0.24, 0.12]}><sphereGeometry args={[1, 20, 14]} /><meshStandardMaterial color="#5cc46f" /></mesh>)}
      <Name words="Earth" at={[0, -1.3, 0]} size={0.46} />
      <mesh position={[way / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.008, 0.008, way, 6]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.25} /></mesh>
      <mesh ref={light} rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[0.045, 0.5, 4, 8]} /><meshBasicMaterial color="#ffe58a" toneMapped={false} /></mesh>
      {SPACE_STOPS.map((stop, index) =>
        Math.abs(index - at) < 2 ? <group key={stop.name} position={[(index + 1) * GAP, 0, 0]}><Far stop={stop} calm={calm} /><Name words={stop.name} at={[0, -(stop.kind === "galaxy" ? 2.3 : Math.max(1.1, stop.size + 0.5)), 0.5]} size={0.46} /></group> : null,
      )}
    </>
  );
}

export function SpaceView({ at }: { at: number }) {
  return <Stage fixed looks={`From Earth to ${SPACE_STOPS[at]!.name}, with its light on the way here`} camera={[GAP * 0.5, 1.1, 11]} background="#07061f">{(calm) => <Journey at={at} calm={calm} />}</Stage>;
}

/* Anything else, from simple parts that move */

export type ModelPart = { name: string; shape: string; colour: string; size: V3; at: V3; turn: V3; moves: string; speed: number; away: V3; around: V3 | null };
export type ModelFlow = { points: V3[]; colour: string; speed: number };
const radians = (turn: V3): V3 => [(turn[0] * Math.PI) / 180, (turn[1] * Math.PI) / 180, (turn[2] * Math.PI) / 180];
const FACING: V3 = [Math.PI / 2, 0, 0];

/** One piece, as big as a unit. Wheels, gears and rings face whoever looks, the way people draw them. */
function Shape({ part }: { part: ModelPart }) {
  const paint = <meshStandardMaterial color={part.colour} roughness={0.45} metalness={0.2} flatShading={part.shape === "gear"} />;
  if (part.shape === "gear") {
    const teeth = 14;
    return (
      <group>
        <mesh rotation={FACING}><cylinderGeometry args={[0.43, 0.43, 1, 40]} />{paint}</mesh>
        {Array.from({ length: teeth }, (_, index) => { const turn = (index / teeth) * TAU; return <mesh key={index} position={[Math.cos(turn) * 0.45, Math.sin(turn) * 0.45, 0]} rotation={[0, 0, turn]}><boxGeometry args={[0.1, 0.1, 1]} />{paint}</mesh>; })}
        <mesh rotation={FACING}><cylinderGeometry args={[0.09, 0.09, 1.1, 20]} /><meshStandardMaterial color="#14124a" /></mesh>
      </group>
    );
  }
  if (part.shape === "ring") return <mesh><torusGeometry args={[0.45, 0.05, 14, 56]} />{paint}</mesh>;
  if (part.shape === "wheel") {
    return (
      <group>
        <mesh><torusGeometry args={[0.45, 0.05, 14, 56]} />{paint}</mesh>
        {[0, 1, 2, 3].map((index) => <mesh key={index} rotation={[0, 0, (index * Math.PI) / 4]}><boxGeometry args={[0.88, 0.025, 0.1]} />{paint}</mesh>)}
      </group>
    );
  }
  return (
    <mesh rotation={part.shape === "disc" ? FACING : [0, 0, 0]}>
      {part.shape === "ball" ? <sphereGeometry args={[0.5, 36, 24]} /> : part.shape === "rod" || part.shape === "disc" ? <cylinderGeometry args={[0.5, 0.5, 1, 40]} /> : part.shape === "cone" ? <coneGeometry args={[0.5, 1, 36]} /> : <boxGeometry args={[1, 1, 1]} />}
      {paint}
    </mesh>
  );
}

function Moving({ part, apart, calm, rate, named }: { part: ModelPart; apart: RefObject<number>; calm: boolean; rate: number; named: number }) {
  const place = useRef<THREE.Group>(null);
  const moved = useRef<THREE.Group>(null);
  const time = useRef(0);
  const [wide, high, deep] = part.size;
  // A piece on a wheel goes round the wheel's middle. Any other turns where it is.
  const middle = part.around ?? part.at;
  const off: V3 = [part.at[0] - middle[0], part.at[1] - middle[1], part.at[2] - middle[2]];
  useFrame((_, seconds) => {
    if (!calm) time.current += Math.min(seconds, 0.05) * part.speed * rate;
    const now = time.current;
    const open = apart.current;
    place.current?.position.set(middle[0] + part.away[0] * open, middle[1] + part.away[1] * open, middle[2] + part.away[2] * open);
    const it = moved.current;
    if (!it) return;
    it.position.set(part.moves === "shake" ? Math.sin(now * 24) * wide * 0.03 : 0, part.moves === "slide" ? Math.sin(now * 2) * high * 0.5 : 0, 0);
    it.rotation.set(0, part.moves === "twirl" ? now * 1.6 : 0, part.moves === "wheel" ? -now * 1.6 : part.moves === "swing" ? Math.sin(now * 2) * 0.5 : 0);
    it.scale.setScalar(part.moves === "pulse" ? 1 + Math.max(0, Math.sin(now * 4)) * 0.12 : 1);
  });
  return (
    <group ref={place}>
      <group ref={moved}><group position={off} rotation={radians(part.turn)} scale={part.size}><Shape part={part} /></group></group>
      {part.name && <Name words={part.name} at={[off[0], off[1] + high / 2 + named * 0.9, off[2] + deep / 2]} size={named} show={apart} />}
    </group>
  );
}

function ModelParts({ parts, flows, apart: given, rate, calm }: { parts: ModelPart[]; flows: ModelFlow[]; apart: number; rate: number; calm: boolean }) {
  const apart = useEased(given, calm);
  // Whatever it is, it fits the stage.
  const { scale, middle } = useMemo(() => {
    const box = new THREE.Box3();
    for (const { at, size } of parts) for (const side of [-0.5, 0.5]) box.expandByPoint(new THREE.Vector3(at[0] + size[0] * side, at[1] + size[1] * side, at[2] + size[2] * side));
    const size = box.getSize(new THREE.Vector3());
    const middle = box.getCenter(new THREE.Vector3());
    return { scale: 3.9 / Math.max(0.01, size.x, size.y, size.z), middle: [-middle.x, -middle.y, -middle.z] as V3 };
  }, [parts]);
  return (
    <group scale={scale}>
      <group position={middle}>
        {parts.map((part, index) => <Moving key={`${index}${part.name}`} part={part} apart={apart} calm={calm} rate={rate} named={0.36 / scale} />)}
        {flows.map((flow, index) => <Flow key={index} points={flow.points} colour={flow.colour} speed={calm ? 0 : flow.speed * rate} size={0.07 / scale} count={22} />)}
      </group>
    </group>
  );
}

export function ModelView({ parts, flows, apart, rate, looks }: { parts: ModelPart[]; flows: ModelFlow[]; apart: number; rate: number; looks: string }) {
  return <Stage looks={looks} camera={[3.2, 2.4, 9]}>{(calm) => <ModelParts parts={parts} flows={flows} apart={apart} rate={rate} calm={calm} />}</Stage>;
}
