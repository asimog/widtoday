/**
 * Sums about money. Plain code with no AI, in whole hundredths, so the same records always give
 * the same answer and nothing is lost to rounding.
 */

export type Entry = {
  kind: "income" | "bill" | "spending" | "saving" | "loan" | "paid_back";
  category: string | null;
  /** In hundredths. */
  amount: number;
  paidBy: string | null;
  sharedBy: string[];
};

export const toHundredths = (amount: string | number) => Math.round(Number(amount) * 100);
export const fromHundredths = (amount: number) => amount / 100;

const OUT = new Set<Entry["kind"]>(["bill", "spending", "saving", "loan"]);

export function totals(entries: Entry[]) {
  const sum = (kinds: Entry["kind"][]) =>
    entries.filter((entry) => kinds.includes(entry.kind)).reduce((total, entry) => total + entry.amount, 0);
  const income = sum(["income"]);
  const spent = sum(["bill", "spending", "loan"]);
  const saved = sum(["saving"]);
  return { income, spent, saved, left: income - spent - saved };
}

export function byCategory(entries: Entry[]) {
  const found = new Map<string, number>();
  for (const entry of entries) {
    if (OUT.has(entry.kind)) found.set(entry.category ?? "Other", (found.get(entry.category ?? "Other") ?? 0) + entry.amount);
  }
  return [...found].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
}

/** Splits an amount so the parts always add up to it. The first few people carry the odd hundredths. */
export function split(amount: number, people: string[]): Map<string, number> {
  const each = Math.floor(amount / people.length);
  const extra = amount - each * people.length;
  return new Map(people.map((person, index) => [person, each + (index < extra ? 1 : 0)]));
}

/** Who owes whom, with as few payments as a simple method finds. */
export function whoOwes(entries: Entry[]): { from: string; to: string; amount: number }[] {
  const balance = new Map<string, number>();
  const move = (person: string, amount: number) => balance.set(person, (balance.get(person) ?? 0) + amount);
  for (const entry of entries) {
    if (!entry.paidBy || !entry.sharedBy.length || entry.kind === "income") continue;
    const people = [...new Set(entry.sharedBy)].sort();
    move(entry.paidBy, entry.amount);
    for (const [person, part] of split(entry.amount, people)) move(person, -part);
  }
  const owed = [...balance].filter(([, amount]) => amount > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const owing = [...balance].filter(([, amount]) => amount < 0).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
  const payments: { from: string; to: string; amount: number }[] = [];
  while (owed.length && owing.length) {
    const [to, from] = [owed[0]!, owing[0]!];
    const amount = Math.min(to[1], -from[1]);
    payments.push({ from: from[0], to: to[0], amount });
    to[1] -= amount;
    from[1] += amount;
    if (!to[1]) owed.shift();
    if (!from[1]) owing.shift();
  }
  return payments;
}
