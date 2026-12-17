# WidToday

A family home that builds itself around each person. You ask, and it makes the app you need: a grocery list, a molecule explorer, a story you can steer, a milestone tracker for your child. What the family records every day also helps the owner and their partner plan, privately, for the future.

Built with [OpenUI](https://www.openui.com) for the "Burn the Chat" buildathon. The AI never replies with chat. It replies with a working screen.

**Status:** the app works from end to end. The Will Planner waits for its design, and nothing has been tried on a real phone yet.

To try it with a made-up family, run `npm run mock:open` and open the address it prints.

To run it for your own family, copy `.env.example` to `.env.local`, then run `npm install`. Make the Owner's link with `npm run owner-link -- Emma --currency INR`, start the app with `npm run dev`, and open the link.

Coding agents: start with `AGENTS.md`.
