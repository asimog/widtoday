# WidToday: decisions

Only the owner decides product questions. Add new decisions here with the date. Don't settle an open question in code.

## Decided by the owner

**Product**

- The everyday family app is the centre. Its records feed private planning. (16 Dec 2026)
- The Will Planner and What if I died today? are for the Owner and OwnerDelegate only, and are not a death simulator. (16 Dec 2026)
- No games and no game engine. Stories are generated or playable. (16 Dec 2026)
- Stories are not written in OpenUI Lang. A story part is narrative with an optional scene. (16 Dec 2026)
- 2D is the default. The whole app must not be in 3D. (16 Dec 2026)
- Four fixed pages: Home, Family, Explore, More. Home differs for each person. (16 Dec 2026)
- People can customise their page and ask for any module or app. Parents can add modules to a child's page. (16 Dec 2026)
- No push alerts. (16 Dec 2026)
- The Will Planner has six parts. No drafted will, no local legal rules, no risk score. (15 Dec 2026)
- How documents are shared after a death is not designed. (15 Dec 2026)
- Scope is never cut or postponed without the owner's words. (15 and 16 Dec 2026)

**Docs**

- Docs are split by subject and don't link to each other. Stories, science, making, quests, collections, memories, albums and books share one doc. Children's safety lives with permissions. The component list waits. (16 Dec 2026)

**Accepted on 16 Dec 2026**

- Only the Owner or OwnerDelegate can turn children's mode off.
- Children can share what they make without approval. They can't start a group chat or join one unless added.
- Someone added to a group sees only what comes after they join.
- The OwnerDelegate can do everything the Owner can, except remove the Owner.
- Vercel AI SDK with our own loop. No agent harness. (16 Dec 2026)
- One backend that can run three ways: testing, deployment and a local server. (16 Dec 2026)
- Deployed on Vercel first, with Supabase. No separate worker. This replaces keeping family data on the owner's computer. (16 Dec 2026)
- The code isn't tied to one platform. Providers are chosen by settings. (16 Dec 2026)
- Saved screens never check for changes. Shared things refresh when opened or returned to. Live updates are a setting, off to begin with. (16 Dec 2026)
- Uploads are small, and every limit is a setting. (16 Dec 2026)
- Sample data and demo simulations are never hardcoded. They stay in a separate `mock/` folder.
- Old docs are archived, not read. These docs and the owner's decisions are the only authority.
- Testing uses the real AI service and PGlite. (16 Dec 2026)
- The component list is agreed after the backend and business logic. (16 Dec 2026)
- AI-made pictures are optional and set by the Owner. Otherwise WidToday draws its own art. (16 Dec 2026)
- Narration can use a service such as ElevenLabs as an option. (16 Dec 2026)
- English only. (16 Dec 2026)
- Blocked subjects, age bands, and how long deleted things and old versions are kept are set by the Owner. (16 Dec 2026)
- The owner is designing the Will Planner separately, including the EstatePlan summary. (16 Dec 2026)
- The first Owner joins by a one-time link printed by a command. (16 Dec 2026)
- OpenUI's inlineMode is on everywhere. Text around a screen never reaches a person, except a story's narrative. (16 Dec 2026)
- Testing spends at most $5 on AI, held as a setting and never in code. (16 Dec 2026)
- Testing uses DeepSeek 4.1 Flash on Nebius, through an OpenAI-compatible address. The code must work with any such model. (16 Dec 2026)
- When a screen fails our own checks, the AI is asked once more, with the reasons. Every error, rate limit and failure is shown to the person, with exactly what went wrong. Nothing fails silently. (16 Dec 2026)
- Children start with every experience feature, and with no tasks, money, planners or other everyday features. The Owner or OwnerDelegate chooses what each child can use. Children never have the private planning tools. (16 Dec 2026)
- A parent can give a child a chore, and each person sees only their own part of a chore list. (16 Dec 2026)
- OpenUI's install scripts, usage reporting and development widget stay on. (16 Dec 2026)
- **Deferred by the owner:** speech to text. (16 Dec 2026)

## Accepted as recommended, can still change

The owner accepted these together. Treat them as the plan, and raise it if one turns out wrong.

- Supabase added through Vercel's marketplace
- Next.js, standard Postgres, and a private S3-style file store for photos, voice and documents
- Our own simple gallery. Photos are shrunk before upload and full-size originals aren't kept by default
- Thesys for repair and web search. Models come from any OpenAI-compatible address, with our own prompt so no language features are lost
- A strong model for creating and a fast one for small changes
- The sample family is a separate deployment with its own data
- Voice recordings kept and played as recorded; the browser's own voice reads aloud unless a service is turned on
- Faces on top for private chats, with a page for each person
- The "no chat" rule is about the AI; family members can message each other
- A child can move but not remove a module a parent added
- The AI arranges each home, with the Ask button always available
- A playable story's whole shape is planned first, then each part is written when reached
- A story picks its own theme
- 3D in science, worlds, characters, treasured objects and key story scenes
- Pictures from family photos, image search and drawn art, with AI-made pictures as an option

## Filled in while writing, confirmed by the owner

The owner reviewed these on 16 Dec 2026 and kept them.

- A person decides whether anyone is told when they miss a check-in.
- Adults can add a module to a child's page directly, and to another adult's only by asking.
- If a child says something worrying, WidToday points them to a trusted grown-up and offers to message one.
- Quests give something to keep, with no streaks or rankings.
- In the sample family, each visitor gets their own copy of the records.
- Browser copies for offline use never include planning, documents or messages.

## Still open

- The full component list, after the backend and business logic.
- Which picture service and narration service to offer first. Neither is needed to build.
- The starting list of blocked subjects for children, for the owner to review.
- **How long each of these lasts before it stops working by itself.** Each one is saved in the database with the date and time it ends, and that is checked every time it is used. The lengths are settings in `config/limits.ts`.
  - A device staying signed in: 90 days for now. After that the person needs a new link. (`sign_ins.expires_at`)
  - A joining link that nobody has used: 72 hours for now. (`invitations.expires_at`)
  - A yes from an adult that hasn't been used: 24 hours for now. (`approvals.expires_at`)
- Whether lists and trackers count as everyday features for children. They are in the everyday doc, so children start without them for now and the Owner can turn them on.
- Which websites a child's search may reach. None for now, so a child's search doesn't run even when it is turned on.
- Whether someone's role can be changed after they are added. Not possible yet; a wrong role means removing the person and adding them again.

## Not proven yet

Test these early. Everything else depends on them.

- Live updates, if the setting is turned on
- Frame rate and touch in 3D on real phones
- The free plan's limits under real use
- A long request finishing after its page is closed
