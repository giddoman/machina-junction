'use strict';
/* Machina Junction renderer. Plain JS: state → HTML strings → delegated events. */
const { icon, cursorArrow, PATREON_MARK, FLAGS } = window.MJIcons;
const { t } = window.MJI18n;
const PATREON_URL = 'https://www.patreon.com/cw/sugiworkshop';
// The one official download page. Future update checks point here too.
const OFFICIAL_URL = 'https://www.nexusmods.com/finalfantasytacticstheivalicechronicles/mods/212';

const CAT = {
  all: { label: 'All', icon: 'all', color: '#f4f1e8', name: 'All' },
  fw: { icon: 'gem', color: '#e8c869', name: 'Framework' },
  pak: { icon: 'palette', color: '#86b8ff', name: 'Pak mod' },
  script: { icon: 'code', color: '#84e3a0', name: 'UE4SS script' },
  dll: { icon: 'wrench', color: '#c9a6ff', name: 'DLL mod' },
  ini: { icon: 'sliders', color: '#ffb27a', name: 'Engine.ini tweak' },
  code: { icon: 'code', color: '#84e3a0', name: 'Code mod' },
  file: { icon: 'doc', color: '#8cd8ff', name: 'File mod' },
  dress: { icon: 'shirt', color: '#ff9cc4', name: 'Dress Code mod' },
};

const MENU = [
  ['mods', 'Mods', 'mods', 'Turn mods on or off, check who made them, or remove them.'],
  ['install', 'Install Mod', 'install', 'Drop mod files here or pick them from your mod folders.'],
  ['order', 'Load Order', 'order', 'Choose which pak mods win when two of them change the same thing.'],
  ['folders', 'Mod Folders', 'folder', 'Folders where you keep downloaded mods. Their files show up ready to install.'],
  ['frameworks', 'Frameworks', 'shield', 'The loaders mods need: UE4SS, Reloaded-II and the FFT Mod Loader.'],
  ['settings', 'Settings', 'settings', 'Game folders and where Machina Junction keeps its files.'],
  ['about', 'About', 'info', 'Version, credits and support.'],
];

const S = { data: null, game: 'ffr', page: 'mods', cat: 'all', sel: {}, q: '', editing: false, armed: null, version: '' };

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hexA = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const $ = (id) => document.getElementById(id);
const G = () => S.data.games.find((g) => g.id === S.game);

async function api(ch, ...args) {
  const r = await window.mj.call(ch, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

/* ── Feedback ─────────────────────────────── */
let toastTimer = null;
function syncSoundBtn() {
  const b = $('soundBtn'); const m = window.MJSound.muted();
  b.innerHTML = icon(m ? 'soundOff' : 'soundOn', 16) + `<span>${t(m ? 'Sound off' : 'Sound on')}</span>`;
  b.dataset.help = t('Turn menu sounds on or off.');
  b.setAttribute('aria-pressed', String(!m)); b.classList.toggle('muted', m);
}

function toast(msg, err = false) {
  if (err) window.MJSound.play('error');
  const t = $('toast');
  t.className = err ? 'err' : '';
  t.innerHTML = icon(err ? 'alert' : 'check', 18) + `<span>${esc(msg)}</span>`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, err ? 7000 : 3200);
}
function showBusy(text) { $('busytext').textContent = text; $('busybar').style.width = '6%'; $('busy').hidden = false; }
function hideBusy() { $('busy').hidden = true; }
window.mj.onProgress((p) => {
  if ($('busy').hidden) return;
  if (p.text) $('busytext').textContent = p.text;
  if (typeof p.pct === 'number') $('busybar').style.width = Math.max(6, Math.round(p.pct * 100)) + '%';
});

async function refresh() { S.data = await api('state'); render(); }

async function act(fn, { busy, ok } = {}) {
  try {
    if (busy) showBusy(busy);
    const r = await fn();
    if (ok) toast(typeof ok === 'function' ? ok(r) : ok);
    await refresh();
    return r;
  } catch (e) {
    toast(e.message, true);
    try { await refresh(); } catch { /* keep old view */ }
    return null;
  } finally {
    hideBusy();
  }
}

/* Game icon: artwork, a black corner tab with the short code, then the gold frame drawn on top so the corner stays gold. */
function gameIcon(g) {
  const code = g.tab || g.id.toUpperCase();
  return `<span class="game-tile" aria-hidden="true"><img src="img/${g.id}.png" alt=""><span class="tile-tab ${code.length > 4 ? 'long' : ''}">${esc(code)}</span><img class="tile-frame" src="img/${g.id}-frame.png" alt=""></span>`;
}

/* Styled confirm dialog. Resolves true/false. */
function confirmBox(title, text, okLabel) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.innerHTML = `<div class="modal-card" role="alertdialog" aria-modal="true" aria-labelledby="mt">
      <div class="modal-ic">${icon('alert', 22)}</div>
      <div class="modal-title" id="mt">${esc(title)}</div><div class="modal-text">${esc(text)}</div>
      <div class="modal-btns"><button class="btn" data-r="0">${esc(t('Keep it on'))}</button><button class="btn danger armed" data-r="1">${esc(okLabel)}</button></div></div>`;
    const done = (v) => { wrap.remove(); document.removeEventListener('keydown', onKey, true); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (b) { e.stopPropagation(); window.MJSound.play(b.dataset.r === '1' ? 'back' : 'cursor'); done(b.dataset.r === '1'); } else if (e.target === wrap) done(false);
    });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(wrap);
    wrap.querySelector('[data-r="0"]').focus();
  });
}

