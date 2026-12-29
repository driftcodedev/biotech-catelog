"""
clreads.py  -  the cl-reader extension's reads: scan-results/cl -> card-data's branch cl-inbox, every ten minutes.

Brett, 2026-12-28: the nightly Card Ladder run in his Chrome is paused ("now we're going to be doing it a different way").
Another chat of his opens the pages of card-data data/cl/cl.csv; the cl-reader extension (card-data data/cl/cl-reader)
keeps what each page holds as one record, and that chat leaves each record as one file in driftcodedev/scan-results,
folder cl/ (<record name>_<upload ms>.json, 40 - 750 KB). Asked whether to build "the daily step that takes the reads
from scan-results -> cl/ into card-data, so the app's prices update. That means reading that folder regularly, which
needs your OK": "yes please proceed with all that". This is the first half of that step; the second is card-data
tools/clingest/cl_reads.py, in the hourly Card Ladder ingest.

WHY IT GOES THROUGH HERE: this machine already holds a read-only key for scan-results (scans.SR_KEY) and card-data's own
deploy key (scans.KEY); card-data's ingest on GitHub has neither a key for scan-results nor a way to get one without
Brett. So the files are PASSED ON, as they are, and everything that reads them stays in card-data.

WHAT A PASS DOES (its own thread, started by tick() from collector.py's fast tick, every EVERY_S)
  1. Receipts first. card-data's ingest lists every file it took in data/cardladder/reads/<YYYY-MM>/reads_<run>.csv on
     main. A file with a row there is taken: it leaves the waiting list. (A bare, tree-less clone of card-data of its
     own, ACKS: the commit, the five folder listings down to this month's and last month's receipts and the receipts
     not read yet are fetched BY ID, each alone - never the rest of card-data.)
  2. New files. scan-results' cl/ ALONE is fetched (scans.sr_repo / sr_folder / sr_get: a bare, tree-less clone of
     its own, SR_REPO; the listing, then the files not seen before, by id - nothing of any other folder). Each new
     file's bytes are copied into BOX, a small bare repository here, as a git object. Nothing in scan-results is ever
     changed (the key is read-only).
  3. The branch. BOX's one commit = README.md + reads/<every file waiting>, pushed with --force to card-data's branch
     cl-inbox (only this machine writes it; the push sends only the files the branch did not hold yet). When taken
     files left or new ones came, the commit is made anew; what it no longer holds is pruned from BOX at once.
  So a file sits in BOX and on the branch from the pass that sees it until the pass that sees its receipt - an hour or
  so (GitHub runs the hourly ingest late at times) - and nothing piles up here: SR_REPO and ACKS are made anew when
  they outgrow FRESH_MB / ACKS_MB (git never prunes a partial clone's fetched objects), and BOX stops taking new files
  at BOX_MB (they stay in scan-results until card-data has taken what the box holds).

THE BRANCH IS ALSO THIS MACHINE'S SIGN OF LIFE (2026-12-29). The reader's chat deletes a file from scan-results/cl 7
days after it was written, filed or not, and pauses that when card-data's cl.csv has not been made again for 3 nights -
so cl.csv must only be made again while the reads are getting through. card-data cannot see scan-results; it can see
this branch. So a pass that went through whole (scan-results listed, the receipts read, the new files in the box) makes
the branch's commit anew at least every HEART_S, also when nothing changed: the commit's date says "the relay ran and
could push". card-data's list maker (tools/cl/cl_daily.py filing()) leaves cl.csv as it is when that date is over a day
old or a file has sat on the branch too long. A pass that fails makes no commit.

NOTHING IS DROPPED UNTAKEN: a file leaves the branch only on its receipt. card-data offline, the ingest failing for
days: the files wait (in BOX and on the branch). This machine's notes lost (STATE): every file still in scan-results/cl
is passed on again, and card-data says "again" for the ones it has a row for.

THE LOG IS PUBLIC: counts only - never a file's name (an error's text has them taken out, _clean).

State: HOME/state.json (the waiting files, the names done, the receipts read; not in the collector's own state - it can
hold tens of thousands of names). v["clr"]: the last pass in a few numbers. collector.py uses tick(); it sets
scans.log / scans.DRY_RUN (shared). Nothing here runs on its own.
"""
import csv
import io
import json
import os
import re
import shutil
import subprocess
import threading
import time

