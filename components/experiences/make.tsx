"use client";

import { createContext, useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { ReactSketchCanvas, type ReactSketchCanvasRef } from "react-sketch-canvas";
import { z } from "zod/v4";
import { DrawnPicture } from "@/components/art/picture";
import { KnownLooks } from "@/components/art/scene";
import { PLACES, TIMES, type PlaceName, type Time } from "@/components/art/doodle/places";
import { lookIn } from "@/components/art/doodle/people";
import { keyed, shown } from "@/components/kit";
import { AGES, FEELINGS, POSES, type Look } from "@/shared/looks";
import { seeded } from "@/shared/seed";
import { CardBook, PaperDiorama, PaperPiece, PaperScroll } from "./paper";

/** Where a drawing goes when someone keeps it. The app saves it to their own files. */
export const KeepDrawing = createContext<((png: Blob) => Promise<void>) | null>(null);

/** decoupage draws its paper pieces as elements of its own. They load in the browser only. */
function usePaper() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let gone = false;
    void import("decoupage").then(() => !gone && setReady(true));
    return () => void (gone = true);
  }, []);
  return ready;
}
const lean = (text: string) => seeded(text).whole(-5, 5);
const COLOURS = ["lemon", "mint", "rose", "sky", "lilac", "peach"] as const;

export const PhotoPiece = defineComponent({
  name: "PhotoPiece",
  description: "One of the family's photos, as an instant photo with a caption. Use an id from list_photos.",
  props: z.object({ photo: z.string(), caption: z.string().optional() }),
  component: ({ props }) => (
    <dc-photo frame="polaroid" caption={shown(props.caption)} tilt={lean(shown(props.photo))} loose>
      {/* eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy. */}
      {shown(props.photo) && <img src={`/api/files/${shown(props.photo)}`} alt={shown(props.caption)} />}
      <dc-tape at="top" kind="washi" color="mint" />
    </dc-photo>
  ),
});

export const PicturePiece = defineComponent({
  name: "PicturePiece",
  description: "A picture drawn for this, of a place with nobody or one person in it.",
  props: z.object({
    place: z.enum(PLACES), time: z.enum(TIMES), caption: z.string().optional(), name: z.string().optional().describe("who is in it"),
    age: z.enum(AGES).optional(), pose: z.enum(POSES).optional(), feeling: z.enum(FEELINGS).optional(),
  }),
  component: function PicturePieceView({ props }) {
    const known = useContext(KnownLooks);
    return (
    <dc-photo frame="polaroid" caption={shown(props.caption)} tilt={lean(shown(props.caption) + shown(props.place))} loose>
      <DrawnPicture
        className="wt-piece-picture"
        label={shown(props.caption) || shown(props.place)}
        width={600}
        picture={{
          style: "storybook", place: props.place as PlaceName, time: props.time as Time, layer: "both",
          people: shown(props.name) ? [{ look: lookIn(known, shown(props.name), seeded, props.age as Look["age"] | undefined), at: 0.5, pose: props.pose, feeling: props.feeling ?? "happy" }] : [],
        }}
      />
    </dc-photo>
    );
  },
});

export const NotePiece = defineComponent({
  name: "NotePiece",
  description: "A sticky note with a few words.",
  props: z.object({ words: z.string(), colour: z.enum(COLOURS).optional() }),
  component: ({ props }) => (
    <dc-note color={props.colour ?? "lemon"} tilt={lean(shown(props.words))} loose>
      {shown(props.words)}
      <dc-pin at="top" color="red" />
    </dc-note>
  ),
});

export const TitlePiece = defineComponent({
  name: "TitlePiece",
  description: "Big words on a strip of torn paper, such as the name of the page.",
  props: z.object({ words: z.string() }),
  component: ({ props }) => (
    <dc-paper material="cream" edges="torn" tilt={lean(shown(props.words)) / 3} class="wt-title-piece">
      {shown(props.words)}
    </dc-paper>
  ),
});

export const StickerPiece = defineComponent({
  name: "StickerPiece",
  description: 'A sticker drawn from one emoji such as "⭐".',
  props: z.object({ emoji: z.string() }),
  component: ({ props }) => (
    <span className="wt-sticker" style={{ "--lean": `${lean(shown(props.emoji)) * 2}deg` } as CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element -- A small drawing from our own address. */}
      {shown(props.emoji) && <img src={`/art/${encodeURIComponent(shown(props.emoji))}`} alt="" />}
    </span>
  ),
});

export const TicketPiece = defineComponent({
  name: "TicketPiece",
  description: "A ticket with a stub, for a day out, a promise or an invitation.",
  props: z.object({ words: z.string(), stub: z.string() }),
  component: ({ props }) => (
    <dc-ticket kind="admit" tearable tilt={lean(shown(props.words))}>
      {shown(props.words)}
      <span slot="stub">{shown(props.stub)}</span>
    </dc-ticket>
  ),
});

const INKS = ["#14124a", "#e8604c", "#f2a33c", "#3f9a58", "#4a6fd8", "#8a5cd1", "#ffffff"];

