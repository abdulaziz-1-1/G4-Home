'use strict';
// TV control layer: apps, inputs, picture/sound, volume, power, keys, text, toast, screenshot.
const fs = require('fs');
const path = require('path');
const luna = require('./luna');
const U = require('./util');

const state = { fg: '', fgAt: 0, power: '', powerAt: 0, volume: null, muted: false, apps: null, appsAt: 0, inputs: null, inputsAt: 0, sleepAt: 0, allowLgHomeUntil: 0 };
const TAKEOVER = '/var/webos-profile/override/g4dev.json';
const hooks = { fg: [], volume: [], home: [], power: [], lghome: [] };
function emitHook(kind, v) { hooks[kind].forEach((f) => { try { f(v); } catch (e) { U.log('hook ' + kind + ' ' + e); } }); }

// ---------- Home guard ----------
// SAM's last_input_handler can bring up the stock LG Home (e.g. when an overlay closes and no
// card is visible). While G4 is the home app, anything that shows LG Home without the user
// asking for it is redirected back to G4. Rate-limited so it can never loop.
// G4 is never launched while the TV powers off. A remote power-off hides
// the front card ~0.3 s before tvpowerd reports "Active Standby"; a launch in that gap gives G4 a
// window that is never activated (webOSSystem.activate() has no effect) and every later Home press
// lands on it: black screen. Launches need a settled "Active" state, and a G4 window that does not
// come to the front is restarted (close + fresh launch).
const G4_ID = 'com.g4dev.home';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const takeoverOn = () => fs.existsSync(TAKEOVER);
let guardHits = [];
let lastCard = '', emptyTimer = null, emptySince = 0, blankTimer = null;
let lgHomeShown = 0, lgHomeAsked = false; // 2.2.1: LG Home was on screen (asked = opened by the user)
let lgHomeSeenAt = 0, lgHomeSeq = 0;       // 2.2.1: last time LG Home was in front; manual LG Home requests
// "Active" for real: fresh answer, not powering off, no power change in the last 3 s
async function powerSettled() {
  if (Date.now() - state.powerAt < 3000) return false;
  const pw = await luna.call('luna://com.webos.service.tvpower/power/getPowerState', {}, 3000);
  return pw.state === 'Active' && !/off|suspend|standby|reboot/i.test(String(pw.processing || '')) && Date.now() - state.powerAt >= 3000;
}
function guardHome(appId) {
  if (appId) lastCard = appId;
  clearTimeout(emptyTimer);
  if (!appId) {
    emptySince = Date.now();
    armBlankCheck();
    // An app exited by itself (e.g. Back at its root) and nothing is in front: show G4 at once,
    // before SAM's last_input_handler brings up the stock LG Home (~1s later). Not when G4 itself
    // went away: that is a power-off, a screen cover or an explicit close (a crash is left to the blank check).
    if (!takeoverOn() || !lastCard || lastCard === 'com.webos.app.home' || lastCard === G4_ID) return;
    emptyTimer = setTimeout(async () => {
      if (state.fg || !(await powerSettled())) return;
      await sleep(600); // a power-off reports "Active Standby" ~0.3 s after the card hides: ask again
      if (state.fg || !(await powerSettled())) return;
      guardHits = guardHits.filter((t) => Date.now() - t < 60000);
      if (guardHits.length >= 3) return;
      guardHits.push(Date.now());
      U.audit('home-return', 'app closed (' + lastCard + ') → G4 Home');
      luna.call('luna://com.webos.applicationManager/launch', { id: G4_ID });
    }, 150);
    return;
  }
  clearTimeout(blankTimer);
  if (appId === 'com.webos.app.home') { lgHomeShown = lgHomeSeenAt = Date.now(); lgHomeAsked = Date.now() < state.allowLgHomeUntil; }
  if (appId === G4_ID) {
    state.allowLgHomeUntil = 0;
    // LG Home stays resident after it was on screen; once G4 has been in front for 5 s the shield
    // closes it again and checks its preload setting (never while LG Home itself is in front)
    if (lgHomeShown) {
      const reason = lgHomeAsked ? 'LG Home used' : 'LG Home shown by the system';
      lgHomeShown = 0;
      setTimeout(() => { if (state.fg === G4_ID) emitHook('lghome', { reason }); }, 5000);
    }
    return;
  }
  if (appId !== 'com.webos.app.home' || Date.now() < state.allowLgHomeUntil || !takeoverOn()) return;
  guardHits = guardHits.filter((t) => Date.now() - t < 60000);
  if (guardHits.length >= 3) return;
  guardHits.push(Date.now());
  setTimeout(() => {
    if (state.fg !== 'com.webos.app.home' || Date.now() < state.allowLgHomeUntil) return;
    U.audit('home-guard', 'LG Home shown without request → G4 Home');
    luna.call('luna://com.webos.applicationManager/launch', { id: G4_ID });
    // a G4 window that cannot come to the front is restarted instead of leaving LG Home up — unless the user has opened
    // LG Home by hand in the meantime (2.2.1: G4 was forced back over the user's LG Home)
    setTimeout(() => { if (state.fg === 'com.webos.app.home' && Date.now() >= state.allowLgHomeUntil) recoverHome('G4 did not come to the front over LG Home'); }, 4000);
  }, 200);
}
// Blank screen: the TV is on but no card has been in front for 10 s.
function armBlankCheck() {
  clearTimeout(blankTimer);
  if (!takeoverOn()) return;
  blankTimer = setTimeout(async () => {
    if (state.fg || state.power !== 'Active') return; // standby/screensaver: armed again when power turns Active
    if (Date.now() - state.powerAt < 3000) return armBlankCheck(); // just changed: look again later
    if (!(await powerSettled()) || state.fg) return;               // not really on: the next power event re-arms
    recoverHome('nothing in front for ' + Math.round((Date.now() - Math.max(emptySince, state.powerAt)) / 1000) + ' s');
  }, 10000);
}
// the user has moved on since the repair was asked (`since`): an app, or an LG Home they asked for,
// came to the front after it — restarting G4 now would push it away. Nothing in front, an LG Home nobody asked for, or an
// app that was already in front before (the Home press could not bring G4 over it) still need the repair.
let lgHomeAskedAt = 0;
function movedOn(fg, fgAt, since) {
  if (!fg || fg === G4_ID) return false;
  if (fg === 'com.webos.app.home') return Date.now() < state.allowLgHomeUntil && (fgAt >= since || lgHomeAskedAt >= since);
  return fgAt >= since;
}
// Bring G4 back to the screen: a running G4 whose window cannot be activated is closed and launched fresh.
let recovering = false, recoverHits = [];
async function recoverHome(reason, since) {
  if (recovering || !takeoverOn()) return { returnValue: false, errorText: recovering ? 'busy' : 'G4 is not the home app' };
  since = since || Date.now();
  recoverHits = recoverHits.filter((t) => Date.now() - t < 600000);
  if (recoverHits.length >= 3) {
    emitHook('home', { kind: 'home-stuck', sev: 'high', msg: 'G4 Home recovery limit reached (3 in 10 min)', ctx: { reason } });
    return { returnValue: false, errorText: 'rate limited' };
  }
  recovering = true;
  try {
    await sleep(Math.max(0, 3000 - (Date.now() - state.powerAt)));
    if (!(await powerSettled())) return { returnValue: false, errorText: 'TV is not on' };
    if (state.fg === G4_ID) return { returnValue: true, front: true, restarted: false }; // already on screen: nothing to repair
    if (movedOn(state.fg, state.fgAt, since)) return skipRecover(reason, state.fg);
    const run = await luna.call('luna://com.webos.applicationManager/running', {}, 8000);
    const wasRunning = (run.running || []).some((x) => x.id === G4_ID);
    // read the front again right before acting: in the TV test G4 was already back in front when its window was restarted
    const n = await liveFront();
    if (n.ok && n.fg === G4_ID) return { returnValue: true, front: true, restarted: false };
    if (n.ok && movedOn(n.fg, n.fg === state.fg ? state.fgAt : Date.now(), since)) return skipRecover(reason, n.fg);
    recoverHits.push(Date.now());
    U.audit('home-recover', reason + (wasRunning ? ' → G4 window restarted' : ' → G4 launched'));
    emitHook('home', { kind: 'home-recover', sev: 'medium', msg: 'G4 Home brought back to the screen', ctx: { reason, restarted: wasRunning, fg: state.fg || '(none)' } });
    if (wasRunning) { await luna.call('luna://com.webos.applicationManager/closeByAppId', { id: G4_ID }, 8000); await sleep(1500); }
    await luna.call('luna://com.webos.applicationManager/launch', { id: G4_ID }, 10000);
    for (let i = 0; i < 16 && state.fg !== G4_ID; i++) await sleep(500);
    if (!state.fg || state.fg === 'com.webos.app.home') emitHook('home', { kind: 'home-stuck', sev: 'high', msg: 'G4 Home did not come to the front after recovery', ctx: { reason, fg: state.fg || '(none)' } });
    return { returnValue: true, restarted: wasRunning, front: state.fg === G4_ID };
  } finally { recovering = false; }
}
function skipRecover(reason, fg) {
  U.audit('home-recover', reason + ' → not done: ' + fg + ' came to the front since');
  return { returnValue: true, restarted: false, front: false, skipped: 'user moved on', fg };
}
async function lgHome() {
  state.allowLgHomeUntil = Date.now() + 30 * 60000;
  const asked = lgHomeAskedAt = Date.now(), seq = ++lgHomeSeq;
  const r = await launch('com.webos.app.home');
  // 2.2.1: a launch made just as G4 closed a resident LG Home (5 s after a return) is lost while the old flutter process
  // exits (seen on the TV: launch 0.6 s after the close never showed). Try once more if LG Home is not in front 3 s
  // later and G4 still is (read fresh): the user has not gone anywhere else.
  setTimeout(async () => {
    try {
      // only if LG Home never reached the front since this request, no newer request was made and G4 has not come to the
      // front again meanwhile (that resets the request: a G4 window restart, the user went back) — TV run 6
      if (state.fg === 'com.webos.app.home' || lgHomeSeenAt >= asked || seq !== lgHomeSeq || Date.now() >= state.allowLgHomeUntil) return;
      const n = await liveFront();
      if (n.ok && n.fg === G4_ID && /^(Active|Screen ?Saver)$/.test(n.power)) await launch('com.webos.app.home');
    } catch (e) { U.log('lg home retry ' + e); }
  }, 3000);
  return r;
}

