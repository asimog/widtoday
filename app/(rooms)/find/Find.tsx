"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Player } from "@/components/basic/player";
import { appAction } from "@/app/shell/app-action";
import { AppSheet } from "@/app/shell/AppSheet";
import { useAsk } from "@/app/shell/AskProvider";
import { KINDS, spokenName, type CreationKind } from "@/shared/creations";
import styles from "@/app/shell/shell.module.css";

type Found = { id: string; kind: string; title: string };
type Shown = { found: Found; screens: { id: string; title: string }[]; details: Record<string, unknown> | null };

const isCreation = (kind: string): kind is CreationKind => (KINDS as string[]).includes(kind);
const spoken = (kind: string) => (isCreation(kind) ? spokenName(kind) : kind === "module" ? "screen" : kind);
/** Kinds that have a page of their own. The rest open in a sheet, with the screens that show them. */
const PAGES: Record<string, (id: string) => string> = {
  module: (id) => `/open/${id}`, app: (id) => `/app/${id}`, story: (id) => `/story/${id}`,
  contact: () => "/more/emergency", about_person: () => "/more/emergency", medicine: () => "/more/care", "check-in": () => "/more/care",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/;

/** Finds anything this person may see, by its words. What is hidden from them can't be noticed here. */
export function Find({ used, people }: { used: Found[]; people: { id: string; name: string }[] }) {
  const router = useRouter();
  const { say, ask, home } = useAsk();
  const [words, setWords] = useState("");
  const [looked, setLooked] = useState<{ words: string; found: Found[] } | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);

  const look = async () => {
    const done = await appAction<Found[]>("find", { words: words.trim() });
    if (done.ok) setLooked({ words: words.trim(), found: done.result });
    else say(done.message);
  };
  const open = async (found: Found) => {
    const [screens, details] = await Promise.all([
      appAction<Shown["screens"]>("screens_showing", { id: found.id }),
      isCreation(found.kind) ? appAction<Record<string, unknown>>("creation", { id: found.id, kind: found.kind }) : null,
    ]);
    if (!screens.ok) return say(screens.message);
    if (details && !details.ok) return say(details.message);
    void appAction("note_use", { id: found.id });
    setShown({ found, screens: screens.result, details: details?.ok ? details.result : null });
  };

  const rows = looked ? looked.found : used;
  return (
    <main className={styles.home}>
      <h1>Find something</h1>
      <form className={styles.app_ask} role="search" onSubmit={(event) => (event.preventDefault(), words.trim() && void look())}>
        <input type="search" aria-label="What are you looking for?" placeholder="A list, a story, a memory…" maxLength={200} value={words} onChange={(event) => (setWords(event.target.value), event.target.value || setLooked(null))} />
        <button type="submit" className="wt-button" aria-label="Find" disabled={!words.trim()}><Search aria-hidden /></button>
      </form>
      <section aria-live="polite">
        <h2>{looked ? `For “${looked.words}”` : "Used lately"}</h2>
        {looked && !rows.length && <p className={styles.empty}>Nothing matches that. Try another word for it.</p>}
        {!looked && !rows.length && <p className={styles.empty}>What you use shows up here.</p>}
        <ul className={styles.list}>
          {rows.map((each) => (
            <li key={each.id}>
              {PAGES[each.kind] ? (
                <Link className={styles.found} href={PAGES[each.kind]!(each.id)}><strong>{each.title || spoken(each.kind)}</strong><span>{spoken(each.kind)}</span></Link>
              ) : (
                <button type="button" className={styles.found} onClick={() => void open(each)}><strong>{each.title || spoken(each.kind)}</strong><span>{spoken(each.kind)}</span></button>
              )}
            </li>
          ))}
        </ul>
      </section>
      <AppSheet opened={shown !== null} onClose={() => setShown(null)} label={shown?.found.title}>
        {shown && (
          <div>
            <h2>{shown.found.title || spoken(shown.found.kind)}</h2>
            <FilePart id={shown.found.id} kind={shown.found.kind} title={shown.found.title} />
            {shown.details && <Details of={shown.details} people={people} />}
            {shown.screens.map((screen) => (
              <Link key={screen.id} className={styles.pointed} href={`/open/${screen.id}`}>Open “{screen.title}”</Link>
            ))}
            {!shown.screens.length && home.mayMake && !FILES.includes(shown.found.kind) && (
              <button type="button" className="wt-button" onClick={() => (setShown(null), ask({ request: `A screen for my ${spoken(shown.found.kind)} called “${shown.found.title}”` }))}>
                Make a screen for it
              </button>
            )}
            <button type="button" className="wt-button" data-style="quiet" onClick={() => (setShown(null), router.refresh())}>Done</button>
          </div>
        )}
      </AppSheet>
    </main>
  );
}

const FILES = ["photo", "drawing", "voice", "video", "document"];

function FilePart({ id, kind, title }: { id: string; kind: string; title: string }) {
  const src = `/api/files/${id}`;
  // eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy.
  if (kind === "photo" || kind === "drawing") return <img className={styles.sent_photo} src={src} alt={title || "A photo"} />;
  if (kind === "voice") return <Player file={id} />;
  if (kind === "video") return <video className={styles.sent_photo} controls src={src} />;
  if (kind === "document") return <a className={styles.pointed} href={src}>Open the document</a>;
  return null;
}

const HIDDEN = ["id", "name", "version", "mine", "mayChange", "art", "drawn"];
const label = (key: string) => (key.charAt(0).toUpperCase() + key.slice(1)).replaceAll("_", " ");

/** What was written down, as it was written. */
function Details({ of, people }: { of: Record<string, unknown>; people: { id: string; name: string }[] }) {
  const words = (value: unknown): string => {
    if (Array.isArray(value)) return value.map(words).filter(Boolean).join(", ");
    if (value && typeof value === "object") return Object.entries(value).map(([key, each]) => (typeof each === "boolean" ? (each ? key : "") : words(each))).filter(Boolean).join(", ");
    if (typeof value === "string" && UUID.test(value)) return people.find((each) => each.id === value)?.name ?? "";
    return typeof value === "boolean" ? (value ? "Yes" : "No") : String(value ?? "");
  };
  const photos = [of.photos].flat().flatMap((each) => (typeof each === "string" ? [each] : typeof (each as { file?: unknown } | undefined)?.file === "string" ? [(each as { file: string }).file] : []));
  return (
    <>
      {typeof of.recording === "string" && <FilePart id={of.recording} kind="voice" title="" />}
      {photos.slice(0, 6).map((id) => <FilePart key={id} id={id} kind="photo" title="" />)}
      <dl className={styles.details}>
        {Object.entries(of).filter(([key, value]) => !HIDDEN.includes(key) && !["photos", "recording", "picture"].includes(key) && words(value)).map(([key, value]) => (
          <div key={key}><dt>{label(key)}</dt><dd>{words(value)}</dd></div>
        ))}
      </dl>
    </>
  );
}
