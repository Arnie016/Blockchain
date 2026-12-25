#!/bin/bash
# mk.sh [out] [src] : builds the renderer. RT points at a folder holding embree/ and oidn/
RT=${RT:-$(dirname "$0")/rt}; L=$(mktemp)
g++ -O3 -march=native -ffast-math -fno-finite-math-only -std=c++17 -o ${1:-film_bin} ${2:-film.cpp} -I$RT/embree/include -I$RT/oidn/include -L$RT/embree/lib -L$RT/oidn/lib -lembree4 -lOpenImageDenoise -Wl,-rpath,$RT/embree/lib:$RT/oidn/lib 2>$L; r=$?
grep -E "error|undefined" $L | head; rm -f $L; exit $r
