/* (Dec 23, Jacob: "And let's do WhatsApp. Let's text it.") Connect, from Settings → WhatsApp: with the company's Telnyx
 * key, Tile OS does the Telnyx side by itself — a messaging profile named "Tile OS" whose webhook is Tile OS's address,
 * every WhatsApp number on the account linked to it (so its messages come here), and each WhatsApp Business Account
 * told the same address (a number still on the phone's WhatsApp Business app sends its events that way). Nothing to
 * paste in Telnyx. Telnyx's API: /v2/messaging_profiles, /v2/whatsapp/phone_numbers (…/{number}/profile: profile_id,
 * "Messaging profile ID for inbound messages"), /v2/whatsapp/business_accounts/{id}/settings. */

import { WA_FORMS, WA_LANG, formOf, blank, type WaFormState } from "./waforms";
import { splitPage } from "./walink";
import { HAND, FIRST } from "./wahand";

export type WaNumber = { phone: string; name?: string; state: string; linked: boolean };
export type WaConnect = { ok: true; numbers: WaNumber[]; profile: string } | { ok: false; why: string };

const API = "https://api.telnyx.com/v2";
const PROFILE = "Tile OS";

type Call = (path: string, init?: { method?: string; body?: unknown }) => Promise<{ status: number; json: any }>;

function caller(key: string, f: typeof fetch): Call {
  return async (path, init) => {
    const r = await f(API + path, {
      method: init?.method || "GET",
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json", ...(init?.body ? { "Content-Type": "application/json" } : {}) },
      body: init?.body ? JSON.stringify(init.body) : undefined,
    });
    let json: any = null;
    try { json = await r.json(); } catch { /* no body */ }
    return { status: r.status, json };
  };
}

/** Telnyx's own reason, short — or what the status means in plain words */
function why(r: { status: number; json: any }, what: string): string {
  if (r.status === 401) return "Telnyx didn’t take the key. Make a new one and put it in Lovable again.";
  if (r.status === 403) return "Telnyx says the account can’t do this yet. WhatsApp needs a Paid account.";
  const e = r.json?.errors?.[0];
  const t = String(e?.detail || e?.title || "").trim().slice(0, 160);
  return t ? `${what}: ${t}` : `${what} didn’t work (Telnyx said ${r.status}).`;
}

const list = (j: any): any[] => (Array.isArray(j?.data) ? j.data : []);

/** (Dec 30, 20:51, Jacob: "We can't afford that") WhatsApp goes by hand (lib/wahand): whoever asks, an app that was open since before too,
 *  nothing goes out from here and Telnyx isn't even asked. Looked up once a minute at most; it can't be read: by hand */
let rule: { at: number; soft: boolean; forms: boolean } | undefined;
async function ruled(fresh = false) {
  if (fresh || !rule || Date.now() - rule.at > 60_000) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const got = await (supabaseAdmin as any).from("tileos_records").select("id,data").eq("collection", "rules").in("id", ["k:waSoft", "k:waForms"]).then((r: any) => r, () => null);
    const on = (id: string) => (Array.isArray(got?.data) ? got.data : []).some((r: any) => r.id === id && r.data === true);
    rule = { at: Date.now(), soft: on("k:waSoft"), forms: on("k:waForms") };
  }
  return rule;
}
export const goesByHand = async (fresh = false): Promise<boolean> => !(await ruled(fresh)).soft;
/** (a check brings its own fetch: what it's asked to send, it "sends") */
const shut = async (f: typeof fetch, fresh = false) => f === fetch && (await goesByHand(fresh));
/** (Dec 31) what Meta has to approve first: off (lib/wahand), whoever asks */
const noForms = async (f: typeof fetch, fresh = false) => f === fetch && !(await ruled(fresh)).forms;

