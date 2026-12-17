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

The plain parts (`PLAIN` in `shared/life.ts`) are in every family-life library. Each side of life also names only its own cards, so the AI can't mix two sides up.

## The catalogue as it stands

`components/basic` holds one React component for each part. The parts are grouped into:

- **Plain parts:** Text, Stat, Button, TextBox, CheckItem, Slider, BarChart, Item, Choice, Table, Panel, Section, Row, Stack, Tabs, Divider, Badge, Empty, Photo, Sparkline, DatePicker, Callout, PhotoCard, People, Switch, Rating, Steps, Countdown, PartsChart.
- **Family parts:** FamilyFaces, FamilyTree, FamilyStories, PhotoAlbum, Recording, RecordVoice, AddPhoto, StartCard, VoteRow, Shelf, Timeline.
- **Ready-made cards:** one for each subject, such as BillCard, PetCard, KeepsakeCard, MedicineCard, DutyCard, GiftCard and ChapterCard. There is no general Card the AI can compose with. Each ready-made card is built on one shared `Card` in `components/basic/card.tsx`, which the AI cannot use.
- **Layout:** `Stack` holds single parts under each other. `Row` holds up to four single parts side by side. `Section` holds those and Rows. `Tabs` holds Tabs, and a Tab holds the same. Nothing can nest further. The rules live in `arranging()` in `components/basic/layout.tsx` and `stackOf()` in `catalogue.tsx`.

This is the code as it is. Making a general Card and composing screens from smaller pieces is the next piece of work; the owner has asked for it.

## What every component must do

1. **Work with anything around it.** It fits a phone, a wide screen, a small module and a full page.
2. **Survive missing data.** Values can be empty while loading. Show a calm waiting state, never an error.
3. **Adapt to its content.** A chart scales, text wraps, a camera zooms to fit everything in the scene. This is better than adding rules to the prompt.
4. **Explain an empty state.** Say what belongs here and offer one way to begin.
5. **Protect itself.** OpenUI doesn't check nesting, so a container ignores children it can't show. The server checks nesting too.
6. **React live.** If a value can change, the change is visible and animated.
7. **Be usable by everyone.** Large touch areas, keyboard use, readable contrast, reduced motion, a text version of anything visual.
8. **Never fetch, save or decide permission itself.** It shows what it's given and reports what the person did.

## Never change a saved screen

Saved screens store values by position. Never reorder or remove a prop. Add a new one at the end, and give a new required one a default. The same prop name keeps its meaning everywhere.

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

## Arranging

`Panel` is the root and holds everything. `Section`, `Row`, `Stack`, `Tabs` and `Tab` hold other parts. What each may hold is decided in `components/basic/layout.tsx` and `catalogue.tsx`, and the server checks it again. `componentGroups` sort the library by what each part is for and say which of two similar ones to use.

## What is drawn

Scenes and people are one shared group, `components/art`, drawn by Anidoodle in five styles. The same name always looks the same, in every style. What the family drew wins, and the story decides the age, so Grandpa can be a boy. The shell uses the same drawings for faces, cards and the picture on each home.

Every place has something that moves by itself, such as snow, waves, fireflies or a ship's lights. It is on a layer of its own, `components/art/living.tsx`, so no animation engine touches it and the AI never has to ask for it.

## What has been looked at, and what has not

- Every ready-made card, all sixteen life libraries and the simulator were opened in a browser at 390 px, and some at desktop width. That was on 17 December 2026.
- There is no test of how the cards look. They were looked at.
- The ready-made cards, the life libraries and the composed pieces have **not been tried with the real AI**. What the AI writes from these parts has only been tested with hand-written programs or a stand-in.
- The `Model` in Discover is as good as the AI's idea of the thing. It is called a simplified model on screen, and nothing checks the mechanics.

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
