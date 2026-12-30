#!/bin/bash
# v1.sh apply|core|websites|checks: the Solana v1 patch on top of the first fix.
cd "$(dirname "$0")"; D=$PWD; . ./env.sh; cd /work/src/brave; rc=0
t() { xvfb-run -a pnpm run test $1 --skip_build --filter="$2" 2>&1 | tee /work/logs/$3.log | tail -30; [ "${PIPESTATUS[0]}" = 0 ] || rc=1; n=$(grep -c "\[ *OK *\]" /work/logs/$3.log); echo "$3: $n tests passed"; [ "$n" -gt 0 ] || { echo "NO TEST RAN"; rc=1; }; }
case $1 in
  apply) git apply --whitespace=nowarn "$D/v1/solana-v1.diff" && git diff --stat | tail -20;;
  core) t brave_components_unittests "Solana*:*SolanaTxManager*:*SolanaKeyring*:*SolanaBlockTracker*" v1-solana
        for n in SerializeDeserializeV1 DeserializeV1InvalidBytes FromSignedTransactionBytesV1 GetSignedTransactionBytesV1 MaxTransactionSizeV1; do grep -q "OK.*$n" /work/logs/v1-solana.log || { echo "DID NOT PASS: $n"; rc=1; }; done
        t brave_components_unittests "*TxManager*:*TxService*:*BraveWalletService*:*Keyring*" v1-wider;;
  websites) t brave_unit_tests "SolanaProviderImplUnitTest.*" v1-websites;;
  checks) H=$(git rev-parse HEAD); git add -A components browser; git commit -qm "Solana v1"; echo "== format"; pnpm run format 2>&1 | tail -5; git status --short | head
        echo "== presubmit"; pnpm run presubmit 2>&1 | tee /work/logs/v1-presubmit.log | tail -40; [ "${PIPESTATUS[0]}" = 0 ] || rc=1
        echo "== gn_check"; pnpm run gn_check 2>&1 | tee /work/logs/v1-gn_check.log | tail -15; [ "${PIPESTATUS[0]}" = 0 ] || rc=1; git reset -q --hard "$H";;
esac
exit $rc
