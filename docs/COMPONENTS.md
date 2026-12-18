# WidToday: components

The owner agreed how components are divided and which open source they use. The exact list is in the code, one file for each library, and `npm run generate` writes it out for the prompts.

## One registry

Every component WidToday registers with OpenUI has one entry in `components/registry.ts`. It says the component's tier, the capability it gives, whether it holds others or draws a card of its own, whether it acts by itself when pressed, which of its lists go together, and its safety rules. What the AI is offered, what a Card may hold and what a new program may not use are worked out from there, never written twice. The file has no React in it, so the server and the checker read it too.

| Tier | What | Offered to the AI |
|---|---|---|
| **Core** | Layout (`Section`, `Row`, `Stack`, `Tabs`, `Tab`, `Card`), words and values (`Heading`, `Facts`, `Amount`, `Soon`, `Quote`, `Lines`, `Text`, `Stat`, `Badge`, `Callout`, `Empty`, `Divider`), presses and inputs (`Button`, `TextBox`, `Choice`, `Switch`, `Slider`, `DatePicker`, `CheckItem`, `Rating`) | Always |
| **Capability** | A general behaviour with its own state, media or flow: records, charts, people, time, media, deciding together, simple mode, starting things, family history, check-ins, who sees it | When a domain in the request needs it |
| **Surface** | The vocabulary of one kind of experience (story, Discover, Make, treasure, page, planner) | Only on that surface |
| **Root** | `Panel`, the sixteen family-life roots, and each experience's root | Its surface only |
| **Legacy** | The 34 ready-made topic cards, and Discover's earlier parts | Never |

`tone` (`normal`, `good`, `bad`), `accent` and the icon names are defined once in `components/tokens.ts`.

## The libraries

| Library | Root | Where it is |
|---|---|---|
| The everyday screen | `Panel` | `components/basic`, built in `components/library.ts` |
| Sixteen sides of family life | `HouseBook`, `CareRota`, `MoneyMap`, `KeepingShelf`, `LongStory`, `RecipeBook`, `YearOfUs`, `DigitalShelf`, `Letters`, `TreeBook`, `SchoolRun`, `PetPlan`, `FamilyCouncil`, `Skills`, `Borrow`, `Gifts` | `components/life`, from the list in `shared/life.ts` |
| Picture book | `SketchbookStory` | `components/experiences/book` |
| Slideshow | `SlideStory` | `components/experiences/slides` |
| Dream | `DreamStory` | `components/experiences/dream` |
| Story with choices | `GuidedStory` | `components/experiences/guided` |
| Discover | `Discovery` | `components/experiences/discover` |
| Make and keep | `Creation` | `components/experiences/make` |
| Treasured object | `TreasuredObject` | `components/experiences/treasure` |
| The private planner | `PlanHome` | `components/plan`, loaded only by the planner's own page |

Each library has two outputs:

- **The render library** holds everything, legacy included, so every saved screen opens. The renderer still knows every component with its props in the same order.
- **The offer** has no legacy, and only the core and the capabilities of the domains the request needs (`agent/prompt/library.ts`). It feeds the prompt and the checker's `allowed` set. A screen being changed is also offered what it already has, so a change never takes anything from it.

Each side of family life keeps its own root, picture and colour. Its library holds the core, its own capabilities (`capabilities` in `shared/life.ts`) and every part it was first made with, so its saved screens open. Its offer drops the ready-made cards among those parts.

## Compose first

The AI builds a card or a screen by combining pieces. It never writes code and never defines a component.

| Piece | What it is for |
|---|---|
| `Card` | One card that holds pieces, Rows and Stacks, with an optional action. It may lead with a drawn `picture` of a place, or be `compact` for long lists |
| `Heading` | A title, a quiet line under it, and one sign: a named icon, a person's face, or nothing |
| `Facts` | Labels with their values, words or numbers. A value can be people, shown as their faces |
| `Amount` | One amount that should stand out, with a quiet label. Money is written with `@Money` |
| `Soon` | How far away a row's date is: Today, Tomorrow, In 3 days, 2 days ago. Worked out on the person's own device |
| `Quote` | Someone's own words, from a row, with their face |
| `Lines` | A short list of lines inside a card, numbered or not, without ticks |
| `Cover` | Who does something and who could step in. An empty place says **Nobody**. It is the people capability |

A piece that is empty draws nothing, so leaving one out leaves no gap.

### The same names and order everywhere

