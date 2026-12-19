"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { EmojiArt } from "@/components/art/emoji";
import { piecesOf, shown } from "@/components/kit";
import { seeded } from "@/shared/seed";
import "./paper.css";

/*
 * Paper things for Make: a diorama of standing cut-outs on a printed tabletop, and a small book card
 * that opens and turns. Both are drawn here from a short spec the AI writes; neither loads a 3D
 * engine. The pages are pieces on the Make board, like a greeting card or a photo.
 */

const KINDS = ["house", "tree", "person", "animal", "cloud", "sun", "hill", "cake", "star", "boat", "tent", "balloon"] as const;
const PALETTES = ["warm", "night", "garden", "sky"] as const;
const CARD_PALETTES = ["rose", "lemon", "mint", "sky", "lilac", "peach"] as const;
const PLACES = ["left", "middle", "right"] as const;
const SIZES = ["small", "medium", "large"] as const;
const FILE = /^[\w-]{8,}$/;
/** A drawing from our own emoji set, never a word or an address. */
const SYMBOL = /[^\x20-\x7e]/;

type Kind = (typeof KINDS)[number];
type Place = (typeof PLACES)[number];
type Size = (typeof SIZES)[number];

const known = <T extends string>(list: readonly T[], value: unknown, fallback: T): T => {
  const word = shown(value).trim().toLowerCase();
  return (list as readonly string[]).includes(word) ? (word as T) : fallback;
};

/** A colour the family can name, or one hex tint. Anything else keeps the kind's own paper. */
const NAMED: Record<string, string> = {
  lemon: "#f2d06b",
  mint: "#a8d5b5",
  rose: "#e9a2b5",
  sky: "#a9cbe8",
  lilac: "#c2b0e3",
  peach: "#f0b18d",
  cream: "#f6e8c9",
  wood: "#c08a5d",
  white: "#fffaf0",
};

/** Each kind at rest: the paper, the darker paper for its second shape, and a light sheet for details. */
const PAPER: Record<Kind, [main: string, deep: string, light: string]> = {
  house: ["#f1dfb9", "#cf7f78", "#fff6dd"],
  tree: ["#9cc98b", "#a8794f", "#d8ecc9"],
  person: ["#f0bd9b", "#c77e8f", "#fbe6d2"],
  animal: ["#d8b48d", "#b27a56", "#f4e3cb"],
  cloud: ["#f7f1e4", "#dfd4bd", "#fffdf6"],
  sun: ["#f4cf5f", "#e39a49", "#fbe9a6"],
  hill: ["#a9c98a", "#7fa465", "#cfe3b4"],
  cake: ["#eaa9b8", "#c77d90", "#fbe9d7"],
  star: ["#f5d36b", "#e4a64a", "#fdf0b8"],
  boat: ["#f2e7cd", "#c97867", "#fff8e6"],
  tent: ["#e8a17b", "#bf6c56", "#f8d2ae"],
  balloon: ["#e89aa9", "#b96a7c", "#fbe4e6"],
};

/** Where a kind stands: how wide it is on the table, how far up from the front edge, and its depth. */
const PLACE_OF: Record<Kind, { w: number; base: number; layer: number }> = {
  hill: { w: 72, base: 30, layer: 0 },
  cloud: { w: 30, base: 60, layer: 1 },
  sun: { w: 20, base: 63, layer: 1 },
  star: { w: 10, base: 67, layer: 1 },
  house: { w: 34, base: 18, layer: 2 },
  tree: { w: 28, base: 15, layer: 2 },
  tent: { w: 32, base: 16, layer: 2 },
  boat: { w: 30, base: 12, layer: 2 },
  animal: { w: 17, base: 14, layer: 3 },
  person: { w: 13, base: 14, layer: 3 },
  cake: { w: 20, base: 14, layer: 3 },
  balloon: { w: 12, base: 48, layer: 3 },
};

const ACROSS: Record<Place, number> = { left: 25, middle: 50, right: 75 };
const SCALE: Record<Size, number> = { small: 0.72, medium: 1, large: 1.36 };

const paperOf = (kind: Kind, colour: unknown): [string, string, string] => {
  const named = shown(colour).trim().toLowerCase();
  const base = NAMED[named] ?? (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(named) ? named : null);
  if (!base) return PAPER[kind];
  return [base, `color-mix(in srgb, ${base} 66%, #2b2233)`, `color-mix(in srgb, ${base} 42%, #fffaf0)`];
};

