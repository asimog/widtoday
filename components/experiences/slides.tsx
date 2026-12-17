"use client";

import { useContext, useRef, useState } from "react";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { motion } from "motion/react";
import { z } from "zod/v4";
import { artComponents, artGroup, Scene, SceneStyle } from "@/components/art/scene";
import { piecesOf, shown, useCalm } from "@/components/kit";
import { Printing, Sheets } from "./paper-sheets";
import { Reading } from "./reading";
import { Turning } from "./turning";

/** A told story as a slideshow. Motion moves the slides and their words, never the scene. */
export const StorySlide = defineComponent({
  name: "StorySlide",
  description: "One slide that fills the screen.",
  props: z.object({ heading: z.string(), words: z.string(), scene: Scene.ref, arrives: z.enum(["fade", "slide"]).optional() }),
  component: function StorySlideView({ props, renderNode }) {
    const calm = useCalm();
    return (
      <div className="wt-slide">
        <div className="wt-view">{renderNode(props.scene)}</div>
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

export const SlideStory = defineComponent({
  name: "SlideStory",
  description: "A whole story as a slideshow.",
  props: z.object({ title: z.string(), slides: z.array(StorySlide.ref) }),
  component: function SlideStoryView({ props, renderNode }) {
    const { page, onPage } = useContext(Reading);
    const calm = useCalm();
    const [at, setAt] = useState(Math.max(0, page - 1));
    const slides = piecesOf(props.slides, "StorySlide");
    const printing = useContext(Printing);
    const down = useRef<number | null>(null);
    const now = Math.min(at, slides.length - 1);
    if (printing) return <SceneStyle value="comic"><Sheets title={shown(props.title)} pages={slides.map((slide) => ({ heading: shown(slide.props.heading), words: shown(slide.props.words), picture: renderNode(slide.props.scene) }))} /></SceneStyle>;
    const slide = slides[now];
    if (!slide) return <p className="wt-waiting">Setting up the show…</p>;
    const go = (by: 1 | -1) => {
      const next = now + by;
      if (next < 0 || next >= slides.length) return;
      setAt(next);
      onPage(next + 1, slides.length);
    };
    const away = slide.props.arrives === "slide" ? { x: 48, opacity: 0 } : { opacity: 0 };
    return (
      <SceneStyle value="comic">
        <section
          className="wt-told wt-show" aria-label={shown(props.title)}
          onPointerDown={(event) => void (down.current = event.clientX)}
          onPointerUp={(event) => {
            const moved = event.clientX - (down.current ?? event.clientX);
            down.current = null;
            if (Math.abs(moved) > 48) go(moved < 0 ? 1 : -1);
          }}
        >
          <motion.div key={now} className="wt-told-page" initial={calm ? false : away} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.35 }}>{renderNode(slide)}</motion.div>
          <Turning at={now + 1} of={slides.length} what="Slides" go={go} />
        </section>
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
      notes: ["- A heading is a few words.", "- No choices and no questions for the reader. The last slide ends the story."],
    },
    artGroup,
  ],
});
