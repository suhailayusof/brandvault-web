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
  const pages = { library, upload, requests, dashboard, brands: brandsPage, calendar };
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

/* ---------- small UI helpers ---------- */
function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}
function openModal(html) {
  const d = document.createElement('dialog');
  d.className = 'modal'; d.innerHTML = html;
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.showModal();
  return d;
}
const opts = (arr, cur) => arr.map(o => `<option value="${esc(o[0])}"${cur === o[0] ? ' selected' : ''}>${esc(o[1])}</option>`).join('');

/* ---------- upload ---------- */
let upFile = null;
const guessType = n => /\.(jpe?g|png|gif|webp|heic)$/i.test(n) ? 'image' : /\.(mp4|mov|webm)$/i.test(n) ? 'video' : 'document';

async function upload() {
  const [b, c] = await Promise.all([
    sb.from('brands').select('id,name').order('name'),
    sb.from('campaigns').select('id,name,brand_id').order('name')
  ]);
  brands = b.data || [];
  const camps = c.data || [];
  upFile = null;
  $('#view').innerHTML = `<div class="pad"><h1 class="greet" style="padding:0">Upload asset</h1>
    <p class="muted">Add a new file to your brand library.</p>
    <div class="two">
      <div class="box"><h3>File</h3>
        <label class="drop" id="drop"><input id="uf" type="file" hidden><span id="dt">Click to choose a file</span></label></div>
      <div class="box"><h3>Details</h3><div class="form">
        <label>Title<input id="ut"></label>
        <label>Brand<select id="ub">${opts([['', 'Choose a brand…'], ...brands.map(x => [x.id, x.name])], '')}</select></label>
        <label>Campaign (optional)<select id="uc"></select></label>
        <label>Type<select id="uy">${opts([['image', 'image'], ['video', 'video'], ['document', 'document']], 'image')}</select></label>
        <label>Keywords (separate with commas)<input id="uk"></label>
        <label>Usage notes<textarea id="un" rows="3"></textarea></label>
        <label>Expiry date (optional)<input id="ue" type="date"></label>
        <div id="um"></div><button class="btn" id="ubtn">Upload asset</button></div></div>
    </div></div>`;

  const fillCamps = () => {
    const id = $('#ub').value;
    $('#uc').innerHTML = opts([['', 'None'], ...camps.filter(x => String(x.brand_id) === id).map(x => [x.id, x.name])], '');
  };
  fillCamps();
  $('#ub').onchange = fillCamps;

  $('#uf').onchange = e => {
    upFile = e.target.files[0];
    if (!upFile) return;
    const type = guessType(upFile.name);
    $('#uy').value = type;
    if (!$('#ut').value) $('#ut').value = upFile.name.replace(/\.[^.]+$/, '');
    $('#dt').innerHTML = type === 'image'
      ? `<img src="${URL.createObjectURL(upFile)}" alt=""><small>${esc(upFile.name)}</small>`
      : esc(upFile.name);
  };

  $('#ubtn').onclick = async () => {
    const msg = t => $('#um').innerHTML = t ? `<div class="err">${esc(t)}</div>` : '';
    if (!$('#ut').value.trim()) return msg('Please enter a title.');
    if (!upFile) return msg('Please choose a file first.');
    if (!$('#ub').value) return msg('Please choose a brand.');
    msg('');
    $('#ubtn').disabled = true; $('#ubtn').textContent = 'Uploading…';
    try {
      const safe = upFile.name.replace(/[^A-Za-z0-9._-]/g, '_');
      const path = `${me.id}/${Date.now()}_${safe}`;
      let r = await sb.storage.from('assets').upload(path, upFile, { contentType: upFile.type || 'application/octet-stream' });
      if (r.error) throw r.error;
      const ins = await sb.from('assets').insert({
        title: $('#ut').value.trim(),
        brand_id: Number($('#ub').value),
        campaign_id: $('#uc').value ? Number($('#uc').value) : null,
        asset_type: $('#uy').value,
        keywords: $('#uk').value.split(',').map(k => k.trim()).filter(Boolean),
        expires_at: $('#ue').value || null,
        usage_notes: $('#un').value.trim(),
        file_path: path
      }).select('id').single();
      if (ins.error) throw ins.error;
      r = await sb.from('asset_versions').insert({ asset_id: ins.data.id, version_no: 1, file_path: path });
      if (r.error) throw r.error;
      toast('Asset uploaded.');
      go('library');
    } catch (e) {
      msg('Upload failed: ' + (e.message || e));
      $('#ubtn').disabled = false; $('#ubtn').textContent = 'Upload asset';
    }
  };
}

