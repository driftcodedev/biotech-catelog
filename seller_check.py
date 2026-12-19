"""The eBay seller check (2026-12-10, Brett): at a card show, a vendor selling graded slabs for $1,000+ is almost always a
big eBay seller too. "If I were to come across a vendor and he's selling a graded card for $2,000, I could ask for their
eBay account ... when I type in their eBay account ... it'll inspect their reviews, the number of sales they've had ...
keep in mind we're not treating this as an average person, but rather a big-time seller". The phone app (a table's vendor)
and the website (the graded Forecast pages) send {type: 'seller', t, u: username, n: a nonce, p: the slab's price or 0,
src}; the collector asks eBay - its official APIs only (scraping eBay's pages is against its user agreement):

  GetUser       Trading API, Brett's own eBay sign-in (account.py): feedback score and %, member since, good standing,
                a recent change of username, Top Rated, an eBay Store
  GetFeedback   Trading API: the feedback received AS A SELLER - the newest 200 (when, positive / neutral / negative, and
                the item's title where eBay shows it: is it Pokemon, is it a graded slab?)
  Browse search the app's own token (ebay_sweep): the seller's live listings in Collectible Card Games singles (category
                183454) with "pokemon" - how many, how many graded; the listings also carry the feedback score and %

and judges the account against what a big-time seller of graded Pokemon slabs looks like (judge(): the rules and their
figures are in RULES), returning green "Trusted seller" / amber "Be careful" / red "Not trusted" with a reason per fact.
The answer goes out at once on the scan topic and stays in the last SELLER_KEEP checks (scan.bin), so the other device
sees it too. What it cannot do: tell whether the person in front of you owns the account (the reply says how to check:
ask them to open the eBay app signed in and show this profile), or whether the slab is real (that is the grader's photo
and the slab itself).

THE TCGPLAYER STORE CHECK (2026-12-19, Brett: "in some cases, vendors may be using TCG Player instead of eBay ... set up
something in the same exact way"). TCGplayer grants no new API access and its terms say not to crawl, scrape or spider its
sites, so nothing here asks TCGplayer anything: Brett opens the store's page himself and types in what it shows (positive
rating, sales, years on TCGplayer, the Gold Star and Certified Hobby Shop badges, or "Newly Launched" / "No recent
ratings"), and the phone app / the website judge it on the spot (tcgJudge in page/app/app.js and page/graded_fh.js).
tcg_record() only KEEPS those facts (the last TCG_KEEP stores, scan.bin "tcg") so the other device shows the same check."""
import re
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from statistics import median
from xml.sax.saxutils import escape

import account
import ebay_sweep as es

NS = {"e": "urn:ebay:apis:eBLBaseComponents"}
SELLER_KEEP = 60                 # checks kept (newest), published in scan.bin
SELLER_CACHE_S = 6 * 3600        # a name checked this recently is answered from the record (a fresh ask can force it)
SELLER_MAX_HOUR = 30             # checks an hour, at most (each is 3 eBay calls)
SELLER_PER_TICK = 2              # done in one fast tick
BAD_STATUS = {"Suspended": "suspended", "Deleted": "deleted", "AccountOnHold": "on hold", "Ghost": "a ghost (closed) account", "Merged": "merged into another account"}
NAME_RE = re.compile(r"^[A-Za-z0-9._\-*@]{2,64}$")

