"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Bounds, Environment, Lightformer, OrbitControls, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { useCalm } from "@/components/kit";

type V3 = [number, number, number];
export type Part =
  | { kind: "solid"; shape: string; material: string; colour: string | null; size: V3; at: V3; turn: V3 }
  | { kind: "around"; piece: Part; count: number; radius: number; flat: boolean }
  | { kind: "bend"; points: V3[]; thick: number; wide: number | null; material: string; colour: string | null }
  | { kind: "words"; words: string; size: number; at: V3; turn: V3; colour: string }
  | { kind: "photo"; photo: string; wide: number; high: number; at: V3; turn: V3 };

/** What each material looks like: its own colour, how metal it is and how rough. */
const FEEL: Record<string, [colour: string, metal: number, rough: number]> = {
  gold: ["#e2b44a", 1, 0.22], silver: ["#d9dce2", 1, 0.2], brass: ["#c79a4b", 1, 0.35], copper: ["#c7764a", 1, 0.3], steel: ["#aeb4bf", 1, 0.35],
  wood: ["#b27a48", 0, 0.65], "dark wood": ["#5d3a24", 0, 0.55], leather: ["#7a4b2a", 0, 0.7], cloth: ["#a8534f", 0, 0.95], paper: ["#f4ecd8", 0, 0.9], clay: ["#c06a4a", 0, 0.8],
  stone: ["#9a968f", 0, 0.85], plastic: ["#d9473d", 0, 0.35], rubber: ["#2c2c30", 0, 0.8], glass: ["#dff0f5", 0, 0.05], pearl: ["#f3ece6", 0.15, 0.25],
};

function Feel({ material, colour }: { material: string; colour: string | null }) {
  const [own, metal, rough] = FEEL[material] ?? FEEL.steel!;
  if (material === "glass") return <meshPhysicalMaterial color={colour ?? own} transparent opacity={0.28} roughness={rough} metalness={0} clearcoat={1} depthWrite={false} side={THREE.DoubleSide} />;
  return <meshStandardMaterial color={colour ?? own} metalness={metal} roughness={rough} side={THREE.DoubleSide} />;
}

const radians = ([x, y, z]: V3): V3 => [THREE.MathUtils.degToRad(x), THREE.MathUtils.degToRad(y), THREE.MathUtils.degToRad(z)];

/** Every shape is made one centimetre across and stretched, so the size given is the size over all. */
function Shape({ shape }: { shape: string }) {
  if (shape === "ball") return <sphereGeometry args={[0.5, 48, 32]} />;
  if (shape === "half ball") return <sphereGeometry args={[0.5, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />;
  if (shape === "cone") return <coneGeometry args={[0.5, 1, 48]} />;
  if (shape === "tube") return <cylinderGeometry args={[0.5, 0.5, 1, 48, 1, true]} />;
  if (shape === "disc" || shape === "rod") return <cylinderGeometry args={[0.5, 0.5, 1, 64]} />;
  return <boxGeometry />;
}

function Solid({ part }: { part: Extract<Part, { kind: "solid" }> }) {
  const { shape, size, material, colour } = part;
  const [wide, high, deep] = size;
  if (shape === "ring") {
    // The hole depends on how thick it is, so a ring is made to its own size.
    const thick = Math.min(high / 2, wide / 4);
    return <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1, deep / wide, 1]}><torusGeometry args={[wide / 2 - thick, thick, 20, 72]} /><Feel material={material} colour={colour} /></mesh>;
  }
  if (shape === "soft box") return <RoundedBox args={[wide, high, deep]} radius={Math.min(wide, high, deep) * 0.25} smoothness={4}><Feel material={material} colour={colour} /></RoundedBox>;
  if (shape === "half ball") return <mesh scale={[wide, high * 2, deep]} position={[0, -high / 2, 0]}><Shape shape={shape} /><Feel material={material} colour={colour} /></mesh>;
  return <mesh scale={[wide, high, deep]}><Shape shape={shape} /><Feel material={material} colour={colour} /></mesh>;
}

