/* Every minute the database asks here what's due, and the server sends it to each person's phones (lib/remind.server).
 * Asking twice changes nothing: each thing goes once. */
import { createFileRoute } from "@tanstack/react-router";

const run = async () => {
  const { remindNow, crewMorningMail } = await import("@/lib/remind.server");
  /* (Dec 30) the emails about jobs, from the mailboxes that are switched on (lib/mailin): next to the rest, nothing waits for it */
  const mailTurn = import("@/lib/mailin.server").then((x) => x.mailInNow()).catch((e) => { console.error("mail in", e); return { boxes: 0, on: 0, kept: 0 }; });
  /* (Dec 27) what just came on WhatsApp goes to the one it's for (lib/wasort), before the phones are told: only his rings.
     Never more than a few seconds */
  /* (Dec 29) and into its job's chat (lib/waplace): placed when it came; here, one whose job only shows now, and the one question */
  const { waPlaceNow } = await import("@/lib/waplace.server");
  const waPlace = await Promise.race([waPlaceNow().catch((e) => { console.error("whatsapp: which job", e); return { placed: 0, asked: 0 }; }), new Promise<{ placed: number; asked: number }>((r) => setTimeout(() => r({ placed: 0, asked: 0 }), 10_000))]);
  const { waSortNow } = await import("@/lib/wasort.server");
  const waSort = await Promise.race([waSortNow().catch((e) => { console.error("whatsapp: who it's for", e); return { sorted: 0 }; }), new Promise<{ sorted: number }>((r) => setTimeout(() => r({ sorted: 0 }), 12_000))]);
  /* (Dec 31, 8:03, Jacob: "the system should do things on their own") and what they ask for: to-dos, whether or not anyone has Tile OS open
     (lib/watodo). Next to the rest: the phones don't wait for it */
  const todoTurn = import("@/lib/watodo.server").then((x) => x.waTodoNow()).catch((e) => { console.error("whatsapp: the to-dos", e); return { made: 0, closed: 0, left: 0 }; });
  /* (Dec 30) what's written on a job, to whoever of us gets it on his own WhatsApp (lib/wateam): before the phones, so his doesn't ring
     for it too. Nobody switched on: nothing */
  const { waTeamNow } = await import("@/lib/wateam.server");
  const waTeam = await Promise.race([waTeamNow().catch((e) => { console.error("whatsapp: to our own", e); return { sent: 0 }; }), new Promise<{ sent: number }>((r) => setTimeout(() => r({ sent: 0 }), 8_000))]);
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
  /* (it stops by itself after nine seconds) */
  const mail = await Promise.race([mailTurn, new Promise<{ boxes: number; on: number; kept: number }>((r) => setTimeout(() => r({ boxes: 0, on: 0, kept: 0 }), 14_000))]);
  const waTodo = await Promise.race([todoTurn, new Promise<{ made: number; closed: number; left: number }>((r) => setTimeout(() => r({ made: 0, closed: 0, left: 1 }), 12_000))]);
  return Response.json({ ...res, crewMail, dayMail, whatsapp, waPlace, waSort, waTodo, waTeam, waFiles, mail }, failed ? { status: 500 } : undefined);
};

export const Route = createFileRoute("/api/remind")({
  server: {
    handlers: {
      GET: run,
      POST: run,
    },
  },
});