export const DrawingPad = defineComponent({
  name: "DrawingPad",
  description: "A clean sheet to draw on with a finger, for when the person wants to draw something themselves.",
  props: z.object({ idea: z.string().describe("what they could draw, in a few words") }),
  component: function DrawingPadView({ props }) {
    const pad = useRef<ReactSketchCanvasRef>(null);
    const keep = useContext(KeepDrawing);
    const [ink, setInk] = useState(INKS[0]!);
    const [said, setSaid] = useState("");
    const save = async () => {
      setSaid("Keeping it…");
      try {
        const image = await pad.current!.exportImage("png");
        await keep!(await (await fetch(image)).blob());
        setSaid("Kept with your pictures.");
      } catch {
        setSaid("That couldn't be kept. Your drawing is still here.");
      }
    };
    return (
      <div className="wt-pad">
        <p className="wt-text">{shown(props.idea)}</p>
        <ReactSketchCanvas ref={pad} width="100%" height="320px" strokeWidth={6} strokeColor={ink} canvasColor="#fffdf7" style={{ border: "none", borderRadius: "1rem", overflow: "hidden" }} />
        <div className="wt-inks" role="radiogroup" aria-label="Colour">
          {INKS.map((each) => (
            <button key={each} type="button" role="radio" aria-checked={ink === each} aria-label={each === "#ffffff" ? "Rubber" : each} style={{ background: each }} onClick={() => setInk(each)} />
          ))}
          <button type="button" className="wt-button" data-style="quiet" onClick={() => pad.current?.undo()}>
            Undo
          </button>
          {keep && (
            <button type="button" className="wt-button" onClick={() => void save()}>
              Keep it
            </button>
          )}
        </div>
        <p className="wt-text" aria-live="polite">{said}</p>
      </div>
    );
  },
});

/** A greeting card that stands closed with its front, and opens on a press to the message inside. */
export const GreetingCard = defineComponent({
  name: "GreetingCard",
  description: "A greeting card that opens: a front with a title and one picture piece, and a message inside, signed. Enough by itself on the board.",
  props: z.object({
    front_title: z.string().max(60),
    front: z.union([PicturePiece.ref, PhotoPiece.ref, StickerPiece.ref]),
    message: z.string().max(600),
    from: z.string().max(80),
    colour: z.enum(COLOURS).optional(),
  }),
  component: function GreetingCardView({ props, renderNode }) {
    const [open, setOpen] = useState(false);
    const leaf = useRef<HTMLDivElement>(null);
    return (
      <div className="wt-greeting" data-open={open} data-colour={props.colour ?? "rose"}>
        <button type="button" className="wt-greeting-card" aria-expanded={open} aria-label={open ? "Close the card" : `Open the card: ${shown(props.front_title)}`} onClick={() => setOpen(!open)}>
          <div className="wt-greeting-inside">
            <p>{shown(props.message)}</p>
            <strong>{shown(props.from)}</strong>
          </div>
          <div className="wt-greeting-front" ref={leaf}>
            <div className="wt-greeting-picture">{renderNode(props.front)}</div>
            <h3>{shown(props.front_title)}</h3>
            <small>{open ? "" : "Press to open"}</small>
          </div>
        </button>
      </div>
    );
  },
});

const pieces = [TitlePiece, PhotoPiece, PicturePiece, NotePiece, StickerPiece, TicketPiece, DrawingPad, GreetingCard, PaperDiorama, CardBook, PaperScroll] as const;

export const Creation = defineComponent({
  name: "Creation",
  description: "Something made: a scrapbook page, a paper diorama, a card book, a paper scroll story or a drawing, on a board of its own.",
  props: z.object({ title: z.string(), board: z.enum(["cork", "linen", "night", "sky"]), pieces: z.array(z.union(pieces.map((piece) => piece.ref) as never)) }),
  component: function CreationView({ props, renderNode }) {
    const ready = usePaper();
    return (
      <section className="wt-creation" data-board={props.board ?? "cork"} data-ready={ready}>
        <h2 className="wt-hidden">{shown(props.title)}</h2>
        {keyed(props.pieces, renderNode)}
      </section>
    );
  },
});

export const library = createLibrary({
  id: "widtoday-make",
  root: "Creation",
  components: [Creation, ...pieces, PaperPiece],
  componentGroups: [
    {
      name: "The board",
      components: ["Creation", ...pieces.map((piece) => piece.name), "PaperPiece"],
      notes: [
        "- A scrapbook page starts with a TitlePiece and has 3 to 7 pieces.",
        "- A greeting card is one GreetingCard: a warm front and a message inside in the person's own voice. A TitlePiece or a NotePiece may sit beside it.",
        "- A paper diorama is one PaperDiorama: a title, a palette (warm, night, garden or sky) and five to ten PaperPiece cut-outs, each with a name. PaperPiece kinds are house, tree, person, animal, cloud, sun, hill, cake, star, boat, tent and balloon; at is left, middle or right; size is small, medium or large. PaperPiece is only used inside a PaperDiorama, never on the board by itself.",
        "- A card book is one CardBook: two to four short spreads, each a headline and a message, with one emoji or one of the family's photo ids. Its palette is rose, lemon, mint, sky, lilac or peach. It opens on a press and pages with Back and Next. Enough by itself on the board.",
        "- A paper scroll is one PaperScroll: a title and two to five short scenes. Each scene is a few words and an optional emoji; the paper stage stays while the words pass. Enough by itself on the board.",
        "- Use DrawingPad when the person wants to draw. It is enough by itself.",
      ],
    },
  ],
});
