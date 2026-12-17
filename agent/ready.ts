/**
 * Pages written once in OpenUI Lang, the way the AI writes them: what two people share, the family's
 * history and its storybook. They open at once without the AI. When someone asks for a change, theirs
 * is kept as a module of their own and the AI changes that. The AI also learns from them as examples.
 */
export const readyPages = {
  between: (name: string, id: string) => `root = Panel(${JSON.stringify(`You and ${name}`)}, [talk, said, shelf, album, voices, memories, visits, nothing])
shared = Query("shared_with_person", {person: "${id}"}, {rows: []})
last = Query("messages_with", {person: "${id}"}, {rows: []})
talk = FamilyFaces([${JSON.stringify(name)}], ["${id}"])
said = @Each(last.rows, "m", Item(m.by, m.text, null, null, m.by))
things = @Filter(shared.rows, "opens", "==", true)
shelf = @Count(things) > 0 ? Shelf(things.title, things.id, things.kind, things.by) : null
photos = @Filter(shared.rows, "kind", "==", "photo")
album = @Count(photos) > 0 ? PhotoAlbum(photos.id, photos.title) : null
notes = @Filter(shared.rows, "kind", "==", "voice")
voices = @Each(notes, "v", Recording(v.by + ", " + v.day, v.id))
remembered = @Filter(shared.rows, "kind", "==", "memory")
memories = @Each(remembered, "r", Item(r.title, "A memory from " + r.by))
appointments = @Filter(shared.rows, "kind", "==", "visit")
visits = @Each(appointments, "a", Item(a.title, "A visit you both know about"))
nothing = @Count(shared.rows) == 0 ? Text("Nothing shared between the two of you yet. A message or a photo is a good start.") : null`,

  history: () => `root = Panel("Our family", [tree, whose, storyBtn, line, openBtn, nameBox, bornBox, diedBox, relationBox, ofBox, addBtn])
$who = ""
$adding = false
$name = ""
$born = ""
$died = ""
$relation = "parent"
$of = ""
people = Query("family_tree", {}, {rows: []})
moments = Query("family_timeline", {person: $who}, {rows: []})
add = Mutation("add_relative", {name: $name, born: $born, died: $died, relation: $relation, of: $of})
tree = FamilyTree(people.rows.id, people.rows.name, people.rows.parents, people.rows.partners, $who, people.rows.dates)
chosen = @First(@Filter(people.rows, "id", "==", $who))
whose = Text($who == "" ? "Everyone's moments. Press a face to see one life." : "The life of " + chosen.name)
storyBtn = $who != "" ? Button("Make this life a picture book", @ToAssistant("A picture book from the memories of " + chosen.name), "quiet") : null
line = Timeline(moments.rows.title, moments.rows.text, moments.rows.when, moments.rows.kind, moments.rows.photo, moments.rows.recording, moments.rows.who)
openBtn = Button($adding ? "Not now" : "Add someone to the tree", @Set($adding, !$adding), "quiet")
nameBox = $adding ? TextBox("Their name", $name) : null
bornBox = $adding ? TextBox("Born, such as 1938", $born) : null
diedBox = $adding ? TextBox("Died, if they have", $died) : null
relationBox = $adding ? Choice("They are the", $relation, ["parent", "child", "partner"]) : null
ofBox = $adding ? Choice("of", $of, people.rows.name, people.rows.id) : null
addBtn = $adding ? Button("Add them", Action([@Run(add), @Run(people), @Run(moments), @Reset($name, $born, $died, $adding)])) : null`,

  knows: () => `root = Panel("What our home knows", [intro, missing, doing, ways, choices, facts, papers, calls, plans, nothing])
known = Query("household_knows", {}, {rows: []})
intro = Text("What keeps this home running. You see what you made and what was shared with you.")
gaps = @Filter(known.rows, "gap", "!=", "")
missing = @Count(gaps) > 0 ? Section("Only one person knows or can do this", [@Each(gaps, "g", Item(g.name, g.gap, [Button("Sort it out", @ToAssistant("Help me sort out who could step in for this, or who else should know: " + g.name), "quiet")], "bad"))]) : null
jobs = @Filter(known.rows, "section", "==", "responsibility")
doing = @Count(jobs) > 0 ? Section("Who does what", [@Each(jobs, "j", Item(j.name, j.detail, null, null, j.person))]) : null
steps = @Filter(known.rows, "section", "==", "how_to")
ways = @Count(steps) > 0 ? Section("How things are done", [@Each(steps, "s", Item(s.name, s.detail))]) : null
decided = @Filter(known.rows, "section", "==", "decision")
choices = @Count(decided) > 0 ? Section("What we decided", [@Each(decided, "d", Item(d.name, d.detail))]) : null
told = @Filter(known.rows, "section", "==", "fact")
facts = @Count(told) > 0 ? Section("Good to know", [@Each(told, "f", Item(f.name, f.detail))]) : null
kept = @Filter(known.rows, "section", "==", "paper")
papers = @Count(kept) > 0 ? Section("Where papers are", [@Each(kept, "p", Item(p.name, p.detail))]) : null
people = @Filter(known.rows, "section", "==", "contact")
calls = @Count(people) > 0 ? Section("Who to call", [@Each(people, "c", Item(c.name, c.detail))]) : null
coming = @Filter(known.rows, "section", "==", "plan")
plans = @Count(coming) > 0 ? Section("What is planned", [@Each(coming, "n", Item(n.name, n.detail))]) : null
nothing = @Count(known.rows) == 0 ? Text("Nothing here yet. Press the bookmark beside a message to keep it, or tell WidToday who does what.") : null`,

  storybook: () => `root = Panel("The Family Storybook", [shelf, begin])
book = Query("family_storybook", {}, {rows: []})
shelf = Shelf(book.rows.title, book.rows.id, book.rows.kind, book.rows.by, "Nothing stands here yet. Open a story or something you made, and put it in.")
begin = StartCard("story", "Write one for the shelf")`,
};
