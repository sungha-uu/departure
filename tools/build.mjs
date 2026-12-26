import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
const [poly, pts] = process.argv.slice(2).map(f => JSON.parse(readFileSync(f, 'utf8')).features);

const regions = readFileSync(new URL('tools/regions.txt', root), 'utf8').split('\n')
  .filter(l => l && !l.startsWith('#'))
  .map(l => {
    const f = l.split('|');
    if (f.length !== 6) throw new Error('항목 수 오류: ' + l);
    const list = s => s.split(',').map(x => x.trim());
    return { id: f[0], name: f[1], province: f[2], places: list(f[3]), products: list(f[4]), foods: list(f[5]) };
  });

// 계절별 정보
const byId = Object.fromEntries(regions.map(r => [r.id, r]));
const cut = (s, sep) => s ? s.split(',').map(x => x.split(sep).map(y => y.trim())) : [];
for (const l of readFileSync(new URL('tools/seasons.txt', root), 'utf8').split('\n').filter(l => l && !l.startsWith('#'))) {
  const [id, season, places, products] = l.split('|');
  if (!byId[id] || !['봄', '여름', '가을', '겨울'].includes(season)) throw new Error('계절 정보 오류: ' + l);
  (byId[id].seasons ??= {})[season] = {
    places: cut(places, '='), products: cut(products, '=').map(x => x[0])
  };
}
for (const r of regions) if (Object.keys(r.seasons ?? {}).length !== 4) throw new Error('계절 정보 부족: ' + r.name);

// 축제: [이름, 시작일, 종료일]
for (const r of regions) r.festivals = [];
for (const l of readFileSync(new URL('tools/festivals.txt', root), 'utf8').split('\n').filter(l => l && !l.startsWith('#'))) {
  const [id, name, start, end] = l.split('|');
  if (!byId[id] || !name || ![start, end].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d)) || end < start) throw new Error('축제 정보 오류: ' + l);
  byId[id].festivals.push([name, start, end]);
}

writeFileSync(new URL('data/regions.json', root), '[\n' + regions.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
console.log(regions.length + '개 지역');
if (!poly) process.exit(0); // 지도 파일 없이 부르면 지역 정보만 다시 만든다

// 울릉은 본토 가까이로 옮겨 별도 칸에 그린다 (미터 단위 이동량).
const shift = { 37430: [-95000, -20000] };
const xy = (id, [x, y]) => { const s = shift[id] || [0, 0]; return [x + s[0], -(y + s[1])]; };
const all = poly.flatMap(f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)
  .flatMap(p => p[0].map(c => xy(f.properties.id, c))));
const x0 = Math.min(...all.map(c => c[0])), y0 = Math.min(...all.map(c => c[1]));
const x1 = Math.max(...all.map(c => c[0])), y1 = Math.max(...all.map(c => c[1]));
const k = 1000 / (y1 - y0);
const r = n => Math.round(n * 10) / 10;
const pt = (id, c) => { const [x, y] = xy(id, c); return [r((x - x0) * k), r((y - y0) * k)]; };

const shapes = {};
for (const f of poly) {
  const id = f.properties.id;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const at = pts.find(p => p.properties.id === id).geometry.coordinates;
  shapes[id] = { at: pt(id, at), d: polys.flat().map(ring => 'M' + ring.slice(0, -1).map(c => pt(id, c).join(' ')).join('L') + 'Z').join('') };
}
const a = Object.keys(shapes).sort(), b = regions.map(x => x.id).sort();
const miss = [a.filter(x => !b.includes(x)), b.filter(x => !a.includes(x))];
if (miss.flat().length || new Set(b).size !== b.length) throw new Error('지도와 지역 정보가 맞지 않음: ' + JSON.stringify(miss));

writeFileSync(new URL('data/map.json', root), JSON.stringify({ width: r((x1 - x0) * k), height: 1000, shapes }));
