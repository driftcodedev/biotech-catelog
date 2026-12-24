"""IS THIS SLAB ON EBAY? The phone app's eBay check, by cert number (2026-12-22).

Brett, 2026-12-22: on a slab's sheet, "something that tells me whether or not that cert number for that card is on eBay
... I want it to provide the link ... the asking price" - to catch a vendor who says he has no eBay store, and to buy at
what he asks there. The design he approved ("That works.") is in CLAUDE.md: a three-position switch on the phone (off by
default / Quick only / Quick + buys), and this module does the looking, with eBay's official Browse API only:

  QUICK        eBay searched for the cert number itself (every buying option), once more with descriptions included when
               that misses. 1-2 lookups. The trials: it brings back about half of the listings that state a number. A hit
               is only a candidate: the listing is read, and counts when ITS "Certification Number" (the condition
               descriptors, beside Professional Grader and Grade) is this cert.
  LOOK HARDER  the card's name + its SET + grader + grade searched first, then the same without the set (graded only, 200 a
               page, two pages of the second), the titles that carry the card's number kept, up to HARD_READS of them read in
               full, 8 at a time, until one states this cert. About 17 lookups a slab, sometimes 60-90; 3-17 s.
               THE SET IS IN SINCE 2026-12-24: "Charizard PSA 4" has 8,300 listings, in an order eBay changes all the time, and
               only the first 400 were looked through - Brett's slab was found one day and missed the next, still listed.
               "Charizard Legendary Collection PSA 4" has 48.
  THE LISTING IT WAS FOUND ON BEFORE (the phone remembers its number) is read first of all, by either: one lookup.

A miss says "not found by cert", never "not on eBay": 1 graded listing in 5 states no number at all.

THE CALLS. CEILING lookups an eBay day (08:00 UTC to 08:00 UTC) for all of this; at the ceiling the AUTOMATIC checks stop
(the phone is told), a tap on the button still works while eBay has calls left at all (KEEP_LEFT are left to the
collector). An answer is kept for the eBay day: the same cert asked again costs nothing. While the phone's switch is on
(heard from in the last ROOM_H hours) the collector's refill() leaves the room (room()). eBay's 5,000 a day is never raised.

THE PATH. The phone's message {type: 'ebay'} comes in with the scans' fast thread (scans.py reads the door every half
second and hands it to take()); three workers of this module's own do the looking; the answers go out on the encrypted
scan topic within half a second and stay in scan.bin. sync() (the collector's fast tick) is the only place that touches
the collector's state: it books the calls made and copies the answers for the state file.

  message   {type: 'ebay', t, k: 'q' | 'h' | 'mode', m: 'off' | 'quick' | 'buys', a: 1 = automatic,
             c: [[grader, cert, listing]] for 'q', [[grader, cert, name, grade, number, set, listing]] for 'h' (listing: the item
             number it was found on before, or ''), f: 1 = look again although today's answer was "not found"}
  answer    {type: 'ebay', t, n: lookups today, d: the eBay day, r: [rec]}; rec = {g, c, d, t, st: 'f' found | 'n' not found |
            'e' could not look | 'l' the day's automatic lookups are used up, h: 1 = Look harder was done, by: 'q' | 'h',
            p: the ask (or the bid), s: shipping | null, u: the seller's eBay name, i: item number, b: buying options
            (f fixed, a auction, o best offer), n: listings read, k: of them without a number, x: 1 = the HARD_READS cap cut it,
            2 = eBay had more results than were looked through, w: why it could not look}

THE PUBLIC LOG gets counts only: never a seller, an item or a cert number."""
import concurrent.futures as cf
import itertools
import queue
import re
import threading
import time

import ebay_sweep as es

