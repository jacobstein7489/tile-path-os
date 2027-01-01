/* A builder's own page: the plain words and rules the app and the server share (lib/client.server, features/clientlink) */
/** "Private customer", "Client to confirm": a good many people under one name. There's no page for them all */
export const isMany = (name: string) => !name.trim() || /\bprivate\b.*\b(?:customers?|clients?|homeowners?)\b|^(?:private|homeowners?|customers?|residential|retail|various|misc\w*|walk.?ins?|cash(?: sales?)?)$|to confirm/i.test(name.trim());
/** who a project is for, by name: the builder; a private customer's: whoever the homeowner is. Not known: "the client" */
export function whoIs(job?: { client?: string; contacts?: { name: string; role?: string }[] }, client?: { name?: string }, mid?: boolean): string {
  const n = (client?.name || job?.client || "").trim();
  if (n && !isMany(n)) return n;
  return job?.contacts?.find((c) => c.name?.trim() && !/design|install|super|\bgc\b|builder|contractor|architect/i.test(c.role || ""))?.name.trim() || (mid ? "the client" : "The client");
}
/** what he's told with his link. asks: how much waits for his yes */
export const clientWords = (o: { first?: string; link: string; asks: number; one?: string }): string =>
  `Hi${o.first ? ` ${o.first}` : ""}, ${o.asks ? `${o.asks === 1 ? `${o.one || "something"} needs` : `${o.asks} things need`} your OK` : "here’s your page with Cobblestone"}. ${o.asks ? "It’s on your page, with how your projects are going and your invoices" : "How your projects are going, the videos, and your invoices. It’s always the same link"}: ${o.link}`;