// ---------- foreground + volume live tracking ----------
function startWatchers() {
  luna.subscribe('luna://com.webos.applicationManager/getForegroundAppInfo', {}, (m) => {
    if (m.appId !== undefined) {
      if (m.appId && m.appId !== state.fg) pushRecent(m.appId);
      state.fg = m.appId; state.fgAt = Date.now();
      guardHome(m.appId);
      emitHook('fg', m.appId);
    }
  });
  // LG screensaver / screen off: the UI stops its own ambient mode underneath (invisible work).
  // Transitions are timed (powerSettled) and logged; turning Active with nothing in front arms the blank check.
  luna.subscribe('luna://com.webos.service.tvpower/power/getPowerState', {}, (m) => {
    if (!m.state || m.state === state.power) return;
    const from = state.power;
    state.power = m.state; state.powerAt = Date.now();
    emitHook('power', { from: from || '?', to: m.state, processing: m.processing || '', keys: Object.keys(m).filter((k) => k !== 'returnValue' && k !== 'subscribed').join(',') });
    if (m.state === 'Active' && !state.fg) armBlankCheck();
  });
  luna.subscribe('luna://com.webos.audio/getVolume', {}, (m) => {
    if (typeof m.volume === 'number') state.volume = m.volume;
    if (typeof m.muteStatus === 'boolean') state.muted = m.muteStatus;
    if (m.volumeStatus) { state.volume = m.volumeStatus.volume; state.muted = !!m.volumeStatus.muteStatus; }
    emitHook('volume', state.volume);
  });
}
const NOT_RECENT = /^(com\.g4dev\.home|com\.webos\.app\.home|com\.webos\.app\.quicksettings|com\.webos\.app\.masterbrand|com\.webos\.app\.splash|com\.webos\.app\.volume|com\.webos\.app\.starfish_flutter_systemui|com\.webos\.app\.inputcommon)$/;
function pushRecent(id) {
  if (!id || NOT_RECENT.test(id)) return;
  const c = U.getConfig();
  const r = (c.recents || []).filter((x) => x !== id);
  r.unshift(id);
  U.setConfig({ recents: r.slice(0, 12) });
}

