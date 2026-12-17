"use client";

import { useContext, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { Deck, DeckContext, fadeTransition, Slide, slideTransition } from "spectacle";
import { motion } from "motion/react";
import { z } from "zod/v4";
import { artComponents, artGroup, Scene, SceneStyle } from "@/components/art/scene";
import { piecesOf, shown, useCalm } from "@/components/kit";
import { Printing, Sheets } from "./paper-sheets";
import { Reading } from "./reading";

/**
 * A told story as a slideshow. Spectacle takes the whole window and the page's address, so this is
 * only ever shown on a page of its own.
 */
export const StorySlide = defineComponent({
  name: "StorySlide",
  description: "One slide that fills the screen.",
  props: z.object({ heading: z.string(), words: z.string(), scene: Scene.ref, arrives: z.enum(["fade", "slide"]).optional() }),
  component: function StorySlideView({ props, renderNode }) {
    const calm = useCalm();
    return (
      <div className="wt-slide">
        {renderNode(props.scene)}
        <h2>{shown(props.heading)}</h2>
        <p>
          {/* Each word arrives in turn. Motion moves only the words, never the scene. */}
          {shown(props.words).split(" ").map((word, index) => (
            <motion.span key={index} initial={calm ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + index * 0.06 }}>
              {word}{" "}
            </motion.span>
          ))}
        </p>
      </div>
    );
  },
});

/** Slides take the shape of the window, so a phone held upright has no empty bars. */
const themeFor = (shape: number) => ({ size: { width: 1000, height: Math.round(1000 * shape) }, colors: { primary: "#ffffff", secondary: "#ffd45c", tertiary: "#14124a" } });
const watchShape = (changed: () => void) => {
  addEventListener("resize", changed);
  return () => removeEventListener("resize", changed);
};
const useShape = () => useSyncExternalStore(watchShape, () => Math.round(Math.min(2.2, Math.max(0.5, innerHeight / innerWidth)) * 100) / 100, () => 1);

/** Pressing is easier to find than swiping, and works for someone using a keyboard or a switch. */
function Moves({ at, of }: { at: number; of: number }) {
  const { stepForward, stepBackward } = useContext(DeckContext);
  // Outside the slide, which Spectacle shrinks to fit the window.
  return createPortal(
    <div className="wt-slide-moves">
      <button type="button" disabled={at <= 1} onClick={stepBackward}>Back</button>
      <span>{at} of {of}</span>
      <button type="button" disabled={at >= of} onClick={stepForward}>Next</button>
    </div>,
    document.body,
  );
}

export const SlideStory = defineComponent({
  name: "SlideStory",
  description: "A whole story as a slideshow.",
  props: z.object({ title: z.string(), slides: z.array(StorySlide.ref) }),
  component: function SlideStoryView({ props, renderNode }) {
    const { onPage } = useContext(Reading);
    const slides = piecesOf(props.slides, "StorySlide");
    const [seen, setSeen] = useState(-1);
    const shape = useShape();
    const theme = useMemo(() => themeFor(shape), [shape]);
    const printing = useContext(Printing);
    if (printing) return <SceneStyle value="comic"><Sheets title={shown(props.title)} pages={slides.map((slide) => ({ heading: shown(slide.props.heading), words: shown(slide.props.words), picture: renderNode(slide.props.scene) }))} /></SceneStyle>;
    if (!slides.length) return <p className="wt-waiting">Setting up the show…</p>;
    return (
      <SceneStyle value="comic">
        <Deck
          theme={theme}
          template={({ slideNumber, numberOfSlides }) => {
            // Spectacle says where it is only here.
            if (slideNumber !== seen) queueMicrotask(() => (setSeen(slideNumber), onPage(slideNumber, numberOfSlides)));
            return (
              <Moves at={slideNumber} of={numberOfSlides} />
            );
          }}
        >
          {slides.map((slide, index) => (
            <Slide key={slide.componentId ?? index} padding={0} transition={slide.props.arrives === "slide" ? slideTransition : fadeTransition}>
              {renderNode(slide)}
            </Slide>
          ))}
        </Deck>
      </SceneStyle>
    );
  },
});

export const library = createLibrary({
  id: "widtoday-slides",
  root: "SlideStory",
  components: [SlideStory, StorySlide, ...artComponents],
  componentGroups: [
    {
      name: "The slides",
      components: ["SlideStory", "StorySlide"],
      notes: ["- Write 6 to 10 slides. A heading has at most 6 words, and words at most 28.", "- No choices and no questions for the reader. The last slide ends the story."],
    },
    artGroup,
  ],
});
