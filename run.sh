#!/bin/bash
# Runs the wallet tests with the fix, then the same tests without it.
cd "$(dirname "$0")"; . ./env.sh; export CCACHE_MAXSIZE=40G; cd /work/src/brave; rc=0
F=components/brave_wallet/browser/eth_pending_tx_tracker.cc
echo "== with the fix"; git log --oneline -1
pnpm run test $W_PROGRAM --filter="EthPendingTxTrackerUnitTest.*" 2>&1 | tee /work/logs/test-with-fix.log | tail -40; [ "${PIPESTATUS[0]}" = 0 ] || rc=1
echo "== other wallet payment tests, with the fix"
pnpm run test $W_PROGRAM --skip_build --filter="*TxManager*:*TxStateManager*:*NonceTracker*:*PendingTx*:*TxService*:BraveWalletServiceUnitTest*" 2>&1 | tee /work/logs/test-wider.log | tail -15; [ "${PIPESTATUS[0]}" = 0 ] || rc=1
echo "== without the fix, the new test should fail"
git show HEAD~1:$F > $F; git diff --stat HEAD
pnpm run test $W_PROGRAM --filter="EthPendingTxTrackerUnitTest.*" 2>&1 | tee /work/logs/test-without-fix.log | tail -40; [ "${PIPESTATUS[0]}" != 0 ] || { echo "UNEXPECTED: it passed without the fix"; rc=1; }
git checkout -q HEAD -- $F; exit $rc
