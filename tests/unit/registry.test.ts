import { describe, expect, it } from "vitest";
import { offeredFor } from "@/agent/prompt";
import { libraryFor } from "@/agent/prompt/library";
import { features } from "@/config/features";
import { CAPABILITIES, entryOf, REGISTRY } from "@/components/registry";
import { ACCENTS, ICON_NAMES, TONES } from "@/components/tokens";
import { specs } from "@/server/programs/libraries";
import { LIFE_IDS } from "@/shared/life";

/*
 * One registry decides what is offered, what a Card may hold and what a new program may not use.
 * These hold that every library agrees with it.
 */

const everyDomain = new Set(features.map((feature) => feature.id));
const screens = ["module", ...LIFE_IDS] as const;

describe("the registry", () => {
  it.each(screens)("has an entry for every component the %s library registers", (id) => {
    const spec = specs[id];
    const missing = Object.keys(spec.components).filter((name) => !entryOf(name, spec.root));
    expect(missing).toEqual([]);
  });

  it("gives every capability at least one component, and every capability component a capability", () => {
    for (const capability of CAPABILITIES) expect(Object.values(REGISTRY).some((entry) => entry.capability === capability), capability).toBe(true);
    for (const [name, entry] of Object.entries(REGISTRY)) if (entry.tier === "capability") expect(entry.capability, name).toBeTruthy();
  });

  it("names only real props in lists that go together", () => {
    for (const [name, entry] of Object.entries(REGISTRY)) {
      const props = Object.keys(specs.module.schema.$defs?.[name]?.properties ?? {});
      for (const together of entry.pairs ?? []) for (const prop of together) expect(props, `${name}.${prop}`).toContain(prop);
    }
  });

  it("defines tone, accent and icon names once, and every library uses those", () => {
    for (const id of screens) {
      for (const [name, def] of Object.entries(specs[id].schema.$defs ?? {})) {
        const tone = (def as { properties?: { tone?: { enum?: string[] } } }).properties?.tone?.enum;
        if (tone) expect(tone, `${id} ${name}`).toEqual([...TONES]);
      }
    }
    const card = specs.module.schema.$defs!.Card as { properties: { accent: { enum: string[] } } };
    expect(card.properties.accent.enum).toEqual([...ACCENTS]);
    const heading = specs.module.schema.$defs!.Heading as { properties: { icon: { enum: string[] } } };
    expect(heading.properties.icon.enum).toEqual([...ICON_NAMES]);
  });
});

describe("what the AI is offered", () => {
  it("gives a request the core and only its domains' capabilities", () => {
    const lists = Object.keys(libraryFor(specs.module, new Set(["lists"])).components);
    expect(lists).toEqual(expect.arrayContaining(["Card", "Heading", "Facts", "Amount", "Button", "CheckItem", "Item"]));
    expect(lists).not.toEqual(expect.arrayContaining(["LineChart"]));
    const money = Object.keys(libraryFor(specs.module, new Set(["expenses"])).components);
    expect(money).toEqual(expect.arrayContaining(["BarChart", "PartsChart", "MoneyRow"]));
  });

  it("names a Card, not `any`, in what a Row or a Stack may hold", () => {
    for (const id of screens) {
      const offer = offeredFor(id, everyDomain);
      for (const holder of ["Row", "Stack"]) {
        expect(offer.components[holder]!.signature, `${id} ${holder}`).not.toMatch(/\bany\b/);
        expect(offer.components[holder]!.signature, `${id} ${holder}`).toMatch(/\| Card\)\[\]/);
      }
    }
  });
});

