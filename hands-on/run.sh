#!/bin/bash
# run.sh <scenario> <browser> <tag>: does the steps of one bug report in a real window, with a new profile and a throwaway wallet.
cd "$(dirname "$0")"; HERE=$PWD; SC=$1; B=$2; T=$SC-$3; W=/work; P=/tmp/profile-$T; PORT=9444; CH=http://127.0.0.1:7545; LAST=$W/logs/last.txt; PIDS=
mkdir -p $W/ui $W/shots $W/logs; cp ui/*.py $W/ui/; rm -rf "$P"; rm -f "$W/logs/result-$T.txt" "$LAST"
[ -x $W/ui/anvil ] || curl -fsSL https://github.com/foundry-rs/foundry/releases/download/v1.11.0/foundry_v1.11.0_linux_amd64.tar.gz | tar -xz -C $W/ui anvil cast
start_chain() { $W/ui/anvil --host 127.0.0.1 --port 7545 --chain-id 1337 --silent > /dev/null 2>&1 & PIDS="$PIDS $!"; for i in $(seq 40); do $W/ui/cast chain-id --rpc-url $CH > /dev/null 2>&1 && break; sleep .5; done; }
step() { local s=$1; shift; echo "== $1"; (cd $W/ui && timeout $s python3 -u "$@" 2>&1) | tee "$LAST" | cut -c1-600; }
export DISPLAY=:97; Xvfb :97 -screen 0 1400x1050x24 > /dev/null 2>&1 & PIDS="$PIDS $!"; sleep 2; openbox > /dev/null 2>&1 & PIDS="$PIDS $!"
"$B" --version
"$B" --no-sandbox --disable-gpu --disable-dev-shm-usage --no-first-run --no-default-browser-check --disable-crash-reporter --disable-breakpad --password-store=basic --window-size=1300,1000 --window-position=0,0 --remote-debugging-port=$PORT --remote-allow-origins='*' --user-data-dir="$P" --enable-logging=stderr about:blank > "$W/logs/browser-$T.log" 2>&1 & PIDS="$! $PIDS"
trap 'kill $PIDS 2>/dev/null; sleep 2; rm -rf "$P"' EXIT
for i in $(seq 120); do curl -sf http://127.0.0.1:$PORT/json/version > /dev/null && break; sleep 1; done
step 150 onboard.py $PORT; step 60 finish.py $PORT
{ . "$HERE/scenarios/$SC.sh"; } > >(tee "$W/logs/result-$T.txt") 2>&1
