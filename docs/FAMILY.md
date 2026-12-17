# WidToday: the Family page

## Faces on top

The Family page opens with a row of faces: **Our household**, then each person or group, then **+**. The feed is under them.

- Tap **Our household** to open the chat everyone at home shares.
- Tap **a person** to open a private conversation with them, on the Chat page.
- Tap **+** to start a group with only the people you pick, such as "Grandparents" or "Just us". Children don't see this button.

This keeps private chats one tap away without a crowded list. A dot shows that something is new. It never shows what it says, so nobody reads a private message over a shoulder.

Under the faces are the family's own pages: **What our home knows**, **Our family's history** and **The Family Storybook**.

## The feed

The feed is how a family keeps up with each other. It shows things people chose to share: a finished story, a memory, new photos, a milestone, a project, a question to everyone.

- A post points to the real thing. Opening it opens the thing itself, never a copy.
- People can react, comment, or reply with a voice note.
- A post reaches everyone or only the people chosen.
- If someone loses access to the thing, the post stops showing it to them.
- There are no public profiles, followers or strangers.

Nothing is posted by itself. When something is worth sharing, WidToday offers; the person decides.

## A page for each person

Each pair of people shares a page: messages, voice notes, photos, memories, appointments you help with, and things you made together. It holds only what the two of you already share. It is opened from what points to it, not from the row of faces; a face opens a chat.

## The week as a story

When the family has shared enough, an adult can press "Tell the story of our week" on the Family page, at most once a week. It becomes a short slideshow for everyone, made only from what everyone at home may already see.

## Private chats

- Messages can be text, voice, photos, or anything made in WidToday.
- Only the people in the conversation can see it. Nobody else can, including the owner.
- A voice note is kept and played as recorded.

## Groups

- The person who starts a group chooses who is in it and can change that.
- Someone added later sees only what comes after they join.
- Leaving a group is always possible. A child can't start a group or join one by themselves. They are in a group only if someone adds them.

## WidToday in a group

Anyone can write "@WidToday" followed by a request. It answers with something the whole group can use: a vote, a plan, a list, a shared album.

- "@WidToday plan Sunday lunch" gives a vote on what to eat, then offers to add the shopping and the event.
- "@WidToday make an album from the beach" collects the photos people in the group shared.

It reads only the message that mentions it and what that message refers to. It doesn't follow the rest of the conversation. It never answers with a paragraph.

It uses only records that everyone in the group may see, so it can't reveal something to the group that one person knows.

## Sharing anything

| Choice | Meaning |
|---|---|
| Just me | Only the person who made it |
| Chosen people | Named people or a group |
| Family | Everyone in the household |

For each person it's shared with, the maker chooses whether they can see it, add to it, or change it. The maker always stays the owner. There are no copies for each person, so everyone sees the same thing. Children can share what they make without asking.

Changes to who can see something take effect straight away.

## Doing things together

Two or more people can open the same story, album, list or project and see each other's changes when they open it or come back to it, or straight away if live updates are turned on. Playable stories can be read together, so a grandparent and grandchild in different homes can choose together.

## What has been tried, and what has not

- The faces, groups, feed, reactions, comments and the week's story have tests in `tests/server` and were walked through in a browser on 16 and 17 December.
- The Family page was opened at 390 px and desktop width when it was redesigned.
- **WidToday answering in a group has not been tried with the real AI since the current libraries were built.**
- Live updates have not been proven.
- Nothing has been tried on a real phone.