/* ── Sidebar ──────────────────────────────── */
function renderSide() {
  const games = S.data.games.map((g) => {
    const on = g.id === S.game;
    const help = g.found ? `${g.name} · ${g.path}` : t('{game} · game folder not found yet', { game: g.name });
    return `<button class="game-btn ${on ? 'on' : ''}" data-act="game" data-id="${g.id}" data-help="${esc(help)}">
      ${on ? cursorArrow() : ''}
      ${gameIcon(g)}
      <span><div class="game-name">${esc(g.short)}</div><div class="game-sub">${g.found ? `${esc(t(g.mods.length === 1 ? '{n} mod' : '{n} mods', { n: g.mods.length }))} · ${esc(g.launcher)}` : esc(t('Not found'))}</div></span>
      <span class="dot" style="background:${g.found ? '#4fd27a' : '#ffb36b'}"></span>
    </button>`;
  }).join('');
  const g = G();
  const menu = MENU.map(([id, label, ic, help]) => `<button class="menu-item ${S.page === id ? 'on' : ''}" data-act="page" data-id="${id}" data-help="${esc(t(help))}">
      ${S.page === id ? cursorArrow() : ''}${icon(ic, 18)}<span>${esc(t(label))}</span>${id === 'mods' && g.found ? `<span class="count">${g.mods.length}</span>` : ''}
    </button>`).join('');
  $('side').innerHTML = `
    <div class="glass side-block"><span class="label">${t('Game')}</span>${games}</div>
    <div class="glass side-block menu-wrap"><span class="label">${t('Menu')}</span><nav class="menu" aria-label="${esc(t('Main menu'))}">${menu}</nav></div>
    <a class="glass patreon" href="${PATREON_URL}" data-act="url" data-url="${PATREON_URL}" data-help="${esc(t('Support Machina Junction on Patreon.'))}">
      <span class="mark">${PATREON_MARK}</span><span><b>${t('Support on Patreon')}</b><span class="sub">Sugi Workshop</span></span>
    </a>`;
}

/* ── Pages ────────────────────────────────── */
function header(title, sub, actions = '') {
  return `<div class="glass page-head"><div><div class="page-title">${esc(title)}</div><div class="page-sub">${esc(sub)}</div></div><div class="head-actions">${actions}</div></div>`;
}

function notFound(g) {
  return header(t('Mods'), g.name) + `<div class="glass" style="flex:1"><div class="empty">
    <div class="big">${esc(t("Couldn't find {game} yet", { game: g.short }))}</div>
    <div>${t('Machina Junction looks through your Steam libraries. If the game is somewhere else, point to its folder.')}</div>
    <div class="btns"><button class="btn gold" data-act="detect">${icon('refresh', 16)}${t('Find automatically')}</button><button class="btn" data-act="pickGame">${icon('folder', 16)}${t('Choose folder…')}</button></div>
  </div></div>`;
}

function frameworkBanner(g) {
  if (g.id === 'ff7r') {
    const hook = g.frameworks.find((f) => f.id === 'hook');
    if (!hook || hook.ok || !g.mods.some((m) => m.category === 'ini')) return '';
    return `<div class="glass banner">${icon('alert', 22)}<div><b>${t('Engine.ini tweaks need FFVIIHook')}</b><span>${t('FF7 Rebirth only reads Engine.ini with FFVIIHook installed. Download it from Nexus, then drop it onto this window.')}</span></div>
      <button class="btn gold sm" data-act="url" data-url="${esc(hook.url)}">${icon('external', 15)}${t('Get FFVIIHook')}</button></div>`;
  }
  const deckSetup = g.frameworks.find((f) => f.deckSetup && !f.ok);
  if (deckSetup) {
    return `<div class="glass banner">${icon('alert', 22)}<div><b>${t("FFT modding isn't set up yet")}</b><span>${t(deckSetup.detail)}</span></div>
      <button class="btn gold sm" data-act="url" data-url="${esc(deckSetup.url)}">${icon('external', 15)}${t('Open the guide')}</button></div>`;
  }
  const missing = g.frameworks.filter((f) => !f.ok && !f.optional);
  if (!missing.length) return '';
  if (g.id === 'ffr' && !g.mods.some((m) => m.category === 'script') && g.mods.length) return '';
  const text = g.id === 'ffr'
    ? ["UE4SS isn't installed", 'Script mods need it. One click downloads the official build.']
    : ["FFT modding isn't set up yet", "One click downloads Reloaded-II and Nenkai's FFT Mod Loader and connects them to the game."];
  return `<div class="glass banner">${icon('alert', 22)}<div><b>${t(text[0])}</b><span>${t(text[1])}</span></div>
    <button class="btn gold sm" data-act="setup">${icon('install', 15)}${t(g.id === 'ffr' ? 'Install UE4SS' : 'Set up now')}</button></div>`;
}

/* Steam Deck: DLL-based mods need a WINEDLLOVERRIDES launch option in Steam. */
function deckBanner(g) {
  const d = g.deck;
  if (!d || !d.needed.length || d.ok) return '';
  return `<div class="glass banner">${icon('alert', 22)}<div><b>${t('Mods need a Steam launch option')}</b><span>${esc(t('Some of your mods add DLL files. On Steam Deck, Steam has to start {game} with a launch option for them to load.', { game: g.short }))}</span></div>
    <button class="btn gold sm" data-act="page" data-id="frameworks">${icon('gear', 15)}${t('Show me')}</button></div>`;
}

function deckSection(g) {
  const d = g.deck;
  if (!d) return '';
  if (!d.needed.length) return `<div class="section" style="margin-top:28px"><h2>${t('Steam Deck launch options')}</h2><p class="lead">${t('No launch option needed right now.')}</p></div>`;
  return `<div class="section" style="margin-top:28px"><h2>${t('Steam Deck launch options')}</h2>
    <p class="lead">${esc(t("On Steam Deck, mods that add DLL files only load if Steam starts {game} with this launch option. In Steam, open the game's Properties and paste it into Launch Options.", { game: g.short }))}</p>
    <div class="card"><span style="color:${d.ok ? '#8be3a0' : '#ffb36b'}">${icon('play', 22)}</span>
      <div class="grow"><code class="launch-opt">${esc(d.option)}</code></div>
      <span class="status ${d.ok ? 'ok' : 'no'}">${t(d.ok ? 'Set in Steam' : 'Not set yet')}</span>
      <button class="btn sm" data-act="copyText" data-text="${esc(d.option)}">${icon('doc', 15)}${t('Copy')}</button></div></div>`;
}

