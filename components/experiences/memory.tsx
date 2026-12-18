"use client";

import { useEffect, useRef } from "react";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { animate, stagger } from "animejs";
import { CalendarHeart, MapPin } from "lucide-react";
import { z } from "zod/v4";
import { artComponents, artGroup, Scene, SceneStyle } from "@/components/art/scene";
import { Face } from "@/components/basic/face";
import { Player } from "@/components/basic/player";
import { keyed, listOf, shown, useCalm } from "@/components/kit";

/*
 * A treasured memory, kept so it can be gone back to: what happened in the person's own words, the
 * photos and the voice from that day, who was there, how it felt and the small things that bring it
 * back. Nothing in it is rewritten: their words are shown as they said them.
 */

const fileId = (value: unknown) => /^[\w-]{8,}$/.test(shown(value));

export const Told = defineComponent({
  name: "Told",
  description: "What happened, in the person's own words exactly as they said or wrote them. Never rewrite or add to them.",
  props: z.object({ words: z.string().max(2000), by: z.string().optional().describe("whose words") }),
  component: ({ props }) => (
    <figure className="wt-told-words">
      <blockquote>{shown(props.words)}</blockquote>
      {shown(props.by) && <figcaption><Face name={shown(props.by)} />{shown(props.by)}</figcaption>}
    </figure>
  ),
});

export const Snapshot = defineComponent({
  name: "Snapshot",
  description: "One of the family's own photos from that day, as a print with a caption. Only with a photo id you were given.",
  props: z.object({ photo: z.string(), caption: z.string().max(140).optional() }),
  component: ({ props }) =>
    fileId(props.photo) ? (
      <figure className="wt-snapshot">
        {/* eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy. */}
        <img src={`/api/files/${shown(props.photo)}`} alt={shown(props.caption) || "A photo from that day"} />
        {shown(props.caption) && <figcaption>{shown(props.caption)}</figcaption>}
      </figure>
    ) : null,
});

export const Voice = defineComponent({
  name: "Voice",
  description: "Their own voice telling it, from a recording id you were given.",
  props: z.object({ recording: z.string(), label: z.string().max(80).optional() }),
  component: ({ props }) => (fileId(props.recording) ? <div className="wt-voice-keep"><Player file={shown(props.recording)} label={shown(props.label) || "their own voice"} /><span>{shown(props.label) || "In their own voice"}</span></div> : null),
});

export const Feelings = defineComponent({
  name: "Feelings",
  description: "How it felt, as one to four words each with an emoji, such as 🥹 Proud. Only feelings the person named.",
  props: z.object({ words: z.array(z.string().max(30)).min(1).max(4), emoji: z.array(z.string().max(8)) }),
  component: ({ props }) => (
    <ul className="wt-feelings" aria-label="How it felt">
      {listOf(props.words).map((each, at) => <li key={at}><span aria-hidden>{shown(listOf(props.emoji)[at])}</span>{shown(each)}</li>)}
    </ul>
  ),
});

export const Detail = defineComponent({
  name: "Detail",
  description: "One small thing that brings it back: a smell, a sound, a taste, what someone wore or said. `label` says which.",
  props: z.object({ label: z.string().max(30), text: z.string().max(200) }),
  component: ({ props }) => <p className="wt-detail"><small>{shown(props.label)}</small>{shown(props.text)}</p>,
});

const parts = [Told, Snapshot, Voice, Feelings, Detail, Scene] as const;

export const Memory = defineComponent({
  name: "Memory",
  description: "One treasured memory: its name, when and where, who was there, and its parts in order. Always and only the root.",
  props: z.object({
    title: z.string().max(100),
    when: z.string().max(60).optional(),
    where: z.string().max(80).optional(),
    people: z.array(z.string().max(60)).max(12).optional(),
    parts: z.array(z.union(parts.map((each) => each.ref) as never)).min(1).max(14),
  }),
  component: function MemoryView({ props, renderNode }) {
    const box = useRef<HTMLElement>(null);
    const calm = useCalm();
    useEffect(() => {
      const target = box.current;
      if (!target || calm) return;
      const run = animate(target.querySelectorAll(".wt-memory-parts > *"), { opacity: [0, 1], translateY: [16, 0], duration: 600, delay: stagger(110), ease: "outCubic" });
      return () => void run.pause();
    }, [calm]);
    const people = listOf(props.people);
    return (
      <SceneStyle value="storybook">
        <article className="wt-panel wt-memory" ref={box}>
          <header>
            <h2>{shown(props.title)}</h2>
            <p>
              {shown(props.when) && <span><CalendarHeart aria-hidden />{shown(props.when)}</span>}
              {shown(props.where) && <span><MapPin aria-hidden />{shown(props.where)}</span>}
            </p>
            {people.length > 0 && <div className="wt-memory-people">{people.map((each) => <span key={shown(each)}><Face name={shown(each)} />{shown(each)}</span>)}</div>}
          </header>
          <div className="wt-memory-parts">{keyed(props.parts, renderNode)}</div>
        </article>
      </SceneStyle>
    );
  },
});

export const library = createLibrary({
  id: "widtoday-memory",
  root: "Memory",
  components: [Memory, ...parts, ...artComponents.filter((each) => each !== Scene)],
  componentGroups: [
    {
      name: "The memory",
      components: ["Memory", "Told", "Snapshot", "Voice", "Feelings", "Detail"],
      notes: [
        "- Told carries what happened in their own words, exactly as given. Never rewrite them or add anything that wasn't said.",
        "- Snapshot and Voice only with ids you were given. With no photos, one Scene draws the moment.",
        "- Feelings and Details only from what they said.",
      ],
    },
    artGroup,
  ],
});
