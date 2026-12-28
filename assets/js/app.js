import { SITE, CHAPTERS, ORAL, ORAL_EXAM } from './data.js?v=20261227-2';
import { DIALOGUES } from './dialogues.js?v=20261228-2';

const STORE_KEY = 'icc-oral-v1';
const THEME_KEY = 'icc-oral-theme';
const appEl = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

const defaultState = { favorites: [], ratings: {}, practiced: [] };
let state = loadState();
let filters = { chapter: 'all', caseOnly: false, query: '' };
let timer = { id: null, total: 600, remaining: 600, running: false, handle: null };

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { ...defaultState };
    const parsed = JSON.parse(raw);
    return {
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      ratings: parsed.ratings && typeof parsed.ratings === 'object' ? parsed.ratings : {},
      practiced: Array.isArray(parsed.practiced) ? parsed.practiced : [],
    };
  } catch (e) {
    return { ...defaultState };
  }
}
function saveState() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* noop */ }
}
function isFavorite(id) { return state.favorites.includes(id); }
function toggleFavorite(id) {
  const i = state.favorites.indexOf(id);
  if (i >= 0) state.favorites.splice(i, 1); else state.favorites.push(id);
  saveState();
}
function markPracticed(id) {
  if (!state.practiced.includes(id)) { state.practiced.push(id); saveState(); }
}
function setRating(id, n) {
  state.ratings[id] = Number(n);
  if (!state.practiced.includes(id)) state.practiced.push(id);
  saveState();
}
function ratingOf(id) { return Number(state.ratings[id]) || 0; }

function chapterTitle(num) {
  const c = CHAPTERS.find((x) => String(x.num) === String(num));
  return c ? c.title : `Chapter ${num}`;
}
function questionNote(o) {
  return o.note_zh ? `<div class="callout oral-note"><div><strong>说明：</strong>${esc(o.note_zh)}</div></div>` : '';
}

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  if (h.startsWith('topic/')) return { view: 'topic', id: decodeURIComponent(h.slice(6)) };
  return { view: 'home' };
}

/* ── 计时器 ───────────────────────────────────────────────────────────── */
function ensureTimer(id) {
  if (timer.id !== id) {
    pauseTimer();
    timer.id = id;
    timer.total = 600;
    timer.remaining = 600;
  }
}
function startTimer() {
  if (timer.running) return;
  if (timer.id) markPracticed(timer.id);
  timer.running = true;
  timer.handle = setInterval(() => {
    if (timer.remaining > 0) timer.remaining -= 1;
    if (timer.remaining <= 0) {
      timer.remaining = 0;
      pauseTimer();
      toast('10 分钟到，可以开始自评了。');
    }
    updateTimerUI();
  }, 1000);
  updateTimerUI();
}
function pauseTimer() {
  if (timer.handle) clearInterval(timer.handle);
  timer.handle = null;
  timer.running = false;
  updateTimerUI();
}
function resetTimer() {
  pauseTimer();
  timer.remaining = timer.total;
  updateTimerUI();
}
function updateTimerUI() {
  const disp = document.getElementById('timerDisplay');
  if (disp) disp.textContent = fmtTime(timer.remaining);
  const bar = document.getElementById('timerBar');
  if (bar) bar.style.width = `${timer.total ? (timer.remaining / timer.total) * 100 : 0}%`;
  const start = document.getElementById('timerStart');
  if (start) start.textContent = timer.running ? '暂停' : '开始';
}
function toast(msg) {
  let el = document.getElementById('oralToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'oralToast';
    el.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:999;padding:10px 16px;border-radius:999px;background:var(--ink);color:var(--surface);font-size:13px;box-shadow:var(--shadow);opacity:0;transition:opacity .2s;pointer-events:none;';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.opacity = '1';
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.style.opacity = '0'; }, 2200);
}

