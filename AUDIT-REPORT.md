# WidToday: OpenUI audit and contradiction report

18 Dec 2026. A read-only audit of the repository against the "OpenUI-first architectural correction" brief. No app file was changed for it. Two throwaway tests were run against the real checker and then deleted.

Evidence is marked:
- **probe**: proved by running the real checker or code
- **code**: read in the code
- **doc**: stated in a doc

All 359 existing tests pass.

## What is already right

So the correction doesn't rebuild what works:

- **Every screen is an OpenUI Lang program.**
  - Modules, the 16 sides of family life, every experience and the private planner are all OpenUI programs.
  - Home pages too: `server/programs/page.ts` writes them as programs.
  - The ready-written starter screens in `agent/starters.ts` are checked by `checkModule` before use (`agent/homes.ts:62`).
- **Libraries are generated from the components.** `scripts/generate.mjs` runs `openui generate --spec` on each library. The prompt and the checker both read `components/generated/*.spec.json`. There is no second handwritten catalogue.
- **The checker is strong in most places.** It refuses:
  - unknown components, functions, actions and tools
  - wrong values inside conditions and repeats
  - unknown row fields
  - web addresses and hidden words
  - a component the request wasn't offered (`allowed`)
  - a Card written straight inside a Card
- **Saving is guarded.** Saves take only a `CheckedProgram` (`server/programs/index.ts:138`), so a failed program never replaces the last working version. One repair and one rewrite are kept (`agent/run.ts`).
- **Edits keep the rest of a program.** Changes are merged by statement (`agent/edit.ts`). A rewrite of more than half is refused, and a change that does nothing is refused.
- **Tools follow OpenUI's pattern.** The renderer's `toolProvider` posts to one route, `app/api/tools/[name]`. Each tool runs as the signed-in person through `guarded()`, and its input and output are validated against its schema.
- **Data stays where OpenUI expects.** Query results stay in the browser. Web search is a function tool calling the Search API, as OpenUI recommends for Chat Completions.
- **A failed query says so.** `ProgramView` shows "We couldn't load this" with a retry when a query fails.
- **`mock/` stays out of the app.** A boundary test (`tests/unit/boundaries.test.ts:27`) refuses any import of `mock/` from app code.
- **Old pieces can be kept for old screens only.** Discover already does this with `EARLIER`: kept for saved screens, never offered again (`agent/prompt/experience.ts`). This is the pattern the brief asks for.

## 1. Instructions that conflict

| # | One side | Other side | Evidence |
|---|---|---|---|
| 1.1 | `DECISIONS.md:83` "There is no ready-made card for each topic." | `COMPONENTS.md:80` the cards "are still offered after the pieces"; `DECISIONS.md:128` still open. The brief says never offer them. | doc |
| 1.2 | `DECISIONS.md:56` "OpenUI's inlineMode is on everywhere." | `agent/prompt/experience.ts` sets `inlineMode: false` for every experience | code |
| 1.3 | Our rule 1: always one program, even for a question | OpenUI's generated inline mode section: "When the user asks a question, respond with text only — NO code" | code |
| 1.4 | Our rule 4: never write a record's contents into the program | OpenUI's generated Data Workflow: "Use the real data from step 1 as condensed Query defaults (3-5 rows)" | code |
| 1.5 | AGENTS.md: no made-up data | OpenUI's generated text: "use realistic mock data instead of fabricating a tool call" | code |
| 1.6 | Our rule 5: the screen's tools can't be called by the AI | OpenUI's generated text: "FIRST: Call the most relevant tool to inspect the real data shape" | code |
| 1.7 | Our rule 4 | Our own examples write records into the program: the bill card ("Sam", `@Money(4200)`) and "This week" (`Stat("Done", 3)`, `@Money(26000)`) in `agent/recipes` | code |
| 1.8 | Our rule 13: smallest module, no charts unless asked | OpenUI's "Choose components that best represent the content (tables…, charts…)" | code |
| 1.9 | Our rule 2 and AGENTS.md: every answer has an action | The checker doesn't require one | probe |
| 1.10 | CHAT.md: "Every AI answer is one OpenUI Lang program" | The "do" path can answer with the AI's own line and no screen (see 4.1) | code |
| 1.11 | The brief: add a real-model test | `DECISIONS.md`, 17 Dec: "No tests with the real AI until all the app code is finished" | doc |
| 1.12 | AGENTS.md: sample people never in app code | The experience prompts use Emma and Aarav, who are in `mock/family.ts` | code |

