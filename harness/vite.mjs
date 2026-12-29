import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import path from 'node:path'
const APP = process.env.APP, HERE = path.dirname(fileURLToPath(import.meta.url)), req = createRequire(path.join(APP, 'package.json'))
const load = async (n) => (await import(pathToFileURL(req.resolve(n)).href)).default
const react = await load('@vitejs/plugin-react'), tailwind = await load('@tailwindcss/vite')
const stub = (f) => path.join(HERE, 'stubs', f)
/* every package the app's screens use, made ready at once (found by reading the imports), so nothing reloads half way */
import fs from 'node:fs'
const seen = new Set(['react', 'react-dom', 'react-dom/client', 'react/jsx-dev-runtime', 'react/jsx-runtime'])
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const f = path.join(d, e.name); if (e.isDirectory()) return walk(f); if (!/\.(ts|tsx)$/.test(f) || /\.server\.ts$/.test(f)) return; for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'".@/][^'"]*|@(?!\/)[^'"]+)['"]/g)) if (!/^(node:|virtual:|cloudflare:|@tanstack\/|@supabase|@lovable)/.test(m[1]) && !m[1].includes('?')) seen.add(m[1]) })
walk(path.join(APP, 'src/tileos')); walk(path.join(APP, 'src/lib'))
const have = [...seen].filter((n) => { try { req.resolve(n); return true } catch { return fs.existsSync(path.join(APP, 'node_modules', n.split('/').slice(0, n[0] === '@' ? 2 : 1).join('/'))) } })
export default {
  root: HERE, configFile: false, publicDir: path.join(APP, 'public'), cacheDir: process.env.VITE_CACHE || '/tmp/vite-checks', clearScreen: false, logLevel: 'warn',
  plugins: [react(), tailwind()],
  define: { __BUILT__: JSON.stringify(new Date().toISOString()) },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: [
      { find: '@/integrations/supabase/client.server', replacement: stub('supabase.ts') }, { find: '@/integrations/supabase/client', replacement: stub('supabase.ts') },
      { find: '@/integrations/supabase/auth-middleware', replacement: stub('supabase.ts') }, { find: '@/integrations/lovable', replacement: stub('supabase.ts') },
      { find: '@tanstack/react-start/server', replacement: stub('startserver.ts') }, { find: '@tanstack/react-start', replacement: stub('start.ts') },
      { find: /^@\//, replacement: path.join(APP, 'src') + '/' },
      { find: /^react$/, replacement: path.join(APP, 'node_modules/react') }, { find: /^react-dom\/client$/, replacement: path.join(APP, 'node_modules/react-dom/client') },
    ],
  },
  server: { host: '127.0.0.1', port: Number(process.env.PORT || 5199), strictPort: true, fs: { strict: false }, hmr: false },
  optimizeDeps: { entries: [], include: have },
}
