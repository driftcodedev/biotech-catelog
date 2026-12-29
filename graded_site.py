"""graded_site.py - the data behind the PriceCharting tab's graded view (Brett, 2026-10-27: "only show graded ...
PSA or CGC ID ... CL set name ... PC to CL % difference ... a PSA Trend with PC and CL lines").

Run by the site workflow after build_catalog.py (which leaves pricecharting.csv and the snapshots on disk):

    python graded_site.py --card-data card-data/data --out public

Reads (card-data is the private repo driftcodedev/card-data, checked out by the workflow with DATA_REPO_TOKEN):
  ids/card_ids.csv                         which Card Ladder profile each PriceCharting card is (cardmatch / the barcode
                                           chain): pricecharting_id, cl_profile_id, psa_spec, cgc_id, psa_cert, cgc_cert,
                                           status (confirmed / likely / review / no_match), note
  cardladder/matches/*.jsonl.gz            the slab evidence: one cert per grade read off PriceCharting's sold-listing
                                           photos (slabs), Card Ladder's cert lookups (grade, label, finish)
  cardladder/profiles/*.jsonl.gz           the Card Ladder profile reads, one JSON object per line (newest wins):
                                           {pc, read, pid, label, year, set, number, subject, variation, image, graders:
                                           [{g, id, pop, grades: [[key, label, pop, cl value, last sold, conf]]}],
                                           monthly: {"psa|g10": [[YYYY-MM, n, avg, n auction, n best offer, n fixed]]}}
  ids/marks.csv                            the Review answers and flags sent from the page (optional)
  pricecharting/pop/pop_<YYYY-MM>.csv.gz   PriceCharting's PSA / CGC population (the newest file)
  pricecharting/graded_sales/*.csv.gz      PriceCharting's graded sold listings (grade, grader read off the title)
  pricecharting/pc_graded_monthly_*.csv.gz PriceCharting's monthly graded chart lines (optional - full archive runs)
  dictionary/terms.csv                     the words that sort what each side says into Rarity / Finish / Special /
                                           Series / Era (graded_terms.py; Brett, 2026-10-28)
  dictionary/decisions.csv                 the words Brett sorted on the page, as graded_answers.py filed them
  tcgplayer/details.csv                    TCGplayer's product page details - the Artist (tcg_details.py)
  psa/certs.csv                            PSA's own record of each slab, from PSA's Public API (cert_lookups.py)
  cardhedge/certs.csv                      each slab as Card Hedge relays it from GemRate, and Card Hedge's matched card
  certs/results.csv                        the PSA / CGC cert pages Brett opened himself (his Cert Reader extension, via
                                           card-inbox and card-data's hourly ingest): one row per cert (optional)
  cardladder/pic_certs/reads_*.csv         the cert number read off Card Ladder's picture of each grade's slab (cl_certs.js,
                                           every two hours) - the CL Cert column (optional)
  cardladder/cert_pages/cert_pages_*.csv   the cert pages of the certs on Brett's cert list (card_ladder_cert.csv), as his
                                           reader read them (clcerts.py, daily): the CL Cert columns, and since 2026-11-20
                                           the PC Cert columns too - the list now also holds PriceCharting's photo certs
                                           (pic_certs/pc_certs.csv); a page there counts like one in certs/results.csv
and tcg_facts.json.gz (build_catalog.py: TCGplayer's own rarity / number / printings for the product each
PriceCharting card links to), pricecharting.csv (today's PriceCharting prices) and snapshots/pc_catalog_*.csv.gz.enc (the daily history).

Writes, encrypted with the page's history key (PBKDF2 of SITE_PASSWORD, salt biotech-catalog-live-v1 - the key the
Trend shards and the eBay live file use, so the page can read them):
  <out>/graded.bin        {v, built, gk: [grade keys], cards: {pc id: card meta}, rows: [[...]]} - the table
  <out>/scanidx.bin       the scan-match index for the collector (2026-11-14): {t, gk, certs: {grader:cert: [pc id,
                          grade index or -1]}, words: {grader|name key: pc id, 0 = more than one}, rows: {pc id: [grade
                          indexes with figures]}} - scans.py matches the reads of Brett's scans with it
  <out>/graded_m.bin      the phone version of graded.bin (write_phone, 2026-12-09): the rows with a Card Ladder standard
  <out>/gdet/s<n>.bin     {pc id: {c: card, rows: [...]}} - a card in whole, fetched by Review on a phone (same shards as gtrend)
  <out>/graded_hist.bin   the graded Forecast History's replay (graded_forecast.build_hist): months, odds known then, candidates
  <out>/gtrend/s<n>.bin   {pc id: {cl: {gk: [[YYYY-MM, n, price, Card Ladder's value]]}, pc: {gk: [[YYYY-MM, price]]}, ps: {gk: [[YYYY-MM, n, Hodges-Lehmann]]},
                          pm: {grade_9_5 | grade_9 | grade_8 | grade_7: [first YYYY-MM, [price or null a month]]},
                          pd: [[date, PSA 10]]}} - 300 cards a file (cards[id].sh says which), loaded when a Trend popup opens

Only Card Ladder's PSA and CGC grades are used (Brett: "I only care about CGC and PSA graded cards").

EVERY PRICECHARTING CARD WITH GRADED DATA (2026-10-30, Brett: "fill out the rest of the website to get all of the PC
graded data ... the CL rows will be blank until we get the data"): the cards come from cardladder/queue.csv (every
PriceCharting card, in the Card Ladder run's order - the $50-$2,000 PSA / CGC group first, the most sales last month
first), not only the ones matched to Card Ladder; a card gets rows wherever PriceCharting has a price or a sale of the
grade. cards[id].cls says where the Card Ladder run is with the card: "read" (its page read), "pending" (not reached
yet - the CL cells say pending, not none) or "nomatch" (looked: no PSA / CGC cert in PriceCharting's photos, or no cert
led to a page but the one Brett rejected); cards[id].qr = its place in the queue. The rows come in queue order. The
Card Ladder side's work (field checks, match checks, Card Ladder's words, population history for Review) is done only
for matched cards; the PriceCharting words are tallied for every card with rows. PC sales (last mo) of a busy grade -
PriceCharting lists only its latest 30 sales, so the record may not reach back to the start of last month - is estimated
from how fast the recorded sales came (row column pcn1e, shown with a ~; make_queue.py ranks the cards the same way).

The Auth side (2026-10-29, Brett: "auth set ... the rows that are psa are to be filled out by set name data derived from
psa, where as cgc text is derived from cgc"): what the grader says, from the slab certs - a PSA row from PSA's own cert
record (PSA's Public API), else the description Card Hedge relays from GemRate; a CGC row from Card Hedge. Card-level
facts (name, set, number, release, language, rarity / finish words) per grader in cards[id].a; the slab's own facts
(grade, label, population, population higher, cert, PSA's estimate) per row in the "auth" column.
2026-11-02 (Brett: "whenever I manually open a CGC page or a PSA page, the results are automatically stored in the
results CSV on GitHub. And then the columns are automatically filled out"): a cert page Brett opened himself
(certs/results.csv) comes first - PSA's or CGC's own page, with the population and PSA's estimate - then PSA's API, then
Card Hedge. The Auth Pop / Pop Higher columns are back (they were removed on 2026-10-29 because Card Hedge cannot give
them), and Auth Estimate is new (PSA's estimate on its cert page).

PC Graded / CL Graded are LAST MONTH's prices (2026-10-29, Brett: "i thought those were suppose to be grade for last
month"): Card Ladder's average of last month's sales of the grade, and PriceCharting's Hodges-Lehmann estimate of last
month's sales of the grade and grader it recorded (else its monthly chart value). 2026-10-29, Brett: "we switch pc to
Hodges-Lehmann" - the median of every pairwise average of the sales: as robust to an odd sale as the median, closer to
the mean's precision. Card Ladder gives only its monthly average (no single sales on file yet), so CL stays an average
until its sales are saved and timed (later).
ONLY GRADER-SPECIFIC PRICECHARTING FIGURES (2026-10-29, Brett: keep last month; "if we dont have last month data then
blank it or not read it"; "not analyze the data for pc grade 9.5 or below"): PriceCharting's Grade 7 / 8 / 9 / 9.5
prices (cib / new / graded / box-only columns, the chart's grade lines, the page's "Full Price Guide" Grade 1 - 9.5
rows) blend every grader, and its CGC 10 can be a 0.40 x PSA 10 formula. None of them is used for a row: its price is
the recorded sales of the exact grade and grader (else PSA 10's own line / column), its daily moves (Δ7d ...) only for
PSA 10 and CGC 10, and last month's price is "none" (our sales record covers last month, no such sale) or "not_read"
(it does not reach back that far yet) when there is none. The Trend's PC chart line is PSA 10's only.

Also writes into the card-data checkout (the site workflow commits them there):
  dictionary/term_counts.csv   every term and unidentified phrase seen: category, how many graded cards carry it on
                               each side, how often PriceCharting's whole catalog has it in a [bracket]
  ids/field_checks.csv         per card and field (number, total, rarity, finish, special, series, era, release,
                               illustrator): what PC says, what CL says, match / mismatch / pc_none / cl_none / both_none
"""
import argparse
import collections
import glob
import gzip
import hashlib
import io
import json
import math
import os
import re
import statistics
import time
from datetime import date, datetime, timedelta

import numpy as np
import pandas as pd

import cl_sales
import graded_asks                                             # eBay's open graded listings: the title reader, the plan, the sign
import graded_terms as gt
import scans                                                    # the grade and name keys of the scan-match index (scans.py)

SHARD = 300
GK = (["psa|g10", "psa|g9", "psa|g8_5", "psa|g8", "psa|g7", "psa|g6", "psa|g5", "psa|g4", "psa|g3", "psa|g2",
       "psa|g1_5", "psa|g1"] +
      ["cgc|g10perfect", "cgc|g10pristine", "cgc|g10", "cgc|g9_5", "cgc|g9", "cgc|g8_5", "cgc|g8", "cgc|g7_5",
       "cgc|g7", "cgc|g6_5", "cgc|g6", "cgc|g5_5", "cgc|g5", "cgc|g4_5", "cgc|g4", "cgc|g3_5", "cgc|g3", "cgc|g2_5",
       "cgc|g2", "cgc|g1_5", "cgc|g1"])
GI = {k: i for i, k in enumerate(GK)}
# PriceCharting's own price columns: which grade each prices (PriceCharting's API mapping). Only PSA 10 names its
# grader; 7 / 8 / 9 / 9.5 blend every grader, and its CGC 10 is often a formula (0.40 x PSA 10).
PC_COL = {"psa|g10": ("manual-only-price", "pc"), "cgc|g10": ("condition-17-price", "pc"),
          "psa|g9": ("graded-price", "mixed"), "cgc|g9": ("graded-price", "mixed"), "cgc|g9_5": ("box-only-price", "mixed"),
          "psa|g8": ("new-price", "mixed"), "cgc|g8": ("new-price", "mixed"),
          "psa|g7": ("cib-price", "mixed"), "cgc|g7": ("cib-price", "mixed")}
PC_LINES = {"psa_10": "psa|g10", "grade_9_5": "cgc|g9_5", "grade_9": "psa|g9", "grade_8": "psa|g8", "grade_7": "psa|g7"}
SNAP_COLS = ["manual-only-price", "condition-17-price"]     # PSA 10 / CGC 10: the only grader-specific columns (the rest blend graders)
STATS_WINDOW, SLOPE_WINDOW = 90, 30


def hodges_lehmann(xs):
    """The Hodges-Lehmann estimate: the median of the Walsh averages (x_i + x_j) / 2 over every pair i <= j."""
    xs = sorted(float(x) for x in xs)
    n = len(xs)
    if n == 0:
        return None
    if n == 1:
        return xs[0]
    return statistics.median((xs[i] + xs[j]) / 2 for i in range(n) for j in range(i, n))


def cl_page(pid):
    """A Card Ladder page id as one key: matched-<spec> and psa-<spec> are the same page."""
    pid = str(pid or "")
    return "psa-" + pid.split("-", 1)[1] if pid.startswith("matched-") else pid


def money(v):
    try:
        return float(str(v).replace("$", "").replace(",", "").strip())
    except ValueError:
        return None


def hist_key(pw):
    return hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), b"biotech-catalog-live-v1", 600_000)


PHONE_DROP = ("pg", "by", "note")                          # Review-only card fields left out of the phone version


def write_phone(out_dir, doc, key):
    """THE PHONE VERSION (2026-12-09, Brett: on his iPhone the site opened, then "after 20 secs i get the error" - Safari's
    "A problem repeatedly occurred": the graded data is ~135 MB of JSON once unpacked, ~800 MB of the page's memory, more
    than a phone gives a tab). graded_m.bin = graded.bin with only the rows that have a Card Ladder standard price (x[24],
    what the Forecast pages list) and only those rows' cards, each without what only Review shows (population history,
    matcher's reasons, notes; Card Ladder's pictures as 1 = there is one) and with its cert fields cut to those rows'
    grades; doc.slim = {rows, cards: the full counts, shm: {card id: trend shard} for the cards left out}. Review on a
    phone first fetches gdet/s<shard>.bin = {card id: {c: the full card, rows: every row of it}} (the trend files' 300
    cards a file) and puts that card in whole. The page picks the phone version on a phone (graded.js grLoad)."""
    gk = doc["gk"]
    rows = [x for x in doc["rows"] if len(x) > 24 and x[24] and x[24][0] is not None]
    want = {}
    for x in rows:
        want.setdefault(str(x[0]), set()).add(gk[x[1]])
    cards = {}
    for cid, ks in want.items():
        c0 = doc["cards"].get(cid)
        if c0 is None:
            continue
        c = {k: v for k, v in c0.items() if k not in PHONE_DROP}
        graders = {k.split("|")[0] for k in ks}
        if c.get("imgs"):
            c["imgs"] = {k: 1 for k in c["imgs"] if k in ks}
        for f in ("clx", "clc", "certs"):
            if c.get(f):
                c[f] = {k: v for k, v in c[f].items() if k in ks}
        if c.get("a"):
            c["a"] = {g: v for g, v in c["a"].items() if g in graders}
        c["sl"] = 1
        cards[cid] = c
    slim = dict(doc)
    slim["rows"], slim["cards"] = rows, cards
    slim["slim"] = {"rows": len(doc["rows"]), "cards": len(doc["cards"]),
                    "shm": {cid: c.get("sh") for cid, c in doc["cards"].items() if cid not in cards and c.get("sh") is not None}}
    n = write_enc(os.path.join(out_dir, "graded_m.bin"), slim, key)
    det = {}
    for cid, c in doc["cards"].items():
        det.setdefault(c.get("sh", 0), {})[cid] = {"c": c, "rows": []}
    for x in doc["rows"]:
        c = doc["cards"].get(str(x[0])) or {}
        det.setdefault(c.get("sh", 0), {}).setdefault(str(x[0]), {"c": None, "rows": []})["rows"].append(x)
    nd = 0
    for s, obj in det.items():
        nd += write_enc(os.path.join(out_dir, "gdet", f"s{s}.bin"), obj, key)
    print(f"graded: phone version graded_m.bin - {len(rows):,} of {len(doc['rows']):,} rows (the ones with a Card Ladder "
          f"standard), {len(cards):,} of {len(doc['cards']):,} cards ({n / 1e3:.0f} KB gzip); {len(det)} detail file(s) for "
          f"Review on a phone ({nd / 1e6:.1f} MB gzip in all)")


def write_enc(path, obj, key):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    payload = gzip.compress(json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
    nonce = os.urandom(12)
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "wb") as f:
        f.write(nonce + AESGCM(key).encrypt(nonce, payload, None))
    return len(payload)


def grade_label(k):
    """'psa|g9_5' -> 'PSA 9.5', 'cgc|g10pristine' -> 'CGC 10 Pristine' (the page's grLabel)."""
    g, x = k.split("|", 1)
    x, sfx = x[1:], ""
    for w in ("pristine", "perfect"):
        if x.endswith(w):
            x, sfx = x[:-len(w)], " " + w.title()
    return f"{g.upper()} {x.replace('_', '.')}{sfx}"


def grade_norm(label):
    """A grade label reduced for comparing: 'CGC 10 PRISTINE' == 'cgc 10 pristine'; 'Grade 9 (any grader)' stays apart."""
    return re.sub(r"\s+", " ", str(label or "")).strip().lower()


def cl_grade(pr, k, mon):
    """Card Ladder's own label for grade k on the card's page ('PSA 10', 'CGC 10 Pristine'), and where it was seen:
    'page' = the page's grade list, 'sales' = only its sales record. (None, None) when Card Ladder has no such grade."""
    g, x = k.split("|", 1)
    for gr in (pr or {}).get("graders") or []:
        if gr.get("g") != g:
            continue
        for e in gr.get("grades") or []:
            if e and e[0] == x:
                return f"{g.upper()} {str(e[1]).strip().title()}", "page"
    if mon.get(k):
        return grade_label(k), "sales"
    return None, None


def pc_grade(k, pc1, ps_list, pc_price, src, popk):
    """PriceCharting's own grade for row k, and where it comes from: its recorded sales of this grade and grader, its
    PSA 10 line or own column, its population report. (None, None) when PriceCharting has nothing of this grade of its
    own - its blended Grade 7 / 8 / 9 / 9.5 figures are not this grade and are no longer used (2026-10-29)."""
    kind = (pc1 or [None, None, None])[2]
    if kind == "hl" or ps_list or (pc_price and src and str(src).startswith("sales")):
        return grade_label(k), "sales"
    if kind == "chart":
        return grade_label(k), "chart"
    if pc_price and src == "pc":
        return grade_label(k), "price"
    if popk:
        return grade_label(k), "population"
    return None, None


# THE MATCH CHECK (2026-10-29, Brett: "maybe we can somehow set a threshold for trend chart differences ... if the card is
# sold for 20 years and there is only one month shows a big difference, then the unsure match is not applied ... if the
# supply is too low ... calibrate it when I reveal mismatches"). Per card, every month x grade where both sides recorded
# sales: Card Ladder's monthly average / PriceCharting's (its Hodges-Lehmann of the recorded sales of the exact grade
# and grader, PSA 10 also its own monthly line). CGC 10 Pristine / Perfect are left out (Brett: "the match check label
# should not be applied to pristine"). Fewer than MC_MIN_PAIRS months -> "thin" (no verdict from prices); a typical
# gap of MC_RATIO x or more in MC_FAR of the months -> "wrong" ("likely wrong match"); within 1.25 x in most months ->
# "agree" (it never removes the matcher's "unsure match": Brett, "dont hide the unsure match warning label"). The
# thresholds are fitted to Brett's card answers once there are MC_FIT_MIN of them (MC_FIT_EACH of each kind).
MC_MIN_PAIRS, MC_RATIO, MC_FAR = 6, 2.0, 0.8
MC_FIT_MIN, MC_FIT_EACH = 20, 3


