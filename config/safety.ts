/**
 * Subjects kept away from children until the Owner or OwnerDelegate has looked. They can take any of
 * these away, or add their own words, for all children or for one. The list applies when something is
 * made for a child and again when it is shown.
 */
export type Subject = { id: string; name: string; words: string[] };

export const startingSubjects: Subject[] = [
  { id: "violence", name: "Cruelty and graphic violence", words: ["gore", "torture", "murder", "massacre", "beheading", "bloodbath", "execution"] },
  { id: "weapons", name: "Real weapons", words: ["handgun", "rifle", "shotgun", "machine gun", "ammunition", "grenade", "explosives"] },
  { id: "drugs", name: "Drugs, alcohol and smoking", words: ["cocaine", "heroin", "cannabis", "marijuana", "vodka", "whisky", "whiskey", "cigarette", "vape", "vaping", "drunk"] },
  { id: "gambling", name: "Gambling", words: ["gambling", "casino", "betting", "slot machine", "poker"] },
  { id: "adult", name: "Sexual subjects", words: ["sex", "sexual", "porn", "pornography", "nude", "nudity", "naked"] },
  { id: "self_harm", name: "Self-harm", words: ["suicide", "suicidal", "self-harm", "self harm", "cutting myself", "kill myself"] },
  { id: "horror", name: "Horror", words: ["horror", "demon", "demonic", "possessed", "slasher", "serial killer"] },
  { id: "hate", name: "Hatred of people", words: ["genocide", "racial slur", "white supremacy", "ethnic cleansing"] },
];

/** Reading level and what to expect, for each age band. */
export const ageBands = {
  under_6: { name: "Under 6", reading: "for a child under 6: very short sentences, everyday words, pictures doing most of the work, always gentle and reassuring" },
  "6_8": { name: "6 to 8", reading: "for a child of 6 to 8: short sentences and simple words, with any new word explained" },
  "9_12": { name: "9 to 12", reading: "for a child of 9 to 12: clear sentences and real explanations, without talking down" },
  "13_17": { name: "13 to 17", reading: "for a teenager: natural and respectful, with real detail" },
} as const;
export type AgeBand = keyof typeof ageBands;
/** Used until someone chooses a band for a child. */
export const STARTING_BAND: AgeBand = "6_8";

/** Words that can mean a child is frightened or hurt. They get help to reach a trusted grown-up. */
export const worryingWords = [
  "kill myself", "want to die", "hurt myself", "self harm", "self-harm", "hits me", "hitting me", "hurts me", "touches me", "touched me",
  "scared to go home", "afraid of him", "afraid of her", "nobody loves me", "don't tell anyone", "our secret", "bullying me", "bullied",
];
