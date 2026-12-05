/* Control Center + shared actions (menus for picture/sound/sleep, app context menu, phone pairing) */
(function () {
  'use strict';
  var $ = G4.$, t = G4.t;
  var AR = function () { return G4.cfg.lang === 'ar'; };

  var PIC = { vivid: ['حيوي', 'Vivid'], normal: ['قياسي', 'Standard'], eco: ['موفر', 'Eco'], cinema: ['سينما', 'Cinema'], sports: ['رياضة', 'Sports'], game: ['محسّن الألعاب', 'Game Optimizer'],
    filmMaker: ['صانع الأفلام', 'Filmmaker'], expert1: ['خبير (ساطع)', 'Expert (Bright)'], expert2: ['خبير (داكن)', 'Expert (Dark)'],
    hdrVivid: ['HDR حيوي', 'HDR Vivid'], hdrStandard: ['HDR قياسي', 'HDR Standard'], hdrCinema: ['HDR سينما', 'HDR Cinema'], hdrCinemaBright: ['HDR سينما منزلية', 'HDR Cinema Home'], hdrEco: ['HDR موفر', 'HDR Eco'], hdrGame: ['HDR ألعاب', 'HDR Game'], hdrFilmMaker: ['HDR صانع الأفلام', 'HDR Filmmaker'],
    dolbyHdrVivid: ['Dolby Vision حيوي', 'Dolby Vision Vivid'], dolbyHdrStandard: ['Dolby Vision قياسي', 'Dolby Vision Standard'], dolbyHdrCinema: ['Dolby Vision سينما', 'Dolby Vision Cinema'], dolbyHdrCinemaBright: ['Dolby Vision سينما ساطعة', 'Dolby Vision Cinema Home'], dolbyHdrGame: ['Dolby Vision ألعاب', 'Dolby Vision Game'] };
  var PIC_SETS = { sdr: ['vivid', 'normal', 'eco', 'cinema', 'sports', 'game', 'filmMaker', 'expert1', 'expert2'], hdr: ['hdrVivid', 'hdrStandard', 'hdrEco', 'hdrCinema', 'hdrCinemaBright', 'hdrGame', 'hdrFilmMaker'], dolbyHdr: ['dolbyHdrVivid', 'dolbyHdrStandard', 'dolbyHdrCinema', 'dolbyHdrCinemaBright', 'dolbyHdrGame'] };
  var SOUT = { tv_speaker: ['سماعات التلفزيون', 'TV Speaker'], external_arc: ['HDMI ARC / eARC', 'HDMI ARC / eARC'], bt_soundbar: ['بلوتوث', 'Bluetooth'], external_optical: ['بصري (Optical)', 'Optical'], headphone: ['سماعة سلكية', 'Wired headphones'] };
  var SMODE = { aiSoundPlus: ['صوت AI', 'AI Sound Pro'], standard: ['قياسي', 'Standard'], movie: ['سينما', 'Cinema'], news: ['حوار واضح', 'Clear Voice'], sports: ['رياضة', 'Sports'], music: ['موسيقى', 'Music'], game: ['ألعاب', 'Game'] };
  function L(map, k) { var x = map[k]; return x ? x[AR() ? 0 : 1] : k; }
  G4.picLabel = function (k) { return L(PIC, k); };
  G4.soutLabel = function (k) { return L(SOUT, k); };
  G4.smodeLabel = function (k) { return L(SMODE, k); };

  var av = null;
  function loadAv() { return G4.api('/api/av').then(function (r) { av = r; return r; }); }

  G4.pictureMenu = function () {
    loadAv().then(function (r) {
      var cur = r.picture.pictureMode, dr = (r.pictureDim && r.pictureDim.dynamicRange) || 'sdr';
      var set = PIC_SETS[dr] || PIC_SETS.sdr;
      G4.menu(t('picture'), set.map(function (k) { return { label: L(PIC, k), icon: 'sun', on: k === cur, run: function () { G4.api('/api/picture', { key: 'pictureMode', value: k }).then(function (x) { G4.toast(x.returnValue !== false ? L(PIC, k) : t('failed'), x.returnValue !== false ? 'check' : 'x'); renderCC(); }); } }; }));
    });
  };
  G4.soundMenu = function () {
    loadAv().then(function (r) {
      var cur = r.sound.soundOutput;
      G4.menu(t('soundOut'), Object.keys(SOUT).map(function (k) { return { label: L(SOUT, k), icon: 'speaker', on: k === cur, run: function () { G4.api('/api/sound', { key: 'soundOutput', value: k }).then(function (x) { G4.toast(x.returnValue !== false ? L(SOUT, k) : t('failed'), x.returnValue !== false ? 'speaker' : 'x'); renderCC(); }); } }; }));
    });
  };
  G4.soundModeMenu = function () {
    loadAv().then(function (r) {
      var cur = r.sound.soundMode;
      G4.menu(t('soundMode'), Object.keys(SMODE).map(function (k) { return { label: L(SMODE, k), icon: 'music', on: k === cur, run: function () { G4.api('/api/sound', { key: 'soundMode', value: k }).then(function (x) { G4.toast(x.returnValue !== false ? L(SMODE, k) : t('failed')); renderCC(); }); } }; }));
    });
  };
  G4.sleepMenu = function () {
    var at = G4.data.home && G4.data.home.sleepAt;
    G4.menu(t('sleepTimer'), [0, 15, 30, 45, 60, 90, 120, 180].map(function (m) {
      return { label: m ? G4.num(m) + ' ' + t('min') : t('off'), icon: m ? 'moon' : 'x', on: !m && !at, run: function () {
        G4.api('/api/power', { action: 'sleep', minutes: m }).then(function (x) { if (G4.data.home) G4.data.home.sleepAt = x.sleepAt || 0; G4.toast(m ? t('sleepTimer') + ': ' + G4.num(m) + ' ' + t('min') : t('sleepTimer') + ': ' + t('off'), 'moon'); renderCC(); });
      } };
    }));
  };
  G4.screenOff = function () {
    G4.toast(t('screenOff') + ' — ' + t('screenOffSub'), 'screenoff');
    setTimeout(function () { G4.api('/api/power', { action: 'screenOff' }); }, 1200);
  };
  G4.boost = function () {
    G4.toast(t('boost') + '…', 'bolt');
    G4.api('/api/sys/boost', {}, { timeout: 60000 }).then(function (r) { G4.toast(t('boostDone', { n: G4.num(Math.max(0, r.freedMB || 0)), a: G4.num(r.memAvailableMB || 0) }), 'bolt'); G4.refreshHome(); });
  };

  // ---------- phone pairing ----------
  G4.phoneUrl = function () {
    var ip = G4.data.sysinfo && G4.data.sysinfo.ip;
    if (!ip || !G4.TOKEN) return '';
    return 'http://' + ip + ':8766/?k=' + G4.TOKEN;
  };
  G4.phoneDialog = function () {
    var box = G4.h('div', '', '');
    box.style.display = 'flex'; box.style.gap = '48px'; box.style.alignItems = 'center';
    var q = G4.h('div', 'qr');
    var url = G4.phoneUrl();
    if (url) { try { q.appendChild(window.G4QR(url, 9)); } catch (e) { q.textContent = 'QR'; } }
    var tx = G4.h('div', '', '<p style="font-size:26px;color:var(--text);margin-bottom:18px">' + G4.esc(t('phoneSub')) + '</p><p style="font-size:30px;color:var(--accent);direction:ltr;text-align:start">' + G4.esc(url || t('notConnected')) + '</p>');
    box.appendChild(q); box.appendChild(tx);
    G4.dialog(t('phoneTitle'), box, [{ label: t('close') }]);
  };

  // ---------- app context menu (long press) ----------
  G4.appMenu = function (id, opts) {
    opts = opts || {};
    var a = G4.data.appMap[id] || {};
    var fav = (G4.cfg.favorites || []).indexOf(id) >= 0;
    var hidden = (G4.cfg.hidden || []).indexOf(id) >= 0;
    var running = G4.data.home && G4.data.home.fg === id;
    var items = [{ label: t('open'), icon: 'play', run: function () { G4.openApp(id); } }];
    items.push(fav ? { label: t('removeFav'), icon: 'x', run: function () { G4.save({ favorites: G4.cfg.favorites.filter(function (x) { return x !== id; }) }); G4.emit('apps'); G4.toast(t('removeFav')); } }
      : { label: t('addFav'), icon: 'star', run: function () { G4.save({ favorites: (G4.cfg.favorites || []).concat([id]) }); G4.emit('apps'); G4.toast(t('addFav'), 'star'); } });
    if (fav) items.push({ label: t('move'), icon: 'move', run: function () { G4.startMove(id); } });
    if (!/^com\.webos\.app\.hdmi/.test(id)) items.push(hidden ? { label: t('unhide'), icon: 'eye', run: function () { G4.save({ hidden: G4.cfg.hidden.filter(function (x) { return x !== id; }) }); G4.emit('apps'); } }
      : { label: t('hide'), icon: 'eyeoff', run: function () { G4.save({ hidden: (G4.cfg.hidden || []).concat([id]) }); G4.emit('apps'); G4.toast(t('hide')); } });
    items.push({ label: t('closeApp'), icon: 'power', run: function () { G4.api('/api/close', { id: id }).then(function () { G4.toast(t('closeApp') + ': ' + (a.title || id)); }); } });
    if (a.removable || a.dev) items.push({ label: t('uninstall'), icon: 'trash', run: function () { G4.uninstallApp(id); } });
    items.push({ label: t('appInfo'), icon: 'info', sub: id + (a.version ? ' • v' + a.version : ''), run: function () {} });
    G4.menu(opts.title || a.title || id, items);
  };
  G4.uninstallApp = function (id) {
    var a = G4.data.appMap[id] || {};
    if (/^(app\.vitranslator\.tv|com\.couchsubs\.tv|org\.webosbrew\.hbchannel|com\.g4dev\.)/.test(id)) { G4.toast(t('protected'), 'shield'); return; }
    G4.confirm(t('uninstall'), (a.title || id) + ' — ' + id, function () {
      if (a.dev) G4.api('/api/store/uninstall', { id: id }).then(function (r) { G4.toast(r.returnValue ? t('removing') + '…' : (r.errorText || t('failed')), r.returnValue ? 'trash' : 'x'); });
      else G4.luna('luna://com.webos.appInstallService/remove', { id: id, subscribe: false }, function (r) { G4.toast(r.returnValue !== false ? t('removing') + '…' : (r.errorText || t('failed')), 'trash'); setTimeout(function () { G4.loadApps(true); }, 4000); });
    });
  };
  G4.on('live', function (e) {
    (e.jobs || []).forEach(function (j) {
      var key = j.jid + j.state;
      if (G4._jobSeen && G4._jobSeen[key]) return;
      G4._jobSeen = G4._jobSeen || {}; G4._jobSeen[key] = 1;
      if (j.state === 'done') { G4.toast((j.kind === 'remove' ? t('remove') : t('install')) + ' — ' + j.title + ' ✓', 'check'); G4.loadApps(true); }
      if (j.state === 'error') G4.toast(t('failed') + ': ' + j.title + ' — ' + j.message, 'x');
    });
  });

  // ---------- Control Center ----------
  var cc;
  function ccTile(key, ic, title, sub, onClick, opts) {
    opts = opts || {};
    var e = G4.h('div', 'cct' + (opts.wide ? ' wide' : '') + (opts.on ? ' on' : ''), '<span class="ic">' + G4.icon(ic) + '</span><div><b>' + G4.esc(title) + '</b><small>' + G4.esc(sub || '') + '</small></div>');
    G4.f(e, onClick);
    e.dataset.k = key;
    return e;
  }
  function renderCC() {
    if (!cc || !cc.classList.contains('on')) return;
    var h = G4.data.home || {}, s = h.stats || {};
    var focusedKey = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    var d = new Date();
    cc.innerHTML = '<h2>' + G4.esc(t('cc')) + '</h2><div class="sub">' + G4.esc(G4.time(d) + ' ' + G4.ampm(d) + ' • ' + G4.dateLong(d)) + '</div>';
    var g = G4.h('div', 'ccgrid');
    var vol = h.volume != null ? h.volume : (av && av.volume);
    var volT = ccTile('vol', h.muted ? 'mute' : 'speaker', t('volume') + ' ' + (vol != null ? G4.num(vol) : '—'), '◀ ▶', function () { G4.api('/api/volume', { action: 'mute' }).then(after); }, { wide: true });
    volT.querySelector('div').insertAdjacentHTML('beforeend', '<div class="vol" style="margin-top:12px"><div class="bar"><i style="width:' + (vol || 0) + '%"></i></div></div>');
    volT._onArrow = function (dir) {
      if (dir !== 'left' && dir !== 'right') return false;
      var up = (dir === 'right') !== AR();
      G4.api('/api/volume', { action: up ? 'up' : 'down' }).then(function (r) { if (G4.data.home && typeof r.volume === 'number') G4.data.home.volume = r.volume; setTimeout(after, 250); });
      return true;
    };
    g.appendChild(volT);
    g.appendChild(ccTile('pic', 'sun', t('picture'), av ? G4.picLabel(av.picture.pictureMode) : '', G4.pictureMenu));
    g.appendChild(ccTile('sout', 'speaker', t('soundOut'), av ? G4.soutLabel(av.sound.soundOutput) : '', G4.soundMenu));
    g.appendChild(ccTile('smode', 'music', t('soundMode'), av ? G4.smodeLabel(av.sound.soundMode) : '', G4.soundModeMenu));
    var sl = h.sleepAt ? G4.num(Math.max(1, Math.round((h.sleepAt - Date.now()) / 60000))) + ' ' + t('min') : t('off');
    g.appendChild(ccTile('sleep', 'moon', t('sleepTimer'), sl, G4.sleepMenu, { on: !!h.sleepAt }));
    g.appendChild(ccTile('soff', 'screenoff', t('screenOff'), t('screenOffSub'), G4.screenOff));
    g.appendChild(ccTile('boost', 'bolt', t('boost'), G4.num(Math.round((s.memAvailable || 0) / 1024)) + ' MB', G4.boost));
    g.appendChild(ccTile('ad', 'shield', t('adblock'), h.adblock ? '✓' : t('off'), function () {
      G4.api('/api/sys/adblock', { on: !h.adblock }).then(function (r) { if (G4.data.home) G4.data.home.adblock = r.active; G4.toast(t('adblock') + ': ' + (r.active ? '✓' : t('off')), 'shield'); renderCC(); });
    }, { on: !!h.adblock }));
    g.appendChild(ccTile('phone', 'phone', t('phone'), '', function () { G4.phoneDialog(); }));
    if (G4.data.appMap['com.g4dev.vpn']) g.appendChild(ccTile('vpn', 'globe', t('vpn'), '', function () { G4.closeOverlay(); G4.openApp('com.g4dev.vpn'); }));
    g.appendChild(ccTile('lg', 'lg', t('lgHome'), '', function () { G4.closeOverlay(); G4.openApp('com.webos.app.home'); }));
    g.appendChild(ccTile('reload', 'reload', t('reloadHome'), '', function () { location.reload(); }));
    g.appendChild(ccTile('off', 'power', t('powerTv'), '', function () { G4.confirm(t('powerTv'), t('confirmOff'), function () { G4.api('/api/power', { action: 'off' }); }); }, { wide: true }));
    cc.appendChild(g);
    cc.insertAdjacentHTML('beforeend', '<div class="ccstats"><span>' + G4.icon('cpu') + ' ' + G4.num(s.cpu || 0) + '%</span><span>' + G4.icon('thermo') + ' ' + G4.num(s.temp || 0) + '°</span><span>' + G4.icon('memory') + ' ' + G4.num(Math.round((s.memAvailable || 0) / 1024)) + ' MB</span><span>' + G4.icon('clock') + ' ' + G4.ago(s.uptime || 0) + '</span></div>');
    var f = focusedKey && cc.querySelector('[data-k="' + focusedKey + '"]');
    G4.focus(f || cc.querySelector('.cct'), { noScroll: true });
  }
  function after() { G4.refreshHome().then(function () { loadAv().then(renderCC); }); }
  G4.openCC = function () {
    cc = $('#cc');
    if (cc.classList.contains('on')) { G4.closeOverlay(); return; }
    G4.openOverlay(cc, { onClose: function () {} });
    renderCC();
    loadAv().then(renderCC).catch(function () {});
    G4.refreshHome().then(renderCC);
  };
  G4.on('live', function (e) { if (cc && cc.classList.contains('on') && G4.data.home && e.volume !== undefined && e.volume !== G4.data.home.volume) { G4.data.home.volume = e.volume; G4.data.home.muted = e.muted; renderCC(); } });
})();
