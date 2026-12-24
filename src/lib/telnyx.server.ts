/* (Dec 23, Jacob: "And let's do WhatsApp. Let's text it.") Connect, from Settings → WhatsApp: with the company's Telnyx
 * key, Tile OS does the Telnyx side by itself — a messaging profile named "Tile OS" whose webhook is Tile OS's address,
 * every WhatsApp number on the account linked to it (so its messages come here), and each WhatsApp Business Account
 * told the same address (a number still on the phone's WhatsApp Business app sends its events that way). Nothing to
 * paste in Telnyx. Telnyx's API: /v2/messaging_profiles, /v2/whatsapp/phone_numbers (…/{number}/profile: profile_id,
 * "Messaging profile ID for inbound messages"), /v2/whatsapp/business_accounts/{id}/settings. */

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

export async function connectTelnyx(hook: string, key = process.env["TELNYX_API_KEY"] || "", f: typeof fetch = fetch): Promise<WaConnect> {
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
export type WaSent = { ok: true; id: string } | { ok: false; why: string; window?: boolean };

let officeNumber: string | undefined;
/** the office's WhatsApp number on Telnyx (the first one) */
async function fromNumber(call: Call): Promise<string | undefined> {
  if (officeNumber) return officeNumber;
  const r = await call("/whatsapp/phone_numbers?page[size]=50");
  const n = list(r.json).map((x) => String(x.phone_number || x.phone || "")).find(Boolean);
  if (n) officeNumber = n;
  return n;
}
const e164 = (p: string) => { const d = p.replace(/\D/g, ""); return d.length === 10 ? `+1${d}` : d.length >= 11 ? `+${d}` : ""; };

export async function sendWhatsApp(to: string, text: string, key = process.env["TELNYX_API_KEY"] || "", f: typeof fetch = fetch): Promise<WaSent> {
  if (!key) return { ok: false, why: "The Telnyx key isn’t in Lovable yet." };
  const dest = e164(to);
  const body = text.trim().slice(0, 4000);
  if (!dest) return { ok: false, why: "No WhatsApp number for them." };
  if (!body) return { ok: false, why: "Nothing to send." };
  const call = caller(key, f);
  const from = await fromNumber(call);
  if (!from) return { ok: false, why: "No WhatsApp number in Telnyx yet." };
  const r = await call("/messages/whatsapp", { method: "POST", body: { from, to: dest, type: "WHATSAPP", whatsapp_message: { type: "text", text: { body, preview_url: false } } } });
  if (r.status >= 200 && r.status < 300) return { ok: true, id: String(r.json?.data?.id || "") };
  const raw = JSON.stringify(r.json?.errors || r.json || "");
  /* Meta's "more than 24 hours" (131047) or Telnyx's word for it */
  if (/131047|24.?hour|re-?engagement|customer service window|outside.*window/i.test(raw)) return { ok: false, window: true, why: "It’s been more than a day since they wrote to the office, so WhatsApp needs an approved message to write first." };
  return { ok: false, why: why(r, "Sending") };
}
