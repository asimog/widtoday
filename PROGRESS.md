# WidToday: progress

Keep this short. Update it at the end of every working session, so the next agent can start here. Replace old notes; don't pile them up.

## Working now

`IMPROVEMENT-PLAN.md` phases 2 to 8 are built, on 18 December 2026. Nothing is committed yet: the owner is asked first. The combined plan of 17 December is in `PLAN.md`, on the owner's computer only. Entries close on 20 December 2026.

**Owner's rules for this work**

- We provide components; the AI composes them in OpenUI Lang. It never writes code or defines a component. Ready-made topic cards are legacy: registered so saved screens open, never offered or accepted new.
- Screens stream straight from the AI. Checks, Autofix and one rewrite happen after streaming; nothing acts until checked.
- Real-AI tests run during the work, inside the testing spending limit. Don't keep writing made-up family examples.
- The Will Planner is never a form. No speech, AI pictures or reading voice for now.
- simulation-lab and hololab are rivals; moi is under the Elastic License. Ideas only, never code.
- Saved screens store values by position: never reorder or remove a prop, only add at the end.
- Never cut scope without the owner's words.

## Just finished (18 December 2026)

- **One registry** (`components/registry.ts`) gives every component a tier (core, capability, surface, root, legacy), its capability, what it holds, whether it acts by itself, which lists go together and its safety rules. `tone`, `accent` and icon names are defined once in `components/tokens.ts`.
- **Domains**: each feature in `config/features.ts` now has `capabilities`, notes and safety in place of a component list. A request is offered the core plus its domains' capabilities, never legacy. Each of the sixteen family-life libraries keeps its root, picture and colour, holds the core and its capabilities, and still registers every part it was first made with.
- **New pieces and fixes**: `Soon`, `Quote`, `Lines`, six more icons; Facts takes numbers; Countdown starts again when its minutes change; PartsChart names an unlabelled part; Card lost its dead `aria-busy`, and gained `picture` and `compact` at the end; Empty gained a drawn `picture`.
- **The prompt** is generated with inline mode off and then cleaned (`agent/prompt/clean.ts`): OpenUI's text-only answers, condensed Query defaults, mock data, "best represent", "call a tool first", and the Select/Form/OpenUrl lines are gone. The contract is in the opening lines. Examples from each domain all load through a Query; experiences have at least two each; no sample-family names.
- **The checker** now refuses: no meaningful action, card-like parts in a Card through any holder, filled Query starting values, legacy in a new program, uneven paired lists, a bare number in Amount, two main buttons in a card, and dose suggestions, codes or a treasured thing's recipient in written words. A restored version must still render.
- **Runtime**: `usePress` and interactive `Doing`/`Steps` controls refuse while a screen is arriving or changing. A "do" request answers with the app's own card (what each tool did, Open and Undo, also resolving container screens after row changes); a refusal shows the tool's reason. The AI can call `read_` copies via `runAIRead`, with document metadata and non-message family reads intersection-filtered in shared chats, scoped 1:1 `messages_with` allowed only in personal message requests (bounded and filtered for safety/hidden words), and `planning` always excluded. Renderer error codes are counted per saved screen in `screen_problems` (migration `0012_screen_problems`).
- **Data and search**: tools have an MCP-shaped list and client (`agent/tools/mcp.ts`), served nowhere. Web search can come from a web-search MCP server (`SEARCH_WITH=mcp`, via `@ai-sdk/mcp`), keeping the child approved-sites rule. A screen-side `web_results` tool shows sources without addresses.
- **Sample family kept apart**: the loader refuses a database with any household, never empties a folder it didn't make (mark beside it), and touches only its own sign-ins and household. `SAMPLE_FAMILY=on` is refused at start beside a real home (`instrumentation.ts`). A CI job runs the `mock/` boundary test first. Leaked sample-family names and examples were removed from tracked app, prompt, and script files, guarded by `tests/unit/prompt.test.ts` (including `planPrompt`) and `tests/unit/boundaries.test.ts`.
- **Tests**: `npm test` passes 603 tests across 28 files (`vitest`, including `tests/unit/all-components.test.tsx` covering all 26 libraries). `npm run check:saved` opened all 17 saved module versions in the rebuilt sample database.
- **Browser end-to-end (18 Dec, with `MODEL_REASONING=low` / `MODEL_QUICK_REASONING=low` on `gpt-oss-120b`)**:
  - `npm run test:screens`: passed all 71 steps ($0 AI).
  - `npm run test:browser` (`tests/browser/people.ts`): passed all 14 checks (owner link, hidden admin routes, `trackers = ask` approval flow, post-approval creation + entry, device sign-out, pause, disabling `making`, activity log).
  - `tests/browser/ai-off.ts`: passed all 4 offline/refused-key checks on a temporary seeded database (deleted after run).
  - `npm run test:chat`: 27 passed, 6 failed (`10-household-votes`, `18b-child-steers-it` missing `Motor`, `23-app-own-chat`, `24-something-else-in-an-app`, `27-adventure` / `28-adventure-choice` planner Zod errors on `needs`/`does`).
  - `npm run test:new-home`: 6 passed (`owner-home`, `grandparent-home`, `child-home`, `history`, `treasure`, `week`); failed on `tree`, `memory`, `story-from-memory` (cascading to `print`, `change-told`, `told-to-choices`, `change-ahead`, `choices-to-told`, `shelf`), `two-people`, `reset`. Fixed `two-people` (`Who is here, and more`) and `reset` (`.wt-panel h2`) selectors in `tests/browser/new-home.ts`; targeted re-run hit `owner-home` onboarding parse failure under `gpt-oss-120b`. `tests/browser/cards.ts` (`test:ai:screens`) was not run due to `$5` test budget limit (~$4.4 spent).
