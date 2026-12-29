#!/bin/bash
# pack.sh <name>: packs the built browser so that it can be started on another machine.
set -o pipefail
cd "$(dirname "$0")"; HERE=$PWD; . ./env.sh; cd /work/src
GN=buildtools/linux64/gn; [ -d $GN ] && GN=$GN/gn
for t in //brave:brave //chrome:brave //chrome:chrome //chrome:chrome_initial; do $GN desc out/Component $t runtime_deps 2>/dev/null | grep -v '^\.\./'; done | grep -v ' ' | sort -u > /work/logs/runtime.txt
wc -l /work/logs/runtime.txt; cd out/Component || exit 1
{ sed 's#^\./##' /work/logs/runtime.txt; ls *.so *.so.* *.pak *.bin *.dat *.json brave chrome_crashpad_handler 2>/dev/null; ls -d locales resources MEIPreload angledata hyphen-data 2>/dev/null; } | sed 's#/$##' | sort -u |
  while read -r f; do if [ -e "$f" ]; then echo "$f"; fi; done > /work/logs/pack.txt
wc -l /work/logs/pack.txt; [ -x brave ] || { echo "no browser"; exit 1; }
tar -I 'zstd -6 -T0' -cf "/work/$1.tar.zst" -T /work/logs/pack.txt || exit 1; ls -la "/work/$1.tar.zst"
# The browser with all fixes also gets the steps of two more reports, next to the official Nightly.
if [ "$1" = brave-with-all-fixes ]; then df -h /work | tail -1; timeout 2400 "$HERE/hands-on/both.sh" /work/src/out/Component/brave || echo "the hands-on steps did not finish"; fi
exit 0
