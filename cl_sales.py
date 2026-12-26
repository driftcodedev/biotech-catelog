"""cl_sales.py - Card Ladder's own sales, as the graded view and the graded Forecast read them (2026-11-05).

Brett, 2026-11-05: "Moving forward card ladder will be used as the primary reference point, and PC will be there to
confirm matching"; "we need to change statistics to be based on card ladder, the stats columns"; the Forecast's
calculations use Card Ladder only ("id rather keep PC out completely of forcast, but only as it applies to the
calculations. i still want to see the pc price and sales in the rows").

The sales come from card-data data/cardladder/lines/ (card-data tools/clingest/cl_lines.py writes it; load() here reads
the same format - keep the two in step): one record per Card Ladder page read, each holding only the sales not on file
before, per grader|grade: [minutes since 2000-01-01 UTC as gaps, price, kind] (kind 0 auction, 1 best offer, 2 fixed
price, 3 other, +4 qualifier, +8 autograph grade), and Card Ladder's value per grade at that read.

THE STANDARD PRICE (Brett, 2026-11-05, decision 1): the robust middle (Hodges-Lehmann: the median of every pairwise
average) of the grade's sales in the 30 days to the page's last read, needing 3 sales; with fewer, 60 days, then 90; with
fewer than 3 even then, no price. Sales Card Ladder marks with a qualifier or an autograph grade are left out of every
figure here. Card Ladder's own value is shown beside it (at its top confidence it is the last sale: within 2% of it 78%
of the time).
"""
import glob
import gzip
import json
import os
import re
from datetime import date, datetime, timedelta, timezone

import numpy as np

EPOCH_DAY = date(2000, 1, 1).toordinal()
WINDOWS = (30, 60, 90)
STD_MIN = 3
HL_MAX = 60                                                 # past this many sales the median (the same thing, near enough)


def files(lines_dir):
    return sorted(glob.glob(os.path.join(lines_dir, "base_*.jsonl.gz"))) + sorted(glob.glob(os.path.join(lines_dir, "*", "cl_lines_*.jsonl.gz")))


