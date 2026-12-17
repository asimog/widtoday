import type { LibrarySpec } from "@openuidev/lang-core";
import { features } from "@/config/features";

/** Components that belong to one feature or more. Everything else is for every request. */
const special = () => {
  const found = new Map<string, Set<string>>();
  for (const feature of features) {
    for (const name of feature.components ?? []) found.set(name, (found.get(name) ?? new Set()).add(feature.id));
  }
  return found;
};

/**
 * The component library with only what a request needs. A smaller choice gives better screens and
 * costs less. The prompt, the checks and the repair all use this one choice. `inUse` are the ones a
 * screen being changed already has, so changing an older screen never takes anything from it.
 */
export function libraryFor<Spec extends LibrarySpec>(library: Spec, wanted: ReadonlySet<string>, inUse: ReadonlySet<string> = new Set()): Spec {
  const leaveOut = [...special()].filter(([, ids]) => ![...ids].some((id) => wanted.has(id))).map(([name]) => name);
  const gone = new Set(leaveOut.filter((name) => name in library.components && name !== library.root && !inUse.has(name)));
  return without(library, gone);
}

/** The library as if some of its components weren't there. */
export function without<Spec extends LibrarySpec>(library: Spec, gone: ReadonlySet<string>): Spec {
  if (!gone.size) return library;
  const withoutThem = (signature: string) =>
    // A slot such as (Text | Planet | Stat)[] loses the ones that were left out.
    signature.replace(/\(([^()]+)\)/g, (whole, inside: string) => {
      const choices = inside.split(" | ");
      const kept = choices.filter((choice) => !gone.has(choice));
      return kept.length && kept.length < choices.length ? `(${kept.join(" | ")})` : whole;
    });
  return {
    ...library,
    components: Object.fromEntries(
      Object.entries(library.components)
        .filter(([name]) => !gone.has(name))
        .map(([name, spec]) => [name, { ...spec, signature: spec.signature.replace(/^(\w+\()(.*)(\).*)$/s, (_, open, inner, close) => open + withoutThem(inner) + close) }]),
    ),
    componentGroups: library.componentGroups
      ?.map((group) => ({ ...group, components: group.components.filter((name) => !gone.has(name)) }))
      .filter((group) => group.components.length),
  };
}
