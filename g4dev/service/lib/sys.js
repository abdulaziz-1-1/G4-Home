'use strict';
// System layer: live stats, processes, performance modes, preload, ad-block, home takeover, weather, wallpaper.
const fs = require('fs');
const path = require('path');
const luna = require('./luna');
const U = require('./util');

const ROOT = '/var/lib/webosbrew/g4dev';
try { fs.mkdirSync(ROOT, { recursive: true }); } catch (e) {}

let lastCpu = null;
function rd(f) { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } }
function stats() {
  const s = {};
  const mem = rd('/proc/meminfo');
  const m = (k) => { const r = mem.match(new RegExp(k + ':\\s+(\\d+)')); return r ? parseInt(r[1], 10) : 0; };
  s.memTotal = m('MemTotal'); s.memAvailable = m('MemAvailable'); s.swapTotal = m('SwapTotal'); s.swapFree = m('SwapFree');
  s.loadavg = rd('/proc/loadavg').split(' ').slice(0, 3);
  const st = rd('/proc/stat').split('\n')[0].split(/\s+/).slice(1).map(Number);
  const total = st.reduce((a, b) => a + (b || 0), 0), idle = (st[3] || 0) + (st[4] || 0);
  s.cpu = lastCpu && total > lastCpu.total ? Math.round(100 * (1 - (idle - lastCpu.idle) / (total - lastCpu.total))) : 0;
  lastCpu = { total, idle };
  s.temp = parseInt(rd('/proc/lg/pm/temperature'), 10) || 0;
  s.freq = parseInt(rd('/proc/lg/pm/frequency'), 10) || 0;
  s.uptime = Math.round(parseFloat(rd('/proc/uptime')) || 0);
  try {
    const net = rd('/proc/net/dev').split('\n').filter((l) => /^\s*(eth|wlan)\d:/.test(l));
    s.rx = 0; s.tx = 0;
    net.forEach((l) => { const p = l.trim().split(/\s+/); s.rx += parseInt(p[1], 10) || 0; s.tx += parseInt(p[9], 10) || 0; });
  } catch (e) {}
  try { const d = fs.statfsSync ? fs.statfsSync('/media/developer') : null; if (d) { s.diskTotal = d.blocks * d.bsize; s.diskFree = d.bavail * d.bsize; } } catch (e) {}
  return s;
}

async function procs() {
  const r = await U.run('/bin/ps', ['-eo', 'pid,pcpu,pmem,rss,comm', '--sort=-pcpu'], { timeout: 5000 });
  return r.out.trim().split('\n').slice(1, 16).map((l) => {
    const p = l.trim().split(/\s+/);
    return { pid: +p[0], cpu: +p[1], mem: +p[2], rssMB: Math.round((+p[3] || 0) / 1024), name: p.slice(4).join(' ') };
  });
}

