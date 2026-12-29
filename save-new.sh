#!/bin/bash
# save-new.sh <name>: packs only the files that this machine added to the cache.
set -eo pipefail
cd /work; find ccache -type f > logs/cache-after.txt
python3 - <<'PY'
key=lambda p: p.replace('/','')
old={key(l.strip()) for l in open('/work/logs/cache-before.txt')}
new=[l.strip() for l in open('/work/logs/cache-after.txt') if key(l.strip()) not in old and not l.strip().endswith(('stats','.lock','CACHEDIR.TAG','ccache.conf'))]
open('/work/logs/cache-new.txt','w').write('\n'.join(new)+('\n' if new else '')); print(len(new),'new files')
PY
tar -cf "/work/$1.tar" -T logs/cache-new.txt; ls -la "/work/$1.tar"
