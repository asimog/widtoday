# WidToday: components

The owner agreed how components are divided and which open source they use. The exact list is in the code, one file for each library, and `npm run generate` writes it out for the prompts.

## What the AI is offered today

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

## Compose first

The AI builds a card or a screen by combining pieces. It never writes code and never defines a component.

| Piece | What it is for |
|---|---|
| `Card` | One card that holds pieces, Rows and Stacks, with an optional action |
| `Heading` | A title, a quiet line under it, and one sign: a named icon, a person's face, or nothing |
| `Facts` | Labels with their values. A value can be people, shown as their faces |
| `Cover` | Who does something and who could step in. An empty place says **Nobody** |
| `Amount` | One amount that should stand out, with a quiet label |

A good card has one focus. The most important thing comes first, and there is at most one main button. A piece that is empty draws nothing, so leaving one out leaves no gap.

### The same names and order everywhere

- A piece says what it is about first, then what it means, then its tone, then its action.
- `tone` is `normal`, `good` or `bad`.
- `accent` is `plain`, `money`, `care`, `family`, `story` or `urgent`. There are no free colours.
- `icon` is one of `home`, `money`, `care`, `family`, `paper`, `key`, `pet`, `gift`, `story`, `date`, `warning` or `info`. There are no free icons.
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
| `Card` | Pieces, Rows and Stacks |
| A piece | Nothing |

A Card may never sit inside another Card. The shape stops it directly, and the server checks it again through a Row or Stack. A general Card takes its own line in a Panel, Section or Stack; two go beside each other in a Row.

### Pressing a card

- With an `action`, the whole card opens it. There is a real button over the card, so a keyboard and a screen reader can reach it, and the arrow in the corner shows that it opens.
- Any `Button` inside the card still works by itself. Pressing one does not press the card.
- With `doing`, a button at the bottom does the action instead.
- Without an action, a Card is only something to look at.

### While it arrives

- A piece with nothing to say draws nothing.
- A Card with no children yet draws nothing. Once one piece arrives, it draws, and the pieces after it are added in place.
- Nothing blinks, and nothing is pressed until the screen has passed its checks.

### Size

Layout follows the space a holder has, by container queries, from 390 px to desktop. On a phone, facts put their labels above their values, and two Cards in a Row go under each other. At desktop width, a Row keeps two to four things beside each other.

## The catalogue as it stands

`components/basic` holds one React component for each part. The parts are grouped into:

- **Plain pieces:** Text, Stat, Button, TextBox, CheckItem, Slider, BarChart, Item, Choice, Table, Panel, Section, Row, Stack, Tabs, Divider, Badge, Empty, Photo, Sparkline, DatePicker, Callout, PhotoCard, People, Switch, Rating, Steps, Countdown, PartsChart, Heading, Facts, Cover, Amount, Card.
- **Family parts:** FamilyFaces, FamilyTree, FamilyStories, PhotoAlbum, Recording, RecordVoice, AddPhoto, StartCard, VoteRow, Shelf, Timeline.
- **Ready-made cards:** one for each common subject, such as BillCard, PetCard, KeepsakeCard, MedicineCard, DutyCard, GiftCard and ChapterCard. They are still offered after the pieces, and are a shortcut when one fits exactly. Their insides keep their old look, so a saved screen opens exactly as it was. No new topic cards are added.
- **Layout:** `Stack`, `Row`, `Section`, `Tabs` and `Tab` are built once in `components/basic/layout.tsx`. The same builder makes the Card for each library, so a side of family life can only compose with its own parts.

`components/basic/pieces.tsx` holds the composable pieces. The old `Card` helper and the ready-made cards are in `catalogue.tsx`, and their shared bits are in `bits.tsx`.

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

## Safety in the pieces and the prompt

- Never show a password, a code or what a paper says.
- Never suggest a dose. A medicine shows only what was recorded.
- Never say who a treasured thing goes to outside the private planner. The family libraries hold no recipient.

## Using open source

Build on strong libraries for solved problems and spend the effort on what makes WidToday special. This includes the shell: don't write layout, bars, sheets or dragging ourselves. Checked as maintained: shadcn/ui, Motion, Victory, 8bitcn/ui (retro stories), react-insta-stories (self-playing stories), wavesurfer.js, Yet Another React Lightbox, Schedule-X, rrule, d3-force, Tone.js, DiceBear, Astronomy Engine, Rapier. Keep licence notices with any code that is copied.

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
- The new pieces were shown in a temporary gallery outside `(rooms)`: each alone, in every holder, with long words, with parts missing, half streamed, ten cards made only from pieces, and the old cards beside them. They were looked at at 390 px and desktop width, and the gallery was deleted.
- The tests now hold the nesting rules, that a Card inside a Card is refused, that a program cut off after any line still parses, and that screens made with the old ready-made cards still pass. `npm test` passed 351 tests on 17 December 2026.
- **Nothing has been tried with the real AI since the pieces were added.** The AI has not yet been seen composing a card from them.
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
