"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useSpring } from "@react-spring/three";
import RAPIER, { type RigidBody, type World as RapierWorld } from "@dimforge/rapier3d-compat";
import type { Mesh } from "three";
import { useCalm } from "@/components/kit";
import { STUFF } from "@/shared/lab/motion";
import type { World3DConfig } from "./lab";

/*
 * The 3D view of a supported World: one ball, a ground or one ramp, and gravity straight down.
 * Rapier works out the falling and the contacts; the 2D lab stays the default and still runs, so its
 * meters and checks keep working. The module is loaded only when someone presses 3D, never on the
 * server, and it stops drawing when the tab or the block is out of sight.
 */

const FIXED = 1 / 120;
const MOST_STEPS = 24;
const stuffOf = (name: string) => STUFF[name as keyof typeof STUFF] ?? STUFF.wood;

function Surface({ surface }: { surface: NonNullable<World3DConfig["surface"]> }) {
  const turn = (surface.tilt * Math.PI) / 180;
  const [grip, , colour] = stuffOf(surface.stuff);
  return (
    <mesh
      position={[surface.at[0] + (Math.cos(turn) * surface.length) / 2 + Math.sin(turn) * 0.05, surface.at[1] + (Math.sin(turn) * surface.length) / 2 - Math.cos(turn) * 0.05, 0]}
      rotation={[0, 0, turn]}
      receiveShadow={false}
    >
      <boxGeometry args={[surface.length, 0.1, 5]} />
      <meshStandardMaterial color={colour} roughness={Math.max(0.15, Math.min(1, 1 - grip))} metalness={grip < 0.2 ? 0.15 : 0} />
    </mesh>
  );
}

/** The falling ball, stepped by Rapier while it is on screen and moving. */
function Falling({ config, paused, slow, reset }: { config: World3DConfig; paused: boolean; slow: boolean; reset: number }) {
  const world = useRef<RapierWorld | null>(null);
  const ball = useRef<RigidBody | null>(null);
  const mesh = useRef<Mesh>(null);
  const left = useRef(0);
  useEffect(() => {
    const [grip, bounce] = stuffOf(config.ball.stuff);
    const next = new RAPIER.World({ x: 0, y: -config.gravity, z: 0 });
    next.timestep = FIXED;
    // The ground is always there, under everything, as in the flat lab.
    const floor = next.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    next.createCollider(RAPIER.ColliderDesc.cuboid(80, 0.1, 40).setTranslation(0, -0.1, 0).setFriction(0.8).setRestitution(0.1), floor);
    if (config.surface) {
      const surface = config.surface;
      const turn = (surface.tilt * Math.PI) / 180;
      const [holding, springy] = stuffOf(surface.stuff);
      const body = next.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(
            surface.at[0] + (Math.cos(turn) * surface.length) / 2 + Math.sin(turn) * 0.05,
            surface.at[1] + (Math.sin(turn) * surface.length) / 2 - Math.cos(turn) * 0.05,
            0,
          )
          .setRotation({ x: 0, y: 0, z: Math.sin(turn / 2), w: Math.cos(turn / 2) }),
      );
      next.createCollider(RAPIER.ColliderDesc.cuboid(surface.length / 2, 0.05, 5).setFriction(holding).setRestitution(springy), body);
    }
    const falling = next.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(config.ball.at[0], config.ball.at[1], 0).setCcdEnabled(true),
    );
    next.createCollider(
      RAPIER.ColliderDesc.ball(config.ball.radius)
        .setMass(config.ball.mass)
        .setFriction(grip)
        .setRestitution(bounce)
        .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max),
      falling,
    );
    falling.setLinvel({ x: config.ball.moving[0], y: config.ball.moving[1], z: 0 }, true);
    world.current = next;
    ball.current = falling;
    left.current = 0;
    if (mesh.current) mesh.current.position.set(config.ball.at[0], config.ball.at[1], 0);
    return () => {
      world.current = null;
      ball.current = null;
      next.free();
    };
  }, [config, reset]);
  useFrame((_, delta) => {
    const running = world.current;
    const body = ball.current;
    if (!running || !body || paused) return;
    const pace = config.pace ?? 1;
    left.current += Math.min(delta, 0.05) * (slow ? 0.25 : 1) * Math.max(0.01, Math.min(pace, 60));
    let steps = 0;
    while (left.current >= FIXED && steps < MOST_STEPS) {
      running.timestep = FIXED;
      running.step();
      left.current -= FIXED;
      steps++;
    }
    if (!steps) return;
    const now = body.translation();
    const turn = body.rotation();
    if (mesh.current) {
      mesh.current.position.set(now.x, now.y, now.z);
      mesh.current.quaternion.set(turn.x, turn.y, turn.z, turn.w);
    }
  });
  const visual = Math.max(config.ball.radius, 0.3);
  return (
    <>
      <mesh position={[0, -0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[30, 24]} />
        <meshStandardMaterial color="#aebed6" roughness={0.95} />
      </mesh>
      <gridHelper args={[30, 30, "#8fa2c0", "#c7d3e5"]} position={[0, 0.005, 0]} />
      {/* The tower makes the height real: a pole beside the drop, with a metre mark for each step. */}
      <group position={[config.ball.at[0] - Math.max(0.7, visual * 1.8), 0, 0]}>
        <mesh position={[0, config.ball.at[1] / 2, 0]}>
          <cylinderGeometry args={[0.035, 0.05, config.ball.at[1], 8]} />
          <meshStandardMaterial color="#7f90aa" />
        </mesh>
        <mesh position={[0, config.ball.at[1], 0]}>
          <cylinderGeometry args={[Math.max(0.22, visual * 0.8), Math.max(0.22, visual * 0.8), 0.06, 18]} />
          <meshStandardMaterial color="#6f8098" />
        </mesh>
        {Array.from({ length: Math.min(12, Math.floor(config.ball.at[1])) }, (_, index) => (
          <mesh key={index} position={[0.14, index + 1, 0]}>
            <boxGeometry args={[0.26, 0.02, 0.02]} />
            <meshStandardMaterial color="#6f8098" />
          </mesh>
        ))}
      </group>
      {config.surface && <Surface surface={config.surface} />}
      <mesh ref={mesh} position={[config.ball.at[0], config.ball.at[1], 0]}>
        <sphereGeometry args={[visual, 24, 18]} />
        <meshStandardMaterial color={stuffOf(config.ball.stuff)[2]} roughness={0.4} metalness={0.05} />
      </mesh>
    </>
  );
}