// ---------- preload manager ----------
const PRELOAD_CONF = '/var/preferences/webos-preload-manager-conf.json';
const PRELOAD_BACKUP = path.join(ROOT, 'preload-backup.json');
const HEAVY = ['amazon', 'youtube.leanback.v4', 'netflix', 'com.webos.app.browser', 'amazon.alexapr'];
const PRELOAD_MANAGED = HEAVY.concat(['com.webos.app.home']); // apps whose preload G4 decides (perf mode / adaptive / shield)
const BOOT_PRELOAD_DELAY = 60000;
function preloadGet() {
  const c = U.readJson(PRELOAD_CONF, {});
  return c.allowedApps || {};
}
let liveCache = null, liveAt = 0;
// LG's preload manager keeps two flags per app: isAllowed (its own, from the conf file at boot, and LG may change it at
// runtime) and isEnabled (setPreloadPolicy). An app preloads only when both are true.
async function preloadQuery(fresh) {
  if (!fresh && liveCache && Date.now() - liveAt < 3000) return liveCache; // several preloadSet calls in a row share one query
  const r = await luna.call('luna://com.webos.service.preloadmanager/getPreloadPolicy', {});
  if (r.returnValue === false) return { effective: {}, enabled: {}, allowed: {} }; // not answering (standby/busy): nothing is known, nothing is cached
  const q = { effective: {}, enabled: {}, allowed: {} };
  (r.applications || []).forEach((a) => { q.allowed[a.id] = !!a.isAllowed; q.enabled[a.id] = !!a.isEnabled; q.effective[a.id] = !!(a.isAllowed && a.isEnabled); });
  liveCache = q; liveAt = Date.now();
  return q;
}
async function preloadLive() { return (await preloadQuery()).effective; }
function preloadSet(id, on) {
  if (!/^[A-Za-z0-9._-]+$/.test(id)) return { returnValue: false, errorText: 'bad id' };
  if (!fs.existsSync(PRELOAD_BACKUP)) try { fs.copyFileSync(PRELOAD_CONF, PRELOAD_BACKUP); } catch (e) {}
  const c = U.readJson(PRELOAD_CONF, null);
  if (!c) return { returnValue: false, errorText: 'no preload conf' };
  c.allowedApps = c.allowedApps || {};
  c.allowedApps[id] = !!on;
  U.writeJson(PRELOAD_CONF, c);
  // the conf file is only read at boot: also apply it live (this firmware's schema). Skip apps the preload manager does
  // not list (e.g. amazon.alexapr: "Cannot find"). compare with LG's isEnabled, not with the effective
  // state: an app switched off while LG did not allow it kept isEnabled=true, and when LG allowed it again at runtime
  // (it does for LG Home) it preloaded again against the user's choice.
  preloadQuery().then((q) => {
    if (q.enabled[id] === undefined || q.enabled[id] === !!on) return null;
    return luna.call('luna://com.webos.service.preloadmanager/setPreloadPolicy', { application: { id, isEnabled: !!on } }).then((r) => {
      if (r.returnValue === false) U.log('setPreloadPolicy ' + id + ' ' + r.errorText);
      else if (liveCache === q) { q.enabled[id] = !!on; q.effective[id] = !!on && !!q.allowed[id]; }
    });
  }).catch(() => {});
  U.audit('preload', id + '=' + (on ? 'on' : 'off'));
  return { returnValue: true, allowedApps: c.allowedApps };
}
// 2.2.1: make one app's preload match G4's choice again (file and live flag) when something else changed it
async function preloadCheck(id, want) {
  const conf = preloadGet()[id], q = await preloadQuery(true);
  const r = { conf, enabled: q.enabled[id], allowed: q.allowed[id], live: q.effective[id] };
  r.drift = conf !== want || (r.enabled !== undefined && r.enabled !== want);
  if (r.drift) preloadSet(id, want);
  return r;
}

// ---------- performance modes ----------
// balanced: stock preload. fast: no preload of heavy apps + close idle heavy apps + drop caches.
// eco: like fast, plus close all background media apps. Never touches thermal/OLED protection.
async function perfMode(mode, tv) {
  if (['balanced', 'fast', 'eco'].indexOf(mode) < 0) return { returnValue: false, errorText: 'bad mode' };
  const off = mode !== 'balanced';
  HEAVY.forEach((id) => preloadSet(id, !off));
  let closed = [];
  if (off && tv) {
    const run = await tv.running();
    const keep = new Set(['com.g4dev.home', tv.state.fg, 'com.webos.app.starfish_flutter_systemui']);
    const victims = run.filter((a) => !keep.has(a.id) && (HEAVY.indexOf(a.id) >= 0 || (mode === 'eco' && /^(com\.webos\.app\.(browser|livetv|hdmi\d)|airplay|youtube|netflix|amazon|cdp-|com\.apple)/.test(a.id))));
    for (const a of victims) { await tv.close(a.id); closed.push(a.id); }
    try { fs.writeFileSync('/proc/sys/vm/drop_caches', '1'); } catch (e) {}
  }
  U.setConfig({ perfMode: mode });
  U.audit('perfMode', mode + (closed.length ? ' closed:' + closed.join(',') : ''));
  return { returnValue: true, mode, closed };
}
// free memory now: close background heavy apps not in foreground
async function boost(tv) {
  const before = stats().memAvailable;
  const run = await tv.running();
  const keep = new Set(['com.g4dev.home', tv.state.fg, 'com.webos.app.starfish_flutter_systemui', 'com.g4dev.vpn']);
  const closed = [];
  for (const a of run) {
    if (keep.has(a.id)) continue;
    if (/^(youtube|netflix|amazon$|cdp-|com\.apple|com\.webos\.app\.browser|airplay|com\.intigral|net\.mbc|io\.strem|com\.blacknut)/.test(a.id)) { await tv.close(a.id); closed.push(a.id); }
  }
  try { fs.writeFileSync('/proc/sys/vm/drop_caches', '1'); } catch (e) {}
  await new Promise((r) => setTimeout(r, 1500));
  const after = stats().memAvailable;
  U.audit('boost', closed.join(','));
  return { returnValue: true, closed, freedMB: Math.round((after - before) / 1024), memAvailableMB: Math.round(after / 1024) };
}

