# WidToday: demo and submission

## What the demo must prove

Someone asks for something nobody planned, a real screen appears inside the chat, it thinks and reacts, it stays, it's shared, and it quietly helps the family plan. Nobody reads a wall of text: each answer is the screen itself.

## Sample family

Everything here is made up. It lives in the `mock/` folder and is loaded into its own database. None of it is written into the app.

| Person | Role | Home |
|---|---|---|
| Emma | Owner | Today, shared expenses, chores, groceries |
| Raj | OwnerDelegate, married to Emma | Groceries only |
| Aarav, 8 | Child | The Lost Planet, make something, my apps |
| Grandpa | Grandparent, Emma's father | Family photos, record a memory, his day |

Load it and open it with `npm run mock:open`, then open the address it prints. No sign-in is needed. It uses its own database.

**Records it starts with**

- **Money this month:** income ₹95,000, mostly from Raj. Rent ₹22,000, groceries ₹14,500, school ₹12,000, loan ₹9,800, medicine ₹4,200, travel ₹6,500. Total ₹69,000, leaving ₹26,000.
- **Duties only one person does:** Emma pays the school fees. Raj collects Grandpa's medicine every month.
- **Planning:** no guardian named for Aarav. Nobody has decided who gets Grandpa's watch, which he has passed to Emma. The house insurance exists, but only Emma knows where it is.
- **Care:** two medicines for Grandpa, one checked by Emma and one not checked yet. A doctor visit tomorrow at 10:00.
- **Family life:** eight photos, Grandpa's recorded bicycle memory, Aarav's milestones, and a half-read playable story.

## View switcher

In the sample family only, a row of four faces sits above the screen. Tapping one shows WidToday exactly as that person sees it, using their real permissions.

- It's the quickest way to show four different homes.
- Switching from Emma to Aarav makes the Will Planner disappear everywhere, which shows the privacy rule working.
- It doesn't exist in a real family's install. It is separate from children's mode.

Judges open the sample family without signing in. A "Start again" button restores the starting records, and each visitor gets their own copy so they can't disturb each other.

**How it works**

- `npm run mock -- <database address>` loads the starting family into an empty database only. It refuses one that already has a household, and empties only a folder it made itself. `SAMPLE_FAMILY=on` then gives every visitor a copy. Both are needed, and a real family's home has neither: the server refuses to start with `SAMPLE_FAMILY=on` beside a real household.
- A copy gets new ids, and its days move on, so a visit "tomorrow" is still tomorrow whenever someone looks.
- A copy is made only by a real browser, so a link preview makes none.
- Limits, all settings: new copies in a day, requests to the AI from each copy in a day, and how long an unused copy is kept. The monthly AI limit covers all visitors together.
- The daily tidy removes unused copies, so the host's schedule must call it.

## Walkthrough

One connected story. The records are samples, but every screen is really made by the AI while people watch, and every save is real.

1. **One sentence.** Emma describes her family. Four people and four homes appear.
2. **A new app.** Aarav says "an app with only molecules". He turns a water molecule and asks for another.
3. **A screen that thinks.** Emma asks "What if our rent changes?" and moves the slider. The total, what's left and the chart all follow without the AI.
4. **A change in place.** "Put groceries first and add everyone's birthdays." Her half-typed grocery item is still there.
5. **A shared module.** Emma makes a milestone tracker and adds it to Aarav's home. It shows up as "New from Mum", and he adds a star.
6. **A playable story.** Aarav flies a spaceship by choosing a course. He says "add aliens", and his progress stays.
7. **A memory becomes more.** Grandpa records his bicycle story and adds two lines about it. It becomes an illustrated page, then a character Aarav uses.
8. **The family together.** "@WidToday plan Sunday lunch" gives a vote. The winner fills the grocery list.
9. **Switch faces.** Emma, Raj, Aarav, Grandpa. The planning tools show only for the first two.
10. **Private planning.** Emma and Raj open the Will Planner. It already knows the family. They ask what would happen if Emma couldn't be there. It shows the school fees and no guardian. They name a guardian, look again, and the gap is gone.

## Short video

About a minute: steps 2, 3, 4, 6, 9 and 10, shown on a phone, with captions. Open with the request being typed, and the screen building itself.

## Submission

For the Application track of OpenUI's "Burn the Chat" buildathon, checked on burnthechat.com on 15 December 2026:

- Entries and edits close 20 December 2026, 11:59 PM Pacific time.
- A video of about a minute.
- A link to the repository or package.
- A post on X or LinkedIn that tags @openuidev.
- A live link is optional but helps.
- Judged on usefulness, how well the interface fits the task, and polish.

Check the site again before submitting.

## What is ready, and what is not

- The sample family and its records are in `mock/`, and the view switcher works. The sample family's planned estate is there too.
- The walkthrough above was written before the catalogue, the sixteen family-life libraries and the planner were finished. Its steps still describe what the product should show, not something that has been run.
- **Nothing has been tried with the real AI since those were built**, so the demo itself has not been rehearsed end to end.
- The video, the live deployment and a real phone are still to do. Entries close on 20 December 2026.
