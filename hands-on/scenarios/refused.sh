# The payment from the report about leading zeros: 0.01 ETH as the first transaction on a fresh chain, then 0.02 ETH as a check.
start_chain
step 100 import_key.py $PORT 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 'Test key'
step 90 add_hand.py $PORT 1337 'Test chain' http://localhost:7545
step 150 eth_zero.py $PORT $T-a 0x2386f26fc10000; cp "$LAST" $W/logs/$SC-$T-a.txt
a=$($W/ui/cast nonce --rpc-url $CH 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266)
step 150 eth_zero.py $PORT $T-b 0x470de4df820000
b=$($W/ui/cast nonce --rpc-url $CH 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266)
$W/ui/cast block --rpc-url $CH 1 2>/dev/null | grep -A3 transactions
[ "$a" = 1 ] && echo "RESULT: the chain took the 0.01 ETH payment ($a payment on it, then $b)" || echo "RESULT: the chain REFUSED the 0.01 ETH payment ($a payments on it, then $b)"
