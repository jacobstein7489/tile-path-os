#!/bin/bash
# suite.sh <checkout> <logdir>: every check, four at a time, each group on its own port
A=$1; L=$2; mkdir -p "$L"; cd "$(dirname "$0")"
grp() { local port=$1; shift; for c in "$@"; do ./run.sh "$A" "$port" "node checks/$c.cjs" > "$L/$c.log" 2>&1; echo "$c: $(grep -E '^[0-9]+ ok' "$L/$c.log" | tail -1)" >> "$L/_all.txt"; done; }
: > "$L/_all.txt"
grp 5311 po wa-line pinned david sendday & grp 5312 david-there quiet lists menu day own & grp 5313 theirs logins hudy bill mat est pickday norooms & grp 5314 estread film walk proj clips fill &
wait; APP=$A node checks/unit.mjs > "$L/unit.log" 2>&1; echo "unit: $(tail -1 "$L/unit.log")" >> "$L/_all.txt"; echo finished >> "$L/_all.txt"
