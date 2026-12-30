# The Zcash error "Failed to insert ironwood commitments": test network, a start block in the stretch without any Ironwood output.
step 60 zec_account.py $PORT
step 170 zec_sync.py $PORT 4134800 $T
grep -q "SYNC FAILS" "$LAST" && echo "RESULT: the sync FAILS: $(grep -o 'Failed to[a-z ]*' "$LAST" | head -1)" || { grep -q "SYNC MOVES ON" "$LAST" && echo "RESULT: the sync moves on" || echo "RESULT: unclear"; }