- **Looked at**: a temporary gallery at 390 px and 1280 px (deleted). Every screen fit both widths.
- **Docs updated**: `COMPONENTS.md`, `OPENUI.md`, `BACKEND.md`, `CHAT.md`, `DESIGN.md`, `DEMO.md`, `EXPERIENCES.md`, `DECISIONS.md`.

## Left to do, in the owner's order

1. The owner's answer in `DECISIONS.md` "Still open": the testing model (`read_` tools' reach is settled as option 2).
2. Re-run `test:chat`, `test:new-home`, and `test:ai:screens` (`tests/browser/cards.ts`) with DeepSeek 4.1 Flash (or expanded budget) to verify remaining AI-driven flows end to end.
3. Remove `public/space` once the simulator's solar system is good enough.
4. Then the real repair service, a real phone, deploy and the video.

## What exists

- `npm test`: 603 tests across 28 files, server, shared, prompt, registry, boundary and DOM tests (`happy-dom`), on the in-app database.
- `npm run test:ai:wider` and `npm run test:ai:domains`: the real AI through the request loop, counting passes, first-time passes, repairs, second tries and problem codes. Answers are kept in `.data/ai-runs`.
- `npm run check:saved -- <folder>`: opens every saved version in a copy of a database folder with today's components.
- The app: five pages, chats with live screens, the sixteen family-life libraries, the catalogue, the simulator, stories, the maker, the family feed and the private planner.

## Known problems

- **gpt-oss-120b, the chosen test model, writes the language badly**: named arguments, statements inside lists, `Query` inside a list. With the same prompt and checker DeepSeek 4.1 Flash passed 27/28 and 26/26. The choice is the owner's, in `DECISIONS.md`. gpt-oss also needs `MODEL_REASONING=low` in `.env.local` (it refuses "none"); the runs above set it in the shell only.
- Asked "Add bread to the shopping list", DeepSeek twice made a new screen instead of doing it: the request was sorted as "make". The "do" card itself was used 2 of 2 times for "Spent 450 on vegetables today".
- `npm run lint` reports a warning in `tests/server/plan-repair.test.ts` (an unused `_args`) and errors in old throwaway files in `.data/`, which it reads because nothing tells it not to. Both were there before. CI runs the typecheck and the tests, not lint.
- Streaming a change into an open screen and the planner have not been run with the real AI since 17 December. Experiences were made with it, but not looked at in a browser, and not changed.
- The repair service has only been tried with a stand-in; a real Autofix key is not set up.
- No web-search MCP server has been tried; none is chosen.
- `web_results` counts a search each time a screen loads it.
- A `Model` is as right as the AI's idea of the thing. Nothing checks the mechanics.
- Other people's messages reach an open chat within about 6 seconds, unless live updates are on.
- Not tried yet: photos and voice notes in the new message box, changing a story in its chat, live updates, and all of it on a real phone.
- `npm audit` reports issues from an old `esbuild` inside `drizzle-kit` and old readers inside `spectacle`.
- Files in an S3 store were tested against a stand-in that doesn't check signatures.
- Spectacle and `@react-spring` ask for React 18, so npm warns. They work with 19.
- A narration service and AI pictures exist in the code but no screen offers them. Whether to hide the reading-voice setting needs the owner's word.

## Notes for the next agent

- Answers to button presses are remembered for two days. An action that says something private needs `secret: true`, or its answer is kept as plain text.
- Nothing outside `app/(rooms)/more/planning/PlanScreen.tsx` may import from `components/plan`. A test holds this, and that the planner has one box.
- A hidden page must look exactly like one that doesn't exist, so `app/(rooms)/[...nowhere]` catches every unknown address. Don't remove it.
- A new table must belong to a home, directly or through what it points to.
- A new component needs an entry in `components/registry.ts`; a test fails without one. A legacy component is never removed from a library.
- `npm run mock` leaves `<folder>.sample-family` beside the folder it makes. Without that mark it refuses to empty an existing folder.