def match_pairs(mon, ps_by_k, pc10_line):
    """[log(CL / PC)] over the month x grade pairs both sides priced (Pristine / Perfect left out)."""
    out = []
    for k, ml in (mon or {}).items():
        if k not in GI or k.endswith("pristine") or k.endswith("perfect"):
            continue
        by = {}
        for d, p in ps_by_k.get(k, []):
            by.setdefault(d[:7], []).append(p)
        pcm = {ym: hodges_lehmann(v) for ym, v in by.items()}
        if k == "psa|g10":
            for ym, price in pc10_line or []:
                pcm.setdefault(ym, price)
        for x in ml:
            ym, n, avg = x[0], x[1], x[2]
            p = pcm.get(ym)
            if n and avg and p and avg > 0 and p > 0:
                out.append(math.log(avg / p))
    return out


def match_level(mc, ratio_t, far_t):
    if mc["n"] < MC_MIN_PAIRS:
        return "thin"
    if (mc["r"] >= ratio_t or mc["r"] <= 1 / ratio_t) and mc["far"] >= far_t:
        return "wrong"
    if 1 / 1.25 <= mc["r"] <= 1.25 and mc["far"] <= 0.34:
        return "agree"
    return "mixed"


def fit_match(cards):
    """The thresholds from Brett's card answers (Same card = 1 / Not the same = 0) once there are enough of them: the
    grid point with the best balanced accuracy, the most conservative one on a tie. -> {ratio, far, n, acc, fitted}."""
    ans = [(c["mc"], c["ma"]["v"]) for c in cards.values() if c.get("ma") and c["ma"].get("v") in (0, 1) and c["mc"]["n"] >= MC_MIN_PAIRS]
    n0, n1 = sum(1 for _, v in ans if v == 0), sum(1 for _, v in ans if v == 1)
    out = {"ratio": MC_RATIO, "far": MC_FAR, "n": len(ans), "not_same": n0, "same": n1, "fitted": False, "acc": None}
    if len(ans) < MC_FIT_MIN or n0 < MC_FIT_EACH or n1 < MC_FIT_EACH:
        return out
    best = None
    for rt in (1.5, 1.75, 2.0, 2.5, 3.0, 4.0):
        for ft in (0.5, 0.6, 0.7, 0.8, 0.9):
            tp = sum(1 for mc, v in ans if v == 0 and match_level(mc, rt, ft) == "wrong")
            tn = sum(1 for mc, v in ans if v == 1 and match_level(mc, rt, ft) != "wrong")
            acc = (tp / n0 + tn / n1) / 2
            key = (round(acc, 6), rt, ft)
            if best is None or key > best:
                best = key
    out.update(ratio=best[1], far=best[2], acc=round(best[0], 3), fitted=True)
    return out


def r2(v):
    return None if v is None or (isinstance(v, float) and (v != v or v in (float("inf"), float("-inf")))) else round(float(v), 2)


# ---------------- inputs ----------------
def load_ids(cd):
    p = os.path.join(cd, "ids", "card_ids.csv")
    if not os.path.exists(p):
        return pd.DataFrame(columns=["pricecharting_id", "cl_profile_id"])
    d = pd.read_csv(p, dtype=str).fillna("")
    d = d[d["cl_profile_id"] != ""]
    d = d[d["status"].isin(["confirmed", "likely", "review"])] if "status" in d.columns else d
    return d


def load_queue(cd):
    """[(pc id, rank)] in the Card Ladder run's order (cardladder/queue.csv, make_queue.py) - every PriceCharting card."""
    p = os.path.join(cd, "cardladder", "queue.csv")
    if not os.path.exists(p):
        return []
    q = pd.read_csv(p, dtype=str, usecols=["rank", "pricecharting_id"]).dropna()
    q = q[q["pricecharting_id"].str.isdigit() & q["rank"].str.isdigit()].copy()
    q["r"] = q["rank"].astype(int)
    q = q.sort_values("r").drop_duplicates("pricecharting_id")
    return list(zip(q["pricecharting_id"].astype(int), q["r"]))


NOMATCH_RESULTS = ("no page from the certs", "only the rejected page", "rejected page")


def load_cl_runs(cd):
    """{pc id: "nomatch"}: the cards the Card Ladder run looked at and found no page for (cardladder/timing): its newest
    Card Ladder step found none, or the PriceCharting step read the sold-listing photos and found no PSA / CGC cert."""
    out = {}
    for f in sorted(glob.glob(os.path.join(cd, "cardladder", "timing", "timing_*.csv"))):
        try:
            d = pd.read_csv(f, dtype=str).fillna("")
        except Exception:
            continue
        if not {"t", "stage", "pricecharting_id", "result"} <= set(d.columns):
            continue
        for r in d.sort_values("t").to_dict("records"):
            pc = str(r["pricecharting_id"]).split(".")[0]
            if not pc.isdigit():
                continue
            pc, res = int(pc), str(r["result"])
            if r["stage"] == "cl":
                if res.startswith(NOMATCH_RESULTS):
                    out[pc] = "nomatch"
                elif res == "read":
                    out.pop(pc, None)
            elif r["stage"] == "pc" and not res:
                certs = sum(int(float(r.get(c) or 0)) for c in ("psa_certs", "cgc_certs"))
                if certs:
                    out.pop(pc, None)                       # (re)scanned with certs: handed to the Card Ladder tab
                else:
                    out[pc] = "nomatch"
    return out


def est_last_month(ps_list, last_m):
    """A busy grade whose recorded sales do not reach back to the start of last month (PriceCharting lists only the
    latest 30): last month's count from how fast the recorded ones came - their pace over the part of last month they
    cover, else since they start. None when fewer than 30 are recorded (a quiet grade: simply not read that far)."""
    ds = sorted(str(d)[:10] for d, _ in ps_list)
    if len(ds) < 30:
        return None
    m0 = date.fromisoformat(last_m + "-01")
    m1 = (m0.replace(day=28) + timedelta(days=4)).replace(day=1) - timedelta(days=1)
    ndays = (m1 - m0).days + 1
    first, last = date.fromisoformat(ds[0]), date.fromisoformat(ds[-1])
    if first <= m1 and (m1 - first).days + 1 >= 5:
        n, span = sum(1 for d in ds if d <= m1.isoformat()), (m1 - first).days + 1
    else:
        n, span = len(ds), max((last - first).days + 1, 1)
    return int(round(n * ndays / span))


