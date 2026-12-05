/* G4 Family (v1.3): optional profiles ("who's watching?"), kids mode, PIN pad, USB prompt, resume, photo frame */
(function () {
  'use strict';
  var $ = G4.$, t = G4.t;
  var PKEYS = ['favorites', 'hidden', 'accent', 'wallpaper'];
  var COLORS = ['#e8c76a', '#64d2ff', '#66e08a', '#d0a6ff', '#ff8a80', '#ffb340', '#ffffff'];
  var EMOJI = ['😀', '👨', '👩', '👦', '👧', '👴', '👵', '🧒', '🎮', '⭐'];
  G4.family = { profiles: [], active: '', hasPin: false };
  var base = null; // the family-wide (non-profile) values of PKEYS

  G4.prof = function () { return G4.family.profiles.filter(function (p) { return p.id === G4.family.active; })[0] || null; };
  G4.isKids = function () { var p = G4.prof(); return !!(p && p.kids); };

  // overlay the active profile's personal values onto the config the UI reads
  function overlay() {
    if (!base) { base = {}; PKEYS.forEach(function (k) { base[k] = G4.cfg[k]; }); }
    var p = G4.prof();
    PKEYS.forEach(function (k) { G4.cfg[k] = p && p[k] !== undefined ? p[k] : base[k]; });
    if (p && p.kids && (!p.favorites || !p.favorites.length)) G4.cfg.favorites = (p.allowed || []).slice(0, 12);
    document.body.classList.toggle('kids', !!(p && p.kids));
    G4.renderAvatar();
  }
  // G4.save: personal keys go to the active profile, everything else to the shared config
  var origSave = G4.save;
  G4.save = function (patch) {
    var p = G4.prof();
    if (p) {
      var mine = {}, rest = {}, any = false;
      Object.keys(patch).forEach(function (k) { if (PKEYS.indexOf(k) >= 0) { mine[k] = patch[k]; any = true; } else rest[k] = patch[k]; });
      if (any) { Object.assign(p, mine); Object.assign(G4.cfg, mine); G4.api('/api/family/profile', { profile: p }).catch(function () {}); }
      if (Object.keys(rest).length) origSave(rest);
      return;
    }
    PKEYS.forEach(function (k) { if (patch[k] !== undefined && base) base[k] = patch[k]; });
    origSave(patch);
  };
  G4.loadFamily = function () {
    return G4.api('/api/family').then(function (r) {
      if (!r || !r.returnValue) return;
      G4.family = { profiles: r.profiles || [], active: r.active || '', hasPin: !!r.hasPin };
      base = null; PKEYS.forEach(function () {});
      overlay(); G4.emit('config');
    }).catch(function () {});
  };

  // ---------- avatar chip (top bar) ----------
  G4.renderAvatar = function () {
    var el = $('#avatar'); if (!el) return;
    var p = G4.prof();
    el.classList.toggle('hidden', !G4.family.profiles.length);
    el.style.setProperty('--pc', p ? p.color : '#3a3a40');
    el.innerHTML = '<span class="av">' + G4.esc(p ? (p.emoji || p.name.charAt(0)) : '👪') + '</span><span class="nm">' + G4.esc(p ? p.name : t('everyone')) + '</span>';
  };
  G4.whoIsWatching = function () {
    var items = [{ label: t('everyone'), icon: 'home', on: !G4.family.active, run: function () { switchTo(''); } }];
    G4.family.profiles.forEach(function (p) { items.push({ label: (p.emoji ? p.emoji + ' ' : '') + p.name + (p.kids ? ' — ' + t('kids') : ''), icon: p.kids ? 'star' : 'eye', on: G4.family.active === p.id, run: function () { switchTo(p.id); } }); });
    G4.menu(t('whoWatching'), items);
  };
  function switchTo(id, pin) {
    G4.api('/api/family/activate', { id: id, pin: pin }).then(function (r) {
      if (!r.returnValue && r.errorText === 'pin') return G4.pinPad(t('enterPin'), function (code) { switchTo(id, code); });
      if (!r.returnValue) return G4.toast(t('failed'), 'x');
      G4.family.active = r.active; G4.family.profiles = r.profiles;
      overlay(); G4.emit('config'); G4.emit('apps');
      var p = G4.prof(); G4.toast(p ? (p.emoji || '') + ' ' + p.name : t('everyone'), 'home');
      G4.show('home', true);
    });
  }

  // ---------- PIN pad (remote-friendly: arrows + OK) ----------
  G4.pinPad = function (title, done) {
    var code = '';
    var box = G4.h('div', 'pinpad');
    var dots = G4.h('div', 'pindots', '<i></i><i></i><i></i><i></i>');
    var grid = G4.h('div', 'pingrid');
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'].forEach(function (k) {
      var b = G4.h('div', 'btn pk', G4.esc(k));
      G4.f(b, function () {
        if (k === '⌫') code = code.slice(0, -1);
        else if (k === '✓') { if (code.length === 4) { G4.closeOverlay(); done(code); } return; }
        else if (code.length < 4) code += k;
        G4.$$('i', dots).forEach(function (d, i) { d.classList.toggle('on', i < code.length); });
        if (code.length === 4 && k !== '⌫') setTimeout(function () { G4.closeOverlay(); done(code); }, 180);
      });
      grid.appendChild(b);
    });
    box.appendChild(dots); box.appendChild(grid);
    G4.dialog(title, box, [{ label: t('cancel') }]);
  };
  // digits typed on any keyboard / phone go straight into the pad
  document.addEventListener('keydown', function (e) {
    var d = $('#dlg'); if (!d.classList.contains('on') || !d.querySelector('.pinpad')) return;
    var n = e.keyCode >= 48 && e.keyCode <= 57 ? e.keyCode - 48 : (e.keyCode >= 96 && e.keyCode <= 105 ? e.keyCode - 96 : -1);
    if (n < 0) return;
    var b = G4.$$('.pk', d).filter(function (x) { return x.textContent === String(n); })[0];
    if (b) { e.preventDefault(); b.click(); }
  }, true);

  // ---------- Settings → Family ----------
  G4.settingsExtra = G4.settingsExtra || {};
  G4.settingsExtra.family = function (panel, h4, list, li, sw, rerender) {
    panel.appendChild(G4.h('p', 'note', G4.esc(t('familyNote'))));
    var l = list();
    G4.family.profiles.forEach(function (p) {
      l.appendChild(li(p.kids ? 'star' : 'eye', (p.emoji ? p.emoji + ' ' : '') + p.name, p.kids ? t('kids') + ' • ' + G4.num((p.allowed || []).length) + ' ' + t('apps') + (p.maxVolume ? ' • ' + t('volume') + ' ≤ ' + G4.num(p.maxVolume) : '') : t('personalFavs'), '', function () { edit(p); }));
    });
    l.appendChild(li('star', t('addMember'), '', '+', function () { edit({ name: '', color: COLORS[G4.family.profiles.length % COLORS.length], emoji: '', kids: false, allowed: [] }); }));
    l.appendChild(li('shield', G4.family.hasPin ? t('changePin') : t('setPin'), t('pinNote'), G4.family.hasPin ? '••••' : t('off'), function () {
      var setNew = function (old) { G4.pinPad(t('newPin'), function (np) { G4.api('/api/family/pin', { old: old, pin: np }).then(function (r) { if (r.returnValue) { G4.family.hasPin = true; G4.toast(t('saved'), 'shield'); rerender(); } else G4.toast(t('wrongPin'), 'x'); }); }); };
      if (G4.family.hasPin) G4.pinPad(t('enterPin'), setNew); else setNew('');
    }));
    if (G4.family.profiles.length) l.appendChild(li('home', t('whoWatching'), '', '', G4.whoIsWatching));

    function save(p, close) {
      return G4.api('/api/family/profile', { profile: p }).then(function (r) { G4.family.profiles = r.profiles; overlay(); G4.renderAvatar(); if (close !== false) rerender(); return r; });
    }
    function edit(p) {
      var items = [
        { label: t('name') + ': ' + (p.name || '—'), icon: 'keyboard', run: function () { askName(p); } },
        { label: t('avatar') + ': ' + (p.emoji || '—'), icon: 'star', run: function () { G4.menu(t('avatar'), EMOJI.map(function (e) { return { label: e, icon: 'star', on: p.emoji === e, run: function () { p.emoji = e; save(p).then(function () { edit(p); }); } }; })); } },
        { label: t('color'), icon: 'palette', run: function () { G4.menu(t('color'), COLORS.map(function (c, i) { return { label: '■ ' + (i + 1), icon: 'palette', on: p.color === c, run: function () { p.color = c; save(p).then(function () { edit(p); }); } }; })); } },
        { label: t('kidsProfile') + ': ' + (p.kids ? '✓' : t('off')), icon: 'shield', run: function () { p.kids = !p.kids; if (p.kids && !G4.family.hasPin) G4.toast(t('pinNote'), 'shield'); save(p).then(function () { edit(p); }); } }
      ];
      if (p.kids) {
        items.push({ label: t('allowedApps') + ' (' + G4.num((p.allowed || []).length) + ')', icon: 'apps', run: function () { pickApps(p); } });
        items.push({ label: t('maxVolume') + ': ' + (p.maxVolume ? G4.num(p.maxVolume) : t('off')), icon: 'speaker', run: function () { G4.menu(t('maxVolume'), [0, 10, 15, 20, 25, 30].map(function (m) { return { label: m ? G4.num(m) : t('off'), icon: 'speaker', on: (p.maxVolume || 0) === m, run: function () { p.maxVolume = m; save(p).then(function () { edit(p); }); } }; })); } });
      }
      if (p.id) items.push({ label: t('remove'), icon: 'trash', run: function () {
        var go = function (pin) { G4.api('/api/family/remove', { id: p.id, pin: pin }).then(function (r) { if (!r.returnValue) return G4.toast(t('wrongPin'), 'x'); G4.family.profiles = r.profiles; G4.family.active = r.active; overlay(); G4.emit('config'); rerender(); }); };
        if (G4.family.hasPin) G4.pinPad(t('enterPin'), go); else G4.confirm(t('remove'), p.name, function () { go(''); });
      } });
      if (!p.name) return askName(p);
      G4.menu(p.name, items);
    }
    function askName(p) {
      var box = G4.h('div', '', '<div class="search f" tabindex="-1">' + G4.icon('keyboard') + '<input type="text" maxlength="24"></div>');
      var inp = box.querySelector('input'), wrap = box.querySelector('.search');
      inp.value = p.name || '';
      wrap.onclick = function () { inp.focus(); };
      G4.dialog(t('name'), box, [{ label: t('saved').replace(/^.*$/, t('yes')), cls: 'pri', run: function () { p.name = inp.value.trim() || p.name || t('member'); save(p, false).then(function (r) { var np = (r.profiles || []).filter(function (x) { return x.name === p.name; }).pop(); if (np) p.id = np.id; rerender(); edit(p); }); } }, { label: t('cancel') }], { focus: wrap });
      setTimeout(function () { inp.focus(); }, 200);
    }
    function pickApps(p) {
      var apps = G4.data.apps.filter(function (a) { return a.visible && !/^com\.(g4dev|webos\.app\.(home|hdmi))/.test(a.id); });
      G4.menu(t('allowedApps'), apps.map(function (a) {
        var on = (p.allowed || []).indexOf(a.id) >= 0;
        return { label: a.title, icon: on ? 'check' : 'x', on: on, run: function () {
          p.allowed = on ? p.allowed.filter(function (x) { return x !== a.id; }) : (p.allowed || []).concat([a.id]);
          save(p, false).then(function () { pickApps(p); });
        } };
      }));
    }
  };

  // ---------- kids mode: hide store/settings tabs, only allowed apps ----------
  // same rule as the service (lib/family.js): a kids profile sees only its allowed apps (inputs are blocked there too)
  G4.kidsFilter = function (id) { var p = G4.prof(); return !(p && p.kids) || (p.allowed || []).indexOf(id) >= 0; };

  // ---------- USB inserted → offer to open it ----------
  var lastUsbAt = 0;
  G4.on('live', function (e) {
    if (!e.usb || !e.usb.at || e.usb.at === lastUsbAt) return;
    var first = !lastUsbAt; lastUsbAt = e.usb.at;
    if (first && Date.now() - e.usb.at > 15000) return;
    if (e.usb.added && e.usb.added.length && document.visibilityState === 'visible' && !G4.overlays.length) {
      G4.dialog(t('usbInserted'), t('usbOpen'), [{ label: t('open'), cls: 'pri', icon: 'usb', run: function () { G4.show('media', true); setTimeout(function () { if (G4.openPath) G4.openPath(e.usb.added[0]); }, 300); } }, { label: t('close') }]);
    }
  });

  // ---------- ambient photo frame: family photos instead of the clock ----------
  var frameList = [], frameIdx = 0;
  G4.ambientPhoto = function () {
    if (G4.cfg.ambientStyle !== 'photos') return false;
    var load = function () {
      return G4.api('/api/fs/roots').then(function (r) {
        var dirs = (r.roots || []).filter(function (x) { return x.kind === 'uploads' || x.kind === 'usb'; }).map(function (x) { return x.path; });
        return Promise.all(dirs.map(function (d) { return G4.api('/api/fs/list?path=' + encodeURIComponent(d)).catch(function () { return {}; }); }));
      }).then(function (ls) { frameList = [].concat.apply([], ls.map(function (l) { return (l.items || []).filter(function (i) { return i.kind === 'image'; }); })); });
    };
    (frameList.length ? Promise.resolve() : load()).then(function () {
      var amb = $('#ambient');
      if (!frameList.length) { amb.classList.remove('photos'); return; }
      amb.classList.add('photos');
      var it = frameList[frameIdx++ % frameList.length];
      var img = amb.querySelector('.frame') || amb.insertBefore(G4.h('div', 'frame'), amb.firstChild);
      img.style.backgroundImage = 'url("' + G4.mediaUrl(it.path) + '")';
      img.classList.remove('kb'); void img.offsetWidth; img.classList.add('kb');
    });
    return true;
  };

  G4.on('config', function () { G4.renderAvatar(); });
})();
