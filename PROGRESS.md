# WidToday: progress

Keep this short. Update it at the end of every working session, so the next agent can start here. Replace old notes; don't pile them up.

## Working now

The foundation. The AI proof is done and reliable. Next: people (owner link, invitations, devices, pausing, approval screens, activity log), then the remaining records, versions with undo, files, search, a real Postgres, and the sample family.

## Just finished

- The smallest working version, 16 December 2026: a signed-in person asks, DeepSeek writes a module, and it loads and saves real records. The three main requests passed 30 of 30 in a real browser. 89 tests pass without the AI.
- The scaffold, 16 December 2026: packages at fixed versions, `config/env.ts`, `config/limits.ts`, folder rules, 20 tests, and one nearly blank page.
- The full OpenUI language in its doc, with examples run through the real parser and Renderer.

## What exists

- Docs and 19 phone-sized drawings.
- The database, the permission guard, lists, custom trackers, saved modules and homes, the ten proof components, the AI loop with spending limits, and a plain home screen.
- **Not there yet:** any way to sign in from the browser (tests make sign-ins directly), undo, saved progress, cancelling or reopening a request, the bottom bar, and the other record kinds. Only tested on the in-app database.
- Throwaway experiments, not part of this project, showed these working: live sliders and queries, 3D inside a page, modules inside pages, shared lists that differ per person, and PGlite with Drizzle.

## Known problems

- `npm audit` reports 4 moderate issues, all one old `esbuild` inside `drizzle-kit`. They concern its development server, which we never start.

## Order of work

Nothing here is optional. This is only the order.

1. Project setup, settings, database, files, sign-in and permissions
2. The AI loop, and proof that it can write and change modules that load and save real records
3. Family records and the calculations
4. The component list, agreed with the owner
5. Components, pages, experiences and the sample family
6. The Will Planner, when the owner's design arrives

## Notes for the next agent

Write here only what can't be learned from the code or docs: why something odd was done, what was tried and failed, and what is half finished.

- TypeScript stays on 6.0: Next's lint package doesn't accept 7 yet.
- npm skips install scripts unless they are listed in `allowScripts` in `package.json`.
- A new screen that was never added to a home can't be found again yet.
- A list says it's empty for a moment while it loads, because OpenUI shows the default value first.
- The Owner and OwnerDelegate putting a module on someone's home works. Others asking first needs the approval screens.
- The starting list of blocked subjects and the age bands aren't in `config/limits.ts` yet. The list is waiting for the owner; the bands come with children's features.
