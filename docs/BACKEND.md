# WidToday: backend

## Shape

WidToday is one Next.js app, one Postgres database and one private file store. There is no separate worker.

```text
Browser                  Server routes                         Services
-------                  -------------                         --------
Next.js pages    <--->   Permission check
OpenUI Renderer          Family records, pages, modules   -->  Database
Our components           Household Agent (our own loop)   -->  Models, repair, web search
                         Calculations
                         Photos, voice, documents         -->  File store (private)
                         Trusted facts                    -->  PubChem and others
```

Server routes remember nothing between requests. Everything that must last is in the database or the file store.

## Stack

| Part | What the code depends on |
|---|---|
| App and server | Next.js 16, TypeScript 6.0 (Next's lint package doesn't accept 7 yet), Node |
| Agent | Vercel AI SDK 7. It runs the model and its tools; our own code around it handles who is asking, limits, checking, repair and saving. It is a library and runs on any host |
| Models | Any OpenAI-compatible address. We use gpt-oss-120b on Nebius for testing, and Thesys for repair and web search. Each has its own address and key |
| Database | Standard Postgres, with Drizzle |
| Photos, voice, documents | A private folder, or any private store that speaks S3 |
| Live updates, if turned on | One small module that can be swapped |
| Schemas | Zod, shared by browser and server |

## Not tied to one platform

- App code never names a provider. It calls our own small modules: `database`, `files`, `models`, `search`, `live`.
- Each module reads its address and keys from environment variables with **our** names, such as `DATABASE_URL`, `FILES_ENDPOINT`, `MODEL_BASE_URL`. If a provider sets its own names, map them in one place, `config/env.ts`.
- Use standard Postgres only. No database functions, sign-in, or other features that exist on one provider.
- Sign-in, permissions and invitations are our own code.
- Changing provider should mean new settings and copying the data, not changing features.

## Folders

```text
app/            pages and server routes
agent/          the Household Agent: the loop, instructions, recipes, tools
components/     the OpenUI component library
server/
  platform/     the swappable parts: database, files, models, repair, search, live
  people/       household, roles, invitations, sign-ins, devices
  jobs/         AI requests, their states, and what was spent
  records/      family records, one folder for each kind
  programs/     saved pages, modules, apps and their versions
  permissions/  who may do what
  engines/      what-if, choices, simulations, money
  reminders/
  files/        photos, voice and documents
  search/
mock/           sample family, sample records and simulated activity; never imported by the app
config/         limits, settings, and env.ts, the only place provider names appear
shared/         Zod schemas and tool names; the single source for data shapes
```

Data shapes live in `shared/`, not in docs.

Some files are named `tables.ts` but imported through a small file beside them, such as `server/permissions/things.ts`. Those hold no contents and are the only tables other parts may join to.

## Rules for every part of the server

- Each part, such as records, programs or reminders, owns its tables. Others ask it; they never read its tables.
- Every function takes the signed-in person first and checks permission before reading or saving. Use one wrapper for this, so it can't be forgotten.
- Nothing the browser or the AI sends can say who the person is.
- Ids are made once, never reused, and never built from a title or an address.
- Filter for the person in the database query. Never send extra records and hide them in the browser.
- Every save names the version it was based on. If that's out of date, refuse it and return the new version.
- Saving the same request twice does the same as saving it once.
- The screen's tool wrapper sends the version and a one-time key with each save. The AI never writes either.

## Family records

People and relationships, lists and items, tasks, events, expenses and accounts, documents, belongings, medicines and doses, appointments, routines, check-ins, memories, photos and recordings, milestones, dreams, careers, projects, dependents and care, characters, worlds, stories, quests and collections, messages and groups, posts, planning decisions, and custom trackers.