export async function connectTelnyx(hook: string, key = process.env["TELNYX_API_KEY"] || "", f: typeof fetch = fetch): Promise<WaConnect> {
  /* (Dec 31: by hand too. It only tells Telnyx where to bring what comes in; nobody gets anything) */
  if (!key) return { ok: false, why: "The Telnyx key isn’t in Lovable yet (step 3)." };
  const call = caller(key, f);

  /* 1. the "Tile OS" messaging profile, its webhook Tile OS's address */
  const got = await call(`/messaging_profiles?page[size]=250`);
  if (got.status >= 400) return { ok: false, why: why(got, "Reading the messaging profiles") };
  const have = list(got.json).find((p) => String(p?.name || "").trim() === PROFILE);
  let profile = String(have?.id || "");
  if (profile) {
    if (have.webhook_url !== hook) {
      const up = await call(`/messaging_profiles/${encodeURIComponent(profile)}`, { method: "PATCH", body: { webhook_url: hook, webhook_api_version: "2" } });
      if (up.status >= 400) return { ok: false, why: why(up, "Setting the address") };
    }
  } else {
    const made = await call(`/messaging_profiles`, { method: "POST", body: { name: PROFILE, enabled: true, webhook_url: hook, webhook_api_version: "2", whitelisted_destinations: ["US"] } });
    if (made.status >= 400) return { ok: false, why: why(made, "Making the messaging profile") };
    profile = String(made.json?.data?.id || "");
    if (!profile) return { ok: false, why: "Telnyx didn’t give the new profile back. Try again." };
  }

  /* 2. every WhatsApp number on the account, linked to it */
  const nums = await call(`/whatsapp/phone_numbers?page[size]=250`);
  if (nums.status >= 400) return { ok: false, why: why(nums, "Reading the WhatsApp numbers") };
  const found = list(nums.json).filter((n) => n?.phone_number);
  if (!found.length) return { ok: false, why: "No WhatsApp number in Telnyx yet. Do step 2 first, then press Connect again." };
  const numbers: WaNumber[] = [];
  for (const n of found) {
    const phone = String(n.phone_number);
    const r = await call(`/whatsapp/phone_numbers/${encodeURIComponent(phone)}/profile`, { method: "PATCH", body: { profile_id: profile } });
    numbers.push({ phone, name: n.display_name ? String(n.display_name).slice(0, 80) : undefined, state: String(n.coexistence_state || n.status || "").toLowerCase(), linked: r.status < 400 });
  }
  if (!numbers.some((n) => n.linked)) return { ok: false, why: "Telnyx didn’t link the number to Tile OS. Try again in a minute." };

  /* 3. each WhatsApp Business Account: its events to the same address (best effort — the profile is what counts) */
  const wabas = await call(`/whatsapp/business_accounts?page[size]=250`);
  for (const w of list(wabas.json)) {
    const id = String(w?.id || w?.waba_id || "");
    if (id) await call(`/whatsapp/business_accounts/${encodeURIComponent(id)}/settings`, { method: "PATCH", body: { webhook_url: hook, webhook_enabled: true } }).catch(() => null);
  }
  return { ok: true, numbers, profile: PROFILE };
}

/* (Dec 23, Jacob: "Is this going to send messages directly to the contractors… to the installers?… go for it") step 1:
 * Tile OS writes, someone taps Send — it goes from the office's WhatsApp number (Telnyx: POST /v2/messages/whatsapp,
 * {from, to, type: "WHATSAPP", whatsapp_message: {type: "text", text: {body}}}). WhatsApp's rule: words of our own only
 * within a day of their last message to the office; to write first, an approved form (step 2). */
export type WaSent = { ok: true; id: string; /** (Dec 29) the number it went from */ from?: string } | { ok: false; why: string; window?: boolean };

const e164 = (p: string) => { const d = p.replace(/\D/g, ""); return d.length === 10 ? `+1${d}` : d.length >= 11 ? `+${d}` : ""; };
/* (Dec 25, Jacob: "I couldn't send out WhatsApps… Sending: Invalid source number") the office number isn't a Telnyx
 * number (it's the office's own line, brought to WhatsApp through Telnyx), and for such a number Telnyx wants the
 * messaging profile named on every send — without it: "Invalid source number". So each send names the number's
 * profile (the one Connect linked it to, "Tile OS"), and the number in +E.164 */
