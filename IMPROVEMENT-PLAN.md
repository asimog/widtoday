# WidToday: improvement plan, OpenUI-first, by domain and capability

18 Dec 2026. Built from `AUDIT-REPORT.md`, the OpenUI-first correction brief, OpenUI's own guidance (the installed skill and `@openuidev/lang-core` 1.3.0), and the earlier review of components, prompt and checker. It replaces the first version of this plan.

Nothing here is built yet. Every step updates the one doc that covers it, and `PROGRESS.md`.

## The idea in one paragraph

WidToday's components are application-owned React parts registered with OpenUI. The AI composes them into OpenUI Lang programs, and an experience is a saved program plus its records, state and allowed actions.

Every component gets one entry in one registry. That entry says what tier it is in, which capability it gives, what it may hold, whether it can be pressed, and its safety rules. The rest is worked out from the registry, never written twice:
- the libraries
- the prompts
- the checker's rules
- what a Card may hold

A **domain** (money, care, tasks, memories and so on) is the existing feature list grown a little: its tools, the capabilities it needs, its notes, its examples and its checks. A request gets the core vocabulary plus the capabilities of the domains it needs. Ready-made topic cards become legacy: they stay registered so saved screens render, and are never offered or accepted again.

## Decisions, settled by the owner on 18 Dec 2026

These are recorded in `docs/DECISIONS.md`. Where any other doc disagrees with this plan, this plan wins until that doc is updated.

0. **Ready-made topic cards are legacy** (from the brief): never offered or accepted in new programs, kept registered so saved screens render.
1. **Inline mode is off** for every program the AI writes. The AI writes only the program.
2. **Real-AI tests run during the work, in every phase,** with **gpt-oss-120b on Nebius** (`openai/gpt-oss-120b`), inside `AI_TEST_SPEND_LIMIT`.
   - It was chosen by sending the real grocery-list prompt to the seven cheapest chat models once each and checking the answers with `checkModule`.
   - It was the fastest correct answer: 2.1 s in total, first words after 1.6 s.
   - It costs $0.15 per million tokens in and $0.60 out, about $0.002 a request against about $0.003 for DeepSeek 4.1 Flash, which took 4.7 s.
   - Nemotron 3 Nano is cheaper ($0.06 / $0.24) but took 8 s.
   - Qwen3 30B was fastest to start but its answer failed the checker.
   - With prompt caching, DeepSeek's cached input ($0.006) can make it cheaper per request than gpt-oss ($0.10 cached), at half the speed.
   - One run each proves little: measure again in phase 8.
