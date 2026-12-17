import type { Role } from "@/server/people";

/**
 * Features are data. Adding one here gives it its settings, its place in search and its tools. It
 * must not need changes to navigation or the agent. `onlyFor` hides a feature completely from every
 * other role: they get the same answer as for something that doesn't exist.
 */
export type Feature = {
  id: string;
  name: string;
  /**
   * `core` runs WidToday itself, so it is always on and isn't listed. Children start with every
   * `experience` and everything `together`, and nothing that is `everyday` or `care`, until the Owner or OwnerDelegate chooses.
   */
  group: "core" | "experience" | "together" | "everyday" | "care" | "private";
  onlyFor?: readonly Role[];
  /** Words that must never reach anyone outside `onlyFor`. */
  privateWords?: string[];
  /** Components only this feature needs. The AI is told about them only when a request uses it. */
  components?: string[];
  /** When the AI should use it, in a few words. */
  about?: string;
};

export const features: Feature[] = [
  { id: "household", name: "Running the household", group: "core" },

  { id: "modules", name: "Make your own modules", group: "experience", about: "any module or app" },
  { id: "stories", name: "Stories", group: "experience", components: ["Shelf"], about: "told and playable stories" },
  { id: "characters", name: "Characters and worlds", group: "experience", about: "characters, worlds and places to reuse in stories and pictures" },
  { id: "science", name: "Science and discovery", group: "experience", about: "molecules, planets and how things work, with trusted facts" },
  { id: "studio", name: "Art and inventions", group: "experience", about: "drawings, pictures, sounds and inventions" },
  { id: "memories", name: "Memories and albums", group: "experience", components: ["Photo", "MemoryCard", "RecipeCard", "TraditionCard", "KeepsakeCard", "LetterCard", "VoiceNote", "PromptCard", "ChapterCard", "PhotoStory", "PhotoCard", "PhotoAlbum", "FamilyStories", "Recording", "RecordVoice", "AddPhoto", "FamilyTree", "Timeline"], about: "memories, recordings, photos, albums, treasured objects, the family tree and the family's history" },
  { id: "collections", name: "Collections and quests", group: "experience", components: ["Shelf"], about: "things someone has made, found or finished" },

  { id: "lists", name: "Shared lists", group: "everyday", components: ["GiftCard"], about: "groceries, packing and other simple lists people tick" },
  { id: "trackers", name: "Trackers", group: "everyday", components: ["LineChart"], about: "recording something again and again over time" },
  { id: "tasks", name: "Tasks and chores", group: "everyday", components: ["DutyCard", "StandIn", "HandoffCard", "Week"], about: "jobs someone does, given to people, with days and repeats" },
  { id: "events", name: "Calendar", group: "everyday", components: ["Week", "HandoffCard", "DatePicker"], about: "events, birthdays and dates" },
  { id: "expenses", name: "Money and expenses", group: "everyday", components: ["MoneyRow", "IncomeCard", "BillCard", "DebtCard", "SavingsCard", "SubscriptionCard", "Sparkline", "LineChart", "Progress", "PartsChart"], about: "income, bills, spending, savings and who owes whom" },
  { id: "reminders", name: "Reminders", group: "everyday", about: "being reminded of something at a time, once or repeating" },
  { id: "dreams", name: "Dreams", group: "everyday", components: ["GoalCard", "Progress"], about: "hopes for one person, a couple or the family" },
  { id: "careers", name: "Career tracks", group: "everyday", components: ["Progress"], about: "paths of work or learning, with steps and achievements" },
  { id: "milestones", name: "Milestones", group: "everyday", components: ["GoalCard", "PhotoAlbum"], about: "firsts, achievements and goals" },
  { id: "projects", name: "Projects", group: "everyday", components: ["GoalCard", "Progress"], about: "personal or shared work, with steps, notes and costs" },
  { id: "dependents", name: "Dependents", group: "everyday", components: ["DutyCard", "StandIn", "HandoffCard", "PetCard", "Week", "Relation"], about: "who relies on whom, for what, and who can step in" },
  { id: "documents", name: "Documents", group: "everyday", components: ["PaperCard", "WhoKnows", "AccountCard", "PolicyCard", "PensionCard"], about: "where important papers are and who knows" },
  { id: "information", name: "What our home knows", group: "everyday", components: ["DutyCard", "StandIn", "HomeSystemCard", "WhoKnows", "KeyCard", "ContactCard", "ServiceCard", "SkillCard", "BorrowCard", "PersonCard", "EmergencyCard"], about: "contacts, household facts, cards about people, who is responsible for what and who can step in, how things at home are done, and what was decided and why" },

  { id: "family", name: "Messages, groups and the feed", group: "together", components: ["PersonCard", "Relation", "VoteCard", "ShareCard", "AudienceBadge", "NewFrom", "ApprovalCard", "Pending", "FaceRow", "VoteRow", "FamilyStories", "FamilyFaces", "Shelf", "PhotoAlbum", "Recording", "Timeline"], about: "private chats, groups, votes, the family feed, what two people share, and the family storybook" },

  { id: "medicines", name: "Medicines", group: "care", components: ["MedicineCard", "BigText", "BigChoice", "OneTap"], about: "what to take and when, as it was recorded" },
  { id: "appointments", name: "Doctor visits", group: "care", components: ["AppointmentCard", "BigText"], about: "what to bring and ask before a visit, and what was said after" },
  { id: "routines", name: "Daily routines", group: "care", components: ["RoutineCard", "BigText", "OneTap"], about: "a gentle shape for the day" },
  { id: "checkins", name: "Check-ins", group: "care", components: ["CheckInCard", "BigText", "BigChoice", "FaceRow", "OneTap"], about: "a simple how are you today" },

  {
    id: "planning",
    name: "Private planning",
    group: "private",
    onlyFor: ["owner", "owner_delegate"],
    privateWords: ["will planner", "what if i died", "estateplan", "estate plan", "private planning", "keepkeepsake", "keeprecipe"],
    about: "what the family would need if one of the couple couldn't be there",
  },

  { id: "web", name: "Looking things up on the web", group: "everyday", about: "finding facts and pictures on the web" },
];

/** What someone starts with before anything is chosen for them. */
export const startsOn = (feature: Feature, role: Role) =>
  role !== "child" || feature.group === "core" || feature.group === "experience" || feature.group === "together";
