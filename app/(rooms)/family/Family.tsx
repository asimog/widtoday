"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Message, Messagebar, Messages } from "konsta/react";
import { ArrowLeft, ImagePlus, Mic, Plus, Send, Settings2, Sparkles, Square } from "lucide-react";
import { DrawnPicture } from "@/components/art/picture";
import { KnownLooks } from "@/components/art/scene";
import { coverOf } from "@/components/art/covers";
import { Face } from "@/components/basic/face";
import { useRecorder } from "@/components/recorder";
import type { About, ChatFace, ChatMessage, FeedPost } from "@/shared/family";
import { AppSheet } from "@/app/shell/AppSheet";
import { appAction } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import { upload } from "@/app/shell/upload";
import styles from "@/app/shell/shell.module.css";

type News = { posts: FeedPost[]; more: boolean };
type With = { person: string } | { group: string };
type Chat = { id: string | null; name: string; people: string[]; mayChange: boolean; members: { id: string; name: string; me: boolean }[]; messages: ChatMessage[]; more: boolean };

const withOf = (face: ChatFace): With => (face.person ? { person: face.person } : { group: face.group! });
const when = (at: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(at));
const AGE: Record<string, "child" | "elder" | "adult"> = { child: "child", grandparent: "elder" };

/** Something made here, opened where it lives. It is never a copy. */
function Pointed({ about }: { about: About }) {
  if (!about.id) return <p className={styles.quiet}>Something you can&apos;t see any more.</p>;
  if (["photo", "drawing"].includes(about.kind)) {
    // eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy.
    return <img className={styles.sent_photo} src={`/api/files/${about.id}`} alt={about.title || "A photo"} />;
  }
  if (about.kind === "voice") return <audio controls preload="none" src={`/api/files/${about.id}`} />;
  const href = about.kind === "story" ? `/story/${about.id}` : about.kind === "module" ? `/open/${about.id}` : null;
  const name = about.title || about.kind;
  return href ? <Link className={styles.pointed} href={href}>{name}</Link> : <p className={styles.pointed}>{name}</p>;
}

type WeekSoFar = { last: { id: string; title: string } | null; due: boolean };

export function Family({ faces, news, week, live, openWith }: { faces: ChatFace[]; news: News; week: WeekSoFar; live: boolean; openWith: string | null }) {
  const router = useRouter();
  const { home } = useAsk();
  const [open, setOpen] = useState<ChatFace | null>(() => (openWith && faces.find((face) => face.person === openWith)) || null);
  const [grouping, setGrouping] = useState(false);

  // When live updates are on, this only says that something changed. The records load the usual way.
  useEffect(() => {
    if (!live) return;
    const source = new EventSource("/api/live");
    source.onmessage = () => router.refresh();
    return () => source.close();
  }, [live, router]);

  return (
    <main className={styles.home}>
      <h1 className={styles.hidden}>Family</h1>
      <KnownLooks value={home.looks}>
      <nav className={styles.faces} aria-label="Who to talk to">
        <button type="button" aria-pressed={!open} onClick={() => setOpen(null)}>
          <DrawnPicture picture={{ style: "storybook", place: "garden", time: "day", people: [], layer: "both" }} width={160} />
          Everyone
        </button>
        {faces.map((face) => (
          <button key={face.person ?? face.group} type="button" aria-pressed={open === face} onClick={() => setOpen(face)}>
            {face.person ? (
              <Face name={face.name} age={AGE[face.role ?? ""] ?? "adult"} />
            ) : (
              <DrawnPicture picture={{ style: "storybook", place: "park", time: "day", people: [], layer: "both" }} width={160} />
            )}
            {face.name}
            {face.isNew && <span className={styles.dot}><span className={styles.hidden}>Something new</span></span>}
          </button>
        ))}
        {home.person.role !== "child" && (
          <button type="button" onClick={() => setGrouping(true)}>
            <span className={styles.plus}><Plus aria-hidden /></span>
            New group
          </button>
        )}
      </nav>
      </KnownLooks>
      {open ? <Conversation key={open.person ?? open.group} face={open} live={live} onBack={() => (setOpen(null), router.refresh())} /> : (
        <>
          <nav className={styles.doors} aria-label="The family's own pages">
            <Link href="/family/history">Our family&apos;s history</Link>
            <Link href="/family/storybook">The Family Storybook</Link>
          </nav>
          <Week week={week} />
          <Feed news={news} />
        </>
      )}
      <NewGroup faces={faces.filter((face) => face.person)} opened={grouping} onClose={() => setGrouping(false)} />
    </main>
  );
}

