# WidToday

A family home that builds itself around each person. You ask, and it makes the app you need: a grocery list, a molecule explorer, a story you can steer, a milestone tracker for your child. What the family records every day also helps the owner and their partner plan, privately, for the future.

Built with [OpenUI](https://www.openui.com) for the "Burn the Chat" buildathon. The AI never replies with chat. It replies with a working screen.

**Status:** the app works from end to end. The Will Planner waits for its design, and nothing has been tried on a real phone yet.

To run it for your own family, copy `.env.example` to `.env.local`, then run `npm install` and `npm run dev`. Open it, and set up your home with your name, a username and a password: you become its Owner. If the Owner ever loses every way in, `npm run owner-link` prints a one-time link.

To put it on the internet, follow `DEPLOY.md`: Vercel deploys `main`, and needs a Postgres database and an S3 bucket because a function has no disk. `vercel.json` also runs the daily tidy once a day.

Coding agents: start with `AGENTS.md`.
