import { OmHttpBackend, BrowserBlockCache, OmDataType } from './lib/file-reader.js';

const BASE = 'https://openmeteo.s3.amazonaws.com/data_spatial';
const G025 = { nx: 1440, ny: 721, latMin: -90, lonMin: -180, dx: 0.25, dy: 0.25 };
const NATIVE = 'https://static-assets.open-meteo.com/map-assets/native-grids/v1';
const MODELS = [
  { id: 'ecmwf_ifs025', api: 'ecmwf_ifs025', ar: 'الأوروبي', name: 'ECMWF IFS 0.25° (الأوروبي)', short: 'ECMWF IFS 0.25°', grid: G025 },
  { id: 'ecmwf_aifs025_single', api: 'ecmwf_aifs025_single', ar: 'الأوروبي (ذكاء اصطناعي)', name: 'ECMWF AIFS 0.25° (الأوروبي بالذكاء الاصطناعي)', short: 'ECMWF AIFS 0.25°', grid: G025 },
  { id: 'ncep_gfs013', api: 'gfs_global', ar: 'الأمريكي GFS', name: 'GFS 0.13° (الأمريكي)', short: 'NCEP GFS 0.13°', grid: { nx: 3072, ny: 1536, latMin: -89.912126125, lonMin: -180, dx: 0.1171875, dy: 0.11714935 } },
  { id: 'ncep_aigfs025', api: 'ncep_aigfs025', ar: 'الأمريكي (ذكاء اصطناعي)', name: 'AIGFS 0.25° (الأمريكي بالذكاء الاصطناعي)', short: 'NCEP AIGFS 0.25°', grid: G025 },
  { id: 'dwd_icon_global_native', api: 'icon_global', ar: 'الألماني ICON', name: 'ICON 13 كم (الألماني)', short: 'DWD ICON 13 km', native: { nx: 2949120, geometry: `${NATIVE}/icon-grid-0026.bin`, res: 0.125 } },
  { id: 'ukmo_global_deterministic_10km', api: 'ukmo_global_deterministic_10km', ar: 'البريطاني', name: 'UKMO 10 كم (البريطاني)', short: 'UKMO Global 10 km', grid: { nx: 2560, ny: 1920, latMin: -90, lonMin: -180, dx: 0.140625, dy: 0.09375 } },
  { id: 'meteofrance_arpege_world025', api: 'meteofrance_arpege_world', ar: 'الفرنسي', name: 'ARPEGE 0.25° (الفرنسي)', short: 'Météo-France ARPEGE 0.25°', grid: G025 },
  { id: 'cmc_gem_gdps_15km', api: 'gem_global', ar: 'الكندي GEM', name: 'GEM 15 كم (الكندي)', short: 'CMC GEM Global 15 km', grid: { nx: 2400, ny: 1201, latMin: -90, lonMin: -180, dx: 0.15, dy: 0.15 } },
  { id: 'jma_gsm', api: 'jma_gsm', ar: 'الياباني', name: 'GSM 0.5° (الياباني)', short: 'JMA GSM 0.5°', grid: { nx: 720, ny: 361, latMin: -90, lonMin: -180, dx: 0.5, dy: 0.5 } },
  { id: 'cma_grapes_global', api: 'cma_grapes_global', ar: 'الصيني', name: 'GRAPES 0.125° (الصيني)', short: 'CMA GRAPES 0.125°', grid: { nx: 2880, ny: 1440, latMin: -89.9375, lonMin: -180, dx: 0.125, dy: 0.125 } },
];

// Map view (degrees) and the data box read around it
const VIEWS = {
  west: { w: 37.4, e: 42.8, s: 18.6, n: 25.4, step: 1, label: 1 },
  ksa: { w: 34.0, e: 56.6, s: 15.4, n: 33.0, step: 2, label: 4 },
};
let viewKey = 'west'; try { const v = localStorage.getItem('view'); if (VIEWS[v]) viewKey = v; } catch {}
let VIEW = VIEWS[viewKey];
const READ = { w: 32.5, e: 58.0, s: 14.0, n: 34.5 };
let KX = Math.cos((VIEW.s + VIEW.n) / 2 * Math.PI / 180);

// Discrete scale 0.1 → 500 mm
const LEVELS = [0.1, 0.5, 1, 2, 3, 5, 7.5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500];
const COLORS = ['#e4f4ff', '#c2e4fb', '#97cff4', '#62b3ec', '#3592dc', '#1d6fc4', '#1a52a6',
  '#13a052', '#3fc13a', '#8cd92d', '#cdeb28', '#fff02a', '#ffd01f', '#ffaa17', '#ff7e13',
  '#f24f0f', '#dc230d', '#b10f0c', '#860a2c', '#ac196f', '#d23ca8', '#a352d8', '#6f35b5'];
const RGB = COLORS.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const binOf = v => { if (!(v >= LEVELS[0])) return -1; let i = 0; while (i < LEVELS.length - 1 && v >= LEVELS[i + 1]) i++; return i; };