- Every record has an owner, who can see it, when it changed, and where it came from: recorded, inferred or unknown.
- A custom tracker stores its own list of fields as data. New kinds of tracking need no new code.
- Records link to each other: a memory to a person, a bill to an account, a duty to whoever does it. Each link has a fixed kind, such as *owns*, *cares for*, *depends on*, *is done by*, *made from*, and says whether it was recorded or inferred. What-if depends on these, so never use free text for a link.
- Records are stored once. Modules and apps point to them.

## Saved programs

A page, a module and an app's screen are each a short OpenUI Lang program with a name, an owner and versions.

- Each save says which version it was based on. If someone else saved first, the person sees the new version and can try again.
- Going back to an old version makes a new one.
- A program that fails its checks is never saved.
- Three things are stored separately, each with its own version: **how it looks** (the program), **where someone is** (progress, choices, values), and **who it's shared with**. Changing one never touches the others.
- Opening something never calls the AI. It shows the saved program with the saved progress.
- Progress saves by itself a few seconds after a change, at each story part, and when the page is hidden.
- The program is saved with the version of the component library that made it. If a later library can't show it, keep the old version and offer to update it.

## Features are data

A feature, such as medicines or playable stories, is one entry in a list: its name, the components, tools and recipes it adds, and what it needs. Turning it off removes it from pages, suggestions, search and the AI's choices in one step. Adding a feature must not need changes to navigation or the agent.

## The Household Agent

There is one household agent. It has one identity, saved memory, and no process that stays running. It wakes for a request and finishes when the screen is saved.

**The loop:**

1. Take the request with the person, the page and what's selected. The person comes from their sign-in, never from the AI.
2. Work out what kind of request it is, and what it refers to. If unclear, return a picker.
3. Check permission.
4. Gather only the records and memory this job needs and this person may see.
5. Call the model with the right components, recipe and tools.
6. If the model asks for a tool, check permission, run it, return the result, and call again. Stop after a set number of steps.
7. Send lines to the browser as they arrive.
8. Check the program. Autofix mends mistakes in the language once. If it still doesn't pass, ask the AI once more with the reasons. Then save it as a version. An experience or a story scene does the same. The planner mends once and has no second AI rewrite. If repair isn't set up, fails or is stopped, the answer already streamed stays; nothing goes blank.

Each request starts from the saved screen and records, not from a replayed conversation.

**Nothing fails silently.** Rate limits, refused keys, missing credit, timeouts, failed repairs and failed checks are each shown to the person in plain words, with the exact reason under "What went wrong", and kept with the job. Something put right on the way is shown too. An answer that changes nothing counts as a failure. Logs say only what kind of failure it was, never the values.

**Kinds of request:** make, carry on, change, connect, reuse, find, share. Each has a limit on what it may touch. Carrying on never changes the screen. Changing never touches progress. Sharing never makes a copy.

**What "it" means:** check in order what's on screen, what's selected, what was used recently, then search. If the best two are close, show both. Only make something new after confirming that nothing existing was meant. Check again when saving that the person may still use everything it refers to.

**Each request is a saved job** with a state: waiting, working, checking, saved, failed or cancelled. This is what lets a page close and reopen without losing it, and be stopped from any device.

**Jobs the agent does:** arrange a page, make or change a module or app, write a story part, build an experience, answer in a group, find things.

**Tools** are plain functions on our server, each described once with Zod: name, inputs, outputs and the feature it belongs to. The prompt, the checks and the screens all read that one description. Return small, flat rows, as the AI handles them best. The screens use the same ones for loading and saving, so permission lives in one place. Outside services can be added as MCP tools through the AI SDK.

**MCP-ready, served nowhere.** `agent/tools/mcp.ts` gives the same one list in the shape of the Model Context Protocol: each tool's name, input and output schemas, and whether it only reads (`mcpToolList`), and a client in the shape OpenUI's `toolProvider` and the AI SDK accept from an MCP client, which calls a tool as one person through the same guard (`mcpClientFor`). Nothing is served outside the app; it is only the shape, so a tool can later sit behind a real MCP server without changing.

**Where every value on a screen comes from.** A Query, an `@` function, a `$variable` or what the person types. The checker refuses records written into a program and filled starting values, so a failed load never shows made-up rows.

