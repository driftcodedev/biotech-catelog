/* ---------------- The PriceCharting tab's graded view (2026-10-28, Brett) ----------------
   "On the price charting tab ... an option to toggle to only show graded cards, and one that only shows raw cards ...
   I must select one or the other ... If I deselect both, then price chart populates the list to include both";
   "a grading button ... the toggles allow me to select the grade and grader, e.g. psa 10 or cgc 9 ... turn on all
   toggles and turn off all toggles"; the graded columns (PSA / CGC ID, CL set name / number / card name / rarity /
   release / graded, CL sales, PC to CL %, Review, Flag ...), PC's columns renamed (PC Set, PC Graded, $eBay Anchor,
   eBay to PC Difference, PSA Trend); every view keeps its own columns, filters and order (store pcg / pca), and
   everything chosen survives a refresh. Data: graded.bin (graded_site.py, built each morning from the private
   card-data repo), the trend lines gtrend/s<n>.bin. Only Card Ladder's PSA and CGC grades. Lives in its own file
   (stitched after help.js) so app.js stays as it was. */
const GR = {doc: null, rows: [], allRows: null, err: null, loading: null, trend: new Map(), cur: null};
const GR_GK_DEFAULT = ['psa|g10', 'psa|g9', 'psa|g8_5', 'psa|g8', 'psa|g7', 'psa|g6', 'psa|g5', 'psa|g4', 'psa|g3', 'psa|g2', 'psa|g1_5', 'psa|g1',
  'cgc|g10perfect', 'cgc|g10pristine', 'cgc|g10', 'cgc|g9_5', 'cgc|g9', 'cgc|g8_5', 'cgc|g8', 'cgc|g7_5', 'cgc|g7', 'cgc|g6_5', 'cgc|g6', 'cgc|g5_5', 'cgc|g5',
  'cgc|g4_5', 'cgc|g4', 'cgc|g3_5', 'cgc|g3', 'cgc|g2_5', 'cgc|g2', 'cgc|g1_5', 'cgc|g1'];
const grGK = () => (GR.doc && GR.doc.gk) || GR_GK_DEFAULT;
const grLabel = gk => { const [g, x] = String(gk).split('|'); const v = x.replace(/^g/, '').replace('_', '.').replace('perfect', ' Perfect').replace('pristine', ' Pristine'); return g.toUpperCase() + ' ' + v; };
const GR_SEL_DEFAULT = ['psa|g10', 'psa|g9', 'cgc|g10', 'cgc|g10pristine'];
const grLS = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const grSave = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
let PCMODE = grLS('pc-mode', 'raw');                       // 'raw' | 'graded' | 'all' (neither button on)
const GMARKS = grLS('gmarks', {});                         // 'cid|gk' -> {v: 1 same | 0 not | null, reason, note, t}: answers echoed here until the data carries them
// the word buttons' state (see grOpenTerms below): which words are off, any/all inside a button, the side, across buttons
const GT_CATS = ['Rarity', 'Finish', 'Special', 'Series', 'Era', 'Unidentified'];
/* The filter buttons' state, one set per view (2026-11-04, Brett: the Forecast tab's Graded Forecasting gets "its own
   filters buttons, and it should not effect pc tab"): GF.pc is the PriceCharting tab's (under the keys it always had),
   GF.fc the forecast's (the same keys behind "fcg-", made in graded_fc.js). Each set: gsel the Grading ticks, gts the
   word buttons (which words are off, any/all inside a button, the side, across buttons), flag the Flags button (only
   the flagged rows), unsure the Unsure button, authread the Auth read button (2026-11-02), clread / clmatch the CL read
   and CL To PC Match buttons (2026-11-03: both / one side / the other), order the buttons' order; ids the markup it
   paints into; apply redraws the tables it filters. */
function grFilters(p, ids, apply, gsel) {
  return {p, ids, apply, gsel: new Set(grLS(p + 'pcg-grades', gsel || GR_SEL_DEFAULT)),
    gts: Object.assign({off: {}, within: {}, side: {}, across: 'all'}, grLS(p + 'gterms', {})),
    flag: grLS(p + 'gflagonly', false), unsure: grLS(p + 'gunsureonly', false), authread: grLS(p + 'gauthread', false),
    clread: grLS(p + 'gclread', 'both'), clmatch: grLS(p + 'gclmatch', 'both'), order: grLS(p + 'gm-order', null)};
}
const GF = {pc: grFilters('', {host: 'gmode', terms: 'gm-terms', grades: 'gm-grades', gn: 'gm-gn', title: 'PriceCharting tab'},
  () => { if (tables.pcg) tables.pcg.apply(); if (tables.pca && PCMODE === 'all') tables.pca.apply(); })};
// words Brett sorted here (the Sort control), echoed until the data carries them (doc.dect: the newest decision filed)
const GTDEC = grLS('gtdec', {});
const gtdSave = () => grSave('gtdec', GTDEC);
const GT_SORT_CATS = ['Rarity', 'Finish', 'Special', 'Series', 'Era', 'Meaningless', 'Unidentified'];
const gdash = '<td class="ctr"><span class="dim">-</span></td>';
const GR_CL_IMG = s => !s || typeof s !== 'string' ? '' : s.startsWith('fb:') ? 'https://firebasestorage.googleapis.com/v0/b/cardladder-71d53.appspot.com/o/' + s.slice(3) + '?alt=media'
  : s.startsWith('eb:') ? 'https://i.ebayimg.com/images/g/' + s.slice(3) + '/s-l1600.jpg' : s.startsWith('u:') ? s.slice(2) : '';
const grClUrl = pid => pid ? 'https://app.cardladder.com/profiles/' + encodeURIComponent(pid) : '';

/* ---- the rows ----
   graded row: 0 card id, 1-4 PC card / set / number / release, 5 Sales/yr, 6 PC Graded $, 7 Δ7d, 8 Δ30d, 9 range 90d,
   10 / 11 volume drift (none for a grade), 12 volatility, 13 slope, 14 / 15 PC rarity / finish, 16 PC sales last month
   (this grade), 17 that month, 18-23 the eBay columns (none for graded copies yet), 24 grade order, 25 grade label,
   26 grader, 27 ID text, 28 ID link, 29 CL card name, 30 CL set, 31 CL link, 32 CL number, 33 CL rarity/finish,
   34 CL release, 35 CL Graded $, 36 PC to CL %, 37 CL sales last month, 38 graded this past month, 39 number graded
   last month, 40 graded : PC sales ratio, 41 your answer, 42 flag reason, 43 PC price source, 44 PC pop, 45 CL pop,
   46 CL last sold, 47 CL average last month, 48 raw row?, 49 profile id, 50 grade key, 51 PC Illustrator, 52 CL
   Illustrator, 53 Series, 54 Era (Card Ladder's - grSerFrom below), 55 PC number (TCGplayer's), 56-66 Auth Name / Set / Set/Card No. / Rarity/Finish /
   Release / Language / Grade / Label / Pop / Pop Higher / Illustrator, 67 PC price today, 68 CL value today, 69 last
   month's PC price [average, sales, source], 70 the slab's Auth record, 71-74 PC / CL Grade and where each came from,
   75 CL Status (read / pending / no match), 76 PC sales (last mo) is an estimate (~), 77 Auth Estimate (PSA's estimate on
   its cert page), 78 the order key, 79-82 Card Ladder's standard price / its window / sales a year / confidence, 83 CL
   Cert (the cert read off Card Ladder's picture of this grade, or a word), 84 its cert page, 85-95 CL Cert Name / Set /
   Set/Card No. / Rarity/Finish / Release / Language / Grade / Label / Pop / Pop Higher / Estimate (the CL Cert slab's
   cert page as Brett's reader read it - cards[id].clx[gk], 2026-11-17), 96 PC/CL Cert Match (r.clx = that clx entry).
   2026-11-10 (Brett: "all of the auth columns are derived from auth cert ... label all of those columns, to say PC Cert ...
   because all of these columns are derived from PC certs. then we add a copy of each column, but have it start with CL
   Cert ... the cl cert number can be found in the images"; "just prepare the columns for now and and only fill out the
   column for cl cert. we can remove the illustrator column"): the Auth columns are the PC Cert columns (the slab read
   off PriceCharting's photo - the same cert, the same lookups), Auth Illustrator (66, always none) is gone, and the CL
   Cert columns are new: CL Cert = the cert number on the picture Review shows on the Card Ladder side (cl_certs.js reads
   each picture once, every two hours - graded_site.py cards[id].clc[gk] = [status, cert]); the eleven beside it wait for
   the lookups.
   2026-11-02 (Brett: "whenever I manually open a CGC page or a PSA page ... the columns are automatically filled out"):
   a cert page Brett opened himself (his Cert Reader extension -> card-data certs/results.csv) is the first source of the
   Auth cells (slab source "pg"), before PSA's API and Card Hedge; with it Auth Pop (64) / Auth Pop Higher (65) are shown
   again and Auth Estimate (77) is new.
   2026-10-30 (Brett: "fill out the rest of the website to get all of the PC graded data ... the CL rows will be blank
   until we get the data"): every PriceCharting card with a PSA / CGC price or sale has rows, in the Card Ladder run's
   order; a card Card Ladder has not been read for yet says "pending" in the CL columns (not "none", which means Card
   Ladder has been read and has nothing), and has no Review (nothing to compare it with yet).
   2026-10-29 (Brett: "the cgc and psa should be one column but of course, the rows will be specific to either psa or
   cgc ... "Auth Set" or "Auth Name""): the Auth columns are what the grader says - PSA's own cert record (PSA's Public
   API) on a PSA row, else the description Card Hedge relays from GemRate; a CGC row from Card Hedge. 6 and 35 are LAST
   MONTH's price (Brett: "i thought those were suppose to be grade for last month"), both averages.
   2026-10-28 (Brett: "pc data has to come from pc or tcg link that embeds pc. cl has to come from cl. if something is
   not there, then it should none"): 3/14/15 and 32/33 are the PC / CL sides as graded_site.py read them (graded_terms.py),
   nothing filled in from the other side or the open dataset. */
const grRF = (rar, fin, sp) => (rar || 'none') + RF_SEP + (fin || 'none') + (sp ? RF_SEP + sp : '');   // "Holo Rare · Holo · 1st Edition"
function grBuildRows() {
  const d = GR.doc; if (!d) return [];
  const out = [];
  for (const x of d.rows) { const r = grBuildRow(d, x); if (r) out.push(r); }
  return out;
}
/* A card answered Not the same card (2026-11-03, Brett: "we still list it, but one side ... will have the rows say no
   match"): its rows stay in the table with the PriceCharting side as it is and the Card Ladder side empty - CL Status
   "no match", the CL cells "no match" - instead of being hidden; Same card (or withdrawing the answer) brings Card
   Ladder's page back. The card's Review still shows that page, so the answer can be changed. */
function grBuildRow(d, x) {
    const cid = x[0], base = idRow.get(cid), c = d.cards[String(cid)] || {}, ns = grMatchV(cid) === 0, cl = ns ? [] : c.cl || [];
    if (!base) return null;
    const gk = d.gk[x[1]], grader = gk.split('|')[0].toUpperCase();
    const m = GMARKS[cid + '|' + gk];
    // the cert number of a real slab of THIS grade (read off a PriceCharting sold-listing photo), linked to its cert page;
    // none read for the grade -> no ID (2026-10-28, Brett: "cgc id doesnt match the card")
    const cert = (c.certs || {})[gk] || '';
    // no slab of this grade read yet: a PSA row links PSA's page for the card itself (its spec - needs Brett's PSA
    // sign-in), a CGC row says none (2026-10-28, Brett: "the hyperlinks to take me to the PSA or CGC page")
    const spec = !cert && grader === 'PSA' && c.spec ? String(c.spec) : '';
    const idText = cert ? grader + ' ' + cert : spec ? 'PSA spec ' + spec : '';
    const idUrl = cert ? (grader === 'PSA' ? 'https://www.psacard.com/cert/' + cert + '/psa' : 'https://www.cgccards.com/certlookup/' + cert + '/')
      : spec ? 'https://www.psacard.com/spec/psa/' + spec : '';
    const pcp = (x[18] || [])[0] != null ? x[18][0] : null, clv = ns ? null : x[9];   // last month: PriceCharting's average / chart value, Card Ladder's average
    const g = grader.toLowerCase(), A = (c.a || {})[g], S = x[19] || null;
    // each side's own grade (graded_site.pc_grade / cl_grade): prices are compared only where the two are the same grade
    const GD = ns ? [(x[20] || [])[0], (x[20] || [])[1]] : x[20] || [], same = grSameGrade(GD[0], GD[2]);
    const cls = ns ? 'nomatch' : c.cls || (c.read ? 'read' : 'pending'), pend = cls === 'pending';   // an older graded.bin: matched cards only
    const n1 = x[4] != null ? x[4] : x[21] != null ? x[21] : null, n1e = x[4] == null && x[21] != null;
    const aSt = A ? 'ok' : (c.aw || []).includes(g) ? 'not read' : 'none';       // card level: read / cert known, not looked up yet / no slab
    const sOk = S && S[0] === 'ok', sSt = sOk ? 'ok' : S ? (S[0] === 'nf' ? 'not found' : 'not read') : 'none';
    const r = [cid, base[1], base[2], base[3], base[4], base[5], pcp, x[11], x[12], x[13], null, null, x[14], x[15], grRF(c.pr, c.pf, c.ps), c.pf || null,
      n1, d.lastm, null, null, null, null, null, null, x[1], grLabel(gk), grader, idText, idUrl,
      cl[4] || null, cl[2] || null, ns ? '' : grClUrl(c.pid), ns ? null : c.cn || null, pend || ns ? null : grRF(c.cr, c.cf, c.cs), cl[1] || null, clv,
      pcp && clv && same ? Math.round((clv - pcp) / pcp * 1000) / 10 : null, ns ? null : x[8], null, null, null,
      grMatchV(cid) !== undefined ? grMatchV(cid) : m && m.v !== undefined ? m.v : x[16], m && m.reason !== undefined ? m.reason : x[17], x[3], x[5], ns ? null : x[10], ns ? null : x[7], ns ? null : x[9], false, c.pid || '', gk,
      c.pi ? c.pi : c.pi === '' ? 'none' : 'not read', 'none', ns || pend ? null : (c.ser || [])[1] || null, ns || pend ? null : (c.era || [])[1] || null, c.pn || null,
      A ? A.name || 'none' : aSt, A ? A.set || 'none' : aSt, A ? A.num || 'none' : aSt, A ? grRF(A.rar, A.fin, A.sp) : aSt, A ? A.year || 'none' : aSt, A ? A.lang || 'none' : aSt,
      sOk ? S[1] || 'none' : sSt, sOk ? (S[5] === 'psa' || (S[5] === 'pg' && g === 'psa') ? S[2] || 'none' : 'not given') : sSt, sOk && S[3] != null ? S[3] : null, sOk && S[4] != null ? S[4] : null,
      A ? 'none' : aSt === 'not read' ? 'not read' : 'none',
      x[2], ns ? null : x[6], x[18] || null, S,
      GD[0] || null, GD[2] || null, GD[1] || null, GD[3] || null,           // 71 PC Grade, 72 CL Grade, 73 / 74 where each came from
      GR_CLS_WORD[cls] || cls, n1e,                                         // 75 CL Status, 76 PC sales is an estimate
      sOk && S[9] != null ? S[9] : null,                                    // 77 Auth Estimate (PSA's cert page)
      ordOf(base) * 64 + 1 + x[1]];
    // the analysis columns from PriceCharting's own sales (2026-11-05): volume drift [last 30 days, the 30 before, as of]
    // for every grade; r.sx = [as of, n7, n7 before, n30, n30 before, n90] behind a grade's Δ7d / Δ30d / slope when it has
    // no daily price of its own (all but PSA 10 and a real CGC 10)
    const vd = ns ? null : x[22] || null;
    r.vd = vd; r.sx = ns ? null : x[23] === undefined ? null : x[23];   // 0: no sale in 90 days
    r.pk = ns || cls !== 'read' ? null : x[27] || null;   // the price check: [tier, signs, the window's sales] (graded_site.py x[27], cl_sales.py PRICE CHECKS)
    r.ak = ns || cls !== 'read' ? null : x[28] || null;   // the eBay copies at or under the price (graded_site.py ask_counts, 2026-12-19)
    if (vd) { r[11] = vd[0] - vd[1]; r[10] = vd[1] ? Math.round((vd[0] / vd[1] - 1) * 1000) / 10 : null; }
    if (ns) { r[7] = r[8] = r[9] = r[12] = r[13] = null; }
    // Card Ladder's figures (2026-11-05): 79 the standard price (the Hodges-Lehmann middle of the grade's sales in the 30 /
    // 60 / 90 days to the read, 3 sales), 80 [window days, sales in it, the read], 81 sales in the 12 months to the read
    // (CL Sales/yr - Sales/yr is Card Ladder's now), 82 Card Ladder's value confidence (1-5)
    const cs = ns || cls !== 'read' ? null : x[24] || null;
    r[79] = cs ? cs[0] : null; r[80] = cs ? cs.slice(1) : null; r[81] = ns || cls !== 'read' ? null : (x[25] != null ? x[25] : null); r[82] = ns ? null : x[26] != null ? x[26] : null;
    r[5] = r[81];
    // the CL Cert column (2026-11-10): the cert on Card Ladder's picture of this grade's slab, as cl_certs.js read it
    const cc = ns || cls !== 'read' ? null : (c.clc || {})[gk];
    const ccw = ns || cls === 'nomatch' ? 'no match' : pend ? 'pending' : !(c.imgs || {})[gk] ? 'none' : !cc || cc[0] === 'wait' ? 'not read'
      : cc[0] === 'ok' && cc[1] ? '' : cc[0] === 'many' ? 'two slabs' : cc[0] === 'err' ? 'picture gone' : 'unreadable';
    r[83] = ccw || grader + ' ' + cc[1];
    r[84] = ccw ? '' : grader === 'PSA' ? 'https://www.psacard.com/cert/' + encodeURIComponent(cc[1]) + '/psa' : 'https://www.cgccards.com/certlookup/' + encodeURIComponent(cc[1]) + '/';
    // 85-95 what the grader says of that slab - its cert page as Brett's reader read it (graded_site.py clx, from
    // clcerts.py once a day); 96 PC/CL Cert Match: the PC Cert's words against the CL Cert's (2026-11-17)
    const X = ccw ? null : (c.clx || {})[gk];
    r.clx = X || null;
    if (!X) for (let i = 85; i <= 96; i++) r[i] = ccw || 'not looked up';
    else {
      r[85] = X[0] || 'none'; r[86] = X[1] || 'none'; r[87] = X[2] || 'none'; r[88] = grRF(X[3], X[4], X[5]); r[89] = X[6] || 'none'; r[90] = X[7] || 'none';
      r[91] = X[8] || 'none'; r[92] = X[9] == null ? 'not given' : X[9] || 'none'; r[93] = X[10]; r[94] = X[11]; r[95] = X[12];
      const pg = X[16] ? X[16].toUpperCase() : '', A = X[16] ? (c.a || {})[X[16]] : null;
      const how = pg && pg !== grader ? ' (PC ' + pg + ' · CL ' + grader + ')' : A && A.src === 'ch' ? ' (GemRate text)' : '';
      r[96] = X[14] === 'match' ? 'match' + how : X[14] === 'mismatch' ? 'mismatch' + how + ': ' + (X[15] || []).join(', ')
        : X[14] === 'pc wait' ? 'PC Cert not read' : 'no PC Cert';
    }
    return r;
}
function grRebuildCard(cid) {                               // after a Review answer: the card's rows as they now read
  const d = GR.doc; if (!d) return;
  const by = new Map(d.rows.filter(x => x[0] === cid).map(x => [x[1], x]));
  GR.rows = GR.rows.map(r => r[0] === cid && by.has(r[24]) ? grBuildRow(d, by.get(r[24])) || r : r);
  GR.allRows = null;
}
const GR_CLS_WORD = {read: 'read', pending: 'pending', nomatch: 'no match'};
// where the Card Ladder run is with the card (graded_site.py cards[id].cls / .qr): the CL Status cell and the CL cells' word
function grClsTip(c, w, cid) {
  if (w === 'no match' && cid != null && grMatchV(cid) === 0) return 'You answered Not the same card: Card Ladder’s page (' + ((c && c.pid) || 'its page') + ') is not this card, so the Card Ladder side says no match. Review still shows that page - answer Same card there to bring it back.';
  // THE PAGE CHECK (2026-12-21, card-data card_words.py): the page found for this card shows another card's slabs
  if (w === 'no match' && c && c.wp) return 'The Card Ladder page that was found for this card (' + (c.wp[0] || 'its page') + ') is another card’s: the slabs pictured on it are ' + (c.wp[2] || 'another printing') + '. Its figures were that card’s, so the Card Ladder side says no match until this card’s own page is found (the nightly Card Ladder run looks it up with one of this card’s own slabs).';
  if (w === 'pending') return 'Card Ladder not read for this card yet: it is in the Card Ladder run’s list (up to 900 cards a night, 8 pm–7 am Eastern): first cards with more than 10 PSA / CGC sales last month, highest PriceCharting value first; then the rest that sold last month, most sales first; then those with no sales last month, highest PSA 10 value first. Its CL columns fill in after the night it is read.';
  if (w === 'no match') return 'The Card Ladder run looked and found no Card Ladder page for this card: no PSA / CGC cert in PriceCharting’s sold-listing photos, or no cert led to a page (other than one you answered Not the same card). Its CL columns say none.';
  return 'Card Ladder’s page for this card has been read' + (c && c.read ? ' (' + c.read + ')' : '') + '.';
}
// the two sides' grades are the same grade ('CGC 10 PRISTINE' = 'CGC 10 Pristine'); 'Grade 9 (any grader)' is not 'PSA 9'
function grSameGrade(a, b) { const n = v => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase(); return !!a && !!b && n(a) === n(b); }
const GR_PCG_FROM = {sales: 'the sales of this grade and grader PriceCharting recorded', chart: 'PriceCharting’s PSA 10 chart line',
  chart_mixed: 'PriceCharting’s chart line for this grade number, which blends every grader (PSA, CGC, BGS, SGC …): it has no price of this grader’s own',
  mixed: 'PriceCharting’s price for this grade number, which blends every grader: it has no price of this grader’s own',
  price: 'PriceCharting’s own price column for this grade and grader', formula: 'PriceCharting’s CGC 10 price here is a formula (0.40 x PSA 10), not sales',
  population: 'PriceCharting’s population report lists this grade (no price of it)'};
const GR_CLG_FROM = {page: 'the grade as Card Ladder lists it on the card’s page', sales: 'Card Ladder recorded sales of this grade'};
// the matcher's own doubt (ids/card_ids.csv status "review"), until Brett answers Review (2026-10-29: highlighted)
function grUnsure(r) { const c = ((GR.doc && GR.doc.cards) || {})[String(r[0])]; const a = grAns(r); return !!c && c.st === 'review' && a !== 1 && a !== 0; }
/* The answer for the whole card (2026-10-29, Brett: Charizard #4 Celebrations "ultra premium is not same card ... dont
   delete them ... they should not be shown"): Review's Same card / Not the same card is about the CARD, not one grade -
   sent as gmark g 'card', filed as gk "card" in ids/marks.csv. Not the same card: since 2026-11-03 the card's rows stay
   listed with no Card Ladder side ("no match", grBuildRow) instead of being hidden. The newer of this browser's answer
   and the filed one wins. */
