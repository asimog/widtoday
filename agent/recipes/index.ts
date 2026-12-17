/**
 * Short, correct programs that show the AI how the language is used here. Together they cover the
 * whole language. The tests run every one through the real parser and our own checks.
 */
export type Recipe = { name: string; request: string; feature: string | null; program: string };

import { readyPages } from "@/agent/ready";

export const EXAMPLE_LIST = "00000000-0000-4000-8000-000000000001";
export const EXAMPLE_TRACKER = "00000000-0000-4000-8000-000000000002";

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
    name: "The family tree, where pressing a face shows that life, with a form to add a relative",
    request: "Show our family tree and our history",
    feature: "memories",
    program: readyPages.history(),
  },
  {
    name: "Everything two people share, laid out by kind",
    request: "A page for me and Grandpa",
    feature: "family",
    program: readyPages.between("Grandpa", EXAMPLE_LIST),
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
    name: "One card built from pieces, which opens when pressed",
    request: "A card for the electricity bill",
    feature: null,
    program: `root = Panel("A bill", [bill])
bill = Card([head, facts, cover, amount], @ToAssistant("Who could pay this if Sam is away?"), null, "normal", "money", "Electricity bill")
head = Heading("Electricity", "Due on the 4th", "home")
facts = Facts(["Paid by", "Account"], ["Sam", "Household"], null)
cover = Cover("Sam", null, "pays it", "could step in")
amount = Amount(@Money(4200), "This month", "bad")`,
  },
  {
    name: "Two cards under each other, each with a different focus",
    request: "This week at home",
    feature: null,
    program: `root = Panel("This week", [two])
two = Stack([care, money])
care = Card([careHead, careRow, careButton], null, null, "normal", "care")
careHead = Heading("Care", "Who could step in", "care")
careRow = Row([Stat("Done", 3), Stat("Left", 1)])
careButton = Button("Change who could step in", @ToAssistant("Change who could step in"))
money = Card([moneyHead, moneyAmount], null, null, "normal", "money")
moneyHead = Heading("Money", "This month", "money")
moneyAmount = Amount(@Money(26000), "Left over", "good", "large")`,
  },
];

export function examplesFor(features: Set<string>) {
  return recipes
    .filter(({ feature }) => feature === null || features.has(feature))
    .map(({ name, request, program }) => `${name}. The request was "${request}":\n\`\`\`openui-lang\n${program}\n\`\`\``);
}
