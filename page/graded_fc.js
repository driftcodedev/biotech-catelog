/* ---------------- The Forecast tab: Graded cards > Forecasting (2026-11-04, Brett) ----------------
   "i plan to go to card vendor, scan graded card links, then sell them on ebay ... lets first build graded>forcasting.
   since we are buying from vendor, we do not know which cards will be available for purchase. so we assume all cards
   are available"; "lets just use the same predictive model but on the graded cards ... its okay if its flawed because
   we will fix it later. i just want to see the listings populate".
   Every graded row of the PriceCharting tab (one per card per PSA / CGC grade) is a listing, assumed for sale. The odds
   are the raw model's method on PriceCharting's graded lines (graded_forecast.py -> graded.bin doc.fc): a row's rank is
   how far its grade's PriceCharting price sits below its own 12-month mean (ten groups), and its chance is how often
   rows of that group made money over the hold in this kind of market, 2022 on.
   ON CARD LADDER SINCE 2026-11-06 (Brett, 2026-11-05: "Moving forward card ladder will be used as the primary reference
   point"; "id rather keep PC out completely of forcast, but only as it applies to the calculations. i still want to see
   the pc price and sales in the rows"): the standard price is Card Ladder's (the Hodges-Lehmann middle of the grade's
   sales in the 30 / 60 / 90 days to the card's Card Ladder read, 3 sales - row r[79]), the model runs on Card Ladder's
   own sales of every PSA and CGC grade, and a card Card Ladder has not read (or a grade with no standard price) is not on
   Forecasting at all. PriceCharting's price and sales stay in the rows as reference (the PC lines of the two-line
   cells), never in the chance, the money, the order or the band. The row fields keep their names: fcS / fcB / fcN / fcR
   are Card Ladder's (they were PriceCharting's), fcSc is PriceCharting's price (reference), fcBc / fcNc / fcRc are gone.
   THE MONEY (Brett: "shipping is factored into buy price"; "when i go to vendor shows, i will only buy cards that are at
   least 14.1% under"): Buy price = standard price x (1 - % under) - shipping - the most to pay the vendor; the slab then
   sells at the standard price moved by the group's return, less eBay's fee (14.1%) and the shipping. So
   net = standard x ((1 + return) x (1 - fee) - (1 - % under)): the shipping comes off what you pay and goes out as the
   label, and at 14.1% under a slab whose price does not move nets $0. Standard price: PriceCharting's price of the grade
   today (else last month's), and Card Ladder's value today (else last month's average) beside it; the chance is the
   same for both, the money is each side's. Lives in its own file, stitched after graded.js.
   THE MODEL SINCE 2026-11-23 (Brett, after the graded research round of 2026-11-22: "first we make those changes"). The
   dip rank is no longer what a slab is scored or ordered by. A row's Chance is read from the market's level
   (doc.fc.level.now: green / amber / red), the line's cell (doc.fc.sig: a card under 12 months old, CGC, a Modern /
   Contemporary PSA line that passes or fails the three rules, a Vintage PSA line, a Classic / Mid Era PSA line - the
   PSA cells apart for busy and thin lines) and the hold: doc.fc.tables["hold|level|cell"], else the level's pooled
   "hold|level|all". It was shown with its range (the table's lo / hi grids: resamples of the cell's decision months) until
   2026-12-11 - the range under each Chance went, How the model did being the check on the chances - and is
   never above doc.fc.cap (85%; it was 95%). Rows with the same Chance are ordered by the tie-breaker (r.fcPct, 0..1: the
   card's other grades rose more than this one + a clean month of sales), then the price. An extended line carries a
   warning. r.fcG is the cell, r.fcF the flags (graded_forecast.F_*: 1 extended, 2 still falling, 4 its segment ran,
   8 card under 12 months, 16 thin, 32 no price last month, 64 age taken from the first sale on file, 128 read from the
   month before, 256 beyond the history: its era has run further in 3 months than any era of its side did in the months
   behind the odds - such a row gets NO Chance, and says why). The gate ("Buy only when the market is green or amber")
   closes on red. raw_fc.js runs fcgTab, fcgCdf,
   fcgOrder, fcgPlaces and fcgMonteCarlo on the raw model (no level, no cap, no sig): they read it as before. */
const FCG = {rows: [], src: null, key: '', picks: [], spent: 0, mc: null, gated: false};
// every PSA and CGC grade (2026-11-05: Card Ladder scores each grade on its own; Brett will add a Card Ladder min-sales
// filter later). A browser still holding the old default (the grades PriceCharting had lines for) gets the new one.
const FCG_SEL_DEFAULT = ['psa|g10', 'psa|g9', 'psa|g8_5', 'psa|g8', 'psa|g7', 'psa|g6', 'psa|g5', 'psa|g4', 'psa|g3', 'psa|g2', 'psa|g1_5', 'psa|g1',
  'cgc|g10perfect', 'cgc|g10pristine', 'cgc|g10', 'cgc|g9_5', 'cgc|g9', 'cgc|g8_5', 'cgc|g8', 'cgc|g7_5', 'cgc|g7', 'cgc|g6_5', 'cgc|g6', 'cgc|g5_5', 'cgc|g5',
  'cgc|g4_5', 'cgc|g4', 'cgc|g3_5', 'cgc|g3', 'cgc|g2_5', 'cgc|g2', 'cgc|g1_5', 'cgc|g1'];
{ const old = ['psa|g10', 'psa|g9', 'psa|g8', 'psa|g7', 'cgc|g9_5', 'cgc|g9', 'cgc|g8', 'cgc|g7'], sv = grLS('fcg-pcg-grades', null);
  if (Array.isArray(sv) && sv.length === old.length && old.every(k => sv.includes(k))) { try { localStorage.removeItem('fcg-pcg-grades'); } catch (e) {} } }
const FCG_IN_DEFAULT = {cap: 1000, h: 3, disc: 10, rdisc: 10, ship: 5.2, pmin: 50, pmax: 5000, slabs: 10, minp: 55, minroi: 15, minsales: 3, minsales12: 48, copies: 1, gate: true, order: 'money', rng: 90, fold: false, kmode: 'min', kt: 0};   // order: Buy first (money | chance); rng: Range covers, %; rdisc: Recording's % under for new rows; minroi (%) / minnet ($): the minimum per slab, 0 = none; minsales: Card Ladder sales last month (the phone's default, 5)
// what a refresh keeps (2026-11-04, Brett: "Capital to spend" and "Hold" "should hold the modification ... even at the expense
// of a page refresh"; every other box of the pane returns to its default on a refresh). Within a visit every box stays
// shared by Forecasting, Recording, Planning and History. The fold (Hide) is not a box: it is kept too, and so are the two
// choices of 2026-12-10, Buy first and Range covers (a way of reading the page, not a number of the plan).
const FCG_KEEP = ['cap', 'h', 'fold', 'order', 'rng', 'kmode', 'kt', 'slabs'];   // kmode / kt: By minimums or By hand, and the kinds ticked by hand (the Kinds pop-up, 2026-12-20) - the two minimums start again at 55% / 15%
const fcgKept = () => { const sv = grLS('fcg-in', {}) || {}, o = {}; FCG_KEEP.forEach(k => { if (sv[k] !== undefined) o[k] = sv[k]; }); return o; };
const FCG_IN = Object.assign({}, FCG_IN_DEFAULT, fcgKept());
// SYNC FROM PHONE (2026-11-14, Brett: "would it be possible to change the website to have a sync from phone button and then to
// have the mobile app have a sync from website button?"; "only sync values reset, and do so by midnight"): the button copies
// the phone's Your Plan into these boxes (capital, hold, % under - Forecasting's and Recording's -, shipping, the share,
// the bar, the gate); those boxes keep the phone's values through a refresh until midnight, then go back to what they
// were. A synced box you change by hand is yours again at once. The phone's plan comes off the channel (scanPoll, at once)
// or the collector's copy (scan.bin); every change here goes the other way ({type: 'gset', src: 'web'}).
const FCG_SYNC_MAP = {capital: 'cap', hold: 'h', under: 'disc', ship: 'ship', bar: 'minp', slabs: 'slabs', gate: 'gate', minRoi: 'minroi', minSales: 'minsales', minSales12: 'minsales12', order: 'order', rng: 'rng', kmode: 'kmode', kinds: 'kt'};
const fcgToday = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
let FCG_SYNC = (() => { const x = grLS('fcg-sync', null); return x && x.day === fcgToday() && x.vals ? x : null; })();
if (FCG_SYNC) Object.assign(FCG_IN, FCG_SYNC.vals); else { try { localStorage.removeItem('fcg-sync'); } catch (e) {} }
const fcgInSave = () => { const o = {}; FCG_KEEP.forEach(k => { o[k] = FCG_SYNC && k in FCG_SYNC.vals ? (FCG_SYNC.prev || {})[k] : FCG_IN[k]; if (o[k] === undefined) delete o[k]; }); grSave('fcg-in', o); };
GF.fc = grFilters('fcg-', {host: 'fcg-gmode', terms: 'fcg-gm-terms', grades: 'fcg-gm-grades', gn: 'fcg-gm-gn', title: 'Graded forecast'},
  () => { if (tables.fcg) tables.fcg.apply(); if (typeof fcrApplyAll === 'function') fcrApplyAll(); fcgKindsPaint(); }, FCG_SEL_DEFAULT);   // (the Kinds line counts the ticked grades)
grDragInit(GF.fc);
$('fcg-gm-terms').addEventListener('click', grTermsClick(GF.fc));
$('fcg-gm-grades').addEventListener('click', () => grOpenGrades(GF.fc));

// a row's line in the model (graded_forecast.LINES): on Card Ladder every PSA and CGC grade is its own line, named by its
// grade key
const FCG_LINE = gk => /^(psa|cgc)\|/.test(String(gk || '')) ? String(gk) : null;
const fcgDoc = () => (GR.doc && GR.doc.fc && !GR.doc.fc.err && GR.doc.fc.tables && GR.doc.fc.level && GR.doc.fc.sig) ? GR.doc.fc : null;   // the model of 2026-11-23 (an older file: not in this build yet)
const fcgFee = () => settings().fee;                       // eBay's final value fee with the tax on it (14.1%), the raw tab's
const fcgLevel = D => (D && D.level && D.level.now) || 'red';   // the graded market's level: green / amber / red
const fcgCap = D => (D && D.cap) || 0.85;                  // no graded Chance above this
const fcgReg = D => D.level ? D.level.now : D.regime && D.regime.up ? 'up' : 'down';   // the odds tables' market key (the raw model: up / down)
/* NO HOLD (2026-12-08, g62; Brett: "I would like there to also be a no hold option on the control panel, so that I can make
   sure that everything works"): sold on eBay at Card Ladder's price the day it is bought - no price move, a return of 0 for
   certain. A slab then nets exactly what the % under leaves after eBay's fee and the shipping (about $0 at 14.1% under, a 10%
   ROI at about 22%) and its Chance is 100% or 0% - the 85% cap is for forecasts, and this is none. Every slab with a
   standard price gets it, whatever its line (no odds are read). History has no no-hold view (it looks back at holds). */
const FCG_H0 = new Map();
const fcgHold0 = D => { const n = D && D.qs ? D.qs.length : 99; if (!FCG_H0.has(n)) FCG_H0.set(n, {mean: 0, q: new Array(n).fill(0), h0: 1}); return FCG_H0.get(n); };
const fcgUnit = h => h ? h + ' month' + (h > 1 ? 's' : '') : 'no hold';
const fcgTab = (D, h, g) => h === 0 ? fcgHold0(D) : g == null ? null : D.tables[h + '|' + fcgReg(D) + '|' + g] || (D.level && D.tables[h + '|' + fcgReg(D) + '|all']) || D.tables[h + '|all|all'] || null;
const FCG_F = {ext: 1, fall: 2, seg: 4, young: 8, thin: 16, noprice: 32, proxy: 64, prev: 128, beyond: 256};   // doc.fc.sig's flags
// beyond the history: the line's era has risen more in 3 months than any era of its side did in the months behind the odds - no Chance is given
const fcgBeyondWord = D => { const b = (D && D.level && D.level.beyond) || []; return b.length ? b.map(x => x[0] + ' ' + fcgPct(x[1], 0)).join(', ') + ' in 3 months, against ' + fcgPct(Math.max(...b.map(x => x[2])), 0) + ' for the largest run in the months behind the odds' : ''; };
/* THE THIRTEEN KINDS OF LINE (2026-12-20; card-data research round 2 - Brett: "Sure"). By graded_forecast.CELLS' key, each
   [the short word (the Line column), its name in the Kinds list, the long name (tooltips), busy / thin]. Until that day there
   were eleven: "fails a rule" (nf_b / nf_t) held both the lines whose part of the market had run 22%+ in 3 months (41% made
   money after an amber month) and the lines that only broke one of their OWN rules, extended or still falling (60-76%) - now
   nf_b / nf_t are the first and "nfo" the second; and CGC of the older eras ("cgc_o": 65%) is apart from CGC of the newer
   ones ("cgc": 35%). The page names a line by the key its build of the graded data gives (doc.fc.cells), so a build from
   before reads as it did (FCG_KIND_11). */
const FCG_KIND = {
  np_b: ['passes the rules', 'Passes, busy', 'a Modern / Contemporary PSA line that passes the three rules, busy (10+ sales in the month)', 'busy'],
  np_t: ['passes the rules', 'Passes, thin', 'a Modern / Contemporary PSA line that passes the three rules, thin (under 10 sales in the month)', 'thin'],
  nfo: ['fails only its own rule', 'Fails only its own rule', 'a Modern / Contemporary PSA line that is extended or still falling (or has too few sales to read its rules), while its part of the market has not run', ''],
  nf_b: ['its part of the market ran', 'Its part of the market ran, busy', 'a Modern / Contemporary PSA line whose part of the market (its era × PSA 10 / below 10) is up 22%+ in 3 months, busy (10+ sales in the month)', 'busy'],
  nf_t: ['its part of the market ran', 'Its part of the market ran, thin', 'a Modern / Contemporary PSA line whose part of the market (its era × PSA 10 / below 10) is up 22%+ in 3 months, thin (under 10 sales in the month)', 'thin'],
  vin_b: ['Vintage', 'Vintage, busy', 'a Vintage PSA line, busy (10+ sales in the month)', 'busy'],
  vin_t: ['Vintage', 'Vintage, thin', 'a Vintage PSA line, thin (under 10 sales in the month)', 'thin'],
  cm_b: ['Classic / Mid Era', 'Classic / Mid Era, busy', 'a Classic / Mid Era PSA line, busy (10+ sales in the month)', 'busy'],
  cm_t: ['Classic / Mid Era', 'Classic / Mid Era, thin', 'a Classic / Mid Era PSA line, thin (under 10 sales in the month)', 'thin'],
  new: ['new card', 'New (under 12 months)', 'a card under 12 months since its release', ''],
  cgc: ['CGC, newer eras', 'CGC, newer eras', 'a CGC line of a Modern / Contemporary card (or of a card whose era is not known)', ''],
  cgc_o: ['CGC, older eras', 'CGC, older eras', 'a CGC line of a Vintage, Classic or Mid Era card', ''],
  unk: ['era not known', 'No era', 'a PSA line of a card whose era is not known (the level’s pooled history)', '']};
const FCG_KIND_11 = {nf_b: ['fails a rule', 'Fails a rule, busy', 'a Modern / Contemporary PSA line that fails a rule, busy (10+ sales in the month)', 'busy'],
  nf_t: ['fails a rule', 'Fails a rule, thin', 'a Modern / Contemporary PSA line that fails a rule (or has too few sales to read them), thin (under 10 sales in the month)', 'thin'],
  cgc: ['CGC', 'CGC', 'a CGC line', '']};
const FCG_KIND_ORDER = ['np_b', 'np_t', 'nfo', 'nf_b', 'nf_t', 'vin_b', 'vin_t', 'cm_b', 'cm_t', 'new', 'cgc', 'cgc_o', 'unk'];   // the Kinds list's order
const FCG_CELLS13 = ['np_b', 'np_t', 'nf_b', 'nf_t', 'vin_b', 'vin_t', 'cm_b', 'cm_t', 'new', 'cgc', 'unk', 'nfo', 'cgc_o'];   // graded_forecast.CELLS
const fcgCellKeys = () => (typeof GR !== 'undefined' && GR.doc && GR.doc.fc && GR.doc.fc.cells) || FCG_CELLS13;
const fcgKindDef = g => { if (g == null) return null; const keys = fcgCellKeys(), k = keys[g]; return (!keys.includes('nfo') && FCG_KIND_11[k]) || FCG_KIND[k] || null; };
const fcgCellWord = g => (fcgKindDef(g) || [])[0] || '';
const fcgCellLong = g => (fcgKindDef(g) || [])[2] || '';
const fcgBusy = g => (fcgKindDef(g) || [])[3] || '';           // the PSA kinds that come in pairs: busy (10+ sales in the month), thin
const fcgKindList = () => { const keys = fcgCellKeys(); return FCG_KIND_ORDER.map(k => ({g: keys.indexOf(k), k})).filter(x => x.g >= 0).map(x => Object.assign(x, {name: fcgKindDef(x.g)[1]})); };
const fcgKindNewer = g => ['np_b', 'np_t', 'nf_b', 'nf_t', 'nfo'].includes(fcgCellKeys()[g]);   // a Modern / Contemporary PSA kind: the three rules are in its Chance
const fcgKindOlder = g => ['vin_b', 'vin_t', 'cm_b', 'cm_t'].includes(fcgCellKeys()[g]);
const FCGK = {ckey: '', cnt: null, note: ''};   // the Kinds pop-up's state (its code is further down, with the pane's)
function fcgSig(D, r) {                                     // a row's cell, tie-breaker and flags today (doc.fc.sig), or null
  const line = FCG_LINE(r[50]), li = D && D.sig && line ? D.lines.indexOf(line) : -1, v = li >= 0 ? ((D.sig[String(r[0])] || {})[li]) : null;
  return v == null ? null : fcgSigOf(v);
}
const fcgSigOf = v => ({v, tb: (v & 1023) === 1023 ? null : (v & 1023) / 1000, g: (v >> 10) & 15, f: v >> 14});   // a filed code: tie-breaker x 1000 (1023: none) + 1024 x cell + 16384 x flags
function fcgChance3(D, t, be) {                             // [Chance, the range's low end, its high end] as fractions: the share of the cell's cases over the break-even, at most the cap
  if (t.h0) { const p = be < -1e-9 ? 1 : 0; return [p, p, p]; }   // no hold: a profit for certain, or none
  const cap = fcgCap(D), one = q => Math.min(cap, Math.max(0, 1 - fcgCdf(D, {q}, be)));
  const p = one(t.q);
  return [p, t.lo ? Math.min(p, one(t.lo)) : p, t.hi ? Math.max(p, one(t.hi)) : p];
}
function fcgCdf(D, t, x) {                                 // P(return <= x) off the 1..99% grid; a run of equal values (a flat price) counts whole
  const qs = D.qs, q = t.q, n = q.length;
  if (x < q[0]) return Math.max(0, qs[0] * (1 - (q[0] - x) / Math.max(1e-6, q[1] - q[0])));
  if (x >= q[n - 1]) return Math.min(1, qs[n - 1] + (1 - qs[n - 1]) * (x - q[n - 1]) / Math.max(1e-6, q[n - 1] - q[n - 2]));
  let i = n - 1; while (i > 0 && q[i] > x) i--;
  return qs[i] + (qs[i + 1] - qs[i]) * (x - q[i]) / Math.max(1e-9, q[i + 1] - q[i]);
}
function fcgDraw(D, t, u) {                                // a return at probability u
  const qs = D.qs, q = t.q, n = q.length;
  if (u <= qs[0]) return Math.max(-0.95, q[0] - (q[1] - q[0]) * (qs[0] - u) / qs[0]);
  if (u >= qs[n - 1]) return q[n - 1] + (q[n - 1] - q[n - 2]) * (u - qs[n - 1]) / (1 - qs[n - 1]);
  let i = 0; while (i < n - 1 && qs[i + 1] < u) i++;
  return q[i] + (q[i + 1] - q[i]) * (u - qs[i]) / (qs[i + 1] - qs[i]);
}
const fcgBreak = (d, fee) => (1 - d) / (1 - fee) - 1;      // the return at which a slab nets $0 (the shipping cancels out)
const fcgNet = (std, r, d, fee) => std == null ? null : std * ((1 + r) * (1 - fee) - (1 - d));
/* THE MIDDLE OUTCOME (2026-12-09, Brett, on every Classic slab showing +38.3%: "why are the roi so similar ... something must be
   wrong"; then "Please do suggestion 1 but not 2" and "maybe we should do confidence interval"). The forecast gives one
   prediction to each kind of line (11 kinds x the market's level x the hold), and every slab of a kind showed that kind's
   AVERAGE past return - which a few big jumps pull up (Classic / Mid Era thin lines in an amber month, 2 months: average +38.3%,
   middle +21.2%). Now Net and ROI are the MIDDLE past return (the 50% point of the kind's past returns: half did better, half
   worse), and under them the 90% CONFIDENCE INTERVAL of that middle: the same point on the low and high grids, which are the 5%
   and 95% of each point of the grid when the kind's months are drawn again 200 times - the very resampling the Chance's range
   comes from. Every graded page (Forecasting, Recording, Purchases, the plan's tiles, the minimum ROI / net, the buy order,
   History's predictions) and the phone app. A slab of one kind still shows the same % as the others of its kind: the research
   could not tell them apart (line-level facts explained under 1% of the spread of results). */
const fcgMid = (D, t) => t == null ? null : t.h0 ? (t.mean || 0) : fcgDraw(D, t, 0.5);
/* THE SLAB'S OWN RANGE (2026-12-10, g72; Brett: "i never asked that you integrate a/2, so we will probably have to remove that",
   "the range should reflect the predictive math model", "two numbers would be best"). Under the Net and the ROI: where one slab
   of its kind landed in the past - the low end is the (1 - c) point of the kind's past returns, the top the c point, with c =
   Range covers in Your plan (90% by default: 1 slab in 10 landed under the low end, 8 inside, 1 above the top). Landing above
   the top is a win, never a miss, so "covers 90%" = 90% did at least the low end. The figure on top stays the middle outcome.
   It replaces the 90% confidence interval of the middle (2026-12-09), which said how sure the middle was, not where a slab
   lands. Separate from the chance bar: the bar decides what is bought, the range only how wide a slab's result is drawn. */
const fcgRng = (D, t, c) => !t || t.h0 ? null : [fcgDraw(D, t, 1 - c), fcgDraw(D, t, c)];
const FCG_RNG_OPTS = [60, 70, 75, 80, 85, 90, 95];   // 5% steps: History's replay grids run 5% .. 95%
const fcgRngWord = c => { const p = Math.round(c * 100); return p + '% did at least the low end (' + (100 - p) + '% landed under it, ' + (100 - p) + '% above the top)'; };
const fcgBuy = (std, d, ship) => std == null ? null : std * (1 - d) - ship;
/* THE % UNDER IS UNDER CARD LADDER'S VALUE, AND STARTS AT 10% (2026-12-22, g101). Brett, back from a show: vendors "are unlikely
   to sell at 14.1% under. The most generous of vendors will maybe sell at a maximum of 10% under"; and "vendors sell at card
   ladder's value ... vendors don't know the median ... the whole 10% under thing ... should be under card ladder's value for
   that card". So the % under of the pane and of every Recording row is taken off CARD LADDER'S VALUE (r[68]; the standard
   price where Card Ladder gives none): Buy price = value x (1 - % under) - shipping. The model is still built on the standard
   price (the middle of the recent sales): that buy price is put against it - fcgUnderStd, the row's fcD - and the Chance, the
   Net and the ROI are read there. A value under the recent sales makes the slab cheaper than its % under says, a value above
   them dearer: on 2026-12-08's data the value sat within 10% of the standard price on under half the busy lines. r.fcVal = the
   value used, r.fcDv = the % under it; r.fcD (and what History records) stays the % under the standard price.
   History's replay and How the model did buy at the % under each month's GOING PRICE: Card Ladder's value of past months is
   not on file. The market box and the Kinds figures are for a slab whose value equals its standard price. */
