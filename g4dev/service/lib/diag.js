'use strict';
// G4 self-diagnostics — silent, local only, bounded.
//   * events.jsonl (+ .1): ring log, 2 x 160 KB, one line per new problem (repeats inside 10 min only bump a counter)
//   * summary.json: one aggregate per problem signature (count, first/last seen, versions, last context), 30 days, max 300;
//     kept in memory, written at most every 10 min (a new high/medium problem: within 5 s) and on exit
//   * metrics.jsonl (+ .1): one appended line per 5-min resource sample, 2 x 40 KB (~3 days) — never rewritten
// Flash writes in normal use: ~25 KB/day of appends plus a few summary rewrites.
// Nothing is sent anywhere. Messages are scrubbed: no file paths, URLs with queries, IPs, e-mails or free text from the
// user (titles, search terms, uploads). Read it with GET /api/diag/report.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const U = require('./util');

const DIR = path.join(U.DATA, 'diag');
const EVENTS = path.join(DIR, 'events.jsonl');
const SUMMARY = path.join(DIR, 'summary.json');
const METRICS = path.join(DIR, 'metrics.jsonl');
const EVENTS_MAX = 160 * 1024, METRICS_MAX = 40 * 1024, KEEP_DAYS = 30, MAX_SIGS = 300, METRIC_KEEP = 3 * 288, WINDOW = 10 * 60000;
const SUMMARY_EVERY = 10 * 60000;
const SEV = { high: 100, medium: 30, low: 6, info: 0 };
try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) {}
// root-owned and not world-writable (an early build left the dir 0777 and events.jsonl 0777)
try { fs.chmodSync(DIR, 0o755); fs.readdirSync(DIR).forEach((f) => { try { fs.chmodSync(path.join(DIR, f), 0o644); } catch (e) {} }); } catch (e) {}

let version = '?';
let summary = U.readJson(SUMMARY, {});
let metrics = [];
[METRICS + '.1', METRICS].forEach((f) => { try { fs.readFileSync(f, 'utf8').split('\n').forEach((l) => { if (l) try { metrics.push(JSON.parse(l)); } catch (e) {} }); } catch (e) {} });
try { const old = path.join(DIR, 'metrics.json'); if (fs.existsSync(old)) { metrics = U.readJson(old, []).concat(metrics); fs.unlinkSync(old); } } catch (e) {} // 2.1.0-dev format
metrics = metrics.slice(-METRIC_KEEP);
let summaryDirty = false, summaryAt = 0;
const recentWin = new Map(); // sig -> window start (dedupe of the ring log)

