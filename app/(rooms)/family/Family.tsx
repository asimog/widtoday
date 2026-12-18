"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Images, LibraryBig, MessageCircle, Network, Plus } from "lucide-react";
import { DrawnPicture } from "@/components/art/picture";
import { KnownLooks } from "@/components/art/scene";
import { KnownPhotos } from "@/components/basic/face";
import { coverOf } from "@/components/art/covers";
import { Face } from "@/components/basic/face";
import { Player } from "@/components/basic/player";
import type { About, ChatFace, FeedPost } from "@/shared/family";
import { AppSheet } from "@/app/shell/AppSheet";
import { appAction } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import styles from "@/app/shell/shell.module.css";

type News = { posts: FeedPost[]; more: boolean };

const when = (at: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(at));
const AGE: Record<string, "child" | "elder" | "adult"> = { child: "child", grandparent: "elder" };

/** Something made here, opened where it lives. It is never a copy. */
function Pointed({ about }: { about: About }) {
  if (!about.id) return <p className={styles.quiet}>Something you can&apos;t see any more.</p>;
  if (["photo", "drawing"].includes(about.kind)) {
    // eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy.
    return <img className={styles.sent_photo} src={`/api/files/${about.id}`} alt={about.title || "A photo"} />;
  }
  if (about.kind === "voice") return <Player file={about.id} />;
  const href = about.kind === "story" ? `/story/${about.id}` : about.kind === "module" ? `/open/${about.id}` : null;
  const name = about.title || about.kind;
  return href ? <Link className={styles.pointed} href={href}>{name}</Link> : <p className={styles.pointed}>{name}</p>;
}

type WeekSoFar = { last: { id: string; title: string } | null; due: boolean };

export function Family({ faces, news, week, live }: { faces: ChatFace[]; news: News; week: WeekSoFar; live: boolean }) {
  const router = useRouter();
  const { home, say } = useAsk();
  const talk = async (face: ChatFace) => {
    if (face.group) return router.push(`/chat/${face.group}`);
    const done = await appAction<{ id: string }>("thread_with", { person: face.person! });
    if (done.ok) router.push(`/chat/${done.result.id}`);
    else say(done.message);
  };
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
      <KnownLooks value={home.looks}><KnownPhotos value={home.photos}>
      <nav className={styles.faces} aria-label="Who to talk to">
        <button type="button" onClick={() => router.push("/chat")}>
          <span className={styles.plus}><MessageCircle aria-hidden /></span>
          Our household
        </button>
        {faces.map((face) => (
          <button key={face.person ?? face.group} type="button" onClick={() => void talk(face)}>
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
      </KnownPhotos></KnownLooks>
      <nav className={styles.doors} aria-label="The family's own pages">
            {home.features.includes("memories") && <Link href="/family/photos"><Images aria-hidden />Photos</Link>}
            <Link href="/family/history"><Network aria-hidden />Our family&apos;s history</Link>
            <Link href="/family/storybook"><LibraryBig aria-hidden />The Family Storybook</Link>
      </nav>
      <Week week={week} />
      <Feed news={news} />
      <NewGroup faces={faces.filter((face) => face.person)} opened={grouping} onClose={() => setGrouping(false)} />
    </main>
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
            <div className={styles.by}><Face name={post.by} /><span><strong>{post.by}</strong><time dateTime={post.at}>{when(post.at)}</time></span></div>
            {post.text && <p>{post.text}</p>}
            {post.about && <Pointed about={post.about} />}
            <div className={styles.reactions} role="group" aria-label="React">
              {FACES.map((emoji) => {
                const by = post.reactions.filter((each) => each.emoji === emoji);
                return (
                  <button key={emoji} type="button" data-used={by.length > 0 || undefined} aria-pressed={by.some((each) => each.mine)} aria-label={`${emoji} ${by.map((each) => each.by).join(", ")}`} onClick={() => void appAction("react", { post: post.id, emoji }).then(then)}>
                    {emoji}{by.length > 0 && ` ${by.length}`}
                  </button>
                );
              })}
            </div>
            {post.comments.map((comment) => (
              <div key={comment.id} className={styles.comment}>
                <Face name={comment.by} />
                <div><strong>{comment.by}</strong>{comment.text}{comment.recording && <Player file={comment.recording} />}</div>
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
          void appAction<{ id: string }>("start_group", { name, people }).then((done) => {
            if (!done.ok) return say(done.message);
            setName("");
            setPeople([]);
            onClose();
            router.push(`/chat/${done.result.id}`);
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