/* Resonance and Rebirth are both Unreal games; the creator asked for a heads-up when both have mods on. */
const UE_PAIR = ['ffr', 'ff7r'];
function crossGameNote(g) {
  if (!UE_PAIR.includes(g.id)) return '';
  try { if (localStorage.getItem('mj.crossNoteHidden') === '1') return ''; } catch { /* ignore */ }
  const other = S.data.games.find((x) => x.id === UE_PAIR.find((id) => id !== g.id));
  const on = (x) => x && x.found && x.mods.some((m) => m.enabled && m.category !== 'fw');
  if (!on(g) || !on(other)) return '';
  return `<div class="glass banner info">${icon('info', 22)}<div><b>${esc(t('Mods are on for both {a} and {b}', { a: S.data.games.find((x) => x.id === 'ffr').short, b: S.data.games.find((x) => x.id === 'ff7r').short }))}</b><span>${t("Having Resonance mods turned on at the same time as Rebirth mods may cause issues. If something breaks, turn off the other game's mods first.")}</span></div>
    <button class="icon-btn" data-act="hideCross" aria-label="${esc(t('Hide this note'))}">${icon('close', 16)}</button></div>`;
}

function sortedMods(g) {
  return [...g.mods].sort((a, b) => (a.category === 'fw' ? 0 : 1) - (b.category === 'fw' ? 0 : 1) || a.name.localeCompare(b.name));
}

function visibleMods(g) {
  const q = S.q.trim().toLowerCase();
  return sortedMods(g).filter((m) => (S.cat === 'all' || m.category === S.cat)
    && (!q || m.name.toLowerCase().includes(q) || (m.author || '').toLowerCase().includes(q)));
}

function modRow(m, sel) {
  const c = CAT[m.category] || CAT.file;
  const meta = [`<span class="by">${esc(m.author ? t('by {name}', { name: m.author }) : t('Author not listed'))}</span>`, esc(t(c.name))];
  if (m.essential) meta.push(`<span class="ess">${icon('alert', 12)}${t('Essential')}</span>`);
  if (m.missing && m.missing.length) meta.push(`<span class="warn">${esc(t('Needs {list}', { list: m.missing.join(', ') }))}</span>`);
  const control = m.locked
    ? `<span class="req" title="${esc(t('Other mods need this'))}">${icon('lock', 13)}${t('Required')}</span>`
    : `<button class="toggle ${m.enabled ? 'on' : ''}" role="switch" aria-checked="${m.enabled}" aria-label="${esc(m.name)}: ${esc(t(m.enabled ? 'On' : 'Off'))}" data-act="toggle" data-id="${esc(m.id)}"><i></i></button>`;
  const help = `${m.name} — ${t(c.name)}${m.author ? ' · ' + t('by {name}', { name: m.author }) : ''}. ${m.essential ? t(m.essential) + ' ' : ''}${t(m.enabled ? 'On. Changes apply next launch.' : 'Off.')}`;
  return `<div class="row ${sel ? 'sel' : ''} ${m.enabled ? '' : 'off'}" data-help="${esc(help)}">
    ${sel ? cursorArrow() : ''}
    <button class="row-pick" data-act="select" data-id="${esc(m.id)}" aria-label="${esc(t('Show details for {name}', { name: m.name }))}"></button>
    <span class="cat-ic" style="color:${c.color};background:${hexA(c.color, 0.12)};border-color:${hexA(c.color, 0.3)}">${icon(c.icon, 19)}</span>
    <div style="min-width:0"><div class="mod-name">${esc(m.name)}</div><div class="mod-meta">${meta.join(' · ')}</div></div>
    <div class="mod-ver">${m.version ? 'v' + esc(m.version) : '—'}</div>
    ${control}
  </div>`;
}

