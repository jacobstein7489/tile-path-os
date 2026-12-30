/* (Dec 27, Jacob: "What are we going to do with the groups that have more than one person?… what goes where") Who a WhatsApp
 * message is for, once everyone writes to the office's number: a question about the job goes to its site manager, a bill
 * to whoever does the books (only they and the owners see it), a price to whoever prices. When it can't be told, the
 * owner gets it and the chat asks "Who is it for?". No store and no server here: the server decides as a message comes in
 * (lib/wasort.server), and the app the same way when someone changes it. */
export type WaTopic = "job" | "money" | "price" | "unsure";
/** the people picked for each (Settings → WhatsApp) — nobody picked: the usual one */
export type WaWho = { job?: string; money?: string; price?: string };
export const TOPICS: { key: Exclude<WaTopic, "unsure">; label: string; about: string }[] = [
  { key: "job", label: "The job", about: "The site, the schedule, a problem, photos" },
  { key: "money", label: "Bills and payments", about: "Only this person and the owners see these" },
  { key: "price", label: "Prices and new work", about: "An estimate, extra work, what it costs" },
];

const MONEY = /\b(invoices?|billing|paid|payments?|zelle|wire transfer|wired|ach|balance (due|owed)|deposit|lien|w-?9|coi|certificate of insurance|credit card|statement|(the|a|your|our|my) checks?\b(?! (in|on|out|if|with))|(bill|invoice) (us|me|them|him)|(send|sent|got|get|pay|need) (me |us |you )?(the |a |your |my |our )?bills?)\b/i;
const PRICE = /\b(estimates?|quotes?|proposals?|bid|pric(e|es|ing)|how much (is|are|would|will|do|does|for|to|extra)|what (would|will|does) (it|that|this) cost)\b/i;
/** by its words alone, when they say it outright; null when they don't, or say both */
export function guessTopic(words: string): Exclude<WaTopic, "unsure"> | null {
  const m = MONEY.test(words), p = PRICE.test(words);
  return m === p ? null : m ? "money" : "price";
}

export function sortPrompt(o: { /** (Dec 30) an email, not a WhatsApp */ email?: boolean; words: string; who: string; /** the talk before it, oldest first */ before: string[]; job?: string }): string {
  return [
    `${o.email ? "An email" : "A WhatsApp message"} came to the office of Cobblestone, a tile installation company. Who in the office is it for? Answer with one word:`,
    "job: the work itself. The site, the schedule, progress, a problem, the tile or material on site, access, photos, who is coming and when.",
    "money: a bill, an invoice, a payment, a check, what is owed, insurance or lien papers.",
    "price: a price, an estimate, a quote, new work to price, extra work and what it costs.",
    "unsure: it really can't be told, even from the talk before it.",
    "A short answer (yes, ok, thanks) is about whatever they were just talking about.",
    "",
    `Who wrote: ${o.who}${o.job ? `. The project: ${o.job}` : ""}`,
    ...(o.before.length ? ["The talk before it, oldest first:", ...o.before] : []),
    `The message: """${o.words.replace(/"""/g, '"').slice(0, 1500)}"""`,
    "",
    "One word: job, money, price or unsure.",
  ].join("\n");
}
export function readSort(raw: string): WaTopic | null {
  const w = String(raw || "").toLowerCase().match(/\b(job|money|price|unsure)\b/);
  return w ? (w[1] as WaTopic) : null;
}

type Person = { key: string; role?: string; status?: string };
/** who gets it, and who else may see it (none said: the whole office) */
export function whoGets(topic: WaTopic, o: { team: Person[]; rules?: WaWho; /** the project's own site manager */ site?: string; /** who wrote, when it's one of ours */ from?: string; fromRole?: string; /** who approves the installers' pay (Settings → Automations) */ pay?: string }): { to: string; for?: string[] } | null {
  const live = o.team.filter((m) => m.status !== "off" && m.role !== "client");
  const on = (k?: string) => (k && live.some((m) => m.key === k) ? k : undefined);
  const role = (r: string) => live.find((m) => m.role === r)?.key;
  const owners = live.filter((m) => m.role === "owner").map((m) => m.key);
  const boss = owners[0] || role("pm");
  if (!boss) return null;
  const who = topic === "job" ? on(o.rules?.job) || on(o.site) || role("site")
    /* an installer asking about his pay: whoever approves it */
    : topic === "money" ? (o.fromRole === "crew" ? on(o.pay) || boss : on(o.rules?.money) || role("accounting"))
    : on(o.rules?.price);
  /* his own message never comes back to him */
  const to = who && who !== o.from ? who : owners.find((k) => k !== o.from) || boss;
  return topic === "money" ? { to, for: Array.from(new Set([to, ...owners])) } : { to };
}
