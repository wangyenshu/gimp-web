#!/bin/bash
# gb.sh: rebuild GIMP sources and relink
source $(dirname $0)/env.sh
(unset PKG_CONFIG_LIBDIR; ninja -C $BLD/gimp-3.2.8 -j$J > $BLD/gb.log 2>&1) || { grep -E "error:|FAILED" $BLD/gb.log | head -${N:-8} | cut -c1-220; exit 1; }
LOPT="${LOPT:--O1 --profiling-funcs}" $PORT/link-gimp.sh > $BLD/link.log 2>&1 || { grep -E "rror|atal|mismatch|  (defined|used) as" $BLD/link.log | cut -c1-200 | head -20; exit 1; }
