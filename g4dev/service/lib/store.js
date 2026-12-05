'use strict';
// App store: webOSbrew-format repositories, install/update/remove jobs with progress, local IPKs.
const fs = require('fs');
const path = require('path');
const luna = require('./luna');
const U = require('./util');

const DEFAULT_SOURCES = [
  { id: 'webosbrew', name: 'webOS Homebrew', url: 'https://repo.webosbrew.org/api/apps.json', base: 'https://repo.webosbrew.org/api/' },
  { id: 'webosbrew-nonfree', name: 'webOS Homebrew (non-free)', url: 'https://repo.webosbrew.org/api/non-free/apps.json', base: 'https://repo.webosbrew.org/api/non-free/' }
];
// never removed/overwritten from the store UI
const PROTECTED = /^(app\.vitranslator\.tv|com\.couchsubs\.tv|org\.webosbrew\.hbchannel|com\.g4dev\.(home|vpn))$/;
// homebrew packages that reuse a built-in app id: installed side by side under their own id
const ALIAS = { 'youtube.leanback.v4': { id: 'org.webosbrew.youtube.adfree', title: 'YouTube AdFree' } };
const CACHE = path.join(U.DATA, 'catalog-cache.json');
const DL_DIR = '/tmp/g4store';
let catalog = U.readJson(CACHE, null);

function sources() {
  const extra = (U.getConfig().storeSources || []).filter((s) => s && /^https:\/\/[^\s]+\.json$/.test(s.url));
  return DEFAULT_SOURCES.concat(extra.map((s, i) => ({ id: 'custom' + i, name: s.name || s.url, url: s.url, base: s.url.replace(/[^/]+$/, '') })));
}

function cmpVer(a, b) {
  const pa = String(a || '0').split(/[.+-]/).map((x) => parseInt(x, 10) || 0), pb = String(b || '0').split(/[.+-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d > 0 ? 1 : -1; }
  return 0;
}

const CATS = [
  ['games', /game|2048|puzzle|arcade|retro|emulat|chess|tetris|snake|doom|quake|nes|snes|pinball/],
  ['media', /video|media|player|stream|cinema|movie|jellyfin|kodi|stremio|youtube|plex|iptv|tube|twitch|anime|film|emby/],
  ['music', /music|audio|radio|sound|spotify|podcast/],
  ['tools', /tool|util|manager|debloat|tweak|block|clean|adfree|monitor|ssh|root|hyperion|ambilight|piccap|capture|screensaver|input|hook|ftp|vpn|wireguard|dev|update/],
  ['look', /screensaver|wallpaper|aerial|clock|theme|launcher|home/]
];
function catOf(p) {
  const t = ((p.title || '') + ' ' + (p.shortDescription || '') + ' ' + (p.id || '')).toLowerCase();
  for (const c of CATS) if (c[1].test(t)) return c[0];
  return 'other';
}

async function refresh() {
  const all = [];
  for (const s of sources()) {
    try {
      const j = await U.fetchJson(s.url, { timeout: 20000 });
      (j.packages || []).forEach((p) => {
        const m = p.manifest || {};
        all.push({
          id: p.id || m.id, title: p.title || m.title || p.id, version: m.version || '', source: s.id, sourceName: s.name,
          icon: p.iconUri || m.iconUri || '', detailIcon: p.detailIconUri || '', short: p.shortDescription || m.appDescription || '',
          descUrl: p.fullDescriptionUrl ? new URL(p.fullDescriptionUrl, s.base).toString() : '',
          ipkUrl: m.ipkUrl || '', sha256: (m.ipkHash || {}).sha256 || '', size: m.ipkSize || 0, installedSize: m.installedSize || 0,
          root: !!m.rootRequired, sourceUrl: m.sourceUrl || '', screenshots: (p.screenshots || []).map((x) => (typeof x === 'string' ? x : x.url || x.uri)).filter(Boolean),
          featured: !!p.featured, req: (p.requirements || {}).webosRelease || '', type: m.type || ''
        });
      });
    } catch (e) { U.log('catalog ' + s.id + ' failed: ' + e.message); }
  }
  if (all.length) {
    all.forEach((a) => { a.cat = catOf(a); });
    catalog = { at: Date.now(), apps: all };
    U.writeJson(CACHE, catalog);
  }
  return catalog;
}

async function getCatalog(tv, force) {
  if (force || !catalog || Date.now() - catalog.at > 6 * 3600000) {
    if (catalog && !force) refresh().catch(() => {}); // stale-while-revalidate
    else await refresh();
  }
  const apps = await tv.listApps();
  const inst = {};
  apps.forEach((a) => { inst[a.id] = a; });
  const list = ((catalog && catalog.apps) || []).map((p) => {
    const alias = ALIAS[p.id];
    const same = inst[p.id];
    const i = alias ? inst[alias.id] : (same && same.dev ? same : null);
    // a built-in/store app with the same id is NOT this package (e.g. official YouTube vs YouTube AdFree)
    const builtin = !!(same && !same.dev);
    return Object.assign({}, p, {
      appId: alias ? alias.id : p.id, installed: !!i, installedVersion: i ? i.version : '', update: !!(i && cmpVer(p.version, i.version) > 0),
      builtin, sideBySide: !!alias, conflict: builtin && !alias, protected: PROTECTED.test(p.id)
    });
  });
  return { at: catalog ? catalog.at : 0, apps: list, updates: list.filter((p) => p.update).length, sources: sources().map((s) => ({ id: s.id, name: s.name })) };
}

async function description(id) {
  const p = ((catalog && catalog.apps) || []).find((x) => x.id === id);
  if (!p || !p.descUrl) return '';
  try {
    const html = (await U.fetchUrl(p.descUrl, { timeout: 15000, max: 512 * 1024 })).toString('utf8');
    // plain text with paragraph breaks (UI renders as text, never as HTML)
    return html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<\/(p|div|h\d|li|br)>|<br\s*\/?>/gi, '\n').replace(/<li[^>]*>/gi, '• ')
      .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/\n\s*\n+/g, '\n\n').trim().slice(0, 6000);
  } catch (e) { return ''; }
}

