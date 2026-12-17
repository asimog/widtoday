# WidToday: people and permissions

## Roles

| | Owner | OwnerDelegate | Adult | Child | Grandparent |
|---|---|---|---|---|---|
| Make and change their own modules and apps | Yes | Yes | Yes | Yes | Yes |
| Share with the whole family | Yes | Yes | Yes | Yes | Yes |
| Give a task to someone else | Yes | Yes | Yes | No | Yes |
| Start a group chat | Yes | Yes | Yes | No | Yes |
| Add a module to someone else's page | Yes | Yes | To a child's page, or by asking an adult | By asking | By asking |
| Invite or remove people | Yes | Yes, except the Owner | No | No | No |
| Turn features on or off | Yes | Yes | No | No | No |
| Models, spending limit, backup | Yes | Yes | No | No | No |
| Will Planner and What if I died today? | Yes | Yes | No | No | No |
| Read someone else's private things | No | No | No | No | No |

The OwnerDelegate can do everything the Owner can, except remove the Owner.

Neither role gives access to other people's private messages, memories or documents.

Roles set the starting point. The Owner or OwnerDelegate can allow or limit things for one person.

**Changing what someone is.** The Owner or OwnerDelegate can change anyone's role except the Owner's and their own. Only one person is the OwnerDelegate at a time. It takes effect at once. What the person made stays theirs. If a shared tablet is in children's mode for a child who becomes an adult, it goes back to the grown-up who lent it.

**Asking to put something on someone's page.** An adult is asked about their own page, and nothing is shared until they say yes. For a child's page, the Owner or OwnerDelegate is asked.

## How permission works

- The server checks every read, save and AI tool call, each time. Hiding a button is never the protection.
- Each check gives one of three answers: **yes**, **ask someone first**, or **no**.
- If the check can't be made, the answer is no.
- The AI has no permission of its own. It can do only what the person asking could do.
- Taking away access works immediately, including on screens already open.

The checks run in this order, and the first failure stops the request:

1. Is this a valid signed-in person?
2. Does their role allow this kind of action?
3. Is the feature on for the household and for them?
4. Does a rule set for them say no?
5. If someone must agree first, is there a fresh yes for exactly this action?
6. Do they own the thing, or has it been shared with them?

- A yes from an adult covers one action on one thing, and expires.
- When the AI is doing it, the yes covers the request in the person's own words, because the AI may word the details differently next time. If the request then fails, the yes is kept.
- Each feature is **on**, **ask first** or **off**, for everyone or for one person. Off for everyone always wins. "Ask first" is for starting something new; using what they already have needs no yes.
- Nobody can answer their own question.
- A refusal never reveals that something hidden exists. "Not found" and "not allowed" look the same.

## Joining

- People join by a link or code made for them. It works once and expires.
- No passwords and no public sign-up. One household per install.
- The first Owner's link is printed by `npm run owner-link`. The same command makes a new one if the Owner loses every device.
- Opening a link only shows whose it is. It is used when the person presses the button, so a message app's preview can't use it up.
- Anyone can make a link for themselves, for another device. The Owner and OwnerDelegate can make one for others, but nobody else can make one for the Owner.
- Whoever opens a link comes in as that person. So a person is always told on their home when another device signs in as them, and can sign it out.
- Each person can see which devices they're signed in on and sign any of them out.
- Pausing someone ends their sign-ins at once.
- The Owner or OwnerDelegate can pause someone's access. Nobody can pause or remove the Owner. Their things are kept.

## What must stay hidden

The private planning tools must never show up for anyone but the Owner and OwnerDelegate. Check all of these:

- navigation, search, suggestions, the ask bar on Home and "Try asking…"
- the feed, notifications, messages and group answers
- shared modules, and any note about why a module was made
- the list of features, the activity log, error messages and page addresses

If someone else asks about them, WidToday answers as if the request were for something it doesn't offer. It must not say "you don't have permission".

The AI gets planning records only in a planning session belonging to the Owner or OwnerDelegate.

## Children

### What a child can do

Make stories, experiments, art, characters and apps; arrange their own page; message family; keep a collection; share anything they make with the family.

A child can be in a group chat only if someone adds them. They can't start one or join one by themselves.

### What needs an adult

| Action | Who decides |
|---|---|
| Use a new kind of feature | Owner or OwnerDelegate |

The adult sees a card saying what the child wants to do and who it affects. They can agree once, always allow it, or say no with a kind note. Agreeing to an action doesn't let the adult read the child's private things.

### Safety

- The Owner or OwnerDelegate sets the blocked subjects and the age bands. WidToday starts with a careful list, so nothing is open before they've looked. They can set it for all children or for one child.
- The list applies to everything made for a child, both when it's made and when it's shown.
- Age bands choose reading level and starting features. They are settings, never fixed in code.
- No links to outside sites. Web searches use approved sites only.
- No buying, publishing or contact with anyone outside the household.
- No pressure: no streaks to lose, no ranking against siblings, no tricks to keep them on the screen.
- Every page has "Something feels wrong" beside the page. One tap tells the Owner and OwnerDelegate, who can see who reported it; nobody else can.
- If a child says something worrying, WidToday encourages them to talk to a trusted grown-up and offers to message one. It doesn't act as a counsellor.

### Modules a parent adds

They show who added them. The child can move them but not remove them.

### Children's mode

For a shared phone or tablet. The device shows only the child's home and child-safe tools.

- The Owner or OwnerDelegate turns it on, from that device or from their own.
- Only the Owner or OwnerDelegate can turn it off.
- It changes what the device shows. The child's permissions are checked by the server either way, on every device.

## Grandparents and anyone who wants help

- Someone can choose a person to help them with specific things, such as medicines or appointments. They can see who helps and stop it.
- A simpler layout is a choice, never a reason to remove abilities.
- Nobody is watched without knowing.

## Features

The Owner or OwnerDelegate can turn features on or off for the household or for one person: creative experiences, finances, medicines, web search, sharing and so on.

**What children start with:** every experience, such as stories, characters, science, art, memories and collections. Nothing everyday, such as lists, trackers, tasks, the calendar or money, until the Owner or OwnerDelegate turns it on for that child. Turning something on for everyone doesn't turn it on for a child who starts without it.

**What a child is given still works.** A chore a parent gives them can be ticked, and a list shared with them can be used, even though they can't start one. Turning the feature off for that child stops this too.

A feature that's off isn't shown or suggested. Things already made with it can still be opened, but not changed.

## Activity log

The Owner and OwnerDelegate can see important actions: who joined, what was shared, what was approved, what was deleted. It shows actions, never contents.

## Deleting

- Deleting asks first and says what will be affected.
- Deleted things can be brought back for as long as the Owner or OwnerDelegate has set.
- Something others use is put away, not destroyed, until they no longer need it.

## Owner handover

The Owner can name someone in advance to take over running the household. The details aren't designed and aren't a focus. Never transfer ownership automatically, and never claim to have confirmed a death.

## What has not been checked

- The role checks, invitations, devices, children's mode and feature switches have tests in `tests/server` and were walked through in a browser on 16 and 17 December.
- The planning page's "not found" for everyone else has a test, but **a browser check as a child, a grandparent and another adult has not been done in this build.** It is on the list.
- No real-AI test has run since the current components were built.
- Children's mode on a shared phone has not been tried on a real device.

## Lesson

Approval and access are different. Letting a parent approve an action must never let them read what's private.
