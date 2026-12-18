import type { LibrarySpec } from "@openuidev/lang-core";
import { features } from "@/config/features";
import { coreNames, entryOf, isLegacy, namesFor, type Capability } from "@/components/registry";

/** The general behaviours a set of domains needs, besides the core every screen has. */
export function capabilitiesOf(domains: ReadonlySet<string>): Set<Capability> {
  return new Set(features.filter((feature) => domains.has(feature.id)).flatMap((feature) => feature.capabilities ?? []));
}

/**
 * What one request is offered from a library: its root, the core, and the capabilities of the domains
 * it needs. Legacy components are never offered. `inUse` are the ones a screen being changed already
 * has, so changing an older screen never takes anything from it. The prompt, the checker's `allowed`
 * set and the repair all use this one choice.
 */
export function libraryFor<Spec extends LibrarySpec>(library: Spec, domains: ReadonlySet<string>, inUse: ReadonlySet<string> = new Set()): Spec {
  const offered = new Set([...coreNames(), ...namesFor(capabilitiesOf(domains))]);
  const gone = new Set(
    Object.keys(library.components).filter((name) => {
      if (name === library.root || inUse.has(name)) return false;
      const entry = entryOf(name, library.root);
      if (!entry) return false;
      return entry.tier === "legacy" || (entry.tier === "capability" && !offered.has(name));
    }),
  );
  return holdersNameCard(without(library, gone));
}

/** A library offered whole, but for its legacy components. A screen being changed keeps the ones it has. */
export function withoutLegacy<Spec extends LibrarySpec>(library: Spec, inUse: ReadonlySet<string> = new Set()): Spec {
  return holdersNameCard(without(library, new Set(Object.keys(library.components).filter((name) => isLegacy(name) && !inUse.has(name)))));
}

/**
 * A Row or Stack may hold a Card. Its shape says so with `any`, because a Row and a Card hold each
 * other. The prompt names the Card instead, and the checker holds the narrow rule.
 */
function holdersNameCard<Spec extends LibrarySpec>(library: Spec): Spec {
  if (!library.components.Card) return library;
  const named = (signature: string) => signature.replace(/ \| any\)\[\]/g, " | Card)[]");
  return {
    ...library,
    components: Object.fromEntries(Object.entries(library.components).map(([name, spec]) => [name, ["Row", "Stack"].includes(name) ? { ...spec, signature: named(spec.signature) } : spec])),
  };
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