// ---------- jobs ----------
const jobs = {};
let jobSeq = 0;
function newJob(kind, id, title) {
  const j = { jid: ++jobSeq + '-' + Date.now().toString(36), kind, id, title: title || id, state: 'queued', progress: 0, message: '', started: Date.now() };
  jobs[j.jid] = j;
  // prune old
  Object.keys(jobs).forEach((k) => { if (Date.now() - jobs[k].started > 3600000 && ['done', 'error'].indexOf(jobs[k].state) >= 0) delete jobs[k]; });
  return j;
}
function listJobs() { return Object.values(jobs).sort((a, b) => b.started - a.started).slice(0, 20); }

function installIpk(file, job) {
  return new Promise((resolve) => {
    let finished = false;
    job.state = 'installing'; job.message = 'installing';
    const sub = luna.subscribe('luna://com.webos.appInstallService/dev/install', { id: 'com.ares.defaultName', ipkUrl: file }, (m) => {
      if (finished) return;
      const d = m.details || {};
      if (typeof d.progress === 'number') job.progress = 50 + Math.round(d.progress / 2);
      const st = String(d.state || m.statusValue || '');
      if (d.errorCode || /fail|error/i.test(st) || m.returnValue === false) {
        finished = true; sub.stop(); job.state = 'error'; job.message = d.reason || d.errorCode || m.errorText || st || 'install failed'; resolve(false);
      } else if (/installed/i.test(st)) {
        finished = true; sub.stop(); job.state = 'done'; job.progress = 100; job.message = 'installed'; resolve(true);
      } else if (st) job.message = st;
    }, { restart: false });
    setTimeout(() => { if (!finished) { finished = true; sub.stop(); job.state = 'error'; job.message = 'install timeout'; resolve(false); } }, 240000);
  });
}