// ---------- ad-block (bind-mounted hosts, RAM only, reversible) ----------
const AD_DOMAINS = ['eic.ads.lgtvcommon.com', 'nl.ad.lgsmartad.com', 'nl.info.lgsmartad.com', 'sa.ad.lgsmartad.com', 'sa.info.lgsmartad.com',
  'ad.lgsmartad.com', 'info.lgsmartad.com', 'us.ad.lgsmartad.com', 'us.info.lgsmartad.com', 'lgad.cjpowercast.com', 'edgesuite.net.lgsmartad.com'];
// (update / app-store / time servers are deliberately NOT listed: LG security updates must keep working)
function adblockActive() { return /G4 Home adblock/.test(rd('/etc/hosts')); }
async function adblock(on) {
  const base = path.join(ROOT, 'hosts-base'), ad = path.join(ROOT, 'hosts-adblock');
  if (on) {
    if (!adblockActive()) {
      if (!fs.existsSync(base)) fs.copyFileSync('/etc/hosts', base);
      const lines = ['', '# G4 Home adblock (reversible)'];
      AD_DOMAINS.forEach((d) => { lines.push('127.0.0.1 ' + d); lines.push('::1 ' + d); });
      fs.writeFileSync(ad, fs.readFileSync(base, 'utf8') + lines.join('\n') + '\n');
      const r = await U.run('/bin/mount', ['--bind', ad, '/etc/hosts']);
      if (r.code !== 0) return { returnValue: false, errorText: 'mount failed: ' + r.err };
    }
    fs.writeFileSync(path.join(ROOT, 'adblock-enabled'), '1');
  } else {
    if (adblockActive()) await U.run('/bin/umount', ['/etc/hosts']);
    try { fs.unlinkSync(path.join(ROOT, 'adblock-enabled')); } catch (e) {}
  }
  U.setConfig({ adblock: !!on });
  U.audit('adblock', on ? 'on' : 'off');
  return { returnValue: true, active: adblockActive() };
}

// ---------- home takeover ----------
async function homeTarget(target) {
  const ovr = '/var/webos-profile/override/g4dev.json';
  if (target === 'g4') {
    fs.mkdirSync(path.dirname(ovr), { recursive: true });
    fs.writeFileSync(ovr, '{"defaultApps":{"support":true,"categories":{"home":"com.g4dev.home"}}}\n');
    await luna.call('luna://com.webos.applicationManager/setDefaultApp', { category: 'home', appId: 'com.g4dev.home' });
  } else if (target === 'stock') {
    try { fs.unlinkSync(ovr); } catch (e) {}
    await luna.call('luna://com.webos.applicationManager/setDefaultApp', { category: 'home', appId: 'com.webos.app.home' });
  } else return { returnValue: false, errorText: 'bad target' };
  await luna.call('luna://com.webos.service.systemprofile/debug/rescan', {});
  U.audit('home', target);
  return { returnValue: true, target };
}
function homeIsG4() { return fs.existsSync('/var/webos-profile/override/g4dev.json'); }

// ---------- weather (Open-Meteo, 15 min cache) ----------
let wx = null;
async function weather() {
  if (wx && Date.now() - wx.at < 900000) return wx.data;
  const c = U.getConfig();
  try {
    const j = await U.fetchJson('https://api.open-meteo.com/v1/forecast?latitude=' + c.lat + '&longitude=' + c.lon +
      '&current=temperature_2m,weather_code,is_day,relative_humidity_2m,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=4&timezone=auto');
    const cur = j.current || {};
    const d = j.daily || {};
    wx = { at: Date.now(), data: { temp: cur.temperature_2m, code: cur.weather_code, day: cur.is_day === 1, humidity: cur.relative_humidity_2m, wind: cur.wind_speed_10m,
      city: c.city, daily: (d.time || []).map((t, i) => ({ date: t, max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], code: d.weather_code[i] })) } };
    return wx.data;
  } catch (e) { return wx ? wx.data : null; }
}

// ---------- daily wallpaper (Bing image of the day, cached on disk) ----------
const WP_DIR = path.join(U.DATA, 'wallpapers');
async function dailyWallpaper() {
  try { fs.mkdirSync(WP_DIR, { recursive: true }); } catch (e) {}
  const today = new Date().toISOString().slice(0, 10);
  const f = path.join(WP_DIR, 'daily-' + today + '.jpg');
  const meta = path.join(WP_DIR, 'daily-' + today + '.json');
  if (fs.existsSync(f)) return { file: f, meta: U.readJson(meta, {}) };
  try {
    const j = await U.fetchJson('https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=en-US');
    const img = j.images && j.images[0];
    if (!img) throw new Error('no image');
    const url = 'https://www.bing.com' + img.urlbase + '_1920x1080.jpg';
    await U.download(url, f + '.part');
    fs.renameSync(f + '.part', f);
    U.writeJson(meta, { title: img.title, copyright: img.copyright });
    // keep the last 7
    fs.readdirSync(WP_DIR).filter((x) => /^daily-/.test(x)).sort().slice(0, -14).forEach((x) => { try { fs.unlinkSync(path.join(WP_DIR, x)); } catch (e) {} });
    return { file: f, meta: { title: img.title, copyright: img.copyright } };
  } catch (e) {
    const old = fs.readdirSync(WP_DIR).filter((x) => /^daily-.*\.jpg$/.test(x)).sort().pop();
    return old ? { file: path.join(WP_DIR, old), meta: U.readJson(path.join(WP_DIR, old.replace('.jpg', '.json')), {}) } : null;
  }
}

