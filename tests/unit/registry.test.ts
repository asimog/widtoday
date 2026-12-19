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

  it("takes free tone, accent and icon words, and still knows the named ones", () => {
    for (const id of screens) {
      for (const [name, def] of Object.entries(specs[id].schema.$defs ?? {})) {
        const tone = (def as { properties?: { tone?: { type?: string } } }).properties?.tone;
        if (tone) expect(tone.type, `${id} ${name}`).toBe("string");
      }
    }
    const card = specs.module.schema.$defs!.Card as { properties: { accent: { type?: string }; tone: { type?: string }; icon?: unknown } };
    // Anything the model writes is accepted and falls back to a plain colour, so a screen is never
    // rejected over a word like "food" or "Story".
    expect(card.properties.accent.type).toBe("string");
    expect(card.properties.tone.type).toBe("string");
    const heading = specs.module.schema.$defs!.Heading as { properties: { icon: { type?: string } } };
    expect(heading.properties.icon.type).toBe("string");
    // The names still exist, for the prompt and the colours.
    expect(ACCENTS).toContain("food");
    expect(ICON_NAMES).toContain("food");
    expect(TONES).toEqual(["normal", "good", "bad"]);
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

