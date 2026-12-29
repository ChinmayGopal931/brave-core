#!/bin/bash
# shard.sh <index> <count> <minutes>: compiles one slice of the object files into the cache.
set -eo pipefail
cd "$(dirname "$0")"; . ./env.sh; cd /work/src
python3 - "$1" "$2" > /work/logs/mine.txt <<'PY'
import sys,re
i,n=int(sys.argv[1]),int(sys.argv[2])
W=[(r'^obj/third_party/blink',3),(r'^obj/v8',3),(r'^obj/(content|chrome|brave|extensions)/',2.5),(r'^obj/(components|net|services|media|cc|gpu|ui|storage)/',1.9)]
L=[l.strip() for l in open('/work/logs/objs.txt')]
w=[next((v for p,v in W if re.search(p,l)),1) for l in L]; T=sum(w); s=0
for l,x in zip(L,w):
    if int(min(s/T*n,n-1))==i: print(l)
    s+=x
PY
wc -l /work/logs/mine.txt; head -1 /work/logs/mine.txt; tail -1 /work/logs/mine.txt
N=$(cat /work/logs/ninja-path); end=$(( $(date +%s) + $3*60 )); date
split -l 1500 /work/logs/mine.txt /work/logs/part.
for p in /work/logs/part.*; do
  left=$(( end - $(date +%s) )); [ $left -lt 60 ] && { echo "out of time before $p"; break; }
  timeout "$left" $N -C out/Component -k 0 $(cat "$p") > /work/logs/build.log 2>&1 || { grep -m12 -A6 -E "FAILED|error:" /work/logs/build.log || tail -5 /work/logs/build.log; }
  tail -1 /work/logs/build.log | cut -c1-160; date; ccache -s | grep -i -E "hits|misses|cache size|cacheable" | head -5
done
cp out/Component/.ninja_log /work/logs/ninja_log || true; df -h /work
