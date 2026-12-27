'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KEY = 'departure:v1';
const COLORS = {
  서울: '#ff8a6b', 인천: '#6fc3f0', 경기: '#ffb3c4', 강원: '#7fd069', 충북: '#f5a94d', 세종: '#ff8a6b',
  대전: '#6fc3f0', 충남: '#b79cf2', 전북: '#f28ab8', 전남광주: '#8fd6a3', 경북: '#e6a3e8', 대구: '#ff9a5c',
  경남: '#7fb2ff', 울산: '#f5b63d', 부산: '#ff8a6b', 제주: '#ffa14d'
};
const SEASONS = ['봄', '여름', '가을', '겨울'];
const THEMES = {
  봄: ['벚꽃', '매화', '유채꽃', '철쭉', '진달래', '튤립', '산수유꽃'], 여름: ['해수욕', '계곡 피서', '연꽃', '수국', '물놀이', '동굴 피서'],
  가을: ['단풍', '억새', '은행나무', '갈대밭', '코스모스', '핑크뮬리', '꽃무릇'], 겨울: ['눈꽃', '해돋이', '온천', '동백꽃', '겨울 철새', '스키', '얼음']
};
const monthSeason = m => SEASONS[Math.floor(((m + 9) % 12) / 3)];
const KINDS = [['places', '명소'], ['products', '특산물'], ['foods', '추천 음식']];

/* ---------- 기록 ----------
   records[지역코드] = { status: 'wish'|'been', done: {places:[이름]…}, extra: {places:[이름]…}, logs: [{id,date,memo}] } */
function clean(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  const strings = a => Array.isArray(a) ? a.filter(x => typeof x === 'string' && x) : [];
  for (const [id, r] of Object.entries(raw)) {
    if (!/^\d{2,5}$/.test(id) || !r || typeof r !== 'object') continue;
    const o = { done: {}, extra: {}, logs: [] };
    if (r.status === 'wish' || r.status === 'been') o.status = r.status;
    for (const [k] of KINDS) { o.done[k] = strings(r.done?.[k]); o.extra[k] = strings(r.extra?.[k]); }
    if (Array.isArray(r.logs)) o.logs = r.logs
      .filter(l => l && /^\d{4}-\d{2}-\d{2}$/.test(l.date))
      .map((l, i) => ({ id: String(l.id ?? i), date: l.date, memo: String(l.memo ?? '') }));
    out[id] = o;
  }
  return out;
}
let records = {}, canSave = true, fresh = true; // fresh: 이 브라우저에 기록이 아직 없음
try { const old = localStorage.getItem(KEY); fresh = old === null; records = clean(JSON.parse(old || '{}')); } catch { /* 저장소를 못 쓰면 빈 기록으로 시작 */ }
const rec = id => records[id] || clean({ [id]: {} })[id];
function change(id, fn) {
  const r = structuredClone(rec(id));
  fn(r);
  records[id] = r;
  save();
  Disk.touch();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(records)); canSave = true; } catch { canSave = false; }
  paint();
}
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };

/* ---------- 움직임 ----------
   기기에서 '동작 줄이기'를 켜면 모두 멈춘다 */
const still = matchMedia('(prefers-reduced-motion:reduce)');
const ease = t => 1 - (1 - t) ** 3;
function tween(ms, step, done) {
  if (still.matches) { step(1); done?.(); return () => {}; }
  const t0 = performance.now();
  let job = requestAnimationFrame(function tick(now) {
    const t = Math.min(Math.max((now - t0) / ms, 0), 1);
    step(ease(t));
    if (t < 1) job = requestAnimationFrame(tick); else done?.();
  });
  return () => cancelAnimationFrame(job);
}
// 같은 효과를 다시 틀 수 있게 클래스를 떼었다 붙인다
function play(el, name) {
  el.classList.remove(name);
  void el.getBoundingClientRect();
  el.classList.add(name);
  el.addEventListener('animationend', e => { if (e.target === el) el.classList.remove(name); }, { once: true });
}
// 바다에 계절마다 다른 것이 천천히 떠다닌다: 꽃잎, 물방울, 낙엽, 눈
function drift() {
  const rand = (a, b) => a + Math.random() * (b - a);
  $('drift').innerHTML = Array.from({ length: 18 }, () => {
    const d = rand(16, 30);
    return `<i style="left:${rand(0, 100).toFixed(1)}%;--z:${rand(.6, 1.3).toFixed(2)};--dx:${rand(-60, 60).toFixed(0)}px;animation-duration:${d.toFixed(1)}s;animation-delay:-${rand(0, d).toFixed(1)}s"></i>`;
  }).join('');
}

/* ---------- 지도 ---------- */
let regions = [], byId = {}, geo, view, selected = null;
const season = monthSeason(new Date().getMonth() + 1);
const svg = $('map'), paths = {};
const NS = 'http://www.w3.org/2000/svg';
const node = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.append(n); return n; };
let labels, ring;

