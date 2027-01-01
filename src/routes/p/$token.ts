/* (Dec 25) An installer's PO — the page his WhatsApp or email link opens (lib/po.server): the work, his pay, Accept, or
 * no with why. No sign-in: the link is the key. (Dec 26) "c." in front: a PO to look over before it goes; "a.": can you do
 * this job (lib/pocheck.server) */
import { createFileRoute } from "@tanstack/react-router";

const tokenOf = (request: Request) => decodeURIComponent(new URL(request.url).pathname.split("/").filter(Boolean).pop() || "");

export const Route = createFileRoute("/p/$token")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const token = tokenOf(request), u = new URL(request.url).searchParams;
        /* (Dec 28) asked before a link goes out: these pages are on the published site (lib/po pagesLive) */
        if (token === "ready") { const { PAGES } = await import("@/lib/poline"); return new Response(PAGES, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } }); }
        /* (Dec 29) opened by a person, not by WhatsApp drawing the link's little picture: the PO says when */
        const q = { changed: u.has("changed"), failed: u.has("failed"), look: Number(u.get("look")) || 0, pdf: u.has("pdf"), person: !/bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|skype|google|bing|curl|headless/i.test(request.headers.get("user-agent") || "bot") };
        /* (Dec 31) "b." in front: his bills, for every PO he has (lib/bill.server) */
        if (token.startsWith("b.")) { const { billsPage } = await import("@/lib/bill.server"); return billsPage(token, { edit: u.has("edit"), changed: q.changed, failed: q.failed, none: u.has("none") }); }
        /* (Dec 31) "g.": a builder's own page; "h.": one project's (lib/client.server) */
        if (/^[gh]\./.test(token)) { const { clientPage } = await import("@/lib/client.server"); return clientPage(token, { said: u.get("said") || undefined, changed: q.changed, failed: q.failed, est: u.get("est") || undefined }); }
        if (/^[ac]\./.test(token)) { const { openedPage } = await import("@/lib/pocheck.server"); return openedPage(token, q); }
        const { poPage } = await import("@/lib/po.server");
        return poPage(token, q);
      },
      POST: async ({ request }) => {
        let form: FormData | null = null;
        try { form = await request.formData(); } catch { /* not a form */ }
        const v = (k: string) => String(form?.get(k) || "");
        const token = tokenOf(request);
        if (token.startsWith("b.")) {
          const list = (k: string) => (form?.getAll(k) || []).map(String), much: Record<string, string> = {};
          form?.forEach((x, k) => { if (k.startsWith("much:")) much[k.slice(5)] = String(x); });
          const { billsAnswer } = await import("@/lib/bill.server");
          return billsAnswer(token, { v: v("v"), on: list("on"), much, xw: list("xw"), xa: list("xa"), xj: list("xj"), note: v("note") });
        }
        if (/^[gh]\./.test(token)) { const { clientAnswer } = await import("@/lib/client.server"); return clientAnswer(token, { do: v("do"), k: v("k"), id: v("id"), v: v("v"), by: v("by"), why: v("why") }); }
        if (/^[ac]\./.test(token)) {
          const all = (k: string) => (form?.has(k) ? form.getAll(k).map(String) : undefined);
          const { openedAnswer } = await import("@/lib/pocheck.server");
          return openedAnswer(token, { do: v("do"), v: v("v"), note: v("note"), reason: v("reason"), k: all("k"), item: all("item"), qty: all("qty"), rate: all("rate"), pay: all("pay") });
        }
        const { poAnswer } = await import("@/lib/po.server");
        return poAnswer(token, { answer: v("answer"), rev: v("rev"), reason: v("reason"), note: v("note") });
      },
    },
  },
});
