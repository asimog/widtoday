/** Every way two records can be connected. Read as: from, kind, to. */
export const LINK_KINDS = [
  "owns",
  "cares_for",
  "depends_on",
  "done_by",
  "made_from",
  "about",
  "features",
  "takes_place_in",
  "part_of",
  "given_by",
  "parent_of",
  "partner_of",
] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

/** One end of a link: somebody, or something. */
export type LinkEnd = { person: string } | { thing: string };
