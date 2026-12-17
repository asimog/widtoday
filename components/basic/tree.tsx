"use client";

import { useEffect, useMemo, useRef } from "react";
import FamilyTree from "react-family-tree";
import calcTree from "relatives-tree";
import type { Node } from "relatives-tree/lib/types";
import { Face } from "./face";

export type Member = { id: string; name: string; dates: string; parents: string[]; partners: string[] };
const WIDE = 132;
const HIGH = 168;

/** Joins people up from who their parents and partners are, and finds everyone reachable from one of them. */
function joined(people: Member[]) {
  const known = new Map(people.map((each) => [each.id, each]));
  const parentsOf = (each: Member) => each.parents.filter((id) => known.has(id));
  const blood = (ids: string[]) => [...new Set(ids)].map((id) => ({ id, type: "blood" as never }));
  const nodes = people.map((each): Node => {
    const mine = new Set(parentsOf(each));
    const children = people.filter((one) => one.parents.includes(each.id));
    // Two people with a child together stand beside each other, even if nobody said they are partners.
    const beside = children.flatMap((one) => parentsOf(one)).filter((id) => id !== each.id);
    return {
      id: each.id,
      gender: "female" as never,
      parents: blood([...mine]),
      children: blood(children.map((one) => one.id)),
      siblings: blood(people.filter((one) => one.id !== each.id && parentsOf(one).some((id) => mine.has(id))).map((one) => one.id)),
      spouses: [...new Set([...each.partners.filter((id) => known.has(id)), ...beside])].map((id) => ({ id, type: "married" as never })),
    };
  });
  const byId = new Map(nodes.map((each) => [each.id, each]));
  const reach = (from: string) => {
    const seen = new Set([from]);
    const next = [from];
    while (next.length) {
      const node = byId.get(next.pop()!)!;
      for (const { id } of [...node.parents, ...node.children, ...node.siblings, ...node.spouses]) {
        if (seen.has(id)) continue;
        seen.add(id);
        next.push(id);
      }
    }
    return seen;
  };
  let most = new Set<string>();
  const looked = new Set<string>();
  for (const { id } of nodes) {
    if (looked.has(id)) continue;
    const found = reach(id);
    found.forEach((each) => looked.add(each));
    if (found.size > most.size) most = found;
  }
  const inTree = nodes.filter((each) => most.has(each.id));
  // The library draws from one person outwards, and no one start reaches every branch: an aunt and the
  // in-laws never show together. So it begins from whoever shows most, and is drawn again around anyone pressed.
  const from = new Map<string, Set<string>>();
  if (inTree.length > 1) {
    for (const { id } of inTree) {
      try {
        from.set(id, new Set(calcTree(inTree, { rootId: id }).nodes.map((each) => each.id)));
      } catch {
        // This start can't be drawn. Another may be.
      }
    }
  }
  const best = [...from].sort((a, b) => b[1].size - a[1].size)[0]?.[0];
  return { nodes: inTree, from, best };
}

export default function TreeView({ people, chosen, onChoose }: { people: Member[]; chosen: string; onChoose: (id: string) => void }) {
  const shape = JSON.stringify(people.map((each) => [each.id, each.parents, each.partners]));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `shape` is everything the drawing depends on.
  const { nodes, from, best } = useMemo(() => joined(people), [shape]);
  const root = from.has(chosen) ? chosen : best;
  const shows = (root && from.get(root)) || new Set<string>();
  const known = new Map(people.map((each) => [each.id, each]));
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = frame.current;
    if (!box) return;
    const middle = box.querySelector<HTMLElement>('[aria-pressed="true"]')?.parentElement;
    const place = middle && new DOMMatrixReadOnly(getComputedStyle(middle).transform);
    box.scrollLeft = place ? place.m41 + WIDE / 2 - box.clientWidth / 2 : (box.scrollWidth - box.clientWidth) / 2;
    if (place) box.scrollTop = place.m42 + HIGH / 2 - box.clientHeight / 2;
  }, [root, shape]);
  const elsewhere = people.filter((each) => from.has(each.id) && !shows.has(each.id));
  const alone = people.filter((each) => !from.has(each.id));
  const face = (each: Member) => (
    <button type="button" aria-pressed={chosen === each.id} onClick={() => onChoose(each.id)}>
      <Face name={each.name} />
      <strong>{each.name}</strong>
      {each.dates && <small>{each.dates}</small>}
    </button>
  );
  return (
    <div className="wt-tree">
      {root && (
        <div ref={frame} className="wt-tree-frame" tabIndex={0} role="region" aria-label="Family tree">
          <FamilyTree
            nodes={nodes}
            rootId={root}
            width={WIDE}
            height={HIGH}
            className="wt-tree-paper"
            renderNode={(node) => (
              <div key={node.id} className="wt-tree-person" style={{ inlineSize: WIDE, blockSize: HIGH, transform: `translate(${node.left * (WIDE / 2)}px, ${node.top * (HIGH / 2)}px)` }}>
                {face(known.get(node.id)!)}
              </div>
            )}
          />
        </div>
      )}
      {([["On another branch. Press one to see the tree from there", elsewhere], [root ? "Not joined to the tree yet" : "", alone]] as const).map(([words, some]) =>
        some.length > 0 && (
          <div key={words} className="wt-tree-alone">
            {words && <p>{words}</p>}
            {some.map((each) => <div key={each.id} className="wt-tree-person">{face(each)}</div>)}
          </div>
        ),
      )}
    </div>
  );
}
