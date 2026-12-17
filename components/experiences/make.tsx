"use client";

import { createContext, useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { ReactSketchCanvas, type ReactSketchCanvasRef } from "react-sketch-canvas";
import { z } from "zod/v4";
import { DrawnPicture } from "@/components/art/picture";
import { KnownLooks } from "@/components/art/scene";
import { PLACES, TIMES, type PlaceName, type Time } from "@/components/art/doodle/places";
import { lookIn } from "@/components/art/doodle/people";
import { keyed, listOf, shown } from "@/components/kit";
import { AGES, FEELINGS, POSES, type Look } from "@/shared/looks";
import { seeded } from "@/shared/seed";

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

const NOTES = ["C4", "D4", "E4", "G4", "A4", "C5"];
const BEATS = 8;

export const BeatMaker = defineComponent({
  name: "BeatMaker",
  description: "A small music box: press squares to place notes, and it plays them round and round.",
  props: z.object({
    speed: z.number().describe("beats a minute, from 60 to 160"),
    notes: z.array(z.string()).describe('where it starts, as "row:beat" from 0:0 to 5:7, where row 0 is the lowest note'),
  }),
  component: function BeatMakerView({ props }) {
    const [placed, setPlaced] = useState<Set<string> | null>(null);
    const on = placed ?? new Set(listOf(props.notes).map(shown));
    const [beat, setBeat] = useState<number | null>(null);
    const playing = useRef<{ stop: () => void } | null>(null);
    const latest = useRef(on);
    useEffect(() => {
      latest.current = on;
    });
    useEffect(() => () => playing.current?.stop(), []);
    const start = async () => {
      if (playing.current) {
        playing.current.stop();
        playing.current = null;
        setBeat(null);
        return;
      }
      const Tone = await import("tone");
      // Browsers only allow sound after a press, and this is one.
      await Tone.start();
      const voice = new Tone.PolySynth(Tone.Synth, { oscillator: { type: "triangle" }, envelope: { attack: 0.01, decay: 0.3, sustain: 0.1, release: 0.8 } }).toDestination();
      voice.volume.value = -10;
      let at = 0;
      const loop = new Tone.Loop((time) => {
        const now = at % BEATS;
        NOTES.forEach((note, row) => latest.current.has(`${row}:${now}`) && voice.triggerAttackRelease(note, "8n", time));
        Tone.getDraw().schedule(() => setBeat(now), time);
        at++;
      }, "8n").start(0);
      Tone.getTransport().bpm.value = Math.min(160, Math.max(60, Number(props.speed) || 100));
      Tone.getTransport().start();
      playing.current = {
        stop: () => {
          loop.dispose();
          Tone.getTransport().stop();
          voice.dispose();
        },
      };
      setBeat(0);
    };
    return (
      <div className="wt-beats">
        <div className="wt-beat-grid" role="group" aria-label="Notes">
          {NOTES.map((note, row) => row)
            .reverse()
            .flatMap((row) =>
              Array.from({ length: BEATS }, (_, column) => {
                const key = `${row}:${column}`;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on.has(key)}
                    aria-label={`${NOTES[row]}, beat ${column + 1}`}
                    data-now={beat === column}
                    onClick={() => {
                      const next = new Set(on);
                      if (!next.delete(key)) next.add(key);
                      setPlaced(next);
                    }}
                  />
                );
              }),
            )}
        </div>
        <button type="button" className="wt-button" onClick={() => void start()}>
          {beat === null ? "Play" : "Stop"}
        </button>
      </div>
    );
  },
});

const pieces = [TitlePiece, PhotoPiece, PicturePiece, NotePiece, StickerPiece, TicketPiece, DrawingPad, BeatMaker] as const;

export const Creation = defineComponent({
  name: "Creation",
  description: "Something made: a scrapbook page, a card, a poster, a drawing or a tune, on a board of its own.",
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
  components: [Creation, ...pieces],
  componentGroups: [
    {
      name: "The board",
      components: ["Creation", ...pieces.map((piece) => piece.name)],
      notes: [
        "- A scrapbook page, card or poster starts with a TitlePiece and has 3 to 7 pieces.",
        "- Use DrawingPad when the person wants to draw, and BeatMaker when they want music. Each is enough by itself.",
        "- A BeatMaker starts with 6 to 14 notes that make a pleasant tune.",
      ],
    },
  ],
});