CEILING = 1500                   # lookups an eBay day for the phone's checks
KEEP_LEFT = 40                   # of eBay's own daily calls, never used by this
DAY_TURN_H = 8                   # eBay's day turns at 08:00 UTC
HARD_READS = 100                 # listings read by one Look harder, at most
HARD_PAGES, PAGE = 2, 200
READ_AT_ONCE = 8
QUICK_READS = 12                 # candidates of a quick hit read, at most
WORKERS = 3
ROOM_H = 6
KEEP_RECS = 1500                 # answers kept (today's and yesterday's)
MSG_MAX_AGE_S = 3600             # an ask older than this (the collector was down) is not looked up any more
SELFTEST = 1                     # selftest(): the number of the run wanted (made once, counts only in the log)

SAMPLES = 1                      # samples(): the number of the run wanted

DRY_RUN = False
SEARCH, ITEM = "/buy/browse/v1/item_summary/search", "/buy/browse/v1/item/"
EVERY = "buyingOptions:{FIXED_PRICE|AUCTION|BEST_OFFER}"

LOCK = threading.RLock()
_S = {"day": "", "used": 0, "recs": {}, "mode": "off", "on_t": 0.0, "rev": 0, "left": None, "booked": [], "started": False,
      "seen": {}, "pending": set(), "out": [], "post": None, "stats": {}, "said": 0.0}
_Q = queue.PriorityQueue()
_seq = itertools.count()
_reads = cf.ThreadPoolExecutor(READ_AT_ONCE, thread_name_prefix="ebay-read")


def log(*a):                     # collector.py puts its own log here
    print(*a, flush=True)


class NoCalls(Exception):
    """The day's lookups are used up (auto: the phone's ceiling; else eBay's own)."""


def today(now=None):
    return time.strftime("%Y-%m-%d", time.gmtime((now or time.time()) - DAY_TURN_H * 3600))


def _turn():                     # (inside LOCK) a new eBay day: the count starts again
    d = today()
    if _S["day"] != d:
        _S["day"], _S["used"] = d, 0
        _S["rev"] += 1


def _call(path, params, auto=False, count=True):
    """One lookup, counted before it is made. Raises NoCalls when there is none left for it."""
    with LOCK:
        _turn()
        left = _S["left"]
        if left is not None and left - len(_S["booked"]) <= KEEP_LEFT:
            raise NoCalls("ebay")
        if auto and _S["used"] >= CEILING:
            raise NoCalls("ceiling")
        if count:
            _S["used"] += 1
        _S["booked"].append(int(time.time()))
    return es.api_get({"calls": {}, "recent_calls": []}, path, params, ok_404=True) or {}


# ---------------- reading eBay ----------------
def cert_of(it):
    """The cert number a listing states in its grading details, digits only ('' = none)."""
    for d in (it or {}).get("conditionDescriptors") or []:
        if isinstance(d, dict) and "cert" in str(d.get("name") or "").lower():
            for val in d.get("values") or []:
                t = re.sub(r"\D", "", str(val.get("content") if isinstance(val, dict) else val or ""))
                if 6 <= len(t) <= 14:
                    return t
    return ""


def _usd(x):
    try:
        return round(float((x or {}).get("value")), 2)
    except (TypeError, ValueError):
        return None


def facts(it):
    """What the phone shows of a listing found."""
    bo = it.get("buyingOptions") or []
    ship = next((_usd(o.get("shippingCost")) for o in it.get("shippingOptions") or [] if _usd(o.get("shippingCost")) is not None), None)
    fixed = "FIXED_PRICE" in bo
    price = _usd(it.get("price")) if fixed or not it.get("currentBidPrice") else _usd(it.get("currentBidPrice"))
    m = re.search(r"\d{9,15}", str(it.get("legacyItemId") or it.get("itemId") or ""))
    return {"p": price, "s": ship, "u": str((it.get("seller") or {}).get("username") or "")[:64], "i": m.group(0) if m else "",
            "b": ("f" if fixed else "") + ("a" if "AUCTION" in bo else "") + ("o" if "BEST_OFFER" in bo else "")}


