// Track My Leaf Babies – vanilla JS single-page UI. No build step.
const view = document.getElementById('view');
const modal = document.getElementById('modal');
const modalBody = document.getElementById('modal-body');

const TASK_TYPES = { water: ['💧', 'Water'], feed: ['🧪', 'Feed'], prune: ['✂️', 'Prune'], repot: ['🪴', 'Repot'], pest_check: ['🔍', 'Check for pests'], harvest: ['🧺', 'Harvest'], custom: ['📝', 'Care task'] };
const GROWING_IN = { ground: 'In the ground', pot: 'In a pot', raised_bed: 'Raised bed', indoors: 'Indoors' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ── helpers ──────────────────────────────────────────────────────────────────
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Only allow http(s) or same-origin paths in src/href built from data. */
const safeUrl = (u) => (typeof u === 'string' && (/^https?:\/\//i.test(u) || u.startsWith('/api/')) ? esc(u) : '');

async function api(path, { method = 'GET', body, form } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'X-Local-Date': todayISO(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  if (res.status === 204) return null;
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (res.status === 401 && data?.needsPassword) { renderLogin(); throw new Error('Please enter the password'); }
  if (res.status === 413) throw new Error('That photo is too large to upload. Try a smaller one.');
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

let toastTimer;
function toast(msg, error = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast${error ? ' error' : ''}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, error ? 5000 : 2500);
}

function openModal(html) {
  modalBody.innerHTML = `<div class="modal-inner">${html}</div>`;
  if (!modal.open) modal.showModal();
  modalBody.querySelector('[data-close]')?.addEventListener('click', () => modal.close());
  return modalBody;
}
modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });

const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
function niceDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}
function dueLabel(t) {
  if (!t.nextDue) return '<span class="chip grey">Finished</span>';
  const days = Math.round((new Date(`${t.nextDue}T00:00:00`) - new Date(`${todayISO()}T00:00:00`)) / 86400000);
  if (days < 0) return `<span class="chip red">${-days} day${days === -1 ? '' : 's'} overdue</span>`;
  if (days === 0) return '<span class="chip amber">Due today</span>';
  if (days === 1) return '<span class="chip">Tomorrow</span>';
  return `<span class="chip">In ${days} days · ${niceDate(t.nextDue)}</span>`;
}
const repeatText = (t) => (t.intervalDays
  ? `Every ${t.intervalDays} day${t.intervalDays === 1 ? '' : 's'}${t.winterIntervalDays && t.winterIntervalDays !== t.intervalDays ? ` (winter: every ${t.winterIntervalDays})` : ''}`
  : 'One-off');
const coverImg = (src, alt) => (src ? `<img class="thumb" src="${safeUrl(src)}" alt="${esc(alt)}" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'placeholder',textContent:'🪴'}))">` : '<div class="placeholder">🪴</div>');
const formData = (form) => Object.fromEntries(new FormData(form).entries());

// ── router ───────────────────────────────────────────────────────────────────
const routes = [
  [/^#?\/?$/, renderToday, 'today'],
  [/^#\/plants\/?$/, renderPlants, 'plants'],
  [/^#\/plants\/new$/, () => renderPlantForm(), 'plants'],
  [/^#\/plants\/(\d+)\/edit$/, (id) => renderPlantForm(id), 'plants'],
  [/^#\/plants\/(\d+)(?:\?(.*))?$/, renderPlant, 'plants'],
  [/^#\/settings$/, renderSettings, 'settings'],
];

let session = { passwordRequired: false, signedIn: true, setupProblems: [] };
let ready = false;

async function router() {
  if (!ready) return;
  const hash = location.hash || '#/';
  for (const [re, fn, nav] of routes) {
    const m = hash.match(re);
    if (!m) continue;
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === nav));
    view.innerHTML = '<p class="muted"><span class="spinner"></span> Loading…</p>';
    try {
      await fn(...m.slice(1));
    } catch (err) {
      view.innerHTML = `<div class="card empty">😕 ${esc(err.message)}<p><a href="#/">Back to Today</a></p></div>`;
    }
    window.scrollTo(0, 0);
    return;
  }
  view.innerHTML = '<div class="card empty">Page not found. <a href="#/">Go home</a></div>';
}
window.addEventListener('hashchange', router);

const setNavVisible = (on) => { document.querySelector('.nav').hidden = !on; };

async function boot() {
  try {
    session = await (await fetch('/api/session')).json();
  } catch {
    view.innerHTML = '<div class="card empty">😕 Can\'t reach the app right now. Check your connection and reload.</div>';
    return;
  }
  if (session.setupProblems?.length) return renderSetup(session.setupProblems);
  if (session.passwordRequired && !session.signedIn) return renderLogin();
  ready = true;
  setNavVisible(true);
  router();
}
boot();

function renderLogin() {
  ready = false;
  setNavVisible(false);
  if (modal.open) modal.close();
  view.innerHTML = `<form class="card" id="login-form" style="max-width:420px;margin:3rem auto">
    <img class="hero-art" src="/brand/leaf-babies.png" alt="Three smiling potted plants">
    <h1 class="brand-title">Track My Leaf Babies</h1>
    <p class="tagline">Little leaves. Big responsibilities.</p>
    <p class="muted">Enter your garden's password.</p>
    <label for="pw">Password</label>
    <input id="pw" name="password" type="password" autocomplete="current-password" required>
    <p id="login-error" class="warn" hidden></p>
    <div class="row" style="margin-top:1rem"><button class="primary" type="submit">Open my garden</button></div>
  </form>`;
  const form = view.querySelector('#login-form');
  form.password.focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button');
    btn.disabled = true;
    const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: form.password.value }) });
    btn.disabled = false;
    if (!res.ok) {
      const err = form.querySelector('#login-error');
      err.textContent = (await res.json().catch(() => null))?.error ?? 'Could not sign in';
      err.hidden = false;
      form.password.select();
      return;
    }
    boot();
  });
}

function renderSetup(problems) {
  setNavVisible(false);
  const help = {
    APP_PASSWORD: 'Add an environment variable called <b>APP_PASSWORD</b> (Vercel project → Settings → Environment Variables), then redeploy.',
    APP_DATABASE_URL: 'This deployment was given its own <b>temporary copy</b> of the database, so your plants would not be kept. To protect them the app has stopped here. Add <b>APP_DATABASE_URL</b> and <b>APP_DATABASE_AUTH_TOKEN</b> for your main Turso database (Vercel project → Settings → Environment Variables, Production), then redeploy. Your plants are safe in the main database.',
  };
  view.innerHTML = `<div class="card" style="max-width:640px;margin:2rem auto">
    <h1>🪴 Almost there – setup needed</h1>
    <p>The app is online but a few things still need connecting in your Vercel project:</p>
    <ul>${problems.map((p) => `<li>${help[p] ?? `Connect <b>${esc(p)}</b> under your Vercel project → Storage, then redeploy.`}</li>`).join('')}</ul>
    <p class="small muted">Step-by-step instructions are in the README, under “Deploy to Vercel”.</p></div>`;
}

