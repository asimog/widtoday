"use client";

import { useState } from "react";
import Link from "next/link";
import { useThread, useThreadList, type Message, type ToolActivity, type UserMessage } from "@openuidev/react-ui";
import { BookmarkPlus } from "lucide-react";
import { Player } from "@/components/basic/player";
import { Face } from "@/components/basic/face";
import type { KeepAs, ThreadMessage } from "@/shared/chat";
import { appAction } from "../app-action";
import { AppSheet } from "../AppSheet";
import { useAsk } from "../AskProvider";
import { attachedIn, wordsOf } from "./messages";
import styles from "./chat.module.css";

const KEEPS: [KeepAs, string, string][] = [["decision", "A decision", "What was decided, so nobody has to ask again"], ["household_fact", "Something to know", "Such as where the spare key is"], ["memory", "A memory", "Something to look back on"]];

/** What someone said. Others are on the left with their face, so a chat of several people reads easily. */
export function PersonMessage({ message }: { message: UserMessage }) {
  const { home, say } = useAsk();
  const [keeping, setKeeping] = useState(false);
  const thread = useThreadList((state) => state.selectedThreadId);
  const words = wordsOf(message.content);
  const attached = typeof message.content === "string" ? attachedIn(message.content) : [];
  const by = message.name;
  const mayKeep = words && (home.features.includes("information") || home.features.includes("memories"));

  const keep = async (as: KeepAs) => {
    setKeeping(false);
    const id = /^[0-9a-f-]{36}$/.test(message.id) ? message.id : "";
    let done = id ? await appAction("keep_message", { id, as }) : null;
    if (!done?.ok && thread) {
      // Sent from this page a moment ago, so it is known here by a name the server never saw.
      const now = await appAction<{ messages: ThreadMessage[] }>("thread", { id: thread });
      const same = now.ok ? now.result.messages.findLast((each) => !each.fromWidToday && each.text === words) : null;
      done = same ? await appAction("keep_message", { id: same.id, as }) : done;
    }
    say(done?.ok ? "Kept. It's in what your home knows, for the people in this chat." : (done?.message ?? "That couldn't be kept. Try again?"));
  };

  return (
    <div className={`openui-agent-thread-message-user ${styles.said}`} data-mine={!by}>
      {by && <Face name={by} />}
      <div className={styles.bubble}>
        {by && <small>{by}</small>}
        {words && <p>{words}</p>}
        {attached.map((each, index) =>
          each.kind === "photo" ? (
            // eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy.
            <img key={index} src={`/api/files/${each.id}`} alt={each.title} />
          ) : each.kind === "voice" ? (
            <Player key={index} file={each.id} />
          ) : each.id ? (
            <Link key={index} href={`/open/${each.id}`}>{each.title}</Link>
          ) : (
            <span key={index}>{each.title}</span>
          ),
        )}
      </div>
      {mayKeep && <button type="button" className={styles.keep} aria-label="Keep this" onClick={() => setKeeping(true)}><BookmarkPlus aria-hidden /></button>}
      {mayKeep && (
        <AppSheet opened={keeping} onClose={() => setKeeping(false)} label="Keep this">
          <div className={styles.menu}>
            <h2>Keep “{words.slice(0, 80)}” as</h2>
            {KEEPS.filter(([as]) => home.features.includes(as === "memory" ? "memories" : "information")).map(([as, name, about]) => (
              <button key={as} type="button" className={styles.choice} onClick={() => void keep(as)}><strong>{name}</strong>{about}</button>
            ))}
          </div>
        </AppSheet>
      )}
    </div>
  );
}

const saysIn = (lines = "") =>
  lines.split("\n").flatMap((line) => {
    try {
      return line ? [JSON.parse(line) as { says?: string }] : [];
    } catch {
      return [];
    }
  }).findLast((each) => each.says)?.says ?? "Thinking about it";

/** One line while WidToday works. Nothing once the answer is there. */
export function Working({ activities, isLast }: { activities: ToolActivity[]; isLast: boolean }) {
  const running = useThread((state) => state.isRunning);
  const working = activities.find((each) => each.toolCall.function.name === "working");
  if (!working || !isLast || !running) return null;
  return <p className={styles.working} role="status"><span>{saysIn(working.toolCall.function.arguments)}</span></p>;
}
/** The same line, for a chat that shows one screen instead of its messages. */
export function workingOn(messages: readonly Message[]) {
  const last = messages.at(-1)?.role === "user" ? undefined : messages.findLast((each) => each.role === "assistant" && each.toolCalls?.some((one) => one.function.name === "working"));
  return saysIn(last?.role === "assistant" ? last.toolCalls?.find((one) => one.function.name === "working")?.function.arguments : "");
}
/** An answer is always a screen or a card, which Agent Interface shows by itself. There are no words to draw. */
export const NoWords = () => null;