type Office = { phone: string; profile?: string; state?: string };
let office: Office | undefined;
async function fromNumber(call: Call): Promise<Office | undefined> {
  if (office) return office;
  const r = await call("/whatsapp/phone_numbers?page[size]=50");
  /* (Dec 29, 10:48, Jacob: "from what number did he get it from?") more than one there: the one that's on the office's phone
     too (WhatsApp's own app), it's the number they know and write to */
  const all = list(r.json).filter((x) => x?.phone_number || x?.phone);
  const n = all.find((x) => x.is_on_biz_app === true || String(x.coexistence_state || "").toLowerCase() === "active") || all[0];
  if (!n) return undefined;
  const phone = e164(String(n.phone_number || n.phone));
  if (!phone) return undefined;
  let profile = String(n.messaging_profile_id || n.profile_id || n.profile?.id || "") || undefined;
  if (!profile) {
    const ps = await call(`/messaging_profiles?page[size]=250`);
    profile = String(list(ps.json).find((p) => String(p?.name || "").trim() === PROFILE)?.id || "") || undefined;
  }
  office = { phone, profile, state: String(n.coexistence_state || "").toLowerCase() || undefined };
  return office;
}
/** (Dec 29, 17:05) how the office's number stands with WhatsApp, in plain words: it was locked for a review, and Settings still said
 *  "Connected". Nothing said that isn't good news: fine */
export function standOf(...said: unknown[]): { ok: boolean; word: string } {
  const t = said.map((x) => String(x || "").toLowerCase()).join(" ");
  if (/\bbanned\b|\bblocked\b|\bdisabled\b|\bsuspended\b|\bdeleted\b/.test(t)) return { ok: false, word: "Blocked by WhatsApp" };
  if (/restrict|flagged|rate.?limited/.test(t)) return { ok: false, word: "Limited by WhatsApp" };
  if (/review/.test(t)) return { ok: false, word: "In review at WhatsApp" };
  if (/disconnect|offline|expired|inactive/.test(t)) return { ok: false, word: "Disconnected" };
  if (/pending|onboarding|unverified|sync/.test(t)) return { ok: false, word: "WhatsApp is still connecting it" };
  return { ok: true, word: "Connected" };
}
export async function numberNow(key = process.env["TELNYX_API_KEY"] || "", f: typeof fetch = fetch): Promise<{ phone: string; ok: boolean; word: string } | null> {
  if (!key) return null;
  const call = caller(key, f), from = await fromNumber(call);
  if (!from) return null;
  const [n, w] = await Promise.all([call(`/whatsapp/phone_numbers/${encodeURIComponent(from.phone)}`).catch(() => null), call("/whatsapp/business_accounts?page[size]=20").catch(() => null)]);
  const d = n && n.status < 400 ? n.json?.data : undefined, mine = w && w.status < 400 ? list(w.json).find((x) => d?.waba_id && [x?.waba_id, x?.id].map(String).includes(String(d.waba_id))) : undefined;
  return { phone: from.phone, ...standOf(d?.status, d?.coexistence_state, mine?.status, /pending|review/i.test(String(mine?.account_review_status || "")) ? "review" : "") };
}
/** Telnyx's "Invalid source number": when the number is still being connected on WhatsApp's side, say that instead */
async function whyNot(call: Call, r: { status: number; json: any }, from: Office): Promise<string> {
  const raw = JSON.stringify(r.json?.errors || r.json || "");
  if (/invalid source number|10004|40013|40305|40320/i.test(raw)) {
    const n = await call(`/whatsapp/phone_numbers/${encodeURIComponent(from.phone)}`).catch(() => null);
    const st = String(n?.json?.data?.coexistence_state || from.state || "").toLowerCase();
    if (st && st !== "active") { office = undefined; return `WhatsApp is still connecting the office number (it says ${st.replace(/_/g, " ")}). Sending works once it says active.` }
    office = undefined;
    return "Telnyx didn’t take the office number as the sender. Press Connect again in Settings, then try once more.";
  }
  return why(r, "Sending");
}

