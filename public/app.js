/* Bios: phone front-end for Kodi.
 * Served from Dokploy, loaded into a page that Kodi itself serves (webinterface.bios), so
 * location.origin is Kodi and its JSON-RPC is same-origin. All Kodi URLs use KODI below.
 *   - catalogue rows, search, seasons, episodes: Files.GetDirectory on TMDb Helper paths
 *   - playing: Player.Open on TMDb Helper's info=play links (its default player, e.g. Umbrella)
 *   - remote: Input.*, Player.*, Application.SetVolume (picked up by the Marantz add-on)
 *   - receiver: Marantz HTTP API, fire-and-forget
 */
'use strict';

const BIOS_VERSION = '1.2.0';
const KODI = location.origin;

/* icons: 24px grid, stroke = currentColor */
const svg = (body, fill) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const I = {
  home: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
  remote: svg('<rect x="7" y="2" width="10" height="20" rx="3"/><circle cx="12" cy="8" r="2"/><path d="M10 14h4M10 17.5h4"/>'),
  speaker: svg('<rect x="5" y="2" width="14" height="20" rx="2"/><circle cx="12" cy="14" r="4"/><circle cx="12" cy="6.5" r="1"/>'),
  refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  play: svg('<path d="M7 4.5l12 7.5-12 7.5z"/>', true),
  pause: svg('<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>', true),
  back: svg('<path d="M4 12a8 8 0 1 0 2.3-5.7"/><path d="M4 4v5h5"/>'),
  fwd: svg('<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>'),
  stop: svg('<rect x="6" y="6" width="12" height="12" rx="2"/>', true),
  subs: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 12h3M13 12h4M7 15.5h7"/>'),
  audio: svg('<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.5"/>'),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  pad: svg('<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="12" cy="12" r="2.5"/>'),
  grid: svg('<circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="19" r="1.6"/><circle cx="5" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/>', true),
  power: svg('<path d="M12 3v8"/><path d="M6.3 7.3a8 8 0 1 0 11.4 0"/>'),
  moon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  mute: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l4 6M21 9l-4 6"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  chevL: svg('<path d="M15 5l-7 7 7 7"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
};

