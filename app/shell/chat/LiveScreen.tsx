"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ellipsis, Expand, MessageCircle } from "lucide-react";
import { ProgramView } from "@/components/ProgramView";
import type { ModuleView } from "@/shared/programs";
import { appAction } from "../app-action";
import { AppSheet } from "../AppSheet";
import { useAsk } from "../AskProvider";
import { HistorySheet } from "../HistorySheet";
import { OfferSheet } from "../OfferSheet";
import { ShareSheet } from "../ShareSheet";
import { StorybookButton } from "../StorybookButton";
import { fullPage, typeOf } from "./connect";
import styles from "./chat.module.css";

const SAVE_AFTER = 2500;
type Place = { state: Record<string, unknown>; version: number } | null;

/** Where someone was in a screen, kept on the server a moment after they stop changing it. */
function usePlace(id: string) {
  const { typed } = useAsk();
  const [place, setPlace] = useState<Place | "waiting">("waiting");
  const version = useRef(0);
  const waiting = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Record<string, unknown> | null>(null);
  useEffect(() => {
    let gone = false;
    void appAction<Place>("place", { id }).then((done) => {
      if (gone) return;
      const found = done.ok ? done.result : null;
      version.current = found?.version ?? 0;
      setPlace(found);
    });
    void appAction("note_use", { id });
    const save = () => {
      if (waiting.current) clearTimeout(waiting.current);
      waiting.current = null;
      if (!latest.current) return;
      const state = latest.current;
      latest.current = null;
      void appAction<{ version: number }>("save_place", { id, state, version: version.current }).then((done) => {
        if (done.ok) version.current = done.result.version;
      });
    };
    const leaving = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", leaving);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", leaving);
      save();
    };
  }, [id]);
  const keep = (values: Record<string, unknown>) => {
    typed.set(id, values);
    latest.current = values;
    if (waiting.current) clearTimeout(waiting.current);
    waiting.current = setTimeout(() => {
      const state = latest.current;
      latest.current = null;
      if (state) void appAction<{ version: number }>("save_place", { id, state, version: version.current }).then((done) => done.ok && (version.current = done.result.version));
    }, SAVE_AFTER);
  };
  return { ready: place !== "waiting", values: typed.get(id) ?? (place === "waiting" ? undefined : place?.state), keep };
}

/** The top of anything live in a chat: its name, a way to give it the whole page, and what else can be done. */
export function LiveFrame({ title, fill, chat, menu, children }: { title?: string; fill?: string; chat?: string; menu?: (close: () => void) => ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <article className={styles.live}>
      <header>
        {title ? <strong>{title}</strong> : <span />}
        {chat && <Link className={styles.icon} href={chat} aria-label="Open its chat"><MessageCircle aria-hidden /></Link>}
        {fill && <Link className={styles.icon} href={fill} aria-label="Fill the page"><Expand aria-hidden /></Link>}
        {menu && <button type="button" className={styles.icon} aria-label="What else you can do with this" onClick={() => setOpen(true)}><Ellipsis aria-hidden /></button>}
      </header>
      {children}
      {menu && (
        <AppSheet opened={open} onClose={close} label="What you can do with this">
          <div className={styles.menu}>{menu(close)}</div>
        </AppSheet>
      )}
    </article>
  );
}

const Do = ({ children, onClick, href }: { children: ReactNode; onClick?: () => void; href?: string }) =>
  href ? <Link className="wt-button" data-style="quiet" href={href}>{children}</Link> : <button type="button" className="wt-button" data-style="quiet" onClick={onClick}>{children}</button>;

/** A saved screen, working, wherever it is shown. Its menu holds only what makes sense for this one. */
export function LiveScreen({ module, where = "chat" }: { module: ModuleView; where?: "chat" | "page" }) {
  const router = useRouter();
  const { home, tools, refresh, ask, say } = useAsk();
  const [sheet, setSheet] = useState<"share" | "offer" | "history" | null>(null);
  const { ready, values, keep } = usePlace(module.id);
  const { library, id } = module;
  const onHome = home.modules.some((each) => each.id === id);
  const others = home.others.length > 0;
  const closing = () => setSheet(null);

  const addToHome = async () => {
    const response = await fetch("/api/home", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ module: id, requestKey: crypto.randomUUID() }) }).catch(() => null);
    say(response?.ok ? "It's on your home now." : "That couldn't be added. Try again?");
    if (response?.ok) router.refresh();
  };

  return (
    <LiveFrame
      title={library === "make" ? module.title : undefined}
      fill={where === "chat" ? fullPage(typeOf(library), id) : undefined}
      chat={where === "page" ? `/open/${id}` : undefined}
      menu={(close) => (
        <>
          <h2>{module.title}</h2>
          {!onHome && <Do onClick={() => (close(), void addToHome())}>Add to my home</Do>}
          {module.mine && others && <Do onClick={() => (close(), setSheet("share"))}>Share it</Do>}
          {module.mine && others && library === "module" && <Do onClick={() => (close(), setSheet("offer"))}>Put it on someone&apos;s home</Do>}
          {["make", "treasure"].includes(library) && <StorybookButton id={id} />}
          {library === "make" && <Do onClick={() => (close(), setTimeout(() => print(), 300))}>Print it</Do>}
          {module.mayChange && module.version > 1 && <Do onClick={() => (close(), setSheet("history"))}>Earlier versions</Do>}
          {module.mine && (
            <Do
              onClick={() => {
                close();
                void appAction("put_away", { id }).then((done) => {
                  say(done.ok ? "It's put away. You can bring it back from More." : done.message);
                  router.refresh();
                });
              }}
            >
              Put it away
            </Do>
          )}
        </>
      )}
    >
      {ready ? (
        <ProgramView
          key={`${id}:${module.version}`}
          source={module.source} library={library} currency={home.person.currency} tools={tools} refresh={refresh} looks={home.looks}
          values={values} onValues={keep}
          onAsk={(words) => ask({ request: words, how: library === "discover" ? { card: "discover" } : undefined })}
          onOpenModule={(other) => router.push(`/open/${other}`)}
        />
      ) : (
        <p className="wt-waiting">Getting it ready…</p>
      )}
      <HistorySheet id={id} now={module.version} opened={sheet === "history"} onClose={closing} />
      {sheet === "offer" && <OfferSheet id={id} title={module.title} onClose={closing} />}
      {module.mine && others && <ShareSheet id={id} title={module.title} people={home.others} opened={sheet === "share"} onClose={closing} />}
    </LiveFrame>
  );
}