async function signOut() {
  await fetch('/api/logout', { method: 'POST' });
  renderLogin();
}

// ── Today ────────────────────────────────────────────────────────────────────
function taskRow(t, { showPlant = true } = {}) {
  const [icon] = TASK_TYPES[t.type] ?? ['📝'];
  return `<div class="task" data-task="${t.id}">
    <div class="icon" aria-hidden="true">${icon}</div>
    <div class="info">
      <div class="title">${esc(t.title)}${showPlant ? ` · <a href="#/plants/${t.plantId}">${esc(t.plantName)}</a>` : ''}</div>
      <div class="small muted">${dueLabel(t)} ${esc(repeatText(t))}${t.lastDone ? ` · last done ${niceDate(t.lastDone)}` : ''}</div>
    </div>
    <div class="actions">
      ${t.nextDue ? `<button class="primary icon-btn" data-act="done">✓ Done</button>
      <button class="icon-btn" data-act="snooze" title="Remind me tomorrow">+1 day</button>` : ''}
      ${showPlant ? '' : `<button class="icon-btn" data-act="edit" title="Edit task">✎</button><button class="icon-btn danger" data-act="delete" title="Delete task">🗑</button>`}
    </div>
  </div>`;
}

function bindTaskActions(root, tasks, onChange) {
  root.querySelectorAll('[data-task]').forEach((row) => {
    const id = Number(row.dataset.task);
    row.querySelectorAll('[data-act]').forEach((btn) => btn.addEventListener('click', async () => {
      try {
        const act = btn.dataset.act;
        if (act === 'done') { await api(`/tasks/${id}/complete`, { method: 'POST', body: {} }); toast('Nice! Marked as done 🌿'); }
        if (act === 'snooze') { await api(`/tasks/${id}/snooze`, { method: 'POST', body: { days: 1 } }); toast('Moved to tomorrow'); }
        if (act === 'delete') { if (!confirm('Delete this task?')) return; await api(`/tasks/${id}`, { method: 'DELETE' }); toast('Task deleted'); }
        if (act === 'edit') return openTaskForm(tasks.find((t) => t.id === id).plantId, tasks.find((t) => t.id === id), onChange);
        onChange();
      } catch (err) { toast(err.message, true); }
    }));
  });
}

const WEATHER_ICON = (c) => (c == null ? '' : c === 0 ? '☀️' : c <= 2 ? '🌤️' : c === 3 ? '☁️' : c <= 48 ? '🌫️' : c <= 67 ? '🌧️' : c <= 77 ? '🌨️' : c <= 82 ? '🌦️' : c <= 86 ? '🌨️' : '⛈️');
const dayName = (iso) => (iso === todayISO() ? 'Today' : new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' }));
const deg = (t) => (t == null ? '–' : `${Math.round(t)}°`);

function groupByReason(plants) {
  const groups = new Map();
  for (const p of plants) groups.set(p.reason, [...(groups.get(p.reason) ?? []), p]);
  return [...groups].map(([reason, list]) => `<p><strong>${esc(reason)}:</strong> ${list.map((p) => `<a href="#/plants/${p.id}">${esc(p.name)}</a>`).join(', ')}</p>`).join('');
}

function weatherHtml(w) {
  if (!w) return '';
  if (w.error) return `<div class="card small muted">🌦️ Weather isn't available right now (${esc(w.error)}).</div>`;
  if (!w.location) return '<div class="card small muted">🌦️ <a href="#/settings">Set your location</a> to see the forecast and get frost and extreme-heat warnings.</div>';
  const alerts = w.alerts.map((a) => `<section class="card alert ${a.type}" role="alert">
      <h2>${a.type === 'frost' ? '❄️' : '🔥'} ${esc(a.title)}</h2>
      <p class="small">${a.dates.map((d) => esc(`${dayName(d)} ${niceDate(d)}`)).join(', ')}</p>
      ${a.plants.length ? groupByReason(a.plants) : '<p class="small">None of your outdoor plants look at risk.</p>'}
      <details><summary>What to do</summary><p>${esc(a.advice)}</p></details>
    </section>`).join('');
  return `${alerts}<section class="card weather">
    <div class="row spread"><h2>Weather · ${esc(w.location.name || 'your garden')}</h2></div>
    <div class="forecast">${w.days.map((d) => `<div class="fday${d.min != null && d.min <= 0 ? ' cold' : ''}${d.max != null && d.max >= 35 ? ' hot' : ''}">
      <div class="small">${esc(dayName(d.date))}</div><div class="wicon" aria-hidden="true">${WEATHER_ICON(d.code)}</div>
      <div><strong>${deg(d.max)}</strong> <span class="muted">${deg(d.min)}</span></div>
      ${d.rain ? `<div class="small muted">${Math.round(d.rain * 10) / 10} mm</div>` : ''}</div>`).join('')}</div>
    <p class="credit"><a href="${safeUrl(w.credit.url)}" target="_blank" rel="noopener">${esc(w.credit.text)}</a></p></section>`;
}

async function renderToday() {
  const [agenda, plants, weather] = await Promise.all([
    api('/tasks/agenda?days=7'), api('/plants'), api('/weather').catch((err) => ({ error: err.message })),
  ]);
  if (!plants.length) {
    view.innerHTML = `<div class="card empty welcome"><img class="hero-art" src="/brand/leaf-babies-standing.png" alt="Three happy potted plants">
      <h1 class="brand-title">Welcome to Track My Leaf Babies</h1>
      <p class="tagline">Little leaves. Big responsibilities.</p>
      <p>Add your first leaf baby to start scheduling watering and care.</p>
      <a class="btn accent" href="#/plants/new">+ Add a plant</a></div>${weatherHtml(weather)}`;
    return;
  }
  const section = (title, list, chip) => `<section class="card"><h2 class="section-title">${title} ${chip}</h2>
    ${list.length ? list.map((t) => taskRow(t)).join('') : '<p class="muted small">Nothing here.</p>'}</section>`;
  const nothing = !agenda.overdue.length && !agenda.dueToday.length;
  const thirsty = [...agenda.overdue, ...agenda.dueToday].filter((t) => t.type === 'water');
  view.innerHTML = `
    <div class="row spread"><h1>Today · ${esc(niceDate(agenda.today))}</h1><a class="btn" href="#/plants/new">+ Add plant</a></div>
    ${weatherHtml(weather)}
    ${thirsty.length >= 2 ? `<div class="row" style="margin-bottom:1rem"><button class="primary" id="water-all">💧 Water all (${thirsty.length})</button>
      <span class="small muted">Marks every watering due today as done</span></div>` : ''}
    ${nothing ? '<div class="card empty">🎉 All your leaf babies are happy – nothing due today.</div>' : ''}
    ${agenda.overdue.length ? section('Overdue', agenda.overdue, `<span class="chip red">${agenda.overdue.length}</span>`) : ''}
    ${agenda.dueToday.length ? section('Due today', agenda.dueToday, `<span class="chip amber">${agenda.dueToday.length}</span>`) : ''}
    ${section('Next 7 days', agenda.upcoming, `<span class="chip">${agenda.upcoming.length}</span>`)}`;
  bindTaskActions(view, [...agenda.overdue, ...agenda.dueToday, ...agenda.upcoming], renderToday);
  view.querySelector('#water-all')?.addEventListener('click', async () => {
    try {
      const { done } = await api('/tasks/water-all', { method: 'POST', body: {} });
      toast(`Watered ${done.length} plant${done.length === 1 ? '' : 's'} 💧`);
      renderToday();
    } catch (err) { toast(err.message, true); }
  });
}

// ── Plant list ───────────────────────────────────────────────────────────────
const PLANT_VIEWS = [['list', '☰', 'List'], ['small', '▦', 'Small'], ['medium', '▣', 'Medium'], ['large', '▢', 'Large']];
const savedView = () => { const v = localStorage.getItem('plantView'); return PLANT_VIEWS.some(([k]) => k === v) ? v : 'large'; };

function plantsHtml(plants, mode) {
  const nick = (p) => (p.nickname ? ` <span class="muted">“${esc(p.nickname)}”</span>` : '');
  const next = (p) => (p.nextTask ? `${esc((TASK_TYPES[p.nextTask.type] ?? ['📝'])[0])} ${esc(p.nextTask.title)} · ${dueLabel(p.nextTask)}` : '');
  if (mode === 'list') {
    return `<div class="card plant-list">${plants.map((p) => `<a class="plant-row" href="#/plants/${p.id}">
      ${coverImg(p.cover, '')}
      <div class="info"><div class="name">${esc(p.name)}${nick(p)}</div>
      ${p.location ? `<div class="small muted">📍 ${esc(p.location)}</div>` : ''}
      ${p.nextTask ? `<div class="small">${next(p)}</div>` : ''}</div></a>`).join('')}</div>`;
  }
  if (mode === 'small') {
    return `<div class="plant-grid v-small">${plants.map((p) => `<a class="plant-card" href="#/plants/${p.id}" title="${esc(p.name)}" aria-label="${esc(p.name)}">
      ${coverImg(p.cover, p.name)}</a>`).join('')}</div>`;
  }
  if (mode === 'medium') {
    return `<div class="plant-grid v-medium">${plants.map((p) => `<a class="plant-card" href="#/plants/${p.id}">
      ${coverImg(p.cover, '')}<div class="body"><div class="name">${esc(p.name)}</div></div></a>`).join('')}</div>`;
  }
  return `<div class="plant-grid">${plants.map((p) => `<a class="plant-card" href="#/plants/${p.id}">
    ${coverImg(p.cover, p.name)}
    <div class="body"><div class="name">${esc(p.name)}${nick(p)}</div>
    ${p.location ? `<div class="small muted">📍 ${esc(p.location)}</div>` : ''}
    ${p.nextTask ? `<div class="small" style="margin-top:.3rem">${next(p)}</div>` : ''}
    </div></a>`).join('')}</div>`;
}

async function renderPlants() {
  let mode = savedView();
  view.innerHTML = `<div class="row spread"><h1>My plants</h1><a class="btn accent" href="#/plants/new">+ Add plant</a></div>
    <div class="row toolbar">
      <input id="search" type="search" placeholder="Search by name or location…" aria-label="Search plants">
      <div class="seg" role="radiogroup" aria-label="View">${PLANT_VIEWS.map(([k, icon, label]) => `<button type="button" role="radio" data-view="${k}" aria-checked="${k === mode}" title="${label}"><span aria-hidden="true">${icon}</span> ${label}</button>`).join('')}</div>
    </div>
    <div id="list"></div>`;
  const list = view.querySelector('#list');
  let plants = [];
  let query = '';
  const draw = () => {
    list.innerHTML = plants.length
      ? plantsHtml(plants, mode)
      : `<div class="card empty">${query ? 'No plants match that search.' : 'No plants yet. <a href="#/plants/new">Add your first plant</a>.'}</div>`;
  };
  const load = async (q = '') => {
    query = q;
    plants = await api(`/plants${q ? `?q=${encodeURIComponent(q)}` : ''}`);
    draw();
  };
  view.querySelectorAll('[data-view]').forEach((btn) => btn.addEventListener('click', () => {
    mode = btn.dataset.view;
    localStorage.setItem('plantView', mode);
    view.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-checked', String(b === btn)));
    draw();
  }));
  let t;
  view.querySelector('#search').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => load(e.target.value.trim()), 200); });
  await load();
}