# What a big-time seller of graded Pokemon slabs looks like on eBay (Brett's audience: in person at a show, $1,000+
# slabs). Any red -> Not trusted; else any amber -> Be careful; else Trusted. The figures are judgement, not measured:
# eBay's own bar for Top Rated is 100 sales a year and under 0.5% defects; most busy card sellers sit at 99.5%+ positive.
RULES = {
    "score_red": 100,            # fewer ratings than this: red ("very few sales" for someone selling high-priced slabs)
    "score_ok": 500,             # this many or more to be trusted (1,000 when the slab costs DEAR_PRICE or more)
    "score_ok_dear": 1000,
    "dear_price": 2000,
    "pct_red": 98.0,             # under this % positive: red
    "pct_ok": 99.5,              # this or more: fine; between: amber
    "years_red": 1.0,            # an account younger than this: red
    "years_ok": 3.0,             # this old or more: fine; between: amber
    "renamed_red_d": 90,         # username changed in the last 90 days: red (a bought or taken-over account); a year: amber
    "renamed_amber_d": 365,
    "sold12_red": 1,             # no feedback as a seller in 12 months: red (not selling on eBay)
    "sold12_ok": 50,             # under 50 as a seller in 12 months: amber
    "neg30_amber": 3,            # 3+ negatives as a seller in 30 days: amber
    "neg_share_amber": 0.02,     # negatives over 2% of the year's seller feedback: amber
}


def clean_name(u):
    u = str(u or "").strip().lstrip("@")
    return u if NAME_RE.match(u) else None


def enqueue(v, msg):
    """A check asked over the channel. Kept until done; the same name asked twice waits once."""
    u = clean_name(msg.get("u"))
    if not u:
        return
    q = v.setdefault("seller_q", [])
    if any(x["u"].lower() == u.lower() for x in q):
        return
    try:
        p = max(0.0, float(msg.get("p") or 0))
    except (TypeError, ValueError):
        p = 0.0
    q.append({"u": u, "n": str(msg.get("n") or "")[:24], "p": p,
              "src": str(msg.get("src") or "")[:4], "force": 1 if msg.get("force") else 0, "t": int(msg.get("t") or 0)})
    del q[:-20]


def _trading(call, body):
    status, out = account._http(account.API + "/ws/api.dll", body.encode(), {
        "X-EBAY-API-SITEID": "0", "X-EBAY-API-COMPATIBILITY-LEVEL": "1349", "X-EBAY-API-CALL-NAME": call,
        "X-EBAY-API-IAF-TOKEN": account.user_token(), "Content-Type": "text/xml"}, timeout=30)
    if status != 200:
        raise RuntimeError(f"{call}: HTTP {status}")
    root = ET.fromstring(out)
    errs = [(e.findtext("e:ErrorCode", "", NS), e.findtext("e:ShortMessage", "", NS), e.findtext("e:SeverityCode", "", NS)) for e in root.findall("e:Errors", NS)]
    if root.findtext("e:Ack", "", NS) == "Failure":
        return None, errs
    return root, errs


def _f(el, path, conv=str):
    x = el.findtext(path, None, NS) if el is not None else None
    if x is None or x == "":
        return None
    try:
        return conv(x)
    except (TypeError, ValueError):
        return None


def _day(s):
    try:
        return datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return None


def get_user(u):
    body = ('<?xml version="1.0" encoding="utf-8"?><GetUserRequest xmlns="urn:ebay:apis:eBLBaseComponents">'
            f"<UserID>{escape(u)}</UserID><DetailLevel>ReturnAll</DetailLevel></GetUserRequest>")
    root, errs = _trading("GetUser", body)
    if root is None:
        txt = " ".join(e[1] for e in errs).lower()
        return {"missing": True} if any(w in txt for w in ("not found", "invalid", "does not exist", "no user", "not exist")) else {"err": "GetUser: " + (errs[0][1] if errs else "failed")}
    us = root.find("e:User", NS)
    if us is None or (_f(us, "e:Status") == "Unknown" and _f(us, "e:RegistrationDate") is None and _f(us, "e:FeedbackScore") is None):
        return {"missing": True}
    si = us.find("e:SellerInfo", NS)
    b = lambda x: None if x is None else str(x).lower() == "true"
    return {"id": _f(us, "e:UserID"), "score": _f(us, "e:FeedbackScore", int), "pct": _f(us, "e:PositiveFeedbackPercent", float),
            "reg": _f(us, "e:RegistrationDate"), "status": _f(us, "e:Status"), "good": b(_f(us, "e:eBayGoodStanding")), "new": b(_f(us, "e:NewUser")),
            "renamed": b(_f(us, "e:UserIDChanged")), "renamed_at": _f(us, "e:UserIDLastChanged"), "private": b(_f(us, "e:FeedbackPrivate")),
            "role": _f(us, "e:BusinessRole"), "top": b(_f(si, "e:TopRatedSeller")), "store": b(_f(si, "e:StoreOwner")), "store_url": _f(si, "e:StoreURL"),
            "biz": _f(si, "e:SellerBusinessType")}


