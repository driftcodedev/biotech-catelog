"""gasks.py - the collector's sweep of eBay's OPEN graded listings, the asks (2026-12-09).

Brett, 2026-12-08: "if there's a whole bunch of cards that are on eBay ... and they haven't been sold and they're at
$500, and then at the same time there's like 5 cards that were sold for $1,500, then that would also be a clue"; "I'm
okay with the graded search taking over the calls for the raw card collection uses." Step 3 of the suspect-prices plan.

WHAT IT DOES. The site's build writes asks_plan.bin (graded_site.py asks_plan): for every Card Ladder line worth
watching, the card its titles read as (graded_asks.py), its printing words and its standard price. This module walks
EVERY fixed-price graded Pokemon listing on eBay US from the plan's floor price up - the same search the raw sweep uses,
with the Graded condition (2750) - in price bands narrow enough for eBay's 10,000-results-a-query limit, reads each
title (grader, grade, card), and keeps for each planned line how many copies are listed within reach of its price and
the cheapest KEEP of them. One walk is a "sweep"; a new one starts SWEEP_EVERY_H after the last one started.

THE CALLS. eBay allows 5,000 Browse calls a day and that is never raised. While a sweep is under way this module takes
PER_MIN calls a minute (collector.refill reserves them, so the raw collection's optional work - re-reads, confirmations -
shrinks by that much; raw discovery is untouched). Between sweeps it takes none. It stops when the day's calls run low.

WHERE IT GOES. data/gasks.json.gz on the machine (its own file: the state is big enough); live/gasks.bin for the site's
build (graded_site.py: the sign "copies sit unsold under the price", the list in the Suspect prices pop-up); once a week
a copy on the archive branch, so the sign can be tested against what the prices did afterwards. The log gets counts only.

THE LIST'S LINES ARE FOLLOWED (2026-12-19, Brett: "Maybe we can have the collector prioritize all of the cards that are in
the forecasting list for a given month ... see how many of them sold at or above my selling price, as well as how many did
not"). WATCH (set by the collector from the month's list the website sends, gwatch) names the lines - "card id|grade
index" - whose copies are FOLLOWED: every copy the sweep sees within reach of the line's price is kept with the time it was
first and last seen, its first and last price, best offer, the day eBay says it was listed, and the time it was found gone
(st["wt"]); at the end of each sweep a copy of a planned line that the sweep did not see again is marked gone. No extra
calls: the sweep reads every listing anyway. A watched line also keeps its KEEP_W cheapest asks (not KEEP). The site's
build looks each gone copy up among Card Ladder's sales by its eBay item number (History > Sell check: sold, at what price,
after how many days - or ended without a sale).
"""
import gzip
import json
import math
import os
import time

import requests

import ebay_sweep as es
import forecast_math as fm
import graded_asks as ga

PLAN_URL = "https://driftcodedev.github.io/biotech-catelog/asks_plan.bin"
PLAN_FETCH_S, PLAN_RETRY_S = 3600, 600
PER_MIN = 1.5                     # calls a minute while a sweep is under way (2,160 a day at most)
BURST = 6                         # calls in one cycle, at most
SWEEP_EVERY_H = 24                # a new sweep this long after the last one STARTED
KEEP = 8                          # the cheapest asks kept per line
KEEP_W = 40                       # ... per WATCHED line (the month's Forecasting list, 2026-12-19)
WT_MAX = 150                      # copies followed per watched line, at most (the oldest gone ones leave first)
WT_KEEP_D = 150                   # a gone copy is kept this many days (History's Sell check looks back 90 days and more)
HIGH = 1.3                        # asks up to this multiple of a line's standard price are counted
BAND_RATIO = 1.12                 # the first price bands: each this much wider than the last
MAX_RESULTS = 10000               # eBay serves this many results of one query, no more
SAVE_EVERY_S, PUBLISH_EVERY_S, ARCHIVE_EVERY_D = 600, 1800, 7
MIN_REMAINING = 300               # the day's calls left under which the sweep waits

DATA = None                       # set by the collector
WATCH = set()                     # "card id|grade index" of the lines the month's list follows (set by the collector)
DRY_RUN = False
log = print

_plan = {"doc": None, "t": 0.0, "stamp": None}
_S = {"store": None, "tokens": 0.0, "last_tick": 0.0, "saved": 0.0, "published": 0.0, "dirty": False, "pub_dirty": False,
      "seen": {}, "err_t": 0.0, "wait_said": 0.0}