// ── Add / edit plant ─────────────────────────────────────────────────────────
async function renderPlantForm(id) {
  const p = id ? await api(`/plants/${id}`) : {};
  view.innerHTML = `<form class="card" id="plant-form">
    <h1>${id ? `Edit ${esc(p.name)}` : 'Add a plant'}</h1>
    <label for="name">Plant name *</label>
    <input id="name" name="name" required maxlength="100" value="${esc(p.name)}" placeholder="e.g. Tomato, Lavender, Rose" autocomplete="off">
    <div class="grid-2">
      <div><label for="nickname">Nickname <span class="hint">(optional)</span></label><input id="nickname" name="nickname" maxlength="100" value="${esc(p.nickname)}" placeholder="e.g. Big Bertha"></div>
      <div><label for="scientificName">Scientific name <span class="hint">(filled in by import)</span></label><input id="scientificName" name="scientificName" maxlength="150" value="${esc(p.scientificName)}"></div>
    </div>
    <label for="location">Where is it? <span class="hint">location note</span></label>
    <input id="location" name="location" maxlength="300" value="${esc(p.location)}" placeholder="e.g. Raised bed 2, by the south fence">
    <div class="grid-2">
      <div><label for="growingIn">Growing in</label><select id="growingIn" name="growingIn"><option value="">—</option>
        ${Object.entries(GROWING_IN).map(([k, v]) => `<option value="${k}" ${p.growingIn === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div><label for="plantedOn">Planted on</label><input id="plantedOn" name="plantedOn" type="date" value="${esc(p.plantedOn)}" max="${todayISO()}"></div>
    </div>
    <label for="notes">Notes</label>
    <textarea id="notes" name="notes" maxlength="5000" placeholder="Variety, where you bought it, anything to remember…">${esc(p.notes)}</textarea>
    ${id ? '' : '<label class="check"><input type="checkbox" name="importNow" checked> Look up care advice after saving</label>'}
    <div class="row" style="margin-top:1rem">
      <button class="primary" type="submit">${id ? 'Save changes' : 'Add plant'}</button>
      <a class="btn" href="${id ? `#/plants/${id}` : '#/plants'}">Cancel</a>
    </div></form>`;
  view.querySelector('#name').focus();
  view.querySelector('#plant-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { importNow, ...data } = formData(e.target);
    try {
      const saved = id ? await api(`/plants/${id}`, { method: 'PATCH', body: data }) : await api('/plants', { method: 'POST', body: data });
      toast(id ? 'Saved' : `${saved.name} added 🌱`);
      location.hash = `#/plants/${saved.id}${importNow ? '?import' : ''}`;
    } catch (err) { toast(err.message, true); }
  });
}

