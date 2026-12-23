#!/bin/bash
# run.sh: compares the type of every function whose address is taken, anywhere
# in the build, with the type it is called through. Needs a finished build in
# $GW and the packages clang-18, libclang-18-dev and llvm-18-dev. Takes about
# ten minutes; fails on any difference.
export GW=${GW:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)}; T=$GW/port/tools/typescan; D=$GW/build/typescan
mkdir -p "$D"; cd "$D" || exit 1
L=$(llvm-config-18 --libdir)
# shellcheck disable=SC2046
clang++-18 -O2 -std=c++17 $(llvm-config-18 --cxxflags | sed 's/-DNDEBUG//') -fno-rtti "$T/funcs.cpp" -o funcs "$L"/libclang-cpp.so.18.? $(llvm-config-18 --ldflags --libs) || exit 1
python3 "$T/scan.py" "$@" && python3 "$T/check.py"
