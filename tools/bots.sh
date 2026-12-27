#!/bin/sh
# All three skills in parallel: tools/bots.sh --runs 2 --seed 1 ...
cd "$(dirname "$0")/.." && T=$(mktemp -d)
for s in rift kin moon; do node tools/bot.mjs --skill $s "$@" > $T/$s & done; wait; cat $T/rift $T/kin $T/moon; rm -r $T
