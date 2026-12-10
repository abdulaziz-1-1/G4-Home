'use strict';
// G4 Privacy & Performance Shield (v1.2)
// Blocks LG ad / ACR / telemetry daemons by bind-mounting a stub (exit 0) over their binaries
// (RAM-only, re-applied at boot by the service, fully reversible by unmounting), turns ACR
// ("Live Plus") off through the official setting, and stops preloading LG's own home while G4
// is the home app. Never touches the app store, updates, accounts or OLED/thermal protection.
const fs = require('fs');
const path = require('path');
const U = require('./util');
const luna = require('./luna');

const ROOT = '/var/lib/webosbrew/g4dev';
const STATE = path.join(ROOT, 'shield.json');
const STUB = path.join(ROOT, 'stub-exit0');
const GROUPS = {
  acr: { bins: ['/usr/sbin/acr2'], setting: true, def: true },                         // automatic content recognition (what you watch)
  ads: { bins: ['/usr/sbin/admanager'], def: true },                                    // ad manager
  nudge: { bins: ['/usr/sbin/nudge'], def: true },                                      // promotional nudges / pop-ups
  sports: { bins: ['/usr/sbin/sportsalarm'], def: true },                               // sports alerts service
  telemetry: { bins: ['/usr/sbin/uploadd', '/usr/sbin/rdxd', '/usr/sbin/contentminer'], def: true }, // log upload, diagnostics, content mining
  alexa: { bins: ['/usr/sbin/amazon-alexa-adapter', '/usr/sbin/trigger_alexa'], def: false },
  thinq: { bins: ['/usr/sbin/trigger_thinq', '/usr/sbin/lg.thinqai.adapter'], def: false }
};

function state() {
  const s = U.readJson(STATE, null);
  if (s) return s;
  const d = { enabled: false, groups: {}, lgHomePreload: true };
  Object.keys(GROUPS).forEach((g) => { d.groups[g] = GROUPS[g].def; });
  return d;
}
function mounted(target) {
  try { return fs.readFileSync('/proc/mounts', 'utf8').split('\n').some((l) => l.split(' ')[1] === target); } catch (e) { return false; }
}
function pidsOf(bin) {
  const name = path.basename(bin), out = [];
  for (const p of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(p)) continue;
    try {
      const c = fs.readFileSync('/proc/' + p + '/cmdline', 'utf8').split('\0')[0];
      if (c === bin || path.basename(c) === name) out.push(+p);
    } catch (e) {}
  }
  return out;
}
function ensureStub() {
  if (!fs.existsSync(STUB)) fs.writeFileSync(STUB, '#!/bin/sh\n# G4 shield stub: service disabled by the user (reversible)\nexit 0\n');
  fs.chmodSync(STUB, 0o755);
}
async function block(bin) {
  if (!fs.existsSync(bin)) return 'missing';
  if (!mounted(bin)) {
    const r = await U.run('/bin/mount', ['--bind', STUB, bin]);
    if (r.code !== 0) return 'mount failed: ' + r.err.trim();
  }
  pidsOf(bin).forEach((pid) => { try { process.kill(pid, 'SIGTERM'); } catch (e) {} });
  await new Promise((r) => setTimeout(r, 1500));
  // some daemons ignore SIGTERM; if systemd/hubd restarts them they now exec the stub and exit
  pidsOf(bin).forEach((pid) => { try { process.kill(pid, 'SIGKILL'); } catch (e) {} });
  return 'blocked';
}
async function unblock(bin) {
  if (mounted(bin)) { const r = await U.run('/bin/umount', [bin]); if (r.code !== 0) return 'umount failed: ' + r.err.trim(); }
  return 'restored';
}
async function setAcr(off) {
  return luna.call('luna://com.webos.settingsservice/setSystemSettings', { category: 'option', settings: { livePlus: off ? 'off' : 'on' } });
}
const TAKEOVER = '/var/webos-profile/override/g4dev.json';
const LG_HOME = 'com.webos.app.home';
// pids of LG's flutter home process (the stock LG Home app)
function lgHomePids() {
  const out = [];
  for (const p of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(p)) continue;
    try { const st = fs.readFileSync('/proc/' + p + '/stat', 'utf8'); if (st.slice(st.indexOf('(') + 1, st.lastIndexOf(')')) === 'fapp.home') out.push(+p); } catch (e) {}
  }
  return out;
}
async function closeLgHome(stillWanted) {
  const c = await luna.call('luna://com.webos.applicationManager/closeByAppId', { id: LG_HOME });
  if (c.returnValue === false) await luna.call('luna://com.webos.applicationManager/close', { id: LG_HOME });
  // 2.2.1: the user opened LG Home while it was being closed: do not kill the new one
  if (stillWanted && !stillWanted()) return;
  // SAM keeps the preloaded flutter home alive; with preloading off it is not respawned
  lgHomePids().forEach((pid) => { try { process.kill(pid, 'SIGTERM'); } catch (e) {} });
}
async function lgHomePreload(on, sys, tv) {
  // LG's flutter home stays preloaded (~80 MB) even though G4 is the home app
  sys.preloadSet(LG_HOME, !!on);
  // 2.2.1: closed only while G4 is really in front (read fresh): the boot apply (15 s after every service start) used to
  // close an LG Home the user had just opened — e.g. as the fallback right after G4 failed.
  // Otherwise the check after the return to G4 / every 30 min closes it.
  if (!on && (!tv || await g4FrontNow(tv))) await closeLgHome(tv ? () => Date.now() >= tv.state.allowLgHomeUntil : null);
}
// is LG Home allowed to stay preloaded? (the user's setting; always yes when G4 is not the home app)
function lgHomeWanted() { const s = state(); return !(s.enabled && fs.existsSync(TAKEOVER) && s.lgHomePreload === false); }
// after LG Home was on screen (SAM's last_input_handler shows it when an app closes; or the user
// opened it) and G4 is back in front, and every 30 min: LG Home is not left resident and its preload stays as the user
// set it (LG switched it back on by itself). Never while LG Home is in front or within the user's LG Home window, so it
// can always be opened by hand and stays usable as the fallback when G4 cannot come to the front.
let checking = false;
// G4 really in front with the TV on and not powering off, read fresh at this moment (never a stale value), and not
// inside the user's LG Home window
async function g4FrontNow(tv) {
  if (tv.state.fg !== 'com.g4dev.home' || Date.now() < tv.state.allowLgHomeUntil) return false; // cheap first look
  if (Date.now() - (tv.state.powerAt || 0) < 3000) return false;                                 // power just changed
  const n = await tv.liveFront();
  return n.ok && n.fg === 'com.g4dev.home' && /^(Active|Screen ?Saver)$/.test(n.power) && !/off|suspend|standby|reboot/i.test(n.processing) &&
    Date.now() >= tv.state.allowLgHomeUntil;
}
async function enforceLgHome(sys, tv, reason) {
  if (checking) return { skipped: 'busy' };
  if (lgHomeWanted()) return { skipped: 'LG Home preload allowed by the settings' };
  checking = true;
  try {
    if (!(await g4FrontNow(tv))) return { skipped: 'G4 not in front / TV not on' };
    const chk = await sys.preloadCheck(LG_HOME, false);
    let resident = lgHomePids().length;
    // the preload fix above is always kept; LG Home is closed only if G4 is still in front right now (read again)
    if (resident && !(await g4FrontNow(tv))) resident = 0;
    else if (resident) await closeLgHome(() => Date.now() >= tv.state.allowLgHomeUntil);
    const r = { reason, drift: chk.drift, conf: chk.conf, enabled: chk.enabled, allowed: chk.allowed, live: chk.live, resident, closed: resident > 0 };
    if (chk.drift || resident) U.audit('lg-home', reason + ': ' + (chk.drift ? 'preload back on (conf ' + chk.conf + ', enabled ' + chk.enabled + ', allowed ' + chk.allowed + ') → off' : 'preload off') + (resident ? ', resident LG Home closed' : ''));
    return r;
  } finally { checking = false; }
}

