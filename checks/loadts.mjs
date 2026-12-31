/* the app's own code, loaded by itself (no screen, no database): used by the checks that have none. APP says which checkout */
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs'; import { pathToFileURL } from 'node:url'
const APP = process.env.APP || '/home/claude/tile-path-os', req = createRequire(APP + '/package.json'), esbuild = req('esbuild')
/** fresh: another copy of it, that remembers nothing */
export async function load(entry, fresh = '') {
  const out = `/tmp/loadts-${path.basename(entry).replace(/\W/g, '')}-${process.pid}.mjs`
  await esbuild.build({ entryPoints: [path.join(APP, 'src', entry)], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}', __BUILT__: '""' }, jsx: 'automatic', loader: { '.svg': 'text', '.png': 'dataurl' }, nodePaths: [APP + '/node_modules'],
    plugins: [{ name: 'app', setup(b) { b.onResolve({ filter: /^@\/integrations\/supabase\/client(\.server)?$/ }, () => ({ path: 'db', namespace: 'stub' })); b.onResolve({ filter: /^@tanstack\/react-start/ }, () => ({ path: 'start', namespace: 'stub' }))
      b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: a.path === 'db' ? 'export const supabaseAdmin = globalThis.__db; export const supabase = globalThis.__db' : 'const f = () => { const o = () => {}; o.middleware = () => o; o.validator = () => o; o.inputValidator = () => o; o.handler = () => o; return o }; export const createServerFn = f, createMiddleware = () => { const m = { server: () => m, client: () => m, middleware: () => m }; return m }, getRequest = () => null', loader: 'js' }))
      b.onResolve({ filter: /^@\// }, (a) => { const p = path.join(APP, 'src', a.path.slice(2)); for (const e of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) if (fs.existsSync(p + e) && fs.statSync(p + e).isFile()) return { path: p + e } }) } }],
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } })
  const m = await import(pathToFileURL(out).href + (fresh ? `?${fresh}` : '')); fs.unlinkSync(out); return m
}
