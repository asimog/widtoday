"use client";

import Link from "next/link";
import { AppWindow, BookOpen, House, LayoutGrid, MessageCircle, Plus, Sparkles, Users } from "lucide-react";
import { Face } from "@/components/basic/face";
import type { Thread } from "@/shared/chat";
import { useAsk } from "../AskProvider";
import { useChats } from "./chats";
import styles from "./chat.module.css";

function Sign({ thread }: { thread: Thread }) {
  const { home } = useAsk();
  if (thread.kind === "two") return <Face name={thread.people.find((each) => each.id !== home.person.id)?.name ?? thread.title} />;
  const Icon = thread.kind === "home" ? House : thread.kind === "mine" ? Sparkles : thread.kind === "group" ? Users : thread.about?.kind === "story" ? BookOpen : thread.about?.kind === "app" ? AppWindow : thread.about ? LayoutGrid : MessageCircle;
  return <span className={styles.sign} data-kind={thread.kind}><Icon aria-hidden /></span>;
}

const underneath = (thread: Thread, me: string) => {
  if (thread.kind === "home") return "Everyone at home";
  if (thread.kind === "mine") return "Only you";
  const others = thread.people.filter((each) => each.id !== me).map((each) => each.name);
  return others.length && thread.kind !== "two" ? `With ${others.join(", ")}` : thread.kind === "two" ? "Messages" : "Only you";
};

/** Every chat: the household's and their own with WidToday first, always, then the newest. */
export function Threads({ open }: { open: string | null }) {
  const { home } = useAsk();
  const { threads } = useChats();
  const all = [...threads.values()];
  const row = (thread: Thread) => (
    <li key={thread.id}>
      <Link className={styles.thread} href={`/chat/${thread.id}`} aria-current={open === thread.id ? "page" : undefined}>
        <Sign thread={thread} />
        <span><strong>{thread.title}</strong><small>{underneath(thread, home.person.id)}</small></span>
        {thread.isNew && <span className={styles.dot} role="img" aria-label="Something new" />}
      </Link>
    </li>
  );
  return (
    <nav className={styles.threads} aria-label="Chats">
      {!all.length && <p className={styles.gone}>Getting your chats…</p>}
      <ul>{all.filter((each) => each.kind === "home" || each.kind === "mine").map(row)}</ul>
      {home.mayMake && <Link className="wt-button" data-style="quiet" href="/chat/new"><Plus aria-hidden /> New chat</Link>}
      <ul>{all.filter((each) => each.kind !== "home" && each.kind !== "mine").map(row)}</ul>
    </nav>
  );
}
