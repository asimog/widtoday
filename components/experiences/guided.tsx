"use client";

import { useContext, useEffect, useRef } from "react";
import { createLibrary, defineAction, defineComponent, useTriggerAction } from "@openuidev/react-lang";
import { animate, stagger, steps } from "animejs";
import { z } from "zod/v4";
import { artComponents, artGroup, Enter, Scene, SceneStyle } from "@/components/art/scene";
import { shown, useCalm, useUnchecked } from "@/components/kit";
import { Button as PixelButton } from "@/vendor/8bitcn/button";
import { ReadToMe, useReadAloud } from "./voice";
import { ActionButton, CardDouble } from "@/vendor/sacred";
import { GuidedLook, Open } from "./guided-context";
import { Printing, Sheets } from "./paper-sheets";

/** Sprites hop in one frame at a time. anime.js moves everything here; no other engine is used. */
function hopIn(scene: HTMLElement) {
  const moving = scene.querySelectorAll("[data-moves]");
  if (!moving.length) return;
  const run = animate(moving, { translateY: ["-18%", "0%"], opacity: [0, 1], duration: 520, delay: stagger(130, { start: 160 }), ease: steps(6) });
  return () => void run.revert();
}

export const Choose = defineAction({
  name: "Choose",
  description: "Takes one of the two choices. The app sends it; never write it.",
  params: z.object({ pick: z.enum(["first", "second"]) }),
});

export const TwoChoices = defineComponent({
  name: "TwoChoices",
  description: "The only two things the reader can do next. They lead to clearly different events.",
  props: z.object({ first: z.string(), second: z.string() }),
  component: function TwoChoicesView({ props }) {
    const look = useContext(GuidedLook);
    const open = useContext(Open);
    const trigger = useTriggerAction();
    const unchecked = useUnchecked();
    return (
      <div className="wt-two" role="group" aria-label="What happens next?">
        {(["first", "second"] as const).map((pick) => {
          const why = open[pick];
          const label = shown(props[pick]);
          const press = () => void (!unchecked && trigger(label, undefined, { type: "Choose", params: { pick } } as never));
          const stopped = Boolean(why) || open.busy || unchecked;
          return (
            <div key={pick}>
              {look === "console" ? (
                <ActionButton hotkey={pick === "first" ? "A" : "B"} disabled={stopped} onClick={press}>
                  {label}
                </ActionButton>
              ) : (
                <PixelButton type="button" disabled={stopped} onClick={press}>
                  {label}
                </PixelButton>
              )}
              {why && <small>{why}</small>}
            </div>
          );
        })}
      </div>
    );
  },
});

export const TheEnd = defineComponent({
  name: "TheEnd",
  description: "The story finishes here.",
  props: z.object({ ending: z.string().describe("a name for this ending, such as The lantern keeper") }),
  component: ({ props }) => <p className="wt-the-end">The end: {shown(props.ending)}</p>,
});

/** Words typed out a letter at a time. They are all there for a screen reader from the start. */
function Typed({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const calm = useCalm();
  useEffect(() => {
    const target = ref.current;
    if (!target) return;
    if (calm) {
      target.textContent = text;
      return;
    }
    const at = { letters: 0 };
    const run = animate(at, { letters: text.length, duration: Math.min(3500, text.length * 22), ease: "linear", onUpdate: () => void (target.textContent = text.slice(0, Math.round(at.letters))) });
    const finish = () => void run.complete();
    target.parentElement?.addEventListener("click", finish);
    return () => {
      run.pause();
      target.parentElement?.removeEventListener("click", finish);
    };
  }, [calm, text]);
  return (
    <p className="wt-typed">
      <span className="wt-hidden">{text}</span>
      <span ref={ref} aria-hidden />
    </p>
  );
}

export const GuidedStory = defineComponent({
  name: "GuidedStory",
  description: "One part of a story the reader steers.",
  props: z.object({ title: z.string(), words: z.string(), scene: Scene.ref, next: z.union([TwoChoices.ref, TheEnd.ref]) }),
  component: function GuidedStoryView({ props, renderNode }) {
    const look = useContext(GuidedLook);
    const printing = useContext(Printing);
    const voice = useReadAloud();
    const words = shown(props.words);
    // A new part, with reading on, is read as soon as it is there.
    const { on, read } = voice;
    useEffect(() => {
      if (on && !printing) void read(null, words);
    }, [on, printing, read, words]);
    if (printing) return <SceneStyle value={look === "console" ? "scratchboard" : "pixel"}><Sheets pages={[{ words: shown(props.words), picture: renderNode(props.scene) }]} /></SceneStyle>;
    const inside = (
      <>
        <div className="wt-view">{renderNode(props.scene)}</div>
        <Typed text={shown(props.words)} />
        <ReadToMe on={voice.on} busy={voice.busy} onChange={voice.toggle} />
        {renderNode(props.next)}
      </>
    );
    return (
      <SceneStyle value={look === "console" ? "scratchboard" : "pixel"}>
        <Enter value={hopIn}>
          <article className="wt-guided" data-look={look}>
            {look === "console" ? (
              <CardDouble title={shown(props.title)}>{inside}</CardDouble>
            ) : (
              <>
                <h1 className="retro">{shown(props.title)}</h1>
                {inside}
              </>
            )}
          </article>
        </Enter>
      </SceneStyle>
    );
  },
});

export const library = createLibrary({
  id: "widtoday-guided",
  root: "GuidedStory",
  components: [GuidedStory, TwoChoices, TheEnd, ...artComponents],
  componentGroups: [
    {
      name: "The part",
      components: ["GuidedStory", "TwoChoices", "TheEnd"],
      notes: [
        "- Finish with TwoChoices and the two labels you are given, or with TheEnd when you are told this part is an ending.",
      ],
    },
    artGroup,
  ],
});