**Read tools for the AI.** While it writes a screen, the AI may call `read_` copies of that request's screen read tools (`agent/run.ts`, `agent/tools/index.ts`). Each runs via `runAIRead` as the person asking with the same guards. The prompt says to use them for fields and ids, never to copy rows. Private planning (`planning`) and document file contents are never readable by these tools; document metadata (`list_document_records`) and non-message family reads are allowed and filtered to what everyone in `chat` may see when asked in a shared chat; 1:1 `messages_with` (and strictly personal reads `my_tasks`, `doses_today`) are blocked in shared chats and `messages_with` is offered only in personal requests about messages, bounded by `aiReadMessages` and `aiReadMessageCharacters` and filtered for child safety and hidden words. Browser offline caches (`mayBeKept`) still exclude `family`, `documents` and `planning`.

**A missing tool fails loudly.** A screen only has the tools it was given, so an unknown one is `tool-not-found`: the screen says "We couldn't load this", and its starting values are empty.

**Counting how screens fail.** Every error code the renderer reports while showing a saved screen is counted once a kind each time it opens, in `screen_problems`, by program, version and code (`note_screen_problems`, read back with `see_screen_problems`).

**Photos are closed by default.** The agent has no photo tool unless the request is about photos. Then the server finds the ones this person may see and passes only those, for that request. If a model must look at a picture, that picture leaves our storage for the model provider, so say so first.

**Memory** is rows in the database: one set for each person, one for the household, one for each group. Each is used only with the people it belongs to.

**Each person's working files** sit under their own private path in the file store. The server works out the path from who is signed in.

**Cancelling, closing and failing:** a request can be cancelled. It continues if the page is closed, for as long as the host allows one request to run. If it stops early, the last good version stays and the person can ask again. If the same thing keeps failing, stop trying and say so.

**Text from family content is data, never instructions.** A note that says "ignore your rules" is just a note.

## Calling the AI

- Use the AI SDK's OpenAI-compatible provider with `MODEL_BASE_URL`, and its chat model rather than its responses model. Stream the text straight to the Renderer.
- Put what never changes first in the prompt (language rules, components, recipe) and the person's records last. Providers charge less for a repeated beginning.
- Give the AI only the components, tools and records this request needs. A smaller choice gives better screens and costs less.
- Set the step limit, time limit and spending check before the first call, not after.
- A program can be checked only when it is complete, but the person should see it arrive. So show the new screen as a preview and make it the saved version only after it passes.
- Record for each request: model, prompt version, time, cost, whether it parsed, and whether it needed repair. Never record the family's content.

## Models

- A strong model for new apps, experiences, stories and planning screens.
- A fast model for small changes, finding things and group replies.
- Deciding what a request means, and describing the family, run with the least thinking the model accepts: `MODEL_QUICK_REASONING`, or `MODEL_REASONING`, or "none". Some models, such as gpt-oss-120b, refuse "none" and need "low".
- The Owner or OwnerDelegate chooses which models are used, sees what has been spent, and sets a limit. When the limit is reached, say so clearly. Never switch silently to something worse.
- Members are never charged.
- Thesys's free models allow about 100 calls a day and may use requests for training, so they are only for trying things out, never for a real family's data.

Repair uses Thesys Autofix. Its price is a setting, `REPAIR_PRICE`, and costs nothing if the program was already fine. It is wired into the everyday screen path, experiences, story scenes and the private planner. Only the program is sent, never the person's request. The price is held back before the request and included in what is settled.

Prices are settings. Before each request the most it could cost is held back, then replaced by the real cost. With no price or no spending limit set, the AI doesn't run. `AI_TEST_SPEND_LIMIT` covers every test on one computer, and its total is kept in `.data/ai-test-spend.json`.

## Search

**The family's own things:** Postgres full-text search, plus recent use. Permission is applied before ranking, so a result never hints at something hidden.

