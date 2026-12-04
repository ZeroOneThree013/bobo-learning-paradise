/* ---------- 狀態與進度 ---------- */
const LS_KEY = 'bobo-lab-v1';
const FB_KEY = 'bobo-feedback-queue';
function loadState() {
  try { const j = JSON.parse(localStorage.getItem(LS_KEY)); if (j && j.v === 1 && j.u) return j; } catch (e) { }
  return { v: 1, u: {} };
}
let S = loadState();
function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) { } if (typeof Acct !== 'undefined') Acct.dirty(); }
function U(id) { return S.u[id] || (S.u[id] = { learn: false, quizDone: false, lab: false, badged: false, q: {} }); }

// 工作用的單元資料（雲端題庫成功時，會換掉對應單元的題目）
const UN = UNITS.map(u => Object.assign({}, u, { questions: u.questions.slice() }));
// THEMES（每本書的資料）由 build.py 從 content/<主題>/theme.json 產生；這裡只放「規劃中」的占位卡與輔助函式
const COMING = { id: 'next', icon: '🌱', title: '更多主題', sub: '小博正在整理下一本書' };
const themeById = {}; THEMES.forEach(t => { themeById[t.id] = t; });
// 有分章的書照章節順序排（例如 W1 的節排在 W2 前面），沒分章的照 n 排
const themeUnits = tid => {
  const L = UN.filter(u => u.theme === tid), t = themeById[tid];
  if (!t || !(t.chapters || []).length) return L;
  const pos = {}; t.chapters.forEach((c, ci) => c.units.forEach((id, k) => { pos[id] = ci * 1000 + k; }));
  const key = u => (u.id in pos ? pos[u.id] : 1e6 + u.n);
  return L.slice().sort((a, b) => key(a) - key(b));
};
const themeOf = u => themeById[u.theme];
const videoOf = u => { const t = themeOf(u); return t.videos[u.video || 0] || t.videos[0]; };
const byId = {}; UN.forEach(u => { byId[u.id] = u; });
/* 每本書可在 theme.json 的 labels 覆寫介面用語；沒寫就用原本（影片＋官方文件）的說法 */
const LABEL_DEFAULT = { sup: '官方補充', ref: '官方', cardLink: '官方怎麼說', sortTitle: '把程式行排成正確順序', learnTip: '有不懂的地方，點「官方怎麼說」看原文喔！', videos: '影片', official: '官方資料' };
const L = (t, k) => ((t && t.labels) || {})[k] || LABEL_DEFAULT[k];
const lnk = (u, t) => u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(t) + '</a>' : esc(t);
/* 章（選用）：theme.json 的 chapters 把幾個單元組成一章（例如一週），音檔在章的開頭聽一次，單元顯示成「5-1」這種小節編號 */
const chapOf = u => (themeOf(u).chapters || []).find(c => c.units.indexOf(u.id) >= 0) || null;
const chapUnits = c => c.units.map(id => byId[id]).filter(Boolean);
const secNo = u => { const c = chapOf(u); return c ? c.no + '-' + (c.units.indexOf(u.id) + 1) : String(u.n); };
const chapKey = (t, c) => 'c:' + t.id + ':' + c.id;
/* 卡片示意圖：fig 是一段 SVG（只接受 <svg>，並拿掉 script 與事件屬性） */
function safeSVG(s) {
  s = String(s || '').trim();
  if (!/^<svg[\s>]/i.test(s)) return '';
  return s.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/(href\s*=\s*["']?)\s*javascript:/gi, '$1#');
}
const LISTEN_KEY = 'bobo-listened';
const listened = id => { try { return !!(JSON.parse(localStorage.getItem(LISTEN_KEY)) || {})[id]; } catch (e) { return false; } };
function markListened(id) { try { const m = JSON.parse(localStorage.getItem(LISTEN_KEY)) || {}; m[id] = 1; localStorage.setItem(LISTEN_KEY, JSON.stringify(m)); } catch (e) { } }
let cloud = 'off'; // off | loading | ok | fail

const qid = (u, i) => u.id + '-q' + (i + 1);
const qmax = q => (q.type === 'fill' ? 2 : 1);
const umax = u => u.questions.reduce((s, q) => s + qmax(q), 0);
function ustars(u) { const st = U(u.id).q; return u.questions.reduce((s, q, i) => s + (st[qid(u, i)] || 0), 0); }
const unitDone = u => { const x = U(u.id); return !!(x.learn && x.quizDone && x.lab); };
const unitIdx = id => UN.findIndex(u => u.id === id);

/* ---------- 小博 ---------- */
const Mascot = {
  timer: null,
  init() {
    $('#dock').innerHTML = '<div class="bubble empty" id="bubble" aria-live="polite"></div><div class="bobo idle" id="bobo"><img id="bimg" alt="小博（Bobo）吉祥物" src="' + MASCOT.happy + '"><button class="dtoggle" type="button" id="dtoggle" aria-label="收起小博" title="收起／展開小博">×</button></div>';
    $('#dtoggle').onclick = () => { const d = $('#dock'), m = d.classList.toggle('min'); const t = $('#dtoggle'); t.textContent = m ? '📖' : '×'; t.setAttribute('aria-label', m ? '展開小博' : '收起小博'); };
  },
  set(mood) {
    const bobo = $('#bobo'), img = $('#bimg');
    if (!bobo) return;
    img.src = MASCOT[mood] || MASCOT.happy;
    bobo.className = 'bobo';
    bobo.querySelectorAll('.star,.drop').forEach(n => n.remove());
    void bobo.offsetWidth;
    bobo.className = 'bobo ' + (mood === 'happy' ? 'idle' : (mood === 'think' ? '' : mood));
    if (mood === 'cheer') {
      ['⭐', '✨', '🌟', '✨'].forEach((s, i) => {
        const n = document.createElement('span'); n.className = 'star'; n.textContent = s;
        n.style.left = (10 + i * 32) + 'px'; n.style.top = (10 + (i % 2) * 24) + 'px'; n.style.animationDelay = (i * .12) + 's';
        bobo.appendChild(n); setTimeout(() => n.remove(), 1600);
      });
    }
    if (mood === 'sad') {
      const n = document.createElement('span'); n.className = 'drop'; n.textContent = '💧';
      bobo.appendChild(n); setTimeout(() => n.remove(), 1700);
    }
    clearTimeout(this.timer);
    if (mood !== 'happy') this.timer = setTimeout(() => this.set('happy'), mood === 'think' ? 9000 : 5000);
  },
  say(text, mood) {
    const b = $('#bubble');
    if (b && text) { b.textContent = text; b.classList.remove('empty'); clearTimeout(this.btimer); this.btimer = setTimeout(() => this.hide(), 6000); }
    this.set(mood || 'happy');
  },
  hide() { const b = $('#bubble'); if (b) b.classList.add('empty'); }
};
const CHEER = ['答對了！太棒了！', '小博好開心，你學得好快！', '漂亮！繼續保持～', '就是這樣，你真的懂了！'];
const SAD = ['沒關係，錯誤也是學習的一部分。', '差一點點！小博陪你再看一次。', '別灰心，我們看看哪裡不一樣。'];
const THINK = ['嗯～這題有點難，看看提示吧。', '小博也在想…你一定可以的！'];

/* ---------- 小元件 ---------- */
function toast(msg) {
  $$('.toast').forEach(n => n.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
}
function showModal(html) {
  closeModal();
  const m = document.createElement('div'); m.className = 'modal'; m.id = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  m.innerHTML = '<div class="card">' + html + '</div>';
  document.body.appendChild(m);
  const f = m.querySelector('textarea,button'); if (f) f.focus();
}
function closeModal() { const m = $('#modal'); if (m) m.remove(); }

/* ---------- 頁首 ---------- */
function renderTop() {
  const tot = UN.reduce((s, u) => s + ustars(u), 0), max = UN.reduce((s, u) => s + umax(u), 0);
  const h = location.hash.replace(/^#\/?/, '').split('/')[0];
  const cur = k => (h === k ? ' aria-current="page"' : '');
  $('#top').innerHTML = '<div class="top-in"><a class="brand" href="#/"><img src="' + MASCOT.happy + '" alt=""><span>BoBo 學習樂園<small>和小博一起學新知</small></span></a>' +
    '<nav aria-label="主選單"><a href="#/"' + cur('') + '>主題書架</a><a href="#/badges"' + cur('badges') + '>我的成就</a><a href="#/about"' + cur('about') + '>關於與來源</a></nav>' +
    '<div class="top-tools"><span class="pill" title="目前累積的星星">⭐ ' + tot + ' / ' + max + '</span>' + (typeof Acct !== 'undefined' ? Acct.chip() : '') + '</div></div>';
}

/* ---------- 路由 ---------- */
let Q = null;           // 目前的作答狀態
const LI = {};          // 各單元目前的學習卡片
let labTeardown = null;

function render(keepScroll) {
  if (labTeardown) { labTeardown(); labTeardown = null; }
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  renderTop();
  const app = $('#app');
  app.style.animation = 'none'; void app.offsetWidth; app.style.animation = '';
  if (parts[0] === 'u' && byId[parts[1]]) unitView(byId[parts[1]], parts[2] || 'learn');
  else if (parts[0] === 'badges') badgesView();
  else if (parts[0] === 'about') aboutView();
  else if (parts[0] === 'pack') packView();
  else if (parts[0] === 'commute' && themeById[parts[1]]) Commute.view(themeById[parts[1]]);
  else if (parts[0] === 'c' && themeById[parts[1]] && (themeById[parts[1]].chapters || []).some(c => c.id === parts[2])) chapterView(themeById[parts[1]], themeById[parts[1]].chapters.find(c => c.id === parts[2]));
  else if (parts[0] === 't' && themeById[parts[1]]) mapView(themeById[parts[1]]);
  else themeHome();
  document.title = 'BoBo 學習樂園';
  if (!keepScroll) window.scrollTo(0, 0);
}

/* ---------- 首頁 ---------- */
function mapView(t) {
  const TU = themeUnits(t.id);
  const m = TU.reduce((s, u) => s + [U(u.id).learn, U(u.id).quizDone, U(u.id).lab].filter(Boolean).length, 0);
  const pct = Math.round(m / (TU.length * 3) * 100);
  const done = TU.filter(unitDone).length;
  const next = TU.find(u => !unitDone(u)) || TU[0];
  const stat = pct === 0 ? '還沒開始，我們從' + ((t.chapters || []).length ? ' ' + secNo(TU[0]) + ' ' : '第 1 單元') + '出發吧！' : (done === TU.length ? '全部單元完成了，你是小博的得意門生！' : '已完成 ' + done + ' 個單元，繼續加油！');
  $('#app').innerHTML =
    '<div class="crumb"><a href="#/">← 所有主題</a></div>' +
    '<section class="card hero"><img class="pic" src="' + MASCOT.happy + '" alt="小博（Bobo）揮手打招呼">' +
    '<div><h1>' + t.icon + ' ' + esc(t.title) + '</h1>' +
    '<p>' + esc(t.intro) + ((t.chapters || []).length ? '（目前 ' + t.chapters.length + ' 章、' + TU.length + ' 節），' : '（目前共 ' + TU.length + ' 個單元），') + ((t.chapters || []).length ? '每一章先 <strong>🎧 聽音檔</strong>，每個小節再' : '每個單元都') + '有 <strong>📖 學習</strong>、<strong>✅ 驗證</strong>、<strong>🛠 實作</strong>，並對照 ' + esc(t.official.name) + '。</p>' +
    '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="整體進度"><i style="width:' + pct + '%"></i></div>' +
    '<p class="muted" style="margin:.4em 0 .9em">整體進度 ' + pct + '%　' + stat + '</p>' +
    '<div class="row"><a class="btn" href="#/u/' + next.id + '">' + (pct === 0 ? '🚀 從 ' + secNo(TU[0]) + ' 開始' : '▶ 繼續：' + secNo(next) + ' ' + next.title) + '</a>' + (Commute.has(t) ? '<a class="btn sec" href="#/commute/' + t.id + '">🚗 通勤連續聽</a>' : '') + '<a class="btn sec" href="#/about">關於與來源</a></div></div></section>' +
    '<h2 style="margin:22px 4px 10px">🗺️ 學習地圖</h2>' + tocHTML(t) + chaptersHTML(t) + '<div class="grid">' +
    TU.filter(u => !chapOf(u)).map(u => {
      const x = U(u.id);
      return '<a class="card unit" href="#/u/' + u.id + '"><span class="no" aria-hidden="true">' + u.n + '</span><span class="ic" aria-hidden="true">' + u.icon + '</span>' +
        '<h3>' + esc(u.title) + '</h3><span class="muted" style="font-size:.9rem">' + esc(u.sub) + '</span>' +
        '<span class="pips"><span class="pip' + (x.learn ? ' on' : '') + '">' + (x.learn ? '✔ ' : '') + '學習</span><span class="pip' + (x.quizDone ? ' on' : '') + '">' + (x.quizDone ? '✔ ' : '') + '驗證</span><span class="pip' + (x.lab ? ' on' : '') + '">' + (x.lab ? '✔ ' : '') + '實作</span></span>' +
        '<span class="stars">⭐ ' + ustars(u) + ' / ' + umax(u) + '</span>' +
        (unitDone(u) ? '<span class="medal" title="已獲得徽章" aria-label="已獲得徽章">' + u.icon + '</span>' : '') + '</a>';
    }).join('') + '</div>';
  Mascot.say(pct === 0 ? '這是「' + t.title + '」的學習地圖，從 ' + secNo(TU[0]) + ' 開始吧！' : '歡迎回來！要不要接著學「' + next.title + '」？', 'happy');
}

function tocHTML(t) {
  const cs = t.chapters || []; if (cs.length < 4) return '';
  return '<details class="tsect toc" id="toc"><summary><span class="ttl">📑 章節目錄</span><span class="muted">共 ' + cs.length + ' 章，點一下直接跳到該章</span></summary><div class="tocgrid">' + cs.map(c => {
    const CU = chapUnits(c), done = CU.filter(unitDone).length, all = CU.length && done === CU.length;
    return '<button type="button" class="tocitem' + (all ? ' done' : '') + '" data-act="toc" data-id="' + esc(c.id) + '"><span class="ic" aria-hidden="true">' + (c.icon || '📘') + '</span><span class="tt">' + esc(c.title) + '</span><span class="muted">' + (all ? '✔ ' : '') + done + '/' + CU.length + '</span></button>';
  }).join('') + '</div></details>';
}
function chaptersHTML(t) {
  return (t.chapters || []).map(c => {
    const CU = chapUnits(c), done = CU.filter(unitDone).length;
    const m = CU.reduce((s, u) => s + [U(u.id).learn, U(u.id).quizDone, U(u.id).lab].filter(Boolean).length, 0), pct = CU.length ? Math.round(m / (CU.length * 3) * 100) : 0;
    const heard = listened(chapKey(t, c));
    return '<section class="card chap" id="chap-' + esc(c.id) + '"><div class="chead"><span class="ic" aria-hidden="true">' + (c.icon || '📘') + '</span><div><h3>' + esc(c.title) + '</h3>' + (c.sub ? '<p class="muted">' + esc(c.sub) + '</p>' : '') + '</div>' + ((t.chapters || []).length >= 4 ? '<button type="button" class="totoc" data-act="totoc">↑ 目錄</button>' : '') + '</div>' +
      (c.listen ? '<a class="chlisten' + (heard ? ' on' : '') + '" href="#/c/' + t.id + '/' + c.id + '">🎧 ' + (heard ? '本章音檔（已聽過）' : '先聽本章音檔') + '<span>→</span></a>' : '') +
      '<div class="secs">' + CU.map(u => {
        const x = U(u.id);
        return '<a class="secrow' + (unitDone(u) ? ' done' : '') + '" href="#/u/' + u.id + '"><b>' + secNo(u) + '</b><span class="st">' + u.icon + ' ' + esc(u.title) + '</span>' +
          '<span class="pips"><span class="pip' + (x.learn ? ' on' : '') + '">學</span><span class="pip' + (x.quizDone ? ' on' : '') + '">驗</span><span class="pip' + (x.lab ? ' on' : '') + '">實</span></span><span class="stars">⭐ ' + ustars(u) + '/' + umax(u) + '</span></a>';
      }).join('') + '</div>' +
      '<div class="bar" aria-label="本章進度"><i style="width:' + pct + '%"></i></div><p class="muted" style="margin:.3em 0 0;font-size:.85rem">本章進度 ' + pct + '%・完成 ' + done + ' / ' + CU.length + ' 節</p></section>';
  }).join('');
}
function chapterView(t, c) {
  const CU = chapUnits(c), first = CU.find(u => !unitDone(u)) || CU[0];
  $('#app').innerHTML = '<div class="crumb"><a href="#/t/' + t.id + '">← 學習地圖</a></div>' +
    '<section class="card"><h1>' + (c.icon || '📘') + ' ' + esc(c.title) + '</h1>' + (c.sub ? '<p class="muted" style="margin-top:-.2em">' + esc(c.sub) + '</p>' : '') +
    '<p>這一章有 ' + CU.length + ' 節：' + CU.map(u => '<a href="#/u/' + u.id + '">' + secNo(u) + ' ' + esc(u.title) + '</a>').join('、') + '。先聽完音檔抓大方向，再一節一節學。</p>' +
    (c.listen ? listenBlock(c.listen, c.listen.audio || c.id, chapKey(t, c), first ? '#/u/' + first.id : '#/t/' + t.id, first ? '聽完了！開始 ' + secNo(first) + ' →' : '聽完了！回地圖 →') : '<p class="muted">這一章沒有音檔。</p>') +
    '</section>';
  if (c.listen) mountListen(c.listen.audio || c.id);
  if (c.listen && Commute.has(t)) $('#app section.card').insertAdjacentHTML('beforeend', '<p class="muted" style="margin:.8em 0 0">要通勤時一次連續聽完整本？到 <a href="#/commute/' + t.id + '">🚗 通勤專區</a>。</p>');
  Mascot.say('先聽音檔抓大方向，再去翻卡片，印象會更深！', 'happy');
}

function themeHome() {
  const card = t => {
    const TU = themeUnits(t.id), done = TU.filter(unitDone).length;
    const tot = TU.reduce((s, u) => s + ustars(u), 0), max = TU.reduce((s, u) => s + umax(u), 0);
    return '<a class="card unit" href="#/t/' + t.id + '"><span class="ic" aria-hidden="true">' + t.icon + '</span><h3>' + esc(t.title) + (t.private ? ' <span class="sup">🔐 私人</span>' : '') + '</h3><span class="muted" style="font-size:.9rem">' + esc(t.sub) + '</span>' +
      '<span class="pips"><span class="pip on">' + TU.length + ' 個單元</span><span class="pip' + (done === TU.length ? ' on' : '') + '">已完成 ' + done + '</span></span><span class="stars">⭐ ' + tot + ' / ' + max + '</span></a>';
  };
  $('#app').innerHTML =
    '<section class="card hero"><img class="pic" src="' + MASCOT.happy + '" alt="小博（Bobo）揮手打招呼">' +
    '<div><h1>歡迎來到 BoBo 學習樂園！</h1>' +
    '<p>我是智慧之書「小博」。每個主題都是一本書，裡面分成小單元，用 <strong>📖 學習</strong>、<strong>✅ 驗證</strong>、<strong>🛠 實作</strong> 三步驟學會它。先挑一本書吧！</p></div></section>' +
    '<h2 style="margin:22px 4px 10px">📚 主題書架</h2><div class="grid">' +
    THEMES.map(card).join('') +
    '<div class="card unit" style="opacity:.75" aria-label="規劃中的主題"><span class="ic" aria-hidden="true">' + COMING.icon + '</span><h3>' + esc(COMING.title) + '</h3><span class="muted" style="font-size:.9rem">' + esc(COMING.sub) + '</span><span class="pips"><span class="pip">規劃中</span></span></div></div>' +
    (THEMES.some(t => t.private)
      ? '<a class="packbar" href="#/pack"><span class="pi" aria-hidden="true">🔐</span><span class="pt"><strong>管理私人課程包</strong><span class="muted">更新內容、下載新的音檔</span></span><span class="btn sec sm">管理 →</span></a>'
      : '<a class="packbar" href="#/pack"><span class="pi" aria-hidden="true">🔐</span><span class="pt"><strong>私人課程包</strong><span class="muted">把只給自己看的書，從私人 GitHub repo 下載到這台裝置</span></span><span class="btn sm">設定 →</span></a>');
  Mascot.say('嗨！我是小博，今天想翻開哪一本書？', 'happy');
}

/* ---------- 單元頁 ---------- */
function unitView(u, tab) {
  if (['learn', 'quiz', 'lab'].indexOf(tab) < 0) tab = 'learn';
  const x = U(u.id), i = unitIdx(u.id);
  const TU = themeUnits(u.theme), ti = TU.indexOf(u), prev = TU[ti - 1], next = TU[ti + 1], th = themeOf(u), vd = videoOf(u), ch = chapOf(u), word = ch ? '節' : '單元';
  const tabs = [['learn', '📖 學習', x.learn], ['quiz', '✅ 驗證', x.quizDone], ['lab', '🛠 實作', x.lab]];
  let body = '';
  if (tab === 'learn') body = learnHTML(u);
  else if (tab === 'quiz') body = quizHTML(u);
  else body = labFrameHTML(u);
  $('#app').innerHTML =
    '<div class="crumb"><a href="#/t/' + u.theme + '">← 學習地圖</a><span class="muted">' + (ch ? esc(ch.title) : '單元 ' + u.n + (TU[TU.length - 1].n === TU.length ? ' / ' + TU.length : '')) + '</span><span class="sp"></span>' +
    (prev ? '<a class="btn sec sm" href="#/u/' + prev.id + '">← 上一' + word + '</a>' : '') + (next ? '<a class="btn sec sm" href="#/u/' + next.id + '">下一' + word + ' →</a>' : '') + '</div>' +
    '<section class="card"><h1>' + u.icon + ' ' + secNo(u) + (ch ? ' ' : '. ') + esc(u.title) + '</h1><p class="muted" style="margin-top:-.2em">' + esc(u.sub) + '</p>' +
    (ch && ch.listen && !listened(chapKey(th, ch)) ? '<a class="chlisten" href="#/c/' + th.id + '/' + ch.id + '">🎧 還沒聽本章音檔？先聽再學，會比較好懂<span>→</span></a>' : '') +
    '<div class="tabs" role="tablist">' + tabs.map(t => '<a class="tab" role="tab" href="#/u/' + u.id + '/' + t[0] + '"' + (t[0] === tab ? ' aria-current="page"' : '') + '>' + t[1] + (t[2] ? '<span class="done">完成</span>' : '') + '</a>').join('') + '</div>' +
    '<div id="tabbody">' + body + '</div>' +
    '<p class="muted" style="margin-top:18px;font-size:.85rem">' + (th.credit ? esc(th.credit).replace('{video}', lnk(vd.url, vd.title)) : '內容整理自影片《' + lnk(vd.url, vd.title) + '》（' + esc(th.channel.name) + '），並對照 ' + esc(th.official.name) + '補充。') + '</p></section>';
  if (tab === 'learn') hydrateMath();
  if (tab === 'learn') Mascot.say(L(th, 'learnTip'), 'happy');
  if (tab === 'quiz' && Q && Q.uid === u.id && Q.i === 0 && Q.phase === 'ask') Mascot.say('準備好了嗎？慢慢想，小博在旁邊。', 'happy');
  if (tab === 'lab') { mountLab(u); }
}

/* ---- 學習 ---- */
function learnHTML(u) {
  const n = u.cards.length, i = Math.min(LI[u.id] || 0, n - 1), c = u.cards[i];
  const th = themeOf(u), title = c.sup ? c.t.replace(/^(官方)?補充：/, '') : c.t;
  return '<div class="pager"><article aria-live="polite"><h2>' + esc(title) + (c.sup ? '<span class="sup">' + esc(L(th, 'sup')) + '</span>' : '') + '</h2>' + (c.fig ? '<figure class="fig">' + safeSVG(c.fig) + (c.figCap ? '<figcaption>' + esc(c.figCap) + '</figcaption>' : '') + '</figure>' : '') + md(c.body) + (c.code ? codeHTML(c.code) : '') + vizHTML(u.id, i) +
    (c.url ? '<p><a class="btn sec sm" target="_blank" rel="noopener" href="' + c.url + '">🔎 ' + esc(c.label || L(th, 'cardLink')) + '</a></p>' : '') + '</article></div>' +
    '<div class="dots" role="group" aria-label="學習卡片">' + u.cards.map((_, k) => '<button class="dot" type="button" data-act="card" data-i="' + k + '" aria-label="第 ' + (k + 1) + ' 張卡片"' + (k === i ? ' aria-current="true"' : '') + '></button>').join('') + '</div>' +
    '<p class="muted" style="text-align:center;margin:0">第 ' + (i + 1) + ' / ' + n + ' 張<span class="fliphint">　·　<span class="t-touch">左右滑動翻頁</span><span class="t-desk">按 ← → 或觸控板左右滑翻頁</span></span></p>' +
    '<div class="row end" style="margin-top:12px">' + (i > 0 ? '<button class="btn sec" type="button" data-act="card" data-i="' + (i - 1) + '">← 上一張</button>' : '') +
    (i < n - 1 ? '<button class="btn" type="button" data-act="card" data-i="' + (i + 1) + '">下一張 →</button>' : '<button class="btn mint" type="button" data-act="learned">我懂了！去驗證 →</button>') + '</div>';
}

/* ---- 學習卡片翻頁：像翻書。手機左右滑；電腦按 ← →、觸控板左右滑；按鈕和圓點也有翻頁動畫 ---- */
const reduceMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const NOSWIPE = 'pre,input,select,textarea,audio,video,[data-noswipe]';
let flipBusy = false;
function cardIdx(u) { return Math.min(LI[u.id] || 0, u.cards.length - 1); }
function spine(a) { // 書脊在左邊；立體感以畫面上看得到的這段為中心，長卡片翻頁時才不會整片往上翹
  const r = a.getBoundingClientRect(), y = Math.min(Math.max(innerHeight / 2 - r.top, 0), r.height);
  return 'left ' + Math.round(y) + 'px';
}
function pageTop() { // 翻到新的一頁時，從這頁的開頭讀起
  const a = $('.pager'); if (!a) return;
  const top = a.getBoundingClientRect().top - (($('#top') || {}).offsetHeight || 0) - 12;
  if (top < 0) window.scrollBy(0, top);
}
function lastCardNudge() {
  const b = $('[data-act=learned]');
  if (b) { b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); }
  Mascot.say('這是最後一張了，按「我懂了！去驗證」吧！', 'think');
}
function flipTo(u, k) {
  const n = u.cards.length, i = cardIdx(u), art = $('.pager article');
  if (flipBusy || k === i || k < 0 || k >= n) return false;
  const next = k > i, still = reduceMotion() || !art;
  const show = () => {
    LI[u.id] = k; flipBusy = false; renderKeep(); pageTop();
    const a = $('.pager article');
    if (a && !still) { if (!next) a.style.transformOrigin = spine(a); a.classList.add(next ? 'in-next' : 'in-prev'); a.addEventListener('animationend', () => { a.classList.remove('in-next', 'in-prev'); a.style.transformOrigin = ''; }, { once: true }); }
  };
  if (still) { show(); return true; }
  flipBusy = true;
  // 下一頁：這一頁沿著左邊的書脊翻過去；上一頁：這一頁淡出，上一頁再從左邊翻回來
  art.style.transformOrigin = spine(art);
  art.style.transition = next ? 'transform .26s ease-in, opacity .26s ease-in' : 'transform .14s ease-in, opacity .14s ease-in';
  art.style.transform = next ? 'perspective(1400px) rotateY(-80deg)' : 'translateX(12px)';
  art.style.opacity = next ? '.15' : '0';
  setTimeout(show, next ? 250 : 130);
  return true;
}
function flipBy(d) {
  const u = curUnit(); if (!u || !$('.pager')) return;
  const k = cardIdx(u) + d;
  if (k >= u.cards.length) { lastCardNudge(); return; }
  flipTo(u, k);
}
(function swipe() {
  let g = null, eatClick = 0;
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || !e.isPrimary || flipBusy) return;
    const pg = e.target.closest && e.target.closest('.pager'); if (!pg || e.target.closest(NOSWIPE)) return;
    g = { x: e.clientX, y: e.clientY, t: Date.now(), dx: 0, on: false, art: pg.querySelector('article'), w: pg.offsetWidth || 1, id: e.pointerId };
  });
  document.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.on) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { g = null; return; } // 在上下捲動，不是翻頁
      if (Math.abs(dx) < 10) return;
      g.on = true; g.art.style.transition = 'none';
    }
    const u = curUnit(); if (!u) return;
    const i = cardIdx(u), canNext = i < u.cards.length - 1, canPrev = i > 0;
    g.dx = dx; const r = Math.min(Math.abs(dx) / g.w, 1);
    if (dx < 0 && canNext) { g.art.style.transformOrigin = g.org || (g.org = spine(g.art)); g.art.style.transform = 'perspective(1400px) rotateY(' + (-r * 80) + 'deg)'; g.art.style.opacity = String(1 - r * .6); }
    else if (dx > 0 && canPrev) { g.art.style.transform = 'translateX(' + dx * .45 + 'px)'; g.art.style.opacity = String(1 - r * .7); }
    else g.art.style.transform = 'translateX(' + dx * .25 + 'px)'; // 第一頁或最後一頁：拉不動
  });
  const end = e => {
    if (!g || e.pointerId !== g.id) return;
    const s = g; g = null; if (!s.on) return;
    eatClick = Date.now();
    const u = curUnit(); if (!u) return;
    const i = cardIdx(u), v = Math.abs(s.dx) / Math.max(Date.now() - s.t, 1);
    const go = e.type === 'pointerup' && (Math.abs(s.dx) > Math.min(90, s.w * .22) || (v > .45 && Math.abs(s.dx) > 30));
    const k = i + (s.dx < 0 ? 1 : -1);
    if (go && k >= 0 && k < u.cards.length) { flipTo(u, k); return; }
    s.art.style.transition = 'transform .2s ease-out, opacity .2s ease-out'; s.art.style.transform = ''; s.art.style.opacity = '';
    if (go && k >= u.cards.length) lastCardNudge();
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('click', e => { if (Date.now() - eatClick < 350 && e.target.closest && e.target.closest('.pager')) { e.preventDefault(); e.stopPropagation(); } }, true);
  // 觸控板左右滑（也擋掉瀏覽器「左右滑回上一頁」）
  let acc = 0, lock = false, idle = 0;
  document.addEventListener('wheel', e => {
    const pg = e.target.closest && e.target.closest('.pager');
    if (!pg || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || e.target.closest(NOSWIPE)) return;
    e.preventDefault();
    clearTimeout(idle); idle = setTimeout(() => { acc = 0; lock = false; }, 220);
    if (lock) return;
    acc += e.deltaX;
    if (Math.abs(acc) > 60) { lock = true; flipBy(acc > 0 ? 1 : -1); acc = 0; }
  }, { passive: false });
})();

