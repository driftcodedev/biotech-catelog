"""THE SPIKE CHECK (2026-12-28): is a slab's Card Ladder price standing on a spike that may not hold?

Brett, over a Lapras EX #99 PSA 9 whose Most You Can Pay read $1,757 while its last sale was $1,325: "I thought we were
protecting against this ... We need a protective measure, not just against Lapras, but all cards", on the way up as on the
way down, without blocking too many. Researched in card-data data/graded/research (E196 - E201, notes 35 - 40; the rules
below are note 40's, number for number), explained to him as three questions and three lights; then: "That makes sense
please integrate this change into the build and details."

THE THREE QUESTIONS, asked of every PSA / CGC line of every Card Ladder page as of the day the page was last read:
  1. DID THE PRICE JUMP?  run = the CL price (cl_sales.standard) over the line's OLD LEVEL - the middle of its sales of
     3 to 6 months before (90 - 180 days; under 3 sales there: 90 - 365 days). A SPIKE is a run of 1.5x or more.
  2. DID ITS PEERS JUMP TOO?  Four witnesses, each "the recent 60 days against 3 - 6 months before" (mean log prices):
     the card's OTHER GRADES (this page's other lines), the other cards of its SET, of its POKEMON and of its ERA (the
     middle of the other pages' own middles). peers = the middle of the four. Beyond its peers = run / peers.
  3. IS THE NEW PRICE PROVEN?  3 or more sales at 1.4x the old level or higher in the last 90 days, the first of them
     over 30 days ago, the newest 3 sales at 90%+ of the CL price, and the slab not priced at or above the next grade up.

THE THREE LIGHTS (LEVELS):
  RED (2)    a spike that is 2x its own other grades, or 2x its peers, or doubled with the newest 3 sales under 95% of the
             CL price, or carries 3+ of six warning signs, or is not proven and 1.5x beyond its peers. Also (the set rule,
             newer eras' kinds only): up 1.3x or more while the other cards of its set fell 5%+ in the last month.
  AMBER (1)  a spike 1.5x beyond its peers or its other grades, or not proven and 1.25x beyond its peers, or with the
             newest 3 sales under 90% of the CL price; a line that WAS red at one of its last eight weekly looks (two
             months); an EARLY jump (up 25%+ on the month before, 25%+ beyond its peers' month, a high sale under 30 days
             old); the set rule in the older eras' kinds.
  CLEAR (0)  everything else.
What the phone does with them (page/app, calc): the price a slab is expected to sell for is lowered - amber by 10%; red to
the lowest of 15% lower, halfway back to where its peers put it (sqrt(old level x peers x CL price)) and the average of its
last 4 sales with no rise added - so the Chance, Total ROI and Most You Can Pay follow. WAVE: when 9% or more of freshly
read lines are red for a spike reason, a red slab is no buy at any price (the forward test of note 40: bought at red's own
limit in October 2026's wave, none of 57 made money).

WHAT THE RESEARCH MEASURED (34,587 past would-be buys at his minimums, sold 2 months on): at his ask red made money 37%,
amber 56%, clear 69%; bought at each level's own limit 70 / 65 / 61%. Forward test (15 Oct - 8 Nov 2026, dates nothing was
tuned on, one month on): red 69% fell 25%+, amber 29%, clear 7.5%. Spike by spike: 93% of the collapses were red or amber
at or before their peak; 15% of the spikes that held were ever red. IT CANNOT tell the collapses it misses from the spikes
that hold (they look alike on every measure), and it reads only what is on the page: a page read weeks ago is judged as of
that day.

TWO THINGS DIFFER FROM THE RESEARCH PANEL, both measured: the Pokemon is the card's name on its Card Ladder page
(cl_sales.poke_name - known for every page; the panel had Card Ladder's index id for 7,052 of 15,969 pages: 1% of past
line-dates change level, the results are the same to a point), and a line is judged as of its page's read day, with its
set / Pokemon / era taken from the nearest weekly date (the panel judged on the weekly dates themselves). Lines of 6 - 11
sales are judged too (the panel started at 12).

run(pages, meta, today) -> {"lines": {(page, grade key): rec}, "wave": {...}, "n": {...}}; rec: see _rec(). app_row(rec,
cell) -> the phone's row field 16. Never raises on one bad line; graded_site.py calls it inside try / except.
"""
import datetime as dt
import math
import warnings

import numpy as np

import cl_sales as cs