function drawMap() {
  const land = node('g', {}, svg);
  for (const r of regions) {
    const p = paths[r.id] = node('path', { d: geo.shapes[r.id].d, 'data-id': r.id, tabindex: 0, role: 'button' }, land);
    p.style.setProperty('--c', COLORS[r.province]);
    p.style.setProperty('--wait', Math.round(geo.shapes[r.id].at[1] * .7) + 'ms'); // 북쪽부터 차례로 나타난다
  }
  svg.classList.add('intro');
  setTimeout(() => svg.classList.remove('intro'), 1600);
  const u = paths['37430'].getBBox();
  node('rect', { id: 'inset', x: u.x - 14, y: u.y - 14, width: u.width + 28, height: u.height + 28, rx: 6 }, svg);
  ring = node('path', { id: 'ring' }, svg);
  ring.setAttribute('vector-effect', 'non-scaling-stroke');
  labels = node('g', { 'aria-hidden': 'true' }, svg);
}
function paint() {
  let been = 0;
  for (const r of regions) {
    const s = records[r.id]?.status;
    if (s === 'been') been++;
    paths[r.id].classList.toggle('been', s === 'been');
    paths[r.id].classList.toggle('wish', s === 'wish');
    paths[r.id].setAttribute('aria-label', `${r.name}, ${s === 'been' ? '다녀온 곳' : s === 'wish' ? '가고 싶은 곳' : '아직 안 가본 곳'}`);
  }
  $('score').textContent = `${regions.length}곳 중 ${been}곳 다녀옴` + (canSave ? '' : ' (이 브라우저에는 저장되지 않아요)');
  drawLabels();
}

const size = () => ({ w: svg.clientWidth || 1, h: svg.clientHeight || 1 });
function fitAll() {
  const { w, h } = size();
  // 좁은 화면에서는 제목과 겹치지 않도록 위쪽 여백을 둔다
  const top = w <= 760 ? 124 : 20, bottom = 16, side = 12;
  const s = Math.min((w - side * 2) / geo.width, (h - top - bottom) / geo.height);
  return { s, x: geo.width / 2 - w / 2 / s, y: -top / s - ((h - top - bottom) / s - geo.height) / 2 };
}
function setView(v) {
  const min = fitAll().s, { w, h } = size();
  v.s = Math.min(Math.max(v.s, min), min * 14);
  v.x = Math.min(Math.max(v.x, -w / v.s / 2), geo.width - w / v.s / 2);
  v.y = Math.min(Math.max(v.y, -h / v.s / 2), geo.height - h / v.s / 2);
  view = v;
  svg.setAttribute('viewBox', `${v.x} ${v.y} ${w / v.s} ${h / v.s}`);
  drawLabels();
}
function zoomAt(f, px, py) {
  const max = fitAll().s, s = Math.min(Math.max(view.s * f, max), max * 14);
  setView({ s, x: view.x + px / view.s - px / s, y: view.y + py / view.s - py / s });
}
let stopGlide = () => {};
function glide(to) {
  stopGlide();
  const from = { ...view };
  stopGlide = tween(320, k => {
    // 배율은 비율로, 위치는 화면 가운데를 기준으로 옮겨야 자연스럽다
    const s = from.s * (to.s / from.s) ** k, { w, h } = size();
    const c = (a, b, len) => (a + len / 2 / from.s) + ((b + len / 2 / to.s) - (a + len / 2 / from.s)) * k - len / 2 / s;
    setView({ s, x: c(from.x, to.x, w), y: c(from.y, to.y, h) });
  });
}
let labelJob = 0;
function drawLabels() {
  if (labelJob) return;
  labelJob = requestAnimationFrame(() => {
    labelJob = 0;
    const px = 13, { w, h } = size(), used = [], out = [];
    const rank = r => (r.id === selected ? 0 : records[r.id]?.status ? 1 : r.id.length === 2 ? 2 : 3);
    for (const r of [...regions].sort((a, b) => rank(a) - rank(b))) {
      const [x, y] = geo.shapes[r.id].at, sx = (x - view.x) * view.s, sy = (y - view.y) * view.s;
      const hw = r.name.length * px / 2 + 3, hh = px / 2 + 3;
      if (sx < -hw || sy < -hh || sx > w + hw || sy > h + hh) continue;
      if (used.some(u => Math.abs(u[0] - sx) < u[2] + hw && Math.abs(u[1] - sy) < hh * 2)) continue;
      used.push([sx, sy, hw]);
      out.push(`<text x="${x}" y="${y}" font-size="${px / view.s}"${records[r.id]?.status ? ' class="on"' : ''}>${esc(r.name)}</text>`);
    }
    labels.innerHTML = out.join('');
  });
}