def read(iids, cert, auto=False, count=True):
    """Read listings, READ_AT_ONCE at a time, until one states this cert -> (the listing | None, read, without a number)."""
    n = no = 0
    hit, stop = None, threading.Event()

    def one(iid):
        return None if stop.is_set() else _call(ITEM + iid, {}, auto, count)
    futs = [_reads.submit(one, i) for i in iids]
    err = None
    for f in cf.as_completed(futs):
        try:
            it = f.result()
        except cf.CancelledError:
            continue
        except (Exception, SystemExit) as e:
            if err is None or isinstance(e, NoCalls):
                err = e
            if isinstance(e, NoCalls):
                stop.set()
            continue
        if not it or hit is not None:
            continue
        n += 1
        c = cert_of(it)
        no += not c
        if c and c == cert:
            hit = it
            stop.set()
            for x in futs:
                x.cancel()
    if hit is None and err is not None and (isinstance(err, NoCalls) or not n):
        raise err
    return hit, n, no


def _ids(j):
    return [x["itemId"] for x in j.get("itemSummaries") or [] if x.get("itemId")]


def live_listing(it):
    """Is a listing read by its number still for sale? (a search only ever brings live ones)"""
    av = (it.get("estimatedAvailabilities") or [{}])[0]
    end = es.parse_ts(it.get("itemEndDate") or "")
    return not (av.get("estimatedAvailabilityStatus") == "OUT_OF_STOCK" or av.get("estimatedAvailableQuantity") == 0
                or (end is not None and end.timestamp() <= time.time()))


def before(cert, item, auto=False, count=True):
    """The listing this slab was found on before -> the listing if it is still there with this cert, else None."""
    if not re.match(r"^\d{9,15}$", str(item or "")):
        return None
    it = _call(ITEM + "v1|" + item + "|0", {}, auto, count)
    return it if it and cert_of(it) == cert and live_listing(it) else None


def quick(cert, auto=False, count=True):
    """eBay searched for the number itself -> the listing that states it, or None."""
    tried = set()
    for flt in (EVERY, EVERY + ",searchInDescription:true"):
        ids = [i for i in _ids(_call(SEARCH, {"q": cert, "limit": "50", "filter": flt}, auto, count)) if i not in tried][:QUICK_READS]
        if ids:
            tried.update(ids)
            hit, _n, _no = read(ids, cert, auto, count)
            if hit:
                return hit
    return None


def card_words(name):
    """A catalog name -> the words eBay is asked for: no [brackets], no number, three at most."""
    t = re.sub(r"[\[(][^\])]*[\])]", " ", str(name or "").replace("’", "'"))
    t = re.sub(r"#\S*", " ", t)
    return re.findall(r"[^\W_][^\W_]*(?:['\-.][^\W_]+)*", t)[:3]


def set_words(name):
    """A set's name -> the words eBay is asked for: no "Pokemon", four at most ('Pokemon Legendary Collection' -> Legendary Collection)."""
    t = re.sub(r"[\[(][^\])]*[\])]", " ", str(name or "").replace("’", "'"))
    return [w for w in re.findall(r"[^\W_][^\W_]*(?:['\-.][^\W_]+)*", t) if w.lower() not in ("pokemon", "pokémon")][:4]


def number_of(num):
    m = re.search(r"\d+", str(num or ""))
    return int(m.group(0)) if m else None


def fits(title, num):
    return num is None or num in {int(d) for d in re.findall(r"\d+", str(title or "")) if len(d) < 6}


def unnumbered(title, grade):
    """A title that states no card number at all (its grade and the year are not one): it may still be the card."""
    nums = [d for d in re.findall(r"\d+(?:\.\d)?", str(title or "")) if len(d) < 6 and d != str(grade or "") and not re.match(r"^(199|20[0-3])\d$", d)]
    return not nums


