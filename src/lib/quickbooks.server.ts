/* QuickBooks Online, on the server only: the company's connection (kept in a table no browser can read), signing in
 * with Intuit, and every call to QuickBooks. Tokens never leave the server.
 *
 * Keys come from Lovable → More → Settings → Secrets: QUICKBOOKS_CLIENT_ID and QUICKBOOKS_CLIENT_SECRET (the
 * Production keys of the "Tile OS" app on developer.intuit.com). QUICKBOOKS_ENVIRONMENT=sandbox points it at a test
 * company instead. */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const TABLE = "tileos_quickbooks";
const AUTH_URL = "https://appcenter.intuit.com/connect/oauth2";
const TOKEN_URL = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
const REVOKE_URL = "https://developer.api.intuit.com/v2/oauth2/tokens/revoke";
const SCOPE = "com.intuit.quickbooks.accounting";
/** the API version every call asks for */
export const MINOR = "75";

export class QbError extends Error {
  why: string;
  /** Intuit's number for it: QuickBooks answered, and it's a no */
  code?: string;
  /** what it says, without the words that are on every refusal */
  said?: string;
  constructor(why: string, msg: string, o: { code?: string; said?: string } = {}) {
    super(msg);
    this.why = why;
    this.code = o.code;
    this.said = o.said;
  }
}

export const qbKeys = () => ({ id: (process.env["QUICKBOOKS_CLIENT_ID"] || "").trim(), secret: (process.env["QUICKBOOKS_CLIENT_SECRET"] || "").trim() });
export const qbConfigured = () => !!(qbKeys().id && qbKeys().secret);
export const qbEnv = (): "sandbox" | "production" => ((process.env["QUICKBOOKS_ENVIRONMENT"] || "").toLowerCase().startsWith("sand") ? "sandbox" : "production");
const apiBase = () => (qbEnv() === "sandbox" ? "https://sandbox-quickbooks.api.intuit.com" : "https://quickbooks.api.intuit.com");
/** where Intuit sends the admin back after he says yes — it has to be on the app's list in the Intuit app exactly */
export const redirectUri = (origin: string) => (process.env["QUICKBOOKS_REDIRECT_URI"] || "").trim() || `${origin.replace(/\/$/, "")}/api/quickbooks/callback`;

/* Intuit's discovery document says where to sign in, where to trade a code for tokens and where to hand a token back.
 * It's read once a day (Intuit's advice); the addresses above are used whenever it can't be read */
