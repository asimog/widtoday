"use client";

import { useContext, useRef, useState } from "react";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { Sketchbook, type SketchbookHandle, type SketchbookState } from "@lassfar/sketchbook/react";
import "@lassfar/sketchbook/style.css";
import { z } from "zod/v4";
import { artComponents, artGroup, Enter, Scene, SceneStyle } from "@/components/art/scene";
import { keyed, listOf, shown } from "@/components/kit";
import { riseIn } from "./gsap-enter";
import { Reading } from "./reading";

/** A told story in a book whose pages turn. Sketchbook turns the pages; GSAP moves what is on them. */
export const BookPage = defineComponent({
  name: "BookPage",
  description: "One page: a few short sentences and a picture.",
  props: z.object({ words: z.string(), scene: Scene.ref }),
  component: ({ props, renderNode }) => (
    <div className="wt-paper">
      {renderNode(props.scene)}
      <p>{shown(props.words)}</p>
    </div>
  ),
});

export const SketchbookStory = defineComponent({
  name: "SketchbookStory",
  description: "A whole story in a picture book.",
  props: z.object({ title: z.string(), pages: z.array(BookPage.ref) }),
  component: function SketchbookStoryView({ props, renderNode }) {
    const book = useRef<SketchbookHandle>(null);
    const { page, onPage } = useContext(Reading);
    const [start] = useState(page);
    const [state, setState] = useState<SketchbookState | null>(null);
    const pages = keyed(listOf(props.pages as unknown[]), renderNode);
    if (!pages.length) return <p className="wt-waiting">Opening the book…</p>;
    const open = state?.pages.at(-1);
    const where = state?.closed === "back" || state?.inside === "back" ? "The end" : open === undefined ? shown(props.title) : `Page ${open + 1} of ${pages.length}`;
    return (
      <SceneStyle value="storybook">
        <Enter value={riseIn}>
          <div className="wt-book">
            <Sketchbook
              ref={book}
              pages={pages}
              defaultPage={start > 0 ? Math.min(start - 1, pages.length - 1) : undefined}
              cover={
                <div className="wt-cover">
                  <h1>{shown(props.title)}</h1>
                </div>
              }
              insideBackCover={<p className="wt-the-end wt-last">The end</p>}
              aria-label={shown(props.title)}
              onChange={(next) => {
                setState(next);
                const at = next.pages.at(-1);
                onPage(next.closed === "back" ? pages.length : at === undefined ? 0 : at + 1, pages.length);
              }}
            />
            <nav className="wt-turn" aria-label="Pages">
              <button type="button" className="wt-button" data-style="quiet" disabled={state ? !state.canPrev : true} onClick={() => void book.current?.prev()}>
                Back
              </button>
              <span aria-live="polite">{where}</span>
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
  components: [SketchbookStory, BookPage, ...artComponents],
  componentGroups: [
    {
      name: "The book",
      components: ["SketchbookStory", "BookPage"],
      notes: ["- Write 6 to 8 pages, each with at most 45 words.", "- No choices and no questions for the reader. The story ends on the last page."],
    },
    artGroup,
  ],
});
