#!/bin/bash
# run.sh <checkout> <port> "<command>": the app's screens from that checkout on the port, then the command (PORT and APP set)
H="$(cd "$(dirname "$0")" && pwd)"; export APP=$1 PORT=$2 VITE_CACHE=/tmp/vite-$2
cat > "$H/harness/start-$2.mjs" <<JS
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'
const { createServer } = await import(pathToFileURL(createRequire('$1/package.json').resolve('vite')).href)
const c = (await import('./vite.mjs')).default; const s = await createServer(c); await s.listen(); console.log('up')
JS
node "$H/harness/start-$2.mjs" > "/tmp/vite-$2.log" 2>&1 & V=$!
trap 'kill $V 2>/dev/null; rm -f "$H/harness/start-$2.mjs"' EXIT
for i in $(seq 1 60); do curl -s -o /dev/null --max-time 2 --noproxy 127.0.0.1 "http://127.0.0.1:$2/" && break; sleep 1; done
cd "$H"; export NODE_PATH=/home/claude/.npm-global/lib/node_modules; bash -c "$3"