// ── Plant detail ─────────────────────────────────────────────────────────────
async function renderPlant(id, query = '') {
  const p = await api(`/plants/${id}`);
  const reload = () => renderPlant(id);
  const cover = p.cover;
  const careKeys = p.careFields.filter((f) => p.care.fields[f.key]);

  view.innerHTML = `
    <p><a href="#/plants">← All plants</a></p>
    <section class="card hero">
      <div>
        ${cover ? `<img src="${safeUrl(cover.src)}" alt="${esc(p.name)}" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'placeholder',textContent:'🪴'}))">` : '<div class="placeholder">🪴</div>'}
        ${cover?.kind === 'web' ? `<div class="credit">${cover.credit ? `© ${esc(cover.credit)}` : '<span class="chip amber">Add credit</span>'}${cover.license ? ` · ${cover.licenseUrl ? `<a href="${safeUrl(cover.licenseUrl)}" target="_blank" rel="noopener">${esc(cover.license)}</a>` : esc(cover.license)}` : ''}${cover.sourceUrl ? ` · <a href="${safeUrl(cover.sourceUrl)}" target="_blank" rel="noopener">source</a>` : ''}</div>` : ''}
        <div class="row" style="margin-top:.5rem"><button class="icon-btn" id="find-image">🔎 Find web image</button><button class="icon-btn" id="add-photo">📷 Add my photo</button></div>
      </div>
      <div>
        <h1>${esc(p.name)}${p.nickname ? ` <span class="muted">“${esc(p.nickname)}”</span>` : ''}</h1>
        ${p.scientificName ? `<p class="sci">${esc(p.scientificName)}</p>` : ''}
        <dl class="facts">
          <dt>📍 Location</dt><dd>${p.location ? esc(p.location) : '<span class="muted">Not set</span>'}</dd>
          ${p.growingIn ? `<dt>Growing</dt><dd>${esc(GROWING_IN[p.growingIn])}</dd>` : ''}
          ${p.plantedOn ? `<dt>Planted</dt><dd>${esc(niceDate(p.plantedOn))}</dd>` : ''}
        </dl>
        ${p.notes ? `<p style="white-space:pre-wrap">${esc(p.notes)}</p>` : ''}
        <div class="row"><a class="btn" href="#/plants/${p.id}/edit">✎ Edit details</a><button class="danger" id="delete-plant">Delete plant</button></div>
      </div>
    </section>

    <section class="card" id="tasks">
      <div class="row spread"><h2>Care schedule</h2><button class="primary icon-btn" id="add-task">+ Add task</button></div>
      ${p.tasks.length ? p.tasks.map((t) => taskRow({ ...t, plantName: p.name }, { showPlant: false })).join('') : '<p class="muted">No care tasks yet. Import care advice to get suggestions, or add one yourself.</p>'}
    </section>

    <section class="card" id="care">
      <div class="row spread"><h2>Care advice</h2>
        <div class="row"><button class="icon-btn" id="edit-care">✎ Edit</button><button class="primary icon-btn" id="import-care">⬇ Import care advice</button></div></div>
      ${careKeys.length ? careKeys.map((f) => {
        const v = p.care.fields[f.key];
        return `<div class="care-field"><div class="label">${esc(f.label)}</div><div class="value">${esc(v.value)}</div>
          <div class="src">${v.edited ? '✎ Edited by you' : `Source: ${v.sourceUrl ? `<a href="${safeUrl(v.sourceUrl)}" target="_blank" rel="noopener">${esc(v.source)}</a>` : esc(v.source)}`}</div></div>`;
      }).join('') : '<p class="muted">No care advice yet. Use <b>Import care advice</b> to pull it in from trusted sources.</p>'}
    </section>

    <section class="card" id="photos">
      <div class="row spread"><h2>Progress photos</h2><button class="icon-btn" id="add-photo-2">📷 Add photo</button></div>
      ${p.photos.length ? `<div class="timeline">${p.photos.map((ph) => `<div class="photo">
        <img src="${safeUrl(ph.thumb)}" alt="${esc(ph.caption || p.name)}" loading="lazy" onerror="this.style.opacity=.2">
        <div class="meta">${ph.takenOn ? `<b>${esc(niceDate(ph.takenOn))}</b> ` : ''}${esc(ph.caption)}
          ${ph.kind === 'web' ? `<div class="muted">🌐 ${ph.credit ? esc(ph.credit) : 'web image'}${ph.license ? ` · ${esc(ph.license)}` : ''}</div>` : ''}
          <div class="row">${p.coverPhotoId === ph.id ? '<span class="chip">Cover</span>' : `<button class="link" data-cover="${ph.id}">Set as cover</button>`}
          <button class="link danger" data-del-photo="${ph.id}">Delete</button></div></div></div>`).join('')}</div>`
        : '<p class="muted">Add photos over time to track how your plant is growing.</p>'}
    </section>

    ${p.log.length ? `<section class="card"><h2>Care log</h2><ul class="log small">${p.log.map((l) => `<li>${esc(niceDate(l.onDate))} – ${esc(l.title ?? 'Task')} ${l.action === 'done' ? '✓' : '(skipped)'}${l.note ? ` – ${esc(l.note)}` : ''}</li>`).join('')}</ul></section>` : ''}`;

  view.querySelector('#delete-plant').addEventListener('click', async () => {
    if (!confirm(`Delete ${p.name} and all its tasks and photos?`)) return;
    try { await api(`/plants/${p.id}`, { method: 'DELETE' }); toast('Plant deleted'); location.hash = '#/plants'; } catch (err) { toast(err.message, true); }
  });
  view.querySelector('#add-task').addEventListener('click', () => openTaskForm(p.id, null, reload));
  bindTaskActions(view.querySelector('#tasks'), p.tasks, reload);
  view.querySelector('#import-care').addEventListener('click', () => openImport(p, reload));
  view.querySelector('#edit-care').addEventListener('click', () => openCareEditor(p, reload));
  view.querySelector('#find-image').addEventListener('click', () => openImageSearch(p, reload));
  for (const sel of ['#add-photo', '#add-photo-2']) view.querySelector(sel).addEventListener('click', () => openUpload(p, reload));
  view.querySelectorAll('[data-cover]').forEach((b) => b.addEventListener('click', async () => {
    try { await api(`/photos/${b.dataset.cover}/cover`, { method: 'POST' }); reload(); } catch (err) { toast(err.message, true); }
  }));
  view.querySelectorAll('[data-del-photo]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Delete this photo?')) return;
    try { await api(`/photos/${b.dataset.delPhoto}`, { method: 'DELETE' }); reload(); } catch (err) { toast(err.message, true); }
  }));

  if (query === 'import') {
    history.replaceState(null, '', `#/plants/${p.id}`);
    openImport(p, reload);
  }
}

