"""THE SPIKE CHECK AS OF PAST MONTHS (2026-12-29) - so History can leave out the slabs that carried a spike light when
they would have been bought.

Brett, asked how flagged slabs should count in History and in Show's estimate, after the tests of card-data research E204
(notes/43): "I like all your suggestions, but as for ... spike flag slabs, I would like to leave them in buys. When I
click on the listing, I'll be able to see that it was flagged anyways. But yes, I'm okay with the other things." The other
things: History gets the past spike lights, a slab with an amber or red light is left out of History's baskets and of
Show's estimate, the price check's marks keep their cut. (At his ask a clear slab made money 64.5% of the time, amber
53.7%, red 41.6%, and no size of cut mended a lit slab; a marked slab that still cleared Min ROI did as well as a clean one.)

WHAT THIS FILE DOES. The replay (graded_forecast.build_hist) decides in month m and buys in month m + 1. A candidate's
light is the spike check's own (spike_check.run, untouched) AS OF THE 15TH OF THE BUY MONTH: run on the sales on file up to
that day, every page taken as read that day - the day the research used ("B"; the day before the buy month gives +19.1%
for his plan at 2 months, its last day +19.4%, the 15th +19.8%). While the 15th is still to come, as of the build day.

A run takes 10 - 45 seconds, and the replay has 59 months and one more every month - too slow to do again in every site
build. So each month's lights are KEPT ON FILE in card-data, data/cardladder/spike_past/<decision month>.json.gz:
  {"v": 1, "month": the decision month, "asof": the day it was read as of, "made": the build day, "final": 1 once made
   FINAL_AFTER_D days or more after the 15th (the reads of those days are in by then; a final month is never worked out
   again), "n": lines judged, "counts": {"red", "amber", "set", "clear"}, "wave": the module's wave that day,
   "lit": {page: {grade key: [level before the set rule (0, 1, 2), the set rule 0 / 1, why (spike_check's bits)]}} - only
   the lines with a light or the set rule; a line that is not there was clear or not judged}.
A build reads them, works out the months that are missing or not final (the newest first, MAX_NEW a build at most - in the
ordinary run that is the newest month alone) and stages what it wrote with git, so the site workflow's own save step
commits it with the rest (no workflow change; the folder is inside the build's checkout of data/cardladder/). The 59 months
to 2026-11 were worked out on 2026-12-29 with this file (python spike_past.py <card-data/data>) and committed by hand.

THE SET RULE is red only in the newer eras' kinds (spike_check.NEWER), so a candidate's level is settled with the kind it
had that month: level(entry, kind).
"""
import datetime as dt
import gzip
import io
import json
import os
import subprocess
import time

import numpy as np

import cl_sales as cs
import spike_check

DIR = os.path.join("cardladder", "spike_past")     # under card-data's data/
ASOF_DAY = 15                                      # the day of the buy month the lights are read as of
FINAL_AFTER_D = 10                                 # made this many days after it: never worked out again
MAX_NEW = 3                                        # months worked out in one build, at most
V = 1


def buy_month(month):
    """'2026-10' (the decision month) -> (2026, 11): the month it is bought in."""
    y, m = int(month[:4]), int(month[5:7])
    return (y + 1, 1) if m == 12 else (y, m + 1)


def asof(month, today_no):
    """-> (the 15th of the buy month, the day the lights are read as of: that day, or the build day while it is ahead)."""
    y, m = buy_month(month)
    a = cs.day_no(dt.date(y, m, ASOF_DAY).isoformat())
    return int(a), int(min(a, today_no))


def meta_of(doc, prof_page, cl_page):
    """The pages' set, Pokemon and era as graded_site.spike_fields hands them to the module (the site's own era of the
    card on the Card Ladder side, by page)."""
    eras = {}
    for c in (doc.get("cards") or {}).values():
        e_ = str((c.get("era") or ["", ""])[1] or "")
        if c.get("pid") and e_:
            eras.setdefault(cl_page(c["pid"]), e_)
    return spike_check.page_meta(prof_page, eras)


def compute(pages, meta, day_no):
    """The module's result as of day_no -> the month's record without its month / made / final."""
    ds = cs.day_str(day_no)
    cut = {}
    for pid, P in pages.items():
        s = {}
        for gk, (d, v) in ((P or {}).get("s") or {}).items():
            k = int(np.searchsorted(d, day_no, side="right"))
            if k:
                s[gk] = (d[:k], v[:k])
        if s:
            cut[pid] = {"s": s, "read": ds}
    res = spike_check.run(cut, meta, int(day_no))
    lit = {}
    for (pid, gk), r in res["lines"].items():
        if r["lv"] or r.get("rf"):
            lit.setdefault(str(pid), {})[str(gk)] = [int(r["lv"]), int(bool(r.get("rf"))), int(r["why"])]
    n = res["n"]
    return {"v": V, "asof": ds, "n": int(n.get("lines", 0)), "counts": {k: int(n.get(k, 0)) for k in ("red", "amber", "set", "clear")},
            "wave": res["wave"], "lit": lit}


def level(entry, kind=None):
    """A stored line's level with the set rule settled by the candidate's kind that month (graded_forecast.CELLS' name)
    -> 0 clear, 1 amber, 2 red. As spike_check.level."""
    if not entry:
        return 0
    lv, rf = int(entry[0]), int(entry[1]) if len(entry) > 1 else 0
    if rf:
        return 2 if kind in spike_check.NEWER else max(1, lv)
    return lv


def path(store, month):
    return os.path.join(store, month + ".json.gz")


def load(store, month):
    try:
        with gzip.open(path(store, month), "rt", encoding="utf-8") as f:
            o = json.load(f)
        return o if isinstance(o, dict) and o.get("v") == V and isinstance(o.get("lit"), dict) else None
    except (OSError, ValueError, EOFError):
        return None