def get_feedback(u, now):
    body = ('<?xml version="1.0" encoding="utf-8"?><GetFeedbackRequest xmlns="urn:ebay:apis:eBLBaseComponents">'
            f"<UserID>{escape(u)}</UserID><FeedbackType>FeedbackReceivedAsSeller</FeedbackType><DetailLevel>ReturnAll</DetailLevel>"
            "<Pagination><EntriesPerPage>200</EntriesPerPage><PageNumber>1</PageNumber></Pagination></GetFeedbackRequest>")
    root, errs = _trading("GetFeedback", body)
    if root is None:
        return {"err": "GetFeedback: " + (errs[0][1] if errs else "failed")}
    det = root.findall("e:FeedbackDetailArray/e:FeedbackDetail", NS)
    rows = []
    for d in det:
        t = _day(_f(d, "e:CommentTime"))
        rows.append({"age": (now - t).days if t else None, "type": _f(d, "e:CommentType") or "", "title": _f(d, "e:ItemTitle") or "", "price": _f(d, "e:ItemPrice", float)})
    yr = [r for r in rows if r["age"] is not None and r["age"] <= 365]
    titled = [r for r in rows if r["title"]]
    pk = [r for r in titled if re.search(r"pok[eé]mon", r["title"], re.I)]
    gr = [r for r in titled if re.search(r"\b(psa|cgc|bgs|sgc|tag|ace|beckett)\b\s*\d", r["title"], re.I)]
    prices = [r["price"] for r in rows if r["price"]]
    total = _f(root, "e:PaginationResult/e:TotalNumberOfEntries", int)
    return {"n": len(rows), "total": total, "s12": len(yr), "full": len(rows) >= 200 and bool(yr) and all(r["age"] is not None and r["age"] <= 365 for r in rows),
            "neg12": sum(1 for r in yr if r["type"] == "Negative"), "neg30": sum(1 for r in rows if r["age"] is not None and r["age"] <= 30 and r["type"] == "Negative"),
            "titled": len(titled), "pk": len(pk), "graded": len(gr), "med": round(median(prices), 2) if prices else None,
            "last": min((r["age"] for r in rows if r["age"] is not None), default=None)}


def get_listings(state, u):
    j = es.api_get(state, "/buy/browse/v1/item_summary/search", {"q": "pokemon", "category_ids": "183454", "filter": "sellers:{" + u + "}", "limit": "50"})
    items = (j or {}).get("itemSummaries") or []
    sel = next((x.get("seller") for x in items if x.get("seller")), None) or {}
    gr = [x for x in items if re.search(r"\b(psa|cgc|bgs|sgc|tag|ace|beckett)\b\s*\d", x.get("title", ""), re.I)]
    prices = [float((x.get("price") or {}).get("value") or 0) for x in items if (x.get("price") or {}).get("value")]
    return {"total": int((j or {}).get("total") or 0), "seen": len(items), "graded": len(gr), "dear": sum(1 for p in prices if p >= 500),
            "score": sel.get("feedbackScore"), "pct": float(sel["feedbackPercentage"]) if sel.get("feedbackPercentage") not in (None, "") else None,
            "name": sel.get("username")}


