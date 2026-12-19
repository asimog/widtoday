import { ACTION_STEPS, createParser, parseExpression, split, tokenize, type ASTNode } from "@openuidev/lang-core";
import { drawsCard, presses, REGISTRY } from "@/components/registry";
import { isScreen, type LibraryId } from "@/shared/experiences";
import type { Tool } from "@/shared/tools";
import { specs, versionOf } from "./libraries";

/** Only `checkModule` can make one, so a program that fails its checks can't be saved. */
export type CheckedProgram = string & { readonly __checked: true };

export type Problem = {
  /** `language`: OpenUI found it. `ours`: the language is fine, but the screen wouldn't work or isn't allowed. */
  from: "language" | "ours";
  code: string;
  message: string;
  statement?: string;
};

export type CheckWith = {
  tools: Tool[];
  /** True if this person may use the thing with this id. */
  mayUse: (id: string) => Promise<boolean>;
  /** The fields a tracker records, for the trackers this person may use. */
  trackerFields: Map<string, string[]>;
  /** Words that belong to features this person must not know about. */
  hiddenWords: string[];
  /** The components this request was offered. Left out for a screen that was written earlier. */
  allowed?: ReadonlySet<string>;
  /** The blocked subjects found in some words, for a child. */
  blocked?: (text: string) => string[];
};

export const librarySpec = specs.module;
export const libraryVersion = versionOf("module");

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Comp = Extract<ASTNode, { k: "Comp" }>;
export type Statement = { name: string; node: ASTNode; text: string };

/** The statements of a program, each with its exact text. */
export function statementsOf(source: string): Statement[] {
  const found = new Map<string, Statement>();
  for (const { id, tokens, start = 0, end = source.length } of split(tokenize(source))) {
    found.set(id, { name: id, node: parseExpression(tokens), text: source.slice(start, end).trim() });
  }
  return [...found.values()];
}

function partsOf(node: ASTNode): ASTNode[] {
  switch (node.k) {
    case "Comp":
      return node.args;
    case "Arr":
      return node.els;
    case "Obj":
      return node.entries.map(([, value]) => value);
    case "BinOp":
      return [node.left, node.right];
    case "UnaryOp":
      return [node.operand];
    case "Ternary":
      return [node.cond, node.then, node.else];
    case "Member":
      return [node.obj];
    case "Index":
      return [node.obj, node.index];
    case "Assign":
      return [node.value];
    default:
      return [];
  }
}

function everyNode(node: ASTNode, components: Set<string>, visit: (node: ASTNode, inside: Comp | null) => void, inside: Comp | null = null) {
  visit(node, inside);
  const within = node.k === "Comp" && components.has(node.name) ? node : inside;
  for (const part of partsOf(node)) everyNode(part, components, visit, within);
}

const isCall = (node: ASTNode, name: string): node is Comp => node.k === "Comp" && node.name === name;

/** The value as written, or undefined when it is only known while the screen runs. */
function written(node: ASTNode | undefined): unknown {
  if (node?.k === "Str" || node?.k === "Num" || node?.k === "Bool") return node.v;
  if (node?.k === "Null") return null;
  return undefined;
}

type Prop = { name: string; required: boolean; type: string[]; words?: unknown[]; action: boolean; joined: boolean; contract: Contract };
/** Limits from a component's own contract. OpenUI writes them down and then ignores them, so they are kept here. */
type Contract = { minItems?: number; maxItems?: number; minLength?: number; maxLength?: number; minimum?: number; maximum?: number };

