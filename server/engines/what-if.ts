import type { FamilyMap, Gap, Situation, WhatIf } from "@/shared/planning";

/**
 * Works out what would be left without anyone if one person couldn't be there. Plain code with no
 * AI, so the same facts always give the same answer. It isn't a prediction.
 */
export function whatIf(map: FamilyMap, person: string, situation: Situation): WhatIf {
  const name = (id: string | null) => map.people.find((each) => each.id === id)?.name ?? "";
  const gone = new Set([person]);

  // Someone who relies on this person for care may be a stand-in for others. Follow that, once each,
  // so two people who rely on each other never send it round forever.
  const reliesOn = (one: string, seen: Set<string>): boolean => {
    if (gone.has(one)) return true;
    if (seen.has(one)) return false;
    seen.add(one);
    const care = map.duties.filter((duty) => duty.kind === "care" && duty.forWho === one);
    return care.length > 0 && care.every((duty) => {
      const helpers = [duty.doneBy, duty.standIn].filter((id): id is string => id !== null);
      return helpers.length > 0 && helpers.every((id) => reliesOn(id, seen));
    });
  };
  const canStepIn = (id: string | null) =>
    id !== null && !gone.has(id) && map.people.some((each) => each.id === id && each.role !== "child") && !reliesOn(id, new Set());

  const depends: WhatIf["depends"] = [];
  const gaps: Gap[] = [];
  for (const duty of map.duties) {
    if (duty.doneBy !== person) {
      if (duty.doneBy === null && duty.kind === "care") {
        gaps.push({ key: `${duty.id} ${duty.what}`, kind: "care", what: duty.what, why: `Nobody is recorded as doing this${duty.forWho ? ` for ${name(duty.forWho)}` : ""}.`, fix: "everyday", source: "unknown", next: duty.next ?? null });
      }
      continue;
    }
    const cover = canStepIn(duty.standIn) ? duty.standIn : null;
    depends.push({ what: duty.what, kind: duty.kind, source: duty.source, coveredBy: cover ? name(cover) : null });
    if (cover) continue;
    const why = duty.standIn && duty.standIn !== person
      ? `${name(duty.standIn)} is down to step in, but couldn't on their own.`
      : "Nobody is down to step in.";
    gaps.push({ key: `${duty.id} ${duty.what}`, kind: duty.kind, what: duty.what, why, fix: "everyday", source: duty.source, next: duty.next ?? null });
  }

  for (const paper of map.papers) {
    const others = paper.knownBy.filter((id) => !gone.has(id));
    if (others.length) continue;
    gaps.push({
      key: paper.id, kind: "paper", what: paper.name,
      why: paper.knownBy.length ? `Only ${name(person)} is recorded as knowing where this is.` : "Nobody is recorded as knowing where this is.",
      fix: "papertrail", source: paper.knownBy.length ? "recorded" : "unknown", next: null,
    });
  }

  const undecided = (key: string, what: string, why: string, fix: Gap["fix"]) => gaps.push({ key, kind: "decision", what, why, fix, source: "unknown", next: null });
  const children = map.people.filter((each) => each.role === "child");
  if (children.length && !map.decisions.guardian) {
    undecided("guardian", `A guardian for ${children.map((each) => each.name).join(" and ")}`, "This has never been decided.", "rolecall");
  }
  if (situation === "died") {
    if (!map.decisions.executor) undecided("executor", "Someone to carry out what you decide", "This has never been decided.", "rolecall");
    for (const thing of map.decisions.unassigned) undecided(`keepsake ${thing.id}`, thing.name, "Nobody is down to receive this.", "keepsake");
    if (!map.decisions.wishes.includes(person)) undecided("wish", `${name(person)}'s own words`, "Nothing has been written yet.", "wish");
  }

  const sum = (entries: { amount: number }[]) => entries.reduce((total, each) => total + each.amount, 0);
  const incomeNow = sum(map.income);
  // Someone away for a while is taken to still be paid. Otherwise their income stops.
  const incomeThen = situation === "away" ? incomeNow : sum(map.income.filter((each) => each.by !== person));
  const leftEachMonth = incomeThen - map.spending;
  return {
    person: name(person),
    situation,
    depends,
    gaps,
    loops: loopsIn(map).map((loop) => loop.map(name)),
    money: {
      incomeNow,
      incomeThen,
      spending: map.spending,
      leftEachMonth,
      monthsSavingsLast: leftEachMonth < 0 && map.savings !== null ? Math.floor(map.savings / -leftEachMonth) : null,
      known: map.income.length > 0 && map.spending > 0,
    },
  };
}

/** People who rely on each other for care, each loop once. "Is done by" is followed; nothing else is. */
export function loopsIn(map: FamilyMap): string[][] {
  const next = new Map<string, Set<string>>();
  for (const duty of map.duties) {
    if (duty.kind !== "care" || !duty.forWho || !duty.doneBy || duty.forWho === duty.doneBy) continue;
    next.set(duty.forWho, (next.get(duty.forWho) ?? new Set()).add(duty.doneBy));
  }
  const found = new Map<string, string[]>();
  for (const start of next.keys()) {
    const walk = (path: string[]) => {
      for (const id of next.get(path.at(-1)!) ?? []) {
        if (id === start) found.set([...path].sort().join(" "), path);
        else if (!path.includes(id)) walk([...path, id]);
      }
    };
    walk([start]);
  }
  return [...found.values()];
}

/** What was solved, what is left and what is new between two looks. */
export function compare(before: WhatIf, after: WhatIf) {
  const keys = (look: WhatIf) => new Set(look.gaps.map((gap) => gap.key));
  const [was, is] = [keys(before), keys(after)];
  return {
    solved: before.gaps.filter((gap) => !is.has(gap.key)),
    left: after.gaps.filter((gap) => was.has(gap.key)),
    added: after.gaps.filter((gap) => !was.has(gap.key)),
  };
}