function details(g, m) {
  if (!m) return `<aside class="glass details"><div class="empty"><div class="big">${t('No mod selected')}</div><div>${t("Pick a mod to see who made it and where it's installed.")}</div></div></aside>`;
  const c = CAT[m.category] || CAT.file;
  const status = t(m.enabled ? 'On' : (m.essential ? "Off — other mods won't work" : 'Off'));
  const credit = S.editing
    ? `<input id="authorInput" value="${esc(m.author || '')}" placeholder="${esc(t('Who made this mod?'))}" aria-label="${esc(t('Author name'))}"><button class="icon-btn" data-act="saveAuthor" aria-label="${esc(t('Save author'))}">${icon('check', 17)}</button>`
    : `<div style="min-width:0"><span class="label">${t('Created by')}</span><div class="who ${m.author ? '' : 'none'}">${esc(m.author || t('Author not listed'))}</div></div>
       <button class="icon-btn" data-act="editAuthor" aria-label="${esc(t('Edit author'))}" data-help="${esc(t('Add or fix the author credit.'))}">${icon('pencil', 16)}</button>`;
  const armed = S.armed === m.id;
  return `<aside class="glass details">
    <div class="det-top"><div class="det-cat" style="color:${c.color}">${esc(t(c.name))}</div><div class="det-name">${esc(m.name)}</div></div>
    <div class="credit">${credit}</div>
    <dl class="facts">
      <dt>${t('Status')}</dt><dd class="${m.enabled ? 'ok' : ''}">${esc(status)}</dd>
      <dt>${t('Version')}</dt><dd>${m.version ? esc(m.version) : t('Not listed')}</dd>
      <dt>${t('Installs to')}</dt><dd>${esc(m.dest || '—')}</dd>
      ${m.essential ? `<dt>${t('Note')}</dt><dd class="ess-note">${esc(t(m.essential))}</dd>` : ''}
      <dt>${t('Source')}</dt><dd>${m.nexusId ? `Nexus Mods #${esc(m.nexusId)}` : 'Nexus Mods'}</dd>
    </dl>
    ${m.description ? `<div class="desc">${esc(m.description)}</div>` : ''}
    <div class="det-actions">
      <button class="btn outline wide" data-act="url" data-url="${esc(m.nexusUrl)}" data-help="${esc(t(m.nexusId ? "Open this mod's Nexus page." : "Open the game's Nexus mods page."))}">${icon('external', 16)}${t('View on Nexus')}</button>
      <button class="btn sm" data-act="open" data-path="${esc(m.folder)}">${icon('open', 16)}${t('Open folder')}</button>
      <button class="btn sm danger ${armed ? 'armed' : ''}" data-act="uninstall" data-id="${esc(m.id)}" ${m.locked ? 'disabled' : ''}>${icon('trash', 16)}${t(armed ? 'Confirm' : 'Uninstall')}</button>
    </div>
  </aside>`;
}

function modsPage(g) {
  if (!g.found) return notFound(g);
  const cats = [{ id: 'all', label: 'All' }, ...g.categories];
  const tabs = cats.map((c) => {
    const n = c.id === 'all' ? g.mods.length : g.mods.filter((m) => m.category === c.id).length;
    const meta = CAT[c.id];
    return `<button class="tab ${S.cat === c.id ? 'on' : ''}" data-act="cat" data-id="${c.id}" data-help="${esc(c.id === 'all' ? t('Show every mod.') : t('Show only: {type}.', { type: t(meta.name) }))}">
      ${S.cat === c.id ? cursorArrow() : ''}<span style="color:${meta.color}">${icon(meta.icon, 16)}</span>${esc(t(c.label))}<span class="n">${n}</span></button>`;
  }).join('');
  const list = visibleMods(g);
  let selId = S.sel[g.id];
  if (!list.some((m) => m.id === selId)) selId = list[0] && list[0].id;
  S.sel[g.id] = selId;
  const rows = list.length ? list.map((m) => modRow(m, m.id === selId)).join('')
    : `<div class="empty"><div class="big">${t(g.mods.length ? 'Nothing here' : 'No mods installed yet')}</div>
       <div>${t(g.mods.length ? 'No mods match this filter.' : 'Download a mod from Nexus, then drop the .zip onto this window.')}</div>
       ${g.mods.length ? '' : `<div class="btns"><button class="btn gold" data-act="pickFiles">${icon('plus', 16)}${t('Choose files…')}</button><button class="btn" data-act="url" data-url="${esc(g.nexusUrl)}">${icon('external', 16)}${t('Browse Nexus')}</button></div>`}</div>`;
  const active = g.mods.filter((m) => m.enabled).length;
  const total = g.mods.length;
  return `${frameworkBanner(g)}${deckBanner(g)}${crossGameNote(g)}
    <div class="glass toolbar">
      <div class="tabs" role="tablist" aria-label="${esc(t('Mod types'))}">${tabs}</div>
      <label class="search">${icon('search', 16)}<input id="q" placeholder="${esc(t('Search'))}" value="${esc(S.q)}" aria-label="${esc(t('Search mods or authors'))}"></label>
      <button class="btn outline" data-act="pickFiles" data-help="${esc(t('Pick mod files from your PC, or drop them anywhere on the window.'))}" aria-label="${esc(t('Add'))}">${icon('plus', 16)}<span class="add-label">${t('Add')}</span></button>
    </div>
    <div class="content">
      <section class="glass list" aria-label="${esc(t('Installed mods'))}">
        <div class="list-head"><span class="label">${t('Mod')}</span><span class="label">${t('Version')}</span><span class="label">${t('On / Off')}</span></div>
        <div class="rows" id="rows">${rows}</div>
      </section>
      ${details(g, g.mods.find((m) => m.id === selId))}
    </div>
    <div class="glass footer">
      <div class="foot-cell foot-path"><span class="label">${t('Game path')}</span><span class="p" title="${esc(g.path)}">${esc(g.path)}</span></div>
      <div class="foot-cell foot-stat"><div class="v">${active} <small>${esc(t('of {n} active', { n: total }))}</small></div><div class="meter"><i style="width:${total ? Math.round((active / total) * 100) : 0}%"></i></div></div>
      <button class="launch" data-act="launch" data-help="${esc(t('Start {game} with your mods.', { game: g.short }))}" ${g.found ? '' : 'disabled'}><span class="t">${icon('play', 15)}${t('LAUNCH')}</span><span class="s">${esc(t('via {x}', { x: g.launcher }))}</span></button>
    </div>`;
}

function orderPage(g) {
  if (!g.found) return notFound(g);
  if (!g.loadOrder) {
    return header(t('Load Order'), g.name) + `<div class="glass page"><div class="empty"><div class="big">${t('Handled by Reloaded-II')}</div>
      <div>${t('FFT mods are ordered by Reloaded-II, which Machina Junction runs for you. Mods that depend on each other load in the right order automatically.')}</div></div></div>`;
  }
  const list = g.mods.filter((m) => m.hasPak).sort((a, b) => a.order - b.order);
  const enabledCount = list.filter((m) => m.enabled).length;
  const winner = [...list].reverse().find((m) => m.enabled);
  const rows = list.map((m, i) => {
    const c = CAT[m.category] || CAT.pak;
    return `<div class="ord-row ${m.enabled ? '' : 'off'}" data-help="${esc(t('{name} loads #{i} of {n}.', { name: m.name, i: i + 1, n: list.length }) + (winner && m.id === winner.id ? t(" It's the last mod that's on, so it wins any clash.") : ''))}">
      <span class="ord-n">${i + 1}</span>
      <span class="cat-ic" style="color:${c.color};background:${hexA(c.color, 0.12)};border-color:${hexA(c.color, 0.3)}">${icon(c.icon, 18)}</span>
      <div class="grow"><div class="mod-name">${esc(m.name)}</div><div class="mod-meta"><span class="by">${esc(m.author ? t('by {name}', { name: m.author }) : t('Author not listed'))}</span> · ${t(m.enabled ? 'On' : 'Off')}</div></div>
      ${winner && m.id === winner.id && enabledCount > 1 ? `<span class="status ok">${t('Wins clashes')}</span>` : ''}
      <button class="icon-btn" data-act="move" data-id="${esc(m.id)}" data-dir="-1" aria-label="${esc(t('Move {name} up', { name: m.name }))}" ${i === 0 ? 'disabled' : ''}>${icon('up', 18)}</button>
      <button class="icon-btn" data-act="move" data-id="${esc(m.id)}" data-dir="1" aria-label="${esc(t('Move {name} down', { name: m.name }))}" ${i === list.length - 1 ? 'disabled' : ''}>${icon('down', 18)}</button>
    </div>`;
  }).join('');
  return header(t('Load Order'), g.name) + `<div class="glass page">
    <p class="lead lead-b">${t('LOAD_ORDER_LEAD')}</p>
    ${list.length ? `<div class="ord-list">${rows}</div>` : `<div class="empty"><div class="big">${t('No pak mods yet')}</div><div>${t('Pak mods you install show up here so you can order them.')}</div></div>`}
  </div>`;
}

function archiveRows(files, g) {
  return files.map((f) => `<div class="file-row">
      <span style="color:var(--gold)">${icon('box', 18)}</span>
      <div class="grow"><div class="n">${esc(f.name)}</div><div class="m">${esc(f.file)} · ${(f.size / 1048576).toFixed(1)} MB</div></div>
      ${f.installed ? `<span class="status ok">${icon('check', 13)}${t('Installed')}</span>` : ''}
      <button class="btn sm ${f.installed ? '' : 'gold'}" data-act="installPath" data-path="${esc(f.full)}" ${g.found ? '' : 'disabled'}>${t(f.installed ? 'Reinstall' : 'Install')}</button>
    </div>`).join('');
}

function installPage(g) {
  const folders = S.data.modFolders;
  const recent = folders.flatMap((d) => d.files).sort((a, b) => b.mtime - a.mtime).slice(0, 12);
  return header(t('Install Mod'), t('Installs into {game}', { game: g.name })) + `<div class="glass page">
    <div class="bigdrop">${icon('install', 34)}<div class="t">${t('Drop mod files here')}</div><div class="s">${t('.zip, .7z, .rar or .ffrspack from Nexus, or loose .pak / .dll / Engine.ini files')}</div>
      <button class="btn gold" data-act="pickFiles" style="margin-top:8px" ${g.found ? '' : 'disabled'}>${icon('plus', 16)}${t('Choose files…')}</button></div>
    <div class="section"><h2>${t('From your mod folders')}</h2>
      ${folders.length ? (recent.length ? archiveRows(recent, g) : `<p class="lead">${t('No .zip, .7z, .rar or .ffrspack files in your mod folders yet.')}</p>`)
        : `<p class="lead">${t('Add the folder you download mods into, and new downloads show up here ready to install.')}</p><button class="btn" data-act="addFolder">${icon('folder', 16)}${t('Add a mod folder…')}</button>`}
    </div></div>`;
}

function foldersPage(g) {
  const folders = S.data.modFolders.map((d) => `<div class="section">
      <div class="card"><span style="color:var(--gold)">${icon('folder', 22)}</span><div class="grow"><div class="t">${esc(d.path.split(/[\\/]/).pop() || d.path)}</div><div class="s">${esc(d.path)} · ${esc(d.ok ? t(d.files.length === 1 ? '{n} archive' : '{n} archives', { n: d.files.length }) : t('Folder missing'))}</div></div>
        <button class="icon-btn" data-act="open" data-path="${esc(d.path)}" aria-label="${esc(t('Open folder'))}">${icon('open', 16)}</button>
        <button class="icon-btn" data-act="removeFolder" data-path="${esc(d.path)}" aria-label="${esc(t('Remove folder from list'))}">${icon('close', 16)}</button></div>
      ${archiveRows(d.files, g)}
    </div>`).join('');
  return header(t('Mod Folders'), t('Folders where you keep downloaded mods'), `<button class="btn gold" data-act="addFolder">${icon('plus', 16)}${t('Add folder')}</button>`)
    + `<div class="glass page">${folders || `<div class="empty"><div class="big">${t('No mod folders yet')}</div><div>${t('Add your Downloads folder (or wherever you save mods) and every .zip, .7z, .rar or .ffrspack in it shows up here.')}</div><div class="btns"><button class="btn gold" data-act="addFolder">${icon('folder', 16)}${t('Add a mod folder…')}</button></div></div>`}</div>`;
}

function frameworksPage(g) {
  const cards = g.frameworks.map((f) => `<div class="card"><span style="color:${f.ok ? '#8be3a0' : '#ffb36b'}">${icon('shield', 24)}</span>
      <div class="grow"><div class="t">${esc(f.name)}</div><div class="s">${esc(t(f.detail))}</div></div>
      <span class="status ${f.ok ? 'ok' : 'no'}">${t(f.ok ? 'Installed' : (f.optional ? 'Optional' : 'Missing'))}</span></div>`).join('');
  const allOk = g.frameworks.every((f) => f.ok);
  const deckFft = g.id === 'fft' && !!g.deck;
  return header(t('Frameworks'), t('What {game} mods need to run', { game: g.short })) + `<div class="glass page">
    <p class="lead">${t(g.id === 'ff7r' ? 'Pak, Dress Code and DLL mods work on their own. Engine.ini tweaks need FFVIIHook by emoose.' : g.id === 'ffr' ? 'Pak, DLL and Engine.ini mods work on their own. Script mods need UE4SS.' : deckFft ? "On Steam Deck, Reloaded-II runs inside FFT's Proton folder. In Reloaded-II, open FFT, go to Advanced Tools and press Deploy ASI Loader once. After that, Launch starts the game with your mods through Steam." : "Every FFT mod runs through Reloaded-II with Nenkai's FFT Mod Loader. Machina Junction sets them up and drives them in the background, so you never have to open Reloaded-II yourself.")}</p>
    ${cards}
    ${g.frameworks.some((f) => f.auto !== false) ? `<button class="btn ${allOk ? '' : 'gold'}" data-act="setup" ${g.found ? '' : 'disabled'}>${icon(allOk ? 'refresh' : 'install', 16)}${t(allOk ? 'Check & repair' : "Install what's missing")}</button>` : ''}
    ${g.frameworks.filter((f) => f.url && !f.ok).map((f) => `<button class="btn gold" data-act="url" data-url="${esc(f.url)}">${icon('external', 16)}${esc(f.deckSetup ? t('Open the guide') : t('Get {name} on Nexus', { name: f.name }))}</button>`).join(' ')}
    ${deckFft && !g.deck.needed.length ? '' : deckSection(g)}
  </div>`;
}

function settingsPage() {
  const games = S.data.games.map((g) => `<div class="card">${gameIcon(g)}
      <div class="grow"><div class="t">${esc(g.name)}</div><div class="s">${g.found ? esc(g.path) : t('Not found')}</div></div>
      ${g.found ? `<button class="icon-btn" data-act="open" data-path="${esc(g.path)}" aria-label="${esc(t('Open game folder'))}">${icon('open', 16)}</button>` : ''}
      <button class="btn sm" data-act="pickGame" data-id="${g.id}">${icon('folder', 15)}${t('Change…')}</button></div>`).join('');
  const langs = window.MJI18n.LANGS.map((l) => `<button class="btn sm ${l.id === window.MJI18n.lang() ? 'outline' : ''}" data-act="lang" data-id="${l.id}">${FLAGS[l.id]}${esc(l.name)}</button>`).join(' ');
  return header(t('Settings'), t('Game folders & app data')) + `<div class="glass page">
    <div class="section"><h2>${t('Language')}</h2><div style="display:flex;gap:8px;flex-wrap:wrap">${langs}</div></div>
    <div class="section"><h2>${t('Game folders')}</h2><p class="lead">${t('Found automatically from your Steam libraries. Change one if your game lives somewhere else.')}</p>${games}
      <button class="btn" data-act="detect">${icon('refresh', 16)}${t('Find games again')}</button></div>
    <div class="section"><h2>${t('App data')}</h2><p class="lead">${t('Where Machina Junction keeps installed mod files and settings.')}</p>
      <button class="btn" data-act="openData">${icon('open', 16)}${t('Open data folder')}</button></div>
  </div>`;
}

/* Patch notes: broad strokes only, for every user. Entries newer than the running build stay hidden. */
const PATCH_NOTES = [
  ['0.13', ['Added Brazilian Portuguese.', "Steam Deck: the FFT Frameworks page always shows Install what's missing, and explains what to do if Reloaded-II isn't set up yet.", 'Language names in the language menu no longer wrap onto two lines.']],
  ['0.12', ['FF: Resonance: .ffrspack mod packs now install by dropping them onto the window, with their name, author and version.', 'Pak mods that come without their .pak file get one added automatically.', 'The About page links to the official download page on Nexus Mods.', 'Added Korean, French and Russian.',
      'Steam Deck support (experimental): a Linux build that finds your games in Steam, including on an SD card, puts settings mods into the right Proton folder and shows the launch option DLL mods need.']],
  ['0.11', ['Added Spanish.', 'Press Esc anywhere to return to the home screen.', 'New sounds for launching a game, installing a mod and turning mods on.', 'Patch notes added to the About page.']],
  ['0.10', ['First public alpha release.',
    'Supports FINAL FANTASY RESONANCE, FINAL FANTASY TACTICS - The Ivalice Chronicles and FINAL FANTASY VII REBIRTH.',
    'One-click install by dropping mod files onto the window, with on/off toggles for every mod.',
    'Finds your games in your Steam libraries automatically.',
    'Sets up the loaders mods need (UE4SS, Reloaded-II, FFT Mod Loader).',
    'Load order for pak mods, mod folders, and author credits shown on each mod.',
    'Available in English, Japanese, Simplified Chinese and German.']],
];
const verNum = (v) => { const [a, b] = String(v).split(' ')[0].split('.'); return Number(a) * 100 + Number(b || 0); };

function alphaNote() {
  return `<div class="alpha-note">${icon('alert', 18)}<div><b>${t('Alpha version')}</b><span>${t('Machina Junction is still in alpha, so you may run into bugs. Back up your saves before modding, and report anything that breaks.')}</span></div></div>`;
}

function patchNotes() {
  const cur = verNum(S.version);
  return PATCH_NOTES.filter(([v]) => verNum(v) <= cur).map(([v, items], i) => `<div class="note-card ${i === 0 ? 'latest' : ''}">
      <div class="note-head"><span class="note-ver">v${v}</span>${i === 0 ? `<span class="status ok">${t('Current')}</span>` : ''}</div>
      <ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('');
}

