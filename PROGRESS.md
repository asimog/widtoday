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

- **Streaming was checked with a stand-in for the AI.** A new screen grew line by line in an empty chat. A change kept the whole open screen until its new lines began, then grew without shrinking or blanking. Typed text survived both a change and a mended replacement. Two bugs were fixed: a change look showed a half-arrived copy because the old screen was matched by only its first 200 letters, and a screen being changed was parsed as finished. A new unrelated screen now keeps the old one visible until it is saved.
- **The planner was checked again.** Dragging Grandpa onto Aarav in a real browser made the line "Grandpa looks after Aarav" and changed what is left to settle. The page was looked at on desktop and as Raj. Printing found a blank page, because the Renderer wraps the picture; the print stylesheet now shows only the one-page summary, and a real browser print produced it. A child, a grandparent and another adult each got no planning row, the same "There's nothing here" address, no search result and no planning resource. What the two write about their plans in an ordinary chat is still plain text; the options are in `DECISIONS.md` and need the owner's choice.
- **Screens compose from pieces.** `Card`, `Heading`, `Facts`, `Cover` and `Amount` are in `components/basic/pieces.tsx`. A Card holds pieces, Rows and Stacks; a Row or Stack holds pieces and Cards; a Card inside a Card is refused, directly and through a holder. A Card with an action opens when pressed, and a Button inside still works by itself. The six named accents, twelve named icons, two sizes and three tones are the only choices.
- **The pieces are offered in the everyday library and all sixteen family-life libraries.** The prompt groups now put composing first, say what a good card is, and include two neutral composing examples. The old ready-made cards still come after the pieces and keep their exact look, so saved screens open as they were.
- **The pieces were looked at** in a temporary gallery at 390 px and desktop width: each alone, in every holder, with long words, with parts missing, half streamed, ten cards made only from pieces, and the old cards beside them. The gallery was deleted. This found a class name clash (`wt-cover`) and a card-grid rule from the old cards, both fixed.
- **Tests now hold the nesting rules, the refusal of a Card inside a Card, a program cut off after any line, and the old cards still passing.**
- **Autofix is in experiences, story scenes and the planner.** An experience or a story scene is checked after its stream ends; if the language is broken, the joined program goes to the repair service once, and only then is the AI asked once more. A playable story's plan is a tool call, so it keeps its three attempts. The planner checks against its own spec, mends once, and sends the mended program after a marker so `PlanScreen` replaces what it streamed. Only the program goes to the service, never the person's words. The repair price is held back and settled. Tests use a stand-in for mended, unmendable, failing, stopped and no planner words kept.
- **`npm test` passed 359 tests on 17 December 2026.**
- **The docs now describe the code.** Every file in `docs/` was checked against the code, not against `PLAN.md` or this file. `PLANNING.md` was rewritten: the planner is built as one living picture and one box, not six parts waiting for a design. `COMPONENTS.md`, `CHAT.md`, `OPENUI.md`, `DESIGN.md`, `PAGES.md`, `EXPERIENCES.md`, `EVERYDAY.md`, `GRANDPARENTS.md`, `FAMILY.md`, `PERMISSIONS.md`, `BACKEND.md`, `DEMO.md`, `VISION.md` and `DECISIONS.md` were corrected. Each says plainly what has not been tried.
- **The chat rule in `AGENTS.md` was corrected to the owner's meaning.** Every AI answer is OpenUI Lang rendered by the OpenUI renderer, with a root component and at least one action. A short line, prose or a single card is not the answer. Lines and cards are the app asking, confirming or reporting something around the answer.
- **Three open questions were added to `DECISIONS.md`:** whether the ready-made topic cards stay, whether the planner stays a page or becomes a chat for each of the two, and whether stand-ins chosen in the planner stay private.
- **The OpenUI skill was installed** in `.agents/skills/openui`, and a copy is in `.claude/skills/openui`.

## Left to do, in the owner's order

1. Remove `public/space` once the simulator's solar system is good enough.
2. Bring five old scripts up to date: `test:new-home`, `test:browser`, `test:screens`, `test:ai`, `test:ai:screens`. `test:screens` still presses the old planning form.
3. Only then: real-AI tests, starting with whether the AI builds good cards from the pieces; then the real repair service, a real phone, deploy and the video.

## What exists

- `npm test`: server and shared code on the in-app database. 359 tests passed on 17 December 2026, after the composable pieces and the repair tests were added.
- `npm run test:browser`, `test:screens`, `test:new-home`, `test:chat`, `test:ai:screens`: real browsers. The first four of the named five still press the Ask button, which is gone; `test:screens` also presses the old planning form.
- The app: five pages, chats with live screens, the sixteen family-life libraries, the catalogue, the simulator, stories, the maker, the family feed and the private planner.

## Known problems

- The five old browser scripts are out of date (see above).
- The checker requires a root and something to use, but it does not yet require an action, as `AGENTS.md` says an AI answer must have. A read-only screen can pass today. This is the next rule to enforce, and it will need the examples and old screens checked.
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
