"""
scans.py  -  Slab Show Scanner's scans.csv: the slabs the phone app reads, written into card-data.

Brett, 2026-11-09: "I want to have one called scans. And when I scan a barcode, the link will appear in the CSV file";
"the links should populate in the format like this csv" (his links.csv); "take the scans part of the code out of
collector.py, and put it into a new py ... and have the code perform the same functions".

WHERE THE FILE IS
  repo driftcodedev/card-data (private), branch main, data/scans/scans.csv - in links.csv's format: a "Cert ID" header,
  then one CSV-quoted cell a slab that opens the cert's page and shows the cert number, each slab once:
    Cert ID
    "=HYPERLINK(""https://www.psacard.com/cert/46790116/psa"",""46790116"")"
    "=HYPERLINK(""https://www.cgccards.com/certlookup/6153192005/"",""6153192005"")"

HOW A SCAN GETS THERE
  1. The phone app (page/app/app.js) sends every real slab it puts on a table over the site's signed channel:
     {type: 'scan', t, c: [["psa", "46790116"], ["cgc", "6153192005"], ...]}.
  2. collector.py reads the channel every minute and hands each such message to record() here; the links wait in the
     collector's state (v["scan_q"]) so nothing is lost across a restart.
  3. collector.py calls flush() every minute; flush() starts push() in the background, which adds the slabs not yet in
     scans.csv and pushes to card-data with card-data's own deploy key (/opt/pokemon-collector/.ssh/card_data_ed25519,
     write access, card-data only - Brett added it 2026-11-09). A sparse, shallow checkout keeps just data/scans on disk.
  4. Once a start, flush() tries the key even with nothing waiting (it writes the header if the file has none, else a
     dry-run push), so collector.log says at once whether card-data can be written.

START A NEW SHOW (2026-11-14, Brett: "when I click the start a new show button ... I want all of the links in the
scans.csv file to be erased ... I want that action to be immediate"; "scans still waiting to send go out before the
erase, so last show's scans can't land in the new file"): the phone sends its waiting slabs, then {type: 'scan_clear',
t}. clear() drops what still waits here (it belongs to the show that ended) and the next push writes the header alone,
then the new show's slabs. A generation number keeps a push that was already running from taking a new show's slab out
of the queue when it settles.

THE READS OF THE SCANS (2026-11-14, Brett: "as soon as read results are made available from the scans results file,
then I want those results to be immediately updated to the website ... those readings should also be uploaded to reflect
in the app itself"): Brett opens the scanned slabs' cert pages himself; his reader leaves each page, as read, in the
private repo driftcodedev/scan-results, folder scans/ (one JSON per read: grader_cert_time.json - the same shape as the cert
pages of card-data data/certs). reads_tick() (every SR_EVERY_S, from collector.py's fast tick) fetches that folder with
this machine's own read-only key (SR_KEY - made here on the first run; Brett adds its public half to scan-results as a
deploy key, read only; the website shows it while the key is not let in), reads the new files (the newest read of a
cert wins) and matches each slab to a card and grade of ours with match() and the site's index (scanidx.bin, built
by graded_site.py): the same cert known to us, else (PSA) another slab of the same card and grade in PSA's own list of
sales on that page, else the grader's wording of the card (name, set, number, variant) as on a cert page Brett opened
for a slab of ours. The grade is always the page's. A slab that matches nothing, or more than one card, or a grade we
have no data on, keeps its reason (why) - the website lists those under "Not in our data". collector.py sends the
changed reads at once on the channel's scan topic (<channel>-scr) and keeps them all in scan.bin on the live branch.
Nothing else in scan-results is read here, and nothing is ever written there. Since 2026-11-17 the fetch takes scans/
alone, by id (ONE FOLDER AT A TIME, below): scan-results also holds cardladder/ (clcerts.py reads that, once a day).

THE FAST PATH (2026-12-21, after Brett's first card show with the scanner: "after having scanned, the mobile app could
not populate the phone with the card results as fast as I'd like ... I had to wait around 90 seconds"). Measured on that
show (collector.log beside the reads' own times, the numbers in their file names): the reader saved its first read
13-17 s after the start signal and then one about every 3 s - but this machine looked at the phone's messages and at
scan-results only on collector.py's fast tick, and a busy cycle lets that through once or twice a MINUTE, not every
15 s: a scan waited up to 46 s to be seen, a read 25-69 s to be noticed and passed on. Of about 100 s, some 70 were
this machine waiting to look. So the scans have a thread of their own now (fast_start): every FAST_STEP_S it takes the
phone's scan messages from the door, writes scans.csv, sends the start signal, and - every SR_HOT_S while reads are
expected, else every SR_EVERY_S - looks at scan-results and passes each new read on to the phone at once. It works on
its OWN copy of the scans' state (never the collector's, which the main loop walks and saves); the main loop copies it
back at each fast tick and before each save (fast_sync) - for the state file and scan.bin. The log lines say how long
each step took, so the next show can be read off collector.log.

SINCE THE EVENING OF 2026-12-21 (Brett: "I want everything to be precisely matched, and I want this scans to be read as
quickly as possible"; he approved the plan): THE DIRECT LANE - the reader takes new links from, and posts finished
reads to, two addresses of the door (door.py), so neither waits for a GitHub commit (section 1a; the GitHub route
stays as the record and the backup); scan-results is looked at every second while reads are expected. THE NAME: CGC's
second line ("Variant 2", the error line) is part of it (parse_read, match); a name whose listings share one Card
Ladder page comes with those listings; and THE TAP - where a name leaves a choice the phone shows the listings, Brett
taps one, and the name is that listing from then on (pick(), v["name_picks"]).

collector.py uses fast_start(), fast_alive(), fast_sync() and fast_take() - and record(), clear(), flush(), reads_tick() itself only
when the thread could not be started (a dry run); it sets log (its own, into collector.log) and DRY_RUN.
"""
import copy
import hmac
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import json
import unicodedata
import urllib.request

# ---------------- settings ----------------
BASE = os.environ.get("COLLECTOR_HOME", "/opt/pokemon-collector")       # the same folder collector.py uses
DATA = os.path.join(BASE, "data")
KNOWN_HOSTS = os.path.join(BASE, ".ssh", "known_hosts")                # github.com's key, written by setup.sh
KEY = os.path.join(BASE, ".ssh", "card_data_ed25519")                  # card-data's deploy key (write access)
RUN_KEY = os.path.join(BASE, ".ssh", "scrap_run_token")                # a GitHub key that can only start runs in driftcodedev/scrap
RUN_URL = "https://api.github.com/repos/driftcodedev/scrap/actions/workflows/15.yml/dispatches"
REMOTE = os.environ.get("CARD_DATA_REMOTE", "git@github.com:driftcodedev/card-data.git")
CHECKOUT = os.path.join(DATA, "card-data-scans")                       # the sparse checkout: data/scans only
FILE = "data/scans/scans.csv"
HEADER = "Cert ID"
MAX_WAITING = 20000              # links held while card-data can't be reached
RETRY_S = 600                    # after a failed try (card-data unreachable, a key problem)
RETRY_SOON_S = 15                # ... the first three failures in a row: a hiccup at a show must not cost ten minutes (2026-12-21)
# the reads of the scans: the private repo driftcodedev/scan-results, folder scans/ only, read with this machine's own key
SR_REMOTE = os.environ.get("SCAN_RESULTS_REMOTE", "git@github.com:driftcodedev/scan-results.git")
SR_KEY = os.path.join(BASE, ".ssh", "scan_results_ed25519")            # made here on the first run; its .pub goes to the repo's deploy keys
SR_CHECKOUT = os.path.join(DATA, "scan-results")                       # a bare, tree-less clone: scans/ is all it ever fetches
SR_DIR = "scans"
SR_EVERY_S = 15                  # how often the folder is fetched (Brett: "the faster the better")
SR_HOT_S = 1                     # ... while reads are expected: slabs just written to scans.csv with no read yet (2026-12-21; 2 s until that evening)
HOT_S = 300                      # how long after a write its reads are waited for at that pace
SR_RETRY_S = 120                 # after a failed fetch (the key not let in yet, GitHub unreachable)
SR_RETRY_HOT_S = 10              # ... while reads are expected (the first three failures in a row)
FAST_STEP_S = 0.5                # the scans' own thread: one look at the door, scans.csv and the reads this often
# THE DIRECT LANE (2026-12-21, below): the door's folder the reader's new links wait in and its finished reads arrive in
LANE = os.path.join(os.environ.get("DOOR_HOME", os.path.join(DATA, "door")), "lane")
LANE_KEY = os.path.join(os.environ.get("DOOR_HOME", os.path.join(DATA, "door")), "lane.key")
LANE_AGAIN_S = 600               # a link is not put in the lane twice within this long
PICKS_MAX = 3000                 # the names Brett tapped a listing for (name_picks), the oldest dropped
SIGNAL_EVERY_S = 5               # the start signal to scrap: with a write, but no closer together than this (2026-12-21, below)
DRY_RUN = "--dry-run" in sys.argv   # collector.py sets this too; a dry run never touches git


def log(*a):                     # collector.py replaces this with its own log (collector.log)
    print(time.strftime("%Y-%m-%d %H:%M:%S"), *a, flush=True)