const varsOf = (kind: Kind, colour: unknown): CSSProperties => {
  const [main, deep, light] = paperOf(kind, colour);
  return {
    "--piece": main,
    "--piece-deep": deep,
    "--piece-light": light,
    "--piece-edge": `color-mix(in srgb, ${main} 58%, #2b2233)`,
  } as CSSProperties;
};

/** The cut-out itself. Every shape has a thin cut edge, from the stylesheet. */
function CutOut({ kind }: { kind: Kind }): ReactNode {
  switch (kind) {
    case "house":
      return (
        <svg viewBox="0 0 100 100" aria-hidden focusable="false">
          <rect x="73" y="24" width="9" height="21" rx="1" className="shade" />
          <path d="M8 50 L50 13 L92 50 Z" className="shade" />
          <rect x="16" y="48" width="68" height="46" rx="2" fill="var(--piece)" />
          <rect x="44" y="68" width="14" height="26" rx="1" className="shade" />
          <rect x="23" y="57" width="14" height="13" rx="1" className="light" />
          <rect x="64" y="57" width="14" height="13" rx="1" className="light" />
          <path d="M30 57 V70 M23 63.5 H37 M71 57 V70 M64 63.5 H78" className="line" />
        </svg>
      );
    case "tree":
      return (
        <svg viewBox="0 0 100 120" aria-hidden focusable="false">
          <rect x="45" y="72" width="10" height="44" rx="3" className="shade" />
          <circle cx="50" cy="46" r="30" fill="var(--piece)" />
          <circle cx="26" cy="64" r="20" fill="var(--piece)" />
          <circle cx="74" cy="64" r="20" fill="var(--piece)" />
          <circle cx="38" cy="34" r="6" className="light" />
          <circle cx="65" cy="56" r="5" className="light" />
        </svg>
      );
    case "person":
      return (
        <svg viewBox="0 0 60 100" aria-hidden focusable="false">
          <circle cx="30" cy="15" r="12" fill="var(--piece)" />
          <path d="M30 30 C17 30 14 41 14 52 V68 H46 V52 C46 41 43 30 30 30 Z" className="shade" />
          <rect x="20" y="66" width="7" height="29" rx="3.5" fill="var(--piece)" />
          <rect x="33" y="66" width="7" height="29" rx="3.5" fill="var(--piece)" />
          <rect x="11" y="42" width="8" height="25" rx="4" fill="var(--piece)" transform="rotate(12 15 42)" />
          <rect x="41" y="42" width="8" height="25" rx="4" fill="var(--piece)" transform="rotate(-12 45 42)" />
          <rect x="18" y="92" width="12" height="6" rx="3" className="shade" />
          <rect x="31" y="92" width="12" height="6" rx="3" className="shade" />
        </svg>
      );
    case "animal":
      return (
        <svg viewBox="0 0 100 70" aria-hidden focusable="false">
          <path d="M78 54 C94 52 96 38 86 33" className="line" />
          <ellipse cx="44" cy="45" rx="28" ry="18" fill="var(--piece)" />
          <circle cx="73" cy="30" r="17" fill="var(--piece)" />
          <path d="M62 18 L59 5 L72 14 Z" className="shade" />
          <path d="M82 16 L92 8 L87 24 Z" className="shade" />
          <ellipse cx="43" cy="52" rx="15" ry="8" className="light" />
          <circle cx="67" cy="29" r="2.5" className="shade" />
          <circle cx="80" cy="29" r="2.5" className="shade" />
          <rect x="26" y="56" width="9" height="11" rx="4" className="shade" />
          <rect x="58" y="56" width="9" height="11" rx="4" className="shade" />
        </svg>
      );
    case "cloud":
      return (
        <svg viewBox="0 0 100 60" aria-hidden focusable="false">
          <path d="M17 54 C2 54 2 33 17 32 C19 18 40 13 49 26 C58 11 80 16 82 31 C96 31 98 52 82 54 Z" fill="var(--piece)" />
          <path d="M25 43 C31 36 40 36 45 43" className="line" />
          <path d="M58 43 C64 35 73 35 78 43" className="line" />
        </svg>
      );
    case "sun":
      return (
        <svg viewBox="0 0 100 100" aria-hidden focusable="false">
          <g className="shade">
            {Array.from({ length: 8 }, (_, index) => (
              <rect key={index} x="47" y="1" width="6" height="14" rx="3" transform={`rotate(${index * 45} 50 50)`} />
            ))}
          </g>
          <circle cx="50" cy="50" r="27" fill="var(--piece)" />
          <circle cx="50" cy="50" r="17" className="light" opacity="0.55" />
        </svg>
      );
    case "hill":
      return (
        <svg viewBox="0 0 100 45" aria-hidden focusable="false">
          <path d="M0 45 C13 5 43 2 57 23 L64 45 Z" fill="var(--piece)" />
          <path d="M52 45 C65 13 88 9 100 45 Z" className="shade" />
          <path d="M16 43 C24 24 36 22 45 33" className="line" />
        </svg>
      );
    case "cake":
      return (
        <svg viewBox="0 0 80 100" aria-hidden focusable="false">
          <ellipse cx="40" cy="94" rx="35" ry="5" className="shade" />
          <rect x="12" y="62" width="56" height="30" rx="4" fill="var(--piece)" />
          <path d="M12 64 Q20 53 28 64 Q36 53 44 64 Q52 53 60 64 Q66 56 68 64 V72 H12 Z" className="light" />
          <rect x="16" y="42" width="48" height="22" rx="4" fill="var(--piece)" />
          <path d="M16 44 Q24 35 32 44 Q40 35 48 44 Q56 35 64 44 V50 H16 Z" className="light" />
          <g className="shade">
            <rect x="25" y="25" width="5" height="17" rx="2.5" />
            <rect x="37" y="23" width="5" height="19" rx="2.5" />
            <rect x="49" y="25" width="5" height="17" rx="2.5" />
          </g>
          <g className="light">
            <ellipse cx="27.5" cy="20" rx="3.5" ry="5" />
            <ellipse cx="39.5" cy="18" rx="3.5" ry="5" />
            <ellipse cx="51.5" cy="20" rx="3.5" ry="5" />
          </g>
        </svg>
      );
    case "star":
      return (
        <svg viewBox="0 0 100 100" aria-hidden focusable="false">
          <path d="M50 8 L61 37 L92 38 L67 57 L76 87 L50 69 L24 87 L33 57 L8 38 L39 37 Z" fill="var(--piece)" />
          <circle cx="50" cy="47" r="7" className="light" opacity="0.6" />
        </svg>
      );
    case "boat":
      return (
        <svg viewBox="0 0 100 70" aria-hidden focusable="false">
          <path d="M8 46 H92 L76 64 H24 Z" className="shade" />
          <rect x="48" y="9" width="3.5" height="39" className="shade" />
          <path d="M51 12 L78 44 H51 Z" className="light" />
          <path d="M46 16 L24 44 H46 Z" fill="var(--piece)" />
          <path d="M2 68 Q18 62 34 68 T66 68 T98 68" className="line" />
        </svg>
      );
    case "tent":
      return (
        <svg viewBox="0 0 100 80" aria-hidden focusable="false">
          <path d="M50 7 L92 72 H8 Z" fill="var(--piece)" />
          <path d="M50 8 V72" className="line" />
          <path d="M50 33 L70 72 H30 Z" className="shade" />
          <path d="M50 7 L8 72 M50 7 L92 72" className="line" />
          <path d="M16 72 H84" className="line" />
        </svg>
      );
    case "balloon":
      return (
        <svg viewBox="0 0 60 120" aria-hidden focusable="false">
          <ellipse cx="30" cy="34" rx="21" ry="27" fill="var(--piece)" />
          <ellipse cx="23" cy="24" rx="5" ry="8" className="light" opacity="0.7" transform="rotate(-18 23 24)" />
          <path d="M24 60 L30 68 L36 60 Z" className="shade" />
          <path d="M30 68 C38 80 22 90 30 103 C34 111 26 115 24 118" className="line" />
        </svg>
      );
  }
}