STEP = 7                       # days between a line's looks back
BACK = 8                       # looks back for "was red in the last two months"
GRID = 30                      # weekly dates the set / Pokemon / era middles are kept for
MIN_SALES = 6                  # a line needs this many sales on file to be looked at
BIG = 40                       # a group of this many pages uses its own middle (smaller ones leave the page itself out)
SPIKE = 1.5                    # the CL price over the old level: a spike
HIGH = 1.4                     # a high sale: this many times the old level
LN = math.log
WAVE_DAYS = 21                 # the wave is read on pages read this recently ...
WAVE_MIN = 1000                # ... once they hold this many priced lines
WAVE_ON = 0.09                 # red for a spike reason on this share of them: a wave
BAND = (50.0, 5000.0)          # the wave counts lines priced in the app's own range
NEWER = ("np_b", "np_t", "nf_b", "nf_t", "nfo", "cgc", "new")   # the kinds the set rule is red in (graded_forecast.CELLS)
ERAS = {"Vintage": 0, "Classic": 1, "Mid Era": 2, "Modern": 3, "Contemporary": 4}

# rec["why"]: what is true of the line (bits)
W_OG2, W_P2, W_DBL, W_3, W_NP15, W_P15, W_OG15, W_NP125, W_Q90, W_MEM, W_EARLY, W_SET, W_SPIKE, W_PROVEN, W_INV = [1 << i for i in range(15)]
WHY = {W_OG2: "2x its own other grades", W_P2: "2x its peers", W_DBL: "doubled, newest 3 sales under 95% of the CL price",
       W_3: "3+ warning signs", W_NP15: "not proven, 1.5x beyond its peers", W_P15: "1.5x beyond its peers",
       W_OG15: "1.5x beyond its other grades", W_NP125: "not proven, 1.25x beyond its peers",
       W_Q90: "newest 3 sales under 90% of the CL price", W_MEM: "was red in the last two months", W_EARLY: "early jump",
       W_SET: "up 1.3x while its set fell 5%+ last month", W_SPIKE: "a spike", W_PROVEN: "proven", W_INV: "at or above the next grade up"}


def era_no(name, year=None):
    """An era's name ("Vintage?" counts as Vintage) -> 0 .. 4; else by the card's year; -1: not known."""
    k = ERAS.get(str(name or "").rstrip("?").strip())
    if k is not None:
        return k
    try:
        y = int(str(year or "")[:4])
    except ValueError:
        return -1
    return -1 if not y else 0 if y <= 2002 else 1 if y <= 2006 else 2 if y <= 2013 else 3 if y <= 2019 else 4


def _gm(d, cl, DN, a, b, mn=2):
    """The mean of ln(price) of the sales in (date - a, date - b] for every date of DN; nan under mn sales. cl: [0, cumsum(ln v)]."""
    j0 = np.searchsorted(d, DN - a, side="right")
    j1 = np.searchsorted(d, DN - b, side="right")
    k = j1 - j0
    with np.errstate(invalid="ignore", divide="ignore"):
        return np.where(k >= mn, (cl[j1] - cl[j0]) / np.maximum(k, 1), np.nan)


def _med(X, axis=0):
    with warnings.catch_warnings():                          # an all-nan column is an answer here (nan), not a fault
        warnings.simplefilter("ignore")
        return np.nanmedian(X, axis)


def group_run(keys, X, big=BIG):
    """For each page: the middle of X (pages x dates) over the OTHER pages with the same key; a group of `big`+ pages uses
    the whole group's middle. A page with no key, or alone under its key: nan."""
    out = np.full(X.shape, np.nan, np.float32)
    G = {}
    for i, k in enumerate(keys):
        if k not in ("", None, -1):
            G.setdefault(k, []).append(i)
    for ix in G.values():
        ix = np.array(ix)
        Z = X[ix]
        if len(ix) >= big:
            out[ix] = _med(Z, 0)
        elif len(ix) >= 2:
            for j, i in enumerate(ix):
                out[i] = _med(np.delete(Z, j, 0), 0)
    return out


def _f(x):
    return float(x) if x is not None and x == x and abs(x) != float("inf") else None


