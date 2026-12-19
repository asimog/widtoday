# WidToday visual component improvement plan

A plan for graphics, icons, motion, 3D and selected third-party components. It is written against
the app as it is: OpenUI-first, dark by default, one CSS variable theme, anidoodle + Fluent emoji +
paper + photos + particles, and the components already registered in `components/registry.ts`.

The rule for everything below: a visual is only useful if the AI can write it as an OpenUI
component, a person can use it without being taught, and it does not start a second styling system.

---

## 1. Where the visual system is today

| Layer | What exists | What is weak |
|---|---|---|
| Home and family life | Anidoodle canvas: rooms, people, poses, feelings, day/night | Flat at large sizes, limited poses, no texture, canvas is not themeable |
| Subjects and empty states | Fluent emoji on soft colour (`EmojiArt`) | Excellent for recognition; not a scene |
| Stories | Anidoodle scenes, sketchbook page turn, pixel/comic/ink looks | Interiors repeat; faces are small; no depth |
| Discover | 3D molecules (3Dmol), R3F `inside-3d`, 2D canvas lab | Rapier is installed but unused; no 3D physics lab |
| Make | Decoupage paper, CSS 3D greeting card, drawings | No pop-up paper diorama |
| Photos and memories | `react-photo-album` + `yet-another-react-lightbox` | Not exposed as a reusable gallery component |
| Cards and lists | `Card`, `Heading`, `Facts`, `Tiles`, `Chore`, `Bill`, `Recipe`… | No person/entity card, no gallery grid, recipe is a row not a card |
| Icons | Lucide for controls, Fluent emoji for subjects, anidoodle faces | No bespoke sign set; More rows mix emoji with other icon roles |
| Motion | `motion`, `anime.js`, `gsap`, CSS | No shared durations/easings; three systems without a policy |
| 3D | R3F, drei, 3Dmol, sketchbook, CSS 3D | Scoped well, but no physics-based 3D science and no data-driven paper |

Keep: the palette, paper, emoji, sketchbook, the dark default, the one-theme rule.

---

## 2. Visual direction

**A home, not a dashboard.** Warm materials, few borders, generous type, no glassmorphism, no neon,
no second accent system. Every new surface answers: *does this belong in a house?*

- Type: the existing body face; one display weight for story titles only.
- Colour: the existing tokens. New components use `--card`, `--soft`, `--paper`, `--action`,
  `--accent-*`; never raw hex.
- Materials: paper for notes/days/made things, ink for drawings, soft shadow for cards.
- Density: a screen shows one subject and one way to act. No widget walls.
- Motion: communicates state, never decorates a static screen for more than 800 ms.
- 3D: only where depth *is* the subject: a molecule, a physics world, a page turning.

---

## 3. Motion policy (one job per library)

| Job | Use | Why |
|---|---|---|
| Mount, exit, press, shared layout, page transitions | `motion` | Already the UI system; reduced-motion aware |
| Numbers, meters, canvas lab choreography | `anime.js` | Timeline and value tweening already used in the lab |
| Scroll-linked story covers / camera | `gsap` | Only where scroll driving is needed; otherwise CSS |
| Spring joints and camera in the 3D lab | `@react-spring/three` | The one new dependency; physics is the point |
| Page turn | `@lassfar/sketchbook` | Already the signature interaction |
| Celebration | `react-rewards` | Already paper-coloured |

**Tokens** (add to `components/tokens.ts` and CSS):

```
fast 120ms  · base 220ms · slow 420ms · scene 800ms
ease-out (0.22, 1, 0.36, 1) · spring (stiffness 170, damping 22)
```

Rules: every motion has a reduced-motion branch; pause offscreen animation with
`IntersectionObserver`; never animate `width`/`height` when `transform` will do; no infinite
ambient motion behind text.

---

## 4. Anidoodle: upgrade, do not replace

**Recommendation: replace the renderer, keep the art language.**

The canvas engine already produces consistent, deterministic people and places. Throwing it away
for a component library would break the one thing that makes the home feel like *this* family.

### Phase A — SVG renderer (5–7 days)

