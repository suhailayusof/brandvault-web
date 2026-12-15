const { createClient } = supabase;
const sb = createClient(CONFIG.url, CONFIG.key);

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');
const iso = d => d.toISOString().slice(0, 10);
const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
const svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const IC = {
  library: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  dashboard: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  brands: svg('<path d="M4 4h7l9 9-7 7-9-9z"/><circle cx="8" cy="8" r="1.3"/>'),
  requests: svg('<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z"/><path d="m14 7 3 3"/>'),
  calendar: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>'),
  upload: svg('<path d="M12 16V4m0 0-4 4m4-4 4 4M4 20h16"/>'),
  menu: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  file: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
  video: svg('<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>')
};
const NAV = [
  ['library', 'Library', false],
  ['dashboard', 'Dashboard', true],
  ['brands', 'Brands &amp; campaigns', true],
  ['requests', 'Creative requests', false],
  ['calendar', 'Content calendar', false]
];

/* ---------- theme (light / dark) ---------- */
document.documentElement.dataset.theme =
  localStorage.getItem('bv-theme') || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light');
function toggleTheme() {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  localStorage.setItem('bv-theme', t);
  $('#menu')?.classList.remove('on');
}

/* ---------- state ---------- */
let me = null, page = 'library', brands = [];
const state = { q: '', brand: null, status: '', type: '', expiry: '', sort: 'newest' };

/* ---------- login / start ---------- */
function showLogin() {
  $('#app').innerHTML = `<div class="login"><form id="lf" class="lcard">
    <div class="logo">BrandVault</div><p class="muted">Log in to your account</p><div id="le"></div>
    <label>Email<input id="em" type="email" required autocomplete="email"></label>
    <label>Password<input id="pw" type="password" required autocomplete="current-password"></label>
    <button class="btn" id="lb">Log in</button></form></div>`;
  $('#lf').onsubmit = async e => {
    e.preventDefault();
    $('#lb').disabled = true;
    const { data, error } = await sb.auth.signInWithPassword({ email: $('#em').value.trim(), password: $('#pw').value });
    if (error) { $('#le').innerHTML = `<div class="err">${esc(error.message)}</div>`; $('#lb').disabled = false; return; }
    enter(data.user);
  };
}

async function enter(user) {
  const { data } = await sb.from('profiles').select('role, full_name').eq('id', user.id).single();
  me = { id: user.id, role: data?.role || '', name: data?.full_name || '' };
  shell();
  go('library');
}

async function logout() {
  await sb.auth.signOut();
  me = null;
  showLogin();
}

/* ---------- shell: sidebar + top bar ---------- */
function shell() {
  const admin = me.role === 'admin';
  const first = me.name.trim().split(' ')[0];
  const label = first || cap(me.role) || 'Staff';
  $('#app').innerHTML = `<div class="shell">
    <aside class="side" id="side">
      <div class="logo">BrandVault</div>
      ${NAV.filter(n => !n[2] || admin).map(n => `<button class="nav" data-p="${n[0]}" onclick="go('${n[0]}')">${IC[n[0]]}<span>${n[1]}</span></button>`).join('')}
      <div class="tag">Organize.<br>Share. Grow.</div>
      <div class="prof"><div class="av">${esc((me.name || label)[0].toUpperCase())}</div>
        <div><b>${esc(me.name || label)}</b>${me.role ? `<small>${cap(me.role)}</small>` : ''}</div></div>
    </aside>
    <div class="content"><div class="inner">
      <div class="top">
        <button class="burger" onclick="$('#side').classList.toggle('open')" aria-label="Menu">${IC.menu}</button>
        <div class="acct"><button class="pill" onclick="event.stopPropagation();$('#menu').classList.toggle('on')">${IC.user}<span>${esc(label)}</span></button>
          <div class="menu" id="menu"><div>${me.role ? cap(me.role) : 'Signed in'}</div>
            <button onclick="toggleTheme()">Switch light / dark mode</button>
            <button onclick="logout()">Log out</button></div></div>
      </div>
      <div id="view"></div>
    </div></div>
    <button class="btn fab" onclick="go('upload')">${IC.upload}<span>Upload</span></button>
  </div>`;
  document.addEventListener('click', () => $('#menu')?.classList.remove('on'));
}

function go(p) {
  page = p;
  document.querySelectorAll('.nav').forEach(n => n.classList.toggle('on', n.dataset.p === p));
  $('#side').classList.remove('open');
  const pages = { library };
  (pages[p] || soon)();
}

// Pages that are built in the next steps of the rebuild.
function soon() {
  const names = { dashboard: 'Dashboard', brands: 'Brands & campaigns', requests: 'Creative requests', calendar: 'Content calendar', upload: 'Upload asset' };
  $('#view').innerHTML = `<div class="soon"><h2 class="greet" style="padding:0">${esc(names[page] || 'This page')}</h2>
    <p class="muted" style="margin-top:8px">This page is built in the next step of the rebuild.</p></div>`;
}

