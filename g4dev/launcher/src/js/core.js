/* G4 Home core: api, state, i18n, icons, spatial navigation, overlays */
(function () {
  'use strict';
  var G4 = window.G4 = {};
  var API = 'http://127.0.0.1:8765';
  // the LAN token is generated per TV by the service; the UI fetches it over loopback
  var TOKEN = '';
  G4.API = API; G4.TOKEN = '';
  // After a TV reboot this page starts before the service: keep asking until the token arrives (a single failed
  // fetch used to leave the UI without a token for the whole day -> every setting/action answered 403).
  var D = window.G4D || { rec: function () {}, exc: function () {}, apiFail: function () {}, svc: function () {}, bootGrace: function () { return false; } };
  G4.diag = D;
  function fetchToken() {
    return fetch(API + '/api/token').then(function (r) { return r.json(); }).then(function (j) { if (!j || !j.token) throw new Error('no token'); TOKEN = G4.TOKEN = j.token; D.svc(true); return TOKEN; });
  }
  G4.tokenReady = new Promise(function (resolve) {
    var n = 0;
    (function attempt() { fetchToken().then(resolve).catch(function () { n++; setTimeout(attempt, Math.min(5000, 400 + n * 400)); }); })();
  });
  G4.refreshToken = function () { return fetchToken().catch(function () { return TOKEN; }); };
  // a file of the family (USB, internal storage, sent from the phone) as an <img>/<video>/CSS URL: needs the token in the
  // URL since 2.2.1 — a website could otherwise load it; diagnostics never log the query string
  G4.rawUrl = function (p) { return API + '/api/fs/raw?path=' + encodeURIComponent(p) + '&k=' + encodeURIComponent(TOKEN); };

  // ---------- tiny helpers ----------
  G4.$ = function (s, r) { return (r || document).querySelector(s); };
  G4.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  // write only when the value changes (avoids style recalc / paint on periodic refreshes)
  G4.setText = function (el, s) { if (el && el.textContent !== s) el.textContent = s; };
  G4.setHTML = function (el, s) { if (el && el._html !== s) { el.innerHTML = s; el._html = s; } };
  G4.h = function (tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  G4.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  // ---------- icons (inline SVG, stroke) ----------
  var P = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
    apps: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
    film: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 5v14M17 5v14M3 9.5h4M17 9.5h4M3 14.5h4M17 14.5h4"/>',
    bag: '<path d="M5.5 8h13l-1 12h-11z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M4.2 7.5l2.3 1.3M17.5 15.2l2.3 1.3M4.2 16.5l2.3-1.3M17.5 8.8l2.3-1.3"/><circle cx="12" cy="12" r="7.2"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/>',
    power: '<path d="M12 3.5v8"/><path d="M6.4 7.2a8 8 0 1 0 11.2 0"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    screenoff: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8 20h8M4 3l16 16"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    bolt: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.5 3.2 8.2 7.5 9.5 4.3-1.3 7.5-5 7.5-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.5 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.5-3.5-8.5s1-5.9 3.5-8.5z"/>',
    folder: '<path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    usb: '<path d="M12 3v14"/><circle cx="12" cy="19" r="2"/><path d="M12 13 8 10.5V8M12 11l4-2.5V6.5"/><rect x="6.8" y="5.5" width="2.4" height="2.4"/><circle cx="16" cy="5.5" r="1.2"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m20.5 16-5-5-8 8.5"/>',
    music: '<path d="M9 18.5V6l11-2v12.5"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="16.5" r="2.5"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="m16 10.5 5-3v9l-5-3"/>',
    file: '<path d="M6 3h8l4.5 4.5V21H6z"/><path d="M14 3v4.5h4.5"/>',
    pkg: '<path d="M12 3 4 7v10l8 4 8-4V7z"/><path d="m4 7 8 4 8-4M12 11v10"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
    star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
    eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 6.1A9.6 9.6 0 0 1 12 6c5 0 8.5 4.5 9.5 6-.5.8-1.6 2.3-3.2 3.6M6.4 7.5C4.6 8.9 3.3 10.7 2.5 12c1 1.5 4.5 6 9.5 6a9 9 0 0 0 4-.9"/><path d="M9.9 10a3 3 0 0 0 4.1 4.1"/>',
    eye: '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="3"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.5v.5"/>',
    download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9"/><path d="M19.5 4v5h-5"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    move: '<path d="M12 3v18M3 12h18M12 3 9 6M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
    play: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>',
    pause: '<path d="M7 4.5h3.5v15H7zM13.5 4.5H17v15h-3.5z" fill="currentColor"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
    thermo: '<path d="M14 14.5V5a2 2 0 0 0-4 0v9.5a4 4 0 1 0 4 0z"/>',
    memory: '<rect x="3" y="7" width="18" height="10" rx="1.5"/><path d="M7 7v10M11 7v10M15 7v10M3 17l-0 2.5M21 17v2.5"/>',
    gamepad: '<path d="M7.5 8h9a4.5 4.5 0 0 1 4.3 5.8l-1 3.3a2.3 2.3 0 0 1-4 .8L14 16h-4l-1.8 1.9a2.3 2.3 0 0 1-4-.8l-1-3.3A4.5 4.5 0 0 1 7.5 8z"/><path d="M8 10.5v3M6.5 12h3"/><circle cx="15.5" cy="11" r=".6"/><circle cx="17" cy="13" r=".6"/>',
    hdmi: '<path d="M3 8h18v5l-2 3H5l-2-3z"/><path d="M7 11h10"/>',
    tv: '<rect x="2.5" y="4.5" width="19" height="12.5" rx="2"/><path d="M8 20.5h8"/>',
    wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r=".8" fill="currentColor"/>',
    ethernet: '<rect x="5" y="4" width="14" height="12" rx="1.5"/><path d="M9 16v4h6v-4M9 8v2.5M12 8v2.5M15 8v2.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    lg: '<circle cx="12" cy="12" r="8.5"/><path d="M10 7.5v8h3"/><circle cx="14.6" cy="8.6" r=".7" fill="currentColor"/>',
    reload: '<path d="M4.5 12a7.5 7.5 0 0 1 12.8-5.3L19.5 9M19.5 4v5h-5M19.5 12a7.5 7.5 0 0 1-12.8 5.3L4.5 15M4.5 20v-5h5"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.5M9.5 10h.5M13 10h.5M16.5 10h.5M6 14h.5M8.5 14h7M17.5 14h.5"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.9 1.4-1.9-.5-1.2.3-2.6 1.7-2.6H17a4 4 0 0 0 4-4C21 7 17 3 12 3z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/>',
    remote: '<rect x="7.5" y="2.5" width="9" height="19" rx="4.5"/><circle cx="12" cy="8.5" r="2"/><path d="M10.5 14h3M10.5 17h3"/>',
    // weather
    w_sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    w_moon: '<path d="M19 14.5A8 8 0 1 1 9.5 5a6.5 6.5 0 0 0 9.5 9.5z"/>',
    w_cloud: '<path d="M7 18.5h10a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6 1.3A3.4 3.4 0 0 0 7 18.5z"/>',
    w_partly: '<path d="M8 4.5v1.5M3.5 9H5M4.8 5.8l1 1M12.2 5.8l-1 1"/><path d="M5.6 11.8a3.5 3.5 0 1 1 6.2-3"/><path d="M9 19h9a3.5 3.5 0 0 0 .3-7 4.8 4.8 0 0 0-9.2 1.1A3 3 0 0 0 9 19z"/>',
    w_rain: '<path d="M7 15.5h10a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6 1.3A3.4 3.4 0 0 0 7 15.5z"/><path d="M8.5 18.5 7.5 21M12.5 18.5l-1 2.5M16.5 18.5l-1 2.5"/>',
    w_storm: '<path d="M7 14.5h10a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6 1.3A3.4 3.4 0 0 0 7 14.5z"/><path d="m12.5 15-2.5 3.5h3L11 22"/>',
    w_fog: '<path d="M4 9h16M3 13h18M5 17h14"/>',
    w_snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>'
  };
  G4.icon = function (n, cls) { return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24">' + (P[n] || P.apps) + '</svg>'; };

  // ---------- i18n / formatting ----------
  G4.cfg = { lang: 'ar', numerals: 'arab', clock24: false, accent: 'gold', wallpaper: 'aurora', motion: true, favorites: [], hidden: [], order: [], shortcuts: {}, ambientMinutes: 3, homeRows: ['favorites', 'inputs', 'quick', 'recent'] };
  G4.t = function (k, vars) {
    var L = window.G4_I18N[G4.cfg.lang] || window.G4_I18N.ar;
    var s = L[k] !== undefined ? L[k] : (window.G4_I18N.en[k] !== undefined ? window.G4_I18N.en[k] : k);
    if (vars) Object.keys(vars).forEach(function (v) { s = s.replace('{' + v + '}', vars[v]); });
    return s;
  };
  G4.locale = function () { return G4.cfg.lang === 'ar' ? 'ar-SA-u-nu-' + (G4.cfg.numerals || 'arab') : 'en-US'; };
  G4.num = function (n, opts) { try { return Number(n).toLocaleString(G4.locale(), opts || {}); } catch (e) { return String(n); } };
  G4.time = function (d) {
    d = d || new Date();
    try { return d.toLocaleTimeString(G4.locale(), { hour: 'numeric', minute: '2-digit', hour12: !G4.cfg.clock24 }).replace(/\s?(ص|م|AM|PM)$/i, ''); } catch (e) { return d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); }
  };
  G4.ampm = function (d) { if (G4.cfg.clock24) return ''; var h = (d || new Date()).getHours(); return G4.cfg.lang === 'ar' ? (h < 12 ? 'ص' : 'م') : (h < 12 ? 'AM' : 'PM'); };
  G4.dateLong = function (d) { try { return (d || new Date()).toLocaleDateString(G4.cfg.lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-' + G4.cfg.numerals : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } };
  G4.hijri = function (d) { try { return (d || new Date()).toLocaleDateString((G4.cfg.lang === 'ar' ? 'ar-SA' : 'en-US') + '-u-ca-islamic-umalqura-nu-' + (G4.cfg.lang === 'ar' ? G4.cfg.numerals : 'latn'), { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } };
  G4.bytes = function (b) { if (!b && b !== 0) return '—'; var u = ['B', 'KB', 'MB', 'GB', 'TB'], i = 0; while (b >= 1024 && i < 4) { b /= 1024; i++; } return G4.num(b < 10 && i ? b.toFixed(1) : Math.round(b)) + ' ' + u[i]; };
  G4.dur = function (s) { s = Math.floor(s || 0); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + x).slice(-2); };
  G4.ago = function (sec) { var d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60); return (d ? G4.num(d) + G4.t('days') + ' ' : '') + G4.num(h) + G4.t('hours') + ' ' + G4.num(m) + G4.t('mins'); };
  var WX = { 0: ['w_sun', 'صافٍ', 'Clear'], 1: ['w_partly', 'صافٍ غالبًا', 'Mostly clear'], 2: ['w_partly', 'غائم جزئيًا', 'Partly cloudy'], 3: ['w_cloud', 'غائم', 'Cloudy'], 45: ['w_fog', 'ضباب', 'Fog'], 48: ['w_fog', 'ضباب', 'Fog'],
    51: ['w_rain', 'رذاذ', 'Drizzle'], 53: ['w_rain', 'رذاذ', 'Drizzle'], 55: ['w_rain', 'رذاذ', 'Drizzle'], 61: ['w_rain', 'مطر خفيف', 'Light rain'], 63: ['w_rain', 'مطر', 'Rain'], 65: ['w_rain', 'مطر غزير', 'Heavy rain'],
    71: ['w_snow', 'ثلج', 'Snow'], 73: ['w_snow', 'ثلج', 'Snow'], 75: ['w_snow', 'ثلج', 'Snow'], 80: ['w_rain', 'زخات', 'Showers'], 81: ['w_rain', 'زخات', 'Showers'], 82: ['w_rain', 'زخات قوية', 'Heavy showers'],
    95: ['w_storm', 'عاصفة رعدية', 'Thunderstorm'], 96: ['w_storm', 'عاصفة رعدية', 'Thunderstorm'], 99: ['w_storm', 'عاصفة رعدية', 'Thunderstorm'] };
  G4.wx = function (code, day) { var w = WX[code] || WX[3]; var ic = w[0] === 'w_sun' && day === false ? 'w_moon' : w[0]; return { icon: ic, text: G4.cfg.lang === 'ar' ? w[1] : w[2] }; };

  // ---------- backend ----------
  var svcOk = true, waking = false;
  function wakeService() {
    if (waking) return; waking = true;
    G4.luna('luna://com.g4dev.service/ping', {}, function () { waking = false; });
    setTimeout(function () { waking = false; }, 8000);
  }
  G4.api = function (path, body, opts) {
    opts = opts || {};
    if (!TOKEN && body && !opts._t) {
      var wait = new Promise(function (res) { setTimeout(res, opts.timeout || 20000); });
      return Promise.race([G4.tokenReady, wait]).then(function () { return G4.api(path, body, Object.assign({}, opts, { _t: 1 })); });
    }
    var init = { method: body ? 'POST' : 'GET', headers: { 'X-G4-Token': TOKEN } };
    if (body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
    var ctl = window.AbortController ? new AbortController() : null;
    if (ctl) { init.signal = ctl.signal; setTimeout(function () { ctl.abort(); }, opts.timeout || 20000); }
    var status = 0;
    return fetch(API + path, init).then(function (r) {
      status = r.status;
      // token rotated or missing: fetch it again and retry once
      if (r.status === 403 && !opts._r) return G4.refreshToken().then(function () { return G4.api(path, body, Object.assign({}, opts, { _r: 1, _t: 1 })); });
      return r.json().then(function (j) {
        if (status >= 400) D.apiFail(path, status, j && j.errorText);
        return j;
      });
    }).then(function (j) { if (!svcOk) { svcOk = true; G4.emit('svc', true); } D.svc(true); return j; })
      .catch(function (e) {
        if (status) { D.apiFail(path, status, 'bad response'); throw e; }
        // only declare the service down when the retry failed too (a 2 s service restart stays invisible)
        if (opts.noRetry && svcOk) { svcOk = false; G4.emit('svc', false); }
        if (opts.noRetry) D.apiFail(path, 0, e && e.name === 'AbortError' ? 'timeout' : (e && e.message));
        wakeService();
        if (!opts.noRetry) return new Promise(function (res) { setTimeout(res, 2500); }).then(function () { return G4.api(path, body, { noRetry: true, timeout: opts.timeout }); });
        throw e;
      });
  };
  G4.img = function (id, kind) { return API + '/icon/' + encodeURIComponent(id) + (kind ? '?kind=' + kind : ''); };
  G4.luna = function (uri, params, cb) {
    var b = null;
    try { b = typeof webOSServiceBridge === 'function' ? new webOSServiceBridge() : (typeof PalmServiceBridge === 'function' ? new PalmServiceBridge() : null); } catch (e) {}
    if (!b) { if (cb) cb({ returnValue: false, errorText: 'no bridge' }); return; }
    b.onservicecallback = function (m) { var r; try { r = JSON.parse(m); } catch (e) { r = { raw: m }; } if (cb) cb(r); };
    b.call(uri, JSON.stringify(params || {}));
    G4._bridges = (G4._bridges || []).concat(b).slice(-20); // keep refs alive
  };
  G4.launch = function (id, params) {
    G4.toast(G4.t('launching'), 'play');
    var t0 = Date.now();
    G4.luna('luna://com.webos.applicationManager/launch', params ? { id: id, params: params } : { id: id }, function (r) {
      if (r && r.returnValue === true) { if (Date.now() - t0 > 4000) D.rec('launch-slow', 'low', 'launch answered slowly', { appId: id, ms: Date.now() - t0 }); return; }
      var why = (r && (r.errorText || r.errorCode)) || 'no answer';
      G4.api('/api/launch', { id: id, params: params }).then(function (x) {
        if (!x || x.returnValue === false) { D.rec('launch-fail', 'medium', 'could not open app: ' + String((x && x.errorText) || why).slice(0, 120), { appId: id }); G4.toast(G4.t('failed'), 'x'); }
      }).catch(function () { D.rec('launch-fail', 'medium', 'could not open app (service down): ' + String(why).slice(0, 120), { appId: id }); });
    });
  };

  // ---------- events ----------
  var ev = {};
  G4.on = function (n, f) { (ev[n] = ev[n] || []).push(f); };
  G4.emit = function (n, a, b) { (ev[n] || []).forEach(function (f) { try { f(a, b); } catch (e) { console.error(e); D.exc(e, 'on:' + n); } }); };

  // ---------- config ----------
  G4.loadConfig = function () {
    try { var c = JSON.parse(localStorage.getItem('g4.cfg') || 'null'); if (c) G4.cfg = Object.assign(G4.cfg, c); } catch (e) {}
    return G4.api('/api/config').then(function (r) { if (r && r.config) { G4.cfg = Object.assign(G4.cfg, r.config); localStorage.setItem('g4.cfg', JSON.stringify(G4.cfg)); } return G4.cfg; }).catch(function () { return G4.cfg; });
  };
  var saveT = null, pending = {};
  G4.save = function (patch) {
    Object.assign(G4.cfg, patch); Object.assign(pending, patch);
    localStorage.setItem('g4.cfg', JSON.stringify(G4.cfg));
    clearTimeout(saveT);
    saveT = setTimeout(function () { var p = pending; pending = {}; G4.api('/api/config', p).catch(function () {}); }, 400);
  };

  // ---------- toast ----------
  var toastT = null;
  G4.toast = function (msg, ic) {
    var el = G4.$('#toast');
    el.innerHTML = G4.icon(ic || 'check') + '<span>' + G4.esc(msg) + '</span>';
    el.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.classList.remove('on'); }, 2800);
  };

  // ---------- focus / spatial navigation ----------
  // focusables: .f elements. Rows: [data-row] containers remember their last focused child.
  G4.scope = function () {
    var ov = G4.overlays[G4.overlays.length - 1];
    if (ov) return ov.el;
    return document.body;
  };
  function visible(el) {
    if (!el.offsetParent && el !== document.body) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  G4.focusables = function (scope) {
    scope = scope || G4.scope();
    var body = scope === document.body;
    return G4.$$(body ? '#top .f, .page.on .f' : '.f', body ? document : scope).filter(function (e) {
      if (e.disabled || e.classList.contains('nofocus')) return false;
      return visible(e);
    });
  };
  G4.focus = function (el, opts) {
    if (!el) return;
    opts = opts || {};
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    var row = el.closest('[data-row]');
    if (row) row._last = el;
    if (!opts.noScroll) G4.reveal(el);
    G4.emit('focus', el);
  };
  G4.reveal = function (el) {
    var rv = el.closest('.rowview');
    if (rv) {
      var r = el.getBoundingClientRect(), v = rv.getBoundingClientRect();
      var pad = 110;
      if (r.left < v.left + pad) rv.scrollLeft -= (v.left + pad - r.left);
      else if (r.right > v.right - pad) rv.scrollLeft += (r.right - (v.right - pad));
    }
    var sc = el.closest('.scroller, .body, #cc, .vscroll');
    if (sc) {
      var r2 = el.getBoundingClientRect(), s = sc.getBoundingClientRect();
      var topPad = sc.classList.contains('scroller') ? 170 : 40, botPad = sc.classList.contains('scroller') ? 140 : 40;
      var anchor = el.closest('.row') || el;
      var ra = anchor.getBoundingClientRect();
      if (sc.dataset.snap === 'row' && el.closest('.row')) {
        // keep focused row at a stable reading line (tvOS style)
        var target = sc.scrollTop + ra.top - s.top - (parseInt(sc.dataset.line, 10) || 470);
        sc.scrollTop = Math.max(0, target);
      } else if (r2.top < s.top + topPad) sc.scrollTop -= (s.top + topPad - r2.top);
      else if (r2.bottom > s.bottom - botPad) sc.scrollTop += (r2.bottom - (s.bottom - botPad));
    }
  };
  G4.move = function (dir) {
    var cur = document.activeElement;
    var list = G4.focusables();
    if (!list.length) return false;
    if (cur && list.indexOf(cur) < 0 && cur.closest) { var pf = cur.closest('.f'); if (pf && list.indexOf(pf) >= 0) { cur.blur(); cur = pf; } }
    if (!cur || list.indexOf(cur) < 0) { G4.focus(G4.defaultFocus ? G4.defaultFocus() || list[0] : list[0]); return true; }
    var r = cur.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var curRow = cur.closest('[data-row]');
    var best = null, bestScore = Infinity;
    list.forEach(function (el) {
      if (el === cur) return;
      var b = el.getBoundingClientRect();
      var ex = b.left + b.width / 2, ey = b.top + b.height / 2;
      var dx = ex - cx, dy = ey - cy, main, cross;
      if (dir === 'left') { if (b.right > r.left + 4 && dx > -4) return; main = -dx; cross = Math.abs(dy); }
      else if (dir === 'right') { if (b.left < r.right - 4 && dx < 4) return; main = dx; cross = Math.abs(dy); }
      else if (dir === 'up') { if (b.bottom > r.top + 4 && dy > -4) return; main = -dy; cross = Math.abs(dx); }
      else { if (b.top < r.bottom - 4 && dy < 4) return; main = dy; cross = Math.abs(dx); }
      var horiz = dir === 'left' || dir === 'right';
      // horizontal moves must stay roughly on the same line
      if (horiz && Math.abs(dy) > Math.max(r.height, b.height) * 0.9) return;
      var score = main + cross * (horiz ? 3 : 1.4);
      if (score < bestScore) { bestScore = score; best = el; }
    });
    if (!best) return false;
    // vertical move into a row: restore that row's remembered item
    if (dir === 'up' || dir === 'down') {
      var row = best.closest('[data-row]');
      if (row && row !== curRow && row._last && list.indexOf(row._last) >= 0) best = row._last;
    }
    G4.focus(best);
    return true;
  };

  // ---------- overlays (stack) ----------
  G4.overlays = [];
  G4.openOverlay = function (el, opts) {
    opts = opts || {};
    var prev = document.activeElement;
    G4.overlays.push({ el: el, prev: prev, onClose: opts.onClose, onBack: opts.onBack });
    el.classList.add('on');
    if (!opts.noScrim) G4.$('#scrim').classList.add('on');
    setTimeout(function () { var f = opts.focus || G4.focusables(el)[0]; if (f) G4.focus(f); }, 30);
  };
  G4.closeOverlay = function () {
    var o = G4.overlays.pop();
    if (!o) return false;
    o.el.classList.remove('on');
    if (!G4.overlays.some(function (x) { return !x.el.dataset.noscrim; })) G4.$('#scrim').classList.remove('on');
    if (o.onClose) o.onClose();
    if (o.prev && document.contains(o.prev)) G4.focus(o.prev, { noScroll: true });
    return true;
  };
  G4.dialog = function (title, body, actions, opts) {
    var d = G4.$('#dlg');
    d.className = 'sheet';
    d.innerHTML = '<h2>' + G4.esc(title) + '</h2><div class="body"></div><div class="acts"></div>';
    var b = d.querySelector('.body');
    if (typeof body === 'string') b.innerHTML = body; else if (body) b.appendChild(body);
    var acts = d.querySelector('.acts');
    (actions || [{ label: G4.t('close') }]).forEach(function (a) {
      var btn = G4.h('div', 'btn f' + (a.cls ? ' ' + a.cls : ''), (a.icon ? G4.icon(a.icon) : '') + '<span>' + G4.esc(a.label) + '</span>');
      btn.tabIndex = -1;
      btn.onclick = function () { if (!a.keep) G4.closeOverlay(); if (a.run) a.run(); };
      acts.appendChild(btn);
    });
    if (!actions || !actions.length) acts.remove();
    G4.openOverlay(d, opts);
    return d;
  };
  // menu: list of {label, icon, run}
  G4.menu = function (title, items, opts) {
    var wrap = G4.h('div', 'list menu');
    items.forEach(function (it) {
      var li = G4.h('div', 'li f', '<span class="ic">' + G4.icon(it.icon || 'check') + '</span><span class="tx"><b>' + G4.esc(it.label) + '</b>' + (it.sub ? '<small>' + G4.esc(it.sub) + '</small>' : '') + '</span>' + (it.on ? '<span class="val">' + G4.icon('check') + '</span>' : ''));
      li.tabIndex = -1;
      li.onclick = function () { G4.closeOverlay(); if (it.run) setTimeout(it.run, 20); };
      wrap.appendChild(li);
    });
    var d = G4.dialog(title, wrap, [], opts);
    var on = wrap.querySelector('.li .val');
    if (on) setTimeout(function () { G4.focus(on.closest('.li')); }, 40);
    return d;
  };
  G4.confirm = function (title, msg, yes) {
    G4.dialog(title, G4.esc(msg || ''), [{ label: G4.t('yes'), cls: 'pri', run: yes }, { label: G4.t('cancel') }]);
  };

  // ---------- keys ----------
  G4.KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 461, ESC: 27, BACKSPACE: 8, RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406,
    PLAY: 415, PAUSE: 19, PLAYPAUSE: 179, STOP: 413, FF: 417, REW: 412, CHUP: 33, CHDOWN: 34, INFO: 457 };
  var okDown = 0, okTimer = null, longFired = false;
  function isTyping() { var a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'); }
  document.addEventListener('keydown', function (e) {
    G4.emit('activity');
    var k = e.keyCode;
    if (G4.emitKey && G4.emitKey(e) === true) { e.preventDefault(); return; }
    if (isTyping() && [37, 39, 8].indexOf(k) >= 0) return;
    var dirs = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' };
    if (dirs[k]) {
      e.preventDefault();
      var a = document.activeElement;
      if (a && a._onArrow && a._onArrow(dirs[k]) === true) return;
      if (!G4.move(dirs[k])) G4.emit('edge', dirs[k]);
      return;
    }
    if (k === 13) {
      if (isTyping()) return;
      e.preventDefault();
      if (e.repeat) return;
      okDown = Date.now(); longFired = false;
      var target = document.activeElement;
      clearTimeout(okTimer);
      okTimer = setTimeout(function () { if (target && target._onLong) { longFired = true; target._onLong(); } }, 650);
      return;
    }
    if (k === 461 || k === 27 || (k === 8 && !isTyping())) {
      e.preventDefault();
      if (G4.overlays.length) { var top = G4.overlays[G4.overlays.length - 1]; if (!top.onBack || top.onBack() !== true) G4.closeOverlay(); return; }
      G4.emit('back');
      return;
    }
    G4.emit('key', k, e);
  }, true);
  document.addEventListener('keyup', function (e) {
    if (e.keyCode !== 13 || isTyping()) return;
    clearTimeout(okTimer);
    if (longFired) { longFired = false; return; }
    if (!okDown) return;
    okDown = 0;
    var a = document.activeElement;
    if (a && a !== document.body) a.click();
  }, true);
  // Magic Remote pointer: hover focuses (only while the pointer is really moving — content scrolling
  // under a parked/hidden cursor also fires mouseover, which must not steal focus), wheel scrolls.
  var lastXY = '';
  document.addEventListener('mousemove', function (e) {
    var xy = e.screenX + ',' + e.screenY;
    if (xy === lastXY) return; // synthetic (scroll-induced) move
    lastXY = xy;
    G4.emit('activity');
    var f = e.target.closest && e.target.closest('.f');
    if (f && f !== document.activeElement && G4.focusables().indexOf(f) >= 0) G4.focus(f, { noScroll: true });
  }, true);
  document.addEventListener('contextmenu', function (e) { var f = e.target.closest && e.target.closest('.f'); if (f && f._onLong) { e.preventDefault(); f._onLong(); } });

  // make an element focusable + clickable
  G4.f = function (el, onClick, onLong) {
    el.classList.add('f'); el.tabIndex = -1;
    if (onClick) el.addEventListener('click', function (e) { e.stopPropagation(); onClick(e); });
    if (onLong) el._onLong = onLong;
    return el;
  };

  // ---------- system integration ----------
  G4.activate = function () {
    try { if (window.webOSSystem && webOSSystem.activate) webOSSystem.activate(); else if (window.PalmSystem && PalmSystem.activate) PalmSystem.activate(); } catch (e) {}
  };
  G4.launchParams = function () {
    try { var s = (window.webOSSystem && webOSSystem.launchParams) || (window.PalmSystem && PalmSystem.launchParams) || '{}'; return typeof s === 'string' ? JSON.parse(s || '{}') : s; } catch (e) { return {}; }
  };
})();