def judge(f, price=0.0, now=None):
    """The verdict and its reasons from the facts gathered. -> (verdict, [[level, text], ...]); levels red / amber / green / info."""
    R, out = RULES, []
    now = now or datetime.now(timezone.utc)
    add = lambda lvl, txt: out.append([lvl, txt])
    if f.get("missing"):
        return "red", [["red", "eBay has no account by that name. Check the spelling with the vendor - and a vendor without an eBay account at this level is itself a warning."]]
    score, pct = f.get("score"), f.get("pct")
    if f.get("good") is False:
        add("red", "eBay says the account is not in good standing.")
    if f.get("status") in BAD_STATUS:
        add("red", "eBay shows the account as " + BAD_STATUS[f["status"]] + ".")
    if f.get("new"):
        add("red", "A brand-new account (registered in the last 30 days).")
    dear = price and price >= R["dear_price"]
    need = R["score_ok_dear"] if dear else R["score_ok"]
    if score is None:
        add("amber", "eBay did not give the number of ratings" + (" (the feedback is private)" if f.get("private") else "") + ".")
    elif score < R["score_red"]:
        add("red", f"Only {score:,} ratings. A dealer selling graded slabs at this price would usually have hundreds or thousands.")
    elif score < need:
        add("amber", f"{score:,} ratings - fewer than the {need:,} expected of a big seller" + (f" for a ${price:,.0f} slab" if dear else "") + ".")
    else:
        add("green", f"{score:,} ratings.")
    if pct is None:
        if score:
            add("amber", "No positive-feedback percentage given.")
    elif pct < R["pct_red"]:
        add("red", f"{pct:.1f}% positive - under {R['pct_red']:.0f}%: many unhappy buyers.")
    elif pct < R["pct_ok"]:
        add("amber", f"{pct:.1f}% positive - big card sellers usually sit at {R['pct_ok']}% or more.")
    else:
        add("green", f"{pct:.1f}% positive.")
    if f.get("private"):
        add("amber", "The feedback is private: the comments can't be read.")
    reg = _day(f.get("reg"))
    if reg:
        yrs = (now - reg).days / 365.25
        txt = f"Member since {reg.strftime('%b %Y')} ({yrs:.1f} years)."
        add("red" if yrs < R["years_red"] else "amber" if yrs < R["years_ok"] else "green", txt if yrs >= R["years_red"] else txt + " A young account selling expensive slabs is a common scam pattern.")
    else:
        add("info", "eBay did not give the date the account was opened.")
    ren = _day(f.get("renamed_at"))
    if f.get("renamed") and ren:
        d = (now - ren).days
        if d <= R["renamed_red_d"]:
            add("red", f"The username was changed {d} days ago - bought or taken-over accounts are often renamed.")
        elif d <= R["renamed_amber_d"]:
            add("amber", f"The username was changed {d} days ago.")
    fb = f.get("fb") or {}
    if fb.get("err"):
        add("info", "The seller feedback could not be read (" + fb["err"] + ").")
    elif "s12" in fb:
        s12 = fb["s12"]
        s12w = f"{s12}+" if fb.get("full") else str(s12)
        if s12 < R["sold12_red"]:
            add("red", "No feedback as a seller in the last 12 months: this account is not selling on eBay." + (f" (Its last seller feedback is {fb['last']} days old.)" if fb.get("last") else ""))
        elif s12 < R["sold12_ok"]:
            add("amber", f"Only {s12w} feedback as a seller in 12 months - not much selling for a dealer.")
        else:
            add("green", f"{s12w} feedback as a seller in the last 12 months.")
        if fb.get("neg30", 0) >= R["neg30_amber"]:
            add("amber", f"{fb['neg30']} negative feedback as a seller in the last 30 days.")
        elif s12 and fb.get("neg12", 0) / s12 > R["neg_share_amber"]:
            add("amber", f"{fb['neg12']} negatives in {s12} seller feedback this year ({fb['neg12'] / s12:.0%}).")
        if fb.get("titled"):
            pk, gr, n = fb.get("pk", 0), fb.get("graded", 0), fb["titled"]
            add("green" if pk >= max(1, n * 0.3) else "info", f"Of the {n} recent sales eBay names, {pk} were Pokemon and {gr} graded slabs" + (f"; middle price ${fb['med']:,.0f}" if fb.get("med") else "") + ".")
    ls = f.get("ls") or {}
    if ls.get("err"):
        add("info", "The live listings could not be read (" + ls["err"] + ").")
    elif "total" in ls:
        if ls["total"]:
            add("green", f"{ls['total']:,} Pokemon card listings live now" + (f", {ls['graded']} of the {ls['seen']} looked at are graded slabs" if ls.get("seen") else "") + ".")
        elif not (fb.get("pk") or 0):
            add("amber", "No Pokemon card listings live now and no Pokemon among its recent sales: nothing on eBay shows it deals in Pokemon cards.")
        else:
            add("info", "No Pokemon card listings live right now.")
    if f.get("top"):
        add("green", "eBay Top Rated Seller.")
    if f.get("store"):
        add("green", "Has an eBay Store.")
    lv = [x[0] for x in out]
    v = "red" if "red" in lv else "amber" if "amber" in lv else "green" if "green" in lv else "unknown"
    return v, out