- New `components/art/sketch/` that takes the same `Picture` input and draws:
  - layered fills with a subtle paper grain (SVG filter or a cached texture),
  - 3 stroke weights, ink colour from `--text` in light and a warm ink in dark,
  - soft contact shadows under people and furniture,
  - the same seeded determinism.
- Keep canvas for `pixel`, `comic` and `scratchboard` (their texture is the point).
- Cache rendered SVG by `JSON.stringify(picture)`; cap the cache.

Acceptance: same scenes as today, sharper at 2×, correct in both themes, no network, no layout
shift, story page turn stays under 16 ms per frame on the test phone profile.

### Phase B — more life (4–6 days)

- 2 new expressions (thinking, sleepy), 2 poses (sit, kneel).
- 6 new places: balcony, terrace, attic, nursery, workshop, bus.
- 3 time-of-day palettes that read in dark mode.
- A `Scene` `mood` prop (`calm`, `busy`, `celebration`) that changes light and props, not layout.

### Phase C — optional pencil texture (2 days)

- A `rough` variant using `rough.js` (MIT) for hand-drawn edges, cached and never animated. Only if
  Phase A still reads too clean in review. Do not add it by default.

### What not to do

- Do not install LobeHub/beUI illustrations: style, licence and bundle cost, and the AI cannot
  compose them.
- Do not use AI-generated images for UI surfaces: latency, cost, safety, inconsistency.
- Do not use 3D characters for the family: uncanny, expensive, and worse at small sizes.

---

## 5. Better icons

Keep **lucide** for controls. It is consistent, tree-shaken and already everywhere. Adding a second
stroke icon set (Phosphor, Tabler, LobeHub icons) would make the UI look assembled from parts.

Add one bespoke **home sign set** instead: 16 hand-drawn 24 px SVGs in `components/icons/` that match
the anidoodle line weight and use `currentColor`.

- Used for: domain headers, More page rows, the empty-state sign, section headings.
- Not used for: buttons, form controls, navigation chevrons (lucide stays).
- Fluent emoji stays for subjects and empty states; anidoodle faces stay for people.

Pilot: More rows + the eight household domain headers. Review before/after screenshots. If the
bespoke set does not read better than the emoji, stop and keep the emoji.

---

## 6. New components

Every one is registered in `components/registry.ts`, gets a schema, prompt notes and checker rules,
and is offered only where it belongs. Saved screens store props by position: add props at the end.

### 6.1 `PersonCard` — the EntityCard equivalent

- Tier: capability `people`, holds `card`.
- Props: `name`, `role` (in words), `under`, `photo`, `facts` (labels + values), `tags`, `action`,
  `compact`.
- Uses: `Face`/`Photo`, `Heading`, `Facts`, `Badge`, `Card`.
- Offered for: family, information, people, care.
- Replaces: the hand-built `Card([Heading…, Facts…])` patterns the AI writes today.
- Acceptance: a person is recognisable at 360 px wide; the whole card is one tap target when it has
  an action; the face is never cropped.

### 6.2 `Gallery` — ImageGrid + ImageGallery

- Tier: capability `media`, holds `card`.
- Props: `photos` (file ids), `captions`, `layout` (`rows`, `grid`, `masonry`), `action`, `label`.
- Uses: `react-photo-album` and `yet-another-react-lightbox` (both installed).
- Keyboard: arrows, Escape, focus return; alt text from captions; no autoplay.
- Acceptance: 30 photos stay smooth; the lightbox traps focus; captions are never truncated without
  a title attribute.

### 6.3 `Tiles` upgrade, not a Bento clone

Do not add a LobeHub `BentoGrid`. The AI cannot reason about a 12-column span map, and `Tiles`
already exists. Upgrade `Tiles`:

- auto-fit 1/2/3/4 columns by container width;
- the first child may span two columns when it is a `Card`;
- consistent 1rem gutters and equal row heights;
- no new component name, no migration.

### 6.4 `RecipeCard`