/** Everything about one library that checking needs, worked out once. */
function readLibrary(id: LibraryId) {
  const spec = specs[id];
  const names = Object.keys(spec.components);
  const components = new Set(names);
  /** What each component accepts, in order, read from the same generated file the prompt uses. */
  const propsOf = new Map(
    Object.entries(spec.components).map(([name, { signature }]) => {
      const schema = spec.schema.$defs?.[name];
      const required = new Set(schema?.required ?? []);
      return [
        name,
        Object.entries(schema?.properties ?? {}).map(([prop, given]): Prop => {
          const shape = given as { type?: string | string[]; enum?: unknown[]; $ref?: string } & Contract;
          return {
            name: prop,
            required: required.has(prop),
            type: [shape.type ?? []].flat(),
            words: shape.enum,
            action: shape.$ref === "#/$defs/ActionExpression",
            contract: shape,
            joined: new RegExp(`\\b${prop}\\??: \\$binding<`).test(signature),
          };
        }),
      ];
    }),
  );
  /** What each component can hold. OpenUI doesn't check this, and shows nothing where it is wrong. */
  const holds = new Map(
    names.map((name) => {
      const text = JSON.stringify(spec.schema.$defs?.[name]?.properties ?? {});
      return [name, new Set([...text.matchAll(/#\/\$defs\/(\w+)/g)].map((found) => found[1]!).filter((each) => components.has(each)))];
    }),
  );
  return {
    parser: createParser(spec.schema, spec.root),
    root: spec.root!,
    components,
    propsOf,
    holds,
    actions: new Set(["Action", ...Object.keys(ACTION_STEPS), ...Object.keys(spec.actions ?? {})]),
  };
}
type Library = ReturnType<typeof readLibrary>;
const libraries = new Map<LibraryId, Library>();
function libraryOf(id: LibraryId): Library {
  if (!libraries.has(id)) libraries.set(id, readLibrary(id));
  return libraries.get(id)!;
}

/**
 * OpenUI checks plain component calls, but not those inside a condition, a repeat or a function.
 * A fault there shows as a blank space, so this checks every call wherever it is.
 */
function wrongValues(call: Comp, byName: Map<string, ASTNode>, { propsOf, actions }: Library): string[] {
  const props = propsOf.get(call.name) ?? [];
  const wrong: string[] = [];
  if (call.args.length > props.length) {
    // OpenUI drops values past the signature. Empty trailing values are exactly that: harmless.
    // A real value after the end is still a mistake worth asking about.
    const extras = call.args.slice(props.length);
    if (extras.some((each) => each.k !== "Null")) wrong.push(`${call.name} takes ${props.length} values, not ${call.args.length}.`);
  }

  /** Everything a value could turn out to be, following conditions and names. */
  const couldBe = (node: ASTNode, depth = 0): ASTNode[] => {
    if (node.k === "Ternary") return [...couldBe(node.then, depth + 1), ...couldBe(node.else, depth + 1)];
    const named = node.k === "Ref" && depth < 20 ? byName.get(node.n) : undefined;
    return named ? couldBe(named, depth + 1) : [node];
  };

  for (const [index, prop] of props.entries()) {
    const node = call.args[index];
    if (!node || node.k === "Null") {
      if (prop.required) wrong.push(`${call.name} needs "${prop.name}".`);
      continue;
    }
    if (prop.joined) {
      if (node.k !== "StateRef") wrong.push(`${call.name}'s "${prop.name}" must be a $variable.`);
      continue;
    }
    for (const value of couldBe(node)) {
      if (value.k === "Null") continue;
      if (prop.action) {
        if (value.k !== "Comp" || !actions.has(value.name)) wrong.push(`${call.name}'s "${prop.name}" must be an action.`);
        continue;
      }
      const { minItems = 0, maxItems = Infinity, maxLength = Infinity, minimum = -Infinity, maximum = Infinity } = prop.contract;
      // A list is only counted when every one in it is written out. One made from records has as many as there are.
      if (value.k === "Arr" && value.els.every((each) => !couldBe(each).some((one) => one.k === "Comp" && one.name === "Each"))) {
        if (value.els.length > maxItems) wrong.push(`${call.name}'s "${prop.name}" can have at most ${maxItems}, not ${value.els.length}.`);
        if (value.els.length < minItems) wrong.push(`${call.name}'s "${prop.name}" needs at least ${minItems}.`);
      }
      const fixed = written(value);
      if (fixed === undefined) continue;
      if (typeof fixed === "string" && fixed.length > maxLength) wrong.push(`${call.name}'s "${prop.name}" can have at most ${maxLength} letters.`);
      if (typeof fixed === "number" && (fixed < minimum || fixed > maximum)) wrong.push(`${call.name}'s "${prop.name}" must be from ${minimum} to ${maximum}.`);
      if (prop.words ? !prop.words.includes(fixed) : prop.type.length && !prop.type.includes(typeof fixed)) {
        wrong.push(`${JSON.stringify(fixed)} can't be ${call.name}'s "${prop.name}"${prop.words ? `. It can be: ${prop.words.join(", ")}` : ""}.`);
      }
    }
  }
  return wrong;
}

/** Words the AI uses for the ones a drawing knows. Anything else becomes the quiet choice for that place. */
const ALIKE: Record<string, string> = {
  joyful: "happy", excited: "happy", proud: "happy", delighted: "happy", laughing: "happy", scared: "worried", afraid: "worried", nervous: "worried", anxious: "worried",
  angry: "cross", annoyed: "cross", curious: "calm", thoughtful: "calm", think: "calm", thinking: "calm", sleepy: "calm", asleep: "calm", brave: "calm", shocked: "surprised", amazed: "surprised", lonely: "sad", tired: "sad",
  sit: "crouch", sitting: "crouch", kneel: "crouch", run: "walk", running: "walk", point: "reach", hold: "reach", hug: "reach", jump: "cheer", dance: "cheer", celebrate: "cheer", look: "stand", sleep: "crouch",
  grandparent: "elder", old: "elder", baby: "child", kid: "child", teenager: "teen", noon: "day", afternoon: "day", midnight: "night", dusk: "evening", sunset: "evening", dawn: "morning", sunrise: "morning",
  house: "living room", home: "living room", attic: "bedroom", hallway: "living room", hall: "living room", bathroom: "bedroom", office: "library", school: "classroom", town: "street", city: "street", village: "street",
  jungle: "forest", woods: "forest", meadow: "park", field: "farm", lake: "river", ocean: "sea", island: "beach", planet: "space", moon: "space", sky: "sky", shed: "farm", station: "train", tunnel: "cave", big: "large", tiny: "small", floor: "ground", steel: "metal", iron: "metal", hair: "wool", cloth: "wool", cotton: "wool", leather: "rubber", rock: "stone", concrete: "stone", cardboard: "paper", cork: "wood", cushion: "foam", hay: "grass", plant: "grass", marble: "stone", gold: "metal", aluminum: "aluminium", steam: "water", milk: "water", blood: "water", tea: "water", lava: "stone", magma: "stone", fabric: "wool", curtain: "wool", center: "middle", centre: "middle",
};
const QUIET: Record<string, string> = { feeling: "calm", pose: "stand", faces: "us", size: "medium", where: "ground", time: "day", spot: "middle", arrives: "fade" };

/**
 * Puts right a word that isn't one of the few a drawing accepts, such as "scared" for a feeling. It
 * never touches what the story says, and a place it doesn't know is left to be asked for again.
 */
export function mendWords(source: string, id: LibraryId): string {
  const { parser, propsOf } = libraryOf(id);
  let mended = source;
  for (const error of parser.parse(source).meta.errors) {
    const prop = error.path?.replace(/^\//, "");
    const given = /but got "([^"]*)"$/.exec(error.message)?.[1];
    const props = propsOf.get(error.component ?? "") ?? [];
    const words = props.find((each) => each.name === prop)?.words;
    if (!given || !prop || !words || !error.statementId) continue;
    const alike = ALIKE[given.toLowerCase()];
    const right = words.includes(given.toLowerCase()) ? given.toLowerCase() : alike && words.includes(alike) ? alike : QUIET[prop];
    const statement = right && statementsOf(mended).find((each) => each.name === error.statementId);
    // Only in its own place, so a name that is the same word is left alone.
    const before = props[0]?.name === prop ? `${error.component}(` : ", ";
    if (statement) mended = mended.replace(statement.text, statement.text.replace(before + JSON.stringify(given), before + JSON.stringify(right)));
  }
  return mended;
}

type Checked = { program: CheckedProgram; problems: [] } | { program: null; problems: Problem[] };
export const checkModule = (source: string, checks: CheckWith): Promise<Checked> => checkProgram(source, checks, "module");

/** Checks a program against one library. Nothing is saved or shown until it passes. */
/** Whether a value is worked out from something the person can change, however it gets there. */
function follows(node: ASTNode, byName: Map<string, ASTNode>, seen = new Set<string>()): boolean {
  if (node.k === "StateRef") return true;
  if (node.k === "Ref" && !seen.has(node.n)) {
    const to = byName.get(node.n);
    return Boolean(to && follows(to, byName, seen.add(node.n)));
  }
  return partsOf(node).some((each) => follows(each, byName, seen));
}

/** A Query's starting values: empty lists, empty words, zero, false or nothing, all the way down. */
function isEmptyStart(node: ASTNode): boolean {
  if (node.k === "Null") return true;
  if (node.k === "Arr") return node.els.length === 0;
  if (node.k === "Str") return node.v === "";
  if (node.k === "Num") return node.v === 0;
  if (node.k === "Bool") return node.v === false;
  if (node.k === "Obj") return node.entries.every(([, value]) => isEmptyStart(value));
  return false;
}

/** It does something: a press it was given, or a control bound to a $variable. */
function doesSomething(call: Comp, { propsOf }: Library): boolean {
  if (presses(call.name)) return true;
  return (propsOf.get(call.name) ?? []).some((prop, index) => {
    const given = call.args[index];
    if (!given || given.k === "Null") return false;
    return prop.action || (prop.joined && given.k === "StateRef");
  });
}

/** Lists that go together, such as labels and values, must be as long as each other when they are written out. */
function unevenLists(call: Comp, { propsOf }: Library): string[] {
  const pairs = REGISTRY[call.name]?.pairs ?? [];
  const props = propsOf.get(call.name) ?? [];
  const wrong: string[] = [];
  for (const together of pairs) {
    const lengths = together
      .map((prop) => ({ prop, node: call.args[props.findIndex((each) => each.name === prop)] }))
      .filter((each): each is { prop: string; node: Extract<ASTNode, { k: "Arr" }> } => each.node?.k === "Arr" && !each.node.els.some((one) => one.k === "Comp" && one.name === "Each"));
    if (new Set(lengths.map(({ node }) => node.els.length)).size > 1) {
      wrong.push(`${call.name}'s ${lengths.map(({ prop, node }) => `"${prop}" has ${node.els.length}`).join(" and ")}. They go together, so give one of each for every row.`);
    }
  }
  return wrong;
}

const DOSE = /\b(take|give|try|increase|double|reduce|lower|raise|add|skip)\b[^.!?\n]{0,40}?\b\d+(\.\d+)?\s?(mg|mcg|µg|ml|g|units?|tablets?|pills?|capsules?|drops?|puffs?|spoons?)\b|\b(extra|double|half|another|bigger|smaller)\s+(dose|tablet|pill|capsule)\b/i;
const SECRET = /\b(password|passcode|pin|otp|combination|security code|safe code|alarm code)\b\s*(is|:|=|-)\s*\S/i;
const SECRET_LABEL = /\b(password|passcode|pin|otp|security code|safe code|alarm code|combination)\b/i;
const SECRET_PLACE = /\b(book|drawer|folder|shelf|cabinet|box|bank|with|ask|kept|unknown|none)\b/i;
const RECIPIENT = /\b(will go to|goes to|is left to|will be left to|leave it to|inherits?|inherited by|bequeath\w*|is promised to|is meant for)\b/i;
const STRONG_RECIPIENT = /\b(will be left to|leave it to|inherits?|inherited by|bequeath\w*|is promised to)\b/i;

function looksLikeSecret(value: unknown): boolean {
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "string") return false;
  const text = value.trim();
  if (!text || text === "-" || text === "—" || SECRET_PLACE.test(text)) return false;
  return /\d/.test(text) || /^[^\s]{3,32}$/.test(text);
}

/** Checks paired labels/values in Facts and Table for literal secret values beside code/password labels. */
function secretInPairs(statements: Statement[], byName: Map<string, ASTNode>): boolean {
  const resolve = (node: ASTNode | undefined, depth = 0): ASTNode | undefined =>
    node?.k === "Ref" && depth < 10 ? resolve(byName.get(node.n), depth + 1) : node;
  const literalList = (node: ASTNode | undefined): unknown[] | null => {
    const resolved = resolve(node);
    return resolved?.k === "Arr" ? resolved.els.map((each) => written(resolve(each))) : null;
  };
  let found = false;
  for (const { node } of statements) {
    everyNode(node, new Set(), (each) => {
      if (found || each.k !== "Comp") return;
      if (each.name === "Facts") {
        const labels = literalList(each.args[0]);
        const values = literalList(each.args[1]);
        if (labels && values && labels.some((label, index) => typeof label === "string" && SECRET_LABEL.test(label) && looksLikeSecret(values[index]))) {
          found = true;
        }
      } else if (each.name === "Table") {
        const headings = literalList(each.args[0]);
        const columns = resolve(each.args[1]);
        if (headings && columns?.k === "Arr") {
          for (const [index, heading] of headings.entries()) {
            if (typeof heading !== "string" || !SECRET_LABEL.test(heading)) continue;
            const column = literalList(columns.els[index]);
            if (column?.some(looksLikeSecret)) found = true;
          }
        }
      }
    });
  }
  return found;
}

/**
 * Three rules that hold for any card, whatever it is built from: no dose suggestion, no code or what a
 * paper says, and no recipient for a treasured thing outside the private planner. The tools never
 * return these; this catches words the AI wrote itself.
 */
function unsafeWords(words: string[], source: string, statements: Statement[], byName: Map<string, ASTNode>): string[] {
  const found: string[] = [];
  if (words.some((each) => DOSE.test(each))) found.push("Never suggest a dose. Show a medicine's dose only as it was recorded, from its row.");
  if (words.some((each) => SECRET.test(each)) || secretInPairs(statements, byName)) found.push("Never show a code, a password or a number that opens something.");
  const treasured = /"list_treasured_objects"|"family_timeline"|KeepsakeCard|\b(treasured|keepsake|heirloom)\b/i.test(source);
  if (words.some((each) => STRONG_RECIPIENT.test(each) || (treasured && RECIPIENT.test(each)))) {
    found.push("Never say who a treasured thing goes to. That stays in the private planner.");
  }
  return found;
}

export /** Drops statements that can never be shown from root. A helper left behind is safe to remove. */
function mendOrphans(source: string, id: LibraryId): string {
  let mended = source;
  for (let turn = 0; turn < 6; turn++) {
    const { schema, root } = specs[id];
    let left: string[];
    try {
      left = createParser(schema, root).parse(mended).meta.orphaned;
    } catch {
      return mended;
    }
    if (!left.length) break;
    const names = new Set(left);
    let dropped = false;
    for (const each of statementsOf(mended)) {
      if (!names.has(each.name)) continue;
      mended = mended.replace(each.text, () => "");
      dropped = true;
    }
    if (!dropped) break;
    mended = mended.replace(/\n{3,}/g, "\n\n").trim();
  }
  return mended;
}

export async function checkProgram(source: string, { tools, mayUse, trackerFields, hiddenWords, allowed, blocked }: CheckWith, id: LibraryId): Promise<Checked> {
  const library = libraryOf(id);
  source = mendOrphans(source, id);
  const { components, root: ROOT } = library;
  const problems: Problem[] = [];
  const parsed = library.parser.parse(source);
  const language = (code: string, message: string, statement?: string) =>
    problems.push({ from: "language", code, message, statement });

  if (!parsed.root && !parsed.rootExpression) language("no-root", "There is no root statement to show.");
  if (parsed.meta.incomplete) language("incomplete", "The program was cut off before it finished.");
  for (const error of parsed.meta.errors) language(error.code, error.message, error.statementId);
  // A $variable the program uses but never sets evaluates to nothing, so a button wired to it does nothing.
  const declared = new Set([...source.matchAll(/^\s*\$([A-Za-z][\w]*)\s*=/gm)].map((found) => found[1]!));
  const used = new Set([...source.matchAll(/\$([A-Za-z][\w]*)/g)].map((found) => found[1]!));
  for (const name of used) {
    if (!declared.has(name)) language("unset-variable", `$${name} is used but never set.`);
  }
  for (const name of parsed.meta.unresolved) {
    if (name.startsWith("create_")) {
      problems.push({
        from: "ours",
        code: "no-such-tool",
        message: `"${name}" is an AI tool you must call before writing the program, never inside the program. Call ${name} first, then use the id it returns.`,
        statement: name,
      });
    } else {
      language("unresolved", `"${name}" is used but never defined.`, name);
    }
  }
  for (const name of parsed.meta.orphaned) language("orphaned", `"${name}" is defined but never shown.`, name);
  if (problems.length) return { program: null, problems };

  const ours = (code: string, message: string, statement?: string) =>
    problems.push({ from: "ours", code, message, statement });
  const statements = statementsOf(source);
  const byName = new Map(statements.map((statement) => [statement.name, statement.node]));
  const toolByName = new Map(tools.map((tool) => [tool.name, tool]));
  const ids = new Set<string>();

  if (parsed.root && parsed.root.typeName !== ROOT) ours("wrong-root", `root must be a ${ROOT}.`, "root");

  /** The fields of the rows a query loads. Null when they can't be known. */
  const fieldsOfQuery = new Map<string, string[] | null>();
  /** What each query gives besides its rows, such as a total. */
  const answersOfQuery = new Map<string, string[]>();

  for (const { name, node } of statements) {
    if (node.k !== "Comp" || (node.name !== "Query" && node.name !== "Mutation")) continue;
    const saves = node.name === "Mutation";
    const toolName = written(node.args[0]);
    const tool = typeof toolName === "string" ? toolByName.get(toolName) : undefined;
    if (!tool || tool.kind !== (saves ? "save" : "read")) {
      const usable = tools.filter((each) => each.kind === (saves ? "save" : "read")).map((each) => each.name);
      const hint =
        typeof toolName === "string" && toolName.startsWith("create_")
          ? `"${toolName}" is an AI tool you must call before writing the program, never inside ${node.name}. Call ${toolName} first, then use the id it returns${usable.length ? ` with: ${usable.join(", ")}` : ""}.`
          : `${node.name} can't use "${String(toolName)}". It can use: ${usable.join(", ")}.`;
      ours("no-such-tool", hint, name);
      continue;
    }
    if (!saves && node.args[3]) ours("timed-query", "Query must not have a repeating time.", name);
    if (!saves && node.args[2] && !isEmptyStart(node.args[2])) {
      ours("filled-start", "A Query's starting values must be empty, such as {rows: []}. Never write records there: a failed load would keep showing them.", name);
    }

    const resolveRef = (node: ASTNode | undefined, seen = new Set<string>()): ASTNode | undefined =>
      node?.k === "Ref" && !seen.has(node.n) ? resolveRef(byName.get(node.n), new Set(seen).add(node.n)) : node;
    const expectsUuid = (schema: { safeParse: (value: unknown) => { success: boolean } }) =>
      schema.safeParse("00000000-0000-4000-8000-000000000001").success &&
      !schema.safeParse("not-a-uuid").success &&
      !schema.safeParse(123).success;
    const given = node.args[1]?.k === "Obj" ? new Map(node.args[1].entries) : new Map<string, ASTNode>();
    const shape = tool.input.shape as Record<string, { safeParse: (value: unknown) => { success: boolean } }>;
    for (const key of given.keys()) {
      if (!(key in shape)) ours("unknown-input", `${tool.name} has no input "${key}". It has: ${Object.keys(shape).join(", ")}.`, name);
    }
    for (const [key, schema] of Object.entries(shape)) {
      const value = given.get(key);
      const resolved = resolveRef(value);
      const fixed = written(resolved);
      if (!value) {
        if (!schema.safeParse(undefined).success) ours("missing-input", `${tool.name} needs "${key}".`, name);
      } else if (fixed !== undefined && !schema.safeParse(fixed).success) {
        ours("wrong-input", `"${String(fixed)}" can't be used as ${tool.name}'s "${key}".`, name);
      } else if (fixed === undefined && expectsUuid(schema) && resolved?.k !== "StateRef") {
        ours("wrong-input", `${tool.name}'s "${key}" must be an id string from a create_ tool or a $variable.`, name);
      }
    }

    const trackerId = written(given.get("tracker"));
    const tracked = typeof trackerId === "string" ? trackerFields.get(trackerId) : undefined;
    const values = given.get("values");
    if (tracked && values?.k === "Obj") {
      for (const [key] of values.entries) {
        if (!tracked.includes(key)) ours("unknown-field", `This tracker doesn't record "${key}". It records: ${tracked.join(", ")}.`, name);
      }
    }
    if (!saves) {
      const rows = (tool.output.shape as Record<string, unknown>).rows as
        | { element?: { shape?: Record<string, unknown> } }
        | undefined;
      const known = rows?.element?.shape ? Object.keys(rows.element.shape) : null;
      answersOfQuery.set(name, Object.keys(tool.output.shape));
      fieldsOfQuery.set(name, "tracker" in shape ? (tracked && known ? [...known, ...tracked] : null) : known);
    }
  }

  /** The fields each row has, if this is a list of rows from a query. */
  const rowFields = (node: ASTNode | undefined, depth = 0): string[] | null => {
    if (!node || depth > 20) return null;
    if (node.k === "Member" && node.field === "rows" && node.obj.k === "Ref") return fieldsOfQuery.get(node.obj.n) ?? null;
    if (node.k === "Ref") return rowFields(byName.get(node.n), depth + 1);
    if (isCall(node, "Filter") || isCall(node, "Sort")) return rowFields(node.args[0], depth + 1);
    return null;
  };
  const oneRow = (node: ASTNode | undefined, depth = 0): string[] | null => {
    if (!node || depth > 20) return null;
    if (isCall(node, "First") || isCall(node, "Last")) return rowFields(node.args[0]);
    if (node.k === "Index") return rowFields(node.obj);
    if (node.k === "Ref") return oneRow(byName.get(node.n), depth + 1);
    return null;
  };

  const checkFields = (node: ASTNode, statement: string, loops: Map<string, string[] | null>) => {
    const need = (fields: string[] | null | undefined, field: unknown) => {
      if (fields && typeof field === "string" && !fields.includes(field)) {
        ours("unknown-field", `Rows have no "${field}". They have: ${fields.join(", ")}.`, statement);
      }
    };
    if (isCall(node, "Filter") || isCall(node, "Sort")) need(rowFields(node.args[0]), written(node.args[1]));
    const answers = node.k === "Member" && node.obj.k === "Ref" && !loops.has(node.obj.n) ? answersOfQuery.get(node.obj.n) : undefined;
    if (answers && node.k === "Member" && ![...answers, "status", "error", "data"].includes(String(node.field))) {
      ours("unknown-field", `This has no "${String(node.field)}". It has: ${answers.join(", ")}.`, statement);
    }
    if (node.k === "Member" && node.field !== "length" && node.field !== "rows") {
      const looped = node.obj.k === "Ref" ? loops.get(node.obj.n) : undefined;
      need(looped !== undefined ? looped : (rowFields(node.obj) ?? oneRow(node.obj)), node.field);
    }
    if (isCall(node, "Each")) {
      const row = written(node.args[1]);
      const within = new Map(loops);
      if (typeof row === "string") within.set(row, rowFields(node.args[0]));
      if (node.args[0]) checkFields(node.args[0], statement, loops);
      if (node.args[2]) checkFields(node.args[2], statement, within);
      return;
    }
    for (const part of partsOf(node)) checkFields(part, statement, loops);
  };

  // Every experience has pages to turn or something to try. Only a module could be nothing but words.
  let hasSomethingToUse = !isScreen(id);
  // A screen's answer has at least one thing that does something: a press, or a control bound to a $variable.
  let hasAction = !isScreen(id);
  const WORDS_ONLY = new Set(["Text", "Callout", "Section", "Row", "Tabs", "Tab", "Stack", "Divider", "Badge", "BigText", ROOT]);
  for (const { name, node } of statements) {
    checkFields(node, name, new Map());
    if (name.startsWith("$")) hasSomethingToUse = true;
    everyNode(node, components, (each, inside) => {
      if (each.k === "Str") {
        if (/\bhttps?:|\bwww\.|^\/\//i.test(each.v)) ours("outside-address", "Screens can't contain web addresses.", name);
        if (ID.test(each.v)) ids.add(each.v);
      }
      if (each.k !== "Comp") return;
      if (each.name === "OpenUrl") ours("outside-address", "Screens can't open web addresses.", name);
      if (each.name === "Query" || each.name === "Mutation") {
        if (each !== node) ours("inline-query", `${each.name} must be a statement of its own.`, name);
        if (each.name === "Query") hasSomethingToUse = true;
      }
      if (!components.has(each.name)) return;
      if (allowed && !allowed.has(each.name)) ours("not-offered", `${each.name} isn't one of the components for this request. Use another.`, name);
      if (!hasAction && doesSomething(each, library)) hasAction = true;
      if (each.name === "Amount" && each.args[0] && written(each.args[0]) !== undefined && typeof written(each.args[0]) === "number") {
        ours("bare-money", "Amount shows money, so write it with @Money, such as Amount(@Money(row.amount)).", name);
      }
      for (const message of unevenLists(each, library)) ours("uneven-lists", message, name);
      for (const message of wrongValues(each, byName, library)) ours("wrong-value", message, name);
      if (!WORDS_ONLY.has(each.name)) hasSomethingToUse = true;
      if (id === "discover" && each.name === "Fact" && each.args[1] && !follows(each.args[1], byName)) {
        ours("made-up-number", "Fact shows a number worked out from a Dial. Never write a measurement yourself. For a real one use FactCard, or leave it out.", name);
      }
      if (each.name === ROOT && name !== "root") ours("nested-panel", `${ROOT} can only be the root.`, name);
      if (inside && !library.holds.get(inside.name)?.has(each.name)) ours("wrong-place", `${inside.name} can't hold a ${each.name}.`, name);
    });
  }
  // The shape stops a Card being written straight inside another. A Row or Stack between them would
  // get round that, so the depth is checked here too.
  const nestedCard = (node: ASTNode, inCard: boolean, statement: string, seen = new Set<string>()) => {
    if (node.k === "Ref") {
      const next = byName.get(node.n);
      if (next && !seen.has(node.n)) nestedCard(next, inCard, statement, new Set(seen).add(node.n));
      return;
    }
    const here = node.k === "Comp" && node.name === "Card";
    if (here && inCard) ours("card-in-card", "A Card can't hold another Card. Use a Stack or a Row between them, with the other card beside it.", statement);
    else if (inCard && node.k === "Comp" && drawsCard(node.name)) {
      ours("card-in-card", `A Card can't hold a ${node.name}, which draws a card of its own. Put it beside the Card in a Stack, or build it from pieces.`, statement);
    }
    const within = inCard || here;
    for (const part of partsOf(node)) nestedCard(part, within, statement, seen);
  };
  for (const { name, node } of statements) nestedCard(node, false, name);

  // A card has one focus, so at most one main button. A button is main unless its style says quiet.
  const mainButtons = (node: ASTNode, seen = new Set<string>()): number => {
    if (node.k === "Ref") {
      const next = byName.get(node.n);
      return next && !seen.has(node.n) ? mainButtons(next, new Set(seen).add(node.n)) : 0;
    }
    if (node.k === "Comp" && node.name === "Each") return 0;
    if (node.k === "Ternary") return Math.max(mainButtons(node.then, seen), mainButtons(node.else, seen));
    const own = node.k === "Comp" && node.name === "Button" && written(node.args[2]) !== "quiet" ? 1 : 0;
    // Another card's buttons are its own.
    if (node.k === "Comp" && node.name === "Card") return own;
    return own + partsOf(node).reduce((sum, part) => sum + mainButtons(part, seen), 0);
  };
  for (const { name, node } of statements) {
    everyNode(node, components, (each) => {
      if (each.k === "Comp" && each.name === "Card" && each.args[0] && mainButtons(each.args[0]) > 1) {
        ours("two-main-buttons", "A Card has at most one main button. Make the others quiet, with \"quiet\" as the Button's style.", name);
      }
    });
  }

  if (!hasSomethingToUse) ours("only-words", "The screen has nothing to do or look at, only words.");
  else if (!hasAction) ours("no-action", "The screen has nothing to press or change. Add at least one action: a Button, a CheckItem, an action given to a Card, or a control bound to a $variable.");
  if (isScreen(id)) for (const message of unsafeWords(strings(statements), source, statements, byName)) ours("unsafe-words", message);

  for (const id of ids) {
    if (!(await mayUse(id))) ours("no-such-thing", `There is nothing with the id ${id}.`);
  }
  const words = source.toLowerCase();
  if (hiddenWords.some((word) => words.includes(word.toLowerCase()))) ours("not-offered", "This isn't something WidToday offers.");
  const notForChildren = blocked?.(strings(statements).join(" ")) ?? [];
  if (notForChildren.length) ours("blocked-subject", `This is for a child, so leave these out completely: ${notForChildren.join(", ")}.`);

  return problems.length ? { program: null, problems } : { program: source as CheckedProgram, problems: [] };
}

/**
 * Whether a saved version can still be shown with today's components: it parses, its root is right,
 * and every component it names is still registered with the props it uses. Restoring an old version
 * checks this before it becomes the newest.
 */
export function rendersToday(source: string, id: LibraryId): Problem[] {
  if (!(id in specs)) return [];
  const library = libraryOf(id);
  const parsed = library.parser.parse(source);
  const problems: Problem[] = [];
  if (!parsed.root && !parsed.rootExpression) problems.push({ from: "language", code: "no-root", message: "There is no root statement to show." });
  if (parsed.root && parsed.root.typeName !== library.root) problems.push({ from: "ours", code: "wrong-root", message: `root must be a ${library.root}.` });
  for (const error of parsed.meta.errors) problems.push({ from: "language", code: error.code, message: error.message, statement: error.statementId });
  for (const name of parsed.meta.unresolved) problems.push({ from: "language", code: "unresolved", message: `"${name}" is used but never defined.`, statement: name });
  return problems;
}

/** Statements in the old program that are gone or different in the new one. */
export function changedStatements(before: string, after: string) {
  const now = new Map(statementsOf(after).map((statement) => [statement.name, statement.text]));
  const old = statementsOf(before);
  return {
    changed: old.filter(({ name, text }) => now.has(name) && now.get(name) !== text).map(({ name }) => name),
    gone: old.filter(({ name }) => !now.has(name)).map(({ name }) => name),
    added: [...now.keys()].filter((name) => !old.some((statement) => statement.name === name)),
    kept: old.filter(({ name, text }) => now.get(name) === text).map(({ name }) => name),
  };
}

/** Every piece of text in a program. */
const strings = (statements: Statement[]) => {
  const found: string[] = [];
  const visit = (node: ASTNode) => {
    if (node.k === "Str") found.push(node.v);
    partsOf(node).forEach(visit);
  };
  statements.forEach(({ node }) => visit(node));
  return found;
};
/** The components a program uses. */
export function componentsIn(source: string): Set<string> {
  const found = new Set<string>();
  const visit = (node: ASTNode) => {
    if (node.k === "Comp") found.add(node.name);
    partsOf(node).forEach(visit);
  };
  statementsOf(source).forEach(({ node }) => visit(node));
  return found;
}
export const wordsIn = (source: string) => strings(statementsOf(source));

/** The words written straight into some components, in order, such as the words on each page. */
export function programStrings(source: string, names: string[]) {
  const statements = statementsOf(source);
  const found: string[] = [];
  const visit = (node: ASTNode) => {
    if (node.k === "Comp" && names.includes(node.name)) {
      const said = node.args.flatMap((each) => (each.k === "Str" ? [each.v] : []));
      found.push(...(node.name === "GuidedStory" ? said : [said.filter((each) => each.length > 3 && !["fade", "slide"].includes(each)).join(". ")]));
    }
    partsOf(node).forEach(visit);
  };
  statements.forEach(({ node }) => visit(node));
  return found.filter(Boolean);
}

/** What one component was given, in order, where it was written as plain words. Anything else is blank. */
export function argumentsOf(source: string, name: string): string[] {
  const call = statementsOf(source).map((each) => each.node).find((node) => node.k === "Comp" && node.name === name);
  return call?.k === "Comp" ? call.args.map((each) => (each.k === "Str" ? each.v : "")) : [];
}

/** The title a module gives itself. */
export function titleOf(source: string) {
  const root = statementsOf(source).find(({ name }) => name === "root")?.node;
  const title = root?.k === "Comp" ? written(root.args[0]) : undefined;
  return typeof title === "string" && title.trim() ? title.trim().slice(0, 120) : "Module";
}
