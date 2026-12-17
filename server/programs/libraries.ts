import { createHash } from "node:crypto";
import type { LibrarySpec } from "@openuidev/lang-core";
import bookSpec from "@/components/generated/book.spec.json";
import discoverSpec from "@/components/generated/discover.spec.json";
import dreamSpec from "@/components/generated/dream.spec.json";
import guidedSpec from "@/components/generated/guided.spec.json";
import makeSpec from "@/components/generated/make.spec.json";
import moduleSpec from "@/components/generated/module.spec.json";
import slidesSpec from "@/components/generated/slides.spec.json";
import treasureSpec from "@/components/generated/treasure.spec.json";
import type { LibraryId } from "@/shared/experiences";

export type Spec = LibrarySpec & { schema: NonNullable<LibrarySpec["schema"]> };

/** What each component library holds, made from the components themselves. */
export const specs = {
  module: moduleSpec, book: bookSpec, slides: slidesSpec, dream: dreamSpec, guided: guidedSpec, discover: discoverSpec, make: makeSpec, treasure: treasureSpec,
} as unknown as Record<LibraryId, Spec>;

export const versionOf = (library: LibraryId) => createHash("sha256").update(JSON.stringify(specs[library])).digest("hex").slice(0, 12);