function Bend({ part }: { part: Extract<Part, { kind: "bend" }> }) {
  const { points, thick, wide, material, colour } = part;
  const key = JSON.stringify([points, thick, wide]);
  const geometry = useMemo(() => {
    const line = new THREE.CatmullRomCurve3(points.map((each) => new THREE.Vector3(...each)));
    if (!wide) return new THREE.TubeGeometry(line, 96, thick / 2, 12);
    return ribbon(line, wide, thick);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is every number in it.
  }, [key]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry}><Feel material={material} colour={colour} /></mesh>;
}

/** A flat strip along a line, such as a strap. Its width stays level from side to side, so it never twists. */
function ribbon(line: THREE.CatmullRomCurve3, wide: number, thick: number) {
  const steps = 96;
  const spots: number[] = [];
  const faces: number[] = [];
  const along = line.getSpacedPoints(steps);
  // Across the strap: the way the line as a whole doesn't go. Most straps bend up and towards you, so that is sideways.
  const box = new THREE.Box3().setFromPoints(along).getSize(new THREE.Vector3());
  const side = box.x <= box.y && box.x <= box.z ? new THREE.Vector3(1, 0, 0) : box.z <= box.y ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  for (let at = 0; at <= steps; at++) {
    const ahead = along[Math.min(steps, at + 1)]!.clone().sub(along[Math.max(0, at - 1)]!).normalize();
    const out = new THREE.Vector3().crossVectors(side, ahead).normalize().multiplyScalar(thick / 2);
    const half = side.clone().multiplyScalar(wide / 2);
    for (const [across, depth] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) spots.push(...along[at]!.clone().addScaledVector(half, across).addScaledVector(out, depth).toArray());
  }
  for (let at = 0; at < steps; at++) for (let edge = 0; edge < 4; edge++) {
    const [a, b] = [at * 4 + edge, at * 4 + ((edge + 1) % 4)];
    faces.push(a, b, a + 4, b, b + 4, a + 4);
  }
  faces.push(0, 2, 1, 0, 3, 2, steps * 4, steps * 4 + 1, steps * 4 + 2, steps * 4, steps * 4 + 2, steps * 4 + 3);
  const made = new THREE.BufferGeometry();
  made.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
  made.setIndex(faces);
  const flat = made.toNonIndexed();
  flat.computeVertexNormals();
  made.dispose();
  return flat;
}

/** Words drawn on a clear sheet, so no font has to be fetched from anywhere. */
function Words({ part }: { part: Extract<Part, { kind: "words" }> }) {
  const { words, size, colour } = part;
  const { texture, wide } = useMemo(() => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    const font = "600 120px Georgia, 'Times New Roman', serif";
    ctx.font = font;
    canvas.width = Math.max(8, Math.ceil(ctx.measureText(words).width) + 20);
    canvas.height = 160;
    ctx.font = font;
    ctx.fillStyle = colour;
    ctx.textBaseline = "middle";
    ctx.fillText(words, 10, 84);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return { texture, wide: canvas.width / canvas.height };
  }, [colour, words]);
  useEffect(() => () => texture.dispose(), [texture]);
  const high = size * 1.35;
  return <mesh><planeGeometry args={[high * wide, high]} /><meshBasicMaterial map={texture} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-4} /></mesh>;
}

function Photo({ part }: { part: Extract<Part, { kind: "photo" }> }) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const draw = useThree((state) => state.invalidate);
  useEffect(() => {
    let gone = false;
    let made: THREE.Texture | null = null;
    new THREE.TextureLoader().load(`/api/files/${part.photo}`, (loaded) => {
      made = loaded;
      loaded.colorSpace = THREE.SRGBColorSpace;
      if (gone) return loaded.dispose();
      setTexture(loaded);
      draw();
    }, undefined, () => {});
    return () => {
      gone = true;
      made?.dispose();
    };
  }, [draw, part.photo]);
  return texture ? <mesh><planeGeometry args={[part.wide, part.high]} /><meshBasicMaterial map={texture} polygonOffset polygonOffsetFactor={-2} /></mesh> : null;
}