export async function sendWhatsApp(to: string, text: string, key = process.env["TELNYX_API_KEY"] || "", f: typeof fetch = fetch): Promise<WaSent> {
  if (await shut(f)) return { ok: false, why: HAND };
  if (!key) return { ok: false, why: "The Telnyx key isn’t in Lovable yet." };
  const dest = e164(to);
  const body = text.trim().slice(0, 4000);
  if (!dest) return { ok: false, why: "No WhatsApp number for them." };
  if (!body) return { ok: false, why: "Nothing to send." };
  const call = caller(key, f);
  const from = await fromNumber(call);
  if (!from) return { ok: false, why: "No WhatsApp number in Telnyx yet." };
  const post = (message: unknown) => call("/messages/whatsapp", { method: "POST", body: { from: from.phone, to: dest, type: "WHATSAPP", ...(from.profile ? { messaging_profile_id: from.profile } : {}), whatsapp_message: message } });
  /* (Dec 29, 10:51, Jacob: "it's like a funny link") a page of ours goes on a button (WhatsApp: up to 1,024 letters over it).
     It isn't taken: the words with the link, the way it was. A link comes with its card: whose PO, which job, how much */
  const { words, page } = splitPage(body);
  const plain = { type: "text", text: { body, preview_url: /https:\/\/cobblestone\.lovable\.app\/p\//.test(body) } };
  const late = (x: { json: any }) => /131047|24.?hour|re-?engagement|customer service window|outside.*window/i.test(JSON.stringify(x.json?.errors || x.json || ""));
  const button = page && words.length <= 1024 ? { type: "interactive", interactive: { type: "cta_url", body: { text: words }, action: { name: "cta_url", parameters: { display_text: page.button, url: page.url } } } } : null;
  let r = await post(button || plain);
  if (button && (r.status === 400 || r.status === 422) && !late(r) && !/source number/i.test(JSON.stringify(r.json || ""))) r = await post(plain);
  if (r.status >= 200 && r.status < 300) return { ok: true, id: String(r.json?.data?.id || ""), from: from.phone };
  /* Meta's "more than 24 hours" (131047) or Telnyx's word for it */
  if (late(r)) return { ok: false, window: true, why: "It’s been more than a day since they wrote to the office, so WhatsApp needs an approved message to write first." };
  return { ok: false, why: await whyNot(call, r, from) };
}

/** (Dec 26, Jacob: "How's it going to know which job it is for?") a question with the answers to tap: up to three short ones
 *  are buttons under it, more (up to ten) a list that opens. What they tap comes back as their message, with its id */
export async function askWhatsApp(to: string, text: string, choices: { id: string; title: string; sub?: string }[], key = process.env["TELNYX_API_KEY"] || "", f: typeof fetch = fetch): Promise<WaSent> {
  if (await shut(f)) return { ok: false, why: HAND };
  if (!key) return { ok: false, why: "The Telnyx key isn’t in Lovable yet." };
  const dest = e164(to), list10 = choices.slice(0, 10);
  if (!dest || !list10.length) return { ok: false, why: "Nobody to ask." };
  const call = caller(key, f);
  const from = await fromNumber(call);
  if (!from) return { ok: false, why: "No WhatsApp number in Telnyx yet." };
  const cut = (v: string, n: number) => (v.length <= n ? v : v.slice(0, n - 1).trimEnd() + "…");
  const interactive = list10.length <= 3 && list10.every((c) => c.title.length <= 20)
    ? { type: "button", body: { text }, action: { buttons: list10.map((c) => ({ type: "reply", reply: { id: c.id, title: c.title } })) } }
    : { type: "list", body: { text }, action: { button: "Pick one", sections: [{ title: "Projects", rows: list10.map((c) => ({ id: c.id, title: cut(c.title, 24), ...(c.sub ? { description: cut(c.sub, 72) } : {}) })) }] } };
  const r = await call("/messages/whatsapp", { method: "POST", body: { from: from.phone, to: dest, type: "WHATSAPP", ...(from.profile ? { messaging_profile_id: from.profile } : {}), whatsapp_message: { type: "interactive", interactive } } });
  if (r.status >= 200 && r.status < 300) return { ok: true, id: String(r.json?.data?.id || ""), from: from.phone };
  return { ok: false, why: await whyNot(call, r, from) };
}

/* (Dec 24) step 2: the approved messages (lib/waforms). Telnyx's API: GET /v2/whatsapp/message_templates (each one's
 * name, language, status, rejection_reason), POST it (waba_id, name, category, language, components: a BODY with its
 * words and an example for each blank), PATCH /v2/whatsapp/message_templates/{id} (new words: Meta looks again), and
 * a template message: POST /v2/messages/whatsapp, whatsapp_message {type: "template", template: {name, language:
 * {policy: "deterministic", code}, components: [{type: "body", parameters: [{type: "text", text}]}]}}. */

const stateOf = (t: any): WaFormState["status"] => {
  const v = String(t?.status || "").toUpperCase();
  return v === "APPROVED" ? "approved" : v === "PENDING" || v === "IN_APPEAL" || v === "PENDING_DELETION" ? "pending" : v === "REJECTED" || v === "DISABLED" ? "rejected" : v === "PAUSED" ? "paused" : v ? "other" : "none";
};

async function templates(call: Call): Promise<{ ok: true; list: any[] } | { ok: false; why: string }> {
  const r = await call(`/whatsapp/message_templates?page[size]=250`);
  if (r.status >= 400) return { ok: false, why: why(r, "Reading the approved messages") };
  return { ok: true, list: list(r.json) };
}

/** ours, the way Meta has them now */
export async function formsNow(key = process.env["TELNYX_API_KEY"] || "", f: typeof fetch = fetch): Promise<{ ok: true; forms: WaFormState[] } | { ok: false; why: string }> {
  if (await shut(f)) return { ok: false, why: HAND };
  if (await noForms(f)) return { ok: false, why: FIRST };
  if (!key) return { ok: false, why: "The Telnyx key isn’t in Lovable yet." };
  const got = await templates(caller(key, f));
  if (!got.ok) return got;
  const forms = WA_FORMS.map((w) => {
    const t = got.list.find((x) => String(x?.name) === w.name && (!x?.language || String(x.language) === WA_LANG));
    const status = t ? stateOf(t) : "none";
    const reason = t ? String(t.rejection_reason || "").trim() : "";
    return { key: w.key, name: w.name, status, ...(status === "rejected" && reason && reason.toUpperCase() !== "NONE" ? { why: reason.slice(0, 160) } : {}) };
  });
  return { ok: true, forms };
}

/** send ours to Meta: the ones not there yet; one turned down whose words changed since, again with the new words */
export async function submitForms(key = process.env["TELNYX_API_KEY"] || "", f: typeof fetch = fetch): Promise<{ ok: true; forms: WaFormState[] } | { ok: false; why: string }> {
  if (await shut(f, true)) return { ok: false, why: HAND };
  if (await noForms(f, true)) return { ok: false, why: FIRST };
  if (!key) return { ok: false, why: "The Telnyx key isn’t in Lovable yet." };
  const call = caller(key, f);
  const got = await templates(call);
  if (!got.ok) return got;
  const accts = await call(`/whatsapp/business_accounts?page[size]=50`);
  if (accts.status >= 400) return { ok: false, why: why(accts, "Reading the WhatsApp Business Account") };
  const acct = list(accts.json)[0];
  /* Meta's WABA ID first (waba_id); Telnyx's own id for it if Telnyx asks for that one */
  const ids = [String(acct?.waba_id || ""), String(acct?.id || "")].filter(Boolean);
  if (!ids.length) return { ok: false, why: "No WhatsApp Business Account in Telnyx yet. Do step 2 first." };
  const body = (w: (typeof WA_FORMS)[number]) => [{ type: "BODY", text: w.text, example: { body_text: [w.example] } }, ...(w.button ? [{ type: "BUTTONS", buttons: [{ type: "URL", text: w.button.text, url: w.button.url, example: [w.button.example] }] }] : [])];
  for (const w of WA_FORMS) {
    const have = got.list.find((x) => String(x?.name) === w.name && (!x?.language || String(x.language) === WA_LANG));
    if (have) {
      const words = String((Array.isArray(have.components) ? have.components : []).find((c: any) => String(c?.type).toUpperCase() === "BODY")?.text || "");
      if (stateOf(have) === "rejected" && words !== w.text && have.id) {
        const up = await call(`/whatsapp/message_templates/${encodeURIComponent(String(have.id))}`, { method: "PATCH", body: { components: body(w) } });
        if (up.status >= 400) return { ok: false, why: why(up, `Sending “${w.label}” again`) };
      }
      continue;
    }
    let made = await call(`/whatsapp/message_templates`, { method: "POST", body: { waba_id: ids[0], name: w.name, category: "UTILITY", language: WA_LANG, components: body(w) } });
    if (made.status >= 400 && ids[1] && /waba|business.?account|not.?found/i.test(JSON.stringify(made.json || ""))) {
      made = await call(`/whatsapp/message_templates`, { method: "POST", body: { waba_id: ids[1], name: w.name, category: "UTILITY", language: WA_LANG, components: body(w) } });
    }
    if (made.status >= 400) return { ok: false, why: why(made, `Sending “${w.label}”`) };
  }
  return formsNow(key, f);
}

/** one approved message, its blanks filled in, from the office's number */
export async function sendForm(to: string, formKey: string, params: string[], key = process.env["TELNYX_API_KEY"] || "", f: typeof fetch = fetch, /** what its button opens: the end of the page's address */ page?: string): Promise<WaSent> {
  if (await shut(f)) return { ok: false, why: HAND };
  if (await noForms(f)) return { ok: false, why: FIRST };
  if (!key) return { ok: false, why: "The Telnyx key isn’t in Lovable yet." };
  const w = formOf(formKey);
  if (!w) return { ok: false, why: "No such message." };
  const dest = e164(to);
  if (!dest) return { ok: false, why: "No WhatsApp number for them." };
  const blanks = (w.text.match(/\{\{\d+\}\}/g) || []).length;
  const vals = Array.from({ length: blanks }, (_, i) => blank(params[i] || "") || "-");
  if (w.button && !page) return { ok: false, why: "It has nothing to open." };
  const call = caller(key, f);
  const from = await fromNumber(call);
  if (!from) return { ok: false, why: "No WhatsApp number in Telnyx yet." };
  const r = await call("/messages/whatsapp", { method: "POST", body: { from: from.phone, to: dest, ...(from.profile ? { messaging_profile_id: from.profile } : {}), whatsapp_message: { type: "template", template: { name: w.name, language: { policy: "deterministic", code: WA_LANG }, components: [{ type: "body", parameters: vals.map((text) => ({ type: "text", text })) }, ...(w.button && page ? [{ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: page }] }] : [])] } } } });
  if (r.status >= 200 && r.status < 300) return { ok: true, id: String(r.json?.data?.id || ""), from: from.phone };
  const raw = JSON.stringify(r.json?.errors || r.json || "");
  if (/132001|template.*(does not exist|not found)|not approved|132015|paused/i.test(raw)) return { ok: false, why: `Meta hasn’t approved “${w.label}” yet.` };
  return { ok: false, why: await whyNot(call, r, from) };
}