/* ---- 聆聽：章（chapters）的 listen。先聽 NotebookLM 音檔抓大方向，再一節一節學 ---- */
function listenBlock(ls, key, mark, nextHref, nextLabel) {
  const a = typeof Pack !== 'undefined' ? Pack.audioInfo(key) : null;
  return '<div id="audiobox" class="panel" data-key="' + esc(key) + '" style="margin:.4em 0 1em">' +
    (a ? '<p class="muted" style="margin:0">音檔準備中…</p>'
       : '<p style="margin:0">這一章還沒有音檔。照下面的來源和 prompt 到 NotebookLM 產生「語音摘要」，下載後命名為 <code>' + esc(key) + '.m4a</code>（或 .mp3、.wav），放進私人 repo 的 <code>audio/</code> 資料夾，再到 <a href="#/pack">私人課程包</a> 按「更新」。</p>') +
    '</div>' +
    '<h3>📚 這段音檔參考的內容</h3><p class="muted" style="margin-top:-.2em">在 NotebookLM 只勾選這些來源：</p>' +
    '<ul class="srclist">' + ls.sources.map(x => '<li>' + md(x).replace(/^<p>|<\/p>$/g, '') + '</li>').join('') + '</ul>' +
    '<h3>📝 NotebookLM 語音摘要 prompt</h3><p class="muted" style="margin-top:-.2em">在 Studio 點「語音摘要」旁的自訂，貼上這段：</p>' +
    codeHTML(ls.prompt, 'wrap') +
    '<div class="row end" style="margin-top:12px"><button class="btn mint" type="button" data-act="listened" data-mark="' + esc(mark) + '" data-go="' + esc(nextHref) + '">' + esc(nextLabel) + '</button></div>';
}
function audioTag(url) { return '<audio controls preload="metadata" src="' + url + '" style="width:100%"></audio><p class="muted" style="margin:.4em 0 0;font-size:.85rem">已存在這台裝置，離線也能聽。</p>'; }
async function mountListen(key) {
  const box = $('#audiobox'), a = typeof Pack !== 'undefined' ? Pack.audioInfo(key) : null;
  if (!box || !a) return;
  const url = await Pack.cachedAudio(key);
  if (!$('#audiobox')) return;
  if (url) { box.innerHTML = audioTag(url); return; }
  box.innerHTML = '<p style="margin:0 0 .6em">音檔約 ' + Math.max(0.1, a.size / 1048576).toFixed(1) + ' MB，第一次要先下載到這台裝置。</p><button class="btn sm" type="button" data-act="audio-dl">⬇ 下載音檔</button>';
}
async function downloadAudioUI(key, el) {
  el.disabled = true; el.textContent = '下載中…';
  try {
    const url = await Pack.downloadAudio(key);
    const box = $('#audiobox'); if (box) box.innerHTML = audioTag(url);
  } catch (e) { el.disabled = false; el.textContent = '⬇ 再試一次'; toast('下載失敗：' + e.message); }
}

