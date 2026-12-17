"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AgentInterface, useThread, useThreadList, type ConversationStarterProps } from "@openuidev/react-ui";
import "@openuidev/react-ui/styles/index.css";
import { Compass, House, Menu, MessageCircle, PanelLeftClose, Users } from "lucide-react";
import { KnownLooks } from "@/components/art/scene";
import type { Thread, ThreadMessage } from "@/shared/chat";
import { startersFor } from "@/shared/suggestions";
import { appAction } from "../app-action";
import { useAsk } from "../AskProvider";
import { ChatsContext, type ChatsValue } from "./chats";
import { chatStorage, householdAgent } from "./connect";
import { ChatTop } from "./ChatTop";
import { toMessages } from "./messages";
import { categories, renderers } from "./renderers";
import { NoWords, PersonMessage, Working } from "./Said";
import { Say } from "./Say";
import { Threads } from "./ThreadList";
import styles from "./chat.module.css";

const PAGES = [
  { href: "/", path: "home", name: "Home", Icon: House },
  { href: "/chat", path: "chat", name: "Chat", Icon: MessageCircle },
  { href: "/family", path: "family", name: "Family", Icon: Users },
  { href: "/explore", path: "explore", name: "Explore", Icon: Compass },
  { href: "/more", path: "more", name: "More", Icon: Menu },
] as const;
const pageOf = (path: string) => (path === "/" ? "home" : /^\/(chat|open|app|story)/.test(path) ? "chat" : /^\/made/.test(path) ? "explore" : (path.split("/")[1] ?? ""));

const THEME = {
  mode: "light" as const,
  lightTheme: {
    background: "#faf7f2", foreground: "#faf7f2", popoverBackground: "#ffffff", sunk: "#efedfb", sunkDeep: "#e3dff6",
    textNeutralPrimary: "#14124a", textNeutralSecondary: "#55547a", interactiveAccentDefault: "#2f3cf0", interactiveAccentHover: "#2530c4", interactiveAccentPressed: "#1d27a0", borderDefault: "#e3deef",
    fontBody: "inherit",
  },
};

/** Whether the screen is as narrow as a phone, or null until the page knows. The same width at which Agent Interface changes its own layout. */
const narrow = () => matchMedia("(max-width: 767.98px)");
const useNarrow = () =>
  useSyncExternalStore<boolean | null>((heard) => {
    const found = narrow();
    found.addEventListener("change", heard);
    return () => found.removeEventListener("change", heard);
  }, () => narrow().matches, () => null);

const HIDDEN = "widtoday-toolbar";
const subscribe = (heard: () => void) => {
  addEventListener("storage", heard);
  addEventListener(HIDDEN, heard);
  return () => (removeEventListener("storage", heard), removeEventListener(HIDDEN, heard));
};
/** Whether this device keeps the toolbar out of the way. Only on a wide screen. */
function useToolbarHidden(): [boolean, (hidden: boolean) => void] {
  const hidden = useSyncExternalStore(subscribe, () => localStorage.getItem(HIDDEN) === "hidden", () => false);
  return [hidden, (next) => (localStorage.setItem(HIDDEN, next ? "hidden" : "shown"), dispatchEvent(new Event(HIDDEN)))];
}

