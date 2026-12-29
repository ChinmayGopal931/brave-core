#!/bin/bash
# Writes the build files and lists every object file that the test program and the browser need.
set -exo pipefail
cd "$(dirname "$0")"; . ./env.sh; cd /work/src/brave
time pnpm run build --target=build/config:executable_deps $W_GN_FLAGS > /work/logs/gen.log 2>&1 || { tail -60 /work/logs/gen.log; exit 1; }
tail -8 /work/logs/gen.log; cat ../out/Component/args.gn; cd /work/src
N=$(ls third_party/ninja/ninja 2>/dev/null || which ninja); echo "$N" > /work/logs/ninja-path; $N --version
time $N -C out/Component -t inputs $W_PROGRAM brave > /work/logs/inputs.txt
grep '\.o$' /work/logs/inputs.txt | grep -v '^\.\./' | sort -u > /work/logs/objs.txt; wc -l /work/logs/inputs.txt /work/logs/objs.txt
cut -d/ -f1-3 /work/logs/objs.txt | sort | uniq -c | sort -rn > /work/logs/areas.txt; head -40 /work/logs/areas.txt
$N -C out/Component -n $W_PROGRAM | tail -1; $N -C out/Component -n $W_PROGRAM brave | tail -1