const fcgVal = (r, std) => r && r[68] > 0 ? r[68] : std;
const fcgUnderStd = (val, std, dv) => std > 0 && val > 0 ? 1 - val * (1 - dv) / std : dv;
// the plan pane's boxes: one pane for Forecasting, Recording and Planning (2026-11-04, Brett: shared "EXCEPT % under" - the
// box shows Forecasting's own % under there, Recording's starting % for new rows there, and is not on Planning, whose
// rows keep the % they were bought at). disc here is always Forecasting's.
// h: 0 = no hold (2026-12-08). NEVER END A LINE OF THIS OBJECT WITH A // COMMENT: the next key is on the same line (g62 commented
// disc out that way and the page showed "NaN% under" until g63)
// SLABS TO BUY (2026-12-21, Brett: "if we have the slabs to buy section, then maybe we don't need ... the % capital variable"):
// the box that took the place of At most per card (% of the capital) and of Min predicted net per slab. ONE RULE: no single
// slab over twice the average, share = 2 / slabs (10 slabs = 20% of the capital, the old default), so every place that reads
// I.share works as before. fcgSlabsRec: the recommended least - 10, more when the capital is so large that ten slabs would
// each be over the price range's top; never more than the capital buys at the range's bottom.
// SINCE 2026-12-22 (g108, card-data research E178; Brett: a kind with a low chance "increases my risk, and ... the diversity of my
// portfolio should be more expansive"): 20, not 10, when the kinds that are on have a chance under FCG_KLOW 55% - their
// average, each kind weighed by the slabs it sold last month (fcgKindsChance; the phone app's kindsChance / slabsRec: keep the
// two in step). On the history low-chance slabs kept gaining from more slabs to about 30; the plan's usual picks stopped at 10.
const FCG_KLOW = 0.55;
function fcgKindsChance(I) {                                // the chance (0..1) of the kinds that are on; null: none on, or no model yet
  let st = null; try { st = GR.doc ? fcgKindStats(I) : null; } catch (e) { st = null; }
  const on = st ? st.kinds.filter(k => k.on && k.chance != null) : []; if (!on.length) return null;
  const w = on.reduce((a, k) => a + Math.max(0, k.sold || 0), 0);
  return (w > 0 ? on.reduce((a, k) => a + Math.max(0, k.sold || 0) * k.chance, 0) / w : on.reduce((a, k) => a + k.chance, 0) / on.length) / 100;
}
const fcgSlabsLow = I => { const c = fcgKindsChance(I); return c != null && c < FCG_KLOW - 1e-9 ? c : null; };
const fcgSlabsRec = (I, low) => Math.max(1, Math.min(Math.max((low === undefined ? fcgSlabsLow(I) : low) != null ? 20 : 10, Math.ceil(I.cap / Math.max(1, I.pmax))), Math.floor(I.cap / Math.max(1, I.pmin)) || 1));
const fcgCapWord = I => fmtMoneyPlain(I.cap * I.share) + ' (twice the average for ' + I.slabs + ' slab' + (I.slabs === 1 ? '' : 's') + ')';
function fcgSlabsPaint() {
  const el = $('fcg-slabs-rec'); if (!el) return;
  const I = fcgInputs(), low = fcgSlabsLow(I), rec = fcgSlabsRec(I, low);
  el.textContent = ' recommended: at least ' + rec + (low != null ? ' (riskier kinds)' : '') + (I.slabs < rec ? ' - fewer adds risk' : '');
  el.classList.toggle('warn', I.slabs < rec);
  el.title = (low != null ? 'The kinds that are on have a chance of ' + Math.round(low * 100) + '%, under ' + Math.round(FCG_KLOW * 100) + '%: riskier kinds need about double the slabs. ' : '') + 'No single slab over ' + fcgCapWord(I) + '. With ' + I.slabs + ' slabs the average is ' + fmtMoneyPlain(I.cap / I.slabs) + ' each.';
}
function fcgInputs() {
  const n = (id, dflt) => { const v = parseFloat($(id).value); return isNaN(v) ? dflt : v; };
  // THE KINDS (2026-12-20): the minimum chance and ROI live in the Kinds pop-up now (FCG_IN.minp / minroi, in %); By hand
  // (kmode 'hand') has neither - the ticked kinds decide (kt, a bit per kind), at the pane's % under or better (kd)
  const hand = FCG_IN.kmode === 'hand', kminp = Math.min(0.85, Math.max(0, (+FCG_IN.minp || 0) / 100)), kminroi = Math.max(0, +FCG_IN.minroi || 0) / 100;
  return {cap: Math.max(0, n('fcg-cap', 1000)), h: (v => isNaN(v) ? 3 : Math.min(6, Math.max(0, v)))(parseInt($('fcg-h').value, 10)), disc: Math.min(0.6, Math.max(0, (+FCG_IN.disc || 0) / 100)),
          ship: Math.max(0, n('fcg-ship', 5.2)), pmin: Math.max(0, n('fcg-pmin', 50)), pmax: Math.max(0, n('fcg-pmax', 5000)), slabs: Math.min(999, Math.max(1, Math.round(n('fcg-slabs', 10)))), share: Math.min(1, 2 / Math.min(999, Math.max(1, Math.round(n('fcg-slabs', 10))))),
          minp: hand ? 0 : kminp, minroi: hand ? 0 : kminroi, kminp, kminroi, kmode: hand ? 'hand' : 'min', kt: (+FCG_IN.kt || 0) & 8191, kd: Math.min(0.6, Math.max(0, (+(typeof NAV !== 'undefined' && NAV.gm === 'rc' ? FCG_IN.rdisc : FCG_IN.disc) || 0) / 100)), minnet: 0, minsales: Math.max(0, Math.round(n('fcg-minsales', 3))), minsales12: Math.max(0, Math.round(n('fcg-minsales12', 48))),
          copies: Math.min(5, Math.max(1, Math.round(n('fcg-copies', 1)))), gate: $('fcg-gate').checked,
          order: $('fcg-order').value === 'chance' ? 'chance' : 'money',
          rng: (v => FCG_RNG_OPTS.includes(v) ? v / 100 : 0.9)(parseInt($('fcg-rng').value, 10))};
}
// THE MINIMUM ROI AND NET PER SLAB (2026-11-23, Brett: "for the minimum net and ROI, that wouldn't be for the plan ... it would be card
// specific. So if I say 10% that I would only want to see cards, that would give me 10% ROI. And if I have it set to 1 month hold,
// maybe there's nothing. But then if I change it to 3 month hold, then maybe some of them will pop up"): a slab's predicted ROI
// (Net on all the money it takes: the buy price plus the shipping, since 2026-12-08) and Net, at the pane's hold, against the two boxes; 0 = no minimum. Forecasting lists only the slabs
// that clear both; Recording keeps every row (the slabs you scanned) but gives money only to those, like the bar; the History
// replay buys only those. A slab with no prediction (no chance, beyond history) clears no minimum.
// THE MIN CARD LADDER SALES LAST MONTH (the same day, Brett: "on the mobile app ... we have the min sales per month. I would like to
// also include this feature on the website ... if I, for instance, type in 10, then it will only show me cards that have had ten
// sales within the past month. Though for the forecasting replay ... it would be month specific"): the row's Card Ladder sales of
// last (calendar) month (r[37], the phone's "sold") against the box - 5 by default, as on the phone; the replay counts each line's
// sales in the month it was picked in (its candidates' last figure). Acts where the two minimums do.
// THE MIN CARD LADDER SALES IN THE LAST 12 MONTHS (2026-12-19, Brett: "lets set the default min sales per year to 48"; card-data
// research E153: with 5-9 sales last month a line found a buyer at its going price within 30 days 66% of the time when the year
// had under 24 sales - last month was a spike - and 90% with 48-95; with 48+ a year, last month's count hardly mattered, so the
// last-month default went from 5 to 3, the sales the standard price itself rests on): the row's Card Ladder sales in the 12
// months to its read (r[81]) against the box; the replay counts the 12 months to the month it picks in (its candidates' [11]).
const fcgMinOn = I => I.minroi > 0 || I.minnet > 0 || I.minsales > 0 || I.minsales12 > 0;
const fcgMinOk = (net, roi, I) => (!(I.minroi > 0) || (roi != null && roi >= I.minroi - 1e-9)) && (!(I.minnet > 0) || (net != null && net >= I.minnet - 1e-9));
const fcgSalesOk = (n, I) => !(I.minsales > 0) || (n != null && n >= I.minsales);
const fcgSales12Ok = (n, I) => !(I.minsales12 > 0) || (n != null && n >= I.minsales12);
// THE KINDS, BY HAND (2026-12-20): a slab qualifies when its kind is ticked and its price is at the plan's % under or better
// (a ticked kind's Chance and ROI in the pop-up are for a slab bought at that % under; 0.05 of a point of slack)
const fcgKindOk = (g, d, I) => I.kmode !== 'hand' || (g != null && !!((I.kt >> g) & 1) && (d == null || d >= I.kd - 5e-4));
const fcgRowMinOk = (r, I) => fcgMinOk(r.fcN, r.fcR == null ? null : r.fcR / 100, I) && fcgSalesOk(r[37], I) && fcgSales12Ok(r[81], I) && fcgKindOk(r.fcG, r.fcDv != null ? r.fcDv : r.fcD, I);
// ... and the minimum chance (By minimums) - Forecasting lists only the slabs of the kinds that are on, so this goes with the list too
const fcgBarOk = (r, I) => I.kmode === 'hand' ? r.fcP != null : !(I.minp > 0) || (r.fcP != null && r.fcP / 100 >= I.minp - 1e-9);
const fcgListOk = (r, I) => fcgRowMinOk(r, I) && fcgBarOk(r, I);
const fcgKindsWord = I => I.kmode === 'hand' ? 'the kinds you ticked (' + fcgKindList().filter(k => (I.kt >> k.g) & 1).length + ' of ' + fcgKindList().length + ', by hand)' : 'a chance of profit of at least ' + Math.round(I.minp * 100) + '%';
const fcgMinWord = I => [I.minroi > 0 ? 'a predicted ROI of at least ' + (Math.round(I.minroi * 1000) / 10) + '%' : '', I.minnet > 0 ? 'a predicted net of at least ' + fmtMoneyPlain(I.minnet) : '',
  I.minsales > 0 ? I.minsales + '+ Card Ladder sale' + (I.minsales === 1 ? '' : 's') + ' last month' : '',
  I.minsales12 > 0 ? I.minsales12 + '+ Card Ladder sales in the last 12 months' : ''].filter(Boolean).join(' and ');
/* SUSPECT PRICES (2026-12-09). Brett: sellers "sell their own card and then buy their own card ... So that card ladder and price
   charting consequently overestimates the value"; "I don't want to see those fraudulent ones ... automatically exclude them, and
   we'll put them in a button"; and "remove listings that were formerly thought to be fraudulent, but were actually true, then
   don't remove them". A row's price check r.pk = [tier, [[sign, figures...]], the window's sales newest first] (graded_site.py
   x[27]; the signs, their thresholds and what each did in 254,000 past cases are in cl_sales.py PRICE CHECKS). Tier 2 = a strong
   sign, or two weaker ones: the slab leaves the recommendations - not listed on Forecasting, no money on Recording, not bought
   on the phone - and sits behind the Suspect prices button with its reasons and the sales behind them. Tier 1 = one weaker
   sign: it stays, with a "check" tag. "Put it back" (the tag's pop-up) returns a slab by hand: kept in this browser
   (fcg-priceok: 'card|grade' -> {t, s: the standard then, c: its signs then}) and it holds only while the case is the same -
   a new sign, or a standard 15% away from what it was, takes the slab out again. */
const FCG_OK = grLS('fcg-priceok', {}) || {};
const FCG_SUS = {on: false, v: 0};                          // on: the Kept out list is showing; v: bumped when a price is counted as it is / marked again
const fcgPk = r => r.pk || null;
function fcgPkOk(r) {                                       // put back by hand, and still the case it was then
  const p = fcgPk(r), o = p && FCG_OK[r[0] + '|' + r[50]]; if (!o) return false;
  const had = new Set(String(o.c || '').split(','));
  return p[1].every(q => had.has(q[0])) && (!o.s || !r[79] || Math.abs(r[79] / o.s - 1) <= 0.15);
}
/* A SUSPECT PRICE IS A MARK, AND THE SLAB IS ASSUMED TO SELL FOR LESS: THE GOING PRICE (2026-12-22, g105; card-data research
   E173, E174, notes/16 and 17). Brett, once the buy price hung on Card Ladder's value: "cards that have a super low card ladder
   value, but very high card ladder price is something that we could maybe exploit ... i would like to have it marked, but not
   kept out of buys"; "yes please build". The price check had been tested for a slab bought under the PRICE; bought under the
   VALUE its lines were good buys once a lower selling price was assumed (2023 to mid 2026: +26% typical, 81% made money, 6.7%
   lost 20%+, against +22% / 78% / 6.7% with them kept out - better in each year). So:
   - THE GOING PRICE (fcgGoing; a row's fcGo) is what a slab is assumed to sell for today. The Chance, the Net and the ROI are
     read against it (fcDg = the % the buy price is under it), not against the standard price. The buy price does not change.
       no mark:                          the standard price moved a quarter of the way to the value, where the value is lower
       recent sales are lower (nl l2 lb fl): the same, then 8% off
       a few high sales (an fh h2 ra rw):    halfway - three quarters when the value is under 0.4 of the price - then 5% off
     "Of the way" is on the ratio: std x (value / std) ^ w. A value at or above the price moves nothing up.
   - A SUSPECT (tier 2: a strong sign, or two weaker ones) IS TAGGED AND STAYS IN THE RECOMMENDATIONS (fcgSusMark), unless one
     of its signs is one the history cannot test - copies unsold on eBay under the price (ak aw), the same slab sold again for
     less (cr rl): that one is kept out as before (fcgSus), behind the Kept out button.
   - "Looks fine" in a tag's pop-up (FCG_OK, this browser) counts the price as it is: no mark's cut, and back in if kept out.
   The phone app has the same rule (app.js goingOf / markOf / susOf). History's replay and How the model did have no past
   values or signs: they buy and sell at each month's price as before. */
const FCG_HI = new Set(['an', 'fh', 'h2', 'ra', 'rw']), FCG_LO = new Set(['nl', 'l2', 'lb', 'fl']), FCG_NOHIST = new Set(['ak', 'aw', 'cr', 'rl']);
const fcgSusMark = r => { const p = fcgPk(r); return !!(p && p[0] >= 2 && !fcgPkOk(r)); };       // tagged "suspect": a strong sign, or two weaker ones
const fcgSus = r => fcgSusMark(r) && fcgPk(r)[1].some(q => FCG_NOHIST.has(q[0]));               // out of the recommendations: a suspect with a sign the history cannot test
const fcgMark = r => { const p = fcgPk(r); return !p || fcgPkOk(r) ? '' : p[1].some(q => FCG_HI.has(q[0])) ? 'hi' : p[1].some(q => FCG_LO.has(q[0])) ? 'lo' : ''; };
function fcgGoing(std, val, mark) {                         // the price a slab is assumed to sell for today
  if (!(std > 0)) return std;
  const vs = val > 0 ? val / std : 1, w = mark === 'hi' ? (vs < 0.4 ? 0.75 : 0.5) : 0.25;
  return std * (vs < 1 ? Math.pow(vs, w) : 1) * (mark === 'lo' ? 0.92 : mark === 'hi' ? 0.95 : 1);
}
// the going price in a sentence (a tooltip, the pop-up)
function fcgGoWhy(std, val, mark, go) {
  if (std == null || go == null) return '';
  const low = val > 0 && val < std, way = mark === 'hi' ? (val / std < 0.4 ? 'three quarters of the way' : 'halfway') : 'a quarter of the way';
  const cut = mark === 'lo' ? '8% off for its mark (the recent sales are lower)' : mark === 'hi' ? '5% off for its mark (a few high sales may be holding the price up)' : '';
  return 'Going price ' + fmtMoneyPlain(go) + ' - what the Chance, the Net and the ROI assume the slab sells for today: the standard price ' + fmtMoneyPlain(std) +
    (low ? ' moved ' + way + ' to Card Ladder’s value ' + fmtMoneyPlain(val) + (cut ? ', then ' + cut : '') + '. Slabs whose value sat under their price later sold between the two, nearer the price.' : cut ? ', ' + cut + '.' : ' as it is (the value is not under it).');
}
// (shown from 2% under the standard price: a smaller step is in the tooltips only)
const fcgGoTag = r => r.fcGo != null && r.fcS > 0 && r.fcGo < r.fcS * 0.98 ? ' <span class="fcg-go" title="' + esc(fcgGoWhy(r.fcS, r.fcVal, r.fcMk, r.fcGo)) + '">sells ~' + fmtMoneyPlain(r.fcGo) + '</span>' : '';
const fcgWarn = r => { const p = fcgPk(r); return !!(p && p[0] === 1); };                        // one weaker sign: shown, still recommended
const FCG_KIND_WORD = ['auction', 'best offer', 'fixed price', 'sale'];
function fcgSignWords(r) {                                  // each sign in a sentence, with its figures
  const p = fcgPk(r); if (!p) return [];
  const $m = v => fmtMoneyPlain(v), std = r[79], gl = i => { const k = (GR.doc.gk || [])[i]; return k ? grLabel(k) : 'the next grade up'; };
  return p[1].map(q => q[0] === 'nl' ? ['The newest sales are lower', 'the two newest sales (' + $m(q[1]) + ', ' + $m(q[2]) + ') are 20% or more under the standard price (' + $m(std) + '): the price is coming down and the middle has not caught up.']
    : q[0] === 'l2' || q[0] === 'lb' ? ['Sales well under the price', q[1] + ' of the ' + q[2] + ' sales behind the price (' + (q[3] === q[4] ? $m(q[3]) : $m(q[3]) + ' to ' + $m(q[4])) + ') are 30% or more under the standard price (' + $m(std) + '): two prices in one window - the lower one may be the true one.']
    : q[0] === 'h2' ? ['Two prices at once', q[1] + ' of the ' + q[2] + ' sales behind the price (' + (q[3] === q[4] ? $m(q[3]) : $m(q[3]) + ' to ' + $m(q[4])) + ') are 30% or more above the standard price (' + $m(std) + '). This is the mark a few self-bought copies leave.']
    : q[0] === 'an' ? ['Priced above a better grade', gl(q[1]) + ' of this card is ' + $m(q[2]) + ', and this grade ' + $m(std) + '. A lower grade should not cost more.']
    : q[0] === 'ra' ? ['Rose alone', 'up ' + q[1] + '% on its level of the past year, while the card’s other grades moved ' + (q[2] > 0 ? '+' : '') + q[2] + '%.']
    : q[0] === 'rw' ? ['Rose more than the other grades', 'up ' + q[1] + '% on its level of the past year; the card’s other grades ' + (q[2] > 0 ? '+' : '') + q[2] + '%.']
    : q[0] === 'fh' ? ['One sale far above the rest', 'the highest sale (' + $m(q[1]) + ') is 2.5 times the standard price or more.']
    : q[0] === 'fl' ? ['One sale far below the rest', 'the lowest sale (' + $m(q[1]) + ') is under 40% of the standard price.']
    : q[0] === 'rl' ? ['The same slab sold again for less', 'it sold for ' + $m(q[1]) + (q[3] ? ' on ' + grDay(q[3]) : '') + ', then the same slab (' + (q[6] ? 'the same cert number, photographed again' : 'the same photos') + ') sold again for ' + $m(q[2]) + (q[4] ? ' on ' + grDay(q[4]) : '') + ': the first sale did not hold (unpaid, or bought back) and is left out of the price' + (q[5] > 1 ? ', as are ' + (q[5] - 1) + ' more like it' : '') + '.']
    : q[0] === 'cr' ? ['The same cert sold again for less', 'cert ' + q[3] + ' sold for ' + $m(q[1]) + ', then again for ' + $m(q[2]) + '.']
    : q[0] === 'ak' || q[0] === 'aw' ? [q[0] === 'ak' ? 'Copies sit unsold under the price' : 'Copies listed under the price', q[1] + ' copies from ' + q[2] + ' sellers have been listed on eBay for a week or more at ' + (q[3] === q[4] ? $m(q[3]) : $m(q[3]) + ' to ' + $m(q[4])) + ', 25% or more under the standard price (' + $m(std) + ')' + (q[5] > q[1] ? ' - ' + q[5] + ' copies are listed within reach of the price in all' : '') + '. A copy that cheap would have been bought by now if the price were real.' + (q[6] ? '' : ' (The line has no year of its own sales to hold these against, so this is only a note.)') + ' Not yet tested on history: the listings are collected since December 2026.']
    : [q[0], '']);
}
const FCG_STRONG = new Set(['nl', 'l2', 'an', 'ra', 'ak', 'cr']);   // cl_sales.py STRONG_SIGNS
// the tag under a row's standard price: "suspect" (marked: a lower selling price), "kept out" (out of the recommendations), "check"
// (a warning), "price ok" / "put back" (you said it looks fine)
function fcgPkTag(r) {
  const p = fcgPk(r); if (!p) return '';
  const k = r[0] + '|' + esc(r[50]), w = fcgSignWords(r).map(x => x[0]).join(' · ');
  const ok = fcgPkOk(r), out = fcgSus(r), sus = fcgSusMark(r), mk = fcgMark(r), hold = p[0] >= 2 && p[1].some(q => FCG_NOHIST.has(q[0]));
  const cls = ok ? 'ok' : sus ? 'sus' : 'warn', word = ok ? (hold ? 'put back' : 'price ok') : out ? 'kept out' : sus ? 'suspect' : 'check';
  const tip = ok ? 'You said this price looks fine, so it counts as it is (it had: ' + w + ')'
    : out ? 'Suspect price - kept out of the recommendations (a sign the history cannot test yet): ' + w
    : sus ? 'Suspect price - still recommended' + (mk ? ', at a lower selling price (see “sells ~” below)' : '') + ': ' + w
    : mk ? 'A warning - still recommended, at a slightly lower selling price: ' + w : 'A warning only - still recommended: ' + w;
  return ' <button type="button" class="fcg-pk ' + cls + '" data-pk="' + k + '" title="' + esc(tip + '. Click for the sales behind it.') + '">' + word + '</button>';
}
// how old the price is: the days since Card Ladder's page was last read (the standard is as of that day)
function fcgReadAge(r) { const d = (r[80] || [])[2]; if (!d) return null; const t = Date.parse(d + 'T12:00:00Z'); return isNaN(t) ? null : Math.max(0, Math.floor((Date.now() - t) / 864e5)); }
function fcgOldTag(r) { const a = fcgReadAge(r); return a != null && a >= 14 ? ' <span class="fcg-old" title="' + esc('Card Ladder’s page for this card was last read ' + a + ' days ago (' + grDay((r[80] || [])[2]) + '): the standard price is as of that day, and sales since are not in it.') + '">' + a + ' d old</span>' : ''; }
function fcgPkOpen(key) {                                   // the pop-up behind a tag: the reasons, the sales, put it back / take it out
  const i = key.indexOf('|'), cid = +key.slice(0, i), gk = key.slice(i + 1), r = GR.rows.find(x => x[0] === cid && x[50] === gk), p = r && fcgPk(r);
  if (!p) return;
  const c = ((GR.doc && GR.doc.cards) || {})[String(cid)] || {}, sw = r[80] || [], age = fcgReadAge(r);
  const ok = fcgPkOk(r), out = fcgSus(r), sus = fcgSusMark(r), mk = fcgMark(r), val = fcgVal(r, r[79]), go = fcgGoing(r[79], val, mk);   // (g105: a suspect is a mark; only a sign the history cannot test keeps a slab out)
  $('btitle').textContent = (ok ? 'Price counted as it is' : out ? 'Suspect price - kept out' : sus ? 'Suspect price' : 'Price warning') + ' · ' + r[1] + ' · ' + r[25];
  $('bsub').innerHTML = 'Standard price <b>' + fmtMoneyPlain(r[79]) + '</b>: the middle of Card Ladder’s ' + (sw[1] || '') + ' sales in the ' + (sw[0] || 30) + ' days to its read' + (sw[2] ? ' on ' + grDay(sw[2]) + (age ? ' (' + age + ' days ago)' : '') : '') + '. ' +
    (ok ? 'You said it looks fine: it counts as it is.'
      : out ? 'This slab is <b>kept out of the recommendations</b>: not listed on Forecasting, no money on Recording, not bought on the phone.'
      : (sus ? 'It <b>stays in the recommendations</b>' : 'One weaker sign: it stays in the recommendations') + (mk ? ', but it is assumed to sell for <b>' + fmtMoneyPlain(go) + '</b>, not ' + fmtMoneyPlain(r[79]) + '.' : '.')) +
    (!ok && mk ? ' <span class="dim">' + esc(fcgGoWhy(r[79], val, mk, go)) + '</span>' : '');
  // the cert number read off a sale's photo (cl_certs.js): the slab's own number - the same number twice is the same slab
  const ncert = {}, certUrl = n => gk.startsWith('cgc') ? 'https://www.cgccards.com/certlookup/' + n + '/' : 'https://www.psacard.com/cert/' + n + '/psa';
  const seenL = new Set();                                  // two sales under ONE listing (several copies, one photo) are not one slab twice
  for (const [j, x] of (p[2] || []).entries()) { if (!x[4]) continue; const k = x[4] + '|' + (x[3] || 'n' + j); if (seenL.has(k)) continue; seenL.add(k); ncert[x[4]] = (ncert[x[4]] || 0) + 1; }
  const sales = (p[2] || []).map(x => '<tr' + (x[1] >= r[79] * 1.3 ? ' class="hi"' : x[1] <= r[79] * 0.8 ? ' class="lo"' : '') + '><td>' + esc(x[0]) + '</td><td class="num">' + fmtMoneyPlain(x[1]) + '</td><td class="num">' + (r[79] ? fcgPct(x[1] / r[79] - 1, 0) : '') + '</td><td>' + (FCG_KIND_WORD[x[2]] || 'sale') + '</td><td>' + (x[3] ? '<a href="' + esc(ebayItem(x[3])) + '" target="_blank" rel="noopener">eBay listing</a>' : '') + '</td><td>' + (x[4] ? '<a href="' + esc(certUrl(x[4])) + '" target="_blank" rel="noopener">' + esc(String(x[4])) + '</a>' + (ncert[x[4]] > 1 ? ' <span class="fcg-same">same slab ×' + ncert[x[4]] + '</span>' : '') : '') + '</td></tr>').join('');
  // the copies listed on eBay now (the collector's sweep of open graded listings): [copies in all, [[item, total, best offer, feedback, percent, listed, title]], read]
  const A = p[3], asksHtml = !A || !(A[1] || []).length ? '' : '<h3>Listed on eBay now <span class="dim">(' + A[0] + ' cop' + (A[0] === 1 ? 'y' : 'ies') + ' within reach of the price' + (A[0] > A[1].length ? ', the cheapest ' + A[1].length : '') + (A[2] ? '; read ' + grDay(new Date(A[2] * 1000).toISOString().slice(0, 10)) : '') + ')</span></h3>' +
    '<table class="fcg-pks"><thead><tr><th>Asking</th><th></th><th>vs the standard</th><th>Listed</th><th>Seller</th><th>Listing</th></tr></thead><tbody>' +
    A[1].map(x => '<tr' + (r[79] && x[1] <= r[79] * 0.75 ? ' class="lo"' : '') + '><td class="num">' + fmtMoneyPlain(x[1]) + '</td><td>' + (x[2] ? 'or Best Offer' : '') + '</td><td class="num">' + (r[79] ? fcgPct(x[1] / r[79] - 1, 0) : '') + '</td><td>' + esc(x[5] ? grDay(x[5]) : '') + '</td><td>' + (x[3] != null ? Number(x[3]).toLocaleString('en-US') + ' ratings' + (x[4] != null ? ', ' + x[4] + '%' : '') : '') + '</td><td><a href="' + esc(ebayItem(x[0])) + '" target="_blank" rel="noopener">' + esc(String(x[6] || 'eBay listing')) + '</a></td></tr>').join('') +
    '</tbody></table><p class="dim">Fixed-price listings in the US whose title reads as this card and grade, priced from 40% to 130% of the standard price. A listing can be another printing or a damaged copy: open it before counting it.</p>';
  const askSign = p[1].some(q => q[0] === 'ak' || q[0] === 'aw'), askOnly = askSign && p[1].every(q => q[0] === 'ak' || q[0] === 'aw');
  $('bbody').innerHTML = '<div class="fcg-pkbox"><h3>Why</h3><ul>' + fcgSignWords(r).map((x, j) => '<li><b>' + esc(x[0]) + '</b>' + (FCG_STRONG.has(p[1][j][0]) ? '' : ' <span class="dim">(a weaker sign)</span>') + ': ' + esc(x[1]) + '</li>').join('') + '</ul>' +
    '<p class="dim">' + (askOnly ? 'This sign is new: eBay’s listings are collected only since December 2026, so there is no history yet to test it on. Its ground is the logic alone - open the listings below before trusting it.'
      : p[0] >= 2 ? 'In 259,000 past cases, slabs with these signs fell 25% or more within 2-4 months in 18-21% of cases, against 3-7% for slabs with no sign, and ended under their price about twice as often. Bought under Card Ladder’s value they were still good buys once a lower selling price was assumed - which is what the going price does.' : 'One weaker sign: in the past such slabs fell 25% or more in 7-9% of cases, against 3-7% for slabs with none.') + ' A sign is a suspicion, not proof: look at the sales.</p>' +
    (askSign ? asksHtml : '') +
    '<h3>The sales behind the price <span class="dim">(newest first' + ((p[2] || []).length >= 24 ? ', the newest 24' : '') + ')</span></h3>' +
    '<table class="fcg-pks"><thead><tr><th>Sold</th><th>Price</th><th>vs the standard</th><th>How</th><th>Check it</th><th>Slab (cert)</th></tr></thead><tbody>' + sales + '</tbody></table>' +
    (askSign ? '' : asksHtml) +
    '<p>' + (c.pid ? '<a href="' + esc(grClUrl(c.pid)) + '" target="_blank" rel="noopener">Open the card on Card Ladder</a> to see each sale and its photos. ' : '') + 'On an eBay listing, look at the photos (is it the same slab as another sale?) and, for an auction, the bid history (new accounts with little feedback bidding on one seller’s items are a red flag). The cert number is the slab’s own number, read off the sale’s photo where it could be: the same number on two sales is the same slab.</p>' +
    (ok || out || mk ? '<p><button type="button" class="actbtn" id="fcg-pk-do">' + (ok ? 'Undo - mark it again' : out ? 'Looks fine - put it back' : 'Looks fine - count the price as it is') + '</button> <span class="dim">' +
      (ok ? 'The mark and what it does come back.' : out ? 'Returns this slab to the recommendations in this browser, at its price as it is. It goes out again by itself if a new sign appears or its price moves 15%.'
        : 'Drops the mark’s lower selling price for this slab in this browser. The mark comes back by itself if a new sign appears or its price moves 15%.') + '</span></p>' : '') + '</div>';
  const b = $('fcg-pk-do');
  if (b) b.addEventListener('click', () => {
    if (!ok) FCG_OK[key] = {t: Date.now(), s: r[79], c: p[1].map(q => q[0]).join(',')}; else delete FCG_OK[key];
    grSave('fcg-priceok', FCG_OK); FCG_SUS.v++; $('bov').classList.remove('open'); fcgSusRedraw();
  });
  $('bov').classList.add('open');
}
function fcgSusRedraw() { if (!GR.doc) return; const m = fcgMode(); if (m === 'fc') tables.fcg.apply(); else if (m === 'rc' && tables.fcr) tables.fcr.apply(); else if (m === 'pl' && tables.fcp) tables.fcp.apply(); }
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.fcg-pk'); if (b && b.dataset.pk) { e.stopPropagation(); fcgPkOpen(b.dataset.pk); } });
// a row's prices: [the standard price - Card Ladder's (r[79]), only when Card Ladder has read the card and the grade has
// 3+ sales in its last 90 days; PriceCharting's price of the grade today (else last month's) - reference only]
const fcgStd = r => [r[75] === 'read' && r[79] != null ? r[79] : null, r[67] != null ? r[67] : r[6]];
// a row's rank and odds, and its money at standard prices pc / cl bought d under less the shipping (Forecasting: the pane's
// % under; Recording and Planning: the row's own)
function fcgCalc(r, std, pcRef, d, ship, D, I, fee, dv, val) {   // d: under the standard price (the model's); dv, val: the % under Card Ladder's value, and that value
  r.fcVal = val != null ? val : fcgVal(r, std);
  r.fcDv = dv != null ? dv : std > 0 && r.fcVal > 0 ? 1 - std * (1 - d) / r.fcVal : d;
  // THE GOING PRICE (g105): what the slab is assumed to sell for today; dg = the % the buy price is under it. Outlay = std x (1 - d) = go x (1 - dg)
  const mk = fcgMark(r), go = std != null ? fcgGoing(std, r.fcVal, mk) : null, dg = go == null || go === std || !(go > 0) ? d : 1 - std * (1 - d) / go;
  r.fcMk = mk; r.fcGo = go; r.fcDg = dg;
  const sg = D ? fcgSig(D, r) : null, g = sg ? sg.g : null;
  const t = D && std != null ? (I.h === 0 ? fcgHold0(D) : !(sg && sg.f & FCG_F.beyond) ? fcgTab(D, I.h, g) : null) : null, ch = t ? fcgChance3(D, t, fcgBreak(dg, fee)) : null;   // beyond the history: no odds (no hold needs none)
  r.fcS = std; r.fcSc = pcRef; r.fcD = d; r.fcB = fcgBuy(std, d, ship);
  r.fcPct = sg ? sg.tb : null; r.fcG = g; r.fcF = sg ? sg.f : 0; r.fcV = sg ? sg.v : null; r.fcT = t; r.fcQ = 0;   // fcPct: the tie-breaker (it was the dip rank); fcV: the line's code as filed
  r.fcP = ch ? Math.round(ch[0] * 1000) / 10 : null; r.fcPl = ch ? Math.round(ch[1] * 100) : null; r.fcPh = ch ? Math.round(ch[2] * 100) : null;
  const mid = t ? fcgMid(D, t) : null, rg = t ? fcgRng(D, t, I.rng || 0.9) : null;   // the slab's own range (2026-12-10)
  r.fcN = t ? fcgNet(go, mid, dg, fee) : null;
  r.fcNl = rg ? fcgNet(go, rg[0], dg, fee) : null; r.fcNh = rg ? fcgNet(go, rg[1], dg, fee) : null;
  // ROI ON ALL THE MONEY (2026-12-08, g62; Brett: "yes" to "count the $5.20 in the ROI"): Net / (the buy price + the shipping) =
  // Net / (std x (1 - % under)). It was Net / the buy price, which left the shipping out and flattered the cheap slabs (a $50
  // slab 24.1% under showed 15% where the money returns 13%). The ROI column, the minimum ROI, the plan's ROI.
  r.fcR = r.fcN != null && r.fcB > 0 ? Math.round(r.fcN / (std * (1 - d)) * 1000) / 10 : null;
  r.fcRl = r.fcNl != null && r.fcB > 0 ? Math.round(r.fcNl / (std * (1 - d)) * 1000) / 10 : null;
  r.fcRh = r.fcNh != null && r.fcB > 0 ? Math.round(r.fcNh / (std * (1 - d)) * 1000) / 10 : null;
  fcgSell(r, std, D, I);
  return r;
}
/* WILL IT SELL? (2026-12-19, Brett: "one of the things that concerns me is buying $20,000 worth of cards, putting them on eBay, and
   then not getting any sales on eBay"). Two figures beside each slab's sales:
   BUYER WITHIN HOLD (r.fcST, %; no column of its own since 2026-12-22, see fcgWeek): of past lines like it - the same sales last month (0, 1-2, 3-4, 5-9, 10-19, 20+) and in the 12
   months to it (under 12, 12-23, 24-47, 48-95, 96+), in a month at the same market level - the share that had a buyer pay their
   going price or more within the hold (graded_forecast.sell_table, doc.fc.st: 2022 on, a month at a time; No hold reads 1
   month). A level's cell needs st.min_n cases, else every month together. r.fcSTn = the cases, r.fcSTw = which cell.
   EBAY COPIES AT OR UNDER (r.fcAK): copies of the slab listed on eBay at or under its going price at the collector's last sweep
   (gasks.py; graded_site.ask_counts -> x[28] -> r.ak = [at or under, up to 1.3x, the cheapest, kept, sweep time, more]);
   null = a line the sweep does not walk (under $100, or its titles cannot be told apart from another card's). */
