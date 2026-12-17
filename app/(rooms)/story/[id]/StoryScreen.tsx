"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ellipsis, Share2, Volume2, VolumeX } from "lucide-react";
import { ProgramView } from "@/components/ProgramView";
import { GuidedLook, Open } from "@/components/experiences/guided-context";
import { MadePicture } from "@/components/art/scene";
import { Reading } from "@/components/experiences/reading";
import { appAction } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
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

/** Reads words aloud. With a service turned on it uses that voice, and otherwise the browser's own. */
function useVoice(better: (() => Promise<string | null>) | null) {
  const sound = useRef<HTMLAudioElement | null>(null);
  const turn = useRef(0);
  const [speaking, setSpeaking] = useState(false);
  const stop = useCallback(() => {
    turn.current++;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    sound.current?.pause();
    if (sound.current) URL.revokeObjectURL(sound.current.src);
    sound.current = null;
    setSpeaking(false);
  }, []);
  useEffect(() => stop, [stop]);
  const read = async (words: string) => {
    if (speaking) return stop();
    const mine = ++turn.current;
    setSpeaking(true);
    const made = better && (await better());
    // Stopped, or on another part, while it was being made.
    if (mine !== turn.current) return made && URL.revokeObjectURL(made);
    if (made) {
      const audio = new Audio(made);
      sound.current = audio;
      audio.onended = stop;
      const plays = await audio.play().then(() => true, () => false);
      if (plays || mine !== turn.current) return;
      sound.current = null;
    }
    const said = new SpeechSynthesisUtterance(words);
    said.lang = "en";
    said.rate = 0.95;
    said.onend = said.onerror = () => setSpeaking(false);
    speechSynthesis.cancel();
    speechSynthesis.speak(said);
  };
  return { speaking, read, stop };
}

export function StoryScreen({ first, together, people, inChat = false }: { first: OpenedStory; together: boolean; people: { id: string; name: string }[]; inChat?: boolean }) {
  const router = useRouter();
  const { home, tools, say } = useAsk();
  const [story, setStory] = useState(first);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<{ message: string; details: string[] } | null>(null);
  const [look, setLook] = useState<"eight_bit" | "console">(first.theme === "console" ? "console" : "eight_bit");
  const [sharing, setSharing] = useState(false);
  const [doing, setDoing] = useState(false);
  const version = useRef(first.placeVersion);
  const library = THEME_LIBRARY[story.theme];
  const { id } = story;
  const { pictures, narration } = home.studio;
  const { speaking, read, stop } = useVoice(narration ? () => madeFor({ story: id, part: story.key, kind: "narration" }) : null);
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
    stop();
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

  const Whole = inChat ? "section" : "main";
  const closeMore = useCallback(() => setDoing(false), []);
  const [one, two] = story.choices;
  const open = useMemo(() => ({ first: one && !one.open ? (one.why ?? "Not yet.") : null, second: two && !two.open ? (two.why ?? "Not yet.") : null, busy }), [busy, one, two]);

  return (
    <Whole className={styles.story} data-library={library} data-in-chat={inChat || undefined}>
      <div className={styles.story_bar}>
        {inChat ? <span /> : <Link href={`/open/${id}`}>← Its chat</Link>}
        <span>
          {library === "guided" && (
            <button type="button" className={styles.small} onClick={() => setLook(look === "console" ? "eight_bit" : "console")}>
              {look === "console" ? "8-bit" : "Console"}
            </button>
          )}
          {story.part && (
            <button type="button" className={styles.round} aria-label={speaking ? "Stop reading" : "Read it to me"} onClick={() => void read(story.part!.narrative)}>
              {speaking ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
            </button>
          )}
          <button type="button" className={styles.round} aria-label="Share it" onClick={() => setSharing(true)}>
            <Share2 aria-hidden />
          </button>
          <button type="button" className={styles.round} aria-label="More to do with this story" onClick={() => setDoing(true)}>
            <Ellipsis aria-hidden />
          </button>
        </span>
      </div>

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
        <p className={styles.quiet}>
          {together ? (
            <>Everyone this is shared with follows the same story here, and anyone can choose. <Link href={`/story/${id}`}>Read on your own</Link></>
          ) : (
            <Link href={`/story/${id}?together`}>Read it together</Link>
          )}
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
      <StoryMore story={story} opened={doing} onClose={closeMore} />
      <ShareSheet id={id} title={story.title} people={people} opened={sharing} onClose={() => setSharing(false)} />
    </Whole>
  );
}
