/* Every minute the database asks here what's due, and the server sends it to each person's phones (lib/remind.server).
 * Asking twice changes nothing: each thing goes once. */
import { createFileRoute } from "@tanstack/react-router";

const run = async () => {
  const { remindNow, crewMorningMail } = await import("@/lib/remind.server");
  /* (Dec 16) the phones first: what's due right now never waits on the morning's crew list email */
  let res: Record<string, unknown>;
  let failed = false;
  try {
    res = await remindNow();
  } catch (e) {
    console.error("remind failed", e);
    res = { ok: false, why: String((e as Error)?.message || e).slice(0, 200) };
    failed = true;
  }
  /* last night's crew list again at 7 AM, by itself — whether or not anyone has the app on a phone */
  const crewMail = await crewMorningMail().catch((e) => ({ sent: false, why: String((e as Error)?.message || e).slice(0, 200) }));
  /* (Dec 27) the day's updates, by themselves in the evening (lib/daymail) */
  const { dayMailNow } = await import("@/lib/daymail.server");
  const dayMail = await dayMailNow().catch((e) => { console.error("day mail", e); return { sent: false, why: String((e as Error)?.message || e).slice(0, 200) }; });
  /* (Dec 24) WhatsApp's automatic messages, each one only if it's turned on (lib/waauto) */
  const { waAutoNow } = await import("@/lib/waauto.server");
  const whatsapp = await waAutoNow().catch((e) => ({ sent: 0, why: String((e as Error)?.message || e).slice(0, 200) }));
  /* (Dec 26) the photos and videos that came on WhatsApp: kept, and put in their project (lib/wamedia) */
  const { waFilesNow } = await import("@/lib/wamedia.server");
  const waFiles = await waFilesNow().catch((e) => { console.error("whatsapp files", e); return { kept: 0, why: String((e as Error)?.message || e).slice(0, 200) }; });
  return Response.json({ ...res, crewMail, dayMail, whatsapp, waFiles }, failed ? { status: 500 } : undefined);
};

export const Route = createFileRoute("/api/remind")({
  server: {
    handlers: {
      GET: run,
      POST: run,
    },
  },
});
