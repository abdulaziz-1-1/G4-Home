'use strict';
// Simulation of the boot preload sync (g4dev/service/lib/sys.js boot()) on a virtual clock with LG's preload
// manager stubbed: 2.2 waits 60 s after start and touches only the apps G4 manages; a user's change is immediate.
// 2.2.1: LG's isEnabled flag follows G4's choice even when LG does not allow the app, and preloadCheck
// repairs a preload LG switched back on.
// Run: node tools/qa/preload_boot_sim.js   (G4_LIB=<dir> to run against another version's lib/)
const path = require('path');
const LIB = process.env.G4_LIB || path.join(__dirname, '..', '..', 'g4dev', 'service', 'lib');

let now = 0, seq = 0, timers = [];
Date.now = () => now;
global.setTimeout = (fn, ms) => { const t = { id: ++seq, at: now + Math.max(0, ms || 0), fn }; timers.push(t); return t; };
global.clearTimeout = (t) => { timers = timers.filter((x) => x !== t); };
const flush = () => new Promise((r) => setImmediate(r));
async function advance(ms) {
  const end = now + ms;
  for (;;) {
    for (let i = 0; i < 5; i++) await flush();
    timers.sort((a, b) => a.at - b.at || a.id - b.id);
    const t = timers[0];
    if (!t || t.at > end) break;
    timers.shift(); now = t.at; t.fn();
  }
  now = end; for (let i = 0; i < 5; i++) await flush();
}

// conf file = G4's choices + LG's own defaults; live policy = what LG runs now
const CONF = { 'com.webos.app.home': false, netflix: false, amazon: false, 'youtube.leanback.v4': true, airplay: true, 'com.webos.app.livetv': true };
const LIVE = { 'com.webos.app.home': true, netflix: true, amazon: true, 'youtube.leanback.v4': true, airplay: false, 'com.webos.app.livetv': true }; // isEnabled
const ALLOWED = { amazon: false }; // isAllowed (LG's own flag; true when not listed here)
let lgReadyAt = 30000; // LG's preload manager answers only 30 s after the service start (boot)
const calls = [];
const luna = {
  call: async (uri, p) => {
    calls.push({ at: now, m: uri.split('/').pop(), p });
    if (/getPreloadPolicy/.test(uri)) {
      if (now < lgReadyAt) { await new Promise((r) => setTimeout(r, 8000)); return { returnValue: false, errorText: 'luna timeout' }; }
      return { returnValue: true, applications: Object.keys(LIVE).map((id) => ({ id, isAllowed: ALLOWED[id] !== false, isEnabled: LIVE[id] })) };
    }
    if (/setPreloadPolicy/.test(uri)) { LIVE[p.application.id] = p.application.isEnabled; return { returnValue: true }; }
    return { returnValue: true };
  },
  subscribe() { return { kill() {} }; }, onResult() {}
};
const U = { DATA: require('os').tmpdir(), BASE: require('os').tmpdir(), log() {}, audit() {}, getConfig: () => ({}), setConfig() {},
  readJson: (f, d) => (/preload-manager-conf/.test(f) ? { allowedApps: Object.assign({}, CONF) } : d), writeJson: (f, o) => { if (/preload-manager-conf/.test(f)) Object.assign(CONF, o.allowedApps); }, run: async () => ({}) };
require.cache[path.join(LIB, 'luna.js')] = { id: 'luna', filename: path.join(LIB, 'luna.js'), loaded: true, exports: luna };
require.cache[path.join(LIB, 'util.js')] = { id: 'util', filename: path.join(LIB, 'util.js'), loaded: true, exports: U };
const fs = require('fs');
const exists = fs.existsSync, copy = fs.copyFileSync;
fs.existsSync = (f) => (/preload-backup|adblock-enabled/.test(f) ? true : exists(f));
fs.copyFileSync = () => {};
const sys = require(path.join(LIB, 'sys.js'));

let fails = 0;
const check = (name, ok, d) => { if (!ok) fails++; console.log('%s %s %s', ok ? 'PASS' : 'FAIL', name, d === undefined ? '' : JSON.stringify(d)); };
(async () => {
  sys.boot();
  await advance(20000);
  const early = calls.filter((c) => c.m === 'getPreloadPolicy');
  check('no preload query in the first 20 s after start (LG still starting)', early.length === 0, early.map((c) => c.at));
  await advance(50000);
  const q = calls.filter((c) => c.m === 'getPreloadPolicy');
  check('one query about 60 s after start, answered', q.length === 1 && q[0].at >= 60000 && q[0].at < 61000, q.map((c) => c.at));
  const sets = calls.filter((c) => c.m === 'setPreloadPolicy').map((c) => c.p.application.id + '=' + c.p.application.isEnabled);
  check('only G4-managed apps changed (LG Home off, Netflix off)', sets.includes('com.webos.app.home=false') && sets.includes('netflix=false') && sets.every((x) => /^(com\.webos\.app\.home|netflix|amazon)=/.test(x)), sets);
  check('2.2.1: an app G4 keeps off has enabled=false even while LG does not allow it (amazon)', sets.includes('amazon=false') && LIVE.amazon === false, sets);
  check("LG's own default (airplay) left as LG set it", LIVE.airplay === false, { airplay: LIVE.airplay });
  // a user's change stays immediate
  const t0 = now; calls.length = 0;
  sys.preloadSet('youtube.leanback.v4', false);
  await advance(100);
  const u = calls.filter((c) => c.m === 'setPreloadPolicy');
  check("a user's change applies at once (< 1 s, no 60 s wait)", u.length === 1 && u[0].at - t0 < 1000 && LIVE['youtube.leanback.v4'] === false, u.map((c) => c.at - t0));
  // LG allows LG Home again at runtime and writes home=true into the conf file
  ALLOWED['com.webos.app.home'] = true; CONF['com.webos.app.home'] = true;
  check('LG re-allowing LG Home does not turn its preload on (enabled stays false)', LIVE['com.webos.app.home'] === false);
  await advance(5000); calls.length = 0;
  const r = await sys.preloadCheck('com.webos.app.home', false);
  await advance(100);
  check('preloadCheck finds the drift and puts the conf file back', r.drift === true && CONF['com.webos.app.home'] === false && LIVE['com.webos.app.home'] === false, { r, conf: CONF['com.webos.app.home'] });
  await advance(5000); calls.length = 0;
  const r2 = await sys.preloadCheck('com.webos.app.home', false);
  await advance(100);
  check('no drift -> nothing written or set', r2.drift === false && calls.filter((c) => c.m === 'setPreloadPolicy').length === 0, r2);
  console.log('SUMMARY: %d FAIL', fails);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