function grMatchV(cid) {
  const c = ((GR.doc && GR.doc.cards) || {})[String(cid)] || {}, doc = c.ma;
  let loc = GMARKS[cid + '|card'];
  const page = x => String(x || '').replace(/^(matched|psa)-/, 'psa-');   // matched-<spec> and psa-<spec> are one page
  if (loc && loc.p && c.pid && page(loc.p) !== page(c.pid)) loc = null;    // given for another page (the card has a new match)
  const a = loc && (!doc || (loc.t || 0) >= (doc.t || 0)) ? loc : doc;
  return a ? (a.v === undefined ? undefined : a.v) : undefined;
}
/* The match check (graded_site.match_level): "wrong" = Card Ladder's price has sat far from PriceCharting's for most of
   the months both sides priced the card; Pristine / Perfect rows never carry it. A card answered Same card drops it. */
function grWrong(r) { const c = ((GR.doc && GR.doc.cards) || {})[String(r[0])]; return !!c && !!c.mc && c.mc.lv === 'wrong' && grAns(r) !== 1 && grAns(r) !== 0 && !/pristine|perfect/.test(r[50] || ''); }
// the row's own slab (Auth Cert) has been read - a cert page Brett opened (Cert Reader), PSA's record or Card Hedge (2026-11-02,
// Brett: "an auth read toggle ... to only see listings that have had their pages read")
function grAuthRead(r) { const S = r[70]; return !r[48] && !!S && S[0] === 'ok'; }
/* The CL read and CL To PC Match buttons (2026-11-03, Brett: "on to only show match, off to only show unmatches, and
   then neutral to show both"; "if the read button says 3k of 130k, then I will know 127k are still pending"): each
   click goes both -> one side -> the other side -> both. CL read: whether the Card Ladder run has looked at the card
   (read or no match) or not yet (pending). CL To PC Match, among the rows looked at: Card Ladder's page paired with the
   PriceCharting card (unsure and likely-wrong matches count until answered Not the same card) or no match (no page
   found, or answered Not the same card). Only the CL / PC pairing - the Auth columns play no part. */
const GCL_NEXT = {gclread: {both: 'read', read: 'pending', pending: 'both'}, gclmatch: {both: 'matched', matched: 'nomatch', nomatch: 'both'}};
const GCL_WORD = {both: 'both', read: 'read only', pending: 'pending only', matched: 'matched only', nomatch: 'no match only'};
function grClPass(r, F = GF.pc) {
  const w = r[75];
  if (F.clread === 'read' && w === 'pending') return false;
  if (F.clread === 'pending' && w !== 'pending') return false;
  if (F.clmatch === 'matched' && w !== 'read') return false;
  if (F.clmatch === 'nomatch' && w !== 'no match') return false;
  return true;
}
// a graded row passes a view's filter buttons (F: GF.pc or GF.fc)
function grPass(r, F = GF.pc) {
  return F.gsel.has(r[50]) && grTermPass(r[0], false, F) && (!F.flag || !!r[42]) && (!F.unsure || grUnsure(r) || grWrong(r)) && (!F.authread || grAuthRead(r)) && grClPass(r, F);
}
const grK = n => n < 1000 ? String(n) : (n / 1000).toFixed(n < 10000 ? 1 : 0).replace(/\.0$/, '') + 'k';   // 3,450 -> 3.5k
function grAns(r) { const a = grMatchV(r[0]); return a !== undefined ? a : r[41]; }   // the card's answer, else an older per-grade one
function grMcText(c) {
  const mc = (c && c.mc) || {}, fit = (GR.doc && GR.doc.mcfit) || {};
  if (!mc.n) return 'Price history: no month where both sides recorded sales of the same grade, so prices cannot check this match yet.';
  const x = mc.r >= 1 ? '×' + mc.r : '×' + mc.r + ' (Card Ladder lower)';
  return 'Price history: Card Ladder’s price ÷ PriceCharting’s, typical ' + x + ' over ' + mc.n + ' month' + (mc.n === 1 ? '' : 's') + ' (grade by grade, Pristine left out); ' + Math.round((mc.far || 0) * 100) + '% of them more than 1.5× apart. ' +
    ({wrong: 'That points to a different card.', agree: 'The prices agree.', mixed: 'Not clear either way.', thin: 'Too few months to judge from prices.'})[mc.lv || 'thin'] +
    ' (Flagged at ' + (fit.ratio || 2) + '× in ' + Math.round((fit.far || 0.8) * 100) + '% of 6+ months - ' + (fit.fitted ? 'fitted to your ' + fit.n + ' answers' : 'fixed until 20 of your answers can tune it') + '.)';
}
function grMatchTag(r) {                                    // the label in the PC Grade cell: red for the price check, amber for the matcher
  const c = ((GR.doc && GR.doc.cards) || {})[String(r[0])] || {}, w = grWrong(r), u = grUnsure(r);
  if (!w && !u) return '';
  const why = (u ? 'Unsure match: the automatic matcher was not sure Card Ladder’s card is the same card as PriceCharting’s (its status is “review”, which only means a person should check it - nothing was sent anywhere). ' : '') + grMcText(c) + ' Open Review and answer Same card / Not the same card.';
  return (w ? ' <span class="gwrong" title="' + esc('Likely wrong match. ' + why) + '">likely wrong match</span>' : '') + (u ? ' <span class="gunsure" title="' + esc(why) + '">unsure match</span>' : '');
}
function grRawRow(base) {                                   // a raw card in the both-view: the graded layout, Grade "Raw"
  return [base[0], base[1], base[2], base[3], base[4], base[5], base[6], base[7], base[8], base[9], base[10], base[11], base[12], base[13], base[14], base[15],
    base[16], base[17], base[18], base[19], base[20], base[21], base[22], base[23], -1, 'Raw', '', '', '', null, null, '', null, null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, true, '', 'raw', null, null, null, null, null,
    null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, false, ordOf(base) * 64];
}
/* THE PHONE VERSION (2026-12-09, Brett: on his iPhone the site opened in Chrome or Safari, "then after 20 secs i get the
   error" - "A problem repeatedly occurred": the whole graded data is ~135 MB of JSON once unpacked and ~800 MB of the page's
   memory, more than a phone lets a tab have). On a phone (PHONE, app.js) the page reads graded_m.bin instead: only the rows
   with a Card Ladder standard price - what the graded Forecast pages list - and their cards without what only Review shows
   (graded_site.write_phone). Review fetches the card in whole first (gdet/s<shard>.bin: the card and every row of it,
   grDetail), so it shows everything. "Load everything" (localStorage gr-full) reads graded.bin on a phone too. */
const GR_FULL = (() => { try { return localStorage.getItem('gr-full') === '1'; } catch (e) { return false; } })();
const GR_DET = new Map(), GR_DET_FAIL = new Set();          // card id -> its whole entry being fetched; cards whose fetch failed
const grIsFull = cid => { const c = GR.doc && GR.doc.cards[String(cid)]; return !GR.slim || !!(c && !c.sl); };
const grShardOf = cid => { const c = GR.doc && GR.doc.cards[String(cid)]; return c && c.sh != null ? c.sh : ((GR.slim || {}).shm || {})[String(cid)]; };
function grDetail(cid) {                                    // the phone version: put one card in whole (its full entry and every row)
  cid = +cid;
  if (grIsFull(cid)) return Promise.resolve(true);
  if (GR_DET.has(cid)) return GR_DET.get(cid);
  const p = (async () => {
    const n = grShardOf(cid); if (n == null) throw new Error('this card has no graded data');
    const res = await fetch('gdet/s' + n + '.bin?b=' + encodeURIComponent(GR.doc.built || ''));
    if (!res.ok) throw new Error(res.status === 404 ? 'its detail file is not built yet' : 'HTTP ' + res.status);
    const e = (await decryptGz(new Uint8Array(await res.arrayBuffer()), HKEY))[String(cid)];
    if (!e) throw new Error('it is not in its detail file');
    const d = GR.doc;
    if (e.c) d.cards[String(cid)] = e.c;
    const have = new Set(d.rows.filter(x => x[0] === cid).map(x => x[1]));
    for (const x of e.rows || []) if (!have.has(x[1])) { d.rows.push(x); const r = grBuildRow(d, x); if (r) GR.rows.push(r); }
    grRebuildCard(cid); GR.allRows = null;
    return true;
  })();
  GR_DET.set(cid, p); p.catch(() => { GR_DET.delete(cid); GR_DET_FAIL.add(cid); });
  return p;
}
function grSetFull(on) { try { if (on) localStorage.setItem('gr-full', '1'); else localStorage.removeItem('gr-full'); } catch (e) {} location.reload(); }
async function grLoad() {
  if (GR.doc) return GR.doc;
  if (GR.loading) return GR.loading;
  GR.loading = (async () => {
    try {
      if (!HKEY) throw new Error('This page has no key for the graded data yet.');
      const slim = (PHONE || SHELL) && !GR_FULL;           // (the phone app's Review frame reads the phone version wherever it runs)
      let res = await fetch(slim ? 'graded_m.bin' : 'graded.bin', {cache: 'no-store'});
      if (res.status === 404 && slim) res = await fetch('graded.bin', {cache: 'no-store'});   // a build from before the phone version
      if (!res.ok) throw new Error(res.status === 404 ? 'No graded data has been built yet.' : 'HTTP ' + res.status);
      GR.doc = await decryptGz(new Uint8Array(await res.arrayBuffer()), HKEY);
      GR.slim = GR.doc.slim || null;
      GR.rows = grBuildRows(); GR.allRows = null; GR.err = null;
    } catch (e) { GR.err = e.message; GR.rows = []; }
    GR.loading = null; grNote(); return GR.doc;
  })();
  return GR.loading;
}
function grAll() {                                          // the both-view: every raw card plus the graded rows
  if (!GR.allRows) GR.allRows = DATA.map(grRawRow).concat(GR.rows).sort((a, b) => ordOf(a) - ordOf(b));   // each card's graded rows under its raw row
  return GR.allRows;
}

/* ---- cells ---- */
const grMoney = v => v == null ? gdash : '<td class="num">' + fmtMoney(v) + '</td>';
const grInt = v => v == null ? gdash : '<td class="num">' + fmtInt(v) + '</td>';
const grPct = (v, signed = true, nd = 1) => v == null ? gdash : '<td class="num">' + fmtPct(v, signed, nd) + '</td>';
/* The analysis columns of a graded row (2026-11-05, Brett: "for the stats, i am thinking we just use pc for all of them";
   blanks "with the reason in the hover text"): PSA 10 and a real CGC 10 from PriceCharting's daily price of that grade
   (the site's daily snapshots); every other grade - and a CGC 10 that is PriceCharting's 0.40 x PSA 10 - from the sales
   PriceCharting recorded of that exact grade and grader, as of the card's last page read: Δ7d / Δ30d = the median of the
   last 7 / 30 days against the 7 / 30 before (5+ / 3+ sales in each), Slope = Theil-Sen through the last 90 days' sales.
   Range 90d and Volatility need a daily price, so those rows leave them blank. Volume drift: every grade, from its sales. */
const grDay = s => s ? MONTHS_S[+s.slice(5, 7) - 1] + ' ' + (+s.slice(8, 10)) : '';
const grStatDash = t => '<td class="ctr"><span class="dim" title="' + esc(t) + '">-</span></td>';
const grStatVal = (v, t, signed = true, nd = 1) => '<td class="num" title="' + esc(t) + '">' + fmtPct(v, signed, nd) + '</td>';
/* The analysis columns are Card Ladder's (2026-11-05, Brett: "we need to change statistics to be based on card ladder, the
   stats columns"): every figure from Card Ladder's own sales of this grade (no qualifier / autograph slabs), as of the day
   the card's Card Ladder page was last read (graded_site.py / cl_sales.stats). A card Card Ladder has not read has none. */
function grStatCells(r) {
  const g = r[25], sx = r.sx || null, vd = r.vd, cls = r[75];
  if (cls !== 'read') { const w = cls === 'no match' ? 'No Card Ladder page for this card' : 'Card Ladder has not read this card yet'; const d = grStatDash(w + ' - these figures come from Card Ladder’s own sales (since Nov 6).'); return d + d + d + d + d + d; }
  const asof = sx ? grDay(sx[0]) : vd ? grDay(vd[2]) : '', read = asof ? ' (as of the card’s Card Ladder read, ' + asof + ')' : '';
  const noSales = 'No ' + g + ' sale on Card Ladder in the 90 days to the card’s read' + (asof ? ' (' + asof + ')' : '') + '.';
  const win = (v, i, n, mn) => {                            // Δ7d / Δ30d: i = the counts' place in sx
    if (!sx) return grStatDash(noSales);
    const a = sx[i], b = sx[i + 1], span = n === 7 ? 'week' : '30 days';
    if (v == null) return grStatDash('Fewer than ' + mn + ' ' + g + ' sales on Card Ladder in one of the two ' + (n === 7 ? 'weeks' : '30-day spans') + ' to ' + asof + ' (' + a + ' in the last ' + span + ', ' + b + ' in the ' + span + ' before) - too few for a steady median.');
    return grStatVal(v, 'The median of the ' + a + ' ' + g + ' sales of the ' + n + ' days to ' + asof + ' against the median of the ' + b + ' of the ' + n + ' days before (Card Ladder’s sales of this grade)' + read + '.');
  };
  const d7 = win(r[7], 1, 7, 5), d30 = win(r[8], 3, 30, 3);
  const pos = !sx ? grStatDash(noSales) : r[9] == null ? grStatDash('Needs a 30-day price (3+ sales) at 4 or more of the weekly points over the 90 days to ' + asof + ', with a gap between the lowest and the highest.')
    : grStatVal(r[9], 'Where the standard price (the 30-day price of Card Ladder’s sales) sits between the lowest and the highest 30-day price of the 90 days to ' + asof + ', taken a week apart: 0% = the low, 100% = the high.', false, 0);
  const vdc = !vd ? grStatDash('Card Ladder has not read this card yet.')
    : !vd[0] && !vd[1] ? grStatDash('No ' + g + ' sale on Card Ladder in the 60 days to ' + grDay(vd[2]) + '.')
    : '<td class="num" title="' + esc(vd[0] + ' ' + g + ' sale' + (vd[0] === 1 ? '' : 's') + ' in the 30 days to ' + grDay(vd[2]) + ' against ' + vd[1] + ' in the 30 days before (Card Ladder’s sales of this grade; its record is complete, every platform).') + '"><span class="' + (r[11] > 0 ? 'up' : r[11] < 0 ? 'down' : '') + '">' + (r[11] > 0 ? '+' : '') + r[11] + (r[10] != null ? ' (' + (r[10] > 0 ? '+' : '') + r[10].toFixed(1) + '%)' : vd[0] ? ' (new)' : '') + '</span></td>';
  const vol = !sx ? grStatDash(noSales) : r[12] == null ? grStatDash('Fewer than 5 ' + g + ' sales on Card Ladder in the 90 days to ' + asof + ' (' + sx[5] + ').')
    : grStatVal(r[12], 'How far a typical ' + g + ' sale of the 90 days to ' + asof + ' sits from their middle (the median distance, ' + sx[5] + ' sales on Card Ladder): small = the copies sell close together, large = prices are all over the place.', false, 2);
  const ts = !sx ? grStatDash(noSales)
    : r[13] == null ? grStatDash('Fewer than 5 ' + g + ' sales on Card Ladder over the 90 days to ' + asof + ' (' + sx[5] + '), or spread over less than 30 days - too few for a trend line.')
    : grStatVal(r[13], 'Theil-Sen slope through the ' + sx[5] + ' ' + g + ' sales on Card Ladder of the 90 days to ' + asof + ' (the median of the slopes between every two sales, so one odd copy barely moves it), % a month' + read + '.');
  return d7 + d30 + pos + vdc + vol + ts;
}
const grText = v => v == null || v === '' ? gdash : '<td>' + esc(v) + '</td>';
const grMonthName = ym => { if (!ym) return 'last month'; const [y, m] = String(ym).split('-'); return MONTHS_S[+m - 1] + ' ' + y; };
function grPc1Title(r) {                                    // last month's PriceCharting price: where it came from
  const p = r[69] || [], mo = grMonthName(r[17]);
  if (p[2] === 'hl') return 'Hodges–Lehmann estimate (the median of every pairwise average: steady against an odd sale) of the ' + p[1] + ' ' + r[25] + ' sale' + (p[1] === 1 ? '' : 's') + ' PriceCharting recorded in ' + mo;
  if (p[2] === 'sales') return 'Average of the ' + p[1] + ' ' + r[25] + ' sale' + (p[1] === 1 ? '' : 's') + ' PriceCharting recorded in ' + mo;
  if (p[2] === 'chart') return 'PriceCharting’s monthly PSA 10 chart value for ' + mo + ' (no PSA 10 sale of it recorded that month)';
  if (p[2] === 'down') return 'Rounded down (↓): PriceCharting recorded no ' + r[25] + ' sale in ' + mo + ', so this is the ' + grLabel(p[3]) + ' figure - the Hodges–Lehmann estimate of its ' + p[1] + ' sale' + (p[1] === 1 ? '' : 's') + ' that month (PriceCharting files most half grades under the whole grade below; display only - the forecast uses Card Ladder)';
  if (p[2] === 'chart_mixed') return 'PriceCharting’s monthly grade ' + r[25].split(' ')[1] + ' chart value for ' + mo + ': it blends every grader (no ' + r[25] + ' sale recorded that month)';
  // only this grade and grader's own figures are used (2026-10-29): PriceCharting's 9 / 9.5 / 8 / 7 lines blend graders
  if (p[2] === 'none') return 'none: our record of PriceCharting’s ' + r[25] + ' sales covers all of ' + mo + ' and holds no ' + r[25] + ' sale';
  if (p[2] === 'not_read') return 'not read: our record of PriceCharting’s ' + r[25] + ' sales does not reach back to the start of ' + mo + ' yet (it fills in as the card pages are re-read; PriceCharting’s own grade ' + r[25].split(' ')[1] + ' price blends every grader, so it is not used)';
  return '';
}
function grSrcTitle(r) {
  const s = String(r[43] || '');
  if (s === 'pc') return 'PriceCharting’s ' + r[25] + ' price';
  if (s === 'mixed') return 'PriceCharting’s grade ' + r[25].split(' ')[1] + ' price: it blends every grader (PSA, CGC, BGS ...)';
  if (s === 'formula') return 'PriceCharting’s CGC 10 price is its formula (0.40 x PSA 10), not a market price';
  const dn = /^down:([^:]+):(\d+):(\d+)/.exec(s);
  if (dn) return 'rounded down (↓): PriceCharting has no ' + r[25] + ' price of its own, so the median of the ' + dn[2] + ' ' + grLabel(dn[1]) + ' sales it recorded in the last ' + dn[3] + ' days';
  const m = /^sales:(\d+):(\d+)/.exec(s);
  if (m) return 'Median of the ' + m[1] + ' ' + r[25] + ' sales PriceCharting recorded in the last ' + m[2] + ' days (its listed price blends graders)';
  return '';
}
const GR_FC_TIP = {match: 'PC and CL agree', mismatch: 'PC and CL disagree', pc_none: 'PriceCharting / TCGplayer do not say', cl_none: 'Card Ladder does not say', both_none: 'neither says', not_read: 'not read'};
const grFC = (c, f) => ((c || {}).fc || {})[f] || '';
const grCls = (c, f) => { const v = grFC(c, f); return v === 'mismatch' ? ' class="rfbad"' : ''; };
function grPcCells(r, c) {                                  // PC Card Name, PC Set, PC Set/Card No., PC Rarity/Finish, PC Release
  const tipN = c.pnf === 'TCGplayer' ? 'TCGplayer’s number for the product PriceCharting links to' : c.pnf ? 'PriceCharting’s number; no total from TCGplayer' : '';
  const tipR = 'Rarity: ' + (c.prf || 'none') + ' · finish: ' + (c.pff || 'none') + (c.ps ? ' · special: PriceCharting’s [brackets]' : '') + '. Nothing filled in from other sources; a ? marks a word the dictionary only thinks it knows.';
  return '<td><a href="https://www.pricecharting.com/game/' + r[0] + '" target="_blank" rel="noopener">' + esc(r[1]) + '</a></td>' +
    '<td>' + esc(r[2]) + '</td>' +
    '<td class="num"' + (tipN ? ' title="' + esc(tipN) + '"' : '') + '>' + esc(r[55] || (r[3] ? r[3] + '/none' : 'none')) + '</td>' +
    '<td title="' + esc(tipR) + '">' + esc(r[14] || 'none') + '</td>' +
    '<td>' + (r[4] || dash) + '</td>';
}
/* the Auth cells (2026-10-29): what the grader says. A word in place of a value: not read = the cert is known but not
   looked up yet; none = no slab of this card read for this grader; not found = the grader has no such cert; not given =
   the source does not carry it (Card Hedge: no label type, no population). */
const GR_AST_TIP = {'not read': 'The cert is known but not looked up yet: the site build looks certs up with PSA’s Public API (PSA rows) and Card Hedge (PSA and CGC rows) once their keys are in, a batch a day.',
  'none': 'No slab of this card read for this grader yet, so nothing to look up.', 'not found': 'Looked up: the grader has no record of this cert.',
  'not given': 'This source does not carry it: Card Hedge gives no label type or population, CGC’s cert page shows no label type and no estimate. Open the cert page yourself (PC Cert link, with the Cert Reader extension on) and what the grader’s page shows fills in after the next build.'};
function grAuthSrc(r, c) {
  const g = String(r[26]).toLowerCase(), A = (c.a || {})[g]; if (!A) return '';
  if (A.src === 'pg') return r[26] + '’s own cert page of ' + A.cert + ', opened by you' + (A.read ? ' (read ' + A.read + ')' : '');
  return A.src === 'psa' ? 'PSA’s cert record of ' + r[26] + ' ' + A.cert + ' (PSA’s Public API' + (A.read ? ', read ' + A.read : '') + ')'
    : 'The description of ' + r[26] + ' ' + A.cert + ' as Card Hedge relays it from GemRate: “' + (A.desc || '') + '”';
}
function grAuthCells(r, c) {
  const g = String(r[26]).toLowerCase(), A = (c.a || {})[g], fc = (A && A.fc) || {}, S = r[70], src = grAuthSrc(r, c);
  const word = v => GR_AST_TIP[v] !== undefined;
  const cell = (v, tip, cls, num) => word(v) || v == null ? '<td' + (num ? ' class="num"' : '') + '><span class="dim" title="' + esc(GR_AST_TIP[v] || GR_AST_TIP[r[62]] || '') + '">' + esc(v == null ? (word(r[62]) ? r[62] : 'none') : v) + '</span></td>'
    : '<td class="' + (num ? 'num ' : '') + (cls || '') + '" title="' + esc(tip) + '">' + (typeof v === 'number' ? fmtInt(v) : esc(v)) + '</td>';
  const bad = (...f) => f.some(x => fc[x] === 'mismatch') ? 'rfbad' : '';
  const slab = S && S[0] === 'ok' ? (S[5] === 'pg' ? r[26] + '’s own cert page (opened by you) of ' : S[5] === 'psa' ? 'PSA’s record of ' : 'Card Hedge’s record (from GemRate) of ') + r[26] + ' ' + S[6] + (S[8] ? ', read ' + S[8] : '') : '';
  const ok = S && S[0] === 'ok', notGiven = v => v == null && ok ? 'not given' : v;   // read, but this source does not carry it
  return cell(r[56], src + (A && A.ch ? ' · Card Hedge’s matched card: ' + [A.ch.player, A.ch.set, A.ch.number && '#' + A.ch.number, A.ch.variant].filter(Boolean).join(' · ') : '')) +
    cell(r[57], src) +
    cell(r[58], src + ' · graders print no set size, so the total is none' + (fc.number === 'mismatch' ? ' · RED: a different number from PC’s or CL’s' : ''), bad('number'), true) +
    cell(r[59], 'Rarity · finish (· special) from the grader’s own words, read with the dictionary' + (A && A.src === 'pg' ? ' (the cert page’s variety' + (String(r[26]) === 'PSA' ? ', label type, card name after the hyphen, brand)' : ' and set)') : A && A.src === 'psa' ? ' (PSA’s card name after the hyphen, variety, label type, brand)' : ' (the description)') + '; none = the grader does not say. ' + src, bad('rarity', 'finish', 'special')) +
    cell(r[60], src + (fc.release === 'mismatch' ? ' · AMBER: a different year from PC’s or CL’s (PriceCharting dates promos and some old sets by the set)' : ''), fc.release === 'mismatch' ? 'rfnear' : '') +
    cell(r[61], A && A.ls ? 'Written by the grader. ' + src : 'The grader names no language - PSA and CGC write it only for a non-English card, so this is English. ' + src) +
    cell(r[62], 'The grade on the slab: ' + slab) +
    cell(r[63], 'PSA’s label type: ' + slab) +
    // Auth Pop / Pop Higher: back on 2026-11-02 (removed 2026-10-29 - Card Hedge cannot give them; the cert pages Brett
    // opens and PSA's API do); Auth Estimate: PSA's estimate on its cert page
    cell(notGiven(r[64]), 'The grader’s population of this grade: ' + slab, '', true) +
    cell(notGiven(r[65]), 'Graded higher than this slab, by the same grader: ' + slab, '', true) +
    (r[77] != null ? '<td class="num" title="' + esc('PSA’s estimate on its cert page: ' + slab) + '">' + fmtMoney(r[77]) + '</td>' : cell(notGiven(null), '', '', true));
}
/* the CL Cert cells (2026-11-10): the cert number on Card Ladder's picture of this grade's slab, or why there is none;
   the eleven CL Cert columns beside it say "not looked up" until its lookups exist. */