def hard(grader, cert, name, grade, num, auto=False, count=True, sett=""):
    """Look harder -> (the listing | None, listings read, without a number, cut: 0 | 1 the cap | 2 more results than looked through).
    The set's own search first (few results: all looked through, titles without a card number too), then the name alone for the
    titles that leave the set out."""
    words, sw = card_words(name), set_words(sett)
    if not words:
        raise ValueError("no card name")
    tail = [grader] + ([str(grade)] if grade else [])
    want, ids, n, no, cut = number_of(num), [], 0, 0, 0
    for by_set in ((True, False) if sw else (False,)):
        q = words + (sw if by_set else []) + tail
        q = {"q": " ".join(q), "category_ids": es.CATEGORY_CCG_SINGLES, "limit": str(PAGE), "filter": "conditionIds:{2750}," + EVERY}
        total = got = cut = 0
        for page in range(HARD_PAGES):
            j = _call(SEARCH, dict(q, offset=str(page * PAGE)) if page else q, auto, count)
            items = j.get("itemSummaries") or []
            total, got = int(j.get("total") or 0), got + len(items)
            fresh = [x for x in items if x.get("itemId") and x["itemId"] not in ids]
            new = [x["itemId"] for x in fresh if fits(x.get("title"), want)] + [x["itemId"] for x in fresh if by_set and not fits(x.get("title"), want) and unnumbered(x.get("title"), grade)]
            new = list(dict.fromkeys(new))
            room = HARD_READS - len(ids)
            capped = len(new) > room
            new = new[:room]
            ids += new
            if new:
                hit, a, b = read(new, cert, auto, count)
                n, no = n + a, no + b
                if hit:
                    return hit, n, no, 0
            if capped or len(ids) >= HARD_READS:
                return None, n, no, 1
            if total <= (page + 1) * PAGE or not items:
                break
        cut = 2 if total > got else 0
    return None, n, no, cut


# ---------------- the phone's asks ----------------
CERT_RE = {"psa": re.compile(r"^\d{7,10}$"), "cgc": re.compile(r"^\d{7,13}$")}


def take(msg, t):
    """A signed {type: 'ebay'} message (scans.py's fast thread; the main loop's own look at the door finds it taken)."""
    now = time.time()
    with LOCK:
        if t in _S["seen"]:
            return
        _S["seen"][t] = now
        if len(_S["seen"]) > 2000:
            _S["seen"] = {k: x for k, x in _S["seen"].items() if now - x < 7200}
        if abs(now - t / 1000) > MSG_MAX_AGE_S:
            return
        _turn()
        mode = str(msg.get("m") or "")
        if mode in ("off", "quick", "buys"):
            if (mode == "off") != (_S["mode"] == "off"):
                log("eBay check: the phone's switch is " + ("off" if mode == "off" else "on - up to %d lookups a day are kept for it" % CEILING))
            _S["mode"] = mode
            _S["on_t"] = 0.0 if mode == "off" else now
        k, auto, again = msg.get("k"), bool(msg.get("a")), bool(msg.get("f"))
        if k == "mode":
            _S["out"].append(None)                           # (an answer with today's count and no slab)
            return
        if k not in ("q", "h") or not _S["started"]:
            return
        for x in (msg.get("c") or [])[:100]:
            try:
                g, c = str(x[0]).lower(), str(x[1])
                if not CERT_RE[g].match(c):
                    continue
                more = [str(y if y is not None else "")[:80] for y in x[2:7]]
                card = (more + [""] * 5)[:5] if k == "h" else ["", "", "", "", (more + [""])[0]]   # name, grade, number, set, the listing before
            except (TypeError, IndexError, KeyError):
                continue
            if k == "h" and len(more) < 3:
                continue
            rec = _S["recs"].get(g + ":" + c)
            if rec and rec["d"] == _S["day"] and rec["st"] in ("f", "n") and (rec["st"] == "f" or ((k == "q" or rec.get("h")) and not again)):
                _S["out"].append(rec)                        # today's answer is kept: no lookup
                continue
            if (k, g, c) in _S["pending"]:
                continue
            _S["pending"].add((k, g, c))
            _Q.put((2 if auto and k == "h" else 1 if auto else 0, next(_seq), k, g, c, card, auto, again))


