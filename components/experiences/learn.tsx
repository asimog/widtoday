"use client";

import { useEffect, useRef, useState } from "react";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { animate, stagger } from "animejs";
import { GraduationCap, Lightbulb, Send } from "lucide-react";
import { z } from "zod/v4";
import { Callout } from "@/components/basic/layout";
import { Slider } from "@/components/basic/components";
import { keyed, listOf, shown, useCalm, usePress, useUnchecked } from "@/components/kit";
import { FactCard, library as discovering, Molecule } from "./discover";
import { Compare, Graph, LabBench, Meter, World } from "./lab";
import { worldParts } from "./lab-parts";

/*
 * A tutor that teaches by asking. The screen is the lesson: what is being learned, how far along each
 * part of it is, and the one question now. Every answer goes back to the tutor, which changes the
 * screen for the next step. It never just gives the answer.
 */

const LEVELS = ["Not met yet", "Heard of it", "Knows the idea", "Can do it with help", "Can do it alone", "Can teach it"];

export const SkillMap = defineComponent({
  name: "SkillMap",
  description: "Each part of the topic and how well it is known, from 0 to 5. `levels` goes with `skills`, one each. Shown on every step.",
  props: z.object({ skills: z.array(z.string().max(60)).min(2).max(10), levels: z.array(z.number().int().min(0).max(5)) }),
  component: ({ props }) => {
    const levels = listOf(props.levels);
    return (
      <ol className="wt-skill-map" aria-label="How far along you are">
        {listOf(props.skills).map((skill, at) => {
          const level = Math.max(0, Math.min(5, Number(levels[at]) || 0));
          return (
            <li key={at} style={{ "--level": level / 5 } as React.CSSProperties}>
              <span>{shown(skill)}</span>
              <i aria-hidden><b /></i>
              <small>{LEVELS[level]}</small>
            </li>
          );
        })}
      </ol>
    );
  },
});

const KINDS = { predict: "What will happen?", explain: "Why?", spot: "Spot the mistake", apply: "Try it somewhere new", connect: "How do these link?", check: "Quick check", final: "Final test" } as const;
export const Question = defineComponent({
  name: "Question",
  description: "The one question now. `kind` is what sort of thinking it asks for. One at a time, and it ends the step: never two questions.",
  props: z.object({ text: z.string().max(400), kind: z.enum(Object.keys(KINDS) as [keyof typeof KINDS, ...(keyof typeof KINDS)[]]) }),
  component: ({ props }) => (
    <section className="wt-question" data-kind={shown(props.kind)}>
      <small>{KINDS[props.kind as keyof typeof KINDS] ?? ""}</small>
      <p>{shown(props.text)}</p>
    </section>
  ),
});

function Answer({ text }: { text: string }) {
  const { press, busy } = usePress(`My answer: ${text}`, undefined);
  return <button type="button" className="wt-answer" aria-busy={busy} onClick={() => void press()}>{text}</button>;
}

export const Answers = defineComponent({
  name: "Answers",
  description: "Two to four answers to the Question, as buttons. Pressing one sends it to you as their answer. Mix in a likely wrong idea; never say which is right here.",
  props: z.object({ answers: z.array(z.string().max(140)).min(2).max(4) }),
  component: ({ props }) => <div className="wt-answers" role="group" aria-label="Your answer">{listOf(props.answers).map((each, at) => <Answer key={at} text={shown(each)} />)}</div>,
});

export const AnswerBox = defineComponent({
  name: "AnswerBox",
  description: "A box to write an answer in their own words, for explain, spot and connect questions. It sends what they write to you.",
  props: z.object({ hint: z.string().max(120).optional().describe("what to write, such as: In one or two sentences") }),
  component: function AnswerBoxView({ props }) {
    const [words, setWords] = useState("");
    const unchecked = useUnchecked();
    const { press, busy } = usePress(`My answer: ${words.trim()}`, undefined);
    return (
      <form className="wt-answer-box" onSubmit={(event) => (event.preventDefault(), words.trim() && !unchecked && void press().then(() => setWords("")))}>
        <textarea aria-label="Your answer" placeholder={shown(props.hint) || "Your answer"} maxLength={600} value={words} onChange={(event) => setWords(event.target.value)} rows={2} />
        <button type="submit" className="wt-button" disabled={!words.trim() || busy}><Send aria-hidden />Send</button>
      </form>
    );
  },
});

