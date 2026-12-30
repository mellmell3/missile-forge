#!/bin/sh
# alle Kerntests in sechs Teilen gleichzeitig: sh tools/unit.sh
cd "$(dirname "$0")/.."; mkdir -p .shots/log
ls tests/*.test.ts > .shots/log/unit-alle.txt
for k in 0 1 2 3 4 5; do
  (awk "NR%6==$k" .shots/log/unit-alle.txt | xargs node --test > .shots/log/unit-$k.txt 2>&1 || echo "Teil $k rot" >> .shots/log/unit-$k.txt) &
done
wait
grep -h "^ℹ pass\|^ℹ fail\|^✖" .shots/log/unit-[0-5].txt | sort | uniq -c
! grep -q "^Teil . rot" .shots/log/unit-[0-5].txt