The four OpenUI lines in 1.3–1.6 come from `generateSystemPrompt` in `@openuidev/lang-core` 1.3.0. They appear because we turn on `inlineMode` and `toolCalls`. Our rules that contradict them come last, after about 33,000 characters.

## 2. Components offered to the AI that it doesn't need

- **The everyday library has 98 components.**
  - 36 are ready-made topic cards.
  - 39 are named "…Card" in all.
- **Trimming by feature removes only the components a feature names.** Everything else is always offered. A grocery list gets 32 components, including Countdown, Rating, Slider, BarChart, Steps, StartCard and GiftCard (`agent/prompt/library.ts`).
- **Each of the 16 sides of family life offers 2–6 topic cards** as its own parts (`shared/life.ts`, `parts`).
- **Card's signature offers GiftCard and StartCard as children,** and Row and Stack say `| any` (section 6).

## 3. Ready-made topic cards that encourage fixed screens

I sorted every component in `catalogue.tsx`, `family.tsx` and `family-parts.tsx` by what it really does (code):

| Kind | Components |
|---|---|
| **Fixed designs with a single press.** A composed Card with a Query does the same. | PersonCard, MemoryCard, RecipeCard, TraditionCard, KeepsakeCard, ShareCard, DutyCard, HandoffCard, HomeSystemCard, PaperCard, WhoKnows, KeyCard, ContactCard, IncomeCard, BillCard, DebtCard, SavingsCard, AccountCard, SubscriptionCard, PolicyCard, PensionCard, ServiceCard, PetCard, GoalCard, MedicineCard, AppointmentCard, EmergencyCard, RoutineCard, PromptCard, ChapterCard, LetterCard, SkillCard, BorrowCard, GiftCard |
| **Real capabilities,** with state, media or a flow of their own | VoteCard, VoteRow, StandIn, Week, CheckInCard, ApprovalCard, Pending, DatePicker, Choice, RecordVoice, AddPhoto, Recording, VoiceNote, PhotoStory, PhotoAlbum, FamilyStories, FamilyTree, Timeline, Shelf, StartCard |
| **Simple mode** for anyone who wants it simple | BigText, BigChoice, OneTap, FaceRow |
| **Small general parts** | Divider, Badge, Empty, Photo, Sparkline, MoneyRow, Relation, AudienceBadge, NewFrom, Table, LineChart, Progress, FamilyFaces |

Three fixed designs carry a safety rule that must move into the checker or the tools before they stop being offered:
- MedicineCard: never suggests a dose
- KeepsakeCard: never names a recipient
- KeyCard and PaperCard: never show a code or what a paper says

## 4. Places where the AI's words reach a person without a screen

1. **The "do" path.** It takes the AI's last line, up to 160 characters (`agent/operate.ts:83-90`). With no screen showing the record, that line goes to the person as the whole answer, in a "shared" card (`app/api/chat/route.ts:147`). (code)
2. **Inline mode.** It invites prose. `programIn` (`agent/edit.ts`) drops text outside the block, and `judge` refuses an answer with no block (`no-screen`). This is enforced, but the prompt still asks for prose in some cases (1.3). (code)
3. **A refusal.** The AI's "CANNOT:" line is shown inside the app's failure card (`agent/operate.ts:84`). It's the app's card, but the words are the AI's. (code)
4. **Story narrative** is allowed by AGENTS.md. Not a fault.

## 5. Ways mock or made-up data can reach a real home

1. **The sample loader has no guard against a real database.** (code, `mock/family.ts`)
   - **Line 11:** with a folder address, it deletes that folder first (`rmSync(address, { recursive: true, force: true })`). `npm run mock -- .data/db` would wipe the real local home.
   - **Line 241:** `db.delete(signIns)` has no condition, so it deletes every sign-in in that database.
   - **Line 243:** `db.update(households).set({ sample: "start" })` has no condition, so it marks every household as the sample family.
   - Pointed at a real Postgres address, it signs every family out and marks every real home as the starting sample family. With `SAMPLE_FAMILY=on`, visitors would then be given copies of real families.
2. **Made-up rows as a Query's starting value pass the checker.** (probe)
   - `Query("list_items", {…}, {rows: [{name: "Milk from the sample family", …}]})` passed.
   - These rows show while the query loads, and stay up if it fails: OpenUI's error table says a failed query "keeps its defaults".
   - OpenUI's generated prompt tells the AI to write real rows there (1.4) or mock data (1.5).