def run(pages, meta, today, snap=False):
    """pages: {page: a cl_sales.load() page}; meta: {page: {"set": Card Ladder's set name, "poke": the Pokemon
    (cl_sales.poke_name), "era": 0..4 or -1}}; today: the build day (cl_sales.day_no). snap (tests): judge on the weekly
    grid itself - the newest grid date at or before the page's read - as the research panel did."""
    pids = [p for p in pages if (pages[p] or {}).get("s")]
    NP = len(pids)
    GD = today - STEP * np.arange(GRID - 1, -1, -1)          # the weekly grid, oldest first; GD[-1] is today
    PRUN = np.full((NP, GRID), np.nan, np.float32)
    PFALL = np.full((NP, GRID), np.nan, np.float32)
    work = [None] * NP
    for pi, pid in enumerate(pids):
        p = pages[pid]
        G = [gk for gk, (d, v) in p["s"].items() if len(d) >= MIN_SALES]
        if not G:
            continue
        try:
            R = cs.day_no(p["read"]) if p.get("read") else max(int(p["s"][g][0][-1]) for g in G)
        except Exception:                                    # noqa: BLE001
            continue
        R = min(int(R), int(today))
        R0 = int(today - STEP * math.ceil((today - R) / STEP)) if snap else R
        DNp = R0 - STEP * np.arange(BACK + 1)                # the line's own looks: the read day, then a week apart
        ORg, OFg, RECo, ORo, OFo = [], [], [], [], []
        for gk in G:
            d, v = p["s"][gk]
            cl = np.concatenate([[0.0], np.cumsum(np.log(v))])
            ORg.append(_gm(d, cl, GD, 60, 0) - _gm(d, cl, GD, 180, 90))
            OFg.append(_gm(d, cl, GD, 30, 0) - _gm(d, cl, GD, 90, 30))
            rec = _gm(d, cl, DNp, 60, 0)
            RECo.append(rec)
            ORo.append(rec - _gm(d, cl, DNp, 180, 90))
            OFo.append(_gm(d, cl, DNp, 30, 0) - _gm(d, cl, DNp, 90, 30))
        PRUN[pi] = _med(np.array(ORg), 0)
        PFALL[pi] = _med(np.array(OFg), 0)
        work[pi] = (G, R, DNp, np.array(RECo), np.array(ORo), np.array(OFo))
    M = [meta.get(p) or {} for p in pids]
    sets, pokes, eras = [m.get("set") or "" for m in M], [m.get("poke") or "" for m in M], [m.get("era", -1) if m.get("era") is not None else -1 for m in M]
    SETR, SETF = group_run(sets, PRUN), group_run(sets, PFALL)
    MONR, MONF = group_run(pokes, PRUN), group_run(pokes, PFALL)
    ERAR, ERAF = group_run(eras, PRUN, big=1), group_run(eras, PFALL, big=1)
    ln15, ln2, ln125 = LN(1.5), LN(2.0), LN(1.25)
    lines, n = {}, {"pages": 0, "lines": 0, "red": 0, "amber": 0, "set": 0, "clear": 0, "spikes": 0, "err": 0}
    wv = [0, 0]                                             # the wave: fresh priced lines, those red for a spike reason
    for pi, pid in enumerate(pids):
        if work[pi] is None:
            continue
        G, R, DNp, RECo, ORo, OFo = work[pi]
        p = pages[pid]
        n["pages"] += 1
        gno = [cs.grade_no(g) for g in G]
        grd = [g.split("|")[0] for g in G]
        gj = (GRID - 1 - np.round((today - DNp) / STEP)).astype(int)   # each look's place on the grid (under 0: off it)
        pm = _prev_month(int(DNp[0]))                        # the calendar month before the read's own (his minimums count its sales)
        for gi, gk in enumerate(G):
            try:
                d, v = p["s"][gk]
                oth = np.arange(len(G)) != gi
                ups = [j for j in np.argsort([x if x is not None else 99 for x in gno])
                       if grd[j] == grd[gi] and gno[j] is not None and gno[gi] is not None and gno[j] > gno[gi]]
                I = np.searchsorted(d, DNp, side="right")
                ogrv = _med(ORo[oth], 0) if oth.any() else np.full(BACK + 1, np.nan)   # its other grades' run at every look
                rec0, memk = None, 0
                for k in range(BACK + 1):
                    e, i = int(DNp[k]), int(I[k])
                    j90l = int(np.searchsorted(d, e - 90))
                    o = v[int(np.searchsorted(d, e - 180)):j90l]
                    if len(o) < 3:
                        o = v[int(np.searchsorted(d, e - 365)):j90l]
                    old = float(np.median(o)) if len(o) >= 3 else float("nan")
                    j90 = int(np.searchsorted(d, e - 90, side="right"))
                    w90 = v[j90:i]
                    if k and not (old == old and len(w90) and float(w90.max()) >= SPIKE * old):
                        continue                             # an earlier look can only matter if it was a spike
                    std = cs.standard(d, v, e)[0]
                    if not std:
                        if k == 0:
                            break                            # no CL price as of the read: the line is not judged
                        continue
                    std = float(std)
                    run_ = std / old if old == old and old > 0 else float("nan")
                    rr = run_ if run_ == run_ else 1.0
                    sp = rr >= SPIKE
                    if k and not sp:
                        continue
                    lrun = LN(run_) if run_ == run_ else float("nan")
                    L = [float(q) for dd, q in zip(d[max(0, i - 5):i], v[max(0, i - 5):i]) if dd > e - 90][::-1]
                    q3 = float(np.median(L[:3])) / std if L else float("nan")
                    nhi, hiage = 0, float("nan")
                    if old == old and len(w90):
                        hx = np.nonzero(w90 >= HIGH * old)[0]
                        nhi = len(hx)
                        if nhi:
                            hiage = e - int(d[j90 + hx[0]])
                    up_now = float("nan")
                    for j in ups:
                        if np.isfinite(RECo[j][k]):
                            up_now = float(RECo[j][k]) - LN(std)
                            break
                    inv = up_now == up_now and up_now <= 0.05
                    ogr = float(ogrv[k])
                    g = int(gj[k])
                    setr, monr, erar = (float(SETR[pi, g]), float(MONR[pi, g]), float(ERAR[pi, g])) if g >= 0 else (float("nan"),) * 3
                    wit = [x for x in (ogr, setr, monr, erar) if x == x]
                    peer = float(np.median(wit)) if wit else float("nan")
                    xp = (lrun - peer) if lrun == lrun else 0.0
                    xog = lrun - ogr
                    proven = nhi >= 3 and hiage > 30 and not inv and q3 >= 0.9
                    cnt = ((xp >= ln15) + (xp >= ln2) + (nhi <= 2) + (hiage <= 30) + inv + (q3 < 0.9)) if sp else 0
                    c_og2, c_p2, c_dbl, c_3, c_np15 = xog >= ln2, xp >= ln2, rr >= 2 and q3 < 0.95, cnt >= 3, (not proven) and xp >= ln15
                    red = bool(sp and (c_og2 or c_p2 or c_dbl or c_3 or c_np15))
                    if k:
                        if red and not memk:
                            memk = k
                        continue
                    # ---- the read day itself
                    c_p15, c_og15, c_np125, c_q90 = xp >= ln15, xog >= ln15, (not proven) and xp >= ln125, q3 < 0.9
                    amb = bool(sp and not red and (c_p15 or c_og15 or c_np125 or c_q90))
                    b1 = v[int(np.searchsorted(d, e - 60, side="right")):int(np.searchsorted(d, e - 30, side="right"))]
                    lr1 = LN(std / float(np.median(b1))) if len(b1) else float("nan")
                    ogf = float(_med(OFo[oth][:, 0])) if oth.any() else float("nan")
                    setf, monf, eraf = (float(SETF[pi, g]), float(MONF[pi, g]), float(ERAF[pi, g])) if g >= 0 else (float("nan"),) * 3
                    wit1 = [x for x in (ogf, setf, monf, eraf) if x == x]
                    xp1 = lr1 - (float(np.median(wit1)) if wit1 else float("nan"))
                    early = bool(lr1 >= ln125 and xp1 >= ln125 and nhi >= 1 and hiage <= 30)
                    setfall = bool(rr >= 1.3 and setf <= LN(0.95))
                    why = 0
                    if sp:
                        why |= W_SPIKE | (W_OG2 * bool(c_og2)) | (W_P2 * bool(c_p2)) | (W_DBL * bool(c_dbl)) | (W_3 * bool(c_3)) | (W_NP15 * bool(c_np15)) \
                            | (W_P15 * bool(c_p15)) | (W_OG15 * bool(c_og15)) | (W_NP125 * bool(c_np125)) | (W_Q90 * bool(c_q90)) | (W_PROVEN * bool(proven))
                    why |= W_INV * bool(inv)
                    fair = old * math.exp(peer if peer == peer else 0.0) if old == old else float("nan")
                    b4 = float(np.mean(L[:4])) if L else float("nan")
                    lm = int(np.searchsorted(d, pm[1]) - np.searchsorted(d, pm[0]))
                    n365 = i - int(np.searchsorted(d, e - 365, side="right"))
                    rec0 = {"red": red, "amb": amb, "early": early, "setfall": setfall, "why": why, "std": std, "old": _f(old), "run": _f(run_),
                            "peer": _f(peer), "og": _f(ogr), "set": _f(setr), "mon": _f(monr), "era": _f(erar), "q3": _f(q3), "nhi": int(nhi),
                            "hiage": _f(hiage), "m1": _f(lr1), "set1": _f(setf), "half": _f(math.sqrt(fair * std)) if fair == fair and fair > 0 else None,
                            "b4": _f(b4), "read": int(R), "e": e, "mine": bool(lm >= 3 and n365 >= 48), "cnt": int(cnt)}
                if rec0 is None:
                    continue
                mem = bool(memk and not rec0["red"] and not rec0["amb"])
                rec0["memk"] = memk
                rec0["early"] = bool(rec0["early"] and not rec0["red"] and not rec0["amb"] and not mem)
                rec0["rf"] = bool(rec0["setfall"] and not rec0["red"])           # the set rule: red in the newer eras' kinds, amber in the older
                rec0["why"] |= (W_MEM * mem) | (W_EARLY * rec0["early"]) | (W_SET * rec0["rf"])
                rec0["lv"] = 2 if rec0["red"] else 1 if (rec0["amb"] or mem or rec0["early"]) else 0
                lines[(pid, gk)] = rec0
                n["lines"] += 1
                n["spikes"] += bool(rec0["why"] & W_SPIKE)
                n["red" if rec0["lv"] == 2 else "amber" if rec0["lv"] == 1 else "set" if rec0["rf"] else "clear"] += 1
                if R >= today - WAVE_DAYS and BAND[0] <= rec0["std"] <= BAND[1]:
                    wv[0] += 1
                    wv[1] += rec0["red"]
            except Exception:                                # noqa: BLE001
                n["err"] += 1
    share = wv[1] / wv[0] if wv[0] else None
    return {"lines": lines, "n": n,
            "wave": {"n": wv[0], "red": wv[1], "share": round(share, 4) if share is not None else None,
                     "on": 1 if (share is not None and wv[0] >= WAVE_MIN and share >= WAVE_ON) else 0, "days": WAVE_DAYS, "at": WAVE_ON}}