import scans

DIR = "cl"                                                              # the one folder of scan-results read here
HOME = os.path.join(scans.DATA, "clreads")
SR_REPO = os.path.join(scans.DATA, "scan-results-cl")                   # its own bare, tree-less clone of scan-results
BOX = os.path.join(HOME, "box.git")                                     # the files waiting, as git objects; its commit is the branch
ACKS = os.path.join(HOME, "card-data-reads.git")                        # card-data, bare and tree-less: the receipts only
STATE = os.path.join(HOME, "state.json")
BRANCH = "cl-inbox"
CD_PATH = ("data", "cardladder", "reads")                               # where card-data keeps its receipts, under <YYYY-MM>/
EVERY_S = 600                    # a pass this often
RETRY_S = 900                    # after a failed pass
BATCH_N = 20                     # files fetched from scan-results at a time
PUSH_N, PUSH_BYTES = 150, 60e6   # ... and pushed to the branch in parts of this many files / bytes
PASS_N = 900                     # files passed on in one pass at most (the rest ten minutes later)
MAX_FILE = 8e6                   # a record is 0.75 MB at most (a page of 10,000 sales): anything far over is not one
FRESH_RUNS = 144                 # a fresh clone of scan-results once a day (its one commit is replaced on every save) ...
FRESH_MB = 300                   # ... and whenever the files fetched into it pass this
ACKS_MB = 100
HEART_S = 6 * 3600               # the branch's commit is made anew this often though nothing changed (the sign of life)
BOX_MB = 1500                    # the box at this size (card-data has taken nothing for days): no new file is fetched until it has
_FILE = re.compile(r"^[A-Za-z0-9_-]{1,200}\.json$")
_MONTH = re.compile(r"^\d{4}-\d{2}$")
_RECEIPT = re.compile(r"^reads_[0-9T:-]{1,40}\.csv$")
_NAMEISH = re.compile(r"[A-Za-z0-9-]{3,}_\d{8}-\d{6}-\d{3}-[a-z0-9]{4}(_\d+)?(\.json)?")
README = (b"# cl-inbox\n\nA drop box, not part of main. `reads/` holds the cl-reader extension's reads that card-data's hourly ingest has\n"
          b"not taken yet (tools/clingest/cl_reads.py on main; how it works: data/cardladder/README.md, \"The cl-reader reads\").\n"
          b"The collector (biotech-catelog clreads.py) replaces this branch's one commit every ten minutes: new files in, taken\n"
          b"files out. Nothing else writes here.\n")

_run = {"thread": None, "res": None, "err": None, "next": 0.0, "n": 0, "said": "", "said_t": 0.0}


def _clean(text):
    """An error's text for the public log: file names taken out."""
    return _NAMEISH.sub("<file>", " ".join(str(text).split()))[:300]