/* ---------------- (Dec 29, 10:51, Jacob: "You don't see what's going on") what became of a message of ours ----------------
 * Taken by Telnyx isn't the same as on their phone. WhatsApp says the rest a moment later: sent, delivered, read, or that it
 * didn't go and why. It comes as a report to the same address the messages come to (whatsapp.server), or it's asked for here */
export type WaState = "sent" | "delivered" | "read" | "failed";
export type WaReport = { state: WaState; why?: string };
/** WhatsApp's reasons, by its own numbers, in plain words */
const REASONS: [RegExp, string][] = [
  [/131026/, "WhatsApp couldn’t deliver it. The number may not be on WhatsApp, or their WhatsApp is out of date."],
  [/131047|24.?hour|re-?engagement/i, "It’s been more than a day since they wrote to the office."],
  [/131049|131050|130472/, "WhatsApp held it back. It limits how many messages a person gets from companies. Try again tomorrow."],
  [/131042/, "WhatsApp says there’s a problem with how the account is paid. Check the balance in Telnyx."],
  [/131031|\b368\b/, "Meta has the company’s WhatsApp restricted. At Meta: All tools, Business Support Home, the WhatsApp account, Request review."],
  [/131021/, "It was sent to the office’s own number."],
  [/131037/, "WhatsApp hasn’t approved the company’s name yet."],
  [/133010/, "The office number isn’t connected to WhatsApp anymore. Connect it again in Settings."],
  [/132000|132001|132005|132007|132012|132015|132016/, "WhatsApp doesn’t take this approved message right now. Look at Approved messages in Settings."],
  [/130429|131048|131056/, "Too many messages at once. Try again in a few minutes."],
];
export function reasonOf(errors: any): string {
  const list1 = Array.isArray(errors) ? errors : errors ? [errors] : [], raw = JSON.stringify(list1);
  const known = REASONS.find(([k]) => k.test(raw));
  if (known) return known[1];
  const e = list1[0] || {}, t = String(e.detail || e.title || e.message || "").trim().slice(0, 160);
  return t ? `WhatsApp says: ${t}` : "WhatsApp didn’t say why.";
}
/** a report, or the message itself as Telnyx has it: how far it got. Nothing to say yet: null */
export function reportOf(type: string, p: any): WaReport | null {
  const to = Array.isArray(p?.to) ? p.to[0] : p?.to, st = String(to?.status || p?.status || "").toLowerCase();
  if (type === "message.failed" || /fail|undeliver|expired|reject/.test(st)) return { state: "failed", why: reasonOf(p?.errors?.length ? p.errors : to?.errors) };
  if (type === "message.read" || st === "read") return { state: "read" };
  if (type === "message.delivered" || st === "delivered") return { state: "delivered" };
  if (type === "message.sent" || st === "sent" || st === "delivery_unconfirmed") return { state: "sent" };
  return null;
}
/** (Dec 30) what WhatsApp itself calls one of ours: an answer to it comes with that name */
export async function waName(id: string, key = process.env["TELNYX_API_KEY"] || "", f: typeof fetch = fetch): Promise<string> {
  if (!key || !id) return "";
  const r = await caller(key, f)(`/messages/${encodeURIComponent(id)}`);
  return r.status < 300 ? /wamid\.[\w.=+/-]{6,200}/.exec(JSON.stringify(r.json || ""))?.[0] || "" : "";
}
/** asked for: Telnyx keeps a message ten days */
export async function askState(id: string, key = process.env["TELNYX_API_KEY"] || "", f: typeof fetch = fetch): Promise<WaReport | null> {
  if (!key || !/^[\w-]{8,80}$/.test(id)) return null;
  const r = await caller(key, f)(`/messages/${encodeURIComponent(id)}`);
  return r.status < 300 ? reportOf("", r.json?.data) : null;
}
