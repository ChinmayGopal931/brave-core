#!/bin/bash
# link.sh <minutes> <target>: builds one program, mostly from the cache.
set -eo pipefail
cd "$(dirname "$0")"; . ./env.sh; export CCACHE_MAXSIZE=40G; cd /work/src
N=$(cat /work/logs/ninja-path); date
( while sleep 300; do date; tail -c 300 /work/logs/link.log | tr '\r' '\n' | tail -1 | cut -c1-160; ccache -s | grep -iE "hits|misses" | head -2; done ) & W=$!
rc=0; timeout $(( $1 * 60 )) $N -C out/Component $2 > /work/logs/link.log 2>&1 || rc=$?
kill $W 2>/dev/null || true
grep -m20 -A8 -E "FAILED|error:" /work/logs/link.log || true; tail -2 /work/logs/link.log | cut -c1-300; date; ccache -s; ls -la out/Component/$2; exit $rc