const FCG_ST_LM = [0, 1, 3, 5, 10, 20], FCG_ST_YR = [0, 12, 24, 48, 96];
const fcgBucket = (v, edges) => { let i = 0; for (let k = 0; k < edges.length; k++) if ((v || 0) >= edges[k]) i = k; return i; };
function fcgStCell(D, lm, yr, h) {                         // -> [share 0..1, cases, 'level' | 'all'] or null
  const st = D && D.st; if (!st || !st.cells) return null;
  const hi = Math.max(1, Math.min(6, h || 1)) - 1, k = fcgBucket(lm, st.lm || FCG_ST_LM) + '|' + fcgBucket(yr, st.yr || FCG_ST_YR), lv = fcgLevel(D);
  const own = st.cells[lv + '|' + k], all = st.cells['all|' + k], min = st.min_n || 200;
  if (own && own[hi] && own[hi][0] >= min && own[hi][1] != null) return [own[hi][1] / 1000, own[hi][0], 'level'];
  if (all && all[hi] && all[hi][0] >= 30 && all[hi][1] != null) return [all[hi][1] / 1000, all[hi][0], 'all'];
  return null;
}
function fcgSell(r, std, D, I) {
  const c = std != null && r[37] != null ? fcgStCell(D, r[37], r[81], I.h) : null;
  r.fcST = c ? Math.round(c[0] * 1000) / 10 : null; r.fcSTn = c ? c[1] : 0; r.fcSTw = c ? c[2] : null;
  const a = r.ak || null;
  r.fcAK = a ? a[0] : null; r.fcAKn = a ? a[1] : null; r.fcAKc = a ? a[2] : null; r.fcAKt = a ? a[4] : null; r.fcAKm = a ? !!a[5] : false;
  fcgWeek(r, std, D);
}
function fcgAkCellHtml(r) {
  if (r.fcS == null) return '<td class="num"><span class="dim">-</span></td>';
  if (r.fcAK == null) return '<td class="num"><span class="dim" title="' + esc(r.fcS < 100 ? 'Not followed on eBay: the collector’s sweep of eBay’s graded listings watches lines priced $100 or more' : 'Not followed on eBay: the card’s titles cannot be told apart from another card’s, or the sweep has not run on it yet') + '">-</span></td>';
  const when = r.fcAKt ? new Date(r.fcAKt * 1000).toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : '';
  const tip = 'Copies of this slab listed on eBay (fixed price, US) at or under its going price of ' + fmtMoneyPlain(r.fcS) + ' at the collector’s last sweep' + (when ? ' (' + when + ')' : '') + ': ' + r.fcAK + (r.fcAKm ? ' or more' : '') +
    '. Up to 1.3x the price: ' + r.fcAKn + (r.fcAKc != null ? '; the cheapest ' + fmtMoneyPlain(r.fcAKc) : '') + '. Each copy listed at or under the price is a seller ahead of you; few copies and steady sales = a slab that should go. The sweep reads about 4 in 10 listings as a card and grade, and no auctions: a floor, not a full count.';
  return '<td class="num" title="' + esc(tip) + '">' + (r.fcAK ? '<b>' + r.fcAK + (r.fcAKm ? '+' : '') + '</b>' : '0') + '<span class="fcg-rng">' + r.fcAKn + ' up to 1.3x</span></td>';
}
/* A BUYER WITHIN A WEEK / WITHIN A MONTH (2026-12-22, g107; Brett, of the phone's Will it sell card: "You can apply it to the
   website as well"). Two columns in place of Buyer within hold: r.fcBW / r.fcBM (%), r.fcBD the middle wait in days, from
   doc.fc.wk (graded_forecast.week_table), read exactly as the phone app reads it (wkCell / wkAhead / wkOf in page/app/app.js -
   keep the two in step): the line's sales last month and in the year pick the cell; the copies on eBay at or under the
   price (r.ak) are buyers ahead of yours, so buyer k + 1 is read - none ahead when the cheapest is above what the slab is
   expected to sell for (r.fcGo). r.fcST (within the hold) is still worked out: the month's list to the collector carries
   it, and History > Sell check scores it. */
const FCG_WK_LM = [0, 1, 3, 4, 5, 6, 10, 20, 50], FCG_WK_YR = [0, 12, 24, 48, 96];
const FCG_WK_LMW = ['no', '1-2', '3', '4', '5', '6-9', '10-19', '20-49', '50 or more'], FCG_WK_YRW = ['under 12', '12-23', '24-47', '48-95', '96 or more'];
function fcgWkCell(D, lm, yr) {                            // -> [cell, year group read (-1: every year), sales group] or null
  const wk = D && D.wk; if (!wk || !wk.cells || lm == null) return null;
  const Y = wk.yr || FCG_WK_YR, i = fcgBucket(lm, wk.lm || FCG_WK_LM), min = wk.min_n || 30, ok = c => c && c[0] >= min && c[1] && c[2] && c[3];
  if (yr != null) { const y = fcgBucket(yr, Y);
    for (let d = 0; d < Y.length; d++) for (const q of d ? [y - d, y + d] : [y]) if (q >= 0 && q < Y.length && ok(wk.cells[i + '|' + q])) return [wk.cells[i + '|' + q], q, i]; }
  return ok(wk.cells[i + '|*']) ? [wk.cells[i + '|*'], -1, i] : null;
}
function fcgWkAhead(r) {                                   // copies on eBay ahead of yours: {k, known, over (the cheapest is above the going price)}
  const a = r.ak; if (!a) return {k: 0, known: false};
  if (a[0] > 0 && r.fcGo != null && r.fcS > 0 && r.fcGo < r.fcS * 0.9995 && a[2] != null && a[2] > r.fcGo) return {k: 0, known: true, over: true};
  return {k: a[0] || 0, known: true};
}
function fcgWeek(r, std, D) {
  const c = std != null ? fcgWkCell(D, r[37], r[81]) : null, h = fcgWkAhead(r), k = Math.min(3, h.k);
  r.fcBW = c ? c[0][1][k] / 10 : null; r.fcBM = c ? c[0][2][k] / 10 : null; r.fcBD = c ? c[0][3][k] : null; r.fcBc = c; r.fcBh = h;
}
const fcgWkWord = w => w >= 70 ? 'Quick' : w >= 40 ? 'Fair' : 'Slow';
function fcgWkTip(r) {
  const c = r.fcBc, h = r.fcBh, a = r.ak, after = (fcgDoc().wk || {}).after || 60, at = fmtMoneyPlain(r.fcS);
  return 'Of ' + c[0][0].toLocaleString('en-US') + ' past months of lines like it (' + FCG_WK_LMW[c[2]] + ' Card Ladder sales in the month' + (c[1] >= 0 ? ', ' + FCG_WK_YRW[c[1]] + ' in the 12 months to it' : '') + '): a buyer at its price or more within a week in ' +
    Math.round(r.fcBW) + '%, within a month in ' + Math.round(r.fcBM) + '%; typical wait ' + (r.fcBD > after ? 'over ' + after + ' days' : 'about ' + r.fcBD + ' day' + (r.fcBD === 1 ? '' : 's') + (h.k >= 3 ? ' or more' : '')) + '. ' +
    (!h.known ? 'eBay copies are not followed for this slab' + (r.fcS < 100 ? ' (under $100)' : '') + ': figured as if none is listed at or under its price.'
      : h.over ? 'The cheapest copy on eBay is ' + fmtMoneyPlain(a[2]) + ', above the ' + fmtMoneyPlain(r.fcGo) + ' it is expected to sell for: the next buyer is yours.'
      : !h.k ? 'No copy on eBay at or under ' + at + ': the next buyer at that price is yours.'
      : h.k + (h.k === 1 ? ' copy on eBay is' : ' copies on eBay are') + ' at or under ' + at + ' and likely go first: yours waits for the ' + (h.k >= 3 ? '4th buyer or later (read it as the best case).' : h.k === 1 ? '2nd buyer.' : '3rd buyer.')) +
    ' A buyer of some copy, not necessarily yours.';
}
function fcgWkCells(r) {                                   // the two cells
  if (r.fcBW == null) { const t = '<td class="num"><span class="dim" title="' + esc(r.fcS == null ? 'No Card Ladder price for this grade' : 'Not in this build of the graded data yet - it comes with the next build') + '">-</span></td>'; return t + t; }
  const tip = esc(fcgWkTip(r)), w = fcgWkWord(r.fcBW), after = (fcgDoc().wk || {}).after || 60;
  return '<td class="num fcg-wk' + w[0] + '" title="' + tip + '">' + Math.round(r.fcBW) + '%<span class="fcg-rng">' + w + '</span></td>' +
    '<td class="num" title="' + tip + '">' + Math.round(r.fcBM) + '%<span class="fcg-rng">' + (r.fcBD > after ? 'over ' + after : '~' + r.fcBD) + ' day' + (r.fcBD === 1 ? '' : 's') + '</span></td>';
}
const fcgOrder = (a, b) => (b.fcP == null ? -1 : Math.round(b.fcP)) - (a.fcP == null ? -1 : Math.round(a.fcP)) || (b.fcPct || 0) - (a.fcPct || 0) || (b.fcS || 0) - (a.fcS || 0);   // the raw tab's buy order: chance to the whole percent, then its rank, then price
/* THE GRADED BUY ORDER IS THE MONEY (2026-12-08, Brett: "is the forecast sorted by chance ... I would prefer to have it sorted by
   what's going to make the most money, being that I already have the chance filter in place"). fcgMoney(r) = the slab's
   predicted net over the hold divided by ALL the money it takes - the price paid plus the shipping, std x (1 - % under) (the
   ROI column leaves the $5.20 out and so favoured the cheapest slabs) - to 0.1%: from a fixed capital, the most money is the
   best return on each dollar first. Then the Chance to the whole percent, the tie-breaker, the higher price. NOT the net in
   dollars per slab: every slab of one kind of line at one % under is predicted the same return in percent, so dollars-first
   only buys the dearest slabs (on 2026-12-08 at $20,000: 6 slabs, $9,922 expected, against 30 slabs and $9,975). The chance
   bar, the minimums and the gate still decide what qualifies. Forecasting, Recording, Purchases, History's replay and the
   phone app (its plan()); the raw tab keeps fcgOrder. On the day it was built the two orders bought nearly the same slabs
   (Classic / Mid Era lines with 3-9 sales: the top chance, 85%, and the top return, +50%, at a 3-month hold in an amber
   month); they part when a kind with a lower chance is predicted a higher return (Classic / Mid 10+ at 77% and +32% against
   Vintage 10+ at 79% and +15% that day). */
const fcgMoney = r => r.fcN != null && r.fcS > 0 && r.fcD != null && r.fcD < 1 ? r.fcN / (r.fcS * (1 - r.fcD)) : null;
const fcgOrderMoney = (a, b) => { const x = fcgMoney(a), y = fcgMoney(b); return (y == null ? -1e9 : Math.round(y * 1000)) - (x == null ? -1e9 : Math.round(x * 1000)) || fcgOrder(a, b); };
/* BUY FIRST (2026-12-10, g72; Brett: "in the control panel, I would like to be able to ... sort on the basis of either what is
   most likely to make the most money, as well as being able to sort the best by the best chance ... so I can pick and choose"):
   Your plan's "Buy first" chooses the order the money goes in - Most money (fcgOrderMoney, the default since 2026-12-08) or Best
   chance of profit (fcgOrder: the Chance to the whole percent, then the tie-breaker, then the higher price - the order before
   2026-12-08). Forecasting, Recording, Purchases' Best to Buy, History's replay and the phone app follow it. */
const fcgOrderBy = I => I && I.order === 'chance' ? fcgOrder : fcgOrderMoney;
const fcgOrderWord = I => I && I.order === 'chance' ? 'best chance of profit first' : 'most money first';
// every row's figures, worked out again when the data, the rows or the plan's boxes change
function fcgRows() {
  const D = fcgDoc(), I = fcgInputs(), fee = fcgFee();
  const key = JSON.stringify(I) + '|' + fee + '|' + (D ? D.t : '') + '|' + (FCG_SUS.on ? 's' : '') + FCG_SUS.v;
  if (FCG.src === GR.rows && FCG.key === key) return FCG.rows;
  const be = fcgBreak(I.disc, fee), out = [];
  let nsus = 0;
  for (const r of GR.rows) {
    if (r[48]) continue;
    const [std, pcRef] = fcgStd(r);                           // no Card Ladder price: not on Forecasting (no PriceCharting fallback)
    if (std == null || std < I.pmin || std > I.pmax) continue;
    const sus = fcgSus(r);                                    // kept out (a suspect with a sign the history cannot test): listed only behind the Kept out button
    if (sus) nsus++;
    if (sus !== FCG_SUS.on) continue;
    out.push(fcgCalc(r, std, pcRef, fcgUnderStd(fcgVal(r, std), std, I.disc), I.ship, D, I, fee, I.disc));   // the pane's % under is under Card Ladder's value (g101)
  }
  out.sort(fcgOrderBy(I));
  fcgPlaces(out);
  FCG.nsus = nsus;
  FCG.rows = out; FCG.src = GR.rows; FCG.key = key; FCG.I = I; FCG.fee = fee; FCG.be = be;
  return out;
}
/* Best to Buy and Best Chance (2026-11-05, Brett: "a best chance, and best to buy togglable and sortable column in recording
   and forcasting"): rows in buy order -> fcBB, the place in that order (graded since 2026-12-08: the predicted return on the
   money first - fcgOrderMoney -, then the Chance, the tie-breaker, the higher price; the raw tab: the Chance first: the order
   the money goes in); fcBC, the place by Chance alone, ties sharing it (fcBCn = how many share that chance) - worked out from
   a copy in Chance order, since the rows no longer come in it. Over every row of the page (not the filters), so a slab keeps its number while you filter; only
   slabs with a chance get one. Neither depends on the capital, the share, the copies, the bar or the gate. */