const fingers = new Map();
let moved = 0;
const at = e => { const b = svg.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
svg.addEventListener('pointerdown', e => { if (!view || e.button) return; stopGlide(); if (!fingers.size) moved = 0; fingers.set(e.pointerId, at(e)); });
addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return;
  const old = fingers.get(e.pointerId), now = at(e);
  moved += Math.hypot(now[0] - old[0], now[1] - old[1]);
  if (fingers.size === 2) {
    const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
    const f = Math.hypot(now[0] - other[0], now[1] - other[1]) / (Math.hypot(old[0] - other[0], old[1] - other[1]) || 1);
    zoomAt(f, (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
  } else if (moved > 5) {
    svg.classList.add('drag');
    setView({ s: view.s, x: view.x - (now[0] - old[0]) / view.s, y: view.y - (now[1] - old[1]) / view.s });
  }
  fingers.set(e.pointerId, now);
});
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { fingers.delete(e.pointerId); if (!fingers.size) svg.classList.remove('drag'); });
// 고른 지역을 한 번 더 누르거나 바다를 누르면 선택을 푼다
const toggle = id => id && id !== selected ? open(id) : open(null, { focus: false });
svg.addEventListener('click', e => {
  if (moved > 5 || !regions.length) return;
  const id = e.target.dataset?.id;
  if (id || selected || theme || $('search').value) toggle(id);
});
addEventListener('keydown', e => { if (e.key === 'Escape' && selected && !$('backup').open && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) toggle(null); });
svg.addEventListener('keydown', e => { const id = e.target.dataset?.id; if (id && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(id); } });
svg.addEventListener('wheel', e => { if (!view) return; e.preventDefault(); stopGlide(); zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), ...at(e)); }, { passive: false });
svg.addEventListener('pointermove', e => {
  const id = e.target.dataset?.id, tip = $('tip');
  tip.hidden = !id || e.pointerType !== 'mouse' || fingers.size > 0;
  if (tip.hidden) return;
  tip.textContent = `${byId[id].name} · ${byId[id].places[0]}`;
  const [x, y] = at(e);
  tip.style.left = Math.min(x + 14, size().w - tip.offsetWidth - 8) + 'px';
  tip.style.top = Math.max(y - 38, 6) + 'px';
});
svg.addEventListener('pointerleave', () => { $('tip').hidden = true; });
const mid = f => {
  if (!view) return;
  const { w, h } = size(), min = fitAll().s, s = Math.min(Math.max(view.s * f, min), min * 14);
  glide({ s, x: view.x + w / 2 / view.s - w / 2 / s, y: view.y + h / 2 / view.s - h / 2 / s });
};
$('zoom-in').onclick = () => mid(1.6);
$('zoom-out').onclick = () => mid(1 / 1.6);
$('zoom-reset').onclick = () => view && glide(fitAll());

/* ---------- 오른쪽 패널 ---------- */
const panel = $('panel');
const tag = (s, text = '') => `<i class="tag t-${SEASONS.indexOf(s)}">${esc(text.startsWith(s) ? text : `${s} ${text}`.trim())}</i>`;
/* 한 지역의 항목을 이름별로 한 번씩만 모으고, 언제 좋은지는 태그로 붙인다 */
function entries(r, k) {
  const me = rec(r.id), map = new Map();
  const at = n => map.get(n) || map.set(n, []).get(n);
  if (k !== 'foods') for (const s of SEASONS) for (const x of r.seasons[s][k]) k === 'places' ? at(x[0]).push([s, x[1]]) : at(x).push([s, '']);
  // 목록에서 빠진 이름이라도 예전에 체크했다면 계속 보여 준다
  for (const n of [...r[k], ...me.extra[k], ...me.done[k]]) at(n);
  // 봄, 여름, 가을, 겨울 순. 계절이 없는 것은 맨 뒤
  const first = tags => tags.length ? SEASONS.indexOf(tags[0][0]) : 9;
  return [...map].map(([name, tags]) => ({ name, tags })).sort((a, b) => first(a.tags) - first(b.tags));
}

/* 축제 날짜. 올해 것은 월.일만, 다른 해는 연도를 붙인다 */
const YEAR = 2026;
function when(start, end) {
  const [y, m, d] = start.split('-').map(Number), [, m2, d2] = end.split('-').map(Number);
  return `${y === YEAR ? '' : y + '. '}${m}.${d}${start === end ? '' : `~${m === m2 ? '' : m2 + '.'}${d2}`}`;
}
const festival = ([n, start, end], r) => `<li>${tag(monthSeason(+start.slice(5, 7)))}${r ? `<button class="go" data-act="open" data-n="${r.id}">${esc(r.name)}</button>` : ''}`
  + `<a href="https://search.naver.com/search.naver?query=${encodeURIComponent((r || byId[selected]).name + ' ' + n)}" target="_blank" rel="noopener">${esc(n)}</a><time datetime="${start}">${when(start, end)}</time></li>`;

