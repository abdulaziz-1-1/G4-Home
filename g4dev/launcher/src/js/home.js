/* Home page: hero (top shelf) + rows */
(function () {
  'use strict';
  var $ = G4.$, t = G4.t, el, hero, rowsEl;

  var TAGLINES = {
    netflix: ['أفلام ومسلسلات بلا حدود', 'Unlimited movies & series'], 'youtube.leanback.v4': ['فيديوهات، بث مباشر، وموسيقى', 'Videos, live and music'],
    amazon: ['Prime Video — أفلام ومسلسلات أصلية', 'Prime Video originals'], 'com.apple.appletv': ['Apple TV+ — دراما وأفلام أصلية', 'Apple TV+ originals'],
    'cdp-30': ['مكتبتك الشخصية من الأفلام والموسيقى', 'Your personal media library'], 'app.vitranslator.tv': ['ترجمة فورية لما يُعرض على الشاشة', 'Live on-screen translation'],
    'com.couchsubs.tv': ['ترجمة الألعاب أثناء اللعب', 'In-game translation'], 'com.webos.app.browser': ['تصفح الويب على الشاشة الكبيرة', 'Browse the web on the big screen'],
    'org.webosbrew.hbchannel': ['أدوات الروت والتطبيقات المفتوحة المصدر', 'Root tools & homebrew apps'], 'com.g4dev.vpn': ['VPN لكامل التلفزيون', 'Whole-TV VPN'],
    'net.mbc.shahid-lgapp': ['مسلسلات وبرامج عربية', 'Arabic series & shows'], 'com.intigral.webtv': ['قنوات وبرامج stc tv', 'stc tv channels & shows'],
    'app.hotiptv': ['قنوات IPTV', 'IPTV channels'], 'com.blacknut.app': ['ألعاب سحابية بلا تنزيل', 'Cloud gaming'], 'amazon.alexa.view': ['المساعد الصوتي Alexa', 'Alexa voice assistant']
  };
  function tagline(id) { var x = TAGLINES[id]; return x ? x[G4.cfg.lang === 'ar' ? 0 : 1] : ''; }

  // ---------- hero ----------
  function setHero(info) {
    if (!hero) return;
    var compact = !!info;
    hero.classList.toggle('compact', compact);
    var T = hero.querySelector('.title'), K = hero.querySelector('.kicker'), D = hero.querySelector('.desc'), M = hero.querySelector('.meta');
    if (!info) { T.textContent = ''; K.innerHTML = ''; D.textContent = ''; M.innerHTML = ''; G4.tint(null); return; }
    T.textContent = info.heroTitle || info.title || '';
    K.innerHTML = info.kicker ? G4.icon(info.kickerIcon || 'star') + '<span>' + G4.esc(info.kicker) + '</span>' : '';
    D.textContent = info.desc || '';
    M.innerHTML = (info.pills || []).map(function (p) { return '<span class="pill ' + (p[1] || '') + '">' + (p[2] ? G4.icon(p[2]) : '') + G4.esc(p[0]) + '</span>'; }).join('');
    G4.tint(null); // Keep focus lighting neutral across apps.
  }
  function greet() {
    var g = $('#greet'); if (!g) return;
    var d = new Date();
    var ap = G4.ampm(d); // 12-hour mode: show ص/م like the status bar (empty in 24-hour mode)
    G4.setHTML(g.querySelector('.t'), G4.esc(G4.time(d)) + (ap ? '<span class="ap">' + G4.esc(ap) + '</span>' : ''));
    var mins = 0;
    G4.setText(g.querySelector('.d'), G4.dateLong(d));
    var wx = G4.data.home && G4.data.home.weather;
    var pr = G4.data.home && G4.data.home.prayer;
    var prTxt = '';
    if (pr && pr.next && G4.cfg.prayerShow !== false) {
      mins = Math.max(0, Math.round((pr.next.at - Date.now()) / 60000));
      prTxt = ' &nbsp;•&nbsp; ' + G4.esc(t('p_' + pr.next.key)) + ' ' + G4.esc(G4.time(new Date(pr.next.at))) + ' (' + G4.esc(t('in_')) + ' ' + (mins >= 60 ? G4.num(Math.floor(mins / 60)) + G4.t('hours') + ' ' : '') + G4.num(mins % 60) + G4.t('mins') + ')';
    }
    if (!g.querySelector('.wx')) { g.insertAdjacentHTML('beforeend', '<div class="wx"></div><div class="pr hidden"></div>'); }
    var wxEl = g.querySelector('.wx'), prEl = g.querySelector('.pr');
    G4.setHTML(wxEl, wx && typeof wx.temp === 'number' ? G4.icon(G4.wx(wx.code, wx.day).icon) + '<span>' + G4.num(Math.round(wx.temp)) + '° ' + G4.esc(G4.wx(wx.code, wx.day).text) + '</span>' : '');
    if (pr && pr.next && G4.cfg.prayerShow !== false) { prEl.classList.remove('hidden'); G4.setHTML(prEl, '🕌 ' + G4.esc(t('p_' + pr.next.key)) + ' ' + G4.esc(G4.time(new Date(pr.next.at))) + ' • ' + G4.esc(t('in_')) + ' ' + (mins >= 60 ? G4.num(Math.floor(mins / 60)) + G4.t('hours') + ' ' : '') + G4.num(mins % 60) + G4.t('mins')); } else prEl.classList.add('hidden');
    G4.setText(g.querySelector('.h'), G4.hijri(d));
    if (false) g.querySelector('.h').innerHTML = G4.esc(G4.hijri(d)) + prTxt + (wx && typeof wx.temp === 'number' ? ' &nbsp;•&nbsp; ' + G4.icon(G4.wx(wx.code, wx.day).icon) + ' ' + G4.num(Math.round(wx.temp)) + '° ' + G4.esc(G4.wx(wx.code, wx.day).text) + ' — ' + G4.esc(wx.city || '') : '');
  }
  G4.on('tick', function (d) { if (d.getSeconds() === 0 || !greetDone) { greet(); greetDone = true; } });
  var greetDone = false;
  G4.on('home', function () { greet(); renderInputs(); renderRecent(); markRunning(); if (rowsEl && hdmiFavSig() !== lastHdmiSig) renderFavs(); });

  function appInfo(id, extra) {
    var a = G4.data.appMap[id] || {};
    var h = G4.data.home || {};
    var pills = [];
    if (h.fg === id) pills.push([t('running'), 'ok', 'play']);
    return Object.assign({ appId: id, heroTitle: a.title || id, kicker: extra && extra.kicker, desc: tagline(id), pills: pills, colors: G4.brand(id) }, extra || {});
  }

  // ---------- rows ----------
  function makeRow(key, title, sub) {
    var row = G4.h('div', 'row');
    row.dataset.key = key;
    row.innerHTML = '<h3>' + G4.esc(title) + (sub ? ' <small>' + G4.esc(sub) + '</small>' : '') + '</h3><div class="rowview"><div class="track"></div></div>';
    row.querySelector('.track').dataset.row = key;
    return row;
  }
  // 2.2.1: the home data can arrive before the rows are built (page restarted, warm service: 1 s) — nothing to fill yet
  function track(key) { return rowsEl ? rowsEl.querySelector('.row[data-key="' + key + '"] .track') : null; }

  function favList() {
    var apps = G4.data.appMap;
    var fav = (G4.cfg.favorites || []).filter(function (id) { return (apps[id] || /^com\.webos\.app\.hdmi\d$/.test(id)) && (!G4.kidsFilter || G4.kidsFilter(id)); });
    if (!fav.length) fav = Object.keys(apps).filter(function (id) { return apps[id].visible && !apps[id].systemApp; }).slice(0, 8);
    return fav;
  }
  // an HDMI favourite shows the connected device like the devices row (CEC name + brand logo), else the port
  function hdmiDevice(id) {
    var d = ((G4.data.home && G4.data.home.inputs) || []).filter(function (x) { return x.appId === id; })[0];
    if (!d || !d.connected || !d.device) return null;
    return { name: d.device, icon: d.icon && /brandlogo/.test(d.icon) ? G4.API + '/api/inputicon?f=' + encodeURIComponent(d.icon) : null,
      game: d.kind === 'game' || /ps5|playstation|xbox|switch|nintendo/i.test(d.device) };
  }
  function hdmiFavSig() { return JSON.stringify(favList().filter(function (id) { return /^com\.webos\.app\.hdmi\d$/.test(id); }).map(hdmiDevice)); }
  var lastHdmiSig = null;
  function renderFavs() {
    lastHdmiSig = hdmiFavSig();
    var tr = track('favorites'); if (!tr) return;
    var keepFocus = document.activeElement && tr.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    tr.innerHTML = '';
    favList().forEach(function (id) {
      var dev = /^com\.webos\.app\.hdmi\d$/.test(id) ? hdmiDevice(id) : null;
      var tl = G4.appTile(id, dev ? { title: dev.name, glyph: dev.game ? 'gamepad' : 'hdmi' } : undefined);
      if (dev && dev.icon) {
        var card = tl.querySelector('.card'), gl = card.querySelector('.glyph');
        var im = new Image(); im.className = 'brandlogo'; im.decoding = 'async';
        im.onload = function () { if (gl) gl.remove(); };
        im.onerror = function () { im.remove(); };
        im.src = dev.icon; card.insertBefore(im, card.firstChild);
      }
      var ex = { kicker: t('favorites'), kickerIcon: 'star' };
      if (dev) ex.heroTitle = dev.name;
      tl._info = appInfo(id, ex);
      tr.appendChild(tl);
    });
    if (keepFocus) { var k = tr.querySelector('[data-id="' + keepFocus + '"]'); if (k) G4.focus(k, { noScroll: true }); }
    markRunning();
  }
  function markRunning() {
    var fg = G4.data.home && G4.data.home.fg;
    G4.$$('#p-home .tile[data-id]').forEach(function (e) {
      var f = e.querySelector('.flag.live');
      if (e.dataset.id === fg && !f) e.querySelector('.card').insertAdjacentHTML('beforeend', '<span class="flag live">' + G4.esc(t('running').split(' ')[0]) + '</span>');
      else if (e.dataset.id !== fg && f) f.remove();
    });
  }
  function renderInputs() {
    var tr = track('inputs'); if (!tr) return;
    var kids = !!(G4.isKids && G4.isKids());
    tr.closest('.row').classList.toggle('hidden', kids); // the service blocks inputs in a kids profile: do not offer them
    if (kids) return;
    var h = G4.data.home; if (!h || !h.inputs) return;
    var sig = JSON.stringify(h.inputs.map(function (d) { return [d.appId, d.port, d.connected, d.signal, d.cecPower, d.device, d.label, d.kind, d.icon]; })) + G4.cfg.lang;
    if (tr.dataset.sig === sig) return;
    tr.dataset.sig = sig;
    var focusedId = document.activeElement && tr.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    tr.innerHTML = '';
    var devs = h.inputs.filter(function (d) { return d.connected; });
    if (!devs.length) devs = h.inputs.slice(0, 2);
    devs.forEach(function (d) {
      var name = d.device || (d.label && !/^HDMI \d$/.test(d.label) ? d.label : '') || d.label || d.id;
      var game = d.kind === 'game' || /ps5|playstation|xbox|switch|nintendo/i.test(name);
      var sub = !d.connected ? t('notConnected') : (d.cecPower === 'On' || d.signal ? t('powerOn') : (d.cecPower === 'Off' ? t('powerOff') : t('connected')));
      var colors = game ? ['#1f3a8a', '#0a1233'] : (d.connected ? ['#2c2c34', '#101014'] : ['#18181c', '#0a0a0c']);
      var tl = G4.tile({
        id: d.appId, title: 'HDMI ' + d.port, sub2: name !== 'HDMI ' + d.port ? name : '', icon: d.icon && /brandlogo/.test(d.icon) ? G4.API + '/api/inputicon?f=' + encodeURIComponent(d.icon) : null,
        glyph: game ? 'gamepad' : 'hdmi', colors: colors, flag: '', cls: 'dev' + (game ? ' game' : '') + (d.connected ? '' : ' dim'),
        onClick: function () { G4.openApp(d.appId); },
        onLong: function () { G4.appMenu(d.appId, { title: name }); }
      });
      var cardEl = tl.querySelector('.card');
      var sub2 = cardEl.querySelector('.sub2'); if (sub2) sub2.remove();
      cardEl.insertAdjacentHTML('beforeend', '<span class="port">HDMI ' + d.port + '</span><span class="dot' + (d.cecPower === 'On' || d.signal ? ' on' : '') + '"></span>' + (name !== 'HDMI ' + d.port ? '<span class="devname">' + G4.esc(name) + '</span>' : ''));
      tl.querySelector('.name').textContent = name !== 'HDMI ' + d.port ? name : 'HDMI ' + d.port;
      tl._info = { heroTitle: name, kicker: 'HDMI ' + d.port, kickerIcon: game ? 'gamepad' : 'hdmi', desc: sub,
        pills: [[d.connected ? t('connected') : t('notConnected'), d.connected ? 'ok' : 'bad'], d.signal ? [t('signal'), 'ok'] : null, d.cecPower ? [d.cecPower === 'On' ? t('powerOn') : t('powerOff'), d.cecPower === 'On' ? 'ok' : ''] : null].filter(Boolean), colors: colors };
      tr.appendChild(tl);
    });
    if (focusedId) { var k = tr.querySelector('[data-id="' + focusedId + '"]'); if (k) G4.focus(k, { noScroll: true }); }
  }
  var QUICK = [
    ['cc', 'sliders', function () { G4.openCC(); }],
    ['screenOff', 'screenoff', function () { G4.screenOff(); }],
    ['sleepTimer', 'moon', function () { G4.sleepMenu(); }],
    ['picture', 'sun', function () { G4.pictureMenu(); }],
    ['soundOut', 'speaker', function () { G4.soundMenu(); }],
    ['phone', 'phone', function () { G4.phoneDialog(); }],
    ['boost', 'bolt', function () { G4.boost(); }],
    ['vpn', 'globe', function () { G4.openApp('com.g4dev.vpn'); }],
    ['ambientNow', 'eye', function () { setTimeout(G4.ambient, 300); }]
  ];
  var QCOL = { cc: ['#3a3a44', '#121216'], screenOff: ['#1c1c22', '#050507'], sleepTimer: ['#2b2a5a', '#0c0b22'], picture: ['#5a4a12', '#1e1803'], soundOut: ['#0e4a5a', '#03181e'],
    phone: ['#0f5132', '#03180e'], boost: ['#5a1f12', '#1e0803'], vpn: ['#0f4a46', '#031816'], ambientNow: ['#202024', '#000'] };
  function renderQuick() {
    var tr = track('quick'); if (!tr) return;
    tr.innerHTML = '';
    tr.closest('.row').classList.toggle('hidden', !!(G4.isKids && G4.isKids()));
    QUICK.forEach(function (q) {
      if (q[0] === 'vpn' && !G4.data.appMap['com.g4dev.vpn']) return;
      var tl = G4.tile({ title: t(q[0]), glyph: q[1], cls: 'qa q-' + q[0], onClick: q[2] });
      tl._info = { heroTitle: t(q[0]), kicker: t('quick'), kickerIcon: 'sliders', desc: q[0] === 'screenOff' ? t('screenOffSub') : '', colors: QCOL[q[0]], pills: [] };
      if (q[0] === 'sleepTimer' && G4.data.home && G4.data.home.sleepAt) tl._info.pills = [[G4.num(Math.round((G4.data.home.sleepAt - Date.now()) / 60000)) + ' ' + t('min'), 'acc', 'clock']];
      tr.appendChild(tl);
    });
  }
  function renderRecent() {
    var tr = track('recent'); if (!tr) return;
    var h = G4.data.home || {};
    var ids = (h.recents || G4.cfg.recents || []).filter(function (id) { return G4.data.appMap[id] && !/^com\.webos\.app\.hdmi/.test(id) && (!G4.kidsFilter || G4.kidsFilter(id)); }).slice(0, 10);
    var row = tr.closest('.row');
    row.classList.toggle('hidden', !ids.length);
    if (tr.dataset.sig === ids.join(',')) return;
    tr.dataset.sig = ids.join(',');
    tr.innerHTML = '';
    ids.forEach(function (id) { var tl = G4.appTile(id); tl._info = appInfo(id, { kicker: t('recent'), kickerIcon: 'clock' }); tr.appendChild(tl); });
  }

  function build() {
    rowsEl.innerHTML = '';
    var rows = G4.cfg.homeRows || ['favorites', 'inputs', 'quick', 'recent'];
    var titles = { favorites: t('favorites'), inputs: t('inputs'), quick: t('quick'), recent: t('recent') };
    rows.forEach(function (k) { if (titles[k]) rowsEl.appendChild(makeRow(k, titles[k])); });
    renderFavs(); renderInputs(); renderQuick(); renderRecent();
  }

  G4.on('focus', function (f) {
    if (!el || !el.contains(f)) { if (f && f.closest && f.closest('#top') && G4.current() === 'home') setHero(null); return; }
    if (f._info) setHero(f._info);
  });
  G4.on('apps', function () { if (rowsEl) { renderFavs(); renderQuick(); renderRecent(); } });
  G4.on('config', function () { if (rowsEl) build(); greet(); });
  G4.on('live', function (e) { if (G4.data.home && e.fg !== undefined && e.fg !== G4.data.home.fg) { G4.data.home.fg = e.fg; markRunning(); } });
  G4.homeRebuild = function () { build(); };

  G4.pages.home = {
    init: function () {
      el = $('#p-home');
      el.innerHTML = '<div class="scroller" data-snap="row" data-line="600"><div id="hero"><div id="greet"><div class="t"></div><div class="d"></div><div class="h"></div></div><div class="kicker"></div><div class="title"></div><div class="desc"></div><div class="meta"></div></div><div class="rows"></div></div>';
      hero = el.querySelector('#hero');
      rowsEl = el.querySelector('.rows');
      build(); greet();
    },
    show: function () { greet(); },
    first: function () {
      var tr = track('favorites') || el.querySelector('.track');
      if (!tr) return null;
      return tr._last && document.contains(tr._last) ? tr._last : tr.querySelector('.tile');
    },
    hints: function () { return [['OK', t('open')], ['OK ⏱', G4.t('pressOk').split('•')[1] || ''], ['CH ▲▼', t('settings') + ' / ' + t('apps')]]; }
  };
})();