const TEMPLATE = `
  <header class="top">
    <h1 class="brand">Bios</h1>
    <div class="top-right">
      <span class="status" id="status" aria-live="polite"></span>
      <button class="icon-btn" id="refresh" aria-label="Home verversen">${I.refresh}</button>
    </div>
  </header>

  <main>
    <!-- HOME -->
    <section id="view-home" class="view active" aria-label="Home">
      <div id="hero" class="hero skel-hero"></div>
      <div id="rows"></div>
    </section>

    <!-- SEARCH -->
    <section id="view-search" class="view" aria-label="Zoeken">
      <form id="search-form" class="search" autocomplete="off">
        <span class="search-ic">${I.search}</span>
        <input id="search-input" type="search" placeholder="Films en series" enterkeyhint="search">
      </form>
      <div id="recent" class="recent"></div>
      <div id="search-results"></div>
    </section>

    <!-- REMOTE -->
    <section id="view-remote" class="view" aria-label="Afstandsbediening">
      <div id="np" class="np empty">
        <div class="np-art"></div>
        <div class="np-meta">
          <div class="np-title">Er speelt niks</div>
          <div class="np-sub">Kies iets op Home of Zoeken</div>
        </div>
      </div>
      <div class="scrub" id="scrub">
        <input type="range" id="seek" min="0" max="1000" value="0" aria-label="Spoelen" disabled>
        <div class="scrub-times"><span id="t-pos">0:00</span><span id="t-left"></span></div>
      </div>

      <div class="transport">
        <button data-act="stepback" aria-label="10 seconden terug">${I.back}<small>10</small></button>
        <button data-rpc="playpause" class="big" id="pp" aria-label="Afspelen of pauze">${I.pause}</button>
        <button data-act="stepforward" aria-label="30 seconden vooruit">${I.fwd}<small>30</small></button>
      </div>

      <div class="pills">
        <button id="pick-subs">${I.subs}<span>Ondertitels</span></button>
        <button id="pick-audio">${I.audio}<span>Audio</span></button>
        <button data-rpc="stop" class="warn">${I.stop}<span>Stop</span></button>
      </div>

      <div class="mode" role="tablist" aria-label="Bediening">
        <button data-mode="pad" class="on">${I.pad}<span>Touchpad</span></button>
        <button data-mode="dpad">${I.grid}<span>Knoppen</span></button>
      </div>

      <div id="touchpad" class="touchpad" aria-label="Swipe om te bewegen, tik voor OK">
        <span class="tp-hint">Swipe om te bewegen &middot; tik voor OK<br>houd vast voor menu</span>
      </div>
      <div class="dpad" id="dpad" hidden>
        <button data-input="Up" class="up" aria-label="Omhoog">&#9650;</button>
        <button data-input="Left" class="left" aria-label="Links">&#9664;</button>
        <button data-input="Select" class="ok">OK</button>
        <button data-input="Right" class="right" aria-label="Rechts">&#9654;</button>
        <button data-input="Down" class="down" aria-label="Omlaag">&#9660;</button>
      </div>

      <div class="keys">
        <button data-input="Back">${I.undo}<span>Terug</span></button>
        <button data-input="Home">${I.home}<span>Home</span></button>
        <button data-input="ContextMenu">${I.menu}<span>Menu</span></button>
        <button data-input="Info">${I.info}<span>Info</span></button>
      </div>

      <div class="volume">
        <button data-vol="decrement" aria-label="Zachter">${I.minus}</button>
        <button data-vol="mute" class="mute">${I.mute}<span>Mute</span></button>
        <button data-vol="increment" aria-label="Harder">${I.plus}</button>
      </div>
    </section>

    <!-- RECEIVER -->
    <section id="view-receiver" class="view" aria-label="Receiver">
      <div class="rx-power">
        <button data-mz="PWON" class="rx-on">${I.power}<span>Aan</span></button>
        <button data-mz="PWSTANDBY">${I.power}<span>Standby</span></button>
      </div>

      <h3 class="rx-h">Volume</h3>
      <div class="rx-vol">
        <button data-mz="MVDOWN" data-repeat aria-label="Zachter">${I.minus}</button>
        <button data-mz="MUON">Mute</button>
        <button data-mz="MUOFF">Geluid aan</button>
        <button data-mz="MVUP" data-repeat aria-label="Harder">${I.plus}</button>
      </div>

      <h3 class="rx-h">${I.moon} Slaaptimer</h3>
      <div class="chips" id="rx-sleep"></div>
      <p class="rx-note" id="rx-sleep-note">De receiver gaat zelf uit na de gekozen tijd.</p>

      <h3 class="rx-h">Ingang</h3>
      <div class="chips" id="rx-inputs"></div>

      <h3 class="rx-h">Geluidsmodus</h3>
      <div class="chips" id="rx-modes"></div>

      <h3 class="rx-h">Menu van de receiver</h3>
      <div class="dpad">
        <button data-mz="MNCUP" data-repeat class="up" aria-label="Omhoog">&#9650;</button>
        <button data-mz="MNCLT" data-repeat class="left" aria-label="Links">&#9664;</button>
        <button data-mz="MNENT" class="ok">OK</button>
        <button data-mz="MNCRT" data-repeat class="right" aria-label="Rechts">&#9654;</button>
        <button data-mz="MNCDN" data-repeat class="down" aria-label="Omlaag">&#9660;</button>
      </div>
      <div class="keys">
        <button data-mz="MNMEN ON"><span>Setup</span></button>
        <button data-mz="MNOPT"><span>Opties</span></button>
        <button data-mz="MNRTN"><span>Terug</span></button>
        <button data-mz="MNMEN OFF"><span>Sluiten</span></button>
      </div>

      <form class="rx-ip" id="rx-ip-form">
        <label for="rx-ip">IP van de receiver</label>
        <input id="rx-ip" inputmode="decimal" autocomplete="off">
        <button type="submit">Opslaan</button>
      </form>
    </section>
  </main>

  <!-- mini player -->
  <button id="mini" class="mini" hidden aria-label="Naar bediening">
    <span class="mini-art"></span>
    <span class="mini-text"><span class="mini-title"></span><span class="mini-bar"><span class="mini-fill"></span></span></span>
    <span class="mini-pp" id="mini-pp" role="button" aria-label="Afspelen of pauze">${I.pause}</span>
  </button>

  <nav class="tabs">
    <button data-view="home" class="on">${I.home}<span>Home</span></button>
    <button data-view="search">${I.search}<span>Zoeken</span></button>
    <button data-view="remote">${I.remote}<span>Bediening</span></button>
    <button data-view="receiver">${I.speaker}<span>Receiver</span></button>
  </nav>

  <!-- detail page -->
  <div id="sheet" class="sheet" hidden>
    <article class="sheet-card" role="dialog" aria-modal="true">
      <button class="sheet-back" data-close aria-label="Terug">${I.chevL}</button>
      <div class="sheet-hero"></div>
      <div class="sheet-body">
        <h2 class="sheet-title"></h2>
        <div class="sheet-facts"></div>
        <div class="sheet-actions">
          <button class="play" id="sheet-play" hidden></button>
          <button class="secondary" id="sheet-show" hidden>Alle afleveringen</button>
        </div>
        <p class="sheet-plot clamp"></p>
      </div>
      <div class="season-bar" id="season-bar" hidden><div class="seasons" id="seasons"></div></div>
      <ol class="episodes" id="episodes"></ol>
    </article>
  </div>

  <!-- picker (subtitles / audio) -->
  <div id="picker" class="picker" hidden>
    <div class="picker-scrim" data-pclose></div>
    <div class="picker-card" role="dialog" aria-modal="true">
      <div class="picker-head"><h3 id="picker-title"></h3><button class="icon-btn" data-pclose aria-label="Sluiten">${I.x}</button></div>
      <ul id="picker-list"></ul>
    </div>
  </div>

  <div id="toast" class="toast" hidden></div>
`;
const TMDBH = 'plugin://plugin.video.themoviedb.helper/';
const ROWS = [
  { title: 'Verder kijken', path: 'info=trakt_nextepisodes&tmdb_type=tv', wide: true },
  { title: 'Films verder kijken', path: 'info=trakt_inprogress&tmdb_type=movie' },
  { title: 'Omdat je keek: films', path: 'info=trakt_becauseyouwatched&tmdb_type=movie' },
  { title: 'Omdat je keek: series', path: 'info=trakt_becauseyouwatched&tmdb_type=tv' },
  { title: 'Watchlist films', path: 'info=trakt_watchlist&tmdb_type=movie' },
  { title: 'Watchlist series', path: 'info=trakt_watchlist&tmdb_type=tv' },
  { title: 'Trending films', path: 'info=trending_week&tmdb_type=movie' },
  { title: 'Trending series', path: 'info=trending_week&tmdb_type=tv' },
  { title: 'Populaire films', path: 'info=popular&tmdb_type=movie' },
  { title: 'Populaire series', path: 'info=popular&tmdb_type=tv' },
];
const PROPS = ['title', 'art', 'plot', 'year', 'rating', 'genre', 'runtime', 'season', 'episode',
  'showtitle', 'file', 'premiered', 'resume', 'playcount'];
const CACHE_MS = 20 * 60 * 1000;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

