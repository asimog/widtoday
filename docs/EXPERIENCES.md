# WidToday: experiences

This doc covers what people make, explore, read and remember. It describes what each experience does, not how it looks.

## What every experience shares

- It is made from one request and can be changed by asking.
- It opens where the person left it, without being made again.
- It belongs to the person who made it and can be shared.
- It can reuse the family's characters, photos and memories when the request is about them.
- It is finished only when it can be started, used and reopened. A picture of an experience, a placeholder or a button that does nothing doesn't count.
- It is available to anyone in the family, not only children.

## What every experience is built on

| Need | What is there |
|---|---|
| Opening where someone left off | A place for each person, or one shared by everyone using it together, kept apart from how it looks |
| Changing it, and going back | Versions. Going back makes a new one |
| Characters, worlds, memories, treasured objects, albums, books, quests | One kind of record each, listed in `shared/creations.ts` |
| Something private inside something shared | Left out for anyone who may not see it |
| Stories | The plan, the parts, and a choice engine that refuses a story where a reader could be stuck |
| Trusted facts | Molecules from PubChem, planets from Astronomy Engine, and the other sources named on screen |
| Photos, voice, drawings, documents | Private, checked by what is really in the file |
| Finding, "this" and "it" | Search with permission applied first, and what each person used last |
| Drawn art | The steady random numbers it needs. The drawings come with the components |

A feature in `config/features.ts` can list the components only it needs. The AI is told about those only when a request uses that feature.

## Starting one: cards

Explore shows a card for each experience that suits the person: Story, Story with choices, Discover, Make something, Treasured object. Asking for one in a chat works the same way. A question about how the world works is always answered with something to try, never with a page of words.

1. Tapping a card opens one sheet: one box to type in, and the styles as buttons with one already chosen. It is a single step, not a wizard.
2. "Make it" sends the card's name, the idea and the style. It never sends rules.
3. The server looks up the card and takes the component library, rules, example, tools and limits from its own list. It checks that this person may use that experience, as for any request.
4. Someone who just types, without a card, gets the same result: WidToday sorts the request into one of the same cards first.

## Making your own app

Someone describes an app and gets one:

- "Give me an app with only molecules."
- "Give me an app to see planes fly."
- "I only want stories about dinosaurs."

The app keeps its subject. Asking it for something inside the subject adds to it. Asking for something else opens the normal ask instead, so the app stays what the person wanted.

A child's app sits on their Home with its own icon. It can be shared with a sibling or grandparent.

## Stories

### Generated stories

A generated story is simply told. It needs no choices. All its pages are made first, and the person turns through them. It is told in one of three ways. The AI gets the components of one only, so it can't mix them:

| Way | Good for |
|---|---|
| Picture book, with pages that turn | Most stories |
| Slideshow | True events in order, or when someone asks for one |
| Dream: a few quiet moments drawn on a canvas | Short, poetic stories |

The person can choose. Otherwise WidToday picks from the request.

- "Tell me a story about a whale who is afraid of water."
- "Turn Grandpa's bicycle memory into a bedtime story."

### Playable stories

A playable story offers choices, and the choices change what happens. Each part has words, a scene and **exactly two choices**, until an ending.

- "Let me fly a spaceship and explore planets."
- "A mystery in our house, with Grandpa as the detective."

Rules:

- Every choice leads somewhere. Most have a consequence that shows up later, not only on the next page.
- The story remembers what the reader has: items, clues, promises, and how characters feel about them.
- A choice that isn't available yet says why: "You need the brass key." The other choice is then always open.
- A reader can never be stuck. Some ending is always reachable, and this is checked by our code before the story is offered.
- Progress is saved at each part, before the next one opens. Leaving in the middle returns to the last finished part.
- There are no reflex challenges, scores to beat or real-time steering. A spaceship is flown by choosing a course, setting a dial or reading a star map.

### How a story is built

A story is a series of **parts**. Each part has narrative and may also have a scene: a picture, a map, a puzzle, a conversation, a chart, an experiment or a 3D place. A part with only narrative is fine.

For a playable story:

1. The whole shape is planned first: the places, the turning points, the items and the endings.
2. While the reader is on one part, the parts behind **both** choices are made, using what they have done so far. The one they pick appears at once, and the next two are started.
3. The part they didn't pick is thrown away. That waste is accepted.
4. The choices and what they change are decided with the part, before it is shown.

### Themes

The story picks a look that fits: storybook, cinematic, dream, retro 8-bit or console. The reader can change the look. Changing it keeps the words and makes a new version.

### Changing a story