def load(lines_dir, graders=("psa", "cgc")):
    """Every page on file -> {pid: {"pcs", "read" (newest, YYYY-MM-DD), "reads", "cv": [(read, t, {gk: [value, conf,
    last sold, pop]})], "s": {gk: (days since 2000-01-01, prices)}, "m": {gk: minutes since 2000-01-01}, "k": {gk:
    kinds}}} - plain sales only (no qualifier / autograph), sorted by time, a sale on file twice counted once."""
    pages, parts, gone, seq = {}, {}, {}, 0
    for f in files(lines_dir):
        with gzip.open(f, "rt", encoding="utf-8") as fh:
            for line in fh:
                r = json.loads(line)
                pid = r.get("pid")
                if not pid:
                    continue
                P = pages.setdefault(pid, {"pcs": set(), "read": "", "reads": [], "cv": [], "s": {}, "m": {}, "k": {}})
                if r.get("pc") is not None:
                    P["pcs"].add(r["pc"])
                rd = r.get("read") or ""
                P["reads"].append(rd)
                P["read"] = max(P["read"], rd)
                if r.get("cv"):
                    P["cv"].append((rd, r.get("t") or 0, r["cv"]))
                for gk, enc in (r.get("s") or {}).items():
                    if gk.split("|", 1)[0] not in graders or not enc:
                        continue
                    a = np.asarray(enc, dtype=np.float64)
                    parts.setdefault((pid, gk), []).append(np.column_stack([np.cumsum(a[:, 0]), a[:, 1], a[:, 2], np.full(len(a), seq)]))
                # SALES CARD LADDER TOOK BACK (2026-12-09, cl_lines.py gone_of): "x" names the sales on file that a later
                # read of the page no longer shows (unpaid, cancelled, a corrected price) - gone for every record before it
                for gk, L in (r.get("x") or {}).items():
                    for m, p in L:
                        gone.setdefault((pid, gk), []).append((int(m), int(round(float(p) * 100)), seq))
                seq += 1
    for (pid, gk), L in parts.items():
        a = np.concatenate(L) if len(L) > 1 else L[0]
        for m, c, q in gone.get((pid, gk), ()):
            a = a[~((a[:, 0] == m) & (np.round(a[:, 1] * 100) == c) & (a[:, 3] < q))]
        if not len(a):
            continue
        if len(L) > 1:
            cents = np.round(a[:, 1] * 100)
            o = np.lexsort((cents, a[:, 0]))
            a, cents = a[o], cents[o]
            keep = np.ones(len(a), bool)
            keep[1:] = (a[1:, 0] != a[:-1, 0]) | (cents[1:] != cents[:-1])
            a = a[keep]
        a = a[a[:, 2] < 4]                                  # no qualifier, no autograph grade
        if len(a):
            pages[pid]["s"][gk] = ((a[:, 0] // 1440).astype(np.int32), a[:, 1].copy())
            pages[pid]["m"][gk] = a[:, 0].astype(np.int64)  # each sale's minute and kind, in the same order (price checks)
            pages[pid]["k"][gk] = a[:, 2].astype(np.int8)
    for P in pages.values():
        P["cv"].sort(key=lambda x: (x[0], x[1]))
    return pages


def day_no(d):
    """YYYY-MM-DD (or a date) -> days since 2000-01-01."""
    if isinstance(d, str):
        d = date.fromisoformat(d[:10])
    return d.toordinal() - EPOCH_DAY


def day_str(n):
    return date.fromordinal(int(n) + EPOCH_DAY).isoformat()


_IU = {}


def hl(x):
    """Hodges-Lehmann estimate (the median of every pairwise average, each value with itself included); the median past
    HL_MAX values."""
    x = np.asarray(x, dtype=np.float64)
    n = len(x)
    if n == 0:
        return float("nan")
    if n == 1:
        return float(x[0])
    if n > HL_MAX:
        return float(np.median(x))
    iu = _IU.get(n)
    if iu is None:
        iu = _IU[n] = np.triu_indices(n)
    return float(np.median((x[:, None] + x[None, :])[iu] / 2))


def window(days, prices, end, span):
    """The sales of the span days ending on day end (inclusive)."""
    lo = np.searchsorted(days, end - span + 1, side="left")
    hi = np.searchsorted(days, end, side="right")
    return prices[lo:hi]


def standard(days, prices, end):
    """The standard price as of day end -> (price, window days, sales in it) or (None, None, n in 90 days)."""
    for span in WINDOWS:
        w = window(days, prices, end, span)
        if len(w) >= STD_MIN:
            return round(hl(w), 2), span, int(len(w))
    return None, None, int(len(window(days, prices, end, WINDOWS[-1])))


# THE LAST FIVE SALES (2026-12-25, Brett: "when someone goes to open up their card in card ladder, they'll look at the price, but
# they'll also be presented with the 5 most recent sales"; "I'm thinking we should do average for those 5 ... If I tell them, oh, the
# Hodges of the 5, they're not going to know what that is"). What the phone app's ask is under (g77): the plain average of the slab's
# last N sales (Show's Recent Sales to Use, 5 to start with; 1 = the CL value), none older than RECENT_DAYS. The CL Price stays standard(). Against the next 30 days' median, 74,694
# month-ends 2024-01..2026-10 of lines with 3+ sales in the month and 48+ in the year: the average of the last 5 9.1% off (hl() of
# them 8.7%), of the last 3 9.6%, the last sale alone 11.6%, standard() above 9.2%. standard() stays the CL Price everywhere: what a
# slab is expected to sell for, what the price checks and the model are measured on.
RECENT_N, RECENT_DAYS = 5, 90
_NAMED = re.compile(r"\b(PSA|CGC|BGS|BECKETT|SGC|TAG|ACE)\s*[-:]?\s*(?:GEM\s*(?:MINT|MT)\s*|MINT\s*|NM-?MT\s*|PRISTINE\s*|PERFECT\s*|GRADED\s*|GRADE\s*)?(10|[1-9](?:\.5)?)(?![\d./])", re.I)


def recent_avg(days, prices, end, ns=(2, 3, 4, 5)):
    """The average of the last n sales to day end, for each n (fewer when RECENT_DAYS holds fewer; nan: none)."""
    lo, hi = np.searchsorted(days, end - RECENT_DAYS + 1, side="left"), np.searchsorted(days, end, side="right")
    return [float(np.mean(prices[max(lo, hi - n):hi])) if hi > lo else float("nan") for n in ns]


def recent_sales(days, prices, end, n=RECENT_N):
    """[(day, price)] of the last n sales to day end, newest first, none older than RECENT_DAYS (what recent_avg averages)."""
    lo, hi = np.searchsorted(days, end - RECENT_DAYS + 1, side="left"), np.searchsorted(days, end, side="right")
    return [(int(days[i]), float(prices[i])) for i in range(hi - 1, max(lo, hi - n) - 1, -1)]


# CARD LADDER'S INDEX, READ BACK FROM ITS OWN VALUES (2026-12-26, card-data research E190; Brett: "a toggle to apply the index so that the 5
# sales numbers would be transformed with respect to the index"). Measured on every value on file (since 2026-10-29): for 14 days after a
# sale the CL value IS that sale; from day 15 on it is the sale x (the index now / the index on the sale's day), and the index is one PER
# POKEMON (its help page: the "last sold" value anchored to "the player's total market index") - every Charizard line read on one day
# with a last sale on one other day stands the same percent off it, whatever the card and the grade. So value / last sale says how far a
# Pokemon's index moved between two days, and all of them together draw its curve: fit_index. Tried on whole lines held out, a value
# came out within 1.4% (typical miss), 71% within 3%, at every age - the same curve for every Pokemon misses by 6.8%. A name with no two values
# has no curve, and a day further than IDX_NEAR from any day of its own is not known: no factor, the sale stays as it sold.
IDX_AGE, IDX_NEAR, IDX_LAM = 15, 30, 0.3
_NOT_NAME = re.compile(r"\b(full art|tag team|team rocket's|ex|gx|v|vmax|vstar|holo|break|lv\.?x|prime|star|legend|sir|m|mega|dark|light|shining|secret|"
                       r"rainbow|reverse|foil|delta species|radiant|shadowless|1st edition)\b")


def poke_name(subject):
    """Card Ladder's name of a card -> the Pokemon its index is of: "Full Art / Charizard Vstar" -> "charizard"."""
    s = re.sub(r"[^a-z& ]", " ", _NOT_NAME.sub(" ", str(subject or "").lower().replace("é", "e")))
    return re.sub(r"\s+", " ", s).strip()


def value_moves(P):
    """Every value on file whose own last sale is known and 15+ days old -> [(line, read day, sale day, ln(value / sale))], one a sale and week."""
    out = {}
    for rd, t, cv in P.get("cv") or []:
        d0 = day_no(rd)
        tmin = (int(t) // 60000 - 946684800 // 60) if t else (d0 + 1) * 1440
        for gk, v in cv.items():
            if gk not in P["s"] or not v or len(v) < 3 or not v[0] or not v[2] or float(v[0]) < 20:
                continue
            days, prices = P["s"][gk]
            hi = int(np.searchsorted(P["m"][gk], tmin, side="right"))
            j = np.flatnonzero(np.abs(prices[:hi] - float(v[2])) < 0.006)
            if len(j) and d0 - int(days[j[-1]]) >= IDX_AGE:
                out[(gk, int(days[j[-1]]), d0 // 7)] = (d0, int(days[j[-1]]), float(np.log(float(v[0]) / float(v[2]))))
    return list(out.values())


def _curve(q, G, lam, rounds=6):
    """The curve (days, ln index) through [(read day, sale day, ln move)]: it keeps to the shape of G where nothing is known; far-off values (Card
    Ladder prices some lines off older sales) lose their say, round by round."""
    q = np.asarray(q, float)
    days = np.unique(q[:, :2]).astype(np.int64)
    a, b, r = np.searchsorted(days, q[:, 0]), np.searchsorted(days, q[:, 1]), q[:, 2]
    n = len(days)
    g = np.interp(days, *G)
    link, dg, i = lam / np.maximum(np.diff(days), 1), np.diff(g), np.arange(n - 1)
    K0, b0 = np.zeros((n, n)), np.zeros(n)
    K0[i, i] += link
    K0[i + 1, i + 1] += link
    K0[i, i + 1] -= link
    K0[i + 1, i] -= link
    K0[-1, -1] += 1e-3
    b0[1:] += link * dg
    b0[:-1] -= link * dg
    w = np.ones(len(r))
    x = g
    for _ in range(rounds):
        K, y = K0.copy(), b0.copy()
        for u, v, s in ((a, a, 1), (b, b, 1), (a, b, -1), (b, a, -1)):
            np.add.at(K, (u, v), s * w)
        np.add.at(y, a, w * r)
        np.add.at(y, b, -w * r)
        x = np.linalg.solve(K, y)
        e = np.abs(x[a] - x[b] - r)
        w = 0.004 / np.maximum(e, 0.004)
        w[e > 0.04] *= 0.05
    return days, x


def fit_index(pages, names):
    """pages {page: load()'s record}, names {page: poke_name} -> {"G": every Pokemon together, "C": {name: (days, ln index, the days with a sale)},
    "n": values read}."""
    by = {}
    for pid, P in pages.items():
        nm = names.get(pid)
        if nm:
            q = value_moves(P)
            if q:
                by.setdefault(nm, []).extend(q)
    al = [x for q in by.values() for x in q if abs(x[2]) < 3]
    if not al:
        return {"G": (np.array([0.0, 1.0]), np.zeros(2)), "C": {}, "n": 0}
    newest = max(x[0] for x in al)
    near = [x for x in al if x[1] >= newest - 1600]
    G = _curve(near[::max(1, len(near) // 40000)], (np.array([0.0, 1.0]), np.zeros(2)), 30.0)
    C = {}
    for nm, q in by.items():
        q = [x for x in q if abs(x[2]) < 3]
        if len(q) >= 2:
            d, x = _curve(q, G, IDX_LAM)
            C[nm] = (d, x - np.interp(d, *G), np.unique([v[1] for v in q] + [v[0] for v in q]))
    return {"G": G, "C": C, "n": len(al)}


def index_factors(IX, name, days, end):
    """What each sale's day (days) is worth on day end: index then -> index on end. 1.0 up to 14 days (Card Ladder leaves a sale as it is), 0.0 not known."""
    c = (IX or {}).get("C", {}).get(name)
    out = []
    for d in days:
        if end - d < IDX_AGE:
            out.append(1.0)
        elif c is None or min(abs(c[2] - d)) > IDX_NEAR or min(abs(c[2] - end)) > IDX_NEAR:
            out.append(0.0)
        else:
            at = lambda t: float(np.interp(t, *IX["G"]) + np.interp(t, c[0], c[1]))
            out.append(float(np.exp(at(end) - at(d))))
    return out


def named_grades(name):
    """The graders and grades a sale's name says: {"PSA 8"}. A number the 80-character limit may have cut is not read."""
    t = str(name or "")
    out = {f"{'BGS' if g.upper() == 'BECKETT' else g.upper()} {n}" for g, n in _NAMED.findall(t)}
    if len(t) >= 78 and out:
        m = list(_NAMED.finditer(t))[-1]
        if m.end() >= len(t) - 1:
            out.discard(f"{m.group(1).upper()} {m.group(2)}")
    return out


def wrong_grade(name, gk):
    """Does the sale's own name say another grade than the line it is filed under? (Brett: "sometimes Card Ladder mistakenly
    puts a wrong grade of that card in their recent sales".) Only when it names one and never this one."""
    g, k = gk.split("|", 1)
    k = re.sub(r"[a-z]+$", "", k[1:]).replace("_", ".")
    said = named_grades(name)
    return bool(said) and re.fullmatch(r"\d+(\.\d)?", k) is not None and f"{g.upper()} {k}" not in said


def last_sales(days, prices, mins, end, gk, names=None, n=RECENT_N):
    """The slab's n newest sales, newest first: [[days before end, price, name or "", 1 = its name says another grade]]."""
    hi, out = np.searchsorted(days, end, side="right"), []
    for i in range(hi - 1, max(-1, hi - 1 - n), -1):
        nm = (names or {}).get((int(mins[i]), int(round(float(prices[i]) * 100))), "")
        out.append([int(end - days[i]), round(float(prices[i]), 2), nm, 1 if wrong_grade(nm, gk) else 0])
    return out


def load_recent_names(recent_dir, page):
    """card-data cardladder/recent/ (tools/clingest/cl_recent.py) -> {page(pid): {gk: {(minute, cents): the sale's name}}}."""
    out = {}
    for f in sorted(glob.glob(os.path.join(recent_dir, "base*.jsonl.gz"))) + sorted(glob.glob(os.path.join(recent_dir, "*", "cl_recent_*.jsonl.gz"))):
        with gzip.open(f, "rt", encoding="utf-8") as fh:
            for line in fh:
                r = json.loads(line)
                D = out.setdefault(page(r.get("pid")), {})
                for gk, L in (r.get("s") or {}).items():
                    d = D.setdefault(gk, {})
                    for m, p, nm in L:
                        if nm:
                            d[(int(m), int(round(float(p) * 100)))] = nm
    return out


def last_month(days, prices, last_m):
    """Last calendar month (YYYY-MM): (Hodges-Lehmann of its sales or None, how many)."""
    y, m = int(last_m[:4]), int(last_m[5:7])
    a = day_no(date(y, m, 1))
    b = day_no(date(y + (m == 12), m % 12 + 1, 1)) - 1
    w = window(days, prices, b, b - a + 1)
    return (round(hl(w), 2) if len(w) else None), int(len(w))


def count(days, end, span):
    return int(np.searchsorted(days, end, side="right") - np.searchsorted(days, end - span + 1, side="left"))


def stats(days, prices, end):
    """The graded view's analysis columns from Card Ladder's sales, as of day end (the page's last read):
    {d7, d30, ts, pos, vol} in percent - d7 / d30: the median of the last 7 / 30 days against the 7 / 30 before (5+ / 3+
    sales in each); ts: the Theil-Sen slope of the last 90 days' sales (5+ sales over 30+ days), % a month; pos (Range
    90d): where the standard price sits between the lowest and highest 30-day price of the last 90 days (a point a
    week, 3+ sales behind each); vol (Volatility): how far a typical sale of the last 90 days sits from their median
    (the median absolute log distance, 5+ sales) - and [n7, n7 before, n30, n30 before, n90]."""
    out = {}
    n = []
    for key, w, mn in (("d7", 7, 5), ("d30", 30, 3)):
        now = window(days, prices, end, w)
        bef = window(days, prices, end - w, w)
        n += [int(len(now)), int(len(bef))]
        if len(now) >= mn and len(bef) >= mn:
            out[key] = round((float(np.median(now)) / float(np.median(bef)) - 1) * 100, 2)
    lo = np.searchsorted(days, end - 89, side="left")
    hi = np.searchsorted(days, end, side="right")
    d90, p90 = days[lo:hi], prices[lo:hi]
    n.append(int(len(p90)))
    if len(p90) >= 5 and int(d90[-1]) - int(d90[0]) >= 30:
        t = d90.astype(np.float64)
        L = np.log(p90)
        if len(p90) > 200:                                  # every pair of 200+ sales is a lot: an even sample keeps the slope
            k = np.linspace(0, len(p90) - 1, 200).astype(int)
            t, L = t[k], L[k]
        iu = np.triu_indices(len(t), 1)
        dt, dl = (t[None, :] - t[:, None])[iu], (L[None, :] - L[:, None])[iu]
        sl = dl[dt != 0] / dt[dt != 0]
        if sl.size:
            out["ts"] = round((float(np.exp(np.median(sl) * 30)) - 1) * 100, 2)
    if len(p90) >= 5:
        lm = np.log(p90)
        out["vol"] = round(float(np.median(np.abs(lm - np.median(lm)))) * 100, 2)
    pts = []
    for back in range(0, 90, 7):                            # a 30-day price a week over the last 90 days
        w = window(days, prices, end - back, 30)
        if len(w) >= STD_MIN:
            pts.append(hl(w))
    if len(pts) >= 4:
        lo_, hi_ = min(pts), max(pts)
        if hi_ > lo_:
            out["pos"] = round((pts[0] - lo_) / (hi_ - lo_) * 100, 2)
    return out, n


def value_now(P, gk):
    """Card Ladder's value of the grade at the page's newest read: [value, confidence, last sold, read] or None."""
    for rd, _, cv in reversed(P.get("cv") or []):
        v = cv.get(gk)
        if v and (v[0] is not None or v[2] is not None):
            return [v[0], v[1], v[2], rd]
    return None


def month_index(days):
    """days since 2000-01-01 -> year x 12 + month - 1 (numpy, vectorised)."""
    d = np.datetime64("2000-01-01") + np.asarray(days).astype("timedelta64[D]")
    return d.astype("datetime64[M]").astype(np.int64) + 1970 * 12


def ym_of(mi):
    return f"{int(mi) // 12}-{int(mi) % 12 + 1:02d}"


def own_values(P, gk):
    """{month index: (read day, value)}: Card Ladder's own value of the grade at the newest read of each month (on file
    since 2026-10-29)."""
    out = {}
    for rd, _, cv in P.get("cv") or []:                     # oldest read first: the newest of a month stays
        v = cv.get(gk)
        if rd and v and v[0]:
            out[int(rd[:4]) * 12 + int(rd[5:7]) - 1] = (day_no(rd), float(v[0]))
    return out


def monthly(days, prices, own=None):
    """[[YYYY-MM, n, Hodges-Lehmann, value], ...] - the Trend chart's Card Ladder line and Pre-Sales Spotcheck's months.
    value (2026-12-24, the chart's CL Value line) = what Card Ladder's value stood at when the month ended: its last sale
    of the month - Card Ladder's value follows the latest sale -, or Card Ladder's own value (own: own_values) when a
    read of that month came after the last sale. A month of one sale whose value is that sale leaves it out (the page
    reads the price), which keeps the trend files small."""
    if not len(days):
        return []
    mi = month_index(days)
    cut = np.flatnonzero(np.diff(mi)) + 1
    out = []
    for a, b in zip(np.r_[0, cut], np.r_[cut, len(mi)]):
        row = [ym_of(mi[a]), int(b - a), round(hl(prices[a:b]), 2)]
        v = (own or {}).get(int(mi[a]))
        val = round(v[1] if v and v[0] >= int(days[b - 1]) else float(prices[b - 1]), 2)
        out.append(row if b - a == 1 and val == row[2] else row + [val])
    return out


# ---------------------------------------------------------------------------------------------------------------------
# PRICE CHECKS (2026-12-09). Brett: people "post a listing on eBay ... then they'll have a different account ... purchase
# the card. So they literally sell their own card and then buy their own card ... So that card ladder and price charting
# consequently overestimates the value"; "I don't want to see those fraudulent ones ... automatically exclude them, and
# we'll put them in a button"; and "remove listings that were formerly thought to be fraudulent, but were actually true,
# then don't remove them". So every sign was TESTED before it was allowed to remove a slab: 5.6 million Card Ladder sales
# (card-data cardladder/sales, PSA and CGC), every line's standard price at each month end of 2023-01..2026-08 exactly as
# standard() makes it, against the median of the line's sales 2-4 months later (259,000 line-months with an outcome; the
# scripts and tables: card-data data/graded/research notes/09). "Fell" below = that later price was under 75% of the
# standard; "under" = it was under the standard at all (a slab bought 14% under and sold on eBay then makes nothing).
#   lines with no sign:  fell 3% ($1,000+) / 5% ($200-1,000) / 7% ($50-200);  under 19% / 27% / 32%.
# STRONG signs - one alone takes the slab out of the recommendations (tier 2). Alone, over all prices:
#   nl  the newest sales are lower: the median of the two newest sales is 0.8x the standard or less (the price is on its
#       way down and the middle has not caught up). Fell 18%, under 48%. It holds for busy lines too (10+ sales: fell 22-36%).
#   l2  two sales well under the price, in a window of 3-9 sales: 2 or more sales at 0.7x the standard or less (and at
#       least a tenth of the window) - two prices in one window, the lower one maybe the true one. Fell 19%, under 43%.
#   an  priced above the next grade up: the standard is 1.05x that of the next higher grade of the same card and grader
#       that has one, or more. Fell 13%, under 46%.
#   ra  rose alone: over the year the price rose 2.7x (1.0 in logs) more than the card's other grades did (the standard
#       against the median sale of the 365 days before the window; 2+ other grades of the same grader at $50+). Fell 23%.
# WEAK signs - one alone only shows a "check" tag (tier 1); two together remove:
#   h2  two sales well above the middle: 2 or more sales at 1.3x the standard or more, and at least a fifth of the
#       window. Alone: fell 9%, under 36-38% - the mark a few self-bought copies leave, but alone the middle mostly held.
#       (With real sales under it the same window shows l2 as well, and the two together remove.)
#   lb  a busy window (10+ sales) with a tenth or more of its sales at 0.7x the standard or less. Fell 12%, under 44%.
#   fh  one sale far above, in a window of 3-9: the highest sale is 2.5x the standard or more (not when h2 says it). Fell 7%.
#   fl  one sale far below, in a window of 3-9: the standard is 2.5x the lowest sale or more (not when l2 says it). Fell 13%, under 33%.
#   rw  rose 1.8x-2.7x (0.6-1.0 in logs) more than the card's other grades. Fell 8%, under 30%.
#   rl  the same slab sold again for 15%+ less (the first sale did not hold: unpaid, or bought back) - from the sale
#       photos, card-data cardladder/resold (step 1b); that sale also leaves the price. Alone: fell 10%, under 42%.
# Tested and left out: one seller making most of the sales, no auctions among them, the same slab sold again at about the
# same price (15,000 cases: fell 7%, as the clean ones) and a single far-off sale in a busy window - no real difference.
# The first draft (any sale pattern, whatever the number of sales) removed 20% of today's slabs: "two sales 30% above the
# middle" is ordinary among 280 sales and says something only among 5. Hence the window sizes above.
# RESULT: removed lines (5-8% of all) fell in 18-21% of cases against 3-7% and ended under the standard in 37-50% against
# 19-32%, in every year 2023-2026; warned lines (10-13%) fell in 7-9%, under 31-38%. Slabs of $500+ with under 10 sales in
# the window: 5.4% removed - fell 19% against 3.3%, under 39% against 20%. The removed lines hold a fifth to a quarter of
# all the 25%+ falls; most other falls carry no mark (a market that cools, a new release losing its hype). The signs
# were chosen on the same history they were tested on: expect somewhat less going forward.
NEWEST_LOW, HIGH, LOW, HIGH_SHARE, LOW_SHARE, FAR, THIN_MAX = 0.8, 1.3, 0.7, 0.2, 0.1, 2.5, 9
ABOVE_NEXT, ALONE_STRONG, ALONE_WEAK, ALONE_MIN = 1.05, 1.0, 0.6, 50.0
STRONG_SIGNS = ("nl", "l2", "an", "ra", "ak", "cr")         # ak: unsold copies well under the price (eBay); cr: the same cert sold again lower
WEAK_SIGNS = ("h2", "lb", "fh", "fl", "rw", "rl", "aw")
SIGN_SALES = 24                                             # the window's sales a flagged row carries (newest)


SIGNS_HI, SIGNS_LO = ("an", "fh", "h2", "ra", "rw"), ("nl", "l2", "lb", "fl")   # which way a sign moves the going price (the phone app's PK_HI / PK_LO, the website's fcgGoing)


def mark_of(signs):
    """0 no mark, 1 a recent-sales-lower mark, 2 a few-high-sales mark - the high one first, as the app's markOf."""
    c = {q[0] for q in signs}
    return 2 if c & set(SIGNS_HI) else 1 if c & set(SIGNS_LO) else 0


def grade_no(gk):
    """'psa|g8_5' -> 8.5; None for a grade with no number of its own (CGC 10 Pristine / Perfect, Authentic)."""
    g = str(gk).split("|", 1)[-1]
    if not g.startswith("g"):
        return None
    try:
        return float(g[1:].replace("_", "."))
    except ValueError:
        return None


def window_signs(days, prices, end, span, std):
    """The signs the window's own sales show (nl, l2 / lb, h2, fh, fl) -> [[code, figures...], ...]."""
    return signs_of(window(days, prices, end, span), std)


def signs_of(w, std):
    """The same for sales already cut out, oldest first (the History replay reads a month's own sales: graded_forecast._prep)."""
    n = len(w)
    if n < STD_MIN or not std:
        return []
    s = np.sort(w)
    thin = n <= THIN_MAX
    out = []
    if float(np.median(w[-2:])) / std <= NEWEST_LOW:
        out.append(["nl", round(float(w[-2]), 2), round(float(w[-1]), 2)])
    c_lo = int((w <= LOW * std).sum())
    low = c_lo >= max(2, int(np.ceil(LOW_SHARE * n)))
    if low:
        out.append(["l2" if thin else "lb", c_lo, n, round(float(s[0]), 2), round(float(s[c_lo - 1]), 2)])   # how many of how many, from $ to $
    c_hi = int((w >= HIGH * std).sum())
    high = c_hi >= max(2, int(np.ceil(HIGH_SHARE * n)))
    if high:
        out.append(["h2", c_hi, n, round(float(s[n - c_hi]), 2), round(float(s[-1]), 2)])
    if thin and not high and s[-1] / std >= FAR:
        out.append(["fh", round(float(s[-1]), 2)])
    if thin and not low and std / s[0] >= FAR:
        out.append(["fl", round(float(s[0]), 2)])
    return out


def prior_level(days, prices, end, span):
    """The line's level before the window: the median sale of the 365 days to the read, the window left out (3+ sales)."""
    w = window(days, prices, end - span, 365 - span)
    return float(np.median(w)) if len(w) >= 3 else None


def prior_low(days, prices, end, span):
    """The low end of what the line sold at in the 365 days to the read, the window left out: the lower quartile of
    those sales (3+ of them), else None - what an open listing's price is held against (graded_asks.judge). Not the
    lowest sale: one damaged or mis-filed copy a year ago would let anything through."""
    w = window(days, prices, end - span, 365 - span)
    return float(np.percentile(w, 25)) if len(w) >= 3 else None


def card_signs(lines):
    """The signs that need the card's other grades. lines: {gk: (standard, prior level or None)} of one Card Ladder page
    -> {gk: [[code, ...], ...]}: an = [index-free next grade key, its standard]; ra / rw = [this line's rise %, the other
    grades' mean rise %]."""
    out = {}
    by = {}
    for gk, (std, prior) in lines.items():
        n = grade_no(gk)
        if n is not None and std:
            by.setdefault(gk.split("|", 1)[0], []).append((n, gk, std, prior))
    for L in by.values():
        L.sort()
        for (n, gk, std, prior), (n2, gk2, std2, _) in zip(L, L[1:]):
            if std >= ABOVE_NEXT * std2:
                out.setdefault(gk, []).append(["an", gk2, round(float(std2), 2)])
        R = [(gk, float(np.log(std / prior))) for n, gk, std, prior in L if prior and std >= ALONE_MIN]
        if len(R) >= 3:
            tot = sum(r for _, r in R)
            for gk, r in R:
                sib = (tot - r) / (len(R) - 1)
                if r - sib >= ALONE_WEAK:
                    out.setdefault(gk, []).append(["ra" if r - sib >= ALONE_STRONG else "rw", round((float(np.exp(r)) - 1) * 100), round((float(np.exp(sib)) - 1) * 100)])
    return out


# THE SAME SLAB SOLD TWICE (2026-12-09). card-data data/cardladder/photos (tools/clingest/cl_photos.py) holds each PSA /
# CGC sale's photo, seller and eBay item. The same photo in two sales of one line within RESOLD_DAYS = an auction relisted
# after an unpaid sale, or a slab bought back: the FIRST of the two did not hold. Of 3.69M PSA / CGC sales of $35+, 2.1%
# are followed this way (median 13 days later, 97% by the same seller; $1,000+ sales: 3.2%); a third come back within 5%
# of the first price, a fifth 15%+ lower ($1,000+: 30%). Such a first sale is left out of the row's standard price and
# figures (graded_site.py), and when it was 15%+ above the sale that followed, the row carries the weak sign rl. A seller
# who uses ONE stock photo for several copies under separate listings is read the same way: one sale too few is counted,
# the price hardly moves. (The model's own history keeps every sale: taking them out there would use what was only
# known later.) card-data data/graded/research notes/09, E149.
RESOLD_DAYS, RESOLD_DROP = 60, 0.85


def load_sale_certs(pic_dir):
    """THE CERT NUMBER ON A SALE'S PHOTO (2026-12-09, step 2; cl_certs.js): {(grader, photo key): cert} from card-data
    cardladder/pic_certs - salecerts_*.csv (the sale-photo pass: grader, pic = the photo store's key) and reads_*.csv (the
    Card Ladder picture pass: a page's picture of a grade IS one of its sales' photos; pic eb:<id> / fb:sales%2F<name> /
    u:<address>). A photo's newest row wins; only status ok (one cert on the picture) counts."""
    import csv
    out = {}
    csv.field_size_limit(10 ** 9)
    for f in sorted(glob.glob(os.path.join(pic_dir, "reads_*.csv"))):
        with open(f, newline="", encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                pic, g = r.get("pic") or "", (r.get("gk") or "").split("|")[0]
                k = "e" + pic[3:] if pic.startswith("eb:") else "f" + pic[11:] if pic.startswith("fb:sales%2F") else "u" + pic[2:] if pic.startswith("u:") else ""
                if not k or g not in ("psa", "cgc"):
                    continue
                if r.get("status") == "ok" and (r.get("cert") or "").isdigit():
                    out[(g, k)] = r["cert"]
                else:
                    out.pop((g, k), None)
    for f in sorted(glob.glob(os.path.join(pic_dir, "salecerts_*.csv"))):
        with open(f, newline="", encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                g, k = r.get("grader") or "", r.get("pic") or ""
                if not k or g not in ("psa", "cgc"):
                    continue
                if r.get("status") == "ok" and (r.get("cert") or "").isdigit():
                    out[(g, k)] = r["cert"]
                elif r.get("status") in ("none", "many"):
                    out.pop((g, k), None)
    return out


PSA_SALE_RX = re.compile(r"\$([\d,]+(?:\.\d\d)?)\s+(\d\d)/(\d\d)/(\d\d)\s+(.*?)\s+PSA\s+(\d+(?:\.5)?)\s+(\d{7,10})\s+Lot #\s*(\S+)")


def load_psa_sales(certs_dir):
    """PSA'S OWN LIST OF RECENT SALES (2026-12-09): every PSA cert page Brett's reader opened carries "Sales of Similar
    Items" - the newest sales of that card and grade, each WITH THE CERT THAT SOLD and its eBay item ("$4,750.00 10/16/26
    eBay BestOffer PSA 10 45950608 Lot # 117467032713"; card-data certs/results.csv, recent_sales). -> ({eBay item:
    cert}, [[cert, YYYY-MM-DD, price, eBay item or "", where]]). A cert for a sale without reading its photo - where
    both exist they agree (6,834 of 6,834 on 2026-12-09)."""
    import csv
    items, sales, seen = {}, [], set()
    p = os.path.join(certs_dir, "results.csv")
    if not os.path.exists(p):
        return items, sales
    csv.field_size_limit(10 ** 9)
    with open(p, newline="", encoding="utf-8-sig") as fh:
        for r in csv.DictReader(fh):
            for part in (r.get("recent_sales") or "").split("; "):
                m = PSA_SALE_RX.search(part)
                if not m:
                    continue
                price, mm, dd, yy, how, _, cert, lot = m.groups()
                ebay = how.lower().startswith("ebay")
                if ebay:
                    items[lot] = cert
                k = (cert, lot)
                if k not in seen:
                    seen.add(k)
                    sales.append([cert, f"20{yy}-{mm}-{dd}", float(price.replace(",", "")), lot if ebay else "", how.split(" ")[0]])
    return items, sales


def load_photos(photos_dir, page_of=None, certs=None, item_certs=None):
    """card-data's photo store -> {page: {grader|grade: {"gh": {(minutes, cents): [next minutes, next price, same
    seller 0 / 1, known by 0 the photo / 1 the cert]}, "it": {(minutes, cents): eBay item number}, "ce": {(minutes,
    cents): cert}}}} - gh: the sales whose slab sold again within RESOLD_DAYS under another listing; it: each sale's
    eBay listing, for the links; ce: the cert number read off the sale's photo (certs = load_sale_certs) or named for
    the sale by PSA's own list of recent sales (item_certs = load_psa_sales()[0]). page_of maps a page id (matched-N
    and psa-N are one page).
    THE SAME SLAB = the same photo (whoever the seller: 97% are the same one - a relist), or the same cert number from
    the SAME seller with new photos (a relist photographed again). The same cert from ANOTHER seller is a slab that was
    bought and sold on - two real sales, both kept."""
    fs = sorted(glob.glob(os.path.join(photos_dir, "base_*.jsonl.gz"))) + sorted(glob.glob(os.path.join(photos_dir, "*", "cl_photos_*.jsonl.gz")))
    raw = {}
    for f in fs:
        with gzip.open(f, "rt", encoding="utf-8") as fh:
            for line in fh:
                r = json.loads(line)
                pid = page_of(r.get("pid")) if page_of else r.get("pid")
                P = raw.setdefault(pid, {})
                for gk, L in (r.get("r") or {}).items():
                    P.setdefault(gk, []).extend(L)
    out = {}
    for pid, P in raw.items():
        O = {}
        for gk, L in P.items():
            grader = gk.split("|", 1)[0]
            L.sort(key=lambda x: (x[0], x[1]))
            gh, it, ce, last = {}, {}, {}, {}
            for m, p, ph, se, item in L:
                k = (int(m), int(round(float(p) * 100)))
                if item:
                    it[k] = item
                cert = certs.get((grader, ph)) if certs and ph else None
                if not cert and item_certs and item and grader == "psa":
                    cert = item_certs.get(item)                 # PSA's own list of recent sales names this sale's cert
                if cert:
                    ce[k] = cert
                if not ph and not cert:
                    continue
                prev, how = (last.get(ph) if ph else None), 0
                if not prev and cert:
                    prev, how = last.get("#" + cert), 1
                    if prev and not (se and se == prev[2]):
                        prev = None                          # another seller: the slab changed hands, both sales are real
                if prev and prev[4] != k and m - prev[0] <= RESOLD_DAYS * 1440 and (item != prev[3] or not item):
                    gh[prev[4]] = [int(m), float(p), 1 if se and se == prev[2] else 0, how]
                if ph:
                    last[ph] = (m, p, se, item, k)
                if cert:
                    last["#" + cert] = (m, p, se, item, k)
            if gh or it or ce:
                O[gk] = {"gh": gh, "it": it, "ce": ce}
        if O:
            out[pid] = O
    return out


def sign_tier(signs):
    """2 = out of the recommendations (a strong sign, or two weak ones), 1 = a warning only, 0 = nothing."""
    codes = {s[0] for s in signs}
    if codes & set(STRONG_SIGNS):
        return 2
    weak = len(codes & set(WEAK_SIGNS))
    return 2 if weak >= 2 else 1 if weak else 0


def window_sales(days, prices, kinds, end, span, n=SIGN_SALES, minutes=None, items=None, certs=None):
    """The window's sales, newest first, for a flagged row: [[YYYY-MM-DD, price, kind, eBay item number or "", cert
    number or ""], ...] (kind 0 auction, 1 best offer, 2 fixed price, 3 other; the item and the cert on the sale's
    photo from the photo store, for a link to the sale and to tell which slab it was)."""
    lo = np.searchsorted(days, end - span + 1, side="left")
    hi = np.searchsorted(days, end, side="right")
    out = []
    for i in range(hi - 1, max(lo, hi - n) - 1, -1):
        k = (int(minutes[i]), int(round(float(prices[i]) * 100))) if minutes is not None else None
        row = [day_str(days[i]), round(float(prices[i]), 2), int(kinds[i]) if kinds is not None and len(kinds) > i else 3,
               items.get(k, "") if items and k else "", certs.get(k, "") if certs and k else ""]
        while row and row[-1] == "" and len(row) > 3:
            row.pop()
        out.append(row)
    return out

