"use client";

import { lazy, Suspense, useContext, useEffect, useState } from "react";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { artComponents, artGroup, Scene, SceneStyle } from "@/components/art/scene";
import { piecesOf, shown } from "@/components/kit";
import { Canvas } from "@/vendor/canvas-ui/Canvas";
import { Printing, Sheets } from "./paper-sheets";
import { Reading } from "./reading";

// It brings a 3D engine with it, so it loads only when a moment needs it.
const ParticleObject = lazy(() => import("@/vendor/canvas-ui/ParticleObject"));

/**
 * The moving paper needs a graphics chip. Where it would make the page slow, the same colour stays
 * still instead. It looks once, for about a second, after the page has settled.
 */
function useTooSlow() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    let frames = 0;
    let frame = 0;
    let began = 0;
    const count = (now: number) => {
      began ||= now;
      frames++;
      if (now - began < 1200) frame = requestAnimationFrame(count);
      else if (frames < 24) setSlow(true);
    };
    const settle = setTimeout(() => (frame = requestAnimationFrame(count)), 1500);
    return () => {
      clearTimeout(settle);
      cancelAnimationFrame(frame);
    };
  }, []);
  return slow;
}

/** A quiet story in a few moments, in ink on paper drawn by Canvas UI. */
export const Moment = defineComponent({
  name: "Moment",
  description: "One moment: a few words over a picture in ink.",
  props: z.object({ words: z.string(), scene: Scene.ref }),
  component: ({ props, renderNode }) => (
    <div className="wt-moment">
      {renderNode(props.scene)}
      <p>{shown(props.words)}</p>
    </div>
  ),
});

export const DustMoment = defineComponent({
  name: "DustMoment",
  description: "One moment where a single thing is made of drifting dust, for something remembered, lost or imagined.",
  props: z.object({ words: z.string(), emoji: z.string().describe("the one thing, such as 🌙") }),
  component: ({ props }) => (
    <div className="wt-moment" data-dust>
      <div className="wt-dust" role="img" aria-label={shown(props.emoji)}>
        {shown(props.emoji) && (
          <Suspense fallback={null}>
            <ParticleObject src={`/art/${encodeURIComponent(shown(props.emoji))}`} count={5000} color="#4b4660" background="#f4ecdc" orbit={false} zoom={false} style={{ height: "100%" }} />
          </Suspense>
        )}
      </div>
      <p>{shown(props.words)}</p>
    </div>
  ),
});

export const DreamStory = defineComponent({
  name: "DreamStory",
  description: "A whole short, dreamlike story.",
  props: z.object({ title: z.string(), moments: z.array(z.union([Moment.ref, DustMoment.ref])) }),
  component: function DreamStoryView({ props, renderNode }) {
    const { page, onPage } = useContext(Reading);
    const [at, setAt] = useState(page);
    const slow = useTooSlow();
    const moments = piecesOf(props.moments);
    const printing = useContext(Printing);
    if (printing) {
      return (
        <SceneStyle value="ink">
          <Sheets
            title={shown(props.title)}
            pages={moments.map((each) => ({
              words: shown(each.props.words),
              // Dust only drifts on a screen, so on paper it is a still drawing.
              // eslint-disable-next-line @next/next/no-img-element -- A small drawing from our own address.
              picture: each.typeName === "DustMoment" ? <img className="wt-printed-dust" src={`/art/${encodeURIComponent(shown(each.props.emoji))}`} alt="" /> : renderNode(each.props.scene),
            }))}
          />
        </SceneStyle>
      );
    }
    if (!moments.length) return <p className="wt-waiting">Drifting off…</p>;
    const now = Math.min(Math.max(at, 0), moments.length - 1);
    const go = (next: number) => {
      setAt(next);
      onPage(next, moments.length);
    };
    const moment = moments[now]!;
    const inside = (
      <>
          <h1>{shown(props.title)}</h1>
          <div key={moment.componentId ?? now} className="wt-fade">
            {renderNode(moment)}
          </div>
          <nav className="wt-turn" aria-label="Moments">
            <button type="button" className="wt-button" data-style="quiet" disabled={now === 0} onClick={() => go(now - 1)}>
              Back
            </button>
            <span aria-live="polite">
              {now + 1} of {moments.length}
            </span>
            <button type="button" className="wt-button" disabled={now === moments.length - 1} onClick={() => go(now + 1)}>
              Next
            </button>
          </nav>
      </>
    );
    return <SceneStyle value="ink">{slow ? <div className="wt-dream">{inside}</div> : <Canvas preset="paper" layer="background" className="wt-dream">{inside}</Canvas>}</SceneStyle>;
  },
});

export const library = createLibrary({
  id: "widtoday-dream",
  root: "DreamStory",
  components: [DreamStory, Moment, DustMoment, ...artComponents],
  componentGroups: [
    {
      name: "The moments",
      components: ["DreamStory", "Moment", "DustMoment"],
      notes: ["- Write 4 to 6 moments of at most 24 words. At most one is a DustMoment.", "- Quiet and poetic. No choices and no questions for the reader."],
    },
    artGroup,
  ],
});