const GR_CLC_TIP = {'not read': 'Card Ladder’s picture of this grade’s slab has not been read yet: the CL Cert reader goes through every PSA / CGC picture once (the four grades the page shows at first come first), every two hours - this fills in after the next site build.',
  'none': 'Card Ladder has no picture of a slab of this grade for this card, so there is no cert to read.',
  'unreadable': 'No cert number could be read off Card Ladder’s picture of this grade - the label too small or blurred, a cropped or back-side photo. Review shows the picture.',
  'two slabs': 'Card Ladder’s picture of this grade shows two slabs’ certs (a lot), so neither was taken. Review shows the picture.',
  'picture gone': 'Card Ladder’s picture of this grade did not load three times (eBay drops old pictures).',
  'not looked up': 'The CL cert is known (the CL Cert column) but your reader has not read its cert page yet (scan-results/cardladder, from card_ladder_cert.csv) - what it reads comes in once a day and shows after the next site build.'};
function grClCertCell(r, clNone) {
  if (r[75] === 'pending' || r[75] === 'no match') return '<td>' + clNone + '</td>';
  if (r[84]) return '<td><a href="' + esc(r[84]) + '" target="_blank" rel="noopener" title="' + esc('The cert number on Card Ladder’s picture of a ' + r[25] + ' slab of this card (the picture Review shows), read off its barcode; opens its ' + r[26] + ' cert page. Another copy of the card than PC Cert’s - each slab has its own cert.') + '">' + esc(r[83]) + '</a></td>';
  return '<td><span class="dim" title="' + esc(GR_CLC_TIP[r[83]] || '') + '">' + esc(r[83] || 'none') + '</span></td>';
}
function grClCertCells(r, clNone) {
  const off = r[75] === 'pending' || r[75] === 'no match', X = r.clx; let h = '';
  const src = X ? r[26] + '’s cert page of ' + r[83] + ' (the slab on Card Ladder’s picture), as your reader read it' + (X[13] ? ' on ' + X[13] : '') : '';
  for (let i = 85; i <= 96; i++) {
    const num = i === 87 || (i >= 93 && i <= 95), td = '<td' + (num ? ' class="num"' : '') + '>';
    if (off) { h += td + clNone + '</td>'; continue; }
    if (i === 96) { h += grCertMatchCell(r); continue; }
    const v = r[i] == null ? (i === 95 ? 'not given' : 'none') : r[i];
    if (!X || GR_CLC_TIP[v] !== undefined || v === 'none' || v === 'not given') {
      h += td + '<span class="dim" title="' + esc(GR_CLC_TIP[v] || (v === 'not given' ? (i === 92 ? 'CGC’s cert page shows no label type.' : 'Only PSA’s cert page shows an estimate.') : X ? 'The grader’s page does not say. ' + src : '')) + '">' + esc(v) + '</span></td>';
      continue;
    }
    h += '<td' + (num ? ' class="num"' : '') + ' title="' + esc(src) + '">' + (i === 95 ? fmtMoney(v) : typeof v === 'number' ? fmtInt(v) : esc(v)) + '</td>';
  }
  return h;
}
// PC/CL Cert Match (2026-11-17, Brett: "if the text from pc cert matches the text from the cl cert, then we know they
// are same the card ... i do suspect their are some mismatches"; a mismatch is flagged for him to review, nothing re-paired)
function grCertMatchCell(r) {
  const X = r.clx, v = r[96];
  if (!X) return '<td><span class="dim" title="' + esc(GR_CLC_TIP[v] || '') + '">' + esc(v || 'none') + '</span></td>';
  if (X[14] !== 'match' && X[14] !== 'mismatch')
    return '<td><span class="dim" title="' + esc(X[14] === 'pc wait' ? 'The PC Cert slab is known but its record is not read yet, so there is nothing to compare the CL Cert with.' : 'No PC Cert slab read for this card (either grader), so there is nothing to compare the CL Cert with.') + '">' + esc(v) + '</span></td>';
  const c = (GR.doc.cards || {})[String(r[0])] || {}, pg = X[16], A = (c.a || {})[pg] || {}, G = String(r[26]);
  const pc = [A.name, A.set, A.num && '#' + A.num, A.year].filter(Boolean).join(' · ');
  const cl = [X[0], X[1], X[2] && '#' + X[2], X[6]].filter(Boolean).join(' · ');
  const exact = pg === G.toLowerCase() && A.src !== 'ch';
  const tip = 'PC Cert (' + pg.toUpperCase() + ' ' + (A.cert || '') + '): ' + pc + '\nCL Cert (' + r[83] + '): ' + cl + '\n' +
    (exact ? 'The same grader: name, set, number, variety and year compared' + (G === 'CGC' ? ', and language' : '') + ' (letter case, accents and punctuation aside; 023 = 23).'
      : 'PSA and CGC (or GemRate’s one-line description) word cards differently: only the name, number and year are compared.') +
    (X[14] === 'mismatch' ? ' They differ in: ' + (X[15] || []).join(', ') + ' - flagged for you to check in Review; nothing is re-paired.' : ' The graders name the same card.');
  return '<td class="' + (X[14] === 'mismatch' ? 'rfbad' : '') + '" title="' + esc(tip) + '">' + esc(v) + '</td>';
}
function grRow(r) {
  if (r[48]) return grRawCells(r);
  const pcSrc = grSrcTitle(r), mixed = (r[69] || [])[2] === 'chart_mixed';
  const c = (GR.doc.cards || {})[String(r[0])] || {};
  const relMis = grFC(c, 'release') === 'mismatch';
  const rfMis = grFC(c, 'rarity') === 'mismatch' || grFC(c, 'finish') === 'mismatch' || grFC(c, 'special') === 'mismatch';   // a Special word only one side names counts (2026-10-29)
  const setTip = /^pokemon game( promo)?$/i.test(String(r[30] || '')) ? ' title="PSA’s own name: Pokemon Game = 1999 Base Set, Pokemon Game Promo = the Wizards promos (Card Ladder uses PSA’s names)"' : '';
  const gSame = grSameGrade(r[71], r[72]), gDiff = !!r[71] && !!r[72] && !gSame;
  const gTip = (side, v, from) => esc(v ? side + ' grade: ' + v + ' - from ' + from + (gDiff ? '. RED: PriceCharting’s grade and Card Ladder’s are not the same, so their prices are not compared' : '') : side + ' has no ' + r[25] + ' (none)');
  // a card Card Ladder has not been read for yet: its CL cells say pending (none = read, and Card Ladder has nothing);
  // no match (no page found, or answered Not the same card): every CL cell says no match (2026-11-03)
  const pend = r[75] === 'pending', nom = r[75] === 'no match', clsTip = grClsTip(c, r[75], r[0]);
  const clNone = pend || nom ? '<span class="dim" title="' + esc(clsTip) + '">' + (pend ? 'pending' : 'no match') + '</span>' : '<span class="dim">none</span>';
  return '<td' + (gDiff ? ' class="rfbad"' : '') + ' title="' + gTip('PriceCharting', r[71], GR_PCG_FROM[r[73]] || 'PriceCharting') + '"><b>' + (r[71] ? esc(r[71]) : '<span class="dim">none</span>') + '</b>' + grMatchTag(r) + '</td>' +
    (pend || nom ? '<td>' + clNone + '</td>' : '<td' + (gDiff ? ' class="rfbad"' : '') + ' title="' + gTip('Card Ladder', r[72], GR_CLG_FROM[r[74]] || 'Card Ladder') + '"><b>' + (r[72] ? esc(r[72]) : '<span class="dim">none</span>') + '</b></td>') +
    '<td class="gcls ' + (r[75] === 'read' ? 'read' : r[75] === 'no match' ? 'nom' : 'pend') + '" title="' + esc(clsTip) + '">' + esc(r[75] || '') + '</td>' +
    grPcCells(r, c) +
    (r[27] ? '<td><a href="' + esc(r[28]) + '" target="_blank" rel="noopener" title="' + (/spec/.test(r[27]) ? 'No ' + esc(r[25]) + ' slab read yet: PSA’s page for the card itself (spec ' + esc(c.spec) + '; PSA asks you to sign in)' : 'The cert number of a ' + esc(r[25]) + ' slab of this card, read off a PriceCharting sold-listing photo (the PC Cert columns are what the grader says of it); opens its ' + esc(r[26]) + ' cert page') + '">' + esc(r[27]) + '</a></td>' : '<td><span class="dim" title="No ' + esc(r[25]) + ' slab read yet, and no PSA spec for a CGC row">none</span></td>') +
    (r[29] ? '<td><a href="' + esc(r[31]) + '" target="_blank" rel="noopener" title="Open the card on Card Ladder">' + esc(r[29]) + '</a></td>' : '<td>' + clNone + '</td>') +
    (r[30] ? '<td' + setTip + '>' + esc(r[30]) + '</td>' : '<td>' + clNone + '</td>') +
    (pend || nom ? '<td class="num">' + clNone + '</td>' : '<td class="num' + (grFC(c, 'number') === 'mismatch' ? ' rfbad' : '') + '" title="' + esc(c.cnf ? 'From ' + c.cnf : 'Card Ladder gives no number') + '">' + esc(r[32] || 'none') + '</td>') +
    (pend || nom ? '<td>' + clNone + '</td>' : '<td' + (rfMis ? ' class="rfbad"' : '') + ' title="' + esc('From Card Ladder’s own words (variation, card name, set name, its cert lookups), read with the dictionary; none = Card Ladder does not say. A ? marks a word the dictionary only thinks it knows.' + (rfMis ? ' RED: PC and CL disagree' + (grFC(c, 'special') === 'mismatch' ? ' - a Special word (1st Edition, a stamp, Ultra Premium Collection …) that only one side names: the other side is the regular printing, so they may be different cards. Check with Review.' : '.') : '')) + '">' + esc(r[33] || 'none') + '</td>') +
    '<td' + (relMis ? ' class="rfnear" title="Card Ladder’s year (the grader’s label) differs from PriceCharting’s release date - PriceCharting dates promos and some older sets by the set, not the card"' : '') + '>' + (r[34] ? esc(r[34]) : clNone) + '</td>' +
    grClCertCell(r, clNone) +
    grAuthCells(r, c) + grClCertCells(r, clNone) +
    (c.pi ? '<td title="' + esc('The Artist on TCGplayer’s product page for the product PriceCharting links to') + '">' + esc(c.pi) + '</td>'
      : '<td><span class="dim" title="' + esc(c.pi === '' ? 'TCGplayer’s product page shows no artist for this card' : c.pif || 'TCGplayer’s product page has not been read for this card yet - each site build reads the new cards') + '">' + (c.pi === '' ? 'none' : 'not read') + '</span></td>') +
    '<td><span class="dim" title="Card Ladder does not record the illustrator">none</span></td>' +
    (pend || nom ? '<td>' + clNone + '</td><td>' + clNone + '</td>'
      : '<td title="' + esc(grSerFrom(c)) + '">' + (r[53] ? esc(r[53]) : '<span class="dim">none</span>') + '</td>' +
        '<td title="' + esc(r[54] ? 'The era of the card’s series (' + r[53] + '), as PokeViews groups the series: Vintage, Classic, Mid Era, Modern, Contemporary.' : 'No series, so no era.') + '">' + (r[54] ? esc(r[54]) : '<span class="dim">none</span>') + '</td>') +
    grInt(r[5]) +
    (r[6] == null ? '<td class="num"><span class="dim" title="' + esc((grPc1Title(r) || 'No ' + r[25] + ' sale recorded by PriceCharting last month') + '. Today: ' + (r[67] != null ? fmtMoneyPlain(r[67]) + ' (' + pcSrc + ')' : 'none')) + '">' + ((r[69] || [])[2] === 'not_read' ? 'not read' : (r[69] || [])[2] === 'none' ? 'none' : '-') + '</span></td>'
      : '<td class="num' + (mixed ? ' gmix' : '') + '" title="' + esc(grPc1Title(r) + ' · Today: ' + (r[67] != null ? fmtMoneyPlain(r[67]) + ' (' + pcSrc + ')' : 'none')) + '">' + fmtMoney(r[6]) + (mixed ? '<sup>*</sup>' : '') + ((r[69] || [])[2] === 'down' ? '<sup class="gdown">↓</sup>' : '') + '</td>') +
    (r[35] == null ? (pend || nom ? '<td class="num">' + clNone + '</td>' : '<td class="num"><span class="dim" title="' + esc('Card Ladder recorded no ' + r[25] + ' sale last month. Its value today: ' + (r[68] != null ? fmtMoneyPlain(r[68]) : 'none')) + '">-</span></td>')
      : '<td class="num" title="' + esc('Card Ladder’s average of the ' + (r[37] != null ? r[37] + ' ' : '') + r[25] + ' sales it recorded in ' + grMonthName(r[17]) + ' (an average: Card Ladder gives only its monthly average, so Hodges–Lehmann waits until its single sales are saved) · its value today: ' + (r[68] != null ? fmtMoneyPlain(r[68]) : 'none')) + '">' + fmtMoney(r[35]) + '</td>') +
    (r[36] != null ? '<td class="num' + (grUnsure(r) || grWrong(r) ? ' gdoubt' : '') + '" title="' + esc('PC’s ' + ((r[69] || [])[2] === 'hl' ? 'Hodges–Lehmann estimate' : 'chart value') + ' vs CL’s average, last month (both ' + r[71] + ')' + (grUnsure(r) || grWrong(r) ? '. Greyed: the match is in doubt - answer Review first' : '')) + '">' + fmtPct(r[36], true, 1) + '</td>'
      : r[6] != null && r[35] != null ? '<td class="num rfbad" title="' + esc('Not compared: PriceCharting’s price is for ' + (r[71] || 'another grade') + ', Card Ladder’s for ' + (r[72] || 'another grade') + ' - not the same grade') + '">≠ grade</td>' : gdash) +
    grStatCells(r) +
    (r[76] && r[16] != null ? '<td class="num" title="' + esc('Estimate: PriceCharting lists only its latest 30 sales of a grade, and the ' + r[25] + ' sales we recorded do not reach back to the start of ' + grMonthName(r[17]) + ' - this is how many that month at the pace they came (the Card Ladder queue ranks cards the same way)') + '">~' + fmtInt(r[16]) + '</td>'
      : r[16] == null && (r[69] || [])[2] === 'not_read' ? '<td class="num"><span class="dim" title="' + esc(grPc1Title(r)) + '">not read</span></td>' : grInt(r[16])) +   // 2026-11-03: grades 1-6 until the card's page is read again
    (r[37] == null && (pend || nom) ? '<td class="num">' + clNone + '</td>' : grInt(r[37])) + gdash + gdash +
    gdash + gdash + gdash + gdash + gdash + gdash +
    '<td><button class="tbtn gtbtn" data-k="' + r[0] + '|' + esc(r[50]) + '">Trend</button></td>' +
    (!c.pid ? '<td><span class="dim" title="' + esc('Review puts PriceCharting’s card beside Card Ladder’s - this card has no Card Ladder card yet. ' + clsTip) + '">-</span></td>'
      : '<td><button class="rvb grvb' + (r[41] === 1 ? ' same' : r[41] === 0 ? ' diff' : '') + '" data-k="' + r[0] + '|' + esc(r[50]) + '" title="' + (r[41] === 1 ? 'You said: same card' : r[41] === 0 ? 'You said: not the same card' : 'Compare PriceCharting’s card with Card Ladder’s') + '">Review</button></td>') +
    '<td class="gflc">' + (r[42] ? '<button class="gflag on" data-k="' + r[0] + '|' + esc(r[50]) + '" title="' + esc('Your flag: ' + r[42] + ((GMARKS[r[0] + '|' + r[50]] || {}).note ? ' - ' + GMARKS[r[0] + '|' + r[50]].note : '') + '. Click to change it or take it off.') + '">⚑ ' + esc(r[42]) + '</button>' : '<button class="gflag" data-k="' + r[0] + '|' + esc(r[50]) + '" title="Flag this row with a reason - this view’s own flags, kept apart from the eBay tabs’ Flags">⚐</button>') + '</td>';
}
function grRawCells(r) {                                    // a raw card in the both-view (the raw tab's figures, the CL columns empty)
  return '<td><span class="dim">Raw</span></td>' + gdash + gdash + cells4(r, pcRFCell(pcRF(r)), '', (pcRF(r) || [])[0]) +
    gdash.repeat(7) + gdash.repeat(23) + gdash.repeat(2) + gdash.repeat(2) + grInt(r[5]) + grMoney(r[6]) + gdash + gdash +
    grPct(r[7]) + grPct(r[8]) + grPct(r[9], false, 0) +
    '<td class="num">' + (r[10] == null ? dash : '<span class="' + (r[11] > 0 ? 'up' : r[11] < 0 ? 'down' : '') + '">' + (r[11] > 0 ? '+' : '') + r[11] + ' (' + (r[10] > 0 ? '+' : '') + r[10].toFixed(1) + '%)</span>') + '</td>' +
    grPct(r[12], false, 2) + grPct(r[13]) +
    pcSalesCell(r[16], r[17]) + gdash + gdash + gdash +
    kmCell(r[18]) + '<td class="num">' + fmtInt(r[19]) + '</td>' + '<td class="num">' + fmtMoney(r[20]) + '</td>' +
    '<td class="num">' + (r[21] == null ? dash : '<span class="' + (r[21] < -40 || r[21] > 200 ? 'down' : '') + '">' + fmtPct(r[21], true, 0) + '</span>') + '</td>' +
    hitsCell(r[22]) + hitPctCell(r[23], null) +
    '<td><button class="tbtn" data-i="' + ordOf(idRow.get(r[0]) || r) + '">Trend</button></td>' + gdash + gdash;
}

/* ---- the two tables (graded / both) ---- */
const GR_RANGES = [5, 6, 35, 36, 7, 8, 9, 12, 13, 16, 37, 38, 39, 18, 19, 20, 21, 22, 23];
const GR_LABELS = {5: 'Sales/yr', 6: 'PC Graded (last month)', 35: 'CL Graded (last month)', 36: 'PC to CL %', 7: 'Δ7d %', 8: 'Δ30d %', 9: 'Range 90d %', 12: 'Volatility %', 13: 'Slope %/mo',
  16: 'PC sales', 37: 'CL sales', 38: 'Graded this mo', 39: 'Graded last mo', 18: 'eBay last mo', 19: 'eBay this mo', 20: '$eBay Anchor', 21: 'eBay to PC %', 22: 'Hits 30d', 23: 'Hit %'};
const grCfg = (rows, noun) => ({rows, noun, ranges: GR_RANGES, labels: GR_LABELS, defaults: {},
  fav: {s: 'pc', k: r => r[0], c: r => r[0]},
  extra: r => r[48] ? !GF.pc.flag && !GF.pc.unsure && !GF.pc.authread && GF.pc.clread === 'both' && GF.pc.clmatch === 'both' && grTermPass(r[0], true)
    : grPass(r),
  rowClass: r => r[48] ? '' : grWrong(r) ? 'grwrong' : grUnsure(r) ? 'grunsure' : '',
  hay: r => [r[1], r[2], r[14], r[25], r[71], r[72], r[29], r[30], r[27], r[33], r[53], r[54], r[51], r[56], r[57], r[59], r[62], r[63], r[75], r[84] ? r[83] : '',
    r.clx ? r[85] : '', r.clx ? r[86] : '', r.clx ? r[96] : ''].filter(x => x && !GR_AST_TIP.hasOwnProperty(x)).join(' '),
  // columns added (or removed, n < 0) since a layout was saved, so Brett's own order and eyes stay on the same columns:
  // v1 Graded To PC Sales Ratio removed; v2 PC Illustrator, CL Illustrator, Series, Era after CL Release (2026-10-28);
  // v3 the ten Auth columns after CL Release, v4 Auth Illustrator after CL Illustrator; v5 / v6 Auth Pop and Auth Pop
  // Higher removed again (2026-10-29); v7 CL Grade after the grade column, which became PC Grade (2026-10-29); v8 CL Status
  // after CL Grade (2026-10-30: every PriceCharting graded card, read / pending / no match); v9 Auth Pop, Auth Pop Higher
  // and Auth Estimate after Auth Label (2026-11-02: the cert pages Brett opens carry them); 2026-11-10 (the Auth columns
  // became the PC Cert columns): v10 Auth Illustrator removed, v11 CL Cert after CL Release, v12 the eleven CL Cert
  // columns after PC Cert Estimate; v13 PC/CL Cert Match after CL Cert Estimate (2026-11-17)
  inserted: [{v: 1, at: 28, n: -1}, {v: 2, at: 14, n: 4}, {v: 3, at: 14, n: 10}, {v: 4, at: 26, n: 1}, {v: 5, at: 22, n: -1}, {v: 6, at: 22, n: -1}, {v: 7, at: 3, n: 1}, {v: 8, at: 4, n: 1}, {v: 9, at: 24, n: 3},
    {v: 10, at: 29, n: -1}, {v: 11, at: 16, n: 1}, {v: 12, at: 28, n: 11}, {v: 13, at: 39, n: 1}],
  row: grRow, root: null});
const GR_TABLES = {pcg: Object.assign(grCfg(() => GR.rows, 'graded rows'), {root: '#pcv-g', name: 'PriceCharting · graded'}),
                   pca: Object.assign(grCfg(grAll, 'rows'), {root: '#pcv-a', name: 'PriceCharting · raw + graded'})};
for (const id in GR_TABLES) if ($('rows-' + id)) tables[id] = makeTable(id, GR_TABLES[id]);

/* ---- Rarity / Finish / Special / Series / Era / Unidentified: the words each side uses, as filter buttons ----
   (2026-10-28, Brett: "three buttons ... if I click on the button, then it'll show me all of the labels that are
   categorized under rarity ... an unidentified button listing showing all terms and labels that we don't know where it
   goes"; "all of those should be toggleable"; "an option for within one button versus across buttons"; "a special
   button for cases like first edition"). The lists come from graded_site.py (doc.terms: [term, confidence, graded
   cards on the PC side, on the CL side, PriceCharting catalog brackets, where seen]); each card's own words are
   cards[id].t. A term switched off hides the cards that carry only switched-off terms; "(none)" is the cards whose
   side says nothing. Inside a button: any (a card with at least one ticked term) or all (every ticked term); side:
   PC, CL, either or both agree. Across buttons: all (every active button passes) or any. Remembered in this browser. */