function open(id, { focus = true } = {}) {
  selected = byId[id] ? id : null;
  theme = null;
  $('search').value = '';
  highlight(null);
  ring.setAttribute('d', selected ? geo.shapes[selected].d : '');
  if (selected) play(ring, 'on');
  const hash = selected ? '#r-' + selected : '#all';
  if (location.hash !== hash && (selected || location.hash)) history.replaceState(null, '', hash);
  render();
  enter();
  drawLabels();
  panel.scrollTop = 0;
  if (focus && innerWidth <= 760) $('side').scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' });
}
let theme = null, enterJob = 0;
// 새 화면으로 넘어갈 때만 내용이 차례로 올라온다. 체크나 저장으로 다시 그릴 때는 움직이지 않는다
function enter() {
  panel.classList.add('enter');
  clearTimeout(enterJob);
  enterJob = setTimeout(() => panel.classList.remove('enter'), 900);
  const big = panel.querySelector('.big b'), n = big && parseInt(big.textContent);
  if (n) tween(700, k => { big.textContent = Math.round(n * k) + '%'; });
}
// 다녀온 곳이 되는 순간 지역이 톡 튀며 색이 번진다
function celebrate(id) {
  play(paths[id], 'pop');
  play($('score'), 'bump');
  if (still.matches) return;
  const [cx, cy] = geo.shapes[id].at, c = node('circle', { class: 'wave', cx, cy, r: 0 }, svg);
  c.style.stroke = COLORS[byId[id].province];
  tween(900, k => { c.setAttribute('r', 90 * k); c.style.opacity = 1 - k; }, () => c.remove());
}
function render() {
  const q = $('search').value.trim();
  if (q || selected) theme = null;
  $('home').hidden = !selected && !q && !theme;
  panel.innerHTML = q ? hitsView(q) : selected ? regionView(byId[selected]) : theme ? themeView(theme) : homeView();
}
const tick = (me, k, n, tags) => `<label><input type="checkbox" data-act="done" data-k="${k}" data-n="${esc(n)}"${me.done[k].includes(n) ? ' checked' : ''}><span>${esc(n)}${tags}</span></label>`;
const mapLink = (r, n) => `<a href="https://map.naver.com/p/search/${encodeURIComponent(r.name + ' ' + n)}" target="_blank" rel="noopener" aria-label="${esc(n)} 네이버 지도에서 보기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21c4.5-5 7-8.5 7-11.5a7 7 0 1 0-14 0C5 12.5 7.5 16 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg></a>`;
function regionView(r) {
  const me = rec(r.id), s = me.status || '';
  const pick = [['', '아직'], ['wish', '가고 싶음'], ['been', '다녀왔어요']]
    .map(([v, t]) => `<button class="p-${v || 'none'}" data-act="status" data-v="${v}" aria-pressed="${s === v}">${t}</button>`).join('');
  const list = k => entries(r, k).map(({ name: n, tags }) =>
    `<li>${tick(me, k, n, tags.map(x => tag(...x)).join('') + (r.unsure.includes(n) ? '<i class="tag">확인 전</i>' : ''))}`
      + (k === 'places' ? mapLink(r, n) : '')
      + (me.extra[k].includes(n) ? `<button class="quiet" data-act="drop" data-k="${k}" data-n="${esc(n)}" aria-label="${esc(n)} 삭제">삭제</button>` : '') + '</li>').join('');
  const lists = KINDS.map(([k, title]) => `<section><h3>${title}</h3><ul class="rows">${list(k)}</ul></section>`).join('');
  const fests = r.festivals.map(f => festival(f)).join('');
  const logs = [...me.logs].sort((a, b) => b.date.localeCompare(a.date)).map(l =>
    `<li><div class="head"><time>${l.date.replaceAll('-', '. ')}</time><button class="quiet" data-act="unlog" data-n="${esc(l.id)}">삭제</button></div>${l.memo ? `<p>${esc(l.memo)}</p>` : ''}</li>`).join('');
  return `<div class="title"><h2>${esc(r.name)}</h2>${r.province === r.name ? '' : `<span class="sub">${esc(r.province)}</span>`}</div>
    <div class="pick" role="group" aria-label="방문 상태">${pick}</div>
    ${lists}
    ${fests ? `<section><h3>축제 ${r.festivals.length}개</h3><ul class="when">${fests}</ul><p class="sub small">가장 최근 날짜예요. 연도가 없으면 2026년이고, 다음 날짜는 바뀔 수 있어요.</p></section>` : ''}
    <form class="add"><select name="k" aria-label="추가할 종류">${KINDS.map(([k, title]) => `<option value="${k}">${title}</option>`).join('')}</select><input name="n" maxlength="60" placeholder="직접 추가" aria-label="추가할 이름"><button>추가</button></form>
    <section><h3>여행 기록</h3><form id="log-form">
      <input id="log-date" name="date" type="date" required max="2100-12-31" value="${today()}" aria-label="다녀온 날짜"><button>기록 저장</button>
      <textarea id="log-memo" name="memo" rows="2" maxlength="2000" placeholder="누구와 갔는지, 뭐가 좋았는지 적어 두세요" aria-label="메모"></textarea></form>${logs ? `<ul class="logs">${logs}</ul>` : ''}</section>`;
}
function soonFestivals() {
  const all = regions.flatMap(r => r.festivals.map(f => [r, f])), now = today(), month = now.slice(5, 7);
  const d = new Date(); d.setDate(d.getDate() + 60);
  const until = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  let title = '지금 열리거나 곧 열리는 축제', list = all.filter(([, f]) => f[2] >= now && f[1] <= until);
  if (list.length < 5) { title = `${+month}월에 열렸던 축제`; list = all.filter(([, f]) => f[1].slice(5, 7) === month); }
  list.sort((a, b) => a[1][1].localeCompare(b[1][1]));
  return list.length ? `<section><h3>${title} ${list.length}개</h3><ul class="when">${list.map(([r, f]) => festival(f, r)).join('')}</ul></section>` : '';
}
function homeView() {
  const st = id => records[id]?.status, been = regions.filter(r => st(r.id) === 'been').length;
  const provinces = [...new Set(regions.map(r => r.province))].map(p => {
    const all = regions.filter(r => r.province === p), n = all.filter(r => st(r.id) === 'been').length;
    return `<li><button data-act="province" data-n="${p}" style="--c:${COLORS[p]};--w:${n / all.length * 100}%"><span>${p}</span><i></i><span>${n}/${all.length}</span></button></li>`;
  }).join('');
  const wish = regions.filter(r => st(r.id) === 'wish').map(r => `<button data-act="open" data-n="${r.id}">${esc(r.name)}</button>`).join('');
  const logs = regions.flatMap(r => rec(r.id).logs.map(l => ({ ...l, r }))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)
    .map(l => `<li><div class="head"><button class="go" data-act="open" data-n="${l.r.id}">${esc(l.r.name)}</button><span>${l.date.replaceAll('-', '. ')}</span></div>${l.memo ? `<p>${esc(l.memo)}</p>` : ''}</li>`).join('');
  return `<div class="big"><b>${Math.round(been / regions.length * 100)}%</b><span>${been ? `${regions.length - been}곳 남았어요` : '첫 여행지를 골라 색칠해 보세요'}</span></div>
    <p class="sub">지도에서 지역을 누르면 명소, 특산물, 추천 음식이 나오고 다녀온 곳으로 표시할 수 있어요. 한 번 더 누르거나 바다를 누르면 선택이 풀려요.</p>
    <section><h3>계절마다 가기 좋은 곳</h3><ul class="themes">${SEASONS.map(s => `<li>${tag(s)}<div>${THEMES[s].map(t => `<button data-act="theme" data-v="${s}" data-n="${t}">${t}</button>`).join('')}</div></li>`).join('')}</ul></section>
    ${soonFestivals()}
    <section><h3>시도별 현황</h3><ul class="bars">${provinces}</ul></section>
    <section><h3>가고 싶은 곳</h3>${wish ? `<div class="chips">${wish}</div>` : '<p class="sub">지역에서 ‘가고 싶음’을 누르면 여기에 모입니다.</p>'}</section>
    <section><h3>최근 여행 기록</h3>${logs ? `<ul class="logs">${logs}</ul>` : '<p class="sub">아직 기록이 없어요.</p>'}</section>
    <section><button data-act="backup">기록 저장, 불러오기</button></section>
    <p class="note">명소는 모두 한국관광공사 대한민국구석구석(2025년 5월), 국가유산청 명단, 전국 표준데이터(2026년) 가운데 한 곳 이상에서 이름을 확인했습니다. 특산물은 농촌진흥청 지역특산물, 축제는 전국문화축제표준데이터와 한국관광공사 관광정보(축제 달력 사이트에서 옮김, 2026년 12월)가 바탕입니다. 음식은 그 지역 음식점 소개에 나오는지를 보았습니다. 확인하지 못한 항목에는 ‘확인 전’을 붙였습니다. 꽃과 단풍 시기, 축제 날짜는 해마다 달라지니 떠나기 전에 확인하세요. 지도 경계: 통계청 2018년 자료(southkorea-maps), 군위군은 대구로 반영.</p>`;
}
function themeView({ s, t }) {
  const hits = regions.map(r => ({ r, p: r.seasons[s].places.filter(x => x[1].includes(t)) })).filter(x => x.p.length);
  highlight(new Set(hits.map(h => h.r.id)));
  return `<h3>${tag(s, t)} ${hits.length}곳</h3><ul class="hits">${hits.map(({ r, p }) =>
    `<li><button data-act="open" data-n="${r.id}"><b>${esc(r.name)}</b><small>${esc(p.map(x => x[0]).join(', '))}</small></button></li>`).join('')}</ul>`;
}
function search(q) {
  const k = q.replace(/\s/g, '').toLowerCase(), has = s => s.replace(/\s/g, '').toLowerCase().includes(k);
  return regions.map(r => {
    const why = KINDS.flatMap(([kind]) => entries(r, kind).map(x => x.name).filter(has));
    for (const s of SEASONS) {
      const z = r.seasons[s];
      why.push(...z.places.filter(x => has(x.join(' '))).map(x => `${x[0]} (${s}, ${x[1]})`), ...z.products.filter(has));
    }
    why.push(...r.festivals.filter(f => has(f[0])).map(f => `${f[0]} (${when(f[1], f[2])})`));
    const name = has(r.name), prov = has(r.province);
    return { r, why: [...new Set(why)], rank: name ? 0 : prov ? 1 : why.length ? 2 : 9 };
  }).filter(x => x.rank < 9).sort((a, b) => a.rank - b.rank);
}
function hitsView(q) {
  const hits = search(q);
  highlight(new Set(hits.map(h => h.r.id)));
  if (!hits.length) return `<h3>검색 결과가 없어요</h3><p class="sub">‘대게’나 ‘출렁다리’처럼 짧은 낱말로 찾아보세요.</p>`;
  return `<h3>${hits.length}곳을 찾았어요</h3><ul class="hits">${hits.map(({ r, why }) =>
    `<li><button data-act="open" data-n="${r.id}"><b>${esc(r.name)}</b><small>${esc(why.length ? why.join(', ') : r.places.slice(0, 3).join(', '))}</small></button></li>`).join('')}</ul>`;
}
function highlight(ids) { for (const id in paths) paths[id].classList.toggle('dim', !!ids && !ids.has(id)); }