# the background push's progress, read by flush() on the main loop
_run = {"thread": None, "done": None, "added": 0, "err": None, "logged": 0.0, "err_logged": 0.0, "next": 0.0, "checked": False,
        "gen": 0, "cleared": None, "errs": 0, "fresh": False}
# the reads' background fetch: its result, read by reads_tick() on the main loop
_sr = {"thread": None, "out": None, "err": None, "next": 0.0, "err_logged": 0.0, "seen": {}, "first": True, "head": None, "ft": None,
       "errs": 0}
# reads expected: the slabs written to scans.csv that have no read yet ("g:c" -> when written), and until when they are waited for
_hot = {"wait": {}, "until": 0.0, "since": None}
_lane = {"sent": {}, "n": 0, "err_logged": 0.0}   # the lane: links handed to it lately, how many link files written
LOCK = threading.RLock()         # the scans' state (the fast thread's copy) against fast_sync()
_CERT = re.compile(r"(psacard\.com/cert|cgccards\.com/certlookup)/(\d{7,13})")


# ---------------- the format ----------------
def link(grader, cert):
    """The cert's page: PSA's ends in /psa, CGC's in a slash (as in links.csv)."""
    return f"https://www.cgccards.com/certlookup/{cert}/" if grader == "cgc" else f"https://www.psacard.com/cert/{cert}/psa"


def row(grader, cert):
    """One line of scans.csv in links.csv's format: the cert's page as a clickable cell showing the cert number."""
    return f'"=HYPERLINK(""{link(grader, cert)}"",""{cert}"")"'


def slabs_in(text):
    """The slabs named in a text (a link, a row, the whole file): {(grader, cert)} - any link spelling counts."""
    return {("cgc" if "cgc" in d else "psa", c) for d, c in _CERT.findall(text or "")}


# ---------------- 1. a message from the phone (called by collector.py's read_requests) ----------------
def record(v, msg, t, at=None):
    """Slab Show Scanner's reads: queue each slab's link for scans.csv (new ones only; the file itself is checked again
    when it is written). v: the scans' state (the fast thread's copy; the collector's state["vps"] without it). at: when
    the message reached this machine (the door's stamp), for the log's timing."""
    q = v.setdefault("scan_q", [])
    have, n = set(q), 0
    for x in (msg.get("c") or [])[:200]:
        try:
            g, c = str(x[0]).lower(), str(x[1])
        except (TypeError, IndexError, KeyError):
            continue
        if (g == "psa" and re.fullmatch(r"\d{7,10}", c)) or (g == "cgc" and re.fullmatch(r"\d{7,13}", c)):
            lk = link(g, c)
            if lk not in have:
                q.append(lk)
                have.add(lk)
                n += 1
    del q[:-MAX_WAITING]
    v["scan_t"] = t
    if n:
        if _hot["since"] is None:
            _hot["since"] = at or time.time()                # the oldest slab now waiting to be written
        laned = lane_put(q[-n:]) if not DRY_RUN else 0       # ... and straight to the reader, where the direct lane is set up
        log(f"Scans: {n} slab link(s) from the phone app queued for card-data scans.csv ({len(q)} waiting)"
            + (f"; {laned} put in the direct lane" if laned else ""))
        if laned:                                            # their reads may come by the lane before scans.csv is even written
            now, have = time.time(), v.get("scan_reads") or {}
            for lk in q[-n:]:
                for g, c in slabs_in(lk):
                    if g + ":" + c not in have:
                        _hot["wait"][g + ":" + c] = now
            _hot["until"] = max(_hot["until"], now + HOT_S)


# ---------------- 1a. THE DIRECT LANE (2026-12-21) ----------------
# Brett's reader (another chat's work, in another repo this code never reads) learns of a new slab from scans.csv on
# GitHub and leaves its read in scan-results on GitHub: two commits and their fetches, about half of the 13 s between a
# scan and its read. Both chats agreed on a shorter way that leaves the GitHub route as it is (the record, and the
# backup): the door (door.py) has two addresses behind a secret header -
#     GET  /lane/next   the links not handed out yet (each once; the request may wait up to 25 s for one)
#     POST /lane/read   a finished read: the same file name and JSON as the file in scan-results/scans
# - and this module feeds and empties the door's lane folder, on the same disk: record() writes one small file a new
# link into lane/links/ (lane_put), reads_tick() takes the files of lane/reads/ (lane_take) exactly as it takes
# scan-results' files - the same parse_read, the same "at" (the number in the file name), and the name is remembered,
# so the copy that reaches scan-results a few seconds later is not even fetched ("keep the first, ignore the repeat").
# The lane is ON when the door's key file is there (door.py --lane-key makes it; Brett stores the secret in the
# reader's repo himself - it passes through no chat). Off, nothing here changes.
def lane_on():
    return os.path.exists(LANE_KEY)


def lane_put(links):
    """New links for the reader -> how many were put in the lane (0 when the lane is off)."""
    if not lane_on():
        return 0
    now, n = time.time(), 0
    for k in [k for k, t in _lane["sent"].items() if now - t > LANE_AGAIN_S]:
        del _lane["sent"][k]
    try:
        d = os.path.join(LANE, "links")
        os.makedirs(d, exist_ok=True)
        os.makedirs(os.path.join(LANE, "tmp"), exist_ok=True)
        for lk in links:
            if lk in _lane["sent"] or not _CERT.search(lk):
                continue
            _lane["sent"][lk] = now
            _lane["n"] += 1
            name = "%013d-%06d" % (int(now * 1000), _lane["n"] % 1000000)
            tmp = os.path.join(LANE, "tmp", name)
            with open(tmp, "w", encoding="utf-8") as f:
                f.write(lk)
            os.replace(tmp, os.path.join(d, name))           # (the door never sees a half-written file)
            n += 1
    except OSError as e:
        if now - _lane["err_logged"] > 3600:
            _lane["err_logged"] = now
            log(f"Scans: the direct lane's folder could not be written ({type(e).__name__}) - the links go by scans.csv alone")
    return n


def lane_take():
    """The reads the reader posted to the door -> ({grader:cert: read}, [when each was saved]); each file is taken once."""
    d = os.path.join(LANE, "reads")
    try:
        names = sorted(n for n in os.listdir(d) if n.endswith(".json"))
    except OSError:
        return {}, []
    out, stamps = {}, []
    for name in names[:200]:
        path = os.path.join(d, name)
        try:
            with open(path, "rb") as f:
                blob = f.read()
            os.remove(path)
        except OSError:
            continue
        if name in _sr["seen"]:
            continue
        _sr["seen"][name] = 1
        m = re.search(r"_(\d{12,14})\.json$", name)
        if m:
            stamps.append(int(m.group(1)) / 1000)
        try:
            rd = parse_read(json.loads(blob.decode("utf-8")), name)
        except (UnicodeDecodeError, ValueError, AttributeError, TypeError):
            continue
        if rd:
            k = rd["g"] + ":" + rd["c"]
            if k not in out or rd["at"] >= out[k]["at"]:
                if k in out:
                    keep_pictures(rd, out[k])
                out[k] = rd
            else:
                keep_pictures(out[k], rd)
    return out, stamps


# ---------------- 1b. Start a new show on the phone (collector.py's read_requests) ----------------
def clear(v, msg, t):
    """{type: 'scan_clear', t}: empty scans.csv (the header stays). What still waits here belongs to the show that just
    ended - the phone sent it before the erase - so it goes too; the new show's slabs, queued after this, are written
    after the erase. A push already running settles without touching the new show's queue (the generation)."""
    v["scan_q"] = []
    v["scan_gen"] = v.get("scan_gen", 0) + 1
    v["scan_clear"] = t                                      # waiting to be written (flush)
    v["scan_clear_t"] = t                                    # asked (the phone and the website show "erased" once done >= asked)
    log("Scans: Start a new show on the phone - scans.csv will be emptied")