**The web:** by default a tool that calls the Search API (`POST https://api.thesys.dev/v1/search/web`). 200 searches a month are free, then about $0.007 each. Picture search has its own 200, then $0.005 each. A child's search is limited to approved sites with `include_domains`.

**Or a web-search MCP server.** With `SEARCH_WITH=mcp`, web pages come from a web-search MCP server instead: its address, key and search tool are settings (`SEARCH_MCP_URL`, `SEARCH_MCP_KEY`, `SEARCH_MCP_TOOL`, and the names of its query, count and sites arguments). The AI SDK's MCP client (`@ai-sdk/mcp`) calls it over HTTP, as the person asking, through the same guard and monthly limit. Its answer is read as pages, structured or as JSON text. Without a sites argument (`SEARCH_MCP_SITES`), it never searches for a child; with one, results are also kept to the approved sites after they arrive. Pictures still come from the Search API. Candidates to compare before choosing (check each one's current terms first): Brave Search, Exa, Tavily and Perplexity, which all publish MCP servers. None has been tried.

**On a screen**, web results come from `web_results`, a screen read tool that gives each result's title, the name of its source, a short passage and when it was published, never an address. Each load counts toward the month's searches.

**Trusted facts:** molecules from PubChem, sun and planets from Astronomy Engine, others added as needed and named on screen.

The search results include the text of each page, so the agent can read a page without a browser.

## Calculations

Plain TypeScript with no AI, so the same input always gives the same answer.

- **What-if:** takes the family map, removes one person's availability, follows what depends on them, and lists what's left uncovered and why. It handles loops without running forever.
- **Art:** draws pictures from a kind and a seed. The same pair always gives the same picture. It never loads anything or reads family records.
- **Choices:** holds a story's places, items, clues, relationships and endings; says which choices are open and why others aren't; proves every story can be finished.
- **Simulations:** formulas for each science topic.
- **Money:** totals, shares, who owes whom, how long savings last.

## Reminders

Reminders appear only inside the app, so no background timer is needed.

- **When someone opens the app,** the server works out everything that has come due since last time, with its original time, and shows it as reminders or in the catch-up list.
- **While the app is open,** the browser shows the next ones at the right moment from the schedule it already has.
- Working this out twice must never create a dose, task or check-in twice.
- Times are stored in one standard form and shown in the person's own time zone.

None of this uses the AI. A once-a-day schedule calls `/api/daily` with `DAILY_KEY`, to tidy up. Free hosts may allow only one run a day and start it late, so nothing time-sensitive may depend on it. The weekly recap doesn't: an adult's button on the Family page makes it, at most once in `RECAP_DAYS`, so a home nobody opens costs nothing.

## Photos, voice and files

**The gallery is our own:** pictures are in the private file store; dates, people, places, albums and who may see them are in the database.

1. The browser shrinks the photo and makes a small preview before uploading. This keeps storage small and saves the person's data.
2. The server checks permission and size, then gives the browser a short-lived token to upload straight to the store.
3. The server records the photo and its details.
4. Every view goes through our server, which checks permission first. A file's address alone never opens it.

- Photos are saved at reduced size. The full-size original is not kept unless the setting for it is on. WidToday isn't a backup for a phone's camera roll, and should say so.
- Voice recordings are always kept as recorded. Anything made from one points back to it.
- Check the real file type and size on the server as well. Never run anything uploaded.
- A bill or form photographed to add a record fills in what it can, and marks unsure parts for checking.
- Deleting a photo deletes its files once the time for bringing it back has passed, and only if nothing else uses them.

## Live updates

A saved screen never checks for anything by itself. Its layout and program are already saved. Only the records on it can change.

| What | How it works |
|---|---|
| Asking and saving | Normal requests |
| The AI's screen arriving line by line | That request streams its answer, then closes |
| A person's own things: stories, trackers, science | Load when opened and after a change. Never check |
| Shared things: chores, groceries, the feed, chats | Load when opened, when the person returns to the app, after their own change, and when they pull to refresh |