"Add aliens", "make it less scary", "give the dragon my name" change the story from here on and keep everything that has happened. Adding something never resets progress.

### From one kind to the other

A told story can become playable, and a playable one can be retold as a finished story of the choices made. This makes a new story and leaves the first as it was. Both are in the story's "more" button, beside changing and printing it.

### Reading together

Several people can follow one story. In a playable story anyone there can choose, so a grandparent and grandchild in different homes can choose together.

## Discover: the simulator

The science library is one simulator, not a separate screen for each topic. The AI describes a world, what is in it and which laws apply. Our code works out what happens: movement, gravity between real bodies, amounts that flow, wheels, heat, electricity, light and air. It also keeps the older science parts so screens made earlier still open.

- **Examples:** a swing, a ramp, the solar system for any date, a leaf making sugar, the heart, a spreading rumour, an engine, a circuit, a rainbow, a balloon.
- **Real rules:** measured against textbook answers in `shared/lab` and `shared/science.ts`. The AI never makes up a result.
- **Trusted facts:** molecules, planets, animals and places come from reliable sources, named on the screen.
- **Controls and meters:** sliders, switches, a push, a drop; meters measure the running world rather than showing a formula.
- **What if:** a slider or follow-up changes the running world without starting again.
- **Beyond science:** the same pattern helps adults, such as "what if our rent goes up?" or "how does a home loan work?"

## Make something

The `Creation` library makes a board from pieces: a photo, a drawn picture, a note, a title, a sticker and a ticket. It also has a drawing pad and a simple tune maker. It prints as one page to a sheet.

## Collections

Explore lists the things a person has made or found, one of each, under "Your collection". The record kinds are in `shared/creations.ts`.

## Memories

- Someone writes, records their voice, or picks a photo and tells its story. Recording has a clear start and stop.
- A recording is always kept as it was made. The person, or someone helping them, can write a few lines with it.
- A memory can link to people, places, dates, photos and belongings.
- WidToday can gently offer a prompt: "Tell us about the house you grew up in."
- A memory can become a story, an illustrated page or part of a family history, always with a link to the original voice.

## Family history

Memories, photos, people and dates combine into timelines and family trees that the family can walk through and add to. The tree holds people at home and relatives who live elsewhere or have died. Everyone at home sees the same tree. Pressing a face shows that person's life, which can become a picture book.

## Photos, albums and slideshows

- Photos are added by anyone and grouped by event, person, place or date.
- An album is made by asking. Nobody's private photos appear in someone else's album.
- A slideshow has captions, and can play by itself.

## Books and the Family Storybook

- Any story, memory, set of photos or drawing can become a book with pages that turn.
- The **Family Storybook** is the shared shelf where the family's favourite creations live together. Anyone can offer something to it; the maker agrees first.
- Any story prints as a book, one page to a sheet, or is saved as a file from the same window. An adventure prints the way its reader went.

## Treasured objects

Someone describes the thing, and the AI builds it from simple solids and materials, so it can be turned around like the real one. It tells only what it was told, and never makes up who owned it. If the Owner or OwnerDelegate has made a private plan for an object, that plan never appears here.

## Pictures

Pictures come from family photos and art drawn by WidToday. Our own code draws scenes, characters, covers and patterns from a kind and a seed number. The same seed always draws the same picture.

A service that makes pictures exists in the code and can be turned on by the Owner or OwnerDelegate, with its own spending limit and a note that picture words leave our storage for that service. It is deferred for now, has not been tried with a real service, and is not offered in this build.

## Narration

Deferred. There is no reading voice and no button that reads words aloud. A recording still plays in the person's own voice.

## Where 3D helps

- Science: planets, molecules, the body, flight
- Worlds someone can explore
- Turning a character or a treasured object around
- A few key scenes in a playable story

Everything else in this doc works in 2D.

## What is not built, or not proven

- **A real AI has not been tried** with any of these since the libraries were rebuilt. The stories, the simulator and the maker have only been tried with hand-written programs or earlier builds.
- **Quests** have a record kind but no screens or flow of their own. They are not offered.
- **Worlds** have a record kind; there is no separate screen for making and exploring one beyond a story.
- **AI-made pictures and narration** are deferred by the owner.
- **Live updates** have not been proven.
- Nothing has been tried on a real phone.

## Lessons

- Small pieces and live values go a long way. A model given seven simple components built a planets screen nobody had planned, and worked out each planet's speed from the length of its year.
- 3D earns its place when seeing the thing move helps you understand it.
- A salt crystal was once listed as a molecule by mistake. Facts need a trusted source, even small ones.
- A screen can be correct and still look wrong. Open it at phone size and use it.
