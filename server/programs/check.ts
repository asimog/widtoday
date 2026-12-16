import { createHash } from "node:crypto";
import { ACTION_STEPS, createParser, parseExpression, split, tokenize, type ASTNode, type LibrarySpec } from "@openuidev/lang-core";
import moduleSpec from "@/components/generated/module.spec.json";
import type { Tool } from "@/shared/tools";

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
};

type Spec = LibrarySpec & { schema: NonNullable<LibrarySpec["schema"]> };
export const librarySpec = moduleSpec as unknown as Spec;
export const libraryVersion = createHash("sha256").update(JSON.stringify(moduleSpec)).digest("hex").slice(0, 12);

const parser = createParser(librarySpec.schema, librarySpec.root);
const components = new Set(Object.keys(librarySpec.components));
const ROOT = librarySpec.root!;
const WORDS_ONLY = new Set(["Text", ROOT]);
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

function everyNode(node: ASTNode, visit: (node: ASTNode, inside: Comp | null) => void, inside: Comp | null = null) {
  visit(node, inside);
  const within = node.k === "Comp" && components.has(node.name) ? node : inside;
  for (const part of partsOf(node)) everyNode(part, visit, within);
}

const isCall = (node: ASTNode, name: string): node is Comp => node.k === "Comp" && node.name === name;

/** The value as written, or undefined when it is only known while the screen runs. */
function written(node: ASTNode | undefined): unknown {
  if (node?.k === "Str" || node?.k === "Num" || node?.k === "Bool") return node.v;
  if (node?.k === "Null") return null;
  return undefined;
}

type Prop = { name: string; required: boolean; type: string[]; words?: unknown[]; action: boolean; joined: boolean };

/** What each component accepts, in order, read from the same generated file the prompt uses. */
const propsOf = new Map(
  Object.entries(librarySpec.components).map(([name, { signature }]) => {
    const schema = librarySpec.schema.$defs?.[name];
    const required = new Set(schema?.required ?? []);
    return [
      name,
      Object.entries(schema?.properties ?? {}).map(([prop, given]): Prop => {
        const shape = given as { type?: string | string[]; enum?: unknown[]; $ref?: string };
        return {
          name: prop,
          required: required.has(prop),
          type: [shape.type ?? []].flat(),
          words: shape.enum,
          action: shape.$ref === "#/$defs/ActionExpression",
          joined: new RegExp(`\\b${prop}\\??: \\$binding<`).test(signature),
        };
      }),
    ];
  }),
);
const ACTIONS = new Set(["Action", ...Object.keys(ACTION_STEPS), ...Object.keys(librarySpec.actions ?? {})]);

/**
 * OpenUI checks plain component calls, but not those inside a condition, a repeat or a function.
 * A fault there shows as a blank space, so this checks every call wherever it is.
 */
function wrongValues(call: Comp, byName: Map<string, ASTNode>): string[] {
  const props = propsOf.get(call.name) ?? [];
  const wrong: string[] = [];
  if (call.args.length > props.length) wrong.push(`${call.name} takes ${props.length} values, not ${call.args.length}.`);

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
        if (value.k !== "Comp" || !ACTIONS.has(value.name)) wrong.push(`${call.name}'s "${prop.name}" must be an action.`);
        continue;
      }
      const fixed = written(value);
      if (fixed === undefined) continue;
      if (prop.words ? !prop.words.includes(fixed) : prop.type.length && !prop.type.includes(typeof fixed)) {
        wrong.push(`${JSON.stringify(fixed)} can't be ${call.name}'s "${prop.name}"${prop.words ? `. It can be: ${prop.words.join(", ")}` : ""}.`);
      }
    }
  }
  return wrong;
}

export async function checkModule(
  source: string,
  { tools, mayUse, trackerFields, hiddenWords }: CheckWith,
): Promise<{ program: CheckedProgram; problems: [] } | { program: null; problems: Problem[] }> {
  const problems: Problem[] = [];
  const parsed = parser.parse(source);
  const language = (code: string, message: string, statement?: string) =>
    problems.push({ from: "language", code, message, statement });

  if (!parsed.root && !parsed.rootExpression) language("no-root", "There is no root statement to show.");
  if (parsed.meta.incomplete) language("incomplete", "The program was cut off before it finished.");
  for (const error of parsed.meta.errors) language(error.code, error.message, error.statementId);
  for (const name of parsed.meta.unresolved) language("unresolved", `"${name}" is used but never defined.`, name);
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

  for (const { name, node } of statements) {
    if (node.k !== "Comp" || (node.name !== "Query" && node.name !== "Mutation")) continue;
    const saves = node.name === "Mutation";
    const toolName = written(node.args[0]);
    const tool = typeof toolName === "string" ? toolByName.get(toolName) : undefined;
    if (!tool || tool.kind !== (saves ? "save" : "read")) {
      const usable = tools.filter((each) => each.kind === (saves ? "save" : "read")).map((each) => each.name);
      ours("no-such-tool", `${node.name} can't use "${String(toolName)}". It can use: ${usable.join(", ")}.`, name);
      continue;
    }
    if (!saves && node.args[3]) ours("timed-query", "Query must not have a repeating time.", name);

    const given = node.args[1]?.k === "Obj" ? new Map(node.args[1].entries) : new Map<string, ASTNode>();
    const shape = tool.input.shape as Record<string, { safeParse: (value: unknown) => { success: boolean } }>;
    for (const key of given.keys()) {
      if (!(key in shape)) ours("unknown-input", `${tool.name} has no input "${key}". It has: ${Object.keys(shape).join(", ")}.`, name);
    }
    for (const [key, schema] of Object.entries(shape)) {
      const value = given.get(key);
      const fixed = written(value);
      if (!value) {
        if (!schema.safeParse(undefined).success) ours("missing-input", `${tool.name} needs "${key}".`, name);
      } else if (fixed !== undefined && !schema.safeParse(fixed).success) {
        ours("wrong-input", `"${String(fixed)}" can't be used as ${tool.name}'s "${key}".`, name);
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

  let hasSomethingToUse = false;
  for (const { name, node } of statements) {
    checkFields(node, name, new Map());
    if (name.startsWith("$")) hasSomethingToUse = true;
    everyNode(node, (each, inside) => {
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
      for (const message of wrongValues(each, byName)) ours("wrong-value", message, name);
      if (!WORDS_ONLY.has(each.name)) hasSomethingToUse = true;
      if (each.name === ROOT && name !== "root") ours("nested-panel", `${ROOT} can only be the root.`, name);
      if (inside && inside.name !== ROOT) ours("wrong-place", `${inside.name} can't hold a ${each.name}.`, name);
    });
  }
  if (!hasSomethingToUse) ours("only-words", "The screen has nothing to do or look at, only words.");

  for (const id of ids) {
    if (!(await mayUse(id))) ours("no-such-thing", `There is nothing with the id ${id}.`);
  }
  const words = source.toLowerCase();
  if (hiddenWords.some((word) => words.includes(word.toLowerCase()))) ours("not-offered", "This isn't something WidToday offers.");

  return problems.length ? { program: null, problems } : { program: source as CheckedProgram, problems: [] };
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

/** The title a module gives itself. */
export function titleOf(source: string) {
  const root = statementsOf(source).find(({ name }) => name === "root")?.node;
  const title = root?.k === "Comp" ? written(root.args[0]) : undefined;
  return typeof title === "string" && title.trim() ? title.trim().slice(0, 120) : "Module";
}