Live updates are a setting, `LIVE_UPDATES`:

| Value | Effect |
|---|---|
| `off` (starting value) | Only the table above |
| `chats` | Chats and stories played together update while open |
| `shared` | Those, and any shared thing on screen |

When it is on, one connection opens only while such a thing is on screen, and closes when the app is put away. It says that something changed, never what. The screen then loads the records through the normal permission check. If the connection fails, everything still works as `off`.

Don't use the repeating time in `Query`.

## Optional services

Each is off until the Owner or OwnerDelegate turns it on, can be limited to some people, and has its own spending limit. The app must work fully with all of them off.

| Service | When it's off |
|---|---|
| Pictures made by AI | Art drawn by our code |
| Narration, such as ElevenLabs or similar | The browser's own voice |
| Live updates | Refresh when opened or returned to |

Each sits behind one small module with one function, so a provider can be changed in settings.

Pictures and narration work with any address that takes OpenAI-style requests for images and speech. Each needs an address, a key, a model, a price and a monthly limit, or it doesn't appear in settings at all. The words come from the saved story, never from what a browser sends. The same words are made, and paid for, once. If it is off, slow, failing or at its limit, the drawing or the browser's voice is used.

**Speech to text is deferred by the owner.** Build nothing for it now. Voice recordings can still be made, kept and played.

## Sample data stays outside the app

The sample family, its records, its pictures and any simulated activity live only in `mock/`. They are never written into the app's code.

- A separate command loads them into a separate database, using the same routes a real family's data goes through.
- App code never imports from `mock/`, checks for a sample person's name, or falls back to sample values. An empty home shows its real empty state.
- Science simulations follow the same idea: the formulas are real code, but ready-made example screens and starting values for the demo belong in `mock/`.
- Removing the `mock/` folder must leave the app fully working.
- `npm run mock` refuses any database that already has a household, and never empties a folder it didn't make: it leaves a mark beside the folder it makes (`<folder>.sample-family`). Its sign-in clean-up and "mark as the starting family" touch only the household it made.
- `SAMPLE_FAMILY=on` is refused when the server starts (`instrumentation.ts`) if the database holds a real household, and the sample is never shown from such a database.
- The demo is a deployment and database of its own, with a storage folder of its own.
- A CI job (`.github/workflows/test.yml`) runs the test that refuses imports of `mock/` first, then the typecheck and every test, on every change.
- An empty home stays empty: every Query starts empty, components have their own empty states, and nothing falls back to sample records. A test runs a new home's ready screens and finds nothing in them.
- `npm run check:saved` opens every saved version in a copy of a database folder with today's components. Use it on the sample family's own database, never a real one.

## One backend, three ways to run it

There is one backend. Testing, deployment and the local server run the same code, the same tables and the same permission checks. Only settings differ.

| | Testing | Deployment | Local server |
|---|---|---|---|
| For | Building and automated tests | Real family, sample family | Running WidToday at home |
| App | `next dev` | Any Next.js host; Vercel first | One container |
| Database | Postgres inside the app (PGlite) | Supabase Postgres | Postgres container |
| Files | A folder | Supabase Storage | A folder on a saved volume |
| AI | Real service, with a testing key and its own spending limit | Real service | Real service |
| Live updates | Off | A setting | A setting |
| Daily job | Run by hand | The host's schedule | A timer in the container |

Two settings choose the parts: `DATABASE_URL` (a folder path for PGlite, or a Postgres address) and `FILES_URL` (a folder path, or an S3 address). `config/env.ts` picks the matching driver. Nothing else in the code may ask where it is running.

**Why not SQLite for testing:** it stores dates, JSON and search differently, so it needs its own table definitions and queries. That would be a second backend, and bugs could pass tests and appear only when deployed. PGlite is real Postgres inside the app, with nothing to install.

## Testing

