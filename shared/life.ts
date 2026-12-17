/**
 * One library for each side of a family's life. Each has its own root, its own look and only the parts
 * that belong there, so the AI can't mix them up. Adding a line here, and a file with its name in
 * `components/life`, adds one.
 */
export type Life = {
  /** The component everything stands in. Programs are saved with it, so it never changes. */
  root: string;
  about: string;
  /** For the quick sort of what people ask for. */
  when: string;
  picture: { place: string; time: "morning" | "day" | "evening" | "night" };
  colour: string;
  features: string[];
  parts: string[];
  note: string;
};
/** Always useful, whatever it is about. */
const PLAIN = ["Text", "Stat", "Badge", "Callout", "Empty", "Button", "TextBox", "Choice", "Switch", "DatePicker", "Divider", "AudienceBadge", "Heading", "Facts", "Cover", "Amount"];

export const LIVES = {
  house: { root: "HouseBook", about: "Everything about the house: where things are, who to call, what needs looking after", when: "a book of the house: fuse box, water tap, alarm, keys, who to call, boiler and repairs", picture: { place: "living room", time: "day" }, colour: "#2f3cf0", features: ["information", "documents"], parts: ["HomeSystemCard", "KeyCard", "ContactCard", "ServiceCard", "WhoKnows", "PaperCard", "Steps", "Photo"], note: "Begin with a box to find something. Say where a thing is and who knows." },
  rota: { root: "CareRota", about: "Who does what, for whom, and who can step in", when: "who does what at home, a care rota, who can step in, sharing out jobs", picture: { place: "kitchen", time: "morning" }, colour: "#197a35", features: ["information", "dependents", "tasks", "expenses"], parts: ["DutyCard", "StandIn", "HandoffCard", "Week", "PersonCard", "FamilyFaces", "Relation"], note: "One DutyCard for each duty, and always who can step in. Never suggest a dose." },
  money: { root: "MoneyMap", about: "What comes in, what goes out and what is left", when: "the family's money as a whole: income, bills, loans, savings, what if an amount changes", picture: { place: "street", time: "morning" }, colour: "#0b7285", features: ["expenses"], parts: ["Slider", "MoneyRow", "IncomeCard", "BillCard", "DebtCard", "SavingsCard", "SubscriptionCard", "BarChart", "PartsChart", "LineChart", "Progress"], note: "Write amounts with @Money. For a what-if, bind one Slider for each number that might change. At most 3 charts." },
  shelf: { root: "KeepingShelf", about: "Treasured things and their stories", when: "a shelf of treasured or inherited things and the stories behind them", picture: { place: "living room", time: "evening" }, colour: "#6d4df2", features: ["memories"], parts: ["KeepsakeCard", "Photo", "VoiceNote", "RecordVoice", "AddPhoto", "MemoryCard"], note: "The story matters most. Never say who a thing will go to." },
  longstory: { root: "LongStory", about: "Someone's life, a chapter at a time, in their own words", when: "someone's life story told a chapter at a time, or help telling one", picture: { place: "garden", time: "evening" }, colour: "#b35a00", features: ["memories"], parts: ["ChapterCard", "PromptCard", "MemoryCard", "VoiceNote", "PhotoStory", "RecordVoice", "AddPhoto", "Timeline", "BigText"], note: "Their own words, never rewritten. One warm question at a time." },
  recipes: { root: "RecipeBook", about: "The family's recipes and where they came from", when: "family recipes, a cookbook, what grandma cooks", picture: { place: "kitchen", time: "day" }, colour: "#c2410c", features: ["memories"], parts: ["RecipeCard", "Steps", "Photo", "AddPhoto", "VoiceNote", "CheckItem"], note: "Say whose it was. Cooking one shows what it needs, then its steps." },
  year: { root: "YearOfUs", about: "What the family does every year", when: "traditions, yearly celebrations, the family's year", picture: { place: "park", time: "day" }, colour: "#b8306a", features: ["memories", "events"], parts: ["TraditionCard", "Week", "PhotoAlbum", "Countdown", "PersonCard", "VoteCard"], note: "Soonest first." },
  digital: { root: "DigitalShelf", about: "Accounts and subscriptions, and who can reach them", when: "online accounts, subscriptions, who can get into what", picture: { place: "library", time: "night" }, colour: "#3f4557", features: ["documents", "expenses"], parts: ["AccountCard", "SubscriptionCard", "WhoKnows", "PaperCard"], note: "Never a password, a code or a number. Say who can reach each one." },
  letters: { root: "Letters", about: "Letters to the people you love", when: "writing or keeping letters to someone in the family", picture: { place: "bedroom", time: "evening" }, colour: "#8a3f6b", features: ["memories"], parts: ["LetterCard", "VoiceNote", "RecordVoice", "PromptCard"], note: "Private by default. Never promise that a letter will be sent or delivered later." },
  familytree: { root: "TreeBook", about: "Who everyone is and how they are related", when: "the family tree, how people are related", picture: { place: "forest", time: "day" }, colour: "#2f6b3a", features: ["memories"], parts: ["FamilyTree", "PersonCard", "Relation", "MemoryCard", "Timeline"], note: "One FamilyTree, then what people asked about." },
  school: { root: "SchoolRun", about: "Who takes and fetches whom, and what is needed when", when: "the school run, pick-ups, who fetches the children, school bags", picture: { place: "classroom", time: "morning" }, colour: "#925600", features: ["dependents", "events", "tasks"], parts: ["HandoffCard", "Week", "StandIn", "CheckItem", "ContactCard"], note: "Tomorrow first. Always a backup." },
  pet: { root: "PetPlan", about: "A pet's food, walks, vet and who looks after it", when: "looking after a pet: food, walks, vet, sitter", picture: { place: "park", time: "morning" }, colour: "#a0522d", features: ["dependents", "tasks"], parts: ["PetCard", "DutyCard", "StandIn", "Week", "ContactCard", "CheckItem"], note: "Who feeds it today comes first." },
  council: { root: "FamilyCouncil", about: "Deciding things together", when: "a family meeting, deciding something together, what was decided", picture: { place: "living room", time: "evening" }, colour: "#2530c4", features: ["family", "information"], parts: ["VoteCard", "VoteRow", "PersonCard", "Item", "Pending"], note: "One question at a time. Then what was decided, and why." },
  skills: { root: "Skills", about: "What each of us can teach the others", when: "what people in the family can do or teach each other", picture: { place: "library", time: "day" }, colour: "#4d7c0f", features: ["information"], parts: ["SkillCard", "PersonCard", "Steps", "Progress"], note: "Encouraging, never a ranking." },
  borrow: { root: "Borrow", about: "What is lent, to whom, and when it comes back", when: "things lent or borrowed", picture: { place: "market", time: "day" }, colour: "#0f766e", features: ["information"], parts: ["BorrowCard", "PersonCard", "CheckItem"], note: "What is due back soonest comes first." },
  gifts: { root: "Gifts", about: "Present ideas, kept secret from the person they are for", when: "present or gift ideas for someone", picture: { place: "shop", time: "evening" }, colour: "#be185d", features: ["lists", "events"], parts: ["GiftCard", "PersonCard", "Countdown", "CheckItem", "MoneyRow"], note: "Private by default. Never share it with the person it is for, and say so." },
} as const satisfies Record<string, Life>;
export type LifeId = keyof typeof LIVES;
export const LIFE_IDS = Object.keys(LIVES) as [LifeId, ...LifeId[]];
export const isLife = (id: string): id is LifeId => id in LIVES;
export const partsOf = (id: LifeId): string[] => [...new Set([...LIVES[id].parts, ...PLAIN])];
