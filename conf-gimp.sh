#!/bin/bash
# Configures GIMP from scratch.
set -o pipefail
source $(dirname $0)/env.sh; eval "$(sed -n '/^GIMP_OPTS/p' $PORT/build-libs.sh)"; fresh gimp-3.2.8
unset CFLAGS CXXFLAGS LDFLAGS PKG_CONFIG_LIBDIR; # native tools use the system libraries
 meson setup $BLD/gimp-3.2.8 $SRC/gimp-3.2.8 --cross-file $BLD/cross.ini --prefix=$PREFIX --libdir=lib --buildtype=plain -Dc_std=gnu17 $GIMP_OPTS 2>&1 | grep -v "YES\|: NO" | tail -${1:-25} | cut -c1-250