# ---------------- 2. every few seconds (called by collector.py's cycle and its fast tick) ----------------
def flush(v):
    """Settle the last push, then start one for whatever is waiting - the erase first when one was asked (never two at
    once)."""
    if not DRY_RUN:
        signal_due()                                         # (a start signal held back a moment ago)
    th = _run["thread"]
    if th is not None and th.is_alive():
        return
    if _run["done"] is not None:
        if _run["gen"] == v.get("scan_gen", 0):              # a push of the show before an erase leaves the new queue alone
            done = set(_run["done"])
            v["scan_q"] = [x for x in v.get("scan_q", []) if x not in done]
        v["scan_n"] = v.get("scan_n", 0) + _run["added"]
        _run["errs"] = 0
        if _run["added"]:                                    # their reads are on the way: look for them at the hot pace
            now, have = time.time(), v.get("scan_reads") or {}
            for lk in _run["done"]:
                for g, c in slabs_in(lk):
                    if g + ":" + c not in have:
                        _hot["wait"][g + ":" + c] = now
            _hot["until"] = now + HOT_S
            _sr["next"] = min(_sr["next"], now + SR_HOT_S)
        _run["done"], _run["added"] = None, 0
    if _run["cleared"] is not None:
        if v.get("scan_clear") == _run["cleared"]:
            v["scan_clear"] = 0
        v["scan_cleared_t"] = max(v.get("scan_cleared_t", 0), _run["cleared"])
        _run["cleared"] = None
    if _run["err"]:
        _run["errs"] += 1
        _run["next"] = time.time() + (RETRY_SOON_S if _run["errs"] <= 3 else RETRY_S)
        if time.time() - _run["err_logged"] > 3600:
            _run["err_logged"] = time.time()
            log(f"Scans: card-data could not be written ({_run['err']}); {len(v.get('scan_q', []))} link(s) wait for the next try")
        _run["err"] = None
    q = v.get("scan_q") or []
    clr = v.get("scan_clear") or 0
    check = not _run["checked"]                              # once a start: try the key even with nothing waiting
    if (not q and not check and not clr) or DRY_RUN or (time.time() < _run["next"] and not clr):
        return
    if not os.path.exists(KEY):
        if time.time() - _run["logged"] > 3600:
            _run["logged"] = time.time()
            log(f"Scans: {len(q)} slab link(s) waiting - card-data's key ({KEY}) is not on this machine yet (CLAUDE.md: Slab Show Scanner, scans.csv)")
        _run["checked"] = True
        return
    _run["checked"] = True
    _run["gen"] = v.get("scan_gen", 0)
    since, _hot["since"] = _hot["since"], None
    _run["thread"] = threading.Thread(target=push, args=(list(q), check, clr, since), daemon=True)
    _run["thread"].start()


def hot():
    """Reads are expected: a slab written to scans.csv in the last HOT_S has no read yet."""
    now = time.time()
    for k in [k for k, t in _hot["wait"].items() if now - t > HOT_S]:
        del _hot["wait"][k]
    return bool(_hot["wait"]) and now < _hot["until"]


# ---------------- 4. the reads of the scans (scan-results/scans; called by collector.py's fast tick) ----------------
_NUM = re.compile(r"\d+(?:\.\d)?")
GRADES = {"psa": {"10", "9", "8.5", "8", "7.5", "7", "6.5", "6", "5.5", "5", "4.5", "4", "3.5", "3", "2.5", "2", "1.5", "1"},
          "cgc": {"10", "9.5", "9", "8.5", "8", "7.5", "7", "6.5", "6", "5.5", "5", "4.5", "4", "3.5", "3", "2.5", "2", "1.5", "1"}}


def grade_key(g, text, label=""):
    """The grade a cert page shows, as our grade key: PSA "NM-MT 8" -> 'psa|g8', "NM-MT+ 8.5" -> 'psa|g8_5'; CGC "7.5" ->
    'cgc|g7_5', a Pristine / Perfect 10 -> 'cgc|g10pristine' / 'cgc|g10perfect'. None when the page shows no number
    (Authentic, Unavailable)."""
    t = str(text or "")
    if g == "cgc" and re.search(r"pristine", t + " " + str(label or ""), re.I):
        return "cgc|g10pristine"
    if g == "cgc" and re.search(r"perfect", t + " " + str(label or ""), re.I):
        return "cgc|g10perfect"
    m = _NUM.findall(t)
    if not m or m[-1] not in GRADES.get(g, ()):
        return None
    return f"{g}|g{m[-1].replace('.', '_')}"


def lower_grade(gk):
    """The grade a half grade is priced at when its own line is too thin: PSA 8.5 -> 8, CGC 7.5 -> 7, a Pristine or
    Perfect 10 -> 10 (Brett, 2026-11-14: "rounding down would be safer"). Whole grades have none."""
    if not gk:
        return None
    g, k = gk.split("|", 1)
    if k in ("g10pristine", "g10perfect"):
        return f"{g}|g10"
    if k.endswith("_5"):
        return f"{g}|{k[:-2]}"
    return None


def _norm(x):
    x = unicodedata.normalize("NFKD", str(x or "")).encode("ascii", "ignore").decode().lower()
    return " ".join(re.sub(r"[^a-z0-9]+", " ", x).split()).replace("pok mon", "pokemon")   # (CGC's "Pok^mon the First Movie")


def _num(x):
    """A card number as words compare it: '084/109' and '84/109' alike, 'SWSH204' kept."""
    return re.sub(r"\d+", lambda m: str(int(m.group())), re.sub(r"[^A-Za-z0-9/]+", "", str(x or "")).upper())


def words_key(g, name, cset, number, variety, year="", language=""):
    """How the grader names the card, as one key: PSA year | brand | number | subject | variety, CGC name | set | number
    | variant | language. graded_site.py builds the index's keys with this same function from the cert pages Brett opened
    for slabs of ours, so a scanned slab's page finds its card when the grader names it the same way."""
    if g == "psa":
        parts = [_norm(year), _norm(cset), _num(number), _norm(name), _norm(variety)]
    else:
        parts = [_norm(name), _norm(cset), _num(number), _norm(variety), _norm(language or "english")]
    return "|".join(parts) if parts[0] or parts[1] else ""


def _int(x):
    try:
        return int(str(x).replace(",", "").strip())
    except (TypeError, ValueError):
        return None


def _money(x):
    try:
        return round(float(str(x).replace(",", "").replace("$", "").strip()), 2)
    except (TypeError, ValueError):
        return None