/* ── 首页 ─────────────────────────────────────────────────────────────── */
function filteredByChapter() {
  return ORAL.filter((o) => {
    if (filters.chapter !== 'all' && String(o.ch) !== String(filters.chapter)) return false;
    if (filters.caseOnly && !o.case) return false;
    return true;
  });
}
function cardHtml(o) {
  const fav = isFavorite(o.id);
  const rating = ratingOf(o.id);
  const search = [o.question_en, o.label_zh, o.hint_zh, (o.key_points || []).join(' '), (o.phrases || []).join(' ')].join(' ').toLowerCase();
  return `<article class="res-card oral-card" data-topic-card data-id="${esc(o.id)}" data-search="${esc(search)}">
    <div class="res-card__top">
      <div class="res-card__badges">
        <span class="badge badge--soft">Ch ${esc(o.ch)}</span>
        <span class="badge badge--soft">${o.case ? 'Case Study' : 'Discussion'}</span>
        ${o.page ? `<span class="badge badge--soft">教材 p.${esc(o.page)}</span>` : ''}
      </div>
      <button class="btn btn--ghost btn--sm" type="button" data-action="favorite" data-id="${esc(o.id)}" title="${fav ? '取消收藏' : '收藏'}">${fav ? '★' : '☆'}</button>
    </div>
    <h3><a href="#/topic/${esc(o.id)}">${esc(o.question_en)}</a></h3>
    <p class="res-card__why">${esc(o.label_zh || '')}</p>
    <p class="oral-card__hint">${esc(o.hint_zh || '')}</p>
    <div class="oral-card__foot">
      <a class="res-card__link" href="#/topic/${esc(o.id)}">开始练习 →</a>
      <span class="small muted">${rating ? `已自评 ${rating} 级` : (state.practiced.includes(o.id) ? '已练过' : '未练习')}</span>
    </div>
  </article>`;
}
function renderHome() {
  pauseTimer();
  timer.id = null;
  timer.remaining = timer.total;
  const practiced = state.practiced.length;
  const favorites = state.favorites.length;
  const vals = Object.values(state.ratings).map(Number).filter((n) => n >= 1 && n <= 4);
  const avg = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '—';
  const list = filteredByChapter();
  const chapters = CHAPTERS.filter((c) => filters.chapter === 'all' || String(c.num) === String(filters.chapter));
  const groups = chapters.map((c) => {
    const items = list.filter((o) => String(o.ch) === String(c.num));
    if (!items.length) return '';
    return `<section class="oral-group" data-topic-group>
      <div class="oral-group__head"><h2>Ch ${esc(c.num)} · ${esc(c.title)}</h2><span>${items.length} 个话题</span></div>
      <div class="grid grid--2">${items.map(cardHtml).join('')}</div>
    </section>`;
  }).join('');
  const chapterChips = `<button type="button" class="filter-chip ${filters.chapter === 'all' ? 'is-active' : ''}" data-action="chapter" data-chapter="all">全部</button>` +
    CHAPTERS.map((c) => `<button type="button" class="filter-chip ${String(filters.chapter) === String(c.num) ? 'is-active' : ''}" data-action="chapter" data-chapter="${esc(c.num)}" title="${esc(c.title)}">Ch ${esc(c.num)}</button>`).join('');
  appEl.innerHTML = `
  <section class="oral-hero">
    <div class="page-head__eyebrow">ORAL PRACTICE · INTERCULTURAL COMMUNICATION</div>
    <h1>跨文化交际 · 口试练习</h1>
    <p>${esc(SITE.description)}</p>
  </section>
  <div class="oral-stats">
    <div class="oral-stat"><b>${ORAL.length}</b><span>口试话题</span></div>
    <div class="oral-stat"><b>${practiced}</b><span>已练习</span></div>
    <div class="oral-stat"><b>${favorites}</b><span>已收藏</span></div>
    <div class="oral-stat"><b>${avg}</b><span>平均自评（1–4 级）</span></div>
  </div>
  <div class="callout oral-source"><div><strong>题目来源：</strong>教材课后 Discussion 与 Case Study；<strong>示范回答：</strong>AI 生成，非教材原文，仅供练习。当前收录 ${ORAL.length} 个话题，其中 Case Study ${ORAL.filter((o) => o.case).length} 个；每道题附 2 篇双人对话示例，每篇约 5–6 分钟。</div></div>
  <div class="oral-filters">
    <div class="oral-filter-row"><span class="oral-filter-label">章节</span>${chapterChips}</div>
    <div class="oral-toolbar">
      <div class="oral-search"><input class="input" id="oralSearch" type="search" placeholder="搜索题目、关键词、中文标签…" value="${esc(filters.query)}"></div>
      <button type="button" class="btn ${filters.caseOnly ? 'btn--accent' : 'btn--ghost'} btn--sm" data-action="case-only">${filters.caseOnly ? '✓ ' : ''}只看 Case Study</button>
      <div class="oral-toolbar__spacer"></div>
      <button type="button" class="btn btn--accent btn--sm" data-action="random">🎲 随机抽题</button>
    </div>
  </div>
  <div id="oralCount" class="small muted"></div>
  <div id="oralGroups">${groups || '<div class="oral-empty">没有符合条件的话题，换个筛选试试。</div>'}</div>
  <div class="oral-next"><a class="btn btn--ghost btn--sm" href="${esc(SITE.hubSite)}" target="_blank" rel="noopener">← 学习中心</a><a class="btn btn--ghost btn--sm" href="${esc(SITE.mainSite)}" target="_blank" rel="noopener">返回跨文化交际主站 →</a></div>`;
  bindSearch();
  applySearch();
  updateTimerUI();
}
function bindSearch() {
  const input = document.getElementById('oralSearch');
  if (!input) return;
  input.addEventListener('input', () => {
    filters.query = input.value;
    applySearch();
  });
}
function applySearch() {
  const q = (filters.query || '').trim().toLowerCase();
  document.querySelectorAll('[data-topic-card]').forEach((card) => {
    card.hidden = Boolean(q) && !(card.dataset.search || '').includes(q);
  });
  document.querySelectorAll('[data-topic-group]').forEach((group) => {
    group.hidden = !group.querySelector('[data-topic-card]:not([hidden])');
  });
  updateCount();
}
function updateCount() {
  const el = document.getElementById('oralCount');
  if (!el) return;
  const visible = document.querySelectorAll('[data-topic-card]:not([hidden])').length;
  el.textContent = `${visible} / ${ORAL.length} 个话题`;
}

