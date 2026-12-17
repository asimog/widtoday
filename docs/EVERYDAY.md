# WidToday: everyday family life

## How to read this

Every part of everyday life below can be a small module, a full app, or a line on "Today". None is compulsory. Each entry says what people ask for, what they can do, what is recorded, and what it tells the private planning tools.

The same records serve many screens. A bill entered once can appear in expenses, on the calendar and in a reminder.

## Household overview

- **People ask:** "What's happening today?", "What needs doing this week?"
- **It does:** gathers what matters now from everything else, different for each person. Raj sees the dentist run he agreed to; Aarav sees his play rehearsal.
- **Feeds planning:** who does what, day to day.

## Family planners

- **People ask:** "Plan our week", "Plan the trip to Goa", "Plan Aarav's birthday".
- **It does:** turns a goal into dates, tasks, shopping and costs that people can share out. The parts are ordinary tasks, events and expenses, so they show up everywhere else too.
- **Feeds planning:** upcoming commitments and who carries them.

## Finances and expenses

- **People ask:** "Track our expenses together", "What if our rent changes?", "Who owes whom?"
- **It does:** records income, bills, spending, savings and loans. It shows where money goes, what's left, who paid, and what changes if a number changes. Adding a bill from a photo is not built.
- **Private or shared:** each expense belongs to one person or to a shared set. Children see only what is shared with them, such as pocket money.
- **Feeds planning:** income that depends on one person, regular bills, loans, accounts, and who knows how to pay them.

## Trackers

- **People ask:** "Track my running", "Track when I water the plants", "Track the car's service".
- **It does:** keeps whatever fields the tracker needs, shows totals and trends, and lets several people add to it. There are no streaks.
- **Feeds planning:** only when a tracker records a duty or something owned.

## Reminders

- **People ask:** "Remind Raj to collect the parcel", "Remind me every month about the rent".
- **It does:** shows reminders in the app at the right time, once or repeating. Reminders don't depend on the AI. There are no push alerts. Anything missed while the app was closed appears in a catch-up list with its original time.
- **Feeds planning:** regular duties that only one person handles.

## Calendar and events

- **People ask:** "When is everyone free?", "Show all birthdays", "Add the school play".
- **It does:** keeps personal, shared and household events, birthdays and anniversaries, shown as a day, a month, a countdown or a simple list.
- **Feeds planning:** important dates and renewals.

## Tasks and chores

- **People ask:** "A chore list for the kids", "Share out the cleaning".
- **It does:** assigns tasks to people, once or repeating, with turns if wanted. The person who set a task sees when it's done.
- **Who sees what:** whoever made the list, or may change it, sees every task. Everyone else sees only their own, the ones they set, and the ones anyone may do. Being given a task is enough to open the list. Children can take on a free task but not give one to someone else.
- **Feeds planning:** household duties and who covers them.

## Groceries and lists

- **People ask:** "Only a grocery list", "A packing list".
- **It does:** keeps any list, shared with whoever needs it, with quantities and who added what. A meal plan filling the grocery list is not built.

## Dreams

- **People ask:** "We want to see the northern lights", "I want to learn the piano".
- **It does:** keeps hopes for one person, a couple or the family, with pictures, steps, savings and progress. A dream can stay just a dream.
- **Feeds planning:** wishes someone would want remembered or finished.

## Career tracks

- **People ask:** "Plan my move into teaching", "What should Aarav try if he likes space?"
- **It does:** lays out steps, skills, courses, applications and achievements. For a child it is gentle exploring, never pressure.
- **Feeds planning:** income that may change, and work commitments.

## Dependents

- **People ask:** "Who picks up Aarav if I'm away?", "What does Grandpa need each week?"
- **It does:** records who relies on whom, for what, how often, and who can step in. It covers children, older relatives and pets.
- **Feeds planning:** this is one of the most important sources. It shows who would need care and who has agreed to give it.

## Milestones

- **People ask:** "Make a milestone tracker for Aarav".
- **It does:** keeps firsts, achievements and goals for a person or the family, with photos and dates. A parent can place it on a child's home and let the child add to it.
- **Feeds planning:** education and life stages to plan for.

## Projects

- **People ask:** "Plan the kitchen repair", "Help me organise my recipe book".
- **It does:** holds tasks, costs, notes, photos and people for personal or shared work.
- **Feeds planning:** unfinished commitments.

## Documents and information to pass on

- **People ask:** "Where is the house insurance?", "Keep Aarav's passport details".
- **It does:** records what each document is, where it is kept, who knows, and when it was last checked: identity, property, finance, insurance, existing wills, accounts, contacts and instructions. The file itself can be stored too.
- **Privacy:** documents are private by default. The AI sees the name, kind, place and state of a document, never its contents.
- **Feeds planning:** what exists, what's missing, and what only one person can find.

## Members and shared information

- **People ask:** "Add my sister", "What's Grandpa's blood group?"
- **It does:** keeps a card for each person with relationships, birthday, interests and whatever they choose to share, plus household facts such as the Wi-Fi name or the plumber's number.
- **Feeds planning:** who is in the family and how they're related.

## What is built, and what has not been tried

Every entry above is a record kind or a tool under `server/records`, and a screen is made by the AI from the parts in that side of life. The sixteen family-life libraries name the cards each one may use.

- The records, tools and permissions have tests in `tests/server`.
- The libraries and their cards were opened in a browser at 390 px on 17 December 2026.
- **Nothing above has been tried with the real AI since those libraries were built.** A screen for any of these has only been hand-written or made by an earlier build.
- Adding a bill from a photo, meal plans filling a list, and streaks are not built.

## Lesson

The rent screen was the most useful thing tested for a family: one slider, two numbers and a chart, with no 3D. Simple, live and connected to real records beats elaborate.
