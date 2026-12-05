'use strict';
// G4 automation engine (v1.1): per-app picture/sound profiles, prayer times + reminders,
// daily auto power-off, night volume cap, adaptive preloading from real usage.
const path = require('path');
const fs = require('fs');
const U = require('./util');
const luna = require('./luna');

const FILE = path.join(U.DATA, 'auto.json');
const USAGE = path.join(U.DATA, 'usage.json');
const DEFAULTS = {
  profiles: {},                                   // appId -> { picture: 'cinema'|..., sound: 'cinema'|... }
  prayer: { enabled: true, remind: true, method: 'ummalqura', duckVolume: false },
  schedule: { offAt: '', nightCap: { enabled: false, from: '23:00', to: '07:00', max: 15 } },
  adaptivePreload: true
};
function get() {
  const c = U.readJson(FILE, {});
  return { profiles: c.profiles || {}, prayer: Object.assign({}, DEFAULTS.prayer, c.prayer), schedule: Object.assign({}, DEFAULTS.schedule, c.schedule, { nightCap: Object.assign({}, DEFAULTS.schedule.nightCap, (c.schedule || {}).nightCap) }), adaptivePreload: c.adaptivePreload !== false };
}
function set(patch) {
  const c = get();
  if (patch.profiles) c.profiles = patch.profiles;
  if (patch.prayer) Object.assign(c.prayer, patch.prayer);
  if (patch.schedule) { if (patch.schedule.nightCap) Object.assign(c.schedule.nightCap, patch.schedule.nightCap); if (patch.schedule.offAt !== undefined) c.schedule.offAt = /^([01]\d|2[0-3]):[0-5]\d$/.test(patch.schedule.offAt) ? patch.schedule.offAt : ''; }
  if (patch.adaptivePreload !== undefined) c.adaptivePreload = !!patch.adaptivePreload;
  U.writeJson(FILE, c);
  return c;
}

// ---------------------------------------------------------------- prayer times
// Astronomical algorithm (as in PrayTimes.js), Umm al-Qura parameters:
// Fajr 18.5°, Isha = Maghrib + 90 min (120 in Ramadan), Asr Shafi'i (shadow 1).
const rad = (d) => d * Math.PI / 180, deg = (r) => r * 180 / Math.PI;
const sin = (d) => Math.sin(rad(d)), cos = (d) => Math.cos(rad(d)), tan = (d) => Math.tan(rad(d));
const asin = (x) => deg(Math.asin(x)), acos = (x) => deg(Math.acos(x)), atan2 = (y, x) => deg(Math.atan2(y, x)), acot = (x) => deg(Math.atan(1 / x));
const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };
function julian(y, m, d) { if (m <= 2) { y -= 1; m += 12; } const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4); return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5; }
function sunPos(jd) {
  const D = jd - 2451545.0, g = fix(357.529 + 0.98560028 * D, 360), q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * sin(g) + 0.020 * sin(2 * g), 360), e = 23.439 - 0.00000036 * D;
  const RA = fix(atan2(cos(e) * sin(L), cos(L)) / 15, 24);
  return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - RA };
}
function isRamadan(date) {
  try { return /^9$/.test(new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', { month: 'numeric' }).format(date)); } catch (e) { return false; }
}
function prayerTimes(date, lat, lon) {
  const tz = -date.getTimezoneOffset() / 60;
  const jd = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lon / (15 * 24);
  const midDay = (t) => fix(12 - sunPos(jd + t).eqt, 24);
  const angleTime = (angle, t, ccw) => {
    const decl = sunPos(jd + t).decl, noon = midDay(t);
    const T = acos((-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat))) / 15;
    return noon + (ccw ? -T : T);
  };
  const asrTime = (factor, t) => { const decl = sunPos(jd + t).decl; return angleTime(-acot(factor + tan(Math.abs(lat - decl))), t); };
  const h = { fajr: angleTime(18.5, 5 / 24, true), sunrise: angleTime(0.833, 6 / 24, true), dhuhr: midDay(12 / 24), asr: asrTime(1, 13 / 24), maghrib: angleTime(0.833, 18 / 24) };
  const adj = (x) => x + tz - lon / 15;
  const out = {};
  Object.keys(h).forEach((k) => { out[k] = adj(h[k]); });
  out.isha = out.maghrib + (isRamadan(date) ? 2 : 1.5);
  const toDate = (hours) => { const d = new Date(date); d.setHours(0, 0, 0, 0); return new Date(d.getTime() + Math.round(hours * 60) * 60000); };
  const res = {};
  ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].forEach((k) => { res[k] = toDate(out[k]).getTime(); });
  return res;
}
const PRAYER_AR = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء', sunrise: 'الشروق' };
function prayers() {
  const cfg = U.getConfig();
  const now = new Date();
  const today = prayerTimes(now, cfg.lat, cfg.lon);
  const tm = new Date(now.getTime() + 86400000);
  const tomorrow = prayerTimes(tm, cfg.lat, cfg.lon);
  const order = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  let next = order.map((k) => ({ key: k, at: today[k] })).find((p) => p.at > now.getTime());
  if (!next) next = { key: 'fajr', at: tomorrow.fajr };
  return { city: cfg.city, today, next, method: 'Umm al-Qura' };
}

