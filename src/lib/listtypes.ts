/* (Dec 8) An installer's list as it was sent him on WhatsApp — what his page (/l/<link>) shows: each job, and on it
 * what's still to install, his touch-ups (each one ticked on the page as he finishes it) and his to-dos. Shared by the
 * app (it sends it with the link) and the server (it keeps it and draws the page) */
export type SentLine = { kind: "room" | "touch" | "todo"; what: string; where?: string; /** "today", "by Sun", "was due Dec 3" */ when?: string; late?: boolean; /** a touch-up's id */ punch?: string };
export type SentJob = { jobId: string; name: string; address?: string; finish?: string; lines: SentLine[] };
export type SentList = { name: string; jobs: SentJob[] };

const str = (x: unknown, n = 300) => String(x ?? "").slice(0, n);
/** what came in, made safe to keep: only these fields, not too long, not too many */
export function cleanSentList(x: unknown): SentList | undefined {
  const o = x as { name?: unknown; jobs?: unknown } | null;
  if (!o || !Array.isArray(o.jobs)) return undefined;
  return {
    name: str(o.name, 60),
    jobs: o.jobs.slice(0, 60).map((j: any) => ({
      jobId: str(j?.jobId, 80),
      name: str(j?.name, 140),
      ...(j?.address ? { address: str(j.address, 200) } : {}),
      ...(j?.finish ? { finish: str(j.finish, 24) } : {}),
      lines: (Array.isArray(j?.lines) ? j.lines : []).slice(0, 150).map((l: any) => ({
        kind: l?.kind === "room" || l?.kind === "touch" ? l.kind : "todo",
        what: str(l?.what),
        ...(l?.where ? { where: str(l.where, 140) } : {}),
        ...(l?.when ? { when: str(l.when, 30) } : {}),
        ...(l?.late ? { late: true } : {}),
        ...(l?.punch && /^[\w.:-]{1,80}$/.test(String(l.punch)) ? { punch: String(l.punch) } : {}),
      })),
    })),
  };
}
