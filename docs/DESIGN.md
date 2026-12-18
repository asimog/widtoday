# WidToday: design

## The look

The owner's reference image sets the style:

- A picture at the top of each home that suits the person: space and adventure for a child, the family house for parents, a sunny garden for a grandparent.
- White rounded cards on a soft, warm background.
- Deep navy text, a strong blue for actions, and purple, green and orange as friendly accents.
- A toolbar with five pages: Home, Chat, Family, Explore, More. Along the bottom on a phone, down the side on a wide screen, where it can be hidden. The drawings still show the old Ask button.
- Friendly illustrated faces, and the family's real photos where they have them.

Phone-sized drawings of 19 screens are at https://claude.ai/artifact/GjXwEU9aaDQHEpF4Px6GCS (private to the owner). They are drawings, not working screens.

| Use | Colour in the drawings |
|---|---|
| Text | `#14124a` |
| Action | `#2f3cf0` |
| Private and stories | `#6d4df2` |
| Done | `#1d8a3c` |
| Quiet text | `#55547a` |

Typeface in the drawings: Plus Jakarta Sans.

## One product, different homes

Colour, picture, size and arrangement change from person to person. The bottom bar, cards, buttons and icons stay the same, so family members can help each other.

A story can look completely different inside its own frame: storybook, cinematic or retro 8-bit.

## Cards and pieces

Screens are composed from small pieces, not from a ready-made card for every subject.

- A card has one focus. The most important thing comes first, and there is at most one main button.
- A heading, a few facts, who does what and an amount are enough. Leave out what isn't there: a missing piece leaves no gap.
- Spacing belongs to the card or section that holds the pieces. A piece has no outer margin and no background of its own unless that is its job.
- A card may hold pieces, a Row or a Stack. Two cards go beside each other in a Row, and under each other in a Stack. Never a card inside a card.
- Colour is one of six named accents: plain, money, care, family, story or urgent. Each is a colour token in `app/globals.css` (`--accent-money` and the rest), so a domain or a person's home recolours through tokens, never through new components. Icons are one of a short named list, now with school, food, car, health, repairs and travel. There are no free colours, sizes or CSS.
- A card reads at a glance: the accent as a clear sign beside a strong heading over a quiet line, money in large figures that keep their width, facts with quiet labels. The checker refuses a second main button in a card.
- A card may lead with a drawn picture of a place, or be compact for a long list. These are props at the end of `Card`, not new components.
- An empty place may show a drawn picture of where the thing belongs, with one way to begin.

## Motion

Motion shows what changed.

- Things arrive in the order they matter.
- A changed number counts, a changed bar grows, a moved card slides.
- Each main screen has one moment worth showing someone: a book page turning, a planet swinging past, a tracker star lighting up.
- A card arrives with a short fade and rise (Motion), a tick lands with a small bounce, and a changed number rolls.
- With reduced motion on, nothing moves and nothing important is lost.

## Sound and voice

- There are no interface sounds yet.
- A recording plays in the person's own voice, with a clear start, stop and sign that it's on.
- There is no reading voice for now. The owner deferred it, and no screen offers to read words aloud.

## Easy to read and use

- Text can grow to very large sizes, and the page rearranges instead of cutting words off.
- Touch areas are at least 44 px.
- Text contrast is at least 4.5 to 1.
- Everything works with a keyboard or switch, and with a screen reader.
- Colour is never the only sign of something.
- A recording has a title and any lines written with it; a picture or scene has a description.
- "Make everything easier to read" works on any page, for anyone.

## Words

- Plain, warm and short. No technical words and no talk of AI models, programs or errors.
- Say what happened and what to do: "We couldn't make that. Your old page is safe. Try again?"
- Buttons say what they do: "Add to Aarav's page", not "Confirm".
- English only.

## Avoid

- Grey boxes of equal cards with no focus.
- Decoration that does nothing, including 3D that only spins.
- Crowded bars and menus. If something doesn't fit the five pages, it goes in More.
- Dark or alarming design in the private planning tools.

## What has been looked at

The redesigned Home, Family, More, the sixteen family-life libraries, the catalogue and the simulator were opened in a browser at 390 px, and some at desktop width, on 17 December 2026. The planner was looked at while it was being built.

The composable pieces were shown in a temporary gallery at 390 px and desktop width: each alone, in every holder, with long words, with parts missing, half streamed, ten cards made only from pieces, and the old cards beside them. The gallery was then deleted.

On 18 December 2026 a second temporary gallery showed Soon, Quote and Lines, a card led by a drawn kitchen, compact cards, an empty list with a drawn kitchen, and every domain example (bills, spending with a choice of period, people's cards, who does what, what is coming up, medicines) at 390 px and 1280 px. Everything fit both widths. A screen whose tool was missing showed "We couldn't load this" with nothing made up. It was compared with the reference: white rounded cards on the warm background, navy text, the blue action colour, Plus Jakarta Sans and drawn faces. The gallery was deleted. Screens the real AI made in the app itself have not been looked at since these pieces were added.

## Lesson

A screen can be correct and still look wrong. Open it, look at it at phone size, and use it as the person would.
