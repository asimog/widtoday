"use client";

import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { EmojiArt } from "@/components/art/emoji";
import { allParts, basicGroups } from "@/components/basic/components";
import { arranging } from "@/components/basic/layout";
import { keyed, shown } from "@/components/kit";
import { screenExtras } from "@/components/library";
import { LIVES, partsOf, type Life, type LifeId } from "@/shared/life";

/** What each side of family life shows at its top, so it is known at a glance. */
const LOOK: Record<LifeId, string[]> = {
  house: ["🏠", "🔑", "🔧"], rota: ["🧹", "🤝", "📅"], money: ["💰", "🧾", "🐷"], shelf: ["💎", "🗝️", "📜"],
  longstory: ["📖", "🕰️", "✍️"], recipes: ["🍲", "👩‍🍳", "🌶️"], year: ["🎉", "🪔", "🎂"], digital: ["💻", "🔐", "📱"],
  letters: ["✉️", "💌", "🖋️"], familytree: ["🌳", "👪", "🧬"], school: ["🎒", "🚌", "📚"], pet: ["🐶", "🦴", "🐾"],
  council: ["🗳️", "💬", "🤝"], skills: ["🧑‍🏫", "🔨", "🎸"], borrow: ["📦", "🔁", "🤲"], gifts: ["🎁", "🎀", "🤫"],
};

/** Builds one side of family life: its own root, picture and colour, the core, its capabilities, and what its saved screens were made with. */
function build(id: LifeId, currency?: string) {
  const life: Life = LIVES[id];
  const wanted = new Set(partsOf(id));
  const leaves = allParts.filter((each) => wanted.has(each.name));
  const missing = [...wanted].filter((name) => !leaves.some((each) => each.name === name));
  if (missing.length) throw new Error(`${life.root} names parts that aren't in the catalogue: ${missing.join(", ")}`);
  const { Row, Stack, Card, Section, Tab, Tabs, Tiles } = arranging(leaves);
  const inside = [...leaves, Card, Stack, Row, Section, Tabs, Tiles];
  const Root = defineComponent({
    name: life.root,
    description: `${life.about}. Always and only the root.`,
    props: z.object({ title: z.string(), children: z.array(z.union(inside.map((each) => each.ref) as never)) }),
    component: ({ props, renderNode }) => (
      <section className="wt-panel wt-life" data-life={id} style={{ "--life": life.colour } as React.CSSProperties}>
        <header>
          <EmojiArt emoji={LOOK[id]} colour={life.colour} className="wt-banner" />
          <h2>{shown(props.title)}</h2>
        </header>
        {keyed(props.children, renderNode)}
      </section>
    ),
  });
  return createLibrary({
    id: `widtoday-${id}`,
    root: life.root,
    components: [Root, ...inside, Tab],
    componentGroups: [
      { name: life.root, components: [life.root], notes: [`- ${life.note}`, "- Compose every card from pieces: a Card with a Heading and only the pieces this subject needs. Make one for each record with @Each, and fill it from the row. Pass names, such as row.done_by_name, never ids."] },
      // The same groups as the everyday library, holding only what this side of life has.
      ...basicGroups.map((group) => ({ ...group, components: group.components.filter((name) => name !== "Panel" && (wanted.has(name) || ["Card", "Row", "Stack", "Section", "Tabs", "Tab", "Tiles"].includes(name))) })).filter((group) => group.components.length),
    ],
    ...screenExtras(currency),
  });
}
const made = new Map<string, ReturnType<typeof build>>();
/** One for each currency. The Renderer expects the same object every time. */
export function lifeLibrary(id: LifeId, currency = "") {
  const key = `${id} ${currency}`;
  if (!made.has(key)) made.set(key, build(id, currency || undefined));
  return made.get(key)!;
}
