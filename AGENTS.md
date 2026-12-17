# AGENTS.md — WidToday

**You are working on WidToday**, a generative family home built on OpenUI for the "Burn the Chat" hackathon, Application track.

**Do not remove or reduce scope without the owner confirming it.**

## Invariants

These are always true. No doc repeats them, and nothing may contradict them.

- WidToday is a family home that builds itself around each person. You ask, and it makes the app you need.
- One install serves one household: Owner, OwnerDelegate (the partner), adults, children and grandparents.
- Everyone has the same five pages, Home, Chat, Family, Explore and More, in a toolbar. Chat holds the household's shared chat, each person's own, and the rest.
- One persistent assistant serves the household. Every request carries the signed-in person, with their own memories, preferences, chats and files.
- An **app** is a saved page about one subject. A **module** is one block on a page. Modules share one set of **family records**.
- The AI never answers with a lot of text. Every reply is a screen, inside the chat. People may message each other.
- The AI writes OpenUI Lang, plus the narrative of stories. Our code does the hard parts.
- There are no games. Stories are either generated (no choices needed) or playable (choices needed).
- Screens are 2D React by default. 3D appears only where it helps someone understand or explore.
- The Will Planner and "What if I died today?" are for the Owner and OwnerDelegate only. Nobody else can tell they exist.
- Nothing leaves the scope unless the owner says so.

## Which doc to open

Read this file and `PROGRESS.md`, then only the docs your task needs. Each one stands on its own, given the invariants above.

| Working on | Open |
|---|---|
| What WidToday is and why | `docs/VISION.md` |
| Onboarding, homes, changing pages, modules and apps | `docs/PAGES.md` |
| Expenses, planners, trackers, reminders, tasks, lists, dreams, careers, dependents, milestones, documents | `docs/EVERYDAY.md` |
| The assistant, every chat, live screens in a chat, household continuity, the layout | `docs/CHAT.md` |
| Feed, private chats, groups, sharing | `docs/FAMILY.md` |
| Stories, science, making, quests, collections, memories, albums, books, people's own apps | `docs/EXPERIENCES.md` |
| Medicines, appointments, routines, check-ins, emergency contacts | `docs/GRANDPARENTS.md` |
| Will Planner, What if I died today? | `docs/PLANNING.md` |
| Writing, checking or changing OpenUI Lang; prompts | `docs/OPENUI.md` |
| Building a component, 2D or 3D | `docs/COMPONENTS.md` |
| How it looks, moves, sounds and speaks | `docs/DESIGN.md` |
| Server, agent, data, search, reminders, hosting, costs | `docs/BACKEND.md` |
| Roles, joining, children's safety and mode, what must stay hidden | `docs/PERMISSIONS.md` |
| Sample family, view switcher, video, submission | `docs/DEMO.md` |
| What's decided, assumed or still open | `docs/DECISIONS.md` |

Never open `archive/`. It holds replaced docs that contradict these.

## Burn the chat: what it means

WidToday replaces reading an AI's replies with using them. There is a chat box, and what comes back inside the chat is a rendered interface with components and actions, which stays and keeps working.

- Every answer from the AI is a saved screen with a root component, except two cases. When the request only added, ticked or changed a record, the answer is one short line and the screen that shows it. When it must ask, ask first, or say that something went wrong, it is a card with buttons.
- A screen does not have to contain an action. It does have to be something to look at or use, never a paragraph.
- The AI writes no paragraphs, reasoning, plan text or tool trace. At most one short line stands above a screen.
- The AI never asks a question in prose. Clarification is a card, a picker or **one** labelled input.
- No sequence of questions. No wizard.
- Every app, module and story opens inside its own chat, with the live thing in it.
- A screen answer that has only prose and no root fails.

This rule is about the AI. Family members can message each other, and stories contain narrative.

## When you are unsure

- **Unspecified product behaviour:** don't invent it. Add it to "Still open" in `docs/DECISIONS.md` with the options, and build only what is specified.
- **These docs and any older file disagree:** these docs win. Never use `archive/`, an earlier repo or an outside spec as a source.
- **Docs disagree:** stop and report both sentences. Don't pick silently.
- **OpenUI or the AI SDK behaves differently from the docs:** check the installed version's types, then correct the doc. Don't guess.
- **Something can't be done:** say so and offer the closest alternatives. Never fake a control.
- **A request could mean two things:** show a picker in the app; ask the owner in development.
- **Security issue:** stop and report. Don't work around it.
- **Something is hard:** change the order of work, not the scope.

## Tell the owner when

- a shortcut would create a wizard, a chat, a fixed planner page or a copy for each person
- a component or tool is missing and the workaround would be fake
- a tool would skip permission checks or expose document contents
- the private planning tools could be noticed by anyone else
- the AI would need to write code or define a component while running
- an open question is about to be settled in code
- a test passes only because it was weakened

## How to work

- Plan for what coding agents can build. Don't estimate timelines, propose a smaller version or make a "later" list.
- A new instruction adds to the project. It removes something only when the owner says so.
- Use strong open source for solved problems. Spend the effort on what makes WidToday special.
- Prove the riskiest part first with a small working test.
- Run it, open it at phone size, and look at it. No errors doesn't mean it looks right.
- Never hardcode sample data, sample people or demo simulations in the app. They live in `mock/`, and the app must work without that folder.
- Never name a provider or platform in app code. Providers are chosen in `config/env.ts`.
- Never write a size, count or spending limit into the code. Put it in `config/limits.ts`.
- The app and its content are in English only.
- Data shapes live in `shared/`. Change them there, not in the docs.
- When behaviour changes, update the one doc that covers it. Don't add links between docs.
- At the end of a session, update `PROGRESS.md`.

## How to report

- Say what changed, what was kept, and what is blocked.
- Don't call something finished if it's a stub, a mock, a static page or sample data.
- Don't hide a failed payment, a permission refusal, a spending limit or a broken screen.
- When asking the owner, give the decision, the options as a) b) c), your recommendation, and what each one means.
- End every plan with "Removed or reduced", quoting the owner's words for each item, or "Nothing".

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
