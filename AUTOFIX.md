# Autofix: why it was called, and what changed

The OpenUI Reliability page for 19 Nov – 19 Dec 2026 lists 110 error records on `/v1/autofix`
(35 unresolved, 33 incomplete, 13 type-mismatch, 8 excess-args, 6 orphaned, 6 unknown-function,
4 null-required, 3 inline-reserved, 2 invalid-lang, 1 fix-failed, plus 1 invalid-request). The
counts overlap: one broken draft can be several of these.

Autofix mends the *language* of a program. Every one of these records is a draft WidToday sent it
because the program did not pass the checker. The categories below are the actual causes, in order
of how many drafts they accounted for.

## 1. A Mutation outside the `@Each` it belongs to (35 unresolved, 1 fix-failed)

The model wrote the right intent in the wrong scope:

```openui-lang
chores = @Each(data.rows, "row", Chore(..., tick(row), ...))
tick = Mutation("tick_task", {id: row.id})     // row exists only inside the @Each
```

`row`, `tick`, `action`, `toggle`, `id`, `addBtn` and the rest of the 35 names are this one
mistake: a reference to a loop row, a helper, or a prop name where the language wants a defined
statement, a `$variable`, or an action. It is also why `Chore`'s `action` was given a value
instead of an `Action([...])`.

Fixed at the source: two prompt rules now say that an action is `Action([...])`, that a Mutation is
a top-level statement using `$variables`, and that a row name only exists inside its own `@Each`.
A new prompt example shows a `Chore` with the tick pattern. Four live chore requests now pass,
and the backend's "jobs go to whoever the request names" section is 8/8 (it was 0/8).

## 2. Strict words on components the model describes in plain English (13 type-mismatch)

`Empty`'s place was a closed list of 27 names, `Heading`'s icon a closed list of 19, `Card`'s
accent another list, `Card.tone` only `normal|good|bad`, and `compact` only a boolean. The model
wrote `shop`, `food`, `Story`, `tower` and `"true"`. Every one is a sensible word that the schema
rejected *after* a whole screen had been written.

Fixed: these props now accept any string (and `compact` accepts `"true"`/`"false"`), and the
component falls back to a plain colour, no icon, or the nearest known look. `food` was added to the
accent colours. The screen is never rejected over a word again; a new test covers all five.

`VolcanoInside` and `CrewScene` are not components of this project, so their schemas cannot be
changed here.

## 3. Helpers left behind (6 orphaned)

A statement was defined and never shown. Fixed once, for every path: the checker now drops
statements that nothing reaches from `root` before it judges the program. Unused helpers cannot
fail a screen or reach Autofix.

## 4. Invented functions (6 unknown-function, 3 of the 4 null-required)

`@If`, `@Map` and `@Total` are not OpenUI functions, so they evaluated to null and took a
required value with them. Fixed in the prompt: the only `@` functions are listed. A required value
is also no longer fatal where the screen can still show something: `Stat.value`, `BarChart.values`,
`Discovery.show` and `Discovery.next` are optional and render a quiet fallback.

## 5. `Query` and `Mutation` written inline (3 inline-reserved)

Same root as category 1: a statement written inside an expression. The prompt now says they are
statements of their own. They are still caught by the checker and retried.

## 6. The answer was cut off (33 incomplete)

The 15:30 burst is one long screen truncated at the 8,000-token answer limit. The default is now
12,000 tokens, and the model's own second try comes before Autofix, so a cut-off first draft is not
sent to the service at all unless the second one is also broken.

## 7. Extra positional arguments (8 excess-args)

The model appends one more argument than the signature allows (`Section` got 5 for 3, `Card` 9 for
8). OpenUI drops the extra, so the screen works; the record is noise from the same draft that had a
real language error. A prompt rule now says to give exactly the arguments the signature lists.

## 8. Autofix request shape (1 invalid-request, 1 fix-failed)

One request was refused with *"the last message must be an assistant turn with the generation"*.
The SDK builds `[system, context..., assistant(generation)]` itself; this project only calls
`fix({ generation })`, so there is nothing in our request to put in a different order. The request
is non-recoverable and was not seen again. A guard now refuses a generation over 95,000 characters
(the endpoint's limit is 100,000), which is the one shape we control.

The single `fix-failed` is a consequence of category 1: `addBtn` did not exist, so no local repair
could make the program valid.

## The repair order, and why Autofix is quieter

Autofix used to see the *first* broken draft, before the model had been shown the reasons. Now:

1. the model writes;
2. the checker judges; the model is asked once more with the exact problems;
3. only if the second draft is still broken is Autofix asked to mend it;
4. repairs are serialised, and after a 429 nothing is sent for 30 seconds.

That order, the prompt rules, the example and the tolerant schemas are what remove these records;
Autofix is not being used in this work to verify them.

## What is still open

- `@If`, `@Map` and `@Total` are prevented by the prompt, not rewritten locally. A future mender
  could turn `@If` into a ternary.
- An inline `Mutation` that uses a row cannot be hoisted safely; the prompt is the fix.
- The model still occasionally invents a component or misplaces `children`; those are caught and
  retried, not Autofixed first.
- The SDK's invalid-request cannot be reproduced without using Autofix, which this work does not.
