'use strict';
// File manager: browse USB / internal storage / uploads, stream with HTTP Range, upload from phone.
const fs = require('fs');
const path = require('path');
const U = require('./util');

const UPLOADS = path.join(U.DATA, 'uploads');
try { fs.mkdirSync(UPLOADS, { recursive: true }); } catch (e) {}

const EXT = {
  video: /\.(mp4|m4v|mkv|webm|mov|avi|ts|m2ts|mts|wmv|flv|3gp|mpg|mpeg)$/i,
  audio: /\.(mp3|m4a|aac|flac|wav|ogg|opus|wma|alac|ac3|eac3|dts)$/i,
  image: /\.(jpe?g|png|gif|webp|bmp|heic|avif)$/i,
  subtitle: /\.(srt|vtt|ass|ssa|smi)$/i,
  ipk: /\.ipk$/i,
  doc: /\.(txt|log|json|md|pdf)$/i
};
const MIME = { mp4: 'video/mp4', m4v: 'video/mp4', mkv: 'video/x-matroska', webm: 'video/webm', mov: 'video/quicktime', ts: 'video/mp2t', avi: 'video/x-msvideo',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
  srt: 'text/plain; charset=utf-8', vtt: 'text/vtt; charset=utf-8', txt: 'text/plain; charset=utf-8', json: 'application/json', ipk: 'application/octet-stream' };

function kindOf(name) { for (const k of Object.keys(EXT)) if (EXT[k].test(name)) return k; return 'file'; }

function roots() {
  const r = [];
  // USB: /tmp/usb/sdX/sdXN
  try {
    fs.readdirSync('/tmp/usb').forEach((d) => {
      try { fs.readdirSync(path.join('/tmp/usb', d)).forEach((p) => r.push({ id: 'usb-' + p, name: 'USB ' + p, path: path.join('/tmp/usb', d, p), kind: 'usb' })); } catch (e) {}
    });
  } catch (e) {}
  r.push({ id: 'uploads', name: 'uploads', path: UPLOADS, kind: 'uploads' });
  r.push({ id: 'internal', name: 'internal', path: '/media/internal', kind: 'internal' });
  return r.map((x) => {
    try { const s = fs.statfsSync(x.path); x.total = s.blocks * s.bsize; x.free = s.bavail * s.bsize; } catch (e) {}
    return x;
  });
}

function allowed(p) {
  if (typeof p !== 'string' || !p || p.indexOf('\0') >= 0) return null;
  const n = path.resolve(p);
  if (n.indexOf('..') >= 0) return null;
  if (n === '/tmp/usb' || n.indexOf('/tmp/usb/') === 0 || n === '/media/internal' || n.indexOf('/media/internal/') === 0 || n === UPLOADS || n.indexOf(UPLOADS + '/') === 0) return n;
  return null;
}

function list(p) {
  const d = allowed(p);
  if (!d) return { returnValue: false, errorText: 'path not allowed' };
  let ents;
  try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return { returnValue: false, errorText: String(e.code || e) }; }
  const items = [];
  for (const e of ents) {
    if (e.name[0] === '.' || e.name === 'lost+found' || e.name === 'System Volume Information') continue;
    const f = path.join(d, e.name);
    let st; try { st = fs.statSync(f); } catch (x) { continue; }
    items.push({ name: e.name, path: f, dir: st.isDirectory(), size: st.size, mtime: st.mtimeMs, kind: st.isDirectory() ? 'dir' : kindOf(e.name) });
  }
  items.sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  return { returnValue: true, path: d, parent: allowed(path.dirname(d)) ? path.dirname(d) : null, items };
}

// stream a file with Range support (video seeking)
function stream(req, res, p) {
  const f = allowed(p);
  if (!f) { res.writeHead(403); return res.end(); }
  let st; try { st = fs.statSync(f); } catch (e) { res.writeHead(404); return res.end(); }
  if (!st.isFile()) { res.writeHead(400); return res.end(); }
  const ext = (path.extname(f).slice(1) || '').toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const range = req.headers.range;
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  if (/[?&]dl=1/.test(req.url)) headers['Content-Disposition'] = 'attachment; filename="' + encodeURIComponent(path.basename(f)) + '"';
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m && m[1] ? parseInt(m[1], 10) : 0, end = m && m[2] ? parseInt(m[2], 10) : st.size - 1;
    if (!m || start >= st.size) { res.writeHead(416, { 'Content-Range': 'bytes */' + st.size }); return res.end(); }
    end = Math.min(end, st.size - 1);
    headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + st.size;
    headers['Content-Length'] = end - start + 1;
    res.writeHead(206, headers);
    return fs.createReadStream(f, { start, end }).pipe(res);
  }
  headers['Content-Length'] = st.size;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(f).pipe(res);
}

// raw-body upload: POST /api/fs/upload?name=...&dir=...
function upload(req, res, q, json) {
  const name = String(q.get('name') || '').replace(/[\\/:*?"<>|\0]/g, '_').slice(0, 180);
  const dir = allowed(q.get('dir') || UPLOADS) || UPLOADS;
  if (!name) return json({ returnValue: false, errorText: 'no name' }, 400);
  const f = path.join(dir, name);
  const part = f + '.part';
  const out = fs.createWriteStream(part);
  let n = 0, aborted = false;
  req.on('data', (c) => { n += c.length; if (n > 8 * 1024 * 1024 * 1024) { aborted = true; req.destroy(); } });
  req.pipe(out);
  out.on('finish', () => {
    if (aborted) { try { fs.unlinkSync(part); } catch (e) {} return; }
    try { fs.renameSync(part, f); } catch (e) { return json({ returnValue: false, errorText: String(e) }, 500); }
    U.audit('upload', f + ' ' + n);
    json({ returnValue: true, path: f, size: n, kind: kindOf(name) });
  });
  out.on('error', (e) => json({ returnValue: false, errorText: String(e) }, 500));
}

function remove(p) {
  const f = allowed(p);
  // deletion only inside the uploads folder (never USB / internal media)
  if (!f || f.indexOf(UPLOADS + '/') !== 0) return { returnValue: false, errorText: 'only uploads can be deleted' };
  try { fs.unlinkSync(f); U.audit('delete', f); return { returnValue: true }; } catch (e) { return { returnValue: false, errorText: String(e.code || e) }; }
}

module.exports = { roots, list, stream, upload, remove, allowed, kindOf, UPLOADS };
