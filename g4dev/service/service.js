'use strict';
// G4 Home backend service v1.0 — runs as root (ls-hubd dynamic service via run-direct.sh).
// 127.0.0.1:8765  TV UI API (harmless reads open, actions and sensitive reads need the token: OPEN_READ below)
// 0.0.0.0:8766    LAN: phone companion app + same API (token required)
const http = require('http');
const fs = require('fs');
const path = require('path');
const U = require('./lib/util');
const luna = require('./lib/luna');
const tv = require('./lib/tv');
const sys = require('./lib/sys');
const store = require('./lib/store');
const files = require('./lib/files');
const auto = require('./lib/auto');
const shield = require('./lib/shield');
const family = require('./lib/family');
const walls = require('./lib/walls');
const diag = require('./lib/diag');

const VERSION = '2.2.1';
// per-device LAN token: random, generated on first start, stored only on the TV
const TOKEN_FILE = path.join(U.DATA, 'token');
const TOKEN = (() => {
  try { const t = fs.readFileSync(TOKEN_FILE, 'utf8').trim(); if (/^[a-z0-9]{16,}$/.test(t)) { try { fs.chmodSync(TOKEN_FILE, 0o600); } catch (e) {} return t; } } catch (e) {}
  const t = require('crypto').randomBytes(12).toString('hex');
  try { fs.mkdirSync(U.DATA, { recursive: true }); fs.writeFileSync(TOKEN_FILE, t + String.fromCharCode(10), { mode: 0o600 }); } catch (e) {}
  return t;
})();
const WEB = path.join(U.BASE, 'web');

let Service = null, service = null;
if (process.argv.indexOf('--disable-timeouts') < 0) process.argv.push('--disable-timeouts'); // webos-service idle-exit off
try { Service = require('webos-service'); service = new Service('com.g4dev.service'); } catch (e) { U.log('webos-service unavailable: ' + e.message); }

