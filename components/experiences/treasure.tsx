"use client";

import { Component, lazy, Suspense, type ReactNode } from "react";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { Player } from "@/components/basic/player";
import { listOf, piecesOf, shown, type Piece } from "@/components/kit";
import type { Part } from "./turn";

/*
 * A treasured object built from simple solids, so a watch, a kettle or a toy can be turned around.
 * The AI places the pieces; React Three Fiber draws them. The 3D code loads only when one is opened.
 */
const Turn = lazy(() => import("./turn"));
const SHAPES = ["box", "soft box", "ball", "half ball", "disc", "rod", "cone", "ring", "tube"] as const;
export const MATERIALS = ["gold", "silver", "brass", "copper", "steel", "wood", "dark wood", "leather", "cloth", "paper", "clay", "stone", "plastic", "rubber", "glass", "pearl"] as const;
const nothing = () => null;
const three = (about: string) => z.array(z.number()).describe(about);

export const Solid = defineComponent({
  name: "Solid",
  description: "One piece of the object, in centimetres. box, soft box, ball, half ball, disc and ring lie flat; rod, cone and tube stand up.",
  props: z.object({
    shape: z.enum(SHAPES),
    material: z.enum(MATERIALS),
    size: three("[wide, high, deep] over all. A disc or ring of 4 wide and 0.5 high is [4, 0.5, 4]"),
    at: three("[right, up, towards you], the middle of the piece. [0, 0, 0] is the middle of the object"),
    turn: three("[x, y, z] in degrees; [90, 0, 0] stands something flat up to face you").optional(),
    colour: z.string().optional().describe("such as #7a4b2a, when it isn't the material's own"),
  }),
  component: nothing,
});

export const Around = defineComponent({
  name: "Around",
  description: "The same Solid repeated in a circle, such as the marks on a clock, petals, spokes or beads. The circle faces you, or lies flat.",
  props: z.object({ piece: Solid.ref, count: z.number(), radius: z.number().describe("in centimetres"), lies: z.enum(["facing", "flat"]).optional() }),
  component: nothing,
});

export const Bend = defineComponent({
  name: "Bend",
  description: "A bent piece that follows some points, such as a strap, a handle, a wire or a chain. thick and wide differ for something flat like a strap.",
  props: z.object({
    points: z.array(z.array(z.number())).describe("3 to 12 points, each [right, up, towards you]"),
    thick: z.number(), material: z.enum(MATERIALS), colour: z.string().optional(), wide: z.number().optional().describe("for something flat, across its width"),
  }),
  component: nothing,
});

export const Engraving = defineComponent({
  name: "Engraving",
  description: "A few words or numbers on the object, such as initials, a date or a brand. It faces you unless it is turned.",
  props: z.object({ words: z.string(), size: z.number().describe("the height of the letters, in centimetres"), at: three("[right, up, towards you], just in front of what it is on"), colour: z.string().optional(), turn: three("[x, y, z] in degrees; [0, 180, 0] puts it on the back").optional() }),
  component: nothing,
});

export const OwnPhoto = defineComponent({
  name: "OwnPhoto",
  description: "One of the family's photos on the object, such as inside a locket or a frame. Only with a photo id you were given.",
  props: z.object({ photo: z.string(), size: three("[wide, high]"), at: three("[right, up, towards you]"), turn: three("[x, y, z] in degrees").optional() }),
  component: nothing,
});

const pieces = [Solid, Around, Bend, Engraving, OwnPhoto] as const;
const numbers = (value: unknown) => listOf(value as unknown[]).map((each) => Number(each) || 0);
const triple = (value: unknown, fallback: number): [number, number, number] => {
  const given = numbers(value);
  return [given[0] ?? fallback, given[1] ?? fallback, given[2] ?? fallback];
};

