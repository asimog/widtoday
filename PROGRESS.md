# WidToday: progress

Keep this short. Update it at the end of every working session, so the next agent can start here. Replace old notes; don't pile them up.

## Working now

Everything in the docs that was found missing is built, except the Will Planner, which waits for its design. Entries close on 20 December 2026. Left for the submission: deploy, record the video, and try it on a real phone.

## Just finished

17 December 2026, later: the app was rebuilt around chats, on OpenUI's Agent Interface. `docs/CHAT.md` says how it works.

- A household chat, each person's own chat with WidToday, a chat for every module, app and story, and chats with several people. Answers stream in, and carry on while someone looks at another page.
- WidToday now does things in the family's records ("add eggs"), not only makes screens. `agent/operate.ts` runs the same tools a screen uses, as the person asking.
- "What our home knows", and keeping a message as a decision, a fact or a memory.
- Explore for each kind of person, a wide layout with a toolbar that hides, and Made here.
- Twelve more components, one list of allowed ones, contract limits and story lengths that are really checked.
- 3D in Discover: an engine, a heart, a volcano, space, and models the AI builds. A moving picture for every formula. Scenes that move.
- `npm run test:chat`: 29 steps in real browsers with the real AI, phone and desktop. All passed.

Earlier the same day:

17 December 2026:

- A new home: one sentence about the family, then the AI writes each person's first modules. "Try asking", "Reset my page" with Undo, and offers to tidy what isn't used.
- The family tree and timeline, the page two people share, the Family Storybook, and the week as a story. All are OpenUI programs the AI can change.
- Treasured objects the AI builds from solids, to turn around in 3D.
- Stories: change one, give it choices, tell an adventure as a story, print any of them. A story made from a memory links back to the voice.
- New components for the AI: Shelf, StartCard, FamilyFaces, RecordVoice, AddPhoto, Timeline, FamilyTree, and the `treasure` library.

## What exists

- `npm test`: server and shared code on the in-app database. Also passed on Postgres 18 on 17 December.
- `npm run test:browser`: setting up a home, joining, approvals, pausing and privacy, in real browsers with one real AI request.
- `npm run test:screens`: opens every screen as each person at phone size, then stops the server and checks what still opens. Fails on browser errors, anything too wide, or an empty page.
- `npm run test:new-home`: a brand-new home from its first minute with the real AI and no sample data: setting up, asking, stories, the shelf, the week. This is the one to run first.
- `npm run test:ai:screens`: presses every card, makes an app and reads an adventure to its end, with the real AI.

## Known problems

- `test:new-home`, `test:browser`, `test:screens`, `test:ai` and `test:ai:screens` still press the Ask button, which is gone. They need rewriting for the chats. `test:chat` covers much of the same ground.
- Two tests in `tests/server/experiences.test.ts` about playable stories fail. They failed before the chats were built too.
- Once in about ten runs the AI service didn't answer a small change within 240 seconds. The person is told, and nothing is lost.
- Asked for an app with a list, the AI once made two lists with the same name.
- A `Model` is as right as the AI's idea of the thing. It is called a simplified model on screen, but nothing checks the mechanics.
- Other people's messages reach an open chat within about 6 seconds, unless live updates are turned on.
- Not tried yet: photos and voice notes in the new message box, changing a story in its chat, and all of it on a real phone.
- `npm audit` reports 16 issues, 5 of them high. All come from two packages: an old `esbuild` inside `drizzle-kit`, whose server we never start, and old text and address readers inside `spectacle`, the slideshow. We give it no Markdown or code.
- The owner asked for end-to-end tests only, so `npm test` has no tests for what was added on 17 December, and hasn't been run since.
- Files in an S3 store were tested against a stand-in that doesn't check signatures. Try a real one before deploying.
- `npm run test:ai` and `npm run test:ai:backend` haven't been run since the components and screens were built.
- Nothing has been tried on a real phone yet. Moving paper in dream stories and the space view are the heaviest.
- "Saving for a trip to Japan" failed once in three real AI runs: it used the money book's name where its id belongs, twice. The app said so and kept everything safe.
- Dream stories ran at 4 frames a second, and the picture book jammed a test for minutes, when drawn without a graphics card. Browser tests now use the computer's own card, through `tests/browser/launch.ts`. Neither has been measured with it yet.
- `npm run test:new-home` passed on 17 December except two steps that weren't run after their fixes: putting a story on the shelf, and changing the page two people share.
- Spectacle and `@react-spring` ask for React 18, so npm warns. They work with 19.

## Order of work

Nothing here is optional. This is only the order.

1. Done: project setup, settings, database, files, sign-in and permissions
2. Done: the AI loop, and proof that it can write and change modules that load and save real records
3. Done: family records and the calculations
4. Done: the component list, agreed with the owner
5. Done: components, pages, experiences and the sample family
6. The Will Planner, when the owner's design arrives

## Notes for the next agent

Write here only what can't be learned from the code or docs: why something odd was done, what was tried and failed, and what is half finished.

- A hidden page must look exactly like one that doesn't exist, so `app/(rooms)/[...nowhere]` catches every unknown address. Don't remove it.
- TypeScript stays on 6.0: Next's lint package doesn't accept 7 yet.
- npm skips install scripts unless they are listed in `allowScripts` in `package.json`.
- Deciding what a request means runs with the model's thinking turned off. Left on, DeepSeek used its whole answer to think and never gave one.
- The AI copies and adds to what it is shown. It once shared a child's tracker with everyone without being asked, so the rule about sharing is in both the prompt and the tool.
- Some files are named `tables.ts` but imported through a small file beside them, such as `server/permissions/things.ts`. Those hold no contents and are the only tables other parts may join to.
- A list says it's empty for a moment while it loads, because OpenUI shows the default value first.
- Offers to put something on a page have their own table. Approvals are for a person's own actions, and here the yes comes from the person whose page it is.
- A browser always sends the versions it was showing, even when empty. Call guarded functions in tests with `{ basedOn: {} }` too, or a refused save can be missed.
- The AI once wrote its own measurements beside a trusted fact. The checker now refuses a `Fact` that isn't worked out from a `Dial`. Words in the explanation can still hold a number; only the prompt forbids that.
- A new table must belong to a home, directly or through what it points to. Otherwise the sample copies miss it, and a test says so.
- `vendor/` holds copied open source with its licences. Canvas UI may be used inside an app but not sold as a library.