/* ---------- 🚗 通勤專區：整本書的章音檔照順序連續播放 ----------
   一個不放進頁面的 <audio> 一路播下去：換頁不會中斷；鎖螢幕後可以用耳機、鎖定畫面的按鈕暫停、跳下一章（Media Session）。
   聽完一章自動標記「已聽過」並接著播下一章；停下來的位置記在 localStorage，下次從那裡繼續。 */
const Commute = (() => {
  const KEY = 'bobo-commute', DUR = 'bobo-commute-dur', RATES = [1, 1.25, 1.5, 1.75, 2];
  /* 兩個播放器輪流：一個正在播，另一個先把下一章準備好。
     Android 鎖螢幕後，一章「播完」的那一刻系統會凍結網頁，等到「ended」才去載下一章就接不上；
     所以改成：上一章還在播（網頁還醒著）、剩約 1 秒時，就讓準備好的下一章先開始播（無縫交接）。 */
  const mk = () => { const a = new Audio(); a.preload = 'auto'; a.setAttribute('playsinline', ''); return a; };
  const A = mk(), B = mk(); let el = A, sb = B;
  let list = [], tid = null, i = -1, urls = {}, saved = 0, lastPos = -1, want = false, handing = false;
  const stats = { hand: 0, ended: 0 };
  const on = (ev, fn) => [A, B].forEach(a => a.addEventListener(ev, e => { if (a === el) fn(e); }));
  const get = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };
  const set = (k, o) => { try { localStorage.setItem(k, JSON.stringify(o)); } catch (e) { } };
  const st = () => get(KEY), put = o => set(KEY, Object.assign(st(), o));
  const rate = () => (RATES.indexOf(st().rate) >= 0 ? st().rate : 1);
  const mmss = x => { x = Math.max(0, Math.floor(x || 0)); const h = Math.floor(x / 3600), m = Math.floor(x % 3600 / 60), s = x % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
  const keyOf = c => (c.listen && c.listen.audio) || c.id;
  const tracksOf = t => (typeof Pack === 'undefined' ? [] : (t.chapters || []).filter(c => c.listen && Pack.audioInfo(keyOf(c))).map(c => ({ c, key: keyOf(c), a: Pack.audioInfo(keyOf(c)) })));
  const durKey = tr => tr.key + ':' + tr.a.sha;
  const cur = () => list[i] || null;

  async function urlFor(tr) {
    if (urls[tr.key]) return urls[tr.key];
    let u = await Pack.cachedAudio(tr.key);
    if (!u) u = await Pack.downloadAudio(tr.key);
    return (urls[tr.key] = u);
  }
  function save(force) {
    const tr = cur(); if (!tr || !tid) return;
    const now = Date.now(); if (!force && now - saved < 4000) return; saved = now;
    put({ tid, key: tr.key, t: Math.floor(el.currentTime || 0) });
  }
  function meta() {
    const tr = cur(); if (!tr || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: tr.c.title, artist: 'BoBo 學習樂園・通勤專區', album: themeById[tid] ? themeById[tid].title : '',
        artwork: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] });
    } catch (e) { }
  }
  function posState() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState || !isFinite(el.duration)) return;
    try { navigator.mediaSession.setPositionState({ duration: el.duration, playbackRate: el.playbackRate, position: Math.min(el.currentTime, el.duration) }); } catch (e) { }
  }
  // 播放被擋住時自動重試幾次，不要靜靜停掉
  function tryPlay(a, n) {
    n = n || 0;
    a.play().then(() => { a.playbackRate = rate(); setState(); }).catch(() => {
      if (a === el && want && n < 8) setTimeout(() => { if (a === el && want && a.paused) tryPlay(a, n + 1); }, 600 * (n + 1));
      else if (a === el) { paint('按 ▶ 繼續播放'); ui(); }
    });
  }
  function setState() { if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = el.paused ? 'paused' : 'playing'; } catch (e) { } } }
  function prepNext() { // 讓待命的播放器先載好下一章
    const k = i + 1; if (k >= list.length) return;
    urlFor(list[k]).then(u => { if (i + 1 === k && sb.src !== u) { sb.src = u; sb.playbackRate = rate(); try { sb.load(); } catch (e) { } } }).catch(() => { });
  }
  function handoff() { // 上一章還在播時，就換下一章上場
    if (handing || !want || i + 1 >= list.length) return false;
    const nx = list[i + 1], u = urls[nx.key];
    if (!u || sb.src !== u || sb.readyState < 2) return false;
    handing = true; stats.hand++;
    const old = el, prev = cur();
    markListened(chapKey(themeById[tid], prev.c));
    sb.playbackRate = rate(); try { sb.currentTime = 0; } catch (e) { }
    el = sb; sb = old; i++;
    old.pause();
    tryPlay(el, 0);
    lastPos = -1; meta(); put({ tid, key: nx.key, t: 0 }); setState(); ui();
    const bar = $('#cm-seek'); if (bar) { bar.max = 1; bar.value = 0; }
    prepNext(); handing = false;
    return true;
  }
  /* 播第 k 章。網址已經準備好時同步設定 src 再 play()，鎖螢幕時接下一章才不會被系統擋 */
  async function start(k, at) {
    if (k < 0 || k >= list.length) return;
    i = k; const tr = list[k]; ui();
    let u = urls[tr.key];
    if (!u) {
      paint('準備音檔中…');
      try { u = await urlFor(tr); } catch (e) { toast('「' + tr.c.title + '」無法播放：' + e.message); if (i === k && k + 1 < list.length) start(k + 1, 0); return; }
      if (i !== k) return;
    }
    if (el.src !== u) { el.src = u; lastPos = -1; const bar = $('#cm-seek'), tm = $('#cm-time'); if (bar) { bar.max = 1; bar.value = 0; } if (tm) tm.textContent = mmss(at || 0) + ' / --:--'; }
    el.playbackRate = rate();
    if (at) { const seek = () => { try { el.currentTime = at; } catch (e) { } }; if (el.readyState >= 1) seek(); else el.addEventListener('loadedmetadata', seek, { once: true }); }
    want = true; tryPlay(el, 0);
    meta(); put({ tid, key: tr.key, t: at || 0 });
    prepNext();
  }
  function resumeAt() {
    const s = st(), k = s.tid === tid && s.key ? list.findIndex(tr => tr.key === s.key) : -1;
    return k >= 0 ? { k, t: s.t || 0 } : { k: 0, t: 0 };
  }
  function toggle() {
    if (!cur()) { const r = resumeAt(); start(r.k, r.t); return; }
    if (el.paused) { want = true; tryPlay(el, 0); } else { want = false; el.pause(); }
  }
  function skip(d) {
    if (!cur()) { toggle(); return; }
    if (d < 0 && el.currentTime > 5) { el.currentTime = 0; return; }
    const k = i + d; if (k >= 0 && k < list.length) start(k, 0);
  }
  const jump = s => { if (cur() && isFinite(el.duration)) el.currentTime = Math.min(Math.max(el.currentTime + s, 0), Math.max(el.duration - .5, 0)); };
  function cycleRate() { const r = RATES[(RATES.indexOf(rate()) + 1) % RATES.length]; put({ rate: r }); el.playbackRate = r; ui(); total(); }

  on('ended', () => { // 平常已經在快結束時交接過了；這裡是交接沒成功時的備援
    const tr = cur(); if (!tr) return; stats.ended++;
    markListened(chapKey(themeById[tid], tr.c));
    if (i + 1 < list.length) start(i + 1, 0);
    else { want = false; put({ key: null, t: 0 }); setState(); ui(); paint('🎉 整本都聽完了！'); if ($('#cm')) Mascot.say('通勤時間也聽完一整本，太厲害了！', 'cheer'); }
  });
  on('timeupdate', () => {
    save(false);
    if (isFinite(el.duration) && el.duration - el.currentTime <= 1.0 * rate() && el.duration > 3) handoff();
    const sec = Math.floor(el.currentTime); if (sec === lastPos) return; lastPos = sec;
    const bar = $('#cm-seek'), tm = $('#cm-time');
    if (bar && isFinite(el.duration) && document.activeElement !== bar) { bar.max = Math.floor(el.duration); bar.value = sec; }
    if (tm) tm.textContent = mmss(el.currentTime) + ' / ' + (isFinite(el.duration) ? mmss(el.duration) : '--:--');
    if (sec % 5 === 0) posState();
  });
  ['play', 'pause', 'loadedmetadata', 'ratechange'].forEach(ev => on(ev, () => { if (ev === 'pause') save(true); if (ev === 'loadedmetadata') { lastPos = -1; el.dispatchEvent(new Event('timeupdate')); } setState(); ui(); posState(); }));
  // 載入失敗或卡住：重試，不要停在那裡
  on('error', () => { if (want && cur()) { delete urls[cur().key]; const k = i, t = el.currentTime || 0; setTimeout(() => { if (i === k && want) start(k, t); }, 1200); } });
  on('stalled', () => { if (want) setTimeout(() => { if (want && !el.paused && el.readyState < 3) { const t = el.currentTime; try { el.load(); el.currentTime = t; el.play().catch(() => { }); } catch (e) { } } }, 4000); });
  // 解鎖螢幕、回到畫面時，如果應該在播卻停了，自動補播
  document.addEventListener('visibilitychange', () => { if (!document.hidden && want && cur() && el.paused) tryPlay(el, 0); });
  // 同時只播一個：頁面上其他音檔開始播時，通勤播放器先暫停；反過來也一樣
  document.addEventListener('play', e => { if (e.target !== el && e.target.tagName === 'AUDIO') el.pause(); }, true);
  on('play', () => { document.querySelectorAll('audio').forEach(a => { if (a !== el) a.pause(); }); });
  if ('mediaSession' in navigator) {
    const h = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch (e) { } };
    h('play', () => { if (cur()) { want = true; tryPlay(el, 0); } else toggle(); }); h('pause', () => { want = false; el.pause(); });
    h('previoustrack', () => skip(-1)); h('nexttrack', () => skip(1));
    h('seekbackward', d => jump(-((d && d.seekOffset) || 15))); h('seekforward', d => jump((d && d.seekOffset) || 30));
    h('seekto', d => { if (d && isFinite(d.seekTime)) el.currentTime = d.seekTime; });
  }

  /* ---- 畫面 ---- */
  function paint(msg) { const m = $('#cm-msg'); if (m) m.textContent = msg || ''; }
  function ui() {
    const box = $('#cm'); if (!box || !list.length) return;
    const tr = cur(), playing = !el.paused && !!tr, dur = get(DUR);
    $('#cm-now').textContent = tr ? tr.c.title : '還沒開始';
    $('#cm-play').textContent = playing ? '⏸' : '▶';
    $('#cm-play').setAttribute('aria-label', playing ? '暫停' : '播放');
    $('#cm-rate').textContent = '速度 ' + rate() + '×';
    if (playing) paint('');
    box.querySelectorAll('.cmrow').forEach((r, k) => {
      const x = list[k]; if (!x) return;
      const heard = listened(chapKey(themeById[tid], x.c)), d = dur[durKey(x)];
      r.classList.toggle('on', k === i);
      r.querySelector('.cmd').textContent = (k === i && playing ? '▶ 播放中・' : '') + (heard ? '✔ 聽過・' : '') + (d ? mmss(d) : Math.max(1, Math.round(x.a.size / 1048576)) + ' MB');
    });
  }
  function total() {
    const t = $('#cm-total'); if (!t) return;
    const dur = get(DUR), known = list.filter(x => dur[durKey(x)]), sum = known.reduce((s, x) => s + dur[durKey(x)], 0);
    t.textContent = list.length + ' 章' + (list.length && known.length === list.length ? '・全部約 ' + mmss(sum) + (rate() !== 1 ? '（' + rate() + '× 約 ' + mmss(sum / rate()) + '）' : '') : '');
  }
  async function durations() { // 讀出每章長度，算出整本要聽多久
    const dur = get(DUR);
    for (const tr of list) {
      if (dur[durKey(tr)]) continue;
      const u = await Pack.cachedAudio(tr.key); if (!u) continue;
      const d = await new Promise(ok => { const a = new Audio(); a.preload = 'metadata'; a.onloadedmetadata = () => ok(a.duration); a.onerror = () => ok(0); a.src = u; setTimeout(() => ok(0), 8000); });
      if (d && isFinite(d)) { dur[durKey(tr)] = Math.round(d); set(DUR, dur); }
      if (!$('#cm')) return;
      ui(); total();
    }
  }
  function view(t) {
    if (tid !== t.id) { if (cur()) { want = false; el.pause(); } tid = t.id; i = -1; }
    list = tracksOf(t);
    const r = resumeAt(), s = st();
    $('#app').innerHTML = '<div class="crumb"><a href="#/t/' + t.id + '">← 學習地圖</a></div>' +
      '<section class="card" id="cm"><h1>🚗 通勤專區</h1><p class="muted" style="margin-top:-.2em">' + t.icon + ' ' + esc(t.title) + '・<span id="cm-total">' + list.length + ' 章</span></p>' +
      (list.length ? '<p>按一次播放，就會<strong>照章節順序一章接一章</strong>播下去。可以鎖螢幕、把手機收進口袋，用耳機或鎖定畫面的按鈕暫停、跳下一章。聽完的章會自動標成「已聽過」，下次打開從停下來的地方繼續。</p>' +
        '<div class="panel cmnow"><p class="muted" style="margin:0">現在播放</p><p id="cm-now" class="cmtitle">還沒開始</p>' +
        '<input id="cm-seek" type="range" min="0" max="1" value="0" step="1" aria-label="播放進度"><p id="cm-time" class="muted cmtime">0:00 / --:--</p>' +
        '<div class="cmctl"><button class="btn sec" type="button" data-cm="prev" aria-label="上一章">⏮</button><button class="btn sec" type="button" data-cm="back" aria-label="倒退 15 秒">↺15</button>' +
        '<button class="btn cmplay" id="cm-play" type="button" data-cm="toggle" aria-label="播放">▶</button>' +
        '<button class="btn sec" type="button" data-cm="fwd" aria-label="快轉 30 秒">30↻</button><button class="btn sec" type="button" data-cm="next" aria-label="下一章">⏭</button></div>' +
        '<div class="row" style="justify-content:center;margin-top:10px"><button class="btn sec sm" id="cm-rate" type="button" data-cm="rate" aria-label="切換播放速度">速度 1×</button></div>' +
        '<p id="cm-msg" class="muted" style="text-align:center;margin:.4em 0 0">' + (cur() ? '' : (s.tid === t.id && s.key && list[r.k] && list[r.k].key === s.key ? '上次聽到「' + esc(list[r.k].c.title) + '」' + (r.t ? ' ' + mmss(r.t) : '') + '，按 ▶ 從那裡繼續' : '按 ▶ 從第一章開始')) + '</p></div>' +
        '<h2 style="margin:18px 0 8px">播放順序</h2><p class="muted" style="margin-top:-.3em">點任何一章，就從那一章開始往下播。</p><ol class="cmlist">' +
        list.map((x, k) => '<li><button class="cmrow" type="button" data-cm="pick" data-k="' + k + '"><span class="cmt">' + esc(x.c.title) + '</span><span class="cmd muted"></span></button></li>').join('') + '</ol>'
        : '<p>這本書還沒有音檔。到 <a href="#/pack">私人課程包</a> 按「更新課程包」，音檔會自動下載。</p>') +
      '</section>';
    if (cur() && isFinite(el.duration)) { const bar = $('#cm-seek'); bar.max = Math.floor(el.duration); bar.value = Math.floor(el.currentTime); $('#cm-time').textContent = mmss(el.currentTime) + ' / ' + mmss(el.duration); }
    ui(); total();
    // 先把每章的音檔準備好：按 ▶ 時可以馬上播（iPhone 要在按下的當下開始播放），鎖螢幕時也能直接接下一章
    list.forEach(x => Pack.cachedAudio(x.key).then(u => { if (u && !urls[x.key]) urls[x.key] = u; }).catch(() => { }));
    durations();
    Mascot.say(list.length ? '按下播放就可以收起手機，我會一章一章播給你聽！' : '先把音檔放進課程包吧！', 'happy');
  }
  function act(a, b) {
    if (a === 'toggle') toggle();
    else if (a === 'prev') skip(-1);
    else if (a === 'next') skip(1);
    else if (a === 'back') jump(-15);
    else if (a === 'fwd') jump(30);
    else if (a === 'rate') cycleRate();
    else if (a === 'pick') { const k = +b.dataset.k; if (k === i && !el.paused) return; start(k, 0); }
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-cm]'); if (b) act(b.dataset.cm, b); });
  document.addEventListener('input', e => { if (e.target.id === 'cm-seek' && cur()) el.currentTime = +e.target.value; });
  return { view, has: t => tracksOf(t).length > 0, get el() { return el; }, stats };
})();

