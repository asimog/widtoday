"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useThread } from "@openuidev/react-ui";
import type { Reply } from "@/shared/chat";
import { appAction } from "../app-action";
import { useAsk } from "../AskProvider";
import { wordsOf } from "./messages";
import styles from "./chat.module.css";

/**
 * What WidToday says when there is nothing to show: which one was meant, who has to agree, or what
 * went wrong. Only the newest can be answered, so an old question can't be pressed by mistake.
 */
export function ReplyCard({ id, reply }: { id: string; reply: Reply }) {
  const router = useRouter();
  const { send, tools, reload, say } = useAsk();
  const [undone, setUndone] = useState<"no" | "undoing" | "yes">("no");
  // It has a chat of its own now, so that is where they go.
  const to = reply.type === "moved" ? reply.thread : null;
  useEffect(() => {
    if (to) router.replace(`/chat/${to}`);
  }, [router, to]);
  const messages = useThread((state) => state.messages);
  const running = useThread((state) => state.isRunning);
  const at = messages.findIndex((each) => each.id === id || (each.role === "tool" && typeof each.content === "string" && each.content.includes(`"id":"${id}"`)));
  const live = !running && !messages.slice(at + 1).some((each) => each.role === "user");
  const asked = wordsOf(messages.slice(0, at).findLast((each) => each.role === "user")?.content);
  const talkTo = async (person: string) => {
    const done = await appAction<{ id: string }>("thread_with", { person });
    if (done.ok) router.push(`/chat/${done.result.id}`);
  };
  if (reply.type === "moved") return <p className={styles.gone}>Opening it in a chat of its own…</p>;
  // Taken back newest first, through the same tools any screen uses, as this person.
  const undo = async () => {
    if (reply.type !== "did" || !reply.undo) return;
    setUndone("undoing");
    for (const step of reply.undo) {
      const run = tools[step.tool];
      try {
        if (!run) throw new Error("missing");
        await run(step.input);
      } catch {
        setUndone("no");
        if (!run) say("That can't be taken back from here.");
        return reload();
      }
    }
    setUndone("yes");
    reload();
  };
  if (reply.type === "did") {
    return (
      <section className={styles.card} data-done>
        <p>{undone === "yes" ? "Taken back. Nothing else changed." : reply.message}</p>
        {!reply.undo && undone === "no" && <p className={styles.quiet}>This can&apos;t be undone from here.</p>}
        <div className={styles.answers}>
          <button
            type="button" className="wt-button"
            onClick={() => (reply.moduleId ? router.push(`/open/${reply.moduleId}`) : send("Show it", { text: `Show me what was just changed: ${reply.message}`, call: true, how: { makeNew: true } }))}
          >
            Open
          </button>
          {reply.undo && undone !== "yes" && <button type="button" className="wt-button" data-style="quiet" aria-busy={undone === "undoing"} disabled={undone === "undoing"} onClick={() => void undo()}>Undo</button>}
        </div>
      </section>
    );
  }
  return (
    <section className={styles.card} role={reply.type === "failed" ? "alert" : undefined} data-trouble={reply.type === "failed"}>
      <p>{reply.message}</p>
      {reply.type === "failed" && reply.details.length > 0 && <details><summary>What went wrong</summary><ul>{reply.details.map((each, index) => <li key={index}>{each}</li>)}</ul></details>}
      {live && reply.type === "failed" && asked && <div className={styles.answers}><button type="button" className="wt-button" data-style="quiet" onClick={() => send("Try again", { text: asked, again: true, call: true })}>Try again</button></div>}
      {live && reply.type === "choose" && (
        <div className={styles.answers}>
          {reply.options.map((option) => (
            <button
              key={option.moduleId ?? "new"} type="button" className="wt-button" data-style={option.moduleId ? "main" : "quiet"}
              onClick={() => {
                if (option.open && option.moduleId) router.push(`/open/${option.moduleId}`);
                else send(option.label, { text: reply.request, again: true, call: true, how: option.alone ? { alone: true } : option.moduleId ? { moduleId: option.moduleId } : { makeNew: true } });
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      {live && reply.type === "worried" && <div className={styles.answers}>{reply.people.map((person) => <button key={person.id} type="button" className="wt-button" onClick={() => void talkTo(person.id)}>Message {person.name}</button>)}</div>}
    </section>
  );
}