const CITIES = [
  ['جدة', 21.49, 39.19, 0], ['مكة المكرمة', 21.42, 39.83, 0], ['الطائف', 21.27, 40.42, 0], ['الرياض', 24.71, 46.68, 1], ['المدينة المنورة', 24.47, 39.61, 1],
  ['الدمام', 26.43, 50.10, 1], ['تبوك', 28.38, 36.57, 1], ['بريدة', 26.33, 43.97, 1],
  ['حائل', 27.52, 41.69, 1], ['أبها', 18.22, 42.51, 1], ['جازان', 16.89, 42.55, 1], ['نجران', 17.49, 44.13, 1],
  ['الباحة', 20.01, 41.47, 1], ['عرعر', 30.98, 41.04, 1], ['سكاكا', 29.97, 40.21, 1], ['الهفوف', 25.38, 49.59, 1],
  ['حفر الباطن', 28.43, 45.96, 2], ['الجبيل', 27.01, 49.66, 2], ['ينبع', 24.09, 38.06, 2], ['العلا', 26.61, 37.92, 2],
  ['القريات', 31.33, 37.34, 2], ['رفحاء', 29.63, 43.50, 2], ['بيشة', 19.99, 42.60, 2], ['وادي الدواسر', 20.47, 44.78, 2],
  ['شرورة', 17.47, 47.11, 2], ['الخرج', 24.15, 47.31, 2], ['القنفذة', 19.13, 41.08, 2], ['الوجه', 26.23, 36.47, 2],
  ['طريف', 31.67, 38.66, 3], ['ضباء', 27.35, 35.70, 3], ['أملج', 25.02, 37.27, 3], ['رابغ', 22.80, 39.03, 3],
  ['الدوادمي', 24.51, 44.39, 3], ['عفيف', 23.91, 42.92, 3], ['المجمعة', 25.90, 45.35, 3], ['الرس', 25.87, 43.50, 3],
  ['تيماء', 27.63, 38.54, 3], ['خيبر', 25.70, 39.29, 3], ['الأفلاج', 22.28, 46.73, 3], ['السليل', 20.46, 45.58, 3],
  ['محايل عسير', 18.55, 42.05, 3], ['رنية', 21.26, 42.85, 3], ['خليص', 22.15, 39.32, 5], ['الجموم', 21.62, 39.70, 5], ['بحرة', 21.40, 39.45, 5], ['عسفان', 21.89, 39.37, 5], ['ثول', 22.28, 39.11, 5], ['الكامل', 22.21, 39.64, 5], ['ميسان', 20.75, 40.85, 5], ['الشفا', 21.07, 40.35, 5], ['الخرمة', 21.92, 42.04, 5], ['تربة', 21.21, 41.63, 5], ['المويه', 22.43, 41.76, 5], ['بدر', 23.78, 38.79, 5], ['مستورة', 23.11, 38.84, 5], ['المندق', 20.16, 41.28, 5], ['الخفجي', 28.42, 48.49, 3], ['حقل', 29.29, 34.94, 3],
  ['خميس مشيط', 18.30, 42.73, 4], ['الليث', 20.15, 40.27, 3], ['النعيرية', 27.47, 48.49, 4], ['الزلفي', 26.30, 44.80, 4],
];
const REGIONS = [['البحر الأحمر', 21.0, 38.3, -52], ['البحر الأحمر', 20.4, 38.6, -60], ['الخليج العربي', 27.4, 51.0, -38], ['الربع الخالي', 19.8, 50.0, 0]];

const $ = id => document.getElementById(id);
const canvas = $('map'), ctx = canvas.getContext('2d');
const cache = (() => { try { return new BrowserBlockCache({ cacheName: 'saudi-precip-v1', maxBytes: 250 * 1024 * 1024, maxConcurrentFetches: 6 }); } catch { return undefined; } })();

let geo = null, meta = null, model = MODELS[0], steps = [], sel = { end: 0, hours: 0 }, accum = null, grid = null, token = 0;
const store = new Map(); // url -> Float32Array

// ---------- time formatting (Mecca) ----------
const fmt = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { timeZone: 'Asia/Riyadh', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
const fmtShort = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { timeZone: 'Asia/Riyadh', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true });
const mecca = d => fmt.format(d);
const pad = n => String(n).padStart(2, '0');
const zLabel = d => `${pad(d.getUTCHours())}Z`;

// ---------- data ----------
function fileUrl(ref, t) {
  return `${BASE}/${model.id}/${ref.getUTCFullYear()}/${pad(ref.getUTCMonth() + 1)}/${pad(ref.getUTCDate())}/${pad(ref.getUTCHours())}00Z/` +
    `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}T${pad(t.getUTCHours())}00.om`;
}

function setupGrid() {
  if (model.native) {
    const r = model.native.res, nx = Math.round((READ.e - READ.w) / r) + 1, ny = Math.round((READ.n - READ.s) / r) + 1;
    grid = { nx, ny, lon0: READ.w, lat0: READ.s, dx: r, dy: r, native: true };
    return;
  }
  const g = model.grid;
  const x0 = Math.max(0, Math.floor((READ.w - g.lonMin) / g.dx)), x1 = Math.min(g.nx, Math.ceil((READ.e - g.lonMin) / g.dx) + 1);
  const y0 = Math.max(0, Math.floor((READ.s - g.latMin) / g.dy)), y1 = Math.min(g.ny, Math.ceil((READ.n - g.latMin) / g.dy) + 1);
  grid = { x0, x1, y0, y1, nx: x1 - x0, ny: y1 - y0, lon0: g.lonMin + x0 * g.dx, lat0: g.latMin + y0 * g.dy, dx: g.dx, dy: g.dy };
}

