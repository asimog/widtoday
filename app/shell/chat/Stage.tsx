"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useThread, useThreadList, type Message } from "@openuidev/react-ui";
import { LIBRARIES, type LibraryId } from "@/shared/experiences";
import { REPLY_TOOLS, type ThreadMessage } from "@/shared/chat";
import { DrawnPicture } from "@/components/art/picture";
import { appAction } from "../app-action";
import { AppSheet } from "../AppSheet";
import { useAsk } from "../AskProvider";
import { ReplyCard } from "./Card";
import { AboutChat } from "./ChatTop";
import { useChats } from "./chats";
import { answerIn, idOf, toMessages, type Answer } from "./messages";
import { Showing, titleOf, Writing } from "./renderers";
import { workingOn } from "./Said";
import { Say } from "./Say";
import { StageContext, type Stage as StageValue } from "./on-stage";
import styles from "./chat.module.css";

/** The program as far as it has been written, if one is being written now. */
function writingIn(messages: readonly Message[]) {
  const last = messages.findLast((each) => each.role === "assistant" && each.toolCalls?.some((one) => one.function.name === REPLY_TOOLS.screen));
  const call = last?.role === "assistant" ? last.toolCalls?.findLast((one) => one.function.name === REPLY_TOOLS.screen) : undefined;
  if (!call || messages.some((each) => each.role === "tool" && each.toolCallId === call.id)) return null;
  const args = call.function.arguments ?? "";
  const cut = args.indexOf("\n");
  const library = args.slice(0, cut) as LibraryId;
  return cut > 0 && LIBRARIES.includes(library) && args.length > cut + 1 ? { library, source: args.slice(cut + 1) } : null;
}

/**
 * A chat with WidToday: one screen, and the box. What is said isn't shown. The screen stays in use
 * while it is being worked on, then changes where it is. Something about another subject takes its
 * place, and what was there is kept.
 */
