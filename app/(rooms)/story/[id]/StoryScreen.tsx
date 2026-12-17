"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ProgramView } from "@/components/ProgramView";
import { GuidedLook, Open } from "@/components/experiences/guided-context";
import { MadePicture } from "@/components/art/scene";
import { Reading } from "@/components/experiences/reading";
import { appAction } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import { inSheet, useStage } from "@/app/shell/chat/on-stage";
import { ShareSheet } from "@/app/shell/ShareSheet";
import styles from "@/app/shell/shell.module.css";
import { StoryMore } from "./StoryMore";
import { THEME_LIBRARY } from "@/shared/experiences";
import type { Theme } from "@/shared/stories";

type Part = { narrative: string; scene: string | null; current: boolean } | null;
export type OpenedStory = {
  id: string; title: string; kind: "told" | "playable"; theme: Theme; version: number; key: string; leaf: number; part: Part;
  choices: { id: string; label: string; open: boolean; why: string | null }[]; ended: boolean; has: string[]; placeVersion: number; mayChange: boolean; from: { id: string; kind: string; title: string; recording: string | null }[];
};

/** Something a service made for this part. Null means it isn't there, and ours is used. */
async function madeFor(body: { story: string; part: string; kind: "picture" | "narration"; scene?: string }) {
  const response = await fetch("/api/made", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  return response?.status === 200 ? URL.createObjectURL(await response.blob()) : null;
}

/** A story being read. It fills its chat, and what else can be done with it is in the box's "…". */
export function StoryScreen({ first, together, people, onTogether }: { first: OpenedStory; together: boolean; people: { id: string; name: string }[]; onTogether: (together: boolean) => void }) {
  const router = useRouter();
  const { home, tools, say } = useAsk();
  const [story, setStory] = useState(first);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<{ message: string; details: string[] } | null>(null);
  const [look, setLook] = useState<"eight_bit" | "console">(first.theme === "console" ? "console" : "eight_bit");
  const [sharing, setSharing] = useState(false);
  const stage = useStage();
  const version = useRef(first.placeVersion);
  const library = THEME_LIBRARY[story.theme];
  const { id } = story;
  const { pictures } = home.studio;
  const picture = useMemo(() => (pictures ? (scene: string) => madeFor({ story: id, part: story.key, kind: "picture" as const, scene }) : null), [id, pictures, story.key]);

  /** Makes sure this part and the two after it are written. It answers when this one is ready. */
  const prepare = useCallback(async () => {
    const response = await fetch("/api/story", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, together }) }).catch(() => null);
    if (response?.ok) return true;
    const { message, details } = ((await response?.json().catch(() => null)) ?? {}) as { message?: string; details?: string[] };
    setTrouble({ message: message ?? "We can't reach your home right now. Try again soon.", details: details ?? [] });
    return false;
  }, [id, together]);

  const load = useCallback(async () => {
    const next = await appAction<OpenedStory>("story", { id, together });
    if (!next.ok) return say(next.message);
    version.current = next.result.placeVersion;
    setStory(next.result);
  }, [id, say, together]);

  // The parts behind both choices are made while this one is being read.
  const missing = story.kind === "playable" && !story.part?.scene;
  useEffect(() => {
    if (story.kind !== "playable") return;
    let gone = false;
    // Nothing is set until the server answers.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void prepare().then((ready) => (ready && missing && !gone ? load() : undefined));
    return () => void (gone = true);
  }, [load, missing, prepare, story.key, story.kind]);

  const choose = async (pick: "first" | "second") => {
    const choice = story.choices[pick === "first" ? 0 : 1];
    if (!choice?.open || busy) return;
    setBusy(true);
    setTrouble(null);
    const done = await appAction<{ placeVersion: number }>("take_choice", { id, together, choice: choice.id, placeVersion: version.current });
    if (!done.ok) say(done.message);
    await load();
    setBusy(false);
  };

  const [startLeaf] = useState(first.leaf);
  const leaf = useRef(first.leaf);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reading = useMemo(() => {
    return {
      page: startLeaf,
      onPage: (at: number) => {
        if (at === leaf.current) return;
        leaf.current = at;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          void appAction<{ version: number }>("save_place", { id, together, state: { page: 1, leaf: at }, version: version.current }).then((done) => {
            if (done.ok) version.current = done.result.version;
          });
        }, 800);
      },
    };
  }, [id, startLeaf, together]);

  const [one, two] = story.choices;
  const open = useMemo(() => ({ first: one && !one.open ? (one.why ?? "Not yet.") : null, second: two && !two.open ? (two.why ?? "Not yet.") : null, busy }), [busy, one, two]);

  return (
    <section className={styles.story} data-library={library}>
      {story.part?.scene ? (
        <MadePicture value={picture}>
        <Reading value={reading}>
          <GuidedLook value={look}>
            <Open value={open}>
              <ProgramView key={`${story.key}:${story.version}`} source={story.part.scene} library={library} currency={home.person.currency} tools={tools} looks={home.looks} onChoose={(pick) => void choose(pick)} />
            </Open>
          </GuidedLook>
        </Reading>
        </MadePicture>
      ) : (
        !trouble && <p className="wt-waiting">Writing what happens next…</p>
      )}
      {trouble && (
        <div className="wt-notice" role="alert">
          <span>{trouble.message}</span>
          {trouble.details.length > 0 && <details><summary>What went wrong</summary>{trouble.details.join(" ")}</details>}
          <button type="button" className="wt-button" onClick={() => (setTrouble(null), void prepare().then((ready) => (ready ? load() : undefined)))}>Try again</button>
        </div>
      )}
      {story.has.length > 0 && <p className={styles.has}>You have: {story.has.join(", ")}</p>}
      {story.kind === "playable" && people.length > 0 && (
        <p className={styles.quiet} data-aside>
          {together && "Everyone this is shared with follows the same story here, and anyone can choose. "}
          <button type="button" onClick={() => onTogether(!together)}>{together ? "Read on your own" : "Read it together"}</button>
        </p>
      )}
      {story.ended && (
        <div className={styles.buttons}>
          <button
            type="button" className="wt-button"
            onClick={() =>
              void appAction<{ version: number }>("save_place", { id, together, state: {}, version: version.current }).then((done) => {
                if (done.ok) void load();
                else say(done.message);
              })
            }
          >
            Start again
          </button>
          <button type="button" className="wt-button" data-style="quiet" onClick={() => router.push("/explore")}>Find another story</button>
        </div>
      )}
      {inSheet(stage, (close) => (
        <StoryMore story={story} onDone={close}>
          {people.length > 0 && <button type="button" className="wt-button" data-style="quiet" onClick={() => (close(), setSharing(true))}>Share it</button>}
          {library === "guided" && <button type="button" className="wt-button" data-style="quiet" onClick={() => (close(), setLook(look === "console" ? "eight_bit" : "console"))}>{look === "console" ? "Show it in 8-bit" : "Show it as a console"}</button>}
        </StoryMore>
      ))}
      <ShareSheet id={id} title={story.title} people={people} opened={sharing} onClose={() => setSharing(false)} />
    </section>
  );
}
