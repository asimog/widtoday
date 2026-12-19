"use client";

import { Component, createContext, lazy, Suspense, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { defineComponent, useIsStreaming } from "@openuidev/react-lang";
import { Pause, Play, RotateCcw } from "lucide-react";
import { animate } from "animejs";
import { z } from "zod/v4";
import { listOf, shown, useCalm } from "@/components/kit";
import { tidy } from "@/shared/lab/flows";
import { worldFrom } from "@/shared/lab/items";
import { MEASURE_NAMES, MEASURES, number, ofKind, point, within, word, type Measure, type Vec, type World as LabWorld } from "@/shared/lab/types";
import type { Lab } from "@/shared/lab";
import { follow, paint, shapeOfPanel, type View } from "./lab-paint";
import { inWorld } from "./lab-parts";

/** The 3D view is its own module, so a screen that never presses 3D never loads it. */
const World3D = lazy(() => import("./world3d").then(({ World3D: View }) => ({ default: View })));

/** A device without WebGL still has the 2D lab; the 3D view says so instead of breaking the screen. */
class Drawing3D extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? <p className="wt-text">This device can&apos;t show it in 3D. Turn 3D off to use the flat experiment.</p> : this.props.children;
  }
}

/** The most time one picture may move on by, so a page that was hidden doesn't rush to catch up. */
const LONGEST = 0.05;
/** Meters are read this often, in pictures. Faster than anyone can read would only be a blur. */
const READ_EVERY = 8;

/**
 * A ring that flashes out where something hits or suddenly slows, so an impact can be seen. anime.js
 * moves its size and fade; the canvas draws it each picture. Only how it looks: nothing in the world changes.
 */
