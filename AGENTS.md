# AGENTS.md — WidToday

**You are working on WidToday**, a generative family home built on OpenUI for the "Burn the Chat" hackathon, Application track.

GOAL: Win the Burn the Chat Hackathon.
We are now at production hardening and deployment stage. 
If code and docs disagree, the code is right.
Use the OpenUI Skill

## Burn the chat: what it means
WidToday replaces reading an AI's replies with using them. There is a chat box, and what comes back inside the chat is a rendered interface with components and actions, which stays and keeps working.

- The AI writes no paragraphs, reasoning, plan text or tool trace. At most one short line may stand above a screen; it is not the answer.
- The AI never asks a question in prose. Clarification is a card, a picker or **one** labelled input.
- No sequence of questions. No wizard.
- Every app, module and story opens inside its own chat, with the live thing in it.
- An answer with only prose, no root, or no action fails.

This rule is about the AI. Family members can message each other, and stories contain narrative.

WidToday is a family home that builds itself around each person. You ask, and it makes the app you need.

- One install serves one household: Owner, OwnerDelegate (the partner), adults, children and grandparents.
- Everyone has the same five pages, Home, Chat, Family, Explore and More, in a toolbar. Chat holds the household's shared chat, each person's own, and the rest.
- One persistent assistant serves the household. Every request carries the signed-in person, with their own memories, preferences, chats and files.
- Every answer from the AI is OpenUI Lang rendered by the OpenUI renderer: a root component and at least one action. Never a short line, never prose, and never a single card on its own.
- The AI never answers with a lot of text. Every reply is a screen, inside the chat. People may message each other. 
- The AI writes OpenUI Lang, plus the narrative of stories. Our code does the hard parts.
- There are no games. Stories are either generated (no choices needed) or playable (choices needed).
- Screens are 2D React by default. 3D appears only where it helps someone understand or explore.
- The Will Planner and "What if I died today?" are for the Owner and OwnerDelegate only. Nobody else can tell they exist.


## The AI model

- The model is `zai-org/GLM-5.3-Flash`, not gpt-oss.
- Use only Nebius Token Factory's **public** endpoint, `https://api.tokenfactory.nebius.com/v1`, with models from its public catalogue. **Never a dedicated endpoint.** `config/env.ts` refuses any other address, and `server/platform/models` refuses any model the public catalogue doesn't own.

## How to report

- Say what changed, what was kept, and what is blocked.
- Don't call something finished if it's a stub, a mock, a static page or sample data.
- Don't hide a failed payment, a permission refusal, a spending limit or a broken screen.
- When asking for clarification, give the decision, the options as a) b) c), your recommendation, and what each one means.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