async function apply(sys, tv) {
  const s = state();
  ensureStub();
  const res = {};
  for (const g of Object.keys(GROUPS)) {
    const want = s.enabled && s.groups[g];
    for (const bin of GROUPS[g].bins) res[bin] = want ? await block(bin) : await unblock(bin);
    if (GROUPS[g].setting) await setAcr(want);
  }
  await lgHomePreload(lgHomeWanted(), sys, tv);
  return res;
}
async function configure(patch, sys, tv) {
  const s = state();
  if (patch.enabled !== undefined) s.enabled = !!patch.enabled;
  if (patch.groups) Object.keys(patch.groups).forEach((g) => { if (GROUPS[g]) s.groups[g] = !!patch.groups[g]; });
  if (patch.lgHomePreload !== undefined) s.lgHomePreload = !!patch.lgHomePreload;
  U.writeJson(STATE, s);
  const res = await apply(sys, tv);
  U.audit('shield', JSON.stringify({ enabled: s.enabled, groups: s.groups, lgHomePreload: s.lgHomePreload }));
  return { returnValue: true, state: status(), result: res };
}
function status() {
  const s = state();
  const groups = {};
  Object.keys(GROUPS).forEach((g) => {
    groups[g] = { on: !!s.groups[g], blocked: GROUPS[g].bins.every((b) => !fs.existsSync(b) || mounted(b)), running: GROUPS[g].bins.reduce((n, b) => n + pidsOf(b).length, 0) };
  });
  return { enabled: s.enabled, lgHomePreload: s.lgHomePreload !== false, groups };
}
async function boot(sys, tv) { if (state().enabled) { try { await apply(sys, tv); U.log('shield applied at boot'); } catch (e) { U.log('shield boot ' + e); } } }

module.exports = { status, configure, apply, boot, enforceLgHome, lgHomeWanted, lgHomePids, lgHomePreload, GROUPS };