/* ------------------------------------------------------------------ JSON-RPC */
let rpcId = 0;
async function rpc(method, params = {}, timeoutMs = 30000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(KODI + '/jsonrpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }),
      signal: ctrl.signal,
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error.message || 'Kodi-fout');
    setStatus('');
    return data.result;
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Kodi reageert niet');
    if (err instanceof TypeError) setStatus('Geen verbinding met Kodi', true);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function getDir(path) {
  const dir = path.startsWith('plugin://') ? path : TMDBH + '?' + path;
  const res = await rpc('Files.GetDirectory', { directory: dir, media: 'video', properties: PROPS }, 45000);
  return (res && res.files ? res.files : []).filter(isContent);
}

function isContent(item) {
  const label = (item.label || '').trim();
  if (!label || label === '..') return false;
  if (/^(next|volgende|previous|vorige) ?(page|pagina)/i.test(label)) return false;
  if (/[?&]page=\d+/.test(item.file || '') && /page|pagina/i.test(label)) return false;
  return true;
}

/* -------------------------------------------------------------- small utils */
function cacheGet(key) {
  try {
    const raw = localStorage.getItem('bios:' + key);
    if (!raw) return null;
    const { t, v } = JSON.parse(raw);
    return { fresh: Date.now() - t < CACHE_MS, value: v };
  } catch { return null; }
}
function cacheSet(key, value) {
  try { localStorage.setItem('bios:' + key, JSON.stringify({ t: Date.now(), v: value })); } catch { /* full or blocked */ }
}

function artUrl(art, prefer, size) {
  if (!art) return '';
  let raw = '';
  for (const k of prefer) if (art[k]) { raw = art[k]; break; }
  if (!raw) return '';
  if (raw.startsWith('image://')) {
    let inner = raw.slice(8);
    if (inner.endsWith('/')) inner = inner.slice(0, -1);
    try { inner = decodeURIComponent(inner); } catch { /* keep */ }
    if (/^https?:\/\//.test(inner)) raw = inner;
    else return KODI + '/image/' + encodeURIComponent(raw);
  }
  if (!/^https?:\/\//.test(raw)) return KODI + '/image/' + encodeURIComponent(raw);
  return raw.replace(/image\.tmdb\.org\/t\/p\/original\//, `image.tmdb.org/t/p/${size}/`);
}
const posterOf = (it) => artUrl(it.art, ['poster', 'tvshow.poster', 'thumb'], 'w342');
const landOf = (it) => artUrl(it.art, ['thumb', 'landscape', 'fanart', 'tvshow.fanart', 'poster'], 'w780');
const backdropOf = (it) => artUrl(it.art, ['fanart', 'tvshow.fanart', 'landscape', 'thumb', 'poster'], 'w780');

const isPlayable = (it) => it.filetype === 'file' || /[?&]info=play(&|$)/.test(it.file || '');
const isEpisode = (it) => it.type === 'episode' || (it.season > 0 && it.episode > 0);
const isSeason = (it) => it.type === 'season' || /[?&]info=episodes(&|$)/.test(it.file || '');

function sxe(it) {
  if (!(it.season >= 0) || !(it.episode > 0)) return '';
  return `S${it.season}E${String(it.episode).padStart(2, '0')}`;
}
function fmtTime(t) {
  if (!t) return '0:00';
  const s = String(t.seconds).padStart(2, '0');
  return t.hours ? `${t.hours}:${String(t.minutes).padStart(2, '0')}:${s}` : `${t.minutes}:${s}`;
}
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}
function setStatus(msg, err) {
  const s = $('#status');
  s.textContent = msg;
  s.classList.toggle('err', !!err);
}
function buzz() { try { navigator.vibrate && navigator.vibrate(8); } catch { /* ignore */ } }

/* -------------------------------------------------------------------- cards */
function card(it, wide) {
  const b = el('button', 'card' + (wide ? ' wide' : ''));
  b.type = 'button';
  const p = el('div', 'poster');
  const src = wide ? landOf(it) : posterOf(it);
  const name = it.showtitle && isEpisode(it) ? it.showtitle : (it.title || it.label);
  p.appendChild(el('span', 'fallback', name));
  if (src) {
    const img = new Image();
    img.loading = 'lazy';
    img.alt = '';
    img.onerror = () => img.remove();
    img.src = src;
    p.appendChild(img);
  }
  const r = it.resume;
  if (r && r.total > 0 && r.position > 0) {
    const prog = el('div', 'prog');
    const fill = el('i');
    fill.style.width = Math.min(100, (r.position / r.total) * 100) + '%';
    prog.appendChild(fill);
    p.appendChild(prog);
  }
  b.appendChild(p);
  const cap = el('div', 'cap');
  cap.appendChild(el('b', null, name));
  const sub = isEpisode(it) ? [sxe(it), it.title].filter(Boolean).join(' · ') : (it.year ? String(it.year) : '');
  cap.appendChild(document.createTextNode(sub || '\u00a0'));
  b.appendChild(cap);
  b.addEventListener('click', () => openItem(it));
  return b;
}
function skeletonStrip(n, wide) {
  const strip = el('div', 'strip');
  for (let i = 0; i < n; i++) {
    const c = el('div', 'card skel' + (wide ? ' wide' : ''));
    c.appendChild(el('div', 'poster'));
    strip.appendChild(c);
  }
  return strip;
}

/* -------------------------------------------------------------- detail page */
let sheetToken = null;              // changes every time a new page opens; stale loads check it
const dirMemo = new Map();          // path -> {t, items}: seasons/episodes, so switching back is instant

async function getDirMemo(path) {
  const hit = dirMemo.get(path);
  if (hit && Date.now() - hit.t < 10 * 60 * 1000) return hit.items;
  const items = await getDir(path);
  dirMemo.set(path, { t: Date.now(), items });
  return items;
}

function openSheet() {
  const s = $('#sheet');
  if (s.hidden) {
    s.hidden = false;
    document.body.style.overflow = 'hidden';
    history.pushState({ sheet: true }, '');
  }
}
function closeSheet(fromPop) {
  const s = $('#sheet');
  if (s.hidden) return;
  s.hidden = true;
  document.body.style.overflow = '';
  sheetToken = null;
  if (!fromPop && history.state && history.state.sheet) history.back();
}

function resetSheet({ title, facts, plot, hero }) {
  $('.sheet-title').textContent = title || '';
  $('.sheet-facts').textContent = facts || '';
  const p = $('.sheet-plot');
  p.textContent = plot || '';
  p.classList.add('clamp');
  p.onclick = () => p.classList.toggle('clamp');
  $('.sheet-hero').style.backgroundImage = hero ? `url("${hero}")` : '';
  $('#sheet-play').hidden = true;
  $('#sheet-show').hidden = true;
  $('#season-bar').hidden = true;
  $('#seasons').textContent = '';
  $('#episodes').textContent = '';
  $('.sheet-card').scrollTop = 0;
  sheetToken = {};
  return sheetToken;
}

function setPlay(label, item) {
  const b = $('#sheet-play');
  b.textContent = '\u25B6  ' + label;
  b.onclick = () => playItem(item);
  b.hidden = false;
}

function factsOf(it) {
  const bits = [];
  if (it.year) bits.push(it.year);
  if (it.runtime) bits.push(Math.round(it.runtime / 60) + ' min');
  if (it.genre && it.genre.length) bits.push(it.genre.slice(0, 3).join(', '));
  if (it.rating) bits.push('\u2605 ' + Number(it.rating).toFixed(1));
  return bits.join('  \u00b7  ');
}
function fmtDate(d) {
  if (!d) return '';
  const t = new Date(d);
  return isNaN(t) ? d : t.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' });
}
function resumeOf(it) {
  const r = it.resume;
  return r && r.total > 0 && r.position > 30 ? r : null;
}
function clock(sec) {
  const m = Math.floor(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
    : `${m}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

const showIdOf = (it) => { const m = (it.file || '').match(/[?&]tmdb_id=(\d+)/); return m ? m[1] : null; };
const showPathOf = (id) => `${TMDBH}?info=seasons&tmdb_type=tv&tmdb_id=${id}`;

function nextUpFor(show) {
  const cached = cacheGet(ROWS[0].path);          // the Trakt "next episodes" row
  if (!cached || !cached.value) return null;
  const id = showIdOf(show);
  const name = show.title || show.label;
  return cached.value.find((e) => (id && showIdOf(e) === id) || (e.showtitle && e.showtitle === name)) || null;
}

function openItem(it) {
  if (!isPlayable(it)) return openShow(it);
  return isEpisode(it) ? openEpisode(it) : openMovie(it);
}

function openMovie(it) {
  resetSheet({ title: it.title || it.label, facts: factsOf(it), plot: it.plot, hero: backdropOf(it) });
  const r = resumeOf(it);
  setPlay(r ? `Verder kijken (${clock(r.position)})` : 'Afspelen op tv', it);
  openSheet();
}

function openEpisode(ep) {
  const facts = [ep.title, fmtDate(ep.premiered), ep.runtime ? Math.round(ep.runtime / 60) + ' min' : ''].filter(Boolean);
  resetSheet({ title: `${ep.showtitle || ''}  ${sxe(ep)}`.trim(), facts: facts.join('  \u00b7  '), plot: ep.plot, hero: landOf(ep) });
  setPlay(`Speel ${sxe(ep)}`, ep);
  const id = showIdOf(ep);
  if (id) {
    const b = $('#sheet-show');
    b.hidden = false;
    b.onclick = () => openShow({ title: ep.showtitle, label: ep.showtitle, file: showPathOf(id), art: ep.art, type: 'tvshow' }, ep);
  }
  openSheet();
}

async function openShow(show, focus) {
  const token = resetSheet({ title: show.title || show.label, facts: factsOf(show), plot: show.plot, hero: backdropOf(show) });
  openSheet();
  const next = focus || nextUpFor(show);
  if (next) setPlay(`Verder kijken: ${sxe(next)}`, next);

  const eps = $('#episodes');
  eps.appendChild(el('li', 'empty-note', 'Seizoenen laden...'));
  try {
    const kids = await getDirMemo(show.file);
    if (sheetToken !== token) return;
    eps.textContent = '';
    const seasons = kids.filter(isSeason);
    if (!seasons.length) {
      const direct = kids.filter(isPlayable);
      if (direct.length) renderEpisodes(token, direct, next);
      else eps.appendChild(el('li', 'empty-note', 'Niks gevonden om af te spelen.'));
      return;
    }
    const regular = seasons.filter((s) => s.season > 0).sort((a, b) => a.season - b.season);
    const list = regular.concat(seasons.filter((s) => !(s.season > 0)));
    let start = 0;
    if (next) {
      const i = list.findIndex((s) => s.season === next.season);
      if (i >= 0) start = i;
    }
    const bar = $('#seasons');
    list.forEach((s, idx) => {
      const b = el('button', '', s.season > 0 ? `Seizoen ${s.season}` : (s.title || s.label));
      b.type = 'button';
      b.addEventListener('click', () => selectSeason(token, list, idx, null));
      bar.appendChild(b);
    });
    $('#season-bar').hidden = false;
    selectSeason(token, list, start, next, true);
  } catch (err) {
    if (sheetToken !== token) return;
    eps.textContent = '';
    eps.appendChild(el('li', 'empty-note', 'Laden mislukt: ' + err.message));
  }
}

async function selectSeason(token, list, idx, focus, first) {
  const chips = $$('#seasons button');
  chips.forEach((b, i) => b.classList.toggle('on', i === idx));
  if (chips[idx]) chips[idx].scrollIntoView({ inline: 'center', block: 'nearest', behavior: first ? 'auto' : 'smooth' });
  const eps = $('#episodes');
  eps.textContent = '';
  for (let k = 0; k < 4; k++) eps.appendChild(el('li', 'ep skel'));
  try {
    const items = (await getDirMemo(list[idx].file)).filter(isPlayable);
    if (sheetToken !== token) return;
    renderEpisodes(token, items, focus);
    if (first && $('#sheet-play').hidden && items.length) {
      const pick = items.find((e) => !(e.playcount > 0)) || items[0];
      setPlay(`Speel ${sxe(pick)}`, pick);
    }
  } catch (err) {
    if (sheetToken !== token) return;
    eps.textContent = '';
    eps.appendChild(el('li', 'empty-note', 'Laden mislukt: ' + err.message));
  }
}

function renderEpisodes(token, items, focus) {
  const eps = $('#episodes');
  eps.textContent = '';
  if (!items.length) { eps.appendChild(el('li', 'empty-note', 'Geen afleveringen.')); return; }
  let focusRow = null;
  items.forEach((ep) => {
    const li = el('li', 'ep' + (ep.playcount > 0 ? ' seen' : ''));
    const head = el('div', 'ep-head');

    const thumb = el('button', 'ep-thumb');
    thumb.type = 'button';
    thumb.setAttribute('aria-label', `Speel ${sxe(ep)}`);
    const src = landOf(ep);
    if (src) thumb.style.backgroundImage = `url("${src}")`;
    thumb.appendChild(el('span', 'ep-playicon', '\u25B6'));
    const r = resumeOf(ep);
    if (r) {
      const bar = el('span', 'ep-prog');
      const fill = el('i');
      fill.style.width = Math.min(100, (r.position / r.total) * 100) + '%';
      bar.appendChild(fill);
      thumb.appendChild(bar);
    }
    thumb.addEventListener('click', () => playItem(ep));

    const info = el('button', 'ep-info');
    info.type = 'button';
    info.appendChild(el('b', null, `${ep.episode ? ep.episode + '. ' : ''}${ep.title || ep.label}`));
    const meta = [ep.runtime ? Math.round(ep.runtime / 60) + ' min' : '', fmtDate(ep.premiered)].filter(Boolean).join('  \u00b7  ');
    info.appendChild(el('span', 'ep-meta', meta));
    if (ep.playcount > 0) info.appendChild(el('span', 'ep-seen', '\u2713 Gezien'));
    else if (r) info.appendChild(el('span', 'ep-seen', `Bezig: ${clock(r.position)}`));
    info.addEventListener('click', () => toggleEpisode(li));
    head.append(thumb, info);

    const more = el('div', 'ep-more');
    more.appendChild(el('p', null, ep.plot || 'Geen beschrijving.'));
    const play = el('button', 'play small', r ? `\u25B6  Verder vanaf ${clock(r.position)}` : `\u25B6  Speel ${sxe(ep)}`);
    play.type = 'button';
    play.addEventListener('click', () => playItem(ep));
    more.appendChild(play);

    li.append(head, more);
    eps.appendChild(li);
    if (focus && ep.season === focus.season && ep.episode === focus.episode) focusRow = li;
  });
  if (focusRow) {
    toggleEpisode(focusRow, true);
    setTimeout(() => focusRow.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150);
  }
}

function toggleEpisode(li, forceOpen) {
  const open = forceOpen || !li.classList.contains('open');
  $$('#episodes .ep.open').forEach((x) => x.classList.remove('open'));
  if (open) li.classList.add('open');
}

/* --------------------------------------------------------------------- play */
async function playItem(it) {
  buzz();
  const name = isEpisode(it) ? `${it.showtitle || ''} ${sxe(it)}`.trim() : (it.title || it.label);
  try {
    await rpc('Player.Open', { item: { file: it.file } }, 20000);
    toast(`${name} start op de tv`);
    closeSheet();
    showView('remote');
    poll(true);
  } catch (err) {
    toast('Afspelen mislukt: ' + err.message);
  }
}

/* --------------------------------------------------------------------- home */
const HERO_ROWS = [0, 6];       // "Verder kijken", else "Trending films"
const rowData = {};

function renderHero() {
  const hero = $('#hero');
  let pick = null;
  let idx = -1;
  for (const i of HERO_ROWS) {
    if (rowData[i] && rowData[i].length) { pick = rowData[i][0]; idx = i; break; }
  }
  if (!pick) {
    const anyLoading = HERO_ROWS.some((i) => rowData[i] === undefined);
    if (!anyLoading) hero.hidden = true;
    return;
  }
  const key = (pick.file || '') + idx;
  if (hero.dataset.key === key) return;
  hero.dataset.key = key;
  hero.hidden = false;
  hero.className = 'hero';
  hero.textContent = '';
  const src = isEpisode(pick) ? landOf(pick) : backdropOf(pick);
  if (src) {
    const img = new Image();
    img.alt = '';
    img.onerror = () => img.remove();
    img.src = src;
    hero.appendChild(img);
  }
  const body = el('div', 'hero-body');
  body.appendChild(el('span', 'hero-tag', idx === 0 ? 'Verder kijken' : 'Trending deze week'));
  const ep = isEpisode(pick);
  body.appendChild(el('h2', 'hero-title', ep ? (pick.showtitle || pick.title) : (pick.title || pick.label)));
  const sub = ep ? `${sxe(pick)} \u00b7 ${pick.title || ''}` : [pick.year, (pick.genre || []).slice(0, 2).join(', ')].filter(Boolean).join(' \u00b7 ');
  body.appendChild(el('p', 'hero-sub', sub));
  const acts = el('div', 'hero-acts');
  const play = el('button', 'play');
  play.type = 'button';
  play.innerHTML = `${I.play}<span>${ep ? 'Speel ' + sxe(pick) : 'Afspelen'}</span>`;
  play.addEventListener('click', () => playItem(pick));
  const info = el('button', 'secondary');
  info.type = 'button';
  info.innerHTML = `${I.info}<span>Info</span>`;
  info.addEventListener('click', () => openItem(pick));
  acts.append(play, info);
  body.appendChild(acts);
  hero.appendChild(body);
}

async function loadHome(force) {
  const host = $('#rows');
  host.textContent = '';
  const hero = $('#hero');
  hero.hidden = false;
  hero.className = 'hero skel-hero';
  hero.textContent = '';
  delete hero.dataset.key;
  ROWS.forEach((_, i) => { delete rowData[i]; });

  const jobs = ROWS.map((row, i) => {
    const sec = el('section', 'row');
    sec.appendChild(el('h3', null, row.title));
    sec.appendChild(skeletonStrip(4, row.wide));
    host.appendChild(sec);
    return { row, sec, i };
  });

  const fill = (job, items) => {
    rowData[job.i] = items || [];
    renderHero();
    if (!items || !items.length) { job.sec.remove(); return; }
    const strip = el('div', 'strip');
    items.slice(0, 30).forEach((it) => strip.appendChild(card(it, job.row.wide)));
    job.sec.replaceChild(strip, job.sec.lastChild);
  };

  const pending = [];
  for (const job of jobs) {
    const cached = force ? null : cacheGet(job.row.path);
    if (cached) fill(job, cached.value);
    if (!cached || !cached.fresh) pending.push(job);
  }
  let i = 0;
  const worker = async () => {
    while (i < pending.length) {
      const job = pending[i++];
      try {
        const items = await getDir(job.row.path);
        cacheSet(job.row.path, items);
        if (job.sec.isConnected) fill(job, items);
      } catch {
        if (job.sec.querySelector('.skel')) { rowData[job.i] = []; renderHero(); job.sec.remove(); }
      }
    }
  };
  await Promise.all([worker(), worker()]);
  if (!host.children.length) {
    host.appendChild(el('p', 'empty-note', 'Geen rijen geladen. Staat TMDb Helper aan en heeft Kodi internet?'));
  }
}

/* ------------------------------------------------------------------- search */
let searchTimer;
let searchSeq = 0;

function recentGet() {
  try { return JSON.parse(localStorage.getItem('bios:recent') || '[]'); } catch { return []; }
}
function recentAdd(q) {
  const list = [q].concat(recentGet().filter((x) => x.toLowerCase() !== q.toLowerCase())).slice(0, 8);
  try { localStorage.setItem('bios:recent', JSON.stringify(list)); } catch { /* ignore */ }
}
function renderRecent() {
  const host = $('#recent');
  host.textContent = '';
  const q = $('#search-input').value.trim();
  const list = recentGet();
  if (q || !list.length) return;
  host.appendChild(el('h3', 'sub-h', 'Recent gezocht'));
  const chips = el('div', 'chips');
  list.forEach((term) => {
    const b = el('button', 'chip');
    b.type = 'button';
    b.innerHTML = `${I.clock}<span></span>`;
    b.lastChild.textContent = term;
    b.addEventListener('click', () => { $('#search-input').value = term; runSearch(true); });
    chips.appendChild(b);
  });
  host.appendChild(chips);
}

function resultBlock(title, n) {
  const sec = el('section', 'result-block');
  sec.appendChild(el('h3', 'sub-h', title));
  const grid = el('div', 'grid');
  for (let k = 0; k < n; k++) { const c = el('div', 'card skel'); c.appendChild(el('div', 'poster')); grid.appendChild(c); }
  sec.appendChild(grid);
  return { sec, grid };
}

let lastQuery = '';
async function runSearch(remember) {
  clearTimeout(searchTimer);
  const q = $('#search-input').value.trim();
  const out = $('#search-results');
  renderRecent();
  if (q.length < 2) { out.textContent = ''; lastQuery = ''; return; }
  if (remember) recentAdd(q);
  if (q === lastQuery) return;            // already showing (or loading) these results
  lastQuery = q;
  const seq = ++searchSeq;
  out.textContent = '';
  const films = resultBlock('Films', 3);
  const series = resultBlock('Series', 3);
  out.append(films.sec, series.sec);
  const enc = encodeURIComponent(q);
  const one = async (type, block) => {
    try {
      const items = await getDir(`info=search&tmdb_type=${type}&query=${enc}`);
      if (seq !== searchSeq) return 0;
      block.grid.textContent = '';
      if (!items.length) { block.sec.remove(); return 0; }
      items.slice(0, 18).forEach((it) => block.grid.appendChild(card(it)));
      return items.length;
    } catch {
      if (seq === searchSeq) block.sec.remove();
      return 0;
    }
  };
  const [a, b] = await Promise.all([one('movie', films), one('tv', series)]);
  if (seq === searchSeq && !a && !b) {
    out.textContent = '';
    out.appendChild(el('p', 'empty-note', `Niks gevonden voor "${q}"`));
  }
}

/* ------------------------------------------------------------------- remote */
let playerId = null;
let lastProps = null;
let seeking = false;

async function playerCall(method, extra = {}) {
  if (playerId == null) await poll(true);
  if (playerId == null) { toast('Er speelt niks'); return; }
  return rpc(method, Object.assign({ playerid: playerId }, extra));
}
const RPC_BUTTONS = {
  playpause: () => playerCall('Player.PlayPause').then(() => poll(true)),
  stop: () => playerCall('Player.Stop').then(() => poll(true)),
};
const input = (name) => rpc('Input.' + name).catch(() => {});

function bindRepeat(btn, fn) {
  let hold, rep;
  const stop = () => { clearTimeout(hold); clearInterval(rep); };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    buzz();
    fn();
    hold = setTimeout(() => { rep = setInterval(fn, 130); }, 420);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, stop));
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

/* touchpad: every 44px of travel along the main axis is one arrow press; tap = OK; hold = menu */
function bindTouchpad(pad) {
  const STEP = 44;
  let sx = 0, sy = 0, ox = 0, oy = 0, moved = false, t0 = 0, holdTimer = null, held = false, active = false;
  const flash = (dir) => {
    pad.dataset.dir = dir;
    clearTimeout(pad._f);
    pad._f = setTimeout(() => { delete pad.dataset.dir; }, 160);
  };
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    active = true; moved = false; held = false;
    sx = ox = e.clientX; sy = oy = e.clientY; t0 = Date.now();
    holdTimer = setTimeout(() => { if (!moved) { held = true; buzz(); input('ContextMenu'); flash('hold'); } }, 600);
  });
  pad.addEventListener('pointermove', (e) => {
    if (!active) return;
    const dx = e.clientX - ox, dy = e.clientY - oy;
    if (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10) { moved = true; clearTimeout(holdTimer); }
    if (Math.abs(dx) >= STEP && Math.abs(dx) > Math.abs(dy)) {
      const dir = dx > 0 ? 'Right' : 'Left';
      input(dir); buzz(); flash(dir); ox += Math.sign(dx) * STEP; oy = e.clientY;
    } else if (Math.abs(dy) >= STEP) {
      const dir = dy > 0 ? 'Down' : 'Up';
      input(dir); buzz(); flash(dir); oy += Math.sign(dy) * STEP; ox = e.clientX;
    }
  });
  const end = () => {
    if (!active) return;
    active = false;
    clearTimeout(holdTimer);
    if (!moved && !held && Date.now() - t0 < 500) { buzz(); input('Select'); flash('ok'); }
  };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', () => { active = false; clearTimeout(holdTimer); });
}

function setMode(mode) {
  $$('.mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
  $('#touchpad').hidden = mode !== 'pad';
  $('#dpad').hidden = mode !== 'dpad';
  try { localStorage.setItem('bios:mode', mode); } catch { /* ignore */ }
}

/* subtitle / audio picker */
function openPicker(title, options, onPick) {
  $('#picker-title').textContent = title;
  const list = $('#picker-list');
  list.textContent = '';
  options.forEach((o) => {
    const li = el('li');
    const b = el('button', o.on ? 'on' : '');
    b.type = 'button';
    b.appendChild(el('b', null, o.label));
    if (o.sub) b.appendChild(el('span', null, o.sub));
    b.addEventListener('click', async () => { buzz(); closePicker(); try { await onPick(o); } catch (err) { toast('Lukt niet: ' + err.message); } });
    li.appendChild(b);
    list.appendChild(li);
  });
  $('#picker').hidden = false;
}
function closePicker() { $('#picker').hidden = true; }

const LANG = { dut: 'Nederlands', nld: 'Nederlands', nl: 'Nederlands', eng: 'Engels', en: 'Engels', ger: 'Duits', deu: 'Duits', fre: 'Frans', fra: 'Frans', spa: 'Spaans', ita: 'Italiaans', jpn: 'Japans', kor: 'Koreaans' };
const langName = (s) => LANG[(s.language || '').toLowerCase()] || s.language || 'Onbekend';
const PLAIN = /^(english|dutch|nederlands|engels|german|deutsch|french|fran\u00e7ais|spanish|espa\u00f1ol|italian|japanese|korean)$/i;
// the stream's own name, unless it only repeats the language
const extraName = (s) => (s.name && !PLAIN.test(s.name.trim()) && s.name.toLowerCase() !== langName(s).toLowerCase() ? s.name : '');

async function pickSubtitles() {
  const p = await playerCall('Player.GetProperties', { properties: ['subtitles', 'currentsubtitle', 'subtitleenabled'] });
  if (!p) return;
  const cur = p.subtitleenabled && p.currentsubtitle ? p.currentsubtitle.index : -1;
  const opts = [{ label: 'Uit', on: cur === -1, off: true }].concat((p.subtitles || []).map((s) => ({
    label: langName(s), sub: [extraName(s), s.isforced ? 'geforceerd' : '', s.isimpaired ? 'SDH' : ''].filter(Boolean).join(' \u00b7 '), on: s.index === cur, index: s.index,
  })));
  if (opts.length === 1) opts.push({ label: 'Geen ondertitels in dit bestand', sub: 'Zoek er een via Kodi (Menu > Ondertitels downloaden)', none: true });
  openPicker('Ondertitels', opts, (o) => {
    if (o.none) return null;
    return o.off ? playerCall('Player.SetSubtitle', { subtitle: 'off' }) : playerCall('Player.SetSubtitle', { subtitle: o.index, enable: true });
  });
}

async function pickAudio() {
  const p = await playerCall('Player.GetProperties', { properties: ['audiostreams', 'currentaudiostream'] });
  if (!p) return;
  const cur = p.currentaudiostream ? p.currentaudiostream.index : -1;
  const ch = (n) => ({ 1: 'mono', 2: 'stereo', 6: '5.1', 8: '7.1' }[n] || (n ? n + ' kanalen' : ''));
  const opts = (p.audiostreams || []).map((s) => ({
    label: langName(s), sub: [String(s.codec || '').toUpperCase(), ch(s.channels), extraName(s)].filter(Boolean).join(' \u00b7 '), on: s.index === cur, index: s.index,
  }));
  if (!opts.length) { toast('Geen audiosporen gevonden'); return; }
  openPicker('Audio', opts, (o) => playerCall('Player.SetAudioStream', { stream: o.index }));
}

function bindRemote() {
  $$('#dpad [data-input]').forEach((b) => bindRepeat(b, () => input(b.dataset.input)));
  $$('.keys [data-input]').forEach((b) => b.addEventListener('click', () => { buzz(); input(b.dataset.input); }));
  $$('[data-act]').forEach((b) => bindRepeat(b, () => rpc('Input.ExecuteAction', { action: b.dataset.act }).catch(() => {})));
  $$('[data-rpc]').forEach((b) => b.addEventListener('click', () => { buzz(); RPC_BUTTONS[b.dataset.rpc]().catch(() => {}); }));
  $$('[data-vol]').forEach((b) => {
    const v = b.dataset.vol;
    const fn = v === 'mute'
      ? () => rpc('Application.SetMute', { mute: 'toggle' }).catch(() => {})
      : () => rpc('Application.SetVolume', { volume: v }).catch(() => {});
    if (v === 'mute') b.addEventListener('click', () => { buzz(); fn(); });
    else bindRepeat(b, fn);
  });
  bindTouchpad($('#touchpad'));
  $$('.mode button').forEach((b) => b.addEventListener('click', () => { buzz(); setMode(b.dataset.mode); }));
  let mode = 'pad';
  try { mode = localStorage.getItem('bios:mode') || 'pad'; } catch { /* ignore */ }
  setMode(mode);

  $('#pick-subs').addEventListener('click', () => { buzz(); pickSubtitles().catch((e) => toast(e.message)); });
  $('#pick-audio').addEventListener('click', () => { buzz(); pickAudio().catch((e) => toast(e.message)); });
  $$('[data-pclose]').forEach((b) => b.addEventListener('click', closePicker));

  const seek = $('#seek');
  seek.addEventListener('input', () => {
    seeking = true;
    if (lastProps && lastProps.totaltime) {
      const total = toSec(lastProps.totaltime);
      const pos = total * seek.value / 1000;
      $('#t-pos').textContent = clock(pos);
      $('#t-left').textContent = '-' + clock(total - pos);
    }
  });
  seek.addEventListener('change', async () => {
    buzz();
    try { await playerCall('Player.Seek', { value: { percentage: seek.value / 10 } }); } catch { /* ignore */ }
    setTimeout(() => { seeking = false; poll(true); }, 400);
  });
  $('#mini-pp').addEventListener('click', (e) => { e.stopPropagation(); buzz(); RPC_BUTTONS.playpause().catch(() => {}); });
}

/* ----------------------------------------------------------------- receiver */
const MZ_INPUTS = [['Pi (Blu-ray)', 'BD'], ['TV', 'TV'], ['DVD', 'DVD'], ['CBL/SAT', 'SAT/CBL'], ['Game', 'GAME'],
  ['Media Player', 'MPLAY'], ['AUX', 'AUX1'], ['CD', 'CD'], ['Tuner', 'TUNER'], ['Netwerk', 'NET'],
  ['Bluetooth', 'BT'], ['USB', 'USB/IPOD']];
const MZ_MODES = [['Auto', 'AUTO'], ['Stereo', 'STEREO'], ['Direct', 'DIRECT'], ['Pure Direct', 'PURE DIRECT'],
  ['Movie', 'MOVIE'], ['Music', 'MUSIC'], ['Game', 'GAME'], ['Multi Ch', 'MCH STEREO'], ['Dolby', 'DOLBY DIGITAL']];
const MZ_SLEEP = [['Uit', 'OFF'], ['15 min', '015'], ['30 min', '030'], ['60 min', '060'], ['90 min', '090'], ['120 min', '120']];

function mzIp() {
  try { return localStorage.getItem('bios:marantzIp') || '192.168.178.12'; } catch { return '192.168.178.12'; }
}
function mzSend(cmd) {
  // the receiver sends no CORS headers: fire-and-forget, like the original web remote
  const url = `http://${mzIp()}/goform/formiPhoneAppDirect.xml?${encodeURIComponent(cmd)}`;
  return fetch(url, { mode: 'no-cors', cache: 'no-store' }).catch(() => toast('Receiver niet bereikbaar'));
}

function sleepNote() {
  let until = 0;
  try { until = Number(localStorage.getItem('bios:sleepUntil') || 0); } catch { /* ignore */ }
  const note = $('#rx-sleep-note');
  const left = until - Date.now();
  if (left > 0) {
    const t = new Date(until);
    note.textContent = `Receiver gaat uit om ${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')} (nog ${Math.ceil(left / 60000)} min).`;
    note.classList.add('on');
  } else {
    note.textContent = 'De receiver gaat zelf uit na de gekozen tijd.';
    note.classList.remove('on');
  }
}

function setupReceiver() {
  const chips = (id, list, prefix) => {
    const host = $(id);
    list.forEach(([label, code]) => {
      const b = el('button', 'chip', label);
      b.type = 'button';
      b.dataset.mz = prefix + code;
      host.appendChild(b);
    });
  };
  chips('#rx-inputs', MZ_INPUTS, 'SI');
  chips('#rx-modes', MZ_MODES, 'MS');
  chips('#rx-sleep', MZ_SLEEP, 'SLP');
  $$('[data-mz]').forEach((b) => {
    const fn = () => mzSend(b.dataset.mz);
    if (b.hasAttribute('data-repeat')) { bindRepeat(b, fn); return; }
    b.addEventListener('click', () => {
      buzz();
      fn();
      if (b.classList.contains('chip')) $$('.chip', b.parentElement).forEach((x) => x.classList.toggle('on', x === b));
      const m = b.dataset.mz.match(/^SLP(\d+|OFF)$/);
      if (m) {
        const until = m[1] === 'OFF' ? 0 : Date.now() + Number(m[1]) * 60000;
        try { localStorage.setItem('bios:sleepUntil', String(until)); } catch { /* ignore */ }
        toast(until ? `Slaaptimer: ${Number(m[1])} min` : 'Slaaptimer uit');
        sleepNote();
      }
    });
  });
  const ip = $('#rx-ip');
  ip.value = mzIp();
  $('#rx-ip-form').addEventListener('submit', (e) => {
    e.preventDefault();
    try { localStorage.setItem('bios:marantzIp', ip.value.trim()); } catch { /* ignore */ }
    ip.blur();
    toast('Opgeslagen');
  });
  sleepNote();
  setInterval(sleepNote, 30000);
}

/* --------------------------------------------------------------- now playing */
let lastItemKey = '';
let polling = false;
const toSec = (t) => (t ? t.hours * 3600 + t.minutes * 60 + t.seconds : 0);

async function poll(force) {
  if (polling && !force) return;
  polling = true;
  try {
    const players = await rpc('Player.GetActivePlayers', {}, 6000);
    const video = (players || []).find((p) => p.type === 'video') || (players || [])[0];
    playerId = video ? video.playerid : null;
    if (playerId == null) { renderNowPlaying(null); return; }
    const [item, props] = await Promise.all([
      rpc('Player.GetItem', { playerid: playerId, properties: ['title', 'showtitle', 'season', 'episode', 'art', 'year'] }, 6000),
      rpc('Player.GetProperties', { playerid: playerId, properties: ['percentage', 'time', 'totaltime', 'speed'] }, 6000),
    ]);
    renderNowPlaying(item && item.item, props);
  } catch {
    /* keep last state */
  } finally {
    polling = false;
  }
}

function renderNowPlaying(item, props) {
  const np = $('#np');
  const mini = $('#mini');
  const seek = $('#seek');
  lastProps = props || null;
  if (!item) {
    np.classList.add('empty');
    $('.np-title').textContent = 'Er speelt niks';
    $('.np-sub').textContent = 'Kies iets op Home of Zoeken';
    $('.np-art').style.backgroundImage = '';
    seek.disabled = true;
    seek.value = 0;
    $('#t-pos').textContent = '0:00';
    $('#t-left').textContent = '';
    mini.hidden = true;
    document.body.classList.remove('has-mini');
    lastItemKey = '';
    return;
  }
  np.classList.remove('empty');
  const ep = item.showtitle && item.episode > 0;
  const title = ep ? item.showtitle : (item.title || item.label);
  const sub = ep ? `${sxe(item)} \u00b7 ${item.title}` : (item.year ? String(item.year) : '');
  const key = title + sub;
  if (key !== lastItemKey) {
    lastItemKey = key;
    $('.np-title').textContent = title;
    $('.np-sub').textContent = sub;
    const art = artUrl(item.art, ['fanart', 'tvshow.fanart', 'thumb', 'poster'], 'w780');
    $('.np-art').style.backgroundImage = art ? `url("${art}")` : '';
    const poster = artUrl(item.art, ['poster', 'tvshow.poster', 'thumb'], 'w185');
    $('.mini-art').style.backgroundImage = poster ? `url("${poster}")` : '';
    $('.mini-title').textContent = ep ? `${title} \u00b7 ${sxe(item)}` : title;
  }
  const pct = props && props.percentage ? props.percentage : 0;
  $('.mini-fill').style.width = pct + '%';
  seek.disabled = false;
  if (!seeking && props) {
    seek.value = Math.round(pct * 10);
    const pos = toSec(props.time), total = toSec(props.totaltime);
    $('#t-pos').textContent = clock(pos);
    $('#t-left').textContent = total ? '-' + clock(Math.max(0, total - pos)) : '';
  }
  const paused = props && props.speed === 0;
  $('#pp').innerHTML = paused ? I.play : I.pause;
  $('#mini-pp').innerHTML = paused ? I.play : I.pause;
  np.classList.toggle('paused', !!paused);
  const onRemote = $('#view-remote').classList.contains('active');
  mini.hidden = onRemote;
  document.body.classList.toggle('has-mini', !onRemote);
}

/* --------------------------------------------------------------- navigation */
function showView(name) {
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
  $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.view === name));
  const onRemote = name === 'remote';
  if (lastItemKey) {
    $('#mini').hidden = onRemote;
    document.body.classList.toggle('has-mini', !onRemote);
  }
  $('#refresh').hidden = name !== 'home';
  if (name === 'search') { renderRecent(); setTimeout(() => $('#search-input').focus(), 50); }
  window.scrollTo(0, 0);
}

function init() {
  document.body.innerHTML = TEMPLATE;
  document.body.dataset.biosVersion = BIOS_VERSION;
  $$('.tabs button').forEach((b) => b.addEventListener('click', () => { buzz(); showView(b.dataset.view); }));
  $('#mini').addEventListener('click', () => showView('remote'));
  $('#refresh').addEventListener('click', () => { buzz(); dirMemo.clear(); loadHome(true); toast('Home wordt ververst'); });
  $$('[data-close]').forEach((b) => b.addEventListener('click', () => closeSheet()));
  window.addEventListener('popstate', () => closeSheet(true));

  $('#search-form').addEventListener('submit', (e) => { e.preventDefault(); $('#search-input').blur(); runSearch(true); });
  $('#search-input').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => runSearch(false), 700); });

  bindRemote();
  setupReceiver();
  loadHome();
  poll(true);
  setInterval(() => { if (document.visibilityState === 'visible') poll(); }, 1500);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poll(true); });
}

if (!window.__biosStarted) {
  window.__biosStarted = true;
  init();
}