// ---------- nature gallery: recent Bing images of the day, 1920x1080, cached on the TV ----------
let galleryAt = 0, gallery = [];
async function wallGallery(force) {
  try { fs.mkdirSync(WP_DIR, { recursive: true }); } catch (e) {}
  if (!force && gallery.length && Date.now() - galleryAt < 6 * 3600000) return gallery;
  const metaF = path.join(WP_DIR, 'gallery.json');
  let list = U.readJson(metaF, []);
  try {
    const seen = {};
    for (const idx of [0, 8]) {
      const j = await U.fetchJson('https://www.bing.com/HPImageArchive.aspx?format=js&idx=' + idx + '&n=8&mkt=en-US');
      for (const img of j.images || []) {
        const id = String(img.startdate || img.hsh || '').replace(/[^0-9a-z]/gi, '');
        if (!id || seen[id]) continue;
        seen[id] = 1;
        const f = path.join(WP_DIR, 'g-' + id + '.jpg');
        if (!fs.existsSync(f)) { try { await U.download('https://www.bing.com' + img.urlbase + '_1920x1080.jpg', f + '.part'); fs.renameSync(f + '.part', f); } catch (e) { continue; } }
        const th = path.join(WP_DIR, 't-' + id + '.jpg');
        if (!fs.existsSync(th)) { try { await U.download('https://www.bing.com' + img.urlbase + '_400x240.jpg', th + '.part'); fs.renameSync(th + '.part', th); } catch (e) {} }
        if (!list.find((x) => x.id === id)) list.push({ id, title: img.title || '', copyright: img.copyright || '' });
      }
    }
    // keep at most 24 newest, delete the rest
    list.sort((a, b) => b.id.localeCompare(a.id));
    list.slice(24).forEach((x) => { ['g-', 't-'].forEach((pfx) => { try { fs.unlinkSync(path.join(WP_DIR, pfx + x.id + '.jpg')); } catch (e) {} }); });
    list = list.slice(0, 24).filter((x) => fs.existsSync(path.join(WP_DIR, 'g-' + x.id + '.jpg')));
    U.writeJson(metaF, list);
  } catch (e) { U.log('gallery ' + e.message); }
  gallery = list; galleryAt = Date.now(); wallGallery.thumbs = true;
  return gallery;
}
function galleryFile(id, thumb) {
  if (!/^[0-9a-z]+$/i.test(id)) return null;
  const t = path.join(WP_DIR, 't-' + id + '.jpg');
  return thumb && fs.existsSync(t) ? t : path.join(WP_DIR, 'g-' + id + '.jpg');
}

// re-apply persistent state at service start (adblock survives reboots)
async function boot() {
  try { if (fs.existsSync(path.join(ROOT, 'adblock-enabled')) && !adblockActive()) await adblock(true); } catch (e) { U.log('boot adblock ' + e); }
  // Wait for LG's preload manager, then sync only G4-managed apps. Other LG defaults stay untouched.
  // Direct user changes still apply immediately.
  setTimeout(async () => {
    try {
      // 2.2.1: LG's isEnabled flag must equal G4's choice (not only the effective state, see preloadSet)
      const conf = preloadGet(), q = await preloadQuery(true);
      for (const id of PRELOAD_MANAGED) if (conf[id] !== undefined && q.enabled[id] !== undefined && q.enabled[id] !== !!conf[id]) await luna.call('luna://com.webos.service.preloadmanager/setPreloadPolicy', { application: { id, isEnabled: !!conf[id] } });
    } catch (e) { U.log('boot preload sync ' + e); }
  }, BOOT_PRELOAD_DELAY);
}

module.exports = { wallGallery, galleryFile, stats, procs, preloadGet, preloadLive, preloadSet, preloadCheck, perfMode, boost, adblock, adblockActive, homeTarget, homeIsG4, weather, dailyWallpaper, boot, HEAVY };
