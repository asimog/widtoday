"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DrawnPicture } from "@/components/art/picture";
import { lookFrom } from "@/components/art/doodle/people";
import type { Style } from "@/components/art/doodle/draw";
import type { PlaceName } from "@/components/art/doodle/places";
import type { LibraryId } from "@/shared/experiences";
import type { Role } from "@/shared/programs";
import { offersFor } from "@/shared/suggestions";
import { AGES, CLOTHES, HAIR, type Look } from "@/shared/looks";
import { seeded } from "@/shared/seed";
import type { Cover, Theme } from "@/shared/stories";
import { AppSheet } from "@/app/shell/AppSheet";
import { appAction } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import { CATEGORIES } from "@/app/shell/chat/connect";
import { CARD_PICTURES, coverOf } from "@/components/art/covers";
import styles from "@/app/shell/shell.module.css";

type Character = { id: string; name: string; drawn?: Look; version: number };
type Props = {
  stories: { id: string; title: string; kind: "told" | "playable"; theme: Theme; cover: Cover }[];
  made: { id: string; title: string; library: LibraryId }[];
  characters: Character[] | null;
  collection: { id: string; kind: string; name: string }[];
};

const HEADINGS: Record<Role, string> = { child: "What shall we do?", grandparent: "For you and the family", adult: "Ideas for you", owner: "Ideas for your home", owner_delegate: "Ideas for your home" };
const COVER: Record<Theme, Style> = { storybook: "storybook", cinematic: "comic", dream: "ink", retro: "pixel", console: "scratchboard" };

