/* G4 diagnostics client — silent and local. Loaded before every other script so it sees all errors.
   Sends small batches to the service on loopback (POST /api/diag, no token needed), which aggregates them into a bounded
   ring log. Never records typed text, titles, file names or URLs with queries. */
(function () {
  'use strict';
  var API = 'http://127.0.0.1:8765', VER = '2.2.0', T0 = Date.now();
  var q = [], seen = {}, flushT = null, svcUp = false, bootFails = 0, bootSent = false;
  var lat = [], st = { keys: 0, keyMax: 0, longTasks: 0, longMax: 0 }, warned = {};

  function base(f) { f = String(f || ''); var i = f.indexOf('/com.g4dev.home/'); return i >= 0 ? f.slice(i + 16) : f.replace(/^.*\//, '').replace(/\?.*$/, ''); }
  function stackBase(s) { return String(s || '').split('\n').slice(0, 6).map(function (l) { return l.replace(/\(?(file|https?):\/\/[^\s)]*\/([^\/\s)]+)\)?/g, '$2').trim(); }).join(' | ').slice(0, 600); }
  function cleanPath(p) { return String(p || '').split('?')[0].replace(/^https?:\/\/[^\/]+/, '').slice(0, 80); }
  function ctx(extra) {
    var c = { upS: Math.round((Date.now() - T0) / 1000), vis: document.visibilityState };
    try {
      var G4 = window.G4;
      if (G4) {
        if (G4.current) c.page = G4.current();
        if (G4.overlays) c.overlays = G4.overlays.length;
        if (G4.isKids) c.kids = !!G4.isKids();
        var p = document.getElementById('player'); c.player = !!(p && p.classList.contains('on'));
        c.ambient = !!(document.body && document.body.classList.contains('amb'));
      }
      var a = document.activeElement;
      if (a && a !== document.body) {
        var id = a.dataset && a.dataset.id && /^[\w.-]{1,60}$/.test(a.dataset.id) ? '#' + a.dataset.id : '';
        c.focus = String(a.className || a.tagName).slice(0, 40) + id;
        var row = a.closest && a.closest('[data-row]'); if (row) c.row = row.dataset.row;
      }
      if (performance.memory) c.heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576);
    } catch (e) {}
    for (var k in extra || {}) if (extra[k] !== undefined) c[k] = extra[k];
    return c;
  }
  function rec(kind, sev, msg, extra) {
    extra = extra || {};
    var key = kind + '|' + String(msg).slice(0, 120) + '|' + (extra.file ? extra.file + ':' + extra.line : (extra.path || extra.appId || ''));
    var s = seen[key];
    if (s && Date.now() - s.t < 600000) { if (s.sent) s.pending++; else s.ev.n++; return; } // repeats: count only
    var ev = { kind: kind, sev: sev, msg: String(msg).slice(0, 300), ver: VER, ctx: ctx(extra), n: 1 };
    seen[key] = { t: Date.now(), ev: ev, sent: false, pending: 0 };
    q.push(ev); if (q.length > 80) q.shift();
    schedule(sev === 'high' ? 1500 : 8000);
  }
  function schedule(ms) { if (!flushT) flushT = setTimeout(flush, ms); }
  // only the real TV page (file://) reports; dev previews over http:// must not write into the TV's log (?diag=1 forces it)
  var ON = location.protocol === 'file:' || /[?&]diag=1/.test(location.search);
  function post(path, body, cb) {
    if (!ON) { if (cb) cb(true); return; }
    try {
      var x = new XMLHttpRequest();
      x.open('POST', API + path); x.timeout = 8000;
      x.setRequestHeader('Content-Type', 'text/plain'); // simple request: no CORS preflight from file://
      x.onload = function () { if (cb) cb(x.status === 200); };
      x.onerror = x.ontimeout = function () { if (cb) cb(false); };
      x.send(JSON.stringify(body));
    } catch (e) { if (cb) cb(false); }
  }
  function flush() {
    flushT = null;
    var now = Date.now();
    for (var k in seen) {
      var s = seen[k];
      if (s.sent && s.pending) { var e = JSON.parse(JSON.stringify(s.ev)); e.n = s.pending; s.pending = 0; q.push(e); }
      if (now - s.t > 600000 && !s.pending) delete seen[k];
    }
    if (!q.length) return;
    var batch = q.splice(0, 40);
    post('/api/diag', { events: batch }, function (ok) {
      if (ok) { batch.forEach(function (e) { for (var k in seen) if (seen[k].ev === e) seen[k].sent = true; }); if (q.length) schedule(2000); }
      else { q = batch.concat(q).slice(-80); schedule(15000); }
    });
  }
  function bootGrace() { return !svcUp && Date.now() - T0 < 300000; }
  function isNetErr(m) { return /Failed to fetch|NetworkError|ERR_CONNECTION|Load failed|aborted/i.test(String(m)); }

  // ---------- errors ----------
  window.addEventListener('error', function (e) {
    var tg = e.target;
    if (tg && tg !== window && tg.tagName) { // resource load error (capture phase; does not bubble)
      var src = tg.currentSrc || tg.src || tg.href || '';
      if (bootGrace()) { bootFails++; return; }
      if (tg.tagName === 'SCRIPT' || tg.tagName === 'LINK') rec('res-fail', 'high', 'failed to load ' + base(src), { path: cleanPath(src) });
      else if (tg.tagName === 'IMG' && /:8765\/(icon|api\/inputicon)/.test(src)) rec('icon-fail', 'low', 'icon failed to load', { path: cleanPath(src).replace(/\/icon\/.*/, '/icon/*'), appId: decodeURIComponent((src.match(/\/icon\/([^?]+)/) || [])[1] || '') });
      return;
    }
    rec('js-error', 'high', e.message || 'error', { file: base(e.filename), line: e.lineno, col: e.colno, stack: e.error ? stackBase(e.error.stack) : '' });
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason, m = r && r.message ? r.message : String(r);
    if (isNetErr(m) && bootGrace()) { bootFails++; return; }
    rec(isNetErr(m) ? 'net-fail' : 'promise', isNetErr(m) ? 'low' : 'medium', m, { stack: r && r.stack ? stackBase(r.stack) : '' });
  });

  // ---------- responsiveness: long tasks and key -> rendered frame ----------
  try {
    new PerformanceObserver(function (list) {
      list.getEntries().forEach(function (en) {
        var d = Math.round(en.duration); st.longTasks++; if (d > st.longMax) st.longMax = d;
        var pg = window.G4 && G4.current ? G4.current() : '?';
        if (res && en.startTime >= res.at && en.startTime - res.at < 3000) { res.long += d; if (d > res.max) res.max = d; }
        if (d >= 2000) rec('hang', 'high', 'main thread blocked for ' + (Math.round(d / 100) / 10) + ' s on ' + pg, { ms: d });
        else if (d >= 400 && Date.now() - T0 > 20000) rec('long-task', 'low', 'long task on ' + pg, { ms: d });
      });
    }).observe({ entryTypes: ['longtask'] });
  } catch (e) {}
  document.addEventListener('keydown', function (e) {
    var t0 = e.timeStamp || performance.now(), code = e.keyCode;
    if (code === 1536 || code === 1537) return; // Magic Remote pointer shown/hidden: not a key press (not measured, still delivered)
    st.keys++;
    if (performance.now() < 15000) return; // page still starting (the power key that woke the TV lands here)
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      var d = Math.round(performance.now() - t0);
      lat.push(d); if (lat.length > 200) lat.shift();
      if (d > st.keyMax) st.keyMax = d;
      if (d >= 350 && document.visibilityState === 'visible') rec('slow-key', d >= 1000 ? 'medium' : 'low', 'slow response to remote key on ' + (window.G4 && G4.current ? G4.current() : '?'), { ms: d, key: code });
    }); });
  }, true);
  function pct(p) { if (!lat.length) return null; var s = lat.slice().sort(function (a, b) { return a - b; }); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; }

  // ---------- return to G4 from an app: first frame + long tasks in the next 3 s (2.2, measures the "return pause") ----------
  var res = null;
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || performance.now() < 15000) return;
    var r = res = { at: performance.now(), long: 0, max: 0, frame: null };
    requestAnimationFrame(function () { requestAnimationFrame(function () { r.frame = Math.round(performance.now() - r.at); }); });
    setTimeout(function () {
      st.resumes = (st.resumes || 0) + 1;
      var worst = Math.max(r.frame || 0, r.max);
      if (worst > (st.resumeMax || 0)) st.resumeMax = worst;
      var emitted = window.G4 && G4.data && G4.data.appsEmitAt && G4.data.appsEmitAt >= Date.now() - 3500;
      if ((r.frame || 0) >= 250 || r.max >= 400) rec('slow-resume', 'low', 'slow return to G4 Home', { frameMs: r.frame, longMs: r.long, longMax: r.max, rowsRebuilt: !!emitted });
      if (res === r) res = null;
    }, 3000);
  });

  // ---------- heartbeat (service detects a frozen page when it stops) ----------
  var hbBoot = true;
  function heartbeat() {
    var heap = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
    var nodes = document.getElementsByTagName('*').length;
    post('/api/diag/hb', { vis: document.visibilityState, boot: hbBoot, stats: { keys: st.keys, keyP50: pct(0.5), keyP95: pct(0.95), keyMax: st.keyMax, longTasks: st.longTasks, longMax: st.longMax, heapMB: heap, nodes: nodes } }, function (ok) { if (ok) hbBoot = false; });
    st.keyMax = 0; st.longMax = 0;
    if (heap && heap > 80 && !warned.heap) { warned.heap = 1; rec('ui-heap-high', 'medium', 'JS heap above 80 MB', { heapMB: heap, nodes: nodes }); }
    if (nodes > 6000 && !warned.dom) { warned.dom = 1; rec('dom-large', 'low', 'DOM above 6000 nodes', { nodes: nodes }); }
  }
  setInterval(function () { if (document.visibilityState === 'visible') heartbeat(); }, 60000);
  document.addEventListener('visibilitychange', heartbeat);

  // ---------- API for the app ----------
  window.G4D = {
    rec: rec,
    exc: function (e, where) { rec('js-error', 'high', (e && e.message) || String(e), { file: where || '', stack: e && e.stack ? stackBase(e.stack) : '' }); },
    bootGrace: bootGrace,
    svc: function (ok) {
      if (!ok || svcUp) return;
      svcUp = true;
      if (!bootSent) {
        bootSent = true;
        var nav = performance.timing || {};
        rec('ui-boot', 'info', 'page start', { svcWaitMs: Date.now() - T0, loadMs: nav.loadEventEnd && nav.navigationStart ? nav.loadEventEnd - nav.navigationStart : null, fails: bootFails });
        heartbeat();
      }
    },
    apiFail: function (path, status, err) {
      if (!status && bootGrace()) { bootFails++; return; }
      rec(status ? 'api-fail' : 'net-fail', status >= 500 || status === 403 ? 'medium' : 'low', (status ? 'HTTP ' + status : 'no answer') + ' ' + cleanPath(path) + (err ? ': ' + String(err).slice(0, 120) : ''), { path: cleanPath(path), status: status || 0 });
    },
    stats: function () { return { keys: st.keys, keyP50: pct(0.5), keyP95: pct(0.95), longTasks: st.longTasks, bootFails: bootFails, svcUp: svcUp, queued: q.length, resumes: st.resumes || 0, resumeMaxMs: st.resumeMax || 0 }; },
    flush: flush
  };
})();