export const Hint = defineComponent({
  name: "Hint",
  description: "A nudge that stays folded until it is opened. A narrower question or where to look, never the answer.",
  props: z.object({ text: z.string().max(240) }),
  component: ({ props }) => (
    <details className="wt-hint">
      <summary><Lightbulb aria-hidden />A hint</summary>
      <p>{shown(props.text)}</p>
    </details>
  ),
});

export const Explain = defineComponent({
  name: "Explain",
  description: "A short explanation, only after two or three tries at the same thing have not got there. A few sentences, only what they could not work out. Then ask about it from another side.",
  props: z.object({ text: z.string().max(500) }),
  component: ({ props }) => (
    <aside className="wt-explain">
      <GraduationCap aria-hidden />
      <p>{shown(props.text)}</p>
    </aside>
  ),
});

export const Said = defineComponent({
  name: "Said",
  description: "What you make of their last answer, in one plain sentence, before the next question: what was right in it, or what to look at again. No praise words.",
  props: z.object({ text: z.string().max(200), tone: z.enum(["right", "partly", "not_yet"]) }),
  component: ({ props }) => <p className="wt-said" data-tone={shown(props.tone)}>{shown(props.text)}</p>,
});

const stepParts = [Said, Question, Answers, AnswerBox, Hint, Explain, World, Compare, Meter, Graph, Slider, Molecule, FactCard, Callout] as const;

export const Lesson = defineComponent({
  name: "Lesson",
  description: "The whole lesson: what is being learned, the SkillMap, and the step now, which is Said about their last answer, one Question, how to answer it, and something to try when it helps.",
  props: z.object({
    topic: z.string().max(80),
    map: SkillMap.ref,
    step: z.array(z.union(stepParts.map((each) => each.ref) as never)).min(1).max(8),
  }),
  component: function LessonView({ props, renderNode }) {
    const box = useRef<HTMLElement>(null);
    const calm = useCalm();
    const step = JSON.stringify(props.step);
    // Each new step comes in one piece after another, so it is clear something changed.
    useEffect(() => {
      const target = box.current;
      if (!target || calm) return;
      const run = animate(target.querySelectorAll(".wt-lesson-step > *"), { opacity: [0, 1], translateY: [10, 0], duration: 420, delay: stagger(80), ease: "outCubic" });
      return () => void run.pause();
    }, [calm, step]);
    return (
      <LabBench>
        <article className="wt-panel wt-lesson" ref={box}>
          <header><GraduationCap aria-hidden /><h2>{shown(props.topic)}</h2></header>
          {renderNode(props.map)}
          <div className="wt-lesson-step">{keyed(props.step, renderNode)}</div>
        </article>
      </LabBench>
    );
  },
});

export const library = createLibrary({
  id: "widtoday-learn",
  root: "Lesson",
  components: [Lesson, SkillMap, ...stepParts, ...worldParts],
  componentGroups: [
    {
      name: "The lesson",
      components: ["Lesson", "SkillMap", "Said", "Question", "Answers", "AnswerBox", "Hint", "Explain", "Callout"],
      notes: [
        "- Every step has the SkillMap, exactly one Question, and Answers or an AnswerBox to answer it with. Said comes first from the second step on.",
        "- Use Answers for predict and check questions, and AnswerBox when they should say it in their own words.",
        "- A Hint is a narrower question or where to look. Explain only after two or three tries at the same thing.",
      ],
    },
    {
      name: "Trying it",
      components: ["World", "Compare", "Meter", "Graph", "Slider", "Molecule", "FactCard"],
      notes: ["- When it can be tried, put a World in the step so they find out by doing: ask them to predict, then let it run. A Meter shows what happened; never write the result yourself."],
    },
    // How to build a World is the same as in Discover.
    ...(discovering.componentGroups ?? []).filter((group) => !["The discovery", "Real things looked up"].includes(group.name)),
  ],
});