3. **Made-up values written straight into a screen pass the checker.** (probe, and 1.7)
4. **Sample names in the experience prompts** can be copied into a real family's story (1.12). (code)
5. **`SAMPLE_FAMILY` is one setting** (`config/env.ts:49`). Nothing stops it being on in the real deployment. `DECISIONS.md` says the sample family is a separate deployment, but nothing in code checks that. (code)

What holds: app code can't import `mock/` (boundary test), and `mock:open` uses its own database (`.data/mock`).

## 6. Missing checks and runtime safeguards

| Gap | Evidence |
|---|---|
| No "at least one action" rule; a screen of only information passes | probe |
| A Card can hold any part that draws its own card: the 36 topic cards, PhotoCard, StartCard | probe |
| Query starting values aren't checked | probe |
| Facts, BarChart and PartsChart drop rows silently when their paired lists differ | probe |
| A plain number in Amount passes, so money shows with no currency | probe |
| While a new screen is still arriving and not yet checked, its press area, CheckItem, Item buttons and Steps can be pressed. The preview gets real tools (`app/shell/chat/renderers.tsx`). Only `Button` turns itself off while streaming. An unchecked program could run a save. The server still checks permission. | code |
| Restoring an old version doesn't check it against today's library; `versionsOf` only reports `sameLibrary` | code |
| The prompt says Row and Stack hold `any`, because of the shortcut that lets a Row hold a Card | code |
| Countdown keeps its old time after a change; PartsChart can read "undefined" to screen readers | code |

## 7. Where OpenUI is treated as optional

- **"Do" answers end in a line, not a screen,** when nothing shows the record (4.1).
- **Prompt rules fight the library's own prompt** instead of the prompt being shaped from the library: inline mode on, then overruled at the end.
- **The ready-made cards make OpenUI Lang a way of passing data into fixed designs,** not of composing a screen (section 3).

Everything else is OpenUI-first already: screens, pages, starters, experiences, the planner, edits and saving.

## 8. Duplicate or competing ways to draw the same thing

1. **A card can be drawn two ways:** a composed `Card` (`pieces.tsx`) or a ready-made card built on a second, internal `Card` helper (`components/basic/card.tsx`). Both are on offer.
2. **The same facts are written in several places** that drift apart:
   - the checker's "words only" list (`check.ts`), which never learned about Heading, Facts, Amount and Cover
   - what a Card may hold (`layout.tsx`)
   - prompt groups (`components.tsx`)
   - feature component lists (`config/features.ts`)
   - each side of family life's parts (`shared/life.ts`)
   - `tone` is defined in four files
3. **The sixteen sides of family life each build a library with their own root and topic cards,** beside the everyday library with the same cards.

Not competing (data, not interfaces): story plans (a tool call), creations (`shared/creations.ts`), drawn looks (`agent/describe-family.ts`). There is no second renderer and no JSON UI format.

## 9. Tests that pass without proving the product rules

- **No test proves** that:
  - a screen needs an action
  - a card-like part can't sit in a Card
  - Query starting values are empty
  - a "do" answer is a screen
  - the sample loader refuses a real database
  - a preview can't run a save
  - a restored version still renders
  - no prompt contains OpenUI's contradicting lines or the sample family's names
- **The AI is a stand-in everywhere** in `tests/server/ask.test.ts`, and repair is a stand-in (`repair.test.ts`). They prove the pipeline, not what a real model writes. `PROGRESS.md` says so.
- **Five browser scripts are out of date** and still press the old Ask button (`PROGRESS.md`): `test:browser`, `test:screens`, `test:new-home`, `test:chat`, `test:ai:screens`.
- **`programs.test.ts` "still passes screens made with the old ready-made cards"** is right for saved screens. Once the cards are legacy, a second test must prove they are refused for new ones.

## Decisions this audit can't make

1. **Inline mode** (1.2, 1.3).
2. **Real-AI tests now, or after all app code is finished** (1.11).
3. **What a "do" request answers when nothing shows the record** (4.1).
4. **Whether the sixteen sides of family life keep their own root and picture** once their topic cards are gone.
5. **Whether the AI may read records through read-only tools while it writes** (1.6).

Topic cards (1.1) are settled by the brief: never offered to the AI, kept only so saved screens render. That still needs writing into `DECISIONS.md`.

## Saved programs

Saved screens use the topic cards, Discover's `EARLIER` parts and the sixteen roots, and they store values by position. Every component they use must stay registered in the renderer's libraries, with its props in the same order. Only the offer to the AI and the checker's `allowed` set may change.
