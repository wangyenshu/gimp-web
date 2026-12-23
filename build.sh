#!/bin/bash
# Everything, from nothing to $GW/dist. Needs the packages listed in README.md.
set -e; export GW=${GW:-$(cd "$(dirname "$0")/.."; pwd)}; P=$GW/port
$P/fetch.sh; $P/build-libs.sh
LOPT=-O2 $P/link-gimp.sh; $P/stage.sh; $P/dist.sh
echo "Done. Serve $GW/dist with any web server, for example: python3 -m http.server -d $GW/dist"
