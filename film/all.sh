#!/bin/bash
# all.sh : every piece, four at a time, most expensive scenes spread out; safe to stop and start again
cd "$(dirname "$0")"; mkdir -p seg; python3 -c "
n=-(-8082//96); print('\n'.join(str(i) for k in range(7) for i in range(k,n,7)))" | xargs -P4 -I{} ./seg.sh {}