def tick(v):
    """Called every few seconds by collector.py: settle a finished pass, start the next one when it is due."""
    st = v.setdefault("clr", {})
    th = _run["thread"]
    if th is not None and th.is_alive():
        return
    if _run["res"] is not None:
        res, _run["res"] = _run["res"], None
        st.update(t=int(time.time()), wait=res["wait"], passed=res["passed"], taken=res["taken"], err="")
        _run["said"] = ""
        if res["new"] or res["acked"] or res["skipped"] or res["more"]:
            scans.log(f"CL reads: {res['new']:,} new read(s) from scan-results/{DIR} passed on to card-data's {BRANCH} branch; "
                      f"{res['acked']:,} taken there since the last look; {res['wait']:,} waiting ({res['passed']:,} passed on and "
                      f"{res['taken']:,} taken in all)"
                      + (f"; {res['skipped']:,} file(s) too big to be a read left where they are" if res["skipped"] else "")
                      + (f"; {res['more']:,} more wait in scan-results - the box here is full, card-data has not taken what it holds"
                         if res.get("full") else f"; {res['more']:,} more at the next pass" if res["more"] else ""))
    if _run["err"]:
        err, _run["err"] = _run["err"], None
        st["err"] = err
        _run["next"] = time.time() + RETRY_S
        if err != _run["said"] or time.time() - _run["said_t"] > 3600:   # the same failure is said once an hour
            _run["said"], _run["said_t"] = err, time.time()
            scans.log(f"CL reads: the pass failed ({err}) - next try in {RETRY_S // 60} min; the reads wait")
    if scans.DRY_RUN or time.time() < _run["next"]:
        return
    if not os.path.exists(scans.SR_KEY) or not os.path.exists(scans.KEY):
        return                                               # the keys come with scans.py's own setup (logged there)
    _run["next"] = time.time() + EVERY_S
    _run["n"] += 1
    _run["thread"] = threading.Thread(target=_pass, args=(_run["n"],), daemon=True)
    _run["thread"].start()


# ---------------------------------------------------------------------------------------------------------------- git

def _box(*args, inp=None, timeout=300):
    """git in BOX (never the network) -> its output, stripped."""
    env = dict(os.environ, GIT_AUTHOR_NAME="pokemon-collector", GIT_AUTHOR_EMAIL="collector@users.noreply.github.com",
               GIT_COMMITTER_NAME="pokemon-collector", GIT_COMMITTER_EMAIL="collector@users.noreply.github.com")
    r = subprocess.run(["git", *args], cwd=BOX, input=inp, capture_output=True, env=env, timeout=timeout)
    if r.returncode != 0:
        raise RuntimeError(f"git {args[0]} (box): {r.stderr.decode('utf-8', 'replace').strip()[:300]}")
    return r.stdout.decode("utf-8", "replace").strip()


def _cd(args, cwd, inp=None, timeout=300):
    """git with card-data's deploy key, raw bytes in and out."""
    r = scans.git_run(list(args), cwd, scans.KEY, "cd", inp=inp, timeout=timeout)
    if r.returncode != 0:
        raise RuntimeError(f"git {' '.join(a for a in args[:4] if not a.startswith('-c'))} (card-data): "
                           f"{r.stderr.decode('utf-8', 'replace').strip()[:300]}")
    return r.stdout


def _mb(path):
    n = 0
    for dp, _, fs in os.walk(path):
        for f in fs:
            try:
                n += os.path.getsize(os.path.join(dp, f))
            except OSError:
                pass
    return n / 1e6


def _load():
    try:
        with open(STATE, encoding="utf-8") as fh:
            st = json.load(fh)
    except (OSError, ValueError):
        st = {}
    for k in ("wait", "done", "acks"):
        if not isinstance(st.get(k), dict):
            st[k] = {}
    for k in ("passed", "taken"):
        st[k] = int(st.get(k) or 0)
    return st


def _save(st):
    os.makedirs(HOME, exist_ok=True)
    tmp = STATE + ".new"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(st, fh, separators=(",", ":"))
    os.replace(tmp, STATE)


def _sizes(run, repo, ids):
    """{id: bytes} of the objects a repository holds (an id it lacks is left out)."""
    out = {}
    if not ids:
        return out
    for line in run(["cat-file", "--batch-check"], repo, ("\n".join(ids) + "\n").encode()).decode().splitlines():
        p = line.split()
        if len(p) == 3 and p[2].isdigit():
            out[p[0]] = int(p[2])
    return out


def _entries(run, repo, tree):
    """[(type, id, name)] of a tree that is on hand."""
    out = []
    for ent in run(["ls-tree", "-z", tree], repo).split(b"\0"):
        meta, _, path = ent.partition(b"\t")
        p = meta.split()
        if len(p) == 3:
            out.append((p[1].decode(), p[2].decode(), path.decode("utf-8", "replace")))
    return out


# ------------------------------------------------------------------------------------------------------- the three steps

