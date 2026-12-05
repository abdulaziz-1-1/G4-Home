'use strict';
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');

const BASE = '/media/developer/apps/usr/palm/services/com.g4dev.service';
const DATA = '/media/developer/g4data'; // persistent, survives app reinstall
try { fs.mkdirSync(DATA, { recursive: true }); } catch (e) {}

function log(msg) {
  try {
    const f = path.join(BASE, 'service.log');
    const st = fs.existsSync(f) ? fs.statSync(f) : null;
    if (st && st.size > 512 * 1024) fs.renameSync(f, f + '.1');
    fs.appendFileSync(f, '[' + new Date().toISOString() + '] ' + msg + '\n');
  } catch (e) {}
}
function readJson(f, def) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return def; } }
function writeJson(f, obj) {
  try { const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(obj, null, 1)); fs.renameSync(tmp, f); return true; } catch (e) { return false; }
}

// ---- config (server-side so TV + phone share it) ----
const CONFIG = path.join(DATA, 'config.json');
const LEGACY_CONFIG = path.join(BASE, 'config.json');
const CONFIG_DEFAULTS = {
  lang: 'ar', theme: 'dark', accent: 'gold', wallpaper: 'aurora', motion: true, clock24: false,
  perfMode: 'balanced', lat: 24.71, lon: 46.67, city: 'الرياض',
  favorites: ['youtube.leanback.v4', 'netflix', 'com.apple.appletv', 'amazon', 'com.webos.app.hdmi1'],
  hidden: [], order: [], shortcuts: { red: 'cc', green: 'apps', yellow: 'media', blue: 'settings' },
  ambientMinutes: 3, storeSources: [], homeRows: ['favorites', 'inputs', 'quick', 'recent'], recents: []
};
function getConfig() {
  let c = readJson(CONFIG, null);
  if (!c) { c = Object.assign({}, CONFIG_DEFAULTS, pick(readJson(LEGACY_CONFIG, {}), ['lang', 'theme', 'perfMode', 'lat', 'lon'])); writeJson(CONFIG, c); }
  return Object.assign({}, CONFIG_DEFAULTS, c);
}
// keys the UI/phone may write through /api/config (profiles + PIN only via the family API)
const CONFIG_KEYS = Object.keys(CONFIG_DEFAULTS).concat(['adblock', 'numerals', 'appSort', 'wallPhoto', 'prayerShow', 'ambientStyle', 'textScale']);
const INTERNAL_KEYS = ['profiles', 'activeProfile', 'familyPin'];
function setConfig(patch, internal) {
  const c = getConfig();
  Object.keys(patch || {}).forEach((k) => { if (CONFIG_KEYS.indexOf(k) >= 0 || (internal && INTERNAL_KEYS.indexOf(k) >= 0)) c[k] = patch[k]; });
  writeJson(CONFIG, c);
  return c;
}
function pick(o, keys) { const r = {}; keys.forEach((k) => { if (o && o[k] !== undefined) r[k] = o[k]; }); return r; }

// ---- audit ----
const AUDIT = path.join(DATA, 'audit.json');
function audit(action, detail, ok) {
  const a = readJson(AUDIT, []);
  a.push({ at: new Date().toISOString(), action, detail: detail === undefined ? '' : detail, ok: ok !== false });
  writeJson(AUDIT, a.slice(-300));
}

// ---- shell (fixed argv only, never a shell string built from input) ----
function run(cmd, args, opts) {
  opts = opts || {};
  return new Promise((resolve) => {
    let out = '', err = '';
    const p = spawn(cmd, args || [], { stdio: ['ignore', 'pipe', 'pipe'], env: opts.env || process.env, cwd: opts.cwd });
    const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch (e) {} }, opts.timeout || 15000);
    p.stdout.on('data', (d) => { if (out.length < (opts.max || 4 << 20)) out += d; });
    p.stderr.on('data', (d) => { if (err.length < 65536) err += d; });
    p.on('error', (e) => { clearTimeout(t); resolve({ code: -1, out, err: String(e) }); });
    p.on('close', (code) => { clearTimeout(t); resolve({ code, out, err }); });
  });
}

// ---- HTTP(S) fetch with redirects ----
function fetchUrl(url, opts) {
  opts = opts || {};
  return new Promise((resolve, reject) => {
    let redirects = 0;
    function go(u) {
      const mod = u.startsWith('https:') ? https : http;
      const req = mod.get(u, { headers: Object.assign({ 'User-Agent': 'G4Home/1.0 (webOS)' }, opts.headers || {}), timeout: opts.timeout || 20000 }, (res) => {
        if ([301, 302, 303, 307, 308].indexOf(res.statusCode) >= 0 && res.headers.location && redirects++ < 8) {
          res.resume();
          return go(new URL(res.headers.location, u).toString());
        }
        if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
        if (opts.stream) return resolve(res);
        const chunks = []; let n = 0;
        res.on('data', (c) => { n += c.length; if (n <= (opts.max || 16 << 20)) chunks.push(c); });
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      });
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', reject);
    }
    go(url);
  });
}
async function fetchJson(url, opts) { return JSON.parse((await fetchUrl(url, opts)).toString('utf8')); }

// download to file with progress callback(bytes,total); returns sha256 hex
function download(url, dest, onProgress) {
  return fetchUrl(url, { stream: true, timeout: 60000 }).then((res) => new Promise((resolve, reject) => {
    const total = parseInt(res.headers['content-length'] || '0', 10);
    const hash = crypto.createHash('sha256');
    const out = fs.createWriteStream(dest);
    let got = 0, last = 0;
    res.on('data', (c) => {
      got += c.length; hash.update(c);
      const now = Date.now();
      if (onProgress && now - last > 300) { last = now; onProgress(got, total); }
    });
    res.on('error', reject);
    out.on('error', reject);
    out.on('finish', () => { if (onProgress) onProgress(got, total); resolve({ sha256: hash.digest('hex'), size: got }); });
    res.pipe(out);
  }));
}

function sha256File(f) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(f).on('data', (c) => h.update(c)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
}

module.exports = { BASE, DATA, log, readJson, writeJson, getConfig, setConfig, audit, run, fetchUrl, fetchJson, download, sha256File, pick };
