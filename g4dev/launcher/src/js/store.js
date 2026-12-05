/* Store: discover / installed / updates / IPK files, details sheet, live install progress */
(function () {
  'use strict';
  var $ = G4.$, t = G4.t, el, body, cat = { apps: [], updates: 0 }, tab = 'discover', category = 'all', query = '', jobs = {}, built = false;
  var CATS = ['all', 'games', 'media', 'music', 'tools', 'look', 'other'];

  function load(force) {
    return G4.api('/api/store/catalog' + (force ? '?refresh=1' : ''), null, { timeout: 45000 }).then(function (r) {
      if (r && r.apps) { cat = r; G4.setBadge('store', r.updates || 0); }
      return cat;
    });
  }
  function filtered() {
    var q = query.trim().toLowerCase();
    return cat.apps.filter(function (p) {
      if (tab === 'installed' && !p.installed) return false;
      if (tab === 'updates' && !p.update) return false;
      if (tab === 'discover' && category !== 'all' && p.cat !== category) return false;
      if (q && (p.title + ' ' + p.short + ' ' + p.id).toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) { return (b.featured - a.featured) || (b.update - a.update) || a.title.localeCompare(b.title); });
  }
  function jobFor(id) { var j = jobs[id]; return j && (Date.now() - j.started < 600000) ? j : null; }

  function card(p) {
    var c = G4.h('div', 'scard');
    var tags = ['<span class="tag">v' + G4.esc(p.version) + '</span>'];
    if (p.update) tags.push('<span class="tag up">' + G4.esc(t('update')) + ' ' + G4.esc(p.installedVersion) + ' → ' + G4.esc(p.version) + '</span>');
    else if (p.installed) tags.push('<span class="tag ok">' + G4.esc(t('installed')) + '</span>');
    if (p.root) tags.push('<span class="tag warn">' + G4.esc(t('rootReq')) + '</span>');
    if (p.sideBySide) tags.push('<span class="tag">' + G4.esc(t('sideBySide')) + '</span>');
    if (p.conflict) tags.push('<span class="tag warn">' + G4.esc(t('conflict')) + '</span>');
    if (p.source !== 'webosbrew') tags.push('<span class="tag">' + G4.esc(p.sourceName) + '</span>');
    c.innerHTML = '<img loading="lazy" decoding="async" src="' + G4.esc(p.icon) + '" onerror="this.style.visibility=\'hidden\'"><div class="tx"><b>' + G4.esc(p.title) + '</b><p>' + G4.esc(p.short) + '</p><div class="tags">' + tags.join('') + '</div><div class="prog hidden"><i></i></div></div>';
    c.dataset.id = p.id;
    G4.f(c, function () { details(p); }, function () { quick(p); });
    paintJob(c, jobFor(p.id));
    return c;
  }
  function paintJob(c, j) {
    var pr = c.querySelector('.prog'); if (!pr) return;
    if (j && ['done', 'error'].indexOf(j.state) < 0) { pr.classList.remove('hidden'); pr.querySelector('i').style.width = (j.progress || 3) + '%'; }
    else pr.classList.add('hidden');
  }
  function quick(p) {
    if (p.installed && !p.update) G4.openApp(p.appId || p.id); else install(p);
  }
  function install(p) {
    if (p.protected) { G4.toast(t('protected'), 'shield'); return; }
    if (p.conflict) { G4.toast(t('conflict'), 'shield'); return; }
    G4.api('/api/store/install', { id: p.id }).then(function (r) {
      if (r.returnValue && r.job) { jobs[p.id] = r.job; G4.toast((p.update ? t('update') : t('install')) + ': ' + p.title, 'download'); refreshCards(); }
      else G4.toast(t('failed') + ': ' + (r.errorText || ''), 'x');
    });
  }

  function details(p) {
    var box = G4.h('div', '');
    var j = jobFor(p.id);
    box.innerHTML = '<div class="det"><img class="icon" src="' + G4.esc(p.icon) + '"><div style="flex:1;min-width:0">' +
      '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:14px">' +
      '<span class="pill">' + G4.esc(t('availableV')) + ' ' + G4.esc(p.version) + '</span>' + (p.installed ? '<span class="pill ok">' + G4.esc(t('installedV')) + ' ' + G4.esc(p.installedVersion) + '</span>' : '') +
      (p.size ? '<span class="pill">' + G4.esc(t('size')) + ' ' + G4.bytes(p.size) + '</span>' : '') + '<span class="pill">' + G4.esc(p.sourceName) + '</span>' + (p.root ? '<span class="pill bad">' + G4.esc(t('rootReq')) + '</span>' : '') + '</div>' +
      '<div style="color:var(--text);font-size:24px">' + G4.esc(p.short) + '</div>' + (p.sideBySide ? '<div class="note" style="color:var(--accent)">' + G4.esc(t('sideBySideNote')) + '</div>' : '') + '<div class="text">' + G4.esc(t('loading')) + '</div>' +
      (p.screenshots.length ? '<div class="shots">' + p.screenshots.slice(0, 6).map(function (s) { return '<img src="' + G4.esc(s) + '">'; }).join('') + '</div>' : '') +
      '<div class="prog' + (j ? '' : ' hidden') + '" style="height:10px;margin-top:20px"><i style="width:' + ((j && j.progress) || 0) + '%"></i></div><div class="jmsg" style="font-size:20px;color:var(--muted);margin-top:8px"></div></div></div>';
    var acts = [];
    if (!p.installed && !p.conflict) acts.push({ label: t('install'), icon: 'download', cls: 'pri', keep: true, run: function () { install(p); } });
    if (p.update) acts.push({ label: t('update'), icon: 'refresh', cls: 'pri', keep: true, run: function () { install(p); } });
    if (p.installed) acts.push({ label: t('open'), icon: 'play', run: function () { G4.openApp(p.appId || p.id); } });
    if (p.installed && !p.protected) acts.push({ label: t('remove'), icon: 'trash', cls: 'danger', run: function () { G4.confirm(t('remove'), p.title, function () { G4.api('/api/store/uninstall', { id: p.id }).then(function (r) { if (r.job) jobs[p.id] = r.job; G4.toast(r.returnValue ? t('removing') + '…' : (r.errorText || t('failed')), 'trash'); }); }); } });
    acts.push({ label: t('close') });
    var d = G4.dialog(p.title, box, acts);
    d.dataset.app = p.id;
    G4.api('/api/store/desc?id=' + encodeURIComponent(p.id)).then(function (r) { var tx = d.querySelector('.text'); if (tx && d.dataset.app === p.id) tx.textContent = (r && r.text) || p.short; }).catch(function () {});
  }

  function refreshCards() {
    G4.$$('.scard[data-id]', body).forEach(function (c) { paintJob(c, jobFor(c.dataset.id)); });
    var d = $('#dlg');
    if (d.classList.contains('on') && d.dataset.app) {
      var j = jobFor(d.dataset.app), pr = d.querySelector('.prog'), m = d.querySelector('.jmsg');
      if (j && pr) { pr.classList.remove('hidden'); pr.querySelector('i').style.width = (j.progress || 3) + '%'; m.textContent = (t(j.state) || j.state) + (j.message && j.message !== j.state ? ' — ' + j.message : ''); }
    }
  }
  G4.on('live', function (e) {
    var changed = false;
    (e.jobs || []).forEach(function (j) {
      var prev = jobs[j.id];
      if (!prev || prev.jid !== j.jid || prev.progress !== j.progress || prev.state !== j.state) { jobs[j.id] = j; changed = true; }
      if (j.state === 'done' && (!prev || prev.state !== 'done')) setTimeout(function () { load().then(function () { if (G4.current() === 'store') render(true); }); }, 1500);
    });
    if (changed) refreshCards();
  });

  function render(keepFocus) {
    if (!body) return;
    var focusedId = keepFocus && document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null;
    // tabs
    var tabs = el.querySelector('.stabs'); tabs.innerHTML = '';
    [['discover', 'search'], ['installed', 'check'], ['updates', 'refresh'], ['ipk', 'pkg']].forEach(function (x) {
      var label = t(x[0]) + (x[0] === 'updates' && cat.updates ? ' (' + G4.num(cat.updates) + ')' : '');
      var c = G4.h('div', 'chip' + (tab === x[0] ? ' on' : ''), G4.icon(x[1]) + G4.esc(label));
      c.dataset.id = 'tab-' + x[0];
      G4.f(c, function () { tab = x[0]; render(); G4.focus(el.querySelector('[data-id="tab-' + x[0] + '"]')); });
      tabs.appendChild(c);
    });
    var cats = el.querySelector('.scats'); cats.innerHTML = '';
    cats.classList.toggle('hidden', tab !== 'discover');
    CATS.forEach(function (c) {
      var ch = G4.h('div', 'chip' + (category === c ? ' on' : ''), G4.esc(c === 'all' ? t('all') : t('c_' + c)));
      ch.dataset.id = 'cat-' + c;
      G4.f(ch, function () { category = c; render(); G4.focus(el.querySelector('[data-id="cat-' + c + '"]')); });
      cats.appendChild(ch);
    });
    body.innerHTML = '';
    if (tab === 'ipk') return renderIpk();
    var list = filtered();
    if (tab === 'updates' && list.length > 1) {
      var all = G4.h('div', 'btn pri', G4.icon('refresh') + '<span>' + G4.esc(t('updateAll')) + '</span>');
      G4.f(all, function () { list.forEach(install); });
      var wrap = G4.h('div', 'ph'); wrap.style.marginBottom = '10px'; wrap.appendChild(all); body.appendChild(wrap);
    }
    if (!list.length) { body.innerHTML += '<div class="empty">' + G4.icon(tab === 'updates' ? 'check' : 'search') + G4.esc(cat.apps.length ? (tab === 'updates' ? t('noUpdates') : '—') : t('storeFail')) + '</div>'; return; }
    var grid = G4.h('div', 'cards');
    list.forEach(function (p) { grid.appendChild(card(p)); });
    grid.dataset.row = 'cards';
    body.appendChild(grid);
    if (focusedId) { var k = body.querySelector('[data-id="' + focusedId + '"]'); if (k) G4.focus(k, { noScroll: true }); }
  }
  function renderIpk() {
    body.innerHTML = '<div class="empty">' + G4.icon('refresh') + G4.esc(t('loading')) + '</div>';
    G4.api('/api/store/local').then(function (r) {
      body.innerHTML = '';
      var files = (r && r.files) || [];
      var url = G4.h('div', 'ph', '');
      var b = G4.h('div', 'btn', G4.icon('link') + '<span>' + G4.esc(t('installUrl')) + '</span>');
      G4.f(b, installFromUrl);
      url.appendChild(b); url.style.marginBottom = '18px';
      body.appendChild(url);
      if (!files.length) { body.insertAdjacentHTML('beforeend', '<div class="empty">' + G4.icon('usb') + G4.esc(t('noIpk')) + '</div>'); return; }
      var list = G4.h('div', 'list ph');
      files.forEach(function (f) {
        var li = G4.h('div', 'li', '<span class="ic">' + G4.icon('pkg') + '</span><span class="tx"><b>' + G4.esc(f.name) + '</b><small>' + G4.esc(f.file) + '</small></span><span class="val">' + G4.bytes(f.size) + '</span>');
        G4.f(li, function () { G4.confirm(t('install'), f.name, function () { G4.api('/api/store/install', { file: f.file }).then(function (r) { G4.toast(r.returnValue ? t('installing') + '…' : (r.errorText || t('failed')), 'download'); }); }); });
        list.appendChild(li);
      });
      body.appendChild(list);
    });
  }
  function installFromUrl() {
    var box = G4.h('div', '', '<div class="search f" tabindex="-1">' + G4.icon('link') + '<input type="url" dir="ltr" placeholder="https://github.com/…/releases/download/…/app.ipk"></div>');
    var inp = box.querySelector('input'), wrap = box.querySelector('.search');
    wrap.onclick = function () { inp.focus(); };
    G4.dialog(t('installUrl'), box, [{ label: t('install'), cls: 'pri', run: function () {
      var u = inp.value.trim(); if (!/^https?:\/\//.test(u)) return;
      G4.api('/api/store/install', { url: u }).then(function (r) { G4.toast(r.returnValue ? t('installing') + '…' : (r.errorText || t('failed')), 'download'); });
    } }, { label: t('cancel') }], { focus: wrap });
  }

  G4.pages.store = {
    init: function () {
      el = $('#p-store');
      el.innerHTML = '<div class="scroller"><div class="ph"><div class="ptitle">' + G4.esc(t('store')) + '</div><div class="psub">webOS Homebrew</div></div>' +
        '<div class="sbar"><div class="search f" tabindex="-1">' + G4.icon('search') + '<input type="text" placeholder="' + G4.esc(t('searchStore')) + '"></div><div class="chips stabs"></div></div>' +
        '<div class="sbar"><div class="chips scats"></div></div><div class="sbody"></div></div>';
      body = el.querySelector('.sbody');
      var inp = el.querySelector('.search input'), wrap = el.querySelector('.search');
      wrap.addEventListener('click', function () { inp.focus(); });
      inp.addEventListener('input', function () { query = inp.value; render(); });
      inp.addEventListener('keydown', function (e) { if (e.keyCode === 13 || e.keyCode === 40) { inp.blur(); var f = body.querySelector('.f'); if (f) G4.focus(f); e.preventDefault(); } });
      el.querySelector('.sbar').dataset.row = 'sbar';
      load().catch(function () {});
    },
    show: function (changed) { if (!built) { built = true; render(); } if (changed) load().then(function () { render(true); }); else render(true); },
    first: function () { return body && (body.querySelector('.scard, .li, .btn') || el.querySelector('.stabs .chip')); },
    back: function () { if (query) { query = ''; el.querySelector('.search input').value = ''; render(); return true; } return false; },
    hints: function () { return [['OK', G4.t('appInfo')], ['OK ⏱', t('install') + ' / ' + t('open')]]; }
  };
  // refresh update badge periodically
  setInterval(function () { if (document.visibilityState === 'visible') load().catch(function () {}); }, 3 * 3600000);
})();