def _receipts(st):
    """Step 1: the files card-data has taken leave the waiting list. -> how many left."""
    if not st["wait"]:
        return 0
    if _mb(ACKS) > ACKS_MB or not os.path.isfile(os.path.join(ACKS, "HEAD")):
        shutil.rmtree(ACKS, ignore_errors=True)
        _cd(["clone", "-q", "--bare", "--depth", "1", "--filter=tree:0", "--single-branch", "--branch", "main", scans.REMOTE, ACKS], HOME)
        head = _cd(["rev-parse", "HEAD"], ACKS).decode().strip()
    else:
        if _cd(["config", "--get", "remote.origin.url"], ACKS).decode().strip() != scans.REMOTE:
            _cd(["remote", "set-url", "origin", scans.REMOTE], ACKS)
        _cd(["fetch", "-q", "--depth", "1", "--filter=tree:0", "origin", "main"], ACKS, timeout=120)
        head = _cd(["rev-parse", "FETCH_HEAD"], ACKS).decode().strip()
    if head == st.get("cd_head"):
        return 0                                             # card-data's main has not moved: no new receipt

    def get(ids):
        _cd(scans._SR_GET, ACKS, inp=("\n".join(ids) + "\n").encode(), timeout=600)

    run = lambda a, repo, inp=None: _cd(a, repo, inp=inp)
    m = re.search(rb"^tree ([0-9a-f]{40})", _cd(["cat-file", "commit", head], ACKS), re.M)
    tree = m.group(1).decode() if m else None
    for name in CD_PATH:                                     # root -> data -> cardladder -> reads, each listing alone
        if not tree:
            break
        get([tree])
        tree = next((i for t, i, n in _entries(run, ACKS, tree) if t == "tree" and n == name), None)
    files = {}
    if tree:
        get([tree])
        months = sorted((n, i) for t, i, n in _entries(run, ACKS, tree) if t == "tree" and _MONTH.match(n))[-2:]
        if months:
            get([i for _, i in months])
            for mo, i in months:
                for t, b, n in _entries(run, ACKS, i):
                    if t == "blob" and _RECEIPT.match(n):
                        files[mo + "/" + n] = b
    new = {p: b for p, b in files.items() if p not in st["acks"]}
    names = set()
    if new:
        ids = list(dict.fromkeys(new.values()))
        get(ids)
        raw, i = _cd(["cat-file", "--batch"], ACKS, inp=("\n".join(ids) + "\n").encode(), timeout=600), 0
        while i < len(raw):
            j = raw.index(b"\n", i)
            p = raw[i:j].split()
            if len(p) != 3:
                i = j + 1
                continue
            size = int(p[2])
            for r in csv.DictReader(io.StringIO(raw[j + 1:j + 1 + size].decode("utf-8", "replace"))):
                if r.get("file"):
                    names.add(r["file"])
            i = j + 1 + size + 1
    left = [n for n in st["wait"] if n in names]
    for n in left:
        del st["wait"][n]
        st["done"][n] = 1
    st["acks"] = {p: 1 for p in files}                       # (the two months on hand: older receipts are not looked at again)
    st["cd_head"] = head
    st["taken"] += len(left)
    return len(left)


def _push(st):
    """Step 3: the branch = README.md + reads/<every file waiting>. -> True when a commit went out (the files changed, or
    the last commit is HEART_S old: the same files under a new date - the sign of life, see the top)."""
    waiting = sorted(st["wait"].items())
    readme = _box("hash-object", "-w", "--stdin", inp=README)
    lines = f"100644 blob {readme}\tREADME.md\n"
    if waiting:
        sub = _box("mktree", inp="".join(f"100644 blob {b}\t{n}\n" for n, b in waiting).encode())
        lines += f"040000 tree {sub}\treads\n"
    root = _box("mktree", inp=lines.encode())
    if root == st.get("tree") and st.get("tip") and time.time() - (st.get("beat") or 0) < HEART_S:
        return False                                         # the branch is this already, and its commit is young enough
    commit = _box("commit-tree", root, "-m", f"cl-reader reads waiting to be taken: {len(waiting)}")
    _box("update-ref", "refs/heads/next", commit)            # (kept from a prune should one run meanwhile)
    _cd(["push", "-q", "--force", scans.REMOTE, f"{commit}:refs/heads/{BRANCH}"], BOX, timeout=900)
    _box("update-ref", "refs/heads/tip", commit)
    _box("update-ref", "-d", "refs/heads/next")
    st["tip"], st["tree"], st["beat"] = commit, root, int(time.time())
    _box("prune", "--expire=now")                            # what the branch no longer holds goes from this disk
    return True


