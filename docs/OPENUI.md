# WidToday: how we use OpenUI Lang

## The idea in one minute

We define React components once. The AI combines them by writing a short program in OpenUI Lang. OpenUI's `<Renderer />` reads the program and shows our components. After that the screen runs by itself: values change, data loads and saves happen without the AI.

The AI describes **what** it wants. Our code does the hard part: layout, animation, cameras, lighting, formulas, permissions.

The AI never writes JavaScript, React, HTML, CSS or SQL.

## Versions

| Package | Version |
|---|---|
| `@openuidev/react-lang`, `@openuidev/lang-core` | 1.3.0 |
| `react`, `react-dom` | 19.3.1 |
| `zod` | 4 (import from `zod/v4`) |

Check the installed types before relying on any API. Agent Interface (`@openuidev/react-ui` 0.20.6) is the frame of the app, and every screen in it is our own `<Renderer />`, because each kind of experience has its own library. It needs version 4 of zustand, and React Three Fiber needs 5, so zustand 4 is listed in `package.json` and the others keep their own.

## The language

This is the whole of OpenUI Lang 1.0. Teach and use all of it. A screen that only lays things out wastes the language. The installed OpenUI skill, `.agents/skills/openui/references/openui-lang.md`, is the longer reference. A copy also sits in `.claude/skills/openui`.

Every example below was run through the real parser and Renderer, with test tools standing in for our server.

### Writing a program

- One statement per line: `name = expression`. A statement can run over several lines inside open brackets.
- `root` comes first, so the shape of the screen appears before its contents. Names can be used before they are defined.
- Arguments go by position, in the order the component declares them. Optional ones at the end can be left out; `null` skips one in the middle.
- A list needs `[...]`, even for one thing. `//` and `#` start comments. If a name is defined twice, the last one wins.
- Values are text, numbers, `true`, `false`, `null`, lists and `{objects}`.
- Operators: `+ - * / %`, `== != > < >= <=`, `&& || !`, and `condition ? a : b`. `+` joins text.
- `row.name` takes one field, `list[0]` one item, `list.length` the length. `rows.amount` on a list takes `amount` from every row.

### Values, loading and saving

| Feature | What it does |
|---|---|
| `$name = value` | A value that changes on screen. Passing it to a control joins them both ways |
| `Query(tool, args, default, seconds?)` | Loads data once the answer has finished arriving. Runs again when a `$variable` in `args` changes. Shows `default` until then. Don't use `seconds` |
| `Mutation(tool, args)` | Saves data, only when an action runs it. Read `.status` (`idle`, `loading`, `success`, `error`), `.data` and `.error` from it |

`Query` and `Mutation` must each be a whole statement, never inside a component.

### Functions

| Group | Functions |
|---|---|
| Totals | `@Count @Sum @Avg @Min @Max @First @Last` |
| Lists | `@Filter(list, field, op, value)` with `== != > < >= <= contains`; `@Sort(list, field, "desc"?)`; `@Each(list, "i", component)` |
| Numbers | `@Round(n, decimals?) @Abs @Floor @Ceil` |
| Our own | Made with `defineFunction`, such as `@Money(amount)`. They only calculate: no loading, saving or clock |

`contains` cares about capitals: "po" does not find "Poha". A search tool on our server is better for people typing.

### Actions

One action can stand alone. Several go in `Action([...])`, run in order, and stop if a save fails.

| Action | What it does |
|---|---|
| `@Run(name)` | Runs a save, or loads a query again |
| `@Set($name, value)`, `@Reset($a, $b)` | Changes values, or puts them back to how they started |
| `@ToAssistant("...", context?)` | Starts a new request to WidToday. `context` can carry an id |
| `@OpenUrl("...")` | Only sends an event; our code decides what to do |
| Our own | Made with `defineAction`, such as opening a module or making a story choice. They arrive in `onAction` |

### Examples

**Add, tick, count and report a failed save**

```text
root = Panel("Groceries", [box, addBtn, problem, empty, rows])
$new = ""
$id = ""
items = Query("list_items", {list: "grocery"}, {rows: []})
save = Mutation("add_item", {list: "grocery", name: $new})
tick = Mutation("toggle_item", {id: $id})
box = TextBox("Add an item", $new)
addBtn = Button("Add", Action([@Run(save), @Run(items), @Reset($new)]))
problem = save.status == "error" ? Text("That wasn't saved. Try again.", "bad") : null
empty = @Count(items.rows) == 0 ? Text("Nothing to buy yet.") : null
rows = @Each(items.rows, "i", CheckItem(i.name, i.done, Action([@Set($id, i.id), @Run(tick), @Run(items)])))
```