/* 다시 그려도 쓰던 메모와 스크롤 위치는 남긴다 */
function refresh() {
  const memo = $('log-memo')?.value, date = $('log-date')?.value, top = panel.scrollTop;
  const a = document.activeElement?.dataset, key = a?.act && `[data-act="${a.act}"]` + (a.k ? `[data-k="${a.k}"]` : '') + (a.v !== undefined ? `[data-v="${a.v}"]` : '') + (a.n ? `[data-n="${CSS.escape(a.n)}"]` : '');
  panel.classList.remove('enter');
  render();
  if (memo && $('log-memo')) $('log-memo').value = memo;
  if (date && $('log-date')) $('log-date').value = date;
  panel.scrollTop = top;
  if (key) panel.querySelector(key)?.focus({ preventScroll: true });
}
panel.addEventListener('click', e => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const { act, n, k, v } = b.dataset;
  if (act === 'open') return open(n);
  if (act === 'theme') { theme = { s: v, t: n }; render(); enter(); panel.scrollTop = 0; return; }
  if (act === 'province') { $('search').value = n; return render(); }
  if (act === 'backup') return openDisk();
  if (act === 'status') {
    const was = rec(selected).status;
    change(selected, r => { if (v) r.status = v; else delete r.status; });
    if (v === 'been' && was !== 'been') celebrate(selected);
  }
  if (act === 'drop') change(selected, r => { r.extra[k] = r.extra[k].filter(x => x !== n); r.done[k] = r.done[k].filter(x => x !== n); });
  if (act === 'unlog') {
    if (b.dataset.sure) change(selected, r => { r.logs = r.logs.filter(l => l.id !== n); });
    else { b.dataset.sure = 1; b.textContent = '정말 삭제할까요?'; return; }
  }
  refresh();
});
panel.addEventListener('change', e => {
  const { act, k, n } = e.target.dataset;
  if (act !== 'done') return;
  const on = e.target.checked;
  change(selected, r => { r.done[k] = r.done[k].filter(x => x !== n); if (on) r.done[k].push(n); });
  refresh();
});
panel.addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.target);
  if (e.target.id === 'log-form') {
    const first = rec(selected).status !== 'been';
    change(selected, r => { r.logs.push({ id: Date.now().toString(36), date: f.get('date'), memo: f.get('memo').trim() }); r.status = 'been'; });
    if (first) celebrate(selected);
    $('log-memo').value = '';
    return refresh();
  }
  const k = f.get('k'), n = f.get('n').trim();
  if (!n || entries(byId[selected], k).some(x => x.name === n)) return;
  change(selected, r => { r.extra[k].push(n); });
  refresh();
  panel.querySelector('form.add select').value = k;
  panel.querySelector('form.add input').focus({ preventScroll: true });
});
$('search').addEventListener('input', () => { if (!regions.length) return; if (!$('search').value.trim()) highlight(null); render(); });
$('home').onclick = () => open(null, { focus: false });