def _new(st, n_pass, res):
    """Step 2: the files of scan-results/cl not seen before -> BOX, and on to the branch in parts."""
    fresh = n_pass % FRESH_RUNS == 0 or _mb(SR_REPO) > FRESH_MB
    rev = scans.sr_repo(SR_REPO, fresh=fresh)
    head = scans.sr_run(["rev-parse", rev], SR_REPO).decode().strip()
    if head and head == st.get("head"):
        return                                               # the commit read last (every save replaces it): nothing new
    listing = {n: b for n, b in scans.sr_folder(SR_REPO, rev, DIR).items() if _FILE.match(n)}
    st["done"] = {n: k for n, k in st["done"].items() if n in listing}     # what scan-results no longer lists is forgotten
    todo = sorted(n for n in listing if n not in st["wait"] and n not in st["done"])
    if todo and _mb(BOX) > BOX_MB:                           # card-data is not taking them: what is in the box waits, the rest
        res["more"], res["full"] = len(todo), 1              # stays in scan-results until it has
        return
    whole = len(todo) <= PASS_N
    res["more"] = max(0, len(todo) - PASS_N)
    part_n = part_b = 0
    for i in range(0, min(len(todo), PASS_N), BATCH_N):
        part = todo[i:i + BATCH_N]
        ids = [listing[n] for n in part]
        scans.sr_get(SR_REPO, ids)
        size = _sizes(lambda a, repo, inp=None: scans.sr_run(a, repo, inp=inp), SR_REPO, ids)
        for n in part:
            b = listing[n]
            if b not in size:
                whole = False                                # a file that did not come: this commit is looked at again
                continue
            if size[b] > MAX_FILE:
                st["done"][n] = 2
                res["skipped"] += 1
                continue
            got = _box("hash-object", "-w", "--stdin", inp=scans.sr_run(["cat-file", "blob", b], SR_REPO))
            if got != b:
                raise RuntimeError("a file changed on its way into the box")
            st["wait"][n] = b
            st["passed"] += 1
            res["new"] += 1
            part_n += 1
            part_b += size[b]
        if part_n >= PUSH_N or part_b >= PUSH_BYTES:
            _push(st)
            _save(st)
            part_n = part_b = 0
    if whole:
        st["head"] = head


def _pass(n_pass):
    """(its own thread) One pass. -> _run["res"] / _run["err"]."""
    try:
        os.makedirs(HOME, exist_ok=True)
        if not os.path.isfile(os.path.join(BOX, "HEAD")):
            shutil.rmtree(BOX, ignore_errors=True)
            subprocess.run(["git", "init", "-q", "--bare", BOX], check=True, capture_output=True, timeout=60)
            _box("config", "gc.auto", "0")
        st = _load()
        have = _sizes(lambda a, repo, inp=None: _box(*a, inp=inp).encode(), BOX, sorted(set(st["wait"].values())))
        lost = [n for n, b in st["wait"].items() if b not in have]
        if lost:                                             # the box does not hold them (it was made anew): fetched again
            for name in lost:
                del st["wait"][name]
            st["passed"] = max(0, st["passed"] - len(lost))
            st["head"] = st["tree"] = st["tip"] = ""
        res = {"new": 0, "acked": 0, "skipped": 0, "more": 0}
        res["acked"] = _receipts(st)
        _new(st, n_pass, res)
        _push(st)
        _save(st)
        res.update(wait=len(st["wait"]), passed=st["passed"], taken=st["taken"])
        _run["res"] = res
    except Exception as e:
        _run["err"] = _clean(e)
