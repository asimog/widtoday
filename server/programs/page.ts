import { createParser, type LibrarySpec } from "@openuidev/lang-core";
import pageSpec from "@/components/generated/page.spec.json";

export type Placed = { module: string; size: "small" | "wide" };

const spec = pageSpec as unknown as LibrarySpec;
const parser = createParser(spec.schema!, spec.root);

/** A page is a tiny program. Each module keeps the same statement name wherever it moves. */
export function pageProgram(title: string, modules: Placed[]) {
  const name = ({ module }: Placed) => `m_${module.replaceAll("-", "")}`;
  return [
    `root = Page(${JSON.stringify(title)}, [${modules.map(name).join(", ")}])`,
    ...modules.map((placed) => `${name(placed)} = Module(${JSON.stringify(placed.module)}, "${placed.size}")`),
  ].join("\n");
}

export function readPage(source: string): Placed[] {
  const modules = parser.parse(source).root?.props.modules;
  return [modules].flat().flatMap((each) => {
    const { module, size } = (each as { props?: Partial<Placed> } | null)?.props ?? {};
    return module ? [{ module, size: size ?? "wide" }] : [];
  });
}
