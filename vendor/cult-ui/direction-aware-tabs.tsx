"use client";

/*
 * From cult-ui (MIT, see LICENSE), changed for WidToday: real tabs for a keyboard and a screen reader,
 * our own colours through class names, and a plain fade for people who asked for less movement.
 */
import { useId, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";
import useMeasure from "react-use-measure";

export function DirectionAwareTabs({ tabs, className }: { tabs: { label: string; content: ReactNode }[]; className?: string }) {
  const id = useId();
  const [active, setActive] = useState(0);
  const [direction, setDirection] = useState(0);
  const [ref, bounds] = useMeasure();
  const calm = useReducedMotion();
  const list = useRef<HTMLDivElement>(null);
  const at = Math.min(active, tabs.length - 1);
  const go = (next: number) => {
    if (next === at || next < 0 || next >= tabs.length) return;
    setDirection(next > at ? 1 : -1);
    setActive(next);
    (list.current?.children[next] as HTMLElement | undefined)?.focus();
  };
  const away = calm ? 0 : 300;
  return (
    <div className={className}>
      <div ref={list} role="tablist">
        {tabs.map((tab, index) => (
          <button
            key={index} id={`${id}-${index}`} type="button" role="tab" aria-selected={index === at} aria-controls={`${id}-panel`} tabIndex={index === at ? 0 : -1}
            onClick={() => go(index)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") go(at + 1);
              if (event.key === "ArrowLeft") go(at - 1);
            }}
          >
            {index === at && <motion.span layoutId={`${id}-bubble`} data-bubble transition={{ type: "spring", bounce: 0.19, duration: calm ? 0 : 0.4 }} />}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>
      <MotionConfig transition={{ duration: 0.4, type: "spring", bounce: 0.2 }}>
        <motion.div data-window initial={false} animate={{ height: bounds.height || "auto" }}>
          <div ref={ref}>
            <AnimatePresence custom={direction} mode="popLayout" initial={false}>
              <motion.div
                key={at} id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${at}`} custom={direction}
                variants={{ from: (to: number) => ({ x: away * to, opacity: 0 }), here: { x: 0, opacity: 1 }, gone: (to: number) => ({ x: -away * to, opacity: 0 }) }}
                initial="from" animate="here" exit="gone"
              >
                {tabs[at]?.content}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </MotionConfig>
    </div>
  );
}