def save(store, month, o):
    """The same record gives the same bytes (no time in the gzip header), so a month worked out again with nothing new
    changes nothing in git."""
    os.makedirs(store, exist_ok=True)
    raw = json.dumps(o, separators=(",", ":"), sort_keys=True).encode("utf-8")
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode="wb", mtime=0, compresslevel=9) as g:
        g.write(raw)
    tmp = path(store, month) + ".tmp"
    with open(tmp, "wb") as f:
        f.write(buf.getvalue())
    os.replace(tmp, path(store, month))
    return len(buf.getvalue())


class Past:
    """The months' lights for one build: month(m) -> the record ({"lit": ...}) or None when there is none on file and
    this build may not work out another. Ask for the NEWEST month first: the first MAX_NEW that need it are worked out."""

    def __init__(self, store, pages, meta, today_no, max_new=MAX_NEW, log=print, stage=True):
        self.store, self.pages, self.meta, self.today, self.max_new, self.log, self.stage = store, pages, meta, int(today_no), max_new, log, stage
        self.made, self.read, self.none, self.secs, self.cache = [], 0, [], 0.0, {}

    def month(self, m):
        if m in self.cache:
            return self.cache[m]
        o = load(self.store, m)
        a15, a = asof(m, self.today)
        if o is not None and o.get("final"):
            self.read += 1
        elif self.pages is not None and len(self.made) < self.max_new:
            t = time.time()
            try:
                n = compute(self.pages, self.meta, a)
                n.update({"month": m, "made": cs.day_str(self.today), "final": 1 if self.today >= a15 + FINAL_AFTER_D else 0})
                same = o is not None and all(o.get(k) == n.get(k) for k in ("asof", "final", "n", "counts", "lit"))
                if not same:
                    save(self.store, m, n)
                    self.made.append(m)
                else:
                    self.made.append(m + " (as it was)")
                o = n
            except Exception as e:                           # noqa: BLE001 - one month failing leaves that month without lights
                self.log(f"spike lights of {m} failed ({type(e).__name__}: {str(e)[:160]})")
                self.max_new = 0 if o is None else self.max_new
            self.secs += time.time() - t
        elif o is not None:
            self.read += 1
        if o is None:
            self.none.append(m)
        self.cache[m] = o
        return o

    def done(self):
        """After the last month: stage what was written (the site workflow's save step commits what is staged), and say
        what happened in one line."""
        new = [m for m in self.made if " " not in m]
        if new and self.stage:
            try:
                subprocess.run(["git", "-C", self.store, "add", "--", "."], check=False, capture_output=True, timeout=60)
            except Exception:                                # noqa: BLE001 - not a git checkout: the files are there all the same
                pass
        return (f"{self.read} months on file, {len(self.made)} worked out now" + (f" ({', '.join(self.made)}; {self.secs:.0f} s)" if self.made else "")
                + (f", {len(self.none)} without lights ({self.none[0]} to {self.none[-1]})" if self.none else ""))


if __name__ == "__main__":
    # The months of the replay, worked out from a card-data checkout on its own (the first filling, 2026-12-29):
    #   python spike_past.py <card-data/data> [today YYYY-MM-DD] [first month] [last month]
    # The pages' eras come from the data kit (graded_forecast.kit_meta) where the site build has its own; the year on the
    # Card Ladder page stands in where there is none (spike_check.era_no), as in the research.
    import sys

    import graded_forecast as gf
    import graded_site as gs
    cd = sys.argv[1]
    today = cs.day_no(sys.argv[2]) if len(sys.argv) > 2 else cs.day_no(dt.date.today().isoformat())
    m_a, m_b = (sys.argv[3] if len(sys.argv) > 3 else "2022-01"), (sys.argv[4] if len(sys.argv) > 4 else None)
    t0 = time.time()
    clk = {gs.cl_page(pid): P for pid, P in cs.load(os.path.join(cd, "cardladder", "lines")).items()}
    prof_page = {}
    for o_ in gs.load_profiles(cd).values():
        k_ = gs.cl_page(o_.get("pid"))
        if k_ not in prof_page or str(o_.get("read", "")) >= str(prof_page[k_].get("read", "")):
            prof_page[k_] = o_
    km, eras = gf.kit_meta(cd), {}
    for c_, pid in gf.links(cd).items():
        e_ = (km.get(c_) or ("", ""))[0]
        if e_:
            eras.setdefault(gs.cl_page(pid), e_)
    meta = spike_check.page_meta(prof_page, eras)
    td = dt.date.fromisoformat(cs.day_str(today))
    last = td.replace(day=1) - dt.timedelta(days=1)          # the last complete month: the replay's last
    m_b = m_b or last.strftime("%Y-%m")
    months, (y, m) = [], (int(m_a[:4]), int(m_a[5:7]))
    while f"{y:04d}-{m:02d}" <= m_b:
        months.append(f"{y:04d}-{m:02d}")
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    print(f"{len(clk):,} pages, {len(eras):,} with an era from the kit, loaded in {time.time() - t0:.0f} s; {len(months)} months {months[0]} to {months[-1]}", flush=True)
    past = Past(os.path.join(cd, DIR), clk, meta, today, max_new=10 ** 6, stage=False)
    for mm in reversed(months):
        t = time.time()
        o = past.month(mm)
        if o:
            print(mm, "as of", o["asof"], "final" if o.get("final") else "not final", "| judged", o["n"], o["counts"], "| lit lines", sum(len(x) for x in o["lit"].values()),
                  "| wave", o["wave"].get("share"), "on" if o["wave"].get("on") else "off", f"| {time.time() - t:.0f} s", flush=True)
    print(past.done())
