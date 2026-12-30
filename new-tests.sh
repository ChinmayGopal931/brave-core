#!/bin/bash
# new-tests.sh fail|pass: runs each new test on its own and checks the outcome.
# patches/tests.txt has lines "<id> <test name> [needs-fix|guard]": needs-fix cannot compile without the fix, guard passes without it too.
cd "$(dirname "$0")"; D=$PWD; . ./env.sh; cd /work/src/out/Component; bad=0
while read -r id t note; do
  [ -z "$id" ] && continue; if [ "$1" = fail ] && [ -n "$note" ]; then echo "SKIP $id $t ($note)"; continue; fi
  timeout 150 xvfb-run -a ./$W_PROGRAM --gtest_filter="$t" --single-process-tests > "/work/logs/$1-$t.log" 2>&1 < /dev/null; rc=$?
  ran=$(grep -c "^\[ RUN  " "/work/logs/$1-$t.log")
  if [ "$ran" = 0 ]; then echo "NOT RUN $id $t"; bad=1; tail -5 "/work/logs/$1-$t.log"
  elif [ "$1" = fail ] && [ $rc = 0 ]; then echo "UNEXPECTED PASS $id $t"; bad=1
  elif [ "$1" = pass ] && [ $rc != 0 ]; then echo "FAILED $id $t (exit $rc)"; bad=1; grep -E "Failure|Expected|Which|actual|Check failed" -A3 "/work/logs/$1-$t.log" | head -30
  else echo "ok ($1, exit $rc) $id $t"; [ "$1" = fail ] && grep -m1 -A6 "Failure" "/work/logs/$1-$t.log"; fi
done < "$D/patches/tests.txt"
if [ "$1" = pass ]; then
  cd /work/src/brave; xvfb-run -a pnpm run test $W_PROGRAM --skip_build --filter="*Wallet*:*Eth*:*Solana*:*Bitcoin*:*Cardano*:*Keyring*:*Asset*:*SimpleHash*:*Tx*:*RLP*:*Bip39*:*Eip*:*ValueConversion*:*BlockchainRegistry*:*Orchard*:*ZCash*" > /work/logs/wider-all.log 2>&1 || bad=1
  tail -25 /work/logs/wider-all.log
fi
exit $bad