/* ---------- creative requests ---------- */
const RS = ['submitted', 'in_progress', 'in_review', 'delivered'];
const RL = { submitted: 'Submitted', in_progress: 'In progress', in_review: 'In review', delivered: 'Delivered' };
const RC = { submitted: 'var(--arch)', in_progress: 'var(--amber)', in_review: '#8B5E3C', delivered: 'var(--ok)' };
let rFilter = '';
function setR(s) { rFilter = s; requests(); }

async function requests() {
  const { data, error } = await sb.from('creative_requests').select('*').order('created_at', { ascending: false });
  if (error) { $('#view').innerHTML = `<div class="soon">Could not load requests: ${esc(error.message)}</div>`; return; }
  const cnt = s => s ? data.filter(r => r.status === s).length : data.length;
  const list = data.filter(r => !rFilter || r.status === rFilter);
  const today = iso(new Date());
  $('#view').innerHTML = `<div class="pad">
    <div class="head2"><div><h1 class="greet" style="padding:0">Creative Requests</h1>
      <p class="muted">Ask for posters, social graphics, banners and campaign visuals.</p></div>
      <button class="btn sm" onclick="requestForm()">+ New request</button></div>
    <div class="chips" style="padding:16px 0 8px">${chip('All (' + cnt('') + ')', !rFilter, "setR('')") +
      RS.map(s => chip(RL[s] + ' (' + cnt(s) + ')', rFilter === s, `setR('${s}')`)).join('')}</div>
    <div class="grid2">${list.length ? list.map(r => reqCard(r, today)).join('') : '<div class="empty">No requests here yet.</div>'}</div></div>`;
}

function reqCard(r, today) {
  const late = r.status !== 'delivered' && r.deadline < today;
  const status = me.role === 'admin'
    ? `<select class="stsel" style="background:${RC[r.status]}" onchange="setReqStatus('${r.id}',this.value)">${opts(RS.map(s => [s, RL[s]]), r.status)}</select>`
    : `<span class="spill" style="background:${RC[r.status]}">${RL[r.status]}</span>`;
  return `<div class="card rc"><div class="info" style="padding:18px">
    <b style="white-space:normal;font-size:1.02rem">${esc(r.title)}${r.urgent ? ' <span class="exp bad">Urgent</span>' : ''}</b>
    <small>${esc(r.department)} - ${esc(r.material_type)}</small>
    <p style="margin:10px 0;font-size:.88rem;line-height:1.5">${esc(r.brief)}</p>
    <small>Due ${esc(r.deadline)}${late ? ' <span class="exp bad">Overdue</span>' : ''}${r.linked_asset ? ' | Asset: ' + esc(r.linked_asset) : ''}</small>
    <div style="margin-top:12px">${status}</div></div></div>`;
}

async function setReqStatus(id, status) {
  const { data, error } = await sb.from('creative_requests').update({ status }).eq('id', id).select();
  if (error || !data.length) toast('Only admins can change a request’s status.');
  requests();
}

async function requestForm() {
  const assets = (await sb.from('assets').select('title').order('title')).data || [];
  const d = new Date(Date.now() + 7 * 864e5);
  const dlg = openModal(`<form class="form"><h2 class="logo" style="font-size:1.5rem">New creative request</h2>
    <label>Title<input name="title" required></label>
    <label>Department<select name="dept">${opts(['Marketing', 'Sales', 'HR', 'Events', 'Product', 'Finance', 'Other'].map(x => [x, x]), '')}</select></label>
    <label>What do you need?<select name="mat">${opts(['Poster', 'Social media graphic', 'Banner', 'Campaign visual', 'Other'].map(x => [x, x]), '')}</select></label>
    <label>Brief<textarea name="brief" rows="4" required placeholder="Size, message, audience, where it will be used"></textarea></label>
    <label>Deadline<input name="deadline" type="date" required min="${iso(new Date())}" value="${iso(d)}"></label>
    <label>Related asset (optional)<select name="asset">${opts([['', 'None'], ...assets.map(a => [a.title, a.title])], '')}</select></label>
    <label class="chk"><input name="urgent" type="checkbox"> Mark as urgent</label>
    <div id="rm"></div>
    <div class="acts"><button type="button" class="btn ghost" onclick="this.closest('dialog').close()">Cancel</button><button class="btn">Send request</button></div></form>`);
  dlg.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const f = e.target.elements;
    const { error } = await sb.from('creative_requests').insert({
      title: f.title.value.trim(), department: f.dept.value, material_type: f.mat.value,
      brief: f.brief.value.trim(), deadline: f.deadline.value,
      linked_asset: f.asset.value || null, urgent: f.urgent.checked
    });
    if (error) { dlg.querySelector('#rm').innerHTML = `<div class="err">Could not send: ${esc(error.message)}</div>`; return; }
    dlg.close(); toast('Request sent to the creative team.'); requests();
  };
}

