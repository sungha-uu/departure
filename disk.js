'use strict';
/* 기록을 휴대폰(컴퓨터) 안의 파일 하나에 자동으로 저장한다.
   처음 한 번 파일을 정하면 그 파일을 기억해 두고, 기록이 바뀔 때마다 다시 쓴다.
   안드로이드 크롬 132, 삼성 인터넷 29부터 된다. 안 되는 곳(아이폰 등)은 파일로 내보내고 불러온다.
   app.js가 host로 기록을 주고받는 함수를 넘긴다. */
const Disk = (() => {
  const can = 'showSaveFilePicker' in window && window === window.top;
  const NAME = '여행기록.json', DIRTY = 'departure:unsaved', LATER = 'departure:ask-later';
  const flag = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* 저장소를 못 쓰면 넘어간다 */ } return null; };
  let host, handle = null, state = 'none'; // none | ready | locked(허락 필요) | refused(거절) | missing(파일 없음) | failed(그 밖의 실패)
  let mergeFirst = false, savedAt = null, timer = 0, queue = Promise.resolve();

  /* 파일을 기억해 두는 곳 */
  const db = (mode, fn) => new Promise((ok, no) => {
    const q = indexedDB.open('departure', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('kv');
    q.onerror = () => no(q.error);
    q.onsuccess = () => {
      const t = q.result.transaction('kv', mode), r = fn(t.objectStore('kv'));
      t.oncomplete = () => { q.result.close(); ok(r.result); };
      t.onerror = t.onabort = () => { q.result.close(); no(t.error); };
    };
  });
  const set = s => { state = s; host.changed(); };

  async function read(h) {
    const text = await (await h.getFile()).text();
    return text.trim() ? host.parse(text) : {};
  }
  // 파일을 지웠을 때 나는 오류 이름은 기기마다 달라서, 이름을 믿지 않고 허락과 파일을 직접 확인한다
  async function fail(e) {
    let p = 'granted';
    try { p = await handle.queryPermission({ mode: 'readwrite' }); } catch { /* 아래에서 실패로 다룬다 */ }
    if (e.name === 'NotAllowedError' && p === 'prompt') return set('locked');
    let gone = e.name === 'NotFoundError';
    if (!gone) try { await handle.getFile(); } catch { gone = true; }
    set(p === 'denied' ? 'refused' : gone ? 'missing' : 'failed');
    host.broken();
  }
  function write() {
    clearTimeout(timer);
    return queue = queue.then(async () => {
      if (!handle || state === 'locked' || state === 'refused') return;
      try {
        if (mergeFirst) { host.merge(await read(handle)); mergeFirst = false; }
        const text = host.text(), out = await handle.createWritable();
        await out.write(text);
        await out.close();
        if (host.text() === text) flag(DIRTY, null);
        savedAt = new Date();
        set('ready');
      } catch (e) {
        console.warn('파일 저장 실패', e);
        await fail(e);
      }
    });
  }
  // 누르는 동작 안에서 불러야 허락 창이 뜬다
  async function unlock() {
    try { set(await handle.requestPermission({ mode: 'readwrite' }) === 'granted' ? 'ready' : 'refused'); }
    catch (e) { if (e.name === 'SecurityError') return set('locked'); return fail(e); } // SecurityError: 누르는 동작 밖에서 불림
    if (state === 'ready') await write();
  }
  async function use(h) {
    handle = h;
    mergeFirst = false;
    state = 'ready';
    try { await db('readwrite', s => s.put(h, 'file')); } catch (e) { console.warn('파일을 기억하지 못함', e); }
  }

  return {
    can,
    get state() { return state; },
    get name() { return handle?.name || ''; },
    get savedAt() { return savedAt; },
    get unsaved() { return !!flag(DIRTY); },
    async start(h, fresh) {
      host = h;
      addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && flag(DIRTY)) write(); });
      if (!can) return;
      try { handle = await db('readonly', s => s.get('file')) || null; } catch { handle = null; }
      if (!handle) return;
      mergeFirst = fresh; // 브라우저 기록만 비어 있으면 파일을 덮어쓰지 않고 먼저 합친다
      let p = 'prompt';
      try { p = await handle.queryPermission({ mode: 'readwrite' }); } catch { /* 아래에서 다시 묻는다 */ }
      set(p === 'granted' ? 'ready' : 'locked');
      if (state !== 'ready') return;
      if (fresh || flag(DIRTY)) return write();
      try { await handle.getFile(); } catch { set('missing'); } // 그사이 파일을 지웠으면 바로 알린다
    },
    /* 기록이 바뀔 때마다 부른다 */
    touch() {
      flag(DIRTY, '1');
      navigator.storage?.persist?.().catch(() => {});
      if (!handle) {
        const day = new Date().toDateString();
        if (can && flag(LATER) !== day) { flag(LATER, day); host.ask(); }
        return host.changed();
      }
      if (state === 'locked') return unlock();
      clearTimeout(timer);
      timer = setTimeout(write, 500);
    },
    unlock,
    /* 새 파일 만들기 */
    async create(busy) {
      const h = await showSaveFilePicker({ suggestedName: NAME, types: [{ description: '여행 기록', accept: { 'application/json': ['.json'] } }] });
      busy();
      await use(h);
      await write();
      return state === 'ready';
    },
    /* 전에 쓰던 파일을 골라 기록을 합치고 이어서 저장 */
    async open(busy) {
      const [h] = await showOpenFilePicker();
      busy();
      const old = await read(h); // 여행 기록이 아니면 여기서 멈춘다
      if (await h.requestPermission({ mode: 'readwrite' }) !== 'granted') { host.merge(old); return false; }
      host.merge(old);
      await use(h);
      await write();
      return state === 'ready';
    },
    /* 파일에 바로 쓸 수 없는 곳: 내려받기, 골라서 불러오기 */
    download() {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([host.text()], { type: 'application/json' }));
      a.download = `여행기록-${host.today()}.json`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      flag(DIRTY, null);
      host.changed();
    },
    async load(file) { host.merge(host.parse(await file.text())); }
  };
})();
