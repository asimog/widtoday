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



/* A four-stroke engine */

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
