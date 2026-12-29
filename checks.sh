#!/bin/bash
# The checks Brave asks for before a pull request.
cd "$(dirname "$0")"; . ./env.sh; cd /work/src/brave; rc=0
echo "== format"; pnpm run format 2>&1 | tail -5; git status --short | head
echo "== presubmit"; pnpm run presubmit 2>&1 | tee /work/logs/presubmit.log | tail -25; [ "${PIPESTATUS[0]}" = 0 ] || rc=1
echo "== gn_check"; pnpm run build --target=build/config:executable_deps $W_GN_FLAGS > /work/logs/gen.log 2>&1; pnpm run gn_check 2>&1 | tee /work/logs/gn_check.log | tail -15; [ "${PIPESTATUS[0]}" = 0 ] || rc=1
exit $rc