/* ---------- 私人課程包設定 ---------- */
function packView() {
  const c = Pack.cfg(), d = Pack.data;
  const books = d ? d.themes.map(t => t.icon + ' ' + esc(t.title) + '（' + d.units.filter(u => u.theme === t.id).length + ' 個單元）').join('、') : '';
  $('#app').innerHTML = '<div class="crumb"><a href="#/">← 所有主題</a></div><section class="card"><h1>🔐 私人課程包</h1>' +
    '<p>只給自己看的書放在<strong>私人</strong> GitHub repo，這裡用唯讀 token 把它下載到這台裝置。內容、token 和音檔都只存在這個瀏覽器，不會出現在公開網站。</p>' +
    (d ? '<div class="callout"><strong>目前的課程包</strong>：' + esc(d.repo) + '<br>' + books + '<br>音檔 ' + Object.keys(d.audio || {}).length + ' 個・更新於 ' + esc(new Date(d.at).toLocaleString('zh-TW')) + '</div>' : '') +
    '<div class="panel" style="margin-top:14px"><label class="fld">Repo（擁有者/名稱）<input id="pk-repo" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="帳號/私人repo名稱" value="' + esc(c.repo || '') + '"></label>' +
    '<label class="fld">Token（fine-grained，只讀這個 repo）<input id="pk-token" type="password" autocomplete="off" placeholder="github_pat_…" value="' + esc(c.token || '') + '"></label>' +
    '<label class="fld">分支（可空白，預設主分支）<input id="pk-ref" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" value="' + esc(c.ref || '') + '"></label>' +
    '<div class="row" style="margin-top:10px"><button class="btn" type="button" data-act="pack-sync">' + (d ? '🔄 更新課程包' : '⬇ 下載課程包') + '</button>' + (d || c.repo ? '<button class="btn sec" type="button" data-act="pack-clear">移除課程包與 token</button>' : '') + '</div>' +
    '<div id="pk-msg" style="margin-top:10px"></div></div>' +
    '<h2 style="margin-top:20px">怎麼建立 token</h2><p>GitHub → Settings → Developer settings → Personal access tokens → <strong>Fine-grained tokens</strong> → Generate new token：Repository access 選 <strong>Only select repositories</strong> 並只勾課程包 repo；Permissions 的 <strong>Contents</strong> 設為 <strong>Read-only</strong>。手機遺失時，到同一頁把 token 刪掉即可。</p>' +
    '<p class="muted">按「更新課程包」會一併下載音檔：第一次會下載全部（可能上百 MB，建議用 Wi-Fi），之後只下載有變更的，沒變的自動略過。</p>' +
    '<p class="muted">學習進度和其他書一樣存在這個瀏覽器；移除課程包不會刪掉進度。</p></section>';
  Mascot.say('私人的書只會放在你的裝置上喔！', 'happy');
}
async function packSyncUI(el) {
  const c = { repo: ($('#pk-repo').value || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$|\/$/g, ''), token: ($('#pk-token').value || '').trim(), ref: ($('#pk-ref').value || '').trim() };
  const msg = $('#pk-msg'), show = (h, cls) => { msg.innerHTML = '<div class="' + (cls || 'callout') + '">' + h + '</div>'; };
  if (!/^[\w.-]+\/[\w.-]+$/.test(c.repo)) { show('Repo 格式是「擁有者/名稱」，例如 帳號/私人repo名稱', 'warnbox'); return; }
  if (!c.token) { show('請貼上 token', 'warnbox'); return; }
  el.disabled = true;
  try {
    await Pack.sync(c, m => show(esc(m)));
    Pack.saveCfg(c);
    const r = await Pack.syncAudio(m => show(esc(m) + '<br><span class="muted">請先不要關掉這個頁面</span>'));
    const sum = '音檔：新下載 ' + r.got + ' 個' + (r.skip ? '、沒有變更略過 ' + r.skip + ' 個' : '');
    if (r.fail.length) {
      el.disabled = false;
      show('課程包已更新，但有 ' + r.fail.length + ' 個音檔沒下載成功：<br>' + r.fail.map(esc).join('<br>') + '<br>' + esc(sum) + '。再按一次「更新課程包」會只補下載失敗的。<div class="row" style="margin-top:8px"><button class="btn sm" type="button" data-act="reload-home">先回書架</button></div>', 'warnbox');
      return;
    }
    show('✔ 完成！' + esc(sum) + '。重新整理後書架會出現最新的內容…', 'okbox');
    setTimeout(() => { location.hash = '#/'; location.reload(); }, 1400);
  } catch (e) { el.disabled = false; show(esc(e.message).replace(/\n/g, '<br>'), 'warnbox'); }
}