3. **A "do" request with nothing on screen answers with the app's own card,** built from what the tool did, with Open and Undo. The AI's own words are never the answer.
4. **The sixteen sides of family life keep their own root, picture and colour** as each domain's frame, with parts from the core and capabilities.
5. **The AI reads records while it writes,** through read-only copies of the screen's read tools, run as the person asking with the same guards. It never writes records into the program, and a Query's starting values stay empty.
6. **Tools are MCP-ready, nothing is served outside the app, and web search gets MCP options.**
   - The Search API stays the default.
   - A web-search MCP server can be chosen instead in `config/env.ts`, with its address and key as settings and no provider named in app code.
   - Candidates to compare in phase 5 (check each one's current terms first): Brave Search, Exa, Tavily and Perplexity, all of which publish MCP servers.
   - A child's search keeps its approved-sites rule whichever is chosen; a provider that can't limit sites is never used for a child.

## Phase 1: audit (done)

`AUDIT-REPORT.md`:
- 12 conflicting instructions
- unneeded components
- 34 fixed-design topic cards
- 3 ways the AI's words reach a person
- 5 routes for mock or made-up data
- 9 missing safeguards
- duplicate representations
- the tests that prove less than they seem

## Phase 2: the corrected architecture

### Tiers

| Tier | What | Offered to the AI | Examples |
|---|---|---|---|
| **Core** | Layout and composition, words and values, presses and inputs. Every screen surface has them. | Always | Section, Row, Stack, Tabs, Tab, Card, Heading, Facts, Amount, Text, Stat, Badge, Callout, Empty, Divider, Button, TextBox, Choice, Switch, Slider, DatePicker, CheckItem |
| **Capability** | A general behaviour with its own state, media or flow, usable by any domain | When a chosen domain needs it | Records (Item, Steps, Table), Charts (BarChart, LineChart, PartsChart, Sparkline, Progress), People (People, FamilyFaces, Cover, StandIn, Relation), Time (Week, Countdown), Media (Photo, PhotoAlbum, AddPhoto, RecordVoice, Recording, VoiceNote, PhotoStory, Timeline), Deciding together (VoteRow, VoteCard, ApprovalCard, Pending), Simple mode (BigText, BigChoice, OneTap, FaceRow), Starting things (StartCard, Shelf), Family history (FamilyTree, FamilyStories), Check-ins (CheckInCard) |
| **Surface** | The vocabulary of one kind of experience, in its own library | Only on that surface | Story (SketchbookStory, BookPage, Scene, Person…), Discover (World, Dial, Gravity, 3D Molecule…), Make (Creation, pieces), Treasure (Solid, Bend), Page (Page, Module), Private planner |
| **Root** | One per surface; for family life, one frame per domain | Its surface only | Panel, Page, the 16 domain roots, each experience's root |
| **Legacy** | Kept only so saved programs render | Never | The 34 fixed-design topic cards; Discover's `EARLIER` parts |

2D and 3D stay separate surfaces. 3D lives in Discover and Treasure (React Three Fiber); the core is 2D React. Core parts are shared across surfaces wherever they help.

### Domains

`config/features.ts` already is the domain list, and each tool already names its feature. Grow each entry with:
- `capabilities` (replacing its `components` list)
- notes
- one or two examples
- safety checks

No new framework, only the existing list made complete.

### The pipeline

1. Request classification (`agent/understand.ts`) picks the domains.
2. Identity and permissions come from the signed-in person (as now).
3. Library = core + those domains' capabilities, or a surface's library.
4. Tools = those domains' tools the person may use.
5. The prompt is generated from that library and those tools, then cleaned (phase 4).
6. The AI writes OpenUI Lang, which streams into an inert preview.
7. The program is parsed, checked, repaired once and rewritten once.
8. It is saved as a new version.

Interactions never call the AI: component action → `toolProvider` → `/api/tools/[name]` → guarded tool → database → refreshed query.

### Files affected

- **Registry:** a new `components/registry.ts`, built from the existing component files.
- **Libraries:** `components/library.ts`, `components/life/libraries.tsx`, `components/basic/layout.tsx`, `components/basic/components.tsx`.
- **Prompt:** `agent/prompt/library.ts`, `agent/prompt/index.ts`, `agent/prompt/experience.ts`, `agent/recipes`.
- **Checker and pipeline:** `server/programs/check.ts`, `agent/run.ts`, `agent/operate.ts`.
- **Shell:** `app/shell/chat/renderers.tsx`, `components/kit.tsx`.
- **Sample family:** `mock/family.ts`, `config/env.ts`.
- **Domains:** `config/features.ts`.

## Phase 3: component registration and library exposure

1. **One registry entry per component:** tier, capability, holds (piece, holder, draws its own card, root), presses, domains, safety notes. Define `tone`, `accent` and icon names once; `tone` is defined in four files today.
2. **Two outputs from each library:**
   - the **render library**, everything including legacy, so saved programs open
   - the **offer**, with no legacy and only the chosen domains' capabilities, which feeds the prompt and the checker's `allowed` set

   Saved programs keep rendering because the renderer still knows every component with its props in the same order.
3. **Card, Row and Stack hold only what the registry allows.** A Card holds pieces, Rows and Stacks, never anything that draws its own card. Row and Stack print `Card`, not `any`, in the prompt. The renderer's own shapes stay wide for saved screens, and the checker enforces the narrow rule on new programs.
4. **The sixteen domain libraries** take core + their capabilities (decision 4).
5. **Turn the three safety rules from topic cards into rules that hold for any card:**
   - medicines never return a dose suggestion
   - a treasured thing's recipient never leaves the private planner's tools
   - codes and what a paper says never leave the tools

   Each is enforced in the tool's output, and checked again by the checker where words are written.
6. **Fill the gaps that pushed the AI back to fixed cards:**
   - a piece for a row's day shown as "in 3 days"
   - a quoted note in someone's own words
   - a short list of lines inside a card
   - more named icons (school, food, car, health, repairs, travel)
7. **Component fixes from the review:**
   - Facts accepts numbers.
   - Countdown starts again when `minutes` changes.
   - PartsChart names a missing label.
   - Card's dead `aria-busy` goes.
   - TextBox's number kind is checked in a real screen.

Docs: `COMPONENTS.md`, `DECISIONS.md`.

## Phase 4: OpenUI generation and validation

### The prompt

1. **Clean OpenUI's generated text** right after `generateSystemPrompt`. Remove or rewrite:
   - the inline section (decision 1)
   - "Use the real data … as condensed Query defaults"
   - "use realistic mock data"
   - "Choose components that best represent the content"
   - "FIRST: Call the most relevant tool" (kept only with decision 5a, reworded to the AI's read tools)

   A test fails if any of them come back after an upgrade.
2. **Put the contract in the opening lines:** one program and nothing else, a root, at least one meaningful action, records only through Query and Mutation with empty starting values, share nothing unasked.
3. **Examples from each domain, all loading through a Query:**
   - records as cards with `@Each`
   - a summary with `@Sum`
   - a person's card with faces
   - a duty with a stand-in

   Every example passes the checker in a test.
4. **No sample family names in any prompt.** A test reads `mock/` and checks.
5. **Experiences get more than one example each,** with different shapes.

### The checker

These are enforced in code, not only told to the AI. Already enforced:
- one valid root matching the library
- registered components, functions, actions and tools
- valid references and argument types
- no web addresses
- no hidden words
- nothing outside the offer

Added:

| Rule | Covers |
|---|---|
| At least one meaningful action: a Button, CheckItem, an action given to a component, a Card with an action, or a control bound to a `$variable` | 1.9, brief §5 |
| Nothing that draws its own card inside a Card, through any holder | 6 |
| Query starting values are empty (`rows: []`, empty fields) | 5.2 |
| No legacy component in a new program | brief §3 |
| Paired lists (labels/values) have the same length when written out | 6 |
| A written number in Amount goes through `@Money` | 6 |
| A restored version is checked against today's render library before it becomes the newest | 6 |

### Runtime safeguards

1. **A preview can't act.** `usePress` refuses while the program is unchecked, so every component that presses obeys one rule. Queries in a preview don't save anything.
2. **"Do" answers** follow decision 3. The AI's own line is never the answer.
3. **A refusal** is the app's card with the tool's reason, not the AI's "CANNOT:" words.
4. **Unchanged:** a failed program never replaces the saved one; one repair and one rewrite; a partly repaired program is never saved as a success.

Doc: `OPENUI.md`.

## Phase 5: tools and where data comes from

1. **Every value on a screen comes from a Query, an `@` function, a `$variable` or the person's own typing.** The checker refuses written records (phase 4) and filled starting values.
2. **Read tools for the AI** (decision 5a). They're marked read-only, run as the person, and return only what the screen tool returns. OpenUI's own guidance gives the model an agent-side tool when it needs data, because query results stay in the browser.
3. **Web search** stays a function tool calling the Search API by default (OpenUI's way for Chat Completions), with a web-search MCP server as a choice in `config/env.ts` (decision 6). The AI SDK's MCP client runs it as the person asking, through the same guard and monthly limit. Results shown on a screen come from a screen-side read tool, with the source's name and no address. A child's search reaches only approved sites. Limits stay in `config/limits.ts`.
4. **MCP** (decision 6a): each tool's name, schemas and guard in one place, the shape OpenUI's `toolProvider` and the AI SDK accept from an MCP client.
5. **A missing tool fails loudly.** `useTools` only knows the offered tools, so an unknown name gives `tool-not-found`. The screen shows "We couldn't load this", and the starting values are empty, so nothing made up shows.
6. **Measure reliability the way OpenUI describes:** count the renderer's `onError` codes for every saved screen, and use OpenUI DevTools while developing.

Doc: `BACKEND.md`.

## Phase 6: keeping the sample family apart

1. **The loader refuses any database that already has a household** that isn't a sample. Its sign-in delete and its "mark as sample" touch only the household it made. It never deletes a folder it didn't create.
2. **`SAMPLE_FAMILY=on` is refused at startup** when the database holds a real household.
3. **The demo is a deployment and database of its own** (as `DECISIONS.md` already says), with a storage folder of its own.
4. **Keep the existing boundary test** that refuses imports of `mock/`. Add a CI step that runs it on every change.
5. **An empty household stays empty:** empty starting values (phase 4), the empty states the components already have, and no fallback to sample records anywhere.

Doc: `BACKEND.md` (sample data stays outside the app).

## Phase 7: tests and docs

The brief's tests, with what already exists:

| # | Proves | Today | Adds |
|---|---|---|---|
| 1 | Prose is never accepted | `no-screen` in `judge` | The "do" path answers per decision 3 |
| 2 | Unregistered components are refused | yes (`check-gaps`) | none |
| 3 | Legacy is never offered | Discover's `EARLIER` only | Every library's offer has no legacy, and new programs using it are refused |
| 4 | Invalid nesting is refused | Card in Card only | Card-like parts in a Card, through any holder |
| 5 | Unauthorized actions can't run | tool guards | A preview can't run a save; a tool outside the person's features is refused from a screen |
| 6 | No synthetic data from a missing tool | none | Unknown tool → error and empty, never starting rows |
| 7 | Production can't import `mock/` | yes (`boundaries`) | Run in CI |
| 8 | Production can't reach demo records | none | Loader and startup guards (phase 6) |
| 9 | An empty home stays empty | none | A new home's screens show empty states only |
| 10 | A failed query never shows made-up rows | none | Filled starting values refused; failed query shows the notice |
| 11 | Changes keep the rest of a program | yes (`programs.test`) | none |
| 12 | Saved programs still render | partly | Every saved shape (topic cards, `EARLIER`, 16 roots) renders with the new libraries |
| 13 | State survives a change | streaming checks | Typed values survive a change through the renderer |
| 14 | A failed generation keeps the last screen | yes (`ask.test`) | none |

Also:
- bring the five old browser scripts up to date
- run the composer gallery at phone width

Docs: each phase's doc, then `PROGRESS.md`.

## Phase 8: proving it

1. **Every saved program** in a copy of a real-shaped database (the sample family's own database, never a real one) renders with the new libraries.
2. **Each experience** opens, streams and changes as before.
3. **Real-AI runs with gpt-oss-120b** (decision 2), which also run during every earlier phase: representative requests from each domain, several times each, counting full failures, partial renders, refusals by code, repairs and rewrites. Compare speed and cost again against DeepSeek 4.1 Flash with caching. Nothing about real generation is claimed from stand-in tests.

## Visual appeal (alongside phases 3 and 7)

Measured against your reference in `DESIGN.md`:
- a picture at the top of each home
- white rounded cards on a warm background
- navy text, a blue action colour, and purple, green and orange accents
- Plus Jakarta Sans
- illustrated faces

1. **Look first.** Build a temporary gallery outside `(rooms)` that renders every core part, capability and example at 390 px and at desktop width. Compare it with your drawings, then delete it.
2. **Make a card read at a glance:**
   - the accent as a clear sign
   - a strong heading over a quiet line
   - Amount in large figures that keep their width
   - Facts with quiet labels
   - one spacing scale
   - at most one main button per card, which the checker can count
3. **Add looks as props at the end, not new components:** a Card that leads with a drawn picture, or a compact Card for long lists.
4. **Friendlier empty states** with the drawn art the app already has.
5. **Colours as tokens** in `app/globals.css`. The accents in `components.css` are raw hex today. A domain or a person's home recolours through tokens, never through new components.
6. **Gentle motion with Motion:** cards arriving, ticks landing, numbers rolling. Nothing moves for anyone who asked for less.

## What is preserved

Everything the brief lists:
- household identities, individual and shared chats, pages and navigation
- apps and modules, family records
- stories, science, making, albums and memories
- grandparent capabilities
- the private Will Planner and "What if I died today?"
- permissions and privacy

Also: streaming, incremental editing, one repair and one rewrite, saved programs, Agent Interface as the chat shell, and the starters as checked fallbacks.

## Removed or reduced

Nothing.
