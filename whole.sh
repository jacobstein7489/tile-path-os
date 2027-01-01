#!/bin/bash
# whole.sh <checkout>: every check, in turn (about half an hour). Each one's own log: /tmp/r-<name>.log
app=${1:-/home/claude/wt-test}; cd "$(dirname "$0")"; export NODE_PATH=/home/claude/.npm-global/lib/node_modules
for c in unit whole mail mailin wateam told reads todos qbpo qbbill hisprice apart bills client hiswork estlog newyear; do echo "$c: $(APP=$app timeout 120 node checks/$c.mjs 2>&1 | tail -1)"; done
run() { local port=$1; shift; for c in "$@"; do ./run.sh $app $port "node checks/$c.cjs" > /tmp/r-$c.log 2>&1; echo "$c: $(grep -E '^[0-9]+ ok' /tmp/r-$c.log | tail -1)"; done; }
run 5311 mailui wateam-ui chat menu lists here quiet own pinned po poclear floors est david told-app trycut talk nopay hispage hisbill gcpage billqb hand &
run 5312 sheets logins sheet mat waset proj hudy wa-line who sendday david-there scope theirs fill tday jobtodo see-cutoff crewbill gc hiswork &
run 5313 newyear access hispages day pickday greenwins clips bill film fields walk norooms estread lens parts open qbpo forecast price see-apart twice estlog &
wait
echo ALL DONE