/** One piece the AI writes. On its own it is a small cut-out; inside a PaperDiorama it is placed. */
export const PaperPiece = defineComponent({
  name: "PaperPiece",
  description: "One paper cut-out for a diorama. The kind is one of house, tree, person, animal, cloud, sun, hill, cake, star, boat, tent or balloon. At is left, middle or right; size is small, medium or large; colour is lemon, mint, rose, sky, lilac, peach, cream or wood, or a hex tint. Only used inside a PaperDiorama.",
  props: z.object({
    kind: z.string().max(24).describe("one of: house, tree, person, animal, cloud, sun, hill, cake, star, boat, tent, balloon"),
    name: z.string().max(60).optional().describe("what it is, in a few words, for the little label under the scene"),
    at: z.string().max(12).optional().describe("left, middle or right"),
    size: z.string().max(12).optional().describe("small, medium or large"),
    colour: z.string().max(20).optional().describe("lemon, mint, rose, sky, lilac, peach, cream or wood, or a hex tint"),
  }),
  component: ({ props }) => {
    const kind = known(KINDS, props.kind, "star");
    return (
      <div className="wt-paper-swatch" style={varsOf(kind, props.colour)} role="img" aria-label={shown(props.name) || kind}>
        <CutOut kind={kind} />
      </div>
    );
  },
});