function grTermList(cat) { return ((GR.doc && GR.doc.terms) || {})[cat] || []; }
function grCardTerms(c, cat, side) {                       // side: pc | cl | auth | either | both (= all agree)
  const t = (c && c.t) || {}, get = s => cat === 'Unidentified' ? ((t.u || {})[s] || []) : (((t[s] || {})[cat]) || []);
  if (side === 'pc' || side === 'cl' || side === 'auth') return get(side);
  const a = get('pc'), b = get('cl'), au = get('auth'), hasAuth = c && c.a && Object.keys(c.a).length > 0;
  return side === 'both' ? a.filter(x => b.includes(x) && (!hasAuth || au.includes(x))) : [...new Set(a.concat(b, au))];
}
function grTermActive(cat, F = GF.pc) { return (F.gts.off[cat] || []).length > 0 || F.gts.within[cat] === 'all'; }
function grCatPass(c, cat, F = GF.pc) {
  const off = new Set(F.gts.off[cat] || []), terms = grCardTerms(c, cat, F.gts.side[cat] || 'either');
  if (!terms.length) return !off.has('(none)');
  if (F.gts.within[cat] === 'all') { const on = grTermList(cat).map(x => x[0]).filter(x => !off.has(x)); return on.length > 0 && on.every(x => terms.includes(x)); }
  return terms.some(x => !off.has(x));
}
function grTermPass(cid, raw, F = GF.pc) {
  const act = GT_CATS.filter(cat => grTermActive(cat, F)); if (!act.length) return true;
  const c = GR.doc && GR.doc.cards[String(cid)]; if (!c) return !raw ? true : false;   // a raw card with no graded rows: hidden while a word filter is on
  const res = act.map(cat => grCatPass(c, cat, F));
  return F.gts.across === 'any' ? res.some(Boolean) : res.every(Boolean);
}
function grTermsChanged(F = GF.pc) { grSave(F.p + 'gterms', F.gts); grPaintTerms(F); F.apply(); }
function grPaintAllTerms() { for (const k in GF) grPaintTerms(GF[k]); }
function grPruneDec() {
  const d = (GR.doc && GR.doc.dect) || 0; let ch = false;
  for (const k in GTDEC) if (GTDEC[k].t <= d) { delete GTDEC[k]; ch = true; }
  if (ch) gtdSave();
}
function grDecTag(name, left) {                             // a word sorted here and not in the data yet
  const d = GTDEC[String(name).toLowerCase()] || (left ? GTDEC[String(left).toLowerCase()] : null); if (!d) return '';
  return '<span class="gtdec" title="Saved and sent to the collector; the site shows it after the next site build files it into card-data/data/dictionary/terms.csv">' +
    (d.term.toLowerCase() !== String(name).toLowerCase() ? '“' + esc(d.term) + '” ' : '') + '→ ' + esc(d.cat === 'Unidentified' ? 'Unsorted' : d.cat) + (d.same ? ' (same as ' + esc(d.same) + ')' : '') + (d.sent === false ? ' · not sent yet' : ' · saved') + '</span>';
}
/* The filter buttons' order (2026-10-29, Brett: "i want the filter button in the only graded page to be draggable and
   rearrangable like the other tabs"): Grading, the word buttons and Flags move with the same hold-and-drag as the
   filter chips - press one, hold it still a moment (it lifts), drag it along the row, let go. Remembered in this
   browser (gm-order); a button that arrives later takes its natural place. */
const GM_KEYS = ['grading'].concat(GT_CATS, ['flags', 'unsure', 'authread', 'clread', 'clmatch']);
function gmOrder(F = GF.pc) {
  const sv = Array.isArray(F.order) ? F.order.filter(k => GM_KEYS.includes(k)) : [];
  GM_KEYS.forEach((k, i) => { if (!sv.includes(k)) sv.splice(i ? sv.indexOf(GM_KEYS[i - 1]) + 1 : 0, 0, k); });
  return sv;
}
function grPaintTerms(F = GF.pc) {
  const box = $(F.ids.terms); if (!box) return;
  const gb = $(F.ids.grades);
  if (gb && box.contains(gb)) box.parentNode.insertBefore(gb, box);   // the live Grading button stays out of the redraw
  if ((F === GF.pc && PCMODE === 'raw') || !GR.doc) { box.hidden = true; return; }
  box.hidden = false;
  grPruneDec();
  const part = {grading: '<span id="' + F.ids.grades + '-slot"></span>',
    flags: '<button type="button" class="gm2 gtb gflb' + (F.flag ? ' on' : '') + '" data-mv="flags" title="This view’s own flags (the Flag column), kept apart from the eBay tabs’ Flags: on = show only the flagged rows. Hold and drag to move it.">⚑ Flags <span class="dim">(' + GR.rows.filter(r => r[42]).length + ')</span></button>',
    unsure: '<button type="button" class="gm2 gtb gunb' + (F.unsure ? ' on' : '') + '" data-mv="unsure" title="On = show only the rows whose match is in doubt (unsure match / likely wrong match), to answer them in Review. Hold and drag to move it.">Unsure <span class="dim">(' + new Set(GR.rows.filter(r => grUnsure(r) || grWrong(r)).map(r => r[0])).size + ' cards)</span></button>',
    authread: '<button type="button" class="gm2 gtb garb' + (F.authread ? ' on' : '') + '" data-mv="authread" title="On = show only the rows whose own slab (PC Cert) has been read - a PSA / CGC cert page you opened with the Cert Reader extension (or PSA’s record): their PC Cert Grade, Pop, Pop Higher and Estimate are filled. Hold and drag to move it.">PC Cert read <span class="dim">(' + GR.rows.filter(grAuthRead).length + ' rows)</span></button>',
    clread: (() => { const all = GR.rows.length, rd = GR.rows.filter(r => r[75] !== 'pending').length;
      return '<button type="button" class="gm2 gtb gclb' + (F.clread !== 'both' ? ' on' : '') + '" data-mv="clread" title="Has the Card Ladder run looked at the card yet? Click: both → read only (looked at: matched or no match) → pending only (not reached yet) → both. Hold and drag to move it.">CL read: <b>' + GCL_WORD[F.clread] + '</b> <span class="dim">| ' + grK(rd) + ' of ' + grK(all) + '</span></button>'; })(),
    clmatch: (() => { const rd = GR.rows.filter(r => r[75] !== 'pending').length, m = GR.rows.filter(r => r[75] === 'read').length;
      return '<button type="button" class="gm2 gtb gclb' + (F.clmatch !== 'both' ? ' on' : '') + '" data-mv="clmatch" title="Of the rows the Card Ladder run has looked at: is a Card Ladder page paired with the PriceCharting card? Click: both → matched only → no match only (no page found, or you answered Not the same card) → both. Unsure and likely-wrong matches count as matched. Only the CL / PC pairing - the cert columns play no part. Hold and drag to move it.">CL To PC Match: <b>' + GCL_WORD[F.clmatch] + '</b> <span class="dim">| ' + grK(m) + ' of ' + grK(rd) + ' read</span></button>'; })()};
  GT_CATS.forEach(cat => { const L = grTermList(cat), off = new Set(F.gts.off[cat] || []), on = L.filter(x => !off.has(x[0])).length;
    part[cat] = '<button type="button" class="gm2 gtb' + (grTermActive(cat, F) ? ' on' : '') + '" data-cat="' + cat + '" data-mv="' + cat + '" title="' + esc(cat + ': the words PriceCharting / TCGplayer, Card Ladder and the grader use - tick which to show. Hold and drag to move it.') + '">' + cat + ' <span class="dim">(' + (grTermActive(cat, F) ? on + ' of ' : '') + L.length + ')</span> ▾</button>'; });
  box.innerHTML = gmOrder(F).map(k => part[k]).join('') +
    '<span class="gtacross" title="How the active buttons combine">Across buttons: <button type="button" class="zb' + (F.gts.across !== 'any' ? ' on' : '') + '" data-a="all">all</button><button type="button" class="zb' + (F.gts.across === 'any' ? ' on' : '') + '" data-a="any">any</button><button type="button" class="help" data-h="g_across">?</button></span>';
  const slot = $(F.ids.grades + '-slot'); if (slot && gb) { gb.dataset.mv = 'grading'; slot.replaceWith(gb); }
}
function grDragInit(F) { // hold-and-drag for the buttons above (the filter chips' gesture, app.js)
  let lift = null, justDragged = 0;
  const host = $(F.ids.host);
  const items = () => [...host.querySelectorAll('[data-mv]')];
  const end = () => { if (!lift) return; clearTimeout(lift.timer); if (lift.ghost) lift.ghost.remove(); lift.el.classList.remove('lifted'); items().forEach(d => d.classList.remove('drop-l', 'drop-r')); document.body.classList.remove('chip-drag'); lift = null; };
  if (host) {
    host.addEventListener('pointerdown', e => {
      const el = e.target.closest('[data-mv]'); if (!el || e.button !== 0 || (F === GF.pc && PCMODE === 'raw')) return;
      end(); lift = {el, x: e.clientX, y: e.clientY, id: e.pointerId, on: false};
      lift.timer = setTimeout(() => {
        if (!lift) return; lift.on = true; el.classList.add('lifted'); document.body.classList.add('chip-drag');
        const r = el.getBoundingClientRect(); lift.dx = lift.x - r.left; lift.dy = lift.y - r.top;
        const g = el.cloneNode(true); g.removeAttribute('id'); g.classList.add('ghost'); g.style.left = r.left + 'px'; g.style.top = r.top + 'px'; g.style.width = r.width + 'px'; document.body.appendChild(g); lift.ghost = g;
      }, 300);
    });
    document.addEventListener('pointermove', e => {
      if (!lift || e.pointerId !== lift.id) return;
      if (!lift.on) { if (Math.hypot(e.clientX - lift.x, e.clientY - lift.y) > 8) end(); return; }   // moved before it lifted: a click or a scroll
      e.preventDefault();
      lift.ghost.style.left = (e.clientX - lift.dx) + 'px'; lift.ghost.style.top = (e.clientY - lift.dy) + 'px';
      items().forEach(d => d.classList.remove('drop-l', 'drop-r'));
      let best = null;
      items().filter(d => d !== lift.el).forEach(d => { const r = d.getBoundingClientRect(), cx = (r.left + r.right) / 2, dist = Math.hypot(e.clientX - cx, e.clientY - (r.top + r.bottom) / 2); if (!best || dist < best.dist) best = {d, dist, before: e.clientX < cx}; });
      lift.to = best; if (best) best.d.classList.add(best.before ? 'drop-l' : 'drop-r');
    }, {passive: false});
    const drop = e => {
      if (!lift || (e && e.pointerId !== lift.id)) return;
      let moved = false;
      if (lift.on) {
        justDragged = Date.now();
        if (lift.to) { const k = lift.el.dataset.mv, ord = gmOrder(F).filter(x => x !== k), at = ord.indexOf(lift.to.d.dataset.mv); ord.splice(lift.to.before ? at : at + 1, 0, k); F.order = ord; grSave(F.p + 'gm-order', ord); moved = true; }
      }
      end();
      if (moved) grPaintTerms(F);
    };
    document.addEventListener('pointerup', drop); document.addEventListener('pointercancel', drop);
    host.addEventListener('click', e => { if (Date.now() - justDragged < 400 && e.target.closest('[data-mv]')) { e.stopPropagation(); e.preventDefault(); } }, true);   // the click that ends a drag opens nothing
  }
}
grDragInit(GF.pc);
const GT_Q = {};                                           // the search typed in each word button's list (kept while it is redrawn)
function grOpenTerms(cat, F = GF.pc) {
  const L = grTermList(cat), G = F.gts, off = new Set(G.off[cat] || []), side = G.side[cat] || 'either', within = G.within[cat] || 'any';
  const cards = Object.entries((GR.doc && GR.doc.cards) || {});
  const noneN = cards.filter(([, c]) => !grCardTerms(c, cat, side).length).length;
  const confTag = v => v === 'likely' ? ' <span class="gtconf" title="likely: one reference, or Claude’s judgment - not confirmed yet">?</span>' : v === 'uncertain' ? ' <span class="gtconf bad" title="uncertain: the references disagree">??</span>' : '';
  const row = (name, conf, pcN, clN, catN, where, left, authN) => '<div class="gtrow"><label><input type="checkbox" data-t="' + esc(name) + '"' + (off.has(name) ? '' : ' checked') + '> <span class="gtname" data-t="' + esc(name) + '">' + esc(name) + '</span>' + confTag(conf) + '</label>' +
    '<span class="gtn">' + (name === '(none)' ? '×' + pcN + ' cards' : 'PC ×' + pcN + ' · CL ×' + clN + ' · PC Cert ×' + (authN || 0) + (catN ? ' · catalog ×' + catN.toLocaleString('en-US') : '')) + '</span>' +
    (name === '(none)' ? '' : '<button type="button" class="linkbtn gtsortb" data-t="' + esc(name) + '" data-l="' + esc(left || '') + '" title="Put this word under a category, say it means the same as another word, or mark it meaningless">Sort</button>' + grDecTag(name, left)) +
    (left && left.toLowerCase() !== String(name).toLowerCase() ? '<small class="dim">unknown words: <b>' + esc(left) + '</b></small>' : '') +
    (where ? '<small class="dim">' + esc(where) + '</small>' : '') + '<div class="gtsort" hidden></div><div class="gtcards" hidden></div></div>';
  $('btitle').textContent = cat + ' · ' + F.ids.title;
  $('bsub').innerHTML = (cat === 'Unidentified' ? 'Words seen on a card that the dictionary (card-data/data/dictionary/terms.csv) does not place yet, with where they were seen. ' : 'The words sorted as ' + cat + ' by the dictionary (card-data/data/dictionary/terms.csv). ') +
    'PC × / CL × / PC Cert × = graded cards whose PriceCharting / Card Ladder / grader side (what PSA / CGC say of the PC Cert slab) carries it; catalog × = PriceCharting [brackets] across every card. Tap a word to see its cards; untick to hide them; Sort to file it in the dictionary (it takes effect at the next site build).';
  // Select all / Deselect all / search (2026-10-29, Brett: "after clicking on any button ... there should be a select
  // all option, a deselect all option, and a search feature"): with a search typed, the two act on the words shown
  $('bbody').innerHTML = '<div class="gtsearch"><input type="search" id="gt-q" placeholder="Search these ' + L.length.toLocaleString('en-US') + ' words…" value="' + esc(GT_Q[cat] || '') + '"><button type="button" class="reset" id="gt-all">Select all</button><button type="button" class="reset" id="gt-none">Deselect all</button><span class="dim" id="gt-qn"></span></div>' +
    '<div class="gtctl"><span>Inside this button: <button type="button" class="zb' + (within === 'any' ? ' on' : '') + '" data-w="any">any</button><button type="button" class="zb' + (within === 'all' ? ' on' : '') + '" data-w="all">all</button><button type="button" class="help" data-h="g_within">?</button></span>' +
    '<span>Side: ' + ['either', 'pc', 'cl', 'auth', 'both'].map(x => '<button type="button" class="zb' + (side === x ? ' on' : '') + '" data-s="' + x + '" title="' + ({either: 'a card any side carries it on', pc: 'PriceCharting / TCGplayer', cl: 'Card Ladder', auth: 'the grader on the PC Cert slab (PSA’s cert record, or the description Card Hedge relays)', both: 'every side that has read the card carries it'})[x] + '">' + (x === 'pc' ? 'PC' : x === 'cl' ? 'CL' : x === 'auth' ? 'PC Cert' : x === 'both' ? 'all agree' : 'either') + '</button>').join('') + '<button type="button" class="help" data-h="g_side">?</button></span></div>' +
    (within === 'all' ? '<p class="dim">“all”: only cards that carry every ticked word - tick just the words a card must have.</p>' : '') +
    '<div class="gtlist">' + row('(none)', '', noneN, 0, 0, 'cards whose ' + (side === 'either' ? 'sides say' : side === 'both' ? 'sides agree on' : (side === 'auth' ? 'PC Cert' : side.toUpperCase()) + ' side says') + ' nothing here') +
    L.map(x => row(x[0], x[1], x[2], x[3], x[4], x[5], x[6], x[7])).join('') + '</div>' + '<datalist id="gt-dl"></datalist>' +
    '<div class="pickbtns"><button class="reset" id="gt-done">Done</button></div>';
  const body = $('bbody');
  body.querySelector('.gtlist').addEventListener('input', e => { const i = e.target; if (i.dataset.t == null) return; const o = new Set(G.off[cat] || []); if (i.checked) o.delete(i.dataset.t); else o.add(i.dataset.t); G.off[cat] = [...o]; grTermsChanged(F); });
  body.querySelector('.gtlist').addEventListener('click', e => {
    const sb = e.target.closest('.gtsortb'); if (sb) { grSortEditor(sb.closest('.gtrow'), sb.dataset.t, sb.dataset.l, cat); return; }
    const n = e.target.closest('.gtname'); if (!n) return; e.preventDefault();
    const box = n.closest('.gtrow').querySelector('.gtcards'); if (!box.hidden) { box.hidden = true; return; }
    const t = n.dataset.t, hits = cards.filter(([, c]) => t === '(none)' ? !grCardTerms(c, cat, side).length : grCardTerms(c, cat, 'either').includes(t));
    box.innerHTML = hits.length ? hits.slice(0, 80).map(([id, c]) => { const b = idRow.get(+id) || []; const sides = t === '(none)' ? '' : [grCardTerms(c, cat, 'pc').includes(t) ? 'PC' : '', grCardTerms(c, cat, 'cl').includes(t) ? 'CL' : '', grCardTerms(c, cat, 'auth').includes(t) ? 'PC Cert' : ''].filter(Boolean).join(' + ');
      return '<div><a href="https://www.pricecharting.com/game/' + id + '" target="_blank" rel="noopener">' + esc(b[1] || id) + '</a> <span class="dim">' + esc(String(b[2] || '').replace(/^Pokemon /, '')) + (sides ? ' · ' + sides : '') + '</span></div>'; }).join('') + (hits.length > 80 ? '<div class="dim">… ' + (hits.length - 80) + ' more</div>' : '')
      : '<div class="dim">No graded card carries it yet' + (t === '(none)' ? '' : ' - only PriceCharting’s catalog brackets') + '.</div>';
    box.hidden = false;
  });
  body.querySelector('.gtctl').addEventListener('click', e => { const b = e.target.closest('.zb'); if (!b) return; if (b.dataset.w) G.within[cat] = b.dataset.w; if (b.dataset.s) G.side[cat] = b.dataset.s; grTermsChanged(F); grOpenTerms(cat, F); });
  const shown = () => [...body.querySelectorAll('.gtrow')].filter(el => !el.hidden).map(el => el.querySelector('input[data-t]').dataset.t);
  const filter = () => {
    const q = (GT_Q[cat] = $('gt-q').value.trim()).toLowerCase(); let n = 0;
    body.querySelectorAll('.gtrow').forEach(el => { const t = el.querySelector('input[data-t]').dataset.t, left = (el.querySelector('.gtsortb') || {dataset: {}}).dataset.l || '';
      el.hidden = !!q && !(t.toLowerCase().includes(q) || left.toLowerCase().includes(q)); if (!el.hidden) n++; });
    $('gt-qn').textContent = q ? n.toLocaleString('en-US') + ' shown' : '';
  };
  $('gt-q').addEventListener('input', filter);
  filter();
  $('gt-all').addEventListener('click', () => { const s2 = new Set(shown()), o = (G.off[cat] || []).filter(x => !s2.has(x)); G.off[cat] = o; grTermsChanged(F); grOpenTerms(cat, F); });
  $('gt-none').addEventListener('click', () => { const o = new Set(G.off[cat] || []); shown().forEach(x => o.add(x)); G.off[cat] = [...o]; grTermsChanged(F); grOpenTerms(cat, F); });
  $('gt-done').addEventListener('click', () => $('bov').classList.remove('open'));
  $('bov').classList.add('open');
}
/* Sort (2026-10-28, Brett: "store them in a button for review ... figure out where they go, and which ones mean the same
   things"; "as we figure out the unidentified terms, we can update it accordingly"): the word (for an unidentified
   phrase, its unknown words - editable, so a single word can be filed), the category, optionally the word it means the
   same as, where it may match, and a note. Sent to the collector (type 'gterm'), which keeps it; the site workflow's
   graded_answers.py files it into card-data/data/dictionary/terms.csv (confirmed, basis Brett) and decisions.csv, and
   the next graded.bin is read with it. Echoed here (GTDEC) until then. */
function grSortEditor(rowEl, name, left, cat) {
  const box = rowEl.querySelector('.gtsort'); if (!box.hidden) { box.hidden = true; return; }
  const d = GTDEC[String(left || name).toLowerCase()] || GTDEC[String(name).toLowerCase()] || {};
  let pick = d.cat || (cat === 'Unidentified' ? '' : cat);
  const canon = (GR.doc && GR.doc.canon) || {};
  const fillDl = c => { const dl = $('gt-dl'); if (!dl) return; const names = new Set((canon[c] || []).concat(grTermList(c).map(x => x[0]))); dl.innerHTML = [...names].sort((a, b) => a.localeCompare(b)).map(x => '<option value="' + esc(x) + '">').join(''); };
  box.innerHTML = '<div class="gtsrow"><span class="lab">Word</span><input class="gts-term" value="' + esc(d.term || (cat === 'Unidentified' && left ? left : name)) + '" title="The word to file - for a phrase, its unknown words; edit it to file just one"></div>' +
    '<div class="gtsrow"><span class="lab">Put it under</span>' + GT_SORT_CATS.map(c => '<button type="button" class="zb' + (c === pick ? ' on' : '') + '" data-c="' + c + '">' + (c === 'Unidentified' ? 'Unsorted' : c) + '</button>').join('') + '</div>' +
    '<div class="gtsrow"><span class="lab">Same as</span><input class="gts-same" list="gt-dl" value="' + esc(d.same || '') + '" placeholder="(empty: it is its own name)" title="Another word it means the same thing as - the dictionary then files it under that name"></div>' +
    '<div class="gtsrow"><span class="lab">Matches</span><select class="gts-where"><option value="">as now (anywhere, for a new word)</option><option value="any">anywhere in the text</option><option value="set">only inside a set name</option><option value="exact">only as the whole bracket / variation</option></select></div>' +
    '<div class="gtsrow"><span class="lab">Note</span><input class="gts-note" value="' + esc(d.note || '') + '" placeholder="why (optional, kept with it)"></div>' +
    '<div class="gtsrow"><button type="button" class="tbtn gts-save">Save</button><button type="button" class="linkbtn gts-cancel">Cancel</button><span class="dim gts-msg"></span></div>';
  if (d.where) box.querySelector('.gts-where').value = d.where;
  fillDl(pick || cat);
  box.hidden = false;
  box.querySelectorAll('.zb[data-c]').forEach(b => b.addEventListener('click', () => { pick = b.dataset.c; box.querySelectorAll('.zb[data-c]').forEach(x => x.classList.toggle('on', x === b)); fillDl(pick); }));
  box.querySelector('.gts-cancel').addEventListener('click', () => { box.hidden = true; });
  box.querySelector('.gts-save').addEventListener('click', async () => {
    const msgEl = box.querySelector('.gts-msg'), term = box.querySelector('.gts-term').value.replace(/\s+/g, ' ').trim();
    if (!term) { msgEl.textContent = 'Type the word to file.'; return; }
    if (!pick) { msgEl.textContent = 'Pick where it goes.'; return; }
    const rec = {term: term.slice(0, 120), cat: pick, same: box.querySelector('.gts-same').value.replace(/\s+/g, ' ').trim().slice(0, 120),
      where: box.querySelector('.gts-where').value, note: box.querySelector('.gts-note').value.trim().slice(0, 500), ph: String(name).slice(0, 200), t: Date.now()};
    GTDEC[term.toLowerCase()] = Object.assign({}, rec, {sent: false}); gtdSave();
    msgEl.textContent = 'Saving…';
    let ok = true;
    try { await alSend(Object.assign({type: 'gterm'}, rec)); } catch (e) { ok = false; }
    GTDEC[term.toLowerCase()].sent = ok; gtdSave();
    const old = rowEl.querySelector('.gtdec'); if (old) old.remove();
    rowEl.querySelector('.gtsortb').insertAdjacentHTML('afterend', grDecTag(name, term));
    msgEl.textContent = ok ? 'Saved. It is filed in the dictionary at the next site build.' : 'Kept in this browser; the collector could not be told yet - Save again later.';
    if (ok) setTimeout(() => { box.hidden = true; }, 1200);
  });
}
const grTermsClick = F => e => {
  const hb = e.target.closest('button.help'); if (hb) { e.stopPropagation(); openHelp(hb.dataset.h); return; }   // drawn here, after help.js bound the static ones
  const k = (e.target.closest('[data-mv]') || {dataset: {}}).dataset.mv;
  if (k === 'flags') { F.flag = !F.flag; grSave(F.p + 'gflagonly', F.flag); grTermsChanged(F); return; }
  if (k === 'unsure') { F.unsure = !F.unsure; grSave(F.p + 'gunsureonly', F.unsure); grTermsChanged(F); return; }
  if (k === 'authread') { F.authread = !F.authread; grSave(F.p + 'gauthread', F.authread); grTermsChanged(F); return; }
  if (k === 'clread') { F.clread = GCL_NEXT.gclread[F.clread] || 'both'; grSave(F.p + 'gclread', F.clread); grTermsChanged(F); return; }
  if (k === 'clmatch') { F.clmatch = GCL_NEXT.gclmatch[F.clmatch] || 'both'; grSave(F.p + 'gclmatch', F.clmatch); grTermsChanged(F); return; }
  const b = e.target.closest('.gtb'); if (b && b.dataset.cat) { grOpenTerms(b.dataset.cat, F); return; }
  const a = e.target.closest('.zb[data-a]'); if (a) { F.gts.across = a.dataset.a; grTermsChanged(F); }
};
if ($('gm-terms')) $('gm-terms').addEventListener('click', grTermsClick(GF.pc));

