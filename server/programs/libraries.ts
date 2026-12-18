import { createHash } from "node:crypto";
import type { LibrarySpec } from "@openuidev/lang-core";
import bookSpec from "@/components/generated/book.spec.json";
import discoverSpec from "@/components/generated/discover.spec.json";
import dreamSpec from "@/components/generated/dream.spec.json";
import guidedSpec from "@/components/generated/guided.spec.json";
import makeSpec from "@/components/generated/make.spec.json";
import moduleSpec from "@/components/generated/module.spec.json";
import slidesSpec from "@/components/generated/slides.spec.json";
import memorySpec from "@/components/generated/memory.spec.json";
import learnSpec from "@/components/generated/learn.spec.json";
import houseSpec from "@/components/generated/house.spec.json";
import rotaSpec from "@/components/generated/rota.spec.json";
import moneySpec from "@/components/generated/money.spec.json";
import shelfSpec from "@/components/generated/shelf.spec.json";
import longstorySpec from "@/components/generated/longstory.spec.json";
import recipesSpec from "@/components/generated/recipes.spec.json";
import yearSpec from "@/components/generated/year.spec.json";
import digitalSpec from "@/components/generated/digital.spec.json";
import lettersSpec from "@/components/generated/letters.spec.json";
import familytreeSpec from "@/components/generated/familytree.spec.json";
import schoolSpec from "@/components/generated/school.spec.json";
import petSpec from "@/components/generated/pet.spec.json";
import councilSpec from "@/components/generated/council.spec.json";
import skillsSpec from "@/components/generated/skills.spec.json";
import borrowSpec from "@/components/generated/borrow.spec.json";
import giftsSpec from "@/components/generated/gifts.spec.json";
import type { LibraryId } from "@/shared/experiences";

export type Spec = LibrarySpec & { schema: NonNullable<LibrarySpec["schema"]> };

/** What each component library holds, made from the components themselves. */
export const specs = {
  module: moduleSpec, book: bookSpec, slides: slidesSpec, dream: dreamSpec, guided: guidedSpec, discover: discoverSpec, make: makeSpec, memory: memorySpec, learn: learnSpec,
  house: houseSpec, rota: rotaSpec, money: moneySpec, shelf: shelfSpec, longstory: longstorySpec, recipes: recipesSpec, year: yearSpec, digital: digitalSpec, letters: lettersSpec, familytree: familytreeSpec, school: schoolSpec, pet: petSpec, council: councilSpec, skills: skillsSpec, borrow: borrowSpec, gifts: giftsSpec,
} as unknown as Record<LibraryId, Spec>;

export const versionOf = (library: LibraryId) => createHash("sha256").update(JSON.stringify(specs[library])).digest("hex").slice(0, 12);