function aboutPage() {
  const tab = S.aboutTab || 'about';
  const side = [['about', t('About'), 'info'], ['notes', t('Patch notes'), 'doc']].map(([id, label, ic]) =>
    `<button class="menu-item ${tab === id ? 'on' : ''}" data-act="aboutTab" data-id="${id}">${tab === id ? cursorArrow() : ''}${icon(ic, 18)}<span>${esc(label)}</span></button>`).join('');
  const content = tab === 'notes'
    ? `<div class="section"><h2>${t('Patch notes')}</h2><p class="lead">${t('What changed in each version.')}</p>${alphaNote()}${patchNotes()}</div>`
    : `${alphaNote()}<div class="section"><div class="about-mark">MACHINA <b>JUNCTION</b></div><p class="lead" style="margin-top:10px">${t('A one-click mod manager for Final Fantasy games. Free.')}</p>
      <p class="lead lead-b" style="margin-top:-8px">${t('CREATED_BY_SUGI')}</p>
      <button class="btn gold" data-act="url" data-url="${PATREON_URL}"><span style="display:grid;place-items:center;width:20px;height:20px;border-radius:5px;background:#ff424d">${PATREON_MARK}</span>${t('Support on Patreon')}</button></div>
    <div class="section"><h2>${t('Official download')}</h2><p class="lead">${t('Get Machina Junction and its updates only from its Nexus Mods page. Copies on other sites are not checked.')}</p>
      <button class="btn outline" data-act="url" data-url="${OFFICIAL_URL}">${icon('external', 16)}${t('Open the Nexus page')}</button></div>
    <div class="section"><h2>${t('Original software')}</h2><p class="lead">${t('Machina Junction is its own app, written from scratch. It is not a copy or a fork of any other mod manager, and it contains none of their code. It downloads the official tools below from their own release pages when a game needs them, and works alongside them.')}</p></div>
    <div class="section"><h2>${t('Works with')}</h2><ul class="credits">
      <li><b>Reloaded-II</b> ${t('by Sewer56 — runs FFT mods, unmodified official release')}</li>
      <li><b>FFT Mod Loader</b> ${t('by Nenkai — unmodified official release')}</li>
      <li><b>UE4SS</b> ${t('by the UE4SS team — runs Resonance script mods, unmodified official release')}</li>
      <li><b>FFVIIHook</b> ${t('by emoose — lets FF7 Rebirth read Engine.ini, downloaded by you from Nexus')}</li></ul></div>
    <div class="section"><h2>${t('Not affiliated')}</h2><p class="lead">${t('Not affiliated with or endorsed by Square Enix. FINAL FANTASY is a trademark of Square Enix.')}</p></div>
  `;
  return header(t('About'), t('Version {v}', { v: S.version })) + `<div class="glass page about-split">
    <nav class="about-side" aria-label="${esc(t('About'))}">${side}</nav>
    <div class="about-main">${content}</div>
  </div>`;
}