/* ── 题目页 ───────────────────────────────────────────────────────────── */
function renderTopic(o, preserveScroll = false) {
  if (!o) {
    appEl.innerHTML = `<div class="oral-empty">这个话题不存在。<br><br><a class="btn btn--soft btn--sm" href="#/">返回话题列表</a></div>`;
    return;
  }
  ensureTimer(o.id);
  const fav = isFavorite(o.id);
  const rating = ratingOf(o.id);
  const practiced = state.practiced.includes(o.id);
  const keyPoints = (o.key_points || []).map((p) => `<li>${esc(p)}</li>`).join('');
  const answers = (o.approaches || []).map((a) => `<div class="oral-answer"><span class="oral-answer__label">${esc(a.label || '示范回答')}</span>${esc(a.text_en || '')}</div>`).join('');
  const phrases = (o.phrases || []).map((p) => `<span class="oral-phrase">${esc(p)}</span>`).join('');
  const dialogues = DIALOGUES[o.id] || [];
  const rubric = (ORAL_EXAM.levels || []).map((l) => `<div class="oral-rubric__item"><b>${esc(l[0])}</b>：${esc(l[1])}</div>`).join('');
  appEl.innerHTML = `
  <div class="row row--between row--wrap" style="margin-bottom:14px;">
    <a class="btn btn--ghost btn--sm" href="#/">← 返回话题列表</a>
    <div class="row" style="gap:8px;flex-wrap:wrap;">
      <span class="chip">Ch ${esc(o.ch)}</span>
      <span class="chip">${o.case ? 'Case Study' : 'Discussion'}</span>
      ${o.page ? `<span class="chip">教材 p.${esc(o.page)}</span>` : ''}
      ${o.pdf ? `<span class="chip">PDF p.${esc(o.pdf)}</span>` : ''}
      <button class="btn ${fav ? 'btn--accent' : 'btn--ghost'} btn--sm" type="button" data-action="favorite" data-id="${esc(o.id)}">${fav ? '★ 已收藏' : '☆ 收藏'}</button>
    </div>
  </div>
  <article class="card" style="padding:clamp(18px,3vw,34px);">
    <div class="card__label">ORAL TOPIC · ${esc(o.id)}</div>
    <div class="oral-label">${esc(o.label_zh || '')}</div>
    <h1 class="oral-question">${esc(o.question_en || '')}</h1>
    ${questionNote(o)}
    <div class="callout">${esc(o.hint_zh || '')}</div>
    <div class="oral-timer">
      <div class="oral-timer__top">
        <div><div class="card__label">TIMER · 10 MIN</div><div class="oral-timer__display" id="timerDisplay">${fmtTime(timer.remaining)}</div></div>
        <div class="btn-row"><button class="btn btn--accent btn--sm" id="timerStart" type="button" data-action="timer-toggle">开始</button><button class="btn btn--ghost btn--sm" type="button" data-action="timer-reset">重置</button></div>
      </div>
      <div class="oral-timer__bar"><span id="timerBar"></span></div>
      <div class="oral-timer__hint">实际考试为两人面对面 5 分钟；这里用 10 分钟做完整练习。开始计时后会自动记为“已练习”。</div>
    </div>
    <details class="oral-details"><summary>要点 Key Points</summary><div class="oral-details__body"><ul>${keyPoints}</ul></div></details>
    ${dialogues.length ? `<details class="oral-details" open><summary>双人对话示例 · ${dialogues.length} 篇</summary><div class="oral-details__body">
      <p class="oral-dialogue__note">每篇约 5–6 分钟（${dialogues.map((d) => d.wordCount).join(' / ')} 词）。A 为主答、B 为追问；第二篇交换角色。建议先按角色自己说一遍，再对照文本，不要整篇背诵。</p>
      ${dialogues.map((d, i) => `<details class="oral-dialogue"><summary>对话 ${i + 1} · ${d.wordCount} 词 · 约 ${d.minutes} 分钟 · ${d.main} 主答 / ${d.partner} 追问</summary><div class="oral-dialogue__body">${d.turns.map((t) => `<div class="oral-turn oral-turn--${t.speaker.toLowerCase()}"><span class="oral-speaker">${t.speaker}</span><p>${esc(t.text)}</p></div>`).join('')}</div></details>`).join('')}
    </div></details>` : ''}
    <details class="oral-details"><summary>示范回答 Sample Answers</summary><div class="oral-details__body">${answers}</div></details>
    ${phrases ? `<details class="oral-details"><summary>常用表达 Phrases</summary><div class="oral-details__body"><div class="oral-phrases">${phrases}</div></div></details>` : ''}
    <details class="oral-details"><summary>考试形式与评分</summary><div class="oral-details__body"><p><b>形式：</b>${esc(ORAL_EXAM.format || '')}</p><p><b>评分依据：</b>${esc(ORAL_EXAM.basis || '')}</p></div></details>
    <section class="oral-section">
      <div class="card__label">SELF ASSESSMENT</div>
      <h2 style="font-family:var(--font-serif);font-size:22px;margin:6px 0 4px;">自评</h2>
      <p class="small muted">按口试评分标准给自己 1–4 级；点击后自动记录为已练习。</p>
      <div class="oral-rating">${[1, 2, 3, 4].map((n) => `<button class="btn ${rating === n ? 'btn--accent' : 'btn--ghost'} btn--sm" type="button" data-action="rate" data-id="${esc(o.id)}" data-rate="${n}">${n} 级</button>`).join('')}</div>
      <div class="oral-rating-note">${rating ? `已自评：${rating} 级${practiced ? ' · 已练过' : ''}` : (practiced ? '已练过，尚未自评' : '尚未自评')}</div>
      <details class="oral-details"><summary>评分标准 Rubric</summary><div class="oral-details__body"><div class="oral-rubric">${rubric}</div></div></details>
    </section>
    <div class="oral-next">
      <button class="btn btn--accent" type="button" data-action="next-random" data-chapter="${esc(o.ch)}">🎲 随机下一题</button>
      <a class="btn btn--ghost" href="#/">返回列表</a>
    </div>
  </article>`;
  updateTimerUI();
  if (!preserveScroll) window.scrollTo(0, 0);
}