def parse_read(o, name=""):
    """One file of scan-results/scans (a cert page as Brett's reader read it) -> the read, or None."""
    g = str(o.get("grader") or "").lower()
    cert = re.sub(r"\D", "", str(o.get("cert") or ""))
    if g not in ("psa", "cgc") or not cert:
        return None
    info, top = o.get("info") or {}, o.get("top") or {}
    if g == "psa":
        nm, st, no, vr, yr, lg = info.get("Subject"), info.get("Brand/Title"), info.get("Card Number"), info.get("Variety/Pedigree"), info.get("Year"), ""
        gt, lb = info.get("Item Grade") or top.get("Item Grade"), info.get("Label Type")
        vr2 = ""
        pop, ph, est = _int(top.get("PSA Population")), _int(top.get("PSA Pop Higher")), _money(top.get("PSA Estimate"))
        cat = str(info.get("Category") or "")
        np_ = bool(cat) and "TCG" not in cat.upper()
        sales = []
        for x in o.get("sales") or []:
            m = re.match(r"^\s*PSA\s+(\d+(?:\.5)?)\s+(\d{7,10})\s*$", str(x.get("Cert") or ""))
            if m and m.group(2) != cert:
                sales.append(m.group(2))
    else:
        nm, st, no, vr, yr, lg = info.get("Card Name"), info.get("Card Set"), info.get("Card Number"), info.get("Variant 1"), info.get("Year"), info.get("Language")
        # CGC'S SECOND LINE (2026-12-21): the page's "Variant 2" (Holo, Staff, Cosmos Holo, Red Cheeks ...) and its error
        # line are part of the name - a Prerelease slab and a Prerelease STAFF slab are two cards (vr2, wk2 below)
        vr2 = " ".join(str(info[k]).strip() for k in sorted(info) if re.fullmatch(r"Variant [2-9]", k) and str(info[k] or "").strip())
        vr2 = " ".join(x for x in [vr2] + [str(info[k]).strip() for k in sorted(info) if re.search(r"error", k, re.I)
                                           and str(info[k] or "").strip()] if x)
        gt, lb = info.get("Grade"), None
        pp = o.get("pop") or {}
        pop = next((_int(v) for k, v in pp.items() if re.match(r"In .*Grade$", k) and "Higher" not in k), None)
        ph = _int(pp.get("In Higher Grades"))
        est, sales = None, []
        game = str(info.get("Game") or "")
        np_ = bool(game) and "pok" not in _norm(game)
    # WHICH READ OF A CERT COUNTS (2026-12-21, Brett: "when a cert has more than one file in scan-results/scans, does it
    # use the newest one (the highest number at the end of the file name)?"): yes - "at" IS that number (when the reader
    # saved the file; read_at inside it is the same moment, a second or two earlier, and only stands in for a name
    # without a number). The collector, the website and the phone all keep the read with the later "at".
    m = re.search(r"_(\d{12,14})\.json$", name)
    if m:
        at = time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(int(m.group(1)) // 1000)) + ".%03dZ" % (int(m.group(1)) % 1000)
    else:
        at = str(o.get("read_at") or "")
    rd = {"g": g, "c": cert, "at": at, "nm": str(nm or ""), "st": str(st or ""), "no": str(no or ""), "vr": str(vr or ""),
          "yr": str(yr or ""), "lg": str(lg or ""), "gt": str(gt or ""), "lb": str(lb or ""), "pop": pop, "ph": ph, "est": est,
          "gk": grade_key(g, gt, lb), "wk": words_key(g, nm, st, no, vr, yr, lg), "sales": sales[:30]}
    if vr2:                                                  # the name with the second line (the index's key for such a slab)
        rd["vr2"], rd["wk2"] = vr2, words_key(g, nm, st, no, f"{vr or ''} {vr2}", yr, lg)
    spec = re.sub(r"\D", "", str(o.get("spec") or ""))       # PSA's number for the card, when the reader attaches it (asked 2026-12-21)
    if g == "psa" and spec:
        rd["spec"] = spec
    # CGC'S OWN NUMBER FOR THE CARD (2026-12-21 night): the populationID of the page's population-report link, which
    # the reader attaches as "data": {"links": [...]} (checked on a real read: 491799 = Card Ladder's cgc-491799, the
    # CGC half of Gardevoir EX #116 Steam Siege's page)
    if g == "cgc" and isinstance(o.get("data"), dict):
        for lk in (o["data"].get("links") or []) if isinstance(o["data"].get("links"), list) else []:
            mm = re.search(r"population-report\S*[?&]populationID=0*(\d{3,9})(?!\d)", str(lk), re.I)
            if mm:
                rd["pid"] = mm.group(1)
                break
    # THE GRADER'S OWN PICTURES of this cert and THIS SLAB'S OWN SALES in PSA's list (2026-12-09, the price checks'
    # step 4): the phone shows them beside the scanned slab - a slab that does not look like its picture is not this
    # cert, and a sale of this very cert is what it last went for
    im = [u for u in (o.get("images") or []) if isinstance(u, str) and u.startswith("https://") and len(u) < 300][:2]
    if im:
        rd["im"] = im
    own = []
    for x in (o.get("sales") or []) if g == "psa" else []:
        m = re.match(r"^\s*PSA\s+(\d+(?:\.5)?)\s+(\d{7,10})\s*$", str(x.get("Cert") or ""))
        sp = re.match(r"^\s*\$([\d,]+(?:\.\d\d)?)\s+(\d\d)/(\d\d)/(\d\d)", str(x.get("Sold Price") or ""))
        if m and sp and m.group(2) == cert:
            how = str(x.get("Seller/Type") or "")
            lot = re.sub(r"\D", "", str(x.get("Listing") or ""))
            own.append([f"20{sp.group(4)}-{sp.group(2)}-{sp.group(3)}", float(sp.group(1).replace(",", "")), how[:40], lot if how.lower().startswith("ebay") else ""])
    if own:
        rd["own"] = own[:4]
    if np_:
        rd["np"] = 1
    return rd


def name_key(rd):
    """A read's name as the index keys it: with CGC's second line when the page has one."""
    return rd["g"] + "|" + (rd.get("wk2") or rd["wk"]) if rd.get("wk") else ""


def match(rd, idx, picks=None):
    """Which card and grade of ours a read is: {"cid", "gk" (always the page's grade), "how", "why"} and, where the
    name leaves a choice, "alt" (the other listings it may be) and "sh" (1 = they share one Card Ladder page: the Card
    Ladder figures are the same whichever it is).
    how: 'words' - the grader names it as one of our cards is named (the site's index: the card whose own listing
    agrees with those words - card-data card_words.py); 'cert' - this very cert is on file under a card of ours;
    'sales' - PSA's own list of sales of this card and grade on the page names slabs of ours of one card.
    why: '' matched; 'no card' - not a card in our data (under $50, or the words name a card we do not have);
    'several' - the name fits more than one of our cards and nothing tells them apart; 'no grade' - the page shows no
    grade; 'no grade data' - our card, but no figures for this grade or the one below; 'not pokemon'; 'wait' - the
    site's index not read yet.

    THE WORDS COME FIRST (2026-12-21, Brett: "We should have precise name matches already ... I don't want to guess
    match"). The grader's own words are the slab's identity; where the cert sits on file is where PriceCharting filed
    a sale, and about 3 in 100 are filed under the wrong printing. So: the name's card when the index has one; when
    the name fits several (the index lists them, "amb"), this cert's own card or PSA's similar sales may pick ONE OF
    THOSE - never another card; only a name the index does not know at all goes by the cert and the similar sales.

    SINCE THE EVENING OF 2026-12-21 (card-data card_words.py): CGC's second line is part of the name (wk2) - a second
    line the index does not have falls back to the first line alone, EXCEPT where the index says a second line tells
    cards apart there ("v2": Prerelease / Prerelease + Staff): then it is one of those cards and nothing says which.
    A name whose listings share ONE Card Ladder page ("shr") goes to the listing the table chose, with the others as
    "alt" and sh 1. A LISTING BRETT TAPPED on his phone for a name (picks: {name key: card}, pick()) is that name's
    card from then on, as long as it is one of the listings the name may be - how 'pick'.
    THE GRADER'S OWN NUMBER (the same night; below): how 'spec' where the number found the card; "nu" 1 the number
    agrees with the name, 2 it found the card, 3 it names another card than the name does (why 'several', both in
    "alt": asked on the phone, never guessed)."""
    m = {"cid": None, "gk": rd.get("gk"), "how": "", "why": ""}
    if not idx:
        m["why"] = "wait"
        return m
    certs, words, rows, gks = idx.get("certs") or {}, idx.get("words") or {}, idx.get("rows") or {}, idx.get("gk") or []
    key = rd["g"] + "|" + rd["wk"] if rd.get("wk") else ""
    among = None                                             # the cards a name that fits several may still go to
    w = None
    if rd.get("wk2"):                                        # CGC, with a second line
        key2 = rd["g"] + "|" + rd["wk2"]
        w = words.get(key2)
        if w is not None:
            key = key2
        elif key in (idx.get("v2") or {}):                   # a second line we have no slab of, where the second line matters
            w, among = 0, {int(x) for x in idx["v2"][key]}
    if w is None:
        w = words.get(key) if key else None
    if w == 0 and among is None:
        a = (idx.get("amb") or {}).get(key)
        among = {int(x) for x in a} if a else None           # (an index from before 2026-12-21 does not say: any card)
    cid, how, several = None, "", w == 0
    shared = [int(x) for x in (idx.get("shr") or {}).get(key) or []] if w else []
    # THE GRADER'S OWN NUMBER FOR THE CARD (2026-12-21 night, Brett: "Build it."): PSA's spec number (rd["spec"]) and
    # CGC's population number (rd["pid"]) are the same for every slab of one card, and Card Ladder's page is named
    # after them - the index maps them to our card where the card's page passed the page check ("spec" / "pop": a
    # card, or the listings that share the page). THE NAME STILL COMES FIRST; the number
    #   - agrees with the name's card (or a listing on its page): nu 1, a second proof;
    #   - names ONE of the listings a name fits: that listing, how 'spec' (nu 2) - no tap needed;
    #   - is all there is for a wording never seen: its card, how 'spec' (nu 2);
    #   - names ANOTHER card than the name does: nothing is guessed - the read says "several" with both to choose
    #     from (nu 3), and neither where the cert's sale was filed nor PSA's similar sales decide it.
    # WHAT THE NUMBER IS NOT USED FOR (tried the same night on the 141,298 slabs pictured on our cards' pages): a page
    # the page check left open because its slabs carry a name that fits several listings ("between") is not in the
    # maps. Letting such a page's number choose its paired listing settled 701 of those slabs - Mewtwo #3 rightly (not
    # the Inverted Stamp Error), but "HO-OH ... NINTENDO POWER NOVEMBER" onto Ho-oh [Pokemon Center NY] and "BULBASAUR
    # ... BEST BUY EXCLUSIVE" onto the plain Bulbasaur: there the PAIRING of the page is the open question, and the
    # number only says which page, not which listing. Those names stay with the tap.
    num = rd.get("spec") if rd["g"] == "psa" else rd.get("pid")
    nc = (idx.get("spec" if rd["g"] == "psa" else "pop") or {}).get(str(num)) if num else None
    ncl = [int(x) for x in nc] if isinstance(nc, list) else [int(nc)] if nc else []
    nu = 0
    if w:
        cid, how = int(w), "words"
        if ncl:
            if cid in ncl or any(x in shared for x in ncl):
                nu = 1
            else:
                among, several, cid, how, shared, nu = {int(w)} | set(ncl), True, None, "", [], 3
    elif several:
        hit = [x for x in ncl if among is None or x in among]
        if hit:
            cid, how, shared, nu = hit[0], "spec", hit[1:], 2
        elif ncl:
            among, nu = set(among) | set(ncl), 3
    elif ncl:
        cid, how, shared, nu = ncl[0], "spec", ncl[1:], 2
    pk = (picks or {}).get(name_key(rd))
    if pk:                                                   # Brett's tap for this name: one of the listings it may be
        pk = int(pk)
        if cid is not None and (pk in shared or (pk == cid and (how == "words" or shared))):
            if pk != cid:                                    # (another listing on the same Card Ladder page)
                shared = [cid] + [x for x in shared if x != pk]
            cid, how = pk, "pick"
        elif cid is None and several and among and pk in among:
            cid, how = pk, "pick"
    if cid is None and nu != 3:
        hit = certs.get(rd["g"] + ":" + rd["c"])
        if hit and (among is None or int(hit[0]) in among):
            cid, how = hit[0], "cert"
    if cid is None and nu != 3 and rd.get("sales"):
        found = {certs[k][0] for k in (rd["g"] + ":" + c for c in rd["sales"]) if k in certs}
        if among is not None:
            found = {c for c in found if int(c) in among}
        if len(found) == 1:
            cid, how = found.pop(), "sales"
        elif len(found) > 1:
            several = True
    if cid is None:
        m["why"] = "several" if several else "not pokemon" if rd.get("np") else "no card"
        if several and among:
            m["alt"] = sorted(among)[:6]                     # the listings it may be: the phone shows them to tap
        if nu == 3:
            m["nu"] = 3                                      # (the name and the number name different cards)
        return m
    m["cid"], m["how"] = int(cid), how
    if nu:
        m["nu"] = nu
    if shared:
        m["alt"], m["sh"] = shared[:6], 1
    elif how == "pick" and among:
        m["alt"] = sorted(x for x in among if x != int(cid))[:6]
    gk = rd.get("gk")
    if not gk:
        m["why"] = "no grade"
        return m
    have = set(rows.get(str(cid)) or [])
    lo = lower_grade(gk)
    if (gk not in gks or gks.index(gk) not in have) and (lo not in gks or gks.index(lo) not in have):
        m["why"] = "no grade data"
    return m


def keep_pictures(rd, other):
    """The grader's pictures of a cert do not change, and about half of the reader's repeat reads come without them
    ("images": []): the read that counts keeps the pictures another read of the same cert had (2026-12-21)."""
    if not rd.get("im") and other and other.get("im"):
        rd["im"] = list(other["im"])


def compact(rd):
    """A read as the website and the phone get it (the empty fields left out)."""
    m = rd.get("m") or {}
    out = {"g": rd["g"], "c": rd["c"], "at": rd.get("at", ""), "gk": m.get("gk") or rd.get("gk"), "cid": m.get("cid"),
           "how": m.get("how", ""), "why": m.get("why", "")}
    for k in ("nm", "st", "no", "vr", "vr2", "yr", "lg", "gt", "lb", "pop", "ph", "est", "im", "own"):
        if rd.get(k) not in (None, ""):
            out[k] = rd[k]
    if m.get("alt"):                                         # the other listings the name may be; sh: on one Card Ladder page
        out["alt"] = m["alt"]
        if m.get("sh"):
            out["sh"] = 1
    if m.get("nu"):                                          # the grader's own number: 1 agrees with the name, 2 found the card,
        out["nu"] = m["nu"]                                  # 3 names another card than the name (nothing guessed)
    return {k: v for k, v in out.items() if v not in (None, "")}


def pick(v, msg, t, idx):
    """{type: 'npick', t, g, c, cid}: on his phone Brett tapped which listing a slab is, where its name leaves a choice
    (the tap screen, 2026-12-21). Remembered for the NAME (v["name_picks"]: {name key: card}; cid 0 takes it back), so
    the next slab with that name is that listing without a tap. Only a listing the name may be is taken (match()).
    -> the reads whose card changed."""
    reads = v.get("scan_reads") or {}
    rd = reads.get(str(msg.get("g") or "").lower() + ":" + re.sub(r"\D", "", str(msg.get("c") or "")))
    if not rd or not rd.get("wk"):
        return []
    key = name_key(rd)
    picks = v.setdefault("name_picks", {})
    try:
        cid = int(msg.get("cid") or 0)
    except (TypeError, ValueError):
        return []
    if cid:
        if match(rd, idx, {key: cid}).get("how") != "pick":  # not a listing this name may be: the tap is not taken
            return []
        picks.pop(key, None)                                 # (the newest at the end)
        picks[key] = cid
        for k in list(picks)[:-PICKS_MAX]:
            del picks[k]
    else:
        picks.pop(key, None)
    changed = []
    for k, r in reads.items():
        if r.get("wk") and name_key(r) == key:
            m, was = match(r, idx, picks), r.get("m") or {}
            if (m.get("cid"), m.get("how"), m.get("why")) != (was.get("cid"), was.get("how"), was.get("why")):
                changed.append(k)
            r["m"] = m
    log(f"Scans: a listing tapped on the phone for a name - {len(changed)} read(s) follow it ({len(picks)} name(s) remembered)")
    return changed


# ONE SSH CONNECTION PER KEY, SHARED BY THE GIT CALLS (2026-12-21). The first real scan on the fast path (05:01 UTC) showed
# where the seconds still went: a look at scan-results that finds new reads is four git calls - the commit, two listings,
# the files - and each opened its own SSH connection to GitHub, about a second apiece: a read was passed on 5-9 s after
# the reader saved it. ssh can keep one connection open and run every call through it (ControlMaster): the first call
# opens it, the next ones take a tenth of the time, and it closes itself MUX_PERSIST_S after the last call. One
# connection per key (their sockets are apart: scan-results' read-only key and card-data's write key must never borrow
# each other's connection). If a call over the shared connection fails in a way that looks like the connection (or runs
# out of time), it is made again at once on a connection of its own and the sharing rests for MUX_REST_S - a day after
# three such failures in a row - so the worst this can do is what was there before.
MUX_DIR = os.path.join(BASE, ".ssh", "cm")
MUX_PERSIST_S = 120
MUX_REST_S = 900
_mux = {"off_until": 0.0, "fails": 0, "said": False}
_MUX_ERR = re.compile(r"mux_client|[Cc]ontrol ?[Ss]ocket|ControlPath|Session open refused|Connection (closed|reset|refused|timed out)|Broken pipe|"
                      r"kex_exchange|ssh_exchange_identification|Could not read from remote repository|unexpected disconnect|early EOF|"
                      r"remote end hung up|Connection to \S+ (closed|timed out)|administratively prohibited")


# (a push card-data refused because someone else pushed first is the write's business, whatever else git printed)
_NOT_MUX = re.compile(r"\[rejected\]|\[remote rejected\]|\(fetch first\)|non-fast-forward")


def ssh_command(key, tag, shared=True):
    """GIT_SSH_COMMAND for a key; with shared, through the key's one open connection (tag keeps the keys' sockets apart)."""
    cmd = f"ssh -i {key} -o UserKnownHostsFile={KNOWN_HOSTS} -o IdentitiesOnly=yes -o BatchMode=yes"
    if shared:
        cmd += (f" -o ControlMaster=auto -o ControlPath={MUX_DIR}/{tag}-%C -o ControlPersist={MUX_PERSIST_S}"
                " -o ServerAliveInterval=15 -o ServerAliveCountMax=2")
    return cmd


def mux_on():
    if time.time() < _mux["off_until"]:
        return False
    try:
        os.makedirs(MUX_DIR, mode=0o700, exist_ok=True)
        return True
    except OSError:
        return False


def git_run(args, cwd, key, tag, inp=None, timeout=120, text=False):
    """One git call with a key: over the key's shared SSH connection, and - when that fails like a connection does - once
    more on a connection of its own. -> the finished process (its return code is the caller's to judge)."""
    r = None
    net = any(a in ("fetch", "push", "clone", "ls-remote") for a in args[:4])   # the calls that talk to GitHub at all
    for shared in (True, False):
        use = shared and net and mux_on()
        if shared and not use:
            continue
        env = dict(os.environ, GIT_TERMINAL_PROMPT="0", GIT_SSH_COMMAND=ssh_command(key, tag, use))
        try:
            r = subprocess.run(["git", *args], cwd=cwd, input=inp, capture_output=True, text=text, env=env, timeout=timeout)
            err = r.stderr if text else r.stderr.decode("utf-8", "replace")
            lost = r.returncode != 0 and bool(_MUX_ERR.search(err)) and not _NOT_MUX.search(err)
        except subprocess.TimeoutExpired:
            if not use:
                raise
            err, lost = "no answer in time", True
        if not use:
            return r
        if not lost:
            if r.returncode == 0:
                _mux["fails"] = 0
                if not _mux["said"]:
                    _mux["said"] = True
                    log("Scans: the git calls share one SSH connection per key now (a tenth of the time of a new one each)")
            return r
        _mux["fails"] += 1                                   # the shared connection let this call down: rest it, drop its socket,
        rest = MUX_REST_S if _mux["fails"] < 3 else 86400    # and make the call again on a connection of its own
        _mux["off_until"] = time.time() + rest
        try:
            for f in os.listdir(MUX_DIR):
                if f.startswith(tag + "-"):
                    os.remove(os.path.join(MUX_DIR, f))
        except OSError:
            pass
        log(f"Scans: a git call over the shared SSH connection failed ({' '.join(str(err).split())[:140]}); each call opens its own again "
            f"for {'a day' if rest > MUX_REST_S else f'{MUX_REST_S // 60} minutes'}")
    return r


def sr_git(*args, cwd=None, check=True, timeout=120):
    r = git_run(list(args), cwd or SR_CHECKOUT, SR_KEY, "sr", timeout=timeout, text=True)
    if check and r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args[:2])}: {r.stderr.strip()[:300]}")
    return r


