"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useNav, useThreadList } from "@openuidev/react-ui";
import { ArrowLeft } from "lucide-react";
import { Face } from "@/components/basic/face";
import type { Thread } from "@/shared/chat";
import { appAction } from "../app-action";
import { AppSheet } from "../AppSheet";
import { useAsk } from "../AskProvider";
import { useChats } from "./chats";
import styles from "./chat.module.css";

/** The name of the chat, who can read it, and the way back. The same on a phone and on a wide screen. */
export function ChatTop({ back }: { back?: boolean }) {
  const { path } = useNav();
  const { threads } = useChats();
  const selected = useThreadList((state) => state.selectedThreadId);
  const { home } = useAsk();
  const [open, setOpen] = useState(false);
  const thread = path === undefined && selected ? threads.get(selected) : null;
  const inList = path?.startsWith("artifacts/");
  const away = path?.split("/").length === 3 ? `/made/${path.split("/")[1]}` : inList ? "/explore" : "/chat";
  return (
    <header className={styles.top}>
      {(back || inList) && <Link className={styles.icon} href={away} aria-label="Back"><ArrowLeft aria-hidden /></Link>}
      {!inList && (
        <span className={styles.name}>
          <strong>{thread?.title ?? "New chat"}</strong>
          <small>{!thread || thread.people.length < 2 ? "Only you can see this" : thread.kind === "home" ? "Everyone at home can see this" : `${thread.people.map((each) => each.name).join(", ")} can see this`}</small>
        </span>
      )}
      {thread && (
        <button type="button" className={styles.people} aria-label="Who is here, and more" onClick={() => setOpen(true)}>
          {thread.people.slice(0, 4).map((each) => <Face key={each.id} name={each.name} />)}
        </button>
      )}
      {thread && (
        <AppSheet opened={open} onClose={() => setOpen(false)} label="About this chat">
          <AboutChat key={thread.id} thread={thread} onDone={() => setOpen(false)} others={home.others} />
        </AppSheet>
      )}
    </header>
  );
}

/** Who is in a chat, its name, and bringing someone in. */
export function AboutChat({ thread, onDone, others }: { thread: Thread; onDone: () => void; others: { id: string; name: string }[] }) {
  const router = useRouter();
  const { home, say } = useAsk();
  const load = useThreadList((state) => state.loadThreads);
  const [name, setName] = useState(thread.title);
  const [adding, setAdding] = useState<string[]>([]);
  const other = thread.kind === "two" ? thread.people.find((each) => each.id !== home.person.id) : undefined;
  const missing = others.filter((each) => !thread.people.some((one) => one.id === each.id));
  const act = async (action: string, input: object, then?: () => void) => {
    const done = await appAction(action, input);
    if (!done.ok) return say(done.message);
    load();
    onDone();
    then?.();
  };
  return (
      <div className={styles.menu}>
        <h2>{thread.kind === "thing" ? "Who has opened it" : "This chat"}</h2>
        <ul className={styles.who}>{thread.people.map((each) => <li key={each.id}><Face name={each.name} /> {each.name}{each.id === home.person.id && " (you)"}</li>)}</ul>
        {other && <Link className="wt-button" data-style="quiet" href={`/family/with/${other.id}`} onClick={onDone}>Everything you and {other.name} share</Link>}
        {thread.kind !== "thing" && <p>{!thread.always ? "WidToday answers here when someone writes @WidToday." : "Only you can open this chat."}</p>}
        {thread.mayRename && (
          <form onSubmit={(event) => (event.preventDefault(), void act("rename_thread", { id: thread.id, title: name }))}>
            <label>Its name<input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
            <button type="submit" className="wt-button" data-style="quiet" disabled={!name.trim() || name === thread.title}>Rename it</button>
          </form>
        )}
        {thread.mayAdd && missing.length > 0 && (
          <form onSubmit={(event) => (event.preventDefault(), void act("add_to_thread", { id: thread.id, people: adding }))}>
            <fieldset>
              <legend>Bring someone in</legend>
              {missing.map((each) => (
                <label key={each.id}><input type="checkbox" checked={adding.includes(each.id)} onChange={(event) => setAdding(event.target.checked ? [...adding, each.id] : adding.filter((one) => one !== each.id))} /> {each.name}</label>
              ))}
            </fieldset>
            <p>They see only what comes after. WidToday then answers when someone writes @WidToday.</p>
            <button type="submit" className="wt-button" disabled={!adding.length}>Add them</button>
          </form>
        )}
        {thread.mayClose && <button type="button" className="wt-button" data-style="quiet" onClick={() => void act("close_thread", { id: thread.id }, () => router.push("/chat"))}>{thread.people.length > 1 && thread.kind === "group" ? "Leave this chat" : "Take it off my list"}</button>}
      </div>
  );
}