export function Explore({ stories, made, characters, collection }: Props) {
  const { home, openAsk } = useAsk();
  const [editing, setEditing] = useState<Character | "new" | null>(null);
  const mine = offersFor({ role: home.person.role, features: new Set(home.features) });
  return (
    <main className={styles.home}>
      <h1>{HEADINGS[home.person.role]}</h1>
      <div className={styles.cards}>
        {mine.map((card) => (
          <button key={card.name} type="button" onClick={() => openAsk("card" in card ? { card: card.card } : { words: card.words })}>
            <DrawnPicture picture={"card" in card ? CARD_PICTURES[card.card] : { style: "storybook", place: card.picture.place as PlaceName, time: card.picture.time, people: [], layer: "both" }} width={500} />
            <strong>{card.name}</strong>
            <span>{card.about}</span>
          </button>
        ))}
      </div>
      {home.mayMake && (
        <button type="button" className={styles.own_app} onClick={() => openAsk({ newApp: true })}>
          <span aria-hidden>✨</span>
          <span><strong>Make your own app</strong>Pick one subject, and everything in it stays about that</span>
        </button>
      )}
      {!mine.length && <p className={styles.empty}>Nothing is turned on for you here yet. Ask the person who runs your home.</p>}

      {stories.length > 0 && (
        <section aria-labelledby="stories">
          <h2 id="stories">Your bookshelf</h2>
          <p className={styles.quiet}><Link href="/family/storybook">See the Family Storybook</Link>, the shelf everyone shares.</p>
          <ul className={styles.shelf}>
            {stories.map((story) => (
              <li key={story.id}>
                <Link href={`/open/${story.id}`}>
                  <DrawnPicture picture={coverOf(story.id, COVER[story.theme], story.cover)} width={320} />
                  <strong>{story.title}</strong>
                  <span>{story.kind === "playable" ? "You choose" : "Sit back and read"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(made.length > 0 || stories.length > 0) && (
        <section aria-labelledby="made">
          <h2 id="made">Made here</h2>
          <p className={styles.quiet}>Only you see what you made, until you share it.</p>
          <nav className={styles.chips} aria-label="Made here, by kind">{CATEGORIES.map((each) => <Link key={each.name} href={`/made/${encodeURIComponent(each.name)}`}>{each.name}</Link>)}</nav>
          <ul className={styles.list}>
            {made.map((each) => (
              <li key={each.id}><Link href={`/open/${each.id}`}>{each.title}</Link></li>
            ))}
          </ul>
        </section>
      )}

      {characters && (
        <section aria-labelledby="people">
          <h2 id="people">Who&apos;s who in your stories</h2>
          <p className={styles.quiet}>Draw someone once, and they look like that in every story that uses their name.</p>
          <ul className={styles.shelf}>
            {characters.map((each) => (
              <li key={each.id}>
                <button type="button" onClick={() => setEditing(each)}>
                  <Portrait look={each.drawn ?? lookFrom(each.name, seeded)} />
                  <strong>{each.name}</strong>
                </button>
              </li>
            ))}
            <li><button type="button" className={styles.new_one} onClick={() => setEditing("new")}>Draw someone new</button></li>
          </ul>
        </section>
      )}

      {collection.length > 0 && (
        <section aria-labelledby="found">
          <h2 id="found">Your collection</h2>
          <ul className={styles.chips}>{collection.map((each) => <li key={each.id}>{each.name}</li>)}</ul>
        </section>
      )}
      {editing && <CharacterSheet key={editing === "new" ? "new" : editing.id} character={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </main>
  );
}

const Portrait = ({ look }: { look: Look }) => (
  <DrawnPicture picture={{ style: "storybook", place: "park", time: "day", layer: "both", people: [{ look, at: 0.5, pose: "wave", feeling: "happy" }] }} width={360} />
);

const COLOURS: [keyof Pick<Look, "skin" | "hairColour" | "top" | "bottom" | "shoes">, string, string[]][] = [
  ["skin", "Skin", ["#f7d5bb", "#eec2a0", "#dba57c", "#c48a60", "#a06a44", "#7a4c31"]],
  ["hairColour", "Hair colour", ["#2b2024", "#4a3026", "#7b4630", "#a8693a", "#d9a44e", "#d9d6d2"]],
  ["top", "Top", ["#e8604c", "#f2b134", "#2f9e8f", "#4a6fd8", "#8a5cd1", "#e57ba0", "#5aa84f", "#f7f0e2"]],
  ["bottom", "Trousers or skirt", ["#33406f", "#6a4b3a", "#4d6b57", "#7a3f55", "#8c8fa3"]],
  ["shoes", "Shoes", ["#5a4636", "#f2efe8", "#4ea79d", "#b54a3c"]],
];
const SHAPES: [keyof Pick<Look, "age" | "hair" | "clothes">, string, readonly string[]][] = [["age", "Age", AGES], ["hair", "Hair", HAIR], ["clothes", "Clothes", CLOTHES]];

/** Draws someone by choosing. What is on the paper changes as they choose. */
function CharacterSheet({ character, onClose }: { character: Character | null; onClose: () => void }) {
  const router = useRouter();
  const { say } = useAsk();
  const [name, setName] = useState(character?.name ?? "");
  const [look, setLook] = useState<Look>(() => character?.drawn ?? lookFrom(character?.name ?? "someone new", seeded, "child"));
  const save = async () => {
    const done = character
      ? await appAction("change_creation", { kind: "character", id: character.id, name, details: { drawn: look } }, { [character.id]: character.version })
      : await appAction("make_creation", { kind: "character", name, details: { drawn: look }, share_with: [{ person: "everyone", can: "see" }] });
    if (!done.ok) return say(done.message);
    onClose();
    router.refresh();
  };
  return (
    <AppSheet opened onClose={onClose}>
      <form onSubmit={(event) => (event.preventDefault(), void save())}>
        <h2>{character ? character.name : "Draw someone"}</h2>
        <Portrait look={look} />
        <label className={styles.field}>Their name<input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
        {SHAPES.map(([key, label, options]) => (
          <div key={key} className={styles.chips} role="radiogroup" aria-label={label}>
            {options.map((option) => <button key={option} type="button" role="radio" aria-checked={look[key] === option} onClick={() => setLook({ ...look, [key]: option })}>{option}</button>)}
          </div>
        ))}
        {COLOURS.map(([key, label, options]) => (
          <div key={key} className={styles.colours} role="radiogroup" aria-label={label}>
            <span>{label}</span>
            {options.map((option, index) => <button key={option} type="button" role="radio" aria-checked={look[key] === option} aria-label={`${label} ${index + 1}`} style={{ background: option }} onClick={() => setLook({ ...look, [key]: option })} />)}
          </div>
        ))}
        <label className={styles.tick}><input type="checkbox" checked={look.glasses} onChange={(event) => setLook({ ...look, glasses: event.target.checked })} /> Glasses</label>
        <div className={styles.buttons}>
          <button type="button" className="wt-button" data-style="quiet" onClick={onClose}>Not now</button>
          <button type="submit" className="wt-button">Keep them</button>
        </div>
      </form>
    </AppSheet>
  );
}