/* ---- 驗證 ---- */
function newQ(uid) { return { uid, i: 0, res: [], phase: 'ask', tries: 0, hint: false, hintN: 0, msg: '', last: null, stars: 0, bi: false, wrongs: [] }; }
/* 題目有 zh（中文對照）時：答錯一次後改成中英對照 */
const zhOf = q => (q && q.zh && typeof q.zh === 'object') ? q.zh : null;
const zhLine = t => t ? '<div class="zh">' + esc(t) + '</div>' : '';
function officialBtns(u) {
  const pre = L(themeOf(u), 'ref');
  return (u.official || []).filter(o => o.url).slice(0, 3).map(o => '<a class="btn sec sm" target="_blank" rel="noopener" href="' + esc(o.url) + '">🔎 ' + esc(pre) + '：' + esc(o.label) + '</a>').join(' ');
}
function quizHTML(u) {
  if (!Q || Q.uid !== u.id) Q = newQ(u.id);
  const qs = u.questions; if (!qs.length) return '<p>這個單元還沒有題目。</p>';
  const tag = '<span class="pill" style="font-size:.78rem" title="題庫來源">題庫：' + (cloud === 'ok' ? '雲端' : '內建') + '</span>';
  if (Q.i >= qs.length) return resultHTML(u);
  const q = qs[Q.i];
  const dots = '<div class="qdots" aria-hidden="true">' + qs.map((_, k) => '<span class="qd ' + (k === Q.i ? 'cur' : (Q.res[k] || '')) + '"></span>').join('') + '</div>';
  let h = '<div class="qhead"><strong>第 ' + (Q.i + 1) + ' / ' + qs.length + ' 題</strong>' + dots + '<span class="sp"></span>' + tag + '</div>';
  const typeName = { choice: '單選題', tf: '是非題', fill: '填空題' }[q.type];
  const done = Q.phase === 'fb', zh = zhOf(q), bi = !!(zh && (Q.bi || (done && Q.res[Q.i] !== 'ok')));
  h += '<p class="muted" style="margin:0">' + typeName + (q.type === 'fill' ? '（最多 3 次機會）' : '') + (zh && q.type === 'choice' && !done && !Q.bi ? '・答錯會顯示中文，可以再答一次' : '') + '</p><div class="qtext">' + esc(q.q) + (bi ? zhLine(zh.q) : '') + '</div>';
  if (q.type === 'choice') {
    h += '<div class="opts">' + q.options.map((o, k) => {
      let cls = 'opt'; const was = Q.wrongs.indexOf(k) >= 0;
      if (done) { if (k === q.answer) cls += ' ok'; else if (k === Q.last || was) cls += ' bad'; } else if (was) cls += ' bad';
      const zo = bi && zh.options && zh.options[k] ? zhLine(zh.options[k]) : '';
      return '<button type="button" class="' + cls + '" data-act="opt" data-i="' + k + '"' + (done || was ? ' disabled' : '') + '><span class="k">' + 'ABCD'[k] + '</span><span>' + esc(o) + (done && k === q.answer ? '　✔' : '') + ((done && k === Q.last && k !== q.answer) || was ? '　✘' : '') + zo + '</span></button>';
    }).join('') + '</div>';
    if (Q.bi && !done) h += '<div class="fb bad" role="status"><b class="t">✘ 答錯了，題目改成中英對照，再答一次！（這題不會再得星）</b></div>';
  } else if (q.type === 'tf') {
    const mk = (v, label) => { let cls = 'opt'; if (done) { if (v === q.answer) cls += ' ok'; else if (v === Q.last) cls += ' bad'; } return '<button type="button" class="' + cls + '" data-act="tf" data-v="' + v + '"' + (done ? ' disabled' : '') + '>' + label + '</button>'; };
    h += '<div class="tfs">' + mk(true, '✔ 對') + mk(false, '✘ 錯') + '</div>';
  } else {
    const parts = q.code.split(/_{3,}/);
    const w = Math.max(6, Math.max.apply(null, q.answers.map(a => a.length)) + 2);
    const val = Q.last == null ? '' : esc(Q.last);
    const inp = '<input id="fillin" class="blank" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="答案" style="width:' + w + 'ch" value="' + val + '"' + (done ? ' disabled' : '') + '>';
    h += '<pre class="code fillcode"><code>' + parts.map(esc).join(inp) + '</code></pre>';
    if (bi && zh.code) h += '<div class="zh">' + esc(zh.code.replace(/_{3,}/g, '＿＿')) + '</div>';
    if (!done) {
      h += '<div class="row"><button class="btn" type="button" data-act="fillchk">檢查答案</button><button class="btn sec" type="button" data-act="fillhint">💡 看提示</button><span class="muted">第 ' + (Q.tries + 1) + ' 次嘗試</span></div>';
      if (Q.hintN > 0) h += '<div class="fb hint" role="status"><b class="t">💡 提示</b>' + q.hints.slice(0, Q.hintN).map((t, k) => '<div>' + (k + 1) + '. ' + esc(t) + '</div>').join('') + '</div>';
      if (Q.msg) h += '<div class="fb bad" role="status"><b class="t">✘ ' + esc(Q.msg) + '</b></div>';
    }
  }
  if (done) {
    const ok = Q.res[Q.i] === 'ok' || Q.res[Q.i] === 're';
    let head;
    if (q.type === 'fill') head = ok ? '✔ 答對了！' : '✘ 這題先公布答案：' + q.answers[0];
    else if (q.type === 'choice') head = ok ? (Q.wrongs.length ? '✔ 第二次答對了！' : '✔ 答對了！') : '✘ 答錯了，正確答案是 ' + 'ABCD'[q.answer];
    else head = ok ? '✔ 答對了！' : '✘ 答錯了，正確答案是「' + (q.answer ? '對' : '錯') + '」';
    h += '<div class="fb ' + (ok ? 'ok' : 'bad') + '" role="status"><b class="t">' + head + '　<span class="stars">+' + Q.stars + ' ⭐</span></b>' + esc(q.explain) + '</div>' +
      '<div class="row" style="margin-top:12px">' + officialBtns(u) + '<button class="btn sec sm" type="button" data-act="report">🚩 這題有問題</button><span class="sp"></span>' +
      '<button class="btn" type="button" data-act="qnext">' + (Q.i + 1 >= qs.length ? '看結果 →' : '下一題 →') + '</button></div>';
  }
  return h;
}
function resultHTML(u) {
  const qs = u.questions, max = umax(u), got = Q.res.reduce((s, r, k) => s + (Q.runStars ? (Q.runStars[k] || 0) : 0), 0), best = ustars(u);
  const good = got >= max * .7;
  return '<div class="result"><div class="big">⭐ ' + got + ' / ' + max + '</div><p>' + (good ? '太厲害了！這個單元你掌握得很好。' : '再複習一下學習卡片，下次一定更好！') + '</p>' +
    '<div class="qdots" style="justify-content:center;margin-bottom:10px">' + qs.map((_, k) => '<span class="qd ' + (Q.res[k] === 'ok' || Q.res[k] === 're' ? Q.res[k] : 'no') + '"></span>').join('') + '</div>' +
    '<p class="muted">歷史最高：⭐ ' + best + ' / ' + max + '（可以重做來刷新紀錄）</p>' +
    '<div class="row" style="justify-content:center"><button class="btn sec" type="button" data-act="qretry">🔁 再做一次</button><a class="btn" href="#/u/' + u.id + '/lab">去實作 🛠</a><a class="btn sec" href="#/t/' + u.theme + '">回學習地圖</a></div></div>';
}
function awardQ(u, stars) {
  const id = qid(u, Q.i), x = U(u.id);
  x.q[id] = Math.max(x.q[id] || 0, stars); save();
  Q.stars = stars; Q.runStars = Q.runStars || []; Q.runStars[Q.i] = stars;
}
function fillOK(input, answers, ci) {
  const norm = s => { s = String(s).replace(/\s+/g, ''); return ci ? s.toLowerCase() : s; };
  const a = norm(input);
  return answers.some(ans => {
    const t = norm(ans);
    if (a === t) return true;
    return !t.startsWith('\\') && a.startsWith('\\') && a.slice(1) === t;
  });
}
function afterAnswer(ok) {
  Q.res[Q.i] = ok ? (Q.wrongs.length ? 're' : 'ok') : 'no'; Q.phase = 'fb';
  Mascot.say(ok ? pick(CHEER) : pick(SAD), ok ? 'cheer' : 'sad');
  renderKeep();
}
function renderKeep() { const y = window.scrollY; render(true); window.scrollTo(0, y); }
function curUnit() { const p = location.hash.replace(/^#\/?/, '').split('/'); return byId[p[1]]; }

/* ---- 徽章 ---- */
function checkBadge(u) {
  const x = U(u.id);
  if (x.learn && x.quizDone && x.lab && !x.badged) {
    x.badged = true; save();
    const TU = themeUnits(u.theme), all = TU.every(k => U(k.id).badged);
    Mascot.say(all ? '你完成這本書的所有單元了！你是小博的得意門生！' : '解鎖徽章了！小博以你為榮！', 'cheer');
    showModal('<div class="badge-big" aria-hidden="true">' + (all ? '🎓' : u.icon) + '</div><h2>' + (all ? '你是「小博的得意門生」！' : '解鎖徽章：' + esc(u.title)) + '</h2><p>' +
      (all ? TU.length + ' 個單元全部完成，太了不起了！' : '學習、驗證、實作三個區塊都完成了。') + '</p><div class="row" style="justify-content:center"><button class="btn" type="button" data-act="close">太棒了！</button></div>');
  }
}

/* ---- 實作 ---- */
function labFrameHTML(u) {
  const lab = u.lab, x = U(u.id);
  return '<div class="task' + (x.lab ? ' ok' : '') + '" id="labtask">' + (x.lab ? '✔ 任務完成！' : '🎯 任務：') + ' ' + esc(lab.task) + '</div>' +
    '<div id="labroot"></div>' +
    '<p class="muted" style="margin-top:14px;font-size:.9rem">' + (themeOf(u).labNote || '') + ' ' + officialBtns(u) + '</p>';
}
function mountLab(u) {
  const root = $('#labroot'); if (!root) return;
  const api = {
    isDone: () => U(u.id).lab,
    done() {
      if (U(u.id).lab) return;
      U(u.id).lab = true; save(); renderTop();
      const t = $('#labtask'); if (t) { t.className = 'task ok'; t.textContent = '✔ 任務完成！ ' + u.lab.task; }
      const tabs = $$('.tab'); if (tabs[2] && !tabs[2].querySelector('.done')) tabs[2].insertAdjacentHTML('beforeend', '<span class="done">完成</span>');
      Mascot.say('任務完成！你動手做得很棒！', 'cheer'); toast('🛠 實作任務完成！');
      checkBadge(u);
    },
    say: (t, m) => Mascot.say(t, m),
    toast
  };
  const fn = Labs[u.lab.type];
  if (fn) { const r = fn(root, u, api); if (typeof r === 'function') labTeardown = r; }
  Mascot.say('動手試試看！做完任務小博會通知你。', 'think');
}

/* ---------- 成就與關於 ---------- */
function badgesView() {
  const tot = UN.reduce((s, u) => s + ustars(u), 0), max = UN.reduce((s, u) => s + umax(u), 0);
  const all = UN.every(u => U(u.id).badged);
  const sect = t => {
    const TU = themeUnits(t.id), ok = TU.every(u => U(u.id).badged);
    const st = TU.reduce((n, u) => n + ustars(u), 0), sm = TU.reduce((n, u) => n + umax(u), 0);
    return '<details class="tsect"><summary><span class="ttl">' + t.icon + ' ' + esc(t.title) + '</span><span class="muted">徽章 ' + TU.filter(u => U(u.id).badged).length + ' / ' + TU.length + '　⭐ ' + st + ' / ' + sm + (ok ? '　🎓' : '') + '</span></summary>' +
      (ok ? '<div class="callout"><strong>🎓 稱號：小博的得意門生</strong><br>你完成了這本書的所有單元，太厲害了！</div>' : '<div class="callout">' + TU.length + ' 個單元的徽章全部解鎖，就能獲得這本書的「小博的得意門生」稱號。</div>') +
      '<div class="scroll"><table class="prog" style="margin-top:12px"><thead><tr><th>單元</th><th>學習</th><th>驗證</th><th>實作</th><th>星星</th><th>徽章</th></tr></thead><tbody>' +
      TU.map(u => { const x = U(u.id); const c = v => v ? '✔' : '—'; return '<tr><td><a href="#/u/' + u.id + '">' + u.icon + ' ' + secNo(u) + '. ' + esc(u.title) + '</a></td><td>' + c(x.learn) + '</td><td>' + c(x.quizDone) + '</td><td>' + c(x.lab) + '</td><td>' + ustars(u) + '/' + umax(u) + '</td><td>' + (x.badged ? '<span aria-label="已解鎖">' + u.icon + '</span>' : '—') + '</td></tr>'; }).join('') +
      '</tbody></table></div></details>';
  };
  $('#app').innerHTML = '<section class="card"><h1>🏅 我的成就</h1>' +
    '<p>累積星星：<span class="stars">⭐ ' + tot + ' / ' + max + '</span>　已解鎖徽章：<strong>' + UN.filter(u => U(u.id).badged).length + ' / ' + UN.length + '</strong></p>' +
    THEMES.map(sect).join('') +
    '<h2 style="margin-top:20px">💾 備份與匯出</h2><p class="muted" style="margin-top:-.3em">進度預設存在這個瀏覽器。換裝置前可以下載備份，也可以登入 Google 帳號自動同步。</p>' +
    '<div class="row"><button class="btn sec sm" type="button" data-act="exp-json">⬇ 下載進度檔 (.json)</button><button class="btn sec sm" type="button" data-act="exp-csv">⬇ 下載成績表 (.csv)</button><button class="btn sec sm" type="button" data-act="imp">⬆ 載入進度檔</button><input id="impfile" type="file" accept=".json,application/json" hidden></div>' +
    (typeof Acct !== 'undefined' && Acct.enabled() ? '<p style="margin-top:10px">' + (Acct.s ? '已登入 <strong>' + esc(Acct.s.email) + '</strong>，進度會自動同步。<button class="btn sec sm" type="button" data-act="acct">帳號與寄信</button>' : '<button class="btn sm" type="button" data-act="acct">👤 登入並同步進度</button>') + '</p>' : '') +
    '<p style="margin-top:16px"><button class="btn sec sm" type="button" data-act="reset">重設所有進度</button></p></section>';
  Mascot.say(all ? '你是小博的得意門生！' : '一步一步來，徽章會越來越多喔！', all ? 'cheer' : 'happy');
}
function aboutView() {
  const st = { off: '目前使用內建題庫（尚未設定雲端題庫）', loading: '正在連線雲端題庫…', ok: '已載入雲端題庫（Google Sheet）', fail: '雲端題庫連線失敗，已自動改用內建題庫' }[cloud];
  const srcHTML = t => '<div class="tl"><p><strong>' + t.icon + ' ' + esc(t.title) + (t.private ? '（🔐 私人課程包，只存在這台裝置）' : '') + '</strong></p><p><strong>' + esc(L(t, 'videos')) + '：</strong>' + t.videos.map(v => lnk(v.url, v.title)).join('<br>') +
    '<br>' + (t.channel.url ? '頻道：' : '') + lnk(t.channel.url, t.channel.name) + '</p><p><strong>' + esc(L(t, 'official')) + '：</strong>' + lnk(t.official.url, t.official.name) + '</p></div>';
  $('#app').innerHTML = '<section class="card"><h1>ℹ️ 關於與來源</h1>' +
    '<p>BoBo 學習樂園是一個「學習 → 驗證 → 實作」的互動學習平台，目前有 ' + THEMES.length + ' 本書。作為作業作品，它是單一 <code>index.html</code>，用 Vibe Coding（和 AI 反覆討論與修改）完成。</p>' +
    '<h2>內容來源</h2>' + THEMES.map(srcHTML).join('') +
    '<p>所有學習卡片與題目，都是參考上述影片後用自己的話重新整理，並對照各主題的官方文件或參考資料補充（標示「官方補充」或「補充」的部分）。這不是官方教材，也沒有重製影片逐字稿；完整內容請看原影片與官方文件。</p>' +
    '<h2>🔐 私人課程包</h2><p>只給自己看的書（例如課堂筆記）可以放在私人 GitHub repo，再到 <a href="#/pack">私人課程包</a> 下載到這台裝置。內容不會出現在這個公開網站裡。</p>' +
    '<h2>吉祥物</h2><p>智慧之書——小博（Bobo）的圖片由 AI 生成：主角由 Gemini 生成，慶祝、安慰、思考三種表情由 ChatGPT 依主角延伸。</p>' +
    '<h2>題庫狀態</h2><p>' + st + '。雲端題庫連線失敗或逾時（約 5 秒）時，會自動使用內建的 ' + UN.reduce((s, u) => s + u.questions.length, 0) + ' 題。</p>' +
    '<h2>📱 加到手機主畫面</h2><p>Android（Chrome）：右上角選單 ⋮ → 「安裝應用程式」或「加到主畫面」。iPhone（Safari）：下方分享按鈕 → 「加入主畫面」。之後就能像 App 一樣從主畫面開啟。</p>' +
    '<h2>隱私</h2><p>預設不需登入，學習進度只存在你瀏覽器的 <code>localStorage</code>，不蒐集姓名或學號。題目回饋只記錄單元、題號、意見內容與時間。</p>' +
    '<p>如果你選擇「用 Google 登入」，系統只會記錄你的 Google 帳號 Email、暱稱與學習進度（存在作者的 Google Sheet），用來同步進度與把成績單寄給你本人；不會取得密碼，也不會寄信給其他人。想刪除資料請聯絡作者。</p></section>';
  Mascot.say('這裡是來源說明。想看原影片，點上面的連結！', 'happy');
}

/* ---------- 雲端題庫與回饋（選配） ---------- */
function rowToQ(r) {
  try {
    const type = String(r.type || '').trim().toLowerCase(), q = String(r.q || '').trim();
    if (!q) return null;
    const body = String(r.body == null ? '' : r.body), ans = String(r.answer == null ? '' : r.answer).trim();
    const hints = String(r.hints || '').split('||').map(s => s.trim()).filter(Boolean);
    const base = { q, explain: String(r.explain || '').trim() || '（沒有解析）' };
    if (type === 'choice') {
      const options = body.split('||').map(s => s.trim()).filter(Boolean), a = parseInt(ans, 10) - 1;
      if (options.length < 2 || !(a >= 0 && a < options.length)) return null;
      return Object.assign(base, { type: 'choice', options, answer: a });
    }
    if (type === 'tf') return Object.assign(base, { type: 'tf', answer: /^(對|是|true|t|yes|y|1)$/i.test(ans) });
    if (type === 'fill') {
      const answers = ans.split('||').map(s => s.trim()).filter(Boolean);
      if (!/_{3,}/.test(body) || !answers.length) return null;
      return Object.assign(base, { type: 'fill', code: body, answers, hints: hints.length ? hints : ['再想想看～'] });
    }
  } catch (e) { }
  return null;
}
function applyCloud(rows) {
  const by = {};
  rows.forEach(r => {
    let id = String(r.unit == null ? '' : r.unit).trim(); if (/^\d+$/.test(id)) id = 'u' + id;
    if (!byId[id]) return;
    const q = rowToQ(r); if (q) (by[id] = by[id] || []).push(q);
  });
  let n = 0;
  Object.keys(by).forEach(id => { byId[id].questions = by[id]; n += by[id].length; });
  return n;
}
async function loadCloud() {
  const url = (CONFIG.GAS_URL || '').trim();
  if (!url) { cloud = 'off'; return; }
  cloud = 'loading';
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'action=questions', { signal: ctl.signal });
    const j = await r.json();
    if (!j || !Array.isArray(j.questions)) throw new Error('format');
    const n = applyCloud(j.questions);
    cloud = n > 0 ? 'ok' : 'fail';
    if (n > 0) { Q = null; toast('已載入雲端題庫（' + n + ' 題）'); }
  } catch (e) { cloud = 'fail'; } finally { clearTimeout(t); }
  flushFeedback();
  const p = location.hash.replace(/^#\/?/, '').split('/');
  if (p[0] === 'about' || (p[0] === 'u' && p[2] === 'quiz')) renderKeep();
}
function queueFb(p) { try { const q = JSON.parse(localStorage.getItem(FB_KEY) || '[]'); q.push(p); localStorage.setItem(FB_KEY, JSON.stringify(q.slice(-30))); } catch (e) { } }
function postFb(p) {
  return fetch(CONFIG.GAS_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(p) });
}
async function flushFeedback() {
  if (!CONFIG.GAS_URL || cloud !== 'ok') return;
  let q = []; try { q = JSON.parse(localStorage.getItem(FB_KEY) || '[]'); } catch (e) { }
  if (!q.length) return;
  try { for (const p of q) await postFb(p); localStorage.removeItem(FB_KEY); } catch (e) { }
}
async function sendFeedback(p) {
  if (!CONFIG.GAS_URL || cloud === 'fail') { queueFb(p); toast('目前沒有連上雲端，意見先存在這台裝置。'); return; }
  try { await postFb(p); toast('已送出，謝謝你的回饋！'); } catch (e) { queueFb(p); toast('送出失敗，意見先存在這台裝置。'); }
}