- Upgrade the existing `Recipe` row to a card when a photo or steps are present.
- Props: `name`, `photo`, `minutes`, `serves`, `ingredients`, `steps`, `action`.
- Uses `Photo`, `Facts`, `Lines`.
- Acceptance: reads as a recipe, not a database row; 2 ingredients visible at 360 px, the rest behind
  a details disclosure.

### 6.5 `WeatherCard` — deferred, on purpose

There is no weather data source, so a weather card today would be a mock. The app's own rules forbid
shipping a mock as done. If weather is wanted:

- add a `weather` capability backed by Open-Meteo (free, no key), with an explicit household place;
- cache 15 minutes, no device location, no tracking;
- show "Weather isn't set up" until a place is chosen;
- then the card is a `PersonCard`-sized card with today + 3 days.

Until that exists, spend the effort on `Gallery` and `PersonCard`.

### 6.6 Backgrounds: `Aurora` and `Grain`

Do not install `@lobehub/ui` for two background components. Build `components/art/backdrop.tsx`:

- `Aurora`: 3 blurred radial gradients, slow drift, stops under reduced motion.
- `Grain`: a static SVG `feTurbulence` noise overlay at 3–5% opacity.
- Allowed only on the front door, an empty Home, and an `Empty` card. Never behind a form, a story
  page, or text longer than two lines.
- Both respect the theme and keep text contrast at AA.

Acceptance: the backdrop never reduces text contrast below 4.5:1; the aurora pauses when the tab is
hidden.

---

## 7. 3D rendering

3D already exists where it matters: molecules, the inside of things, the sketchbook. The next step
is not "more 3D", it is **physics you can feel**.

### 7.1 `World3D` for Discover (8–10 days)

- A 3D option on the existing Lab, not a replacement: the 2D canvas stays the default on phones.
- R3F + `@dimforge/rapier3d-compat` (installed but unused today) for collisions and gravity.
- `@react-spring/three` for spring joints when the model wants a rope, a hinge or a soft constraint.
- Explicit controls: play/pause, reset, one slider; a meter with units.
- Lazy-load the module only when the 3D switch is pressed; DPR capped at 1.5; 30 fps fallback on
  low-end; pause when offscreen; no shadows beyond one soft directional light.
- Acceptance: a falling-ball and a pendulum experiment run at 50–60 fps on the test laptop and at
  least 30 fps on the phone profile; no layout shift when the canvas loads; every experiment has a
  2D equivalent.

### 7.2 Molecule stays 3Dmol

It works and is small. Improve labels, dark-theme atoms and a "turn it" hint; do not rewrite it in R3F.

### 7.3 Stories stay 2D

The sketchbook is the signature. 3D story scenes would slow the page turn and make the drawings
inconsistent. Revisit only if a story explicitly needs a 3D object, as a single scene inside a page.

### 7.4 Paper dioramas (optional, 10–15 days)

Papercraft is a three.js/Canvas kit, not a React component. Two ways in:

- **Standalone experience**: a hand-built `Make` mode that loads a fixed papercraft scene in an
  iframe or a dedicated route. It is not AI-authored OpenUI Lang.
- **Data-driven `PaperScene`**: a registered OpenUI component with a strict JSON spec (ground,
  palette, 5–12 pieces, one hinge) that an adapter maps onto paperkit-3d. This is the only way to
  keep the OpenUI contract. It needs an adapter and a scene compiler; estimate 2–3 weeks.

Recommendation: do the standalone experience first, only after Phases 1–2. Do not let the AI write
three.js code.

---

## 8. Third-party feasibility