type Burst = { x: number; y: number; r: number; alpha: number; colour: string };
const BURST_COLOURS = ["#ffd166", "#7d86ff", "#4ccb7a", "#ff7a6e"];
function drawBursts(canvas: HTMLCanvasElement, bursts: Burst[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  for (const each of bursts) {
    if (each.alpha <= 0.01) continue;
    ctx.save();
    ctx.globalAlpha = each.alpha;
    ctx.strokeStyle = each.colour;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(each.x, each.y, each.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = each.alpha * 0.35;
    ctx.fillStyle = each.colour;
    ctx.beginPath();
    ctx.arc(each.x, each.y, each.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

type Running = { name: string; lab: Lab };
/** Where a world and what measures it meet. Each discovery has one. */
class Bench {
  worlds: Running[] = [];
  private heard = new Set<() => void>();
  count = 0;
  /** Goes up when everything begins again, so a graph does too. */
  began = 0;
  subscribe = (tell: () => void) => (this.heard.add(tell), () => void this.heard.delete(tell));
  tell = () => {
    this.count++;
    for (const each of this.heard) each();
  };
  put(worlds: Running[]) {
    this.worlds = worlds;
    this.began++;
    this.tell();
  }
}
const BenchContext = createContext<Bench | null>(null);
export function LabBench({ children }: { children: ReactNode }) {
  const [bench] = useState(() => new Bench());
  return <BenchContext value={bench}>{children}</BenchContext>;
}
const still = () => () => {};
function useBench() {
  const bench = useContext(BenchContext);
  useSyncExternalStore(bench?.subscribe ?? still, () => bench?.count ?? 0, () => 0);
  return bench;
}

function unitOf(measure: Measure, value: number): string {
  if (measure === "orbit time" && value > 730) return `${tidy(value / 365.25)} years`;
  return `${tidy(value)} ${MEASURES[measure]}`.trim();
}

/** What the 3D view can show: one ball, a ground or one ramp, and gravity straight down. */
export type World3DConfig = {
  gravity: number;
  pace: number | null;
  ball: { id: string; mass: number; radius: number; at: Vec; moving: Vec; stuff: string };
  surface: { at: Vec; length: number; tilt: number; stuff: string } | null;
};

const PLAIN_3D = ["Thing", "Surface", "Gravity"];

/**
 * The 3D view is not a second simulator for everything. It is offered only when the world is the
 * one shape Rapier can show honestly in three dimensions: a ball falling onto the ground or a ramp,
 * under gravity that points down. Anything else keeps the 2D lab. `null` means no 3D.
 */
export function world3dFor(world: LabWorld | null | undefined): World3DConfig | null {
  if (!world || !Array.isArray(world.items) || !world.items.length) return null;
  if (world.items.some((each) => !PLAIN_3D.includes(each.is))) return null;
  const things = ofKind(world.items, "Thing");
  const surfaces = ofKind(world.items, "Surface");
  const gravities = ofKind(world.items, "Gravity");
  if (things.length !== 1 || surfaces.length > 1 || gravities.length > 1) return null;
  const thing = things[0]!;
  const surface = surfaces[0] ?? null;
  const law = gravities[0];
  // Between-things gravity is the sky, not a falling ball.
  if (law && word(law.kind) && word(law.kind) !== "down") return null;
  const gravity = within(number(law?.strength, 9.81), 0, 300);
  if (!(gravity > 0)) return null;
  // A box or another shape needs a different collider, so it stays in 2D.
  if (word(thing.shape) === "box") return null;
  const on = word(thing.on);
  if (on && (!surface || word(surface.id) !== on)) return null;
  const mass = within(number(thing.kilograms, 1), 0.0001, 1e9);
  // With no size given, more of the same stuff takes more room. This is the same rule as motion.ts.
  const side = within(Math.cbrt(mass / 500) * 1.2, 0.15, 4);
  const size: Vec = Array.isArray(thing.size) ? point(thing.size, [side, side]) : [side, side];
  const radius = Math.max(0.01, within(size[0] ?? side, 0.02, 400) / 2);
  const length = surface ? within(number(surface.length, 4), 0.1, 200) : 0;
  const tilt = surface ? within(number(surface.tilt, 0), -90, 90) : 0;
  const lean = (tilt * Math.PI) / 180;
  const along = surface ? within(number(thing.along, tilt > 0 ? length - radius : radius), 0, length) : 0;
  const left: Vec = surface ? point(surface.at) : [0, 0];
  const at: Vec = surface && on
    ? [left[0] + Math.cos(lean) * along - Math.sin(lean) * (radius + 0.002), left[1] + Math.sin(lean) * along + Math.cos(lean) * (radius + 0.002)]
    : point(thing.at, [0, 2]);
  return {
    gravity,
    pace: typeof world.pace === "number" && world.pace > 0 ? world.pace : null,
    ball: {
      id: word(thing.id) || "Ball",
      mass,
      radius,
      at: [at[0], Math.max(at[1], radius)],
      moving: point(thing.moving),
      stuff: word(thing.stuff) || "wood",
    },
    surface: surface ? { at: point(surface.at), length, tilt, stuff: word(surface.stuff) || "wood" } : null,
  };
}

/** Runs one world, or two beside each other on one clock. */
function Running({ given, names, looks }: { given: LabWorld[]; names: string[]; looks: string }) {
  const bench = useContext(BenchContext);
  const streaming = useIsStreaming();
  const calm = useCalm();
  const [playing, setPlaying] = useState<boolean | null>(null);
  const [slow, setSlow] = useState(false);
  const [forces, setForces] = useState(false);
  const [ready, setReady] = useState<{ labs: Lab[]; wrong: string[] } | null>(null);
  const [said, setSaid] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [shapes, setShapes] = useState<number[][]>([]);
  const [restarted, setRestarted] = useState(0);
  const [threeD, setThreeD] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const labs = useRef<Lab[]>([]);
  const spots = useRef<{ id: string; at: [number, number]; r: number }[][]>([]);
  const key = JSON.stringify(given);
  // Someone who asked for less movement starts it themselves.
  const runs = playing ?? !calm;
  // The 3D view is offered only for the world it can truly show. Everything else keeps the 2D lab.
  // A slid value changes `key`, so the 3D world is rebuilt then and only then.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const three = useMemo(() => (given.length === 1 ? world3dFor(given[0]!) : null), [key]);
  const can3d = three !== null && ready !== null && ready.wrong.length === 0;
  const showing3d = threeD && can3d;

  useEffect(() => {
    let gone = false;
    const worlds = JSON.parse(key) as LabWorld[];
    if (!worlds.length || worlds.every((each) => !each.items.length)) return;
    void (async () => {
      const { Lab: Starts } = await import("@/shared/lab");
      if (labs.current.length === worlds.length) {
        // A slid value reaches what is already running.
        const how = await Promise.all(labs.current.map((each, index) => each.change(worlds[index]!)));
        if (!gone && how.includes("again")) {
          labs.current.forEach((each) => each.restart());
          bench?.put(labs.current.map((lab, index) => ({ name: names[index] ?? "", lab })));
        }
      } else {
        const now = new Date();
        const made = await Promise.all(worlds.map((each) => Starts.start(each, now)));
        if (gone) return;
        labs.current = made;
        bench?.put(made.map((lab, index) => ({ name: names[index] ?? "", lab })));
      }
      if (gone) return;
      setShapes(labs.current.map((each) => each.panels({ forces: false, trails: false }).map(shapeOfPanel)));
      setReady({ labs: labs.current, wrong: labs.current.flatMap((each) => each.wrong) });
    })().catch(() => !gone && setReady({ labs: [], wrong: ["This couldn't be started on this device."] }));
    return () => void (gone = true);
    // Names only ever change with the worlds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bench, key, streaming]);

  useEffect(() => {
    if (!ready?.labs.length) return;
    let frame = 0;
    let count = 0;
    let last: number | null = null;
    let seen = true;
    const views = new Map<HTMLCanvasElement, View>();
    // Where each named thing was, and how fast it went, so a sudden stop shows as a burst.
    const motion = new Map<string, { at: [number, number]; speed: number }>();
    const bursts = new Map<HTMLCanvasElement, Burst[]>();
    let flashes = 0;
    const watch = new IntersectionObserver(([one]) => void (seen = one?.isIntersecting ?? true));
    if (box.current) watch.observe(box.current);
    const show = (now: number) => {
      frame = requestAnimationFrame(show);
      const by = last === null ? 0 : Math.min((now - last) / 1000, LONGEST);
      last = now;
      if (!seen) return;
      const all = labs.current;
      if (runs) for (const each of all) each.run(by * (slow ? 0.25 : 1), 3000);
      const canvases = [...(box.current?.querySelectorAll<HTMLCanvasElement>(".wt-worlds canvas") ?? [])];
      let at = 0;
      spots.current = [];
      for (const each of all) {
        for (const panel of each.panels({ forces, trails: true })) {
          const canvas = canvases[at++];
          if (!canvas?.clientWidth) continue;
          const view = follow(views.get(canvas) ?? null, panel);
          views.set(canvas, view);
          const px = paint(canvas, panel, view);
          const scale = Math.abs(px([1, 0])[0] - px([0, 0])[0]);
          spots.current[at - 1] = panel.named.map((one) => ({ id: one.id, at: px(one.at), r: Math.max(one.r * scale, 22) }));
          if (runs && by > 0 && !calm) {
            for (const one of spots.current[at - 1]!) {
              const key = `${at}:${one.id}`;
              const was = motion.get(key);
              const speed = was ? Math.hypot(one.at[0] - was.at[0], one.at[1] - was.at[1]) / by : 0;
              // Fast, then suddenly much slower: it hit something.
              if (was && was.speed > 140 && speed < was.speed * 0.35) {
                const burst: Burst = { x: one.at[0], y: one.at[1], r: one.r * 0.4, alpha: 0.9, colour: BURST_COLOURS[flashes++ % BURST_COLOURS.length]! };
                const list = bursts.get(canvas) ?? [];
                list.push(burst);
                bursts.set(canvas, list.slice(-12));
                animate(burst, { r: one.r * 2.6, alpha: 0, duration: 650, ease: "outExpo" });
              }
              motion.set(key, { at: one.at, speed });
            }
          }
          drawBursts(canvas, bursts.get(canvas) ?? []);
        }
      }
      if (count++ % READ_EVERY === 0) {
        if (runs) bench?.tell();
        setSaid(all.flatMap((each) => each.said).join(" "));
      }
    };
    frame = requestAnimationFrame(show);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [bench, calm, forces, ready, runs, slow]);

  const moves = ready?.labs.some((each) => each.laws.includes("motion"));
  const again = () => {
    labs.current.forEach((each) => each.restart());
    bench?.put(labs.current.map((lab, index) => ({ name: names[index] ?? "", lab })));
    setPlaying(true);
    setSaid("");
    setRestarted((count) => count + 1);
  };
  let canvas = -1;
  return (
    <figure className="wt-lab" ref={box}>
      {!ready && <p className="wt-waiting">Setting it up…</p>}
      {ready && !streaming && ready.wrong.length > 0 && <p className="wt-notice" role="alert">{ready.wrong[0]}</p>}
      {showing3d && three ? (
        <Drawing3D>
          <Suspense fallback={<div className="wt-world wt-world3d"><p className="wt-waiting">Setting it up…</p></div>}>
            <World3D config={three} paused={!runs} slow={slow} reset={restarted} label={looks || "The experiment in 3D"} />
          </Suspense>
        </Drawing3D>
      ) : (
        <div className="wt-worlds" data-two={given.length > 1 || undefined}>
          {shapes.map((panels, world) => (
            <div key={world}>
              {names[world] && <strong>{names[world]}</strong>}
              {panels.map((tall, index) => {
                const mine = ++canvas;
                return (
                  <canvas
                    key={index} className="wt-world" role="img" aria-label={looks || "A running experiment"} style={{ aspectRatio: `1 / ${tall}` }}
                    onClick={(event) => {
                      const edge = event.currentTarget.getBoundingClientRect();
                      const [x, y] = [event.clientX - edge.left, event.clientY - edge.top];
                      const near = (spots.current[mine] ?? []).map((one) => ({ id: one.id, far: Math.hypot(one.at[0] - x, one.at[1] - y) - one.r })).sort((a, b) => a.far - b.far)[0];
                      setPicked(near && near.far < 0 ? near.id : null);
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      )}
      {ready && (
        <div className="wt-lab-bar">
          <button type="button" aria-label={runs ? "Pause" : "Play"} onClick={() => setPlaying(!runs)}>{runs ? <Pause aria-hidden /> : <Play aria-hidden />}</button>
          <button type="button" aria-label="Start again" onClick={again}><RotateCcw aria-hidden /></button>
          <button type="button" aria-pressed={slow} onClick={() => setSlow(!slow)}>Slow</button>
          {can3d && <button type="button" aria-pressed={showing3d} onClick={() => setThreeD(!showing3d)}>3D</button>}
          {moves && !showing3d && <button type="button" aria-pressed={forces} onClick={() => setForces(!forces)}>Show the pushes</button>}
        </div>
      )}
      {said && <p className="wt-lab-said" role="status">{said}</p>}
      {picked && <About id={picked} onClose={() => setPicked(null)} />}
    </figure>
  );
}

/** What can be measured about one thing, when it is pressed. */
function About({ id, onClose }: { id: string; onClose: () => void }) {
  const bench = useBench();
  const found = (bench?.worlds ?? []).flatMap(({ lab }) => MEASURE_NAMES.flatMap((measure) => {
    const value = lab.read(id, measure);
    return value === null ? [] : [{ measure, value }];
  })).slice(0, 6);
  return (
    <div className="wt-lab-about" role="status">
      <strong>{id}</strong>
      <dl>{found.map(({ measure, value }, index) => <div key={index}><dt>{measure}</dt><dd>{unitOf(measure, value)}</dd></div>)}</dl>
      <button type="button" className="wt-button" data-style="quiet" onClick={onClose}>OK</button>
    </div>
  );
}

const worldProps = z.object({
  things: z.array(z.union([...inWorld])).min(1).max(60).describe("what is in it, and the laws that aren't as on Earth"),
  looks: z.string().describe("what can be seen happening, for someone who can't see it"),
  pace: z.number().min(0).optional().describe("how much of its time passes each second. Leave out unless it matters: seconds for things that move, days for planets"),
});
export const World = defineComponent({
  name: "World",
  description: "An experiment that really runs. Say what is in it; the simulator works out everything that happens. Things can be pressed, paused and slowed.",
  props: worldProps,
  component: function WorldView({ props }) {
    const given = useMemo(() => [worldFrom(props as Record<string, unknown>)], [props]);
    return <Running given={given} names={[]} looks={shown(props.looks)} />;
  },
});
export const Compare = defineComponent({
  name: "Compare",
  description: "The same World twice on one clock, with one thing different, such as on Earth and on the Moon.",
  props: z.object({ first_name: z.string().max(30), first: World.ref, second_name: z.string().max(30), second: World.ref }),
  component: function CompareView({ props }) {
    const worlds = [props.first, props.second].map((each) => (each as unknown as { props?: Record<string, unknown> } | null)?.props ?? {});
    return <Running given={worlds.map(worldFrom)} names={[shown(props.first_name), shown(props.second_name)]} looks={worlds.map((each) => shown(each.looks)).join(" ")} />;
  },
});

const measures = z.enum(MEASURE_NAMES);
export const Meter = defineComponent({
  name: "Meter",
  description: "Measures the running World. Never write a result yourself; let this show it.",
  props: z.object({ label: z.string().max(70), thing: z.string().describe("the name of what is measured: a Thing, RealBody, Amount, Wheel, Warm, Bulb, Lens, Gas, or \"battery\""), measures }),
  component: function MeterView({ props }) {
    const bench = useBench();
    const worlds = bench?.worlds ?? [];
    const measure = props.measures as Measure;
    const values = worlds.map(({ name, lab }) => ({ name, value: measure in MEASURES ? lab.read(shown(props.thing), measure) : null }));
    return (
      <dl className="wt-stat wt-meter">
        <dt>{shown(props.label)}</dt>
        {(values.length ? values : [{ name: "", value: null }]).map(({ name, value }, index) => <dd key={index}>{name && <small>{name} </small>}{value === null ? <span className="wt-not-yet">Not yet</span> : <Gliding value={value} say={(each) => unitOf(measure, each)} />}</dd>)}
      </dl>
    );
  },
});

/** A reading that glides to its new value with anime.js, instead of jumping. */
function Gliding({ value, say }: { value: number; say: (value: number) => string }) {
  const calm = useCalm();
  const shown = useRef<HTMLSpanElement>(null);
  const now = useRef({ value });
  useEffect(() => {
    const target = shown.current;
    if (!target) return;
    if (calm || !Number.isFinite(value)) {
      now.current.value = value;
      target.textContent = say(value);
      return;
    }
    const run = animate(now.current, { value, duration: 420, ease: "outQuad", onUpdate: () => void (target.textContent = say(now.current.value)) });
    return () => void run.pause();
  }, [calm, say, value]);
  return <span ref={shown}>{say(value)}</span>;
}

const LINES = ["#7d86ff", "#ff8a5c", "#4ccb7a", "#c08bff"];
export const Graph = defineComponent({
  name: "Graph",
  description: "Draws how something measured changes while the World runs. At most one.",
  props: z.object({ label: z.string().max(70), things: z.array(z.string()).min(1).max(4), measures }),
  component: function GraphView({ props }) {
    const bench = useBench();
    const measure = props.measures as Measure;
    const things = listOf(props.things).map(shown);
    const kept = useRef<{ began: number; at: number; lines: Map<string, [number, number][]> }>({ began: -1, at: -1, lines: new Map() });
    const [drawn, setDrawn] = useState<{ name: string; points: [number, number][] }[]>([]);
    const count = bench?.count ?? 0;
    useEffect(() => {
      if (!bench?.worlds.length) return;
      const now = bench.worlds[0]!.lab.ran;
      if (kept.current.began !== bench.began || now < kept.current.at) kept.current = { began: bench.began, at: -1, lines: new Map() };
      if (now === kept.current.at) return;
      kept.current.at = now;
      for (const { name, lab } of bench.worlds) {
        for (const thing of things) {
          const value = lab.read(thing, measure);
          if (value === null) continue;
          const key = [name, thing].filter(Boolean).join(": ");
          const line = kept.current.lines.get(key) ?? [];
          line.push([now, value]);
          // Halved when it grows long, so the whole story stays on the page.
          kept.current.lines.set(key, line.length > 400 ? line.filter((_, at) => at % 2 === 0) : line);
        }
      }
      // It follows a world that runs outside React.
      setDrawn([...kept.current.lines].map(([name, points]) => ({ name, points })));
      // eslint-disable-next-line react-hooks/exhaustive-deps -- A new count is the only thing that brings new values.
    }, [count]);
    const all = drawn.flatMap((each) => each.points);
    const [last, low, high] = [Math.max(...all.map((each) => each[0]), 1), Math.min(0, ...all.map((each) => each[1])), Math.max(...all.map((each) => each[1]), 1e-9)];
    const to = ([at, value]: [number, number]) => `${((at / last) * 300).toFixed(1)},${(112 - ((value - low) / (high - low || 1)) * 104).toFixed(1)}`;
    return (
      <figure className="wt-graph" role="img" aria-label={`${shown(props.label)}. ${drawn.map((each) => `${each.name} is ${unitOf(measure, each.points.at(-1)?.[1] ?? 0)}`).join(". ")}`}>
        <figcaption>{shown(props.label)} <small>{all.length > 0 && `up to ${unitOf(measure, high)}`}</small></figcaption>
        <svg viewBox="0 0 300 116" preserveAspectRatio="none" aria-hidden>
          <path d="M0 112H300" stroke="#c9c7dd" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {drawn.map((each, index) => <polyline key={each.name} points={each.points.map(to).join(" ")} fill="none" stroke={LINES[index % LINES.length]} strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
        </svg>
        {drawn.length > 1 && <p>{drawn.map((each, index) => <span key={each.name}><i style={{ background: LINES[index % LINES.length] }} />{each.name}</span>)}</p>}
      </figure>
    );
  },
});

export const Guess = defineComponent({
  name: "Guess",
  description: "Asks what someone thinks will happen, before they try it. It is never marked or scored.",
  props: z.object({ question: z.string().max(120), answers: z.array(z.string().max(50)).min(2).max(4) }),
  component: function GuessView({ props }) {
    const [picked, setPicked] = useState<string | null>(null);
    return (
      <div className="wt-guess" role="group" aria-label={shown(props.question)}>
        <p>{picked ? `You think: ${picked}. Now try it and see.` : shown(props.question)}</p>
        {!picked && <div>{listOf(props.answers).map(shown).map((each) => <button key={each} type="button" className="wt-button" data-style="quiet" onClick={() => setPicked(each)}>{each}</button>)}</div>}
      </div>
    );
  },
});
