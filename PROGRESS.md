# WidToday: progress

Keep this short. Update it at the end of every working session, so the next agent can start here. Replace old notes; don't pile them up.

## Working now

The foundation. Next: the smallest working path for the AI proof, which is the database, tool descriptions, the permission guard, lists and trackers, saved programs, the ten proof components, the AI loop and one request route. Then run the three requests with the real AI, at least five times each, before building further.

## Just finished

- The scaffold, 16 December 2026: packages at fixed versions, `config/env.ts`, `config/limits.ts`, folder rules, 20 tests, and one nearly blank page.
- The full OpenUI language in its doc, with examples run through the real parser and Renderer.

## What exists

- Docs and 19 phone-sized drawings.
- The scaffold. **No features yet:** no database, sign-in, permissions or AI. Nothing has called the real AI.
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
- The starting list of blocked subjects and the age bands aren't in `config/limits.ts` yet. The list is waiting for the owner; the bands come with children's features.
