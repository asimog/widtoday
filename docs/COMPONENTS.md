# WidToday: components

The owner agreed how components are divided and which open source they use. The exact list is in the code, one file for each library, and `npm run generate` writes it out for the prompts.

## The type of experience decides the components

**Not experiences**

| Part | What it covers |
|---|---|
| Shell | Layout and arrangement. Stable, but its style can change |
| Family life | Feed, albums, self-playing family stories, lists, trackers, charts. Mostly 2D. No 8-bit, 3D or anime.js; GSAP is allowed |
| Show and change, basics | Text, numbers, buttons, boxes and sliders for the shell and family life |

**Experiences.** Each has its own library and its own root, and the AI sees only that one.

| Experience | What it covers |
|---|---|
| Told story | Three separate libraries: picture book, slideshow, dream |
| Story with choices | Words, a scene and two choices |
| Characters and art | A shared group used inside the story libraries, drawn by code |
| Discover | Two or three existing simulation engines of its own |
| Make and keep | Its own library for making things |

## The libraries

| Library | Root | Built on | Style |
|---|---|---|---|
| Shell (not AI-written) | none | Konsta UI, react-grid-layout, Tailwind, lucide | Calm, flat |
| `components/basic` | `Panel` | cult-ui's tabs and rolling number, recharts, react-photo-album, Yet Another React Lightbox, react-insta-stories, react-rewards, react-vertical-timeline-component, react-family-tree | Flat 2D |
| `book` | `SketchbookStory` | @lassfar/sketchbook, GSAP | Storybook drawing |
| `slides` | `SlideStory` | Spectacle, Motion | Comic drawing |
| `dream` | `DreamStory` | Canvas UI | Ink drawing |
| `guided` | `GuidedStory` | 8bitcn, with Sacred as a second look; anime.js | Pixel or scratchboard drawing |
| `discover` | `Discovery` | Matter.js, 3Dmol, a ready-made solar system, fact cards, formulas with a moving picture each; and our own 3D in React Three Fiber, eased by anime.js: an engine, a heart, a volcano, space from the Moon to Andromeda, and `Model`, which the AI builds from simple moving parts | Its own engines |
| `make` | `Creation` | decoupage, react-sketch-canvas, Tone.js | Paper |
| `treasure` | `TreasuredObject` | React Three Fiber, drei | A 3D model the AI builds from simple solids |

Scenes and people are one shared group, `components/art`, drawn by Anidoodle in five styles. The same name always looks the same, in every style. What the family drew wins, and the story decides the age, so Grandpa can be a boy. The shell uses the same drawings for faces, cards and the picture on each home.

Component names say what they are, so the AI can't mix two libraries up.

## What must not share an experience

Tested together in a browser on 16 December 2026:

| Together | What went wrong | So |
|---|---|---|
| anime.js and GSAP on one element | One undoes the other's movement | Never two engines on one object |
| decoupage inside Sketchbook or react-grid-layout | Pieces can't be picked up, or move twice as far | decoupage stays in `make` |
| react-insta-stories inside a book | A tap turns the book's page, and sliders can't be dragged | Family life only |
| Spectacle beside anything | It takes the window and the page's address | A page of its own |
| Sacred's and Tailwind's page-wide styles | Each restyles everything | Sacred only through its own small style files |

Anidoodle worked in all of them.

## What every component must do

1. **Work with anything around it.** It fits a phone, a wide screen, a small module and a full page.
2. **Survive missing data.** Values can be empty while loading. Show a calm waiting state, never an error.
3. **Adapt to its content.** A chart scales, text wraps, a camera zooms to fit everything in the scene. This is better than adding rules to the prompt.
4. **Explain an empty state.** Say what belongs here and offer one way to begin.
5. **Protect itself.** OpenUI doesn't check nesting, so a container ignores children it can't show.
6. **React live.** If a value can change, the change is visible and animated.
7. **Be usable by everyone.** Large touch areas, keyboard use, readable contrast, reduced motion, a text version of anything visual.
8. **Never fetch, save or decide permission itself.** It shows what it's given and reports what the person did.

## Using open source

Build on strong libraries for solved problems and spend the effort on what makes WidToday special. This includes the shell: don't write layout, bars, sheets or dragging ourselves. Checked as maintained: shadcn/ui, Motion, Victory, 8bitcn/ui (retro stories), react-insta-stories (self-playing stories), wavesurfer.js, Yet Another React Lightbox, Schedule-X, rrule, d3-force, Tone.js, DiceBear, Astronomy Engine. Keep licence notices with any code that is copied.

## 3D

React DOM draws the page. Inside `Scene3D` there is one `<canvas>`, and React Three Fiber draws the 3D things in it. HTML can't go inside the canvas, and 3D things can't go outside it. Both sides share the same live values.

Versions: `@react-three/fiber` 9.8.2 (needs React 19, below 19.4), `three` 0.187, `@react-three/drei` 10.7.9, `@sparkjsdev/spark` 2.4.0 for captured real places.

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

`Section`, `Row`, `Tabs` and `Tab` hold other parts. What they may hold is decided once, in `components/basic/layout.tsx`. `componentGroups` sort the library by what each part is for and say which of two similar ones to use.

## What moves in a scene

Every place has something that moves by itself, such as snow, waves, fireflies or a ship's lights. It is on a layer of its own, `components/art/living.tsx`, so no animation engine touches it and the AI never has to ask for it.

## Lessons from the first components

- A wheel or a gear in a `Model` faces whoever looks. When it lay flat until it was turned, the AI got its size wrong.

- An open sheet, book or slideshow must leave nothing reachable behind it. Closed sheets are empty.
- Sketchbook shows the blank inside of its cover on a phone, so Next goes straight to page 1.
- The solar system ignores a press while it starts, so the choice is repeated until it holds.
- Moving paper runs at 5 frames a second without a graphics chip. It measures itself once and stays still where it is slow.
- Newer browsers return a promise from `scrollIntoView`. An effect must not return it.

- A chart crashed because its numbers were empty for a moment while loading.
- The Sun had a line through it because any tilt, even 0, drew an axis. Treat 0 and "not given" as different.
- Planets left the picture because the camera was fixed. The camera should fit its content.
- The timeline's own animation hides each moment until it is scrolled to. It is off, or the page can look blank.
- The family tree library draws from one person outwards, and can't show an aunt and the in-laws together. Pressing a face draws it again around them.
- A 3D canvas sometimes stayed blank until it measured itself again after the page settled.
- HTML labels over a scene caused an error when the screen was replaced.
