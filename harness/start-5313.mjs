import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'
const { createServer } = await import(pathToFileURL(createRequire('/home/claude/wt-test/package.json').resolve('vite')).href)
const c = (await import('./vite.mjs')).default; const s = await createServer(c); await s.listen(); console.log('up')