async function install(tv, opts) {
  let p = null;
  if (opts.id) {
    if (!catalog) await refresh();
    p = ((catalog && catalog.apps) || []).find((x) => x.id === opts.id);
    if (!p) return { returnValue: false, errorText: 'not in catalog' };
    if (PROTECTED.test(p.id)) return { returnValue: false, errorText: 'protected app' };
    const same = (await tv.listApps()).find((a) => a.id === p.id);
    if (same && !same.dev && !ALIAS[p.id]) return { returnValue: false, errorText: 'conflicts with a built-in app of the same id' };
  }
  const url = p ? p.ipkUrl : String(opts.url || '');
  const local = opts.file ? String(opts.file) : '';
  if (!local && !/^https?:\/\/[^\s]+$/.test(url)) return { returnValue: false, errorText: 'bad url' };
  if (local && !(/^(\/tmp\/usb\/|\/media\/internal\/|\/media\/developer\/g4data\/uploads\/)/.test(local) && /\.ipk$/i.test(local) && local.indexOf('..') < 0)) return { returnValue: false, errorText: 'bad file' };
  const job = newJob(p && p.installed !== false ? 'install' : 'install', p ? p.id : (local || url).split('/').pop(), p ? p.title : '');
  (async () => {
    try {
      let file = local;
      if (!local) {
        fs.mkdirSync(DL_DIR, { recursive: true });
        file = path.join(DL_DIR, (p ? p.id : 'pkg-' + Date.now()) + '.ipk');
        job.state = 'downloading';
        const res = await U.download(url, file, (got, total) => { job.progress = total ? Math.round(45 * got / total) : Math.min(45, Math.round(got / 200000)); job.message = Math.round(got / 1024) + ' KB'; });
        if (p && p.sha256 && res.sha256 !== p.sha256) throw new Error('sha256 mismatch');
        job.progress = 50;
      }
      const alias = p && ALIAS[p.id];
      if (alias) {
        job.message = 'repack ' + alias.id;
        const out = file.replace(/\.ipk$/, '') + '.g4.ipk';
        const r = await U.run('/usr/bin/python3', ['-I', path.join(__dirname, 'repack.py'), file, out, alias.id, alias.title], { timeout: 60000 });
        if (r.code !== 0) throw new Error('repack failed: ' + (r.err || r.out).trim().slice(-200));
        try { fs.unlinkSync(file); } catch (e) {}
        file = out;
      }
      const ok = await installIpk(file, job);
      if (!local) try { fs.unlinkSync(file); } catch (e) {}
      await tv.listApps(true);
      U.audit('install', job.id + ' ' + (p ? p.version : url || local), ok);
    } catch (e) { job.state = 'error'; job.message = String(e.message || e); U.audit('install', job.id + ' ' + job.message, false); }
  })();
  return { returnValue: true, job };
}

async function uninstall(tv, id) {
  if (ALIAS[id]) id = ALIAS[id].id;
  if (!/^[A-Za-z0-9._-]+$/.test(id) || PROTECTED.test(id)) return { returnValue: false, errorText: 'protected or bad id' };
  const apps = await tv.listApps();
  const a = apps.find((x) => x.id === id);
  if (!a) return { returnValue: false, errorText: 'not installed' };
  if (!a.dev) return { returnValue: false, errorText: 'only homebrew (developer) apps can be removed here' };
  const job = newJob('remove', id, a.title);
  job.state = 'removing';
  (async () => {
    const r = await luna.call('luna://com.webos.appInstallService/dev/remove', { id }, 60000);
    await new Promise((res) => setTimeout(res, 2500));
    const after = await tv.listApps(true);
    const gone = !after.find((x) => x.id === id);
    job.state = gone ? 'done' : 'error'; job.progress = 100; job.message = gone ? 'removed' : (r.errorText || 'remove failed');
    U.audit('uninstall', id, gone);
  })();
  return { returnValue: true, job };
}

// local .ipk files on USB / internal storage / phone uploads
function localIpks() {
  const roots = ['/tmp/usb', '/media/internal', path.join(U.DATA, 'uploads')];
  const out = [];
  function walk(d, depth) {
    if (depth > 3 || out.length > 200) return;
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      if (e.name[0] === '.') continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f, depth + 1);
      else if (/\.ipk$/i.test(e.name)) { try { out.push({ file: f, name: e.name, size: fs.statSync(f).size }); } catch (x) {} }
    }
  }
  roots.forEach((r) => walk(r, 0));
  return out;
}

module.exports = { ALIAS, getCatalog, refresh, description, install, uninstall, listJobs, localIpks, cmpVer, PROTECTED };