// ---------------------------------------------------------------- usage + adaptive preload
const HEAVY = ['youtube.leanback.v4', 'netflix', 'amazon', 'com.webos.app.browser', 'amazon.alexapr'];
function recordUsage(appId) {
  if (!appId || /^com\.(g4dev|webos\.app\.(home|quicksettings|splash|masterbrand|screensaver))/.test(appId)) return;
  const u = U.readJson(USAGE, {});
  const cut = Date.now() - 14 * 86400000;
  (u[appId] = (u[appId] || []).filter((t) => t > cut)).push(Date.now());
  Object.keys(u).forEach((k) => { u[k] = u[k].filter((t) => t > cut); if (!u[k].length) delete u[k]; });
  U.writeJson(USAGE, u);
}
function usageRank() {
  const u = U.readJson(USAGE, {});
  return Object.keys(u).map((id) => ({ id, count: u[id].length, last: Math.max.apply(null, u[id]) })).sort((a, b) => b.count - a.count);
}
// keep preloading only for the heavy apps you actually use (top 2 in the last 14 days)
async function adaptivePreload(sys, tv) {
  const c = get();
  if (!c.adaptivePreload || U.getConfig().perfMode !== 'balanced') return null;
  if (tv) { const pw = await tv.powerState().catch(() => ''); if (!/^(Active|Screen ?Saver)$/.test(pw)) return { skipped: pw || 'power unknown' }; }
  // learning phase: change nothing until there are at least 3 days / 10 launches of history
  const all = U.readJson(USAGE, {}), stamps = [].concat.apply([], Object.values(all));
  if (stamps.length < 10 || Date.now() - Math.min.apply(null, stamps) < 3 * 86400000) return { learning: true, launches: stamps.length };
  const used = usageRank().filter((x) => HEAVY.indexOf(x.id) >= 0 && x.count >= 2).slice(0, 2).map((x) => x.id);
  const res = {}, conf = sys.preloadGet(), changed = [];
  HEAVY.forEach((id) => { const on = used.indexOf(id) >= 0; res[id] = on; if (conf[id] !== on) { sys.preloadSet(id, on); changed.push(id + '=' + (on ? 'on' : 'off')); } });
  if (changed.length) U.audit('adaptive-preload', changed.join(' '));
  return res;
}

