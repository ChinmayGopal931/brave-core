#!/bin/bash
# link.sh <minutes> <target>: builds one program, mostly from the cache. Keeps going after an error so that all errors show at once.
set -eo pipefail
cd "$(dirname "$0")"; . ./env.sh; export CCACHE_MAXSIZE=40G; cd /work/src
N=$(cat /work/logs/ninja-path); L=/work/logs/link-$2.log; date
( while sleep 300; do echo "$(date +%H:%M:%S) $(tail -c 400 $L | tr '\r' '\n' | tail -1 | cut -c1-130) $(ccache -s | grep -iE 'hits|misses' | head -2 | tr -s ' ' | tr '\n' ' ')"; done ) & W=$!
rc=0; timeout $(( $1 * 60 )) $N -C out/Component -k 0 $2 > $L 2>&1 || rc=$?
kill $W 2>/dev/null || true
echo "failed: $(grep -c '^FAILED' $L || true)"; grep "^FAILED" $L | head -60 || true; grep -h -A4 "error:" $L | cut -c1-300 | head -120 || true; tail -2 $L | cut -c1-300; date; ccache -s | head -8; ls -la out/Component/$2; exit $rc
