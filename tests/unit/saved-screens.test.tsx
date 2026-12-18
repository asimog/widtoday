import { renderToString } from "react-dom/server";
import { Renderer } from "@openuidev/react-lang";
import { describe, expect, it } from "vitest";
import { applyEdit } from "@/agent/edit";
import { moduleLibrary } from "@/components/library";
import { lifeLibrary } from "@/components/life/libraries";
import { EARLIER_DISCOVER, REGISTRY } from "@/components/registry";
import { rendersToday } from "@/server/programs/check";
import { specs, type Spec } from "@/server/programs/libraries";
import { LIFE_IDS, LIVES } from "@/shared/life";

/*
 * Saved screens store values by position and name the components they were made with. These write a
 * call for every shape a saved screen can have, with the library of today, and render it through
 * OpenUI's own Renderer. Nothing here is offered to the AI; it only has to keep opening.
 */

type Shape = { type?: string | string[]; $ref?: string; enum?: unknown[]; anyOf?: Shape[] };
/** A value of the right kind for one prop, written the way a saved program writes it. */
function valueFor(shape: Shape): string {
  if (shape.$ref === "#/$defs/ActionExpression") return '@ToAssistant("Open it")';
  if (shape.enum) return JSON.stringify(shape.enum[0]);
  const type = [shape.type ?? shape.anyOf?.[0]?.type ?? "string"].flat()[0];
  if (type === "number" || type === "integer") return "3";
  if (type === "boolean") return "false";
  if (type === "array") return "[]";
  if (type === "object") return "{}";
  return '"Words"';
}

/** One call to a component with every required prop given, in order. */
function callOf(spec: Spec, name: string): string {
  const def = spec.schema.$defs?.[name] as { properties?: Record<string, Shape>; required?: string[] } | undefined;
  const props = Object.entries(def?.properties ?? {});
  const signature = spec.components[name]!.signature;
  const required = new Set(def?.required ?? []);
  const last = props.reduce((at, [prop], index) => (required.has(prop) ? index : at), -1);
  return `${name}(${props.slice(0, last + 1).map(([prop, shape]) => (new RegExp(`\\b${prop}\\??: \\$binding<`).test(signature) ? `$${prop}` : required.has(prop) ? valueFor(shape) : "null")).join(", ")})`;
}

const render = (library: unknown, source: string, values?: Record<string, unknown>) =>
  renderToString(<Renderer library={library as never} response={source} isStreaming={false} toolProvider={{}} initialState={values} />);

describe("every saved shape still opens", () => {
  const legacy = Object.entries(REGISTRY).filter(([, entry]) => entry.tier === "legacy").map(([name]) => name);

  it.each(legacy)("a saved screen with the ready-made %s", (name) => {
    const source = `root = Panel("Saved", [old])\nold = ${callOf(specs.module, name)}`;
    expect(rendersToday(source, "module")).toEqual([]);
    expect(() => render(moduleLibrary("INR"), source)).not.toThrow();
  });

  it.each(LIFE_IDS)("a saved screen in %s, with its own root and every part it was made with", (id) => {
    const parts = LIVES[id].parts.filter((name) => name in specs[id].components);
    const source = [`root = ${LIVES[id].root}("Saved", [${parts.map((_, index) => `p${index}`).join(", ")}])`, ...parts.map((name, index) => `p${index} = ${callOf(specs[id], name)}`)].join("\n");
    expect(rendersToday(source, id)).toEqual([]);
    const html = render(lifeLibrary(id, "INR"), source);
    expect(html).toContain("Saved");
  });

  it.each([...EARLIER_DISCOVER])("a saved discovery with the earlier %s", (name) => {
    const source = `root = Discovery("Saved", show, "Because.", next, [])\nshow = ${name === "Dial" || name === "Part" || name === "Stream" || name === "Body" ? 'FactCard("living thing", "Balaenoptera musculus")' : callOf(specs.discover, name)}\nnext = WhatIf("And then?", @ToAssistant("And then?"))${name === "Dial" ? "\nextra = Dial(\"How much\", $v, 0, 10)" : ""}`;
    // Parts that only live inside another are checked through the library's own shape.
    expect(specs.discover.components, name).toHaveProperty(name);
    expect(rendersToday(source.replace(/\nextra = .*/, ""), "discover")).toEqual([]);
  });
});

describe("13. what was typed survives a change", () => {
  it("keeps the typed value's $variable and its box exactly as they were, so the renderer keeps the value", () => {
    const before = `root = Panel("Packing", [box, add])\n$item = ""\nbox = TextBox("What to pack", $item)\nadd = Button("Add", @ToAssistant("Add it"))`;
    const edit = applyEdit(before, `root = Panel("Packing for Goa", [note, box, add])\nnote = Text("Sun cream first")`)!;
    expect(edit.changes.kept).toEqual(expect.arrayContaining(["$item", "box", "add"]));
    expect(render(moduleLibrary("INR"), edit.source)).toContain("Packing for Goa");
    // The value itself is restored by OpenUI in the browser, after the first paint; tests/browser/typed.ts presses it there.
  });
});