function renderMain() {
  const g = G();
  const pages = { mods: modsPage, order: orderPage, install: installPage, folders: foldersPage, frameworks: frameworksPage, settings: settingsPage, about: aboutPage };
  $('main').innerHTML = (pages[S.page] || modsPage)(g);
  if (S.editing) { const i = $('authorInput'); if (i) { i.focus(); i.select(); } }
}

function defaultHelp() {
  const g = G();
  const m = MENU.find((x) => x[0] === S.page);
  if (S.page === 'mods' && g.found) return t('{game} · drop a mod onto the window to install it. Esc always brings you back here.', { game: g.name });
  return m ? t(m[3]) : '';
}

function render() {
  if (!S.data.games.some((g) => g.id === S.game)) S.game = S.data.games[0].id;
  renderSide();
  renderMain();
  renderLang();
  syncSoundBtn();
  $('ver').dataset.help = t('Alpha version: you may run into bugs.');
  document.querySelector('.drop-title').textContent = t('Drop to install');
  $('helptext').textContent = defaultHelp();
}

/* ── Actions ──────────────────────────────── */
async function installPaths(paths) {
  const g = G();
  if (!g.found) { toast(t('Set the {game} game folder first.', { game: g.short }), true); return; }
  const added = await act(() => api('install', g.id, paths), { busy: t('Installing…'), ok: (r) => (r && r.length ? t('Installed {list}', { list: r.join(', ') }) : t('Installed')) });
  if (added) { window.MJSound.play('install'); S.page = 'mods'; S.cat = 'all'; render(); }
}

