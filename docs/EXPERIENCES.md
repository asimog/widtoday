# WidToday: experiences

This doc covers what people make, explore, read and remember. It describes what each experience does, not how it looks.

## What every experience shares

- It is made from one request and can be changed by asking.
- It opens where the person left it, without being made again.
- It belongs to the person who made it and can be shared.
- It can reuse the family's characters, worlds, photos and memories.
- It offers one clear way to begin and one way to change it.
- It is finished only when it can be started, used and reopened. A picture of an experience, a placeholder or a button that does nothing doesn't count.
- It is available to anyone in the family, not only children.

## What every experience is built on

The server already does these, so an experience is components, words and a recipe, not new plumbing.

| Need | What is there |
|---|---|
| Opening where someone left off | One place for each person, or one shared by everyone using it together. Kept apart from how it looks |
| Points to come back to | The last few for each person |
| Changing it, and going back | Versions. Going back makes a new one |
| Characters, worlds, memories, treasured objects, albums, books, quests | One kind of record each, listed in `shared/creations.ts`. Adding a kind there gives it tools, search and permission checks |
| Something private inside something shared | Left out for anyone who may not see it, such as a photo in an album |
| Stories | The plan, the parts, and a choice engine that refuses a story where a reader could be stuck. Changing a story can never strand a reader |
| Collections | Each thing once for each person |
| Trusted facts | Molecules from PubChem. Adding a source means adding one file |
| Photos, voice, video, drawings, documents | Private, checked by what is really in the file. Documents are encrypted |
| Finding, "this" and "it" | Search with permission applied first, and what each person used last |
| Drawn art | The steady random numbers it needs. The drawings come with the components |

A feature in `config/features.ts` can list the components only it needs. The AI is told about those only when a request uses that feature.

## Starting one: cards

Explore shows a card for each experience that suits the person: Story, Story with choices, Discover, Make something. Asking for one in a chat works the same way. A question about how the world works is always answered with something to try, never with a page of words.

1. Tapping a card opens one sheet: one box to type in, and the styles as buttons with one already chosen. It is a single step, not a wizard.
2. "Make it" sends the card's name, the idea and the style. It never sends rules.
3. The server looks up the card and takes the component library, rules, example, tools and limits from its own list. It checks that this person may use that experience, as for any request.
4. Someone who just types, without a card, gets the same result: WidToday sorts the request into one of the same cards first.

Other screens can offer a card too. A memory can have a button that starts a story already filled in with that memory.

## Making your own app

Someone describes an app and gets one:

- "Give me an app with only molecules."
- "Give me an app to see planes fly."
- "I only want stories about dinosaurs."

The app keeps its subject. Asking it for something inside the subject adds to it. Asking for something else opens the normal ask instead, so the app stays what the person wanted.

A child's app sits on their Home with its own icon. It can be shared with a sibling or grandparent.

## Stories

### Generated stories

A generated story is simply told. It needs no choices. All its pages are made first, and the person flips through them. It can be read, listened to, or played like a slideshow with pictures and narration.

It is told in one of three ways. The AI gets the components of one only, so it can't mix them:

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

This keeps a story surprising but never broken.

### Themes

The story picks a look that fits: storybook, cinematic, or retro 8-bit. The reader can change it. Changing it keeps the words and makes a new version.

### Changing a story

"Add aliens", "make it less scary", "give the dragon my name" change the story from here on and keep everything that has happened. Adding something never resets progress.

### From one kind to the other

A generated story can become playable, and a playable one can be retold as a finished story of the choices made. This makes a new story and leaves the first as it was. Both are in the story's "more" button, beside changing and printing it.

### Reading together

Several people can follow one story. In a playable story they can take turns choosing or vote.

## Characters and worlds

- Anyone can create a character: from a description, a drawing, a photo of a toy, or themselves.
- A character has a look, a personality, relationships and a history. It belongs to the family and can appear in any story, picture or lesson.
- A character changes inside a story without changing everywhere. Each story keeps its own notes on them: mood, injuries, what they carry. To change them for good, change the character itself, and every story shows it without losing progress.
- A world has places, rules and moods. Two stories set in the same world share it.

## Science Explorer

Learning by moving something and seeing what follows.