| Project | Licence / stack | Verdict |
|---|---|---|
| **starc007/ui-components (beUI)** | MIT; React + Tailwind + Framer Motion; shadcn copy-paste registry | **Port selected primitives, do not install.** Copy a pattern (pill tabs, task list, animated chart) and rewrite it with our CSS variables. Installing shadcn tokens would create a second theme. |
| **LobeHub UI** | MIT; very heavy dependency tree (Emotion, StyleX, Base UI, dnd-kit, emoji-mart, markdown stack); own theming | **Do not add the package for five cards.** Rebuild EntityCard, Gallery, ImageGrid, RecipeCard and Bento with our Card/Face/Facts/Gallery. Aurora/Grain are ~60 lines of CSS/SVG. |
| **pmndrs/react-spring** | MIT; `@react-spring/web`, `/three`, `/native` | **Yes, narrowly.** Add `@react-spring/three` for `World3D` springs only. Do not adopt it for UI motion; `motion` already owns that. |
| **xikhar/papercraft** | MIT; an agent skill plus three.js/Canvas 2D libraries and templates, not an npm component | **Possible as a hand-built experience, not as an OpenUI component.** Needs a data-driven adapter for the AI to use it. |
| **Raymondbuilt/papercraft-scrollytelling** | MIT; full three.js scrollytelling engine; the Spirited Away demo is fan art and not reusable | **Possible as a standalone surface/iframe.** Not a component; assets and scene authoring are external. |
| **writeze/digital-greeting-card** | MIT; a complete 3D book website with its own content config, bake script, audio and assets | **Not a drop-in.** It is a whole site, not a component. Borrow the fold/open idea; our CSS 3D card is the lighter fit. An iframe is the only realistic reuse. |

### What "possible" means

- **beUI**: 1–3 hours per component to port; only if it earns its place.
- **LobeHub**: technically possible, but it would add a second theme and a large bundle for cards we
  can build in a day each. Not recommended.
- **react-spring**: a clean add for the 3D lab.
- **papercraft**: possible, but not as-is; the AI cannot author three.js. Budget the adapter.
- **papercraft-scrollytelling**: possible as a separate page, not a chat component.
- **digital greeting card**: possible only as an embedded site; not a component.

---

## 9. Roadmap

| Phase | Work | Effort | Why first |
|---|---|---|---|
| 0 | Motion tokens, reduced-motion audit, icon roles, bundle budget | 2–3 d | Cheap, makes every later component consistent |
| 1 | Anidoodle SVG renderer, 6 places, 2 poses/expressions | 9–13 d | The largest visible win; no new dependency |
| 2 | `PersonCard`, `Gallery`, `Tiles` upgrade, `RecipeCard`, Aurora/Grain | 7–10 d | Fills the real component gaps; AI can use them |
| 3 | `World3D` with Rapier + react-spring, molecule polish | 8–10 d | 3D where it teaches, not everywhere |
| 4 | Bespoke home icon set pilot, page transitions, story cover motion | 4–6 d | Distinctiveness after the foundations |
| 5 | Papercraft standalone Make, 3D greeting-card study | 10–15 d | Optional, after the core is excellent |

Not in this plan: shadcn, a second theme, a full LobeHub/beUI install, 3D navigation, AI-generated UI
images, a weather card without data, and letting the AI write three.js.

---

## 10. How each phase is verified

- `npm run test:ui` — geometry and the story resume, already in the repo.
- `npm run test:e2e` — every surface generated by the real AI, OpenUI Lang and tools logged,
  screenshots at 1180 and 390 wide, with the findability checks.
- Add a `test:visual` pass for the new components: dark and light, desktop and phone, reduced
  motion, one screenshot per state.
- Review the screenshots by eye before calling a phase done; the last review caught a false empty
  state, a wrong `$variable` and a cloud over a child.
- Budgets: no horizontal overflow; first-load JS budget unchanged unless a feature is lazy; 3D only
  on demand; every animation has a reduced-motion branch; text contrast AA.

---

## 11. Risks

- **Two themes** if beUI/LobeHub are installed as-is. Mitigation: port, never install.
- **Bundle size** from LobeHub or a full greeting-card app. Mitigation: rebuild, lazy-load.
- **AI cannot use it** if a component has no schema/prompt notes. Mitigation: register first, then
  test with `test:e2e`.
- **Saved-screen compatibility** when props change. Mitigation: add props at the end only.
- **3D cost** on phones. Mitigation: 2D default, lazy load, DPR cap, pause offscreen.
- **Licensing**: MIT allows reuse, but the Spirited Away demo and the greeting-card art are not
  reusable as assets; keep the app's own drawings.
- **Weather privacy** if added; use an explicit place, never device location.