// ---- native (icosahedral) grids: cell centres file, decoded as in @openmeteo/weather-map-layer ----
const nativeMaps = new Map();
async function decodeCentres(buf) {
  if (buf.byteLength < 28 || String.fromCharCode(...new Uint8Array(buf, 0, 8)) !== 'CELLCTR2') throw new Error('ملف شبكة النموذج غير صالح');
  const dv = new DataView(buf), [n, scale, , , period] = [0, 1, 2, 3, 4].map(i => dv.getUint32(8 + i * 4, true));
  const chunks = period > 0 ? Math.ceil(n / period) : 0, flags = new Uint8Array(buf, 28, chunks);
  const stream = new Blob([new Uint8Array(buf, 28 + chunks)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const u = new Uint8Array(await new Response(stream).arrayBuffer());
  if (u.length !== n * 8) throw new Error('ملف شبكة النموذج غير مكتمل');
  const d = new Int32Array(n * 2), f = new Uint8Array(d.buffer);
  for (let b = 0; b < 4; b++) for (let t = 0; t < d.length; t++) f[t * 4 + b] = u[b * d.length + t];
  const lat = d.subarray(0, n), lon = d.subarray(n), full = 360 * scale;
  const wrap = v => { const r = (v % full + full) % full; return r > full / 2 ? r - full : r; };
  for (let c = 0; c < Math.max(chunks, 1); c++) {
    const t0 = c * period, t1 = period > 0 ? Math.min(n, t0 + period) : n;
    if (flags[c]) for (let i = t0; i < t1; i++) { lat[i] += lat[i - period]; lon[i] = wrap(lon[i] + lon[i - period]); }
    else for (let i = Math.max(t0, 1); i < t1; i++) { lat[i] += lat[i - 1]; lon[i] += lon[i - 1]; }
  }
  return { n, scale, lat, lon };
}
async function prepareNative() {
  const key = model.native.geometry;
  if (nativeMaps.has(key)) return nativeMaps.get(key);
  status('جارٍ تحميل شبكة النموذج الألماني (مرة واحدة)…', 0.05);
  const r = await fetch(key);
  if (!r.ok) throw new Error(`تعذر تحميل شبكة النموذج (${r.status})`);
  const c = await decodeCentres(await r.arrayBuffer());
  const idx = [], tgt = [];
  for (let i = 0; i < c.n; i++) {
    const la = c.lat[i] / c.scale, lo = c.lon[i] / c.scale;
    if (la < READ.s || la > READ.n || lo < READ.w || lo > READ.e) continue;
    idx.push(i); tgt.push(Math.round((la - grid.lat0) / grid.dy) * grid.nx + Math.round((lo - grid.lon0) / grid.dx));
  }
  const runs = []; let s0 = idx[0], prev = idx[0];
  for (let k = 1; k <= idx.length; k++) { const i = idx[k]; if (k === idx.length || i - prev > 20000) { runs.push([s0, prev + 1]); s0 = i; } prev = i; }
  const count = new Float32Array(grid.nx * grid.ny); for (const t of tgt) count[t]++;
  const m = { idx: Int32Array.from(idx), tgt: Int32Array.from(tgt), runs, count };
  nativeMaps.set(key, m);
  return m;
}
function fillHoles(a, count) {
  const out = a.slice(), w = grid.nx, h = grid.ny;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x; if (count[k]) continue;
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= h || xx >= w) continue;
      const kk = yy * w + xx; if (count[kk]) { s += a[kk]; n++; }
    }
    out[k] = n ? s / n : 0;
  }
  return out;
}

async function readStep(url) {
  if (store.has(url)) return store.get(url);
  const backend = new OmHttpBackend({ url, retries: 2, timeoutMs: 30000 });
  const run = async reader => {
    const v = await reader.getChildByName('precipitation');
    if (!v) throw Object.assign(new Error('لا يحتوي الملف على متغير الهطول'), { noVar: true });
    try {
      const d = v.getDimensions();
      if (model.native) {
        const m = nativeMaps.get(model.native.geometry), n = d[d.length - 1];
        if (n !== model.native.nx) throw new Error(`أبعاد غير متوقعة للشبكة: ${d.join('×')}`);
        const vals = new Float32Array(n);
        for (const [a, b] of m.runs) {
          const ranges = d.length === 2 ? [{ start: 0, end: 1 }, { start: a, end: b }] : [{ start: a, end: b }];
          vals.set(await v.read({ type: OmDataType.FloatArray, ranges }), a);
        }
        const out = new Float32Array(grid.nx * grid.ny);
        for (let k = 0; k < m.idx.length; k++) { const x = vals[m.idx[k]]; if (x > 0) out[m.tgt[k]] += x / m.count[m.tgt[k]]; }
        return fillHoles(out, m.count);
      }
      if (d.length !== 2 || d[0] !== model.grid.ny || d[1] !== model.grid.nx) throw new Error(`أبعاد غير متوقعة للشبكة: ${d.join('×')}`);
      return await v.read({ type: OmDataType.FloatArray, ranges: [{ start: grid.y0, end: grid.y1 }, { start: grid.x0, end: grid.x1 }] });
    } finally { v.dispose(); }
  };
  const arr = cache ? await backend.withReader(cache, run) : await run(await backend.asCachedReader(new (await import('./lib/file-reader.js')).LruBlockCache()));
  store.set(url, arr);
  return arr;
}

