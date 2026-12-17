"use client";

import { useMemo, useRef, useState } from "react";
import { ChefHat, FileText, Gem, HandCoins, HandHeart, House, KeyRound, Landmark, ReceiptText, RefreshCw, Shield, Umbrella, UserRound, Wrench, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import useMeasure from "react-use-measure";
import { Face } from "@/components/basic/face";
import { Picture as Photo } from "@/components/basic/card";
import { useCalm } from "@/components/kit";
import type { PlanNode } from "@/shared/planning";
import { usePlan } from "./context";
import { sceneOf, type Shown } from "./scene";

const ICONS: Partial<Record<PlanNode["sort"], LucideIcon>> = {
  object: Gem, property: House, account: Landmark, policy: Shield, pension: Umbrella, loan: HandCoins, document_record: FileText, recipe: ChefHat, subscription: RefreshCw, key: KeyRound, home_system: Wrench, duty: HandHeart, bill: ReceiptText, outside: UserRound,
};
export function Sign({ node }: { node: Pick<Shown, "name" | "sort" | "icon" | "photo"> }) {
  if (node.sort === "person" || node.sort === "child") return <Face name={node.name} age={node.sort === "child" ? "child" : "adult"} />;
  if (node.photo) return <span className="plan-photo"><Photo file={node.photo} alt="" /></span>;
  const Icon = node.sort === "home" ? House : (ICONS[node.icon] ?? HandHeart);
  return <i aria-hidden data-sort={node.icon}><Icon /></i>;
}

/** How far a finger may be from something and still drop onto it. */
const NEAR = 52;
/** Room above the highest circle, and below the lowest for what is said under it. */
const [ABOVE, BELOW] = [38, 98];
const RAISED = (ABOVE - BELOW) / 2;
/** What can be picked up and put on somebody, or the other way round. */
const canMove = (each: Shown) => each.sort !== "group" && each.sort !== "home" && !each.id.startsWith("item:");

/**
 * One living picture. Whatever is being looked at stands in the middle, with everything joined to it
 * around it. Press anything and it moves to the middle. Drop one thing on another and they are joined.
 */
export function Picture() {
  const plan = usePlan();
  const calm = useCalm();
  const [box, { width, height }] = useMeasure();
  const dragged = useRef(false);
  const [over, setOver] = useState<string | null>(null);
  const [lifted, setLifted] = useState<string | null>(null);
  const scene = useMemo(() => (plan ? sceneOf(plan) : null), [plan]);
  if (!plan || !scene) return null;
  const { middle, around } = scene;

  const spot = (index: number) => {
    const turn = -Math.PI / 2 + (index / Math.max(around.length, 1)) * Math.PI * 2 + (around.length === 2 ? Math.PI / 2 : 0);
    // A little squarer than a circle, so the corners are used and the words under each have room.
    const square = (value: number) => Math.sign(value) * Math.abs(value) ** 0.8;
    return { x: square(Math.cos(turn)) * Math.max(0, Math.min(width / 2 - 46, 330)), y: RAISED + square(Math.sin(turn)) * Math.max(0, (height - ABOVE - BELOW) / 2) };
  };
  const nearest = (point: { x: number; y: number }, not: string) => {
    const found = [...document.querySelectorAll<HTMLElement>(".plan-picture [data-node]")].filter((each) => each.dataset.node !== not).map((element) => {
      const edge = element.getBoundingClientRect();
      return { id: element.dataset.node!, far: Math.hypot(edge.left + edge.width / 2 - (point.x - scrollX), edge.top + 30 - (point.y - scrollY)) };
    }).sort((a, b) => a.far - b.far)[0];
    return found && found.far < NEAR ? found.id : null;
  };
  const move = calm ? { duration: 0 } : { type: "spring" as const, stiffness: 210, damping: 26 };

  const one = (each: Shown, at: { x: number; y: number }, isMiddle = false) => (
    <motion.div key={each.id} className="plan-node" data-middle={isMiddle || undefined} data-line={each.line} data-over={over === each.id || undefined} initial={calm ? false : { x: 0, y: 0, scale: 0.4, opacity: 0 }} animate={{ ...at, scale: 1, opacity: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={move} style={{ zIndex: lifted === each.id ? 5 : undefined }}>
      <motion.button
        type="button" data-node={each.id} drag={canMove(each)} dragSnapToOrigin dragMomentum={false} dragElastic={1} whileDrag={{ scale: 1.12 }}
        aria-label={[each.name, each.under].filter(Boolean).join(", ")} aria-current={isMiddle || undefined}
        onDragStart={() => { dragged.current = true; setLifted(each.id); }}
        onDrag={(_, { point }) => setOver(nearest(point, each.id))}
        onDragEnd={(_, { point }) => {
          const target = nearest(point, each.id);
          setOver(null);
          setLifted(null);
          // The press that ends a drag isn't a press.
          setTimeout(() => void (dragged.current = false), 60);
          if (target && !/^(home|sort:|set:|rest:|covered|item:)/.test(target)) plan.join(each.id, target);
        }}
        onClick={() => !dragged.current && !isMiddle && plan.goTo(each.id)}
      >
        <Sign node={each} />
        <b>{each.name}</b>
        {each.under && <small>{each.under}</small>}
      </motion.button>
    </motion.div>
  );
  return (
    <div className="plan-picture" ref={box} role="group" aria-label={`${middle.name}, and what is joined to it`}>
      {width > 0 && (
        <>
          <svg aria-hidden viewBox={`${-width / 2} ${-height / 2} ${width} ${height}`} key={`${middle.id}${plan.look ? plan.stage : ""}`}>
            {around.map((each, index) => {
              const { x, y } = spot(index);
              return <line key={each.id} data-line={each.line} x1={0} y1={RAISED} x2={x} y2={y} />;
            })}
          </svg>
          <AnimatePresence initial={false}>{[one(middle, { x: 0, y: RAISED }, true), ...around.map((each, index) => one(each, spot(index)))]}</AnimatePresence>
        </>
      )}
    </div>
  );
}
