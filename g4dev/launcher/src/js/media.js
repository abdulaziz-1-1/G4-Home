/* Media: USB / internal / phone uploads browser + hardware video/audio player + photo viewer */
(function () {
  'use strict';
  var $ = G4.$, t = G4.t, el, body, crumbs, cwd = null, items = [], roots = [];
  var ICON = { dir: 'folder', video: 'video', audio: 'music', image: 'image', subtitle: 'file', ipk: 'pkg', doc: 'file', file: 'file' };

  // WAM renderers are sandboxed to the app folder: file:// outside it (uploads, USB, internal
  // storage) fails silently. Everything is served by the root service over HTTP (with Range).
  function rawUrl(p) { return G4.API + '/api/fs/raw?path=' + encodeURIComponent(p); }
  G4.mediaUrl = rawUrl;

  // recently played (per TV, newest first)
  function recents() { try { return JSON.parse(localStorage.getItem('g4.media.recent') || '[]'); } catch (e) { return []; } }
  function remember(o, pos, dur) {
    if (!o.path) return;
    var r = recents().filter(function (x) { return x.path !== o.path; });
    r.unshift({ path: o.path, title: o.title, kind: o.kind, pos: pos, dur: dur, at: Date.now() });
    localStorage.setItem('g4.media.recent', JSON.stringify(r.slice(0, 12)));
  }
  G4._mediaRemember = remember;
  // video poster frames, captured once on the TV and cached
  var thumbQ = [], thumbBusy = false;
  function videoThumb(path, cb) {
    var key = 'g4.thumb.' + path, c = localStorage.getItem(key);
    if (c) return cb(c);
    thumbQ.push([path, cb]); pump();
  }
  function pump() {
    if (thumbBusy || !thumbQ.length) return;
    thumbBusy = true;
    var job = thumbQ.shift(), v = document.createElement('video'), done = false;
    var finish = function (url) { if (done) return; done = true; try { v.removeAttribute('src'); v.load(); } catch (e) {} thumbBusy = false; if (url) { try { localStorage.setItem('g4.thumb.' + job[0], url); } catch (e) {} } job[1](url); setTimeout(pump, 200); };
    v.muted = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
    v.addEventListener('loadedmetadata', function () { v.currentTime = Math.min(12, (v.duration || 20) * 0.15); });
    v.addEventListener('seeked', function () { try { var c = document.createElement('canvas'); c.width = 384; c.height = 216; c.getContext('2d').drawImage(v, 0, 0, 384, 216); finish(c.toDataURL('image/jpeg', .75)); } catch (e) { finish(null); } });
    v.addEventListener('error', function () { finish(null); });
    setTimeout(function () { finish(null); }, 9000);
    v.src = rawUrl(job[0]);
  }
  function mediaTile(it, opts) {
    opts = opts || {};
    var tl = G4.tile({ title: it.title || it.name, glyph: it.kind === 'audio' ? 'music' : (it.kind === 'image' ? 'image' : 'video'), colors: ['#1b1b20', '#0b0b0d'], cls: 'mtile',
      onClick: function () { activate({ path: it.path, name: it.title || it.name, kind: it.kind }, 0, opts.list); } });
    var card = tl.querySelector('.card');
    card.insertAdjacentHTML('beforeend', '<span class="kind">' + G4.esc(t('k_' + it.kind) || it.kind) + '</span>');
    if (it.kind === 'image') { card.style.backgroundImage = 'url("' + rawUrl(it.path) + '")'; card.querySelector('.glyph') && card.querySelector('.glyph').remove(); }
    if (it.kind === 'video') videoThumb(it.path, function (u) { if (u) { card.style.backgroundImage = 'url(' + u + ')'; var g = card.querySelector('.glyph'); if (g) g.innerHTML = '<span class="playic">▶</span>'; } });
    if (opts.progress) card.insertAdjacentHTML('beforeend', '<span class="prog2" style="width:' + Math.round(100 * opts.progress) + '%"></span>');
    tl._info = { heroTitle: it.title || it.name };
    return tl;
  }
  function renderRoots() {
    cwd = null;
    crumbs.innerHTML = '<b>' + G4.esc(t('sources')) + '</b>';
    body.innerHTML = '<div class="empty">' + G4.icon('refresh') + G4.esc(t('loading')) + '</div>';
    G4.api('/api/fs/roots').then(function (r) {
      roots = (r && r.roots) || [];
      body.innerHTML = '';
      // continue watching
      var rec = recents().filter(function (x) { return x.kind === 'video' && x.dur && x.pos > 15 && x.pos < x.dur - 30; }).slice(0, 8);
      if (rec.length) {
        var r1 = G4.h('div', 'row mrow', '<h3>' + G4.esc(t('continueWatching')) + '</h3><div class="rowview"><div class="track"></div></div>');
        var tr1 = r1.querySelector('.track'); tr1.dataset.row = 'cont';
        rec.forEach(function (x) { tr1.appendChild(mediaTile(x, { progress: x.pos / x.dur })); });
        body.appendChild(r1);
      }
      // sent from the phone (latest first)
      var up = roots.filter(function (x) { return x.kind === 'uploads'; })[0];
      var r2 = G4.h('div', 'row mrow hidden', '<h3>' + G4.esc(t('sentFromPhone')) + ' <small>' + G4.esc(t('phoneHint')) + '</small></h3><div class="rowview"><div class="track"></div></div>');
      var tr2 = r2.querySelector('.track'); tr2.dataset.row = 'sent';
      body.appendChild(r2);
      if (up) G4.api('/api/fs/list?path=' + encodeURIComponent(up.path)).then(function (l) {
        var items = (l.items || []).filter(function (x) { return /video|audio|image/.test(x.kind); }).sort(function (a, b) { return b.mtime - a.mtime; }).slice(0, 12);
        if (!items.length) return;
        r2.classList.remove('hidden');
        items.forEach(function (x) { tr2.appendChild(mediaTile({ path: x.path, name: x.name, title: x.name.replace(/\.[^.]+$/, ''), kind: x.kind }, { list: items })); });
      });
      body.insertAdjacentHTML('beforeend', '<div class="row mrow"><h3>' + G4.esc(t('sources')) + '</h3></div>');
      var tr = G4.h('div', 'fgrid');
      tr.dataset.row = 'roots';
      roots.forEach(function (x) {
        var name = x.kind === 'usb' ? t('usb') + ' ' + x.name.replace('USB ', '') : t(x.kind);
        var it = G4.h('div', 'fitem k-dir', '<div class="th">' + G4.icon(x.kind === 'usb' ? 'usb' : (x.kind === 'uploads' ? 'phone' : 'folder')) + '</div><div class="nm">' + G4.esc(name) + '</div><div class="sz">' + (x.free ? G4.bytes(x.free) + ' ' + G4.esc(t('free')) : '') + '</div>');
        G4.f(it, function () { open(x.path); });
        tr.appendChild(it);
      });
      body.appendChild(tr);
      if (!roots.some(function (x) { return x.kind === 'usb'; })) body.insertAdjacentHTML('beforeend', '<div class="empty" style="padding-top:20px">' + G4.icon('usb') + G4.esc(t('noUsb')) + '</div>');
      if (G4.current() === 'media') G4.focus(body.querySelector('.f'));
      crumbs.innerHTML = '';
    }).catch(function () { body.innerHTML = '<div class="empty">' + G4.icon('x') + G4.esc(t('error')) + '</div>'; });
  }
  function open(path) {
    body.innerHTML = '<div class="empty">' + G4.icon('refresh') + G4.esc(t('loading')) + '</div>';
    G4.api('/api/fs/list?path=' + encodeURIComponent(path)).then(function (r) {
      if (!r || !r.returnValue) { body.innerHTML = '<div class="empty">' + G4.icon('x') + G4.esc((r && r.errorText) || t('error')) + '</div>'; return; }
      cwd = r; items = r.items;
      var root = roots.filter(function (x) { return path.indexOf(x.path) === 0; }).sort(function (a, b) { return b.path.length - a.path.length; })[0];
      var rel = root ? path.slice(root.path.length) : path;
      crumbs.innerHTML = '<span>' + G4.esc(t('sources')) + '</span> › <b>' + G4.esc(root ? (root.kind === 'usb' ? t('usb') : t(root.kind)) : '') + '</b>' + (rel ? ' › ' + G4.esc(rel.replace(/^\//, '').split('/').join(' › ')) : '');
      body.innerHTML = '';
      if (!items.length) { body.innerHTML = '<div class="empty">' + G4.icon('folder') + G4.esc(t('emptyDir')) + '</div>'; return; }
      var g = G4.h('div', 'fgrid'); g.dataset.row = 'files';
      items.slice(0, 600).forEach(function (it, idx) {
        var ext = it.dir ? '' : (it.name.split('.').pop() || '').slice(0, 5).toUpperCase();
        var th = it.kind === 'image' && it.size < 12 * 1024 * 1024 ? '<img loading="lazy" decoding="async" src="' + rawUrl(it.path) + '">' : G4.icon(ICON[it.kind] || 'file');
        var e = G4.h('div', 'fitem k-' + it.kind, '<div class="th">' + th + (ext ? '<span class="ext">' + G4.esc(ext) + '</span>' : '') + '</div><div class="nm">' + G4.esc(it.name) + '</div><div class="sz">' + (it.dir ? '' : G4.bytes(it.size)) + '</div>');
        G4.f(e, function () { activate(it, idx); }, function () { itemMenu(it); });
        g.appendChild(e);
      });
      body.appendChild(g);
      G4.focus(g.querySelector('.f'));
    });
  }
  G4.openPath = function (p) { open(p); };
  function activate(it, idx, list) {
    if (list && it.kind === 'image') return G4.viewImages(list.filter(function (x) { return x.kind === 'image'; }), it);
    if (it.dir) return open(it.path);
    if (it.kind === 'video' || it.kind === 'audio') return G4.play({ path: it.path, title: it.name, kind: it.kind, list: items.filter(function (x) { return x.kind === it.kind; }) });
    if (it.kind === 'image') return G4.viewImages(items.filter(function (x) { return x.kind === 'image'; }), it);
    if (it.kind === 'ipk') return G4.confirm(t('install'), it.name, function () { G4.api('/api/store/install', { file: it.path }).then(function (r) { G4.toast(r.returnValue ? t('installing') + '…' : (r.errorText || t('failed')), 'download'); }); });
    G4.toast(it.name, 'file');
  }
  function itemMenu(it) {
    var m = [];
    if (it.kind === 'image') m.push({ label: t('wallpaper'), icon: 'image', run: function () { G4.save({ wallpaper: 'photo', wallPhoto: it.path }); G4.applyLook(); G4.toast(t('applied')); } });
    if (it.kind === 'video' || it.kind === 'audio') m.push({ label: t('play'), icon: 'play', run: function () { activate(it); } });
    if (cwd && /\/g4data\/uploads/.test(it.path)) m.push({ label: t('remove'), icon: 'trash', run: function () { G4.api('/api/fs/delete', { path: it.path }).then(function () { open(cwd.path); }); } });
    m.push({ label: t('appInfo'), icon: 'info', sub: it.path + ' • ' + G4.bytes(it.size), run: function () {} });
    G4.menu(it.name, m);
  }

  // ---------- player ----------
  var pl, vid, osd, osdT, cur = null;
  function srtToVtt(s) { return 'WEBVTT\n\n' + s.replace(/\r/g, '').replace(/(\d+:\d+:\d+),(\d+)/g, '$1.$2'); }
  function showOsd() { osd.classList.remove('hide'); clearTimeout(osdT); osdT = setTimeout(function () { if (vid && !vid.paused) osd.classList.add('hide'); }, 3500); }
  function flash(ic) { var c = pl.querySelector('.center'); c.innerHTML = G4.icon(ic); c.classList.add('on'); setTimeout(function () { c.classList.remove('on'); }, 600); }
  function updOsd() {
    if (!vid || !cur) return;
    var d = vid.duration || 0;
    osd.querySelector('.bar i').style.width = (d ? 100 * vid.currentTime / d : 0) + '%';
    osd.querySelector('.cur').textContent = G4.dur(vid.currentTime);
    osd.querySelector('.tot').textContent = d ? G4.dur(d) : '--:--';
  }
  G4.play = function (o) {
    pl = $('#player');
    G4.stopPlayer(true);
    cur = o;
    var src = o.url || rawUrl(o.path);
    pl.innerHTML = '<video autoplay playsinline></video>' + (o.kind === 'audio' ? '<div class="art">' + G4.icon('music') + '<div style="font-size:34px;margin-top:20px">' + G4.esc(o.title) + '</div></div>' : '') +
      '<div class="center"></div><div class="osd"><div class="tt">' + G4.esc(o.title) + '</div><div class="tm"><span class="cur">0:00</span><div class="bar"><i></i></div><span class="tot">--:--</span></div><div class="help">' + G4.esc(t('seekHelp')) + '</div></div>';
    vid = pl.querySelector('video'); osd = pl.querySelector('.osd');
    vid.src = src;
    vid.addEventListener('timeupdate', updOsd);
    // resume where you stopped (per file), saved every few seconds
    var rkey = 'g4.pos.' + (o.path || o.url || '');
    var lastSave = 0;
    vid.addEventListener('loadedmetadata', function () {
      var pos = parseFloat(localStorage.getItem(rkey) || '0');
      if (pos > 15 && vid.duration && pos < vid.duration - 30) { vid.currentTime = pos; G4.toast(t('resumed') + ' ' + G4.dur(pos), 'play'); }
    });
    vid.addEventListener('timeupdate', function () {
      if (Date.now() - lastSave < 4000) return; lastSave = Date.now();
      if (vid.duration && vid.currentTime > vid.duration - 30) localStorage.removeItem(rkey); else localStorage.setItem(rkey, String(vid.currentTime));
      remember(o, vid.currentTime, vid.duration);
    });
    vid.addEventListener('ended', function () { next(1); });
    vid.addEventListener('error', function () { G4.toast(t('failed') + ': ' + o.title, 'x'); });
    // sidecar subtitles: same name .srt / .vtt
    if (o.path) {
      var base = o.path.replace(/\.[^.\/]+$/, '');
      G4.api('/api/fs/list?path=' + encodeURIComponent(o.path.replace(/\/[^\/]+$/, ''))).then(function (r) {
        var s = ((r && r.items) || []).filter(function (x) { return x.kind === 'subtitle' && x.path.indexOf(base) === 0 && /\.(srt|vtt)$/i.test(x.name); })[0];
        if (!s) return;
        return fetch(rawUrl(s.path)).then(function (x) { return x.text(); }).then(function (txt) {
          var blob = new Blob([/\.srt$/i.test(s.name) ? srtToVtt(txt) : txt], { type: 'text/vtt' });
          var tr = document.createElement('track'); tr.kind = 'subtitles'; tr.default = true; tr.src = URL.createObjectURL(blob); tr.srclang = 'ar';
          vid.appendChild(tr);
          setTimeout(function () { if (vid.textTracks[0]) vid.textTracks[0].mode = 'showing'; }, 300);
        });
      }).catch(function () {});
    }
    pl.classList.add('on');
    showOsd();
  };
  function next(dir) {
    if (!cur || !cur.list) return G4.stopPlayer();
    var i = cur.list.findIndex(function (x) { return x.path === cur.path; });
    var n = cur.list[i + dir];
    if (n) G4.play({ path: n.path, title: n.name, kind: cur.kind, list: cur.list }); else G4.stopPlayer();
  }
  G4.stopPlayer = function (silent) {
    var p = $('#player');
    if (vid) { try { vid.pause(); vid.removeAttribute('src'); vid.load(); } catch (e) {} }
    vid = null; cur = null;
    p.classList.remove('on'); p.innerHTML = '';
    imgList = null;
    if (!silent && G4.current() === 'media' && body) { var f = body.querySelector('.f'); if (f && document.activeElement === document.body) G4.focus(f); }
  };

  // ---------- image viewer ----------
  var imgList = null, imgIdx = 0, slideT = null;
  G4.viewImages = function (list, start) {
    pl = $('#player');
    G4.stopPlayer(true);
    imgList = list; imgIdx = Math.max(0, list.findIndex(function (x) { return x.path === start.path; }));
    pl.innerHTML = '<img class="view"><div class="osd"><div class="tt"></div><div class="help">◀ ▶ • OK ▶︎ / ❚❚ • ' + G4.esc(t('back')) + '</div></div>';
    osd = pl.querySelector('.osd');
    pl.classList.add('on');
    showImg();
  };
  function showImg() {
    var it = imgList[imgIdx];
    var im = pl.querySelector('img.view');
    im.onerror = function () { G4.toast(t('failed') + ': ' + it.name, 'x'); };
    im.src = rawUrl(it.path);
    osd.querySelector('.tt').textContent = it.name + '  (' + G4.num(imgIdx + 1) + '/' + G4.num(imgList.length) + ')';
    osd.classList.remove('hide'); clearTimeout(osdT); osdT = setTimeout(function () { osd.classList.add('hide'); }, 3000);
  }

  // player keys (higher priority than page nav)
  var prevEmit = null;
  function playerKeys(e) {
    var p = $('#player');
    if (!p || !p.classList.contains('on')) return prevEmit ? prevEmit(e) : false;
    var k = e.keyCode, rtl = document.documentElement.dir === 'rtl';
    if (k === 461 || k === 27 || k === 8 || k === 413) { G4.stopPlayer(); return true; }
    if (imgList) {
      if (k === 37 || k === 39) { var fwd = (k === 39) !== rtl; imgIdx = (imgIdx + (fwd ? 1 : -1) + imgList.length) % imgList.length; showImg(); }
      if (k === 13 || k === 415 || k === 19) { if (slideT) { clearInterval(slideT); slideT = null; G4.toast('❚❚'); } else { slideT = setInterval(function () { if (!imgList) { clearInterval(slideT); slideT = null; return; } imgIdx = (imgIdx + 1) % imgList.length; showImg(); }, 6000); G4.toast('▶'); } }
      return true;
    }
    if (!vid) return true;
    showOsd();
    if (k === 13 || k === 415 || k === 19 || k === 179) { if (vid.paused) { vid.play(); flash('play'); } else { vid.pause(); flash('pause'); } }
    else if (k === 37 || k === 39 || k === 412 || k === 417) { var f2 = k === 417 || (k === 39 && !rtl) || (k === 37 && rtl); vid.currentTime = Math.max(0, vid.currentTime + (f2 ? 10 : -10)); }
    else if (k === 38) vid.currentTime = Math.min(vid.duration || 1e9, vid.currentTime + 60);
    else if (k === 40) vid.currentTime = Math.max(0, vid.currentTime - 60);
    else if (k === 33) next(-1); else if (k === 34) next(1);
    return true;
  }
  setTimeout(function () { prevEmit = G4.emitKey; G4.emitKey = playerKeys; }, 0);

  G4.pages.media = {
    init: function () {
      el = $('#p-media');
      el.innerHTML = '<div class="scroller"><div class="ph"><div class="ptitle">' + G4.esc(t('media')) + '</div><div class="psub">USB • ' + G4.esc(t('internal')) + ' • ' + G4.esc(t('uploads')) + '</div></div><div class="crumbs"></div><div class="mbody"></div></div>';
      body = el.querySelector('.mbody'); crumbs = el.querySelector('.crumbs');
    },
    show: function (changed) { if (changed || !roots.length) { if (cwd) open(cwd.path); else renderRoots(); } },
    first: function () { return body && body.querySelector('.f'); },
    back: function () {
      if (!cwd) return false;
      var isRoot = roots.some(function (x) { return x.path === cwd.path; });
      if (isRoot || !cwd.parent) renderRoots(); else open(cwd.parent);
      return true;
    },
    hints: function () { return [['OK', t('open')], ['OK ⏱', t('appInfo')], [t('back'), '↑']]; }
  };
})();