async function loadMeta() {
  const r = await fetch(`${BASE}/${model.id}/latest.json`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`تعذر قراءة بيانات التشغيل (${r.status})`);
  const m = await r.json();
  const ref = new Date(m.reference_time);
  if (m.variables && !m.variables.includes('precipitation')) throw new Error('هذا النموذج لا يوفر الهطول حالياً');
  const times = (m.valid_times || []).map(t => new Date(t)).filter(t => t > ref).sort((a, b) => a - b);
  if (!times.length) throw new Error('لا توجد خطوات توقع متاحة');
  meta = { ref, completed: m.completed !== false };
  steps = times.map(t => ({ t, h: Math.round((t - ref) / 3.6e6), url: fileUrl(ref, t) }));
}

// ---------- UI ----------
function status(text, frac) {
  const s = $('status');
  if (text == null) { s.classList.remove('on'); return; }
  s.classList.add('on'); $('stxt').textContent = text;
  s.querySelector('i').style.width = `${Math.round((frac ?? 0) * 100)}%`;
}

function windowSteps() {
  const end = steps[sel.end];
  if (!end) return [];
  const startH = sel.hours ? end.h - sel.hours : 0;
  return steps.filter(s => s.h > startH && s.h <= end.h);
}

function updateWhen() {
  const end = steps[sel.end];
  if (!end) return;
  const startH = sel.hours ? Math.max(0, end.h - sel.hours) : 0;
  const startT = new Date(meta.ref.getTime() + startH * 3.6e6);
  $('when').textContent = `بعد ${end.h} ساعة من بداية التوقع · المطر من ${fmtShort.format(startT)} إلى ${fmtShort.format(end.t)} بتوقيت مكة`;
}

async function compute() {
  const my = ++token;
  const list = windowSteps();
  updateWhen();
  if (sel.hours && steps[sel.end].h < sel.hours) { /* window longer than elapsed forecast: use what exists */ }
  const missing = list.filter(s => !store.has(s.url));
  let done = list.length - missing.length, failed = 0;
  if (missing.length) status(`جارٍ تحميل خطوات النموذج ${done}/${list.length}`, done / list.length);
  const queue = missing.slice();
  const worker = async () => {
    while (queue.length && my === token) {
      const s = queue.shift();
      try { await readStep(s.url); }
      catch (e) {
        if (e.noVar) store.set(s.url, new Float32Array(grid.nx * grid.ny));
        else { try { await new Promise(ok => setTimeout(ok, 1500)); await readStep(s.url); } catch (e2) { failed++; console.warn(s.url, e2); s.err = e2; } }
      }
      done++;
      if (my === token) status(`جارٍ تحميل خطوات النموذج ${done}/${list.length}`, done / list.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (my !== token) return;
  const got = list.filter(s => store.has(s.url));
  if (!got.length) {
    const why = list.find(s => s.err)?.err?.message || '';
    status(`تعذر تحميل بيانات هذا النموذج الآن. ${why}`, 0);
    accum = null; draw(); return;
  }
  const n = grid.nx * grid.ny, sum = new Float32Array(n);
  for (const s of got) { const a = store.get(s.url); for (let i = 0; i < n; i++) { const v = a[i]; if (v > 0) sum[i] += v; } }
  accum = { sum, missing: list.length - got.length, end: steps[sel.end], startH: sel.hours ? Math.max(0, steps[sel.end].h - sel.hours) : 0 };
  updateFocus();
  if (accum.missing) status(`تعذر تحميل ${accum.missing} من ${list.length} خطوة، والمجموع المعروض ناقص`, 1);
  else status(null);
  draw();
}

// ---------- drawing ----------
let L = null; // layout in device px
function layout() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const cssW = canvas.parentElement.clientWidth;
  const s = cssW / 100; // unit
  const fs = Math.max(11, Math.min(16, cssW / 62));
  const headH = fs * 3.9, legH = fs * 4.2;
  const mapW = cssW;
  const mapH = mapW * (VIEW.n - VIEW.s) / ((VIEW.e - VIEW.w) * KX);
  const cssH = headH + mapH + legH;
  canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
  L = { dpr, cssW, cssH, fs, headH, legH, mapW, mapH, s };
}
const X = lon => (lon - VIEW.w) / (VIEW.e - VIEW.w) * L.mapW;
const Y = lat => L.headH + (VIEW.n - lat) / (VIEW.n - VIEW.s) * L.mapH;

function valueAt(lon, lat) {
  if (!accum) return NaN;
  const gx = (lon - grid.lon0) / grid.dx, gy = (lat - grid.lat0) / grid.dy;
  const i = Math.floor(gx), j = Math.floor(gy);
  if (i < 0 || j < 0 || i >= grid.nx - 1 || j >= grid.ny - 1) return NaN;
  const fx = gx - i, fy = gy - j, a = accum.sum, w = grid.nx;
  return a[j * w + i] * (1 - fx) * (1 - fy) + a[j * w + i + 1] * fx * (1 - fy) + a[(j + 1) * w + i] * (1 - fx) * fy + a[(j + 1) * w + i + 1] * fx * fy;
}

function drawPrecip() {
  const W = Math.round(L.mapW * L.dpr), H = Math.round(L.mapH * L.dpr);
  const img = new ImageData(W, H), px = img.data, bins = new Int8Array(W * H).fill(-1);
  const a = accum.sum, gw = grid.nx;
  const gxs = new Float32Array(W);
  for (let x = 0; x < W; x++) gxs[x] = ((VIEW.w + (x + 0.5) / W * (VIEW.e - VIEW.w)) - grid.lon0) / grid.dx;
  let maxV = 0, maxAt = null;
  for (let y = 0; y < H; y++) {
    const lat = VIEW.n - (y + 0.5) / H * (VIEW.n - VIEW.s);
    const gy = (lat - grid.lat0) / grid.dy, j = Math.floor(gy), fy = gy - j;
    if (j < 0 || j >= grid.ny - 1) continue;
    for (let x = 0; x < W; x++) {
      const gx = gxs[x], i = Math.floor(gx), fx = gx - i;
      if (i < 0 || i >= gw - 1) continue;
      const k = j * gw + i;
      const v = a[k] * (1 - fx) * (1 - fy) + a[k + 1] * fx * (1 - fy) + a[k + gw] * (1 - fx) * fy + a[k + gw + 1] * fx * fy;
      const b = binOf(v);
      if (b < 0) continue;
      bins[y * W + x] = b;
      const c = RGB[b], o = (y * W + x) * 4;
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
    }
  }
  // contour edges
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const k = y * W + x, b = bins[k];
    if (b !== bins[k + 1] || b !== bins[k + W]) {
      if (b < 0 && bins[k + 1] < 0 && bins[k + W] < 0) continue;
      const o = k * 4;
      if (px[o + 3] === 0) { px[o] = 90; px[o + 1] = 110; px[o + 2] = 130; px[o + 3] = 150; }
      else { px[o] = px[o] * 0.55; px[o + 1] = px[o + 1] * 0.55; px[o + 2] = px[o + 2] * 0.55; }
    }
  }
  // max over grid points in view
  for (let j = 0; j < grid.ny; j++) {
    const lat = grid.lat0 + j * grid.dy; if (lat < VIEW.s || lat > VIEW.n) continue;
    for (let i = 0; i < gw; i++) {
      const lon = grid.lon0 + i * grid.dx; if (lon < VIEW.w || lon > VIEW.e) continue;
      const v = a[j * gw + i]; if (v > maxV) { maxV = v; maxAt = [lon, lat]; }
    }
  }
  const off = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  off.getContext('2d').putImageData(img, 0, 0);
  ctx.drawImage(off, 0, L.headH * L.dpr);
  return { maxV, maxAt };
}

function path(lines, close) {
  ctx.beginPath();
  for (const l of lines) { l.forEach((p, i) => i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))); if (close) ctx.closePath(); }
}