/* ── Language picker (flag in the title bar) ── */
function renderLang() {
  const cur = window.MJI18n.LANGS.find((l) => l.id === window.MJI18n.lang());
  const b = $('langBtn');
  b.innerHTML = `${FLAGS[cur.id]}<span>${esc(cur.short)}</span>${icon('down', 13)}`;
  b.setAttribute('aria-label', `${t('Language')}: ${cur.name}`);
  b.dataset.help = t('Change the app language.');
  $('langMenu').innerHTML = window.MJI18n.LANGS.map((l) => `<button role="menuitemradio" aria-checked="${l.id === cur.id}" class="${l.id === cur.id ? 'on' : ''}" data-act="lang" data-id="${l.id}">${FLAGS[l.id]}<span>${esc(l.name)}</span>${l.id === cur.id ? icon('check', 14) : ''}</button>`).join('');
}
function toggleLangMenu() { const m = $('langMenu'); m.hidden = !m.hidden; $('langBtn').setAttribute('aria-expanded', String(!m.hidden)); }
function closeLangMenu() { $('langMenu').hidden = true; $('langBtn').setAttribute('aria-expanded', 'false'); }
document.addEventListener('click', (e) => { if (!e.target.closest('#langMenu') && !e.target.closest('#langBtn')) closeLangMenu(); }, true);

const SFX = { aboutTab: 'cursor', lang: 'confirm', langMenu: 'cursor', game: 'cursor', page: 'cursor', cat: 'cursor', select: 'cursor', toggle: 'confirm', setup: 'confirm', launch: 'launch', pickFiles: 'confirm', installPath: null, editAuthor: 'cursor', saveAuthor: 'confirm', uninstall: 'back', addFolder: 'confirm', removeFolder: 'back', detect: 'confirm', pickGame: 'confirm', sound: null };

