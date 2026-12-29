#!/bin/bash
# stage.sh tests|all: puts only the new tests, or the tests and the fixes, on top of the first fix.
# patches/<id>.diff holds a whole fix. patches/<id>.needs-fix lists test files that cannot compile without the fix; they wait for "all".
set -eo pipefail
cd "$(dirname "$0")"; D=$PWD; . ./env.sh; cd /work/src/brave
git checkout -q -- . ; git clean -fdq -- components browser
for p in "$D"/patches/*.diff; do
  id=$(basename "$p" .diff)
  if [ "$1" = all ]; then git apply --whitespace=nowarn "$p"; echo "applied $id"
  else skip=(); while read -r f; do if [ -n "$f" ]; then skip+=("--exclude=$f"); fi; done < <(cat "$D/patches/$id.needs-fix" 2>/dev/null)
    git apply --whitespace=nowarn "${skip[@]}" --include='*_unittest.cc' "$p"; echo "tests of $id"; fi
done
git diff --stat | tail -40