**Change it.** "Add a box showing how many are left" needs two lines. Everything else stays as it was:

```text
root = Panel("Groceries", [left, box, addBtn, problem, empty, rows])
left = Stat("Left to buy", @Count(@Filter(items.rows, "done", "==", false)))
```

**What if: a control that reloads data and drives every number**

```text
root = Panel("What if our rent changes?", [rentSlider, spent, left, chart])
$rent = 22000
budget = Query("monthly_budget", {rent: $rent}, {income: 0, rows: []})
total = @Sum(budget.rows.amount)
remaining = budget.income - total
rentSlider = Slider("Monthly rent", $rent, 10000, 50000, 1000)
spent = Stat("Total spending", @Money(total))
left = Stat("Left over", @Money(remaining), remaining < 10000 ? "bad" : "good")
chart = BarChart("Where the money goes", budget.rows.name, budget.rows.amount)
```

**A tracker whose fields are data**

```text
root = Panel("Watering the plants", [last, plantBox, amountBox, saveBtn, chart, history])
$plant = ""
$amount = ""
log = Query("tracker_entries", {tracker: "plants"}, {rows: []})
save = Mutation("add_tracker_entry", {tracker: "plants", values: {plant: $plant, amount: $amount}})
sorted = @Sort(log.rows, "date", "desc")
newest = @First(sorted)
last = Text(@Count(log.rows) > 0 ? "Last watered: " + newest.plant + " on " + newest.date : "Nothing watered yet.")
plantBox = TextBox("Which plant?", $plant)
amountBox = TextBox("How much?", $amount)
saveBtn = Button(save.status == "loading" ? "Saving..." : "Watered it", Action([@Run(save), @Run(log), @Reset($plant, $amount)]))
chart = BarChart("How much", sorted.plant, sorted.amount)
history = @Each(sorted, "e", Text(e.date + ": " + e.plant))
```

**Search and sort without loading again**

```text
root = Panel("Find a recipe", [box, countText, orderBtn, rows])
$find = ""
$order = "asc"
recipes = Query("list_items", {list: "recipes"}, {rows: []})
found = @Filter(recipes.rows, "name", "contains", $find)
ordered = @Sort(found, "name", $order)
box = TextBox("Search", $find)
countText = Text(@Count(found) + " of " + @Count(recipes.rows))
orderBtn = Button($order == "asc" ? "Z to A" : "A to Z", @Set($order, $order == "asc" ? "desc" : "asc"))
rows = @Each(ordered, "r", Text(r.name))
```

**Choose one thing and see its details, ask for more, open another module**

```text
root = Panel("Family", [choices, about, chores, moreBtn, openBtn])
$who = ""
people = Query("list_people", {}, {rows: []})
tasks = Query("list_tasks", {person: $who}, {rows: []})
choices = @Each(people.rows, "p", Button(p.name, @Set($who, p.id)))
chosen = @First(@Filter(people.rows, "id", "==", $who))
about = $who == "" ? Text("Choose someone.") : Text(chosen.name + " has " + @Count(tasks.rows) + " chores")
chores = $who == "" ? null : @Each(tasks.rows, "t", Text(t.name, t.late ? "bad" : "normal"))
moreBtn = Button("Suggest one more chore", @ToAssistant("Suggest a chore", {person: $who}))
openBtn = Button("Open groceries", @OpenModule("groceries"))
```

Component, tool, function and action names here are examples until each list is agreed.

## Pages and modules are separate programs

A page only arranges modules:

```text
root = Page("Emma's home", [birthdays, groceries, chores])
birthdays = Module("birthdays", "wide")
groceries = Module("groceries", "small")
chores = Module("chores")
```

`Module` shows the saved program with that name in its own `<Renderer />`. So changing one module can't break another, and one module can sit on several people's pages.

`Page` must give each module a React key made from the module's name. Without it, adding a module rebuilds the others and loses half-typed text.

Every container must do the same for its children. OpenUI numbers children by position, so adding one at the top rebuilds all those below it: typed text survives, but the cursor and the phone keyboard are lost. Use the child's `componentId` as the key, plus a count, because every row of one `@Each` has the same id.

## Stories

The AI writes both the storyline and the OpenUI Lang that shows it.

- **A told story** is one program holding every page.
- **A playable story** is one program for each part: words, a scene and two choices, or an ending. The overall plan, and what each choice changes, stay ordinary data that our choice engine checks and saves first. Pressing a choice sends our own action, and the engine decides what happens.