const actions = {
  sound: () => { window.MJSound.setMuted(!window.MJSound.muted()); syncSoundBtn(); if (!window.MJSound.muted()) window.MJSound.play('confirm'); },
  game: (el) => { S.game = el.dataset.id; S.cat = 'all'; S.editing = false; S.armed = null; api('setLastGame', S.game); render(); },
  page: (el) => { S.page = el.dataset.id; S.editing = false; render(); },
  cat: (el) => { S.cat = el.dataset.id; render(); },
  select: (el) => { S.sel[S.game] = el.dataset.id; S.editing = false; S.armed = null; render(); },
  toggle: async (el) => {
    const m = G().mods.find((x) => x.id === el.dataset.id);
    if (m.enabled && m.essential) {
      const others = G().mods.filter((x) => x.enabled && x.id !== m.id).length;
      const yes = await confirmBox(t('Turn off {name}?', { name: m.name }),
        `${t(m.essential)}${others ? t(others === 1 ? ' {n} other mod is on right now.' : ' {n} other mods are on right now.', { n: others }) : ''}${t(' You can turn it back on any time.')}`, t('Turn off anyway'));
      if (!yes) return null;
    }
    el.classList.toggle('on');
    return act(() => api('toggle', S.game, m.id, !m.enabled), { ok: t(m.enabled ? '{name} turned off' : '{name} turned on', { name: m.name }) });
  },
  detect: () => act(() => api('detect'), { busy: t('Looking through your Steam libraries…'), ok: () => (G().found ? t('Found {game}', { game: G().short }) : t('Game not found — choose its folder instead')) }),
  pickGame: (el) => act(() => api('pickGamePath', el.dataset.id || S.game), { ok: (r) => (r ? t('Game folder saved') : null) }),
  pickFiles: async () => { const files = await api('pickFiles'); if (files && files.length) await installPaths(files); },
  installPath: (el) => installPaths([el.dataset.path]),
  setup: () => act(() => api('setupFramework', S.game), { busy: t('Setting up…'), ok: t('All set') }),
  launch: () => act(() => api('launch', S.game), { ok: t('Launching {game}…', { game: G().short }) }),
  lang: (el) => { window.MJI18n.setLang(el.dataset.id); closeLangMenu(); render(); },
  langMenu: (el, e) => { e.stopPropagation(); toggleLangMenu(); },
  url: (el, e) => { e.preventDefault(); api('openUrl', el.dataset.url); },
  open: (el) => api('openPath', el.dataset.path),
  openData: async () => api('openPath', await api('dataFolder')),
  addFolder: () => act(() => api('addModFolder')),
  removeFolder: (el) => act(() => api('removeModFolder', el.dataset.path)),
  editAuthor: () => { S.editing = true; renderMain(); },
  aboutTab: (el) => { S.aboutTab = el.dataset.id; renderMain(); },
  copyText: async (el) => { await api('copyText', el.dataset.text); toast(t('Copied')); },
  hideCross: () => { try { localStorage.setItem('mj.crossNoteHidden', '1'); } catch { /* ignore */ } renderMain(); },
  move: (el) => {
    const g = G();
    const ids = g.mods.filter((m) => m.hasPak).sort((a, b) => a.order - b.order).map((m) => m.id);
    const i = ids.indexOf(el.dataset.id); const j = i + Number(el.dataset.dir);
    if (i < 0 || j < 0 || j >= ids.length) return null;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    return act(() => api('reorder', S.game, ids));
  },
  saveAuthor: () => {
    const v = $('authorInput').value.trim();
    S.editing = false;
    return act(() => api('edit', S.game, S.sel[S.game], { author: v || null }), { ok: t('Credit saved') });
  },
  uninstall: (el) => {
    const id = el.dataset.id;
    if (S.armed !== id) {
      S.armed = id; renderMain();
      setTimeout(() => { if (S.armed === id) { S.armed = null; renderMain(); } }, 3500);
      return null;
    }
    S.armed = null;
    const m = G().mods.find((x) => x.id === id);
    return act(() => api('uninstall', S.game, id), { busy: t('Removing…'), ok: t('{name} removed', { name: m ? m.name : t('Mod') }) });
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  // Turning a mod on gets its own sound; turning it off keeps the regular confirm.
  const sfx = el.dataset.act === 'toggle' && !el.classList.contains('on') ? 'toggle-on' : SFX[el.dataset.act];
  if (sfx) window.MJSound.play(sfx);
  if (fn) fn(el, e);
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'q') {
    S.q = e.target.value;
    const pos = e.target.selectionStart;
    renderMain();
    const q = $('q'); q.focus(); q.setSelectionRange(pos, pos);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.target.id === 'authorInput') {
    if (e.key === 'Enter') actions.saveAuthor();
    if (e.key === 'Escape') { S.editing = false; renderMain(); }
    return;
  }
  /* Esc = back to the home screen (the Mods page), like backing out of a menu. */
  if (e.key === 'Escape') {
    if (document.querySelector('.modal')) return; // the dialog handles its own Esc
    if (!$('langMenu').hidden) { closeLangMenu(); return; }
    if (S.armed) { S.armed = null; renderMain(); return; }
    const atHome = S.page === 'mods' && S.cat === 'all' && !S.q;
    if (atHome) return;
    e.preventDefault();
    window.MJSound.play('back');
    S.page = 'mods'; S.cat = 'all'; S.q = ''; S.editing = false;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    render();
    return;
  }
  if (S.page !== 'mods' || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const list = visibleMods(G());
    const i = list.findIndex((m) => m.id === S.sel[S.game]);
    const n = list[Math.min(list.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
    if (n) { if (n.id !== S.sel[S.game]) window.MJSound.play('cursor'); S.sel[S.game] = n.id; e.preventDefault(); renderMain(); }
  }
});

/* FFX-2 style: the Help bar describes whatever you point at. */
document.addEventListener('mouseover', (e) => {
  const el = e.target.closest('[data-help]');
  $('helptext').textContent = el ? el.dataset.help : defaultHelp();
});

/* ── Drag & drop install ─────────────────── */
let dragDepth = 0;
const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
window.addEventListener('dragenter', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth += 1;
  const g = G();
  $('dropsub').textContent = g.found ? t('Installs into {game}', { game: g.name }) : t('Set the {game} game folder first.', { game: g.short });
  $('drop').hidden = false;
});
window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $('drop').hidden = true; });
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('drop').hidden = true;
  const paths = [...e.dataTransfer.files].map((f) => window.mj.pathFor(f)).filter(Boolean);
  if (paths.length) installPaths(paths);
});

/* ── Boot ─────────────────────────────────── */
(async () => {
  document.querySelector('.drop-ic').innerHTML = icon('install', 44);
  syncSoundBtn();
  try {
    S.version = await api('version');
    $('ver').textContent = 'v' + S.version;
    document.title = `Machina Junction v${S.version}`;
    S.data = await api('state');
    S.game = S.data.lastGame || 'ffr';
    render();
  } catch (e) {
    $('main').innerHTML = `<div class="glass page"><div class="empty"><div class="big">${t('Something went wrong starting up')}</div><div>${esc(e.message)}</div></div></div>`;
  }
})();