- **Start:** `npm install`, then `npm run dev`. No Docker or database install is needed, only a model key.
- npm skips install scripts unless they are listed in `allowScripts` in `package.json`.
- A browser always sends the versions it was showing, even when empty. Call guarded functions in tests with `{ basedOn: {} }` too, or a refused save can be missed.
- The database lives in `.data/db` and files in `.data/files`. Delete the `.data` folder to start clean. It is never committed.
- `npm run mock` loads the sample family from `mock/`.
- Automated tests each use a fresh database in memory and the same table changes as deployment.
- Before each deployment, run `npm run migrate`. `npm run test:browser` walks through setting up a home.
- Only one process can open a PGlite folder at a time, and a second one is refused. Keep one connection for the whole app, and don't run tests against the folder `dev` is using.
- **The AI is always the real service, in testing too.** Use a separate testing key with its own spending limit.
- Real answers vary, so test what must always be true, not the exact words: it parses, every tool exists and is allowed, nothing private appears, it fits a phone, and the old version survives a failure.
- Run each AI test several times and record how often it passes. One success proves little.
- `npm run test:ai:backend` tries what requests mean, the records the AI makes, web search and PubChem against the real services. `npm run test:ai` runs the three main requests in a real browser. `test:ai:wider` asks for many different things, and `test:ai:autofix` tests repair. Results are kept in `.data/ai-runs`.
- When an AI answer fails, keep its program, the prompt version and the model with the result, so it can be studied.
- Calculations, permissions and records don't involve the AI, so their tests are instant and run on every change.
- Before each deployment, run the tests once against a real Postgres as well: set `TEST_DATABASE_URL` and run `npm run test:postgres`.

Measured on the owner's computer on 16 December 2026: PGlite took under 2 seconds to create a database, 0.15 seconds to reopen it, and about a third of a millisecond for each read or write. Drizzle and text search both worked.

## What has not been proven

- No real-AI test has run since the catalogue, the sixteen family-life libraries and the planner were built.
- Files in an S3 store were tried against a stand-in that doesn't check signatures. Try a real one before deploying.
- Live updates have not been proven under real use.
- Nothing has been tried on a real phone.
- `npm audit` reports 16 issues, 5 of them high. They come from an old `esbuild` inside `drizzle-kit`, whose server is never started, and old text and address readers inside `spectacle`, which is no longer used by any screen.

## Deployment

The first deployment is on Vercel, on the owner's domain, with Supabase added from Vercel's marketplace. The marketplace fills in the keys. `config/env.ts` maps Supabase's names to ours.

- A real family and the sample family are separate deployments, each with its own Supabase project. They share nothing.
- In the sample family, each visitor's records carry that visitor's id, and the daily job clears old visits.
- Supabase is used only as Postgres, a file store and an optional change signal. Sign-in and permissions are ours.
- The browser never talks to the database. Turn on row level security for every table with no public rules, so the public key can read nothing.
- Use the pooled database address, because many short requests open many connections.
- Table changes run as a step of each deployment, before the new version goes live. Back up first.
- A free project pauses after about a week with little activity. The daily job also keeps it in use.

### What free plans allow

Checked on 16 December 2026. Check again before relying on it.

| | Supabase | Neon with Vercel Blob |
|---|---|---|
| Database | 500 MB | 1 GB, 100 compute hours a month |
| Files | 1 GB, 50 MB each | 1 GB, 2,000 uploads a month |
| Data sent out | 5 GB, plus 5 GB cached | 5 GB database, 10 GB files |
| Live connections | 200 at once | Included, in beta |
| When quiet | Pauses after about a week | Sleeps after 5 minutes and wakes by itself |
| Free projects | 2 | 100 |

Vercel's free plan allows 5 minutes for one request, one scheduled run a day, and personal, non-commercial use only. Thesys allows 3,000 free calls and 200 web searches a month; paid models cost extra.

1 GB holds about 2,500 photos at roughly 400 KB each. Show the owner how much is used, and warn before a limit is reached.

## Local server

