/* (Dec 24, Jacob: "let's continue about WhatsApp") step 2: WhatsApp's approved messages. WhatsApp lets the office write
 * its own words only within a day of the person's last message; to write first, it takes a message Meta approved ahead of
 * time, with blanks Tile OS fills in (a name, a project). These are Cobblestone's: sent to Meta once from Settings →
 * Connections → WhatsApp (through Telnyx), and used by the chat (write first) and by the automatic messages there.
 * Meta's rules: names in lowercase with underscores; a blank ({{1}}) never first or last; an example for each blank. */

export type WaFormKey = "reply" | "night" | "photos" | "remind" | "happened";
export type WaForm = {
  key: WaFormKey;
  /** its name at Meta */
  name: string;
  /** what it's called in Tile OS */
  label: string;
  /** when it goes, in plain words */
  about: string;
  /** its words, with the blanks */
  text: string;
  /** a filled-in example for each blank, in order (Meta asks for one) */
  example: string[];
};

export const WA_LANG = "en_US";

export const WA_FORMS: WaForm[] = [
  {
    key: "reply", name: "cobblestone_reply", label: "Write first",
    about: "When they last wrote more than a day ago. They reply, and your message goes right after.",
    text: "Hi {{1}}, this is Cobblestone. We have an update for you about {{2}}. Please reply to this message to see it.",
    example: ["Leo", "118 Park"],
  },
  {
    key: "night", name: "cobblestone_tomorrow", label: "The night before",
    about: "Each crew on the crew list, the evening before: where they are tomorrow.",
    text: "Hi {{1}}, tomorrow you are at {{2}}, {{3}}. Reply here with any questions.",
    example: ["Leo", "118 Park", "118 Park Ave, Brooklyn NY"],
  },
  {
    key: "photos", name: "cobblestone_photos", label: "Photos at the end of the day",
    about: "Each crew on a job today, at 3:30 PM: send today’s photos.",
    text: "Hi {{1}}, please send today's photos of {{2}} here before you leave the job. Thank you.",
    example: ["Leo", "118 Park"],
  },
  {
    key: "remind", name: "cobblestone_reminder", label: "Reminder before",
    about: "Before a measure, a walkthrough or a meeting: to the people on it from the field.",
    text: "Hi {{1}}, a reminder: {{2}} at {{3}}, {{4}}. Reply here if anything changes.",
    example: ["Yakov", "the measure", "12 Blinky", "today at 9:00 AM"],
  },
  {
    key: "happened", name: "cobblestone_check", label: "Did it happen",
    about: "When its time is over and it isn’t marked done: did it happen?",
    text: "Hi {{1}}, did {{2}} at {{3}} happen today? Please reply Yes or No.",
    example: ["Yakov", "the measure", "12 Blinky"],
  },
];

export const formOf = (key: string): WaForm | undefined => WA_FORMS.find((f) => f.key === key);

/** its words with the blanks filled in — what the person reads */
export function formWords(f: WaForm, params: string[]): string {
  return f.text.replace(/\{\{(\d+)\}\}/g, (_, n) => String(params[Number(n) - 1] ?? "").trim());
}

/** a blank's words the way WhatsApp takes them: one line, no tabs, not too long */
export const blank = (v: string, max = 60) => String(v || "").replace(/[\t\n\r]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, max);

/** "Walkthrough with the GC super" → "the walkthrough with the GC super" (as it reads inside a sentence) */
export function inSentenceTitle(t: string): string {
  const w = blank(t, 80);
  if (!w) return "it";
  const first = w.split(/\s+/)[0];
  const lower = /^[A-Z][a-z’']+$/.test(first) ? first.toLowerCase() + w.slice(first.length) : w;
  return /^(the|a|an|your|our)\b/i.test(lower) || /^\d/.test(lower) ? lower : `the ${lower}`;
}

/** the automatic messages' switches (Settings → Connections → WhatsApp), kept with the company's rules */
export type WaAuto = { night?: boolean; photos?: boolean; remind?: boolean; happened?: boolean };

/** a form's state at Meta, in plain words */
export type WaFormState = { key: WaFormKey; name: string; status: "approved" | "pending" | "rejected" | "paused" | "none" | "other"; why?: string };