function nearestCity(lon, lat) {
  let best = null, bd = 1e9;
  for (const c of CITIES) { const d = Math.hypot((c[2] - lon) * KX, c[1] - lat); if (d < bd) { bd = d; best = c; } }
  return { c: best, km: bd * 111 };
}

const fmtMM = v => v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(1);

function draw() {
  if (!L || !geo) return;
  const { dpr, cssW, cssH, fs, headH, legH, mapH } = L;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const font = (w, size) => `${w} ${size}px "IBM Plex Sans Arabic", system-ui, sans-serif`;

  // base map
  ctx.save(); ctx.beginPath(); ctx.rect(0, headH, cssW, mapH); ctx.clip();
  ctx.fillStyle = '#dbe8f1'; ctx.fillRect(0, headH, cssW, mapH);
  path(geo.land, true); ctx.fillStyle = '#f6f3ec'; ctx.fill();
  let mx = null;
  if (accum) { ctx.setTransform(1, 0, 0, 1, 0, 0); mx = drawPrecip(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  // graticule
  ctx.strokeStyle = 'rgba(60,80,100,.28)'; ctx.lineWidth = 0.7; ctx.setLineDash([3, 3]);
  ctx.beginPath();
  for (let lon = Math.ceil(VIEW.w / VIEW.step) * VIEW.step; lon < VIEW.e; lon += VIEW.step) { ctx.moveTo(X(lon), headH); ctx.lineTo(X(lon), headH + mapH); }
  for (let lat = Math.ceil(VIEW.s / VIEW.step) * VIEW.step; lat < VIEW.n; lat += VIEW.step) { ctx.moveTo(0, Y(lat)); ctx.lineTo(cssW, Y(lat)); }
  ctx.stroke(); ctx.setLineDash([]);
  // borders
  path(geo.coast); ctx.strokeStyle = '#3b4a57'; ctx.lineWidth = 0.8; ctx.stroke();
  path(geo.borders); ctx.strokeStyle = '#5b6b78'; ctx.lineWidth = 0.8; ctx.setLineDash([4, 2]); ctx.stroke(); ctx.setLineDash([]);
  path(geo.sau); ctx.strokeStyle = '#111'; ctx.lineWidth = 1.6; ctx.stroke();
  // regions
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
  for (const [n, lat, lon, rot] of REGIONS.filter(r => (viewKey === 'west') === (r[1] === 20.4) && r[2] > VIEW.w && r[2] < VIEW.e && r[1] > VIEW.s && r[1] < VIEW.n)) {
    ctx.save(); ctx.translate(X(lon), Y(lat)); ctx.rotate(rot * Math.PI / 180);
    ctx.font = font(600, fs * 0.95); ctx.fillStyle = 'rgba(40,70,100,.55)'; ctx.fillText(n, 0, 0); ctx.restore();
  }
  // graticule labels
  ctx.font = font(400, fs * 0.72); ctx.fillStyle = '#4a5a68'; ctx.direction = 'ltr';
  for (let lon = Math.ceil((VIEW.w + 0.3) / VIEW.label) * VIEW.label; lon < VIEW.e - 0.3; lon += VIEW.label) { ctx.textAlign = 'center'; ctx.fillText(`${lon}°E`, X(lon), headH + mapH - fs * 0.6); }
  ctx.textAlign = 'left';
  for (let lat = Math.ceil((VIEW.s + 0.3) / VIEW.label) * VIEW.label; lat < VIEW.n - 0.3; lat += VIEW.label) ctx.fillText(`${lat}°N`, 4, Y(lat) - fs * 0.5);
  // cities with collision
  ctx.direction = 'rtl'; ctx.textBaseline = 'middle';
  const boxes = [], maxP = viewKey === 'west' ? 5 : cssW < 500 ? 2 : cssW < 800 ? 3 : 4;
  for (const [name, lat, lon, p] of CITIES.filter(c => c[3] <= maxP && c[2] > VIEW.w && c[2] < VIEW.e && c[1] > VIEW.s && c[1] < VIEW.n).sort((a, b) => a[3] - b[3])) {
    const x = X(lon), y = Y(lat), size = p === 0 ? fs * 1.15 : p === 1 ? fs : fs * 0.86;
    ctx.font = font(p <= 1 ? 700 : 600, size);
    const w = ctx.measureText(name).width, h = size * 1.15;
    // label to the left of the dot (RTL reading), fall back to right
    let bx = null;
    for (const cand of [[x - 4 - w, y - h / 2], [x + 4, y - h / 2], [x - w / 2, y - h - 3], [x - w / 2, y + 3]]) {
      const b = [cand[0] - 1, cand[1] - 1, w + 2, h + 2];
      if (!boxes.some(o => b[0] < o[0] + o[2] && b[0] + b[2] > o[0] && b[1] < o[1] + o[3] && b[1] + b[3] > o[1]) && b[0] > 0 && b[0] + b[2] < cssW) { bx = b; break; }
    }
    if (!bx) continue;
    boxes.push(bx, [x - 3, y - 3, 6, 6]);
    ctx.beginPath(); ctx.arc(x, y, p === 0 ? 4.5 : p === 1 ? 2.8 : 2.2, 0, 7); ctx.fillStyle = p === 0 ? '#d1121b' : '#111'; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = p === 0 ? 1.6 : 1; ctx.stroke();
    ctx.textAlign = 'left'; ctx.lineJoin = 'round';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.strokeText(name, bx[0] + 1, bx[1] + 1 + h / 2);
    ctx.fillStyle = '#0b1218'; ctx.fillText(name, bx[0] + 1, bx[1] + 1 + h / 2);
  }
  // max marker
  if (mx && mx.maxAt && mx.maxV >= 0.1) {
    const x = X(mx.maxAt[0]), y = Y(mx.maxAt[1]);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x - 5, y + 5); ctx.stroke();
    ctx.font = font(700, fs * 0.85); ctx.textAlign = 'left'; ctx.direction = 'ltr';
    ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.strokeText(fmtMM(mx.maxV), x + 7, y - 7); ctx.fillStyle = '#000'; ctx.fillText(fmtMM(mx.maxV), x + 7, y - 7);
  }
  ctx.restore();
  ctx.strokeStyle = '#222'; ctx.lineWidth = 1; ctx.strokeRect(0.5, headH + 0.5, cssW - 1, mapH - 1);

  // header text
  ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#0b1218';
  const pad = fs * 0.6, room = cssW - pad * 2;
  const fit = (txt, w, size, maxW) => { let z = size; ctx.font = font(w, z); while (ctx.measureText(txt).width > maxW && z > 8) { z -= 0.5; ctx.font = font(w, z); } return ctx.measureText(txt).width; };
  const title = `الهطول التراكمي (مم) · ${model.short}`;
  const tw = fit(title, 700, fs * 1.05, room);
  ctx.fillText(title, cssW - pad, fs * 1.35);
  ctx.fillStyle = '#2f3e4a';
  if (meta) {
    const l2 = `بداية التوقع (تشغيل النموذج): ${mecca(meta.ref)} بتوقيت مكة (${zLabel(meta.ref)})`;
    fit(l2, 400, fs * 0.82, room); ctx.fillText(l2, cssW - pad, fs * 2.45);
    if (accum) {
      const st = new Date(meta.ref.getTime() + accum.startH * 3.6e6);
      const l3 = `مجموع المطر: من ${fmtShort.format(st)} إلى ${fmtShort.format(accum.end.t)} بتوقيت مكة (+${accum.startH} إلى +${accum.end.h} س)`;
      fit(l3, 400, fs * 0.82, room); ctx.fillText(l3, cssW - pad, fs * 3.45);
    }
  }
  if (mx && mx.maxV >= 0.1) {
    const mt = `أعلى قيمة: ${fmtMM(mx.maxV)} مم`;
    ctx.font = font(600, fs * 0.82);
    if (ctx.measureText(mt).width + tw + fs * 1.5 < room) { ctx.textAlign = 'left'; ctx.fillStyle = '#2f3e4a'; ctx.fillText(mt, pad, fs * 1.35); }
  }

  // legend
  const ly = headH + mapH, n = LEVELS.length, lp = fs * 0.8, tri = fs * 0.9;
  const bw = (cssW - lp * 2 - tri) / n, bh = fs * 1.05, top = ly + fs * 0.7;
  // left-to-right increasing (standard scale), drawn LTR
  for (let i = 0; i < n; i++) { ctx.fillStyle = COLORS[i]; ctx.fillRect(lp + i * bw, top, bw + 0.5, bh); }
  ctx.beginPath(); ctx.moveTo(lp + n * bw, top); ctx.lineTo(lp + n * bw + tri, top + bh / 2); ctx.lineTo(lp + n * bw, top + bh); ctx.closePath(); ctx.fillStyle = COLORS[n - 1]; ctx.fill();
  ctx.strokeStyle = '#333'; ctx.lineWidth = 0.7; ctx.strokeRect(lp, top, n * bw, bh);
  ctx.direction = 'ltr'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#222';
  ctx.font = font(400, Math.max(9, fs * 0.66));
  const every = bw < fs * 1.5 ? 2 : 1;
  for (let i = 0; i < n; i++) if (i % every === 0 || i === n - 1) ctx.fillText(String(LEVELS[i]), lp + i * bw, top + bh + 3);
  ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.font = font(400, fs * 0.72); ctx.fillStyle = '#4a5a68';
  ctx.fillText('مم · المصدر: Open-Meteo (بيانات النموذج المفتوحة)', cssW / 2, top + bh + fs * 1.35);
  if (!accum && meta == null) { ctx.textAlign = 'center'; ctx.font = font(600, fs); ctx.fillStyle = '#333'; ctx.fillText('جارٍ تحميل بيانات النموذج…', cssW / 2, headH + mapH / 2); }
}

// ---------- focus panel: Jeddah, Makkah, Taif from every model ----------
const FOCUS = [['جدة', 21.49, 39.19], ['مكة المكرمة', 21.42, 39.83], ['الطائف', 21.27, 40.42]];
const pointCache = new Map();
async function pointSeries(m) {
  const c = pointCache.get(m.api);
  if (c && Date.now() - c.at < 30 * 60e3) return c.data;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${FOCUS.map(f => f[1]).join(',')}&longitude=${FOCUS.map(f => f[2]).join(',')}&hourly=precipitation&models=${m.api}&timezone=GMT&past_days=2&forecast_days=16`;
  let r = await fetch(url).catch(() => null);
  if (!r || !r.ok) { await new Promise(ok => setTimeout(ok, 2000)); r = await fetch(url); }
  if (!r.ok) throw new Error(String(r.status));
  let j = await r.json(); if (!Array.isArray(j)) j = [j];
  const data = j.map(loc => ({ t: loc.hourly.time.map(x => Date.parse(x + 'Z')), p: loc.hourly.precipitation }));
  pointCache.set(m.api, { at: Date.now(), data });
  return data;
}
const meaning = v => v < 0.1 ? 'لا مطر متوقع' : v < 1 ? 'رذاذ أو مطر خفيف جداً' : v < 5 ? 'مطر خفيف' : v < 15 ? 'مطر متوسط، وقد تتجمع المياه في بعض الشوارع' : v < 30 ? 'مطر غزير، وتجمعات مياه محتملة' : v < 50 ? 'مطر غزير جداً، وقد تجري السيول' : 'مطر شديد الغزارة، واحتمال سيول';
let focusToken = 0;
async function updateFocus() {
  const my = ++focusToken, box = $('focus');
  if (!meta || !steps[sel.end]) return;
  const startH = sel.hours ? Math.max(0, steps[sel.end].h - sel.hours) : 0;
  const t0 = meta.ref.getTime() + startH * 3.6e6, t1 = steps[sel.end].t.getTime();
  $('ftitle').textContent = `مجموع المطر المتوقع من ${fmtShort.format(new Date(t0))} إلى ${fmtShort.format(new Date(t1))} بتوقيت مكة`;
  const body = $('fbody');
  body.innerHTML = MODELS.map(m => `<tr data-m="${m.id}"${m.id === model.id ? ' class="cur"' : ''}><th scope="row">${m.ar}</th>${FOCUS.map(() => '<td>…</td>').join('')}</tr>`).join('');
  const results = await Promise.all(MODELS.map(async m => {
    try {
      const d = await pointSeries(m);
      return d.map(loc => {
        let sum = 0, any = false, gap = false;
        for (let i = 0; i < loc.t.length; i++) if (loc.t[i] > t0 && loc.t[i] <= t1) { const v = loc.p[i]; if (v == null) gap = true; else { sum += v; any = true; } }
        return any && !gap ? sum : null;
      });
    } catch { return null; }
  }));
  if (my !== focusToken) return;
  MODELS.forEach((m, i) => {
    const tr = body.querySelector(`[data-m="${m.id}"]`), r = results[i];
    tr.querySelectorAll('td').forEach((td, k) => {
      const v = r ? r[k] : null;
      if (v == null) { td.textContent = r ? 'خارج المدى' : 'غير متاح'; td.className = 'na'; td.style.background = ''; td.style.color = ''; return; }
      td.textContent = v < 0.1 ? '0' : fmtMM(v);
      const b = binOf(v); td.className = '';
      td.style.background = b < 0 ? '' : COLORS[b]; td.style.color = b < 0 ? '' : (b >= 5 && (b < 9 || b > 13)) ? '#fff' : '#10202c';
    });
  });
  const lines = FOCUS.map((f, k) => {
    const vals = results.map(r => r && r[k]).filter(v => v != null).sort((a, b) => a - b);
    if (!vals.length) return '';
    const med = vals[Math.floor(vals.length / 2)], wet = vals.filter(v => v >= 5).length;
    return `<li><b>${f[0]}:</b> أغلب النماذج تتوقع ${meaning(med)} (نحو ${fmtMM(med)} مم)، و${wet} من ${vals.length} نماذج تتوقع 5 مم أو أكثر.</li>`;
  }).join('');
  $('fsum').innerHTML = lines;
}

// ---------- events ----------
function fillSlider() {
  const r = $('step');
  r.max = String(steps.length - 1);
  // default end: +72 h or the last step
  let idx = steps.findIndex(s => s.h >= 72); if (idx < 0) idx = steps.length - 1;
  sel.end = idx; r.value = String(idx);
}

async function start() {
  status('جارٍ قراءة أحدث تشغيل للنموذج…', 0.02);
  store.clear(); accum = null; meta = null; draw();
  try { setupGrid(); await loadMeta(); if (model.native) await prepareNative(); }
  catch (e) { status(`تعذر الوصول إلى بيانات ${model.short}: ${e.message}`, 0); return; }
  fillSlider(); compute();
}

let tm = 0;
const onStep = () => { sel.end = +$('step').value; updateWhen(); clearTimeout(tm); tm = setTimeout(compute, 250); };
$('step').addEventListener('input', onStep);
$('prev').addEventListener('click', () => { const r = $('step'); r.value = String(Math.max(0, +r.value - 1)); onStep(); });
$('next').addEventListener('click', () => { const r = $('step'); r.value = String(Math.min(+r.max, +r.value + 1)); onStep(); });
$('mode').addEventListener('change', () => { sel.hours = +$('mode').value; compute(); });
$('model').addEventListener('change', () => { model = MODELS.find(m => m.id === $('model').value); try { localStorage.setItem('model', model.id); } catch {} start(); });
$('reload').addEventListener('click', start);
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
function setView(k) {
  viewKey = k; VIEW = VIEWS[k]; KX = Math.cos((VIEW.s + VIEW.n) / 2 * Math.PI / 180);
  try { localStorage.setItem('view', k); } catch {}
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === k)));
  layout(); draw();
}
setView(viewKey);
canvas.addEventListener('click', ev => {
  const r = canvas.getBoundingClientRect(), x = (ev.clientX - r.left) * L.cssW / r.width, y = (ev.clientY - r.top) * L.cssH / r.height;
  if (y < L.headH || y > L.headH + L.mapH) return;
  const lon = VIEW.w + x / L.mapW * (VIEW.e - VIEW.w), lat = VIEW.n - (y - L.headH) / L.mapH * (VIEW.n - VIEW.s);
  const v = valueAt(lon, lat), nc = nearestCity(lon, lat);
  const where = nc.km < 40 ? `قرب ${nc.c[0]}` : `على بعد نحو ${Math.round(nc.km / 10) * 10} كم من ${nc.c[0]}`;
  $('probe').textContent = isNaN(v) ? 'لا توجد بيانات لهذه النقطة بعد.' : `${v < 0.1 ? 'أقل من 0.1' : fmtMM(v)} مم ${where} (${lat.toFixed(2)}° ش، ${lon.toFixed(2)}° ق)`;
});
$('save').addEventListener('click', async () => {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
  if (!blob) return;
  const end = accum?.end?.h ?? 0;
  const name = `precip_${model.id}_${meta ? meta.ref.toISOString().slice(0, 13).replace(/[-T]/g, '') : ''}_+${end}h.png`;
  const file = new File([blob], name, { type: 'image/png' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'خريطة الهطول التراكمي' }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
});
new ResizeObserver(() => { layout(); draw(); }).observe(canvas.parentElement);

// ---------- boot ----------
$('model').innerHTML = MODELS.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
try { const saved = localStorage.getItem('model'); if (saved && MODELS.some(m => m.id === saved)) { $('model').value = saved; model = MODELS.find(m => m.id === saved); } } catch {}
layout();
document.fonts.load('700 16px "IBM Plex Sans Arabic"').catch(() => {}).finally(() => draw());
fetch('geo.json').then(r => r.json()).then(g => { geo = g; draw(); });
start();
