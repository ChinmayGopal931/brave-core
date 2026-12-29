#!/bin/bash
# Packs the built browser so that it can be started on another machine.
set -eo pipefail
cd "$(dirname "$0")"; . ./env.sh; cd /work/src
buildtools/linux64/gn desc out/Component //brave:brave runtime_deps 2>/dev/null | grep -v '^\.\./' | sort -u > /work/logs/runtime.txt || true
wc -l /work/logs/runtime.txt; cd out/Component
sed 's#^\./##' /work/logs/runtime.txt | while read -r f; do [ -e "$f" ] && echo "$f"; done > /work/logs/pack.txt
tar -I 'zstd -6 -T0' -cf /work/brave-with-fix.tar.zst -T /work/logs/pack.txt; ls -la /work/brave-with-fix.tar.zst
