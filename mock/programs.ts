/** Screens the made-up family already has. Written by hand, in the same language the AI writes, and checked the same way. */
export const modules = {
  month: (book: string) => `root = Panel("Our money this month", [pick, left, out, chart])
$period = "this_month"
money = Query("money_summary", {book: "${book}", period: $period}, {income: 0, spent: 0, left: 0, rows: []})
pick = Choice("Show", $period, ["This week", "This month", "This year"], ["this_week", "this_month", "this_year"])
left = Stat("Left this month", @Money(money.left), "good")
out = Text("Coming in " + @Money(money.income) + ", going out " + @Money(money.spent))
chart = BarChart("Where it goes", money.rows.name, money.rows.amount)`,

  groceries: (list: string) => `root = Panel("Groceries", [newBox, addBtn, empty, rows])
$new = ""
$id = ""
items = Query("list_items", {list: "${list}"}, {rows: []})
add = Mutation("add_item", {list: "${list}", name: $new})
tick = Mutation("toggle_item", {id: $id})
newBox = TextBox("What do we need?", $new)
addBtn = Button("Add", Action([@Run(add), @Run(items), @Reset($new)]))
empty = @Count(items.rows) == 0 ? Text("Nothing to buy.") : null
rows = @Each(items.rows, "i", CheckItem(i.name, i.done, Action([@Set($id, i.id), @Run(tick), @Run(items)])))`,

  chores: (list: string) => `root = Panel("Chores this week", [empty, rows])
$id = ""
$date = ""
jobs = Query("list_tasks", {list: "${list}", period: "next_7_days"}, {rows: []})
tick = Mutation("tick_task", {id: $id, date: $date})
empty = @Count(jobs.rows) == 0 ? Text("Nothing to do.") : null
rows = @Each(jobs.rows, "j", Item(j.name, j.day, [Button(j.done ? "Not done" : "Done", Action([@Set($id, j.id), @Set($date, j.date), @Run(tick), @Run(jobs)]), "quiet")], "normal", j.who))`,

  medicines: () => `root = Panel("My medicines today", [empty, rows])
$id = ""
$date = ""
$time = ""
$answer = "taken"
doses = Query("doses_today", {}, {rows: []})
mark = Mutation("mark_dose", {id: $id, date: $date, time: $time, answer: $answer})
empty = @Count(doses.rows) == 0 ? Text("Nothing to take today.") : null
rows = @Each(doses.rows, "d", Item(d.time + "  " + d.name, d.dose, [Button("Taken", Action([@Set($id, d.id), @Set($date, d.date), @Set($time, d.time), @Set($answer, "taken"), @Run(mark), @Run(doses)])), Button("Skipped", Action([@Set($id, d.id), @Set($date, d.date), @Set($time, d.time), @Set($answer, "skipped"), @Run(mark), @Run(doses)]), "quiet")], d.state == "taken" ? "good" : "normal"))`,

  photos: () => `root = Panel("Family photos", [album, book])
photos = Query("list_photos", {}, {rows: []})
album = PhotoAlbum(photos.rows.id, photos.rows.caption)
book = Button("Make a picture book from these", @ToAssistant("A picture book from our family photos"), "quiet")`,

  memories: () => `root = Panel("My memories", [look])
memories = Query("list_memories", {}, {rows: []})
look = FamilyStories(memories.rows.name, memories.rows.text)`,

  lunch: (vote: string) => `root = Panel("Sunday lunch", [question, rows])
$option = ""
vote = Query("see_vote", {id: "${vote}"}, {question: "", rows: []})
cast = Mutation("cast_vote", {id: "${vote}", option: $option})
question = Text(vote.question)
rows = @Each(vote.rows, "o", VoteRow(o.name, o.count, o.who, o.mine, Action([@Set($option, o.name), @Run(cast), @Run(vote)])))`,

  stars: (tracker: string) => `root = Panel("Reading with Grandpa", [pagesBox, save, line, table])
$pages = ""
log = Query("tracker_entries", {tracker: "${tracker}"}, {rows: []})
add = Mutation("add_tracker_entry", {tracker: "${tracker}", values: {pages: $pages}})
oldest = @Sort(log.rows, "date", "asc")
pagesBox = TextBox("How many pages?", $pages, "number")
save = Button("We read together", Action([@Run(add), @Run(log), @Reset($pages)]), "main", true)
line = LineChart("Pages each time", oldest.day, oldest.pages)
table = Table(["When", "Pages"], [log.rows.day, log.rows.pages])`,
};