def check(state, u, price=0.0, now=None):
    """Ask eBay about the account and judge it. -> the result record (compact enough for one ntfy message)."""
    now = now or datetime.now(timezone.utc)
    f, errs = {}, []
    if account.linked():
        try:
            f.update(get_user(u))
            if f.get("err"):
                errs.append(f.pop("err"))
        except Exception as e:
            errs.append("GetUser: " + str(e)[:80])
        if not f.get("missing"):
            try:
                f["fb"] = get_feedback(u, now)
            except Exception as e:
                f["fb"] = {"err": str(e)[:80]}
    else:
        errs.append("the collector has no eBay sign-in")
    if not f.get("missing"):
        try:
            ls = get_listings(state, u)
            f["ls"] = ls
            if f.get("score") in (None, -99) and ls.get("score") is not None:   # GetUser hid it, or could not be asked: the listings carry it
                f["score"] = int(ls["score"])
            if f.get("pct") is None and ls.get("pct") is not None:
                f["pct"] = ls["pct"]
        except Exception as e:
            f["ls"] = {"err": str(e)[:80]}
    if f.get("score") == -99:
        f["score"] = None
    if not account.linked() and not (f.get("ls") or {}).get("total") and (f.get("ls") or {}).get("score") is None:
        return {"u": u, "t": int(time.time() * 1000), "v": "unknown", "why": [["info", "The collector could not ask eBay: " + "; ".join(errs)]], "f": {}, "p": price}
    v, why = judge(f, price, now)
    fb, ls = f.get("fb") or {}, f.get("ls") or {}
    facts = {"score": f.get("score"), "pct": f.get("pct"), "since": (f.get("reg") or "")[:10] or None, "top": f.get("top"), "store": f.get("store"),
             "s12": fb.get("s12"), "full": fb.get("full"), "neg12": fb.get("neg12"), "live": ls.get("total"), "graded": ls.get("graded"), "seen": ls.get("seen"),
             "pk": fb.get("pk"), "titled": fb.get("titled"), "private": f.get("private"), "missing": f.get("missing"), "name": f.get("id") or ls.get("name") or u}
    return {"u": u, "t": int(time.time() * 1000), "v": v, "why": why, "f": {k: x for k, x in facts.items() if x is not None}, "p": price, "err": "; ".join(errs) or None}


