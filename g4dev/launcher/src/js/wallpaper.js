/* G4 wallpapers v2: nature gallery (daily HQ photos cached on the TV), generative art rendered once
   on a canvas and cached, calm motion, personal / family photos, OLED black — plus "app light":
   the focused app's icon colours become a soft light behind the screen. */
(function () {
  'use strict';
  var $ = G4.$, t = G4.t;
  var ART = ['dunes', 'nebula', 'silk', 'ocean', 'ember'];
  var gallery = [], coll = { saudi: [], desert: [], space: [] };
  function loadColl() { return G4.api('/api/wallpaper/collections').then(function (r) { coll = { saudi: r.saudi || [], desert: r.desert || [], space: r.space || [] }; return coll; }).catch(function () { return coll; }); }
  function arDate(id) { try { var d = new Date(id.slice(0, 4) + '-' + id.slice(4, 6) + '-' + id.slice(6, 8) + 'T12:00:00'); return d.toLocaleDateString(G4.locale(), { day: 'numeric', month: 'long' }); } catch (e) { return id; } }

  // ---------- generative art (canvas, rendered once per style, cached as JPEG in localStorage) ----------
  function rnd(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  function paint(style, w, h) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d'), r = rnd(ART.indexOf(style) * 7919 + 17), i, x, y, gr;
    if (style === 'dunes') { // desert at dusk: layered dunes, sun glow, first stars
      gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b0a1f'); gr.addColorStop(.45, '#3b1e3f'); gr.addColorStop(.7, '#c4683a'); gr.addColorStop(1, '#2a1208');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      gr = g.createRadialGradient(w * .68, h * .62, 0, w * .68, h * .62, h * .5); gr.addColorStop(0, 'rgba(255,200,120,.9)'); gr.addColorStop(.25, 'rgba(255,140,60,.35)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (i = 0; i < 160; i++) { g.fillStyle = 'rgba(255,255,255,' + (r() * .7) + ')'; g.fillRect(r() * w, r() * h * .4, 1.4, 1.4); }
      var cols = [['#7a3a1e', '#3a1a0c'], ['#5e2b16', '#23100a'], ['#3e1c0f', '#120805'], ['#1c0c06', '#050201']];
      cols.forEach(function (cc, k) {
        var base = h * (.62 + k * .1); g.beginPath(); g.moveTo(0, h);
        for (x = 0; x <= w; x += 8) g.lineTo(x, base + Math.sin(x / (180 + k * 70) + k * 2) * (26 + k * 8) + Math.sin(x / 63 + k) * 6);
        g.lineTo(w, h); g.closePath(); gr = g.createLinearGradient(0, base - 40, 0, h); gr.addColorStop(0, cc[0]); gr.addColorStop(1, cc[1]); g.fillStyle = gr; g.fill();
      });
    } else if (style === 'nebula') { // deep space: coloured gas clouds + star field
      g.fillStyle = '#020208'; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      var hues = [[120, 60, 255], [255, 60, 160], [40, 180, 255], [255, 170, 60]];
      for (i = 0; i < 46; i++) {
        x = w * (.2 + r() * .7); y = h * (.15 + r() * .7); var rad = 80 + r() * 300, hc = hues[i % 4];
        gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(' + hc + ',' + (.05 + r() * .08) + ')'); gr.addColorStop(1, 'rgba(' + hc + ',0)');
        g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      g.globalCompositeOperation = 'source-over';
      for (i = 0; i < 900; i++) { var s = r() < .97 ? 1 : 2.2; g.fillStyle = 'rgba(255,255,255,' + (.25 + r() * .75) + ')'; g.fillRect(r() * w, r() * h, s, s); }
    } else if (style === 'silk') { // flowing golden silk ribbons on black
      g.fillStyle = '#050403'; g.fillRect(0, 0, w, h);
      g.lineWidth = 1.2;
      for (i = 0; i < 220; i++) {
        var p = i / 220; g.strokeStyle = 'rgba(' + Math.round(200 + 55 * p) + ',' + Math.round(150 + 60 * p) + ',' + Math.round(60 + 40 * p) + ',' + (.05 + .1 * Math.sin(p * Math.PI)) + ')';
        g.beginPath(); g.moveTo(-50, h * (.25 + p * .5));
        g.bezierCurveTo(w * .3, h * (.05 + p * .35), w * .6, h * (.95 - p * .4), w + 50, h * (.35 + p * .3)); g.stroke();
      }
      gr = g.createRadialGradient(w * .55, h * .5, 0, w * .55, h * .5, w * .6); gr.addColorStop(0, 'rgba(232,199,106,.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    } else if (style === 'ocean') { // deep sea light rays
      gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a4a6e'); gr.addColorStop(.5, '#03203a'); gr.addColorStop(1, '#000610');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (i = 0; i < 18; i++) {
        x = w * (.1 + r() * .8); var wd = 30 + r() * 120;
        gr = g.createLinearGradient(0, 0, 0, h * .9); gr.addColorStop(0, 'rgba(140,220,255,' + (.05 + r() * .07) + ')'); gr.addColorStop(1, 'rgba(140,220,255,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + wd, 0); g.lineTo(x + wd * 3 + 200, h); g.lineTo(x - 100, h); g.closePath(); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      for (i = 0; i < 120; i++) { g.fillStyle = 'rgba(200,240,255,' + (r() * .35) + ')'; g.beginPath(); g.arc(r() * w, h * .3 + r() * h * .7, r() * 2.4, 0, 7); g.fill(); }
    } else { // ember: warm abstract light field
      g.fillStyle = '#080404'; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (i = 0; i < 30; i++) {
        x = r() * w; y = h * (.4 + r() * .7); var rr = 60 + r() * 260;
        gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(255,' + Math.round(80 + r() * 90) + ',30,' + (.05 + r() * .1) + ')'); gr.addColorStop(1, 'rgba(255,80,20,0)');
        g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
      }
      g.globalCompositeOperation = 'source-over';
    }
    return c;
  }
  function artUrl(style) {
    var key = 'g4.art.' + style + '.v1';
    var u = localStorage.getItem(key);
    if (u) return u;
    u = paint(style, 1280, 720).toDataURL('image/jpeg', .9);
    try { localStorage.setItem(key, u); } catch (e) {}
    return u;
  }

  // ---------- apply ----------
  var famT = null;
  G4.applyWallpaper = function () {
    var c = G4.cfg, wall = $('#wall');
    var w = c.wallpaper || 'aurora';
    if (w === 'daily') w = 'nature'; // v1 setting maps to the gallery
    var photo = wall.querySelector('.photo'), art = wall.querySelector('.art');
    clearInterval(famT);
    var cls = 'w-' + (/^art:/.test(w) ? 'art' : (/^coll:/.test(w) ? 'nature' : w));
    wall.className = cls;
    photo.style.backgroundImage = ''; art.style.backgroundImage = '';
    if (/^art:/.test(w)) art.style.backgroundImage = 'url(' + artUrl(w.slice(4)) + ')';
    else if (/^coll:/.test(w)) photo.style.backgroundImage = 'url(' + G4.API + '/api/wallpaper/cimg?id=' + w.slice(5) + ')';
    else if (w === 'nature') {
      var id = c.wallNature || 'auto';
      var set = function () { var img = id === 'auto' ? gallery[0] : gallery.filter(function (x) { return x.id === id; })[0] || gallery[0]; if (img) photo.style.backgroundImage = 'url(' + G4.API + '/api/wallpaper/img?id=' + img.id + ')'; };
      if (gallery.length) set(); else loadGallery().then(set);
    } else if (w === 'photo' && c.wallPhoto) {
      // the family's photo needs the token; right after a boot the page may not have it yet
      var showPhoto = function () { if (G4.cfg.wallpaper === 'photo' && G4.cfg.wallPhoto === c.wallPhoto) photo.style.backgroundImage = 'url("' + G4.rawUrl(c.wallPhoto) + '")'; };
      if (G4.TOKEN) showPhoto(); else G4.tokenReady.then(showPhoto);
    }
    else if (w === 'family') {
      var list = [], i = 0;
      var next = function () { if (list.length) photo.style.backgroundImage = 'url("' + G4.rawUrl(list[i++ % list.length].path) + '")'; };
      G4.api('/api/fs/roots').then(function (r) {
        var up = (r.roots || []).filter(function (x) { return x.kind === 'uploads'; })[0];
        return up ? G4.api('/api/fs/list?path=' + encodeURIComponent(up.path)) : {};
      }).then(function (l) { list = (l.items || []).filter(function (x) { return x.kind === 'image'; }); if (!list.length) wall.className = 'w-aurora'; next(); famT = setInterval(next, 5 * 60000); });
    } else if (w === 'photo') wall.className = 'w-aurora';
  };
  function loadGallery() { return G4.api('/api/wallpaper/gallery', null, { timeout: 120000 }).then(function (r) { gallery = r.images || []; return gallery; }).catch(function () { return []; }); }

  // ---------- app light: dominant colours of the focused app's icon ----------
  var glowCache = {};
  function iconColors(id, cb) {
    if (glowCache[id]) return cb(glowCache[id]);
    var im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = function () {
      try {
        var c = document.createElement('canvas'); c.width = c.height = 24; var g = c.getContext('2d'); g.drawImage(im, 0, 0, 24, 24);
        var d = g.getImageData(0, 0, 24, 24).data, best = [], i;
        for (i = 0; i < d.length; i += 4) {
          var r = d[i], gg = d[i + 1], b = d[i + 2], a = d[i + 3];
          if (a < 200) continue;
          var mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = mx ? (mx - mn) / mx : 0;
          if (mx < 40 || (sat < .25 && mx > 225)) continue; // skip black/white backgrounds
          best.push([r, gg, b, sat * mx]);
        }
        best.sort(function (a, b2) { return b2[3] - a[3]; });
        var p = best[0] || null, q = best[Math.floor(best.length / 3)] || p;
        glowCache[id] = p ? ['rgba(' + p.slice(0, 3) + ',.55)', 'rgba(' + q.slice(0, 3) + ',.18)'] : null;
      } catch (e) { glowCache[id] = null; }
      cb(glowCache[id]);
    };
    im.onerror = function () { glowCache[id] = null; cb(null); };
    im.src = G4.img(id, 'large');
  }
  G4.appLight = function (id, fallback) {
    var a = $('#wall .glow.a'), b = $('#wall .glow.b');
    if (!a) return;
    var set = function (cols) {
      cols = cols || (fallback ? [hexA(fallback[0], .5), hexA(fallback[0], .14)] : null);
      if (!cols) { a.classList.remove('on'); b.classList.remove('on'); return; }
      a.style.setProperty('--g1', cols[0]); a.style.setProperty('--g2', cols[1]);
      b.style.setProperty('--g1', cols[1]); b.style.setProperty('--g2', 'transparent');
      a.classList.add('on'); b.classList.add('on');
    };
    if (id && !/^com\.webos\.app\.hdmi/.test(id)) iconColors(id, set); else set(null);
  };
  function hexA(c, al) {
    var m = /^#?([0-9a-f]{6})$/i.exec(c || '');
    if (m) { var n = parseInt(m[1], 16); return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + al + ')'; }
    if (/^rgb\(/.test(c)) return c.replace('rgb(', 'rgba(').replace(')', ',' + al + ')');
    if (/^hsl\(/.test(c)) return c.replace('hsl(', 'hsla(').replace(')', ',' + al + ')');
    return null;
  }

  // ---------- visual picker ----------
  G4.wallpaperPicker = function () {
    Promise.all([loadGallery(), loadColl()]).then(function () {
      var saved = { wallpaper: G4.cfg.wallpaper, wallNature: G4.cfg.wallNature };
      var foot = G4.h('div', 'wpfoot', '<span class="cr"></span><span class="more">▼ ' + G4.esc(t('wp_more')) + '</span>');
      var previewing = null, skipClick = false;
      var grid = G4.h('div', 'wpgrid'), cur = G4.cfg.wallpaper || 'aurora';
      // OK on a card = full-screen preview; OK again = apply; Back = return to the grid
      function card(label, sub, bg, spec, credit) {
        var on = spec.wallpaper === cur && (spec.wallpaper !== 'nature' || (G4.cfg.wallNature || 'auto') === spec.wallNature);
        var e = G4.h('div', 'wp' + (on ? ' on' : ''), '<span>' + G4.esc(label) + (sub ? '<small>' + G4.esc(sub) + '</small>' : '') + '</span>');
        if (bg) e.style.backgroundImage = bg;
        G4.f(e, function () {
          if (skipClick) { skipClick = false; return; } // the OK that committed a preview
          if (spec.wallpaper === 'photo' && !G4.cfg.wallPhoto) { G4.toast(t('wp_photoHint'), 'image'); return; }
          Object.assign(G4.cfg, spec); G4.applyWallpaper();
          previewing = { e: e, spec: spec };
          document.body.classList.add('wp-preview');
          G4.toast(t('wp_previewHint'), 'image');
        });
        e.addEventListener('focus', function () { foot.querySelector('.cr').textContent = label + (credit ? ' — ' + credit : ''); });
        grid.appendChild(e);
      }
      function sec(txt) { grid.appendChild(G4.h('h5', '', G4.esc(txt))); }
      sec(t('wp_nature'));
      card(t('wp_daily'), t('wp_auto'), gallery[0] ? 'url(' + G4.API + '/api/wallpaper/img?thumb=1&id=' + gallery[0].id + ')' : '', { wallpaper: 'nature', wallNature: 'auto' });
      gallery.slice(0, 11).forEach(function (img) { card(t('wp_natureItem') + ' • ' + arDate(img.id), img.title, 'url(' + G4.API + '/api/wallpaper/img?thumb=1&id=' + img.id + ')', { wallpaper: 'nature', wallNature: img.id }, img.copyright); });
      [['saudi', 'wp_saudi'], ['desert', 'wp_desert'], ['space', 'wp_space']].forEach(function (c) {
        if (!coll[c[0]].length) return;
        sec(t(c[1]));
        coll[c[0]].forEach(function (x) { card(x.name, x.license, 'url(' + G4.API + '/api/wallpaper/cimg?thumb=1&id=' + x.id + ')', { wallpaper: 'coll:' + x.id }, '© ' + x.artist + ' — ' + x.license + ' (Wikimedia Commons)'); });
      });
      sec(t('wp_art'));
      ART.forEach(function (s) { card(t('art_' + s), t('wp_artSub'), 'url(' + artUrl(s) + ')', { wallpaper: 'art:' + s }); });
      sec(t('wp_calm'));
      card(t('w_aurora'), t('wp_motion'), 'radial-gradient(40% 50% at 30% 40%, rgba(232,199,106,.5), transparent), radial-gradient(40% 50% at 70% 60%, rgba(70,120,255,.5), #000)', { wallpaper: 'aurora' });
      card(t('w_black'), 'OLED', 'linear-gradient(#000,#000)', { wallpaper: 'black' });
      sec(t('wp_mine'));
      card(t('wp_family'), '', 'linear-gradient(135deg,#3a2a10,#111)', { wallpaper: 'family' });
      card(t('w_photo'), '', G4.cfg.wallPhoto ? 'url("' + G4.rawUrl(G4.cfg.wallPhoto) + '")' : 'linear-gradient(135deg,#222,#111)', { wallpaper: 'photo' });
      var box = G4.h('div', ''); box.appendChild(grid); box.appendChild(foot);
      var restore = function () { Object.assign(G4.cfg, saved); G4.applyWallpaper(); };
      var d = G4.dialog(t('wallpaper'), box, [{ label: t('close'), run: function () { if (!committed) restore(); } }], {
        onBack: function () {
          if (previewing) { document.body.classList.remove('wp-preview'); restore(); var e0 = previewing.e; previewing = null; G4.focus(e0); return true; }
          restore(); return false;
        }
      });
      var committed = false;
      d.classList.add('wide');
      // second OK while previewing = apply
      d._commit = function () {
        if (!previewing) return false;
        committed = true; skipClick = true; saved = { wallpaper: previewing.spec.wallpaper, wallNature: previewing.spec.wallNature || G4.cfg.wallNature };
        G4.save(previewing.spec);
        grid.querySelectorAll('.wp').forEach(function (x) { x.classList.remove('on'); }); previewing.e.classList.add('on');
        document.body.classList.remove('wp-preview'); var e1 = previewing.e; previewing = null;
        G4.toast(t('applied'), 'check'); G4.focus(e1);
        return true;
      };
    });
  };
  document.addEventListener('keydown', function (e) {
    if (e.keyCode !== 13 || !document.body.classList.contains('wp-preview')) return;
    var d = G4.$('#dlg'); if (d._commit && d._commit()) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  G4._oldPicker = function () {
    loadGallery().then(function () {
      var grid = G4.h('div', 'wpgrid'), cur = G4.cfg.wallpaper || 'aurora';
      function card(label, bg, on, pick) {
        var e = G4.h('div', 'wp' + (on ? ' on' : ''), '<span>' + G4.esc(label) + '</span>');
        if (bg) e.style.backgroundImage = bg;
        G4.f(e, function () { pick(); grid.querySelectorAll('.wp').forEach(function (x) { x.classList.remove('on'); }); e.classList.add('on'); G4.applyWallpaper(); });
        grid.appendChild(e);
      }
      grid.appendChild(G4.h('h5', '', G4.esc(t('wp_nature'))));
      card(t('wp_daily'), gallery[0] ? 'url(' + G4.API + '/api/wallpaper/img?thumb=1&id=' + gallery[0].id + ')' : '', cur === 'nature' && (G4.cfg.wallNature || 'auto') === 'auto', function () { G4.save({ wallpaper: 'nature', wallNature: 'auto' }); });
      gallery.slice(0, 15).forEach(function (img) {
        card(img.title, 'url(' + G4.API + '/api/wallpaper/img?thumb=1&id=' + img.id + ')', cur === 'nature' && G4.cfg.wallNature === img.id, function () { G4.save({ wallpaper: 'nature', wallNature: img.id }); });
      });
      grid.appendChild(G4.h('h5', '', G4.esc(t('wp_art'))));
      ART.forEach(function (s) { card(t('art_' + s), 'url(' + artUrl(s) + ')', cur === 'art:' + s, function () { G4.save({ wallpaper: 'art:' + s }); }); });
      grid.appendChild(G4.h('h5', '', G4.esc(t('wp_calm'))));
      card(t('w_aurora'), 'radial-gradient(40% 50% at 30% 40%, rgba(232,199,106,.5), transparent), radial-gradient(40% 50% at 70% 60%, rgba(70,120,255,.5), #000)', cur === 'aurora', function () { G4.save({ wallpaper: 'aurora' }); });
      card(t('w_black'), 'linear-gradient(#000,#000)', cur === 'black', function () { G4.save({ wallpaper: 'black' }); });
      grid.appendChild(G4.h('h5', '', G4.esc(t('wp_mine'))));
      card(t('wp_family'), 'linear-gradient(135deg,#3a2a10,#111)', cur === 'family', function () { G4.save({ wallpaper: 'family' }); });
      card(t('w_photo'), G4.cfg.wallPhoto ? 'url("' + G4.rawUrl(G4.cfg.wallPhoto) + '")' : 'linear-gradient(135deg,#222,#111)', cur === 'photo', function () { if (!G4.cfg.wallPhoto) G4.toast(t('wp_photoHint'), 'image'); else G4.save({ wallpaper: 'photo' }); });
      var d = G4.dialog(t('wallpaper'), grid, [{ label: t('close') }]);
      d.classList.add('wide');
    });
  };
})();