/* ---- Only show raw / Only show graded (one or the other, or neither = both) ---- */
function grNote() {
  const n = $('gm-note'); if (!n) return;
  grMeta();
  if (PCMODE === 'raw') { n.textContent = ''; return; }
  n.innerHTML = GR.err ? '<span class="warn">' + esc(GR.err) + '</span>' : !GR.doc ? 'Loading the graded data…' : grPhoneNote();
}
function grPhoneNote() {                                    // the phone version's line (2026-12-09)
  if (GR.slim) return 'Phone version: the ' + GR.rows.length.toLocaleString('en-US') + ' rows with a Card Ladder price, of ' + (GR.slim.rows || 0).toLocaleString('en-US') +
    ' - the whole data is too big for a phone. Review loads a card in whole. <button type="button" class="linkbtn" id="gr-full-on" title="Read every row on this phone too - a phone may close the page">Load everything</button>';
  if (PHONE && GR_FULL) return 'Everything loaded on a phone - if the page closes itself, <button type="button" class="linkbtn" id="gr-full-off">go back to the phone version</button>.';
  return '';
}
document.addEventListener('click', e => { if (e.target.id === 'gr-full-on') grSetFull(true); else if (e.target.id === 'gr-full-off') grSetFull(false); });
/* The line under the tabs (2026-10-29, Brett: "this part should change in the price chart only graded page ... it says 43
   thousand cards but only see 1000 graded so far"): in the graded and the both views it describes the graded data.
   Since 2026-10-30 every PriceCharting card with graded data has rows; the line says how far Card Ladder has got. */
function grMeta() {
  const m = $('meta-pc'); if (!m) return;
  if (m.dataset.orig == null) m.dataset.orig = m.textContent;
  if (PCMODE === 'raw' || !GR.doc) { m.textContent = m.dataset.orig; return; }
  const nc = Object.keys(GR.doc.cards).length, nr = GR.rows.length, raw = (typeof DATA !== 'undefined' ? DATA.length : 0), k = GR.doc.cls, f = n => (n || 0).toLocaleString('en-US');
  m.textContent = 'Graded data built ' + GR.doc.built + ' · ' + f(nr) + ' graded rows (one per card per PSA / CGC grade) on ' + f(nc) + ' cards' + (GR.slim ? ' (phone version, of ' + f(GR.slim.rows) + ' rows on ' + f(GR.slim.cards) + ' cards)' : '') +
    (k ? ' · Card Ladder read for ' + f(k.read) + ', pending ' + f(k.pending) + (k.nomatch ? ', no match ' + f(k.nomatch) : '') : ' matched to Card Ladder') +
    (PCMODE === 'all' ? ', with all ' + f(raw) + ' raw cards' : '') + ' · prices from PriceCharting and Card Ladder (USD)';
}
function grPaintGrades(F = GF.pc) { const b = $(F.ids.gn); if (b) b.textContent = '(' + F.gsel.size + ')'; }
function grShowMode() {
  const raw = PCMODE === 'raw', g = PCMODE === 'graded', all = PCMODE === 'all';
  $('gm-raw').classList.toggle('on', raw || all); $('gm-raw').setAttribute('aria-pressed', raw || all);   // both lit: raw and graded together
  $('gm-g').classList.toggle('on', g || all); $('gm-g').setAttribute('aria-pressed', g || all);
  $('pcv-raw').hidden = !raw; $('pcv-g').hidden = !g; $('pcv-a').hidden = !all;
  grNote(); grPaintGrades(); grPaintTerms();
  if (!raw) grLoad().then(() => { grPaintAllTerms(); if (tables.pcg && !$('pcv-g').hidden) { tables.pcg.resync(); tables.pcg.apply(); } if (tables.pca && !$('pcv-a').hidden) { GR.allRows = null; tables.pca.resync(); tables.pca.apply(); } });
}
function grSetMode(m) { PCMODE = m; grSave('pc-mode', m); grShowMode(); }
$('gm-raw').addEventListener('click', () => grSetMode(PCMODE === 'raw' ? 'all' : 'raw'));
$('gm-g').addEventListener('click', () => grSetMode(PCMODE === 'graded' ? 'all' : 'graded'));

/* ---- the Grading button: which grades and graders the graded rows show ---- */
function grOpenGrades(F = GF.pc) {
  const gk = grGK(), col = g => gk.filter(k => k.startsWith(g + '|')), S = F.gsel;
  const box = k => '<label><input type="checkbox" data-gk="' + k + '"' + (S.has(k) ? ' checked' : '') + '> ' + esc(grLabel(k)) + '</label>';
  $('btitle').textContent = 'Grading · ' + (F === GF.pc ? 'PriceCharting' : F.ids.title);
  $('bsub').textContent = F === GF.pc ? 'Tick the grades to show as graded rows (one row per card per grade). Remembered in this browser; the graded and both views use the same ticks.'
    : 'Tick the grades to list (one row per card per grade). This page’s own ticks, apart from the PriceCharting tab’s; remembered in this browser.';
  $('bbody').innerHTML = '<div class="gtsearch"><input type="search" id="gp-q" placeholder="Search grades… (e.g. psa 10, 9.5, pristine)"><button type="button" class="reset" id="gp-all">Select all</button><button type="button" class="reset" id="gp-none">Deselect all</button><span class="dim" id="gp-qn"></span></div>' +
    '<div class="gpick"><div><h4>PSA</h4>' + col('psa').map(box).join('') + '<button type="button" class="reset gp-grp" data-g="psa"></button></div><div><h4>CGC</h4>' + col('cgc').map(box).join('') + '<button type="button" class="reset gp-grp" data-g="cgc"></button></div></div>' +
    '<div class="pickbtns"><button class="reset" id="gp-done">Done</button></div>';
  // one button under each grader's list (2026-11-05, Brett): Select all, or Deselect all once every grade shown there is ticked
  const grpKeys = g => [...$('bbody').querySelectorAll('.gpick label')].filter(l => !l.hidden).map(l => l.querySelector('input').dataset.gk).filter(k => k.startsWith(g + '|'));
  const grpPaint = () => $('bbody').querySelectorAll('.gp-grp').forEach(b => { const ks = grpKeys(b.dataset.g), all = ks.length && ks.every(k => S.has(k)); b.textContent = (all ? 'Deselect all ' : 'Select all ') + b.dataset.g.toUpperCase(); b.dataset.all = all ? '1' : ''; });
  const sync = () => { $('bbody').querySelectorAll('.gpick input').forEach(i => { i.checked = S.has(i.dataset.gk); }); grpPaint(); };
  const changed = () => { grSave(F.p + 'pcg-grades', [...S]); grPaintGrades(F); F.apply(); grpPaint(); };
  $('bbody').querySelector('.gpick').addEventListener('input', e => { const i = e.target; if (!i.dataset.gk) return; if (i.checked) S.add(i.dataset.gk); else S.delete(i.dataset.gk); changed(); });
  const shownG = () => [...$('bbody').querySelectorAll('.gpick label')].filter(l => !l.hidden).map(l => l.querySelector('input').dataset.gk);
  $('gp-q').addEventListener('input', () => { const q = $('gp-q').value.trim().toLowerCase(); let n = 0;
    $('bbody').querySelectorAll('.gpick label').forEach(l => { l.hidden = !!q && !l.textContent.toLowerCase().includes(q); if (!l.hidden) n++; });
    $('gp-qn').textContent = q ? n + ' shown' : ''; grpPaint(); });
  $('bbody').querySelectorAll('.gp-grp').forEach(b => b.addEventListener('click', () => { const ks = grpKeys(b.dataset.g); ks.forEach(k => { if (b.dataset.all) S.delete(k); else S.add(k); }); sync(); changed(); }));
  grpPaint();
  $('gp-all').addEventListener('click', () => { shownG().forEach(k => S.add(k)); sync(); changed(); });
  $('gp-none').addEventListener('click', () => { shownG().forEach(k => S.delete(k)); sync(); changed(); });
  $('gp-done').addEventListener('click', () => $('bov').classList.remove('open'));
  $('bov').classList.add('open');
}
$('gm-grades').addEventListener('click', () => grOpenGrades(GF.pc));

/* ---- a renamed header renames its filter chip too, on every tab (2026-10-28, Brett: "if I change the name of a
   column header, then the toggles within the column button and filter button should change as well"). The Columns
   picker already reads the header's own text; the chips kept the label they were built with. ---- */
function grSyncChips() {
  for (const id in tables) {
    const box = $('ranges-' + id); if (!box) continue;
    box.querySelectorAll('.range').forEach(div => {
      const inp = div.querySelector('input[id^="min"], input[id^="max"]'); if (!inp) return;
      const k = inp.id.replace(/^(min|max)/, '').replace('-' + id, ''), lbl = div.querySelector('.lbl'); if (!lbl || !/^\d+$/.test(k)) return;
      const t = tables[id], root = (GR_TABLES[id] && GR_TABLES[id].root) || (typeof FV_TABLES !== 'undefined' && FV_TABLES[id] && FV_TABLES[id].root) || '#p-' + id;
      const th = document.querySelector(root + ' thead tr:last-child th[data-k="' + k + '"]'); if (!th) return;
      if (lbl.dataset.orig == null) lbl.dataset.orig = lbl.textContent;
      const tn = [...th.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()), now = tn ? tn.textContent.trim() : '';
      const renamed = th.dataset.on != null && now && now !== th.dataset.on;
      const want = renamed ? now : lbl.dataset.orig;
      if (lbl.textContent !== want) lbl.textContent = want;
      if (t) {}
    });
  }
}
{ const an = applyNames; applyNames = function () { an.apply(this, arguments); grSyncChips(); }; }
grSyncChips();

/* ---- more rows as the page nears the bottom (the tab's own scroll loader knows only the raw table) ---- */
window.addEventListener('scroll', () => {
  if ($('p-pc').hidden || PCMODE === 'raw' || document.documentElement.classList.contains('ovsolo')) return;
  const id = PCMODE === 'graded' ? 'pcg' : 'pca', t = tables[id];
  if (t && !$('more-' + id).hidden && window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 900) t.renderMore();
}, {passive: true});
{ const rb = rebuildLive; rebuildLive = function () { const out = rb.apply(this, arguments); if (PCMODE === 'all' && tables.pca && GR.doc) { GR.allRows = null; tables.pca.apply(true); } return out; }; }

/* ---- Series and Era: Card Ladder's, for every card with a Card Ladder page (2026-11-20, Brett: "I would only like to
   reference ... cert data specified from card ladder, or alternatively, what card ladder said on its website itself";
   "it doesn't need to be matched to PC because we're just using CL"). graded_site.py / graded_terms.cl_fill: cards[id]
   .ser[1] / .era[1], and .sf = where the series came from - t the set table (card-data dictionary/cl_set_series.csv:
   Card Ladder's set name -> series), w Card Ladder's own words, c the page of its CL cert. The era is the series' era. */