function Placed({ part }: { part: Part }): ReactNode {
  if (part.kind === "bend") return <Bend part={part} />;
  if (part.kind === "around") {
    return Array.from({ length: part.count }, (_, index) => {
      const turned = (index / part.count) * Math.PI * 2;
      // Each copy starts at the top, or at the front when the circle lies flat, and turns with it.
      return part.flat
        ? <group key={index} rotation={[0, turned, 0]}><group position={[0, 0, part.radius]}><Placed part={part.piece} /></group></group>
        : <group key={index} rotation={[0, 0, -turned]}><group position={[0, part.radius, 0]}><Placed part={part.piece} /></group></group>;
    });
  }
  return (
    <group position={part.at} rotation={radians(part.turn)}>
      {part.kind === "solid" ? <Solid part={part} /> : part.kind === "words" ? <Words part={part} /> : <Photo part={part} />}
    </group>
  );
}

type Controls = { getAzimuthalAngle: () => number; setAzimuthalAngle: (angle: number) => void; getPolarAngle: () => number; setPolarAngle: (angle: number) => void; update: () => void };

/** The object on a quiet stage. It is drawn only when something moves, so it costs nothing while it stands still. */
export default function TurnView({ parts, looks }: { parts: Part[]; looks: string }) {
  const calm = useCalm();
  const controls = useRef<Controls>(null);
  const [touched, setTouched] = useState(false);
  const [near, setNear] = useState(true);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const watch = new IntersectionObserver(([seen]) => setNear(seen?.isIntersecting ?? true));
    if (frame.current) watch.observe(frame.current);
    return () => watch.disconnect();
  }, []);
  const turn = (by: number, up = 0) => {
    const at = controls.current;
    if (!at) return;
    setTouched(true);
    at.setAzimuthalAngle(at.getAzimuthalAngle() + by);
    at.setPolarAngle(Math.min(2.9, Math.max(0.15, at.getPolarAngle() + up)));
    at.update();
  };
  const spinning = !calm && !touched && near;
  return (
    <figure className="wt-turn-around">
      <div ref={frame} className="wt-stage" role="img" aria-label={looks} onPointerDown={() => setTouched(true)}>
        <Canvas frameloop={spinning ? "always" : "demand"} dpr={[1, 2]} camera={{ position: [3.2, 2, 8], fov: 32 }} gl={{ antialias: true }}>
          <color attach="background" args={["#ece6da"]} />
          <ambientLight intensity={0.7} />
          <directionalLight position={[4, 7, 6]} intensity={1.8} />
          <directionalLight position={[-5, 3, -5]} intensity={0.7} />
          {/* A small room of lights for metal to shine in. Nothing is fetched. */}
          <Environment resolution={64} frames={1}>
            <color attach="background" args={["#8f8a82"]} />
            <Lightformer intensity={4} position={[0, 5, 3]} scale={[8, 3, 1]} rotation={[Math.PI / 2, 0, 0]} />
            <Lightformer intensity={3} position={[-5, 1, 3]} scale={[2, 6, 1]} rotation={[0, Math.PI / 2, 0]} />
            <Lightformer intensity={2.5} position={[5, 1, -2]} scale={[2, 6, 1]} rotation={[0, -Math.PI / 2, 0]} />
            <Lightformer intensity={2} position={[0, 1, 8]} scale={[6, 2, 1]} />
          </Environment>
          {/* Fits the camera to whatever was built, however big. */}
          <Bounds fit clip observe margin={1.25} maxDuration={0.01}>
            <group>{parts.map((part, index) => <Placed key={index} part={part} />)}</group>
          </Bounds>
          <OrbitControls ref={controls as never} makeDefault enablePan={false} enableZoom={false} autoRotate={spinning} autoRotateSpeed={1.6} />
        </Canvas>
      </div>
      <figcaption>
        <button type="button" className="wt-button" data-style="quiet" onClick={() => turn(-0.5)}>Turn left</button>
        <button type="button" className="wt-button" data-style="quiet" onClick={() => turn(Math.PI)}>The other side</button>
        <button type="button" className="wt-button" data-style="quiet" onClick={() => turn(0.5)}>Turn right</button>
      </figcaption>
    </figure>
  );
}