/* ---------- library ---------- */
const sel = (id, opts, cur) => `<select id="${id}">${opts.map(o => `<option value="${o[0]}"${cur === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select>`;
const chip = (t, on, fn) => `<button class="chip${on ? ' on' : ''}" onclick="${fn}">${esc(t)}</button>`;

async function library() {
  const h = new Date().getHours();
  const hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const first = me.name.trim().split(' ')[0];
  if (!brands.length) brands = (await sb.from('brands').select('id,name').order('name')).data || [];

  $('#view').innerHTML = `<h1 class="greet">${hello}${first ? ', ' + esc(first) : ''}</h1>
    <p class="sub">Let’s find your assets.</p>
    <div class="bar"><input id="q" placeholder="Search assets by title" value="${esc(state.q)}">
      ${sel('f-type', [['', 'All types'], ['image', 'Image'], ['video', 'Video'], ['document', 'Document']], state.type)}
      ${sel('f-status', [['', 'Any status'], ['draft', 'Draft'], ['approved', 'Approved'], ['archived', 'Archived']], state.status)}
      ${sel('f-exp', [['', 'Any expiry'], ['soon', 'Expiring soon'], ['expired', 'Expired']], state.expiry)}
      ${sel('f-sort', [['newest', 'Newest'], ['oldest', 'Oldest'], ['az', 'A-Z'], ['za', 'Z-A']], state.sort)}</div>
    <div class="chips" id="chips"></div><div class="grid" id="grid"></div>`;

  $('#q').oninput = debounce(e => { state.q = e.target.value.trim(); loadAssets(); }, 400);
  [['f-type', 'type'], ['f-status', 'status'], ['f-exp', 'expiry'], ['f-sort', 'sort']].forEach(([id, k]) =>
    $('#' + id).onchange = e => { state[k] = e.target.value; loadAssets(); });
  drawChips();
  loadAssets();
}

function drawChips() {
  $('#chips').innerHTML = chip('All brands', state.brand == null, 'setBrand(null)') +
    brands.map(b => chip(b.name, state.brand === b.id, `setBrand(${b.id})`)).join('');
}
function setBrand(id) { state.brand = id; drawChips(); loadAssets(); }

async function loadAssets() {
  const g = $('#grid');
  g.innerHTML = '<p class="empty">Loading…</p>';
  let q = sb.from('assets').select('*, brands(name)');
  if (state.q) q = q.ilike('title', `%${state.q}%`);
  if (state.brand != null) q = q.eq('brand_id', state.brand);
  if (state.status) q = q.eq('status', state.status);
  if (state.type) q = q.eq('asset_type', state.type);
  const now = new Date(), today = iso(now), soonDate = iso(new Date(now.getTime() + 30 * 864e5));
  if (state.expiry === 'expired') q = q.lt('expires_at', today);
  if (state.expiry === 'soon') q = q.gte('expires_at', today).lte('expires_at', soonDate);
  const az = state.sort === 'az' || state.sort === 'za';
  const { data, error } = await q.order(az ? 'title' : 'created_at', { ascending: state.sort === 'oldest' || state.sort === 'az' });
  if (error) { g.innerHTML = `<div class="empty">Could not load assets: ${esc(error.message)}</div>`; return; }

  // Files are private, so each image needs a temporary link.
  await Promise.all(data.filter(a => a.asset_type === 'image').map(async a => {
    const r = await sb.storage.from('assets').createSignedUrl(a.file_path, 3600);
    a._t = r.data?.signedUrl;
  }));
  g.innerHTML = data.length ? data.map(card).join('') : '<div class="empty">No assets found.<br>Try a different search or clear your filters.</div>';
}

const STC = { approved: 'var(--ok)', draft: 'var(--amber)', archived: 'var(--arch)' };
function expBadge(d) {
  if (!d) return '';
  const days = Math.ceil((new Date(d) - new Date(iso(new Date()))) / 864e5);
  if (days < 0) return '<span class="exp bad">Expired</span>';
  if (days <= 30) return `<span class="exp warn">Expires in ${days}d</span>`;
  return '';
}
function card(a, i) {
  const brand = a.brands?.name || 'No brand';
  const icon = a.asset_type === 'video' ? IC.video : IC.file;
  const dots = (a.palette || []).slice(0, 5).map(c => `<span class="dot" style="background:${esc(c)}"></span>`).join('');
  return `<div class="card" style="animation-delay:${(i % 12) * 45}ms">
    <div class="thumb">${a._t ? `<img src="${esc(a._t)}" alt="">` : icon}
      <span class="st"><i style="background:${STC[a.status] || 'var(--arch)'}"></i>${cap(a.status)}</span></div>
    <div class="info"><b>${esc(a.title)}</b><small>${esc(brand)}</small>
      <div class="row">${dots}${expBadge(a.expires_at)}</div></div></div>`;
}

/* ---------- start ---------- */
(async () => {
  const { data: { session } } = await sb.auth.getSession();
  session ? enter(session.user) : showLogin();
})();