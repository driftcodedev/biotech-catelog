/* ---------------- Forecast > Graded cards > History (2026-11-04, Brett; first the Forecast History tab's Graded cards) ----------------
   "The capital and % under will simply draw from the variables in the graded forcasted page. For the circled green, we
   should show 1-month, 2, 3, 4, 5, and 6-month. In each month, I think all we need to show is mean roi for each and mean
   chance. For the column headers, lets show all 6. give the option to hide them and have a column toggle feature ...
   change that to reflect the record this plan button derived from the graded>planning section. We should add a purchased
   column indicating how much capital was spent, a date of purchase column. Then when I click on it, it should show the
   plan I recorded ... If I click it again then it closes ... the same columns as planning, but for each individual
   listing. Also include a favorites button column, and review button column"; "if forcasting page was set to 2-month
   hold, then the recorded plan should assume 2-month. the month hold should also be specified in a column"; "it is 6
   hold groups per plan"; "lets just assume PC price".
   THE REPLAY RUNS THE MODEL OF 2026-11-23 (graded_fc.js: the market's level, the kind of line, the hold): graded_hist.bin
   v3 carries each month's level (lv, up = not red, vs12), the odds of each cell known then (tab[month][hold - 1][cell] =
   [mean, 5% .. 95% grid]; first = the whole period's stood in), and the month's candidates by cell and grade in
   tie-breaker order: [card id, line index, the price bought at - the NEXT month's -, code (fcgSigOf), the return 1..6
   months after the buy x 1000, sales that month]. What follows describes the file before that day.
   The replay: graded_hist.bin (graded_forecast.build_hist) - every month since 2022 its best-ranked PriceCharting graded
   lines, the odds each group would have shown that month (only outcomes known by then; 2022 has too few, so it borrows
   the whole period's, marked *) and what each line did over the next 1..6 months. Graded Forecasting's plan is run on
   each month here, in the page, with that page's boxes (capital, % under, shipping, the price band, the share, the bar,
   the copies, the gate) and its Grading ticks, then scored at PriceCharting's price when the hold was up.
   The recorded plans: Graded > Planning's Record plan, kept by the collector (live.gplans); Actual = the slabs sold at
   PriceCharting's price of the month each hold ends (today's price while that month is still running).
   ON CARD LADDER SINCE 2026-11-06 (Brett, 2026-11-05): the replay is Card Ladder's (graded_forecast.py v2: every PSA and
   CGC grade a line of its own, lines = grade keys); Recorded Purchases' Actual and Pre-Sales Spotcheck use each line's
   own month-by-month figures from the model (the trend file's cf: the price then, the buy price, the month's median, the
   sales), so a slab is looked back exactly as the replay does. A plan recorded before the switch (its model is
   PriceCharting's) froze PriceCharting's price as std and Card Ladder's value as stdc; one after, Card Ladder's
   standard as std and PriceCharting's price as stdc - fhrBasis() tells them apart. */
const FHG = {doc: null, err: null, loaded: null, key: '', cells: null, todo: 0, busy: null, open: new Set(), trendBusy: false, trendMiss: new Set(),
  win: ['rp', 'rec', 'sc', 'sl'].includes(grLS('fhg-win', 'rp')) ? grLS('fhg-win', 'rp') : 'rp'};   // History's window: Forecasting Replay / Recorded Purchases / Pre-Sales Spotcheck
const FHG_LINE = {psa_10: 'PSA 10', grade_9_5: 'Grade 9.5', grade_9: 'Grade 9', grade_8: 'Grade 8', grade_7: 'Grade 7'};
const fhgLineName = l => FHG_LINE[l] || (/\|/.test(String(l)) ? grLabel(l) : String(l));
// a line's month-by-month figures from the model (trend file cf[gk] = [first YYYY-MM, price then, buy, month's median,
// sales, the line's reading that month - graded_forecast.month_codes: cell + 16 x (1 extended, 2 still falling, 4 its
// segment ran, 8 beyond the history then), -1 none]): {ym: {p, buy, w, n, c}}; undefined while the trend file loads, null
// when none, 'old' before the Card Ladder build (and before the model of 2026-11-23: no readings in it)
function fhCf(cid, gk) {
  const tr = GR.trend.get(+cid);
  if (!tr) { if (!FHG.trendMiss.has(+cid)) { fhrWantTrend(+cid); return undefined; } return FHG.trendBusy ? undefined : null; }
  if (!tr.cf) return 'old';
  const x = tr.cf[gk]; if (!x) return null;
  const m = new Map(); let i = fhsYi(x[0]);
  for (let k = 0; k < x[1].length; k++, i++) m.set(fhsYm(i), {p: x[1][k], buy: x[2][k], w: x[3][k], n: x[4][k], c: x[5] ? x[5][k] : null});
  m.codes = !!x[5];
  return m;
}
async function fhgLoad() {
  const b = Math.floor(Date.now() / 3600000);
  if (FHG.loaded === b) return;
  FHG.loaded = b;
  try {
    if (!HKEY) throw new Error('This page has no key for the graded data yet.');
    const res = await fetch('graded_hist.bin?t=' + b, {cache: 'no-store'});
    if (!res.ok) throw new Error(res.status === 404 ? 'The graded replay is not in this build yet - it is made with the graded data each morning.' : 'HTTP ' + res.status);
    const doc = await decryptGz(new Uint8Array(await res.arrayBuffer()), HKEY);
    if (!doc || !doc.months || !doc.cands) throw new Error('not a graded replay file');
    if (doc.v !== 3 || !doc.lv) throw new Error('The replay in this build still runs the model before 2026-11-23: the new one arrives with the next site build.');
    FHG.doc = doc; FHG.err = null; FHG.key = ''; FHG.cells = null;
  } catch (e) { FHG.err = e.message; }
  fhgRender(); fcgCheckPaint();
}
/* ---- THE THREE WINDOWS ON ONE PATTERN (2026-11-23, Brett: "all I really care about ... is the predicted ROI as a column, the
   predicted net as a column, and then the actual ROI, and then the actual net"; "I want them to be kind of similar in terms of
   format, similar columns ... and simplify things"; "maybe when I click on a card and I see it by month, I see a pop up of it,
   because otherwise it just gets very cluttered"; "for the predicted ... we'll have the predicted value and then the predictive
   range"): each window shows ONE hold at a time - History's Hold buttons are Your plan's Hold for -, a row per month (Forecasting
   Replay), per record (Recorded Purchases) or per set (Pre-Sales Spotcheck) with the same five figures: Predicted Net, ROI and
   Range, Actual Net and ROI. A row opened lists its cards with the same five; a card opens a pop-up with its months. The replay
   picks each month's own cards with the model as it stood then (today's list is never used for a past month); the other two
   keep the same cards throughout. ---- */
// Graded Forecasting's boxes and Grading ticks, as the replay uses them
function fhgSettings() {
  const I = fcgInputs(), lines = new Set();
  for (const gk of GF.fc.gsel) { const l = FCG_LINE(gk); if (l && FHG.doc) { const i = FHG.doc.lines.indexOf(l); if (i >= 0) lines.add(i); } }
  return Object.assign({}, I, {h: fhH(), fee: fcgFee(), lines});
}
// History looks back at holds: with No hold in Your plan (2026-12-08) it shows 1 month, and the Hold bar says so
const fhH = () => Math.max(1, fcgInputs().h);
const fhgKey = S => JSON.stringify(Object.assign({}, S, {lines: [...S.lines].sort()})) + '|' + (FHG.doc ? FHG.doc.t : '');   // the shown hold only
const fhgQ = (t, p) => t.q[Math.round(p * 20) - 1];       // the replay's grids run 5% .. 95%: the p-quantile (0.1 -> t.q[1], 0.9 -> t.q[17])
const fhRngC = () => fcgInputs().rng || 0.9;              // Range covers in Your plan (2026-12-10): a slab's range runs from the (1 - c) to the c point of its kind's grid
/* EVERY SLAB THAT QUALIFIED, BOUGHT AS FOUND (2026-12-21, g92). Brett: "when we determine the actual for historical events, what
   cards are being selected? ... I would prefer that it's as accurate as possible and more representative"; "it operates under the
   assumption that all cards will be available". Until then a month's plan was ONE basket - the top of the buy list (the best
   kind first, inside a kind the best-ranked and the dearer first) from the 16 best-ranked slabs of each kind and grade: about
   44 slabs of the 410 that qualified, and with every kind ticked it had the pick of the best kinds (it made +16.4% over 2
   months where the slabs that qualified made +12.1%; card-data research E168). Now:
   - fhgRows: EVERY slab of the month that passes Your plan's boxes (graded_hist.bin carries every candidate since this day);
   - a month's plan is the average of FHG_B baskets bought AS FOUND - the qualifying slabs in a random order (seeded, so the
     figures stand still), each up to the most a slab may take, the copies and the capital: predicted (the middles added up),
     the money, the actual, and the unlucky / lucky basket (1 in 10 either way) and the share of baskets that profited;
   - the plan's range and its chance come from the basket simulation on FHG_K of those baskets, averaged;
   - two checks over the slabs themselves: the share that made money beside the Chance they were shown, and the middle
     slab's ROI beside the predicted middle.
   A cell keeps its old names (n, picks, exp, out, spent, lo, hi, p, actual, roi, atAbove, above, sold) so the rows, the boxes
   and How the model did read it as before: n and picks are the qualifying slabs now, bn the slabs in an average basket. */
const FHG_B = 200, FHG_K = 4, FHG_SHOW = 200;
function fhgRows(mi, h, S) {
  const doc = FHG.doc, QD = {qs: doc.qs}, tabs = doc.tab[mi][h - 1], be = fcgBreak(S.disc, S.fee), rows = [], ts = {}, cap = doc.cap || 0.85, rc = S.rng || 0.9;
  for (const c of doc.cands[mi]) {
    const li = c[1], std = c[2];
    if (!S.lines.has(li) || std < S.pmin || std > S.pmax) continue;
    const buy = std * (1 - S.disc) - S.ship; if (!(buy > 0)) continue;
    if (!fcgSalesOk(c[10], S)) continue;                              // fewer Card Ladder sales THAT month than your minimum
    if (c.length > 11 && !fcgSales12Ok(c[11], S)) continue;           // ... or in the 12 months to it (2026-12-19; a replay file from before has no count)
    const sg = fcgSigOf(c[3]); if (sg.f & FCG_F.beyond) continue;      // beyond the history as it read that month: no Chance, no money
    const g = sg.g, grid = tabs[g]; if (!grid) continue;
    if (!fcgKindOk(g, null, S)) continue;                             // the Kinds pop-up, by hand (2026-12-20): only the ticked kinds, as the line read that month (the replay buys at the plan's % under)
    const t = ts[g] || (ts[g] = {mean: grid[0], q: grid.slice(1)});
    const en = fcgNet(std, fcgMid(QD, t), S.disc, S.fee);   // the middle outcome (2026-12-09; it was the average)
    if (!fcgMinOk(en, en / (buy + S.ship), S)) continue;            // under your minimum ROI that month (on the price plus the shipping)
    const y = c[4 + h - 1];
    rows.push({cid: c[0], li, std, pct: sg.tb == null ? -1 : sg.tb, g, t, buy, en, lo: fcgNet(std, fhgQ(t, 1 - rc), S.disc, S.fee), hi: fcgNet(std, fhgQ(t, rc), S.disc, S.fee),
               p: Math.min(cap, 1 - fcgCdf(QD, t, be)), y: y == null ? null : y / (doc.yscale || 1000), s: c.length > 12 ? c[12] : null});
  }
  const byChance = (a, b) => Math.round(b.p * 100) - Math.round(a.p * 100) || b.pct - a.pct || b.std - a.std;
  rows.sort(S.order === 'chance' ? byChance : (a, b) => Math.round(b.en / (b.buy + S.ship) * 1000) - Math.round(a.en / (a.buy + S.ship) * 1000) || byChance(a, b));   // buy order: for the list only - the baskets are bought as found
  return {elig: rows.filter(r => r.p >= S.minp), gated: !!(S.gate && !doc.up[mi]), best: rows.reduce((b, r) => Math.max(b, r.p), 0)};
}
// a hold decided in month mi is over when the month it is sold in is complete: bought the month after, sold h months on
const fhgDone = (mi, h) => mi + 1 + h <= FHG.doc.months.length - 1;
const fhgAt = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : null;
function fhgCell(mi, h, S) {
  const doc = FHG.doc, P = fhgRows(mi, h, S), E = P.gated ? [] : P.elig, done = fhgDone(mi, h), n = E.length;
  const c = {n, copies: n, gated: P.gated, best: P.best, done, bn: 0, spent: 0, out: 0,
             picks: E.map(r => [r.cid, r.li, r.std, r.buy, 1, r.p, r.en, r.y, r.lo, r.hi, r.s])};
  if (!n) return c;
  c.sold = fhSold(E.map(r => r.s), h);
  let seed = (mi * 7919 + h * 104729 + 12345) >>> 0; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; };
  const minBuy = E.reduce((m, r) => Math.min(m, r.buy), Infinity), per = S.cap * S.share, idx = E.map((_, i) => i);
  const B = [], sims = [];
  for (let b = 0; b < FHG_B; b++) {                      // one basket: the qualifying slabs as found (a random order), until the money is gone
    let left = S.cap, k = 0, out = 0, pn = 0, an = 0, outP = 0, np = 0, spent = 0; const pk = b < FHG_K ? [] : null;
    for (let i = 0; i < n && left >= minBuy; i++) {
      const j = i + Math.floor(rnd() * (n - i)), x = idx[i]; idx[i] = idx[j]; idx[j] = x;
      const r = E[idx[i]], q = Math.min(Math.floor(per / r.buy), S.copies, Math.floor(left / r.buy)); if (!(q > 0)) continue;
      left -= q * r.buy; k += q; spent += q * r.buy; out += q * (r.buy + S.ship); pn += q * r.en;
      if (r.y != null) { np += q; outP += q * (r.buy + S.ship); an += q * fcgNet(r.std, r.y, S.disc, S.fee); }
      if (pk) pk.push({fcQ: q, fcS: r.std, fcT: r.t, fcD: S.disc});
    }
    if (!k) continue;
    B.push({k, out, spent, pn, an: np ? an : null, roi: np && outP ? an / outP : null});
    if (pk && pk.length) sims.push(fcgBasket({qs: doc.qs, cap: doc.cap || 0.85}, pk, S, S.fee, 500));
  }
  if (!B.length) { c.n = 0; c.copies = 0; c.picks = []; c.dear = n; return c; }   // nothing fits the most a slab may take
  const avg = (L, f) => L.reduce((s, x) => s + f(x), 0) / L.length;
  Object.assign(c, {bn: avg(B, x => x.k), spent: avg(B, x => x.spent), out: avg(B, x => x.out), exp: avg(B, x => x.pn)});
  if (sims.length) Object.assign(c, {lo: avg(sims, x => x.lo), hi: avg(sims, x => x.hi), p: avg(sims, x => x.p)});
  const R = B.filter(x => x.an != null), priced = E.filter(r => r.y != null);
  c.priced = priced.length;
  if (done && R.length) {
    const nets = R.map(x => x.an).sort((a, b) => a - b), rois = R.map(x => x.roi).sort((a, b) => a - b);
    Object.assign(c, {actual: avg(R, x => x.an), roi: avg(R, x => x.roi), alo: fhgAt(nets, 0.1), ahi: fhgAt(nets, 0.9), rlo: fhgAt(rois, 0.1), rhi: fhgAt(rois, 0.9), won: R.filter(x => x.an > 0).length / R.length});
    c.atAbove = c.lo != null && c.actual >= c.lo; c.above = c.hi != null && c.actual >= c.hi;
    // the slabs themselves: how many made money beside the Chance they were shown; the middle slab beside the predicted middle
    const real = priced.map(r => fcgNet(r.std, r.y, S.disc, S.fee) / (r.buy + S.ship)).sort((a, b) => a - b);
    Object.assign(c, {sw: real.filter(v => v > 0).length / real.length, sp: avg(priced, r => r.p), smid: real[Math.floor((real.length - 1) / 2)], pmid: avg(priced, r => r.en / (r.buy + S.ship))});
  }
  return c;
}
// the months' cells at the shown hold, a slice at a time between frames (each runs a 1,000-draw basket)
function fhgRun() {
  if (!FHG.doc) return;
  const S = fhgSettings(), key = fhgKey(S);
  if (FHG.key === key && FHG.cells && !FHG.todo) return;
  if (FHG.busy && FHG.busy.key === key) return;
  const doc = FHG.doc, M = doc.months.length, h = S.h, cells = new Array(M).fill(null), job = FHG.busy = {key, i: 0};
  FHG.key = key; FHG.cells = cells; FHG.h = h; FHG.todo = M;
  const step = () => {
    if (FHG.busy !== job) return;
    const t0 = performance.now();
    while (job.i < M && performance.now() - t0 < 40) { cells[job.i] = fhgCell(job.i, h, S); job.i++; }
    FHG.todo = M - job.i;
    const note = $('fhg-run'); if (note) note.textContent = FHG.todo ? 'Running the plans… ' + job.i + ' of ' + M : '';
    if (FHG.todo) setTimeout(step, 0); else { FHG.busy = null; fhgPaint(); fcgCheckPaint(); }
  };
  setTimeout(step, 0);
}
/* DID IT SELL? (2026-12-19, Brett: "see how many of them sold at or above my selling price, as well as how many did not"): each
   replay candidate carries the months after the month it was bought in to the first Card Ladder sale of its line at the price it
   was bought at (the month's middle price) or more - 1..6 - or, when none, minus the months known (graded_forecast._first_buyer).
   fhSold -> {yes, no, n}: of the slabs picked, how many found such a buyer within the hold, how many did not (the hold over),
   the rest not known yet. A buyer of SOME copy at that price: an upper bound on a seller's chance. */
