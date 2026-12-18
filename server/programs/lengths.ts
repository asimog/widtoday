import { limits } from "@/config/limits";
import type { LibraryId } from "@/shared/experiences";
import { programStrings, statementsOf } from "./check";

/**
 * How long each kind of story may be. OpenUI ignores a length or a count in a component's contract,
 * so the rule is said in the prompt and checked here, from the same numbers.
 */
const lengthsOf = (library: LibraryId) => {
  const { storyMostLength, bookPageWords, slideWords, momentWords, storyPartWords } = limits();
  // A told story is planned, then written a few pages at a time. Each asking says how many.
  const told = { least: 1, most: storyMostLength };
  if (library === "book") return { pages: ["BookPage", "PhotoPage"], called: "page", words: bookPageWords, ...told };
  if (library === "slides") return { pages: ["StorySlide"], called: "slide", words: slideWords, ...told };
  if (library === "dream") return { pages: ["Moment", "DustMoment"], called: "moment", words: momentWords, ...told };
  if (library === "guided") return { pages: ["GuidedStory"], called: "part", words: storyPartWords, least: 1, most: 1 };
  return null;
};

export function lengthRule(library: LibraryId): string[] {
  const rule = lengthsOf(library);
  if (!rule) return [];
  return [library === "guided" ? `Write only the one part you are asked for, in at most ${rule.words} words.` : `Write exactly the ${rule.called}s you are asked for, each a statement of its own with at most ${rule.words} words.`];
}

const count = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** What is too long or too short. A few words over is fine: it is a limit for reading, not for counting. */
export function wrongLength(program: string, library: LibraryId): string[] {
  const rule = lengthsOf(library);
  if (!rule) return [];
  const pages = statementsOf(program).filter(({ node }) => node.k === "Comp" && rule.pages.includes(node.name)).length;
  const wrong: string[] = [];
  if (library !== "guided" && pages < rule.least) wrong.push(`The story is too short. It needs at least ${rule.least} ${rule.called}s.`);
  if (library !== "guided" && pages > rule.most) wrong.push(`The story is too long. It needs at most ${rule.most} ${rule.called}s.`);
  const said = library === "guided" ? programStrings(program, rule.pages).slice(1, 2) : programStrings(program, rule.pages);
  said.forEach((words, at) => {
    if (count(words) > rule.words * 1.2) wrong.push(`${rule.called[0]!.toUpperCase() + rule.called.slice(1)} ${at + 1} has ${count(words)} words. It can have at most ${rule.words}.`);
  });
  return wrong;
}