function Conversation({ face, live, onBack }: { face: ChatFace; live: boolean; onBack: () => void }) {
  const { openAsk, say, refresh, home } = useAsk();
  const [chat, setChat] = useState<Chat | null>(null);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState(false);
  const router = useRouter();
  const end = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [to] = useState(() => withOf(face));

  const load = useCallback(async () => {
    const found = await appAction<Chat>("chat", { chat: to });
    if (!found.ok) return say(found.message);
    setChat(found.result);
    void appAction("read_chat", { chat: to });
  }, [say, to]);
  useEffect(() => {
    // Loading what the server has is exactly what this effect is for; nothing is set until it answers.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const returned = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", returned);
    const source = live ? new EventSource("/api/live") : null;
    if (source) source.onmessage = () => void load();
    return () => {
      document.removeEventListener("visibilitychange", returned);
      source?.close();
    };
  }, [live, load, refresh]);
  useEffect(() => {
    // Newer browsers answer with a promise here, which an effect must not return.
    void end.current?.scrollIntoView({ block: "end" });
  }, [chat?.messages.length]);

  const send = async (thing: string | null, text: string | null) => {
    setBusy(true);
    const done = await appAction("send", { chat: to, text, thing });
    if (done.ok) {
      if (text) setWords("");
      await load();
    } else say(done.message);
    setBusy(false);
  };
  const sendFile = async (kind: "photo" | "voice", file: Blob, seconds?: number) => {
    setBusy(true);
    const kept = await upload(kind, file, { seconds });
    setBusy(false);
    if (kept.ok) await send(kept.id, null);
    else say(kept.message);
  };
  const recorder = useRecorder((note, seconds) => void sendFile("voice", note, seconds));

  return (
    <section className={styles.chat} aria-label={face.name}>
      <p className={styles.private}>
        <button type="button" className={styles.round} aria-label="Back to everyone" onClick={onBack}><ArrowLeft aria-hidden /></button>
        {face.person ? <span>Only you and {face.name} can see this. <Link href={`/family/with/${face.person}`}>Everything you and {face.name} share</Link></span> : `Only ${chat?.people.join(", ") ?? "this group"} can see this.`}
        {face.group && chat && <button type="button" className={styles.round} aria-label="Group settings" onClick={() => setSettings(true)}><Settings2 aria-hidden /></button>}
      </p>
      {settings && chat && <GroupSettings id={face.group!} chat={chat} onClose={() => setSettings(false)} onChanged={() => (setSettings(false), void load(), router.refresh())} onLeft={onBack} />}
      <Messages>
        {chat?.messages.map((each) => (
          <Message
            key={each.id}
            type={each.mine && !each.fromWidToday ? "sent" : "received"}
            name={each.fromWidToday ? "WidToday" : face.group && !each.mine ? each.by : undefined}
            text={<>{each.text}{each.about && <Pointed about={each.about} />}</>}
            textFooter={when(each.at)}
          />
        ))}
        <div ref={end} />
      </Messages>
      {chat && !chat.messages.length && <p className={styles.empty}>Nothing yet. Say hello.</p>}
      <input ref={picker} type="file" accept="image/*" hidden onChange={(event) => event.target.files?.[0] && void sendFile("photo", event.target.files[0])} />
      <div className={styles.message_bar}>
      <Messagebar
        className={styles.message_box}
        placeholder="Message"
        value={words}
        onInput={(event: React.ChangeEvent<HTMLTextAreaElement>) => setWords(event.target.value)}
        right={<button type="button" className={styles.send} aria-label="Send" disabled={busy || !words.trim()} onClick={() => void send(null, words.trim())}><Send aria-hidden /></button>}
      />
          <span className={styles.bar_buttons}>
            <button type="button" aria-label="Send a photo" disabled={busy} onClick={() => picker.current?.click()}><ImagePlus aria-hidden /></button>
            <button type="button" aria-label={recorder.on ? "Stop recording and send" : "Record a voice note"} aria-pressed={recorder.on} disabled={busy} onClick={() => void recorder.toggle(say)}>
              {recorder.on ? <Square aria-hidden /> : <Mic aria-hidden />}
            </button>
            {home.mayMake && <button type="button" aria-label="Ask WidToday to make something here" onClick={() => openAsk({ chat: to })}><Sparkles aria-hidden /></button>}
          </span>
      </div>
      {recorder.on && <p className={styles.recording} role="status">Recording. Press the square to stop and send.</p>}
    </section>
  );
}