/* ---------- dashboard (admin) ---------- */
const FAM = { Red: '#D32F2F', Orange: '#F57C00', Yellow: '#FBC02D', Green: '#388E3C', Blue: '#1976D2', Purple: '#7B1FA2', Pink: '#EC407A', Brown: '#795548', Black: '#212121', White: '#FAFAFA', Gray: '#9E9E9E', Grey: '#9E9E9E', Beige: '#D7C4A3', Teal: '#00897B', Cream: '#F5E6C8' };
const adminOnly = () => { $('#view').innerHTML = '<div class="soon">This page is for admins only.</div>'; };

function barBox(title, obj, total, colorOf) {
  const rows = Object.entries(obj).sort((a, b) => b[1] - a[1]);
  return `<div class="box"><h3>${esc(title)}</h3>${rows.length ? rows.map(([k, v]) => `<div class="rowb">
    <div class="rl"><span>${colorOf ? `<i class="sw" style="background:${colorOf(k)}"></i>` : ''}${esc(k)}</span><b>${v}</b></div>
    <div class="bar2"><i style="width:${total ? Math.round(v / total * 100) : 0}%;${colorOf ? 'background:' + colorOf(k) : ''}"></i></div></div>`).join('') : '<p class="muted">No data yet.</p>'}</div>`;
}

async function dashboard() {
  if (me.role !== 'admin') return adminOnly();
  const { data: rows, error } = await sb.from('assets')
    .select('title,asset_type,status,created_at,color_tags,expires_at,brands(name)').order('created_at', { ascending: false });
  if (error) { $('#view').innerHTML = `<div class="soon">Could not load dashboard: ${esc(error.message)}</div>`; return; }

  const today = iso(new Date()), soonD = iso(new Date(Date.now() + 30 * 864e5));
  const expired = rows.filter(r => r.expires_at && r.expires_at < today);
  const soon = rows.filter(r => r.expires_at && r.expires_at >= today && r.expires_at <= soonD);
  const by = f => rows.reduce((o, r) => { const k = f(r); o[k] = (o[k] || 0) + 1; return o; }, {});
  const withC = rows.filter(r => (r.color_tags || []).length);
  const cols = {};
  withC.forEach(r => r.color_tags.forEach(t => cols[t] = (cols[t] || 0) + 1));
  const n = s => rows.filter(r => r.status === s).length;
  const stat = (l, v) => `<div class="card stat"><b>${v}</b><small>${l}</small></div>`;
  const first = me.name.trim().split(' ')[0];
  const h = new Date().getHours();
  const hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const attn = [...expired, ...soon];

  $('#view').innerHTML = `<div class="pad">
    <div class="head2"><div><h1 class="greet" style="padding:0">${hello}${first ? ', ' + esc(first) : ''}!</h1>
      <p class="muted">Here’s an overview of your brand assets.</p></div>
      <button class="btn ghost sm" onclick="dashboard()">Refresh</button></div>
    <div class="stats">${stat('Total assets', rows.length)}${stat('Draft', n('draft'))}${stat('Approved', n('approved'))}${stat('Archived', n('archived'))}${stat('With colours', withC.length)}${stat('Expiring soon', soon.length)}${stat('Expired', expired.length)}</div>
    <div class="box attn"><h3>Needs attention</h3>${attn.length ? attn.map(r => `<div class="arow"><div><b>${esc(r.title)}</b><small>${esc(r.brands?.name || 'No brand')} · ${esc(r.expires_at)}</small></div>${expBadge(r.expires_at)}</div>`).join('') : '<p class="muted">Nothing has expired or expires in the next 30 days.</p>'}</div>
    <div class="grid2" style="margin-top:16px">
      ${barBox('Assets per brand', by(r => r.brands?.name || 'No brand'), rows.length)}
      ${barBox('Assets per type', by(r => r.asset_type || 'unknown'), rows.length)}
      ${barBox('Assets per status', by(r => r.status), rows.length)}
      ${barBox('Most used colours', cols, withC.length, k => FAM[k] || '#9E9E9E')}
      <div class="box"><h3>Recent uploads</h3>${rows.slice(0, 5).map(r => `<div class="arow"><div><b>${esc(r.title)}</b><small>${esc(r.brands?.name || 'No brand')} · ${esc(String(r.created_at).slice(0, 10))}</small></div><small>${esc(r.status)}</small></div>`).join('') || '<p class="muted">No data yet.</p>'}</div>
    </div></div>`;
}