function fhSold(ss, h) {
  let yes = 0, no = 0;
  for (const s of ss) { if (s == null) continue; if (s > 0 && s <= h) yes++; else if ((s > 0 && s > h) || (s <= 0 && -s >= h)) no++; }
  return {yes, no, n: yes + no};
}
const fhSoldWord = (sd, h) => !sd || !sd.n ? '' : sd.yes + ' of ' + sd.n + ' found a buyer at or above their price within ' + h + ' mo';
function fhSoldOne(s, h) {
  if (s == null) return '';
  if (s > 0 && s <= h) return 'a buyer at or above the price after ' + s + ' mo';
  if ((s > 0 && s > h) || (s <= 0 && -s >= h)) return 'no buyer at or above the price within ' + h + ' mo' + (s > 0 ? ' (one after ' + s + ')' : '');
  return 'buyer not known yet';
}
/* ---- the five figures, the same in the three windows, their opened rows and the pop-up ---- */
const fhDash = '<span class="dim">-</span>';
const fhCls = v => v > 0 ? 'up' : v < 0 ? 'down' : '';
const fhLevel = lv => '<b class="fc-light fc-light-' + esc(lv) + '">' + esc(lv) + '</b>';
const fhMonthWord = ym => MONTHS_S[+String(ym).slice(5, 7) - 1] + ' ' + String(ym).slice(0, 4);
// P = {net, roi, lo, hi, base} (lo / hi may be null; base = the money spent, the ROI's base) or null; A = {net, roi, tip, mark} or
// {msg}; money = fcMoney (plans) or fcMoney2 (a slab). FOUR CELLS SINCE 2026-12-10 (Brett: "rather having predicted value and
// predicted range column for price and roi, we could simply have them as one column"): Predicted Net and ROI, each with its
// range under it (Range covers in Your plan), and Actual Net (above the top / in range / below the low end) and ROI
const fhVerdict = (P, an) => !P || P.lo == null || an == null ? null : P.hi != null && an >= P.hi ? 'above' : an >= P.lo ? 'in' : 'below';
const fhMarkHtml = v => v === 'above' ? ' <span class="up fh-mark">above the top</span>' : v === 'in' ? ' <span class="dim fh-mark">in range</span>' : v === 'below' ? ' <span class="down fh-mark">below</span>' : '';
function fhCells(P, A, money) {
  const td = (s, tip) => '<td class="num"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + s + '</td>';
  const base = P ? (P.base != null ? P.base : P.roi ? P.net / P.roi : null) : null;
  const rng = (lo, hi, f) => lo == null || hi == null ? '' : '<span class="fcg-rng">' + f(lo) + ' to ' + f(hi) + '</span>';
  let s = P ? td(money(P.net) + rng(P.lo, P.hi, money)) + td(fcPct(P.roi, 1) + (base ? rng(P.lo == null ? null : P.lo / base, P.hi == null ? null : P.hi / base, v => fcPct(v, 1)) : '')) : td(fhDash) + td(fhDash);
  if (A && A.net != null) {
    const mark = A.mark != null ? ' <span class="dim fh-mark">' + esc(A.mark) + '</span>' : fhMarkHtml(fhVerdict(P, A.net));
    const tipR = A.lo != null ? 'Under it: 1 basket in 10 made less than the first figure, 1 in 10 more than the second (the slabs bought as found)' : '';
    s += td('<b class="' + fhCls(A.net) + '">' + money(A.net) + '</b>' + mark + rng(A.lo, A.hi, money), A.tip || tipR) + td('<b class="' + fhCls(A.roi) + '">' + fcPct(A.roi, 1) + '</b>' + rng(A.rlo, A.rhi, v => fcPct(v, 1)), tipR);
  } else s += td('<span class="dim">' + esc((A && A.msg) || '-') + '</span>') + td(fhDash);
  return s;
}
// the four boxes over a window's results: how many, the predicted and the actual on average, how often inside the range
function fhStats(L, o) {
  const n = L.length, avg = k => n ? L.reduce((s, x) => s + x[k], 0) / n : null, money = o.money || fcMoney;
  const ins = L.filter(x => x.lo != null && x.an >= x.lo).length, ar = avg('ar');   // at or above the low end (2026-12-10; it was inside the range)
  const box = (k, v, d, cls) => '<div class="stat"><div class="k">' + k + '</div><div class="v' + (cls ? ' ' + cls : '') + '">' + v + '</div><div class="d">' + d + '</div></div>';
  return '<div class="stats fc-stats fh-stats">' + box(esc(o.what), String(n), esc(o.of || '')) +
    box('Predicted, average ' + o.one, n ? fcPct(avg('pr'), 1) : '-', n ? money(avg('pn')) + ' net' : '') +
    box('Actual, average ' + o.one, n ? fcPct(ar, 1) : '-', n ? money(avg('an')) + ' net' : '', n ? fhCls(ar) : '') +
    box('Actual at or above the predicted low end', n ? ins + ' of ' + n : '-', esc(o.unit) + ' · Range covers ' + Math.round(fhRngC() * 100) + '%') +
    (o.sold && o.sold.n ? box('Slabs with a buyer at or above their price', Math.round(o.sold.yes / o.sold.n * 100) + '%', o.sold.yes + ' of ' + o.sold.n + ' within the hold (Card Ladder’s sales)') : '') +
    (o.extra ? o.extra.map(x => box(x[0], x[1], x[2], x[3])).join('') : '') + '</div>';
}
const fhgName = cid => { const r = idRow.get(+cid); return r ? [r[1], String(r[2] || '').replace(/^Pokemon /, '')] : ['card ' + cid, '']; };   // the catalog's name and set
function fhCardName(cid, gk) {                            // a slab's card name, set (and number) and grade, as the graded pages show them
  const base = GR.doc ? fcrMap().get(cid + '|' + gk) : null;
  const no = base && base[3] && !String(base[1] || '').includes('#' + base[3]) ? ' · #' + base[3] : '';   // the number once: most names carry it already
  const nm = base ? [base[1], String(base[2] || '').replace(/^Pokemon /, '') + no] : fhgName(cid);
  return {name: nm[0], set: nm[1], grade: base ? base[25] : grLabel(gk)};
}
// Review and Trend for a slab of a History list (2026-12-19, Brett: "i want the review button and trend button for each slab
// available for me to click"): the graded view's own Review and Trend of that card and grade - they went from these lists
// with the 2026-11-23 redesign. A slab that is no row of the graded view as it is now has none to open.
function fhRvTr(cid, gk) {
  const k = cid + '|' + gk, base = GR.doc ? fcrMap().get(k) : null;
  if (!base) return '<span class="dim" title="This card and grade is not a row of the graded view as it is now, so there is no Review or Trend to open">-</span>';
  const c = (GR.doc.cards || {})[String(cid)] || {};
  return '<span class="fh-rt">' + (c.pid ? '<button type="button" class="rvb fh-rv' + (base[41] === 1 ? ' same' : base[41] === 0 ? ' diff' : '') + '" data-k="' + esc(k) + '" title="Compare PriceCharting’s card with Card Ladder’s">Review</button>' : '') +
    '<button type="button" class="tbtn fh-tr" data-k="' + esc(k) + '" title="This slab month by month: Card Ladder’s price and sales of the grade, PriceCharting’s beside them">Trend</button></span>';
}
// a card row of an opened row: the name opens its pop-up (the % under, shipping and fee it is looked back with ride on the button)
function fhCardRow(k, P, A) {
  const N = fhCardName(k.cid, k.gk);
  return '<tr><td class="fh-cardc"><button type="button" class="fhc-open" data-cid="' + esc(k.cid) + '" data-gk="' + esc(k.gk) + '" data-d="' + k.d + '" data-ship="' + k.ship + '" data-fee="' + k.fee + '" title="This card month by month">' + esc(N.name) + '</button>' +
    '<br><span class="dim">' + esc(N.set) + ' · </span><b>' + esc(N.grade) + '</b>' + (k.down ? '<span class="dim" title="' + esc('No Card Ladder line of its own for this half grade: looked back on as ' + grLabel(k.down) + ' (rounded down)') + '"> as ' + esc(grLabel(k.down)) + ' ↓</span>' : '') +
    (k.sub ? '<span class="dim"> · ' + esc(k.sub) + '</span>' : '') + (k.html || '') + '</td>' + fhCells(P, A, fcMoney2) + '<td class="fh-rtc">' + fhRvTr(k.cid, k.gk) + '</td></tr>';
}
const fhCardTable = (rows, first) => '<table class="fhd"><thead><tr class="grp"><th></th><th colspan="2" class="band">Predicted</th><th colspan="2" class="band">Actual</th><th></th></tr>' +
  '<tr><th>' + (first || 'Card') + '</th><th class="num">Net</th><th class="num">ROI</th><th class="num">Net</th><th class="num">ROI</th><th>Review · Trend</th></tr></thead><tbody>' + rows + '</tbody></table>';
// the Hold buttons (History's and the pop-up's): Your plan's Hold for
const fhHoldBar = () => { const h = fhH(); return '<span class="fh-hold"><b>Hold</b><span class="fh-seg" role="group" aria-label="Hold in months">' + [1, 2, 3, 4, 5, 6].map(k => '<button type="button" data-fhh="' + k + '"' + (k === h ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + k + ' mo</button>').join('') + '</span>' + (fcgInputs().h === 0 ? '<span class="dim"> Your plan is on No hold, which has nothing to look back on: History shows 1 month.</span>' : '') + '</span>'; };
function fhSetHold(h) { const sel = $('fcg-h'); if (!sel || +sel.value === h) return; sel.value = String(h); fcgChanged(); if (FHC.k) fhcPaint(); }
/* ---- the replay's rows: one per month, newest first, at the shown hold ---- */
function fhgCards() {
  const box = $('fhg-cards'); if (!box) return;
  if (!FHG.doc || !FHG.cells || FHG.todo) { box.innerHTML = ''; return; }
  const cs = FHG.cells.filter(c => c && c.n), done = cs.filter(c => c.roi != null), red = FHG.cells.filter(c => c && c.gated).length;
  const sold = cs.reduce((a, c) => { if (c.sold) { a.yes += c.sold.yes; a.n += c.sold.n; } return a; }, {yes: 0, n: 0});
  // the three checks (2026-12-21): the slabs' Chance, the middle slab, and the plan's own chance, each beside what happened
  const k = done.length, av = f => k ? done.reduce((s, c) => s + f(c), 0) / k : null, pc = v => Math.round(v * 100) + '%';
  const np = done.reduce((s, c) => s + (c.priced || 0), 0), sw = np ? done.reduce((s, c) => s + c.sw * c.priced, 0) / np : null, sp = np ? done.reduce((s, c) => s + c.sp * c.priced, 0) / np : null;
  const dp = done.filter(c => c.p != null), pp = dp.length ? dp.reduce((s, c) => s + c.p, 0) / dp.length : null, won = dp.length ? dp.reduce((s, c) => s + c.won, 0) / dp.length : null;
  const extra = !k ? [] : [
    ['Chance of profit, checked', pc(sw) + ' made money', 'of the ' + np.toLocaleString('en-US') + ' slabs that qualified; the model showed ' + pc(sp) + ' on average', sw >= sp - 0.05 ? 'up' : 'down'],
    ['The middle slab, checked', fcPct(av(c => c.smid), 1), 'the middle slab’s ROI, the average month; predicted ' + fcPct(av(c => c.pmid), 1), fhCls(av(c => c.smid))],
    ['Your slabs together, checked', won == null ? '-' : pc(won) + ' of baskets profited', pp == null ? '' : 'the plan’s chance showed ' + pc(pp) + ' on average (' + Math.round(av(c => c.bn)) + ' slabs a basket)', won == null ? '' : won >= pp - 0.05 ? 'up' : 'down']];
  box.innerHTML = fhStats(done.map(c => ({pn: c.exp, pr: c.out ? c.exp / c.out : 0, an: c.actual, ar: c.roi, lo: c.lo, hi: c.hi})),
    {what: 'Months with a result', of: 'of ' + cs.length + ' with slabs that qualified' + (red ? ' · ' + red + ' red months sat out (the gate)' : ''), one: 'month', unit: 'months', sold, extra});
}
function fhgRowsData() {
  if (!FHG.doc || !FHG.cells || FHG.todo) return [];
  const doc = FHG.doc, out = [];
  for (let mi = doc.months.length - 1, o = 0; mi >= 0; mi--, o++) {
    const c = FHG.cells[mi] || {}, r = [o];
    r.mi = mi; r.m = doc.months[mi]; r.g = doc.lv[mi]; r.c = c;
    r.pn = c.n ? c.exp : null; r.pr = c.n && c.out ? c.exp / c.out : null; r.lo = c.n ? c.lo : null; r.an = c.actual == null ? null : c.actual; r.ar = c.roi == null ? null : c.roi;
    out.push(r);
  }
  return out;
}
function fhgRow(r) {
  const doc = FHG.doc, c = r.c, first = doc.first && doc.first[r.mi], pc = v => Math.round(v * 100) + '%';
  const sub = !c.n ? (c.gated ? 'market red: the gate keeps the plan out' : c.dear ? c.dear + ' qualified, each over the most one slab may take' : 'no slab cleared your boxes' + (c.best ? ' · best chance ' + Math.round(c.best * 100) + '%' : ''))
    : c.n.toLocaleString('en-US') + ' slab' + (c.n > 1 ? 's' : '') + ' qualified · a basket: ' + Math.round(c.bn) + ' slab' + (Math.round(c.bn) === 1 ? '' : 's') + ', ' + fcMoney(c.spent) + ' spent' + (c.sold && c.sold.n ? ' · ' + fhSoldWord(c.sold, FHG.h || 1) : '');
  const chk = c.sw == null ? '' : '<br><span class="dim fh-sub" title="Of the slabs that qualified: the share that made money beside the Chance of profit they were shown, and the middle slab’s ROI beside the predicted middle">' + pc(c.sw) + ' made money (Chance ' + pc(c.sp) + ') · middle slab ' + fcPct(c.smid, 1) + ' (predicted ' + fcPct(c.pmid, 1) + ')</span>';
  const A = !c.n ? {msg: ''} : c.actual != null ? {net: c.actual, roi: c.roi, lo: c.alo, hi: c.ahi, rlo: c.rlo, rhi: c.rhi, tip: c.priced < c.n ? c.priced + ' of the ' + c.n + ' slabs had a Card Ladder price when the hold was up' : ''} : {msg: c.done ? 'no price' : 'hold not up yet'};
  return '<td><span class="fh-tw"></span><b>' + esc(r.m) + '</b> ' + fhLevel(r.g) + (first ? ' <span class="dim" title="Too few outcomes at this market level were known yet that month: the odds of the whole period stand in (hindsight - the predictions here look ahead)">*</span>' : '') +
    '<br><span class="dim fh-sub">' + esc(sub) + '</span>' + chk + '</td>' + fhCells(c.n ? {net: c.exp, roi: c.out ? c.exp / c.out : null, lo: c.lo, hi: c.hi, base: c.out} : null, A, fcMoney);
}
function fhgDetail(r) {                                  // a month opened: the slabs that qualified, at the shown hold
  const doc = FHG.doc, c = r.c, S = fhgSettings(), h = FHG.h || S.h;
  if (!c || !c.n) return '<p class="dim">' + (c && c.gated ? 'No buys: the market was red and “Buy only when the market is green or amber” is on.' : c && c.dear ? 'No buys: the ' + c.dear + ' slab' + (c.dear > 1 ? 's' : '') + ' that qualified each cost more than ' + fcgCapWord(S) + '.' : 'No buys: no slab cleared your boxes that month' + (c && c.best ? ' (best chance ' + Math.round(c.best * 100) + '%)' : '') + '.') + '</p>';
  const j = fhsYi(r.m), rows = c.picks.slice(0, FHG_SHOW).map(p => {
    const [cid, li, std, buy, q, ch, en, y, lo, hi, sd] = p, real = y == null ? null : fcgNet(std, y, S.disc, S.fee), sw = fhSoldOne(sd, h);
    return fhCardRow({cid, gk: doc.lines[li], d: S.disc, ship: S.ship, fee: S.fee, sub: 'price ' + fcMoney2(buy) + ' · chance ' + Math.round(ch * 100) + '%' + (sw ? ' · ' + sw : '')},
      {net: q * en, roi: en / (buy + S.ship), lo: lo == null ? null : q * lo, hi: hi == null ? null : q * hi, base: q * (buy + S.ship)}, real == null ? {msg: c.done ? 'no price when the hold was up' : 'hold not up yet'} : {net: q * real, roi: real / (buy + S.ship)});
  }).join('');
  return '<p class="dim fh-dnote">The ' + c.n.toLocaleString('en-US') + ' slab' + (c.n > 1 ? 's' : '') + ' that passed your boxes at the end of ' + fhMonthWord(r.m) + (c.n > FHG_SHOW ? ' - the first ' + FHG_SHOW + ' in buy order are listed' : ', in buy order') + '. Each is bought in ' + fhMonthWord(fhsYm(j + 1)) + ' at that month’s price, ' + fcgDiscWord(S.disc) + ' under less the shipping, and sold in ' + fhMonthWord(fhsYm(j + 1 + h)) +
    '. The month’s own figures are the average of ' + FHG_B + ' baskets of about ' + Math.round(c.bn) + ' of these, bought as found (a random order) with your capital. <b>Click a card to see it month by month.</b></p>' + fhCardTable(rows);
}
const fhxColspan = id => [...document.querySelectorAll('#' + id + '-t thead tr:last-child th')].filter(th => !th.classList.contains('col-hidden')).length || 40;
function fhxInsert(id, t, isOpen, detail) {               // the opened rows' details, under each
  const tb = $('rows-' + id), n = fhxColspan(id);
  [...tb.children].forEach(tr => { if (!tr.classList.contains('fhx')) { const r = t.view.find(x => String(x.key) === tr.dataset.key); tr.classList.toggle('open', !!(r && isOpen(r))); if (r && isOpen(r)) { const x = document.createElement('tr'); x.className = 'fhx'; x.innerHTML = '<td data-ci="x" colspan="' + n + '"><div class="fhx-in">' + detail(r) + '</div></td>'; tr.after(x); } } });
}
const FHT_NEW = [{v: 'one-hold-2026-11-23', reset: true}, {v: 'merged-2026-12-10', reset: true}];   // the columns were rebuilt: saved eyes, order and widths start over
tables.fhg = makeTable('fhg', {rows: fhgRowsData, noun: 'months', ranges: [], labels: {}, defaults: {}, root: '#fhg-rp', name: 'Forecast · graded history replay', inserted: FHT_NEW,
  key: r => { r.key = r.m; return r.m; }, hay: r => r.m, row: fhgRow, rowClass: () => 'fhg-row',
  after: t => fhxInsert('fhg', t, r => FHG.open.has('m:' + r.m), fhgDetail)});
/* ---- the card pop-up: one slab month by month at the shown hold ---- */
// one slab looked back, month by month since 2022: its own Card Ladder line's price and reading that month (the trend file's
// cf: its cell, beyond the history then or not), the market's level then and the odds of its kind known then (the replay's lv
// and tab); bought the month AFTER at that month's price, d under less the shipping, sold the hold later after eBay's fee.
// The prediction's net is its kind's mean, its range the 10% to 90% of its kind's grid. A month counts when the line had a
// price in it (the middle of its sales, 3 or more) and in the month after (the newest month: its own price, nothing bought yet).
function fhLook(cid, gk, d, ship, fee) {
  const doc = FHG.doc;
  if (!doc) return {loading: true};
  if (!FCG_LINE(gk)) return {why: 'not a PSA or CGC grade'};
  const M = fhCf(cid, gk);
  if (M === undefined) return {loading: true};
  if (M === 'old' || (M && !M.codes)) return {why: 'its month-by-month readings arrive with the next site build'};
  if (!M) return {why: 'no Card Ladder sales of it on file (Card Ladder has not read the card, or no ' + grLabel(gk) + ' sale)'};
  const lastI = fhsYi(doc.last || doc.months[doc.months.length - 1]), price = v => v && v.w != null && (v.n || 0) >= 3 ? v.w : null, months = [];
  doc.months.forEach((ym, mi) => {
    const j = fhsYi(ym), x = M.get(ym), p = price(x);
    if (p == null || x.c == null || x.c < 0) return;
    const std = j >= lastI ? p : price(M.get(fhsYm(j + 1)));
    if (std == null) return;
    const cell = x.c & 15, fl = x.c >> 4, buy = std * (1 - d) - ship, row = {ym, mi, lv: doc.lv[mi], p, std, buy, cell, fl, h: []}, rc = fhRngC();
    for (let h = 1; h <= 6; h++) {
      const grid = fl & 8 ? null : ((doc.tab[mi] || [])[h - 1] || [])[cell];   // beyond the history then: no prediction
      if (!grid || !(buy > 0)) { row.h.push(null); continue; }
      const en = fcgNet(std, fhgQ({q: grid.slice(1)}, 0.5), d, fee), pend = j + 1 + h > lastI;   // the middle outcome (2026-12-09)
      let an = null;
      if (!pend) { const p2 = price(M.get(fhsYm(j + 1 + h))); if (p2 != null) an = fcgNet(std, Math.min(5, Math.max(-0.95, p2 / std - 1)), d, fee); }
      const gq = {q: grid.slice(1)};
      row.h.push({en, e: en / (buy + ship), lo: fcgNet(std, fhgQ(gq, 1 - rc), d, fee), hi: fcgNet(std, fhgQ(gq, rc), d, fee), base: buy + ship, an, a: an == null ? null : an / (buy + ship), pend, t: {mean: grid[0], q: grid.slice(1)}});
    }
    months.push(row);
  });
  return {months: months.reverse()};
}
const FHC = {k: null};
function fhcOpen(k) { FHC.k = k; fhcPaint(); }
function fhcClose() { FHC.k = null; const p = $('fhc-pop'); if (p) p.remove(); }
function fhcPaint() {
  const k = FHC.k; if (!k) return;
  const h = fhH(), N = fhCardName(k.cid, k.gk), L = fhLook(k.cid, k.gk, k.d, k.ship, k.fee);
  let body;
  if (L.loading) body = '<p class="dim">Loading the card’s months…</p>';
  else if (!L.months) body = '<p class="dim">' + esc('Not looked back: ' + L.why + '.') + '</p>';
  else if (!L.months.length) body = '<p class="dim">No month to look back on: the model reads a line in a month with 3 or more sales of it, and it has to have a price the month after to be bought at.</p>';
  else {
    const rows = L.months.map(m => {
      const x = m.h[h - 1], P = x ? {net: x.en, roi: x.e, lo: x.lo, hi: x.hi, base: x.base} : null;
      const A = !x ? {msg: m.fl & 8 ? 'beyond history that month: no prediction' : 'no prediction'} : x.an != null ? {net: x.an, roi: x.a} : {msg: x.pend ? 'hold not up yet' : 'no price at the end'};
      return '<tr><td><b>' + esc(m.ym) + '</b> ' + fhLevel(m.lv) + '</td><td class="num dim" title="bought the month after, at that month’s price">' + fmtMoneyPlain(m.std) + '</td>' + fhCells(P, A, fcMoney2) + '</tr>';
    }).join('');
    const done = L.months.map(m => m.h[h - 1]).filter(x => x && x.an != null);
    body = fhStats(done.map(x => ({pn: x.en, pr: x.e, an: x.an, ar: x.a, lo: x.lo, hi: x.hi})), {what: 'Months with a result', of: 'of ' + L.months.length + ' it had a price', one: 'month', unit: 'months', money: fcMoney2}) +
      '<div class="fhc-wrap"><table class="fhd"><thead><tr class="grp"><th colspan="2"></th><th colspan="2" class="band">Predicted</th><th colspan="2" class="band">Actual</th></tr>' +
      '<tr><th>Month</th><th class="num">Price</th><th class="num">Net</th><th class="num">ROI</th><th class="num">Net</th><th class="num">ROI</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
  const html = '<div class="fhs-popbox fhc-box" role="dialog" aria-label="' + esc(N.name + ', ' + N.grade + ', month by month') + '"><button type="button" class="fhs-popx" title="Close" aria-label="Close">✕</button>' +
    '<h3>' + esc(N.name) + ' <span class="fhc-grade">' + esc(N.grade) + '</span></h3><p class="dim">' + esc(N.set) + ' · one copy, bought each month it had a price: the month after, ' + fcgDiscWord(k.d) + ' under that month’s price less ' + fmtMoneyPlain(k.ship) + ' shipping; sold the hold later on eBay (fee ' + (Math.round(k.fee * 1000) / 10) + '%).</p>' +
    '<div class="fhc-bar">' + fhHoldBar() + fhRvTr(k.cid, k.gk) + '</div>' + body + '<p class="dim fhc-foot">Predicted = what the model would have said that month (the odds of its kind known then): the middle outcome, and under it the slab’s range - Range covers ' + Math.round(fhRngC() * 100) + '% in Your plan: ' + esc(fcgRngWord(fhRngC())) + '. Actual = Card Ladder’s price when the hold was up; above the top is a win.</p></div>';
  let p = $('fhc-pop');
  if (!p) { document.body.insertAdjacentHTML('beforeend', '<div id="fhc-pop" class="fc"></div>'); p = $('fhc-pop'); }
  p.innerHTML = html;
}
document.addEventListener('click', e => {
  const rv = e.target.closest('.fh-rv'); if (rv) { grOpenReview(rv.dataset.k); return; }   // a History slab's Review and Trend (fhRvTr): the graded view's own, over whatever is open
  const tr = e.target.closest('.fh-tr'); if (tr) { grOpenTrend(tr.dataset.k); return; }
  const b = e.target.closest('.fhc-open');
  if (b) { fhcOpen({cid: +b.dataset.cid, gk: b.dataset.gk, d: +b.dataset.d, ship: +b.dataset.ship, fee: +b.dataset.fee}); return; }
  const hb = e.target.closest('[data-fhh]');
  if (hb && (hb.closest('#fhg') || hb.closest('#fhc-pop'))) { fhSetHold(+hb.dataset.fhh); return; }
  if (e.target.closest('#fhc-pop .fhs-popx') || e.target.id === 'fhc-pop') fhcClose();
});
// Esc closes the pop-up - but not while a Review or a Trend opened from it is over it (that Esc is theirs: FHC_OVER holds a moment past their closing)
const fhcOver = () => !!document.querySelector('#bov.open, #gov.open');
let FHC_OVER = false;
for (const id of ['bov', 'gov']) if ($(id)) new MutationObserver(() => { if (fhcOver()) FHC_OVER = true; else setTimeout(() => { if (!fhcOver()) FHC_OVER = false; }, 80); }).observe($(id), {attributes: true, attributeFilter: ['class']});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && FHC.k && !FHC_OVER && !fhcOver()) fhcClose(); });