export const packing = (list: string) => `root = Panel("Packing for Goa", [rows])
$id = ""
items = Query("list_items", {list: "${list}"}, {rows: []})
tick = Mutation("toggle_item", {id: $id})
rows = @Each(items.rows, "i", CheckItem(i.name, i.done, Action([@Set($id, i.id), @Run(tick), @Run(items)])))`;

export const watch = (photo: string) => `root = TreasuredObject("Grandpa's watch", "His father wore it on the railway for thirty years, and gave it to him on his first day of work. It still runs, a little slow.", "A gold wristwatch with a cream face and a worn brown strap", [case, rim, face, marks, hour, minute, pin, maker, crown, upper, lower, buckle, back, given], "his father", ["${photo}"])
case = Solid("disc", "gold", [3.8, 0.9, 3.8], [0, 0, 0], [90, 0, 0])
rim = Solid("ring", "gold", [3.9, 0.3, 3.9], [0, 0, 0.45], [90, 0, 0])
face = Solid("disc", "paper", [3.4, 0.06, 3.4], [0, 0, 0.45], [90, 0, 0])
marks = Around(mark, 12, 1.4)
mark = Solid("box", "steel", [0.07, 0.28, 0.04], [0, 0, 0.5], [0, 0, 0], "#3a2c20")
hour = Solid("box", "steel", [0.11, 0.85, 0.04], [0.21, 0.36, 0.53], [0, 0, -30], "#2a2330")
minute = Solid("box", "steel", [0.07, 1.3, 0.04], [-0.32, 0.56, 0.57], [0, 0, 30], "#2a2330")
pin = Solid("ball", "gold", [0.18, 0.18, 0.18], [0, 0, 0.57])
maker = Engraving("Railway Time", 0.22, [0, -0.6, 0.5])
crown = Solid("rod", "gold", [0.45, 0.4, 0.45], [2.05, 0, 0], [0, 0, 90])
upper = Bend([[0, 1.6, 0.1], [0, 2.8, -0.4], [0, 3.6, -1.8], [0, 3.1, -3.6], [0, 1.6, -4.6]], 0.22, "leather", "#6b3f22", 1.8)
lower = Bend([[0, -1.6, 0.1], [0, -2.8, -0.4], [0, -3.6, -1.8], [0, -3.1, -3.6], [0, -1.4, -4.7], [0, 1.7, -4.8]], 0.22, "leather", "#6b3f22", 1.8)
buckle = Solid("soft box", "gold", [2.2, 1.1, 0.2], [0, 0.6, -5])
back = Solid("disc", "steel", [3.3, 0.1, 3.3], [0, 0, -0.48], [90, 0, 0])
given = Engraving("To my son, 1962", 0.26, [0, 0, -0.55], "#2a2330", [0, 180, 0])`;

export const week = {
  words: "Aarav rode his bicycle without any help. Grandpa told us about the red bicycle and the river. And on Sunday, everyone votes for lunch.",
  scene: `root = SlideStory("Our week", [a, b, c])
a = StorySlide("No hands held", "Aarav rode his bicycle without any help at all.", s1, "fade")
s1 = Scene("park", "morning", [Person("Aarav", "child", "left", "cheer", "happy", "right"), Thing("🚲", "right", "large")], "Aarav cheers beside his bicycle in the park")
b = StorySlide("Like grandfather", "Grandpa remembered his own first ride, and the river he met on the way.", s2, "slide")
s2 = Scene("garden", "evening", [Person("Grandpa", "elder", "left", "wave", "happy", "right"), Person("Aarav", "child", "right", "stand", "surprised", "left")], "Grandpa tells Aarav a story in the garden")
c = StorySlide("Hungry for Sunday", "Biryani, pasta or dosa? The votes are coming in.", s3, "fade")
s3 = Scene("kitchen", "day", [Person("Raj", "adult", "left", "think", "happy"), Person("Emma", "adult", "right", "wave", "happy"), Thing("🍲", "middle", "medium", "table")], "Raj and Emma plan Sunday lunch in the kitchen")`,
};

