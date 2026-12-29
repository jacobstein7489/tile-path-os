/* Every minute the database asks here what's due, and the server sends it to each person's phones (lib/remind.server).
 * Asking twice changes nothing: each thing goes once. */
import { createFileRoute } from "@tanstack/react-router";

const run = async () => {
  const { remindNow, crewMorningMail } = await import("@/lib/remind.server");
  /* (Dec 27) what just came on WhatsApp goes to the one it's for (lib/wasort), before the phones are told: only his rings.
     Never more than a few seconds */
  /* (Dec 29) and into its job's chat (lib/waplace): placed when it came; here, one whose job only shows now, and the one question */
  const { waPlaceNow } = await import("@/lib/waplace.server");
  const waPlace = await Promise.race([waPlaceNow().catch((e) => { console.error("whatsapp: which job", e); return { placed: 0, asked: 0 }; }), new Promise<{ placed: number; asked: number }>((r) => setTimeout(() => r({ placed: 0, asked: 0 }), 10_000))]);
  const { waSortNow } = await import("@/lib/wasort.server");
  const waSort = await Promise.race([waSortNow().catch((e) => { console.error("whatsapp: who it's for", e); return { sorted: 0 }; }), new Promise<{ sorted: number }>((r) => setTimeout(() => r({ sorted: 0 }), 12_000))]);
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
  return Response.json({ ...res, crewMail, dayMail, whatsapp, waPlace, waSort, waFiles }, failed ? { status: 500 } : undefined);
};

export const Route = createFileRoute("/api/remind")({
  server: {
    handlers: {
      GET: run,
      POST: run,
    },
  },
});