// ---------------------------------------------------------------- picture/sound profiles
// LG remembers picture mode per input, but all apps share one: G4 applies a profile when an
// app comes to the front and restores your previous mode when you leave it.
const STYLE = {
  sdr: { vivid: 'vivid', standard: 'normal', cinema: 'cinema', filmmaker: 'filmMaker', game: 'game', sports: 'sports', eco: 'eco', expert: 'expert2' },
  hdr: { vivid: 'hdrVivid', standard: 'hdrStandard', cinema: 'hdrCinema', filmmaker: 'hdrFilmMaker', game: 'hdrGame', sports: 'hdrStandard', eco: 'hdrEco', expert: 'hdrCinemaBright' },
  dolbyHdr: { vivid: 'dolbyHdrVivid', standard: 'dolbyHdrStandard', cinema: 'dolbyHdrCinema', filmmaker: 'dolbyHdrCinema', game: 'dolbyHdrGame', sports: 'dolbyHdrStandard', eco: 'dolbyHdrStandard', expert: 'dolbyHdrCinemaBright' }
};
let snapshot = null, applied = null;
async function applyProfile(tv, appId) {
  const c = get();
  const prof = c.profiles[appId];
  if (prof && (prof.picture || prof.sound)) {
    const av = await tv.av();
    if (!snapshot) snapshot = { pictureMode: av.picture.pictureMode, soundMode: av.sound.soundMode };
    const dr = (av.pictureDim && av.pictureDim.dynamicRange) || 'sdr';
    if (prof.picture) { const m = (STYLE[dr] || STYLE.sdr)[prof.picture]; if (m && m !== av.picture.pictureMode) await tv.setPicture('pictureMode', m); }
    if (prof.sound && prof.sound !== av.sound.soundMode) await tv.setSound('soundMode', prof.sound);
    applied = appId;
    U.audit('profile', appId + ' → ' + [prof.picture, prof.sound].filter(Boolean).join('/'));
  } else if (snapshot && appId && appId !== 'com.g4dev.home' && !/^com\.webos\.app\.(quicksettings|screensaver)/.test(appId)) {
    // left a profiled app: restore what you had before (only for the "default" input dimension)
    const s = snapshot; snapshot = null; applied = null;
    if (/^com\.webos\.app\.hdmi/.test(appId)) return; // inputs keep their own native memory
    const av = await tv.av();
    if (s.pictureMode && s.pictureMode !== av.picture.pictureMode) await tv.setPicture('pictureMode', s.pictureMode);
    if (s.soundMode && s.soundMode !== av.sound.soundMode) await tv.setSound('soundMode', s.soundMode);
    U.audit('profile', 'restored ' + s.pictureMode + '/' + s.soundMode);
  } else if (snapshot && appId === 'com.g4dev.home') {
    const s = snapshot; snapshot = null; applied = null;
    const av = await tv.av();
    if (s.pictureMode && s.pictureMode !== av.picture.pictureMode) await tv.setPicture('pictureMode', s.pictureMode);
    if (s.soundMode && s.soundMode !== av.sound.soundMode) await tv.setSound('soundMode', s.soundMode);
    U.audit('profile', 'restored ' + s.pictureMode + '/' + s.soundMode);
  }
}

// ---------------------------------------------------------------- engine
let lastFg = '', lastPrayerToast = '', offWarned = '', offDone = '';
function hm(d) { return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
function inWindow(now, from, to) { const x = hm(now); return from <= to ? (x >= from && x < to) : (x >= from || x < to); }
async function tick(tv) {
  const c = get(), now = new Date();
  // prayer reminders (toast) at the exact minute
  if (c.prayer.enabled && c.prayer.remind) {
    const p = prayers();
    ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].forEach((k) => {
      const at = p.today[k];
      const key = k + new Date(at).toDateString();
      if (now.getTime() >= at && now.getTime() - at < 90000 && lastPrayerToast !== key) {
        lastPrayerToast = key;
        tv.toast('🕌 حان الآن موعد صلاة ' + PRAYER_AR[k]);
        U.audit('prayer', k);
        if (c.prayer.duckVolume && typeof tv.state.volume === 'number' && tv.state.volume > 8) tv.volume('set', 8);
      }
    });
  }
  // daily auto power-off (warning one minute before)
  const off = c.schedule.offAt;
  if (off) {
    const warnAt = new Date(now.getTime() + 60000);
    const pw = await luna.call('luna://com.webos.service.tvpower/power/getPowerState', {}, 3000);
    const active = pw.state === 'Active' || pw.state === 'Screen Saver';
    if (active && hm(warnAt) === off && offWarned !== now.toDateString()) { offWarned = now.toDateString(); tv.toast('سيُطفأ التلفزيون بعد دقيقة (جدول G4)'); }
    if (active && hm(now) === off && offDone !== now.toDateString()) { offDone = now.toDateString(); U.audit('schedule', 'auto power-off ' + off); tv.power('off'); }
  }
}
function onVolume(tv, v) {
  const n = get().schedule.nightCap;
  if (!n.enabled || typeof v !== 'number') return;
  if (inWindow(new Date(), n.from, n.to) && v > n.max) { tv.volume('set', n.max); U.audit('nightCap', v + ' → ' + n.max); }
}
function onForeground(tv, appId) {
  if (appId === lastFg) return;
  lastFg = appId;
  if (appId) recordUsage(appId);
  applyProfile(tv, appId).catch((e) => U.log('profile ' + e));
}
function start(tv, sys) {
  setInterval(() => tick(tv).catch(() => {}), 30000);
  const ap = () => adaptivePreload(sys, tv).catch((e) => U.log('adaptive preload ' + e));
  setTimeout(ap, 120000);
  setInterval(ap, 6 * 3600000);
}

module.exports = { get, set, prayers, prayerTimes, onForeground, onVolume, start, usageRank, adaptivePreload, STYLE };