def tick(state, log=print):
    """Work the queue: at most SELLER_PER_TICK checks, SELLER_MAX_HOUR an hour. -> the new results (to post at once)."""
    v = state.setdefault("vps", {})
    q, done = v.get("seller_q") or [], []
    if not q:
        return done
    hour = [t for t in v.get("seller_calls", []) if time.time() - t < 3600]
    v["seller_calls"] = hour
    keep = v.setdefault("sellers", [])
    while q and len(done) < SELLER_PER_TICK:
        job = q.pop(0)
        old = next((r for r in reversed(keep) if r["u"].lower() == job["u"].lower()), None)
        if old and not job.get("force") and time.time() * 1000 - old["t"] < SELLER_CACHE_S * 1000 and (not job.get("p") or job["p"] == old.get("p")):
            r = dict(old, n=job.get("n"), cached=1)
        elif len(hour) >= SELLER_MAX_HOUR:
            r = {"u": job["u"], "t": int(time.time() * 1000), "v": "unknown", "why": [["info", "Too many checks this hour - try again in a few minutes."]], "f": {}, "p": job.get("p"), "n": job.get("n")}
        else:
            hour.append(time.time())
            try:
                r = check(state, job["u"], job.get("p") or 0.0)
            except Exception as e:
                r = {"u": job["u"], "t": int(time.time() * 1000), "v": "unknown", "why": [["info", "The check failed: " + str(e)[:120]]], "f": {}, "p": job.get("p")}
            r["n"] = job.get("n")
            keep[:] = [x for x in keep if x["u"].lower() != job["u"].lower()] + [{k: x for k, x in r.items() if k != "n"}]
            del keep[:-SELLER_KEEP]
            v["seller_t"] = int(time.time() * 1000)
            log(f"Seller check: {r['v']} ({len(r.get('why') or [])} reasons)" + (f" - {r['err']}" if r.get("err") else ""))   # the name is not logged (the log is public)
        done.append(r)
    v["seller_q"] = q
    return done


TCG_KEEP = 60                    # TCGplayer store checks kept (newest), published in scan.bin
TCG_LABELS = ("none", "new", "stale")
TCG_URL_RE = re.compile(r"^https://(?:www\.tcgplayer\.com/sellers/[A-Za-z0-9._~%\-]{1,90}/|shop\.tcgplayer\.com/sellerfeedback/)[A-Za-z0-9]{6,12}$")


def tcg_record(v, msg, now_ms=None):
    """A TCGplayer store check made on the phone or the website: {type 'tcgseller', s: the store's name, at: when it was
    judged (ms), pct, sales, sp (the page said "N+"), yrs, gold, hobby, label none | new | stale, u: the store's link,
    src}. The facts are cleaned and kept by store name (a newer check replaces an older one; an older one is dropped).
    -> the record kept, or None."""
    now_ms = now_ms or int(time.time() * 1000)
    s = " ".join(str(msg.get("s") or "").split())[:80]
    if not s:
        return None

    def num(x, lo, hi):
        try:
            x = float(x)
        except (TypeError, ValueError):
            return None
        return x if lo <= x <= hi else None
    at = num(msg.get("at"), 1, now_ms + 600000)
    label = msg.get("label") if msg.get("label") in TCG_LABELS else "none"
    pct, yrs, sales = num(msg.get("pct"), 0, 100), num(msg.get("yrs"), 0, 60), num(msg.get("sales"), 0, 999999999)
    r = {"s": s, "t": int(at or now_ms), "pct": None if label != "none" or pct is None else round(pct, 1), "sales": int(sales or 0), "sp": 1 if msg.get("sp") else 0,
         "yrs": None if yrs is None else round(yrs, 2), "gold": 1 if msg.get("gold") else 0, "hobby": 1 if msg.get("hobby") else 0, "label": label,
         "src": "web" if msg.get("src") == "web" else "ph"}
    u = str(msg.get("u") or "")
    if TCG_URL_RE.match(u):
        r["u"] = u
    keep = v.setdefault("tcg_sellers", [])
    old = next((x for x in keep if x["s"].lower() == s.lower()), None)
    if old and old.get("t", 0) >= r["t"]:
        return None
    keep[:] = [x for x in keep if x["s"].lower() != s.lower()] + [r]
    del keep[:-TCG_KEEP]
    v["tcg_t"] = now_ms
    return r
