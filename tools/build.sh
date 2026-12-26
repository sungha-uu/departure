#!/usr/bin/env bash
# data/map.json 과 data/regions.json 을 다시 만든다. 사용법: tools/build.sh <skorea-municipalities-2018-topo.json>
# 경계 원본: https://github.com/southkorea/southkorea-maps (통계청 KOSTAT 2018)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); tmp=$(mktemp -d)
npx --yes mapshaper@0.6.102 "$1" \
  -each 'c=code, id = /^(1|2[1-6])/.test(c) ? (+c.slice(2) >= 310 ? c : c.slice(0,2)) : (/^3[1-8][01]/.test(c) ? c.slice(0,4)+"0" : c)' \
  -dissolve id -proj +proj=tmerc +lat_0=36 +lon_0=127.5 +ellps=GRS80 \
  -simplify visvalingam weighted 7% keep-shapes -clean \
  -filter-islands min-area=0.6km2 -o "$tmp/poly.json" format=geojson precision=10 \
  -points inner -o "$tmp/pts.json" format=geojson precision=10
node "$here/build.mjs" "$tmp/poly.json" "$tmp/pts.json"