export const discoveries = {
  floating: `root = Discovery("Why do heavy ships float?", show, "The water pushes up as hard as the water a ship pushes aside weighs. A ship is mostly air, so it takes up a lot of room for its weight.", next)
show = TryFormula("floating")
next = WhatIf("What lives under the biggest ships?", @ToAssistant("What kind of animal is a blue whale?"))`,
  gold: `root = Discovery("What is gold like?", show, "It never rusts, so a coin from a shipwreck still shines.", next)
show = FactCard("element", "gold")
next = WhatIf("What about silver?", @ToAssistant("What is silver like?"))`,
  water: `root = Discovery("What is water made of?", show, "One oxygen holds two hydrogens, always at the same angle.", next)
show = Molecule("water")
next = WhatIf("What does sugar look like?", @ToAssistant("Show me the sucrose molecule"))`,
  falling: `root = Discovery("Does a feather fall as fast as a stone?", show, "Air pushes back on light, wide things. Take the air away and they fall together.", next, [airDial])
$air = 1
show = FallingThings([a, b], 9.8, $air)
a = Body("🪶", 0.01, 0.1, 1)
b = Body("🪨", 1, 0.2, 0)
airDial = Dial("How much air", $air, 0, 1)
next = WhatIf("What if we did this on the Moon?", @ToAssistant("Drop a feather and a stone on the Moon"))`,
  mars: `root = Discovery("How much would I weigh on Mars?", show, "Mars is smaller than Earth, so it pulls on you less.", next, [massDial, onMars])
$kg = 30
show = SolarSystem("Mars")
massDial = Dial("Your weight on Earth, in kilograms", $kg, 10, 120, 1)
onMars = Fact("The same scale on Mars says", @Round($kg * 0.38, 1) + " kg")
next = WhatIf("What about on Jupiter?", @ToAssistant("How much would I weigh on Jupiter?"))`,
};

export const creations = {
  card: `root = Creation("A card for Grandpa", "linen", [title, garden, note, cake, ticket])
title = TitlePiece("Happy birthday, Grandpa!")
garden = PicturePiece("garden", "morning", "Your garden", "Grandpa", "elder", "wave", "happy")
note = NotePiece("Thank you for teaching me to ride.", "mint")
cake = StickerPiece("🎂")
ticket = TicketPiece("One bicycle ride together", "Any Sunday")`,
  music: `root = Creation("A tune and a drawing", "sky", [title, beat, pad])
title = TitlePiece("My first tune")
beat = BeatMaker(100, ["C4", "E4", "G4", "A4"])
pad = DrawingPad("Draw what the tune sounds like")`,
};

export const told = {
  bicycle: {
    title: "The red bicycle", theme: "storybook" as const,
    words: "Grandpa was eight when he saw the red bicycle in the shop window. He saved for a whole summer. The first ride ended in the river, and he laughed all the way home.",
    scene: `root = SketchbookStory("The red bicycle", [p1, p2, p3])
p1 = BookPage("Grandpa was eight when he saw the red bicycle in the shop window.", s1)
s1 = Scene("shop", "day", [Person("Grandpa", "child", "left", "think", "surprised", "right"), Thing("🚲", "right", "large")], "A boy looks at a red bicycle in a shop")
p2 = BookPage("He saved for a whole summer, one small coin at a time.", s2)
s2 = Scene("market", "morning", [Person("Grandpa", "child", "middle", "walk", "happy", "right"), Thing("🧺", "left", "medium")], "The boy carries baskets in the market")
p3 = BookPage("The first ride ended in the river. He laughed all the way home.", s3)
s3 = Scene("river", "evening", [Person("Grandpa", "child", "left", "cheer", "happy"), Animal("duck", "surprised", "right")], "The boy stands laughing in the river")`,
  },
  lights: {
    title: "The night the lights went out", theme: "cinematic" as const,
    words: "Every light in the house went dark at once. So they lit every candle they could find, and nobody wanted the lights back.",
    scene: `root = SlideStory("The night the lights went out", [a, b])
a = StorySlide("Click", "Every light in the house went dark at once.", s1, "fade")
s1 = Scene("living room", "night", [Person("Emma", "adult", "left", "stand", "surprised"), Person("Aarav", "child", "right", "stand", "worried", "left")], "Emma and Aarav in the dark living room")
b = StorySlide("A hundred candles", "So they lit every candle they could find, and nobody wanted the lights back.", s2, "slide")
s2 = Scene("living room", "night", [Person("Emma", "adult", "left", "wave", "happy"), Person("Aarav", "child", "right", "cheer", "happy"), Thing("🕯️", "middle", "medium", "table")], "Emma and Aarav laughing by candlelight")`,
  },
  rain: {
    title: "What the rain remembers", theme: "dream" as const,
    words: "The rain remembered every roof it had ever touched. It kept one drop for you.",
    scene: `root = DreamStory("What the rain remembers", [a, b])
a = Moment("The rain remembered every roof it had ever touched.", s1)
s1 = Scene("street", "evening", [Person("Mira", "child", "left", "stand", "calm"), Thing("🌧️", "right", "large", "air")], "A child looks up at the rain in a quiet street")
b = DustMoment("It kept one drop for you.", "💧")`,
  },
};

