/* (Dec 9) A site visit as it was sent to the job's people: the job, the day, where every room is, and what it's waiting
 * for. Its videos and photos are the visit's own (that day's), found when the page is opened. */
export type VisitRoom = { name: string; /** Prep · Install · Grout · Done — or Not started */ stage: string }
export type VisitSnap = { job: string; address?: string; /** "Dec 10": the day's files are kept under it */ dayLabel: string; /** "Wednesday, December 10" */ dayWords: string; rooms: VisitRoom[]; /** waiting for a piece: "Master bath · the niche shelf" */ waiting: string[]; by?: string }

const str = (x: unknown, n: number) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, n);
/** only what a visit page shows, in sizes it can (it comes from the app: nothing else is kept) */
export function cleanVisit(x: any): VisitSnap | undefined {
  if (!x || typeof x !== "object") return undefined;
  const job = str(x.job, 120);
  const dayLabel = str(x.dayLabel, 20);
  if (!job || !/^[A-Z][a-z]{2} \d{1,2}$/.test(dayLabel)) return undefined;
  return {
    job,
    ...(x.address ? { address: str(x.address, 200) } : {}),
    dayLabel,
    dayWords: str(x.dayWords, 60) || dayLabel,
    rooms: (Array.isArray(x.rooms) ? x.rooms : []).slice(0, 80).map((r: any) => ({ name: str(r?.name, 80), stage: str(r?.stage, 20) })).filter((r: VisitRoom) => r.name),
    waiting: (Array.isArray(x.waiting) ? x.waiting : []).slice(0, 30).map((w: any) => str(w, 160)).filter(Boolean),
    ...(x.by ? { by: str(x.by, 60) } : {}),
  };
}