export function Stage({ open }: { open: string | null }) {
  const router = useRouter();
  const { home, say, reload } = useAsk();
  const { threads } = useChats();
  const messages = useThread((state) => state.messages);
  const running = useThread((state) => state.isRunning);
  const loading = useThread((state) => state.isLoadingMessages);
  const error = useThread((state) => state.threadError);
  const selected = useThreadList((state) => state.selectedThreadId);
  const setMessages = useThread((state) => state.setMessages);
  const [sheet, setSheet] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const thread = selected ? threads.get(selected) : undefined;

  const answers = useMemo(() => messages.flatMap((each) => (each.role === "tool" ? (answerIn(each.content) ?? []) : [])), [messages]);
  const on = answers.findLast((each) => each.shown && idOf(each.shown) && each.shown.kind !== "gone" && each.shown.kind !== "other");
  const last = answers.at(-1);
  const asked = messages.findLastIndex((each) => each.role === "user");
  const answered = messages.findLastIndex((each) => each.role === "tool" && answerIn(each.content) !== null);
  // A card is for what was just asked. Once something else is asked, it is gone.
  const card = !running && last?.reply && answered > asked ? last : null;
  // What the AI writes is on the screen as it writes it, in place of what was there.
  const writing = running ? writingIn(messages) : null;
  // A change is written after the whole screen that is there, so it goes into that screen. Until the
  // whole of the old screen has arrived, the old one stays: a half-arrived copy would look blank.
  const draft = writing && on?.shown?.kind === "screen" && writing.source.startsWith(on.shown.module.source) ? writing.source : undefined;
  const earlier = useMemo(() => {
    const seen = new Map<string, Answer>();
    for (const each of answers) if (each.shown && idOf(each.shown) && each.shown.kind !== "gone") seen.set(idOf(each.shown)!, each);
    if (on) seen.delete(idOf(on.shown)!);
    return [...seen.values()].reverse();
  }, [answers, on]);

  /** Reads the chat again after something was changed beside it. */
  const readAgain = async () => {
    const now = selected && (await appAction<{ messages: ThreadMessage[] }>("thread", { id: selected }));
    if (now && now.ok) setMessages(toMessages(now.result.messages));
  };
  const bringBack = async (thing: string) => {
    if (!selected) return;
    setSheet(false);
    const done = await appAction("show_again", { id: selected, thing });
    if (done.ok) void readAgain();
    else say(done.message);
  };

  // What changed is said once, with a way back. Opening a chat isn't a change.
  const was = useRef<{ chat: string | null; id: string | null; version: number; title: string; answer: string } | null>(null);
  const [closed, setClosed] = useState<string | null>(null);
  useEffect(() => {
    if (running || loading || !on) return;
    const now = { chat: selected, id: idOf(on.shown), version: on.shown?.kind === "screen" ? on.shown.module.version : 0, title: titleOf(on.shown), answer: last?.id ?? "" };
    const before = was.current;
    was.current = now;
    if (!before || before.chat !== now.chat || before.answer === now.answer || answered < asked) return;
    const line = last?.line;
    // Something may have been put in the records this shows.
    reload();
    if (before.id !== now.id && before.id && !answers.slice(answers.findIndex((each) => each.id === before.answer) + 1).every((each) => each.line === null && idOf(each.shown) === null)) {
      const kept = before.id;
      say(`“${before.title}” is kept.`, { label: "Bring it back", do: () => void bringBack(kept) }, true);
    } else if (before.id === now.id && now.version > before.version) {
      say(line ?? "Changed.", { label: "Undo", do: () => void appAction("restore_version", { id: now.id, version: before.version }, { [now.id!]: now.version }).then((done) => (done.ok ? void readAgain() : say(done.message))) }, true);
    } else if (line) say(line, undefined, true);
    // Only when an answer has arrived. The rest is read as it is then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, loading, running, selected]);

  const value = useMemo<StageValue>(() => ({ slot, close: () => setSheet(false) }), [slot]);
  const line = running ? workingOn(messages) : null;
  const waiting = loading || (open !== null && open !== "new" && open !== selected);
  return (
    <div className={styles.stage}>
      <div className={styles.shown} data-working={running && Boolean(on)} key={selected ?? "new"}>
        {waiting && !on ? <p className="wt-waiting">Opening it…</p> : (
          <StageContext value={value}>
            {/* Something new arrives line by line in an empty chat. With a screen already there, the
                old screen stays until the new one is ready, so nothing jumps or blanks. */}
            {writing && !draft && !on ? <Writing {...writing} /> : on ? <Showing answer={on} draft={draft} /> : !waiting && !writing && !running ? (
              <div className={styles.first}>
                <DrawnPicture className={styles.first_room} width={720} picture={{ style: "storybook", place: "living room", time: "day", layer: "both", people: [] }} />
                <p>Ask for anything, and it comes back as something you can use.</p>
              </div>
            ) : null}
          </StageContext>
        )}
      </div>
      {card && closed !== card.id && (
        <div className={styles.over}>
          <ReplyCard id={card.id} reply={card.reply!} />
          {card.reply!.type !== "moved" && <button type="button" className="wt-button" data-style="quiet" onClick={() => setClosed(card.id)}>{on ? "Leave it as it is" : "OK"}</button>}
        </div>
      )}
      {error && !running && <div className={styles.over}><section className={styles.card} role="alert" data-trouble><p>{error.message}</p></section></div>}
      {line && <p className={styles.working} role="status"><span>{line}</span></p>}
      <Say onMore={on || thread ? () => setSheet(true) : undefined} changes={Boolean(on)} />
      <AppSheet opened={sheet} onClose={() => setSheet(false)} label="What you can do here">
        <div className={styles.menu}>
          <div className={styles.menu} ref={setSlot} />
          {earlier.length > 0 && (
            <section className={styles.menu} aria-labelledby="earlier">
              <h2 id="earlier">Earlier in this chat</h2>
              {earlier.map((each) => (
                <button key={each.id} type="button" className={styles.choice} onClick={() => (thread?.about ? router.push(`/open/${idOf(each.shown)}`) : void bringBack(idOf(each.shown)!))}><strong>{titleOf(each.shown)}</strong></button>
              ))}
            </section>
          )}
          {thread && <AboutChat thread={thread} onDone={() => setSheet(false)} others={home.others} />}
        </div>
      </AppSheet>
    </div>
  );
}