// ---------- helpers ----------
function sendJson(res, o, code) {
  const b = Buffer.from(JSON.stringify(o));
  res.writeHead(code || 200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length, 'Cache-Control': 'no-store' });
  res.end(b);
}
function sendFile(res, f, type, cache) {
  fs.readFile(f, (e, b) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': b.length, 'Cache-Control': cache || 'max-age=86400' });
    res.end(b);
  });
}
const STATIC_TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
function readBody(req, max) {
  return new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => { if (b.length < (max || 1 << 20)) b += c; });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch (e) { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

// ---------- live events (SSE) ----------
const clients = new Set();
let lastEvt = '';
setInterval(() => {
  if (!clients.size) return;
  const e = JSON.stringify({ fg: tv.state.fg, power: tv.state.power, volume: tv.state.volume, muted: tv.state.muted, sleepAt: tv.state.sleepAt, usb: tv.state.usb || null, jobs: store.listJobs().filter((j) => Date.now() - j.started < 600000) });
  if (e === lastEvt) return;
  lastEvt = e;
  clients.forEach((res) => { try { res.write('data: ' + e + '\n\n'); } catch (x) {} });
}, 700);

// ---------- smart "send to TV" ----------
async function castUrl(url, title) {
  url = String(url || '').trim();
  if (!/^https?:\/\//i.test(url)) return { returnValue: false, errorText: 'bad url' };
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  if (yt) return tv.launch('youtube.leanback.v4', { contentTarget: 'https://www.youtube.com/tv?v=' + yt[1] });
  if (/\.(mp4|m4v|mkv|webm|mov|m3u8|mp3|m4a|flac|ts|mpd)(\?|$)/i.test(url)) return tv.launch('com.g4dev.home', { action: 'play', url, title: title || '' });
  return tv.launch('com.webos.app.browser', { target: url });
}

// ---------- router ----------
async function route(req, res, lan) {
  const u = new URL(req.url, 'http://x');
  const p = u.pathname;
  const q = u.searchParams;
  const tok = req.headers['x-g4-token'] || q.get('k') || '';
  const authed = tok === TOKEN;
  const isGet = req.method === 'GET' || req.method === 'HEAD';

  // --- static companion app (LAN + loopback) ---
  if (isGet && (p === '/' || p === '/index.html' || p === '/remote')) {
    if (p === '/remote') { res.writeHead(302, { Location: '/?k=' + encodeURIComponent(q.get('k') || '') }); return res.end(); }
    return sendFile(res, path.join(WEB, 'index.html'), STATIC_TYPES['.html'], 'no-cache');
  }
  if (isGet && /^\/web\/[A-Za-z0-9._-]+$/.test(p)) {
    const f = path.join(WEB, path.basename(p));
    return sendFile(res, f, STATIC_TYPES[path.extname(f)] || 'application/octet-stream', 'no-cache');
  }

  // the on-TV UI (loopback only) learns the token from the service
  if (!lan && p === '/api/token') return sendJson(res, { returnValue: true, token: TOKEN });
  // diagnostics from the on-TV UI: loopback only and token-free (after a reboot the page runs before the
  // service is up and may not have the token yet); small bodies, rate limited in diag.ingest
  if (!lan && req.method === 'POST' && (p === '/api/diag' || p === '/api/diag/hb')) {
    const db = await readBody(req, 48 * 1024);
    return sendJson(res, p === '/api/diag' ? diag.ingest(db) : diag.heartbeat(db));
  }
  // --- auth policy ---
  // loopback reads without the token (the page may not have it yet after a boot; images cannot send a header) — only
  // routes that read and act on nothing; every action needs the token, also as a GET, and so does every
  // sensitive read: screen capture, the family's files, outbound fetches on demand and forced refreshes
  const openRead = isGet && !lan && OPEN_READ.test(p) && !q.has('refresh');
  if (!authed && !openRead && p !== '/api/ping') return sendJson(res, { returnValue: false, errorText: 'bad token' }, 403);

  // --- images ---
  let m;
  if ((m = p.match(/^\/(?:icon|api\/appimg)\/([A-Za-z0-9._-]+)$/))) {
    const f = await tv.appImagePath(m[1], q.get('kind') || 'icon');
    if (!f) { res.writeHead(404); return res.end(); }
    return sendFile(res, f, /\.svg$/i.test(f) ? 'image/svg+xml' : (/\.jpe?g$/i.test(f) ? 'image/jpeg' : 'image/png'));
  }
  if (p === '/api/wallpaper/daily') {
    const w = await sys.dailyWallpaper();
    if (!w) { res.writeHead(404); return res.end(); }
    if (q.get('meta')) return sendJson(res, Object.assign({ returnValue: true }, w.meta));
    return sendFile(res, w.file, 'image/jpeg', 'max-age=3600');
  }
  if (p === '/api/wallpaper/gallery') return sendJson(res, { returnValue: true, images: await sys.wallGallery(q.get('refresh') === '1' || !sys.wallGallery.thumbs) });
  if (p === '/api/wallpaper/collections') { walls.sync().catch(() => {}); return sendJson(res, Object.assign({ returnValue: true }, walls.list())); }
  if (p === '/api/wallpaper/cimg') {
    const f = walls.file(String(q.get('id') || ''), q.get('thumb') === '1');
    if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    return sendFile(res, f, 'image/jpeg', 'max-age=2592000');
  }
  if (p === '/api/wallpaper/img') {
    const f = sys.galleryFile(String(q.get('id') || ''), q.get('thumb') === '1');
    if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    return sendFile(res, f, 'image/jpeg', 'max-age=604800');
  }
  if (p === '/api/inputicon') {
    const f = String(q.get('f') || '');
    if (!/^\/(mnt\/lg\/cmn_data\/iconnectivity|usr\/palm\/plugins\/inputapps)\/[A-Za-z0-9._\/-]+\.png$/.test(f) || f.indexOf('..') >= 0) { res.writeHead(403); return res.end(); }
    return sendFile(res, f, 'image/png');
  }
  if (p === '/api/screenshot') {
    const s = await tv.screenshot(parseInt(q.get('w'), 10) || 1280, parseInt(q.get('h'), 10) || 720);
    if (!s) return sendJson(res, { returnValue: false, errorText: 'capture failed' }, 500);
    return sendFile(res, s.file, s.type, 'no-store');
  }
  if (p === '/api/fs/raw') return files.stream(req, res, q.get('path'));
  if (p === '/api/fs/upload' && req.method === 'POST') return files.upload(req, res, q, (o, c) => sendJson(res, o, c));
  if (p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('retry: 3000\n\n');
    lastEvt = '';
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  const b = req.method === 'POST' ? await readBody(req) : {};
  const J = (o, c) => sendJson(res, o, c);
  // user-facing actions from the phone must be visible: wake the screen first
  if (req.method === 'POST' && /^\/api\/(launch|cast|lghome|key|keys|text|enter|picture|sound|toast)$/.test(p) && !(p === '/api/key' && /^(VOLUME|MUTE|POWER)/i.test(String(b.key || '')))) await tv.ensureAwake();
  switch (p) {
    case '/api/ping': return J({ returnValue: true, version: VERSION, authed });
    // Diagnostics: report is an open read on loopback; mark/clear need the token.
    case '/api/diag/report': return J(diag.report({ since: q.get('since'), limit: q.get('limit'), samples: q.get('samples'), recent: q.get('recent') }));
    case '/api/diag/mark': return J(diag.mark(b.label));
    case '/api/diag/clear': return J(diag.clear());
    // aggregate for the home screen (one round-trip)
    case '/api/home': {
      const [inputs, wx] = await Promise.all([tv.inputs().catch(() => []), sys.weather().catch(() => null)]);
      const c = U.getConfig();
      let prayer = null; try { const pr = auto.prayers(); prayer = { next: pr.next, today: pr.today }; } catch (e) {}
      return J({ returnValue: true, version: VERSION, stats: sys.stats(), weather: wx, inputs, prayer, fg: tv.state.fg, volume: tv.state.volume, muted: tv.state.muted, sleepAt: tv.state.sleepAt, recents: c.recents || [], adblock: sys.adblockActive(), homeIsG4: sys.homeIsG4(), perfMode: c.perfMode });
    }
    case '/api/stats': return J({ returnValue: true, stats: sys.stats() });
    case '/api/procs': return J({ returnValue: true, procs: await sys.procs() });
    case '/api/weather': return J({ returnValue: true, weather: await sys.weather() });
    case '/api/config': { const strip = (c) => { const o = Object.assign({}, c); delete o.familyPin; return o; }; if (req.method === 'POST') { U.audit('config', Object.keys(b).join(',')); return J({ returnValue: true, config: strip(U.setConfig(b)) }); } return J({ returnValue: true, config: strip(U.getConfig()) }); }
    case '/api/family': return J(Object.assign({ returnValue: true }, family.pub()));
    case '/api/family/profile': return J(Object.assign({ returnValue: true }, family.upsert(b.profile || {})));
    case '/api/family/remove': if (!family.checkPin(b.pin)) return J({ returnValue: false, errorText: 'pin' }); return J(Object.assign({ returnValue: true }, family.remove(b.id)));
    case '/api/family/activate': { const r = family.activate(b.id, b.pin); if (r.returnValue) setTimeout(() => family.onForeground(tv, tv.state.fg), 300); return J(r); }
    case '/api/family/pin': return J(family.setPin(b.old, b.pin));
    case '/api/family/check': return J({ returnValue: true, ok: family.checkPin(b.pin) });
    case '/api/usb': return J({ returnValue: true, mounts: family.usbMounts() });
    case '/api/apps': return J({ returnValue: true, apps: tv.publicApps(await tv.listApps(q.get('refresh') === '1')) });
    case '/api/running': return J({ returnValue: true, running: await tv.running(), fg: tv.state.fg });
    case '/api/launch': if (!/^[A-Za-z0-9._-]+$/.test(b.id || '')) return J({ returnValue: false, errorText: 'bad id' }, 400); return J(await tv.launch(b.id, b.params));
    case '/api/sys/shield': if (req.method === 'POST') return J(await shield.configure(b, sys, tv)); return J({ returnValue: true, state: shield.status() });
    case '/api/auto': if (req.method === 'POST') { U.audit('auto', Object.keys(b).join(',')); return J({ returnValue: true, auto: auto.set(b) }); } return J({ returnValue: true, auto: auto.get() });
    case '/api/prayers': return J(Object.assign({ returnValue: true }, auto.prayers()));
    case '/api/usage': return J({ returnValue: true, usage: auto.usageRank() });
    case '/api/lghome': return J(await tv.lgHome());
    // The UI asks for this when Home/relaunch could not bring its window forward.
    case '/api/home/recover': {
      if (req.method !== 'POST') return J({ returnValue: false, errorText: 'POST only' }, 405);
      // since = when the page asked G4 to come forward: an app opened after it is the user's choice
      const since = Number(b.since), ok = Number.isFinite(since) && since > Date.now() - 60000 && since <= Date.now() + 1000;
      return J(await tv.recoverHome('request: ' + String(b.reason || '').replace(/[^A-Za-z0-9 ._-]/g, '').slice(0, 40), ok ? since : Date.now() - 3500));
    }
    case '/api/close': if (!/^[A-Za-z0-9._-]+$/.test(b.id || '')) return J({ returnValue: false, errorText: 'bad id' }, 400); return J(await tv.close(b.id));
    case '/api/inputs': return J({ returnValue: true, inputs: await tv.inputs(q.get('refresh') === '1') });
    case '/api/av': return J(Object.assign({ returnValue: true }, await tv.av()));
    case '/api/picture': return J(await tv.setPicture(b.key, b.value));
    case '/api/sound': return J(await tv.setSound(b.key, b.value));
    case '/api/volume': return J(await tv.volume(b.action, b.value));
    case '/api/power': return J(await tv.power(b.action, b.minutes));
    case '/api/key': return J(await tv.key(b.key));
    case '/api/keys': { const out = []; for (const k of (b.keys || []).slice(0, 20)) { out.push(await tv.key(k)); await new Promise((r) => setTimeout(r, b.gap || 120)); } return J({ returnValue: true, results: out }); }
    case '/api/text': return J(await tv.text(b.text, b.replace));
    case '/api/enter': return J(await tv.enter());
    case '/api/toast': return J(await tv.toast(b.message));
    case '/api/cast': U.audit('cast', String(b.url || '').slice(0, 200)); return J(await castUrl(b.url, b.title));
    case '/api/sys/info': return J(Object.assign({ returnValue: true, service: VERSION }, await tv.sysInfo()));
    case '/api/sys/audit': return J({ returnValue: true, entries: U.readJson(path.join(U.DATA, 'audit.json'), []).slice(-120).reverse() });
    case '/api/sys/perf': return J(await sys.perfMode(b.mode, tv));
    case '/api/sys/boost': return J(await sys.boost(tv));
    case '/api/sys/preload': if (req.method === 'POST') return J(sys.preloadSet(b.id, b.on)); return J({ returnValue: true, allowedApps: Object.assign(sys.preloadGet(), await sys.preloadLive()), heavy: sys.HEAVY });
    case '/api/sys/adblock': if (req.method === 'POST') return J(await sys.adblock(!!b.on)); return J({ returnValue: true, active: sys.adblockActive() });
    case '/api/sys/home': return J(await sys.homeTarget(b.target));
    case '/api/sys/keymap': if (req.method === 'POST') { const km = Object.assign(U.readJson(tv.KEYMAP_FILE, {}), b.map || {}); U.writeJson(tv.KEYMAP_FILE, km); return J({ returnValue: true, keymap: tv.keymap() }); } return J({ returnValue: true, keymap: tv.keymap() });
    case '/api/store/catalog': return J(Object.assign({ returnValue: true }, await store.getCatalog(tv, q.get('refresh') === '1')));
    case '/api/store/desc': return J({ returnValue: true, text: await store.description(q.get('id')) });
    case '/api/store/install': return J(await store.install(tv, b));
    case '/api/store/uninstall': return J(await store.uninstall(tv, b.id));
    case '/api/store/local': return J({ returnValue: true, files: store.localIpks() });
    case '/api/jobs': return J({ returnValue: true, jobs: store.listJobs() });
    case '/api/fs/roots': return J({ returnValue: true, roots: files.roots() });
    case '/api/fs/list': return J(files.list(q.get('path')));
    case '/api/fs/delete': return J(files.remove(b.path));
    // ---- legacy (v0.x UI / bookmarks) ----
    case '/stats': { const s = sys.stats(); return J({ returnValue: true, stats: { memTotal: s.memTotal, memAvailable: s.memAvailable, cpuPct: s.cpu, socTemp: String(s.temp), freq: String(s.freq) } }); }
    default: return J({ returnValue: false, errorText: 'not found: ' + p }, 404);
  }
}

// ---------- loopback policy ----------
// The on-TV page (file://; measured: fetch, XHR, EventSource, sendBeacon and plain images/media carry no Origin) and the
// local tools send no Origin header; the page's crossOrigin="anonymous" images/video (icon colours, thumbnails, wallpaper
// accent) send WAM's app origin "file://com.g4dev.home-webos", which no website can have. A web page always sends its
// Origin on a cross-origin fetch and on every POST ("null" from a sandboxed frame). So on the loopback port a request with
// another Origin, or for another host name (DNS rebinding), is refused and gets no CORS headers: a website opened on the TV
// can neither read the token or any answer nor post. Also allowed: the service's own page and the launcher's local preview
// on the PC (port 5173 through the SSH tunnel: QA tools, DEVELOPMENT.md).
// Reads without the token are limited to OPEN_READ: an image, a link or a navigation from a website carries
// no Origin either, so a tokenless route must be harmless even when a website triggers it: app/input icons, the public
// wallpapers, cached state. Never without the token: /api/screenshot (screen capture), /api/fs/* (the family's photos,
// videos and folders — the page adds the token to the URL, G4.rawUrl), /api/store/desc (fetches a page on demand) and
// any ?refresh (forces network/luna work). Weather (15 min cache), the daily wallpaper (once a day) and the wallpaper
// collections (one sync at a time, missing files only) stay open: bounded, and the page shows them before it has the token.
const LOOP_HOST = /^(127\.0\.0\.1|localhost)(:8765)?$/i;
const LOOP_ORIGIN = /^(http:\/\/(127\.0\.0\.1|localhost):(8765|5173)|file:\/\/com\.g4dev\.home-webos)$/i;
const OPEN_READ = new RegExp('^/(icon/|api/appimg/|stats$|api/(ping|events|inputicon|diag/report|home|stats|procs|weather|config|family|usb|apps|' +
  'running|auto|prayers|usage|inputs|av|jobs|wallpaper/(daily|gallery|collections|cimg|img)|' +
  'sys/(shield|info|audit|preload|adblock|keymap)|store/(catalog|local))$)');
let refusedLog = 0;

function handler(lan) {
  return (req, res) => {
    res.setHeader('Referrer-Policy', 'no-referrer');
    const origin = req.headers.origin;
    if (lan) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    } else if (!LOOP_HOST.test(String(req.headers.host || '')) || (origin !== undefined && !LOOP_ORIGIN.test(String(origin)))) {
      if (Date.now() - refusedLog > 60000) { refusedLog = Date.now(); U.log('loopback refused: origin ' + String(origin).slice(0, 80) + ' host ' + String(req.headers.host).slice(0, 60) + ' ' + String(req.url).split('?')[0].slice(0, 60)); }
      return sendJson(res, { returnValue: false, errorText: 'origin not allowed' }, 403);
    } else if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    }
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    route(req, res, lan).catch((error) => {
      const pathname = String(req.url || '').split('?')[0];
      U.log('route error ' + pathname);
      diag.record({ kind: 'svc-route-error', sev: 'high', msg: 'Request failed', ctx: { path: pathname } }, 'svc');
      try { sendJson(res, { returnValue: false, errorText: String(error && error.message) }, 500); } catch (ignored) {}
    });
  };
}

function listen(port, host, lan) {
  const s = http.createServer(handler(lan));
  s.on('error', (e) => { U.log('listen ' + port + ' failed: ' + e.code + ' — another instance owns it, exiting'); luna.killChildren(); process.exit(0); });
  s.listen(port, host, () => U.log('listening ' + host + ':' + port));
  s.keepAliveTimeout = 30000;
}
listen(8765, '127.0.0.1', false);
listen(8766, '0.0.0.0', true);

// ---------- luna API (kept minimal; the UI uses HTTP) ----------
if (service) {
  service.register('ping', (m) => m.respond({ returnValue: true, version: VERSION }));
  service.register('getStats', (m) => m.respond({ returnValue: true, stats: sys.stats() }));
}

luna.reapStale();
['SIGTERM', 'SIGINT', 'SIGHUP'].forEach((sig) => process.on(sig, () => { U.log('exit on ' + sig); luna.killChildren(); process.exit(0); }));
process.on('exit', () => { luna.killChildren(); try { diag.flush(); } catch (e) {} });
tv.hooks.fg.push((id) => auto.onForeground(tv, id));
tv.hooks.fg.push((id) => family.onForeground(tv, id));
tv.hooks.volume.push((v) => family.onVolume(tv, v));
family.watchUsb(tv, (ev) => { tv.state.usb = Object.assign({ at: Date.now() }, ev); });
tv.hooks.volume.push((v) => auto.onVolume(tv, v));
tv.hooks.home.push((e) => diag.record(e, 'svc')); // home-recover (medium) / home-stuck (high)
tv.hooks.power.push((e) => diag.record({ kind: 'power', sev: 'info', msg: 'power ' + e.from + ' → ' + e.to, ctx: { processing: e.processing, keys: e.keys } }, 'svc'));
tv.startWatchers();
auto.start(tv, sys);
sys.boot();
setTimeout(() => shield.boot(sys, tv), 15000);
// LG Home must not come back against the user's setting (after it was on screen, and every 30 min)
function lgHomeCheck(reason) {
  shield.enforceLgHome(sys, tv, reason).then((r) => {
    if (r && r.drift) diag.record({ kind: 'lg-home-drift', sev: 'low', msg: 'LG Home preload was switched back on by the system', ctx: { reason, conf: r.conf, live: r.live, resident: r.resident, closed: r.closed } }, 'svc');
  }).catch((e) => U.log('lg home check ' + e));
}
tv.hooks.lghome.push((e) => lgHomeCheck(e.reason));
setInterval(() => lgHomeCheck('periodic'), 30 * 60000);
store.refresh().catch(() => {});
setTimeout(() => walls.sync().catch(() => {}), 30000);
process.on('uncaughtException', (e) => { U.log('uncaught ' + (e && e.stack)); diag.record({ kind: 'svc-uncaught', sev: 'high', msg: String(e && e.message), ctx: { stack: e && e.stack } }, 'svc'); });
process.on('unhandledRejection', (e) => { U.log('unhandled ' + (e && e.stack)); diag.record({ kind: 'svc-unhandled', sev: 'high', msg: String(e && (e.message || e)), ctx: { stack: e && e.stack } }, 'svc'); });
// luna bus health: timeouts and failures of system services, by method (payloads are never stored)
const LUNA_QUIET = /\/(closeByAppId|close|getForegroundAppInfo)$/; // "not running" answers are normal
luna.onResult((uri, ms, r) => {
  const method = String(uri).replace(/^luna:\/\//, '');
  if (r && /luna timeout/.test(r.errorText || '')) diag.record({ kind: 'luna-timeout', sev: 'medium', msg: 'no answer from ' + method, ctx: { uri: method, ms } }, 'svc');
  else if (r && r.returnValue === false && !(LUNA_QUIET.test(method) && /not running|no app matched|no running/i.test(r.errorText || ''))) diag.record({ kind: 'luna-fail', sev: 'low', msg: method + ': ' + String(r.errorText || r.errorCode || 'failed'), ctx: { uri: method, ms } }, 'svc');
  else if (ms > 5000) diag.record({ kind: 'luna-slow', sev: 'low', msg: 'slow answer from ' + method, ctx: { uri: method, ms } }, 'svc');
});
diag.start(tv, VERSION);
try { fs.writeFileSync('/tmp/g4svc.pid', String(process.pid)); } catch (e) {}
U.log('com.g4dev.service ' + VERSION + ' started pid ' + process.pid);
