/* G4 Home shell: tabs, wallpaper, status bar, ambient mode, relaunch, live data */
(function () {
  'use strict';
  var $ = G4.$, t = G4.t;
  G4.data = { apps: [], appMap: {}, home: null };
  G4.pages = {};
  var TABS = [['home', 'home'], ['apps', 'apps'], ['media', 'film'], ['store', 'bag'], ['settings', 'gear']];
  var current = 'home';

  // ---------- apps cache ----------
  // Keep rows when the list is unchanged. Explicit refreshes retry icons after service startup.
  var appsSig = null;
  G4.loadApps = function (refresh) {
    return G4.api('/api/apps' + (refresh ? '?refresh=1' : '')).then(function (r) {
      if (r && r.apps) {
        var sig = JSON.stringify(r.apps);
        var changed = sig !== appsSig;
        appsSig = sig;
        G4.data.apps = r.apps; G4.data.appMap = {};
        r.apps.forEach(function (a) { G4.data.appMap[a.id] = a; });
        if (changed) { try { localStorage.setItem('g4.apps', sig); } catch (e) {} }
        if (changed || refresh) { G4.data.appsEmitAt = Date.now(); G4.emit('apps'); }
      }
      return G4.data.apps;
    });
  };
  try { var ca = JSON.parse(localStorage.getItem('g4.apps') || '[]'); G4.data.apps = ca; ca.forEach(function (a) { G4.data.appMap[a.id] = a; }); } catch (e) {}

  // brand colors for tiles (iconColor is often white on LG apps; pick something richer)
  var BRAND = { netflix: ['#e50914', '#5a0306'], 'youtube.leanback.v4': ['#ff2a2a', '#5c0000'], amazon: ['#1a98ff', '#062c5c'], 'com.apple.appletv': ['#3a3a3c', '#0c0c0e'],
    'cdp-30': ['#e5a00d', '#3d2a00'], 'app.vitranslator.tv': ['#6a3df5', '#1c0f45'], 'com.couchsubs.tv': ['#ff6a3d', '#4a1505'], 'com.webos.app.browser': ['#2b7bff', '#0a2352'],
    'org.webosbrew.hbchannel': ['#7a5cff', '#1d1147'], 'com.g4dev.vpn': ['#14b8a6', '#063b36'], 'net.mbc.shahid-lgapp': ['#22c55e', '#06341a'], 'com.intigral.webtv': ['#7c3aed', '#24084f'],
    'app.hotiptv': ['#f97316', '#4a1b02'], 'com.blacknut.app': ['#eb2553', '#4a0617'], 'com.webos.app.hdmi1': ['#2c2c34', '#0e0e12'], 'amazon.alexa.view': ['#00caff', '#003a4d'],
    'com.palm.app.settings': ['#5a5a66', '#1b1b22'], 'com.webos.app.livetv': ['#3a7bd5', '#0b2444'], 'spotify-beehive': ['#1db954', '#063d1a'], 'com.disney.disneyplus-prod': ['#113ccf', '#04104a'],
    'io.strem.tv': ['#7b5bf5', '#1d1147'], 'org.webosbrew.youtube.adfree': ['#ff2a2a', '#3a0000'], 'org.jellyfin.webos': ['#aa5cc3', '#22103a'], 'com.webos.app.mediadiscovery': ['#f59e0b', '#4a2c00'], 'com.webos.app.totalmusic': ['#ec4899', '#4a0a29'] };
  function shade(hex, f) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return null;
    var n = parseInt(m[1], 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgb(' + Math.round(r * f) + ',' + Math.round(g * f) + ',' + Math.round(b * f) + ')';
  }
  G4.brand = function (id) {
    if (BRAND[id]) return BRAND[id];
    var a = G4.data.appMap[id];
    var c = a && a.iconColor;
    if (c && !/^#(fff|ffffff|000|000000)$/i.test(c)) return [c, shade(c, 0.32) || '#111'];
    var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
    return ['hsl(' + h + ',45%,36%)', 'hsl(' + h + ',50%,12%)'];
  };
  G4.title = function (id) { var a = G4.data.appMap[id]; return a ? a.title : id; };

  // ---------- app icon shape (2.1) ----------
  // LG's 192 px store icons are full-bleed tile art (opaque edges) and are shown edge to edge; system icons are a
  // white glyph on transparency and sit on one neutral surface. The shape is measured once per app and cached.
  var ICO = {}, icoSave = null;
  try { ICO = JSON.parse(localStorage.getItem('g4.ico2') || '{}'); } catch (e) {}
  function icoProbe(im) {
    try {
      var c = document.createElement('canvas'); c.width = c.height = 32;
      var g = c.getContext('2d'); g.drawImage(im, 0, 0, 32, 32);
      var d = g.getImageData(0, 0, 32, 32).data;
      var pts = [[16, 1], [16, 30], [1, 16], [30, 16]], r = 0, gg = 0, b = 0, op = 0;
      pts.forEach(function (p) { var i = (p[1] * 32 + p[0]) * 4; if (d[i + 3] > 200) op++; r += d[i]; gg += d[i + 1]; b += d[i + 2]; });
      return op === 4 ? 'f:rgb(' + Math.round(r / 4) + ',' + Math.round(gg / 4) + ',' + Math.round(b / 4) + ')' : 'g';
    } catch (e) { return null; }
  }
  function icoApply(card, k) {
    card.classList.remove('ico-full', 'ico-glyph');
    if (k && k.charAt(0) === 'f') { card.classList.add('ico-full'); card.style.backgroundColor = k.slice(2); }
    else { card.classList.add('ico-glyph'); card.style.backgroundColor = ''; }
  }

  // ---------- tile factory ----------
  G4.tile = function (o) {
    // o: {id, title, sub, icon (url), glyph, colors, flag, onClick, onLong, small, appIcon}
    var el = G4.h('div', 'tile' + (o.cls ? ' ' + o.cls : ''));
    var card = G4.h('div', 'card');
    if (o.colors) { card.style.setProperty('--c1', o.colors[0]); card.style.setProperty('--c2', o.colors[1]); }
    if (o.icon) {
      var im = new Image();
      if (o.appIcon) {
        var key = o.id || o.icon;
        im.className = 'ico'; im.crossOrigin = 'anonymous'; im.decoding = 'async';
        if (ICO[key]) icoApply(card, ICO[key]);
        im.onload = function () {
          var k = ICO[key] || icoProbe(im);
          if (k && !ICO[key]) { ICO[key] = k; clearTimeout(icoSave); icoSave = setTimeout(function () { try { localStorage.setItem('g4.ico2', JSON.stringify(ICO)); } catch (e) {} }, 2000); }
          icoApply(card, k || 'g'); card.classList.add('ready');
        };
      }
      im.onerror = function () { im.remove(); card.classList.remove('ico-full'); card.classList.add('ico-glyph', 'ready'); card.style.backgroundColor = ''; card.insertAdjacentHTML('afterbegin', '<span class="glyph">' + G4.icon(o.glyph || 'apps') + '</span>'); };
      im.src = o.icon;
      card.appendChild(im);
    }
    else card.innerHTML = '<span class="glyph">' + G4.icon(o.glyph || 'apps') + '</span>';
    card.insertAdjacentHTML('beforeend', '<div class="gloss"></div>' + (o.flag ? '<span class="flag' + (o.flagCls ? ' ' + o.flagCls : '') + '">' + G4.esc(o.flag) + '</span>' : '') + (o.sub2 ? '<span class="sub2">' + G4.esc(o.sub2) + '</span>' : ''));
    el.appendChild(card);
    el.insertAdjacentHTML('beforeend', '<div class="name">' + G4.esc(o.title || '') + '</div>');
    G4.f(el, o.onClick, o.onLong);
    el._info = o;
    if (o.id) el.dataset.id = o.id;
    return el;
  };
  G4.appTile = function (id, extra) {
    extra = extra || {};
    var a = G4.data.appMap[id];
    var isHdmi = /^com\.webos\.app\.hdmi\d$/.test(id);
    var t = G4.tile(Object.assign({
      id: id, title: a ? a.title : id, icon: isHdmi ? null : G4.img(id, 'large'), glyph: isHdmi ? 'hdmi' : 'apps', appIcon: !isHdmi,
      onClick: function () { G4.openApp(id); }, onLong: function () { G4.appMenu(id); }
    }, extra));
    t.classList.add('app');
    if (isHdmi) t.querySelector('.card').classList.add('ico-glyph', 'ready');
    return t;
  };
  G4.openApp = function (id, params) {
    if (id === 'com.webos.app.home') { G4.toast(G4.t('launching'), 'play'); G4.api('/api/lghome', {}); return; }
    G4.launch(id, params);
  };

  // ---------- tabs / routing ----------
  function buildTabs() {
    var tabs = $('#tabs'); tabs.innerHTML = '';
    TABS.forEach(function (tb) {
      if (G4.isKids && G4.isKids() && (tb[0] === 'store' || tb[0] === 'settings')) return;
      var el = G4.h('div', 'tab', '<span>' + t(tb[0]) + '</span>');
      el.dataset.tab = tb[0];
      G4.f(el, function () { G4.show(tb[0], true); });
      tabs.appendChild(el);
    });
    tabs.dataset.row = 'tabs';
    updateTabs();
  }
  function updateTabs() { G4.$$('#tabs .tab').forEach(function (e) { e.classList.toggle('on', e.dataset.tab === current); }); }
  G4.setBadge = function (tab, n) {
    var el = G4.$('#tabs .tab[data-tab="' + tab + '"]'); if (!el) return;
    var b = el.querySelector('.badge');
    if (n > 0) { if (!b) { b = G4.h('span', 'badge'); el.appendChild(b); } b.textContent = G4.num(n); } else if (b) b.remove();
  };
  G4.show = function (name, focusContent) {
    if (!G4.pages[name]) return;
    var prev = current;
    current = name;
    G4.$$('.page').forEach(function (p) { p.classList.toggle('on', p.id === 'p-' + name); });
    TABS.forEach(function (x) { document.body.classList.toggle('pg-' + x[0], x[0] === name); });
    var psc = G4.$('#p-' + name + ' .scroller'); document.body.classList.toggle('scrolled', !!(psc && psc.scrollTop > (name === 'home' ? 260 : 40)));
    updateTabs();
    if (G4.pages[name].show) G4.pages[name].show(prev !== name);
    if (focusContent) setTimeout(function () { var f = G4.pages[name].first && G4.pages[name].first(); if (f) G4.focus(f); }, 60);
    G4.hints();
  };
  G4.current = function () { return current; };
  G4.defaultFocus = function () { var p = G4.pages[current]; return p && p.first && p.first(); };

  // tabs <-> content edges
  G4.on('edge', function (dir) {
    var a = document.activeElement;
    if (G4.overlays.length) return;
    if (dir === 'up' && a && !a.closest('#top')) { var tb = G4.$('#tabs .tab[data-tab="' + current + '"]'); if (tb) G4.focus(tb); }
    else if (dir === 'down' && a && a.closest('#top')) { var f = G4.defaultFocus(); if (f) G4.focus(f); }
  });
  G4.on('focus', function (el) {
    // moving along the tab bar switches pages (tvOS behaviour)
    if (el.classList.contains('tab') && el.dataset.tab !== current) G4.show(el.dataset.tab);
    if (el.closest('#top')) { var sc = G4.$('#p-' + current + ' .scroller'); if (sc && sc.scrollTop) sc.scrollTop = 0; }
  });
  document.addEventListener('scroll', function (e) {
    var sc = e.target;
    if (!sc.classList || !sc.classList.contains('scroller') || !sc.closest('.page.on')) return;
    document.body.classList.toggle('scrolled', sc.scrollTop > (sc.closest('#p-home') ? 260 : 40));
  }, true);
  G4.on('back', function () {
    var a = document.activeElement;
    if (G4.pages[current].back && G4.pages[current].back() === true) return;
    if (current !== 'home') { G4.show('home'); var f = G4.$('#tabs .tab[data-tab="home"]'); G4.focus(f); return; }
    if (a && !a.closest('#top')) { G4.focus(G4.$('#tabs .tab[data-tab="home"]')); var sc = G4.$('#p-home .scroller'); if (sc) sc.scrollTop = 0; }
  });
  // channel up/down = previous / next tab; color keys = user shortcuts
  G4.on('key', function (k, e) {
    var idx = TABS.map(function (x) { return x[0]; }).indexOf(current);
    if (k === G4.KEY.CHUP || k === G4.KEY.CHDOWN) {
      var n = (idx + (k === G4.KEY.CHDOWN ? 1 : -1) + TABS.length) % TABS.length;
      G4.show(TABS[n][0], true); e.preventDefault(); return;
    }
    var color = { 403: 'red', 404: 'green', 405: 'yellow', 406: 'blue' }[k];
    if (color && !G4.overlays.length) { e.preventDefault(); G4.shortcut((G4.cfg.shortcuts || {})[color]); }
  });
  G4.shortcut = function (act) {
    if (!act || act === 'none') return;
    if (act === 'cc') return G4.openCC();
    if (G4.pages[act]) return G4.show(act, true);
    if (act === 'screenOff') return G4.api('/api/power', { action: 'screenOff' });
    if (act === 'boost') return G4.boost();
  };

  // ---------- hints ----------
  G4.hints = function (custom) {
    var h = $('#hints');
    var items = custom || (G4.pages[current] && G4.pages[current].hints ? G4.pages[current].hints() : null) || [['OK', t('open')], ['⏎', t('pressOk')]];
    h.innerHTML = items.map(function (x) { return '<span><kbd' + (x[2] ? ' class="' + x[2] + '"' : '') + '>' + G4.esc(x[0]) + '</kbd>' + G4.esc(x[1]) + '</span>'; }).join('');
  };

  // ---------- status bar ----------
  function tickClock() {
    var d = new Date();
    G4.setText($('#status .clock'), G4.time(d) + (G4.cfg.clock24 ? '' : ' ' + G4.ampm(d)));
    G4.emit('tick', d);
  }
  G4.renderStatus = function () {
    var h = G4.data.home;
    var wx = h && h.weather;
    var w = $('#status .wx');
    if (wx && typeof wx.temp === 'number') { var x = G4.wx(wx.code, wx.day); G4.setHTML(w, G4.icon(x.icon) + '<span>' + G4.num(Math.round(wx.temp)) + '°</span>'); }
    else G4.setHTML(w, '');
    G4.setHTML($('#status .net'), G4.icon('ethernet'));
  };
  G4.on('svc', function (ok) {
    var d = $('#brand .dot'); if (d) d.classList.toggle('off', !ok);
    if (!ok) { if (!G4.diag.bootGrace()) G4.toast(t('serviceDown'), 'refresh'); pollService(); return; }
    // the service is back (usually: it started after this page at boot): reload what failed, keep the remote focus
    var a = document.activeElement, keepId = a && a.dataset ? a.dataset.id : null, keepTab = a && a.dataset ? a.dataset.tab : null;
    G4.loadConfig().then(function () {
      G4.emit('config');
      if (document.activeElement && document.activeElement !== document.body) return;
      var back = (keepId && /^[\w.-]+$/.test(keepId) && G4.$('#p-' + G4.current() + ' [data-id="' + keepId + '"]')) || (keepTab && G4.$('#tabs .tab[data-tab="' + keepTab + '"]'));
      G4.focus(back || G4.defaultFocus(), { noScroll: !!back });
    });
    G4.loadApps(true).catch(function () {});
    G4.refreshHome();
  });
  var polling = false;
  function pollService() {
    if (polling) return; polling = true;
    var n = 0;
    (function ping() {
      G4.api('/api/ping', null, { noRetry: true, timeout: 3000 }).then(function () { polling = false; }).catch(function () { if (++n < 150) setTimeout(ping, 2000); else polling = false; });
    })();
  }

  // ---------- wallpaper ----------
  G4.applyLook = function () {
    var c = G4.cfg;
    document.documentElement.lang = c.lang;
    document.documentElement.dir = c.lang === 'ar' ? 'rtl' : 'ltr';
    document.body.classList.remove('acc-blue', 'acc-green', 'acc-purple', 'acc-red', 'acc-white');
    if (c.accent && c.accent !== 'gold') document.body.classList.add('acc-' + c.accent);
    document.body.classList.toggle('nomotion', c.motion === false);
    if (G4.applyWallpaper) return G4.applyWallpaper();
    var wall = $('#wall');
    wall.className = 'w-' + (c.wallpaper || 'aurora');
    var photo = wall.querySelector('.photo');
    if (c.wallpaper === 'daily') photo.style.backgroundImage = 'url(' + G4.API + '/api/wallpaper/daily?d=' + new Date().toISOString().slice(0, 10) + ')';
    else if (c.wallpaper === 'photo' && c.wallPhoto) photo.style.backgroundImage = 'url("' + G4.rawUrl(c.wallPhoto) + '")';
    else photo.style.backgroundImage = '';
    if (c.wallpaper === 'photo' && !c.wallPhoto) wall.className = 'w-aurora';
  };
  // ambient tint follows the focused tile's brand color
  G4.tint = function (color, id) {
    if (G4.appLight) return G4.appLight(id, color ? [color] : null);
    var el = $('#wall .tint');
    el.style.background = color ? 'radial-gradient(70% 70% at 70% 15%, ' + color + ' 0%, transparent 65%)' : 'none';
    el.style.opacity = color ? '.55' : '0';
  };

  // ---------- ambient (OLED care) ----------
  var idleAt = Date.now(), ambOn = false;
  G4.on('activity', function () {
    idleAt = Date.now();
    if (document.body.classList.contains('idle')) document.body.classList.remove('idle');
    if (ambOn) { ambOn = false; $('#ambient').classList.remove('on'); document.body.classList.remove('amb'); }
  });
  setInterval(function () { if (Date.now() - idleAt > 120000 && !document.body.classList.contains('idle')) document.body.classList.add('idle'); }, 20000);
  // LG's own screensaver (or screen off) covers the page: G4's ambient mode would only burn CPU underneath it
  function lgCovers() { return /Saver|Screen Off/i.test(G4.data.power || ''); }
  function stopAmbient() { ambOn = false; $('#ambient').classList.remove('on'); document.body.classList.remove('amb'); }
  G4.on('live', function (e) {
    if (!e || e.power === undefined) return;
    var was = lgCovers();
    G4.data.power = e.power;
    if (ambOn && lgCovers()) stopAmbient();
    // the key that ends LG's screensaver never reaches this page: count the wake-up as activity, or G4's own ambient
    // clock would cover the home screen a few seconds later
    else if (was && !lgCovers()) G4.emit('activity');
  });
  G4.ambient = function () {
    ambOn = true;
    if (G4.ambientPhoto) G4.ambientPhoto(); else $('#ambient').classList.remove('photos');
    $('#ambient').classList.add('on'); document.body.classList.add('amb');
    moveAmbient();
  };
  function moveAmbient() {
    // transform, not top/left: a 6 s top/left transition re-ran layout on every frame
    var b = $('#ambient .box');
    b.style.transform = 'translate3d(' + Math.round(120 + Math.random() * 1100) + 'px,' + Math.round(90 + Math.random() * 600) + 'px,0)';
  }
  setInterval(function () {
    var m = G4.cfg.ambientMinutes;
    if (!ambOn && m > 0 && !G4.overlays.length && !$('#player').classList.contains('on') && document.visibilityState === 'visible' && !lgCovers() && Date.now() - idleAt > m * 60000) G4.ambient();
    if (ambOn && lgCovers()) stopAmbient();
    if (ambOn) {
      moveAmbient();
      if (G4.ambientPhoto) G4.ambientPhoto();
      var d = new Date();
      $('#ambient .t').textContent = G4.time(d) + (G4.ampm(d) ? ' ' + G4.ampm(d) : '');
      $('#ambient .d').textContent = G4.dateLong(d) + ' • ' + G4.hijri(d);
      var wx = G4.data.home && G4.data.home.weather;
      $('#ambient .w').innerHTML = wx ? G4.icon(G4.wx(wx.code, wx.day).icon) + ' ' + G4.num(Math.round(wx.temp)) + '° ' + G4.esc(wx.city || '') : '';
    }
  }, 30000);

  // ---------- live data ----------
  G4.refreshHome = function () {
    return G4.api('/api/home').then(function (h) {
      if (!h || !h.returnValue) return;
      G4.data.home = h;
      G4.renderStatus();
      G4.emit('home', h);
    }).catch(function () {});
  };
  function startEvents() {
    if (!window.EventSource) return;
    var es = new EventSource(G4.API + '/api/events');
    es.onmessage = function (m) { try { var e = JSON.parse(m.data); G4.emit('live', e); } catch (x) {} };
    es.onerror = function () { es.close(); setTimeout(startEvents, 5000); };
  }

  // ---------- relaunch (Home key while running) ----------
  function handleParams(p) {
    p = p || {};
    if (p.action === 'play' && p.path && G4.play) { G4.play({ path: p.path, title: p.title || p.path.split('/').pop(), kind: /\.(mp3|m4a|flac|wav|ogg|aac|opus)$/i.test(p.path) ? 'audio' : 'video' }); return true; }
    if (p.action === 'view' && p.path && G4.viewImages) { G4.viewImages([{ path: p.path, name: p.path.split('/').pop() }], { path: p.path }); return true; }
    if (p.action === 'play' && p.url && G4.play) { G4.play({ url: p.url, title: p.title || p.url.split('/').pop(), kind: /\.(mp3|m4a|flac|wav|ogg|aac)(\?|$)/i.test(p.url) ? 'audio' : 'video' }); return true; }
    if (p.page && G4.pages[p.page]) { G4.show(p.page, true); return true; }
    return false;
  }
  // A window created while the TV was powering off can never be activated, so Home
  // showed a black screen. If a relaunch does not bring us forward, the service restarts this window.
  // the user opened LG Home within 3 s: WAM froze this page with the check pending, and when the user
  // came back to G4 later the stale check fired at once, before the new relaunch had activated the window -> the service
  // restarted a window that was coming to the front (TV: fired 9 s late). A check whose page was hidden or frozen after the
  // relaunch is dropped (the relaunch that showed the page again armed its own) — not one that is only late because the
  // page was busy; the request carries the relaunch time, so the service also leaves alone an app or an LG Home the user
  // opened after it.
  var awayAt = 0;
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') awayAt = Date.now(); });
  document.addEventListener('freeze', function () { awayAt = Date.now(); });
  function checkActivated() {
    var s = window.webOSSystem;
    if (!s || typeof s.isActivated !== 'boolean') return;
    var since = Date.now();
    clearTimeout(checkActivated.t);
    checkActivated.t = setTimeout(function () {
      if (awayAt >= since || Date.now() - since > 15000) return; // hidden/frozen meanwhile: stale
      if (s.isActivated || document.hasFocus()) return;
      G4.api('/api/home/recover', { reason: 'relaunch not activated', since: since }).catch(function () {});
    }, 3000);
  }
  document.addEventListener('webOSRelaunch', function (e) {
    G4.activate(); // handlesRelaunch:true => we must bring our window forward ourselves
    checkActivated();
    G4.emit('activity');
    var p = (e && e.detail) || G4.launchParams();
    if (handleParams(p)) return;
    // Home pressed: return to the top of the home screen (Apple TV behaviour)
    while (G4.overlays.length) G4.closeOverlay();
    if (G4.$('#player').classList.contains('on') && G4.stopPlayer) G4.stopPlayer();
    G4.show('home');
    var sc = G4.$('#p-home .scroller'); if (sc) sc.scrollTop = 0;
    setTimeout(function () { var f = G4.pages.home.first(); if (f) G4.focus(f); }, 50);
    G4.refreshHome();
  });
  document.addEventListener('visibilitychange', function () {
    var vis = document.visibilityState === 'visible';
    document.body.classList.toggle('paused', !vis);
    if (vis) { G4.emit('activity'); G4.refreshHome(); G4.loadApps().catch(function () {}); }
  });

  // ---------- boot ----------
  G4.boot = function () {
    G4.applyLook();
    buildTabs();
    $('#brand').innerHTML = '<span class="dot"></span><b>G4</b>';
    G4.f($('#ccBtn'), function () { if (G4.isKids && G4.isKids()) return G4.whoIsWatching(); G4.openCC(); });
    G4.f($('#avatar'), function () { G4.whoIsWatching(); });
    $('#ccBtn').innerHTML = G4.icon('sliders');
    $('#top').dataset.row = 'top';
    Object.keys(G4.pages).forEach(function (k) { if (G4.pages[k].init) G4.pages[k].init(); });
    tickClock(); setInterval(tickClock, 1000);
    G4.show('home');
    var lp = G4.launchParams();
    // dev/review: index.html#page=media&shot=picker opens a section directly (used for screenshots)
    var hm = location.hash.match(/page=(\w+)/); if (hm && !lp.page) lp = { page: hm[1] };
    setTimeout(function () { if (!handleParams(lp)) { var f = G4.pages.home.first(); if (f) G4.focus(f); } $('#boot').classList.add('gone'); }, 120);
    Promise.all([G4.loadConfig(), G4.loadApps().catch(function () {})]).then(function () {
      return G4.loadFamily ? G4.loadFamily() : null;
    }).then(function () {
      G4.emit('config'); G4.emit('apps');
      var f = G4.pages.home.first(); if (f && (!document.activeElement || document.activeElement === document.body)) G4.focus(f);
    });
    G4.refreshHome();
    setInterval(function () { if (document.visibilityState === 'visible') G4.refreshHome(); }, 30000);
    startEvents();
  };
  G4.on('config', function () { G4.applyLook(); buildTabs(); });
})();
