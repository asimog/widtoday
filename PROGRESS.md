# WidToday: progress

Keep this short. Update it at the end of every working session, so the next agent can start here. Replace old notes; don't pile them up.

## Working now

The combined plan of 17 December is in `PLAN.md`, on the owner's computer only (git ignores it). Entries close on 20 December 2026.

**Owner's rules for this work**

- We provide components; the AI builds the cards and screens by combining them in OpenUI Lang. It never writes code or defines a component. No ready-made card for each topic.
- Screens and experiments stream straight from the AI. Nothing is run or judged before someone sees it. Language and safety checks, Autofix and one rewrite happen after streaming.
- No tests with the real AI until all the app code is finished. Don't keep writing made-up family examples.
- The Will Planner is never a form: no fields page, no steps, no Save button, never more than one box on screen.
- No speech, AI pictures or reading voice for now.
- simulation-lab and hololab are rivals; moi is under the Elastic License. Ideas only, never code.
- Saved screens store values by position: never reorder or remove a prop, only add at the end.
- Never cut scope without the owner's words.

## Just finished

- **The docs now describe the code.** Every file in `docs/` was checked against the code, not against `PLAN.md` or this file. `PLANNING.md` was rewritten: the planner is built as one living picture and one box, not six parts waiting for a design. `COMPONENTS.md`, `CHAT.md`, `OPENUI.md`, `DESIGN.md`, `PAGES.md`, `EXPERIENCES.md`, `EVERYDAY.md`, `GRANDPARENTS.md`, `FAMILY.md`, `PERMISSIONS.md`, `BACKEND.md`, `DEMO.md`, `VISION.md` and `DECISIONS.md` were corrected. Each says plainly what has not been tried.
- **The chat rule in `AGENTS.md` was corrected.** A screen no longer has to hold an action; a short line and the screen it changed is a valid answer, and so is a card. What still fails is prose with no root.
- **Three open questions were added to `DECISIONS.md`:** whether the ready-made topic cards stay, whether the planner stays a page or becomes a chat for each of the two, and whether stand-ins chosen in the planner stay private.
- **The OpenUI skill was installed** in `.agents/skills/openui`, and a copy is in `.claude/skills/openui`.

## Left to do, in the owner's order

1. **Components that combine.** A general `Card` that holds other parts and can carry an action; the pieces now locked inside `card.tsx` (a heading, facts, who does what and who could step in, an amount); reuse the existing parts before adding any. Offer them in the module library and all sixteen libraries. Rewrite the prompt notes to compose first. Keep the old cards readable and keep offering them for now. Then a temporary gallery outside `(rooms)`, tests for nesting and cut-off programs, `npm run generate`, `npm test`, and update `COMPONENTS`, `OPENUI` and `DESIGN`.
2. **Autofix in experiences, stories and the planner**, after their streams end, with the repair price reserved and settled. Never send the person's request. Test with a stand-in for mended, unmendable, failing and stopped.
3. **Finish checking the planner:** drag again in a browser after `components/plan/picture.tsx` changed; desktop and as Raj; print the one page; check a child, a grandparent and another adult get no file or address that names it. Decide what happens to plan words written in an ordinary chat.
4. **Check streaming:** a new screen line by line, a change into the open screen without blanking it, and a mended program replacing the streamed one without a flash.
5. Remove `public/space` once the simulator's solar system is good enough.
6. Bring five old scripts up to date: `test:new-home`, `test:browser`, `test:screens`, `test:ai`, `test:ai:screens`. `test:screens` still presses the old planning form.
7. Only then: real-AI tests, starting with whether the AI builds good cards from the pieces; then the real repair service, a real phone, deploy and the video.

## What exists

- `npm test`: server and shared code on the in-app database. 344 tests passed on 17 December 2026, before the last small lint fixes.
- `npm run test:browser`, `test:screens`, `test:new-home`, `test:chat`, `test:ai:screens`: real browsers. The first four of the named five still press the Ask button, which is gone; `test:screens` also presses the old planning form.
- The app: five pages, chats with live screens, the sixteen family-life libraries, the catalogue, the simulator, stories, the maker, the family feed and the private planner.

## Known problems

- The five old browser scripts are out of date (see above).
- Since the trial run was removed, an experiment can be well written and still show the wrong thing. The prompt says not to; nothing checks it.
- The present components, the sixteen libraries, the planner, and streaming a change into an open screen have not been tried with the real AI.
- The repair service has only been tried with a stand-in; a real Autofix key is not set up.
- Once in about ten runs the AI service didn't answer a small change within 240 seconds. The person is told, and nothing is lost.
- Asked for an app with a list, the AI once made two lists with the same name.
- A `Model` is as right as the AI's idea of the thing. It is called a simplified model on screen, but nothing checks the mechanics.
- Other people's messages reach an open chat within about 6 seconds, unless live updates are turned on.
- Not tried yet: photos and voice notes in the new message box, changing a story in its chat, live updates, and all of it on a real phone.
- `npm audit` reports 16 issues, 5 of them high, from an old `esbuild` inside `drizzle-kit` and old text and address readers inside `spectacle`. `spectacle` is not used by any screen now.
- Files in an S3 store were tested against a stand-in that doesn't check signatures.
- Dream stories ran at 4 frames a second, and the picture book jammed a test for minutes, when drawn without a graphics card. Browser tests now use the computer's own card.
- Spectacle and `@react-spring` ask for React 18, so npm warns. They work with 19.
- A narration service and AI pictures exist in the code and can be turned on in settings, but the owner deferred them and no screen offers them. The reading-voice setting still appears for the Owner; whether to hide it needs the owner's word.

## Notes for the next agent

- Answers to button presses are remembered for two days. An action that says something private needs `secret: true`, or its answer is kept as plain text.
- Nothing outside `app/(rooms)/more/planning/PlanScreen.tsx` may import from `components/plan`. A test holds this, and that the planner has one box.
- To look at every card at once, make a page outside `(rooms)` that gives `ProgramView` a program for each, and delete it afterwards.
- `moi` is under the Elastic License: ideas only. OpenUI's examples are MIT.
- A hidden page must look exactly like one that doesn't exist, so `app/(rooms)/[...nowhere]` catches every unknown address. Don't remove it.
- TypeScript stays on 6.0: Next's lint package doesn't accept 7 yet.
- npm skips install scripts unless they are listed in `allowScripts` in `package.json`.
- Deciding what a request means runs with the model's thinking turned off.
- The AI copies and adds to what it is shown. The rule about sharing is in both the prompt and the tool.
- Some files are named `tables.ts` but imported through a small file beside them, such as `server/permissions/things.ts`. Those hold no contents and are the only tables other parts may join to.
- A list says it's empty for a moment while it loads, because OpenUI shows the default value first.
- A browser always sends the versions it was showing, even when empty. Call guarded functions in tests with `{ basedOn: {} }` too, or a refused save can be missed.
- The checker refuses a `Fact` that isn't worked out from a `Dial`.
- A new table must belong to a home, directly or through what it points to.
- `vendor/` holds copied open source with its licences. Canvas UI may be used inside an app but not sold as a library.
