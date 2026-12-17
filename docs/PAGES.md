# WidToday: pages, homes and modules

## Onboarding

The first run takes one sentence.

1. The owner opens WidToday and writes who is in the family, in one go. Example: *"I'm Emma, married to Raj. Our son Aarav is 8 and my father lives with us."*
2. WidToday shows a card for each person and a ready-made home for each. The owner fixes anything that's wrong by tapping it.
3. Each person gets a link and a code to scan. Opening it takes them straight to their own home, where they can add a photo.

There are no passwords, long forms or tours. A link works once, expires, and belongs to this household.

Each home starts useful. The first time someone opens theirs, the AI writes its first modules, all at once, for that person. One it can't write uses a version that is ready. It also has one "Try asking…" suggestion, a new one each day, sometimes about something the family really has. The sentence about the family also starts the family tree.

## The five pages

| Page | What it holds |
|---|---|
| **Home** | A picture that suits the person, anything waiting for them, an ask bar, their apps, and their own modules arranged for them |
| **Chat** | The household's shared chat, this person's own chat with WidToday, and every other chat |
| **Family** | Faces to talk to, the family's own pages, the week as a story, and the feed |
| **Explore** | Ideas for this person, their bookshelf, what they made, the people in their stories, and "Make your own app" |
| **More** | Find something, emergency information, medicines and check-ins, photos, private planning, put away, devices, and what runs the home |

Explore offers different things to a child, an adult, the Owner and OwnerDelegate, and a grandparent. What each sees is one list in `shared/suggestions.ts`, and only what is turned on for them is shown. Pressing one opens a new chat with the kind already chosen or the first words in the box. Private planning is never in Explore.

The toolbar never changes, so nobody gets lost. Opening a module or an app opens its chat with the live thing in it, so "make this bigger" or "share this with Grandpa" makes sense there.

The private planning tools appear in More for the Owner and OwnerDelegate only. For anyone else the row is absent, and its address is the same as one that was never here.

## Default homes

| Person | Starts with |
|---|---|
| Owner and OwnerDelegate | Today, Our money, Chores, Groceries |
| Child | Stories, Things to make, From the family |
| Grandparent | From the family, Record a memory, Family photos, Your day |
| Any other adult | Today |

A new home always has at least one thing that does something real. Empty areas such as "shared with you" stay hidden until there is something to show, and a feature that's turned off is never advertised.

Defaults come from the person's role, the features turned on in the household, and their accessibility needs. They are starting points. Someone who wants only a grocery list can have a home with only a grocery list.

"Reset my page", under Move things around, brings back the starting setup without deleting any records, and can be undone.

A few pages are there from the start: what two people share, the family's history and the Family Storybook. They are written in OpenUI Lang too. "Change this page" keeps that person's own copy and the AI changes it.

## Apps and modules

- A **module** is one block on a page: groceries, birthdays, this week's chores.
- An **app** is a whole page about one subject, with its own icon and its own chat that stays on that subject.
- A module can grow into an app, and an app can place a module on a home.

Asking inside an app adds to it. If a request has nothing to do with the app's subject, WidToday offers to make it on its own instead. An app can hold modules and stories. Whoever has the app can open what is added to it.

Anyone can ask for a module or app nobody planned for. "Track when I water the plants" creates a tracker with the fields it needs: plant, date, amount.

If something similar already exists, WidToday offers it first: "You already share a grocery list with Raj."

## Changing a page

People change their page in two ways, and both produce the same result:

- **By asking:** "Put groceries first", "make everything bigger", "remove chores", "add everyone's birthdays".
- **By hand:** drag to move, choose a size, tap to remove.

What happens when someone asks:

1. WidToday works out which page and module they mean. If two fit, it shows both to pick from.
2. It checks that this person may make the change.
3. Only the part that changes is rewritten.
4. The result is checked. If it's broken, it is repaired once. If it's still broken, the old page stays and the person is told.
5. The new version is saved and the screen updates in place, with Undo.

Half-typed text, scroll position and progress survive the change.

## Life of a module

| State | What it means |
|---|---|
| Draft | Just made, shown as a preview, not yet on a page |
| Live | On someone's page |
| Shared | On more than one person's page, still one module with one set of records |
| Hidden | Off the page, easy to bring back |
| Archived | Put away after a long time unused, still findable |

- Removing a module from a page never deletes its records.
- Every change is a version, and any version can be restored. Restoring makes a new version, so nothing is lost.
- If two people change the same shared module at once, the second person sees the new version and can apply their change again.
- WidToday suggests tidying modules nobody has opened for a long while. It never removes them by itself. Only a module nobody else has is put away; any other just comes off that person's page.

## Sharing a module with someone's page

1. The person making it chooses whose page it goes on.
2. They choose what the other person can do: see it, or add to it as well.
3. It appears on that page marked with who added it, such as "New from Mum".

What a module shows is shared with it, such as its list, or the other person would see an empty box. Stopping sharing takes both back, unless something else still shows that person the list. Only the sharer's own records move.

It is one module, not a copy. Each person sees only the records they're allowed to see, so a shared chore list shows a child their own chores.

A child can move a module a parent added, but can't remove it. Adults can remove anything from their own page.

## Finding things

People refer to things the way they talk: "this", "the album from last week", "the story with the whale".

WidToday looks in this order: what's on screen, what's selected, what was used recently, then a search of everything this person may see. If two things fit equally well, it shows both. It never guesses, and it never makes a new one when an existing one was meant.

**Find something**, in More, searches everything this person may see and starts with what they used lately. Something without a page of its own, such as a list, opens with the screens that show it, or an offer to make one.

## When things go wrong

- **Making something takes a while:** show what's being made and let the person cancel. Leaving the page doesn't stop it.
- **It fails:** say what failed and what is safe, and offer to try again. The last working version stays.
- **It can't be done:** say what isn't possible and why, and offer the closest things that are. Never swap in something different without saying so, and never show a button that does nothing.
- **The AI is unavailable:** everything already made keeps working. Only making and changing things waits.
- **The server can't be reached:** show the last saved view with a clear notice. Nothing can be changed until it returns.
- **A feature is turned off:** its saved things stay viewable but can't be changed, and it stops being suggested.

## Lessons

- Adding a module once rebuilt its neighbours and wiped half-typed text. Tracking each module by its own name fixed it. Anything that rearranges a page must keep the modules that stay.
- A page that only lists its modules is tiny, so a change is fast, cheap and easy to undo.
