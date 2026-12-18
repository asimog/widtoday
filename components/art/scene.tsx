"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { defineComponent } from "@openuidev/react-lang";
import { CritterHead, type CritterCharacter, type CritterExpression } from "critter-heads";
import { z } from "zod/v4";
import { listOf, piecesOf, shown, useCalm, type Piece } from "@/components/kit";
import { AGES, FEELINGS, POSES, type Look } from "@/shared/looks";
import { seeded } from "@/shared/seed";
import { canMove, type Style } from "./doodle/draw";
import { lookIn } from "./doodle/people";
import { PLACES, TIMES, type PlaceName, type Time } from "./doodle/places";
import { Living } from "./living";
import { DrawnPicture } from "./picture";

/** How the experience around a scene draws it. One style for everything on the page. */
export const SceneStyle = createContext<Style>("storybook");
/** People the family has already described, by name, so Grandad looks like Grandad in every story. */
export const KnownLooks = createContext<Record<string, Look>>({});
/** Lets an experience bring a scene to life with its own animation engine. One engine for each experience. */
export const Enter = createContext<(scene: HTMLElement) => (() => void) | void>(() => {});

/** A picture of the same thing from a service, if the family turned one on. The drawing is always there first. */
export const MadePicture = createContext<((description: string) => Promise<string | null>) | null>(null);

function Painted({ description }: { description: string }) {
  const make = useContext(MadePicture);
  const [source, setSource] = useState<string | null>(null);
  useEffect(() => {
    if (!make || !description) return;
    let gone = false;
    let made: string | null = null;
    // Once the words have settled, so a scene still being written isn't asked for.
    const soon = setTimeout(() => {
      void make(description).then((found) => {
        if (gone) return found && URL.revokeObjectURL(found);
        made = found;
        setSource(found);
      });
    }, 600);
    return () => {
      gone = true;
      clearTimeout(soon);
      if (made) URL.revokeObjectURL(made);
    };
  }, [description, make]);
  // eslint-disable-next-line @next/next/no-img-element -- It was made for this story and arrives through our own check.
  return source ? <img className="wt-layer wt-painted" src={source} alt="" draggable={false} /> : null;
}