def sr_pub(v):
    """This machine's read-only key for scan-results (made on the first run; the private half never leaves this
    machine). Its public half is kept in v["sr_pub"] for the website, which shows it while the key is not let in."""
    if not os.path.exists(SR_KEY):
        if DRY_RUN:
            return None
        try:
            os.makedirs(os.path.dirname(SR_KEY), exist_ok=True)
            r = subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-C", "pokemon-collector, read only: driftcodedev/scan-results",
                                "-f", SR_KEY], capture_output=True, text=True, timeout=60)
            if r.returncode != 0:
                raise RuntimeError(r.stderr.strip()[:200])
            log(f"Scans: made this machine's read-only key for scan-results; its public half: {open(SR_KEY + '.pub').read().strip()}")
        except Exception as e:
            if time.time() - _sr["err_logged"] > 3600:
                _sr["err_logged"] = time.time()
                log(f"Scans: could not make the key for scan-results ({str(e)[:200]})")
            return None
    try:
        v["sr_pub"] = open(SR_KEY + ".pub", encoding="utf-8").read().strip()
    except OSError:
        return None
    return v["sr_pub"]


# ONE FOLDER AT A TIME, NOTHING ELSE (2026-11-17): scan-results also holds cardladder/ now - Brett's reads of the Card
# Ladder certs, ~100,000 files - and a checkout, sparse or not, downloads every folder's listing on each fetch (git
# sends all the trees). So the repository here is a bare, tree-less partial clone (--filter=tree:0): a fetch brings
# the commit alone; the root's listing, the one folder's listing and that folder's new files are then fetched BY ID,
# each alone (sr_get - an object asked for by id comes without what it points to). Never let git fetch a missing tree
# on its own: its automatic fetch asks for every tree under it (that is how cardladder/'s listing came along).
_SR_GET = ["-c", "fetch.negotiationAlgorithm=noop", "fetch", "-q", "--no-tags", "--no-write-fetch-head", "--recurse-submodules=no",
           "--filter=tree:0", "--stdin", "origin"]


