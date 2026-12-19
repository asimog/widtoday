/**
 * Short, correct programs that show the AI how the language is used here. Together they cover the
 * whole language. The tests run every one through the real parser and our own checks.
 */
export type Recipe = { name: string; request: string; feature: string | null; program: string };

import { readyPages } from "@/agent/ready";

export const EXAMPLE_LIST = "00000000-0000-4000-8000-000000000001";
export const EXAMPLE_TRACKER = "00000000-0000-4000-8000-000000000002";
export const EXAMPLE_BOOK = "00000000-0000-4000-8000-000000000003";

export const recipes: Recipe[] = [
  {
    name: "A shared list people add to and tick",
    request: "A packing list for Goa",
    feature: "lists",
    program: `root = Panel("Packing for Goa", [newBox, addBtn, empty, rows])
$new = ""
$id = ""
items = Query("list_items", {list: "${EXAMPLE_LIST}"}, {rows: []})
add = Mutation("add_item", {list: "${EXAMPLE_LIST}", name: $new})
tick = Mutation("toggle_item", {id: $id})
newBox = TextBox("What to pack", $new)
addBtn = Button("Add", Action([@Run(add), @Run(items), @Reset($new)]))
empty = @Count(items.rows) == 0 ? Text("Nothing to pack yet.") : null
rows = @Each(items.rows, "i", CheckItem(i.name, i.done, Action([@Set($id, i.id), @Run(tick), @Run(items)])))`,
  },
  {
    name: "Searching, sorting, counting and choosing one thing",
    request: "Books I want to read, where I can search, sort, count, take one off and get ideas",
    feature: "lists",
    program: `root = Panel("Books to read", [findBox, orderBtn, countText, rows, chosenText, removeBtn, ideasBtn])
$find = ""
$order = "asc"
$chosen = ""
books = Query("list_items", {list: "${EXAMPLE_LIST}"}, {rows: []})
remove = Mutation("remove_item", {id: $chosen})
unread = @Filter(books.rows, "done", "==", false)
found = @Filter(unread, "name", "contains", $find)
sorted = @Sort(found, "name", $order)
findBox = TextBox("Find a book", $find)
orderBtn = Button($order == "asc" ? "Z to A" : "A to Z", @Set($order, $order == "asc" ? "desc" : "asc"), "quiet")
countText = Text(@Count(found) + " of " + @Count(books.rows) + " books")
rows = @Each(sorted, "b", Button(b.name, @Set($chosen, b.id), "quiet"))
book = @First(@Filter(books.rows, "id", "==", $chosen))
chosenText = $chosen != "" ? Text("Chosen: " + book.name, "good") : null
removeBtn = $chosen != "" ? Button("Take it off the list", Action([@Run(remove), @Run(books), @Reset($chosen)])) : null
ideasBtn = Button("Suggest a book", @ToAssistant("Suggest a book to read next"), "quiet")`,
  },
  {
    name: "A tracker, after create_tracker returned the fields book (text) and pages (number)",
    request: "Track my reading, with pages so far, the average and a chart",
    feature: "trackers",
    program: `root = Panel("Reading", [last, bookBox, pagesBox, saveBtn, total, average, chart])
$book = ""
$pages = ""
log = Query("tracker_entries", {tracker: "${EXAMPLE_TRACKER}"}, {rows: []})
save = Mutation("add_tracker_entry", {tracker: "${EXAMPLE_TRACKER}", values: {book: $book, pages: $pages}})
newest = @First(log.rows)
last = Text(@Count(log.rows) > 0 ? "Last read: " + newest.book + ", " + newest.day : "Nothing read yet.")
bookBox = TextBox("Which book?", $book)
pagesBox = TextBox("How many pages?", $pages, "number")
saveBtn = Button(save.status == "loading" ? "Saving..." : "I read this", Action([@Run(save), @Run(log), @Reset($book, $pages)]))
total = Stat("Pages so far", @Sum(log.rows.pages))
average = Stat("Pages each time", @Round(@Avg(log.rows.pages), 1))
chart = BarChart("Pages each time", log.rows.day, log.rows.pages)`,
  },
  {
    name: "Jobs with who does each one",
    request: "Chores for this week",
    feature: "tasks",
    program: `root = Panel("Chores this week", [empty, rows])
$id = ""
$date = ""
jobs = Query("list_tasks", {list: "${EXAMPLE_LIST}", period: "next_7_days"}, {rows: []})
tick = Mutation("tick_task", {id: $id, date: $date})
empty = @Count(jobs.rows) == 0 ? Text("Nothing to do.") : null
rows = @Each(jobs.rows, "j", Item(j.name, j.day, [Button(j.done ? "Not done" : "Done", Action([@Set($id, j.id), @Set($date, j.date), @Run(tick), @Run(jobs)]), "quiet")], "normal", j.who))`,
  },
  {
    name: "A job with a round tick, and a way to add another",
    request: "Chores, one tick for each job",
    feature: "tasks",
    program: `root = Panel("Chores", [empty, rows, addRow])
$id = ""
$date = ""
$name = ""
jobs = Query("list_tasks", {list: "${EXAMPLE_LIST}", period: "next_7_days"}, {rows: []})
tick = Mutation("tick_task", {id: $id, date: $date})
add = Mutation("add_task", {list: "${EXAMPLE_LIST}", name: $name})
empty = @Count(jobs.rows) == 0 ? Text("Nothing to do.") : null
rows = @Each(jobs.rows, "row", Chore(row.name, row.who, row.day, row.done, Action([@Set($id, row.id), @Set($date, row.date), @Run(tick), @Run(jobs)]), row.repeats, row.late))
addRow = Row([TextBox("Add a job", $name), Button("Add", Action([@Run(add), @Run(jobs), @Reset($name)]))])`,
  },
  {
    name: "A family vote, after create_vote returned its id",
    request: "Let's vote on Sunday lunch",
    feature: "family",
    program: `root = Panel("Sunday lunch", [rows])
$option = ""
vote = Query("see_vote", {id: "${EXAMPLE_LIST}"}, {question: "", rows: []})
cast = Mutation("cast_vote", {id: "${EXAMPLE_LIST}", option: $option})
rows = @Each(vote.rows, "o", VoteRow(o.name, o.count, o.who, o.mine, Action([@Set($option, o.name), @Run(cast), @Run(vote)])))`,
  },
  {
    name: "Everyone at home, one card for each person",
    request: "Show me our family",
    feature: "family",
    program: `root = Panel("Our family", [cards])
people = Query("list_people", {}, {rows: []})
cards = @Each(people.rows, "person", PersonCard(person.name, person.role, null, null, null, null, @ToAssistant("Tell me about " + person.name)))`,
  },
  {
    name: "The family tree, where pressing a face shows that life, with a form to add a relative",
    request: "Show our family tree and our history",
    feature: "memories",
    program: readyPages.history(),
  },
  {
    name: "Everything two people share, laid out by kind",
    request: "A page for me and Grandad",
    feature: "family",
    program: readyPages.between("Grandad", EXAMPLE_LIST),
  },
  {
    name: "Trying out numbers, with nothing to load or save",
    request: "How long will it take to save for a bicycle?",
    feature: null,
    program: `root = Panel("Saving for a bicycle", [priceSlider, monthSlider, months, warning])
$price = 12000
$monthly = 1500
priceSlider = Slider("The bicycle costs", $price, 2000, 40000, 500)
monthSlider = Slider("We save each month", $monthly, 500, 10000, 100)
needed = @Ceil($price / $monthly)
months = Stat("Months to save " + @Money($price), needed, needed > 12 ? "bad" : "good")
warning = needed > 12 && $monthly < 2000 ? Text("Saving a little more each month makes a big difference.") : null`,
  },
  {
    name: "Records as cards, one for each row, built from pieces",
    request: "Our bills this month",
    feature: "expenses",
    program: `root = Panel("Bills this month", [empty, cards])
money = Query("list_money", {book: "${EXAMPLE_BOOK}", period: "this_month"}, {rows: []})
bills = @Filter(money.rows, "kind", "==", "bill")
empty = @Count(bills) == 0 ? Empty("No bills this month yet.", @ToAssistant("Add a bill"), "Add a bill") : null
cards = Stack([@Each(bills, "b", Card([Heading(b.name, b.day, "money"), Facts(["Paid by", "Shared by"], [b.paid_by, b.shared_by]), Amount(@Money(b.amount), b.category)], @ToAssistant("Who could pay " + b.name + " if they're away?"), null, "normal", "money", b.name))])`,
  },
  {
    name: "A summary worked out with @Sum, and a choice of what to see",
    request: "How much have we spent?",
    feature: "expenses",
    program: `root = Panel("What we spent", [pick, total])
$period = "this_month"
money = Query("list_money", {book: "${EXAMPLE_BOOK}", period: $period}, {rows: []})
spent = @Filter(money.rows, "kind", "==", "spending")
pick = Choice("Show", $period, ["This week", "This month", "This year"], ["this_week", "this_month", "this_year"])
total = Card([Heading("Spent", @Count(spent) + " amounts", "money"), Amount(@Money(@Sum(spent.amount)), "So far", "normal", "large")], null, null, "normal", "money")`,
  },
  {
    name: "A person's card with their face, from what they chose to share",
    request: "Cards about each of us",
    feature: "information",
    program: `root = Panel("About us", [empty, cards])
people = Query("list_people_cards", {}, {rows: []})
empty = @Count(people.rows) == 0 ? Empty("Nobody has shared anything about themselves yet.", @ToAssistant("Add a card about me"), "Add mine") : null
cards = Stack([@Each(people.rows, "p", Card([Heading(p.person_name, p.birthday, null, p.person_name), Facts(["Doctor", "Allergies"], [p.doctor, p.allergies])], @ToAssistant("Change the card about " + p.person_name), null, "normal", "family", p.person_name))])`,
  },
  {
    name: "A duty with who does it and who could step in",
    request: "Who does what at home, and who could step in?",
    feature: "information",
    program: `root = Panel("Who does what", [empty, cards])
duties = Query("list_duties", {}, {rows: []})
empty = @Count(duties.rows) == 0 ? Empty("No jobs written down yet.", @ToAssistant("Add a job someone does"), "Add one") : null
cards = Stack([@Each(duties.rows, "d", Card([Heading(d.what, d.next, "care"), Cover(d.done_by, d.stand_in, "does it", "could step in")], @ToAssistant("Who else could step in for " + d.what + "?"), null, "normal", "care", d.what))])`,
  },
  {
    name: "What is coming up, with how soon each day is",
    request: "What's coming up?",
    feature: "events",
    program: `root = Panel("Coming up", [pick, empty, cards])
$days = "next_7_days"
events = Query("list_events", {period: $days}, {rows: []})
pick = Choice("Show", $days, ["Next 7 days", "Next 30 days"], ["next_7_days", "next_30_days"])
empty = @Count(events.rows) == 0 ? Empty("Nothing on the calendar.", @ToAssistant("Add something to the calendar"), "Add something") : null
cards = Stack([@Each(events.rows, "e", Card([Heading(e.name, e.place, "date"), Soon(e.date, e.day)], null, null, "normal", "family"))])`,
  },
  {
    name: "Medicines as they were recorded, with Taken and Skipped",
    request: "My medicines today",
    feature: "medicines",
    program: `root = Panel("Medicines today", [empty, cards])
$id = ""
$date = ""
$time = ""
$answer = ""
doses = Query("doses_today", {}, {rows: []})
mark = Mutation("mark_dose", {id: $id, date: $date, time: $time, answer: $answer})
empty = @Count(doses.rows) == 0 ? Empty("No medicines today.") : null
cards = Stack([@Each(doses.rows, "m", Card([Heading(m.name, m.time, "health"), Facts(["How much", "How"], [m.dose, m.how]), Row([Button("Taken", Action([@Set($id, m.id), @Set($date, m.date), @Set($time, m.time), @Set($answer, "taken"), @Run(mark), @Run(doses)])), Button("Skipped", Action([@Set($id, m.id), @Set($date, m.date), @Set($time, m.time), @Set($answer, "skipped"), @Run(mark), @Run(doses)]), "quiet")])], null, null, m.state == "taken" ? "good" : "normal", "care"))])`,
  },
];

export function examplesFor(features: Set<string>) {
  return recipes
    .filter(({ feature }) => feature === null || features.has(feature))
    .map(({ name, request, program }) => `${name}. The request was "${request}":\n\`\`\`openui-lang\n${program}\n\`\`\``);
}
