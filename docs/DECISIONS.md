# WidToday: decisions

Only the owner decides product questions. Add new decisions here with the date. Don't settle an open question in code.

## Decided by the owner

**Product**

- The everyday family app is the centre. Its records feed private planning. (16 Dec 2026)
- The Will Planner and What if I died today? are for the Owner and OwnerDelegate only, and are not a death simulator. (16 Dec 2026)
- No games and no game engine. Stories are generated or playable. (16 Dec 2026)
- The AI writes both the storyline and the OpenUI Lang that shows it. This replaces "stories are not written in OpenUI Lang". (16 Dec 2026)
- The type of experience decides the component library. Each experience has its own library and root, not one big list. (16 Dec 2026)
- A told story has no choices, its pages are made in advance, and it uses one of three libraries. (16 Dec 2026)
- A story with choices has exactly two at each step. What follows both is made ahead, and wasting one is fine. (16 Dec 2026)
- A story starts from a card in Explore, or by asking in a chat. (16 Dec 2026, changed 17 Dec 2026)
- The shell uses ready-made components, not our own. Discover uses existing open-source engines, not ones we write. (16 Dec 2026)
- 2D is the default. The whole app must not be in 3D. (16 Dec 2026)
- Five fixed pages: Home, Chat, Family, Explore, More. Home and Explore differ for each person. (16 Dec 2026, changed 17 Dec 2026)
- People can customise their page and ask for any module or app. Parents can add modules to a child's page. (16 Dec 2026)
- No push alerts. (16 Dec 2026)
- The Will Planner has six parts. No drafted will, no local legal rules, no risk score. (15 Dec 2026; the six-part layout is replaced by one living picture, 17 Dec 2026)
- How documents are shared after a death is not designed. (15 Dec 2026)
- Scope is never cut or postponed without the owner's words. (15 and 16 Dec 2026)

- Anidoodle draws for told stories and for stories with choices, not only one of them. anime.js moves the two-choice story. (16 Dec 2026)
- Open source that conflicts never shares an experience. (16 Dec 2026)
- The shell uses Konsta UI, react-grid-layout and shadcn/ui, so the app uses Tailwind. Space is the third Discover engine. Two-choice stories are 8-bit first, with Sacred as the second look. (16 Dec 2026)

**Docs**

- Docs are split by subject and don't link to each other. Stories, science, making, quests, collections, memories, albums and books share one doc. Children's safety lives with permissions. The component list waits. (16 Dec 2026)

**Accepted on 16 Dec 2026**

- Only the Owner or OwnerDelegate can turn children's mode off.
- Children can share what they make without approval. They can't start a group chat or join one unless added.
- Someone added to a group sees only what comes after they join.
- The OwnerDelegate can do everything the Owner can, except remove the Owner.
- Vercel AI SDK with our own loop. No agent harness. (16 Dec 2026)
- One backend that can run three ways: testing, deployment and a local server. (16 Dec 2026)
- Deployed on Vercel first, with Supabase. No separate worker. This replaces keeping family data on the owner's computer. (16 Dec 2026)
- The code isn't tied to one platform. Providers are chosen by settings. (16 Dec 2026)
- Saved screens never check for changes. Shared things refresh when opened or returned to. Live updates are a setting, off to begin with. (16 Dec 2026)
- Uploads are small, and every limit is a setting. (16 Dec 2026)
- Sample data and demo simulations are never hardcoded. They stay in a separate `mock/` folder.
- Old docs are archived, not read. These docs and the owner's decisions are the only authority.
- Testing uses the real AI service and PGlite. (16 Dec 2026)
- The component list is agreed after the backend and business logic. (16 Dec 2026)
- AI-made pictures are optional and set by the Owner. Otherwise WidToday draws its own art. (16 Dec 2026)
- Narration can use a service such as ElevenLabs as an option. (16 Dec 2026)
- English only. (16 Dec 2026)
- Blocked subjects, age bands, and how long deleted things and old versions are kept are set by the Owner. (16 Dec 2026)
- The owner is designing the Will Planner separately, including the EstatePlan summary. (16 Dec 2026)
- The first Owner joins by a one-time link printed by a command. (16 Dec 2026)
- OpenUI's inlineMode is off for every program the AI writes. The AI writes only the program; a story's narrative is written inside its components. (18 Dec 2026, replaces "inlineMode is on everywhere" of 16 Dec)
- Testing spends at most $5 on AI, held as a setting and never in code. (16 Dec 2026)
- Testing uses gpt-oss-120b on Nebius, through an OpenAI-compatible address: the fastest of the cheapest models that wrote a passing screen when they were compared. The code must work with any such model. (18 Dec 2026, replaces DeepSeek 4.1 Flash)
- When a screen fails our own checks, the AI is asked once more, with the reasons. Every error, rate limit and failure is shown to the person, with exactly what went wrong. Nothing fails silently. (16 Dec 2026)
- Children start with every experience feature, and with no tasks, money, planners or other everyday features. The Owner or OwnerDelegate chooses what each child can use. Children never have the private planning tools. (16 Dec 2026)
- A parent can give a child a chore, and each person sees only their own part of a chore list. (16 Dec 2026)
- OpenUI's install scripts, usage reporting and development widget stay on. (16 Dec 2026)
- **Deferred by the owner:** speech to text. (16 Dec 2026)

