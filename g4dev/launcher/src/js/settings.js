/* Settings: two-pane (categories / options). Technical tools live in "System (advanced)". */
(function () {
  'use strict';
  var $ = G4.$, t = G4.t, el, nav, panel, sel = 'general', statT = null;
  var CATS = [['general', 'globe'], ['family', 'home'], ['automation', 'clock'], ['appearance', 'palette'], ['homeScreen', 'apps'], ['pictureSound', 'sun'], ['remote', 'remote'], ['advanced', 'sliders'], ['about', 'info']];
  var ADV = [['performance', 'bolt'], ['privacy', 'shield'], ['system', 'chart']];
  var CITIES = [['الرياض', 'Riyadh', 24.71, 46.67], ['جدة', 'Jeddah', 21.54, 39.17], ['مكة المكرمة', 'Makkah', 21.42, 39.83], ['المدينة المنورة', 'Madinah', 24.47, 39.61], ['الدمام', 'Dammam', 26.42, 50.09],
    ['الخبر', 'Khobar', 26.28, 50.21], ['أبها', 'Abha', 18.22, 42.51], ['تبوك', 'Tabuk', 28.38, 36.57], ['القصيم (بريدة)', 'Buraydah', 26.33, 43.97], ['حائل', 'Hail', 27.52, 41.69], ['الطائف', 'Taif', 21.27, 40.42],
    ['جازان', 'Jazan', 16.89, 42.55], ['نجران', 'Najran', 17.49, 44.13], ['الأحساء', 'Al-Ahsa', 25.38, 49.59], ['دبي', 'Dubai', 25.2, 55.27], ['الكويت', 'Kuwait', 29.38, 47.99], ['الدوحة', 'Doha', 25.29, 51.53],
    ['المنامة', 'Manama', 26.23, 50.59], ['مسقط', 'Muscat', 23.59, 58.41], ['القاهرة', 'Cairo', 30.04, 31.24], ['عمّان', 'Amman', 31.95, 35.93]];

  function li(icon, title, sub, val, onClick, onArrow) {
    var e = G4.h('div', 'li', '<span class="ic">' + G4.icon(icon) + '</span><span class="tx"><b>' + G4.esc(title) + '</b>' + (sub ? '<small>' + G4.esc(sub) + '</small>' : '') + '</span><span class="val">' + (val || '') + '</span>');
    G4.f(e, onClick);
    if (onArrow) e._onArrow = onArrow;
    return e;
  }
  function sw(on) { return '<span class="sw' + (on ? ' on' : '') + '"></span>'; }
  function h4(txt) { return G4.h('h4', '', G4.esc(txt)); }
  function list() { var l = G4.h('div', 'list'); panel.appendChild(l); return l; }
  function choose(title, opts, cur, apply) {
    G4.menu(title, opts.map(function (o) { return { label: o[1], icon: o[2] || 'check', on: o[0] === cur, run: function () { apply(o[0]); } }; }));
  }
  function set(patch, rebuild) { G4.save(patch); if (rebuild) G4.emit('config'); renderPanel(true); }

  var P = {};
  P.general = function () {
    var l = list();
    l.appendChild(li('globe', t('language'), '', G4.cfg.lang === 'ar' ? 'العربية' : 'English', function () { choose(t('language'), [['ar', 'العربية'], ['en', 'English']], G4.cfg.lang, function (v) { set({ lang: v }, true); }); }));
    l.appendChild(li('list', t('numerals'), '', G4.cfg.numerals === 'latn' ? t('numLatn') : t('numArab'), function () { choose(t('numerals'), [['arab', t('numArab')], ['latn', t('numLatn')]], G4.cfg.numerals, function (v) { set({ numerals: v }, true); }); }));
    l.appendChild(li('clock', t('clock24'), '', sw(G4.cfg.clock24), function () { set({ clock24: !G4.cfg.clock24 }, true); }));
    l.appendChild(li('w_sun', t('city'), '', G4.esc(G4.cfg.city || ''), function () {
      choose(t('city'), CITIES.map(function (c) { return [c[0], G4.cfg.lang === 'ar' ? c[0] : c[1], 'globe']; }), G4.cfg.city, function (v) {
        var c = CITIES.filter(function (x) { return x[0] === v; })[0];
        set({ city: c[0], lat: c[2], lon: c[3] });
        setTimeout(G4.refreshHome, 600);
      });
    }));
  };
  P.automation = function () {
    var A = null;
    panel.appendChild(h4(t('profiles')));
    panel.appendChild(G4.h('p', 'note', G4.esc(t('profilesNote'))));
    var lp = list();
    var STY = ['standard', 'cinema', 'filmmaker', 'vivid', 'game', 'sports', 'expert', 'eco'];
    var SND = ['aiSoundPlus', 'standard', 'movie', 'news', 'sports', 'music', 'game'];
    panel.appendChild(h4(t('prayer')));
    var lpr = list();
    panel.appendChild(h4(t('schedule')));
    var ls = list();
    panel.appendChild(h4(t('adaptive')));
    panel.appendChild(G4.h('p', 'note', G4.esc(t('adaptiveNote'))));
    var la = list();
    function save(patch) { return G4.api('/api/auto', patch).then(function (r) { A = r.auto; renderPanel(true); }); }
    function pick(id, st) {
      if (!st) { var p0 = Object.assign({}, A.profiles); delete p0[id]; return save({ profiles: p0 }); }
      var pf = A.profiles[id] || {};
      G4.menu(G4.title(id) + ' — ' + t('soundMode'), [{ label: t('keepSound'), icon: 'speaker', on: !pf.sound, run: function () { var p1 = Object.assign({}, A.profiles); p1[id] = { picture: st }; save({ profiles: p1 }); } }].concat(SND.map(function (sm) {
        return { label: G4.smodeLabel(sm), icon: 'music', on: pf.sound === sm, run: function () { var p2 = Object.assign({}, A.profiles); p2[id] = { picture: st, sound: sm }; save({ profiles: p2 }); } };
      })));
    }
    Promise.all([G4.api('/api/auto'), G4.api('/api/prayers'), G4.api('/api/usage')]).then(function (rs) {
      if (sel !== 'automation') return;
      A = rs[0].auto; var PR = rs[1], use = rs[2].usage || [];
      var ids = [];
      (G4.cfg.favorites || []).concat(use.map(function (u) { return u.id; })).forEach(function (id) { if (ids.indexOf(id) < 0 && G4.data.appMap[id] && !/hdmi|com\.g4dev\.home/.test(id)) ids.push(id); });
      G4.data.apps.filter(function (a) { return a.visible && !a.systemApp; }).forEach(function (a) { if (ids.indexOf(a.id) < 0) ids.push(a.id); });
      ids.slice(0, 14).forEach(function (id) {
        var pf = A.profiles[id] || {};
        var val = pf.picture || pf.sound ? [pf.picture ? t('s_' + pf.picture) : '', pf.sound ? G4.smodeLabel(pf.sound) : ''].filter(Boolean).join(' • ') : t('profileOff');
        lp.appendChild(li('film', G4.title(id), '', G4.esc(val), function () {
          G4.menu(G4.title(id) + ' — ' + t('picture'), [{ label: t('profileOff'), icon: 'x', on: !pf.picture, run: function () { pick(id, null); } }].concat(STY.map(function (st) {
            return { label: t('s_' + st), icon: 'sun', on: pf.picture === st, run: function () { pick(id, st); } };
          })));
        }));
      });
      lpr.appendChild(li('clock', t('prayerOn'), PR.city + ' • ' + PR.method, sw(G4.cfg.prayerShow !== false), function () { G4.save({ prayerShow: G4.cfg.prayerShow === false }); renderPanel(true); G4.emit('home', G4.data.home); }));
      lpr.appendChild(li('info', t('prayerRemind'), '', sw(A.prayer.remind), function () { save({ prayer: { remind: !A.prayer.remind } }); }));
      lpr.appendChild(li('speaker', t('prayerDuck'), '', sw(A.prayer.duckVolume), function () { save({ prayer: { duckVolume: !A.prayer.duckVolume } }); }));
      var times = G4.h('div', 'kv'); times.style.marginTop = '14px';
      ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].forEach(function (k) {
        var nx = PR.next && PR.next.key === k;
        times.insertAdjacentHTML('beforeend', '<div class="stat"' + (nx ? ' style="background:rgba(var(--accent-rgb),.18)"' : '') + '><div class="v" style="font-size:38px">' + G4.esc(G4.time(new Date(PR.today[k]))) + '</div><div class="k">' + G4.esc(t('p_' + k)) + (nx ? ' • ' + G4.esc(t('prayerNext')) : '') + '</div></div>');
      });
      lpr.appendChild(times);
      var offs = ['', '22:00', '22:30', '23:00', '23:30', '00:00', '00:30', '01:00', '01:30', '02:00', '03:00'];
      ls.appendChild(li('power', t('autoOff'), '', A.schedule.offAt ? G4.esc(A.schedule.offAt) : t('off'), function () {
        G4.menu(t('autoOff'), offs.map(function (o) { return { label: o || t('off'), icon: o ? 'clock' : 'x', on: (A.schedule.offAt || '') === o, run: function () { save({ schedule: { offAt: o } }); } }; }));
      }));
      var nc = A.schedule.nightCap;
      ls.appendChild(li('moon', t('nightCap'), '', nc.enabled ? G4.num(nc.max) : t('off'), function () {
        G4.menu(t('nightCap'), [0, 8, 10, 12, 15, 20].map(function (m) { return { label: m ? G4.num(m) : t('off'), icon: m ? 'speaker' : 'x', on: m ? nc.enabled && nc.max === m : !nc.enabled, run: function () { save({ schedule: { nightCap: m ? { enabled: true, max: m } : { enabled: false } } }); } }; }));
      }));
      la.appendChild(li('bolt', t('adaptive'), '', sw(A.adaptivePreload), function () { save({ adaptivePreload: !A.adaptivePreload }); }));
      if (use.length) {
        var u = G4.h('div', 'mono'); u.style.marginTop = '10px';
        u.innerHTML = use.slice(0, 8).map(function (x) { return '<div>' + G4.esc(G4.title(x.id)) + ' — ' + G4.num(x.count) + ' ' + G4.esc(t('times')) + '</div>'; }).join('');
        la.appendChild(u);
      }
    });
  };
  P.advanced = function () {
    panel.appendChild(G4.h('p', 'note', G4.esc(t('advancedNote'))));
    var l = list();
    ADV.forEach(function (a) { l.appendChild(li(a[1], t(a[0]), '', '›', function () { sel = a[0]; renderPanel(); setTimeout(function () { var f = G4.focusables(panel)[0]; if (f) G4.focus(f); }, 60); })); });
  };
  P.family = function () { G4.settingsExtra.family(panel, h4, list, li, sw, function () { renderPanel(true); }); };
  P.appearance = function () {
    var l = list();
    var W = ['aurora', 'daily', 'black', 'gold', 'ocean', 'emerald', 'sunset', 'photo'];
    l.appendChild(li('image', t('wallpaper'), t('wp_pickNote'), '›', function () { G4.wallpaperPicker(); }));
    if (false) l.appendChild(li('image', t('wallpaper'), '', '', function () {
      choose(t('wallpaper'), W.map(function (w) { return [w, t('w_' + w), 'image']; }), G4.cfg.wallpaper, function (v) {
        if (v === 'photo' && !G4.cfg.wallPhoto) { G4.toast(t('w_photo') + ': ' + t('media') + ' → OK ⏱', 'image'); return; }
        set({ wallpaper: v }); G4.applyLook();
      });
    }));
    var A = ['gold', 'blue', 'green', 'purple', 'red', 'white'];
    l.appendChild(li('palette', t('accent'), '', t('a_' + (G4.cfg.accent || 'gold')), function () { choose(t('accent'), A.map(function (a) { return [a, t('a_' + a), 'palette']; }), G4.cfg.accent || 'gold', function (v) { set({ accent: v }); G4.applyLook(); }); }));
    l.appendChild(li('film', t('motion'), '', sw(G4.cfg.motion !== false), function () { set({ motion: G4.cfg.motion === false }); G4.applyLook(); }));
    l.appendChild(li('image', t('ambientStyle'), '', t('amb_' + (G4.cfg.ambientStyle || 'clock')), function () { choose(t('ambientStyle'), [['clock', t('amb_clock'), 'clock'], ['photos', t('amb_photos'), 'image']], G4.cfg.ambientStyle || 'clock', function (v) { set({ ambientStyle: v }); }); }));
    l.appendChild(li('eye', t('ambient'), '', G4.cfg.ambientMinutes ? G4.num(G4.cfg.ambientMinutes) + ' ' + t('minutes') : t('never'), function () {
      choose(t('ambient'), [[0, t('never')], [2, '2'], [3, '3'], [5, '5'], [10, '10'], [20, '20']].map(function (x) { return [x[0], x[0] ? G4.num(x[0]) + ' ' + t('minutes') : x[1], 'eye']; }), G4.cfg.ambientMinutes, function (v) { set({ ambientMinutes: v }); });
    }));
  };
  P.homeScreen = function () {
    panel.appendChild(h4(t('rows')));
    var l = list();
    var ROWS = ['favorites', 'inputs', 'quick', 'recent'];
    var on = G4.cfg.homeRows || ROWS;
    ROWS.forEach(function (r, i) {
      var e = li(['star', 'hdmi', 'sliders', 'clock'][i], t(r), '◀ ▶', sw(on.indexOf(r) >= 0), function () {
        var rows = (G4.cfg.homeRows || ROWS).slice();
        var k = rows.indexOf(r); if (k >= 0) rows.splice(k, 1); else rows.push(r);
        rows = ROWS.filter(function (x) { return rows.indexOf(x) >= 0; }).concat(rows.filter(function (x) { return ROWS.indexOf(x) < 0; }));
        set({ homeRows: rows }, true);
      });
      l.appendChild(e);
    });
    var l2 = list(); l2.style.marginTop = '18px';
    l2.appendChild(li('move', t('editFavs'), t('moveHint'), '', function () { var f = (G4.cfg.favorites || [])[0]; if (f) { G4.show('home'); setTimeout(function () { G4.startMove(f); }, 200); } }));
    l2.appendChild(li('refresh', t('resetHome'), '', '', function () { G4.confirm(t('resetHome'), '', function () { set({ homeRows: ROWS, hidden: [], order: [], appSort: 'custom' }, true); }); }));
  };
  P.remote = function () {
    var box = G4.h('div', '', ''); box.style.cssText = 'display:flex;gap:40px;align-items:center;margin-bottom:26px';
    var url = G4.phoneUrl(), q = G4.h('div', 'qr'); if (url) { try { q.appendChild(window.G4QR(url, 7)); } catch (e) {} }
    box.appendChild(q);
    box.appendChild(G4.h('div', '', '<div style="font-size:30px;font-weight:600">' + G4.esc(t('phoneTitle')) + '</div><p class="note">' + G4.esc(t('phoneSub')) + '</p><p style="color:var(--accent);font-size:24px;direction:ltr;text-align:start">' + G4.esc(url || t('notConnected')) + '</p>'));
    panel.appendChild(box);
    panel.appendChild(h4(t('colorKeys')));
    var l = list();
    var ACTS = ['cc', 'apps', 'media', 'store', 'settings', 'screenOff', 'boost', 'none'];
    [['red', 'RED'], ['green', 'GREEN'], ['yellow', 'YELLOW'], ['blue', 'BLUE']].forEach(function (c) {
      var cur = (G4.cfg.shortcuts || {})[c[0]] || 'none';
      l.appendChild(li('remote', t('k_' + c[0]), '', t('act_' + cur), function () {
        choose(t('k_' + c[0]), ACTS.map(function (a) { return [a, t('act_' + a)]; }), cur, function (v) { var s = Object.assign({}, G4.cfg.shortcuts); s[c[0]] = v; set({ shortcuts: s }); });
      }));
    });
  };
  P.pictureSound = function () {
    var l = list();
    l.appendChild(li('sun', t('picture'), '', '…', G4.pictureMenu));
    l.appendChild(li('speaker', t('soundOut'), '', '…', G4.soundMenu));
    l.appendChild(li('music', t('soundMode'), '', '…', G4.soundModeMenu));
    l.appendChild(li('moon', t('sleepTimer'), '', '', G4.sleepMenu));
    l.appendChild(li('screenoff', t('screenOff'), t('screenOffSub'), '', G4.screenOff));
    G4.api('/api/av').then(function (r) {
      if (sel !== 'pictureSound' || !r || !r.picture) return;
      var v = G4.$$('.val', l);
      v[0].textContent = G4.picLabel(r.picture.pictureMode); v[1].textContent = G4.soutLabel(r.sound.soundOutput); v[2].textContent = G4.smodeLabel(r.sound.soundMode);
    });
  };
  P.performance = function () {
    panel.appendChild(h4(t('perfModes')));
    var ch = G4.h('div', 'chips'); ch.dataset.row = 'perf';
    var mode = (G4.data.home && G4.data.home.perfMode) || G4.cfg.perfMode || 'balanced';
    ['balanced', 'fast', 'eco'].forEach(function (m) {
      var c = G4.h('div', 'chip' + (m === mode ? ' on' : ''), G4.icon(m === 'balanced' ? 'sliders' : (m === 'fast' ? 'bolt' : 'w_moon')) + G4.esc(t(m)));
      c.dataset.k = m;
      G4.f(c, function () { G4.api('/api/sys/perf', { mode: m }, { timeout: 60000 }).then(function (r) { if (G4.data.home) G4.data.home.perfMode = m; G4.toast(t(m) + (r.closed && r.closed.length ? ' — ' + r.closed.length + ' ✕' : ''), 'bolt'); renderPanel(true); }); });
      ch.appendChild(c);
    });
    panel.appendChild(ch);
    panel.appendChild(G4.h('p', 'note', G4.esc(t('perfNote'))));
    var l = list();
    l.appendChild(li('bolt', t('boostNow'), '', '', G4.boost));
    panel.appendChild(h4(t('preload')));
    var l2 = list();
    G4.api('/api/sys/preload').then(function (r) {
      if (sel !== 'performance') return;
      var al = r.allowedApps || {};
      Object.keys(al).sort().forEach(function (id) {
        l2.appendChild(li('apps', G4.title(id), id, sw(al[id]), function () { G4.api('/api/sys/preload', { id: id, on: !al[id] }).then(function () { renderPanel(true); }); }));
      });
    });
  };
  P.privacy = function () {
    panel.appendChild(h4(t('shield')));
    panel.appendChild(G4.h('p', 'note', G4.esc(t('shieldNote'))));
    var ls = list();
    G4.api('/api/sys/shield').then(function (r) {
      if (sel !== 'privacy') return;
      var S = r.state;
      function cfg(patch) { G4.toast(t('shield') + '…', 'shield'); G4.api('/api/sys/shield', patch, { timeout: 60000 }).then(function () { renderPanel(true); }); }
      ls.appendChild(li('shield', t('shield'), '', sw(S.enabled), function () { cfg({ enabled: !S.enabled }); }));
      if (S.enabled) {
        Object.keys(S.groups).forEach(function (g) {
          var G = S.groups[g];
          var st = G.on ? (G.blocked && !G.running ? '<span style="color:var(--ok)">' + G4.esc(t('blocked')) + '</span>' : G4.esc(t('active'))) : G4.esc(t('active'));
          ls.appendChild(li('x', t('g_' + g), '', st + ' ' + sw(G.on), function () { var p = {}; p[g] = !G.on; cfg({ groups: p }); }));
        });
        ls.appendChild(li('memory', t('lgHomePreload'), '', sw(S.lgHomePreload), function () { cfg({ lgHomePreload: !S.lgHomePreload }); }));
      }
    });
    var l = list(); l.style.marginTop = '18px';
    var on = G4.data.home && G4.data.home.adblock;
    l.appendChild(li('shield', t('adblock'), t('adblockSub'), sw(on), function () { G4.api('/api/sys/adblock', { on: !on }).then(function (r) { if (G4.data.home) G4.data.home.adblock = r.active; renderPanel(true); }); }));
    var bright = G4.data.appMap['com.brightvpn.webos'];
    if (bright) {
      panel.appendChild(h4(t('proxyware')));
      var l2 = list();
      l2.appendChild(li('globe', bright.title, t('proxywareNote'), G4.icon('trash'), function () { G4.appMenu('com.brightvpn.webos'); }));
    }
  };
  function statsBlock(h) {
    var s = h.stats || {};
    var memPct = s.memTotal ? Math.round(100 * (1 - s.memAvailable / s.memTotal)) : 0;
    var swapPct = s.swapTotal ? Math.round(100 * (1 - s.swapFree / s.swapTotal)) : 0;
    var diskPct = s.diskTotal ? Math.round(100 * (1 - s.diskFree / s.diskTotal)) : 0;
    return '<div class="kv">' +
      '<div class="stat"><div class="v">' + G4.num(s.cpu || 0) + '<small>%</small></div><div class="k">' + G4.esc(t('cpu')) + ' • ' + G4.num(s.freq || 0) + ' MHz • load ' + G4.esc((s.loadavg || [])[0] || '') + '</div><div class="bar"><i style="width:' + (s.cpu || 0) + '%"></i></div></div>' +
      '<div class="stat"><div class="v">' + G4.num(s.temp || 0) + '<small>°C</small></div><div class="k">' + G4.esc(t('temp')) + ' (SoC)</div><div class="bar"><i style="width:' + Math.min(100, (s.temp || 0)) + '%"></i></div></div>' +
      '<div class="stat"><div class="v">' + G4.num(Math.round((s.memAvailable || 0) / 1024)) + '<small>MB</small></div><div class="k">' + G4.esc(t('memory')) + ' / ' + G4.num(Math.round((s.memTotal || 0) / 1024)) + '</div><div class="bar"><i style="width:' + memPct + '%"></i></div></div>' +
      '<div class="stat"><div class="v">' + G4.num(Math.round((s.swapFree || 0) / 1024)) + '<small>MB</small></div><div class="k">' + G4.esc(t('swap')) + '</div><div class="bar"><i style="width:' + swapPct + '%"></i></div></div>' +
      '<div class="stat"><div class="v">' + G4.bytes(s.diskFree) + '</div><div class="k">' + G4.esc(t('disk')) + '</div><div class="bar"><i style="width:' + diskPct + '%"></i></div></div>' +
      '<div class="stat"><div class="v" style="font-size:36px">' + G4.ago(s.uptime || 0) + '</div><div class="k">' + G4.esc(t('uptime')) + ' • ↓' + G4.bytes(s.rx) + ' ↑' + G4.bytes(s.tx) + '</div></div></div>';
  }
  P.system = function () {
    panel.appendChild(h4(t('live')));
    var st = G4.h('div', ''); panel.appendChild(st);
    function upd() { G4.api('/api/stats').then(function (r) { if (sel === 'system' && r && r.stats) st.innerHTML = statsBlock({ stats: r.stats }); }); }
    upd(); clearInterval(statT); statT = setInterval(function () { if (sel === 'system' && G4.current() === 'settings') upd(); else clearInterval(statT); }, 3000);
    panel.appendChild(h4(t('homeApp')));
    var l = list();
    var g4 = G4.data.home ? G4.data.home.homeIsG4 : true;
    l.appendChild(li('home', t('useG4'), '', g4 ? G4.icon('check') : '', function () { G4.api('/api/sys/home', { target: 'g4' }).then(function () { if (G4.data.home) G4.data.home.homeIsG4 = true; G4.toast(t('applied')); renderPanel(true); }); }));
    l.appendChild(li('lg', t('useLG'), '', !g4 ? G4.icon('check') : '', function () { G4.confirm(t('useLG'), '', function () { G4.api('/api/sys/home', { target: 'stock' }).then(function () { if (G4.data.home) G4.data.home.homeIsG4 = false; G4.toast(t('applied')); renderPanel(true); }); }); }));
    l.appendChild(li('pkg', t('hbc'), 'org.webosbrew.hbchannel', '', function () { G4.openApp('org.webosbrew.hbchannel'); }));
    l.appendChild(li('reload', t('reloadHome'), '', '', function () { location.reload(); }));
    l.appendChild(li('power', t('reboot'), '', '', function () { G4.confirm(t('reboot'), t('confirmReboot'), function () { G4.api('/api/power', { action: 'reboot' }); }); }));
    panel.appendChild(h4(t('runningApps')));
    var l3 = list();
    G4.api('/api/running').then(function (r) {
      if (sel !== 'system') return;
      (r.running || []).filter(function (a) { return !/starfish_flutter_systemui|com\.g4dev\.home$/.test(a.id); }).forEach(function (a) {
        l3.appendChild(li('apps', G4.title(a.id), a.id + ' • ' + a.type, G4.icon('x'), function () { G4.api('/api/close', { id: a.id }).then(function () { G4.toast(t('closeApp') + ': ' + G4.title(a.id)); renderPanel(true); }); }));
      });
    });
    panel.appendChild(h4(t('procs')));
    var pr = G4.h('div', 'mono'); panel.appendChild(pr);
    G4.api('/api/procs').then(function (r) { pr.innerHTML = (r.procs || []).map(function (p) { return '<div>' + G4.num(p.cpu) + '% • ' + G4.num(p.rssMB) + ' MB • ' + G4.esc(p.name) + '</div>'; }).join(''); });
    panel.appendChild(h4(t('auditLog')));
    var au = G4.h('div', 'mono'); panel.appendChild(au);
    G4.api('/api/sys/audit').then(function (r) { au.innerHTML = (r.entries || []).slice(0, 25).map(function (e) { return '<div>' + G4.esc(e.at.replace('T', ' ').slice(0, 19)) + ' • ' + G4.esc(e.action) + ' ' + G4.esc(e.detail) + (e.ok ? ' ✓' : ' ✗') + '</div>'; }).join(''); });
  };
  P.about = function () {
    var l = list();
    G4.api('/api/sys/info').then(function (r) {
      G4.data.sysinfo = r;
      [['tv', t('model'), r.model], ['cpu', t('firmware'), r.firmware + ' • webOS ' + (r.product || '') + ' • SDK ' + r.sdk], ['ethernet', t('ip'), r.ip], ['home', 'G4 Home', '2.1.1'], ['sliders', t('service'), r.service + ' • Node ' + r.node]].forEach(function (x) {
        l.appendChild(li(x[0], x[1], '', G4.esc(x[2] || '')));
      });
    });
  };

  function renderNav() {
    nav.innerHTML = '';
    CATS.forEach(function (c) {
      var e = G4.h('div', 'li' + (c[0] === sel ? ' sel' : ''), '<span class="ic">' + G4.icon(c[1]) + '</span><span class="tx"><b>' + G4.esc(t(c[0])) + '</b></span>');
      e.dataset.k = c[0];
      G4.f(e, function () { var f = G4.focusables(panel)[0]; if (f) G4.focus(f); });
      nav.appendChild(e);
    });
  }
  function renderPanel(keep) {
    var fi = keep && document.activeElement && panel.contains(document.activeElement) ? G4.focusables(panel).indexOf(document.activeElement) : -1;
    panel.innerHTML = '';
    P[sel]();
    var navSel = ADV.some(function (a) { return a[0] === sel; }) ? 'advanced' : sel;
    G4.$$('.li', nav).forEach(function (e) { e.classList.toggle('sel', e.dataset.k === navSel); });
    if (fi >= 0) setTimeout(function () { var f = G4.focusables(panel)[fi]; if (f) G4.focus(f, { noScroll: true }); }, 30);
  }
  G4.on('focus', function (f) {
    if (!nav || !nav.contains(f)) return;
    if (f.dataset.k && f.dataset.k !== sel) { sel = f.dataset.k; renderPanel(); }
  });
  G4.on('config', function () { if (nav) { renderNav(); renderPanel(); } });

  G4.pages.settings = {
    init: function () {
      el = $('#p-settings');
      el.innerHTML = '<div class="scroller"><div class="ph"><div class="ptitle"></div><div class="psub">G4 Home 2.1</div></div><div class="split"><div class="nav list"></div><div class="panel vscroll"></div></div></div>';
      nav = el.querySelector('.nav'); panel = el.querySelector('.panel');
      nav.dataset.row = 'snav';
      renderNav(); renderPanel();
      G4.api('/api/sys/info').then(function (r) { G4.data.sysinfo = r; }).catch(function () {});
    },
    show: function () { el.querySelector('.ptitle').textContent = t('settings'); renderPanel(); },
    first: function () { return nav.querySelector('.li.sel') || nav.querySelector('.li'); },
    back: function () {
      var a = document.activeElement;
      if (a && panel.contains(a) && ADV.some(function (x) { return x[0] === sel; })) { sel = 'advanced'; renderPanel(); setTimeout(function () { G4.focus(G4.focusables(panel)[0]); }, 60); return true; }
      if (a && panel.contains(a)) { G4.focus(nav.querySelector('.li.sel')); return true; }
      return false;
    },
    hints: function () { return [['OK', G4.t('open')], [G4.t('back'), '↑']]; }
  };
})();