/** Keeps the address, the open chat and the server in step. It draws nothing. */
function InStep({ open, seconds, live }: { open: string | null; seconds: number; live: boolean }) {
  const router = useRouter();
  const { connect, refresh } = useAsk();
  const agent = useContextAgent();
  const selected = useThreadList((state) => state.selectedThreadId);
  const select = useThreadList((state) => state.selectThread);
  const begin = useThreadList((state) => state.switchToNewThread);
  const loadThreads = useThreadList((state) => state.loadThreads);
  const processMessage = useThread((state) => state.processMessage);
  const setMessages = useThread((state) => state.setMessages);
  const running = useThread((state) => state.isRunning);
  const was = useRef<string | null>(null);

  useEffect(() => {
    if (open === "new") begin();
    else if (open) select(open);
  }, [begin, open, select]);
  // A chat that has just begun gets its own address, without starting the page again.
  useEffect(() => {
    if (open === "new" && selected && !was.current) router.replace(`/chat/${selected}`);
    was.current = selected;
  }, [open, router, selected]);

  useEffect(() => connect((label, sending) => {
    agent.next = sending;
    void processMessage({ role: "user", content: label });
  }), [agent, connect, processMessage]);

  // What others write arrives while the chat is open. A reply being written is never interrupted.
  const busy = useRef(running);
  useEffect(() => void (busy.current = running), [running]);
  const seen = useRef("");
  const look = useCallback(async () => {
    if (document.visibilityState !== "visible" || busy.current) return;
    void loadThreads();
    if (!selected || open !== selected) return;
    const now = await appAction<{ thread: Thread; messages: ThreadMessage[] }>("thread", { id: selected });
    if (!now.ok || busy.current) return;
    const shape = `${selected} ${now.result.messages.map((each) => `${each.id}${each.shown?.kind === "screen" ? each.shown.module.version : ""}`).join()}`;
    if (shape === seen.current) return;
    const first = !seen.current.startsWith(selected);
    seen.current = shape;
    if (first) return;
    setMessages(toMessages(now.result.messages));
    void appAction("read_thread", { id: selected });
  }, [loadThreads, open, selected, setMessages]);
  useEffect(() => {
    const returned = () => void look();
    document.addEventListener("visibilitychange", returned);
    const source = live ? new EventSource("/api/live") : null;
    if (source) source.onmessage = returned;
    const timer = live ? null : setInterval(returned, seconds * 1000);
    return () => {
      document.removeEventListener("visibilitychange", returned);
      source?.close();
      if (timer) clearInterval(timer);
    };
  }, [live, look, refresh, seconds]);
  return null;
}
let shared: ReturnType<typeof householdAgent> | null = null;
/** One agent for the page. What is sent with a message is put on it just before. */
const useContextAgent = () => (shared ??= householdAgent());