- Someone's role can be changed after they are added. (17 Dec 2026)

**Decided on 17 Dec 2026: the chat**

- The reply rule in the invariants of `AGENTS.md` replaces "the AI never answers with chat".
- OpenUI's Agent Interface is the base of the app. This replaces "we don't use OpenUI's ready-made chat screen".
- Chat is its own page. The Ask button in the middle is gone, and so is the fixed row of buttons under everything.
- Apps and modules live inside their own chat. Never three panes. The toolbar can be hidden on a wide screen.
- One household chat shared with everyone, and one private chat with WidToday for each person. Both are always there.
- Chats can include several people.
- What someone makes is private until they share it. The list of things made shows only their own and what was shared with them.
- Explore differs for children, adults, the Owner and OwnerDelegate, and grandparents.
- New 3D uses React Three Fiber. anime.js may be used beyond stories with choices, still never with another engine on the same object. Discover may have visuals of our own, not only existing engines. wawa-vfx is not required.
- Components may be based on cult-ui, which is under the MIT licence.
- Time isn't spent on mock-ups or made-up data.

**Decided on 17 Dec 2026: components, checks and scope**

- We provide components. The AI builds the cards and screens by combining them in OpenUI Lang. It never writes code and never defines a component. There is no ready-made card for each topic. (17 Dec 2026)
- Screens and experiments stream straight from the AI. Nothing is run or judged before someone sees it. The language and safety checks, Autofix and the one rewrite all happen after the stream ends. (17 Dec 2026)
- Real-AI tests run during the work, with the testing model and inside the testing spending limit. Nothing is claimed about real generation from stand-in tests. (18 Dec 2026, replaces "no tests with the real AI until all the app code is finished")
- The Will Planner is never a form: no page of fields, no steps, no Save button, and never more than one box on the screen. (17 Dec 2026)
- No speech, AI pictures or reading voice for now. (17 Dec 2026)
- simulation-lab and hololab are rival entries; moi is under the Elastic License. Ideas may be taken from all three, never code. OpenUI's examples are MIT. (17 Dec 2026)
- A saved screen stores values by position: never reorder or remove a prop, only add at the end. (17 Dec 2026)
- Every answer from the AI is OpenUI Lang rendered by the OpenUI renderer, with a root component and at least one action. A short line, prose or a single card is not an answer. A line, card or picker is the app's own way of asking, confirming or reporting something. (17 Dec 2026)
- Documentation comes first, and every doc describes the code as it is. (17 Dec 2026)

**Decided on 18 Dec 2026: OpenUI-first, by domain and capability**

- The work follows `IMPROVEMENT-PLAN.md`, built from `AUDIT-REPORT.md`. Every component has one entry in one registry, in one tier: core, capability, surface, root or legacy. Domains grow out of the feature list in `config/features.ts`. A request gets the core parts plus the capabilities of the domains it needs.
- The ready-made topic cards are legacy. They stay registered so saved screens open, and are never offered to the AI or accepted in a new program. Their safety rules (no dose, no recipient, no codes or what a paper says) move into the tools and the checker.
- A "do" request answers with the app's own card, built from what the tool did, with Open and Undo. The AI's own words are never the answer.
- The sixteen sides of family life keep their own root, picture and colour as each domain's frame. Their parts come from the core and the capabilities, not topic cards.
- The AI may read records while it writes, through read-only copies of the screen's read tools, run as the person asking with the same guards. It never writes records into a program, and a Query's starting values stay empty. Document metadata (`list_document_records`, never file contents) and non-message family reads are allowed and filtered to what everyone in a shared chat may see; 1:1 messages (`messages_with`) are readable only in a personal request when asked about messages (never in a shared or group chat), bounded and filtered for child safety and hidden words; private planning (`planning`) is never readable, and browser offline caches still exclude `family`, `documents` and `planning`. (18 Dec 2026)
- Tools are kept MCP-ready: one list with names, schemas and guards. Nothing is served outside the app. Web search may also come from a web-search MCP server chosen in `config/env.ts`, beside the Search API.

## Accepted as recommended, can still change

The owner accepted these together. Treat them as the plan, and raise it if one turns out wrong.

- Supabase added through Vercel's marketplace
- Next.js, standard Postgres, and a private S3-style file store for photos, voice and documents
- Our own simple gallery. Photos are shrunk before upload and full-size originals aren't kept by default
- Thesys for repair and web search. Models come from any OpenAI-compatible address, with our own prompt so no language features are lost
- A strong model for creating and a fast one for small changes
- The sample family is a separate deployment with its own data
- Voice recordings kept and played as recorded; a reading voice was later deferred. (17 Dec 2026: no reading voice for now, so no read-aloud button)
- Faces on top for private chats, with a page for each person
- The "no chat" rule is about the AI; family members can message each other
- A child can move but not remove a module a parent added
- The AI arranges each home, with a way to ask always available. (The central Ask button is gone; Home has an ask bar, and Chat is its own page.)
- A playable story's whole shape is planned first, then parts are written one step ahead of the reader
- A story picks its own theme
- 3D in science, worlds, characters, treasured objects and key story scenes
- Pictures from family photos, image search and drawn art, with AI-made pictures as an option