/* ---------- brands & campaigns (admin) ---------- */
function askName(title) {
  return new Promise(res => {
    let v = null;
    const d = openModal(`<form class="form"><h2 class="logo" style="font-size:1.4rem">${esc(title)}</h2>
      <label>Name<input name="n" required autofocus></label>
      <div class="acts"><button type="button" class="btn ghost" onclick="this.closest('dialog').close()">Cancel</button><button class="btn">Add</button></div></form>`);
    d.querySelector('form').onsubmit = e => { e.preventDefault(); v = e.target.elements.n.value.trim(); d.close(); };
    d.addEventListener('close', () => res(v || null));
  });
}

async function brandsPage() {
  if (me.role !== 'admin') return adminOnly();
  const [b, c, a] = await Promise.all([
    sb.from('brands').select('id,name').order('name'),
    sb.from('campaigns').select('id,name,brand_id').order('name'),
    sb.from('assets').select('brand_id')
  ]);
  if (b.error) { $('#view').innerHTML = `<div class="soon">Could not load data: ${esc(b.error.message)}</div>`; return; }
  const counts = {};
  (a.data || []).forEach(r => counts[r.brand_id] = (counts[r.brand_id] || 0) + 1);
  const camps = c.data || [];
  $('#view').innerHTML = `<div class="pad">
    <div class="head2"><div><h1 class="greet" style="padding:0">Brand Hub</h1><p class="muted">Manage your brands and their campaigns.</p></div>
      <button class="btn sm" onclick="addBrand()">+ Add brand</button></div>
    <h3 style="margin:24px 0 12px">Our Brands</h3>
    <div class="grid2">${b.data.length ? b.data.map(x => `<div class="box"><div class="arow"><div><b>${esc(x.name)}</b><small>${counts[x.id] || 0} ${(counts[x.id] || 0) === 1 ? 'asset' : 'assets'}</small></div>
      <button class="lnk" onclick="delRow('brands',${x.id},'${esc(x.name).replace(/'/g, '')}')">Delete</button></div>
      ${camps.filter(k => k.brand_id === x.id).map(k => `<div class="arow"><span>${esc(k.name)}</span><button class="lnk" onclick="delRow('campaigns',${k.id},'${esc(k.name).replace(/'/g, '')}')">Delete</button></div>`).join('') || '<small class="muted">No campaigns yet.</small>'}
      <button class="lnk" style="margin-top:10px" onclick="addCampaign(${x.id},'${esc(x.name).replace(/'/g, '')}')">+ Add campaign</button></div>`).join('') : '<div class="empty">No brands yet. Click "Add brand" to create one.</div>'}</div></div>`;
}

async function addBrand() {
  const name = await askName('New brand');
  if (!name) return;
  const { error } = await sb.from('brands').insert({ name });
  toast(error ? 'Could not add brand (is the name already used?)' : `Brand "${name}" added.`);
  brands = []; brandsPage();
}
async function addCampaign(brandId, brandName) {
  const name = await askName('New campaign for ' + brandName);
  if (!name) return;
  const { error } = await sb.from('campaigns').insert({ brand_id: brandId, name });
  toast(error ? 'Could not add campaign.' : `Campaign "${name}" added.`);
  brandsPage();
}
async function delRow(table, id, label) {
  if (!confirm(`Delete "${label}"? This cannot be undone.`)) return;
  const { data, error } = await sb.from(table).delete().eq('id', id).select();
  if (error) toast(error.code === '23503' ? `Cannot delete "${label}": it is still used by assets or campaigns.` : 'Could not delete: ' + error.message);
  else if (!data.length) toast('Not allowed: only admins can delete.');
  else toast(`"${label}" deleted.`);
  brands = []; brandsPage();
}