function fcgPlaces(rows) {
  const sc = rows.filter(r => r.fcP != null), cnt = new Map();
  sc.forEach((r, i) => { const k = Math.round(r.fcP); cnt.set(k, (cnt.get(k) || 0) + 1); r.fcBB = i + 1; });
  let place = 0, prev = null;
  sc.slice().sort((a, b) => Math.round(b.fcP) - Math.round(a.fcP)).forEach((r, i) => { const k = Math.round(r.fcP); if (k !== prev) { place = i + 1; prev = k; } r.fcBC = place; r.fcBCn = cnt.get(k); });
  rows.forEach(r => { if (r.fcP == null) { r.fcBB = null; r.fcBC = null; r.fcBCn = 0; } });
  return sc.length;
}
// A ROW'S CARD LADDER LINE (2026-12-08): its card's Card Ladder page (matched-<spec> and psa-<spec> are one page) and its
// grade. Two PriceCharting names matched to one Card Ladder page ("Umbreon [Cracked Ice Holo] #10" and "Umbreon #10") show
// the same Card Ladder price at each grade: one line, one slab to buy - the plan had bought it twice (Brett: "yes.... please fix").
const fcgLineKey = r => { const c = ((GR.doc && GR.doc.cards) || {})[String(r[0])] || {}; return (c.pid ? String(c.pid).replace(/^(matched|psa)-/, 'psa-') : 'pc-' + r[0]) + '|' + r[50]; };
// the plan: the best predicted return on the money first (fcgOrderMoney) among the rows on view, up to the per-card share, the copies and the capital; a Card Ladder
// line is bought once - a later row of the same line (r.fcDup = the row that holds it) stays on the list without money
function fcgAllocate(view) {
  const I = FCG.I, D = fcgDoc();
  FCG.rows.forEach(r => { r.fcQ = 0; r.fcDup = null; });
  FCG.gated = !!(D && I.gate && fcgLevel(D) === 'red');
  let left = I.cap, dup = 0, dear = 0;
  const elig = view.filter(r => r.fcP != null && r.fcP / 100 >= I.minp && r.fcB > 0 && fcgRowMinOk(r, I) && !fcgSus(r)).sort(fcgOrderBy(I)), seen = new Map();
  if (!FCG.gated) elig.forEach(r => {
    const k = fcgLineKey(r), first = seen.get(k);
    if (first) { r.fcDup = first; if (first.fcQ > 0) dup++; return; }
    seen.set(k, r);
    if (r.fcB > I.cap * I.share) { dear++; return; }      // dearer than the per-card share: no money (THE SHARE, 2026-12-08)
    let q = Math.min(Math.floor(I.cap * I.share / r.fcB), I.copies, Math.floor(left / r.fcB));
    if (q > 0) { r.fcQ = q; left -= q * r.fcB; }
  });
  FCG.picks = elig.filter(r => r.fcQ > 0); FCG.spent = FCG.picks.reduce((s, r) => s + r.fcQ * r.fcB, 0);   // added up, not capital - money left: a very large capital (1e20) lost the cents and showed $0 spent (2026-12-10)
  FCG.elig = elig.length; FCG.dup = dup; FCG.dear = dear;
  FCG.mc = D && FCG.picks.length ? fcgBasket(D, FCG.picks, I, FCG.fee) : null;
}
// the basket: a market draw shared by every pick plus each pick's own (the raw tab's copula); each pick at its own % under
// (r.fcD) and its odds table (tab(r): the pick's table at the pane's hold, or another hold's)
function fcgMonteCarlo(D, picks, I, fee, n = 2000, tab, rho = FC_RHO) {
  let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const Phi = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
  const wm = Math.sqrt(rho), wo = Math.sqrt(1 - rho), tot = new Float64Array(n);
  const T = tab || (r => r.fcT), P = picks.map(r => r.fcGo != null ? [r.fcQ, r.fcGo, T(r), r.fcDg] : [r.fcQ, r.fcS, T(r), r.fcD != null ? r.fcD : I.disc]).filter(x => x[2] && x[1] != null);
  for (let k = 0; k < n; k++) { const zm = gauss(); let s = 0; for (const [q, std, t, d] of P) { const u = Math.min(0.9995, Math.max(0.0005, Phi(wm * zm + wo * gauss()))); s += q * fcgNet(std, fcgDraw(D, t, u), d, fee); } tot[k] = s; }
  const a = Array.from(tot).sort((x, y) => x - y), at = p => a[Math.min(n - 1, Math.floor(p * n))], c = I && I.rng > 0.5 ? I.rng : 0.9;   // the range's ends: Range covers (graded, 2026-12-10); the raw tab 10% to 90%
  return {lo: at(1 - c), med: at(0.5), hi: at(c), mean: a.reduce((s, v) => s + v, 0) / n, p: Math.min(D.cap || FC_P_CAP, a.filter(v => v > 0).length / n)};
}
// THE GRADED PAGES' BASKET (2026-12-08, Brett: "how is min card sale 6 a lower expected profit then min card sale 5. that
// makes no sense" - at 5 the tile said $11,628, at 6 $12,331, though 5 allows every slab 6 does). The tile was the average
// of the 2,000 draws: it moved by a few hundred dollars whenever the list of slabs changed (the same two plans with 150,000
// draws: $11,830 and $11,729), and it ran about 17% above the slabs' own Net added up, because a draw is read off the
// percentiles as they are (up to +400% and more) while a slab's Net counts each past return between -80% and +170%. So the
// EXPECTED NET IS THE SLABS' PREDICTED NETS ADDED UP - no draw in it, and it equals the Net column; the draws give the range
// and the chance only (mc.sim keeps their average). For every graded page: Forecasting, Recording, Purchases, the holds of a
// recorded plan and History. The raw tab calls fcgMonteCarlo itself and is as it was.
// SINCE 2026-12-21 (g92, Brett: "we can do median"; "the chance the plan profits ... should be named something else so that I
// know the chances on the basis of diversifying"): (1) THE PLAN'S TOTAL IS THE MIDDLES ADDED UP - each slab's middle outcome,
// the Net column itself - so a plan never shows more than its best kind. On History's months the averages added up were a
// figure the plan usually fell short of at 1-2 months (the actual beat it in 3 of 19 and 8 of 27 months; the middles in 10
// of 19 and 16 of 27: card-data research E167). (2) THE GRADED SHARE THAT SLABS MOVE TOGETHER, FCG_RHO 0.7 (the raw tab
// keeps its 0.5): with 0.5 a plan's low end was too high - as-found baskets made at least it in 68% (2 months) and 81% (3)
// of the months where Range covers says 90%; with 0.7, 79% and 88% (E170). (3) The tile is "Chance your N slabs profit
// together" (fcgTogether), N the slabs it counts.
const FCG_RHO = 0.7;
const fcgTogether = n => 'Chance your ' + (n || 0) + (n === 1 ? ' slab profits' : ' slabs profit together');
function fcgBasket(D, picks, I, fee, n, tab) {
  const mc = fcgMonteCarlo(D, picks, I, fee, n, tab, FCG_RHO); if (!mc) return mc;
  const T = tab || (r => r.fcT), P = picks.map(r => r.fcGo != null ? [r.fcQ, r.fcGo, T(r), r.fcDg] : [r.fcQ, r.fcS, T(r), r.fcD != null ? r.fcD : I.disc]).filter(x => x[2] && x[1] != null);
  if (P.every(x => x[2].q || x[2].h0)) {
    // THE PLAN'S TOTAL IS THE MIDDLES ADDED UP (2026-12-21, g92): each slab's middle outcome, the Net column itself. From
    // 2026-12-10 (g72) to then the slabs' AVERAGE outcomes were added up (the kind's mean return, clipped to -80% .. +170%):
    // a figure a plan usually fell short of at short holds (see above)
    mc.sim = mc.mean; mc.mean = P.reduce((s, [q, std, t, d]) => s + q * fcgNet(std, fcgMid(D, t), d, fee), 0);   // the middles (2026-12-21); the averages from 2026-12-10 to then
    mc.n = P.reduce((s, x) => s + (x[0] || 0), 0);
  }
  if (P.length && P.every(x => x[2].h0)) mc.p = mc.mean > 0 ? 1 : 0;   // no hold: nothing uncertain, so no 85% cap
  return mc;
}
const fcgPct = (v, nd = 1) => v == null ? '' : (v > 0 ? '+' : '') + (v * 100).toFixed(nd) + '%';
const fcgDiscWord = d => (Math.round(d * 1000) / 10).toString() + '%';
const fcgSharePct = x => (Math.round(x * 1000) / 10).toLocaleString('en-US') + '%';
function fcgSummary() {
  const box = $('fcg-summary'); if (!box) return;
  const D = fcgDoc(), I = FCG.I || fcgInputs(), mc = FCG.mc, unit = fcgUnit(I.h);
  if (!GR.doc) { box.innerHTML = GR.err ? '<span class="warn">' + esc(GR.err) + '</span>' : 'Loading the graded data…'; return; }
  if (!D) { box.innerHTML = '<p>The graded model is not in this build of the graded data yet' + (GR.doc.fc && GR.doc.fc.err ? ' (' + esc(GR.doc.fc.err) + ')' : '') + ' - it is made with the site build each morning. The rows below have their prices; Chance, Net and ROI fill in with it.</p>'; return; }
  if (FCG_SUS.on) { box.innerHTML = '<p><b>' + (FCG.nsus || 0).toLocaleString('en-US') + ' slab' + (FCG.nsus === 1 ? ' is' : 's are') + ' kept out of the recommendations</b> (within your price range): a suspect price with a sign the history cannot test yet - copies sitting unsold on eBay under the price, or the same slab sold again for less. Each shows why under its standard price - click the red tag for the sales behind it, and “Looks fine - put it back” there returns a slab. No money is planned on this list; click <b>Kept out</b> again to go back to the recommendations. Every other suspect price is in the recommendations, tagged, at a lower selling price.<button class="help" data-h="fcg_sus">?</button></p>'; return; }
  const n = FCG.picks.length, copies = FCG.picks.reduce((s, r) => s + r.fcQ, 0);
  let s = '';
  if (FCG.gated) s = '<p><b>Nothing to buy: the graded market is red</b> (its index is ' + fcgPct(D.level.vs12) + ' against the average of its 12 months before) and “Buy only when the market is green or amber” is on. ' + (FCG.elig ? FCG.elig + ' slab' + (FCG.elig > 1 ? 's' : '') + ' would qualify anyway - the list is in buy order; switch it off to see the plan.' : '') + '</p>';
  else if (!n && FCG.dear) s = '<p><b>Nothing to buy: every slab that qualifies costs more than ' + fcgCapWord(I) + '</b> - no single slab may take more. Lower <b>Slabs to buy</b>, or raise the capital.</p>';
  else if (!n) s = '<p><b>' + (I.kmode === 'hand' ? 'No slab of the kinds you ticked is on view' : 'No slab clears your minimums') + '</b> (' + fcgKindsWord(I) + (fcgMinOn(I) ? ', ' + fcgMinWord(I) : '') + ', ' + fcgDiscWord(I.disc) + ' under, ' + (I.h ? 'a ' + I.h + '-month hold' : 'no hold') + ') among the rows on view. ' + (I.kmode === 'hand' ? 'Tick more kinds' : 'Lower the minimums') + ' in <button type="button" class="linkbtn fcg-kinds-open">Kinds…</button>, buy deeper under, or hold longer.</p>';
  else s = '<p>Spend <b>' + fmtMoneyPlain(FCG.spent) + '</b> of ' + fmtMoneyPlain(I.cap) + ' on <b>' + n + ' slab' + (n > 1 ? 's' : '') + '</b> (' + copies + (copies === 1 ? ' copy' : ' copies') + ', ' + fcgOrderWord(I) + '), each bought ' + fcgDiscWord(I.disc) + ' under Card Ladder’s value, less the shipping, ' + (I.h ? 'hold ' + unit + ', sell on eBay at the going price then' : 'sold on eBay the same day at its going price (no hold: no price move)') + '. Every listed slab is assumed for sale; the green rows are the buys.</p>';
  if (!FCG.gated && FCG.dear && n) s += '<p class="dim">' + FCG.dear.toLocaleString('en-US') + ' slab' + (FCG.dear === 1 ? '' : 's') + ' that qualif' + (FCG.dear === 1 ? 'ies' : 'y') + ' cost' + (FCG.dear === 1 ? 's' : '') + ' more than ' + fcgCapWord(I) + ' and get' + (FCG.dear === 1 ? 's' : '') + ' no money - no single slab may take more than twice the average.' + (FCG.spent < I.cap * 0.9 ? ' That is why ' + fmtMoneyPlain(I.cap - FCG.spent) + ' is left unspent; a lower Slabs to buy lets them in.' : '') + '</p>';
  if (!FCG.gated && n && FCG.dup) s += '<p class="dim">' + FCG.dup + (FCG.dup === 1 ? ' listed row is' : ' listed rows are') + ' a second PriceCharting name for a Card Ladder line already in the plan (= under QTY): the line is one slab and is bought once.</p>';
  s += '<div class="stats fc-stats">' +
    '<div class="stat"><div class="k">Predicted net profit<button class="help" data-h="fcg_net">?</button></div><div class="v">' + (mc ? fcMoney(mc.mean) + (FCG.spent > 0 ? ' <span class="fc-roi ' + (mc.mean < 0 ? 'down' : 'up') + '" title="the predicted net on all the money: the buy prices plus the shipping">' + fcgPct(mc.mean / (FCG.spent + copies * I.ship)) + '</span>' : '') : '-') + '</div><div class="d">the green slabs’ middle outcomes added up, after fees and shipping (the Net column added up)</div></div>' +
    '<div class="stat"><div class="k">Likely range<button class="help" data-h="fcg_rng">?</button></div><div class="v">' + (mc ? fcMoney(mc.lo) + ' to ' + fcMoney(mc.hi) : '-') + '</div><div class="d">covers ' + Math.round((I.rng || 0.9) * 100) + '%: the plan did at least ' + (mc ? fcMoney(mc.lo) : 'the low end') + ' in ' + Math.round((I.rng || 0.9) * 100) + '% of the draws' + (mc ? '; median ' + fcMoney(mc.med) : '') + '</div></div>' +
    '<div class="stat"><div class="k">' + fcgTogether(copies) + '<button class="help" data-h="fcg_mc">?</button></div><div class="v">' + (mc ? (mc.p * 100).toFixed(0) + '%' : '-') + '</div><div class="d">the green slabs together, bought ' + fcgDiscWord(I.disc) + ' under</div></div>' +
    '<div class="stat"><div class="k">Fees assumed</div><div class="v">' + (FCG.fee * 100).toFixed(1) + '% + ' + fmtMoneyPlain(I.ship) + '</div><div class="d">eBay’s fee and your eBay Shipping Fee (in the buy price)</div></div></div>';
  { // what is listed (2026-12-20): the slabs of the kinds that are on, that clear the other minimums
    const st = fcgKindStats(I), rest = fcgMinWord(Object.assign({}, I, {minroi: 0}));
    s += '<p class="dim fcg-minnote">Listed: only the slabs of the kinds that are on' + (st ? ' - ' + st.nOn + ' of ' + st.n + ', ' + (I.kmode === 'hand' ? 'ticked by hand' : 'by your minimums (chance of profit ' + Math.round(I.kminp * 100) + '%+, predicted ROI ' + (Math.round(I.kminroi * 1000) / 10) + '%+ ' + (I.h ? 'over ' + unit : 'with no hold') + ')') : '') +
      ' <button type="button" class="linkbtn fcg-kinds-open">Kinds…</button>' + (rest ? ' - with ' + esc(rest) + ' (the minimums in Your plan; 0 = none)' : '') + '.' + (I.kmode !== 'hand' && (I.kminroi > 0 || I.kminp > 0) ? ' A longer hold or buying deeper under turns more kinds on.' : '') + '</p>';
  }
  box.innerHTML = s;
}
const fcgLevelWhy = L => L.now === 'red' ? 'the graded index is at or below the average of its 12 months before' : L.now === 'green' ? 'above its 12-month average, not overheated, enough clean lines'
  : 'above its 12-month average, but ' + (L.hot && L.few ? 'overheated and few clean lines' : L.hot ? 'overheated' : 'few clean lines');
function fcgRegime() {
  fcgKindsPaint();                                         // the pane's Kinds line follows the same boxes and the data
  const box = $('fcg-regime'); if (!box) return;
  const D = fcgDoc(), I = fcgInputs(), fee = fcgFee();
  if (!D) { box.textContent = GR.doc ? 'The graded model is not in this build yet.' : 'Waiting for the graded data…'; return; }
  const L = D.level, lv = L.now, th = L.th || {}, mo = L.months || {}, num = v => Number(v || 0).toLocaleString('en-US');
  const dsc = NAV.gm === 'rc' ? (+FCG_IN.rdisc || 0) / 100 : I.disc;   // the % under the pane shows: Recording's own there
  const be = fcgBreak(dsc, fee), dw = fcgDiscWord(dsc), unit = fcgUnit(I.h), mid = D.qs.indexOf(0.5), roi0 = (1 - fee) / (1 - dsc) - 1;
  const line = ({g, name}) => { const t = D.tables[I.h + '|' + lv + '|' + g];
    if (!t) return '<tr><td>' + name + '</td><td class="num" colspan="2"><span class="dim">too few cases</span></td></tr>';
    const c = fcgChance3(D, t, be);
    return '<tr title="' + esc(num(t.n) + ' cases in ' + t.nm + ' ' + lv + ' months') + '"><td>' + name + '</td><td class="num">' + fcgPct(t.q[mid], 0) + '</td><td class="num">' + (c[0] * 100).toFixed(0) + '%</td></tr>'; };
  const segs = (L.segs || []).filter(x => /^(Modern|Contemporary)/.test(x[0]) && x[1] != null).map(x => esc(x[0].replace('PSA below 10', 'below 10')) + ' ' + fcgPct(x[1], 0)).join(' · ');
  const why = fcgLevelWhy(L);
  box.innerHTML = '<p><b class="fc-light fc-light-' + lv + '">' + lv.charAt(0).toUpperCase() + lv.slice(1) + '</b> <b>' + why.charAt(0).toUpperCase() + why.slice(1) + '.</b> The graded index stands <b>' + fcgPct(L.vs12) + '</b> against the average of its 12 months before (' + fcgPct(L.mom1) + ' last month). ' +
    'Heat score <b>' + (L.heat == null ? '-' : L.heat.toFixed(2)) + '</b> (' + (th.heat || 0.7).toFixed(2) + ' or more is hot). <b>' + num(L.n_pass) + ' of ' + num(L.n_gated) + '</b> busy seasoned PSA lines pass the line rules (' + (L.share == null ? '-' : Math.round(L.share * 100) + '%') + '; under ' + Math.round((th.share || 0.4) * 100) + '% is few). ' +
    'Since 2022: green in ' + (mo.green || 0) + ' months, amber in ' + (mo.amber || 0) + ', red in ' + (mo.red || 0) + ' — so ' + (lv !== 'red' ? 'the plan may buy, with ' + lv + ' months’ odds' : 'the plan buys nothing while “Buy only when the market is green or amber” is on') + '.</p>' +
    ((L.beyond || []).length ? '<p><b>No Chance for ' + esc(L.beyond.map(x => x[0]).join(' and ')) + ' lines:</b> ' + esc(fcgBeyondWord(D)) + '. The past has no case like that, so those slabs show “beyond history” and get no money.</p>' : '') +
    (segs ? '<p class="dim">The newer segments over 3 months (a line is “its part of the market ran” while its segment is up ' + Math.round((th.seg || 0.221) * 100) + '%+): ' + segs + '.</p>' : '') +
    (I.h === 0 ? '<p class="dim"><b>No hold:</b> sold on eBay at Card Ladder’s price the day it is bought, so the price does not move and there is nothing to look back on. Bought ' + dw + ' under (the shipping in the buy price), every slab returns <b>' + fcgPct(roi0) + '</b> on the money it takes, after eBay’s fee and the shipping' + (roi0 > 1e-9 ? '' : ' - no profit') + '. Pick a hold to see the market’s odds.</p>' :
    '<p class="dim">What each kind of line did after ' + (lv === 'amber' ? 'an' : 'a') + ' ' + lv + ' month, 2022 on, bought the month after and held ' + unit + ': the middle move, and how often one bought ' + dw + ' under (the shipping in the buy price) netted a profit.</p>' +
    '<div class="pctbox fc-box"><table><thead><tr><th>Line</th><th class="num">Move</th><th class="num" title="a slab bought ' + dw + ' under its standard price, less the shipping: how often it netted a profit">' + dw + ' under</th></tr></thead><tbody>' +
    fcgKindList().filter(k => k.k !== 'unk').map(line).join('') + '</tbody></table></div>') +
    '<p class="dim">Passes / fails only its own rule / its part of the market ran = Modern / Contemporary PSA lines; Vintage and Classic / Mid Era = those eras’ PSA lines; busy = 10+ sales in the month, thin = 3–9. <button type="button" class="linkbtn fcg-kinds-open">Kinds…</button> has each kind’s chance, ROI and how many slabs sold. One fall (2022-23) and one rise (2024-26) are behind every figure: read them as upper bounds.</p>' +
    '<p class="dim">Model ' + esc(D.model || '') + ', data month ' + esc(D.month || '') + ', built ' + esc((D.t || '').replace('T', ' ').replace('Z', ' UTC')) + ', ' + num(D.n_ranked) + ' Card Ladder lines (card × grade) with a standard price read' + (D.n_beyond ? ' (' + num(D.n_beyond) + ' of them beyond history: no Chance)' : '') + ', from the ' + num(D.n_cards) + ' cards Card Ladder has read. Every PSA and CGC grade is its own line.</p>';
}
function fcgMeta() {
  const m = $('meta-fcg'); if (!m) return;
  const D = fcgDoc();
  const md = typeof fcgMode === 'function' ? fcgMode() : 'fc';
  m.textContent = md === 'rc' ? 'Forecast · graded cards (PSA and CGC) · Recording: the slabs you recorded at a card show, best to buy first - green: buy it with the capital left; Yes: you bought it at your price; No: the vendor wanted more (it goes to the bottom)'
    : md === 'pl' ? 'Forecast · graded cards (PSA and CGC) · Purchases: the slabs you bought (marked Yes on Recording), what you paid and what they are expected to make; Record Purchases keeps them on History'
    : md === 'hi' ? 'Forecast · graded cards (PSA and CGC) · History: Recorded Purchases, Pre-Sales Spotcheck (the green rows you sent, looked back) and Sell check. How the plan did in the past months is on Forecasting: How the model did'
    : 'Forecast · graded cards (PSA and CGC) · which slabs to buy at a vendor and sell on eBay, every slab Card Ladder prices assumed for sale; the Chance of profit follows the market’s level (green / amber / red), the kind of line and the hold' + (D ? ' · ' + D.model : '');
}
// the cells
const fcgM = v => v == null ? '<span class="dim">-</span>' : fmtMoney(v);
function fcg2(cl, pc, clTip, pcTip, r) {                  // a two-line cell: Card Ladder on top, PriceCharting (reference) under it
  const clw = r[75] === 'pending' ? '<span class="dim">pending</span>' : r[75] === 'no match' ? '<span class="dim">no match</span>' : cl;
  return '<td class="num fcg2"><span title="' + esc(clTip) + '"><i>CL</i> ' + clw + '</span><span title="' + esc(pcTip) + '"><i>PC</i> ' + pc + '</span></td>';
}
function fcg1(v, tip, r) {                                  // a Card Ladder-only cell
  const w = r[75] === 'pending' ? '<span class="dim">pending</span>' : r[75] === 'no match' ? '<span class="dim">no match</span>' : v;
  return '<td class="num" title="' + esc(tip) + '">' + w + '</td>';
}
// Card Ladder's value beside the standard price (decision 1, 2026-11-05: "show Card Ladder’s value beside it, flagged when
// they disagree" by 25% or more). At its top confidence the value is the last sale.
function fcgClv(r) {
  const v = r[68], s = r.fcS; if (v == null || s == null) return '';
  const off = v / s - 1, far = Math.abs(off) >= 0.25;
  return far ? ' <span class="fcg-clv" title="' + esc('Card Ladder’s value ' + fmtMoneyPlain(v) + (r[82] ? ' (confidence ' + r[82] + ' of 5)' : '') + ' is ' + Math.round(Math.abs(off) * 100) + '% ' + (off > 0 ? 'above' : 'below') + ' the standard price - at its top confidence the value is just the last sale, so one odd copy can move it. Check the recent sales before you pay.') + '">≠CLV</span>' : '';
}
// a row's cells by name (Recording and Planning use the same ones in their own order, with their own columns between)
function fcgCells(r, I) {
  const k = r[0] + '|' + esc(r[50]), c = (GR.doc.cards || {})[String(r[0])] || {}, d = r.fcD != null ? r.fcD : I.disc;
  const pcDown = r[67] != null ? String(r[43] || '').startsWith('down:') : (r[69] || [])[2] === 'down';   // a half grade priced one grade down on the PriceCharting side (2026-11-14)
  const pcFrom = (r[67] != null ? 'PriceCharting’s price of this grade today' : 'PriceCharting’s price of this grade last month (none today)') + (pcDown ? ' - rounded down (↓): PriceCharting has no price of its own for this half grade, so the whole grade below’s' : '') + ' - shown for reference; the chance and the money use Card Ladder’s';
  const sw = r[80] || [], clFrom = 'The standard price: the middle (Hodges-Lehmann) of Card Ladder’s ' + (sw[1] || '') + ' sales of this grade in the ' + (sw[0] || 30) + ' days to the card’s Card Ladder read' + (sw[2] ? ' (' + grDay(sw[2]) + ')' : '') + '. ' + (r[68] != null ? 'Card Ladder’s value: ' + fmtMoneyPlain(r[68]) + (r[82] ? ' (confidence ' + r[82] + ' of 5)' : '') + '.' : 'No Card Ladder value for it.');
  const onVal = r[68] > 0 && r.fcVal === r[68];
  const dg = r.fcDg != null ? r.fcDg : d, cut = r.fcGo != null && r.fcS > 0 && r.fcGo < r.fcS * 0.9995;   // the going price is under the standard price
  const buyTip = (onVal ? 'Card Ladder’s value ' + fmtMoneyPlain(r.fcVal) : 'Card Ladder’s standard price (it gives no value for this grade)') + ' x (1 - ' + fcgDiscWord(r.fcDv != null ? r.fcDv : d) + ') - ' + fmtMoneyPlain(I.ship) + ' shipping: the most to pay the vendor.' +
    ((onVal || cut) && r.fcS != null ? ' Against the ' + (cut ? 'going price of ' + fmtMoneyPlain(r.fcGo) + ' (what it is assumed to sell for today: the standard price ' + fmtMoneyPlain(r.fcS) + ', lowered - hover “sells ~” under it)' : 'standard price of ' + fmtMoneyPlain(r.fcS) + ' (the middle of the recent sales)') + ' that is ' + fcgDiscWord(dg) + ' under - what the Chance, the Net and the ROI are read at.' : '');
  const pcSold = r[76] && r[16] != null ? '~' + fmtInt(r[16]) : r[16] == null && (r[69] || [])[2] === 'not_read' ? '<span class="dim">not read</span>' : r[16] == null ? '<span class="dim">-</span>' : fmtInt(r[16]);
  return {flag: '<td class="gflc">' + (r[42] ? '<button class="gflag on" data-k="' + k + '" title="' + esc('Your flag: ' + r[42] + '. Click to change it or take it off.') + '">⚑ ' + esc(r[42]) + '</button>' : '<button class="gflag" data-k="' + k + '" title="Flag this row with a reason - the same flags as the PriceCharting tab’s graded rows">⚐</button>') + '</td>',
    review: (!c.pid ? '<td><span class="dim" title="Review puts PriceCharting’s card beside Card Ladder’s - this card has no Card Ladder card yet">-</span></td>'
      : '<td><button class="rvb grvb' + (r[41] === 1 ? ' same' : r[41] === 0 ? ' diff' : '') + '" data-k="' + k + '" title="Compare PriceCharting’s card with Card Ladder’s">Review</button></td>'),
    trend: '<td><button class="tbtn gtbtn" data-k="' + k + '" title="This slab month by month: Card Ladder’s price and sales of the grade, PriceCharting’s beside them">Trend</button></td>',
    name: '<td class="fcr-nm">' + esc(r[1]) + '<br><span class="dim">' + esc(String(r[2] || '').replace(/^Pokemon /, '')) + (r[3] ? ' · #' + esc(r[3]) : '') + '</span></td>',
    grade: '<td><b>' + esc(r[25]) + '</b></td>',
    std: fcg2(fcgM(r.fcS) + fcgClv(r) + fcgPkTag(r) + fcgGoTag(r) + fcgOldTag(r), fcgM(r.fcSc) + (pcDown && r.fcSc != null ? '<sup class="gdown">↓</sup>' : ''), clFrom, pcFrom, r),
    buy: fcg1(fcgM(r.fcB) + (onVal ? '<span class="fcg-rng">CLV ' + fcgM(r.fcVal) + '</span>' : ''), buyTip, r),
    sold: fcg2(r[37] == null ? '<span class="dim">-</span>' : fmtInt(r[37]), pcSold, 'Card Ladder’s sales of this grade last month' + (r[81] != null ? ' (' + fmtInt(r[81]) + ' in the 12 months to its read)' : ''), 'PriceCharting’s recorded sales of this grade and grader last month' + (r[76] ? ' (an estimate: its list of sales does not reach back to the start of the month)' : '') + ' - reference', r),
    chance: fcgChanceCell(r, I),
    st: fcgWkCells(r), ak: fcgAkCellHtml(r),
    bb: r.fcBB == null ? '<td class="num"><span class="dim" title="No chance, so no place in the buy order">-</span></td>'
      : '<td class="num" title="' + esc('Best to Buy: number ' + r.fcBB + ' in the buy order - ' + (I.order === 'chance' ? 'Buy first is on Best chance of profit: the Chance of profit (to the whole percent, ' + Math.round(r.fcP) + '% here) first, then the tie-breaker (the card’s other grades rose more than this one, a clean month of sales), then the higher price' : 'Buy first is on Most money: the predicted return on the money it takes first (Net ÷ the price plus the shipping: ' + (fcgMoney(r) == null ? '-' : fcgPct(fcgMoney(r))) + '), then the Chance of profit (to the whole percent), then the tie-breaker (the card’s other grades rose more than this one, a clean month of sales), then the higher price') + '. The order the plan spends in; the green rows are the ones the money reaches.') + '"><b>' + r.fcBB + '</b></td>',
    bc: r.fcBC == null ? '<td class="num"><span class="dim" title="No chance, so no place">-</span></td>'
      : '<td class="num" title="' + esc('Best Chance: place ' + r.fcBC + ' by Chance alone' + (r.fcBCn > 1 ? ', shared by ' + r.fcBCn + ' slabs at ' + Math.round(r.fcP) + '% (the model sees them as equally good)' : '')) + '">' + r.fcBC + (r.fcBCn > 1 ? '<span class="dim">=</span>' : '') + '</td>',
    qty: '<td class="num">' + (r.fcQ ? '<b>' + r.fcQ + '</b>' : r.fcDup ? '<span class="dim" title="' + esc('The same Card Ladder line as ' + (r.fcDup[1] || 'another row') + ' (two PriceCharting names on one Card Ladder page, the same grade): one slab, counted once' + (r.fcDup.fcQ > 0 ? ' - that row holds the buy' : '')) + '">=</span>' : '<span class="dim">—</span>') + '</td>',
    net: fcg1(r.fcN == null ? '<span class="dim">-</span>' : fcgMoneyS(r.fcN) + fcgRngS(r.fcNl, r.fcNh, fcgMoneyS), 'Predicted net per copy: ' + (cut ? 'the going price ' + fmtMoneyPlain(r.fcGo) : 'Card Ladder’s standard') + ' x ((1 + the middle return of lines like it at this market level) x (1 - eBay’s fee) - (1 - ' + fcgDiscWord(dg) + ')), after eBay’s fee and the shipping. The middle: half of such lines did better, half worse.' + fcgRngTip(r.fcNl, r.fcNh, fcMoney2, I), r),
    roi: fcg1(r.fcR == null ? '<span class="dim">-</span>' : fcgPct(r.fcR / 100) + fcgRngS(r.fcRl, r.fcRh, v => fcgPct(v / 100)), 'Net ÷ (buy price + shipping): the return on all the money the slab takes, over the hold, at the middle outcome of lines like it.' + fcgRngTip(r.fcRl, r.fcRh, v => fcgPct(v / 100), I), r)};
}
// the slab's own range, under the Net and the ROI (2026-12-10; Range covers in Your plan)
const fcgRngS = (lo, hi, f) => lo == null || hi == null ? '' : '<span class="fcg-rng">' + f(lo) + ' to ' + f(hi) + '</span>';
const fcgRngTip = (lo, hi, f, I) => lo == null || hi == null ? '' : ' Under it, the slab’s own range: of past slabs like it, ' + fcgRngWord((I && I.rng) || 0.9) + ' - here ' + f(lo) + ' to ' + f(hi) + '. Above the top is a win, not a miss. Range covers in Your plan sets how much it holds.';
function fcgRow(r) {
  const x = fcgCells(r, FCG.I);
  return x.flag + x.review + x.trend + x.name + x.grade + x.std + x.buy + x.sold + x.st + x.ak + x.chance + x.bb + x.bc + x.qty + x.net + x.roi + fcgPcx(r).join('');
}
function fcgFlagWords(f) {                                 // a row's flags in words (doc.fc.sig)
  const F = FCG_F, o = [];
  if (f & F.ext) o.push('extended (up 16%+ last month, or 28%+ above its own 6-month average)');
  if (f & F.fall) o.push('still falling (down 7%+ last month, or the month’s second half 7% under its first)');
  if (f & F.seg) o.push('its segment (era × PSA 10 / below 10) is up 22%+ in 3 months');
  if (f & F.noprice) o.push('under 3 sales in each of the last two months, so its rules cannot be read');
  else if (f & F.prev) o.push('read from the month before last (under 3 sales last month)');
  if (f & F.proxy) o.push('no release date on file: its age is taken from its era or its first sale');
  if (f & F.beyond) o.push('beyond the history: its era has risen more in 3 months than any era did in the months behind the odds');
  return o;
}
const fcgExtTip = g => 'Extended: its price is up 16%+ on last month, or 28%+ above its own 6-month average. ' +
  (fcgKindNewer(g) ? 'In Modern and Contemporary such lines made clearly less over the next 3 months; it is one of the three rules, so it is already in the Chance.' : fcgKindOlder(g) ? 'In the older eras this has not separated good buys from bad, so it does not change the Chance; shown as a warning.' : 'Shown as a warning; it does not change this line’s Chance.') +
  ' “Extended” means not now, not never: the effect was gone three months after the flag.';