/** The family's week as a story. A grown-up presses the button, at most once a week. */
function Week({ week }: { week: WeekSoFar }) {
  const router = useRouter();
  const { home, say } = useAsk();
  const [making, setMaking] = useState(false);
  const make = async () => {
    setMaking(true);
    const response = await fetch("/api/recap", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
    const done = (await response?.json().catch(() => null)) as { id?: string; message?: string } | null;
    setMaking(false);
    if (response?.ok && done?.id) router.refresh();
    else say(done?.message ?? "We can't reach your home right now. Try again soon.");
  };
  if (!week.last && !week.due) return null;
  return (
    <section className={styles.week} aria-label="Our week">
      {week.last && (
        <Link href={`/story/${week.last.id}`}>
          <DrawnPicture picture={coverOf(week.last.id, "comic")} width={320} />
          <span><small>Our week</small><strong>{week.last.title}</strong></span>
        </Link>
      )}
      {week.due && home.mayMake && (
        <button type="button" className="wt-button" data-style="quiet" disabled={making} onClick={() => void make()}>
          {making ? "Telling the story of your week…" : "Tell the story of our week"}
        </button>
      )}
    </section>
  );
}

const FACES = ["❤️", "😂", "👏", "🎉", "😮", "😢"];

function Feed({ news }: { news: News }) {
  const router = useRouter();
  const { say } = useAsk();
  const [older, setOlder] = useState<News | null>(null);
  const [words, setWords] = useState("");
  const [replies, setReplies] = useState<Record<string, string>>({});
  const posts = [...news.posts, ...(older?.posts ?? [])];
  const more = older ? older.more : news.more;
  const then = (done: { ok: boolean; message?: string }) => (done.ok ? router.refresh() : say(done.message!));

  return (
    <section aria-label="What the family shared">
      <p className={styles.quiet}>Everyone at home can see what&apos;s here, unless it says otherwise.</p>
      <form
        className={styles.write}
        onSubmit={(event) => {
          event.preventDefault();
          if (words.trim()) void appAction("post", { text: words.trim() }).then((done) => (then(done), done.ok && setWords("")));
        }}
      >
        <input aria-label="Tell the family something" placeholder="Tell the family something" maxLength={1000} value={words} onChange={(event) => setWords(event.target.value)} />
        <button type="submit" className="wt-button" disabled={!words.trim()}>Share</button>
      </form>
      {!posts.length && <p className={styles.empty}>Nothing shared yet. Finish a story, or say hello.</p>}
      <ul className={styles.posts}>
        {posts.map((post) => (
          <li key={post.id} className={styles.card}>
            <p><strong>{post.by}</strong> <time dateTime={post.at}>{when(post.at)}</time></p>
            {post.text && <p>{post.text}</p>}
            {post.about && <Pointed about={post.about} />}
            <div className={styles.reactions} role="group" aria-label="React">
              {FACES.map((emoji) => {
                const by = post.reactions.filter((each) => each.emoji === emoji);
                return (
                  <button key={emoji} type="button" aria-pressed={by.some((each) => each.mine)} aria-label={`${emoji} ${by.map((each) => each.by).join(", ")}`} onClick={() => void appAction("react", { post: post.id, emoji }).then(then)}>
                    {emoji}{by.length > 0 && ` ${by.length}`}
                  </button>
                );
              })}
            </div>
            {post.comments.map((comment) => (
              <div key={comment.id} className={styles.comment}>
                <strong>{comment.by}</strong> {comment.text}
                {comment.recording && <audio controls preload="none" src={`/api/files/${comment.recording}`} />}
              </div>
            ))}
            <form
              className={styles.write}
              onSubmit={(event) => {
                event.preventDefault();
                const text = replies[post.id]?.trim();
                if (text) void appAction("comment", { post: post.id, text }).then((done) => (then(done), done.ok && setReplies((now) => ({ ...now, [post.id]: "" }))));
              }}
            >
              <input aria-label={`Reply to ${post.by}`} placeholder="Reply" maxLength={1000} value={replies[post.id] ?? ""} onChange={(event) => setReplies((now) => ({ ...now, [post.id]: event.target.value }))} />
              <button type="submit" className="wt-button" data-style="quiet">Send</button>
            </form>
          </li>
        ))}
      </ul>
      {more && (
        <button
          type="button" className="wt-button" data-style="quiet"
          onClick={() => void appAction<News>("feed", { before: posts.at(-1)!.at }).then((done) => (done.ok ? setOlder({ posts: [...(older?.posts ?? []), ...done.result.posts], more: done.result.more }) : say(done.message)))}
        >
          Show older
        </button>
      )}
    </section>
  );
}

function NewGroup({ faces, opened, onClose }: { faces: ChatFace[]; opened: boolean; onClose: () => void }) {
  const router = useRouter();
  const { say } = useAsk();
  const [name, setName] = useState("");
  const [people, setPeople] = useState<string[]>([]);
  return (
    <AppSheet opened={opened} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void appAction("start_group", { name, people }).then((done) => {
            if (!done.ok) return say(done.message);
            setName("");
            setPeople([]);
            onClose();
            router.refresh();
          });
        }}
      >
        <h2>Start a group</h2>
        <label className={styles.field}>Its name<input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
        {faces.map((face) => (
          <label key={face.person} className={styles.tick}>
            <input type="checkbox" checked={people.includes(face.person!)} onChange={(event) => setPeople(event.target.checked ? [...people, face.person!] : people.filter((id) => id !== face.person))} /> {face.name}
          </label>
        ))}
        <div className={styles.buttons}>
          <button type="button" className="wt-button" data-style="quiet" onClick={onClose}>Not now</button>
          <button type="submit" className="wt-button" disabled={!people.length}>Start it</button>
        </div>
      </form>
    </AppSheet>
  );
}