// ── Task form ────────────────────────────────────────────────────────────────
function openTaskForm(plantId, task, onDone) {
  const t = task ?? { type: 'water', intervalDays: 7, nextDue: todayISO() };
  const body = openModal(`<form id="task-form">
    <div class="modal-head"><h2>${task ? 'Edit task' : 'Add care task'}</h2><button type="button" class="link" data-close>Close</button></div>
    <div class="grid-2">
      <div><label for="t-type">Type</label><select id="t-type" name="type">${Object.entries(TASK_TYPES).map(([k, [i, l]]) => `<option value="${k}" ${t.type === k ? 'selected' : ''}>${i} ${l}</option>`).join('')}</select></div>
      <div><label for="t-title">Title <span class="hint">(optional)</span></label><input id="t-title" name="title" maxlength="120" value="${esc(task?.title ?? '')}" placeholder="e.g. Water deeply at the base"></div>
    </div>
    <div class="grid-2">
      <div><label for="t-int">Repeat every (days) <span class="hint">blank = one-off</span></label><input id="t-int" name="intervalDays" type="number" min="1" max="3650" value="${esc(t.intervalDays ?? '')}"></div>
      <div><label for="t-wint">In winter, every (days) <span class="hint">optional</span></label><input id="t-wint" name="winterIntervalDays" type="number" min="1" max="3650" value="${esc(t.winterIntervalDays ?? '')}"></div>
    </div>
    <label for="t-due">Next due</label><input id="t-due" name="nextDue" type="date" value="${esc(t.nextDue ?? todayISO())}">
    <label for="t-notes">Notes</label><textarea id="t-notes" name="notes" maxlength="2000">${esc(t.notes ?? '')}</textarea>
    <div class="row" style="margin-top:1rem"><button class="primary" type="submit">${task ? 'Save' : 'Add task'}</button></div></form>`);
  body.querySelector('#task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    const payload = { ...d, intervalDays: d.intervalDays || null, winterIntervalDays: d.winterIntervalDays || null, nextDue: d.nextDue || null };
    try {
      if (task) await api(`/tasks/${task.id}`, { method: 'PATCH', body: payload });
      else await api(`/plants/${plantId}/tasks`, { method: 'POST', body: payload });
      modal.close(); toast('Task saved'); onDone();
    } catch (err) { toast(err.message, true); }
  });
}

// ── Import care advice ───────────────────────────────────────────────────────
const SOURCE_LABELS = { library: 'Built-in library', perenual: 'Perenual', inaturalist: 'iNaturalist', wikipedia: 'Wikipedia' };

function openImport(plant, onDone) {
  const body = openModal(`
    <div class="modal-head"><h2>Import care advice</h2><button class="link" data-close>Close</button></div>
    <p class="small muted">Search trusted sources, then pick the right match. Import several sources to fill more fields – your own edits are kept.</p>
    <form id="imp-search" class="row"><input name="q" value="${esc(plant.scientificName || plant.name)}" aria-label="Plant to search for" style="flex:1"><button class="primary">Search</button></form>
    <div id="imp-results" style="margin-top:.8rem"></div>`);
  const results = body.querySelector('#imp-results');
  const search = async (q) => {
    results.innerHTML = '<p class="muted"><span class="spinner"></span> Searching sources…</p>';
    try {
      const { results: rs, errors } = await api(`/care/search?q=${encodeURIComponent(q)}`);
      results.innerHTML = `${errors.length ? `<div class="warn">Not available right now: ${errors.map((e) => esc(`${e.source} (${e.message})`)).join(', ')}. Other sources still work.</div>` : ''}
        ${rs.length ? rs.map((r, i) => `<button class="result" data-i="${i}">
          ${r.thumbnail ? `<img src="${safeUrl(r.thumbnail)}" alt="">` : `<span class="ph">${r.source === 'library' ? '📗' : '🌿'}</span>`}
          <span><b>${esc(r.name)}</b>${r.scientificName ? ` <i class="muted">${esc(r.scientificName)}</i>` : ''}<br>
          <span class="chip ${r.source === 'library' ? '' : 'grey'}">${esc(SOURCE_LABELS[r.source] ?? r.source)}</span> <span class="small muted">${esc(r.summary)}</span></span></button>`).join('')
        : '<p class="muted">No matches. Try the scientific name or a simpler name (e.g. "rose").</p>'}
        ${rs.length ? `<label class="check"><input type="checkbox" id="overwrite"> Replace fields I have edited myself</label>` : ''}`;
      results.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => doImport(rs[Number(b.dataset.i)])));
    } catch (err) { results.innerHTML = `<div class="warn">${esc(err.message)}</div>`; }
  };
  const doImport = async (r) => {
    const overwrite = results.querySelector('#overwrite')?.checked ?? false;
    results.innerHTML = '<p class="muted"><span class="spinner"></span> Importing…</p>';
    try {
      const imp = await api(`/plants/${plant.id}/care/import`, { method: 'POST', body: { source: r.source, id: r.id, overwrite } });
      showSuggestions(plant, imp, onDone);
    } catch (err) { results.innerHTML = `<div class="warn">${esc(err.message)}</div>`; }
  };
  body.querySelector('#imp-search').addEventListener('submit', (e) => { e.preventDefault(); search(e.target.q.value.trim()); });
  search(plant.scientificName || plant.name);
}

function describeSuggestion(t) {
  const [icon, label] = TASK_TYPES[t.type] ?? ['📝', 'Task'];
  const when = t.month ? `each ${MONTHS[t.month - 1]}${t.intervalDays && t.intervalDays < 365 ? ` then every ${t.intervalDays} days` : ''}` : repeatText(t).toLowerCase();
  return `${icon} ${esc(t.title ?? label)} – ${esc(when)}${t.note ? ` <span class="hint">(${esc(t.note)})</span>` : ''}`;
}