function partOf(piece: Piece): Part | null {
  const given = piece.props;
  const material = shown(given.material) || "steel";
  const colour = /^#[0-9a-f]{3,8}$/i.test(shown(given.colour)) ? shown(given.colour) : null;
  const turn = triple(given.turn, 0);
  if (piece.typeName === "Solid") return { kind: "solid", shape: shown(given.shape), material, colour, size: triple(given.size, 1).map((each) => Math.min(400, Math.max(0.01, Math.abs(each)))) as [number, number, number], at: triple(given.at, 0), turn };
  if (piece.typeName === "Around") {
    const inner = piecesOf(given.piece, "Solid").map(partOf)[0];
    return inner ? { kind: "around", piece: inner, count: Math.min(60, Math.max(1, Math.round(Number(given.count) || 1))), radius: Number(given.radius) || 0, flat: given.lies === "flat" } : null;
  }
  if (piece.typeName === "Bend") {
    const points = listOf(given.points as unknown[]).map((each) => triple(each, 0)).slice(0, 24);
    return points.length > 1 ? { kind: "bend", points, thick: Math.max(0.01, Number(given.thick) || 0.1), wide: Number(given.wide) || null, material, colour } : null;
  }
  if (piece.typeName === "Engraving") return { kind: "words", words: shown(given.words).slice(0, 40), size: Math.max(0.05, Number(given.size) || 0.4), at: triple(given.at, 0), turn, colour: colour ?? "#2a2330" };
  if (piece.typeName === "OwnPhoto" && /^[\w-]{8,}$/.test(shown(given.photo))) {
    const [wide = 2, high = 2] = numbers(given.size);
    return { kind: "photo", photo: shown(given.photo), wide, high, at: triple(given.at, 0), turn };
  }
  return null;
}

/** A device that can't draw in 3D still shows the story and the photos. */
class Flat extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? <p className="wt-text">This device can&apos;t turn it around, but here is its story.</p> : this.props.children;
  }
}

export const TreasuredObject = defineComponent({
  name: "TreasuredObject",
  description: "One precious thing: the thing itself to turn around, the story behind it, who it came from, and its photos and recording.",
  props: z.object({
    name: z.string(),
    story: z.string().describe("what it is and why it matters, only from what you were told"),
    looks: z.string().describe("what the object looks like, for someone who can't see it"),
    pieces: z.array(z.union(pieces.map((piece) => piece.ref) as never)),
    from: z.string().optional().describe("who or where it came from, only if you were told"),
    photos: z.array(z.string()).optional().describe("photo ids you were given"),
    recording: z.string().optional().describe("a recording id you were given"),
  }),
  component: ({ props }) => {
    const parts = piecesOf(props.pieces).map(partOf).filter((each): each is Part => each !== null);
    const photos = listOf(props.photos).map(shown).filter((each) => /^[\w-]{8,}$/.test(each));
    return (
      <article className="wt-treasure">
        <h2>{shown(props.name)}</h2>
        {parts.length > 0 ? <Flat><Suspense fallback={<p className="wt-waiting">Putting it together…</p>}><Turn parts={parts} looks={shown(props.looks)} /></Suspense></Flat> : <p className="wt-waiting">Putting it together…</p>}
        {shown(props.from) && <p className="wt-came-from">From {shown(props.from).replace(/^from\s+/i, "")}</p>}
        <p>{shown(props.story)}</p>
        {shown(props.recording) && <Player file={shown(props.recording)} />}
        {/* eslint-disable-next-line @next/next/no-img-element -- They come through our own permission check, so no optimiser may keep a copy. */}
        {photos.length > 0 && <div className="wt-treasure-photos">{photos.map((each) => <img key={each} src={`/api/files/${each}`} alt={`A photo of ${shown(props.name)}`} loading="lazy" />)}</div>}
      </article>
    );
  },
});

export const library = createLibrary({
  id: "widtoday-treasure",
  root: "TreasuredObject",
  components: [TreasuredObject, ...pieces],
  componentGroups: [
    {
      name: "The object",
      components: ["TreasuredObject", ...pieces.map((piece) => piece.name)],
      notes: [
        "- Build it from 8 to 25 pieces, the biggest first. Someone should know what it is from any side, so think about its back and its sides too.",
        "- Pieces must touch or sit inside each other. Work out each place from the sizes: something on the front of a body 1 deep sits at 0.5 towards you, or a little more.",
        "- The front faces you. An upright round thing such as a watch face is a disc turned [90, 0, 0]; its high is then how thick it is.",
        "- Engrave only words you were told are on it. The story leaves out what they asked you to do.",
        "- Never make up who owned it, when, or what it means. Say only what you were told, warmly and simply.",
      ],
    },
  ],
});