/* ---------- 事件 ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, u = curUnit();
  if (act === 'toc') { const d = $('#toc'), c = document.getElementById('chap-' + el.dataset.id); if (d) d.open = false; if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (act === 'totoc') { const d = $('#toc'); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } return; }
  if (act === 'close') { closeModal(); return; }
  if (act === 'copy') { const t = el.parentElement.querySelector('code').textContent; copyText(t).then(ok => { el.textContent = ok ? '已複製 ✔' : '請手動複製'; setTimeout(() => { el.textContent = '複製'; }, 1500); }); return; }
  if (act === 'reset') {
    showModal('<h2>要重設所有進度嗎？</h2><p>星星、徽章與完成紀錄都會被清除，無法復原。' + (typeof Acct !== 'undefined' && Acct.s ? '你已登入，<strong>雲端備份的進度也會一起清除</strong>。' : '') + '</p><div class="row" style="justify-content:center"><button class="btn sec" type="button" data-act="close">先不要</button><button class="btn" type="button" data-act="reset-ok">確定重設</button></div>'); return;
  }
  if (act === 'reset-ok') {
    (async () => {
      el.disabled = true;
      const ok = typeof resetAll === 'function' ? await resetAll() : (S = { v: 1, u: {} }, save(), true);
      closeModal();
      if (ok) { Q = null; toast('進度已重設'); renderTop(); render(true); }
    })();
    return;
  }
  if (act === 'pack-sync') { packSyncUI(el); return; }
  if (act === 'reload-home') { location.hash = '#/'; location.reload(); return; }
  if (act === 'pack-clear') {
    showModal('<h2>移除私人課程包？</h2><p>這台裝置上的課程包內容、音檔和 token 都會刪除（學習進度會保留）。之後可以重新下載。</p><div class="row" style="justify-content:center"><button class="btn sec" type="button" data-act="close">先不要</button><button class="btn" type="button" data-act="pack-clear-ok">確定移除</button></div>'); return;
  }
  if (act === 'pack-clear-ok') { Pack.clear(); closeModal(); location.hash = '#/'; location.reload(); return; }
  if (act === 'audio-dl') { const b = $('#audiobox'); if (b) downloadAudioUI(b.dataset.key, el); return; }
  if (act === 'listened') { markListened(el.dataset.mark); toast('🎧 聽完了！開始學習'); location.hash = el.dataset.go; return; }
  if (act === 'card' && u) { flipTo(u, +el.dataset.i); return; }
  if (act === 'learned' && u) { U(u.id).learn = true; save(); toast('📖 學習完成！換驗證囉'); Mascot.say('很好！來看看你學會了多少。', 'cheer'); checkBadge(u); location.hash = '#/u/' + u.id + '/quiz'; return; }
  if (!u) return;
  const q = Q && u.questions[Q.i];
  if (act === 'opt' && q && Q.phase === 'ask') {
    Q.last = +el.dataset.i; const ok = Q.last === q.answer;
    if (!ok && zhOf(q) && !Q.bi) { Q.bi = true; Q.wrongs.push(Q.last); awardQ(u, 0); Mascot.say('換成中英對照，再想一次！', 'think'); renderKeep(); return; }
    awardQ(u, ok && !Q.bi ? 1 : 0); afterAnswer(ok); renderTop(); return;
  }
  if (act === 'tf' && q && Q.phase === 'ask') { Q.last = el.dataset.v === 'true'; const ok = Q.last === q.answer; awardQ(u, ok ? 1 : 0); afterAnswer(ok); renderTop(); return; }
  if (act === 'fillhint' && q && Q.phase === 'ask') {
    Q.hint = true; Q.hintN = Math.min(q.hints.length, Math.max(Q.hintN + 1, 1));
    const inp = $('#fillin'); Q.last = inp ? inp.value : null; Mascot.say(pick(THINK), 'think'); renderKeep(); const i2 = $('#fillin'); if (i2) i2.focus(); return;
  }
  if (act === 'fillchk' && q && Q.phase === 'ask') {
    const inp = $('#fillin'); const v = inp ? inp.value : '';
    if (!v.trim()) { toast('先填入答案再檢查喔'); if (inp) inp.focus(); return; }
    Q.tries++; Q.last = v;
    if (fillOK(v, q.answers, q.ci)) { awardQ(u, (Q.tries === 1 && !Q.hint) ? 2 : 1); afterAnswer(true); renderTop(); }
    else if (Q.tries >= 3) { awardQ(u, 0); afterAnswer(false); }
    else {
      if (zhOf(q)) Q.bi = true;
      Q.hintN = Math.min(q.hints.length, Math.max(Q.hintN, Q.tries)); Q.msg = '還不太對，再試一次！';
      Mascot.say(pick(SAD), 'sad'); renderKeep(); const i2 = $('#fillin'); if (i2) { i2.focus(); i2.select(); }
    }
    return;
  }
  if (act === 'qnext' && Q) {
    Q.i++; Q.phase = 'ask'; Q.tries = 0; Q.hint = false; Q.hintN = 0; Q.msg = ''; Q.last = null; Q.stars = 0; Q.bi = false; Q.wrongs = [];
    if (Q.i >= u.questions.length) {
      U(u.id).quizDone = true; save(); renderTop();
      const max = umax(u), got = (Q.runStars || []).reduce((s, v) => s + (v || 0), 0);
      Mascot.say(got >= max * .7 ? '太棒了！你的成績很漂亮！' : '做完了！再複習一下會更穩喔。', got >= max * .7 ? 'cheer' : 'think');
      renderKeep(); checkBadge(u); return;
    }
    renderKeep(); return;
  }
  if (act === 'qretry') { Q = newQ(u.id); renderKeep(); return; }
  if (act === 'report' && q) {
    showModal('<h2>🚩 這題有問題？</h2><p class="muted">告訴小博哪裡怪怪的（題目、答案或解析都可以）。</p><textarea id="fbtext" maxlength="300" aria-label="意見內容"></textarea><div class="row" style="justify-content:center"><button class="btn sec" type="button" data-act="close">取消</button><button class="btn" type="button" data-act="report-send">送出</button></div>'); return;
  }
  if (act === 'report-send' && Q) {
    const msg = ($('#fbtext').value || '').trim(); if (!msg) { toast('先寫一點意見喔'); return; }
    const qq = u.questions[Q.i];
    closeModal(); sendFeedback({ unit: u.id, q: Q.i + 1, text: String(qq.q).slice(0, 80), msg, t: new Date().toISOString() }); return;
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModal();
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && $('.pager') && !$('#modal') && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey &&
      !(e.target && e.target.closest && e.target.closest('input,select,textarea,[contenteditable],audio,video'))) { e.preventDefault(); flipBy(e.key === 'ArrowRight' ? 1 : -1); }
  if (e.key === 'Enter' && e.target && e.target.id === 'fillin') { e.preventDefault(); const b = $('[data-act=fillchk]'); if (b) b.click(); }
});
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
window.addEventListener('hashchange', () => { closeModal(); render(false); });

/* ---------- 啟動 ---------- */
function boot() {
  const bg = ['+', '−', '÷', '×', '♪', '♫', 'ABC', '</>', '⚛', '⚙', '∑', '√'];
  const pos = [[6, 12], [88, 10], [14, 40], [92, 38], [4, 68], [90, 66], [24, 82], [78, 84], [48, 6], [60, 90], [34, 20], [70, 30]];
  $('#floaters').innerHTML = bg.map((s, i) => '<span style="left:' + pos[i][0] + '%;top:' + pos[i][1] + '%;font-size:' + (22 + (i * 7) % 20) + 'px;animation-delay:' + (-i * 1.1) + 's">' + esc(s) + '</span>').join('');
  Mascot.init();
  if (typeof Acct !== 'undefined') Acct.init();
  render(false);
  loadCloud();
}
window.__katexReady = () => { hydrateMath(); if (window.__mathHook) window.__mathHook(); };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
