# Deploying WidToday on Vercel

WidToday runs on Vercel from the `main` branch. This file lists what a deployment needs, what
Vercel cannot do for us, and the steps to take before and after the first deploy.

The code already supports everything below: `config/env.ts` is the only file that reads the
environment, and `server/platform/database` and `server/platform/files` choose Postgres and S3 by
address. Nothing here is a mock or a placeholder.

## What Vercel cannot do

Vercel Functions have no disk that survives a request, so the local defaults cannot be used in
production:

| Setting | Local default | On Vercel |
| --- | --- | --- |
| `DATABASE_URL` | `.data/db` (PGlite folder) | A Postgres address. `POSTGRES_URL` is also accepted (Vercel/Neon marketplace). Use the **pooled** address. |
| `FILES_URL` | `.data/files` (folder) | The `https://` address of an S3 bucket, with `FILES_KEY_ID`, `FILES_SECRET` and `FILES_REGION`. |
| `LIVE_UPDATES` | `chats` | `off`. The live bus is in memory, so it only reaches the instance that answered. With several instances, a tab may miss a change from another one. Everything works without it. |
| Uploads over 4.5 MB | Sent through `/api/files/[id]` | Vercel refuses request bodies over 4.5 MB. With S3 set, the browser uploads straight to the bucket with a signed address, so photos and videos up to the app's own limits still work. |

`DATA_KEY` is not optional in production: without it documents cannot be encrypted or stored, and
the app says so instead of losing them.

## Steps

### 1. A database

Create a Postgres database (Vercel's Neon marketplace add-on, Neon, Supabase, or any Postgres). Copy
the pooled connection string, with `?sslmode=require` if the provider gives it. WidToday creates and
changes tables only through `drizzle/`, never at request time.

If the provider is Supabase, its Vercel integration writes `POSTGRES_URL` with `sslmode=require`.
`pg` 8.23 reads `require` as `verify-full`, and Supabase's pooler certificate chain does not pass that
check. Set `DATABASE_URL` yourself as well, to the pooled address on port 6543 with
`?sslmode=require&uselibpqcompat=true`: the connection stays encrypted, with libpq's meaning of
`require`. `DATABASE_URL` is read first, so it wins over the integration's value.

### 2. A bucket

Create an S3-compatible bucket: Cloudflare R2, AWS S3, Supabase Storage's S3 endpoint, or Tigris.
Keep it private; WidToday serves every file through its own permission check. `FILES_REGION` is
`auto` for R2 and Tigris, and the provider's region for AWS.

### 3. The project

```sh
npx vercel@latest link      # create or link the project
```

Connect the repository in the Vercel dashboard and set **Production Branch** to `main`. Every push
to `main` then deploys; every other branch and pull request gets a preview.

### 4. Settings

Set these in **Project → Settings → Environment Variables** for Production (and Preview, if previews
should work). The full list, with what each one means, is in `.env.example`.

Required for the app to be useful:

| Name | Value |
| --- | --- |
| `MODEL_API_KEY` | A Nebius Token Factory key. |
| `MODEL_STRONG`, `MODEL_FAST` | `zai-org/GLM-5.3-Flash` |
| `MODEL_STRONG_PRICE`, `MODEL_FAST_PRICE` | `0.15/0.03/0.50` |
| `MODEL_BASE_URL` | `https://api.tokenfactory.nebius.com/v1` (the only address accepted) |
| `DATABASE_URL` | The pooled Postgres address. |
| `FILES_URL`, `FILES_KEY_ID`, `FILES_SECRET`, `FILES_REGION` | The bucket. |
| `DATA_KEY` | 32 random bytes in base64. Keep a copy: losing it loses the documents. |
| `SETUP_KEY` | At least 8 characters. The first setup form asks for it. |
| `APP_ADDRESS` | `https://` + the production domain. Used to write links. |
| `CRON_SECRET` | At least 16 characters. The daily cron sends it; `config/env.ts` reads it as `DAILY_KEY`. |

Set `OPENUI_DEBUGGER=auto` (off in production) and `LIVE_UPDATES=off`. Add `REPAIR_*`, `SEARCH_*`,
`FIRECRAWL_*` and the optional `PICTURE_*` / `NARRATION_*` settings only if they are wanted; each
service stays off until all of its settings are present.

Keep `AI_TEST_SPEND_LIMIT` out of production. It belongs to the AI tests, not the app.

Give each variable the **Production** scope. Vercel preview deployments then get none of them, and
each preview fails on its own without ever touching the production database. If previews should
work, give them their own database and bucket first.

### 5. Tables, before the first deploy

Run the migrations against the production database from a machine, before the new version answers
anyone:

```sh
DATABASE_URL='postgres://...' npm run migrate
```

Run the same command after adding a migration with `npm run tables`, and always before merging that
change to `main`. WidToday does not migrate a Postgres database at request time, so a table that is
missing is an error until this runs.

### 6. The daily tidy

`vercel.json` schedules `GET /api/daily` once a day at 03:00 UTC. Vercel sends
`Authorization: Bearer $CRON_SECRET` when `CRON_SECRET` is set, and the route answers with 404 to
everyone else. A Hobby plan allows two cron jobs, each once a day.

### 7. Deploy

Vercel deploys **production from `main`**. Merge the work into `main` and push it; a push to another
branch only makes a preview.

```sh
git switch main
git pull --ff-only origin main
git merge --no-edit <the branch you worked on>
git push origin main
```

Or, without a Git connection:

```sh
npx vercel@latest deploy --prod
```

### 8. Check it

1. Open the production address and set up the home with `SETUP_KEY`. That person becomes the Owner.
2. Ask for something (for example "a shopping list for this week") and check that a screen appears
   and stays usable after a reload.
3. Add a photo and look at it in another browser signed in as the same person.
4. Open a chat in two tabs and send a message; without live updates, the other tab sees it after a
   refresh. That is expected.
5. Run the daily tidy by hand:
   `curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/daily`.
6. In the dashboard, confirm the cron ran and the function logs show no `The AI is off` line.

## What to look at when something fails

- **`The AI is off` in the logs** — `MODEL_API_KEY`, the model name or its price is missing, or the
  model is not in Nebius's public catalogue. `instrumentation.ts` says this at cold start, and every
  model call checks again.
- **`These settings are not valid`** — the setting named in the message is malformed. The message
  names settings, never values.
- **A database error about a missing table** — run `npm run migrate` against that database.
- **`FILES_URL is an address, so FILES_KEY_ID and FILES_SECRET must be set too`** — the bucket
  settings are incomplete.
- **An upload stops at a few megabytes** — the browser is sending through the app instead of the
  bucket. Check the S3 settings; the direct upload is only offered when they are complete.
- **A 504 from a screen that writes** — the model took longer than the function's 300 seconds. The
  job is retried from the app; check the Nebius status and `MODEL_REASONING_*`.

## Vercel MCP for coding agents

The Vercel plugin (`github:vercel/vercel-plugin`, installed with
`opencode plugin add github:vercel/vercel-plugin`) adds Vercel's official MCP server,
`https://mcp.vercel.com`, once for every project on the machine. Do not also add it to a repository
config: two entries with the same name ask for authorization twice. Each person signs in to their own
Vercel account with `/mcps` → `vercel`; the OAuth grant is never written to this repository.

Useful when a deploy fails: the MCP server can list the latest deployment and read its build logs,
which is faster than copying them out of the dashboard. It cannot be used until someone has signed
in.