const DISCOVERY = {
  production: "https://developer.api.intuit.com/.well-known/openid_configuration",
  sandbox: "https://developer.api.intuit.com/.well-known/openid_sandbox_configuration",
};
export type Endpoints = { auth: string; token: string; revoke: string };
const KNOWN: Endpoints = { auth: AUTH_URL, token: TOKEN_URL, revoke: REVOKE_URL };
let found: { at: number; env: string; ep: Endpoints } | null = null;
/** an address from the document, only when it's Intuit's own (https, on intuit.com) */
export const intuitUrl = (v: unknown): string => {
  try {
    const u = new URL(String(v || ""));
    return u.protocol === "https:" && /(^|\.)intuit\.com$/i.test(u.hostname) ? u.toString() : "";
  } catch {
    return "";
  }
};
export async function endpoints(): Promise<Endpoints> {
  const env = qbEnv();
  if (found && found.env === env && Date.now() - found.at < 864e5) return found.ep;
  try {
    const res = await fetch(DISCOVERY[env], { headers: { Accept: "application/json" }, ...(typeof AbortSignal.timeout === "function" ? { signal: AbortSignal.timeout(5000) } : {}) });
    if (!res.ok) return KNOWN;
    const j: any = await res.json().catch(() => ({}));
    const auth = intuitUrl(j.authorization_endpoint);
    const token = intuitUrl(j.token_endpoint);
    if (!auth || !token) return KNOWN;
    found = { at: Date.now(), env, ep: { auth, token, revoke: intuitUrl(j.revocation_endpoint) || REVOKE_URL } };
    return found.ep;
  } catch {
    return KNOWN;
  }
}
/** Intuit's reference for one call (intuit_tid): written down with every failure, so Intuit can find that call */
const tidOf = (res: Response) => res.headers.get("intuit_tid") || "";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type Conn = {
  id: string;
  realm_id?: string | null;
  company?: string | null;
  access_token?: string | null;
  refresh_token?: string | null;
  access_expires?: string | null;
  refresh_expires?: string | null;
  env?: string | null;
  state?: string | null;
  state_expires?: string | null;
  origin?: string | null;
  connected_at?: string | null;
  connected_by?: string | null;
  updated_at?: string | null;
};
const table = () => (supabaseAdmin as any).from(TABLE);
export async function readConn(): Promise<Conn | null> {
  const { data, error } = await table().select("*").eq("id", "main").maybeSingle();
  if (error) throw new QbError(/does not exist|relation|schema cache/i.test(error.message || "") ? "notable" : "db", error.message || "Couldn’t read the connection");
  return data || null;
}
export async function writeConn(patch: Partial<Conn>) {
  const { error } = await table().upsert({ id: "main", ...patch, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) throw new QbError(/does not exist|relation|schema cache/i.test(error.message || "") ? "notable" : "db", error.message || "Couldn’t save the connection");
}
export async function dropConn() {
  await table().delete().eq("id", "main");
}

const basic = () => {
  const k = qbKeys();
  return "Basic " + btoa(`${k.id}:${k.secret}`);
};
async function tokenCall(body: Record<string, string>) {
  const res = await fetch((await endpoints()).token, {
    method: "POST",
    headers: { Authorization: basic(), "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams(body).toString(),
  });
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("QuickBooks sign-in call failed", res.status, j.error || "", `intuit_tid ${tidOf(res) || "none"}`);
    throw new QbError(j.error === "invalid_grant" ? "reconnect" : "auth", j.error_description || j.error || `Intuit said ${res.status}`);
  }
  return j as { access_token: string; refresh_token: string; expires_in: number; x_refresh_token_expires_in?: number };
}
const expiries = (j: { expires_in: number; x_refresh_token_expires_in?: number }) => {
  const now = Date.now();
  return {
    access_expires: new Date(now + Math.max(60, (j.expires_in || 3600) - 120) * 1000).toISOString(),
    refresh_expires: new Date(now + (j.x_refresh_token_expires_in || 100 * 86400) * 1000).toISOString(),
  };
};

/** a random one-time word that ties Intuit's answer to the admin who asked */
export function newState() {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/* (Dec 9) Only a QuickBooks admin can connect an app to the company. When the Tile OS admin isn't one, he sends a link
 * to whoever is: it works for two days, once, and needs no Tile OS sign-in — they sign in to QuickBooks with their own
 * login, pick the company, click Connect, and a page says it's done. Its one-time word starts with "l" */
export const LINK = "l";
export const LINK_MS = 2 * 86400_000;
export const isLink = (state: string) => state.startsWith(LINK);
/** the start of the link: this one-time word, still good (the one kept, not past its day) */
export const stateGood = (c: Pick<Conn, "state" | "state_expires"> | null, state: string) => !!state && !!c?.state && c.state === state && !!c.state_expires && Date.parse(c.state_expires) > Date.now();
const esc = (v: string) => v.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);
/** a small page of its own, for someone who isn't signed in to Tile OS (the one who opened the link) */
export function qbPage(title: string, text: string, status = 200, good = false) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Tile OS</title><meta name="robots" content="noindex">
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f6f3ee;font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1c1b18;padding:24px;box-sizing:border-box}main{max-width:26rem;width:100%;background:#fcfbf9;border:1px solid #e6e1d8;border-radius:20px;padding:32px 28px;box-sizing:border-box}i{display:flex;width:44px;height:44px;border-radius:50%;align-items:center;justify-content:center;font-style:normal;font-weight:700;font-size:20px;margin-bottom:16px;background:${good ? "#e5f3ea;color:#1f7a45" : "#f7ece4;color:#9a4b1d"}}h1{font-size:21px;line-height:1.3;margin:0 0 8px}p{margin:0;color:#57544c}small{display:block;margin-top:20px;color:#8b877d;font-size:13px}</style></head>
<body><main><i>${good ? "&#10003;" : "!"}</i><h1>${esc(title)}</h1><p>${esc(text)}</p><small>Cobblestone Tile OS</small></main></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
export async function authorizeUrl(origin: string, state: string) {
  const q = new URLSearchParams({ client_id: qbKeys().id, response_type: "code", scope: SCOPE, redirect_uri: redirectUri(origin), state });
  return `${(await endpoints()).auth}?${q.toString()}`;
}
/** Intuit said yes: trade its code for the company's tokens and keep them (with the company's name) */
export async function exchangeCode(origin: string, code: string, realmId: string) {
  const j = await tokenCall({ grant_type: "authorization_code", code, redirect_uri: redirectUri(origin) });
  await writeConn({ realm_id: realmId, access_token: j.access_token, refresh_token: j.refresh_token, ...expiries(j), env: qbEnv(), state: null, state_expires: null, connected_at: new Date().toISOString() });
  try {
    const info = await api("GET", `/companyinfo/${encodeURIComponent(realmId)}`);
    await writeConn({ company: info?.CompanyInfo?.CompanyName || info?.CompanyInfo?.LegalName || null });
  } catch {
    /* the name is only for the screen */
  }
}
async function fresh(): Promise<{ token: string; realm: string }> {
  const c = await readConn();
  if (!c?.refresh_token || !c.realm_id) throw new QbError("notconnected", "QuickBooks isn’t connected yet");
  if (c.access_token && c.access_expires && Date.parse(c.access_expires) > Date.now()) return { token: c.access_token, realm: c.realm_id };
  const j = await tokenCall({ grant_type: "refresh_token", refresh_token: c.refresh_token });
  /* Intuit can hand back a new refresh token — the newest one is the only one that works next time */
  await writeConn({ access_token: j.access_token, refresh_token: j.refresh_token || c.refresh_token, ...expiries(j) });
  return { token: j.access_token, realm: c.realm_id };
}

/** one call to QuickBooks' accounting API */
export async function api(method: "GET" | "POST", path: string, body?: unknown, o: { query?: Record<string, string>; pdf?: boolean; contentType?: string } = {}): Promise<any> {
  const { token, realm } = await fresh();
  const q = new URLSearchParams({ minorversion: MINOR, ...(o.query || {}) });
  const url = `${apiBase()}/v3/company/${encodeURIComponent(realm)}${path}?${q.toString()}`;
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, Accept: o.pdf ? "application/pdf" : "application/json" };
  if (body !== undefined) headers["Content-Type"] = o.contentType || "application/json";
  const init = { method, headers, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) };
  let res = await fetch(url, init);
  /* too many calls at once (QuickBooks did nothing with it), or a hiccup on a read: wait a moment and ask again, twice
   * at most. A change that failed on QuickBooks' side isn't sent again: it may have gone in */
  for (let again = 1; again <= 2 && (res.status === 429 || (method === "GET" && res.status >= 500)); again++) {
    const said = Number(res.headers.get("retry-after") || "");
    await sleep(said > 0 ? Math.min(said, 10) * 1000 : again * 1500);
    res = await fetch(url, init);
  }
  const failed = (what: string) => console.error("QuickBooks call failed", method, path, res.status, what, `intuit_tid ${tidOf(res) || "none"}`);
  if (res.status === 401) {
    failed("not signed in");
    throw new QbError("reconnect", "QuickBooks needs you to connect it again (Settings → Connections)");
  }
  if (o.pdf) {
    if (!res.ok) {
      failed("pdf");
      throw new QbError("api", `QuickBooks said ${res.status}`);
    }
    return new Uint8Array(await res.arrayBuffer());
  }
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok || j.Fault) {
    const e = j.Fault?.Error?.[0];
    failed(e ? `${e.code || ""} ${e.Message || ""}`.trim() : "");
    const said = String(e?.Detail || "").replace(/^\s*(Business )?Validation Error:\s*/i, "").trim() || String(e?.Message || "");
    throw new QbError(e?.code === "5010" ? "stale" : "api", e ? `${e.Message || "QuickBooks said no"}${e.Detail ? ` · ${e.Detail}` : ""}` : `QuickBooks said ${res.status}`, e ? { code: String(e.code || "?"), said } : {});
  }
  return j;
}
/** QuickBooks' own query words: SELECT * FROM Customer WHERE DisplayName = '…' */
export async function query(sql: string): Promise<any> {
  return (await api("GET", "/query", undefined, { query: { query: sql } })).QueryResponse || {};
}
export const quote = (v: string) => `'${String(v).replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

export async function revoke() {
  const c = await readConn().catch(() => null);
  if (!c?.refresh_token) return;
  await fetch((await endpoints()).revoke, { method: "POST", headers: { Authorization: basic(), "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ token: c.refresh_token }) }).catch(() => null);
}

/** bytes → base64, in pieces (a big PDF in one go overflows the call stack) */
export function toBase64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