/** How much of a wide picture shows in a box this shape. Below it, people would be cut off. */
const LEAST = 0.58;
/** Drawings are 4 by 3. A taller box shows the middle of one, so whoever is in it stands closer together. */
function useShows(ref: RefObject<HTMLElement | null>) {
  const [part, setPart] = useState(1);
  useEffect(() => {
    if (!ref.current) return;
    const watch = new ResizeObserver(([box]) => {
      const { width, height } = box!.contentRect;
      // In steps, so a small change in size doesn't draw it again.
      if (width && height) setPart(Math.round(Math.min(1, Math.max(LEAST, width / height / (4 / 3))) * 20) / 20);
    });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [ref]);
  return part;
}

const SPOTS = { "far left": 0.04, left: 0.27, middle: 0.5, right: 0.73, "far right": 0.96 } as const;
const spot = z.enum(Object.keys(SPOTS) as [keyof typeof SPOTS, ...(keyof typeof SPOTS)[]]);
const SIZES = { small: 11, medium: 20, large: 34 } as const;
const FACES = ["fox", "owl", "cat", "raccoon", "panda", "shiba", "bunny", "bear", "frog", "otter"];
/** Other words people use for the ones that can be drawn with moving faces. */
const SAME: Record<string, string> = { rabbit: "bunny", hare: "bunny", dog: "shiba", puppy: "shiba", kitten: "cat", cub: "bear" };
const nothing = () => null;

export const Person = defineComponent({
  name: "Person",
  description: "Somebody in a scene. The same name always looks the same.",
  props: z.object({
    name: z.string(),
    age: z.enum(AGES),
    spot,
    pose: z.enum(POSES),
    feeling: z.enum(FEELINGS),
    faces: z.enum(["left", "right", "us"]).optional(),
  }),
  component: nothing,
});

export const Animal = defineComponent({
  name: "Animal",
  description: "An animal in a scene.",
  props: z.object({
    kind: z.string().describe("any animal, in one word, such as fox or whale"),
    feeling: z.enum(FEELINGS),
    spot,
    name: z.string().optional(),
    size: z.enum(["small", "medium", "large"]).optional(),
  }),
  component: nothing,
});

export const Thing = defineComponent({
  name: "Thing",
  description: 'Any object, plant, food, vehicle or weather, drawn from one emoji such as "🚲" or "🔑".',
  props: z.object({ emoji: z.string(), spot, size: z.enum(["small", "medium", "large"]).optional(), where: z.enum(["ground", "table", "air"]).optional() }),
  component: nothing,
});

const EXPRESSION: Record<(typeof FEELINGS)[number], CritterExpression> = {
  happy: "happy", sad: "sad", surprised: "surprised", worried: "thinking", cross: "thinking", calm: "idle",
};

/** A small drawing from the emoji set, made of big pixels when everything around it is. */
function Glyph({ name, pixels }: { name: string; pixels: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const source = `/art/${encodeURIComponent(name.trim().toLowerCase())}`;
  useEffect(() => {
    if (!pixels) return;
    const image = new Image();
    image.onload = () => {
      const canvas = ref.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      canvas.width = canvas.height = 30;
      ctx.drawImage(image, 0, 0, 30, 30);
    };
    image.src = source;
    return () => void (image.onload = null);
  }, [pixels, source]);
  if (pixels) return <canvas ref={ref} className="wt-glyph" data-pixels aria-hidden />;
  // Our own drawings from our own address, already the right size. There is nothing to optimise.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={source} alt="" className="wt-glyph" draggable={false} onError={(event) => void (event.currentTarget.hidden = true)} />;
}

function Extra({ piece, style, shows }: { piece: Piece; style: Style; shows: number }): ReactNode {
  const given = piece.props as { kind?: string; emoji?: string; feeling?: (typeof FEELINGS)[number]; spot?: keyof typeof SPOTS; size?: keyof typeof SIZES; where?: string; name?: string };
  const word = shown(given.kind).trim().toLowerCase();
  const face = piece.typeName === "Animal" ? (SAME[word] ?? word) : "";
  const left = 8 + (SPOTS[given.spot ?? "middle"] ?? 0.5) * 84;
  // As large beside the people as it is in a wide picture, within reason.
  const wide = Math.min(52, (SIZES[given.size ?? "medium"] ?? SIZES.medium) / shows);
  const up = given.where === "air" ? 58 : given.where === "table" ? 33 : 5;
  const live = FACES.includes(face) && style !== "ink" && style !== "pixel" && style !== "scratchboard";
  return (
    <span className="wt-extra" data-moves style={{ insetInlineStart: `${left}%`, insetBlockEnd: `${up}%`, inlineSize: `${wide}%` }}>
      {live ? (
        <CritterHead character={face as CritterCharacter} expression={EXPRESSION[given.feeling ?? "calm"]} size={120} interactive={false} style={{ inlineSize: "100%", blockSize: "auto" }} />
      ) : (
        <Glyph name={piece.typeName === "Animal" ? word : shown(given.emoji)} pixels={style === "pixel"} />
      )}
    </span>
  );
}

export const Scene = defineComponent({
  name: "Scene",
  description: "One picture: a place, the time of day, and who and what is in it.",
  props: z.object({
    place: z.enum(PLACES),
    time: z.enum(TIMES),
    cast: z.array(z.union([Person.ref, Animal.ref, Thing.ref])),
    description: z.string().describe("what the picture shows, for someone who can't see it"),
  }),
  component: function SceneView({ props }) {
    const style = useContext(SceneStyle);
    const looks = useContext(KnownLooks);
    const enter = useContext(Enter);
    const calm = useCalm();
    const ref = useRef<HTMLDivElement>(null);
    const shows = useShows(ref);
    const place = (PLACES as readonly string[]).includes(props.place) ? (props.place as PlaceName) : "park";
    const time = (TIMES as readonly string[]).includes(props.time) ? (props.time as Time) : "day";
    const pieces = piecesOf(props.cast);
    const people = listOf(pieces.filter((piece) => piece.typeName === "Person")).map(({ props: one }) => {
      const given = one as { name?: string; age?: Look["age"]; spot?: keyof typeof SPOTS; pose?: never; feeling?: never; faces?: "left" | "right" | "us" };
      const name = shown(given.name).trim();
      return {
        look: lookIn(looks, name, seeded, given.age),
        at: 0.5 + ((SPOTS[given.spot ?? "middle"] ?? 0.5) - 0.5) * shows, pose: given.pose, feeling: given.feeling, faces: given.faces,
      };
    });
    const apart = canMove(style) && people.length > 0;
    const shape = JSON.stringify([place, time, props.cast]);
    useEffect(() => (calm || !ref.current ? undefined : (enter(ref.current) ?? undefined)), [calm, enter, shape]);
    return (
      <div ref={ref} className="wt-scene" data-style={style} role="img" aria-label={shown(props.description)}>
        <DrawnPicture className="wt-layer" picture={{ style, place, time, people: apart ? [] : people, layer: apart ? "place" : "both" }} />
        <Living place={place} time={time} pixels={style === "pixel"} />
        {apart && (
          <span className="wt-layer" data-moves>
            <DrawnPicture className="wt-layer" picture={{ style, place, time, people, layer: "people" }} />
          </span>
        )}
        {pieces.filter((piece) => piece.typeName !== "Person").map((piece, index) => <Extra key={piece.componentId ?? index} piece={piece} style={style} shows={shows} />)}
        <Painted description={shown(props.description)} />
      </div>
    );
  },
});

export const artComponents = [Scene, Person, Animal, Thing];
export const artGroup = {
  name: "Characters and pictures",
  components: ["Scene", "Person", "Animal", "Thing"],
  notes: [
    "- Every Scene has one to four in its cast, each in a different spot.",
    "- Someone keeps the same name and age, and an animal the same kind and name, in every Scene.",
    "- Choose the place closest to the words. Use Thing for anything that isn't a person or an animal.",
    "- Nothing in a Scene is written as words. The words go in the part around it.",
  ],
};