/** The diorama: cut-outs standing on a printed table, with a title on paper and one fold control. */
export const PaperDiorama = defineComponent({
  name: "PaperDiorama",
  description: "A small paper diorama on a tabletop: layered paper cut-outs with cut edges and soft shadows that fold up when it opens. A title, a palette (warm, night, garden or sky) and five to ten PaperPiece cut-outs. Press the fold control to lay it flat or stand it up.",
  props: z.object({
    title: z.string().max(80),
    palette: z.string().max(16).optional().describe("warm, night, garden or sky"),
    pieces: z.array(PaperPiece.ref).max(14),
  }),
  component: function PaperDioramaView({ props }) {
    const [standing, setStanding] = useState(true);
    // The fold-up is a one-time entrance. Once it has played, the same control moves on transitions.
    const [settled, setSettled] = useState(false);
    useEffect(() => {
      const timer = setTimeout(() => setSettled(true), 1600);
      return () => clearTimeout(timer);
    }, []);
    const palette = known(PALETTES, props.palette, "warm");
    const pieces = piecesOf(props.pieces, "PaperPiece").slice(0, 14);
    const title = shown(props.title).trim();
    const names = [...new Set(pieces.map((piece) => shown(piece.props.name).trim()).filter(Boolean))];
    return (
      <figure className="wt-diorama" data-palette={palette} aria-label={title || "A paper diorama"}>
        {title && <figcaption className="wt-diorama-strip">{title}</figcaption>}
        <div className="wt-diorama-stage" data-standing={standing} data-settled={settled}>
          {pieces.map((piece, index) => {
            const kind = known(KINDS, piece.props.kind, "star");
            const place = known(PLACES, piece.props.at, "middle");
            const size = known(SIZES, piece.props.size, "medium");
            const geometry = PLACE_OF[kind];
            const width = geometry.w * SCALE[size];
            const half = width / 2;
            const wobble = seeded(`${kind}:${shown(piece.props.name)}:${place}:${size}:${index}`);
            const x = Math.min(100 - half - 1, Math.max(half + 1, ACROSS[place] + wobble.between(-3.4, 3.4)));
            const turn = wobble.between(-4.5, 4.5);
            const style = {
              ...varsOf(kind, piece.props.colour),
              "--x": x,
              "--w": width,
              "--base": geometry.base,
              "--layer": geometry.layer,
              "--order": index,
              "--turn": `${turn}deg`,
              "--delay": `${index * 55 + wobble.whole(0, 80)}ms`,
            } as CSSProperties;
            const name = shown(piece.props.name).trim();
            return (
              <div className="wt-paper-slot" key={piece.componentId ?? `${kind}-${index}`} style={style}>
                {geometry.base < 40 && <span className="wt-paper-shadow" aria-hidden />}
                <figure className="wt-paper-piece" data-kind={kind} data-at={place} data-size={size} role="img" aria-label={name || kind}>
                  <CutOut kind={kind} />
                </figure>
              </div>
            );
          })}
        </div>
        {names.length > 0 && <p className="wt-diorama-legend">{names.map((name) => <span key={name}>{name}</span>)}</p>}
        <div className="wt-diorama-tools">
          <button type="button" className="wt-paper-tool" onClick={() => {
            setSettled(true);
            setStanding(!standing);
          }}>
            {standing ? "Fold it flat" : "Stand it up"}
          </button>
          <span className="wt-hidden" aria-live="polite">{standing ? "The diorama is standing." : "The diorama is folded flat."}</span>
          <small>{pieces.length ? `${pieces.length} ${pieces.length === 1 ? "piece" : "pieces"} of paper` : "No pieces yet"}</small>
        </div>
      </figure>
    );
  },
});