The two choices are two separate text props, not a list, so the AI can't write one or three.

## One library for each experience

The type of experience decides which components the AI may use. Each has its own `createLibrary` with its own `root`, and the prompt is built from that library alone. This is stronger than a rule: the AI never sees the other components, and the parser refuses them.

| What OpenUI gives | What we use it for |
|---|---|
| `root` | The one way in, such as `SketchbookStory`, `SlideStory`, `CanvasStory`, `StoryPart`, `Discovery` |
| `z.union` | What may go inside: a part ends with two choices or an ending, nothing else |
| `componentGroups` with `notes` | Length, number of pages, "no choices" |
| `preamble`, `examples`, `additionalRules` | What this experience is, and one good example |
| `defineAction` | `Create(card, idea, style)` to start something, `Choose(first or second)` in a story |

The scene and character components are the same objects in every story library.

`Create` is only a request. The server checks the card's name against its own list and takes the rules from there, never from the browser.

## Defining a component

```tsx
const Stat = defineComponent({
  name: "Stat",
  description: "One important value with a label.",
  props: z.object({
    label: z.string(),
    value: z.union([z.string(), z.number()]),
    tone: z.enum(["normal", "good", "bad"]).optional(),
  }),
  component: ({ props }) => /* React */,
});
```

- The order of the props is the order the AI writes them. Put the most important first and optional ones last.
- Keep props simple: text, numbers, yes or no, short lists, a fixed set of words.
- A prop that a control can change uses `reactive(...)`, read with `useStateField(name, props.value)`.
- A prop that does something when pressed uses `action()`, run with `useTriggerAction()`.
- **Never reorder or remove a prop once programs are saved.** A saved program has positions, not names. Add new props at the end, and give a new required one a default.
- A container accepts children with `z.array(Child.ref)` and shows them with `renderNode(props.children)`.
- The holders are built once in `arranging()`. A Card holds pieces, Rows and Stacks. A Row or Stack holds pieces and Cards. The schema can't count depth, so the server also refuses a Card anywhere inside another Card.

## Easy mistakes

| Mistake | Correct |
|---|---|
| `toolProvider={{ invoke }}` | A map of tool name to function, or an MCP client. Otherwise the screen silently shows default data |
| `componentGroups` as an object | A list of `{ name, components, notes }`. Groups only organise the prompt; they don't limit the AI |
| `root: Page` | `root: "Page"` |
| `bindSource()` used as a ref | It returns attributes to spread |
| `RendererContent` | `Renderer.Content` |
| `library.extend({ components: [...] })` | `library.extend({ components: { add: [...] } })` |

## The prompt

`openui generate <library file> --spec` writes the component library to a file the server can read without React. Run it before `dev`, `build` and tests, so the prompt always matches the code. The server then builds the prompt for each request with `generateSystemPrompt`. Turn on `toolCalls`, `bindings` and `editMode`, and leave `inlineMode` off, pass the tools this job may use, and give `toolExamples` that cover the language, not one pattern.

Don't use `cloud: true` to make screens. It drops queries, saves, `$variables` and edits. Autofix is the one place that needs it.

**inlineMode** is off for every program the AI writes, as the owner decided on 18 December (`agent/prompt/index.ts`, `agent/prompt/experience.ts`). The AI writes only the program.

### Cleaning OpenUI's generated text

`generateSystemPrompt` writes a general prompt for any app. Some of its lines contradict WidToday's contract or name components we don't register. `agent/prompt/clean.ts` rewrites them by section, right after it runs, for every screen, family-life and experience prompt:

- the inline section is dropped
- the Query section says starting values are always empty, and drops the repeating time
- the Data Workflow is rewritten: no "use the real data as condensed Query defaults", no "call the most relevant tool first". The AI may call a `read_` tool to learn fields and ids, never to copy rows
- "use realistic mock data" becomes: make a screen with a `$variable`, or call a `create_` tool
- "choose components that best represent the content" becomes: the fewest components that do what was asked
- the filter and form sections, which name `Select`, `FormControl`, `Input` and `Form`, become one section about `Choice`; `TextContent` becomes `Text`
- `@OpenUrl` is removed from the steps; the checker refuses web addresses anyway

A test fails if any of these phrases come back after an upgrade, for every library, and another fails if OpenUI's raw text stops containing them, so a renamed section is noticed.

### The contract comes first

