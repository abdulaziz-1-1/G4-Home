'use strict';
// G4 Family (v1.3): optional per-person profiles, kids profile enforcement (allowed apps, volume
// cap, PIN to leave), USB hot-plug detection. Remote buttons keep their normal behaviour.
const fs = require('fs');
const crypto = require('crypto');
const U = require('./util');

// profile: { id, name, color, emoji, kids, allowed:[appIds], maxVolume, favorites, hidden, accent, wallpaper }
function cfg() { const c = U.getConfig(); return { profiles: c.profiles || [], active: c.activeProfile || '', pinHash: c.familyPin || '' }; }
function pub() {
  const c = cfg();
  return { profiles: c.profiles, active: c.active, hasPin: !!c.pinHash };
}
const hash = (pin) => crypto.createHash('sha256').update('g4fam:' + String(pin)).digest('hex');
function checkPin(pin) { const c = cfg(); return !c.pinHash || hash(pin) === c.pinHash; }

function save(profiles, active) {
  const patch = {};
  if (profiles) patch.profiles = profiles;
  if (active !== undefined) patch.activeProfile = active;
  U.setConfig(patch, true);
}
function upsert(p) {
  const c = cfg();
  const clean = {
    id: p.id && /^[a-z0-9-]{1,24}$/.test(p.id) ? p.id : 'p' + Date.now().toString(36),
    name: String(p.name || '').slice(0, 24) || 'فرد', color: /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '#e8c76a', emoji: String(p.emoji || '').slice(0, 4),
    kids: !!p.kids, allowed: Array.isArray(p.allowed) ? p.allowed.filter((x) => /^[A-Za-z0-9._-]+$/.test(x)).slice(0, 60) : [],
    maxVolume: Math.max(0, Math.min(100, parseInt(p.maxVolume, 10) || 0)),
    favorites: Array.isArray(p.favorites) ? p.favorites.slice(0, 40) : undefined, hidden: Array.isArray(p.hidden) ? p.hidden.slice(0, 200) : undefined,
    accent: p.accent, wallpaper: p.wallpaper
  };
  const list = c.profiles.filter((x) => x.id !== clean.id);
  const old = c.profiles.find((x) => x.id === clean.id) || {};
  list.push(Object.assign({}, old, Object.fromEntries(Object.entries(clean).filter(([, v]) => v !== undefined))));
  save(list.slice(0, 8));
  U.audit('family', 'profile ' + clean.name + (clean.kids ? ' (kids)' : ''));
  return pub();
}
function remove(id) { const c = cfg(); save(c.profiles.filter((x) => x.id !== id), c.active === id ? '' : undefined); return pub(); }
function activeProfile() { const c = cfg(); return c.profiles.find((x) => x.id === c.active) || null; }
// switching away from a kids profile (or to any profile while a kids profile is active) needs the PIN
function activate(id, pin) {
  const cur = activeProfile();
  if (cur && cur.kids && id !== cur.id && !checkPin(pin)) return { returnValue: false, errorText: 'pin' };
  const c = cfg();
  if (id && !c.profiles.find((x) => x.id === id)) return { returnValue: false, errorText: 'no profile' };
  save(null, id || '');
  U.audit('family', 'active ' + (id || 'family'));
  return Object.assign({ returnValue: true }, pub());
}
function setPin(oldPin, pin) {
  if (!checkPin(oldPin)) return { returnValue: false, errorText: 'pin' };
  U.setConfig({ familyPin: pin ? hash(pin) : '' }, true);
  return { returnValue: true, hasPin: !!pin };
}

// ---- kids enforcement (service side, so it also holds for apps opened from the phone or LG UI)
const ALWAYS_OK = /^(com\.g4dev\.home|com\.webos\.app\.(quicksettings|volume|screensaver|splash|masterbrand|inputcommon|starfish_flutter_systemui)|com\.webos\.app\.home)$/;
let lastBlock = 0;
function onForeground(tv, appId) {
  const p = activeProfile();
  if (!p || !p.kids || !appId || ALWAYS_OK.test(appId)) return;
  if ((p.allowed || []).indexOf(appId) >= 0) return;
  if (Date.now() - lastBlock < 1500) return;
  lastBlock = Date.now();
  U.audit('family', 'kids blocked ' + appId);
  tv.toast('هذا التطبيق غير متاح في ملف ' + p.name);
  // some apps (Netflix, native MVPD apps) refuse close and grab the front again once their
  // launch finishes: keep returning to G4 until the blocked app is really in the background
  const luna = require('./luna');
  let tries = 0;
  const push = () => {
    if (tv.state.fg !== appId || tries++ > 4) return;
    luna.call('luna://com.webos.applicationManager/closeByAppId', { id: appId });
    luna.call('luna://com.webos.applicationManager/launch', { id: 'com.g4dev.home' });
    setTimeout(push, 1500);
  };
  setTimeout(push, 600);
}
function onVolume(tv, v) {
  const p = activeProfile();
  if (p && p.maxVolume && typeof v === 'number' && v > p.maxVolume) tv.volume('set', p.maxVolume);
}

// ---- USB hot-plug: /tmp/usb/sdX/sdXN appears when a drive is mounted
let usbSeen = null;
function usbMounts() {
  const out = [];
  try { fs.readdirSync('/tmp/usb').forEach((d) => { try { fs.readdirSync('/tmp/usb/' + d).forEach((p) => out.push('/tmp/usb/' + d + '/' + p)); } catch (e) {} }); } catch (e) {}
  return out.sort();
}
function watchUsb(tv, onChange) {
  usbSeen = usbMounts();
  setInterval(() => {
    const now = usbMounts();
    const added = now.filter((m) => usbSeen.indexOf(m) < 0), removed = usbSeen.filter((m) => now.indexOf(m) < 0);
    if (added.length || removed.length) {
      usbSeen = now;
      if (added.length) { U.audit('usb', 'added ' + added.join(',')); tv.toast('تم توصيل ذاكرة USB — افتحها من «الوسائط»'); }
      onChange({ added, removed, mounts: now });
    }
  }, 3000);
}

module.exports = { pub, upsert, remove, activate, setPin, checkPin, activeProfile, onForeground, onVolume, watchUsb, usbMounts };