function grSerFrom(c) {
  if (!c || !c.cl) return '';                                 // no Card Ladder page read for the card
  const set = c.cl[2] || '', ser = (c.ser || [])[1] || '', q = set ? ' (“' + set + '”)' : '';
  const why = c.sf === 't' ? 'the set table, by Card Ladder’s set name' + q : c.sf === 'c' ? 'the page of the card’s CL cert' : 'Card Ladder’s own words: its set name' + q + ', variation or cert lookups';
  if (!ser) return c.sf === 't' ? 'Card Ladder’s set' + q + ' is in no series - not a Pokemon TCG set.' : 'Card Ladder’s set' + q + ' names no series and has no row in the set table - not a Pokemon TCG set (Topps, Burger King …), or a set still to be added.';
  const qm = !/\?/.test(ser) ? '' : c.sf === 't' ? ' A ? = placed by judgment: a promo or yearly product by when it came out, or a Japanese set by its English counterpart.'
    : ' A ? = the dictionary takes an abbreviation in the name (SM, SWSH, SV …) for the series.';
  return 'Card Ladder’s series, from ' + why + '.' + qm;
}
/* ---- the Review button: is Card Ladder's card the same card as PriceCharting's? ---- */
const GR_REASONS = ['set mismatch', 'name mismatch', 'number mismatch', 'variant mismatch', 'language', 'other'];
function grRowOfKey(key) { const [c, gk] = key.split('|').length > 2 ? [key.split('|')[0], key.split('|').slice(1).join('|')] : key.split('|'); return GR.rows.find(r => String(r[0]) === c && r[50] === gk); }
async function grMark(r, patch) {
  const key = r[0] + '|' + r[50], t = Date.now(), cur = Object.assign({}, GMARKS[key] || {}, patch, {t});
  GMARKS[key] = cur; grSave('gmarks', GMARKS);
  if ('v' in patch) r[41] = patch.v; if ('reason' in patch) r[42] = patch.reason || null;
  grPaintAllTerms();                                       // the ⚑ Flags and Unsure counts on every graded button bar (2026-11-05, Brett: "it stays as Flag (0)")
  let sent = true;
  try { await alSend({type: 'gmark', t, c: r[0], g: r[50], p: r[49], v: cur.v === undefined ? null : cur.v, reason: cur.reason || null, note: cur.note || null}); } catch (e) { sent = false; }
  if (tables.pcg) tables.pcg.apply(true); if (tables.pca && PCMODE === 'all') tables.pca.apply(true);
  if (tables.fcg) tables.fcg.apply(true);
  return sent;
}
async function grMarkCard(cid, val) {                       // Review: Same card / Not the same card / withdraw, for the whole card
  const t = Date.now(), c = ((GR.doc && GR.doc.cards) || {})[String(cid)] || {};
  GMARKS[cid + '|card'] = {v: val, t, p: c.pid || ''}; grSave('gmarks', GMARKS);
  for (const r of GR.rows) if (r[0] === cid) r[41] = val;
  grRebuildCard(cid);
  let sent = true;
  try { await alSend({type: 'gmark', t, c: cid, g: 'card', p: c.pid || '', v: val, reason: null, note: null}); } catch (e) { sent = false; }
  grPaintAllTerms();
  if (tables.pcg) tables.pcg.apply(true); if (tables.pca && PCMODE === 'all') tables.pca.apply(true);
  if (tables.fcg) tables.fcg.apply(true);
  return sent;
}
let GR_RV_KEY = null;                                      // the Review on view (the shell draws it again once the pictures' table is in)
function grOpenReview(key) {
  const cid0 = +String(key).split('|')[0];
  if (GR.slim && !grIsFull(cid0) && !GR_DET_FAIL.has(cid0)) {   // the phone version: the card in whole first (grDetail)
    $('btitle').textContent = 'Review'; $('bsub').textContent = ''; $('bbody').innerHTML = '<p class="dim">Loading this card’s details…</p>'; $('bov').classList.add('open');
    grDetail(cid0).then(() => grOpenReview(key), e => { grOpenReview(key); const b = $('bsub'); if (b) b.insertAdjacentHTML('afterbegin', '<span class="warn">Could not load this card in whole (' + esc(e.message) + ') - pictures and population history are missing. </span>'); });
    return;
  }
  const r = grRowOfKey(key); if (!r) return;
  const c = (GR.doc.cards || {})[String(r[0])] || {}, cl = c.cl || [], base = idRow.get(r[0]) || [];
  const pcu = pcPicture(r[0]), pcPage = 'https://www.pricecharting.com/game/' + r[0];
  GR_RV_KEY = key;
  if (!pcu && SHELL && !LIVE.data) shellPictures().then(ok => {   // the shell has no live file: the pictures' table first, then this Review again with its picture (or the collector is asked)
    if (GR_RV_KEY !== key || !$('bov').classList.contains('open')) return;
    if (ok && pcPicture(r[0])) grOpenReview(key); else pcAsk(r[0]);
  });
  else if (!pcu) pcAsk(r[0]);
  // Card Ladder's picture of a slab of THIS grade only (2026-10-29, Brett: the picture, its cert and its link must not
  // be another grade's): none of this grade -> no picture, never the page's main picture of some other slab
  const clu = GR_CL_IMG((c.imgs || {})[r[50]]), clPage = grClUrl(c.pid);
  const fact = (lab, val, sub) => '<span class="lab">' + lab + '</span><b>' + val + '</b>' + (sub ? '<small>' + sub + '</small>' : '');
  const row = (l, rr, a, x) => '<div class="rrow r4"><div>' + (l || '') + '</div><div>' + (rr || '') + '</div><div>' + (a || '') + '</div><div>' + (x || '') + '</div></div>';
  const v = r[41], mk = GMARKS[key] || {};
  const year = s => s ? String(s).slice(0, 4) : '<span class="dim">unknown</span>';
  const tcg = c.tcg ? '<a href="https://www.tcgplayer.com/product/' + esc(c.tcg) + '" target="_blank" rel="noopener">' + esc(c.tcg) + '</a>' : '<span class="dim">none</span>';
  const idl = r[27] ? '<a href="' + esc(r[28]) + '" target="_blank" rel="noopener">' + esc(r[27]) + '</a>' : '<span class="dim">none</span>';
  // the Auth side: what the grader says (PSA's cert record, or GemRate's description via Card Hedge)
  const A = (c.a || {})[String(r[26]).toLowerCase()], S = r[70], afc = (A && A.fc) || {};
  const certUrl = r[27] && !/spec/.test(r[27]) ? r[28] : '';
  const amk = f => afc[f] === 'mismatch' ? 'bad' : '';
  const aw = v => '<span class="dim">' + esc(v) + '</span>';
  const av = v => A ? (v ? esc(v) : '<span class="dim">none</span>') : aw(r[56]);
  const aSub = A ? (A.src === 'pg' ? esc(r[26]) + '’s own cert page, as you read it (' + esc(r[26] + ' ' + A.cert) + (A.read ? ', ' + esc(A.read) : '') + ')'
    : A.src === 'psa' ? 'PSA’s cert record (' + esc(r[26] + ' ' + A.cert) + ')' : 'GemRate’s description via Card Hedge (' + esc(r[26] + ' ' + A.cert) + ')') : esc(GR_AST_TIP[r[56]] || '');
  const sOk = S && S[0] === 'ok', sWord = sOk ? '' : (S ? (S[0] === 'nf' ? 'not found' : 'not read') : 'no ' + r[25] + ' slab read');
  // THE CL CERT COLUMN (2026-11-20, Brett: "may we add an additional column, but this time for CL cert. Some of the CL
  // certs have yet to be read ... they have to be updated accordingly after they're read and the results are in"): the
  // slab on Card Ladder's picture of this grade (r[83] / r[84], cl_certs.js) as its grader's page says - r.clx, the page
  // Brett's reader read (clcerts.py, once a day; each site build shows the new ones). Until then each cell says why not.
  const X4 = r[75] === 'pending' || r[75] === 'no match' ? null : r.clx;
  const x4w = r[75] === 'pending' || r[75] === 'no match' ? r[75] : !r[84] ? (r[83] || 'none') : X4 ? '' : 'not looked up';
  const x4tip = w => w === 'pending' ? 'Card Ladder’s page for this card is not read yet.' : w === 'no match' ? 'No Card Ladder page for this card.'
    : w === 'not looked up' ? 'Your reader has not read this cert’s page yet (card_ladder_cert.csv) - it fills in after the next site build once it is read.' : GR_CLC_TIP[w] || '';
  const x4bad = f => X4 && X4[14] === 'mismatch' && (X4[15] || []).includes(f) ? 'bad' : '';
  const x4v = v => X4 ? (v ? esc(v) : '<span class="dim">none</span>') : aw(x4w);
  const x4Sub = X4 ? esc(r[26]) + '’s own cert page, as you read it (' + esc(r[83]) + (X4[13] ? ', ' + esc(X4[13]) : '') + ')' : esc(x4tip(x4w));
  $('btitle').textContent = r[1] + ' — ' + String(r[2] || '').replace('Pokemon ', '') + ' · ' + r[25];
  $('bsub').innerHTML = 'Is Card Ladder’s card the same card PriceCharting shows? ' + (v === 1 ? '<b class="up">You said: same card.</b>' : v === 0 ? '<b class="down">You said: not the same card.</b>' : '') +
    (c.st && c.st !== 'review' ? ' <span class="dim">Matched: ' + esc(c.st) + (c.by ? ' (' + esc(c.by) + ')' : '') + '</span>' : '');
  // the Flag is its own thing now (2026-10-29, Brett: "should have its own flag button that is separate"): set in the
  // Flag column; Review only says whether the row carries one
  let h = r[42] ? '<div class="gflagnote">⚑ Your flag on this row: <b>' + esc(r[42]) + '</b>' + (mk.note ? ' - ' + esc(mk.note) : '') + ' <span class="dim">(change it in the Flag column)</span></div>' : '';
  // the match in doubt, at the top (2026-10-29, Brett: "this unsure match warning label should appear in the top of the review")
  const uR = grUnsure(r), wR = grWrong(r);
  if (uR || wR || v === 0) h = '<div class="rvmatch' + (v === 0 ? ' not' : wR ? ' wrong' : '') + '">' +
    (v === 0 ? '<b class="down">You said: not the same card.</b> Its rows stay listed with “no match” on the Card Ladder side (the page below is not used for them); answer Same card to bring it back. '
      : (wR ? '<span class="gwrong">likely wrong match</span> ' : '') + (uR ? '<span class="gunsure">unsure match</span> ' : '')) +
    '<button type="button" class="help" data-h="g_match">?</button><small>' + esc((uR ? 'The automatic matcher was not sure Card Ladder’s card is PriceCharting’s card (“review” only means a person should check it; nothing is sent anywhere). ' : '') + grMcText(c)) + '</small></div>' + h;
  h += '<div class="rvpair">' +
    '<div class="rvside"><h4>PriceCharting <a href="' + pcPage + '" target="_blank" rel="noopener">↗</a></h4>' +
      (pcu ? '<a href="' + pcPage + '" target="_blank" rel="noopener"><img class="rvpic" src="' + esc(pcu) + '" alt="PriceCharting picture: click to open their page"></a>'
           : '<div class="rvbox"><a href="' + pcPage + '" target="_blank" rel="noopener">See the picture on PriceCharting</a><small>being fetched now — it appears here within a minute or two</small></div>') + '</div>' +
    '<div class="rvside"><h4>Card Ladder ' + (clPage ? '<a href="' + esc(clPage) + '" target="_blank" rel="noopener">↗</a>' : '') + '</h4>' +
      (clu ? '<a href="' + esc(clu) + '" target="_blank" rel="noopener"><img class="rvpic" src="' + esc(clu) + '" alt="Card Ladder’s picture of a ' + esc(r[25]) + ' slab: click to open it full size"></a><small class="dim">a ' + esc(r[25]) + ' slab from a sale Card Ladder recorded - another copy of the same grade, so its cert is its own</small>'
        : '<div class="rvbox"><span class="dim">none</span><small>Card Ladder has no picture of a ' + esc(r[25]) + ' slab of this card</small></div>') + '</div>' +
    '<div class="rvside"><h4>' + esc(r[26]) + ' (PC Cert) ' + (certUrl ? '<a href="' + esc(certUrl) + '" target="_blank" rel="noopener">↗</a>' : '') + '</h4>' +
      (A && A.ch && A.ch.image ? '<a href="' + esc(certUrl || A.ch.image) + '" target="_blank" rel="noopener"><img class="rvpic" src="' + esc(A.ch.image) + '" alt="Card Hedge’s picture of the card it matched to the cert"></a><small class="dim">Card Hedge’s picture of the card it matched to ' + esc(r[26] + ' ' + A.cert) + '</small>'
        : '<div class="rvbox">' + (certUrl ? '<a href="' + esc(certUrl) + '" target="_blank" rel="noopener">Open the cert on ' + esc(r[26]) + '’s site</a>' : '') + '<small>' + esc(A ? 'no picture from the cert lookups' : GR_AST_TIP[r[56]] || 'no slab read') + '</small></div>') + '</div>' +
    '<div class="rvside"><h4>' + esc(r[26]) + ' (CL Cert) ' + (r[84] ? '<a href="' + esc(r[84]) + '" target="_blank" rel="noopener">↗</a>' : '') + '</h4>' +
      '<div class="rvbox">' + (r[84] ? '<a href="' + esc(r[84]) + '" target="_blank" rel="noopener">Open the cert on ' + esc(r[26]) + '’s site</a>' : '') +
      '<small>' + (r[84] ? esc(r[83]) + ': the slab on Card Ladder’s picture' + (X4 ? ', its page read ' + esc(X4[13] || '') : ' - its page is not read yet') : esc(x4tip(x4w) || x4w)) + '</small></div></div></div>';
  // the field checks (graded_site.py): red = PC and CL disagree, amber = one side says nothing
  const mk2 = f => { const x = grFC(c, f); return x === 'mismatch' ? 'bad' : x === 'pc_none' || x === 'cl_none' ? 'amber' : ''; };
  const factc = (lab, val, sub, cls) => '<span class="lab">' + lab + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + val + '</b>' + (sub ? '<small>' + sub + '</small>' : '');
  const none = '<span class="dim">none</span>';
  const pg = (c.pg || {})[r[50]], gl = r[25];
  const gDiffR = !!r[71] && !!r[72] && !grSameGrade(r[71], r[72]);
  let ngB = 'not read', ngS = /\./.test(gl) || /Pristine|Perfect/.test(gl) ? 'PriceCharting’s population has no ' + esc(gl) + ' line' : 'no population read for this card yet';
  if (pg) {
    if (pg[4] != null) { ngB = (pg[4] >= 0 ? '' : '−') + Math.abs(pg[4]).toLocaleString('en-US'); ngS = 'last month: ' + esc(gl) + ' population at month end vs the month before (PriceCharting’s page)'; }
    else if (pg[0] != null) { ngB = '+' + pg[0].toLocaleString('en-US'); ngS = 'since ' + esc(pg[1]) + ': ' + esc(gl) + ' population ' + (pg[3] - pg[0]).toLocaleString('en-US') + ' → ' + pg[3].toLocaleString('en-US') + ' (PriceCharting’s page; last month’s figure from Dec 1)'; }
    else { ngB = 'not yet'; ngS = 'first population read ' + esc(pg[1]) + ' (' + pg[3].toLocaleString('en-US') + ' ' + esc(gl) + ' slabs); the count starts with the next read'; }
  }
  const top = '<div class="rvtop"><button type="button" class="tbtn" id="grv-trend">Trend</button>' +
    '<div>' + factc('Number graded', ngB, ngS) + '</div>' +
    '<div>' + factc('PC to CL % difference (last month)', r[36] == null ? (gDiffR && r[6] != null && r[35] != null ? '<span class="down">not compared: PC is ' + esc(r[71]) + ', CL is ' + esc(r[72]) + '</span>' : '-') : fmtPct(r[36], true, 1), 'PC ' + fmtMoneyPlain(r[6]) + ' · CL ' + fmtMoneyPlain(r[35]) + ' (' + esc(grMonthName(r[17])) + '’s sales: PC Hodges–Lehmann, CL average)') + '</div></div>';
  h = h.replace('<div class="rvpair">', top + '<div class="rvpair">');
  const idSub = r[27] ? (/spec/.test(r[27]) ? 'no ' + esc(gl) + ' slab read yet: PSA’s page for the card (PSA asks you to sign in)' : 'a ' + esc(gl) + ' slab of this card, read off a PriceCharting sold-listing photo') : 'no ' + esc(gl) + ' slab read yet';
  const isGame = /^pokemon game( promo)?$/i.test(String(cl[2] || ''));
  // CL side: the slab Card Ladder's own cert lookup tied to this card (build_ids). Card Ladder needed ONE slab to find the
  // card's page, so that slab is one grade's; its prices are still per grade (Card Ladder's own sales of this row's grade).
  // Shown as this row's cert only when it IS this grade's slab (2026-10-29, Brett: "the cl cert id often times doesnt
  // match the pc cert id with respect to the grade ... its confusing")
  const clc = r[26] === 'CGC' ? c.ccert : c.pcert;
  const clCertUrl = n => (r[26] === 'CGC' ? 'https://www.cgccards.com/certlookup/' + encodeURIComponent(n) + '/' : 'https://www.psacard.com/cert/' + encodeURIComponent(n) + '/psa');
  const clcGk = clc ? Object.keys(c.certs || {}).find(k => k.startsWith(r[26].toLowerCase() + '|') && c.certs[k] === clc) : null;
  const clSame = !!clc && clcGk === r[50];
  const clCert = clSame ? '<a href="' + clCertUrl(clc) + '" target="_blank" rel="noopener">' + esc(r[26] + ' ' + clc) + '</a>'
    : clc ? '<span class="dim">no ' + esc(gl) + ' slab looked up</span>' : none;
  const clCertSub = (clSame ? 'the same ' + esc(gl) + ' slab as PriceCharting’s - Card Ladder’s cert lookup tied it to this card'
    : clc ? 'Card Ladder’s page for the card was found with ' + (clcGk ? 'a ' + esc(grLabel(clcGk)) : 'another') + ' slab (<a href="' + clCertUrl(clc) + '" target="_blank" rel="noopener">' + esc(clc) + '</a>); the price above is still Card Ladder’s own ' + esc(gl) + ' sales'
    : 'Card Ladder has no ' + esc(r[26]) + ' cert on file for this card') +
    (r[26] === 'PSA' ? (c.spec ? ' · PSA spec ' + esc(c.spec) : '') : (c.cgc ? ' · CGC number ' + esc(c.cgc) : ''));
  h += '<div class="rvrows">' +
    row(factc('Release year', year(base[4]), '', mk2('release')), factc('Release year', year(cl[1]), '', mk2('release')), factc('Release year', A ? year(A.year) : aw(r[56]), aSub, amk('release')),
        factc('Release year', X4 ? year(X4[6]) : aw(x4w), x4Sub, x4bad('year'))) +
    row(factc('Set name', base[2] ? esc(base[2]) : none), factc('Set name', cl[2] ? esc(cl[2]) : none, isGame ? 'PSA’s own name: Pokemon Game = 1999 Base Set' : ''), factc('Set name', av(A && A.set)), factc('Set name', x4v(X4 && X4[1]), '', x4bad('set'))) +
    row(factc('Card name', esc(base[1] || '')), factc('Card name', cl[4] ? esc(cl[4]) : none), factc('Card name', av(A && A.name), A ? 'language: ' + esc(A.lang || 'none') + (A.ls ? '' : ' (the grader names none)') : ''),
        factc('Card name', x4v(X4 && X4[0]), X4 ? 'language: ' + esc(X4[7] || 'none') : '', x4bad('name') || x4bad('language'))) +
    row(factc('Card / set number', esc(c.pn || 'none'), c.pnf ? 'from ' + esc(c.pnf) : '', mk2('number') || mk2('total')), factc('Card / set number', esc(c.cn || 'none'), c.cnf ? 'from ' + esc(c.cnf) : 'Card Ladder gives no number', mk2('number') || mk2('total')),
        factc('Card / set number', av(A && A.num), A ? 'graders print no set size' : '', amk('number')),
        factc('Card / set number', x4v(X4 && X4[2]), X4 ? 'graders print no set size' : '', x4bad('number'))) +
    row(factc('Rarity / finish', esc(grRF(c.pr, c.pf, c.ps)), 'rarity: ' + esc(c.prf || 'none') + ' · finish: ' + esc(c.pff || 'none'), mk2('rarity') || mk2('finish') || mk2('special')),
        factc('Rarity / finish', esc(grRF(c.cr, c.cf, c.cs)), 'Card Ladder’s own words (variation, name, set, its cert lookups); a ? = a word the dictionary only thinks it knows', mk2('rarity') || mk2('finish') || mk2('special')),
        factc('Rarity / finish', A ? esc(grRF(A.rar, A.fin, A.sp)) : aw(r[56]), A ? 'the grader’s own words, read with the dictionary' : '', amk('rarity') || amk('finish') || amk('special')),
        factc('Rarity / finish', X4 ? esc(grRF(X4[3], X4[4], X4[5])) : aw(x4w), X4 ? 'the grader’s own words, read with the dictionary' : '', x4bad('variety'))) +
    row(factc('Illustrator', c.pi ? esc(c.pi) : '<span class="dim">' + (c.pi === '' ? 'none' : 'not read') + '</span>',
          c.pi ? 'the Artist on TCGplayer’s product page' : c.pi === '' ? 'TCGplayer’s product page shows none' : esc(c.pif || 'TCGplayer’s product page; not read yet (each site build reads the new cards)')),
        factc('Illustrator', none, 'Card Ladder does not record it'), factc('Illustrator', none, 'PSA and CGC do not record it'), factc('Illustrator', none, 'PSA and CGC do not record it')) +
    row(factc('Series', (c.ser || [])[0] ? esc(c.ser[0]) : none, 'only where the text names it'), factc('Series', (c.ser || [])[1] ? esc(c.ser[1]) : none, esc(grSerFrom(c))),
        factc('Series', (c.ser || [])[2] ? esc(c.ser[2]) : A ? none : aw(r[56]), A ? 'only where the text names it' : '', amk('series')),
        factc('Series', X4 && X4[17] ? esc(X4[17]) : X4 ? none : aw(x4w), X4 ? 'only where the cert page names it' : '')) +
    row(factc('Era', (c.era || [])[0] ? esc(c.era[0]) : none, ''), factc('Era', (c.era || [])[1] ? esc(c.era[1]) : none, (c.era || [])[1] ? 'the era of its series' : ''), factc('Era', (c.era || [])[2] ? esc(c.era[2]) : A ? none : aw(r[56]), '', amk('era')), factc('Era', X4 && X4[18] ? esc(X4[18]) : X4 ? none : aw(x4w), X4 && X4[18] ? 'the era of that series' : '')) +
    row(fact('PC sold last month', r[16] == null ? '-' : r[16], r[25] + ', the sales PriceCharting recorded'), fact('CL sold last month', r[37] == null ? '-' : r[37], r[25] + ', every sale Card Ladder recorded'), '') +
    row(factc('Grade and grader', r[71] ? esc(r[71]) : none, r[71] ? 'from ' + esc(GR_PCG_FROM[r[73]] || 'PriceCharting') : 'PriceCharting has no ' + esc(r[25]), gDiffR ? 'bad' : ''),
        factc('Grade and grader', r[72] ? esc(r[72]) : none, r[72] ? 'from ' + esc(GR_CLG_FROM[r[74]] || 'Card Ladder') : 'Card Ladder has no ' + esc(r[25]), gDiffR ? 'bad' : ''), fact('Grade on the slab', sOk ? esc(S[1] || 'none') : aw(sWord), sOk && (S[5] === 'psa' || (S[5] === 'pg' && r[26] === 'PSA')) ? 'label type: ' + esc(S[2] || 'none') : sOk && S[5] === 'pg' ? 'CGC’s page shows no label type' : sOk ? 'from Card Hedge (GemRate); no label type' : ''),
        fact('Grade on the slab', X4 ? esc(X4[8] || 'none') : aw(x4w), X4 ? (r[26] === 'PSA' ? 'label type: ' + esc(X4[9] || 'none') : 'CGC’s page shows no label type') : '')) +
    row(fact('Grade price', r[6] != null ? fmtMoneyPlain(r[6]) : (r[69] || [])[2] === 'not_read' ? '<span class="dim">not read</span>' : '<span class="dim">none</span>', esc(grPc1Title(r)) + (r[67] != null ? ' · today ' + fmtMoneyPlain(r[67]) : '')), fact('Grade price', fmtMoneyPlain(r[35]), 'Card Ladder’s average of its ' + esc(gl) + ' sales in ' + esc(grMonthName(r[17])) + (r[68] != null ? ' · its value today ' + fmtMoneyPlain(r[68]) : '') + (r[46] != null ? ' · last sold ' + fmtMoneyPlain(r[46]) : '')),
        fact('Card Hedge’s card', A && A.ch ? esc([A.ch.player, A.ch.set, A.ch.number ? '#' + A.ch.number : '', A.ch.variant].filter(Boolean).join(' · ')) : aw(A ? 'none' : r[56]),
          A && A.ch ? (A.ch.source === 'gemrate_id' ? 'found by a direct ID link from the cert' : A.ch.source === 'card_match' ? 'an AI guess from the description' + (A.ch.conf ? ' (confidence ' + esc(A.ch.conf) + ')' : '') + ' - check it' : esc(A.ch.source || '')) : 'the card Card Hedge matched to the cert'),
        fact('Population', X4 ? (X4[10] != null ? fmtInt(X4[10]) : '<span class="dim">none</span>') : aw(x4w), X4 ? [X4[11] != null ? fmtInt(X4[11]) + ' graded higher' : '', X4[12] != null ? 'PSA’s estimate ' + fmtMoneyPlain(X4[12]) : ''].filter(Boolean).join(' · ') + (X4[10] != null ? (X4[11] != null || X4[12] != null ? ' · ' : '') + 'as of ' + esc(X4[13] || '') : '') : '')) +
    row(fact(r[26] === 'CGC' ? 'CGC cert' : 'PSA cert', idl, idSub), fact(r[26] === 'CGC' ? 'CGC cert' : 'PSA cert', clCert, clCertSub),
        fact('PC cert', sOk || S ? '<a href="' + esc(r[26] === 'CGC' ? 'https://www.cgccards.com/certlookup/' + S[6] + '/' : 'https://www.psacard.com/cert/' + S[6] + '/psa') + '" target="_blank" rel="noopener">' + esc(r[26] + ' ' + S[6]) + '</a>' : aw('none'), S ? (sOk ? (S[5] === 'pg' ? 'its cert page, as you read it' : S[5] === 'psa' ? 'PSA’s record' : 'Card Hedge’s record') + (S[8] ? ', read ' + esc(S[8]) : '') : sWord) : 'no ' + esc(r[25]) + ' slab read yet'),
        fact('CL cert', r[84] ? '<a href="' + esc(r[84]) + '" target="_blank" rel="noopener">' + esc(r[83]) + '</a>' : aw(x4w), r[84] ? 'the slab on Card Ladder’s picture of this grade' + (X4 ? ', its page read ' + esc(X4[13] || '') : ' - its page is not read yet') : esc(x4tip(x4w)))) +
    row(fact('TCGplayer ID', tcg, 'the TCGplayer product PriceCharting references'), fact('Card Ladder card', c.pid ? '<a href="' + esc(clPage) + '" target="_blank" rel="noopener">' + esc(c.pid) + '</a>' : none, 'its Card Ladder profile'),
        fact(r[26] === 'PSA' ? 'PSA spec' : 'Grader’s card', A && A.spec ? '<a href="https://www.psacard.com/spec/psa/' + esc(A.spec) + '" target="_blank" rel="noopener">' + esc(A.spec) + '</a>' : aw('none'), A && A.spec ? 'PSA’s ID for the card - every slab of it shares this number' : ''),
        factc('PC Cert vs CL Cert', X4 ? esc(r[96]) : aw(x4w), X4 ? (X4[14] === 'match' ? 'the two cert pages name the same card' : X4[14] === 'mismatch' ? 'the two cert pages name different cards - check it' : X4[14] === 'pc wait' ? 'the PC Cert’s page is not read yet' : 'no PC Cert to compare with') : '', X4 && X4[14] === 'mismatch' ? 'bad' : '')) +
    '</div>' +
    '<div class="rvbtns"><button class="rvno" id="grv-no">Not the same card<small>for every grade: hides its rows, keeps the data</small></button><button class="rvyes" id="grv-yes">Same card<small>confirms the match for every grade</small></button><button type="button" class="help" data-h="g_match">?</button></div>' +
    (v != null ? '<div class="rvundo"><button class="linkbtn" id="grv-undo">Withdraw my answer</button></div>' : '') + '<div id="grv-msg" class="dim"></div>';
  $('bbody').innerHTML = h;
  $('bov').classList.add('open');
  fitRows($('bbody'));
  $('grv-trend').addEventListener('click', () => grOpenTrend(key));   // Trend opens over Review; closing it returns to Review (2026-11-05, Brett)
  const answer = async val => { $('grv-msg').textContent = 'Saving…'; const ok = await grMarkCard(r[0], val); if (ok) $('bov').classList.remove('open'); else $('grv-msg').innerHTML = '<span class="down">Kept in this browser; the collector could not be told yet.</span>'; };
  $('grv-no').addEventListener('click', () => answer(0));
  $('grv-yes').addEventListener('click', () => answer(1));
  const u = $('grv-undo'); if (u) u.addEventListener('click', () => answer(null));
}
/* The Flag column's menu (2026-10-29, Brett: "price charting only show graded page should have its own flag button that
   is separate from the other tabs. i dont want it to combine its flags with the other flags"): a reason and a note
   for this card x grade, saved on its own - it does not answer Review (Same / Not the same card stays your separate
   answer) and never joins the eBay tabs' Flags archive. Saved in this browser at once and sent over the signed channel;
   the next site build files it into card-data/data/ids/marks.csv (reason, note). The Flags button above the table
   shows only the flagged rows. */
function grFlagPop(btn) {
  const r = grRowOfKey(btn.dataset.k); if (!r) return;
  const key = r[0] + '|' + r[50], mk = GMARKS[key] || {};
  let pop = $('gflpop'); if (!pop) { pop = document.createElement('div'); pop.id = 'gflpop'; document.body.appendChild(pop); }
  pop.innerHTML = '<div class="lab">Flag ' + esc(r[1] + ' · ' + r[25]) + '</div><div class="fbtns">' + GR_REASONS.map(s => '<button type="button" class="fbtn' + (r[42] === s ? ' on' : '') + '" data-s="' + esc(s) + '">' + esc(s) + '</button>').join('') + '</div>' +
    '<input type="text" id="gflpop-note" placeholder="why (optional - kept with the flag)" value="' + esc(mk.note || '') + '">' +
    '<div class="fsave">' + (r[42] ? '<button type="button" class="linkbtn" id="gflpop-off">Take the flag off</button>' : '') + '<button type="button" class="linkbtn" id="gflpop-x">Cancel</button><span class="dim" id="gflpop-msg">pick a reason to flag the row</span></div>';
  pop.dataset.k = key;
  const rect = btn.getBoundingClientRect(), w = Math.min(440, window.innerWidth - 16);
  pop.style.width = w + 'px'; pop.style.left = Math.max(8, Math.min(rect.right - w, window.innerWidth - w - 8)) + 'px';
  pop.style.top = (rect.bottom + 6 + 230 > window.innerHeight ? Math.max(8, rect.top - 236) : rect.bottom + 6) + 'px';
  pop.classList.add('open');
  const done = async patch => { $('gflpop-msg').textContent = 'Saving…'; const ok = await grMark(r, patch); if (ok) pop.classList.remove('open'); else $('gflpop-msg').innerHTML = '<span class="down">Kept in this browser; the collector could not be told yet - it is sent again with your next answer.</span>'; grPaintTerms(); };
  pop.querySelectorAll('.fbtn').forEach(b => b.addEventListener('click', () => done({reason: b.dataset.s, note: $('gflpop-note').value.trim()})));
  const off = $('gflpop-off'); if (off) off.addEventListener('click', () => done({reason: null, note: ''}));
  $('gflpop-x').addEventListener('click', () => pop.classList.remove('open'));
}
if ($('bbody')) $('bbody').addEventListener('click', e => { const hb = e.target.closest('button.help'); if (hb && /^g_/.test(hb.dataset.h || '')) { e.stopPropagation(); openHelp(hb.dataset.h); } });
document.addEventListener('mousedown', e => { const pop = $('gflpop'); if (pop && pop.classList.contains('open') && !pop.contains(e.target) && !e.target.closest('.gflag')) pop.classList.remove('open'); });
for (const id of ['pcg', 'pca', 'fcg']) {
  const tb = $('rows-' + id); if (!tb) continue;
  tb.addEventListener('click', e => {
    const fl = e.target.closest('.gflag'); if (fl) { grFlagPop(fl); return; }
    const rv = e.target.closest('.grvb'); if (rv) { grOpenReview(rv.dataset.k); return; }
    const gt = e.target.closest('.gtbtn'); if (gt) { grOpenTrend(gt.dataset.k); return; }
    const tb2 = e.target.closest('.tbtn'); if (tb2 && tb2.dataset.i != null) openTrend(+tb2.dataset.i);
  });
}

/* ---- the Trend pop-up: PriceCharting's and Card Ladder's lines for the grades you pick, at most 4 at once ----
   Lines: price per month (right axis); bars: sales per month (left axis), side by side. PC lines: PSA 10's own monthly line,
   the recorded sales of CGC's 10s; CL lines: the going price of each month's Card Ladder sales and their count.
   2026-11-03 (Brett): up to 4 lines; it opens on the row's own grade; the price axis fits the lines shown in the window; Log
   puts equal percentage moves at equal heights; % Change divides every line by its own first price in the window.
   THE NEW LOOK (2026-12-24, patch g127, from the mock Brett approved; "for the top part where the buttons are, I would
   prefer if those were designed better. Right now it kind of looks sloppy"): three rows on top - the lines with + Add Line
   (a sheet of grades instead of the two dropdowns), the range, and CL Value / Log Scale / % Change; the paragraph about
   PriceCharting's blended lines is gone. The small graph and the table are as they were.
   ONE TOGGLE FOR PRICECHARTING'S 9.5, 9, 8, 7 ("instead of having a separate toggle for 9, 8, and 7 ... just have one toggle"):
   its monthly lines of those grades (tr.pm), each blending every grader, drawn together in shades of one colour and counted
   as one of the four lines. PriceCharting has no monthly line under 7; a lower or half grade's recorded sales are offered
   only for the grade the pop-up was opened on.
   CL VALUE (GT_VAL; "plot card ladder value over card ladder price ... as a toggleable feature"): a dashed line beside each
   Card Ladder line - where Card Ladder's value stood as each month ended (cl_sales.monthly: the month's last sale, or Card
   Ladder's own value when a read came after it). In % Change it is measured from the price's first month, like the price, so
   the gap between the two stays what it is.
   THE LARGE GRAPH ("when I just tap my finger on the graph, it'll just automatically pop up ... But I still want it to be
   interactable"): a tap or click on the small graph (a drag still reads it) opens #gbig over the pop-up, drawn at the
   screen's own size, with the month under the finger read out above it; Turn Sideways (a phone held upright) turns it. */
