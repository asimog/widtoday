"use client";

import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { DrawnPicture } from "@/components/art/picture";
import type { PlaceName } from "@/components/art/doodle/places";
import { allParts } from "@/components/basic/components";
import { arranging } from "@/components/basic/layout";
import { keyed, shown } from "@/components/kit";
import { screenExtras } from "@/components/library";
import { LIVES, partsOf, type Life, type LifeId } from "@/shared/life";

/** Builds one side of family life from the catalogue: its own root and look, and only the parts that belong there. */
function build(id: LifeId, currency?: string) {
  const life: Life = LIVES[id];
  const wanted = new Set(partsOf(id));
  const leaves = allParts.filter((each) => wanted.has(each.name));
  const missing = [...wanted].filter((name) => !leaves.some((each) => each.name === name));
  if (missing.length) throw new Error(`${life.root} names parts that aren't in the catalogue: ${missing.join(", ")}`);
  const { Row, Stack, Card, Section, Tab, Tabs } = arranging(leaves);
  const inside = [...leaves, Card, Stack, Row, Section, Tabs];
  const Root = defineComponent({
    name: life.root,
    description: `${life.about}. Always and only the root.`,
    props: z.object({ title: z.string(), children: z.array(z.union(inside.map((each) => each.ref) as never)) }),
    component: ({ props, renderNode }) => (
      <section className="wt-panel wt-life" data-life={id} style={{ "--life": life.colour } as React.CSSProperties}>
        <header>
          <DrawnPicture picture={{ style: "storybook", place: life.picture.place as PlaceName, time: life.picture.time, people: [], layer: "both" }} width={700} />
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
      { name: life.root, components: [life.root, ...life.parts], notes: [`- ${life.note}`, "- Compose first: a Card with a Heading and only the pieces this subject needs, or a ready-made card when it fits exactly. Make one for each record with @Each. Pass names, such as row.done_by_name, never ids."] },
      { name: "Plain parts", components: [...partsOf(id).filter((name) => !life.parts.includes(name)), "Card", "Row", "Stack", "Section", "Tabs", "Tab"], notes: ["- Everything has to read well on a phone. Empty says what belongs here when there is nothing yet.", "- A Card holds pieces, Rows and Stacks. Never put a Card inside another Card."] },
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