## Filled in while writing, confirmed by the owner

The owner reviewed these on 16 Dec 2026 and kept them.

- A person decides whether anyone is told when they miss a check-in.
- Adults can add a module to a child's page directly, and to another adult's only by asking.
- If a child says something worrying, WidToday points them to a trusted grown-up and offers to message one.
- Quests give something to keep, with no streaks or rankings.
- In the sample family, each visitor gets their own copy of the records.
- Browser copies for offline use never include planning, documents or messages.

## Still open

- Chosen while building the chat, for the owner to confirm: in the household's chat and in groups WidToday answers only when asked with "@WidToday"; a shared app's chat is seen by everyone who may use the app; a shared app's chat shows someone new only what comes after they first could open it.

- **Whether the planner stays a page with a box under More, or becomes a chat for each of the two,** as `PLAN.md` describes. It is a page today.
- **Whether stand-ins chosen in the planner stay private.** A stand-in is an acting decision and can already be marked "only me"; whether every stand-in should start that way is not decided.
- **What the two write about their plans in an ordinary chat.** Today it is saved as plain text in the chat. The options, for the owner to choose before anything changes:
  - a) **Seal it, like documents.** The words are encrypted at rest, but the people in that chat still read them while it is open.
  - b) **Don't keep it.** The words are used for the answer and then not saved, so the chat shows only the screen.
  - c) **Leave it as plain text.** Simplest, but the words are readable in the database.
- Asking 'What if our rent changes?' added a slider to Emma's existing money module. Should a what-if question change something someone already has, or make a new one?
- Which picture service and narration service to use. The code is ready for any with OpenAI-style requests. Neither has been tried with a real service.
- Chosen while building on 17 Dec 2026, for the owner to confirm:
  - Sharing a screen also shares the records it shows, and stopping takes both back.
  - The Owner or OwnerDelegate answers when someone asks to put something on a child's page.
  - A card about someone is always shown to that person.
  - Everyone at home sees the whole family tree, and anyone may add a relative to it.
  - Putting something in the Family Storybook shares it with everyone. Taking it off leaves it shared.
  - The weekly recap is made when an adult presses a button, not by itself.
  - A module unused for 45 days is offered to be tidied away.
  - A new memory recorded on a home starts as "only me".
  - A sample family allows 300 new copies a day, 30 AI requests from each copy a day, and keeps an unused copy for 3 days.
- When whoever started a group leaves it, nobody can change who is in it. Should it pass to someone?
- The starting list of blocked subjects for children is built in `config/safety.ts`, for the owner to review.
- **How long each of these lasts before it stops working by itself.** Each one is saved in the database with the date and time it ends, and that is checked every time it is used. The lengths are settings in `config/limits.ts`.
  - A device staying signed in: 90 days for now. After that the person needs a new link. (`sign_ins.expires_at`)
  - A joining link that nobody has used: 72 hours for now. (`invitations.expires_at`)
  - A yes from an adult that hasn't been used: 24 hours for now. (`approvals.expires_at`)
- Whether lists and trackers count as everyday features for children. They are in the everyday doc, so children start without them for now and the Owner can turn them on.
- Which websites a child's search may reach. None for now, so a child's search doesn't run even when it is turned on.

- **Chosen while building on 18 Dec 2026, for the owner to confirm:**
  - A change to a saved screen must still end with at least one action, as a new one must.
  - Kinship words (Grandpa, Grandma, Mum, Dad, Nani, Dada) may appear in prompts and examples; the sample family's own names never do.
- **For the owner: the testing model.** On 18 Dec 2026, with the same prompt and checks, gpt-oss-120b passed 11 of 28 general requests and 20 of 26 domain requests; DeepSeek 4.1 Flash passed 27 of 28 and 26 of 26 (the 1 general failure in `wider.ts` was actually a dream story that succeeded, which the script missed because `ask()` returns `null` for stories; DeepSeek sorted `"Add bread to the shopping list"` as `make` rather than `do`), and cost a little less per request (about $0.007 against $0.009 in the domain runs). gpt-oss was much faster: a median request took 4.5 to 5 seconds against DeepSeek's 12.5 to 24, and DeepSeek's slowest tenth took up to 80 seconds. gpt-oss mostly broke the language itself (named arguments, statements inside lists), omitted `features` in `understand()` (dumping all tools into the prompt), rarely called `read_` or `create_` tools, and needed `MODEL_REASONING=low` because it refuses "none". Options: a) test with DeepSeek 4.1 Flash again: right far more often, slower; b) keep gpt-oss-120b: fast, but about a quarter to a half of requests fail or need a rewrite; c) measure both again on more requests first. Recommended: a), since a wrong screen costs the person more than a slow one.

## Not proven yet

Test these early. Everything else depends on them.

- Live updates, if the setting is turned on
- Frame rate and touch in 3D on real phones
- The free plan's limits under real use
- A long request finishing after its page is closed
