"use client";

import { useEffect, useRef, useState } from "react";
import { useThread, useThreadList } from "@openuidev/react-ui";
import { ArrowUp, Ellipsis, ImagePlus, Mic, Square, X } from "lucide-react";
import { useRecorder } from "@/components/recorder";
import { CALLS } from "@/shared/chat";
import { cardOf } from "@/shared/experiences";
import { appAction } from "../app-action";
import { useAsk } from "../AskProvider";
import { upload } from "../upload";
import { useChats } from "./chats";
import { mark, type Attached } from "./messages";
import styles from "./chat.module.css";

/**
 * The box at the bottom of a chat: words, a photo or a voice note, and whether they are for WidToday.
 * `onMore` is there when the chat is one screen, and opens everything that can be done with it.
 */
export function Say({ onMore, changes }: { onMore?: () => void; changes?: boolean }) {
  const { home, say, reached, draft, setDraft, send } = useAsk();
  const { threads } = useChats();
  const cancelMessage = useThread((state) => state.cancelMessage);
  const running = useThread((state) => state.isRunning);
  const messages = useThread((state) => state.messages);
  const selected = useThreadList((state) => state.selectedThreadId);
  const [words, setWords] = useState("");
  const [call, setCall] = useState(false);
  const [busy, setBusy] = useState(false);
  // To WidToday a photo goes with the words about it. To people it is sent as it is.
  const [photos, setPhotos] = useState<Attached[]>([]);
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const thread = selected ? threads.get(selected) : null;
  // A chat that hasn't begun is their own, so everything in it is for WidToday.
  const always = !selected || thread?.always !== false;
  const card = draft?.how?.card ? cardOf(draft.how.card) : null;
  // A story can have the family in it, and be as long as someone likes. Both go into the words asked.
  const telling = card?.id === "story" || card?.id === "guided";
  const lengths = card?.id === "guided" ? [6, 10, 15] : [10, 20, 30];
  const [withFamily, setWithFamily] = useState(false);
  const [length, setLength] = useState<number | null>(null);

  // Something elsewhere asked for this: words to finish in the box. Auto-sent drafts run after the new chat starts.
  useEffect(() => {
    if (!draft || draft.send) return;
    // The words come from outside this box, so they are put in it once.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWords(draft.words);
    box.current?.focus();
  }, [draft]);

  useEffect(() => {
    const it = box.current;
    if (!it) return;
    it.style.blockSize = "auto";
    it.style.blockSize = `${Math.min(it.scrollHeight, 160)}px`;
  }, [words]);

  const submit = () => {
    const said = words.trim();
    const how = draft?.how;
    if ((!said && !how?.story) || running || busy) return;
    const unit = card?.id === "guided" ? "choices" : "pages";
    const text = telling && said ? [said, withFamily ? "With my family in it, by name." : "", length && !/\d/.test(said) ? `${length} ${unit} long.` : ""].filter(Boolean).join(" ") : said;
    send(text || "Go on", { how, call: call || Boolean(how), text, things: photos.map((each) => each.id) });
    setPhotos([]);
    setWords("");
    setCall(false);
    setDraft(null);
    setWithFamily(false);
    setLength(null);
  };
  const attach = async (kind: "photo" | "voice", file: Blob, seconds?: number) => {
    setBusy(true);
    const kept = await upload(kind, file, { seconds });
    setBusy(false);
    if (!kept.ok) return say(kept.message);
    const given: Attached = { kind, id: kept.id, title: kind === "photo" ? "A photo" : "A voice note" };
    if (always && kind === "photo") return setPhotos((now) => [...now, given]);
    send(words.trim() + mark(given), { text: words.trim(), things: [kept.id], call });
    setWords("");
  };
  const recorder = useRecorder((note, seconds) => void attach("voice", note, seconds));

  const stop = () => {
    const working = messages.findLast((each) => each.role === "assistant" && each.toolCalls?.some((one) => one.function.name === "working"));
    const line = working?.role === "assistant" ? working.toolCalls?.find((one) => one.function.name === "working")?.function.arguments : "";
    const job = /"job":"([0-9a-f-]+)"/.exec(line ?? "")?.[1];
    // Stopped on the server, which then says so in the chat. Only letting go of the connection would leave it running.
    if (job) void appAction("stop_job", { id: job }).then((done) => !done.ok && say(done.message));
    else cancelMessage();
  };
  const mayAsk = home.mayMake;
  if (!mayAsk && always && thread?.kind !== "thing") return <p className={styles.gone}>Making things is turned off for you. Ask the person who runs your home.</p>;

  return (
    <div className={styles.say}>
      {draft && (
        <div className={styles.kind}>
          <span>{draft.label ?? card?.name}</span>
          <button type="button" aria-label="Never mind" onClick={() => (setDraft(null), setWords(""))}><X aria-hidden /></button>
        </div>
      )}
      {telling && (
        <div className={styles.story_options} role="group" aria-label="How the story is made">
          <button type="button" role="switch" aria-checked={withFamily} onClick={() => setWithFamily(!withFamily)}>With my family in it</button>
          {lengths.map((each) => (
            <button key={each} type="button" role="radio" aria-checked={length === each} onClick={() => setLength(length === each ? null : each)}>
              {each} {card?.id === "guided" ? "choices" : "pages"}
            </button>
          ))}
        </div>
      )}
      {photos.length > 0 && (
        <div className={styles.kind}>
          {/* eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy. */}
          {photos.map((each) => <img key={each.id} src={`/api/files/${each.id}`} alt="The photo to send" />)}
          <button type="button" aria-label="Take the photo out" onClick={() => setPhotos([])}><X aria-hidden /></button>
        </div>
      )}
      {recorder.on && <p className={styles.recording} role="status">Recording. Press the square to stop and send.</p>}
      <form onSubmit={(event) => (event.preventDefault(), submit())}>
        <input ref={picker} type="file" accept="image/*" hidden onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void attach("photo", file); }} />
        <button type="button" className={styles.icon} aria-label="Send a photo" disabled={busy || running || !reached} onClick={() => picker.current?.click()}><ImagePlus aria-hidden /></button>
        {!always && <button type="button" className={styles.icon} aria-label={recorder.on ? "Stop recording and send" : "Record a voice note"} aria-pressed={recorder.on} disabled={busy || running || !reached} onClick={() => void recorder.toggle(say)}>{recorder.on ? <Square aria-hidden /> : <Mic aria-hidden />}</button>}
        <textarea
          ref={box} rows={1} value={words} maxLength={always ? 1000 : 4000} aria-label="Message"
          placeholder={card ? `Such as: ${card.example}` : changes ? (thread && thread.people.length > 1 ? "Ask for a change" : "Change it. Only you see it") : always ? "Ask for anything" : "Message"}
          onChange={(event) => setWords(event.target.value)}
          onKeyDown={(event) => {
            // On a phone, Return starts a new line, the way it does in other messages.
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || matchMedia("(pointer: coarse)").matches) return;
            event.preventDefault();
            submit();
          }}
        />
        {!always && mayAsk && <button type="button" className={styles.call} aria-pressed={call || CALLS.test(words)} onClick={() => setCall(!call)}>@WidToday</button>}
        {onMore && <button type="button" className={styles.icon} aria-label="What you can do here" onClick={onMore}><Ellipsis aria-hidden /></button>}
        {running ? (
          <button type="button" className={styles.send} aria-label="Stop" onClick={stop}><Square aria-hidden /></button>
        ) : (
          <button type="submit" className={styles.send} aria-label="Send" disabled={busy || !reached || (!words.trim() && !draft?.how?.story)}><ArrowUp aria-hidden /></button>
        )}
      </form>
    </div>
  );
}