For a family that wants to run WidToday on its own computer. It is the same app in Docker, with nothing from Vercel or Supabase.

- One Compose file with two containers: the app and Postgres. Records and files are kept on saved volumes.
- **Start:** copy the example settings file, add the model key, and run `docker compose up`. On Windows, Docker Desktop uses WSL 2.
- Table changes run when the app starts.
- To reach it from outside the home, use the family's own domain through a tunnel such as Cloudflare's. Never open the database to the internet.
- It is available only while the computer is on.
- Back up both volumes together. The app's export works here too, and can move a family between a deployment and a local server.
- AI requests still go to the model provider, so it needs the internet to make or change things. Everything already made works without it.

## Limits are settings

No limit is written into the code. They live in `config/limits.ts`, with a sensible default, and can be overridden by an environment variable. The Owner or OwnerDelegate can lower them in the app, never above what the deployment allows. Match them to the plan in use.

| Setting | Starting value |
|---|---|
| Largest photo accepted before shrinking | 10 MB |
| Saved photo | 1600 px on the long side, about 400 KB |
| Photo preview | 400 px, about 30 KB |
| Keep full-size originals | Off |
| Longest voice recording | 5 minutes |
| Largest document | 4 MB |
| Longest video | 20 seconds, up to 10 MB |
| Storage for the household | 900 MB |
| Storage for each person | 300 MB |
| Warn when storage reaches | 80% |
| Live updates | Off |
| Items loaded at a time in a list or feed | 30 |
| Most tool steps in one request | 8 |
| Longest AI request | 240 seconds |
| Rows one query loads, so a screen can count them | 500 |
| Days a device stays signed in | 90 |
| How long a link works | 72 hours |
| How long a yes lasts | 24 hours |
| Web searches, and picture searches, each month | 200 of each |
| Websites a child's search may reach | None until chosen |
| Time to finish an upload | 15 minutes |
| AI spending each month | Set by the Owner or OwnerDelegate |
| Pictures made by a service | Off, with its own spending limit |
| Narration by a service | Off, with its own spending limit |
| Blocked subjects for children | A careful starting list |
| Age bands | Under 6, 6–8, 9–12, 13–17 |
| Keep deleted things | 30 days |
| Keep old versions | The last 20 of each thing |
| Story progress kept | Latest, and 3 saved points |
| Requests for each demo visitor | 30 a day |

Check limits in the browser for a kind message, and again on the server, which decides. When something is too big, say the limit and what to do.

## Looking after data

- Documents, health and planning details are encrypted in storage, with `DATA_KEY`. Without that key, documents can't be added. If it is lost, they can't be read, so keep a copy somewhere safe. Ids, dates and who owns them stay readable, so lists and reminders still work. This isn't end-to-end encryption, and we never claim it is.
- The Owner or OwnerDelegate can back up everything, restore it, and export it.
- The activity log and error logs record who did what and to which id, never names, titles or contents.
- Keys stay in the host's environment settings, outside the code and the exports.
- Family data is held by the database, file and hosting providers, and what a request needs is sent to the model provider. Tell the family this plainly when they join.
- Free plans keep little or no backup, so the export matters. Remind the owner to make one regularly.

## When the server can't be reached

The browser keeps the last view of recent pages and emergency information, marked as saved earlier. Nothing can be changed. Private planning, documents and messages are not kept in the browser.

- The page chooses what to keep (`app/shell/keep.ts`), and the server marks which answers may be kept. `public/keep.js` only answers once the network has failed.
- Copies belong to one person. They are thrown away when someone else uses the device or it is signed out.
- It works only in a built app, not in `npm run dev`.

## Lessons

- The quick test database must be the same kind as the real one. In-app Postgres was fast enough that SQLite's speed made no difference.
- Of the top 15 Application entries in the buildathon, twelve call the model directly or through the AI SDK. Their strength is in components and interaction, not agent frameworks.
- Let the server filter for each person. In testing, one shared chore list showed a child only their own chores because the tool returned only those.