const scene = (place: string, cast: string, about: string) => `s = Scene("${place}", "night", [${cast}], "${about}")`;
/** A whole adventure, already planned and written, so it can be read without any AI. */
export const planet = {
  title: "The Lost Planet", theme: "retro" as const,
  shape: {
    start: "ship", items: { key: "the brass key" }, characters: {},
    parts: [
      { key: "ship", outline: "The ship loses its way near a planet on no map", choices: [{ id: "land", label: "Land on the planet", to: "cave" }, { id: "look", label: "Look around the ship first", to: "hold", does: [{ gets: "key" }] }] },
      { key: "hold", outline: "A brass key is under the pilot's seat", choices: [{ id: "down", label: "Take the key down", to: "cave" }, { id: "call", label: "Call for help", to: "rescued" }] },
      { key: "cave", outline: "A door in a glowing cave", choices: [{ id: "open", label: "Open the door with the key", to: "home", needs: [{ has: "key" }], why_not: "You need a key for this door." }, { id: "knock", label: "Knock three times", to: "friends" }] },
      { key: "rescued", outline: "Another ship comes", ending: true, choices: [] },
      { key: "home", outline: "The door leads home", ending: true, choices: [] },
      { key: "friends", outline: "The people of the planet answer", ending: true, choices: [] },
    ],
  },
  parts: {
    ship: ["A light blinks red. Outside the window hangs a planet that isn't on any map. It is humming.", "spaceship", `Person("Aarav", "child", "left", "think", "surprised", "right"), Thing("🪐", "right", "large", "air")`, `TwoChoices("Land on the planet", "Look around the ship first")`],
    hold: ["Under the pilot's seat something shines. It is a brass key, warm as toast.", "spaceship", `Person("Aarav", "child", "middle", "crouch", "happy"), Thing("🗝️", "right", "medium")`, `TwoChoices("Take the key down", "Call for help")`],
    cave: ["The cave walls glow green. At the very back stands a small brass door, and it is the thing that hums.", "cave", `Person("Aarav", "child", "left", "reach", "calm", "right"), Thing("🚪", "right", "large")`, `TwoChoices("Open the door with the key", "Knock three times")`],
    rescued: ["A friendly horn sounds in the dark. A bigger ship opens its doors, and someone has made soup.", "space", `Thing("🚀", "middle", "large", "air")`, `TheEnd("Soup among the stars")`],
    home: ["The key turns. Behind the door is your own kitchen, and the clock says no time has passed at all.", "kitchen", `Person("Aarav", "child", "middle", "cheer", "happy")`, `TheEnd("Home before breakfast")`],
    friends: ["Three knocks come back. The door opens on a hundred small faces, all of them delighted.", "cave", `Person("Aarav", "child", "left", "wave", "happy"), Animal("mouse", "happy", "right", "Tik")`, `TheEnd("Friend of the Lost Planet")`],
  } as Record<string, [string, string, string, string]>,
  source(key: string) {
    const [words, place, cast, next] = this.parts[key]!;
    return `root = GuidedStory("The Lost Planet", "${words}", s, next)\n${scene(place, cast, words.slice(0, 60))}\nnext = ${next}`;
  },
};