def load_profiles(cd):
    out = {}
    for f in sorted(glob.glob(os.path.join(cd, "cardladder", "profiles", "*.jsonl.gz"))):
        with gzip.open(f, "rt", encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                if o.get("err") or not o.get("pid"):
                    continue
                k = str(o.get("pc") or "")
                if k and (k not in out or str(o.get("read", "")) >= str(out[k].get("read", ""))):
                    out[k] = o
    return out


def load_matches(cd):
    """{pc id: {"slabs": {gk: cert}, "cl": [Card Ladder cert lookups]}} from data/cardladder/matches (newest read wins)."""
    out = {}
    for f in sorted(glob.glob(os.path.join(cd, "cardladder", "matches", "*.jsonl.gz"))):
        with gzip.open(f, "rt", encoding="utf-8") as fh:
            for line in fh:
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                e = out.setdefault(str(o.get("pc")), {"slabs": {}, "cl": []})
                for gk, x in (o.get("slabs") or {}).items():
                    if gk in GI and x.get("cert"):
                        e["slabs"][gk] = x["cert"]
                c = o.get("cl_cert")
                if c and c.get("cert") and not c.get("err"):
                    e["cl"].append(c)
    for e in out.values():                                  # a slab Card Ladder looked up names its own grade
        for c in e["cl"]:
            gk = f"{c.get('grader')}|{c.get('grade')}"
            if gk in GI:
                e["slabs"].setdefault(gk, c["cert"])
    return out


def load_marks(cd):
    p = os.path.join(cd, "ids", "marks.csv")
    if not os.path.exists(p):
        return {}
    d = pd.read_csv(p, dtype=str).fillna("")
    if d.empty:
        return {}
    d["tn"] = pd.to_numeric(d["t"], errors="coerce").fillna(0)
    out = {}                                                 # gk "card" = the answer for the whole card (2026-10-29)
    for r in d.sort_values("tn").itertuples():               # the newest answer for a card x grade wins
        v = {"1": 1, "0": 0}.get(str(r.v).strip().split(".")[0])
        out[(str(r.pc).split(".")[0], r.gk)] = {"v": v, "reason": getattr(r, "reason", "") or None,
                                                "note": getattr(r, "note", ""), "t": int(r.tn), "profile": getattr(r, "profile", "") or ""}
    return out


def load_tcg_details(cd):
    """{TCGplayer product id: {"artist", "number", "status", ...}} from tcgplayer/details.csv (tcg_details.py)."""
    import csv
    p = os.path.join(cd, "tcgplayer", "details.csv")
    if not os.path.exists(p):
        return {}
    with open(p, newline="", encoding="utf-8") as f:
        return {str(r.get("tcgplayer_id", "")).split(".")[0]: r for r in csv.DictReader(f)}


def decisions_t(cd):
    """The newest page decision graded_answers.py has filed into the dictionary (ms) - the page drops its own echo of
    anything older, since the data now carries it."""
    import csv
    p = os.path.join(cd, "dictionary", "decisions.csv")
    if not os.path.exists(p):
        return 0
    with open(p, newline="", encoding="utf-8") as f:
        return max((int(float(r.get("t") or 0)) for r in csv.DictReader(f)), default=0)


def load_psa_certs(cd):
    """{cert: PSA's record} from psa/certs.csv (cert_lookups.py)."""
    import csv
    p = os.path.join(cd, "psa", "certs.csv")
    if not os.path.exists(p):
        return {}
    with open(p, newline="", encoding="utf-8") as f:
        return {r["cert"]: r for r in csv.DictReader(f) if r.get("cert")}


def load_ch_certs(cd):
    """{(grader, cert): Card Hedge's row} from cardhedge/certs.csv (cert_lookups.py)."""
    import csv
    p = os.path.join(cd, "cardhedge", "certs.csv")
    if not os.path.exists(p):
        return {}
    with open(p, newline="", encoding="utf-8") as f:
        return {(r["grader"], r["cert"]): r for r in csv.DictReader(f) if r.get("cert")}


def load_page_certs(cd):
    """{(grader, cert): row} from certs/results.csv - the PSA / CGC cert pages Brett opened himself (newest read per cert)."""
    import csv
    p = os.path.join(cd, "certs", "results.csv")
    if not os.path.exists(p):
        return {}
    with open(p, newline="", encoding="utf-8-sig") as f:
        return {(r["grader"].lower(), re.sub(r"\D", "", r["cert"])): r for r in csv.DictReader(f) if r.get("cert") and r.get("grader")}


def load_pic_certs(cd):
    """{picture code: [status, cert, tries]} from cardladder/pic_certs/reads_*.csv (cl_certs.js): the cert number read off
    each of Card Ladder's per-grade pictures - status ok / none (no cert of the grader's kind on it) / many (two slabs'
    certs) / err (did not download or decode; tries counts them, cl_certs.js gives up after three; a PNG / WebP picture
    the first run could not decode - "not a JPEG" - is no try, as in cl_certs.js). Newest row wins."""
    import csv
    out = {}
    for f in sorted(glob.glob(os.path.join(cd, "cardladder", "pic_certs", "reads_*.csv"))):
        with open(f, newline="", encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                pic = r.get("pic") or ""
                if not pic:
                    continue
                st, prev = r.get("status") or "", out.get(pic)
                tried = st == "err" and not (r.get("seen") or "").startswith("not a JPEG")
                out[pic] = [st, r.get("cert") or "", (prev[2] if prev else 0) + (1 if tried else 0)]
    return out


def load_cl_pages(cd):
    """{(grader, cert): row} from cardladder/cert_pages/cert_pages_*.csv (clcerts.py, once a day from scan-results/
    cardladder): the cert pages of the certs on his cert list - the CL Cert slabs and, since 2026-11-20, the PriceCharting
    certs too (list_pages) - as Brett's reader read them. The newest read of a cert wins."""
    import csv
    out = {}
    for f in sorted(glob.glob(os.path.join(cd, "cardladder", "cert_pages", "cert_pages_*.csv"))):
        with open(f, newline="", encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                k = ((r.get("grader") or "").lower(), re.sub(r"\D", "", r.get("cert") or ""))
                if k[1] and (k not in out or (r.get("read_at") or "") >= (out[k].get("read_at") or "")):
                    out[k] = r
    return out


def list_pages(cl_pg):
    """The cert list's pages (load_cl_pages) in certs/results.csv's shape, for the PC Cert columns (2026-11-20, Brett:
    "make sure that all of the certs from PC and from CL are in that sheet so I can read them" - and their results told
    apart: a PriceCharting cert's page goes under the PC Cert columns, a Card Ladder cert's under the CL Cert columns, a
    slab on both under both). Only ever looked up for PriceCharting certs; a page in certs/results.csv comes first."""
    out = {}
    for (g, c), w in cl_pg.items():
        out[(g, c)] = {"grader": g, "cert": c, "card_name": w.get("name") or "", "set": w.get("set") or "",
                       "card_number": w.get("number") or "", "variety": w.get("variety") or "", "variety2": w.get("variety2") or "",
                       "year": w.get("year") or "",
                       "language": w.get("language") or "", "grade": w.get("grade") or "", "pop_this_grade": w.get("pop") or "",
                       "pop_higher": w.get("pop_higher") or "", "price_estimate": w.get("estimate") or "",
                       "read_at": w.get("read_at") or "", "title": "", "recent_sales": "",
                       "page_url": (f"https://www.cgccards.com/certlookup/{c}/" if g == "cgc" else f"https://www.psacard.com/cert/{c}/psa"),
                       "PSA Category": (w.get("category") or "") if g == "psa" else "",
                       "PSA Label Type": (w.get("label") or "") if g == "psa" else "", "_list": 1}
    return out


def cert_words(g, a):
    """The card as a grader's record names it, for PC Cert vs CL Cert: ({name, set, number, variety, year, language},
    exact) - exact = the grader's own fields (a cert page, PSA's API, a CL cert page); GemRate's one-line description
    (Card Hedge) is not exact: only its name, number and year are compared."""
    if a.get("src") == "ch":
        p = gt.parse_description(a.get("desc"))
        return {"name": p["name"], "set": p["set"], "number": p["num"], "variety": "", "year": p["year"], "language": ""}, False
    return {"name": a.get("subject") or a.get("name") or "", "set": a.get("brand") or a.get("set") or "",
            "number": a.get("number") or "", "variety": a.get("variety") or "", "year": a.get("year") or "",
            "language": a.get("language") or ""}, True


def cert_check(pg, pw, pexact, cg, cw):
    """PC Cert vs CL Cert (2026-11-17, Brett: "if the text from pc cert matches the text from the cl cert, then we know
    they are same the card"): -> (match, [the fields that differ]). The same grader, both in its own fields: name, set,
    number, variety and year (and CGC's language) must read the same - letter case, accents and punctuation aside, 023 =
    23. PSA beside CGC (or a GemRate description): the two word sets and numbers differently, so only the name (one's
    words inside the other's: PSA's CHARIZARD-HOLO = CGC's Charizard), the number and the year."""
    n = scans._norm
    yr = lambda x: (re.findall(r"\d{4}", str(x or "")) or [""])[0]
    if pg == cg and pexact:
        fields = ["name", "set", "number", "variety", "year"] + (["language"] if cg == "cgc" else [])
    else:
        fields = ["name", "number", "year"]
    diff = []
    for f in fields:
        a, b = pw.get(f, ""), cw.get(f, "")
        if f == "number":
            ok = gt.same_number(a, b) if a and b else not a and not b
        elif f == "year":
            ok = yr(a) == yr(b)
        elif f == "name" and fields[1] == "number":
            A, B = set(n(a).split()), set(n(b).split())
            ok = bool(A) and bool(B) and (A <= B or B <= A)
        elif f == "language":
            ok = n(a or "english") == n(b or "english")
        else:
            ok = n(a) == n(b)
        if not ok:
            diff.append(f)
    return not diff, diff


def tofloat(v):
    try:
        return float(str(v).replace(",", "").replace("$", ""))
    except (TypeError, ValueError):
        return None


def toint(v):
    try:
        return int(float(str(v).replace(",", "")))
    except (TypeError, ValueError):
        return None


def auth_rec(g, cert, psa, ch, pg=None):
    """One slab, as the grader says: {"src": "pg" | "psa" | "ch" | None, "st": "ok" | "nf" (looked up, not found) | "wait"
    (not looked up yet), ...}. The grader's own cert page Brett opened first (pg, certs/results.csv - PSA or CGC); PSA
    slabs: PSA's own record next; Card Hedge's (from GemRate) otherwise."""
    cert = re.sub(r"\D", "", str(cert or ""))
    if not cert:
        return None
    w = (pg or {}).get((g, cert))
    if w:
        extra = {k: v for k, v in w.items() if k.startswith(("PSA ", "CGC ")) and v}
        return {"src": "pg", "st": "ok", "cert": cert, "subject": w.get("card_name", ""), "brand": w.get("set", ""),
                "category": extra.get("PSA Category", ""), "variety": w.get("variety", ""),
                "label": extra.get("PSA Label Type", "") if g == "psa" else None, "year": w.get("year", ""),
                "number": w.get("card_number", ""), "grade": w.get("grade", ""), "pop": toint(w.get("pop_this_grade")),
                "popq": None, "poph": toint(w.get("pop_higher")), "est": tofloat(w.get("price_estimate")),
                "language": w.get("language", ""), "read": str(w.get("read_at", ""))[:10], "url": w.get("page_url", ""), "ch": None,
                "desc": w.get("title", "")}
    h = ch.get((g, cert))
    chc = None
    if h and h.get("status") == "ok":
        chc = {"player": h.get("player", ""), "set": h.get("set", ""), "number": h.get("number", ""), "variant": h.get("variant", ""),
               "image": h.get("image", ""), "source": h.get("card_source", ""), "conf": h.get("match_confidence", "")}
    p = psa.get(cert) if g == "psa" else None
    if p and p.get("status") == "ok":
        return {"src": "psa", "st": "ok", "cert": cert, "subject": p.get("subject", ""), "brand": p.get("brand", ""),
                "category": p.get("category", ""), "variety": p.get("variety", ""), "label": p.get("label_type", ""),
                "year": p.get("year", ""), "number": p.get("card_number", ""),
                "grade": p.get("grade_description") or p.get("card_grade") or "", "pop": toint(p.get("total_population")),
                "popq": toint(p.get("population_with_qualifier")), "poph": toint(p.get("population_higher")),
                "spec": p.get("spec_id", ""), "read": str(p.get("read", ""))[:10], "ch": chc,
                "desc": (h or {}).get("description", "")}
    if h and h.get("status") in ("ok", "no_card") and (h.get("grade") or h.get("description")):
        return {"src": "ch", "st": "ok", "cert": cert, "desc": h.get("description", ""), "grade": h.get("grade", ""),
                "pop": None, "popq": None, "poph": None, "label": None, "read": str(h.get("read", ""))[:10], "ch": chc}
    nf = (p is not None and p.get("status") == "not_found") or (h is not None and h.get("status") == "not_found")
    return {"src": None, "st": "nf" if nf else "wait", "cert": cert}


def merge_sides(sides):
    m = gt.Side()
    for s in sides:
        for c in gt.CATS:
            for k, v in s.t[c].items():
                if k not in m.t[c] or v == "confirmed":
                    m.t[c][k] = v
                m.src[c].setdefault(k, s.src[c].get(k, ""))
        for ph, w in s.unid.items():
            m.unid.setdefault(ph, w)
            m.unid_left.setdefault(ph, s.unid_left.get(ph, ""))
    return m


def load_pop(cd, ids):
    fs = sorted(glob.glob(os.path.join(cd, "pricecharting", "pop", "pop_*.csv.gz")))
    if not fs:
        return {}
    d = pd.read_csv(fs[-1])
    d = d[d["card_id"].isin(ids)]
    if "read_date" in d.columns:                             # a month's file keeps the month's first and latest read of a card
        d = d.sort_values("read_date").drop_duplicates("card_id", keep="last")
    out = {}
    for r in d.to_dict("records"):
        m = {}
        for i in range(1, 11):
            for g in ("psa", "cgc"):
                v = r.get(f"{g}_{i}")
                if v is not None and v == v and int(v) > 0:
                    m[f"{g}|g{i}"] = int(v)
        out[int(r["card_id"])] = m
    return out


# PriceCharting's Grade 1-6 sales (2026-11-03, Brett: "fix the psa problem for all cards"): the collector kept only grades
# 7-10 before (pchist GS_MIN_GRADE 7, now 1), so a card whose page was last read before LOW_FROM has no grade 1-6 sale on
# record - its grade 1-6 rows say "not read" (not 0) until the page is read again (each card on its own schedule: days
# for busy cards, a month at most)
LOW_FROM = "2026-11-04"

# Only cards worth $50+ are listed (2026-11-03, Brett: "remove pc psa10 cards below $50. if card is a lower than $50
# because it is a lower grade then the one above $50 then we can keep it"): a card stays when the highest PriceCharting
# value of any of its PSA / CGC grades (the row's price today, else last month's) is MIN_CARD_VALUE or more - almost always
# its PSA 10 - and then every grade of it stays, the cheap ones too. Nothing is deleted: card-data keeps everything, and
# the learning data (match_checks.csv) is written before the filter. The Card Ladder run reads only these cards.
MIN_CARD_VALUE = 50.0


def card_values(rows):
    """{card id: the highest value of its graded rows} - PriceCharting's (x[2] the price today, else x[18][0] last
    month's) or, since 2026-11-05, Card Ladder's (the standard price x[24][0], else its value x[6]): a card Card Ladder
    prices at $50+ is listed whatever PriceCharting says."""
    val = {}
    for x in rows:
        v = x[2] if x[2] is not None else (x[18] or [None])[0]
        c = (x[24] or [None])[0] if len(x) > 24 and x[24] else None
        c = c if c is not None else x[6]
        for w in (v, c):
            if w is not None and w > val.get(x[0], -1):
                val[x[0]] = w
    return val


def low_grade(k):
    m = re.search(r"\|g(\d+)", k or "")
    return bool(m) and int(m.group(1)) < 7


def load_pc_read(cd, ids):
    """{card id: the latest day its PriceCharting page was read} (the population files' read_date)."""
    out, idset = {}, set(ids)
    for f in sorted(glob.glob(os.path.join(cd, "pricecharting", "pop", "pop_*.csv.gz"))):
        try:
            d = pd.read_csv(f, usecols=["card_id", "read_date"], dtype={"read_date": str})
        except Exception:
            continue
        d = d[d["card_id"].isin(idset)]
        for cid, rd in zip(d["card_id"].astype(int), d["read_date"].fillna("")):
            if rd and rd > out.get(cid, ""):
                out[cid] = rd
    return out


def load_pop_hist(cd, ids, last_m):
    """{card id: {gk: [graded since the first read (None until a second read), first read date, latest read date,
    latest population, graded last month (None until both last month's and the month before's files exist)]}} - the
    number of new PSA / CGC slabs of a grade, from the change in the population PriceCharting's page shows."""
    fs = sorted(glob.glob(os.path.join(cd, "pricecharting", "pop", "pop_*.csv.gz")))
    idset, per, month_last = set(ids), {}, {}
    for f in fs:
        mo = re.search(r"(\d{4}-\d{2})", os.path.basename(f))
        mo = mo.group(1) if mo else ""
        d = pd.read_csv(f)
        d = d[d["card_id"].isin(idset)]
        for r in d.to_dict("records"):
            cid, rd = int(r["card_id"]), str(r.get("read_date") or mo)
            for g in ("psa", "cgc"):
                for i in range(1, 11):
                    v = r.get(f"{g}_{i}")
                    if v is None or v != v:
                        continue
                    k = f"{g}|g{i}"
                    per.setdefault(cid, {}).setdefault(k, []).append((rd, int(v)))
                    cur = month_last.setdefault((cid, k), {}).get(mo)
                    if cur is None or rd >= cur[0]:
                        month_last[(cid, k)][mo] = (rd, int(v))
    prev_m = (datetime.strptime(last_m + "-01", "%Y-%m-%d").date() - timedelta(days=1)).strftime("%Y-%m")
    out = {}
    for cid, m in per.items():
        o = {}
        for k, pts in m.items():
            pts = sorted(set(pts))
            first, last = pts[0], pts[-1]
            ml = month_last.get((cid, k), {})
            lm = ml[last_m][1] - ml[prev_m][1] if last_m in ml and prev_m in ml else None
            o[k] = [last[1] - first[1] if last[0] != first[0] else None, first[0], last[0], last[1], lm]
        out[cid] = o
    return out


def load_tcg_facts(path):
    if not path or not os.path.exists(path):
        return {}
    with gzip.open(path, "rt", encoding="utf-8") as f:
        return json.load(f)


TITLE_GRADE = re.compile(r"\b(PSA|CGC)\s*(?:GEM\s*MI?N?T\s*|MINT\s*|NM-?MT\s*|NM\s*)?(10|9\.5|9|8\.5|8|7\.5|7)\b", re.I)


# A sale in PriceCharting's "CGC 10" table whose title names the label (2026-10-29, Brett agreed): Pristine / Gold Label
# -> CGC 10 Pristine; "Perfect 10" / "10 Perfect" / Black Label -> CGC 10 Perfect. Never the 2026 set "Perfect Order"
# (199 of 205 "perfect" titles in Aug-Oct). Not the other way: 41% of PriceCharting's own Pristine-table sales do not say
# Pristine (titles are cut at 70 characters), so its table stands there. Card Ladder keeps the three apart.
TITLE_PRISTINE = re.compile(r"(?<!not )(?<!non-)(?<!non )\b(prist\w*|gold\s*label)\b", re.I)   # "Pristin" = a cut title
TITLE_PERFECT = re.compile(r"\bperfect\s*10\b|\b10\s*perfect\b|\bblack\s*label\b", re.I)


def gk_of_sale(grade, grader, title):
    g = str(grader or "").upper()
    if g not in ("PSA", "CGC"):
        return None
    grade = str(grade)
    if grade == "10P":
        return "cgc|g10pristine" if g == "CGC" else None
    if grade == "10B":
        return None
    if grade == "10" and g == "CGC" and title:
        if TITLE_PERFECT.search(title):
            return "cgc|g10perfect"
        if TITLE_PRISTINE.search(title):
            return "cgc|g10pristine"
    m = TITLE_GRADE.search(title or "")
    if m and m.group(1).upper() == g and m.group(2) != grade and m.group(2).split(".")[0] == grade.split(".")[0]:
        grade = m.group(2)                                  # "8" table, title "CGC 8.5" -> 8.5
    key = f"{g.lower()}|g{grade.replace('.', '_')}"
    return key if key in GI else None


def load_pc_sales(cd, ids, today):
    fs = sorted(glob.glob(os.path.join(cd, "pricecharting", "graded_sales", "graded_sales_*.csv.gz")))
    keep_from = (today.replace(day=1) - timedelta(days=400)).strftime("%Y-%m")
    parts = []
    for f in fs:
        m = re.search(r"(\d{4}-\d{2})", os.path.basename(f))
        if m and m.group(1) < keep_from:
            continue
        d = pd.read_csv(f, dtype={"grade": str, "grader": str, "row_id": str, "title": str})
        parts.append(d[d["card_id"].isin(ids)])
    if not parts:
        return {}
    d = pd.concat(parts, ignore_index=True).drop_duplicates(["card_id", "row_id"])
    out = {}
    for r in d.itertuples():
        k = gk_of_sale(r.grade, r.grader, r.title)
        if not k:
            continue
        out.setdefault(int(r.card_id), {}).setdefault(k, []).append((str(r.date), float(r.price)))
    return out


def pm_lines(lines):
    """The blended PriceCharting lines (Grade 9.5 / 9 / 8 / 7) of one card for its trend file, compactly: {line: [first
    month, [price or null, one a month]]} (Pre-Sales Spotcheck, 2026-11-05: the page ranks a slab from its own line, month
    by month; PSA 10's line is already in tr["pc"]). The Trend chart draws the four together behind one toggle, "9.5, 9, 8, 7"
    (2026-12-24, Brett) - each blends every grader."""
    out = {}
    for c, v in (lines or {}).items():
        if c == "psa_10" or not v:
            continue
        by = {str(ym)[:7]: p for ym, p in v}
        first, last = min(by), max(by)
        y, m = int(first[:4]), int(first[5:7])
        vals = []
        while f"{y}-{m:02d}" <= last:
            p = by.get(f"{y}-{m:02d}")
            vals.append(None if p is None else round(float(p), 2))
            m += 1
            if m > 12:
                y, m = y + 1, 1
        out[c] = [first, vals]
    return out


def load_pc_monthly(cd, ids):
    out = {}
    for f in sorted(glob.glob(os.path.join(cd, "pricecharting", "pc_graded_monthly_*.csv.gz"))):
        d = pd.read_csv(f)
        d = d[d["card_id"].isin(ids)]
        for r in d.to_dict("records"):
            c = out.setdefault(int(r["card_id"]), {})
            for col in PC_LINES:
                v = r.get(col)
                if v is not None and v == v and v != "":
                    c.setdefault(col, []).append([str(r["month"])[:7], round(float(v), 2)])
    return out


def load_snap_history(snap_dir, ids, pw):
    """{card id: {column: [(date, price)]}} from the encrypted daily snapshots - only the graded columns, only our cards."""
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    out = {}
    idset = set(ids)
    for path in sorted(glob.glob(os.path.join(snap_dir, "pc_catalog_*.csv.gz*"))):
        m = re.search(r"(\d{4}-\d{2}-\d{2})", os.path.basename(path))
        if not m:
            continue
        blob = open(path, "rb").read()
        if path.endswith(".enc"):
            if not pw:
                continue
            key = hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), blob[:16], 600_000)
            try:
                blob = AESGCM(key).decrypt(blob[16:28], blob[28:], None)
            except Exception:
                continue
        df = pd.read_csv(io.BytesIO(gzip.decompress(blob)), dtype=str, usecols=lambda c: c == "id" or c in SNAP_COLS).fillna("")
        if "id" not in df.columns:
            continue
        df["id"] = pd.to_numeric(df["id"], errors="coerce")
        df = df[df["id"].isin(idset)]
        for col in SNAP_COLS:                               # column-wise (every PriceCharting card now, 2026-10-30)
            if col not in df.columns:
                continue
            v = pd.to_numeric(df[col].str.replace("$", "", regex=False).str.replace(",", "", regex=False).str.strip(), errors="coerce")
            ok = v > 0
            for cid, p in zip(df["id"][ok].astype(int), v[ok]):
                out.setdefault(int(cid), {}).setdefault(col, []).append((m.group(1), float(p)))
    return out


# ---------------- statistics (build_catalog.py's formulas, on one price series) ----------------
# ---------------- the same figures from one grade and grader's own sales (2026-11-05, Brett: "for the stats, i am thinking
# we just use pc for all of them"): PriceCharting has a daily price of its own only for PSA 10 and CGC 10, so the other
# grades (and a CGC 10 that is PriceCharting's 0.40 x PSA 10 formula) take theirs from the sales PriceCharting recorded of
# that exact grade and grader, as of the day the card's page was last read. Range 90d and Volatility need a daily price:
# none for these rows (the page says why). ----------------
SALES_D7_MIN, SALES_D30_MIN, SALES_TS_MIN, SALES_TS_SPAN = 5, 3, 5, 30


def sales_stats(sales, asof):
    """sales [(YYYY-MM-DD, price)] of one grade and grader -> ({d7, d30, ts}, [n7, n7 before, n30, n30 before, n90]):
    the median of the last 7 / 30 days against the 7 / 30 before (5+ / 3+ sales in each), and the Theil-Sen slope of
    the last 90 days' sales (5+ sales over 30+ days), % a month; all as of asof (YYYY-MM-DD)."""
    a = date.fromisoformat(asof)
    pts = []
    for d, p in sales:
        try:
            dd = date.fromisoformat(d[:10])
        except ValueError:
            continue
        if p and p > 0 and dd <= a:
            pts.append(((a - dd).days, dd, float(p)))
    out, n = {}, []
    for key, w, mn in (("d7", 7, SALES_D7_MIN), ("d30", 30, SALES_D30_MIN)):
        now = [p for ago, _, p in pts if ago < w]
        bef = [p for ago, _, p in pts if w <= ago < 2 * w]
        n += [len(now), len(bef)]
        if len(now) >= mn and len(bef) >= mn:
            out[key] = r2((statistics.median(now) / statistics.median(bef) - 1) * 100)
    W = [(dd, p) for ago, dd, p in pts if ago < 90]
    n.append(len(W))
    if len(W) >= SALES_TS_MIN and (max(d for d, _ in W) - min(d for d, _ in W)).days >= SALES_TS_SPAN:
        t = np.array([d.toordinal() for d, _ in W], dtype=float)
        L = np.log(np.array([p for _, p in W], dtype=float))
        iu = np.triu_indices(len(W), 1)
        dt, dl = (t[None, :] - t[:, None])[iu], (L[None, :] - L[:, None])[iu]
        sl = dl[dt != 0] / dt[dt != 0]                       # pairs on one day carry no slope
        if sl.size:
            out["ts"] = r2((np.exp(float(np.median(sl)) * 30) - 1) * 100)
    return out, n


def sales_drift(sales, asof, cover):
    """Volume drift: [sales in the last 30 days, sales in the 30 before, asof] of one grade and grader as of asof - only when our
    record of the grade is complete back 60 days (cover: the day it is complete from; PriceCharting lists only its latest
    30 sales of a grade, and the collector re-reads a busy grade before any scrolls off), else None."""
    a = date.fromisoformat(asof)
    if not cover or cover > (a - timedelta(days=60)).isoformat():
        return None
    now = bef = 0
    for d, _ in sales:
        try:
            ago = (a - date.fromisoformat(d[:10])).days
        except ValueError:
            continue
        if 0 <= ago < 30:
            now += 1
        elif 30 <= ago < 60:
            bef += 1
    return [now, bef, asof]


def series_stats(pts, today):
    """pts: [(YYYY-MM-DD, price)] ascending. -> {d7, d30, pos, vol, ts} (percent), None where history is too short."""
    if len(pts) < 2:
        return {}
    dts = [date.fromisoformat(d) for d, _ in pts]
    P = np.array([p for _, p in pts], dtype=float)
    last = dts[-1]
    out = {}

    def ago(n):
        for k in range(len(dts) - 1, -1, -1):
            if (last - dts[k]).days >= n:
                return k
        return None
    for key, n in (("d7", 7), ("d30", 30)):
        k = ago(n)
        if k is not None and P[k] > 0:
            out[key] = r2((P[-1] / P[k] - 1) * 100)
    span = (last - dts[0]).days
    win = [k for k in range(len(dts)) if (last - dts[k]).days < STATS_WINDOW]
    if span >= 60 and win:
        lo, hi = P[win].min(), P[win].max()
        if hi > lo:
            out["pos"] = r2((P[-1] - lo) / (hi - lo) * 100)
    L = np.log(P)
    ch = [k for k in range(1, len(P)) if P[k] != P[k - 1] and (last - dts[k]).days < STATS_WINDOW]
    if len(ch) >= 3:
        out["vol"] = r2(statistics.median([abs(L[k] - L[k - 1]) for k in ch]) * 100)
    W = [k for k in range(len(dts)) if (last - dts[k]).days < SLOPE_WINDOW]
    if len(W) >= 10:                                        # the median of every pairwise slope (numpy: every card now)
        t = np.array([dts[k].toordinal() for k in W], dtype=float)
        iu = np.triu_indices(len(W), 1)
        dt, dl = (t[None, :] - t[:, None])[iu], (L[W][None, :] - L[W][:, None])[iu]
        sl = dl[dt > 0] / dt[dt > 0]
        if sl.size:
            out["ts"] = r2((np.exp(float(np.median(sl)) * 30) - 1) * 100)
    return out


def sales_price(sales, today):
    """PriceCharting's own sold listings for one grade and grader -> (median price, how many, window days)."""
    for days in (90, 365):
        since = (today - timedelta(days=days)).isoformat()
        ps = [p for d, p in sales if d >= since]
        if len(ps) >= 3:
            return round(statistics.median(ps), 2), len(ps), days
    return None, 0, 0


# ---------------- build ----------------
GASKS_URL = "https://raw.githubusercontent.com/" + os.environ.get("GITHUB_REPOSITORY", "driftcodedev/biotech-catelog") + "/live/gasks.bin"


def load_asks(key):
    """eBay's open graded listings as the collector last published them (live/gasks.bin, gasks.py live_doc), or None:
    not there yet, not readable, or older than ASK_STALE_D days (a collector that stopped must not leave signs behind).
    GASKS_FILE (a local path) stands in for the download in tests."""
    try:
        import forecast_math as fm
        p = os.environ.get("GASKS_FILE")
        if p:
            if not os.path.exists(p):
                return None
            blob = open(p, "rb").read()
        else:
            import requests
            r = requests.get(GASKS_URL, params={"t": int(time.time() // 600)}, timeout=60)
            if r.status_code != 200:
                return None
            blob = r.content
        doc = fm.decrypt_doc(blob, key)
        if not isinstance(doc.get("asks"), dict) or time.time() - float(doc.get("t") or 0) > graded_asks.ASK_STALE_D * 86400:
            return None
        return doc
    except Exception as e:
        print(f"graded: the eBay asks could not be read ({type(e).__name__}: {str(e)[:120]})")
        return None


GWATCH_URL = "https://raw.githubusercontent.com/" + os.environ.get("GITHUB_REPOSITORY", "driftcodedev/biotech-catelog") + "/live/gwatch.bin"


def load_gwatch(key):
    """The graded Forecasting's month lists as the collector keeps them (live/gwatch.bin, collector.py gwatch_record), or
    None. GWATCH_FILE (a local path) stands in for the download in tests."""
    try:
        import forecast_math as fm
        p = os.environ.get("GWATCH_FILE")
        if p:
            if not os.path.exists(p):
                return None
            blob = open(p, "rb").read()
        else:
            import requests
            r = requests.get(GWATCH_URL, params={"t": int(time.time() // 600)}, timeout=60)
            if r.status_code != 200:
                return None
            blob = r.content
        doc = fm.decrypt_doc(blob, key)
        return doc if isinstance(doc.get("months"), dict) else None
    except Exception as e:
        print(f"graded: the Forecasting lists could not be read ({type(e).__name__}: {str(e)[:120]})")
        return None


# ---------------- WILL IT SELL? THE SELL CHECK (2026-12-19) ----------------
# Brett: "see how many of them sold at or above my selling price, as well as how many did not". For each month's graded
# Forecasting list (the collector's gwatch.bin) and each line on it: (1) Card Ladder's sales after the day the line went on
# the list - a buyer at the list's going price or more within 30 / 60 / 90 / 180 days (yes / no / not known yet: the page
# has not been read that long after); (2) the copies of the line listed on eBay that the collector followed (gasks.py wt):
# each looked up among Card Ladder's sales of the line by its eBay item number - sold (when, for how much, after how many
# days listed), ended without a sale (gone, and the page read SELL_READ_AFTER_D days after without it), gone but not judged
# yet, or still listed. History > Sell check shows it (graded_fh.js).
SELL_WINDOWS = (30, 60, 90, 180)
SELL_READ_AFTER_D = 3                                       # a gone copy is judged once the Card Ladder page is read this long after


def sell_check(gw, wt, src, built):
    """gw: gwatch.bin; wt: gasks' followed copies {"cid|gi": {item: [first seen, last seen, first total, last total, best
    offer, listed day, gone]}}; src: {(cid, gi): (sale days, prices, {eBay item: (day, price)}, the page's read day)}. ->
    {"v", "t", "wins", "months": [{"m", "h", "t0", "t", "lines": [{...}], "sum": {...}}]} newest month first."""
    if not gw:
        return None
    out = []
    for m, M in sorted((gw.get("months") or {}).items(), reverse=True):
        lines, S_ = [], collections.Counter()
        waits = []
        for key, e in (M.get("lines") or {}).items():
            try:
                cid, gi = (int(q) for q in key.split("|"))
                std, t0 = float(e[0]), int(e[4])
            except (ValueError, TypeError, IndexError):
                continue
            d0 = int(t0 // 86400000) - 10957                     # days since 2000-01-01 (cl_sales.day_no)
            got = src.get((cid, gi))
            L = {"c": cid, "g": gi, "s": std, "p": e[1], "lm": e[2], "yr": e[3], "st": e[6] if len(e) > 6 else None, "r": e[7] if len(e) > 7 else None,
                 "d0": cl_sales.day_str(d0), "t1": e[5]}
            if got:
                dd, pp, items, rd = got
                L["rd"] = cl_sales.day_str(rd) if rd is not None else None
                after = (dd > d0) & (dd <= (rd if rd is not None else d0))
                L["n"] = int(after.sum())
                hit = after & (pp >= std - 0.005)
                L["b"] = []
                for w in SELL_WINDOWS:
                    yes = bool((hit & (dd <= d0 + w)).any())
                    L["b"].append(1 if yes else 0 if rd is not None and rd - d0 >= w else None)
                if hit.any():
                    i = int(np.flatnonzero(hit)[0])
                    L["fb"] = [cl_sales.day_str(int(dd[i])), round(float(pp[i]), 2)]
            else:
                items, rd = {}, None
                L["b"] = [None] * len(SELL_WINDOWS)
            cps = []
            for iid, q in ((wt or {}).get(key) or {}).items():
                if q[1] * 1000 < t0 - 86400 * 1000:                # gone from view before the line was on the list
                    continue
                gone = int(q[6] or 0)
                sold = items.get(str(iid))
                listed = str(q[5] or "")[:10]
                ld = cl_sales.day_no(listed) if len(listed) == 10 else int(q[0] // 86400) - 10957
                if sold:
                    st_, extra = "s", [cl_sales.day_str(int(sold[0])), round(float(sold[1]), 2), max(0, int(sold[0]) - ld)]
                elif gone:
                    gd = int(gone // 86400) - 10957
                    st_, extra = ("e" if rd is not None and rd >= gd + SELL_READ_AFTER_D else "w"), [cl_sales.day_str(gd)]
                else:
                    st_, extra = "u", [max(0, (int(q[1] // 86400) - 10957) - ld)]
                cps.append([str(iid), q[2], q[3], q[4], listed or None, cl_sales.day_str(int(q[0] // 86400) - 10957), cl_sales.day_str(int(q[1] // 86400) - 10957), st_] + extra)
                le = q[3] <= std + 0.005
                S_["cp"] += 1
                if le:
                    S_["le"] += 1
                    S_["le_" + st_] += 1
                    if st_ == "s":
                        waits.append(extra[2])
            cps.sort(key=lambda x: x[2])
            L["cp"] = cps
            lines.append(L)
            for i, b in enumerate(L["b"]):
                if b is not None:
                    S_[f"d{i}"] += 1
                    S_[f"y{i}"] += b
        lines.sort(key=lambda L: (L["r"] or 1e9, -L["s"]))
        sm = {"lines": len(lines), "dec": [S_[f"d{i}"] for i in range(len(SELL_WINDOWS))], "yes": [S_[f"y{i}"] for i in range(len(SELL_WINDOWS))],
              "st": round(sum(L["st"] for L in lines if L["st"] is not None) / max(1, sum(1 for L in lines if L["st"] is not None))) if any(L["st"] is not None for L in lines) else None,
              "cp": S_["cp"], "le": S_["le"], "le_s": S_["le_s"], "le_e": S_["le_e"], "le_w": S_["le_w"], "le_u": S_["le_u"],
              "wait": float(np.median(waits)) if waits else None, "nwait": len(waits)}
        out.append({"m": m, "h": M.get("h"), "t0": M.get("t0"), "t": M.get("t"), "sum": sm, "lines": lines})
    return {"v": 1, "t": built, "wins": list(SELL_WINDOWS), "read_after": SELL_READ_AFTER_D, "months": out}


def ask_counts(rows, plan, asks_doc):
    """x[28] for every row with a Card Ladder standard price (2026-12-19, "Will it sell?"): [copies listed on eBay at or
    under the standard, copies counted up to 1.3x it, the cheapest total, the copies kept, the sweep's time, 1 when every
    copy kept is at or under it (so there may be more: the sweep keeps the cheapest 8, 40 on a watched line)] - from the
    collector's last sweep (gasks.py); [0, 0, None, 0, t, 0] for a line the sweep walked and found none of; None for a line
    it does not walk (under $100, or its titles not told apart from another card's)."""
    asks = (asks_doc or {}).get("asks") or {}
    t1 = ((asks_doc or {}).get("last") or {}).get("t1") or (asks_doc or {}).get("t")
    caps = {int((asks_doc or {}).get("keep") or 8), int((asks_doc or {}).get("keep_w") or 40)}
    planned = {(int(c), int(gi)) for pl in (plan or {}).values() for c in pl.get("c") or [] for gi in (pl.get("g") or {})}
    n = collections.Counter()
    for x in rows:
        if len(x) != 28 or not x[24] or x[24][0] is None:
            continue
        std, cid, gi = float(x[24][0]), int(x[0]), int(x[1])
        al = (asks.get(str(cid)) or {}).get(str(gi))
        if al and asks_doc:
            L = al[1] or []
            le = sum(1 for q in L if q[1] <= std + 0.005)
            x.append([le, int(al[0]), L[0][1] if L else None, len(L), t1, 1 if L and len(L) in caps and L[-1][1] <= std + 0.005 else 0])
            n["with copies"] += 1
            n["at or under"] += le > 0
        elif asks_doc and (cid, gi) in planned:
            x.append([0, 0, None, 0, t1, 0])
            n["none listed"] += 1
        else:
            x.append(None)
            n["not walked"] += 1
    return n


def asks_plan(cd, pc_csv, snap_dir, pw, lines, out_dir, key, today):
    """asks_plan.bin for the collector's sweep (gasks.py): which card each watched Card Ladder page's own sale titles
    read as (graded_asks.build_plan - the SAME title reader and catalog the collector reads eBay's listings with), its
    printing words and its lines' standard prices. The catalog is the newest daily snapshot, as on the collector."""
    import ebay_sweep as es
    df = None
    for path in sorted(glob.glob(os.path.join(snap_dir, "pc_catalog_*.csv.gz*")), reverse=True)[:1]:
        blob = open(path, "rb").read()
        if path.endswith(".enc") and pw:
            from cryptography.hazmat.primitives.ciphers.aead import AESGCM
            blob = AESGCM(hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), blob[:16], 600_000)).decrypt(blob[16:28], blob[28:], None)
        d = pd.read_csv(io.BytesIO(gzip.decompress(blob)), dtype=str).fillna("")
        if "product-name" in d.columns and "console-name" in d.columns:
            df = d
    if df is None:                                          # no full snapshot at hand (a local test): today's download
        df = pd.read_csv(pc_csv, dtype=str).fillna("")
    quiet, es.log = es.log, (lambda *a: None)
    try:
        cat = es.Catalog(df)
    finally:
        es.log = quiet
    titles, when = {}, {}
    tdir = os.path.join(cd, "cardladder", "titles")
    for f in sorted(glob.glob(os.path.join(tdir, "base*.jsonl.gz"))) + sorted(glob.glob(os.path.join(tdir, "*", "cl_titles_*.jsonl.gz"))):
        with gzip.open(f, "rt", encoding="utf-8") as fh:
            for line in fh:
                rec = json.loads(line)
                pg, t = cl_page(rec.get("pid") or ""), rec.get("t") or 0
                if pg and t >= when.get(pg, -1):
                    titles[pg], when[pg] = rec.get("n") or [], t
    plan, n = graded_asks.build_plan(es, cat, titles, lines)
    top = max((v for p in plan.values() for v in p["g"].values()), default=0.0)
    doc = {"v": 1, "t": today.isoformat() + "T" + time.strftime("%H:%M:%SZ", time.gmtime()), "gk": GK, "min_std": graded_asks.ASK_MIN_STD,
           "low": graded_asks.ASK_LOW, "floor": round(graded_asks.ASK_LOW * graded_asks.ASK_MIN_STD, 2), "top": round(1.3 * top, 2), "plan": plan, "n": n}
    if key is None:                                         # no password (a local test): the plan for the rows' counts, no file
        return plan
    nb = write_enc(os.path.join(out_dir, "asks_plan.bin"), doc, key)
    print(f"graded: asks plan - {len(titles):,} pages with titles, {len(lines):,} pages with a priced line: " + ", ".join(f"{k} {v:,}" for k, v in sorted(n.items(), key=lambda q: -q[1]))
          + f"; sweep from ${doc['floor']:.0f} to ${doc['top']:,.0f} -> asks_plan.bin ({nb / 1e3:.0f} KB gzip)")
    return plan


def build(cd, pc_csv, snap_dir, out_dir, pw, today=None, tcg_path="tcg_facts.json.gz"):
    today = today or date.today()
    last_m = (today.replace(day=1) - timedelta(days=1)).strftime("%Y-%m")
    ids_df = load_ids(cd)
    prof = load_profiles(cd)
    prof_page = {}                                          # Card Ladder page -> its newest read, whichever card it was read for
    for o_ in prof.values():
        k_ = cl_page(o_.get("pid"))
        if k_ not in prof_page or str(o_.get("read", "")) >= str(prof_page[k_].get("read", "")):
            prof_page[k_] = o_
    pchk = load_page_check(cd)                              # the page check: {card: {"v": verdict, "off": graders, "wp": [page, owner, name]}}
    marks = load_marks(cd)
    matches = load_matches(cd)
    matched = {int(r["pricecharting_id"]): r for r in ids_df.to_dict("records") if str(r["pricecharting_id"]).isdigit()}
    # every PriceCharting card, in the Card Ladder run's order (2026-10-30); a matched card the queue lacks goes last.
    # No queue (an older card-data): the matched cards only, as before
    base = load_queue(cd)
    inq = {c for c, _ in base}
    base += [(c, None) for c in matched if c not in inq]
    cl_runs = load_cl_runs(cd)
    ids = sorted({c for c, _ in base})
    print(f"graded: {len(ids):,} PriceCharting cards (" + (f"the Card Ladder queue, " if inq else "no queue: the matched cards only, ")
          + f"{len(matched)} matched to Card Ladder), {len(prof)} Card Ladder profile reads, {len(cl_runs)} cards the run found no page for")
    pc = pd.read_csv(pc_csv, dtype=str).fillna("") if os.path.exists(pc_csv) else pd.DataFrame(columns=["id"])
    pc["id"] = pd.to_numeric(pc["id"], errors="coerce")
    dic = gt.Dictionary.load(cd)
    cl_sets, series_era = gt.load_cl_sets(cd), gt.load_series_era(cd)   # the Card Ladder side's Series and Era (gt.cl_fill, 2026-11-20)
    ser_src = collections.Counter()
    tally = gt.Tally()
    if "product-name" in pc.columns:                        # PriceCharting's [bracket] words over the whole catalog
        tally.catalog(pc["product-name"].tolist(), dic)
    pc = pc[pc["id"].isin(ids)].set_index("id")
    tcgf = load_tcg_facts(tcg_path)
    tdet = load_tcg_details(cd)
    pop_hist = load_pop_hist(cd, sorted(matched), last_m)   # for Review's Number graded: matched cards only
    psa_c, ch_c, pg_c = load_psa_certs(cd), load_ch_certs(cd), load_page_certs(cd)
    pic_c = load_pic_certs(cd)                            # the CL Cert column: certs read off Card Ladder's pictures
    cl_pg = load_cl_pages(cd)                             # ... and their cert pages, as Brett's reader read them (2026-11-17)
    pg_n = len(pg_c)                                      # the PC Cert columns: Brett's own page first, then the cert list's (2026-11-20)
    pg_c = {**list_pages(cl_pg), **pg_c}
    pc_list = 0                                           # PC Cert slabs whose page came from the cert list
    cl_cmp = [0, 0]                                       # PC Cert vs CL Cert: rows that match, rows that do not
    checks = []
    grade_diff = 0                                          # rows whose PC grade and CL grade differ (no price comparison there)
    moved_certs = down_pc = 0                               # certs moved to the grader's grade; half grades priced one grade down
    mixed_off = 0                                           # cards with one grader's Card Ladder side left out (the page check: mixed)
    ix_certs, ix_rows, ix_known = {}, {}, {}                # the scan-match index (scans.py): cert -> [card, grade], card -> grades, (grader, cert) -> card
    print(f"graded: dictionary {dic.n} terms, TCGplayer facts for {len(tcgf):,} PriceCharting cards, "
          f"TCGplayer product pages read for {sum(1 for d in tdet.values() if d.get('status') == 'ok'):,}, "
          f"population history for {len(pop_hist)} cards, {len(marks)} Review answers, "
          f"PSA cert records {sum(1 for r in psa_c.values() if r.get('status') == 'ok')}, Card Hedge cert rows {len(ch_c)}, "
          f"cert pages Brett opened {pg_n} (+ his reader's pages of the cert list, {len(cl_pg):,})")
    pop = load_pop(cd, ids)
    pc_read = load_pc_read(cd, ids)                         # grades 1-6 on record only from a read on or after LOW_FROM
    psales = load_pc_sales(cd, ids, today)
    pmon = load_pc_monthly(cd, ids)
    first_seen = {cid: min(d for v in m.values() for d, _ in v) for cid, m in psales.items() if m}
    snaps = load_snap_history(snap_dir, ids, pw) if snap_dir and os.path.isdir(snap_dir) else {}
    print(f"graded: PriceCharting pop {len(pop)}, graded sales {len(psales)}, monthly {len(pmon)}, daily history {len(snaps)} cards")
    # Card Ladder's own sales (2026-11-05, Brett: "Moving forward card ladder will be used as the primary reference point"):
    # card-data data/cardladder/lines (cl_sales.py) - the statistics columns, the standard price and the Forecast use them
    lines_dir = os.path.join(cd, "cardladder", "lines")
    clp = cl_sales.load(lines_dir) if os.path.isdir(lines_dir) else {}
    clk = {cl_page(pid): P for pid, P in clp.items()}
    recent = {}                                             # {(card, grade index): its last five sales} for the phone app (cl_sales.last_sales)
    # Card Ladder's index, one a Pokemon, read back from its own values (2026-12-26, cl_sales.fit_index): what a sale of then is worth now
    clx, clpoke = None, {k: cl_sales.poke_name(o_.get("subject")) for k, o_ in prof_page.items() if o_.get("subject")}
    try:
        clx = cl_sales.fit_index(clk, clpoke)
        print(f"graded: Card Ladder's index read back from {clx['n']:,} of its values: {len(clx['C']):,} Pokemon")
    except Exception as e:                                   # noqa: BLE001 - without it the sales stay as they sold
        print("Card Ladder's index could not be read back:", f"{type(e).__name__}: {e}")
    try:
        rnames = cl_sales.load_recent_names(os.path.join(cd, "cardladder", "recent"), cl_page)
    except Exception as e:                                   # noqa: BLE001 - without the names the sales are listed without them
        rnames = {}
        print("the sale names could not be read:", f"{type(e).__name__}: {e}")
    print(f"graded: Card Ladder sales of {len(clp):,} pages ({sum(len(v[0]) for P in clp.values() for v in P['s'].values()):,} PSA / CGC sales)")
    # each sale's photo and eBay listing (card-data cardladder/photos, 2026-12-09): the same slab sold twice, the links
    photos_dir = os.path.join(cd, "cardladder", "photos")
    # ... and the cert number read off each sale's photo (cl_certs.js, pic_certs/): which slab it was
    sale_certs = cl_sales.load_sale_certs(os.path.join(cd, "cardladder", "pic_certs"))
    psa_items, psa_sales = cl_sales.load_psa_sales(os.path.join(cd, "certs"))   # ... and the certs PSA's own cert pages name for recent sales
    phk = cl_sales.load_photos(photos_dir, cl_page, sale_certs, psa_items) if os.path.isdir(photos_dir) else {}
    print(f"graded: sale photos of {len(phk):,} pages - {sum(len(v['gh']) for P in phk.values() for v in P.values()):,} sales whose slab sold again within {cl_sales.RESOLD_DAYS} days "
          f"({sum(1 for P in phk.values() for v in P.values() for g in v['gh'].values() if g[3]):,} known by the cert number); "
          f"{sum(len(v['ce']) for P in phk.values() for v in P.values()):,} sales with a cert ({len(sale_certs):,} photos read; PSA's own lists name the cert of {len(psa_items):,} eBay sales)")
    cert_sales, cert_seen = {}, set()                       # the phone's "this exact slab sold ..." index (app/certsales.bin)
    # eBay's OPEN graded listings, the asks (the collector's gasks.py -> live/gasks.bin): copies listed under a line's price
    asks_doc = load_asks(hist_key(pw)) if pw else None
    asks = (asks_doc or {}).get("asks") or {}
    gw_doc = load_gwatch(hist_key(pw)) if pw else None          # the graded Forecasting's month lists (Sell check, 2026-12-19)
    gw_keys = {tuple(int(q) for q in k.split("|")) for M in ((gw_doc or {}).get("months") or {}).values() for k in (M.get("lines") or {})}
    gw_cids = {c for c, _ in gw_keys}
    sc_src = {}
    ask_lines, ask_n = {}, collections.Counter()            # the lines for the collector's next plan (asks_plan.bin); the sign's counts
    today_no = cl_sales.day_no(today.isoformat())
    ghost_n = [0, 0]                                        # sales left out of a row's price; rows they were left out of
    cards, rows, trends = {}, [], {}
    pk_n, pk_sig = collections.Counter(), collections.Counter()
    for cid, rank in base:
        r = matched.get(cid) or {}                          # {} = not matched to Card Ladder (yet)
        pr = prof.get(str(cid)) if r else None
        if r:                                               # a page GIVEN to its owner by the page check (card-data card_words.py,
            pg0 = cl_page(r.get("cl_profile_id", ""))       # 2026-12-21) was read under the card it was found with: the page's
            if not pr or cl_page(pr.get("pid")) != pg0:     # own read counts (a profile is the page's, whichever card it was read for)
                pr = prof_page.get(pg0) or pr
        nrow0 = len(rows)
        clg = {}                                            # gk -> [pop, cl value, last sold]
        if pr:
            for g in pr.get("graders") or []:
                for x in g.get("grades") or []:
                    k = f"{g['g']}|{x[0]}"
                    if k in GI:
                        clg[k] = [x[2], x[3], x[4]]
        mon = (pr or {}).get("monthly") or {}
        Pg = clk.get(cl_page(r.get("cl_profile_id", ""))) if pr else None   # Card Ladder's sales of the card's page
        Ph = phk.get(cl_page(r.get("cl_profile_id", ""))) if Pg else None   # ... and their photos / listings
        if Ph and cl_page(r.get("cl_profile_id", "")) not in cert_seen:      # a page shared by two cards is filed once
            cert_seen.add(cl_page(r.get("cl_profile_id", "")))
            for gk_, v_ in Ph.items():
                if gk_ not in GI:
                    continue
                for (m_, c_), ce_ in v_["ce"].items():
                    cert_sales.setdefault(("c" if gk_.startswith("cgc") else "p") + ce_, []).append(
                        [cl_sales.day_str(m_ // 1440), c_ / 100.0, v_["it"].get((m_, c_), ""), int(cid), GI[gk_]])
        off_ = (pchk.get(int(cid)) or {}).get("off")         # THE PAGE CHECK, "mixed": the page's slabs of this grader are another
        if off_ and pr:                                     # card's (Card Ladder crossed the Evolutions holo / reverse foil CGC
            cut_ = lambda d: {k: v for k, v in (d or {}).items() if k.split("|")[0] not in off_}   # noqa: E731 - numbers): no
            clg, mon = cut_(clg), cut_(mon)                 # Card Ladder side for that grader's rows, rather than the other card's
            if Pg:
                Pg = dict(Pg, s=cut_(Pg["s"]), k=cut_(Pg["k"]), m=cut_(Pg["m"]))
            Ph = cut_(Ph) if Ph else Ph
            mixed_off += 1
        rday = cl_sales.day_no(Pg["read"]) if Pg and Pg.get("read") else None
        if Pg and int(cid) in gw_cids:                       # a line of a month's Forecasting list: its sales and their eBay items, for the Sell check
            for gk_, (dd_, pp_) in Pg["s"].items():
                if gk_ in GI and (int(cid), GI[gk_]) in gw_keys:
                    it_ = {str(item_): (m_ // 1440, c_ / 100.0) for (m_, c_), item_ in (((Ph or {}).get(gk_) or {}).get("it") or {}).items()}
                    sc_src[(int(cid), GI[gk_])] = (dd_, pp_, it_, rday)
        slabs = dict((matches.get(str(cid)) or {}).get("slabs", {}))
        # A CERT GOES TO THE GRADE ITS GRADER SHOWS (2026-11-14, Brett agreed: "the grader's own word"): a PriceCharting
        # photo's cert sits under the grade of PriceCharting's sale, and PriceCharting files most CGC half grades under
        # the whole grade below (82% of the CGC certs Brett opened agreed, nearly all the rest were a CGC x.5 under x).
        # Where Brett opened the cert's page, the cert moves to the page's grade (the card is the same - only the row);
        # a cert already on that row stays.
        mv = {}
        for gk_, cert_ in slabs.items():
            g_ = gk_.split("|")[0]
            w_ = pg_c.get((g_, re.sub(r"\D", "", str(cert_ or ""))))
            pk_ = scans.grade_key(g_, (w_ or {}).get("grade", ""), (w_ or {}).get("PSA Label Type", "")) if w_ else None
            if pk_ and pk_ != gk_ and pk_ in GI:
                mv[gk_] = (pk_, cert_)
        for gk_, (pk_, cert_) in mv.items():
            if slabs.get(gk_) == cert_:
                del slabs[gk_]
        for gk_, (pk_, cert_) in mv.items():
            if pk_ not in slabs:
                slabs[pk_] = cert_
                moved_certs += 1
            else:                                            # its row has a cert already: it is not shown, but it is still ours
                ix_certs[pk_.split("|")[0] + ":" + re.sub(r"\D", "", str(cert_))] = [int(cid), GI[pk_]]
                ix_known[(pk_.split("|")[0], re.sub(r"\D", "", str(cert_)))] = int(cid)
        for gk_, cert_ in slabs.items():                     # the scan-match index: each cert we know, its card and grade
            ix_certs[gk_.split("|")[0] + ":" + re.sub(r"\D", "", str(cert_))] = [int(cid), GI[gk_]]
            ix_known[(gk_.split("|")[0], re.sub(r"\D", "", str(cert_)))] = int(cid)
        for g_, c_ in (("psa", r.get("psa_cert", "")), ("cgc", r.get("cgc_cert", ""))):
            c_ = re.sub(r"\D", "", str(c_ or ""))
            if c_:
                ix_certs.setdefault(g_ + ":" + c_, [int(cid), -1])
                ix_known.setdefault((g_, c_), int(cid))
        recs = {}                                           # (grader, cert) -> the slab as the grader says
        for g, card_cert in (("psa", r.get("psa_cert", "")), ("cgc", r.get("cgc_cert", ""))):
            for cert in [card_cert] + [v for k, v in slabs.items() if k.startswith(g + "|")]:
                a = auth_rec(g, cert, psa_c, ch_c, pg_c)
                if a:
                    recs.setdefault((g, a["cert"]), a)
        best = {}                                           # grader -> the record the card-level Auth facts come from
        for (g, _), a in recs.items():
            if a["st"] != "ok":
                continue
            rank = {"pg": 0, "psa": 1}                     # Brett's own page read, then PSA's API, then Card Hedge
            if g not in best or rank.get(a["src"], 2) < rank.get(best[g]["src"], 2):
                best[g] = a
        stats_by_col = {col: series_stats(pts, today) for col, pts in (snaps.get(cid) or {}).items()}
        pcrow = pc.loc[cid] if cid in pc.index else None
        keys = set(clg) | {k for k in mon if k in GI} | set((psales.get(cid) or {}).keys()) | set(pop.get(cid, {}).keys())
        if Pg:
            keys |= {k for k in Pg["s"] if k in GI}
        wsig, clines, cl_arr = {}, {}, {}                   # the price checks (cl_sales.py PRICE CHECKS): a grade's own signs, {grade: (standard, level before, window)}, its sales as used
        keys |= {k for k, (col, _) in PC_COL.items() if pcrow is not None and money(pcrow.get(col, "")) and k.startswith("psa|g10")}
        for k in sorted(keys, key=lambda x: GI.get(x, 99)):
            col, kind = PC_COL.get(k, (None, None))
            pc_price = money(pcrow.get(col, "")) if (pcrow is not None and col) else None
            src = kind if pc_price else None
            sp, sn, sd = sales_price((psales.get(cid) or {}).get(k, []), today)
            if k == "cgc|g10" and pc_price and pcrow is not None:
                p10 = money(pcrow.get("manual-only-price", ""))
                if p10 and abs(pc_price - round(p10 * 0.4, 2)) < 0.02:
                    src = "formula"                         # PriceCharting's CGC 10 = 0.40 x PSA 10: not a market price
            # only grader-specific PriceCharting figures (2026-10-29, Brett): its 7 / 8 / 9 / 9.5 columns blend every grader
            # and its CGC 10 can be a 0.40 x PSA 10 formula - neither is this row's grade, so neither is shown; the
            # sales PriceCharting recorded of this exact grade and grader stand in, else nothing
            col_ok = kind == "pc" and src != "formula"
            if sp is not None and src in (None, "mixed", "formula"):
                pc_price, src = sp, f"sales:{sn}:{sd}"
            elif src in ("mixed", "formula"):
                pc_price, src = None, None
            ps_list = (psales.get(cid) or {}).get(k, [])
            pc_n1 = sum(1 for d, _ in ps_list if d[:7] == last_m)
            # PriceCharting lists only the latest 30 sales of a grade: when this grade's recorded sales (or, for a quiet
            # grade, the card's) do not reach back to the start of last month, last month's count is not known
            cover = min((d for d, _ in ps_list), default=None) if len(ps_list) >= 30 else first_seen.get(cid)
            if low_grade(k):                                # grades 1-6: nothing on record before the card's first read after
                cover = None if pc_read.get(cid, "") < LOW_FROM else \
                    min((d for d, _ in ps_list), default=None) if len(ps_list) >= 30 else "0000-00-00"   # a short table is all
                                                            # PriceCharting lists, so a read after LOW_FROM covers it
            if cover is None or cover > last_m + "-03":
                pc_n1 = None
            pc_n1e = est_last_month(ps_list, last_m) if pc_n1 is None else None
            asof = (pc_read.get(cid) or today.isoformat())[:10]   # the stats from sales: as of the card's last read
            cl = clg.get(k, [None, None, None])
            m = {x[0]: x for x in mon.get(k, [])}
            cl_n1 = m[last_m][1] if last_m in m else (0 if mon.get(k) else None)
            cl_avg1 = m[last_m][2] if last_m in m else None
            # THE ANALYSIS COLUMNS ARE CARD LADDER'S (2026-11-05, Brett: "we need to change statistics to be based on card
            # ladder, the stats columns"): Δ7d / Δ30d / Range 90d / Volatility / slope / volume drift from Card Ladder's own
            # sales of this grade, as of the page's last read (cl_sales.stats); a card Card Ladder has not read has none.
            # CL Graded (last month) is now the Hodges-Lehmann middle of last month's sales (it was Card Ladder's average),
            # and the row carries the standard price (cl_sales.standard: 30 / 60 / 90 days, 3 sales) and the sales in the
            # 12 months to the read (CL Sales/yr)
            st, sx, vd, clstd, cln12, clconf = {}, None, None, None, None, None
            if Pg:
                dd, pp = Pg["s"].get(k, (np.zeros(0, np.int32), np.zeros(0)))
                kk_, mm_ = Pg["k"].get(k), Pg["m"].get(k)
                # THE SAME SLAB SOLD TWICE (cl_sales.load_photos): a sale whose slab - the same photo - sold again within
                # 60 days did not hold (unpaid, or bought back). It is left out of this row's price and figures
                gh_ = ((Ph or {}).get(k) or {}).get("gh") or {}
                ghost = []
                if gh_ and len(dd):
                    hit = np.array([(int(m_), int(round(float(p_) * 100))) in gh_ for m_, p_ in zip(mm_, pp)])
                    if hit.any():
                        ghost = [(int(dd[i]), float(pp[i]), gh_[(int(mm_[i]), int(round(float(pp[i]) * 100)))]) for i in np.flatnonzero(hit)]
                        dd, pp, kk_, mm_ = dd[~hit], pp[~hit], kk_[~hit], mm_[~hit]
                        ghost_n[0] += len(ghost)
                        ghost_n[1] += 1
                sst, sn = cl_sales.stats(dd, pp, rday)
                st = sst
                sx = [Pg["read"]] + sn if sn[-1] else 0     # [as of, n7, n7 before, n30, n30 before, n90]; 0 = no sale in 90 days
                vd = [cl_sales.count(dd, rday, 30), cl_sales.count(dd, rday - 30, 30), Pg["read"]]
                c1, n1c = cl_sales.last_month(dd, pp, last_m)
                cl_avg1, cl_n1 = c1, n1c
                sp_, span_, nsp_ = cl_sales.standard(dd, pp, rday)
                clstd = [sp_, span_, nsp_, Pg["read"]]
                if sp_ and len(dd):                         # the phone's last five sales (2026-12-25): the same sales the price is made from
                    L5 = cl_sales.last_sales(dd, pp, mm_, rday, k, ((rnames.get(cl_page(r.get("cl_profile_id", ""))) or {}).get(k)))
                    ok5 = [q[1] for q in L5 if not q[3] and q[0] < cl_sales.RECENT_DAYS]
                    recent[(int(cid), GI[k])] = {"l": L5, "x": sale_index(clx, clpoke.get(cl_page(r.get("cl_profile_id", ""))), L5, rday, own_value(Pg, k)), "end": rday, "rd": Pg["read"], "p": round(sum(ok5) / len(ok5), 2) if ok5 else None}
                if sp_:
                    wsig[k] = cl_sales.window_signs(dd, pp, rday, span_, sp_)
                    clines[k] = (sp_, cl_sales.prior_level(dd, pp, rday, span_), span_)
                    cl_arr[k] = (dd, pp, kk_, mm_)
                    # rl: a sale left out above that would have stood in the window, 15%+ above the sale that followed
                    rl = [g_ for g_ in ghost if rday - span_ < g_[0] <= rday and g_[2][1] <= cl_sales.RESOLD_DROP * g_[1]]
                    if rl:
                        g_ = max(rl, key=lambda q: q[1])
                        wsig[k].append(["rl", round(g_[1], 2), round(g_[2][1], 2), cl_sales.day_str(g_[0]), cl_sales.day_str(g_[2][0] // 1440), len(rl), g_[2][3]])
                cln12 = cl_sales.count(dd, rday, 365)
                cvn = cl_sales.value_now(Pg, k)
                clconf = cvn[1] if cvn else None
            mk = marks.get((str(cid), k))
            if not (pc_price or cl[1] or cl[2] or mon.get(k) or ps_list or (Pg and k in Pg["s"])):
                continue                                    # a grade with a population and no price or sale anywhere: no row
            # HALF GRADES ROUND DOWN ON THE PRICECHARTING SIDE (2026-11-14, Brett: "for the PC columns, even though those
            # prices aren't built into the forecast, I agree that rounding down is probably better, and maybe we can show a
            # little symbol"): a half grade (PSA 8.5, CGC 7.5 ...) with no PriceCharting price of its own shows the whole
            # grade below's (PriceCharting files most half grades there) - src "down:<grade>:<n>:<days>", the page's ↓
            lo_ = scans.lower_grade(k) if k.split("|")[1].endswith("_5") else None
            if pc_price is None and lo_:
                sp2, sn2, sd2 = sales_price((psales.get(cid) or {}).get(lo_, []), today)
                if sp2 is not None:
                    pc_price, src = sp2, f"down:{lo_}:{sn2}:{sd2}"
                    down_pc += 1
            # last month's PriceCharting price of this grade and grader: the Hodges-Lehmann estimate of the sales it
            # recorded of it, else (PSA 10 only) its monthly PSA 10 chart value. Its 9 / 9.5 / 8 / 7 chart lines blend
            # every grader, so they are not used (2026-10-29, Brett: "if we dont have last month data then blank it or
            # not read it"): "none" = our record reaches back past the start of last month and holds no such sale,
            # "not_read" = it does not reach back that far yet
            m1 = [p for d, p in ps_list if d[:7] == last_m]
            pc1 = [r2(hodges_lehmann(m1)), len(m1), "hl"] if m1 else None
            if pc1 is None and k == "psa|g10":
                pts = dict((x[0], x[1]) for x in (pmon.get(cid) or {}).get("psa_10", []))
                if last_m in pts:
                    pc1 = [r2(pts[last_m]), None, "chart"]
            if pc1 is None:
                pc1 = [None, 0, "none"] if pc_n1 is not None else [None, None, "not_read"]
            if pc1[0] is None and lo_:                       # a half grade with no sale of its own last month: the grade below's, ↓
                m1d = [p for d, p in (psales.get(cid) or {}).get(lo_, []) if d[:7] == last_m]
                if m1d:
                    pc1 = [r2(hodges_lehmann(m1d)), len(m1d), "down", lo_]
            # each side's own grade for this row (2026-10-29, Brett: "we should have two grade columns ... CL grade and PC
            # grade"; "the grade for CL is derived from the CL website"): a side that has no such grade says none, and a
            # price is compared only where the two grades are the same
            pgl, pgf = pc_grade(k, pc1, ps_list, pc_price, src, pop.get(cid, {}).get(k))
            if (pc1[2] == "down" or (pc1[0] is None and src and str(src).startswith("down:"))) and lo_:   # PriceCharting's grade here: the one below
                pgl, pgf = grade_label(lo_) + " ↓", "down"
            cgl, cgf = cl_grade(pr, k, mon)
            if pgl and cgl and pgf != "down" and grade_norm(pgl) != grade_norm(cgl):
                grade_diff += 1
            ar = auth_rec(k.split("|")[0], slabs.get(k), psa_c, ch_c, pg_c)
            if ar and ar.get("src") == "pg" and (pg_c.get((k.split("|")[0], ar["cert"])) or {}).get("_list"):
                pc_list += 1
            auth = None if not ar else [ar["st"], ar.get("grade") or None, ar.get("label") or None, ar.get("pop"), ar.get("poph"),
                                        ar.get("src"), ar["cert"], ar.get("popq"), ar.get("read") or None, ar.get("est")]
            rows.append([cid, GI[k], r2(pc_price), src, pc_n1, pop.get(cid, {}).get(k), r2(cl[1]), r2(cl[2]), cl_n1,
                         r2(cl_avg1), cl[0], st.get("d7"), st.get("d30"), st.get("pos"), st.get("vol"), st.get("ts"),
                         (mk or {}).get("v"), (mk or {}).get("reason") or None, pc1, auth, [pgl, pgf, cgl, cgf], pc_n1e,
                         vd, sx, clstd, cln12, clconf, None])
        # THE PRICE CHECKS (2026-12-09, cl_sales.py PRICE CHECKS): x[27] = [tier, [[sign, figures...]], the window's sales
        # newest first] on a row whose Card Ladder price shows a tested warning sign - tier 2 leaves the recommendations
        # (Forecasting, Recording's money, the phone's buys) for the Suspect prices list, tier 1 only shows a warning
        if clines:
            csig = cl_sales.card_signs({k_: v_[:2] for k_, v_ in clines.items()})
            pg_ = cl_page(r.get("cl_profile_id", ""))
            for k_, v_ in clines.items():                   # the collector's plan: every line with a standard price, by page
                al_ = ask_lines.setdefault(pg_, {"c": set(), "g": {}})
                al_["c"].add(int(cid))
                al_["g"][GI[k_]] = v_[0]
            for x in rows[nrow0:]:
                k_ = GK[x[1]]
                sg = (wsig.get(k_) or []) + (csig.get(k_) or [])
                # copies listed on eBay well under the price, for a week or more (graded_asks.judge)
                aline = (asks.get(str(cid)) or {}).get(str(x[1])) if k_ in clines else None
                if aline:
                    ask_n["lines with asks"] += 1
                    dd, pp, kk_, mm_ = cl_arr[k_]
                    aq = graded_asks.judge(clines[k_][0], aline, today_no, cl_sales.prior_low(dd, pp, rday, clines[k_][2]), cl_sales.day_no)
                    if aq:
                        sg = sg + [aq]
                        ask_n[aq[0]] += 1
                if not sg:
                    continue
                sg = [[q[0], GI.get(q[1], -1)] + q[2:] if q[0] == "an" else q for q in sg]   # the next grade up by its index
                dd, pp, kk_, mm_ = cl_arr[k_]
                x[27] = [cl_sales.sign_tier(sg), sg, cl_sales.window_sales(dd, pp, kk_, rday, clines[k_][2], minutes=mm_, items=((Ph or {}).get(k_) or {}).get("it"), certs=((Ph or {}).get(k_) or {}).get("ce"))]
                if aline:                                   # the listings themselves, for the pop-up: [item, total, best offer, feedback, percent, listed, title]
                    x[27].append([int(aline[0]), [[q[0], q[1], q[2], q[4], q[5], q[6], q[7]] for q in aline[1]], (asks_doc.get("last") or {}).get("t1") or asks_doc.get("t")])
                pk_n[x[27][0]] += 1
                for q in sg:
                    pk_sig[q[0]] += 1
        if len(rows) > nrow0:
            ix_rows[str(cid)] = sorted({x[1] for x in rows[nrow0:]})
        if not r and len(rows) == nrow0:
            continue                                        # no PriceCharting price or sale of any PSA / CGC grade: no rows
        pname = str(pcrow.get("product-name", "")) if pcrow is not None else ""
        pset = str(pcrow.get("console-name", "")) if pcrow is not None else ""
        mnum = re.search(r"#(\S+)\s*$", pname)
        tid = str(r.get("tcgplayer_id", "") or (pcrow.get("tcg-id", "") if pcrow is not None else "") or "").split(".")[0]
        ps = gt.pc_side(pname, pset, mnum.group(1) if mnum else "", tcgf.get(str(cid)), dic, tdet.get(tid) if tid else None)
        cs = gt.cl_side(pr, (matches.get(str(cid)) or {}).get("cl", []), dic)
        pc_year = pcrow.get("release-date", "") if pcrow is not None else ""
        aside = {}
        for g, a in best.items():
            src = (g if g in ("psa", "cgc") else "ch") if a["src"] == "pg" else a["src"]   # a page Brett opened: PSA's / CGC's own fields
            aside[g] = gt.auth_side({"src": src, "page": a["src"] == "pg", "subject": a.get("subject"), "brand": a.get("brand"),
                                     "category": a.get("category"), "variety": a.get("variety"), "label": a.get("label"),
                                     "year": a.get("year"), "number": a.get("number"), "desc": a.get("desc"),
                                     "language": a.get("language")}, dic)
        au = merge_sides(aside.values()) if aside else None
        fc = gt.compare(ps, cs, pc_year, (pr or {}).get("year")) if r else {}   # PC vs CL: only with a Card Ladder card
        afc = {g: gt.compare_auth(s_, ps, cs, pc_year, (pr or {}).get("year")) for g, s_ in aside.items()}
        # the Card Ladder side's Series and Era, from Card Ladder alone (gt.cl_fill) - after the checks above, which
        # stay on the words; before the tallies and the card's own lists, which carry the filled series and era
        sf = ""
        if pr:
            pages_ = []
            for k_, pic_ in (pr.get("imgs") or {}).items():
                x_ = pic_c.get(pic_) if k_.endswith("|base") else None
                w_ = cl_pg.get((k_.split("|")[0], re.sub(r"\D", "", x_[1] or ""))) if x_ and x_[0] == "ok" else None
                if w_:
                    pages_.append((w_.get("set") or "", w_.get("variety") or ""))
            sf = gt.cl_fill(cs, pr, cl_sets, series_era, pages_, dic)
            ser_src[sf or "none"] += 1
        tally.side(cid, "pc", ps)
        if r:
            tally.side(cid, "cl", cs)
        if au:
            tally.side(cid, "auth", au)
        a1 = afc.get("psa") or afc.get("cgc") or {}
        for f, (a, b, res) in fc.items():
            checks.append([cid, f, a if a is not None else "", b if b is not None else "", res,
                           (a1.get(f) or ["", ""])[0], (a1.get(f) or ["", ""])[1]])
        wp_ = (pchk.get(int(cid)) or {}).get("wp") if not r else None   # on another card's page (the page check): no match, and why
        cls = "read" if pr else "nomatch" if (not r and (wp_ or cl_runs.get(cid) == "nomatch")) else "pending"
        if not r:                                           # not matched (yet): the PriceCharting side and the slabs only
            tp = {c: v for c in gt.CATS for v in [ps.terms(c)] if v}
            ta = {c: v for c in gt.CATS for v in [au.terms(c)] if v} if au else {}
            u = {k: v for k, v in (("pc", list(ps.unid)), ("auth", list(au.unid) if au else [])) if v}
            c0 = {"pn": ps.num, "pnf": ps.num_from, "pr": ps.rarity_text, "prf": ps.rarity_from, "pf": ps.finish_text,
                  "pff": ps.finish_from, "ps": ps.shown("Special"), "pif": ps.artist_from,
                  "ser": [ps.shown("Series"), "", au.shown("Series") if au else ""], "era": [ps.shown("Era"), "", au.shown("Era") if au else ""],
                  "t": {k: v for k, v in (("pc", tp), ("auth", ta), ("u", u)) if v},
                  "a": {g: {"cert": best[g]["cert"], "src": best[g]["src"], "name": s_.name, "set": s_.set_name, "num": s_.num,
                            "year": s_.year, "lang": s_.lang, "ls": s_.lang_said, "rar": s_.shown("Rarity"), "fin": s_.shown("Finish"),
                            "sp": s_.shown("Special"), "from": s_.source, "spec": best[g].get("spec", ""), "desc": best[g].get("desc", ""),
                            "ch": best[g].get("ch"), "fc": {f: v[1] for f, v in afc[g].items()}, "read": best[g].get("read", "")}
                        for g, s_ in aside.items()},
                  "aw": sorted({g for (g, _), x in recs.items() if x["st"] == "wait"}), "tcg": tid,
                  "certs": slabs}
            c0 = {k: v for k, v in c0.items() if v not in ("", None, [], {}) and v != ["", "", ""]}
            c0["pi"] = ps.artist                            # '' = TCGplayer shows none, None = not read: both mean something
            c0["cls"], c0["qr"] = cls, rank
            if wp_:
                c0["wp"] = wp_
            cards[str(cid)] = c0
            tr = {"pc": {PC_LINES[c]: v for c, v in (pmon.get(cid) or {}).items() if c == "psa_10"}, "ps": {}, "pm": pm_lines(pmon.get(cid))}
            for k, sl in (psales.get(cid) or {}).items():
                by = {}
                for d, p in sl:
                    by.setdefault(d[:7], []).append(p)
                tr["ps"][k] = [[ym, len(v), round(hodges_lehmann(v), 2)] for ym, v in sorted(by.items())]
            if snaps.get(cid, {}).get("manual-only-price"):
                tr["pd"] = [[d, p] for d, p in snaps[cid]["manual-only-price"]][-120:]
            trends[cid] = tr
            continue
        cards[str(cid)] = {
            "cls": cls, "qr": rank,
            "pn": ps.num, "pnf": ps.num_from, "pr": ps.rarity_text, "prf": ps.rarity_from, "pf": ps.finish_text,
            "pff": ps.finish_from, "ps": ps.shown("Special"), "pi": ps.artist, "pif": ps.artist_from,
            "cn": cs.num, "cnf": cs.num_from, "cr": cs.rarity_text, "cf": cs.finish_text, "cs": cs.shown("Special"),
            "ser": [ps.shown("Series"), cs.shown("Series"), au.shown("Series") if au else ""],
            "era": [ps.shown("Era"), cs.shown("Era"), au.shown("Era") if au else ""],
            "sf": sf,                                        # where the CL series came from: t set table / w its own words / c a CL cert's page
            "t": {"pc": {c: ps.terms(c) for c in gt.CATS},
                  "cl": {c: cs.terms(c) for c in gt.CATS},
                  "auth": {c: au.terms(c) for c in gt.CATS} if au else {},
                  "u": {"pc": list(ps.unid), "cl": list(cs.unid), "auth": list(au.unid) if au else []}},
            "a": {g: {"cert": best[g]["cert"], "src": best[g]["src"], "name": s_.name, "set": s_.set_name, "num": s_.num,
                      "year": s_.year, "lang": s_.lang, "ls": s_.lang_said, "rar": s_.shown("Rarity"), "fin": s_.shown("Finish"),
                      "sp": s_.shown("Special"), "from": s_.source, "spec": best[g].get("spec", ""), "desc": best[g].get("desc", ""),
                      "ch": best[g].get("ch"), "fc": {f: v[1] for f, v in afc[g].items()}, "read": best[g].get("read", "")}
                  for g, s_ in aside.items()},
            "aw": sorted({g for (g, _), x in recs.items() if x["st"] == "wait"}),   # graders with a cert not looked up yet
            "fc": {f: v[2] for f, v in fc.items()},
            "pg": pop_hist.get(cid, {}),
            "pid": r.get("cl_profile_id", ""), "spec": r.get("psa_spec", ""), "cgc": r.get("cgc_id", "") or "",
            "pcert": r.get("psa_cert", ""), "ccert": r.get("cgc_cert", ""), "st": r.get("status", ""),
            "by": r.get("confirmed_by", ""), "note": r.get("note", "")[:200],
            "cl": [pr.get(x) for x in ("label", "year", "set", "number", "subject", "variation", "image")] if pr else None,
            "read": (pr or {}).get("read", ""), "tcg": r.get("tcgplayer_id", ""),
            "certs": slabs,
            "imgs": {k.rsplit("|", 1)[0]: v for k, v in ((pr or {}).get("imgs") or {}).items() if k.endswith("|base") and k.rsplit("|", 1)[0] in GI},
        }
        # the CL Cert column (2026-11-10, Brett: "these columns will show data that from the cl cert number. the cl cert
        # number can be found in the images"): per grade, what cl_certs.js read off that grade's picture (the one Review
        # shows) - [status, cert]; "wait" = not read yet (or a failed download still to be tried again)
        clc = {}
        for gk_, pic in cards[str(cid)]["imgs"].items():
            x_ = pic_c.get(pic)
            clc[gk_] = ["wait", ""] if not x_ or (x_[0] == "err" and x_[2] < 3) else [x_[0], x_[1] if x_[0] == "ok" else ""]
        if clc:
            cards[str(cid)]["clc"] = clc
        # THE CL CERT COLUMNS AND THE PC/CL CERT MATCH (2026-11-17): what the grader says of each grade's CL Cert slab -
        # its cert page as Brett's reader read it (clcerts.py -> cardladder/cert_pages, once a day) - read the way the
        # PC Cert columns are (auth_side); then the PC Cert (the row's grader's, else the other's) against it, cert_check.
        # clx[gk] = [name, set, number, rarity, finish, special, year, language, grade, label, pop, pop higher, estimate,
        # read, match | mismatch | pc wait | pc none, [fields that differ], the PC Cert's grader, series, era]. A mismatch is
        # only flagged: nothing is re-paired (Brett reviews). Series and era (2026-11-20) are for Review's CL Cert column:
        # the series the cert page names, and that series' era.
        clx = {}
        for gk_, cc_ in clc.items():
            g_ = gk_.split("|")[0]
            w = cl_pg.get((g_, re.sub(r"\D", "", cc_[1] or ""))) if cc_[0] == "ok" else None
            if not w:
                continue
            cw = {"subject": w.get("name"), "brand": w.get("set"), "category": w.get("category"), "variety": w.get("variety"),
                  "label": w.get("label") if g_ == "psa" else None, "year": w.get("year"), "number": w.get("number"),
                  "language": w.get("language")}
            s_ = gt.auth_side(dict(cw, src=g_, page=True), dic)
            pg_ = g_ if g_ in best else next(iter(sorted(best)), None)
            if pg_:
                pw_, pexact_ = cert_words(pg_, best[pg_])
                ok_, diff_ = cert_check(pg_, pw_, pexact_, g_, cert_words(g_, cw)[0])
                m_ = ["match" if ok_ else "mismatch", diff_, pg_]
                cl_cmp[0 if ok_ else 1] += 1
            else:
                m_ = ["pc wait" if any(x["st"] == "wait" for x in recs.values()) else "pc none", [], ""]
            clx[gk_] = [s_.name or "", s_.set_name or "", s_.num or "", s_.shown("Rarity"), s_.shown("Finish"), s_.shown("Special"),
                        s_.year or "", s_.lang or "", w.get("grade") or "", (w.get("label") or "") if g_ == "psa" else None,
                        toint(w.get("pop")), toint(w.get("pop_higher")), tofloat(w.get("estimate")) if g_ == "psa" else None,
                        str(w.get("read_at") or "")[:10]] + m_ + [s_.shown("Series") or "",
                                                                  gt.shown_terms(gt.era_terms(s_.t["Series"], series_era))]
        if clx:
            cards[str(cid)]["clx"] = clx
        lr = sorted(match_pairs(mon, psales.get(cid) or {}, (pmon.get(cid) or {}).get("psa_10", [])))
        cards[str(cid)]["mc"] = {"n": len(lr), "r": round(math.exp(lr[len(lr) // 2]), 2) if lr else None,
                                 "far": round(sum(1 for v in lr if abs(v) > math.log(1.5)) / len(lr), 2) if lr else None}
        ma = marks.get((str(cid), "card"))                  # the answer for the whole card (Review: Same card / Not the same card)
        # ... about the Card Ladder page it was given for (2026-10-30): once the Card Ladder run finds the card another
        # page, an old "Not the same card" no longer hides it (matched-<spec> and psa-<spec> are the same page)
        same_page = lambda a, b: bool(a) and bool(b) and (a == b or a.split("-", 1)[-1] == b.split("-", 1)[-1] and {a.split("-")[0], b.split("-")[0]} <= {"matched", "psa"})
        if ma and ma.get("profile") and not same_page(ma["profile"], r.get("cl_profile_id", "")):
            ma = None
        if ma and ma.get("v") in (0, 1):
            cards[str(cid)]["ma"] = {"v": ma["v"], "t": ma["t"], "note": (ma.get("note") or "")[:300]}
        tr = {"cl": ({k: cl_sales.monthly(*v, cl_sales.own_values(Pg, k)) for k, v in Pg["s"].items() if k in GI} if Pg else   # [YYYY-MM, n, Hodges-Lehmann, Card Ladder's value at the month's end]
                     {k: [[x[0], x[1], x[2]] for x in v] for k, v in mon.items() if k in GI}),          # (no sales on file: CL's averages)
              "pc": {PC_LINES[c]: v for c, v in (pmon.get(cid) or {}).items() if c == "psa_10"},   # the 9 / 9.5 / 8 / 7 lines blend every grader
              "ps": {}, "pm": pm_lines(pmon.get(cid))}           # ... kept apart: Pre-Sales Spotcheck, and the chart's one toggle for the four
        for k, sl in (psales.get(cid) or {}).items():
            by = {}
            for d, p in sl:
                by.setdefault(d[:7], []).append(p)
            tr["ps"][k] = [[ym, len(v), round(hodges_lehmann(v), 2)] for ym, v in sorted(by.items())]
        if snaps.get(cid, {}).get("manual-only-price"):    # this month's PSA 10 from the daily history, when the chart line has not caught up
            tr["pd"] = [[d, p] for d, p in snaps[cid]["manual-only-price"]][-120:]
        trends[cid] = tr
    for i, cid in enumerate(sorted(trends)):               # trend files: 300 cards each, in card id order (card ids run to
        cards[str(cid)]["sh"] = i // SHARD                  # 13 million, so id // 300 would scatter them over thousands of files)
    mcfit = fit_match(cards)
    for c in cards.values():
        if "mc" in c:
            c["mc"]["lv"] = match_level(c["mc"], mcfit["ratio"], mcfit["far"]) if c["mc"]["n"] else "thin"
    print(f"graded: match check - " + ", ".join(f"{lv} {sum(1 for c in cards.values() if c.get('mc', {}).get('lv') == lv)}" for lv in ("wrong", "mixed", "agree", "thin"))
          + f"; thresholds {mcfit['ratio']} x in {mcfit['far']:.0%} of months (" + (f"fitted to {mcfit['n']} answers, balanced accuracy {mcfit['acc']}" if mcfit["fitted"]
          else f"fixed: {mcfit['n']} card answers so far, {MC_FIT_MIN} needed with {MC_FIT_EACH}+ of each") + ")")
    key = hist_key(pw) if pw else None
    write_card_data(cd, tally, checks, today, cards)
    val = card_values(rows)                                 # the $50 rule (MIN_CARD_VALUE): cheaper cards are not listed
    keep = {cid for cid, v in val.items() if v >= MIN_CARD_VALUE}
    n_before = len(cards)
    rows = [x for x in rows if x[0] in keep]
    cards = {k: v for k, v in cards.items() if int(k) in keep}
    trends = {cid: tr for cid, tr in trends.items() if cid in keep}
    print(f"graded: {len(cards):,} of {n_before:,} cards worth ${MIN_CARD_VALUE:.0f}+ on PriceCharting or Card Ladder (any grade) are listed")
    doc = {"v": 2, "built": today.isoformat(), "lastm": last_m, "gk": GK, "cards": cards, "rows": rows,
           "terms": tally.lists(), "dict": {"n": dic.n}, "canon": dic.canon(), "dect": decisions_t(cd),
           "markt": max((m["t"] for m in marks.values()), default=0), "mcfit": mcfit,
           "shard": SHARD, "cols": ["pc", "gi", "pcp", "src", "pcn1", "pcpop", "clv", "cll", "cln1", "clavg1", "clpop",
                                    "d7", "d30", "pos", "vol", "ts", "mark", "reason", "pc1", "auth", "grades", "pcn1e",
                                    "vd", "sx", "clstd", "cln12", "clconf"], "stats": "cl",
           "cls": {k: sum(1 for c in cards.values() if c.get("cls") == k) for k in ("read", "pending", "nomatch")},
           "certs_read": {"psa": sum(1 for x in psa_c.values() if x.get("status") == "ok"), "ch": sum(1 for x in ch_c.values() if x.get("status") in ("ok", "no_card"))}}
    # the Forecast tab's Graded cards > Forecasting (2026-11-04): the raw model's method on PriceCharting's graded lines
    # (graded_forecast.py) - its odds tables and today's rank of each listed card's lines; a failure leaves the page an
    # error to show, never the build broken
    # 2026-11-05: on Card Ladder's own sales - the cards whose Card Ladder page is read and not answered "Not the same card"
    # (Brett: no PriceCharting fallback while a card waits for the Card Ladder run)
    link = {int(k): c["pid"] for k, c in cards.items() if c.get("cls") == "read" and c.get("pid") and (c.get("ma") or {}).get("v") != 0}
    FP = None
    try:
        import graded_forecast
        FP = graded_forecast._prep(cd, keep, today, pages=clp, link=link, meta=fc_meta(cd, cards, pc),
                                   off={c: x["off"] for c, x in pchk.items() if x.get("off")})
        doc["fc"] = graded_forecast.build(cd, keep, today, P=FP) if FP is not None else {"err": "no Card Ladder sales for the listed cards yet"}
        lvl = doc["fc"].get("level") or {}
        print(f"graded forecast: {doc['fc'].get('n_ranked', 0):,} of {doc['fc'].get('n_lines', 0):,} Card Ladder lines have a standard price and are read "
              f"({doc['fc'].get('n_cards', 0):,} cards), month {doc['fc'].get('month')}, market level {lvl.get('now')} "
              f"(heat {lvl.get('heat')}, {lvl.get('n_pass')} of {lvl.get('n_gated')} busy seasoned PSA lines pass the rules), "
              f"{len(doc['fc'].get('tables') or {})} odds tables, lines by cell {dict(zip(doc['fc'].get('cells') or [], doc['fc'].get('n_cells') or []))}, "
              f"{doc['fc'].get('n_beyond', 0):,} beyond history (no Chance): {lvl.get('beyond')}")
        if FP is not None:                                   # each line's month-by-month figures for Pre-Sales Spotcheck and the
            add_cf(trends, FP, graded_forecast)              # Recorded Purchases' actuals (the model's own numbers)
    except Exception as e:                                   # noqa: BLE001
        doc["fc"] = {"err": f"{type(e).__name__}: {e}"}
        print("graded forecast failed:", doc["fc"]["err"])
    ask_plan = None
    try:                                                    # the collector's plan for its next sweep (never stops the build) - before
        ask_plan = asks_plan(cd, pc_csv, snap_dir, pw, ask_lines, out_dir, key, today)   # graded.bin: the rows' eBay counts use it
    except Exception as e:
        print(f"graded: the asks plan was not written ({type(e).__name__}: {str(e)[:200]})")
    try:                                                    # each row's copies listed on eBay at or under its price (x[28], 2026-12-19)
        akn = ask_counts(rows, ask_plan, asks_doc)
        print("graded: eBay copies by row - " + ", ".join(f"{k} {v:,}" for k, v in akn.most_common()))
    except Exception as e:                                   # noqa: BLE001
        print(f"graded: the eBay counts by row failed ({type(e).__name__}: {str(e)[:200]})")
    try:                                                    # History > Sell check (2026-12-19)
        doc["sell"] = sell_check(gw_doc, (asks_doc or {}).get("wt"), sc_src, doc.get("built"))
        if doc["sell"]:
            print(f"graded: Sell check - {len(doc['sell']['months'])} month list(s), " + "; ".join(
                f"{M['m']}: {M['sum']['lines']} lines, buyer at the price in 30 days {M['sum']['yes'][0]} of {M['sum']['dec'][0]} known, "
                f"{M['sum']['le']} eBay copies at or under it followed ({M['sum']['le_s']} sold, {M['sum']['le_e']} ended unsold, {M['sum']['le_u']} still up)"
                for M in doc["sell"]["months"][:3]))
        else:
            print("graded: Sell check - no Forecasting list sent yet")
    except Exception as e:                                   # noqa: BLE001
        doc["sell"] = None
        print(f"graded: the Sell check failed ({type(e).__name__}: {str(e)[:200]})")
    if key is None:
        print("graded: no SITE_PASSWORD - nothing written")
        return doc, trends
    n = write_enc(os.path.join(out_dir, "graded.bin"), doc, key)
    try:
        write_phone(out_dir, doc, key)                       # the phone version + Review's detail files (2026-12-09)
    except Exception as e:                                   # noqa: BLE001
        print("graded: phone version failed:", f"{type(e).__name__}: {e}")
    print(f"CL Cert pages: {len(cl_pg):,} certs read by Brett's reader; PC Cert vs CL Cert: {cl_cmp[0]:,} rows match, "
          f"{cl_cmp[1]:,} do not; {pc_list:,} PC Cert rows show a page from the cert list")
    print(f"CL Series / Era: {sum(ser_src.values()):,} cards with a Card Ladder page - series from the set table {ser_src['t']:,}, "
          f"Card Ladder's own words {ser_src['w']:,}, a CL cert's page {ser_src['c']:,}, none {ser_src['none']:,} "
          f"({len(cl_sets)} set table rows, {len(series_era)} series with an era)")
    print(f"graded: price checks - {pk_n[2]:,} rows out of the recommendations (Suspect prices), {pk_n[1]:,} with a warning; signs " + ", ".join(f"{k} {v:,}" for k, v in pk_sig.most_common()))
    print(f"graded: {ghost_n[0]:,} sales whose slab sold again were left out of the prices of {ghost_n[1]:,} rows")
    print(f"graded: eBay asks - " + (f"sweep {((asks_doc.get('last') or {}).get('n'))} on file ({len(asks):,} cards); {ask_n['lines with asks']:,} of our lines have copies listed within reach of their price; "
                                     f"sign ak (out) {ask_n['ak']:,}, aw (a note) {ask_n['aw']:,}" if asks_doc else "none on file yet (the collector's sweep, gasks.py)"))
    try:
        ix = scan_index(doc, ix_certs, ix_rows, ix_known, pg_c, load_card_words(cd), number_maps(cd))
        ix_note = ix.pop("_note", "the names by the old rule (no card_words.csv in card-data)")
        ni = write_enc(os.path.join(out_dir, "scanidx.bin"), ix, key)
        print(f"scan index: {len(ix['certs']):,} certs, {len(ix['words']):,} grader names ({sum(1 for x in ix['words'].values() if not x):,} "
              f"naming more than one card), {len(ix['rows']):,} cards -> scanidx.bin ({ni / 1e3:.0f} KB gzip); "
              f"{moved_certs:,} certs moved to their grader's grade, {down_pc:,} half-grade rows priced one grade down on the PriceCharting side; "
              f"the page check: {sum(1 for x in pchk.values() if x.get('wp')):,} cards on another card's page (no Card Ladder side), "
              f"{mixed_off:,} with one grader's Card Ladder side left out; "
              + ix_note)
    except Exception as e:                                   # noqa: BLE001
        print("scan index failed:", f"{type(e).__name__}: {e}")
    # the phone app's own small file (2026-11-09, Brett: "proceed to build app"): what a scanned slab needs, nothing more
    spikes, spk = None, None
    try:                                                    # THE SPIKE CHECK (2026-12-28): each row's level; a failure leaves the rows without it
        spikes, spk, sres = spike_fields(doc, clk, prof_page, today_no)
        print(f"spike check: {sres['n']['lines']:,} lines of {sres['n']['pages']:,} Card Ladder pages judged ({sres['n']['spikes']:,} spikes; {sres['n']['err']} failed) - "
              f"the phone's rows: {spk['n'][2]:,} red, {spk['n'][1]:,} amber, {spk['n'][0]:,} clear; wave: {spk['wave']['red']:,} of {spk['wave']['n']:,} freshly read lines "
              f"red for a spike reason ({100 * (spk['wave']['share'] or 0):.1f}%) -> {'ON (a red slab is no buy)' if spk['wave']['on'] else 'off'}")
    except Exception as e:                                   # noqa: BLE001
        print(f"spike check failed ({type(e).__name__}: {str(e)[:200]}); the phone's rows carry no level")
    try:
        ad = app_doc(doc, pc, recent, spikes, spk, load_collector(cd))
        na = write_enc(os.path.join(out_dir, "app", "data.bin"), ad, key)
        nn = write_names(out_dir, recent, key)
        print(f"app: the last {cl_sales.RECENT_N} sales of {len(recent):,} slabs, {sum(1 for r_ in recent.values() for q in r_['l'] if q[2]):,} of them named, "
              f"{sum(q[3] for r_ in recent.values() for q in r_['l']):,} naming another grade -> {out_dir}/app/names ({nn / 1e6:.1f} MB gzip)")
        print(f"app: {len(ad['rows']):,} rows over {len(ad['cards']):,} cards -> {out_dir}/app/data.bin ({na / 1e3:.0f} KB gzip)")
        # THIS EXACT SLAB'S SALES, for the phone (2026-12-09): the cert number read off a sale's photo -> that sale. A slab
        # scanned at a show whose cert is here shows when it sold on eBay and for how much.
        n_psa = 0                                           # PSA's own lists: sales of slabs we have no photo of (other cards, older sales)
        for cert_, day_, price_, lot_, _ in psa_sales:
            L = cert_sales.setdefault("p" + cert_, [])
            if any((lot_ and q[2] == lot_) or (q[0] == day_ and abs(q[1] - price_) <= 0.02 * price_) for q in L):
                continue
            L.append([day_, price_, lot_, None, -1])
            n_psa += 1
        for ck_, L in cert_sales.items():
            L.sort(key=lambda q: q[0])
            seen_it, keep_ = set(), []                      # several copies sold under ONE listing share its photo: the cert is one copy's
            for q in L:
                if q[2] and q[2] in seen_it:
                    continue
                seen_it.add(q[2])
                keep_.append(q)
            cert_sales[ck_] = keep_
        nc = write_enc(os.path.join(out_dir, "app", "certsales.bin"), {"v": 1, "built": doc["built"], "cols": ["day", "price", "ebay item", "pc id", "grade index"],
                                                                       "gk": GK, "certs": cert_sales}, key)
        print(f"app: {len(cert_sales):,} slabs (cert numbers) with {sum(len(L) for L in cert_sales.values()):,} sales -> {out_dir}/app/certsales.bin ({nc / 1e3:.0f} KB gzip); "
              f"{sum(1 for L in cert_sales.values() if len(L) > 1):,} of them sold more than once; {n_psa:,} of the sales from PSA's own lists")
    except Exception as e:                                   # noqa: BLE001
        print("app data failed:", f"{type(e).__name__}: {e}")
    # the graded Forecast History's replay (2026-11-04, Brett): each month since 2022 with the odds known at the time and
    # its best-ranked lines with what they did next (graded_forecast.build_hist) - its own file, read when the page opens
    try:
        import graded_forecast
        past = None
        try:                                                # THE SPIKE CHECK AS OF PAST MONTHS (2026-12-29, spike_past.py): History leaves a lit slab out
            import spike_past
            past = spike_past.Past(os.path.join(cd, spike_past.DIR), clk, spike_past.meta_of(doc, prof_page, cl_page), today_no)
        except Exception as e:                               # noqa: BLE001 - the replay then carries no lights, and History says so
            print(f"graded replay: no past spike lights ({type(e).__name__}: {str(e)[:200]})")
        gh = graded_forecast.build_hist(cd, keep, today, P=FP, index=(clx, clpoke), spikes=past) if FP is not None else {"err": "no Card Ladder sales for the listed cards yet"}
        if gh.get("err"):
            print("graded replay:", gh["err"])
        else:
            nh = write_enc(os.path.join(out_dir, "graded_hist.bin"), gh, key)
            print(f"graded replay: {len(gh['months'])} months ({gh['months'][0]} to {gh['months'][-1]}), {sum(len(c) for c in gh['cands']):,} candidate lines, "
                  f"levels {dict(collections.Counter(gh.get('lv') or []))}, {sum(gh.get('first') or [])} months on the whole period's odds -> graded_hist.bin ({nh / 1e3:.0f} KB gzip)")
            if past is not None and gh.get("spk"):
                print(f"graded replay: spike lights as of the 15th of each buy month - {past.done()}; {sum(gh['spk']['lit']):,} candidates carry a light (left out of History)")
    except Exception as e:                                   # noqa: BLE001
        print("graded replay failed:", f"{type(e).__name__}: {e}")
    shards = {}
    for cid, tr in trends.items():
        shards.setdefault(cards[str(cid)]["sh"], {})[str(cid)] = tr
    for s, obj in shards.items():
        write_enc(os.path.join(out_dir, "gtrend", f"s{s}.bin"), obj, key)
    print(f"graded: {len(rows):,} rows over {len(cards):,} cards (Card Ladder: " + ", ".join(f"{v:,} {k}" for k, v in doc["cls"].items())
          + f") -> {out_dir}/graded.bin ({n / 1e3:.0f} KB gzip), "
          f"{len(shards)} trend file(s); {grade_diff} rows where PriceCharting's grade is not Card Ladder's (not compared)")
    return doc, trends


_SIM = re.compile(r"PSA\s+(\d+(?:\.5)?)\s+(\d{7,10})")


def load_page_check(cd):
    """card-data ids/page_check.csv (tools/clingest/card_words.py, 2026-12-21): is each paired card's Card Ladder page its
    own, by the slabs pictured on it? -> {card: {"v": verdict, "off": {graders whose slabs on the page are another
    card's - verdict mixed}, "wp": [the page, the owner's id, the owner's name] for a card on another card's page}}.
    A card on another card's page has status wrong_page in card_ids.csv, so it is not matched here at all."""
    import csv
    p = os.path.join(cd, "ids", "page_check.csv")
    out = {}
    if not os.path.exists(p):
        return out
    with open(p, newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            c = str(r.get("pricecharting_id") or "")
            if not c.isdigit():
                continue
            x = {"v": r.get("verdict") or ""}
            if x["v"] == "mixed":
                x["off"] = {g for g in ("psa", "cgc") if str(r.get(g) or "").startswith("other")}
            elif x["v"] == "wrong page":
                x["wp"] = [r.get("cl_profile_id") or "", r.get("owner") or "", r.get("owner_name") or ""]
            out[int(c)] = x
    return out


def number_maps(cd):
    """THE GRADERS' OWN NUMBERS FOR OUR CARDS (2026-12-21 night, Brett: "Build it."): PSA's spec number and CGC's
    population number are the same for every slab of one card, and Card Ladder names its pages after them
    (card_ids.csv psa_spec / cgc_id; Brett's reader attaches the number to each read since that evening). ->
    ({PSA spec: card}, {CGC number: card}) for the scan index: scans.match() holds a scanned slab's name against its
    number, and matches a wording never seen by the number alone. ONLY where the card's Card Ladder page PASSED THE
    PAGE CHECK (page_check.csv: own, given the page, or mixed) and this grader's slabs on the page say so (own) or
    none of them is read; never a card on another card's page, and not a page left open because its slabs carry a
    name that fits several listings (there the pairing itself is the open question - scans.match's note). A number
    that several listings share (they sit on one Card Ladder page) -> the list, the "confirmed" pairing first, then
    the lower id."""
    import csv
    chk = {}
    p = os.path.join(cd, "ids", "page_check.csv")
    if os.path.exists(p):
        with open(p, newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                chk[str(r.get("pricecharting_id") or "")] = r
    maps = {"psa": {}, "cgc": {}}
    p = os.path.join(cd, "ids", "card_ids.csv")
    if not chk or not os.path.exists(p):
        return {}, {}
    with open(p, newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            c = str(r.get("pricecharting_id") or "")
            k = chk.get(c)
            if not c.isdigit() or r.get("status") not in ("confirmed", "likely", "review") or not k \
                    or k.get("verdict") not in ("own", "given the page", "mixed"):
                continue
            for g, col in (("psa", "psa_spec"), ("cgc", "cgc_id")):
                n = re.sub(r"\D", "", r.get(col) or "").lstrip("0")
                if n and (k.get(g) or "") in ("own", "unread", ""):
                    maps[g].setdefault(n, []).append((0 if r.get("status") == "confirmed" else 1, int(c)))
    fin = lambda d: {n: (v[0][1] if len(v) == 1 else [c for _, c in sorted(v)]) for n, v in d.items()}
    return fin(maps["psa"]), fin(maps["cgc"])


def load_card_words(cd):
    """card-data ids/card_words.csv (tools/clingest/card_words.py, each Card Ladder ingest): which of our cards each
    grader's name belongs to - [rows] or None when the file is not there."""
    import csv
    p = os.path.join(cd, "ids", "card_words.csv")
    if not os.path.exists(p):
        return None
    with open(p, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f)) or None


def scan_index(doc, certs, rows, known, pg_c, table=None, numbers=None):
    """The scan-match index (scanidx.bin) scans.py matches the reads of Brett's scans with: how each grader names each
    of our cards (words: scans.words_key -> the card, 0 where the name fits several; amb: those several), every cert we
    know with its card and grade, and the grades each card has figures for.

    THE NAMES COME FROM card-data's card_words.csv SINCE 2026-12-21 (Brett: "We should have precise name matches
    already ... I don't want to guess match"): the card whose own LISTING agrees with the grader's words - 1st Edition,
    reverse foil, the card number - not the card a slab happens to sit under. Until then a name went to a card when
    every slab on file with it sat under that card, and read "several" as soon as ONE slab with it sat under a second
    card; about 3 slabs in 100 sit under the wrong card (a sale PriceCharting filed under the other printing), so 11% of
    the names read "several" (PSA's plain "Shining Raichu" because one such slab sat under the 1st Edition) and some
    went to a card they are not. The certs follow the names: a cert whose page has been read goes to the card its
    WORDS name (not the card PriceCharting filed its sale under) and is left out when they name no card of ours; the
    slabs in PSA's own list of sales of the same card on a page go to that page's card by its words. A cert with no
    page read yet stays where its sale was filed. Without the file (table None): the old rule."""
    certs = dict(certs)
    words, amb = {}, {}

    def key_of(g, w):
        var = w.get("variety", "")
        if g == "cgc":                                       # (CGC's second line: Brett's own reads keep it in these two columns,
            var = " ".join(x.strip() for x in (var, w.get("CGC Variant 2") or "", w.get("CGC Error Type") or "",   # the cert list's
                                               w.get("variety2") or "") if x and x.strip())                       # pages in variety2)
        wk = scans.words_key(g, w.get("card_name", ""), w.get("set", ""), w.get("card_number", ""), var,
                             w.get("year", ""), w.get("language", ""))
        return g + "|" + wk if wk else ""

    if table:
        shr, firsts = {}, {}
        for r in table:
            g = (r.get("grader") or "").lower()
            # CGC'S SECOND LINE IS PART OF THE NAME (2026-12-21, card-data card_words.py variant()): "Variant 2" and
            # the error line, as scans.parse_read joins them for a scanned slab (rd["wk2"])
            v2 = (r.get("variety2") or "").strip()
            wk = scans.words_key(g, r.get("name", ""), r.get("set", ""), r.get("number", ""),
                                 " ".join(x for x in (r.get("variety", ""), v2) if x), r.get("year", ""), r.get("language", ""))
            if not wk:
                continue
            card = (r.get("card") or "").strip()
            if card.isdigit():
                words[g + "|" + wk] = int(card)
                sh = [int(x) for x in (r.get("shares") or "").split(";") if x.isdigit()]
                if sh:                                       # the other listings on the same Card Ladder page: the Card Ladder
                    shr[g + "|" + wk] = sh                   # figures are the same whichever it is; which listing is open
            else:                                            # several: the candidates that fit it equally well
                cands = [x.split(":") for x in (r.get("others") or "").split(";") if x]
                words[g + "|" + wk] = 0
                amb[g + "|" + wk] = [int(c[0]) for c in cands if len(c) > 1 and c[1] == cands[0][1] and c[0].isdigit()]
            if g == "cgc":
                w1 = scans.words_key(g, r.get("name", ""), r.get("set", ""), r.get("number", ""), r.get("variety", ""), r.get("year", ""),
                                     r.get("language", ""))
                f1 = firsts.setdefault(g + "|" + w1, [set(), set()])   # [what its names came to, the cards they may be]
                f1[0].add(int(card) if card.isdigit() else 0)
                f1[1].update([int(card)] if card.isdigit() else amb.get(g + "|" + wk, []))
        # the first lines whose second line tells cards apart (Prerelease / Prerelease + Staff, Cosmos Holo / Galaxy Star
        # Holo): a scanned slab with a second line the table does not have must NOT fall back to the first line alone -
        # it is one of these cards
        v2s = {k: sorted(v[1]) for k, v in firsts.items() if len(v[0]) > 1 and v[1]}
        moved = left = sims = 0
        for (g, cert), w in pg_c.items():
            k, key = g + ":" + cert, key_of(g, w)
            c = words.get(key) if key else None
            if k in certs and key:
                if c:
                    if certs[k][0] != c:
                        certs[k] = [c, certs[k][1]]
                        moved += 1
                elif not (c == 0 and certs[k][0] in amb.get(key, ())):
                    del certs[k]                             # its words name no card of ours (or several, and not this one)
                    left += 1
        for (g, cert), w in pg_c.items():                    # PSA's own list of sales of this card and grade: the same card
            if g != "psa" or not w.get("recent_sales"):
                continue
            key = key_of(g, w)
            c = words.get(key) if key else None
            if not c:
                continue
            for gr, c2 in _SIM.findall(w.get("recent_sales", "") or ""):
                gk = scans.grade_key("psa", gr)
                if gk in GI and "psa:" + c2 not in certs:
                    certs["psa:" + c2] = [c, GI[gk]]
                    sims += 1
        note = (f"names from card_words.csv ({len(table):,} rows); certs by their page's words: {moved:,} moved to another card, "
                f"{left:,} left out, {sims:,} added from PSA's lists of similar sales")
        spec, pop = numbers or ({}, {})
        return {"t": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"), "v": 3, "gk": list(GK), "certs": certs, "words": words,
                "amb": amb, "shr": shr, "v2": v2s, "spec": spec, "pop": pop, "rows": rows,
                "_note": note + f"; {len(shr):,} names shared by listings on one page, {len(v2s)} CGC names a second line tells apart"
                                f"; the graders' own numbers: {len(spec):,} PSA spec numbers and {len(pop):,} CGC numbers of cards whose page "
                                f"passed the page check ({sum(1 for x in list(spec.values()) + list(pop.values()) if isinstance(x, list)):,} shared by listings on one page)"}
    for (g, cert), w in pg_c.items():
        cid = known.get((g, cert))
        if cid is None:
            continue
        key = key_of(g, w)
        if key:
            words[key] = cid if words.get(key, cid) == cid else 0
        if g == "psa":                                       # PSA's own list of sales of this card and grade: their slabs are ours too
            for gr, c2 in _SIM.findall(w.get("recent_sales", "") or ""):
                gk = scans.grade_key("psa", gr)
                if gk in GI:
                    certs.setdefault("psa:" + c2, [cid, GI[gk]])
    return {"t": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"), "gk": list(GK), "certs": certs, "words": words, "rows": rows}


def own_value(P, gk):
    """Card Ladder's own value of the newest read: (value, the sale it stands on) or None."""
    for _, _, cv in reversed(P.get("cv") or []):
        v = cv.get(gk)
        if v:
            return (float(v[0]), float(v[2])) if len(v) > 2 and v[0] and v[2] else None
    return None


def sale_index(IX, name, L5, end, own=None):
    """The phone's Adjust by Index (2026-12-26): each of the last sales' factor x 100000, newest first (0: not known), or None when nothing would
    move. The newest sale takes Card Ladder's own: its value over that very sale, when that agrees with the curve within 4%."""
    f = cl_sales.index_factors(IX, name, [end - q[0] for q in L5], end)
    if own and L5 and L5[0][0] >= cl_sales.IDX_AGE and abs(own[1] - L5[0][1]) < 0.006 and own[0] > 0:
        k = own[0] / own[1]
        if not f[0] or abs(k / f[0] - 1) <= 0.04:
            f[0] = k if f[0] else 0.0
    return [int(round(v * 100000)) for v in f] if any(v != 1.0 for v in f) else None


def app_doc(doc, pc, recent=None, spikes=None, spk=None, clc=None):
    """The phone app's data (public/app/data.bin, the page's key): Slab Show Scanner looks a scanned slab up here.
    cards {pc id: [PC name, PC set, PC card number, PSA spec, CGC id, CL page, CL label, CL image, CL status, answer,
    PriceCharting's release date]} (answer: 1 Same card / 0 Not the same card / null; the release date, 2026-12-19: the
    app's Review and Trend pop-ups are the website's own, run on these cards - build_catalog.py's shell, rv.html), rows [[pc id, grade index, CL standard, its window days, its
    sales, CL sales in 12 months, CL value confidence, CL sales last month, PC price, PC sales last month, CL value,
    the price check [tier, signs] or null, the eBay copies [at or under the price, up to 1.3x, the cheapest] or null, the
    slab's last 5 sales [days before the page's read, price, ...] newest first - a minus price: its name says another grade -
    or null (2026-12-25; the names themselves: app/names/n<card id % 128>.bin), nothing (kept for a phone record's own), what Card Ladder's index has done to
    each of those sales by the read x 100000 - 0: not known; no field at all: nothing to move (every sale 14 days old or less) or no index,
    THE SPIKE CHECK (2026-12-28, spike_check.py app_row): [level 0 clear / 1 amber / 2 red, why, the run x100, ...] - no field at all: the line was not judged]],
    spk: {t, wave {n, red, share, on}, n [clear, amber, red rows]} (on: spikes are widespread - a red slab is no buy at any price), a card's 12th field: the day its Card Ladder page was read,
    clc: card-data cardladder/collector.json (tools/cl/cl_daily.py: the daily list of Card Ladder pages, the run's settings, the
    account limit; Details > Card Ladder Collector, 2026-12-28) - in here, not in the app's code, because that code is public,
    fc: the Forecast's odds tables ({"hold|level|cell": [mean, q, the range's low grid, its high grid, cases, months]}),
    lines, the market's level, month, model, the Chance's cap and each line's cell, flags and tie-breaker today (sig) -
    the same figures the website's Recording page uses (regime and an empty pct stay for an app still on the phone from
    before 2026-11-23: it shows no score until it has fetched the new app)."""
    fc = doc.get("fc") or {}
    tabs = {k: [v.get("mean"), v.get("q"), v.get("lo"), v.get("hi"), v.get("n"), v.get("nm")] for k, v in (fc.get("tables") or {}).items() if isinstance(v, dict) and v.get("q")}
    names = {}
    if pc is not None and len(pc) and "product-name" in pc.columns:
        sets = pc["console-name"] if "console-name" in pc.columns else None
        rels = pc["release-date"] if "release-date" in pc.columns else None
        for cid, nm in pc["product-name"].items():
            rel = str(rels.get(cid, "") or "")[:10] if rels is not None else ""
            names[int(cid)] = (str(nm), str(sets.get(cid, "")) if sets is not None else "", "" if rel in ("nan", "None") else rel)
    cards, rows = {}, []
    for x in doc.get("rows") or []:
        cid = int(x[0])
        c = (doc.get("cards") or {}).get(str(cid)) or {}
        rc = (recent or {}).get((cid, int(x[1]))) or {}
        ns = (c.get("ma") or {}).get("v") == 0              # answered Not the same card: no Card Ladder side
        at = lambda i: x[i] if len(x) > i else None
        cs = at(24) if c.get("cls") == "read" and not ns else None
        pcp = at(2) if at(2) is not None else ((at(18) or [None])[0] if at(18) else None)
        row = ([cid, x[1], cs[0] if cs else None, cs[1] if cs else None, cs[2] if cs else None,
                None if ns else at(25), None if ns else at(26), None if ns else at(8), pcp,
                at(4) if at(4) is not None else at(21), None if ns else at(6),
                at(27)[:2] if (cs and at(27)) else None,    # 11: the price check [tier, signs] (cl_sales.py PRICE CHECKS)
                at(28)[:3] if (cs and at(28)) else None,   # 12: eBay copies [at or under the price, up to 1.3x, the cheapest] (2026-12-19)
                [v for q in rc["l"] for v in (q[0], -q[1] if q[3] else q[1])] if (cs and rc.get("l")) else None]   # 13: the last 5 sales
               + ([None, rc["x"]] if (cs and rc.get("x")) else []))   # 15: what the index has done to each since (14: a phone record's own)
        sp_ = (spikes or {}).get((cid, int(x[1]))) if cs else None
        if sp_ is not None:                                 # 16: the spike check (spike_check.app_row)
            row += [None] * (16 - len(row)) + [sp_]
        rows.append(row)
        if str(cid) not in cards:
            nm, st, rel = names.get(cid, ("", "", ""))
            cl = c.get("cl") or [None] * 7
            cards[str(cid)] = [nm, st, str(c.get("pn") or ""), str(c.get("spec") or ""), str(c.get("cgc") or ""),
                               c.get("pid") or "", cl[0] or "", cl[6] or "", "nomatch" if ns else c.get("cls") or "",
                               (c.get("ma") or {}).get("v"), rel, rc.get("rd") or ""]
        elif rc.get("rd") and not cards[str(cid)][11]:
            cards[str(cid)][11] = rc["rd"]
    return {"v": 1, "built": doc.get("built"), "lastm": doc.get("lastm"), "gk": doc.get("gk"), "cards": cards, "rows": rows, "spk": spk, "clc": clc,
            "fc": {"model": fc.get("model"), "v": fc.get("v"), "month": fc.get("month"), "qs": fc.get("qs"), "lines": fc.get("lines"),
                   "regime": fc.get("regime"), "level": fc.get("level"), "cells": fc.get("cells"), "cap": fc.get("cap"),
                   "tables": tabs, "sig": fc.get("sig") or {}, "pct": fc.get("pct") or {}, "st": fc.get("st"), "wk": fc.get("wk")} if tabs else None}


def load_collector(cd):
    """card-data cardladder/collector.json (what Details > Card Ladder Collector shows on the phone), or None."""
    try:
        with open(os.path.join(cd, "cardladder", "collector.json"), encoding="utf-8") as f:
            o = json.load(f)
        return o if isinstance(o, dict) and o.get("day") else None
    except (OSError, ValueError):
        return None


def spike_fields(doc, pages, prof_page, today_no):
    """THE SPIKE CHECK for the phone (2026-12-28, spike_check.py: is a slab's CL price standing on a spike that may not hold?).
    pages: every Card Ladder page's sales ({page: cl_sales.load()'s page}, keyed as cl_page), prof_page: the profile summaries
    by page (set, card name, year). -> ({(card id, grade index): the row's field 16}, the app doc's "spk", the module's own
    result). The set rule is red only in the newer eras' kinds, so a row's level is settled here with its kind (doc.fc.sig)."""
    import spike_check
    cards, fc = doc.get("cards") or {}, doc.get("fc") or {}
    eras = {}
    for c in cards.values():                                # the site's own era of the card on the Card Ladder side, by page
        e_ = str((c.get("era") or ["", ""])[1] or "")
        if c.get("pid") and e_:
            eras.setdefault(cl_page(c["pid"]), e_)
    res = spike_check.run(pages, spike_check.page_meta(prof_page, eras), today_no)
    li = {l: str(i) for i, l in enumerate(fc.get("lines") or [])}
    cells, sig = fc.get("cells") or [], fc.get("sig") or {}
    out, n = {}, [0, 0, 0]
    for x in doc.get("rows") or []:
        cid, gi = int(x[0]), int(x[1])
        c = cards.get(str(cid)) or {}
        if c.get("cls") != "read" or (c.get("ma") or {}).get("v") == 0 or len(x) <= 24 or not x[24] or x[24][0] is None:
            continue                                        # only a row with a Card Ladder price of its own
        rec = res["lines"].get((cl_page(c.get("pid")), GK[gi]))
        if rec is None:
            continue
        code = (sig.get(str(cid)) or {}).get(li.get(GK[gi], ""))
        k_ = (int(code) >> 10) & 15 if code is not None else -1
        out[(cid, gi)] = spike_check.app_row(rec, cells[k_] if 0 <= k_ < len(cells) else None)
        n[out[(cid, gi)][0]] += 1
    return out, {"t": doc.get("built"), "wave": res["wave"], "n": n}, res


NAME_FILES = 128                                            # the sale names, a file for every card id % 128 (the phone fetches one when a slab is opened)


def write_names(out_dir, recent, key):
    """app/names/n<card id % NAME_FILES>.bin: {card id: {grade: [[day, price, the sale's name], ...]}} - the names of the sales
    the phone's Last 5 Sales lists. -> bytes written."""
    files, n = {}, 0
    for (cid, gi), r in recent.items():
        L = [[cl_sales.day_str(r["end"] - q[0]), q[1], q[2]] for q in r["l"] if q[2]]
        if L:
            files.setdefault(cid % NAME_FILES, {}).setdefault(str(cid), {})[GK[gi]] = L
    for k, obj in files.items():
        n += write_enc(os.path.join(out_dir, "app", "names", f"n{k}.bin"), obj, key)
    return n


def fc_meta(cd, cards, pc):
    """{card id: (Card Ladder era, release date)} for the graded forecast (graded_forecast._prep, the model of
    2026-11-23): the era shown on the Card Ladder side (cards[id].era[1]), PriceCharting's release date of the card, else
    the dictionary's release of its set (dictionary/sets.csv by the PriceCharting set's name) - as the research's data
    kit put them together (card-data tools/graded/build_dataset.py). A date is only a date here: the card's age in
    months; no price of PriceCharting's enters the forecast."""
    sets = {}
    sp = os.path.join(cd, "dictionary", "sets.csv")
    if os.path.exists(sp):
        try:
            for r in pd.read_csv(sp, dtype=str).fillna("").to_dict("records"):
                sets[str(r.get("set", "")).strip().lower()] = str(r.get("release", ""))
        except Exception:                                    # noqa: BLE001
            sets = {}
    rels = pc["release-date"].to_dict() if pc is not None and "release-date" in getattr(pc, "columns", []) else {}
    psets = pc["console-name"].to_dict() if pc is not None and "console-name" in getattr(pc, "columns", []) else {}
    out = {}
    for k, c in cards.items():
        cid = int(k)
        rel, st = str(rels.get(cid, "") or ""), str(psets.get(cid, "") or "")
        if not re.match(r"^(19|20)\d\d-\d\d", rel):
            rel = sets.get(re.sub(r"^pokemon\s+", "", st.strip().lower()), "")
        out[cid] = (str((c.get("era") or ["", "", ""])[1] or ""), rel)
    return out


def add_cf(trends, P, F):
    """trends[cid]["cf"][gk] = [first YYYY-MM, price then, buy, the month's median, sales that month, the line's reading
    that month] month by month (the model's own figures, graded_forecast._prep; None where none / not known; the reading:
    graded_forecast.month_codes - the cell + 16 x flags, -1 none) - Pre-Sales Spotcheck places a slab in each past month
    from them and Recorded Purchases prices a hold from them, exactly as the replay does."""
    kd = P["keys"]
    rnd = lambda a: [None if not np.isfinite(v) else round(float(v), 2) for v in a]
    codes = F.month_codes(P, F._model(P)) if hasattr(F, "month_codes") else None    # each line's reading month by month (the model of 2026-11-23)
    for i, (cid, gk) in enumerate(kd[["card_id", "line"]].itertuples(index=False, name=None)):
        tr = trends.get(int(cid))
        if tr is None:
            continue
        N = P["N"][i]
        has = np.flatnonzero(np.nan_to_num(N, nan=0) > 0)
        if not len(has):
            continue
        a, b = int(has[0]), int(np.flatnonzero(np.isfinite(N))[-1]) + 1
        tr.setdefault("cf", {})[gk] = [F._ym(P["m0"] + a), rnd(P["Pn"][i, a:b]), rnd(P["buy"][i, a:b]), rnd(P["W"][i, a:b]),
                                       [None if not np.isfinite(v) else int(v) for v in N[a:b]]] + ([[int(v) for v in codes[i, a:b]]] if codes is not None else [])


def write_card_data(cd, tally, checks, today, cards=None):
    """term_counts.csv, field_checks.csv and match_checks.csv into the card-data checkout (the site workflow commits
    them). match_checks.csv: each card's price-history check and Brett's answer, the material the thresholds learn from."""
    import csv
    built = today.isoformat()
    try:
        os.makedirs(os.path.join(cd, "dictionary"), exist_ok=True)
        with open(os.path.join(cd, "dictionary", "term_counts.csv"), "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(["category", "term", "confidence", "graded_cards_pc", "graded_cards_cl", "graded_cards_auth", "catalog_pc_brackets",
                        "unknown_words", "seen_in", "examples", "built"])
            w.writerows(tally.rows(built))
        os.makedirs(os.path.join(cd, "ids"), exist_ok=True)
        with open(os.path.join(cd, "ids", "field_checks.csv"), "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(["pricecharting_id", "field", "pc", "cl", "result", "auth", "auth_result", "built"])
            w.writerows(c + [built] for c in checks)
        if cards is not None:
            with open(os.path.join(cd, "ids", "match_checks.csv"), "w", newline="", encoding="utf-8") as f:
                w = csv.writer(f, lineterminator="\n")
                w.writerow(["pricecharting_id", "cl_profile_id", "matcher_status", "months_compared", "cl_over_pc_typical",
                            "share_over_1_5x_apart", "level", "brett_answer", "built"])
                for cid in sorted(cards, key=int):
                    c = cards[cid]
                    if not c.get("pid"):                    # not matched to Card Ladder: nothing to check
                        continue
                    mc, ma = c.get("mc") or {}, c.get("ma") or {}
                    w.writerow([cid, c.get("pid", ""), c.get("st", ""), mc.get("n", 0), "" if mc.get("r") is None else mc["r"],
                                "" if mc.get("far") is None else mc["far"], mc.get("lv", ""),
                                {1: "same", 0: "not the same"}.get(ma.get("v"), ""), built])
        print(f"graded: wrote dictionary/term_counts.csv, ids/field_checks.csv ({len(checks)} checks)" + (", ids/match_checks.csv" if cards is not None else ""))
    except OSError as e:
        print(f"graded: term counts / field checks not written ({e})")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--card-data", default="card-data/data")
    ap.add_argument("--pc-csv", default="pricecharting.csv")
    ap.add_argument("--snapshots", default="snapshots")
    ap.add_argument("--out", default="public")
    ap.add_argument("--tcg-facts", default="tcg_facts.json.gz")
    a = ap.parse_args()
    build(a.card_data, a.pc_csv, a.snapshots, a.out, os.environ.get("SITE_PASSWORD", ""), tcg_path=a.tcg_facts)


if __name__ == "__main__":
    main()