type Spread = { headline: string; message: string; picture: string };

const spreadsIn = (pages: unknown): Spread[] =>
  (Array.isArray(pages) ? pages : []).slice(0, 4).flatMap((page: { headline?: unknown; message?: unknown; picture?: unknown } | null) => {
    const headline = shown(page?.headline).trim();
    const message = shown(page?.message).trim();
    if (!headline && !message) return [];
    return [{ headline, message, picture: shown(page?.picture).trim() }];
  });

/**
 * One picture for a page. Only the family's own file ids become photos; anything else short is drawn
 * from our emoji set, so a program can never point the card at an address of its own.
 */
const Picture = ({ picture }: { picture: string }) => {
  if (!picture) return <span className="wt-cardbook-mark" aria-hidden>✦</span>;
  if (FILE.test(picture)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy.
      <img className="wt-cardbook-photo" src={`/api/files/${picture}?preview`} alt="" />
    );
  }
  return SYMBOL.test(picture) && [...picture].length <= 8
    ? <EmojiArt emoji={[picture]} className="wt-cardbook-emoji" />
    : <span className="wt-cardbook-mark" aria-hidden>✦</span>;
};

/** A card as a small book: a cover that folds open, two to four spreads, and a signed ending. */
export const PaperScroll = defineComponent({
  name: "PaperScroll",
  description:
    "A paper story told by scrolling: two to five short scenes. Each scene has a few words and an optional emoji, and the paper stage stays while the words pass. It is enough by itself on the board.",
  props: z.object({
    title: z.string().max(80),
    scenes: z
      .array(
        z.object({
          words: z.string().max(240).describe("one or two short sentences for this scene"),
          emoji: z.string().max(8).optional().describe("one emoji for the scene's paper marker"),
        }),
      )
      .min(2)
      .max(5),
  }),
  component: function PaperScrollView({ props }) {
    const title = shown(props.title).trim() || "A paper story";
    const scenes = (Array.isArray(props.scenes) ? props.scenes : []).flatMap((each) => {
      if (!each || typeof each !== "object" || Array.isArray(each)) return [];
      const words = shown((each as { words?: unknown }).words).trim();
      return words ? [{ words, emoji: shown((each as { emoji?: unknown }).emoji).trim() }] : [];
    });
    return (
      <section className="wt-paper-scroll" aria-label={title}>
        <div className="wt-paper-scroll-stage" aria-hidden>
          <span className="wt-paper-scroll-sun" />
          <span className="wt-paper-scroll-hill" />
          <span className="wt-paper-scroll-house" />
          <span className="wt-paper-scroll-tree" />
        </div>
        <strong className="wt-paper-scroll-title">{title}</strong>
        {scenes.map((scene, index) => (
          <article className="wt-paper-scroll-scene" key={`${index}-${scene.words.slice(0, 12)}`}>
            <small>{String(index + 1).padStart(2, "0")}</small>
            {scene.emoji && (
              <span className="wt-paper-scroll-mark" aria-hidden>
                {/* eslint-disable-next-line @next/next/no-img-element -- Our own Fluent drawing, the same for everyone. */}
                <img src={`/art/${encodeURIComponent(scene.emoji)}`} alt="" draggable={false} />
              </span>
            )}
            <p>{scene.words}</p>
          </article>
        ))}
      </section>
    );
  },
});