def sr_run(args, cwd, inp=None, timeout=300):
    """git with this machine's scan-results key, raw bytes in and out."""
    r = git_run(list(args), cwd, SR_KEY, "sr", inp=inp, timeout=timeout)
    if r.returncode != 0:
        raise RuntimeError(f"git {' '.join(a for a in args[:4] if not a.startswith('-c'))}: {r.stderr.decode('utf-8', 'replace').strip()[:300]}")
    return r.stdout


def sr_get(repo, ids, chunk=5000):
    """Fetch these objects by id, each alone (a tree without its subtrees, a file)."""
    ids = [i for i in dict.fromkeys(ids) if i]
    for n in range(0, len(ids), chunk):
        sr_run(_SR_GET, repo, inp=("\n".join(ids[n:n + chunk]) + "\n").encode(), timeout=900)


def sr_folder(repo, rev, folder):
    """{file name: blob id} of one top-level folder of the commit rev (its listing fetched alone; {} when it has none)."""
    root = re.search(rb"^tree ([0-9a-f]{40})", sr_run(["cat-file", "commit", rev], repo), re.M)
    if not root:
        return {}
    root = root.group(1).decode()
    sr_get(repo, [root])
    sub = None
    for ent in sr_run(["ls-tree", "-z", root], repo).split(b"\0"):
        meta, _, path = ent.partition(b"\t")
        if path.decode("utf-8", "replace") == folder and meta.split()[1:2] == [b"tree"]:
            sub = meta.split()[2].decode()
    if not sub:
        return {}
    sr_get(repo, [sub])
    out = {}
    for ent in sr_run(["ls-tree", "-z", sub], repo).split(b"\0"):
        meta, _, path = ent.partition(b"\t")
        parts = meta.split()
        if len(parts) == 3 and parts[1] == b"blob":
            out[path.decode("utf-8", "replace")] = parts[2].decode()
    return out


def sr_blobs(repo, ids):
    """{blob id: bytes}: the files' contents, fetched in one go (a chunk at a time) and read back with cat-file."""
    ids = [i for i in dict.fromkeys(ids) if i]
    if not ids:
        return {}
    sr_get(repo, ids)
    raw, out, i = sr_run(["cat-file", "--batch"], repo, inp=("\n".join(ids) + "\n").encode(), timeout=900), {}, 0
    while i < len(raw):
        j = raw.index(b"\n", i)
        head = raw[i:j].split()
        if len(head) != 3:                                   # "<id> missing"
            i = j + 1
            continue
        size = int(head[2])
        out[head[0].decode()] = raw[j + 1:j + 1 + size]
        i = j + 1 + size + 1
    return out


def sr_repo(repo, fresh=False):
    """The bare, tree-less clone of scan-results at repo, fetched now -> the commit to read ("HEAD" right after a clone,
    else FETCH_HEAD). The one commit is replaced on every save (Brett), so: never a pull, and now and then a fresh clone."""
    if fresh or not os.path.isfile(os.path.join(repo, "HEAD")) or os.path.isdir(os.path.join(repo, ".git")):
        shutil.rmtree(repo, ignore_errors=True)              # (also the sparse checkout the reads used before 2026-11-17)
        os.makedirs(os.path.dirname(repo), exist_ok=True)
        sr_run(["clone", "-q", "--bare", "--depth", "1", "--filter=tree:0", "--single-branch", SR_REMOTE, repo], os.path.dirname(repo))
        return "HEAD"
    try:
        if sr_run(["config", "--get", "remote.origin.url"], repo).decode().strip() != SR_REMOTE:   # a clone from before the rename
            sr_run(["remote", "set-url", "origin", SR_REMOTE], repo)                        # BrettS600 -> driftcodedev
    except Exception:
        pass
    sr_run(["fetch", "-q", "--depth", "1", "--filter=tree:0", "origin", "main"], repo, timeout=120)
    return "FETCH_HEAD"


def _sr_fetch():
    """(its own thread) Fetch scan-results and read the files of scans/ not read before. -> _sr["out"]: {grader:cert: read}.
    Only scans/'s listing and its new files are ever fetched (ONE FOLDER AT A TIME, above)."""
    try:
        _sr["n"] = _sr.get("n", 0) + 1
        rev = sr_repo(SR_CHECKOUT, fresh=_sr["n"] % 2000 == 0)
        head = sr_run(["rev-parse", rev], SR_CHECKOUT).decode().strip()
        if head and head == _sr["head"]:                     # the commit read last (every save replaces it): nothing new,
            _sr["out"] = {}                                  # and no listing is asked for - one connection, not four
            return
        files = {n: b for n, b in sr_folder(SR_CHECKOUT, rev, SR_DIR).items() if n.endswith(".json") and n not in _sr["seen"]}
        got, out, stamps = sr_blobs(SR_CHECKOUT, files.values()), {}, []
        for name in sorted(files):
            if files[name] not in got:
                head = None                                  # a file that did not come: this commit is looked at again
                continue
            _sr["seen"][name] = 1
            m = re.search(r"_(\d{12,14})\.json$", name)      # when the reader saved it (for the log's timing)
            if m:
                stamps.append(int(m.group(1)) / 1000)
            try:
                rd = parse_read(json.loads(got[files[name]].decode("utf-8")), name)
            except (UnicodeDecodeError, ValueError):
                continue
            if rd:
                k = rd["g"] + ":" + rd["c"]
                if k not in out or rd["at"] >= out[k]["at"]:
                    if k in out:
                        keep_pictures(rd, out[k])
                    out[k] = rd
                else:
                    keep_pictures(out[k], rd)
        _sr["ft"] = (min(stamps), max(stamps)) if stamps else None
        _sr["head"] = head
        _sr["out"] = out
    except Exception as e:
        _sr["err"] = str(e)[:300]