function fcgChanceCell(r, I) {
  const D = fcgDoc(), d = r.fcDg != null ? r.fcDg : r.fcD != null ? r.fcD : I.disc, cut = r.fcGo != null && r.fcS > 0 && r.fcGo < r.fcS * 0.9995;   // d: under the going price (g105)
  if (D && r.fcS != null && (r.fcF || 0) & FCG_F.beyond) return '<td class="num"><span class="fcg-warn" title="' + esc('No Chance: this line’s era has risen more in 3 months than any era did in the months the odds were measured on (' + fcgBeyondWord(D) + '). The past has no case like it, so the model gives no figure. It comes back by itself once the run cools.') + '">beyond history</span></td>';
  if (r.fcP == null || !D) return '<td class="num"><span class="dim" title="' + esc(r.fcS == null ? 'No Card Ladder standard price for this grade: fewer than 3 sales in the 90 days to the card’s read' : 'No score for this line in this build of the graded data') + '">no score</span></td>';
  if (r.fcT && r.fcT.h0) return '<td class="num fcg-ch" title="' + esc('No hold: sold on eBay at its going price the day it is bought, so no price move. Bought ' + fcgDiscWord(d) + ' under' + (cut ? ' the going price of ' + fmtMoneyPlain(r.fcGo) : '') + ', it nets ' + fcMoney2(r.fcN) + ' after eBay’s fee and the shipping (' + fcgPct(r.fcR / 100) + ' on the money it takes): ' + (r.fcP >= 100 ? 'a profit for certain, so 100%.' : 'no profit, so 0%.') + ' The 85% cap is for forecasts.') + '">' + r.fcP.toFixed(0) + '%<span class="fcg-rng">no hold</span></td>';
  const lv = fcgLevel(D), t = r.fcT, own = D.tables[I.h + '|' + lv + '|' + r.fcG] === t, fw = fcgFlagWords(r.fcF || 0), cap = Math.round(fcgCap(D) * 100);
  const tip = 'Chance of profit. This line: ' + (fcgCellLong(r.fcG) || 'not placed') + (fw.length ? ' - ' + fw.join('; ') : '') + '. How often such lines made money (broke even or better) over ' + I.h + ' month' + (I.h > 1 ? 's' : '') + ' after ' + (lv === 'amber' ? 'an' : 'a') + ' ' + lv + ' month, 2022 on (' +
    Number(t.n).toLocaleString('en-US') + ' cases in ' + t.nm + ' months' + (own ? '' : ': too few of its own kind, so this level’s seasoned PSA lines together') + '), bought the month after ' + fcgDiscWord(d) + ' under' + (cut ? ' (here: under the going price of ' + fmtMoneyPlain(r.fcGo) + ', not the standard ' + fmtMoneyPlain(r.fcS) + ')' : '') + ': ' + r.fcP.toFixed(0) + '%' + (Math.round(r.fcP) >= cap ? ' (the most shown)' : '') + '.';   // the chance's own range (the months drawn again) went 2026-12-11: How the model did is the check on the chances
  return '<td class="num fcg-ch" title="' + esc(tip) + '">' + r.fcP.toFixed(0) + '%' + ((r.fcF || 0) & FCG_F.ext ? '<span class="fcg-warn" title="' + esc(fcgExtTip(r.fcG)) + '">extended</span>' : '') + '</td>';
}
/* THE MONTH'S LIST TO THE COLLECTOR (2026-12-19, "Will it sell?" - Brett: "Maybe we can have the collector prioritize all of the
   cards that are in the forecasting list for a given month or for the current month. And therefore the collector's priorities will
   change every subsequent month ... see how many of them sold at or above my selling price, as well as how many did not"). Once a
   day, and again when the hold changes, the page sends the slabs that clear Your plan - the bar, the price band, the minimums
   (ROI, net, sales last month and in 12 months), the Grading ticks and the filter buttons; no slab kept out, no line beyond the
   history -, best to buy first, the first FCG_WATCH_N (one per Card Ladder line). The collector keeps each month's list (a line
   keeps the price and figures of its FIRST day on it), follows its copies on eBay, has its cards read first on Card Ladder each
   night, and History › Sell check scores it - at the slab's GOING price since g105 (2026-12-22), the price it is expected to
   sell at. Not from a page without the key, nor while the Kept out list shows. */
const FCG_WATCH_N = 400, FCG_WATCH_PART = 40;
function fcgWatchList(I) {
  const out = [], seen = new Set();
  for (const r of FCG.rows || []) {                       // Your plan's rows, best to buy first (fcgOrderBy)
    if (out.length >= FCG_WATCH_N) break;
    if (r.fcP == null || r.fcS == null || r.fcP < I.minp * 100 - 1e-9 || !fcgRowMinOk(r, I) || ((r.fcF || 0) & FCG_F.beyond) || fcgSus(r) || !grPass(r, GF.fc)) continue;
    const lk = fcgLineKey(r); if (seen.has(lk)) continue; seen.add(lk);
    out.push([r[0], r[24], r[50], Math.round((r.fcGo != null ? r.fcGo : r.fcS) * 100) / 100, Math.round(r.fcP * 10), r[37] || 0, r[81] || 0, r.fcST == null ? null : Math.round(r.fcST * 10), r.fcBB || 0]);
  }
  return out;
}
function fcgWatchSoon() {
  if (typeof HKEY === 'undefined' || !HKEY || (typeof SHELL !== 'undefined' && SHELL) || FCG_SUS.on || !GR.doc || !fcgDoc() || !FCG.rows || !FCG.rows.length) return;
  const I = FCG.I || fcgInputs(), tag = fcgToday() + '|' + I.h;
  if (grLS('fcg-gwatch-day', '') === tag || FCG.gwBusy) return;
  clearTimeout(FCG.gwT); FCG.gwT = setTimeout(() => fcgWatchSend(tag, I), 4000);
}
async function fcgWatchSend(tag, I) {
  const L = fcgWatchList(I); if (!L.length || FCG.gwBusy) return;
  FCG.gwBusy = true;
  const id = Date.now(), n = Math.ceil(L.length / FCG_WATCH_PART), m = fcgToday().slice(0, 7);
  try {
    for (let k = 0; k < n; k++) await alSend({type: 'gwatch', t: nextT(), m, h: I.h, id, k, n, s: L.slice(k * FCG_WATCH_PART, (k + 1) * FCG_WATCH_PART)});
    grSave('fcg-gwatch-day', tag);
  } catch (e) { /* tried again the next time Forecasting is drawn */ }
  FCG.gwBusy = false;
}
// a row's line in a few words (Recording and Purchases: the Line column; it was Rank until 2026-11-23)
function fcgLineCell(g, f, tb) {
  if (g == null) return '<td class="num"><span class="dim" title="No reading for this line in this build of the graded data">-</span></td>';
  const fw = fcgFlagWords(f || 0), F = FCG_F;
  const tip = 'This line is ' + (fcgCellLong(g) || 'not placed') + (fw.length ? ' - ' + fw.join('; ') : '') + '.' + (tb != null ? ' Tie-breaker ' + Math.round(tb * 100) + ' of 100 inside its month and segment (the card’s other grades rose more than this one, a clean month of sales): the order among slabs with the same Chance.' : ' No tie-breaker: no price last month.');
  return '<td class="num fcg-ln" title="' + esc(tip) + '">' + esc(fcgCellWord(g) || '-') + ((f || 0) & F.beyond ? '<span class="fcg-warn">beyond history</span>' : '') + '<span class="fcg-rng">' + fcgBusy(g) + (tb != null ? (fcgBusy(g) ? ' · ' : '') + 'tie ' + Math.round(tb * 100) : '') + '</span>' + ((f || 0) & F.ext ? '<span class="fcg-warn" title="' + esc(fcgExtTip(g)) + '">extended</span>' : '') + '</td>';
}
const fcgMoneyS = v => '<span class="' + (v < 0 ? 'down' : v > 0 ? 'up' : '') + '">' + (v < 0 ? '−' : v > 0 ? '+' : '') + fmtMoneyPlain(Math.abs(v)) + '</span>';
// Only Hits (2026-11-04, Brett: "under forcasting graded and record graded maybe have a "Only Hits" button to only show
// the listings with the green tinted pastel color"): one switch for Forecasting and Recording, in the filter-button bar
// (so it moves with it; not on Planning). The plan is worked out on every row on view first - the filters steer the money
// as before - and then only its green rows are drawn.
const FCG_HITS = {on: !!grLS('fcg-hits', false)};
$('fcg-gmode').insertAdjacentHTML('afterbegin', '<button type="button" class="gm2 gtb fcg-hits" id="fcg-hits" title="On = show only the green rows: the slabs the plan buys with the capital (Recording: the open slabs it would buy with what is left). The plan is worked out on every row the other filters leave, then only its buys are listed.">Only Hits <span class="dim" id="fcg-hits-n"></span></button>');
{ const pt = grPaintTerms; grPaintTerms = function (F) {   // the switch sits first in the row of filter buttons (kept out of their redraw, like Grading); Add to Pre-Sales Spotcheck right after it
  const b = $('fcg-hits'), box = $('fcg-gm-terms'), sw = document.querySelector('.fcg-spotw');
  if (b && box && box.contains(b)) box.parentNode.insertBefore(b, box);
  if (sw && box && box.contains(sw)) box.parentNode.insertBefore(sw, box);
  const out = pt.apply(this, arguments);
  if ((F || GF.pc) === GF.fc && b && box && !box.hidden) { box.insertBefore(b, box.firstChild); if (sw) b.after(sw); }
  return out;
}; }
// Kept out (it was "Suspect prices", 2026-12-09, until g105): the button beside Only Hits - on = the Forecasting table lists
// the slabs kept out (a suspect price with a sign the history cannot test; and only those: nothing is planned on them),
// off = they are not listed. Forecasting only. The other suspect prices are in the list itself, tagged.
$('fcg-hits').insertAdjacentHTML('afterend', '<button type="button" class="gm2 gtb fcg-susb" id="fcg-susb" title="A suspect price is tagged and stays in the recommendations at a lower selling price - unless one of its signs is one the history cannot test yet (copies sitting unsold on eBay under the price, the same slab sold again for less): those slabs are kept out. On = list them, each with its reasons; off = back to the recommendations.">Kept out <span class="dim" id="fcg-sus-n"></span></button>');
{ const pt2 = grPaintTerms; grPaintTerms = function (F) {  // kept out of the buttons' redraw, like Only Hits; it sits right after it
  const b = $('fcg-susb'), box = $('fcg-gm-terms'), h = $('fcg-hits');
  if (b && box && box.contains(b)) box.parentNode.insertBefore(b, box);
  const out = pt2.apply(this, arguments);
  if ((F || GF.pc) === GF.fc && b && h && box && box.contains(h)) h.after(b);
  return out;
}; }
function fcgSusPaint() { const b = $('fcg-susb'); if (!b) return; b.classList.toggle('on', FCG_SUS.on); $('fcg-sus-n').textContent = '(' + (FCG.nsus || 0).toLocaleString('en-US') + ')'; }
$('fcg-susb').addEventListener('click', () => { FCG_SUS.on = !FCG_SUS.on; fcgSusPaint(); if (GR.doc && fcgMode() === 'fc') tables.fcg.apply(); });
function fcgHitsView(t, id, total, noun, isHit, n) {        // after a table's plan: the green count on the button, and the rows cut to them when on
  $('fcg-hits').classList.toggle('on', FCG_HITS.on); $('fcg-hits-n').textContent = '(' + n + ')';
  if (!FCG_HITS.on) return;
  t.view = t.view.filter(isHit);
  $('count-' + id).textContent = t.view.length.toLocaleString('en-US') + ' hits of ' + total.toLocaleString('en-US') + ' ' + noun;
}
$('fcg-hits').addEventListener('click', () => {
  FCG_HITS.on = !FCG_HITS.on; grSave('fcg-hits', FCG_HITS.on); $('fcg-hits').classList.toggle('on', FCG_HITS.on);
  if (!GR.doc) return;
  if (fcgMode() === 'rc' && tables.fcr) tables.fcr.apply(); else if (fcgMode() === 'fc') tables.fcg.apply();
});
/* ---- Columns (2026-11-04, Brett: "for the forcasting page, reocrindg page, planning page, history page, i want the same
   columns toggle buttomn as the pc tab ... when add you add the rest make sure you have them off"; the eBay columns "leave
   em out"; "have them shared on those 3 in addition to history"). The PriceCharting tab's graded columns the page lacks are
   added at the end of Forecasting's, Recording's and Planning's tables (and of History's recorded-plan slab lists), off at
   first; their headers are copies of the PriceCharting tab's (same ? help, same data-k, so they sort and filter alike) and
   their cells are its own (grRow's). Which columns show is ONE choice for the four pages, kept by column (FCG_COLS:
   'pc:k<data-k>' a PriceCharting column by its own key, 'k:<data-k>', 'l:<label>'), so a column a page does not have is left alone. ---- */
const FCG_PC_OWN = new Set(['1', '16', '37', '18', '19', '20', '21', '22', '23', '42']);   // not copied: PC Card Name, PC / CL sales (in Sold), the eBay six, Flag - and Review / PSA Trend (no data-k): the pages have their own
// The copies go by the PriceCharting header AS IT IS (2026-12-19): until then they went by a fixed count of its columns (53), and
// when that header grew (the CL Cert columns, November) the count no longer fitted and the copies were silently not added at all.
const FCG_PCH = (() => {                                   // the copied headers, by grRow index (a header's place in the row as built: data-ci, else where it stands)
  const ths = [...document.querySelectorAll('#pcv-g thead tr:last-child th')], out = {};
  ths.forEach((src, j) => {
    const i = (src.dataset.ci != null ? +src.dataset.ci : j) - 2, k = src.dataset.k;
    if (i < 0 || k == null || k === 'fav' || FCG_PC_OWN.has(k)) return;
    const th = src.cloneNode(true);
    th.querySelectorAll('.eye, .hlb, .rsz').forEach(x => x.remove());
    ['data-ci', 'draggable', 'style'].forEach(a => th.removeAttribute(a)); th.classList.remove('col-hidden', 'hl', 'sized', 'on', 'resizing', 'dragging');
    const st = th.querySelector('.s'); if (st) st.textContent = '⇅';
    th.classList.add('pcx'); th.dataset.col = 'pc:k' + k; out[i] = th;
  });
  return Object.keys(out).length ? out : null;
})();
const FCG_PCN = document.querySelectorAll('#pcv-g thead tr:last-child th').length - 2;   // grRow's cells (the PriceCharting graded header has two more: Row and the star)
const FCG_PCX = FCG_PCH ? Object.keys(FCG_PCH).map(Number).sort((a, b) => a - b) : [];   // grRow's cells that are copied, in its order
const FCG_TPL = document.createElement('template');
function fcgPcx(r) {                                       // a row's PriceCharting cells, in FCG_PCX order
  if (!FCG_PCH) return [];
  if (!r || r[48] || !GR.doc) return FCG_PCX.map(() => gdash);
  FCG_TPL.innerHTML = '<table><tbody><tr>' + grRow(r) + '</tr></tbody></table>';
  const tds = FCG_TPL.content.querySelector('tr').children;
  if (tds.length !== FCG_PCN) return FCG_PCX.map(() => gdash);   // the row and the header do not agree: dashes, never another column's cell
  return FCG_PCX.map(i => tds[i] ? tds[i].outerHTML : gdash);
}
function fcgAddPcHeads(rootSel, store, ins) {              // the copies onto a table's header (before makeTable); a saved column order keeps its place
  if (!FCG_PCH) return;
  const row = document.querySelector(rootSel + ' thead tr:last-child'), n0 = row.children.length;
  FCG_PCX.forEach(i => row.appendChild(FCG_PCH[i].cloneNode(true)));
  // a saved order from before a column of the page's own came is short by the columns still to be inserted: makeTable's
  // `inserted` moves it next (it was one short before the Trend column; two more before Buyer within hold / eBay copies)
  const pend = (ins || []).filter(q => !localStorage.getItem('cols-' + store + '-v' + q.v)).reduce((a, q) => a + (q.reset ? 0 : q.n), 0);
  const sv = grLS('order-' + store, null), n1 = n0 - pend;
  if (Array.isArray(sv) && sv.length === n1) grSave('order-' + store, sv.concat([...Array(row.children.length - n0).keys()].map(k => n1 + k)));
}
const fcgColText = th => { const tn = [...th.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()); return (tn ? tn.textContent : th.textContent).replace(/[⇅?]/g, '').trim(); };
const fcgColKey = th => th.dataset.col || (th.classList.contains('rn') ? 'row' : th.dataset.k ? 'k:' + th.dataset.k : 'l:' + fcgColText(th));
const FCG_COLS = grLS('fcg-cols', null) || {};             // the shared choice: key -> 1 hidden / 0 shown (a key never set: shown, except the PriceCharting ones)
const FCG_TABLE_ROOT = {fcg: '#fcg-main', fcr: '#fcr-main', fcp: '#fcp-main'};
let FCG_COLS_LOCK = false;
const fcgColHidden = key => FCG_COLS[key] === 1 || (FCG_COLS[key] == null && /^pc:/.test(key));
function fcgColsTake(id, hidden) {                         // a table's eyes / Columns… into the shared choice
  if (FCG_COLS_LOCK) return;
  document.querySelectorAll(FCG_TABLE_ROOT[id] + ' thead tr:last-child th').forEach(th => { FCG_COLS[fcgColKey(th)] = hidden.has(+th.dataset.ci) ? 1 : 0; });
  grSave('fcg-cols', FCG_COLS);
}
function fcgColsApply(id) {                                // the shared choice onto a table (when it is shown)
  const t = tables[id]; if (!t) return;
  const hide = [...document.querySelectorAll(FCG_TABLE_ROOT[id] + ' thead tr:last-child th')].filter(th => fcgColHidden(fcgColKey(th))).map(th => +th.dataset.ci);
  FCG_COLS_LOCK = true; try { t.setHidden(hide); } finally { FCG_COLS_LOCK = false; }
}
function fcgColsSeed(id) {                                 // the first time: this table's own choices so far become the shared ones (the copies off)
  if (localStorage.getItem('fcg-cols') != null) return;
  let hid = []; try { hid = JSON.parse(localStorage.getItem('hide-' + id) || '[]'); } catch (e) {}
  document.querySelectorAll(FCG_TABLE_ROOT[id] + ' thead tr:last-child th').forEach(th => { const k = fcgColKey(th); if (FCG_COLS[k] == null && !/^pc:/.test(k)) FCG_COLS[k] = hid.includes(+th.dataset.ci) ? 1 : 0; });
  grSave('fcg-cols', FCG_COLS);
}
// the copied headers' ? buttons (help.js bound the page's own before these existed)
$('fcg').addEventListener('click', e => { const hb = e.target.closest('th.pcx button.help, .al-now button.help, .fcg-spotw button.help'); if (hb) { e.stopPropagation(); e.preventDefault(); openHelp(hb.dataset.h); } }, true);
// the table: the PriceCharting tab's machinery (eyes, highlight, names, drag, Columns…, Filters…)
const FCG_RANGES = ['fcS', 'fcSc', 'fcB', 16, 37, 'fcP', 'fcN', 'fcR', 'fcBW', 'fcBM', 'fcAK'];
const FCG_LABELS = {fcS: 'Standard CL $', fcSc: 'PC price $ (reference)', fcB: 'Buy price $', 16: 'Sold PC (last mo)', 37: 'Sold CL (last mo)', fcP: 'Chance of profit %', fcN: 'Net $', fcR: 'ROI %', fcBW: 'Buyer within a week %', fcBM: 'Buyer within a month %', fcAK: 'eBay copies at or under'};
const FCG_INS = [{v: 'noplus', at: 2, n: -1}, {v: 'best', at: 10, n: 2}, {v: 'trend', at: 4, n: 1}, {v: 'sell', at: 10, n: 2}, {v: 'week', at: 11, n: 1}];   // the + column went, Best to Buy / Best Chance came after Chance (2026-11-05), Trend after Review (2026-12-19), Buyer within hold / eBay copies after Sold (2026-12-19)
fcgAddPcHeads('#fcg-main', 'fcg', FCG_INS);
tables.fcg = makeTable('fcg', {rows: () => fcgRows(), noun: 'graded rows', ranges: FCG_RANGES, labels: FCG_LABELS, defaults: {}, root: '#fcg-main', name: 'Forecast · graded', onCols: h => fcgColsTake('fcg', h), inserted: FCG_INS,   // saved order / widths / highlights move with the columns added (FCG_INS)
  fav: {s: 'pc', k: r => r[0], c: r => r[0]}, key: r => r[0] + '|' + r[50],
  extra: r => grPass(r, GF.fc) && (FCG_SUS.on || !FCG.I || fcgListOk(r, FCG.I)),   // Forecasting lists only the slabs of the kinds that are on, that clear the other minimums (the Kept out list shows every one)
  rowClass: r => r.fcQ ? 'fcg-buy' : FCG_SUS.on ? 'fcg-susrow' : grWrong(r) ? 'grwrong' : grUnsure(r) ? 'grunsure' : '',
  hay: r => [r[1], r[2], r[3], r[25], r[29], r[30], r[53], r[54]].filter(Boolean).join(' '),
  row: fcgRow,
  after: t => {                                         // the plan follows the rows on view; the Buy column is drawn again with it
    if (!FCG.I) return;
    fcgAllocate(t.view);
    fcgWatchSoon();
    if (FCG_SUS.on) { $('fcg-hits').classList.toggle('on', FCG_HITS.on); $('fcg-hits-n').textContent = '(0)'; $('count-fcg').textContent = t.view.length.toLocaleString('en-US') + ' of ' + FCG.rows.length.toLocaleString('en-US') + ' slabs kept out'; }
    else fcgHitsView(t, 'fcg', FCG.rows.length, 'graded rows', r => r.fcQ > 0, FCG.picks.length);
    fcgSusPaint();
    if (t.sortKey === 'fcQ') t.view.sort((a, b) => (a.fcQ - b.fcQ) * t.sortDir);
    const n = t.shown; $('rows-fcg').innerHTML = ''; t.shown = 0; t.renderMore(Math.max(PAGE, n));
    fcgSummary();
  }});