- **Examples:** planets and seasons, gravity, molecules, how planes fly, volcanoes, the heart and lungs, weather, circuits, plants, sound, money and interest, traffic, how a rumour spreads.
- **The pattern:** a question, something to control, something that reacts, the reason in plain words, and a "what if you…" to try next.
- **Real rules:** the behaviour comes from real formulas in our code. The AI never makes up a result.
- **Trusted facts:** molecules, planets, animals and places come from reliable sources, named on the screen.
- **What there is to try:** things falling, molecules, the solar system, and formulas with their own sliders: falling time, pendulums, levers, floating, wings, thunder, circuits, light, planet years, half-life, boiling on a mountain, spreading, stopping a car, heart beats, savings and loans. They are in `shared/science.ts`; adding one there is enough.
- **Where facts come from:** elements and molecules from PubChem, planets from NASA, living things from GBIF, countries from the World Bank.
- **Follow the curiosity:** any answer can lead to the next question: "Why is Mars red?"
- **Beyond science:** the same pattern helps adults, such as "what if our rent goes up?" or "how does a home loan work?"

## Creative Studio

- **Worlds:** describe a place and explore it, then change it: "make it snow", "add a bridge".
- **Art:** draw by hand, colour, collage, or describe a picture and then change it. A drawing can become a character or a page in a book.
- **Music and sound:** record, layer and play simple sounds for a story or slideshow.
- **Inventions:** design a machine, a plant or a creature and see how it would behave.

## Curiosity questions and quests

- **Curiosity questions** are short things to wonder about, chosen from what someone has been exploring: "Could a plane fly on the Moon?" Each opens something to try.
- **Quests** link a few activities into one aim, such as "Become a planet expert": explore three planets, build a rocket, tell Grandpa what you learned.
- Quests reward finishing with something to keep, such as a sticker, a character or a page in a book. There are no streaks to protect and no ranking against siblings.

## Collections

Everything a person makes or discovers goes into their collection: characters, molecules found, planets visited, stories, drawings, badges from quests. They can arrange it, show it to family, and open anything again.

## Memories

- Someone writes, records their voice, or picks a photo and tells its story. Recording has a clear start and stop.
- A recording is always kept as it was made. The person, or someone helping them, can write a few lines with it. Those lines are what WidToday uses to find it or turn it into a story.
- A memory can link to people, places, dates, photos and belongings.
- WidToday can gently offer a prompt: "Tell us about the house you grew up in."
- A memory can become a story, an illustrated page or part of a family history, always with a link to the original voice.

## Family history

Memories, photos, people and dates combine into timelines, family trees and life stories that the family can walk through and add to. The tree holds people at home and relatives who live elsewhere or have died. Everyone at home sees the same tree. Pressing a face shows that person's life, which can become a picture book.

## Photos, albums and slideshows

- Photos and videos are added by anyone and grouped by event, person, place or date.
- An album is made by asking: "The beach last summer, only the ones with Aarav."
- A slideshow adds music, captions and narration, and can play by itself.
- Nobody's private photos appear in someone else's album.

## Books and the Family Storybook

- Any story, memory, set of photos or drawings can become a book with pages that turn.
- The **Family Storybook** is the shared shelf where the family's favourite creations live together. Anyone can offer something to it; the maker agrees first.
- Any story prints as a book, one page to a sheet, or is saved as a file from the same window. An adventure prints the way its reader went.

## Treasured objects

Someone describes the thing, and the AI builds it from simple solids and materials, so it can be turned around like the real one. It tells only what it was told, and never makes up who owned it.

A watch, a toy or a recipe card can have its own page: photos, the story behind it, who it came from, and a view you can turn around. The person who owns it decides who sees it. If the Owner or OwnerDelegate has made a private plan for an object, that plan never appears here.

## Pictures

Pictures come from family photos, image search, and art.

- **Drawn by WidToday:** always available. Our own code draws scenes, characters, covers and patterns from a kind and a seed number. The same seed always draws the same picture, so it can be saved, resized, animated and changed in small steps.
- **Made by an AI picture service:** only if the Owner or OwnerDelegate turns it on, and only for the people they allow. It has its own spending limit.

If the service is off, fails or reaches its limit, the drawn version is used. An experience never waits for a picture and never shows a blank.

Change a picture only when what it depends on has changed. Asking to rename a character must not redraw them.

## Narration

A story can be read aloud. The browser's own voice is the starting choice. The Owner or OwnerDelegate can turn on a better voice from a service, with its own spending limit. If it isn't available, the browser's voice takes over.

## Where 3D helps

- Science: planets, molecules, the body, flight
- Worlds someone can explore
- Turning a character or a treasured object around
- A few key scenes in a playable story
- Stepping into a captured real place

Everything else in this doc works in 2D.

## Lessons

- Small pieces and live values go a long way. A model given seven simple components built a planets screen nobody had planned, and worked out each planet's speed from the length of its year.
- 3D earns its place when seeing the thing move helps you understand it.
- A salt crystal was once listed as a molecule by mistake. Facts need a trusted source, even small ones.