def _path():
    return os.path.join(DATA or ".", "gasks.json.gz")


def store():
    """{"asks": {card id: {grade index: [n, [[item, total, best offer 0/1, seller, feedback, percent, listed day, title]]]}},
    "acc": the same for the sweep under way, "sw": the sweep under way or None, "last": the last finished sweep's figures,
    "bands": the bands it ended with (the next sweep starts from them), "n": sweeps finished, "arch": last archive day,
    "wt": the watched lines' copies {line: {item: [first seen, last seen, first total, last total, best offer, listed day,
    gone (0: still up)]}} - times in seconds}"""
    if _S["store"] is None:
        st = None
        try:
            if os.path.exists(_path()):
                with gzip.open(_path(), "rt", encoding="utf-8") as f:
                    st = json.load(f)
        except Exception as e:
            log(f"Graded asks: the stored file could not be read ({str(e)[:100]}); starting empty")
        if not isinstance(st, dict):
            st = {}
        for k, d in (("asks", {}), ("acc", {}), ("sw", None), ("last", None), ("bands", None), ("n", 0), ("arch", ""), ("wt", {})):
            st.setdefault(k, d)
        _S["store"] = st
    return _S["store"]


def save(force=False):
    if _S["store"] is None or DRY_RUN or not (_S["dirty"] or force):
        return
    if not force and time.time() - _S["saved"] < SAVE_EVERY_S:
        return
    tmp = _path() + ".tmp"
    with gzip.open(tmp, "wt", encoding="utf-8", compresslevel=5) as f:
        json.dump(_S["store"], f, separators=(",", ":"))
    os.replace(tmp, _path())
    _S["saved"], _S["dirty"] = time.time(), False


