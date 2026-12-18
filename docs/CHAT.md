# WidToday: the household agent and its chats

## The idea

One assistant serves the whole household. Everyone talks to the same WidToday, and every request carries the signed-in person, so what it can see and do changes with who is asking.

The AI makes and runs interfaces instead of making people do everything by chatting. **Every answer from the AI is OpenUI Lang rendered by the OpenUI renderer**: a root component and at least one action. It stays, works by itself and can be used again. The chat box is how people start, steer and change those screens. A short line is never the answer. A card with buttons, a picker or a line is the app asking, confirming or reporting something around the answer.

## Chats

| Chat | Who is in it | When WidToday answers |
|---|---|---|
| **Our household** | Everyone at home, always. It can't be left or deleted | When someone writes "@WidToday" or presses its button |
| **You and WidToday** | One person. Private, always there | Always |
| More chats of your own | Only you, until you add someone | Always while you are alone in it, then when asked |
| The chat of a screen, an app or a story | Whoever may use that thing | Always, because the chat is about that thing |
| Two people, or a group | Those people | When asked |

- The household's chat and each person's own are at the top of the list and never move.
- Adding someone to a chat of your own turns it into a group. They see only what comes after they join.
- In a chat with others, WidToday uses only what everyone there may already see.
- In a chat of your own it also reads the last few messages, so "make it bigger" means the thing above.
- Nobody else can open a private chat, including the Owner.

## What comes back

- Every AI answer is one OpenUI Lang program with a root and at least one action. A short line, a sentence or a single card is not an answer.
- A new screen streams into the chat as it is written, line by line, in an empty chat.
- A change streams into the screen that is open. The whole old screen stays until the new lines begin, so it never shrinks or blanks. Typed text, values and scroll stay.
- If a mended program replaces what streamed, the saved screen takes its place without losing what was typed.
- The language and safety checks, the one repair and the one rewrite all happen after the stream ends. Nothing is saved until it passes.
- "Add 500 for milk" does it, and nothing is made. The answer is the app's own card, built from what each tool did ("Added money “milk”, 500."), with **Open** and **Undo**. The screen that shows the record comes under the card, refreshed. Open goes to that screen, or asks WidToday to show it when nothing does yet. Undo runs the opposite save through the same screen tool, as the same person; a save that can't be taken back says so. The AI's own words are never the answer.
- When something can't be done, the card says the tool's own reason, never the AI's words.
- Nothing on a screen can be pressed while it is arriving or changing.
- A screen that appears twice in a chat is live only the last time. The earlier one is a short line.
- Choosing between two meanings, asking a grown-up, and anything that went wrong are cards with buttons.
- Opening a module, an app or a story's chat puts the live thing inside its chat.

## Household continuity

The knowledge, responsibilities, decisions, plans and memories that let a home keep running are ordinary records: who does what and who can step in, how things are done, what was decided and why, where papers are, who to call, what is planned.

- In a chat between people, anyone can press a message and keep it as a decision, a thing to know, or a memory. The AI doesn't read along to collect things.
- **What our home knows**, on the Family page, shows it all to each person as far as they may see it, and says what only one person knows or can do.
- Something kept from the household's chat is shared with the household. From a private chat it stays private.

## What is private

Everything starts private to the person who made it. **Made here** lists what someone made and what was shared with them, apart from each other. Nothing is listed for someone who can't open it.

## One layout

There is a toolbar and one page, never three panes. On a phone the toolbar is along the bottom; on a wide screen it is down the side, with the chats in it, and can be hidden. A screen fills the chat; its own address, `/open/<id>`, opens it alone with a way back.

## How Agent Interface is used

| Part | Used for |
|---|---|
| `llm` | Our own route, `app/api/chat`, in AG-UI events. Every check stays on the server |
| `storage.thread` | Chats in our database, each one opened through its own permission check |
| `storage.artifact` | What someone made or was given |
| `artifactRenderers` | One for each kind: screen, story, app, and the cards for choosing and for trouble |
| `artifactCategories`, `ArtifactNav` | Made here: screens, stories, apps and the rest |
| `artifactAutoOpen` | Off. A screen lives in the chat, not in a side panel |
| `components` | Who said what, with faces. One line while WidToday works |
| `path`, `onNavigate`, `Route` | Each page has its own address, and a reply carries on while someone looks at another page |
| `Sidebar`, `SidebarItem`, `ThreadHeader`, `MobileHeader`, `Welcome`, `Composer` | The toolbar, the chat's name and people, ideas in an empty chat, and the box with photo, voice and @WidToday |
| `starters` | Ideas that suit the person, only in an empty chat |
| `theme` | WidToday's colours and type |
| `Workspace`, `ModelSwitcher` | Not used: one is a third pane, the other isn't a family's question |

Inside a screen, `Query`, `Mutation`, `$variables` and actions work without the AI.
