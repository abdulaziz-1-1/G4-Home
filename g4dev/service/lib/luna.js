'use strict';
// Luna bus access for a root service: luna-send child processes (stdin=/dev/null —
// luna-send prints nothing when stdin is an open pipe on this firmware).
const { spawn } = require('child_process');

const fs = require('fs');
const LUNA_SEND = '/usr/bin/luna-send';
// Long-lived luna-send children inherit the service's LS2 hub socket. If they outlive the
// service, ls-hubd keeps the name "connected" and never relaunches it. Track them, kill them
// on exit, and reap leftovers from a previous (SIGKILLed) instance at startup.
const CHILDREN_FILE = '/tmp/g4svc.children';
const children = new Set();
function saveChildren() { try { fs.writeFileSync(CHILDREN_FILE, Array.from(children).join(' ')); } catch (e) {} }
function reapStale() {
  let pids = [];
  try { pids = fs.readFileSync(CHILDREN_FILE, 'utf8').split(/\s+/).filter(Boolean); } catch (e) {}
  pids.forEach((pid) => {
    try { if (/luna-send/.test(fs.readFileSync('/proc/' + pid + '/cmdline', 'utf8'))) process.kill(+pid, 'SIGTERM'); } catch (e) {}
  });
  try { fs.unlinkSync(CHILDREN_FILE); } catch (e) {}
}
function killChildren() { children.forEach((pid) => { try { process.kill(pid, 'SIGTERM'); } catch (e) {} }); children.clear(); saveChildren(); }

function parseFirstJson(s) {
  s = String(s || '');
  const i = s.indexOf('{');
  if (i < 0) return null;
  // luna-send -n 1 prints exactly one JSON object; be tolerant of trailing noise
  const j = s.lastIndexOf('}');
  try { return JSON.parse(s.slice(i, j + 1)); } catch (e) { return null; }
}

// optional observer (diagnostics): fn(uri, ms, result) after every call
let hook = null;
function onResult(fn) { hook = fn; }
function call(uri, payload, timeout) {
  const t0 = Date.now();
  return new Promise((res0) => {
    const resolve = (r) => { if (hook) { try { hook(uri, Date.now() - t0, r); } catch (e) {} } res0(r); };
    let out = '', err = '', done = false;
    const p = spawn(LUNA_SEND, ['-n', '1', '-w', String((timeout || 8000) + 2000), uri, JSON.stringify(payload || {})], { stdio: ['ignore', 'pipe', 'pipe'] });
    const t = setTimeout(() => { if (!done) { done = true; try { p.kill('SIGKILL'); } catch (e) {} resolve({ returnValue: false, errorText: 'luna timeout: ' + uri }); } }, timeout || 8000);
    p.stdout.on('data', (d) => { if (out.length < 16 << 20) out += d; });
    p.stderr.on('data', (d) => { if (err.length < 4096) err += d; });
    p.on('error', (e) => { if (!done) { done = true; clearTimeout(t); resolve({ returnValue: false, errorText: String(e) }); } });
    p.on('close', () => {
      if (done) return;
      done = true; clearTimeout(t);
      const j = parseFirstJson(out);
      resolve(j || { returnValue: false, errorText: (err || out || 'empty luna response').trim().slice(0, 300) });
    });
  });
}

// Long-lived subscription. onMsg(obj) for every JSON line; returns {stop()}.
// Runs under a small sh supervisor: if this service dies without cleaning up (SIGKILL, crash, OOM) the luna-send
// children used to survive, keep the LS2 hub connection and block every restart until the TV rebooted.
// $1 uri, $2 payload, $3 our pid, $4 luna-send. The sh waits on luna-send (resubscribe at once if it ends); a background
// watcher (stdout closed, so it never holds our pipe) kills luna-send within 15 s once our pid is gone. "Gone" = its
// cmdline no longer names g4dev: a zombie has an empty cmdline (kill -0 would still succeed) and a reused pid differs.
const SUPERVISE = '"$4" -i "$1" "$2" </dev/null & C=$!; ' +
  '(while grep -q g4dev "/proc/$3/cmdline" 2>/dev/null; do sleep 15; done; kill $C 2>/dev/null) </dev/null >/dev/null 2>&1 & W=$!; ' +
  'trap \'kill $C $W 2>/dev/null; exit 0\' TERM INT; wait $C; kill $W 2>/dev/null; exit 0';
function subscribe(uri, payload, onMsg, opts) {
  opts = opts || {};
  let stopped = false, p = null, buf = '';
  function start() {
    if (stopped) return;
    p = spawn('/bin/sh', ['-c', SUPERVISE, 'g4luna', uri, JSON.stringify(Object.assign({ subscribe: true }, payload || {})), String(process.pid), LUNA_SEND], { stdio: ['ignore', 'pipe', 'ignore'] });
    const pid = p.pid;
    if (pid) { children.add(pid); saveChildren(); }
    p.stdout.on('data', (d) => {
      buf += d;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const j = parseFirstJson(line);
        if (j) { try { onMsg(j); } catch (e) {} }
      }
    });
    p.on('close', () => { children.delete(pid); saveChildren(); p = null; if (!stopped && opts.restart !== false) setTimeout(start, opts.restartDelay || 3000); });
    p.on('error', () => {});
  }
  start();
  return { stop() { stopped = true; if (p) try { p.kill(); } catch (e) {} } };
}

module.exports = { call, subscribe, parseFirstJson, reapStale, killChildren, onResult };
