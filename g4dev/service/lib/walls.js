'use strict';
// Curated wallpaper collections (v1.5): Saudi landmarks, desert, space — freely licensed images from
// Wikimedia Commons (CC BY / CC BY-SA / public domain), downloaded once at 1920 px (the TV UI plane is
// 1920x1080, so 4K would add memory without extra sharpness) with author + licence kept for credit.
const fs = require('fs');
const path = require('path');
const U = require('./util');

const DIR = path.join(U.DATA, 'wallpapers', 'collections');
const META = path.join(DIR, 'index.json');
const COLLECTIONS = {
  saudi: [
    ['AlUla; A Blend of History, Landscape, and Nature (2025)-2.jpg', 'العلا'],
    ['AlUla; A Blend of History, Landscape, and Nature (2025)-3.jpg', 'العلا — الوادي'],
    ["Elephant rock, Al-'Ula (2024).jpg", 'جبل الفيل، العلا'],
    ['Landscape at Shaden Resort, al-Ula, Saudi Arabia.jpg', 'صخور العلا'],
    ["27, Hegra (Mada'in Salih), Saudi Arabia.jpg", 'الحِجر (مدائن صالح)'],
    ['Edge of the World.jpg', 'حافة العالم، الرياض'],
    ['Riyadh Skyline.jpg', 'أفق الرياض'],
    ['Valley Ashran Dam at Abha01.jpg', 'وادي أبها']
  ],
  desert: [
    ['Rub al Khali 002.JPG', 'الربع الخالي'],
    ['Sand dunes, Libyan Desert, Dakhla Oasis, Egypt.jpg', 'كثبان رملية'],
    ["Sunset over the sand dunes in Dubai's desert (16407012747).jpg", 'غروب على الكثبان']
  ],
  space: [
    ['Carina Nebula Jets (NIRCam Narrowband Filters) (carinanebula3).jpeg', 'سديم القاعدة — جيمس ويب'],
    ['Milky Way viewed from Cerro Armazones, Chile (2019).jpg', 'درب التبانة'],
    ['Beneath the Milky Way.jpg', 'تحت درب التبانة'],
    ['Milky Way Shines over Snowy La Silla.jpg', 'سماء الليل']
  ]
};
const idOf = (title) => require('crypto').createHash('sha1').update(title).digest('hex').slice(0, 12);
const strip = (h) => String(h || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);

let busy = false;
async function sync() {
  if (busy) return;
  busy = true;
  try {
    fs.mkdirSync(DIR, { recursive: true });
    const idx = U.readJson(META, {});
    for (const cat of Object.keys(COLLECTIONS)) {
      for (const [title, ar] of COLLECTIONS[cat]) {
        const id = idOf(title), f = path.join(DIR, id + '.jpg'), th = path.join(DIR, id + '-t.jpg');
        if (idx[id] && fs.existsSync(f) && fs.existsSync(th)) continue;
        try {
          const api = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1920' +
            '&iiextmetadatafilter=LicenseShortName|Artist&titles=' + encodeURIComponent('File:' + title);
          const j = await U.fetchJson(api, { timeout: 30000 });
          const pg = Object.values((j.query || {}).pages || {})[0] || {};
          const ii = (pg.imageinfo || [])[0];
          if (!ii || !ii.thumburl) { U.log('walls: missing ' + title); continue; }
          const md = ii.extmetadata || {};
          await U.download(ii.thumburl, f + '.part'); fs.renameSync(f + '.part', f);
          await U.download(ii.thumburl.replace(/\/1920px-/, '/500px-'), th + '.part'); fs.renameSync(th + '.part', th);
          idx[id] = { id, cat, name: ar, title, license: strip((md.LicenseShortName || {}).value), artist: strip((md.Artist || {}).value) };
          U.writeJson(META, idx);
          await new Promise((r) => setTimeout(r, 1500)); // be gentle with Commons
        } catch (e) { U.log('walls: ' + title + ' ' + e.message); await new Promise((r) => setTimeout(r, 5000)); }
      }
    }
  } finally { busy = false; }
}
function list() {
  const idx = U.readJson(META, {});
  const out = { saudi: [], desert: [], space: [] };
  Object.values(idx).forEach((x) => { if (out[x.cat] && fs.existsSync(path.join(DIR, x.id + '.jpg'))) out[x.cat].push(x); });
  Object.keys(out).forEach((c) => { const order = COLLECTIONS[c].map((t) => idOf(t[0])); out[c].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); });
  return out;
}
function file(id, thumb) { return /^[0-9a-f]{12}$/.test(id) ? path.join(DIR, id + (thumb ? '-t' : '') + '.jpg') : null; }

module.exports = { sync, list, file };