function showSuggestions(plant, imp, onDone) {
  const existingTypes = new Set(plant.tasks.map((t) => t.type));
  const img = imp.image && !plant.coverPhotoId ? imp.image : null;
  const body = openModal(`
    <div class="modal-head"><h2>Imported from ${esc(imp.source)}</h2><button class="link" data-close>Close</button></div>
    <p>${imp.changed.length ? `✓ Updated ${imp.changed.length} care field${imp.changed.length === 1 ? '' : 's'}.` : 'No new information from this source.'}
      ${imp.kept.length ? `<br><span class="small muted">Kept your own edits for: ${esc(imp.kept.join(', '))}.</span>` : ''}</p>
    <form id="sugg">
      ${imp.suggestedTasks.length ? `<h3>Suggested care tasks</h3>
        ${imp.suggestedTasks.map((t, i) => `<label class="check"><input type="checkbox" name="t${i}" ${existingTypes.has(t.type) ? '' : 'checked'}> <span>${describeSuggestion(t)}${existingTypes.has(t.type) ? ' <span class="hint">(you already have a task of this type)</span>' : ''}</span></label>`).join('')}
        <p class="small muted">Watering advice is a starting point – check the soil and adjust for weather, soil type and pot size.</p>` : ''}
      ${img ? `<h3>Picture</h3><label class="check"><input type="checkbox" name="img" checked> <span>Use this picture as the cover<br>
        <img src="${safeUrl(img.thumbUrl)}" alt="" style="max-width:160px;border-radius:8px;margin-top:.3rem"><span class="small muted">${esc(img.credit)} · ${esc(img.license)}</span></span></label>` : ''}
      <div class="row" style="margin-top:1rem"><button class="primary" type="submit">Done</button></div>
    </form>`);
  body.querySelector('#sugg').addEventListener('submit', async (e) => {
    e.preventDefault();
    const chosen = imp.suggestedTasks.filter((_, i) => e.target[`t${i}`]?.checked);
    try {
      for (const t of chosen) {
        await api(`/plants/${plant.id}/tasks`, { method: 'POST', body: { type: t.type, title: t.title, intervalDays: t.intervalDays ?? null, winterIntervalDays: t.winterIntervalDays ?? null, month: t.month ?? null } });
      }
      if (img && e.target.img?.checked) await api(`/plants/${plant.id}/photos/web`, { method: 'POST', body: { ...img, setCover: true } });
      modal.close();
      toast(chosen.length ? `Added ${chosen.length} task${chosen.length === 1 ? '' : 's'} 🌿` : 'Care advice imported');
      onDone();
    } catch (err) { toast(err.message, true); }
  });
}

// ── Edit care advice ─────────────────────────────────────────────────────────
function openCareEditor(plant, onDone) {
  const body = openModal(`<form id="care-form">
    <div class="modal-head"><h2>Edit care advice</h2><button type="button" class="link" data-close>Close</button></div>
    <p class="small muted">Your edits are marked “Edited by you” and are kept when you import again.</p>
    ${plant.careFields.map((f) => `<label for="cf-${f.key}">${esc(f.label)}</label>
      <textarea id="cf-${f.key}" name="${f.key}" maxlength="4000" rows="2">${esc(plant.care.fields[f.key]?.value ?? '')}</textarea>`).join('')}
    <div class="row" style="margin-top:1rem"><button class="primary" type="submit">Save</button></div></form>`);
  body.querySelector('#care-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fields = formData(e.target);
    for (const k of Object.keys(fields)) if (fields[k] === (plant.care.fields[k]?.value ?? '')) delete fields[k];
    try { await api(`/plants/${plant.id}/care`, { method: 'PATCH', body: { fields } }); modal.close(); toast('Care advice saved'); onDone(); } catch (err) { toast(err.message, true); }
  });
}

// ── Web images ───────────────────────────────────────────────────────────────
function openImageSearch(plant, onDone) {
  const body = openModal(`
    <div class="modal-head"><h2>Find a web image</h2><button class="link" data-close>Close</button></div>
    <p class="small muted">Freely licensed images from Wikimedia Commons and iNaturalist. Credit and licence are saved with the picture.</p>
    <form id="img-search" class="row"><input name="q" value="${esc(plant.scientificName || plant.name)}" aria-label="Image search" style="flex:1"><button class="primary">Search</button></form>
    <div id="img-results" style="margin-top:.8rem"></div>
    <details style="margin-top:1rem"><summary>Or paste an image address</summary>
      <form id="img-url"><label for="iu">Image address (https://…)</label><input id="iu" name="url" type="url" required placeholder="https://…">
      <div class="grid-2"><div><label for="ic">Credit / author</label><input id="ic" name="credit" maxlength="300"></div>
      <div><label for="il">Licence</label><input id="il" name="license" maxlength="100" placeholder="e.g. CC BY 4.0"></div></div>
      <label for="is">Page it came from</label><input id="is" name="sourceUrl" type="url" placeholder="https://…">
      <div class="warn">Only use images you have permission to use, and add the credit and licence.</div>
      <button class="primary" type="submit">Save image as cover</button></form></details>`);
  const out = body.querySelector('#img-results');
  const save = async (img) => {
    try { await api(`/plants/${plant.id}/photos/web`, { method: 'POST', body: { ...img, setCover: true } }); modal.close(); toast('Cover image set'); onDone(); } catch (err) { toast(err.message, true); }
  };
  const search = async (q) => {
    out.innerHTML = '<p class="muted"><span class="spinner"></span> Searching…</p>';
    try {
      const { results, errors } = await api(`/images/search?q=${encodeURIComponent(q)}`);
      out.innerHTML = `${errors.length ? `<div class="warn">Not available right now: ${errors.map((e) => esc(e.source)).join(', ')}</div>` : ''}
        ${results.length ? `<div class="img-grid">${results.map((r, i) => `<button class="img-pick" data-i="${i}" title="Use this image">
          <img src="${safeUrl(r.thumbUrl)}" alt="${esc(r.title ?? '')}" loading="lazy"><div class="meta">${esc(r.credit)}<br>${esc(r.license)} · ${esc(r.source)}</div></button>`).join('')}</div>`
        : '<p class="muted">No images found. Try the scientific name.</p>'}`;
      out.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => save(results[Number(b.dataset.i)])));
    } catch (err) { out.innerHTML = `<div class="warn">${esc(err.message)}</div>`; }
  };
  body.querySelector('#img-search').addEventListener('submit', (e) => { e.preventDefault(); search(e.target.q.value.trim()); });
  body.querySelector('#img-url').addEventListener('submit', (e) => { e.preventDefault(); const d = formData(e.target); save({ ...d, sourceUrl: d.sourceUrl || null }); });
  search(plant.scientificName || plant.name);
}

