/* ── Config ─────────────────────────────────────────────────── */
const API_BASE = 'https://hhgmensatest.schulchat-rlp.de/proxy.php?path=';

/* ── Time slot config (Europe/Berlin) ───────────────────────── */
// time_id 4 (Snack) is intentionally excluded — not shown, not rateable
const TIME_CONFIG = {
  1: { label: 'Frühstück',  start: 6*60+55,  end: 7*60+55  },
  2: { label: 'Mittag',     start: 12*60+10, end: 14*60+50 },
  3: { label: 'Abend',      start: 18*60+0,  end: 22*60+22 },
};

const GRADE_LABELS = {
  1: 'Sehr gut', 2: 'Gut', 3: 'Befriedigend',
  4: 'Ausreichend', 5: 'Mangelhaft', 6: 'Ungenügend'
};
const GRADE_COLORS = {
  1: '#15803D', 2: '#16A34A', 3: '#D97706',
  4: '#EA580C', 5: '#DC2626', 6: '#B91C1C'
};

const YN_FLAGS = [
  { key: 'gewuerzt',  label: 'Gut gewürzt?', required: true  },
  { key: 'versalzen', label: 'Zu salzig?',   required: true  },
  { key: 'warm',      label: 'Warm genug?',  required: false },
  { key: 'portion',   label: 'Portion ok?',  required: false },
];

/* ── State ──────────────────────────────────────────────────── */
let currentMeals = [];
let mealNames    = {};
let activeMealId = null;
let selectedPoints = null;
let flags = { gewuerzt: null, versalzen: null, warm: null, portion: null };
let isSubmitting = false;

/* ── DOM refs ───────────────────────────────────────────────── */
const $main        = document.getElementById('main-content');
const $headerDate  = document.getElementById('header-date');
const $statusDot   = document.getElementById('status-dot');
const $refreshBtn  = document.getElementById('refresh-btn');
const $sheetOvl    = document.getElementById('sheet-overlay');
const $sheetMeal   = document.getElementById('sheet-meal-name');
const $scoreRow    = document.getElementById('score-row');
const $gradeDisp   = document.getElementById('grade-display');
const $gradeDot    = document.getElementById('grade-dot');
const $gradeText   = document.getElementById('grade-text');
const $ynGrid      = document.getElementById('yn-grid');
const $commentWrap = document.getElementById('comment-wrap');
const $commentFld  = document.getElementById('comment-field');
const $submitBtn   = document.getElementById('submit-btn');
const $successOvl  = document.getElementById('success-overlay');
const $toast       = document.getElementById('toast');

/* ── Berlin time helpers ────────────────────────────────────── */
function getBerlinMinutes() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Berlin',
    hour: 'numeric', minute: 'numeric', hour12: false
  }).formatToParts(now);
  const h = parseInt(parts.find(p => p.type === 'hour').value);
  const m = parseInt(parts.find(p => p.type === 'minute').value);
  return h * 60 + m;
}

function getSlotStatus(timeId) {
  const cfg = TIME_CONFIG[timeId];
  if (!cfg) return 'upcoming';
  const mins = getBerlinMinutes();
  if (mins >= cfg.start && mins <= cfg.end) return 'active';
  if (mins > cfg.end) return 'past';
  return 'upcoming';
}

function fmtTime(totalMins) {
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

/* ── SVG icons ──────────────────────────────────────────────── */
const SVG = {
  refresh: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`,
  star:    `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  send:    `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
  close:   `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  empty:   `<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l19-9-9 19-2-8-8-2z"/></svg>`,
  error:   `<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
  check:   `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  comment: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
};

/* ── Helpers ────────────────────────────────────────────────── */
function escHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function getMealName(m) {
  return m.name || m.title || m.meal_name || m.bezeichnung || 'Unbekanntes Gericht';
}
function getMealDesc(m) {
  return m.description || m.desc || m.beschreibung || '';
}
function getTimeId(m) {
  return m.time_id || (m.time && m.time.id) || null;
}
function getTimeName(m) {
  const tid = getTimeId(m);
  if (tid && TIME_CONFIG[tid]) return TIME_CONFIG[tid].label;
  if (m.time && m.time.name) return m.time.name;
  if (m.time && m.time.bezeichnung) return m.time.bezeichnung;
  return 'Unbekannt';
}

/* ── Status dot ─────────────────────────────────────────────── */
function setOnline(ok) {
  $statusDot.className = 'status-dot ' + (ok ? 'online' : 'offline');
}

/* ── Header date ────────────────────────────────────────────── */
function setHeaderDate() {
  const fmt = new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  }).format(new Date());
  $headerDate.textContent = fmt;
}

