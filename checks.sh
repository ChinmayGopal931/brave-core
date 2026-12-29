#!/bin/bash
# The checks Brave asks for before a pull request, on all patches together: format, presubmit, the wallet page's tests, gn_check. Run last: gn_check writes new build files.
cd "$(dirname "$0")"; ./stage.sh all > /dev/null; . ./env.sh; cd /work/src/brave; rc=0; H=$(git rev-parse HEAD)
git add -A components browser && git commit -qm "all patches"; git show --stat --oneline HEAD | tail -45
echo "== format"; pnpm run format 2>&1 | tail -5; git status --short | head
echo "== presubmit"; pnpm run presubmit 2>&1 | tee /work/logs/presubmit-all.log | tail -40; [ "${PIPESTATUS[0]}" = 0 ] || rc=1
echo "== wallet page tests"; pnpm run test-unit components/brave_wallet_ui/utils/tx-utils.test.ts 2>&1 | tee /work/logs/page-tests.log | tail -15; [ "${PIPESTATUS[0]}" = 0 ] || rc=1
echo "== gn_check"; pnpm run gn_check 2>&1 | tee /work/logs/gn_check-all.log | tail -15; [ "${PIPESTATUS[0]}" = 0 ] || rc=1
git reset -q --hard "$H"; exit $rc