- A piece says what it is about first, then what it means, then its tone, then its action.
- `tone` is `normal`, `good` or `bad`.
- `accent` is `plain`, `money`, `care`, `family`, `story` or `urgent`. There are no free colours.
- `icon` is one of `home`, `money`, `care`, `family`, `paper`, `key`, `pet`, `gift`, `story`, `date`, `warning`, `info`, `school`, `food`, `car`, `health`, `repairs` or `travel`. There are no free icons.
- Only a short list of sizes exists: `normal` and `large` on `Amount`.
- Every prop name keeps its meaning from one piece to the next.

### How they nest

| Holder | May hold |
|---|---|
| `Panel` | Everything, and it is always the root |
| `Section` | Pieces, Cards, Rows, Stacks, Tabs |
| `Tab` | The same as a Section |
| `Row` | Two to four pieces or Cards, side by side |
| `Stack` | Pieces or Cards, under each other |
| `Card` | Pieces, Rows and Stacks, never anything that draws its own card |
| A piece | Nothing |

A Card may never sit inside another Card, and never holds a part that draws a card of its own (such as `StartCard`, `VoteCard` or a ready-made card), directly or through any Row or Stack. The registry says which parts draw their own card; the checker enforces it on every new program. The renderer's own shapes stay wide so saved screens open. In the prompt, a Row or Stack names `Card` among what it holds, never `any`. A general Card takes its own line in a Panel, Section or Stack; two go beside each other in a Row. A card has at most one main button; the checker counts them.

### Pressing a card

- With an `action`, the whole card opens it. There is a real button over the card, so a keyboard and a screen reader can reach it, and the arrow in the corner shows that it opens.
- Any `Button` inside the card still works by itself. Pressing one does not press the card.
- With `doing`, a button at the bottom does the action instead.
- Without an action, a Card is only something to look at.

### While it arrives

- A piece with nothing to say draws nothing.
- A Card with no children yet draws nothing. Once one piece arrives, it draws, and the pieces after it are added in place.
- Nothing blinks, and nothing acts until the screen has passed its checks. `usePress` refuses while the screen is arriving or changing, so every part that presses obeys one rule.
- A Card arrives with a short fade and rise, with Motion. A tick lands with a small bounce. Nothing moves for someone who asked their device for less movement.

### Size

Layout follows the space a holder has, by container queries, from 390 px to desktop. On a phone, facts put their labels above their values, and two Cards in a Row go under each other. At desktop width, a Row keeps two to four things beside each other.

## The catalogue as it stands

`components/basic` holds one React component for each part.

- `pieces.tsx` holds the composable pieces: Card, Heading, Facts, Cover, Amount, Soon, Quote and Lines.
- `layout.tsx` builds Stack, Row, Section, Tabs and Tab once, and the Card for each library.
- `components.tsx`, `family.tsx`, `family-parts.tsx` and `catalogue.tsx` hold the rest. `components.tsx` groups them for the prompt by tier and capability.
- **Ready-made topic cards are legacy** (BillCard, PetCard, KeepsakeCard, MedicineCard, DutyCard, GiftCard, ChapterCard and the rest, 34 in all). They stay registered with their props in order and their old look, so a saved screen opens exactly as it was. They are never offered, and the checker refuses them in a new program unless the screen being changed already had them. No topic card is added.
- `Empty` may show a drawn `picture` of a place above its words.

## What every component must do

1. **Work with anything around it.** It fits a phone, a wide screen, a small module and a full page.
2. **Survive missing data.** Values can be empty while loading. Show a calm waiting state, never an error.
3. **Adapt to its content.** A chart scales, text wraps, a camera zooms to fit everything in the scene.
4. **Explain an empty state.** Say what belongs here and offer one way to begin.
5. **Protect itself.** OpenUI doesn't check nesting, so the server checks what each holder may hold.
6. **React live.** If a value can change, the change is visible and animated.
7. **Be usable by everyone.** Large touch areas, keyboard use, readable contrast, reduced motion, a text version of anything visual.
8. **Never fetch, save or decide permission itself.** It shows what it's given and reports what the person did.

## Never change a saved screen

Saved screens store values by position. Never reorder or remove a prop. Add a new one at the end, and give a new required one a default.

## Safety for any card

The three rules that lived in topic cards now hold for any card, whatever it is built from:

- Never show a password, a code or what a paper says. No tool a screen or the AI can read returns one.
- Never suggest a dose. A medicine shows only what was recorded, from its row.
- Never say who a treasured thing goes to outside the private planner. No tool outside the planner returns a recipient.

