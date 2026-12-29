/* files nothing in the app opens: node orphans.cjs <app> (from the routes and the server's own files) */
const app = process.argv[2], path = require('path'), fs = require('fs'), cp = require('child_process'), ts = require(path.join(app, 'node_modules/typescript'))
const all = cp.execSync('git ls-files src', { cwd: app }).toString().trim().split('\n').filter((f) => /\.(ts|tsx|css|js|mjs)$/.test(f) && fs.existsSync(path.join(app, f)))
const have = new Set(all), res = (from, sp) => { let b = sp.startsWith('@/') ? 'src/' + sp.slice(2) : sp.startsWith('.') ? path.join(path.dirname(from), sp) : null; if (!b) return null; b = b.replace(/\?.*$/, ''); for (const e of ['', '.ts', '.tsx', '/index.ts', '/index.tsx', '.js']) if (have.has(b + e)) return b + e; return null }
const deps = (f) => { const t = fs.readFileSync(path.join(app, f), 'utf8'), o = []; for (const m of t.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) { const r = res(f, m[1]); if (r) o.push(r) } return o }
const seen = new Set(), q = all.filter((f) => /^src\/(routes|server|start|router|client|styles|entry|ssr|routeTree)/.test(f) || !/^src\/tileos\//.test(f))
while (q.length) { const f = q.pop(); if (seen.has(f)) continue; seen.add(f); q.push(...deps(f)) }
console.log(all.filter((f) => !seen.has(f)).map((f) => f + ' ' + fs.readFileSync(path.join(app, f), 'utf8').split('\n').length).join('\n') || 'none')
