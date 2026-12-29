#!/bin/bash
# manual.sh [browser] [tag]: repeats the steps of the bug report in a real window, on a private test chain.
cd "$(dirname "$0")"; B=${1:-/work/src/out/Component/brave}; T=${2:-fixed}; P=/work/profile-$T; PORT=9444; CH=http://127.0.0.1:7545
mkdir -p /work/ui /work/shots /work/logs; cp ui/*.py /work/ui/; rm -rf "$P"
command -v openbox >/dev/null && python3 -c 'import websocket' 2>/dev/null || sudo apt-get install -y -qq xvfb openbox imagemagick python3-websocket >/dev/null
[ -x /work/ui/anvil ] || curl -fsSL https://github.com/foundry-rs/foundry/releases/download/v1.11.0/foundry_v1.11.0_linux_amd64.tar.gz | tar -xz -C /work/ui anvil cast
/work/ui/anvil --host 127.0.0.1 --port 7545 --chain-id 1337 --block-time 2 --silent & A=$!
export DISPLAY=:99; Xvfb :99 -screen 0 1400x1050x24 >/dev/null 2>&1 & X=$!; sleep 2; openbox >/dev/null 2>&1 & O=$!
"$B" --version
"$B" --no-sandbox --disable-gpu --disable-dev-shm-usage --no-first-run --no-default-browser-check --disable-crash-reporter --disable-breakpad --password-store=basic --window-size=1300,1000 --window-position=0,0 --remote-debugging-port=$PORT --remote-allow-origins='*' --user-data-dir="$P" --enable-logging=stderr about:blank > "/work/logs/browser-$T.log" 2>&1 & BR=$!
trap 'kill $BR $A $O $X 2>/dev/null' EXIT
for i in $(seq 90); do curl -sf http://127.0.0.1:$PORT/json/version >/dev/null && break; sleep 2; done
cd /work/ui; for s in "onboard.py $PORT" "finish.py $PORT" "second_acct.py $PORT"; do echo "== $s"; timeout 180 python3 $s; done
echo "== add the test network"; timeout 90 python3 add_hand.py $PORT 1337 Testchain http://localhost:7545
addr() { python3 - "$P" "$1" <<'PY'
import json,sys
d=json.load(open(sys.argv[1]+'/Default/Preferences'))['brave']['wallet']['keyrings']['default']['account_metas']
print(d[int(sys.argv[2])]['account_address'] if len(d)>int(sys.argv[2]) else '')
PY
}
for i in $(seq 30); do A1=$(addr 0 2>/dev/null); A2=$(addr 1 2>/dev/null); [ -n "$A2" ] && break; sleep 1; done; echo "account 1 $A1, account 2 $A2"
bal() { /work/ui/cast balance --rpc-url $CH --ether "$1"; }; R=0x000000000000000000000000000000000000bEEF
/work/ui/cast rpc --rpc-url $CH anvil_setBalance "$A1" 0x4563918244F40000 >/dev/null; sleep 3
echo "== account 1 pays account 2"; timeout 120 python3 send.py $PORT 0x539 "$A1" "$A2" 1 "$T-1"; sleep 25; timeout 60 python3 activity.py $PORT "$T-1"
echo "== account 2 pays someone"; timeout 120 python3 send.py $PORT 0x539 "$A2" "$R" 0.25 "$T-2"; sleep 25; timeout 60 python3 activity.py $PORT "$T-2" | tee "/work/logs/activity-$T.txt"
echo "receiver got: $(bal $R)   account 2 has: $(bal $A2)   nonces: $(/work/ui/cast nonce --rpc-url $CH $A1) $(/work/ui/cast nonce --rpc-url $CH $A2)"
grep -q '0\.25' "/work/logs/activity-$T.txt" && echo "RESULT: the payment from account 2 is in Activity" || echo "RESULT: the payment from account 2 is NOT in Activity"