// ---------- apps ----------
const ICON_KEYS = ['extraLargeIcon', 'largeIcon', 'mediumLargeIcon', 'icon']; // biggest first: the 192 px icons are LG's full-bleed tile art
async function listApps(force) {
  if (!force && state.apps && Date.now() - state.appsAt < 60000) return state.apps;
  const r = await luna.call('luna://com.webos.applicationManager/listApps', {}, 15000);
  if (!r || !Array.isArray(r.apps)) return state.apps || [];
  state.apps = r.apps.map((a) => ({
    id: a.id, title: a.title || a.id, version: a.version || '', type: a.type, visible: !!a.visible,
    removable: !!a.removable, systemApp: !!a.systemApp, iconColor: a.iconColor || a.bgColor || '',
    dev: String(a.folderPath || '').indexOf('/media/developer/') === 0,
    folder: a.folderPath || '', installTime: a.installTime || 0,
    hasLarge: !!(a.largeIcon || a.extraLargeIcon), bg: !!(a.bgImage || a.splashBackground),
    _icons: ICON_KEYS.map((k) => a[k]).filter(Boolean), _bg: a.bgImage || a.splashBackground || ''
  }));
  state.appsAt = Date.now();
  return state.apps;
}
function publicApps(apps) {
  return apps.map((a) => { const o = Object.assign({}, a); delete o._icons; delete o._bg; delete o.folder; return o; });
}
// icon file path for app id; kind: icon|large|bg
async function appImagePath(id, kind) {
  const apps = await listApps();
  const a = apps.find((x) => x.id === id);
  if (!a) return null;
  const cands = kind === 'bg' ? [a._bg] : (kind === 'small' ? a._icons.slice().reverse() : a._icons);
  for (const c of cands) {
    if (!c) continue;
    let p = c.indexOf('/') === 0 ? c : path.join(a.folder, c);
    p = p.replace(/^file:\/\//, '');
    try { const st = fs.statSync(p); if (st.isFile() && st.size < 4 << 20) return p; } catch (e) {}
  }
  return null;
}
// Commands from the phone/LAN don't count as user activity: if LG's screensaver is up (or the
// screen was turned off) the launched content stays hidden. Wake the panel first. F24 (194) is
// consumed by the screensaver dismissal and never reaches the app.
async function ensureAwake() {
  const pw = await luna.call('luna://com.webos.service.tvpower/power/getPowerState', {}, 3000);
  if (pw.state === 'Screen Saver') {
    await luna.call('luna://com.webos.service.networkinput/test/sendKeyCode', { keyCode: 194 }, 3000);
    await new Promise((r) => setTimeout(r, 450));
    return 'screensaver';
  }
  if (pw.state === 'Screen Off') {
    await luna.call('luna://com.webos.service.tvpower/power/turnOnScreen', {}, 3000);
    await new Promise((r) => setTimeout(r, 300));
    return 'screenOn';
  }
  return pw.state || '';
}
async function launch(id, params) {
  const r = await luna.call('luna://com.webos.applicationManager/launch', params ? { id, params } : { id }, 10000);
  U.audit('launch', id, r.returnValue !== false);
  return r;
}
async function close(id) {
  // webOS 24/26: applicationManager/close {id} fails for native apps ("no app matched by pid");
  // closeByAppId closes native and web apps alike. Fall back to close for older firmware.
  let r = await luna.call('luna://com.webos.applicationManager/closeByAppId', { id }, 8000);
  if (r.returnValue === false && !/not running|no running app/i.test(r.errorText || '')) r = await luna.call('luna://com.webos.applicationManager/close', { id }, 8000);
  U.audit('close', id + (r.returnValue === false ? ' — ' + String(r.errorText || '').slice(0, 80) : ''), r.returnValue !== false);
  return r;
}
// 2.2.1: power + front app read fresh from the system at the moment of an action (not the subscription's last value)
async function liveFront() {
  const [pw, fg] = await Promise.all([
    luna.call('luna://com.webos.service.tvpower/power/getPowerState', {}, 3000),
    luna.call('luna://com.webos.applicationManager/getForegroundAppInfo', {}, 3000)
  ]);
  return { power: pw.state || '', processing: String(pw.processing || ''), fg: fg.appId || '', ok: pw.returnValue !== false && fg.returnValue !== false };
}
async function powerState() {
  const pw = await luna.call('luna://com.webos.service.tvpower/power/getPowerState', {}, 3000);
  return pw.state || '';
}
async function running() {
  const r = await luna.call('luna://com.webos.applicationManager/running', {}, 8000);
  return (r.running || []).map((x) => ({ id: x.id, type: x.appType, pid: x.processid || x.webprocessid, window: x.defaultWindowType }));
}

// ---------- inputs ----------
async function inputs(force) {
  if (!force && state.inputs && Date.now() - state.inputsAt < 15000) return state.inputs;
  const r = await luna.call('luna://com.webos.service.eim/getAllInputStatus', {}, 8000);
  const dev = (r.devices || []).map((d) => {
    const cec = (d.subList || []).find((s) => s.id === 'SIMPLINK') || {};
    const urcu = (d.subList || []).find((s) => s.id === 'URCU') || {};
    return {
      id: d.id, label: d.label, port: d.port, appId: d.appId, connected: !!d.connected, active: !!d.activate,
      signal: !!d.hdmiSignalExist, device: cec.osdName || urcu.labelName || '', brand: urcu.brandName || '',
      kind: urcu.serviceType || '', cecPower: cec.cecPower || '',
      icon: d.icon && d.iconPrefix ? d.iconPrefix + d.icon : ''
    };
  });
  state.inputs = dev; state.inputsAt = Date.now();
  return dev;
}

// ---------- picture / sound ----------
const PIC_KEYS = ['pictureMode', 'backlight', 'contrast', 'brightness', 'color', 'sharpness', 'energySaving', 'eyeComfortMode', 'peakBrightness', 'dynamicContrast', 'motionPro', 'colorTemperature']; // no truMotionMode on webOS 24/26: an unknown key makes the whole call fail
const SND_KEYS = ['soundMode', 'soundOutput'];
async function av() {
  const [p, s] = await Promise.all([
    luna.call('luna://com.webos.settingsservice/getSystemSettings', { category: 'picture', keys: PIC_KEYS }),
    luna.call('luna://com.webos.settingsservice/getSystemSettings', { category: 'sound', keys: SND_KEYS })
  ]);
  return { picture: p.settings || {}, pictureDim: p.dimension || {}, sound: s.settings || {}, volume: state.volume, muted: state.muted };
}
// allowed values only (no OLED-protection related keys are writable here)
const PIC_WRITABLE = {
  // every value this TV reports in settingsservice/getSystemSettingDesc (picture.pictureMode) + older names kept for other firmware;
  // the UI menu, per-app profiles and restoring the user's own mode all pass through here
  pictureMode: /^(vivid|normal|standard|eco|cinema|sports|game|filmMaker|expert1|expert2|photo|creator|personalized|hdrVivid|hdrStandard|hdrEco|hdrCinema|hdrCinemaBright|hdrCinemaHome|hdrGame|hdrFilmMaker|hdrCreator|hdrPersonalized|dolbyHdrVivid|dolbyHdrStandard|dolbyHdrCinema|dolbyHdrCinemaBright|dolbyHdrGame|dolbyHdrCreator|dolbyHdrPersonalized)$/,
  energySaving: /^(off|min|med|max|auto|screen_off)$/,
  eyeComfortMode: /^(on|off)$/
};
async function setPicture(key, value) {
  if (!PIC_WRITABLE[key] || !PIC_WRITABLE[key].test(String(value))) return { returnValue: false, errorText: 'not allowed' };
  const r = await luna.call('luna://com.webos.settingsservice/setSystemSettings', { category: 'picture', settings: { [key]: String(value) } });
  U.audit('picture', key + '=' + value, r.returnValue !== false);
  return r;
}
const SOUND_WRITABLE = {
  soundMode: /^(aiSoundPlus|aiSound|standard|clearVoice|news|music|movie|sports|game)$/,
  soundOutput: /^(tv_speaker|external_optical|external_arc|bt_soundbar|lineout|headphone|tv_speaker_headphone|tv_external_speaker|mobile_phone)$/
};
async function setSound(key, value) {
  if (!SOUND_WRITABLE[key] || !SOUND_WRITABLE[key].test(String(value))) return { returnValue: false, errorText: 'not allowed' };
  let r;
  if (key === 'soundOutput') r = await luna.call('luna://com.webos.service.apiadapter/audio/changeSoundOutput', { output: value });
  else r = await luna.call('luna://com.webos.settingsservice/setSystemSettings', { category: 'sound', settings: { [key]: value } });
  U.audit('sound', key + '=' + value, r.returnValue !== false);
  return r;
}

// ---------- volume ----------
async function volume(action, value) {
  let r;
  if (action === 'up') r = await luna.call('luna://com.webos.audio/volumeUp', {});
  else if (action === 'down') r = await luna.call('luna://com.webos.audio/volumeDown', {});
  else if (action === 'set') r = await luna.call('luna://com.webos.audio/setVolume', { volume: Math.max(0, Math.min(100, parseInt(value, 10) || 0)) });
  else if (action === 'mute') r = await luna.call('luna://com.webos.audio/setMuted', { muted: value === undefined ? !state.muted : !!value });
  else return { returnValue: false, errorText: 'bad action' };
  return Object.assign({ volume: state.volume, muted: state.muted }, r);
}

// ---------- power ----------
let sleepTimer = null;
async function power(action, minutes) {
  let r;
  if (action === 'screenOff') r = await luna.call('luna://com.webos.service.tvpower/power/turnOffScreen', {});
  else if (action === 'screenOn') r = await luna.call('luna://com.webos.service.tvpower/power/turnOnScreen', {});
  else if (action === 'off') r = await luna.call('luna://com.webos.service.tvpower/power/turnOffTV', {});
  else if (action === 'reboot') r = await luna.call('luna://com.webos.service.tvpower/power/reboot', { reason: 'remoteKey' });
  else if (action === 'sleep') {
    if (sleepTimer) { clearTimeout(sleepTimer); sleepTimer = null; state.sleepAt = 0; }
    const m = parseInt(minutes, 10) || 0;
    if (m > 0 && m <= 600) {
      state.sleepAt = Date.now() + m * 60000;
      sleepTimer = setTimeout(() => { sleepTimer = null; state.sleepAt = 0; luna.call('luna://com.webos.service.tvpower/power/turnOffTV', {}); }, m * 60000);
    }
    r = { returnValue: true, sleepAt: state.sleepAt };
  } else return { returnValue: false, errorText: 'bad action' };
  if (r && r.returnValue === false && action === 'off') r = await luna.call('luna://com.webos.service.sleep/shutdown/powerOff', { reason: 'remoteKey' });
  U.audit('power', action + (minutes ? ' ' + minutes : ''), r.returnValue !== false);
  return r;
}

// ---------- remote keys (networkinput uinput) ----------
const KEYMAP_FILE = path.join(U.DATA, 'keymap.json');
const KEYMAP_DEFAULT = {
  UP: 103, DOWN: 108, LEFT: 105, RIGHT: 106, ENTER: 28, OK: 352, BACK: 412, HOME: 102, EXIT: 174,
  RED: 398, GREEN: 399, YELLOW: 400, BLUE: 401, PLAY: 207, PAUSE: 119, STOP: 128, REWIND: 168, FASTFORWARD: 208,
  MUTE: 113, VOLUMEUP: 115, VOLUMEDOWN: 114, CHANNELUP: 402, CHANNELDOWN: 403, INFO: 358, MENU: 139,
  NUM0: 11, NUM1: 2, NUM2: 3, NUM3: 4, NUM4: 5, NUM5: 6, NUM6: 7, NUM7: 8, NUM8: 9, NUM9: 10
};
function keymap() { return Object.assign({}, KEYMAP_DEFAULT, U.readJson(KEYMAP_FILE, {})); }
async function key(name) {
  // system keys are filtered by LG's keyfilter for virtual devices: emulate them
  const up = String(name).toUpperCase();
  if (up === 'HOME') return Object.assign({ key: 'HOME' }, await launch(fs.existsSync(TAKEOVER) ? 'com.g4dev.home' : 'com.webos.app.home'));
  if (up === 'VOLUMEUP') return volume('up');
  if (up === 'VOLUMEDOWN') return volume('down');
  if (up === 'MUTE') return volume('mute');
  if (up === 'POWER') return power('off');
  const km = keymap();
  const code = typeof name === 'number' ? name : km[String(name).toUpperCase()];
  if (!code || code < 1 || code > 767) return { returnValue: false, errorText: 'unknown key' };
  const r = await luna.call('luna://com.webos.service.networkinput/test/sendKeyCode', { keyCode: code }, 5000);
  return Object.assign({ key: name, code }, r);
}
// text into the focused input field (system IME)
async function text(str, replace) {
  const r = await luna.call('luna://com.webos.service.ime/insertText', { text: String(str || '').slice(0, 500), replace: replace ? 1 : 0 });
  return r;
}
async function enter() { return luna.call('luna://com.webos.service.ime/sendEnterKey', {}); }

// ---------- toast / screenshot ----------
async function toast(message) {
  return luna.call('luna://com.webos.notification/createToast', { sourceId: 'com.g4dev.service', message: String(message || '').slice(0, 200), noaction: true });
}
let shotBusy = false;
async function screenshot(w, h) {
  if (shotBusy) await new Promise((r) => setTimeout(r, 800));
  shotBusy = true;
  try {
    const f = '/tmp/g4shot.jpg';
    const r = await luna.call('luna://com.webos.service.capture/executeOneShot', { path: f, method: 'DISPLAY', format: 'JPEG', width: w || 1280, height: h || 720 }, 10000);
    if (r.returnValue === false) {
      const r2 = await luna.call('luna://com.webos.service.capture/executeOneShot', { path: '/tmp/g4shot.png', method: 'DISPLAY', format: 'PNG', width: w || 1280, height: h || 720 }, 10000);
      if (r2.returnValue === false) return null;
      return { file: '/tmp/g4shot.png', type: 'image/png' };
    }
    return { file: f, type: 'image/jpeg' };
  } finally { shotBusy = false; }
}

async function sysInfo() {
  const [sw, sys] = await Promise.all([
    luna.call('luna://com.webos.service.update/getCurrentSWInformation', {}),
    luna.call('luna://com.webos.service.tv.systemproperty/getSystemInfo', { keys: ['modelName', 'firmwareVersion', 'sdkVersion', 'boardType'] })
  ]);
  let ip = '';
  try { const nif = require('os').networkInterfaces(); for (const k of Object.keys(nif)) for (const a of nif[k]) if (a.family === 'IPv4' && !a.internal && /^(eth|wlan)/.test(k)) ip = ip || a.address; } catch (e) {}
  return { model: sys.modelName, firmware: (sw.major_ver || '') + '.' + (sw.minor_ver || ''), sdk: sys.sdkVersion, product: sw.product_name, country: sw.country, ip, node: process.version };
}

module.exports = { state, hooks, startWatchers, lgHome, recoverHome, liveFront, ensureAwake, listApps, publicApps, appImagePath, launch, close, powerState, running, inputs, av, setPicture, setSound, volume, power, key, keymap, text, enter, toast, screenshot, sysInfo, KEYMAP_FILE };