/* ── Skeleton ───────────────────────────────────────────────── */
function showSkeletons() {
  $main.innerHTML = `
    <div class="time-section">
      <div class="time-label" style="visibility:hidden">…</div>
      <div class="meals-grid">
        ${[1,2].map(() => `
          <div class="meal-card" style="gap:8px">
            <div class="skeleton" style="height:16px;width:45%"></div>
            <div class="skeleton" style="height:13px;width:70%"></div>
            <div class="skeleton" style="height:38px;border-radius:10px;margin-top:4px"></div>
          </div>`).join('')}
      </div>
    </div>`;
}

/* ── Load meals ─────────────────────────────────────────────── */
async function loadMeals() {
  $refreshBtn.classList.add('loading');
  showSkeletons();

  try {
    const res = await fetch(`${API_BASE}/mensa/today`, {
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const meals = await res.json();
    currentMeals = meals;
    mealNames = {};
    meals.forEach(m => { mealNames[m.id] = getMealName(m); });
    setOnline(true);
    renderMeals(meals, false);
  } catch (err) {
    setOnline(false);
    $main.innerHTML = `
      <div class="state-msg error">
        ${SVG.error}
        <p>Gerichte konnten nicht geladen werden.</p>
        <button class="retry-btn" onclick="loadMeals()">Erneut versuchen</button>
      </div>`;
  } finally {
    $refreshBtn.classList.remove('loading');
  }
}

/* ── Render meals ───────────────────────────────────────────── */
function renderMeals(meals, silent) {
  if (!meals.length) {
    $main.innerHTML = `
      <div class="state-msg">
        ${SVG.empty}
        <p>Heute gibt es keine Gerichte.</p>
      </div>`;
    return;
  }

  // Group by time_id — skip time_id 4 (Snack) entirely
  const groups = {};
  meals.forEach(m => {
    const tid = getTimeId(m) || deriveTimeId(getTimeName(m));
    if (tid === 4) return; // Snack: never shown
    if (!groups[tid]) groups[tid] = [];
    groups[tid].push(m);
  });

  const tids = Object.keys(groups).map(Number);
  const order = { active: 0, upcoming: 1, past: 2 };
  tids.sort((a, b) => {
    const sa = order[getSlotStatus(a)] ?? 1;
    const sb = order[getSlotStatus(b)] ?? 1;
    return sa !== sb ? sa - sb : a - b;
  });

  const wrapper = document.createElement('div');
  if (silent) wrapper.classList.add('no-animate');

  tids.forEach(tid => {
    const status = getSlotStatus(tid);
    const cfg    = TIME_CONFIG[tid];
    const section = document.createElement('div');
    section.className = `time-section${status === 'past' ? ' past' : ''}`;

    // Time label
    const label = document.createElement('div');
    label.className = 'time-label';
    let labelText = cfg ? cfg.label : `Zeitslot ${tid}`;
    if (cfg) labelText += ` · ${fmtTime(cfg.start)}–${fmtTime(cfg.end)}`;
    let badgeHtml = '';
    if (status === 'active')   badgeHtml = `<span class="now-badge">Jetzt</span>`;
    if (status === 'past')     badgeHtml = `<span class="past-badge">Abgelaufen</span>`;
    label.innerHTML = `<span>${escHtml(labelText)}</span>${badgeHtml}`;
    section.appendChild(label);

    // Grid
    const grid = document.createElement('div');
    grid.className = 'meals-grid';

    groups[tid].forEach(meal => {
      const name = getMealName(meal);
      const desc = getMealDesc(meal);
      const card = document.createElement('div');
      card.className = `meal-card${status === 'past' ? ' expired' : ''}`;

      let actionHtml;
      if (status === 'past') {
        actionHtml = `<div class="card-tag">Abgelaufen</div>`;
      } else if (status === 'upcoming') {
        const cfg = TIME_CONFIG[tid];
        const openAt = cfg ? ` ab ${fmtTime(cfg.start)} Uhr` : '';
        actionHtml = `<div class="card-tag">Feedback${openAt}</div>`;
      } else {
        actionHtml = `<button class="feedback-btn" data-meal-id="${meal.id}">
          ${SVG.star} Feedback geben
        </button>`;
      }

      card.innerHTML = `
        <div class="meal-info">
          <div class="meal-name">${escHtml(name)}</div>
          ${desc ? `<div class="meal-desc">${escHtml(desc)}</div>` : ''}
        </div>
        ${actionHtml}`;
      grid.appendChild(card);
    });

    section.appendChild(grid);
    wrapper.appendChild(section);
  });

  $main.innerHTML = '';
  $main.appendChild(wrapper);
}

function deriveTimeId(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('früh') || n.includes('breakfast')) return 1;
  if (n.includes('mittag') || n.includes('lunch'))   return 2;
  if (n.includes('abend') || n.includes('dinner'))   return 3;
  return 99;
}

// Event delegation for feedback buttons
$main.addEventListener('click', e => {
  const btn = e.target.closest('.feedback-btn');
  if (btn) openSheet(btn.dataset.mealId, mealNames[btn.dataset.mealId] || '–');
});

/* ── Sheet open/close ───────────────────────────────────────── */
function openSheet(mealId, mealName) {
  activeMealId   = mealId;
  selectedPoints = null;
  flags = { gewuerzt: null, versalzen: null, warm: null, portion: null };
  isSubmitting   = false;

  $sheetMeal.textContent = mealName;

  // Reset grade display
  $gradeDisp.style.display = 'none';

  // Build score buttons
  $scoreRow.innerHTML = '';
  for (let i = 1; i <= 6; i++) {
    const b = document.createElement('button');
    b.className = 'score-btn';
    b.type = 'button';
    b.textContent = i;
    b.dataset.score = i;
    $scoreRow.appendChild(b);
  }

  // Build Y/N grid
  renderYNGrid();

  // Reset comment
  $commentFld.value = '';

  updateSubmitBtn();

  $sheetOvl.classList.add('open');
}

function closeSheet() {
  $sheetOvl.classList.remove('open');
}

/* ── Y/N grid ───────────────────────────────────────────────── */
function renderYNGrid() {
  $ynGrid.innerHTML = '';
  YN_FLAGS.forEach(({ key, label, required }) => {
    const item = document.createElement('div');
    item.className = 'yn-item';
    // Highlight border red if required and unanswered
    const unanswered = required && flags[key] === null;
    item.style.cssText = `background:var(--bg);border:1.5px solid ${unanswered ? 'var(--red)' : 'var(--border)'};`;

    const lbl = document.createElement('div');
    lbl.className = 'yn-item-label';
    lbl.innerHTML = escHtml(label) + (required
      ? ` <span style="color:var(--red);font-weight:700;margin-left:1px">*</span>`
      : ` <span style="color:var(--disabled);font-size:11px">(optional)</span>`);

    const btns = document.createElement('div');
    btns.className = 'yn-buttons';

    const yBtn = document.createElement('button');
    yBtn.className = 'yn-btn' + (flags[key] === true ? ' yes-active' : '');
    yBtn.innerHTML = `${SVG.check} Ja`;
    yBtn.addEventListener('click', () => { toggleFlag(key, true); });

    const nBtn = document.createElement('button');
    nBtn.className = 'yn-btn' + (flags[key] === false ? ' no-active' : '');
    nBtn.innerHTML = `${SVG.close} Nein`;
    nBtn.addEventListener('click', () => { toggleFlag(key, false); });

    btns.appendChild(yBtn);
    btns.appendChild(nBtn);
    item.appendChild(lbl);
    item.appendChild(btns);
    $ynGrid.appendChild(item);
  });
}

function toggleFlag(key, val) {
  flags[key] = (flags[key] === val) ? null : val;
  renderYNGrid();
  updateSubmitBtn();
}

/* ── Score selection ────────────────────────────────────────── */
$scoreRow.addEventListener('click', e => {
  const btn = e.target.closest('.score-btn');
  if (!btn) return;
  pickScore(parseInt(btn.dataset.score));
});

function pickScore(val) {
  selectedPoints = (selectedPoints === val) ? null : val;

  document.querySelectorAll('.score-btn').forEach(b => {
    const v = parseInt(b.dataset.score);
    if (v === selectedPoints) {
      b.classList.add('selected');
      b.style.background   = GRADE_COLORS[v];
      b.style.borderColor  = GRADE_COLORS[v];
    } else {
      b.classList.remove('selected');
      b.style.background  = '';
      b.style.borderColor = '';
    }
  });

  if (selectedPoints) {
    $gradeDisp.style.display = 'flex';
    // Re-trigger animation
    $gradeDisp.style.animation = 'none';
    $gradeDisp.offsetHeight;
    $gradeDisp.style.animation = '';
    $gradeDot.style.background = GRADE_COLORS[selectedPoints];
    $gradeText.textContent     = GRADE_LABELS[selectedPoints];
    $gradeText.style.color     = GRADE_COLORS[selectedPoints];
  } else {
    $gradeDisp.style.display = 'none';
  }

  updateSubmitBtn();
}

/* ── Submit button state ────────────────────────────────────── */
function canSubmit() {
  // Requires: a grade + all required Y/N flags answered
  const requiredKeys = YN_FLAGS.filter(f => f.required).map(f => f.key);
  const allRequiredAnswered = requiredKeys.every(k => flags[k] !== null);
  return selectedPoints !== null && allRequiredAnswered;
}

function updateSubmitBtn() {
  if (isSubmitting) {
    $submitBtn.className = 'submit-btn sending';
    $submitBtn.disabled  = true;
    $submitBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.22-8.56"/></svg> Wird gesendet…`;
    return;
  }
  if (canSubmit()) {
    $submitBtn.className = 'submit-btn ready';
    $submitBtn.disabled  = false;
    $submitBtn.innerHTML = `${SVG.send} Feedback absenden`;
  } else {
    $submitBtn.className = 'submit-btn';
    $submitBtn.disabled  = true;
    $submitBtn.innerHTML = `${SVG.send} Feedback absenden`;
  }
}

/* ── Submit ─────────────────────────────────────────────────── */
$submitBtn.addEventListener('click', submitRating);

async function submitRating() {
  if (!canSubmit() || isSubmitting) return;
  isSubmitting = true;
  updateSubmitBtn();

  const payload = {
    meal_id:   activeMealId,
    points:    selectedPoints,
    gewuerzt:  flags.gewuerzt,
    versalzen: flags.versalzen,
    warm:      flags.warm,
    portion:   flags.portion,
  };
  const comment = $commentFld.value.trim();
  if (comment) payload.comment = comment;

  // Remove null flags
  Object.keys(payload).forEach(k => { if (payload[k] === null) delete payload[k]; });

  try {
    const res = await fetch(`${API_BASE}/mensa/rating`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    closeSheet();
    showSuccess();
  } catch (err) {
    isSubmitting = false;
    updateSubmitBtn();
    showToast('Fehler beim Senden. Bitte erneut versuchen.', true);
  }
}

/* ── Success overlay ────────────────────────────────────────── */
function showSuccess() {
  $successOvl.classList.add('show');
  // Re-trigger SVG animations
  ['success-circle','success-check'].forEach(cls => {
    const el = $successOvl.querySelector('.' + cls);
    if (el) { el.style.animation = 'none'; el.offsetHeight; el.style.animation = ''; }
  });
  const txt = $successOvl.querySelector('.success-text');
  if (txt) { txt.style.animation = 'none'; txt.offsetHeight; txt.style.animation = ''; }

  setTimeout(() => $successOvl.classList.remove('show'), 2800);
}

/* ── Toast ──────────────────────────────────────────────────── */
function showToast(msg, isError = false) {
  $toast.textContent = msg;
  $toast.className   = 'toast' + (isError ? ' error' : '') + ' show';
  clearTimeout($toast._timer);
  $toast._timer = setTimeout(() => { $toast.classList.remove('show'); }, 3200);
}

/* ── Sheet close interactions ───────────────────────────────── */
$sheetOvl.addEventListener('click', e => {
  if (e.target === $sheetOvl) closeSheet();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $sheetOvl.classList.contains('open')) closeSheet();
});

/* ── Refresh button ─────────────────────────────────────────── */
$refreshBtn.addEventListener('click', loadMeals);

/* ── Periodic re-render (time status updates every 60s) ─────── */
setInterval(() => {
  if (currentMeals.length) renderMeals(currentMeals, true);
}, 60000);

/* ── Service Worker registration ────────────────────────────── */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

/* ── Init ───────────────────────────────────────────────────── */
setHeaderDate();
loadMeals();