const GT_COLORS = ['#3b82f6', '#f59e0b', '#22c55e', '#a855f7'];
const GT_SHADES = {                                        // per line colour, lightest or darkest first (the page's dark / light look): 9.5, 9, 8, 7; the second is the CL Value line's
  dark: [['#dbeafe', '#93c5fd', '#60a5fa', '#3b82f6'], ['#fef3c7', '#fcd34d', '#fbbf24', '#f59e0b'], ['#dcfce7', '#86efac', '#4ade80', '#22c55e'], ['#f3e8ff', '#d8b4fe', '#c084fc', '#a855f7']],
  light: [['#172554', '#1d4ed8', '#2563eb', '#60a5fa'], ['#451a03', '#92400e', '#b45309', '#f59e0b'], ['#052e16', '#166534', '#15803d', '#4ade80'], ['#3b0764', '#6b21a8', '#7e22ce', '#c084fc']]};
const gtShade = (j, q) => GT_SHADES[window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'][j][q];
const GT_MAX = 4;
const GT_MIX = 'pc|mix';
const GT_MIXG = [['9.5', 'grade_9_5'], ['9', 'grade_9'], ['8', 'grade_8'], ['7', 'grade_7']];
let GT_SEL = [];
let GT_LOG = grLS('gtr-log', false);
let GT_PCT = grLS('gtr-pct', false);
let GT_VAL = grLS('gtr-val', true);
let GT_ZOOM = String(grLS('gtr-zoom', '24'));                 // the range: 'all' or a number of months
/* ANY NUMBER OF MONTHS (2026-12-24, Brett: "I would also like the option to enter the number of months as a variable. Make sure
   it's inclusion looks aesthetic"): a box at the end of the range row. GT_MON = the number last typed; it stays in the box when
   6M ... All is pressed, and stepping into the box brings it back. The row is made once and only its states change after
   that (gtSync), so the box keeps its place and the phone's keyboard while the graph is redrawn under it. */
const GT_ZOOMS = [['6', '6M'], ['12', '1Y'], ['24', '2Y'], ['60', '5Y'], ['all', 'All']];
let GT_MON = String(grLS('gtr-mon', '') || (GT_ZOOMS.some(z => z[0] === GT_ZOOM) ? '' : GT_ZOOM));
let GT_BIG = '';                                             // the large graph: '' shut, 'big' open, 'side' turned sideways
let GT_AT = null;                                            // the month it reads ('YYYY-MM'; null = the newest)
let GT_BST = null;                                           // what is drawn in it (gtPlot's st)
let GT_PICK = false;                                         // the sheet of grades
async function grTrendData(cid) {
  if (GR.trend.has(cid)) return GR.trend.get(cid);
  const n0 = grShardOf(cid), n = n0 != null ? n0 : Math.floor(cid / ((GR.doc && GR.doc.shard) || 300));
  const res = await fetch('gtrend/s' + n + '.bin', {cache: 'no-store'});
  if (!res.ok) throw new Error('No trend file for this card yet.');
  const all = await decryptGz(new Uint8Array(await res.arrayBuffer()), HKEY);
  for (const [k, v] of Object.entries(all)) GR.trend.set(+k, v);
  return GR.trend.get(cid) || {cl: {}, pc: {}, ps: {}};
}
function gtSeries(tr, key) {                                 // key 'pc|psa|g10' / 'cl|cgc|g9' -> {label, pts: [[ym, price, n]]}
  const [src, ...rest] = key.split('|'), gk = rest.join('|');
  if (src === 'cl') return {label: 'CL ' + grLabel(gk), pts: ((tr.cl || {})[gk] || []).map(x => [x[0], x[2], x[1]])};
  const line = (tr.pc || {})[gk] || [], counts = new Map(((tr.ps || {})[gk] || []).map(x => [x[0], x])), by = new Map(line.map(x => [x[0], x[1]]));
  for (const [ym, x] of counts) if (!by.has(ym)) by.set(ym, x[2]);   // months the chart line does not cover: the median of its recorded sales
  if (gk === 'psa|g10' && tr.pd && tr.pd.length) { const last = tr.pd[tr.pd.length - 1]; if (!by.has(last[0].slice(0, 7))) by.set(last[0].slice(0, 7), last[1]); }
  const pts = [...by.keys()].sort().map(ym => [ym, by.get(ym), counts.has(ym) ? counts.get(ym)[1] : null]);
  return {label: 'PC ' + grLabel(gk), pts};                // only this grade and grader's own sales (and PSA 10's own line) since 2026-10-29
}
const gtValPts = (tr, gk) => ((tr.cl || {})[gk] || []).map(x => [x[0], x.length > 3 ? x[3] : x[1] === 1 ? x[2] : null, null]).filter(p => p[1] != null);   // (a month of one sale: its price is the value)
function gtMixPts(tr, col) {                                 // one of PriceCharting's blended lines: [first month, [price | null, one a month]]
  const L = (tr.pm || {})[col]; if (!L || !L[1]) return [];
  let [y, m] = L[0].split('-').map(Number); const out = [];
  for (const v of L[1]) { if (v != null) out.push([y + '-' + String(m).padStart(2, '0'), v, null]); if (++m > 12) { m = 1; y++; } }
  return out;
}
const gtMixG = tr => GT_MIXG.filter(([, c]) => gtMixPts(tr, c).length);
const gtHas = (tr, k) => !!tr && (k === GT_MIX ? gtMixG(tr).length > 0 : gtSeries(tr, k).pts.some(p => p[1] != null));
const gtName = (tr, k) => k === GT_MIX ? 'PC ' + ((tr && gtMixG(tr).map(g => g[0]).join(', ')) || '9.5, 9, 8, 7') : (k.startsWith('cl|') ? 'CL ' : 'PC ') + grLabel(k.slice(3));
const gtMonth = m => MONTHS_S[+m.slice(5) - 1] + ' ' + m.slice(0, 4);
const gtPrev = mo => { const [y, m] = mo.split('-').map(Number); return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); };
const gtPt = (l, mo) => { const p = l.by.get(mo); return p && p[1] != null ? p : null; };
function gtLines(tr) {                                       // what is drawn, in the order added: [{k, j (its colour), label, pts, by, ref (what % Change divides by), c, cl | val | end}]
  const out = [], nCl = GT_SEL.filter(k => k.startsWith('cl|')).length;
  const add = o => { o.by = new Map(o.pts.map(p => [p[0], p])); o.ref = o.ref || o.by; out.push(o); return o; };
  GT_SEL.forEach((k, j) => {
    if (k === GT_MIX) { GT_MIXG.forEach(([g, c], q) => { const pts = gtMixPts(tr, c); if (pts.length) add({k, j, label: 'PC ' + g, end: g, pts, c: gtShade(j, q)}); }); return; }
    const s = gtSeries(tr, k), cl = k.startsWith('cl|'), line = add({k, j, label: s.label, pts: s.pts, c: GT_COLORS[j], cl, n: true});
    if (cl && GT_VAL) { const v = gtValPts(tr, k.slice(3)); if (v.length) add({k, j, label: nCl > 1 ? 'Value ' + grLabel(k.slice(3)) : 'CL Value', pts: v, ref: line.by, c: gtShade(j, 1), val: true}); }
  });
  return out;
}
function gtMonths(ser) {
  let months = [...new Set(ser.flatMap(s => s.pts.map(p => p[0])))].sort();
  if (GT_ZOOM !== 'all' && months.length) {
    const [y, m] = months[months.length - 1].split('-').map(Number), n = +GT_ZOOM, d = new Date(Date.UTC(y, m - n, 1));
    const from = d.toISOString().slice(0, 7); months = months.filter(x => x >= from);
  }
  return months;
}
async function grOpenTrend(key) {
  const r = grRowOfKey(key); if (!r) return;
  GR.cur = r; GR.curTr = null; GT_BIG = ''; GT_AT = null; GT_PICK = false; GT_SEL = [];
  gtPaint(); $('gsub').textContent = 'Loading…';
  $('gov').classList.add('open');
  let tr = null;
  try { tr = await grTrendData(r[0]); } catch (e) { if (GR.cur === r) $('gsub').innerHTML = '<span class="warn">' + esc(e.message) + '</span>'; return; }
  if (GR.cur !== r) return;                                 // (another slab's Trend was opened meanwhile)
  // answered Not the same card: Card Ladder's page is another card, so no CL lines (the cache keeps them for Same card)
  GR.curTr = tr && grMatchV(r[0]) === 0 ? Object.assign({}, tr, {cl: {}}) : tr;
  // the row's own grade, both sides (the ones with points). A 9.5, 9, 8 or 7 opens on Card Ladder's line alone: PriceCharting's
  // are one toggle of four lines now, a tap away
  const pc = /\|g(9_5|9|8|7)$/.test(r[50]) ? GT_MIX : 'pc|' + r[50], cl = 'cl|' + r[50], has = k => gtHas(GR.curTr, k);
  GT_SEL = pc === GT_MIX && has(cl) ? [cl] : [pc, cl].filter(has);
  if (!GT_SEL.length) GT_SEL = [cl];
  gtPaint();
}
const GT_ICON = {
  x: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 2l8 8M10 2L2 10"/></svg>',
  close: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16"/></svg>',
  turn: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.2 8a5.200 5.200 0 1 1-1.600-3.750M13.400 1.800v3h-3"/></svg>'};
const gtSegHtml = () => '<div class="gt-seg" role="group" aria-label="Range">' + GT_ZOOMS.map(([z, t]) => '<button type="button" data-gz="' + z + '">' + t + '</button>').join('') +
  '<label class="gt-mon" title="Any Number of Months"><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" enterkeyhint="done" autocomplete="off" placeholder="Months" aria-label="Number of Months"><span aria-hidden="true">M</span></label></div>';
const gtTogHtml = () => '<div class="gt-tog">' + [['val', 'CL Value', 'Card Ladder’s value beside its price: a dashed line, where the value stood as each month ended'],
  ['log', 'Log Scale', 'Equal percentage moves at equal heights: a $70 card and a $900 card both get room, and a 20% rise looks the same on both'],
  ['pct', '% Change', 'Every line as its change since the first month shown, so all start at 0%; the range sets that month']].map(([k, t, tip]) =>
  '<button type="button" data-gt="' + k + '" title="' + tip + '"><i></i>' + t + '</button>').join('') + '</div>';
const gtMonFit = i => { i.parentNode.classList.toggle('has', !!i.value); i.style.width = i.value ? 'calc(' + i.value.length + 'ch + 1px)' : ''; };   // (the M sits right behind the number, as in 6M)
function gtSync(root) {                                      // the range row and the three switches show what is set
  root.querySelectorAll('[data-gz]').forEach(b => b.setAttribute('aria-pressed', String(GT_ZOOM === b.dataset.gz)));
  root.querySelectorAll('[data-gt]').forEach(b => { b.setAttribute('aria-pressed', String(!!{val: GT_VAL, log: GT_LOG, pct: GT_PCT}[b.dataset.gt])); if (b.dataset.gt === 'val') b.disabled = !GT_SEL.some(k => k.startsWith('cl|')); });
  root.querySelectorAll('.gt-mon input').forEach(i => { if (i !== document.activeElement) i.value = GT_MON; gtMonFit(i); i.parentNode.classList.toggle('on', GT_ZOOM === GT_MON && !GT_ZOOMS.some(z => z[0] === GT_ZOOM)); });
}
let GT_TYPE = 0;                                             // the wait after a key in the months box (so 18 is not drawn as 1 first)
function gtMonSet(i) {                                       // what the box holds becomes the range
  clearTimeout(GT_TYPE); const n = Math.min(999, parseInt(i.value, 10) || 0); if (!n) return;
  if (GT_MON === String(n) && GT_ZOOM === GT_MON) return;
  GT_MON = GT_ZOOM = String(n); grSave('gtr-mon', GT_MON); grSave('gtr-zoom', GT_ZOOM); gtPaint();
}
function gtPaint() {
  const r = GR.cur, tr = GR.curTr; if (!r) return;
  const at = document.activeElement, mark = at && $('gov').contains(at) ? ['gz', 'gt', 'gk', 'ga', 'gx'].map(a => at.dataset && at.dataset[a] != null ? '[data-' + a + '="' + CSS.escape(at.dataset[a]) + '"]' : '').find(Boolean) : '', box = at && at.closest && at.closest('#gbig, #gpick, .gtm');
  const ser = tr ? gtLines(tr) : [], months = gtMonths(ser);
  $('gtitle').textContent = $('gtitle').title = r[1];
  const id = r[27] ? esc(r[27]) : '', set = esc(String(r[2] || '').replace('Pokemon ', ''));
  $('gsub').innerHTML = [set && '<span class="gt-set">' + set + '</span>', id && '<span>' + id + '</span>', r[75] === 'no match' ? '<span title="' + esc(grClsTip((GR.doc && GR.doc.cards[String(r[0])]) || {}, 'no match', r[0])) + '">No Card Ladder Match</span>'
    : r[31] ? '<a href="' + esc(r[31]) + '" target="_blank" rel="noopener" title="' + esc([r[29], r[30]].filter(Boolean).join(' · ')) + '">Card Ladder ↗</a>' : ''].filter(Boolean).join('<span>·</span>');
  $('gchips').innerHTML = GT_SEL.map((k, j) => { const L = ser.filter(l => l.k === k && !l.val), l = L.length === 1 ? L[0] : null;
    const pm = l && GT_PCT ? months.filter(m => gtPt(l, m)) : [], a = pm.length ? gtPt(l, pm[0])[1] : null, z = pm.length ? gtPt(l, pm[pm.length - 1])[1] : null, c = a ? z / a : null;   // % Change: the line's change over the window
    return '<span class="gt-chip"><i style="background:' + GT_COLORS[j] + '"></i>' + esc(gtName(tr, k)) + (c != null ? ' <b class="' + (c > 1 ? 'up' : c < 1 ? 'down' : 'dim') + '" title="' + esc(gtMonth(pm[0]) + ' ' + fmtMoneyPlain(a) + ' → ' + gtMonth(pm[pm.length - 1]) + ' ' + fmtMoneyPlain(z)) + '">' + gtPctTxt(c) + '</b>' : '') +
      '<button type="button" data-gx="' + esc(k) + '" aria-label="Remove ' + esc(gtName(tr, k)) + '" title="Remove This Line">' + GT_ICON.x + '</button></span>'; }).join('') +
    '<button type="button" class="gt-add" data-ga="pick"' + (tr ? '' : ' disabled') + '>+ Add Line</button>';
  if (!$('gctl').firstChild) $('gctl').innerHTML = gtSegHtml() + gtTogHtml();
  gtSync($('gctl'));
  gtDraw(ser, months);
  gtPickPaint(); gtBigPaint(ser, months);
  if (mark && box) { const b = document.querySelector((box.id ? '#' + box.id : '.gtm') + ' ' + mark); if (b && b !== document.activeElement) b.focus({preventScroll: true}); }
}
/* The drawing, small (the pop-up's 860 x 340, as it always was) and large (o.big: the box's own size in screen dots, so its
   words are 12.5 px whatever the screen; the bars keep to the lower part). -> {s: the SVG's inside, st: what the hover needs} */
function gtPlot(ser, months, o) {
  const big = !!o.big, fs = big ? 12.5 : 11, W = o.W, H = o.H, L = o.L, T = o.T, B = o.B; let R = o.R;
  const base = ser.map(l => { for (const m of months) { const p = l.ref.get(m); if (p && p[1] != null) return p[1]; } return null; });
  const pc = !!GT_PCT, val = (j, v) => pc ? (base[j] ? v / base[j] : null) : v;
  const pv = ser.flatMap((l, j) => months.map(m => gtPt(l, m)).filter(Boolean).map(p => val(j, p[1]))).filter(v => v != null);
  const nv = ser.flatMap(l => l.n ? months.map(m => l.by.get(m)).filter(p => p && p[2] != null).map(p => p[2]) : []);
  if (!months.length || !pv.length) return null;
  const lg = !!GT_LOG && pv.every(v => v > 0);                // Log: equal percentage moves at equal heights
  const pv1 = pc ? pv.concat([1]) : pv;                        // % change: 0% always on the axis
  const pad = pc && !lg ? (Math.max(...pv1) - Math.min(...pv1)) * 0.08 || 0.05 : 0;
  const pmax = lg ? Math.max(...pv1) * 1.15 : pc ? Math.max(...pv1) + pad : Math.max(...pv) * 1.08;
  const pmin = lg ? Math.min(...pv1) / 1.15 : pc ? Math.max(0, Math.min(...pv1) - pad) : Math.max(0, Math.min(...pv) * 0.9);
  const ntop = Math.max(1, ...nv), nmax = ntop * (big ? 2.6 : 1.15);
  const pTicks = pc ? (lg && pmax / pmin >= 3 ? gtLogTicks(pmin, pmax) : gtNiceTicks((pmin - 1) * 100, (pmax - 1) * 100).map(t => 1 + t / 100))
    : lg ? gtLogTicks(pmin, pmax) : big ? gtNiceTicks(pmin, pmax) : [0, 1, 2, 3, 4].map(k => pmin + (pmax - pmin) * k / 4);
  const tickT = v => pc ? gtPctTxt(v) : '$' + (big ? (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : +v.toFixed(2)) : v < 10 && lg ? +v.toPrecision(2) : Math.round(v)).toLocaleString('en-US');
  if (big) R = Math.max(44, 16 + 7.2 * Math.max(...pTicks.map(v => tickT(v).length)));
  const x = i => L + (months.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (months.length - 1));
  const yp = lg ? v => T + (H - T - B) * (1 - (Math.log(v) - Math.log(pmin)) / (Math.log(pmax) - Math.log(pmin) || 1))
    : v => T + (H - T - B) * (1 - (v - pmin) / (pmax - pmin || 1)), yn = v => H - B - (H - T - B) * v / nmax;
  const cnt = ser.filter(l => l.n), bw = Math.max(2, Math.min(18, (W - L - R) / Math.max(1, months.length) / (cnt.length + 1)));
  let s = '';
  for (const v of pTicks) { const y = yp(v), zero = pc && Math.abs(v - 1) < 1e-9;
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" stroke="currentColor" stroke-opacity="' + (zero ? '.4' : '.08') + '"' + (zero ? ' stroke-dasharray="4 3"' : '') + '/><text x="' + (W - R + (big ? 8 : 6)) + '" y="' + (y + 4) + '" font-size="' + fs + '" fill="currentColor" fill-opacity="' + (big ? '.8' : '.7') + '">' + tickT(v) + '</text>'; }
  if (cnt.length) for (const v of big ? [...new Set([0, Math.round(ntop / 2), ntop])] : [0, 1, 2, 3, 4].map(k => nmax * k / 4)) s += '<text x="' + (L - 8) + '" y="' + (yn(v) + 4) + '" font-size="' + fs + '" text-anchor="end" fill="currentColor" fill-opacity="' + (big ? '.65' : '.5') + '">' + Math.round(v) + '</text>';
  const step = Math.ceil(months.length / (big ? Math.max(2, Math.floor((W - L - R) / 52)) : 12)), last = months.length - 1;
  months.forEach((m, i) => { if ((last - i) % step === 0) s += '<text x="' + x(i) + '" y="' + (H - B + (big ? 20 : 16)) + '" font-size="' + fs + '" text-anchor="middle" fill="currentColor" fill-opacity="' + (big ? '.8' : '.7') + '">' + MONTHS_S[+m.slice(5) - 1] + ' ' + m.slice(2, 4) + '</text>'; });
  cnt.forEach((l, q) => months.forEach((m, i) => { const p = l.by.get(m); if (p && p[2]) s += '<rect x="' + (x(i) - bw * cnt.length / 2 + q * bw) + '" y="' + yn(p[2]) + '" width="' + (bw - 1) + '" height="' + (H - B - yn(p[2])) + '" fill="' + l.c + '" fill-opacity=".28"/>'; }));
  const ends = [];
  ser.forEach((l, j) => {
    const pts = months.map((m, i) => { const p = gtPt(l, m), v = p ? val(j, p[1]) : null; return v != null ? [x(i), yp(v)] : null; }).filter(Boolean);
    if (pts.length > 1) s += '<polyline fill="none" stroke="' + l.c + '" stroke-width="' + (big ? (l.val ? 2.2 : 2.6) : 2) + '" stroke-linejoin="round"' + (l.val ? ' stroke-dasharray="' + (big ? '6 5' : '7 5') + '"' : '') + ' points="' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ') + '"/>';
    if (!l.val || big || pts.length === 1) { const r = big ? (months.length > 30 ? 2.2 : 3.6) * (l.val ? 0.8 : 1) : 3; pts.forEach(p => { s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + r + '" fill="' + l.c + '"/>'; }); }
    if (l.end && pts.length) ends.push({x: pts[pts.length - 1][0] - 8, y: pts[pts.length - 1][1] - 8, t: l.end, c: l.c});
  });
  ends.sort((a, b) => a.y - b.y).forEach((e, i) => { if (i && e.y < ends[i - 1].y + fs) e.y = ends[i - 1].y + fs; });   // the blended lines' grades, kept off each other
  ends.forEach(e => { s += '<text x="' + e.x + '" y="' + e.y.toFixed(1) + '" font-size="' + (big ? 12.5 : 12) + '" font-weight="600" text-anchor="end" fill="' + e.c + '" stroke="var(--bg)" stroke-width="3" paint-order="stroke">' + e.t + '</text>'; });
  s += big ? '<text x="0" y="' + (T - 16) + '" font-size="' + fs + '" fill="currentColor" fill-opacity=".7">' + (cnt.length ? 'Sales per Month' : '') + '</text><text x="' + W + '" y="' + (T - 16) + '" font-size="' + fs + '" text-anchor="end" fill="currentColor" fill-opacity=".7">' + (pc ? '% Change' : 'Price per Month') + (lg ? ' (Log)' : '') + '</text>'
    : '<text x="' + L + '" y="12" font-size="11" fill="currentColor" fill-opacity=".6">sales per month</text><text x="' + (W - R) + '" y="12" font-size="11" text-anchor="end" fill="currentColor" fill-opacity=".6">' + (pc ? '% change since each line’s first month shown' : 'price per month') + (lg ? ' (log scale)' : '') + '</text>';
  return {s, st: {months, ser, x, yp, W, H, L, R, T, B, pc, val}};
}
function gtDraw(ser, months) {
  const svg = $('gsvg'), tab = $('gtable'), P = gtPlot(ser, months, {W: 860, H: 340, L: 56, R: 64, T: 20, B: 46});
  svg._gt = P && P.st;
  svg.innerHTML = P ? P.s + '<g id="gt-hover" style="display:none;pointer-events:none"></g>' : '<text x="20" y="40" font-size="' + (window.innerWidth < 700 ? 26 : 14) + '" fill="currentColor">' + (!GR.curTr ? '' : !GT_SEL.length ? 'Add a line to see its graph.' : 'No sales for these lines in this range.') + '</text>';
  $('ggrow').hidden = !P; tab.hidden = !P;
  if (!P) { tab.innerHTML = ''; return; }
  const {pc, val} = P.st;
  tab.innerHTML = '<table><thead><tr><th>Month</th>' + ser.map(l => '<th class="num" style="color:' + l.c + '">' + esc(l.label) + '</th>').join('') + '</tr></thead><tbody>' +
    months.slice().reverse().map(m => '<tr><td>' + gtMonth(m) + '</td>' + ser.map((l, j) => { const p = l.by.get(m), v = pc && p && p[1] != null ? val(j, p[1]) : null; return '<td class="num">' + (p && p[1] != null ? fmtMoneyPlain(p[1]) : '-') + (v != null ? ' <span class="' + (v > 1 ? 'up' : v < 1 ? 'down' : 'dim') + '">' + gtPctTxt(v) + '</span>' : '') + (p && p[2] != null ? ' <span class="dim">(' + p[2] + ')</span>' : '') + '</td>'; }).join('') + '</tr>').join('') + '</tbody></table>';
}
function gtPctTxt(ratio) {                                    // 1.234 -> +23%, 0.95 -> -5%, 1.004 -> +0.4%
  const p = (ratio - 1) * 100, a = Math.abs(p), t = a >= 10 || a === 0 ? String(Math.round(a)) : String(+a.toFixed(1));
  return (t === '0' ? '' : p > 0 ? '+' : '-') + t + '%';
}
function gtNiceTicks(lo, hi, n) {                            // round steps (1 / 2 / 2.5 / 5 x 10^k) inside [lo, hi]
  const raw = (hi - lo) / (n || 5); if (!(raw > 0)) return [lo];
  const mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(v => v >= raw);
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}
function gtLogTicks(lo, hi) {                                // 1 / 2 / 5 x 10^n inside [lo, hi] (1 / 1.5 / 2 / 3 / 5 / 7 when that gives too few)
  const out = [];
  for (const mult of [[1, 2, 5], [1, 1.5, 2, 3, 5, 7]]) {
    out.length = 0;
    for (let e = Math.floor(Math.log10(lo)) - 1; e <= Math.ceil(Math.log10(hi)); e++) for (const m of mult) { const v = m * Math.pow(10, e); if (v >= lo && v <= hi) out.push(v); }
    if (out.length >= 3) break;
  }
  return out.length >= 3 ? out : gtNiceTicks(lo, hi, 4);   // a narrow range: plain round steps (log is near straight there)
}
const gtNear = (st, X) => { let i = 0, best = Infinity; st.months.forEach((mo, j) => { const d = Math.abs(st.x(j) - X); if (d < best) { best = d; i = j; } }); return i; };
function gtChange(l, mo) {                                   // a line's change from the month before, in % (2026-11-05, Brett: red when down, green when up; null when either month has no price)
  const q = gtPt(l, mo), q0 = gtPt(l, gtPrev(mo)); if (!q || !q0 || !q0[1]) return null;
  const ch = (q[1] / q0[1] - 1) * 100; return Math.abs(ch) < 0.05 ? 0 : ch;
}
const gtChT = ch => (ch > 0 ? '+' : ch < 0 ? '−' : '') + Math.abs(ch).toFixed(1) + '%';
/* A vertical line that follows the cursor - or a finger drawn along the graph - with every line's value that month (2026-10-29,
   Brett: "a hover vertical line and move with cursor feature to see values on trend charts similar to how pc charts do it") */
function gtHover(e) {
  const svg = $('gsvg'), st = svg._gt, g = $('gt-hover'); if (!st || !g || !st.months.length) return;
  const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const m = svg.getScreenCTM(); if (!m) return;
  const p = pt.matrixTransform(m.inverse());
  if (p.x < st.L - 6 || p.x > st.W - st.R + 6) { if (e.pointerType === 'mouse') { g.style.display = 'none'; return; } }
  const i = gtNear(st, p.x), mo = st.months[i], X = st.x(i), prev = MONTHS_S[+gtPrev(mo).slice(5) - 1];
  // on a phone the graph is drawn at under half its size: the box's words grow to make up for it, and drop the change from the month before when that would not fit
  let k = Math.max(1, Math.min(1.7, 0.75 / (m.a || 1)));
  k = Math.min(k, (st.H - st.T - 8) / (22 + st.ser.length * 17));
  const mk = full => st.ser.map((l, j) => { const q = l.by.get(mo), has = q && q[1] != null, v = has ? st.val(j, q[1]) : null, ch = full ? gtChange(l, mo) : null;
    return {c: l.c, t: l.label + ': ' + (has ? fmtMoneyPlain(q[1]) : '-') + (st.pc && v != null ? ' (' + gtPctTxt(v) + ')' : '') + (q && q[2] != null ? ' · ' + q[2] + ' sale' + (q[2] === 1 ? '' : 's') : ''), ch: ch == null ? '' : ' · ' + gtChT(ch) + ' vs ' + prev, cc: !ch ? '#e6edf3' : ch > 0 ? '#4ade80' : '#f87171', y: v != null ? st.yp(v) : null}; });
  const head = gtMonth(mo), wOf = L => (Math.max(head.length, ...L.map(l => (l.t + l.ch).length)) * 6.6 + 22) * k;
  let lines = mk(true); if (wOf(lines) > (st.W - st.L - st.R) * 0.62) lines = mk(false);
  const wBox = wOf(lines), hBox = (22 + lines.length * 17) * k, right = X + 12 + wBox <= st.W - 4 || X < st.W / 2;
  const bx = Math.max(4, Math.min(st.W - 4 - wBox, right ? X + 12 : X - 12 - wBox)), by = st.T + 4;
  let h = '<line x1="' + X + '" x2="' + X + '" y1="' + st.T + '" y2="' + (st.H - st.B) + '" stroke="currentColor" stroke-opacity=".45" stroke-dasharray="3 3"/>';
  lines.forEach(l => { if (l.y != null) h += '<circle cx="' + X + '" cy="' + l.y + '" r="' + 5 * k + '" fill="none" stroke="' + l.c + '" stroke-width="2"/>'; });
  h += '<rect x="' + bx + '" y="' + by + '" width="' + wBox + '" height="' + hBox + '" rx="6" fill="#2b2f36" fill-opacity=".94" stroke="currentColor" stroke-opacity=".25"/>' +
    '<text x="' + (bx + 10 * k) + '" y="' + (by + 16 * k) + '" font-size="' + 12 * k + '" font-weight="600" fill="#e6edf3">' + esc(head) + '</text>';
  lines.forEach((l, j) => { h += '<circle cx="' + (bx + 14 * k) + '" cy="' + (by + (31 + j * 17) * k) + '" r="' + 4 * k + '" fill="' + l.c + '"/><text x="' + (bx + 24 * k) + '" y="' + (by + (35 + j * 17) * k) + '" font-size="' + 12 * k + '" fill="#e6edf3">' + esc(l.t) + (l.ch ? '<tspan fill="' + l.cc + '">' + esc(l.ch) + '</tspan>' : '') + '</text>'; });
  g.innerHTML = h; g.style.display = '';
}
/* the sheet of grades (+ Add Line): Card Ladder's PSA and CGC grades with sales, then PriceCharting's lines */
function gtPickPaint() {
  const el = $('gpick'), tr = GR.curTr; el.hidden = !(GT_PICK && tr); if (el.hidden) { el.innerHTML = ''; return; }
  const own = GR.cur[50], full = GT_SEL.length >= GT_MAX, cl = g => grGK().filter(k => k.startsWith(g + '|') && gtHas(tr, 'cl|' + k));
  const tile = (k, t, aria) => { const j = GT_SEL.indexOf(k), on = j >= 0;
    return '<button type="button" data-gk="' + esc(k) + '" aria-pressed="' + on + '" aria-label="' + esc(aria) + '"' + (on ? ' style="border-color:' + GT_COLORS[j] + ';background:' + GT_COLORS[j] + '33"' : full ? ' disabled' : '') + '>' + esc(t) + '</button>'; };
  const short = k => grLabel(k).replace(/^\w+ /, ''), pcs = grGK().filter(k => (/\|g10/.test(k) || (k === own && !/\|g(9_5|9|8|7)$/.test(k))) && gtHas(tr, 'pc|' + k));
  const mix = gtMixG(tr).map(g => g[0]), groups = [
    ['Card Ladder · PSA', cl('psa').map(k => tile('cl|' + k, short(k), 'Card Ladder ' + grLabel(k)))], ['Card Ladder · CGC', cl('cgc').map(k => tile('cl|' + k, short(k), 'Card Ladder ' + grLabel(k)))],
    ['PriceCharting', pcs.map(k => tile('pc|' + k, grLabel(k), 'PriceCharting ' + grLabel(k))).concat(mix.length ? [tile(GT_MIX, mix.join(', '), 'PriceCharting grades ' + mix.join(', ') + ', every grader together')] : [])]].filter(g => g[1].length);
  el.innerHTML = '<button type="button" class="gp-back" data-ga="pickdone" tabindex="-1" aria-label="Close the list of lines"></button><div class="gp-sheet" role="dialog" aria-label="Lines"><div class="gp-head"><h3>Lines <span>' + GT_SEL.length + ' of ' + GT_MAX + ' On</span></h3><button type="button" class="gp-done" data-ga="pickdone">Done</button></div>' +
    (groups.map(([n, t]) => '<div class="gp-grp"><h4>' + n + '</h4><div>' + t.join('') + '</div></div>').join('') || '<p class="dim">No monthly prices on file for this card yet.</p>') + '</div>';
}
/* the large graph */
function gtBigPaint(ser, months) {
  const el = $('gbig'); el.hidden = !(GT_BIG && GR.curTr); if (el.hidden) { el.innerHTML = ''; el._k = ''; GT_BST = null; return; }
  if (!months.includes(GT_AT)) GT_AT = null;
  // the frame is made again only when the screen's shape (or the card) changes - and never under a number being typed: a phone's keyboard changes the screen's height
  const vw = el.clientWidth, vh = el.clientHeight, key = [GT_BIG, vw, vh, GR.cur[0]].join('|'), typing = el.firstChild && el.contains(document.activeElement) && document.activeElement.closest('.gt-mon');
  if (el._k !== key && !typing) {
    const turned = GT_BIG === 'side' && vh > vw, land = turned || vw > vh || vw >= 700, x = '<button type="button" class="gb-x" data-ga="bigclose" aria-label="Back to the small graph" title="Back to the Small Graph">' + GT_ICON.close + '</button>';
    el.innerHTML = '<div class="gb' + (land ? ' land' : '') + (land && (turned ? vw : vh) < 520 ? ' short' : '') + '"' + (turned ? ' style="width:' + vh + 'px;height:' + vw + 'px;transform:translate(' + vw + 'px,0) rotate(90deg)"' : '') + '><div class="gb-head"><h2>' + esc(GR.cur[1]) + '</h2>' +
      (land ? gtSegHtml() + gtTogHtml() : '<button type="button" class="gb-turn" data-ga="side">' + GT_ICON.turn + 'Turn Sideways</button>') + x + '</div><div class="gb-read"></div><div class="gb-graph"></div>' + (land ? '' : '<div class="gb-ctl">' + gtSegHtml() + gtTogHtml() + '</div>') + '</div>';
    el._k = key; el._t = turned;
  }
  const turned = el._t; gtSync(el);
  GT_BST = {ser, months, turned}; gtBigRead();
  const box = el.querySelector('.gb-graph'), W = box.clientWidth, H = box.clientHeight, P = gtPlot(ser, months, {big: true, W, H, L: 30, R: 58, T: 36, B: 28});
  if (!P) { box.innerHTML = '<p class="dim">' + (GT_SEL.length ? 'No sales for these lines in this range.' : 'Add a line to see its graph.') + '</p>'; GT_BST = null; return; }
  box.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Monthly prices and sales, enlarged">' + P.s + '<g class="gb-hov"></g></svg>';
  GT_BST = Object.assign(P.st, {turned}); gtBigRead();
}
function gtBigRead() {                                       // the month read: its line and circles on the graph, its figures above
  const el = $('gbig'), st = GT_BST; if (!st) return;
  const mo = GT_AT || st.months[st.months.length - 1], read = el.querySelector('.gb-read'), hov = el.querySelector('.gb-hov');
  if (mo && read) {
    const P = st.ser.find(l => l.cl && st.ser.some(v => v.val && v.k === l.k)), V = P && st.ser.find(v => v.val && v.k === P.k), a = P && gtPt(P, mo), b = V && gtPt(V, mo), g = a && b ? a[1] / b[1] - 1 : null, many = st.ser.filter(l => l.cl).length > 1, eq = g != null && Math.abs(g) < 0.0005;
    read.innerHTML = '<div class="gb-mo"><b>' + gtMonth(mo) + '</b>' + (g == null ? '' : '<span class="' + (eq ? 'dim' : g > 0 ? 'up' : 'down') + '">' + (many ? grLabel(P.k.slice(3)) + ' Price' : 'CL Price') + (eq ? ' Equals ' : ' Is ' + Math.abs(g * 100).toFixed(1) + '% ' + (g > 0 ? 'Over ' : 'Under ')) + 'CL Value</span>') + '</div>' +
      '<div class="gb-rows' + (st.ser.length > 6 ? ' tight' : '') + '">' + st.ser.map(l => { const q = l.by.get(mo), p = q && q[1] != null, ch = gtChange(l, mo);
        return '<div><i style="border-top:3px ' + (l.val ? 'dashed ' : 'solid ') + l.c + '"></i><span class="gb-l">' + esc(l.label) + (q && q[2] ? ' <small>' + q[2] + (q[2] === 1 ? ' Sale' : ' Sales') + '</small>' : '') + '</span>' +
          '<span class="gb-c ' + (!ch ? 'dim' : ch > 0 ? 'up' : 'down') + '" title="Against the month before">' + (ch == null ? '' : gtChT(ch)) + '</span><b>' + (p ? fmtMoneyPlain(q[1]) : '-') + '</b></div>'; }).join('') + '</div>';
  }
  if (hov && st.x) { const X = st.x(st.months.indexOf(mo));
    hov.innerHTML = '<line x1="' + X + '" x2="' + X + '" y1="' + (st.T - 8) + '" y2="' + (st.H - st.B) + '" stroke="currentColor" stroke-opacity=".55" stroke-dasharray="4 4"/>' + st.ser.map((l, j) => { const p = gtPt(l, mo), v = p ? st.val(j, p[1]) : null; return v == null ? '' : '<circle cx="' + X + '" cy="' + st.yp(v) + '" r="5.5" fill="var(--bg)" stroke="' + l.c + '" stroke-width="2.5"/>'; }).join(''); }
}
function gtBigMove(e) {                                      // a finger drawn along the large graph, or the mouse over it
  const box = e.target.closest && e.target.closest('.gb-graph'), st = GT_BST; if (!box || !st || !st.x) return;
  if (e.type === 'pointerdown') { try { box.setPointerCapture(e.pointerId); } catch (x) {} }
  const q = box.getBoundingClientRect(), f = st.turned ? (e.clientY - q.top) / q.height : (e.clientX - q.left) / q.width, mo = st.months[gtNear(st, f * st.W)];
  if (mo !== (GT_AT || st.months[st.months.length - 1])) { GT_AT = mo; gtBigRead(); }
}
function gtStepBack() {                                      // Esc, or Back in the phone app: the sheet, then the large graph, before the pop-up itself. true = something was shut
  if (!$('gov').classList.contains('open')) return false;
  if (GT_PICK) { GT_PICK = false; gtPaint(); return true; }
  if (GT_BIG) { GT_BIG = ''; GT_AT = null; gtPaint(); return true; }
  return false;
}
if ($('gov')) {
  // Esc closes the Trend popup alone when it is open (it sits over Review): the page's own Esc closes the rest
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && $('gov').classList.contains('open')) { const i = document.activeElement; if (i && i.closest('.gt-mon')) i.blur(); else if (!gtStepBack()) $('gov').classList.remove('open'); e.stopPropagation(); } }, true);
  $('gclose').addEventListener('click', () => $('gov').classList.remove('open'));
  $('gov').addEventListener('click', e => {
    if (e.target.id === 'gov') { $('gov').classList.remove('open'); return; }
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
    if (d.gz) { GT_ZOOM = d.gz; grSave('gtr-zoom', GT_ZOOM); }
    else if (d.gt === 'val') { GT_VAL = !GT_VAL; grSave('gtr-val', GT_VAL); }
    else if (d.gt === 'log') { GT_LOG = !GT_LOG; grSave('gtr-log', GT_LOG); }
    else if (d.gt === 'pct') { GT_PCT = !GT_PCT; grSave('gtr-pct', GT_PCT); }
    else if (d.gx) GT_SEL = GT_SEL.filter(k => k !== d.gx);
    else if (d.gk) { if (GT_SEL.includes(d.gk)) GT_SEL = GT_SEL.filter(k => k !== d.gk); else if (GT_SEL.length < GT_MAX) GT_SEL.push(d.gk); }
    else if (d.ga === 'pick') GT_PICK = true;
    else if (d.ga === 'pickdone') GT_PICK = false;
    else if (d.ga === 'big') GT_BIG = 'big';
    else if (d.ga === 'side') GT_BIG = 'side';
    else if (d.ga === 'bigclose') { GT_BIG = ''; GT_AT = null; }
    else return;
    gtPaint();
  });
  // the months box: drawn a moment after the last key, at once on Enter or when the box is left; left empty, its number comes back
  const mon = e => e.target.closest && e.target.closest('.gt-mon input');
  $('gov').addEventListener('input', e => { const i = mon(e); if (!i) return; const v = i.value.replace(/\D/g, '').replace(/^0+/, ''); if (v !== i.value) i.value = v; gtMonFit(i); clearTimeout(GT_TYPE); GT_TYPE = setTimeout(() => gtMonSet(i), 450); });
  $('gov').addEventListener('keydown', e => { const i = mon(e); if (i && e.key === 'Enter') { e.preventDefault(); i.blur(); } });
  $('gov').addEventListener('focusin', e => { const i = mon(e); if (i) { gtMonSet(i); i.select(); } });
  $('gov').addEventListener('focusout', e => { const i = mon(e); if (!i) return; gtMonSet(i); setTimeout(() => { if ($('gov').classList.contains('open')) gtPaint(); }, 0); });
  // the small graph: the mouse over it or a finger drawn along it reads it; a tap or a click opens the large one
  { const svg = $('gsvg'); let d = null;
    svg.addEventListener('pointerdown', e => { d = {x: e.clientX, y: e.clientY, moved: false}; });
    svg.addEventListener('pointermove', e => { if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7) d.moved = true; if (e.pointerType === 'mouse' || (d && d.moved)) gtHover(e); });
    svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { const g = $('gt-hover'); if (g) g.style.display = 'none'; } });
    svg.addEventListener('click', () => { const drag = d && d.moved; d = null; if (!drag && svg._gt) { GT_BIG = 'big'; gtPaint(); } });
    if (window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) $('ggrow').lastChild.textContent = 'Click the Graph to Enlarge'; }
  $('gbig').addEventListener('pointerdown', gtBigMove);
  $('gbig').addEventListener('pointermove', gtBigMove);
  let t = 0; window.addEventListener('resize', () => { if (!GT_BIG || !$('gov').classList.contains('open')) return; cancelAnimationFrame(t); t = requestAnimationFrame(gtPaint); });
}