Each is enforced in the tools' outputs, which a test reads field by field, and checked again by the checker where the AI writes words (`unsafe-words`).

## Using open source

Build on strong libraries for solved problems and spend the effort on what makes WidToday special. This includes the shell: don't write layout, bars, sheets or dragging ourselves. Checked as maintained: shadcn/ui, Motion, Victory, 8bitcn/ui (retro stories), react-insta-stories (self-playing stories), wavesurfer.js, Yet Another React Lightbox, Schedule-X, rrule, d3-force, Tone.js, DiceBear, Astronomy Engine, Rapier. Keep licence notices with any code that is copied. `vendor/` holds copied open source with its licences. Canvas UI may be used inside an app but not sold as a library.

Spectacle has been removed. The slideshow is built on Motion, and saved slideshows keep working because the component names and their order are unchanged.

## 3D

React DOM draws the page. Inside `Scene3D` there is one `<canvas>`, and React Three Fiber draws the 3D things in it. HTML can't go inside the canvas, and 3D things can't go outside it. Both sides share the same live values.

Versions: `@react-three/fiber` 9.8.2 (needs React 19, below 19.4), `three` 0.187, `@react-three/drei` 10.7.9.

Rules:

- One live scene on a page. Lists show a picture instead.
- Load the 3D code only when a scene first appears.
- Pause when off screen, and release everything when removed.
- Draw labels inside the scene, not as HTML over it.
- Give every scene a description and a way to get the same information without 3D.
- The AI can control only what a component exposes: names, colours, sizes, distances, speeds. To let it do more, add a prop.

## Pieces that open and keep things

`Shelf`, `StartCard` and `FamilyFaces` open things; `RecordVoice` and `AddPhoto` keep a file and put its id in a `$variable`. They only report what was pressed, through `components/doing.ts`. The app does it and checks it.

Told stories and adventures print from the same program. Inside `Printing`, each story library lays its pages out flat, one to a sheet.

## What has been looked at, and what has not

- Every ready-made card, all sixteen life libraries and the simulator were opened in a browser at 390 px, and some at desktop width, on 17 December 2026.
- On 18 December 2026 a temporary gallery showed the new pieces (Soon, Quote, Lines), a Card with a picture, compact cards, an Empty with a picture, and every domain example, at 390 px and 1280 px. Everything fit both widths. It was deleted.
- Every legacy topic card, each of the sixteen roots with every part it was first made with, and Discover's earlier parts are written into a saved program and drawn through OpenUI's Renderer in `tests/unit/saved-screens.test.tsx`.
- `tests/unit/runtime.test.tsx` presses a screen in a test DOM: nothing acts while it arrives or changes, and typed words stay through a change.
- The real AI composed cards from the pieces on 18 December 2026; the counts are in `PROGRESS.md`.
- There is no test of how the pieces look. They were looked at.

## Lessons from the first components

- A wheel or a gear in a `Model` faces whoever looks. When it lay flat until it was turned, the AI got its size wrong.
- An open sheet, book or slideshow must leave nothing reachable behind it. Closed sheets are empty.
- Sketchbook shows the blank inside of its cover on a phone, so Next goes straight to page 1.
- Moving paper runs at 5 frames a second without a graphics chip. It measures itself once and stays still where it is slow.
- Newer browsers return a promise from `scrollIntoView`. An effect must not return it.
- A chart crashed because its numbers were empty for a moment while loading.
- The Sun had a line through it because any tilt, even 0, drew an axis. Treat 0 and "not given" as different.
- Planets left the picture because the camera was fixed. The camera should fit its content.
- The timeline's own animation hides each moment until it is scrolled to. It is off, or the page can look blank.
- The family tree library draws from one person outwards, and can't show an aunt and the in-laws together. Pressing a face draws it again around them.
- A 3D canvas sometimes stayed blank until it measured itself again after the page settled.
- HTML labels over a scene caused an error when the screen was replaced.
- A new Cover reused an old `wt-cover` class name and was drawn over the whole page. A new part must not borrow a class name that an older part already uses.
- A list says it's empty for a moment while it loads, because OpenUI shows the default value first.
- To look at every card at once, make a page outside `(rooms)` that gives `ProgramView` a program for each, and delete it afterwards.
- OpenUI 1.3.0 doesn't load queries or register saves while a screen streams. A press in an arriving screen could still ask WidToday something or open a module, which is why `usePress` refuses too.
- A test DOM can't finish Motion's web animations, so the DOM tests ask for less movement.