def job(k, g, c, card, auto, again=False):
    """One ask -> its answer (also kept, unless nothing could be looked up). again = a tap on Look Again: today's miss is not kept to."""
    key = g + ":" + c
    with LOCK:
        _turn()
        day, old = _S["day"], _S["recs"].get(key)
    item = (card[4] if len(card) > 4 else "") or (old["i"] if old and old["st"] == "f" else "")   # (the phone's memory, else ours: yesterday's)
    if old and (old["d"] != day or old["st"] not in ("f", "n") or (again and old["st"] == "n")):
        old = None
    base = {"g": g, "c": c, "d": day}
    if old and (old["st"] == "f" or k == "q" or old.get("h")):
        return old
    why, stop, rec = "", "", None
    try:
        if not old:                                          # (a tap on a slab never asked about: the cheap way first)
            hit = before(c, item, auto) or quick(c, auto)
            old = dict(base, st="f", by="q", h=0, **facts(hit)) if hit else dict(base, st="n", h=0)
            rec = old
        if k == "h" and old["st"] == "n":
            hit, n, no, cut = hard(g, c, card[0], card[1], card[2], auto, sett=card[3] if len(card) > 3 else "")
            rec = dict(base, st="f", by="h", h=1, n=n, **facts(hit)) if hit else dict(base, st="n", h=1, n=n, k=no, x=cut)
    except NoCalls as e:
        stop = str(e)
    except (Exception, SystemExit) as e:
        why = "eBay did not answer" if not isinstance(e, ValueError) else "no card name"
        _stat("errors")
        _S["stats"]["last_error"] = re.sub(r"\d{6,}", "#", type(e).__name__ + " " + str(e))[:120]
    now = int(time.time() * 1000)
    if rec is None or (k == "h" and rec["st"] == "n" and not rec.get("h")):   # the ask itself was not answered
        if rec is not None:
            _keep(key, dict(rec, t=now))                     # (its quick search was: kept)
        if stop:
            _stat("refused")
            return dict(base, t=now, st="l" if stop == "ceiling" else "e", h=0, w="" if stop == "ceiling" else "eBay's lookups for today are used up", q=k)
        return dict(base, t=now, st="e", h=0, w=why, q=k)
    rec["t"] = now
    _keep(key, rec)
    _stat("found" if rec["st"] == "f" else "missed")
    _stat("hard" if k == "h" else "quick")
    return rec


def _keep(key, rec):
    with LOCK:
        _S["recs"][key] = rec
        _S["rev"] += 1
        if len(_S["recs"]) > KEEP_RECS:
            for old in sorted(_S["recs"], key=lambda q: _S["recs"][q].get("t", 0))[:len(_S["recs"]) - KEEP_RECS]:
                del _S["recs"][old]


def _stat(name):
    with LOCK:
        _S["stats"][name] = _S["stats"].get(name, 0) + 1


def _worker():
    while True:
        _p, _n, k, g, c, card, auto, again = _Q.get()
        try:
            rec = job(k, g, c, card, auto, again)
        except (Exception, SystemExit):
            rec = {"g": g, "c": c, "d": today(), "t": int(time.time() * 1000), "st": "e", "h": 0, "w": "it could not be looked up", "q": k}
        with LOCK:
            _S["pending"].discard((k, g, c))
            _S["out"].append(rec)


def send_out():
    """The answers waiting -> the scan topic, a dozen a message."""
    with LOCK:
        _turn()
        out, _S["out"] = _S["out"], []
        n, d = _S["used"], _S["day"]
    if not out:
        return 0
    recs = [r for r in out if r]
    for i in range(0, max(1, len(recs)), 12):
        _S["post"]("ebay", r=recs[i:i + 12], n=n, d=d)
    return len(recs)


def _sender():
    while True:
        time.sleep(0.4)
        try:
            send_out()
        except Exception as e:
            log(f"eBay check: an answer could not be sent ({type(e).__name__})")