/* ---------- 기록 저장 ---------- */
// 두 기록을 합친다. 어느 쪽 기록도 잃지 않게 더하기만 한다
function merged(a, b) {
  const out = structuredClone(a), both = (x, y) => [...new Set([...x, ...y])];
  for (const [id, r] of Object.entries(b)) {
    const o = out[id];
    if (!o) { out[id] = r; continue; }
    const s = [o.status, r.status];
    o.status = s.includes('been') ? 'been' : s.includes('wish') ? 'wish' : undefined;
    for (const [k] of KINDS) { o.done[k] = both(o.done[k], r.done[k]); o.extra[k] = both(o.extra[k], r.extra[k]); }
    const key = l => [l.id, l.date, l.memo].join('|'), have = new Set(o.logs.map(key));
    o.logs.push(...r.logs.filter(l => !have.has(key(l))));
  }
  return out;
}
function parseRecords(text) {
  const raw = JSON.parse(text), out = clean(raw);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || (Object.keys(raw).length && !Object.keys(out).length)) throw new Error('여행 기록 파일이 아님');
  return out;
}
function addRecords(more) { records = merged(records, more); save(); if (regions.length) refresh(); }

// 카카오톡 같은 앱 안에서 열면 기록이 그 앱에만 남고 파일 저장도 안 된다
const ua = navigator.userAgent, inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|; wv\)/i.test(ua);
const outside = /KAKAOTALK/i.test(ua) ? 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href.split('#')[0])
  : /Android/.test(ua) ? `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;end` : '';

