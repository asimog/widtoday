# WidToday: components

**The full component list comes after the backend and business logic are working.** This doc holds only what every component must follow. Don't treat the examples as a final list.

## Four layers

| Layer | Purpose | Examples used so far |
|---|---|---|
| Layout | Arrange things | `Page`, `Module`, `Panel` |
| Basic pieces | Show or change one thing | `Stat`, `Slider`, `BarChart`, `AddBox`, `CheckItem` |
| Family components | A ready piece of family life | to be decided |
| Experience components | Stories, books, simulations, 3D | `Scene3D`, `Ball3D`, `Ring3D` |

Each job gives the AI only the layers it needs: layout to arrange a page; the first three for a family module; all four for an experience.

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

Build on strong libraries for solved problems and spend the effort on what makes WidToday special. Checked as maintained: shadcn/ui, Motion, Victory, 8bitcn/ui (retro stories), react-insta-stories (self-playing stories), wavesurfer.js, Yet Another React Lightbox, Schedule-X, rrule, d3-force, family-chart, Tone.js, DiceBear, Astronomy Engine. Keep licence notices with any code that is copied.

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

## Lessons from the first components

- A chart crashed because its numbers were empty for a moment while loading.
- The Sun had a line through it because any tilt, even 0, drew an axis. Treat 0 and "not given" as different.
- Planets left the picture because the camera was fixed. The camera should fit its content.
- A 3D canvas sometimes stayed blank until it measured itself again after the page settled.
- HTML labels over a scene caused an error when the screen was replaced.