/** Who is in a group. Whoever started it chooses; anyone can leave. */
function GroupSettings({ id, chat, onClose, onChanged, onLeft }: { id: string; chat: Chat; onClose: () => void; onChanged: () => void; onLeft: () => void }) {
  const { say } = useAsk();
  const [name, setName] = useState(chat.name);
  const others = chat.members.filter((each) => !each.me);
  const [people, setPeople] = useState(others.map((each) => each.id));
  const [everyone, setEveryone] = useState<{ id: string; name: string }[]>(others);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!chat.mayChange) return;
    void appAction<ChatFace[]>("chats", {}).then((done) => done.ok && setEveryone(done.result.flatMap((each) => (each.person ? [{ id: each.person, name: each.name }] : []))));
  }, [chat.mayChange]);
  const save = async () => {
    const done = await appAction("change_group", { group: id, name, people });
    if (done.ok) onChanged();
    else say(done.message);
  };
  const leave = async () => {
    const done = await appAction("leave_group", { group: id });
    if (done.ok) onLeft();
    else say(done.message);
  };
  return (
    <AppSheet opened onClose={onClose} label="Group settings">
      <form onSubmit={(event) => (event.preventDefault(), void save())}>
        <h2>{chat.mayChange ? "Change this group" : chat.name}</h2>
        {chat.mayChange ? (
          <>
            <label className={styles.field}>Its name<input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
            <div>
              {everyone.map((each) => (
                <label key={each.id} className={styles.tick}>
                  <input type="checkbox" checked={people.includes(each.id)} onChange={(event) => setPeople(event.target.checked ? [...people, each.id] : people.filter((one) => one !== each.id))} /> {each.name}
                </label>
              ))}
            </div>
            <p className={styles.quiet}>Someone you add sees only what comes after.</p>
          </>
        ) : (
          <ul>{chat.members.map((each) => <li key={each.id}>{each.name}{each.me && " (you)"}</li>)}</ul>
        )}
        {leaving && <p>You won&apos;t see this group any more. What you wrote stays for the others.{chat.mayChange && " Nobody else can change who is in it."}</p>}
        <div className={styles.buttons}>
          {chat.mayChange ? (
            <button type="submit" className="wt-button" disabled={!name.trim() || !people.length}>Keep this</button>
          ) : (
            <button type="button" className="wt-button" onClick={onClose}>Done</button>
          )}
          <button type="button" className="wt-button" data-style="quiet" onClick={() => (leaving ? void leave() : setLeaving(true))}>{leaving ? "Yes, leave" : "Leave the group"}</button>
        </div>
      </form>
    </AppSheet>
  );
}
