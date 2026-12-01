/* ---------- 私人課程包：從私人 GitHub repo 讀取「書」，只存在這台裝置 ----------
   - 設定（repo、token）與課程包內容存在 localStorage；音檔存在 IndexedDB。
   - 這個檔案在 app.js 之前執行：先把已下載的書併進 THEMES / UNITS，app.js 就會照常長出書架、地圖與單元。
   - 課程包 repo 的結構：content/<書>/theme.json、content/<書>/uNNN.json、audio/<名稱>.(m4a|mp3|wav|…)（音檔選用；章的 listen.audio 寫名稱，沒寫就用章 id）。 */
const Pack = (() => {
  const KEY = 'bobo-pack-v1', CFG = 'bobo-pack-cfg', DB = 'bobo-pack-audio';
  const AUDIO_RE = /^audio\/([\w-]+)\.(m4a|mp3|wav|ogg|aac|webm|mp4)$/i;
  const MIME = { m4a: 'audio/mp4', mp4: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', aac: 'audio/aac', webm: 'audio/webm' };
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const BUILTIN_THEMES = THEMES.map(t => t.id), BUILTIN_BASES = THEMES.map(t => t.idBase), BUILTIN_UNITS = UNITS.map(u => u.id);
  let data = get(KEY);

  /* 啟動時把已下載的書併進內建資料（id 與內建重複的一律略過，避免蓋掉公開的書） */
  if (data && Array.isArray(data.themes) && Array.isArray(data.units)) {
    data.themes.forEach(t => { if (BUILTIN_THEMES.indexOf(t.id) < 0) THEMES.push(Object.assign({}, t, { private: true })); });
    data.units.filter(u => BUILTIN_UNITS.indexOf(u.id) < 0 && data.themes.some(t => t.id === u.theme))
      .sort((a, b) => a.n - b.n).forEach(u => UNITS.push(u));
    THEMES.sort((a, b) => (a.order || 99) - (b.order || 99));
  }

  /* ---- GitHub API ---- */
  function cfg() { return get(CFG) || {}; }
  async function gh(c, path, raw) {
    const r = await fetch('https://api.github.com/repos/' + c.repo + path, {
      headers: { Authorization: 'Bearer ' + c.token, Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      cache: 'no-store'
    });
    if (!r.ok) {
      const why = { 401: 'token 無效或已過期', 403: 'token 沒有讀取這個 repo 的權限，或請求次數超過上限', 404: '找不到這個 repo（名稱打錯，或 token 沒有授權這個 repo）' }[r.status] || ('GitHub 回應 ' + r.status);
      throw new Error(why);
    }
    return raw ? r : r.json();
  }
  const enc = p => p.split('/').map(encodeURIComponent).join('/');

  /* ---- 檢查格式（規則同 build.py，網址可省略） ---- */
  function check(themes, units) {
    const err = [];
    themes.forEach(t => {
      ['id', 'order', 'icon', 'title', 'sub', 'idBase', 'intro', 'channel', 'videos', 'official'].forEach(k => { if (!(k in t)) err.push('書 ' + t.id + ' 缺少 ' + k); });
      if (BUILTIN_THEMES.indexOf(t.id) >= 0) err.push('書 ' + t.id + ' 的 id 和內建的書重複');
      if (BUILTIN_BASES.indexOf(t.idBase) >= 0 || t.idBase % 100 || t.idBase < 100 || t.idBase > 800) err.push('書 ' + t.id + ' 的 idBase 必須是沒用過的 100 的倍數');
      const TU = units.filter(u => u.theme === t.id).sort((a, b) => a.n - b.n);
      if (!TU.length) err.push('書 ' + t.id + ' 沒有單元');
      TU.forEach(u => {
        if (u.id !== 'u' + (t.idBase + u.n) || !/^u\d{1,3}$/.test(u.id)) err.push(u.id + '：id 必須是 u + (idBase + n)');
        if (!Array.isArray(u.cards) || !u.cards.length) err.push(u.id + '：沒有學習卡片');
        if (!Array.isArray(u.questions) || !u.questions.length) err.push(u.id + '：沒有題目');
        (u.questions || []).forEach((q, i) => { if (['choice', 'tf', 'fill'].indexOf(q.type) < 0) err.push(u.id + ' 第 ' + (i + 1) + ' 題：type 不對'); });
        if (!u.lab || typeof Labs === 'undefined' || !Labs[u.lab.type]) err.push(u.id + '：實作類型「' + (u.lab && u.lab.type) + '」不存在');
        (u.cards || []).forEach(c => { if (c.fig && !/^\s*<svg/i.test(c.fig)) err.push(u.id + '：卡片圖片必須是 SVG'); });
      });
      (t.chapters || []).forEach(c => {
        if (!c.id || !c.title || !Array.isArray(c.units)) err.push('書 ' + t.id + ' 的章需要 id、title、units');
        else c.units.forEach(x => { if (!TU.some(u => u.id === x)) err.push('章 ' + c.id + '：單元 ' + x + ' 不存在'); });
        if (c.listen && (typeof c.listen.prompt !== 'string' || !Array.isArray(c.listen.sources))) err.push('章 ' + c.id + '：listen 需要 sources 與 prompt');
      });
      TU.forEach((u, i) => { if (!(u.n >= 1 && u.n <= 99) || (i && TU[i - 1].n === u.n)) err.push(u.id + '：n 必須是 1~99 且不重複'); });
    });
    return err;
  }

  /* ---- 下載／更新課程包 ---- */
  async function sync(c, onStep) {
    const step = m => onStep && onStep(m);
    step('連線到 GitHub…');
    const info = await gh(c, '');
    if (!info.private) throw new Error('這個 repo 是公開的。課程包必須放在 Private repo，請先到 GitHub 把它改成 Private。');
    const ref = c.ref || info.default_branch;
    const tree = await gh(c, '/git/trees/' + encodeURIComponent(ref) + '?recursive=1');
    const files = (tree.tree || []).filter(f => f.type === 'blob');
    const themePaths = files.filter(f => /^content\/[^/]+\/theme\.json$/.test(f.path));
    const unitPaths = files.filter(f => /^content\/[^/]+\/u\d{1,3}\.json$/.test(f.path));
    if (!themePaths.length) throw new Error('repo 裡找不到 content/<書>/theme.json');
    const readJSON = async f => {
      const r = await gh(c, '/contents/' + enc(f.path) + '?ref=' + encodeURIComponent(ref), true);
      try { return JSON.parse(await r.text()); } catch (e) { throw new Error(f.path + ' 不是正確的 JSON'); }
    };
    const themes = [], units = [];
    let k = 0; const total = themePaths.length + unitPaths.length;
    for (const f of themePaths.concat(unitPaths)) {
      step('下載內容 ' + (++k) + ' / ' + total);
      const j = await readJSON(f), dir = f.path.split('/')[1];
      if (/theme\.json$/.test(f.path)) { if (j.id !== dir) throw new Error(f.path + '：id 必須等於資料夾名稱'); themes.push(j); }
      else units.push(Object.assign(j, { theme: dir }));
    }
    const err = check(themes, units);
    if (err.length) throw new Error('課程包格式有問題：\n' + err.slice(0, 8).join('\n'));
    const audio = {};
    files.forEach(f => { const m = AUDIO_RE.exec(f.path); if (m) audio[m[1]] = { path: f.path, sha: f.sha, size: f.size }; });
    const next = { repo: c.repo, ref, at: new Date().toISOString(), themes, units, audio };
    localStorage.setItem(KEY, JSON.stringify(next));
    data = next; // 接著自動下載音檔時要用新的版本資訊
    return next;
  }

  /* ---- 音檔（IndexedDB 快取） ---- */
  function idb() {
    return new Promise((ok, no) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('a');
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
  }
  async function idbDo(mode, fn) {
    const db = await idb();
    return new Promise((ok, no) => { const tx = db.transaction('a', mode), req = fn(tx.objectStore('a')); tx.oncomplete = () => { db.close(); ok(req && req.result); }; tx.onerror = () => { db.close(); no(tx.error); }; });
  }
  const audioKey = a => data.repo + ':' + a.path + ':' + a.sha;
  const audioInfo = key => (data && data.audio && data.audio[key]) || null;
  async function cachedAudio(key) {
    const a = audioInfo(key); if (!a) return null;
    try { const b = await idbDo('readonly', s => s.get(audioKey(a))); return b ? URL.createObjectURL(b) : null; } catch (e) { return null; }
  }
  async function downloadAudio(key, mustStore) {
    const a = audioInfo(key), c = cfg(); if (!a) throw new Error('找不到音檔 ' + key);
    if (!c.token) throw new Error('請先在「私人課程包」設定 token');
    const r = await gh(Object.assign({}, c, { repo: data.repo }), '/contents/' + enc(a.path) + '?ref=' + encodeURIComponent(data.ref), true);
    const ext = a.path.split('.').pop().toLowerCase();
    const blob = new Blob([await r.arrayBuffer()], { type: MIME[ext] || 'audio/mpeg' });
    try {
      await idbDo('readwrite', s => { const req = s.openCursor(); req.onsuccess = () => { const cur = req.result; if (!cur) return; if (String(cur.key).indexOf(data.repo + ':' + a.path + ':') === 0) cur.delete(); cur.continue(); }; return req; });
      await idbDo('readwrite', s => s.put(blob, audioKey(a)));
    } catch (e) { if (mustStore) throw new Error('裝置空間不足，存不下音檔'); /* 空間不足時仍可播放這一次 */ }
    return URL.createObjectURL(blob);
  }
  /* 更新課程包後自動下載音檔：已經存在而且沒有變更的（同一個 sha）直接略過；repo 裡已刪掉的舊音檔順便清掉 */
  async function syncAudio(onStep) {
    const step = m => onStep && onStep(m), A = (data && data.audio) || {};
    const order = []; (data.themes || []).forEach(t => (t.chapters || []).forEach(c => { const k = (c.listen && c.listen.audio) || c.id; if (A[k] && order.indexOf(k) < 0) order.push(k); }));
    const names = order.concat(Object.keys(A).filter(k => order.indexOf(k) < 0)); // 照章節順序下載，前面的章先能聽
    const res = { got: 0, skip: 0, fail: [] };
    if (!names.length) return res;
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { }
    let have = [];
    try { have = (await idbDo('readonly', s => s.getAllKeys())).map(String); } catch (e) { }
    const need = names.filter(k => have.indexOf(audioKey(A[k])) < 0);
    res.skip = names.length - need.length;
    const mb = need.reduce((t, k) => t + (A[k].size || 0), 0) / 1048576;
    for (let i = 0; i < need.length; i++) {
      step('下載音檔 ' + (i + 1) + ' / ' + need.length + '：' + need[i] + '（這次共約 ' + Math.max(1, Math.round(mb)) + ' MB' + (res.skip ? '；' + res.skip + ' 個沒有變更，略過' : '') + '）');
      try { await downloadAudio(need[i], true); res.got++; } catch (e) { res.fail.push(need[i] + '：' + e.message); }
    }
    try {
      const keep = names.map(k => audioKey(A[k]));
      await idbDo('readwrite', s => { const req = s.openCursor(); req.onsuccess = () => { const cur = req.result; if (!cur) return; if (keep.indexOf(String(cur.key)) < 0) cur.delete(); cur.continue(); }; return req; });
    } catch (e) { }
    return res;
  }

  function clear() {
    localStorage.removeItem(KEY); localStorage.removeItem(CFG);
    try { indexedDB.deleteDatabase(DB); } catch (e) { }
  }

  return {
    get data() { return data; }, cfg,
    saveCfg(c) { localStorage.setItem(CFG, JSON.stringify(c)); },
    sync, syncAudio, clear, audioInfo, cachedAudio, downloadAudio
  };
})();
