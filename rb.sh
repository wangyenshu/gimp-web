#!/bin/bash
# rb.sh <builddir>...: incremental rebuild + install
source $(dirname $0)/env.sh
for d in "$@"; do
  { ninja -C $BLD/$d -j$J && meson install -C $BLD/$d --no-rebuild; } > $BLD/rb.log 2>&1 || { grep -E "error:|ERROR|FAILED" $BLD/rb.log | cut -c1-300 | head -20; exit 1; }
done
