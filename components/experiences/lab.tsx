"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { defineComponent, useIsStreaming } from "@openuidev/react-lang";
import { Pause, Play, RotateCcw } from "lucide-react";
import { animate } from "animejs";
import { z } from "zod/v4";
import { listOf, shown, useCalm } from "@/components/kit";
import { tidy } from "@/shared/lab/flows";
import { worldFrom } from "@/shared/lab/items";
import { MEASURE_NAMES, MEASURES, type Measure, type World as LabWorld } from "@/shared/lab/types";
import type { Lab } from "@/shared/lab";
import { follow, paint, shapeOfPanel, type View } from "./lab-paint";
import { inWorld } from "./lab-parts";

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
  const box = useRef<HTMLDivElement>(null);
  const labs = useRef<Lab[]>([]);
  const spots = useRef<{ id: string; at: [number, number]; r: number }[][]>([]);
  const key = JSON.stringify(given);
  // Someone who asked for less movement starts it themselves.
  const runs = playing ?? !calm;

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
      const canvases = [...(box.current?.querySelectorAll("canvas") ?? [])];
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
  };
  let canvas = -1;
  return (
    <figure className="wt-lab" ref={box}>
      {!ready && <p className="wt-waiting">Setting it up…</p>}
      {ready && !streaming && ready.wrong.length > 0 && <p className="wt-notice" role="alert">{ready.wrong[0]}</p>}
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
      {ready && (
        <div className="wt-lab-bar">
          <button type="button" aria-label={runs ? "Pause" : "Play"} onClick={() => setPlaying(!runs)}>{runs ? <Pause aria-hidden /> : <Play aria-hidden />}</button>
          <button type="button" aria-label="Start again" onClick={again}><RotateCcw aria-hidden /></button>
          <button type="button" aria-pressed={slow} onClick={() => setSlow(!slow)}>Slow</button>
          {moves && <button type="button" aria-pressed={forces} onClick={() => setForces(!forces)}>Show the pushes</button>}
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