/* ---------- content calendar ---------- */
const PLATS = { Instagram: '#C13584', Facebook: '#1877F2', TikTok: '#00A3A3', LinkedIn: '#0A66C2', X: '#6B6B6B', YouTube: '#D32F2F', Website: '#8B5E3C', Newsletter: '#D98E04' };
const PS = ['planned', 'published', 'cancelled'];
const PSC = { planned: 'var(--rose)', published: 'var(--ok)', cancelled: 'var(--arch)' };
const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const lk = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const cal = { month: null, sel: null, plans: [] };

async function calendar() {
  const n = new Date();
  if (!cal.month) { cal.month = new Date(n.getFullYear(), n.getMonth(), 1); cal.sel = new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  const { data, error } = await sb.from('content_plans').select('*').order('scheduled_at');
  if (error) { $('#view').innerHTML = `<div class="soon">Could not load the calendar: ${esc(error.message)}</div>`; return; }
  cal.plans = data;
  drawCal();
}
function calNav(d) { cal.month = new Date(cal.month.getFullYear(), cal.month.getMonth() + d, 1); drawCal(); }
function calToday() { const n = new Date(); cal.month = new Date(n.getFullYear(), n.getMonth(), 1); cal.sel = new Date(n.getFullYear(), n.getMonth(), n.getDate()); drawCal(); }
function selDay(d) { cal.sel = new Date(cal.month.getFullYear(), cal.month.getMonth(), d); drawCal(); }

function drawCal() {
  const y = cal.month.getFullYear(), m = cal.month.getMonth();
  const byDay = {};
  cal.plans.forEach(p => { const k = lk(new Date(p.scheduled_at)); (byDay[k] = byDay[k] || []).push(p); });
  const days = new Date(y, m + 1, 0).getDate();
  const lead = (cal.month.getDay() + 6) % 7;
  const total = Math.ceil((lead + days) / 7) * 7;
  const planned = cal.plans.filter(p => { const w = new Date(p.scheduled_at); return p.status === 'planned' && w.getFullYear() === y && w.getMonth() === m; }).length;
  const todayK = lk(new Date()), selK = lk(cal.sel);

  let cells = '';
  for (let i = 0; i < total; i++) {
    const day = i - lead + 1;
    if (day < 1 || day > days) { cells += '<div></div>'; continue; }
    const k = lk(new Date(y, m, day));
    const used = [...new Set((byDay[k] || []).map(p => p.platform))];
    cells += `<button class="dcell${k === selK ? ' sel' : ''}${k === todayK ? ' today' : ''}" onclick="selDay(${day})"><span>${day}</span>
      <span class="dots">${used.slice(0, 3).map(p => `<i style="background:${PLATS[p] || '#999'}"></i>`).join('')}${used.length > 3 ? `<small>+${used.length - 3}</small>` : ''}</span></button>`;
  }
  const items = byDay[selK] || [];
  const dayTitle = `${DN[(cal.sel.getDay() + 6) % 7]}, ${cal.sel.getDate()} ${MN[cal.sel.getMonth()]} ${cal.sel.getFullYear()}`;

  $('#view').innerHTML = `<div class="pad">
    <div class="head2"><div><h1 class="greet" style="padding:0">Content Calendar</h1>
      <p class="muted">Plan when approved assets go live on each platform.</p></div>
      <button class="btn sm" onclick="planForm()">+ Plan a post</button></div>
    <div class="cal2">
      <div class="box"><div class="arow"><button class="lnk" onclick="calNav(-1)">&lt; Prev</button>
        <div style="text-align:center"><div class="logo" style="font-size:1.35rem">${MN[m]} ${y}</div><small class="muted">${planned} planned this month</small></div>
        <button class="lnk" onclick="calNav(1)">Next &gt;</button></div>
        <div class="cgrid">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="wd">${d}</div>`).join('')}${cells}</div>
        <button class="lnk" style="margin-top:8px" onclick="calToday()">Today</button></div>
      <div><h3>${dayTitle}</h3><p class="muted" style="margin:2px 0 14px;font-size:.85rem">${items.length ? items.length + (items.length === 1 ? ' post' : ' posts') + ' planned.' : 'Nothing planned for this day.'}</p>
        ${items.map(planCard).join('') || '<div class="empty" style="padding:30px 0">Click "Plan a post" to schedule an approved asset.</div>'}</div>
    </div></div>`;
}

function planCard(p) {
  const w = new Date(p.scheduled_at), c = PLATS[p.platform] || '#999';
  const late = p.status === 'planned' && w < new Date();
  const admin = me.role === 'admin';
  const canDel = admin || (p.created_by === me.id && p.status === 'planned');
  const status = admin
    ? `<select class="stsel" style="background:${PSC[p.status]}" onchange="setPlanStatus('${p.id}',this.value)">${opts(PS.map(s => [s, cap(s)]), p.status)}</select>`
    : `<span class="spill" style="background:${PSC[p.status]}">${cap(p.status)}</span>`;
  return `<div class="card" style="margin-bottom:12px"><div class="info" style="padding:16px">
    <div class="arow" style="padding-top:0"><span class="exp" style="margin:0;background:${c}22;color:${c}">${esc(p.platform)}</span>
      <small>${w.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
      ${canDel ? `<button class="lnk" onclick="delPlan('${p.id}')">Remove</button>` : ''}</div>
    <b style="white-space:normal">${esc(p.asset_title)}</b>
    ${p.caption ? `<p style="margin:6px 0;font-size:.86rem;line-height:1.5">${esc(p.caption)}</p>` : ''}
    <div style="margin-top:10px">${status}${late ? ' <span class="exp bad">Past its time, not published</span>' : ''}</div></div></div>`;
}

async function setPlanStatus(id, status) {
  const { data, error } = await sb.from('content_plans').update({ status }).eq('id', id).select();
  if (error || !data.length) toast('Only admins can change a post’s status.');
  calendar();
}
async function delPlan(id) {
  if (!confirm('Remove this post from the calendar?')) return;
  const { data, error } = await sb.from('content_plans').delete().eq('id', id).select();
  if (error || !data.length) toast('You are not allowed to remove this post.');
  calendar();
}

async function planForm() {
  const approved = (await sb.from('assets').select('id,title,expires_at').eq('status', 'approved').order('title')).data || [];
  if (!approved.length) {
    openModal(`<div class="form"><h2 class="logo" style="font-size:1.5rem">Plan a post</h2>
      <p class="muted">There are no approved assets yet. Approve an asset first, then come back to plan it.</p>
      <div class="acts"><button class="btn ghost" onclick="this.closest('dialog').close()">Close</button></div></div>`);
    return;
  }
  const today = lk(new Date());
  const start = lk(cal.sel) < today ? today : lk(cal.sel);
  const dlg = openModal(`<form class="form"><h2 class="logo" style="font-size:1.5rem">Plan a post</h2>
    <label>Approved asset<select name="asset">${opts(approved.map(a => [a.id, a.title]), '')}</select></label>
    <label>Platform<select name="plat">${opts(Object.keys(PLATS).map(x => [x, x]), '')}</select></label>
    <label>Publish date<input name="date" type="date" required min="${today}" value="${start}"></label>
    <label>Time<input name="time" type="time" required value="09:00"></label>
    <label>Caption or notes (optional)<textarea name="cap" rows="3"></textarea></label>
    <div id="pm"></div>
    <div class="acts"><button type="button" class="btn ghost" onclick="this.closest('dialog').close()">Cancel</button><button class="btn">Add to calendar</button></div></form>`);
  dlg.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const f = e.target.elements, say = t => dlg.querySelector('#pm').innerHTML = `<div class="err">${esc(t)}</div>`;
    const a = approved.find(x => String(x.id) === f.asset.value);
    const when = new Date(`${f.date.value}T${f.time.value}`);
    if (when < new Date()) return say('Please choose a date and time in the future.');
    if (a.expires_at && f.date.value > a.expires_at) return say(`This asset expires on ${a.expires_at}. Choose a date on or before it.`);
    const { error } = await sb.from('content_plans').insert({
      asset_id: String(a.id), asset_title: a.title, platform: f.plat.value,
      scheduled_at: when.toISOString(), caption: f.cap.value.trim()
    });
    if (error) return say('Could not save: ' + error.message);
    cal.sel = new Date(f.date.value + 'T00:00');
    cal.month = new Date(cal.sel.getFullYear(), cal.sel.getMonth(), 1);
    dlg.close(); toast('Post added to the calendar.'); calendar();
  };
}

/* ---------- start ---------- */
(async () => {
  const { data: { session } } = await sb.auth.getSession();
  session ? enter(session.user) : showLogin();
})();