#!/bin/bash
# both.sh <fixed browser>: does each report's steps in the official Nightly and in the browser with the fixes, both at the same time.
cd "$(dirname "$0")"; export GH_TOKEN=; V=${NIGHTLY:-1.104.36}; N=/work/nightly; NB=$N/opt/brave.com/brave-nightly/brave; mkdir -p /work/logs
command -v openbox > /dev/null && python3 -c 'import websocket' 2>/dev/null || sudo apt-get install -y -qq xvfb openbox imagemagick python3-websocket > /dev/null
[ -x $NB ] || { mkdir -p $N; curl -fsSL -o /work/nightly.deb "https://github.com/brave/brave-browser/releases/download/v$V/brave-browser-nightly_${V}_amd64.deb" && dpkg -x /work/nightly.deb $N && rm /work/nightly.deb; } & ./run.sh get-chain - - & wait
for s in ${SCENARIOS:-refused added zcashgap}; do
  ./run.sh $s $NB nightly 0 > /work/logs/run-$s-nightly.txt 2>&1 & ./run.sh $s "$1" fixed 1 > /work/logs/run-$s-fixed.txt 2>&1 & wait
  for w in nightly fixed; do echo; echo "############ $s in $w"; cat /work/logs/run-$s-$w.txt; done
done
echo; echo "############ summary"; grep -H "RESULT" /work/logs/result-*.txt | sed 's#.*/result-##'
rm -rf /work/logs/shots; cp -r /work/shots /work/logs/shots
