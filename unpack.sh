#!/bin/bash
# Puts the compiled files of all machines into one cache and remembers what is in it.
set -eo pipefail
cd "$(dirname "$0")"; . ./env.sh; export CCACHE_MAXSIZE=40G
for t in /work/parts/*/*.tar; do
  tar -C /work -xf "$t" --exclude='logs*' --skip-old-files; rm -f "$t"; echo "$(basename "$t") $(du -sh /work/ccache | cut -f1)"
done
ccache --recount-stats 2>/dev/null || ccache -c; ccache -z; ccache -s || true; df -h /work
(cd /work && find ccache -type f) > /work/logs/cache-before.txt; wc -l /work/logs/cache-before.txt