def reads_tick(v, idx=None):
    """Settle the last fetch of scan-results (new reads into v["scan_reads"], matched with the site's index idx), match
    every read again when the index changed, then start the next fetch once SR_EVERY_S has passed - SR_HOT_S while reads
    are expected (hot). Returns (the keys whose read changed, True when every read was matched again)."""
    changed, full = [], False
    reads = v.setdefault("scan_reads", {})
    picks = v.get("name_picks") or {}
    laned, lst = lane_take() if not DRY_RUN else ({}, [])    # THE DIRECT LANE: what the reader posted to the door, every step
    for k, rd in laned.items():
        old = reads.get(k)
        if old is None or rd["at"] > old.get("at", ""):
            keep_pictures(rd, old)
            rd["m"] = match(rd, idx, picks)
            reads[k] = rd
            changed.append(k)
        _hot["wait"].pop(k, None)
    if changed:
        now = time.time()
        log(f"Scans: {len(changed)} new read(s) by the direct lane"
            + (f" - saved {max(0, now - max(lst)):.0f} s ago" if lst and now - min(lst) < 3600 and max(lst) - now < 60 else ""))
        if _hot["wait"]:
            _hot["until"] = max(_hot["until"], now + 60)
    th = _sr["thread"]
    if th is not None and th.is_alive():
        return changed, full
    if _sr["out"] is not None:
        out, _sr["out"] = _sr["out"], None
        ft, _sr["ft"] = _sr["ft"], None
        fresh = []
        for k, rd in out.items():
            old = reads.get(k)
            if old is None or rd["at"] > old.get("at", "") or (rd["at"] == old.get("at") and (    # (the same read, parsed by newer
                    rd.get("wk2") != old.get("wk2") or rd.get("spec") != old.get("spec") or rd.get("pid") != old.get("pid"))):   # code: CGC's second line, the graders' numbers)
                keep_pictures(rd, old)
                reads[k] = rd
                changed.append(k)
                fresh.append(k)
            _hot["wait"].pop(k, None)                        # (a read that came, new or not: no longer waited for)
        if not v.get("sr_ok"):
            log(f"Scans: scan-results is read ({len(reads)} slab read(s) on file)")
        v["sr_ok"], v["sr_err"] = True, ""
        _sr["errs"] = 0
        if fresh:
            now = time.time()
            ago = "" if not ft or now - ft[0] > 3600 or ft[1] - now > 60 else \
                f" - saved {max(0, now - ft[1]):.0f} s ago" if ft[1] - ft[0] < 1.5 else f" - saved {max(0, now - ft[1]):.0f} to {max(0, now - ft[0]):.0f} s ago"
            log(f"Scans: {len(fresh)} new read(s) from scan-results{ago}")
            if _hot["wait"]:                                 # reads are coming in: the rest are waited for a little longer
                _hot["until"] = max(_hot["until"], now + 60)
    if _sr["err"]:
        err, _sr["err"] = _sr["err"], None
        v["sr_ok"] = False
        v["sr_err"] = "the key is not let in yet" if re.search(r"Permission denied|not found|Could not read from remote", err, re.I) else err[:200]
        _sr["errs"] += 1                                     # (while reads are expected a failed look is tried again soon - three times)
        _sr["next"] = time.time() + (SR_RETRY_HOT_S if hot() and _sr["errs"] <= 3 else SR_RETRY_S)
        if time.time() - _sr["err_logged"] > 3600:
            _sr["err_logged"] = time.time()
            log(f"Scans: scan-results could not be read ({err[:200]}) - "
                + ("add this machine's public key to driftcodedev/scan-results as a read-only deploy key" if v["sr_err"].startswith("the key") else "next try in a while"))
    stamp = (idx or {}).get("t") if idx else None
    if stamp is not None and stamp != v.get("sr_idx_t"):     # a new index: every read is matched again, and the ones whose
        v["sr_idx_t"] = stamp                                # card changed go out like new reads (the phone turns the slab
        full, fresh = True, set(changed)                     # into its card by itself - 2026-12-21, the names by the listing)
        for k, rd in reads.items():
            rd["wk"] = words_key(rd["g"], rd.get("nm"), rd.get("st"), rd.get("no"), rd.get("vr"), rd.get("yr"), rd.get("lg"))
            if rd.get("vr2"):
                rd["wk2"] = words_key(rd["g"], rd.get("nm"), rd.get("st"), rd.get("no"), f"{rd.get('vr') or ''} {rd['vr2']}", rd.get("yr"), rd.get("lg"))
            m, was = match(rd, idx, picks), rd.get("m") or {}
            if k not in fresh and (m.get("cid"), m.get("gk"), m.get("why"), m.get("alt"), m.get("sh"), m.get("nu")) != (
                    was.get("cid"), was.get("gk"), was.get("why"), was.get("alt"), was.get("sh"), was.get("nu")):
                changed.append(k)                            # (the card, the grade or the reason - not merely how it was found)
            rd["m"] = m
        if len(changed) > len(fresh):
            log(f"Scans: the site's new match index changes the card of {len(changed) - len(fresh)} read(s) on file")
        nall = [(rd.get("m") or {}).get("nu") for rd in reads.values() if rd.get("spec") or rd.get("pid")]
        if nall:                                             # the reads that carry the grader's own number, against this index
            log(f"Scans: {len(nall)} read(s) on file carry the grader's own card number - {nall.count(1)} agree with the name, "
                f"{nall.count(2)} found the card, {nall.count(3)} name another card than the name, {sum(1 for x in nall if not x)} not in the index")
    else:
        for k in changed:
            reads[k]["m"] = match(reads[k], idx, picks)
    nus = [(reads[k].get("m") or {}).get("nu") for k in changed if k in reads]
    if any(nus) and not full:                                # the graders' own numbers on the reads that just came
        log(f"Scans: the grader's own card number on {sum(1 for x in nus if x)} of these {len(nus)} read(s) - "
            f"{nus.count(1)} agree with the name, {nus.count(2)} found the card, {nus.count(3)} name another card than the name (asked on the phone)")
    if DRY_RUN or time.time() < _sr["next"]:
        return changed, full
    if not sr_pub(v):
        return changed, full
    _sr["next"] = time.time() + (SR_HOT_S if hot() else SR_EVERY_S)
    _sr["thread"] = threading.Thread(target=_sr_fetch, daemon=True)
    _sr["thread"].start()
    return changed, full


# ---------------- 3. the write itself (in its own thread) ----------------
def git(*args, cwd=None, check=True, timeout=120):
    r = git_run(list(args), cwd or CHECKOUT, KEY, "cd", timeout=timeout, text=True)
    if check and r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args[:3])}: {r.stderr.strip()[:300]}")
    return r

# THE START SIGNAL WHILE SLABS ARRIVE IN A STREAM (2026-12-21). The phone sends slabs while the camera is still on now, so
# scans.csv is written every couple of seconds during a table. Brett (from his other chat, whose reader this starts):
# "Once the reader is open it checks scans.csv itself every 1-2 seconds and opens new links straight away ... A start
# signal that arrives while it is open just waits in line; GitHub keeps only the newest one waiting and drops the older
# ones, so several a minute do no harm. Keep sending the signal with each batch (or at most once a minute, either
# works). It only matters when no reader is open." So: a signal with a write, unless one went out in the last
# SIGNAL_EVERY_S - then ONE more as soon as that time is over (signal_due, from flush), so the last slabs written always
# have a signal at or after them. At most a dozen a minute; nothing else about the signal changed.
_sig = {"last": 0.0, "due": 0, "thread": None}


def signal(n):
    """(push's thread) n new links were written: the start signal now, or - one went out a moment ago - shortly."""
    if time.time() - _sig["last"] >= SIGNAL_EVERY_S:
        _sig["last"] = time.time()
        start_scan_run(n)
    else:
        _sig["due"] += n


def signal_due():
    """(flush, every step) The signal that was held back, once SIGNAL_EVERY_S has passed since the last one."""
    th = _sig["thread"]
    if not _sig["due"] or time.time() - _sig["last"] < SIGNAL_EVERY_S or (th is not None and th.is_alive()):
        return
    n, _sig["due"], _sig["last"] = _sig["due"], 0, time.time()
    _sig["thread"] = threading.Thread(target=start_scan_run, args=(n,), daemon=True)
    _sig["thread"].start()