fcgColsSeed('fcg'); fcgColsApply('fcg');
// (the + column and Recording's Looking for list went on 2026-11-05, Brett: "okay we can remove the + column that makes
// sense" - Yes on Recording is how a slab reaches Planning, the star marks the cards to look for; the raw cards keep theirs)
// the plan's boxes: remembered in this browser, every change worked out again
const fcgMode = () => ['rc', 'pl', 'hi'].includes(NAV.gm) ? NAV.gm : 'fc';
function fcgDiscPaint() {                                  // the % under box: Forecasting's own, Recording's starting %, none on Planning
  const m = fcgMode(); $('fcg-disc').value = m === 'rc' ? FCG_IN.rdisc : FCG_IN.disc;
  $('fcg-disc-note').textContent = m === 'rc' ? 'Recording: the % a newly recorded slab starts at - each row has its own % Under box (what the vendor will take). Forecasting keeps its own % under.' : m === 'hi' ? 'History reads Hold for and Range covers here; what was bought keeps the price and % under it was recorded with.' : '';
}
function fcgInputsPaint() {
  const I = FCG_IN;
  $('fcg-cap').value = I.cap; $('fcg-h').value = String(I.h); fcgDiscPaint(); $('fcg-ship').value = I.ship;
  $('fcg-pmin').value = I.pmin; $('fcg-pmax').value = I.pmax; $('fcg-slabs').value = I.slabs || 10;
  $('fcg-minsales').value = I.minsales; $('fcg-minsales12').value = I.minsales12;
  $('fcg-copies').value = I.copies; $('fcg-gate').checked = !!I.gate;
  $('fcg-order').value = I.order === 'chance' ? 'chance' : 'money'; $('fcg-rng').value = String(FCG_RNG_OPTS.includes(+I.rng) ? +I.rng : 90);
  $('fcg').classList.toggle('folded', !!I.fold); document.querySelectorAll('#fcg .fcg-unfold').forEach(b => { b.hidden = !I.fold; });
  if (typeof fcgKindsPaint === 'function') fcgKindsPaint();
  fcgSlabsPaint();
}
function fcgChanged() {
  const I = fcgInputs(), dv = parseFloat($('fcg-disc').value), m = fcgMode();
  Object.assign(FCG_IN, {cap: I.cap, h: I.h, ship: I.ship, pmin: I.pmin, pmax: I.pmax, slabs: I.slabs, minsales: I.minsales, minsales12: I.minsales12, copies: I.copies, gate: I.gate, order: I.order, rng: Math.round(I.rng * 100)});
  if (!isNaN(dv) && m !== 'pl') FCG_IN[m === 'rc' ? 'rdisc' : 'disc'] = Math.round(Math.min(60, Math.max(0, dv)) * 10) / 10;
  if (FCG_SYNC) {                                          // a synced box changed by hand is yours again
    for (const k of Object.keys(FCG_SYNC.vals)) if (FCG_IN[k] !== FCG_SYNC.vals[k]) delete FCG_SYNC.vals[k];
    if (Object.keys(FCG_SYNC.vals).length) grSave('fcg-sync', FCG_SYNC); else { FCG_SYNC = null; try { localStorage.removeItem('fcg-sync'); } catch (e) {} }
    fcgSyncNote();
  }
  fcgInSave();
  fcgGsetSoon();
  fcgSlabsPaint();
  fcgRegime(); if (GR.doc) { tables.fcg.apply(); if (typeof fcrApplyAll === 'function') fcrApplyAll(); }
  if (m === 'hi' && typeof fhgRender === 'function') fhgRender();   // History: its hold and ranges follow the pane
}
$('fcg-side').addEventListener('change', e => { if (e.target.closest('input, select')) fcgChanged(); });
$('fcg-side').addEventListener('input', e => { if (e.target.type === 'number') { clearTimeout(FCG.tm); FCG.tm = setTimeout(fcgChanged, 400); } });
function fcgPlanOut() {                                  // this pane's plan as the phone's Sync from website takes it
  return {capital: FCG_IN.cap, hold: FCG_IN.h, under: FCG_IN.disc, ship: FCG_IN.ship, bar: FCG_IN.minp, slabs: FCG_IN.slabs || 10, gate: !!FCG_IN.gate, minRoi: FCG_IN.minroi, minSales: FCG_IN.minsales, minSales12: FCG_IN.minsales12, order: FCG_IN.order === 'chance' ? 'chance' : 'money', rng: FCG_IN.rng, kmode: FCG_IN.kmode === 'hand' ? 'hand' : 'min', kinds: (+FCG_IN.kt || 0) & 8191};
}
function fcgGsetSoon(now) {                               // the website's plan to the collector, a moment after the last change
  clearTimeout(FCG.gsT);
  FCG.gsT = setTimeout(() => { if (!HKEY) return; alSend({type: 'gset', t: nextT(), src: 'web', v: fcgPlanOut()}).then(() => grSave('fcg-gset-day', fcgToday())).catch(() => {}); }, now ? 50 : 2000);
}
function fcgSyncNote() {
  const n = $('fcg-sync-note'); if (!n) return;
  n.textContent = FCG_SYNC ? 'Synced from the phone' + (FCG_SYNC.t ? ' (its plan of ' + new Date(FCG_SYNC.t).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) + ')' : '') + ' - ' + Object.keys(FCG_SYNC.vals).filter(k => k !== 'rdisc').length + ' box(es); back to the website’s own at midnight.' : '';
}
async function fcgSyncFromPhone() {
  const btn = $('fcg-sync'), note = $('fcg-sync-note');
  if (!HKEY) return favSay('This page has no key for the collector.');
  btn.disabled = true; note.textContent = 'Looking for the phone’s plan…';
  try { await scanFileLoad(true); await scanPoll(); } catch (e) { /* what is known so far */ }
  btn.disabled = false;
  const ph = SCAN.sync.ph;
  if (!ph || !ph.v) { note.textContent = 'No plan from the phone yet: open the app, unlocked, and it sends its Your Plan (or change any box there).'; return; }
  const vals = {};
  for (const [a, b] of Object.entries(FCG_SYNC_MAP)) if (ph.v[a] !== undefined && ph.v[a] !== null) vals[b] = b === 'gate' ? !!ph.v[a] : b === 'order' ? (ph.v[a] === 'chance' ? 'chance' : 'money') : b === 'rng' ? (FCG_RNG_OPTS.includes(+ph.v[a]) ? +ph.v[a] : 90) : b === 'kmode' ? (ph.v[a] === 'hand' ? 'hand' : 'min') : b === 'kt' ? (Math.round(+ph.v[a]) || 0) & 8191 : (b === 'h' ? Math.min(6, Math.max(0, Math.round(+ph.v[a]))) : +ph.v[a]);
  if (vals.disc !== undefined) vals.rdisc = vals.disc;
  const prev = FCG_SYNC ? FCG_SYNC.prev : fcgKept();
  FCG_SYNC = {day: fcgToday(), vals, prev, t: ph.t}; grSave('fcg-sync', FCG_SYNC);
  Object.assign(FCG_IN, vals); fcgInputsPaint(); fcgChanged();
  favSay('Your plan now has the phone’s values - until midnight.');
}
function fcgSyncExpire() {                                 // midnight: the synced boxes go back to what they were
  if (!FCG_SYNC || FCG_SYNC.day === fcgToday()) return;
  const prev = FCG_SYNC.prev || {};
  for (const k of Object.keys(FCG_SYNC.vals)) FCG_IN[k] = prev[k] !== undefined ? prev[k] : FCG_IN_DEFAULT[k];
  FCG_SYNC = null; try { localStorage.removeItem('fcg-sync'); } catch (e) {}
  fcgInputsPaint(); fcgChanged(); fcgSyncNote();
}
setInterval(fcgSyncExpire, 60000);
$('fcg-sync').addEventListener('click', fcgSyncFromPhone);
fcgSyncNote();
if (grLS('fcg-gset-day', '') !== fcgToday()) setTimeout(() => fcgGsetSoon(true), 8000);   // once a day, so the phone always finds the website's plan
/* ---------------- THE KINDS POP-UP (2026-12-20) ----------------
   Brett: "it would make more sense to have the chance and ROI specific to the kind ... we could remove the ROI variable and the
   chance input variable. And then we can have a button called kind. And then it will show a pop-up with all 12 kinds. Next to
   each kind, it will show the chance for that kind as well as the ROI for that kind And the number of cards. At the very top
   of all of the kinds, we can have the ROI variable and the min chance variable. By default, we will have the one at 55 and
   the other at 15% ... it will just automatically toggle the sum of the 12 kinds that meet those variables. If I don't want to
   use those variables, then maybe I could just have the option to click, like select or deselect which of the 12 kinds I
   want to include in the model. And lastly, At the top, I would like to see how many cards I could potentially buy. Out of the
   total number of cards ... it can also show a percent ... add up all of the sales for that lineage that occurred last month
   ... these numbers should also be dependent on some of the other variables" (the price range, the two sales minimums). On
   the mock-up: "make sure that it's typable ... click on the box and then type in my number" and "I didn't know that the 72%
   was chance, and ... the plus 12% was ROI ... make that a little bit more apparent".
   - A kind's Chance and ROI: its odds table at the pane's hold and the market's level, for a slab bought at the pane's
     % under (Recording: its own) - what every slab of the kind shows on Forecasting.
   - Its slabs: Card Ladder's sales last month (r[37]) of its lines, counted once per Card Ladder line, among the lines in
     your pool - a standard price inside Card price between, a grade ticked in Grading, your two sales minimums, not kept
     out for its price (fcgSus). Lines beyond the history have no Chance and are not counted.
   - BY MINIMUMS (the start: 55% and 15%): a kind is on when its Chance and its ROI clear both; each slab is still judged at
     its own price (Recording, the phone), as the bar and the minimum ROI always did.
   - BY HAND: the ticked kinds are on; a slab qualifies when its kind is ticked and its price is at the plan's % under or
     better. Going from By minimums to By hand starts from the kinds the minimums picked.
   Forecasting lists only the slabs of the kinds that are on; Recording gives money only to them; History's replay buys only
   them (By minimums: with the odds as known each month; By hand: the ticked kinds, as each line read that month). The phone
   app has the same pop-up (Show tab); Sync from phone / website carry the mode, the ticks and the two minimums. */
function fcgKindCount(I, D) {                               // the pool and each kind's slabs sold last month (kept until a box, the ticks or the data change)
  const key = [I.pmin, I.pmax, I.minsales, I.minsales12, [...GF.fc.gsel].sort().join(','), D.t, FCG_SUS.v, GR.rows.length].join('|');
  if (FCGK.ckey === key && FCGK.cnt) return FCGK.cnt;
  const seen = new Set(), by = {};
  let all = 0, band = 0, pool = 0;
  for (const r of GR.rows) {
    if (r[48] || r[75] !== 'read') continue;
    const lk = fcgLineKey(r); if (seen.has(lk)) continue; seen.add(lk);
    const n = +r[37] || 0; all += n;
    const std = r[79]; if (std == null || std < I.pmin || std > I.pmax || !GF.fc.gsel.has(r[50])) continue;
    band += n;
    if (!fcgSalesOk(r[37], I) || !fcgSales12Ok(r[81], I) || fcgSus(r)) continue;
    pool += n;
    const sg = fcgSig(D, r); if (!sg) continue;
    const b = by[sg.g] || (by[sg.g] = {n: 0, s: 0, sb: 0});
    b.n++; b.s += n; if (sg.f & FCG_F.beyond) b.sb += n;
  }
  FCGK.ckey = key; FCGK.cnt = {all, band, pool, by};
  return FCGK.cnt;
}
function fcgKindStats(I) {                                  // every kind's chance, ROI, slabs and whether it is on - or null without the model
  const D = fcgDoc(); if (!D || !GR.rows) return null;
  const fee = fcgFee(), be = fcgBreak(I.kd, fee), cnt = fcgKindCount(I, D), lv = fcgReg(D);
  const kinds = fcgKindList().map(k => {
    const t = fcgTab(D, I.h, k.g), ch = t ? fcgChance3(D, t, be)[0] : null, mid = t ? fcgMid(D, t) : null, c = cnt.by[k.g] || {n: 0, s: 0, sb: 0};
    const chance = ch == null ? null : Math.round(ch * 1000) / 10, roi = mid == null || I.kd >= 1 ? null : Math.round(fcgNet(1, mid, I.kd, fee) / (1 - I.kd) * 1000) / 10;   // as a row's fcP and fcR
    const meets = chance != null && chance / 100 >= I.kminp - 1e-9 && roi != null && roi / 100 >= I.kminroi - 1e-9;
    return Object.assign({}, k, {t, chance, roi, lines: c.n, sold: c.s - c.sb, beyond: c.sb, meets, on: I.kmode === 'hand' ? !!((I.kt >> k.g) & 1) : meets, own: !!(t && !t.h0 && D.tables[I.h + '|' + lv + '|' + k.g] === t)});
  });
  return {kinds, all: cnt.all, band: cnt.band, pool: cnt.pool, picked: kinds.reduce((a, k) => a + (k.on ? k.sold : 0), 0), nOn: kinds.filter(k => k.on).length, n: kinds.length, beyond: kinds.reduce((a, k) => a + k.beyond, 0)};
}
function fcgKindMask(st, f) { return st ? st.kinds.reduce((m, k) => m | (f(k) ? 1 << k.g : 0), 0) : 0; }
function fcgShare(a, b) { return !(b > 0) ? '-' : a > 0 && a / b < 0.01 ? (a / b * 100).toFixed(1) + '%' : Math.round(a / b * 100) + '%'; }
function fcgN(v) { return Number(v || 0).toLocaleString('en-US'); }
function fcgKindsPaint() {                                  // the pane's Kinds button and line; the pop-up when it is open
  const b = $('fcg-kinds-btn'), n = $('fcg-kinds-note'); if (!b) return;
  const I = fcgInputs(), st = GR.doc ? fcgKindStats(I) : null;
  b.innerHTML = (st ? '<b>' + st.nOn + ' of ' + st.n + '</b> on' : 'Kinds') + ' &#9662;';
  if (n) n.textContent = (I.kmode === 'hand' ? 'Picked by hand' : 'By minimums: chance of profit ' + Math.round(I.kminp * 100) + '%, predicted ROI ' + (Math.round(I.kminroi * 1000) / 10) + '%') +
    (st ? ' · ' + fcgN(st.picked) + ' slab' + (st.picked === 1 ? '' : 's') + ' sold last month, ' + fcgShare(st.picked, st.pool) + ' of your pool' : '');
  if (fcgKindsShown()) fcgKindsDraw();
  if (typeof fcgSlabsPaint === 'function') fcgSlabsPaint();   // the recommended least follows the kinds that are on (g108)
}
function fcgKindsShown() { return $('bov').classList.contains('open') && !!$('bbody').querySelector('.fcgk'); }
function fcgKindsOpen() {
  $('btitle').textContent = 'Kinds of line';
  $('bbody').innerHTML = '<div class="fcgk">' +
    '<div class="fcgk-top" id="fcgk-top"></div>' +
    '<div class="fcgk-mode" role="group" aria-label="How the kinds are picked"><button type="button" class="zb" data-km="min">By minimums</button><button type="button" class="zb" data-km="hand">By hand</button><button class="help" data-h="fcg_kinds">?</button></div>' +
    '<div class="fcgk-min" id="fcgk-min">' +
      '<label class="fcgk-box"><span>Min chance of profit</span><span class="fcgk-stp"><button type="button" data-kb="minp" data-d="-5" aria-label="Lower the minimum chance">−</button><input type="number" id="fcgk-minp" min="0" max="85" step="1" inputmode="decimal"><span class="unit">%</span><button type="button" data-kb="minp" data-d="5" aria-label="Raise the minimum chance">+</button></span></label>' +
      '<label class="fcgk-box"><span>Min predicted ROI</span><span class="fcgk-stp"><button type="button" data-kb="minroi" data-d="-1" aria-label="Lower the minimum ROI">−</button><input type="number" id="fcgk-minroi" min="0" max="500" step="1" inputmode="decimal"><span class="unit">%</span><button type="button" data-kb="minroi" data-d="1" aria-label="Raise the minimum ROI">+</button></span></label>' +
      '<span class="dim">Type a number or use − / +. A kind is on when it clears both.</span></div>' +
    '<div class="fcgk-hand" id="fcgk-hand"><span>Tick the kinds you want.</span><button type="button" class="zb" data-ka="all">All</button><button type="button" class="zb" data-ka="none">None</button></div>' +
    '<div class="fcgk-note dim" id="fcgk-note" aria-live="polite"></div>' +
    '<div class="pctbox fcgk-list"><table><thead><tr><th></th><th>Kind of line</th><th class="num">Slabs sold last month</th><th class="num">Share of your pool</th><th class="num">Chance of profit</th><th class="num">Predicted ROI</th></tr></thead><tbody id="fcgk-rows"></tbody></table></div>' +
    '<p class="dim" id="fcgk-foot"></p></div>';
  FCGK.note = '';
  fcgKindsDraw(true);
  $('bov').classList.add('open');
}
function fcgKindsDraw(boxes) {                              // the pop-up's figures; the two typed boxes only when asked or not being typed in
  const I = fcgInputs(), D = fcgDoc(), st = fcgKindStats(I), lv = D ? fcgLevel(D) : '';
  $('bsub').innerHTML = D ? 'Market <b>' + esc(lv) + '</b> · ' + (I.h ? I.h + '-month hold' : 'no hold') + ' · bought <b>' + fcgDiscWord(I.kd) + '</b> under' + (NAV.gm === 'rc' ? ' (Recording’s % under)' : '') + ' · the figures follow Hold and % under in Your plan'
    : 'The graded model is not in this build of the graded data yet.';
  document.querySelectorAll('.fcgk-mode [data-km]').forEach(b => b.classList.toggle('on', b.dataset.km === I.kmode));
  $('fcgk-min').hidden = I.kmode === 'hand'; $('fcgk-hand').hidden = I.kmode !== 'hand';
  for (const [id, v] of [['fcgk-minp', Math.round(I.kminp * 1000) / 10], ['fcgk-minroi', Math.round(I.kminroi * 1000) / 10]]) { const el = $(id); if (boxes || document.activeElement !== el) el.value = v; }
  $('fcgk-note').textContent = FCGK.note || '';
  if (!st) { $('fcgk-top').innerHTML = ''; $('fcgk-rows').innerHTML = ''; $('fcgk-foot').textContent = ''; return; }
  const fun = [['All PSA and CGC slabs sold last month', st.all], ['In your price range' + (GF.fc.gsel.size < grGK().length ? ' and the grades ticked' : ''), st.band], ['With your sales minimums', st.pool], ['In the kinds that are on', st.picked]];
  $('fcgk-top').innerHTML = '<div class="fcgk-big"><span class="dim">Slabs you could buy</span><div><b>' + fcgN(st.picked) + '</b> of ' + fcgN(st.pool) + '<span class="dim">' + fcgShare(st.picked, st.pool) + ' of your pool · ' + st.nOn + ' of ' + st.n + ' kinds on</span></div></div>' +
    '<div class="fcgk-fun">' + fun.map((x, i) => '<div class="fcgk-fr"><span>' + x[0] + '</span><span>' + fcgN(x[1]) + ' · ' + fcgShare(x[1], st.all) + '</span></div><div class="fcgk-bar' + (i === 3 ? ' pick' : '') + '"><i style="width:' + (st.all > 0 ? Math.max(0.5, x[1] / st.all * 100).toFixed(1) : 0) + '%"></i></div>').join('') + '</div>';
  $('fcgk-rows').innerHTML = st.kinds.map(k => {
    const tip = fcgCellLong(k.g).replace(/^an? /, '') + '.' + (k.t && !k.t.h0 ? ' ' + fcgN(k.t.n) + ' past cases in ' + k.t.nm + ' ' + lv + ' months' + (k.own ? '' : ' - too few of its own kind at this level, so the level’s seasoned PSA lines together') + '.' : '') + ' ' + fcgN(k.lines) + ' line' + (k.lines === 1 ? '' : 's') + ' in your pool.' + (k.beyond ? ' ' + fcgN(k.beyond) + ' more slabs are of lines beyond the history (no Chance): not counted.' : '');
    return '<tr class="' + (k.on ? 'on' : 'off') + '" data-kg="' + k.g + '" title="' + esc(tip.charAt(0).toUpperCase() + tip.slice(1)) + '"><td><input type="checkbox" data-kg="' + k.g + '"' + (k.on ? ' checked' : '') + ' aria-label="' + esc(k.name) + '"></td><td>' + esc(k.name) + '</td>' +
      '<td class="num">' + fcgN(k.sold) + '</td><td class="num">' + fcgShare(k.sold, st.pool) + '</td>' +
      '<td class="num"><span class="fcgk-l">Chance</span> ' + (k.chance == null ? '-' : k.chance.toFixed(0) + '%') + '</td><td class="num"><span class="fcgk-l">ROI</span> ' + (k.roi == null ? '-' : '<span class="' + (k.roi > 0 ? 'up' : k.roi < 0 ? 'down' : '') + '">' + (k.roi > 0 ? '+' : k.roi < 0 ? '−' : '') + Math.abs(k.roi).toFixed(1) + '%</span>') + '</td></tr>';
  }).join('');
  $('fcgk-foot').innerHTML = 'Chance and ROI are for one slab of the kind bought at your % under and held for your Hold (the middle outcome; the same figures as the Chance and ROI columns). Slabs sold last month = Card Ladder’s sales of the kind’s lines that meet Card price between, the Grading ticks and your two sales minimums - how often such a slab changes hands, so how likely you are to meet one at a show. ' +
    (I.kmode === 'hand' ? 'By hand: a slab qualifies when its kind is ticked and its price is at your % under or better.' : 'By minimums: on Recording and the phone each slab is still judged at the price you type, so a better price can lift a slab over your minimums.') +
    (st.beyond ? ' ' + fcgN(st.beyond) + ' slabs are of lines beyond the history (no Chance) and are not counted.' : '');
}
function fcgKindsSet(o, note) { Object.assign(FCG_IN, o); FCGK.note = note || ''; fcgChanged(); }
$('bbody').addEventListener('click', e => {
  if (!e.target.closest('.fcgk')) return;
  const hb = e.target.closest('button.help'); if (hb) { e.stopPropagation(); openHelp(hb.dataset.h); return; }
  const I = fcgInputs(), st = fcgKindStats(I), km = e.target.closest('[data-km]'), kb = e.target.closest('[data-kb]'), ka = e.target.closest('[data-ka]'), row = e.target.closest('tr[data-kg]');
  if (km) {                                                 // By minimums <-> By hand: by hand starts from the kinds the minimums picked
    if (km.dataset.km === I.kmode) return;
    if (km.dataset.km === 'hand') fcgKindsSet({kmode: 'hand', kt: fcgKindMask(st, k => k.meets)}, st ? 'By hand, starting from the kinds your minimums picked.' : '');
    else fcgKindsSet({kmode: 'min'});
  } else if (kb) {
    const k = kb.dataset.kb, lim = k === 'minp' ? [0, 85] : [0, 500], v = Math.min(lim[1], Math.max(lim[0], Math.round(((+FCG_IN[k] || 0) + +kb.dataset.d) * 10) / 10));
    fcgKindsSet({[k]: v}); fcgKindsDraw(true);
  } else if (ka) fcgKindsSet({kt: ka.dataset.ka === 'all' ? fcgKindMask(st, () => true) : 0});
  else if (row && st) {                                     // a tick (the row or its box)
    const g = +row.dataset.kg, hand = I.kmode === 'hand', base = hand ? I.kt : fcgKindMask(st, k => k.meets);
    if (e.target.tagName === 'INPUT') e.preventDefault();   // the redraw sets the box
    setTimeout(() => fcgKindsSet({kmode: 'hand', kt: base ^ (1 << g)}, hand ? '' : 'Switched to By hand, starting from the kinds your minimums picked.'), 0);
  }
});
function fcgKindsTyped(el, done) {                          // a minimum typed: kept at once (the box is left as typed until you leave it)
  const k = el.id === 'fcgk-minp' ? 'minp' : el.id === 'fcgk-minroi' ? 'minroi' : null; if (!k) return;
  const lim = k === 'minp' ? [0, 85] : [0, 500], x = parseFloat(el.value), v = isNaN(x) ? (done ? FCG_IN_DEFAULT[k] : null) : Math.min(lim[1], Math.max(lim[0], Math.round(x * 10) / 10));
  if (v == null) return;
  if (v !== FCG_IN[k]) { clearTimeout(FCGK.tm); if (done) fcgKindsSet({[k]: v}); else { FCG_IN[k] = v; FCGK.note = ''; fcgKindsDraw(); FCGK.tm = setTimeout(fcgChanged, 500); } }
  if (done) el.value = v;
}
$('bbody').addEventListener('input', e => { if (e.target.closest('.fcgk-stp')) fcgKindsTyped(e.target, false); });
$('bbody').addEventListener('change', e => { if (e.target.closest('.fcgk-stp')) fcgKindsTyped(e.target, true); });
$('bbody').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('.fcgk-stp')) { e.preventDefault(); e.target.blur(); } });
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#fcg-kinds-btn, .fcg-kinds-open')) { e.preventDefault(); fcgKindsOpen(); } });
const fcgFold = on => { FCG_IN.fold = !!on; fcgInSave(); $('fcg').classList.toggle('folded', !!on); document.querySelectorAll('#fcg .fcg-unfold').forEach(b => { b.hidden = !on; }); };
$('fcg-fold').addEventListener('click', () => fcgFold(true));
document.querySelectorAll('#fcg .fcg-unfold').forEach(b => b.addEventListener('click', () => fcgFold(false)));
// shown when the Forecast tab is on Graded cards > Forecasting: the graded data loads on first sight
// the filter buttons (Grading, the word buttons ...) are one set for the three pages: the bar moves to the page showing
function fcgMoveChips(m) {
  const card = $(m === 'rc' ? 'fcr-main' : m === 'pl' ? 'fcp-main' : 'fcg-main'), bar = $('fcg-gmode');
  if (card && bar && bar.parentNode !== card) card.insertBefore(bar, card.querySelector('.controls'));
}
function fcgShow() {
  fcgMeta();
  if ($('p-fc').hidden || NAV.fc !== 'graded') return;
  const m = fcgMode();
  if (m === 'hi') { fcgRegime(); grLoad().then(() => { fcgRegime(); fcgMeta(); }); return; }   // History: graded_fh.js draws it (its own wrapper of navApply / showTab); the market box wants the graded data
  fcgMoveChips(m);
  fcgRegime(); if (m === 'fc') fcgSummary(); grPaintGrades(GF.fc);
  grLoad().then(() => {
    grPaintTerms(GF.fc); grPaintGrades(GF.fc); fcgRegime(); fcgMeta();
    if (fcgMode() === 'fc') { tables.fcg.resync(); fcgColsApply('fcg'); tables.fcg.apply(); } else if (typeof fcrShowData === 'function') fcrShowData();
  });
}
function fcgModeClass() { const m = fcgMode(); ['fc', 'rc', 'pl', 'hi'].forEach(x => $('p-fc').classList.toggle('gm-' + x, x === m)); }
{ const na = navApply; navApply = function () { na.apply(this, arguments); fcgModeClass(); fcgDiscPaint(); fcgShow(); }; }
{ const st = showTab; showTab = function () { st.apply(this, arguments); fcgShow(); }; }
// the table scrolls in its own box (it is wider than the card; the header row sticks to the box's top): more rows as the
// box nears its bottom
document.querySelector('#fcg .wrap').addEventListener('scroll', e => {
  const w = e.currentTarget, t = tables.fcg;
  if (t && !$('more-fcg').hidden && w.scrollTop + w.clientHeight > w.scrollHeight - 600) t.renderMore();
}, {passive: true});
fcgInputsPaint();
fcgModeClass();
fcgShow();