grShowMode();

// THE IPHONE APP'S REVIEW BUTTON (2026-11-11; Brett: on a slab's sheet in the app, "remove that part and replace it with the
// review button that we have on the site"): the app opens this page in its own web view at #review/<card>/<grader>/<grade>
// (or, once the page is open, calls grReviewOpen) and this card's Review opens - the same Review as the graded view's
// button, its Same card / Not the same card answers saved the same way. When the Review is closed the app is told, and
// it closes its sheet.
// THE PHONE APPS' TREND BUTTON (2026-12-19; Brett: "in the phone app, and website, i want the review button and trend button for
// each slab"): the same way in, with _trend on the end of the grade (#review/<card>/<grader>/<grade>_trend, or grReviewOpen
// with that key) - the apps pass the grade through as it is, so neither needed an update - and the slab's Trend opens instead.
// ONLY THE REVIEW OR THE TREND ON THE SCREEN (same day): opened this way the page is on a phone, in the app's sheet or a new
// tab, and the page behind is several times a phone's width - a phone browser that can zoom out lays the overlay out over that
// whole width, and the box sat off the screen. So while a Review or a Trend opened this way is up, the page behind is not
// drawn (html.ovsolo, style.css); it comes back when both are shut.
let GR_SHEET = false;
let GR_TELL = () => {};                                    // tells the app that holds this page (the iPhone app's sheet, the phone app's frame): ready / opened / closed
function grSheetSolo() { document.documentElement.classList.toggle('ovsolo', GR_SHEET && !!document.querySelector('#bov.open, #gov.open')); }
function grSheetClose() { $('gov').classList.remove('open'); $('bov').classList.remove('open'); }   // the app shut its frame (Back): the pop-ups in here go too
async function grReviewOpen(key) {
  GR_SHEET = true;
  const trend = /_trend$/.test(String(key));
  if (trend) key = String(key).replace(/_trend$/, '');
  try { await grLoad(); } catch (e) {}
  if (GR.slim) { try { await grDetail(+String(key).split('|')[0]); } catch (e) {} }   // the phone version: the card in whole, every grade
  const already = $('bov').classList.contains('open') || $('gov').classList.contains('open');   // (then no pop-up "comes up": the app is told below)
  if (!GR.rows || !grRowOfKey(key)) {
    const [c, g, k] = String(key).split('|');
    $('btitle').textContent = 'Not in the graded view';
    $('bsub').textContent = '';
    $('bbody').innerHTML = GR.err ? '<p>The graded view’s data did not load: ' + esc(GR.err) + '</p>'
      : '<p>The graded view has no ' + esc(String(g || '').toUpperCase() + ' ' + String(k || '').replace(/^g/, '').replace('_', '.')) + ' row for this card (PriceCharting card ' + esc(c) + '), so there is no ' + (trend ? 'Trend' : 'Review') + ' to show for it yet.</p>';
    $('gov').classList.remove('open'); $('bov').classList.add('open');
    if (already) GR_TELL('opened');
    return;
  }
  // (the app's sheet may have been shut with its own Done while the last Review or Trend was still up in here: that one goes
  // as this one opens - in the same step, so the app is not told 'closed' in between)
  if (trend) { $('bov').classList.remove('open'); grOpenTrend(key); } else { $('gov').classList.remove('open'); grOpenReview(key); }
  if (already) GR_TELL('opened');                          // (one was up already, so the watcher below sees no change: the app's frame waits for this)
}
(() => {
  const ios = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.sscReview;
  // the phone app's frame (the shell, rv.html): the app is told ready / opened / closed through its own function (page/app/app.js sscRvMsg)
  let up = null; try { up = SHELL && window.parent !== window && typeof window.parent.sscRvMsg === 'function' ? window.parent : null; } catch (e) {}
  GR_TELL = cmd => { if (ios && cmd === 'closed') { try { ios.postMessage({cmd}); } catch (e) {} } if (up) { try { up.sscRvMsg(cmd); } catch (e) {} } };   // (the iPhone app's old Review sheet only ever heard 'closed')
  // opened when the first of the two pop-ups comes up, closed when the last one goes: one message a change (a Review giving way
  // to a Trend, or a Trend opened over a Review and shut again, is no change)
  const anyOpen = () => $('bov').classList.contains('open') || !!($('gov') && $('gov').classList.contains('open'));
  let was = anyOpen();
  const watch = () => { grSheetSolo(); const now = anyOpen(); if (now === was) return; was = now; if (ios || up) GR_TELL(now ? 'opened' : 'closed'); };
  for (const id of ['bov', 'gov']) if ($(id)) new MutationObserver(watch).observe($(id), {attributes: true, attributeFilter: ['class']});
  if (up) setTimeout(() => GR_TELL('ready'), 0);            // (after the whole page's script has run)
  const fromHash = h => { const m = /^#review\/(\d+)\/([a-z]+)\/(g[0-9a-z_]+)$/.exec(h || ''); return m ? m[1] + '|' + m[2] + '|' + m[3] : null; };
  const first = fromHash(typeof START_HASH === 'string' ? START_HASH : location.hash);
  if (first) grReviewOpen(first);
  window.addEventListener('hashchange', () => { const k = fromHash(location.hash); if (k) { history.replaceState(null, '', location.pathname + location.search); grReviewOpen(k); } });
})();
