/* (Dec 24, Jacob: "let's continue about WhatsApp") step 2: WhatsApp's approved messages. WhatsApp lets the office write
 * its own words only within a day of the person's last message; to write first, it takes a message Meta approved ahead of
 * time, with blanks Tile OS fills in (a name, a project). These are Cobblestone's: sent to Meta once from Settings →
 * Connections → WhatsApp (through Telnyx), and used by the chat (write first) and by the automatic messages there.
 * Meta's rules: names in lowercase with underscores; a blank ({{1}}) never first or last; an example for each blank. */

export type WaFormKey = "reply" | "po" | "check" | "ask" | "update" | "night" | "photos" | "remind" | "happened";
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
  /** (Dec 26) a button under it that opens a page of ours: its words, and the address (what's after it goes with each one) */
  button?: { text: string; url: string; example: string };
};
const PAGE = "https://cobblestone.lovable.app/p/{{1}}";
const DAY_PAGE = "https://cobblestone.lovable.app/v/{{1}}";

export const WA_LANG = "en_US";

export const WA_FORMS: WaForm[] = [
  {
    key: "reply", name: "cobblestone_reply", label: "Write first",
    about: "When they last wrote more than a day ago. They reply, and your message goes right after.",
    text: "Hi {{1}}, this is Cobblestone. We have an update for you about {{2}}. Please reply to this message to see it.",
    example: ["Leo", "118 Park"],
  },
  /* (Dec 26) a PO goes right to him, with its page on a button: nobody has to write back first */
  {
    key: "po", name: "cobblestone_po", label: "A PO to an installer",
    about: "His PO, with a button that opens it, when he last wrote more than a day ago.",
    text: "Hi {{1}}, your PO for {{2}} is ready. Open it to see the work and your pay, and to accept it.",
    example: ["Leo", "118 Park"], button: { text: "Open the PO", url: PAGE, example: "PO-1041" },
  },
  {
    key: "check", name: "cobblestone_po_check", label: "A PO to check first",
    about: "To whoever checks a PO before it goes out, with a button that opens it.",
    text: "Hi {{1}}, the PO for {{2}} is ready for you to check. Open it to change it, send it on, or send it back.",
    example: ["David", "118 Park"], button: { text: "Check the PO", url: PAGE, example: "PO-1041" },
  },
  {
    key: "ask", name: "cobblestone_job_question", label: "Can you do this job",
    about: "To the installers you ask about a job, with a button that opens it.",
    text: "Hi {{1}}, can you do the work at {{2}}? Open it to see the work and the pay, and to answer.",
    example: ["Leo", "118 Park"], button: { text: "See the job", url: PAGE, example: "PO-1041" },
  },
  /* (Dec 27) a day's update to the contractor, when he last wrote more than a day ago */
  {
    key: "update", name: "cobblestone_job_update", label: "A daily update to a contractor",
    about: "Today’s update on his job, with a button that opens the photos and the video.",
    text: "Hi {{1}}, here is the latest update on {{2}}. Open it to see what got done, the photos and the video.",
    example: ["Moshe", "118 Park"], button: { text: "See the update", url: DAY_PAGE, example: "118.2026-12-28.Ab3dEf6hIj9kLm2nOp5qRs8t" },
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
export type WaAuto = { night?: boolean; photos?: boolean; remind?: boolean; happened?: boolean; /** (Dec 26) a photo or a video nobody can tell the project of: whoever sent it is asked, with the names to tap. They just wrote, so it needs no approval */ which?: boolean };

/** a form's state at Meta, in plain words */
export type WaFormState = { key: WaFormKey; name: string; status: "approved" | "pending" | "rejected" | "paused" | "none" | "other"; why?: string };
