#!/bin/bash
# Puts the compiled files of all parts into one cache.
set -eo pipefail
cd "$(dirname "$0")"; . ./env.sh; export CCACHE_MAXSIZE=40G
for t in /work/parts/*/cache-*.tar; do
  tar -C /work -xf "$t" --exclude='logs*' --skip-old-files; rm -f "$t"; echo "$(basename "$t") $(du -sh /work/ccache | cut -f1)"
done
ccache --recount-stats 2>/dev/null || ccache -c; ccache -z; ccache -s | head -8; df -h /work