def start(v, post):
    """Once, from the collector's start: what the state file remembers, the workers, the sender."""
    if DRY_RUN or _S["started"]:
        return False
    old = v.get("ebay_ck") or {}
    with LOCK:
        _S.update(day=old.get("day") or "", used=int(old.get("used") or 0), recs=dict(old.get("recs") or {}), mode=old.get("mode") or "off",
                  on_t=float(old.get("on_t") or 0), post=post, started=True)
        _turn()
    for i in range(WORKERS):
        threading.Thread(target=_worker, daemon=True, name=f"ebay-check-{i}").start()
    threading.Thread(target=_sender, daemon=True, name="ebay-check-out").start()
    return True


def room():
    """Calls the collector leaves for the phone's checks (0 while the switch is off or the phone has been silent)."""
    with LOCK:
        if _S["mode"] == "off" or time.time() - _S["on_t"] > ROOM_H * 3600:
            return 0
        _turn()
        return max(0, CEILING - _S["used"])


def sync(state, allowance):
    """(the collector's main thread, every fast tick) The calls made here booked with the collector's own, what eBay has
    left read back, and the answers copied for the state file."""
    v = state.setdefault("vps", {})
    with LOCK:
        _turn()
        booked, _S["booked"] = _S["booked"], []
        if booked:
            state["calls"][es.TODAY] = state["calls"].get(es.TODAY, 0) + len(booked)
            state.setdefault("recent_calls", []).extend(booked)
        _S["left"] = allowance(state)[0]
        days = {_S["day"], today(time.time() - 86400)}
        if any(r["d"] not in days for r in _S["recs"].values()):
            _S["recs"] = {k: r for k, r in _S["recs"].items() if r["d"] in days}
        if _S["started"]:
            v["ebay_ck"] = {"day": _S["day"], "used": _S["used"], "recs": dict(_S["recs"]), "mode": _S["mode"], "on_t": _S["on_t"]}
        st, now = _S["stats"], time.time()
        if st and now - _S["said"] > 3600:
            _S["said"], _S["stats"] = now, {}
            log(f"eBay check: {st.get('quick', 0)} quick and {st.get('hard', 0)} Look harder answered - {st.get('found', 0)} found on eBay, "
                f"{st.get('missed', 0)} not; {st.get('errors', 0)} could not be looked up{' (' + st['last_error'] + ')' if st.get('last_error') else ''}, "
                f"{st.get('refused', 0)} held back by the day's limit; {_S['used']} of {CEILING} lookups used today")


def rev():
    with LOCK:
        return _S["rev"]


def live(v):
    """scan.bin's part: today's count and the answers kept."""
    e = v.get("ebay_ck") or {}
    return {"d": e.get("day", ""), "n": e.get("used", 0), "r": list((e.get("recs") or {}).values()),
            "samples": v.get("ebay_samples_r") or []}


# ---------------- a check of the check, on real listings ----------------
def selftest(v):
    """Once after this module is new (SELFTEST): eight graded Pokemon listings that state their cert - does quick() find
    them, does hard(), how long, how many lookups? Counts and seconds only in the log; not counted against the phone's
    day (eBay's own count has them)."""
    if DRY_RUN or v.get("ebay_selftest") == SELFTEST or (_S["left"] or 0) < 450:
        return False
    v["ebay_selftest"] = SELFTEST
    threading.Thread(target=_selftest, daemon=True, name="ebay-check-selftest").start()
    return True


