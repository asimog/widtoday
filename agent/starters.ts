import type { Role, Session } from "@/server/people";
import { createMoneyBook, myMoneyBooks } from "@/server/records/expenses";
import { createList, myLists } from "@/server/records/lists";
import { createTaskList, myTaskLists } from "@/server/records/tasks";
import type { Share } from "@/server/permissions/sharing";

/**
 * What a new home starts with. Each is a short brief for the AI, the records it needs, and the same
 * thing already written in OpenUI Lang for when the AI can't be reached. Adding one here is enough.
 */
export type Starter = {
  id: string;
  name: string;
  roles: Role[];
  /** Every one of these has to be on for the person. */
  features: string[];
  /** Makes the record it shows, or finds the one the family already has. Returns its id. */
  record?: (session: Session, partner: string | null) => Promise<string>;
  brief: (record: string) => string;
  ready: (record: string) => string;
};

const everyone: Share[] = [{ person: "everyone", can: "add" }];
const COUPLE: Role[] = ["owner", "owner_delegate"];
const found = (all: { id: string; name: string }[], name: string) => all.find((each) => each.name.toLowerCase() === name.toLowerCase())?.id;
const USE = (what: string, id: string) => `The ${what} already exists and its id is "${id}". Use only that one.`;

export const starters: Starter[] = [
  {
    id: "today", name: "Today", roles: [...COUPLE, "adult"], features: ["tasks", "events"],
    brief: () => `A module called "Today": this person's own jobs for today, which can be ticked, then what is on the calendar in the next 7 days. Say kindly when there is nothing.`,
    ready: () => `root = Panel("Today", [noJobs, jobs, noEvents, coming])
$id = ""
$date = ""
mine = Query("my_tasks", {period: "today"}, {rows: []})
tick = Mutation("tick_task", {id: $id, date: $date})
events = Query("list_events", {period: "next_7_days"}, {rows: []})
noJobs = @Count(mine.rows) == 0 ? Text("Nothing you need to do today.") : null
jobs = @Each(mine.rows, "j", CheckItem(j.name, j.done, Action([@Set($id, j.id), @Set($date, j.date), @Run(tick), @Run(mine)])))
noEvents = @Count(events.rows) == 0 ? Text("Nothing on the calendar this week.") : null
coming = @Each(events.rows, "e", Item(e.name, e.day))`,
  },
  {
    id: "money", name: "Our money", roles: COUPLE, features: ["expenses"],
    record: async (session, partner) => found(await myMoneyBooks(session, {}), "Home") ?? (await createMoneyBook(session, { name: "Home", share_with: partner ? [{ person: partner, can: "change" }] : [] })).id,
    brief: (id) => `A module called "Our money" for the couple's shared expenses: what was spent this month and where it goes, and a short form to add something that was spent. ${USE("money book", id)}`,
    ready: (id) => `root = Panel("Our money", [spent, chart, whatBox, muchBox, addBtn])
$what = ""
$much = ""
month = Query("money_summary", {book: "${id}", period: "this_month"}, {income: 0, spent: 0, saved: 0, left: 0, rows: []})
add = Mutation("add_money", {book: "${id}", kind: "spending", name: $what, category: $what, amount: $much})
spent = Stat("Spent this month", @Money(month.spent))
chart = BarChart("Where it goes", month.rows.name, month.rows.amount)
whatBox = TextBox("What was it for?", $what)
muchBox = TextBox("How much?", $much, "number")
addBtn = Button("Add it", Action([@Run(add), @Run(month), @Reset($what, $much)]))`,
  },
  {
    id: "chores", name: "Chores", roles: COUPLE, features: ["tasks"],
    record: async (session) => found(await myTaskLists(session, {}), "Chores") ?? (await createTaskList(session, { name: "Chores", share_with: everyone })).id,
    brief: (id) => `A module called "Chores": the family's jobs for the next 7 days with who does each one and a way to tick them, and a short form to add one and choose who does it. ${USE("task list", id)}`,
    ready: (id) => `root = Panel("Chores", [empty, rows, newBox, whoBox, addBtn])
$id = ""
$date = ""
$new = ""
$who = ""
jobs = Query("list_tasks", {list: "${id}", period: "next_7_days"}, {rows: []})
people = Query("list_people", {}, {rows: []})
tick = Mutation("tick_task", {id: $id, date: $date})
add = Mutation("add_task", {list: "${id}", name: $new, person: $who})
empty = @Count(jobs.rows) == 0 ? Text("No chores yet. Add the first one.") : null
rows = @Each(jobs.rows, "j", Item(j.name, j.day, [Button(j.done ? "Not done" : "Done", Action([@Set($id, j.id), @Set($date, j.date), @Run(tick), @Run(jobs)]), "quiet")], "normal", j.who))
newBox = TextBox("What needs doing?", $new)
whoBox = Choice("Who does it?", $who, people.rows.name, people.rows.id)
addBtn = Button("Add it", Action([@Run(add), @Run(jobs), @Reset($new, $who)]))`,
  },
  {
    id: "groceries", name: "Groceries", roles: COUPLE, features: ["lists"],
    record: async (session) => found(await myLists(session, {}), "Groceries") ?? (await createList(session, { name: "Groceries", share_with: everyone })).id,
    brief: (id) => `A module called "Groceries": the family's shopping list, to add to and tick. ${USE("list", id)}`,
    ready: (id) => `root = Panel("Groceries", [newBox, addBtn, empty, rows])
$new = ""
$id = ""
items = Query("list_items", {list: "${id}"}, {rows: []})
add = Mutation("add_item", {list: "${id}", name: $new})
tick = Mutation("toggle_item", {id: $id})
newBox = TextBox("What do we need?", $new)
addBtn = Button("Add", Action([@Run(add), @Run(items), @Reset($new)]))
empty = @Count(items.rows) == 0 ? Text("Nothing to buy.") : null
rows = @Each(items.rows, "i", CheckItem(i.name, i.done, Action([@Set($id, i.id), @Run(tick), @Run(items)])))`,
  },
  {
    id: "stories", name: "Stories", roles: ["child"], features: ["stories"],
    brief: () => `A module called "My stories" for a child: a Shelf of the stories they can read, and two StartCards to begin a new one, the story card and the guided card.`,
    ready: () => `root = Panel("My stories", [shelf, told, steered])
books = Query("list_stories", {}, {rows: []})
shelf = Shelf(books.rows.title, books.rows.id, null, null, "Your first story is waiting to be made.")
told = StartCard("story")
steered = StartCard("guided")`,
  },
  {
    id: "making", name: "Things to make", roles: ["child"], features: ["studio", "science", "collections"],
    brief: () => `A module called "Make something" for a child: two StartCards, the make card and the discover card, then a Shelf of the things they have already made, from my_things.`,
    ready: () => `root = Panel("Make something", [paper, wonder, shelf])
mine = Query("my_things", {}, {rows: []})
paper = StartCard("make")
wonder = StartCard("discover")
shelf = Shelf(mine.rows.title, mine.rows.id, mine.rows.kind, null, "What you make will stand here.")`,
  },
  {
    id: "news", name: "From the family", roles: ["child", "grandparent"], features: ["family"],
    brief: () => `A module called "From the family": the latest family news with each person's face beside what they said, then everyone's faces to open a message to them.`,
    ready: () => `root = Panel("From the family", [empty, rows, faces])
news = Query("family_news", {}, {rows: []})
people = Query("list_people", {}, {rows: []})
others = @Filter(people.rows, "me", "==", false)
empty = @Count(news.rows) == 0 ? Text("No news yet. Say hello to someone.") : null
rows = @Each(news.rows, "n", Item(n.by, n.text != "" ? n.text : n.title, null, null, n.by))
faces = FamilyFaces(others.name, others.id)`,
  },
  {
    id: "remember", name: "Record a memory", roles: ["grandparent"], features: ["memories"],
    brief: () => `A module called "Record a memory" for a grandparent: one gentle prompt such as "Tell us about the house you grew up in", a way to record their voice, a box for what to call it, a box for a few written lines, a photo to add if they like, a choice of who can see it (only me, which is chosen at first, or everyone at home), and one button to keep it with add_memory. Big, simple and calm.`,
    ready: () => `root = Panel("Record a memory", [prompt, voice, nameBox, wordsBox, photoBox, whoBox, keepBtn, said])
$voice = ""
$name = ""
$words = ""
$photo = ""
$who = "me"
keep = Mutation("add_memory", {name: $name, details: {text: $words, recording: $voice, photos: [$photo]}, who: $who})
prompt = Text("Tell us about the house you grew up in, or anything you like.")
voice = RecordVoice("Say it in your own voice", $voice)
nameBox = TextBox("What shall we call it?", $name)
wordsBox = TextBox("A few words, if you like", $words)
photoBox = AddPhoto("A photo, if you have one", $photo)
whoBox = Choice("Who can see it?", $who, ["Only me", "Everyone at home"], ["me", "everyone"])
keepBtn = Button("Keep this memory", Action([@Run(keep), @Reset($voice, $name, $words, $photo)]), "main", true)
said = keep.status == "success" ? Text("It's kept.", "good") : null`,
  },
  {
    id: "photos", name: "Family photos", roles: ["grandparent"], features: ["memories"],
    brief: () => `A module called "Family photos": every photo they may see, in a PhotoAlbum, a kind line when there are none, and one button to make a picture book from them.`,
    ready: () => `root = Panel("Family photos", [nothing, album, book])
photos = Query("list_photos", {}, {rows: []})
nothing = @Count(photos.rows) == 0 ? Empty("No photos yet. When the family shares one, it shows here.") : null
album = PhotoAlbum(photos.rows.id, photos.rows.caption)
book = @Count(photos.rows) > 0 ? Button("Make a picture book from these", @ToAssistant("A picture book from our family photos"), "quiet") : null`,
  },
  {
    id: "day", name: "Your day", roles: ["grandparent"], features: ["events", "reminders"],
    brief: () => `A module called "Your day" for a grandparent: their reminders, then what is on the calendar in the next 7 days. Calm, with a kind line when there is nothing, and one button to be reminded of something.`,
    ready: () => `root = Panel("Your day", [nothing, notes, coming, remind])
reminders = Query("list_reminders", {}, {rows: []})
events = Query("list_events", {period: "next_7_days"}, {rows: []})
nothing = @Count(reminders.rows) + @Count(events.rows) == 0 ? Text("Nothing planned. Enjoy your day.") : null
notes = @Each(reminders.rows, "r", Item(r.text))
coming = @Each(events.rows, "e", Item(e.name, e.day))
remind = Button("Remind me of something", @ToAssistant("Remind me of something"), "quiet")`,
  },
];