const clock = d => d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
function showDisk() {
  const s = Disk.state, n = Disk.name, bar = $('notice');
  $('saved').textContent = s === 'ready' ? `${n}에 자동 저장 중` + (Disk.savedAt ? `, ${clock(Disk.savedAt)} 저장` : '') : '';
  const say = inApp ? ['앱 안에서 열려 있어요. 기록을 남기려면 크롬이나 삼성 인터넷, 사파리에서 열어 주세요.', outside && '브라우저로 열기', 'outside']
    : s === 'locked' && Disk.unsaved ? [`지난 변경이 ${n}에 아직 저장되지 않았어요.`, '저장하기', 'unlock']
    : s === 'refused' ? [`${n}에 저장하는 것이 꺼져 있어요. 기록은 이 브라우저에만 남아요.`, '저장 켜기', 'dialog']
    : s === 'missing' ? [`${n} 파일이 없어졌어요. 기록은 이 브라우저에 남아 있으니 파일만 다시 만들면 돼요.`, '파일 다시 만들기', 'dialog']
    : s === 'failed' ? [`${n}에 저장하지 못했어요. 기록은 이 브라우저에 남아 있어요.`, '파일 다시 만들기', 'dialog'] : null;
  bar.hidden = !say;
  if (say) {
    bar.innerHTML = `<p>${esc(say[0])}</p>` + (say[1] ? `<button data-do="${say[2]}">${say[1]}</button>` : '');
  }
  drawDisk();
}
/* 저장 창. ask: 처음 색칠한 뒤 묻기, manage: 메뉴에서 열기, busy: 파일에 쓰는 중, done: 끝났다는 안내와 확인만 */
let diskView = 'manage', doneText = '';
function drawDisk() {
  const s = Disk.state, n = Disk.name, v = diskView, end = v === 'done' || v === 'busy';
  // 기록 파일은 하나만 쓴다. 잘 저장되고 있으면 새로 만들기를 권하지 않고, 저장에 실패했을 때만 다시 만들 수 있게 한다
  const lost = s === 'missing' || s === 'failed', linked = n && !lost;
  $('backup-title').textContent = v === 'done' ? (Disk.can ? '저장 준비가 끝났어요' : '불러왔어요') : v === 'busy' ? '저장하는 중이에요' : lost ? '기록 파일을 다시 만들어 주세요' : v === 'ask' ? '이 기록을 휴대폰 파일로 저장할까요?' : '기록 저장';
  if (s === 'ready') toldBroken = false;
  $('disk-now').textContent = v === 'done' ? doneText : v === 'busy' ? '잠시만 기다려 주세요.'
    : s === 'ready' ? `지금 ${n}에 자동으로 저장하고 있어요. 색칠하거나 메모를 남길 때마다 저장되니 따로 하실 일은 없어요.`
    : lost ? `${n}${s === 'missing' ? ' 파일이 없어졌어요' : '에 저장하지 못했어요'}. 색칠한 기록은 이 브라우저에 그대로 남아 있어요. 새 파일을 만들면 지금 기록이 모두 들어가고, 다시 자동으로 저장돼요.`
    : n ? `${n} 파일을 쓰고 있었지만 지금은 저장이 멈춰 있어요.`
    : Disk.can ? '처음 한 번만 파일을 정하면, 그다음부터는 색칠하거나 메모를 남길 때마다 그 파일에 자동으로 저장돼요.'
    : '기록은 이 브라우저에 자동으로 저장돼요. 다만 이 브라우저에서는 파일 자동 저장이 되지 않으니, 가끔 파일로 내보내 두세요.';
  $('disk-first').hidden = end || !Disk.can || (!!linked && s !== 'refused');
  $('disk-resume').hidden = end || !n || s === 'ready' || s === 'missing';
  $('disk-manual').hidden = end || Disk.can;
  $('disk-resume').textContent = s === 'failed' ? '같은 파일에 다시 저장' : '저장 다시 켜기';
  $('disk-new').classList.toggle('main', s !== 'refused');
  $('disk-resume').classList.toggle('main', s !== 'failed');
  $('disk-more').hidden = end || v === 'ask';
  $('disk-other').hidden = !linked;
  $('backup-close').hidden = v === 'busy';
  $('backup-close').textContent = v === 'done' ? '확인' : v === 'ask' ? '나중에' : '닫기';
  $('backup-close').classList.toggle('main', v === 'done');
}
function viewDisk(v) { diskView = v; drawDisk(); }
function openDisk(ask) {
  $('backup-text').value = JSON.stringify(records);
  $('disk-more').open = false;
  tell('');
  diskView = ask ? 'ask' : 'manage';
  showDisk();
  if (!$('backup').open) $('backup').showModal();
}
const tell = m => { $('backup-msg').textContent = m; };
// 저장에 실패하면 원인과 상관없이 다시 만드는 창을 띄운다. 닫은 뒤에는 위쪽 알림만 남긴다
let toldBroken = false;
function diskBroken() {
  if (toldBroken || picking || $('backup').open) return;
  toldBroken = true;
  openDisk();
}
let picking = false;
async function pick(fn, good) {
  if (picking) return;
  picking = true;
  const before = diskView;
  tell('');
  try {
    if (await fn(() => viewDisk('busy'))) { doneText = good(); viewDisk('done'); $('backup-close').focus(); }
    else { viewDisk('manage'); tell('아직 저장되지 않았어요. 파일에 저장할 수 있게 허락해 주세요.'); }
  } catch (e) {
    viewDisk(before);
    if (e.name === 'AbortError') return; // 고르다가 취소함
    console.warn(e);
    tell(e instanceof SyntaxError || /여행 기록/.test(e.message) ? '여행 기록 파일이 아니에요. 다른 파일을 골라 주세요.' : '파일을 열지 못했어요. 다른 위치나 파일로 다시 해 주세요.');
  } finally { picking = false; }
}
$('disk-new').onclick = () => pick(Disk.create, () => `${Disk.name} 파일을 만들었어요. 이제부터 색칠하거나 메모를 남기면 여기에 자동으로 저장돼요.`);
const resume = () => pick(Disk.open, () => `${Disk.name}의 기록을 불러왔어요. 이제부터 이 파일에 자동으로 저장돼요.`);
$('disk-open').onclick = $('disk-other').onclick = resume;
$('disk-resume').onclick = () => pick(async () => { await Disk.unlock(); return Disk.state === 'ready'; }, () => `${Disk.name}에 다시 자동으로 저장돼요.`);
$('disk-down').onclick = () => { Disk.download(); tell('파일로 내보냈어요. 내려받은 파일을 잘 보관해 주세요.'); };
$('disk-load').onchange = e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) pick(async () => { await Disk.load(f); return true; }, () => '파일의 기록을 불러와 합쳤어요.');
};
$('notice').onclick = e => {
  const what = e.target.dataset.do;
  if (what === 'unlock') Disk.unlock();
  if (what === 'dialog') openDisk();
  if (what === 'outside') location.href = outside;
};
$('backup-close').onclick = () => $('backup').close();
$('backup-copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('backup-text').value); tell('복사했어요.'); }
  catch { $('backup-text').select(); tell('내용을 선택해 두었으니 직접 복사해 주세요.'); }
};
$('backup-paste').onclick = () => {
  try { addRecords(parseRecords($('backup-text').value)); Disk.touch(); tell('불러와 합쳤어요.'); }
  catch { tell('백업 내용의 형식이 맞지 않아요. 복사한 내용 전체를 붙여 넣어 주세요.'); }
};
// 다른 탭에서 바꾼 기록을 이 탭이 옛 내용으로 덮어쓰지 않게 맞춘다
addEventListener('storage', e => {
  if (e.key !== KEY || !e.newValue) return;
  try { records = clean(JSON.parse(e.newValue)); } catch { return; }
  if (regions.length) { paint(); refresh(); }
});

