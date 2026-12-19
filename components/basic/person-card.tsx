"use client";

import { action, defineComponent } from "@openuidev/react-lang";
import { motion } from "motion/react";
import { z } from "zod/v4";
import { listOf, shown, useCalm, usePress } from "@/components/kit";
import { Face } from "./face";
import { isFile } from "./bits";
import { Facts } from "./pieces";

/*
 * One person, as a card. It replaces the hand-built Card([Heading, Facts]) the AI used to write for
 * someone in the family: a face, their name, what they are to the home, a few facts and tags.
 * With an action and no button, the whole card is the one place to press. Saved screens store props
 * by position, so any new prop goes at the end.
 */

const fact = z.object({
  label: z.string().max(80),
  value: z.union([z.string().max(240), z.number()]),
});

export const PersonCard = defineComponent({
  name: "PersonCard",
  description:
    "One person in the family as a card: their name, what they are to the home in words, a face or their photo, and a few facts and tags. Give an action to make the whole card open; it is one place to press.",
  props: z.object({
    name: z.string().describe("their name, as the family says it"),
    role: z.string().max(80).optional().describe("what they are to the home, in words, such as Partner, Child or Nani"),
    action: action().optional().describe("opens the person. The whole card is the one place to press"),
    under: z.string().max(160).optional().describe("one quiet line under the name, such as where they live or what they are known for"),
    photo: z.string().optional().describe("a photo's file id. Left out, their drawn face is shown"),
    facts: z.array(fact).max(8).optional().describe("facts about them, each a label and a value, such as Birthday: 4 May"),
    tags: z.array(z.string().max(40)).max(6).optional().describe("a few short words about them, such as Owner or Gardener"),
    compact: z.union([z.boolean(), z.enum(["true", "false"])]).optional().describe("true for a smaller card, for long lists of them"),
  }),
  component: function PersonCardView({ props }) {
    const name = shown(props.name).trim();
    const { press, busy } = usePress(name, props.action);
    const calm = useCalm();
    if (!name) return null;
    const role = shown(props.role).trim();
    const under = shown(props.under).trim();
    const photo = shown(props.photo);
    const opens = Boolean(props.action);
    const compact = props.compact === true || props.compact === "true";
    // Anything a program writes is shown as it is; a word the family did not expect is still fine.
    const facts = (Array.isArray(props.facts) ? props.facts : []).flatMap((each) => {
      const label = shown(each?.label).trim();
      const value = typeof each?.value === "number" ? each.value : shown(each?.value).trim();
      return label && (typeof value === "number" || value !== "") ? [{ label, value }] : [];
    });
    const tags = listOf(props.tags).map(shown).map((tag) => tag.trim()).filter(Boolean);
    return (
      <motion.article
        className="wt-card wt-piece-card wt-person-card"
        data-kind="person"
        data-opens={opens || undefined}
        data-compact={compact || undefined}
        // Arrives gently, unless the person asked for less movement.
        initial={calm ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
      >
        <header className="wt-heading wt-person-head">
          {isFile(photo) ? (
            // eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy.
            <span className="wt-face"><img src={`/api/files/${photo}?preview`} alt="" /></span>
          ) : (
            <Face name={name} />
          )}
          <div>
            <strong>{name}</strong>
            {role && <small>{role}</small>}
          </div>
        </header>
        {under && <p className="wt-text">{under}</p>}
        {facts.length > 0 && (
          <Facts.component
            props={{ labels: facts.map((each) => each.label), values: facts.map((each) => each.value) }}
            renderNode={() => null}
          />
        )}
        {tags.length > 0 && (
          <p className="wt-person-tags">
            {tags.map((tag) => <span key={tag} className="wt-badge">{tag}</span>)}
          </p>
        )}
        {opens && <button type="button" className="wt-card-open" aria-label={`Open ${name}`} aria-busy={busy} onClick={() => void press()} />}
      </motion.article>
    );
  },
});