/* ---- the help behind the page's ? buttons ---- */
Object.assign(HELP, {
  fcg_cap: {t: 'Capital to spend', f: 'the dollars the plan may spend at the vendor: the sum of the Buy prices of the slabs it buys', m: 'The plan buys in Best to Buy order (the best predicted return on the money first), no single slab over twice the average for your Slabs to buy, at most the copies per card, until the money runs out. Every listed slab is assumed for sale (a vendor\'s stock is not known in advance).', e: '$1,000 and 10 slabs to buy: at most $200 on any one slab.'},
  fcg_hold: {t: 'Hold for', f: 'no hold, or 1 to 6 months: how long you keep a slab before selling it on eBay', m: 'The odds are specific to the hold: how lines of the same kind did over exactly that many months after a month at today\'s market level, 2022 on. In the research a 3-month hold was the one that held up under harder prices; a 1-month flip did not. The market box shows every kind of line at this hold. No hold is a check, not a forecast: each slab is sold the day it is bought at Card Ladder\'s price, so it nets exactly what the % under leaves after eBay\'s fee and the shipping - $0 at 14.1% under, a 10% ROI at about 22% - and its chance is 100% or 0%. History has no no-hold view: with No hold here it shows 1 month.', e: 'Hold 6 months: the chances use what each kind of line did over six months.'},
  fcg_disc: {t: '% Under Card Ladder’s Value', f: 'Buy price = Card Ladder\'s value x (1 - this) - the eBay Shipping Fee', m: 'How far under Card Ladder\'s value you pay the vendor - the number a vendor prices from (where Card Ladder gives no value for a grade, the standard price stands in). 10% by default: about the most a vendor gives at a show; a refresh brings it back to 10. The model is built on the standard price - the middle of the grade\'s recent sales - so each slab\'s buy price is put against that, and its Chance, Net and ROI are read there: a slab whose value sits under its recent sales is cheaper than this % says, one whose value sits above them is dearer (hover a Buy price for both figures). Since 2026-12-22 the price a slab is assumed to sell for is its GOING price: the standard price moved a quarter of the way to the value where the value is lower, and a little lower again when the price carries a warning mark (the ? on Standard Price has the rule). eBay\'s fee is 14.1%, so a slab bought 14.1% under its standard price whose price does not move nets $0. The market box\'s last column and the Kinds figures follow this box as if value and standard price were equal. History and How the model did buy at this % under each month\'s going price: Card Ladder\'s value of past months is not on file.', e: 'Value $190, standard $200, 10% under, $5.20 shipping: pay at most $165.80 - 14.5% under the standard price.'},
  fcg_ship: {t: 'eBay Shipping Fee', f: 'what one sale costs to ship (label and supplies); $5.20 by default', m: 'Taken off the Buy price (what to pay the vendor) and paid again as the label when the slab sells, so it cancels out in Net: Net and Chance depend on the % under, the Buy price and ROI on the shipping too. The "Fees assumed" figure shows it.', e: 'Shipping $6 instead of $5.20: every Buy price drops 80 cents.'},
  fcg_price: {t: 'Card price between', f: 'only slabs whose standard price (Card Ladder\'s) is inside this range are listed', m: 'The band narrows the listing and the plan, on Forecasting, Recording and Purchases alike (a bought slab by the price it was bought at; its money stays spent). $50 to $5,000 by default.', e: '$100 to $1,000: the cheaper and the dearer slabs leave the list.'},
  fcg_slabs: {t: 'Slabs to buy', md: 1, m: [
    '> About how many slabs you mean to buy with the capital. It sets the most one slab may take, and it is the number the plan’s chance is about: more slabs, less of the result hangs on any one of them.',
    '## What it does',
    '- **No single slab over twice the average.** `most per slab = 2 × capital ÷ slabs to buy`. With $20,000 and 10 slabs: $4,000 (what “20% of the capital” used to give). A dearer slab gets no money.',
    '- **It is a guide, not a count the plan must hit.** The plan still buys down its list until the money is gone; it may end with more slabs than this, or fewer.',
    '- **Recommended: at least 10** - more when the capital is so large that ten slabs would each be over your price range’s top.',
    '- **At least 20 for riskier kinds:** when the kinds that are on have a chance of profit under 55% (their average, each kind weighed by the slabs it sold last month). On History, slabs with a 45-55% chance kept gaining from more slabs up to about 30 (baskets that lost: 39% with 1 slab, 26% with 10, 21% with 20, 12-15% with 30-40); the kinds a plan usually picks stopped at about 10.',
    '## Why about ten',
    'On History, baskets of one kind lost money 22% of the time with 1 slab, 17% with 3, 15% with 5 and 14% with 10; past ten the chance of a loss stops falling - what is left is the months when the whole market went the wrong way. More slabs still narrow how far the result swings with which ones you happened to buy (26 points with 10, 11 with 40).',
    '## Where the number shows',
    'The tile **Chance your N slabs profit together** counts the slabs the plan really buys. The phone’s Show tab has the same box, with the figures for the slabs you have bought and still mean to buy.',
    '## It replaced',
    '“At most per card (% of the capital)” and “Min predicted net per slab” (2026-12-21).'].join('\n'),
    e: '$20,000 and 13 slabs to buy: about $1,540 each on average, no slab over $3,077.',
    now: () => { const I = fcgInputs(); return 'now: <b>' + I.slabs + '</b> slabs to buy - about ' + fmtMoneyPlain(I.cap / I.slabs) + ' each, no slab over ' + fmtMoneyPlain(I.cap * I.share) + '; recommended at least ' + fcgSlabsRec(I); }},
  fcg_copies: {t: 'Copies per card', f: 'the most copies of one slab the plan buys (1-5)', m: 'One by default, as the raw tab.', e: '2: the plan may buy two PSA 10s of the same card.'},
  fcg_gate: {t: 'Buy only when the market is green or amber', f: 'on (the default): nothing is bought while the graded market is red', m: 'Red = the graded index (the box below) is at or below the average of its 12 months before. Since 2022 slabs bought in red months lost money on average at every hold, whatever the line; in amber months the lines that pass the rules and the older eras were the dependable ones; green months were the best. Off: the plan buys in a red market too, with the red months\' odds.', e: 'Red market, switch on: every Buy is 0 and the summary says why.'},
  fcg_picks: {t: 'What to buy (graded)', f: 'every slab Card Ladder prices in your price band (each card at each PSA and CGC grade), assumed for sale, the best predicted return on the money first (among the slabs that clear your chance bar and minimums); the light green rows are the buys', m: 'The buttons above the table are the PriceCharting tab\'s (Grading, the word buttons, Flags, Unsure, PC Cert read, CL read, CL To PC Match), with settings of their own shared by Forecasting, Recording and Purchases (graded) - the search and the filter chips too; Filters… and Columns… and the headers work as on the other tabs; Columns… also lists every PriceCharting graded column but the eBay ones (off until you tick them), and which columns show is one choice for Forecasting, Recording, Purchases and the slab lists on History. The plan follows the rows on view: filter the list and the money goes to what is left. The summary\'s expected net is the green slabs\' Net added up; its range and chance are for the whole basket (a simulation that draws each slab\'s outcome from the history of its kind of line). A Card Ladder line is bought once: when two PriceCharting names are matched to one Card Ladder page, their rows at a grade show the same Card Ladder price - the second one stays on the list with = under QTY and gets no money.', e: 'Grading: PSA 10 only - the plan buys only PSA 10s.'},
  fcg_name: {t: 'PC Card Name', f: 'PriceCharting\'s name of the card, with its set and number under it', m: 'Not a link (Brett). Review compares it with Card Ladder\'s card; the prices are Card Ladder\'s page for it.', e: 'Umbreon VMAX #215 · Evolving Skies.'},
  fcg_grade: {t: 'Grade', f: 'the grader and grade of the row: one row per card per grade', m: 'Every PSA and CGC grade is its own line in the model, priced from Card Ladder\'s sales of that grade (CGC 10 Pristine and CGC 10 apart). A grade with fewer than 3 sales in the 90 days to the card\'s read has no standard price and is not listed.', e: 'PSA 9 and CGC 9 are two lines with their own prices and readings.'},
  fcg_std: {t: 'Standard Price', f: 'CL: the middle (Hodges-Lehmann) of Card Ladder\'s sales of the grade in the 30 days to the card\'s read (60 or 90 days when there are fewer than 3); PC: PriceCharting\'s price of the grade - reference only', m: 'The middle of the slab\'s recent sales. The buy price is taken off Card Ladder\'s VALUE (the number a vendor goes by); what the slab is assumed to SELL for is its GOING PRICE, shown as "sells ~" under the standard price whenever it is lower (since 2026-12-22). The going price: with no mark, the standard price moved a quarter of the way to the value where the value is lower - slabs whose value sat under their price later sold between the two, nearer the price; with a "recent sales are lower" mark the same and 8% off; with a "few high sales" mark (above a better grade, rose alone, sales far above the rest) halfway to the value - three quarters when the value is under 40% of the price - and 5% off. A value at or above the price moves nothing up. The Chance, the Net and the ROI are read against the going price; the buy price does not change. Tested on 2023 to mid 2026 (slabs bought 10% under their last sale, sold 2-4 months later): +26% typical and 81% made money, against +22% and 78% with the suspect prices kept out and the price taken as it is - better in each year. A suspect price is therefore a red tag, not a block (click it for the sales; "Looks fine" there counts the price as it is). ≠CLV marks a slab whose Card Ladder value is 25% or more away from it (hover for the value): at its top confidence the value is just the last sale, so check the recent sales. Sorting and the filter chip use the CL figure.', e: 'CL $185.00 / PC $200.00.'},
  fcg_buy: {t: 'Buy Price', f: 'Card Ladder\'s value x (1 - % under) - eBay Shipping Fee', m: 'The most to pay the vendor for the slab; CLV under it is Card Ladder\'s value, the number the vendor prices from. Hover it for the same price as a % under the going price (what the Chance is read at).', e: 'Value $190, 10% under, $5.20: $165.80.'},
  fcg_sold: {t: 'Sold (last month)', f: 'CL: Card Ladder\'s sales of the grade last month (hover: the 12 months to its read); PC: PriceCharting\'s recorded sales of the grade and grader last month - reference', m: 'How liquid the slab is - what you would sell against. A ~ marks PriceCharting\'s estimate (its list of sales does not reach back to the start of the month).', e: 'CL 12 / PC 9.'},
  fcg_hits: {t: 'Only Hits', f: 'on = only the green rows: the slabs the plan buys', m: 'One switch for Graded Forecasting and Recording (not on Purchases, where every row is bought). The plan is still worked out on every row the other filters and the boxes leave, best chance first; Only Hits then lists just its buys, and the count beside the search box says how many. The number on the button is the green rows at these settings.', e: '$1,000 at 14.1% under: Only Hits lists the 15 slabs the plan buys.'},
  fcg_qty: {t: 'QTY', f: 'how many copies the plan buys', m: 'Best to Buy order among the rows on view, only at or above your bar, never more than the copies per card or the most one slab may take (Slabs to buy), until the capital runs out; nothing while the market is red and the gate is on.', e: '1 on the first ten rows of a $1,000 plan.'},
  fcg_net: {t: 'Net (the middle outcome, and the slab’s range)', f: 'predicted net per copy: the going price (the standard price, lowered where Card Ladder\'s value is under it or the price carries a mark) x ((1 + the middle return of lines like it) x (1 - eBay\'s fee) - (1 - % under it)); under it, the slab\'s own range: the same with the return at the low and the top points of the kind\'s past returns (Range covers in Your plan)', m: 'The middle outcome of lines of the same kind over the hold after a month at today\'s market level - half did better, half worse - after eBay\'s fee, the shipping and what you paid. Every slab of one kind shows the same % - the forecast gives one prediction per kind of line (the research could not tell slabs of a kind apart), so the dollars differ only by price. The two numbers under it are THE SLAB\'S OWN RANGE (since 2026-12-10): where one slab of its kind landed in the past. With Range covers at 90% (Your plan), 1 in 10 landed under the low end, 8 in 10 inside and 1 in 10 above the top - and above the top is a win, not a miss, so 90% did at least the low end. Range covers 75% draws a narrower range that 75% did at least the bottom of. The range does not change what is bought (the chance bar does). The Predicted net profit tile adds the green slabs\' AVERAGE outcomes up: over many slabs the total lands near the sum of the averages, which a few big jumps lift above the sum of the middles. (From 2026-12-09 to 2026-12-10 the small figures were the confidence interval of the middle - how sure the middle was, not where a slab lands; before 2026-12-09 the Net was the average.)', e: 'CL $200, middle return +12% over 3 months, 14.1% under: +$20.61. Range covers 90%: the kind\'s 10% point -14%, its 90% point +51% -> −$24.07 to +$87.58.', now: () => { const I = fcgInputs(); return 'Range covers <b>' + Math.round(I.rng * 100) + '%</b>: ' + esc(fcgRngWord(I.rng)); }},
  fcg_roi: {t: 'ROI % (the middle outcome, and the slab’s range)', f: 'Net ÷ (Buy price + shipping), over the hold; under it, the slab\'s own range on the same money', m: 'What all the money the slab takes earns over the hold at the middle outcome of lines like it: the price you pay the vendor and the shipping you pay to send it on (since 2026-12-08; it was Net ÷ the buy price alone, which flattered the cheap slabs). At 14.1% under - the same as eBay\'s fee - the ROI is just the kind\'s middle move, whatever the slab costs. With no hold it is just what the % under leaves after eBay\'s fee and the shipping. Under it, the slab\'s own range (Range covers in Your plan): the low end and the top of the Net, on the same money. The minimum ROI and net in Your plan, and the Most money order, use the middle figure.', e: '+$20.61 on $166.60 paid and $5.20 shipping: +12.0%; range −14.0% to +51.0%.'}
});
/* ---- the laid-out ? popups (2026-11-05, Brett: "the question mark explanations for these should be more descriptive and
   better and the formatting should look good"; renamed: Chance (this slab), Chance the plan profits, Buy only slabs with
   a chance of at least): md: 1 = help.js's markup (helpMd); now() = the Right now line, worked out when the popup opens ---- */