/* ---------- 시작 ---------- */
const fromHash = () => (location.hash.match(/^#r-(\d+)$/) || [])[1];
const load = f => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
Promise.all([load('data/regions.json'), load('data/map.json')]).then(([r, m]) => {
  for (const x of r) {
    x.unsure = [];
    for (const [k] of KINDS) x[k] = x[k].map(n => n[0] === '?' ? (x.unsure.push(n.slice(1)), n.slice(1)) : n);
  }
  regions = r; geo = m;
  byId = Object.fromEntries(r.map(x => [x.id, x]));
  document.documentElement.dataset.season = season;
  drift();
  drawMap();
  setView(fitAll());
  paint();
  open(fromHash(), { focus: false });
  Disk.start({
    text: () => JSON.stringify(records), parse: parseRecords, broken: diskBroken, merge: addRecords, today, changed: showDisk,
    ask: () => setTimeout(() => openDisk(true), 1100) // 색칠되는 모습을 본 다음 묻는다
  }, fresh).then(showDisk);
  let whole = fitAll().s;
  const resize = new ResizeObserver(() => { const was = view.s <= whole * 1.01; whole = fitAll().s; setView(was ? fitAll() : { ...view }); });
  resize.observe(svg);
  addEventListener('hashchange', () => open(fromHash(), { focus: false }));
}).catch(e => { console.error(e); $('score').textContent = '지도를 불러오지 못했어요. 새로고침해 주세요.'; });