/** A short spring from close up to the whole scene. Someone who asked for less movement gets the end. */
function Camera({ config, calm }: { config: World3DConfig; calm: boolean }) {
  const { camera } = useThree();
  const turn = config.surface ? (config.surface.tilt * Math.PI) / 180 : 0;
  const top = config.ball.at[1] + config.ball.radius;
  const surfaceWidth = config.surface ? config.surface.length * Math.abs(Math.cos(turn)) : 0;
  const surfaceHigh = config.surface ? config.surface.length * Math.abs(Math.sin(turn)) : 0;
  const height = Math.max(top, surfaceHigh, 3);
  const centre = config.surface && surfaceWidth > 0 ? config.surface.at[0] + (Math.cos(turn) * config.surface.length) / 2 : config.ball.at[0];
  const focus: [number, number, number] = [centre, Math.max(height * 0.45, 1.4), 0];
  const distance = Math.max(7, height * 1.5, surfaceWidth * 0.8);
  const end: [number, number, number] = [centre + distance * 0.45, Math.max(5, height * 1.15 + 1.5), distance];
  const start: [number, number, number] = [end[0] * 0.45, end[1] * 0.55, end[2] * 0.55];
  const spring = useSpring({ from: { t: 0 }, to: { t: 1 }, immediate: calm, config: { tension: 170, friction: 26 } });
  useFrame(() => {
    const at = calm ? 1 : Number(spring.t.get());
    const mix = (from: number, to: number) => from + (to - from) * Math.max(0, Math.min(1, at));
    camera.position.set(mix(start[0], end[0]), mix(start[1], end[1]), mix(start[2], end[2]));
    camera.lookAt(focus[0], focus[1], focus[2]);
  });
  return null;
}

export function World3D({ config, paused, slow, reset, label }: { config: World3DConfig; paused: boolean; slow: boolean; reset: number; label: string }) {
  const calm = useCalm();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [seen, setSeen] = useState(true);
  const [awake, setAwake] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let gone = false;
    void RAPIER.init().then(
      () => !gone && setReady(true),
      () => !gone && setFailed(true),
    );
    return () => void (gone = true);
  }, []);
  useEffect(() => {
    const target = box.current;
    if (!target) return;
    const show = () => setAwake(document.visibilityState !== "hidden");
    show();
    document.addEventListener("visibilitychange", show);
    let watch: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      watch = new IntersectionObserver(([one]) => setSeen(one?.isIntersecting ?? true), { threshold: 0.05 });
      watch.observe(target);
    }
    return () => {
      document.removeEventListener("visibilitychange", show);
      watch?.disconnect();
    };
  }, []);
  const active = ready && seen && awake && !paused;
  return (
    <div className="wt-world wt-world3d" ref={box} role="img" aria-label={label}>
      {failed ? (
        <p className="wt-text">This device can&apos;t show it in 3D. Turn 3D off to use the flat experiment.</p>
      ) : !ready ? (
        <p className="wt-waiting">Setting it up…</p>
      ) : (
        <Canvas
          dpr={[1, 1.5]}
          frameloop={active ? "always" : "demand"}
          camera={{ position: [4, 3, 7], fov: 45, near: 0.1, far: 500 }}
          gl={{ antialias: true, powerPreference: "low-power" }}
        >
          <color attach="background" args={["#eef1fb"]} />
          <ambientLight intensity={0.75} />
          <directionalLight position={[6, 9, 6]} intensity={1.35} />
          <Camera config={config} calm={calm} />
          <Falling config={config} paused={!active} slow={slow} reset={reset} />
        </Canvas>
      )}
    </div>
  );
}