/* ---- History's Archive and show names (2026-11-23, Brett: "if I remove it, maybe it can go into a folder, like an archive
   button ... and have the option to restore it"; "on the website next to the date, I also want the it to show the show
   name"). Archive (on a record's row, or in it opened) sets a record aside - the collector keeps it, with rec.arch - and the
   Archive button above each table lists them, each with Restore and Delete forever (the old Remove: for good). The show name
   stands next to the date; one made without a name (the website's) can be given one here (+ show name, or ✎ to change it).
   What this page asked waits in FHA.o until the collector's copy agrees: asked again every 5 minutes while it does not, and
   dropped after 3 days. ---- */
const FHA = {o: grLS('fh-over', {}), arch: {rec: false, sc: false}, edit: null};
function fhaMsg(kind, id, x, f) { return f === 'a' ? {type: kind + '_arch', t: nextT(), id, on: x.a ? 1 : 0} : {type: kind + '_name', t: nextT(), id, name: x.n}; }
function fhaApply(kind, recs, live) {                     // the collector's records with this page's own changes it has not confirmed yet
  const o = FHA.o; let dirty = false;
  const out = recs.map(r => {
    const k = kind + ':' + r.id, x = o[k]; if (!x) return r;
    if (Date.now() - x.t > 3 * 86400000) { delete o[k]; dirty = true; return r; }
    const y = Object.assign({}, r), off = [];
    if ('a' in x && !!r.arch !== !!x.a) { off.push('a'); y.arch = x.a ? x.t : 0; }
    if ('n' in x && (r.name || '') !== x.n) { off.push('n'); y.name = x.n; }
    if (live && !r.local && !off.length) { delete o[k]; dirty = true; }
    else if (live && !r.local && Date.now() - (x.s || 0) > 5 * 60000) {   // not taken yet (a lost message, or a collector on older code): ask again
      x.s = Date.now(); dirty = true;
      off.reduce((p, f) => p.then(() => alSend(fhaMsg(kind, r.id, x, f))), Promise.resolve()).catch(() => {});
    }
    return y;
  });
  if (dirty) grSave('fh-over', o);
  return out;
}
function fhaSet(kind, id, f, val) {                      // f 'a': archived (1) or not (0); f 'n': the show name
  const k = kind + ':' + id, x = FHA.o[k] || {};
  x[f] = val; x.t = Date.now(); x.s = Date.now(); FHA.o[k] = x; grSave('fh-over', FHA.o);
  alSend(fhaMsg(kind, id, x, f)).catch(e => favSay('Could not reach the collector’s channel (' + e.message + '). This page keeps the change and asks again in a few minutes.'));
  fhaPaint();
}
function fhaPaint() { fhsCount(); if (FHG.win === 'rec') tables.fhr.apply(true); else if (FHG.win === 'sc') tables.fhs.apply(true); }
function fhaDelete(kind, id) {                            // Delete forever (in the Archive): the collector removes it for good
  delete FHA.o[kind + ':' + id]; grSave('fh-over', FHA.o);
  if (kind === 'gplan') {
    FCR.gone.add(id); grSave('fcg-gplan-gone', [...FCR.gone]);
    FCR.echo = FCR.echo.filter(x => x.id !== id); grSave('fcg-gplan-echo', FCR.echo);
    alSend({type: 'gplan_del', t: nextT(), id}).catch(() => { FCR.gone.delete(id); grSave('fcg-gplan-gone', [...FCR.gone]); favSay('The collector could not be told; the record stays.'); fhaPaint(); });
  } else {
    FHS.gone.add(id); grSave('fcg-gspot-gone', [...FHS.gone]); SCAN.phone.delete(id);
    FHS.echo = FHS.echo.filter(x => x.id !== id); grSave('fcg-gspot-echo', FHS.echo);
    alSend({type: 'gspot_del', t: nextT(), id}).catch(() => { FHS.gone.delete(id); grSave('fcg-gspot-gone', [...FHS.gone]); favSay('The collector could not be told; the set stays.'); fhaPaint(); });
  }
  fhaPaint();
}
// a row's first line: the date, then the show name next to it
function fhaHead(kind, rec) {
  const d = ' data-kind="' + kind + '" data-id="' + esc(rec.id) + '"', E = FHA.edit;
  const nm = E && E.kind === kind && E.id === rec.id
    ? '<span class="fh-nameed"><input type="text" class="fh-namein" maxlength="80" placeholder="Show name" value="' + esc(E.v) + '"' + d + '><button type="button" class="fh-namesave"' + d + '>Save</button><button type="button" class="fh-namex">Cancel</button></span>'
    : rec.name ? '<b class="fh-show">' + esc(rec.name) + '</b><button type="button" class="fh-name"' + d + ' title="Change the show name">✎</button>'
    : '<button type="button" class="fh-name fh-name0"' + d + ' title="Give it its show name">+ show name</button>';
  return '<b>' + fhrDate(rec.t) + '</b> · ' + nm;
}
function fhaBtns(kind, rec, big) {                        // Archive on the list; Restore and Delete forever in the Archive
  const d = ' data-kind="' + kind + '" data-id="' + esc(rec.id) + '"', what = kind === 'gplan' ? 'record' : 'set';
  return rec.arch
    ? '<button type="button" class="fh-act fh-restore"' + d + ' title="Put it back on the list">Restore</button><button type="button" class="fh-act fh-del"' + d + ' title="Take it off for good: it cannot be restored">Delete forever</button>'
    : '<button type="button" class="fh-act fh-arch"' + d + ' title="Set it aside in the Archive (the Archive button above the table); Restore there puts it back">' + (big ? 'Archive this ' + what : 'Archive') + '</button>';
}
const fhaArchWord = rec => rec.arch ? ' · archived ' + fhrDate(rec.arch) : '';
function fhaFocus() {                                     // the name box keeps its place when the table is drawn again
  const i = document.querySelector('#fhg .fh-namein');
  if (i && document.activeElement !== i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}
function fhaSave(kind, id) {
  const E = FHA.edit; if (!E || E.kind !== kind || E.id !== id) return;
  const v = E.v.replace(/\s+/g, ' ').trim().slice(0, 80); FHA.edit = null;
  const rec = (kind === 'gplan' ? fhrRecs() : fhsRecs()).find(r => r.id === id);
  if (rec && (rec.name || '') === v) { fhaPaint(); return; }
  fhaSet(kind, id, 'n', v);
}
document.addEventListener('click', e => {
  if (!e.target.closest('#fhg')) return;
  const b = e.target.closest('button'); if (!b) return;
  const kind = b.dataset.kind, id = +b.dataset.id;
  if (b.classList.contains('fh-archb') || b.classList.contains('fh-archback')) { const w = b.dataset.w; FHA.arch[w] = b.classList.contains('fh-archb') ? !FHA.arch[w] : false; FHA.edit = null; fhaPaint(); return; }
  if (b.classList.contains('fh-arch')) { fhaSet(kind, id, 'a', 1); favSay('Archived: the Archive button above the table has it, with Restore.'); return; }
  if (b.classList.contains('fh-restore')) { fhaSet(kind, id, 'a', 0); favSay('Restored: it is back on the list.'); return; }
  if (b.classList.contains('fh-del')) {
    if (!b.classList.contains('arm')) { b.classList.add('arm'); b.textContent = 'Click again: delete for good'; setTimeout(() => { if (b.isConnected) { b.classList.remove('arm'); b.textContent = 'Delete forever'; } }, 4000); return; }
    fhaDelete(kind, id); return;
  }
  if (b.classList.contains('fh-name')) { const rec = (kind === 'gplan' ? fhrRecs() : fhsRecs()).find(r => r.id === id); FHA.edit = {kind, id, v: rec && rec.name || ''}; fhaPaint(); return; }
  if (b.classList.contains('fh-namesave')) { fhaSave(kind, id); return; }
  if (b.classList.contains('fh-namex')) { FHA.edit = null; fhaPaint(); }
});
document.addEventListener('input', e => { if (e.target.classList && e.target.classList.contains('fh-namein') && FHA.edit) FHA.edit.v = e.target.value; });
document.addEventListener('keydown', e => {
  if (!e.target.classList || !e.target.classList.contains('fh-namein')) return;
  if (e.key === 'Enter') { e.preventDefault(); fhaSave(e.target.dataset.kind, +e.target.dataset.id); }
  else if (e.key === 'Escape') { e.stopPropagation(); FHA.edit = null; fhaPaint(); }
});

/* ---- the recorded plans ---- */
function fhrRecs() {                                      // every record, the archived ones too (rec.arch)
  const live = ((LIVE.data && LIVE.data.gplans) || {}), recs = (live.recs || []).slice(), have = new Set(recs.map(r => r.id));
  FCR.echo = FCR.echo.filter(e => !have.has(e.id) && Date.now() - e.t < 2 * 86400000); grSave('fcg-gplan-echo', FCR.echo);
  for (const e of FCR.echo) recs.push(e);
  if (FCR.gone.size && live.t) { for (const id of [...FCR.gone]) if (!have.has(id)) FCR.gone.delete(id); grSave('fcg-gplan-gone', [...FCR.gone]); }
  return fhaApply('gplan', recs.filter(r => !FCR.gone.has(r.id)), !!live.t).sort((a, b) => b.t - a.t);
}
const fhrShown = () => fhrRecs().filter(r => !!r.arch === FHA.arch.rec);   // the list, or the Archive
const fhrDue = (t, h) => { const d = new Date(t); d.setMonth(d.getMonth() + h); return d; };
const fhrYm = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
// a slab's Card Ladder price in the month its hold ends (2026-11-06; it was PriceCharting's): the model's price of that
// month (the line's own figures, as the replay prices a hold), else the latest month before it; the standard price
// today while that month is past the card's Card Ladder read; undefined = not loaded yet (a load is started)
function fhrPrice(cid, gk, ym) {
  const m = fhCf(cid, gk), base = fcrMap().get(cid + '|' + gk);
  if (m === undefined) return undefined;
  if (!m || m === 'old') return base ? fcgStd(base)[0] : null;
  const at = m.get(ym); if (at && at.p != null) return at.p;
  const yms = [...m.keys()].filter(k => m.get(k).p != null), last = yms.length ? yms[yms.length - 1] : '';
  if (ym > last) return base ? fcgStd(base)[0] : null;
  const before = yms.filter(k => k < ym); return before.length ? m.get(before[before.length - 1]).p : null;
}
// a recorded plan's basis: Card Ladder (the model says so) or PriceCharting (recorded before 2026-11-06)
const fhrBasis = rec => /Card Ladder|\bv3\b/i.test(String(rec.model || '')) ? 'cl' : 'pc';   // v3 (2026-11-23) is Card Ladder's too: its name no longer says so
function fhrWantTrend(cid) {
  FHG.trendMiss.add(cid);
  if (FHG.trendBusy) return;
  FHG.trendBusy = true;
  setTimeout(async () => {
    const tried = new Set();                             // until every card asked for meanwhile has been tried too
    for (;;) {
      const todo = [...FHG.trendMiss].filter(c => !GR.trend.has(c) && !tried.has(c)); if (!todo.length) break;
      for (const c of todo) { tried.add(c); if (!GR.trend.has(c)) { try { await grTrendData(c); } catch (e) { /* no trend file: no price */ } } }
    }
    FHG.trendBusy = false; if (tables.fhr) tables.fhr.apply(true); if (tables.fhs && FHG.win === 'sc') tables.fhs.apply(true); if (FHC.k) fhcPaint();
  }, 0);
}
function fhrActual(rec, h) {                              // {pending, due} | {actual, roi, priced, n} | {loading}
  const due = fhrDue(rec.t, h);
  if (Date.now() < due.getTime()) return {pending: true, due};
  if (!GR.doc) return {loading: true};
  const ym = fhrYm(due); let act = 0, paid = 0, priced = 0, loading = false;
  for (const s of rec.slabs) {
    const p = fhrPrice(s[0], s[1], ym);
    if (p === undefined && !FHG.trendMiss.has(+s[0]) || p === undefined && FHG.trendBusy) { loading = true; continue; }
    if (p == null) continue;
    act += p * (1 - rec.fee) - rec.ship - s[5]; paid += s[5] + (rec.ship || 0); priced++;   // paid: the price plus the shipping, the ROI's base
  }
  if (loading) return {loading: true};
  return priced ? {actual: act, roi: paid ? act / paid : null, priced, n: rec.slabs.length} : {none: true};
}
const fhrOut = rec => (rec.spent || 0) + (rec.slabs ? rec.slabs.length : 0) * (rec.ship || 0);   // what a record's slabs took: the prices plus the shipping
// a record's row at the shown hold: Predicted = the plan's expected net, range and ROI for that hold with the odds of the day it
// was recorded (rec.holds); Actual = its slabs at Card Ladder's price in the month that hold is up, less what was paid
function fhrRowsData() {
  const h = fhH();
  return fhrShown().map((rec, o) => {
    const r = [o], x = (rec.holds || [])[h - 1], a = fhrActual(rec, h);
    r.rec = rec; r.key = String(rec.id); r.t = rec.t; r.h = h; r.x = x; r.a = a;
    r.pn = x ? x[0] : null; r.pr = x && rec.spent ? x[0] / fhrOut(rec) : null; r.lo = x ? x[1] : null; r.an = a.actual == null ? null : a.actual; r.ar = a.roi == null ? null : a.roi;
    return r;
  });
}
const fhrDate = t => { const d = new Date(t); return MONTHS_S[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear(); };
function fhrCards() {
  const box = $('fhr-cards'); if (!box) return;
  const recs = fhrShown(); if (!recs.length || FHA.arch.rec) { box.innerHTML = ''; return; }
  const h = fhH(), L = [];
  for (const rec of recs) { const x = (rec.holds || [])[h - 1], a = fhrActual(rec, h); if (x && a.actual != null && rec.spent) L.push({pn: x[0], pr: x[0] / fhrOut(rec), an: a.actual, ar: a.roi, lo: x[1], hi: x[2]}); }
  box.innerHTML = fhStats(L, {what: 'Records with a result', of: 'of ' + recs.length + ' recorded · the ' + h + '-month hold', one: 'record', unit: 'records'});
}
function fhrRow(r) {
  const rec = r.rec, x = r.x, a = r.a;
  const A = a.pending ? {msg: 'hold up ' + fhrDate(a.due.getTime())} : a.loading ? {msg: '…'} : a.none ? {msg: 'no price'} : {net: a.actual, roi: a.roi, tip: a.priced < a.n ? a.priced + ' of the ' + a.n + ' slabs had a price' : ''};
  return '<td class="fh-who"><span class="fh-tw"></span>' + fhaHead('gplan', rec) +
    (rec.smp ? '<span class="fhr-smp" title="Recorded with sample slabs among the purchases">sample</span>' : '') + (rec.local ? ' <span class="dim" title="Sent; the collector confirms it in a minute or two">sending…</span>' : '') +
    '<br><span class="dim fh-sub">' + rec.slabs.length + ' slab' + (rec.slabs.length > 1 ? 's' : '') + ' · ' + fmtMoneyPlain(rec.spent) + ' paid · your hold then ' + rec.h + ' mo' + fhaArchWord(rec) + '</span>' +
    (rec.rng ? '' : '<br><span class="dim fh-sub" title="Recorded before 2026-12-10: its predicted net is the middle outcomes added up (the average before 2026-12-09), and its range the 10th to the 90th percentile, whatever Range covers says now">recorded before Dec 10: range 10–90%</span>') + fhaBtns('gplan', rec) + '</td>' +
    fhCells(x ? {net: x[0], roi: rec.spent ? x[0] / fhrOut(rec) : null, lo: x[1], hi: x[2], base: rec.spent ? fhrOut(rec) : null} : null, A, fcMoney);
}
// a record opened: its slabs at the shown hold. Predicted: for the hold you recorded with, the slab's own expected net that day;
// for another hold, its kind's odds of the record's month (the replay file: the same odds the page had then); the range from
// those odds. Actual: Card Ladder's price in the month the hold is up, after eBay's fee and the shipping, less what was paid.
function fhrDetail(r) {
  const rec = r.rec, h = r.h, due = fhrDue(rec.t, h), up = Date.now() >= due.getTime(), ym = fhrYm(due), doc = FHG.doc;
  const mi = doc && rec.month ? doc.months.indexOf(rec.month) : -1, v3 = /\bv3\b/.test(rec.model || ''), clb = fhrBasis(rec) === 'cl', rc = fhRngC();
  const rows = rec.slabs.map(s => {
    const [cid, gk, dk, s3, s4, paid, , net, rk] = s, d = dk / 1000, stdc = clb ? s3 : s4;   // stdc: Card Ladder's standard price that day
    const sg = v3 && rk != null ? fcgSigOf(rk) : null;
    // a record from before the thirteen kinds (2026-12-20; its model says v3, not v3.1): a "fails a rule" slab whose segment had not run is "fails only its own rule" in the replay file
    if (sg && !/\bv3\.1\b/.test(rec.model || '') && (sg.g === 2 || sg.g === 3) && !(sg.f & FCG_F.seg) && doc && doc.cells && doc.cells.indexOf('nfo') >= 0) sg.g = doc.cells.indexOf('nfo');
    const grid = sg && !(sg.f & FCG_F.beyond) && mi >= 0 ? ((doc.tab[mi] || [])[h - 1] || [])[sg.g] : null;
    const pn = h === rec.h && net != null ? net : grid && stdc != null ? fcgNet(stdc, fhgQ({q: grid.slice(1)}, 0.5), d, rec.fee) : null;   // the middle (2026-12-09)
    const gq = grid ? {q: grid.slice(1)} : null;
    const P = pn == null ? null : {net: pn, roi: paid ? pn / (paid + (rec.ship || 0)) : null, lo: gq && stdc != null ? fcgNet(stdc, fhgQ(gq, 1 - rc), d, rec.fee) : null, hi: gq && stdc != null ? fcgNet(stdc, fhgQ(gq, rc), d, rec.fee) : null, base: paid ? paid + (rec.ship || 0) : null};
    const p1 = up ? fhrPrice(cid, gk, ym) : null, real = p1 == null ? null : p1 * (1 - rec.fee) - rec.ship - paid;
    const A = !up ? {msg: 'hold up ' + fhrDate(due.getTime())} : real == null ? {msg: p1 === undefined ? '…' : 'no price'} : {net: real, roi: paid ? real / (paid + (rec.ship || 0)) : null, tip: 'sold at ' + fmtMoneyPlain(p1)};
    return fhCardRow({cid, gk, d, ship: rec.ship, fee: rec.fee, sub: 'paid ' + fcMoney2(paid) + (Math.abs(d - rec.disc) > 0.0005 ? ' (' + fcgDiscWord(d) + ' under)' : '')}, P, A);
  }).join('');
  return '<p class="dim fh-dnote">' + (rec.name ? esc(rec.name) + ' · ' : '') + rec.slabs.length + ' slab' + (rec.slabs.length > 1 ? 's' : '') + ' bought ' + fhrDate(rec.t) + ' for ' + fmtMoneyPlain(rec.spent) + ' · the ' + h + '-month hold is up ' + fhrDate(due.getTime()) +
    ' · ' + fmtMoneyPlain(rec.ship) + ' shipping, eBay’s fee ' + (Math.round(rec.fee * 1000) / 10) + '%' + (h !== rec.h ? ' · you recorded it with a ' + rec.h + '-month hold: the predictions here come from that month’s odds' : '') + '. <b>Click a card to see it month by month.</b></p>' + fhCardTable(rows) +
    '<div class="fh-dacts">' + fhaBtns('gplan', rec, true) + '</div>';
}
tables.fhr = makeTable('fhr', {rows: fhrRowsData, noun: 'recorded purchases', ranges: [], labels: {}, defaults: {}, root: '#fhg-rec', name: 'Forecast · recorded graded purchases', inserted: FHT_NEW,
  key: r => r.key, row: fhrRow, rowClass: () => 'fhr-row',
  hay: r => r.rec.slabs.map(s => { const R = fhsRes(s), x = R.s || [], rd = R.rd || {}, b = GR.doc && x[0] != null ? fcrMap().get(x[0] + '|' + x[1]) : null;
    return (b ? b[1] + ' ' + b[2] + ' ' + b[25] : x[0] != null ? fhgName(x[0]).join(' ') + ' ' + grLabel(x[1]) : '') + ' ' + (s[10] || '') + ' ' + (rd.nm || '') + ' ' + (rd.st || ''); }).join(' ') + ' ' + fhrDate(r.rec.t) + ' ' + (r.rec.name || ''),
  after: t => {
    fhxInsert('fhr', t, r => FHG.open.has('p:' + r.key), fhrDetail);
    fhrCards(); fhaFocus();
    const none = $('fhr-none'); if (none) none.textContent = t.view.length ? '' : !LIVE.data ? 'Waiting for the live data.' : FHA.arch.rec ? 'Nothing archived: Archive on a record’s row sets it aside here.' : 'No purchases recorded yet: Record Purchases (on Purchases, in the plan pane, or the phone’s Buys tab) puts them here.';
  }});
/* ---- Pre-Sales Spotcheck (2026-11-05, Brett: "if i am going to buy them, i would be interested in seeing the history for
   those listings with the same model applied to those cards in history"; the window's name is his). "Add to Pre-Sales
   Spotcheck" on Forecasting or Recording sends the green rows as a set (the collector keeps it: live.gspots, so every
   device has it), each slab at its % under then, with the bar and the gate of the moment. Here each slab is looked back
   on, month by month since 2022, with the model as it stood that month: its own PriceCharting line (the trend file: PSA
   10's line, and from the 2026-11-06 build the blended Grade 9.5 / 9 / 8 / 7 lines) gives its price, 12-month mean and
   3-month average; the replay file's cut points (rq) rank it among every line that month; the odds known that month
   (tab) give its chance and expected ROI for each hold; "bought" = the chance at or above the set's bar, and the market
   rising if the gate was on; the actual = PriceCharting's price when the hold was up, after eBay's fee and the shipping
   (the replay's rules: bought at the higher of the price and its 3-month average).
   ON THE MODEL OF 2026-11-23 (graded_fc.js): no rank and no cut points any more - a slab's month is read from its
   line's own reading that month (the trend file's cf codes: its cell, beyond the history or not), the market's level
   then and the odds of that cell known then (the replay's lv and tab); bought the month after at that month's price
   (fhLook; since the same day every month counts and the set is bought whole: fhsSet). ---- */
const FHS = {echo: grLS('fcg-gspot-echo', []), gone: new Set(grLS('fcg-gspot-gone', [])), open: new Set(), cache: new Map()};
const fhsYi = ym => +String(ym).slice(0, 4) * 12 + +String(ym).slice(5, 7) - 1;
const fhsYm = i => Math.floor(i / 12) + '-' + String(i % 12 + 1).padStart(2, '0');
/* ---- THE PHONE'S SHOWS AND THE READS OF THE SCANS (2026-11-14, Brett: "when I press this button [Record scans], I want
   all of the scans to go to the website forecast tab > graded cards > history > Pre-sales spotcheck"; "as soon as read
   results are made available from the scans results file, then I want those results to be immediately updated to the
   website"; "there should also maybe be a column with a button that I can click with a pop-up that shows ... all of the
   certs that are already hyperlinked that didn't match our database"). The sets live in spots.bin and the reads in
   scan.bin on the live branch (the collector's fast tick); GitHub's cache holds those up to five minutes, so while this
   window shows, the channel is read every 15 s as well: the reads (<channel>-scr) and the phone's Record scans and Your
   Plan (the main topic) arrive in seconds. A phone slab is looked back on as its cert's read names it - the card, and
   always the grader's grade; a half grade with no Card Ladder line of its own is looked back on one grade down
   (Brett: "rounding down would be safer"). A slab that matches nothing of ours is left out of the set's numbers and
   listed under the Not in our data button, with its cert's link. ---- */
const SCAN = {reads: new Map(), rev: 0, file: null, fileB: -1, spots: null, spotsT: -1, ch: null, since: '12h', phone: new Map(), sync: {}, busy: false, at: 0};
function scanPut(r) {
  if (!r || !r.g || !r.c) return;
  const k = r.g + ':' + r.c, o = SCAN.reads.get(k);
  if (!o || String(r.at || '') > String(o.at || '') || (String(r.at || '') === String(o.at || '') && JSON.stringify(r) !== JSON.stringify(o))) { SCAN.reads.set(k, r); SCAN.rev++; }
}
async function scanLive(name, b) {
  const res = await fetch(LIVE_URL.replace(/[^/]+$/, name) + '?t=' + b, {cache: 'no-store'});
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return decryptGz(new Uint8Array(await res.arrayBuffer()), HKEY);
}
async function scanFileLoad(force) {                      // scan.bin once a minute, and spots.bin when its time moved
  if (!LIVE_URL || !HKEY) return;
  const b = Math.floor(Date.now() / 60000);
  if (!force && SCAN.fileB === b) return;
  SCAN.fileB = b;
  try {
    const f = await scanLive('scan.bin', b);
    SCAN.file = f; (f.reads || []).forEach(scanPut);
    for (const [k, x] of Object.entries(f.sync || {})) if (x && (!SCAN.sync[k] || x.t > SCAN.sync[k].t)) SCAN.sync[k] = x;
    const st = Math.max(f.spots_t || 0, (LIVE.data && LIVE.data.gspots && LIVE.data.gspots.t) || 0);
    (f.sellers || []).forEach(sellerWebPut);
    (f.tcg || []).forEach(r => tcgWebPut(r));
    if (st !== SCAN.spotsT) { const sp = await scanLive('spots.bin', b + '_' + st); SCAN.spots = sp.recs || []; SCAN.spotsT = st; SCAN.rev++; }
  } catch (e) { /* not published yet, or offline: the next minute tries again */ }
}
async function scanPoll() {                               // the channel: the reads at once, the phone's Record scans and Your Plan
  if (!HKEY) return;
  const ch = SCAN.ch || (SCAN.ch = await alChannel()), enc = new TextEncoder();
  const hexBytes = h => new Uint8Array((String(h).match(/../g) || []).map(x => parseInt(x, 16)));
  let lines = [];
  try { const r = await doorFetch('/' + ch.topic + '-scr,' + ch.topic + '/json?poll=1&since=' + SCAN.since, {cache: 'no-store'}); if (r.ok) lines = (await r.text()).split('\n').filter(Boolean); } catch (e) { return; }
  for (const line of lines) {
    try {
      const ev = JSON.parse(line); if (ev.event !== 'message') continue;
      SCAN.since = ev.id;
      const env = JSON.parse(ev.message); if (!env || !env.m || !env.s) continue;
      if (!await crypto.subtle.verify('HMAC', ch.key, hexBytes(env.s), enc.encode(env.m))) continue;
      const m = JSON.parse(env.m);
      if (m.type === 'reads') (m.r || []).forEach(scanPut);
      else if (m.type === 'seller' && m.r) sellerWebPut(m.r);
      else if (m.type === 'tcg' && m.r) tcgWebPut(m.r);
      else if (m.type === 'gset' && (m.src === 'ph' || m.src === 'web')) { if (!SCAN.sync[m.src] || m.t > SCAN.sync[m.src].t) SCAN.sync[m.src] = {t: m.t, v: m.v || {}}; }
      else if (m.type === 'gspot') {                      // a set's parts as they were sent; a phone set shows once all are in
        const id = +m.id, P = SCAN.phone.get(id) || {n: Math.max(1, +m.n || 1), parts: {}, rec: null};
        P.parts[+m.k || 0] = m; SCAN.phone.set(id, P);
        const h = P.parts[0];
        if (!P.rec && h && h.src === 'ph' && Object.keys(P.parts).length >= P.n) {
          const rec = {id, t: id, local: 1};
          ['h', 'cap', 'disc', 'ship', 'fee', 'month', 'reg', 'spent', 'model', 'src', 'minp', 'gate', 'name', 'day', 'minsales', 'share', 'nall'].forEach(k => { if (h[k] !== undefined) rec[k] = h[k]; });
          rec.slabs = []; for (let k = 0; k < P.n; k++) rec.slabs.push(...(((P.parts[k] || {}).s) || []));
          P.rec = rec; SCAN.rev++;
        }
      } else if (m.type === 'gspot_del') { SCAN.phone.delete(+m.id); SCAN.rev++; }
    } catch (e) { continue; }
  }
}
const scanActive = () => document.visibilityState === 'visible' && !$('p-fc').hidden && NAV.fc === 'graded' && NAV.gm === 'hi' && FHG.win === 'sc';
async function scanTick(force) {
  if (SCAN.busy || (!force && !scanActive())) return;
  SCAN.busy = true; const rev = SCAN.rev;
  try { await scanFileLoad(force); await scanPoll(); } catch (e) { /* next tick */ }
  SCAN.busy = false; SCAN.at = Date.now();
  fhsKeyPaint();
  if (SCAN.rev !== rev && scanActive()) { tables.fhs.apply(true); fhsCount(); }
}
setInterval(() => scanTick(false), 15000);
const SCAN_WHY = {'no card': 'No card in our data - under $50, or a card we don’t follow', several: 'Several possible cards - the grader’s name for it fits more than one of ours',
  'no grade data': 'Our card, but no figures for this grade or the one below', 'no grade': 'The cert page shows no grade (Authentic, Unavailable)', 'not pokemon': 'Not a Pokémon card',
  waiting: 'Waiting for its read - open its link (scans.csv) and it fills in', wait: 'Read - waiting for the site’s match index'};
const scanLink = (g, c) => g === 'cgc' ? 'https://www.cgccards.com/certlookup/' + c + '/' : 'https://www.psacard.com/cert/' + c + '/psa';
const scanLower = gk => { if (!gk) return null; const [g, k] = String(gk).split('|'); if (k === 'g10pristine' || k === 'g10perfect') return g + '|g10'; return /_5$/.test(k) ? g + '|' + k.slice(0, -2) : null; };
// a slab of a set as the look-back takes it: a phone slab ([..., grader, cert]) by its cert's read - its card and always the
// grader's grade - else the card the phone's PSA lookup named; null with the reason when nothing of ours matches it
function fhsRes(s) {
  const g = s[9], c = s[10];
  if (!g || !c) return {s};
  const rd = SCAN.reads.get(g + ':' + c) || null;
  if (rd && rd.cid != null && rd.gk && !rd.why) return {s: [rd.cid, rd.gk].concat(s.slice(2)), rd};
  if (rd && rd.why === 'no grade data') return {s: null, rd, why: rd.why};
  if (s[0] != null && s[1]) return {s: rd && rd.gk && rd.cid === s[0] ? [s[0], rd.gk].concat(s.slice(2)) : s, rd};
  return {s: null, rd, why: rd ? (rd.why || 'no card') : 'waiting'};
}
function fhsKeyPaint() {                                  // the collector's key for scan-results, shown until it is let in
  const box = $('fhs-key'); if (!box) return;
  const k = (SCAN.file || {}).key || {};
  if (!SCAN.file || k.ok || !k.pub) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = '<b>The collector can’t read scan-results yet</b>' + (k.err ? ' <span class="dim">(' + esc(k.err) + ')</span>' : '') + '. On GitHub open <b>driftcodedev/scan-results › Settings › Deploy keys › Add deploy key</b>, give it any title, paste this key, leave “Allow write access” unticked and add it. The reads start within a minute.' +
    '<div class="fhs-keyrow"><code id="fhs-keytext">' + esc(k.pub) + '</code><button type="button" class="fhr-del" id="fhs-keycopy">Copy</button></div>';
}
document.addEventListener('click', e => {
  if (e.target.id === 'fhs-keycopy') { const t = ($('fhs-keytext') || {}).textContent || ''; navigator.clipboard.writeText(t).then(() => favSay('Key copied.'), () => favSay('Select the key and copy it.')); }
  if (e.target.closest('#fhs-pop .fhs-popx') || e.target.id === 'fhs-pop') { const p = $('fhs-pop'); if (p) p.remove(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { const p = $('fhs-pop'); if (p) p.remove(); } });
function fhsNxOpen(id) {                                  // the pop-up: a set's certs that match nothing of ours, as links
  const rec = fhsRecs().find(r => r.id === id); if (!rec) return;
  const S = fhsSet(rec), by = {};
  rec.slabs.forEach((s, i) => { const X = S.slabs[i]; if (X && X.nx) (by[X.nx] = by[X.nx] || []).push([s, X.rd]); });
  const order = ['no card', 'several', 'no grade data', 'no grade', 'not pokemon', 'wait', 'waiting'];
  let h = '';
  for (const w of order.filter(w => by[w]).concat(Object.keys(by).filter(w => !order.includes(w)))) {
    h += '<h4>' + esc(SCAN_WHY[w] || w) + ' · ' + by[w].length + '</h4><ul>' + by[w].map(([s, rd]) => '<li><a href="' + esc(scanLink(s[9], s[10])) + '" target="_blank" rel="noopener">' + esc(String(s[9]).toUpperCase() + ' ' + s[10]) + '</a>' +
      (rd ? ' <span class="dim">· ' + esc([rd.nm, rd.st, rd.no ? '#' + rd.no : '', rd.vr, rd.gt].filter(Boolean).join(' · ')) + '</span>' : '') + '</li>').join('') + '</ul>';
  }
  const n = Object.values(by).reduce((a, x) => a + x.length, 0);
  document.body.insertAdjacentHTML('beforeend', '<div id="fhs-pop"><div class="fhs-popbox"><button type="button" class="fhs-popx" title="Close">✕</button><h3>Not in our data · ' + esc(rec.name || fhrDate(rec.t)) + '</h3>' +
    '<p class="dim">' + n + ' of the set’s ' + rec.slabs.length + ' slab' + (rec.slabs.length > 1 ? 's' : '') + ' match nothing of ours, so they are left out of its numbers. Each link opens the cert’s page.</p>' + (h || '<p>None.</p>') + '</div></div>');
}
function fhsRecs() {
  const live = (LIVE.data && LIVE.data.gspots) || {}, recs = (SCAN.spots || (Array.isArray(live.recs) ? live.recs : [])).slice(), have = new Set(recs.map(r => r.id));
  for (const P of SCAN.phone.values()) if (P.rec && !have.has(P.rec.id)) { recs.push(P.rec); have.add(P.rec.id); }
  FHS.echo = FHS.echo.filter(e => !have.has(e.id) && Date.now() - e.t < 2 * 86400000); grSave('fcg-gspot-echo', FHS.echo);
  for (const e of FHS.echo) recs.push(e);
  if (FHS.gone.size && SCAN.spots) { for (const id of [...FHS.gone]) if (!SCAN.spots.some(r => r.id === id) && !SCAN.phone.has(id)) FHS.gone.delete(id); grSave('fcg-gspot-gone', [...FHS.gone]); }
  return fhaApply('gspot', recs.filter(r => !FHS.gone.has(r.id)), !!SCAN.spots).sort((a, b) => b.t - a.t);   // the archived ones too (rec.arch)
}
const fhsShown = () => fhsRecs().filter(r => !!r.arch === FHA.arch.sc);   // the list, or the Archive
// a set at the shown hold: every slab looked back (fhLook, at the % under it was sent with); the set bought in each month -
// one copy of every slab with a prediction that month - gives that month's Predicted (the basket's expected net and its 10% to
// 90% range) and Actual; the row is the average month among those with a result. Every month counts, as in a look-back of
// how well the model reads these cards - no bar and no gate. Kept until a trend file, the replay, the reads or the hold change.
function fhsSet(rec, h) {
  const tok = (FHG.doc ? FHG.doc.t : '') + '|' + GR.trend.size + '|' + FHG.trendBusy + '|' + SCAN.rev + '|' + h + '|' + fhRngC(), c = FHS.cache.get(rec.id);
  if (c && c.tok === tok) return c;
  const doc = FHG.doc, fee = rec.fee || fcgFee(), ship = rec.ship || 0;
  const slabs = rec.slabs.map(s => {
    const R = fhsRes(s);
    if (!R.s) return {why: SCAN_WHY[R.why] || R.why, nx: R.why, rd: R.rd, sl: s};
    const d = (R.s[2] || 0) / 1000;
    let gk = R.s[1], L = fhLook(R.s[0], gk, d, ship, fee), down = null;
    const lo = !L.loading && !L.months ? scanLower(gk) : null;   // a half grade without its own Card Ladder line: one grade down
    if (lo) { const L2 = fhLook(R.s[0], lo, d, ship, fee); if (L2.months || L2.loading) { L = L2; down = lo; gk = lo; } }
    const res = L.months ? L.months.map(m => m.h[h - 1]).filter(x => x && x.an != null) : [];
    const n = res.length, avg = k => n ? res.reduce((a, x) => a + x[k], 0) / n : null;
    return {cid: R.s[0], gk, d, L, down, rd: R.rd, sl: s, n, ins: res.filter(x => x.an >= x.lo).length,   // at or above the low end (2026-12-10)
            avg: n ? {pn: avg('en'), pr: avg('e'), lo: avg('lo'), hi: avg('hi'), an: avg('an'), ar: avg('a'), base: avg('base')} : null};
  });
  const by = new Map();
  slabs.forEach(x => { if (x.L && x.L.months) x.L.months.forEach(m => { const v = m.h[h - 1]; if (!v) return; if (!by.has(m.ym)) by.set(m.ym, []); by.get(m.ym).push({m, v, d: x.d}); }); });
  const months = doc ? [...by.keys()].sort().reverse().map(ym => {
    const L = by.get(ym), spent = L.reduce((a, o) => a + o.m.buy + ship, 0);   // the prices plus the shipping: the ROI's base
    const mc = fcgBasket({qs: doc.qs, cap: doc.cap || 0.85}, L.map(o => ({fcQ: 1, fcS: o.m.std, fcT: o.v.t, fcD: o.d})), {disc: 0, rng: fhRngC()}, fee, 1000);
    const done = L.every(o => !o.v.pend), priced = L.filter(o => o.v.an != null), paid = priced.reduce((a, o) => a + o.m.buy + ship, 0);
    const actual = done && priced.length ? priced.reduce((a, o) => a + o.v.an, 0) : null;
    return {ym, n: L.length, spent, pn: mc.mean, pr: spent ? mc.mean / spent : null, lo: mc.lo, hi: mc.hi, an: actual, ar: actual == null || !paid ? null : actual / paid, done};
  }) : [];
  const res = months.filter(m => m.an != null), n = res.length, avg = k => n ? res.reduce((a, m) => a + m[k], 0) / n : null;
  const out = {tok, h, slabs, months, res, n, ins: res.filter(m => m.an >= m.lo).length, avg: n ? {pn: avg('pn'), pr: avg('pr'), lo: avg('lo'), hi: avg('hi'), an: avg('an'), ar: avg('ar'), base: avg('spent')} : null,
               loading: !doc || slabs.some(x => x.L && x.L.loading), nx: slabs.filter(x => x.nx).length};
  FHS.cache.set(rec.id, out);
  return out;
}
function fhsCards(rows) {
  const box = $('fhs-cards'); if (!box) return;
  if (!rows.length || FHA.arch.sc) { box.innerHTML = ''; return; }
  const L = [];
  rows.forEach(r => r.S.res.forEach(m => L.push(m)));
  box.innerHTML = fhStats(L, {what: 'Set-months with a result', of: rows.length + ' set' + (rows.length > 1 ? 's' : '') + ', each bought whole in every month it had a price · the ' + fhH() + '-month hold', one: 'set-month', unit: 'set-months'});
}
function fhsRowsData() {
  if (!FHG.doc) return [];
  const h = fhH();
  return fhsShown().map((rec, o) => {
    const r = [o], S = fhsSet(rec, h), A = S.avg;
    r.rec = rec; r.S = S; r.key = String(rec.id); r.t = rec.t; r.h = h; r.src = rec.src === 'rc' ? 'Recording' : rec.src === 'ph' ? 'the phone' : 'Forecasting'; r.nm = rec.name || '';
    r.pn = A ? A.pn : null; r.pr = A ? A.pr : null; r.lo = A ? A.lo : null; r.an = A ? A.an : null; r.ar = A ? A.ar : null;
    return r;
  });
}
function fhsRow(r) {
  const rec = r.rec, S = r.S, A = S.avg, ph = rec.src === 'ph';
  const sub = rec.slabs.length + ' slab' + (rec.slabs.length > 1 ? 's' : '') + (ph ? ' (' + (rec.slabs.length - S.nx) + ' in our data)' : '') + ' · ' + (S.loading ? 'loading the months…' : S.n + ' month' + (S.n === 1 ? '' : 's') + ' with a result') + ' · sent from ' + r.src + fhaArchWord(rec);
  return '<td class="fh-who"><span class="fh-tw"></span>' + fhaHead('gspot', rec) +
    (rec.smp ? '<span class="fhr-smp" title="Sent with sample slabs among them">sample</span>' : '') + (rec.local ? ' <span class="dim" title="Sent; the collector confirms it in a minute or two">sending…</span>' : '') +
    (ph && S.nx ? ' <button type="button" class="fhs-nx" data-id="' + esc(rec.id) + '" title="The slabs of this show that match nothing of ours - left out of its numbers; click for their links">' + S.nx + ' not in our data</button>' : '') +
    '<br><span class="dim fh-sub">' + esc(sub) + '</span>' + fhaBtns('gspot', rec) + '</td>' +
    fhCells(A ? {net: A.pn, roi: A.pr, lo: A.lo, hi: A.hi, base: A.base} : null, A ? {net: A.an, roi: A.ar, mark: S.ins + ' of ' + S.n + ' at or above the low end'} : {msg: S.loading ? '…' : 'no month with a result yet'}, fcMoney);
}
function fhsDetail(r) {                                   // a set opened: its slabs, each as its average month
  const rec = r.rec, S = r.S, ph = rec.src === 'ph';
  const rows = S.slabs.map(x => {
    const sl = x.sl, certHtml = ph && sl[9] ? ' · <a href="' + esc(scanLink(sl[9], sl[10])) + '" target="_blank" rel="noopener">' + esc(String(sl[9]).toUpperCase() + ' ' + sl[10]) + '</a>' : '';
    if (x.nx) return '';
    if (!x.L || x.L.loading) return '<tr><td class="fh-cardc">' + esc(fhCardName(x.cid, x.gk).name) + certHtml + '</td><td class="num" colspan="5"><span class="dim">loading its months…</span></td></tr>';
    if (!x.L.months) return '<tr><td class="fh-cardc">' + esc(fhCardName(x.cid, x.gk).name) + ' <b>' + esc(fhCardName(x.cid, x.gk).grade) + '</b>' + certHtml + '</td><td colspan="4"><span class="dim">' + esc('Not looked back: ' + x.L.why + '.') + '</span></td><td class="fh-rtc">' + fhRvTr(x.cid, x.gk) + '</td></tr>';
    const A = x.avg;
    return fhCardRow({cid: x.cid, gk: x.gk, d: x.d, ship: rec.ship || 0, fee: rec.fee || fcgFee(), down: x.down, sub: x.n + ' month' + (x.n === 1 ? '' : 's') + ' with a result' + (Math.abs(x.d - (rec.disc || 0)) > 0.0005 ? ' · ' + fcgDiscWord(x.d) + ' under' : ''), html: certHtml},
      A ? {net: A.pn, roi: A.pr, lo: A.lo, hi: A.hi, base: A.base} : null, A ? {net: A.an, roi: A.ar, mark: x.ins + ' of ' + x.n + ' at or above the low end'} : {msg: 'no month with a result yet'});
  }).join('');
  const nx = S.slabs.filter(x => x.nx);
  return '<p class="dim fh-dnote">' + (rec.name ? esc(rec.name) + ' · ' : '') + rec.slabs.length + ' slab' + (rec.slabs.length > 1 ? 's' : '') + ' sent ' + fhrDate(rec.t) + ' from ' + r.src + ' · ' + fmtMoneyPlain(rec.ship || 0) + ' shipping, eBay’s fee ' + (Math.round((rec.fee || 0) * 1000) / 10) + '%' +
    ' · each slab bought in every month it had a price, at the % under it was sent with; each row is its average month. <b>Click a card to see it month by month.</b></p>' + fhCardTable(rows) +
    (nx.length ? '<p class="dim">' + nx.length + ' slab' + (nx.length > 1 ? 's' : '') + ' match nothing of ours and are left out of the numbers - the <b>not in our data</b> button on the row lists them with their links.</p>' : '') +
    '<div class="fh-dacts">' + fhaBtns('gspot', rec, true) + '</div>';
}
tables.fhs = makeTable('fhs', {rows: fhsRowsData, noun: 'spotcheck sets', ranges: [], labels: {}, defaults: {}, root: '#fhg-sc', name: 'Forecast · graded pre-sales spotcheck', inserted: FHT_NEW,
  key: r => r.key, row: fhsRow, rowClass: () => 'fhr-row fhs-row',
  hay: r => r.rec.slabs.map(s => { const R = fhsRes(s), x = R.s || [], rd = R.rd || {}, b = GR.doc && x[0] != null ? fcrMap().get(x[0] + '|' + x[1]) : null;
    return (b ? b[1] + ' ' + b[2] + ' ' + b[25] : x[0] != null ? fhgName(x[0]).join(' ') + ' ' + grLabel(x[1]) : '') + ' ' + (s[10] || '') + ' ' + (rd.nm || '') + ' ' + (rd.st || ''); }).join(' ') + ' ' + fhrDate(r.rec.t) + ' ' + (r.rec.name || ''),
  after: t => {
    fhxInsert('fhs', t, r => FHG.open.has('s:' + r.key), fhsDetail);
    fhsCards(t.view); fhaFocus();
    const none = $('fhs-none'); if (!none) return;
    none.textContent = !FHG.doc ? (FHG.err || 'Loading the replay…') : t.view.length ? '' : !LIVE.data ? 'Waiting for the live data.' : FHA.arch.sc ? 'Nothing archived: Archive on a set’s row sets it aside here.' : 'No sets yet: Record scans on the phone (Buys tab), or Add to Pre-Sales Spotcheck above the table on Forecasting or Recording, sends them here.';
  }});
fhxTidy('fhs');
$('rows-fhs').addEventListener('click', e => {
  const nx = e.target.closest('.fhs-nx');
  if (nx) { fhsNxOpen(+nx.dataset.id); return; }
  if (e.target.closest('button, a, input') || e.target.closest('tr.fhx')) return;
  const tr = e.target.closest('tr'); if (!tr) return;
  const k = 's:' + tr.dataset.key; if (FHG.open.has(k)) FHG.open.delete(k); else FHG.open.add(k);
  tables.fhs.apply(true);
});
function fhsCount() {                                     // the windows' counts (not archived) and the Archive buttons' (archived)
  const S = fhsRecs(), R = fhrRecs(), put = (id, n) => { const el = $(id); if (el) el.textContent = String(n); };
  put('nfhs', S.filter(r => !r.arch).length); put('nfhr', R.filter(r => !r.arch).length);
  put('nfhs-a', S.filter(r => r.arch).length); put('nfhr-a', R.filter(r => r.arch).length);
  fhlCount();
  for (const [w, id] of [['rec', 'fhr'], ['sc', 'fhs']]) { const b = $(id + '-archb'), n = $(id + '-archnote'); if (b) b.classList.toggle('on', FHA.arch[w]); if (n) n.hidden = !FHA.arch[w]; }
}
// Add to Pre-Sales Spotcheck: the green rows of the page showing, in parts of 20 slabs (the channel carries about 4 KB)
$('fcg-gmode').insertAdjacentHTML('beforeend', '<span class="fcg-spotw"><button type="button" class="gm2 fcg-spot" id="fcg-spot" title="Send the green rows to History › Pre-Sales Spotcheck: each slab looked back on with the model, month by month since 2022">Add to Pre-Sales Spotcheck</button><button class="help" data-h="fcg_spot">?</button></span>');
async function fhsSend() {
  const m = fcgMode(), btn = $('fcg-spot');
  if (m !== 'fc' && m !== 'rc') return;
  if (!GR.doc) return favSay('The graded data is still loading.');
  const D = fcgDoc(), I = fcgInputs(), fee = fcgFee(), rc = m === 'rc';
  const rows = (rc ? ((FCR.res.rc || {}).green || []) : (FCG.picks || [])).slice();
  if (!rows.length) return favSay('No green rows to send: the plan buys nothing at these settings.');
  if (!HKEY) return favSay('This page has no key for the collector.');
  const price = r => rc ? r.fcPx : r.fcB;
  const slabs = rows.map(r => [r[0], r[50], Math.round((r.fcD != null ? r.fcD : I.disc) * 1000), r2(r.fcS), r2(r.fcSc), r2(price(r)), r.fcP == null ? null : Math.round(r.fcP * 10), r2(r.fcN), r.fcV == null ? null : r.fcV]);   // the 9th: the line's code (graded_fc.js fcgSigOf); the dip rank x 1000 before the model of 2026-11-23
  const spent = r2(rows.reduce((s, r) => s + (r.fcQ || 1) * (price(r) || 0), 0)), id = nextT(), n = Math.max(1, Math.ceil(slabs.length / 20));
  const head = {h: I.h, cap: I.cap, disc: rc ? (+FCG_IN.rdisc || 14.1) / 100 : I.disc, ship: I.ship, fee, month: D ? D.month : '', reg: D ? fcgLevel(D) : '', spent, model: D ? D.model : '',
                smp: rows.some(r => r.rec && r.rec.smp) ? 1 : 0, src: m, minp: I.minp, gate: I.gate ? 1 : 0, holds: []};
  btn.disabled = true;
  try {
    for (let k = 0; k < n; k++) await alSend(Object.assign({type: 'gspot', t: k ? nextT() : id, id, k, n, s: slabs.slice(k * 20, (k + 1) * 20)}, k ? {} : head));
  } catch (e) { btn.disabled = false; return favSay('Could not reach the collector’s channel (' + e.message + '). Nothing was sent.'); }
  btn.disabled = false;
  FHS.echo = FHS.echo.filter(x => Date.now() - x.t < 2 * 86400000).concat([Object.assign({id, t: id, slabs, local: 1}, head)]); grSave('fcg-gspot-echo', FHS.echo);
  fhsCount();
  favSay('Added ' + rows.length + ' slab' + (rows.length > 1 ? 's' : '') + ' to Pre-Sales Spotcheck (History). The collector confirms it in a minute or two.');
}
$('fcg-spot').addEventListener('click', fhsSend);
{ const hb = $('fcg-hits'), sw = document.querySelector('.fcg-spotw'); if (hb && sw) hb.after(sw); }   // beside Only Hits
// the tables' own scroll boxes and buttons: no filter chips here, so no Filters… button
function fhxTidy(id) {
  [...$('ranges-' + id).querySelectorAll('button.reset')].forEach(b => { if (b.textContent.trim() === 'Filters…') b.remove(); });
  $('rows-' + id).closest('table').id = id + '-t';
}
['fhg', 'fhr'].forEach(fhxTidy);
$('rows-fhg').addEventListener('click', e => {
  if (e.target.closest('button, a, input')) return;
  const tr = e.target.closest('tr'); if (!tr || tr.classList.contains('fhx') || tr.closest('tr.fhx')) return;
  const k = 'm:' + tr.dataset.key; if (FHG.open.has(k)) FHG.open.delete(k); else FHG.open.add(k);
  tables.fhg.apply(true);
});
$('rows-fhr').addEventListener('click', e => {
  if (e.target.closest('button, a, input')) return;
  const tr = e.target.closest('tr'); if (!tr || tr.classList.contains('fhx') || tr.closest('tr.fhx')) return;
  const k = 'p:' + tr.dataset.key; if (FHG.open.has(k)) FHG.open.delete(k); else FHG.open.add(k);
  tables.fhr.apply(true);
});
// the settings line: whose numbers the replay runs on
function fhgNote() {
  const el = $('fhg-note'); if (!el) return;
  const I = fcgInputs(), grades = [...GF.fc.gsel].filter(gk => FCG_LINE(gk)).map(grLabel);
  el.innerHTML = 'Your plan: <b>' + fmtMoneyPlain(I.cap) + '</b>, <b>' + fcgDiscWord(I.disc) + ' under</b>, ' + fmtMoneyPlain(I.ship) + ' shipping, $' + I.pmin.toLocaleString('en-US') + '–$' + I.pmax.toLocaleString('en-US') + ', ' + I.slabs + ' slabs to buy (no slab over ' + fmtMoneyPlain(I.cap * I.share) + '), ' + fcgKindsWord(I) + ' (<button type="button" class="linkbtn fcg-kinds-open">Kinds…</button>)' +
    (fcgMinOn(I) ? ', ' + esc(fcgMinWord(I)) : '') + ', ' + I.copies + ' cop' + (I.copies === 1 ? 'y' : 'ies') + ' per card, gate ' + (I.gate ? 'on' : 'off') + ', ' + fcgOrderWord(I) + ', range covers ' + Math.round(I.rng * 100) + '% · ' + (grades.length ? esc(grades.length > 8 ? grades.length + ' grades ticked' : grades.join(', ')) : 'no PSA or CGC grade ticked') + ' - the plan pane on the left and Graded Forecasting’s Grading button.';
}
function fhgPaint() {                                     // the cards and the replay table, once its cells are in
  if (FHG.win !== 'rp') return;
  fhgCards();
  const run = $('fhg-run'); if (run && !FHG.todo) run.textContent = FHG.doc ? '' : FHG.err ? FHG.err : 'Loading the replay…';
  tables.fhg.apply(true);
}
/* ---- HISTORY › SELL CHECK (2026-12-19, "Will it sell?"). Brett: "Maybe we can have the collector prioritize all of the cards that
   are in the forecasting list for a given month ... And then if we were to evaluate all of these cards, maybe we could see how many
   of them sold at or above my selling price, as well as how many did not. Maybe this will help get a better idea, and we can figure
   out like which ones I should and shouldn't buy". Graded Forecasting sends its list to the collector once a day (graded_fc.js
   fcgWatchSend); each month's list is scored by the site's build (graded_site.py sell_check -> graded.bin doc.sell):
   - BUYER AT OR ABOVE THE PRICE: Card Ladder's sales of the line after the day it went on the list - did one pay the list's going
     price or more within 30 / 60 / 90 / 180 days (yes / no / not known yet: Card Ladder's page not read that long after). The
     collector has the list's cards read first each night, so this fills in steadily;
   - THE COPIES LISTED ON EBAY at or under that price, followed by the collector day by day (gasks.py): each copy that went is
     looked up among Card Ladder's sales by its eBay item number - sold (when, for how much, after how many days listed), ended
     without a sale (the page read a few days after and the item not among its sales), gone but not judged yet, or still up.
   "Expected" is the list's own Buyer within hold on the day each line went on it. ---- */
const FHL = {open: new Set()};
const fhlMonths = () => ((GR.doc && GR.doc.sell) || {}).months || [];
function fhlCount() { const el = $('nfhl'); if (el) { const M = fhlMonths()[0]; el.textContent = String(M ? M.sum.lines : 0); } }
const fhlPct = (y, d) => d ? Math.round(y / d * 100) + '%' : '-';
const fhlYN = b => b === 1 ? '<span class="fhl-yes" title="A Card Ladder sale at the list’s price or more in this window">✓</span>' : b === 0 ? '<span class="fhl-no" title="No Card Ladder sale at the list’s price or more in this window">✗</span>' : '<span class="fhl-wait" title="Not known yet: Card Ladder’s page has not been read that long after the line went on the list">…</span>';
const fhlDay = d => { if (!d) return ''; const x = new Date(d + 'T00:00:00Z'); return MONTHS_S[x.getUTCMonth()] + ' ' + x.getUTCDate(); };
function fhlCards() {
  const Ms = fhlMonths(), box = $('fhl-cards'); if (!box) return;
  if (!Ms.length) { box.innerHTML = ''; return; }
  const W = (GR.doc.sell.wins || [30, 60, 90, 180]), tot = Ms.reduce((a, M) => { M.sum.dec.forEach((d, i) => { a.d[i] = (a.d[i] || 0) + d; a.y[i] = (a.y[i] || 0) + M.sum.yes[i]; }); a.le += M.sum.le; a.s += M.sum.le_s; a.e += M.sum.le_e; a.lines += M.sum.lines; return a; }, {d: [], y: [], le: 0, s: 0, e: 0, lines: 0});
  const box_ = (k, v, d) => '<div class="stat"><div class="k">' + k + '</div><div class="v">' + v + '</div><div class="d">' + d + '</div></div>';
  const w0 = Ms.find(M => M.sum.wait != null);
  box.innerHTML = '<div class="stats fc-stats fh-stats">' + box_('Lines on the lists', tot.lines.toLocaleString('en-US'), Ms.length + ' month' + (Ms.length > 1 ? 's' : '')) +
    box_('Buyer at or above the price in ' + W[0] + ' days', fhlPct(tot.y[0] || 0, tot.d[0] || 0), (tot.y[0] || 0) + ' of ' + (tot.d[0] || 0) + ' lines known') +
    box_('... in ' + W[2] + ' days', fhlPct(tot.y[2] || 0, tot.d[2] || 0), (tot.y[2] || 0) + ' of ' + (tot.d[2] || 0) + ' lines known') +
    box_('eBay copies at or under the price that sold', tot.s + tot.e ? Math.round(tot.s / (tot.s + tot.e) * 100) + '%' : '-', tot.s + ' sold, ' + tot.e + ' ended without a sale (' + tot.le + ' followed)' + (w0 ? ' · ' + w0.sum.wait + ' days listed to sold, middle (' + fhMonthWord(w0.m) + ')' : '')) + '</div>';
}
function fhlRender() {
  const body = $('fhl-body'); if (!body) return;
  fhlCount();
  if (!GR.doc) { body.innerHTML = '<p class="dim">' + (GR.err ? esc(GR.err) : 'Loading the graded data…') + '</p>'; fhlCards(); return; }
  const sell = GR.doc.sell, Ms = fhlMonths();
  fhlCards();
  if (!sell || !Ms.length) {
    body.innerHTML = '<p class="dim">No Forecasting list yet. Graded Forecasting sends its list (the slabs that clear Your plan, best to buy first) to the collector once a day while it is open; the next site build scores it here. ' +
      'Each month’s list is followed from the day a slab goes on it: its Card Ladder sales and its copies on eBay.</p>';
    return;
  }
  const W = sell.wins || [30, 60, 90, 180], hi = h => ({1: 0, 2: 1, 3: 2, 6: 3})[h];
  let html = '<div class="wrap fhg-wrap"><table class="wide fhgt fhl-t"><thead><tr class="grp"><th colspan="3"></th><th colspan="' + W.length + '" class="band">Buyer at or above the list’s price</th><th colspan="4" class="band">eBay copies at or under the price</th></tr>' +
    '<tr><th>Month</th><th class="num" title="Lines on the month’s list (a card at one grade)">Lines</th><th class="num" title="The list’s own Buyer within hold, on average, the day each line went on it: the share the past said would find a buyer within the hold set then">Expected</th>' +
    W.map(w => '<th class="num" title="Of the lines known so far, how many had a Card Ladder sale at the list’s price or more within ' + w + ' days of going on the list">' + w + ' days</th>').join('') +
    '<th class="num" title="Copies at or under the price the collector followed on eBay">Followed</th><th class="num" title="Found among Card Ladder’s sales by their eBay item number; under it, the middle number of days from listed to sold">Sold</th><th class="num" title="Gone from eBay and not among Card Ladder’s sales when its page was read a few days later: ended without a sale (or taken down)">Ended unsold</th><th class="num" title="Still listed at the last sweep">Still up</th></tr></thead><tbody>';
  for (const M of Ms) {
    const sm = M.sum, open = FHL.open.has(M.m), hix = hi(M.h);
    html += '<tr class="fhl-m' + (open ? ' open' : '') + '" data-m="' + esc(M.m) + '"><td><span class="fh-tw"></span><b>' + esc(fhMonthWord(M.m)) + '</b><br><span class="dim fh-sub">hold ' + (M.h || 0) + ' mo · sent ' + (M.t0 ? fhlDay(new Date(M.t0).toISOString().slice(0, 10)) : '') + (M.t && M.t !== M.t0 ? ' to ' + fhlDay(new Date(M.t).toISOString().slice(0, 10)) : '') + '</span></td>' +
      '<td class="num">' + sm.lines + '</td><td class="num">' + (sm.st != null ? Math.round(sm.st / 10) + '%' + '<span class="fcg-rng">within ' + Math.max(1, M.h || 1) + ' mo</span>' : '-') + '</td>' +
      W.map((w, i) => '<td class="num' + (i === hix ? ' fhl-h' : '') + '">' + (sm.dec[i] ? '<b>' + fhlPct(sm.yes[i], sm.dec[i]) + '</b><span class="fcg-rng">' + sm.yes[i] + ' of ' + sm.dec[i] + (sm.dec[i] < sm.lines ? ' known' : '') + '</span>' : '<span class="dim" title="Not known yet: Card Ladder’s pages have not been read that long after">…</span>') + '</td>').join('') +
      '<td class="num">' + sm.le + '</td><td class="num">' + sm.le_s + (sm.wait != null ? '<span class="fcg-rng">' + sm.wait + ' days</span>' : '') + '</td><td class="num">' + sm.le_e + (sm.le_w ? '<span class="fcg-rng">+' + sm.le_w + ' to judge</span>' : '') + '</td><td class="num">' + sm.le_u + '</td></tr>';
    if (open) html += '<tr class="fhl-x"><td colspan="' + (7 + W.length) + '"><div class="fhx-in">' + fhlLines(M) + '</div></td></tr>';
  }
  body.innerHTML = html + '</tbody></table></div>';
}
function fhlCopy(q, std) {                                  // [item, first total, last total, best offer, listed, first seen, last seen, status, ...]
  const p = fcMoney2(q[2]) + (q[3] ? ' (best offer)' : ''), lst = q[4] ? 'listed ' + fhlDay(q[4]) : 'seen ' + fhlDay(q[5]);
  const st = q[7] === 's' ? '<b class="fhl-yes">sold ' + fhlDay(q[8]) + ' for ' + fcMoney2(q[9]) + '</b> after ' + q[10] + ' days'
    : q[7] === 'e' ? '<span class="fhl-no">gone ' + fhlDay(q[8]) + ', not among Card Ladder’s sales</span>' : q[7] === 'w' ? 'gone ' + fhlDay(q[8]) + ', to be judged at Card Ladder’s next read' : 'still up (' + q[8] + ' days listed)';
  return '<li>' + p + (q[2] <= std + 0.005 ? '' : ' <span class="dim">(over the price)</span>') + ' · ' + lst + ' · ' + st + ' · <a href="' + esc(ebayItem(q[0])) + '" target="_blank" rel="noopener">eBay ' + esc(q[0]) + '</a></li>';
}
function fhlLines(M) {
  const gk = (GR.doc && GR.doc.gk) || [];
  const rows = M.lines.map(L => {
    const g = gk[L.g] || '', N = fhCardName(L.c, g), le = (L.cp || []).filter(q => q[2] <= L.s + 0.005);
    const cnt = k => le.filter(q => q[7] === k).length;
    const cps = (L.cp || []).length ? '<details class="fhl-cp"><summary>' + (L.cp.length) + ' cop' + (L.cp.length === 1 ? 'y' : 'ies') + ' followed on eBay</summary><ul>' + L.cp.map(q => fhlCopy(q, L.s)).join('') + '</ul></details>' : '';
    return '<tr><td class="fh-cardc">' + esc(N.name) + '<br><span class="dim">' + esc(N.set) + ' · </span><b>' + esc(N.grade) + '</b>' + (L.r ? '<span class="dim"> · #' + L.r + ' on the list</span>' : '') + cps + '</td>' +
      '<td class="num">' + fcMoney2(L.s) + '<span class="fcg-rng">' + fhlDay(L.d0) + '</span></td>' +
      '<td class="num">' + L.lm + '<span class="fcg-rng">' + L.yr + ' a year</span></td>' +
      '<td class="num">' + (L.p != null ? Math.round(L.p / 10) + '%' : '-') + '</td><td class="num">' + (L.st != null ? Math.round(L.st / 10) + '%' : '-') + '</td>' +
      L.b.map(b => '<td class="num">' + fhlYN(b) + '</td>').join('') +
      '<td class="num">' + (L.fb ? fcMoney2(L.fb[1]) + '<span class="fcg-rng">' + fhlDay(L.fb[0]) + '</span>' : L.n != null ? '<span class="dim">' + L.n + ' sale' + (L.n === 1 ? '' : 's') + ', none at the price</span>' : '<span class="dim">-</span>') + '</td>' +
      '<td class="num">' + (le.length ? cnt('s') + ' / ' + cnt('e') + ' / ' + cnt('u') + (cnt('w') ? '<span class="fcg-rng">+' + cnt('w') + ' to judge</span>' : '') : '<span class="dim">0</span>') + '</td>' +
      '<td class="fh-rtc">' + fhRvTr(L.c, g) + '</td></tr>';
  }).join('');
  const W = (GR.doc.sell.wins || [30, 60, 90, 180]);
  return '<p class="dim fh-dnote">The ' + M.lines.length + ' line' + (M.lines.length === 1 ? '' : 's') + ' on the list of ' + esc(fhMonthWord(M.m)) + ', in the order they were best to buy on their first day. The price is the going price that day; a ✓ means a Card Ladder sale at that price or more within the days shown; … not known yet (Card Ladder’s page not read that long after).</p>' +
    '<table class="fhd"><thead><tr><th>Card</th><th class="num">List price</th><th class="num">Sales last mo</th><th class="num">Chance</th><th class="num">Expected buyer</th>' + W.map(w => '<th class="num">' + w + ' d</th>').join('') +
    '<th class="num">First buyer at or above</th><th class="num" title="Of the copies listed on eBay at or under the price: sold / ended without a sale / still up">eBay at or under: sold / ended / up</th><th>Review · Trend</th></tr></thead><tbody>' + rows + '</tbody></table>';
}
$('fhl-body').addEventListener('click', e => {
  if (e.target.closest('a, button, details, summary')) return;
  const tr = e.target.closest('tr.fhl-m'); if (!tr) return;
  const m = tr.dataset.m; if (FHL.open.has(m)) FHL.open.delete(m); else FHL.open.add(m);
  fhlRender();
});

function fhgWinPaint() {
  $('fhg').dataset.win = FHG.win;
  document.querySelectorAll('#fhg-wins .fvchip').forEach(b => b.classList.toggle('on', b.dataset.w === FHG.win));
}
const FHG_HOLD_WORD = {rp: 'each month’s own cards, picked by the model as it stood then', rec: 'the slabs you bought, at what you paid', sc: 'the same slabs in every month since 2022',
  sl: 'Sell check counts days after each line went on the list (30, 60, 90, 180), whatever the hold'};
function fhgHoldPaint() {
  const box = $('fhg-hold'); if (!box) return;
  const html = fhHoldBar() + '<span class="dim">one hold at a time - Hold for in Your plan · ' + FHG_HOLD_WORD[FHG.win] + '</span>';
  if (box._h === html) return;   // not redrawn when nothing changed: a click on a Hold button that starts while a typed box of the pane loses the focus (its change redraws History) still lands on the button (2026-12-21)
  box.innerHTML = html; box._h = html;
}
function fhgRender() {
  fhgWinPaint(); fhgHoldPaint();
  if ($('p-fc').hidden || NAV.fc !== 'graded' || NAV.gm !== 'hi') return;
  fhsCount();
  const w = FHG.win;
  if (!GR.doc && !FHG.grWait) { FHG.grWait = 1; grLoad().then(() => { FHG.grWait = 0; if (FHG.win === 'rec') tables.fhr.apply(true); if (FHG.win === 'sc') tables.fhs.apply(true); if (FHG.win === 'sl') fhlRender(); fhlCount(); if (FHC.k) fhcPaint(); }); }   // also when another page started the load (grLoad hands back the same promise)
  if (!FHG.doc && !FHG.err) fhgLoad();                    // the replay file: the replay, the Spotcheck, and the cards' months everywhere
  if (FHC.k) fhcPaint();
  if (w === 'rec') { tables.fhr.apply(true); return; }
  if (w === 'sl') { fhlRender(); return; }
  if (!FHG.doc) $('fhg-run').textContent = FHG.err || 'Loading the replay…';
  if (w === 'sc') { tables.fhs.apply(true); if (Date.now() - SCAN.at > 5000) scanTick(true); return; }
  fhgNote();
  if (!FHG.doc) { fhgCards(); tables.fhg.apply(true); }
  else { fhgRun(); if (!FHG.todo) fhgPaint(); else { fhgCards(); tables.fhg.apply(true); } }
}
$('fhg-wins').addEventListener('click', e => {
  const b = e.target.closest('.fvchip'); if (!b || b.dataset.w === FHG.win) return;
  FHG.win = b.dataset.w; grSave('fhg-win', FHG.win); fhgRender();
});
{ const na = navApply; navApply = function () { na.apply(this, arguments); fhgRender(); }; }
{ const st = showTab; showTab = function () { st.apply(this, arguments); fhgRender(); }; }
{ const rb = rebuildLive; rebuildLive = function () { const out = rb.apply(this, arguments); if (!$('p-fc').hidden && NAV.fc === 'graded' && NAV.gm === 'hi') { fhsCount(); if (FHG.win === 'rec') tables.fhr.apply(true); else if (FHG.win === 'sc') tables.fhs.apply(true); } return out; }; }
fhgRender();


Object.assign(HELP, {
  fhl_sell: {t: 'Sell check', md: 1, m: [
    '> Will it sell? Each month’s Graded Forecasting list, followed from the day each slab went on it: did buyers pay the list’s price or more on Card Ladder, and did the copies listed on eBay at or under that price sell.',
    '## Where the list comes from',
    '- Graded Forecasting sends its list to the collector once a day while it is open: the slabs that clear Your plan (the bar, the price band, the minimums, the Grading ticks and the filter buttons), best to buy first, up to 400 lines.',
    '- A month’s list is every line sent in that month; each keeps the price and the figures of its FIRST day on the list.',
    '- The collector puts the list’s cards first in the nightly Card Ladder reading and follows their copies on eBay - no extra eBay calls.',
    '## The columns',
    '- **Expected:** the list’s own Buyer within hold, on average, the day each line went on it.',
    '- **30 / 60 / 90 / 180 days:** of the lines known so far, how many had a Card Ladder sale at the list’s price or more within that many days. “Known” = Card Ladder’s page was read at least that long after. Compare with Expected.',
    '- **eBay copies at or under the price:** the copies the collector saw listed at or under the list’s price. **Sold** = found among Card Ladder’s sales by the eBay item number (under it, the middle number of days from listed to sold). **Ended unsold** = gone from eBay and not among Card Ladder’s sales when its page was read a few days later. **Still up** = listed at the last sweep.',
    '- Click a month for its lines: each with its price, sales, chance, expected buyer, the windows, the first buyer at or above the price, and the copies (open “copies followed on eBay” for each one, with its eBay link).',
    '## Keep in mind',
    '- A buyer of SOME copy at the price is not a buyer of yours: the second column tells you how many sellers were ahead.',
    '- The sweep reads about 4 in 10 eBay listings as a card and grade, and no auctions; lines under $100 are not followed on eBay.',
    '- A gone copy can also be one the seller took down, or repriced over 1.3x the price.',
    '- History › Forecasting Replay now also shows, for every past month since 2022, how many of the plan’s slabs found a buyer at or above their price within the hold.'].join('\n'),
    now: () => { const M = fhlMonths()[0]; return M ? 'newest list: ' + fhMonthWord(M.m) + ', ' + M.sum.lines + ' lines' : 'no list yet'; }},
  fhg_replay: {t: 'Forecasting Replay', md: 1, m: [
    '> How the model would have done if you had used it every month since 2022: each month it finds the slabs that pass your plan, knowing only what was known that month, and you see what it predicted against what they made.',
    '## Each month',
    '1. **The market’s level then** (green / amber / red) and every Card Ladder line’s kind that month (the kinds behind Chance: the three rules, the era, busy or thin, new card, CGC).',
    '2. **The odds of each kind** at that level, from the outcomes already over by then. A month marked * had too few yet, so the whole period’s odds stand in - that is hindsight.',
    '3. **Your plan** with Your plan’s boxes and Graded Forecasting’s Grading ticks: capital, % under, shipping, the price band, Slabs to buy (the most one slab may take), the kinds and their two minimums, the minimum Card Ladder sales (in THAT month: a slab with 10 sales in January but 9 in November can be bought in January and not in November), the copies, the gate (red = nothing bought).',
    '4. **Bought the month after** the decision, at that month’s price, and sold at the price your hold later, after eBay’s fee and the shipping.',
    '5. **Bought as found** (since 2026-12-21). Every slab that passed is a candidate, and the month’s figures are the average of 200 baskets bought in a random order with your capital - what you would have made buying qualifying slabs as you came across them. Until then a month was ONE basket, the top of the buy list from a shortlist: about 44 slabs of the 410 that qualified.',
    'Today’s Best to Buy list is never used for a past month: every month has its own cards.',
    '## The columns',
    '| Column | What it is |',
    '|---|---|',
    '| Predicted Net | the average basket’s predicted net that month: its slabs’ middle outcomes added up (the averages from 2026-12-10 to 2026-12-21); under it, the plan’s range - as wide as Range covers in Your plan (90%: the 10th to the 90th percentile of the basket) |',
    '| Predicted ROI | that net on the money spent, with the range on the same money |',
    '| Actual Net | what the average basket made when the hold was up: “above the top” (a win), “in range”, or “below” the low end; under it the unlucky and the lucky basket - 1 in 10 made less than the first figure, 1 in 10 more than the second |',
    '| Actual ROI | that on the money spent, with the unlucky and the lucky basket |',
    'Under each month: how many slabs qualified and what a basket held; then, of the slabs that qualified, **the share that made money beside the Chance they were shown**, and **the middle slab’s ROI beside the predicted middle** - the model’s two numbers, checked.',
    'The boxes above the table average the months whose hold is over; the last three are the checks over all of them: the Chance of profit, the middle slab, and **your slabs together** - the plan’s own chance beside the share of baskets that profited. Click a month for its slabs, and a slab for its months (a pop-up).',
    '**Did it sell (2026-12-19):** under each month, how many of its slabs found a buyer at or above the price they were bought at (that month’s Card Ladder price) within the hold - any Card Ladder sale of that card and grade at that price or more; the fifth box adds them up over the months. A buyer of some copy, not of yours: an upper bound. The plan also leaves out a slab under Your plan’s Min Card Ladder sales in the last 12 months, counted to that month.',
    '## Keep in mind',
    '- One hold at a time: History’s Hold buttons are Your plan’s Hold for.',
    '- A line whose era had run further than any era had until then gets no prediction that month, as on Forecasting.',
    '- The file keeps each month’s 16 best lines by tie-breaker of each kind and grade in $50 - $5,000, so a band outside that, or a very large capital, sees fewer candidates.',
    '- Read the results as upper bounds: the levels and the rules were chosen on these same months.'].join('\n'),
    e: '2026-03 (green), 3-month hold, $1,000: 10 slabs, predicted +$390 (+39%), range $54 to $816; actual +$274 (+33%), in range.'},
  fhg_recorded: {t: 'Recorded Purchases', md: 1, m: [
    '> What you really bought, at what you really paid: what the model said that day against what the slabs made. The truest check of the model on your own money.',
    '## Each record',
    '- One row per Record Purchases (Graded › Purchases, or the phone’s Buys tab), with the name given on the phone, the date, what was paid and the hold you had set.',
    '- **Predicted:** the predicted net and ROI for the hold shown, with the odds of the day it was recorded, each with its range under it. Since 2026-12-10 the net is the slabs’ average outcomes added up and the range as wide as Range covers was that day; a record made from 2026-12-09 to 2026-12-10 carries the middle outcomes, one made before 2026-12-09 the average, and both a range of the 10th to the 90th percentile (“recorded before Dec 10” under it).',
    '- **Actual:** the slabs sold at Card Ladder’s price in the month that hold is up (the standard price while that month is past the card’s Card Ladder read), after eBay’s fee and the shipping, less what was paid.',
    '## A record opened',
    '- Its slabs with the same columns. For the hold you recorded with, a slab’s prediction is its own of that day; for another hold, its kind’s odds of the record’s month.',
    '- Click a slab for its months (a pop-up): how the model read that card in every month since 2022.',
    '## Keep in mind',
    '- One hold at a time: History’s Hold buttons are Your plan’s Hold for.',
    '- A record made before Nov 6 was planned on PriceCharting’s prices; its actuals are Card Ladder’s too.',
    '- Kept by the collector, so every device shows them, with the show name next to the date (the phone’s; **+ show name** gives one to a record made without, ✎ changes it).',
    '- **Archive** on a record’s row sets it aside; the **Archive** button above the table lists those, each with **Restore** (back on the list) and **Delete forever**.'].join('\n')}
});
Object.assign(HELP, {
  fhs_spot: {t: 'Pre-Sales Spotcheck', md: 1, m: [
    '> Before you buy: how well does the model read these exact slabs? Each set is the same slabs bought in every month since 2022, with what the model predicted then against what they made.',
    '## Where the sets come from',
    '- **Add to Pre-Sales Spotcheck** on Forecasting or Recording sends the green rows, each at its % under then.',
    '- **Record scans** on the phone (Buys tab) sends every slab of the show so far as one set, with the name you gave it. Each tap is a new set.',
    '- A phone slab is named by its cert’s read: its card, and always the grader’s grade. A half grade with no Card Ladder line of its own is looked back on one grade down (↓).',
    '- **Not in our data:** the slabs that match nothing of ours (under $50, a card we don’t follow, more than one possible card, no grade) are left out of the set’s numbers; the button lists their links. The reads arrive within a minute while this window is open.',
    '## How a set is looked back on',
    '1. **Each slab, month by month:** its own Card Ladder line’s price and its kind that month, the market’s level then, and the odds of that kind known then.',
    '2. **The set bought whole** in every month: one copy of each slab with a prediction that month, bought the month after at that month’s price, at the % under it was sent with, less the shipping.',
    '3. **Predicted:** the basket’s predicted net (its slabs’ average outcomes added up) and ROI, each with its range (as wide as Range covers in Your plan). **Actual:** what the basket made when the hold was up, after eBay’s fee and the shipping.',
    '4. **The row** is the average month among those with a result, and how many months did at least the predicted low end (above the top is a win). No chance bar and no gate here: every month counts.',
    'Click a set for its slabs (each as its average month), and a slab for its months (a pop-up).',
    '## How to read it',
    'If the actual came in near the predicted, and at or above the low end in about as many months as Range covers says, the model’s numbers on these cards deserve trust today. Far below: be careful with them.',
    '## Keep in mind',
    '- One hold at a time: History’s Hold buttons are Your plan’s Hold for.',
    '- A month counts when the slab’s grade had 3+ sales in it and in the month after. A month in which its era had run further than any era had until then has no prediction (beyond history).',
    '- The months overlap (a 6-month hold bought in March and in April share four months), so they are not separate tests.',
    '- The sets are kept by the collector: every device shows them, with the show name next to the date (the phone’s; **+ show name** gives one to a set made without, ✎ changes it).',
    '- **Archive** on a set’s row sets it aside; the **Archive** button above the table lists those, each with **Restore** (back on the list) and **Delete forever**.'].join('\n'),
    now: () => { const n = fhsRecs().filter(r => !r.arch).length, d = FHG.doc; return n + ' set' + (n === 1 ? '' : 's') + (d && d.months ? ' · months ' + esc(d.months[0]) + ' to ' + esc(d.last || d.months[d.months.length - 1]) : '') + ''; }}
});

/* ---- the graded Forecast README (2026-11-05, Brett: "For the four buttons in the forecast tab, can we have a README button
   that's shared between all of them? ... I would want the pop-up to be resizable ... similar to like Word or like Google
   Docs ... Command B for bold, Command U for underline, maybe adjust the size of the text. I don't care about the font
   options"). One README for Forecasting, Recording, Purchases and History (graded), always editable: a toolbar (bold,
   italic, underline, smaller / bigger, paragraph style, lists, clear) and the Docs shortcuts; Save (or ⌘S) sends it
   through the collector like the other READMEs (key r:fcg, live.help), so every device shows it. Unsaved typing is kept
   in this browser as a draft. Text sizes are stored as <span class="fs-1..7"> (the cleaner keeps only classes) and
   edited as <font size> (what the browser's own size command makes); 3 is normal. The box's size is remembered. ---- */
const GD = {dirty: false, tm: null, base: ''};
// THE README'S PAGES (2026-12-19, Brett: "i really like response you gave and the fun facts and etc, so please add it as a page to
// the readme notes on the website. but yeah dont put the readme notes on the mobile app"): page 1 is the README as it was (key
// r:fcg), page 2 "Will it sell?" (key r:fcgsell, collector.py HELP_KEY) - each its own saved text, draft and Restore.
const GD_PAGES = {main: {key: 'r:fcg', draft: 'fcg-readme-draft', name: 'How the pages fit together'}, sell: {key: 'r:fcgsell', draft: 'fcg-readme-draft-sell', name: 'Will it sell?'}};
GD.page = GD_PAGES[grLS('fcg-readme-page', 'main')] ? grLS('fcg-readme-page', 'main') : 'main';
const gdP = () => GD_PAGES[GD.page] || GD_PAGES.main;
const gdOrig = () => GD.page === 'sell' ? README_FCG_SELL : README_FCG;
const README_FCG = '<h3>Graded Forecast · how the four pages fit together</h3>' +
  '<p>Every page here works on PSA and CGC slabs with the same plan pane on the left (capital, hold, % under, shipping, the price band, Slabs to buy, <b>Kinds</b> - which kinds of line the plan buys, picked by a minimum chance of profit and a minimum ROI or by hand, with each kind’s chance, ROI and slabs sold last month -, the minimum sales, the copies, the gate, <b>Buy first</b> - most money or best chance of profit - and <b>Range covers</b>, how wide the range under each Net and ROI is) and the same filter buttons.</p>' +
  '<h4>Forecasting</h4><p>Every slab Card Ladder prices (each card at each PSA and CGC grade), assumed for sale, best to buy first. The green rows are what your capital buys. Prices, chances and the money are Card Ladder’s; PriceCharting’s price and sales are shown under them for reference. Use it before a show to see what is worth looking for. <b>How the model did</b>, above the list, runs your plan as it is set on the last months of history and says how often it did at least its predicted low end.</p>' +
  '<h4>Recording</h4><p>The slabs you record at a show, one row each. Type the vendor’s price (or their % under Card Ladder’s price) into the row: its chance and its place follow, and the green rows re-plan. Mark <b>Yes</b> when you buy (the money comes off the capital), <b>No</b> when the vendor wants more (the row drops to the bottom).</p>' +
  '<h4>Purchases</h4><p>The slabs you marked Yes, at what you paid. <b>Record Purchases</b> keeps them on History.</p>' +
  '<h4>History</h4><ul><li><b>Forecasting Replay</b>: the plan run on every month since 2022 with only what was known then - every slab that qualified that month, bought as found (the average of 200 baskets, with an unlucky and a lucky one).</li><li><b>Sell check</b>: each month’s Forecasting list, followed - did buyers pay the list’s price or more, and did the copies on eBay sell (see the “Will it sell?” page).</li><li><b>Recorded Purchases</b>: your records, scored when each hold is up.</li><li><b>Pre-Sales Spotcheck</b>: the green rows you sent with Add to Pre-Sales Spotcheck, each slab looked back on month by month.</li></ul>' +
  '<h4>At a show</h4><ol><li>Record the slabs you see.</li><li>Ask each vendor; type their price into the row.</li><li>Check the green rows (and Add to Pre-Sales Spotcheck if you want the look back first).</li><li>Mark Yes or No as you go; Record Purchases at the end.</li></ol>' +
  '<p><i>Edit this page like a document: select text and use the toolbar or ⌘B / ⌘I / ⌘U, ⌘⇧. / ⌘⇧, for size, then Save.</i></p>';
const README_FCG_SELL = "<h3>Will it sell?</h3><p><i>Written on 2026-12-19 from your question: “buying $20,000 worth of cards, putting them on eBay, and then not getting any sales.” The figures are Card Ladder’s sales from 2022 to 2026 and the collector’s eBay sweep of that day. They are statistics, not financial advice.</i></p><h4>The short answer</h4><p>It can be measured. For slabs like the ones on the list, “nobody buys it at the going price” has been uncommon. The real risk was that the list filled up from the thinnest lines the filter allowed. The <b>Min Card Ladder sales in the last 12 months</b> box (48 by default) now guards against that.</p><h4>Do buyers show up at the going price?</h4><p>This looks at every Card Ladder sale from 2022 to 2026 for slabs priced $100–5,000, about 220,000 cases. After a month with this many sales, how often at least one buyer paid the going price or more:</p><table><thead><tr><th>Sales last month</th><th>Within 30 days</th><th>60 days</th><th>90 days</th></tr></thead><tbody><tr><td>1–2</td><td>51%</td><td>70%</td><td>80%</td></tr><tr><td>3–4</td><td>64%</td><td>81%</td><td>88%</td></tr><tr><td>5–9</td><td>83%</td><td>93%</td><td>96%</td></tr><tr><td>10–19</td><td>95%</td><td>98%</td><td>98%</td></tr></tbody></table><p>In the falling market of 2022 the 5–9 row was 78% / 90% / 94%, and the 1–2 row dropped to 38% / 55% / 65%.</p><h4>Rare or unwanted?</h4><p>The sales over the whole year tell them apart. For lines with 5–9 sales last month:</p><table><thead><tr><th>Sales in the past 12 months</th><th>Within 30 days</th><th>60 days</th><th>90 days</th></tr></thead><tbody><tr><td>Under 24 (last month was a spike)</td><td>66%</td><td>82%</td><td>87%</td></tr><tr><td>24–47</td><td>80%</td><td>92%</td><td>96%</td></tr><tr><td>48 or more (5 a month is its normal pace)</td><td>90%</td><td>97%</td><td>98%</td></tr></tbody></table><p>The same split held in 2022. With 48 or more sales a year, last month’s count hardly mattered: lines with 1–5 sales last month found a buyer at the going price within 30 days 84–88% of the time. That is why <b>Min Card Ladder sales last month</b> now defaults to 3 (it was 5). Three is also the number of sales the standard price needs to rest on last month alone.</p><h4>Copies in the way</h4><p>The collector reads every fixed-price graded listing on eBay every day or two. For lines with 5–9 sales a month, 87% had no copy listed at or under the going price. That count is low: the sweep reads only about 4 in 10 listings as a card and grade, and it does not see auctions.</p><h4>The list of 2026-12-19</h4><p>Your settings ($20,000, 2-month hold, 14.1% under, 55% bar, at least 5 sales last month, amber market) gave 19 slabs for $19,966.</p><ul><li><b>Sales last month:</b> all 19 had 5–9, and ten had exactly 5, the minimum. The model gives thin older lines the highest chance, so the list fills from the thinnest lines the filter lets through.</li><li><b>Sales in the year:</b> two were spike lines (21 and 22), ten had 24–47, and seven had 48 or more.</li><li><b>Competition:</b> 17 had no copy listed at or under the going price, and 2 had one.</li><li><b>By the history above:</b> about 3 or 4 of the 19 would see no buyer at the going price in the first 30 days, 1 or 2 after 60 days, and about 1 after 90.</li></ul><h4>Asking price and the worst case</h4><ul><li>Asking 10% above the going price cut the 90-day figure from 96% to 91% (85% in the falling market). Asking 10% under raised it to 98%.</li><li>Half of all sales are auctions, which closed about 9% under fixed-price sales in the earlier research. A slab bought 14.1% under and auctioned 9% under the going price loses about 9% of what you paid, if the price has not moved. The worst case is a lower price, not a slab that never sells.</li></ul><h4>What this does not show</h4><ul><li>It counts a buyer for <i>some</i> copy of the card, not necessarily yours.</li><li>It says nothing about how your own eBay account sells (feedback, photos).</li><li>The eBay listing data started on 2026-12-09, so how long a listed copy waits is still being measured (History › Sell check).</li></ul><h4>What was built from it (2026-12-19)</h4><ul><li><b>Min Card Ladder sales in the last 12 months</b> in Your plan (48 by default), on the website and the phone app; the last-month default is now 3.</li><li><b>Buyer within hold</b> column: of past lines with the same sales last month and in the year, in a market like this one, the share that had a buyer pay the going price or more within your hold.</li><li><b>eBay copies at or under</b> column: how many copies are listed on eBay at or under the going price right now (under it, the copies up to 1.3x).</li><li><b>The collector follows each month’s list:</b> Graded Forecasting sends it once a day. The collector has the list’s cards read first on Card Ladder each night and follows their copies on eBay at no extra eBay calls.</li><li><b>History › Sell check:</b> each month’s list scored. It shows whether buyers paid the list’s price or more within 30, 60, 90 and 180 days, and whether the copies listed at or under it sold (by their eBay item number among Card Ladder’s sales), ended without a sale, or are still up.</li><li><b>History › Forecasting Replay</b> now also shows how many of each past month’s slabs found a buyer at or above their price within the hold, since 2022.</li></ul><h4>How to use it</h4><ol><li>Before a show, look at <b>Buyer within hold</b> and <b>eBay copies at or under</b> next to the chance. Steady sales and few copies ahead of you mean a slab that should go.</li><li>Each month, open <b>History › Sell check</b> and compare <i>Expected</i> with the 30 / 60 / 90-day columns. If the lists sell as expected, trust the columns. If not, raise the minimums.</li><li>Your own first sales are the real test: the Transaction Report reads your eBay account. A smaller first round shows how your listings sell before the full amount is out. That is your call.</li></ol>";
const gdSaved = () => { const o = ovr(gdP().key); return o ? cleanHtml(o) : gdOrig(); };
const gdDraft = () => { const d = grLS(gdP().draft, null); return d && typeof d.html === 'string' ? d : null; };
// sizes: stored as span.fs-N, edited as font[size=N]
function gdToEdit(html) {
  const t = document.createElement('template'); t.innerHTML = html;
  t.content.querySelectorAll('span[class*="fs-"]').forEach(sp => { const m = /(?:^|\s)fs-([1-7])(?:\s|$)/.exec(sp.className); if (!m) return; const f = document.createElement('font'); f.setAttribute('size', m[1]); f.append(...sp.childNodes); sp.replaceWith(f); });
  return t.innerHTML;
}
function gdFromEdit(html) {
  const t = document.createElement('template'); t.innerHTML = html;
  t.content.querySelectorAll('font').forEach(f => { const n = +f.getAttribute('size'); if (n >= 1 && n <= 7 && n !== 3) { const sp = document.createElement('span'); sp.className = 'fs-' + n; sp.append(...f.childNodes); f.replaceWith(sp); } else f.replaceWith(...f.childNodes); });
  t.content.querySelectorAll('[style]').forEach(el => el.removeAttribute('style'));
  t.content.querySelectorAll('span').forEach(sp => { if (!sp.className) sp.replaceWith(...sp.childNodes); });   // a plain span says nothing
  return cleanHtml(t.innerHTML);
}
function gdSay(txt, cls) { const s = $('gdstat'); s.textContent = txt; s.className = 'gdstat ' + (cls || ''); }
function gdPaintTools() {
  const box = $('gdbody'), sel = document.getSelection(); if (!sel || !sel.rangeCount || !box.contains(sel.anchorNode)) return;
  ['bold', 'italic', 'underline', 'insertUnorderedList', 'insertOrderedList'].forEach(c => { const b = $('gdtools').querySelector('[data-c="' + c + '"]'); if (b) b.classList.toggle('on', document.queryCommandState(c)); });
  const blk = String(document.queryCommandValue('formatBlock') || '').toLowerCase(); $('gdblock').value = blk === 'h3' || blk === 'h4' ? blk : 'p';
}
function gdPagesPaint() {
  let bar = $('gdpages');
  if (!bar) { bar = document.createElement('div'); bar.className = 'gdpages'; bar.id = 'gdpages'; $('gdtitle').after(bar);
    bar.addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (!b || b.dataset.p === GD.page) return; gdKeepDraft(); GD.page = b.dataset.p; grSave('fcg-readme-page', GD.page); gdOpen(); }); }
  bar.innerHTML = Object.entries(GD_PAGES).map(([k, p]) => '<button type="button" data-p="' + k + '"' + (k === GD.page ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + esc(p.name) + '</button>').join('');
}
function gdOpen() {
  gdPagesPaint();
  const saved = gdSaved(), d = gdDraft();
  GD.base = saved;
  const useDraft = d && d.html !== saved;
  $('gdbody').innerHTML = gdToEdit(useDraft ? d.html : saved);
  GD.dirty = !!useDraft;
  gdSay(useDraft ? 'Unsaved changes from ' + fhrDate(d.t) + ' (kept in this browser) - Save to keep them' : ovr(gdP().key) ? 'Saved' : 'The original README', useDraft ? 'warn' : '');
  $('gdrestore').hidden = !ovr(gdP().key); $('gdrestore').classList.remove('arm'); $('gdrestore').textContent = 'Restore the original';
  const sz = grLS('fcg-readme-size', null), box = $('gdbox');
  if (sz && sz.w && sz.h) { box.style.width = Math.min(sz.w, innerWidth - 24) + 'px'; box.style.height = Math.min(sz.h, innerHeight - 24) + 'px'; }
  $('gdov').classList.add('open');
  try { document.execCommand('styleWithCSS', false, false); } catch (e) {}
  setTimeout(() => $('gdbody').focus(), 0);
}
function gdClose() { gdKeepDraft(); $('gdov').classList.remove('open'); }
function gdKeepDraft() {
  clearTimeout(GD.tm);
  if (!GD.dirty) return;
  grSave(gdP().draft, {html: gdFromEdit($('gdbody').innerHTML), t: Date.now()});
}
async function gdSave() {
  const html = gdFromEdit($('gdbody').innerHTML);
  if (await sendEdit(gdP().key, html, gdSay)) {
    GD.dirty = false; GD.base = html; try { localStorage.removeItem(gdP().draft); } catch (e) {}
    gdSay('Saved - it shows on every device in a minute or two', 'ok'); $('gdrestore').hidden = false;
  }
}
function gdCmd(c) {
  const box = $('gdbody'); box.focus();
  if (c === 'bigger' || c === 'smaller') {
    const n = Math.min(7, Math.max(1, gdSizeNow() + (c === 'bigger' ? 1 : -1)));
    document.execCommand('fontSize', false, String(n));
  } else document.execCommand(c, false, null);
  gdChanged(); gdPaintTools();
}
function gdSizeNow() {                                    // the selection's text size, 1-7 (3 = normal): from the <font size> it sits in or holds
  const sel = document.getSelection(); if (!sel || !sel.rangeCount) return 3;
  const r = sel.getRangeAt(0), el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
  const up = el && el.closest('#gdbody font[size]'); if (up) return +up.getAttribute('size') || 3;
  const inside = r.cloneContents().querySelector('font[size]'); return inside ? +inside.getAttribute('size') || 3 : 3;
}
function gdChanged() {
  GD.dirty = true; gdSay('Unsaved changes', 'warn');
  clearTimeout(GD.tm); GD.tm = setTimeout(gdKeepDraft, 800);
}
$('fcg-readme').addEventListener('click', gdOpen);
$('gdclose').addEventListener('click', gdClose);
$('gdsave').addEventListener('click', gdSave);
$('gdrestore').addEventListener('click', async () => {
  const b = $('gdrestore');
  if (!b.classList.contains('arm')) { b.classList.add('arm'); b.textContent = 'Click again: your edits go'; setTimeout(() => { if (b.isConnected) { b.classList.remove('arm'); b.textContent = 'Restore the original'; } }, 4000); return; }
  if (await sendEdit(gdP().key, null, gdSay)) { try { localStorage.removeItem(gdP().draft); } catch (e) {} GD.dirty = false; $('gdbody').innerHTML = gdToEdit(gdOrig()); b.hidden = true; gdSay('Restored the original', 'ok'); }
});
$('gdtools').addEventListener('mousedown', e => { if (e.target.closest('button[data-c]')) e.preventDefault(); });   // the selection stays in the text
$('gdtools').addEventListener('click', e => { const b = e.target.closest('button[data-c]'); if (b) gdCmd(b.dataset.c); });
$('gdblock').addEventListener('change', () => { $('gdbody').focus(); document.execCommand('formatBlock', false, $('gdblock').value); gdChanged(); gdPaintTools(); });
$('gdbody').addEventListener('input', gdChanged);
$('gdbody').addEventListener('keydown', e => {
  const mod = e.metaKey || e.ctrlKey; if (!mod) return;
  const k = e.key.toLowerCase(), code = e.code;
  let c = null;
  if (!e.shiftKey && !e.altKey && k === 'b') c = 'bold'; else if (!e.shiftKey && !e.altKey && k === 'i') c = 'italic'; else if (!e.shiftKey && !e.altKey && k === 'u') c = 'underline';
  else if (e.shiftKey && code === 'Period') c = 'bigger'; else if (e.shiftKey && code === 'Comma') c = 'smaller';
  else if (e.shiftKey && code === 'Digit8') c = 'insertUnorderedList'; else if (e.shiftKey && code === 'Digit7') c = 'insertOrderedList';
  else if (code === 'Backslash') c = 'removeFormat';
  else if (!e.shiftKey && k === 's') { e.preventDefault(); gdSave(); return; }
  if (c) { e.preventDefault(); gdCmd(c); }
});
document.addEventListener('selectionchange', () => { if ($('gdov').classList.contains('open')) gdPaintTools(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('gdov').classList.contains('open')) { e.stopPropagation(); gdClose(); } }, true);
$('gdbody').addEventListener('click', e => { const a = e.target.closest('a[href]'); if (a && (e.metaKey || e.ctrlKey)) window.open(a.href, '_blank', 'noopener'); });   // ⌘-click opens a link (a plain click edits it)
if (typeof ResizeObserver === 'function') new ResizeObserver(() => {   // the box's size, remembered
  const b = $('gdbox'); if (!$('gdov').classList.contains('open') || !b.style.width && !b.style.height && b.offsetWidth < 10) return;
  clearTimeout(GD.rz); GD.rz = setTimeout(() => grSave('fcg-readme-size', {w: b.offsetWidth, h: b.offsetHeight}), 300);
}).observe($('gdbox'));

/* ---- HOW THE MODEL DID (2026-12-10, g72; Brett: "a button, where i input a unit (month), and then input a numerical value for
   the number of months ... number of months the forecast plan was inside or above range ... cards inside or above"; "not in
   control pane ... above all of the listings"; "so I can change the chance"). Above graded Forecasting's listings: History's
   Forecasting Replay - each month the model picks its own cards, knowing only what was known that month - over the last N
   decision months, with Your plan as it is now (capital, % under, shipping, band, share, the chance bar, the minimums, copies,
   the gate, Buy first, Range covers, the hold; the Grading ticks), so changing a box shows at once how that plan would have
   fared. A month counts when its hold is over; a month's plan is "at or above" when it made at least its predicted low end, a
   slab when it made at least its own; the Chance of profit is checked against how many of the slabs bought made a profit.
   The month list opens to the slabs, as on History. The replay file is graded_hist.bin; the cells are History's (FHG.cells),
   so History and this box run the same plans. ---- */
const FCK = {open: grLS('fcg-check-open', !PHONE) !== false,   // closed at first on a phone (the replay file is large; g71's phone memory)
  n: Math.min(60, Math.max(3, +grLS('fcg-check-n', 30) || 30)), opened: new Set(), key: ''};
const fckOn = () => !$('p-fc').hidden && NAV.fc === 'graded' && NAV.gm === 'fc' && !!$('fcg-check');
function fckStats() {                                     // the last N months of FHG.cells, counted
  const doc = FHG.doc, M = doc.months.length, N = Math.min(FCK.n, M), S = fhgSettings(), from = M - N, o = {N, red: 0, none: 0, pend: 0, noprice: 0, months: [], first: 0, at: 0, above: 0,
    slabs: 0, sAt: 0, sAbove: 0, prof: 0, pSum: 0, pr: 0, ar: 0, pn: 0, an: 0, S};
  for (let mi = M - 1; mi >= from; mi--) {
    const c = FHG.cells[mi]; if (!c) continue;
    if (!c.n) { if (c.gated) o.red++; else o.none++; continue; }
    if (!c.done) { o.pend++; continue; }
    if (c.actual == null) { o.noprice++; continue; }
    o.months.push(mi); if (doc.first && doc.first[mi]) o.first++;
    if (c.atAbove) o.at++; if (c.above) o.above++;
    o.pr += c.out ? c.exp / c.out : 0; o.ar += c.roi || 0; o.pn += c.exp; o.an += c.actual;
    for (const p of c.picks) {
      const [, , std, , q, ch, , y, lo, hi] = p; if (y == null) continue;
      const real = fcgNet(std, y, S.disc, S.fee);
      o.slabs++; o.pSum += ch; if (real > 0) o.prof++;
      if (lo != null && real >= lo) o.sAt++; if (hi != null && real >= hi) o.sAbove++;
    }
  }
  return o;
}
function fcgCheckPaint() {
  const box = $('fcg-check'); if (!box) return;
  if (box.open !== FCK.open) box.open = FCK.open;
  const sum = $('fcg-check-sum'), body = $('fcg-check-body'), run = $('fcg-check-run'), nIn = $('fcg-check-n');
  if (nIn && document.activeElement !== nIn && +nIn.value !== FCK.n) nIn.value = String(FCK.n);
  if (!fckOn()) return;
  if (!FHG.doc) { if (!FHG.err) { sum.textContent = ' · loading the replay…'; fhgLoad(); } else { sum.textContent = ''; body.innerHTML = '<p class="dim">' + esc(FHG.err) + '</p>'; } return; }
  if (!FCK.open) { if (FHG.cells && !FHG.todo) { const o = fckStats(), k = o.months.length; sum.textContent = k ? ' · the last ' + o.N + ' months: ' + o.at + ' of ' + k + ' plans at or above their low end' : ''; } return; }
  fhgRun();
  if (FHG.todo || !FHG.cells || FHG.key !== fhgKey(fhgSettings())) { run.textContent = 'Running the plans… ' + (FHG.doc.months.length - (FHG.todo || 0)) + ' of ' + FHG.doc.months.length; return; }
  run.textContent = '';
  const o = fckStats(), k = o.months.length, S = o.S, c100 = Math.round((S.rng || 0.9) * 100), h = S.h;
  const key = fhgKey(S) + '|' + o.N + '|' + [...FCK.opened].join(',');
  sum.textContent = k ? ' · the last ' + o.N + ' months: ' + o.at + ' of ' + k + ' plans at or above their low end' : ' · the last ' + o.N + ' months: no plan with a result';
  if (FCK.key === key && body.firstChild) return;
  FCK.key = key;
  const box1 = (t, v, d, cls, hk) => '<div class="stat"><div class="k">' + t + (hk ? '<button class="help" data-h="' + hk + '">?</button>' : '') + '</div><div class="v' + (cls ? ' ' + cls : '') + '">' + v + '</div><div class="d">' + d + '</div></div>';
  const share = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
  const pAvg = o.slabs ? o.pSum / o.slabs : null, pReal = o.slabs ? o.prof / o.slabs : null;
  const tiles = '<div class="stats fc-stats fck-stats">' +
    box1('Plans at or above their low end', k ? o.at + ' of ' + k : '-', k ? share(o.at, k) + ' of the months with a result · ' + o.above + ' above the top (a win), ' + (k - o.at) + ' below' : 'no month with a result in this window', k ? (o.at / k >= (S.rng || 0.9) - 0.1 ? 'up' : 'down') : '') +
    box1('Slabs at or above their own low end', o.slabs ? o.sAt + ' of ' + o.slabs : '-', o.slabs ? share(o.sAt, o.slabs) + ' of the slabs that qualified (Range covers ' + c100 + '%: about ' + c100 + '% expected) · ' + o.sAbove + ' above the top' : '', o.slabs ? (o.sAt / o.slabs >= (S.rng || 0.9) - 0.1 ? 'up' : 'down') : '') +
    box1('Chance of profit, checked', pReal == null ? '-' : Math.round(pReal * 100) + '% made a profit', pAvg == null ? '' : 'the model said ' + Math.round(pAvg * 100) + '% on average for the slabs that qualified', pReal == null ? '' : pReal >= pAvg - 0.05 ? 'up' : 'down') +
    box1('Predicted → actual, average month', k ? fcgPct(o.pr / k) + ' → ' + fcgPct(o.ar / k) : '-', k ? 'ROI on the money spent · net ' + fcMoney(o.pn / k) + ' → ' + fcMoney(o.an / k) : '', k ? fhCls(o.ar) : '') + '</div>';
  const note = '<p class="dim fck-note">The last ' + o.N + ' months: ' + [k ? k + ' with a result' : '', o.red ? o.red + ' red (the gate kept the plan out)' : '', o.none ? o.none + ' with no slab that cleared your boxes' : '', o.pend ? o.pend + ' still holding (a ' + h + '-month hold is not up yet)' : '', o.noprice ? o.noprice + ' with no price when the hold was up' : ''].filter(Boolean).join(', ') + '. ' +
    (o.first ? o.first + ' of the months with a result used the whole period’s odds (marked *: too few outcomes were known yet that month - hindsight). ' : '') +
    'Your plan as it is now, ' + (fcgInputs().h === 0 ? 'with a 1-month hold (No hold has nothing to look back on)' : 'a ' + h + '-month hold') + ', ' + fcgOrderWord(S) + ', Range covers ' + c100 + '%, the Grading ticks; the other filter buttons do not reach the replay. Bought the month after each decision at that month’s price, sold the hold later at Card Ladder’s price. The same months as History › Forecasting Replay; read them as upper bounds (the market levels and the rules were chosen on these months).</p>';
  const doc = FHG.doc, rows = [];
  for (let mi = doc.months.length - 1; mi >= doc.months.length - o.N; mi--) {
    const c = FHG.cells[mi] || {}, r = [0]; r.mi = mi; r.m = doc.months[mi]; r.g = doc.lv[mi]; r.c = c;
    const open = FCK.opened.has(r.m) && c.n;
    rows.push('<tr class="fck-row' + (c.n ? ' fck-has' : '') + (open ? ' open' : '') + '" data-m="' + esc(r.m) + '">' + fhgRow(r) + '</tr>' + (open ? '<tr class="fhx"><td colspan="5"><div class="fhx-in">' + fhgDetail(r) + '</div></td></tr>' : ''));
  }
  body.innerHTML = tiles + note + '<div class="fck-wrap"><table class="fhd fck-t"><thead><tr class="grp"><th></th><th colspan="2" class="band">Predicted</th><th colspan="2" class="band">Actual</th></tr>' +
    '<tr><th>Month <span class="dim">(click one for its slabs)</span></th><th class="num">Net</th><th class="num">ROI</th><th class="num">Net</th><th class="num">ROI</th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
}
$('fcg-check').addEventListener('toggle', () => { const b = $('fcg-check'); if (b.open === FCK.open) return; FCK.open = b.open; grSave('fcg-check-open', FCK.open); fcgCheckPaint(); });
$('fcg-check-n').addEventListener('change', e => { const v = Math.round(+e.target.value); FCK.n = Math.min(60, Math.max(3, isNaN(v) ? 30 : v)); e.target.value = String(FCK.n); grSave('fcg-check-n', FCK.n); fcgCheckPaint(); });
$('fcg-check-body').addEventListener('click', e => {
  if (e.target.closest('button, a, input')) return;
  const tr = e.target.closest('tr.fck-has'); if (!tr) return;
  const m = tr.dataset.m; if (FCK.opened.has(m)) FCK.opened.delete(m); else FCK.opened.add(m);
  fcgCheckPaint();
});
$('fcg-check').querySelector('summary .help').addEventListener('click', e => { e.preventDefault(); });   // the ? opens its help; it does not fold the box
{ const fs = fcgSummary; fcgSummary = function () { const out = fs.apply(this, arguments); fcgCheckPaint(); return out; }; }
Object.assign(HELP, {
  fcg_check: {t: 'How the model did', md: 1, m: [
    '> How well your plan, as it is set now, would have done in the past: History’s replay over the last N months, scored against its own predicted ranges.',
    '## How it’s worked out',
    '1. **Each past month** (the decision month), the model picks its own cards knowing only what was known then: the market’s level that month and the odds of each kind of line from the outcomes already over (Forecasting Replay on History).',
    '2. **Your plan** runs on them as it is set now: the capital, % under, shipping, price band, share, the chance bar, the minimums, copies, the gate, **Buy first**, **Range covers**, the hold and the Grading ticks.',
    '3. **Bought** the month after at that month’s price, **sold** the hold later at Card Ladder’s price, after eBay’s fee and the shipping.',
    '4. **Scored** once the hold is over: the plan against its predicted low end, each slab against its own, and the Chance of profit against how many slabs did make a profit.',
    '## The four boxes',
    '| Box | What it says |',
    '|---|---|',
    '| Plans at or above their low end | months whose plan made at least the low end of its predicted range; above the top is a win |',
    '| Slabs at or above their own low end | the same for every slab those plans bought; with Range covers at 90% about 90% should be |',
    '| Chance of profit, checked | the share of those slabs that made a profit, against the chance the model gave them |',
    '| Predicted → actual | the average month’s predicted ROI and net against what came |',
    '## Keep in mind',
    '- A red month (with the gate on) has no plan, and the last months are still holding.',
    '- Months marked * used the whole period’s odds: too few outcomes were known yet - hindsight.',
    '- The market levels and the rules were chosen on these same months (one fall in 2022-23, one rise in 2024-26): read the results as upper bounds.',
    '- Only cards with Card Ladder history can be picked in a past month, so a card with a short record simply does not enter the early months.',
    '- Click a month for its slabs; a slab’s name opens its months one by one.'].join('\n'),
    now: () => { if (!FHG.doc || !FHG.cells || FHG.todo) return 'the replay is loading'; const o = fckStats(), k = o.months.length; return 'the last ' + o.N + ' months: ' + (k ? '<b>' + o.at + ' of ' + k + '</b> plans at or above their low end, ' + o.sAt + ' of ' + o.slabs + ' slabs' : 'no plan with a result'); }}
});

/* ---- THE EBAY SELLER CHECK ON THE WEBSITE (2026-12-10, Brett: "We can probably add it to the website as well ... wherever you think
   is best"). "Check a seller" beside the graded Forecast pages' README: type a show vendor's eBay username (and, if you like, the
   slab's price); the collector asks eBay (seller_check.py: GetUser and GetFeedback with your eBay sign-in, the seller's live
   listings) and judges the account against a big-time seller of graded Pokemon slabs - Trusted / Be careful / Not trusted, with a
   reason for each fact. The answer comes back on the scan topic in seconds; every check (the phone's too) is kept on the collector
   (scan.bin: the last 60) and listed here. ---- */
const SELW = {map: new Map(), wait: null};
const SELW_WORD = {green: 'Trusted seller', amber: 'Be careful', red: 'Not trusted', unknown: 'Could not check'};
const SELW_CLS = {green: 'up', amber: 'amber', red: 'down', unknown: 'dim', info: 'dim'};
function sellerWebPut(r) {
  if (!r || !r.u) return;
  const k = String(r.u).toLowerCase(), o = SELW.map.get(k), W = SELW.wait;
  const mine = W && String(W.u).toLowerCase() === k && (r.n === W.n || (r.t || 0) >= W.t0);
  if (o && (o.t || 0) > (r.t || 0) && !mine) return;
  SELW.map.set(k, r);
  if (mine) { SELW.wait = null; SELW.show = k; }
  if ($('bov').classList.contains('open') && $('selw-form')) sellerWebPaint();
}
function sellerWebHtml(r) {
  const f = r.f || {}, prof = 'https://www.ebay.com/usr/' + encodeURIComponent(f.name || r.u);
  return '<div class="selw-res selw-' + esc(r.v) + '"><div class="selw-head"><b class="' + SELW_CLS[r.v] + '">' + esc(SELW_WORD[r.v] || r.v) + '</b> <span>' + esc(f.name || r.u) + '</span>' +
    '<span class="dim"> · checked ' + esc(new Date(r.t).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})) + (r.cached ? ' (from the record)' : '') + (r.p ? ' · for a ' + fmtMoneyPlain(r.p) + ' slab' : '') + '</span></div>' +
    '<ul class="selw-why">' + (r.why || []).map(w => '<li class="selw-' + esc(w[0]) + '">' + esc(w[1]) + '</li>').join('') + '</ul>' + (r.err ? '<p class="dim">' + esc(r.err) + '</p>' : '') +
    '<p><b>Is it really their account?</b> Ask them to open the eBay app, signed in, and show you this profile - anyone can name a big seller. <a href="' + esc(prof) + '" target="_blank" rel="noopener">Open the profile on eBay</a></p>' +
    '<p class="dim">This checks the seller, not the slab: compare each slab with the grader’s photo of its cert, check the label and the case, and pay by credit card where you can (a fake can be disputed; cash and Zelle give nothing back).</p></div>';
}
function sellerWebPaint() {
  const res = $('selw-out'), list = $('selw-list'), btn = $('selw-go'); if (!res) return;
  const W = SELW.wait, cur = SELW.show ? SELW.map.get(SELW.show) : null;
  btn.disabled = !!W; btn.textContent = W ? 'Checking…' : 'Check';
  res.innerHTML = W ? '<p class="dim">Asking eBay through your collector… usually 15–40 seconds.</p>' : cur ? sellerWebHtml(cur) : '';
  const day = t => esc(new Date(t).toLocaleDateString('en-US', {month: 'short', day: 'numeric'}));
  const all = [...SELW.map.values()].map(r => [r.t || 0, '<button type="button" class="selw-row" data-u="' + esc(String(r.u).toLowerCase()) + '"><b class="' + SELW_CLS[r.v] + '">' + esc(SELW_WORD[r.v] || r.v) + '</b> ' + esc((r.f || {}).name || r.u) +
    '<span class="dim"> · eBay · ' + day(r.t) + ((r.f || {}).score != null ? ' · ' + Number(r.f.score).toLocaleString('en-US') + ' ratings' : '') + '</span></button>'])
    .concat([...TCGW.map.entries()].map(([k, r]) => { const v = tcgJudge(r).v; return [r.t || 0, '<button type="button" class="selw-row" data-tcg="' + esc(k) + '"><b class="' + SELW_CLS[v] + '">' + esc(SELW_WORD[v]) + '</b> ' + esc(r.s) +
      '<span class="dim"> · TCGplayer · ' + day(r.t) + ' · ' + Number(r.sales || 0).toLocaleString('en-US') + (r.sp ? '+' : '') + ' sales</span></button>']; }))
    .sort((a, b) => b[0] - a[0]);
  list.innerHTML = all.length ? '<h4>Checked lately <span class="dim">(here and on the phone)</span></h4><div class="selw-rows">' + all.map(x => x[1]).join('') + '</div>' : '';
  tcgWebPaint();
}
async function sellerWebAsk(force) {
  const u = String($('selw-u').value || '').trim().replace(/^@/, ''), p = Math.max(0, parseFloat($('selw-p').value) || 0);
  if (!/^[A-Za-z0-9._\-*@]{2,64}$/.test(u)) { $('selw-out').innerHTML = '<p class="warn">Type the eBay username: letters, numbers and . _ - * only, no spaces.</p>'; return; }
  if (!HKEY) { $('selw-out').innerHTML = '<p class="warn">This page has no key for the collector.</p>'; return; }
  const n = Math.random().toString(36).slice(2, 10);
  SELW.wait = {u, n, t0: Date.now(), until: Date.now() + 90000}; SELW.show = u.toLowerCase(); sellerWebPaint();
  try { await alSend({type: 'seller', t: nextT(), u, n, p: Math.round(p), src: 'web', force: force ? 1 : 0}); }
  catch (e) { SELW.wait = null; sellerWebPaint(); $('selw-out').innerHTML = '<p class="warn">Could not reach the collector’s channel (' + esc(e.message) + ').</p>'; return; }
  const step = async () => {
    if (!SELW.wait || SELW.wait.n !== n) return;
    if (Date.now() > SELW.wait.until) { SELW.wait = null; sellerWebPaint(); $('selw-out').innerHTML = '<p class="warn">No answer from the collector yet - it may be busy; try again in a minute.</p>'; return; }
    try { await scanPoll(); } catch (e) { /* the next try */ }
    if (SELW.wait && SELW.wait.n === n) setTimeout(step, 3000);
  };
  setTimeout(step, 2500);
}
/* ---- THE TCGPLAYER STORE CHECK (2026-12-19, Brett: "in some cases, vendors may be using TCG Player instead of eBay ... set up
   something in the same exact way"; a clickable demo first, then "i like it! please integrate"). TCGplayer gives no way in (no
   new API access; its terms say not to crawl, scrape or spider its sites), so nothing asks TCGplayer anything: you open the
   store's page (type the name, Enter: it opens - tcgLink), type in the line under its name and tick its badges, and tcgJudge says Trusted / Be careful / Not trusted on
   the spot. The check goes to the collector ({type: 'tcgseller'} -> scan.bin "tcg") so the phone lists it too, and the
   phone's come here the same way. ---- */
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
const TCGW = {map: new Map(), show: null, note: ''};
function tcgWebPut(r, mine) {
  if (!r || !r.s) return;
  const k = tcgKey(r.s), o = TCGW.map.get(k);
  if (o && (o.t || 0) >= (r.t || 0) && !mine) return;
  TCGW.map.set(k, r);
  if (mine) TCGW.show = k;
  if ($('bov').classList.contains('open') && $('selw-form')) sellerWebPaint();
}
function tcgWebHtml(r) {
  const j = tcgJudge(r), open = r.u || tcgLink(r.s);
  return '<div class="selw-res selw-' + j.v + '"><div class="selw-head"><b class="' + SELW_CLS[j.v] + '">' + esc(SELW_WORD[j.v]) + '</b> <span>' + esc(r.s) + '</span>' +
    '<span class="dim"> · TCGplayer · checked ' + esc(new Date(r.t).toLocaleString('en-US', {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})) + (r.src === 'ph' ? ' on the phone' : '') + '</span></div>' +
    '<ul class="selw-why">' + j.why.map(w => '<li class="selw-' + esc(w[0]) + '">' + esc(w[1]) + '</li>').join('') + '</ul>' +
    '<p><b>Is it really their store?</b> Ask them to open TCGplayer’s Seller Portal, signed in, and show you this store - anyone can name a big store. <a href="' + esc(open) + '" target="_blank" rel="noopener">Open the store on TCGplayer</a></p>' +
    '<p class="dim">Judged from what was typed in - TCGplayer is not asked. This checks the seller, not the slab: compare each slab with the grader’s photo of its cert, check the label and the case, and pay by credit card where you can.</p></div>';
}
function tcgWebPaint() {
  const out = $('selt-out'); if (!out) return;
  const cur = TCGW.show ? TCGW.map.get(TCGW.show) : null;
  out.innerHTML = (TCGW.note ? '<p class="warn">' + esc(TCGW.note) + '</p>' : '') + (cur ? tcgWebHtml(cur) : '');
  const lab = $('selt-label').value, a = $('selt-open'), n = tcgName($('selt-s').value);
  $('selt-pct').disabled = lab !== 'none';
  a.href = tcgLink($('selt-s').value); a.hidden = !n.s;
  const g = $('selt-search'); g.href = tcgSearch($('selt-s').value); g.hidden = !n.s || !!n.u;
}
async function tcgWebCheck() {
  const n = tcgName($('selt-s').value), f = tcgFacts({pct: $('selt-pct').value, sales: $('selt-sales').value, yrs: $('selt-yrs').value, gold: $('selt-gold').checked, hobby: $('selt-hobby').checked, label: $('selt-label').value});
  TCGW.note = !n.s ? 'Type the store’s name on TCGplayer (or paste the store’s link).' : f.err || '';
  if (TCGW.note) { tcgWebPaint(); return; }
  const r = Object.assign({s: n.s, t: Date.now(), src: 'web'}, f, n.u ? {u: n.u} : {});
  tcgWebPut(r, true);
  if (!HKEY) { TCGW.note = 'Shown here only: this page has no key for the collector, so the phone will not list it.'; sellerWebPaint(); return; }
  try { await alSend({type: 'tcgseller', t: nextT(), s: r.s, at: r.t, pct: r.pct, sales: r.sales, sp: r.sp, yrs: r.yrs, gold: r.gold, hobby: r.hobby, label: r.label, u: r.u || '', src: 'web'}); }
  catch (e) { TCGW.note = 'Shown here only: could not reach the collector (' + e.message + '), so the phone will not list it. Get verdict again to retry.'; sellerWebPaint(); }
}
function sellerWebKind(k) {
  SELW.kind = k === 'tcg' ? 'tcg' : 'ebay';
  try { localStorage.setItem('selw-kind', SELW.kind); } catch (e) { /* private window */ }
  if (!$('selw-form')) return;
  document.querySelectorAll('#selw-kind .fvchip').forEach(b => b.classList.toggle('on', b.dataset.k === SELW.kind));
  $('selw-ebay').hidden = SELW.kind !== 'ebay'; $('selw-tcg').hidden = SELW.kind !== 'tcg';
}
function sellerWebOpen() {
  $('btitle').textContent = 'Check a seller';
  $('bsub').innerHTML = 'For a vendor at a show. A dealer selling graded slabs for $1,000+ is almost always a big online seller too. <b>eBay:</b> type their username and the collector asks eBay - ratings, % positive, years, recent seller feedback, live Pokemon listings. <b>TCGplayer:</b> it cannot be asked by a program, so open their store, type in what its page shows, and this page judges it.';
  $('bbody').innerHTML = '<div class="selw" id="selw-form"><div class="selw-kind" id="selw-kind"><button type="button" class="fvchip" data-k="ebay">eBay</button><button type="button" class="fvchip" data-k="tcg">TCGplayer</button><button class="help" data-h="g_seller">?</button></div>' +
    '<div id="selw-ebay"><div class="selw-in"><input type="text" id="selw-u" placeholder="Their eBay username" autocomplete="off" spellcheck="false"><span class="dim">slab price $</span><input type="number" id="selw-p" min="0" step="50" placeholder="optional"><button type="button" class="actbtn" id="selw-go">Check</button><button type="button" class="linkbtn" id="selw-again" title="Ask eBay again even if it was checked in the last 6 hours">Check again now</button></div>' +
    '<div id="selw-out"></div></div>' +
    '<div id="selw-tcg" hidden><div class="selw-in"><input type="text" id="selt-s" placeholder="Their store name on TCGplayer, or the store’s link" autocomplete="off" spellcheck="false"><a id="selt-open" class="actbtn" target="_blank" rel="noopener" hidden>Open the store</a><a id="selt-search" class="dim" target="_blank" rel="noopener" hidden>or search the web</a></div>' +
    '<p class="dim selt-how">Type the name and press Enter (or Open the store): the store’s TCGplayer page opens in a new tab - check that the name at the top is theirs. Then type in the line under its name - it reads like “100% positive rating | 50000+ sales | 10 years on TCGplayer” - and tick the badges beside the name.</p>' +
    '<div class="selw-in selt-f"><label>Positive % <input type="text" id="selt-pct" inputmode="decimal" placeholder="100" autocomplete="off"></label><label>Sales <input type="text" id="selt-sales" placeholder="50000+" autocomplete="off"></label><label>Years <input type="text" id="selt-yrs" inputmode="decimal" placeholder="10" autocomplete="off"></label>' +
    '<label>Where the rating is <select id="selt-label"><option value="none">a rating</option><option value="new">Newly Launched</option><option value="stale">No recent ratings</option></select></label></div>' +
    '<div class="selw-in selt-f"><label><input type="checkbox" id="selt-gold"> Gold Star Seller <span class="dim">(the orange star)</span></label><label><input type="checkbox" id="selt-hobby"> Certified Hobby Shop <span class="dim">(the storefront)</span></label><button type="button" class="actbtn" id="selt-go">Get verdict</button></div>' +
    '<div id="selt-out"></div></div>' +
    '<div id="selw-list"></div></div>';
  $('bov').classList.add('open');
  TCGW.note = '';
  let k = SELW.kind; if (!k) { try { k = localStorage.getItem('selw-kind'); } catch (e) { k = null; } }
  sellerWebKind(k);
  sellerWebPaint();
  $('selw-kind').addEventListener('click', e => { const b = e.target.closest('.fvchip'); if (b) { sellerWebKind(b.dataset.k); $(SELW.kind === 'tcg' ? 'selt-s' : 'selw-u').focus(); } });
  $('selw-go').addEventListener('click', () => sellerWebAsk(false));
  $('selw-again').addEventListener('click', () => sellerWebAsk(true));
  $('selw-u').addEventListener('keydown', e => { if (e.key === 'Enter') sellerWebAsk(false); });
  $('selt-go').addEventListener('click', tcgWebCheck);
  $('selw-tcg').addEventListener('input', () => { TCGW.note = ''; tcgWebPaint(); });
  $('selw-tcg').addEventListener('keydown', e => {          // Enter in the name box opens the store; in a figure's box it gets the verdict
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type !== 'text') return;
    if (e.target.id === 'selt-s') { e.preventDefault(); if (!$('selt-open').hidden) $('selt-open').click(); else { TCGW.note = 'Type the store’s name on TCGplayer (or paste the store’s link).'; tcgWebPaint(); } }
    else tcgWebCheck();
  });
  $('selw-list').addEventListener('click', e => {
    const b = e.target.closest('.selw-row'); if (!b) return;
    if (b.dataset.tcg != null) {
      const r = TCGW.map.get(b.dataset.tcg); if (!r) return;
      TCGW.show = b.dataset.tcg; TCGW.note = ''; sellerWebKind('tcg');
      $('selt-s').value = r.u || r.s; $('selt-pct').value = r.pct == null ? '' : r.pct; $('selt-sales').value = r.sales + (r.sp ? '+' : ''); $('selt-yrs').value = r.yrs == null ? '' : r.yrs;
      $('selt-gold').checked = !!r.gold; $('selt-hobby').checked = !!r.hobby; $('selt-label').value = r.label || 'none';
    } else { SELW.show = b.dataset.u; const r = SELW.map.get(b.dataset.u); if (r) $('selw-u').value = (r.f || {}).name || r.u; sellerWebKind('ebay'); }
    sellerWebPaint();
  });
  $(SELW.kind === 'tcg' ? 'selt-s' : 'selw-u').focus();
  scanFileLoad(true).then(() => { if ($('selw-form')) sellerWebPaint(); }).catch(() => {});
}
$('fcg-seller').addEventListener('click', sellerWebOpen);
Object.assign(HELP, {
  g_seller: {t: 'Check a seller', md: 1, m: [
    '> Is the vendor in front of you a real, established eBay seller of graded cards? A dealer selling $1,000+ slabs in person almost always sells on eBay too - a missing or thin account at that level is itself a warning.',
    '## What is asked',
    '- **eBay’s record of the account** (its official API, with your eBay sign-in on the collector): ratings, % positive, member since, good standing, a recent change of username, Top Rated, an eBay Store.',
    '- **Its feedback as a seller:** the newest 200 - how many in the last 12 months, negatives, and (where eBay names the item) how many were Pokemon and graded slabs.',
    '- **Its live listings:** Pokemon card singles listed now, and how many are graded slabs.',
    '## How it is judged (a big-time seller, not an average person)',
    '| Fact | Not trusted | Be careful | Fine |',
    '|---|---|---|---|',
    '| Ratings | under 100 | 100 - 499 (under 1,000 for a $2,000+ slab) | 500+ (1,000+ for a $2,000+ slab) |',
    '| % positive | under 98% | 98 - 99.4% | 99.5%+ |',
    '| Account age | under 1 year | 1 - 3 years | 3+ years |',
    '| Username changed | in the last 90 days | in the last year | - |',
    '| Seller feedback, 12 months | none | under 50 | 50+ |',
    '| Pokemon on eBay | - | none listed and none among recent sales | listed or sold |',
    'Also: not in good standing / suspended / brand new = Not trusted; private feedback, 3+ negatives in 30 days, or over 2% negatives this year = Be careful. Any Not trusted fact makes the verdict Not trusted; else any Be careful makes it Be careful; else Trusted seller.',
    '## Keep in mind',
    '- **It checks an account, not a person.** Anyone can say a big seller’s name: ask them to open the eBay app, signed in, and show you the profile.',
    '- **It checks the seller, not the slab.** An honest dealer can have bought a fake. Compare the slab with the grader’s photo of its cert (PSA and CGC show one for newer certs), look at the label’s hologram and the case’s edges, and pay by credit card where you can.',
    '- The figures are judgement, not measured on fraud cases. eBay’s own bar for Top Rated is 100 sales a year and few defects.',
    '- A name checked in the last 6 hours is answered from the record (Check again now asks eBay again); at most 30 checks an hour. The phone app has the same check on each table.',
    '## A vendor on TCGplayer instead',
    '> TCGplayer cannot be asked by a program: it grants no new API access, and its terms say not to crawl, scrape or spider its sites. So you look, and the page judges.',
    '1. Type the store’s name and press Enter (on the phone: tap Check). The store’s TCGplayer page opens - check that the name at the top is theirs. TCGplayer has no address by name alone, so this goes through a web search that jumps to its first result among TCGplayer’s store pages; if you land on a search page instead, the web does not know that name: try another spelling, use “search the web”, or paste the store’s link into the box. Best of all, the vendor shows the store on their own phone, signed in.',
    '2. Type in the line under the store’s name - it reads like “100% positive rating | 50000+ sales | 10 years on TCGplayer”. If it says Newly Launched or No recent ratings where the rating would be, pick that.',
    '3. Tick the Gold Star Seller badge (the orange star) and the Certified Hobby Shop badge (the storefront) if the store has them.',
    '| Fact | Not trusted | Be careful | Fine |',
    '|---|---|---|---|',
    '| Positive rating | under 98%, Newly Launched, No recent ratings | 98 - 99.4% | 99.5%+ |',
    '| Sales | under 100 | 100 - 999 | 1,000+ |',
    '| Years on TCGplayer | under 1 | 1 - 2, or not typed in | 3+ |',
    '| Badges | - | neither | Gold Star or Certified Hobby Shop |',
    '- **Gold Star Seller** = at least 99.5% positive and 100 orders in the last 90 days (TCGplayer checks it daily). **Certified Hobby Shop** = TCGplayer verified a licensed seller with a physical store. TCGplayer Direct and WPN do not change the verdict.',
    '- **The rating runs high:** it covers the last 12 months, and an order nobody rates counts as 5 stars after five days - 99% here is weaker than 99% on eBay.',
    '- **It is as good as what was typed.** Nothing is read from TCGplayer; the check, with its facts, is kept on the collector so the phone and this page list the same stores.',
    '- TCGplayer is mostly raw cards (graded ones go through its Listings with Photos): a strong store shows an established card business, and says less about slabs than eBay slab sales do.'].join('\n')}
});
