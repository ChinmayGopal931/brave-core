#!/bin/bash
# fill.sh <part> <parts> <minutes>: compiles this machine's share of all files. What is in the cache already takes no time.
set -eo pipefail
cd "$(dirname "$0")"; . ./env.sh; export CCACHE_MAXSIZE=40G; cd /work/src
N=$(cat /work/logs/ninja-path); end=$(( $(date +%s) + $3*60 )); date
echo "== generated code"
grep -E '^([^/]+/)?gen/.*\.(h|hh|hpp|inc|cc|cpp|c|inl|def)$' /work/logs/inputs.txt | sort -u > /work/logs/gen-files.txt; wc -l /work/logs/gen-files.txt
timeout $(( $3 * 45 )) $N -C out/Component -k 0 $(cat /work/logs/gen-files.txt) > /work/logs/gen-files.log 2>&1 || grep -m40 -A6 -E "FAILED|error:" /work/logs/gen-files.log | cut -c1-400 || true
tail -2 /work/logs/gen-files.log | cut -c1-200; date; ccache -s | grep -iE "hits|misses" | head -2
# The order-only inputs of a compile step pull in most of the browser. All generated code is there now, so drop them.
find out/Component -name '*.ninja' -print0 | xargs -0 -P4 -n200 sed -i -E '/^build [^:]*\.o: /s/ \|\| .*$//'
python3 - "$1" "$2" > /work/logs/mine.txt <<'PY'
import sys
i,n=int(sys.argv[1]),int(sys.argv[2]); print('\n'.join([l.strip() for l in open('/work/logs/objs.txt')][i::n]))
PY
wc -l /work/logs/mine.txt; rm -f /work/logs/part.*; split -l 400 /work/logs/mine.txt /work/logs/part.; : > /work/logs/fill.log
for p in /work/logs/part.*; do
  left=$(( end - $(date +%s) )); [ $left -lt 60 ] && { echo "out of time before $p"; break; }
  timeout "$left" $N -C out/Component -k 0 $(cat "$p") > /work/logs/build.log 2>&1 || true
  cat /work/logs/build.log >> /work/logs/fill.log; echo "$(date +%H:%M:%S) $(basename "$p") $(tail -1 /work/logs/build.log | cut -c1-120) $(ccache -s | grep -iE 'hits|misses' | head -2 | tr -s ' ' | tr '\n' ' ')"
done
echo "failed: $(grep -c '^FAILED' /work/logs/fill.log || true)"; grep -h "error:" /work/logs/fill.log | sort | uniq -c | sort -rn | head -30 | cut -c1-250 || true