/* ── 路由与事件 ───────────────────────────────────────────────────────── */
function render() {
  const r = parseHash();
  if (r.view === 'topic') {
    const o = ORAL.find((x) => x.id === r.id);
    renderTopic(o, false);
  } else {
    renderHome();
  }
  document.getElementById('topCount').textContent = `${ORAL.length} 个话题`;
}
function pickRandom(chapter) {
  let pool = ORAL.filter((o) => {
    if (chapter && String(o.ch) !== String(chapter)) return false;
    if (filters.chapter !== 'all' && String(o.ch) !== String(filters.chapter)) return false;
    if (filters.caseOnly && !o.case) return false;
    return true;
  });
  if (!pool.length) pool = ORAL;
  const current = parseHash().id;
  let choices = pool.filter((o) => o.id !== current);
  if (!choices.length) choices = pool;
  const o = choices[Math.floor(Math.random() * choices.length)];
  location.hash = `#/topic/${o.id}`;
}
function onAction(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;
  if (action === 'chapter') {
    filters.chapter = btn.dataset.chapter;
    renderHome();
  } else if (action === 'case-only') {
    filters.caseOnly = !filters.caseOnly;
    renderHome();
  } else if (action === 'random') {
    pickRandom();
  } else if (action === 'favorite') {
    toggleFavorite(id);
    const r = parseHash();
    if (r.view === 'topic') {
      const o = ORAL.find((x) => x.id === id);
      renderTopic(o, true);
    } else {
      renderHome();
    }
  } else if (action === 'rate') {
    setRating(id, btn.dataset.rate);
    const o = ORAL.find((x) => x.id === id);
    renderTopic(o, true);
  } else if (action === 'timer-toggle') {
    if (timer.running) pauseTimer(); else startTimer();
  } else if (action === 'timer-reset') {
    resetTimer();
  } else if (action === 'next-random') {
    pickRandom(btn.dataset.chapter);
  }
}
appEl.addEventListener('click', onAction);
window.addEventListener('hashchange', () => { pauseTimer(); render(); });

/* ── 主题 ─────────────────────────────────────────────────────────────── */
let theme = 'light';
try { theme = localStorage.getItem(THEME_KEY) || 'light'; } catch (e) { /* noop */ }
function applyTheme() {
  document.documentElement.dataset.theme = theme;
  const btn = document.getElementById('themeBtn');
  if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
}
document.getElementById('themeBtn')?.addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* noop */ }
  applyTheme();
});
applyTheme();
render();