export const CardBook = defineComponent({
  name: "CardBook",
  description: "A greeting card as a small book: a cover with the title, two to four spreads to turn through with Back and Next, and a signed ending. The palette is rose, lemon, mint, sky, lilac or peach. One emoji or one of the family's photo ids may sit on a spread. Enough by itself on the board.",
  props: z.object({
    title: z.string().max(60),
    to: z.string().max(80).optional().describe("who it is for"),
    from: z.string().max(80).optional().describe("who it is from, written at the end"),
    palette: z.string().max(16).optional().describe("rose, lemon, mint, sky, lilac or peach"),
    pages: z.array(z.object({
      headline: z.string().max(60),
      message: z.string().max(420),
      picture: z.string().max(90).optional().describe("one emoji such as 🎂, or a photo's file id from list_photos"),
    })).min(2).max(4),
  }),
  component: function CardBookView({ props }) {
    const spreads = spreadsIn(props.pages);
    const total = spreads.length;
    const palette = known(CARD_PALETTES, props.palette, "rose");
    const title = shown(props.title).trim();
    const to = shown(props.to).trim();
    const from = shown(props.from).trim();
    const [at, setAt] = useState(-1);
    const [turn, setTurn] = useState<"next" | "back">("next");
    const heading = useRef<HTMLHeadingElement>(null);
    const cover = useRef<HTMLButtonElement>(null);
    const moveTo = useRef<"page" | "cover" | null>(null);
    // A page or the cover may arrive after a press; only then is focus moved, never on a stream update.
    const where = Math.max(-1, Math.min(at, total));

    useEffect(() => {
      if (moveTo.current === "page") heading.current?.focus();
      if (moveTo.current === "cover") cover.current?.focus();
      moveTo.current = null;
    }, [where]);

    const go = (next: number) => {
      const toPage = Math.max(-1, Math.min(total, next));
      if (toPage === where) return;
      setTurn(toPage > where ? "next" : "back");
      setAt(toPage);
    };
    const open = () => {
      if (!total) return;
      moveTo.current = "page";
      go(0);
    };
    const close = () => {
      moveTo.current = "cover";
      go(-1);
    };
    const key = (event: KeyboardEvent<HTMLDivElement>) => {
      if (where < 0) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        go(where + 1);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (where <= 0) close();
        else go(where - 1);
      }
    };
    const page = where >= 0 && where < total ? spreads[where] : null;
    const label = where < 0 ? "The card is closed" : where >= total ? "The end" : `Page ${where + 1} of ${total}`;
    return (
      <section className="wt-cardbook" data-palette={palette} aria-label={title || "A card book"}>
        <div className="wt-cardbook-book" data-open={where >= 0} data-dir={turn} onKeyDown={key}>
          <div className="wt-cardbook-pages">
            {page && (
              <article className="wt-cardbook-spread" key={`page-${where}`} data-turn={turn}>
                <div className="wt-cardbook-art">
                  <Picture picture={page.picture} />
                </div>
                <div className="wt-cardbook-page">
                  {to && <p className="wt-cardbook-kicker">For {to}</p>}
                  <h3 ref={heading} tabIndex={-1}>{page.headline}</h3>
                  <p>{page.message}</p>
                  <span className="wt-cardbook-folio" aria-hidden>{where + 1}</span>
                </div>
              </article>
            )}
            {where >= total && total > 0 && (
              <article className="wt-cardbook-spread wt-cardbook-signature" key="signature" data-turn={turn}>
                <p className="wt-cardbook-kicker">{to ? `For ${to}` : "For you"}</p>
                <h3 ref={heading} tabIndex={-1}>{from ? "With love," : "The end"}</h3>
                {from && <strong>{from}</strong>}
                {title && <span className="wt-cardbook-sign-off">{title}</span>}
              </article>
            )}
            {total === 0 && <p className="wt-cardbook-waiting">The card is still being written.</p>}
          </div>
          <button
            ref={cover}
            type="button"
            className="wt-cardbook-cover"
            aria-expanded={where >= 0}
            aria-hidden={where >= 0 || undefined}
            tabIndex={where >= 0 ? -1 : 0}
            aria-label={`Open the card: ${title || "a card"}`}
            onClick={open}
          >
            <span className="wt-cardbook-cover-frame">
              <small>{to ? `For ${to}` : "A card for you"}</small>
              <strong>{title || "A card"}</strong>
              <em>{total ? "Press to open" : "Still being written"}</em>
            </span>
          </button>
        </div>
        <nav className="wt-cardbook-tools" aria-label="Pages">
          <button type="button" className="wt-paper-tool" data-kind="back" disabled={where < 0} onClick={() => (where <= 0 ? close() : go(where - 1))}>Back</button>
          <span aria-live="polite">{label}</span>
          <button type="button" className="wt-paper-tool" data-kind="next" disabled={where < 0 || where >= total} onClick={() => go(where + 1)}>Next</button>
        </nav>
      </section>
    );
  },
});

