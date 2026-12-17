# WidToday: private planning

## Who can see it

Only the **Owner** and the **OwnerDelegate**. Nobody else can open these tools or tell they exist. That includes other adults, grandparents and children.

Hiding the button is not enough. The tools must not be revealed through the feed, search, notifications, suggestions, shared modules, activity, error messages or the AI's answers to anyone else.

The planning page checks the person's role before it renders anything. Everyone else gets the same page as an address that was never here. The More page leaves the row out entirely rather than showing a refusal, and the feature is marked `private` in `config/features.ts` with the words that must never reach anyone else.

The Owner can give and take away the OwnerDelegate's access at any time.

## What it's for

Two people, or one, looking honestly at their family's situation and deciding what to sort out. It is calm and practical. It isn't a prediction, a score or a simulation of dying.

## What is built

The planner is one page at `/more/planning`, with one living picture and one box. It is not a form: there is no page of fields, no steps, no Save button, no "required" and no percentage done. Nothing has to be finished, and closing it at any moment loses nothing.

| Part | What it is |
|---|---|
| The page | `app/(rooms)/more/planning/PlanScreen.tsx`. Only this file may import from `components/plan`; a test holds that |
| The private library | `components/plan/library.tsx`. `PlanHome` is always the root. No other library names anything in it |
| The picture | `components/plan/picture.tsx`: the thing in the middle, what is joined to it around it, and plain words on the line |
| The box | One text box at the bottom. What is typed is sent to be understood and is not kept here or on the server |
| Shapes | `shared/planning.ts` |
| Calculations | `server/engines/plan.ts` |
| Records and feeds | `server/records/planning` |
| What is said | `agent/plan.ts` through `/api/plan` |

There are seven ways to look, in the row above the picture: **The picture**, **What if**, **Who gets what**, **Who acts**, **Papers**, **Wishes** and **One page**. They are views of the same records, not six separate parts. Pressing anything in the picture moves it to the middle.

### The three ways to decide something

None of them is filling something in.

| Way | What happens |
|---|---|
| **Join them** | Drag one thing onto another, or press one and then the other. A line appears: *the watch passes to Aarav*. It is kept at once, with Undo |
| **Say it** | Type in the box. WidToday draws what it understood as dotted lines. A line is kept only when the person presses it; pushing it away keeps it away |
| **Answer one thing** | The picture offers one question, such as "If Raj can't, who could look after Aarav?", with the family's faces. Press a face, or "not now" |

Details never need typing when they are known. Picking a paper or a reviewer uses what Documents and Contacts already hold. Wishes are the person's own words and are never reworded.

### "What if I died today?"

This is the same picture with one thing changed. A person is picked from faces, then **away for a while**, **unable to act** or **no longer here**. Nothing happens until it is pressed. The picture redraws, lines that depend on that person fade or move to a stand-in, and anything with nobody is left open in a calm colour.

A slider moves along **Tomorrow**, **This week**, **This month** and **Later**. What is open can be settled there and then, in any of the three ways. **Before and after** shows what is solved, what is left and what is new. A Run is not saved unless the person presses **Keep this one**; it is then dated. The whole thing can be stopped and thrown away.

It follows what is written down. It isn't a prediction, and it never acts out a death.

### What sits underneath

- Three kinds of decision: **Passing**, **Acting** and **Wish**, with typed conditions. One decision can cover many things, including everything not otherwise given
- Everything else is read from its own record and never copied
- The five levels of how settled something is. Only a person can move one up; moving it down is allowed and remembered
- Kept from the earlier code: encrypted records, showing disagreements, a loop finder, comparing two looks, and "not found" for everyone else
- For *unable to act*, income always stops. The planner says who decided that the person is unable; the app never decides it
- The AI words things and turns sentences into dotted lines. Code does every calculation

### The one-page summary

**One page** is built: people, who acts, who gets what, papers, accounts and cover, wishes, and what only one person can see. The person chooses what goes on it. It prints from the browser. It always says **"Planning information — not a will, and not legal advice."**

## What is not built or not proven

- **A real AI has not been tried.** The planner was pressed through with a made-up AI answer. Repair is now wired in: after the stream ends, the program is checked against the planner's own spec, and a broken one is mended once. Only the program goes to the repair service, never the person's words. The tests use a stand-in for the service
- **Dragging was tried again in a browser** after `components/plan/picture.tsx` changed: dragging Grandpa onto Aarav made the line "Grandpa looks after Aarav" and changed what is left to settle. The press that ends a drag is not a press
- **The page was looked at on desktop and as the OwnerDelegate (Raj).** The print stylesheet was found to print a blank page, because the Renderer wraps the picture; that is fixed. A real browser print now shows only the one-page summary. The PDF itself was not opened by eye
- **A child, a grandparent and another adult were checked in a browser.** Each got no planning row in More, the same "There's nothing here" page at `/more/planning`, no matching search result, and no planning file in the page's loaded resources
- **What the two write about their plans in an ordinary chat is still saved as plain text.** That path is the normal chat, not the planner page. It needs a decision before it changes; the options are in the still-open list
- The sample family's planned estate is in `mock/`; the app works without it

## Legal rules

- The summary always shows its label, and it can't be dismissed: **"Planning information — not a will, and not legal advice."**
- WidToday never writes a will or any document to sign.
- It never says something is legally valid, binding or enough without a lawyer.
- It gives no country-specific legal rules and doesn't answer "Is my will valid?". It offers to note the question for a professional.
- It never shows a risk score, a chance of death, a readiness percentage, or a ranking of family members.
- It never names itself as executor, trustee or beneficiary.

## Sharing documents after a death

How documents would reach others after a death is not designed. Nothing in the app may suggest that it is. Documents stay private.

## Tone

Plain, warm and unhurried. One thing at a time. No dark imagery, countdowns or alarm colours.

## Lesson

One set of family records can feed many screens. The expenses behind a simple rent screen are the same ones that show whether a family could manage on one income.
