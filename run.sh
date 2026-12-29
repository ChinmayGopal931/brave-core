#!/bin/bash
# Runs the wallet tests with the fix, then the same tests without it.
cd "$(dirname "$0")"; D=$PWD; . ./env.sh; cd /work/src/brave; rc=0
F=components/brave_wallet/browser/eth_pending_tx_tracker.cc
echo "== with the fix"; git log --oneline -1
xvfb-run -a pnpm run test $W_PROGRAM --skip_build --filter="EthPendingTxTrackerUnitTest.*" 2>&1 | tee /work/logs/test-with-fix.log | tail -40; [ "${PIPESTATUS[0]}" = 0 ] || rc=1
grep -q KeepsPendingTxWhenOtherAccountUsedNonce /work/logs/test-with-fix.log || { echo "THE NEW TEST DID NOT RUN"; rc=1; }
echo "== other wallet payment tests, with the fix"
xvfb-run -a pnpm run test $W_PROGRAM --skip_build --filter="*TxManager*:*TxStateManager*:*NonceTracker*:*PendingTx*:*TxService*:BraveWalletServiceUnitTest*" 2>&1 | tee /work/logs/test-wider.log | tail -15; [ "${PIPESTATUS[0]}" = 0 ] || rc=1
echo "== without the fix, the new test should fail"
git show HEAD~1:$F > $F; git diff --stat HEAD; "$D/link.sh" 60 $W_PROGRAM | tail -5
xvfb-run -a pnpm run test $W_PROGRAM --skip_build --filter="EthPendingTxTrackerUnitTest.*" 2>&1 | tee /work/logs/test-without-fix.log | tail -40; [ "${PIPESTATUS[0]}" != 0 ] || { echo "UNEXPECTED: it passed without the fix"; rc=1; }
git checkout -q HEAD -- $F; exit $rc
