/* the built app's own server, asked for the pages a PO's link opens */
import { register } from 'node:module'; import { pathToFileURL } from 'node:url'
const APP = process.env.APP || '/home/claude/tile-path-os'
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s.startsWith('cloudflare:')) return { url: 'data:text/javascript,export const env = {}; export class DurableObject {}; export class WorkerEntrypoint {}; export default {}', shortCircuit: true }; return n(s, c) }`))
process.env.LIST_LINK_SECRET ||= 'made-up'
const mod = await import(pathToFileURL(APP + '/.output/server/index.mjs').href)
const ask = async (path) => { const r = await mod.default.fetch(new Request('https://cobblestone.lovable.app' + path), { ASSETS: { fetch: async () => new Response('', { status: 404 }) } }, { waitUntil() {}, passThroughOnException() {} }); return [path, r.status, r.headers.get('content-type'), (await r.text()).replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/\s+/g, ' ').slice(0, 260)] }
for (const p of ['/p/ready', '/p/test', '/p/c.PO-1.aaaaaaaaaaaaaaaaaaaaaaaa', '/p/b.philip.aaaaaaaaaaaaaaaaaaaaaaaa', '/p/g.acme.aaaaaaaaaaaaaaaaaaaaaaaa', '/p/h.j1.aaaaaaaaaaaaaaaaaaaaaaaa', '/l/philip.aaaaaaaaaaaaaaaaaaaaaaaa', '/v/j1.2026-12-30.aaaaaaaaaaaaaaaaaaaaaaaa']) console.log(JSON.stringify(await ask(p)))
process.exit(0)