def plan():
    """The site's asks plan, re-read hourly like forecast.bin; None until it has been read once."""
    now = time.time()
    if _plan["doc"] is not None and now - _plan["t"] < PLAN_FETCH_S:
        return _plan["doc"]
    if _plan["doc"] is None and now - _plan["t"] < PLAN_RETRY_S:
        return None
    _plan["t"] = now
    if not es.PASSWORD or DRY_RUN:
        return _plan["doc"]
    try:
        r = requests.get(PLAN_URL, params={"t": int(now // 3600)}, timeout=60, headers={"Cache-Control": "no-cache"})
        r.raise_for_status()
        doc = fm.decrypt_doc(r.content, es.live_key(es.PASSWORD))
        if not (isinstance(doc.get("plan"), dict) and doc.get("gk") and doc.get("floor")):
            raise ValueError("not an asks plan")
        if doc.get("t") != _plan["stamp"]:
            log(f"Graded asks: the site's plan of {doc.get('t')} read - {len(doc['plan']):,} cards, "
                f"{sum(len(p.get('g') or {}) for p in doc['plan'].values()):,} lines from ${doc['floor']:.0f}")
        _plan["doc"], _plan["stamp"] = doc, doc.get("t")
    except Exception as e:
        if _plan["doc"] is None and now - _S["wait_said"] > 6 * 3600:
            _S["wait_said"] = now
            log(f"Graded asks: the site's plan could not be read ({str(e)[:100]}); the sweep waits for it")
    return _plan["doc"]


def per_min():
    """Calls a minute the raw collection has to leave alone right now (collector.refill)."""
    st = _S["store"]
    return PER_MIN if st and st.get("sw") and _plan["doc"] else 0.0


def first_bands(floor, top):
    out, lo = [], float(floor)
    while lo < top:
        hi = round(max(lo * BAND_RATIO, lo + 1), 2)
        out.append([round(lo, 2), None if hi >= top else round(hi - 0.01, 2)])
        lo = hi
    return out or [[round(float(floor), 2), None]]


def _query(lo, hi, offset):
    rng = f"[{lo:.2f}..{hi:.2f}]" if hi is not None else f"[{lo:.2f}..]"
    return {"category_ids": es.CATEGORY_CCG_SINGLES,
            "filter": f"conditionIds:{{2750}},price:{rng},priceCurrency:USD,buyingOptions:{{FIXED_PRICE}},itemLocationCountry:US",
            "aspect_filter": f"categoryId:{es.CATEGORY_CCG_SINGLES},Game:{{Pokémon TCG}}",
            "sort": "newlyListed", "limit": "200", "offset": str(offset)}


def _split(lo, hi):
    """A band too full for one query -> two; None when it cannot be cut further (thousands of listings at one price)."""
    top = hi if hi is not None else lo * 4
    mid = round(math.sqrt(lo * top), 2)
    if mid <= lo or mid > top or top - lo < 0.02:
        return None
    return [[lo, round(mid - 0.01, 2)], [mid, hi]]


def _take(P, cat, items, sw, acc):
    """One page of search results into the sweep's lines."""
    gi_of = {k: i for i, k in enumerate(P["gk"])}
    low = float(P.get("low") or 0.4)
    seen = _S["seen"]
    for s in items:
        sw["read"] += 1
        rec = es.summary_record(s)
        total, title = rec.get("total"), rec.get("title") or ""
        if total is None:
            continue
        cid, gk, why = ga.match(es, cat, title, {})
        if gk is None:
            sw["nograde"] += 1
            continue
        if cid is None:
            sw["nocard"] += 1
            continue
        sw["match"] += 1
        pl = P["plan"].get(str(cid))
        gi = gi_of.get(gk)
        std = (pl.get("g") or {}).get(str(gi)) if pl and gi is not None else None
        if std is None:
            continue
        sw["planned"] += 1
        if total < low * std or total > HIGH * std:
            continue
        if ga.fits(pl, title):
            sw["wording"] += 1
            continue
        iid = str(rec.get("legacy") or rec.get("id") or "")
        if not iid:
            continue
        row = [iid, round(float(total), 2), 1 if rec.get("bo") else 0, str(rec.get("seller") or "")[:40],
               rec.get("fb") if isinstance(rec.get("fb"), int) else None, rec.get("pct"), str(rec.get("created") or "")[:10], title[:80]]
        now = int(time.time())
        for c in pl.get("c") or []:
            k = f"{c}|{gi}"
            watched = k in WATCH
            if watched:                                      # followed: first and last seen, the price then and now, gone or not
                W = _S["store"]["wt"].setdefault(k, {})
                e = W.get(iid)
                if e is None:
                    W[iid] = [now, now, row[1], row[1], row[2], row[6], 0]
                    if len(W) > WT_MAX:                      # the oldest gone copy leaves first, else the oldest seen
                        old = min(W, key=lambda q: (W[q][6] == 0, W[q][6] or W[q][1]))
                        del W[old]
                else:
                    e[1], e[3], e[6] = now, row[1], 0
            line = acc.setdefault(str(c), {}).setdefault(str(gi), [0, []])
            ids = seen.get(k)
            if ids is None:                                  # after a restart: the rows on file are known, nothing is kept twice
                ids = seen[k] = {r[0] for r in line[1]}
            if iid in ids:
                continue
            ids.add(iid)
            line[0] += 1
            L = line[1]
            keep = KEEP_W if watched else KEEP
            if len(L) < keep or row[1] < L[-1][1]:
                L.append(row)
                L.sort(key=lambda x: x[1])
                del L[keep:]
            sw["kept"] += 1


def _gone(st, sw):
    """The end of a sweep: a followed copy of a line this sweep walked (the line in its plan) that it did not see again is
    gone (sold, ended, or repriced out of reach - the build tells them apart with Card Ladder's sales); old gone copies and
    lines no longer followed leave after WT_KEEP_D days. -> copies found gone."""
    now, P, n = int(time.time()), _plan["doc"] or {}, 0
    planned = {f"{c}|{gi}" for pl in (P.get("plan") or {}).values() for c in pl.get("c") or [] for gi in (pl.get("g") or {})}
    wt = st.setdefault("wt", {})
    for k in list(wt):
        W = wt[k]
        if k in planned:
            for e in W.values():
                if not e[6] and e[1] < sw["t0"]:
                    e[6] = now
                    n += 1
        for iid in [q for q, e in W.items() if e[6] and now - e[6] > WT_KEEP_D * 86400]:
            del W[iid]
        if not W and k not in WATCH:
            del wt[k]
    return n


def _finish(st, sw):
    gone = _gone(st, sw)
    st["asks"], st["acc"] = st["acc"], {}
    st["bands"] = sorted(sw["done"], key=lambda b: b[0])
    st["n"] = int(st.get("n") or 0) + 1
    lines = sum(len(g) for g in st["asks"].values())
    st["last"] = {"n": st["n"], "t0": sw["t0"], "t1": int(time.time()), "calls": sw["calls"], "read": sw["read"], "match": sw["match"],
                  "nograde": sw["nograde"], "nocard": sw["nocard"], "planned": sw["planned"], "wording": sw["wording"], "kept": sw["kept"],
                  "lines": lines, "cards": len(st["asks"]), "bands": len(st["bands"]), "floor": sw["floor"], "plan": sw.get("plan"),
                  "watched": len(WATCH), "followed": sum(len(W) for W in st["wt"].values()), "gone": gone}
    st["sw"] = None
    _S["seen"] = {}
    _S["dirty"] = _S["pub_dirty"] = True
    h = (st["last"]["t1"] - sw["t0"]) / 3600
    log(f"Graded asks: sweep {st['n']} finished in {h:.1f} h - {sw['calls']:,} calls, {sw['read']:,} listings read from ${sw['floor']:.0f}, "
        f"{sw['match']:,} read as a card and grade ({sw['nograde']:,} no plain PSA / CGC grade, {sw['nocard']:,} card not told), "
        f"{sw['planned']:,} on a planned line, {sw['wording']:,} left out for their wording, {sw['kept']:,} asks kept on {lines:,} lines of {len(st['asks']):,} cards; "
        f"the Forecasting list: {len(WATCH):,} lines watched, {st['last']['followed']:,} copies followed, {gone:,} found gone this sweep")
    save(force=True)


def step(state, cat, max_calls):
    """Up to max_calls searches of the sweep under way (starting one when it is time). -> calls made."""
    st, P = store(), plan()
    if not P:
        return 0
    now = time.time()
    sw = st.get("sw")
    if not sw:
        last_t0 = (st.get("last") or {}).get("t0") or 0
        if now - last_t0 < SWEEP_EVERY_H * 3600:
            return 0
        floor = float(P["floor"])
        top = float(P.get("top") or 0) or floor * 1000
        bands = [list(b) for b in (st.get("bands") or []) if b[0] < top]
        if not bands or abs(bands[0][0] - floor) > 0.005:    # no sweep yet, or the plan's floor moved: fresh bands
            bands = first_bands(floor, top)
        bands[-1][1] = None
        sw = st["sw"] = {"t0": int(now), "todo": bands[::-1], "done": [], "cur": None, "calls": 0, "read": 0, "match": 0, "nograde": 0,
                         "nocard": 0, "planned": 0, "wording": 0, "kept": 0, "floor": floor, "top": top, "plan": P.get("t")}
        st["acc"] = {}
        _S["seen"] = {}
        log(f"Graded asks: sweep {int(st.get('n') or 0) + 1} started - {len(bands)} price bands from ${floor:.0f}, {len(P['plan']):,} cards planned")
    made = 0
    while made < max_calls:
        cur = sw.get("cur")
        if not cur:
            if not sw["todo"]:
                _finish(st, sw)
                break
            lo, hi = sw["todo"].pop()
            cur = sw["cur"] = [lo, hi, 0, None]
        lo, hi, off, total = cur
        j = es.api_get(state, "/buy/browse/v1/item_summary/search", _query(lo, hi, off))
        made += 1
        sw["calls"] += 1
        items = j.get("itemSummaries") or []
        tot = int(j.get("total") or 0)
        if off == 0 and tot > MAX_RESULTS:
            two = _split(lo, hi)
            if two:                                          # too full: its two halves instead (these 200 are read all the same)
                _take(P, cat, items, sw, st["acc"])
                sw["todo"].extend(two[::-1])
                sw["cur"] = None
                _S["dirty"] = True
                continue
            sw["full"] = sw.get("full", 0) + 1                # thousands at one price: the newest 10,000 of them will have to do
        _take(P, cat, items, sw, st["acc"])
        off += 200
        if len(items) < 200 or off >= min(tot, MAX_RESULTS):
            sw["done"].append([lo, hi])
            sw["cur"] = None
        else:
            sw["cur"] = [lo, hi, off, tot]
        _S["dirty"] = _S["pub_dirty"] = True
    return made


def tick(state, cat, remaining):
    """Once a cycle, from the collector. Never raises; a failure waits ten minutes. -> calls made."""
    now = time.time()
    if DRY_RUN or cat is None or now < _S["err_t"]:
        return 0
    try:
        st = store()
        dt = min(300.0, now - _S["last_tick"]) if _S["last_tick"] else 60.0
        _S["last_tick"] = now
        if st.get("sw") or (plan() and now - ((st.get("last") or {}).get("t0") or 0) >= SWEEP_EVERY_H * 3600):
            _S["tokens"] = min(float(BURST), _S["tokens"] + PER_MIN * dt / 60.0)
        else:
            _S["tokens"] = 0.0
        n = int(_S["tokens"])
        if n < 1 or remaining < MIN_REMAINING:
            save()
            return 0
        made = step(state, cat, n)
        _S["tokens"] -= made
        save()
        return made
    except Exception as e:
        _S["err_t"] = now + 600
        log(f"Graded asks: stopped for ten minutes ({type(e).__name__}: {str(e)[:140]})")
        return 0


def progress():
    st = _S["store"] or {}
    sw = st.get("sw")
    if not sw:
        return None
    floor, top = sw["floor"], sw["top"]
    at = (sw.get("cur") or [None])[0] or (sw["todo"][-1][0] if sw["todo"] else top)
    share = 1.0 if at >= top else max(0.0, math.log(max(at, floor) / floor) / math.log(top / floor)) if top > floor else 0.0
    return {"t0": sw["t0"], "at": at, "share": round(share, 3), "calls": sw["calls"], "read": sw["read"], "match": sw["match"], "kept": sw["kept"]}


def summary():
    """The hourly log line (counts only: the log is public), or None when there is nothing to say."""
    st = _S["store"]
    if not st:
        return None
    p, last = progress(), st.get("last")
    if p:
        return (f"Graded asks: sweep {int(st.get('n') or 0) + 1} at ${p['at']:,.0f} ({p['share']:.0%} of the price range), {p['calls']:,} calls, "
                f"{p['read']:,} listings read, {p['match']:,} read as a card and grade, {p['kept']:,} asks kept so far")
    if last:
        return (f"Graded asks: sweep {last['n']} holds {last['kept']:,} asks on {last['lines']:,} lines; the next sweep starts "
                f"{max(0.0, SWEEP_EVERY_H - (time.time() - last['t0']) / 3600):.0f} h from now")
    return None


def live_doc():
    """What the site's build reads (live/gasks.bin): the last finished sweep's asks, with the lines the sweep under way
    has already walked taken from it instead (newer)."""
    st = store()
    asks = {c: dict(g) for c, g in (st.get("asks") or {}).items()}
    part = bool(st.get("sw"))
    if part:
        for c, g in (st.get("acc") or {}).items():
            asks.setdefault(c, {}).update(g)
    P = _plan["doc"] or {}
    return {"v": 1, "t": int(time.time()), "gk": P.get("gk"), "keep": KEEP, "high": HIGH, "low": P.get("low"), "last": st.get("last"),
            "prog": progress(), "cols": ["item", "total", "best offer", "seller", "feedback", "percent", "listed", "title"], "asks": asks,
            "keep_w": KEEP_W, "watch": sorted(WATCH), "wt": st.get("wt") or {},
            "wt_cols": ["first seen", "last seen", "first total", "last total", "best offer", "listed", "gone"]}


def publish_due():
    """True when gasks.bin should go out with this publish (something new, and not more often than PUBLISH_EVERY_S)."""
    since = time.time() - _S["published"]
    if _S["store"] is None or since < PUBLISH_EVERY_S:
        return False
    if not _S["pub_dirty"] and not (since >= 6 * 3600 and (_S["store"].get("asks") or _S["store"].get("acc"))):
        return False                                         # nothing new; every six hours it goes out anyway (a publish can be skipped)
    _S["published"], _S["pub_dirty"] = time.time(), False
    return True


def archive_due(today):
    """The finished sweep's asks for the archive branch, once ARCHIVE_EVERY_D days: (name, JSON bytes) or None."""
    st = _S["store"]
    if not st or not st.get("last") or not st.get("asks") or st.get("arch_sweep") == st["last"]["n"]:
        return None
    if st.get("arch"):
        try:
            if (time.mktime(time.strptime(today, "%Y-%m-%d")) - time.mktime(time.strptime(st["arch"], "%Y-%m-%d"))) < ARCHIVE_EVERY_D * 86400 - 3600:
                return None
        except ValueError:
            pass
    return f"gasks/{today}.json.gz.enc", json.dumps({"t": today, "last": st["last"], "asks": st["asks"]}, separators=(",", ":")).encode("utf-8")


def archived(today):
    st = store()
    st["arch"], st["arch_sweep"] = today, (st.get("last") or {}).get("n")
    _S["dirty"] = True
