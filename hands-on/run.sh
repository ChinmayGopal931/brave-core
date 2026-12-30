#!/bin/bash
# run.sh <scenario> <browser> <tag> [slot]: does the steps of one bug report in a real window, with a new profile and a throwaway wallet.
# Runs with different slots can go at the same time: each has its own screen, ports and folder.
cd "$(dirname "$0")"; HERE=$PWD; SC=$1; B=$2; T=$SC-$3; N=${4:-0}; W=/work; U=$W/ui-$T; P=/tmp/profile-$T; PORT=$((9444+N)); CP=$((7545+N)); CH=http://127.0.0.1:$CP; LAST=$W/logs/last-$T.txt; PIDS=
mkdir -p $U $W/bin-chain $W/shots $W/logs; cp ui/*.py $U/; rm -rf "$P"; rm -f "$W/logs/result-$T.txt" "$LAST"; A=$W/bin-chain
get_chain() { [ -x $A/anvil ] || curl -fsSL https://github.com/foundry-rs/foundry/releases/download/v1.11.0/foundry_v1.11.0_linux_amd64.tar.gz | tar -xz -C $A anvil cast; }
start_chain() { get_chain; $A/anvil --host 127.0.0.1 --port $CP --chain-id 1337 --silent > /dev/null 2>&1 & PIDS="$PIDS $!"; for i in $(seq 100); do $A/cast chain-id --rpc-url $CH > /dev/null 2>&1 && break; sleep .2; done; }
step() { local s=$1; shift; echo "== $1 $(date +%H:%M:%S)"; (cd $U && timeout $s python3 -u "$@" 2>&1) | tee "$LAST" | stdbuf -oL cut -c1-600; }
[ "$SC" = get-chain ] && { get_chain; exit; }
D=$((97+N)); export DISPLAY=:$D; Xvfb :$D -screen 0 1400x1050x24 > /dev/null 2>&1 & PIDS="$PIDS $!"; for i in $(seq 50); do [ -e /tmp/.X11-unix/X$D ] && break; sleep .1; done; openbox > /dev/null 2>&1 & PIDS="$PIDS $!"
"$B" --version
"$B" --no-sandbox --disable-gpu --disable-dev-shm-usage --no-first-run --no-default-browser-check --disable-crash-reporter --disable-breakpad --password-store=basic --window-size=1300,1000 --window-position=0,0 --remote-debugging-port=$PORT --remote-allow-origins='*' --user-data-dir="$P" --enable-logging=stderr about:blank > "$W/logs/browser-$T.log" 2>&1 & PIDS="$! $PIDS"
trap 'kill $PIDS 2>/dev/null; sleep 1; rm -rf "$P" "$U"' EXIT
for i in $(seq 300); do curl -sf http://127.0.0.1:$PORT/json/version > /dev/null && break; sleep .3; done
step 150 onboard.py $PORT; step 60 finish.py $PORT
{ . "$HERE/scenarios/$SC.sh"; } > >(tee "$W/logs/result-$T.txt") 2>&1
sleep .3; echo "done $(date +%H:%M:%S)"
