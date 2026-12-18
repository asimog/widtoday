"use client";

import { lazy, Suspense, useContext, useRef, useState } from "react";
import { defineComponent, reactive, useStateField } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { coverFor } from "@/components/art/covers";
import { EmojiArt } from "@/components/art/emoji";
import { lookOf } from "@/shared/suggestions";
import { DrawnPicture } from "@/components/art/picture";
import { Doing } from "@/components/doing";
import { listOf, shown, useUnchecked } from "@/components/kit";
import { useRecorder } from "@/components/recorder";
import { CARDS, cardOf, type CardId } from "@/shared/experiences";
import { Face } from "./face";
import { Player } from "./player";

/*
 * Opening things, talking to people, and the family's own history. They report what was pressed
 * through one context, and the app does the rest. Never reorder or remove a prop here.
 */
const History = lazy(() => import("./history"));
const Tree = lazy(() => import("./tree"));
const words = z.array(z.string());
const ID = /^[\w-]{8,}$/;
const waiting = <p className="wt-text">Loading…</p>;

export const Shelf = defineComponent({
  name: "Shelf",
  description: "Stories, creations, apps and modules standing on a shelf with drawn covers. Pressing one opens it. Each title goes with one id and one kind from the same rows.",
  props: z.object({ titles: words, ids: words, kinds: words.optional().describe("such as rows.kind. Leave out when they are all stories"), details: words.optional().describe("a line under each, such as who made it"), empty: z.string().optional().describe("what to say when nothing is there") }),
  component: function ShelfView({ props }) {
    const { open } = useContext(Doing);
    const unchecked = useUnchecked();
    const things = listOf(props.ids).map((id, index) => ({ id: shown(id), title: shown((props.titles ?? [])[index]), kind: props.kinds ? shown(props.kinds[index]) : "story", detail: shown((props.details ?? [])[index]) })).filter((each) => ID.test(each.id));
    if (!things.length) return <p className="wt-text">{shown(props.empty) || "Nothing here yet."}</p>;
    return (
      <ul className="wt-shelf">
        {things.map((each) => (
          <li key={each.id}>
            <button type="button" disabled={unchecked} onClick={() => !unchecked && open(each.kind, each.id)}>
              <DrawnPicture picture={coverFor(each.kind, each.id)} width={320} />
              <strong>{each.title}</strong>
              {each.detail && <span>{each.detail}</span>}
            </button>
          </li>
        ))}
      </ul>
    );
  },
});

export const StartCard = defineComponent({
  name: "StartCard",
  description: "A drawn card that starts something new: a told story, a story with choices, a discovery, a lesson, something to make, or a treasured object. Pressing it opens the box to ask in.",
  props: z.object({ card: z.enum(CARDS), label: z.string().optional(), idea: z.string().optional().describe("words already filled in, such as A story about a lantern in the woods") }),
  component: function StartCardView({ props }) {
    const { start } = useContext(Doing);
    const unchecked = useUnchecked();
    const card = cardOf(shown(props.card));
    if (!card) return null;
    return (
      <button type="button" className="wt-start" disabled={unchecked} onClick={() => !unchecked && start(card.id, shown(props.idea))}>
        <EmojiArt emoji={lookOf(card.id as CardId).emoji} colour={lookOf(card.id as CardId).colour} />
        <span><strong>{shown(props.label) || card.name}</strong>{card.about}</span>
      </button>
    );
  },
});

export const FamilyFaces = defineComponent({
  name: "FamilyFaces",
  description: "People at home as drawn faces. Pressing one opens the messages with them. Whoever is looking is left out. Each name goes with one id, such as rows.name and rows.id from list_people.",
  props: z.object({ names: words, ids: words }),
  component: function FamilyFacesView({ props }) {
    const { talkTo, me } = useContext(Doing);
    const unchecked = useUnchecked();
    const people = listOf(props.ids).map((id, index) => ({ id: shown(id), name: shown((props.names ?? [])[index]) })).filter((each) => ID.test(each.id) && each.id !== me);
    return (
      <div className="wt-faces">
        {people.map((each) => (
          <button key={each.id} type="button" disabled={unchecked} onClick={() => !unchecked && talkTo(each.id)}><Face name={each.name} />{each.name}</button>
        ))}
      </div>
    );
  },
});