The opening lines of every screen prompt are the contract: one ```openui-lang block and nothing else; a root and at least one meaningful action; records only through Query and Mutation, with empty starting values; never a record, a made-up value or a made-up person; share nothing unasked; one statement per line; arguments by position, never by name. The last two were added after gpt-oss-120b wrote named arguments and statements inside lists. The rules after the generated text are short reminders.

### Examples

Each everyday domain the plan names has an example that loads through a Query (`agent/recipes`): records as cards with `@Each` (bills), a summary with `@Sum` and a choice of period, a person's card with their face, a duty with who could step in, what is coming up with `Soon`, and medicines as recorded with Taken and Skipped. No example writes a record. Each passes the checker in a test. A family-life prompt gets only the examples whose components it is offered. Every experience has at least two examples of different shapes, and each passes the checker. No prompt names anyone in the sample family; a test reads `mock/` and checks.

The prompt is part of the product. Limits that matter belong in every prompt that needs them, or better, in the component.

The AI copies and adds to what it is shown. The rule about sharing is in both the prompt and the tool.

## Checking what the AI wrote

After the last line arrives, the server checks the program. It is good only if all of these are true:

- `meta.errors` is empty
- `meta.unresolved` is empty
- `meta.orphaned` is empty
- `meta.incomplete` is false, and there is a root

Then our own checks:

- only the components offered for this request, plus any the screen already had. The prompt, this check and the repair all read one list
- the limits in a component's contract, such as `.max(4)` on a list. OpenUI writes them down, then ignores them and leaves them out of the prompt, so say them in the description too
- how long a story may be, from `config/limits.ts`, for new and changed stories

- every component is inside something that can hold it, because OpenUI doesn't check this
- no Card is inside another Card, even through a Row or a Stack
- every component has the right values wherever it appears. OpenUI's parser and Autofix both miss wrong, missing or extra values inside a repeat, a condition or a function, and they show as blank spaces
- `Query` and `Mutation` are statements of their own, and have no repeating time
- rows and tracker entries are only asked for fields they have, and every id is something this person may use
- every tool it calls is one this person may use
- on a screen, at least one meaningful action: a Button, a CheckItem, an action given to any component, a Card with an action, a control bound to a `$variable`, or a part that acts by itself when pressed (`no-action`)
- nothing that draws its own card inside a Card, through any holder (`card-in-card`)
- a Query's starting values are empty: `[]`, `""`, `0`, `false` or null, all the way down (`filled-start`)
- no legacy component in a new program; a screen being changed keeps the ones it had (`legacy`)
- lists that go together, such as labels and values, are as long as each other when written out (`uneven-lists`)
- a number written into `Amount` goes through `@Money` (`bare-money`)
- at most one main button in a Card (`two-main-buttons`)
- no dose suggestion, no code or password, and no recipient for a treasured thing, in words the AI wrote (`unsafe-words`)
- no outside web addresses
- for someone who isn't the Owner or OwnerDelegate, no tool or word that belongs to private planning
- in planning screens, no claim that something is a valid or binding will

A screen can also fail quietly: if a tool isn't found, `Query` keeps showing its starting value. That value is always empty, so nothing made up shows, and `ProgramView` shows "We couldn't load this" with a way to try again. Every problem the renderer reports for a saved screen is counted by code, once a kind each time it is opened, in `screen_problems`.

A restored version becomes the newest only if today's components can still show it (`rendersToday`).

### Nothing acts until it is checked

OpenUI 1.3.0 doesn't load queries or register saves while a screen streams. A press could still send words to WidToday or open a module, so `usePress` refuses while a screen is arriving or changing. Every component that presses goes through it; the two choices of a story check the same rule.

### "Do" requests and refusals

A request to do something in the records, with nothing on screen, is answered with the app's own card, built from what each tool did ("Added item “Milk”."), with Open and Undo. Undo runs the opposite save through the same screen tool, as the same person; a save that can't be taken back says so. The AI's own words are never the answer. A refusal is the app's card with the tool's own reason.

Give the parser the root name as well: `createParser(spec.schema, spec.root)`.

The checker refuses a `Fact` that isn't worked out from a `Dial`.

If it fails: the everyday screen path sends it once to Autofix, with the same library, through `server/platform/repair`. It returns the whole program, not a patch, so join a change first and compare every untouched line afterwards. The AI is then asked once more with the reasons. If it still fails, the last working version stays and the person is told.

Autofix is now wired into all three. An experience or a story scene is checked after its stream ends; if the language is broken, the joined program goes to Autofix once, is checked again, and only then is the AI asked to write once more. A playable story's plan is a tool call, not OpenUI Lang, so it keeps its three attempts.

The private planner has no second AI rewrite. After its stream ends, its program is checked against the planner's own spec; if the language is broken, it is mended once and the mended program follows a marker. The planner throws away everything it streamed before the marker, so the screen never shows both. Only the program goes to the repair service: never the person's words, and neither is logged or saved.

## Changing a screen

- Ask the AI for only the changed lines, and join them with `mergeStatements(old, patch)`.
- Join after the patch has finished arriving, never during.
- Lines no longer connected to `root` are dropped. `$variables` stay.
- Everything not mentioned in the change must stay exactly the same, character for character. Compare before and after, and reject a change that rewrites more than was asked.
- Keep names stable. A component that keeps its name and place keeps its state; a rewritten page rebuilds everything.

## Life of a component

Appears as its line arrives, waits for its data, is live, updates, is removed. At each step:

- **Arriving:** children may still be missing. Show what's there.
- **Waiting:** values may be empty for a moment. Never assume a list or number exists.
- **Live:** react at once to `$variables`.
- **Updating:** animate what changed, and keep focus and typed text.
- **Removed:** release timers, sounds and 3D resources.

## Saving a screen

Catch on-screen values with `onStateUpdate` and give them back with `initialState`. A saved program without its `end` marker was cut off, so treat it as unfinished.

Store the program and its on-screen values together with `buildMessage`, and read them with `parseMessage`. Record the library version with it. Family records are never stored inside a program.

## What we have seen

- On 16 December 2026 DeepSeek 4.1 Flash wrote stories and discoveries with five small separate libraries, outside the app. The first try passed 12 of 14. Both failures were our components being too strict: it wanted a whale in a list of ten animals, and "morning" where only "sunrise" was allowed. After widening those two, 25 of 25 more story tries passed. Each prompt was 3,000 to 8,000 characters. This checked the language and, for a few, how they look. It didn't judge how good the stories are.
- Both parts behind a choice were ready in 1 to 2 seconds. Nine parts were made for five read.
- A fast model sorted 14 of 14 typed requests into the right card.
- The AI wrote "whale" where an emoji was asked for. A component should accept the plain word as well.

- On 16 December 2026 DeepSeek 4.1 Flash, through the real app in a phone-sized browser, passed all 30 runs of three requests: a shared grocery list, adding a box that counts what is left, and a plant tracker. All were right first time, in about 1 to 5 seconds. Fourteen other requests passed 68 of 70 checks; the other two were poems with nothing to do, which are meant to be refused.
- Autofix kept every query, save and `$variable` in 15 programs, 11 of them deliberately broken. It called two broken ones valid, for the reason given above.
- A saved screen outlives the day it was made. The AI once wrote `"2026-12"` to mean "this month". Tools now take a `period` that moves with time.
- The AI copies what the examples do. When they had totals nobody asked for, so did its screens. Each example now says what was asked.
- A fresh AI given only the generated prompt and one question wrote a 2D and 3D planets screen that worked first time. That was one question on one strong model.
- On 16 December 2026 the examples above, the two-line change, a failed save, and typed text surviving a change all passed with the installed 1.3.0 packages, in a simulated browser. They were written by hand, so this says nothing yet about how well an AI writes them.
- Nested modules, shared lists that differ per person, adding, reordering and removing modules all worked with the real renderer, using hand-written programs.
- A screen can have zero errors and still look wrong. Look at screens; don't only check for errors.

- On 18 December 2026, with the cleaned prompt, the contract and the new checker, the same fourteen requests as above: DeepSeek 4.1 Flash passed 27 of 28 (26 first time); gpt-oss-120b passed 11 of 28. The thirteen domain requests in `tests/ai/domains.ts`, twice each: DeepSeek 26 of 26 (17 first time), gpt-oss 20 of 26. gpt-oss's failures were mostly the language itself: named arguments, statements inside lists, `Query` inside a list, and no action until reminded. gpt-oss's median request took 4.5 to 5 seconds; DeepSeek's took 12.5 to 24, and its slowest tenth up to 80.

## What has not been tried

- Streaming a change into an open screen has not been tried with the real AI.
- The repair service has only been tried with a stand-in. A real Autofix key is not set up in this build.
- The private planner has not been run with the real AI since 17 December. On 18 December gpt-oss-120b made all eight kinds of experience through the request loop and an 8-bit adventure was read to its end; 2 of 10 story requests failed. They were not looked at in a browser, and no change was asked for.