// ---------------------------------------------------------------- scrubbing (privacy)
function scrub(v, max) {
  let s = String(v == null ? '' : v);
  s = s.replace(/file:\/\/\/?[^\s'")]*\/com\.g4dev\.home\/([^\s'")?]+)/g, '$1') // keep app file:line in stacks
    .replace(/https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?([^\s'"?#)]*)[^\s'")]*/g, (m, h, p, pa) => pa.replace(/\/(fs|raw|play)\/.*/, '/$1/…'))
    .replace(/(https?|file|wss?):\/\/[^\s'")]+/g, '<url>')
    .replace(/\/(media|mnt|tmp|home|var\/lib\/webosbrew\/g4dev\/stable[^/]*)\/[^\s'",)]+/g, '/$1/…')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/g, '<email>')
    .replace(/\b(?!127\.0\.0\.1)(\d{1,3}\.){3}\d{1,3}\b/g, '<ip>')
    .replace(/\b[0-9a-f]{24,}\b/gi, '<hex>')
    .replace(/[\r\n\t]+/g, ' ');
  return s.slice(0, max || 300);
}
const CTX_KEYS = ['page', 'focus', 'row', 'overlays', 'kids', 'heapMB', 'nodes', 'upS', 'vis', 'fg', 'rss', 'cpu', 'key', 'ms', 'path',
  'status', 'appId', 'err', 'file', 'line', 'col', 'stack', 'svcWaitMs', 'loadMs', 'fails', 'n', 'max', 'p95', 'base', 'lag', 'mem', 'uri', 'sysUpS', 'player', 'ambient',
  // 2.2.1: slow-resume details (were dropped), delivery delay of a UI event, LG Home preload checks
  'frameMs', 'longMs', 'longMax', 'rowsRebuilt', 'lateS', 'reason', 'conf', 'live', 'resident', 'requested', 'closed'];
function cleanCtx(c) {
  const o = {};
  if (!c || typeof c !== 'object') return o;
  CTX_KEYS.forEach((k) => {
    const v = c[k];
    if (v === undefined || v === null) return;
    if (typeof v === 'number') o[k] = Math.round(v * 10) / 10;
    else if (typeof v === 'boolean') o[k] = v;
    else o[k] = scrub(k === 'path' ? String(v).split('?')[0] : v, k === 'stack' ? 600 : 140);
  });
  return o;
}
function normalize(msg) { return String(msg).replace(/\d+/g, '#').replace(/'[^']*'|"[^"]*"/g, '…').slice(0, 160); }

// ---------------------------------------------------------------- recording
// After a cold boot the TV clock starts at the firmware build date (2024-10-09) until NTP sets it, a minute or more
// after this service started: records made before that are held and stamped with their real time once the clock is set.
const SANE = Date.parse('2026-01-01T00:00:00Z');
const mono = () => Number(process.hrtime.bigint() / 1000000n);
const early = [];
function clockOk() { return Date.now() >= SANE; }
function replayEarly() {
  if (!early.length || !clockOk()) return;
  const w = Date.now(), m = mono();
  early.splice(0).forEach((p) => recordAt(p.ev, p.src, w - (m - p.m)));
}
setInterval(replayEarly, 20000).unref();
function record(ev, src) {
  if (!clockOk()) { if (early.length < 200) early.push({ ev, src, m: mono() }); return null; }
  replayEarly();
  const now = Date.now();
  // a UI event carries the time it happened. The page is frozen while an app is in front and may
  // deliver it much later; the record keeps the real time and notes the delay (lateS). Implausible times are ignored.
  const at = src === 'ui' && ev ? +ev.at : NaN;
  if (at >= SANE && at <= now + 60000 && at >= now - 7 * 86400000) {
    if (now - at >= 5000) ev = Object.assign({}, ev, { ctx: Object.assign({}, ev.ctx && typeof ev.ctx === 'object' ? ev.ctx : {}, { lateS: Math.round((now - at) / 1000) }) });
    return recordAt(ev, src, Math.min(at, now));
  }
  return recordAt(ev, src, now);
}
function recordAt(ev, src, now) {
  try {
    const kind = String(ev.kind || 'event').replace(/[^a-z0-9-]/gi, '').slice(0, 30) || 'event';
    const sev = SEV[ev.sev] !== undefined ? ev.sev : 'low';
    const msg = scrub(ev.msg || kind, 300);
    const ctx = cleanCtx(ev.ctx);
    const where = ctx.file ? ctx.file + ':' + (ctx.line || 0) : (ctx.path || ctx.uri || ctx.appId || '');
    const sig = crypto.createHash('sha1').update(src + '|' + kind + '|' + normalize(msg) + '|' + where).digest('hex').slice(0, 12);
    const n = Math.max(1, Math.min(1000, ev.n | 0 || 1));
    const ver = ev.ver ? scrub(ev.ver, 20) : version;
    let s = summary[sig];
    const isNew = !s;
    if (!s) s = summary[sig] = { sig, kind, sev, src, msg, count: 0, first: now, last: now, versions: {}, ctx };
    s.count += n; s.last = Math.max(s.last, now); s.first = Math.min(s.first, now); s.ctx = ctx; s.msg = msg;
    if (SEV[sev] > SEV[s.sev]) s.sev = sev;
    s.versions[ver] = (s.versions[ver] || 0) + n;
    summaryDirty = true;
    const w = recentWin.get(sig);
    if (!w || now - w > WINDOW) { recentWin.set(sig, now); append({ t: new Date(now).toISOString(), src, kind, sev, sig, msg, ver, ctx, n }); }
    if (isNew && (sev === 'high' || sev === 'medium')) flushSoon(5000); // repeats never trigger extra writes
    return sig;
  } catch (e) { U.log('diag record ' + e.message); return null; }
}
function appendTo(file, max, o) {
  try {
    const st = fs.existsSync(file) ? fs.statSync(file) : null;
    if (st && st.size > max) fs.renameSync(file, file + '.1');
    fs.appendFileSync(file, JSON.stringify(o) + '\n');
  } catch (e) {}
}
function append(o) { appendTo(EVENTS, EVENTS_MAX, o); }
let flushT = null;
function flushSoon(ms) { if (!flushT) flushT = setTimeout(() => { flushT = null; flush(); }, ms || 30000); }
function prune() {
  const cut = Date.now() - KEEP_DAYS * 86400000;
  let keys = Object.keys(summary).filter((k) => summary[k].last >= cut);
  if (keys.length > MAX_SIGS) keys = keys.sort((a, b) => score(summary[b]) - score(summary[a])).slice(0, MAX_SIGS);
  const o = {}; keys.forEach((k) => { o[k] = summary[k]; });
  summary = o;
  for (const [k, t] of recentWin) if (Date.now() - t > WINDOW) recentWin.delete(k);
}
function flush() {
  if (!summaryDirty) return;
  prune();
  try { const tmp = SUMMARY + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(summary)); fs.renameSync(tmp, SUMMARY); } catch (e) {}
  summaryDirty = false; summaryAt = Date.now();
}
setInterval(() => { if (summaryDirty && Date.now() - summaryAt >= SUMMARY_EVERY) flush(); }, 60000).unref();

// ---------------------------------------------------------------- UI ingest (rate limited)
let budget = 300, budgetAt = Date.now();
function ingest(body) {
  if (Date.now() - budgetAt > 10 * 60000) { budget = 300; budgetAt = Date.now(); }
  const list = Array.isArray(body && body.events) ? body.events.slice(0, 40) : [];
  let n = 0;
  for (const e of list) { if (budget <= 0) break; if (e && typeof e === 'object') { record(e, 'ui'); budget--; n++; } }
  return { returnValue: true, stored: n };
}

// ---------------------------------------------------------------- resource monitor
let tvRef = null;
const ui = { lastHb: 0, vis: 'visible', stats: {}, pageStart: 0 };
const mon = { rPid: 0, rTicks: 0, rAt: 0, base: 0, baseUntil: 0, lagMax: 0, lastTick: Date.now(), reported: {}, acc: [] };
let hbAt = 0, bootAt = 0;
function heartbeat(b) {
  b = b || {};
  // loopback and token-free (the page may not have its token yet): bound what an untrusted local caller can do
  if (Date.now() - hbAt < 20000 && !b.boot && b.vis !== 'hidden') return { returnValue: true, ignored: true };
  hbAt = Date.now();
  if (b.boot && Date.now() - bootAt > 5 * 60000) { bootAt = Date.now(); ui.pageStart = Date.now(); mon.base = 0; mon.baseUntil = Date.now() + 30 * 60000; }
  ui.lastHb = Date.now(); ui.vis = b.vis === 'hidden' ? 'hidden' : 'visible';
  ui.stats = cleanCtx(b.stats || {});
  ['keys', 'keyP50', 'keyP95', 'keyMax', 'longTasks', 'longMax', 'heapMB', 'nodes'].forEach((k) => { if (typeof (b.stats || {})[k] === 'number') ui.stats[k] = b.stats[k]; });
  return { returnValue: true };
}
function rd(f) { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } }
// G4's renderer only: WAM helper processes (e.g. a DevTools tracing service) carry the same app-id (2.2)
const isRenderer = (cmd) => /app-id=com\.g4dev\.home/.test(cmd) && /--type=renderer/.test(cmd);
function rendererPid() {
  if (mon.rPid && isRenderer(rd('/proc/' + mon.rPid + '/cmdline'))) return mon.rPid;
  mon.rPid = 0; mon.rTicks = 0;
  try {
    for (const p of fs.readdirSync('/proc')) {
      if (!/^\d+$/.test(p) || +p < 1000) continue;
      if (isRenderer(rd('/proc/' + p + '/cmdline'))) { mon.rPid = +p; break; }
    }
  } catch (e) {}
  return mon.rPid;
}
function procRssMB(pid) { const m = /VmRSS:\s+(\d+)/.exec(rd('/proc/' + pid + '/status')); return m ? Math.round(+m[1] / 1024) : 0; }
function procTicks(pid) { const s = rd('/proc/' + pid + '/stat'); const f = s.slice(s.lastIndexOf(')') + 2).split(' '); return (+f[11] || 0) + (+f[12] || 0); }
function memAvailMB() { const m = /MemAvailable:\s+(\d+)/.exec(rd('/proc/meminfo')); return m ? Math.round(+m[1] / 1024) : 0; }
function once(kind, everyMs) { const t = mon.reported[kind] || 0; if (Date.now() - t < everyMs) return false; mon.reported[kind] = Date.now(); return true; }

// event-loop lag (1 s probe)
let lagPrev = Date.now();
setInterval(() => { const now = Date.now(), lag = now - lagPrev - 1000; lagPrev = now; if (lag < 30000 && lag > mon.lagMax) mon.lagMax = lag; }, 1000).unref();

function tick() {
  const now = Date.now();
  const gap = now - mon.lastTick; mon.lastTick = now;
  if (!clockOk()) return;
  if (gap > 180000) { // TV was in standby (process frozen): restart baselines, never blame the UI for the gap
    ui.lastHb = ui.lastHb ? now : 0; mon.rTicks = 0; mon.lagMax = 0; return;
  }
  const fg = tvRef && tvRef.state ? tvRef.state.fg : '';
  const pid = rendererPid();
  let rRss = null, rCpu = null;
  if (pid) {
    rRss = procRssMB(pid);
    const ticks = procTicks(pid);
    if (mon.rTicks && mon.rAt) rCpu = Math.round(((ticks - mon.rTicks) / ((now - mon.rAt) / 1000)) * 10) / 10; // HZ=100 -> % of one core
    mon.rTicks = ticks; mon.rAt = now;
    if (mon.baseUntil && now < mon.baseUntil) mon.base = mon.base ? Math.min(mon.base, rRss) : rRss;
  }
  const sRss = Math.round(process.memoryUsage().rss / 1048576), mem = memAvailMB();
  mon.acc.push({ rRss, rCpu, sRss, mem, lag: mon.lagMax, fg: fg === 'com.g4dev.home' });
  const lag = mon.lagMax; mon.lagMax = 0;
  const g4fg = fg === 'com.g4dev.home';

  // anomalies (each kind reported at most once an hour)
  if (rRss > 260 && once('rss-hi2', 3600000)) record({ kind: 'renderer-rss-high', sev: 'high', msg: 'G4 renderer RSS ' + rRss + ' MB', ctx: { rss: rRss, base: mon.base, fg } }, 'mon');
  else if (rRss > 180 && once('rss-hi', 3600000)) record({ kind: 'renderer-rss-high', sev: 'medium', msg: 'G4 renderer RSS above 180 MB', ctx: { rss: rRss, base: mon.base, fg } }, 'mon');
  if (mon.base && !mon.baseUntil && rRss > mon.base + 70 && once('rss-grow', 3 * 3600000)) record({ kind: 'renderer-rss-growth', sev: 'medium', msg: 'G4 renderer memory grew by more than 70 MB since page start (possible leak)', ctx: { rss: rRss, base: mon.base, upS: (now - ui.pageStart) / 1000 } }, 'mon');
  if (mon.baseUntil && now >= mon.baseUntil) mon.baseUntil = 0;
  if (sRss > 90 && once('svc-rss', 3600000)) record({ kind: 'svc-rss-high', sev: 'medium', msg: 'service RSS above 90 MB', ctx: { rss: sRss } }, 'mon');
  if (lag > 1500 && once('lag', 1800000)) record({ kind: 'svc-loop-lag', sev: 'medium', msg: 'service event loop blocked', ctx: { lag } }, 'mon');
  if (mem && mem < 60 && once('mem', 3600000)) record({ kind: 'mem-low', sev: 'low', msg: 'TV free memory below 60 MB', ctx: { mem, fg } }, 'mon');
  if (g4fg && ui.lastHb && ui.vis === 'visible' && now - ui.lastHb > 200000 && pid && once('hang', 1800000))
    record({ kind: 'ui-unresponsive', sev: 'high', msg: 'G4 page is in front but sent no heartbeat for over 3 minutes', ctx: { ms: now - ui.lastHb, rss: rRss, cpu: rCpu, fg } }, 'mon');

  // 5-minute sample: [time, rendererRSS max, renderer CPU avg, service RSS, MemAvailable min, loop lag max, G4 in front share, key p95, JS heap]
  if (mon.acc.length >= 5) {
    const a = mon.acc; mon.acc = [];
    const cpus = a.map((x) => x.rCpu).filter((x) => x !== null);
    const cpuAvg = cpus.length ? Math.round(cpus.reduce((x, y) => x + y, 0) / cpus.length * 10) / 10 : null;
    const fgShare = a.filter((x) => x.fg).length / a.length;
    const rr = a.map((x) => x.rRss).filter((x) => x > 0);
    const row = [now, rr.length ? Math.max.apply(null, rr) : null, cpuAvg, Math.max.apply(null, a.map((x) => x.sRss)), Math.min.apply(null, a.map((x) => x.mem)),
      Math.max.apply(null, a.map((x) => x.lag)), Math.round(fgShare * 100) / 100, ui.stats.keyP95 || null, ui.stats.heapMB || null];
    metrics.push(row); if (metrics.length > METRIC_KEEP) metrics = metrics.slice(-METRIC_KEEP);
    appendTo(METRICS, METRICS_MAX, row);
    if (fgShare >= 0.8 && cpuAvg !== null && cpuAvg > 25 && once('cpu', 3600000))
      record({ kind: 'renderer-cpu-high', sev: 'medium', msg: 'G4 renderer used more than 25% CPU over 5 minutes while in front', ctx: { cpu: cpuAvg, rss: rRss } }, 'mon');
  }
}

function start(tv, ver) {
  tvRef = tv; version = ver || version;
  prune();
  record({ kind: 'boot', sev: 'info', msg: 'service start', ctx: { sysUpS: +(rd('/proc/uptime').split(' ')[0] || 0) } }, 'svc');
  setInterval(() => { try { tick(); } catch (e) { U.log('diag tick ' + e.message); } }, 60000).unref();
}
function setVersion(v) { version = v; }

// ---------------------------------------------------------------- report
function score(s) {
  const age = Date.now() - s.last;
  const rec = age < 86400000 ? 1 : (age < 7 * 86400000 ? 0.5 : 0.2);
  return Math.round(SEV[s.sev] * Math.log2(1 + s.count) * rec * 10) / 10;
}
function readEvents(sinceMs, limit) {
  const out = [];
  [EVENTS + '.1', EVENTS].forEach((f) => rd(f).split('\n').forEach((l) => {
    if (!l) return;
    try { const o = JSON.parse(l); if (!sinceMs || Date.parse(o.t) >= sinceMs) out.push(o); } catch (e) {}
  }));
  return out.slice(-(limit || 80));
}
function marks() { return readEvents(0, 100000).filter((e) => e.kind === 'mark').map((e) => ({ t: e.t, label: e.msg })); }
function stat(arr) {
  const v = arr.filter((x) => typeof x === 'number');
  if (!v.length) return null;
  const s = v.slice().sort((a, b) => a - b);
  return { min: s[0], max: s[s.length - 1], avg: Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10, p95: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))], last: v[v.length - 1], n: v.length };
}
function report(q) {
  q = q || {}; // served from memory: reading the report never writes
  let since = 0;
  // since: 'mark' (last maintenance mark) | hours as a number | ISO time
  if (q.since === 'mark') { const m = marks(); since = m.length ? Date.parse(m[m.length - 1].t) : 0; }
  else if (/^\d+(\.\d+)?$/.test(q.since || '')) since = Date.now() - (+q.since) * 3600000;
  else if (q.since) since = Date.parse(q.since) || 0;
  const sigs = Object.values(summary).filter((s) => s.last >= since && s.kind !== 'mark')
    .map((s) => Object.assign({ score: score(s) }, s)).sort((a, b) => b.score - a.score || b.last - a.last);
  const ms = metrics.filter((m) => m[0] >= since);
  const col = (i, onlyFg) => ms.filter((m) => !onlyFg || m[6] >= 0.8).map((m) => m[i]);
  return {
    returnValue: true, version, now: new Date().toISOString(), since: since ? new Date(since).toISOString() : null,
    svcUptimeS: Math.round(process.uptime()), sysUptimeS: Math.round(+(rd('/proc/uptime').split(' ')[0] || 0)),
    totals: { problems: sigs.filter((s) => s.sev !== 'info').length, high: sigs.filter((s) => s.sev === 'high').length, medium: sigs.filter((s) => s.sev === 'medium').length, low: sigs.filter((s) => s.sev === 'low').length },
    problems: sigs.filter((s) => s.sev !== 'info').slice(0, +q.limit || 60),
    info: sigs.filter((s) => s.sev === 'info').slice(0, 20),
    boots: readEvents(since, 100000).filter((e) => e.kind === 'boot' || e.kind === 'ui-boot').slice(-20),
    marks: marks().slice(-10),
    recent: readEvents(since, +q.recent || 60).filter((e) => e.kind !== 'boot'),
    metrics: {
      columns: ['time', 'rendererRssMB', 'rendererCpuPct', 'serviceRssMB', 'memAvailableMB', 'loopLagMs', 'g4FrontShare', 'keyP95Ms', 'jsHeapMB'],
      stats: { rendererRssMB: stat(col(1)), rendererCpuPctFront: stat(col(2, true)), rendererCpuPctAll: stat(col(2)), serviceRssMB: stat(col(3)), memAvailableMB: stat(col(4)), loopLagMs: stat(col(5)), keyP95Ms: stat(col(7)), jsHeapMB: stat(col(8)) },
      samples: q.samples === '0' ? [] : ms.slice(-(+q.samples || 288))
    },
    ui: { lastHeartbeatS: ui.lastHb ? Math.round((Date.now() - ui.lastHb) / 1000) : null, vis: ui.vis, stats: ui.stats, rendererPid: mon.rPid, rendererBaseMB: mon.base }
  };
}
function mark(label) {
  const l = scrub(label || 'mark', 80);
  append({ t: new Date().toISOString(), src: 'svc', kind: 'mark', sev: 'info', sig: 'mark', msg: l, ver: version, ctx: {}, n: 1 });
  return { returnValue: true, mark: l };
}
function clear() {
  // keep one archive of what was cleared (maintenance history), then start fresh
  flush();
  try { fs.copyFileSync(SUMMARY, path.join(DIR, 'summary-archive.json')); } catch (e) {}
  summary = {}; summaryDirty = true; recentWin.clear(); flush();
  mark('cleared');
  return { returnValue: true };
}

module.exports = { record, ingest, heartbeat, start, setVersion, report, mark, clear, scrub, flush, _tick: tick }; // _tick: tests only
