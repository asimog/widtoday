# WidToday: progress

Keep this short. Update it at the end of every working session, so the next agent can start here. Replace old notes; don't pile them up.

## Working now

The combined plan of 17 December. It is in `PLAN.md`, on the owner's computer only (git ignores it). Entries close on 20 December 2026.

**Owner's rules for this work**

- Screens and experiments stream straight from the AI. Nothing is run or judged before someone sees it. A trial run was built and taken out again.
- Build the component catalogue first, then build everything else from it.
- No tests with the real AI until all the app code is finished. Don't keep writing made-up family examples.
- The Will Planner is never a form.
- Speech, AI pictures and a reading voice are deferred. (The owner said "no reading voice", so the read-aloud button is gone.)

## Just finished

- A chat with WidToday is one screen and the box (`app/shell/chat/Stage.tsx`). What else can be done is in "…". People's messages to each other are still listed. Something about another subject takes the screen's place and the old one can be brought back; in a thing's own chat it moves to a new private chat.
- All stories are read in the chat and fit a phone. Spectacle is gone; slideshows use Motion.
- The simulator: `shared/lab` (movement, planets, amounts, wheels, heat, electricity, light, ripples, gas), drawn by `components/experiences/lab*.ts(x)`. Tested against textbook sums in `tests/unit/lab.test.ts`.
- The catalogue: `components/basic/catalogue.tsx`, about 60 cards, with 16 new kinds of record in `shared/creations.ts` and the `list_duties` tool.
- Sixteen experience libraries, each with its own root, from one table in `shared/life.ts`.
- One more try when the AI goes quiet (`agent/patience.ts`); one request can't make the same list twice; a group passes to the grown-up in it longest; live updates on for chats; retelling a changed story keeps its choices.

## Left to do

1. Make the catalogue's components and the whole app look and feel better. The owner asked for this, and gave two references: OpenUI's Material UI design-system example, and the `moi` repository. No catalogue card has been looked at in a browser yet.
2. The planner: the three kinds of decision, the picture, the Run, "only me", the one-page summary and the private `plan` library. Not started; `shared/planning.ts` and the form in `app/(rooms)/more/planning` are still the old ones.
3. Remove the old solar system viewer in `public/space`, once the simulator's is judged as good. Old science components are kept only so saved screens open.
4. Bring five old test scripts up to date: `test:new-home`, `test:browser`, `test:screens`, `test:ai`, `test:ai:screens`.
5. Update `docs/` (CHAT, EXPERIENCES, COMPONENTS, PAGES, PLANNING, DECISIONS) and the chat rule in `AGENTS.md`. They still describe the app before this work.
6. Then test with the real AI, try it on a real phone, deploy, and record the video.

## What exists

- `npm test`: server and shared code on the in-app database. Also passed on Postgres 18 on 17 December.
- `npm run test:browser`: setting up a home, joining, approvals, pausing and privacy, in real browsers with one real AI request.
- `npm run test:screens`: opens every screen as each person at phone size, then stops the server and checks what still opens. Fails on browser errors, anything too wide, or an empty page.
- `npm run test:new-home`: a brand-new home from its first minute with the real AI and no sample data: setting up, asking, stories, the shelf, the week. This is the one to run first.
- `npm run test:ai:screens`: presses every card, makes an app and reads an adventure to its end, with the real AI.

## Known problems

- `test:new-home`, `test:browser`, `test:screens`, `test:ai` and `test:ai:screens` still press the Ask button, which is gone. They need rewriting for the chats. `test:chat` covers much of the same ground.
- Since the trial run was removed, an experiment can be well written and still show the wrong thing. Before that the AI once dropped a heart on the grass to show a heartbeat. The prompt now says not to; nothing checks it.
- Streaming a change into an open screen, the 16 libraries and the catalogue's cards have passed tests but have not been tried with the real AI or looked at.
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