export function Frame({ seconds, live, threads, children }: { seconds: number; live: boolean; threads: Thread[]; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { home, send } = useAsk();
  const isNarrow = useNarrow();
  const [hidden, setHidden] = useToolbarHidden();
  const agent = useContextAgent();
  const [value, setValue] = useState<ChatsValue>(() => ({ threads: new Map(threads.map((each) => [each.id, each])) }));
  const [storage] = useState(() => {
    // Our own button hides the whole toolbar, so the one that only folds it is never left folded.
    if (typeof window !== "undefined") try {
      localStorage.setItem("openui-agent-sidebar-open", "true");
    } catch {}
    const chats = { threads: new Map(threads.map((each) => [each.id, each])), heard: () => setValue({ threads: new Map(chats.threads) }) };
    return chatStorage(chats);
  });

  const open = /^\/chat\/([^/]+)/.exec(path)?.[1] ?? null;
  const here = pageOf(path);
  // On a wide screen the list is in the toolbar, so the page itself is where their own chat with WidToday opens.
  const mine = [...value.threads.values()].find((each) => each.kind === "mine")?.id;
  const inChat = path.startsWith("/chat");
  const listing = path === "/chat" && isNarrow !== false;
  useEffect(() => {
    if (path === "/chat" && isNarrow === false && mine) router.replace(`/chat/${mine}`);
  }, [isNarrow, mine, path, router]);
  const made = path.startsWith("/made/") ? `artifacts/${path.slice(6)}` : null;
  const at = made ?? (listing ? "chats" : inChat ? undefined : "page");

  const navigate = useCallback((next: string | undefined) => {
    if (next === undefined) return;
    if (next.startsWith("artifacts/")) return router.push(`/made/${next.slice(10)}`);
    router.push(PAGES.find((each) => each.path === next)?.href ?? "/");
  }, [router]);
  const starters = useMemo<ConversationStarterProps[]>(() => startersFor({ role: home.person.role, features: new Set(home.features) }).map((each) => ({ displayText: each, prompt: each })), [home.features, home.person.role]);
  const components = useMemo(() => ({ AssistantMessage: NoWords, UserMessage: PersonMessage, ToolCallTimeline: Working }), []);
  const unread = [...value.threads.values()].some((each) => each.isNew);
  // Someone following a link from a chat's "go to the chat" lands on its address, not only its contents.
  const thing = open ? value.threads.get(open) : null;

  return (
    <KnownLooks value={home.looks}>
      <ChatsContext value={value}>
        <div className={styles.frame} data-toolbar={hidden ? "hidden" : "shown"} data-at={inChat && !listing ? "chat" : "page"}>
          <div className={styles.agent}>
            <AgentInterface
              llm={agent} storage={storage} agentName="WidToday" theme={THEME} components={components}
              artifactRenderers={renderers} artifactCategories={categories} artifactAutoOpen={false}
              starters={starters} starterVariant="short" scrollVariant="user-message-anchor" labels={{ defaultCategory: "Made here" }}
              path={at} onNavigate={navigate}
            >
              <AgentInterface.Sidebar>
                <AgentInterface.SidebarHeader>
                  <span className={styles.brand}>WidToday</span>
                  <button type="button" className={styles.icon} aria-label="Hide the toolbar" onClick={() => setHidden(true)}><PanelLeftClose aria-hidden /></button>
                </AgentInterface.SidebarHeader>
                <div className={styles.pages}>
                  {PAGES.map(({ path: to, name, Icon, href }) => (
                    <AgentInterface.SidebarItem key={to} icon={<Icon aria-hidden />} selected={here === to} aria-current={here === to ? "page" : undefined} trailing={to === "chat" && unread ? <span className={styles.dot} /> : undefined} onClick={() => router.push(href)}>{name}</AgentInterface.SidebarItem>
                  ))}
                </div>
                <AgentInterface.SidebarSeparator />
                <AgentInterface.SidebarContent>
                  {here === "explore" ? <div className={styles.made}><strong>Made here</strong><AgentInterface.ArtifactNav /></div> : <Threads open={open} />}
                </AgentInterface.SidebarContent>
              </AgentInterface.Sidebar>
              <AgentInterface.MobileHeader><ChatTop back /></AgentInterface.MobileHeader>
              <AgentInterface.ThreadHeader showChatActions={false} showChatTitle={false} start={<ChatTop />} end={<></>} />
              <AgentInterface.Welcome>
                <div className={styles.welcome}>
                  <h1>{thing && !thing.always ? thing.title : `What would you like, ${home.person.name}?`}</h1>
                  <p>{thing?.kind === "home" ? "Everyone at home is here. Write @WidToday and it makes something you can all use." : thing && !thing.always ? "Say hello, or write @WidToday to make something together." : "Say it in your own words. What you get back keeps working, and you can change it here."}</p>
                  {(!thing || thing.always) && home.mayMake && <div>{starters.map((each) => <button key={each.prompt} type="button" onClick={() => send(each.prompt)}>{each.displayText}</button>)}</div>}
                </div>
              </AgentInterface.Welcome>
              <AgentInterface.Composer><Say /></AgentInterface.Composer>
              <AgentInterface.Workspace><></></AgentInterface.Workspace>
              <AgentInterface.Route path="chats"><div className={styles.listing}><h1>Chats</h1><Threads open={null} /></div></AgentInterface.Route>
              <AgentInterface.Route path="page"><div className={styles.page}>{children}</div></AgentInterface.Route>
              <InStep open={open} seconds={seconds} live={live} />
            </AgentInterface>
          </div>
          {hidden && <button type="button" className={styles.show} aria-label="Show the toolbar" onClick={() => setHidden(false)}><Menu aria-hidden /></button>}
          <nav className={styles.bar} aria-label="Pages">
            {PAGES.map(({ path: to, name, Icon, href }) => (
              <button key={to} type="button" aria-current={here === to ? "page" : undefined} onClick={() => router.push(href)}>
                <Icon aria-hidden />{name}{to === "chat" && unread && <span className={styles.dot} role="img" aria-label="Something new" />}
              </button>
            ))}
          </nav>
        </div>
      </ChatsContext>
    </KnownLooks>
  );
}
