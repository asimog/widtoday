# WidToday

A family home that builds itself around each person. You ask, and it makes the app you need: a grocery list, a molecule explorer, a story you can steer, a milestone tracker for your child. What the family records every day also helps the owner and their partner plan, privately, for the future.

Built with [OpenUI](https://www.openui.com) for the "Burn the Chat" buildathon. The AI never replies with chat. It replies with a working screen.

**Status:** the core works. The AI writes modules that load and save real records, and a family can join, share and ask an adult.

To run it, copy `.env.example` to `.env.local`, then run `npm install`. Make the Owner's link with `npm run owner-link -- Emma --currency INR`, start the app with `npm run dev`, and open the link.

Coding agents: start with `AGENTS.md`.
