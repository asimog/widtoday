# WidToday: progress

Keep this short. Update it at the end of every working session, so the next agent can start here. Replace old notes; don't pile them up.

## Working now

Choosing the component list with the owner, in a fresh session. No experiences are built until it is agreed.

## Just finished

16 December 2026:

- The backend's core and the shared base for experiences. `docs/EXPERIENCES.md` lists what is there to build on.
- Everyday records: tasks with turns and repeats, the calendar, money with who owes whom, and links between records.
- The request loop: it works out what a request means, offers what someone already has, tries twice, can be stopped, and shows every failure.
- What children start with, sharing at three levels or with everyone, versions, apps, files, search and memory.

## What exists

- 197 tests pass on the in-app database. The server tests also pass on Postgres 18.
- Setting up a home was walked through in real browsers. The real AI, web search and PubChem were tried with `npm run test:ai:backend`.
- Ten plain proof components and a plain home screen.

**On the server, with no screen yet:** sharing, versions and going back, apps, photos and files, search, stories, characters and the other creations, saved places, what is remembered, and putting things away. They are in `app/app-actions.ts`.

**Not built:** reminders and the catch-up list; messages, groups and the feed; medicines, appointments, routines and check-ins; dreams, careers, dependents, milestones and belongings; children's mode, blocked subjects and age bands; describing the family in one sentence; what-if and the planning tools; live updates; backup and export; offline views; the sample family; changing someone's role. For experiences: writing story parts, drawings, science formulas, and facts other than molecules.

## Known problems

- `npm audit` reports 4 moderate issues, all one old `esbuild` inside `drizzle-kit`. They concern its development server, which we never start.
- Files in an S3 store were tested against a stand-in that doesn't check signatures. Try a real one before deploying.
- The OpenUI rendering proof (`npm run test:ai`) hasn't been run since the prompt and tools grew. The owner asked to skip it until the components are agreed.

## Order of work

Nothing here is optional. This is only the order.

1. Done: project setup, settings, database, files, sign-in and permissions
2. Done: the AI loop, and proof that it can write and change modules that load and save real records
3. Partly done: family records and the calculations
4. Next: the component list, agreed with the owner
5. Components, pages, experiences and the sample family
6. The Will Planner, when the owner's design arrives

## Notes for the next agent

Write here only what can't be learned from the code or docs: why something odd was done, what was tried and failed, and what is half finished.

- TypeScript stays on 6.0: Next's lint package doesn't accept 7 yet.
- npm skips install scripts unless they are listed in `allowScripts` in `package.json`.
- Deciding what a request means runs with the model's thinking turned off. Left on, DeepSeek used its whole answer to think and never gave one.
- The AI copies and adds to what it is shown. It once shared a child's tracker with everyone without being asked, so the rule about sharing is in both the prompt and the tool.
- Some files are named `tables.ts` but imported through a small file beside them, such as `server/permissions/things.ts`. Those hold no contents and are the only tables other parts may join to.
- A list says it's empty for a moment while it loads, because OpenUI shows the default value first.
- The Owner and OwnerDelegate putting a module on someone's home works. Others asking first isn't connected to approvals yet.
- The starting list of blocked subjects and the age bands aren't in `config/limits.ts` yet. The list is waiting for the owner; the bands come with children's features.
