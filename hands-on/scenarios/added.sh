# The network from the report about websites that add a network.
step 150 c1_web.py $PORT $T
grep -q "AFTER CONTINUE.*Create one now" "$LAST" && echo "RESULT: Deposit says there is NO ACCOUNT" || { grep -q "AFTER CONTINUE.*Address" "$LAST" && echo "RESULT: Deposit shows the address" || echo "RESULT: unclear"; }
