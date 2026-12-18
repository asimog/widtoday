"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { Sketchbook, type SketchbookHandle, type SketchbookState } from "@lassfar/sketchbook/react";
import "@lassfar/sketchbook/style.css";
import { z } from "zod/v4";
import { artComponents, artGroup, Enter, Scene, SceneStyle } from "@/components/art/scene";
import { Player } from "@/components/basic/player";
import { keyed, listOf, piecesOf, shown } from "@/components/kit";
import { riseIn } from "./gsap-enter";
import { PrintedPhoto, Printing, Sheets } from "./paper-sheets";
import { Reading } from "./reading";
import { ReadToMe, useReadAloud } from "./voice";

/** A told story in a book whose pages turn. Sketchbook turns the pages; GSAP moves what is on them. */
export const BookPage = defineComponent({
  name: "BookPage",
  description: "One page: a few short sentences and a picture.",
  props: z.object({ words: z.string(), scene: Scene.ref, recording: z.string().optional().describe("a recording id you were given, for the page that tells that memory") }),
  component: ({ props, renderNode }) => (
    <div className="wt-paper">
      {renderNode(props.scene)}
      <p>{shown(props.words)}</p>
      <OwnVoice file={shown(props.recording)} />
    </div>
  ),
});

/** The voice a page was made from, always as it was recorded. */
const OwnVoice = ({ file }: { file: string }) =>
  /^[\w-]{8,}$/.test(file) ? <Player file={file} label="the recording this page comes from" /> : null;

export const PhotoPage = defineComponent({
  name: "PhotoPage",
  description: "One page with one of the family's own photos, for a book of photos or memories. Only with a photo id you were given.",
  props: z.object({ words: z.string(), photo: z.string(), recording: z.string().optional().describe("a recording id you were given") }),
  component: ({ props }) => (
    <div className="wt-paper">
      {/* eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy. */}
      {/^[\w-]{8,}$/.test(shown(props.photo)) && <img className="wt-page-photo" src={`/api/files/${shown(props.photo)}`} alt={shown(props.words)} />}
      <p>{shown(props.words)}</p>
      <OwnVoice file={shown(props.recording)} />
    </div>
  ),
});

export const SketchbookStory = defineComponent({
  name: "SketchbookStory",
  description: "A whole story in a picture book.",
  props: z.object({ title: z.string(), pages: z.array(z.union([BookPage.ref, PhotoPage.ref])) }),
  component: function SketchbookStoryView({ props, renderNode }) {
    const book = useRef<SketchbookHandle>(null);
    const { page, onPage, more } = useContext(Reading);
    const [start] = useState(page);
    const [state, setState] = useState<SketchbookState | null>(null);
    const printing = useContext(Printing);
    const voice = useReadAloud();
    const count = listOf(props.pages as unknown[]).length;
    // A book that opens again, such as when its next pages arrive, goes back to where the reader was.
    const back = useRef(start);
    // Until it has gone back there, the closed cover it opens on isn't where the reader is.
    const settled = useRef(start <= 0);
    useEffect(() => {
      const at = back.current;
      if (at <= 0 || !count) return;
      back.current = 0;
      const timer = setTimeout(() => void book.current?.goToPage(Math.min(at - 1, count - 1)).catch(() => {}), 60);
      return () => clearTimeout(timer);
    }, [count]);
    const wordsOf = (at: number) => shown(piecesOf(props.pages)[at]?.props.words);
    if (printing) return <SceneStyle value="storybook"><Sheets title={shown(props.title)} pages={piecesOf(props.pages).map((page) => ({ words: shown(page.props.words), picture: page.typeName === "PhotoPage" ? <PrintedPhoto file={shown(page.props.photo)} /> : renderNode(page.props.scene) }))} /></SceneStyle>;
    const pages = keyed(listOf(props.pages as unknown[]), renderNode);
    if (!pages.length) return <p className="wt-waiting">Opening the book…</p>;
    const open = state?.pages.at(-1);
    const where = state?.closed === "back" || state?.inside === "back" ? (more ? "More pages are coming" : "The end") : open === undefined ? shown(props.title) : `Page ${open + 1} of ${pages.length}`;
    return (
      <SceneStyle value="storybook">
        <Enter value={riseIn}>
          <div className="wt-told wt-book">
            <div className="wt-told-page">
            <Sketchbook
              ref={book}
              fit="contain"
              className="wt-sketchbook"
              pages={pages}
              defaultPage={start > 0 ? Math.min(start - 1, pages.length - 1) : undefined}
              cover={
                <div className="wt-cover">
                  <h1>{shown(props.title)}</h1>
                </div>
              }
              insideBackCover={<p className="wt-the-end wt-last">{more ? "The next pages are being written…" : "The end"}</p>}
              aria-label={shown(props.title)}
              onChange={(next) => {
                setState(next);
                const at = next.pages.at(-1);
                if (!settled.current) {
                  if (at === undefined) return;
                  settled.current = true;
                }
                if (voice.on && at !== undefined) void voice.read(at + 1, wordsOf(at));
                onPage(next.closed === "back" ? pages.length : at === undefined ? 0 : at + 1, pages.length);
              }}
            />
            </div>
            <nav className="wt-turn" aria-label="Pages">
              <button type="button" className="wt-button" data-style="quiet" disabled={state ? !state.canPrev : true} onClick={() => void book.current?.prev()}>
                Back
              </button>
              <span aria-live="polite">{where}</span>
              <ReadToMe on={voice.on} busy={voice.busy} onChange={(on) => {
                voice.toggle(on);
                const at = state?.pages.at(-1);
                if (on && at !== undefined) void voice.read(at + 1, wordsOf(at));
              }} />
              <button type="button" className="wt-button" disabled={state ? !state.canNext : false} onClick={() => {
                  // On a phone the inside of the cover would be a blank page of its own, so this goes straight to the first one.
                  const moved = state === null || state.closed === "front" ? book.current?.goToPage(0) : book.current?.next();
                  void moved?.catch(() => {});
                }}>
                Next
              </button>
            </nav>
          </div>
        </Enter>
      </SceneStyle>
    );
  },
});

export const library = createLibrary({
  id: "widtoday-book",
  root: "SketchbookStory",
  components: [SketchbookStory, BookPage, PhotoPage, ...artComponents],
  componentGroups: [
    {
      name: "The book",
      components: ["SketchbookStory", "BookPage", "PhotoPage"],
      notes: ["- PhotoPage is only for a book of the family's own photos or memories, when you are given photo ids. A story someone asks for uses BookPage.", "- No choices and no questions for the reader. The story ends on the last page."],
    },
    artGroup,
  ],
});