def _prev_month(e):
    """The calendar month before the day's own month -> (its first day, the first day after it), as day numbers."""
    x = dt.date(2000, 1, 1) + dt.timedelta(days=int(e))
    b = x.replace(day=1)
    a = (b - dt.timedelta(days=1)).replace(day=1)
    return (a - dt.date(2000, 1, 1)).days, (b - dt.date(2000, 1, 1)).days


def level(rec, cell=None):
    """The line's level with the set rule settled by its kind (graded_forecast.CELLS' key; None / unknown: an older-era
    kind) -> 0 clear, 1 amber, 2 red."""
    if rec is None:
        return 0
    if rec.get("rf"):
        return 2 if cell in NEWER else max(1, rec["lv"])
    return rec["lv"]


def _x100(lg):
    return int(round(math.exp(lg) * 100)) if lg is not None else None


def app_row(rec, cell=None):
    """The phone's row field 16 (page/app, data.bin): None = not judged; else
    [level 0 / 1 / 2, why (bits, WHY), the run x100 (the CL price over its level of 3 - 6 months before; None: no old level),
     its peers' run x100, other grades x100, set x100, Pokemon x100, era x100 (None: no such witness),
     the newest 3 sales over the CL price x100, high sales in 90 days, days since the first of them,
     the CL price over the month before x100, its set's last month x100, weeks since it was last red (0: was not),
     halfway back to its peers over the CL price x1000, the average of its last 4 sales over the CL price x1000]
    - a clear line that is no spike carries the first three only."""
    if rec is None:
        return None
    lv = level(rec, cell)
    run_ = int(round(rec["run"] * 100)) if rec.get("run") else None
    if not lv and not (rec["why"] & W_SPIKE):
        return [0, rec["why"], run_]
    std = rec["std"]
    return [lv, rec["why"], run_, _x100(rec.get("peer")), _x100(rec.get("og")), _x100(rec.get("set")), _x100(rec.get("mon")), _x100(rec.get("era")),
            int(round(rec["q3"] * 100)) if rec.get("q3") is not None else None, rec["nhi"],
            int(rec["hiage"]) if rec.get("hiage") is not None else None, _x100(rec.get("m1")), _x100(rec.get("set1")), rec.get("memk") or 0,
            int(round(rec["half"] / std * 1000)) if rec.get("half") else None, int(round(rec["b4"] / std * 1000)) if rec.get("b4") else None]


def page_meta(prof_page, eras=None):
    """{page: {"set", "poke", "era"}} from the Card Ladder profile summaries (graded_site.load_profiles, by page) and, where
    given, the site's own era of the page ({page: era name})."""
    out = {}
    for pg, o in prof_page.items():
        out[pg] = {"set": str(o.get("set") or ""), "poke": cs.poke_name(o.get("subject")) if o.get("subject") else "",
                   "era": era_no((eras or {}).get(pg), o.get("year"))}
    return out
