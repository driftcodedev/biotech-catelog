/* Slab Show Scanner - Brett's card-show app (2026-11-09; the design approved on the prototype 2026-11-06..09).
   Brett: "I walk into a vendor show. I approach the first table, I press a video record button ... the bardcodes of the
   graded slabs are read ... The cards scanned in that film have their records categorized as table 1 ... I ask vendor if he
   would be willing to sell it for me at 14% under, he says no, I will do only 13%, Then I record the 13% number ... After
   visiting all tables ... I see a summary of which cards to buy and at which table I can find them."
   2026-11-09: "make the % field typable like the price field"; "remove and replace the recent card sale with the review
   button"; "add a min sales last mo variable to the show mobile tab" (default 5); "add a record purchases button so that
   they are sent to history tab on website"; a home-screen web app, everything now, the sample show kept.

   Data: data.bin next to this page (graded_site.py app_doc, the website's key = PBKDF2 of the site password, entered here
   once and kept on this phone). The money math is the website's Recording page's: Card Ladder's standard price, the
   Forecast's odds tables at the hold, the market's level and the line's reading today, eBay's fee 13.25% with the 6.5% buyer tax, the shipping in the price.
   Scanning: the camera's frames read with zxing (zxing/reader.js + .wasm). A PSA slab is looked up with PSA's own API (the
   token Brett pastes on the Show tab, kept on this phone only; 100 a day); its spec leads to the catalog card. A CGC slab
   is found by name until the Card Hedge step. Record Purchases sends a 'gplan' to the collector, as the website's button.
   The scanner upgrade (2026-11-09; Brett: depth, angles, glare, glass cases, "the barcodes are just automatically picked
   up during the recording"): the camera at the most it gives (4K where it can), every frame read at full size in a worker
   (scan-worker.js), the main or the 3x telephoto lens, boxes on what was read, the screen kept awake; a video
   from the Camera app read frame by frame; Test mode (nothing saved, looked up or sent; every code with its detail in
   camera dots per bar). g13 (2026-11-10, the last build of the scanner, after Brett's seven test files): the barcodes
   are FOUND in the frame first, whichever way round they lie, and each is read from its own lines by two readers
   (finder.js); a number counts once the reading is sure (see "WHEN A NUMBER COUNTS"). Every real slab
   read goes to the collector ('scan') and on into card-data's data/scans/scans.csv as its PSA / CGC cert link.
   THE NATIVE APP (g15, 2026-11-11; Brett: "I intend to use the native app rather than the browser app ... make the native
   app look identical to the browser app, but with a few exceptions. Keep the testing part for the barcode scanner"): the
   iPhone app "Slab Scanner" shows THIS page in a web view, so it is the same app; where it finds itself inside (NATIVE)
   it differs in three places only - a recording is filmed and read by the phone's own camera and readers (the shutter,
   focus and lamp the browser cannot reach, Apple's reader and this page's finder + zxing on every frame) and each slab
   it counts comes back to addScan (sscNativeIn); Test mode opens the native app's own test screen; and on a slab's sheet
   "Review: is it the right card?" gives way to the website's own blue Review button, which opens the website's Review
   of that card and grade (Brett: "remove that part and replace it with the review button that we have on the site"),
   with "Yes, this card / No - find it" and "Wrong card? Find the right one" kept as small buttons beside it.
   THE ANDROID APP (2026-12-16, a9): the same, for the Pixel - its ScanActivity shows this page and answers the same
   messages (NATIVE below); a recording is filmed by the main camera's full sensor and read by this page's own finder +
   zxing inside the app, the shutter chosen from the light and the size of the codes. */
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
// AN EBAY LISTING BY ITS NUMBER, AS IT WAS (2026-12-19). A plain ebay.com/itm/<number> link to a listing that has ended is sent
// on by eBay to its page for the PRODUCT, which shows whatever copy is for sale today - Brett followed the $850 sale of a PSA 10
// Alakazam EX and landed on a PSA 7 at $36: "the eBay link is incorrect". With these two words eBay shows the listing itself
// (checked on that sale: item 117479214726, the PSA 10, US $850.00 or Best Offer). A listing still up is shown as ever.
const ebayItem = id => 'https://www.ebay.com/itm/' + encodeURIComponent(String(id)) + '?nordt=true&orig_cvip=true';
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
// inside the iPhone app - or the Android app (its ScanActivity hands the page the object SscAndroid: the same messages, as one line of JSON)
const NATIVE = (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.sscNative) ||
  (window.SscAndroid && typeof window.SscAndroid.post === 'function' ? {postMessage: o => window.SscAndroid.post(JSON.stringify(o))} : null);
function nativePost(o) { try { NATIVE.postMessage(o); } catch (e) {} }
// the Android app's build number (its SscAndroid.version() says "a12 build 19"); 0 anywhere else. From build 19 the app opens
// straight into this page and knows {cmd: 'tools'} - its first screen (update, tests, the scanner's data).
const ANDROID_BUILD = (() => { try { const m = /build (\d+)/.exec(window.SscAndroid && window.SscAndroid.version ? String(window.SscAndroid.version()) : ''); return m ? +m[1] : 0; } catch (e) { return 0; } })();
const FEE = 0.1325 * 1.065;                 // eBay's final value fee with the buyer tax on it (the website's 14.11%)
const FC_RHO = 0.7, FC_P_CAP = 0.85;        // the website's basket: the market's share of a slab's swings (0.7 since 2026-12-21, g92, as the website's FCG_RHO: at 0.5 a plan's low end
                                            // held in too few of History's months; card-data research E169 / E170); no chance above 85% (95% until the model of 2026-11-23)
const capOf = fc => (fc && fc.cap) || FC_P_CAP;
const KEY_STORE = 'ssc-key', STATE_STORE = 'ssc-state-1';
const SCANQ = 'ssc-scan-q', SCANN = 'ssc-scan-n';   // cert links waiting for the collector / sent so far (scans.csv)
const READS_STORE = 'ssc-reads', SHOW_N = 'ssc-show-n', SYNC_STORE = 'ssc-sync', GSET_DAY = 'ssc-gset-day';   // the reads of the scans; shows recorded; Sync from website; the plan sent today (2026-11-14)
const DEFAULTS = {ebay: 'off', show: 'Saturday Card Show', capital: 10000, hold: 3, under: 10, ship: 5.2, bar: 55, slabs: 10, minSales: 3, minSales12: 48, minRoi: 15, recent: 5, rmed: false, ridx: false, cut: 2, gate: true, order: 'money', lens: 'main', kmode: 'min', kinds: 0, rng: 90};   // order: Buy first (money | chance); rng: Show's Range, % (2026-12-10; off the phone from g46, back as a typed box since g48); slabs: Slabs to buy (2026-12-21: it took the place of share - At most per slab, % - and minNet)
// How the model did (History, g48; until then a card on Buys, 2026-12-10): the months, the replay, the month opened
const HMD_N = 'ssc-hmd-n';
const HMD = {n: Math.max(1, +LS.get(HMD_N, 12) || 12), doc: null, st: 'idle', err: '', key: '', res: null, busy: false, bad: '', mo: '', all: false, ask: '', ix: null, askN: '', runs: {}, fam: '', cbusy: false};   // ask, askN: Your Ask Is Under, switched on History itself (g80); runs: a run each
// HISTORY (g48): its two fold-down sections, open or not
const HIST_OPEN = 'ssc-hist-open', HIST = Object.assign({rec: true, mod: false}, LS.get(HIST_OPEN, {}) || {});
if (!HIST.sub || typeof HIST.sub !== 'object') HIST.sub = {};   // the records' own lines (To buy, Bought), open or not: {'<record>:buy': 1} (g49)

/* ---------------- small helpers ---------------- */
function money(v) { if (v == null || !isFinite(v)) return '-'; const a = Math.abs(v); const s = a >= 100 ? Math.round(a).toLocaleString('en-US') : a.toFixed(2); return (v < 0 ? '-$' : '$') + s; }
const signed = v => v == null ? '-' : (v >= 0 ? '+' : '-') + money(Math.abs(v));
const pctS = (x, nd) => x == null || !isFinite(x) ? '-' : (Math.round(x * 100 * Math.pow(10, nd || 0)) / Math.pow(10, nd || 0)).toFixed(nd || 0) + '%';
const r2 = v => v == null ? null : Math.round(v * 100) / 100;
const cents = v => (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});   // sums shown line by line: to the cent
function ord(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
function hhmm(ms) { const d = new Date(ms); const h = d.getHours(), m = d.getMinutes(); return ((h + 11) % 12 + 1) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' am' : ' pm'); }
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function numNorm(s) {                        // card numbers: "085" = "85", "SWSH050" = "swsh50", "215/203" = "215"
  const v = String(s || '').toLowerCase().split('/')[0].replace(/[^a-z0-9]/g, '');
  const m = /^([a-z]*)0*(\d+)([a-z]*)$/.exec(v);
  return m ? m[1] + m[2] + m[3] : v;
}
function gkLabel(gk) {
  if (!gk) return 'grade ?';
  const [g, k] = gk.split('|'), G = g.toUpperCase();
  if (k === 'g10pristine') return G + ' 10 Pristine';
  if (k === 'g10perfect') return G + ' 10 Perfect';
  return G + ' ' + k.slice(1).replace('_', '.');
}
const gkShort = gk => !gk ? '?' : gk.endsWith('pristine') ? '10P' : gk.endsWith('perfect') ? '10★' : gk.split('|')[1].slice(1).replace('_', '.');
// EACH WORD WITH A CAPITAL (g51; Brett, as on Show: "I really don't like when the first letter of each word is not capital where it
// makes sense"): the short lines of a card's page. Small words stay small, eBay stays eBay; whole sentences are left as they are.
const CAP_SMALL = new Set(['a', 'an', 'in', 'of', 'to', 'for', 'by', 'the', 'or', 'and', 'at', 'on', 'from', 'mo']);
const capW = s => String(s).replace(/(^|[^A-Za-z0-9’'$.])([a-z][A-Za-z’']*)/g, (m, b, w, i) => w === 'eBay' || (i > 0 && CAP_SMALL.has(w)) ? m : b + w[0].toUpperCase() + w.slice(1));
const titleCase = s => String(s || '').toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
// numbers typed in Show's boxes are kept as typed ("10,000") and read as numbers where used
// the four stepped-or-typed boxes of Show: their limits [low, high, decimals], how they read, how a typed number is kept
const SET_LIM = {rng: [55, 95, 0], under: [0, 60, 1], bar: [5, 85, 1], slabs: [1, 999, 0], minSales: [0, 999, 0], minSales12: [0, 9999, 0], minRoi: [0, 500, 1], recent: [1, 5, 0]};   // the bar stops at the chance's cap (85%); minRoi (%): the minimum per slab, 0 = none; slabs: Slabs to buy
const setClamp = (k, n) => { const L = SET_LIM[k], f = Math.pow(10, L[2]); return Math.max(L[0], Math.min(L[1], Math.round(n * f) / f)); };
const setTxt = k => { const v = +S.settings[k] || 0; return k === 'minSales' || k === 'minSales12' || k === 'slabs' || k === 'recent' ? String(Math.round(v)) : (k === 'under' ? v.toFixed(1) : String(Math.round(v * 10) / 10)) + '%'; };
const numSet = k => { const n = parseFloat(String(S.settings[k]).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; };
let TOAST_T = 0;
function toast(msg) { const el = $('toast'); el.innerHTML = '<div class="toast">' + esc(msg) + '</div>'; clearTimeout(TOAST_T); TOAST_T = setTimeout(() => { el.innerHTML = ''; }, Math.min(9000, Math.max(3200, 55 * String(msg).length))); }   // (a long line stays long enough to read)

/* ---------------- the sample show (Brett: "lets keep the sample data so i have something to see") ----------------
   PRICED BY TODAY'S CARD DATA (g51, 2026-12-23; Brett: "please adjust the sample show accordingly. It's outdated"): the vendors,
   the tables and what you asked are made up, the cards are not. With the card data on the phone each sample slab is its real card
   and grade (sl.cid, sl.gk: demoFit), so its page is a real slab's page - picture, prices, line, Will It Sell, price check -
   and moves with the data; and a few slabs your own settings would buy that day are put among them (demoBuys), so Buys always
   has something to show. Before the app is unlocked the invented prices below stand in (x.inv). Never sent, never recorded. */
const SRC = [
  ['Umbreon VMAX', 'Evolving Skies', '215', 'PSA', '10', 1450], ['Umbreon VMAX', 'Evolving Skies', '215', 'PSA', '9', 720],
  ['Charizard ex', 'Obsidian Flames', '223', 'PSA', '10', 210], ['Pikachu with Grey Felt Hat', 'SVP Black Star', '085', 'PSA', '10', 640],
  ['Rayquaza VMAX', 'Evolving Skies', '218', 'PSA', '10', 890], ['Giratina V', 'Lost Origin', '186', 'PSA', '10', 520],
  ['Lugia V', 'Silver Tempest', '186', 'PSA', '10', 330], ['Charizard', 'Base Set Unlimited', '4', 'PSA', '7', 760],
  ['Blastoise', 'Base Set Unlimited', '2', 'PSA', '8', 340], ['Mew ex', '151', '205', 'PSA', '10', 160],
  ['Charizard ex', '151', '199', 'PSA', '10', 380], ['Gengar VMAX', 'Fusion Strike', '271', 'CGC', '10P', 610],
  ['Espeon VMAX', 'Evolving Skies', '270', 'PSA', '10', 330], ['Sylveon VMAX', 'Evolving Skies', '212', 'CGC', '9.5', 180],
  ['Shining Tyranitar', 'Neo Destiny', '113', 'PSA', '8', 1900], ['Lugia', 'Neo Genesis 1st Edition', '9', 'PSA', '7', 1450],
  ['Iono', 'Paldea Evolved', '269', 'PSA', '10', 95], ['Pikachu VMAX', 'Vivid Voltage', '188', 'PSA', '10', 420],
  ['Mewtwo', 'Base Set Unlimited', '10', 'PSA', '9', 160], ['Leafeon VMAX', 'Evolving Skies', '205', 'CGC', '9.5', 210],
  ['Glaceon VMAX', 'Evolving Skies', '209', 'PSA', '10', 480], ['Dragonite V', 'Evolving Skies', '192', 'PSA', '10', 190],
  ['Gardevoir ex', 'Scarlet & Violet', '245', 'PSA', '10', 70], ['Venusaur', 'Base Set Unlimited', '15', 'PSA', '8', 260],
  ['Snorlax', 'Jungle 1st Edition', '11', 'CGC', '9', 140], ['Magikarp', 'Paldea Evolved', '203', 'PSA', '10', 110],
  ['Mewtwo VSTAR', 'Crown Zenith', 'GG44', 'PSA', '10', 85], ['Rayquaza Gold Star', 'EX Deoxys', '107', 'PSA', '6', 1300],
  ['Tyranitar V', 'Battle Styles', '155', 'PSA', '10', 120], ['Zapdos', 'Base Set Unlimited', '16', 'CGC', '8.5', 95],
  ['Alakazam', 'Base Set Unlimited', '1', 'PSA', '9', 260], ['Gyarados', 'Base Set Unlimited', '6', 'PSA', '8', 120],
  ['Ninetales', 'Base Set Unlimited', '12', 'PSA', '9', 230], ['Moltres & Zapdos & Articuno GX', 'Hidden Fates', '44', 'PSA', '10', 260]
];
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const POOL = SRC.map((p, i) => {
  const r = mulberry(4242 + i * 131);
  const std = Math.round(p[5] * (0.92 + r() * 0.16) * 100) / 100, pct = Math.round(4 + r() * 94);
  const mu3 = -0.05 + 0.15 * Math.exp(-Math.pow((pct - 72) / 30, 2)), sd3 = 0.17 + r() * 0.12, cheap = std < 300;
  const n30 = Math.max(3, Math.round((cheap ? 9 : 3) + r() * (cheap ? 30 : 12))), sold = Math.max(1, Math.round(n30 * (0.8 + r() * 0.5)));
  const conf = 2 + Math.floor(r() * 4), clv = Math.round(std * (conf >= 4 ? 0.95 + r() * 0.12 : 0.78 + r() * 0.55));
  const pc = Math.round(std * (0.86 + r() * 0.26) * 100) / 100, soldPC = Math.max(0, Math.round(sold * (0.25 + r() * 0.6)));
  const grade = p[4] === '10P' ? '10' : p[4];
  const kind = /Base Set|Neo|Jungle/.test(p[1]) ? 'Vintage' : /^EX /.test(p[1]) ? 'Classic / Mid Era' : 'Passes the Rules';
  return {i, kind, name: p[0], set: p[1], num: p[2], grader: p[3], grade, pristine: p[4] === '10P', std, pct, mu3, sd3, n30, sold, conf, clv, pc, soldPC, match: r() < 0.86 ? 'ok' : 'review'};
});
function erf(x) { const s = x < 0 ? -1 : 1; x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return s * y; }
const phi = x => 0.5 * (1 + erf(x / Math.SQRT2));
// an invented slab's odds at a hold: the middle move, its spread, the chance at a price d under what it sells for
function demoOdds(c, h) { const mu = c.mu3 * h / 3, sd = c.sd3 * Math.sqrt(h / 3); return {mu, sd, chance: d => { const be = (1 - d) / (1 - FEE) - 1; return h === 0 ? (be < -1e-9 ? 1 : 0) : Math.min(FC_P_CAP, Math.max(0.02, 1 - phi((be - mu) / sd))); }}; }
function demoCert(c, r) { const n = c.grader === 'PSA' ? 8 : 10; let s = ''; for (let k = 0; k < n; k++) s += Math.floor(r() * 10); return s[0] === '0' ? '7' + s.slice(1) : s; }

/* ---------------- state ---------------- */
function baseState() { return {settings: Object.assign({}, DEFAULTS), tables: [], slabs: {}, seq: 1, marks: {}}; }
const DEMO_V = 3;                                           // raised when the sample show changes: a phone's old one is made again (3: g61, the rule since g59)
function demoState(real) {                                 // real: the card data is on the phone
  const s = baseState(), r = mulberry(99), now = Date.now(); s.demoV = real ? DEMO_V : 0;
  const plan = [
    {vendor: 'Red Dragon Cards', ago: 95, cards: [[0, 'asked', 13], [3, 'new'], [9, 'new'], [12, 'agreed', 15], [16, 'new'], [21, 'new'], [25, 'declined', 8], [30, 'new'], [33, 'new']]},
    {vendor: 'Booth 214', ago: 52, cards: [[2, 'new'], [4, 'asked', 12], [7, 'new'], [10, 'new'], [18, 'new'], [22, 'new'], [27, 'new']]},
    {vendor: 'Slab King', ago: 18, cards: [[1, 'new'], [5, 'new'], [6, 'bought', 16], [8, 'new'], [11, 'new'], [13, 'new'], [14, 'asked', 11], [17, 'new'], [19, 'new'], [23, 'new'], [31, 'new']]}
  ];
  plan.forEach((t, ti) => {
    const id = 'd' + (ti + 1);
    s.tables.push({id, n: ti + 1, vendor: t.vendor, at: now - t.ago * 60000});
    t.cards.forEach((c, k) => {
      const sid = 's' + (s.seq++);
      s.slabs[sid] = {id: sid, demo: true, c: c[0], t: id, cert: demoCert(POOL[c[0]], r), mode: 'pct', vd: c[2] != null ? c[2] : null, vp: null, st: c[1], at: now - t.ago * 60000 + k * 1500};
      if (real) Object.assign(s.slabs[sid], demoFit(c[0]));
    });
  });
  if (real) demoBuys(new Set(Object.values(s.slabs).map(sl => sl.cid))).forEach((b, k) => {
    const T = s.tables[k % s.tables.length], sid = 's' + (s.seq++), g = b.gk.split('|')[0];
    s.slabs[sid] = {id: sid, demo: true, cid: b.cid, gk: b.gk, grader: g, t: T.id, cert: demoCert({grader: g.toUpperCase()}, r), mode: 'pct', vd: null, vp: null, st: 'new', at: T.at + 20000 + k * 1500};
  });
  return s;
}
function demoFit(i) {                                      // a sample's real card and grade -> {cid, gk, grader}, or nothing without a Card Ladder price
  const t = demoTarget({c: i}); if (!t) return {};
  const g = q => D.gk[q[1]], ok = q => (g(q) === t.gk ? 1e9 : 0) + (g(q).startsWith(t.gk.split('|')[0] + '|') ? 1e6 : 0) + (q[7] || 0);   // its own grade; else the best sold one, the same grader's first
  const row = D.rows.filter(q => q[0] === t.cid && q[2] != null).sort((a, b) => ok(b) - ok(a))[0];
  return row ? {cid: t.cid, gk: g(row), grader: g(row).split('|')[0]} : {};
}
function demoBuys(had) {                                   // up to five slabs your settings would buy now, the best sold first, one a card
  cardsBuild();
  const per = numSet('capital') * Math.min(1, 2 / slabsN()), L = [];
  for (const o of CARDS.list) { if (had.has(o.cid)) continue;
    const g = o.gs.filter(q => q.ok && q.pay <= per).map(q => ({cid: o.cid, gk: q.gk, n: (IDX.row.get(o.cid + '|' + q.gk) || [])[7] || 0})).sort((a, b) => b.n - a.n)[0]; if (g) L.push(g); }
  return L.sort((a, b) => b.n - a.n || a.cid - b.cid).slice(0, 5);
}
// the sample slabs on Tables made again from the card data (when they are still the old, invented ones); your own tables stay
function demoFresh() {
  if (!D || !IDX || UI.rec || VREAD.on || (S.demoV || 0) >= DEMO_V || !slabsArr().some(sl => sl.demo)) return;
  try { demoLoad(); } catch (e) { /* the sample must never keep the app from its card data */ }
  if (UI.sheet && !S.slabs[UI.sheet] && !/^rec:/.test(UI.sheet)) UI.sheet = null;
}
function demoLoad() {
  const d = demoState(!!(D && IDX)), isD = t => /^d\d+$/.test(t.id), mine = S.tables.filter(t => !isD(t));
  if (!S.tables.some(isD) || mine.some(t => t.n <= d.tables.length)) mine.forEach(t => { t.n += d.tables.length; });   // your own tables after the sample's three
  Object.values(S.slabs).filter(x => !x.demo).forEach(x => { d.slabs[x.id] = x; });
  RW.delete('demo'); LS.del(REC_DEMO);
  S.tables = d.tables.concat(mine); S.slabs = d.slabs; S.seq = Math.max(d.seq, S.seq || 1); S.demoV = d.demoV; save();
}
const FRESH = !LS.get(STATE_STORE, null);                 // a phone that has never kept anything
let S = LS.get(STATE_STORE, null) || demoState();
S.settings = Object.assign({}, DEFAULTS, S.settings || {});
for (const k of ['beep', 'lookup']) delete S.settings[k];   // switches Show no longer has (g47)
// THE CHANCE BAR STARTS AT 55% (2026-12-19, Brett: "i want it defaulted to 55 as the built in starting on mobile app and website"; the
// research behind it: card-data research E152). A phone keeps its settings, so the new start is put in once; yours to change after.
if (!LS.get('ssc-bar55', 0)) {
  S.settings.bar = 55;
  const sy = LS.get(SYNC_STORE, null); if (sy && sy.prev && 'bar' in sy.prev) { sy.prev.bar = 55; LS.set(SYNC_STORE, sy); }   // (a Sync from website in force today goes back to 55 at midnight, not to the old 50)
  LS.set('ssc-bar55', 1); LS.set(STATE_STORE, S);
}
// THE KINDS START BY MINIMUMS, 55% AND 15% (2026-12-20, Brett: "By default, we will have the one at 55 and the other at 15%"): a
// phone keeps its settings, so the new minimum ROI is put in once; yours to change after (Show > Kinds).
if (!LS.get('ssc-kinds1', 0)) {
  S.settings.minRoi = 15; S.settings.kmode = 'min';
  const sy = LS.get(SYNC_STORE, null); if (sy && sy.prev && 'minRoi' in sy.prev) { sy.prev.minRoi = 15; LS.set(SYNC_STORE, sy); }
  LS.set('ssc-kinds1', 1); LS.set(STATE_STORE, S);
}
// ONE WAY TO PICK THE KINDS, AND A MINIMUM ROI ON SHOW (2026-12-24, g59; Brett: "For the kinds I say we just have a hand pick. Then
// in the shows tab we can have min roi option"). settings.rule = 2 marks the rule in force from here on (KINDS AND THE MINIMUM
// ROI, at kHand); a show recorded before carries no mark and is still judged the way it was that day. Put in once: a phone
// that picked its kinds by hand had no minimum ROI in force, so it starts at 0% (a predicted loss is not a buy); one that
// picked them by minimums keeps its minimum ROI, and its kinds are ticked from those minimums once the odds are loaded
// (kpend = [min chance, min ROI]); a new phone starts with the kinds 55% / 15% pick and a minimum ROI of 0%.
if (!LS.get('ssc-rule2', 0)) {
  const s = S.settings, zero = () => { s.minRoi = 0; const sy = LS.get(SYNC_STORE, null); if (sy && sy.prev && 'minRoi' in sy.prev) { sy.prev.minRoi = 0; LS.set(SYNC_STORE, sy); } };
  if (s.kmode === 'hand') zero(); else { s.kpend = [+s.bar || 0, +s.minRoi || 0]; if (FRESH) zero(); }
  s.kmode = 'hand'; s.rule = 2; LS.set('ssc-rule2', 1); LS.set(STATE_STORE, S);
}
if (S.settings.rule !== 2) { S.settings.rule = 2; LS.set(STATE_STORE, S); }
// WILL IT SELL? (2026-12-19, Brett: "for the mobile app and website, lets set the default min sales per year to 48 ..... and for the
// min sales for last month.... please choose whatever default you htink is best"): Min sales a year (Card Ladder) is new at 48; Min
// sales last mo went from 5 to 3 (with 48+ a year, last month's count hardly mattered - card-data research E153). A phone keeps its
// settings, so a minimum still at the old 5 is put to 3 once; a number you chose stays.
if (!LS.get('ssc-ms1219', 0)) {
  if (+S.settings.minSales === 5) S.settings.minSales = 3;
  const sy = LS.get(SYNC_STORE, null); if (sy && sy.prev && +sy.prev.minSales === 5) { sy.prev.minSales = 3; LS.set(SYNC_STORE, sy); }
  LS.set('ssc-ms1219', 1); LS.set(STATE_STORE, S);
}
// Range is back on Show (2026-12-23): it starts at 90% once, whatever a phone kept from the old Range covers button
if (!LS.get('ssc-rng1223', 0)) { S.settings.rng = DEFAULTS.rng; LS.set('ssc-rng1223', 1); LS.set(STATE_STORE, S); }
// YOUR ASK STARTS AT 10% (2026-12-22, g41; Brett, back from a show: "vendors are unlikely to sell at 14.1% under. The most generous
// of vendors will maybe sell at a maximum of 10% under ... change the mobile app and the website so that its default is 10%"): a
// phone keeps its settings, so an ask still at the old 14.1 is put to 10 once; a number you chose stays.
if (!LS.get('ssc-under10', 0)) {
  if (Math.abs(+S.settings.under - 14.1) < 0.001) S.settings.under = 10;
  const sy = LS.get(SYNC_STORE, null); if (sy && sy.prev && Math.abs(+sy.prev.under - 14.1) < 0.001) { sy.prev.under = 10; LS.set(SYNC_STORE, sy); }
  LS.set('ssc-under10', 1); LS.set(STATE_STORE, S);
}
// Show's Recent Sales to Use came on 2026-12-25 (g77): a slab bought (or given a % of its own) before then stands under the CL value and stays so
if (!LS.get('ssc-avg77', 0)) {
  for (const id in S.slabs) { const sl = S.slabs[id]; if (sl && sl.st === 'bought' && !sl.nr) { if (!sl.basis) sl.basis = 'value'; sl.nr = 1; } else if (sl && sl.vd != null && !sl.basis) sl.basis = 'value'; }
  LS.set('ssc-avg77', 1); LS.set(STATE_STORE, S);
}
S.marks = S.marks || {};
let UI = {tab: 'tables', openTable: null, sheet: null, view: 'slab', rec: false, recMini: false, recTable: null, recStart: 0,
  feed: [], feedN: 0, dup: null, draftVendor: '', sort: 'best', q: '', pickGk: null, confirmNew: false, recMsg: null, addCert: '', camErr: null,
  test: false, scanMsg: null, tpol: false, tdist: '', tnote: '', find: '',
  card: null, cardSl: null, cardAdd: null, cardPick: false, picBig: false, cq: '', cmode: 'buy', cgr: '', cgd: '', cshow: 60, ctop: 0};   // the Cards tab (g42)
// the slab whose sheet is open: one on a table, or the Cards tab's card (on no table, saved nowhere)
// - or a slab of a recorded show, opened from History (UI.sheet = 'rec:<record>:<slab>', recOn; g49)
const openSl = () => UI.card ? UI.cardSl : UI.sheet ? (recOn() || {sl: S.slabs[UI.sheet]}).sl : null;
let SAVE_T = 0;
function save() { clearTimeout(SAVE_T); SAVE_T = setTimeout(() => LS.set(STATE_STORE, S), 150); }
const slabsArr = () => Object.values(S.slabs);
const tablesSorted = () => S.tables.slice().sort((a, b) => a.n - b.n);
const tableOf = id => S.tables.find(t => t.id === id) || null;

/* ---------------- the card data (data.bin, the website's key) ---------------- */
let KEY = LS.get(KEY_STORE, null), D = null, IDX = null, DSTATE = KEY ? 'loading' : 'locked', DERR = '';
const hex2bytes = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
async function deriveKey(pw) {
  const enc = new TextEncoder(), base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('biotech-catalog-live-v1'), iterations: 600000}, base, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function decryptGz(buf, keyHex) {
  const key = await crypto.subtle.importKey('raw', hex2bytes(keyHex), 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: buf.slice(0, 12)}, key, buf.slice(12));
  return JSON.parse(await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
}
// THE PHONE'S COPY FIRST (g48, 2026-12-23; Brett: "the top takes a while to actually populate"). At the start the app asked the
// network for data.bin and waited up to 6 s for it before the copy on the phone was used - with nothing priced meanwhile.
// Now the start asks with ?c=1 (first): sw.js answers from the phone's copy when it has one (and says so: x-ssc-kept), and
// dataTick gets the newer file behind it. have: the ETag of the data here - the same file again is not read (null).
async function fetchData(first, have) {
  const res = await fetch('data.bin' + (first ? '?c=1' : ''), {cache: 'no-cache'});
  DATA.got = dataTag(res); DATA.kept = res.headers.get('x-ssc-kept') === '1';
  if (!res.ok) throw new Error('the card data is not on the site yet (HTTP ' + res.status + ')');
  if (have && DATA.got === have) return null;
  return new Uint8Array(await res.arrayBuffer());
}
const dataWait = () => DSTATE === 'loading' && !D;          // the card data is on its way: "Loading", never $0.00
/* WHAT YOUR ASK IS UNDER: THE CL VALUE, OR THE AVERAGE OF THE LAST FEW SALES (g77, 2026-12-25). Brett: "when someone goes to open up
   their card in card ladder, they'll look at the price, but they'll also be presented with the 5 most recent sales"; "in the Shows tab,
   we can have an option where I select the number of most recent sales ... By default, we will have it as 5"; an average, not a
   Hodges-Lehmann: a vendor can check it. THE CL PRICE IS NOT TOUCHED ("I hope you didn't change cl price calculations. That should have
   stayed the same with hodges ... Vendors may rely on the average of the most 5 recent sales. I am hoping the 5 is ... under priced
   relative to hodges CL price so that I may get a good deal, and then sell at cl price in the future"): it stays the Hodges-Lehmann
   middle of 30 days of sales, what a slab is expected to sell for. (g76, the same afternoon, had put the average in its place.)
   Show > Recent Sales to Use: 1 = your ask is under the CL Value, as it was; 2 to 5 = under the average of that many last sales.
   A row's 14th field (r[13]) = its last five sales, newest first: [days before the page's read, price, ...], a minus price where the
   sale's name says another grade (never counted); none older than 90 days counts. No such sale: the CL value. A record made on g76
   has its average in the row's CL price and the 30-day price in r[14]: its slabs stay under the value, as they were recorded. */
/* AVERAGE OR MEDIAN, AND THE INDEX (g84, 2026-12-26). Brett: "I can have the option to select and toggle for the median, or alternatively the
   average. Then I could also have a toggle to apply the index so that the 5 sales numbers would be transformed ... to CL values"; "the
   Shows tab basically sets it as a default for every card. But if I go into the Pokemon card itself, then I'll be given the option to
   change it for that specific card"; "we're basically trying to redefine the CL value". Show: settings.recent (how many), rmed, ridx;
   a slab's own: sl.nr, sl.soff (sales switched by hand), sl.smed, sl.sidx - none: Show's. One sale, the latest, is always the CL
   Value. r[15]: what Card Ladder's index has done to each of the five sales up to the read, x 100000 (cl_sales.fit_index: one index a
   Pokemon, read back from its own values; it leaves a sale alone for 14 days) - 0: not known, the sale stays as it sold. The index is OFF
   to start with: it speaks the vendor's numbers, it is no better a guess (card-data research E190). THE CL PRICE and the quarter taken off
   for a low CL Value (goingOf) do not change with any of it. */
const recentMed = () => !!S.settings.rmed, recentIdx = () => !!S.settings.ridx;
const RECENT_DAYS = 90, recentN = () => { const n = Math.round(+S.settings.recent); return n >= 1 && n <= 5 ? n : DEFAULTS.recent; };
const avgSales = P => P.length ? P.reduce((a, b) => a + b, 0) / P.length : null;
const midSales = (P, med) => { if (!med || !P.length) return avgSales(P); const q = P.slice().sort((a, b) => a - b), n = q.length; return (q[(n - 1) >> 1] + q[n >> 1]) / 2; };   // the average, or the median
const idxPrice = (p, k) => k > 0 && k !== 1e5 ? r2(p * k / 1e5) : p;                     // a sale moved by the index
/* SALES FAR FROM THE CL PRICE (g86, 2026-12-26). Show under Median of 5 predicted more than under the CL Value, against History: one line -
   Charizard #11 Evolutions PSA 9, CL price $176, last sales $204, $12, $12, $8, $8, 138 sold last month - stood there as +624% and lifted
   the average of the slabs still to find from 15.0% to 20.1%. Brett: "I would only like it applied to the history as well as the
   predicted net in the shows tab. I do not want it applied to the [to-]buys and the cards themselves, because I still may be able to
   purchase them at the card show for a good deal ... just so I can get a more accurate estimate and reading for the forecast". So a sale
   under a quarter of the CL price, or over 4 times it, is passed over (the next one takes its place; fewer than two left: the CL
   value) in the FORECAST ALONE: the pool behind Kinds, Slabs to Buy's Still to Find and Investing (rowRho), and History (hmdMid). A
   slab's own page, its price in your buys and what is under Last 5 Sales are as they were (calc). */
const FAR = 4, farSale = (p, std) => std > 0 && (p < std / FAR || p > std * FAR);
function recentPrice(L, n, med, F, std) {                   // -> [the average (med: the median) of the last n sales that count, how many] or null; F: the index of each, or null; std: pass over the sales far from this CL price
  const P = []; for (let i = 0; L && i < L.length && P.length < n; i += 2) if (L[i + 1] > 0 && L[i] < RECENT_DAYS && !farSale(L[i + 1], std)) P.push(F ? idxPrice(L[i + 1], F[i / 2]) : L[i + 1]);
  return P.length ? [r2(midSales(P, med)), P.length] : null;
}
const askWord = (n, med) => n > 1 ? (med ? 'Median of ' : 'Avg of ') + n : 'CL Value';
const askOn = () => askWord(recentN(), recentMed());                    // what Show's ask is under, in two or three words
const rowAvg = (r, n, med = recentMed(), ix = recentIdx(), far = 0) => { const q = n > 1 && r && r[13] && !r[14] ? recentPrice(r[13], n, med, ix ? r[15] : null, far) : null; return q && q[1] > 1 ? q : null; };    // a row's average or median of the last n sales [price, how many], or null: the value (one sale is the value)
const namesDrop = () => { for (const k in SNAMES) delete SNAMES[k]; };                     // new card data: the sale names are asked for again
function buildIdx(d) {
  const gk = d.gk, row = new Map(), spec = new Map(), list = [];
  for (const r of d.rows) row.set(r[0] + '|' + gk[r[1]], r);
  for (const [cid, c] of Object.entries(d.cards)) {
    const sp = new Set();
    if (c[3]) sp.add(String(c[3]));
    const m = /^(?:psa|matched)-(\d+)$/.exec(c[5] || ''); if (m) sp.add(m[1]);
    sp.forEach(x => { if (!spec.has(x)) spec.set(x, []); spec.get(x).push(+cid); });
    list.push({cid: +cid, hay: ' ' + norm(c[0] + ' ' + c[1] + ' ' + c[6]) + ' ', num: numNorm(c[2])});
  }
  return {row, spec, list, lines: d.fc ? d.fc.lines : []};
}
/* THE CARD DATA KEEPS ITSELF FRESH (g47, 2026-12-22; Brett: "do we need the refresh card data option? I mean, isn't this site
   automatically being updated?"). It was read once, at the app's start, so an app left open overnight kept yesterday's prices;
   Show's Refresh button is gone. dataTick (every minute while the app is on view, on coming back to it, on signal back) asks
   for a newer copy once the one here was read DATA_OLD_MS ago; the same file (its ETag) is not read again, and is asked for
   an hour later. Only while nothing is being scanned, typed or open on top - the swap redraws the screen - and quietly: with
   no signal the copy here stays and it is tried again. After a start that failed it tries every minute. */
const DATA = {at: 0, tag: '', got: '', tried: 0, busy: false, kept: false}, DATA_OLD_MS = 3 * 3600000, DATA_AGAIN_MS = 5 * 60000;
const dataTag = res => res.headers.get('etag') || res.headers.get('last-modified') || '';
const dataIdle = () => !document.hidden && !UI.rec && !VREAD.on && !UI.test && !UI.modal && !UI.sheet && !UI.card && !UI.unlock && !RV.open && !(LIVE_DRAW.down && Date.now() - LIVE_DRAW.down < 8000) &&
  !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName));
async function dataTick() {
  const now = Date.now();
  if (!KEY || DATA.busy || DSTATE === 'loading' || DSTATE === 'locked') return false;
  if (D ? now - DATA.at < DATA_OLD_MS || now - DATA.tried < DATA_AGAIN_MS : now - DATA.tried < 55000) return false;
  if (!dataIdle()) return false;
  DATA.busy = true; DATA.tried = now;
  const key = KEY;
  try {
    const buf = await fetchData(false, D ? DATA.tag : ''), tag = DATA.got, kept = DATA.kept;
    if (!buf) { if (!kept) DATA.at = Date.now() - DATA_OLD_MS + 3600000; return false; }   // the same file: again in an hour (weak signal, so the phone's own copy came back: in five minutes)
    const doc = await decryptGz(buf, key);
    let cs = null; try { const r = await fetch('certsales.bin', {cache: 'no-cache'}); if (r.ok) cs = await decryptGz(new Uint8Array(await r.arrayBuffer()), key); } catch (e) {}
    if (KEY !== key || !dataIdle()) { DATA.tried = 0; return false; }   // something was opened meanwhile: again at the next quiet minute
    namesDrop(); D = doc; IDX = buildIdx(doc); DSTATE = 'ok'; DERR = ''; DATA.at = Date.now(); DATA.tag = tag; KST.key = ''; demoFresh();
    if (cs && cs.certs) CS = cs;
    slabsArr().forEach(sl => { if (!sl.demo && (sl.look === 'wait' || (sl.look === 'manual' && sl.lookWhy === 'lock'))) sl.look = 'queued'; });
    try { readsApply(); } catch (e) {}
    const m = $('main'), top = m ? m.scrollTop : 0; if (m) m.dataset.cards = '';
    render(); if (m) m.scrollTop = top;
    return true;
  } catch (e) { return false; } finally { DATA.busy = false; }
}
async function loadData(keyHex, first) {
  DSTATE = 'loading'; DERR = ''; renderTop();
  try {
    const buf = await fetchData(first), kept = DATA.kept;
    let doc;
    try { doc = await decryptGz(buf, keyHex); } catch (e) { if (kept) return await loadData(keyHex); DSTATE = 'locked'; DERR = 'That password did not open the card data.'; KEY = null; LS.del(KEY_STORE); return false; }   // (a damaged copy on the phone: the network's)
    namesDrop(); D = doc; IDX = buildIdx(doc); DSTATE = 'ok'; KEY = keyHex; LS.set(KEY_STORE, keyHex); DATA.at = kept ? 0 : Date.now(); DATA.tag = DATA.got; KST.key = ''; demoFresh();
    if (kept) setTimeout(dataTick, 2500);    // the phone's copy is on view: now the newer one, if there is one
    loadCertSales(keyHex, first);
    setTimeout(recFlush, 3000);              // recorded shows the website has not had yet
    slabsArr().forEach(sl => { if (!sl.demo && (sl.look === 'wait' || (sl.look === 'manual' && sl.lookWhy === 'lock'))) sl.look = 'queued'; });
    scheduleScanSend(1500);                  // cert links read while locked go out now
    setTimeout(tcgFlush, 2500);              // and TCGplayer store checks made while locked
    setTimeout(() => { readsApply(); readsTick(true); if (LS.get(GSET_DAY, '') !== todayStr()) gsetSoon(true); }, 800);   // the reads of the scans; the plan for the website's Sync
    return true;
  } catch (e) { DSTATE = 'err'; DERR = String(e.message || e); DATA.tried = Date.now(); return false; } finally { render(); }
}

/* THIS EXACT SLAB'S SALES (certsales.bin, 2026-12-09; step 2 of the price checks - Brett: "do everything that you think is
   best to stop the possibility of me purchasing fraudulent listings"). The site reads the cert number off the photos of
   Card Ladder's sales (cl_certs.js), so a sale is tied to ONE slab. certsales.bin (graded_site.py, the page's key) =
   {gk: the grade keys, certs: {"p<PSA cert>" | "c<CGC cert>": [[day, price, eBay item, card id, grade index], ...]}},
   oldest first. A slab scanned here whose cert is in it shows when that very slab sold and for how much - on its sheet,
   on its row and on its cert-link row. Only sales whose photo could be read are in it (thin, dear lines first). */
let CS = null;
async function loadCertSales(keyHex, first) {
  try {
    const res = await fetch('certsales.bin' + (first ? '?c=1' : ''), {cache: 'no-cache'}); if (!res.ok) return;
    const doc = await decryptGz(new Uint8Array(await res.arrayBuffer()), keyHex);
    if (doc && doc.certs) { CS = doc; render(); }
  } catch (e) {}
}
// the slab's own sales: the site's index (certsales.bin) and, once its cert page has been read, the sales of this very
// cert in PSA's own list on that page (the read's "own": [day, price, where, eBay item])
const certSales = sl => {
  if (!sl || sl.demo || !sl.cert) return null;
  const L = ((CS && CS.certs[(sl.grader === 'cgc' ? 'c' : 'p') + sl.cert]) || []).slice(), rd = READS.map.get(sl.grader + ':' + sl.cert);
  for (const q of (rd && rd.own) || []) if (!L.some(x => (q[3] && x[2] === q[3]) || (x[0] === q[0] && Math.abs(x[1] - q[1]) <= 0.02 * q[1]))) L.push([q[0], q[1], q[3] || '', null, -1]);
  return L.length ? L.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0) : null;
};
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayShort = (d, yr) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d || ''); return m ? MON3[+m[2] - 1] + ' ' + +m[3] + (yr ? ', ' + m[1] : '') : ''; };
const soldHint = sl => { const L = certSales(sl); if (!L || !L.length) return ''; const q = L[L.length - 1]; return 'This Slab Sold ' + money(q[1]) + ' ' + dayShort(q[0]) + (L.length > 1 ? ' (' + L.length + ' Sales)' : ''); };
function csCard(sl, x) {                                   // on a slab's sheet: the sales of this very slab
  const L = certSales(sl); if (!L || !L.length) return '';
  const rows = L.slice().reverse(), days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const gkOf = i => CS.gk && CS.gk[i] ? gkLabel(CS.gk[i]) : '';
  const other = q => !identified(sl) || q[3] == null ? '' : q[3] !== sl.cid ? ' <span class="muted small">(filed under another card)</span>' : CS.gk && CS.gk[q[4]] !== sl.gk ? ' <span class="muted small">(filed as ' + esc(gkOf(q[4])) + ')</span>' : '';
  const lo = Math.min(...L.map(q => q[1])), hi = Math.max(...L.map(q => q[1]));
  return '<div class="card sec sec-eb" id="sh-cs"><div class="spread sechead"><span class="label">This Exact Slab on eBay</span><span class="tag t-eb">' + L.length + (L.length === 1 ? ' Sale' : ' Sales') + '</span></div>' +
    rows.map(q => '<div class="kv"><span class="k">' + esc(dayShort(q[0], 1)) + '</span><span class="v">' + money(q[1]) + (q[2] ? ' · <a href="' + esc(ebayItem(q[2])) + '" target="_blank" rel="noopener">Listing</a>' : '') + other(q) + '</span></div>').join('') +
    '<div class="ebnote">' + (L.length === 1 ? 'A sale' : L.length + ' sales') + ' of this very cert number, read off the sale’s photo or named by PSA’s own list of recent sales. ' +
    (L.length > 1 ? 'Sold ' + L.length + ' times in ' + days(L[0][0], L[L.length - 1][0]) + ' days' + (hi >= lo * 1.15 ? ': ' + money(L[0][1]) + ' first, ' + money(L[L.length - 1][1]) + ' last. One slab at two prices in a short time can mean an earlier sale did not complete - or that it was bought and sold on' : '') + '. ' : '') +
    'What the slab last went for is the nearest thing to what it cost the vendor.</div></div>';
}

/* ---------------- the money (the website's Recording math) ---------------- */
/* THE MODEL SINCE 2026-11-23 (the website's graded_fc.js, graded_forecast.py): the dip rank no longer scores a slab. Its
   chance is read from the market's level (fc.level.now: green / amber / red), its line's cell (fc.sig: a card under 12
   months old, CGC, a Modern / Contemporary PSA line that passes or fails the three rules, a Vintage PSA line, a Classic /
   Mid Era PSA line; busy and thin lines apart) and the hold - fc.tables["hold|level|cell"] = [mean, grid, the range's low grid,
   its high grid, cases, months], else the level's pooled "hold|level|all" - and is never above fc.cap. The gate closes
   on red. x.pct is the tie-breaker now (the order among slabs with the same chance). */
const levelOf = fc => (fc && fc.level && fc.level.now) || null;
const regOf = fc => levelOf(fc) || (fc.regime && fc.regime.up ? 'up' : 'down');
// NO HOLD (2026-12-08, the website's graded_fc.js fcgHold0): sold the day it is bought at Card Ladder's price - a return of 0 for
// certain, so a slab nets what the % under leaves after eBay's fee and the shipping, and its chance is 100% or 0% (no cap)
const T0 = new Map();
const hold0 = fc => { const n = fc && fc.qs ? fc.qs.length : 99; if (!T0.has(n)) T0.set(n, [0, new Array(n).fill(0), null, null, 0, 0, 1]); return T0.get(n); };
const holdWord = h => h ? h + ' mo' : 'no hold';
const tabFor = (fc, h, g) => h === 0 ? hold0(fc) : g == null ? null : fc.tables[h + '|' + regOf(fc) + '|' + g] || fc.tables[h + '|' + regOf(fc) + '|all'] || fc.tables[h + '|all|all'] || null;
// (by graded_forecast.CELLS' order: 0-3 Modern / Contemporary PSA, 4-5 Vintage PSA, 6-7 Classic / Mid Era PSA, 8 new card, 9 CGC, 10 era not known)
/* THE THIRTEEN KINDS OF LINE (2026-12-20, the website's graded_fc.js FCG_KIND; by graded_forecast.CELLS' key): [the word on a
   slab's sheet, its name in the Kinds list, the note]. "Fails a rule" became two kinds - a line whose part of the market ran
   22%+ in 3 months (nf_b / nf_t: the weak one) and a line that fails only its own rule (nfo: close to the lines that pass) -
   and CGC is split into the newer and the older eras. A card data file from before reads as it did (KIND_11). */
const KIND = {
  np_b: ['Passes the rules', 'Passes, busy', 'A Modern / Contemporary PSA line: not extended, not still falling, its segment has not run. A busy line (10+ sales last month).'],
  np_t: ['Passes the rules', 'Passes, thin', 'A Modern / Contemporary PSA line: not extended, not still falling, its segment has not run. A thin line (under 10 sales last month).'],
  nfo: ['Fails only its own rule', 'Fails only its own rule', 'A Modern / Contemporary PSA line that is extended or still falling (or has too few sales to read its rules), while its part of the market has not run. Close to the lines that pass.'],
  nf_b: ['Its part of the market ran', 'Its part of the market ran, busy', 'A Modern / Contemporary PSA line whose part of the market (its era × PSA 10 / below 10) is up 22%+ in 3 months: the weak kind. A busy line (10+ sales last month).'],
  nf_t: ['Its part of the market ran', 'Its part of the market ran, thin', 'A Modern / Contemporary PSA line whose part of the market (its era × PSA 10 / below 10) is up 22%+ in 3 months: the weak kind. A thin line (under 10 sales last month).'],
  vin_b: ['Vintage', 'Vintage, busy', 'A Vintage PSA line, busy (10+ sales last month): in the older eras the three rules did not matter, the market’s level does.'],
  vin_t: ['Vintage', 'Vintage, thin', 'A Vintage PSA line, thin (under 10 sales last month): in the older eras the three rules did not matter, the market’s level does.'],
  cm_b: ['Classic / Mid Era', 'Classic / Mid Era, busy', 'A Classic / Mid Era PSA line, busy (10+ sales last month): in the older eras the three rules did not matter, the market’s level does.'],
  cm_t: ['Classic / Mid Era', 'Classic / Mid Era, thin', 'A Classic / Mid Era PSA line, thin (under 10 sales last month): in the older eras the three rules did not matter, the market’s level does.'],
  new: ['New card', 'New (under 12 months)', 'A card under 12 months since its release: these lost money in amber and red months.'],
  cgc: ['CGC, newer eras', 'CGC, newer eras', 'A CGC line of a Modern / Contemporary card: measured apart from PSA, and from CGC of the older eras.'],
  cgc_o: ['CGC, older eras', 'CGC, older eras', 'A CGC line of a Vintage, Classic or Mid Era card: measured apart from the newer eras’ CGC, which did much worse.'],
  unk: ['Era not known', 'No era', 'A PSA line with no era on file: the market level’s pooled history.']};
const KIND_11 = {nf_b: ['Fails a rule', 'Fails a rule, busy', 'A Modern / Contemporary PSA line that fails one of the three rules. A busy line (10+ sales last month).'],
  nf_t: ['Fails a rule', 'Fails a rule, thin', 'A Modern / Contemporary PSA line that fails one of the three rules, or has too few sales to read them. A thin line (under 10 sales last month).'],
  cgc: ['CGC', 'CGC', 'A CGC line: measured apart from PSA.']};
const KIND_ORDER = ['np_b', 'np_t', 'nfo', 'nf_b', 'nf_t', 'vin_b', 'vin_t', 'cm_b', 'cm_t', 'new', 'cgc', 'cgc_o', 'unk'];   // the Kinds list's order
const CELLS13 = ['np_b', 'np_t', 'nf_b', 'nf_t', 'vin_b', 'vin_t', 'cm_b', 'cm_t', 'new', 'cgc', 'unk', 'nfo', 'cgc_o'];   // graded_forecast.CELLS
const cellKeys = () => (D && D.fc && D.fc.cells) || CELLS13;
const kindDef = g => { if (g == null) return null; const keys = cellKeys(), k = keys[g]; return (!keys.includes('nfo') && KIND_11[k]) || KIND[k] || null; };
const cellWord = g => (kindDef(g) || [])[0] || '';
const cellNote = g => (kindDef(g) || [])[2] || '';
const kindList = () => { const keys = cellKeys(); return KIND_ORDER.map(k => ({g: keys.indexOf(k), k})).filter(x => x.g >= 0).map(x => Object.assign(x, {name: kindDef(x.g)[1]})); };
/* THE KINDS POP-UP (2026-12-20, Show > Kinds; the website's graded_fc.js THE KINDS POP-UP has the whole story). Brett: "remove the
   ROI variable and the chance input variable. And then we can have a button called kind ... all 12 kinds. Next to each kind, it
   will show the chance for that kind as well as the ROI for that kind And the number of cards. At the very top ... the ROI
   variable and the min chance variable ... automatically toggle ... the kinds that meet those variables. If I don't want to
   use those variables ... select or deselect which of the 12 kinds I want ... At the top, I would like to see how many cards I
   could potentially buy"; "make sure that it's typable"; "label those" (Chance, ROI).
   BY MINIMUMS (s.kmode 'min', the start: s.bar 55, s.minRoi 15): a kind is on when its Chance and ROI at your ask clear both;
   each slab is still judged at its own price, as the bar and the minimum ROI always did. BY HAND (s.kmode 'hand', s.kinds a
   bit per kind): a slab qualifies when its kind is ticked and its price is at your ask (% under) or better; no minimum chance
   or ROI. A sample slab has no kind: by hand only its price counts. The counts: Card Ladder's sales last month of each kind's
   lines priced $50 to $5,000 (the model's range, the website's Card price between) that meet your two sales minimums.
   SINCE g59 (2026-12-24) THE PHONE PICKS THEM BY HAND ONLY, and Show has a Min ROI for each slab's own Total ROI (KINDS AND THE
   MINIMUM ROI, below); the two modes above are still worked out for a show recorded before, and the website still has both. */
const KBAND = [50, 5000];
const KST = {key: '', cnt: null, note: ''};
/* KINDS AND THE MINIMUM ROI (g59, 2026-12-24; settings.rule = 2). Brett: "For the kinds I say we just have a hand pick. Then in
   the shows tab we can have min roi option"; before that: "the percent under, buying at a percent under, will be specific to
   card value. But in terms of the ROI, we're taking CL price into account ... the to buy depends on CL price"; the careful
   selling price: "I'd keep that more careful figure. It makes sense."
   A SLAB IS A BUY when its kind is ticked (Show > Kinds - the only way to pick them now) and its TOTAL ROI is at or over Show's
   Min ROI (0% to start with: a predicted loss is never a buy). TOTAL ROI is the slab's own: what it is expected to sell for
   (x.go: the CL price, a quarter of the way down to the CL box where that is lower - THE GOING PRICE) after your hold and
   eBay's fee, against what you pay (your ask under the CL VALUE unless a price is typed). It splits in two that add up:
     Kind ROI          a typical slab of the kind bought at this slab's % - as if the slab sold for what the % is measured on
     the rest          what the gap between the CL price and what the ask is under adds or takes (ROI Step by Step shows it all)
   so Total ROI = (going price / value) x (1 + Kind ROI) - 1. The old test "its price is at your ask or better" is gone under
   this rule: the ask is what you expect to pay, the Min ROI says whether that is enough.
   BEFORE (no mark - a show recorded up to g58): by minimums (kmode 'min': the chance bar and the minimum ROI on each slab) or by
   hand (kmode 'hand': the kind ticked and the price at your ask or better, no minimum ROI). plan() and whyNot() keep both. */
const kRule2 = () => S.settings.rule === 2;
const kHand = () => kRule2() || S.settings.kmode === 'hand';
const minRoiOf = () => kRule2() || S.settings.kmode !== 'hand' ? Math.max(0, +S.settings.minRoi || 0) / 100 : 0;   // the minimum ROI in force
const roiTest = () => kRule2() || minRoiOf() > 0;         // is there one at all (before g59: none by hand, none at 0)
const roiLow = x => roiTest() && !(x.roi != null && x.roi >= minRoiOf() - 1e-9);
// a row's going price over its value (the app's goingOf, with no "price looks fine" of a slab's own): Total ROI = this x (1 + Kind ROI) - 1
// (for the forecast only: without the sales far from the CL price, and a CL value under a quarter of it is no gap - SALES FAR FROM THE CL PRICE)
const rowMark = pk => !pk ? '' : pk[1].some(q => PK_HI.has(q[0])) ? 'hi' : pk[1].some(q => PK_LO.has(q[0])) ? 'lo' : '';
const rowRho = (r, K) => { const std = r[2], val = r[10] > 0 && !(r[10] < std / FAR) ? r[10] : std, q = rowAvg(r, recentN(), recentMed(), recentIdx(), std); return spikeGo(goingOf(std, q && cut2() ? q[0] : val, rowMark(r[11])), spOf(r), std, K) / (q ? q[0] : val); };   // its going price (after the spike check's cut; K: its kind's middle move over the hold) over what your ask is under
let KPEND_ON = false;
const kMask = () => {                                     // the ticked kinds (a phone that came from By minimums: ticked from them first, once the odds are here)
  const s = S.settings;
  if (!KPEND_ON && !RW_ON && Array.isArray(s.kpend) && D && D.fc && D.fc.sig && D.fc.tables) { KPEND_ON = true; try { kindStats(); } finally { KPEND_ON = false; } }
  return (+s.kinds || 0) & 8191;
};
// clean (g94, SPIKE-FLAGGED SLABS AND SHOW'S ESTIMATE): the same without the rows that carry an amber or red spike light - the slabs
// Show's estimate takes a slab still to find from. The pool and the totals are the same either way; only each kind's lines differ.
function kindCount(clean) {                               // the pool and each kind's slabs sold last month (kept until the minimums or the data change)
  const s = S.settings, fc = D.fc, minS = Math.max(0, +s.minSales || 0), minS12 = Math.max(0, +s.minSales12 || 0), key = [minS, minS12, D.built, fc.month, D.rows.length, recentN(), recentMed(), recentIdx(), S.settings.cut, s.hold, spWave() ? 1 : 0].join('|');
  const kk = clean ? 'key2' : 'key', kc = clean ? 'cnt2' : 'cnt';
  if (KST[kk] === key && KST[kc]) return KST[kc];
  const seen = new Set(), by = {}, KM = {}, kOf = g => g in KM ? KM[g] : (KM[g] = midOf(fc, tabFor(fc, s.hold, g)) || 0), wave = spWave();
  let all = 0, band = 0, pool = 0;
  for (const r of D.rows) {
    const c = D.cards[String(r[0])]; if (!c || c[8] !== 'read') continue;
    const lk = (c[5] ? String(c[5]).replace(/^(matched|psa)-/, 'psa-') : 'pc-' + r[0]) + '|' + r[1]; if (seen.has(lk)) continue; seen.add(lk);   // one Card Ladder line once (the website's fcgLineKey)
    const n = +r[7] || 0; all += n;
    const std = r[2]; if (std == null || std < KBAND[0] || std > KBAND[1]) continue;
    band += n;
    if (n < minS || (minS12 > 0 && (r[5] || 0) < minS12) || pkOut(r[11]) || (wave && spLevel(r) === 2)) continue;   // your sales minimums; not kept out for its price, nor a red spike in a wave
    pool += n;
    if (clean && spLevel(r) > 0) continue;
    const li = IDX.lines.indexOf(D.gk[r[1]]), sv = li >= 0 ? (fc.sig[String(r[0])] || {})[li] : null; if (sv == null) continue;
    const g = (sv >> 10) & 15, b = by[g] || (by[g] = {n: 0, s: 0, sb: 0, L: []});
    b.n++; b.s += n; if ((sv >> 14) & 256) b.sb += n;      // beyond the history: no chance, not counted
    else if (n > 0) b.L.push([rowRho(r, kOf(g)), n]);              // its going price over its value (or its last sales' average), and its slabs
  }
  // each kind's lines from the lowest going-price-over-value up, with the slabs (cw) and slabs x ratio (cr) added up so far:
  // what clears a minimum ROI, and how those slabs stand on average, is then one look-up (kindPass)
  for (const g in by) { const b = by[g], L = b.L.sort((p, q) => p[0] - q[0]), m = L.length; b.rho = new Float64Array(m); b.cw = new Float64Array(m); b.cr = new Float64Array(m); let w = 0, c = 0;
    for (let i = 0; i < m; i++) { w += L[i][1]; c += L[i][1] * L[i][0]; b.rho[i] = L[i][0]; b.cw[i] = w; b.cr[i] = c; } delete b.L; }
  KST[kk] = key; KST[kc] = {all, band, pool, by};
  return KST[kc];
}
// of a kind's slabs (b: kindCount's), those whose Total ROI clears minR when the kind's ROI at your ask is roi:
// -> {i0: the first line that does, n: their slabs, rho: their average going price over value}
function kindPass(b, roi, minR) {
  const m = b && b.rho ? b.rho.length : 0; if (!m || roi == null) return {i0: m, n: 0, rho: 1};
  const need = (1 + minR) / (1 + roi) - 1e-9; let lo = 0, hi = m;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (b.rho[mid] >= need) hi = mid; else lo = mid + 1; }
  const w0 = lo ? b.cw[lo - 1] : 0, c0 = lo ? b.cr[lo - 1] : 0, n = b.cw[m - 1] - w0;
  return {i0: lo, n, rho: n > 0 ? (b.cr[m - 1] - c0) / n : 1};
}
function kindRho(b, i0, u) {                               // one of those slabs drawn (u: 0..1): its going price over its value
  const m = b && b.rho ? b.rho.length : 0; if (i0 >= m) return 1;
  const w0 = i0 ? b.cw[i0 - 1] : 0, want = w0 + u * (b.cw[m - 1] - w0); let lo = i0, hi = m - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (b.cw[mid] >= want) hi = mid; else lo = mid + 1; }
  return b.rho[lo];
}
// a kind's chance and middle ROI for a slab at its Card Ladder price, d under it: the Kinds pop-up's figures and a card page's Line rows
function kindFig(fc, t, d) {
  const be = (1 - d) / (1 - FEE) - 1;
  return {chance: !t ? null : t[6] ? (be < -1e-9 ? 1 : 0) : Math.round(Math.min(capOf(fc), Math.max(0, 1 - cdf(fc, [0, t[1]], be))) * 1000) / 1000,   // as calc()
    roi: !t || d >= 1 ? null : netOf(1, midOf(fc, t), d) / (1 - d)};
}
function kindStats(clean) {                               // every kind's chance, ROI, slabs and whether it is on - or null without the odds (clean: kindCount's)
  const fc = D && D.fc; if (!fc || !fc.sig || !fc.tables) return null;
  const s = S.settings, h = s.hold, d = (+s.under || 0) / 100, cap = capOf(fc), cnt = kindCount(clean), lv = regOf(fc), hand = kHand(), mask = kMask();
  const pend = !RW_ON && Array.isArray(s.kpend) ? s.kpend : null;   // by minimums until g59: its kinds are ticked from those minimums, once
  const minC = Math.min(cap, (pend ? pend[0] : +s.bar || 0) / 100), minR = Math.max(0, pend ? pend[1] : +s.minRoi || 0) / 100, v2 = kRule2(), need = minRoiOf();
  const kinds = kindList().map(k => {
    const t = tabFor(fc, h, k.g), c = cnt.by[k.g] || {n: 0, s: 0, sb: 0};
    const {chance, roi} = kindFig(fc, t, d);
    const meets = chance != null && chance >= minC - 1e-9 && roi != null && roi >= minR - 1e-9;
    // pass: its slabs whose own Total ROI clears Show's Min ROI (g59); before that rule every slab of a kind that is on counted
    const ps = v2 ? kindPass(c, roi, need) : {i0: 0, n: c.s - c.sb, rho: 1};
    return Object.assign({}, k, {t, chance, roi, lines: c.n, sold: c.s - c.sb, pass: ps.n, rho: ps.rho, i0: ps.i0, by: c, beyond: c.sb, meets, on: hand ? !!((mask >> k.g) & 1) : meets, own: !!(t && !t[6] && fc.tables[h + '|' + lv + '|' + k.g] === t)});
  });
  if (pend) { s.kinds = kinds.reduce((m, k) => m | (k.meets ? 1 << k.g : 0), 0); delete s.kpend; save(); for (const k of kinds) k.on = k.meets; }
  const on = kinds.filter(k => k.on);
  return {kinds, all: cnt.all, band: cnt.band, pool: cnt.pool, inKinds: on.reduce((a, k) => a + k.sold, 0), picked: on.reduce((a, k) => a + k.pass, 0), nOn: on.length, n: kinds.length, beyond: kinds.reduce((a, k) => a + k.beyond, 0)};
}
const kindMask = (st, f) => st ? st.kinds.reduce((m, k) => m | (f(k) ? 1 << k.g : 0), 0) : 0;
const shareS = (a, b) => !(b > 0) ? '-' : a > 0 && a / b < 0.01 ? (a / b * 100).toFixed(1) + '%' : Math.round(a / b * 100) + '%';
function cdf(fc, t, x) {                     // P(return <= x) off the 1..99% grid (graded_fc.js fcgCdf)
  const qs = fc.qs, q = t[1], n = q.length;
  if (x < q[0]) return Math.max(0, qs[0] * (1 - (q[0] - x) / Math.max(1e-6, q[1] - q[0])));
  if (x >= q[n - 1]) return Math.min(1, qs[n - 1] + (1 - qs[n - 1]) * (x - q[n - 1]) / Math.max(1e-6, q[n - 1] - q[n - 2]));
  let i = n - 1; while (i > 0 && q[i] > x) i--;
  return qs[i] + (qs[i + 1] - qs[i]) * (x - q[i]) / Math.max(1e-9, q[i + 1] - q[i]);
}
function draw(fc, t, u) {                    // a return at probability u (fcgDraw)
  const qs = fc.qs, q = t[1], n = q.length;
  if (u <= qs[0]) return Math.max(-0.95, q[0] - (q[1] - q[0]) * (qs[0] - u) / qs[0]);
  if (u >= qs[n - 1]) return q[n - 1] + (q[n - 1] - q[n - 2]) * (u - qs[n - 1]) / (1 - qs[n - 1]);
  let i = 0; while (i < n - 1 && qs[i + 1] < u) i++;
  return q[i] + (q[i + 1] - q[i]) * (u - qs[i]) / (qs[i + 1] - qs[i]);
}
const netOf = (std, r, d) => std == null ? null : std * ((1 + r) * (1 - FEE) - (1 - d));
// THE MIDDLE OUTCOME (2026-12-09, as the website's graded_fc.js fcgMid / fcgMidCI): a slab's predicted net and ROI are its kind's
// MIDDLE past return (half did better, half worse), not the average a few big jumps pulled up; its confidence interval is the
// same point on the low and high grids (the kind's months drawn again 200 times - the drawing the chance's range comes from)
const midOf = (fc, t) => t == null ? null : t[6] ? (t[0] || 0) : draw(fc, t, 0.5);
// THE SLAB'S OWN RANGE (2026-12-10, the website's graded_fc.js fcgRng; Brett: "the range should reflect the predictive math model",
// "two numbers would be best"): under a slab's predicted net and ROI, where one slab of its kind landed - the low end at the
// (1 - c) point of the kind's past returns, the top at the c point, c = 90%: 1 in 10 landed under the low end, 1 in 10 above the
// top - a win, not a miss. It replaces the confidence interval of the middle (2026-12-09).
// THE RANGE IS A BOX ON SHOW (g48, 2026-12-23; Brett: "maybe for the range, we can have it as a variable that I can type in", "the
// shows tab is basically like our control center"): 55 to 95, 90 to start with. It is behind every range on the phone: a
// slab's own, Bad result / Good result, How the model did, what is filed with a recorded show. At c, (1 - c) of the
// results are expected under the low end and as many over the top. Not synced with the website's own Range covers.
const rngC = () => Math.max(SET_LIM.rng[0], Math.min(SET_LIM.rng[1], Math.round(+S.settings.rng) || 90)) / 100;
const rngLo = () => Math.round((1 - rngC()) * 100) / 100;
const rngOdds = top => { const p = Math.round(rngLo() * 100), k = 100 / p; return Math.abs(k - Math.round(k)) < 1e-9 ? '1 in ' + Math.round(k) : (top == null ? '' : top ? 'best ' : 'worst ') + p + '%'; };   // 90: 1 in 10; 85: worst 15% / best 15%
const rngOf = (fc, t, c) => !t || t[6] ? null : [draw(fc, t, 1 - c), draw(fc, t, c)];
// one slab's figures: identity, prices, and its money at the vendor's price (or your ask)
function calc(sl) {
  const s = S.settings, ship = numSet('ship'), h = s.hold;
  const inv = !!sl.demo && sl.c != null && !(sl.cid != null && sl.gk && IDX && IDX.row.get(sl.cid + '|' + sl.gk));   // a sample slab without its real card: the invented figures
  const x = {sl, demo: !!sl.demo, inv};
  if (inv) {
    const c = POOL[sl.c];
    Object.assign(x, {name: c.name, sub: c.set + ' #' + c.num, grader: c.grader, gk: c.grader.toLowerCase() + '|g' + (c.pristine ? '10pristine' : c.grade.replace('.', '_')),
      std: c.std, win: '30 days', n: c.n30, clv: c.clv, conf: c.conf, pc: c.pc, sold: c.sold, soldPC: c.soldPC, pct: c.pct / 100, known: true, img: null});
  } else {
    const c = D && sl.cid != null ? D.cards[String(sl.cid)] : null;
    let r = c && sl.gk ? IDX.row.get(sl.cid + '|' + sl.gk) : null, pgk = sl.gk;
    // A HALF GRADE WITH A THIN LINE IS PRICED ONE GRADE DOWN (2026-11-14, Brett: "rounding down would be safer"): PSA 8.5 or
    // CGC 7.5 with no Card Ladder price of its own, or fewer sales last month than your min, takes the grade below's
    const lo = c ? lowerGk(sl.gk) : null;
    if (lo && (!r || r[2] == null || (r[7] || 0) < Math.max(0, +S.settings.minSales || 0))) { const r2 = IDX.row.get(sl.cid + '|' + lo); if (r2 && r2[2] != null) { r = r2; pgk = lo; } }
    const a = sl.auth || {};
    Object.assign(x, {grader: (sl.grader || '').toUpperCase(), gk: sl.gk || null, known: !!c,
      name: c ? c[0] : a.subject ? titleCase(a.subject) : (sl.grader || '').toUpperCase() + ' ' + sl.cert,
      sub: c ? (c[1] + (c[2] ? ' #' + String(c[2]).replace(/\/none$/, '') : '')) : a.brand ? titleCase(a.brand) + (a.num ? ' #' + a.num : '')
        : sl.look === 'queued' || sl.look === 'looking' ? 'Waiting for its cert page…' : dataWait() ? 'Loading card data…' : 'Tap to find the card',
      std: r ? r[2] : null, win: r && r[3] ? r[3] + ' days' : null, n: r ? r[4] : null, n12: r ? r[5] : null, conf: r ? r[6] : null,
      sold: r ? r[7] : null, pc: r ? r[8] : null, soldPC: r ? r[9] : null, clv: r ? r[10] : null, card: c, row: r, img: c ? c[7] : null, down: pgk !== sl.gk ? pgk : null,
      pk: r && r[11] ? r[11] : null});   // pk: the price check [tier, signs] of the line it is priced on (the website's Suspect prices, 2026-12-09)
    const fc = D && D.fc, li = fc && fc.sig && pgk ? IDX.lines.indexOf(pgk) : -1, sv = li >= 0 ? (fc.sig[String(sl.cid)] || {})[li] : null;
    x.sig = sv == null ? null : sv; x.cell = sv == null ? null : (sv >> 10) & 15; x.flags = sv == null ? 0 : sv >> 14;   // the line's code: tie-breaker x 1000 (1023: none) + 1024 x cell + 16384 x flags
    x.pct = sv == null || (sv & 1023) === 1023 ? null : (sv & 1023) / 1000;
  }
  // THE % UNDER IS UNDER CARD LADDER'S VALUE (2026-12-22, g41; Brett: "vendors sell at card ladder's value ... vendors don't know
  // the median ... the whole 10% under thing ... should be under card ladder's value for that card"). Your ask, a slab's own % and a
  // typed price are all against the value (x.val; the CL price where Card Ladder gives no value): x.dv. The model is still built
  // on the CL price - the middle of the recent sales - so the price that comes out is put against it: x.d, what the chance, the
  // net and the ROI are read at (and what Record purchases files). A value under the recent sales = cheaper than the % says.
  // THE BOX THAT IS GREEN (g59; Brett: "by default cl value is selected but I have the option to choos cl price. If I click it then
  // percent vendors price section ... switches to that number"): sl.basis 'price' = this slab's % is under the CL PRICE (a vendor
  // who prices off it); x.base = what the % is measured on, x.db = the % under it (what The Vendor's Price shows and takes);
  // x.dv stays the % under the value, x.d the % under the CL price.
  const std = x.std, val = x.clv > 0 ? x.clv : std;
  x.val = val; x.onVal = x.clv > 0 && std != null;
  // THE LAST SALES (g77, g84): 'sales' = the % is under the average or the median of the last sales (x.mid, x.mn of them): the newest
  // x.sn (the slab's own number or Show's), or the ones switched on by hand under Last 5 Sales. The latest one alone, or none, is the
  // CL Value. x.sel says which of the two the CL box shows, whatever is green; sl.basis 'price' = the CL Price box is. ('value' and 'sales'
  // are written no more: a slab or a record from before g84 keeps the one it had.)
  const own = sl.basis === 'value' || sl.basis === 'sales' ? sl.basis : '', row = x.row || null;
  x.sn = own === 'value' ? 1 : sl.nr || recentN(); x.med = sl.smed == null ? recentMed() : !!sl.smed; x.ix = sl.sidx == null ? recentIdx() : !!sl.sidx;
  if (own !== 'value' && std != null && !inv) {
    if (sl.soff) { const on = withSales(sl, x).L5 ? x.L5.filter(q => q.on) : []; x.mn = on.length; if (on.length > 1 || on.length && (own || x.L5.indexOf(on[0]) > 0)) x.sel = 'sales'; }
    else { const q = own && row && row[13] ? recentPrice(row[13], x.sn, x.med, x.ix ? row[15] : null) : rowAvg(row, x.sn, x.med, x.ix); if (q) { x.mid = q[0]; x.mn = q[1]; x.sel = 'sales'; } }
  }
  x.sel = x.sel && x.mid > 0 ? 'sales' : 'value';
  x.basis = std != null && x.sel === 'sales' && sl.basis !== 'price' ? 'sales' : x.onVal && sl.basis !== 'price' ? 'value' : 'price';
  const base = x.basis === 'sales' ? x.mid : x.basis === 'value' ? val : std; x.base = base;
  if (std != null && sl.vp != null && sl.vp > 0) { x.pay = sl.vp; x.db = 1 - (sl.vp + ship) / base; }
  else { x.db = (sl.vd != null ? sl.vd : s.under) / 100; x.pay = std != null ? base * (1 - x.db) - ship : sl.vp || null; }
  x.dv = base === val || std == null || x.pay == null ? x.db : 1 - (x.pay + ship) / val;
  x.d = std != null && x.pay != null ? 1 - (x.pay + ship) / std : x.dv;
  // THE GOING PRICE (2026-12-22, g44; the website's fcgGoing - THE GOING PRICE below has the rule and the why): what the slab is
  // assumed to sell for today. The chance, the net and the ROI are read against it (x.dg = the % the price is under it), not
  // against the CL price; what you pay does not change, and x.d (under the CL price) is still what Record purchases files.
  // SINCE g85 (Brett: "the CL price versus CL median only consider the 356 and the 388"): it moves toward what the CL box shows (x.tw) - the
  // average or the median picked, else the value - whichever box is green. settings.cut 2; a show recorded before keeps the value.
  x.tw = cut2() && x.sel === 'sales' ? x.mid : val; x.mark = markOf(sl, x); x.go = std != null ? goingOf(std, x.tw, x.mark) : null;
  // THE SPIKE CHECK (g89): the row's level lowers what the slab is expected to sell for (x.go0: before it) - amber 10%, red further
  x.sp = inv ? null : spOf(x.row); x.spl = x.sp ? x.sp[0] : 0; x.go0 = x.go;
  if (x.spl && x.go != null) { const fc0 = D && D.fc, t0 = fc0 && x.cell != null && !(x.flags & 256) ? tabFor(fc0, h, x.cell) : null; x.spK = t0 ? midOf(fc0, t0) || 0 : 0; x.go = spikeGo(x.go, x.sp, std, x.spK); }
  x.dg = x.go == null || x.go === std || !(x.go > 0) || x.pay == null ? x.d : 1 - (x.pay + ship) / x.go;
  x.hasVendor = sl.vp != null || sl.vd != null;
  if (std == null) { x.chance = x.net = x.roi = null; return x; }
  if (inv) {
    const o = demoOdds(POOL[sl.c], h);
    x.chance = o.chance(x.dg); x.net = x.go * ((1 + o.mu) * (1 - FEE) - (1 - x.dg));
  } else {
    const fc = D && D.fc, g = x.cell == null ? null : x.cell, t = fc && (h === 0 || !(x.flags & 256)) ? tabFor(fc, h, g) : null;   // 256: beyond the history - no odds (no hold needs none)
    const be = (1 - x.dg) / (1 - FEE) - 1, cap = capOf(fc), one = q => Math.min(cap, Math.max(0, 1 - cdf(fc, [0, q], be)));
    x.g = g; x.t = t;
    x.chance = t ? (t[6] ? (be < -1e-9 ? 1 : 0) : Math.round(one(t[1]) * 1000) / 1000) : null;
    x.lo = t && t[2] ? Math.min(x.chance, one(t[2])) : x.chance; x.hi = t && t[3] ? Math.max(x.chance, one(t[3])) : x.chance;   // the chance's range
    x.net = t ? netOf(x.go, midOf(fc, t), x.dg) : null;
    const ci = t ? rngOf(fc, t, rngC()) : null;   // the slab's own range (2026-12-10)
    x.netLo = ci ? netOf(x.go, ci[0], x.dg) : null; x.netHi = ci ? netOf(x.go, ci[1], x.dg) : null;
  }
  x.roi = x.net != null && x.pay > 0 ? x.net / (x.pay + ship) : null;   // on all the money: the price plus the shipping (2026-12-08, as the website)
  x.roiLo = x.netLo != null && x.pay > 0 ? x.netLo / (x.pay + ship) : null; x.roiHi = x.netHi != null && x.pay > 0 ? x.netHi / (x.pay + ship) : null;
  return x;
}
const lowerGk = gk => { if (!gk) return null; const [g, k] = String(gk).split('|'); if (k === 'g10pristine' || k === 'g10perfect') return g + '|g10'; return /_5$/.test(k) ? g + '|' + k.slice(0, -2) : null; };
const identified = sl => sl.demo || (sl.look === 'ok' || sl.look === 'check') && sl.cid != null && !!sl.gk;
const confirmed = sl => sl.demo || sl.look === 'ok';
const marketDown = () => !!(D && D.fc && (levelOf(D.fc) ? levelOf(D.fc) === 'red' : D.fc.regime && !D.fc.regime.up));   // red: the index at or below its 12-month average
/* SUSPECT PRICES (2026-12-09, the website's graded_fc.js fcgSus; the signs and what they did in the past: cl_sales.py PRICE
   CHECKS). Brett: sellers "sell their own card and then buy their own card" so the price guides overstate a slab; "I don't
   want to see those fraudulent ones". A slab whose Card Ladder price shows a strong warning sign (or two weaker ones; tier 2)
   stays on its table, dimmed, and is never in your buys (UNTIL g44, 2026-12-22: now only a suspect whose sign the history cannot
   test is kept out; the others are marked and count at a lower selling price - THE GOING PRICE below); its sheet says why. "Price looks fine - count it" on the sheet
   puts that one slab back (sl.pkOk = {s: the price then, c: its signs then}); it goes out again by itself when a new sign
   appears or the price has moved 15%. One weaker sign (tier 1) only shows a note. */
const pkOk = (sl, x) => { const o = sl.pkOk, p = x.pk; if (!o || !p) return false; const had = new Set(String(o.c || '').split(',')); return p[1].every(q => had.has(q[0])) && (!o.s || !x.std || Math.abs(x.std / o.s - 1) <= 0.15); };
/* THE GOING PRICE: A SUSPECT PRICE IS A MARK, NOT A BLOCK (2026-12-22, g44; the website's g105; card-data research E173, E174).
   Brett, once the price you pay hung on Card Ladder's value: "cards that have a super low card ladder value, but very high card
   ladder price is something that we could maybe exploit ... i would like to have it marked, but not kept out of buys"; "yes
   please build". Bought under the VALUE the suspect lines were good buys once a lower selling price was assumed (2023 to mid
   2026: +26% typical, 81% made money, against +22% / 78% with them kept out - better in each year). So:
   - goingOf: what a slab is assumed to sell for today (x.go). No mark: the CL price moved a quarter of the way to the value (since g85: to what the CL box shows)
     where the value is lower. A recent-sales-lower mark (nl l2 lb fl): the same, then 8% off. A few-high-sales mark (an fh h2
     ra rw): halfway - three quarters when the value is under 0.4 of the price - then 5% off. "Of the way" is on the ratio:
     price x (value / price) ^ w; a value at or above the price moves nothing up. What you pay never changes.
   - susMark: a suspect (tier 2) is marked on its row and its sheet and stays in your buys - unless one of its signs is one
     the history cannot test (copies unsold on eBay under the price: ak aw; the same slab sold again for less: cr rl): then it
     is kept out as before (susOf).
   - "Price looks fine" on the sheet (sl.pkOk) counts the price as it is: no mark's cut, and back in your buys if kept out. */
const PK_HI = new Set(['an', 'fh', 'h2', 'ra', 'rw']), PK_LO = new Set(['nl', 'l2', 'lb', 'fl']), PK_NOHIST = new Set(['ak', 'aw', 'cr', 'rl']);
const pkOut = pk => !!(pk && pk[0] >= 2 && pk[1].some(q => PK_NOHIST.has(q[0])));            // a row's price check keeps it out (before any "looks fine")
const susMark = (sl, x) => !!(x.pk && x.pk[0] >= 2 && !pkOk(sl, x));               // marked "suspect price"
const susOf = (sl, x) => susMark(sl, x) && pkOut(x.pk);                                         // kept out of your buys
const markOf = (sl, x) => !x.pk || pkOk(sl, x) ? '' : rowMark(x.pk);
const cut2 = () => S.settings.cut === 2;                                                       // the price moves toward the CL box (g85); a show recorded before: toward the CL value
const goWay = (vs, mark) => mark === 'hi' ? (vs < 0.4 ? 0.75 : 0.5) : 0.25, goOff = mark => mark === 'lo' ? 0.08 : mark === 'hi' ? 0.05 : 0;   // how far it moves, and what a warning takes off then
function goingOf(std, val, mark) {
  if (!(std > 0)) return std;
  const vs = val > 0 ? val / std : 1;
  return std * (vs < 1 ? Math.pow(vs, goWay(vs, mark)) : 1) * (1 - goOff(mark));
}
const goCut = x => x.go != null && x.std > 0 && x.go < x.std * 0.9995;                           // assumed to sell under its CL price
/* THE SPIKE CHECK (g89, 2026-12-28; the site build's spike_check.py; card-data research E196 - E201, notes 35 - 40). Brett, over a Lapras EX
   whose Most You Can Pay read $1,757 with a last sale of $1,325: "We need a protective measure, not just against Lapras, but all cards".
   A row's field 16 = [level 0 clear / 1 amber / 2 red, why (bits), the run x100, its peers' run x100, other grades, set, Pokemon, era (x100),
   the newest 3 sales over the CL price x100, high sales in 90 days, days since the first, the CL price over the month before x100, its set's
   last month x100, weeks since it was last red, halfway back to its peers over the CL price x1000, the average of its last 4 sales over the
   CL price x1000]; a clear line that is no spike carries the first three; no field: not judged. D.spk.wave.on: spikes are widespread.
   - spikeGo: what the slab is expected to sell for after the level's cut. AMBER: 10% lower. RED: the lowest of 15% lower, halfway back to
     where its peers put it, and the average of its last 4 sales with the kind's rise taken out (K: the kind's middle move over the hold) -
     so the Chance, Total ROI and Most You Can Pay follow, and at an ask under the average of its last sales a red slab is no buy.
   - spOut: in a wave a red slab is no buy at any price (the forward test: bought at red's own limit in October 2026's wave, none of 57
     made money) - unless "Count It at the Lower Limit" was tapped on that slab (sl.spOk = {s: the CL price then, l: its level then}; it
     lapses when the level changes or the price has moved 15%). */
const SP_AMBER = 0.90, SP_RED = 0.85;
const spOf = r => r && Array.isArray(r[16]) ? r[16] : null;
const spLevel = r => { const p = spOf(r); return p ? p[0] : 0; };
const spWave = () => !!(D && D.spk && D.spk.wave && D.spk.wave.on);
function spikeGo(go, sp, std, K) {
  if (!sp || !sp[0] || !(go > 0)) return go;
  if (sp[0] === 1) return go * SP_AMBER;
  let g = go * SP_RED;
  if (sp[14] > 0 && std > 0) g = Math.min(g, std * sp[14] / 1000);                                  // halfway back to its peers
  if (sp[15] > 0 && std > 0) g = Math.min(g, Math.min(std * sp[15] / 1000, go) / (1 + Math.max(-0.9, K || 0)));   // its last 4 sales, with no rise added
  return g;
}
const spOk = (sl, x) => { const o = sl && sl.spOk; return !!(o && x.sp && o.l === x.spl && (!o.s || !x.std || Math.abs(x.std / o.s - 1) <= 0.15)); };
const spOut = (sl, x) => x.spl === 2 && spWave() && !spOk(sl, x);                               // a red spike while spikes are widespread: no buy at any price
// the plan: what you already bought first, then the best predicted return on the money (net / the price plus the shipping, to
// 0.1% - the website's graded_fc.js fcgOrderMoney, 2026-12-08, Brett: "sorted by what's going to make the most money"), then
// best chance (to the whole percent), the tie-breaker, dearer slab; no slab over twice the average
// (capital x 2 / Slabs to buy, 2026-12-21), up to the capital; the chance bar, the min sales last month, and the market gate as the website's
// free (g49, a recorded show's To buy): as if the money had no end - no capital, no most-per-slab, and what was bought is judged like the rest
function plan(free) {
  const s = S.settings, hand = kHand(), mask = kMask(), ask = (+s.under || 0) / 100, cap = free ? Infinity : numSet('capital'), per = free ? Infinity : cap * Math.min(1, 2 / slabsN()), bar = hand ? 0 : Math.min(capOf(D && D.fc), s.bar / 100), minS = Math.max(0, +s.minSales || 0), minS12 = Math.max(0, +s.minSales12 || 0);   // a bar above the cap (set before 2026-11-23) counts as the cap
  const gated = !!(s.gate && marketDown());
  const all = slabsArr().map(sl => ({sl, x: calc(sl)}));
  let spent = 0; all.forEach(o => { if (o.sl.st === 'bought' && o.x.pay > 0) spent += o.x.pay; });
  let left = free ? Infinity : cap - spent;
  // THE MINIMUM ROI PER SLAB (2026-11-23, Brett: "it would be card specific. So if I say 10% that I would only want to see cards,
  // that would give me 10% ROI"): a slab's expected ROI over your hold, at its price, against the Kinds pop-up's box (0 = none);
  // under it the slab stays on its table, dimmed, and out of your buys - as the website's Recording does. (The minimum net
  // per slab went on 2026-12-21: Brett, "we can probably just remove ... the min net per slab. I don't think it's really needed".)
  const minR = minRoiOf(), v2 = kRule2();
  // THE KINDS, BY HAND (2026-12-20): a slab qualifies when its kind is ticked (Show > Kinds); offk[id] = why not. An invented
  // sample has no kind. Since g59 (KINDS AND THE MINIMUM ROI) its own Total ROI must also clear Show's Min ROI (lowOf); in a show
  // recorded before, by hand, its price had to be at your ask or better instead (0.05 of a point of slack: 'price').
  const offOf = o => !hand ? '' : !o.x.inv && !(o.x.cell != null && (mask >> o.x.cell) & 1) ? 'kind' : !v2 && o.x.dv != null && o.x.dv < ask - 5e-4 ? 'price' : '';
  const offk = {};
  const lowOf = roiLow;
  const picks = {}, chosen = [], missed = [], few = {}, few12 = {}, low = {}, blocked = [], sus = {}, spk = {};
  const ret = x => x.net != null && x.std > 0 && x.d < 1 ? Math.round(x.net / (x.std * (1 - x.d)) * 1000) : -1e9;   // std x (1 - % under) = the price plus the shipping
  // BUY FIRST (2026-12-10, as the website's Your plan): Most money = the return on the money first; Best chance of profit = the chance first
  const byChance = (a, b) => (Math.round(b.x.chance * 100) - Math.round(a.x.chance * 100)) || ((b.x.pct || 0) - (a.x.pct || 0)) || ((b.x.std || 0) - (a.x.std || 0));
  const order = s.order === 'chance' ? byChance : (a, b) => (ret(b.x) - ret(a.x)) || byChance(a, b);
  all.filter(o => (free || o.sl.st !== 'bought') && o.sl.st !== 'declined' && o.x.pay > 0 && o.x.chance != null && o.x.chance >= bar && confirmed(o.sl))
    .sort(order).forEach(o => {
      if (susOf(o.sl, o.x)) return;                         // kept out for its price (a sign the history cannot test): on its table, never in your buys
      if (spOut(o.sl, o.x)) return;                         // a red spike in a wave (THE SPIKE CHECK)
      if ((o.x.sold || 0) < minS) { few[o.sl.id] = 1; return; }
      if (!o.x.inv && minS12 > 0 && (o.x.n12 || 0) < minS12) { few12[o.sl.id] = 1; return; }   // under your min sales a year (2026-12-19; an invented sample has no year)
      if (offOf(o)) return;                                 // its kind is not ticked (before g59, by hand: or its price is over your ask)
      if (lowOf(o.x)) { low[o.sl.id] = 1; return; }
      if (gated && !o.x.inv) { blocked.push(o); return; }
      if (o.x.pay <= per && o.x.pay <= left) { picks[o.sl.id] = 1; left -= o.x.pay; chosen.push(o); } else missed.push(o);
    });
  all.forEach(o => { if ((o.x.sold || 0) < minS && o.x.std != null) few[o.sl.id] = 1; if (!o.x.inv && minS12 > 0 && (o.x.n12 || 0) < minS12 && o.x.std != null && !few[o.sl.id]) few12[o.sl.id] = 1; if (o.x.chance != null && lowOf(o.x)) low[o.sl.id] = 1; if (o.sl.st !== 'bought' && susOf(o.sl, o.x)) sus[o.sl.id] = 1; if (o.sl.st !== 'bought' && spOut(o.sl, o.x)) spk[o.sl.id] = 1; if (hand && o.x.chance != null && o.sl.st !== 'bought' && offOf(o)) offk[o.sl.id] = offOf(o); });
  return {all, picks, chosen, missed, few, few12, low, sus, spk, offk, hand, blocked, gated, spent, left, cap, per, minS, minS12, minR};
}

/* ---------------- the collector's channel (app.js alChannel / alSend: the collector's door, HMAC-signed with the key) ---------------- */
// THE DOOR (2026-12-19). Until 2026-12-16 this app talked to the collector through ntfy.sh: it posted signed messages to a
// private topic and read the answers there. That day ntfy.sh stopped accepting messages PUBLISHED from other websites'
// pages (an abuse measure, for everybody: HTTP 403), so nothing sent from here arrived. Brett's fix ("I'm okay with
// recommendation 1"): the collector's own door - door.py on the droplet, a small mailbox that speaks the same interface
// (POST /<topic>, GET /<topic>/json?poll=1&since=...), behind Caddy for the certificate. It has two names (two free
// address services for the droplet's one address), tried in turn: the one that answered last goes first.
const DOORS = ['https://165-22-191-104.sslip.io', 'https://165.22.191.104.nip.io'];
let DOOR_AT = 0;
async function doorFetch(path, opt) {
  let err = null;
  for (let k = 0; k < DOORS.length; k++) {
    const i = (DOOR_AT + k) % DOORS.length, ac = new AbortController(), tm = setTimeout(() => ac.abort(), 12000);
    try {
      const r = await fetch(DOORS[i] + path, Object.assign({}, opt || {}, {signal: ac.signal}));
      clearTimeout(tm);
      if (r.status < 500) { DOOR_AT = i; return r; }
      err = new Error('HTTP ' + r.status);
    } catch (e) { clearTimeout(tm); err = e; }
  }
  throw err || new Error('the door did not answer');
}
let AL_T = 0, AL_CHAIN = Promise.resolve();
const nextT = () => { AL_T = Math.max(Date.now(), AL_T + 1); return AL_T; };
async function alChannel() {
  const enc = new TextEncoder();
  const hex = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
  return {topic: 'pc-' + (await hex(KEY + ':alerts-topic')).slice(0, 40),
    key: await crypto.subtle.importKey('raw', enc.encode(await hex(KEY + ':alerts-key')), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign', 'verify'])};
}
async function alSend(msg) {
  const ch = await alChannel(), body = JSON.stringify(msg);
  if (msg && typeof msg.t === 'number' && msg.t > AL_T) AL_T = msg.t;
  const sig = [...new Uint8Array(await crypto.subtle.sign('HMAC', ch.key, new TextEncoder().encode(body)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const run = async () => { const r = await doorFetch('/' + ch.topic, {method: 'POST', body: JSON.stringify({m: body, s: sig})}); if (!r.ok) throw new Error('HTTP ' + r.status); };
  const p = AL_CHAIN.then(run, run); AL_CHAIN = p.catch(() => {}); return p;
}
// why a message did not go: no signal (-> null: the caller says so) - or signal, but the collector's door not answering
// (the droplet down or restarting), or the door answering with a refusal (429 = its ration of messages a minute)
async function sendWhy(e) {
  const m = /^HTTP (4\d\d)$/.exec(String(e && e.message || ''));
  if (m) return 'your collector’s door refused it (' + (m[1] === '429' ? 'too many messages at once' : 'HTTP ' + m[1]) + ') - wait a minute and try again';
  if (navigator.onLine === false) return null;
  try { await fetch(new URL('../hit.html?probe=' + Date.now(), location.href).href, {cache: 'no-store'}); } catch (x) { return null; }   // (the site itself, outside the app's saved copy)
  return 'you have signal, but your collector did not answer (its machine may be restarting) - try again in a minute';
}
// the basket's expected net, likely range and chance (graded_fc.js fcgMonteCarlo) at hold h
function basket(rows, h, n = 2000) {
  const fc = D && D.fc; if (!fc) return null;
  let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const Phi = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
  const wm = Math.sqrt(FC_RHO), wo = Math.sqrt(1 - FC_RHO), tot = new Float64Array(n);
  const P = rows.map(x => x.go != null ? [x.go, tabFor(fc, h, x.g), x.dg] : [x.std, tabFor(fc, h, x.g), x.d]).filter(p => p[1] && p[0] != null);   // each slab at its going price (g44)
  if (!P.length) return null;
  for (let k = 0; k < n; k++) { const zm = gauss(); let s = 0; for (const [std, t, d] of P) { const u = Math.min(0.9995, Math.max(0.0005, Phi(wm * zm + wo * gauss()))); s += netOf(std, draw(fc, t, u), d); } tot[k] = s; }
  const a = Array.from(tot).sort((x, y) => x - y), at = p => a[Math.min(n - 1, Math.floor(p * n))], c = rngC();
  // the predicted net: the slabs' MIDDLE outcomes added up (2026-12-21, g92, as the website's graded_fc.js fcgBasket; from
  // 2026-12-10 to then the averages, a figure the plan usually fell short of at short holds); the draws give the range
  // (Range covers) and the chance
  const mean = P.reduce((s, [std, t, d]) => s + netOf(std, midOf(fc, t), d), 0);
  return {lo: at(1 - c), hi: at(c), mean, p: P.every(p => p[1][6]) ? (mean > 0 ? 1 : 0) : Math.min(capOf(fc), a.filter(v => v > 0).length / n)};
}
/* ---------------- THE READS OF THE SCANS (2026-11-14, Brett: "those readings should also be uploaded to reflect in the app
   itself") ----------------
   Brett opens the scanned slabs' cert pages; the collector matches each page to a card and grade of ours (scans.py) and
   publishes it at once on the channel's scan topic (<channel>-scr) and in scan.bin on the live branch (GitHub's cache
   holds that up to five minutes, so the topic is read too). A slab whose read names a card of ours takes that card and
   always the grader's grade - with no PSA lookup (none of PSA's 100 a day) and for CGC slabs too - so it gets its price,
   its chance and its place in your buys. A slab the read could not place says why on its table. A card you picked or
   confirmed yourself stays yours. Read every 15 s while the app is open, unlocked and holds real slabs - every 2 s while a
   slab scanned in the last few minutes still waits for its read (2026-12-21, after the first show: "I had to wait around
   90 seconds for the results"; most of that was the collector looking once a minute - it has a thread for the scans now -
   and the rest is taken here: a read is on the door a few seconds after the reader saves it, so the app looks that often). */
const SCAN_LIVE = 'https://raw.githubusercontent.com/driftcodedev/biotech-catelog/live/';
const READ_WHY = {'no card': 'Read: not a card in our data (under $50, or one we don’t follow)', several: 'Read: the grader’s name fits more than one of our cards - find it by name', pick: 'Read: the grader’s name fits more than one of our cards - choose the one in your hand',
  differ: 'Read: the name on the slab and the grader’s own card number point to different cards - choose the one in your hand',
  'no grade data': 'Read: our card, but no figures for this grade', 'no grade': 'Read: the cert page shows no grade', 'not pokemon': 'Read: not a Pokémon card', wait: 'Read - waiting for the site’s match index'};
const READS = {map: new Map(Object.entries(LS.get(READS_STORE, {}) || {})), since: '12h', fileB: -1, sync: {}, clearDone: 0, busy: 0, ch: null, last: 0, redraw: false, how: ''};
function readPut(r) {
  if (!r || !r.g || !r.c) return false;
  const k = r.g + ':' + r.c, o = READS.map.get(k);
  if (o && String(o.at || '') > String(r.at || '')) return false;
  if (o && JSON.stringify(o) === JSON.stringify(r)) return false;
  READS.map.set(k, r); return true;
}
function readsSave() {                                   // the newest 3,000 on this phone, for a hall without signal
  const all = [...READS.map.entries()].sort((a, b) => String(b[1].at || '').localeCompare(String(a[1].at || ''))).slice(0, 3000);
  LS.set(READS_STORE, Object.fromEntries(all));
}
// A fetch that cannot hang (2026-12-19). A phone back from sleep, or one that changed networks, can leave a request pending
// for good: readsTick waited on scan.bin with no limit, so one such request stopped every later look for reads until the
// app was closed and opened again - Brett: "after I scan a table ... I have to close out of the app and then reopen it to
// see it". Given up after ms; the whole answer (its body too) is read inside that time.
async function fetchT(url, opt, ms) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), ms || 12000);
  try { const r = await fetch(url, Object.assign({}, opt || {}, {signal: ac.signal})); return {ok: r.ok, status: r.status, buf: await r.arrayBuffer()}; }
  finally { clearTimeout(tm); }
}
async function readsFile(force) {                        // scan.bin, once a minute
  if (!KEY) return false;
  const b = Math.floor(Date.now() / 60000);
  if (!force && READS.fileB === b) return false;
  READS.fileB = b;
  try {
    const res = await fetchT(SCAN_LIVE + 'scan.bin?t=' + (force ? Date.now() : b), {cache: 'no-store'}, 10000);
    if (!res.ok) return false;
    const f = await decryptGz(new Uint8Array(res.buf), KEY);
    let ch = false;
    (f.reads || []).forEach(r => { if (readPut(r)) ch = true; });
    for (const [k, x] of Object.entries(f.sync || {})) if (x && (!READS.sync[k] || x.t > READS.sync[k].t)) READS.sync[k] = x;
    if (f.clear && f.clear.done > READS.clearDone) READS.clearDone = f.clear.done;
    (f.sellers || []).forEach(r => { if (sellerPut(r)) ch = true; });
    (f.tcg || []).forEach(r => { if (tcgPut(r)) ch = true; });
    if (f.ebay && ebTake(f.ebay)) ch = true;
    return ch;
  } catch (e) { return false; }
}
async function readsPoll() {                              // the channel: new reads at once, the website's plan, an erase done
  if (!KEY) return false;
  const ch = READS.ch || (READS.ch = await alChannel()), enc = new TextEncoder();
  const hexBytes = h => new Uint8Array((String(h).match(/../g) || []).map(x => parseInt(x, 16)));
  let lines = [], got = false;
  try {
    const r = await doorFetch('/' + ch.topic + '-scr,' + ch.topic + '/json?poll=1&since=' + READS.since, {cache: 'no-store'});
    if (r.ok) lines = (await Promise.race([r.text(), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 12000))])).split('\n').filter(Boolean);
    READS.how = r.ok ? '' : 'door ' + r.status;
  } catch (e) { READS.how = 'door'; return false; }
  for (const line of lines) {
    try {
      const ev = JSON.parse(line); if (ev.event !== 'message') continue;
      READS.since = ev.id;
      const env = JSON.parse(ev.message); if (!env || !env.m || !env.s) continue;
      if (!await crypto.subtle.verify('HMAC', ch.key, hexBytes(env.s), enc.encode(env.m))) continue;
      const m = JSON.parse(env.m);
      if (m.type === 'reads') (m.r || []).forEach(r => { if (readPut(r)) got = true; });
      else if (m.type === 'seller' && m.r) { if (sellerPut(m.r)) got = true; }
      else if (m.type === 'tcg' && m.r) { if (tcgPut(m.r)) got = true; }
      else if (m.type === 'ebay') { if (ebTake(m)) got = true; }
      else if (m.type === 'gset' && m.src === 'web') { if (!READS.sync.web || m.t > READS.sync.web.t) READS.sync.web = {t: m.t, v: m.v || {}}; }
      else if (m.type === 'cleared') { if ((m.done || 0) > READS.clearDone) { READS.clearDone = m.done; if (LS.get('ssc-clear-asked', 0) && m.done >= LS.get('ssc-clear-asked', 0)) { LS.del('ssc-clear-asked'); toast('scans.csv emptied for the new show.'); } } }
    } catch (e) { continue; }
  }
  return got;
}
function readsApply() {                                   // each real slab with a read: its card and the grader's grade
  if (!D) return false;
  let ch = false;
  for (const sl of slabsArr()) {
    if (sl.demo || !sl.cert) continue;
    const rd = READS.map.get(sl.grader + ':' + sl.cert); if (!rd) continue;
    const mine = sl.how === 'manual' || sl.how === 'confirmed';
    const auth = {src: rd.g, subject: rd.nm || '', brand: rd.st || '', num: rd.no || '', variety: rd.vr || '', grade: rd.gt || '', pop: rd.pop, popHi: rd.ph, est: rd.est, read: rd.at || ''};
    if (JSON.stringify(sl.rd || null) !== JSON.stringify(auth)) { sl.rd = auth; if (!sl.auth || sl.auth.src !== 'psa') sl.auth = Object.assign({}, sl.auth || {}, auth); ch = true; }
    const ok = rd.cid != null && rd.gk && D.cards[String(rd.cid)] && (!rd.why || rd.why === 'no grade data');
    // THE TAP (g36): where the grader's name leaves a choice the read lists the listings it may be (alt; sh = they are
    // on ONE Card Ladder page, so the Card Ladder price is the same whichever) - the slab keeps them for its Choose button
    const alt = (rd.alt || []).filter(c => D.cards[String(c)]), shv = rd.sh ? 1 : 0;
    if (JSON.stringify(sl.alt || []) !== JSON.stringify(alt) || (sl.sh || 0) !== shv) { if (alt.length) { sl.alt = alt; sl.sh = shv; } else { delete sl.alt; delete sl.sh; } ch = true; }
    // THE GRADER'S OWN CARD NUMBER (g38; PSA's spec, CGC's population number - the collector's match): nu 1 = it agrees
    // with the name, 2 = it found the card (a wording new to us, or one of a name's listings), 3 = it names another card
    // than the name does (nothing is guessed: the slab waits for your choice)
    const nu = +rd.nu || 0;
    if ((sl.nu || 0) !== nu) { if (nu) sl.nu = nu; else delete sl.nu; ch = true; }
    if (ok && !mine) {
      if (sl.cid !== rd.cid || sl.gk !== rd.gk || sl.look !== 'ok') { sl.cid = rd.cid; sl.gk = rd.gk; sl.look = 'ok'; sl.how = sl.how === 'spec' && sl.cid === rd.cid ? 'spec' : 'read'; sl.cands = null; sl.lookWhy = null; ch = true; }
      if (sl.rdWhy) { sl.rdWhy = null; ch = true; }
    } else if (ok && mine && rd.gk && sl.cid === rd.cid && sl.gk !== rd.gk) { sl.gk = rd.gk; ch = true; }   // your card, the grader's grade
    else if (!ok && sl.rdWhy !== (rd.why || 'no card')) { sl.rdWhy = rd.why || 'no card'; ch = true; }
  }
  if (ch) { save(); mergeNamed(); }                       // (a slab added by name whose own slab has now been read: one slab)
  return ch;
}
// Slabs still shown as links, scanned lately: their reads are on the way (the cert pages take a few minutes to be read)
const readsDue = () => slabsArr().some(sl => linkOnly(sl) && !sl.rdWhy && Date.now() - (sl.at || 0) < 20 * 60000);
// ... and scanned in the last four minutes: the read is seconds away (a look at the door is one small request to Brett's own machine)
const readsHot = () => slabsArr().some(sl => linkOnly(sl) && !sl.rdWhy && Date.now() - (sl.at || 0) < 4 * 60000);
const readsEvery = () => readsHot() || ebWaiting() ? 1000 : readsDue() ? 5000 : 15000;   // (hot: every second since g36 - it was two)
// the table is drawn again - unless a box on it is being typed in (the redraw would take the keyboard away): then when the box is left
function readsRedraw() {
  if (UI.rec && UI.tab === 'scan') { recDraw(); return; }   // the camera's list: a slab's link becomes its card as soon as it has been read (2026-12-21)
  if (UI.modal || (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) { READS.redraw = true; return; }   // (any tap draws the page again anyway)
  READS.redraw = false; render();
}
document.addEventListener('focusout', () => { if (READS.redraw) setTimeout(() => { if (READS.redraw && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) readsRedraw(); }, 120); });
async function readsTick(force) {
  if (!KEY || !D || (!force && document.visibilityState !== 'visible')) return false;
  if (READS.busy && Date.now() - READS.busy < 45000) return false;   // (a look that never came back gives way after 45 s)
  if (!force && !slabsArr().some(sl => !sl.demo)) return false;
  if (!force && Date.now() - READS.last < readsEvery() - 300) return false;   // every second while a fresh scan waits for its read, every 5 while older ones do, else every 15
  const me = READS.busy = READS.last = Date.now();
  let got = false;
  try {
    if (await readsPoll()) { got = true; readsSave(); if (readsApply()) readsRedraw(); }   // the channel first: seconds
    if (await readsFile(force)) { got = true; readsSave(); }                                 // then scan.bin (GitHub may hold it some minutes)
    if (readsApply()) readsRedraw();
  } catch (e) { /* the next tick */ }
  if (READS.busy === me) READS.busy = 0;
  return got;
}
setInterval(() => readsTick(false), 1000);
// back in front (the phone unlocked, the app switched to), or signal back: look at once instead of at the next tick
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => readsTick(true), 300); });
window.addEventListener('pageshow', () => setTimeout(() => readsTick(true), 300));
window.addEventListener('online', () => setTimeout(() => readsTick(true), 800));
async function readsNow() {                              // the table's Refresh
  const n0 = slabsArr().filter(linkOnly).length;
  toast('Looking for the reads…');
  READS.busy = 0;
  await readsTick(true);
  const n1 = slabsArr().filter(linkOnly).length;
  render();
  toast(n1 < n0 ? (n0 - n1) + ' more slab' + (n0 - n1 === 1 ? '' : 's') + ' read.' + (n1 ? ' ' + n1 + ' still to come.' : '') : READS.how ? 'Could not reach your collector just now (no signal, or it is restarting) - try again in a moment.' : !KEY ? 'Unlock the app first (Show tab).' : 'Nothing new yet: the cert pages are still being read.');
}

/* ---------------- RECORD SHOW (g48, 2026-12-23) ----------------
   Brett: "For the record scans and record purchases, I would like that to be sent to history. In fact, it may be better to
   simply have one button called Record Shows. In the History tab, the records will go there." One button on Buys; one record
   a show: a second tap updates it. (Until g47 two buttons: Record purchases, 2026-11-09, and Record scans, 2026-11-14.)
   ON THE PHONE (IndexedDB 'ssc'): store 'recs' = the show as it was - its tables and slabs, Show's variables, the card data's
   rows of its cards (every grade), those slabs' own sales and cert-page reads - and store 'fc' = the odds of that day's
   card data (shows recorded on one data build share it): what is needed to work the show out again as of that day. A short
   list of the records (ssc-recs) is what History draws from.
   ON THE WEBSITE: History > Pre-Sales Spotcheck (type 'gspot': every slab with a cert) and Recorded Purchases ('gplan':
   every slab marked Bought), both under the record's own id, so an update replaces them there. What could not be sent waits
   (ssc-rec-q) and goes by itself once there is signal. */
const RECS = 'ssc-recs', RECQ = 'ssc-rec-q';
const recName = () => String(S.settings.show || '').trim() || 'Show ' + showNext();
const showNext = () => (+LS.get(SHOW_N, 0) || 0) + 1;
const recList = () => { const L = LS.get(RECS, []); return Array.isArray(L) ? L : []; };
// -- the phone's store: a small wrapper round IndexedDB; RECMEM holds a record this phone could not keep until it is sent
let RDB = null; const RECMEM = new Map();
function rdb() {
  if (!RDB) RDB = new Promise((ok, no) => {
    const q = indexedDB.open('ssc', 1);
    q.onupgradeneeded = () => { q.result.createObjectStore('recs', {keyPath: 'id'}); q.result.createObjectStore('fc'); };
    q.onsuccess = () => { q.result.onversionchange = () => { q.result.close(); RDB = null; }; ok(q.result); };
    q.onerror = () => no(q.error); q.onblocked = () => no(new Error('busy'));
  }).catch(e => { RDB = null; throw e; });
  return RDB;
}
async function rdbDo(store, mode, fn) {
  const d = await rdb();
  return new Promise((ok, no) => { const tx = d.transaction(store, mode), r = fn(tx.objectStore(store)); tx.oncomplete = () => ok(r && r.result); tx.onerror = tx.onabort = () => no(tx.error || new Error('not saved')); });
}
const recGet = async id => RECMEM.get(id) || await rdbDo('recs', 'readonly', o => o.get(id));
// has the show changed since it was recorded (or was it never)? Only its real slabs count, not Show's variables
const recSig = () => { let h = 2166136261; for (const sl of slabsArr().filter(q => !q.demo).sort((a, b) => a.id < b.id ? -1 : 1)) for (const c of JSON.stringify([sl.id, sl.t, sl.cid, sl.gk, sl.st, sl.vd, sl.vp])) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const recStale = () => slabsArr().some(sl => !sl.demo) && !(S.rec && S.rec.sig === recSig());
function recWhyNot() {                                     // why nothing can be recorded now, or null
  if (!slabsArr().some(sl => !sl.demo)) return ['warn', 'Nothing to Record Yet: Scan a Table First (Sample Slabs Are Never Recorded)'];
  if (!KEY) return ['warn', 'Unlock the App First (Show Tab): Recording Needs Your Site Password'];
  if (!D) return ['warn', DSTATE === 'loading' ? 'The Card Data Is Still Loading: Try Again in a Moment' : 'The Card Data Did Not Load (See Show): No Prices to Record Yet'];
  return null;
}
// what the website gets: the figures of the moment, as its own Record Purchases and Add to Pre-Sales Spotcheck send them
function recOut(real, id, day, name) {
  const s = S.settings, fc = D.fc, code = x => [Math.round(x.d * 1000), r2(x.std), r2(x.pc), r2(x.pay), x.chance == null ? null : Math.round(x.chance * 1000), r2(x.net), x.sig == null ? null : x.sig];   // the last: the line's code (the record's model says how to read it)
  const both = {h: s.hold, cap: numSet('capital'), disc: Math.round((s.under / 100) * 10000) / 10000, ship: numSet('ship'), fee: Math.round(FEE * 10000) / 10000, month: fc ? fc.month : '', reg: fc ? regOf(fc) : '', model: fc ? fc.model : '', smp: 0, name};
  const certs = real.filter(sl => sl.cert), spot = certs.length ? {head: Object.assign({src: 'ph', day, minp: s.bar / 100, gate: s.gate ? 1 : 0, minsales: +s.minSales || 0, minsales12: +s.minSales12 || 0, share: Math.round(Math.min(100, 200 / slabsN()) * 10) / 10, spent: 0, holds: [], nall: certs.length}, both),
    slabs: certs.map(sl => { const x = identified(sl) ? calc(sl) : null; return x && x.std != null ? [sl.cid, sl.gk].concat(code(x), [sl.grader, sl.cert]) : [identified(sl) ? sl.cid : null, identified(sl) ? sl.gk : null, Math.round((sl.vd != null ? sl.vd : s.under) * 10), null, null, null, null, null, null, sl.grader, sl.cert]; })} : null;
  const got = real.filter(sl => sl.st === 'bought'), xs = got.filter(identified).map(calc).filter(x => x.std != null && x.pay > 0);
  const plan = xs.length ? {head: Object.assign({spent: r2(xs.reduce((a, x) => a + x.pay, 0)), rng: Math.round(rngC() * 100), holds: [1, 2, 3, 4, 5, 6].map(h => { const mc = basket(xs, h); return mc ? [r2(mc.mean), r2(mc.lo), r2(mc.hi), Math.round(mc.p * 1000) / 1000] : null; })}, both), slabs: xs.map(x => [x.sl.cid, x.sl.gk].concat(code(x)))} : null;
  return {spot, plan, xs, got: got.length};
}
const fcKeyOf = d => String(d.built || '') + '|' + ((d.fc && d.fc.month) || '');
// a record's figures for the list: what the bought slabs cost and were predicted to net, with the basket's range
const recPred = xs => { const mc = xs.length ? basket(xs, +S.settings.hold || 0) : null; return {pay: r2(xs.reduce((a, x) => a + x.pay, 0)), net: r2(xs.reduce((a, x) => a + (x.net || 0), 0)), lo: mc ? r2(mc.lo) : null, hi: mc ? r2(mc.hi) : null, rng: Math.round(rngC() * 100)}; };
async function recordShow(name) {                          // -> true once this phone has the record (the website's part may still wait)
  const why = recWhyNot(); if (why) { UI.recMsg = why; render(); return false; }
  const real = slabsArr().filter(sl => !sl.demo).sort((a, b) => a.at - b.at), old = S.rec || S.recWas || null, now = nextT(), id = old ? old.id : now, day = old ? old.day : todayStr(), nm = String(name || recName()).slice(0, 80);
  const O = recOut(real, id, day, nm), s = S.settings, ship = numSet('ship');
  const cids = new Set(real.filter(sl => sl.cid != null).map(sl => sl.cid)), pick = (o, ks) => { const r = {}; for (const k of ks) if (o && o[k] != null) r[k] = o[k]; return r; };
  const certs = {}, reads = {};
  for (const sl of real) if (sl.cert) { const k = (sl.grader === 'cgc' ? 'c' : 'p') + sl.cert, c = CS && CS.certs[k], rd = READS.map.get(sl.grader + ':' + sl.cert); if (c) certs[k] = c; if (rd) reads[sl.grader + ':' + sl.cert] = rd; }
  const fcKey = fcKeyOf(D);
  const rec = JSON.parse(JSON.stringify({id, name: nm, day, t: now, settings: s, tables: S.tables.filter(t => !String(t.id).startsWith('d') || real.some(sl => sl.t === t.id)), slabs: Object.fromEntries(real.map(sl => [sl.id, sl])), marks: pick(S.marks, [...cids].map(String)),
    d: {v: D.v, built: D.built, lastm: D.lastm, gk: D.gk, rows: D.rows.filter(r => cids.has(r[0])), cards: pick(D.cards, [...cids].map(String)), sig: pick(D.fc && D.fc.sig, [...cids].map(String)), fcKey, spk: D.spk || null}, cs: CS ? {gk: CS.gk, certs} : null, reads,
    out: {spot: O.spot, plan: O.plan, del: !O.plan && !!(old && old.plan)}, rev: now}));
  let kept = '';
  try {
    if (D.fc && !(await rdbDo('fc', 'readonly', o => o.count(fcKey)))) { const f = Object.assign({}, D.fc); delete f.sig; delete f.pct; await rdbDo('fc', 'readwrite', o => o.put(f, fcKey)); }
    await rdbDo('recs', 'readwrite', o => o.put(rec)); RECMEM.delete(id);
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  } catch (e) { RECMEM.set(id, rec); kept = String((e && e.message) || e); }
  { const w = RW.get(String(id)); if (w) clearTimeout(w.tm); RW.delete(String(id)); }   // (opened from History meanwhile: read again)
  LS.set(RECS, [Object.assign({id, name: nm, day, t: now, hold: +s.hold || 0, ship, n: real.length, tn: rec.tables.length, nb: O.got, pred: recPred(O.xs), kept: kept ? 0 : 1}, recLists())].concat(recList().filter(q => q.id !== id)).sort((a, b) => b.id - a.id));
  const again = !!S.rec; delete S.recWas;
  S.rec = {id, t: now, day, name: nm, sig: recSig(), plan: !!O.plan}; save();
  if (!old) LS.set(SHOW_N, showNext());
  LS.set(RECQ, (LS.get(RECQ, []) || []).filter(q => q[0] !== id).concat([[id, now]]));
  const out = O.got - O.xs.length, wait = real.filter(linkOnly).length;
  const say = (again ? 'Record Updated' : 'Recorded · It Is in History') + (out ? ' · ' + out + ' Bought Slab' + (out > 1 ? 's' : '') + ' Without a Card or Price Left Out' : '') +
    (wait ? ' · ' + wait + ' Slab' + (wait > 1 ? 's' : '') + ' Still a Link Only: Record Again Once Read' : '') + (kept ? ' · This Phone Could Not Keep It (' + kept + '): It Goes to the Website Only' : '');
  UI.recMsg = ['ok', say]; render();
  recFlush().then(ok => { if (!S.rec || S.rec.t !== now || !UI.recMsg) return; UI.recMsg = ['ok', say + (ok ? '' : ' · The Website Gets It Once Your Collector Is Reached')]; if (UI.tab === 'plan') render(); });
  return true;
}
/* A RECORD REMOVED (g55, 2026-12-23; Brett: "We need a remove record option. And a pop-up that says are you sure", and of the
   website's Archive: "we don't need to move it to archives after removal"): it comes off THIS PHONE only - the list, the phone's
   store, what still waited to be sent -, and nothing is sent: the website's copy stays as it is (its own Archive and Delete are
   there). The show still on Tables stays, and counts as not recorded; recorded again it takes the same id (S.recWas), so the
   website has one record of it, not two. The sample record hides until the sample show is loaded again. */
function recRemove(id) {                                   // -> its name, or '' when there was none
  id = String(id);
  const w = RW.get(id); if (w) { clearTimeout(w.tm); w.tm = 0; w.off = true; } RW.delete(id);
  for (const k of Object.keys(HIST.sub)) if (k.startsWith(id + ':')) delete HIST.sub[k]; LS.set(HIST_OPEN, HIST);
  if (id === 'demo') { LS.set(REC_DEMO, {off: 1}); return 'the Sample Show'; }
  const q = recList().find(r => String(r.id) === id); if (!q) return '';
  LS.set(RECS, recList().filter(r => String(r.id) !== id)); LS.set(RECQ, (LS.get(RECQ, []) || []).filter(x => String(x[0]) !== id)); RECMEM.delete(+id);
  if (S.rec && String(S.rec.id) === id) { S.recWas = {id: S.rec.id, day: S.rec.day, plan: !!S.rec.plan}; S.rec = null; UI.recMsg = null; save(); }
  rdb().then(d => { const tx = d.transaction(['recs', 'fc'], 'readwrite'), R = tx.objectStore('recs'), F = tx.objectStore('fc');   // and that day's odds, once no other record needs them
    R.delete(+id); const a = R.getAll(), k = F.getAllKeys(); k.onsuccess = () => { const used = new Set(a.result.map(r => r.d && r.d.fcKey)); for (const x of k.result) if (!used.has(x)) F.delete(x); }; }).catch(() => {});
  return q.name;
}
async function recParts(type, id, head, slabs, per) {      // a set in parts; a part refused for its pace (429) waits and tries again
  const n = Math.max(1, Math.ceil(slabs.length / per));
  for (let k = 0; k < n; k++) for (let tries = 0; ; tries++) {
    try { await alSend(Object.assign({type, t: nextT(), id, k, n, s: slabs.slice(k * per, (k + 1) * per)}, k ? {} : head)); break; }
    catch (e) { if (tries >= 6 || !/^HTTP 429/.test(String((e && e.message) || ''))) throw e; await new Promise(r => setTimeout(r, 6000)); }
  }
}
// the records the website has not had yet, oldest first: right after Record Show, at the start, on signal back, every minute
let RECQ_ON = null;
function recFlush() {
  if (!RECQ_ON) RECQ_ON = (async () => {
    for (let i = 0; i < 40; i++) {                          // (a stop, should this phone ever fail to write the shorter list)
      const q = (LS.get(RECQ, []) || [])[0]; if (!q) return true;
      if (!KEY || navigator.onLine === false) return false;
      try {
        const r = await recGet(q[0]);
        if (r && r.out) {
          if (r.out.spot) await recParts('gspot', r.id, r.out.spot.head, r.out.spot.slabs, 40);
          if (r.out.plan) await recParts('gplan', r.id, r.out.plan.head, r.out.plan.slabs, 20);
          else if (r.out.del) await alSend({type: 'gplan_del', t: nextT(), id: r.id});
        }
        LS.set(RECQ, (LS.get(RECQ, []) || []).filter(x => !(x[0] === q[0] && x[1] === (r ? r.rev : q[1]))));   // (recorded again meanwhile: that one still goes)
        if (!r || r.rev !== q[1]) LS.set(RECQ, (LS.get(RECQ, []) || []).filter(x => !(x[0] === q[0] && x[1] <= q[1])));
      } catch (e) { return false; }
    }
    return false;
  })().finally(() => { RECQ_ON = null; });
  return RECQ_ON;
}

/* ---------------- A RECORDED SHOW, OPENED (g49, 2026-12-23) ----------------
   Brett: "I'd like to see predicted and actual for all to buys and what was actually purchased. For to buys.. we assume infinite
   money and that all of the top buys were purchased. And then when I click the top buys or the purchases ... It shows all of the
   cards predicted and actual percent roi and the actual dollar net. And if I click the card it opens in the same way as the cards
   on the tables tab does. And in there I can change the variables in case I mistaken recorded buying for wrong price."
   THE SHOW AS IT WAS (RW: the records read back, by id): its tables, slabs and Show's variables, the card data's rows of its
   cards and that day's odds. inRec(w, fn) runs fn with S, D, IDX standing for it, so calc, plan and the sheet work it out by
   the same code as on the day; outRec(fn), from inside, runs fn on the app's own again. fn never waits for anything: the two
   are swapped only while it runs.
   TO BUY = plan(true) at the show's own variables: every slab that passed, money without end, the bought ones judged like the
   rest (so a slab can be in both lists). BOUGHT = marked Bought, with a card and a price. Both are kept in the list of records
   (buy / got, one recItem a slab), so History needs the record itself only to open a slab. A record from g48 has neither yet:
   recUpgrade reads it back once and works them out.
   A CHANGE on the sheet (the price, the status) goes into the record: its figures at once, the phone's store within half a
   second, the website a few seconds after the last one (the same id: it replaces the record there). When it is the show still
   on the Tables tab, the same slab there gets the same change - or the next Record Show would put the old price back. */
const REC_DEMO = 'ssc-rec-demo', REC_KEYS = ['st', 'vd', 'vp', 'vpTxt', 'mode', 'pkOk', 'spOk', 'basis', 'soff', 'nr', 'smed', 'sidx', 'imp'];
const RW = new Map(), RWQ = new Map();
let RW_ON = null, RW_LIVE = null;                          // the record standing in now; what it stands in for
function inRec(w, fn) {
  if (!w || RW_ON) return fn();
  const live = {S, D, IDX, map: READS.map}, m = READS.map, rd = (w.rec && w.rec.reads) || {};
  RW_LIVE = live; RW_ON = w; S = w.S; if (!w.demo) { D = w.D; IDX = w.IDX; READS.map = {get: k => m.get(k) || rd[k]}; }
  try { return fn(); } finally { S = live.S; D = live.D; IDX = live.IDX; READS.map = live.map; RW_ON = null; RW_LIVE = null; }
}
function outRec(fn) {
  if (!RW_ON) return fn();
  const w = RW_ON, live = RW_LIVE, in_ = {S, D, IDX, map: READS.map};
  RW_ON = null; RW_LIVE = null; S = live.S; D = live.D; IDX = live.IDX; READS.map = live.map;
  try { return fn(); } finally { RW_ON = w; RW_LIVE = live; S = in_.S; D = in_.D; IDX = in_.IDX; READS.map = in_.map; }
}
// the slab of a record whose sheet is open: {w, sl, id} or null
function recOn() {
  const m = UI.card ? null : /^rec:([^:]+):(.+)$/.exec(UI.sheet || ''), w = m && RW.get(m[1]), sl = w && w.S.slabs[m[2]];
  return sl ? {w, sl, id: m[1]} : null;
}
function recWorld(id) {                                    // -> the record read back (null: this phone has it no more)
  id = String(id);
  if (id === 'demo') return Promise.resolve(demoWorld());
  if (RW.has(id)) return Promise.resolve(RW.get(id));
  if (!RWQ.has(id)) RWQ.set(id, (async () => {
    const r = await recGet(+id); if (!r) return null;
    let f = null; try { f = await rdbDo('fc', 'readonly', o => o.get(r.d.fcKey)); } catch (e) { /* below */ }
    if (!f && D && D.fc && fcKeyOf(D) === r.d.fcKey) f = D.fc;
    const d = Object.assign({}, r.d, {fc: f ? Object.assign({}, f, {sig: r.d.sig || {}}) : null});
    const w = {id, rec: r, S: {settings: Object.assign({}, DEFAULTS, {recent: 1, cut: 1}, r.settings), tables: r.tables || [], slabs: r.slabs || {}, marks: r.marks || {}, seq: 1}, D: d, IDX: buildIdx(d)};
    RW.set(id, w); return w;
  })().finally(() => RWQ.delete(id)));
  return RWQ.get(id);
}
// one slab of a list: [slab, card (an invented sample: -1 - its place in the samples), the grade it is priced as, paid, predicted net, CL price, "price looks fine",
// the last sales its price was moved toward [how many, median, index] (g85; 0 or none: the CL value)]
const recItem = x => [x.sl.id, x.inv ? -1 - x.sl.c : x.sl.cid, x.down || x.gk, r2(x.pay), r2(x.net), r2(x.std), x.sl.pkOk || 0, cut2() && x.sel === 'sales' ? [x.mn, +x.med, +x.ix] : 0];
function recLists() {                                      // To buy and Bought of the show standing (the app's, or inside inRec a record's)
  const mine = o => RW_ON && RW_ON.demo ? true : !o.sl.demo, P = plan(true);
  return {buy: P.chosen.filter(mine).map(o => recItem(o.x)), red: P.blocked.filter(mine).length, got: P.all.filter(o => mine(o) && o.sl.st === 'bought' && identified(o.sl) && o.x.std != null && o.x.pay > 0).sort((a, b) => a.sl.at - b.sl.at).map(o => recItem(o.x))};
}
const recSet = (id, o) => LS.set(RECS, recList().map(q => String(q.id) === String(id) ? Object.assign({}, q, o) : q));
const RECUP = new Set();
function recUpgrade(q) {                                   // a record from before g49: its two lists, worked out once
  if (RECUP.has(q.id)) return; RECUP.add(q.id);
  recWorld(q.id).then(w => { recSet(q.id, w && w.D.fc ? inRec(w, recLists) : {gone: 1}); if (UI.tab === 'hist' && !UI.sheet) render(); }).catch(() => { setTimeout(() => RECUP.delete(q.id), 30000); });
}
// what a list's slabs would make sold today: each at what the app expects it to go for now (the going price - what its
// prediction was read at, too), less eBay's fee, the shipping and what was paid. {net, out} or null
function itemNow(q, it) {
  const [sid, cid, gk, pay, , , ok, by] = it; let go = null;
  if (cid < 0) { const x = calc({demo: true, c: -1 - cid, st: 'bought', vp: pay}); go = x.go * demoDrift(-1 - cid); }
  else { if (!D || !IDX || !gk) return null; go = calc({id: sid, cid, gk, grader: String(gk).split('|')[0], look: 'ok', st: 'bought', vp: pay, pkOk: ok || undefined, ...(by ? {nr: by[0], smed: by[1], sidx: by[2]} : {basis: 'value'})}).go; if (q.demo && go != null) go *= demoDrift(cid % 9973); }
  return go == null || !(pay > 0) ? null : {net: go * (1 - FEE) - q.ship - pay, out: pay + q.ship};
}
function listFigs(q, L) {                                  // a list added up: {n, pay, pred (ROI), now (ROI), net}
  const o = {n: L.length, pay: 0, pred: null, now: null, net: null}; let pn = 0, po = 0, an = 0, ao = 0;
  for (const it of L) { o.pay += it[3] || 0; if (it[4] != null) { pn += it[4]; po += it[3] + q.ship; } const x = itemNow(q, it); if (x) { an += x.net; ao += x.out; } }
  if (po > 0) o.pred = pn / po; if (ao > 0) { o.now = an / ao; o.net = an; }
  return o;
}
// -- a change on the sheet of a record's slab
function recAct(R, a, ds) {
  const {w, sl} = R, was = recSnap(sl);
  inRec(w, () => {
    if (a === 'mode') sl.mode = ds.v;
    else if (a === 'pct') setPct(sl, parseFloat(ds.v));
    else if (a === 'pctstep') setPct(sl, Math.round(calc(sl).db * 1000) / 10 + parseFloat(ds.d));
    else if (a === 'basis') setBasis(sl, ds.v);
    else if (a === 'resetask') { sl.vd = null; sl.vp = null; sl.vpTxt = null; }
    else if (a === 'st') stSet(sl, ds.v);
    else if (a === 'pkok') { const x = calc(sl); if (x.pk && !pkOk(sl, x)) sl.pkOk = {s: x.std, c: x.pk[1].map(q => q[0]).join(','), t: Date.now()}; else delete sl.pkOk; }
    else if (a === 'spok') { const x = calc(sl); if (x.spl === 2 && !spOk(sl, x)) sl.spOk = {s: x.std, l: x.spl, t: Date.now()}; else delete sl.spOk; }
  });
  recEdited(R, was);
}
function recType(R, k, v) {                                // the % or the price, typed
  const sl = R.sl, was = recSnap(sl), n = parseFloat(k === 'pct' ? v.replace(',', '.') : v.replace(/[$,\s]/g, ''));
  if (k === 'pct') { if (!isFinite(n)) return; sl.vd = Math.max(0, Math.min(60, n)); sl.vp = null; sl.vpTxt = null; }
  else { if (!(isFinite(n) && n > 0)) return; sl.vpTxt = v; sl.vp = n; sl.vd = null; }   // (an emptied box changes nothing until a price is in it)
  if (sl.st === 'new') sl.st = 'asked';
  recEdited(R, was); paintSheetNumbers();
}
const REC_ACT = new Set(['mode', 'pct', 'pctstep', 'resetask', 'st', 'pkok', 'spok', 'basis']);
const recSnap = sl => REC_KEYS.map(k => JSON.stringify(sl[k]));
function recEdited(R, was) {
  const {w, sl} = R, now = recSnap(sl), ch = REC_KEYS.filter((k, i) => now[i] !== was[i]); if (!ch.length) return;
  if (w.demo) { LS.set(REC_DEMO, w.rec); return; }
  if (S.rec && String(S.rec.id) === w.id) {                // the show still on Tables: the same slab there too
    const l = S.slabs[sl.id];
    if (l && l.cid === sl.cid) { const same = S.rec.sig === recSig(); for (const k of ch) if (sl[k] === undefined) delete l[k]; else l[k] = JSON.parse(JSON.stringify(sl[k])); if (same) S.rec.sig = recSig(); save(); }
  }
  inRec(w, () => { const got = slabsArr().filter(q => q.st === 'bought'), xs = got.filter(identified).map(calc).filter(x => x.std != null && x.pay > 0); recSet(w.id, Object.assign({nb: got.length, pred: recPred(xs)}, recLists())); });
  clearTimeout(w.tm); w.tm = setTimeout(() => recKeep(w), 500);
}
let RECKEEP_T = 0;
async function recKeep(w) {                                // the changed record into the phone's store, and on to the website
  if (w.off) return;                                       // (removed meanwhile)
  clearTimeout(w.tm); w.tm = 0;
  const r = w.rec, had = r.out || {}, O = inRec(w, () => recOut(slabsArr().sort((a, b) => a.at - b.at), r.id, r.day, r.name));
  r.rev = nextT(); r.out = {spot: O.spot, plan: O.plan, del: !O.plan && !!(had.plan || had.del)};
  if (O.plan && S.rec && S.rec.id === r.id) { S.rec.plan = true; save(); }
  const rec = JSON.parse(JSON.stringify(r));
  LS.set(RECQ, (LS.get(RECQ, []) || []).filter(q => q[0] !== r.id).concat([[r.id, r.rev]]));
  try { await rdbDo('recs', 'readwrite', o => o.put(rec)); RECMEM.delete(r.id); } catch (e) { RECMEM.set(r.id, rec); }
  clearTimeout(RECKEEP_T); RECKEEP_T = setTimeout(() => recFlush().then(() => { if (UI.tab === 'hist' && !UI.sheet && !UI.modal) render(); }), 4000);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) for (const w of RW.values()) if (w && w.tm) recKeep(w); });   // the app put away right after a change
/* THE SAMPLE RECORD (g49; Brett: "for the sample show... I would like it to populate with sample record"). While the sample show is
   on the phone (its slabs on Tables), History has a record of a sample show of three weeks before: the same cards, a few
   of them bought (at minimums low enough to pass some), each price moved a little since (invented too, the same every time). It opens and changes like any record, is
   kept on this phone only, is never sent, and goes with the sample show. */
const demoDrift = c => { const r = mulberry(9100 + c * 37); return 1.06 + ((r() + r() + r()) / 3 - 0.5) * 0.9; };
function demoWorld() {
  if (RW_ON) return RW.get('demo') || null;
  if (!slabsArr().some(sl => sl.demo)) { if (RW.has('demo') || LS.get(REC_DEMO, null)) { RW.delete('demo'); LS.del(REC_DEMO); } return null; }
  const c = RW.get('demo'), real = !!(D && IDX); if (c && (c.rec.real || !real)) return c;
  let r = LS.get(REC_DEMO, null); if (r && r.off) return null;   // removed by hand (recRemove): back with the next Load Sample Show
  // (made again once the card data is there; v 3, g61: the sample record is a show under the rule since g59 - Brett, of the shows
  // recorded before: "we don't need them ... We just need to update the load sample so that the sample shows it" - every kind
  // ticked and a Min ROI of 5%, so its To Buy and its rows show each slab's Total ROI at work)
  if (!r || r.v !== 3 || !r.slabs || (real && !r.real)) {
    const d = demoState(real), back = 23 * 864e5;
    for (const t of d.tables) t.at -= back;
    for (const sl of Object.values(d.slabs)) sl.at -= back;
    r = {v: 3, real, id: 'demo', t: Date.now() - back, name: 'Sample Show', settings: Object.assign({}, DEFAULTS, {hold: 3, under: 12, minRoi: 5, kmode: 'hand', kinds: 8191, rule: 2}), tables: d.tables, slabs: d.slabs};
    const w0 = {id: 'demo', demo: true, rec: r, S: {settings: r.settings, tables: r.tables, slabs: r.slabs, marks: {}, seq: 1}};
    inRec(w0, () => plan(true).chosen.map(o => o.sl).filter((sl, i) => i % 3 === 0)).forEach(sl => { sl.st = 'bought'; });
    LS.set(REC_DEMO, r);
  }
  const w = {id: 'demo', demo: true, rec: r, S: {settings: r.settings, tables: r.tables, slabs: r.slabs, marks: {}, seq: 1}};
  RW.set('demo', w); return w;
}
function demoRec() {                                       // its row in the list
  const w = demoWorld(); if (!w) return null;
  const L = Object.values(w.rec.slabs), s = w.rec.settings;
  return Object.assign({id: 'demo', demo: true, at: w.rec.t, name: w.rec.name, hold: s.hold, ship: +s.ship, n: L.length, nb: L.filter(sl => sl.st === 'bought').length}, inRec(w, recLists));
}

/* ---------------- YOUR PLAN, PHONE <-> WEBSITE (2026-11-14, Brett: "a sync from phone button [on the website] and then ... the
   mobile app have a sync from website button"; "only sync values reset, and do so by midnight") ----------------
   Every change to Your Plan here goes to the collector ({type: 'gset', src: 'ph'}) for the website's Sync from phone; Sync
   from website copies the website's capital, hold, % under, shipping, bar, Slabs to buy and gate here. Those boxes keep the
   website's values until midnight, then go back to what they were; one you change by hand is yours again at once. */
const PLAN_KEYS = ['capital', 'hold', 'under', 'ship', 'bar', 'slabs', 'gate', 'minRoi', 'minSales', 'minSales12', 'order', 'kmode', 'kinds'];   // slabs: Slabs to buy (2026-12-21; share and minNet went)   // kmode / kinds: the Kinds pop-up's By minimums or By hand, and the ticked kinds (2026-12-20);   // minSales: the website has the box too since 2026-11-23; order / rng: Buy first and Range covers (2026-12-10)
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
let GSET_T = 0;
function planOut() { const s = S.settings; return {capital: numSet('capital'), hold: s.hold, under: s.under, ship: numSet('ship'), bar: s.bar, slabs: slabsN(), gate: !!s.gate, minSales: +s.minSales || 0, minSales12: +s.minSales12 || 0, minRoi: +s.minRoi || 0, order: s.order === 'chance' ? 'chance' : 'money', kmode: kHand() ? 'hand' : 'min', kinds: kMask()}; }
function gsetSoon(now) {
  clearTimeout(GSET_T);
  GSET_T = setTimeout(() => { if (!KEY) return; alSend({type: 'gset', t: nextT(), src: 'ph', v: planOut()}).then(() => LS.set(GSET_DAY, todayStr())).catch(() => {}); }, now ? 50 : 2000);
}
function planChanged(k) {                                 // a box changed by hand: it is yours again, and the website hears of it
  const sy = LS.get(SYNC_STORE, null);
  if (sy && sy.vals && k in sy.vals) { delete sy.vals[k]; if (Object.keys(sy.vals).length) LS.set(SYNC_STORE, sy); else LS.del(SYNC_STORE); }
  gsetSoon();
}
async function syncFromWebsite() {
  if (!KEY) return toast('Unlock the app first (Show tab).');
  UI.syncMsg = ['', 'Looking for the Website’s Plan…']; render();
  try { await readsFile(true); await readsPoll(); } catch (e) { /* what is known so far */ }
  const w = READS.sync.web;
  if (!w || !w.v) { UI.syncMsg = ['warn', 'No Plan Yet: Open the Website’s Forecast Tab Once']; return render(); }
  const s = S.settings, sy = LS.get(SYNC_STORE, null), prev = sy && sy.day === todayStr() ? sy.prev : {}, vals = {};
  for (const k of PLAN_KEYS) {
    if (w.v[k] === undefined || w.v[k] === null) continue;
    // (g59) the kinds are picked one way here: a website plan By hand brings its ticks but no minimum ROI (it has none in
    // force); one By minimums brings its minimum ROI, and its kinds are ticked from its two minimums below
    if (k === 'kmode' || (k === 'minRoi' && w.v.kmode === 'hand') || (k === 'kinds' && w.v.kmode !== 'hand')) continue;
    if (!(k in prev)) prev[k] = s[k];
    const v = k === 'gate' ? !!w.v[k] : k === 'order' ? (w.v[k] === 'chance' ? 'chance' : 'money') : k === 'kmode' ? (w.v[k] === 'hand' ? 'hand' : 'min') : k === 'kinds' ? (Math.round(+w.v[k]) || 0) & 8191 : k === 'slabs' ? Math.max(1, Math.min(999, Math.round(+w.v[k]) || 10)) : k === 'hold' ? Math.min(6, Math.max(0, Math.round(+w.v[k]))) : k === 'capital' || k === 'ship' ? String(+w.v[k]) : +w.v[k];
    s[k] = v; vals[k] = v;
  }
  if (w.v.kmode !== 'hand') { delete s.kpend; const st = kindStats(); if (st) { if (!('kinds' in prev)) prev.kinds = s.kinds; s.kinds = kindMask(st, k => k.meets); vals.kinds = s.kinds; } }
  LS.set(SYNC_STORE, {day: todayStr(), vals, prev, t: w.t}); save();
  UI.syncMsg = ['ok', 'Website Plan of ' + new Date(w.t).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) + ' · Until Midnight'];
  render();
}
function syncExpire() {                                   // midnight: the synced boxes go back to what they were
  const sy = LS.get(SYNC_STORE, null);
  if (!sy || sy.day === todayStr()) return;
  for (const k of Object.keys(sy.vals || {})) if (sy.prev && k in sy.prev) S.settings[k] = sy.prev[k];
  LS.del(SYNC_STORE); UI.syncMsg = null; save();
  if (!UI.rec || UI.tab !== 'scan') render();
}
setInterval(syncExpire, 60000);
setTimeout(syncExpire, 0);

// Review's answer for the whole card (Card Ladder's card = PriceCharting's?), as the website's Review sends it
async function sendMark(cid, v) {
  const c = D && D.cards[String(cid)]; if (!c || !KEY) return;
  S.marks[cid] = v; save(); render();
  try { await alSend({type: 'gmark', t: nextT(), c: cid, g: 'card', p: c[5] || '', v, reason: null, note: null}); toast('Sent to the website.'); }
  catch (e) { const w = await sendWhy(e); toast(w ? 'Kept on this phone, not sent: ' + w + '.' : 'Not sent (no signal) - kept on this phone.'); }
}
// scans.csv (Brett: "when I scan a barcode, the link will appear in the CSV file"): every real slab read is queued here
// and sent as {type: 'scan', t, c: [[grader, cert], ...]}; the collector turns each into its PSA / CGC cert link and adds
// the new ones to card-data's data/scans/scans.csv. Kept on the phone until sent (no signal, or locked: sent later).
const scanLink = (g, c) => g === 'cgc' ? 'https://www.cgccards.com/certlookup/' + c + '/' : 'https://www.psacard.com/cert/' + c + '/psa';   // (scans.csv's own links)
// LINKS ONLY (g15b, 2026-11-11; Brett: "use the record button and scan the codes. Duplicates obviously shouldn't be
// recorded ... I don't want these scans to be the things to be read yet ... just show the links and they're hyperlinked,
// the same format, and then they just go into scans.csv. I'll open scans.csv and verify that they are correct"): a slab
// read is listed on its table as its cert link, scans.csv's link with the cert as its text, until the reader has read its
// cert page (readsApply names it then). The phone asks PSA nothing itself: Show's "Look slabs up" switch and its PSA API
// code went on 2026-12-22 (g47). A cert is read once per show (a second read at any table is a duplicate).
const linkOnly = sl => !sl.demo && sl.look === 'queued';
const scanWaiting = sl => { const q = LS.get(SCANQ, []), from = q.map(isClr).lastIndexOf(true) + 1; return q.slice(from).some(x => x[0] === sl.grader && x[1] === sl.cert); };
function linkRowHtml(sl) {
  const w = scanWaiting(sl);
  return '<div class="lrow" data-id="lk-' + esc(sl.id) + '"><span class="tag t-look">' + esc(String(sl.grader || '').toUpperCase()) + '</span><a href="' + esc(scanLink(sl.grader, sl.cert)) + '" target="_blank" rel="noopener">' + esc(sl.cert) + '</a>' +
    '<span class="small ' + (w ? 'muted' : 'up') + '">' + (w ? (KEY ? 'waiting to send' : 'unlock to send') : 'sent to scans.csv') + '</span>' +
    (sl.rdWhy ? '<span class="small muted" style="flex-basis:100%">' + esc(sl.rdWhy === 'several' && (sl.alt || []).length ? (sl.nu === 3 ? READ_WHY.differ : READ_WHY.pick) : READ_WHY[sl.rdWhy] || sl.rdWhy) + '</span>' : '') +
    (sl.rdWhy === 'several' && (sl.alt || []).length ? '<button class="btn sm primary" style="flex-basis:100%" data-a="npick" data-id="' + esc(sl.id) + '">Choose the card (' + sl.alt.length + ')</button>' : '') +
    (soldHint(sl) ? '<span class="small" style="flex-basis:100%">' + esc(soldHint(sl)) + '</span>' : '') + '</div>';
}
let SCAN_SEND_T = 0, SCAN_SENDING = false, SCAN_STUCK = false;   // stuck: the last try to send found no way out (g47: Show says so then, and only then)
// Start a new show puts ['__clear__', t] in the queue (2026-11-14): sendScans sends what came before it, then the erase
// ({type: 'scan_clear'}), then what came after - so the last show's slabs can never land in the new show's scans.csv
const isClr = x => x[0] === '__clear__';
// SLABS GO OUT WHILE THE CAMERA IS STILL ON (2026-12-21, g35; Brett: "Yes, send slabs while the camera is still on, as often
// as you like" - the reader, once open, looks at scans.csv every second or two and opens new links straight away). A slab
// is sent SCAN_SEND_MS after it was read - a second, so slabs read together travel together - and never later than
// SCAN_SEND_MAX_MS after the first one still waiting, however fast the next ones follow. So the reader works on a table
// while it is still being scanned, and the camera's list fills in with the cards as they are read. (It was "8 s after the
// last slab", which during a steady sweep meant: at Stop.) g36, the same evening (Brett: "I want this scans to be read as
// quickly as possible"): a third of a second, and no later than a second and a half - the reader takes new links one
// at a time by the direct lane now, so nothing is gained by waiting for a few to travel together.
const SCAN_SEND_MS = 300, SCAN_SEND_MAX_MS = 1500;
let SCAN_FIRST = 0;                          // when the oldest slab now waiting was read (0: none is waiting)
function queueScan(grader, cert) {
  const q = LS.get(SCANQ, []), from = q.map(isClr).lastIndexOf(true) + 1;
  if (!q.slice(from).some(x => x[0] === grader && x[1] === cert)) { q.push([grader, cert]); LS.set(SCANQ, q); }
  if (!SCAN_FIRST) SCAN_FIRST = Date.now();
  scheduleScanSend(Math.max(0, Math.min(SCAN_SEND_MS, SCAN_FIRST + SCAN_SEND_MAX_MS - Date.now())));
}
function scheduleScanSend(ms) { clearTimeout(SCAN_SEND_T); SCAN_SEND_T = setTimeout(sendScans, ms == null ? SCAN_SEND_MS : ms); }
async function sendScans() {
  SCAN_FIRST = 0;                              // (a send under way takes the new ones with it: its loop reads the queue again)
  if (SCAN_SENDING || !KEY) return;
  if (!LS.get(SCANQ, []).length) return;
  SCAN_SENDING = true;
  try {
    for (;;) {                                 // in order: a show's slabs, its erase, the next show's slabs
      const q = LS.get(SCANQ, []); if (!q.length) break;
      if (isClr(q[0])) { await alSend({type: 'scan_clear', t: nextT()}); LS.set(SCANQ, LS.get(SCANQ, []).filter(x => !(isClr(x) && x[1] === q[0][1]))); continue; }
      const cut = q.findIndex(isClr), part = q.slice(0, Math.min(80, cut < 0 ? q.length : cut));   // ntfy carries about 4 KB a message
      await alSend({type: 'scan', t: nextT(), c: part});
      LS.set(SCANQ, (() => { const now = LS.get(SCANQ, []); let n = part.length; return now.filter(x => !(n > 0 && !isClr(x) && part.some(y => y[0] === x[0] && y[1] === x[1]) && n--)); })());
      LS.set(SCANN, (+LS.get(SCANN, 0) || 0) + part.length);
    }
    SCAN_STUCK = false;
  } catch (e) { SCAN_STUCK = true; scheduleScanSend(30000); }    // no signal: again in half a minute
  SCAN_SENDING = false;
  const el = $('scans-line'); if (el) { el.innerHTML = scansLine(); oneLine(); }
  // (a table's link list says which went: drawn again, unless a box on it is being typed in)
  if (UI.rec) recDraw(); else if (UI.tab === 'tables' && UI.openTable && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) render();
}
function scansLine() {                       // Show's word on cert links that cannot leave the phone; '' while all is well
  const q = LS.get(SCANQ, []).filter(x => !isClr(x)).length; if (!q || (KEY && !SCAN_STUCK)) return '';
  return '<div class="warnbox one">' + q.toLocaleString() + ' Slab' + (q === 1 ? '' : 's') + ' Waiting to Be Sent · ' + (KEY ? 'No Signal' : 'Unlock to Send') + '</div>';
}

/* ---------------- scanning (camera frames -> zxing -> certs) ---------------- */
// Brett (2026-11-09): "I want to maximize my depth for actually reading the barcode scanners. It's going to be done at
// different angles. The lighting conditions could be different ... a little bit of glare ... glass paneled showcase".
// Depth is detail: a reader needs about 2 camera dots per thin bar. So: the most the camera gives (4K where it can), each
// frame read whole at full size (no shrinking) in a worker, the binarizers by turns, the telephoto for slabs further off.
const VIDEO = document.createElement('video');
VIDEO.setAttribute('playsinline', ''); VIDEO.setAttribute('muted', ''); VIDEO.muted = true; VIDEO.autoplay = true;
const SCAN = {stream: null, timer: null, busy: false, canvas: document.createElement('canvas'), zx: null, sim: null, tick: null,
  worker: null, pend: new Map(), wid: 0, offscreen: false, k: 0, cams: null, caps: null, boxes: [], raf: 0, wake: null, audio: null,
  fpsN: 0, fpsT: 0, fps: 0, ms: 0, lastHit: 0, finder: false, seen: new Map(), lastLen: 0, lastSharp: 0, bestPx: 0, revived: 0, reviving: false, glare: 0, lastNew: 0, cntSeen: -1, blobOk: false,
  pool: [], freeAt: 0, focus: null, plat: null};
const VREAD = {on: false, stop: false, el: null, pct: 0, w: 0, h: 0, frames: 0, tid: null, name: ''};
// A test's numbers. keep: the frames whose pictures are kept for the test-data file; log: one line a frame (testFrame).
const testFresh = () => ({frames: 0, sharps: [], ms: [], t0: 0, last: 0, mode: '', w: 0, h: 0, lens: '', cam: null, tget: [], tf: [], tl: [], tr: [], ty: [], tw: [], tg: [], lens_: [], maxPer: 0, empty: 0,
  stN: 0, boxes: 0, kept: 0, sure: 0, strong: 0, weak: 0, ferr: null, log: [], keep: [], keepN: 0, keepNext: Infinity, keepGap: KEEP_GAP_MS, rowsPic: null, sheetN: new Map(), live: null, keepErr: null,
  // g14 - everything else a test leaves behind (times: ms since the record tap, p0): events, the camera's frames as they came (vfl), every box of
  // every frame read (fbox), the phone's movement (mo) and tilt (ti), the video (vid), and what the frame loop did
  p0: 0, wall0: 0, old: false, clash: 0, clashes: [], ev: [], vfl: [], fbox: [], mo: [], ti: [], moState: '', moInt: null, tilt: null, tilts: [], vid: [], vidErr: null, platP: null, passed: 0, waits: [], probes: [], rts: [], bms: [], draws: [], dists: [], lerr: null, camRaw: null, pol: false, distIn: '', note: ''});
const KEEP_MAX = 10, KEEP_Q = 0.92, KEEP_GAP_MS = 1500, KEEP_CROP = 640;   // pictures kept a test at most; their JPEG quality; the first gap between two; the side of the lossless middle piece
const TEST = Object.assign({reads: new Map(), zip: null, zipSeq: 0, step: 0, label: ''}, testFresh());
// THE TESTS TO RUN (2026-11-10; Brett: "this is just one lighting condition ... the angles are going to be different.
// Everything is going to be different ... I want this test to translate across other conditions"). Test mode names the
// next test - another light, distance, angle or movement each time - and every test's file and map carry its number and
// words, so the pictures that come back are labelled and cover more than one table under one lamp.
const TEST_PLAN = [
  'Sheet flat, room light, about 9 inches, 1x, hold still',
  'About 14 inches, 1x, hold still',
  'About 18 inches, 1x, hold still',
  'About 2 feet, still 1x, hold still',
  'About 2 feet: tap 3x, hold still',
  'About 3 feet, 3x, hold still',
  'Phone tilted about 45 degrees, about a foot away, 1x',
  'Sheet turned: on its side, then upside down, then aslant - about a foot away, 1x',
  'Moving: glide slowly over the sheet at 8 to 10 inches, a short pause on each part',
  'Glare: a lamp or a window reflecting in the sleeve, about a foot away, 1x',
  'Your choice: a dim room, under glass, real slabs',
  'The old way of reading (the app switches Fast reading off for this one): as test 2 - about 14 inches, 1x, hold still',
  'Polarizer on (turn its ring until the glare is weakest): as test 1 - 9 inches, 1x, hold still',
  'Polarizer on: as test 5 - about 2 feet, 3x, hold still',
  'Polarizer on: as test 7 - tilted about 45 degrees, a foot away',
  'Polarizer on: as test 9 - moving, a short pause on each part',
  'Polarizer on: as test 10 - the same glare',
  'Polarizer on: as test 11 - your choice again'];
// (g14: tests 13-18 are the ones to run again through the polarizer - the step sets the Polarizer switch, the file says which.
// Tests 3 and 4 are there for what comes next: reading from further off with 1x needs frames from there. Test 12 is read
// the old way - one reader, no pick of frames (TEST.old) - so the phone itself says what Fast reading is worth.)
const planPol = () => /^Polarizer on/.test(TEST_PLAN[TEST_STEP] || ''), planOld = () => /^The old way/.test(TEST_PLAN[TEST_STEP] || '');
let TEST_STEP = Math.min(TEST_PLAN.length - 1, Math.max(0, +LS.get('ssc-test-step14', 0) || 0));
function testStep(by) { TEST_STEP = Math.min(TEST_PLAN.length - 1, Math.max(0, TEST_STEP + by)); LS.set('ssc-test-step14', TEST_STEP); UI.tpol = planPol(); UI.tdist = ''; UI.tnote = ''; }
UI.tpol = planPol();
function testClear() { Object.assign(TEST, testFresh()); TEST.reads.clear(); SCAN.seen.clear(); }
const APP_VERSION = 'g94';
// Test mode's switches (g14): the video of a whole test (on unless switched off), and FAST READING - two reader threads
// and the pick of the sharp frames (scanFrame) - which is how the scanner reads at a show too; off = exactly as g13b read.
const optVideo = () => S.settings.tvideo !== false, setFast = () => S.settings.fast !== false, optFast = () => setFast() && !(UI.test && TEST.old);   // (TEST.old: the plan's one test read the old way)
const pickState = () => !optFast() ? 'off' : FW.off ? 'switched itself off' : !(SCAN.worker && SCAN.offscreen && window.createImageBitmap) ? 'off (no reader thread takes bitmaps here)' : 'on';
// THE PRINTED TEST SHEETS (slab-barcode-test-sheets.pdf, 2026-11-05: 8 sheets of 50 codes, five across, ten down - sheet by
// sheet, row by row; 10 digits = CGC Code 128, 9 = PSA Code 128 with the thinnest bars, 8 = PSA ITF). Test mode knows
// them so that a run can be shown as a map of the sheet: which codes were read and which were not (sheetCard).
const TEST_SHEETS = [
  '6175596913,6156710320,6207048375,178803452,144896338,133199428,6091736089,135717948,105296955,118351087,40854897,140501786,6229836368,40183284,4008635561,6055214474,6180858498,6254760385,4035837337,140234340,6070166575,6042916155,99797689,171090634,62520389,149027744,6128988669,6109598245,170591243,130690879,78900358,102178317,6100714319,144664020,6248145122,6245898358,6042080569,25269514,85179268,161072749,173099971,23558746,83512707,31453587,169640638,159998457,59469209,4017287006,32432112,6105883893',
  '6068973422,138342416,172100519,25173985,6257083177,27594720,43194922,175966179,169472304,44581515,6117680057,23474749,4027943418,6250671575,4070904555,157332896,119103691,6000423305,167422968,6085513611,104579433,107083108,88579265,6044559558,34100557,66828766,6183939173,112003071,6179221485,6194947440,82573761,6109560164,6064240750,6049005970,39179520,96474703,150231577,143338902,128251551,153086881,155210468,6250418325,161065775,6049128539,146189340,6085609482,6150603689,4054449650,63646197,135267209',
  '6150165941,6045183858,6121782427,48809900,36023639,156229117,6053127950,6037435619,137108511,173339134,141864726,55720246,42471720,162354213,6250049662,35665616,73996432,6107183556,120986815,6158040629,135397558,177263799,117255409,89089917,4004805265,4036806365,101547193,50246314,6107526490,6138737445,6142146575,109951108,6141610054,179814925,6156732084,154510879,166967848,6034570975,90697266,132923428,115437182,4060829025,98467889,149410716,6235649073,6043195604,6016900519,98444059,158421224,39799887',
  '166141473,149633968,47845310,50011966,6061183521,48739468,102478533,152428899,6230353763,4062772863,6140724324,6177940222,93647832,106047503,6085461122,6028183772,6058020911,6085598134,4044539165,101382860,4046251135,145928476,118937042,110188440,42711444,106209117,139387822,61388460,158034597,6100272403,117022920,6202366825,143330564,45219859,6121624756,4000782319,6098741729,162666054,57790942,6137204722,55419691,61704450,134290542,36886206,73245475,6044159359,178064184,109370464,6129736460,6119992858',
  '76745599,119320011,132360142,105898607,54082859,6058752225,82331277,6065921117,6161709910,6159334275,6035035756,158173813,78933151,111966779,6005480318,4042470880,6212236563,109728367,127029302,111411109,4064270443,79407654,136020110,153787457,6041034343,54776685,6147710809,40412649,68818020,6101098870,6014686374,42761498,134328617,144018425,136590237,6066761618,169503732,6049599001,88468829,133802695,171740137,6209530418,74623112,4059975518,159782860,6228737225,4089542057,6212184280,120907372,29741800',
  '105543040,152912826,139758451,153850347,6054908137,6174981612,6148161165,6169169861,6127920419,109470061,99921206,167619953,127143107,74379809,107366101,37851217,168377238,6032873817,6021243555,104018979,80326557,4083077799,6232402734,94746648,59780306,132770373,6184034102,98427724,114612605,130831067,6234509985,117103630,4013772485,61192358,6217349986,38013936,54029139,6173781731,6057544145,146567634,6184385581,4031893309,32416010,6036688611,158588786,4087032749,160078526,163489668,78898265,6090748754',
  '107255885,4025223452,6224690495,6248894060,6057265073,78478275,6243007308,6028441385,6025395260,6141716401,6039837421,6039338544,162976407,6130136720,59926457,176368518,169333268,55395502,106268331,157906787,86110529,64239235,6106892079,173374674,6051677560,136033093,6143957679,4030521346,6009267136,56722228,166803261,114842319,68609389,150685176,175139516,62686652,121873959,6250954964,164410475,124960622,175716726,6131286457,61955032,164099450,44356534,6053349901,6101268497,52593835,81915596,109065862',
  '165144844,106467502,6148719435,87609096,26002191,6063398028,145284840,136009868,141228108,6037188320,103579476,122831929,71345446,4093390643,124753760,141944833,28005519,161218783,6176760878,64653411,6063688511,122863127,6236225052,6207169336,139861477,44396763,4095570922,156864978,6036733711,46496999,6134746815,6041045402,6146808718,6033257089,77014565,99709310,122795450,155052343,113188598,6041417996,36233020,20292487,4028757617,6117808394,6109461035,120270477,117275964,6181157244,47149099,6034305817'];
const SHEET_OF = new Map();
TEST_SHEETS.forEach((row, i) => row.split(',').forEach((n, k) => SHEET_OF.set(n, [i + 1, k])));
const SLAB_FORMATS = ['QRCode', 'Code128', 'ITF', 'DataMatrix'];
// zxing's options: which codes to look for, and the LocalAverage binarizer (b = 0) or the GlobalHistogram one (b = 1).
// maxNumberOfSymbols 255 (2026-11-09; it was 32): with a whole 50-code sheet in view a pass stopped at its first 32 codes -
// the same 32 every frame; on the simulated sheet one pass now gives 35-37 instead of 32, at the same speed.
// WHAT EACH BINARIZER IS FOR (measured 2026-11-09 on the simulated 4K pictures): zxing reads the linear codes (Code 128,
// ITF - what a slab's front label carries) the same way whichever is named, so LINEAR_FORMATS with either takes a third of
// the time of a pass that also searches for QR and Data Matrix (33 ms against 82-118 ms). A QR needs LocalAverage: in
// uneven light it read the QR codes in 8 frames of 8, GlobalHistogram in 3 of 8. Looking for every format there is (Test
// mode's "any code", so other printed samples count too) doubles a pass again, so that is only done now and then.
const LINEAR_FORMATS = ['Code128', 'ITF'];
const wideFormats = () => UI.test ? [] : SLAB_FORMATS;
const readerOpts = (b, formats) => ({formats, maxNumberOfSymbols: 255, tryHarder: true, tryRotate: true, tryInvert: false, binarizer: b ? 'GlobalHistogram' : 'LocalAverage'});
// HOW A FRAME IS READ (g13, 2026-11-10). Brett's seven test files were the first REAL frames the reader could be tried on
// here (the sheet's answers known): one frame of g12 read 49% of the codes in view at 9 inches, 22% at 13 inches, 15% with
// the phone tilted, 7% in a dim room, and his phone read 2.5 frames a second. Now the worker FINDS the linear codes in
// every frame, whichever way round they lie, and reads each from its own folded lines (finder.js; the same frames: 83%,
// 64%, 44%, 74%), and one frame in four also goes to zxing whole, as it is, for the QR codes and as a net.
// WHEN A NUMBER COUNTS. His seven tests held 5 wrong numbers: at 1.4-2 dots a bar a Code 128's check symbol agrees with a
// misread about once in a hundred tries, and a phone tries hundreds of times a minute. Every reading now comes with how
// sure it is (scan-worker.js: A sure - two readers that work differently agree, or a QR; B strong; C weak) and a number is
// taken once it has NEED points: an A at once, a B on its second sighting, a C on its fourth. On the test frames - as
// they are, turned every way, with border lines beside the codes, enlarged, blurred, grainy, faint (106 frames) - the A
// and B readings held no wrong number (2,479 strong grey-line readings among them). D, the grey-line reader's FAINT
// reading, was wrong once in 88 - and a phone held still shows the same wrong reading again and again (a fake camera
// that looped one blurred frame counted it): D helps a number along but never makes it count - one of its two points
// must be SOLID (from A, B or C).
const NEED = 2, POINTS = {A: 2, B: 1, C: 0.5, D: 0.5};
function tally(e, cls) {                     // one more sighting on a tally {pts, solid, n, ok}
  const p = POINTS[cls] || 0.5; e.pts += p; if (cls !== 'D') e.solid += p; e.n++;
  if (e.pts >= NEED && e.solid >= 1) e.ok = true;
  return e;
}
function sighted(key, cls) {                 // one more sighting of a slab's code at a show -> its tally
  let e = SCAN.seen.get(key); if (!e) SCAN.seen.set(key, e = {pts: 0, solid: 0, n: 0, ok: false});
  return tally(e, cls);
}
const GLARE_MIN = 0.012;                     // this share of the picture blown out to white = glare worth a word (the glare hint in paintScan)
// TOO FAR FOR THIS LENS (g13; Brett: "depth is one of my biggest concerns ... at least 2 feet instead of 1 foot"). His
// 2-foot test with the 1x lens: bars 0.8-0.96 of a dot wide - under one dot nothing can be read, by any reader. The 3x
// lens (already a button on the picture) gives 2 feet what 1x gives 8 inches. The finder knows how long the codes it
// finds are: under SMALL_LEN dots (a slab's ~17.5 mm code then has bars near one dot) with nothing read, the picture says so.
const SMALL_LEN = 125;
function zxReady() {
  if (!SCAN.zx && window.ZXingWASM) SCAN.zx = ZXingWASM.prepareZXingModule({overrides: {locateFile: (p, prefix) => p.endsWith('.wasm') ? 'zxing/' + p : prefix + p}, fireImmediately: true});
  return SCAN.zx;
}
// THE READERS, EACH IN ITS OWN THREAD (g14: two of them with Fast reading on - a phone has the cores, and two readers
// take turns at the camera's frames, so twice as many are read; a frame's readings are the same whichever reads it.
// An iPhone's Safari may own up to only two of its six cores - so two readers unless a phone says it has one).
// localStorage 'ssc-readers' = a number forces that many (tests). false = this browser can't: read on the page.
const readersWanted = () => { const n = +LS.get('ssc-readers', 0); return n >= 1 ? Math.min(4, Math.round(n)) : setFast() && navigator.hardwareConcurrency !== 1 ? 2 : 1; };
const readersNow = () => optFast() ? SCAN.pool : SCAN.pool.slice(0, 1);   // (Fast reading off for one test: the second reader sits it out)
function newReader(i) {
  try {
    const w = new Worker('scan-worker.js'), r = {w, i, busy: false};
    w.onmessage = e => {
      const m = e.data; if (m.hello) { SCAN.offscreen = !!m.offscreen; SCAN.finder = !!m.finder; SCAN.blobOk = !!m.blob; SCAN.plat = m.plat || null; return; }
      const p = SCAN.pend.get(m.id); if (!p) return;
      SCAN.pend.delete(m.id); if (m.err) p.rej(new Error(m.err)); else p.res(m);
    };
    // a reader that stops takes only its own frames with it; with none left the page reads (as before)
    w.onerror = ev => {
      SCAN.pool = SCAN.pool.filter(x => x !== r); if (!SCAN.pool.length) SCAN.worker = false;
      SCAN.pend.forEach((q, id) => { if (q.r === r) { SCAN.pend.delete(id); q.rej(new Error('the reader stopped')); } });
      tev('reader-stopped', i); if (ev && ev.preventDefault) ev.preventDefault();
    };
    return r;
  } catch (e) { return null; }
}
function workerReady() {
  if (SCAN.worker !== null) return SCAN.worker;
  SCAN.pool = [];
  for (let i = 0, n = readersWanted(); i < n; i++) { const r = newReader(i); if (r) SCAN.pool.push(r); }
  return SCAN.worker = SCAN.pool.length ? SCAN.pool[0].w : false;
}
function readersReset() {                    // (the Fast reading switch: the next recording makes its readers anew)
  for (const r of SCAN.pool) { try { r.w.terminate(); } catch (e) {} }
  SCAN.pool = []; SCAN.worker = null;
  SCAN.pend.forEach(q => q.rej(new Error('the reader was restarted'))); SCAN.pend.clear();
}
const readerFree = () => SCAN.worker === false ? !SCAN.busy : readersNow().some(r => !r.busy);
function grab(src, w, h) {                   // a frame's pixels at full size
  const cv = SCAN.canvas; if (cv.width !== w) cv.width = w; if (cv.height !== h) cv.height = h;
  const ctx = cv.getContext('2d', {willReadFrequently: true}); ctx.drawImage(src, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}
const slim = r => ({text: r.text, format: r.format, pos: r.position, version: r.version, cls: /qr|matrix/i.test(String(r.format)) ? 'A' : 'B', by: 'w'});   // (read on the page, without the finder: strong)
async function readImage(src, w, h, opts, plan) {   // -> {res: [{text, format, pos, version, cls, by}], ms, sharp, t, reader, bmMs}; opts: the whole-frame pass's (plan.full)
  const wk = workerReady();
  if (wk) {
    const r = readersNow().find(x => !x.busy) || SCAN.pool[0], id = ++SCAN.wid, tb = performance.now();
    r.busy = true;
    try {
      const p = new Promise((res, rej) => { SCAN.pend.set(id, {res, rej, r}); setTimeout(() => { if (SCAN.pend.delete(id)) rej(new Error('the reader took too long')); }, 20000); });
      p.catch(() => {});                       // (a frame given up on is reported where it is awaited)
      let bm = null;
      if (SCAN.offscreen && window.createImageBitmap) { try { bm = window.ImageBitmap && src instanceof ImageBitmap ? src : await createImageBitmap(src); } catch (e) { bm = null; } }
      const bmMs = performance.now() - tb;
      try {
        if (bm) r.w.postMessage({id, bm, opts, plan}, [bm]);
        else { const img = grab(src, w, h); r.w.postMessage({id, w, h, buf: img.data.buffer, opts, plan}, [img.data.buffer]); }   // raw pixels
      } catch (e) { SCAN.pend.delete(id); throw e; }
      const m = await p; m.reader = r.i; m.bmMs = bmMs;
      return m;
    } finally { r.busy = false; }
  }
  await zxReady();
  const img = grab(src, w, h), t0 = performance.now();
  const res = await ZXingWASM.readBarcodes(img, opts);
  return {res: res.filter(r => r.isValid !== false).map(slim), ms: performance.now() - t0};
}
function certOf(v, f) {                      // a barcode -> ['psa' | 'cgc', cert] (card-data pc_tab.js S1.kind, plus CGC's QR link)
  v = String(v || '').trim();
  let m = /psacard\.com\/cert\/(\d{7,10})/i.exec(v); if (m) return ['psa', m[1]];
  m = /cgccards\.com\/certlookup\/(\d{7,13})/i.exec(v); if (m) return ['cgc', m[1]];
  if (/^\d{13}$/.test(v) && v.startsWith('1401')) return ['cgc', v];
  if (/^\d{10}$/.test(v) && /^[3-9]/.test(v) && /code.?128/i.test(f || '')) return ['cgc', v];
  if (/^\d{8,9}$/.test(v)) return ['psa', v];
  return null;
}
// the detail a code was read at: camera dots per thin bar (per square for a QR). About 2+ reads easily, 1.5 is the edge.
function detailOf(r) {
  const P = r.pos; if (!P || !P.topLeft) return null;
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), along = (d(P.topLeft, P.topRight) + d(P.bottomLeft, P.bottomRight)) / 2;
  const t = String(r.text || ''), f = String(r.format || '').replace(/[\s-]/g, '').toLowerCase();
  if (f.startsWith('qr') || f === 'microqrcode') {
    const v = parseInt(r.version, 10); if (!(v > 0)) return null;
    return (along + (d(P.topLeft, P.bottomLeft) + d(P.topRight, P.bottomRight)) / 2) / 2 / (17 + 4 * v);
  }
  let mods = null;
  if (f.startsWith('code128')) mods = 11 * ((/^\d+$/.test(t) ? (t.length >> 1) + (t.length & 1 ? 2 : 0) : t.length) + 2) + 13;   // start, data, check, stop (digits go in pairs; an odd one costs two symbols: a change of set, then the digit)
  else if (f.startsWith('itf')) mods = 9 * t.length + 9;
  else if (f.startsWith('code39')) mods = 16 * (t.length + 2);
  else if (f.startsWith('code93')) mods = 9 * (t.length + 4) + 1;
  else if (f === 'ean13' || f === 'upca') mods = 95;
  else if (f === 'ean8') mods = 67;
  return mods && along > 0 ? along / mods : null;
}
const fmtName = f => ({qrcode: 'QR', code128: 'Code 128', itf: 'ITF', datamatrix: 'Data Matrix', ean13: 'EAN-13', upca: 'UPC-A', code39: 'Code 39'})[String(f || '').replace(/[\s-]/g, '').toLowerCase()] || String(f || '?');
function resLabel(w, h) { const m = Math.max(w, h); return !m ? '' : m >= 3800 ? '4K' : m >= 2500 ? '2.7K' : m >= 1900 ? '1080p' : m >= 1260 ? '720p' : w + '×' + h; }
function lensLabel() {
  const l = S.settings.lens;
  return l === 'tele' && SCAN.cams && SCAN.cams.tele ? '3x' : l === 'zoom2' && SCAN.caps && SCAN.caps.zoom ? '2x' : '1x';
}
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
async function listCams() {                  // the phone's back lenses by name (named only once the camera is allowed)
  try {
    const ds = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'), L = d => (d.label || '').toLowerCase();
    return {main: ds.find(d => /back/.test(L(d)) && !/(ultra|tele|dual|triple)/.test(L(d))) || null, tele: ds.find(d => /tele/.test(L(d))) || null, labels: ds.map(d => d.label)};
  } catch (e) { return {main: null, tele: null, labels: []}; }
}
// 60 frames a second where the camera offers it at 4K (2026-11-09, Brett's third test: the misses were frames smeared by
// movement): a frame then can't be exposed longer than 1/60 s, half the smear of 1/30 s. If 4K60 isn't offered, the
// size wins over the rate (the browser picks the closest overall), so this never costs detail.
const WANT = {width: {ideal: 3840}, height: {ideal: 2160}, frameRate: {ideal: 60}};
async function camStart() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('this browser gives no camera');
  const pick = () => { const c = SCAN.cams; if (!c) return null; return S.settings.lens === 'tele' && c.tele ? c.tele : c.main; };
  let d = pick();
  SCAN.stream = await navigator.mediaDevices.getUserMedia({audio: false, video: d ? Object.assign({deviceId: {exact: d.deviceId}}, WANT) : Object.assign({facingMode: {ideal: 'environment'}}, WANT)});
  if (!SCAN.cams) {                          // first time: the lenses have names now - move to the main lens (or the 3x)
    SCAN.cams = await listCams(); d = pick();
    const cur = SCAN.stream.getVideoTracks()[0].getSettings().deviceId;
    if (d && cur !== d.deviceId) {
      camStop();
      SCAN.stream = await navigator.mediaDevices.getUserMedia({audio: false, video: Object.assign({deviceId: {exact: d.deviceId}}, WANT)});
    }
  }
  const tr = SCAN.stream.getVideoTracks()[0];
  try {
    SCAN.caps = tr.getCapabilities ? tr.getCapabilities() : null;
    const adv = [], caps = SCAN.caps || {};
    if (caps.focusMode && caps.focusMode.includes('continuous')) adv.push({focusMode: 'continuous'});
    if (caps.zoom) adv.push({zoom: S.settings.lens === 'zoom2' && !isIOS() ? Math.min(caps.zoom.max, 2) : Math.max(caps.zoom.min, 1)});
    if (adv.length) await tr.applyConstraints({advanced: adv});
  } catch (e) {}
  SCAN.label = tr.label || '';
  if (SCAN.torch) { try { await tr.applyConstraints({advanced: [{torch: true}]}); } catch (e) { SCAN.torch = false; } }   // a lens change keeps the light on
  try { SCAN.settings = tr.getSettings ? tr.getSettings() : null; } catch (e) { SCAN.settings = null; }
  VIDEO.srcObject = SCAN.stream;
  try { await VIDEO.play(); } catch (e) {}
  if (UI.test && UI.rec) {                    // Test mode: all the camera says of itself, as it says it; and the video of the test begins
    let sup = null; try { sup = navigator.mediaDevices.getSupportedConstraints(); } catch (e) {}
    (TEST.camRaw || (TEST.camRaw = [])).push({ms: Math.round(performance.now() - TEST.p0), label: SCAN.label, settings: SCAN.settings, capabilities: SCAN.caps, lenses: (SCAN.cams && SCAN.cams.labels) || [], supportedConstraints: sup});
    tev('camera', SCAN.label + ' ' + ((SCAN.settings && SCAN.settings.width) || '?') + 'x' + ((SCAN.settings && SCAN.settings.height) || '?'));
    vidStart();
  }
}
// the phone's light (only where the camera offers it): more light = a shorter exposure = less smear from a moving hand.
// It can put a glare spot on slab plastic - tilt a little so the spot slides off the label.
async function setTorch(on) {
  const tr = SCAN.stream && SCAN.stream.getVideoTracks()[0]; if (!tr) return;
  try { await tr.applyConstraints({advanced: [{torch: !!on}]}); SCAN.torch = !!on; } catch (e) { SCAN.torch = false; toast('The light did not switch on.'); }
  tev('light', SCAN.torch ? 'on' : 'off');
  try { SCAN.settings = tr.getSettings ? tr.getSettings() : SCAN.settings; } catch (e) {}
  paintScan();
}
// what the camera really gave, for the test report: the lens, its rate and size, what it offers (zoom, light, focus)
function camInfo() {
  const st = SCAN.settings || {}, c = SCAN.caps || {}, rng = x => x && x.max != null ? [x.min, x.max] : null;
  return {device: SCAN.label || '', width: st.width || null, height: st.height || null, frameRate: st.frameRate ? Math.round(st.frameRate) : null,
    light: !!SCAN.torch, zoom: st.zoom != null ? st.zoom : null, zoomRange: rng(c.zoom), lightAvailable: !!c.torch,
    maxFrameRate: c.frameRate && c.frameRate.max ? Math.round(c.frameRate.max) : null, maxSize: c.width && c.height && c.width.max ? [c.width.max, c.height.max] : null,
    focusModes: c.focusMode || null, closestFocusMeters: c.focusDistance && c.focusDistance.min != null ? c.focusDistance.min : null,
    lenses: (SCAN.cams && SCAN.cams.labels) || []};
}
function camStop() { vidEnd(); if (SCAN.stream) SCAN.stream.getTracks().forEach(t => t.stop()); SCAN.stream = null; VIDEO.srcObject = null; }
function camOff() { camStop(); SCAN.torch = false; }   // the recording is over: the light goes off with the camera
// THE CAMERA IS STARTED AGAIN WHEN ITS PICTURE COLLAPSES (2026-11-10). Brett's fourth test: asking Safari for a still
// photo (ImageCapture.takePhoto, the "Photo test" tried in g11i-g11k) left the live picture black and 144 x 192, and the
// photo itself read no code - so the photo test is gone, and a page cannot use stills on an iPhone. A phone call or
// another app can take the camera away the same way: once a second, if the track has ended or the picture is under a
// quarter of its best size, the camera is stopped and started again (three times a recording at most).
function camWatch() {
  const tr = SCAN.stream && SCAN.stream.getVideoTracks()[0];
  if (!UI.rec || !tr || SCAN.reviving) return;
  const px = VIDEO.videoWidth * VIDEO.videoHeight;
  if (px > SCAN.bestPx) SCAN.bestPx = px;
  if (!(tr.readyState === 'ended' || (px && px < SCAN.bestPx / 4)) || SCAN.revived >= 3) return;
  SCAN.reviving = true; SCAN.revived++; tev('camera-restarted', px + ' dots, track ' + tr.readyState);
  (async () => {
    try { camStop(); await camStart(); } catch (e) { UI.camErr = 'Camera: ' + (e && e.message || e); }
    SCAN.reviving = false; paintScan();
  })();
}
function lensChoices() {                     // [value, label]: the iPhone's 3x telephoto by name; elsewhere a 2x zoom when the camera offers one
  if (SCAN.cams && SCAN.cams.tele) return [['main', '1x'], ['tele', '3x']];
  if (!isIOS() && SCAN.caps && SCAN.caps.zoom && SCAN.caps.zoom.max >= 2) return [['main', '1x'], ['zoom2', '2x']];
  return [];
}
async function setLens(v) {
  if (S.settings.lens === v) return;
  S.settings.lens = v; save(); tev('lens', v);
  if (v === 'tele') toast('3x: hold about 2 feet away - it cannot focus closer.');
  if (UI.rec && SCAN.stream) { camStop(); try { await camStart(); } catch (e) { UI.camErr = 'That lens did not open: ' + (e.message || e); } }
  paintScan();
}
async function wakeOn() {                    // a sweep has no taps: keep the screen (and the camera) from going to sleep
  try { if ('wakeLock' in navigator && !SCAN.wake) { SCAN.wake = await navigator.wakeLock.request('screen'); SCAN.wake.addEventListener('release', () => { SCAN.wake = null; }); } } catch (e) {}
}
function wakeOff() { try { if (SCAN.wake) SCAN.wake.release(); } catch (e) {} SCAN.wake = null; }
// WHICH FRAMES ARE READ (g14, from Brett's seven test files: a phone held still gives frames of very different
// sharpness - a hand trembles, the focus hunts - and in every test the blurrier half of the frames gave about half as
// many codes as the sharper half: 12 against 23 at 9 inches, 5 against 11 at 13). A reader takes a third of a second
// over a frame while the camera delivers ten, so the frame it is handed can be CHOSEN. Each time the camera shows a new
// frame (requestVideoFrameCallback) and a reader is free, the page takes the frame (the bitmap a reader would get
// anyway), looks at a small square of it where the codes were last found (probe: 320 x 320 dots as they are, the
// variance of their Laplacian) and hands it over if it is sharp: at least GATE.hi of the sharpest look of the last
// second and a half; after GATE.soft ms of waiting GATE.lo will do; after GATE.hard ms anything goes - so nothing ever
// stalls, and a phone on the move (every frame smeared alike) reads as often as before. The look is taken OF THE
// BITMAP, so the frame judged is the frame read (looking at the video and then taking the bitmap gave, now and then,
// the next frame). When the frames of the last second and a half are all alike (the dullest at GATE.calm of the
// sharpest: a phone on a stand) there is nothing to pick, and no looking for GATE.rest ms. If taking and looking ever
// costs more than GATE.slow ms a frame on a phone, the picking switches itself off; without the frame callback a timer
// asks, as before (and picks the same way). Fast reading off, or a browser whose readers get no bitmaps: no picking.
const FW = {on: false, id: 0, at: 0, ring: [], cost: 0, probes: 0, off: false, calm: 0, cv: null, cx: null, grab: 0};
const PROBE = 320, GATE = {hi: 0.6, lo: 0.4, soft: 150, hard: 300, span: 1500, slow: 70, calm: 0.88, rest: 600};
function probe(bm) {                         // how sharp a frame is where the codes are -> a number, or null
  const w = bm.width, h = bm.height; if (!w || !h) return null;
  if (!FW.cv) { FW.cv = document.createElement('canvas'); FW.cv.width = FW.cv.height = PROBE; FW.cx = FW.cv.getContext('2d', {willReadFrequently: true}); }
  const n = Math.min(PROBE, w, h), f = SCAN.focus, sx = Math.max(0, Math.min(w - n, Math.round((f ? f[0] : w / 2) - n / 2))), sy = Math.max(0, Math.min(h - n, Math.round((f ? f[1] : h / 2) - n / 2)));
  FW.cx.drawImage(bm, sx, sy, n, n, 0, 0, n, n);
  const d = FW.cx.getImageData(0, 0, n, n).data, n4 = n * 4; let sum = 0, sq = 0, c = 0;
  for (let y = 1; y < n - 1; y++) { let i = (y * n + 1) * 4 + 1; for (let x = 1; x < n - 1; x++, i += 4) { const l = d[i - 4] + d[i + 4] + d[i - n4] + d[i + n4] - 4 * d[i]; sum += l; sq += l * l; c++; } }
  return c ? Math.round(sq / c - (sum / c) * (sum / c)) : 0;
}
function pick(bm, now, waited, bmMs) {       // may this frame go to a reader? -> {ok, sharp}
  let v = null; const t0 = performance.now();
  try { v = probe(bm); } catch (e) { FW.off = true; tev('pick-off', String(e && e.message || e).slice(0, 80)); return {ok: true, sharp: null}; }
  if (v == null) return {ok: true, sharp: null};
  const ms = performance.now() - t0; FW.probes++; if (FW.probes > 4) FW.cost = FW.cost ? FW.cost * 0.8 + (ms + bmMs) * 0.2 : ms + bmMs;   // (the first looks warm up)
  if (UI.test && TEST.probes.length < 4000) TEST.probes.push(Math.round(ms * 10) / 10);
  if (FW.probes > 12 && FW.cost > GATE.slow) { FW.off = true; tev('pick-off', 'taking a frame and looking at it took ' + FW.cost.toFixed(0) + ' ms'); }
  const R = FW.ring; R.push([now, v]); while (R.length && now - R[0][0] > GATE.span) R.shift();
  let mx = 0, mn = Infinity; for (const e of R) { if (e[1] > mx) mx = e[1]; if (e[1] < mn) mn = e[1]; }
  if (R.length >= 6 && mn >= GATE.calm * mx) FW.calm = now + GATE.rest;   // a phone on a stand: every frame as sharp as the next - no looking for a while
  return {ok: v >= GATE.hi * mx || (waited >= GATE.soft && v >= GATE.lo * mx) || waited >= GATE.hard, sharp: v};
}
// the camera's frames as they come: each one may be read (scanFrame), and Test mode writes each one down
function fwArm() {
  if (!FW.on || !VIDEO.requestVideoFrameCallback) return;
  FW.id = VIDEO.requestVideoFrameCallback((now, md) => {
    if (!FW.on) return;
    FW.at = performance.now();
    let row = null;
    if (UI.test && UI.rec && TEST.vfl.length < 9000) TEST.vfl.push(row = [Math.round(FW.at - TEST.p0), md && md.mediaTime != null ? Math.round(md.mediaTime * 1000) : null, md && md.presentedFrames != null ? md.presentedFrames : null,
      md && md.captureTime != null ? Math.round(md.captureTime - TEST.p0) : null, null, 0]);
    scanFrame({pf: md && md.presentedFrames != null ? md.presentedFrames : null, row}).catch(() => {});
    fwArm();
  });
}
function fwStart() { fwStop(); Object.assign(FW, {on: true, at: 0, ring: [], cost: 0, probes: 0, off: false, calm: 0, grab: 0}); SCAN.freeAt = 0; SCAN.focus = null; fwArm(); }
function fwStop() { FW.on = false; try { if (FW.id && VIDEO.cancelVideoFrameCallback) VIDEO.cancelVideoFrameCallback(FW.id); } catch (e) {} FW.id = 0; }
function fwWatch() {                         // once a second: a frame callback that fell silent (a new camera stream) is asked for again
  if (!FW.on || !VIDEO.requestVideoFrameCallback || performance.now() - FW.at < 1000) return;
  try { if (FW.id && VIDEO.cancelVideoFrameCallback) VIDEO.cancelVideoFrameCallback(FW.id); } catch (e) {}
  fwArm();
}
// One frame: the finder and its readers on every frame (plan.find), and on one frame in four zxing on the whole frame
// too (plan.full; LocalAverage, the binarizer a QR needs) - every eighth frame for any code at all in Test mode.
// md: the camera frame's number and its line in Test mode's list when the frame callback asks; null when the timer does.
async function scanFrame(md) {
  const now = performance.now();
  if (!UI.rec || !SCAN.stream || !VIDEO.videoWidth || (FW.grab && now - FW.grab < 1500)) return;   // (one frame is taken at a time; a taking that never ends is given up on)
  workerReady();
  if (!readerFree()) { SCAN.freeAt = 0; return; }
  if (!SCAN.freeAt) SCAN.freeAt = now;
  const waited = now - SCAN.freeAt, w = VIDEO.videoWidth, h = VIDEO.videoHeight;
  let bm = null, sharpAt = null, bmMs = null;
  // the pick - but every fourth frame read is taken as it comes (the first of a recording among them): whatever a
  // look would pass over for good is still read once or twice a second
  if (optFast() && !FW.off && now >= FW.calm && SCAN.k % 4 !== 0 && SCAN.worker && SCAN.offscreen && window.createImageBitmap) {
    FW.grab = now;
    try { bm = await createImageBitmap(VIDEO); } catch (e) { bm = null; }
    if (FW.grab === now) FW.grab = 0; bmMs = performance.now() - now;
    if (!UI.rec || !readerFree()) { if (bm) bm.close(); return; }
    if (bm) {
      const g = pick(bm, now, waited, bmMs); sharpAt = g.sharp;
      if (md && md.row) md.row[4] = g.sharp;
      if (!g.ok) { bm.close(); if (UI.test) TEST.passed++; return; }
    }
  }
  SCAN.freeAt = 0; if (md && md.row) md.row[5] = 1;
  const main = SCAN.worker === false; if (main) SCAN.busy = true;
  let keep = null;
  try {
    const k = SCAN.k++, full = k % 4 === 3, deep = k % 8 === 7;
    keep = UI.test && SCAN.blobOk && now >= TEST.keepNext ? {q: KEEP_Q, crop: TEST.keepN ? 0 : KEEP_CROP, rows: !TEST.rowsPic} : null;
    if (keep) TEST.keepNext = Infinity;        // (one frame at a time is kept; testFrame sets the next time)
    const out = await readImage(bm || VIDEO, w, h, readerOpts(0, deep ? wideFormats() : SLAB_FORMATS), {find: true, full, keep, log: UI.test});
    if (out.t && out.t.glare != null) SCAN.glare = SCAN.glare * 0.6 + out.t.glare * 0.4;
    if (out.t && out.t.len != null) SCAN.lastLen = out.t.len;
    // where the next looks are taken: the middle of the codes just found - moved only when that is somewhere else (160 dots off),
    // and then the looks so far are forgotten (another patch of the picture is sharp on another scale)
    if (out.t && out.t.cen && (!SCAN.focus || Math.hypot(out.t.cen[0] - SCAN.focus[0], out.t.cen[1] - SCAN.focus[1]) > 160)) { SCAN.focus = out.t.cen; FW.ring = []; }
    if (out.sharp != null) SCAN.lastSharp = out.sharp;
    if (keep && !(out.keep && out.keep.orig) && UI.test && TEST.keepNext === Infinity) TEST.keepNext = performance.now() + 300;   // (the picture did not come: ask again soon)
    if (UI.rec) gotReads(out.res, out.w || w, out.h || h, out.ms, UI.recTable, out.sharp, out.t, out.keep,
      {at: now, pick: sharpAt, waited, reader: out.reader, bm: bmMs != null ? bmMs : out.bmMs, rt: performance.now() - now, pf: md && md.pf != null ? md.pf : null});
    if (UI.camErr && UI.camErr.startsWith('Reader')) UI.camErr = null;
  } catch (e) { UI.camErr = 'Reader: ' + (e.message || e); if (keep && UI.test && TEST.keepNext === Infinity) TEST.keepNext = performance.now() + 300; }
  if (main) SCAN.busy = false;
}
// what one frame gave: slabs for the table (or Test mode's list), boxes on the picture, the reading speed
function gotReads(res, w, h, ms, tid, sharp, tm, kept, fx) {
  const now = performance.now();
  SCAN.ms = ms; SCAN.fpsN++;
  if (now - SCAN.fpsT > 2000) { SCAN.fps = SCAN.fpsT ? SCAN.fpsN * 1000 / (now - SCAN.fpsT) : 0; SCAN.fpsN = 0; SCAN.fpsT = now; }
  if (UI.test) {                             // what the report needs: frames, how sharp, how long each step took
    if (!TEST.t0) TEST.t0 = Date.now();
    TEST.last = Date.now(); TEST.frames++; TEST.ms.push(Math.round(ms || 0)); if (sharp != null) TEST.sharps.push(sharp);
    Object.assign(TEST, {mode: VREAD.on ? 'video' : 'live', w, h, lens: VREAD.on ? 'video' : lensLabel()});
    if (!VREAD.on && TEST.frames % 10 === 1) TEST.cam = camInfo();
    if (tm) {
      for (const [k, a] of [['get', TEST.tget], ['find', TEST.tf], ['lines', TEST.tl], ['rows', TEST.tr], ['grey', TEST.ty], ['full', TEST.tw]]) if (tm[k] != null) a.push(Math.round(tm[k]));
      if (tm.glare != null) TEST.tg.push(tm.glare);
      if (tm.len) TEST.lens_.push(tm.len);
      if (tm.st) { TEST.stN++; TEST.boxes += tm.st.boxes; TEST.kept += tm.st.kept; }
      if (tm.ferr) TEST.ferr = tm.ferr;
      if (tm.lerr) TEST.lerr = tm.lerr;
      if (tm.clash) { TEST.clash += tm.clash; for (const c of tm.clashes || []) if (TEST.clashes.length < 40 && !TEST.clashes.includes(c)) TEST.clashes.push(c); }
      if (tm.draw != null) TEST.draws.push(Math.round(tm.draw));
    }
    if (fx) { TEST.rts.push(Math.round(fx.rt)); if (fx.bm != null) TEST.bms.push(Math.round(fx.bm)); if (fx.pick != null) TEST.waits.push(Math.round(fx.waited)); }
    if (res.length > TEST.maxPer) TEST.maxPer = res.length;
    if (!res.length) TEST.empty++;
  }
  const idx = [], cnt = {A: 0, B: 0, C: 0, D: 0}; let dup = false;
  for (const r of res) {
    const cls = POINTS[r.cls] ? r.cls : 'C', kc = certOf(r.text, r.format); let ok = false;
    cnt[cls]++;
    if (UI.test) { const e = testRead(r, cls, w, h); idx.push(e.i + cls); ok = e.ok; }
    else if (kc && tid) { ok = sighted(kc[0] + '|' + kc[1], cls).ok; if (ok) { addScan(kc[0], kc[1], {table: tid, live: true, quiet: true}); dup = true; } }
    if (ok || cls === 'A' || cls === 'B') SCAN.lastHit = now;
    SCAN.boxes.push({pos: r.pos, w, h, t: now, ok});         // grey until the number counts, then green
  }
  SCAN.boxes = SCAN.boxes.filter(b => now - b.t < 1400);
  if (res.length && !SCAN.raf) SCAN.raf = requestAnimationFrame(drawBoxes);
  if (UI.test) { TEST.sure += cnt.A; TEST.strong += cnt.B; TEST.weak += cnt.C + cnt.D; testFrame(res, idx, w, h, ms, sharp, tm, kept, cnt, fx); }
  else if (dup) paintScan();                 // once a frame, however many slabs it held (a slab already on the table: "Already read")
}
// Test mode's record of a code: every sighting with how sure it was and which reader gave it (g the grey-line reader, z
// zxing on the code's lines, w zxing on the whole frame); it COUNTS (ok, and the map turns green) by the same rule as a
// slab at a show - NEED points.
function testRead(r, cls, w, h) {
  const key = r.format + '|' + r.text, dt = detailOf(r), now = Date.now(), secs = Math.round((now - (TEST.t0 || now)) / 100) / 10, ms = Math.round(performance.now() - TEST.p0), inch = inchCode(r, w, h);
  let e = TEST.reads.get(key);
  if (!e) TEST.reads.set(key, e = {i: TEST.reads.size, format: r.format, text: r.text, n: 0, min: dt, last: dt, at: now, seen: secs, first: null, ok: false, pts: 0, solid: 0, A: 0, B: 0, C: 0, D: 0, g: false, z: false, w: false, seenMs: ms, okMs: null, in0: null, in1: null});
  const was = e.ok; tally(e, cls); const now_ok = e.ok; e.ok = was; e.last = dt; e.at = now; e[cls]++;
  const by = String(r.by || ''); if (by.includes('g')) e.g = true; if (by.includes('z')) e.z = true; if (by.includes('w')) e.w = true;
  if (dt != null && (e.min == null || dt < e.min)) e.min = dt;
  if (inch != null) { if (e.in0 == null || inch < e.in0) e.in0 = inch; if (e.in1 == null || inch > e.in1) e.in1 = inch; }
  if (!e.ok && now_ok) {
    e.ok = true; e.first = secs; e.okMs = ms;
    const at = SHEET_OF.get(r.text); if (at) TEST.sheetN.set(at[0], (TEST.sheetN.get(at[0]) || 0) + 1);
    setTimeout(paintScan, 0);
  }
  return e;
}
const testOk = () => { let n = 0; for (const r of TEST.reads.values()) if (r.ok) n++; return n; };
// EVERY FRAME OF A TEST LEAVES A LINE, AND SOME LEAVE THEIR PICTURE (2026-11-10; Brett: "the previous builds have not been
// effective enough because the data that was collected from the test runs was insufficient ... if there's any stuff you
// can add to the build for collecting data, then please do so"). A screenshot or a screen recording has a third of the
// camera's detail - the bars are not in it. So Test mode keeps up to KEEP_MAX frames as the camera gave them (the worker
// makes the JPEG before anything touches the frame; the first one a second into the test, then every KEEP_GAP_MS - and
// when there are too many, every other one goes and the gap doubles, so a test of any length is covered end to end),
// what was read in each and where, the camera's settings at that moment, and for every frame a line (LOG_FIELDS).
// "Save test data" (saveTestData) hands all of it over as one file. THE SEVEN FILES OF 2026-11-09 ARE WHAT g13 WAS BUILT
// ON: real frames with known answers, replayed through every idea before it went into the app.
const LOG_FIELDS = ['ms since start', 'whole-frame pass too', 'sharpness', 'glare per mille', 'boxes found', 'boxes kept', 'median box length', 'reading ms', 'pixels ms', 'find ms', 'lines ms', 'zxing on lines ms', 'grey-line ms', 'whole pass ms', 'sure', 'strong', 'weak or faint', 'picture kept',
  // g14 (times here: ms since the record tap; add clock.firstResultMs to 'ms since start' to compare)
  'taken: ms since the record tap', 'camera frame number', 'reader thread', 'sharpness where the codes are (the pick; null: not looked at)', 'ms a reader waited for this frame', 'copy ms (the frame as a bitmap)', 'round trip ms (taken to read)', 'draw ms (in the reader thread)', 'zoom',
  'brightness: mean', 'darkest 1%', 'brightest 1%', 'blown out %', 'grain', 'distance by code size, inches', 'tilt, degrees from flat',
  'codes: number in codes[] + A sure / B strong / C weak / D faint (the grey-line reader alone: helps, never counts by itself)'];
// every box the finder found in a frame, read or not (frames.json: boxes[frame] = rows in this order)
const BOX_FIELDS = ['x of its middle', 'y of its middle', 'length, dots', 'thickness, dots', 'angle, degrees', 'contrast x100', 'kind: 1 on its side + 2 aslant + 4 found on the coarse level',
  'not cut: 0 = lines were cut from it, 1 over a limit (too many boxes, too big, out of time), 2 too few rows of bars, 3 its rows do not agree (print, or too little detail)', 'rows of bars', 'how well its rows agree x100', 'blown out % of its rows', 'brightness of its rows',
  'grey-line reader: fit x100 (null: no start and stop found)', 'its lead over the next best reading x100', 'blur it read at, modules x100', 'symbols', 'dots a module x100', 'its text (any reading whose check symbol agrees - right or wrong)',
  'zxing on its lines: C Code 128, I ITF', 'lines it read it on', 'its text', 'class given: A sure, B strong, C weak, D faint, empty: none'];
// HOW FAR, BY THE SIZE OF THE CODES (g14; Brett: "is there a way to incorporate depth data?" - a page gets none from an
// iPhone's depth sensor, but a slab's barcode is a ruler: 17.5 mm long on a PSA label, 18.4 on a CGC one). His seven
// tests, measured with a ruler, fix the camera's scale (FPX: a thing's dots in the picture = FPX x its size / its
// distance): 2,750-2,800 at 4K from the bars' modules at both 9 and 13.4 inches; the finder's boxes run 4-7% long
// (FPX_BOX 2,900); the 3x lens is 77 mm against 26. Per frame: the median box (inchBox); per code: its own length (inchCode).
const FPX = 2775, FPX_BOX = 2900, CODE_MM = {psa: 17.5, cgc: 18.4};
const lensTimes = () => VREAD.on ? null : lensLabel() === '3x' ? 77 / 26 : lensLabel() === '2x' ? 2 : 1;
const inchBox = (len, w, h) => { const z = lensTimes(); return len && z ? Math.round(FPX_BOX * Math.max(w, h) / 3840 * z * 17.9 / len / 25.4 * 10) / 10 : null; };
function inchCode(r, w, h) {                  // one reading -> inches, by the code's own length in the frame
  const P = r.pos, z = lensTimes(), kc = certOf(r.text, r.format); if (!P || !P.topLeft || !z || !kc) return null;
  const d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), along = (d(P.topLeft, P.topRight) + d(P.bottomLeft, P.bottomRight)) / 2;
  return along > 20 ? Math.round(FPX * Math.max(w, h) / 3840 * z * CODE_MM[kc[0]] / along / 25.4 * 10) / 10 : null;
}
function camNow() {                           // what the camera says of itself right now (a phone gives few of these; a focus distance would show hunting)
  const tr = SCAN.stream && SCAN.stream.getVideoTracks()[0], o = {};
  try { const st = tr.getSettings(); for (const k of ['width', 'height', 'frameRate', 'zoom', 'torch', 'focusDistance', 'focusMode', 'exposureMode', 'exposureTime', 'exposureCompensation', 'iso', 'whiteBalanceMode', 'colorTemperature']) if (st[k] != null) o[k] = typeof st[k] === 'number' ? Math.round(st[k] * 1000) / 1000 : st[k]; } catch (e) {}
  return o;
}
function testFrame(res, idx, w, h, ms, sharp, tm, kept, cnt, fx) {
  const t = Date.now() - TEST.t0, r0 = v => v == null ? null : Math.round(v), has = !!(kept && kept.orig), st = (tm && tm.st) || {}, T = tm || {}, F = fx || {}, I = T.img || {};
  const dist = inchBox(T.len, w, h); if (dist != null) TEST.dists.push(dist);
  let zoom = null; try { const z = SCAN.stream && SCAN.stream.getVideoTracks()[0].getSettings().zoom; if (z != null) zoom = Math.round(z * 100) / 100; } catch (e) {}
  TEST.log.push([t, T.full != null ? 1 : 0, sharp == null ? null : sharp, T.glare != null ? Math.round(T.glare * 1000) : null, st.boxes == null ? null : st.boxes, st.kept == null ? null : st.kept, T.len || null,
    r0(ms), r0(T.get), r0(T.find), r0(T.lines), r0(T.rows), r0(T.grey), r0(T.full), cnt.A, cnt.B, cnt.C + cnt.D, has ? 1 : 0,
    F.at != null ? Math.round(F.at - TEST.p0) : null, F.pf != null ? F.pf : null, F.reader != null ? F.reader : null, F.pick != null ? F.pick : null, F.pick != null ? r0(F.waited) : null, r0(F.bm), r0(F.rt), r0(T.draw), zoom,
    I.mean != null ? I.mean : null, I.p1 != null ? I.p1 : null, I.p99 != null ? I.p99 : null, I.hot != null ? I.hot : null, I.grain != null ? I.grain : null, dist, TEST.tilt == null ? null : Math.round(TEST.tilt), idx]);
  TEST.fbox.push(T.boxes || null); if (TEST.tilt != null) TEST.tilts.push(Math.round(TEST.tilt));
  if (TEST.log.length === 1) TEST.keepNext = performance.now() + 1000;
  TEST.live = {sharp, idx, cnt, st, dist};
  if (kept && kept.err) TEST.keepErr = kept.err;
  if (has) {
    const q = P => P && P.topLeft ? [P.topLeft, P.topRight, P.bottomRight, P.bottomLeft].flatMap(c => [Math.round(c.x), Math.round(c.y)]) : null;
    TEST.keep.push({t, frame: TEST.frames, kind: T.full != null ? 'fw' : 'f', w, h, sharp, glare: T.glare != null ? Math.round(T.glare * 1000) / 1000 : null, cam: camNow(), blob: kept.orig, crop: kept.crop || null,
      reads: res.map((r, j) => [idx[j], String(r.by || ''), r.lines || 0, r.fit == null ? null : r.fit, r.gap == null ? null : r.gap, q(r.pos)])});
    TEST.keepN++;
    if (kept.rows && !TEST.rowsPic) TEST.rowsPic = {blob: kept.rows, frame: TEST.frames, t};
    if (TEST.keep.length > KEEP_MAX) { TEST.keep = TEST.keep.filter((x, i) => i % 2 === 0); TEST.keepGap *= 2; }
    TEST.keepNext = performance.now() + TEST.keepGap;
  }
  paintLive();
}
// THE LITTLE MAP AND THE NUMBERS BESIDE THE STOP BUTTON (Test mode, redrawn every frame): there for a SCREEN RECORDING to
// capture - "I hope taking a screen recorded video of the test run is sufficient". The map is the printed sheet in view,
// five by ten: bright = sighted in the frame just read, dim = counted earlier, dark = not yet; so the recording shows
// which codes each frame gets, and when the last ones come in. The numbers: frames a second, the frame's sharpness, the
// glare, the boxes the finder kept of those it found, this frame's sure / strong / weak readings, seconds since a new
// code counted, pictures kept.
const LIVE = {cells: null, sheet: 0};
function paintLive() {
  const st = $('live-stat'), mp = $('live-map'); if (!st || !mp) return;
  if (!(UI.test && UI.rec && TEST.live)) { if (st.textContent) st.textContent = ''; if (mp.firstChild) mp.innerHTML = ''; LIVE.cells = null; return; }
  const L = TEST.live, d = v => v == null ? '-' : v;
  st.textContent = (SCAN.fps ? SCAN.fps.toFixed(1) : '-') + ' f/s\nsharp ' + d(L.sharp) + '\nglare ' + (SCAN.glare * 100).toFixed(1) + '%\nboxes ' + d(L.st.kept) + '/' + d(L.st.boxes) + '\nA ' + L.cnt.A + ' B ' + L.cnt.B + ' C ' + (L.cnt.C + L.cnt.D) +
    '\nnew ' + Math.max(0, (performance.now() - (SCAN.lastNew || 0)) / 1000).toFixed(0) + ' s ago\npics ' + TEST.keep.length +
    '\n' + (L.dist != null ? '~' + L.dist.toFixed(0) + ' in' : '- in') + (TEST.tilt != null ? ' tilt ' + Math.round(TEST.tilt) : '');
  let top = 0, best = 2; for (const [sh, n] of TEST.sheetN) if (n > best) { best = n; top = sh; }
  if (!top) { if (mp.firstChild) mp.innerHTML = ''; LIVE.cells = null; return; }
  if (!LIVE.cells || LIVE.sheet !== top || mp.childNodes.length !== 50) { mp.innerHTML = '<b></b>'.repeat(50); LIVE.cells = [...mp.childNodes]; LIVE.sheet = top; }
  const state = new Uint8Array(50), order = [...TEST.reads.values()];
  for (const r of order) { const at = r.ok && SHEET_OF.get(r.text); if (at && at[0] === top) state[at[1]] = 1; }
  for (const x of L.idx) { const r = order[parseInt(x, 10)], at = r && SHEET_OF.get(r.text); if (at && at[0] === top) state[at[1]] = 2; }
  for (let i = 0; i < 50; i++) { const c = state[i] === 2 ? 'n' : state[i] ? 'r' : ''; if (LIVE.cells[i].className !== c) LIVE.cells[i].className = c; }
}
// Brett, 2026-11-09: "something where your feedback is more reliable than some screenshots" - Test mode's numbers as text
// to paste into the chat: the camera, the speed, how sharp the frames were (blur vs too little detail), every code with
// its finest detail, how often and how surely it was read, by which reader, and when it counted.
function testStats() {
  const sh = TEST.sharps.slice().sort((a, b) => a - b), q = p => sh.length ? sh[Math.min(sh.length - 1, Math.floor(p * sh.length))] : null;
  const best = q(0.9), rows = [...TEST.reads.values()];
  return {sh, q, best, sharpPct: best ? Math.round(100 * sh.filter(v => v >= best / 2).length / sh.length) : null, rows, ok: rows.filter(r => r.ok)};
}
const perFrame = (c, n) => n ? Math.round(c / n * 10) / 10 : null;
function testReport() {
  const st = testStats(), ms = TEST.ms.slice().sort((a, b) => a - b), secs = TEST.t0 ? (TEST.last - TEST.t0) / 1000 : 0;
  const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
  return {report: 'Slab Show Scanner test', version: APP_VERSION, test: TEST.step ? {number: TEST.step, of: TEST_PLAN.length, what: TEST.label} : null, at: new Date().toISOString(), phone: (/\(([^)]+)\)/.exec(navigator.userAgent) || [])[1] || '', browser: navigator.userAgent, homeScreenApp: !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches)), screen: [window.innerWidth, window.innerHeight, window.devicePixelRatio || 1],
    mode: TEST.mode, camera: TEST.w + 'x' + TEST.h, lens: TEST.lens, cameraDetails: TEST.mode === 'live' ? TEST.cam || camInfo() : null, seconds: Math.round(secs), frames: TEST.frames,
    framesPerSecond: secs ? Math.round(TEST.frames / secs * 10) / 10 : null, msPerRead: ms.length ? ms[Math.floor(ms.length / 2)] : null,
    timing: {pixelsMs: med(TEST.tget), findMs: med(TEST.tf), linesMs: med(TEST.tl), zxingOnLinesMs: med(TEST.tr), greyLineMs: med(TEST.ty), wholePassMs: med(TEST.tw), copyMs: med(TEST.bms), drawMs: med(TEST.draws), roundTripMs: med(TEST.rts)}, finder: SCAN.finder, finderError: TEST.ferr, logError: TEST.lerr,
    wholePassReadingsDropped: {count: TEST.clash, texts: TEST.clashes, why: 'a linear reading of the whole-frame pass at a box where the finder\'s readers were sure of another'},
    conditions: {polarizer: TEST.pol, distanceMeasuredInches: TEST.distIn || null, note: TEST.note || null}, distanceByCodeSizeInches: med(TEST.dists), tiltDegrees: med(TEST.tilts), motion: TEST.moState || 'not asked',
    app: {fastReading: optFast(), readers: SCAN.worker === false ? 0 : readersNow().length, framePick: pickState(), framesPassedOver: TEST.passed, waitedMsMedian: med(TEST.waits), lookMsMedian: med(TEST.probes), cameraFramesSeen: TEST.vfl.length, video: optVideo() ? TEST.vid.length ? 'recorded' : TEST.vidErr || 'not recorded' : 'off'}, glarePct: TEST.tg.length ? Math.round(med(TEST.tg) * 1000) / 10 : null,
    perFrame: {boxesFound: perFrame(TEST.boxes, TEST.stN), boxesKept: perFrame(TEST.kept, TEST.stN), medianBoxLength: med(TEST.lens_), sure: perFrame(TEST.sure, TEST.frames), strong: perFrame(TEST.strong, TEST.frames), weak: perFrame(TEST.weak, TEST.frames)}, mostCodesInOneFrame: TEST.maxPer,
    framesWithNoCode: TEST.empty,
    sharpness: {low: st.q(0.1), median: st.q(0.5), high: st.best}, sharpFramesPct: st.sharpPct, codes: st.ok.length, sightedButNotCounted: st.rows.length - st.ok.length,
    countedBy: {greyLineOnly: st.ok.filter(r => r.g && !r.z && !r.w).length, zxingOnly: st.ok.filter(r => !r.g).length, both: st.ok.filter(r => r.g && (r.z || r.w)).length},
    listFields: ['kind', 'text', 'finest detail (dots a bar)', 'sightings', 'second it counted (null: never)', 'second first sighted', 'sure / strong / weak / faint sightings', 'readers: g grey-line, z zxing on lines, w zxing on the whole frame', 'first sighted: ms since the record tap', 'counted: ms since the record tap', 'nearest, inches (by its size)', 'farthest, inches'],
    list: st.rows.sort((a, b) => (a.first == null ? 1e9 : a.first) - (b.first == null ? 1e9 : b.first)).map(r => [fmtName(r.format), r.text, r.min == null ? null : Math.round(r.min * 100) / 100, r.n, r.first, r.seen, r.A + '/' + r.B + '/' + r.C + '/' + r.D, (r.g ? 'g' : '') + (r.z ? 'z' : '') + (r.w ? 'w' : ''), r.seenMs, r.okMs, r.in0, r.in1])};
}
// THE TEST-DATA FILE: a ZIP, made here (the pictures are JPEGs already, so they are stored as they are - no compressing).
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
async function crcOf(blob) {                   // (8 MB at a time: a test's video is tens of megabytes)
  let c = 0xFFFFFFFF; const STEP = 8 << 20;
  for (let o = 0; o < blob.size; o += STEP) { const u8 = new Uint8Array(await blob.slice(o, o + STEP).arrayBuffer()); for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); }
  return (c ^ 0xFFFFFFFF) >>> 0;
}
async function zipStore(files) {              // [{name, blob}] -> a Blob
  const enc = new TextEncoder(), parts = [], cen = [], d = new Date(); let off = 0;
  const date = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1;
  for (const f of files) {
    const name = enc.encode(f.name), crc = await crcOf(f.blob), n = f.blob.size;
    const lh = new DataView(new ArrayBuffer(30)), ch = new DataView(new ArrayBuffer(46));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true); lh.setUint32(18, n, true); lh.setUint32(22, n, true); lh.setUint16(26, name.length, true);
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, n, true); ch.setUint32(24, n, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    parts.push(lh.buffer, name, f.blob); cen.push(ch.buffer, name); off += 30 + name.length + n;
  }
  let size = 0; for (const c of cen) size += c.byteLength;
  const eo = new DataView(new ArrayBuffer(22)); eo.setUint32(0, 0x06054b50, true); eo.setUint16(8, files.length, true); eo.setUint16(10, files.length, true); eo.setUint32(12, size, true); eo.setUint32(16, off, true);
  return new Blob([...parts, ...cen, eo.buffer], {type: 'application/zip'});
}
async function buildTestZip() {               // made at Stop: report.json (the numbers, every frame's line, what each kept picture holds) + the pictures
  // g14: + the video of the whole test (video-1.mp4), frames.json (every box of every frame read; the camera's frames as
  // they came) and motion.json (the phone's movement and tilt, 60 times a second). What belongs to THIS test is taken
  // hold of before anything is awaited - the next test may start while the video is still being closed.
  const vids = TEST.vid, platP = TEST.platP, fbox = TEST.fbox, vfl = TEST.vfl, mo = TEST.mo, ti = TEST.ti, ev = TEST.ev, moState = TEST.moState, moInt = TEST.moInt, camRaw = TEST.camRaw, step = TEST.step, pol = TEST.pol,
    clock = {startedAt: TEST.wall0 ? new Date(TEST.wall0).toISOString() : null, firstResultMs: TEST.t0 && TEST.wall0 ? TEST.t0 - TEST.wall0 : null, note: "frameLog's 'ms since start' counts from the first frame read; every other time counts from the record tap - add firstResultMs to compare"};
  const rep = testReport(), p2 = n => ('0' + n).slice(-2), d = new Date(), files = [];
  rep.codes = [...TEST.reads.values()].map(r => [fmtName(r.format), r.text]);
  rep.frameFields = LOG_FIELDS; rep.frameLog = TEST.log;
  rep.pictures = TEST.keep.map((k, i) => {
    const name = 'frame-' + p2(i + 1) + '-' + (k.t / 1000).toFixed(1) + 's-' + k.kind + '.jpg'; files.push({name, blob: k.blob});
    if (k.crop) files.push({name: 'frame-' + p2(i + 1) + '-middle-lossless.png', blob: k.crop});
    return {file: name, msSinceStart: k.t, frame: k.frame, readBy: k.kind === 'fw' ? 'the finder, and zxing on the whole frame' : 'the finder', width: k.w, height: k.h, sharpness: k.sharp, glare: k.glare, camera: k.cam,
      readsFields: ['code (number in codes[]) + A sure / B strong / C weak / D faint', 'readers: g grey-line, z zxing on the lines, w zxing on the whole frame', 'lines zxing read it on', 'grey-line fit', 'grey-line lead over its next best reading', 'corners x,y: top-left, top-right, bottom-right, bottom-left'], reads: k.reads};
  });
  if (TEST.rowsPic) {                          // the first kept frame's codes as zxing was handed them: one row a line, three treatments of each
    const name = 'lines-frame' + TEST.rowsPic.frame + '.png'; files.push({name, blob: TEST.rowsPic.blob});
    rep.linesPicture = {file: name, frame: TEST.rowsPic.frame, msSinceStart: TEST.rowsPic.t};
  }
  rep.keepSettings = {most: KEEP_MAX, jpegQuality: KEEP_Q, lastGapMs: TEST.keepGap, error: TEST.keepErr};
  rep.clock = clock; rep.eventFields = ['ms since the record tap', 'what', 'detail']; rep.events = ev; rep.cameraRaw = camRaw;
  const pics = TEST.keep.length;
  await Promise.race([Promise.all(vids.map(v => v.done)), new Promise(res => setTimeout(res, 4000))]);   // the video's last piece arrives after Stop
  let plat = null; try { plat = await Promise.race([platP, new Promise(res => setTimeout(() => res(null), 3000))]); } catch (e) {}
  rep.platform = Object.assign({}, plat || {}, {readerThread: SCAN.plat});
  let vmb = 0;
  rep.video = vids.map((v, i) => {
    const type = (v.mime || 'video/mp4').split(';')[0], name = 'video-' + (i + 1) + (/webm/.test(type) ? '.webm' : '.mp4'), blob = new Blob(v.chunks, {type});
    if (blob.size) { files.push({name, blob}); vmb += blob.size; }
    return {file: blob.size ? name : null, type: v.mime, bitsPerSecondAsked: v.bps, startedMs: v.at, firstPieceMs: v.first, endedMs: v.end, bytes: blob.size, megabitsPerSecond: v.end && v.end > v.at ? Math.round(blob.size * 8 / (v.end - v.at) / 100) / 10 : null, cutShort: v.cut || null, error: v.err || null};
  });
  files.push({name: 'frames.json', blob: new Blob([JSON.stringify({boxFields: BOX_FIELDS, boxes: fbox, note: 'boxes[i] belongs to frameLog[i] of report.json',
    cameraFrameFields: ['ms since the record tap (when the page was told of the frame)', 'media time, ms', 'frame number', 'capture time, ms since the record tap (where the browser tells)', 'sharpness where the codes are (null: no reader was free, not looked at)', '1 = handed to a reader'], cameraFrames: vfl})], {type: 'application/json'})});
  files.push({name: 'motion.json', blob: new Blob([JSON.stringify({state: moState || 'not asked', intervalAsGiven: moInt,
    fields: ['ms since the record tap', 'acceleration x, y, z (m/s2, gravity taken off)', '', '', 'acceleration with gravity x, y, z', '', '', 'turning: alpha, beta, gamma (degrees a second)', '', ''], rows: mo,
    tiltFields: ['ms since the record tap', 'alpha', 'beta', 'gamma (degrees)'], tilt: ti})], {type: 'application/json'})});
  files.unshift({name: 'report.json', blob: new Blob([JSON.stringify(rep)], {type: 'application/json'})});
  const blob = await zipStore(files), name = 'scanner-test-' + APP_VERSION + (step ? '-t' + step : '') + (pol ? '-pol' : '') + '-' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()) + '.zip';
  let file = null, parts = [];                 // parts: the same files one by one, for a phone that will not share a ZIP
  try { file = new File([blob], name, {type: 'application/zip'}); const stem = name.replace(/\.zip$/, '-'); parts = files.map(f => new File([f.blob], stem + f.name, {type: f.blob.type || 'application/octet-stream'})); } catch (e) {}
  return {blob, name, file, parts, pics, video: vmb > 0, mb: Math.max(0.1, Math.round(blob.size / 104857.6) / 10), saved: false, note: ''};
}
// One tap: the phone's share sheet with the file (AirDrop, Save to Files...). It has to open straight from the tap, so
// nothing is awaited before it - the file was made at Stop. Where a browser will not share a file, it is downloaded.
function saveTestData(separate) {             // separate: the pictures and the report as files of their own (the small link under the button)
  const z = TEST.zip; if (!z) return;
  const download = why => {
    const a = document.createElement('a'); a.href = z.url || (z.url = URL.createObjectURL(z.blob)); a.download = z.name; document.body.appendChild(a); a.click(); a.remove();
    z.saved = true; z.note = (why ? why + ' ' : '') + 'Downloaded as ' + z.name + ' (Files app > Downloads on an iPhone). If nothing arrived, try "as separate files" below, or open the scanner in Safari itself and run the test there.'; paintScan();
  };
  const files = separate ? z.parts || [] : z.file ? [z.file] : [];
  let can = false; try { can = !!(files.length && navigator.share && navigator.canShare && navigator.canShare({files})); } catch (e) {}
  if (!can) { if (!separate) return download(''); z.note = 'This browser will not share the separate files.'; return paintScan(); }
  navigator.share({files}).then(() => { z.saved = true; z.note = 'Handed over' + (separate ? ' as ' + files.length + ' separate files.' : ' as ' + z.name + '.') + ' (Tap again to send it once more.)'; paintScan(); },
    e => { if (e && e.name === 'AbortError') return; const why = String(e && e.message || e).slice(0, 60); if (separate) { z.note = 'Sharing the separate files did not work (' + why + ').'; paintScan(); } else download('The share sheet did not open (' + why + ').'); });
}
async function copyReport() {
  if (!TEST.frames) return toast('Record a test first, then copy its report.');
  const txt = JSON.stringify(testReport());
  try { await navigator.clipboard.writeText(txt); UI.reportText = null; toast('Report copied - paste it into the chat.'); }
  catch (e) { UI.reportText = txt; toast('Copy was blocked - select the report below and copy it.'); }
  paintScan();
}
// EVERYTHING ELSE A TEST LEAVES BEHIND (g14, 2026-11-10; Brett: "i want you have access to literally all data during the
// barcode test experiments so that we can successfully optimize its reading abilities" - speed, depth, motion).
// - tev: what happened when (the camera opened, a lens was changed, the video began, the app went to the background).
// - THE PHONE'S MOVEMENT: its motion sensors, 60 times a second - how fast it turns (what smears a frame) and which way
//   gravity pulls (its tilt: 0 = lying flat over the sheet). An iPhone asks once ("Motion & Orientation Access"), on the
//   tap that starts a test; without a yes the file says so and the test runs all the same.
// - THE VIDEO OF THE WHOLE TEST: the camera's own stream, recorded by the browser beside the reading (MediaRecorder, H.264
//   in an MP4 on an iPhone, asked for ~40 Mbit/s at 4K) - EVERY frame, not only the three to six a second that were read,
//   so any way of choosing or combining frames can be tried afterwards on what the phone really saw. A new piece starts
//   whenever the camera is opened again (a lens change). Over VID_MAX bytes the video stops and the test goes on.
// - at Stop, once: what a camera frame is made of when the browser hands it over directly (VideoFrame) and how long
//   copying it takes - for a later, faster way of getting frames to the readers.
function tev(what, detail) { if (UI.test && TEST.p0 && TEST.ev.length < 500) TEST.ev.push([Math.round(performance.now() - TEST.p0), what, detail == null ? '' : String(detail).slice(0, 300)]); }
const MO = {on: false, m: null, o: null};
function motionStart() {                     // called on the record tap itself (an iPhone only asks then)
  if (!window.DeviceMotionEvent) { TEST.moState = 'this browser has no motion sensors for a page'; return; }
  const f3 = v => v == null ? null : Math.round(v * 1000) / 1000, at = e => { const now = performance.now(), ts = e.timeStamp; return Math.round((ts > 0 && Math.abs(now - ts) < 2000 ? ts : now) - TEST.p0); };
  const go = () => {
    if (MO.on) return;
    MO.m = e => {
      if (!(UI.test && UI.rec)) return;
      const a = e.acceleration || {}, g = e.accelerationIncludingGravity || {}, r = e.rotationRate || {};
      if (TEST.mo.length < 30000) TEST.mo.push([at(e), f3(a.x), f3(a.y), f3(a.z), f3(g.x), f3(g.y), f3(g.z), f3(r.alpha), f3(r.beta), f3(r.gamma)]);
      if (TEST.moInt == null && e.interval != null) TEST.moInt = e.interval;
      if (g.z != null) { const n = Math.hypot(g.x || 0, g.y || 0, g.z); if (n > 1) { const t = Math.acos(Math.min(1, Math.abs(g.z) / n)) * 180 / Math.PI; TEST.tilt = TEST.tilt == null ? t : TEST.tilt * 0.8 + t * 0.2; } }
    };
    MO.o = e => { if (UI.test && UI.rec && TEST.ti.length < 30000) TEST.ti.push([at(e), f3(e.alpha), f3(e.beta), f3(e.gamma)]); };
    window.addEventListener('devicemotion', MO.m); window.addEventListener('deviceorientation', MO.o); MO.on = true;
  };
  go();                                        // (listening costs nothing; an iPhone sends nothing until it has been allowed)
  if (typeof DeviceMotionEvent.requestPermission === 'function') {
    TEST.moState = 'asked';
    const T = TEST.ev;                         // (the answer may come after the test)
    DeviceMotionEvent.requestPermission().then(st => { if (TEST.ev === T) { TEST.moState = st; tev('motion', st); } },
      e => { if (TEST.ev === T) { TEST.moState = 'not allowed: ' + String(e && e.message || e).slice(0, 80); tev('motion', TEST.moState); } });
  } else TEST.moState = 'on';
}
function motionStop() { if (MO.m) window.removeEventListener('devicemotion', MO.m); if (MO.o) window.removeEventListener('deviceorientation', MO.o); MO.on = false; MO.m = MO.o = null; }
const VID = {mr: null}, VID_MAX = 200e6;
function vidStart() {
  if (!(UI.test && UI.rec && optVideo()) || VID.mr || !SCAN.stream) return;
  if (!window.MediaRecorder) { TEST.vidErr = 'this browser records no video'; return; }
  const st = SCAN.settings || {}, px = (st.width || 3840) * (st.height || 2160), bps = Math.round(Math.max(6e6, Math.min(60e6, px * 4.8)));   // 4K: 40 Mbit/s
  let used = 0; for (const v of TEST.vid) used += v.bytes;
  if (used > VID_MAX) return;
  // the kinds of file tried in turn (an iPhone: H.264 in an MP4); the last try leaves the kind to the browser
  let mr = null, why = '';
  for (const t of ['video/mp4;codecs=avc1.640033', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', '']) {
    try {
      if (t && !MediaRecorder.isTypeSupported(t)) continue;
      mr = new MediaRecorder(SCAN.stream, Object.assign({videoBitsPerSecond: bps}, t ? {mimeType: t} : {}));
      break;
    } catch (e) { mr = null; why = String(e && e.message || e).slice(0, 80); }
  }
  if (!mr) { TEST.vidErr = 'the video did not start: ' + (why || 'no kind of video file is offered'); tev('video-error', TEST.vidErr); return; }
  const seg = {mime: mr.mimeType || '', bps, at: Math.round(performance.now() - TEST.p0), first: null, end: null, chunks: [], bytes: 0, err: null, cut: null, done: null}, T = TEST.vid;
  seg.done = new Promise(res => { mr.onstop = () => { seg.end = Math.round(performance.now() - TEST.p0); if (VID.mr === mr) VID.mr = null; res(); }; });
  mr.onerror = e => { seg.err = String((e && e.error && (e.error.name || e.error.message)) || 'error').slice(0, 80); };
  mr.ondataavailable = e => {
    if (!e.data || !e.data.size) return;
    if (seg.first == null) seg.first = Math.round(performance.now() - TEST.p0);
    seg.chunks.push(e.data); seg.bytes += e.data.size;
    let all = 0; for (const v of T) all += v.bytes;
    if (all > VID_MAX && VID.mr === mr) { seg.cut = 'over ' + Math.round(VID_MAX / 1e6) + ' MB'; tev('video-cut', seg.cut); vidEnd(); }
  };
  try {
    try { mr.start(1000); } catch (e) { mr.start(); }      // a piece a second: what was recorded is there even if the end is not
    VID.mr = mr; TEST.vid.push(seg); tev('video', (seg.mime || 'the browser\'s own kind') + ' at ' + Math.round(bps / 1e6) + ' Mbit/s');
  } catch (e) { TEST.vidErr = 'the video did not start: ' + String(e && e.message || e).slice(0, 80); tev('video-error', TEST.vidErr); }
}
function vidEnd() { const mr = VID.mr; VID.mr = null; if (mr && mr.state !== 'inactive') { try { mr.stop(); } catch (e) {} } }
async function framePlat() {                 // (its first lines run at once, on the frame the camera shows at Stop; the copying after)
  const o = {videoFrame: typeof VideoFrame !== 'undefined', trackProcessor: typeof MediaStreamTrackProcessor !== 'undefined', frameCallback: !!VIDEO.requestVideoFrameCallback, cores: navigator.hardwareConcurrency || null, memoryGB: navigator.deviceMemory || null}, r1 = v => Math.round(v * 10) / 10;
  let f = null;
  try {
    if (!o.videoFrame || !VIDEO.videoWidth) return o;
    const t0 = performance.now(); f = new VideoFrame(VIDEO); o.makeMs = r1(performance.now() - t0);
    Object.assign(o, {format: f.format, coded: [f.codedWidth, f.codedHeight], shown: [f.displayWidth, f.displayHeight]});
    try { const n = f.allocationSize(), buf = new Uint8Array(n), t1 = performance.now(), lay = await f.copyTo(buf); o.copyMs = r1(performance.now() - t1); o.bytes = n; o.planes = lay.map(p => [p.offset, p.stride]); }
    catch (e) { o.copyError = String(e && e.message || e).slice(0, 100); }
    try { const rect = {x: 0, y: 0, width: 320, height: 320}, n = f.allocationSize({rect}), buf = new Uint8Array(n), t2 = performance.now(); await f.copyTo(buf, {rect}); o.copyPieceMs = r1(performance.now() - t2); o.pieceBytes = n; }
    catch (e) { o.copyPieceError = String(e && e.message || e).slice(0, 100); }
  } catch (e) { o.error = String(e && e.message || e).slice(0, 100); }
  try { if (f) f.close(); } catch (e) {}
  return o;
}
function drawBoxes() {                       // green boxes on each code read, fading over a second and a half
  SCAN.raf = 0;
  const cv = $('vf-boxes'), vf = $('vf'); if (!cv || !vf) return;
  const cw = vf.clientWidth, ch = vf.clientHeight, dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
  const ctx = cv.getContext('2d'), now = performance.now();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
  let live = 0;
  for (const b of SCAN.boxes) {
    const age = (now - b.t) / 1400, P = b.pos; if (age >= 1 || !P || !P.topLeft) continue;
    live++;
    const s = Math.min(cw / b.w, ch / b.h), dx = (cw - b.w * s) / 2, dy = (ch - b.h * s) / 2;   // the picture is shown whole (object-fit: contain)
    ctx.beginPath();
    [P.topLeft, P.topRight, P.bottomRight, P.bottomLeft].forEach((p, i) => { const x = p.x * s + dx, y = p.y * s + dy; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.closePath(); ctx.globalAlpha = 1 - age; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.fillStyle = b.ok ? 'rgba(61,214,140,.22)' : 'rgba(233,238,244,.12)'; ctx.strokeStyle = b.ok ? '#3DD68C' : '#E9EEF4'; ctx.fill(); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (live) SCAN.raf = requestAnimationFrame(drawBoxes);
}
function addScan(grader, cert, opts) {
  const tid = (opts && opts.table) || UI.recTable, live = !!(opts && opts.live), busy = UI.rec || VREAD.on;
  if (!tid) return null;
  const have = slabsArr().find(sl => !sl.demo && sl.grader === grader && sl.cert === cert);   // once a show, whichever table
  if (have) { if (busy) { const ht = have.t !== tid ? tableOf(have.t) : null; UI.dup = 'Already read' + (ht ? ' at Table ' + ht.n : '') + ': ' + gkLabelShort(have) + ' (counted once)'; if (!(opts && opts.quiet)) recDraw(); } return have; }
  const sid = 's' + (S.seq++) + '-' + Date.now().toString(36);
  const sl = {id: sid, t: tid, grader, cert, at: Date.now(), look: 'queued', mode: 'pct', vd: null, vp: null, st: 'new'};
  S.slabs[sid] = sl; save();
  queueScan(grader, cert);                   // -> scans.csv
  ebScan(sl);                                // is it on eBay? (only with Show's Check eBay switch on)
  UI.feed = [{sid}].concat(UI.feed).slice(0, 6); UI.feedN++; UI.dup = null;
  if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) {}
  if (busy) recDraw(); else render();
  return sl;
}
// A CERT TYPED ON A TABLE (g63, 2026-12-24; Brett: "Previously, I could add the following cert number, but now it's not letting
// me"): it had been added four minutes before. The slab was listed at the top of the table, out of sight from the box at the
// bottom, and nothing said so; typed again it is a duplicate, and a duplicate was passed over without a word, the number
// left standing in the box. Now every Add says what became of it, and a slab this table already has is brought into view.
function certAdd(grader, cert) {
  const T = tableOf(UI.openTable); if (!T) return render();
  const had = slabsArr().find(q => !q.demo && q.grader === grader && q.cert === cert);
  if (had && !tableOf(had.t)) { had.t = T.id; save(); }     // (its own table is gone: it comes to this one)
  UI.addCert = '';
  const sl = had || addScan(grader, cert, {table: T.id}); if (!sl) return render();
  const took = sl.tookName;
  try { readsApply(); } catch (e) { /* the next look */ }    // a slab read before (the same cert at an earlier show) is a card at once
  render();
  const link = linkOnly(sl), nm = link ? String(grader).toUpperCase() + ' ' + cert : gkLabelShort(sl), at = tableOf(sl.t) || T;
  if (sl.t === T.id && had) setTimeout(() => { const r = [...document.querySelectorAll('#main [data-id]')].find(q => q.dataset.id === (link ? 'lk-' : '') + sl.id); if (r) { r.scrollIntoView({block: 'center'}); r.classList.add('hit'); } }, 30);
  if (!took && sl.tookName) return;                          // (readsApply has just said that it took the place of the one added by name)
  toast(!had ? 'Added to Table ' + T.n + ': ' + nm + '.' + (link ? ' It is at the top of the table until its cert page is read.' : '')
    : sl.t === T.id ? 'Already on this table: ' + nm + '.' : 'Already on Table ' + at.n + ': ' + nm + '. A slab counts once a show.');
}
const gkLabelShort = sl => { const x = calc(sl); return x.name + (x.known && x.gk ? ' · ' + gkLabel(x.gk) : ''); };
// what the iPhone app says while it films a table (it counts a number by its own rule - two readers, one place one code)
window.sscNativeIn = {
  read(text, kind) {
    const c = certOf(text, kind === 'Code 128' ? 'Code128' : kind);
    if (c && UI.rec && UI.recTable) addScan(c[0], c[1], {live: true});
  },
  unread(text, kind) {                       // a number it took back (another was read far more often at the same place)
    const c = certOf(text, kind === 'Code 128' ? 'Code128' : kind); if (!c || !UI.recTable) return;
    const sl = slabsArr().find(x => x.t === UI.recTable && !x.demo && x.cert === c[1] && x.st === 'new'); if (!sl) return;
    delete S.slabs[sl.id]; UI.feed = UI.feed.filter(f => f.sid !== sl.id);
    LS.set(SCANQ, LS.get(SCANQ, []).filter(q => !(q[0] === c[0] && q[1] === c[1])));
    ebDrop(c[0], c[1]);
    save(); recDraw();
  },
  stop() { if (UI.rec) stopRec(); },
  // BROWSING WHILE A TABLE IS RECORDED (Android a13, 2026-12-19; Brett: "I want the camera on and scanning barcodes ... navigate
  // the app as I'm scanning ... when I'm ready, I can just go back and hit done recording"). The app's camera screen has
  // "Browse the app": the camera shrinks to a small window that goes on reading, and this page comes to the front with a
  // red strip (the table, the clock, the count, Camera, Done). mini(true) = the page is in front; mini(false) = the camera
  // is full again (a tap on the small window). The page stays where it was while the camera is full.
  mini(on) {
    if (!UI.rec || UI.test) return;
    UI.recMini = !!on;
    if (on && UI.tab === 'scan') { UI.tab = 'tables'; UI.openTable = UI.recTable; }   // the first time: the table being recorded, its slabs coming in
    render();
  },
  lens(v) { S.settings.lens = v === 'tele' ? 'tele' : 'main'; save(); }
};
function newTable() {                        // the next table (its vendor is typed on the table itself, after the scan)
  const now = Date.now(), n = S.tables.reduce((m, t) => Math.max(m, t.n), 0) + 1, id = 't' + now.toString(36);
  S.tables.push({id, n, vendor: '', at: now}); save();
  return id;
}
async function startRec(tableId) {
  if (VREAD.on) return;
  const now = Date.now();
  if (UI.test) {                               // every recording is its own test (no more "tap Clear first"); the last test's file stays until this one has its own
    if (TEST.zip && !TEST.zip.saved && !TEST.zip.warned) { TEST.zip.warned = true; return toast('The last test\'s file is not saved yet - tap Save test data, or tap record again to go on without it.'); }
    testClear(); TEST.zip = null; TEST.zipSeq++; UI.reportText = null; TEST.step = TEST_STEP + 1; TEST.label = TEST_PLAN[TEST_STEP];
    Object.assign(TEST, {p0: performance.now(), wall0: now, old: planOld(), pol: !!UI.tpol, distIn: String(UI.tdist || '').trim(), note: String(UI.tnote || '').trim()});
    tev('start', 'test ' + TEST.step + (TEST.pol ? ', polarizer on' : '') + (TEST.old ? ', the old way of reading' : '')); motionStart();
  }
  const id = UI.test ? null : (tableId || newTable());
  SCAN.seen.clear(); SCAN.lastLen = 0;         // the sightings are counted anew for every table
  Object.assign(UI, {rec: true, recMini: false, recTable: id, recStart: now, feed: [], dup: null, tab: 'scan', openTable: null, camErr: null});
  SCAN.miniCover = -1;
  SCAN.lastHit = SCAN.lastNew = performance.now(); SCAN.cntSeen = -1; SCAN.glare = 0; SCAN.bestPx = 0; SCAN.revived = 0; SCAN.reviving = false;
  wakeOn();
  render();
  if (NATIVE && !UI.test) {                    // the iPhone app films and reads; each slab it counts comes back through sscNativeIn.read
    const t = tableOf(id);
    // (mini: 1 = this page can be browsed while the camera goes on reading - the app then shows "Browse the app")
    nativePost({cmd: 'scanStart', title: 'Table ' + (t ? t.n : '') + (t && t.vendor ? ' · ' + t.vendor : ''), lens: S.settings.lens === 'tele' ? 'tele' : 'main', mini: 1});
    SCAN.tick = setInterval(() => { paintScan(); paintRecBar(); }, 1000);
    return paintScan();
  }
  // (the camera's frame callback asks for each frame to be read; where a browser has none, or it falls silent, this timer does)
  try { workerReady(); zxReady(); await camStart(); fwStart(); SCAN.timer = setInterval(() => { if (!VIDEO.requestVideoFrameCallback || performance.now() - FW.at > 250) scanFrame(null); }, 50); }
  catch (e) {
    UI.camErr = 'No camera: ' + (e && e.message || e) + (UI.test ? '.' : DSTATE === 'ok' ? '. Type certs on the table instead.' : '. Showing sample reads instead.');
    if (DSTATE !== 'ok' && !UI.test) simStart();
    else if (!UI.test) return stopRec();       // real slabs and no camera: straight to the table, where a cert can be typed
  }
  SCAN.tick = setInterval(() => { camWatch(); fwWatch(); paintScan(); }, 1000);
  paintScan();
}
function simStart() {                        // no camera and no card data: sample slabs appear, as on the prototype
  const r = mulberry(Date.now() % 100000);
  SCAN.sim = setInterval(() => {
    if (!UI.rec) return;
    const have = new Set(slabsArr().filter(sl => sl.t === UI.recTable && sl.demo).map(sl => sl.c));
    const free = POOL.filter(c => !have.has(c.i)), roll = r();
    if (roll < 0.14 && UI.feed.length) { UI.dup = 'Already read: ' + calc(S.slabs[UI.feed[0].sid]).name + ' (counted once)'; return paintScan(); }
    if (roll > 0.82 || !free.length || UI.feed.length >= 14) { UI.dup = null; return paintScan(); }
    const c = free[Math.floor(r() * free.length)], sid = 's' + (S.seq++);
    S.slabs[sid] = {id: sid, demo: true, c: c.i, t: UI.recTable, cert: demoCert(c, r), mode: 'pct', vd: null, vp: null, st: 'new', at: Date.now()};
    UI.feed = [{sid}].concat(UI.feed).slice(0, 6); UI.feedN++; UI.dup = null; save(); paintScan();
  }, 1150);
}
function stopRec() {
  if (NATIVE && !UI.test) nativePost({cmd: 'scanStop'});   // (the app closes its camera screen, if this stop did not come from it)
  clearInterval(SCAN.timer); clearInterval(SCAN.sim); clearInterval(SCAN.tick); SCAN.timer = SCAN.sim = SCAN.tick = null;
  fwStop();
  if (UI.test) { tev('stop', TEST.frames + ' frames read'); TEST.platP = SCAN.stream && TEST.frames ? framePlat() : null; motionStop(); }
  camOff(); wakeOff(); SCAN.boxes = [];
  if (UI.test) {
    Object.assign(UI, {rec: false, recTable: null, feed: [], dup: null}); render();
    setTimeout(() => { const c = $('sheet-card'); if (c) c.scrollIntoView({block: 'start'}); }, 80);
    if (TEST.frames) testStep(1);
    const seq = ++TEST.zipSeq;                 // (a file still being made when the next test starts is dropped)
    if (TEST.frames) buildTestZip().then(z => { if (seq !== TEST.zipSeq) return; TEST.zip = z; if (!UI.rec) paintScan(); }, e => { if (seq !== TEST.zipSeq) return; TEST.zip = null; TEST.keepErr = 'file: ' + String(e && e.message || e).slice(0, 100); if (!UI.rec) paintScan(); });
    return;
  }
  sendScans();
  finishTable(UI.recTable);
}
function finishTable(id, emptyMsg) {         // after a recording or a video: to the table, or drop it if nothing was read
  // (there is no Scan tab any more, 2026-12-19: an empty recording goes back to the Tables list and says so; with no camera
  // on a real show the table is kept, empty, so that certs can be typed on it)
  const count = slabsArr().filter(sl => sl.t === id).length, noCam = UI.camErr && /^No camera/.test(UI.camErr) && DSTATE === 'ok' ? UI.camErr : '';
  if (!count && !noCam) {
    S.tables = S.tables.filter(t => t.id !== id); save();
    Object.assign(UI, {rec: false, recMini: false, recTable: null, tab: 'tables', openTable: null, feed: [], dup: null, scanMsg: null, camErr: null});
    render(); toast(emptyMsg || 'No slab was read, so no table was added.'); return;
  }
  Object.assign(UI, {rec: false, recMini: false, recTable: null, tab: 'tables', openTable: id, feed: [], dup: null, draftVendor: '', sort: 'best', scanMsg: null, camErr: null});
  if (noCam) setTimeout(() => toast(noCam), 50);
  try { readsApply(); } catch (e) { /* the next look */ }      // a slab read before (the same cert at an earlier show) is a card at once
  render();
  setTimeout(() => readsTick(true), 1200);                     // and the first look for this table's reads now, not at the next tick
}
// a video recorded with the Camera app (its own focus, steadying and 4K), read frame by frame - six frames a second
const VIDEO_STEP_S = 1 / 6;
function seekTo(v, t) {
  return new Promise(res => {
    let tm = 0; const done = () => { v.removeEventListener('seeked', done); clearTimeout(tm); res(); };
    tm = setTimeout(done, 5000); v.addEventListener('seeked', done); v.currentTime = t;
  });
}
async function readVideo(file) {
  if (!file || UI.rec || VREAD.on) return;
  const fv = document.createElement('video');
  fv.muted = true; fv.playsInline = true; fv.setAttribute('playsinline', ''); fv.setAttribute('muted', ''); fv.preload = 'auto';
  const url = URL.createObjectURL(file); fv.src = url;
  const tid = UI.test ? null : newTable();
  SCAN.seen.clear();
  if (UI.test) { testClear(); TEST.zip = null; TEST.zipSeq++; UI.reportText = null; TEST.step = 0; TEST.label = ''; Object.assign(TEST, {p0: performance.now(), wall0: Date.now(), pol: !!UI.tpol, distIn: '', note: String(UI.tnote || '').trim()}); }   // a video read in Test mode is a test of its own too
  Object.assign(VREAD, {on: true, stop: false, el: fv, pct: 0, w: 0, h: 0, frames: 0, tid, name: file.name || 'video'});
  Object.assign(UI, {recTable: tid, feed: [], dup: null, camErr: null, scanMsg: null, tab: 'scan', openTable: null});
  wakeOn(); render();
  let err = null;
  try {
    await new Promise((res, rej) => { if (fv.readyState >= 1) return res(); fv.onloadedmetadata = res; fv.onerror = () => rej(new Error('this video could not be opened')); setTimeout(() => rej(new Error('the video did not load')), 30000); });
    try { await fv.play(); fv.pause(); } catch (e) {}     // some phones show no picture until a video has played once
    const w = fv.videoWidth, h = fv.videoHeight, dur = isFinite(fv.duration) ? fv.duration : 600;
    VREAD.w = w; VREAD.h = h; paintScan();
    if (!w || !h) throw new Error('no picture in this file');
    for (let t = 0, k = 0; t < dur && !VREAD.stop; t += VIDEO_STEP_S, k++) {
      await seekTo(fv, Math.min(t, Math.max(0, dur - 0.01)));
      // no hurry: the finder and the whole-frame pass on every frame, the two binarizers by turns for the whole pass
      const tk = performance.now(), out = await readImage(fv, w, h, readerOpts(k & 1, wideFormats()), {find: true, full: true, log: UI.test});
      gotReads(out.res, out.w || w, out.h || h, out.ms, tid, out.sharp, out.t, null, {at: tk, pick: null, waited: 0, reader: out.reader, bm: out.bmMs, rt: performance.now() - tk, pf: k});
      VREAD.frames++; VREAD.pct = Math.min(1, (t + VIDEO_STEP_S) / dur); paintScan();
    }
  } catch (e) { err = e; }
  URL.revokeObjectURL(url); fv.removeAttribute('src'); try { fv.load(); } catch (e) {}
  const name = VREAD.name;
  Object.assign(VREAD, {on: false, el: null}); wakeOff(); SCAN.boxes = [];
  if (UI.test) {
    UI.recTable = null; UI.camErr = err ? 'Video: ' + (err.message || err) : null;
    const seq = ++TEST.zipSeq;
    if (TEST.frames) buildTestZip().then(z => { if (seq === TEST.zipSeq) { TEST.zip = z; if (!UI.rec && !VREAD.on) paintScan(); } }, () => {});
    return render();
  }
  sendScans();
  finishTable(tid, err ? 'Video: ' + (err.message || err) : 'No PSA or CGC barcode was read in ' + name + '. Try Test mode on it to see what the reader picks up.');
}

/* ---------------- a card by its words ---------------- */
function guessCards(a) {                     // the card number, then the name's words, then the set's
  if (!IDX) return [];
  const num = numNorm(a.num), words = norm(a.subject).split(' ').filter(w => w.length > 1 && !['the', 'of', 'and'].includes(w));
  const setw = norm(a.brand).split(' ').filter(w => w.length > 2 && !['pokemon', 'japanese', 'english', 'promo', 'black', 'star'].includes(w));
  const out = [];
  for (const c of IDX.list) {
    if (num && c.num !== num) continue;
    const hit = words.filter(w => c.hay.includes(' ' + w + ' ')).length;
    if (!hit || hit < Math.ceil(words.length * 0.6)) continue;
    const sh = setw.filter(w => c.hay.includes(' ' + w + ' ')).length;
    out.push([c.cid, hit / Math.max(1, words.length) + sh * 0.25]);
  }
  return out.sort((x, y) => y[1] - x[1]).map(x => x[0]);
}
const WHY = {
  lock: 'Unlock the app (Show tab) to look slabs up.',
  cgc: 'CGC slabs are looked up through Card Hedge, which is not connected yet - find the card by name.',
  token: 'No PSA token on this phone: the slab is named when its cert page is read from scans.csv - or find the card by name.',
  quota: 'PSA’s 100 lookups for today are used up - find the card by name.',
  badtoken: 'PSA did not accept the token on the Show tab - check it, or find the card by name.',
  net: 'No signal reaching PSA - try again later, or find the card by name.',
  psanf: 'PSA has no record of this cert - check the number, or find the card by name.',
  nf: 'Not in your catalog by PSA spec or by name - find the card by name.'
};

/* ---------------- drawing ---------------- */
const ICON = {
  minus: '<svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="10" fill="#E5484D"/><path d="M6.5 11h9" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>',
  find: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  bin: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10.5 11v5M13.5 11v5"/></svg>',
  warn: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4L2.8 19.5h18.4z"/><path d="M12 10.5v4M12 17v.1"/></svg>',
  check: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  back: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  scan: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M7 9v6M10 9v6M13 9v6M16 9v6"/></svg>',
  cards: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="6" width="12" height="15" rx="2"/><path d="M5 17.5A2 2 0 0 1 4 16V5a2 2 0 0 1 2-2h9"/></svg>',
  tables: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1.5"/><rect x="3" y="12" width="18" height="5" rx="1.5"/><path d="M7 20h10"/></svg>',
  buys: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M3.5 6l1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17"/></svg>',
  hist: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 4.5v4.3h4.3"/><path d="M12 7.5V12l3 2"/></svg>',
  show: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>'
};
// THE PILL ON A ROW IS THE SLAB'S TOTAL ROI (g59; Brett: "maybe we can just show the total ROI"; until then it was the chance):
// green = at or over Show's Min ROI, blue = a profit under it, grey = a predicted loss, or no figure
const roiPill = roi => { const n = roi == null || !isFinite(roi) ? null : Math.round(roi * 100);
  return '<span class="pill ' + (n == null || roi < 0 ? 'lo' : roiLow({roi}) ? 'mid' : 'hi') + '">' + (n == null ? '-' : (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n) + '%') + '</span>'; };
const badge = x => '<span class="badge ' + (x.grader === 'PSA' ? 'psa' : x.grader === 'CGC' ? 'cgc' : 'unk') + '"><small>' + esc(x.grader || '?') + '</small>' + esc(x.gk ? gkShort(x.gk) : '?') + '</span>';
function rowHtml(o, P, withTable) {
  const sl = o.sl, x = o.x, inPlan = !!P.picks[sl.id], isSus = !!(P.sus && P.sus[sl.id]), few = !!P.few[sl.id] || !!(P.few12 && P.few12[sl.id]) || !!(P.low && P.low[sl.id]) || !!(P.offk && P.offk[sl.id]) || isSus;
  const isSpk = !!(P.spk && P.spk[sl.id]), spT = x.spl ? '<span class="rsp sp' + x.spl + '">Spike · ' + (x.spl === 2 ? 'Red' : 'Amber') + '</span>' : '', hint = sl.byName ? 'Added by Name' : soldHint(sl) || '';   // (THE SPIKE CHECK)
  const tagMap = {new: 'Not asked', asked: 'Asked', declined: 'No deal', agreed: 'Agreed', bought: 'Bought'};
  let tag = tagMap[sl.st], tc = 't-' + sl.st;
  if (sl.st === 'new' && inPlan) { tag = 'Buy'; tc = 't-buy'; }
  if (!sl.demo && (sl.look === 'queued' || sl.look === 'looking')) { tag = 'Looking up'; tc = 't-look'; }
  else if (!sl.demo && sl.look === 'check') { tag = 'Check it'; tc = 't-check'; }
  else if (!sl.demo && sl.look === 'manual') { tag = 'Find card'; tc = 't-check'; }
  else if ((isSus || isSpk) && sl.st !== 'declined') { tag = 'Kept out'; tc = 't-check'; }
  const mk = !isSus && susMark(sl, x);                     // a suspect price that still counts, at a lower selling price (g44)
  const t = withTable ? tableOf(sl.t) || {} : null, s = S.settings;
  const onP = x.basis === 'sales' ? ' ' + selWord(x) : x.onVal && x.basis === 'price' ? ' Price' : '';   // this slab's % is under the average of its last sales, or the CL price (its CL Price box is green)
  const ask = sl.vp != null ? 'Vendor ' + money(sl.vp) : sl.vd != null ? 'Vendor ' + sl.vd.toFixed(1) + '% Under' + onP : 'At Your ' + s.under.toFixed(1) + '%' + (onP ? ' Under' + onP : '');
  const line2 = x.std == null ? (dataWait() ? '' : identified(sl) ? 'No Card Ladder Price' + (x.pc != null ? ' · PC ' + money(x.pc) : '') : x.known || sl.auth ? (sl.grader || '').toUpperCase() + (sl.cert ? ' ' + sl.cert : '') : '')
    : (withTable ? 'Table ' + (t.n || '?') + ' · ' : '') + ask + ' · Pay ' + money(x.pay) + (x.down ? ' · Priced as ' + gkLabel(x.down) + ' ↓' : '');
  return '<button class="row' + (inPlan ? ' buy' : '') + (sl.st === 'declined' ? ' gone' : '') + ((few || isSpk) && !inPlan ? ' few' : '') + '" data-a="open" data-id="' + esc(sl.id) + '">' +
    badge(x) + '<span class="rmain"><span class="rname">' + esc(x.name) + '</span><span class="rsub">' + esc(x.sub) + '</span><span class="rsub">' + esc(line2) +
    (isSus ? ' · Suspect Price' : (mk ? ' · Suspect Price' : '') + (few && x.std != null ? ' · ' + (x.sold || 0) + ' Sold Last Mo' : '')) + '</span>' + (spT || hint ? '<span class="rsub">' + spT + (spT && hint ? ' · ' : '') + esc(hint) + '</span>' : '') + '</span>' +
    '<span class="rside">' + roiPill(x.roi) +
    '<span style="font-weight:600">' + (x.std == null ? '' : money(x.std)) + '</span><span style="display:flex;gap:4px;justify-content:flex-end">' + (ebFound(sl) ? '<span class="tag" style="background:rgba(66,133,244,.2);color:var(--blt)">eBay</span>' : '') + '<span class="tag ' + tc + '">' + esc(tag) + '</span></span></span></button>';
}
function renderTop() {
  const P = plan(), total = P.chosen.reduce((a, o) => a + o.x.pay, 0);
  $('showname').textContent = S.settings.show || 'Show';
  $('spend').textContent = (dataWait() ? '…' : money(total + P.spent)) + ' of ' + money(P.cap);
}
let TABS_ON = '';
function renderTabs() {
  const P = plan(), n = P.chosen.length, on = k => 'tab' + (UI.tab === k ? ' on' : '');
  // HISTORY (g48, 2026-12-23; Brett: "I'm thinking that we add a history tab as well. History can go in between buys and show"): see HISTORY.
  // CARDS (2026-12-22, g42; Brett: "On the left of Tables, I would like to add an additional tab called Cards"): see THE CARDS TAB.
  // THREE TABS BEFORE IT (2026-12-19, Brett: "scans is a little bit redundant, because if I go to tables and click new table, then it
  // just goes to the scans ... we could remove the scans thing"): Tables · Buys · Show. The camera's screen (scanHtml) is
  // still there, without a tab: it shows while a table is recorded and while a video is read (under Tables), and in Test
  // mode (under Show, where its button is).
  const cam = UI.tab === 'scan', lit = (k, yes) => 'tab' + (yes ? ' on' : '');
  $('tabs').style.gridTemplateColumns = 'repeat(5,minmax(0,1fr))';
  const h =
    '<button class="' + on('cards') + '" data-a="tab" data-v="cards">' + ICON.cards + 'Cards</button>' +
    '<button class="' + lit('tables', UI.tab === 'tables' || (cam && !UI.test)) + '" data-a="tab" data-v="tables">' + ICON.tables + 'Tables</button>' +
    '<button class="' + on('plan') + '" data-a="tab" data-v="plan">' + ICON.buys + 'Buys' + (n ? '<span class="count">' + n + '</span>' : '') + '</button>' +
    '<button class="' + on('hist') + '" data-a="tab" data-v="hist">' + ICON.hist + 'History</button>' +
    '<button class="' + lit('show', UI.tab === 'show' || (cam && UI.test)) + '" data-a="tab" data-v="show">' + ICON.show + 'Show</button>';
  // the same tabs are left standing (g49): leaving a typed box redrew them between the finger's down and up, and the tap on a tab was lost
  if (TABS_ON !== h || !$('tabs').firstChild) { TABS_ON = h; $('tabs').innerHTML = h; }
}
// A SCREEN THAT CANNOT BE DRAWN SAYS SO (2026-12-19). A fault while a screen was put together used to leave the old screen
// standing, with nothing to tell it by: the tab lit up, the screen under it stayed - "the buys screen is the same as the table
// screen". Now each part is drawn on its own, and a part that fails shows a box with what went wrong (for a screenshot) and a
// Reload button; the scans are kept on the phone either way.
function drawErrHtml(e, what) {
  const at = String((e && e.stack) || '').split('\n').slice(0, 3).map(l => l.trim().replace(/https?:\/\/[^\s)]*\//g, '')).join(' · ');
  return '<div class="warnbox" id="draw-err"><b>' + esc(what) + ' could not be shown.</b> Your scans are safe on this phone. Tap Reload; if it comes back, send a screenshot of this box.' +
    '<div class="small" style="margin-top:6px;word-break:break-word">' + esc(String((e && e.message) || e)) + ' · app ' + APP_VERSION + (at ? '<br>' + esc(at.slice(0, 400)) : '') + '</div>' +
    '<button class="btn sm" style="margin-top:8px" data-a="appreload">Reload</button></div>';
}
function mainHtml() { return UI.tab === 'scan' ? scanHtml() : UI.tab === 'tables' ? (UI.openTable ? tableHtml() : tablesHtml()) : UI.tab === 'plan' ? planHtml() : UI.tab === 'cards' ? cardsHtml() : UI.tab === 'hist' ? histHtml() : UI.det ? detHtml() : showHtml(); }
function render() {
  if (UI.tab === 'scan' && !(UI.rec || VREAD.on || UI.test)) UI.tab = 'tables';   // the camera's screen has no tab: nothing under way = Tables
  if (UI.det && UI.tab !== 'show') detDrop();
  const m = $('main'), dg = UI.det ? UI.det + (UI.rec && UI.recMini ? '|rec' : '') + detSig() : '';
  let bad = null, ok = true;
  try { renderTop(); renderTabs(); } catch (e) { bad = e; }
  const cs = UI.tab === 'cards' ? cardsSig() : '';           // the Cards list as it stands: a slab read meanwhile must not reload its pictures or take the search box's keyboard
  if (!bad && cs && m.dataset.cards === cs && $('cards-body')) { /* nothing it shows has changed */ }
  else if (!bad && dg && $('det') && $('det').dataset.dg === dg) { /* a page of Details never changes by itself */ }
  else try { m.dataset.cards = ''; m.innerHTML = (bad ? '<div class="stack">' + drawErrHtml(bad, 'The top of the screen') + '</div>' : '') + mainHtml() +
    (UI.rec && UI.recMini && UI.tab !== 'scan' ? '<div id="mini-gap" style="height:150px"></div>' : ''); if (cs) { m.dataset.cards = cardsSig(); cardsPics(); } if (dg && $('det')) $('det').dataset.dg = dg; }      // (room to scroll the last rows clear of the small camera window)
  catch (e) { ok = false; m.innerHTML = '<div class="stack">' + drawErrHtml(e, 'This screen') + '</div>'; }
  if (ok) { oneLine(); if (UI.tab === 'hist') document.querySelectorAll('#hist-mod .hmhow, #hmd-boxes > span:not(.r), #hist-mod .hmt > span:not(.r):not(.hfull), #hist-mod .hmlist > *, #hist-mod .hsln, #hist-rec .recsub').forEach(fitLine); }
  if (ok && UI.tab === 'scan') {
    const vf = $('vf'), el = VREAD.on && VREAD.el ? VREAD.el : VIDEO;
    if (vf && !vf.contains(el)) { vf.prepend(el); if (el === VIDEO && SCAN.stream) VIDEO.play().catch(() => {}); }
    try { paintScan(); } catch (e) { toast('The scan screen could not be drawn in full: ' + String((e && e.message) || e)); }
  }
  try { renderSheet(); } catch (e) { UI.sheet = null; UI.card = null; try { renderSheet(); } catch (x) {} toast('That slab could not be shown: ' + String((e && e.message) || e)); }
  try { renderOverlay(); } catch (e) { toast('A pop-up could not be shown: ' + String((e && e.message) || e)); }
  try { paintRecBar(); } catch (e) { /* the strip is drawn again within a second */ }
}
// ---- THE PAGE IN FRONT WHILE A TABLE IS RECORDED (sscNativeIn.mini)
const recText = () => { const t = tableOf(UI.recTable), secs = Math.max(0, Math.floor((Date.now() - UI.recStart) / 1000)), n = t ? slabsArr().filter(sl => sl.t === t.id).length : 0;
  return 'Table ' + (t ? t.n : '') + ' · ' + Math.floor(secs / 60) + ':' + ('0' + secs % 60).slice(-2) + ' · ' + n + ' slab' + (n === 1 ? '' : 's'); };
function paintRecBar() {                     // the red strip under the top line: what is being recorded, Camera (full again), Done
  let bar = $('recbar');
  if (!(UI.rec && UI.recMini && !UI.test)) { if (bar) bar.remove(); return miniCover(); }
  if (!bar) {
    const m = $('main'); if (!m || !m.parentNode) return;
    bar = document.createElement('div'); bar.id = 'recbar';   // (made here and styled here: an index.html or app.css from before this still shows it right)
    bar.style.cssText = 'flex:none;display:flex;align-items:center;gap:8px;padding:8px 12px 8px 16px;background:#3A1518;border-bottom:1px solid #5A2226;color:var(--rdt);font:600 14px Inter,sans-serif';
    bar.innerHTML = '<span class="recdot" style="background:var(--rd);flex:none"></span><span class="rec-live" style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span>' +
      '<button class="btn sm" data-a="recfull">Camera</button><button class="btn sm danger" data-a="recdone">Done</button>';
    m.parentNode.insertBefore(bar, m);
  }
  const txt = recText(); document.querySelectorAll('.rec-live').forEach(el => { if (el.textContent !== txt) el.textContent = txt; });
  miniCover();
}
function miniCover() {                       // a slab's sheet, a pop-up or the Review would lie under the small camera window: the app puts the window away meanwhile
  if (!NATIVE) return;
  const v = UI.rec && UI.recMini ? (UI.sheet || UI.card || UI.modal || RV.open ? 1 : 0) : -1;
  if (v === SCAN.miniCover) return;
  SCAN.miniCover = v;
  if (v >= 0) nativePost({cmd: 'miniHide', on: !!v});
}
function nativeFeed() {                      // the app's camera screen shows the list of the last slabs read, and their count
  if (!(NATIVE && UI.rec && !UI.test)) return;
  const t = tableOf(UI.recTable), cnt = t ? slabsArr().filter(sl => sl.t === t.id).length : 0;
  const tmp = document.createElement('div'), items = UI.feed.map(f => { const sl = S.slabs[f.sid]; if (!sl) return ''; const x = calc(sl);
    if (linkOnly(sl)) return [String(sl.grader || '').toUpperCase() + ' ' + sl.cert, scanWaiting(sl) ? 'to scans.csv' : 'sent ✓'];
    tmp.innerHTML = !sl.demo && (sl.look === 'queued' || sl.look === 'looking') ? 'Looking up' : !sl.demo && sl.look === 'manual' ? 'Find card' : x.chance == null ? '-' : pctS(x.chance);
    return [x.name + (x.known && x.gk ? ' · ' + gkLabel(x.gk) : ''), tmp.textContent]; }).filter(Boolean);
  const msg = JSON.stringify({n: cnt, items, dup: UI.dup || ''});
  if (msg !== SCAN.nativeFeed) { SCAN.nativeFeed = msg; nativePost({cmd: 'feed', n: cnt, items, dup: UI.dup || ''}); }
}
function recDraw() {                         // something changed while a table is recorded (a slab read, one taken back, a link sent)
  if (UI.tab === 'scan') return paintScan();
  nativeFeed(); paintRecBar(); liveDraw();
}
// The page under the reader's hand is drawn again a moment after a change - never under a finger that is down, a box being
// typed in or a pop-up (then when that is over), and the row at the top of the screen stays where it was (a new slab's line
// above it would otherwise push what is being read down the screen).
const LIVE_DRAW = {t: null, down: 0};       // down: when a finger went down (0 = none; one that never came up is forgotten after 8 s)
function liveDraw(ms) { if (!LIVE_DRAW.t) LIVE_DRAW.t = setTimeout(liveDrawNow, ms == null ? 350 : ms); }
function liveDrawNow() {
  LIVE_DRAW.t = null;
  if (UI.tab === 'scan') return;
  if ((LIVE_DRAW.down && Date.now() - LIVE_DRAW.down < 8000) || UI.modal || UI.sheet || UI.card || RV.open || (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) { if (UI.rec) liveDraw(500); return; }
  const m = $('main'), keyOf = el => (el.dataset.a || '') + '|' + el.dataset.id; let key = null, top = 0;
  if (m && m.scrollTop > 8) { const mt = m.getBoundingClientRect().top; for (const el of m.querySelectorAll('[data-id]')) { const r = el.getBoundingClientRect(); if (r.bottom > mt + 4) { key = keyOf(el); top = r.top; break; } } }
  render();
  if (key) { const el = [...m.querySelectorAll('[data-id]')].find(e => keyOf(e) === key); if (el) { const d = el.getBoundingClientRect().top - top; if (Math.abs(d) > 1) m.scrollTop += d; } }
}
document.addEventListener('pointerdown', () => { LIVE_DRAW.down = Date.now(); }, true);
['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, () => { LIVE_DRAW.down = 0; }, true));
function scanHtml() {
  const nextN = S.tables.reduce((m, t) => Math.max(m, t.n), 0) + 1;
  return '<div class="stack"><div class="spread"><h1 class="h1" id="scan-title">Table ' + nextN + '</h1><span class="muted small" id="scan-sub">next table</span></div>' +
    '<div class="viewfinder" id="vf"><div class="vfslabs" id="vfslabs">' + '<div class="fslab"><div class="flabel"><div class="fbar"></div></div><div class="fart"></div></div>'.repeat(8) + '</div>' +
    '<div class="corner c1"></div><div class="corner c2"></div><div class="corner c3"></div><div class="corner c4"></div><canvas class="vfboxes" id="vf-boxes"></canvas>' +
    '<div id="vf-rec"></div><div id="vf-tools"></div><div class="vfhint" id="vf-hint">Hold about a foot away (with 3x: 2 feet or more) and pause over each group of slabs</div></div>' +
    '<div id="vid-prog"></div>' +
    '<div class="recwrap"><div class="livestat" id="live-stat"></div><div class="livemap" id="live-map"></div><button class="recbtn" id="rec-btn" data-a="rec" aria-label="Start recording"><span class="core"></span></button><span class="small muted" id="rec-hint">Tap to record this table</span></div>' +
    '<div class="toolrow" id="toolrow"><label class="btn" id="vid-btn">Read a video<input class="vh" type="file" accept="video/*" id="vid-in"></label>' +
    '<button class="btn on" id="test-btn" data-a="testoff">Leave Test mode</button></div>' +
    '<div id="cam-err"></div><div id="scan-msg"></div><div class="feed" id="feed"></div><div id="test-panel"></div>' +
    '<p class="note" id="scan-note"></p></div>';
}
const detCls = v => v == null ? 'lo' : v >= 2 ? 'hi' : v >= 1.5 ? 'mid' : 'lo';
// THE MAP OF THE SHEET (2026-11-10; Brett sent screenshots, not the pasted report: "Can i just record my screen next
// time"). With a printed test sheet in view, Test mode shows the sheet as it is laid out - five across, ten down, each
// code green with the second it counted, amber if it was sighted but never surely enough to count, red if it never was -
// and under it the run's numbers in a few lines, so ONE screenshot after a run carries what the pasted report did: which
// codes were missed (and so where on the sheet, and of which kind), the camera, the speed, the timings.
function sheetDone() {                       // every code of a printed sheet has counted: nothing is hiding any more
  for (const v of TEST.sheetN.values()) if (v >= 50) return true;
  return false;
}
function sheetCard() {
  const hit = new Map(), all = [...TEST.reads.values()], okN = m => { let n = 0; for (const r of m.values()) if (r.ok) n++; return n; };
  for (const r of all) { const at = SHEET_OF.get(r.text); if (at) { if (!hit.has(at[0])) hit.set(at[0], new Map()); hit.get(at[0]).set(at[1], r); } }
  const sheets = [...hit.entries()].filter(e => e[1].size >= 3).sort((a, b) => okN(b[1]) - okN(a[1]) || b[1].size - a[1].size).slice(0, 2);
  if (!sheets.length) return '';
  const off = all.filter(r => !SHEET_OF.has(r.text)), st = testStats(), secs = TEST.t0 ? (TEST.last - TEST.t0) / 1000 : 0, cam = TEST.cam || {};
  const med = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : '-'; };
  const kind = n => n.length === 10 ? 'C' : n.length === 9 ? 'P' : 'I', d = v => v == null ? '-' : v;
  const maps = sheets.map(([sh, got]) => {
    const nums = TEST_SHEETS[sh - 1].split(','), by = {C: [0, 0], P: [0, 0], I: [0, 0]};
    const cells = nums.map((n, k) => { const r = got.get(k), kd = kind(n), ok = r && r.ok; by[kd][1]++; if (ok) by[kd][0]++;
      return '<span class="tc ' + (ok ? r.z || r.w ? 'ok' : 'ok evo' : r ? 'un' : 'no') + '">' + (k + 1) + '<i>' + kd + '</i>' + (ok ? '<em>' + (r.first < 100 ? r.first.toFixed(1) : Math.round(r.first)) + '</em>' : '') + '</span>'; }).join('');
    return '<div class="tbig"><b>' + okN(got) + '</b>of 50 read on sheet ' + sh + '</div>' +
      '<div class="small muted">CGC ' + by.C[0] + '/' + by.C[1] + ' · PSA Code 128 (thinnest bars) ' + by.P[0] + '/' + by.P[1] + ' · PSA ITF ' + by.I[0] + '/' + by.I[1] + '</div>' +
      '<div class="tmap">' + cells + '</div>';
  }).join('');
  const firsts = st.ok.filter(r => SHEET_OF.has(r.text)).map(r => r.first).sort((a, b) => a - b), mark = n => firsts.length >= n ? firsts[n - 1].toFixed(1) : '-';
  const offOk = off.filter(r => r.ok);
  const lines = [                              // short lines: each fits a phone's width without wrapping
    ...(TEST.step ? ['test ' + TEST.step + ': ' + TEST.label.slice(0, 38)] : []),
    APP_VERSION + ' · ' + TEST.w + '×' + TEST.h + ' · ' + (TEST.mode === 'video' ? 'video file' : TEST.lens + ' · ' + (cam.frameRate || '?') + 'fps'),
    Math.round(secs) + ' s · ' + TEST.frames + ' frames (' + (secs ? (TEST.frames / secs).toFixed(1) : '-') + '/s) · most/frame ' + TEST.maxPer,
    'ms: pixels ' + med(TEST.tget) + ' · find ' + med(TEST.tf) + ' · lines ' + med(TEST.tl),
    'ms: zxing ' + med(TEST.tr) + ' · grey ' + med(TEST.ty) + ' · whole ' + med(TEST.tw),
    'per frame: boxes ' + d(perFrame(TEST.kept, TEST.stN)) + '/' + d(perFrame(TEST.boxes, TEST.stN)) + ' · A ' + d(perFrame(TEST.sure, TEST.frames)) + ' B ' + d(perFrame(TEST.strong, TEST.frames)) + ' C ' + d(perFrame(TEST.weak, TEST.frames)),
    'counted ' + st.ok.length + ' · sighted only ' + (all.length - st.ok.length) + ' · empty frames ' + TEST.empty,
    'by: grey-line only ' + st.ok.filter(r => r.g && !r.z && !r.w).length + ' · zxing only ' + st.ok.filter(r => !r.g).length + ' · both ' + st.ok.filter(r => r.g && (r.z || r.w)).length,
    'sharp ' + st.q(0.1) + '/' + st.q(0.5) + '/' + st.best + ' · glare ' + (TEST.tg.length ? (med(TEST.tg) * 100).toFixed(1) + '%' : '-') + ' · code length ' + med(TEST.lens_),
    'readers ' + (SCAN.worker === false ? 'page' : readersNow().length) + ' · sharp-frame pick ' + (pickState() === 'on' ? 'on, passed over ' + TEST.passed : pickState()) + ' · ms: copy ' + med(TEST.bms) + ' · trip ' + med(TEST.rts),
    'about ' + med(TEST.dists) + ' in by code size' + (TEST.distIn ? ' (measured ' + TEST.distIn + ')' : '') + ' · tilt ' + (TEST.tilts.length ? med(TEST.tilts) + '°' : '-') + ' · polarizer ' + (TEST.pol ? 'ON' : 'off'),
    'video ' + (!optVideo() ? 'off' : TEST.vid.length ? Math.round(TEST.vid.reduce((a, v) => a + v.bytes, 0) / 1e6) + ' MB' : TEST.vidErr || 'none') + ' · motion ' + (TEST.mo.length ? TEST.mo.length + ' readings' : TEST.moState || '-') + ' · camera frames ' + TEST.vfl.length,
    'secs to 10/25/40/45/50: ' + [10, 25, 40, 45, 50].map(mark).join('/'),
    'not on a sheet: counted ' + offOk.length + (offOk.length ? ' (' + offOk.slice(0, 3).map(r => r.text.slice(0, 12)).join(', ') + ')' : '') + ' · sighted ' + (off.length - offOk.length),
    ...(SCAN.finder && !TEST.ferr ? [] : ['FINDER ' + (TEST.ferr ? 'ERROR: ' + TEST.ferr.slice(0, 60) : 'NOT LOADED')])];
  return '<div id="sheet-card">' + maps + '<div class="tstat">' + lines.map(esc).join('<br>') + '</div>' +
    '<div class="small muted">Green = read, with the second it counted (outlined: by the grey-line reader alone); amber = sighted, never surely enough to count; red = never. C = CGC, P = PSA Code 128, I = PSA ITF.</div></div>';
}
function testHtml() {
  const rows = [...TEST.reads.values()].sort((a, b) => b.at - a.at);
  const cam = UI.rec && SCAN.stream && VIDEO.videoWidth ? 'Camera ' + resLabel(VIDEO.videoWidth, VIDEO.videoHeight) + ' (' + VIDEO.videoWidth + '×' + VIDEO.videoHeight + '), ' + lensLabel() + ' lens'
    : VREAD.on && VREAD.w ? 'Video ' + VREAD.w + '×' + VREAD.h : '';
  const speed = (UI.rec || VREAD.on) && SCAN.fps ? ', ' + SCAN.fps.toFixed(1) + ' frames read a second' : '';
  const nOk = testOk(), more = rows.length - nOk;
  return '<div class="card stack" style="gap:10px"><div class="spread"><span class="label">Test mode</span>' + (rows.length || TEST.frames ? '<button class="linkbtn" style="min-height:0;padding:0" data-a="testclear">Clear</button>' : '') + '</div>' +
    (UI.rec || VREAD.on ? '' : '<div class="tplan"><button class="minibtn" data-a="teststep" data-v="-1" aria-label="Previous test">‹</button><div class="tplan-t"><b>Next: test ' + (TEST_STEP + 1) + ' of ' + TEST_PLAN.length + '</b>' + esc(TEST_PLAN[TEST_STEP]) + '</div><button class="minibtn" data-a="teststep" data-v="1" aria-label="Next test">›</button></div>') +
    (UI.rec || VREAD.on ? '' : '<div class="topt"><button class="optbtn' + (UI.tpol ? ' on' : '') + '" data-a="topt" data-v="pol" aria-pressed="' + (UI.tpol ? 'true' : 'false') + '">Polarizer: ' + (UI.tpol ? 'On' : 'Off') + '</button>' +
      '<button class="optbtn' + (optVideo() ? ' on' : '') + '" data-a="topt" data-v="video" aria-pressed="' + (optVideo() ? 'true' : 'false') + '">Video: ' + (optVideo() ? 'On' : 'Off') + '</button>' +
      '<button class="optbtn' + (setFast() ? ' on' : '') + '" data-a="topt" data-v="fast" aria-pressed="' + (setFast() ? 'true' : 'false') + '">Fast reading: ' + (setFast() ? 'On' : 'Off') + '</button></div>' +
      '<div class="topt"><input class="input" type="text" inputmode="decimal" placeholder="Distance measured, inches" value="' + esc(UI.tdist) + '" data-in="tdist" aria-label="Distance measured, inches">' +
      '<input class="input" type="text" placeholder="Note (optional)" value="' + esc(UI.tnote) + '" data-in="tnote" aria-label="Note"></div>') +
    (sheetCard() || '<div class="tbig"><b>' + nOk + '</b>different code' + (nOk === 1 ? '' : 's') + ' read</div>') +
    (cam ? '<div class="small muted">' + esc(cam + speed) + '</div>' : '') +
    (TEST.frames ? '<div class="small muted">' + TEST.frames + ' frames read' + (more ? ', ' + more + ' more code' + (more === 1 ? '' : 's') + ' sighted but not surely enough to count' : '') + '</div>' : '') +
    (TEST.frames && !(UI.rec || VREAD.on) ? (TEST.zip ? '<button class="btn green" data-a="testsave">Save test data (' + (TEST.zip.pics ? TEST.zip.pics + ' picture' + (TEST.zip.pics === 1 ? '' : 's') + ', ' : '') + (TEST.zip.video ? 'video, ' : '') + TEST.zip.mb + ' MB)</button>' +
        '<div class="small muted">' + esc(TEST.zip.note || 'One file: the video of the whole test, the pictures kept from it as the camera gave them, the phone\'s movement, and a log of every frame and every code found. Nothing is sent anywhere - you choose where it goes (AirDrop, Files).') + '</div>' +
        (TEST.zip.parts && TEST.zip.parts.length > 1 ? '<button class="linkbtn" style="min-height:0;padding:0;text-align:left" data-a="testsaveparts">…or share them as ' + TEST.zip.parts.length + ' separate files</button>' : '')
      : '<div class="small muted">' + (TEST.keepErr && !TEST.keep.length ? 'No pictures were kept (' + esc(TEST.keepErr) + ').' : 'Preparing the test file…') + '</div>') +
      '<button class="btn" data-a="testcopy">Copy report for Claude</button>' : '') +
    (UI.reportText ? '<textarea class="input" style="height:120px;font-size:12px" readonly>' + esc(UI.reportText) + '</textarea>' : '') +
    rows.slice(0, 60).map(r => '<div class="trow' + (r.ok ? '' : ' un') + '"><span class="tfmt">' + esc(fmtName(r.format)) + '</span><span class="ttext">' + esc(r.text) + '</span>' +
      (r.ok ? '' : '<span class="tdet lo">not counted</span>') + (r.min == null ? '' : '<span class="tdet ' + detCls(r.min) + '">' + r.min.toFixed(1) + ' dots/bar</span>') + '</div>').join('') +
    '<p class="note" style="margin:0">Nothing is saved, looked up or sent in Test mode. A code counts once the reader is sure of it - its two readers agreeing on one frame, or one of them on a second frame - the same rule as at a show. Dots/bar = the finest detail each code was still read at: camera dots per thin bar (per square for a QR). With 1x a slab’s barcode reads to about 13 inches; from 2 feet or more, tap 3x on the picture. Movement across the bars smears them: a short pause over each group reads them. With one of the printed test sheets in view, a map of the sheet shows which codes counted. Each recording is a test of its own: after Stop, Save test data hands over its video, the pictures kept from it, the phone’s movement and a log of every frame, in one file (or screenshot the map; or Copy report for the numbers alone). Polarizer: say whether the filter is on the lens - the file carries it. Video: the whole test as the camera saw it (a file of 50-100 MB). Fast reading: two reader threads and the pick of the sharp frames - off reads as the last version did. The first test asks once to use the phone’s motion sensors: allow it.</p></div>';
}
function paintScan() {
  if (UI.tab !== 'scan' || !$('rec-btn')) return;
  const busy = UI.rec || VREAD.on, tid = UI.rec || VREAD.on ? UI.recTable : null, t = tid ? tableOf(tid) : null, nextN = S.tables.reduce((m, x) => Math.max(m, x.n), 0) + 1;
  const cam = UI.rec && !!SCAN.stream;
  $('scan-title').textContent = UI.test ? 'Test mode' : 'Table ' + (t ? t.n : nextN);
  $('scan-sub').textContent = VREAD.on ? 'reading a video' : UI.rec ? (UI.test ? 'recording' : t && t.vendor ? t.vendor : 'recording') : UI.test ? 'nothing is saved' : 'next table';
  $('vf').classList.toggle('rec', busy);
  $('vfslabs').hidden = cam || VREAD.on;
  const secs = UI.rec ? Math.floor((Date.now() - UI.recStart) / 1000) : 0, cnt = UI.test ? testOk() : t ? slabsArr().filter(sl => sl.t === t.id).length : 0;
  const what = UI.test ? (cnt === 1 ? ' code' : ' codes') : ' read';
  $('vf-rec').innerHTML = UI.rec ? '<div class="scanline"></div><div class="recbadge"><span class="recdot"></span>' + (UI.test ? 'TEST ' : 'REC ') + Math.floor(secs / 60) + ':' + ('0' + secs % 60).slice(-2) + ' · ' + cnt + what + '</div>'
    : VREAD.on ? '<div class="recbadge"><span class="recdot"></span>VIDEO ' + Math.round(VREAD.pct * 100) + '% · ' + cnt + what + '</div>' : '';
  const ch = lensChoices(), cur = S.settings.lens;
  const fr = SCAN.settings && SCAN.settings.frameRate ? ' · ' + Math.round(SCAN.settings.frameRate) + 'fps' : '';
  // Nothing read for three seconds while the camera runs: say what makes a frame readable (2026-11-09 - on the simulated
  // frames a sideways smear of 4 camera dots, two bars' width, read nothing at all; the same smear along the bars cost
  // nothing). g13: and when the codes the finder sees are too small for this lens (SMALL_LEN), say that instead - with
  // the 3x lens named where the phone has one. (No word of the Light any more: Brett will not use it at a show.)
  const idle = cam && VIDEO.videoWidth && performance.now() - (SCAN.lastHit || 0) > 3000;
  // GLARE (2026-11-10, Brett's fourth test: what the shadow did not hide, glare on the sheet's plastic sleeve did - a
  // blown-out patch holds no code for any reader, but it moves when the phone does): while codes are being read but no
  // NEW one has come for four seconds and over GLARE_MIN of the picture is blown out (the worker counts it), say so.
  if (cnt !== SCAN.cntSeen) { SCAN.cntSeen = cnt; SCAN.lastNew = performance.now(); }
  const stale = performance.now() - (SCAN.lastNew || 0) > 4000 && !(UI.test && sheetDone());
  const glare = cam && VIDEO.videoWidth && !idle && SCAN.glare >= GLARE_MIN && stale;
  // TOO FAR comes first: the codes the finder sees are under SMALL_LEN dots long and nothing new has counted for four seconds
  const tele = lensLabel() === '3x', far = SCAN.lastLen > 0 && SCAN.lastLen < SMALL_LEN && (idle || stale);
  const coach = !(cam && VIDEO.videoWidth) ? '' : far ? (tele ? 'Too far for 3x - move closer' : lensChoices().some(c => c[0] === 'tele') ? 'Too far for 1x - move closer, or tap 3x' : 'Too far - move closer, to about a foot')
    : idle ? (tele ? 'Nothing readable - 3x needs 2 feet or more, held still' : 'Nothing readable - hold still, about a foot away') : glare ? 'Glare - shift or tilt the phone a little' : '';
  $('vf-tools').innerHTML = cam && VIDEO.videoWidth ? '<div class="vfinfo">' + resLabel(VIDEO.videoWidth, VIDEO.videoHeight) + ' · ' + lensLabel() + fr + '</div>' +
      (SCAN.caps && SCAN.caps.torch ? '<button class="lightbtn' + (SCAN.torch ? ' on' : '') + '" data-a="light" aria-pressed="' + (SCAN.torch ? 'true' : 'false') + '">Light ' + (SCAN.torch ? 'on' : 'off') + '</button>' : '') +
      (coach ? '<div class="vfcoach">' + coach + '</div>' : '') +
      (ch.length ? '<div class="lensbar" role="group" aria-label="Lens">' + ch.map(c => '<button class="' + ((cur === c[0] || (c[0] === 'main' && !ch.some(x => x[0] === cur))) ? 'on' : '') + '" data-a="lens" data-v="' + c[0] + '">' + c[1] + '</button>').join('') + '</div>' : '')
    : VREAD.on && VREAD.w ? '<div class="vfinfo">' + resLabel(VREAD.w, VREAD.h) + ' video</div>' : '';
  $('vf-hint').hidden = cam || VREAD.on;
  if (!(UI.test && UI.rec)) paintLive();
  $('rec-btn').classList.toggle('on', busy);
  $('rec-btn').setAttribute('aria-label', VREAD.on ? 'Stop reading the video' : UI.rec ? 'Stop recording' : 'Start recording');
  $('rec-hint').textContent = VREAD.on ? 'Tap to stop reading the video' : UI.rec ? (lensLabel() === '3x' ? '3x focuses from about 2 feet away - tap to stop' : UI.test ? 'Test ' + TEST.step + ' - tap to stop' : 'Tap to stop - the slabs go to this table') : UI.test ? 'Test ' + (TEST_STEP + 1) + ' of ' + TEST_PLAN.length + ': ' + TEST_PLAN[TEST_STEP] + ' - tap to record' : 'Tap to record this table';
  $('toolrow').hidden = busy || !UI.test;       // (Read a video and New table are on Tables; here only Test mode's own two)
  $('vid-prog').innerHTML = VREAD.on ? '<div class="progress" style="margin-top:2px"><span style="width:' + Math.round(VREAD.pct * 100) + '%"></span></div>' : '';
  $('cam-err').innerHTML = UI.camErr ? '<div class="warnbox">' + esc(UI.camErr) + '</div>' : '';
  $('scan-msg').innerHTML = UI.scanMsg && !busy ? '<div class="warnbox">' + esc(UI.scanMsg) + '</div>' : '';
  const feed = UI.feed.map((f, k) => { const sl = S.slabs[f.sid]; if (!sl) return ''; const x = calc(sl);
    const right = linkOnly(sl) ? '<span class="tag t-look">' + (scanWaiting(sl) ? 'Link' : 'Sent') + '</span>' : !sl.demo && (sl.look === 'queued' || sl.look === 'looking') ? '<span class="tag t-look">Looking up</span>' : !sl.demo && sl.look === 'manual' ? '<span class="tag t-check">Find card</span>' : '<span class="' + pillCls(x) + '">' + (x.chance == null ? '-' : pctS(x.chance)) + '</span>';
    return '<div class="chip' + (k === 0 ? ' fresh' : '') + '"><span class="tick">' + ICON.check + '</span><span class="ctext"><b>' + esc(x.name) + '</b>' + (x.known && x.gk ? ' · ' + esc(gkLabel(x.gk)) : '') + '</span>' + right + '</div>'; }).join('');
  $('feed').innerHTML = busy && !UI.test ? (UI.dup ? '<div class="dup">' + esc(UI.dup) + '</div>' : '') + feed : '';
  nativeFeed();
  $('test-panel').innerHTML = UI.test ? testHtml() : '';
  $('scan-note').innerHTML = UI.test ? '' : DSTATE !== 'ok' ? 'Sample mode: unlock on the Show tab to look real slabs up. Without a camera, sample slabs appear as if read.'
    : 'Each slab’s barcode or QR is read once a show. Its link goes to scans.csv at once, and its card shows here as soon as it has been read. After Stop the table opens - the vendor’s name is typed there.';
}
/* TABLES IS WHERE A TABLE IS SCANNED, AND WHERE A SLAB IS FOUND AGAIN (2026-12-19, Brett: "when I click new table ... tap to
   record"; "say if I scanned like 2,000 cards ... what was that one? Oh yeah, it was a Mewtwo. Oh, what table was it? I forget
   ... a little search option to search by text for the scans"). New table starts the recording at once (one tap a table);
   "Read a video instead" beside it reads a clip from the Camera app into a new table - the weaker reader, kept small. The
   box on top finds slabs across every table by any words of the card's name, set, number, grade, cert or vendor: the slabs
   found are listed under their tables (a tap on a slab opens it, a tap on the table's line opens the table). The list is
   drawn again under the box while it is typed in; the box itself is not, so the keyboard stays. */
const FIND_MAX = 80;
function findRows(P, q) {                                  // the slabs whose words hold every word typed
  const words = norm(q).split(' ').filter(Boolean); if (!words.length) return null;
  const T = {}; S.tables.forEach(t => { T[t.id] = t; });
  return P.all.filter(o => {
    const sl = o.sl, x = o.x, t = T[sl.t] || {}, a = sl.rd || sl.auth || {};
    const hay = ' ' + norm([x.name, x.sub, x.grader, x.gk ? gkLabel(x.gk) : '', sl.cert, t.vendor, 'table ' + t.n, a.subject, a.brand, a.num, a.variety].filter(Boolean).join(' ')) + ' ';
    // a short number is a whole word (a card's number, a grade, a table); a long one may be part of a cert; letters match anywhere
    return words.every(w => /^\d{1,4}$/.test(w) ? hay.includes(' ' + w + ' ') : hay.includes(w));
  });
}
function findHtml(P) {
  const L = findRows(P, UI.find) || [], by = new Map();
  L.slice(0, FIND_MAX).forEach(o => { if (!by.has(o.sl.t)) by.set(o.sl.t, []); by.get(o.sl.t).push(o); });
  const nt = new Set(L.map(o => o.sl.t)).size;
  if (!L.length) return '<div class="empty">No slab of this show matches “' + esc(UI.find.trim()) + '”. Try fewer words, the card’s number, or the cert.</div>';
  const groups = tablesSorted().reverse().filter(t => by.has(t.id)).map(t => {
    const rows = by.get(t.id);
    return '<div class="group"><button class="ghead" style="width:100%;background:none;border:0;color:inherit;cursor:pointer;text-align:left" data-a="table" data-id="' + esc(t.id) + '"><span class="h2">Table ' + t.n + (t.vendor ? ' · ' + esc(t.vendor) : '') + '</span><span class="small muted">' + rows.length + ' found · open ›</span></button>' +
      rows.map(o => linkOnly(o.sl) ? linkRowHtml(o.sl) : rowHtml(o, P, false)).join('') + '</div>';
  }).join('');
  return '<span class="small muted" id="find-n">' + L.length + ' slab' + (L.length === 1 ? '' : 's') + ' found at ' + nt + ' table' + (nt === 1 ? '' : 's') + (L.length > FIND_MAX ? ' - the first ' + FIND_MAX + ' shown; type more to narrow it down' : '') + '</span>' + groups;
}
const REC_TAG = '<span class="tag" style="background:rgba(255,90,82,.16);color:var(--rdt)">Recording</span>';
function tablesBodyHtml(P) {
  if (norm(UI.find)) return findHtml(P);
  const ts = tablesSorted().reverse(), recT = UI.rec && !UI.test ? tableOf(UI.recTable) : null;   // (recT: browsing while that table is recorded)
  const cards = ts.map(t => {
    const os = P.all.filter(o => o.sl.t === t.id), best = os.reduce((m, o) => Math.max(m, o.x.chance || 0), 0);
    return '<button class="tcard" data-a="table" data-id="' + esc(t.id) + '"><div class="spread"><span class="h2">Table ' + t.n + '</span>' + (recT && recT.id === t.id ? REC_TAG : '<span class="small muted">' + hhmm(t.at) + '</span>') + '</div>' +
      '<span class="muted small">' + esc(t.vendor || 'No vendor name') + (t.ebay ? ' · eBay ' + esc(t.ebay) + ' ' + sellerTag(sellerOf(t.ebay)) : '') + (t.tcg && tcgOf(t.tcg) ? ' · TCGplayer ' + esc(tcgName(t.tcg).s) + ' ' + tcgTag(tcgOf(t.tcg)) : '') + '</span><div class="stats"><span class="stat"><b>' + os.length + '</b> slabs</span>' +
      '<span class="stat"><b>' + os.filter(o => P.picks[o.sl.id]).length + '</b> to buy</span><span class="stat">best <b>' + (os.length && best ? pctS(best) : '-') + '</b></span>' +
      '<span class="stat"><b>' + os.filter(o => o.sl.st !== 'new').length + '</b> asked</span></div></button>';
  }).join('');
  return (recT ? '<p class="note" id="rec-note" style="margin:0">Table ' + recT.n + ' is being recorded - New table is back when you tap Done.</p>'
    : '<div style="display:flex;flex-direction:column;align-items:stretch"><button class="btn primary" style="min-height:56px;font-size:17px" data-a="newtable">New table</button>' +
    '<label class="linkbtn" id="vid-btn" style="align-self:flex-end;position:relative;display:flex;align-items:center;cursor:pointer;min-height:40px;padding:6px 2px 0">or read a video instead<input class="vh" type="file" accept="video/*" id="vid-in"></label></div>') +
    (cards || '<div class="empty">No tables yet. Tap New table and move the camera over the first table’s slabs.</div>') +
    (DSTATE !== 'ok' ? '<p class="note" style="margin:0">Sample mode: unlock on the Show tab to price real slabs. Without a camera, sample slabs appear as if read.</p>' : '');
}
function tablesHtml() {
  const P = plan(), nt = S.tables.length;
  return '<div class="stack"><div class="spread"><h1 class="h1">Tables</h1><span class="muted small">' + nt + ' table' + (nt === 1 ? '' : 's') + ' · ' + P.all.length + ' slabs</span></div>' +
    (P.all.length ? '<div style="display:flex;gap:8px"><input class="input" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Find a slab: name, set, number or cert" value="' + esc(UI.find) + '" data-in="find" aria-label="Find a slab" id="find-box">' +
      '<button class="btn" style="flex:none" data-a="findclear" id="find-x"' + (UI.find ? '' : ' hidden') + ' aria-label="Clear the search">✕</button></div>' : '') +
    '<div class="stack" id="tables-body">' + tablesBodyHtml(P) + '</div></div>';
}
function tableHtml() {
  const P = plan(), T = tableOf(UI.openTable); if (!T) { UI.openTable = null; return tablesHtml(); }
  const lk = slabsArr().filter(sl => sl.t === T.id && linkOnly(sl)).sort((a, b) => a.at - b.at);   // links only: listed as their links
  const os = P.all.filter(o => o.sl.t === T.id && !linkOnly(o.sl)).slice(), k = UI.sort;
  os.sort(k === 'price' ? (a, b) => (b.x.std || 0) - (a.x.std || 0) : k === 'scan' ? (a, b) => a.sl.at - b.sl.at
    : (a, b) => (!!P.picks[b.sl.id] - !!P.picks[a.sl.id]) || ((b.sl.st !== 'declined') - (a.sl.st !== 'declined')) || (kRule2() ? (b.x.roi == null ? -9 : b.x.roi) - (a.x.roi == null ? -9 : a.x.roi) : 0) || ((b.x.chance || -1) - (a.x.chance || -1)));   // (g59: by the Total ROI the row shows)
  const here = os.filter(o => P.picks[o.sl.id]), recHere = UI.rec && !UI.test && UI.recTable === T.id;   // (recHere: this table is being recorded - its slabs come in as they are read)
  return '<div class="stack"><button class="back" data-a="back">' + ICON.back + 'Tables</button>' +
    // REMOVE TABLE (2026-12-19, Brett: "In case I accidentally start a new table, maybe I want to just redo it. Can you give me the
    // option to remove the table"): at the top, where the table opens after Stop; asks first (renderModal 'rmtable').
    '<div class="spread"><h1 class="h1">Table ' + T.n + '</h1><span class="muted small" style="display:flex;gap:10px;align-items:center">' + hhmm(T.at) +
      (recHere ? REC_TAG : '<button class="rmx" data-a="rmtable" id="rm-table" aria-label="Remove Table ' + T.n + '" title="Remove Table ' + T.n + '">' + ICON.minus + '</button>') + '</span></div>' +
    '<label class="field"><span class="label">Vendor or booth</span><input class="input" type="text" placeholder="Optional" value="' + esc(T.vendor) + '" data-in="tableVendor"></label>' +
    sellerBox(T) + tcgBox(T) +
    (lk.length ? '<div class="card stack" style="gap:0"><div class="spread"><span class="label">Cert links · scans.csv</span><span class="small muted">' + lk.length + ' slab' + (lk.length === 1 ? '' : 's') + ', as scanned</span></div>' + lk.map(linkRowHtml).join('') +
      '<div class="spread" style="align-items:center;margin-top:8px"><p class="note" style="margin:0">' + (lk.some(sl => !sl.rdWhy) ? 'Waiting for their cert pages to be read - usually a few minutes after the scan. Each one turns into a card here by itself; no need to close the app.' : 'Their cert pages are read; these are not cards in our data (the reason is under each).') + '</p><button class="btn sm" style="flex:none" data-a="readsnow">Refresh</button></div></div>' : '') +
    '<div class="stats"><span class="stat"><b>' + (os.length + lk.length) + '</b> slabs</span><span class="stat"><b>' + here.length + '</b> in your buys</span><span class="stat"><b>' + money(here.reduce((a, o) => a + o.x.pay, 0)) + '</b> to spend here</span></div>' +
    '<div class="seg" role="group" aria-label="Sort">' + [['best', 'Best first'], ['price', 'Price'], ['scan', 'As scanned']].map(p => '<button class="' + (k === p[0] ? 'on' : '') + '" data-a="sort" data-v="' + p[0] + '">' + p[1] + '</button>').join('') + '</div>' +
    os.map(o => rowHtml(o, P, false)).join('') +
    (UI.rec || VREAD.on ? '' : '<button class="btn" data-a="scanmore">Scan more at this table</button>') +
    (D ? '<button class="btn" data-a="addname" id="add-name">Add a card by name</button>' : '') +
    '<div class="card stack" style="gap:8px"><span class="label">Add a slab by its cert number</span><div style="display:flex;gap:8px"><input class="input" inputmode="numeric" placeholder="PSA 8-9 digits, CGC 10" value="' + esc(UI.addCert) + '" data-in="addCert"><button class="btn" data-a="addcert">Add</button></div></div></div>';
}
/* BUYS (g48, 2026-12-23; Brett circled its texts red: "All we really need to see are the buys for the show ... We don't really need
   all that text"). The top card counts everything: what you bought and what is still to buy, its predicted net and ROI (on the
   price plus the eBay shipping, as everywhere here) and the average chance. One button, Record Show (THE SHOWS YOU RECORDED).
   How the model did moved to History; the notes on slabs left out went (each says why on its own sheet, planCut). Kept, and
   on view only when they apply: the market is red, a slab kept out for a suspect price. */
function buysCard(P) {
  const got = P.all.filter(o => o.sl.st === 'bought'), all = got.concat(P.chosen), ship = numSet('ship'), toBuy = P.chosen.reduce((a, o) => a + o.x.pay, 0), total = P.spent + toBuy;
  const W = all.filter(o => o.x.net != null && o.x.pay > 0), net = W.reduce((a, o) => a + o.x.net, 0), out = W.reduce((a, o) => a + o.x.pay + ship, 0), C = all.filter(o => o.x.chance != null);
  const box = (v, lab) => '<div class="bbox"><b>' + v + '</b><span>' + lab + '</span></div>';
  const line = [got.length ? 'Bought ' + got.length + ' · ' + money(P.spent) : '', P.chosen.length ? 'Still to Buy ' + P.chosen.length + ' · ' + money(toBuy) : ''].filter(Boolean).join(' &nbsp;·&nbsp; ');
  return '<div class="card stack" style="gap:10px" id="buys-top"><div class="spread"><span class="label">Spend</span><span class="small muted">of ' + money(P.cap) + '</span></div>' +
    '<div style="font:700 30px \'Space Grotesk\',Inter,sans-serif;font-variant-numeric:tabular-nums">' + money(total) + '</div>' +
    '<div class="progress"><span style="width:' + (P.cap > 0 ? Math.min(100, Math.round(total / P.cap * 100)) : 0) + '%"></span></div>' +
    (line ? '<div class="small muted" id="buys-line">' + line + '</div>' : '') +
    '<div class="bboxes">' + box(all.length, all.length === 1 ? 'Slab' : 'Slabs') +
      box(W.length ? signed(net) + (out > 0 ? ' <i>· ' + sPct(net / out) + '</i>' : '') : '-', 'Predicted') + box(C.length ? pctS(C.reduce((a, o) => a + o.x.chance, 0) / C.length) : '-', 'Avg Chance') + '</div></div>';
}
const sPct = v => v == null || !isFinite(v) ? '-' : (v >= 0 ? '+' : '−') + pctS(Math.abs(v), 1);          // +20.9% / −4.0%
const recMsgHtml = () => !UI.recMsg ? '' : UI.recMsg[0] === 'warn' ? '<div class="warnbox" id="rec-msg">' + esc(UI.recMsg[1]) + '</div>' : '<p class="note" id="rec-msg" style="margin:0' + (UI.recMsg[0] === 'ok' ? ';color:var(--grt)' : '') + '">' + esc(UI.recMsg[1]) + '</p>';
function planHtml() {
  const h1 = '<h1 class="h1">Your Buys</h1>';   // BUYS IN CAPITALS (g54, Brett: "in the buys tab... every first letter of each word is capitalized"): short lines, as on Show
  if (dataWait()) return '<div class="stack" style="gap:14px">' + h1 + '<div class="card"><span class="muted" id="buys-wait">Loading Card Data…</span></div></div>';
  const P = plan(), bought = P.all.filter(o => o.sl.st === 'bought'), nsus = Object.keys(P.sus || {}).length, nspk = Object.keys(P.spk || {}).length;
  const groups = tablesSorted().map(t => {
    const rows = P.chosen.filter(o => o.sl.t === t.id).sort((a, b) => b.x.chance - a.x.chance);
    if (!rows.length) return '';
    return '<div class="group"><div class="ghead"><span class="h2">Table ' + t.n + (t.vendor ? ' · ' + esc(t.vendor) : '') + '</span><span class="small muted">' + rows.length + ' · ' + money(rows.reduce((a, o) => a + o.x.pay, 0)) + '</span></div>' + rows.map(o => rowHtml(o, P, false)).join('') + '</div>';
  }).join('');
  return '<div class="stack" style="gap:14px">' + h1 + buysCard(P) +
    (P.gated && P.all.some(o => !o.x.inv) ? '<div class="warnbox" id="buys-red"><b>The Graded Market Is Red</b> · ' + (P.blocked.length ? P.blocked.length + ' Qualifying Slab' + (P.blocked.length > 1 ? 's' : '') + ' Left Out' : 'Nothing Is Added to Your Buys') + '<br><span class="small">“Buy Only in a Green or Amber Market” Is On (Show Tab)</span></div>' : '') +
    (groups || (bought.length ? '' : '<div class="empty" id="buys-empty"><span>' + (kRule2() ? 'Nothing Qualifies Yet</span><span class="small">Scan a Table, Tick More Kinds or Lower Min ROI on Show' : P.hand ? 'Nothing Qualifies Yet</span><span class="small">Scan a Table, or Tick More Kinds in Show &gt; Kinds' : 'Nothing Clears Your Minimums Yet</span><span class="small">Scan a Table, or Lower the Minimums in Show &gt; Kinds') + '</span></div>')) +
    '<div class="stack" style="gap:8px"><button class="btn green" data-a="record" id="rec-show">Record Show</button>' + recMsgHtml() + '</div>' +
    (bought.length ? '<div class="group"><div class="ghead"><span class="h2">Bought</span><span class="small muted">' + bought.length + ' · ' + money(P.spent) + '</span></div>' + bought.map(o => rowHtml(o, P, true)).join('') + '</div>' : '') +
    (P.missed.length ? '<div class="group"><div class="ghead"><span class="h2">Just Missed</span><span class="small muted">Over the Money Left or the Most for One Slab</span></div>' + P.missed.slice(0, 4).map(o => rowHtml(o, P, true)).join('') + '</div>' : '') +
    (nsus ? '<div class="warnbox" id="buys-sus"><b>' + nsus + ' Slab' + (nsus > 1 ? 's' : '') + ' Kept Out for a Suspect Price</b><br><span class="small">Open ' + (nsus > 1 ? 'One' : 'It') + ' on Its Table to See Why, or to Count It Anyway</span></div>' : '') +
    (nspk ? '<div class="warnbox" id="buys-spk"><b>' + nspk + ' Slab' + (nspk > 1 ? 's' : '') + ' Kept Out · Red Spike</b><br><span class="small">Spikes Are Widespread · Open ' + (nspk > 1 ? 'One' : 'It') + ' on Its Table to See Why</span></div>' : '') + '</div>';
}
// a box you can type in between its − and + (Show's steppers; the Kinds pop-up's two minimums)
function miniBox(k, lab) {
  return '<div class="frow"><span>' + lab + '</span><span class="minis"><button class="minibtn" data-a="bump" data-k="' + k + '" data-d="-1" aria-label="Less">−</button>' +
    '<input class="input minin" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="' + esc(setTxt(k)) + '" data-in="num:' + k + '" aria-label="' + esc(lab) + '">' +
    '<button class="minibtn" data-a="bump" data-k="' + k + '" data-d="1" aria-label="More">+</button></span></div>';
}
/* SLABS TO BUY (2026-12-21, g92; the website's graded_fc.js SLABS TO BUY has the box, this is the phone's section on Show, right
   under Kinds). Brett: "When I type in my capital and I select my kinds, I would like to know how many cards are recommended I
   should purchase, and for what price"; "I would like to see how my chances differ with respect to my chosen number ... I could
   maybe type in 13"; "we can just add the slabs to buy section to the shows tab"; "When I select bought, the number should
   automatically update"; of a line on the Buys card: "Just shows only".
   s.slabs took the place of At most per slab (% of the capital) and Min expected net per slab. ONE RULE: no single slab over
   twice the average - capital x 2 / slabs (10 slabs = the old 20%). The recommended least: 10, more when the capital is so
   large that ten slabs would each be over the price range's top ($5,000).
   THE NUMBER TYPED IS THE PLAN (2026-12-24, g56; Brett, his screenshot circled: "This part is ugly too. And idk what it means ... when
   I change the number to buy.... It doesnt even change my predicted chance"; of the mock: "please integrate into the build, it looks
   good"). The section is a card: a bar (what is found of the number typed), a row each for (1) the slabs you BOUGHT, (2) the slabs IN
   YOUR BUYS (plan().chosen), (3) STILL TO FIND = the number typed less those, with the money left split evenly over them, never over
   the most one slab may take, and Most for One Slab; the recommended least with a button that sets it, only while the number is under
   it; and How Is This Worked Out? (slabsHow). Until g55 the slabs to come were as many as the money left bought at the average
   price so far, so the number typed changed nothing once a slab was in. g93 had its reason (two slabs for $421 of $20,000, and "8 to go,
   about $2,447 each": "that's incorrect"), so a line says how many more the money left buys at the average paid so far whenever that is
   far from the number still to find. The count by money (effOf / needOf, "To Fix") is gone.
   THE FIGURES are for those slabs: (1) and (2) each with its own kind and price, (3) at the ask, of the kinds that are
   on (Show > Kinds) in the mix those kinds sold in last month. Up to 2,000 draws; in each, 70% of a slab's swing is the market's (shared by all) and 30% its own
   (FC_RHO), and a slab still to go has its kind drawn anew. Chance your N slabs profit together = the draws that end above
   zero (never above the chance's cap, 85%); Predicted Net Profit = the slabs' middle outcomes added up; Range = the
   points of the draws Show's Range box asks for. Everything follows Show's boxes and the Bought marks: no button to press.
   SPIKE-FLAGGED SLABS AND SHOW'S ESTIMATE (g94, 2026-12-29; card-data research E204, notes/43). Brett asked whether slabs with a
   penalty should count in History and in this estimate; the tests said: a slab with an amber or red Spike Check made money far less
   often at his ask (57% and 40% against 75% clean) and no size of cut mended it, while a slab with a Price Check mark that still
   cleared Min ROI after its cut did as well as a clean one. His decision: "as for spike flag slabs, I would like to leave them in
   buys. When I click on the listing, I'll be able to see that it was flagged anyways. But yes, I'm okay with the other things."
   So YOUR BUYS IS AS IT WAS (the light's cut, a red one out while spikes are widespread), and the three figures here - the Chance,
   Predicted Net Profit and the Range - LEAVE A LIT SLAB OUT: one you bought or one in your buys is not counted (o.lit, said in a
   line under the figures), and a slab still to find is drawn from the slabs without a light (kindStats(true)). The counts above
   them (Bought, In Your Buys, Still to Find) and the money are as before. History does the same (hmdRows). */
const slabsN = () => Math.max(1, Math.min(999, Math.round(+S.settings.slabs) || 10));
// THE RECOMMENDED LEAST (g46, 2026-12-22, card-data research E178; Brett: "if I select ... a kind with a low chance, then that
// increases my risk, and ... the diversity of my portfolio should be more expansive"): 10, and 20 when the kinds that are on have a
// chance under KLOW 55% (their average, each kind weighed by the slabs it sold last month - the mix the box draws from): on the
// history low-chance slabs kept gaining from more slabs to about 30, the plan's usual picks stopped at about 10.
const KLOW = 0.55;
function kindsChance(st) {                                 // the chance of the kinds that are on (null: none on / no odds)
  const on = st ? st.kinds.filter(k => k.on && k.chance != null) : []; if (!on.length) return null;
  const wt = k => Math.max(0, (kRule2() ? k.pass : k.sold) || 0), w = on.reduce((a, k) => a + wt(k), 0);   // (g59: by the slabs that clear Show's Min ROI)
  return w > 0 ? on.reduce((a, k) => a + wt(k) * k.chance, 0) / w : on.reduce((a, k) => a + k.chance, 0) / on.length;
}
const slabsRec = (cap, low) => Math.max(1, Math.min(Math.max(low ? 20 : 10, Math.ceil(cap / KBAND[1])), Math.floor(cap / KBAND[0]) || 1));
function slabsStats() {
  const s = S.settings, fc = D && D.fc, cap = numSet('capital'), ship = numSet('ship'), N = slabsN(), ask = (+s.under || 0) / 100, h = +s.hold || 0;
  const P = plan(), B = [], Cn = [];
  let lit = 0;
  const item = o => {                                    // a real slab's odds: its own kind's, at its own price
    const x = o.x; if (x.std == null || x.net == null) return null;
    if (x.spl > 0 && !x.inv) { lit++; return false; }    // an amber or red Spike Check: in your buys, not in these figures (g94)
    const gs = x.go != null ? x.go : x.std, gd = x.go != null ? x.dg : x.d;   // its going price and the % under it (g44)
    if (x.inv) { const q = demoOdds(POOL[o.sl.c], h); return {std: gs, d: gd, pay: x.pay, mid: x.net, nm: [q.mu, q.sd]}; }
    return x.t ? {std: gs, d: gd, pay: x.pay, mid: x.net, t: x.t} : null;
  };
  const got = P.all.filter(o => o.sl.st === 'bought' && o.x.pay > 0);
  let skip = 0; for (const o of got) { const it = item(o); if (it) B.push(it); else if (it === null) skip++; }
  for (const o of P.chosen) { const it = item(o); if (it) Cn.push(it); }
  const spent = P.spent, cSum = P.chosen.reduce((a, o) => a + o.x.pay, 0), left = cap - spent - cSum, known = got.length + P.chosen.length, per = P.per;
  // THE SLABS STILL TO FIND: the number typed less what you have; the money left split over them, never over the most one slab may take, and
  // never under the $50 the odds start at (tight: then only as many as the money buys at $50)
  const rest = Math.max(0, N - known), avg = known ? (spent + cSum) / known : 0; let each = rest && left > 0 ? Math.min(left / rest, per) : 0, m = each > 0 ? rest : 0; const tight = rest > 0 && each < KBAND[0] - 1e-9;
  if (tight) { m = per >= KBAND[0] && left >= KBAND[0] ? Math.floor(left / KBAND[0] + 1e-9) : 0; each = m ? KBAND[0] : 0; }
  const room = known && avg > 0 && left > 0 ? Math.floor(left / avg + 1e-9) : null, over = P.missed.filter(o => o.x.pay > per + 1e-9).map(o => o.x.pay);
  // THE SLABS STILL TO FIND, SINCE g59 (KINDS AND THE MINIMUM ROI): of the kinds that are on, only the slabs whose own Total ROI
  // clears Show's Min ROI - in the mix those sold in last month, each standing above or below its value as one of them does
  // (rho: going price over value; kindPass / kindRho). stdGo is such a slab's VALUE: what the ask is under.
  const gated = P.gated, st = fc ? kindStats(true) : null, v2 = kRule2(), onAll = st ? st.kinds.filter(k => k.on && k.t) : [], on = v2 ? onAll.filter(k => k.pass > 0) : onAll;   // (true: a slab still to find is one without a spike light)
  let W = on.map(k => v2 ? k.pass : k.sold), tw = W.reduce((a, v) => a + v, 0); if (!(tw > 0)) { W = on.map(() => 1); tw = on.length; }
  const G = m > 0 && !gated && on.length && ask < 1 ? on.map((k, i) => ({t: k.t, w: W[i] / tw, rho: v2 ? k.rho : 1, by: v2 ? k.by : null, i0: k.i0})) : [];
  const mGo = G.length ? m : 0, stdGo = mGo ? (each + ship) / (1 - ask) : 0, R = B.concat(Cn), cnt = R.length + mGo;
  const goNet = (rho, r) => netOf(stdGo * rho, r, 1 - (1 - ask) / rho);   // sold at its going price (value x rho), bought at the ask under its value
  const kc = kindsChance(fc ? kindStats() : null), low = kc != null && kc < KLOW - 1e-9, rec = slabsRec(cap, low);
  const o = {N, rec, low, kc, rest, tight, avg, room, over, spare: left - m * each, cap, per, nb: got.length, spent, nc: P.chosen.length, cSum, left, known, m, each, mGo, nB: B.length, nC: Cn.length, cnt, total: known + m, skip, lit, gated, locked: !fc, noKinds: !!fc && !onAll.length, noPass: !!fc && onAll.length > 0 && !on.length};
  if (!cnt) return o;
  o.mid = R.reduce((a, r) => a + r.mid, 0) + mGo * G.reduce((a, g) => a + g.w * goNet(g.rho, midOf(fc, g.t)), 0);
  o.out = R.reduce((a, r) => a + r.pay + ship, 0) + mGo * (each + ship);
  const n = Math.max(300, Math.min(2000, Math.round(60000 / cnt)));
  let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const Phi = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
  const wm = Math.sqrt(FC_RHO), wo = Math.sqrt(1 - FC_RHO), tot = new Float64Array(n), cum = []; let acc = 0; for (const g of G) { acc += g.w; cum.push(acc); }
  const uOf = z => Math.min(0.9995, Math.max(0.0005, Phi(z)));
  for (let k = 0; k < n; k++) {
    const zm = gauss(); let t = 0;
    for (const r of R) { const z = wm * zm + wo * gauss(); t += netOf(r.std, r.nm ? r.nm[0] + r.nm[1] * z : draw(fc, r.t, uOf(z)), r.d); }
    for (let j = 0; j < mGo; j++) { const v = rnd(); let i = 0; while (i < cum.length - 1 && cum[i] < v) i++; t += goNet(G[i].by ? kindRho(G[i].by, G[i].i0, rnd()) : 1, draw(fc, G[i].t, uOf(wm * zm + wo * gauss()))); }
    tot[k] = t;
  }
  const a = Array.from(tot).sort((x, y) => x - y), at = p => a[Math.min(n - 1, Math.floor(p * n))];
  o.p = h === 0 ? (o.mid > 0 ? 1 : 0) : Math.min(capOf(fc), a.filter(v => v > 0).length / n);   // no hold: nothing uncertain, so no cap
  o.bad = at(rngLo()); o.good = at(rngC());
  return o;
}
function slabsBody() {                                     // [what stands over the Range box, the four figures under it]
  if (dataWait()) return ['<p class="note" style="margin:0">Loading card data…</p>', ''];
  let o; try { o = slabsStats(); } catch (e) { return ['', '<p class="note" style="margin:0">These figures could not be worked out: ' + esc(String((e && e.message) || e)) + '</p>']; }
  // ONE LINE EACH, IN CAPITALS (2026-12-24, g50; Brett, his screenshots circled red: "I really don't like when the first letter of
  // each word is not capital where it makes sense. Also I really don't like when everything is not on the same line"): short words
  // only (a, in, of, to, for, by) stay small; a line that would still run over is made a little smaller (oneLine)
  const N = o.N, nf = v => Number(v || 0).toLocaleString('en-US'), pl = n => n === 1 ? ' Slab' : ' Slabs';
  const line = (t, cls, id) => '<p class="one ' + cls + '" style="margin:0"' + (id ? ' id="' + id + '"' : '') + '>' + t + '</p>';
  const row = (lab, v, id) => '<div class="sbfig one"' + (id ? ' id="' + id + '"' : '') + '><span>' + lab + '</span><b>' + v + '</b></div>', dot = c => '<i class="sbdot" style="background:' + c + '"></i>';
  const pct = n => Math.round(n / Math.max(N, o.known, 1) * 1000) / 10, lft = money(Math.max(0, o.left)) + ' Left';
  const why = o.cnt ? '' : o.locked ? 'Unlock the Card Data to See These Figures' : o.gated ? 'Market Is Red: Nothing to Buy Now' : o.noKinds ? 'No Kind Is On: Nothing to Buy' : o.noPass ? 'No Slab of Your Kinds Clears Your Min ROI' : !(o.left > 0) ? 'No Money Left' : o.tight ? 'Nothing to Work These Out From: Set Fewer Slabs' : 'Nothing to Work These Out From Yet';
  const roi = v => o.cnt && o.out > 0 ? ' <span class="small muted">' + (v >= 0 ? '+' : '−') + pctS(Math.abs(v / o.out), 1) + '</span>' : '';   // of all the money put in: the slabs and the eBay shipping
  const tone = v => v > 0 ? 'kup' : v < 0 ? 'kdn' : '', part = v => '<span class="' + tone(v) + '">' + signed(v) + '</span>';
  const notes = [o.cnt && o.mGo < o.m ? (o.gated ? 'Market Is Red: Nothing More Is Counted' : o.noKinds ? 'No Kind Is On: Nothing More Is Counted' : o.noPass ? 'No Slab of Your Kinds Clears Min ROI: Nothing More Counted' : o.locked ? 'Unlock the Card Data to Count the Slabs to Come' : '') : '',
    o.skip ? nf(o.skip) + ' Bought' + pl(o.skip) + ' Not Counted (No Price or Odds)' : '',
    o.lit ? nf(o.lit) + ' Spike-Flagged' + pl(o.lit) + ' Not Counted' : ''];
  // said over the Range box, only when it is so: a slab over the most for one, money the number typed leaves unspent, too little money for it,
  // and how many more fit at the prices paid so far when that is far from the number still to find
  const say = [o.over.length ? [o.over.length === 1 ? '1 Slab Left Out · ' + money(o.over[0]) + ' Is Over ' + money(o.per) : nf(o.over.length) + ' Slabs Left Out · Over ' + money(o.per) + ' Each', 'sb-over', 1] : 0,
    o.tight && o.left > 0 ? [o.m ? 'The Money Left Buys About ' + nf(o.m) + ' More at ' + money(KBAND[0]) : 'Slabs Run ' + money(KBAND[0]) + ' and Up · Set Fewer', 'sb-tight', 1] : 0,
    !o.tight && o.spare >= KBAND[0] ? [money(o.spare) + ' Stays Unspent · Add Slabs to Use It', 'sb-spare', 1] : 0,
    o.rest && o.room != null && !o.tight && (o.room >= o.rest * 1.5 || o.room * 1.5 <= o.rest) ? ['At Your ' + money(o.avg) + ' Average · Room for ' + (o.room >= 1000 ? '1,000+' : nf(o.room)) + ' More', 'sb-room', 0] : 0].filter(Boolean);
  // PREDICTED NET PROFIT, AND ONE RANGE (Brett: "Instead of it saying typical we can have it say Predicted Net Profit. And instead of
  // bad one in ten and good one in ten ... just have a field that shows range ... dependent on the range variable")
  return ['<div><div class="sbbar" aria-hidden="true"><i style="width:' + pct(o.nb) + '%;background:var(--gr)"></i><i style="width:' + pct(o.nc) + '%;background:var(--bl)"></i></div>' +
      '<p class="note one" style="margin:6px 0 0" id="sb-prog">' + (o.known > N ? nf(o.known) + ' Found · ' + nf(o.known - N) + ' More Than You Set · ' : nf(o.known) + ' of ' + nf(N) + ' Found · ') + lft + '</p></div>' +
    '<div class="sbfigs">' + row(dot('var(--gr)') + 'Bought', o.nb ? nf(o.nb) + ' · ' + money(o.spent) : '0', 'sb-got') + row(dot('var(--bl)') + 'In Your Buys', o.nc ? nf(o.nc) + ' · ' + money(o.cSum) : '0', 'sb-in') +
      row(dot('var(--mu)') + 'Still to Find', o.rest ? nf(o.rest) + (o.m && !o.tight ? ' · About ' + money(o.each) + (o.rest === 1 ? '' : ' Each') : '') : '0', 'sb-rest') + row('Most for One Slab', money(o.per), 'sb-per') + '</div>' +
    (N < o.rec ? '<div class="pstrip no sbrec" id="sb-rec"><span class="one">Recommended: ' + nf(o.rec) + ' or More</span><button class="btn sm" data-a="setslabs" data-v="' + o.rec + '">Set to ' + nf(o.rec) + '</button></div>' : '') +
    say.map(q => line(q[0], 'note' + (q[2] ? ' sbwarn' : ''), q[1])).join(''),
    '<div class="sbfigs">' + row('Chance Your ' + (o.cnt ? nf(o.cnt) : nf(N)) + ((o.cnt || N) === 1 ? ' Slab Profits' : ' Slabs Profit Together'), o.cnt ? pctS(o.p) : '-') +
      row('Predicted Net Profit', o.cnt ? part(o.mid) + roi(o.mid) : '-') + row('Range (' + Math.round(rngC() * 100) + '%)', !o.cnt ? '-' : signed(o.bad) === signed(o.good) ? part(o.bad) : part(o.bad) + ' to ' + part(o.good)) + '</div>' +
    [why].concat(notes).filter(Boolean).map((t, i) => line(t, 'note sbwarn', /Spike-Flagged/.test(t) ? 'sb-lit' : i ? '' : 'sb-why')).join('') +   // only when something is missing (g47, Brett: "we could remove this part as well")
    '<button class="btn sm" data-a="slabshow" id="sb-how" aria-expanded="' + !!UI.slabsHow + '">' + (UI.slabsHow ? 'Hide the Explanation' : 'How Is This Worked Out?') + '</button><div class="sellexp" id="sb-exp"' + (UI.slabsHow ? '' : ' hidden') + '>' + slabsHow(o) + '</div>'];
}
function slabsHow(o) {                                     // the card's figures in plain words, with this moment's numbers
  const nf = v => Number(v || 0).toLocaleString('en-US'), sl = n => nf(n) + (n === 1 ? ' slab' : ' slabs');
  return [o.N <= 2 ? 'Most for One Slab is your whole capital when you set 1 or 2 slabs.' : 'Most for One Slab is twice the average: ' + money(o.cap) + ' ÷ ' + nf(o.N) + ' slabs × 2 = ' + money(o.per) + '. A slab that costs more is left out of your buys.',
    !o.rest ? 'You have all ' + sl(o.N) + ' you set' + (o.left >= KBAND[0] ? ', with ' + money(o.left) + ' left.' : '.') : !(o.left > 0) ? 'You set ' + sl(o.N) + ' and have ' + nf(o.known) + ', but no money is left.'
      : 'Still to Find is the ' + sl(o.N) + ' you set less the ' + nf(o.known) + ' you have. The ' + money(o.left) + ' left ÷ ' + nf(o.rest) + ' = about ' + money(o.left / o.rest) + ' each' + (o.tight ? ', but the odds start at ' + money(KBAND[0]) + ' slabs.' : o.left / o.rest > o.per + 0.005 ? ', held to ' + money(o.per) + ', the most for one slab.' : '.'),
    'Recommended is 10 slabs, or 20 when your kinds’ chance of profit is under 55%' + (o.kc == null ? '' : ' (yours is ' + pctS(o.kc, Math.round(o.kc * 100) === 55 ? 1 : 0) + ')') + '. In past months, more slabs kept steadying the riskier kinds up to about 30, and the others up to about 10.' + (o.rec !== 10 && o.rec !== 20 ? ' With ' + money(o.cap) + ' and slabs of ' + money(KBAND[0]) + ' to ' + money(KBAND[1]) + ', that makes ' + nf(o.rec) + '.' : ''),
    (!o.cnt ? 'The chance, profit and range need at least one slab to count.' : 'The chance, profit and range count ' + (o.cnt - o.mGo ? 'your ' + sl(o.cnt - o.mGo) + ' as ' + (o.cnt - o.mGo === 1 ? 'it is' : 'they are') + (o.mGo ? ', plus ' : '') : '') + (o.mGo ? nf(o.mGo) + ' typical ' + (o.mGo === 1 ? 'slab' : 'slabs') + ' of your kinds' + (kRule2() ? ' that clear your Min ROI' : '') + ' at about ' + money(o.each) : '') + '.' + (o.mGo && recentN() > 1 ? ' Those skip any last sale under a quarter of CL Price, or over 4 times it.' : '')) +
      ' They move only a little with the number of slabs, because the app is careful and counts most of a slab’s swing as the market’s. Your capital, kinds, hold and ask move them much more.',
    'A slab with an amber or red Spike Check stays in your buys but is not counted in the chance, profit and range' + (o.lit ? ' (' + nf(o.lit) + ' now)' : '') + ', and the typical slabs are ones without a light. In past months such slabs made money far less often at your ask, whatever the app took off their price.'].map(t => '<p>' + esc(t) + '</p>').join('');
}
// a line that does not fit its room is written a little smaller, never broken over two (Show, and the three boxes on top of
// a card's page; down to 10 px, then it may break between its parts)
function oneLine() {
  if (UI.tab === 'show') document.querySelectorAll('#main .one, #main .frow > span:first-child, #main .kbtn .small, #det .dth, #det .label').forEach(fitLine);
  else if (UI.tab === 'tables') document.querySelectorAll('#main .one').forEach(fitLine);
}
function fitLine(el) {
  el.style.fontSize = ''; el.style.whiteSpace = 'nowrap'; el.style.minWidth = '0'; let f = parseFloat(getComputedStyle(el).fontSize);
  for (let i = 0; i < 24 && el.scrollWidth > el.clientWidth + 0.5 && f > 10; i++) { f = Math.max(10, f - 0.5); el.style.fontSize = f + 'px'; }
  if (el.scrollWidth > el.clientWidth + 0.5) el.style.whiteSpace = '';
}
const kpisFit = () => document.querySelectorAll('#sh-kpis .s, #sheet .one').forEach(fitLine);   // (and every one-line row of the sheet, g53)
const slabsHtml = () => { const b = slabsBody(); return '<div class="card sbuy">' + miniBox('slabs', 'Slabs to Buy') + '<div class="sbbody" id="sbuy"><div class="sbbody" id="sb-a">' + b[0] + '</div><div class="sbrng">' + miniBox('rng', 'Range') + '</div><div class="sbbody" id="sb-b">' + b[1] + '</div></div></div>'; };
function slabsPaint() { const a = document.getElementById('sb-a'), b = document.getElementById('sb-b'); if (!a || !b) return; const t = slabsBody(); a.innerHTML = t[0]; b.innerHTML = t[1]; oneLine(); }   // while typing: the figures only, never the box being typed in
// THE KINDS POP-UP: its frame is drawn once (the two typed boxes are never redrawn under the finger), its figures every time
function kindsShell() {
  return '<div class="sheetwrap modalwrap" data-a="modalbg"><div class="sheet modal kmodal" role="dialog" aria-modal="true" aria-label="Kinds">' +
    '<div class="khead"><h2 class="h2">Kinds</h2><button class="btn sm" data-a="modalno">Done</button></div>' +
    '<div class="small muted kfit" id="k-sub"></div>' +
    '<div class="card kcard" id="k-top"></div>' +
    '<div id="k-hand" class="frow"><span>Tick the Kinds You Want</span><span class="minis"><button class="btn sm" data-a="kall">All</button><button class="btn sm" data-a="knone">None</button></span></div>' +
    '<div class="note" id="k-note" aria-live="polite"></div>' +
    '<div class="khdr"><span class="kfit" data-short="Kind · Sold Last Month">Kind · Slabs Sold Last Month</span><span>Chance · ROI</span></div>' +
    '<div id="k-rows"></div><p class="note" id="k-foot" style="margin:0"></p></div></div>';
}
function kindsFill() {
  const q = id => document.getElementById(id); if (!q('k-top')) return;
  // ONE WAY TO PICK THEM (g59; Brett: "For the kinds I say we just have a hand pick"): the ticks. What makes a slab a buy besides is
  // Show's Min ROI, on the slab's own Total ROI - so the count on top, and each kind's "Clear Min ROI", are the slabs that would
  // (KINDS AND THE MINIMUM ROI, at kHand; kindPass).
  const st = kindStats(), s = S.settings, fc = D && D.fc, lv = fc ? levelOf(fc) : null, nf = v => Number(Math.round(v || 0)).toLocaleString('en-US'), mr = setTxt('minRoi');
  const rule = 'A slab is a buy when its kind is ticked and its own Total ROI is at or over your Min ROI (Show).';
  q('k-sub').textContent = fc ? 'Market ' + capW(lv || '-') + ' · ' + (s.hold ? s.hold + '-Month Hold' : 'No Hold') + ' · Ask ' + (+s.under || 0).toFixed(1) + '%' : '';
  q('k-note').textContent = KST.note || '';
  if (!st) {
    q('k-top').innerHTML = '<span class="small muted">' + (DSTATE === 'ok' ? 'This card data has no odds yet: the kinds fill in with the next build.' : DSTATE === 'loading' ? 'Loading card data…' : 'Unlock the card data (Show) to see each kind’s chance, ROI and slabs.') + '</span>';
    q('k-rows').innerHTML = ''; q('k-foot').textContent = rule; kindsFit(); return;
  }
  // (each line in full where it fits, a little smaller or in its short form - data-short - where it does not: kindsFit)
  const fun = [['All PSA and CGC Slabs Sold Last Month', st.all, 'All Slabs Sold Last Month'], ['Priced $' + KBAND[0] + ' to $' + KBAND[1].toLocaleString('en-US'), st.band], ['With Your Sales Minimums', st.pool], ['In the Kinds That Are On', st.inKinds], ['That Clear Your Min ROI of ' + mr, st.picked, 'That Clear Your Min ROI']];
  q('k-top').innerHTML = '<span class="label">Slabs You Could Buy</span><div class="kbig"><b>' + nf(st.picked) + '</b> of ' + nf(st.pool) + '</div><span class="small muted kfit">' + shareS(st.picked, st.pool) + ' of Your Pool · ' + st.nOn + ' of ' + st.n + ' Kinds On</span>' +
    '<div class="kfun">' + fun.map((x, i) => '<div class="kfr"><span class="kfit"' + (x[2] ? ' data-short="' + x[2] + '"' : '') + '>' + x[0] + '</span><span>' + nf(x[1]) + ' · ' + shareS(x[1], st.all) + '</span></div><div class="kbar' + (i === 4 ? ' pick' : '') + '"><i style="width:' + (st.all > 0 ? Math.max(0.5, x[1] / st.all * 100).toFixed(1) : 0) + '%"></i></div>').join('') + '</div>';
  q('k-rows').innerHTML = st.kinds.map(k => '<button class="krow' + (k.on ? ' on' : '') + '" data-a="ktick" data-v="' + k.g + '" role="checkbox" aria-checked="' + (k.on ? 'true' : 'false') + '">' +
    '<span class="chkbox">' + (k.on ? '✓' : '') + '</span><span class="kname"><span>' + esc(k.name) + '</span><span class="small muted kfit" data-short="' + nf(k.sold) + ' Sold · ' + nf(k.pass) + ' Clear">' + nf(k.sold) + ' Sold · ' + nf(k.pass) + ' Clear Min ROI</span></span>' +
    '<span class="knum"><span><span class="klab">Chance</span><b>' + (k.chance == null ? '-' : pctS(k.chance)) + '</b></span><span><span class="klab">ROI</span><b class="' + (k.roi > 0 ? 'kup' : k.roi < 0 ? 'kdn' : '') + '">' + (k.roi == null ? '-' : (k.roi > 0 ? '+' : k.roi < 0 ? '−' : '') + Math.abs(k.roi * 100).toFixed(1) + '%') + '</b></span></span></button>').join('');
  q('k-foot').innerHTML = rule + ' Chance and ROI are for a typical slab of the kind bought at your ask and held for your hold (the middle outcome), as if it sold for what your ask is measured on. A slab’s own Total ROI adds what its CL price stands above or below ' + (recentN() > 1 ? 'the ' + (recentMed() ? 'median' : 'average') + ' of its last ' + recentN() + ' sales' : 'its CL value') + ', so some slabs of a kind clear your Min ROI and some do not: Clear Min ROI counts the ones that do. ' +
    'Slabs sold last month: Card Ladder’s sales of the kind’s lines priced $' + KBAND[0] + ' to $' + KBAND[1].toLocaleString('en-US') + ' that meet your two sales minimums - how often such a slab changes hands.' +
    (st.beyond ? ' ' + nf(st.beyond) + ' slabs are of lines beyond the history (no chance) and are not counted.' : '');
  kindsFit();
}
// a line of the Kinds pop-up is never broken over two: where it does not fit it is written a little smaller, then in its short form
function kindsFit() { document.querySelectorAll('#modal .kmodal .kfit').forEach(e => { fitLine(e); if (e.style.whiteSpace !== 'nowrap' && e.dataset.short) { e.textContent = e.dataset.short; fitLine(e); } }); }   // (fitLine lets go of nowrap when even 10 px does not fit)
function kindsRowHtml() {                                // Show's Kinds row: what is on, and how many slabs that is (it opens the pop-up)
  const st = kindStats();
  return '<button class="kbtn" data-a="kinds" id="k-btn"><span class="kb1"><b>Kinds</b><span class="small muted">' + (st ? st.nOn + ' of ' + st.n + ' On' : 'Tick the Kinds You Want') + '</span></span>' +
    '<span class="kb2">' + (st ? '<b>' + Math.round(st.picked).toLocaleString('en-US') + ' Slabs</b><span class="small muted">' + shareS(st.picked, st.pool) + ' of Your Pool</span>' : '<span class="small muted">' + (DSTATE === 'ok' ? 'No Odds Yet' : DSTATE === 'loading' ? 'Loading…' : 'Unlock First') + '</span>') + '</span><span class="kb3" aria-hidden="true">›</span></button>';
}
function recentRows() {                                  // Show, with 2 or more sales: the default for every slab
  return recentN() < 2 ? '' : '<div class="field rmrow" style="padding:12px 0;border-bottom:1px solid #222A35"><span>Average or Median</span><div class="seg" role="group" aria-label="Average or median">' +
    [['Average', false], ['Median', true]].map(([w, v]) => '<button class="' + (recentMed() === v ? 'on' : '') + '" data-a="rmed" data-v="' + (v ? 1 : 0) + '" aria-pressed="' + (recentMed() === v) + '">' + w + '</button>').join('') + '</div></div>' +
    '<div class="frow ixrow"><span>Adjust Sales by Index</span><button class="btn" style="min-width:76px" data-a="ridx" aria-pressed="' + recentIdx() + '">' + (recentIdx() ? 'On' : 'Off') + '</button></div>';
}
function showHtml() {
  // TYPED OR STEPPED (2026-11-18, Brett: "I want to be able to press it into the box and then like type the number ... You can
  // leave the pluses and minus signs ... kind of like how I did with capital"): each of these four is a box you can type in,
  // between its − and +; a typed number is kept within the box's limits (SET_LIM) as you type, and shown tidied when you leave it
  const s = S.settings, mini = miniBox;
  // THE FOOT OF SHOW (g47, 2026-12-22; Brett circled it all red: "we could probably remove this part"; of the grey line: "we can keep
  // the small gray line"): what stood there - the card data's box and Refresh, the CGC and scans.csv notes, App tools & updates,
  // Lock, three paragraphs, the beep and look-up switches - went. A box at the TOP says when something is wrong (locked, no
  // card data, slabs that cannot be sent); the grey line at the bottom says how fresh the data is and which build this is.
  const day = D && /^\d{4}-(\d\d)-(\d\d)/.exec(String(D.built || '')), MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const foot = [DSTATE === 'loading' ? 'Loading the Card Data…' : day ? 'Card Data ' + MON[+day[1] - 1] + ' ' + +day[2] : 'No Card Data', APP_VERSION, ANDROID_BUILD ? 'Build ' + ANDROID_BUILD : ''].filter(Boolean).join(' · ');
  const wrong = DSTATE === 'err' ? '<div class="warnbox" id="data-warn">Could Not Load the Card Data: ' + esc(DERR) + '</div><button class="btn" data-a="reload">Try Again</button>'
    : DSTATE === 'locked' ? '<div class="warnbox one" id="data-warn">Locked: No Prices for Real Slabs Until You Unlock</div><button class="btn primary" data-a="unlock">Unlock With Your Site Password</button>' : '';
  return '<div class="stack" style="gap:6px"><h1 class="h1" style="margin-bottom:8px">Show</h1>' + wrong + '<div id="scans-line">' + scansLine() + '</div>' +
    '<label class="field"><span class="label">Show Name</span><input class="input" type="text" value="' + esc(s.show) + '" data-in="set:show"></label>' +
    '<div class="frow" style="margin-top:8px"><span>Capital</span><input class="input" style="width:140px;text-align:right" type="text" inputmode="decimal" value="' + esc(s.capital) + '" data-in="set:capital" aria-label="Capital"></div>' +
    '<div class="field" style="padding:12px 0;border-bottom:1px solid #222A35"><span>Hold Before Selling</span><div class="seg" role="group" aria-label="Hold in months">' +
    [0, 1, 2, 3, 4, 5, 6].map(h => '<button class="' + (s.hold === h ? 'on' : '') + '" data-a="hold" data-v="' + h + '"' + (h ? '' : ' title="No hold: sold the day you buy it - a check of the % under, not a forecast"') + '>' + (h ? h + ' Mo' : 'None') + '</button>').join('') + '</div></div>' +
    mini('under', 'Ask (% Under ' + askOn() + ')') + mini('recent', 'Recent Sales to Use') + recentRows() + mini('minRoi', 'Min ROI (Per Slab)') + kindsRowHtml() + slabsHtml() +
    mini('minSales', 'Min Sales Last Month') + mini('minSales12', 'Min Sales Last Year') +
    '<div class="frow"><span>eBay Shipping</span><input class="input" style="width:110px;text-align:right" type="text" inputmode="decimal" value="' + esc(s.ship) + '" data-in="set:ship" aria-label="eBay Shipping"></div>' +
    '<div class="frow"><span>Buy Only in a Green or Amber Market</span><button class="btn" style="min-width:76px" data-a="gate">' + (s.gate ? 'On' : 'Off') + '</button></div>' +
    '<div class="field" style="padding:12px 0;border-bottom:1px solid #222A35"><span>Buy First</span><div class="seg" role="group" aria-label="Buy First">' +
    [['money', 'Most Money'], ['chance', 'Best Chance of Profit']].map(([v, w]) => '<button class="' + ((s.order === 'chance' ? 'chance' : 'money') === v ? 'on' : '') + '" data-a="order" data-v="' + v + '">' + w + '</button>').join('') + '</div></div>' +
    ebShowHtml() +
    '<div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">' +
    '<button class="btn" data-a="details" id="det-open">Details</button>' +
    '<button class="btn" data-a="clc" id="clc-open">Card Ladder Collector</button>' +
    '<button class="btn" data-a="syncweb">Sync From Website</button>' +
    (UI.syncMsg ? '<div class="' + (UI.syncMsg[0] === 'ok' ? 'okbox' : UI.syncMsg[0] === 'warn' ? 'warnbox' : 'note') + ' one" id="sync-msg">' + esc(UI.syncMsg[1]) + '</div>' : '') +
    '<button class="btn" data-a="test">Test Mode</button>' +
    '<button class="btn" data-a="demo">Load the Sample Show (3 Tables)</button>' +
    '<button class="btn danger" data-a="newshow">Start a New Show</button></div>' +
    '<p class="note" id="app-ver" style="margin:10px 0 0">' + esc(foot) + '</p></div>';
}

/* ---- the slab panel, Review and Find the card ---- */
function renderModal() {                                  // Record Show's name, Start a new show ...: the app's own pop-ups
  const box = $('modal'); if (!box) return;
  const m = UI.modal;
  if (!m) { box.innerHTML = ''; box.dataset.kind = ''; return; }
  if (m.kind === 'kinds') { if (box.dataset.kind !== 'kinds' || !box.firstChild) { box.dataset.kind = 'kinds'; box.innerHTML = kindsShell(); } kindsFill(); return; }
  if (box.dataset.kind === m.kind && box.firstChild) return;   // open already: never redrawn under the typing
  if (m.kind === 'npick') {                               // THE TAP (g36): which listing is the slab in your hand?
    const sl = S.slabs[m.id] || {}, rd = READS.map.get(sl.grader + ':' + sl.cert) || {};
    const list = (sl.look === 'ok' && sl.cid != null ? [sl.cid] : []).concat(sl.alt || []), gk = sl.gk || rd.gk || '';   // (a slab still shown as a link has its grade on the read)
    const words = [rd.nm, [rd.vr, rd.vr2].filter(Boolean).join(' · '), [rd.st, rd.no ? '#' + rd.no : ''].filter(Boolean).join(' ')].filter(Boolean).join(' — ');
    const rows = list.map(cid => { const k = D.cards[String(cid)] || [], r = gk ? IDX.row.get(cid + '|' + gk) : null, cur = sl.look === 'ok' && cid === sl.cid;
      return '<button class="res' + (cur ? ' cur' : '') + '" data-a="npickgo" data-v="' + cid + '"><b>' + esc(k[0] || String(cid)) + '</b><span class="small muted">' + esc(k[1] || '') + (k[2] ? ' #' + esc(String(k[2]).replace(/\/none$/, '')) : '') + '</span>' +
        '<span class="small">' + (r && r[2] != null ? 'Card Ladder ' + money(r[2]) : 'no Card Ladder price') + (r && r[8] != null ? ' · PriceCharting ' + money(r[8]) : '') + (gk ? ' · ' + esc(gkLabel(gk)) : '') + (cur ? ' · shown now' : '') + '</span></button>'; }).join('');
    box.dataset.kind = m.kind;
    box.innerHTML = '<div class="sheetwrap modalwrap" data-a="modalbg"><div class="sheet modal stack" role="dialog" aria-modal="true" style="gap:12px">' +
      '<h2 class="h2">Which card is it?</h2><p class="note" style="margin:0">' + (words ? 'The slab says: <b>' + esc(words) + '</b>. ' : '') +
      (sl.sh ? 'These listings share one Card Ladder page, so the Card Ladder price is the same - this only sets which listing it is.'
             : sl.nu === 3 ? 'The name points to one of these listings and the grader’s own card number to another, so nothing is assumed. Look at the card and tap the one in your hand.'
             : 'That name fits these listings and nothing on the slab’s page tells them apart. Look at the card and tap the one in your hand.') +
      ' The app remembers your answer for every slab with this name.</p><div class="results">' + rows + '</div>' +
      '<div style="display:flex;gap:8px"><button class="btn" style="flex:1" data-a="modalno">Cancel</button></div></div></div>';
    return;
  }
  const nameBox = '<label class="field"><span class="label">Show name</span><input class="input" type="text" id="recname" maxlength="80" enterkeyhint="send" value="' + esc(m.name) + '" data-in="recname"></label>';
  const body = m.kind === 'recshow'
    ? (() => { const L = slabsArr().filter(sl => !sl.demo), nb = L.filter(sl => sl.st === 'bought').length;
        return '<h2 class="h2">Record Show</h2><p class="note" style="margin:0">' + (S.rec ? 'Updates the record of this show: ' : 'Keeps this show in History, here and on the website: ') + L.length + ' slab' + (L.length === 1 ? '' : 's') + (nb ? ', ' + nb + ' of them bought' : ', none bought') + '.' + namedOut() + '</p>' +
          nameBox + '<div style="display:flex;gap:8px"><button class="btn" style="flex:1" data-a="modalno">Cancel</button><button class="btn green" style="flex:1" data-a="recshowgo">' + (S.rec ? 'Update' : 'Record') + '</button></div>'; })()
    : m.kind === 'rmtable'
    ? (() => { const T = tableOf(m.id) || {}, L = slabsArr().filter(sl => sl.t === m.id), nb = L.filter(sl => sl.st === 'bought').length;
        return '<h2 class="h2">Remove Table ' + (T.n || '?') + '?</h2><p class="note rmline" style="margin:0">' + (T.vendor ? esc(T.vendor) + ' · ' : '') + L.length + ' Slab' + (L.length === 1 ? '' : 's') + (nb ? ' · ' + nb + ' Bought' : '') + '</p>' +
          '<p class="note" style="margin:0">Are you sure? The table and its slabs come off this phone' + (nb ? ', and what you bought there leaves your buys' + (S.rec ? ' (your record in History stays)' : '') : '') + '. You can scan it again with New table.</p>' +
          '<div style="display:flex;gap:8px"><button class="btn" style="flex:1" data-a="modalno">Cancel</button><button class="btn danger" style="flex:1" data-a="rmtablego">Yes, Remove It</button></div>'; })()
    : m.kind === 'rmrec'
    ? (() => { const demo = m.id === 'demo', q = (demo ? demoRec() : recList().find(r => String(r.id) === String(m.id))) || {}, d = new Date(demo ? q.at : +m.id), nb = q.got ? q.got.length : q.nb || 0;
        return '<h2 class="h2">Remove ' + esc(q.name || 'This Record') + '?</h2><p class="note rmline" style="margin:0">' + MONS[d.getMonth()] + ' ' + d.getDate() + ' · ' + (q.n || 0) + ' Slab' + (q.n === 1 ? '' : 's') + ' Scanned · ' + (nb ? nb + ' Bought' : 'None Bought') + '</p>' +
          '<p class="note" style="margin:0">Are you sure? ' + (demo ? 'The sample record comes back when you load the sample show again.'
            : 'The record comes off this phone for good. ' + ((LS.get(RECQ, []) || []).some(x => String(x[0]) === String(m.id)) ? 'Its latest version has not reached the website yet, and will not.' : 'The website’s copy stays as it is.') + (S.rec && String(S.rec.id) === String(m.id) ? ' The show itself stays on Tables.' : '')) + '</p>' +
          '<div style="display:flex;gap:8px"><button class="btn" style="flex:1" data-a="modalno">Cancel</button><button class="btn danger" style="flex:1" data-a="rmrecgo">Yes, Remove It</button></div>'; })()
    : '<h2 class="h2">Start a new show?</h2><p class="note" style="margin:0">Are you sure you would like to continue? This clears every table on this phone and erases the links in scans.csv. A slab from this show can be scanned again at the next one.</p>' +
      (recStale() ? '<div class="warnbox" id="rec-stale">' + (S.rec ? 'This show has changed since you recorded it.' : 'This show is not recorded yet: once it is cleared it cannot be recorded.') + '</div>' +
        '<button class="btn green" data-a="newshowrec">Record Show and start new</button><button class="btn danger" data-a="newshowgo">Start new without recording</button><button class="btn" data-a="modalno">Cancel</button>'
      : '<div style="display:flex;gap:8px"><button class="btn" style="flex:1" data-a="modalno">Cancel</button><button class="btn danger" style="flex:1" data-a="newshowgo">Yes, start a new show</button></div>');
  box.dataset.kind = m.kind;
  box.innerHTML = '<div class="sheetwrap modalwrap" data-a="modalbg"><div class="sheet modal stack" role="dialog" aria-modal="true" style="gap:12px">' + body + '</div></div>';
  if (m.kind === 'recshow') { const i = $('recname'); if (i && document.activeElement !== i) setTimeout(() => { try { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } catch (e) {} }, 60); }
}
function renderSheet() {
  renderModal();
  const R = recOn();                                       // a slab of a recorded show: drawn with that show standing in (A RECORDED SHOW, OPENED)
  if (R) inRec(R.w, () => drawSheet(R.sl)); else drawSheet(openSl());
}
function drawSheet(sl) {
  const box = $('sheet');
  if (!sl) { box.innerHTML = ''; return; }
  const x = calc(sl), t = tableOf(sl.t) || {}, oldPic = $('cardpicw');
  const head = '<div class="grab"></div><div class="shead">' + badge(x) +
    '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px"><span style="font:600 18px \'Space Grotesk\',Inter,sans-serif">' + esc(x.name) + '</span>' +
    '<span class="rsub">' + esc(x.sub) + (x.gk ? ' · ' + esc(gkLabel(x.gk)) : '') + '</span><span class="rsub">' + (sl.virt ? 'Not on a Table Yet' : 'Table ' + (t.n || '?') + (t.vendor ? ' · ' + esc(t.vendor) : '') + (sl.cert ? ' · Read ' + hhmm(sl.at) + ' · ' + esc((sl.grader || x.grader || '').toUpperCase() + ' ' + sl.cert) : ' · Added by Name ' + hhmm(sl.at))) + '</span></div>' +
    '<button class="xbtn" data-a="close" aria-label="Close">' + ICON.x + '</button></div>';
  const body = sl.virt ? cardSheetHtml(sl, x) : UI.view === 'review' ? reviewHtml(sl, x) : UI.view === 'search' ? searchHtml(sl, x) : slabHtml(sl, x);
  const ob = $('sbody'), keep = ob && box.dataset.sl === sl.id + '|' + UI.view ? ob.scrollTop : 0;
  box.dataset.sl = sl.id + '|' + UI.view;
  // (opened while a table is recorded: the sheet covers the red strip, so it says itself that the recording goes on)
  const recLine = UI.rec && UI.recMini ? '<div id="sheet-rec" style="flex:none;display:flex;align-items:center;gap:8px;padding:6px 16px;background:#3A1518;color:var(--rdt);font:600 13px Inter,sans-serif"><span class="recdot" style="background:var(--rd);flex:none"></span><span>Still recording · <span class="rec-live">' + esc(recText()) + '</span></span></div>' : '';
  box.innerHTML = '<div class="sheetwrap" data-a="closebg"><div class="sheet" role="dialog" aria-label="Slab">' + head + recLine + '<div class="sbody" id="sbody">' + body + '</div></div></div>';
  const pic = $('cardpicw'); if (pic && oldPic && pic.dataset.u === oldPic.dataset.u) pic.replaceWith(oldPic);   // the same picture stays: a redraw does not load it again
  if (keep) { const nb = $('sbody'); if (nb) nb.scrollTop = keep; }
  kpisFit();
}
// THE GREEN BOX IS WHAT THE % IS MEASURED ON (g59; Brett: "by default cl value is selected but I have the option to choos cl price
// ... the chosen one cl value or cl price will turn green"): CL Value to start with; a tap on CL Price puts this slab's % under
// the CL price (calc: sl.basis), a tap on CL Value puts it back. With no Card Ladder value there is nothing to choose.
/* MOST YOU CAN PAY (g78, 2026-12-25; Brett: "Yes, you can add the most you can pay. Add it next to the you pay box. And the most you can
   pay will be whatever the shows tab says"): the vendor's price at which this slab's Total ROI is exactly Show's Min ROI (none on Show: 0,
   it breaks even), at Show's hold - what the slab brings in after the fee (x.net + all you put in, the same at any price) over
   1 + Min ROI, less the shipping; rounded down as money() writes it, so the price shown always clears. Red when You Pay is over it. */
function mostPay(x) {                                       // -> the vendor's price, or null: no odds, or nothing is left to pay
  if (x.net == null || x.pay == null) return null;
  const ship = numSet('ship'), m = (x.net + x.pay + ship) / (1 + minRoiOf()) - ship, u = m >= 100 ? 1 : 100;
  return m > 0 ? Math.floor(m * u + 1e-6) / u : null;
}
const selWord = x => x.mn === 1 ? 'Sale' : x.med ? 'Median' : 'Avg';                          // what the CL box is made of, in a word
const selMoved = x => !!(x.ix && x.sel === 'sales' && withSales(x.sl, x).L5 && x.L5.some(q => q.on && q.v !== q.p));   // the index has moved one of the sales it is made of
// THE CL BOX (g84; Brett: "the CL value box would change, and instead of saying CL value, it would say CL median past 3"): with more sales
// than the latest it is their average or median, with Card Ladder's own value - what the vendor sees - under it
function clBox(x) {
  if (x.sel !== 'sales') return ['CL Value', x.clv > 0 ? money(x.clv) : '-', x.clv > 0 ? (x.conf ? 'Confidence ' + x.conf + '/5' : 'Card Ladder’s Value') : 'No Card Ladder Value'];
  const one = x.mn === 1 && withSales(x.sl, x).L5 ? x.L5.find(q => q.on) : null;
  return [one && one.d ? 'Sale of ' + dayShort(one.d) : x.mn === 1 ? 'Last Sale' : 'CL ' + selWord(x) + ' of ' + x.mn, money(x.mid), (x.clv > 0 ? 'CL Value ' + money(x.clv) : 'No CL Value') + (selMoved(x) ? ' · Index On' : '')];
}
function kpisHtml(x) {
  const cl = clBox(x), pick = x.std != null && (x.onVal || x.sel === 'sales'), box = (k, lab, v, s) => { const on = x.std != null && (k === 'price' ? x.basis === 'price' : x.basis !== 'price'), inner = '<div class="label">' + lab + '</div><div class="v">' + v + '</div><div class="s">' + s + '</div>';
    return pick ? '<button class="kpi kpick' + (on ? ' on' : '') + '" data-a="basis" data-v="' + k + '" aria-pressed="' + on + '" aria-label="' + lab + ': measure the percent on it">' + inner + '</button>' : '<div class="kpi' + (on ? ' on' : '') + '">' + inner + '</div>'; };
  return box('price', 'CL Price', money(x.std), x.std == null ? 'No Card Ladder Price' : (x.down ? gkLabel(x.down) + ' ↓ (Its Own Line Is Thin) · ' : '') + (x.n || '?') + ' Sales, ' + capW(x.win || '30 days')) +
    box('value', cl[0], cl[1], cl[2]) +
    '<div class="kpi"><div class="label">You Pay</div><div class="v">' + money(x.pay) + '</div><div class="s">' + (x.std == null ? '' : Math.abs(x.db * 100).toFixed(1) + '% ' + (x.db < -5e-4 ? 'Over ' : 'Under ') + (x.basis === 'value' ? 'Value' : x.basis === 'sales' ? selWord(x) : 'Price')) + '</div></div>' + mostHtml(x);
}
function mostHtml(x) {
  const m = mostPay(x), R = minRoiOf(), over = m != null && x.pay > m + 0.005;
  return '<div class="kpi" id="sh-most"><div class="label">Most You Can Pay</div><div class="v' + (m == null ? '' : over ? ' kdn' : ' kup') + '">' + (m == null ? '-' : money(m)) + '</div><div class="s">' + (m == null ? 'No Prediction' : R > 0 ? 'For ' + String(Math.round(R * 1000) / 10) + '% Min ROI' : 'To Break Even') + '</div></div>';
}
/* THE VENDOR'S PRICE, EASIER TO READ (g53, 2026-12-24; Brett circled the figures and the line under the buttons: "Could we maybe
   make this part look a little better", then of the mock: "you may proceed with the full build"): one line a figure, named as on
   Show - Predicted Net Profit with its ROI, one Range that follows Show's Range box; Reset to My Ask beside your ask; and one
   coloured strip that says whether the slab is in your buys, with the reason in a few words (cutWord: one word list for a slab's
   strip and a card's). */
function resultHtml(x) {
  const h = S.settings.hold, part = v => '<span class="' + (v > 0 ? 'kup' : v < 0 ? 'kdn' : '') + '">' + signed(v) + '</span>', row = (k, v) => '<div class="sbfig one"><span>' + k + '</span><b>' + v + '</b></div>';
  return '<div class="sbfigs">' + row('You Pay', money(x.pay)) + row('Chance of Profit', x.chance == null ? '-' : pctS(x.chance)) +
    row('Predicted Net Profit', x.net == null ? '-' : part(x.net) + (x.roi == null ? '' : ' <span class="small muted">' + (x.roi >= 0 ? '+' : '−') + pctS(Math.abs(x.roi), 1) + '</span>')) +
    row('Range (' + Math.round(rngC() * 100) + '%)', x.netLo == null ? (x.net == null || h ? '-' : part(x.net)) : signed(x.netLo) === signed(x.netHi) ? part(x.netLo) : part(x.netLo) + ' to ' + part(x.netHi)) + '</div>' +
    '<span class="note one">' + (h ? h + '-Month Hold' : 'Sold Right Away') + ' · After eBay’s Fee and Shipping</span>';
}
const askHtml = x => '<span class="note one" style="flex:1">Your Ask Is ' + (+S.settings.under || 0).toFixed(1) + '%</span><button class="btn sm" data-a="resetask" id="sh-reset"' + (x.hasVendor ? '' : ' style="visibility:hidden" tabindex="-1"') + '>Reset to My Ask</button>';
function cutWord(k, x) {                                   // why it is not a buy, in a few words
  const s = S.settings, sales = v => (v || 0) + ' Sale' + (v === 1 ? '' : 's'), hand = kHand();
  switch (k) {
    case 'std': return 'No Card Ladder Price';
    case 'ship': return 'Nothing Left to Pay After Shipping';
    case 'beyond': return 'Its Era Is Beyond the History';
    case 'odds': return 'No Odds for This Grade';
    case 'chance': { const c = pctS(x.chance), b = Math.min(capOf(D && D.fc), s.bar / 100); return 'Chance ' + (c === pctS(b) ? pctS(x.chance, 1) : c) + ' (Min ' + s.bar + '%)'; }
    case 'sus': return 'Suspect Price (See Below)';
    case 'spike': return 'Red Spike';
    case 'few': return sales(x.sold) + ' Last Month (Min ' + s.minSales + ')';
    case 'few12': return sales(x.n12) + ' Last Year (Min ' + s.minSales12 + ')';
    case 'kind': return capW(cellWord(x.cell) || 'its kind') + ' Is Off in Kinds';
    case 'price': return Math.abs(x.dv * 100).toFixed(1) + '% ' + (x.dv < -5e-4 ? 'Over' : 'Under') + ' (Ask ' + (+s.under).toFixed(1) + '%)';
    case 'roi': return 'ROI ' + (x.roi == null ? '-' : sPct(x.roi)) + ' (Min ' + (Math.round(minRoiOf() * 1000) / 10) + '%)';
    case 'red': return 'The Market Is Red';
    case 'per': return 'Costs ' + money(x.pay) + ' (Max ' + money(plan(!!RW_ON).per) + ')';
    case 'left': return 'No Money Left for It';
  }
  return '';
}
function planCut(sl, x) {                                  // -> [colour, the word, why]
  const P = plan(!!RW_ON), no = k => ['no', RW_ON ? 'Not in To Buy' : 'Not in Your Buys', cutWord(k, x)];
  if (RW_ON && P.picks[sl.id]) return ['ok', sl.st === 'bought' ? 'In Bought and To Buy' : 'In To Buy', 'It Passed Your Plan'];
  if (RW_ON && sl.st === 'bought') return ['', 'In Bought', 'Your Plan Had Not Picked It'];
  if (sl.st === 'bought') return ['ok', 'Bought', 'Counted Against Your Capital'];
  if (sl.st === 'declined') return ['', 'No Deal', RW_ON ? 'Left Out of To Buy' : 'Left Out of Your Buys'];
  if (!sl.demo && sl.look === 'check') return ['no', 'Not in Your Buys', 'Confirm the Card First'];
  if (x.std == null) return no('std');
  if (P.picks[sl.id]) return ['ok', 'In Your Buys', ''];
  if (P.sus && P.sus[sl.id]) return no('sus');
  if (P.spk && P.spk[sl.id]) return no('spike');
  if (P.few[sl.id]) return no('few');
  if (P.few12 && P.few12[sl.id]) return no('few12');
  if (!x.inv && (x.flags || 0) & 256) return no('beyond');
  if (!x.inv && x.chance == null) return no('odds');
  if (P.offk && P.offk[sl.id]) return no(P.offk[sl.id] === 'kind' ? 'kind' : 'price');
  if (!P.hand && x.chance != null && x.chance < Math.min(capOf(D && D.fc), S.settings.bar / 100)) return no('chance');
  if (P.low && P.low[sl.id]) return no('roi');
  if (P.gated && !x.inv) return no('red');
  return no(x.pay > P.per ? 'per' : 'left');
}
const stripIn = v => (v[0] === 'ok' ? ICON.check : v[0] === 'no' ? ICON.warn : '') + '<span class="one"><b>' + esc(v[1]) + '</b>' + (v[2] ? ' · ' + esc(v[2]) : '') + '</span>';
const stripHtml = v => '<div class="pstrip ' + v[0] + '" id="sh-plan">' + stripIn(v) + '</div>';
// 14.1 = eBay's fee with the sales tax it is charged on (FEE; g87, Brett: "The 14 should be ... 14.1%")
function chipsHtml(x) {
  const cur = Math.round(x.db * 1000) / 10, s = S.settings;
  return [6, 8, 10, 12, 14.1].map(p => '<button class="chipbtn' + (Math.abs(cur - p) < 0.05 ? ' on' : '') + (Math.abs(s.under - p) < 0.05 ? ' mine' : '') + '" data-a="pct" data-v="' + p + '">' + p + '%</button>').join('');
}
/* LAST 5 SALES (g76, 2026-12-25; Brett: "that section will show the date of the most recent 5 sales and the price ... Then I can be left
   with the option to toggle one or more ... it will show me the CL value % under ... and the new total ROI ... I'm given the option to
   use that ROI for purchasing"; "maybe it could also show the name, because sometimes Card Ladder mistakenly puts a wrong grade";
   "I would like the name to fit in one line ... if need be, I can do like a zoom"; of the bargaining: "first recommend to the vendor
   the % on the basis of the most recent sale. They may reject when they see the 5 most recent sales ... I'll be given the
   opportunity to select multiple ... and then provide them with a more reasonable %").
   A row a sale: on or off, its day, its price, the grade its own name says (red: another grade, off from the start) and the start of
   the name; See the Full Names lays the five out sideways over the whole screen, See on Card Ladder opens the
   card's page there. On to start with: as many as Show's Recent Sales to
   Use (1: the latest one). SINCE g84 (Brett: "if I select more, then the CL value change in the cl value box") what is on here IS the CL box
   and what your % is under - no button to tap: Sales to Use 1 to 5 (the newest that many), a sale on or off by hand, Average or Median
   with the price of each, Adjust by Index (the sales then stand at what they are worth on the day of the read, the old price beside
   them). Under them how far the CL Value is off it, what you pay at your % under it and the Total ROI then (what the slab sells for stays
   the CL price: bargaining does not change that). Use Show's Default puts it all back.
   sl.soff / x.L5[].k: a sale switched by hand is kept by its day and price. */
const NAME_RX = /\b(PSA|CGC|BGS|BECKETT|SGC|TAG|ACE)\s*[-:]?\s*(?:GEM\s*(?:MINT|MT)\s*|MINT\s*|NM-?MT\s*|PRISTINE\s*|PERFECT\s*|GRADED\s*|GRADE\s*)?(10|[1-9](?:\.5)?)(?![\d.\/])/i;
const nameGrade = t => { const m = NAME_RX.exec(t || ''); return m ? (/^beckett$/i.test(m[1]) ? 'BGS' : m[1].toUpperCase()) + ' ' + m[2] : ''; };
const nameShort = t => String(t || '').replace(NAME_RX, ' ').replace(/^\s*(19|20)\d\d\s+/, '').replace(/pok[eé]mon( tcg| game| card)?/ig, ' ').replace(/[^\w\s#\/&'’.é-]/g, ' ').replace(/\s+/g, ' ').trim();   // the start of the name without what the page already says
const salePrice = p => p < 10000 ? cents(p) : money(p);
const dayBefore = (d, n) => { const t = Date.parse(d + 'T12:00:00Z'); return isFinite(t) ? new Date(t - n * 864e5).toISOString().slice(0, 10) : ''; };
const readDay = x => (x.card && x.card[11]) || '';
function last5(sl, x) {                                     // -> [{d day, p price, bad, k, on}] newest first, or null
  const L = x.row && x.row[13]; if (!L || !L.length) return null;
  const rd = readDay(x), off = sl.soff || {}, n = x.sn || recentN(), F = x.row[15] || null, out = [], seen = {}; let c = 0;
  for (let i = 0; i < L.length; i += 2) {
    const bad = L[i + 1] < 0, p = Math.abs(L[i + 1]), d = rd ? dayBefore(rd, L[i]) : '', k0 = (d || L[i]) + '|' + p, k = k0 + (seen[k0] ? '#' + seen[k0] : ''); seen[k0] = (seen[k0] || 0) + 1;
    const inP = !bad && L[i] < RECENT_DAYS && c < n; if (inP) c++;                                   // one of Show's Recent Sales to Use: on to start with
    out.push({d, p, bad, k, n: L[i], v: x.ix && F ? idxPrice(p, F[i / 2]) : p, dflt: inP, on: off[k] == null ? inP : !off[k]});   // v: the price it counts at (moved by the index, when that is on)
  }
  return out;
}
const withSales = (sl, x) => { if (x.L5 === undefined) { x.L5 = x.std != null && !x.inv ? last5(sl, x) : null; x.mid = x.L5 ? r2(midSales(x.L5.filter(q => q.on).map(q => q.v), x.med)) : null; } return x; };   // (only where they are shown or used: the Cards list prices thousands of slabs)
const SNAMES = {};                                          // the names, a file for every card id % 128: {file: {card: {grade: [[day, price, name]]}}} | 'wait' | 'err'
function saleNames(x) {                                     // -> [name or ''] for x.L5, or null while they are not here (asked for once)
  const cid = x.sl.cid, f = cid % 128, at = SNAMES[f];
  if (!at && KEY) {
    SNAMES[f] = 'wait';
    fetch('names/n' + f + '.bin', {cache: 'no-cache'}).then(async r => { SNAMES[f] = r.ok ? await decryptGz(new Uint8Array(await r.arrayBuffer()), KEY) : 'none'; }).catch(() => { SNAMES[f] = 'err'; setTimeout(() => { delete SNAMES[f]; }, 20000); }).then(() => {
      const b = $('sh-sales'), sl = b && (openSl() || UI.cardSl); if (sl && sl.cid === cid) b.outerHTML = salesCard(sl, calc(sl)); });
  }
  if (!at || typeof at === 'string') return null;
  const L = ((at[String(cid)] || {})[x.down || x.gk] || []).slice();
  return x.L5.map(q => { const i = L.findIndex(n => n[0] === q.d && Math.abs(n[1] - q.p) < 0.006); return i < 0 ? '' : L.splice(i, 1)[0][2]; });
}
const NO_BASIS = {basis: undefined, vp: null};
function salesFigs(sl, x) {                                 // the figures under the sales: at your % under what is picked above
  if (!x.L5.some(q => q.on)) return '<p class="note one" style="margin:0">Turn On at Least One Sale</p>';
  const y = calc(Object.assign({}, sl, sl.basis === 'price' ? NO_BASIS : {vp: null})), many = y.sel === 'sales', u = many && y.clv > 0 ? 1 - y.clv / y.mid : null;
  const kv = (k, v, id) => '<div class="kv one" id="' + id + '"><span class="k">' + k + '</span><span class="v">' + v + '</span></div>', c = y.roi == null ? '' : y.roi >= 0 ? 'kup' : 'kdn';
  return '<div>' + kv(!many ? 'CL Value' : y.mn === 1 ? 'Price of 1 Sale' : (y.med ? 'Median' : 'Average') + ' of ' + y.mn + ' Sales', '<b>' + (many ? money(y.mid) : y.clv > 0 ? money(y.clv) : '-') + '</b>', 'sl-mid') +
      (u == null ? '' : kv('CL Value', Math.abs(u) < 5e-4 ? 'The Same' : Math.abs(u * 100).toFixed(1) + '% ' + (u > 0 ? 'Under' : 'Over') + ' It', 'sl-val')) +
      kv('You Pay at ' + (y.db * 100).toFixed(1) + '% Under', money(y.pay), 'sl-pay') + kv('Total ROI', '<b class="' + c + '">' + sPct(y.roi) + '</b>', 'sl-roi') + '</div>';
}
// ONE LINK TO THE CARD'S CARD LADDER PAGE (g83, 2026-12-26; Brett: "not for each of the 5 sales, but rather the link that kind of brings
// up the page and it shows the 5 sales for that card"): the page this card's prices come from, the one the website's Review opens. No page
// on file, no link. The Vendor's Price stands above this section since then, on a slab's page and a card's.
const clPage = x => { const p = String((x.card && x.card[5]) || ''); return /^[a-z]+(-[a-z]+)?-\d+$/.test(p) ? 'https://app.cardladder.com/profiles/' + p : ''; };
function slBtns(x, N) {
  const u = clPage(x), b = (N && N.some(Boolean) ? '<button class="btn sm" data-a="salenames" id="sl-names">See the Full Names</button>' : '') +
    (u ? '<a class="btn sm" id="sl-cl" href="' + esc(u) + '" target="_blank" rel="noopener">See on Card Ladder</a>' : '');
  return b && '<div class="slbtns">' + b + '</div>';
}
const idxState = x => { const F = x.row && x.row[15]; return F && F.some(k => k > 0 && k !== 1e5) ? 'ok' : x.L5.some(q => q.n >= 15) ? 'none' : 'young'; };   // can the index move these sales: yes, no index known, all too new
const ownSales = sl => sl.st !== 'bought' && (sl.nr != null || sl.smed != null || sl.sidx != null || !!sl.soff || sl.basis === 'value' || sl.basis === 'sales');   // the slab has a choice of its own
function salesPick(sl, x) {                                 // Average | Median with the price of each, and the index: only when more than the CL Value is asked for
  const on = x.L5.filter(q => q.on), y = sl.basis === 'price' ? calc(Object.assign({}, sl, {basis: undefined})) : x; if (y.sel !== 'sales') return '';
  const V = on.map(q => q.v), st = idxState(x);
  return (on.length < 2 ? '' : '<div class="seg" id="sl-stat" role="group" aria-label="Average or median">' + [['Average', 0], ['Median', 1]].map(([w, m]) => '<button class="' + (+x.med === m ? 'on' : '') + '" data-a="salemed" data-v="' + m + '" aria-pressed="' + (+x.med === m) + '">' + w + ' <b>' + money(r2(midSales(V, m))) + '</b></button>').join('') + '</div>') +
    '<div class="spread" id="sl-ix"><span>Adjust by Index</span>' + (st === 'ok' ? '<button class="btn sm" style="min-width:64px" data-a="saleidx" aria-pressed="' + x.ix + '">' + (x.ix ? 'On' : 'Off') + '</button>' : '<span class="small muted one">' + (st === 'none' ? 'No Index on File' : 'All Under 15 Days Old') + '</span>') + '</div>';
}
// are the sales that are on the newest n that count? (the one of 1 .. 5 that is lit)
function salesIs(x, n) { let c = 0; return x.L5.every(q => { const w = !q.bad && q.n < RECENT_DAYS && c < n; if (w) c++; return q.on === w; }) && c === n; }
function salesCard(sl, x) {
  if (!withSales(sl, x).L5) return '';
  const N = saleNames(x), rd = readDay(x), yr = rd.slice(0, 4), G = gkLabel(x.down || x.gk), many = x.sel === 'sales';
  return '<div class="card stack sec sec-last" style="gap:10px" id="sh-sales"><div class="spread sechead"><span class="label">Last ' + x.L5.length + ' Sales</span>' + (rd ? '<span class="small muted one">As Of ' + dayShort(rd) + '</span>' : '') + '</div>' +
    '<div class="spread" id="sl-num"><span>Sales to Use</span><div class="seg" role="group" aria-label="How many of the newest sales">' + x.L5.map((q, i) => { const on = salesIs(x, i + 1); return '<button class="' + (on ? 'on' : '') + '" data-a="salen" data-v="' + (i + 1) + '" aria-pressed="' + on + '">' + (i + 1) + '</button>'; }).join('') + '</div></div>' +
    '<div class="slist">' + x.L5.map((q, i) => { const nm = N ? N[i] : '', g = nameGrade(nm), mv = many && q.v !== q.p, p = many ? q.v : q.p;   // (moved by the index only where it counts: with the CL Value, the sales stand as they sold)
      return '<button class="slrow' + (q.on ? ' on' : '') + (q.bad ? ' bad' : '') + '" data-a="saletog" data-i="' + i + '" role="switch" aria-checked="' + q.on + '" aria-label="' + esc(money(p) + ' on ' + dayShort(q.d, 1)) + '"><i class="slsw"></i><span class="sld">' + (q.d ? dayShort(q.d) + (q.d.slice(0, 4) !== yr ? ' ’' + q.d.slice(2, 4) : '') : '-') + '</span><b>' + salePrice(p) + '</b><span class="slg">' +
        (q.bad ? esc(g || 'Wrong Grade') : N ? esc(g || (nm ? 'No Grade' : '-')) : '') + '</span><span class="sln">' + esc(mv ? 'Was ' + (q.p < 1000 ? cents(q.p) : money(q.p)) : nm ? nameShort(nm) : N ? '' : SNAMES[sl.cid % 128] === 'wait' ? '…' : '') + '</span></button>'; }).join('') + '</div>' +
    (x.L5.some(q => q.bad) ? '<p class="note" style="margin:0">Red: its name says another grade, not ' + esc(G) + '. It starts off.</p>' : '') +
    slBtns(x, N) + salesPick(sl, x) + salesFigs(sl, x) + (ownSales(sl) ? '<button class="btn sm" data-a="salereset" id="sl-reset">Use Show’s Default</button>' : '') + '</div>';
}
// the five names in full, one line each: laid sideways over the whole screen on an upright phone, as the Trend chart's
function salesZoom() {
  const old = $('szoom'), sl = openSl() || (UI.card ? UI.cardSl : null); if (old) old.remove(); if (!sl) return;
  const x = withSales(sl, calc(sl)), N = x.L5 && saleNames(x); if (!N) return;
  const vw = innerWidth, vh = innerHeight, turn = vh > vw, el = document.createElement('div'), yr = readDay(x).slice(0, 4); el.id = 'szoom'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'The last sales with their full names');
  el.innerHTML = '<div class="szb"' + (turn ? ' style="width:' + vh + 'px;height:' + vw + 'px;transform:translate(' + vw + 'px,0) rotate(90deg)"' : '') + '><div class="szh"><b>' + esc(x.name) + ' · ' + esc(gkLabel(x.down || x.gk)) + '</b><button class="xbtn" aria-label="Close">' + ICON.x + '</button></div><div class="szt">' +
    x.L5.map((q, i) => '<span class="' + (q.bad ? 'bad' : '') + '">' + dayShort(q.d) + (q.d.slice(0, 4) !== yr ? ' ’' + q.d.slice(2, 4) : '') + '</span><b class="' + (q.bad ? 'bad' : '') + '">' + salePrice(q.p) + '</b><span class="szn' + (q.bad ? ' bad' : '') + '">' + esc(N[i] || 'No Name on File') + '</span>').join('') + '</div></div>';
  el.addEventListener('click', () => el.remove()); document.body.appendChild(el);
  const t = el.querySelector('.szt'); for (let f = 15; f >= 8 && t.scrollWidth > t.clientWidth + 1; f -= 0.5) t.style.fontSize = f + 'px';
}
/* DEEP DISCOUNT: CHECK THE SLAB (g88, 2026-12-26; card-data research E194, E195). Brett asked whether buying where the CL value sits well
   under the CL price calls for other fraud checks; of the answer (the price checks hold, the slab itself is what no sale can show): "Sure
   but we are buying below cl value or cl median 5 or cl mean 5. And selling with respect to cl price". So under You Pay, when the
   VENDOR'S price - one typed in (a price or a %), or the slab marked Agreed or Bought - is DEEP (35%) or more under the CL PRICE, what
   the slab is sold against, a box says so, with the four checks of Details > Detecting Fraud behind a button. Not at the app's own ask:
   under the CL value a third of all slabs would stand that deep before any vendor has said a word, and a fifth of what the rule buys. Where what the ask is under is itself that low (25%+ under the CL price), a line says how
   often the CL price then fell 20%+ within 2 months, by how many sales the ask rests on (DEEP_FELL: 1 in 7 for one sale, the CL value; 1 in
   4 for four or five - several low sales are a trend; 1 in 20 otherwise). A reminder: it changes no figure and keeps nothing out. Not on
   an invented sample, nor in a recorded show. The 35% is a judgement (the deepest fifth of what the rule bought under the CL value). */
const DEEP = 0.35, DEEP_FELL = [0, 7, 6, 5, 4, 4];
const deepOf = (sl, x) => !RW_ON && !x.inv && x.std > 0 && x.pay > 0 && (x.hasVendor || sl.st === 'agreed' || sl.st === 'bought') ? 1 - x.pay / x.std : 0;
function deepHtml(sl, x) {
  const d = deepOf(sl, x); if (!(d >= DEEP - 1e-9)) return '';
  const n = x.basis === 'sales' ? Math.max(1, Math.min(5, x.mn || 1)) : 1, low = x.basis !== 'price' && x.base > 0 && x.base <= x.std * 0.75;
  const on = x.basis === 'sales' && n > 1 ? 'The ' + (x.med ? 'median' : 'average') + ' of ' + n + ' sales is low too' : x.basis === 'sales' ? 'The sale you picked is low too' : 'CL Value is low too, on one sale';
  return '<div class="warnbox deep"><b class="one">Deep Discount · Check the Slab</b>' +
    '<p>You pay ' + Math.round(d * 100) + '% under CL Price. Few vendors sell this low, so make sure the slab is real.</p>' +
    (low ? '<p>' + on + '. ' + (n > 1 ? 'Several low sales are a trend' : 'One low sale is mostly luck') + ': CL Price fell 20%+ in 1 of ' + DEEP_FELL[n] + ' past cases like this.</p>' : '') +
    '<button class="btn sm" data-a="deephow" id="sh-deep-how" aria-expanded="' + !!UI.deepHow + '">' + (UI.deepHow ? 'Hide the Checks' : 'How to Check the Slab') + '</button>' +
    '<div class="sellexp" id="sh-deep-exp"' + (UI.deepHow ? '' : ' hidden') + '>' +
      ['<b>Photo:</b> compare the grader’s photo of this cert with the card. Centering, corners and marks belong to one card only.' + (sl.cert ? ' Tap Cert Number under Specifications.' : ''),
       '<b>Edges:</b> cloudy or cracked edges can mean the case was opened.', '<b>Flex:</b> a sealed case is stiff. One that bends may have been glued shut.',
       '<b>Light:</b> hold the label up to a light. You should see the print on the other side.', 'More under Details on Show: Detecting Fraud.'].map(t => '<p>' + t + '</p>').join('') + '</div></div>';
}
// what the vendor asks (a % under or a price) and what comes of it: on a slab's sheet, and as a what-if on a card's (g42)
function priceCard(sl, x, foot) {
  const mode = sl.mode || 'pct', cur = Math.round(x.db * 1000) / 10, on = x.basis === 'value' ? 'CL Value' : x.basis === 'sales' ? (x.mn === 1 ? 'the Sale' : (x.med ? 'Median' : 'Average') + ' of ' + x.mn) : 'CL Price';
  return x.std == null ? '' : '<div class="card stack sec sec-price" style="gap:12px"><div class="spread sechead"><span class="label">The Vendor’s Price</span><div class="seg" style="width:150px" role="group" aria-label="Price as">' +
      '<button class="' + (mode === 'pct' ? 'on' : '') + '" data-a="mode" data-v="pct">% Under</button><button class="' + (mode === 'usd' ? 'on' : '') + '" data-a="mode" data-v="usd">$ Price</button></div></div>' +
      (mode === 'pct' ? '<div class="stepper"><button class="stepbtn" data-a="pctstep" data-d="-0.5" aria-label="Half a percent less">−</button><div class="stepval"><div class="pctwrap"><input class="pctin" type="text" inputmode="decimal" value="' + cur.toFixed(1) + '" data-in="pct" data-ch="pct" aria-label="Percent under the ' + on + '"><span class="pctsign">%</span></div><div class="small muted one" id="sh-on">Under ' + on + '<span class="tapw"> · Tap to Type</span></div></div><button class="stepbtn" data-a="pctstep" data-d="0.5" aria-label="Half a percent more">+</button></div>' +
        '<div class="chips" id="sh-chips">' + chipsHtml(x) + '</div>'
        : '<label class="field"><span class="small muted">What the Vendor Will Take</span><input class="input" style="height:56px;font:700 26px \'Space Grotesk\',Inter,sans-serif" type="text" inputmode="decimal" placeholder="' + esc(money(x.base * (1 - S.settings.under / 100) - numSet('ship'))) + '" value="' + esc(sl.vpTxt != null ? sl.vpTxt : sl.vp != null ? sl.vp : '') + '" data-in="usd"></label>') +
      (RW_ON ? '' : '<div class="spread" id="sh-ask" style="align-items:center;margin:-4px 0">' + askHtml(x) + '</div>') +
      '<div class="stack" style="gap:6px" id="sh-result">' + resultHtml(x) + '</div><div id="sh-deep">' + deepHtml(sl, x) + '</div>' + foot + '</div>';
}
// THE CERT NUMBER, FIRST IN SPECIFICATIONS (g64, 2026-12-24; Brett: "we should add the cert number to the specifications"): a tap
// opens the grader's own page of it. None for a slab added by name or a card's page; a sample slab's is made up, so it has no link.
const certRow = sl => !sl.cert ? '' : '<div class="kv one" id="sh-cert"><span class="k">Cert Number</span><span class="v">' + esc(String(sl.grader || '').toUpperCase()) + ' ' +
  (sl.demo ? esc(sl.cert) : '<a href="' + esc(scanLink(sl.grader, sl.cert)) + '" target="_blank" rel="noopener">' + esc(sl.cert) + '</a>') + '</span></div>';
function pricesCard(sl, x) {
  const gap = x.clv && x.std ? x.clv / x.std - 1 : 0;
  return '<div class="card sec sec-spec"><div class="sechead"><span class="label">Specifications</span></div>' + certRow(sl) +
    '<div class="kv one"><span class="k">Card Ladder Price</span><span class="v">' + money(x.std) + (x.std != null ? ' <span class="muted small">(' + (x.n || '?') + ' Sales, ' + esc(capW(x.win || '30 days')) + ')</span>' : '') + '</span></div>' +
    '<div class="kv one"><span class="k">Card Ladder Value</span><span class="v">' + money(x.clv) + (x.conf ? ' (Confidence ' + x.conf + '/5)' : '') + (Math.abs(gap) >= 0.25 ? '<span class="flag">≠ CLV</span>' : '') + '</span></div>' +
    (x.std != null && x.go != null ? '<div class="kv one"><span class="k">Expected to Sell For</span><span class="v">' + money(x.go) + (x.go0 != null && x.go < x.go0 - 0.005 ? ' <span class="muted small">(After Spike Check)</span>' : goCut(x) ? '' : ' <span class="muted small">(CL Price)</span>') + '</span></div>' : '') +
    '<div class="kv one"><span class="k">PriceCharting (Reference)</span><span class="v">' + money(x.pc) + '</span></div>' +
    '<div class="kv one"><span class="k">Sold Last Month</span><span class="v">CL ' + (x.sold == null ? '-' : x.sold) + ' · PC ' + (x.soldPC == null ? '-' : x.soldPC) + '</span></div>' +
    (x.n12 != null ? '<div class="kv one"><span class="k">Card Ladder Sales a Year</span><span class="v">' + x.n12 + '</span></div>' : '') + lineRows(sl, x) + spRow(x) + '</div>';
}
// THE LINE, IN SPECIFICATIONS (g51, 2026-12-23; Brett: "We can remove the line part of each pokemon card and just show the line name
// in specifications. Along with line chance and roi"): the kind's own chance and ROI at Show's % under and hold - the Kinds
// pop-up's figures. The slab's own, at the vendor's price, are in the card above. A warning about the line is a small tag.
// (g53, Brett: "People don't know what line means. Do you mean kind": the rows say Kind, the tags say what the price did)
const LINE_TAGS = [[256, 'Beyond History'], [1, 'Price Jumped'], [2, 'Price Still Falling'], [4, 'Its Group Ran Up'], [32, 'Too Few Sales']];
// Kind ROI = a typical slab of the kind bought at this slab's % (as if it sold for what the % is measured on). CL Price vs Value and Total
// ROI stood here from g59 to g84; since g85 they are in ROI Step by Step (stepsCard).
function lineRows(sl, x) {
  const kv = (k, v, id) => '<div class="kv one"' + (id ? ' id="' + id + '"' : '') + '><span class="k">' + k + '</span><span class="v">' + v + '</span></div>', s = S.settings, d = x.db != null && x.std != null ? x.db : (+s.under || 0) / 100;
  const roiS = v => v == null ? '-' : '<span style="color:var(--' + (v >= 0 ? 'grt' : 'rdt') + ')">' + (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(1) + '%</span>';
  let word, tags = '', q = {chance: null, roi: null};
  if (x.inv) { const o = demoOdds(POOL[sl.c], s.hold); word = POOL[sl.c].kind; q = {chance: o.chance(d), roi: d < 1 ? ((1 + o.mu) * (1 - FEE) - (1 - d)) / (1 - d) : null}; }
  else if (x.cell == null) word = 'Not Read';
  else {
    const fc = D && D.fc, f = x.flags || 0; word = capW(cellWord(x.cell) || '-');
    tags = (((f & 3) === 3 ? [[3, 'Jumped, Now Falling']] : []).concat(LINE_TAGS.filter(t => f & t[0] && !((f & 3) === 3 && t[0] < 3) && !(t[0] === 4 && /market ran/.test(cellWord(x.cell)))))).map(t => ' <span class="flag">' + t[1] + '</span>').join('');
    if (fc && fc.tables && !(f & 256)) q = kindFig(fc, tabFor(fc, s.hold, x.cell), d);   // 256: beyond the history - no odds
  }
  return '<div class="kv one" id="sh-line"><span class="k">Kind</span><span class="v">' + esc(word) + tags + '</span></div>' + kv('Kind’s Chance of Profit', q.chance == null ? '-' : pctS(q.chance)) +
    kv('Kind ROI', roiS(q.roi) + (q.roi == null ? '' : ' <span class="muted small">(At ' + pctW(d) + (d < -5e-4 ? ' Over' : ' Under') + ')</span>'), 'sh-kroi');
}
/* ROI STEP BY STEP (g85, 2026-12-26). Brett: "set it up in a way where we could see it step by step ... the percents as well as the numbers",
   then, over three mocks: "start with card ladder price ... the plus or minus is relative to card ladder price", "show how the 13.84
   figure was derived", "That's perfect. Please integrate". A section of its own under Last 5 Sales, on a slab's page, a card's and a
   recorded slab's. Three parts, every % a share of the CL PRICE:
     What You Get Back   the CL price; Correction (a quarter of the way to what the CL box shows) and Warning Cut (the price check) =
                         x.go; Kind's Price Move (the kind's middle outcome over the hold); eBay's fee, its fee on the buyer's tax,
                         the shipping
     What You Pay        the CL price; how far the CL box stands under it (the pick's own name: CL Value, Avg of 3, Median of 5); your %
                         under that with the shipping held back = what the vendor gets. A minus is good here: green
     Your Profit         the one less the other = x.net, and Total ROI = that on the price plus the shipping
   A step that changes nothing is left out (no warning, no hold, the pick over the CL price, a % measured on the CL price). The dollars are the
   differences of running totals rounded to the cent (from $10,000 to the dollar), so they add up on the screen; the tax step takes the odd cent. */
const pctW = v => String(Math.round(Math.abs(v) * 1000) / 10) + '%';                                // 10% / 12.5%
function stepsCard(sl, x) {
  if (x.std == null || x.pay == null) return '';
  const box = t => '<div class="card stack sec sec-steps" style="gap:0" id="sh-steps"><div class="sechead"><span class="label">ROI Step by Step</span></div>' + t + '</div>';
  if (x.net == null || !(x.pay > 0)) return box('<p class="note" style="margin:10px 0 0">' + (x.net == null ? 'No Prediction for This Slab' : 'Shipping Costs More Than Your Offer') + ', So There Is No ROI to Show.</p>');
  const ship = numSet('ship'), h = S.settings.hold, P = x.std, sale = (x.net + x.pay + ship) / (1 - FEE), big = Math.max(P, sale, x.base, x.pay) >= 1e4, u = big ? 1 : 100, R = v => Math.round(v * u) / u;
  const tight = P >= 1e4 || P >= 1000 && innerWidth < 360, pc = v => pctS(v, v >= 0.9995 ? 0 : 1), f = v => '$' + Math.abs(v).toLocaleString('en-US', big ? {maximumFractionDigits: 0} : {minimumFractionDigits: 2, maximumFractionDigits: 2}), sg = v => (v < 0 ? '−' : '+') + f(v), w = v => money(Math.round(v));
  const vs = x.tw > 0 ? x.tw / P : 1, q = vs < 1 ? P * Math.pow(vs, goWay(vs, x.mark)) : P, off = goOff(x.mark), pay = R(x.pay), back = R(pay + R(x.net)), nl = x.pk && x.pk[1].some(c => c[0] === 'nl');
  const pick = x.sel !== 'sales' ? 'CL Value' : x.mn === 1 ? 'Your Sale' : askWord(x.mn, x.med), under = x.base - x.pay - ship; let n = 0, at = R(P);
  // one step: its name, what it is, the total after it; none when nothing moves. good: less is better (what you pay)
  const step = (t, s, to, good) => { const d = R(to) - at; at = R(to); if (Math.abs(d) < 0.5 / u) return ''; n++;
    return '<div class="stp"><i>' + n + '</i><span><b class="one">' + t + '</b><small class="one">' + s + '</small></span><span class="d">' + sg(d) + '</span><span class="p ' + (d < 0 === !!good ? 'kup' : 'kdn') + '">' + (d < 0 ? '−' : '+') + pc(Math.abs(d) / P) + '</span></div>'; };
  const top = () => { at = R(P); return '<div class="stp w"><span><b>Card Ladder Price</b></span><span class="d">' + f(at) + '</span><span class="p muted">100%</span></div>'; };
  const row = (t, v, c) => '<div class="stp w ' + c + '"><span><b>' + t + '</b></span><span class="d">' + v + '</span></div>', part = (t, b) => '<h3>' + t + '</h3><div class="stbox">' + b + '</div>';
  const net = back - pay, out = pay + ship, fee = sale * 0.1325;
  return box(part('What You Get Back', top() + step('Correction', pctW(goWay(vs, x.mark)) + ' Toward ' + w(x.tw), q) + step('Warning Cut', pctW(off) + ', ' + (x.mark === 'hi' ? 'A Few High Sales' : nl ? 'Latest Sales Low' : 'Recent Sales Low'), q * (1 - off)) +
      (x.spl && x.go < x.go0 - 0.005 ? step('Spike Check (' + (x.spl === 2 ? 'Red' : 'Amber') + ')', spStep(x, spFacts(x)), x.go) : '') +
      step('Kind’s Price Move', w(x.go) + ' to ' + w(sale) + (h && !tight ? ' in ' + h + ' Mo' : ''), sale) + step('eBay Fee', '13.25% of ' + w(sale), sale - fee) + step('Fee on State Tax', '13.25% of a 6.5% Tax', back + ship) + step('Shipping', 'Mailing It to Your Buyer', back) + row('You Get Back', (back < 0 ? '−' : '') + f(back), 'eq')) +
    part('What You Pay', top() + step((x.basis === 'price' ? '' : pick) + ' Is ' + (x.base < P ? 'Lower' : 'Higher'), w(P) + ' to ' + w(x.base), x.base, 1) +
      step('Your ' + pctW(x.db) + (x.db < -5e-4 ? ' Over' : ' Under'), Math.abs(under) < 0.005 ? (ship ? cents(ship) + ' Shipping' : '') : !ship ? f(under) + (under < 0 ? ' Over ' : ' Under ') + w(x.base) : tight || under <= -1000 ? (under < 0 ? 'Less ' : 'Plus ') + cents(ship) + ' Shipping' : (under < 0 ? '+' : '') + f(under) + (under < 0 ? ' − ' : ' + ') + cents(ship) + ' Shipping', pay, 1) + row('You Pay the Vendor', f(pay), 'eq')) +
    part('Your Profit', row('You Get Back', (back < 0 ? '−' : '') + f(back), 'c') + row('You Pay the Vendor', '−' + f(pay), 'c') + row('Profit', '<span class="' + (net < 0 ? 'kdn' : 'kup') + '">' + sg(net) + '</span>', 'eq')) +
    '<div class="sttot' + (net < 0 ? ' neg' : '') + '" id="st-total"><span><b>Total ROI</b><small>' + (net < 0 ? '−' : '') + f(net) + ' ÷ ' + f(out) + ' You Put In</small></span><strong class="' + (net < 0 ? 'kdn' : 'kup') + '">' + sPct(x.roi) + '</strong></div>');
}
// a recorded show's slab (g49): the same sheet, with what the record says of it on top. Left out: the eBay check (it asks about
// today) and finding another card or taking the slab off (the record's data holds the show's own cards only)
function recSlabHtml(sl, x) {
  const status = [['asked', 'Asked'], ['declined', 'No Deal'], ['agreed', 'Agreed'], ['bought', 'Bought']].map(q => '<button class="' + (sl.st === q[0] ? 's-' + q[0] : '') + '" data-a="st" data-v="' + q[0] + '">' + q[1] + '</button>').join('');
  return picHtml(sl, x) + '<div class="card stack" style="gap:8px" id="sh-rec">' + recBoxHtml(sl, x) + '</div>' + rtBarHtml(sl, x) + '<div class="kpis" id="sh-kpis">' + kpisHtml(x) + '</div>' +
    priceCard(sl, x, '<div class="status" role="group" aria-label="Status">' + status + '</div>' + stripHtml(planCut(sl, x))) +
    stepsCard(sl, x) + pricesCard(sl, x) + sellCard(sl, x) + pkCard(sl, x) + spCard(sl, x) + csCard(sl, x);
}
function recBoxHtml(sl, x) {                               // Predicted (as of the show) and So far (today) for this one slab
  const w = RW_ON, ship = numSet('ship'), it = recItem(x), n = x.std == null ? null : outRec(() => itemNow({ship, demo: w.demo}, it)), d = new Date(w.demo ? w.rec.t : w.rec.id), up = v => v > 0 ? 'kup' : 'kdn';
  return '<div class="spread"><span class="label">' + esc(w.rec.name) + '</span><span class="small muted">' + MONS[d.getMonth()] + ' ' + d.getDate() + '</span></div>' +
    '<div class="recbig"><div><span>Predicted</span><b>' + sPct(x.roi) + '</b> <i>' + signed(x.net) + '</i></div><div><span>So Far</span>' + (n ? '<b class="' + up(n.net) + '">' + sPct(n.net / n.out) + '</b> <i>' + signed(n.net) + '</i>' : '<b>-</b>') + '</div></div>' +
    '<span class="small muted">The prices below are from the day of the show. A price or status you change here is saved to this record' + (w.demo ? ' (a sample, on this phone only).' : ', here and on the website.') + '</span>';
}
function slabHtml(sl, x) {
  if (RW_ON) return recSlabHtml(sl, x);
  let idbox = '';
  if (!sl.demo && sl.look !== 'ok') {
    if (sl.look === 'queued' || sl.look === 'looking') idbox = '<div class="note">Waiting for its cert page to be read…</div>';
    else if (sl.look === 'check') idbox = '<div class="warnbox">' + (sl.how === 'spec' ? 'PSA’s spec fits ' + (sl.cands || []).length + ' catalog cards; this is the first.' : 'Best guess from PSA’s label (card number and name) - not a spec match.') + ' Confirm it below, or find the right one.</div>';
    else idbox = '<div class="warnbox">' + esc(WHY[sl.lookWhy] || 'Not identified yet.') + '</div><button class="btn primary" data-a="search">Find the Card</button>';
  }
  const status = [['asked', 'Asked'], ['declined', 'No Deal'], ['agreed', 'Agreed'], ['bought', 'Bought']].map(q => '<button class="' + (sl.st === q[0] ? 's-' + q[0] : '') + '" data-a="st" data-v="' + q[0] + '">' + q[1] + '</button>').join('');
  if (!sl.demo && sl.look === 'ok' && (sl.alt || []).length)   // the name leaves a choice between listings (the tap, g36)
    idbox += '<div class="note" style="display:flex;gap:10px;align-items:center"><span style="flex:1">' + (sl.sh
      ? 'One of ' + (sl.alt.length + 1) + ' listings on the same Card Ladder page: the Card Ladder price is the same whichever it is.'
      : sl.nu === 3 ? 'You chose this listing. The slab’s name and the grader’s own card number point to different listings.'
      : 'You chose this listing; the grader’s name fits ' + (sl.alt.length + 1) + '.') + '</span><button class="btn sm" data-a="npick" data-id="' + esc(sl.id) + '">Choose</button></div>';
  if (!sl.demo && sl.look === 'ok' && (sl.nu === 1 || sl.nu === 2) && (sl.how === 'read' || sl.how === 'pick')) {   // the grader's own card number (g38)
    const G = String(sl.grader || '').toUpperCase();
    idbox += '<div class="small muted" id="sh-nu" style="margin:-2px 2px 0">' + (sl.nu === 1 ? '✓ The name and ' + esc(G) + '’s own card number both point to this card.'
      : '✓ Matched by ' + esc(G) + '’s own card number for this card.') + '</div>';
  }
  return picHtml(sl, x) + idbox + rtBarHtml(sl, x) + '<div class="kpis" id="sh-kpis">' + kpisHtml(x) + '</div>' + ebBox(sl) +
    priceCard(sl, x, '<div class="status" role="group" aria-label="Status">' + status + '</div>' +
      stripHtml(planCut(sl, x))) + salesCard(sl, x) + stepsCard(sl, x) +
    pricesCard(sl, x) + sellCard(sl, x) +
    (!sl.demo && identified(sl) ? nativeReviewHtml(sl, x) : '') +   // (Review itself is at the top of the sheet, beside Trend: rtBarHtml)
    pkCard(sl, x) + spCard(sl, x) + csCard(sl, x) +
    sheetFoot(sl);
}
// WILL IT SELL? A BUYER WITHIN A WEEK, WITHIN A MONTH (g45, 2026-12-22; Brett: "what I'm really looking for ... is like a sale
// within a week", then of the mock: "we could do within a week and then also within a month ... add that to the mobile app").
// A card of its own under Prices, in place of the two rows "Buyer within N mo" and "eBay copies at or under" (2026-12-19):
//   - of past months of lines like this one - the same Card Ladder sales in the month and in the 12 months to it - how often
//     buyer k + 1 paid the line's price or more within 7 days and within 30 days of the month's end, and the middle wait for
//     that buyer (the card data's fc.wk - graded_forecast.week_table: 2022 on, the buyers in the 60 days after each month);
//   - k = the copies listed on eBay at or under the slab's Card Ladder price at the collector's last sweep (row 12: [at or
//     under, up to 1.3x, the cheapest]); none when the cheapest of them is above what the slab is expected to sell for; a
//     slab the sweep does not follow (under $100, or titles it cannot tell apart) is figured as if none were listed;
//   - Quick = a buyer within a week in 70% of cases or more, Fair = 40-69%, Slow = under 40%.
// A cell with under wk.min_n cases is not read: the nearest year-bucket of the same month's sales, the lower one first.
const WK_LM = [0, 1, 3, 4, 5, 6, 10, 20, 50], WK_YR = [0, 12, 24, 48, 96];
const WK_LM_WORD = ['no', '1-2', '3', '4', '5', '6-9', '10-19', '20-49', '50 or more'], WK_YR_WORD = ['under 12', '12-23', '24-47', '48-95', '96 or more'];
const stBucket = (v, e) => { let i = 0; for (let k = 0; k < e.length; k++) if ((v || 0) >= e[k]) i = k; return i; };
function wkCell(fc, lm, yr) {                              // -> [cell, the year bucket read (-1: every year together), the month bucket] or null
  const wk = fc && fc.wk; if (!wk || !wk.cells || lm == null) return null;
  const Y = wk.yr || WK_YR, i = stBucket(lm, wk.lm || WK_LM), min = wk.min_n || 30, ok = c => c && c[0] >= min && c[1] && c[2] && c[3];
  if (yr != null) { const y = stBucket(yr, Y);
    for (let d = 0; d < Y.length; d++) for (const q of d ? [y - d, y + d] : [y]) if (q >= 0 && q < Y.length && ok(wk.cells[i + '|' + q])) return [wk.cells[i + '|' + q], q, i]; }
  return ok(wk.cells[i + '|*']) ? [wk.cells[i + '|*'], -1, i] : null;
}
function wkAhead(x) {                                      // the copies on eBay ahead of yours -> {k, known, at (the price they are counted against), cheap}
  const a = x.row && x.row[12]; if (!a) return {k: 0, known: false, at: x.std, cheap: null};
  if (a[0] > 0 && goCut(x) && a[2] != null && a[2] > x.go) return {k: 0, known: true, at: x.go, cheap: a[2], over: 1};
  return {k: a[0] || 0, known: true, at: x.std, cheap: a[2] != null ? a[2] : null, near: a[1]};
}
function wkOf(sl, x) {                                     // -> {w, m (0..1), days, n, ...} or null
  if (x.inv || x.std == null) return null;
  const c = wkCell(D && D.fc, x.sold, x.n12); if (!c) return null;
  const ah = wkAhead(x), ki = Math.min(3, ah.k), after = (D.fc.wk.after || 60);
  return {w: c[0][1][ki] / 1000, m: c[0][2][ki] / 1000, days: c[0][3][ki], late: c[0][3][ki] > after, after, n: c[0][0], yb: c[1], lb: c[2], ah, ki};
}
const wkTag = w => w >= 0.7 ? ['Quick', 't-agreed'] : w >= 0.4 ? ['Fair', 't-asked'] : ['Slow', 't-declined'];
function wkAheadLine(x, ah) {
  const at = money(ah.at), n = ['', '2nd', '3rd', '4th'];
  if (!ah.known) return 'eBay copies are not tracked for this slab' + (x.std < 100 ? ' (it is under $100)' : '') + ', so this assumes none is listed at or under its price.';
  if (ah.over) return 'The cheapest copy on eBay is ' + money(ah.cheap) + ', above the ' + at + ' yours is expected to sell for, so the next buyer at that price would be yours.';
  if (!ah.k) return 'No copy on eBay is at or under ' + at + ', so the next buyer at that price would be yours. Each cheaper copy would put you one buyer further back.';
  return (ah.k === 1 ? '1 copy on eBay is' : ah.k + ' copies on eBay are') + ' at or under ' + at + (ah.cheap != null ? ', the cheapest at ' + money(ah.cheap) : '') + '. ' +
    (ah.k >= 3 ? 'They likely go first, so yours waits for the 4th buyer or later: read these as the best case.' : (ah.k === 1 ? 'It likely goes' : 'They likely go') + ' first, so yours waits for the ' + n[ah.k] + ' buyer.');
}
/* THE CARD, ROW BY ROW (g53, 2026-12-24; Brett: "the will it sell descriptions.. maybe we can make that look better and more
   intuitive ... how are those percenta even calculated", then of the mock: "Makes sense looks good"): the two chances, one fact a
   row, and a button that opens how they were worked out in plain words (sellHow) */
function sellHow(x, f) {
  const far = x.n12 != null && f.yb >= 0 && f.yb !== stBucket(x.n12, (D.fc.wk.yr || WK_YR)), n = (v, w) => v + ' ' + w + (v === 1 ? '' : 's'), to = s => s.replace(/^(\d+)-(\d+)$/, '$1 to $2');
  return ['This card at this grade had ' + n(x.sold || 0, 'sale') + ' last month' + (x.n12 != null ? ' and ' + x.n12 + ' in the last year' : '') + '.',
    'Since 2022 there were ' + f.n.toLocaleString('en-US') + ' times a card at one grade had sold about that often: ' + to(WK_LM_WORD[f.lb]) + ' sales in the month' + (f.yb >= 0 ? ', ' + to(WK_YR_WORD[f.yb]) + ' in the year' + (far ? ' (the nearest group with enough cases)' : '') : '') + '.',
    'In ' + pctS(f.w) + ' of those, ' + ['a', 'a 2nd', 'a 3rd', 'a 4th'][f.ki] + ' buyer paid the going price or more within a week. In ' + pctS(f.m) + ', within a month. ' + (f.late ? 'In more than half of them it took over ' + f.after + ' days.' : 'The middle wait was ' + n(f.days, 'day') + '.'),
    wkAheadLine(x, f.ah),
    'It counts a buyer for any copy, so read it as the best case for your own slab.'].map(t => '<p>' + esc(t) + '</p>').join('');
}
function sellCard(sl, x) {
  if (x.inv || x.std == null) return '';
  const f = wkOf(sl, x), fc = D && D.fc;
  if (!f) return '<div class="card stack sec sec-sell" style="gap:10px" id="sh-sell"><div class="sechead"><span class="label">Will It Sell?</span></div><span class="small muted">' +
    (fc && !fc.wk ? 'The week and month figures come with the next update of the card data on this phone.' : 'Not enough past cases like this one to say.') + '</span></div>';
  const tag = wkTag(f.w), tile = (id, k, v) => '<div class="kpi"><div class="label one">' + k + '</div><div class="v" id="' + id + '">' + pctS(v) + '</div><div class="wbar"><i style="width:' + Math.round(v * 100) + '%"></i></div></div>';
  const ah = f.ah, kv = (k, v, sub, id) => '<div class="kv one"' + (id ? ' id="' + id + '"' : '') + '><span class="k">' + k + '</span><span class="v">' + v + (sub ? ' <span class="small muted">· ' + sub + '</span>' : '') + '</span></div>';
  const above = ah.known && x.row[12][1] != null ? Math.max(0, x.row[12][1] - ah.k) : null;       // (the sweep's second count holds the cheaper ones too)
  return '<div class="card stack sec sec-sell" style="gap:10px" id="sh-sell"><div class="spread sechead"><span class="label">Will It Sell?</span><span class="tag ' + tag[1] + '" id="sh-sell-tag">' + tag[0] + '</span></div>' +
    '<div class="kpis two">' + tile('sh-sell-w', 'Buyer Within a Week', f.w) + tile('sh-sell-m', 'Buyer Within a Month', f.m) + '</div>' +
    '<div>' + kv('Typical Wait', f.late ? 'Over ' + f.after + ' Days' : 'About ' + f.days + ' Day' + (f.days === 1 ? '' : 's') + (ah.k >= 3 ? ' or More' : ''), '', 'sh-sell-wait') +
      kv('Selling Price Used', money(ah.at), ah.over ? 'Expected Price' : 'CL Price') +
      (ah.known ? kv('Cheaper Copies on eBay', ah.k, ['You’re Next', 'You’re 2nd', 'You’re 3rd', 'You’re 4th or Later'][Math.min(3, ah.k)], 'sh-sell-why') + (above == null ? '' : kv('Copies Priced Just Above', above))
        : kv('Cheaper Copies on eBay', 'Not Tracked', x.std < 100 ? 'Under $100' : '', 'sh-sell-why')) +
      kv('Based On', f.n.toLocaleString('en-US') + ' Similar Cases', '', 'sh-sell-base') + '</div>' +
    '<button class="btn sm" data-a="sellhow" id="sh-sell-how" aria-expanded="' + !!UI.sellHow + '">' + (UI.sellHow ? 'Hide the Explanation' : 'How Is This Worked Out?') + '</button>' +
    '<div class="sellexp" id="sh-sell-exp"' + (UI.sellHow ? '' : ' hidden') + '>' + sellHow(x, f) + '</div></div>';
}
/* THE PRICE CHECK, A SECTION LIKE THE OTHERS (2026-12-24, g60; Brett, of a slab's page: "Whats the price section mean ... make
   this section look better and follow the design as the other sections"): its name on a tinted bar with a word for how serious it
   is, two figures, what it does to your buys, a small box of facts for each sign, and a button that opens what it means in plain
   words - the form of Will It Sell? The rules are the ones above (THE GOING PRICE); the signs: cl_sales.py PRICE CHECKS. */
const PK_STRONG = new Set(['nl', 'l2', 'an', 'ra', 'ak', 'cr']);                // one of these alone makes a suspect price (cl_sales.py STRONG_SIGNS)
function pkFacts(x) {                        // each sign -> [code, its name, [[label, value, small word]], what it means in plain words]
  const p = x.pk; if (!p) return [];
  const m = money, std = x.std, gl = i => { const k = D && D.gk ? D.gk[i] : null; return k ? gkLabel(k) : ''; };
  const rng = (a, b) => a === b ? m(a) : m(a) + ' to ' + m(b), pc = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '%', of = q => q[1] + ' of ' + q[2], ofThe = q => q[1] + ' of the ' + q[2];
  return p[1].map(q => { const c = q[0];
    return c === 'nl' ? [c, 'Newest Sales Are Lower', [['Two Newest Sales', m(q[1]) + ' · ' + m(q[2])], ['CL Price', m(std), '20%+ Above Them']],
        'The two newest sales (' + m(q[1]) + ' and ' + m(q[2]) + ') are well under the ' + m(std) + ' price. The price may already be on its way down.']
      : c === 'l2' || c === 'lb' ? [c, 'Sales Well Under the Price', [['Low Sales', of(q)], ['They Sold For', rng(q[3], q[4]), '30%+ Under']],
        ofThe(q) + ' sales behind the price (' + rng(q[3], q[4]) + ') are 30% or more under it. Buyers may be paying less than the price says.']
      : c === 'h2' ? [c, 'Two Prices at Once', [['High Sales', of(q)], ['They Sold For', rng(q[3], q[4]), '30%+ Above']],
        ofThe(q) + ' sales behind the price (' + rng(q[3], q[4]) + ') are 30% or more above it. A few high sales can be a seller buying their own card to lift the price.']
      : c === 'an' ? [c, 'Priced Above a Better Grade', [[gl(q[1]) ? gl(q[1]) + ' of This Card' : 'The Next Grade Up', m(q[2])], ['This Grade', m(std)]],
        (gl(q[1]) ? gl(q[1]) + ' of this card' : 'The next grade up') + ' is ' + m(q[2]) + ', and this lower grade is ' + m(std) + '. A lower grade should not cost more than a better one.']
      : c === 'ra' || c === 'rw' ? [c, c === 'ra' ? 'Rose Alone' : 'Rose More Than the Other Grades', [['This Grade, Past Year', pc(q[1])], ['The Card’s Other Grades', pc(q[2])]],
        'This grade moved ' + pc(q[1]) + ' on the past year while the card’s other grades moved ' + pc(q[2]) + '. A grade that rises on its own comes back down more often.']
      : c === 'fh' ? [c, 'One Sale Far Above the Rest', [['Highest Sale', m(q[1])], ['CL Price', m(std)]], 'One sale (' + m(q[1]) + ') is far above the others and may be pulling the price up.']
      : c === 'fl' ? [c, 'One Sale Far Below the Rest', [['Lowest Sale', m(q[1])], ['CL Price', m(std)]], 'One sale (' + m(q[1]) + ') is far below the others.']
      : c === 'rl' || c === 'cr' ? [c, c === 'rl' ? 'Same Slab Sold Again for Less' : 'Same Cert Sold Again for Less',
        [['First Sale', m(q[1]), dayShort(q[3])], [c === 'rl' ? 'Same Slab Again' : 'Same Cert Again', m(q[2]), dayShort(q[4])]].concat(c === 'rl' ? [['First Sale in the Price?', 'No', 'Left Out']] : []),
        'A copy of this card at this grade sold for ' + m(q[1]) + (q[3] ? ' on ' + dayShort(q[3]) : '') + '. The same slab sold again' + (q[4] ? ' on ' + dayShort(q[4]) : '') + ' for ' + m(q[2]) + '. That usually means the first sale did not go through, or was not a real sale.' +
          (c === 'rl' ? ' The first sale is left out, so it does not lift the ' + m(std) + ' price' + (q[5] > 1 ? ' (' + (q[5] - 1) + ' more like it ' + (q[5] > 2 ? 'are' : 'is') + ' left out too)' : '') + '.' : '') + ' It is a copy that sold online, not necessarily the slab on this table.']
      : c === 'ak' || c === 'aw' ? [c, c === 'ak' ? 'Copies Sit Unsold Under the Price' : 'Copies Listed Under the Price', [['Unsold Copies', q[1], q[2] + ' Sellers'], ['Listed At', rng(q[3], q[4]), '25%+ Under'], ['Listed For', 'A Week or More']],
        q[1] + ' copies from ' + q[2] + ' sellers have been listed on eBay for a week or more at ' + rng(q[3], q[4]) + ', 25% or more under the price. Copies that cheap would have been bought if the price were real.']
      : [c, 'Price Sign', [], '']; });
}
function pkHow(sl, x, F) {                   // the section's explanation, in plain words (its own part of the lowering: x.go0; the Spike Check's, below it, is named apart)
  const ok = pkOk(sl, x), out = susOf(sl, x), sus = susMark(sl, x), mk = markOf(sl, x), one = F.length === 1, news = x.pk[1].every(q => q[0] === 'ak' || q[0] === 'aw');
  const go0 = x.go0 == null ? x.go : x.go0, low0 = go0 != null && x.std > 0 && go0 < x.std * 0.9995, spk = x.go != null && go0 != null && x.go < go0 - 0.005;
  return F.map(f => f[3]).filter(Boolean).concat([
    ok ? 'You said the price looks fine, so it counts as it is. It is marked again by itself if a new sign appears or the price moves 15%.'
      : out ? (news ? 'This sign is new and not tested on past sales yet' : 'One of these signs could not be tested on past sales') + ', so the slab is kept out of your buys until you say the price looks fine.'
      : sus ? 'Slabs with signs like ' + (one ? 'this' : 'these') + ' fell 25% or more within 2 to 4 months in about 1 case in 5, against 1 in 20 for the rest. It still counts' + (mk ? ', but it is expected to sell for ' + money(go0) + ', not ' + money(x.std) + '.' : '.')
      : (news ? 'This is a weaker sign, too new to be tested on past sales. ' : 'This is a weaker sign: slabs with one did a little worse than the rest. ') + (mk ? 'It still counts, at a slightly lower selling price (' + money(go0) + ').' : 'One weaker sign changes nothing in your buys.') + ' A second sign would mark the price as suspect.',
    !mk && low0 ? 'It is expected to sell for ' + money(go0) + ', a little under the ' + money(x.std) + ' price, because ' + (x.tw === x.val ? 'Card Ladder’s value' : x.mn === 1 ? 'the sale you picked' : 'the ' + (x.med ? 'median' : 'average') + ' of its last ' + x.mn + ' sales') + ' is lower - not because of ' + (one ? 'this sign.' : 'these signs.') : '',
    spk ? 'The Spike Check below lowers that further, to ' + money(x.go) + '.' : '',
    'A suspicion, not proof. Check the recent sales on Card Ladder before paying near the CL price.']).filter(Boolean).map(t => '<p>' + esc(t) + '</p>').join('');
}
// why its price is suspect (or only worth a look), what that does, and the way to count it as it is
function pkCard(sl, x) {
  if (!x.pk) return '';
  const ok = pkOk(sl, x), out = susOf(sl, x), sus = susMark(sl, x), mk = markOf(sl, x), F = pkFacts(x), go0 = x.go0 == null ? x.go : x.go0, low = go0 != null && x.std > 0 && go0 < x.std * 0.9995, cut = low && !!mk, spk = x.go < go0 - 0.005;   // low without a mark: only the CL value pulls it; spk: the Spike Check lowers it further
  const ns = F.filter(f => PK_STRONG.has(f[0])).length, nw = F.length - ns;
  const tag = ok ? ['You Counted It', 't-agreed'] : out ? ['Kept Out', 't-declined'] : sus ? ['Suspect', 't-declined'] : ['Mild', 't-asked'];
  const kv = (k, v, sub) => '<div class="kv one"><span class="k">' + esc(k) + '</span><span class="v">' + esc(String(v)) + (sub ? ' <span class="small muted">· ' + esc(sub) + '</span>' : '') + '</span></div>';
  const tile = (id, k, v, s) => '<div class="kpi"><div class="label one">' + k + '</div><div class="v" id="' + id + '">' + v + '</div><div class="s one">' + s + '</div></div>';
  return '<div class="card stack sec sec-pk" style="gap:10px" id="sh-pk"><div class="spread sechead"><span class="label">Price Check</span><span class="tag ' + tag[1] + '" id="sh-pk-tag">' + tag[0] + '</span></div>' +
    '<div class="kpis two">' + tile('sh-pk-n', 'Warning Signs', F.length, ns && nw ? ns + ' Strong · ' + nw + ' Weaker' : ns ? 'Strong' : 'Weaker') +
      tile('sh-pk-go', 'Expected to Sell For', money(x.go), cut ? 'Lowered From ' + money(x.std) : low ? (x.tw === x.val ? 'CL Value' : askWord(x.mn, x.med) === 'CL Value' ? 'The Sale' : askWord(x.mn, x.med)) + ' Is Lower' : spk ? 'Spike Check Lowers It' : 'Not Lowered') + '</div>' +
    '<div>' + kv('Effect on Your Buys', ok ? 'None' : out ? 'Kept Out' : cut ? 'Counts at the Lower Price' : 'None', ok ? 'You Counted It' : out ? 'Until You Count It' : cut ? '' : 'Still Counts') + '</div>' +
    F.map(f => '<div class="pksign"><div class="spread pkhead"><span class="pkname one">' + esc(f[1]) + '</span><span class="pkw">' + (PK_STRONG.has(f[0]) ? 'Strong' : 'Weaker') + '</span></div>' + f[2].map(r => kv(r[0], r[1], r[2])).join('') + '</div>').join('') +
    '<button class="btn sm" data-a="pkhow" id="sh-pk-how" aria-expanded="' + !!UI.pkHow + '">' + (UI.pkHow ? 'Hide the Explanation' : 'What Does This Mean?') + '</button>' +
    '<div class="sellexp" id="sh-pk-exp"' + (UI.pkHow ? '' : ' hidden') + '>' + pkHow(sl, x, F) + '</div>' +
    (!sl.virt && (ok || out || mk) ? '<button class="btn" data-a="pkok">' + (ok ? 'Undo - Mark It Again' : out ? 'Price Looks Fine - Count It' : 'Price Looks Fine - Count It as It Is') + '</button>' : '') + '</div>';
}
/* THE SPIKE CHECK, ITS SECTION (g90, 2026-12-28; the rules and the arithmetic: THE SPIKE CHECK beside goingOf). Brett, of the plan:
   "That makes sense please integrate this change into the build and details". Three questions and three lights, in his words: "similar
   cards", "spikes are widespread" - never the research's names. An amber or red slab gets a section after Price Check (its name on a
   tinted bar with the light; the jump and what it is expected to sell for now; one small box a question with its answer and the figures
   behind it; the other reasons; what it does to your buys; a line when the card's page was read 14+ days ago; What Does This Mean?; and,
   on a red slab while spikes are widespread, "Count It at the Lower Limit" = sl.spOk). A clear slab, or one with too few sales to judge,
   has a row in Specifications instead (spRow). The figures are the row's field 16, x100 / x1000 as spike_check.app_row writes them. */
const spX = v => v == null ? '-' : (v / 100).toFixed(2) + 'x';
const spAge = x => { const t = Date.parse(readDay(x) + 'T12:00:00Z'); return isFinite(t) ? Math.max(0, Math.round((Date.now() - t) / 864e5)) : null; };
const spCounted = (sl, x) => x.spl === 2 && spWave() && spOk(sl, x);
function spFacts(x) {                        // the field read out: the three answers and which of red's three lower prices won
  const p = x.sp || [], g = i => p[i] == null ? null : p[i], f = {why: p[1] || 0, run: g(2), peer: g(3), og: g(4), set: g(5), mon: g(6), era: g(7), q3: g(8), nhi: g(9) || 0, hiage: g(10), m1: g(11), set1: g(12), memk: g(13) || 0, half: g(14), b4: g(15)};
  f.bp = f.run && f.peer ? f.run / f.peer : null; f.bo = f.run && f.og ? f.run / f.og : null; f.inv = !!(f.why & 16384);
  f.proven = f.why & 4096 ? !!(f.why & 8192) : f.nhi >= 3 && f.hiage != null && f.hiage > 30 && !f.inv && f.q3 != null && f.q3 >= 90;   // (spike_check's PROVEN)
  if (x.spl === 2 && x.go0 > 0 && x.std > 0) {
    const a = x.go0 * SP_RED, b = f.half > 0 ? x.std * f.half / 1000 : Infinity, c = f.b4 > 0 ? Math.min(x.std * f.b4 / 1000, x.go0) / (1 + Math.max(-0.9, x.spK || 0)) : Infinity;
    f.a = a; f.b = b; f.c = c; f.last4 = f.b4 > 0 ? x.std * f.b4 / 1000 : null; f.which = c <= a && c <= b ? 'c' : b <= a ? 'b' : 'a';
  }
  return f;
}
const spStep = (x, f) => x.spl === 1 ? '10% Lower' : f.which === 'c' ? 'Its Last 4 Sales, No Rise' : f.which === 'b' ? 'Halfway Back to Similar Cards' : '15% Lower';
function spHow(sl, x, f) {                   // the section's explanation, in plain words
  const red = x.spl === 2, wave = spWave(), most = mostPay(x), mx = v => (v / 100).toFixed(2), why = f.why, out = [];
  out.push('A spike is a CL price that jumped 1.5 times or more above where this slab sold 3 to 6 months ago. A few high sales can lift the CL price for weeks after buyers have stopped paying it.');
  const signs = [f.bp >= 1.5 && 'it rose 1.5 times as far as similar cards', f.bp >= 2 && 'twice as far', f.nhi <= 2 && 'only ' + f.nhi + ' high sale' + (f.nhi === 1 ? '' : 's'), f.hiage != null && f.hiage <= 30 && 'the first under 30 days ago', f.inv && 'priced at or above the next grade up', f.q3 != null && f.q3 < 90 && 'newest sales under 90% of the CL price'].filter(Boolean);
  const S = red ? [[1, 'It rose ' + mx(f.run) + ' times while this card’s other grades rose ' + mx(f.og) + ' times: more than twice as far.'], [2, 'It rose ' + mx(f.run) + ' times while similar cards rose ' + mx(f.peer) + ' times: more than twice as far.'],
      [4, 'It more than doubled, and its newest 3 sales are at ' + f.q3 + '% of the CL price, under 95%: buyers are already paying less.'], [8, 'It shows 3 or more of 6 warning signs: ' + signs.join('; ') + '.'],
      [16, 'The new price is not proven, and it rose ' + (f.bp || 0).toFixed(2) + ' times as far as similar cards (1.5 or more is red when not proven).']]
    : [[32, 'It rose ' + (f.bp || 0).toFixed(2) + ' times as far as similar cards (1.5 or more is amber).'], [64, 'It rose ' + (f.bo || 0).toFixed(2) + ' times as far as this card’s other grades (1.5 or more is amber).'],
      [128, 'The new price is not proven, and it rose ' + (f.bp || 0).toFixed(2) + ' times as far as similar cards (1.25 or more is amber when not proven).'], [256, 'Its newest 3 sales are at ' + f.q3 + '% of the CL price, under 90%.']];
  S.concat([[512, 'It was red ' + f.memk + ' week' + (f.memk === 1 ? '' : 's') + ' ago. A slab stays amber for 2 months after its last red: those did worse than the rest.'],
    [1024, f.m1 != null && 'It jumped ' + (f.m1 - 100) + '% on the month before, more than similar cards did, with a high sale under 30 days old.'],
    [2048, f.run != null && f.set1 != null && 'It rose ' + mx(f.run) + ' times while the other cards of its set fell ' + (100 - f.set1) + '% last month. ' + (red ? 'For newer cards that is red.' : 'For older cards that is amber.')]])
    .forEach(q => { if (why & q[0] && q[1]) out.push(q[1]); });
  out.push('A high sale is one at 1.4 times the slab’s old level or more. The new price is proven when there are 3 or more over more than a month, the newest 3 sales are at 90% of the CL price or more, and it is not priced above the next grade up.');
  out.push(red ? 'So the app expects less. Red takes the lowest of three: 15% under what it expected (' + money(f.a) + '), halfway back to where similar cards put it (' + (isFinite(f.b) ? money(f.b) : 'not known') + '), and its last 4 sales' + (f.last4 ? ' (' + money(f.last4) + ')' : '') + ' with no rise over your hold. ' +
      (f.which === 'c' ? 'The last one is lowest: it is expected to sell for ' + money(x.go) + ' today, and ' + money(Math.min(f.last4, x.go0)) + ' after your hold.' : 'The ' + (f.which === 'b' ? 'second' : 'first') + ' is lowest: it is expected to sell for ' + money(x.go) + ', not ' + money(x.go0) + '.') + ' Most You Can Pay follows: ' + money(most) + '.'
    : 'So the app expects it to sell for 10% less: ' + money(x.go0) + ' becomes ' + money(x.go) + '. Most You Can Pay follows: ' + money(most) + '.');
  out.push(red ? 'Past slabs like this made money 37% of the time at the usual offer, against 69% for clear ones. Bought at the lower limit shown here, 70%.' : 'Past slabs like this made money 56% of the time at the usual offer, against 69% for clear ones. Bought at the lower limit shown here, 65%.');
  if (red && wave) out.push(spCounted(sl, x) ? 'You counted it at the lower limit, so it is in your buys if it clears your Min ROI. It is left out again by itself if its light changes or the CL price moves 15%.'
    : 'Right now red spikes are on ' + pctS(D.spk.wave.share, 1) + ' of freshly read slabs, against about 5% in normal times. In October 2026, when they were this widespread, 57 red slabs bought even at their lower limit all lost money a month later. So the app leaves this one out.' + (sl.virt ? '' : ' If you have checked its sales yourself, Count It at the Lower Limit puts it back.'));
  const age = spAge(x);
  out.push('A warning, not proof. It cannot see the slab, and it only knows the sales on the card’s page as of the day it was read' + (age != null && age >= 14 ? ' - ' + age + ' days ago, so the newest sales may be missing.' : '.'));
  return out.map(t => '<p>' + esc(t) + '</p>').join('');
}
function spCard(sl, x) {
  if (!(x.spl > 0) || x.inv || x.std == null || x.go == null) return '';
  const f = spFacts(x), red = x.spl === 2, wave = spWave(), counted = spCounted(sl, x);
  const tag = counted ? ['You Counted It', 't-agreed'] : red && wave ? ['Red · No Buy Now', 't-declined'] : red ? ['Red', 't-declined'] : ['Amber', 't-asked'];
  const kv = (k, v, sub, cls) => '<div class="kv one"' + (cls ? ' ' + cls : '') + '><span class="k">' + esc(k) + '</span><span class="v">' + v + (sub ? ' <span class="small muted">· ' + esc(sub) + '</span>' : '') + '</span></div>';
  const tile = (id, k, v, s) => '<div class="kpi"><div class="label one">' + k + '</div><div class="v" id="' + id + '">' + v + '</div><div class="s one">' + s + '</div></div>';
  const ans = (w, bad) => '<span class="spans ' + (bad ? 'bad' : 'ok') + '">' + esc(w) + '</span>';
  const box = (id, q, a, rows) => '<div class="pksign" id="' + id + '"><div class="spread pkhead"><span class="pkname one">' + q + '</span>' + a + '</div>' + rows + '</div>';
  const r1 = f.run == null ? ans('Not Known', false) : f.run >= 150 ? ans('Yes · ' + spX(f.run), true) : f.run >= 125 ? ans('A Little · ' + spX(f.run), true) : ans('No · ' + spX(f.run), false);
  const r2 = f.peer == null && f.og == null ? ans('Not Known', false) : f.bp != null && f.bp >= 1.25 ? ans('No', true) : f.bo != null && f.bo >= 1.5 ? ans('Partly', true) : ans(f.run != null && f.run >= 125 ? 'Yes' : 'In Step', false);
  const beyond = f.bp != null && f.bp >= 1.05 ? kv('Beyond Similar Cards', f.bp.toFixed(2) + 'x') : f.bo != null && f.bo >= 1.5 ? kv('Beyond Its Other Grades', f.bo.toFixed(2) + 'x') : '';
  const grp = beyond + [['This Grade', f.run], ['Its Other Grades', f.og], ['Its Set', f.set], ['Its Pokémon', f.mon], ['Its Era', f.era], ['Similar Cards (Middle)', f.peer]].filter(q => q[1] != null).map(q => kv(q[0], spX(q[1]))).join('');
  const other = [f.why & 512 && 'Was Red ' + f.memk + ' Week' + (f.memk === 1 ? '' : 's') + ' Ago', f.why & 1024 && f.m1 != null && 'Jumped ' + (f.m1 - 100) + '% on the Month Before', f.why & 2048 && f.set1 != null && 'Up 1.3x+ While Its Set Fell ' + (100 - f.set1) + '% Last Month'].filter(Boolean);
  const age = spAge(x), rd = readDay(x);
  const eff = counted ? kv('Effect on Your Buys', 'You Counted It', 'At the Lower Limit') : red && wave ? kv('Effect on Your Buys', 'Not a Buy Now') + kv('Red Slabs Right Now', pctS(D.spk.wave.share, 1), 'Widespread')
    : kv('Effect on Your Buys', red ? 'Counts at the Lower Limit' : 'Expected to Sell for 10% Less');
  const est = '<div class="kv one" id="sh-sp-est"><span class="k">Show’s Estimate and History</span><span class="v">Not Counted</span></div>';   // (g94)
  return '<div class="card stack sec sec-sp" style="gap:10px" id="sh-sp"><div class="spread sechead"><span class="label">Spike Check</span><span class="tag ' + tag[1] + '" id="sh-sp-tag">' + tag[0] + '</span></div>' +
    '<div class="kpis two">' + tile('sh-sp-run', 'CL Price Jump', spX(f.run), 'In 3-6 Months') + tile('sh-sp-go', 'Expected to Sell For', money(x.go), x.go < x.go0 - 0.005 ? 'Lowered From ' + money(x.go0) : 'Not Lowered') + '</div>' +
    box('sh-sp-q1', 'Did the Price Jump?', r1, kv('CL Price Now', money(x.std)) + kv('3-6 Months Ago', f.run ? money(x.std * 100 / f.run) : 'Too Few Sales')) +
    box('sh-sp-q2', 'Did Similar Cards Jump Too?', r2, grp || kv('Similar Cards', 'Not Known')) +
    box('sh-sp-q3', 'Is the New Price Proven?', ans(f.proven ? 'Yes' : 'No', !f.proven), kv('Newest 3 Sales', f.q3 == null ? '-' : f.q3 + '% of CL Price', 'Needs 90%+') +
      kv('High Sales in 90 Days', String(f.nhi), 'Needs 3+') + (f.nhi && f.hiage != null ? kv('First High Sale', f.hiage + ' Day' + (f.hiage === 1 ? '' : 's') + ' Ago', 'Needs 30+') : '') + (f.inv ? kv('Next Grade Up', 'Priced At or Above It') : '')) +
    (other.length ? '<div class="pksign" id="sh-sp-also"><div class="spread pkhead"><span class="pkname one">Other Warnings</span></div>' + other.map(t => '<div class="kv one"><span class="k">' + esc(t) + '</span></div>').join('') + '</div>' : '') +
    '<div>' + eff + est + '</div>' +
    (age != null && age >= 14 ? '<div class="spstale one" id="sh-sp-age">Judged as of ' + dayShort(rd) + ' · ' + age + ' Days Ago</div>' : '') +
    '<button class="btn sm" data-a="sphow" id="sh-sp-how" aria-expanded="' + !!UI.spHow + '">' + (UI.spHow ? 'Hide the Explanation' : 'What Does This Mean?') + '</button>' +
    '<div class="sellexp" id="sh-sp-exp"' + (UI.spHow ? '' : ' hidden') + '>' + spHow(sl, x, f) + '</div>' +
    (!sl.virt && red && wave ? '<button class="btn" data-a="spok" id="sh-sp-ok">' + (counted ? 'Undo - Leave It Out' : 'Count It at the Lower Limit') + '</button>' : '') + '</div>';
}
// a clear slab's line in Specifications (an amber or red one has the section above); none when the card data predates the check
function spRow(x) {
  if (!D || !D.spk || x.inv || x.std == null) return '';
  const p = x.sp; if (p && p[0]) return '';
  const v = !p ? 'Not Judged · Too Few Sales' : 'Clear' + (p[2] == null ? '' : ' · ' + spX(p[2]) + (p[1] & 4096 ? (p[3] && p[2] / p[3] < 1.25 ? ', With Similar Cards' : p[1] & 8192 ? ', Proven' : '') : ' in 3-6 Months'));
  return '<div class="kv one" id="sh-sprow"><span class="k">Spike Check</span><span class="v">' + v + '</span></div>';
}
// inside the iPhone app: the website's own Review button (its look, its same / not-the-same colours), and beside it the two
// jobs the old Review screen did that the website's cannot - confirming PSA's best guess, and picking another card
function nativeReviewHtml(sl, x) {                         // PSA's best guess, to be confirmed (another card: the button at the bottom, sheetFoot)
  return sl.look !== 'check' ? '' : '<div class="shfoot"><button class="btn green" data-a="confirm">Yes, This Card</button><button class="btn" data-a="search">No - Find It</button></div>';
}
// the last thing on a slab's sheet (g53, Brett: "make the wrong card find by right on and remove this slab option at the bottom
// look better"): two buttons side by side. Beside another button a slab is easily removed by mistake, so it takes a second tap.
const sheetFoot = sl => '<div class="shfoot">' + (!sl.demo && identified(sl) && sl.look !== 'check' ? '<button class="btn" data-a="search" id="sh-wrong">' + ICON.find + 'Wrong Card?</button>' : '') +
  '<button class="btn danger" data-a="remove" id="sh-remove">' + ICON.bin + 'Remove Slab</button></div>';
/* REVIEW AND TREND, FIRST THING ON A SLAB'S SHEET (2026-12-19, Brett: "in the phone app, and website, i want the review button and
   trend button for each slab available for me to click and review"; then, the same day: "I want the buttons, when I click them, to
   reveal a pop-up that is the same as the website ... the same exact functionality as the website" - the sample show's slabs too).
   Both open the WEBSITE'S OWN pop-up inside the app (rvOpen, below). A slab whose card is not known yet has neither: greyed. */
function rtBarHtml(sl, x) {
  if (sl.demo) return '<div class="rtbar"><button class="rvb" data-a="sitereview">Review</button><button class="tbtn" data-a="sitetrend">Trend</button></div>';
  if (!identified(sl)) return '<div class="rtbar"><button class="rvb" disabled>Review</button><button class="tbtn" disabled>Trend</button><span class="small muted">once this slab’s card is known</span></div>';
  const mark = S.marks[sl.cid] !== undefined ? S.marks[sl.cid] : (x.card || [])[9];
  return '<div class="rtbar"><button class="rvb' + (mark === 1 ? ' same' : mark === 0 ? ' diff' : '') + '" data-a="sitereview">Review' + (sl.look === 'check' ? ' <span class="tag t-check">Check it</span>' : '') + '</button>' +
    '<button class="tbtn" data-a="sitetrend">Trend</button></div>';
}
// a sample slab's real card and grade (the sample show's cards are real cards): by its number, name and set
function demoTarget(sl) {
  const c = POOL[sl.c]; if (!c || !IDX) return null;
  const gk = c.grader.toLowerCase() + '|g' + (c.pristine ? '10pristine' : c.grade.replace('.', '_'));
  const setw = norm(c.set).split(' ').filter(Boolean);       // the best of the guesses: a row of this grade, then the set's words, then the shorter set name (Base Set before Base Set 2)
  const score = id => { const k = D.cards[String(id)] || [], hay = ' ' + norm(k[0] + ' ' + k[1]) + ' '; return (IDX.row.get(id + '|' + gk) ? 10 : 0) + setw.filter(w => hay.includes(' ' + w + ' ')).length - String(k[1] || '').length / 1000; };
  const ids = guessCards({num: c.num, subject: c.name, brand: c.set}).map(id => [id, score(id)]).sort((a, b) => b[1] - a[1]);
  if (!ids.length) return null;
  const cid = ids[0][0];
  let g = gk;                                              // the real card has no row of the sample's grade: the first grade it has
  if (!IDX.row.get(cid + '|' + g)) { const alt = D.rows.find(r => r[0] === cid); if (alt && D.gk[alt[1]]) g = D.gk[alt[1]]; }
  return {cid, gk: g, name: c.name + ' · ' + gkLabel(g)};
}
// which card and grade a slab's Review / Trend opens: its own grade's row (for a Trend, a half grade without one: the grade it is priced as)
function slabTarget(sl, trend) {
  if (!sl) return null;
  if (sl.demo && sl.cid == null) return demoTarget(sl);
  if (sl.cid == null) return null;
  const x = calc(sl), gk = !trend || (x.gk && IDX && IDX.row.get(sl.cid + '|' + x.gk)) ? x.gk : x.down || x.gk;
  return gk ? {cid: sl.cid, gk, name: x.name + ' · ' + gkLabel(gk)} : null;
}

/* ---------------- THE WEBSITE'S REVIEW AND TREND, AS POP-UPS INSIDE THE APP (g20, 2026-12-19) ----------------
   Before: the phone apps opened the whole website in a sheet of their own (its password asked again, the site showing before any
   pop-up - Brett: "it just took me right to the website") and a browser opened it in a new tab; a sample slab had neither.
   Now: ../rv.html is the website's page built with no catalog and no key in it (build_catalog.py, "the shell"). It runs in a frame
   over the app. As it starts it takes this app's key and its cards' names (window.sscShell), loads the website's graded data
   (the phone version) and opens the website's own Review or Trend of the card and grade - the website's code, so the same
   pop-up: its pictures, its four columns, its Trend button, its Same card / Not the same card answers, its links. The frame
   says ready / opened / closed (window.sscRvMsg). It is kept for the next slab (the second one opens at once) and let go ten
   minutes after the last. Back closes it. It needs signal; the app has to be unlocked (the key is the app's). */
const RV = {box: null, frame: null, ready: false, open: false, want: null, cid: null, wait: null, drop: null, hist: false, seq: 0};
window.sscShell = () => (KEY && D ? {key: KEY, cards: D.cards} : null);
window.sscRvMsg = m => { setTimeout(() => rvMsg(String(m)), 0); };
function rvBox() {
  if (RV.box) return RV.box;
  const d = document.createElement('div'); d.id = 'rvov';
  d.innerHTML = '<div class="rvload" id="rvload"><div class="rvspin"></div><div id="rvnote" class="small"></div><button class="btn sm" data-a="rvclose">Close</button></div>';
  document.body.appendChild(d); RV.box = d; return d;
}
const rvNote = t => { const n = $('rvnote'); if (n) n.textContent = t; };
function rvLoad() {
  const f = document.createElement('iframe'); f.title = 'Review and Trend';
  f.src = new URL('../rv.html?b=' + encodeURIComponent((D && D.built) || ''), location.href).href;
  rvBox().appendChild(f); RV.frame = f; RV.ready = false;
}
function rvDrop() { if (RV.open) return; if (RV.frame) RV.frame.remove(); RV.frame = null; RV.ready = false; RV.want = null; }
function rvCall(key) {
  try { RV.frame.contentWindow.grReviewOpen(key); }
  catch (e) { rvNote('Could not open it (' + String(e && e.message || e).slice(0, 80) + '). Close and try again.'); }
}
function rvOpen(cid, gk, trend, name) {
  if (cid == null || !gk || String(gk).indexOf('|') < 0) return toast('This slab’s card or grade is not known yet.');
  if (!KEY || !D) return toast('Unlock the app first (Show tab): Review and Trend read the website’s data with your key.');
  const g = String(gk).split('|'), key = cid + '|' + g[0] + '|' + g[1] + (trend ? '_trend' : ''), what = (trend ? 'the Trend' : 'the Review') + (name ? ' of ' + name : '');
  rvBox().classList.add('on'); $('rvload').hidden = false; rvNote('Opening ' + what + '…');
  RV.open = true; RV.cid = +cid; clearTimeout(RV.drop); clearTimeout(RV.wait); miniCover();
  const n = ++RV.seq;
  RV.wait = setTimeout(() => { if (RV.open && RV.seq === n && !$('rvload').hidden) rvNote('Still opening ' + what + ' - it needs signal. Close and try again if it stays like this.'); }, 20000);
  if (!RV.hist) { try { history.pushState({ssc: 'rv'}, ''); RV.hist = true; } catch (e) {} }   // Back closes the pop-up, not the app
  if (RV.frame && RV.ready) return rvCall(key);
  RV.want = key;
  if (!RV.frame) rvLoad();
}
function rvHide(fromBack) {
  if (!RV.open) return;
  RV.open = false; RV.want = null; clearTimeout(RV.wait);
  if (RV.box) RV.box.classList.remove('on');
  try {                                                     // an answer given in the pop-up (Same card / Not the same card) colours this app's Review button too
    if (RV.frame && RV.ready && RV.cid != null) { const v = RV.frame.contentWindow.grMatchV(RV.cid); if ((v === 1 || v === 0) && S.marks[RV.cid] !== v) { S.marks[RV.cid] = v; save(); } }
  } catch (e) {}
  try { if (RV.frame && RV.ready) RV.frame.contentWindow.grSheetClose(); } catch (e) {}
  if (RV.hist) { RV.hist = false; if (!fromBack) { try { history.back(); } catch (e) {} } }
  clearTimeout(RV.drop); RV.drop = setTimeout(rvDrop, 600000);
  if (!UI.rec || UI.tab !== 'scan') render(); else miniCover();
}
window.addEventListener('popstate', () => {
  if (!RV.open) return;
  let inner = false;                                        // Back inside a Trend (g65): its sheet of lines or its large graph goes first, the pop-up stays
  try { inner = RV.ready && !!RV.frame.contentWindow.gtStepBack(); } catch (e) {}
  if (inner) { try { history.pushState({ssc: 'rv'}, ''); } catch (e) {} return; }
  rvHide(true);
});
function rvMsg(m) {
  if (m === 'ready') { RV.ready = true; if (RV.open && RV.want) { const k = RV.want; RV.want = null; rvCall(k); } }
  else if (m === 'opened') { if (RV.open) { $('rvload').hidden = true; clearTimeout(RV.wait); } }
  else if (m === 'closed') { if (RV.open && $('rvload').hidden) rvHide(false); }
}
function reviewHtml(sl, x) {
  const back = '<button class="back" data-a="view" data-v="slab">' + ICON.back + 'Slab</button>';
  if (x.inv) {
    const c = POOL[sl.c];
    return back + '<div class="sides">' + sideHtml('PriceCharting', null, [c.name + ' #' + c.num, c.set, 'Price ' + money(c.pc) + ' · sold ' + c.soldPC + ' last month']) +
      sideHtml('Card Ladder', null, [c.name + ' · ' + c.set + ' #' + c.num, 'Price ' + money(c.std) + ' · sold ' + c.sold + ' last month']) +
      sideHtml('Slab (' + c.grader + ')', null, [c.grader + ' ' + sl.cert, gkLabel(x.gk)]) + '</div>' +
      '<div class="' + (c.match === 'ok' ? 'okbox' : 'warnbox') + '">' + (c.match === 'ok' ? 'Same card (sample)' : 'Check it - the names differ slightly (sample)') + '</div><p class="note">Sample slab: invented data.</p>';
  }
  const c = x.card || [], a = sl.auth || {}, mark = S.marks[sl.cid] !== undefined ? S.marks[sl.cid] : c[9];
  const num = c[2] ? numNorm(c[2]) : '', anum = a.num ? numNorm(a.num) : '';
  let h = back;
  if (sl.look === 'check') {
    h += '<div class="warnbox">' + (sl.how === 'spec' ? 'PSA’s spec fits more than one catalog card.' : 'This card is a best guess from PSA’s label (number and name), not a spec match.') + ' Is the slab this card?</div>' +
      '<div class="ans"><button class="btn green" data-a="confirm">Yes, this card</button><button class="btn" data-a="search">No - find it</button></div>';
    if ((sl.cands || []).length > 1) h += '<div class="results">' + sl.cands.filter(cid => cid !== sl.cid).map(cid => { const k = D.cards[String(cid)] || []; return '<button class="res" data-a="pickcid" data-v="' + cid + '"><b>' + esc(k[0]) + '</b><span class="small muted">' + esc(k[1]) + (k[2] ? ' #' + esc(k[2]) : '') + '</span></button>'; }).join('') + '</div>';
  } else if (sl.how) h += '<div class="okbox">' + (sl.how === 'spec' ? 'Identified by PSA: cert ' + esc(sl.cert) + ' → PSA spec ' + esc(a.spec) + ' → this card.' : sl.how === 'manual' ? 'You picked this card.' : 'You confirmed this card.') + '</div>';
  h += '<div class="sides">' +
    sideHtml('PriceCharting', null, [c[0], c[1] + (c[2] ? ' #' + c[2] : ''), 'Price ' + money(x.pc) + ' · sold ' + (x.soldPC == null ? '-' : x.soldPC) + ' last month'], anum && num && anum !== num ? 1 : -1) +
    sideHtml('Card Ladder', c[7] || null, [c[6] || (c[8] === 'read' ? '(no label)' : c[8] === 'pending' ? 'Not read by the Card Ladder run yet' : 'No Card Ladder card'), 'Price ' + money(x.std) + ' · sold ' + (x.sold == null ? '-' : x.sold) + ' last month', 'Value ' + money(x.clv)]) +
    (a.src ? sideHtml('PSA (the slab)', null, [[a.year, titleCase(a.brand)].filter(Boolean).join(' '), titleCase(a.subject) + (a.num ? ' #' + a.num : '') + (a.variety ? ' · ' + titleCase(a.variety) : ''), (a.grade || '') + (a.pop != null ? ' · pop ' + a.pop + (a.popHi != null ? ', ' + a.popHi + ' higher' : '') : '')], anum && num && anum !== num ? 1 : -1)
      : sideHtml('Slab', null, [(sl.grader || '').toUpperCase() + ' ' + sl.cert, gkLabel(sl.gk)])) + '</div>';
  if (c[5]) h += '<span class="label">Card Ladder’s card = PriceCharting’s card?</span><div class="ans"><button class="btn same' + (mark === 1 ? ' on' : '') + '" data-a="mark" data-v="1">Same card</button><button class="btn notsame' + (mark === 0 ? ' on' : '') + '" data-a="mark" data-v="0">Not the same card</button></div>' +
    '<p class="note">Answers go to the website’s Review, the same as answering it there.</p>';
  h += '<button class="linkbtn" style="align-self:flex-start" data-a="search">Wrong Card? Find the Right One</button>';
  return h;
}
function sideHtml(title, img, lines, diffLine) {
  return '<div class="side">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '') + '<div class="sb"><span class="st">' + esc(title) + '</span>' +
    lines.filter(v => v != null && v !== '').map((v, i) => '<span' + (i === diffLine ? ' class="diff"' : '') + '>' + esc(v) + '</span>').join('') + '</div></div>';
}
function searchHtml(sl, x) {
  const back = '<button class="back" data-a="view" data-v="slab">' + ICON.back + 'Slab</button>';
  if (!IDX) return back + '<div class="warnbox">Unlock the app on the Show tab to search your catalog.</div>';
  const gk = UI.pickGk || sl.gk, gr = (sl.grader || 'psa').toLowerCase();
  const grades = D.gk.filter(k => k.startsWith(gr + '|'));
  return back + '<label class="field"><span class="label">Card name, set or number</span><input class="input" type="search" autocomplete="off" placeholder="e.g. umbreon vmax 215" value="' + esc(UI.q) + '" data-in="q" id="q"></label>' +
    '<span class="label">Grade · swipe for more</span><div class="gradepick">' + grades.map(k => '<button class="' + (k === gk ? 'on' : '') + '" data-a="pickgk" data-v="' + k + '">' + esc(gkLabel(k)) + '</button>').join('') + '</div>' +
    '<div class="results" id="results">' + resultsHtml(UI.q, gk) + '</div>';
}
function resultsHtml(q, gk) {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return '<p class="note">Type part of the name - e.g. “umbreon 215”.</p>';
  const out = [];
  for (const c of IDX.list) {
    if (!words.every(w => c.hay.includes(' ' + w) || c.num === numNorm(w))) continue;
    out.push(c.cid); if (out.length >= 40) break;
  }
  if (!out.length) return '<p class="note">No card in your catalog matches. Only cards worth $50+ are in it.</p>';
  return out.map(cid => { const k = D.cards[String(cid)], r = gk ? IDX.row.get(cid + '|' + gk) : null;
    return '<button class="res" data-a="pickcid" data-v="' + cid + '"><b>' + esc(k[0]) + '</b><span class="small muted">' + esc(k[1]) + (k[2] ? ' #' + esc(k[2]) : '') + (r && r[2] != null ? ' · CL ' + money(r[2]) : r ? ' · no CL price' : gk ? ' · no ' + esc(gkLabel(gk)) + ' prices' : '') + '</span></button>'; }).join('');
}
function renderOverlay() {
  const box = $('overlay');
  if (!UI.unlock) { box.innerHTML = ''; return; }
  box.innerHTML = '<div class="unlock"><h1 class="h1">Slab Show Scanner</h1><p class="muted">Unlock with your site password to price real slabs. It is kept on this phone, so you type it once.</p>' +
    '<input class="input" type="password" id="pw" autocomplete="current-password" placeholder="Site password">' +
    (DERR ? '<div class="warnbox">' + esc(DERR) + '</div>' : '') +
    '<button class="btn primary" data-a="dounlock" id="unlock-btn">' + (UI.unlocking ? 'Unlocking…' : 'Unlock') + '</button>' +
    '<button class="linkbtn" data-a="skipunlock">Just look at the sample show</button></div>';
}

/* ---------------- what a tap does ---------------- */
function setSlab(id, fn) { const sl = S.slabs[id]; if (!sl) return; fn(sl); save(); render(); }
function stSet(sl, v) {                                     // a slab's status; bought: what it was bought under stays, whatever Show says later
  const x = v === 'bought' && sl.st !== v ? calc(sl) : null; sl.st = sl.st === v ? 'new' : v;
  if (sl.st === 'bought') { if (x && x.std != null) { sl.imp = []; for (const [k, v] of [['nr', x.sn], ['smed', +x.med], ['sidx', +x.ix]]) if (sl[k] == null) { sl[k] = v; sl.imp.push(k); } } }   // imp: Show's, written down at the purchase
  else if (sl.imp) { for (const k of sl.imp) delete sl[k]; delete sl.imp; }
  else if (sl.nr && (sl.basis === 'value' || sl.basis === 'sales')) { delete sl.nr; delete sl.basis; }   // (bought before g84)
}
function setBasis(sl, v) {                                  // what this slab's % is measured on: the CL price, or the CL box (the value, or the sales picked)
  if (v === 'price') { if (sl.basis === 'value') sl.nr = 1; sl.basis = 'price'; } else if (sl.basis === 'price') delete sl.basis;
}
function ownPick(sl, x) { if (sl.nr == null || sl.basis === 'value') sl.nr = x.sn; delete sl.basis; }   // a choice made on the slab: from here on it is the slab's own, and what its % is under
function ownTidy(sl) {                                     // what is the same as Show's is Show's
  if (sl.st === 'bought') return; if (sl.nr === recentN() && !sl.soff) delete sl.nr; if (sl.smed === +recentMed()) delete sl.smed; if (sl.sidx === +recentIdx()) delete sl.sidx;
}
function setPct(sl, v) { sl.vd = Math.max(0, Math.min(60, Math.round(v * 10) / 10)); sl.vp = null; sl.vpTxt = null; if (sl.st === 'new') sl.st = 'asked'; }
function paintSheetNumbers() {                // while typing: the numbers only, never the box being typed in
  const sl = openSl(); if (!sl) return;
  const R = recOn(); if (R) inRec(R.w, () => paintSheet(sl)); else paintSheet(sl);
  renderTop(); renderTabs();
}
function paintSheet(sl) {
  const x = calc(sl);
  if (RW_ON && $('sh-rec')) $('sh-rec').innerHTML = recBoxHtml(sl, x);
  if ($('sh-kpis')) { $('sh-kpis').innerHTML = kpisHtml(x); }
  if ($('sh-result')) $('sh-result').innerHTML = resultHtml(x);
  if ($('sh-deep')) $('sh-deep').innerHTML = deepHtml(sl, x);
  if ($('sh-chips')) $('sh-chips').innerHTML = chipsHtml(x);
  if ($('sh-ask')) $('sh-ask').innerHTML = askHtml(x);
  if ($('sh-sales')) $('sh-sales').outerHTML = salesCard(sl, x);
  if ($('sh-steps')) $('sh-steps').outerHTML = stepsCard(sl, x);
  if ($('sh-plan')) { const v = sl.virt ? cardVerdict(x) : planCut(sl, x); $('sh-plan').className = 'pstrip ' + v[0]; $('sh-plan').innerHTML = stripIn(v); }
  kpisFit();
}
// what cannot be done while a table is recorded says so (the page can be browsed meanwhile: sscNativeIn.mini)
function recBusy() { const t = UI.rec ? tableOf(UI.recTable) : null; toast(VREAD.on ? 'Stop reading the video first.' : 'Tap Done on Table ' + (t ? t.n : '') + ' first - it is still being recorded.'); }
async function act(a, ds, el) {
  const R = recOn();
  if (R && REC_ACT.has(a)) { recAct(R, a, ds); return render(); }                                  // the price or status of a recorded show's slab
  if (R && (a === 'sitereview' || a === 'sitetrend')) { const T = inRec(R.w, () => slabTarget(R.sl, a === 'sitetrend')); if (T) return rvOpen(T.cid, T.gk, a === 'sitetrend', T.name); }
  const sl = openSl(), s = S.settings;
  switch (a) {
    case 'tab': if (VREAD.on || (UI.rec && !UI.recMini)) return toast(VREAD.on ? 'Stop reading the video first.' : 'Stop recording first.'); UI.test = false; cardsLeave(ds.v); detDrop(); UI.tab = ds.v; UI.openTable = null;
      render(); if (ds.v !== 'cards') $('main').scrollTop = 0; return;   // every tab opens at its top (g48); the Cards list keeps its place (cardsLeave)
    case 'recfull': if (!UI.rec) return; UI.recMini = false; nativePost({cmd: 'scanFull'}); break;   // the strip's Camera: the app's camera screen is full again (the page stays where it is, under it)
    case 'recdone': if (UI.rec) stopRec(); return;                                                    // the strip's Done = the camera screen's
    case 'newtable': if (UI.rec || VREAD.on) return; UI.test = false; return startRec(null);   // Tables' New table: recording at once
    case 'findclear': UI.find = ''; break;
    case 'rec': if (VREAD.on) { VREAD.stop = true; return; } if (UI.rec) return stopRec(); return startRec(null);
    case 'test': if (UI.rec || VREAD.on) return recBusy(); if (NATIVE) return nativePost({cmd: 'test'}); UI.test = true; UI.tab = 'scan'; UI.openTable = null; UI.scanMsg = null; UI.camErr = null; break;   // Show's Test mode
    case 'testoff': if (UI.rec || VREAD.on) return; UI.test = false; UI.tab = 'show'; UI.camErr = null; break;
    case 'testclear': testClear(); TEST.zip = null; TEST.zipSeq++; UI.reportText = null; return paintScan();
    case 'testsave': return saveTestData();
    case 'testsaveparts': return saveTestData(true);
    case 'teststep': testStep(+ds.v || 0); return paintScan();
    case 'topt':
      if (UI.rec || VREAD.on) return;
      if (ds.v === 'pol') UI.tpol = !UI.tpol;
      else if (ds.v === 'video') { s.tvideo = !optVideo(); save(); }
      else if (ds.v === 'fast') { s.fast = !setFast(); save(); readersReset(); }
      return paintScan();
    case 'testcopy': return copyReport();
    case 'lens': return setLens(ds.v);
    case 'light': return setTorch(!SCAN.torch);
    case 'table': UI.openTable = ds.id; break;
    case 'back': UI.openTable = null; break;
    case 'sort': UI.sort = ds.v; break;
    case 'scanmore': if (UI.rec || VREAD.on) return; UI.test = false; return startRec(UI.openTable);
    case 'addcert': {
      const v = String(UI.addCert || '').replace(/\D/g, ''), k = certOf(v, 'Code128');
      if (!k) return toast('A PSA cert is 8-9 digits, a CGC cert 10 (or 13 starting 1401).');
      return certAdd(k[0], k[1]);
    }
    case 'open': UI.sheet = ds.id; UI.card = null; UI.picBig = false; UI.view = 'slab'; UI.q = ''; UI.pickGk = null; break;
    case 'close': UI.sheet = null; UI.card = null; break;
    case 'pic': { UI.picBig = !UI.picBig; const b = $('cardpicw'); if (b) b.classList.toggle('big', UI.picBig); return; }   // the card's picture, big in place and small again
    // ---- the Cards tab (g42)
    case 'card': cardOpen(+ds.cid); break;
    case 'cardgk': if (UI.card) { cardSet(UI.card.cid, ds.v); UI.cardPick = false; } break;
    case 'cmode': UI.cmode = ds.v === 'all' ? 'all' : 'buy'; UI.cshow = 60; break;
    case 'cclear': UI.cq = ''; UI.cshow = 60; break;
    case 'cmore': return cardsMore();
    case 'cardpick': UI.cardPick = true; break;
    case 'cardadd': return cardAddTo(ds.id);
    case 'addname': if (!D || !tableOf(UI.openTable)) return; UI.cardAdd = UI.openTable; UI.cprev = UI.cmode; UI.cmode = 'all'; UI.cq = ''; UI.cshow = 60; UI.ctop = 0; UI.tab = 'cards'; UI.openTable = null;
      render(); $('main').scrollTop = 0; { const b = $('cards-q'); if (b) b.focus(); } return;
    case 'cardcancel': { const t = UI.cardAdd; cardsLeave('tables'); UI.tab = 'tables'; UI.openTable = tableOf(t) ? t : null; break; }
    case 'closebg': if (el && el.classList && el.classList.contains('sheetwrap')) { UI.sheet = null; UI.card = null; } else return; break;
    case 'view': UI.view = ds.v; break;
    case 'mode': if (sl) { sl.mode = ds.v; save(); } break;
    case 'pctstep': if (sl) { setPct(sl, Math.round(calc(sl).db * 1000) / 10 + parseFloat(ds.d)); save(); } break;
    case 'basis': if (sl) { setBasis(sl, ds.v); save(); } break;
    case 'saletog': if (sl) { const x = withSales(sl, calc(sl)), q = x.L5 && x.L5[+ds.i]; if (!q) return; const was = x.L5.map(z => [z.k, z.on, z.dflt]); ownPick(sl, x); sl.soff = {}; for (const [k, on, d] of was) { const w = k === q.k ? !on : on; if (w !== d) sl.soff[k] = w ? 0 : 1; } if (!Object.keys(sl.soff).length) delete sl.soff; ownTidy(sl); save(); } break;   // one of the last sales on / off
    case 'salen': if (sl) { sl.nr = +ds.v; delete sl.soff; delete sl.basis; ownTidy(sl); save(); } break;   // the newest so many
    case 'salemed': if (sl) { ownPick(sl, calc(sl)); sl.smed = +ds.v; ownTidy(sl); save(); } break;
    case 'saleidx': if (sl) { const x = calc(sl); ownPick(sl, x); sl.sidx = x.ix ? 0 : 1; ownTidy(sl); save(); } break;
    case 'salereset': if (sl) { for (const k of ['nr', 'soff', 'smed', 'sidx', 'basis']) delete sl[k]; save(); } break;
    case 'rmed': s.rmed = ds.v === '1'; save(); planChanged('rmed'); break;                  // Show: average or median, the default for every slab
    case 'ridx': s.ridx = !s.ridx; save(); planChanged('ridx'); break;
    case 'salenames': return salesZoom();
    case 'pct': if (sl) { setPct(sl, parseFloat(ds.v)); save(); } break;
    case 'resetask': if (sl) { sl.vd = null; sl.vp = null; sl.vpTxt = null; save(); } break;
    case 'pkok': if (sl) { const x = calc(sl); if (x.pk && !pkOk(sl, x)) sl.pkOk = {s: x.std, c: x.pk[1].map(q => q[0]).join(','), t: Date.now()}; else delete sl.pkOk; save(); } break;   // a marked price counted as it is / marked again
    case 'spok': if (sl) { const x = calc(sl); if (x.spl === 2 && !spOk(sl, x)) sl.spOk = {s: x.std, l: x.spl, t: Date.now()}; else delete sl.spOk; save(); } break;   // a red spike counted at its lower limit while spikes are widespread / left out again
    case 'st': if (sl) { stSet(sl, ds.v); save(); } break;
    case 'remove': {
      if (!sl) break;
      const b = $('sh-remove'), was = UI.rmTap; UI.rmTap = null;
      if (b && !(was && was.id === sl.id && Date.now() - was.t < 5000)) {      // the first tap asks, the second removes
        const me = UI.rmTap = {id: sl.id, t: Date.now()}; b.innerHTML = 'Tap Again to Remove'; b.classList.add('sure');
        setTimeout(() => { if (UI.rmTap === me) { UI.rmTap = null; const q = $('sh-remove'); if (q) { q.innerHTML = ICON.bin + 'Remove Slab'; q.classList.remove('sure'); } } }, 5000);
        return;
      }
      delete S.slabs[sl.id]; UI.sheet = null; save(); break;
    }
    case 'deephow': { UI.deepHow = !UI.deepHow; const b = $('sh-deep-exp'), q = $('sh-deep-how'); if (b) b.hidden = !UI.deepHow; if (q) { q.textContent = UI.deepHow ? 'Hide the Checks' : 'How to Check the Slab'; q.setAttribute('aria-expanded', String(!!UI.deepHow)); } return; }
    case 'sphow': { UI.spHow = !UI.spHow; const b = $('sh-sp-exp'), q = $('sh-sp-how'); if (b) b.hidden = !UI.spHow; if (q) { q.textContent = UI.spHow ? 'Hide the Explanation' : 'What Does This Mean?'; q.setAttribute('aria-expanded', String(!!UI.spHow)); } return; }
    case 'pkhow': { UI.pkHow = !UI.pkHow; const b = $('sh-pk-exp'), q = $('sh-pk-how'); if (b) b.hidden = !UI.pkHow; if (q) { q.textContent = UI.pkHow ? 'Hide the Explanation' : 'What Does This Mean?'; q.setAttribute('aria-expanded', String(!!UI.pkHow)); } return; }
    case 'sellhow': { UI.sellHow = !UI.sellHow; const b = $('sh-sell-exp'), q = $('sh-sell-how'); if (b) b.hidden = !UI.sellHow; if (q) { q.textContent = UI.sellHow ? 'Hide the Explanation' : 'How Is This Worked Out?'; q.setAttribute('aria-expanded', String(!!UI.sellHow)); } return; }
    case 'review': UI.view = 'review'; break;
    case 'sitereview': case 'sitetrend': {                 // a slab's Review or Trend: the website's own pop-up, in the app (rvOpen)
      const trend = a === 'sitetrend', T = slabTarget(sl, trend);
      if (!T) return toast(sl && sl.demo ? (KEY && D ? 'This sample card is not in the graded data, so it has no Review or Trend.' : 'Unlock the app first (Show tab): Review and Trend read the website’s data with your key.') : 'This slab’s card or grade is not known yet.');
      return rvOpen(T.cid, T.gk, trend, T.name);
    }
    case 'rvclose': return rvHide(false);
    case 'search': UI.view = 'search'; UI.q = UI.q || (sl && sl.auth ? norm(sl.auth.subject + ' ' + sl.auth.num) : ''); UI.pickGk = sl ? sl.gk : null; break;
    case 'pickgk': UI.pickGk = ds.v; break;
    case 'pickcid': if (sl) { sl.cid = +ds.v; sl.gk = UI.pickGk || sl.gk; sl.look = sl.gk ? 'ok' : 'manual'; sl.how = 'manual'; sl.lookWhy = sl.gk ? null : 'nf'; sl.cands = null; UI.view = sl.gk ? 'slab' : 'search'; save(); if (!sl.gk) toast('Pick the grade too.'); else mergeNamed(); } break;
    case 'confirm': if (sl) { sl.look = 'ok'; sl.how = 'confirmed'; save(); UI.view = 'slab'; mergeNamed(); } break;
    case 'mark': if (sl && sl.cid != null) return sendMark(sl.cid, +ds.v); return;
    case 'record': UI.recMsg = recWhyNot(); if (UI.recMsg) break; UI.modal = {kind: 'recshow', name: (S.rec && S.rec.name) || recName()}; break;   // the pop-up first (Show's name)
    case 'recshowgo': { const nm = ((($('recname') || {}).value) || '').trim() || recName(); UI.modal = null; render(); await recordShow(nm); return; }
    case 'newshowrec': { UI.modal = null; UI.recMsg = recWhyNot(); if (!UI.recMsg && await recordShow((S.rec && S.rec.name) || recName())) return act('newshowgo', {}); UI.tab = 'plan'; break; }   // not recorded: nothing is cleared, Buys says why
    case 'modalno': UI.modal = null; break;
    case 'npick': { const t = S.slabs[ds.id || UI.sheet]; if (t && (t.alt || []).length) UI.modal = {kind: 'npick', id: t.id}; break; }   // the tap (g36)
    case 'npickgo': {
      const m = UI.modal, t = m && m.kind === 'npick' ? S.slabs[m.id] : null, cid = +ds.v; UI.modal = null;
      if (!t || !D.cards[String(cid)]) break;
      const k = t.grader + ':' + t.cert, rd = READS.map.get(k), all = (t.look === 'ok' && t.cid != null ? [t.cid] : []).concat(t.alt || []);
      t.alt = all.filter(c => c !== cid); t.cid = cid; t.gk = (rd && rd.gk) || t.gk; t.look = t.gk ? 'ok' : 'manual'; t.how = 'pick'; t.rdWhy = null; t.cands = null; t.lookWhy = t.gk ? null : 'nf';
      if (rd) { READS.map.set(k, Object.assign({}, rd, {cid, how: 'pick', why: '', alt: t.alt})); readsSave(); }   // (until the collector's own word comes)
      save(); mergeNamed(); render();
      try { await alSend({type: 'npick', t: nextT(), g: t.grader, c: t.cert, cid}); toast('Remembered for this name.'); }
      catch (e) { const w = await sendWhy(e); toast(w ? 'Chosen on this phone, not sent: ' + w + '.' : 'Chosen on this phone (no signal: not remembered for the next slab yet).'); }
      return;
    }
    case 'modalbg': if (el && el.closest && el.closest('.modal')) return; UI.modal = null; break;
    case 'details': return detGo('list');
    case 'clc': return detGo('clc');                         // Show's own button for that page (g92): Back goes to Show
    case 'detpage': return detGo(ds.v);
    case 'detback': return detBack();
    case 'mpdot': case 'mppre': case 'mpset': return dtPerfTap(a, ds);   // Details > Model Performance
    case 'ivstep': case 'ivseg': case 'ivadd': case 'ivdel': case 'ivall': case 'ivshow': case 'ivreset': return ivTap(a, ds);   // Details > Investing
    case 'lkset': return dtSellTap(ds);                                   // Details > Likelihood To Sell
    case 'roistep': case 'roiset': case 'roiwarn': return dtTap(a, ds);   // the sliders of Details > ROI Per Slab
    case 'syncweb': return syncFromWebsite();
    case 'newshowgo': {                                  // the erase after this show's waiting slabs, then a clean phone
      if (UI.rec || VREAD.on) { UI.modal = null; render(); return recBusy(); }
      const t = nextT(), q = LS.get(SCANQ, []); q.push(['__clear__', t]); LS.set(SCANQ, q); LS.set('ssc-clear-asked', t);
      const b = baseState(); b.settings = S.settings; b.marks = S.marks; S = b; save(); UI.modal = null; UI.recMsg = null; UI.openTable = null; UI.sheet = null; UI.tcgForm = null; UI.tcgErr = ''; UI.addCert = ''; UI.find = '';
      scheduleScanSend(50); toast('New show started - scans.csv is being emptied.'); break;
    }
    case 'hold': s.hold = +ds.v; save(); planChanged('hold'); break;
    case 'ebmode': ebSet(ds.v); break;
    case 'eblook': if (sl) ebAsk(sl); return;
    case 'ebprice': { const r = sl && ebFound(sl), v = r && r.p > 0 ? ebMath(r)[ds.v === 'keep' ? 'keep' : 'ask'] : 0; if (v > 0) { sl.vp = v; sl.vpTxt = null; sl.vd = null; sl.mode = 'usd'; if (sl.st === 'new') sl.st = 'asked'; save(); } break; }
    case 'gate': s.gate = !s.gate; save(); planChanged('gate'); break;
    case 'order': s.order = ds.v === 'chance' ? 'chance' : 'money'; save(); planChanged('order'); break;
    case 'ebstore': case 'usestore': {                     // the store an eBay listing named -> the table's Vendor's eBay account, checked; checked already: its reasons are on the table's page
      const r = a === 'ebstore' && sl ? ebFound(sl) : null, u = r ? r.u : ds.v, T = tableOf(a === 'ebstore' ? sl && sl.t : UI.openTable); if (!u || !T) break;
      const had = T.ebay || '', same = had.toLowerCase() === String(u).toLowerCase();
      if (!same) { T.ebay = u; save(); if (had) toast('Table ' + T.n + '’s eBay account is now ' + u + ' (it was ' + had + ').'); }
      if (sellerOf(u) && a === 'ebstore') { UI.sheet = null; UI.test = false; if (UI.tab !== 'tables') cardsLeave('tables'); UI.tab = 'tables'; UI.openTable = T.id; render(); const b = $('seller-box'); if (b) b.scrollIntoView({block: 'center'}); return; }
      if (sellerOf(u)) break;
      sellerAsk(T, false); return;
    }
    case 'sellercheck': { const T = tableOf(UI.openTable); if (T) sellerAsk(T, !!ds.force); break; }
    case 'readsnow': return readsNow();
    case 'tcgopen': { const T = tableOf(UI.openTable); if (!T) break; if (!tcgName(T.tcg).s) { toast('Type the vendor’s TCGplayer store name first (or paste the store’s link).'); break; }
      const r = tcgOf(T.tcg); if (ds.again && r) T.tcgf = {pct: r.pct == null ? '' : String(r.pct), sales: r.sales + (r.sp ? '+' : ''), yrs: r.yrs == null ? '' : String(r.yrs), gold: !!r.gold, hobby: !!r.hobby, label: r.label || 'none'};
      UI.tcgForm = T.id; UI.tcgErr = ''; save(); break; }
    case 'tcgtog': { const T = tableOf(UI.openTable); if (T && (ds.v === 'gold' || ds.v === 'hobby')) { T.tcgf = T.tcgf || {}; T.tcgf[ds.v] = !T.tcgf[ds.v]; save(); } break; }
    case 'tcglabel': { const T = tableOf(UI.openTable); if (T) { T.tcgf = T.tcgf || {}; T.tcgf.label = ds.v === 'new' || ds.v === 'stale' ? ds.v : 'none'; UI.tcgErr = ''; save(); } break; }
    case 'tcgcancel': UI.tcgForm = null; UI.tcgErr = ''; break;
    case 'tcgcheck': { const T = tableOf(UI.openTable); if (T) tcgCheck(T); break; }
    case 'recline': { const k = ds.id + ':' + ds.v; if (HIST.sub[k]) delete HIST.sub[k]; else HIST.sub[k] = 1; LS.set(HIST_OPEN, HIST); break; }   // a record's To buy or Bought, open or shut
    case 'recslab': {                                      // one of its slabs: the sheet, as on Tables
      const w = await recWorld(ds.id).catch(() => null); if (!w || !w.S.slabs[ds.s]) return toast('This phone no longer has the details of that show, so its slabs cannot be opened.');
      UI.sheet = 'rec:' + ds.id + ':' + ds.s; UI.card = null; UI.picBig = false; UI.view = 'slab'; UI.q = ''; UI.pickGk = null; break;
    }
    case 'fold': if (ds.v !== 'rec' && ds.v !== 'mod') return; HIST[ds.v] = !HIST[ds.v]; LS.set(HIST_OPEN, HIST); if (ds.v === 'mod' && HIST.mod && !HMD.doc) hmdLoad(); break;   // History's two sections
    case 'hmdn': hmdSetN(HMD.n + (+ds.d || 0)); break;
    case 'hmdm': HMD.mo = HMD.mo === ds.v ? '' : ds.v; HMD.all = false; break;
    case 'hmdask': hmdOwn(); HMD.ask = ds.v; HMD.mo = ''; HMD.all = false; break;
    case 'hmdix': hmdOwn(); HMD.ix = hmdIx() ? 0 : 1; HMD.mo = ''; HMD.all = false; break;   // Your Ask Is Under, for History only
    case 'hmdall': HMD.all = !HMD.all; break;
    case 'hmdcard': cardsBuild(); cardSet(+ds.cid, ds.gk); Object.assign(UI, {sheet: null, view: 'slab', cardPick: false, picBig: false, q: '', pickGk: null}); break;   // a month's slab: its card's page, as from the Cards tab (g55)
    case 'hmdretry': HMD.st = 'idle'; break;
    case 'kinds': UI.modal = {kind: 'kinds'}; KST.note = ''; break;
    case 'kall': case 'knone': s.kinds = a === 'kall' ? kindMask(kindStats(), () => true) || 8191 : 0; KST.note = ''; save(); planChanged('kinds'); break;
    case 'ktick': {                                       // a tick (the kinds are picked by hand only, g59)
      const g = +ds.v; if (!(g >= 0 && g < 13)) break;
      KST.note = ''; s.kinds = (kMask() ^ (1 << g)) & 8191; save(); planChanged('kinds'); break;
    }
    case 'setslabs': s.slabs = setClamp('slabs', +ds.v || 10); save(); planChanged('slabs'); break;
    case 'slabshow': { UI.slabsHow = !UI.slabsHow; const b = $('sb-exp'), q = $('sb-how'); if (b) b.hidden = !UI.slabsHow; if (q) { q.textContent = UI.slabsHow ? 'Hide the Explanation' : 'How Is This Worked Out?'; q.setAttribute('aria-expanded', String(!!UI.slabsHow)); } return; }
    case 'bump': {
      const k = ds.k, d = +ds.d, step = {rng: 5, under: 0.5, bar: 5, slabs: 1, minSales: 1, minSales12: 6, minRoi: 1, recent: 1}[k];   // minRoi: steps of 1 (the Kinds pop-up, 2026-12-20; it was 5)
      KST.note = '';
      if (!step) break;
      const cur = +s[k] || 0;
      const nv = cur + d * step;
      s[k] = setClamp(k, nv); save(); if (k !== 'rng') planChanged(k); break;   // (the Range is this phone's own)
    }
    case 'reload': if (KEY) { loadData(KEY); return; } break;
    case 'appreload': clearTimeout(SAVE_T); LS.set(STATE_STORE, S); location.reload(); return;   // the box of a screen that could not be drawn
    case 'unlock': UI.unlock = true; DERR = ''; break;
    case 'skipunlock': UI.unlock = false; LS.set('ssc-seen', 1); break;
    case 'dounlock': {
      const pw = ($('pw') || {}).value || ''; if (!pw) return;
      UI.unlocking = true; renderOverlay();
      const k = await deriveKey(pw), ok = await loadData(k);
      UI.unlocking = false; if (ok) { UI.unlock = false; LS.set('ssc-seen', 1); toast('Unlocked - real slabs are priced now.'); }
      break;
    }
    case 'demo': if (UI.rec || VREAD.on) return recBusy(); demoLoad(); UI.tab = 'tables'; UI.openTable = null; break;
    case 'newshow': if (UI.rec || VREAD.on) return recBusy(); UI.modal = {kind: 'newshow'}; break;
    case 'rmrec': UI.modal = {kind: 'rmrec', id: ds.id}; break;
    case 'rmrecgo': { const m = UI.modal; UI.modal = null; if (m && m.kind === 'rmrec') { const nm = recRemove(m.id); render(); if (nm) toast('Removed ' + nm + '.'); return; } break; }
    case 'rmtable': if (VREAD.on || (UI.rec && UI.openTable === UI.recTable)) return; if (tableOf(UI.openTable)) UI.modal = {kind: 'rmtable', id: UI.openTable}; break;
    case 'rmtablego': {                                  // the table and its slabs off this phone; the next New table takes its number again if it was the last
      const m = UI.modal, T = m && m.kind === 'rmtable' ? tableOf(m.id) : null; UI.modal = null;
      if (!T) break;
      const ids = slabsArr().filter(sl => sl.t === T.id).map(sl => sl.id);
      ids.forEach(id => { delete S.slabs[id]; }); S.tables = S.tables.filter(t => t.id !== T.id); save();
      if (UI.sheet && !S.slabs[UI.sheet]) UI.sheet = null;
      if (UI.tcgForm === T.id) UI.tcgForm = null;
      UI.openTable = null; UI.tab = 'tables'; UI.addCert = '';
      render(); toast('Table ' + T.n + ' removed' + (ids.length ? ' with its ' + ids.length + ' slab' + (ids.length === 1 ? '' : 's') : '') + '.'); return;
    }
    default: return;
  }
  render();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  if (b.dataset.a === 'closebg' && e.target !== b) return;    // a tap inside the panel is not a tap on the backdrop
  act(b.dataset.a, b.dataset, e.target);
});
document.addEventListener('input', e => {
  const el = e.target, k = el.dataset && el.dataset.in; if (!k) return;
  const sl = openSl(), v = el.value;
  if (k === 'draftVendor') UI.draftVendor = v;
  else if (k === 'tableVendor') { const t = tableOf(UI.openTable); if (t) { t.vendor = v; save(); } }
  else if (k === 'tableEbay') { const t = tableOf(UI.openTable); if (t) { t.ebay = v.trim().replace(/^@/, ''); save(); } }
  else if (k === 'tableTcg') { const t = tableOf(UI.openTable); if (t) { t.tcg = v.trim(); save(); const a = $('tcg-go'); if (a) { if (tcgName(t.tcg).s) { a.href = tcgLink(t.tcg); a.target = '_blank'; a.rel = 'noopener'; } else a.removeAttribute('href'); } } }
  else if (k.startsWith('tcgf:')) { const t = tableOf(UI.openTable); if (t) { t.tcgf = t.tcgf || {}; t.tcgf[k.slice(5)] = v; save(); UI.tcgErr = ''; const er = $('tcg-err'); if (er) er.remove(); } }
  else if (k === 'addCert') UI.addCert = v;
  else if (k === 'find') { UI.find = v; const b = $('tables-body'), x = $('find-x'); if (b) { try { b.innerHTML = tablesBodyHtml(plan()); } catch (e) { b.innerHTML = '<div class="stack">' + drawErrHtml(e, 'The search') + '</div>'; } } if (x) x.hidden = !v; }
  else if (k === 'cq') { UI.cq = v; UI.cshow = 60; cardsPaint(); const x = $('cards-x'); if (x) x.hidden = !v; }
  else if (k === 'tdist') UI.tdist = v;
  else if (k === 'tnote') UI.tnote = v;
  else if (k === 'q') { UI.q = v; const r = $('results'); if (r) r.innerHTML = resultsHtml(v, UI.pickGk || (sl && sl.gk)); }
  else if (k.startsWith('set:')) { const f = k.slice(4); S.settings[f] = f === 'show' ? v : v; save(); renderTop(); renderTabs(); if (f !== 'show') { planChanged(f); slabsPaint(); } }
  else if (k.startsWith('num:')) { const f = k.slice(4), n = parseFloat(String(v).replace(/[%$\s]/g, '').replace(',', '.')); if (SET_LIM[f] && isFinite(n)) { S.settings[f] = setClamp(f, n); save(); renderTop(); renderTabs(); if (f !== 'rng') planChanged(f); slabsPaint(); const kb = $('k-btn'); if (kb) { kb.outerHTML = kindsRowHtml(); oneLine(); } if (UI.modal && UI.modal.kind === 'kinds') { KST.note = ''; kindsFill(); } } }
  else if (k === 'recname') { if (UI.modal) UI.modal.name = v; }
  else if (k === 'hmdN') { /* kept on leaving the box */ }
  else if ((k === 'pct' || k === 'usd') && recOn()) recType(recOn(), k, v);
  else if (k === 'pct' && sl) { const n = parseFloat(v.replace(',', '.')); if (isFinite(n)) { sl.vd = Math.max(0, Math.min(60, n)); sl.vp = null; sl.vpTxt = null; if (sl.st === 'new') sl.st = 'asked'; save(); paintSheetNumbers(); } }
  else if (k === 'usd' && sl) { const n = parseFloat(v.replace(/[$,\s]/g, '')); sl.vpTxt = v; sl.vp = isFinite(n) && n > 0 ? n : null; if (sl.vp != null) { sl.vd = null; if (sl.st === 'new') sl.st = 'asked'; } save(); paintSheetNumbers(); }
});
// leaving a box: tidy what it shows, but never redraw the screen under the finger (a redraw here would swallow the tap
// that moved the focus away - e.g. on Review right after typing a percent)
document.addEventListener('change', e => {
  const el = e.target;
  if (el && el.id === 'vid-in') { const f = el.files && el.files[0]; el.value = ''; if (f) readVideo(f); return; }
  const k = el.dataset && el.dataset.in; if (!k) return;
  const sl = openSl();
  if (k === 'pct' && sl) { const R = recOn(); el.value = (Math.round((R ? inRec(R.w, () => calc(sl)) : calc(sl)).db * 1000) / 10).toFixed(1); paintSheetNumbers(); }
  else if (k === 'cgr' || k === 'cgd') { UI[k] = el.value; UI.cshow = 60; cardsPaint(); }
  else if (k.startsWith('set:')) { renderTop(); renderTabs(); }
  else if (k === 'hmdN') { const n = Math.round(parseFloat(el.value)); hmdSetN(isFinite(n) ? n : HMD.n); render(); }
  else if (k.startsWith('num:') && SET_LIM[k.slice(4)]) { el.value = setTxt(k.slice(4)); renderTop(); renderTabs(); }   // left the box: the number as kept
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target) return;
  if (e.target.id === 'pw') act('dounlock', {});
  else if (e.target.id === 'recname' && UI.modal) { e.preventDefault(); act('recshowgo', {}); }   // Enter = Record
  else if (e.target.id === 'cards-q') { e.preventDefault(); e.target.blur(); }                       // Enter = the keyboard away, the list in view
  else if (/^(num:|hmdN$)/.test((e.target.dataset && e.target.dataset.in) || '')) { e.preventDefault(); e.target.blur(); }                       // Enter = done typing
  else if (e.target.dataset && e.target.dataset.in === 'addCert') { e.preventDefault(); act('addcert', {}); }                                    // Enter = Add
  else if (e.target.dataset && e.target.dataset.in === 'tableTcg') { e.preventDefault(); e.target.blur(); const a = $('tcg-go'); if (a) a.click(); }      // Enter = Check: the store opens
});
document.addEventListener('focusin', e => {             // a typed box (% under, bar, slabs to buy, min sales): its number selected, so typing replaces it
  const el = e.target; if (!el || !/^(num:|hmdN$)/.test((el.dataset && el.dataset.in) || '')) return;
  setTimeout(() => { try { el.select(); el.setSelectionRange(0, el.value.length); } catch (x) {} }, 30);
});
Object.defineProperty(window, 'SSC', {value: {get S() { return S; }, get D() { return D; }, calc, plan, certOf, addScan, numSet, detailOf, readImage, TEST, SCAN, VREAD, scanLink}});

/* ---------------- HOW THE MODEL DID (2026-12-10, the website's graded Forecasting box of the same name; Brett: "even though I'm going
   to be getting the Pixel 11, I would nonetheless like to incorporate these changes into the iPhone app") ----------------
   The website's History replay - graded_hist.bin, next to the website's page, opened with the same key - run with Show's plan:
   for each of the last N months, the slabs the model would have picked that month, knowing only what was known then (the
   market's level and the odds of each kind of line), bought the month after at that month's price at your % under less the
   shipping, sold your hold later; scored against the plan's predicted range (Show's Range), and the chance of
   profit against how many made one. Every grade (no Grading ticks here) and the file's $50 - $5,000; one copy a slab. Loaded
   only when the section is opened (about 3 MB since 2026-12-21: every candidate of every month). The same arithmetic as the
   website's (graded_fh.js fhgRows / fhgCell), so the two agree. */
async function hmdLoad() {
  if (HMD.st === 'loading') return;
  if (!KEY) { HMD.st = 'err'; HMD.err = 'Unlock the app first (Show tab).'; return render(); }
  HMD.st = 'loading'; render();
  try {
    const res = await fetch('../graded_hist.bin?t=' + Math.floor(Date.now() / 3600000), {cache: 'no-store'});
    if (!res.ok) throw new Error(res.status === 404 ? 'the replay is not on the site yet' : 'HTTP ' + res.status);
    const doc = await decryptGz(new Uint8Array(await res.arrayBuffer()), KEY);
    if (!doc || doc.v !== 3 || !doc.cands || !doc.tab) throw new Error('the replay on the site is from an older model');
    HMD.doc = doc; HMD.st = 'ok'; HMD.key = '';
  } catch (e) { HMD.st = 'err'; HMD.err = String(e.message || e); }
  if (UI.tab === 'hist') render();
}
/* SINCE 2026-12-21 (g92, as the website's graded_fh.js fhgRows / fhgCell; Brett: "what cards are being selected? ... I would prefer
   that it's as accurate as possible and more representative"): a month is measured on EVERY slab that qualified, not on the top
   of one list - the replay file holds every candidate now. hmdRows: the slabs that passed Show's plan that month, in buy order.
   hmdCell: 200 baskets bought AS FOUND - the qualifying slabs in a random order, one copy each, no slab over twice the average
   (capital x 2 / Slabs to buy), until the money is gone; the month's actual is their average, with an unlucky and a lucky
   basket (the 10% and 90% points); its prediction the slabs' middle outcomes added up; its range and the plan's chance the
   draws of the first four baskets averaged. The same seeds and loops as the website's, so the two agree. */
/* THE CL PRICE - CL VALUE GAP IN THE REPLAY (2026-12-25, g71; Brett: "is this total roi change incorporated into history yet. If
   not can we have it so"). Until here a month was bought at your % under the CL PRICE and Min ROI was held against the kind's
   ROI: the file held no values. It has two more figures a slab now: where the CL Value stood as the month it is bought in ended
   - that month's last sale (Card Ladder's own values are on file since 2026-10-29 only; the last sale is within 2% of the
   value in 8 of 10) - over the price, and the price check's mark on that month's sales. So a slab is bought as calc() buys one
   today: your % under the VALUE (out = what leaves your pocket), its chance, net and ROI read from the going price (go, dg: the
   % out is under it), Min ROI on its TOTAL ROI; its result is what the slab's price really was a hold later, after the fee,
   on that same outlay (dp: the % out is under the CL price). A file from before has neither: value = price, as it was. */
// the median, or the sales moved by the index as that month ended (g84): c[19..23] the last five sales one by one over the price x 1000, c[24..28]
// what the index had done to each x 1000 (0: not known - the sale as it sold)
// (since g86 without a sale far from that month's CL price: the next one takes its place; fewer than two left: the value)
const hmdFar = (c, n) => { for (let i = 0; i < n; i++) if (c[19 + i] > 0 && farSale(c[19 + i], 1000)) return true; return false; };
function hmdMid(c, P) {
  const V = [], cut = hmdFar(c, P.nr); for (let i = 0; i < 5 && V.length < P.nr; i++) if (c[19 + i] > 0 && !farSale(c[19 + i], 1000)) V.push(c[19 + i] * (P.ix && c[24 + i] > 0 ? c[24 + i] / 1000 : 1));
  return V.length > (cut ? 1 : 0) ? midSales(V, P.med) : 0;
}
function hmdBuy(c, P) {
  const std = c[2], val = c.length > 13 && c[13] > 0 ? std * c[13] / 1000 : std, av = P.nr > 1 && c.length > 18 ? c.length > 28 && (P.med || P.ix || hmdFar(c, P.nr)) ? hmdMid(c, P) : c[13 + P.nr] : 0;   // av: the average of the last P.nr sales as that month ended (c[15..18]: 2, 3, 4, 5), x 1000 of the price; 1, or a file from before: the value
  const out = (P.nr === 0 ? std : av > 0 ? std * av / 1000 : val) * (1 - P.disc), go = c.length > 13 ? goingOf(std, P.nr > 1 && av > 0 ? std * av / 1000 : val, c[14] === 2 ? 'hi' : c[14] === 1 ? 'lo' : '') : std;   // (since g85 moved toward what the ask is under, as on a slab)
  return {std, val, out, buy: out - P.ship, go, dg: 1 - out / go, dp: 1 - out / std};
}
const hmdReal = r => netOf(r.std, r.y, r.dp);              // what it really made: the price a hold later, less the fee, less the outlay
const HMD_B = 200, HMD_K = 4;
/* SPIKE-FLAGGED SLABS ARE LEFT OUT (g94, 2026-12-29; card-data research E204, notes/43; Brett: "I'm okay with the other things").
   The replay file carries, for every slab of every month, the Spike Check's light AS OF THE 15TH OF THE MONTH IT IS BOUGHT IN (c[29]:
   0 clear or not judged, 1 amber, 2 red, null: no lights on file for that month; the site build's spike_past.py; doc.spk.asof names
   the day). A slab with a light is not bought. Why out and not cut: at his ask (flags ignored) clear slabs made money 75% of the
   time, amber 57%, red 40%, and of the amber slabs that still cleared Min ROI after a 10% cut only 44% did - the predicted ROI of a
   lit slab means nothing, because under the median of its last sales the ask itself stands at the spike. The Price Check's mark keeps
   its cut (hmdBuy): a marked slab that still clears made money as often as a clean one (72% against 75%). His plan, 2 months: +19.0%
   and 23 of 29 months before, +19.8% and 25 of 29 with the lights; the month bought in October 2026's wave, 1 month: -17.2% -> -8.1%.
   A replay file from before has no lights: nothing is left out, and the month's list says nothing of them. */
const hmdHasSpk = () => hmdLen() > 29;
function hmdRows(doc, mi, h, P) {
  const tabs = (doc.tab[mi] || [])[h - 1] || [], qd = {qs: doc.qs}, cap = doc.cap || FC_P_CAP, rows = [], fun = [0, 0, 0, 0, 0];   // fun: the replay's slabs that month ($50 to $5,000, a price then and the month after), with the sales minimums met, not beyond the history, of a ticked kind, without a spike light
  for (const c of doc.cands[mi] || []) {
    const m = hmdBuy(c, P), {std, buy} = m; if (!(buy > 0)) continue;
    fun[0]++;
    if (P.minS > 0 && !(c[10] != null && c[10] >= P.minS)) continue;
    if (P.minS12 > 0 && c.length > 11 && !(c[11] >= P.minS12)) continue;   // the 12 months to that month (2026-12-19; an older replay file has no count)
    fun[1]++;
    const v = c[3], fl = v >> 14; if (fl & 256) continue;   // beyond the history as it read that month
    fun[2]++;
    const g = (v >> 10) & 15, grid = tabs[g]; if (!grid) continue;
    if (P.hand && !((P.kinds >> g) & 1)) continue;        // Kinds, by hand: only the ticked kinds, as the line read that month
    fun[3]++;
    if (c.length > 29 && c[29] > 0) continue;             // an amber or red Spike Check as of the month it is bought in
    fun[4]++;
    const t = [grid[0], grid.slice(1)], en = netOf(m.go, draw(qd, t, 0.5), m.dg);
    if (P.roi && !(en / m.out >= P.minR - 1e-9)) continue;   // Show's Min ROI, on the slab's own Total ROI
    const y = c[4 + h - 1];
    rows.push({cid: c[0], li: c[1], std, buy, go: m.go, dg: m.dg, dp: m.dp, en, t, pct: (v & 1023) === 1023 ? -1 : (v & 1023) / 1000, p: Math.min(cap, 1 - cdf(qd, t, (1 - m.dg) / (1 - FEE) - 1)), y: y == null ? null : y / (doc.yscale || 1000)});
  }
  const byChance = (a, b) => Math.round(b.p * 100) - Math.round(a.p * 100) || b.pct - a.pct || b.std - a.std;
  rows.sort(P.order === 'chance' ? byChance : (a, b) => Math.round(b.en / (b.buy + P.ship) * 1000) - Math.round(a.en / (a.buy + P.ship) * 1000) || byChance(a, b));   // buy order: for the list only - the baskets are bought as found
  return {elig: rows.filter(r => r.p >= P.bar), gated: !!(P.gate && !doc.up[mi]), fun, spk: (doc.cands[mi] || []).some(c => c.length > 29 && c[29] != null)};   // spk: this month has lights on file
}
function hmdBasket(doc, picks, P, n = 500) {             // graded_fc.js fcgMonteCarlo / fcgBasket: the range and the chance of [{q, go, dg, t}]
  let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const Phi = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
  const qd = {qs: doc.qs}, wm = Math.sqrt(FC_RHO), wo = Math.sqrt(1 - FC_RHO), tot = new Float64Array(n);
  for (let k = 0; k < n; k++) { const zm = gauss(); let s = 0; for (const r of picks) { const u = Math.min(0.9995, Math.max(0.0005, Phi(wm * zm + wo * gauss()))); s += r.q * netOf(r.go, draw(qd, r.t, u), r.dg); } tot[k] = s; }
  const a = Array.from(tot).sort((x, y) => x - y), at = p => a[Math.min(n - 1, Math.floor(p * n))];
  return {lo: at(1 - P.c), hi: at(P.c), wlo: at(1 - SET_LIM.rng[1] / 100), whi: at(SET_LIM.rng[1] / 100), p: Math.min(doc.cap || FC_P_CAP, a.filter(v => v > 0).length / n)};   // wlo, whi: at the widest Range there is, for the drawing's scale
}
function hmdCell(doc, mi, h, P) {
  const R = hmdRows(doc, mi, h, P), E = R.gated ? [] : R.elig, n = E.length, c = {n, gated: R.gated, rows: E, fun: R.fun, spk: R.spk};
  if (!n) return c;
  let seed = (mi * 7919 + h * 104729 + 12345) >>> 0; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; };
  const minBuy = E.reduce((m, r) => Math.min(m, r.buy), Infinity), per = P.cap * P.share, idx = E.map((_, i) => i), B = [], sims = [];
  c.per = per; c.over = E.filter(r => r.buy > per).length;
  for (let b = 0; b < HMD_B; b++) {                      // one basket: the qualifying slabs as found (a random order), until the money is gone
    let left = P.cap, k = 0, out = 0, pn = 0, an = 0, outP = 0, np = 0; const pk = b < HMD_K ? [] : null;
    for (let i = 0; i < n && left >= minBuy; i++) {
      const j = i + Math.floor(rnd() * (n - i)), x = idx[i]; idx[i] = idx[j]; idx[j] = x;
      const r = E[idx[i]], q = Math.min(Math.floor(per / r.buy), 1, Math.floor(left / r.buy)); if (!(q > 0)) continue;
      left -= q * r.buy; k += q; out += q * (r.buy + P.ship); pn += q * r.en;
      if (r.y != null) { np += q; outP += q * (r.buy + P.ship); an += q * hmdReal(r); }
      if (pk) pk.push({q, go: r.go, dg: r.dg, t: r.t});
    }
    if (!k) continue;
    B.push({k, out, pn, an: np ? an : null, roi: np && outP ? an / outP : null});
    if (pk && pk.length) sims.push(hmdBasket(doc, pk, P));
  }
  if (!B.length) { c.n = 0; c.dear = n; c.rows = []; return c; }   // nothing fits the most a slab may take
  const avg = (L, f) => L.reduce((s, x) => s + f(x), 0) / L.length, at = (a, p) => a[Math.min(a.length - 1, Math.floor(p * a.length))];
  Object.assign(c, {bn: avg(B, x => x.k), out: avg(B, x => x.out), exp: avg(B, x => x.pn)});
  if (sims.length) Object.assign(c, {lo: avg(sims, x => x.lo), hi: avg(sims, x => x.hi), wlo: avg(sims, x => x.wlo), whi: avg(sims, x => x.whi), p: avg(sims, x => x.p)});
  const Rb = B.filter(x => x.an != null);
  if (Rb.length) { const nets = Rb.map(x => x.an).sort((a, b) => a - b); Object.assign(c, {act: avg(Rb, x => x.an), roi: avg(Rb, x => x.roi), alo: at(nets, 0.1), ahi: at(nets, 0.9), won: Rb.filter(x => x.an > 0).length / Rb.length}); }
  return c;
}
/* YOUR ASK IS UNDER, ON HISTORY ALONE (g80, 2026-12-25). Brett: "We could have a toggle for basing the model off of CL values versus
   CL price ... I wouldn't use it in the field. But it would be nice to see and compare how the model performs"; asked where, "having the
   toggle on history would make sense" (on Show it would move the offers). P.nr says what the ask is under: 1 the CL value, 2 to 5 the
   average of that many last sales, 0 the CL price. It starts at Show's own (Recent Sales to Use), a tap changes History only, for as long
   as the app is open and Show's stays as it was; nothing is saved. What a slab is expected to sell for (goingOf) follows it since g85; under the CL price it is moved toward the value.
   Side by Side runs the three, one after another once the one on view stands (hmdCmpNext); HMD.runs keeps them until a setting changes. */
// g84: the median beside the average, and the index on or off for both (HMD.ix; none: Show's). An ask is {nr, med, ix}.
const hmdAskN = () => recentN() > 1 ? recentN() : 5, hmdSig = () => [recentN(), recentMed(), recentIdx()].join();
const hmdOwn = () => { if (HMD.askN !== hmdSig()) { HMD.ask = ''; HMD.ix = null; HMD.askN = hmdSig(); } };   // Show changed since the last tap here: it starts from Show's again
const hmdLen = () => (HMD.doc.cands.find(c => c.length) || [[]])[0].length, hmdHasAsk = () => hmdLen() > 18, hmdHasMed = () => hmdLen() > 28;   // an older replay file has no averages, or no sales one by one
const hmdIx = () => !hmdHasMed() ? 0 : HMD.ix != null && HMD.askN === hmdSig() ? HMD.ix : recentN() > 1 && recentIdx() ? 1 : 0;
const hmdAsks = () => { const n = hmdAskN(), ix = hmdIx(); return [['value', 'CL Value', {nr: 1, med: 0, ix: 0}], ['avg', 'Avg of ' + n, {nr: n, med: 0, ix}]].concat(n > 2 && hmdHasMed() ? [['med', 'Median of ' + n, {nr: n, med: 1, ix}]] : [], [['price', 'CL Price', {nr: 0, med: 0, ix: 0}]]); };
const hmdShow = () => { const n = recentN(); return hmdAsks().find(q => q[0] === (n < 2 ? 'value' : recentMed() && n > 2 && hmdHasMed() ? 'med' : 'avg')); };
const hmdNow = () => HMD.ask && HMD.askN === hmdSig() && hmdAsks().find(q => q[0] === HMD.ask) || hmdShow(), hmdAsk = () => hmdNow()[2];
function hmdPlan(ask = hmdAsk()) {                         // Show's variables as the replay takes them; key: what a run stands for; fam: the same for the three asks
  const doc = HMD.doc, s = S.settings, h = Math.max(1, +s.hold || 0);
  const P = {cap: numSet('capital'), disc: (+s.under || 0) / 100, ship: numSet('ship'), share: Math.min(1, 2 / slabsN()), bar: kHand() ? 0 : Math.min(capOf(D && D.fc), (+s.bar || 0) / 100), hand: kHand(), kinds: kHand() ? kMask() : 0,
             minR: minRoiOf(), roi: roiTest(), minS: Math.max(0, +s.minSales || 0), minS12: Math.max(0, +s.minSales12 || 0), nr: ask.nr, med: ask.med, ix: ask.ix, gate: !!s.gate, order: s.order === 'chance' ? 'chance' : 'money', c: rngC()}, k = p => JSON.stringify(p) + '|' + h + '|' + HMD.n + '|' + doc.t;
  return {P, h, N: Math.min(HMD.n, doc.months.length), key: k(P), fam: k(Object.assign({}, P, {nr: -1, med: 0, ix: 0}))};
}
function hmdRun(ask) {                                    // the last N months at Show's plan; kept until the plan or N changes. ask: one of Side by Side's, beside the one on view
  const {P, h, N, key, fam} = hmdPlan(ask), doc = HMD.doc, side = ask != null, done = o => { HMD.runs[key] = o; if (!side) { HMD.key = key; HMD.res = o; } return o; };
  if (!HMD.key || HMD.fam !== fam) { HMD.runs = {}; HMD.fam = fam; }
  if (HMD.runs[key]) return done(HMD.runs[key]);
  const M = doc.months.length, o = {N, h, P, rows: [], k: 0, at: 0, slabs: 0, prof: 0, pSum: 0, pr: 0, ar: 0, won: 0, pp: 0, kp: 0, mWon: 0};
  for (let mi = M - 1; mi >= M - N; mi--) {
    const c = hmdCell(doc, mi, h, P), row = Object.assign({mi, m: doc.months[mi], lv: (doc.lv || [])[mi], first: !!(doc.first && doc.first[mi])}, c);
    o.rows.push(row);
    if (!row.n) continue;
    if (mi + 1 + h > M - 1) { row.pend = true; row.act = null; continue; }
    if (row.act == null) { row.noprice = true; continue; }
    o.k++; if (row.lo != null && row.act >= row.lo) o.at++;
    o.pr += row.out ? row.exp / row.out : 0; o.ar += row.roi || 0;
    if (row.p != null) { o.kp++; o.pp += row.p; o.won += row.won; }
    if (row.act > 0) o.mWon++;                             // the month's slabs together made a profit (its average basket)
    Object.assign(row, {sn: 0, sw: 0, sp: 0});             // its slabs one by one: with a result, made a profit, the chances added up
    for (const r of row.rows) { if (r.y == null) continue; row.sn++; row.sp += r.p; if (hmdReal(r) > 0) row.sw++; }
    o.slabs += row.sn; o.prof += row.sw; o.pSum += row.sp;
  }
  return done(o);
}
function hmdSetN(n) { HMD.n = Math.max(1, Math.min(HMD.doc ? HMD.doc.months.length : 600, n)); HMD.mo = ''; HMD.all = false; LS.set(HMD_N, HMD.n); }
/* HOW IT LOOKS (g48, redrawn g49, 2026-12-23, over mocks with Brett; the name on the screen is How The Model Performs). It follows
   Show ("make a note on the top that it's referencing variables in the show tab"); its only box is the months. The months that
   profited with a bar; a table of predicted against actual; the list of symbols; one line a month ("June26"): predicted, the
   range as a band with the predicted line and the result's dot, actual. No in range / below tags ("self evident"): the dot
   says it - green a profit, yellow a loss inside the range, red a loss below it; the number stays red for any loss. Gone: the
   notes on a whole plan against one slab and on hindsight, with the stars. A tap opens the month (g52, over a mock: "how we can
   make that description look better?"): how it was measured in one line, a table of predicted against actual, "Why N Slabs" -
   how many were left after each of Show's settings (hmdRows' fun) -, then every slab. */
const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const foldHead = (k, title, sub) => '<button class="hmdhead" data-a="fold" data-v="' + k + '" aria-expanded="' + (HIST[k] ? 'true' : 'false') + '"><b class="foldt">' + title + '</b><span class="small muted">' + sub + ' <span aria-hidden="true">' + (HIST[k] ? '▴' : '▾') + '</span></span></button>';
function hmdCmpHtml() {                                  // Side by Side: what really happened under each of the three asks, the one on view marked
  const now = hmdNow()[0], R = hmdAsks().map(a => [a, HMD.runs[hmdPlan(a[2]).key]]), pc = v => Math.round(v * 100) + '%', ks = new Set(R.filter(q => q[1]).map(q => q[1].k));
  hmdCmpNext();
  return '<div class="hsec" id="hmd-cmp"><div class="spread"><span class="label">Side by Side</span><span class="small muted">Actual Results' + (hmdIx() ? ' · Index On' : '') + '</span></div><div class="hcmp">' + ['Ask Under', 'Avg ROI', 'Months', 'Chance'].map(h => '<b>' + h + '</b>').join('') +
    R.map(([a, o]) => { const on = a[0] === now ? ' class="on"' : '', c = t => '<span' + on + '>' + t + '</span>'; return c(a[1]) + (!o ? c('…') + c('…') + c('…') : !o.k ? c('-') + c('-') + c('-') : c('<i class="' + (o.ar > 0 ? 'kup' : 'kdn') + '">' + sPct(o.ar / o.k) + '</i>') + c(o.mWon + ' of ' + o.k) + c(o.kp ? pc(o.won / o.kp) : '-')); }).join('') + '</div>' +
    (ks.size > 1 ? '<p class="note" style="margin:6px 0 0">A month where no slab passed is not counted.</p>' : '') + (hmdIx() ? '<p class="note" style="margin:6px 0 0">The index only moves the average and the median. A sale with no index on file counts as it sold.</p>' : '') + '</div>';
}
function hmdCmpNext() {                                    // the next of the three that is not worked out yet, after the screen has been drawn; then the table alone again
  if (HMD.cbusy) return; const next = () => hmdAsks().find(a => { const k = hmdPlan(a[2]).key; return !HMD.runs[k] && HMD.bad !== k; }); if (!next()) return;
  HMD.cbusy = true;
  setTimeout(() => { HMD.cbusy = false; if (!HMD.doc || UI.tab !== 'hist' || !HIST.mod || HMD.key !== hmdPlan().key) return;   // left, or a setting changed: drawn again, it starts again
    const a = next(); if (!a) return; try { hmdRun(a[2]); } catch (e) { HMD.bad = hmdPlan(a[2]).key; }
    const el = $('hmd-cmp'); if (el) el.outerHTML = hmdCmpHtml(); }, 60);
}
function hmdHtml() {
  const N = HMD.doc ? Math.min(HMD.n, HMD.doc.months.length) : HMD.n, s = S.settings, sh = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
  const head = foldHead('mod', 'How The Model Performs', 'Last ' + N + ' Month' + (N === 1 ? '' : 's')), wrap = t => '<div class="card stack hmd" id="hist-mod" style="gap:10px">' + head + t + '</div>';
  if (!HIST.mod) return wrap('');
  if (!HMD.doc) { if (HMD.st === 'idle') setTimeout(hmdLoad, 0); return wrap(HMD.st === 'err' ? '<div class="warnbox">Could not load the replay: ' + esc(HMD.err) + '</div><button class="btn sm" data-a="hmdretry">Try again</button>' : '<p class="note" style="margin:0">Loading the months…</p>'); }
  const now = hmdNow()[0], own = now === hmdShow()[0] && (now === 'value' || now === 'price' || hmdIx() === (recentIdx() ? 1 : 0)), top = '<p class="note" style="margin:0" id="hmd-cap">Uses your settings on the Show tab' + (own ? '.' : ', except your ask: Show has it under ' + askOn() + (recentN() > 1 && recentIdx() ? ', With Index' : '') + '.') + (+s.hold ? '' : ' No hold has nothing to look back on, so this shows a 1-month hold.') + (hmdHasSpk() ? ' Spike-flagged slabs are left out.' : '') + '</p>' +
    '<div class="frow hmdtop"><span>Months to Look Back</span><span class="minis"><button class="minibtn" data-a="hmdn" data-d="-1" aria-label="Fewer months">−</button>' +
      '<input class="input minin" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" value="' + N + '" data-in="hmdN" aria-label="Months to look back"><button class="minibtn" data-a="hmdn" data-d="1" aria-label="More months">+</button></span></div>' +
    (hmdHasAsk() ? '<div class="field hask"><span>Your Ask Is Under</span><div class="seg" role="group" aria-label="Your ask is under">' + hmdAsks().map(a => '<button class="' + (a[0] === now ? 'on' : '') + '" data-a="hmdask" data-v="' + a[0] + '" aria-pressed="' + (a[0] === now) + '">' + a[1] + '</button>').join('') + '</div></div>' : '') +
    (hmdHasMed() ? '<div class="frow hmdtop hixrow"><span>Adjust Sales by Index</span><button class="btn" style="min-width:76px" data-a="hmdix" aria-pressed="' + !!hmdIx() + '">' + (hmdIx() ? 'On' : 'Off') + '</button></div>' : '');
  const {key, fam} = hmdPlan();
  if (HMD.key !== key && HMD.key && HMD.fam === fam && HMD.runs[key]) hmdRun();   // switched to one that is worked out already
  if (HMD.key !== key) {                                  // the months are worked out after the screen says so, not while it stands still
    if (HMD.bad === key) return wrap(top + '<div class="warnbox">The months could not be worked out.</div>');
    if (!HMD.busy) { HMD.busy = true; setTimeout(() => { try { hmdRun(); } catch (e) { HMD.bad = key; } HMD.busy = false; if (UI.tab === 'hist') render(); }, 40); }
    return wrap(top + '<p class="note" style="margin:0" id="hmd-wait">Working out the months…</p>');
  }
  const o = HMD.res, doc = HMD.doc, line = (lab, p, a, c) => '<span>' + lab + '</span><span class="r">' + p + '</span><b class="r' + (c || '') + '">' + a + '</b>';
  const boxes = !o.k ? '<p class="note" style="margin:0">No month with a result in this stretch yet.</p>' :
    '<div class="hsec" id="hmd-won"><div class="spread"><span><b class="hbig">' + o.mWon + ' of ' + o.k + '</b> <span class="muted">Months Profited</span></span><b class="' + (o.mWon * 2 >= o.k ? 'kup' : 'kdn') + '">' + sh(o.mWon, o.k) + '</b></div>' +
      '<div class="hwon"><i style="width:' + (o.mWon / o.k * 100).toFixed(1) + '%"></i></div></div>' +
    '<div class="hsec htab" id="hmd-boxes"><span></span><span class="r hh">Predicted</span><span class="r hh">Actual</span>' +
      line('Average ROI per ' + o.h + '-Month Hold', sPct(o.pr / o.k), sPct(o.ar / o.k), o.ar > 0 ? ' kup' : ' kdn') +
      line('Chance the Plan Profits', o.kp ? Math.round(o.pp / o.kp * 100) + '%' : '-', o.kp ? Math.round(o.won / o.kp * 100) + '%' : '-') +
      line('Slabs That Profited', sh(o.pSum, o.slabs), sh(o.prof, o.slabs)) +
      line('Months in or Above Range', Math.round(o.P.c * 100) + '%', sh(o.at, o.k)) + '</div>';
  // THE SCALE stands still when the Range changes (g49): it is drawn wide enough for the widest one (95%), so a narrower Range looks narrower
  let a = 0, b = 0; for (const r of o.rows) if (r.n && r.out > 0) for (const v of [r.exp / r.out, r.wlo == null ? null : r.wlo / r.out, r.whi == null ? null : r.whi / r.out, r.act == null ? null : r.roi]) if (v != null && isFinite(v)) { a = Math.min(a, v); b = Math.max(b, v); }
  const pad = (b - a || 0.1) * 0.04; a -= pad; b += pad; const X = v => ((v - a) / (b - a) * 100).toFixed(1);
  const lvCol = {green: 'var(--gr)', amber: 'var(--am)', red: 'var(--rd)'}, dot = c => '<i class="hdot" style="background:var(--' + c + ')"></i>';
  const legend = '<div class="hsec hlegs" id="hmd-legend"><div class="hleg"><span><i class="hband"></i> Range</span><span><i class="hpred"></i> Predicted</span></div>' +
    '<div class="hleg"><span>' + dot('gr') + ' Profit</span><span>' + dot('am') + ' Loss, Inside Range</span><span>' + dot('rd') + ' Loss, Below Range</span></div>' +
    '<div class="hleg"><span>' + dot('gr') + dot('am') + dot('rd') + ' Market That Month, by the Month’s Name</span></div></div>';
  const rows = o.rows.map(r => {
    const nm = (MONS[+String(r.m).slice(5, 7) - 1] || '?') + ' ' + String(r.m).slice(2, 4), open = HMD.mo === r.m && r.n;
    const none = !r.n ? (r.gated ? 'Market Red: No Plan' : r.dear ? r.dear + ' Qualified, Each Over the Most One Slab May Take' : 'Nothing Cleared Your Plan') : r.pend ? 'Still Holding' : r.noprice ? 'No Price at the End' : '';
    const res = none ? '' : r.roi > 0 ? 'gr' : r.lo != null && r.act >= r.lo ? 'am' : 'rd';   // a loss the range had allowed for is yellow (Brett, g49)
    const mid = none ? '<span></span><span class="small muted hnone">' + none + '</span>' : '<span class="hn muted">' + sPct(r.exp / r.out) + '</span><span class="htrack"><i class="hzero" style="left:' + X(0) + '%"></i>' + (r.lo == null ? '' : '<i class="hband" style="left:' + X(r.lo / r.out) + '%;width:' + (X(r.hi / r.out) - X(r.lo / r.out)).toFixed(1) + '%"></i>') +
      '<i class="hpred" style="left:' + X(r.exp / r.out) + '%"></i><i class="hdot" style="left:' + X(r.roi) + '%;background:var(--' + res + ')"></i></span><b class="hn ' + (r.roi > 0 ? 'kup' : 'kdn') + '">' + sPct(r.roi) + '</b>';
    return '<div class="hmdrow"><button class="hmo" data-a="hmdm" data-v="' + esc(r.m) + '"' + (r.n ? ' aria-expanded="' + (open ? 'true' : 'false') + '"' : ' disabled') + '><span class="hname"><i class="hdot" style="background:' + (lvCol[r.lv] || 'var(--mu)') + '" title="market ' + esc(r.lv || '?') + '"></i>' + nm + '</span>' + mid + '</button>' + (open ? hmdMonth(doc, r, o.P) : '') + '</div>';
  }).join('');
  return wrap(top + boxes + (hmdHasAsk() ? hmdCmpHtml() : '') + legend + '<div id="hmd-months"><div class="hmo hh"><span>Month</span><span class="hn">Predicted</span><span style="text-align:center">Range</span><span class="hn">Actual</span></div>' + rows + '</div>');
}
function hmdMonth(doc, r, P) {                             // a month opened: how it was measured, predicted against actual, why so many slabs, every slab
  const nf = v => Number(v || 0).toLocaleString('en-US'), sh = (a, b) => b ? Math.round(a / b * 100) + '%' : '-', L = HMD.all ? r.rows : r.rows.slice(0, 10), done = !r.pend && !r.noprice;
  const col = v => v > 0 ? ' kup' : v < 0 ? ' kdn' : '', line = (lab, p, a, c) => '<span>' + lab + '</span><span class="r">' + p + '</span><b class="r' + (c || '') + '">' + a + '</b>';
  const bn = Math.max(1, Math.round(r.bn || 0)), pAll = r.rows.reduce((s, x) => s + x.p, 0), f = r.fun || [r.n, r.n, r.n, r.n, r.n];
  const how = '<div class="hmhow" id="hm-how">' + HMD_B + ' Random Baskets of ' + money(P.cap) + ' · About ' + bn + ' Slab' + (bn === 1 ? '' : 's') + ' Each</div><div class="hmhow" id="hm-paid">All Paid ' + pctS(P.disc, P.disc * 100 % 1 > 0.001 ? 1 : 0) + ' Under ' + (P.nr > 1 ? askWord(P.nr, P.med) + (P.ix ? ', With Index' : '') : (doc.cands[r.mi][0] || []).length > 13 && P.nr ? 'CL Value' : 'CL Price') + ' That Month</div>';
  const tab = '<div class="htab hmt" id="hm-tab"><span></span><span class="r hh">Predicted</span><span class="r hh">Actual</span>' +
    line('Net Profit', signed(r.exp), done ? signed(r.act) : '-', done ? col(r.act) : '') +
    line('Chance the Plan Profits', r.p == null ? '-' : Math.round(r.p * 100) + '%', done && r.won != null ? Math.round(r.won * 100) + '%' : '-') +
    line('Slabs That Profited', done ? sh(r.sp, r.sn) : sh(pAll, r.rows.length), done ? sh(r.sw, r.sn) : '-') +
    (r.lo == null ? '' : '<span class="hfull"><span>Range (' + Math.round(P.c * 100) + '%)</span><span>' + sPct(r.lo / r.out) + ' to ' + sPct(r.hi / r.out) + '</span></span>') + '</div>';
  const fun = [['Priced $' + KBAND[0] + ' to $' + KBAND[1].toLocaleString('en-US') + ' That Month', f[0]], ['Met Your Sales Minimums', f[1]], ['Not Beyond History', f[2]], ['In Your Kinds', f[3]]].concat(r.spk && f.length > 4 ? [['No Spike Light', f[4]]] : [], [[P.roi ? 'Total ROI ' + pctS(P.minR, P.minR * 100 % 1 ? 1 : 0) + ' or More' : 'Chance ' + pctS(P.bar) + ' or More', r.n]]);
  const why = '<div class="hmwhy" id="hm-why"><span class="label">Why ' + nf(r.n) + ' Slab' + (r.n === 1 ? '' : 's') + '</span>' +
    fun.map((x, i) => '<div class="kfr"><span>' + x[0] + '</span><span>' + nf(x[1]) + '</span></div><div class="kbar' + (i === fun.length - 1 ? ' pick' : '') + '"><i style="width:' + (f[0] > 0 ? Math.max(0.8, x[1] / f[0] * 100).toFixed(1) : 0) + '%"></i></div>').join('') +
    (r.over ? '<div class="hmhow">' + nf(r.over) + ' of the ' + nf(r.n) + ' Cost Over ' + money(r.per) + ' a Slab · Not Bought</div>' : '') +
    (hmdHasSpk() && !r.spk ? '<div class="hmhow" id="hm-nospk">No Spike Lights on File for This Month · None Left Out</div>' : '') + '</div>';
  return '<div class="hmdslabs">' + how + tab + why +
    '<div class="spread hmlist"><span class="label">Every Slab That Passed</span><span class="small muted">' + (done ? 'Predicted → Actual' : 'Predicted') + '</span></div>' +
    '<div class="hslist">' + L.map(p => { const c = D && D.cards[String(p.cid)], gk = (doc.lines || [])[p.li], nm = (c ? c[0] : 'card ' + p.cid) + (gk ? ' · ' + gkLabel(gk) : ''), real = p.y == null || !done ? null : hmdReal(p);
      const T = c && gk ? 'button' : 'div';               // (a card this phone's data no longer has: its line only)
      return '<' + T + ' class="hsl"' + (c && gk ? ' data-a="hmdcard" data-cid="' + p.cid + '" data-gk="' + esc(gk) + '"' : '') + '><span class="hsln">' + esc(nm) + '</span><span class="hslv">' + signed(p.en) + (real == null ? (done ? ' → -' : '') : ' → <b class="' + (real > 0 ? 'kup' : 'kdn') + '">' + signed(real) + '</b>') + '</span><span class="muted" aria-hidden="true">' + (c && gk ? '›' : '') + '</span></' + T + '>'; }).join('') + '</div>' +
    (r.rows.length > 10 ? '<button class="btn sm" data-a="hmdall" style="margin-top:6px">' + (HMD.all ? 'Show the First 10' : 'Show All ' + nf(r.rows.length) + ' Slabs') + '</button>' : '') + '</div>';
}
/* THE RECORDS (g48; g49: To buy and Bought, each opening its slabs - A RECORDED SHOW, OPENED has the rules). A show: its name and
   day, what was scanned, how far its hold is, then two lines - every slab that passed the plan, and what was bought - with the
   predicted ROI, the ROI so far (the slabs sold today: itemNow) and the net so far. A line opens to its slabs, a slab to its
   sheet. The sample show has a sample record of its own (demoRec), always last. */
function holdLeft(t, h) {                                  // "2-Month Hold, 61 Days Left" / "... Finished Dec 3" / "No Hold"
  if (!(h > 0)) return 'No Hold';
  const d = new Date(t), e = new Date(d.getFullYear(), d.getMonth() + h, 1); e.setDate(Math.min(d.getDate(), new Date(e.getFullYear(), e.getMonth() + 1, 0).getDate()));
  const n = Math.ceil((e - new Date(new Date().toDateString())) / 864e5);
  return h + '-Month Hold, ' + (n > 0 ? n + ' Day' + (n === 1 ? '' : 's') + ' Left' : 'Finished ' + MONS[e.getMonth()] + ' ' + e.getDate());
}
function holdBar(t, h) {                                   // how much of the hold is behind it
  if (!(h > 0)) return '';
  const d = new Date(t), e = new Date(d); e.setMonth(d.getMonth() + h);
  return '<div class="recbar"><i style="width:' + Math.max(2, Math.min(100, (Date.now() - t) / (e - d) * 100)).toFixed(1) + '%"></i></div>';
}
function recsHtml() {
  const real = recList(), demo = demoRec(), wait = new Set((LS.get(RECQ, []) || []).map(x => x[0])), head = foldHead('rec', 'Records', real.length || !demo ? real.length + ' Show' + (real.length === 1 ? '' : 's') + (demo ? ' + a Sample' : '') : 'a Sample');
  if (!HIST.rec) return '<div class="card stack" id="hist-rec" style="gap:8px">' + head + '</div>';
  const col = v => v == null ? 'muted' : v > 0 ? 'kup' : 'kdn', dots = dataWait() ? '…' : '-', pct = v => v != null && Math.abs(v) >= 0.9995 ? (v > 0 ? '+' : '−') + pctS(Math.abs(v)) : sPct(v), pc = v => '<span class="' + col(v) + '">' + (v == null ? dots : pct(v)) + '</span>', nt = v => '<span class="' + col(v) + '">' + (v == null ? dots : signed(v)) + '</span>';
  const slab = (q, it, tag) => {
    const [sid, cid, gk, pay, pn] = it, n = itemNow(q, it), c = cid < 0 ? null : D && D.cards[String(cid)], nm = cid < 0 ? POOL[-1 - cid].name : c ? c[0] : dataWait() ? '…' : 'card ' + cid;
    return '<button class="recg recs" data-a="recslab" data-id="' + q.id + '" data-s="' + esc(sid || '') + '"><span class="recn"><span class="recel">' + esc(nm) + '</span><span class="muted recwr">' + esc(gkLabel(gk)) + ' · ' + money(pay) + (tag ? ' <i class="rectag">Bought</i>' : '') + '</span></span>' +
      '<span class="muted">' + pct(pn == null ? null : pn / (pay + q.ship)) + '</span>' + pc(n && n.net / n.out) + nt(n && n.net) + '<span class="muted" aria-hidden="true">›</span></button>';
  };
  const line = (q, k, lab, L, none) => {
    const f = listFigs(q, L || []), open = !!HIST.sub[q.id + ':' + k] && f.n > 0, had = k === 'buy' ? new Set((q.got || []).map(it => it[0])) : null;
    return '<button class="recg recl" data-a="recline" data-id="' + q.id + '" data-v="' + k + '" aria-expanded="' + (open ? 'true' : 'false') + '"' + (f.n ? '' : ' disabled') + '><span class="recn"><span><b>' + lab + '</b>' + (f.n ? ' <span class="muted" aria-hidden="true">' + (open ? '▴' : '▾') + '</span>' : '') + '</span><span class="muted recwr">' + (f.n ? f.n + ' Slab' + (f.n === 1 ? '' : 's') + ' · ' + money(f.pay) : none) + '</span></span>' +
      (f.n ? '<span>' + pct(f.pred) + '</span>' + pc(f.now) + nt(f.net) + '<span></span>' : '') + '</button>' + (open ? L.map(it => slab(q, it, had && it[0] && had.has(it[0]))).join('') : '');
  };
  const row = q => {
    const t = q.demo ? q.at : q.id, d = new Date(t), yr = d.getFullYear() === new Date().getFullYear() ? '' : ', ' + d.getFullYear();
    if (!q.buy && !q.gone) setTimeout(() => recUpgrade(q), 0);
    const got = q.got || (q.b || []).map(x => [null].concat(x, [0]));
    const buy = line(q, 'buy', 'To Buy', q.buy, q.buy ? (q.red ? 'None: the Market Was Red' : 'None Passed Your Plan') : q.gone ? 'Not Kept on This Phone' : 'Working It Out…'), figs = (q.buy || []).length || got.length;
    return '<div class="recrow" data-rec="' + q.id + '"><div class="rechead"><span class="recel"><b>' + esc(q.name) + '</b>' + (q.demo ? ' <i class="rectag am">Sample</i>' : '') + '</span><span class="small muted">' + MONS[d.getMonth()] + ' ' + d.getDate() + yr + '</span>' +
        '<button class="rmx" data-a="rmrec" data-id="' + q.id + '" aria-label="Remove ' + esc(q.name) + '" title="Remove This Record">' + ICON.minus + '</button></div>' +
      '<div class="recbody"><div class="small muted recsub">' + q.n + ' Slab' + (q.n === 1 ? '' : 's') + ' Scanned · ' + holdLeft(t, q.hold) + (wait.has(q.id) ? ' · Not on the Website Yet' : '') + '</div>' + holdBar(t, q.hold) +
      (figs ? '<div class="recg hh"><span></span><span>Predicted</span><span>So Far</span><span>Net</span><span></span></div>' : '') +   // (no slab in either line: no figures to name)
      buy + line(q, 'got', 'Bought', got, 'Nothing Bought') + '</div></div>';
  };
  return '<div class="card stack" id="hist-rec" style="gap:12px">' + head + (real.length ? real.map(row).join('') : '<p class="note" style="margin:0">No show recorded yet. Tap Record Show on Buys.</p>') + (demo ? row(demo) : '') + '</div>';
}
const histHtml = () => '<div class="stack" style="gap:14px"><h1 class="h1">History</h1>' + recsHtml() + hmdHtml() + '</div>';

/* ---------------- THE EBAY SELLER CHECK AND "REAL OR FAKE?" (2026-12-10, Brett: "if I were to come across a vendor and he's selling a
   graded card for $2,000, I could ask for their eBay account ... keep in mind we're not treating this as an average person, but
   rather a big-time seller"; "I like the credit card idea. I like your other recommendations") ----------------
   On a table: the vendor's eBay username and a Check button. The question goes over the signed channel ({type: 'seller', u, n,
   p: the dearest slab on the table}); the collector asks eBay (seller_check.py: GetUser and GetFeedback with your eBay sign-in, the
   seller's live listings) and judges the account against a big-time seller of graded Pokemon slabs: Trusted / Be careful / Not
   trusted, with a reason for each fact. The answer comes back on the scan topic in seconds (and in scan.bin, so the website has it
   too); kept on this phone by name. (Until g51 a slab's sheet had a "Real or fake?" card with this verdict, a checklist and the
   grader's photo of the slab; Brett had it taken off, 2026-12-23. The check is on the table's page.) */
const SELLER_STORE = 'ssc-sellers';
const SELLERS = LS.get(SELLER_STORE, {}) || {};
const SELLER_WORD = {green: 'Trusted seller', amber: 'Be careful', red: 'Not trusted', unknown: 'Could not check'};
const SELLER_COLOR = {green: 'var(--grt)', amber: '#F7CB72', red: 'var(--rdt)', unknown: 'var(--mu)', info: 'var(--mu)'};
let SELLER_WAIT = null;
const sellerOf = u => u ? SELLERS[String(u).toLowerCase()] || null : null;
function sellerPut(r) {
  if (!r || !r.u) return false;
  const k = String(r.u).toLowerCase(), o = SELLERS[k];
  if (o && (o.t || 0) > (r.t || 0) && !(SELLER_WAIT && r.n && r.n === SELLER_WAIT.n)) return false;
  if (o && JSON.stringify(o) === JSON.stringify(r)) return false;
  SELLERS[k] = r; const ks = Object.keys(SELLERS); if (ks.length > 80) ks.sort((a, b) => (SELLERS[a].t || 0) - (SELLERS[b].t || 0)).slice(0, ks.length - 80).forEach(x => delete SELLERS[x]);
  LS.set(SELLER_STORE, SELLERS);
  if (SELLER_WAIT && String(SELLER_WAIT.u).toLowerCase() === k && (!r.n || r.n === SELLER_WAIT.n || (r.t || 0) >= SELLER_WAIT.t0)) SELLER_WAIT = null;
  return true;
}
const sellerTag = r => !r ? '' : '<span style="color:' + SELLER_COLOR[r.v] + ';font-weight:600">' + esc(SELLER_WORD[r.v] || r.v) + '</span>';
async function sellerAsk(T, force) {
  const u = String(T.ebay || '').trim().replace(/^@/, '');
  if (!/^[A-Za-z0-9._\-*@]{2,64}$/.test(u)) return toast('Type the vendor’s eBay username (letters, numbers, . _ - *).');
  if (!KEY) return toast('Unlock the app first (Show tab): the check goes through your collector.');
  const P = plan(), dear = P.all.filter(o => o.sl.t === T.id).reduce((m, o) => Math.max(m, o.x.hasVendor && o.x.pay ? o.x.pay : o.x.std || 0), 0);
  const n = Math.random().toString(36).slice(2, 10);
  SELLER_WAIT = {u, n, t0: Date.now(), until: Date.now() + 90000};
  render();
  try { await alSend({type: 'seller', t: nextT(), u, n, p: Math.round(dear), src: 'ph', force: force ? 1 : 0}); }
  catch (e) { SELLER_WAIT = null; render(); const w = await sendWhy(e); return toast(w ? 'Not sent: ' + w + '.' : 'Not sent (no signal) - try again.'); }
  const step = async () => {
    if (!SELLER_WAIT || SELLER_WAIT.n !== n) { render(); return; }
    if (Date.now() > SELLER_WAIT.until) { SELLER_WAIT = null; render(); return toast('No answer from the collector yet - it may be busy; try again in a minute.'); }
    try { if (await readsPoll()) readsSave(); } catch (e) { /* the next try */ }
    if (!SELLER_WAIT || SELLER_WAIT.n !== n) { render(); return; }
    setTimeout(step, 3000);
  };
  setTimeout(step, 2500);
}
// the collector's reasons (seller_check.judge) in a few words, one line each (g53); a sentence not in this list shows as it came
const SELLER_SHORT = [[/^eBay has no account by that name\..*/, 'No eBay Account by That Name'], [/^eBay says the account is not in good standing\.$/, 'Not in Good Standing With eBay'],
  [/^eBay shows the account as (.+)\.$/, (m, a) => capW('eBay shows it as ' + a)], [/^A brand-new account \(.*/, 'Brand-New Account (Under 30 Days)'], [/^eBay did not give the number of ratings.*/, 'Number of Ratings Not Given'],
  [/^Only ([\d,]+) ratings\..*/, 'Only $1 Ratings'], [/^([\d,]+) ratings - fewer than the ([\d,]+) expected of a big seller(?: for a (\$[\d,]+) slab)?\.$/, (m, a, b, c) => a + ' Ratings · ' + b + ' Expected' + (c ? ' for a ' + c + ' Slab' : '')], [/^([\d,]+) ratings\.$/, '$1 Ratings'],
  [/^No positive-feedback percentage given\.$/, 'No Positive % Given'], [/^([\d.]+%) positive - under ([\d.]+%): .*/, '$1 Positive · Under $2'], [/^([\d.]+%) positive - big card sellers usually sit at ([\d.]+%) or more\.$/, '$1 Positive · $2 Expected'], [/^([\d.]+%) positive\.$/, '$1 Positive'],
  [/^The feedback is private: .*/, 'Feedback Is Private'], [/^Member since (\w+ \d+) \(([\d.]+) years\)\..*/, 'Member Since $1 ($2 Years)'], [/^eBay did not give the date the account was opened\.$/, 'Account Age Not Given by eBay'],
  [/^The username was changed (\d+) days ago.*/, 'Username Changed $1 Days Ago'], [/^The seller feedback could not be read.*/, 'Seller Feedback Could Not Be Read'],
  [/^No feedback as a seller in the last 12 months: .*/, 'No Seller Feedback in 12 Months'], [/^Only (\d+\+?) feedback as a seller in 12 months.*/, 'Only $1 Seller Feedback, Last 12 Months'], [/^(\d+\+?) feedback as a seller in the last 12 months\.$/, '$1 Seller Feedback, Last 12 Months'],
  [/^(\d+) negative feedback as a seller in the last 30 days\.$/, (m, a) => a + ' Negative' + (a === '1' ? '' : 's') + ', Last 30 Days'], [/^(\d+) negatives in (\d+) seller feedback this year \((\d+%)\)\.$/, '$1 Negatives of $2 This Year ($3)'],
  [/^Of the (\d+) recent sales eBay names, (\d+) were Pokemon and (\d+) graded slabs(?:; middle price (\$[\d,]+))?\.$/, (m, a, b, c, d) => b + ' of ' + a + ' Sales Pokemon · ' + c + ' Slab' + (c === '1' ? '' : 's') + (d ? ' · Middle ' + d : '')],
  [/^([\d,]+) Pokemon card listings live now(?:, (\d+) of the (\d+) looked at are graded slabs)?\.$/, (m, a, b, c) => a + ' Pokemon Listings' + (c ? ' · ' + b + ' of ' + c + ' Graded' : ' Live')], [/^No Pokemon card listings live now and .*/, 'No Pokemon Listings or Sales Found'], [/^No Pokemon card listings live right now\.$/, 'No Pokemon Listings Live Now'],
  [/^The live listings could not be read.*/, 'Live Listings Could Not Be Read'], [/^eBay Top Rated Seller\.$/, 'eBay Top Rated Seller'], [/^Has an eBay Store\.$/, 'Has an eBay Store']];
function sellerShort(t) { for (const [re, to] of SELLER_SHORT) if (re.test(t)) return String(t).replace(re, to); return ''; }
const SELLER_MARK = {green: '✓', amber: '!', red: '✕', info: '–'};
function sellerResultHtml(r, u) {
  if (!r) return '';
  const f = r.f || {}, prof = 'https://www.ebay.com/usr/' + encodeURIComponent(f.name || u || r.u);
  const why = (r.why || []).map(w => { const s = sellerShort(w[1]); return '<div class="small sfact' + (s ? ' one' : '') + '"><b style="color:' + (SELLER_COLOR[w[0]] || 'var(--mu)') + '">' + (SELLER_MARK[w[0]] || '–') + '</b><span>' + esc(s || w[1]) + '</span></div>'; }).join('');
  const age = r.t ? Math.round((Date.now() - r.t) / 60000) : null;
  return '<div class="stack" style="gap:6px;border-left:3px solid ' + SELLER_COLOR[r.v] + ';padding-left:10px" id="seller-res">' +
    '<div class="spread"><span style="font:700 17px \'Space Grotesk\',Inter,sans-serif;color:' + SELLER_COLOR[r.v] + '">' + esc(capW(SELLER_WORD[r.v] || r.v)) + '</span><span class="small muted">' + (age == null ? '' : age < 2 ? 'Just Now' : age < 120 ? age + ' Min Ago' : Math.round(age / 60) + ' Hours Ago') + '</span></div>' +
    why + (r.err && r.v === 'unknown' ? '<div class="small muted">' + esc(r.err) + '</div>' : '') +       // (eBay's own error words only when they are the whole answer)
    '<div class="note">Is it really theirs? Ask them to show you this account in their eBay app. <a href="' + esc(prof) + '" target="_blank" rel="noopener">Open the Profile</a></div>' +
    '<div class="note">This checks the seller, not the slab: still compare each slab with the grader’s photo.</div></div>';
}
function storesOn(T) {                                     // the stores eBay named for this table's slabs, the one with most slabs first, but the account in the box
  const m = new Map(), now = String(T.ebay || '').toLowerCase();
  for (const sl of slabsArr()) { if (sl.t !== T.id || sl.demo || !sl.cert) continue; const r = ebFound(sl), k = r && r.u ? String(r.u).toLowerCase() : ''; if (!k || k === now) continue; const q = m.get(k) || {u: r.u, n: 0}; q.n++; m.set(k, q); }
  return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 3);
}
function sellerBox(T) {
  const r = sellerOf(T.ebay), waiting = SELLER_WAIT && T.ebay && String(SELLER_WAIT.u).toLowerCase() === String(T.ebay).toLowerCase(), found = waiting ? [] : storesOn(T);
  return '<div class="card stack" style="gap:8px" id="seller-box"><span class="label">Vendor’s eBay Account</span>' +
    '<div style="display:flex;gap:8px"><input class="input" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Their eBay Username" value="' + esc(T.ebay || '') + '" data-in="tableEbay" aria-label="Vendor’s eBay username">' +
    '<button class="btn primary" data-a="sellercheck"' + (waiting ? ' disabled' : '') + '>' + (waiting ? 'Checking…' : 'Check') + '</button></div>' +
    found.map(q => '<div class="spread stfound" style="align-items:center"><span class="one" style="flex:1"><span class="small muted">Found on ' + q.n + ' Slab' + (q.n === 1 ? '' : 's') + ' Here</span> <b>' + esc(q.u) + '</b></span><button class="btn sm" style="flex:none" data-a="usestore" data-v="' + esc(q.u) + '">Use</button></div>').join('') +
    (waiting ? '<div class="note" style="margin:0">Asking eBay… usually 15 to 40 seconds.</div>' : '') +
    (r && !waiting ? sellerResultHtml(r, T.ebay) + '<button class="linkbtn" style="align-self:flex-start" data-a="sellercheck" data-force="1">Check Again</button>' : '') +
    (!r && !waiting ? '<p class="note" style="margin:0">A vendor selling $1,000+ slabs is almost always a big eBay seller. Ask for their username: the check reads eBay’s record (ratings, % positive, years, recent sales, live Pokemon listings) and says whether it looks like a real dealer.</p>' : '') + '</div>';
}
/* ---------------- THE TCGPLAYER STORE CHECK (2026-12-19, Brett: "in some cases, vendors may be using TCG Player instead of eBay ...
   set up something in the same exact way as we did for eBay username"; he clicked through a demo first: "i like it! please
   integrate") ----------------
   TCGplayer gives no way in - it grants no new API access, and its terms say not to crawl, scrape or spider its sites - so
   nothing asks TCGplayer anything: you type the store's name and tap Check - the tap opens the store's page (Brett, the same day:
   "I type it in, and then I hit like submit, and it opens up the link"; tcgLink) - and YOU type in the line under its name ("100% positive rating |
   50000+ sales | 10 years on TCGplayer"), tick its Gold Star and Certified Hobby Shop badges, and the app judges it on the spot
   (tcgJudge: Trusted / Be careful / Not trusted with a reason per fact; works without signal). The check is kept on this phone
   by store name and sent to the collector ({type: 'tcgseller'} -> scan.bin "tcg"), so the website's Check a seller lists it
   too; one that could not be sent waits for signal (ssc-tcg-unsent). */
/* TCG CORE >>> (the same text in page/app/app.js and page/graded_fh.js: change both together - the test compares them) */
const TCG_RULE = {pctOk: 99.5, pctRed: 98, salesOk: 1000, salesRed: 100, yrsOk: 3, yrsRed: 1};
const tcgKey = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
function tcgName(raw) {                                    // the box holds the store's name, or its link
  const v = String(raw || '').trim(), m = /^(?:https?:\/\/)?(?:www\.|shop\.)?tcgplayer\.com\/(?:sellers\/([A-Za-z0-9._~%\-]+)\/([A-Za-z0-9]{6,12})|sellerfeedback\/([A-Za-z0-9]{6,12}))/i.exec(v);
  if (!m) return {s: v.replace(/\s+/g, ' ').slice(0, 80), u: ''};
  if (!m[1]) return {s: 'store ' + m[3].toLowerCase(), u: 'https://shop.tcgplayer.com/sellerfeedback/' + m[3]};
  let n = m[1]; try { n = decodeURIComponent(n); } catch (e) { /* as typed */ }
  return {s: n.replace(/-/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80), u: 'https://www.tcgplayer.com/sellers/' + m[1] + '/' + m[2]};
}
// the store's page. TCGplayer has no address by name alone (the address ends in the store's 8-character key), so a name goes
// through a web search that jumps straight to its first result (DuckDuckGo's leading backslash) among TCGplayer's store pages
const tcgLink = raw => { const n = tcgName(raw); return n.u || 'https://duckduckgo.com/?q=' + encodeURIComponent('\\site:tcgplayer.com/sellers "' + n.s.replace(/"/g, '') + '"'); };
const tcgSearch = raw => 'https://www.google.com/search?q=' + encodeURIComponent('tcgplayer.com sellers "' + tcgName(raw).s.replace(/"/g, '') + '"');
function tcgFacts(d) {                                     // what was typed -> the facts, or {err}
  d = d || {};
  const label = d.label === 'new' || d.label === 'stale' ? d.label : 'none';
  const ps = String(d.pct == null ? '' : d.pct).replace(/[%\s]/g, '').replace(',', '.'), pct = ps === '' ? NaN : +ps;
  const sm = /^(\d{1,9})(\+?)$/.exec(String(d.sales == null ? '' : d.sales).replace(/[,\s]|sales/gi, ''));
  const ys = String(d.yrs == null ? '' : d.yrs).trim().toLowerCase(), ym = /(\d+(?:\.\d+)?)/.exec(ys);
  const yrs = !ys ? null : /^<|under|less/.test(ys) ? 0 : !ym ? NaN : /month/.test(ys) ? +ym[1] / 12 : +ym[1];
  if (label === 'none' && !(pct >= 0 && pct <= 100)) return {err: 'Type the positive rating: a number from 0 to 100.'};
  if (!sm) return {err: 'Type the number of sales (for “50000+ sales” type 50000+).'};
  if (yrs != null && !(yrs >= 0 && yrs <= 60)) return {err: 'Years on TCGplayer: type a number (0 if under a year), or leave it empty.'};
  return {pct: label === 'none' ? Math.round(pct * 10) / 10 : null, sales: +sm[1], sp: sm[2] ? 1 : 0, yrs: yrs == null ? null : Math.round(yrs * 100) / 100, gold: d.gold ? 1 : 0, hobby: d.hobby ? 1 : 0, label};
}
function tcgJudge(f) {                                     // the facts -> {v: green | amber | red, why: [[level, text]]}
  const R = TCG_RULE, why = [], n = x => Number(x).toLocaleString('en-US') + (f.sp ? '+' : '');
  const pct = f.pct == null ? null : +f.pct, sales = +f.sales || 0, yrs = f.yrs == null ? null : +f.yrs, rated = f.label !== 'new' && f.label !== 'stale';
  if (f.label === 'new') why.push(['red', 'Newly launched on TCGplayer: no ratings yet.']);
  else if (f.label === 'stale') why.push(['red', 'No ratings in the last 12 months.']);
  else if (pct == null) why.push(['amber', 'Positive rating not typed in.']);
  else if (pct >= R.pctOk) why.push(['green', pct + '% positive rating.']);
  else if (pct >= R.pctRed) why.push(['amber', pct + '% positive rating - lower than it looks: on TCGplayer an order nobody rates counts as 5 stars.']);
  else why.push(['red', pct + '% positive rating - low for TCGplayer, where an order nobody rates counts as 5 stars.']);
  if (sales >= R.salesOk) why.push(['green', n(sales) + ' sales.']);
  else if (sales >= R.salesRed) why.push(['amber', 'Only ' + n(sales) + ' sales.']);
  else why.push(['red', 'Only ' + n(sales) + ' sales - almost no track record.']);
  if (yrs == null) why.push(['amber', 'Years on TCGplayer not typed in.']);
  else if (yrs >= R.yrsOk) why.push(['green', Math.floor(yrs) + ' years on TCGplayer.']);
  else if (yrs >= R.yrsRed) why.push(['amber', 'Only ' + (yrs < 2 ? '1 year' : '2 years') + ' on TCGplayer.']);
  else why.push(['red', 'Under a year on TCGplayer.']);
  if (f.gold) why.push(['green', 'Gold Star Seller: 99.5%+ positive and 100+ orders in the last 90 days.']);
  if (f.hobby) why.push(['green', 'Certified Hobby Shop: TCGplayer verified a physical store.']);
  if (!f.gold && !f.hobby) why.push(['amber', 'No Gold Star or Certified Hobby Shop badge.']);
  if (f.gold && rated && pct != null && pct < R.pctOk) why.push(['amber', 'Gold Star needs 99.5%+ - check what you typed.']);
  return {v: why.some(w => w[0] === 'red') ? 'red' : why.some(w => w[0] === 'amber') ? 'amber' : 'green', why};
}
/* <<< TCG CORE */
const TCG_STORE = 'ssc-tcg', TCG_UNSENT = 'ssc-tcg-unsent';
const TCGS = LS.get(TCG_STORE, {}) || {};
let TCG_SENDING = false;
const tcgOf = raw => { const k = tcgKey(tcgName(raw).s); return k ? TCGS[k] || null : null; };
const tcgTag = r => !r ? '' : sellerTag({v: tcgJudge(r).v});
function tcgPut(r) {
  if (!r || !r.s) return false;
  const k = tcgKey(r.s), o = TCGS[k];
  if (o && (o.t || 0) >= (r.t || 0)) return false;
  TCGS[k] = r; const ks = Object.keys(TCGS); if (ks.length > 80) ks.sort((a, b) => (TCGS[a].t || 0) - (TCGS[b].t || 0)).slice(0, ks.length - 80).forEach(x => delete TCGS[x]);
  LS.set(TCG_STORE, TCGS);
  return true;
}
function tcgCheck(T) {
  const n = tcgName(T.tcg), f = tcgFacts(T.tcgf);
  if (!n.s) { UI.tcgErr = 'Type the store’s name first.'; return; }
  if (f.err) { UI.tcgErr = f.err; return; }
  const r = Object.assign({s: n.s, t: Date.now(), src: 'ph'}, f, n.u ? {u: n.u} : {}), k = tcgKey(n.s);
  delete TCGS[k]; tcgPut(r);
  LS.set(TCG_UNSENT, LS.get(TCG_UNSENT, []).filter(x => x !== k).concat([k]));
  UI.tcgForm = null; UI.tcgErr = '';
  tcgFlush();
}
async function tcgFlush() {                               // the checks the collector has not had yet (for the website)
  if (TCG_SENDING || !KEY || !LS.get(TCG_UNSENT, []).length) return;
  TCG_SENDING = true;
  try {
    for (;;) {
      const q = LS.get(TCG_UNSENT, []); if (!q.length) break;
      const r = TCGS[q[0]];
      if (r) await alSend({type: 'tcgseller', t: nextT(), s: r.s, at: r.t, pct: r.pct, sales: r.sales, sp: r.sp ? 1 : 0, yrs: r.yrs, gold: r.gold ? 1 : 0, hobby: r.hobby ? 1 : 0, label: r.label || 'none', u: r.u || '', src: 'ph'});
      LS.set(TCG_UNSENT, LS.get(TCG_UNSENT, []).filter(x => x !== q[0]));
    }
  } catch (e) { setTimeout(tcgFlush, 30000); }            // no signal: again in half a minute (and when the phone is back online)
  TCG_SENDING = false;
  if (UI.tab === 'tables' && UI.openTable && !UI.sheet && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) render();
}
function tcgResultHtml(r, raw) {
  const j = tcgJudge(r), age = r.t ? Math.round((Date.now() - r.t) / 60000) : null, wait = LS.get(TCG_UNSENT, []).includes(tcgKey(r.s));
  const why = j.why.map(w => '<div class="small" style="display:flex;gap:6px;align-items:flex-start"><span style="color:' + (SELLER_COLOR[w[0]] || 'var(--mu)') + ';flex:none">●</span><span>' + esc(w[1]) + '</span></div>').join('');
  return '<div class="stack" style="gap:6px;border-left:3px solid ' + SELLER_COLOR[j.v] + ';padding-left:10px">' +
    '<div class="spread"><span style="font:700 17px \'Space Grotesk\',Inter,sans-serif;color:' + SELLER_COLOR[j.v] + '">' + esc(SELLER_WORD[j.v]) + '</span><span class="small muted">' + (age == null ? '' : age < 2 ? 'just now' : age < 120 ? age + ' min ago' : age < 2880 ? Math.round(age / 60) + ' h ago' : Math.round(age / 1440) + ' days ago') + (r.src === 'web' ? ' (on the website)' : '') + '</span></div>' +
    why +
    '<div class="small"><b>Is it really their store?</b> Ask them to open TCGplayer’s Seller Portal, signed in, and show you this store - anyone can name a big store. <a href="' + esc(r.u || tcgLink(raw || r.s)) + '" target="_blank" rel="noopener">Open the store on TCGplayer</a></div>' +
    '<div class="small muted">Judged from what was typed in - TCGplayer is not asked. This checks the seller, not the slab: still compare each slab with the grader’s photo (the slab’s sheet, Real or fake?).' + (wait ? ' Kept on this phone; it reaches the website when there is signal' + (KEY ? '' : ' and the app is unlocked') + '.' : '') + '</div></div>';
}
function tcgBox(T) {
  const n = tcgName(T.tcg), r = tcgOf(T.tcg), open = UI.tcgForm === T.id, d = T.tcgf || {}, lab = d.label === 'new' || d.label === 'stale' ? d.label : 'none';
  const link = r && r.u && !n.u ? r.u : tcgLink(T.tcg);     // (a check made from the store's link remembers it)
  const inp = (k, ph, mode, aria) => '<input class="input" type="text" inputmode="' + mode + '" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="' + ph + '" value="' + esc(d[k] == null ? '' : d[k]) + '" data-in="tcgf:' + k + '" aria-label="' + aria + '"' + (k === 'pct' && lab !== 'none' ? ' disabled style="opacity:.45"' : '') + '>';
  const tick = (k, t) => '<button class="chkrow' + (d[k] ? ' on' : '') + '" data-a="tcgtog" data-v="' + k + '"><span class="chkbox">' + (d[k] ? '✓' : '') + '</span><span>' + t + '</span></button>';
  const form = !open ? '' : '<div class="stack" style="gap:8px">' +
    '<div class="small"><b>1. Their store just opened</b> in your browser - check that the name at the top of that page is theirs, then come back here. Not opened, or the wrong store? <a href="' + esc(link) + '" target="_blank" rel="noopener">Open it again</a>' + (n.u ? '' : ' or <a href="' + esc(tcgSearch(T.tcg)) + '" target="_blank" rel="noopener">search the web for it</a>') + '. Best of all: the vendor shows it on their own phone, signed in.</div>' +
    '<div class="small"><b>2. Type in the line under the store’s name</b> - it reads like “100% positive rating | 50000+ sales | 10 years on TCGplayer”.</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px"><label class="field"><span class="label">Positive %</span>' + inp('pct', '100', 'decimal', 'Positive rating percent') + '</label><label class="field"><span class="label">Sales</span>' + inp('sales', '50000+', 'text', 'Number of sales') + '</label><label class="field"><span class="label">Years</span>' + inp('yrs', '10', 'decimal', 'Years on TCGplayer') + '</label></div>' +
    '<div class="seg" role="group" aria-label="What stands where the rating is">' + [['none', 'A rating'], ['new', 'Newly Launched'], ['stale', 'No recent ratings']].map(o => '<button class="' + (lab === o[0] ? 'on' : '') + '" data-a="tcglabel" data-v="' + o[0] + '">' + o[1] + '</button>').join('') + '</div>' +
    '<div class="small"><b>3. Tick the badges beside the name</b> (tap a badge on the page to see what it is).</div>' +
    '<div class="stack" style="gap:4px">' + tick('gold', 'Gold Star Seller (the orange star)') + tick('hobby', 'Certified Hobby Shop (the storefront)') + '</div>' +
    '<div class="note" style="margin:0">Other badges (TCGplayer Direct, WPN) do not change the verdict.</div>' +
    (UI.tcgErr ? '<div class="small" id="tcg-err" style="color:var(--rdt)">' + esc(UI.tcgErr) + '</div>' : '') +
    '<div style="display:flex;gap:8px;align-items:center"><button class="btn primary" style="flex:1" data-a="tcgcheck">Get verdict</button><button class="linkbtn" data-a="tcgcancel">Cancel</button></div></div>';
  return '<div class="card stack" style="gap:8px"><span class="label">Vendor’s TCGplayer store</span>' +
    '<div style="display:flex;gap:8px"><input class="input" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Their store name on TCGplayer" value="' + esc(T.tcg || '') + '" data-in="tableTcg" aria-label="Vendor’s TCGplayer store name">' +
    // Check is a link: the tap opens the store's page (a new tab, or the phone's browser from the installed app) AND opens the boxes here
    (open ? '' : '<a class="btn primary" id="tcg-go" role="button" style="text-decoration:none" data-a="tcgopen"' + (r ? ' data-again="1"' : '') + (n.s ? ' href="' + esc(link) + '" target="_blank" rel="noopener"' : '') + '>' + (r ? 'Again' : 'Check') + '</a>') + '</div>' +
    form +
    (r && !open ? tcgResultHtml(r, T.tcg) : '') +
    (!r && !open ? '<p class="note" style="margin:0">For a vendor who sells on TCGplayer instead of eBay. Type their store name and tap Check: their store’s page opens. TCGplayer cannot be read by an app, so you type in the three numbers under the store’s name and tick its badges - the app says whether it looks like a real dealer.</p>' : '') + '</div>';
}
/* ---------------- IS THIS SLAB ON EBAY? (g40, 2026-12-22) ----------------
   Brett: on a slab's sheet, "something that tells me whether or not that cert number for that card is on eBay ... provide the
   link ... the asking price" - a vendor who says he has no eBay store, and a price nobody can haggle about. Show's "Check eBay":
   Off (nothing is asked: tests and printed barcodes cost nothing) / Quick only (each real slab scanned or typed is searched by
   its cert number) / Quick + buys (and a slab in your buys the quick search did not find gets Look harder by itself, once).
   Every other slab has the Look harder button. The collector does the looking (cert_ebay.py, eBay's official API) and an
   answer is kept for the eBay day (3 am Eastern to 3 am). A listing counts only when it states this very cert number; a miss is
   "not found by cert", never "not on eBay" (1 graded listing in 5 states no number). */
const EB_STORE = 'ssc-ebay', EB_CEIL = 1500;
const EB = Object.assign({d: '', n: 0, recs: {}, q: [], auto: {}, lim: ''}, LS.get(EB_STORE, {}) || {});
const EBW = {wait: new Map(), err: {}, t: null, sending: false, modeAt: 0};      // of this session only
const ebDay = () => new Date(Date.now() - 8 * 3600000).toISOString().slice(0, 10);
const ebMode = () => ['quick', 'buys'].includes(S.settings.ebay) ? S.settings.ebay : 'off';
const ebKey = sl => sl.grader + ':' + sl.cert;
const ebRec = sl => sl.demo ? null : EB.recs[ebKey(sl)] || null;
const ebItem = r => !r ? '' : r.st === 'f' ? String(r.i || '') : String(r.li || '');   // the item number a slab was found on, now or before
const ebFound = sl => { const r = ebRec(sl); return r && r.st === 'f' ? r : null; };
const ebSave = () => LS.set(EB_STORE, EB);
const ebUsed = () => EB.d === ebDay() ? EB.n : 0;
const ebWaiting = () => [...EBW.wait.values()].some(t => Date.now() - t < 90000);
function ebTake(m) {                                       // an answer of the collector (the channel), or scan.bin's part
  if (m.d && m.n != null && (m.d > EB.d || (m.d === EB.d && m.n > EB.n))) { EB.d = m.d; EB.n = m.n; const el = $('eb-n'); if (el) { el.textContent = ebLine(); oneLine(); } }
  let ch = false;
  for (const r of m.r || []) {
    if (!r || !r.g || !r.c) continue;
    const k = r.g + ':' + r.c, o = EB.recs[k], w = EBW.wait.get(k);
    if (r.st === 'f' || r.st === 'n') {                     // (only a newer answer ends a wait: scan.bin still carries the old one while Look Again runs)
      if (o && (r.t || 0) <= (o.t || 0)) continue;
      if (r.st === 'n' && ebItem(o)) r.li = ebItem(o);      // the listing it was on before is remembered: it is read first the next time
      EB.recs[k] = r; delete EBW.err[k]; ch = true; if (w && r.d === ebDay()) EBW.wait.delete(k);
    }
    else if (w && (r.t || 0) > w - 120000) { if (r.st === 'l') EB.lim = r.d; else EBW.err[k] = r.w || 'no answer from eBay'; EBW.wait.delete(k); ch = true; }
  }
  const ks = Object.keys(EB.recs); if (ks.length > 1000) ks.sort((a, b) => (EB.recs[a].t || 0) - (EB.recs[b].t || 0)).slice(0, ks.length - 1000).forEach(k => delete EB.recs[k]);
  ebSave();
  if (ch) readsRedraw();                                   // (the reads' own look only redraws for a read)
  return ch;
}
function ebScan(sl) {                                      // a real slab scanned or typed: its quick search (once an eBay day)
  if (ebMode() === 'off' || sl.demo || !KEY) return;
  sl.eb = ebDay(); save();
  const r = ebRec(sl); if (r && r.d === ebDay()) return;
  if (!EB.q.some(x => x[0] === sl.grader && x[1] === sl.cert)) EB.q.push([sl.grader, sl.cert, ebItem(r)]);
  EBW.wait.set(ebKey(sl), Date.now()); ebSave();
  if (!EBW.t) EBW.t = setTimeout(ebSendQ, 400);
}
function ebDrop(g, c) { EB.q = EB.q.filter(x => !(x[0] === g && x[1] === c)); EBW.wait.delete(g + ':' + c); ebSave(); }
async function ebSendQ() {
  EBW.t = null;
  if (EBW.sending || !KEY) return;
  if (ebMode() === 'off') { EB.q = []; ebSave(); return; }
  EBW.sending = true;
  try {
    while (EB.q.length) {
      const part = EB.q.slice(0, 60);
      await alSend({type: 'ebay', t: nextT(), k: 'q', a: 1, m: ebMode(), c: part});
      part.forEach(x => EBW.wait.set(x[0] + ':' + x[1], Date.now()));
      EB.q = EB.q.filter(x => !part.includes(x)); ebSave(); EBW.modeAt = Date.now();
    }
  } catch (e) { if (!EBW.t) EBW.t = setTimeout(ebSendQ, 30000); }   // no signal: again in half a minute
  EBW.sending = false;
}
const ebGrade = gk => { const m = /\|g(\d+)(?:_(\d))?/.exec(gk || ''); return m ? m[1] + (m[2] ? '.' + m[2] : '') : ''; };
const ebCard = sl => { const c = D && sl.cid != null ? D.cards[String(sl.cid)] : null; return c && identified(sl) ? [sl.grader, sl.cert, c[0], ebGrade(sl.gk), String(c[2] || ''), String(c[1] || ''), ebItem(ebRec(sl))] : null; };
async function ebAsk(sl) {                                 // the button: Look harder (or, for a slab with no card yet, the quick search)
  if (!KEY) return toast('Unlock the app first (Show tab).');
  const k = ebKey(sl), card = ebCard(sl), r = ebRec(sl);
  if (!card && r && r.d === ebDay()) return toast('Look harder needs to know the card first.');
  delete EBW.err[k]; EBW.wait.set(k, Date.now()); render();
  const again = r && r.d === ebDay() && r.st === 'n' && r.h;   // Look Again: today's miss is not taken for an answer
  try { await alSend(Object.assign({type: 'ebay', t: nextT(), k: card ? 'h' : 'q', m: ebMode(), c: [card || [sl.grader, sl.cert, ebItem(r)]]}, again ? {f: 1} : {})); }
  catch (e) { EBW.wait.delete(k); const w = await sendWhy(e); render(); toast(w ? 'Not sent: ' + w + '.' : 'Not sent (no signal) - try again.'); }
}
async function ebAuto() {                                  // Quick + buys: a buy the quick search missed gets Look harder, once
  const d = ebDay();
  if (ebMode() !== 'buys' || !KEY || !D || EB.lim === d || EBW.autoBusy) return;
  const c = slabsArr().filter(sl => { const r = ebRec(sl); return !sl.demo && sl.eb === d && r && r.d === d && r.st === 'n' && !r.h && EB.auto[ebKey(sl)] !== d && !EBW.wait.has(ebKey(sl)); });
  if (!c.length) return;
  const P = plan(), go = c.filter(sl => P.picks[sl.id] && ebCard(sl)).slice(0, 20); if (!go.length) return;
  EBW.autoBusy = true;
  go.forEach(sl => { EB.auto[ebKey(sl)] = d; EBW.wait.set(ebKey(sl), Date.now()); });
  Object.keys(EB.auto).forEach(k => { if (EB.auto[k] !== d) delete EB.auto[k]; }); ebSave();
  try { await alSend({type: 'ebay', t: nextT(), k: 'h', a: 1, m: ebMode(), c: go.map(ebCard)}); }
  catch (e) { go.forEach(sl => { delete EB.auto[ebKey(sl)]; EBW.wait.delete(ebKey(sl)); }); ebSave(); }
  EBW.autoBusy = false;
}
function ebSet(v) {
  S.settings.ebay = v; save(); EBW.modeAt = Date.now();
  if (v === 'off') { EB.q.forEach(x => EBW.wait.delete(x[0] + ':' + x[1])); EB.q = []; ebSave(); }
  if (KEY) alSend({type: 'ebay', t: nextT(), k: 'mode', m: v}).catch(() => { EBW.modeAt = 0; });
}
setInterval(() => {
  if (document.visibilityState !== 'visible' || !KEY) return;
  let late = false;
  EBW.wait.forEach((t, k) => { if (Date.now() - t > 90000 && !EB.q.some(x => x[0] + ':' + x[1] === k)) { EBW.wait.delete(k); if (!EB.recs[k] || EB.recs[k].st !== 'f') EBW.err[k] = 'no answer yet - try again'; late = true; } });
  if (late) readsRedraw();
  if (ebMode() !== 'off' && Date.now() - EBW.modeAt > 2 * 3600000) { EBW.modeAt = Date.now(); alSend({type: 'ebay', t: nextT(), k: 'mode', m: ebMode()}).catch(() => { EBW.modeAt = 0; }); }   // the collector keeps lookups free while the phone is about
  if (EB.q.length && !EBW.t) EBW.t = setTimeout(ebSendQ, 400);
  ebAuto();
}, 2000);
const ebLine = () => 'eBay Lookups Today: ' + ebUsed().toLocaleString('en-US') + ' of ' + EB_CEIL.toLocaleString('en-US') + (EB.lim === ebDay() || ebUsed() >= EB_CEIL ? ' · Back at 3 AM Eastern' : '');   // used up: the automatic checks stop until then, the button on a slab still works
function ebShowHtml() {
  const m = ebMode();
  return '<div class="field" style="padding:12px 0;border-bottom:1px solid #222A35"><span>Check eBay Listings (by Cert)</span><div class="seg" role="group" aria-label="Check eBay">' +
    [['off', 'Off'], ['quick', 'Quick Only'], ['buys', 'Quick + Buys']].map(([v, w]) => '<button class="' + (m === v ? 'on' : '') + '" data-a="ebmode" data-v="' + v + '">' + w + '</button>').join('') + '</div>' +
    '<span class="muted small one" id="eb-n">' + esc(ebLine()) + '</span></div>';
}
const ebMath = r => {                                      // what the seller keeps of it: price + the shipping they charge, less eBay's fee, less the shipping (Show's)
  const ask = r2(r.p), ch = r.s > 0 ? r2(r.s) : 0, fee = r2((ask + ch) * FEE), ship = r2(numSet('ship')); return {ask, ch, fee, ship, keep: r2(ask + ch - fee - ship)}; };
function ebStoreHtml(sl, u) {                              // the store it is listed by, checked with one tap (on the table's Vendor's eBay account)
  const r = sellerOf(u), wait = SELLER_WAIT && String(SELLER_WAIT.u).toLowerCase() === String(u).toLowerCase();
  return '<div class="spread ebline" id="eb-store" style="align-items:center"><span class="one" style="flex:1"><span class="small muted">Store</span> <b>' + esc(u) + '</b></span><button class="btn sm" style="flex:none" data-a="ebstore"' + (wait ? ' disabled' : '') + '>' +
    (wait ? 'Checking…' : r ? '<span style="color:' + SELLER_COLOR[r.v] + '">' + esc(capW(SELLER_WORD[r.v] || r.v)) + '</span> · See Why' : 'Check This Store') + '</button></div>';
}
/* ON EBAY, WITH THE MATH (g53, 2026-12-24; Brett: "make the on eBay section look better. And also show math ... their asking price
   on eBay minus percent eBay ... minus shipping and whatever that equals will be an option to use that as price. Also ... use the
   found store name in the check eBay store section"; of the mock: "Looks really good"). The shipping is Show's eBay Shipping (it
   was a flat $5); an auction has no math - its price is not known yet. */
const ebHead = (name, right) => '<div class="spread sechead' + (right ? ' ctl' : '') + '"><span class="label">' + name + '</span>' + right + '</div>';   // the title bar of a page's section (g58), its button in the bar as The Vendor's Price has its switch
function ebBox(sl) {                                       // the sheet's line (none for a slab added by name: the check is by its cert)
  if (sl.demo || !sl.cert) return '';
  const r = ebRec(sl), k = ebKey(sl), on = ebMode() !== 'off', old = r && r.d !== ebDay(), wait = EBW.wait.has(k);
  if (!r && !on) return '';
  const again = wait || !on || (r && !old && (r.st === 'f' || !ebCard(sl))) ? '' : '<button class="btn sm" data-a="eblook">' + (r && r.st === 'f' ? 'Check Again' : r && !old && r.h ? 'Look Again' : ebCard(sl) ? 'Look Harder' : 'Check eBay') + '</button>';
  const kv = (a, b) => '<div class="kv one"><span class="k">' + a + '</span><span class="v">' + b + '</span></div>';
  const box = t => '<div class="card sec sec-eb" id="sh-ebay">' + ebHead('On eBay', again) + t + '</div>', none = 'Not Found by Cert';
  if (r && r.st === 'f') {
    const bid = r.b === 'a', p = r.p > 0 ? ebMath(r) : null, row = (a, sub, v, cls) => '<div class="kv one' + (cls ? ' ' + cls : '') + '"><span class="k">' + a + (sub ? ' <span class="small muted">· ' + sub + '</span>' : '') + '</span><span class="v">' + v + '</span></div>';
    const free = r.s == null ? '' : r.s > 0 ? '' : 'Free Shipping', less = v => '<span class="kdn">−' + cents(v) + '</span>';
    const use = (v, a, w) => '<button class="btn sm one' + (sl.vp != null && Math.abs(sl.vp - v) < 0.005 ? ' sel' : '') + '" data-a="ebprice" data-v="' + a + '">' + w + '</button>';
    return '<div class="card stack sec sec-eb" id="sh-ebay" style="gap:8px">' + ebHead('On eBay' + (bid ? ' · Auction' : ''),
        /^\d{9,15}$/.test(r.i || '') ? '<a class="btn sm" href="' + esc(ebayItem(r.i)) + '" target="_blank" rel="noopener">Open Listing</a>' : '') +
      (!p ? '' : '<div class="ebmath">' + (bid ? row('Bid Now', free, cents(p.ask)) + (p.ch ? row('Shipping They Charge', '', '+' + cents(p.ch)) : '')
        : row('Asking Price', free, cents(p.ask)) + (p.ch ? row('Shipping They Charge', '', '+' + cents(p.ch)) : '') + row('eBay Fee', (FEE * 100).toFixed(1) + '%', less(p.fee)) + row('Shipping', '', less(p.ship)) + row('They’d Keep', '', '<b>' + cents(p.keep) + '</b>', 'sum')) + '</div>') +
      (!p || bid ? '' : '<div class="ebuse">' + (p.keep > 0 ? use(p.keep, 'keep', 'Use ' + cents(p.keep) + ' as Price') : '') + use(p.ask, 'ask', 'Use ' + (p.ask % 1 ? cents(p.ask) : '$' + p.ask.toLocaleString('en-US')) + (p.keep > 0 ? '' : ' as Price')) + '</div>') +
      (r.u ? ebStoreHtml(sl, r.u) : '') +
      (old ? '<div class="spread" style="align-items:center"><span class="note">Checked ' + esc(dayShort(r.d, 1)) + '</span>' + (wait ? '<span class="note">Checking…</span>' : again) + '</div>' : '') + '</div>';
  }
  if (wait) return box(r && r.st === 'n' ? kv('Looking Harder…', '5 to 20 Seconds') : kv('Checking eBay…', 'A Few Seconds'));
  if (EBW.err[k]) return box('<div class="ebnote">Could not check eBay: ' + esc(EBW.err[k]) + '.</div>');
  // a miss never says "not on eBay": what was looked at, and how many of those listings state no cert number
  if (r && !old) return box(!r.h ? kv('Quick Search', none) : kv('Hard Search', none) + kv('Listings Read', r.n ? r.n + (r.x ? ' · eBay Has More' : '') : 'None Came Up') + (r.n && r.k ? kv('Without a Cert Number', r.k) : ''));
  return box(kv('This Cert', EB.lim === ebDay() ? 'Not Checked · Lookups Used Up' : 'Not Checked' + (old ? ' Today' : '')));
}

/* ---------------- THE CARDS TAB (2026-12-22, g42) ----------------
   Brett: "On the left of Tables, I would like to add an additional tab called Cards ... all of the cards that I could potentially
   buy in accordance to the parameters that I set in the Shows tab"; "as I wait for my scanner to scan, I can go to this cards tab
   and maybe type in a card that I see on the table"; "the option to add it to one of our specific tables"; "towards the very
   top, I see a single image of what the card looks like". Built from the mock he tried in the chat.
   ONE ROW PER CARD, its grades as tags (green = could be bought). COULD BUY = the Buys' own rule (plan()) read at your ask,
   without what only a table can decide: the money left, the most one slab may take, a slab's status (whyNot). Words typed
   search every card, buy or not. A card's sheet is a slab's sheet for a slab on no table (UI.cardSl; saved nowhere): pick the
   grade, try a price, Review, Trend, and add it to a table. */
const CARDS = {d: null, n: 0, key: '', list: [], by: new Map(), grades: [], res: null, ms: 0, io: null};
const PIC_BAD = new Map();                                 // pictures that did not load: not asked for again for a minute
// Card Ladder's picture in the site's short form -> its address (graded.js GR_CL_IMG)
const clImg = (s, size) => !s || typeof s !== 'string' ? '' : s.startsWith('fb:') ? 'https://firebasestorage.googleapis.com/v0/b/cardladder-71d53.appspot.com/o/' + s.slice(3) + '?alt=media'
  : s.startsWith('eb:') ? 'https://i.ebayimg.com/images/g/' + s.slice(3) + '/s-l' + size + '.jpg' : /^u:https?:/.test(s) ? s.slice(2) : '';
const picOk = u => u && !(Date.now() - (PIC_BAD.get(u) || 0) < 60000);
function picBad(im) { PIC_BAD.set(im.getAttribute('src') || '', Date.now()); const w = im.closest('#cardpicw'); (w || im).remove(); }
window.addEventListener('online', () => PIC_BAD.clear());
function picHtml(sl, x) {                                  // first thing on a sheet: what the card looks like
  const u = !x.card ? '' : clImg(x.card[7], 500); if (!picOk(u)) return '';
  return '<div class="cpw' + (UI.picBig ? ' big' : '') + '" id="cardpicw" data-u="' + esc(u) + '"><button class="cardpic" data-a="pic" aria-label="Card Ladder’s picture of this card: tap to make it bigger or smaller"><img src="' + esc(u) + '" alt="" referrerpolicy="no-referrer" onerror="picBad(this)"></button>' +
    '<span class="note">Card Ladder’s Picture - It May Show Another Grade</span></div>';
}
// why a grade could not be bought at this price ('' = it could): plan()'s tests in plan()'s order (a test holds the two together)
function whyNot(x) {
  const s = S.settings, hand = kHand(), bar = hand ? 0 : Math.min(capOf(D && D.fc), s.bar / 100), minS = Math.max(0, +s.minSales || 0), minS12 = Math.max(0, +s.minSales12 || 0);
  if (x.std == null) return cutWord('std', x);
  if (!(x.pay > 0)) return cutWord('ship', x);
  if (x.chance == null) return cutWord((x.flags || 0) & 256 ? 'beyond' : 'odds', x);
  if (x.chance < bar) return cutWord('chance', x);
  if (susOf(x.sl, x)) return cutWord('sus', x);
  if (spOut(x.sl, x)) return cutWord('spike', x);
  if ((x.sold || 0) < minS) return cutWord('few', x);
  if (minS12 > 0 && (x.n12 || 0) < minS12) return cutWord('few12', x);
  if (hand && !(x.cell != null && (kMask() >> x.cell) & 1)) return cutWord('kind', x);
  if (hand && !kRule2() && x.dv != null && x.dv < (+s.under || 0) / 100 - 5e-4) return cutWord('price', x);
  if (roiLow(x)) return cutWord('roi', x);
  if (s.gate && marketDown()) return cutWord('red', x);
  return '';
}
// THE LIST KEEPS TO $50 - $5,000 (KBAND, as Show's Kinds and the website's Forecasting list): the odds were measured on lines
// priced in that range, and under it the shipping makes nonsense - on the real data half of the first screens were $5 - $30
// slabs "to buy" for a dollar or two. A slab on a table is judged as before; a card's sheet says why it is not in the list.
const offBand = x => x.std != null && x.std < KBAND[0] ? 'Priced Under $50' : x.std > KBAND[1] ? 'Priced Over $5,000' : '';
const cardVerdict = x => { const w = whyNot(x), b = w ? '' : offBand(x); return w ? ['no', 'Not a Buy', w] : b ? ['no', kRule2() ? 'Clears Your Min ROI' : 'Clears Your Minimums', 'But ' + b] : ['ok', 'Could Buy at Your Settings', '']; };   // (b: the odds were measured on $50 to $5,000 slabs)
const cardSlab = (cid, gk) => ({id: '~card', virt: 1, cid, gk, grader: String(gk).split('|')[0], cert: '', look: 'ok', how: 'name', st: 'new', mode: 'pct', vd: null, vp: null, at: Date.now()});
// the plain reasons, read off the row itself: most grades stop here and are never priced (a half grade may be priced one grade down, so never here)
function rowOut(r, gk, minS, minS12) {
  if (lowerGk(gk)) return false;
  if (r[2] < KBAND[0] || r[2] > KBAND[1] || (r[7] || 0) < minS || (minS12 > 0 && (r[5] || 0) < minS12) || pkOut(r[11]) || (spLevel(r) === 2 && spWave())) return true;
  const fc = D.fc, li = fc && fc.sig ? IDX.lines.indexOf(gk) : -1;
  return li < 0 || (fc.sig[String(r[0])] || {})[li] == null;
}
const cardsKey = () => { const s = S.settings; return JSON.stringify([s.under, s.hold, s.bar, s.minRoi, s.minSales, s.minSales12, s.kmode, s.kinds, s.gate, s.order, numSet('ship'), recentN(), recentMed(), recentIdx()]); };
const foldTxt = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Buy first, as on Show (plan()'s order): the return on the money, or the chance of profit
const gByChance = (a, b) => (Math.round(b.ch * 100) - Math.round(a.ch * 100)) || ((b.pct || 0) - (a.pct || 0)) || ((b.std || 0) - (a.std || 0));
const gOrder = () => S.settings.order === 'chance' ? gByChance : (a, b) => (b.ret - a.ret) || gByChance(a, b);
function cardsBuild() {
  if (!D) return;
  const key = cardsKey(); if (CARDS.d === D && CARDS.key === key) return;
  const t0 = performance.now();
  if (CARDS.d !== D) {                                     // once per card data: each card's priced grades, its words, its place by name
    const by = new Map();
    for (const r of D.rows) if (r[2] != null) { let o = by.get(r[0]); if (!o) by.set(r[0], o = {cid: r[0], rows: [], gs: []}); o.rows.push(r); }
    for (const c of IDX.list) {
      const o = by.get(c.cid); if (!o) continue;
      const k = D.cards[String(c.cid)], hay = v => { const t = foldTxt(v); return ' ' + norm(t) + (/['’]/.test(t) ? ' ' + norm(t.replace(/['’]/g, '')) : '') + ' '; };
      o.num = c.num; o.name = k[0]; o.hay = hay(k[0] + ' ' + k[1]); o.lab = hay(k[0] + ' ' + k[1] + ' ' + k[6]);   // (lab: with Card Ladder's own label)
      o.rows.sort((a, b) => a[1] - b[1]);
    }
    CARDS.list = [...by.values()].filter(o => o.hay);
    const col = new Intl.Collator('en', {numeric: true, sensitivity: 'base'});
    CARDS.list.slice().sort((a, b) => col.compare(a.name, b.name)).forEach((o, i) => { o.at = i; });
    CARDS.by = by;
    const val = k => parseFloat(k.slice(1).replace('_', '.')) + (/perfect/.test(k) ? 0.3 : /pristine/.test(k) ? 0.2 : 0);
    CARDS.grades = [...new Set(CARDS.list.flatMap(o => o.rows.map(r => D.gk[r[1]].split('|')[1])))].sort((a, b) => val(b) - val(a));
    CARDS.d = D; CARDS.n++;
  }
  const s = S.settings, minS = Math.max(0, +s.minSales || 0), minS12 = Math.max(0, +s.minSales12 || 0);
  for (const o of CARDS.list) o.gs = o.rows.map(r => {
    const gk = D.gk[r[1]], sp = spLevel(r); if (rowOut(r, gk, minS, minS12)) return {gk, ok: false, sp};
    const x = calc(cardSlab(o.cid, gk)); if (whyNot(x) || offBand(x)) return {gk, ok: false, sp};
    return {gk, ok: true, sp, ch: x.chance, roi: x.roi, pay: x.pay, std: x.std, pct: x.pct, ret: x.net != null && x.std > 0 && x.d < 1 ? Math.round(x.net / (x.std * (1 - x.d)) * 1000) : -1e9};
  });
  CARDS.key = key; CARDS.res = null; CARDS.ms = Math.round(performance.now() - t0);
}
const gradePass = gk => { const [g, k] = gk.split('|'); return (!UI.cgr || g === UI.cgr) && (!UI.cgd || k === UI.cgd); };
// the words typed: letters match the start of a word, "4/102" and "#215" the card's number, "sabrinas" also Sabrina's
function cardWords(q) {
  return String(q || '').trim().split(/\s+/).filter(Boolean).flatMap(t => /^#?[a-z]*\d+[a-z]*\/\S*$/i.test(t) || /^#\w+$/.test(t) ? [{n: numNorm(t.replace(/^#/, ''))}]
    : norm(foldTxt(t).replace(/['’]/g, '')).split(' ').filter(Boolean).map(w => ({w: ' ' + w, n: numNorm(w)})));
}
function cardsList() {                                     // the cards to show: [{o, gs, buys}], the best to buy first, then the rest by name
  cardsBuild();
  const sig = JSON.stringify([CARDS.n, CARDS.key, UI.cq, UI.cmode, UI.cgr, UI.cgd]);
  if (CARDS.res && CARDS.res.sig === sig) return CARDS.res;
  // its name, set and number first; Card Ladder's label only when they find nothing ("charizard" is not every card of a Charizard box)
  const ws = cardWords(UI.cq), ord = gOrder(), L = [], hit = k => CARDS.list.filter(o => ws.every(q => (q.w && o[k].includes(q.w)) || o.num === q.n)); let nb = 0, ng = 0, from = CARDS.list;
  if (ws.length) { from = hit('hay'); if (!from.length) from = hit('lab'); }
  for (const o of from) {
    const gs = UI.cgr || UI.cgd ? o.gs.filter(g => gradePass(g.gk)) : o.gs; if (!gs.length) continue;
    const buys = gs.filter(g => g.ok); if (!buys.length && !ws.length && UI.cmode !== 'all') continue;
    if (buys.length > 1) buys.sort(ord);
    if (buys.length) { nb++; ng += buys.length; }
    L.push({o, gs, buys});
  }
  L.sort((a, b) => a.buys.length && b.buys.length ? ord(a.buys[0], b.buys[0]) || a.o.at - b.o.at : (b.buys.length ? 1 : 0) - (a.buys.length ? 1 : 0) || a.o.at - b.o.at);
  return CARDS.res = {sig, L, nb, ng, words: ws.length > 0};
}
const cardsSig = () => JSON.stringify([D ? DSTATE : 'none:' + DSTATE, CARDS.d === D ? CARDS.n : -1, cardsKey(), UI.cq, UI.cmode, UI.cgr, UI.cgd, UI.cshow, UI.cardAdd, !!(UI.rec && UI.recMini), marketDown()]);
const cardSub = c => c[1] + (c[2] && !/\/none$/.test(c[2]) ? ' · ' + c[2] : '');
function cardRow(q) {
  const c = D.cards[String(q.o.cid)], u = clImg(c[7], 225), tags = q.gs.filter(g => g.ok).concat(q.gs.filter(g => !g.ok)), n = q.buys.length;
  return '<button class="row crow' + (n ? '' : ' few') + '" data-a="card" data-cid="' + q.o.cid + '"><span class="cthumb">' + (picOk(u) ? '<img data-src="' + esc(u) + '" alt="" referrerpolicy="no-referrer" onerror="picBad(this)">' : '') + '</span>' +
    '<span class="rmain"><span class="rname">' + esc(c[0]) + '</span><span class="rsub">' + esc(cardSub(c)) + '</span><span class="gtags">' + tags.slice(0, 6).map(g => '<span class="gtag' + (g.ok ? ' ok' : '') + '">' + esc(gkLabel(g.gk)) + (g.sp ? ' <i class="gsp sp' + g.sp + '">Spike</i>' : '') + '</span>').join('') + (tags.length > 6 ? '<span class="gtag">+' + (tags.length - 6) + '</span>' : '') + '</span></span>' +
    '<span class="rside">' + (n ? roiPill(Math.max(...q.buys.map(g => g.roi == null ? -Infinity : g.roi))) + '<span class="small">from ' + money(Math.min(...q.buys.map(g => g.pay))) + '</span>' : '<span class="small muted">not a buy</span>') + '</span></button>';
}
const cardsMoreBtn = (n, all) => n < all ? '<button class="btn" data-a="cmore" id="cards-more">Show ' + Math.min(60, all - n) + ' more (' + (all - n).toLocaleString('en-US') + ' left)</button>' : '';
function cardsBodyHtml() {
  const R = cardsList(), N = v => v.toLocaleString('en-US'), red = S.settings.gate && marketDown();
  const line = !R.words && UI.cmode !== 'all' ? N(R.nb) + ' Card' + (R.nb === 1 ? '' : 's') + ' · ' + N(R.ng) + ' Grade' + (R.ng === 1 ? '' : 's')   // the counts only (g55, Brett: the rest "is self explanatory"): they follow Show's settings
    : N(R.L.length) + ' Card' + (R.L.length === 1 ? '' : 's') + (R.words ? ' Found' : '') + ' · ' + N(R.nb) + ' Could Buy (' + N(R.ng) + ' Grade' + (R.ng === 1 ? '' : 's') + ')';
  let none = '';
  if (!R.L.length) {
    if (R.words) { const ws = cardWords(UI.cq), k = IDX.list.filter(c => ws.every(q => (q.w && c.hay.includes(q.w)) || c.num === q.n)).length;
      none = 'No card matches “' + esc(UI.cq.trim()) + '”' + (UI.cgr || UI.cgd ? ' at this grade' : '') + '.' + (k ? ' ' + N(k) + ' in the data ' + (k === 1 ? 'has' : 'have') + ' no Card Ladder price' + (UI.cgr || UI.cgd ? ' there' : '') + ' yet.' : ' Try fewer words or the card’s number.'); }
    else none = red ? 'The market is red and your gate is on (Show), so nothing counts as a buy.' : 'Nothing could be bought at your settings' + (UI.cgr || UI.cgd ? ' at this grade' : '') + '. Loosen them on Show, or tap All cards.';
  }
  return '<span class="small muted" id="cards-n">' + line + (red && R.L.length ? ' - the market is red and your gate is on' : '') + '</span>' + (none ? '<div class="empty">' + none + '</div>' : R.L.slice(0, UI.cshow).map(cardRow).join('') + cardsMoreBtn(UI.cshow, R.L.length));
}
function cardsHtml() {
  const head = '<div class="spread"><h1 class="h1">Cards</h1>';
  if (!D) return '<div class="stack">' + head + '</div><div class="empty">' + (DSTATE === 'loading' ? 'Loading your cards…' : 'Unlock on the Show tab to see your cards.') + '</div></div>';
  cardsBuild();
  const T = UI.cardAdd ? tableOf(UI.cardAdd) : null, val = k => /pristine/.test(k) ? '10 Pristine' : /perfect/.test(k) ? '10 Perfect' : k.slice(1).replace('_', '.');
  const opts = (list, cur) => list.map(q => '<option value="' + q[0] + '"' + (q[0] === cur ? ' selected' : '') + '>' + q[1] + '</option>').join('');
  return '<div class="stack">' + (T ? '<div class="addstrip" id="card-strip"><span>Adding to Table ' + T.n + ': find the card</span><button class="btn sm" data-a="cardcancel">Cancel</button></div>' : '') +
    head + '<span class="muted small">' + CARDS.list.length.toLocaleString('en-US') + ' with a Card Ladder price</span></div>' +
    '<div style="display:flex;gap:8px"><input class="input" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Search name, set or number" value="' + esc(UI.cq) + '" data-in="cq" aria-label="Search every card" id="cards-q">' +
      '<button class="btn" style="flex:none" data-a="cclear" id="cards-x"' + (UI.cq ? '' : ' hidden') + ' aria-label="Clear the search">✕</button></div>' +
    '<div class="seg" role="group" aria-label="Which cards">' + [['buy', 'Could buy'], ['all', 'All cards']].map(p => '<button class="' + (UI.cmode === p[0] ? 'on' : '') + '" data-a="cmode" data-v="' + p[0] + '">' + p[1] + '</button>').join('') + '</div>' +
    '<div style="display:flex;gap:8px"><select class="input" data-in="cgr" aria-label="Grader">' + opts([['', 'Any grader'], ['psa', 'PSA'], ['cgc', 'CGC']], UI.cgr) + '</select><select class="input" data-in="cgd" aria-label="Grade">' + opts([['', 'Any grade']].concat(CARDS.grades.map(k => [k, val(k)])), UI.cgd) + '</select></div>' +
    '<div class="stack" id="cards-body" style="gap:10px">' + cardsBodyHtml() + '</div></div>';
}
function cardsPaint() {                                    // the list only, never the box being typed in
  const b = $('cards-body'); if (!b) return;
  try { b.innerHTML = cardsBodyHtml(); $('main').dataset.cards = cardsSig(); cardsPics(); } catch (e) { b.innerHTML = '<div class="stack">' + drawErrHtml(e, 'The card list') + '</div>'; }
}
function cardsMore() {                                     // 60 more under the ones there (which keep their pictures)
  const b = $('cards-more'), R = cardsList(); if (!b) return;
  const from = UI.cshow; UI.cshow += 60;
  b.outerHTML = R.L.slice(from, UI.cshow).map(cardRow).join('') + cardsMoreBtn(UI.cshow, R.L.length);
  $('main').dataset.cards = cardsSig(); cardsPics();
}
// A ROW'S PICTURE IS ASKED FOR ONLY ONCE THE ROW HAS STOOD ON THE SCREEN A MOMENT: Card Ladder's pictures come in one size, the
// full one, and a show hall's signal is weak (the browser's own lazy loading fetches several screens ahead)
function cardsPics() {
  const m = $('main'), L = m ? [...m.querySelectorAll('.cthumb img[data-src]')] : [], load = im => { im.src = im.dataset.src; im.removeAttribute('data-src'); };
  if (!('IntersectionObserver' in window)) return L.forEach(load);
  if (CARDS.io) CARDS.io.disconnect();
  CARDS.io = new IntersectionObserver(es => es.forEach(e => { const im = e.target; clearTimeout(im.wait); if (e.isIntersecting) im.wait = setTimeout(() => { if (im.dataset.src && im.isConnected) { CARDS.io.unobserve(im); load(im); } }, 180); }), {root: m, rootMargin: '60px 0px'});
  L.forEach(im => CARDS.io.observe(im));
}
function cardsLeave(to) {                                  // another tab, Cancel, or the card added: no longer adding to a table; the list keeps its place
  const m = $('main'), from = UI.tab;
  if (from === 'cards' && to !== 'cards') { UI.ctop = UI.cardAdd ? 0 : m.scrollTop; setTimeout(() => { if (UI.tab !== 'cards') m.scrollTop = 0; }, 0); }
  if (to === 'cards' && from !== 'cards') setTimeout(() => { if (UI.tab === 'cards') m.scrollTop = UI.ctop; }, 0);
  if (UI.cardAdd && !(from === 'cards' && to === 'cards')) { UI.cardAdd = null; UI.cmode = UI.cprev || 'buy'; UI.cq = ''; UI.cshow = 60; }
}

/* ---------------- a card's sheet, and onto a table ---------------- */
function cardSet(cid, gk) { UI.card = {cid, gk}; UI.cardSl = cardSlab(cid, gk); }
function cardOpen(cid) {                                   // on its best grade to buy, else its first grade that passes the two selects
  cardsBuild();
  const o = CARDS.by.get(cid); if (!o || !o.gs.length) return;
  const gs = o.gs.filter(g => gradePass(g.gk)), b = gs.filter(g => g.ok).sort(gOrder())[0] || gs[0] || o.gs[0];
  cardSet(cid, b.gk); Object.assign(UI, {sheet: null, view: 'slab', cardPick: false, picBig: false, q: '', pickGk: null});
}
function cardSheetHtml(sl, x) {
  const o = CARDS.by.get(sl.cid), v = cardVerdict(x), T = UI.cardAdd ? tableOf(UI.cardAdd) : null, lab = esc(gkLabel(sl.gk));
  const add = T ? '<button class="btn primary" data-a="cardadd" data-id="' + esc(T.id) + '" id="card-add">Add ' + lab + ' to Table ' + T.n + '</button>'
    : UI.cardPick ? '<div class="card stack" style="gap:8px" id="card-to"><span class="label">Add ' + lab + ' to</span>' + tablesSorted().reverse().map(t => '<button class="btn" data-a="cardadd" data-id="' + esc(t.id) + '">Table ' + t.n + (t.vendor ? ' · ' + esc(t.vendor) : '') + '</button>').join('') + '<button class="btn" data-a="cardadd" data-id="new">New Table</button></div>'
    : '<button class="btn primary" data-a="cardpick" id="card-add">Add to a Table</button>';
  return picHtml(sl, x) + '<div class="stack" style="gap:6px"><span class="label">Grade · ✓ Could Be Bought at Your Ask</span><div class="gradepick" id="card-gks">' +
      ((o && o.gs) || []).map(g => '<button class="' + (g.gk === sl.gk ? 'on' : '') + '" data-a="cardgk" data-v="' + g.gk + '">' + esc(gkLabel(g.gk)) + (g.ok ? ' ✓' : '') + '</button>').join('') + '</div></div>' +
    rtBarHtml(sl, x) + '<div class="kpis" id="sh-kpis">' + kpisHtml(x) + '</div>' +
    priceCard(sl, x, stripHtml(v)) + salesCard(sl, x) +
    add + stepsCard(sl, x) + pricesCard(sl, x) + sellCard(sl, x) + pkCard(sl, x) + spCard(sl, x);
}
function cardAddTo(id) {                                   // the slab on the table: no cert, so no scans.csv, no cert page and no eBay check
  const c = UI.cardSl, back = !!UI.cardAdd; if (!UI.card || !c) return;
  const tid = id === 'new' ? newTable() : id, T = tableOf(tid); if (!T) return;
  const sl = {id: 's' + (S.seq++) + '-' + Date.now().toString(36), t: tid, grader: c.grader, cert: '', at: Date.now(), look: 'ok', how: 'name', byName: 1, mode: c.mode, vd: c.vd, vp: c.vp, st: c.st, cid: c.cid, gk: c.gk};
  if (c.vpTxt != null) sl.vpTxt = c.vpTxt; if (c.pkOk) sl.pkOk = c.pkOk; if (c.basis) sl.basis = c.basis; for (const k of ['soff', 'nr', 'smed', 'sidx', 'imp']) if (c[k] != null) sl[k] = c[k];
  S.slabs[sl.id] = sl; save();
  const one = mergeNamed(true).some(q => q.b === sl.id), nm = (D.cards[String(c.cid)] || [''])[0];
  UI.card = null; UI.cardPick = false;
  if (back) { cardsLeave('tables'); UI.tab = 'tables'; UI.openTable = tid; }
  render();
  if (back) setTimeout(() => { const r = [...document.querySelectorAll('#main .row')].find(q => q.dataset.id === sl.id); if (r) r.scrollIntoView({block: 'center'}); }, 30);   // the table, at the slab just added
  toast(one ? 'Table ' + T.n + ' already has this slab from the scanner, so it is kept as one.' : 'Added to Table ' + T.n + ': ' + nm + ' · ' + gkLabel(c.gk) + '.');
}
// ONE SLAB, NOT TWO: a card added by name whose slab the scanner then reads on the same table becomes that slab - with its cert,
// and the price and status given by name. One scanned slab takes one added by name (a second copy stays a second slab).
function mergeNamed(quiet) {
  const out = [], all = slabsArr();
  for (const b of all.filter(q => q.byName && !q.rec).sort((p, q) => p.at - q.at)) {
    const a = all.find(q => !q.demo && q.cert && q.t === b.t && q.look === 'ok' && q.cid === b.cid && q.gk === b.gk && !q.tookName && !q.rec && q.st !== 'bought' && q.st !== 'declined');
    if (!a) continue;
    if (a.vd == null && a.vp == null) { a.vd = b.vd; a.vp = b.vp; a.mode = b.mode; if (b.vpTxt != null) a.vpTxt = b.vpTxt; }
    if (a.st === 'new') a.st = b.st;
    if (!a.pkOk && b.pkOk) a.pkOk = b.pkOk;
    a.tookName = 1; delete S.slabs[b.id]; if (UI.sheet === b.id) UI.sheet = a.id;
    out.push({a: a.id, b: b.id});
    if (!quiet) toast('Table ' + ((tableOf(a.t) || {}).n || '?') + ': the ' + ((D && D.cards[String(a.cid)]) || ['card'])[0] + ' you added by name is now the scanned slab.');
  }
  if (out.length) save();
  return out;
}
// the website follows a scanned slab by its cert: how many have none (added by name) and stay in the phone's record only
function namedOut() { const n = slabsArr().filter(sl => sl.byName && sl.st !== 'bought').length; return n ? ' ' + n + ' slab' + (n === 1 ? '' : 's') + ' added by name (no cert number) ' + (n === 1 ? 'is' : 'are') + ' kept on this phone only.' : ''; }

/* ---------------- DETAILS (g62, 2026-12-24) ----------------
   Show's Details button. Brett: "In the Details area, we'll have different sections, kind of like different pages on OneNote,
   where when I click one, I can see a description of what it means ... condensed and clear. I would rather not have too much
   detail and too much fluff." DETAILS is the list of pages, in order: {k key, t title, s one line under it, c colour, html()}.
   A NEW PAGE = ONE MORE ENTRY. UI.det: null (Show itself) | 'list' | a page's key.
   Android's Back goes page -> list -> Show: each step in puts an entry in the browser's history (DET.n of them); leaving by a
   tab takes them out again.
   A PAGE WITH ITS OWN BUTTON ON SHOW (g92: Card Ladder Collector) opens straight from Show (DET.direct = its key): its Back, and
   Android's, go to Show and to that button (DET.btn), not to the list. Opened from the list, the same page goes back to the list. */
const DET = {n: 0, direct: null, btn: 'det-open'};
function detGo(v) {
  if (v !== 'list' && !DETAILS.some(p => p.k === v)) return;
  if (!UI.det) { DET.direct = v === 'list' ? null : v; DET.btn = v === 'list' ? 'det-open' : v + '-open'; }
  UI.det = v; try { history.pushState({ssc: 'det', v}, ''); DET.n++; } catch (e) {}
  render(); $('main').scrollTop = 0;
}
function detBack() {                                       // the page's own back button; the history follows (its popstate finds nothing left to do)
  if (!UI.det) return;
  const to = UI.det === 'list' || UI.det === DET.direct ? null : 'list'; UI.det = to; if (!to) DET.direct = null;
  if (DET.n > 0) { DET.n--; try { history.back(); } catch (e) {} }
  render(); detPlace();
}
function detDrop() { UI.det = null; DET.direct = null; const n = DET.n; DET.n = 0; if (n) { try { history.go(-n); } catch (e) {} } }
function detPlace() { if (UI.det) { $('main').scrollTop = 0; return; } const b = $(DET.btn) || $('det-open'); if (b) b.scrollIntoView({block: 'center'}); }   // back on Show: where the button is
window.addEventListener('popstate', e => {
  if (!UI.det) return;
  const v = e.state && e.state.ssc === 'det' ? e.state.v : null; if (v === UI.det) return;
  if (!v || v === 'list') DET.direct = null;
  DET.n = v === 'list' || (v && v === DET.direct) ? 1 : v ? 2 : 0; UI.det = v; render(); detPlace();
});
function detHtml() {
  const p = DETAILS.find(q => q.k === UI.det), back = '<button class="dtback" data-a="detback">' + ICON.back + '<span>' + (p && UI.det !== DET.direct ? 'Details' : 'Show') + '</span></button>';
  if (p) return '<div class="stack dt" id="det">' + back + '<h1 class="h1">' + esc(p.t) + '</h1>' + p.html() + '</div>';
  return '<div class="stack dt" id="det">' + back + '<h1 class="h1">Details</h1><div class="dtpages">' +
    DETAILS.map((q, i) => '<button class="dtpage" data-a="detpage" data-v="' + q.k + '" style="--sc:' + q.c + '"><span class="dtno">' + (i + 1) + '</span><span class="rmain"><span class="dtname">' + esc(q.t) + '</span><span class="rsub">' + esc(q.s) + '</span></span><span class="dtgo">' + ICON.back + '</span></button>').join('') + '</div></div>';
}
// a box of a page: its name on the tinted bar, as the sections of a slab's page
const dtSec = (cls, name, tag, body) => '<div class="card stack sec ' + cls + '"><div class="sechead spread"><span class="dth">' + name + '</span>' + (tag ? '<span class="dttag">' + tag + '</span>' : '') + '</div>' + body + '</div>';

/* 1. CL PRICE VS CL VALUE. The CL Price = cl_sales.py standard() / hl(): 30 days, else 60, else 90, 3 sales at least; past 60
   sales the plain median. The CL Value = Card Ladder's own help pages ("What is Card Ladder Value", the white paper, the
   algorithm for graded cards without a Ladder Profile), said in our words. The accuracy figures = card-data research E173 (few
   of a busy month's sales against the whole month's; the last sale standing in for the value) and E180 (who closes the gap).
   The five sales are made up; every other figure of the example is worked out here from them.
   g87 (2026-12-26; Brett: "I'm not sure what the index means or how that number is gathered. Is it specific to set or era or what, or
   the market?"; "How many sales does Hodges require? ... there should be like a table showing like the one that that has been chosen
   is enough"): What the Index Is = Card Ladder's white paper ("The Intersection of Player Indexes & Price Modeling"), in our words,
   and our own reading of its values (cl_sales.fit_index: one curve a Pokemon, nothing for 14 days). DT_IX: values read on 2026-12-20
   off sales of 2026-11-30 [set and grade, last sale, CL value]. How Many Sales It Needs = card-data research E194 (notes/33): DT_NEED
   [sales, typical miss %, within 10%, off by 20%+], drawn from every month of 30+ sales since 2025; it took the place of How the
   Number of Sales Matters. */
const DT_SALES = [100, 96, 110, 104, 150], DT_INDEX = [10000, 10200];
const DT_IX = [['Expedition, PSA 4', 650, 630], ['Flashfire, PSA 8', 420, 407], ['Skyridge, CGC 2.5', 840, 814], ['Pikachu, PSA 9', 1602, 1618]];
const DT_NEED = [[1, 7.7, 60, 16.5], [2, 5.7, 72, 8.9], [3, 4.7, 79, 5.2], [4, 4.0, 85, 2.9], [5, 3.6, 88, 1.9], [10, 2.4, 96, 0.4], [20, 1.4, 99, 0.1]];
function dtRest() {                                        // the pool today (a line once, $50-5,000, your sales minimums): the share whose CL price rests on 5 or more sales, on 4, on 3 (r[4])
  if (!D || !D.rows) return null;
  const s = S.settings, a = Math.max(0, +s.minSales || 0), b = Math.max(0, +s.minSales12 || 0), seen = new Set(), n = [0, 0, 0];
  for (const r of D.rows) {
    const c = D.cards[String(r[0])]; if (!c || c[8] !== 'read' || r[2] == null || r[2] < KBAND[0] || r[2] > KBAND[1] || !(r[4] >= 3) || (+r[7] || 0) < a || (r[5] || 0) < b) continue;
    const lk = (c[5] ? String(c[5]).replace(/^(matched|psa)-/, 'psa-') : 'pc-' + r[0]) + '|' + r[1]; if (seen.has(lk)) continue; seen.add(lk);
    n[r[4] >= 5 ? 0 : r[4] === 4 ? 1 : 2]++;
  }
  const t = n[0] + n[1] + n[2]; return t ? n.map(v => v / t * 100) : null;
}
function dtPrice() {
  const X = DT_SALES.slice().sort((a, b) => a - b), n = X.length, L = DT_SALES[n - 1], usd = v => '$' + Math.round(v);
  const P = []; X.forEach((a, i) => X.slice(i).forEach(b => P.push((a + b) / 2))); P.sort((a, b) => a - b);
  const mid = P[(P.length - 1) / 2], low = P.filter(v => v < mid).length, avg = X.reduce((a, b) => a + b, 0) / n, val = L * DT_INDEX[1] / DT_INDEX[0], nf = v => v.toLocaleString('en-US');
  // the picture: five sales, the price through the middle of them, the value up with the last one
  const y = v => 24 + (160 - v) * 1.6, x = i => 34 + i * 68, tx = (X1, Y1, t, c, a) => '<text x="' + X1 + '" y="' + Y1 + '" class="' + c + '" text-anchor="' + (a || 'middle') + '">' + t + '</text>';
  const pic = '<svg class="dtpic" viewBox="0 0 340 172" role="img" aria-label="Five sales: ' + DT_SALES.map(usd).join(', ') + '. The CL Price is ' + usd(mid) + ', the CL Value ' + usd(val) + '.">' +
    '<line x1="8" x2="332" y1="' + y(mid) + '" y2="' + y(mid) + '" class="lp"/><line x1="8" x2="332" y1="' + y(val) + '" y2="' + y(val) + '" class="lv"/>' +
    tx(332, y(mid) - 8, 'CL Price <tspan class="b">' + usd(mid) + '</tspan>', 'tl', 'end') + tx(332, y(val) - 9, 'CL Value <tspan class="b">' + usd(val) + '</tspan>', 'tl', 'end') +
    DT_SALES.map((v, i) => '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="5.5" class="' + (i === n - 1 ? 'dv' : 'dp') + '"/>' + tx(x(i), v > mid && i < n - 1 ? y(v) - 11 : y(v) + 19, usd(v), 'ts')).join('') +
    tx(8, 168, 'Oldest Sale', 'ts', 'start') + tx(332, 168, 'Latest Sale', 'ts', 'end') + '</svg>';
  const def = (c, t, a, b) => '<div class="dtdef ' + c + '"><span class="dtk">' + t + '</span><b>' + a + '</b><span class="small muted">' + b + '</span></div>';
  const row = (k, a, b) => '<span class="k">' + k + '</span><span>' + a + '</span><span>' + b + '</span>';
  const step = (i, t) => '<div class="dtstep"><span>' + i + '</span><p>' + t + '</p></div>';
  const grid = '<div class="dtgrid" style="grid-template-columns:repeat(' + (n + 1) + ',minmax(0,1fr))"><span></span>' + X.map(v => '<b>' + usd(v) + '</b>').join('') +
    X.map((a, i) => '<b>' + usd(a) + '</b>' + X.map((b, j) => j < i ? '<span></span>' : '<i class="' + ((a + b) / 2 === mid ? 'on' : '') + '">' + usd((a + b) / 2) + '</i>').join('')).join('') + '</div>';
  const chg = q => { const v = (q[2] / q[1] - 1) * 100; return '<span class="r ' + (v > 0 ? 'up' : 'dn') + '">' + (v > 0 ? '+' : '-') + Math.abs(v).toFixed(1) + '%</span>'; }, ixp = q => ((q[2] / q[1] - 1) * 100).toFixed(1).replace('-', '') + '%';
  const need = q => { const c = q[0] === 3 ? ' min' : ''; return '<span class="k' + c + '">' + q[0] + (c ? ' <small>Minimum</small>' : '') + '</span><span class="r' + c + '">' + q[1].toFixed(1) + '%</span><span class="r' + c + '">' + q[2] + '%</span><span class="r' + c + '">' + q[3].toFixed(1) + '%</span>'; };
  const hl = a => { const q = []; a.forEach((v, i) => a.slice(i).forEach(w => q.push((v + w) / 2))); q.sort((u, w) => u - w); const m = q.length >> 1; return q.length % 2 ? q[m] : (q[m - 1] + q[m]) / 2; };   // the formula itself, for the odd sale
  const odd = a => '<span class="k">' + a.map(usd).join(' · ') + '</span><b class="p">' + (hl(a) % 1 ? '$' + hl(a).toFixed(2) : usd(hl(a))) + '</b>', rest = dtRest(), of = k => DT_NEED.find(q => q[0] === k);
  return '<p class="dtlead">Both say what a slab is worth today. CL Price uses all the recent sales. CL Value uses only the latest one.</p>' +
    '<div class="card stack"><span class="label">Example: Five Sales of One Slab</span>' + pic +
      '<div class="dtdefs">' + def('p', 'CL Price', 'The middle of all recent sales', 'This app works it out. Your predicted profit starts from it.') + def('v', 'CL Value', 'The latest sale, moved by an index', 'Card Ladder sets it. Vendors usually price from it.') + '</div></div>' +
    dtSec('dt-n', 'Why CL Price Is More Accurate', '', '<div class="dttab"><span></span><b class="p">CL Price</b><b class="v">CL Value</b>' +
      row('Sales Used', 'All Recent', 'Latest Only') + row('One Odd Sale', 'Small Effect', 'Full Effect') + row('Typical Miss', '2.4%', '8.6%') + row('Within 10%', '96%', '56%') + row('Off by 20%+', '0.4%', '19%') + '</div>' +
      '<p>When the two differ, the value usually comes back to the price. It covers about 80% of the gap within a month.</p>' +
      '<p class="dtnote">From 235,000 tests: 10 sales of a busy slab against its whole month of sales. The latest sale stands in for CL Value, which usually matches it.</p>') +
    dtSec('dt-p', 'How CL Price Is Calculated', 'Hodges-Lehmann', '<div class="dtform"><span>CL Price</span><span>=</span><span>median of</span><span class="frac"><i>x<sub>i</sub> + x<sub>j</sub></i><i>2</i></span></div>' +
      '<p class="dtnote dtc">x is a sale. Every pair counts, and each sale is also paired with itself.</p>' +
      step(1, 'Take the last 30 days of sales. With fewer than 3, look back 60 days, then 90.') + step(2, 'Average every pair of sales.') + step(3, 'Sort the averages. The middle one is the CL Price.') +
      '<span class="label dtex">Example: The Average of Every Pair</span>' + grid +
      '<div class="dtsplit"><span>' + low + ' Lower</span><b>' + usd(mid) + '</b><span>' + (P.length - low - 1) + ' Higher</span></div>' +
      '<p>A plain average says ' + usd(avg) + ', because the ' + usd(L) + ' sale pulls it up.</p>' +
      '<p class="dtnote">With more than 60 sales, it is the middle sale itself, which is nearly the same.</p>') +
    dtSec('dt-p', 'How Many Sales It Needs', 'At Least 3', '<p>Hodges-Lehmann works with any number of sales, even 1. With 1 or 2 it is too often far off, so this app asks for 3. Fewer than 3 in 90 days: no CL Price.</p>' +
      '<div class="dtt dtneed"><b>Sales</b><b class="r">Typical Miss</b><b class="r">Within 10%</b><b class="r">Off by 20%+</b>' + DT_NEED.map(need).join('') + '</div>' +
      '<p>Going from 1 sale to 3 cuts the big misses from ' + Math.round(of(1)[3]) + '% to ' + Math.round(of(3)[3]) + '%. With 5 it is ' + Math.round(of(5)[3]) + '%. After 10, more sales add little.</p>' +
      '<span class="label dtex">Why 4 or 5 Beat 3: One Odd Sale</span><div class="dtodd">' + odd([100, 100, 150]) + odd([100, 100, 100, 150]) + '</div>' +
      '<p>With 3 sales, one odd sale still pulls the price. From 4 sales on, it cannot drag it away from the others.</p>' +
      (rest ? '<p>Today, <b>' + Math.round(rest[0]) + '%</b> of the slabs that meet your sales minimums have a CL Price built on 5 or more sales. Only ' + (rest[2] > 0 && rest[2] < 0.5 ? 'under 1' : Math.round(rest[2])) + '% rest on just 3.</p>' : '') +
      '<p class="dtnote">From 11,790 months with 30 or more sales. We picked a few of the sales at random and checked how far their CL Price landed from the whole month’s. For slabs with 10 to 29 sales a month, 3 sales missed by 5.6%.</p>') +
    dtSec('dt-v', 'How CL Value Is Calculated', 'Card Ladder', '<div class="dtform"><span>CL Value</span><span>=</span><span>Latest Sale</span><span>×</span><span class="frac"><i>Index Today</i><i>Index on Sale Day</i></span></div>' +
      '<p class="dtnote dtc">The next box explains the index.</p>' +
      '<span class="label dtex">Example: The Index Rose ' + Math.round((DT_INDEX[1] / DT_INDEX[0] - 1) * 100) + '% Since the Sale</span>' +
      '<div class="dtsum"><span>' + usd(L) + ' × ' + nf(DT_INDEX[1]) + ' ÷ ' + nf(DT_INDEX[0]) + ' =</span><b>' + usd(val) + '</b></div>' +
      '<p>The other four sales do not count.</p>' +
      '<span class="label dtex">Confidence: How Recent the Latest Sale Is</span>' +
      '<div class="dtconf">' + [[5, '2 Weeks'], [4, '1 Month'], [3, '3 Months'], [2, '6 Months'], [1, 'Older']].map(c => '<span style="--o:' + (c[0] * 0.09).toFixed(2) + '"><b>' + c[0] + '</b>' + c[1] + '</span>').join('') + '</div>' +
      '<p class="dtnote">A 5 means the sale is recent. It does not mean the value is right. For some cards, Card Ladder first drops sales far out of line.</p>') +
    dtSec('dt-v', 'What the Index Is', 'One per Pokémon', '<p>It is Card Ladder’s price level for one Pokémon. It covers all of that Pokémon’s cards together: every set, era and grade. It is not the whole market.</p>' +
      '<span class="label dtex">How Card Ladder Gets It</span>' +
      step(1, 'Take the latest sale of every card of that Pokémon.') + step(2, 'Add them up and divide by the number of cards.') + step(3, 'Do it again every night with the new sales.') +
      '<p class="dtnote">A card counts if it sold at least twice in the past year and once in the past 6 months.</p>' +
      '<span class="label dtex">Real Example: Sold Nov 30, Valued Dec 20</span>' +
      '<div class="dtt c4 dtix"><b>Charizard</b><b>Last Sale</b><b>CL Value</b><b>Change</b>' + DT_IX.map((q, k) => '<span class="k' + (k === 3 ? ' oth' : '') + '">' + q[0] + '</span>' + [1, 2].map(m => '<span class="' + (k === 3 ? 'oth' : '') + '">$' + nf(q[m]) + '</span>').join('') + chg(q).replace('class="r', 'class="' + (k === 3 ? 'oth ' : '') + 'r')).join('') + '</div>' +
      '<p>Different sets, years and grades, but every Charizard fell ' + ixp(DT_IX[0]) + ', because Charizard’s index did. Pikachu’s index rose ' + ixp(DT_IX[3]) + '.</p>' +
      '<p>So a CL Value can move because other cards of that Pokémon sold, even when yours did not. CL Price uses no index, only that slab’s own sales.</p>' +
      '<p class="dtnote">The index number means nothing by itself. Only its change since the sale counts. For the first 14 days, CL Value stays at the sale.</p>');
}
/* 1b. USING THE GAP (g67, 2026-12-24; added under what was there, which is unchanged). Brett: "I don't know how many cards of our
   pool have a CL value below CL price or vice versa ... maybe I can use this to my advantage and buy cards when the CL price is
   way above the CL value. Well, then should I also sell when the CL value is super high ... will this increase my chances and my
   profit ... should I apply it to all kinds ... I want to know if the number of cards that have been sold matters. I want to
   know if I'll be able to sell it at the CL price after a 2-month hold ... show any math that's involved, show the tables".
   "Price 10%+ Above" = ln(price / value) over ln 1.1 everywhere; "Value 10%+ Above" = the same the other way.
   THE FIGURES (card-data research; the latest sale of a month stands in for the value before 2026-10-29): what sold next = E181
   A / B (two tests: the very next sale after a read, 2 days on at the median, with Card Ladder's own values; the next month's price, with the stand-in); the three groups and selling by the gap = E181 C (73,205 buys 2022-01 on, every month and kind, 0.9 x the value paid,
   sold 2 months on at that month's CL price less the fee); the steps of the gap, where the sale lands, kind by kind and by
   the month's sales = E182; the value moving 82% and the price 16% of a gap = E180. The pool today is counted here, live. The Vendor's Last 5 Sales (g77) = E187 (e187_hope.py): the same month-ends, the average of the last 5 sales
   and the latest sale against the 30-day CL price, sold 2 months on. */
const DTG = {key: '', v: null}, DTG_EX = [676.38, 612.75], DTG_EXN = 700;   // the example of a miss: Pikachu #SWSH020 (PriceCharting 1098357) PSA 10, September 2026's CL price and value, October's CL price
function dtGapNow() {                                      // the pool today by the gap, in slabs sold last month: kindCount's pool (one line once, $50-5,000, your sales minimums, not kept out for its price) with a value on file
  if (!D || !D.rows || !IDX) return null;
  const s = S.settings, fc = D.fc, minS = Math.max(0, +s.minSales || 0), minS12 = Math.max(0, +s.minSales12 || 0), sig = fc && fc.sig, mask = sig && fc.tables ? kMask() : 0;
  const key = [minS, minS12, mask, D.built, D.rows.length].join('|'); if (DTG.key === key) return DTG.v;
  const seen = new Set(), A = Math.log(1.1), all = [0, 0, 0], mine = [0, 0, 0];
  for (const r of D.rows) {
    const c = D.cards[String(r[0])]; if (!c || c[8] !== 'read') continue;
    const lk = (c[5] ? String(c[5]).replace(/^(matched|psa)-/, 'psa-') : 'pc-' + r[0]) + '|' + r[1]; if (seen.has(lk)) continue; seen.add(lk);
    const n = +r[7] || 0, std = r[2]; if (!n || std == null || std < KBAND[0] || std > KBAND[1] || !(r[10] > 0)) continue;
    if (n < minS || (minS12 > 0 && (r[5] || 0) < minS12) || pkOut(r[11])) continue;
    const g = Math.log(std / r[10]), i = g > A ? 0 : g < -A ? 2 : 1; all[i] += n;
    const li = sig ? IDX.lines.indexOf(D.gk[r[1]]) : -1, sv = li >= 0 ? (sig[String(r[0])] || {})[li] : null;
    if (sv != null && (mask >> ((sv >> 10) & 15)) & 1) mine[i] += n;
  }
  DTG.key = key; DTG.v = {all, mine: mine[0] + mine[1] + mine[2] > 0 ? mine : null};
  return DTG.v;
}
const detSig = () => UI.det === 'price' || UI.det === 'fraud' || UI.det === 'kinds' || UI.det === 'clc' ? '|' + ((D && D.built) || '') + (UI.det === 'kinds' ? [S.settings.hold, S.settings.under, S.settings.rng, S.settings.kinds].join() : '') : UI.det === 'mix' ? '|' + [numSet('capital'), slabsN()] : UI.det === 'sell' || UI.det === 'spike' ? '|' + [(D && D.built) || '', S.settings.minSales, S.settings.minSales12] : UI.det === 'invest' ? '|' + [DSTATE, (D && D.built) || ''].concat(['hold', 'under', 'recent', 'minRoi', 'kinds', 'minSales', 'minSales12', 'capital', 'slabs', 'gate'].map(k => S.settings[k])) : '';   // the pages with a live count are drawn again when new card data arrives
function dtUse() {
  const pc = (v, d) => { if (d === 0) v = Math.round(v) || 0; return (v > 0 ? '+' : v < 0 ? '-' : '') + Math.abs(v).toFixed(d == null ? 1 : d) + '%'; }, sg = (v, d) => { const q = d === 0 ? Math.round(v) || 0 : v; return '<span class="' + (q > 0 ? 'up' : q < 0 ? 'dn' : '') + '">' + pc(v, d) + '</span>'; };
  const usd = v => (v < 0 ? '-' : '') + '$' + Math.abs(v).toFixed(2), nf = v => Math.round(v).toLocaleString('en-US');
  const tab = (cls, head, rows) => '<div class="dtt ' + cls + '">' + head.map((h, i) => '<b' + (i ? ' class="r"' : '') + '>' + h + '</b>').join('') + rows.map(r => r.map((c, i) => '<span class="' + (i ? 'r' : 'k') + '">' + c + '</span>').join('')).join('') + '</div>';
  const leg = (name, items) => '<span class="label">' + name + '</span><div class="dtleg l2">' + items.map(q => '<span><i class="' + q[0] + '"></i>' + q[1] + '</span>').join('') + '</div>';
  const bar = (c, v, t) => '<span class="dtbar ' + c + '"><i style="width:calc(var(--bw,.62)*' + v + '%)"></i><em>' + v + '%' + (t ? ' <small>' + t + '</small>' : '') + '</em></span>';
  const pair = rows => '<div class="dtbars">' + rows.map(q => '<span class="k">' + q[0] + '</span><span>' + bar('n', q[1], sg(q[2], 0)) + bar('p', q[3], sg(q[4], 0)) + '</span>').join('') + '</div>';
  // 2. the two accuracy tests (g68: apart, each saying what it is measured against; Brett: "I didn't know the hold was after month to measure a miss or next sale or what")
  const acc = (name, sub, rows) => '<span class="label dtex">' + name + '</span><p class="dtnote">' + sub + '</p><div class="dttab w"><span class="k h">Typical Miss</span><b class="p">CL Price</b><b class="v">CL Value</b>' +
    ['Every Slab', 'Price 10%+ Above', 'Value 10%+ Above', 'Closer More Often'].map((k, i) => '<span class="k">' + k + '</span><span>' + rows[i][0] + '</span><span>' + rows[i][1] + '</span>').join('') + '</div>';
  // 1. the pool today
  const now = dtGapNow(), stk = (name, a) => { const t = a[0] + a[1] + a[2], w = a.map(v => Math.round(v / t * 100)); w[1] = 100 - w[0] - w[2];
    return '<div class="dtstk"><span class="k">' + name + '</span><div>' + ['p', 'n', 'v'].map((c, i) => !a[i] ? '' : '<i class="' + c + '" style="flex-grow:' + (a[i] / t * 100).toFixed(1) + '">' + w[i] + '%</i>').join('') + '</div></div>'; };
  const pool = !now || !(now.all[0] + now.all[1] + now.all[2]) ? '<p class="dtnote">Unlock the app on Show to count your pool.</p>'
    : stk('Whole Pool', now.all) + (now.mine ? stk('Your Kinds', now.mine) : '') +
      '<div class="dtkey"><span><i class="p"></i>CL Price 10%+ Above CL Value</span><b>' + nf(now.all[0]) + '</b><span><i class="n"></i>Within 10% of Each Other</span><b>' + nf(now.all[1]) + '</b><span><i class="v"></i>CL Value 10%+ Above CL Price</span><b>' + nf(now.all[2]) + '</b></div>' +
      '<p class="dtnote">Counted in slabs sold last month: $50 to $5,000, with your sales minimums.' + (now.mine ? ' Your Kinds are the ones ticked on Show.' : '') + '</p>';
  // 3. the arithmetic of one buy: value $100, 10% under
  const V = 100, pay = V * 0.9, ex = [100, 110, 120].map(P => { const keep = P * (1 - FEE); return ['$' + P, usd(keep), '<span class="' + (keep > pay ? 'up' : 'dn') + '">' + (keep > pay ? '+' : '') + usd(keep - pay) + '</span>', sg((keep / pay - 1) * 100)]; });
  const even = (0.9 / (1 - FEE) - 1) * 100, keepPc = ((1 - FEE) * 100).toFixed(1);
  // 4. made money by the size of the gap
  const lad = [['Price 30%+ Above', 90, 35.6, 'p'], ['Price 20-30%', 80, 16.7, 'p'], ['Price 10-20%', 69, 9.3, 'p'], ['Price 3-10%', 57, 3.0, 'p'], ['Within 3%', 48, -0.8, 'n'], ['Value 3-10%', 38, -5.0, 'v'], ['Value 10-20%', 28, -11.2, 'v'], ['Value 20%+ Above', 12, -26.7, 'v']];
  const sell = [['At or Above CL Price', 47], ['No More Than 5% Under', 59], ['No More Than 10% Under', 70], ['Above CL Value', 84]];
  const kinds = [['Classic / Mid Era', 65, 10.4, 91, 31.3], ['Vintage', 50, 0.2, 88, 21.0], ['Passes', 57, 3.6, 85, 20.0], ['CGC, Older Eras', 51, 0.2, 85, 23.6], ['No Era', 49, -0.2, 84, 18.7], ['Fails Own Rule', 50, -0.1, 78, 15.0], ['CGC, Newer Eras', 43, -4.7, 69, 13.9], ['Market Ran', 36, -7.1, 65, 9.7], ['New', 32, -11.0, 44, -3.3]];
  const busy = [['3-5 Sales', 50, -0.2, 81, 20.1], ['6-11 Sales', 50, 0.0, 83, 19.3], ['12-29 Sales', 46, -1.9, 77, 15.0], ['30+ Sales', 42, -4.2, 59, 4.9]];
  const step = (i, t) => '<div class="dtstep"><span>' + i + '</span><p>' + t + '</p></div>';
  return '<div class="dtpart"><h2>Using the Gap</h2><p>The gap is how far CL Price sits above or below CL Value. “Price 10%+ Above” means CL Price is at least 10% over CL Value.</p></div>' +
    dtSec('dt-n', 'Your Pool Today', 'Live', pool) +
    dtSec('dt-n', 'Which Predicts Better', '2 Tests', '<p>We went back to past dates and wrote down both numbers. Then we checked what the slab sold for later. The miss is how far off each number was.</p>' +
      '<p>This only checks accuracy. Nothing is bought or held here.</p>' +
      '<span class="label dtex">Example: Pikachu #SWSH020, PSA 10</span>' + tab('c4', ['2026', 'September', 'October', 'Miss'], DTG_EX.map((v, i) => [['CL Price', 'CL Value'][i], usd(v), usd(DTG_EXN), ((DTG_EXN / v - 1) * 100).toFixed(1) + '%'])) +
      '<p class="dtnote dtc">$' + DTG_EXN + ' is October’s CL Price.<br>$' + DTG_EXN + ' ÷ ' + usd(DTG_EX[0]) + ' = ' + (DTG_EXN / DTG_EX[0]).toFixed(3) + ', so CL Price was ' + ((DTG_EXN / DTG_EX[0] - 1) * 100).toFixed(1) + '% off.</p>' +
      acc('Test 1: The Very Next Sale', 'Usually 2 days later. One sale, so the misses are bigger.', [['15.0%', '17.3%'], ['17.1%', '21.0%'], ['17.0%', '24.0%'], ['56%', '43%']]) +
      acc('Test 2: One Month Later', 'Against next month’s CL Price, the middle of that month’s sales.', [['9.3%', '12.6%'], ['9.9%', '20.0%'], ['11.0%', '17.6%'], ['58%', '39%']]) +
      '<p>CL Price wins every row of both tests. When the two disagree, the next sale lands between them, closer to CL Price.</p>' +
      '<p class="dtnote">The misses are the middle ones: half were smaller, half were bigger. Test 1: 4,819 slabs, with Card Ladder’s own values. Test 2: 87,741 monthly checks since 2022, where the month’s last sale stands in for CL Value.</p>') +
    dtSec('dt-p', 'Why the Gap Pays', 'Math', '<div class="dtform sm"><span>ROI</span><span>=</span><span class="frac"><i>CL Price × ' + keepPc + '%</i><i>CL Value × 90%</i></span><span>− 1</span></div>' +
      '<p class="dtnote dtc">' + keepPc + '% is what eBay’s fee leaves. 90% is paying 10% under CL Value.</p>' +
      '<span class="label dtex">Example: CL Value $100, You Pay $90</span>' + tab('c4', ['CL Price', 'After Fee', 'Profit', 'ROI'], ex) +
      '<p>With no gap you lose ' + Math.abs((1 - FEE) / 0.9 * 100 - 100).toFixed(1) + '%: the fee is bigger than your discount. You break even when CL Price is ' + even.toFixed(1) + '% above CL Value. Each extra 1% of gap adds about 1% of ROI.</p>' +
      '<p class="dtnote">If the slab sells at today’s CL Price.</p>') +
    dtSec('dt-p', 'Buying by the Gap', '2-Month Hold', tab('c3', ['Bought When', 'Typical ROI', 'Made Money'], [['Price 10%+ Above', sg(16.0), '77%'], ['Every Slab', sg(-1.4), '48%'], ['Value 10%+ Above', sg(-15.6), '22%']]) +
      '<span class="label dtex">Made Money, by Size of the Gap</span>' +
      '<div class="dtbars dtlad">' + lad.map(q => '<span class="k">' + q[0] + '</span><span>' + bar(q[3], q[1]) + '</span><span class="r">' + sg(q[2]) + '</span>').join('') + '</div>' +
      '<p>The bigger the gap, the better. It held in every year since 2022, in rising and in falling markets.</p>' +
      '<p class="dtnote">73,205 buys since 2022, every kind and every month. Paid 10% under CL Value, sold 2 months later after eBay’s fee. Typical ROI is the middle result.</p>') +
    dtSec('dt-p', 'Selling at CL Price', 'After 2 Months', '<p>Slabs bought with the price 10%+ above. Their typical sale was 1.3% under the CL Price of the day they were bought.</p>' +
      '<span class="label">Share That Sold</span><div class="dtbars">' + sell.map(q => '<span class="k">' + q[0] + '</span><span>' + bar('p', q[1]) + '</span>').join('') + '</div>' +
      '<p>So expect about CL Price, a little under, and rarely as low as CL Value. The price gives back a sixth of the gap on average. The app takes off a quarter, to be careful.</p>') +
    dtSec('dt-v', 'Selling When Value Is Higher', '', tab('c3', ['Sold After', 'Typical ROI', 'Made Money'], [['Value Caught Up', sg(17.1), '77%'], ['Value Still Lower', sg(16.8), '77%']]) +
      '<p class="dtnote">Bought with the price 10%+ above, sold 2 to 3 months later.</p>' +
      '<p>Waiting for CL Value to catch up with CL Price gains nothing. A month later the gap is gone, whatever it was. It is the value that moves: 82% of the way, against 16% for the price.</p>' +
      '<p>Sell when your hold is up.</p>') +
    dtSec('dt-n', 'Kind by Kind', '2-Month Hold', leg('Made Money · Typical ROI', [['n', 'Every Slab'], ['p', 'Price 10%+ Above']]) + pair(kinds) +
      '<p>The gap helps in every kind. New cards still lose with it, so keep New off.</p>' +
      '<p class="dtnote">Fails Own Rule: fails only its own rule. Market Ran: its part of the market ran. Busy and thin are counted together.</p>') +
    dtSec('dt-n', 'Thin or Busy Slabs', '2-Month Hold', leg('Made Money · Typical ROI', [['n', 'Every Slab'], ['p', 'Price 10%+ Above']]) + pair(busy) +
      '<p>It holds for thin and for busy slabs. The busiest gain less because nearly half of them are New or Market Ran. Without those: 79%.</p>' +
      '<p class="dtnote">Sales are the slab’s sales in the month it was bought.</p>') +
    dtSec('dt-e', 'The Vendor’s Last 5 Sales', '', '<p>A vendor may average the last 5 sales. That average is usually close to your CL Price, so it is a bargain less often than CL Value is.</p>' +
      dtThree('', ['', 'CL Value', 'Avg of 5'], [['10%+ Under CL Price', '22%', '6%'], ['Within 5% of It', '28%', '55%']]) +
      '<span class="label dtex">When It Was 10%+ Under, 2 Months Later</span>' + dtThree('', ['', 'CL Value', 'Avg of 5'], [['Sold vs CL Price', dtCol(-1.6), dtCol(-9.9)], ['Typical ROI', dtCol(16.9), dtCol(-0.1)], ['Made Money', '78%', '50%']]) +
      '<p><b>One low sale is usually luck. Five low sales usually mean the price dropped.</b> So the best buy is a low CL Value while the last 5 still average near your CL Price: 82% of those made money.</p>' +
      '<p class="dtnote">Paid 10% under each one. 96,876 month-ends since 2022, slabs with 48+ sales a year. The latest sale stands in for CL Value.</p>') +
    dtSec('dt-e', 'Bargaining', 'Last 5 Sales', step(1, '<b>Start</b> at 10% under CL Value.') + step(2, '<b>If the vendor calls the last sale an outlier,</b> open Last 5 Sales on the slab’s page. Set Sales to Use to 3, so the low sale stays in.') +
      step(3, '<b>Try Average and Median.</b> Offer under the lower one.') + step(4, '<b>Check Most You Can Pay.</b> If You Pay is at or under it, you can still buy.') +
      '<span class="label dtex">Why the Low Sale Should Stay In</span>' + dtThree('', ['Offer Based On', 'Typical ROI', 'Made Money'], [['Latest Sale', dtCol(29.4), '88%'], ['Avg of 3, With It', dtCol(0.5), '51%'], ['Avg of 3 Before It', dtCol(-10.1), '30%']]) +
      '<p class="dtnote">7,041 past slabs whose latest sale was 20%+ under CL Price. Each bought at 10% under, with a 2-month hold.</p>' +
      '<p>Show sets the default for every slab. A slab’s page changes only that slab. CL Price never changes.</p>') +
    dtSec('dt-e', 'Average, Median and Index', 'Last 5 Sales', '<div class="dtli">' + [['Average', 'All the sales added up and divided. One odd sale moves it a lot.'], ['Median', 'The sale in the middle. One odd sale hardly moves it.'], ['Index', 'Moves each older sale to what it is worth today, as Card Ladder does for CL Value. Every Pokémon has its own index.']].map(q => '<b>' + q[0] + '</b><p>' + q[1] + '</p>').join('') + '</div>' +
      '<span class="label dtex">Example: Kingdra EX #92, PSA 9</span>' + dtThree('', ['Sales to Use', 'Average', 'Median'], [['3', '$653', '$615'], ['5', '$800', '$805'], ['5, Index On', '$767', '$770']]) +
      '<p class="dtnote">Its last 5 sales: $540, $615, $805, $1,200 and $840. With the index on, they count as $526, $606, $770, $1,141 and $791.</p>' +
      '<p><b>Average or Median?</b> They are equally accurate. Both usually miss the next month’s price by 9%.</p>' +
      '<p><b>Leave Index off</b> unless the vendor talks in CL Values. Card Ladder leaves a sale alone for 14 days, so it does little for busy slabs. When the 5 sales were 3 to 6 weeks old, it made them a worse guess: 26% off, against 23%.</p>' +
      '<p><b>Odd sales:</b> Show’s Still to Find and History skip a sale under a quarter of CL Price, or over 4 times it. A slab’s page and your buys still count it, so you can still ask for that price.</p>' +
      '<p class="dtnote">We read each index back from Card Ladder’s own values. It is usually within 1.4%.</p>') +
    dtSec('dt-g', 'What to Do', '', step(1, '<b>Buy</b> where CL Price is above CL Value. The bigger the gap, the better.') + step(2, '<b>Pass</b> where CL Value is 10%+ above CL Price. Only 22% of those made money.') +
      step(3, '<b>Sell</b> when your hold is up, at about CL Price. Do not wait on the value.') + step(4, '<b>Use it</b> in every kind you tick. Leave New off.') +
      '<p>The app already does 1 and 2: each slab’s Total ROI counts its gap, and Min ROI on Show drops the rest.</p>' +
      '<p class="dtnote">Limits: before November 2026 the latest sale stands in for CL Value. A vendor who knows the recent sales may not sell 10% under a low value. The history has one fall and one rise, and it is not a promise.</p>');
}
/* 2. DETECTING FRAUD (g69, 2026-12-24). Brett: "add a page called detecting fraud. For what the psa and cgc recommends on how they
   look for fake graded slabs. And what the price checker does, and how the thresholds are determined for price checker, and eBay
   store lookup, tcg store lookup, eBay cert lookup and anything else we do to protect against fraud."
   WHERE IT COMES FROM. The slab: PSA's Security: A Buyer's Guide, its Security page and its Cert Verification note; CGC's Holder
   and Label page and its CEO's letter of 2024-02-19 - in our words. The price check: cl_sales.py PRICE CHECKS (the limits),
   graded_asks.py judge() (the listings), THE GOING PRICE above (what a warning does), card-data research notes/09 with S01 (what
   the price did 60 to 120 days later; each sign alone; the three groups are weighted over the price bands). The eBay store:
   seller_check.py RULES. The TCGplayer store: TCG_RULE. The cert lookup: the trials of 2026-12-22 (58 of 122 quick; 22 of 23 with
   the hard search; 34 of 156 listings state no number). IF ONE OF THOSE LIMITS CHANGES, CHANGE THE PAGE TOO. */
const DTF = {key: '', v: null};
function dtPkNow() {                                       // the price check today, over every priced slab: each card at each grade once, $50-5,000
  if (!D || !D.rows) return null;
  const key = [D.built, D.rows.length].join('|'); if (DTF.key === key) return DTF.v;
  const seen = new Set(), n = [0, 0, 0];
  for (const r of D.rows) {
    const c = D.cards[String(r[0])], std = r[2]; if (!c || c[8] !== 'read' || std == null || std < KBAND[0] || std > KBAND[1]) continue;
    const lk = (c[5] ? String(c[5]).replace(/^(matched|psa)-/, 'psa-') : 'pc-' + r[0]) + '|' + r[1]; if (seen.has(lk)) continue; seen.add(lk);
    n[!r[11] ? 0 : r[11][0] >= 2 ? 2 : 1]++;
  }
  DTF.key = key; DTF.v = n; return n;
}
const DTF_SALES = [500, 500, 500, 1500, 1500];             // the example: three real sales, then two fake ones
function dtFraud() {
  const nf = v => Math.round(v).toLocaleString('en-US'), usd = v => '$' + nf(v), link = (u, t) => '<a href="' + u + '" target="_blank" rel="noopener">' + t + '</a>';
  const li = rows => '<div class="dtli">' + rows.map(r => '<b>' + r[0] + '</b><p>' + r[1] + '</p>').join('') + '</div>', step = (i, t) => '<div class="dtstep"><span>' + i + '</span><p>' + t + '</p></div>';
  const part = (t, p) => '<div class="dtpart"><h2>' + t + '</h2><p>' + p + '</p></div>', ex = t => '<span class="label dtex">' + t + '</span>';
  const who = [['Copied Cert Number', 'Grader’s Photo', 0], ['Case Glued Shut Again', 'Edges and Flex', 0], ['Fake Label', 'Light Test', 0], ['Price Pushed Up', 'Price Check', 1], ['Price Lifted by High Sales', 'Spike Check', 1], ['Shady Seller', 'Store Lookups', 1], ['Same Slab Elsewhere', 'Cert Lookup', 1]];
  // the example: the CL Price of the five sales (every pair, the middle one) and what the check counts
  const P = []; DTF_SALES.forEach((a, i) => DTF_SALES.slice(i).forEach(b => P.push((a + b) / 2))); P.sort((a, b) => a - b);
  const cl = P[(P.length - 1) / 2], hi = DTF_SALES.filter(v => v >= 1.3 * cl).length, lo = DTF_SALES.filter(v => v <= 0.7 * cl).length, n = DTF_SALES.length;
  // today
  const now = dtPkNow(), t = now ? now[0] + now[1] + now[2] : 0, w = t ? now.map(v => Math.round(v / t * 100)) : null; if (w) w[0] = 100 - w[1] - w[2];
  const today = !t ? '' : ex('Today, in ' + nf(t) + ' Priced Slabs') + '<div class="dtstk one1"><div>' + ['n', 'v', 'r'].map((c, i) => now[i] ? '<i class="' + c + '" style="flex-grow:' + (now[i] / t * 100).toFixed(1) + '">' + w[i] + '%</i>' : '').join('') + '</div></div>' +
    '<div class="dtleg l2"><span><i class="n"></i>No Sign</span><span><i class="v"></i>Mild</span><span><i class="r"></i>Suspect</span></div>';
  // the signs by the names the Price Check gives them: [name, the limit, fell 25%+ when it was the only sign]
  const sig = (name, rows) => '<b class="g">' + name + '</b>' + rows.map(r => '<span class="k"><b>' + r[0] + '</b><small>' + r[1] + '</small></span>' + (r[2] == null ? '<span class="nt">Too New</span>' : '<span>' + r[2] + '%</span>')).join('');
  const strong = [['Rose Alone', 'Up 2.7 times more than the card’s other grades in a year', 23], ['Sales Well Under the Price', '2 or more are 30%+ under it, out of 3 to 9 sales', 19], ['Newest Sales Are Lower', 'The 2 newest are 20%+ under the price', 18],
    ['Priced Above a Better Grade', '5%+ more than the next grade up', 13], ['Copies Sit Unsold Under the Price', '3 or more eBay sellers ask 25%+ less for a week or more', null]];
  const weak = [['One Sale Far Below the Rest', 'The price is 2.5 times that sale, out of 3 to 9', 13], ['Sales Well Under the Price', '1 in 10 is 30%+ under it, out of 10 or more', 12], ['Same Slab Sold Again for Less', '15%+ less, within 60 days', 10],
    ['Two Prices at Once', '2 or more, and 1 in 5, are 30%+ above the price', 9], ['Rose More Than the Other Grades', '1.8 to 2.7 times more in a year', 8], ['One Sale Far Above the Rest', '2.5 times the price, out of 3 to 9', 7], ['Copies Listed Under the Price', 'As above, but from 2 sellers', null]];
  const grp = [['No Sign', 6, 29, 'n'], ['Mild', 8, 37, 'v'], ['Suspect', 20, 49, 'r']];
  const bars = (i, k) => '<div class="dtbars">' + grp.map(g => '<span class="k">' + g[0] + '</span><span><span class="dtbar ' + g[3] + '"><i style="width:' + (g[i] * k) + '%"></i><em>' + g[i] + '%</em></span></span>').join('') + '</div>';
  // a store's three answers
  const store = rows => '<div class="dt4"><span></span><b class="up">Trusted</b><b class="am">Be Careful</b><b class="dn">Not Trusted</b>' + rows.map(r => r.map((c, i) => '<span' + (i ? '' : ' class="k"') + '>' + c + '</span>').join('')).join('') + '</div>';
  const T = TCG_RULE, near = v => (v - 0.1).toFixed(1);
  return '<p class="dtlead">Two things can be fake: the slab or its price. You check the slab. The app checks the price and the seller.</p>' +
    '<div class="card stack"><span class="label">What Can Go Wrong, and What Catches It</span><div class="dtwho">' + who.map(q => '<span class="k">' + q[0] + '</span><span>' + q[1] + '</span><i class="' + (q[2] ? 'by' : 'you') + '">' + (q[2] ? 'App' : 'You') + '</i>').join('') + '</div></div>' +
    part('The Slab', 'What PSA and CGC tell buyers to check, in our words.') +
    dtSec('dt-s', 'A Real Cert Number Is Not Proof', 'Key', '<p>PSA warns that fakes carry real cert numbers, copied from public listings. The lookup then shows a real card with a real grade.</p>' +
      '<p>So compare the grader’s photo with the card in your hand. Look at the centering, the corners and any marks. Those belong to one card only.</p>' +
      '<p><b>In the app:</b> open the slab and tap its Cert Number under Specifications. That opens the grader’s own page.</p>' +
      '<p class="dtnote">Our advice: open it from the app, not from the label’s QR code. A fake label can lead to a fake page. Older PSA slabs may have no photo.</p>') +
    dtSec('dt-s', 'What PSA Says to Check', 'PSA', li([['Edges', 'Cloudy or cracked edges can mean the case was opened.'], ['Flex', 'A sealed case is stiff. One that bends may have been glued shut.'], ['Light', 'Hold the label up to a light. You should see the print on the other side. A label that blocks the light may have a fake front.'],
        ['Logo', 'Tilt the label. The Lighthouse logo turns on and off.'], ['UV', 'Under a UV light, PSA logos show on the back of the label.'], ['Seller', 'Buy from dealers with a good name. Be careful when a deal looks too good.'], ['Doubt', 'Make the sale depend on PSA checking the slab first. An honest seller should agree.']]) +
      '<p class="dtnote">Logo and UV: labels made since 2017. Read more: ' + link('https://www.psacard.com/services/psasecurityabuyersguide', 'PSA’s Buyer’s Guide') + '.</p>') +
    dtSec('dt-s', 'What CGC Says to Check', 'CGC', li([['Photos', 'Look up the cert and compare the photos. CGC takes pictures of the cards it grades.'], ['Label', 'Real labels have tiny printing, holographic foil, and ink that shows under a UV light.'], ['QR', 'The code on the back opens the card and its photos on cgccards.com.'],
        ['Case', 'The case is welded shut, so it is hard to open without leaving marks.'], ['Seller', 'Buy from authorized dealers, or from sites that protect buyers.']]) +
      '<p class="dtnote">Read more: ' + link('https://www.cgccards.com/card-grading/holder-label', 'CGC’s Holder and Label') + '.</p>') +
    part('The Price', 'A slab can be real and its price fake.') +
    dtSec('dt-v', 'What the Price Check Does', '', '<p>A seller can buy his own card with a second account, so its price looks higher. Only eBay can see who the buyer was. So the app looks for the marks this leaves in the sales.</p>' +
      ex('Example: 3 Real Sales, Then 2 Fake Ones') + '<div class="dtchips">' + DTF_SALES.map((v, i) => '<span' + (i > 2 ? ' class="on"' : '') + '>' + usd(v) + '</span>').join('') + '</div>' +
      '<p>CL Price now says <b>' + usd(cl) + '</b>, twice what the card is worth. The check sees ' + hi + ' of ' + n + ' sales 30%+ above that price and ' + lo + ' of ' + n + ' sales 30%+ under it, and marks it <b>Suspect</b>.</p>' +
      ex('What Each Result Means') + li([['Mild', 'One weaker sign. It stays in your buys, sometimes at a lower selling price.'], ['Suspect', 'One strong sign, or two weaker ones. It stays in your buys, but the app expects a lower selling price.'], ['Kept Out', 'Suspect, and copies sit unsold or the same slab sold again for less. It is out of your buys until you count it.']]) +
      '<p class="dtnote">How much lower: 8% when sales are dropping. When a few high sales hold the price up, it moves at least halfway to CL Value, then 5% off.</p>' + today +
      '<p class="dtnote">A CL Price that jumped on a few high sales has a check of its own: <button class="dtlink" data-a="detpage" data-v="spike">Price Spikes</button>.</p>') +
    dtSec('dt-v', 'The Signs and Their Limits', '', '<p>The number is how often the price was 25% or more lower 2 to 4 months later, when that was its only sign.</p>' +
      '<div class="dtsig"><span class="k"><b>No Sign</b></span><span>6%</span>' + sig('Strong: One Is Enough', strong) + sig('Weaker: It Takes Two', weak) + '</div>' +
      '<p class="dtnote">Low and high sales are counted over the sales behind CL Price: the last 30, 60 or 90 days. Rose Alone is rare: 164 cases.</p>') +
    dtSec('dt-v', 'How the Limits Were Set', 'Tested', step(1, 'We took the price of every slab at each month’s end, from January 2023 to August 2026. That is 260,000 checks.') + step(2, 'For each one, we looked at what the same card and grade sold for 2 to 4 months later.') + step(3, 'A sign was kept only if prices with it fell more often than prices without it. Which ones count as strong was our call from these results.') +
      ex('Fell 25% or More') + bars(1, 3) + ex('Fell at All') + bars(2, 1.3) +
      '<p>The number of sales counts too. Two high sales are normal among 280 sales, but not among 5. So some signs need few sales, and others need a share of them.</p>' +
      '<p><b>Tried and dropped,</b> because they made no difference: one seller making most of the sales, no auctions, and the same slab selling again at about the same price.</p>' +
      '<p class="dtnote">A sign is not proof of fraud. A cooling market leaves the same marks. And 7 in 10 of the big falls had no sign before them, so No Sign is not a promise.</p>') +
    dtSec('dt-v', 'Deep Discounts', '35%+ Under CL Price', '<p>You buy under CL Value, or under the median or average of the last sales. You sell near CL Price. So a deep discount only pays if CL Price holds.</p>' +
      ex('Paid 35%+ Under CL Price: 2 Months Later') + dtThree('', ['Ask Under', 'Made Money', 'Price Fell 20%+'], [['CL Value', '93%', '14%'], ['Avg of 3', '83%', '22%'], ['Median of 5', '78%', '27%'], ['Avg of 5', '70%', '29%']]) +
      '<p><b>One low sale is mostly luck. Several low sales are a trend.</b> The more sales your ask rests on, the more often CL Price followed them down.</p>' +
      '<p>A slab’s page says Deep Discount when the vendor’s price is 35%+ under CL Price: one you typed, or a slab marked Agreed or Bought. Few vendors sell that low, so check the slab itself first.</p>' +
      '<p class="dtnote">Past slabs of every kind that cleared Min ROI 10%, at a 10% ask. Normally CL Price fell 20%+ in 1 of 20 cases. The 35% is our judgment: past sales cannot show a fake slab.</p>') +
    part('The Seller', 'Three lookups on the vendor in front of you.') +
    dtSec('dt-e', 'eBay Store Lookup', '', '<p>Open the table and type the vendor’s eBay name. The app asks eBay about the account.</p>' +
      store([['Ratings', '500+', '100-499', 'Under 100'], ['Positive', '99.5%+', '98-99.4%', 'Under 98%'], ['Account Age', '3+ Years', '1-2 Years', 'Under 1'], ['Year’s Ratings', '50+', '1-49', 'None'], ['New Name', 'No', 'Past Year', '90 Days']]) +
      '<p>One red makes it Not Trusted. One yellow makes it Be Careful.</p>' +
      '<p>It cannot tell if the account is really theirs. Ask them to open the eBay app and show you that profile.</p>' +
      '<p class="dtnote">Year’s Ratings: from buyers, in 12 months. A slab of $2,000 or more needs 1,000 ratings. Also Be Careful: 3+ bad ratings in 30 days, bad ones over 2% of the year’s, or no Pokémon cards. Also Not Trusted: a closed or suspended account.</p>') +
    dtSec('dt-e', 'TCGplayer Store Lookup', '', '<p>TCGplayer does not allow automatic lookups. The app opens the store’s page, you type in what it shows, and the app judges it.</p>' +
      store([['Positive', T.pctOk + '%+', T.pctRed + '-' + near(T.pctOk) + '%', 'Under ' + T.pctRed + '%'], ['Sales', nf(T.salesOk) + '+', T.salesRed + '-' + (T.salesOk - 1), 'Under ' + T.salesRed], ['Time There', T.yrsOk + '+ Years', T.yrsRed + '-' + (T.yrsOk - 1) + ' Years', 'Under ' + T.yrsRed], ['Badge', 'Yes', 'None', '–']]) +
      '<p>An order nobody rates counts as 5 stars there. So 98% is worse than it sounds.</p>' +
      '<p class="dtnote">Badge: Gold Star Seller or Certified Hobby Shop. Newly Launched or No Recent Ratings: Not Trusted.<br>The limits of both store lookups are our judgment of what a big dealer looks like. They are not tested like the price check.</p>') +
    dtSec('dt-e', 'eBay Cert Lookup', '', '<p>Looks for this very slab on eBay by its cert number. Turn it on with Check eBay Listings on Show.</p>' +
      li([['Copy', 'If another store sells the same cert, one of the two slabs may be a copy. Ask if that store is theirs.'], ['Price', 'You see what they ask for it online.'], ['Store', 'You get the store’s name, and can check it with one tap.']]) +
      ex('Found in Our Test') + '<div class="dtbars">' + [['Quick Search', 48, '58 of 122'], ['Plus Hard Search', 96, '22 of 23']].map(q => '<span class="k">' + q[0] + '</span><span><span class="dtbar e"><i style="width:' + (q[1] * 0.55) + '%"></i><em>' + q[2] + '</em></span></span>').join('') + '</div>' +
      '<p class="dtnote">Only listings that show a cert number can be found. About 1 in 5 shows none, so Not Found by Cert does not mean it is not on eBay.</p>') +
    dtSec('dt-n', 'Always On', '', li([['Match', 'Each scan is matched by the name on the grader’s page and by the grader’s own card number. A ✓ on the slab’s page means both agree.'], ['Past Sales', 'This Exact Slab on eBay lists earlier sales of the same cert. Two prices in a short time can mean the first sale fell through.'],
        ['Resold', 'When a seller sells one slab again within 60 days, the first sale is left out of CL Price.'], ['Removed', 'When Card Ladder takes a sale back, the app drops it too.'], ['Odd Sale', 'CL Price is the middle of the recent sales. With 4 or more, one fake sale barely moves it.'], ['Raw Cards', 'On the website, raw eBay listings get a scam score. Suspects are hidden.']])) +
    dtSec('dt-g', 'At the Table', '', step(1, '<b>Match</b> the label with the app: card, grade and cert.') + step(2, '<b>Compare</b> the grader’s photo with the card.') + step(3, '<b>Feel</b> the edges and the case, and hold the label to a light.') + step(4, '<b>Look up</b> the vendor’s store.') + step(5, '<b>Read</b> the Price Check. If it says Suspect, open the recent sales before you pay near CL Price.') + step(6, '<b>Pay by card</b> on big buys. You can dispute it if the slab is fake.') +
      '<p class="dtnote">The app reads the barcode, not the plastic. It cannot tell a good fake case from a real one. Steps 1 to 3 are the only check on that.</p>');
}
/* 2b. PRICE SPIKES (g90, 2026-12-28). Brett, of the spike check: "That makes sense please integrate this change into the build and details".
   WHERE IT COMES FROM. The rules: spike_check.py (its docstring is note 40's design, number for number). The figures: card-data research
   notes 39 and 40 - past buys (34,587 would-be buys at his minimums, January 2023 on, sold 2 months later; note 40 section 4: red 3.7% /
   37% / 70% at its own limit, amber 8.6% / 56% / 65%, clear 87.7% / 69% / 61%), the forward test (15 Oct - 8 Nov 2026, one month on:
   fell 25%+ red 68.8%, amber 29.0%, clear 7.5%), spike by spike (619 collapses: 93% flagged at or before the peak, 73% red, 62% before
   the peak date; 3,462 that held: 15% ever red), October's wave (57 red at their lower limit, none made money), the lines red for a spike
   reason on a middle date 4.6%, the clear lines' 77% of the 20%+ losses (note 39). The worked example is the Lapras EX #99 PSA 9 as
   Brett saw it (8 December read): its real field 16 and the app's own goingOf / spikeGo, so it cannot drift from the code. Today's
   figures: D.spk (the site build's wave) and dtSpNow (your pool). IF A RULE OR A CUT CHANGES IN spike_check.py OR spikeGo, CHANGE THE PAGE TOO. */
const DTS = {key: '', v: null}, DTS_EX = {std: 2452.64, val: 1325, old: 739, sp: [2, 4596, 332, 199, 204, 217, 121, 195, 65, 20, 83, 89, 90, 2, 775, 635]};
function dtSpNow() {                                       // your pool by light: each card at each grade once, $50-5,000, your sales minimums -> [clear or not judged, amber, red]
  if (!D || !D.rows || !D.spk) return null;
  const s = S.settings, minS = Math.max(0, +s.minSales || 0), minS12 = Math.max(0, +s.minSales12 || 0), key = [minS, minS12, D.built, D.rows.length].join('|');
  if (DTS.key === key) return DTS.v;
  const seen = new Set(), n = [0, 0, 0];
  for (const r of D.rows) {
    const c = D.cards[String(r[0])], std = r[2]; if (!c || c[8] !== 'read' || std == null || std < KBAND[0] || std > KBAND[1]) continue;
    if ((+r[7] || 0) < minS || (minS12 > 0 && (r[5] || 0) < minS12)) continue;
    const lk = (c[5] ? String(c[5]).replace(/^(matched|psa)-/, 'psa-') : 'pc-' + r[0]) + '|' + r[1]; if (seen.has(lk)) continue; seen.add(lk);
    n[spLevel(r)]++;
  }
  DTS.key = key; DTS.v = n; return n;
}
function dtSpike() {
  const nf = v => Math.round(v).toLocaleString('en-US'), ex = t => '<span class="label dtex">' + t + '</span>', step = (i, t) => '<div class="dtstep"><span>' + i + '</span><p>' + t + '</p></div>';
  const li = rows => '<div class="dtli">' + rows.map(r => '<b' + (r[2] ? ' class="' + r[2] + '"' : '') + '>' + r[0] + '</b><p>' + r[1] + '</p>').join('') + '</div>';
  const bars = rows => '<div class="dtbars">' + rows.map(q => '<span class="k">' + q[0] + '</span><span><span class="dtbar ' + q[2] + '"><i style="width:calc(var(--bw,.62)*' + q[1] + '%)"></i><em>' + q[1] + '%' + (q[3] ? ' <small>' + q[3] + '</small>' : '') + '</em></span></span>').join('') + '</div>';
  // the worked example, through the app's own arithmetic (no rise over the hold, Min ROI 10%, $5.20 shipping)
  const E = DTS_EX, go0 = goingOf(E.std, E.val, ''), cA = go0 * SP_RED, cB = E.std * E.sp[14] / 1000, cC = E.std * E.sp[15] / 1000, go = spikeGo(go0, E.sp, E.std, 0);
  const lim = g => Math.floor(g * (1 - FEE) / 1.10 - 5.20), x2 = v => (v / 100).toFixed(2) + 'x';
  // today
  const W = D && D.spk && D.spk.wave, now = dtSpNow(), t = now ? now[0] + now[1] + now[2] : 0;
  const today = !W ? '<p class="dtnote">' + (D ? 'The card data on this phone is older than the Spike Check. It comes with the next update.' : 'Unlock the app on Show to see today’s figures.') + '</p>'
    : '<div class="dtrec" id="dt-sp-now"><span>Red Slabs Right Now</span><span class="' + (W.on ? 'dn' : '') + '">' + pctS(W.share, 1) + '</span><span>Widespread (9%+)</span><span class="' + (W.on ? 'dn' : '') + '">' + (W.on ? 'Yes' : 'No') + '</span>' +
      (t ? '<span>Your Pool: Red</span><span>' + nf(now[2]) + '</span><span>Your Pool: Amber</span><span>' + nf(now[1]) + '</span><span>Your Pool: All Slabs</span><span>' + nf(t) + '</span>' : '') + '</div>' +
      '<p class="dtnote">Red slabs right now: of slabs whose Card Ladder page was read in the last ' + (W.days || 21) + ' days, $50 to $5,000. Your pool: each card at each grade once, $50 to $5,000, with your sales minimums.</p>';
  return '<p class="dtlead">A few high sales can lift a CL Price for weeks after buyers stop paying it. The Spike Check asks three questions of every slab and gives it a light.</p>' +
    dtSec('dt-sp', 'The Problem', 'Example', ex('Lapras EX #99, PSA 9') + dtRec([['CL Price', '$2,452.64'], ['Its Level 3-6 Months Ago', '$' + E.old], ['Its Last Sale', '$' + nf(E.val)], ['Most You Can Pay Before', '$1,757'], ['Most You Can Pay Now', 'About $' + nf(lim(go)), 't']]) +
      '<p>The CL Price tripled on a run of high sales. Buyers had already stopped paying that much, so the old limit let you pay more than the slab was selling for.</p>') +
    dtSec('dt-sp', 'The Three Questions', '', '<div class="dtqs">' +
      [['Did the Price Jump?', 'CL Price against the slab’s own sales 3 to 6 months ago. 1.5x or more is a spike.', 'Yes · ' + x2(E.sp[2]), 1],
       ['Did Similar Cards Jump Too?', 'The middle of its other grades, its set, its Pokémon and its era, over the same months.', 'No · They Rose ' + x2(E.sp[3]) + ', So It Is ' + (E.sp[2] / E.sp[3]).toFixed(2) + 'x Beyond Them', 1],
       ['Is the New Price Proven?', '3 or more high sales over more than a month, the newest 3 sales at 90% of CL Price or more, and not priced above the next grade up.', 'No · Its Newest 3 Sales Are at ' + E.sp[8] + '%', 1]]
        .map((q, i) => '<div class="dtq"><b>' + (i + 1) + '. ' + q[0] + '</b><p>' + q[1] + '</p><p class="dtqa">Lapras: <span class="' + (q[3] ? 'dn' : 'up') + '">' + q[2] + '</span></p></div>').join('') + '</div>' +
      '<p class="dtnote">A high sale is one at 1.4 times the old level or more. Each slab is judged on the sales on its card’s page, as of the day the page was read.</p>') +
    dtSec('dt-sp', 'The Three Lights', '', li([['Clear', 'No spike, or one that similar cards made too and that is proven.<br><b class="up">Nothing changes.</b>', 'up'],
      ['Amber', 'A spike 1.5x beyond similar cards or its other grades, or not proven and 1.25x beyond, or newest 3 sales under 90% of CL Price. Also: red in the last 2 months, a jump of 25%+ in one month, or an older card up 1.3x while its set fell 5%+.<br><b class="am">Expected to sell for 10% less.</b>', 'am'],
      ['Red', 'A spike 2x beyond its other grades or similar cards, or doubled with newest 3 sales under 95%, or 3 or more warning signs, or not proven and 1.5x beyond similar cards. Also: a newer card up 1.3x while its set fell 5%+.<br><b class="dn">Expected to sell for much less.</b> While spikes are widespread, not a buy at any price.', 'dn']]) +
      '<p class="dtnote">The 6 warning signs: 1.5x beyond similar cards, 2x beyond, only 1 or 2 high sales, the first under 30 days ago, priced at or above the next grade up, newest sales under 90%. Newer cards: Modern and Contemporary kinds, CGC of the newer eras, and cards under a year old.</p>') +
    dtSec('dt-sp', 'What Red Does to the Price', 'Lapras', '<p>Red takes the lowest of three prices.</p>' +
      dtRec([['Expected Before the Check', dtUsd(go0)], ['1. 15% Lower', dtUsd(cA)], ['2. Halfway Back to Similar Cards', dtUsd(cB)], ['3. Its Last 4 Sales, No Rise', dtUsd(cC)], ['Expected Now (the Lowest)', dtUsd(go), 't']]) +
      ex('Most You Can Pay Follows') + dtRec([['Expected Now', dtUsd(go)], ['Less eBay’s Fee (14.1%)', dtUsd(go * (1 - FEE))], ['÷ 1.10 for a 10% Min ROI', dtUsd(go * (1 - FEE) / 1.10)], ['Less $5.20 Shipping', dtUsd(go * (1 - FEE) / 1.10 - 5.20)], ['Most You Can Pay', '$' + nf(lim(go)), 't']]) +
      '<p class="dtnote">Expected Before: CL Price moved a quarter of the way to its $' + nf(E.val) + ' CL Value. Halfway back: about √($' + E.old + ' × ' + x2(E.sp[3]).slice(0, -1) + ' × $2,452.64). Shown with no rise over your hold: a rise lifts the first two, never the third.</p>' +
      '<p>Amber is simpler: 10% off what the app expected. Either way the Chance, Total ROI and Most You Can Pay follow.</p>') +
    dtSec('dt-sp', 'How It Did on Past Buys', '2-Month Hold', '<div class="dtt c4"><b>Light</b><b>Share</b><b>At Your Ask</b><b>At Its Limit</b>' +
      [['Red', '3.7%', '37%', '70%', 'dn'], ['Amber', '8.6%', '56%', '65%', 'am'], ['Clear', '87.7%', '69%', '61%', 'up']].map(r => '<span class="k ' + r[4] + '">' + r[0] + '</span><span>' + r[1] + '</span><span>' + r[2] + '</span><span>' + r[3] + '</span>').join('') + '</div>' +
      '<p>The share that made money. At your usual offer red made money 37% of the time, against 69% for clear slabs. Bought at red’s own lower limit, 70%: the limit is what makes a red slab worth buying.</p>' +
      '<p class="dtnote">34,587 past buys at your minimums since January 2023, each sold 2 months later. At Its Limit: paid that light’s Most You Can Pay.</p>') +
    dtSec('dt-sp', 'Tested on New Dates', 'One Month Later', '<p>15 October to 8 November 2026: dates no rule was tuned on. How often the price fell 25% or more a month later:</p>' +
      bars([['Red', 69, 'r'], ['Amber', 29, 'v'], ['Clear', 7.5, 'n']]) + '<p class="dtnote">10,645 slabs at your minimums.</p>') +
    dtSec('dt-sp', 'Caught Before the Fall', 'Spike by Spike', '<p>619 spikes later sold 40% or more under their peak. Before they fell:</p>' +
      bars([['Amber or Red', 93, 'v'], ['Red', 73, 'r'], ['Before the Peak Day', 62, 'n']]) + '<p class="dtnote">The first two: flagged at or before the peak. The third: flagged before the day of the peak itself.</p>' +
      '<p>Of 3,462 spikes that held, 15% were ever red. Those are the false alarms: a red slab can still be a good buy at its lower limit.</p>' +
      '<p class="dtnote">At your minimums, January 2023 to November 2026. The peak is the day of its highest CL Price; nobody knows that day is the peak when it comes.</p>') +
    dtSec('dt-sp', 'When Spikes Are Widespread', 'Live', '<p>In normal times about 5% of slabs are red. At 9% or more, a red slab is left out whatever the price.</p>' +
      '<p>In October 2026, 57 red slabs bought even at their lower limit: none made money a month later.</p>' + ex('Today') + today +
      step(1, '<b>Count It at the Lower Limit</b> is on a red slab’s page while spikes are widespread. Use it only after checking its sales yourself.') +
      step(2, 'It is left out again by itself if its light changes or its CL Price moves 15%.')) +
    dtSec('dt-sp', 'Buys, Estimate and History', 'Since Dec 29', li([['Your Buys', 'An amber or red slab stays in, at its lower expected price. A red one is left out only while spikes are widespread.'], ['Show’s Estimate', 'Not counted in the Chance, Predicted Net Profit or Range. A slab still to find is taken to be one without a light.'], ['History', 'Left out of past months. See <button class="dtlink" data-a="detpage" data-v="perf">Model Performance</button>.']]) +
      ex('Bought at Your Ask: Share That Made Money') + dtShare(DTP.flag.sp) +
      '<p>At your usual ask, lowering the expected price was not enough: the amber slabs that still passed made money less than half the time. The lower limit above helps only when you pay it.</p>' +
      '<p class="dtnote">' + DTP.flag.note + '</p>') +
    dtSec('dt-n', 'What It Cannot Do', '', li([['Misses', 'About 7% of collapses got no amber or red first. They look exactly like spikes that held.'], ['The Market', 'Most losses (77% of the 20%+ ones) were on clear slabs. A spike check is not a market check.'],
      ['Old Pages', 'It knows only the sales on the card’s page as of the day it was read. A slab’s page says so when that was 14+ days ago.'], ['Proof', 'A warning, not proof. Some spikes hold.']]));
}
/* 3. THE 13 KINDS (g70, 2026-12-24). Brett: "do a new page for what the 13 kinds are and what roi and chance means and range and why
   roi is built on 14.1 percent tax and shipping, call the page The 13 Kinds".
   WHERE IT COMES FROM. The kinds, the three rules and their limits, the market's levels: graded_forecast.py (_model, _today, EXT_MOM1 ...;
   the limits are read from the card data, fc.level.th). Each kind's Chance, ROI and Range: kindFig and rngOf, as the Kinds pop-up and a
   slab's page, at Show's hold, % under and Range - live. The eras: PokeViews' (card-data dictionary/sets.csv). The fee: eBay's
   13.25% on the total with the buyer's sales tax (6.5% assumed: ebay_sweep.BUYER_TAX) + $0.40 an order; $4.50 label, $0.30 supplies
   (ebay_sweep.SHIP_OUT / SUPPLIES). IF ONE OF THOSE CHANGES, CHANGE THE PAGE TOO. */
const DTK = [                                              // [the group, its line, [[title, what it is, its kinds (KIND's keys): two = Busy, Thin]]]
  ['Newer Eras, PSA', '', [['Passes', 'None of the 3 rules is broken.', ['np_b', 'np_t']], ['Fails Only Its Own Rule', 'Its price jumped or is still falling, but its group has not run up. Also slabs with too few sales to check.', ['nfo']],
    ['Its Part of the Market Ran', 'Its whole group ran up. Slabs bought after that did worse.', ['nf_b', 'nf_t']]]],
  ['Older Eras, PSA', '', [['Vintage', '1999 to 2002. The rules made no difference here, so they are not used.', ['vin_b', 'vin_t']], ['Classic / Mid Era', '2002 to 2013. No rules here either. In the last rise, these prices moved about twice as far as Vintage.', ['cm_b', 'cm_t']]]],
  ['The Rest', '', [['New (Under 12 Months)', 'PSA or CGC. New cards often drop after release.', ['new']], ['CGC, Newer Eras', 'Modern and Contemporary cards in CGC cases.', ['cgc']],
    ['CGC, Older Eras', 'Vintage, Classic and Mid Era cards in CGC cases.', ['cgc_o']], ['No Era', 'PSA slabs from sets with no era on file, such as Topps.', ['unk']]]]];
const dtRoi = (r, d) => netOf(1, r, d) / (1 - d) * 100;    // a price change r of a slab bought d under, as ROI in %
function dtDots(fc, t, d, lo, mid, hi) {                   // the kind's past results as 100 dots, from the worst to the best: grey lost money, green made a profit; the ROI and the Range under them
  const W = 340, v = Array.from({length: 100}, (_, i) => dtRoi(draw(fc, t, (i + 0.5) / 100), d)), R = Math.round;
  let s = 5, a = -1, b = 1; for (const q of [5, 10, 20, 25, 50, 100, 200]) { s = q; a = Math.min(-1, Math.floor(v[0] / q)); b = Math.max(1, Math.ceil(v[96] / q)); if (b - a <= 13) break; }   // (what lies beyond the 97th stands in the last column)
  const bw = W / (b - a), k = Math.max(1, Math.min(4, Math.floor(bw / 9))), g = Math.min(10, bw / k), n = {}, at = v.map(x => { const c = Math.max(a, Math.min(b - 1, Math.floor(x / s))), i = n[c] = (n[c] || 0) + 1; return [c, i - 1, x > 0]; });
  const rows = Math.ceil(Math.max(...Object.values(n)) / k), H = rows * g + 6, X = p => Math.max(4, Math.min(W - 4, (p / s - a) * bw)), z = X(0), sg = (p, f) => (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toFixed(f) + '%';
  const tx = (x, y, c, w, e) => '<text x="' + x.toFixed(1) + '" y="' + y + '" class="' + c + '" text-anchor="' + (e || 'middle') + '">' + w + '</text>', y0 = H + 34, xm = X(mid), far = 52, end = v[99] >= b * s && z < W - 170;
  let xl = Math.min(X(lo), xm - far), xh = Math.max(X(hi), xm + far), ym = xm; if (xl < 26) { xl = 26; if (ym - xl < far) ym = xl + far; } if (xh > W - 28) { xh = W - 28; if (xh - ym < far) ym = xh - far; }   // the three labels never touch
  return '<svg class="dtpic dtdot" viewBox="0 0 ' + W + ' ' + (y0 + 44) + '" role="img" aria-label="100 past results: ' + at.filter(q => q[2]).length + ' made a profit. The middle one is ' + sg(mid, 1) + ', the range ' + sg(lo, 0) + ' to ' + sg(hi, 0) + '.">' +
    at.map(q => '<circle cx="' + ((q[0] - a) * bw + (bw - k * g) / 2 + (q[1] % k + 0.5) * g).toFixed(1) + '" cy="' + (H - 2 - (Math.floor(q[1] / k) + 0.5) * g).toFixed(1) + '" r="' + (g / 2 - 0.9).toFixed(1) + '" class="' + (q[2] ? 'g' : 'l') + '"/>').join('') +
    '<line x1="0" x2="' + W + '" y1="' + H + '" y2="' + H + '" class="ax"/><line x1="' + z + '" x2="' + z + '" y1="0" y2="' + (H + 5) + '" class="be"/>' + tx(Math.max(34, Math.min(W - 34, z)), H + 18, 'ts', 'Break Even') + (end ? tx(W, H + 18, 'ts', sg((b - 1) * s, 0) + ' or More', 'end') : '') +
    '<line x1="' + X(lo).toFixed(1) + '" x2="' + X(hi).toFixed(1) + '" y1="' + y0 + '" y2="' + y0 + '" class="rg"/>' + [lo, hi].map(p => '<line x1="' + X(p).toFixed(1) + '" x2="' + X(p).toFixed(1) + '" y1="' + (y0 - 5) + '" y2="' + (y0 + 5) + '" class="rg"/>').join('') + '<circle cx="' + xm.toFixed(1) + '" cy="' + y0 + '" r="5" class="md"/>' +
    [[xl, 'Low End', sg(lo, 0)], [ym, 'ROI', sg(mid, 1)], [xh, 'High End', sg(hi, 0)]].map(q => tx(q[0], y0 + 21, 'tl', '<tspan class="b">' + q[2] + '</tspan>') + tx(q[0], y0 + 36, 'ts', q[1])).join('') + '</svg>';
}
// BEYOND HISTORY (g89, 2026-12-27). Brett, after the measuring he had asked for (card-data research E202, note 41): "add this in the details to the 13
// Kinds section. Explaining what not beyond history means and why it should be included". The rule: graded_forecast.beyond (an era's larger 3-month
// move of its two groups, 22% or more, over the largest any era of its side had before). DTK4 stands still: his plan in History ($20,000, 3 kinds,
// 10% under the median of 5, 10% Min ROI), 2022 to September 2026, and October 2026's slabs with December's sales to the 22nd. RE-SCORE October
// once January's sales are in (E202's scripts), then change the figures here.
const DTK4 = {runs: [['Classic', 124], ['Mid Era', 135], ['Old Record', 68]], out: 158, after: [['ROI So Far', '−13.8%', '−3.2%'], ['Made Money', '13%', '38%'], ['Down 20% or More', '30%', '1%']], cost: [['2 Months', '+19.8%', '+19.3%'], ['3 Months', '+27.7%', '+30.8%']]};   // (cost: measured again 2026-12-29 with the spike-flagged slabs left out, g94; after: still research E202's)
// what slabs of the newer eras did after each warning: [the warning, price 2 months later (middle), % that made money bought 10% under their price] (card-data research E189; it stands still)
const DTK3 = [['Passes', 17.3, 71], ['Price Jumped', 11.1, 60], ['Still Falling', 9.1, 59], ['Group Ran Up', -3.3, 33]];
function dtKinds() {
  const fc = D && D.fc && D.fc.tables ? D.fc : null, s = S.settings, h = s.hold || 2, d = Math.min(0.6, Math.max(0, (+s.under || 0) / 100)), c = rngC(), lv = fc ? levelOf(fc) : null, L = (fc && fc.level) || {}, th = L.th || {}, keys = cellKeys();
  const nf = v => Math.round(v).toLocaleString('en-US'), usd = v => (v < 0 ? '−' : '') + '$' + Math.abs(v).toFixed(2), sg = (v, f) => { const q = +v.toFixed(f); return (q > 0 ? '+' : q < 0 ? '−' : '') + Math.abs(q).toFixed(f) + '%'; }, up = (v, f) => '<span class="' + (+v.toFixed(f) > 0 ? 'up' : +v.toFixed(f) < 0 ? 'dn' : '') + '">' + sg(v, f) + '</span>', pc = (v, z) => Math.round((v == null ? z : v) * 100) + '%';
  const li = rows => '<div class="dtli">' + rows.map(r => '<b>' + r[0] + '</b><p>' + r[1] + '</p>').join('') + '</div>', step = (i, t) => '<div class="dtstep"><span>' + i + '</span><p>' + t + '</p></div>', ex = t => '<span class="label dtex">' + t + '</span>';
  const ask = +(d * 100).toFixed(1), mo = h + ' month' + (h === 1 ? '' : 's'), busy = th.busy || 10, days = th.seasoned || 12;
  // one kind today, at your settings
  const fig = k => { const g = keys.indexOf(k), t = fc && g >= 0 ? tabFor(fc, h, g) : null; if (!t || t[6]) return null; const q = kindFig(fc, t, d), r = rngOf(fc, t, c); return {k, g, t, name: capW(kindDef(g)[1]), chance: q.chance, roi: q.roi * 100, lo: dtRoi(r[0], d), hi: dtRoi(r[1], d)}; };
  // the four groups of the newer eras, as the last whole month left them
  const G4 = (L.segs || []).filter(q => /^(Modern|Contemporary) PSA/.test(q[0])), grp = !G4.length ? '' : ex('The 4 Groups' + (MONS[+String(L.month).slice(5, 7) - 1] ? ', End of ' + MONS[+String(L.month).slice(5, 7) - 1] : '')) +
    dtThree('', ['', '3 Months', 'Ran Up'], G4.map(q => [q[0].replace(' PSA below 10', ', Below 10').replace(' PSA 10', ', PSA 10'), q[1] == null ? '-' : dtCol(q[1] * 100), q[1] == null ? '-' : q[1] >= (th.seg || 0.221) ? 'Yes' : 'No']));
  let no = 0; const list = DTK.map(G => '<b class="g">' + G[0].replace(', PSA', '<span>, PSA</span>') + '</b><i>Chance</i><i>ROI</i><i>Range</i>' + G[2].map(q => '<div class="w"><b>' + q[0] + '</b><small>' + q[1] + '</small></div>' + q[2].map((k, i) => { const f = fig(k); no++;
    return '<span class="k"><em>' + no + '</em>' + (q[2].length > 1 ? ['Busy', 'Thin'][i] : 'All') + '</span>' + (f ? '<span>' + pctS(f.chance) + '</span><span>' + up(f.roi, 1) + '</span><span class="r">' + sg(f.lo, 0) + ' to ' + sg(f.hi, 0) + '</span>' : '<span>-</span><span>-</span><span class="r">-</span>'); }).join('')).join('')).join('');
  // the kind in the picture: the first one ticked on Show, else Passes, busy
  const mask = fc ? kMask() : 0, E = fc ? fig(KIND_ORDER.find(k => keys.indexOf(k) >= 0 && (mask >> keys.indexOf(k)) & 1) || 'np_b') : null, cap = capOf(fc), real = E ? 1 - cdf(fc, [0, E.t[1]], (1 - d) / (1 - FEE) - 1) : 0, p = Math.round(rngLo() * 100), odd = rngOdds() || p + '%', rn = Math.round(c * 100), M = L.months;
  const pic = !E ? '<p class="dtnote">Unlock the app on Show to see the picture.</p>' : '<div class="dtleg l2 dl"><span><i class="l"></i>Lost Money</span><span><i class="g"></i>Made a Profit</span></div>' + dtDots(fc, E.t, d, E.lo, E.roi, E.hi) +
    (E.t[4] ? '<p class="dtnote dtc">100 dots for ' + nf(E.t[4]) + ' past buys in ' + E.t[5] + ' ' + esc(lv || '') + ' months.</p>' : '');
  // one sale, to the cent
  const V = 100, sell = 115, a10 = 0.1, ship = 5.2, pay = V * (1 - a10) - ship, inn = pay + ship, fee = sell * FEE, back = sell - fee, net = back - inn, rec = (k, v, x) => '<span class="' + (x || '') + '">' + k + '</span><span class="' + (x || '') + '">' + v + '</span>';
  const parts = [['v', 'Vendor', pay], ['s', 'Shipping', ship], ['f', 'eBay Fee', fee], ['y', 'You', net]], be = [0.05, 0.1, FEE, 0.2].map(q => [q, ((1 - q) / (1 - FEE) - 1) * 100]);
  const kr = 0.085, tot = goingOf(125, V, '') / V * (1 + kr) - 1, t1 = v => Math.round(v * 1000) / 10;
  return '<p class="dtlead">A kind is a group of slabs whose prices have moved alike. Every slab belongs to one. What its kind did in the past gives the slab its Chance, ROI and Range.</p>' +
    dtSec('dt-s', 'How a Slab Gets Its Kind', '4 Questions', step(1, '<b>Is the card new?</b> Under ' + days + ' months since its release, it is New. No more questions.') + step(2, '<b>Who graded it?</b> CGC slabs have two kinds of their own.') +
      step(3, '<b>Which era?</b> PSA slabs of the newer eras must pass 3 rules. The older eras have none.') + step(4, '<b>How often does it sell?</b> Busy is ' + busy + ' or more sales last month. Thin is fewer.') +
      ex('The Eras') + '<div class="dter">' + [['Older', 'Vintage', '1999-2002', 'Base Set to Legendary Collection'], ['', 'Classic', '2002-2007', 'E-Card, EX, POP'], ['', 'Mid Era', '2007-2013', 'Diamond & Pearl to Black & White'], ['Newer', 'Modern', '2013-2019', 'XY, Sun & Moon'], ['', 'Contemporary', '2019-Now', 'Sword & Shield, Scarlet & Violet, Mega Evolution']].map(q => '<b>' + q[0] + '</b><span>' + q[1] + '<small>' + q[3] + '</small></span><i>' + q[2] + '</i>').join('') + '</div>') +
    // the 3 rules and the groups, a box each (g82; Brett: "I didn't know that these were warnings. And for a price jump, I was ... thinking that was maybe a good sign")
    dtSec('dt-s', 'The 3 Rules', '3 Warnings', '<p>Each rule is a warning that now may be a bad time to buy. A slab with none of them Passes. Only PSA slabs of the newer eras are checked.</p>' +
      li([['Price Jumped', 'Up ' + pc(th.ext1, 0.162) + '+ in a month, or ' + pc(th.ext6, 0.284) + '+ above its 6-month average. It looks like a good sign, but you may be buying at the peak.'],
        ['Still Falling', 'Down ' + pc(th.fall, 0.068) + '+ in a month, or the second half of the month is ' + pc(th.fall, 0.068) + '+ under the first. It may not be done dropping.'],
        ['Group Ran Up', 'Its group is up ' + pc(th.seg, 0.221) + '+ in 3 months. The slab may look fine, but its part of the market may cool off.']]) +
      ex('Example: A $100 Slab, 1 Month Later') + '<div class="dtrec">' + rec('Price Jumped', '$' + Math.ceil(100 * (1 + (th.ext1 || 0.162)) - 0.5) + ' or More') + rec('Still Falling', '$' + Math.round(100 * (1 - (th.fall || 0.068))) + ' or Less') + '</div>' +
      ex('What Happened 2 Months Later') + dtThree('', ['', 'Price Change', 'Made Money'], DTK3.map(q => [q[0], dtCol(q[1]), q[2] + '%'])) +
      '<p><b>Group Ran Up is the strong warning.</b> After the other two, most slabs still rose, just less than slabs that Pass.</p>' +
      '<p class="dtnote">Past slabs since 2022 in green and amber months, bought 10% under their price. Price Jumped and Still Falling are slabs with only that warning. Compared within the same month, they rose about 3% less than Passes, and Group Ran Up about 8% less.</p>') +
    dtSec('dt-s', 'What a Group Is', L.segs ? 'Live' : '', '<p>One era, split in two: PSA 10, and every grade below it. The newer eras make 4 groups.</p>' +
      ex('Example: Umbreon VMAX, Evolving Skies') + '<div class="dtrec">' + rec('In PSA 10', 'Contemporary, PSA 10') + rec('In PSA 9', 'Contemporary, Below 10') + '</div>' + grp +
      '<p>A group’s change is the typical price change of all its slabs. When it runs up, its slabs become the kind Its Part of the Market Ran.</p>' +
      '<p class="dtnote">A slab with only the other two warnings becomes Fails Only Its Own Rule.</p>') +
    dtSec('dt-s', 'The 13 Kinds', fc ? 'Live' : '', '<p>' + (fc ? 'Today’s numbers: bought ' + ask + '% under CL Value and held ' + mo + '.' + (s.hold ? '' : ' Your hold is None, so this uses ' + h + '.') : 'Unlock the app on Show to fill in the numbers.') + '</p><div class="dtk13">' + list + '</div>' +
      '<p class="dtnote">The same numbers as Kinds on Show, where you tick the ones you want.</p>') +
    '<div class="dtpart"><h2>Chance, ROI and Range</h2><p>All three come from one list: what past slabs of that kind did.</p></div>' +
    dtSec('dt-t', 'Which Past Slabs Count', '', '<p>Every past slab of $50 or more since 2022 that matches yours in three ways:</p>' + li([['Kind', 'The same one of the 13.'], ['Hold', 'Sold after the same number of months.'], ['Market', 'Bought when the market was at today’s level.' + (lv ? ' Today it is <b>' + capW(lv) + '</b>.' : '')]]) +
      '<p>The app acts as if you bought each one at your ask, and sold it for that later month’s price less eBay’s fee and shipping.</p>' +
      ex('The Market’s 3 Levels') + '<div class="dtli dtlv">' + [['Green', 'gr', 'Prices are above their 12-month average, and ' + pc(th.share, 0.4) + ' or more of busy slabs pass the 3 rules.'], ['Amber', 'am', 'Above the average too, but overheated, or fewer slabs pass.'], ['Red', 'rd', 'At or under the average. A switch on Show stops your buys then.']].map(q => '<b class="' + q[1] + '">' + q[0] + '</b><p>' + q[2] + '</p>').join('') + '</div>' +
      (M && M.green != null ? '<p class="dtnote">Since 2022: ' + M.green + ' green, ' + M.amber + ' amber and ' + M.red + ' red months.</p>' : '')) +
    dtSec('dt-t', 'All Three in One Picture', E ? esc(E.name) : '', pic + li([['Chance', (E ? '<b>' + pctS(E.chance) + '.</b> ' : '') + 'How many made a profit.' + (real > cap + 0.005 ? ' Here it was ' + pctS(real) + ', but the app stops at ' + pctS(cap) + '.' : '')], ['ROI', (E ? '<b>' + sg(E.roi, 1) + '.</b> ' : '') + 'The middle result. Half did better, half did worse.'],
        ['Range', (E ? '<b>' + sg(E.lo, 0) + ' to ' + sg(E.hi, 0) + '.</b> ' : '') + odd + ' did worse than the low end, and ' + odd + ' did better than the high end.']]) +
      '<p>Range is ' + rn + '% on Show. That means ' + rn + '% did at least as well as the low end. ' + (100 - 2 * p) + '% landed between the two ends.</p>' +
      '<p class="dtnote">ROI is the middle and not the average, because a few big winners pull an average up. Chance never shows more than ' + pctS(cap) + ': in our tests, higher ones did not hold up.</p>') +
    dtSec('dt-s', 'Beyond History', fc && Array.isArray(L.beyond) ? 'Live' : '', '<p>An era is <b>Beyond History</b> when its prices rise more in 3 months than any era like it has since 2022. The rise must be ' + pc(th.seg, 0.221) + ' or more.</p>' +
      li([['On a Slab', 'It shows no Chance, ROI or Range, and it is left out of your buys.'], ['In History', 'Not Beyond History counts the slabs that are left after these are taken out.']]) +
      (fc && Array.isArray(L.beyond) ? ex('Beyond History Today') + (L.beyond.length ? '<div class="dtrec">' + L.beyond.map(q => rec(esc(q[0]), sg(q[1] * 100, 0) + ' in 3 Months')).join('') + '</div>' : '<p>No era right now.</p>') : '') +
      ex('Why It Is There') + '<p>Chance comes from past slabs. After a record rise there are none like yours, so the number would be a guess. It would also be made when prices may be at the top.</p>' +
      ex('Example: October 2026, Up in 3 Months') + '<div class="dtrec">' + DTK4.runs.map((q, i) => rec(q[0], sg(q[1], 0), i === DTK4.runs.length - 1 ? 't' : '')).join('') + '</div>' +
      '<p>Both eras rose about twice the old record, so ' + DTK4.out + ' slabs were left out of the plan. One month later:</p>' + dtThree('', ['', 'Left Out', 'Kept'], DTK4.after) +
      ex('What It Costs: Average ROI') + dtThree('', ['Hold', 'With It', 'Without'], DTK4.cost) +
      '<p>At 2 months it cost nothing. At 3 months it missed some gains: in 8 of 10 earlier months, the slabs left out still made money. We keep it for months like October.</p>' +
      '<p class="dtnote">Older eras are compared with older ones, and newer with newer. An era’s rise is the larger of its two groups. The plan: Passes (Busy) and Classic / Mid Era, bought 10% under the median of 5, from 2022 to September 2026. October counts slabs with 3 or more December sales. It is one case, and its hold is not over yet.</p>') +
    dtSec('dt-g', 'How ROI Is Worked Out', 'Math', '<div class="dtform sm"><span>ROI</span><span>=</span><span class="frac"><i>Net Profit</i><i>Money You Put In</i></span></div>' +
      ex('Example: CL Value $100, Bought 10% Under') + '<div class="dtrec">' + rec('You Pay the Vendor', usd(pay)) + rec('Shipping', usd(ship)) + rec('Money You Put In', usd(inn), 't') + rec('It Sells for', usd(sell)) + rec('eBay Fee, 14.1%', usd(-fee)) + rec('Money You Get Back', usd(back), 't') + rec('Net Profit', '+' + usd(net), 't up') + rec('ROI: ' + usd(net) + ' ÷ ' + usd(inn), sg(net / inn * 100, 1), 't up') + '</div>' +
      '<p>The sale price comes from the kind: here its price rose 15% over the hold.</p>' +
      ex('Where the $' + sell + ' Goes') + '<div class="dtbill">' + parts.map(q => '<i class="' + q[0] + '" style="flex-grow:' + q[2].toFixed(2) + '"></i>').join('') + '</div><div class="dtkey bl">' + parts.map(q => '<span><i class="' + q[0] + '"></i>' + q[1] + '</span><b>' + usd(q[2]) + '</b>').join('') + '</div>') +
    dtSec('dt-g', 'Why 14.1% and Shipping', '', '<p>Because you really pay them. Leave them out, and the same sale would look like ' + sg((sell - pay) / pay * 100, 1) + ' instead of ' + sg(net / inn * 100, 1) + '.</p>' +
      ex('The 14.1%') + '<div class="dtsum"><span>13.25% × 1.065 =</span><b>14.1%</b></div>' +
      '<p>It is eBay’s selling fee, not a tax on you. eBay takes 13.25% of a trading card sale. It takes that on the buyer’s sales tax too, which we count as 6.5%.</p>' +
      ex('The $5.20') + '<div class="dtrec">' + rec('Shipping Label', '$4.50') + rec('Sleeve and Mailer', '$0.30') + rec('eBay’s Charge per Order', '$0.40') + rec('eBay Shipping on Show', '$5.20', 't') + '</div>' +
      '<p>The app takes it off what you pay the vendor. 10% under $100 is $90, so it says pay $84.80.</p>' +
      ex('Price Change Needed to Break Even') + '<div class="dtconf c4">' + be.map(q => '<span><b>' + sg(q[1], 1) + '</b>At ' + (q[0] * 100).toFixed(q[0] === FEE ? 1 : 0) + '%</span>').join('') + '</div>' +
      '<p>At 10% under, the fee is bigger than your discount, so the price has to rise. At 20% under, it can fall and you still break even.</p>' +
      '<p class="dtnote">Not counted: travel, show entry, returns, income tax, and the few dollars for a signature on sales of $750 or more.</p>') +
    dtSec('dt-g', 'Kind ROI and Total ROI', '', '<p>The kind’s ROI is for a typical slab. Your slab also has a gap between CL Price and CL Value, and that changes its ROI.</p>' +
      ex('Example: CL Price $125, CL Value $100') + '<div class="dtrec">' + rec('Kind ROI', sg(kr * 100, 1)) + rec('CL Price vs Value', sg(t1(tot) - t1(kr), 1)) + rec('Total ROI', sg(t1(tot), 1), 't up') + '</div>' +
      '<p>On a slab’s page, Kind ROI is under Specifications, and ROI Step by Step shows how you get to Total ROI. Min ROI on Show checks the Total ROI.</p>') +
    dtSec('dt-n', 'Good to Know', '', li([['Updates', 'All of this is worked out again every day with the new sales.'], ['No Numbers', 'When an era rises faster than it ever has, the app shows Beyond History and gives no numbers.'], ['Limits', 'The history starts in 2022. It has one fall and one rise, and it is not a promise.']]));
}
/* 4. ROI PER SLAB (g72, 2026-12-24). Brett: "add ROI Per Slab. Explain which variables the card ROI is dependent on. Then show two
   numerical examples ... one case where CL price is under CL value, and another case, where CL value is under CL price ... explain
   how that correction factor is applied, why we use it, and what it means. Feel free to make interactive ... explain the recent
   changes that were made. Don't talk about the history tab ... explain ebay tax, tcg tax, and why we chose 10% by default instead of
   14.1%. Also explain why we may be able to charge even lower by looking up a cert and seeing if its on ebay, and then demanding a
   14.1% instead of 10% if their ebay price calls for it".
   WHERE IT COMES FROM. The money: calc() above, written out again in dtSum (what you pay under the CL VALUE, goingOf, the kind's
   middle move, FEE). THE TWO SLABS ARE REAL AND STAND STILL (DTI: Card Ladder's reads of 2026-12-20 and 12-22; the kind's middle move
   and the two chances = that day's odds for Passes, busy, 2 months, amber: 2,907 past cases) - every other figure is worked out here from
   them. How far a price slipped after a low value: card-data research E183 (E180's slab-months, 48+ sales a year, $50-5,000, against
   slabs of the same month whose value stood within 3% of the price). eBay's fee: as page 3. TCGplayer's: its help pages (10.75%, at
   most $75 a card, since 2026-02-10; 2.5% of the order with tax + $0.30). The eBay offer: ebMath. IF ONE OF THOSE RULES CHANGES
   (goingOf, FEE, the default ask, ebMath), CHANGE THE PAGE TOO. The sliders keep their places in DTR while the app is open. */
const DTI = {a5: 545.4, r: 0.1368, n: 2907, h: 2, cap: 20000, slabs: 20, ask: 0.1, ship: 5.2, min: 0.05,
  a: {nm: 'Roaring Moon ex', no: '#162', p: 592.24, v: 496, ch: '85%'}, b: {nm: 'Tyranitar V', no: '#155', p: 603.78, v: 650, ch: '51%'}};
const DTR = {p: DTI.a.p, v: DTI.a.v, d: 10, r: +(DTI.r * 100).toFixed(2), w: '', e: DTI.b.v};   // what the sliders say: CL price, CL value, % under, the kind's move, the warning; the vendor's eBay price
const DTR_LIM = {p: [50, 1000, 1, 10], v: [50, 1000, 1, 10], d: [0, 30, 0.1, 0.5], r: [-30, 50, 0.1, 1], e: [450, 900, 1, 5]};   // [from, to, what a drag is rounded to, a tap on − or +]
const dtUsd = v => (v < 0 ? '−' : '') + '$' + Math.abs(v).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}), dtPct = (v, f) => { const q = +v.toFixed(f == null ? 1 : f) || 0; return (q > 0 ? '+' : q < 0 ? '−' : '') + Math.abs(q).toFixed(f == null ? 1 : f) + '%'; };
const dtTone = v => { const q = +v.toFixed(1); return q > 0 ? 'up' : q < 0 ? 'dn' : ''; }, dtCol = v => '<span class="' + dtTone(v) + '">' + dtPct(v) + '</span>';
function dtSum(p, v, d, r, w) {                            // one slab's money, as calc(): price, value, % under (0.1), the kind's move, the price check's mark
  const out = v * (1 - d), go = goingOf(p, v, w), then = go * (1 + r), fee = then * FEE, back = then - fee, net = back - out, t1 = q => Math.round(q * 1000) / 10;
  const roi = t1(net / out), kind = t1((1 + r) * (1 - FEE) / (1 - d) - 1);
  return {out, go, then, fee, back, net, roi, kind, gap: +(roi - kind).toFixed(1), plain: t1(p * (1 + r) * (1 - FEE) / out - 1)};
}
function dtScale(lo, hi, up, dn) {                         // dollars on a line: names over it (up) and under it (dn): [[the price, its name, its colour]]
  const X = v => 26 + (v - lo) / (hi - lo) * 288, all = up.concat(dn), t = (x, y, c, s) => '<text x="' + x.toFixed(1) + '" y="' + y + '" class="' + c + '" text-anchor="middle">' + s + '</text>', at = v => Math.max(38, Math.min(302, X(v)));
  return '<svg class="dtpic dtsc" viewBox="0 0 340 100" role="img" aria-label="' + all.map(q => q[1] + ' $' + Math.round(q[0])).join(', ') + '"><line x1="8" x2="332" y1="50" y2="50" class="ax"/>' +
    up.map(q => t(at(q[0]), 14, 'ts', q[1]) + t(at(q[0]), 31, 'tl b', '$' + Math.round(q[0]))).join('') + dn.map(q => t(at(q[0]), 79, 'tl b', '$' + Math.round(q[0])) + t(at(q[0]), 95, 'ts', q[1])).join('') +
    all.map(q => '<circle cx="' + X(q[0]).toFixed(1) + '" cy="50" r="' + (q[3] || 6) + '" class="' + q[2] + '"/>').join('') + '</svg>';
}
const dtShare = rows => '<div class="dtrec dtshare">' + rows.map(q => '<span>' + q[0] + '</span><span' + (q[2] ? ' class="' + q[2] + '"' : '') + '>' + q[1] + '%</span>').join('') + '</div>';   // [label, a share, its colour] (g94)
const dtRec = rows => '<div class="dtrec">' + rows.map(q => '<span class="' + (q[2] || '') + '">' + q[0] + '</span><span class="' + (q[2] || '') + '">' + q[1] + '</span>').join('') + '</div>';
const dtThree = (cls, head, rows) => '<div class="dtt c3 ' + cls + '">' + head.map((h, i) => '<b' + (i ? ' class="r"' : '') + '>' + h + '</b>').join('') + rows.map(r => r.map((c, i) => '<span class="' + (i ? 'r' : 'k') + '">' + c + '</span>').join('')).join('') + '</div>';
const dtAdd = m => '<div class="dtadd"><span><small>Kind ROI</small><b class="' + dtTone(m.kind) + '">' + dtPct(m.kind) + '</b></span><i>' + (m.gap < 0 ? '−' : '+') + '</i><span><small>CL Price vs Value</small><b class="' + dtTone(m.gap) + '">' + Math.abs(m.gap).toFixed(1) + '%</b></span><i>=</i><span class="t"><small>Total ROI</small><b class="' + dtTone(m.roi) + '">' + dtPct(m.roi) + '</b></span></div>';
const dtKnob = (k, name) => { const L = DTR_LIM[k]; return '<div class="dtknob"><div class="spread"><span>' + name + '</span><b id="rr-' + k + '"></b></div><div><button class="minibtn" data-a="roistep" data-k="' + k + '" data-d="-1" aria-label="' + name + ': less">−</button>' +
  '<input type="range" min="' + L[0] + '" max="' + L[1] + '" step="any" value="' + DTR[k] + '" data-rr="' + k + '" aria-label="' + name + '"><button class="minibtn" data-a="roistep" data-k="' + k + '" data-d="1" aria-label="' + name + ': more">+</button></div></div>'; };
function dtTryHtml() {                                     // Try It Yourself: what the sliders come to
  const m = dtSum(DTR.p, DTR.v, DTR.d / 100, DTR.r / 100, DTR.w), ok = m.roi >= DTI.min * 100, cut = m.go < DTR.p * 0.9995;
  return '<div class="dtbig"><b class="' + dtTone(m.roi) + '">' + dtPct(m.roi) + '</b><span class="' + (ok ? 'ok' : 'no') + '">' + (ok ? 'Clears a 5% Min ROI' : 'Under a 5% Min ROI') + '</span></div>' + dtAdd(m) +
    dtRec([['You Put In', dtUsd(m.out)], ['Expected Price Today', dtUsd(m.go)], ['After the Hold', dtUsd(m.then)], ['After eBay’s Fee', dtUsd(m.back)], ['Net Profit', (m.net > 0 ? '+' : '') + dtUsd(m.net), 't ' + (m.net > 0 ? 'up' : 'dn')]]) +
    '<p class="dtnote dtc">' + (cut ? 'Without the correction: ' + dtPct(m.plain) : 'No correction here: CL Value is not lower.') + '</p>';
}
function dtOfferHtml() {                                   // the vendor's eBay price against 10% under the CL value: the lower offer
  const v = DTI.b.v, e = DTR.e, own = v * (1 - DTI.ask) - DTI.ship, keep = e * (1 - FEE) - DTI.ship, low = keep < own - 0.005, roi = pay => dtSum(DTI.b.p, v, 1 - (pay + DTI.ship) / v, DTI.r, '').roi;
  const box = (on, t, pay) => '<div class="' + (on ? 'on' : '') + '"><small>' + t + '</small><b>' + dtUsd(pay) + '</b><span>Total ROI ' + dtCol(roi(pay)) + '</span></div>';
  return '<div class="dtoffer">' + box(!low, '10% Under CL Value', own) + box(low, '14.1% Under eBay', keep) + '</div><p>' + (low ? '<b>Ask for ' + dtUsd(keep) + '.</b> A sale on eBay would leave them no more than that.' + (roi(keep) >= DTI.min * 100 && roi(own) < DTI.min * 100 ? ' It also lifts this slab over 5%, so it becomes a buy.' : '') : '<b>Ask for ' + dtUsd(own) + '.</b> Their eBay price is too high to help you, so stay at 10%.') + '</p>';
}
function dtKnobs() {                                       // the figures beside the sliders, and what they come to: never the sliders themselves (one may be under a finger)
  const T = {p: v => dtUsd(v), v: v => dtUsd(v), d: v => v.toFixed(1) + '%', r: v => dtPct(v), e: v => dtUsd(v)};
  for (const k in T) { const el = $('rr-' + k); if (el) el.textContent = T[k](DTR[k]); }
  const a = $('rr-out'), b = $('rr-off'); if (a) a.innerHTML = dtTryHtml(); if (b) b.innerHTML = dtOfferHtml();
  document.querySelectorAll('[data-a="roiwarn"]').forEach(q => q.classList.toggle('on', q.dataset.v === DTR.w));
  document.querySelectorAll('[data-a="roiset"]').forEach(q => { const s = DTR_SET[q.dataset.v]; q.classList.toggle('on', s.every((v, i) => Math.abs(DTR['pvdr'[i]] - v) < 1e-9) && !DTR.w); });
}
const DTR_SET = {a: [DTI.a.p, DTI.a.v, 10, 13.68], b: [DTI.b.p, DTI.b.v, 10, 13.68], c: [125, 100, 10, 13.68]};
function dtPut(k, v) { const L = DTR_LIM[k], f = 1 / L[2]; DTR[k] = Math.max(L[0], Math.min(L[1], Math.round(v * f) / f)); }
function dtTap(a, ds) {                                    // − and +, the three ready-made slabs, the price check's warning
  if (a === 'roistep') { const L = DTR_LIM[ds.k]; dtPut(ds.k, DTR[ds.k] + ds.d * L[3]); } else if (a === 'roiwarn') DTR.w = ds.v; else { DTR_SET[ds.v].forEach((v, i) => { DTR['pvdr'[i]] = v; }); DTR.w = ''; }
  document.querySelectorAll('#det [data-rr]').forEach(el => { el.value = DTR[el.dataset.rr]; }); dtKnobs();
}
document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.rr; if (k) { dtPut(k, +e.target.value); dtKnobs(); } });
function dtRoiPage() {
  const I = DTI, A = I.a, B = I.b, a = dtSum(A.p, A.v, I.ask, I.r, ''), b = dtSum(B.p, B.v, I.ask, I.r, ''), c = dtSum(125, 100, I.ask, I.r, ''), nf = v => v.toLocaleString('en-US'), keepPc = ((1 - FEE) * 100).toFixed(1), most = I.cap / I.slabs * 2, mv = dtPct(I.r * 100);
  const li = rows => '<div class="dtli">' + rows.map(r => '<b>' + r[0] + '</b><p>' + r[1] + '</p>').join('') + '</div>', step = (i, t) => '<div class="dtstep"><span>' + i + '</span><p>' + t + '</p></div>', ex = t => '<span class="label dtex">' + t + '</span>', part = (t, p) => '<div class="dtpart"><h2>' + t + '</h2><p>' + p + '</p></div>';
  const slab = (S, m, cut) => dtRec([['CL Price', dtUsd(S.p)], ['CL Value', dtUsd(S.v)]]) + ex('You Buy, 10% Under CL Value') + dtRec([['You Pay the Vendor', dtUsd(m.out - I.ship)], ['eBay Shipping', dtUsd(I.ship)], ['Money You Put In', dtUsd(m.out), 't']]) +
    ex('You Sell, 2 Months Later') + dtRec([['Expected Price Today', dtUsd(m.go)], ['After 2 Months, ' + mv, dtUsd(m.then)], ['eBay Fee, 14.1%', dtUsd(r2(m.back) - r2(m.then))], ['Money You Get Back', dtUsd(m.back), 't'], ['Net Profit', (m.net > 0 ? '+' : '') + dtUsd(m.net), 't ' + (m.net > 0 ? 'up' : 'dn')]]) + dtAdd(m);
  // what the vendor may take at most for slab 2 to clear the 5%
  const a5 = dtSum(A.p, I.a5, I.ask, I.r, '');                  // slab 1 again, your ask under the average of its last 5 sales, and its price moved toward that (g85)
  const top = b.back / (1 + I.min), topPc = (1 - top / B.v) * 100, even = ((1 - I.ask) / (1 - FEE) - 1) * 100;
  const w = goingOf(125, 100, 'lo'), z = goingOf(125, 100, 'hi'), tax = 1.065, eb = 100 * FEE + 0.4, tc = 10.75 + 100 * tax * 0.025 + 0.3, flat = d => ((1 - FEE) / (1 - d) - 1) * 100, kind = d => ((1 + I.r) * (1 - FEE) / (1 - d) - 1) * 100;
  return '<p class="dtlead">ROI is your profit for each dollar you put into a slab, after eBay’s fee and shipping. Every slab has its own.</p>' +
    dtSec('dt-g', 'What ROI Depends On', '', '<div class="dtform sm"><span>ROI</span><span>=</span><span class="frac"><i>Future Price × ' + keepPc + '%</i><i>Money You Put In</i></span><span>− 1</span></div>' +
      '<p class="dtnote dtc">' + keepPc + '% is what eBay’s fee leaves you.</p>' +
      li([['Future Price', 'What we expect the slab to sell for after your hold.'], ['Money In', 'What you pay the vendor, plus eBay shipping.']]) + ex('What Changes It') +
      li([['CL Price', 'What the slab is worth now. Higher is better.'], ['CL Value', 'What vendors price from, so what you pay from. Lower is better.'], ['Your Ask', 'How far under CL Value, or an average of recent sales, you buy.'], ['Kind', 'How much slabs like it usually gain or lose.'], ['Hold', 'How long the price has to move.'], ['Market', 'Green, amber or red. Each has its own past results.'], ['Price Check', 'A warning lowers the price we expect.'], ['eBay Fee', '14.1% of the sale.']]) +
      ex('What Does Not Change It') + '<p>These choose which slabs you buy, and how many. They do not change a slab’s ROI.</p>' +
      li([['Capital', 'What you can spend in all.'], ['Slabs to Buy', 'Also sets the most one slab may cost.'], ['Min Sales', 'Leaves out slabs that rarely sell.'], ['Buy First', 'The order you buy in.'], ['Min ROI', 'The ROI a slab has to clear. It sets the most you can pay.'], ['Shipping', 'Comes off your offer to the vendor. If you type the vendor’s price, it does lower the ROI.']])) +
    part('Two Real Slabs', 'Same kind, same grade, and both sell for about $600. Only the gap between CL Price and CL Value is different.') +
    dtSec('dt-n', 'The Settings for Both', '', dtRec([['Capital', '$' + nf(I.cap)], ['Slabs to Buy', I.slabs], ['Most for One Slab', '$' + nf(most)], ['Ask', '10% Under CL Value'], ['Min ROI', '5%'], ['Kind', 'Passes, Busy'], ['Hold', '2 Months'], ['Min Sales', '3 a Month, 48 a Year'], ['eBay Shipping', '$5.20'], ['Buy First', 'Best Chance of Profit']]) +
      '<p>Passes, Busy usually gains <b>' + mv + '</b> in 2 months. That is the middle of ' + nf(I.n) + ' past cases, all bought in an amber market like today’s.</p>') +
    dtSec('dt-p', 'Slab 1: CL Value Is Lower', '', '<p class="dtc"><b>' + A.nm + ' ' + A.no + '</b>, PSA 10</p>' + dtScale(440, 606, [[A.v, 'CL Value', 'cv'], [A.p, 'CL Price', 'cp']], [[a.out, 'You Put In', 'cn'], [a.go, 'Expected', 'ce']]) + slab(A, a) +
      '<p><b>It is a buy.</b> You pay from the low number and sell near the high one. That adds ' + a.gap.toFixed(1) + ' points.</p>' +
      '<p class="dtnote">Expected Price is ' + dtUsd(a.go) + ', not ' + dtUsd(A.p) + '. That is the correction, explained below.</p>') +
    dtSec('dt-v', 'Slab 2: CL Price Is Lower', '', '<p class="dtc"><b>' + B.nm + ' ' + B.no + '</b>, PSA 10</p>' + dtScale(576, 660, [[B.p, 'CL Price', 'cp'], [B.v, 'CL Value', 'cv']], [[b.out, 'You Put In', 'cn']]) + slab(B, b) +
      '<p><b>It is not a buy.</b> You pay from the high number and sell near the low one. That takes off ' + Math.abs(b.gap).toFixed(1) + ' points, and ' + dtPct(b.roi) + ' is under your 5%.</p>' +
      '<p>It clears 5% if the vendor takes ' + dtUsd(top - I.ship) + '. That is ' + topPc.toFixed(1) + '% under CL Value.</p>') +
    dtSec('dt-n', 'Side by Side', '', dtThree('', ['', 'Slab 1', 'Slab 2'], [['Kind ROI', dtCol(a.kind), dtCol(b.kind)], ['CL Price vs Value', dtCol(a.gap), dtCol(b.gap)], ['Total ROI', dtCol(a.roi), dtCol(b.roi)], ['Chance of Profit', A.ch, B.ch], ['Clears 5%', '<span class="up">Yes</span>', '<span class="dn">No</span>']]) +
      '<p>The kind gives both the same ' + dtPct(a.kind) + '. The rest comes from the gap.</p>' +
      '<p class="dtnote">On a slab’s page, Kind ROI is under Specifications and Total ROI under ROI Step by Step. Card Ladder’s numbers of December 20 and 22, 2026. You pay under CL Value here: Recent Sales to Use at 1. Chance never shows more than 85%.</p>') +
    dtSec('dt-n', 'ROI Step by Step', 'On a Slab’s Page', '<p>Every step from CL Price to Total ROI, in dollars and percent. It follows your picks on Show and under Last 5 Sales.</p>' +
      li([['You Get Back', 'CL Price, less the cuts, plus the kind’s price move, less eBay’s fee and shipping.'], ['You Pay', 'CL Price, less how far your pick is under it, less your ask.'], ['Your Profit', 'What you get back, less what you pay.']]) +
      '<p><b>Each percent is a share of CL Price,</b> so they do not add up to Total ROI. The dollars do. ROI is the profit against the money you put in.</p>' +
      '<p>A minus under What You Pay is green, because you pay less. Shipping shows twice, but you pay it once: it comes off your offer, and you spend it when you mail the slab.</p>') +
    part('Your Offer and Your Limit', 'Your Ask is only where you start. Min ROI is where you stop.') +
    dtSec('dt-e', 'What Your Offer Is Based On', '', '<p>Recent Sales to Use on Show picks it:</p>' + li([['1', 'CL Value. The latest sale, adjusted by Card Ladder’s index.'], ['2 to 5', 'The average or the median of that many last sales. Adjusting them by the index is up to you.']]) +
      '<div class="dtform sm"><span>Total ROI</span><span>=</span><span>(1 + Kind ROI) ×</span><span class="frac"><i>Expected</i><i>Based On</i></span><span>− 1</span></div>' +
      ex('Example: Slab 1') + dtThree('', ['', '1 Sale', '5 Sales'], [['Offer Based On', dtUsd(A.v), dtUsd(I.a5)], ['You Put In', dtUsd(a.out), dtUsd(a5.out)], ['Expected Price', dtUsd(a.go), dtUsd(a5.go)], ['Kind ROI', dtCol(a.kind), dtCol(a5.kind)], ['Gap', dtCol(a.gap), dtCol(a5.gap)], ['Total ROI', dtCol(a.roi), dtCol(a5.roi)]]) +
      '<p>A vendor may say the latest sale is an outlier. Then switch on more sales, and see if their average still clears your Min ROI.</p>' +
      '<p class="dtnote">Its last 5 sales: $496, $485, $531, $610 and $605. CL Price never changes. Expected Price does, because the correction follows your pick.</p>') +
    dtSec('dt-g', 'Most You Can Pay', 'Beside You Pay', '<div class="dtform sm"><span>Most</span><span>=</span><span class="frac"><i>Money You Get Back</i><i>1 + Min ROI</i></span><span>− Shipping</span></div>' +
      ex('Example: Slab 1, You Get Back ' + dtUsd(a.back)) + dtRec([[0, 'Break Even'], [0.05, '5% Min ROI'], [0.1, '10% Min ROI'], [0.2, '20% Min ROI']].map(q => [q[1], '$' + Math.floor(a.back / (1 + q[0]) - I.ship)])) +
      '<p>It follows Min ROI and Hold on Show. Your pick under Last 5 Sales moves it too, because it changes the price we expect. Typing the vendor’s price only moves You Pay.</p>' +
      '<p>An amber or red Spike Check lowers the price we expect first, so it lowers this too.</p>' +
      '<p><b class="up">Green</b> means You Pay is at or under it. <b class="dn">Red</b> means it is over.</p>' +
      '<p><b>Treat it as a last resort.</b> Here are the same past slabs, bought at two prices:</p>' + dtThree('', ['You Paid', 'Your Ask', 'The Most'], [['Typical ROI', dtCol(27.2), dtCol(7.8)], ['Made Money', '88%', '65%']]) + '<p class="dtnote">Your Ask is 10% under CL Value. The Most is at Min ROI 10%. 664 slabs of 3 kinds, with CL Value 10%+ under CL Price and a 2-month hold.</p>' +
      '<p class="dtnote">It only checks ROI. To be in your buys, a slab also has to pass your kinds, sales minimums and Most for One Slab.</p>') +
    part('The Correction', 'When your pick is lower than CL Price, we expect a slab to sell a little under CL Price. Your pick is CL Value, or the average or median you chose.') +
    dtSec('dt-g', 'How It Is Applied', 'Math', '<div class="dtform sm"><span>Expected</span><span>=</span><span>CL Price ×</span><span class="dtroot">( <span class="frac"><i>CL Value</i><i>CL Price</i></span> )<sup>¼</sup></span></div>' +
      '<p class="dtnote dtc">The ¼ moves the price a quarter of the way to CL Value. With 2 to 5 sales, it moves toward their average or median instead. ROI Step by Step shows it as Correction.</p>' + ex('Example: CL Price $125, CL Value $100') + dtScale(94, 131, [[100, 'CL Value', 'cv'], [125, 'CL Price', 'cp']], [[c.go, 'Expected', 'ce']]) +
      step(1, '$100 ÷ $125 = 0.80') + step(2, '0.80 to the power of ¼ = ' + Math.pow(0.8, 0.25).toFixed(4)) + step(3, '$125 × ' + Math.pow(0.8, 0.25).toFixed(4) + ' = <b>' + dtUsd(c.go) + '</b>') +
      '<p><b>25% of the gap, not of the price.</b> The gap here is 20%, so about 5% comes off.</p><p class="dtnote">In dollars, a quarter of the $25 gap would leave $118.75. The app works in percent, so cheap and dear slabs are treated the same.</p>' +
      dtThree('gapup', ['', 'Without', 'With'], [['Expected Price', '$125.00', dtUsd(c.go)], ['Total ROI', dtCol(c.plain), dtCol(c.roi)]]) + '<p class="dtnote dtc">Bought at $90, same kind and hold as above.</p>') +
    dtSec('dt-g', 'Why We Use It', '2-Month Hold', '<p>CL Value is usually just the latest sale. A low one is mostly luck. But part of it is news: the price really has slipped a little.</p>' + ex('What the Price Did 2 Months Later') +
      dtThree('', ['CL Value Under by', 'Price Later', 'We Take Off'], [['3-10%', -1.3, -1.6], ['10-20%', -2.6, -3.7], ['20-30%', -4.2, -6.5], ['30% or More', -5.8, -10.9]].map(q => [q[0], dtPct(q[1]), dtPct(q[2])])) +
      '<p class="dtnote">30,909 past cases since 2022. Price Later is compared with slabs whose CL Price and CL Value were level that month.</p>' +
      '<p><b>What it means:</b> most of the gap is real profit, and we count about three quarters of it. We take off a little more than the past did, to be careful.</p>' +
      '<p><b>Why not take off less?</b> We tested 18% of the gap. It picked almost the same slabs, but let you pay about 1% more. Slabs bought right at Most You Can Pay then did worse:</p>' + dtThree('', ['Paid the Most', '25%', '18%'], [['Typical ROI', dtCol(7.8), dtCol(6.4)], ['Made Money', '65%', '63%'], ['Lost 20% or More', '10%', '11%']]) + '<p class="dtnote">The same 664 past slabs.</p>' +
      '<p>When CL Value is higher, we add nothing. Those slabs did gain 1 to 4% later, but we would rather be too low.</p>' +
      '<p><b>Why it follows your pick:</b> one odd sale can sit far under the others. We looked at 757 past slabs like that, with a median still near CL Price:</p>' + dtThree('', ['Moved Toward', 'We Expected', 'It Sold at'], [['Last Sale', dtPct(-21.7), dtPct(-3.6)], ['Median of 5', dtPct(-8), dtPct(-3.6)]]) + '<p class="dtnote">Against CL Price, 2 months later, with the market’s own move taken out. We Expected includes any warning cut. Last sale 40%+ under CL Price, median within 15% of it.</p>') +
    dtSec('dt-g', 'With a Price Warning', '', '<p>When the Price Check finds odd sales, we expect even less.</p>' + dtThree('', ['Warning', 'Moves', 'Then'], [['None', '¼', '-'], ['Recent Sales Lower', '¼', '8% Off'], ['A Few High Sales', '½', '5% Off']]) +
      '<p>On the $125 slab, that is ' + dtUsd(c.go) + ', ' + dtUsd(w) + ' and ' + dtUsd(z) + '.</p>' + '<p class="dtnote">With a few high sales and a CL Value under 40% of CL Price, it moves ¾. Two warnings still keep a slab out of your buys: cheap copies that sit unsold on eBay, and the same slab sold again for less.</p>') +
    dtSec('dt-t', 'Try It Yourself', 'Interactive', '<div class="seg" role="group" aria-label="Start from">' + [['a', 'Slab 1'], ['b', 'Slab 2'], ['c', '$125 / $100']].map(q => '<button data-a="roiset" data-v="' + q[0] + '">' + q[1] + '</button>').join('') + '</div>' +
      '<div class="dtout" id="rr-out">' + dtTryHtml() + '</div>' + dtKnob('p', 'CL Price') + dtKnob('v', 'CL Value') + dtKnob('d', 'Ask (% Under CL Value)') + dtKnob('r', 'Kind’s Price Change') +
      '<div class="dtknob"><div class="spread"><span>Price Warning</span></div><div class="seg" role="group" aria-label="Price Warning">' + [['', 'None'], ['lo', 'Sales Lower'], ['hi', 'High Sales']].map(q => '<button data-a="roiwarn" data-v="' + q[0] + '">' + q[1] + '</button>').join('') + '</div></div>') +
    part('Fees and Your Ask', 'What vendors lose online, and how to use it.') +
    dtSec('dt-e', 'eBay Tax and TCG Tax', '', '<p>These are selling fees, not taxes. The seller pays them.</p>' + dtThree('', ['$100 Slab', 'eBay', 'TCGplayer'], [['Selling Fee', '13.25%', '10.75%'], ['Payment Fee', 'Included', '2.5%'], ['Per Order', '$0.40', '$0.30'], ['They Take', dtUsd(eb), dtUsd(tc)], ['Seller Keeps', '<b>' + dtUsd(100 - eb) + '</b>', '<b>' + dtUsd(100 - tc) + '</b>']]) +
      '<p>So either site takes about 14%. At a show, a vendor pays neither. That is why they can sell to you for less.</p>' +
      '<p><b>Sales tax</b> is separate. The buyer pays it, and the site sends it to the state. But eBay’s fee and TCGplayer’s payment fee are charged on it too, which is how 13.25% becomes 14.1%.</p>' +
      '<p class="dtnote">Sales tax counted as 6.5%, before shipping. TCGplayer’s 10.75% stops at $75 a card. Sellers with a store pay a little less. Checked December 2026: <a href="https://www.ebay.com/help/selling/fees-credits-invoices/selling-fees?id=4822" target="_blank" rel="noopener">eBay</a>, <a href="https://help.tcgplayer.com/hc/en-us/articles/201357836-Fees" target="_blank" rel="noopener">TCGplayer</a>.</p>') +
    dtSec('dt-e', 'Why 10% and Not 14.1%', '', '<p>14.1% was the old default. It matches eBay’s fee, so you broke even when the price stood still.</p><p>But vendors rarely go that low. At shows, the most generous ones stop at about 10%.</p>' + ex('ROI When CL Price Equals CL Value') +
      dtThree('', ['Your Ask', 'Price Stays Flat', 'Passes, Busy'], [[0.1, '10%'], [0.12, '12%'], [FEE, '14.1%']].map(q => [q[1], dtCol(flat(q[0])), dtCol(kind(q[0]))])) +
      '<p>So 10% costs you about 5 points. The app makes up for it by looking for slabs whose CL Price is above CL Value. Min ROI drops the rest.</p>') +
    dtSec('dt-e', 'When to Ask for 14.1%', 'Interactive', '<p>Look the slab up by its cert number. If the vendor also has it on eBay, you know the most they would keep there:</p><div class="dtform sm"><span>Their eBay Price</span><span>− 14.1%</span><span>− Shipping</span></div>' +
      '<p>Selling to you for that leaves them the same money today. There is no wait, and no returns.</p>' + ex('Example: Slab 2, CL Value ' + dtUsd(B.v)) + dtKnob('e', 'Their eBay Price') + '<div class="dtout" id="rr-off">' + dtOfferHtml() + '</div>' +
      '<p><b>The rule:</b> ask for 14.1% off their eBay price when it is less than ' + even.toFixed(1) + '% above CL Value. Above that, 10% under CL Value is the lower offer.</p>' +
      ex('In the App') + step(1, 'Turn on Check eBay Listings on Show.') + step(2, 'Open the slab and look under On eBay.') + step(3, 'Tap the lower price to use it. Its ROI updates.') +
      '<p class="dtnote">The eBay price here is only an example. An asking price is not a sale, so they may get less. TCGplayer has no cert numbers to look up.</p>') +
    dtSec('dt-n', 'What Changed', 'Dec 22 to 26', dtThree('', ['', 'Before', 'Now'], [['Default Ask', '14.1%', '10%'], ['Ask Is Under', 'CL Price', 'Value or Avg'], ['We Expect', 'CL Price', 'Corrected'], ['Corrected to', 'CL Value', 'Your Pick'], ['Price Warnings', 'Not a Buy', 'Expect Less'], ['A Buy Clears', 'Kind ROI', 'Total ROI'], ['Slabs Show', 'Chance', 'Total ROI']]) +
      '<p>Before, every slab of a kind had the same ROI. Now each slab has its own, because you pay from its CL Value and sell near its CL Price.</p>' +
      '<p class="dtnote">ROI is the middle result: half did better, half did worse. It is not a promise.</p>');
}
/* 5. DIVERSIFYING PORTFOLIO (g73, 2026-12-24). Brett: "make a page called Diversifying Portfolio. How do we diversify our card
   purchases? The more slabs for a given plan, the less risky? And etc."
   WHERE IT COMES FROM: card-data research E184 (notes/24), measured for this page on the rule the app buys with: 26 green and amber months
   (2024-05 to 2026-08), every kind, 3+ sales in the month and 48+ in the year, $50-5,000, 10% under the CL value (the month's last sale stands in for
   it), Total ROI 5%+ (DTM.better also 0% and 10%+), held 2 months, the same money in each slab; thousands of random plans a month. The
   shows: the same 12 slabs over 1, 2, 3 or 6 months in a row, on the 13 half years that have them all. A 3-month hold reads the
   same way. At your settings, live: what is under step 2, the most for one slab, the money a show. IF THE CAP (twice the average), THE
   RECOMMENDED LEAST (slabsRec) OR FC_RHO CHANGES, CHANGE THE PAGE TOO. */
const DTM = {n: [1, 3, 5, 10, 20, 40], lost: [23, 11, 8, 5, 4, 3], bad: [-9, -1, 2, 4, 6, 6], mid: [14, 18, 18, 19, 20, 20],
  better: [[5, 13, 8, 4], [10, 9, 5, 2], [20, 7, 4, 1]], big: [['10%, All Equal', 5], ['30%', 6], ['50%', 9], ['70%', 13]],
  same: [['Same Card, 2 Grades', 48], ['Same Set', 13], ['Same Kind', 11], ['Same Pokémon', 8]], era: [['Older Eras', 3], ['Half and Half', 5], ['Newer Eras', 7]], price: [['$50 to $150', 3], ['$150 to $500', 7], ['Over $500', 11]],
  shows: [1, 2, 3, 6], sLost: [7, 5, 3, 1], sBad: [3, 5, 6, 9]};
function dtCols(x, y, top, under, rows) {                  // a column for each x, its share written over it; under them a line of figures for each of rows: [[its name, the figures in %, how to write one (else a signed %)]]
  const hi = Math.max(...y), sg = v => '<span class="' + (v > 0 ? 'up' : v < 0 ? 'dn' : '') + '">' + dtPct(v, 0) + '</span>';
  return '<span class="label">' + top + '</span><div class="dtcols" style="--n:' + x.length + '" role="img" aria-label="' + x.map((v, i) => v + ': ' + y[i] + '%').join(', ') + '">' + y.map(v => '<div><em>' + v + '%</em><i style="height:' + Math.max(3, v / hi * 92).toFixed(0) + 'px"></i></div>').join('') + x.map(v => '<b>' + v + '</b>').join('') + '<small class="c">' + under + '</small>' +
    rows.map(r => '<small>' + r[0] + '</small>' + r[1].map(r[2] || sg).join('')).join('') + '</div>';
}
function dtMix() {
  const M = DTM, cap = numSet('capital'), N = slabsN(), per = cap * Math.min(1, 2 / N), nf = v => '$' + Math.round(v).toLocaleString('en-US'), ok = cap > 0;
  const li = rows => '<div class="dtli">' + rows.map(r => '<b>' + r[0] + '</b><p>' + r[1] + '</p>').join('') + '</div>', step = (i, t) => '<div class="dtstep"><span>' + i + '</span><p>' + t + '</p></div>', ex = t => '<span class="label dtex">' + t + '</span>';
  const bars = (rows, of) => '<div class="dtbars dtm">' + rows.map(r => '<span class="k">' + r[0] + '</span><div class="dtbar"><i style="width:calc((100% - 44px) * ' + (r[1] / of).toFixed(3) + ')"></i><em>' + r[1] + '%</em></div>').join('') + '</div>';
  return '<p class="dtlead">Yes, more slabs make a plan less risky. The first 10 do most of the work. After that, it helps more to buy at more than one show.</p>' +
    dtSec('dt-t', 'Two Kinds of Risk', '', li([['Its Own Luck', 'One card drops for its own reasons. With many slabs, the good ones make up for the bad ones.'], ['The Market', 'In a bad month, most prices drop together. More slabs from that month do not help.']]) +
      ex('What Moves a Slab’s Price') + '<div class="dtbill dtm"><i class="o" style="flex-grow:77"></i><i class="v" style="flex-grow:23"></i></div><div class="dtkey bl dtm"><span><i class="o"></i>Its Own Luck</span><b>About 3/4</b><span><i class="v"></i>The Market</span><b>About 1/4</b></div>' +
      '<p>So most of the risk is the kind you can spread away.</p>') +
    dtSec('dt-t', 'How Many Slabs', '2-Month Hold', dtCols(M.n, M.lost, 'Plans That Lost Money', 'Slabs in the Plan', [['Bad Result: 1 in 10 Did Worse', M.bad], ['Typical ROI', M.mid]]) +
      '<p>From 1 slab to 10, losing plans fall from ' + M.lost[0] + '% to ' + M.lost[3] + '%. From 10 to 40, they only fall to ' + M.lost[5] + '%.</p>' +
      '<p>You do not give up profit for it. The typical ROI even goes up, because more slabs catch more of the big winners.</p>' +
      '<p class="dtnote">Measured on 26 green and amber months, May 2024 to August 2026. Thousands of random plans a month, from slabs the app would buy: 10% under CL Value, Total ROI of 5% or more, the same money in each.</p>') +
    dtSec('dt-t', 'Better Slabs Beat More Slabs', '', '<span class="label">Plans That Lost Money, by Min ROI</span><div class="dtt c4 dtm">' + ['Slabs', '0%', '5%', '10%'].map(h => '<b>' + h + '</b>').join('') + M.better.map(r => '<span class="k">' + r[0] + '</span>' + r.slice(1).map(v => '<span>' + v + '%</span>').join('')).join('') + '</div>' +
      '<p>5 slabs that clear 10% lost as rarely as 20 slabs that clear 5%. So never add a weak slab just to reach a number.</p>' +
      '<p class="dtnote">A higher Min ROI leaves you fewer slabs to pick from: at 10%, about a third fewer than at 5%.</p>') +
    dtSec('dt-t', 'Spread the Money', '', '<p>One big slab can undo the other nine. Here are plans of 10 slabs, by how much of the money the biggest one takes:</p><span class="label">Plans That Lost Money</span>' + bars(M.big, 13) +
      ex('Example: $10,000, One Slab for $5,000') + step(1, 'It is 50% of your money. The other 9 are 5.6% each.') + step(2, '0.50² + 9 × 0.056² = 0.278') + step(3, '1 ÷ 0.278 = <b>3.6</b>') +
      '<p>So those 10 slabs spread your risk like only 3.6 equal ones.</p>' +
      (ok && N > 2 ? '<p>The app guards against this: no slab may cost more than twice the average. With ' + nf(cap) + ' and ' + N + ' slabs on Show, that is <b>' + nf(per) + '</b>.</p>' : '<p>The app guards against this: no slab may cost more than twice the average.</p>')) +
    dtSec('dt-t', 'Which Slabs to Mix', '', '<span class="label">How Much Two Slabs Move Together</span>' + bars(M.same, 48) + '<p class="dtnote">Besides what the market does to both. 0% is like any two slabs, 100% is in step.</p>' +
      '<p><b>Buy a card once.</b> The same card in two grades spreads like about 1.4 slabs, not 2.</p>' +
      ex('10 Slabs by Era: Plans That Lost') + bars(M.era, 13) + ex('10 Slabs by Price: Plans That Lost') + bars(M.price, 13) +
      '<p>Older eras and cheaper slabs were steadier. Sets and kinds matter less: 10 slabs all from one set or one kind lost 6 to 7%, against 5% for any mix.</p>') +
    dtSec('dt-t', 'Spread the Shows', '2-Month Hold', '<p>The same 12 slabs and the same money, bought at one show or at a few, a month apart:</p>' + dtCols(M.shows, M.sLost, 'Plans That Lost Money', 'Shows', [['Bad Result: 1 in 10 Did Worse', M.sBad]]) +
      '<p>This is what spreads the market’s risk, because each show falls in a different month.</p>' +
      '<p>More slabs could not do that. In September 2025, 58% of 10-slab plans lost money, and so did 62% of 40-slab plans.</p>') +
    dtSec('dt-g', 'What to Do', '', step(1, '<b>Buy 10 or more slabs.</b> Show asks for 20 when your kinds’ chance is under 55%.') + step(2, '<b>Spend about the same on each.</b>' + (ok ? ' With ' + nf(cap) + ' and ' + (N === 1 ? '1 slab' : N + ' slabs') + ' on Show, that is about ' + nf(cap / N) + '.' : '')) + step(3, '<b>Buy each card once.</b> Skip the second grade of the same card.') +
      step(4, '<b>Mix older and newer eras.</b> Tick both under Kinds on Show.') + step(5, '<b>Split your money over 2 or 3 shows.</b>' + (ok ? ' For ' + nf(cap) + ', that is about ' + nf(cap / 3) + ' at each of 3.' : '')) + step(6, '<b>Never lower Min ROI</b> to get more slabs.')) +
    dtSec('dt-n', 'Good to Know', '', li([['Show’s Chance', 'Chance Your Slabs Profit Together rises less than this when you add slabs. To be careful, it counts 70% of a slab’s swing as the market’s.'], ['Limits', 'These were mostly good months, and vendors will not always sell that low. Expect somewhat worse. It is not a promise.']]));
}
/* 6. MODEL PERFORMANCE (g74, 2026-12-25). Brett: "the last page we need is for the history ... you can name it model performance ...
   I circled some things that should be made known and specified, like what they are. And then particularly maybe touch on how the
   months profited differs from the chance the plan profits because that part can be particularly confusing ... Then also explain
   like what variables on the shows tab that the history is dependent on and how those variables might affect it".
   It explains History > How The Model Performs (hmdRun / hmdCell above). WHERE IT COMES FROM: DTP.you = his own screen of 2026-12-24 (a
   6-month hold, 40 months back). DTP.set = that very code run on the replay file of 2026-12-24, all 59 months, from DTP.base with ONE setting
   changed at a time: [the setting, average ROI %, months profited, months with a result, chance (actual) %]; the row marked 1 is the base.
   DTP.mo = four of its months at the base. They stand still: nothing here is worked out on the phone. IF THE REPLAY'S RULES CHANGE (200 plans, what
   counts as profited, the capital filled to the end, the gate), CHANGE THE PAGE TOO; the figures: site/g136_run.js; recent (g77): card-data research E187.
   g94 (2026-12-29): THE REPLAY'S RULES DID CHANGE (a slab with a spike light is left out, hmdRows), so DTP.set, DTP.ask, DTP.mo and Two Real
   Months (DTP.two) were all measured again with that code on the replay of 2026-12-29 (59 months, with the lights): card-data research
   scripts/flags_in_history/dtp_jobs.py + dtp_run.js. Run on the same replay without the lights they gave the figures that stood here before
   (17.8%, 25 of 27, 92% at the base), so what moved is the rule. DTP.you is still his screen of 2026-12-24 (before the lights). DTP.flag: E204. */
const DTP = {
  // g94: card-data research E204 (notes/43): his plan's would-be buys with a result, 2 months on - [label, % that made money, colour]
  flag: {sp: [['Clear', 75, 'up'], ['Amber', 57, ''], ['Red', 40, 'dn'], ['Amber, After a 10% Cut', 44, 'dn']], pk: [['No Warning', 75, 'up'], ['Warning, Price Lowered', 72, '']],
    note: 'Bought at your ask, 2-month hold. $20,000, 10 slabs, 10% under the median of 5, Min ROI 10%. Kinds: Passes, Busy and both Classic / Mid Era. 2,978 slabs, January 2022 to November 2026, measured December 29.'},
  ask: [['CL Value', 21.6, 23, 26, 89], ['Avg of 5', 17, 22, 26, 85], ['Median of 5', 18.8, 22, 26, 87], ['CL Price', 14.9, 13, 19, 69]],   // g80: card-data research E188 (his kinds); the average and the median again on 2026-12-26 with the correction moved toward them (g85) and without the sales far from the CL price (g86)
  you: {n: 40, k: 23, pend: 7, red: 10, h: 6}, base: '$20,000, 20 slabs, 10% under CL Value, a 2-month hold, Min ROI 5%, 3 sales a month and 48 a year, every kind', k: 27, plan: 114,
  mo: [['Jun 26', 13.8, -4.8, 40.3, 16.3], ['Aug 25', 14, -4.1, 44.1, -0.1], ['Sep 25', 13.9, -9.9, 53.3, -6.8]],
  two: [[0.7, -0.1], [108, 97]],   // Two Real Months (August 2026, August 2025) at the base: the average plan's ROI %, the plans of 200 that made money
  set: {
    hold: ['Hold', [['1 Month', 14.7, 28, 28, 98], ['2 Months', 17.8, 25, 27, 93, 1], ['3 Months', 22.5, 24, 26, 94], ['6 Months', 40.3, 23, 23, 100]], 'A longer hold makes more on each plan, but less for each month you wait: 14.7% in 1 month, against about 6% a month over 6.'],
    ask: ['Ask', [['0%', 18.2, 24, 27, 88], ['10%', 17.8, 25, 27, 93, 1], ['14.1%', 19.8, 26, 27, 95], ['20%', 25, 26, 27, 96]], 'Paying less mostly lets more slabs pass: 212 a month at 0%, 571 at 10% and 809 at 14.1%. ROI moves little, because Min ROI already drops the ones that cost too much.'],
    recent: ['Sales Used', [['CL Value', 17.8, 25, 27, 93, 1], ['Avg of 2', 13.7, 24, 27, 90], ['Avg of 3', 11.7, 24, 27, 87], ['Avg of 5', 10.3, 21, 27, 80], ['Median of 5', 11.4, 23, 27, 87], ['CL Price', 13.4, 21, 27, 79]], 'What your ask is under: Recent Sales to Use on Show, or the switch on History. CL Value is usually one sale, so it can sit far under CL Price. An average sits closer to it, so there is less to gain. 571 slabs a month pass with CL Value, 510 with the average of 5.'],
    roi: ['Min ROI', [['0%', 14.1, 24, 27, 91], ['5%', 17.8, 25, 27, 93, 1], ['10%', 22.6, 26, 27, 95], ['20%', 35, 27, 27, 100]], 'The strongest setting. A higher bar earns more and loses less often, but fewer slabs pass: 821 a month at 0%, 571 at 5%, 382 at 10% and 154 at 20%.'],
    kinds: ['Kinds', [['Every Kind', 17.8, 25, 27, 93, 1], ['Passes', 15.8, 19, 22, 88], ['Vintage', 19, 22, 22, 100], ['Classic / Mid', 23.8, 24, 26, 92], ['New', 23.2, 21, 24, 88], ['CGC', 18.5, 22, 24, 92]], 'Vintage never had a losing month here. New slabs were the shakiest: only 59% of them made money. A month with no slab of the kind is not counted.'],
    gate: ['Market', [['On', 17.8, 25, 27, 93, 1], ['Off', 22, 54, 56, 96]], 'Off adds the 29 red months, nearly all from 2022 to early 2024. They did well here too, but only about 65 slabs passed a month, against 571.'],
    sales: ['Min Sales', [['None', 18.6, 25, 27, 93], ['3 and 48', 17.8, 25, 27, 93, 1], ['10 and 120', 16.1, 25, 27, 93]], 'Changes little here, because the test assumes every slab sells when your hold ends. A slab that rarely sells may not. That is why you keep the minimum.'],
    cap: ['Capital', [['$2,000', 20.8, 27, 27, 98], ['$5,000', 18.6, 26, 27, 96], ['$20,000', 17.8, 25, 27, 93, 1], ['$50,000', 17.7, 24, 27, 91]], 'More money buys more slabs, and dearer ones: with 20 Slabs to Buy, the most for one slab goes from $200 to $5,000. The cheaper slabs did a little better.'],
    slabs: ['Slabs to Buy', [['5', 17.6, 25, 27, 92], ['10', 17.6, 25, 27, 92], ['20', 17.8, 25, 27, 93, 1], ['40', 18.2, 26, 27, 95]], 'Slabs to Buy only sets the most one slab may cost. The test does not stop at that number. It buys until the capital is gone, which is about 114 slabs with $20,000.'],
    rng: ['Range', [['80%', '+1.2%', '+35.6%', '89%'], ['90%', '−5.0%', '+49.0%', '100%', 1], ['95%', '−9.5%', '+60.2%', '100%']], 'Only changes how wide the blue band is, so only Months in or Above Range moves. Profit stays the same.']}};
const DTPS = {m: [6, 6, 6].map(w => Array.from({length: 10}, (_, i) => i < w)), set: 'hold'};     // the plans of Try It Yourself (true: made money) and the setting on view
const DTPS_PRE = {close: [6, 6, 6], bad: [10, 10, 1], good: [10, 10, 10]};
function dtToyHtml() {                                     // three months of ten plans, and the two figures they come to
  const W = DTPS.m.map(m => m.filter(Boolean).length), won = W.reduce((a, b) => a + b, 0), mo = W.filter(w => w > 5).length, lost = 30 - won, sh = (a, b) => Math.round(a / b * 100) + '%';
  const say = !lost ? 'Every plan made money, so both say 100%.' : '<b>' + lost + ' of 30 plans lost money.</b> ' + (mo === 3 ? 'Months Profited still says 100%.' : 'Months Profited shows only ' + (3 - mo) + ' losing month' + (mo === 2 ? '' : 's') + '.');
  return DTPS.m.map((m, i) => { const a = (W[i] * 2 - 10) * 100; return '<div class="mpm"><div class="spread"><b>Month ' + (i + 1) + '</b><span>Average ' + (a > 0 ? '+' : a < 0 ? '−' : '') + '$' + Math.abs(a).toLocaleString('en-US') + ' · <b class="' + (a > 0 ? 'up' : 'dn') + '">' + (a > 0 ? 'Profited' : 'Did Not') + '</b></span></div><div class="mpd">' +
      m.map((v, j) => '<button data-a="mpdot" data-m="' + i + '" data-j="' + j + '" aria-pressed="' + v + '" aria-label="Month ' + (i + 1) + ', plan ' + (j + 1) + ': ' + (v ? 'made money' : 'lost money') + '"><i class="' + (v ? 'g' : 'r') + '"></i></button>').join('') + '</div></div>'; }).join('') +
    '<div class="dtoffer"><div><small>Months Profited</small><b>' + sh(mo, 3) + '</b><span>' + mo + ' of 3 Months</span></div><div class="on"><small>Chance the Plan Profits</small><b>' + sh(won, 30) + '</b><span>' + won + ' of 30 Plans</span></div></div><p>' + say + '</p>';
}
function dtSetHtml() {                                     // Change One Setting: the figures of the setting on view
  const [, rows, say] = DTP.set[DTPS.set], rng = DTPS.set === 'rng', col = v => '<span class="' + (v > 0 ? 'up' : 'dn') + '">' + dtPct(v) + '</span>';
  return '<div class="dt4 mps">' + ['', rng ? 'Low End' : 'Avg ROI', rng ? 'High End' : 'Months', rng ? 'In or Above' : 'Chance'].map(h => '<b>' + h + '</b>').join('') +
    rows.map(r => { const on = r[r.length - 1] === 1 && r.length > (rng ? 4 : 5) ? ' on' : ''; return '<span class="k' + on + '">' + r[0] + '</span>' + (rng ? r.slice(1, 4).map(v => '<span class="' + on + '">' + v + '</span>').join('') : '<span class="' + on + '">' + col(r[1]) + '</span><span class="' + on + '">' + r[2] + ' of ' + r[3] + '</span><span class="' + on + '">' + r[4] + '%</span>'); }).join('') + '</div><p>' + say + '</p>';
}
function dtPerfTap(a, ds) {                                // a plan turned over, a ready-made set of months, another setting: only the box it is in is drawn again
  if (a === 'mpset') { if (DTP.set[ds.v]) DTPS.set = ds.v; const el = $('mp-set'); if (el) el.innerHTML = dtSetHtml(); }
  else { if (a === 'mpdot') DTPS.m[ds.m][ds.j] = !DTPS.m[ds.m][ds.j]; else DTPS.m = DTPS_PRE[ds.v].map(w => Array.from({length: 10}, (_, i) => i < w)); const el = $('mp-toy'); if (el) el.innerHTML = dtToyHtml(); }
  dtPerfOn();
}
function dtPerfOn() {
  const W = DTPS.m.map(m => m.filter(Boolean).length).join();
  document.querySelectorAll('[data-a="mppre"]').forEach(q => q.classList.toggle('on', DTPS_PRE[q.dataset.v].join() === W));
  document.querySelectorAll('[data-a="mpset"]').forEach(q => { const on = q.dataset.v === DTPS.set; q.classList.toggle('on', on); q.setAttribute('aria-pressed', on); });
}
function dtPerf() {
  const Y = DTP.you, step = (i, t) => '<div class="dtstep"><span>' + i + '</span><p>' + t + '</p></div>', ex = t => '<span class="label dtex">' + t + '</span>', part = (t, p) => '<div class="dtpart"><h2>' + t + '</h2><p>' + p + '</p></div>', li = rows => '<div class="dtli">' + rows.map(r => '<b>' + r[0] + '</b><p>' + r[1] + '</p>').join('') + '</div>';
  const line = (lab, p, a, c) => '<span>' + lab + '</span><span class="r">' + p + '</span><b class="r' + (c || '') + '">' + a + '</b>', term = (t, v, p) => '<div class="mpt"><div class="spread"><b>' + t + '</b><b class="v">' + v + '</b></div><p>' + p + '</p></div>';
  const lo = -12, hi = 60, X = v => ((v - lo) / (hi - lo) * 100).toFixed(1), row = q => { const [nm, p, a, b, r] = q, c = r > 0 ? 'gr' : r >= a ? 'am' : 'rd'; return '<div class="hmo"><span class="hname"><i class="hdot" style="background:var(--am)"></i>' + nm + '</span><span class="hn muted">' + dtPct(p) + '</span><span class="htrack"><i class="hzero" style="left:' + X(0) + '%"></i><i class="hband" style="left:' + X(a) + '%;width:' + (X(b) - X(a)).toFixed(1) + '%"></i><i class="hpred" style="left:' + X(p) + '%"></i><i class="hdot" style="left:' + X(r) + '%;background:var(--' + c + ')"></i></span><b class="hn ' + (r > 0 ? 'up' : 'dn') + '">' + dtPct(r) + '</b></div>'; };
  return '<p class="dtlead">How The Model Performs, on the History tab, asks one question: if you had bought in past months with today’s settings, would you have made money?</p>' +
    dtSec('dt-o', 'How It Works', '', step(1, 'Go back to a past month.') + step(2, 'Keep the slabs that pass your settings on Show.') + step(3, 'Leave out any slab with an amber or red Spike Check that month.') + step(4, 'Spend your capital on the rest, at your ask. Do this 200 times, each time with other slabs.') + step(5, 'Hold them. Then sell at the price each slab really had, less eBay’s fee.') + step(6, 'Compare what the app predicted with what happened.') +
      '<p><b>A plan</b> is one of those 200 tries: the slabs your capital could buy that month. It takes 200 because nobody knows which slabs the vendors will have.</p>') +
    dtSec('dt-o', 'When It Buys', '', '<p>The month shown is when the model read the kind. It buys the next month, then holds.</p>' + ex('Example: Mar 26, a 2-Month Hold') + dtRec([['Kind Read', 'End of March'], ['Bought', 'April'], ['Sold', 'June']]) +
      '<p>CL Value is the last sale of the month it buys. With 2 to 5 Recent Sales to Use, it pays under their average or median instead. It skips a sale under a quarter of CL Price, or over 4 times it.</p><p class="dtnote">Tapping a slab shows its kind today, not its kind back then.</p>') +
    dtSec('dt-o', 'Flagged Slabs', 'Since Dec 29', li([['Spike Check', 'A slab with an amber or red light is <b>left out</b>. The light is the one it had on the 15th of the month it buys.'], ['Price Check', 'A slab with a price warning <b>stays in</b>. The price we expect for it is lowered first, as on its page.']]) +
      ex('Spike Check: Share That Made Money') + dtShare(DTP.flag.sp) + '<p>Amber and red slabs made money far less often. Lowering their expected price first did not fix it, so the test does not buy them.</p>' +
      ex('Price Check: Share That Made Money') + dtShare(DTP.flag.pk) + '<p>A slab with a price warning that still cleared your Min ROI did about as well as a clean one. So those stay in.</p>' +
      '<p>Your Buys still lists a spike-flagged slab, with its light on its page. Show’s Chance, Predicted Net Profit and Range do not count it.</p>' +
      '<p class="dtnote">' + DTP.flag.note + '</p>') +
    dtSec('dt-o', 'Why ' + Y.n + ' Months Shows ' + Y.k, 'Your Screen', '<div class="dtbill mpb"><i class="y" style="flex-grow:' + Y.k + '"></i><i class="v" style="flex-grow:' + Y.pend + '"></i><i class="q" style="flex-grow:' + Y.red + '"></i></div><div class="dtkey bl mpb"><span><i class="y"></i>Finished: These Count</span><b>' + Y.k + '</b><span><i class="v"></i>Still Holding</span><b>' + Y.pend + '</b><span><i class="q"></i>Red Market: No Plan</span><b>' + Y.red + '</b></div>' +
      '<p>With a ' + Y.h + '-month hold, the newest ' + Y.pend + ' months have not sold yet. The red months are skipped because Buy Only in a Green or Amber Market is on.</p><p class="dtnote">From 2022 to April 2024, every month was red. So looking back past May 2024 adds nothing while that switch is on.</p>') +
    dtSec('dt-o', 'Your Screen, Line by Line', 'Dec 24', '<div class="dtout mpy"><div><div class="spread"><span><b class="hbig">23 of 23</b> <span class="muted">Months Profited</span></span><b class="up">100%</b></div><div class="hwon"><i style="width:100%"></i></div></div><div class="hsec htab"><span></span><span class="r hh">Predicted</span><span class="r hh">Actual</span>' +
        line('Average ROI per 6-Month Hold', '+40.6%', '+56.3%', ' up') + line('Chance the Plan Profits', '85%', '100%') + line('Slabs That Profited', '81%', '85%') + line('Months in or Above Range', '90%', '100%') + '</div></div>' +
      '<p><b>Predicted</b> is what the app would have told you that month. <b>Actual</b> is what really happened.</p>' +
      term('Months Profited', '23 of 23', 'In each of the 23 finished months, the average of its 200 plans made money.') +
      term('Average ROI per 6-Month Hold', '+56.3%', 'What a plan made for each dollar put in. It is for the whole 6 months, not a year, and averaged over the 23 months.') +
      term('Chance the Plan Profits', '100%', 'How many of all the plans made money: 200 in each month, 4,600 in all. Predicted stops at 85%, because the app never says more than that.') +
      term('Slabs That Profited', '85%', 'Every slab that passed, one by one. So 15% of the slabs lost money. The other slabs in the plan made up for them.') +
      term('Months in or Above Range', '100%', 'How often a month ended inside the predicted range or better. Predicted is your Range setting, 90%. So 1 month in 10 may fall short.')) +
    part('Months Profited or Chance?', 'They sound alike, but they count different things.') +
    dtSec('dt-o', 'What Each One Counts', '', '<div class="dtdefs mpdf"><div class="dtdef"><span class="dtk">Months Profited</span><b>Counts Months</b><span class="small">Did the average of the 200 plans make money? One yes or no for each month.</span></div><div class="dtdef v"><span class="dtk">Chance the Plan Profits</span><b>Counts Plans</b><span class="small">How many of the 200 plans made money? 200 answers for each month.</span></div></div>' +
      '<p>A month can count as profited even when many of its plans lost.</p><p><b>Look at Chance first.</b> At a show you get one plan, not the average of 200.</p>') +
    dtSec('dt-o', 'Try It Yourself', 'Interactive', '<p>Each dot is a plan. Green made $1,000 and red lost $1,000. Tap a dot to change it.</p><div class="seg" role="group" aria-label="Start from">' + [['close', 'Close Months'], ['bad', 'One Bad'], ['good', 'All Good']].map(q => '<button data-a="mppre" data-v="' + q[0] + '">' + q[1] + '</button>').join('') + '</div><div class="dtout" id="mp-toy">' + dtToyHtml() + '</div>') +
    dtSec('dt-o', 'Two Real Months', '2-Month Hold', '<div class="dtt c3">' + ['', 'Aug 2026', 'Aug 2025'].map((h, i) => '<b' + (i ? ' class="r"' : '') + '>' + h + '</b>').join('') + [['Average Plan', dtCol(DTP.two[0][0]), dtCol(DTP.two[0][1])], ['Month Profited', '<span class="up">Yes</span>', '<span class="dn">No</span>'], ['Winning Plans', DTP.two[1][0] + ' of 200', DTP.two[1][1] + ' of 200'], ['Chance', Math.round(DTP.two[1][0] / 2) + '%', Math.round(DTP.two[1][1] / 2) + '%']].map(r => r.map((c, i) => '<span class="' + (i ? 'r' : 'k') + '">' + c + '</span>').join('')).join('') + '</div>' +
      '<p>August 2026 counts as a full win, yet ' + (200 - DTP.two[1][0]) + ' of its 200 plans lost money. August 2025 counts as a loss, yet ' + DTP.two[1][1] + ' plans made money.</p>') +
    part('The List of Months', 'Under the numbers, each month has its own line.') +
    dtSec('dt-o', 'How to Read a Month', '2-Month Hold', '<div class="mprows"><div class="hmo hh"><span>Month</span><span class="hn">Predicted</span><span style="text-align:center">Range</span><span class="hn">Actual</span></div>' + DTP.mo.map(row).join('') + '</div>' +
      li([['Blue Band', 'The range we predicted for one plan.'], ['White Line', 'The ROI we predicted.'], ['Big Dot', 'What the average plan really made. Green is a profit. Yellow is a loss inside the range. Red is a loss below it.'], ['Small Dot', 'The market that month: green, amber or red.']]) + '<p>Tap a month to see its slabs, and why each one passed.</p>') +
    part('Your Show Settings', 'History always uses what is on your Show tab now. Change a setting there, and every month is worked out again.') +
    dtSec('dt-o', 'Your Ask Is Under', 'On History', '<p>The one setting you can switch on History itself, to compare. Show and your offers stay as they are.</p>' + li([['CL Value', 'What you ask under at a show. It can sit far under CL Price, and that gap is your profit.'], ['Avg of 5', 'What a vendor may count instead. It sits closer to CL Price, so there is less to gain.'], ['Median of 5', 'The middle one of those 5 sales.'], ['CL Price', 'How the app first worked. There is no gap, so only the kind can make you money.']]) +
      ex('Example: Min ROI 10%, 2-Month Hold') + '<div class="dt4 mps">' + ['', 'Avg ROI', 'Months', 'Chance'].map(h => '<b>' + h + '</b>').join('') + DTP.ask.map((r, i) => { const on = i ? '' : ' on'; return '<span class="k' + on + '">' + r[0] + '</span><span class="' + on + '">' + dtCol(r[1]) + '</span><span class="' + on + '">' + r[2] + ' of ' + r[3] + '</span><span class="' + on + '">' + r[4] + '%</span>'; }).join('') + '</div>' +
      '<p>Under CL Price, only 19 months had a slab that cleared 10%. In the other 7 there was nothing to buy.</p><p>With Adjust Sales by Index on, the average made +14.4% and the median +15.2%.</p><p>The price we expect follows this pick too.</p><p class="dtnote">$20,000, 10 slabs, 10% ask. Kinds: Passes, Busy and both Classic / Mid Era. January 2022 to November 2026, measured December 29.</p>') +
    dtSec('dt-o', 'Change One Setting', 'Interactive', '<div class="mpc" role="group" aria-label="Setting">' + Object.keys(DTP.set).map(k => '<button data-a="mpset" data-v="' + k + '">' + DTP.set[k][0] + '</button>').join('') + '</div><div class="dtout" id="mp-set">' + dtSetHtml() + '</div>' +
      '<p class="dtnote">What really happened, with only that setting changed. Months is Months Profited, and Chance is Chance the Plan Profits. The highlighted row is the start: ' + DTP.base + '. January 2022 to November 2026, measured December 29. Your screen will differ.</p>') +
    dtSec('dt-n', 'What Does Not Change It', '', li([['Buy First', 'The test buys slabs in a random order, not yours.'], ['eBay Shipping', 'It comes off your offer to the vendor, so ROI stays the same.'], ['eBay Check', 'Past months have no vendor listings to check.']])) +
    dtSec('dt-n', 'How Much to Trust It', '', li([['Best Case', 'The app’s rules were built on these same months. Expect somewhat worse.'], ['Few Tests', 'Months overlap. With a 6-month hold, 23 months are more like 4 separate tests.'], ['Good Times', 'Since 2024, prices have mostly gone up.'], ['Big Plans', 'With $20,000, each test plan holds about 100 slabs. If you buy 20, luck plays a bigger part.'], ['Vendors', 'It assumes they sell at your ask. Many will not.'], ['CL Value', 'We only have it since October 2026. For older months, the last sale of the month stands in.'], ['Past Lights', 'A past Spike Check is worked out from the sales we hold today, as of the 15th of that month.']]) +
      '<p>So 100% does not mean you cannot lose. Use it to compare settings, not as a promise.</p>') +
    dtSec('dt-n', 'Records', 'Same Tab', '<p>Records, at the top of History, is something else: your own shows, not a test.</p>' + li([['Predicted', 'The ROI the app gave when you recorded the show.'], ['So Far', 'The ROI if you sold today.'], ['Net', 'The same, in dollars.']]));
}
/* 7. LIKELIHOOD TO SELL (g75, 2026-12-25). Brett: "add page with why we chose min sales last month as 3. And why we chose 48 sales min
   for past year. And discuss the will it sell section of the pokemon listing. Please call the new page Likelihood To Sell".
   WHERE IT COMES FROM: DTL = card-data research E185 (notes/25), measured for this page with the very function that makes the box's
   table (graded_forecast._wk_line): every month from January 2022 in which a card at one grade had a CL price of $50-5,000, its sales
   that month and in the 12 months to it, and the days until the next sales at that price or more (416,665 cases, read 2026-12-24).
   DTL.yr: 3 sales that month, by the year's sales. DTL.y3: 3+ that month and each yearly minimum. DTL.m48: 48+ a year and each monthly
   minimum; keep = the share of the cases left. DTL.ask: 3+ and 48+, a buyer at that price against the CL price. DTL.box and the queue =
   cell 5|3 of the box's own table that day (it has no $5,000 end). Live: Your Slabs Now, and Try It Yourself (the phone's table, wkCell).
   IF THE DEFAULTS (3, 48), wkTag's LIMITS OR THE BOX'S ROWS CHANGE, CHANGE THE PAGE TOO. */
const DTL = {yr: [['0–11', '12–23', '24–47', '48–95', '96+'], [39, 56, 70, 80, 86], [13, 20, 29, 39, 46]],
  y3: [['Buyer in a Week', '54%', '66%', '81%'], ['Buyer in a Month', '87%', '93%', '98%'], ['Typical Wait', '6 Days', '4 Days', '3 Days'], ['Slabs Left', '73%', '46%', '24%']],
  m48: [['Buyer in a Week', '66%', '82%', '92%'], ['Buyer in a Month', '93%', '98%', '99%'], ['Typical Wait', '4 Days', '3 Days', '2 Days'], ['Slabs Left', '100%', '52%', '25%']],
  ask: [['10% Under', '76%', '97%'], ['CL Price', '66%', '93%'], ['10% Over', '49%', '83%'], ['20% Over', '33%', '69%']],
  box: {n: 17951, w: [51, 20, 7, 3], m: [90, 75, 59, 44], d: [7, 16, 26, 34]}};
const DTLS = {m: 6, y: 48, k: 0};                          // Try It Yourself: sales last month, last year, cheaper copies
function dtSellNow() {                                     // [every priced slab ($50-5,000, one line once), the ones over your yearly minimum, and over the monthly one too]
  if (!D || !D.rows || !D.rows.length) return null;
  const s = S.settings, m = Math.max(0, +s.minSales || 0), y = Math.max(0, +s.minSales12 || 0), seen = new Set(), n = [0, 0, 0];
  for (const r of D.rows) {
    const c = D.cards[String(r[0])]; if (!c || c[8] !== 'read' || r[2] == null || r[2] < KBAND[0] || r[2] > KBAND[1]) continue;
    const lk = (c[5] ? String(c[5]).replace(/^(matched|psa)-/, 'psa-') : 'pc-' + r[0]) + '|' + r[1]; if (seen.has(lk)) continue; seen.add(lk);
    n[0]++; if ((r[5] || 0) >= y) { n[1]++; if ((r[7] || 0) >= m) n[2]++; }
  }
  return n[0] ? {n, m, y} : null;
}
const dtSellBox = (w, m, rows) => { const tag = wkTag(w), tile = (k, v) => '<div class="kpi"><div class="label one">' + k + '</div><div class="v">' + pctS(v) + '</div><div class="wbar"><i style="width:' + Math.round(v * 100) + '%"></i></div></div>';   // the box as sellCard draws it (w, m: 0..1)
  return '<div class="spread"><span class="label">Will It Sell?</span><span class="tag ' + tag[1] + '">' + tag[0] + '</span></div><div class="kpis two">' + tile('Buyer Within a Week', w) + tile('Buyer Within a Month', m) + '</div><div>' +
    rows.map(r => '<div class="kv one"><span class="k">' + r[0] + '</span><span class="v">' + r[1] + (r[2] ? ' <span class="small muted">· ' + r[2] + '</span>' : '') + '</span></div>').join('') + '</div>'; };
function dtSellTry() {                                     // Try It Yourself: what the box would say, from the phone's own table
  const c = wkCell(D && D.fc, DTLS.m, DTLS.y), k = DTLS.k; if (!(D && D.fc && D.fc.wk)) return '<p class="dtnote">Unlock the app on Show to try this.</p>';
  if (!c || c[1] !== stBucket(DTLS.y, D.fc.wk.yr || WK_YR)) return '<p>Almost no slab sold like that, so there are too few past cases.</p>';
  const q = c[0], after = D.fc.wk.after || 60, d = q[3][k];
  return dtSellBox(q[1][k] / 1000, q[2][k] / 1000, [['Typical Wait', d > after ? 'Over ' + after + ' Days' : 'About ' + d + ' Day' + (d === 1 ? '' : 's') + (k === 3 ? ' or More' : '')], ['Based On', q[0].toLocaleString('en-US') + ' Similar Cases']]);
}
function dtSellOn() { document.querySelectorAll('[data-a="lkset"]').forEach(q => { const on = DTLS[q.dataset.k] === +q.dataset.v; q.classList.toggle('on', on); q.setAttribute('aria-pressed', on); }); }
function dtSellTap(ds) { DTLS[ds.k] = +ds.v; const el = $('lk-out'); if (el) el.innerHTML = dtSellTry(); dtSellOn(); }
function dtSell() {
  const L = DTL, B = L.box, step = (i, t) => '<div class="dtstep"><span>' + i + '</span><p>' + t + '</p></div>', ex = t => '<span class="label dtex">' + t + '</span>', part = (t, p) => '<div class="dtpart"><h2>' + t + '</h2><p>' + p + '</p></div>';
  const li = rows => '<div class="dtli">' + rows.map(r => '<b>' + r[0] + '</b><p>' + r[1] + '</p>').join('') + '</div>', nf = v => v.toLocaleString('en-US'), pc = v => '<span>' + v + '%</span>', nm = v => '<span>' + v + '</span>';
  const tab = (cls, on, head, rows) => '<div class="dt4 mps ' + cls + '">' + head.map((h, i) => '<b' + (i === on ? ' class="on"' : '') + '>' + h + '</b>').join('') + rows.map(r => r.map((c, i) => '<span class="' + (i ? '' : 'k') + (i === on ? 'on' : '') + '">' + c + '</span>').join('')).join('') + '</div>';
  const seg = (k, name, opts, cls) => '<div class="dtknob"><div class="spread"><span>' + name + '</span></div><div class="' + (cls || 'seg') + '" role="group" aria-label="' + name + '">' + opts.map(q => '<button data-a="lkset" data-k="' + k + '" data-v="' + q[0] + '">' + q[1] + '</button>').join('') + '</div></div>';
  const now = dtSellNow(), bar = (k, v, t) => '<span class="k">' + k + '</span><div class="dtbar"><i style="width:calc((100% - 58px) * ' + (v / t).toFixed(3) + ')"></i><em>' + nf(v) + '</em></div>';
  return '<p class="dtlead">A slab sells fast when many people buy that card, and when few copies are cheaper than yours. The two minimums on Show check the first part. Will It Sell?, on every slab’s page, checks both.</p>' +
    dtSec('dt-l', 'The Two Minimums', 'On Show', li([['3 Last Month', 'Does it sell right now?'], ['48 Last Year', 'Does it sell all year? 48 is about 4 a month.']]) +
      '<p>A slab has to pass both to be a buy. <b>48 does most of the work.</b> 3 is a light check on top.</p>') +
    dtSec('dt-l', 'Why 48 Last Year', '', '<p>All of these slabs had 3 sales last month. Only their past year was different.</p>' +
      dtCols(L.yr[0], L.yr[1], 'Found a Buyer Within a Month', 'Sales Last Year', [['Found a Buyer Within a Week', L.yr[2], pc]]) +
      '<p>So one good month is not enough. The more a slab sold over the year, the sooner the next buyer came.</p><p class="dtnote">A buyer means someone who paid the CL Price or more.</p>' +
      ex('Why Not 24 or 96?') + tab('', 2, ['Minimum', '24', '48', '96'], L.y3) +
      '<p><b>24 is too low.</b> It lets in slabs that sell 24 to 47 times a year. 1 in 4 of those had no buyer after a month.</p>' +
      '<p><b>96 is too strict.</b> It drops half the slabs that 48 keeps, and 48 already finds a buyer within a month 93% of the time.</p>' +
      '<p><b>It also makes the CL Price safer.</b> With 12 to 23 sales a year, the CL Price was typically 15% off from what sold next. With 48 to 95, it was 11% off.</p>' +
      '<p class="dtnote">Slabs Left is out of all slabs with 3 or more sales last month. Measured on 416,665 past cases since 2022, for slabs of $50 to $5,000.</p>') +
    dtSec('dt-l', 'Why 3 Last Month', '', step(1, '<b>The CL Price needs 3 sales.</b> It looks for them in the last 30 days. If there are fewer, it goes back 60 or 90 days, and the price can be old.') + step(2, '<b>It shows people still buy the card.</b> The 48 sales could all be from months ago.') +
      '<p>With 48 already on, 3 only drops 1 slab in 20. So it costs you almost nothing.</p>' + ex('What If You Raise It?') + tab('', 1, ['Minimum', '3', '10', '20'], L.m48) +
      '<p><b>Need to sell within a week?</b> Use 10. The chance goes from 66% to 82%, but you lose about half the slabs.</p><p class="dtnote">All of these also had 48 or more sales last year. Slabs Left is out of the slabs that pass 3 and 48.</p>') +
    dtSec('dt-l', 'Your Slabs Now', 'Live', !now ? '<p class="dtnote">Unlock the app on Show to count your slabs.</p>' : '<div class="dtbars dtm lk">' + bar('$50 to $5,000', now.n[0], now.n[0]) + bar(now.y ? nf(now.y) + '+ Last Year' : 'No Yearly Min', now.n[1], now.n[0]) + bar(now.m ? 'Also ' + nf(now.m) + '+ Last Month' : 'No Monthly Min', now.n[2], now.n[0]) + '</div>' +
      '<p>With your minimums on Show, <b>' + nf(now.n[2]) + ' of ' + nf(now.n[0]) + '</b> slabs are left. Kinds and Min ROI then pick your buys from those.</p><p class="dtnote">Each card counts once for each grade.</p>') +
    part('Will It Sell?', 'The box on every slab’s page. The minimums are the same for every slab. This box is about the one in your hand.') +
    dtSec('dt-l', 'The Box, Line by Line', 'Example', '<p>A $300 slab with 7 sales last month and 60 last year:</p><div class="dtout lkbox">' + dtSellBox(B.w[0] / 100, B.m[0] / 100, [['Typical Wait', 'About ' + B.d[0] + ' Days'], ['Selling Price Used', '$300', 'CL Price'], ['Cheaper Copies on eBay', '0', 'You’re Next'], ['Copies Priced Just Above', '2'], ['Based On', nf(B.n) + ' Similar Cases']]) + '</div>' +
      li([['The Tag', 'Quick is a 70% chance or more within a week. Fair is 40% to 69%. Slow is under 40%.'], ['Week, Month', 'How often slabs like this one found a buyer in 7 days, and in 30.'], ['Typical Wait', 'Half sold sooner than this, half later.'], ['Price Used', 'What the buyer has to pay. Usually the CL Price.'], ['Cheaper', 'Copies at or under that price. They likely sell before yours.'], ['Just Above', 'Copies up to 30% dearer. They likely sell after yours.'], ['Based On', 'How many past cases the numbers come from.']]) +
      '<p><b>A slab can pass both minimums and still be Slow.</b> With exactly 3 sales last month, only ' + L.yr[2][3] + '% found a buyer in a week, and ' + L.yr[1][3] + '% in a month.</p>') +
    dtSec('dt-l', 'How It Is Worked Out', 'Same Example', step(1, 'Take the slab’s sales: 7 last month, 60 last year.') + step(2, 'Go back to 2022. Find every time a slab sold about that often: 6 to 9 in the month, 48 to 95 in the year. That gives ' + nf(B.n) + ' cases.') + step(3, 'In each case, see how many days passed until someone paid the CL Price or more.') + step(4, 'In ' + B.w[0] + '% it took a week or less. In ' + B.m[0] + '% it took a month or less.')) +
    dtSec('dt-l', 'Cheaper Copies Go First', 'Same Example', '<p>With 1 cheaper copy on eBay, that one likely sells first. So yours waits for the 2nd buyer.</p>' + dtCols(['0', '1', '2', '3+'], B.m, 'Buyer Within a Month', 'Cheaper Copies on eBay', [['Buyer Within a Week', B.w, pc], ['Typical Wait in Days', B.d, nm]]) +
      '<p><b>When you list, look at the cheapest copy.</b> If it is only a little under yours, go just below it, and you are next in line.</p>') +
    dtSec('dt-l', 'Try It Yourself', 'Interactive', seg('m', 'Sales Last Month', [[1, '1–2'], [3, '3'], [5, '5'], [6, '6–9'], [10, '10–19'], [20, '20–49']], 'mpc') + seg('y', 'Sales Last Year', [[12, '12–23'], [24, '24–47'], [48, '48–95'], [96, '96+']]) + seg('k', 'Cheaper Copies on eBay', [[0, '0'], [1, '1'], [2, '2'], [3, '3+']]) + '<div class="dtout lkbox" id="lk-out">' + dtSellTry() + '</div>') +
    dtSec('dt-l', 'Your Price Matters Too', '3 and 48', '<div class="dtt c3 lkp"><b>You List At</b><b class="r">In a Week</b><b class="r">In a Month</b>' + L.ask.map(r => '<span class="k">' + r[0] + '</span><span class="r">' + r[1] + '</span><span class="r">' + r[2] + '</span>').join('') + '</div>' +
      '<p>Asking 10% more drops a sale within a week from 66% to 49%.</p><p>An auction ends on a set day, but auctions sold for about 9% less than fixed prices.</p>') +
    dtSec('dt-g', 'What to Do', '', step(1, '<b>Keep 48.</b> It is the one that matters most.') + step(2, '<b>Keep 3.</b> Or use 10 if you need to sell within a week.') + step(3, '<b>Check Will It Sell? before you buy.</b> A Slow slab can take a month or more.') + step(4, '<b>List at the CL Price,</b> or just under the cheapest copy.')) +
    dtSec('dt-n', 'Good to Know', '', li([['Best Case', 'It counts a buyer for any copy of the card. That buyer may not pick yours.'], ['eBay Count', 'The app only sees about 4 in 10 eBay listings, and no auctions. It does not track slabs under $100.'], ['Not Profit', 'They help you sell, not earn more. Past plans made 17.8% with the minimums and 19.1% without, if every slab sold.'], ['Weak Markets', 'They worked when prices fell too. In 2022 and 2023, 91% of the slabs that passed found a buyer within a month.'], ['Last Month', 'The last full calendar month, not the last 30 days.']]));
}
/* 8. INVESTING (g81, 2026-12-25). Brett: "I can select how much I choose to invest, and then how many cycles of purchases, holds, and
   then sells ... this will all reference the Shows tab parameters ... it would assume reinvesting ... 2 months goes into 2 years,
   a total of 12 times ... the option to select loan instead of my own capital ... a payment on that loan every month ... interest rate
   to be accounted for ... add additional loans ... choose to invest my own capital, maybe i start with 20,000 then on the fourth
   month i decide to add another 5,000 ... whether or not all profit is reinvested ... Do whatever you think is best". He will describe
   a second option later: its switch goes on top of the page.
   THE PLAN (ivPlan, kept on the phone as ssc-invest): T months, what happens to the profit, and the money put in, each piece his own or a
   loan. THE ROI OF A CYCLE (ivRoi) is Show's own Predicted Net Profit for slabs still to find (slabsStats' G and goNet), so the two agree.
   A CYCLE (ivRun): all the cash buys slabs, they sell Show's hold later for x (1 + ROI), and the next buy is that same month. Loan payments
   are due every month from the month after the loan; the ones due before the next sale are kept back at the buy. Money added between two
   buys waits for the next. A buy only when it sells by the end. Net profit = what is left after paying the loans off, less his own money. */
const IV_STORE = 'ssc-invest', IV_LIM = {a: [0, 10000000, 0, 1000], m: [0, 119, 0, 1], r: [0, 60, 2, 1], n: [1, 480, 0, 12], T: [1, 120, 0, 1], q: [0, 100, 0, 10]};   // [from, to, decimals, a tap on − or +]: amount, month added, interest % a year, the loan's months, the plan's months, % of the profit reinvested
const IV = {p: null, all: false, run: null};
const ivCl = (f, v) => { const L = IV_LIM[f], k = Math.pow(10, L[2]); return Math.max(L[0], Math.min(L[1], Math.round(v * k) / k)); };
function ivPlan() {
  if (IV.p) return IV.p;
  const o = LS.get(IV_STORE, null) || {}, num = (f, v, d) => v != null && v !== '' && isFinite(+v) ? ivCl(f, +v) : d;
  const src = (Array.isArray(o.src) ? o.src : []).filter(x => x && typeof x === 'object').slice(0, 12).map(x => ({k: x.k === 'loan' ? 'loan' : 'own', a: num('a', x.a, 0), m: num('m', x.m, 0), r: num('r', x.r, 15), n: num('n', x.n, 60)}));
  return IV.p = {T: num('T', o.T, 24), yr: o.yr === 0 ? 0 : 1, pf: ['part', 'none'].includes(o.pf) ? o.pf : 'all', q: num('q', o.q, 50), src: src.length ? src : [{k: 'own', a: ivCl('a', numSet('capital')) || 20000, m: 0, r: 15, n: 60}]};
}
const ivSave = () => LS.set(IV_STORE, IV.p);
const ivName = i => { const S0 = ivPlan().src, k = S0[i].k, of = S0.filter(x => x.k === k); return (k === 'loan' ? 'Loan' : 'My Money') + (of.length > 1 ? ' ' + (of.indexOf(S0[i]) + 1) : ''); };
const ivPay = (a, r, n) => { const i = r / 1200; return i > 0 ? a * i / (1 - Math.pow(1 + i, -n)) : a / n; };   // a loan's monthly payment
const ivRoiS = v => (v >= 0 ? '+' : '−') + (Math.abs(v) * 100).toFixed(1) + '%';
function ivC(v) { const a = Math.abs(v), s = a < 99999.5 ? Math.round(a).toLocaleString('en-US') : a < 999500 ? Math.round(a / 1e3) + 'K' : a < 9.995e8 ? (a / 1e6).toFixed(a < 9.995e6 ? 2 : a < 9.995e7 ? 1 : 0) + 'M' : a < 9.995e11 ? (a / 1e9).toFixed(1) + 'B' : 'Trillions'; return (v < -0.5 ? '−' : '') + (s === 'Trillions' ? s : '$' + s); }   // short, for tables and the chart
const ivF = v => Math.abs(v) < 9999999.5 ? (v < -0.5 ? '−' : '') + '$' + Math.round(Math.abs(v)).toLocaleString('en-US') : ivC(v), ivSg = (v, f) => (v > 0.5 ? '+' : '') + (f || ivF)(v), ivTone = v => v > 0.5 ? 'up' : v < -0.5 ? 'dn' : '';
const ivMo = n => n + (n === 1 ? ' Month' : ' Months'), ivLong = T => T % 12 ? ivMo(T) : T / 12 + (T === 12 ? ' Year' : ' Years');
function ivTxt(f, v) {
  if (f === 'T') { const y = +(v / 12).toFixed(2); return ivPlan().yr ? y + (y === 1 ? ' Year' : ' Years') : ivMo(v); }
  return f === 'a' ? '$' + v.toLocaleString('en-US') : f === 'm' ? (v ? 'Month ' + v : 'At Start') : f === 'n' ? ivMo(v) : f === 'r' ? v + '% a Year' : v + '%';
}
function ivRoi() {                                         // what Show predicts for a typical slab of your kinds: one cycle's ROI - or why there is none
  if (dataWait()) return {why: 'Loading the Card Data…'};
  const s = S.settings, fc = D && D.fc, h = +s.hold || 0, ask = (+s.under || 0) / 100, st0 = fc ? kindStats() : null, st = st0 ? kindStats(true) : null;   // st: without the spike-flagged slabs, as Show's estimate (g94)
  if (!st) return {why: 'Unlock the App on Show to Use Its Predicted ROI'};
  if (!(h > 0)) return {why: 'Set a Hold of 1 Month or More on Show'};
  const v2 = kRule2(), all = st.kinds.filter(k => k.on && k.t), on = v2 ? all.filter(k => k.pass > 0) : all;
  if (!all.length) return {why: 'No Kind Is On. Tick One on Show.'};
  if (!on.length || !(ask < 1)) return {why: 'No Slab of Your Kinds Clears Your Min ROI'};
  let W = on.map(k => v2 ? k.pass : k.sold), w = W.reduce((a, b) => a + b, 0); if (!(w > 0)) { W = on.map(() => 1); w = on.length; }
  const roi = on.reduce((a, k, i) => a + W[i] / w * (v2 ? k.rho : 1) * (1 + midOf(fc, k.t)), 0) * (1 - FEE) / (1 - ask) - 1;
  return {h, roi, nOn: st0.nOn, n: st0.n, sold: st0.picked, red: marketDown(), each: numSet('capital') / slabsN()};
}
function ivRun(p, h, roi, o) {                             // the plan, month by month. o: {gap: more months between a sale and the next buy, skip: every other cycle sits out}
  o = o || {}; const T = p.T, q = p.pf === 'all' ? 1 : p.pf === 'none' ? 0 : p.q / 100, src = p.src.map((x, i) => Object.assign({i}, x)).filter(x => x.a > 0 && x.m < T);
  const L = src.filter(x => x.k === 'loan').map(x => Object.assign(x, {pay: ivPay(x.a, x.r, x.n), bal: x.a})), s0 = src.length ? Math.min(...src.map(x => x.m)) : 0, step = h + (o.gap || 0);
  const R = {cash: 0, own: 0, got: 0, taken: 0, paid: 0, int: 0, short: 0, shortAt: null, cyc: [], pts: [], adds: [], s0}, due = (t, u) => L.reduce((a, x) => a + (x.m <= t && u > x.m && u <= x.m + x.n ? x.pay : 0), 0);   // the loans in hand at month t: what they ask for in month u
  let c = null, since = 0, k = 0;
  for (let t = 0; t <= T; t++) {
    let sold = null;
    if (c && t === c.t1) { sold = c; c.profit = c.inv * roi; R.cash += c.inv + c.profit; c = null; }
    let pay = 0; for (const x of L) if (t > x.m && t <= x.m + x.n) { const i = x.bal * x.r / 1200; x.bal = Math.max(0, x.bal + i - x.pay); R.int += i; pay += x.pay; }
    R.paid += pay; since += pay; R.cash -= pay;
    if (sold) { sold.paid = since; sold.took = Math.max(0, Math.min(R.cash, (1 - q) * (sold.profit - since))); R.cash -= sold.took; R.taken += sold.took; since = 0; sold.end = Math.max(0, R.cash); }   // the loans' payments come out of the profit first
    for (const x of src) if (x.m === t) { R.cash += x.a; R[x.k === 'loan' ? 'got' : 'own'] += x.a; R.adds.push({t, i: x.i, a: x.a, k: x.k}); }
    if (R.cash < -0.005) { R.short -= R.cash; if (R.shortAt == null) R.shortAt = t; } R.cash = Math.max(0, R.cash);   // a payment nothing is left for: it comes out of his own pocket
    const turn = t >= s0 && (t - s0) % step === 0;
    if (turn && t + h <= T && !(o.skip && k++ % 2)) { let keep = 0; for (let u = t + 1; u < t + h; u++) keep += due(t, u); const inv = R.cash - keep; if (inv > 0.005) { c = {t0: t, t1: t + h, inv, keep}; R.cash = keep; R.cyc.push(c); } }
    const owed = L.reduce((a, x) => a + (x.m <= t ? x.bal : 0), 0);
    if (src.length && t >= s0 && (turn || t === T)) R.pts.push({t, v: R.cash + (c ? c.inv : 0) + R.taken - owed, own: R.own + R.short});
    R.owed = owed;
  }
  R.end = R.cash + R.taken - R.owed; R.net = R.end - R.own - R.short;
  return R;
}
function ivEven(p, h) { let lo = -0.9, hi = 1; if (ivRun(p, h, hi).net < 0) return null; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (ivRun(p, h, m).net < 0) lo = m; else hi = m; } return hi; }   // the ROI a cycle at which the plan neither makes nor loses
const ivBox = (id, f, v, name) => '<span class="minis ivm"><button class="minibtn" data-a="ivstep" data-id="' + id + '" data-d="-1" aria-label="' + name + ': less">−</button><input class="input minin" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="' + esc(ivTxt(f, v)) + '" data-iv="' + id + '" aria-label="' + name + '"><button class="minibtn" data-a="ivstep" data-id="' + id + '" data-d="1" aria-label="' + name + ': more">+</button></span>';
const ivSeg = (k, L, on, id) => '<div class="seg" role="group">' + L.map(q => '<button class="' + (on === q[0] ? 'on' : '') + '" aria-pressed="' + (on === q[0]) + '" data-a="ivseg" data-k="' + k + '" data-v="' + q[0] + '"' + (id == null ? '' : ' data-id="' + id + '"') + '>' + q[1] + '</button>').join('') + '</div>';
function ivPlanHtml() {
  const p = ivPlan(), row = (t, b) => '<div class="ivrow"><span>' + t + '</span>' + b + '</div>';
  return '<div class="stack ivg"><span class="label">How Long</span>' + ivSeg('yr', [['0', 'Months'], ['1', 'Years']], String(p.yr)) + row('Invest for', ivBox('T', 'T', p.T, 'Invest for')) + '</div>' +
    '<div class="stack ivg"><span class="label">Profit From Each Sale</span>' + ivSeg('pf', [['all', 'Reinvest All'], ['part', 'Part'], ['none', 'Take It Out']], p.pf) + (p.pf === 'part' ? row('Reinvest', ivBox('q', 'q', p.q, 'Reinvest')) : '') + '</div>' +
    '<div class="stack ivg"><span class="label">Money You Put In</span>' + p.src.map((x, i) => '<div class="ivsrc"><div class="ivh">' + ivSeg('k', [['own', 'My Money'], ['loan', 'Loan']], x.k, i) + (p.src.length > 1 ? '<button class="rmx" data-a="ivdel" data-id="' + i + '" aria-label="Remove ' + ivName(i) + '">' + ICON.minus + '</button>' : '') + '</div>' +
      row('Amount', ivBox('a:' + i, 'a', x.a, 'Amount')) + row('Added', ivBox('m:' + i, 'm', x.m, 'Added')) + (x.k === 'loan' ? row('Interest', ivBox('r:' + i, 'r', x.r, 'Interest')) + row('Term', ivBox('n:' + i, 'n', x.n, 'Term')) : '') + '<div class="ivn" id="iv-n-' + i + '"></div></div>').join('') +
    (p.src.length < 12 ? '<div class="ivadd"><button class="btn sm" data-a="ivadd" data-v="own">+ My Money</button><button class="btn sm" data-a="ivadd" data-v="loan">+ Loan</button></div>' : '') + '</div>';
}
function ivNotes(r, R) {                                   // under each piece of money: a loan's payment, and when it cannot be put to work at once
  ivPlan().src.forEach((x, i) => { const el = $('iv-n-' + i); if (!el) return; const pay = ivPay(x.a, x.r, x.n), out = [];
    if (x.k === 'loan' && x.a > 0) out.push('<span>' + dtUsd(pay) + ' a Month</span><span>Interest in All ' + ivF(pay * x.n - x.a) + '</span>');
    let w = ''; if (x.m >= ivPlan().T) w = 'Added After the Plan Ends: Not Counted'; else if (R && x.a > 0) { const b = R.cyc.find(c => c.t0 >= x.m); w = !b ? 'Too Late to Buy Again Before the End' : b.t0 > x.m ? 'Waits for the Next Buy in Month ' + b.t0 : ''; }
    el.innerHTML = out.map(t => '<div class="spread">' + t + '</div>').join('') + (w ? '<div class="ivw">' + w + '</div>' : ''); });
}
function ivChart(R, p) {
  const P = R.pts, W = 340, top = 14, bot = 158, x0 = P[0].t, x1 = P[P.length - 1].t || 1, hasOwn = P.some(q => q.own > 0), vs = P.map(q => q.v).concat(hasOwn ? P.map(q => q.own) : [], [0]), hi0 = Math.max(...vs), lo0 = Math.min(...vs);
  const raw = Math.max(1, hi0 - lo0) / 3, mag = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 2.5, 5, 10].find(m => m * mag >= raw - 1e-9) * mag, lo = Math.floor(lo0 / st + 1e-9) * st, hi = Math.max(lo + st, Math.ceil(hi0 / st - 1e-9) * st);
  const X = t => 50 + (t - x0) / Math.max(1, x1 - x0) * 278, Y = v => bot - (v - lo) / (hi - lo) * (bot - top), n1 = v => v.toFixed(1), g = []; for (let v = lo; v <= hi + st / 2; v += st) g.push(v);
  let own = 'M' + n1(X(P[0].t)) + ' ' + n1(Y(P[0].own)); for (let i = 1; i < P.length; i++) own += 'H' + n1(X(P[i].t)) + (P[i].own !== P[i - 1].own ? 'V' + n1(Y(P[i].own)) : '');
  const line = P.map((q, i) => (i ? 'L' : 'M') + n1(X(q.t)) + ' ' + n1(Y(q.v))).join(''), e = P[P.length - 1], tick = [x0, Math.round((x0 + x1) / 2), x1].filter((t, i, a) => a.indexOf(t) === i);
  IV.ch = {P, X, Y, x0, x1};
  return (hasOwn ? '<div class="dtleg l2 ivl"><span><i class="a"></i>What You Would Have</span><span><i class="n"></i>Your Money In</span></div>' : '') +
    '<div class="ivread" id="iv-read">' + ivRead(e) + '</div><svg class="dtpic ivch" id="iv-ch" viewBox="0 0 ' + W + ' 182" role="img" aria-label="What you would have after each cycle, from ' + ivF(P[0].v) + ' to ' + ivF(e.v) + '">' +
    g.map(v => '<line x1="50" x2="332" y1="' + n1(Y(v)) + '" y2="' + n1(Y(v)) + '" class="' + (Math.abs(v) < 1e-6 ? 'gz' : 'gr') + '"/><text x="44" y="' + n1(Y(v) + 4) + '" text-anchor="end">' + (Math.abs(v) < 1e-6 ? '$0' : ivC(v).replace(/(\d),000$/, '$1K')) + '</text>').join('') +
    tick.map((t, i) => '<text x="' + n1(X(t)) + '" y="177" text-anchor="' + (i === 0 ? 'start' : i === tick.length - 1 ? 'end' : 'middle') + '">' + (t ? 'Month ' + t : 'Start') + '</text>').join('') +
    (hasOwn ? '<path d="' + own + '" class="own"/>' : '') + '<path d="' + line + '" class="val"/><line id="iv-x" x1="' + n1(X(e.t)) + '" x2="' + n1(X(e.t)) + '" y1="' + top + '" y2="' + bot + '" class="cur"/><circle id="iv-o" cx="' + n1(X(e.t)) + '" cy="' + n1(Y(e.v)) + '" r="5"/></svg>';
}
const ivRead = q => '<span>' + (q.t ? 'Month ' + q.t : 'Start') + '</span><b>' + ivF(q.v) + '</b>';
function ivPoint(e) {                                      // a finger on the chart: the nearest cycle's figure
  const s = $('iv-ch'), C = IV.ch; if (!s || !C) return; const r = s.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 340; let b = C.P[0]; for (const q of C.P) if (Math.abs(C.X(q.t) - x) < Math.abs(C.X(b.t) - x)) b = q;
  $('iv-read').innerHTML = ivRead(b); const l = $('iv-x'), o = $('iv-o'); l.setAttribute('x1', C.X(b.t)); l.setAttribute('x2', C.X(b.t)); o.setAttribute('cx', C.X(b.t)); o.setAttribute('cy', C.Y(b.v));
}
for (const t of ['pointerdown', 'pointermove']) document.addEventListener(t, e => { if (e.target && e.target.closest && e.target.closest('#iv-ch') && (t === 'pointerdown' || e.buttons || e.pointerType === 'mouse')) ivPoint(e); });
function ivCycles(R) {                                     // every cycle, with the money added between them
  const L = R.adds.some(a => a.k === 'loan'), took = R.taken > 0.5, all = R.cyc, n = IV.all || all.length <= 6 ? all.length : 6, cols = [['Months', c => c.t0 + ' to ' + c.t1], ['You Buy', c => ivC(c.inv)], ['Profit', c => '<i class="' + ivTone(c.profit) + '">' + ivSg(c.profit, ivC) + '</i>']];
  if (L) cols.push(['Loan Paid', c => c.paid > 0.5 ? ivC(-c.paid) : '-']); if (took) cols.push(['You Take', c => ivC(c.took)]); if (!L || !took) cols.push(['Cash After', c => ivC(c.end)]);
  let j = 0; const add = t => { let s = ''; while (j < R.adds.length && R.adds[j].t <= t) { const a = R.adds[j++]; s += '<span class="ad">' + (a.t ? 'Month ' + a.t : 'Start') + ' · ' + ivName(a.i) + ' +' + ivF(a.a) + '</span>'; } return s; };
  return '<div class="ivcyc n' + cols.length + '">' + cols.map((c, i) => '<b' + (i ? '' : ' class="f"') + '>' + c[0] + '</b>').join('') + all.slice(0, n).map(c => add(c.t0) + cols.map((q, i) => '<span' + (i ? '' : ' class="f"') + '>' + q[1](c) + '</span>').join('')).join('') + '</div>' + (all.length > 6 ? '<button class="btn sm" data-a="ivall">' + (IV.all ? 'Show Fewer' : 'Show All ' + all.length + ' Cycles') + '</button>' : '');
}
function ivOut() {
  const p = ivPlan(), r = ivRoi(), sec = (t, tag, b) => dtSec('dt-i', t, tag, b), li = rows => '<div class="dtli">' + rows.map(q => '<b>' + q[0] + '</b><p>' + q[1] + '</p>').join('') + '</div>', step = (i, t) => '<div class="dtstep"><span>' + i + '</span><p>' + t + '</p></div>', ex = t => '<span class="label dtex">' + t + '</span>';
  if (r.why) { IV.run = null; return sec('What You Would End With', '', '<div class="warnbox" id="iv-why">' + r.why + '</div>'); }
  const R = IV.run = ivRun(p, r.h, r.roi), n = R.cyc.length, loans = p.src.filter(x => x.k === 'loan' && x.a > 0 && x.m < p.T), after = 'After ' + ivLong(p.T);
  if (!R.pts.length) return sec('What You Would End With', after, '<div class="warnbox" id="iv-why">Type an Amount to Put In First</div>');
  if (!n) return sec('What You Would End With', after, '<div class="warnbox" id="iv-why">Too Short for One Cycle: Your Hold Is ' + ivMo(r.h) + '</div>');
  const last = R.cyc[n - 1], noLoan = loans.length && R.own > 0 ? ivRun(Object.assign({}, p, {src: p.src.filter(x => x.k !== 'loan')}), r.h, r.roi) : null, even = loans.length ? ivEven(p, r.h) : null, cnt = r.each > 0 ? Math.max(1, Math.round(last.inv / r.each)) : 0, nf = v => Math.round(v).toLocaleString('en-US');
  const cash = R.cash, parts = [['Cash After the Last Sale', ivF(cash)]]; if (R.taken > 0.5) parts.push(['Profit You Took Out', ivSg(R.taken)]); if (R.owed > 0.5) parts.push(['Still Owed on ' + (loans.length > 1 ? 'Loans' : 'the Loan'), ivF(-R.owed)]);
  const mine = R.own > 0 || R.short > 0.5, sum = (parts.length > 1 ? parts : []).concat(mine ? [['You Would Have', ivF(R.end), 't']] : [], R.own > 0 ? [['Your Own Money In', ivF(-R.own)]] : [], R.short > 0.5 ? [['More You Had to Add', ivF(-R.short)]] : [], [['Net Profit', ivSg(R.net), 't ' + ivTone(R.net)]]);
  const know = [['Cycles', n + ' of ' + ivMo(r.h)]]; if (loans.length) know.push(['Loan Payments by Then', ivF(R.paid)], ['Interest in Them', ivF(R.int)]); if (noLoan) know.push(['What the ' + (loans.length > 1 ? 'Loans Add' : 'Loan Adds'), '<span class="' + ivTone(R.net - noLoan.net) + '">' + ivSg(R.net - noLoan.net) + '</span>']);
  if (loans.length) know.push(['You Break Even at', even == null ? 'Over +100% a Cycle' : ivRoiS(even) + ' a Cycle']); if (cnt) know.push(['Slabs to Buy, Last Cycle', 'About ' + ivC(cnt).replace('$', '')], ['Like Them, Sold Last Month', nf(r.sold)]);
  const many = cnt > r.sold * r.h, V = [['As Predicted', R], ['Half the ROI', ivRun(p, r.h, r.roi / 2)], ['1 Month to Resell', ivRun(p, r.h, r.roi, {gap: 1})], ['Half the Cycles', ivRun(p, r.h, r.roi, {skip: true})], ['0% ROI', ivRun(p, r.h, 0)]], c1 = R.cyc[0], x = loans[0], q = p.pf === 'none' ? 'You take ' + (x ? 'the rest of the profit' : 'the profit') + ' out, and buy again with what you started with.' : p.pf === 'part' ? (x ? 'Of what is left, ' : 'Of the profit, ') + p.q + '% goes into the next buy and you take ' + (100 - p.q) + '% out.' : x ? 'Everything left goes into the next buy.' : 'All of it goes into the next buy.';
  const cashy = V.filter(v => v[1].short > 0.5), big = V.some(v => Math.max(Math.abs(v[1].net), Math.abs(v[1].end)) >= 999999.5) ? ivC : ivF;
  return sec('What You Would End With', after, '<div class="dtbig"><b class="' + ivTone(R.net) + '" id="iv-net">' + ivSg(R.net) + '</b><span class="' + (R.net >= 0 ? 'ok' : 'no') + '">Net Profit</span></div>' +
      (R.short > 0.5 ? '<div class="warnbox" id="iv-short">You run out of cash in month ' + R.shortAt + '. The loan payments would take ' + ivF(R.short) + ' more of your own money by the end.</div>' : '') +
      dtRec(sum) + ivChart(R, p) + ex('Good to Know') + dtRec(know) + (many ? '<p class="ivw">That is more slabs than are sold in ' + ivMo(r.h).toLowerCase() + '. You could not find that many.</p>' : cnt ? '<p class="dtnote">At ' + ivF(r.each) + ' a slab, from Capital and Slabs to Buy on Show. You have to find that many in one cycle.</p>' : '')) +
    sec('If It Goes Differently', '', (mine ? dtThree('ivt', ['', 'Net Profit', 'You Have'], V.map(v => [v[0], '<i class="' + ivTone(v[1].net) + '">' + ivSg(v[1].net, big) + '</i>', big(v[1].end)])) : dtRec(V.map(v => [v[0], '<b class="' + ivTone(v[1].net) + '">' + ivSg(v[1].net) + '</b>']))) +
      '<p><b>1 Month to Resell</b> adds a month to every cycle, to sell your slabs and buy again. That leaves ' + V[2][1].cyc.length + (V[2][1].cyc.length === 1 ? ' cycle' : ' cycles') + '.</p><p><b>Half the Cycles</b> means you skip every other one. ' + (S.settings.gate ? 'Show does not buy in a red market, and the market was red every month from January 2022 to April 2024.' : 'The market was red every month from January 2022 to April 2024.') + '</p>' +
      (loans.length ? '<p><b>Loan payments never pause.</b> They are due when slabs do not sell, and when the market is red.' + (cashy.length ? ' In ' + (cashy.length === 1 ? 'the row' : 'the rows') + ' ' + cashy.map(v => v[0]).join(', ').replace(/, ([^,]*)$/, ' and $1') + ', your cash runs out and you have to add your own.' : '') + '</p>' : '')) +
    sec('Cycle by Cycle', n + (n === 1 ? ' Cycle' : ' Cycles'), ivCycles(R)) +
    sec('How It Is Worked Out', 'Math', '<span class="label">Your First Cycle</span>' + [c1.keep > 0.5 ? 'You have ' + ivF(c1.inv + c1.keep) + '. The loan payments due before the sale, ' + ivF(c1.keep) + ', are kept back. You buy slabs for <b>' + ivF(c1.inv) + '</b>.' : 'You buy slabs for <b>' + ivF(c1.inv) + '</b>.',
        'You sell them ' + ivMo(r.h).toLowerCase() + ' later: ' + ivF(c1.inv) + ' × ' + (1 + r.roi).toFixed(4) + ' = <b>' + ivF(c1.inv + c1.profit) + '</b>. eBay’s fee and shipping are already out.'].concat(loans.length ? ['Loan payments come out of the profit first. ' + q] : [q], ['You do this ' + (n === 1 ? 'once' : n + ' times in all') + '. Money you add in between waits for the next buy.']).map((t, i) => step(i + 1, t)).join('') +
      (x ? ex('A Loan’s Monthly Payment') + '<div class="dtform sm"><span>Payment</span><span>=</span><span class="frac"><i>Loan × i</i><i>1 − (1 + i)<sup>−n</sup></i></span></div><p class="dtnote dtc">i is the interest for one month, the yearly rate ÷ 12. n is the number of months.</p><p>' + ivF(x.a) + ' at ' + x.r + '% over ' + x.n + ' months is <b>' + dtUsd(ivPay(x.a, x.r, x.n)) + '</b> a month. The first one is due a month after you get the loan.</p>' : '') +
      ex('What It Leaves Out') + li([['Luck', 'Every cycle earns the same ROI here. Real ones go up and down.'], ['Slabs', 'It assumes you always find enough to spend all your cash.'], ['Taxes', 'Income tax on your profit is not taken off.']].concat(loans.length ? [['Fees', 'Any fee for taking out a loan is not taken off.']] : [])));
}
function ivShowHtml() {                                    // what the page takes from Show
  const s = S.settings, r = ivRoi(), ask = (+s.under || 0).toFixed(1).replace(/\.0$/, '');
  return dtRec([['ROI Per Cycle', r.why ? '-' : '<b class="' + (r.roi >= 0 ? 'up' : 'dn') + '" id="iv-roi">' + ivRoiS(r.roi) + '</b>', ''], ['Hold', +s.hold ? ivMo(+s.hold) : 'None'], ['Ask', ask + '% Under ' + askOn()], ['Min ROI', setTxt('minRoi')]].concat(r.why ? [] : [['Kinds', r.nOn + ' of ' + r.n + ' On']])) +
    (r.red ? '<div class="warnbox">The Market Is Red Today. Show Would Not Buy Now.</div>' : '') + '<p class="dtnote">ROI Per Cycle is Show’s Predicted Net Profit for a typical slab of your kinds that clears your Min ROI.</p><button class="btn sm" data-a="ivshow">Change These on Show</button>';
}
function ivPaint() { const o = $('iv-out'); if (!o) return; o.innerHTML = ivOut(); ivNotes(null, IV.run); oneLine(); }
function ivSet(id, v) { const p = ivPlan(), k = id.split(':'), f = k[0], o = k[1] == null ? p : p.src[+k[1]]; if (!o) return; o[f] = ivCl(f, v); }
const ivGet = id => { const p = ivPlan(), k = id.split(':'), o = k[1] == null ? p : p.src[+k[1]]; return o ? o[k[0]] : 0; };
function ivTap(a, ds) {
  const p = ivPlan();
  if (a === 'ivshow') { detDrop(); render(); $('main').scrollTop = 0; return; }
  if (a === 'ivall') { IV.all = !IV.all; return ivPaint(); }
  if (a === 'ivstep') {
    const f = ds.id.split(':')[0], v = ivGet(ds.id), d = +ds.d; let st = IV_LIM[f][3]; if (f === 'T' && p.yr) st = 12;
    ivSet(ds.id, st > 1 && d < 0 && v <= st && f !== 'a' && f !== 'q' ? v : v + d * st); const el = document.querySelector('[data-iv="' + ds.id + '"]'); if (el) el.value = ivTxt(f, ivGet(ds.id));
  } else {
    if (a === 'ivseg') { if (ds.k === 'k') { p.src[+ds.id].k = ds.v === 'loan' ? 'loan' : 'own'; } else if (ds.k === 'yr') p.yr = +ds.v; else p.pf = ds.v; }
    else if (a === 'ivadd') { const l = p.src[p.src.length - 1]; p.src.push({k: ds.v, a: ds.v === 'loan' ? 20000 : 5000, m: ivCl('m', l ? l.m + Math.max(1, +S.settings.hold || 0) : 0), r: 15, n: 60}); }
    else if (a === 'ivdel') { p.src.splice(+ds.id, 1); if (!p.src.length) p.src.push({k: 'own', a: 20000, m: 0, r: 15, n: 60}); }
    else if (a === 'ivreset') { LS.del(IV_STORE); IV.p = null; IV.all = false; ivPlan(); }
    $('iv-plan').innerHTML = ivPlanHtml();
  }
  ivSave(); ivPaint();
}
document.addEventListener('input', e => { const id = e.target.dataset && e.target.dataset.iv; if (!id) return; let v = parseFloat(String(e.target.value).replace(/,/g, '').replace(/[^\d.]/g, '')); if (!isFinite(v)) return; if (id === 'T' && ivPlan().yr) v *= 12; ivSet(id, v); ivSave(); ivPaint(); });
document.addEventListener('change', e => { const id = e.target.dataset && e.target.dataset.iv; if (id) e.target.value = ivTxt(id.split(':')[0], ivGet(id)); });   // left the box: the number as kept; nothing else is redrawn, so the tap that left it is not lost
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.iv) { e.preventDefault(); e.target.blur(); } });
document.addEventListener('focusin', e => { const el = e.target; if (el && el.dataset && el.dataset.iv) setTimeout(() => { try { el.select(); el.setSelectionRange(0, el.value.length); } catch (x) {} }, 30); });
function dtInvest() {
  return '<p class="dtlead">See what your money could grow to if you keep buying, holding and selling at the ROI Show predicts.</p>' + dtSec('dt-n', 'From Your Show Tab', '', ivShowHtml()) +
    dtSec('dt-i', 'Your Plan', 'Interactive', '<div class="stack ivp" id="iv-plan">' + ivPlanHtml() + '</div><button class="btn sm ivre" data-a="ivreset">Start Over</button>') + '<div class="stack" id="iv-out">' + ivOut() + '</div>';
}

/* CARD LADDER COLLECTOR (g91, 2026-12-28). Brett: "In the details section of the app, please create a new page called Card Ladder
   Collector. In there, specify what range we're collecting, say how we're collecting on all of the different kinds, estimate how
   many pages we have to scan ... every page has all of the CGC and PSA recent sales for all grades of that particular card ...
   card ladder current parameters that we are using to collect, like the time that we collect and then how quickly we collect ...
   limit ... where we're going to put our links at, the file and the folder path". Its figures are D.clc = card-data
   data/cardladder/collector.json (tools/cl/cl_daily.py collector(), made with the daily list); the account limit's section and how
   the pages are read are written there too (LIMIT, HOW) and only shown here: THIS CODE IS PUBLIC, the data file is locked.
   Standing still: what one page holds (the 2,043 pages of 2026-12-28: 17 grades and 1,090 sales at the middle) and Why Read Them
   Every Day (card-data data/cardladder/priority, section 2: 4,717 slabs of every kind, each day from September 15 to November 30,
   2026).
   g92 (2026-12-29): THE PAGE HAS ITS OWN BUTTON ON SHOW AND OPENS ON WHAT IS ON THE LIST. Brett: "I would like to be able to see the
   number of card ladder pages, the number of them in our price range, the number of them in our sales volume range, the not
   beyond history, how many are in the kinds, and then the spike check and price check ... so I know exactly what's being
   scanned and collected"; "I don't want it to reference the parameters that I have set on the shows tab". dtClcNow counts them
   on the phone by the LIST's own rule (collector.json band / min) and never by Show's settings: each card at each grade once;
   "3+ a month" as the list reads it - the last calendar month, or the 30 days before the page was read (a row priced on a
   30-day window holds 3+ sales in it) - which brought the phone's pages within about 1% of the list's own count (670 of its 678
   in a third of the cards, none besides). The two checks are of every slab that fits; By Kind sorts those slabs as Show's Kinds
   does - a slab beyond the history is in no kind there, so it has a row of its own and the table adds up to the slabs that fit.
   The nightly run in Chrome is paused: How We Collect Now shows collector.json's "how" and "last_run" (what the last run really
   did, measured from the receipts of its reads).
   THE LIST IS LONGER THAN A NIGHT (g93, 2026-12-29; Brett read "2,612 pages" beside a night of about 2,000 and asked which to
   remove, and read the kinds line as Show choosing what is on the list): none - the list is in order of need, a night reads it
   from the top, and what is left moves up. The note under the tiles and "Tonight's Order" in How Many Pages say so with
   collector.json's own numbers (night, moved); the night's number is never written in this file. */
const DTC = {key: '', v: null}, DTC_AGE = [['1 Day', 2, 21], ['3 Days', 6, 41], ['7 Days', 16, 57], ['14 Days', 30, 67], ['30 Days', 51, 73]];
function dtClcNow(band, mn) {                              // -> {S, P: slabs and pages [all, in the price range, selling enough too, not beyond the history], by {kind: [slabs, pages]}, bey, nok: [slabs, pages] beyond the history / of no kind yet, sp, pk}
  if (!D || !D.rows || !D.fc || !D.fc.sig) return null;
  const key = [band, mn, D.built, D.rows.length].join('|'); if (DTC.key === key) return DTC.v;
  const seen = new Set(), keys = cellKeys(), LI = D.gk.map(g => IDX.lines.indexOf(g)), S = [0, 0, 0, 0], P = [0, 1, 2, 3].map(() => new Set()), by = {}, sp = [0, 0, 0], pk = [0, 0, 0];
  const bey = [0, new Set()], nok = [0, new Set()];
  for (const r of D.rows) {
    const c = D.cards[String(r[0])]; if (!c || c[8] !== 'read') continue;
    const pg = c[5] ? String(c[5]).replace(/^(matched|psa)-/, 'psa-') : 'pc-' + r[0], lk = pg + '|' + r[1]; if (seen.has(lk)) continue; seen.add(lk);   // one Card Ladder line once
    S[0]++; P[0].add(pg);
    const std = r[2]; if (std == null || std < band[0] || std > band[1]) continue;
    S[1]++; P[1].add(pg);
    if (Math.max(+r[7] || 0, r[3] === 30 ? +r[4] || 0 : 0) < mn[0] || (r[5] || 0) < mn[1]) continue;   // 3+ in a month (last month, or the 30 days to its read), 48+ in the year
    S[2]++; P[2].add(pg); sp[spLevel(r)]++; pk[!r[11] ? 0 : r[11][0] >= 2 ? 2 : 1]++;
    const li = LI[r[1]], sv = li >= 0 ? (D.fc.sig[String(r[0])] || {})[li] : null;
    if (sv == null) { nok[0]++; nok[1].add(pg); continue; }
    if ((sv >> 14) & 256) { bey[0]++; bey[1].add(pg); continue; }   // beyond the history
    S[3]++; P[3].add(pg);
    const k = keys[(sv >> 10) & 15], q = by[k] || (by[k] = [0, new Set()]); q[0]++; q[1].add(pg);
  }
  for (const k in by) by[k][1] = by[k][1].size;
  DTC.key = key; DTC.v = {S, P: P.map(q => q.size), by, bey: [bey[0], bey[1].size], nok: [nok[0], nok[1].size], sp, pk}; return DTC.v;
}
function dtCollector() {
  const C = (D && D.clc) || null, nf = v => Math.round(v || 0).toLocaleString('en-US'), usd = v => '$' + nf(v), step = (i, t) => '<div class="dtstep"><span>' + i + '</span><p>' + t + '</p></div>';
  const li = rows => '<div class="dtli">' + rows.map(r => '<b>' + r[0] + '</b><p>' + r[1] + '</p>').join('') + '</div>', note = t => '<p class="dtnote">' + t + '</p>', sec = (t, g, b) => dtSec('dt-cl', t, g, b);
  const band = (C && C.band) || [100, 5000], mn = (C && C.min) || [3, 48], W = (C && C.where) || {repo: 'card-data', folder: 'data/cl', file: 'cl.csv', all: 'cl_all.csv', hour: 11};
  const again = (C && C.again) || 14, need = note(D ? 'The card data on this phone is older than this page. Its counts come with the next update.' : 'Unlock the app on Show to see today’s counts.');
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), late = C && C.last && days(C.last, C.day) > 2, K = dtClcNow(band, mn), N = (C && C.last_run) || null, H = (C && C.how) || null;
  const kinds = [].concat(...DTK.map(g => [].concat(...g[2].map(q => q[2].map((k, i) => [q[0].replace(' (Under 12 Months)', '') + (q[2].length > 1 ? (i ? ' (Thin)' : ' (Busy)') : ''), k])))));
  const et = (t, o) => { try { return new Date(t).toLocaleString('en-US', Object.assign({timeZone: 'America/New_York'}, o)); } catch (e) { return ''; } };
  const three = (head, rows) => '<div class="dtt c3 dtfun">' + head.map((h, i) => '<b' + (i ? ' class="r"' : '') + '>' + h + '</b>').join('') + rows.map(r => r.slice(0, 3).map((c, i) => '<span class="' + (i ? 'r' : 'k') + (r[3] ? ' ' + r[3] : '') + '">' + c + '</span>').join('')).join('') + '</div>';
  const stk = (v, cls) => { const t = v[0] + v[1] + v[2]; return !t ? '' : '<div class="dtstk one1 dtcnt"><div>' + cls.map((c, i) => v[i] ? '<i class="' + c + '" style="flex-grow:' + Math.max(1, v[i] / t * 100).toFixed(1) + '">' + nf(v[i]) + '</i>' : '').join('') + '</div></div>'; };
  const leg = (cls, names) => '<div class="dtleg l2">' + names.map((n, i) => '<span><i class="' + cls[i] + '"></i>' + n + '</span>').join('') + '</div>';
  // what is on the list: the pages, the rule step by step, the kinds, the two checks
  const known = Math.max(C ? C.known || 0 : 0, K ? K.P[0] : 0), range = usd(band[0]) + ' to ' + usd(band[1]);
  const tiles = !K && !C ? '' : '<div class="kpis two dtk2"><div class="kpi"><span class="label">Pages on the List</span><div class="v">' + nf(C ? C.pages : K.P[2]) + '</div><div class="s">Of ' + nf(known) + ' Pages</div></div>' +
    '<div class="kpi"><span class="label">Slabs That Fit</span><div class="v">' + (K ? nf(K.S[2]) : '–') + '</div><div class="s">PSA and CGC</div></div></div>' +
    (C && C.night ? note(C.pages > C.night ? 'A night reads about ' + nf(C.night) + ' of them, starting with the pages that sold. The rest move up the next night, so nothing has to come off the list.'
      : 'A night reads about ' + nf(C.night) + ' pages, so the whole list is read every night.') : '');
  const top = tiles + sec('What Is on the List', K && D.built ? dayShort(D.built) : '', !K ? need :
      three(['Step', 'Slabs', 'Pages'], [['All Card Ladder Pages', nf(K.S[0]), nf(known)], ['Price ' + range, nf(K.S[1]), nf(K.P[1])], [mn[0] + '+ a Month, ' + mn[1] + '+ a Year', nf(K.S[2]), nf(K.P[2]), 'up'], ['Not Beyond History', nf(K.S[3]), nf(K.P[3])]]) +
      '<p>A slab is one card at one PSA or CGC grade. The green row is the rule: a page with one such slab is on the list, and every grade on it is read.</p>' +
      note('Beyond history: the slab’s era has run up further than ever before, so it gets no odds. Its page is still read.' +
        (C && Math.abs(K.P[2] - C.pool) > 2 ? ' The list itself counts ' + nf(C.pool) + ' pages that fit, as of each page’s last read.' : ''))) +
    (!K ? '' : sec('By Kind', nf(K.S[2]) + ' Slabs', '<p>The list covers all 13 kinds, always. Show’s settings do not change what is on it.</p>' +
        three(['Kind', 'Slabs', 'Pages'], kinds.map(q => [q[0], nf((K.by[q[1]] || [0])[0]), nf((K.by[q[1]] || [0, 0])[1])]).concat(K.bey[0] ? [['Beyond History', nf(K.bey[0]), nf(K.bey[1]), 'dim']] : [], K.nok[0] ? [['No Kind Yet', nf(K.nok[0]), nf(K.nok[1]), 'dim']] : [],
          [['All That Fit', nf(K.S[2]), nf(K.P[2]), 't']])) +
        note('A slab beyond history is in no kind until its era settles. A page often holds slabs of several kinds, so the pages add up to more than their total.')) +
      sec('Spike Check', nf(K.S[2]) + ' Slabs', stk(K.sp, ['n', 'v', 'r']) + leg(['n', 'v', 'r'], ['Clear', 'Amber', 'Red']) + note('A CL Price lifted by a few high sales. Amber and red slabs stay on the list: reading their pages is how a spike is seen to hold or fade.')) +
      sec('Price Check', nf(K.S[2]) + ' Slabs', stk(K.pk, ['n', 'v', 'r']) + leg(['n', 'v', 'r'], ['No Sign', 'Mild', 'Suspect']) + note('Signs that a CL Price may not be real. These stay on the list too.')));
  // the last run, as the receipts of its reads show it (collector.json last_run)
  const sameDay = N && et(N.from, {month: 'short', day: 'numeric'}) === et(N.to, {month: 'short', day: 'numeric'}), hm = {hour: 'numeric', minute: '2-digit'};
  const hrs = N ? Math.max(0, (Date.parse(N.to) - Date.parse(N.from)) / 36e5) : 0, why = {'no-card': 'No Card at the Link', 'not-loaded': 'Did Not Load', 'limit': 'Daily Limit Reached', 'sign-in': 'Asked to Sign In', 'warning': 'A Warning From Card Ladder', 'left': 'Page Was Left', 'error': 'Page Error'};
  const run = !N ? note('No run has been saved yet.') : '<span class="label dtex">The Last Run</span>' + dtRec([['Started', et(N.from, {month: 'short', day: 'numeric'}) + ', ' + et(N.from, hm) + ' Eastern'], ['Ended', (sameDay ? '' : et(N.to, {month: 'short', day: 'numeric'}) + ', ') + et(N.to, hm)],
      ['Pages Read', nf(N.read)]].concat(hrs >= 0.5 ? [['Pace', nf(N.read / hrs) + ' Pages an Hour']] : [], [['New Sales Found', nf(N.sales)]], Object.keys(N.why || {}).map(k => [why[k] || 'Nothing to Read', nf(N.why[k]), k === 'limit' || k === 'sign-in' || k === 'warning' ? 'dn' : ''])));
  return '<p class="dtlead">Every CL Price and CL Value in this app comes from Card Ladder’s pages. Here is what is on the list we read, and how it is read.</p>' + top +
    sec('What We Collect', '', dtRec([['Slab Price', range], ['Sold Last Month', mn[0] + ' or More'], ['Sold in 12 Months', mn[1] + ' or More'], ['Graders', 'PSA and CGC'], ['Kinds', 'All 13']]) +
      '<p>A page is on the list when at least one slab on it fits. Warning lights and ROI keep nothing off: a red or suspect slab today can be a good buy next week.</p>' +
      note('Show’s own price range starts at $' + KBAND[0] + (band[0] > KBAND[0] ? '. Slabs from $' + KBAND[0] + ' to ' + usd(band[0]) + ' still show in the app, but with older prices, unless a higher-priced grade of the card puts its page on the list.' : '.'))) +
    sec('What One Page Holds', '', '<p>One page is one card, with all of its PSA and CGC grades and their recent sales. One read refreshes them all.</p>' +
      li([['Grades', 'Every PSA and CGC grade of the card: about 17 on a typical page. There is no separate CGC page.'], ['Sales', 'Every sale Card Ladder has for it: about 1,090 on a typical page, back to 2021.'], ['Each Sale', 'Price, date, grade, where it sold, and whether it was an auction, a fixed price or a best offer.']])) +
    sec('How Many Pages', C ? dayShort(C.day) : '', !C ? need : dtRec([['Fit the Rule', nf(C.pool)], ['Newly Qualifying', nf(C.flagged)], ['Close to Qualifying, Re-Read Due', nf(C.near)], ['Brand-New Cards', nf(C.new)], ['Pages on the List', nf(C.pages), 't']]) +
      (C.pages > C.expect * 1.1 ? '<p>The list is longer than usual because many pages are overdue. Once they are read it settles near <b>' + nf(C.expect) + ' pages</b>.</p>' : '<p>Read every day, the list stays near <b>' + nf(C.expect) + ' pages</b>.</p>') +
      (C.moved == null ? '' : '<span class="label dtex">Tonight’s Order</span>' + dtRec([['1. Sold Since Last Read', nf(C.moved)], ['2. Newly Qualifying and Brand-New', nf(C.flagged + C.new)], ['3. Close to Qualifying', nf(C.near)], ['4. No New Sale Since Last Read', nf(C.pool - C.moved)]]
          .concat(C.night ? [['A Night Reads', 'About ' + nf(C.night), 't']] : [])) +
        (!C.night ? '' : C.pages <= C.night ? '<p>A night reads the whole list.</p>' : '<p>A night gets through about ' + nf(C.night) + ' pages, from the top.' + (C.moved + C.flagged + C.new <= C.night ? ' Tonight that is every page that sold and every new one.' : '') +
          ' What is left goes first in its group the next night' + (C.pages - C.night <= 0.4 * C.night ? ', so every page is read at least every other night.' : '.') + '</p>')) +
      note('Of ' + nf(C.known) + ' Card Ladder pages we know. The rest have no slab that fits.')) +
    sec('Why Read Them Every Day', '', '<p>Prices move while a page waits. How many slabs were off by 10% or more:</p><div class="dtt c3"><b>Page Last Read</b><b class="r">CL Price</b><b class="r">CL Value</b>' +
      DTC_AGE.map(q => '<span class="k">' + q[0] + ' Ago</span><span class="r">' + q[1] + '%</span><span class="r">' + q[2] + '%</span>').join('') + '</div>' + note('4,717 slabs of all kinds, every day from September 15 to November 30, 2026. CL Value moves more because it follows the last sale.')) +
    sec('How New Cards Get In', 'Automatic', step(1, 'PriceCharting’s PSA and CGC sales are read every day. That uses no Card Ladder pages.') + step(2, 'When new sales there suggest a slab has reached the price range and the sales minimums, its page joins the list.') +
      step(3, 'Once the page is read, Card Ladder’s own sales decide whether it stays.') + step(4, 'Cards just under the minimums are re-read every ' + again + ' days, in case PriceCharting missed one.') +
      note('Tested on past pages, step 2 caught 70% to 86% of the cards that newly qualified. Step 4 is there for most of the rest.')) +
    sec('The Reading Order', '', step(1, 'Pages with new sales since their last read, most sales first.') + step(2, 'Newly qualifying and brand-new cards.') + step(3, 'Cards close to qualifying, oldest read first.') + step(4, 'Pages with no new sale, oldest read first.') +
      note('A page read last night drops to the bottom until it sells again. If a night stops early, what is left is mostly pages where nothing has changed.')) +
    sec('How We Collect Now', H ? 'Every Night' : '', (H ? dtRec(H.rows.map(q => [esc(q[0]), esc(q[1])])) + H.text.map(t => '<p>' + esc(t) + '</p>').join('') : !C ? need : '<p>The list’s links are opened one by one each night and every page is saved.</p>') + (C ? run : '') +
      (C ? '<span class="label dtex">All Reads</span>' + dtRec([['Last Page Read', dayShort(C.last), late ? 'dn' : ''], ['Pages Read in 7 Days', nf(C.week)], ['Typical Page Was Read', C.age == null ? '–' : C.age === 1 ? '1 Day Ago' : C.age + ' Days Ago']]) : '')) +
    sec('Card Ladder’s Limit', '', C && C.limit ? dtRec(C.limit.rows.map(q => [esc(q[0]), esc(q[1])])) + C.limit.text.map(t => '<p>' + esc(t) + '</p>').join('') + (C.limit.note ? note(esc(C.limit.note)) : '') : need) +
    sec('Where the Links Are', '', dtRec([['Repo', W.repo + ' (Private)'], ['Folder', W.folder], ['File', W.file], ['Every Page We Know', W.all], ['Remade', 'Daily, and After Each Night']].map(q => [q[0], esc(q[1])])) +
      '<p>One link per row, in the reading order above, in the same form as scans.csv. Beside each link: the card, why it is on the list, when it was last read, and its new sales since.</p>' +
      (W.url ? '<a class="btn sm" href="' + esc(W.url) + '" target="_blank" rel="noopener">Open ' + esc(W.file) + '</a>' : '')) +
    dtSec('dt-n', 'What to Know', '', li([['Saved Reads', 'A price here changes only when the page’s read is saved back to ' + esc(W.repo) + '. A read kept anywhere else never reaches the app.'],
      ['Updates', 'The app gets a night’s reads with the next site update, once a day, usually around midday Eastern.'], ['New Cards', 'A brand-new card needs its PSA number before it can have a link.' + (C && C.nolink ? ' ' + C.nolink + (C.nolink === 1 ? ' is' : ' are') + ' waiting for one.' : '')]]));
}

const DETAILS = [
  {k: 'price', t: 'CL Price vs CL Value', s: 'What Each One Is and Which to Trust', c: '90,169,255', html: () => dtPrice() + dtUse()},
  {k: 'fraud', t: 'Detecting Fraud', s: 'Fake Slabs, Fake Prices and Bad Sellers', c: '240,112,112', html: () => dtFraud()},
  {k: 'spike', t: 'Price Spikes', s: 'When a CL Price Jumps on a Few Sales', c: '238,128,98', html: () => dtSpike()},
  {k: 'kinds', t: 'The 13 Kinds', s: 'What They Are, and Chance, ROI and Range', c: '167,139,250', html: () => dtKinds()},
  {k: 'roi', t: 'ROI Per Slab', s: 'What It Depends On, With Two Real Slabs', c: '61,214,140', html: () => { setTimeout(dtKnobs, 0); return dtRoiPage(); }},
  {k: 'mix', t: 'Diversifying Portfolio', s: 'How Many Slabs, Which Ones and When', c: '79,201,196', html: () => dtMix()},
  {k: 'perf', t: 'Model Performance', s: 'How History Works, and What Changes It', c: '240,150,90', html: () => { setTimeout(dtPerfOn, 0); return dtPerf(); }},
  {k: 'sell', t: 'Likelihood To Sell', s: 'Why 3 and 48, and How Will It Sell? Works', c: '196,208,92', html: () => { setTimeout(dtSellOn, 0); return dtSell(); }},
  {k: 'invest', t: 'Investing', s: 'What Your Money or a Loan Could Grow To', c: '230,128,200', html: () => { setTimeout(() => ivNotes(null, IV.run), 0); return dtInvest(); }},
  {k: 'clc', t: 'Card Ladder Collector', s: 'Which Pages We Read, How Many and How Fast', c: '244,190,84', html: () => dtCollector()},
];

/* ---------------- start ----------------
   THE LAST THING IN THIS FILE, ALWAYS (2026-12-19). Until then the start sat above the seller check, the TCGplayer store check,
   How the model did and Real or fake - whose values (const / let) only exist once the file has run down to them. An app started
   while a table held a vendor's eBay username, or a TCGplayer store that had been checked, drew the Tables list right here, the
   list needed the seller's tag, and the start stopped half-way: for the rest of that visit no table could be opened and Buys
   could not be drawn, until the app was closed and opened on a show with no such table. Brett: "I can't click on the table to
   open it up and see the cards. Basically frozen like that until I close the app and then reopen it". Nothing may be declared
   below this block. */
if (KEY) loadData(KEY, true); else { DSTATE = 'locked'; if (!LS.get('ssc-seen', 0)) UI.unlock = true; }
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
scheduleScanSend(4000);                      // cert links left over from last time
setTimeout(() => tcgFlush(), 5000);          // TCGplayer store checks the collector has not had yet
window.addEventListener('online', () => scheduleScanSend(1000));
setInterval(dataTick, 60000);                // the card data keeps itself fresh
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(dataTick, 1200); });
window.addEventListener('online', () => setTimeout(dataTick, 2500));
window.addEventListener('online', () => setTimeout(tcgFlush, 1500));
window.addEventListener('online', () => setTimeout(recFlush, 3500));   // recorded shows the website has not had yet
setInterval(recFlush, 60000);
// back from the background while recording: iOS ends the camera there, so it is opened again
document.addEventListener('visibilitychange', async () => {
  tev('app', document.hidden ? 'to the background' : 'back');
  if (!document.hidden && (UI.rec || VREAD.on)) wakeOn();   // iOS lets the screen lock go while the app is in the background
  if (document.hidden || !UI.rec || !SCAN.stream) return;
  if (SCAN.stream.getVideoTracks().every(t => t.readyState === 'ended')) { try { await camStart(); } catch (e) { UI.camErr = 'The camera did not come back - stop and record again.'; paintScan(); } }
});