def start_scan_run(n):
    """Tells driftcodedev/scrap to open the new scans now. Only "start" is sent - scrap reads scans.csv itself.
    A failure is only logged: the push already worked, and scrap also checks scans.csv on its own."""
    try:
        if not os.path.exists(RUN_KEY):
            if time.time() - _run.get("run_key_logged", 0) > 3600:
                _run["run_key_logged"] = time.time()
                log(f"Scans: scrap's run key ({RUN_KEY}) is not on this machine yet - the new scans wait for scrap's own check")
            return
        token = open(RUN_KEY, encoding="utf-8").read().strip()
        req = urllib.request.Request(RUN_URL, data=json.dumps({"ref": "main"}).encode(), method="POST", headers={
            "Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "pokemon-collector"})
        with urllib.request.urlopen(req, timeout=20) as r:
            status = r.status
        log(f"Scans: asked scrap to open the {n} new slab link(s)" if status == 204 else
            f"Scans: scrap answered {status} to the start signal")
    except Exception as e:
        log(f"Scans: couldn't start scrap's run ({str(e)[:200]}); scrap's own check will pick the scans up")

def push(snap, check=False, clr=0, since=None):
    """Add the slabs not yet in scans.csv (the Cert ID header first if the file has none), commit, push to card-data's
    main - from the top again when someone else pushed in between (the other card-data writers pull --rebase too). check
    (once a start): with nothing to add, a dry-run push proves the key may write. clr (the time of a Start a new show):
    the file is emptied first - the header, then only snap. since: when the oldest of these slabs reached this machine
    (the log says how long the write took). The first try goes on top of the main this checkout last saw, with no fetch
    (2026-12-21: one connection less, about a second); card-data refuses it when someone else pushed since, and the
    usual fetch-and-write-again follows."""
    try:
        if not os.path.isdir(os.path.join(CHECKOUT, ".git")):
            shutil.rmtree(CHECKOUT, ignore_errors=True)
            git("clone", "-q", "--depth", "1", "--filter=blob:none", "--sparse", "--branch", "main", REMOTE, CHECKOUT, cwd=DATA, timeout=300)
            git("sparse-checkout", "set", "data/scans")
            git("config", "user.name", "pokemon-collector")
            git("config", "user.email", "collector@users.noreply.github.com")
        if git("config", "--get", "remote.origin.url", check=False).stdout.strip() != REMOTE:   # a clone made before the account was
            git("remote", "set-url", "origin", REMOTE)       # renamed BrettS600 -> driftcodedev (2026-11-23)
        path = os.path.join(CHECKOUT, FILE)
        for attempt in range(4):
            fetched = bool(attempt) or not _run.get("fresh")  # (fresh: this checkout is the main it last fetched or pushed)
            if fetched:
                git("fetch", "-q", "--depth", "1", "origin", "main", timeout=300)
                git("reset", "-q", "--hard", "FETCH_HEAD")
                _run["fresh"] = True
            old = open(path, encoding="utf-8").read() if os.path.exists(path) else ""
            gone = len(slabs_in(old)) if clr else 0
            if clr:
                old = HEADER + "\n"                          # Start a new show: the file starts over
            have = slabs_in(old)
            new = []
            for x in snap:
                for k in sorted(slabs_in(x)):
                    if k not in have:
                        have.add(k)
                        new.append(k)
            lines = old.splitlines()
            head = not lines or lines[0].strip().lstrip(chr(0xFEFF)) != HEADER
            if not new and not head and not clr:
                if not fetched:                              # "nothing to add" is only said of the file as it is on card-data now
                    _run["fresh"] = False
                    continue
                if check:
                    git("push", "--dry-run", "-q", "origin", "HEAD:main", timeout=300)
                    log(f"Scans: card-data's key works (read and write); {FILE} is ready ({len(have)} slab(s) in it)")
                _run["added"], _run["done"] = 0, list(snap)
                return
            body = old if not old or old.endswith("\n") else old + "\n"
            if head:
                body = HEADER + "\n" + body
            body += "".join(row(g, c) + "\n" for g, c in new)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8", newline="\n") as f:
                f.write(body)
            git("add", FILE)
            msg = (f"scans: Start a new show - the {gone} link(s) of the last show erased" + (f", {len(new)} new" if new else "")) if clr else \
                f"scans: {len(new)} slab link(s) from Slab Show Scanner" if new else "scans: the Cert ID header (links.csv's format)"
            if git("diff", "--cached", "--quiet", check=False).returncode == 0:     # the same text: nothing to commit
                _run["added"], _run["done"], _run["cleared"] = 0, list(snap), (clr or None)
                return
            git("commit", "-q", "-m", msg)
            if git("push", "-q", "origin", "HEAD:main", check=False, timeout=300).returncode == 0:
                _run["added"], _run["done"] = len(new), list(snap)
                if clr:
                    _run["cleared"] = clr
                took = f", {time.time() - since:.0f} s after they reached this machine" if since and new and time.time() - since < 3600 else ""
                log((f"Scans: Start a new show - {FILE} emptied ({gone} link(s) of the last show erased)" + (f", {len(new)} new slab link(s) written" if new else "")) if clr else
                    f"Scans: {len(new)} slab link(s) added to card-data {FILE} ({len(have)} in the file{took})" if new else
                    f"Scans: card-data's key works (read and write); the Cert ID header is in {FILE}")
                if new:
                    signal(len(new))
                return
            _run["fresh"] = False                            # someone else pushed in between: fetch, write again
        raise RuntimeError("card-data refused the push three times")
    except Exception as e:
        _run["fresh"] = False
        _run["err"] = str(e)[:300]


# ---------------- 5. THE FAST PATH: the scans' own thread (2026-12-21; the docstring has the why and the numbers) ----------------
# What the thread owns of the scans' state; fast_sync() copies exactly these into the collector's state.
SCAN_KEYS = ("scan_q", "scan_gen", "scan_clear", "scan_clear_t", "scan_cleared_t", "scan_cleared_sent", "scan_n", "scan_t",
             "scan_reads", "sr_ok", "sr_err", "sr_pub", "sr_idx_t", "sr_rev", "scan_msg_t", "scan_door", "name_picks")
EBAY = None                      # cert_ebay.take: the phone's "is this slab on eBay?" asks, handed over as they are read (2026-12-22)
_fast = {"thread": None, "sv": None, "beat": 0.0, "err_logged": 0.0, "steps": 0, "inbox": []}


def fast_start(v, door, channel, idx, post):
    """Start the scans' thread (once; never in a dry run). v: the collector's state["vps"] - the thread starts from a
    copy of its scans keys and never touches v again. door(topic, since) -> the door's new lines for a topic (None when
    it does not answer); channel() -> (topic, key) of the signed channel; idx() -> the site's scan-match index (or None);
    post(kind, items=None, **extra): one message for the phone and the website on the scan topic."""
    if DRY_RUN or _fast["thread"] is not None:
        return False
    sv = {k: copy.deepcopy(v[k]) for k in SCAN_KEYS if k in v}
    # only messages newer than the newest scan / erase already acted on are taken (the phone's own clock, as before) ...
    sv.setdefault("scan_msg_t", max(v.get("scan_t", 0) or 0, v.get("scan_clear_t", 0) or 0))
    # ... starting in the door where the main loop last read (the first start), then at its own place
    sv.setdefault("scan_door", v.get("door_since") or "12h")
    _fast.update(sv=sv, door=door, channel=channel, idx=idx, post=post, beat=time.time())
    _fast["thread"] = threading.Thread(target=_fast_loop, daemon=True, name="scans-fast")
    _fast["thread"].start()
    log(f"Scans: the fast path is on - the phone's scans, scans.csv and the reads are looked at every {FAST_STEP_S:g} s "
        f"(scan-results every {SR_HOT_S} s while reads are expected, else every {SR_EVERY_S} s); the direct lane is "
        + ("on" if lane_on() else "off (no key yet: door.py --lane-key)"))
    return True


def fast_alive():
    th = _fast["thread"]
    return th is not None and th.is_alive()


def fast_take(msg, t):
    """A scan message that reached the main loop some other way than the door (ntfy, from an app of before the door): handed
    to the thread, which takes it at its next step - checked there against the newest one acted on, like the door's."""
    with LOCK:
        _fast["inbox"].append((msg, int(t), time.time()))


def fast_sync(v):
    """(the collector's main loop: at each fast tick and before each save) The scans' state as the thread has it now,
    copied into the collector's state - for the state file and for scan.bin. True when the thread runs."""
    if not fast_alive():
        return False
    with LOCK:
        snap = {k: copy.deepcopy(x) for k, x in _fast["sv"].items() if k in SCAN_KEYS}
    for k in SCAN_KEYS:
        if k in snap:
            v[k] = snap[k]
        else:
            v.pop(k, None)
    if time.time() - _fast["beat"] > 300 and time.time() - _fast["err_logged"] > 3600:   # (every call in it has a time limit: never seen)
        _fast["err_logged"] = time.time()
        log(f"Scans: the fast path has not moved for {time.time() - _fast['beat']:.0f} s")
    return True


def _fast_loop():
    while True:
        t0 = time.time()
        try:
            _fast_step()
        except Exception as e:
            if time.time() - _fast["err_logged"] > 600:
                _fast["err_logged"] = time.time()
                log(f"Scans: a step of the fast path failed ({type(e).__name__}: {str(e)[:200]}); it goes on")
        _fast["beat"] = time.time()
        time.sleep(max(0.1, FAST_STEP_S - (time.time() - t0)))


def _fast_step():
    """One look: the phone's new scan messages (the door), scans.csv, the reads; then what changed goes out. Everything
    that waits on the network happens outside the lock, so fast_sync() never waits for more than a few milliseconds."""
    sv = _fast["sv"]
    _fast["steps"] += 1
    topic, key = _fast["channel"]()
    lines = _fast["door"](topic, sv.get("scan_door")) or []
    idx = _fast["idx"]()
    posts, tapped = [], []
    with LOCK:
        got, _fast["inbox"] = list(_fast["inbox"]), []       # (fast_take: signed and read by the main loop already)
        for line in lines:
            try:
                ev = json.loads(line)
                if ev.get("event") != "message":
                    continue
                sv["scan_door"] = ev["id"]
                env = json.loads(ev["message"])
                if not isinstance(env, dict) or "m" not in env:
                    continue
                if not hmac.compare_digest(hmac.new(key, env["m"].encode(), "sha256").hexdigest(), str(env.get("s"))):
                    continue
                msg = json.loads(env["m"])
                got.append((msg, int(msg["t"]), ev.get("time")))
            except Exception:
                continue
        for msg, t, at in got:
            kind = msg.get("type")
            if kind == "ebay" and EBAY is not None:          # the eBay check has a queue, a clock and threads of its own (cert_ebay.py)
                EBAY(msg, t)
                continue
            if kind not in ("scan", "scan_clear", "npick"):  # everything else on the channel is the main loop's
                continue
            if t <= sv.get("scan_msg_t", 0) or abs(time.time() * 1000 - t) > 24 * 3600 * 1000:
                continue
            sv["scan_msg_t"] = t
            if kind == "scan":
                record(sv, msg, t, at=at)
            elif kind == "npick":                            # the tap screen: which listing a name is (pick())
                tapped += pick(sv, msg, t, idx)
            else:
                clear(sv, msg, t)
        flush(sv)
        changed, full = reads_tick(sv, idx)
        changed += [k for k in tapped if k not in changed]
        reads = sv.get("scan_reads") or {}
        if changed:
            sv["sr_rev"] = sv.get("sr_rev", 0) + 1
            if len(changed) <= 100:                          # more at once (a new index, the first look after a start) go by file only
                posts.append(("reads", [compact(reads[k]) for k in changed if k in reads], {}))
        if sv.get("scan_cleared_t", 0) and sv.get("scan_cleared_t") != sv.get("scan_cleared_sent"):
            sv["scan_cleared_sent"] = sv["scan_cleared_t"]
            posts.append(("cleared", None, {"asked": sv.get("scan_clear_t", 0), "done": sv["scan_cleared_t"]}))
    for kind, items, extra in posts:
        _fast["post"](kind, items, **extra)