const fcgNowPct = v => v == null ? '-' : '<b class="' + (v > 0 ? 'up' : v < 0 ? 'down' : '') + '">' + fcgPct(v) + '</b>';
const fcgHoldWord = h => h ? h + '-month hold' : 'no hold';
Object.assign(HELP, {
  fcg_regime: {t: 'The market now (graded)', md: 1, m: [
    '> The graded market’s level - green, amber or red - read at the end of the last complete month. It decides two things: whether the plan may buy at all, and which history every Chance is read from.',
    '## How it’s worked out',
    '1. **The index.** Every Card Ladder line (one card at one PSA or CGC grade) at least 12 months past its release, with 5+ sales this month and last, priced $50 or more: its move in the month. The middle (median) of those moves is the market’s move for the month; chained month to month it is the index.',
    '2. **Against its own year.** The index divided by the average of its 12 months before. At or below that average: **red**.',
    '3. **Is it overheated?** The heat score: four gauges, each ranked against every month up to then (0 = the calmest so far, 1 = the hottest) and averaged - how scattered the month’s moves were, the share of lines at a 12-month high, sales against their 12-month average, the index’s own move in the month. 0.70 or more = hot.',
    '4. **Are there clean lines?** Of the busy seasoned PSA lines ($100+, 10+ sales in the month), the share that pass the three line rules (see Chance). Under 40% = few.',
    '- **Green:** above its 12-month average, not hot, 40%+ of lines pass.',
    '- **Amber:** above, but hot or few pass. The plan still buys, with amber months’ odds.',
    '- **Red:** at or below the average. With “Buy only when the market is green or amber” on, nothing is bought.',
    '## What each level was followed by',
    'Busy seasoned PSA lines $100+, bought the month after at 14% under and sold 3 months later, 2022 to mid 2026 (the research round of 2026-11-22):',
    '| Level | Months | Average net | Trades that made money |',
    '|---|---|---|---|',
    '| Green | 8 | +34% | 91% (a profit in 8 of 8 months) |',
    '| Amber | 17 | +5.5%; lines that pass the rules +12% | 51%; lines that pass 71% |',
    '| Red | 30 | −4% | 35% (a profit in 8 of 30 months) |',
    '## The table',
    'What each kind of line did at your Hold after a month at today’s level: the middle move, and how often one bought at your % under made a profit. Passes / fails only its own rule / its part of the market ran = Modern / Contemporary PSA; Vintage and Classic / Mid Era = those eras’ PSA lines; busy = 10+ sales in the month, thin = 3–9. The Kinds button in Your plan shows each kind’s chance, ROI and how many slabs sold, and picks which kinds the plan buys.',
    '## Keep in mind',
    '- All of it comes from one fall (2022-23) and one rise (2024-26), and the levels and rules were chosen on that same history: read the past results as upper bounds.',
    '- Amber does not mean stay out. Green months came as short windows - one to three months, about eight months apart.',
    '- The level is late at turns: it said red through the first two strong months of 2024.',
    '- Card Ladder’s own sales (every platform), as of each card’s read. PriceCharting plays no part.'].join('\n'),
    now: () => { const D = fcgDoc(); if (!D) return ''; const L = D.level, col = L.now === 'green' ? ' class="up"' : L.now === 'red' ? ' class="down"' : ' style="color:#d97706"';
      return '<b' + col + '>' + L.now + '</b>: ' + fcgLevelWhy(L) + ' · index ' + fcgNowPct(L.vs12) + ' against its 12-month average · heat ' + (L.heat == null ? '-' : L.heat.toFixed(2)) + ' · ' + Number(L.n_pass || 0).toLocaleString('en-US') + ' of ' + Number(L.n_gated || 0).toLocaleString('en-US') + ' lines pass <span class="dim">(data month ' + esc(D.month || '') + ')</span>'; }},
  fcg_chance: {t: 'Chance of profit (this slab)', md: 1, m: [
    '> How often lines like this one made money (broke even or better) in the past: after a month at today’s market level, the same kind of line, held as long as your Hold, bought at your % under.',
    '## How it’s worked out',
    '1. **The market’s level** today: green, amber or red (see The market now).',
    '2. **The kind of line** the slab’s line is (the table below), and whether it is busy (10+ sales last month) or thin (3 to 9).',
    '3. **Pick the history:** every case since 2022 of that kind of line after a month at that level - decided at the month’s end, bought at the NEXT month’s price (never the month’s own), sold at the price your Hold later. Lines $50+, one per Card Ladder page and grade. A kind with under 30 cases, or seen in fewer than half of that level’s months: the level’s seasoned PSA lines together.',
    '4. **The break-even return** at your % under:',
    '   `break-even = (1 − % under) ÷ (1 − 14.1% fee) − 1`',
    '5. **Chance = the share of those cases that beat the break-even.** At most 85%. How well the chances held up is in How the model did (Chance of profit, checked).',
    '## The kinds of line',
    '| Kind | What it is |',
    '|---|---|',
    '| new card | a card under 12 months since its release, any grader |',
    '| CGC, newer eras | a CGC line of a Modern or Contemporary card |',
    '| CGC, older eras | a CGC line of a Vintage, Classic or Mid Era card: measured apart since 2026-12-20 - after an amber month they made money 65% of the time, the newer eras’ CGC 35% |',
    '| passes the rules | Modern / Contemporary PSA: not extended (up 16%+ on last month, or 28%+ above its own 6-month average), not still falling (down 7%+ on last month, or the second half of the month 7% under the first), its segment (era × PSA 10 / below 10) not up 22%+ in 3 months |',
    '| fails only its own rule | Modern / Contemporary PSA that is extended or still falling while its segment has not run: close to the lines that pass (60-76% after an amber month), one kind for busy and thin lines |',
    '| its part of the market ran | Modern / Contemporary PSA whose segment is up 22%+ in 3 months: the weak one (41% after an amber month). Until 2026-12-20 these two were one kind, “fails a rule” |',
    '| Vintage | Vintage PSA: in the older eras the three rules did not separate good buys from bad; the market’s level does |',
    '| Classic / Mid Era | Classic or Mid Era PSA: as Vintage, but measured apart - these two eras moved about twice as far as Vintage in the rise |',
    'The PSA kinds are measured apart for busy and thin lines: a rule read off a thin month’s price says less.',
    '## What the break-even means',
    '| You buy at | The price must move at least |',
    '|---|---|',
    '| 0% under | +16.4% |',
    '| 10% under | +4.8% |',
    '| 14.1% under | 0%: it just can’t fall |',
    '| 20% under | −6.9%: it can fall a little |',
    '## What changed on 2026-11-23',
    'The Chance used to follow the dip rank: how far a price sat below its own 12-month level. Measured from a price one could really have paid - the month after the dip - the deepest dips did worse than the rest, and a quarter to a third of them were new releases still falling. The rank no longer scores or orders anything. Its opposite end is kept as a warning: a line far above its own level is marked **extended**.',
    '## Keep in mind',
    '- Every slab of the same kind at the same % under gets the same chance. Best to Buy orders the slabs by their predicted return, then the chance, then the tie-breaker; Best Chance shows the ties.',
    '- Why 85% at most: the best past figures (green months) rest on eight or nine months of one boom, and in earlier tests groups that claimed 70–80% delivered under 60% on years they had not seen.',
    '- A line with under 3 sales in each of the last two months cannot be read; in the newer eras it is counted with the lines that fail a rule.',
    '- **Beyond history:** when a line’s era has risen more in 3 months than any era of its side (older / newer) did in the months the odds were measured on, there is no past like it, and no Chance is shown - the slab gets no place and no money. The market box names the eras; the Chance comes back by itself when the run cools.',
    '- On Recording and Purchases each row uses its own % under, so the chance follows the price you type.',
    '- The history is Card Ladder’s own sales; PriceCharting plays no part in it.'].join('\n'),
    now: () => { const D = fcgDoc(), I = fcgInputs(), fee = fcgFee(); if (!D) return '';
      const be = fcgBreak(I.disc, fee), lv = fcgLevel(D), out = [];
      if (I.h === 0) return 'no hold: ' + fcgDiscWord(I.disc) + ' under returns ' + fcgPct((1 - fee) / (1 - I.disc) - 1) + ' on the money, for certain - every slab ' + (be < -1e-9 ? '100%' : '0%');
      for (const {g, name} of fcgKindList()) { const t = D.tables[I.h + '|' + lv + '|' + g]; if (t) { const c = fcgChance3(D, t, be); out.push(name.toLowerCase() + ' <b>' + Math.round(c[0] * 100) + '%</b>'); } }
      return 'at a ' + fcgHoldWord(I.h) + ', ' + fcgDiscWord(I.disc) + ' under, ' + lv + ' market: ' + out.join(' · '); }},
  fcg_mc: {t: 'Chance your slabs profit together', md: 1, m: [
    '> The chance that the slabs together - the green rows (on Recording and Purchases, the bought ones too) - end your Hold with more money than they cost, after eBay’s fee and the shipping.',
    '## How it’s worked out',
    '1. **Take the slabs** and their copies.',
    '2. **Simulate 2,000 possible futures.** In each: one “market luck” number shared by every slab, plus one “own luck” number per slab, mixed 70 / 30:',
    '   `luck = √0.7 × market + √0.3 × own`',
    '   The luck becomes a percentile, and the slab’s return is read at that percentile from the history of its kind of line (the market’s level, your Hold).',
    '3. **Add up the net in that future:**',
    '   `net = Σ copies × standard × [(1 + return) × (1 − fee) − (1 − % under)]`',
    '4. **Read the 2,000 results:**',
    '- **Chance your N slabs profit together:** the share above $0 (at most 85%). N is the slabs counted, so the name says what the chance is about.',
    '- **Predicted net profit** is not read from them: it is the slabs’ MIDDLE outcomes (× copies) added up - the Net column added up - so it never moves with the draws and a plan never shows more than its best kind (since 2026-12-21; from 2026-12-10 it was the averages, which a few big winners pull up and which the plan usually fell short of on History).',
    '- **Likely range:** the plan’s own range, as wide as Range covers in Your plan: at 90%, the 10th to the 90th percentile of the 2,000 results - the plan did at least its low end in 90% of them. With the median.',
    '## What it means',
    'The shared part makes slabs rise and fall together, like a real market: when it sours most picks lose at once. So more slabs raise this chance only up to about ten, and it is not simply higher than each slab’s own chance. What more slabs still do is narrow the range.',
    '## Keep in mind',
    '- The 70% market share was set on History (2026-12-21): with the raw tab’s 50% the plan’s low end sat too high - baskets made at least it in 68% of the 2-month months where 90% was promised; with 70%, 79% (3 months: 81% and 88%). How the model did shows how it holds.',
    '- The draws start from the same seed every time, so the same settings always give the same number - but any change to the list of slabs reshuffles them, and the range’s ends can move by a few percent for that reason alone.',
    '- A draw reads the percentiles as they are, so a few slabs in a draw land far above their middle (now and then above +170%). That is why the range’s top end sits much further from the Predicted net profit than its low end does.',
    '- Chance of profit (this slab) is the column; this is the whole plan.'].join('\n'),
    now: () => { const m = fcgMode(), A = m === 'rc' ? FCR.res.rc : m === 'pl' ? FCR.res.pl : null, mc = A ? A.mc : FCG.mc, n = m === 'fc' ? (FCG.picks || []).length : A ? (m === 'rc' ? A.boughtV.length + A.green.length : A.view.length) : 0;
      if (!mc) return 'no slabs to count on this page at these settings';
      return n + ' slab' + (n === 1 ? '' : 's') + ': chance <b>' + Math.round(mc.p * 100) + '%</b> · predicted ' + fcMoney(mc.mean) + ' · likely ' + fcMoney(mc.lo) + ' to ' + fcMoney(mc.hi); }},
  fcg_sus: {t: 'Suspect prices and Kept out', md: 1, m: [
    '> A slab whose Card Ladder price shows a tested warning sign gets a red **suspect** tag and stays in the recommendations - at a lower selling price. Only a suspect with a sign the history cannot test yet is kept out, behind the **Kept out** button. A sign is a suspicion, not proof.',
    '## What a mark does (since 2026-12-22)',
    '- You pay off Card Ladder’s value; the Chance, the Net and the ROI go by what the slab is assumed to sell for - its **going price**, shown as “sells ~” under the standard price.',
    '- **No mark:** the standard price moved a quarter of the way to the value, where the value is lower.',
    '- **The recent sales are lower** (the newest sales lower, sales well under the price, one sale far below): the same, then 8% off.',
    '- **A few high sales may hold the price up** (priced above a better grade, rose alone or more than the other grades, two prices at once, one sale far above): halfway to the value - three quarters when the value is under 40% of the price - then 5% off.',
    '- So a marked slab has to be a deeper bargain to be a buy. The buy price itself does not change.',
    '- **Kept out:** a suspect one of whose signs has no history to test - copies sitting unsold on eBay under the price, the same slab or cert sold again for less. Not listed, no money, as every suspect was before.',
    '- **Looks fine** in a tag’s pop-up counts that slab’s price as it is, in this browser; the mark comes back by itself if a new sign appears or the price moves 15%.',
    '## Why marked, not kept out',
    '| Slabs bought 10% under their last sale, 2023 to mid 2026 | Typical ROI | Made money | Lost 20%+ |',
    '| Suspects kept out, the price as it is (until 2026-12-22) | +22% | 78% | 6.7% |',
    '| Suspects let in, the price as it is | +23% | 78% | 7.3% |',
    '| Suspects marked, the going price (now) | +26% | 81% | 6.7% |',
    '- A “buy” in that test: the money laid out is 17% or more under what the slab is expected to sell for. Better than keeping them out in each of 2023, 2024, 2025 and 2026.',
    '- At the same depth of bargain a suspect still does worse than a clean slab (17-25% under the price: 58% made money against 74%), and later sells about a tenth lower - far lower where a few high sales hold the price up. That is what the going price takes off.',
    '- The last sale stood in for Card Ladder’s value (past values are not on file), and the rule was chosen on the months it was tested on: read the figures as upper bounds.',
    '## Why',
    '- A seller can “sell” a slab to an account of their own a few times. Card Ladder and PriceCharting then show a price nobody really paid, and the slab is sold for real at that price.',
    '- A slab with few sales is the easiest to move this way: a handful of sales is the whole price.',
    '## The signs that make a slab suspect (one is enough)',
    '- **The newest sales are lower:** the two newest sales are 20% or more under the standard price.',
    '- **Sales well under the price:** with 3-9 sales behind the price, two or more of them are 30% or more under it.',
    '- **Priced above a better grade:** the standard is 5% or more above the next grade up of the same card and grader.',
    '- **Rose alone:** over the year the price rose 2.7 times more than the card’s other grades did.',
    '## The weaker signs (one shows a “check” tag; two together make a slab suspect)',
    '- **Two prices at once:** two or more sales, and a fifth of the sales behind the price, are 30% or more above it - the mark a few self-bought copies leave. With real sales under them the slab shows “sales well under the price” too, and is suspect.',
    '- One sale far above the rest (2.5 times the price) or far below it, among 3-9 sales.',
    '- A busy line (10+ sales) with a tenth of its sales 30% under the price.',
    '- A rise 1.8-2.7 times the other grades’.',
    '- The same slab sold again for 15% less (the same photos in two sales, or the same cert number read off new photos from the same seller): the first sale did not hold, and it is left out of the price.',
    '- **Copies listed under the price:** two sellers have had a copy listed on eBay for a week or more at 25% or more under the price.',
    '## One more sign that makes a slab suspect - not yet tested, so it keeps the slab out',
    '- **Copies sit unsold under the price:** three or more sellers (with 50+ ratings, 98%+ positive) have had a copy of this card and grade listed on eBay at a fixed price for a week or more, 25% or more under the standard price - and at a level the slab itself sold at within the past year. A copy that cheap would have been bought if the price were real.',
    '- The listings are read from eBay about once a day, for slabs priced $100 and up, and shown in the pop-up with their links. They are collected only since December 2026, so this sign has no history to be tested on yet; a copy is filed every week so that it can be.',
    '## How they were tested',
    '| Slabs, 2023-2026 | Share of all | Fell 25%+ within 2-4 months | Ended under the price |',
    '| No sign | 81-85% | 3-7% | 19-32% |',
    '| A “check” tag | 10-13% | 7-9% | 31-38% |',
    '| Suspect | 5-8% | 18-21% | 37-50% |',
    '- 259,000 cases from 5.6 million Card Ladder sales: each line’s price at a month end against its sales 2-4 months later. The same picture in every year.',
    '- That test is of the PRICE: a slab bought 14% under its price and sold on eBay makes nothing when the price ends under where it was. Bought under Card Ladder’s value the buy price is often far lower - which is why the signs now lower the selling price assumed instead of taking the slab out.',
    '- Tested and left out, because they made no difference: one seller making most of the sales, no auctions among them, the same slab sold twice at the same price, and a single odd sale among many.',
    '- A sign counts differently by how many sales there are: two sales 30% above the middle say something among 5 sales and nothing among 280.',
    '- More slabs than usual are suspect this autumn (about one in six): prices jumped in October and came back in November, so many lines hold two prices at once.',
    '- The signs were chosen on the same history they were tested on, so expect them to work somewhat less well from here.',
    '## Using the list',
    '- **Kept out (n)** beside Only Hits lists the slabs kept out; click it again to go back. No money is ever planned on them - on Forecasting, Recording or the phone.',
    '- Click a red **suspect** or **kept out** tag (or an amber **check**) for the sales behind the price. **Looks fine** there counts the price as it is and returns a kept-out slab, in this browser; it is undone by itself if a new sign appears or the price moves 15%.',
    '- **N d old** under a price: Card Ladder’s page was last read that many days ago, and the price is as of that day.',
    '- Not covered: a price pushed up by real, paid sales of different slabs between accounts that leave none of these marks, and a fake or tampered slab. Look at the recent sales before paying for an expensive slab with few sales.'].join('\n'),
    now: () => { const rows = FCG.rows || [], m = rows.filter(r => fcgSusMark(r)).length, c = rows.filter(r => r.fcGo != null && r.fcS > 0 && r.fcGo < r.fcS * 0.9995).length; return 'now, within your price range: ' + (FCG.nsus || 0).toLocaleString('en-US') + ' slabs kept out' + (FCG_SUS.on ? '' : ' · ' + m.toLocaleString('en-US') + ' tagged suspect in the list · ' + c.toLocaleString('en-US') + ' of its ' + rows.length.toLocaleString('en-US') + ' slabs assumed to sell under their standard price'); }},
  fcg_minsales: {t: 'Min Card Ladder sales last month', md: 1, m: [
    '> Only slabs whose grade sold at least this many times on Card Ladder last month. 3 by default, as on the phone (it was 5 until 2026-12-19); 0 = no minimum.',
    '## Where it acts',
    '- **Forecasting:** lists only the slabs that clear it; the plan buys among them.',
    '- **Recording:** keeps every row you scanned, but gives money only to the ones that clear it.',
    '- **How the model did:** month by month - a slab counts in a past month only if it sold that many times in that month. A Charizard with 10 sales in January can be bought in January’s plan and left out in November’s, with 9.',
    '- **The phone app** has the same box (Show tab: Min sales last mo); Sync from phone / Sync from website copy it.',
    '## Why use it',
    '- A line with few sales has a noisy monthly price, so its reading (extended, still falling) means less, and a slab of it may take longer to sell.',
    '- How the model did only ever picks lines with 3+ sales in the month (it needs their price), so 1 to 3 changes nothing there.',
    '- **Why 3, not 5:** with 48 or more sales in the last 12 months (the box below), last month’s count hardly mattered - lines with 1 to 5 sales last month found a buyer at their going price within 30 days 84-88% of the time (2022-2026). 3 is the number of sales the standard price itself needs to rest on last month alone.'].join('\n'),
    now: () => { const I = fcgInputs(); return I.minsales > 0 ? 'now: ' + I.minsales + '+ sales last month' : 'now: no minimum'; }},
  fcg_minsales12: {t: 'Min Card Ladder sales in the last 12 months', md: 1, m: [
    '> Only slabs whose grade sold at least this many times on Card Ladder in the 12 months to the card’s Card Ladder read. **48 by default** (about 4 a month); 0 = no minimum. The phone app has the same box (Show tab).',
    '## Why it is there (2026-12-19, “Will it sell?”)',
    'It tells a rare card that sells steadily from a line whose last month was a spike. Lines with 5-9 sales in a month, 2022-2026, by their sales in the 12 months to it - how often a buyer paid the going price or more:',
    '| sales in the year | within 30 days | 60 days | 90 days |',
    '|---|---|---|---|',
    '| under 24 (a spike month) | 66% | 82% | 87% |',
    '| 24-47 | 80% | 92% | 96% |',
    '| 48-95 | 90% | 97% | 98% |',
    '| 96 or more | 94% | 98% | 99% |',
    'The same split held in the falling market of 2022.',
    '## Where it acts',
    '- **Forecasting:** lists only the slabs that clear it; **Recording:** keeps every row but gives money only to those; **How the model did:** month by month, the 12 months to that month.',
    '- The **Buyer within a week** and **Buyer within a month** columns show the share for each slab’s own sales; the README’s “Will it sell?” page has the rest.'].join('\n'),
    now: () => { const I = fcgInputs(); return I.minsales12 > 0 ? 'now: ' + I.minsales12 + '+ sales in the last 12 months' : 'now: no minimum'; }},
  fcg_st: {t: 'Buyer within a week / within a month', md: 1, m: [
    '> How often past slabs like this one had a buyer at their price or more within 7 days, and within 30. The phone app’s “Will it sell?” card shows the same two figures.',
    '## How it is worked out',
    '1. Every Card Ladder line (a card at one grade) in every month since 2022, priced $50 or more: its price that month = the middle of its sales.',
    '2. How many sales at that price or more came in the 7 and the 30 days after the month’s end.',
    '3. Grouped by the line’s sales that month (0, 1-2, 3, 4, 5, 6-9, 10-19, 20-49, 50+) and in the 12 months to it (under 12, 12-23, 24-47, 48-95, 96+). Your slab reads the group its own two counts fall in.',
    '4. **Copies ahead of yours:** each copy listed on eBay at or under the price is taken to sell first. With none, you need the next buyer; with one, the second buyer; three or more reads the fourth, as a best case.',
    '## How to read it',
    '- Under the week figure: **Quick** = 70% or more, **Fair** = 40-69%, **Slow** = under 40%. Under the month figure: the typical wait in days.',
    '- It is a buyer of **some** copy, not of yours: an upper bound. Your photos, feedback and price decide the rest.',
    '- Slabs under $100, or not swept on eBay, are figured as if no copy were ahead; the hover says so.',
    '- They do not change with your hold, and they decide nothing in the plan. The Chance of profit is a separate question.'].join('\n'),
    now: () => { const w = fcgDoc() && fcgDoc().wk; return w ? 'measured on ' + Number(w.n).toLocaleString('en-US') + ' past months of Card Ladder lines' : 'comes with the next build of the graded data'; }},
  fcg_ak: {t: 'eBay copies at or under', md: 1, m: [
    '> How many copies of this slab (same card, same grade, same grader) are listed on eBay at or under its going price right now - the sellers ahead of you if you list at that price. Under it: the copies listed up to 1.3x the price.',
    '## Where it comes from',
    '- The collector’s sweep of every fixed-price graded Pokémon listing on eBay US, every day or two (about 560,000 listings a sweep), each title read as a card and grade.',
    '- **A floor, not a full count:** about 4 in 10 listings are read as a card and grade, and auctions are not swept.',
    '- It keeps the cheapest 8 copies of a line (40 on a line of the month’s Forecasting list): **8+** means all 8 kept are at or under the price.',
    '- **-** = a line the sweep does not walk: priced under $100, or a card whose titles cannot be told apart from another card’s.',
    '## How to read it',
    '- **0** with steady sales (Buyer within a month 90%+): buyers come and nobody is cheaper - the best case.',
    '- **Many** copies at or under the price against few sales a month: a queue. At 5 sales a month and 10 copies under you, the queue alone is two months.'].join('\n'),
    now: () => 'the sweep of ' + (((FCG.rows || []).find(r => r.fcAKt) || {}).fcAKt ? new Date(FCG.rows.find(r => r.fcAKt).fcAKt * 1000).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : 'none yet')},
  fcg_kinds: {t: 'Kinds', md: 1, m: [
    '> Which kinds of line the plan buys. The model gives one Chance and one ROI to each kind of line (13 kinds × the market’s level × your hold), so the old chance bar and minimum ROI really picked kinds - now you see them, with how many slabs of each sold last month, and pick them by two minimums or by hand.',
    '## The pop-up',
    '- **Slabs you could buy:** Card Ladder’s sales last month of the kinds that are on, out of your pool - the slabs that meet Card price between, the Grading ticks and your two sales minimums. The bars above show how each of those cuts the market down. It is a count of slabs changing hands, so a guide to how often you will meet one at a show.',
    '- **Each kind’s row:** its slabs sold last month and their share of your pool; its **Chance of profit** and its **Predicted ROI** for one slab bought at your % under and held for your Hold - the figures the Chance and ROI columns show for every slab of that kind. They move with Hold and % under.',
    '- **By minimums** (the start: chance 55%, ROI 15%): type a number in either box, or use − / +. A kind is on when it clears both. On Recording and the phone each slab is still judged at the price you type, so a better price lifts its chance and ROI. **Min chance** is the old chance bar: the chance of breaking even or better, not of any target ROI.',
    '- **By hand:** tick the kinds you want (All / None). A slab then qualifies when its kind is ticked and its price is at your % under or better - the figures you picked the kind on are for that price. Ticking a box while By minimums is on switches to By hand, starting from the kinds the minimums picked.',
    '## Where it acts',
    '- **Forecasting** lists only the slabs of the kinds that are on; the plan buys among them, in Buy first’s order.',
    '- **Recording** keeps every row you scanned, but gives money only to the slabs that qualify.',
    '- **How the model did** buys only them in each past month - By minimums with the odds as they were known that month, By hand the ticked kinds as each line read that month.',
    '- **The phone app** has the same pop-up (Show tab); Sync from phone / Sync from website carry the mode, the ticks and the two minimums.',
    '## How the plan spends',
    '1. **Order the slabs that qualify** best to buy first, as Buy first in Your plan says: **Most money** - the predicted return on the money each takes, then the Chance of profit, the tie-breaker, the higher price; or **Best chance of profit**.',
    '2. **Skip** a predicted net under your minimum, fewer Card Ladder sales than your minimums, a slab kept out for its price, a line beyond the history.',
    '3. **Decide the copies** of each: the smallest of `(2 × capital ÷ slabs to buy) ÷ buy price`, `copies per card`, `money left ÷ buy price` - and on down the list until the money runs out.',
    '4. **The gate comes first:** in a red market with “Buy only when the market is green or amber” on, nothing is bought.',
    '## Keep in mind',
    '- The best kinds are a small part of what is sold: on 2026-12-20 (amber, 3 months, 14.1% under) minimums of 55% and 15% left 3 kinds and about 4% of the pool; 55% and 10% left 37%; 55% and 9%, 81%. A higher minimum buys surer slabs but you will meet fewer of them.',
    '- **Min chance starts at 55%**: looked back on every past month, slabs shown 50-55% made a profit about 4 times in 10; from 55% up, about 6 in 10. No Chance is shown above 85%, so the box stops there.',
    '- The kinds since 2026-12-20: “fails a rule” became two - a line whose part of the market ran 22%+ in 3 months (the weak one) and a line that fails only its own rule (close to the lines that pass) - and CGC is split into the newer and the older eras.',
    '- A slab with no Chance (beyond history, no Card Ladder price) is never bought, whatever is ticked.',
    '- One fall (2022-23) and one rise (2024-26) are behind every figure: read them as upper bounds.'].join('\n'),
    now: () => { const I = fcgInputs(), st = fcgKindStats(I); return (I.kmode === 'hand' ? 'picked by hand' : 'by minimums: chance <b>' + Math.round(I.kminp * 100) + '%</b>, ROI <b>' + (Math.round(I.kminroi * 1000) / 10) + '%</b>') + (st ? ' · <b>' + st.nOn + ' of ' + st.n + '</b> kinds on · ' + fcgN(st.picked) + ' of ' + fcgN(st.pool) + ' slabs sold last month (' + fcgShare(st.picked, st.pool) + ' of your pool)' : '') + ' · on Forecasting ' + Number(FCG.elig || 0).toLocaleString('en-US') + ' slab' + (FCG.elig === 1 ? '' : 's') + ' on view qualify' + (FCG.gated ? ', but the gate is red: nothing is bought' : '; the plan buys ' + (FCG.picks || []).length); }},
  fcg_bb: {t: 'Best to Buy', md: 1, m: [
    '> The slab’s place in the buy order: 1 is the slab the plan would spend on first. Buy first in Your plan chooses the order: Most money (below) or Best chance of profit (the Chance of profit to the whole percent first, then the tie-breaker, then the higher price - Best Chance’s order with its ties broken).',
    '## How it’s worked out (Most money, the default)',
    '1. **Every slab with a chance** on the page (Forecasting: inside your price band; Recording: every open and Yes row) is put in order:',
    '- the highest predicted return on the money it takes first, to 0.1%:',
    '   `return = Net ÷ (price paid + shipping)`',
    '- then the higher Chance of profit (this slab), to the whole percent',
    '- then the higher tie-breaker',
    '- then the higher price',
    '## Why the return and not the dollars',
    'From a fixed capital the most money comes from the best return on each dollar. Every slab of one kind of line at one % under is predicted the same return in percent, so ordering by Net in dollars would only buy the dearest slabs: fewer of them, about the same expected profit, a wider range. The chance bar and the minimums still decide which slabs qualify at all.',
    '2. **Number them** 1, 2, 3 …',
    '## What it means',
    'It is exactly the order the money goes in, so the green rows are the top places the capital reaches. Sort by it to see the best to buy first: Recording opens that way.',
    '## Keep in mind',
    '- It doesn’t depend on the capital, Slabs to buy, the copies, the bar or the gate; those only decide which places turn green.',
    '- It does depend on the Hold and the % under, because the Chance does. On Recording a vendor’s price can move a row up or down.',
    '- The number ignores the filters, so a slab keeps its place while you search.',
    '## The tie-breaker',
    'Two readings of the line, each ranked inside its month and its segment (era × grader × 10 / below 10) and added: the card’s other grades rose more than this one over the last 3 months (it tends to catch up), and a clean month (its sales close together). On busy lines the top fifth beat the bottom fifth by about 4 points over 3 months (ahead in 43 of 54 months); on thin lines by about 2. Small next to the market’s level: it orders slabs with the same Chance, it does not move the Chance.',
    '- The research’s third term (the slab cheap against the raw card) needs PriceCharting’s raw price and is left out: the forecast runs on Card Ladder alone.',
    '- Until 2026-11-23 the order inside a Chance was the deeper dip first; that did not hold up from a price one could really pay. Until 2026-12-08 the Chance came first and the return was not in the order.'].join('\n'),
    now: () => { const r = (FCG.rows || []).find(x => x.fcBB === 1); return r ? 'number 1 on Forecasting: <b>' + esc(r[1]) + '</b> ' + esc(r[25]) + ', return ' + fcgPct(fcgMoney(r)) + ' at a chance of ' + Math.round(r.fcP) + '%' : ''; }},
  fcg_bc: {t: 'Best Chance', md: 1, m: [
    '> The slab’s place by Chance of profit (this slab) alone. Slabs with the same chance share the place, shown with “=”.',
    '## How it’s worked out',
    '1. **Order by Chance**, to the whole percent, highest first.',
    '2. **Ties share a place:** if five slabs are at 62% and they come first, all five are 1=, and the next slab is 6.',
    '## What it means',
    'It shows honestly how many slabs the model sees as equally good: every slab of the same kind of line at the same % under. Many ties at the top mean the choice among them comes from something else: the tie-breaker, the price, or what you know about the card.',
    '## Keep in mind',
    '- Best to Buy follows Buy first (Most money: the predicted return first; Best chance of profit: the chance first) and breaks the ties; this column goes by the chance alone.',
    '- Like Best to Buy, it ignores the filters and the capital, and follows the Hold and the % under.'].join('\n'),
    now: () => { const r = (FCG.rows || []).find(x => x.fcBC === 1); return r ? 'the top chance on Forecasting is <b>' + Math.round(r.fcP) + '%</b>, shared by ' + r.fcBCn + ' slab' + (r.fcBCn === 1 ? '' : 's') : ''; }},
  fcg_order: {t: 'Buy first', md: 1, m: [
    '> Which slabs the money goes to first. The chance bar, the minimums, the share and the gate still decide which slabs may be bought at all; this only decides the order among them.',
    '## The two orders',
    '| Buy first | Order |',
    '|---|---|',
    '| **Most money** (the default) | the predicted return on the money each slab takes (Net ÷ price plus shipping), then the Chance of profit (to the whole percent), then the tie-breaker, then the higher price |',
    '| **Best chance of profit** | the Chance of profit (to the whole percent), then the tie-breaker, then the higher price |',
    '## When they differ',
    'They part when a kind of line with a lower chance is predicted a higher return: Most money buys it first, Best chance of profit buys the surer kind first. With a capital that buys every slab that clears the bar, the two orders buy the same slabs.',
    '## Where it acts',
    '- Forecasting (the green rows and Best to Buy), Recording (the green rows), Purchases’ Best to Buy and the order How the model did lists each past month’s slabs in (its baskets are bought as found, so the order hardly moves its figures).',
    '- The phone app has the same choice (Show tab); Sync from phone / Sync from website copy it.',
    '- Kept through a refresh in this browser.'].join('\n'),
    now: () => 'now: <b>' + (fcgInputs().order === 'chance' ? 'Best chance of profit' : 'Most money') + '</b>'},
  fcg_rng: {t: 'Range covers', md: 1, m: [
    '> How much the range under each Net and ROI holds: at 90%, 90% of past slabs like it did at least the low end.',
    '## How it’s worked out',
    '1. Each slab’s kind of line has a list of past returns (the history behind its Chance of profit).',
    '2. **The low end** is the point that (100 − covers)% of them landed under; **the top** the point that (100 − covers)% landed above.',
    '   `90%: low end = the 10th percentile, top = the 90th`',
    '3. Each is turned into dollars like the Net: `standard × ((1 + return) × (1 − fee) − (1 − % under))`.',
    '## How to read it',
    '- Below the low end is the miss the range allows for: 1 slab in 10 at 90%.',
    '- Above the top is a win, never a miss.',
    '- A higher figure draws a wider range (95%: the low end is lower); a lower one a narrower range that is missed more often.',
    '## Where it acts',
    '- Under every Net and ROI on Forecasting, Recording and Purchases, the plan’s Likely range, History’s predicted ranges, How the model did (at or above the low end) and the phone app.',
    '- It does not change what is bought: the chance bar does.',
    '- The steps are 5% because the past months’ odds are kept in 5% steps.'].join('\n'),
    now: () => { const I = fcgInputs(); return 'now: <b>' + Math.round(I.rng * 100) + '%</b> - ' + esc(fcgRngWord(I.rng)); }},
  fcg_sync: {t: 'Sync from phone', md: 1, m: [
    '> Copies the phone app’s Your Plan into these boxes, so this page plans with the same numbers the phone used at the show.',
    '## What is copied',
    '- Capital, Hold, % under (Forecasting’s and Recording’s), the shipping, the share a slab may take, the chance bar, the minimum ROI, net and Card Ladder sales, the market gate, Buy first and Range covers.',
    '- The price band and the copies are the website’s own.',
    '## How long',
    '- The copied boxes keep the phone’s values through a refresh until midnight, then go back to what they were.',
    '- A copied box you change by hand is yours again at once.',
    '## The other way',
    'Every change here is sent to the collector too, so the app’s **Sync from website** button can copy this plan onto the phone.'].join('\n')},
  fcg_spot: {t: 'Add to Pre-Sales Spotcheck', md: 1, m: [
    '> Sends the green rows of this page to History › Pre-Sales Spotcheck, where each slab is looked back on with the model, month by month since 2022.',
    '## What is sent',
    '- Every green row: the slab, its % under and price, its chance and its line’s reading today.',
    '- The settings of the moment: your Hold, the bar, the gate, the shipping, eBay’s fee.',
    '- Each click makes a new set, dated, from Forecasting or Recording.',
    '## What you get',
    'For each slab and each hold: how many times the model would have bought it since 2022, how many of those made money, and the ROI it expected against the ROI it made. Before you buy, it shows how the model has done on these exact cards.',
    '## Keep in mind',
    '- The sets are kept by the collector, so they show on every device a minute or two after sending.',
    '- A slab on a card Card Ladder has not read can’t be looked back on yet.'].join('\n'),
    now: () => { const m = fcgMode(), n = m === 'rc' ? ((FCR.res.rc || {}).green || []).length : m === 'fc' ? (FCG.picks || []).length : 0; return n ? '<b>' + n + '</b> green row' + (n === 1 ? '' : 's') + ' on this page would be sent' : 'no green rows on this page at these settings'; }}
});