// ── Upload own photo ─────────────────────────────────────────────────────────
/** Shrink big photos (longest side 2048 px, JPEG) so they upload quickly and fit hosting limits. */
async function shrinkImage(file, maxSide = 2048) {
  if (!file || !file.type?.startsWith('image/') || file.type === 'image/gif') return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 2.5 * 1024 * 1024 && file.type !== 'image/heic') { bmp.close(); return file; }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob ? new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`, { type: 'image/jpeg' }) : file;
  } catch {
    return file; // the browser can't read this format (e.g. HEIC on some browsers): send as-is
  }
}
function openUpload(plant, onDone) {
  const body = openModal(`<form id="up-form">
    <div class="modal-head"><h2>Add a progress photo</h2><button type="button" class="link" data-close>Close</button></div>
    <label for="up-file">Photo <span class="hint">JPEG, PNG, WebP, GIF or HEIC · large photos are shrunk automatically</span></label>
    <input id="up-file" name="photo" type="file" accept="image/*" capture="environment" required>
    <div class="grid-2">
      <div><label for="up-cap">Caption</label><input id="up-cap" name="caption" maxlength="500" placeholder="e.g. First flowers!"></div>
      <div><label for="up-date">Taken on</label><input id="up-date" name="takenOn" type="date" value="${todayISO()}" max="${todayISO()}"></div>
    </div>
    <label class="check"><input type="checkbox" name="setCover" ${plant.coverPhotoId ? '' : 'checked'}> Use as cover photo</label>
    <div class="row" style="margin-top:1rem"><button class="primary" type="submit">Upload</button></div></form>`);
  body.querySelector('#up-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'Preparing…';
    const file = await shrinkImage(fd.get('photo'));
    if (file.size > 10 * 1024 * 1024) { btn.disabled = false; btn.textContent = 'Upload'; return toast('Photo is too large (max 10 MB)', true); }
    fd.set('photo', file, file.name);
    fd.set('setCover', e.target.setCover.checked ? 'true' : 'false');
    btn.textContent = 'Uploading…';
    try { await api(`/plants/${plant.id}/photos`, { method: 'POST', form: fd }); modal.close(); toast('Photo added 📷'); onDone(); }
    catch (err) { toast(err.message, true); btn.disabled = false; btn.textContent = 'Upload'; }
  });
}

// ── Settings ─────────────────────────────────────────────────────────────────
// ── Notifications (Web Push) ─────────────────────────────────────────────────
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function b64ToBytes(b64) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}
async function enableNotifications() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked. Allow them for this site in your browser settings.');
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const { publicKey } = await api('/push/key');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
  await api('/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
}
async function disableNotifications() {
  const sub = await currentSubscription();
  if (!sub) return;
  await api('/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {});
  await sub.unsubscribe();
}

// ── Settings ─────────────────────────────────────────────────────────────────
async function renderSettings() {
  const [me, sources, sub, info, auto] = await Promise.all([api('/me'), api('/sources'), currentSubscription().catch(() => null), api('/backup/info').catch(() => null), api('/backup/auto').catch(() => null)]);
  const loc = me.location;
  const pushHtml = !pushSupported()
    ? (isIOS() && !isStandalone()
      ? '<p class="warn">On iPhone and iPad, notifications only work once the app is on your Home Screen: tap <strong>Share</strong> → <strong>Add to Home Screen</strong>, open Track My Leaf Babies from the new icon, then come back here. (Needs iOS 16.4 or later.)</p>'
      : '<p class="warn">This browser can\'t show notifications. Warnings will still appear on the Today page.</p>')
    : `<p>${sub ? '✅ Notifications are on for this device.' : 'Get a notification on this device when frost or extreme heat is forecast.'}</p>
       <div class="row">${sub ? '<button id="push-test">Send a test</button><button id="push-off">Turn off on this device</button>' : '<button class="primary" id="push-on">🔔 Turn on notifications</button>'}</div>
       ${isIOS() ? '' : '<p class="small muted">On iPhone, add the app to your Home Screen first (Share → Add to Home Screen) and turn notifications on from there.</p>'}`;

  view.innerHTML = `<h1>Settings</h1>
    <form class="card" id="me-form">
      <h2>You</h2>
      <label for="s-name">Name</label><input id="s-name" name="name" value="${esc(me.name)}" maxlength="100">
      <label for="s-hemi">Hemisphere <span class="hint">sets which months count as winter (set automatically from your location)</span></label>
      <select id="s-hemi" name="hemisphere">
        <option value="north" ${me.hemisphere === 'north' ? 'selected' : ''}>Northern (winter Dec–Feb)</option>
        <option value="south" ${me.hemisphere === 'south' ? 'selected' : ''}>Southern (winter Jun–Aug)</option></select>
      <div class="row" style="margin-top:1rem"><button class="primary">Save</button></div>
    </form>

    <form class="card" id="water-form">
      <h2>💧 Watering days</h2>
      <label class="check"><input type="checkbox" name="alignWatering" ${me.alignWatering ? 'checked' : ''}>
        <span><strong>Line up watering days</strong><br><span class="small muted">Plants on the same schedule are watered on the same days – e.g. all your every-3-days plants fall due together. Plants on a 6-day schedule land on every other one of those days. A date may move by up to half its interval once to join in.</span></span></label>
      <label for="s-anchor">Count shared days from <span class="hint">any date you watered everything</span></label>
      <input id="s-anchor" type="date" name="wateringAnchor" value="${esc(me.wateringAnchor ?? todayISO())}">
      <div class="row" style="margin-top:1rem"><button class="primary">Save</button></div>
    </form>

    <section class="card" id="weather-card">
      <h2>🌦️ Weather warnings</h2>
      <p>${loc ? `Location: <strong>${esc(loc.name || `${loc.latitude}, ${loc.longitude}`)}</strong> <button class="link" id="loc-clear">Remove</button>` : 'Set where your garden is to see the forecast and get frost and extreme-heat warnings.'}</p>
      <form id="loc-search" class="row" role="search">
        <input name="q" placeholder="Town or suburb, e.g. Bristol" aria-label="Search for a town" style="flex:1;min-width:12rem" minlength="2" maxlength="100" required>
        <button>Search</button>
      </form>
      <div id="loc-results"></div>
      <button type="button" class="link" id="loc-here">📍 Use my current location</button>
      <p class="small muted">Only your location rounded to about 1 km is sent to Open-Meteo, the free weather service used for forecasts.</p>
      <form id="limits-form">
        <div class="grid-2">
          <div><label for="s-frost">Frost warning at or below (°C)</label><input id="s-frost" name="frostThreshold" type="number" min="-10" max="10" step="0.5" value="${esc(me.frostThreshold)}"></div>
          <div><label for="s-heat">Heat warning at or above (°C)</label><input id="s-heat" name="heatThreshold" type="number" min="25" max="50" step="0.5" value="${esc(me.heatThreshold)}"></div>
        </div>
        <div class="row" style="margin-top:.8rem"><button class="primary">Save limits</button></div>
      </form>
    </section>

    <section class="card"><h2>🔔 Notifications</h2>
      ${pushHtml}
      <label class="check"><input type="checkbox" id="s-summary" ${me.dailySummary ? 'checked' : ''}>
        <span>Also send a morning summary of care tasks due that day</span></label>
      <p class="small muted">Warnings are checked once a day in the early morning and each is sent only once.</p>
    </section>

    <section class="card"><h2>Reminders in your calendar</h2>
      <p>Download your care tasks as a calendar file and import it into Google Calendar, Apple Calendar or Outlook.
      Re-download after adding tasks to refresh it.</p>
      <a class="btn primary" href="/api/calendar.ics" download>📅 Download calendar (.ics)</a></section>
    <section class="card"><h2>Care advice sources</h2>
      <ul>${sources.map((s) => `<li>${esc(s.name)} – ${s.enabled ? '<span class="chip">On</span>' : '<span class="chip grey">Off – add PERENUAL_API_KEY to .env</span>'} <span class="small muted">${esc(s.kinds.join(', '))}</span></li>`).join('')}</ul></section>
    <section class="card" id="data-card"><h2>💾 Your data &amp; backups</h2>
      ${info?.perDeploymentCopy ? '<p class="warn"><strong>⚠️ This version of the app is saving to its own temporary copy of the database.</strong> Plants you add now will seem to disappear after the next update. Set APP_DATABASE_URL and APP_DATABASE_AUTH_TOKEN in Vercel to your main database (see the README), then redeploy.</p>' : ''}
      ${info ? `<p>Saved in: <strong>${esc(info.database)}</strong><br><span class="small muted">${info.plants} plant${info.plants === 1 ? '' : 's'} · ${info.tasks} care task${info.tasks === 1 ? '' : 's'} · ${info.photos} photo${info.photos === 1 ? '' : 's'}</span></p>` : ''}
      <p class="small muted">App updates never delete your plants: the live app always uses this same database, and it stops with a setup message rather than start on an empty copy.</p>
      <div class="row">
        <a class="btn primary" href="/api/backup" download>⬇️ Download backup</a>
        <label class="btn" style="margin:0;font-weight:700">⬆️ Restore from backup<input type="file" id="restore-file" accept="application/json,.json" hidden></label>
      </div>
      <p class="small muted">The backup has your plants, care advice, tasks, history, settings and photo details. Your own photo files stay in photo storage and reappear after a restore into this app.</p>
      ${auto?.enabled ? `<h3>Automatic backups</h3>
      <p class="small muted">A backup is saved to your private storage every day; the last ${auto.keepDays} days are kept.</p>
      ${auto.backups.length ? `<ul class="auto-backups">${auto.backups.slice(0, 7).map((b) => `<li><span>${esc(niceDate(b.date))}</span>
        <span class="row"><a class="link" href="/api/backup/auto/${esc(b.date)}" download>Download</a><button type="button" class="link" data-restore-auto="${esc(b.date)}">Restore</button></span></li>`).join('')}</ul>
        ${auto.backups.length > 7 ? `<p class="small muted">…and ${auto.backups.length - 7} older.</p>` : ''}` : '<p class="small muted">No automatic backups yet.</p>'}
      <button type="button" id="backup-now">💾 Back up now</button>` : ''}
    </section>
    <section class="card"><h2>Account</h2>
      ${session.passwordRequired ? '<p>Your garden is protected by a password.</p><button id="sign-out">Sign out on this device</button>' : ''}
      <p class="small muted">There are no separate accounts yet – this app runs as a single gardener. It's built so a proper login can be added later without losing any plants (see docs/adding-login.md).</p></section>`;

  const $ = (sel) => view.querySelector(sel);
  const save = async (body, msg) => {
    try {
      const r = await api('/me', { method: 'PATCH', body });
      toast(r.moved ? `${msg} – ${r.moved} watering task${r.moved === 1 ? '' : 's'} lined up` : msg);
      return r;
    } catch (err) { toast(err.message, true); return null; }
  };
  const setLocation = async (location) => { if (await save({ location }, 'Location saved')) renderSettings(); };

  $('#sign-out')?.addEventListener('click', signOut);
  const restore = async (backup) => {
    const n = Array.isArray(backup.plants) ? backup.plants.length : 0;
    if (!confirm(`Restore ${n} plant${n === 1 ? '' : 's'} from this backup (${backup.exportedAt?.slice(0, 10) ?? 'unknown date'})?\n\nThis replaces the plants currently in the app.`)) return;
    const r = await api('/backup/restore', { method: 'POST', body: { backup, confirm: true } });
    toast(`Restored ${r.plants} plant${r.plants === 1 ? '' : 's'} 🪴`);
    renderSettings();
  };
  $('#backup-now')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    try { await api('/backup/auto', { method: 'POST', body: {} }); toast('Backup saved 💾'); renderSettings(); } catch (err) { toast(err.message, true); e.target.disabled = false; }
  });
  view.querySelectorAll('[data-restore-auto]').forEach((btn) => btn.addEventListener('click', async () => {
    try {
      const res = await fetch(`/api/backup/auto/${btn.dataset.restoreAuto}`, { headers: { 'X-Local-Date': todayISO() } });
      if (!res.ok) throw new Error('Could not open that backup');
      await restore(await res.json());
    } catch (err) { toast(err.message, true); }
  }));
  $('#restore-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      await restore(JSON.parse(await file.text()));
    } catch (err) { toast(err instanceof SyntaxError ? 'That file is not a backup' : err.message, true); }
  });
  $('#me-form').addEventListener('submit', (e) => { e.preventDefault(); save(formData(e.target), 'Settings saved'); });
  $('#water-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    save({ alignWatering: f.alignWatering.checked, wateringAnchor: f.wateringAnchor.value || null }, 'Watering settings saved');
  });
  $('#limits-form').addEventListener('submit', (e) => {
    e.preventDefault();
    save({ frostThreshold: Number(e.target.frostThreshold.value), heatThreshold: Number(e.target.heatThreshold.value) }, 'Warning limits saved');
  });
  $('#loc-clear')?.addEventListener('click', () => setLocation(null));
  $('#loc-search').addEventListener('submit', async (e) => {
    e.preventDefault();
    const out = $('#loc-results');
    out.innerHTML = '<p><span class="spinner"></span> Searching…</p>';
    try {
      const places = await api(`/weather/places?q=${encodeURIComponent(e.target.q.value.trim())}`);
      out.innerHTML = places.length ? places.map((p, i) => `<button type="button" class="result" data-i="${i}">📍 <span><strong>${esc(p.name)}</strong><br><span class="small muted">${esc([p.admin1, p.country].filter(Boolean).join(', '))}</span></span></button>`).join('')
        : '<p class="muted small">No places found. Try a nearby town.</p>';
      out.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => {
        const p = places[Number(b.dataset.i)];
        setLocation({ name: [p.name, p.admin1].filter(Boolean).join(', '), latitude: p.latitude, longitude: p.longitude, timezone: p.timezone });
      }));
    } catch (err) { out.innerHTML = ''; toast(err.message, true); }
  });
  $('#loc-here').addEventListener('click', () => {
    if (!navigator.geolocation) return toast('This browser cannot share your location', true);
    navigator.geolocation.getCurrentPosition(
      (pos) => setLocation({
        name: 'My garden',
        latitude: Math.round(pos.coords.latitude * 100) / 100,
        longitude: Math.round(pos.coords.longitude * 100) / 100,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
      () => toast('Could not get your location – search for your town instead', true),
      { maximumAge: 600000, timeout: 15000 },
    );
  });
  $('#s-summary').addEventListener('change', (e) => save({ dailySummary: e.target.checked }, e.target.checked ? 'Daily summary on' : 'Daily summary off'));
  const pushAction = (sel, fn, msg) => $(sel)?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    try { await fn(); if (msg) toast(msg); renderSettings(); } catch (err) { toast(err.message, true); e.target.disabled = false; }
  });
  pushAction('#push-on', enableNotifications, 'Notifications on 🔔');
  pushAction('#push-off', disableNotifications, 'Notifications off');
  pushAction('#push-test', async () => {
    const { sent } = await api('/push/test', { method: 'POST', body: {} });
    if (!sent) throw new Error('No notification could be sent – try turning notifications off and on again');
    toast('Test sent – it should arrive in a few seconds');
  });
}