def _selftest():
    try:
        todo = []
        for g in ("psa", "cgc"):
            j = _call(SEARCH, {"q": "pokemon " + g, "category_ids": es.CATEGORY_CCG_SINGLES, "limit": "40", "sort": "newlyListed",
                               "filter": "conditionIds:{2750},price:[100..3000],priceCurrency:USD,itemLocationCountry:US"}, count=False)
            got = 0
            for iid in _ids(j)[:14]:
                if got == 4:
                    break
                it = _call(ITEM + iid, {}, count=False)
                asp = {str(a.get("name", "")).lower(): str(a.get("value", "")) for a in it.get("localizedAspects") or []}
                grade = next((re.search(r"\d+(?:\.5)?", str((d.get("values") or [{}])[0].get("content") or "")) for d in it.get("conditionDescriptors") or []
                              if isinstance(d, dict) and str(d.get("name") or "").lower() == "grade" and isinstance((d.get("values") or [{}])[0], dict)), None)
                name = asp.get("card name") or asp.get("character")
                if cert_of(it) and name and grade:
                    todo.append((g, cert_of(it), name, grade.group(0), asp.get("card number") or "", iid))
                    got += 1
        nq = nh = right = wrong = 0
        tq, th, reads, cuts, shown = [], [], [], 0, 0
        for g, c, name, grade, num, iid in todo:
            t = time.time()
            a = quick(c, count=False)
            tq.append(time.time() - t)
            t = time.time()
            b, n, _no, cut = hard(g, c, name, grade, num, count=False)
            th.append(time.time() - t)
            reads.append(n)
            nq, nh, cuts = nq + bool(a), nh + bool(b), cuts + bool(cut)
            for x in (a, b):
                if x:
                    f = facts(x)
                    right, wrong = right + (x.get("itemId") == iid), wrong + (x.get("itemId") != iid)
                    shown += bool(f["p"] and f["u"] and f["i"])
        med = lambda xs: sorted(xs)[len(xs) // 2] if xs else 0
        log(f"eBay check: self-test on {len(todo)} real listings that state their cert - the quick search found {nq}, Look harder {nh} "
            f"({cuts} cut short); {right} of those hits are the very listing, {wrong} another one with the same cert; price, seller and link on {shown}; "
            f"quick a median {med(tq):.1f} s (most {max(tq or [0]):.1f}), Look harder {med(th):.1f} s (most {max(th or [0]):.1f}), "
            f"{med(reads)} listings read (most {max(reads or [0])})")
    except (Exception, SystemExit) as e:
        log("eBay check: the self-test stopped (" + re.sub(r"\d{6,}", "#", type(e).__name__ + " " + str(e))[:160] + ")")


# ---------------- slabs to try the check with ----------------
_samp = {"rows": None}


def samples(v):
    """Real slabs listed on eBay right now, for Brett to try his scanner on ("Give me some codes to scan", 2026-12-22): up to
    five of each grader, some the quick search finds and some it does not. They go into scan.bin (encrypted), never the log."""
    if _samp["rows"] is not None:
        v["ebay_samples_r"], _samp["rows"] = _samp["rows"], None
        with LOCK:
            _S["rev"] += 1
    if DRY_RUN or v.get("ebay_samples") == SAMPLES or (_S["left"] or 0) < 250:
        return
    v["ebay_samples"] = SAMPLES
    threading.Thread(target=_samples, daemon=True, name="ebay-check-samples").start()


def _samples():
    rows = []
    try:
        for g in ("psa", "cgc"):
            j = _call(SEARCH, {"q": "pokemon charizard " + g + " -japanese -korean -chinese", "category_ids": es.CATEGORY_CCG_SINGLES, "limit": "60",
                               "filter": "conditionIds:{2750},price:[100..1500],priceCurrency:USD,itemLocationCountry:US,buyingOptions:{FIXED_PRICE}"}, count=False)
            yes = no = 0
            for iid in _ids(j)[:16]:
                if yes + no >= 5:
                    break
                it = _call(ITEM + iid, {}, count=False)
                c = cert_of(it)
                if not c or not CERT_RE[g].match(c) or any(r["c"] == c for r in rows):
                    continue
                q = bool(quick(c, count=False))
                if (yes if q else no) >= 3:
                    continue
                yes, no = yes + q, no + (not q)
                rows.append(dict(facts(it), g=g, c=c, ti=str(it.get("title") or "")[:90], q=int(q)))
    except (Exception, SystemExit) as e:
        log(f"eBay check: picking sample slabs stopped ({type(e).__name__})")
    _samp["rows"] = rows
    log(f"eBay check: {len(rows)} sample slabs picked for a try-out ({sum(r['q'] for r in rows)} the quick search finds)")