export const RecordVoice = defineComponent({
  name: "RecordVoice",
  description: "Records a voice and keeps it. Bind it to a $variable, which then holds the recording's file id, ready to save with a memory.",
  props: z.object({ label: z.string(), file: reactive(z.string()) }),
  component: function RecordVoiceView({ props }) {
    const { keep, say } = useContext(Doing);
    const unchecked = useUnchecked();
    const field = useStateField<string>(shown(props.label), props.file as unknown as string);
    const [keeping, setKeeping] = useState(false);
    const { on, toggle } = useRecorder((note, seconds) => {
      if (unchecked) return;
      setKeeping(true);
      void keep?.("voice", note, seconds).then((id) => id && field.setValue(id)).finally(() => setKeeping(false));
    });
    const file = shown(field.value);
    return (
      <div className="wt-record">
        <strong>{shown(props.label)}</strong>
        {ID.test(file) && <Player file={file} />}
        <button type="button" className="wt-button" data-style="quiet" data-on={on} disabled={!keep || keeping || unchecked} onClick={() => !unchecked && void toggle(say)}>
          {keeping ? "Keeping it…" : on ? "Stop" : ID.test(file) ? "Record it again" : "Start recording"}
        </button>
        {on && <span role="status">Recording</span>}
      </div>
    );
  },
});

export const AddPhoto = defineComponent({
  name: "AddPhoto",
  description: "Chooses one photo from the device and keeps it. Bind it to a $variable, which then holds the photo's file id, ready to save with something.",
  props: z.object({ label: z.string(), file: reactive(z.string()) }),
  component: function AddPhotoView({ props }) {
    const { keep } = useContext(Doing);
    const unchecked = useUnchecked();
    const field = useStateField<string>(shown(props.label), props.file as unknown as string);
    const picker = useRef<HTMLInputElement>(null);
    const [keeping, setKeeping] = useState(false);
    const file = shown(field.value);
    return (
      <div className="wt-record">
        <strong>{shown(props.label)}</strong>
        {/* eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy. */}
        {ID.test(file) && <img src={`/api/files/${file}?preview`} alt="The photo you chose" />}
        <input
          ref={picker} type="file" accept="image/*" hidden aria-label={shown(props.label)}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            if (unchecked || !chosen || !keep) return;
            setKeeping(true);
            void keep("photo", chosen).then((id) => id && field.setValue(id)).finally(() => setKeeping(false));
          }}
        />
        <button type="button" className="wt-button" data-style="quiet" disabled={!keep || keeping || unchecked} onClick={() => !unchecked && picker.current?.click()}>
          {keeping ? "Keeping it…" : ID.test(file) ? "Choose another" : "Choose a photo"}
        </button>
      </div>
    );
  },
});

export const Timeline = defineComponent({
  name: "Timeline",
  description: "Moments along a line through time, oldest first, such as a family's history or one person's life. Every list comes from the same rows, such as rows.title and rows.when from family_timeline.",
  props: z.object({
    titles: words, texts: words, whens: words, kinds: words.optional(), photos: words.optional().describe("photo ids, or blank"), recordings: words.optional().describe("recording ids, or blank"),
    who: words.optional(), empty: z.string().optional(),
  }),
  component: ({ props }) => {
    const at = (list: string[] | undefined, index: number) => shown((list ?? [])[index]);
    const moments = listOf(props.titles).map((title, index) => ({
      title: shown(title), text: at(props.texts, index), when: at(props.whens, index), kind: at(props.kinds, index), who: at(props.who, index),
      photo: ID.test(at(props.photos, index)) ? at(props.photos, index) : "", recording: ID.test(at(props.recordings, index)) ? at(props.recordings, index) : "",
    }));
    if (!moments.length) return <p className="wt-text">{shown(props.empty) || "No moments yet. A memory or a milestone starts the line."}</p>;
    return <Suspense fallback={waiting}><History moments={moments} /></Suspense>;
  },
});

export const FamilyTree = defineComponent({
  name: "FamilyTree",
  description: "The family drawn as a tree with faces, parents above children. Every list comes from the same rows of family_tree. Bind `chosen` to a $variable: pressing someone puts their id in it, so the rest of the screen can show their life.",
  props: z.object({ ids: words, names: words, parents: z.array(words), partners: z.array(words), chosen: reactive(z.string()), dates: words.optional() }),
  component: function FamilyTreeView({ props }) {
    const unchecked = useUnchecked();
    const field = useStateField<string>("chosen", props.chosen as unknown as string);
    const people = listOf(props.ids).map((id, index) => ({
      id: shown(id), name: shown((props.names ?? [])[index]), dates: shown((props.dates ?? [])[index]),
      parents: listOf((props.parents ?? [])[index]).map(shown), partners: listOf((props.partners ?? [])[index]).map(shown),
    }));
    if (!people.length) return waiting;
    const chosen = shown(field.value);
    return <Suspense fallback={waiting}><Tree people={people} chosen={chosen} onChoose={(id) => !unchecked && field.setValue(id === chosen ? "" : id)} /></Suspense>;
  },
});

export const familyParts = [Shelf, StartCard, FamilyFaces, RecordVoice, AddPhoto, Timeline, FamilyTree] as const;
