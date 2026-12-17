"use client";

import { Component, createContext, Fragment, lazy, Suspense, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { action, createLibrary, defineComponent, reactive, useStateField } from "@openuidev/react-lang";
import Matter from "matter-js";
import { z } from "zod/v4";
import { curve, FACT_KINDS, SPACE_STOPS, TOPICS, topics, type Topic, type TopicName } from "@/shared/science";
import { listOf, piecesOf, shown, usePress } from "@/components/kit";
import { FormulaPicture } from "./formula-picture";
import { Photo } from "@/components/basic/catalogue";
import { Slider } from "@/components/basic/components";
import { Choice } from "@/components/basic/family";
import { Callout, Switch } from "@/components/basic/layout";
import { Compare, Graph, Guess, LabBench, Meter, World } from "./lab";
import { worldParts } from "./lab-parts";
import type { ModelFlow, ModelPart } from "./inside-3d";

/** A molecule's shape, from PubChem through our server. The app gives this; nothing here fetches by itself. */
export type MoleculeFacts = { found: boolean; source: string; name?: string; formula?: string; one_molecule?: boolean; atoms?: { element: string; x: number; y: number; z: number }[]; bonds?: { from: number; to: number; order: number }[] };
export const LookUpMolecule = createContext<(name: string) => Promise<MoleculeFacts>>(() => Promise.reject(new Error("Not connected")));

const Curve = lazy(() => import("./curve"));
const EngineView = lazy(() => import("./inside-3d").then((found) => ({ default: found.EngineView })));
const HeartView = lazy(() => import("./inside-3d").then((found) => ({ default: found.HeartView })));
const VolcanoView = lazy(() => import("./inside-3d").then((found) => ({ default: found.VolcanoView })));
const SpaceView = lazy(() => import("./inside-3d").then((found) => ({ default: found.SpaceView })));
const ModelView = lazy(() => import("./inside-3d").then((found) => ({ default: found.ModelView })));

const WIDTH = 360;
const FLOOR = 300;
type Falling = { emoji?: string; kilograms?: number; bounce?: number; flutter?: number };

export const Body = defineComponent({
  name: "Body",
  description: "One thing that falls, bounces and collides.",
  props: z.object({
    emoji: z.string().describe("what it looks like, such as 🪶"),
    kilograms: z.number(),
    bounce: z.number().describe("0 for clay, 0.5 for a football, 0.9 for a rubber ball"),
    flutter: z.number().describe("how much air slows it: 0 for a stone, 1 for a feather"),
  }),
  component: () => null,
});

export const FallingThings = defineComponent({
  name: "FallingThings",
  description: "A physics engine. Things are dropped side by side and really fall, bounce and collide.",
  props: z.object({
    bodies: z.array(Body.ref),
    gravity: z.number().describe("metres per second squared: Earth 9.8, Moon 1.6, Mars 3.7, Jupiter 24.8"),
    air: z.number().describe("0 for none, 1 for Earth"),
  }),
  component: function FallingThingsView({ props }) {
    const box = useRef<HTMLDivElement>(null);
    const engine = useRef<Matter.Engine | null>(null);
    const frame = useRef<HTMLDivElement>(null);
    // The world is always the same size, so things fall the same way on every phone. Only the picture shrinks.
    const [fits, setFits] = useState(1);
    useEffect(() => {
      if (!frame.current) return;
      const watch = new ResizeObserver(([seen]) => setFits(Math.min(1, seen!.contentRect.width / WIDTH)));
      watch.observe(frame.current);
      return () => watch.disconnect();
    }, []);
    const [drop, dropAgain] = useState(0);
    const [times, setTimes] = useState<(number | null)[]>([]);
    const bodies = piecesOf(props.bodies, "Body").map((piece) => piece.props as Falling);
    const key = JSON.stringify(bodies);
    const gravity = Number(props.gravity ?? 9.8);
    const air = Number(props.air ?? 1);

    useEffect(() => {
      const made = Matter.Engine.create();
      engine.current = made;
      const given = JSON.parse(key) as Falling[];
      const balls = given.map((each, index) =>
        Matter.Bodies.circle(((index + 1) * WIDTH) / (given.length + 1), 34, 22, {
          restitution: Math.min(0.95, Math.max(0, Number(each.bounce) || 0)), friction: 0.05, frictionAir: 0, mass: Math.max(0.01, Number(each.kilograms) || 1),
        }),
      );
      const walls = { isStatic: true };
      Matter.Composite.add(made.world, [
        ...balls,
        Matter.Bodies.rectangle(WIDTH / 2, FLOOR + 30, WIDTH * 3, 60, walls),
        Matter.Bodies.rectangle(-30, FLOOR / 2, 60, FLOOR * 3, walls),
        Matter.Bodies.rectangle(WIDTH + 30, FLOOR / 2, 60, FLOOR * 3, walls),
      ]);
      const landed: (number | null)[] = given.map(() => null);
      let frame = 0;
      let steps = 0;
      const step = () => {
        Matter.Engine.update(made, 1000 / 60);
        steps++;
        balls.forEach((ball, index) => {
          const shownBall = box.current?.children[index] as HTMLElement | undefined;
          if (shownBall) shownBall.style.transform = `translate(${ball.position.x - 22}px, ${ball.position.y - 22}px) rotate(${ball.angle}rad)`;
          if (landed[index] === null && ball.position.y > FLOOR - 24) {
            landed[index] = steps / 60;
            setTimes([...landed]);
          }
        });
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
      return () => {
        cancelAnimationFrame(frame);
        Matter.Engine.clear(made);
        engine.current = null;
      };
    }, [key, drop]);

    // Moving a slider changes the world without dropping everything again.
    useEffect(() => {
      const made = engine.current;
      if (!made) return;
      made.gravity.scale = 0.001;
      made.gravity.y = gravity / 9.8;
      Matter.Composite.allBodies(made.world).forEach((each, index) => {
        if (!each.isStatic) each.frictionAir = 0.14 * air * Math.max(0, Math.min(1, Number(bodies[index]?.flutter) || 0));
      });
    });

    return (
      <figure className="wt-engine">
        <div ref={frame} className="wt-fall-frame" style={{ blockSize: (FLOOR + 10) * fits }}>
        <div ref={box} className="wt-fall" style={{ inlineSize: WIDTH, blockSize: FLOOR, scale: fits }} role="img" aria-label={`${bodies.length} things falling`}>
          {bodies.map((each, index) => (
            // eslint-disable-next-line @next/next/no-img-element -- A small drawing from our own address.
            <img key={index} src={`/art/${encodeURIComponent(shown(each.emoji))}`} alt="" width={44} height={44} />
          ))}
        </div>
        </div>
        <figcaption aria-live="polite">
          {bodies.map((each, index) => (
            <span key={index}>
              {/* eslint-disable-next-line @next/next/no-img-element -- Phones that lack the newest emoji still show it. */}
              <img src={`/art/${encodeURIComponent(shown(each.emoji))}`} alt={shown(each.emoji)} width={24} height={24} /> {times[index] ? `${times[index]!.toFixed(1)} seconds` : "…"}
            </span>
          ))}
        </figcaption>
        <button type="button" className="wt-button" onClick={() => (setTimes([]), dropAgain(drop + 1))}>
          Drop again
        </button>
      </figure>
    );
  },
});

/** 3Dmol wants an SDF file. Ours comes as atoms and bonds, so this writes one. */
function sdf({ atoms = [], bonds = [] }: MoleculeFacts) {
  const fixed = (value: number) => value.toFixed(4).padStart(10);
  const three = (value: number) => String(value).padStart(3);
  const zero = Math.min(...bonds.flatMap((bond) => [bond.from, bond.to]), 1) === 0 ? 1 : 0;
  return [
    "", "", "",
    `${three(atoms.length)}${three(bonds.length)}  0  0  0  0  0  0  0  0999 V2000`,
    ...atoms.map((atom) => `${fixed(atom.x)}${fixed(atom.y)}${fixed(atom.z)} ${atom.element.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
    ...bonds.map((bond) => `${three(bond.from + zero)}${three(bond.to + zero)}${three(bond.order)}  0`),
    "M  END", "$$$$",
  ].join("\n");
}

export const Molecule = defineComponent({
  name: "Molecule",
  description: "A real molecule to turn around with a finger. Its shape and formula come from PubChem by its name.",
  props: z.object({ name: z.string().describe("its usual chemical name, such as caffeine or table sugar's, sucrose"), look: z.enum(["ball and stick", "space filling"]).optional() }),
  component: function MoleculeView({ props }) {
    const lookUp = useContext(LookUpMolecule);
    const box = useRef<HTMLDivElement>(null);
    const name = shown(props.name).trim();
    const look = props.look ?? "ball and stick";
    const [facts, setFacts] = useState<MoleculeFacts | "failed" | null>(null);
    useEffect(() => {
      if (!name) return;
      let gone = false;
      let clear = () => {};
      void (async () => {
        const [three, found] = await Promise.all([import("3dmol"), lookUp(name)]);
        if (gone) return;
        setFacts(found);
        if (!found.found || !found.atoms?.length || !box.current) return;
        const viewer = three.createViewer(box.current, { backgroundColor: "#14124a" });
        viewer.addModel(sdf(found), "sdf");
        viewer.setStyle({}, look === "space filling" ? { sphere: {} } : { stick: { radius: 0.14 }, sphere: { scale: 0.28 } });
        viewer.zoomTo();
        // A few atoms would otherwise float far away.
        if (found.atoms.length < 8) viewer.zoom(2);
        viewer.render();
        clear = () => viewer.clear();
      })().catch(() => !gone && setFacts("failed"));
      return () => {
        gone = true;
        clear();
      };
    }, [look, lookUp, name]);
    const known = facts && facts !== "failed" ? facts : null;
    return (
      <figure className="wt-engine">
        <div ref={box} className="wt-molecule" role="img" aria-label={`The molecule ${name}${known?.formula ? `, ${known.formula}` : ""}`} />
        <figcaption>
          {facts === null && "Looking it up…"}
          {facts === "failed" && "We couldn't look that up right now. Try again soon."}
          {known && !known.found && `${known.source} has nothing called “${name}”.`}
          {known?.found && `${(known.name ?? name).replace(/^./, (first) => first.toUpperCase())}${known.formula ? `, ${known.formula.replace(/\d/g, (digit) => "₀₁₂₃₄₅₆₇₈₉"[Number(digit)]!)}` : ""}. From ${known.source}.${known.one_molecule === false ? " This is a salt, so it isn't one single molecule." : ""}`}
        </figcaption>
      </figure>
    );
  },
});

/** A few facts about one thing, from a trusted source through our server. */
export type CardFacts = { found: boolean; source: string; title?: string; rows?: { label: string; value: string }[] };
export const LookUpFact = createContext<(kind: string, name: string) => Promise<CardFacts>>(() => Promise.reject(new Error("Not connected")));

export const FactCard = defineComponent({
  name: "FactCard",
  description: "Real facts about one element, planet, living thing or country, looked up by name from a trusted source.",
  props: z.object({ kind: z.enum(FACT_KINDS), name: z.string().describe("its English name. For a living thing, its scientific name, such as Panthera tigris") }),
  component: function FactCardView({ props }) {
    const lookUp = useContext(LookUpFact);
    const [kind, name] = [shown(props.kind), shown(props.name).trim()];
    const [facts, setFacts] = useState<CardFacts | "failed" | null>(null);
    useEffect(() => {
      if (!name || !kind) return;
      let gone = false;
      lookUp(kind, name).then((found) => !gone && setFacts(found), () => !gone && setFacts("failed"));
      return () => void (gone = true);
    }, [kind, lookUp, name]);
    const known = facts && facts !== "failed" ? facts : null;
    return (
      <figure className="wt-engine">
        {known?.found && (
          <>
            <h3>{known.title}</h3>
            <dl className="wt-facts">
              {known.rows?.map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}
            </dl>
          </>
        )}
        <figcaption>
          {facts === null && "Looking it up…"}
          {facts === "failed" && "We couldn't look that up right now. Try again soon."}
          {known && (known.found ? `From ${known.source}.` : `${known.source} has nothing called “${name}”.`)}
        </figcaption>
      </figure>
    );
  },
});

const tidy = (value: number) => value.toLocaleString("en", { maximumFractionDigits: Math.abs(value) < 1 ? 3 : Math.abs(value) < 100 ? 1 : 0 });

export const TryFormula = defineComponent({
  name: "TryFormula",
  description: "Something to work out by moving sliders, with the answer and a line showing how it changes. Each topic has its own real formula, sliders and units.",
  props: z.object({ topic: z.enum(TOPICS).describe(TOPICS.map((name) => `${name}: ${topics[name].about}`).join("; ")) }),
  component: function TryFormulaView({ props }) {
    const name = props.topic as TopicName;
    const topic: Topic | undefined = topics[name];
    const id = useId();
    const [given, setGiven] = useState<Record<string, number>>({});
    const [along, setAlong] = useState<string | null>(null);
    // Nothing to show until the whole word has arrived.
    if (!topic) return null;
    const values = Object.fromEntries(topic.given.map((each) => [each.key, given[each.key] ?? each.start]));
    const moved = topic.given.find((each) => each.key === along) ?? topic.given[0]!;
    const result = topic.work(values);
    return (
      <div className="wt-engine">
        <FormulaPicture name={name} given={values} result={result} label={`${topic.result.label}: ${tidy(result)} ${topic.result.unit}`} />
        {topic.given.map((each) => (
          <div key={each.key} className="wt-field">
            <div className="wt-slider-top">
              <label htmlFor={id + each.key}>{each.label}</label>
              <output htmlFor={id + each.key}>{`${tidy(values[each.key]!)} ${each.unit}`.trim()}</output>
            </div>
            <input
              id={id + each.key} type="range" min={each.min} max={each.max} step={each.step} value={values[each.key]}
              onChange={(event) => {
                setGiven({ ...given, [each.key]: Number(event.target.value) });
                setAlong(each.key);
              }}
            />
          </div>
        ))}
        <dl className="wt-stat" aria-live="polite">
          <dt>{topic.result.label}</dt>
          <dd>{`${tidy(result)} ${topic.result.unit}`.trim()}</dd>
          {topic.means && <dt>{topic.means(result, values)}</dt>}
        </dl>
        <figure>
          <Suspense fallback={<div style={{ height: 180 }} />}>
            <Curve points={curve(name, values, moved.key)} at={values[moved.key]!} value={result} label={`${topic.result.label}, as “${moved.label}” changes`} />
          </Suspense>
          <figcaption>{topic.result.label}, as “{moved.label}” changes. {topic.rule}</figcaption>
        </figure>
      </div>
    );
  },
});

const PLANETS = { Sun: 10, Mercury: 199, Venus: 299, Earth: 399, Mars: 499, Jupiter: 599, Saturn: 699, Uranus: 799, Neptune: 899 } as const;
/** Everything in the solar system page except the view itself. */
const ONLY_THE_VIEW = "header,.site-header,.exploration-shell,.solar-copy,.solar-controls,.solar-readout,.solar-live,footer,nav{display:none!important}";

export const SolarSystem = defineComponent({
  name: "SolarSystem",
  description: "The real solar system today, from NASA and JPL data, to turn and zoom. It can start close to one planet.",
  props: z.object({ look_at: z.enum(["everything", ...(Object.keys(PLANETS) as (keyof typeof PLANETS)[])]) }),
  component: function SolarSystemView({ props }) {
    const frame = useRef<HTMLIFrameElement>(null);
    const target = props.look_at ?? "everything";
    useEffect(() => {
      const view = frame.current;
      if (!view) return;
      let tries = 0;
      let held = 0;
      const timer = setInterval(() => {
        const page = view.contentDocument;
        if (page?.head && !page.getElementById("wt-only-view")) page.head.append(Object.assign(page.createElement("style"), { id: "wt-only-view", textContent: ONLY_THE_VIEW }));
        const button = target === "everything" ? page?.querySelector<HTMLElement>('[data-view="system"]') : page?.querySelector<HTMLElement>(`[data-planet="${PLANETS[target as keyof typeof PLANETS]}"]`);
        // The page ignores a press while it is still starting, so this presses until the choice holds.
        if (button?.getAttribute("aria-pressed") === "true") held++;
        else {
          held = 0;
          button?.click();
        }
        if (held > 4 || ++tries > 50) clearInterval(timer);
      }, 500);
      return () => clearInterval(timer);
    }, [target]);
    return (
      <figure className="wt-engine">
        <iframe ref={frame} className="wt-space" src="/space/solar.html" title={target === "everything" ? "The solar system" : target} />
        <figcaption>Positions from NASA/JPL. Pictures from Solar System Scope (CC BY 4.0).</figcaption>
      </figure>
    );
  },
});

/** A device that can't draw in 3D still gets the words and the sliders. */
class Drawn extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? <p className="wt-text">This device can&apos;t show it in 3D.</p> : <Suspense fallback={<div className="wt-stage" />}>{this.props.children}</Suspense>;
  }
}

/** One of an engine's own sliders. Nothing else on the screen needs it, so it isn't a $variable. */
function Own({ label, value, set, min, max, step = 1, says }: { label: string; value: number; set: (value: number) => void; min: number; max: number; step?: number; says?: string }) {
  const id = useId();
  return (
    <div className="wt-field">
      <div className="wt-slider-top"><label htmlFor={id}>{label}</label>{says && <output htmlFor={id}>{says}</output>}</div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(event) => set(Number(event.target.value))} />
    </div>
  );
}

const STROKES = ["In: air and fuel are pulled in.", "Squeeze: they are pressed tight.", "Bang: a spark lights them and pushes the piston down.", "Out: the used gas is pushed away."];
export const EngineInside = defineComponent({
  name: "EngineInside",
  description: "A car's petrol engine, cut open and running, to speed up and take apart. Has its own sliders.",
  props: z.object({ speed: z.number().min(1).max(8).optional().describe("how fast it starts, 3 is gentle") }),
  component: function EngineInsideView({ props }) {
    const [speed, setSpeed] = useState(Math.min(8, Math.max(0, Number(props.speed ?? 2))));
    const [apart, setApart] = useState(0);
    const [stroke, setStroke] = useState(0);
    return (
      <div className="wt-engine">
        <Drawn><EngineView speed={speed} apart={apart / 100} onStroke={setStroke} /></Drawn>
        <p className="wt-says" aria-live="off">{speed > 4 ? "Each piston takes its turn, so the shaft never stops turning." : `First piston. ${STROKES[stroke]}`}</p>
        <Own label="Speed" value={speed} set={setSpeed} min={0} max={8} step={0.5} says={speed ? "" : "Stopped"} />
        <Own label="Take it apart" value={apart} set={setApart} min={0} max={100} />
      </div>
    );
  },
});

const BEATS = ["The upper chambers squeeze.", "The lower chambers squeeze, and blood rushes out.", "It rests and fills up again."];
export const HeartInside = defineComponent({
  name: "HeartInside",
  description: "A simplified human heart you can see through, beating, with blood moving in it. Has its own sliders for resting, running and taking it apart.",
  props: z.object({ beats: z.number().min(40).max(200).optional().describe("beats in a minute: 60 asleep, 80 sitting, 150 running") }),
  component: function HeartInsideView({ props }) {
    const [beats, setBeats] = useState(Math.min(200, Math.max(40, Number(props.beats ?? 70))));
    const [apart, setApart] = useState(0);
    const [phase, setPhase] = useState(0);
    return (
      <div className="wt-engine">
        <Drawn><HeartView beats={beats} apart={apart / 100} onBeat={setPhase} /></Drawn>
        <p className="wt-says" aria-live="off">{beats > 110 ? "When you run, it beats faster so your muscles get more oxygen." : BEATS[phase]}</p>
        <Own label="Beats in a minute" value={beats} set={setBeats} min={40} max={200} says={`${beats}, ${beats < 60 ? "asleep" : beats < 100 ? "resting" : beats < 140 ? "walking fast" : "running"}`} />
        <Own label="Take it apart" value={apart} set={setApart} min={0} max={100} />
        <p className="wt-note">A simplified heart. Blue blood goes to the lungs for oxygen, and red blood carries it to the body. Real blood is always red.</p>
      </div>
    );
  },
});

export const VolcanoInside = defineComponent({
  name: "VolcanoInside",
  description: "A volcano to look inside, whose pressure the person raises until it erupts. Has its own slider.",
  props: z.object({ pressure: z.number().min(0).max(1).optional().describe("0 is sleeping, 1 is a large eruption") }),
  component: function VolcanoInsideView({ props }) {
    const [pressure, setPressure] = useState(Math.round(Math.min(1, Math.max(0, Number(props.pressure ?? 0.3))) * 100));
    const [open, setOpen] = useState(true);
    return (
      <div className="wt-engine">
        <Drawn><VolcanoView pressure={pressure / 100} open={open} /></Drawn>
        <p className="wt-says">{pressure < 20 ? "Sleeping. Melted rock waits deep below." : pressure <= 50 ? "Gas pushes the melted rock up the pipe." : pressure < 80 ? "It reaches the top and spills out as lava." : "Gas bursts out all at once and throws lava and ash high into the air."}</p>
        <Own label="Pressure below" value={pressure} set={setPressure} min={0} max={100} />
        <button type="button" className="wt-button" data-style="quiet" aria-pressed={open} onClick={() => setOpen(!open)}>{open ? "Close it up" : "Look inside"}</button>
      </div>
    );
  },
});

const STOP_NAMES = SPACE_STOPS.map((each) => each.name) as [string, ...string[]];
export const SpaceScale = defineComponent({
  name: "SpaceScale",
  description: "How far away things in space are, from the Moon to the Andromeda galaxy, and how long their light takes to reach us. The only engine for anything beyond Neptune. Has its own slider.",
  props: z.object({ to: z.enum(STOP_NAMES) }),
  component: function SpaceScaleView({ props }) {
    const first = Math.max(0, STOP_NAMES.indexOf(String(props.to)));
    const [at, setAt] = useState(first);
    const stop = SPACE_STOPS[at]!;
    return (
      <div className="wt-engine">
        <Drawn><SpaceView at={at} /></Drawn>
        <div className="wt-row" aria-live="polite">
          <dl className="wt-stat"><dt>From Earth to {stop.name}</dt><dd>{stop.far}</dd></dl>
          <dl className="wt-stat"><dt>Its light takes</dt><dd>{stop.light}</dd></dl>
        </div>
        <p className="wt-says">{stop.about}</p>
        <Own label="Travel further" value={at} set={setAt} min={0} max={SPACE_STOPS.length - 1} says={stop.name.replace(/^the /, "")} />
        <p className="wt-note">Each stop looks the same distance from the last. Really, every one is many times further away.</p>
      </div>
    );
  },
});

const three = (says: string) => z.array(z.number()).min(3).max(3).describe(says);
const SHAPES = ["box", "ball", "rod", "cone", "disc", "ring", "wheel", "gear"] as const;
const MOVES = ["none", "wheel", "twirl", "slide", "swing", "pulse", "shake"] as const;
export const Part = defineComponent({
  name: "Part",
  description: "One simple piece of a Model, with its name and how it moves. disc, ring, wheel and gear face you, so their size is [across, across, thick]. A rod and a cone stand up. moves: wheel goes round like a clock's hand as you look at it, twirl turns like a spinning top, slide goes up and down, swing rocks, pulse beats.",
  props: z.object({
    name: z.string().max(24).describe("what this piece is called, or an empty text for a piece that needs no name"),
    shape: z.enum(SHAPES), colour: z.string().describe("such as #f2b134"),
    size: three("[wide, high, deep]"), at: three("[right, up, towards you], the middle of the piece"),
    moves: z.enum(MOVES).optional(), speed: z.number().min(-8).max(8).optional().describe("1 is gentle; below 0 turns the other way"),
    away: three("[right, up, towards you] it goes when taken apart").optional(), turn: three("[x, y, z] in degrees; [90, 0, 0] points a rod towards you, [0, 0, 90] lays it on its side").optional(),
    around: three("for a piece carried round by something else, such as a pedal or a paddle: the middle of what carries it. Use it with wheel").optional(),
  }),
  component: () => null,
});
export const Stream = defineComponent({
  name: "Stream",
  description: "Something moving through a Model along a path, such as water, air, food, electricity or a chain. End where it began for one that goes round and round.",
  props: z.object({ points: z.array(z.array(z.number())).min(2).max(12).describe("each [right, up, towards you]"), colour: z.string(), speed: z.number().min(-8).max(8).optional() }),
  component: () => null,
});
const triple = (value: unknown, fallback: number): [number, number, number] => {
  const given = listOf(value as unknown[]).map(Number);
  return [0, 1, 2].map((index) => (Number.isFinite(given[index]) ? given[index]! : fallback)) as [number, number, number];
};
const paint = (value: unknown) => (/^#[0-9a-f]{3,8}$/i.test(shown(value)) ? shown(value) : "#8b93c9");
export const Model = defineComponent({
  name: "Model",
  description: "Anything else, built from simple pieces that move, to run and take apart: a bicycle's gears, a water wheel, the lungs, a lock. Has its own sliders. Always a simplified model, and it says so.",
  props: z.object({
    pieces: z.array(z.union([Part.ref, Stream.ref])).min(3).max(40),
    looks: z.string().describe("what it looks like and does, for someone who can't see it"),
    speed_label: z.string().max(40).optional().describe("what its speed slider is called, such as How fast you pedal"),
  }),
  component: function ModelShown({ props }) {
    const [rate, setRate] = useState(1);
    const [apart, setApart] = useState(0);
    const key = JSON.stringify(piecesOf(props.pieces).map(({ typeName, props: given }) => ({ typeName, given })));
    const { parts, flows } = useMemo(() => {
      const all = JSON.parse(key) as { typeName?: string; given: Record<string, unknown> }[];
      return {
        parts: all.filter((each) => each.typeName === "Part").map(({ given }): ModelPart => ({
          name: shown(given.name).slice(0, 24), shape: shown(given.shape), colour: paint(given.colour), size: triple(given.size, 1).map((each) => Math.max(0.01, Math.abs(each))) as [number, number, number],
          at: triple(given.at, 0), turn: triple(given.turn, 0), moves: shown(given.moves), speed: Number(given.speed ?? 1) || 1, away: triple(given.away, 0), around: Array.isArray(given.around) && given.around.length ? triple(given.around, 0) : null,
        })),
        flows: all.filter((each) => each.typeName === "Stream").map(({ given }): ModelFlow => ({ points: listOf(given.points as unknown[]).map((each) => triple(each, 0)), colour: paint(given.colour), speed: Number(given.speed ?? 1) || 1 })).filter((each) => each.points.length > 1),
      };
    }, [key]);
    if (!parts.length) return <p className="wt-waiting">Putting it together…</p>;
    return (
      <div className="wt-engine">
        <Drawn><ModelView parts={parts} flows={flows} apart={apart / 100} rate={rate} looks={shown(props.looks)} /></Drawn>
        {(flows.length > 0 || parts.some((each) => each.moves && each.moves !== "none")) && <Own label={shown(props.speed_label) || "Speed"} value={rate} set={setRate} min={0} max={4} step={0.25} says={rate ? "" : "Stopped"} />}
        {parts.some((each) => each.away.some(Boolean)) && <Own label="Take it apart" value={apart} set={setApart} min={0} max={100} />}
        <p className="wt-note">A simplified model, not to scale.</p>
      </div>
    );
  },
});

export const Dial = defineComponent({
  name: "Dial",
  description: "Lets the person change a number and see what follows.",
  props: z.object({ label: z.string(), value: reactive(z.number()), min: z.number(), max: z.number(), step: z.number().optional() }),
  component: function DialView({ props }) {
    const id = useId();
    const field = useStateField<number>(shown(props.label), props.value as unknown as number);
    const value = Number(field.value ?? props.min ?? 0);
    return (
      <div className="wt-field">
        <div className="wt-slider-top">
          <label htmlFor={id}>{shown(props.label)}</label>
          <output htmlFor={id}>{value.toLocaleString("en", { maximumFractionDigits: 2 })}</output>
        </div>
        <input id={id} type="range" min={props.min ?? 0} max={props.max ?? 1} step={props.step ?? ((props.max ?? 1) - (props.min ?? 0)) / 50} value={value} onChange={(event) => field.setValue(Number(event.target.value))} />
      </div>
    );
  },
});

export const Fact = defineComponent({
  name: "Fact",
  description: "One number worked out from a Dial, such as how much something would weigh.",
  props: z.object({ label: z.string(), value: z.union([z.string(), z.number()]) }),
  component: ({ props }) => (
    <dl className="wt-stat">
      <dt>{shown(props.label)}</dt>
      <dd>{typeof props.value === "number" ? props.value.toLocaleString("en", { maximumFractionDigits: 2 }) : shown(props.value) || "–"}</dd>
    </dl>
  ),
});

export const WhatIf = defineComponent({
  name: "WhatIf",
  description: "One more thing to wonder about. Pressing it makes a new discovery.",
  props: z.object({ question: z.string(), action: action() }),
  component: function WhatIfView({ props }) {
    const { press, busy } = usePress(props.question, props.action);
    return (
      <button type="button" className="wt-button" data-style="quiet" aria-busy={busy} onClick={() => void press()}>
        {shown(props.question)}
      </button>
    );
  },
});

export const Discovery = defineComponent({
  name: "Discovery",
  description: "One question answered by trying it.",
  props: z.object({
    question: z.string(),
    show: z.union([FallingThings.ref, Molecule.ref, SolarSystem.ref, SpaceScale.ref, EngineInside.ref, HeartInside.ref, VolcanoInside.ref, Model.ref, FactCard.ref, TryFormula.ref, World.ref, Compare.ref]),
    why: z.string().describe("the reason, in plain words"),
    next: WhatIf.ref,
    controls: z.array(z.union([Dial.ref, Fact.ref, Meter.ref, Graph.ref, Guess.ref, Slider.ref, Switch.ref, Choice.ref, Callout.ref, Photo.ref])).optional(),
  }),
  component: ({ props, renderNode }) => (
    <LabBench>
      <section className="wt-panel" data-kind="discovery">
        <h2>{shown(props.question)}</h2>
        {piecesOf(props.controls, "Guess").length > 0 && <div className="wt-first">{piecesOf(props.controls, "Guess").map((each, index) => <Fragment key={index}>{renderNode(each)}</Fragment>)}</div>}
        <div className="wt-seen">{renderNode(props.show)}</div>
        <div className="wt-steer">
        {renderNode(piecesOf(props.controls).filter((each) => each.typeName !== "Guess" && each.typeName !== "Meter"))}
        {piecesOf(props.controls, "Meter").length > 0 && <div className="wt-meters">{renderNode(piecesOf(props.controls, "Meter"))}</div>}
        <p className="wt-text">{shown(props.why)}</p>
        {renderNode(props.next)}
        </div>
      </section>
    </LabBench>
  ),
});

export const library = createLibrary({
  id: "widtoday-discover",
  root: "Discovery",
  components: [Discovery, FallingThings, Body, Molecule, SolarSystem, SpaceScale, EngineInside, HeartInside, VolcanoInside, Model, Part, Stream, FactCard, TryFormula, Dial, Fact, WhatIf, World, Compare, Meter, Graph, Guess, Slider, Switch, Choice, Callout, Photo, ...worldParts],
  componentGroups: [
    {
      name: "The discovery",
      components: ["Discovery", "World", "Compare", "Slider", "Switch", "Choice", "Meter", "Graph", "Guess", "Callout", "Photo", "Fact", "WhatIf"],
      notes: [
        "- Almost every question is answered by a World: put in what matters, and let it run. Think about which laws the question is really about.",
        "- Give 1 to 3 Sliders or Switches for what matters most. Bind each to a $variable and use that $variable inside the World, so sliding it changes what runs. ",
        "- Give 1 to 3 Meters, or a Graph and up to 2 Meters, that show the answer. Name things in them exactly as in the World.",
        "- Only put in what really works that way. Never let one thing stand in for another, such as a heart as a Thing that falls. The heart, lungs, plants and animals are Amounts that flow. An engine is a Wheel, a Motor and a Crank.",
        "- When no parts can truly show it, build the nearest thing they can, and say in why what that is.",
        "- The World works out what happens. Never state a time, speed or result yourself, also not in why.",
        "- A Guess is for a question with a surprising answer. Leave it out otherwise.",
        "- why says the reason in one or two short sentences, and says it when something is left out, such as the air.",
      ],
    },
    {
      name: "Moving, and planets",
      components: ["Thing", "Surface", "Pin", "Join", "Push", "Gravity", "Air", "Water", "RealBody"],
      notes: [
        "- Sizes are real, in metres and kilograms. Place things so they start apart, 1 to 10 metres from each other, and something happens within a few seconds.",
        "- To make something swing, start it to the side of its Pin, not straight below.",
        "- For planets and moons use only RealBody, and include what they circle. They need no Gravity, Surface or Air.",
      ],
    },
    { name: "Amounts that flow", components: ["Amount", "Flow"], notes: ["- For living things, the body, spreading, growing, fading and mixing. 3 to 7 Amounts. Choose rates so that the change can be seen within 10 to 30 seconds."] },
    { name: "Wheels", components: ["Wheel", "Link", "Motor", "Crank"], notes: ["- One Motor turns the first Wheel, and each other Wheel is joined to one before it by a Link."] },
    { name: "Heat", components: ["Warm", "Touch", "Heater", "HeatPump", "Room"], notes: ["- Join things that touch with Touch. Small amounts, such as 0.2 kg, change faster."] },
    { name: "Electricity", components: ["Circuit", "InLine", "SideBySide", "Bulb", "Resistor", "CircuitSwitch"], notes: ["- One Circuit holds everything. For a switch people can press, bind Switch to a $variable and pass that to CircuitSwitch."] },
    { name: "Light, ripples and air", components: ["Lamp", "Lens", "Mirror", "Clear", "Ripples", "Tapper", "Gap", "Jar", "Gas"], notes: ["- Ripples needs at least one Tapper, and Jar at least one Gas. Use one of light, ripples and air in a World."] },
    {
      name: "Real things looked up",
      components: ["Molecule", "FactCard", "SpaceScale", "TryFormula"],
      notes: [
        "- What something is made of is always a Molecule, never Amounts. FactCard is for facts about one animal, country, element or planet. SpaceScale is for how far away things beyond the planets are.",
        "- TryFormula is only for money: savings growing and home loan.",
      ],
    },
    {
      name: "Kept for screens made earlier",
      components: ["Dial", "EngineInside", "HeartInside", "VolcanoInside", "SolarSystem", "FallingThings", "Body"],
      notes: [],
    },
    {
      name: "Building a model",
      components: ["Model", "Part", "Stream"],
      notes: [
        "- When no engine above shows the thing asked about, build it with Model from 6 to 25 Parts. Think about how it really works, then place each Part so it touches its neighbours and moves the right way. Two gears that touch turn opposite ways; two joined by a chain turn the same way. A small one turns faster than a large one, by how many times smaller it is.",
        "- Name the 3 to 6 Parts that matter. Give each of them an away, spread out, so nothing overlaps when it is taken apart.",
        "- If it can't be shown honestly with simple pieces, use FactCard, or make the question one an engine can answer and say so in why.",
      ],
    },
  ],
});
