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
 * costs less. The full library still shows the result, so nothing made this way can fail to appear.
 */
export function libraryFor(library: LibrarySpec, wanted: ReadonlySet<string>): LibrarySpec {
  const leaveOut = [...special()].filter(([, ids]) => ![...ids].some((id) => wanted.has(id))).map(([name]) => name);
  const gone = new Set(leaveOut.filter((name) => name in library.components && name !== library.root));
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
