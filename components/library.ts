"use client";

import { createLibrary, defineAction, defineFunction } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { basicComponents, basicGroups } from "./basic/components";

const moneyIn = (currency: string | undefined) =>
  defineFunction({
    name: "Money",
    description: "An amount of money, written in the household's currency.",
    params: z.object({ amount: z.number() }),
    returns: z.string(),
    fn: ({ amount }) =>
      new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en", {
        ...(currency ? { style: "currency" as const, currency } : {}),
        minimumFractionDigits: 0,
        maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
      }).format(amount),
  });

const openModule = defineAction({
  name: "OpenModule",
  description: "Open another module this person has, by its id.",
  params: z.object({ module: z.string() }),
});

/** What any screen that loads the family's records can also do. */
export const screenExtras = (currency?: string) => ({ functions: [moneyIn(currency)], actions: [openModule] });

function build(currency?: string) {
  return createLibrary({
    id: "widtoday-module",
    root: "Panel",
    components: basicComponents,
    componentGroups: basicGroups,
    ...screenExtras(currency),
  });
}

const made = new Map<string, ReturnType<typeof build>>();

/** One library for each currency. The Renderer expects the same object every time. */
export function moduleLibrary(currency: string) {
  if (!made.has(currency)) made.set(currency, build(currency));
  return made.get(currency)!;
}

/** What `openui generate` reads. Currency changes no component, so one file serves everyone. */
export const library = build();
