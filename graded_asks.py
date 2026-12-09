"""graded_asks.py - eBay's OPEN graded listings (the asks) for the slabs the site prices (2026-12-09).

Brett, 2026-12-08: "if there's a whole bunch of cards that are on eBay ... and they haven't been sold and they're at
$500, and then at the same time there's like 5 cards that were sold for $1,500, then that would also be a clue"; "I'm
okay with the graded search taking over the calls for the raw card collection uses." Step 3 of the suspect-prices plan
(CLAUDE.md "SUSPECT PRICES"): a Card Ladder price that copies sit UNSOLD under is not a price one can sell at.

This file holds the parts with no network in them - reading a graded listing's title (which grader, which grade, which
card) and judging a line's asks - so they can be tested on Card Ladder's own sale titles, whose page and grade are
known. The collector's sweep (collector.py, GRADED ASKS) and the site's build (graded_site.py) both import it.
"""
import re

GRADERS_OURS = ("psa", "cgc")
_G = r"PSA|CGC|BGS|BECKETT|BVG|SGC|TAG|ACE|AGS|PCA|CCIC|GMA|HGA|MNT|ARS|PCG|KSA|DSG|GSG|RCG"
_WORDS = (r"GEM[\s\-]*MINT|GEM[\s\-]*MT|GEM|MINT\+?|MT|NM[\s/\-]*MT\+?|NEAR\s*MINT(?:[\s\-]*MINT)?|NM\+?|EX[\s/\-]*(?:MT|NM)\+?|EXCELLENT|EX|"
          r"VG[\s/\-]*EX\+?|VERY\s*GOOD|VG|GOOD|GD|FAIR|FR|POOR|PR|PRISTINE|PRIST|PERFECT|GOLD\s*LABEL|BLACK\s*LABEL|GRADED?|GRADE|UNIVERSAL")
# "PSA 10", "PSA10", "PSA GEM MT 10", "CGC Pristine 10", "PSA: 9", "PSA-9", "CGC 9.5"
GRADE_RX = re.compile(r"(?<![A-Za-z])(" + _G + r")[\s:\-]*((?:(?:" + _WORDS + r")[\s:\-]*){0,3})(10|[1-9](?:\.5)?)(?!\d|\.\d|[A-Za-z]|\s*/\s*\d)", re.I)
GRADER_RX = re.compile(r"(?<![A-Za-z])(" + _G + r")(?![A-Za-z])", re.I)
QUAL_RX = re.compile(r"(?<![A-Za-z])(?:PSA)[\s:\-]*(?:[A-Za-z\-]+\s*){0,3}(?:10|[1-9](?:\.5)?)\s*\(?(OC|MK|ST|PD|OF|MC)\)?(?![A-Za-z])", re.I)
SKIP_RX = re.compile(r"\b(authentic|altered|auth|auto|autograph(?:ed)?|signed|signature|crossover|cracked\s+(?:case|slab|holder)|raw|ungraded|"
                     r"pre[\s\-]?grade|psa\s*ready|potential|candidate)\b|\?", re.I)
STRIP_RX = re.compile(r"\b(graded|slabbed|slab|gem[\s\-]*mint|gem[\s\-]*mt|gem|mint|pristine|perfect\s*10|10\s*perfect|gold\s*label|black\s*label|"
                      r"low\s*pop|pop\s*\d+|population\s*\d+|cert(?:ificate)?\.?\s*#?\s*\d+|new\s*(?:case|holder|slab|label)|old\s*label|"
                      r"swirl|centered|well\s*centered|investment|invest|grail)\b", re.I)


def parse_grade(title):
    """-> (grader|grade key as the site spells it, e.g. "psa|g10", "cgc|g9_5", "cgc|g10pristine") or (None, why).
    Only a title that names ONE grader with ONE grade, PSA or CGC, no qualifier, not authentic / altered / signed."""
    t = str(title or "")
    found = {(m.group(1).upper().replace("BECKETT", "BGS"), m.group(3)) for m in GRADE_RX.finditer(t)}
    if not found:
        return None, "no grade in the title"
    if len(found) > 1:
        return None, "two grades or graders"
    grader, num = next(iter(found))                         # another grader named without a grade ("... CGC 10 ... PSA") is a search word
    if grader not in ("PSA", "CGC"):
        return None, "another grader"
    if SKIP_RX.search(t):
        return None, "authentic / signed / not a plain grade"
    if grader == "PSA" and QUAL_RX.search(t):
        return None, "a PSA qualifier"
    g = "g" + num.replace(".", "_")
    if grader == "CGC" and num == "10":
        if re.search(r"\bprist|\bgold\s*label", t, re.I):
            g = "g10pristine"
        elif re.search(r"\bperfect\s*10\b|\b10\s*perfect\b|\bblack\s*label", t, re.I):
            g = "g10perfect"
    return grader.lower() + "|" + g, ""


# how slab sellers (and PSA's own label, which many titles copy) shorten the printing: "1ST ED", "REV.FOIL", "-HOLO"
SHORT = [(re.compile(r"\b1st[\s\-]*ed(?:ition|\.)?(?![a-z])", re.I), " 1st edition "),
         (re.compile(r"\brev(?:erse|\.)?[\s.\-]*(?:foil|holo(?:foil)?)\b", re.I), " reverse holo "),
         (re.compile(r"\b(?:reverse|rev)\b\.?", re.I), " reverse "),
         (re.compile(r"\bnat(?:ional|'?l)?\.?\s*champ(?:ionship|ioship|s)?\b\.?", re.I), " national championship "),
         (re.compile(r"\bpre[\s\-]release\b", re.I), " prerelease ")]


def strip_grade(title):
    """The title without its grading words, for the raw-card matcher (ebay_sweep.match_title rejects "PSA", "graded" ...)."""
    t = GRADE_RX.sub(" ", str(title or ""))
    t = GRADER_RX.sub(" ", t)
    t = STRIP_RX.sub(" ", t)
    t = re.sub(r"(?<![\w/#])\d{7,}(?![\w/])", " ", t)       # a cert number
    for rx, to in SHORT:
        t = rx.sub(to, t)
    return re.sub(r"\s+", " ", t).strip()


BARE_RX = re.compile(r"(?<![\w/#.$])(\d{1,3})(?![\w/.%]|\s*(?:hp|st|nd|rd|th)\b)", re.I)


def match(es, cat, title, denoms):
    """A graded listing's title -> (PriceCharting card id, "grader|grade", "") or (None, None, why)."""
    gk, why = parse_grade(title)
    if not gk:
        return None, None, why
    t = strip_grade(title)
    ci, how, _ = es.match_title(cat, t, None, denoms)
    if ci is None and how == "no card number":
        # a slab's title often gives the number bare ("Trapinch EX Dragon 78"): try each stand-alone number as "#N" -
        # the set and the name still have to agree - and take it only when exactly one of them names a card
        hits = set()
        for m in BARE_RX.finditer(re.sub(r"\b(?:19|20)\d\d\b", " ", t)):
            cj, _, _ = es.match_title(cat, t[:m.start()] + " #" + m.group(1) + " " + t[m.end():], None, denoms)
            if cj is not None:
                hits.add(cj)
        if len(hits) == 1:
            ci = hits.pop()
    if ci is None:
        return None, gk, how
    return cat.cards[ci]["id"], gk, ""


# ---- which Card Ladder page a listing belongs with: like for like ----
# Card Ladder keeps special printings on pages of their own, and a page is not always paired with the PriceCharting row
# of the same printing. So a listing is not filed by the card it reads as alone: the page's OWN sale titles (card-data
# cardladder/titles, tools/clingest/cl_titles.py) are read by the same reader, and a listing counts for a page when
#   - most of the page's titles read as the card the listing reads as (PROFILE_SHARE of at least PROFILE_MIN titles),
#   - no other page's titles read as that card too (two pages, one reading: the reader cannot tell them apart),
#   - the listing's printing words and year agree with the page's titles (fits()).
# Tried on 10,224 sale titles held back from the profiles: 98.2% went to their own page before fits(), see CLAUDE.md.
PROFILE_MIN, PROFILE_SHARE = 3, 0.6
WORD_NEVER, WORD_ALWAYS = 0.15, 0.7
# words that tell one printing of a card from another (a stamp, a promo, an edition, a finish, an error)
PRINT_WORDS = set("""1st edition shadowless unlimited reverse cosmos cracked ice galaxy confetti sheen
prerelease staff stamp stamped league championship championships champs national regional regionals worlds winner finalist
promo promos exclusive costco gamestop walmart target bestbuy ebgames toysrus center etb tin tins blister prize calendar
holiday halloween trick day chest bundle deck theme starter jumbo oversized error misprint miscut crimp corrected thick thin
logo pokeball masterball master ball classic celebrations anniversary 25th 30th topps chrome tekno spectra sparkle
wc wcd world play event premium upc metal err""".split())
YEAR_RX = re.compile(r"(?<!\d)(199[6-9]|20[0-2]\d)(?!\d)")
TOK_RX = re.compile(r"[a-z0-9]+")


def _toks(title):
    t = strip_grade(title).lower().replace("non-holo", "nonholo").replace("non holo", "nonholo").replace("e-reader", "ereader")
    return set(TOK_RX.findall(t))


def page_profile(es, cat, titles, denoms):
    """A page's sale titles -> {"cid": the card most of them read as (or None), "n": titles read, "k": of them that card,
    "w": {printing word: share of the titles with it}, "y": the years they name} - what fits() holds a listing against."""
    from collections import Counter
    c, n, words, years, m = Counter(), 0, Counter(), set(), 0
    for t in titles or []:
        cid, gk, _ = match(es, cat, t, denoms)
        if gk is None:
            continue
        n += 1
        if cid is not None:
            c[cid] += 1
        tk = _toks(t)
        m += 1
        words.update(tk & PRINT_WORDS)
        years.update(YEAR_RX.findall(strip_grade(t)))
    cid = k = None
    if c:
        cid, k = c.most_common(1)[0]
        if k < PROFILE_MIN or k < PROFILE_SHARE * n:
            cid = None
    return {"cid": cid, "n": n, "k": k or 0, "w": {w: round(v / m, 2) for w, v in words.items()} if m else {}, "y": sorted(years)}


def fits(profile, title):
    """Does a listing's wording agree with the page's own titles? -> "" or why not. A printing word the page's titles
    (almost) never use, or a printing word they (almost) always use and the listing lacks. (The year was tried too:
    it lost more right listings than it caught wrong ones.)"""
    tk = _toks(title)
    w = profile.get("w") or {}
    for x in tk & PRINT_WORDS:
        if w.get(x, 0) < WORD_NEVER:
            return "word not on the page: " + x
    for x, share in w.items():
        if share >= WORD_ALWAYS and x not in tk:
            return "page's word missing: " + x
    return ""


# ---- the plan the collector sweeps by (graded_site.py writes it as asks_plan.bin) ----
ASK_MIN_STD = 100.0      # lines priced under this are not watched (their asks start under the sweep's floor)
ASK_LOW = 0.4            # a listing under this share of a line's standard price is taken for another item (the raw sweep's rule)


def build_plan(es, cat, titles, lines, min_std=ASK_MIN_STD):
    """titles: {page: [its sale titles]}; lines: {page: {"c": [the site's card ids on that page], "g": {grade index:
    standard price}}} -> (plan, counts). plan = {card id AS THE TITLE READER READS IT: {"p": page, "c": the site's card
    ids, "w": the page's printing words, "g": {grade index: standard}}} - only pages whose own titles read as one card
    that no other page's titles read as (header: like for like)."""
    from collections import Counter, defaultdict
    prof = {p: page_profile(es, cat, t, {}) for p, t in titles.items()}
    claims = defaultdict(list)
    for p, pr in prof.items():
        if pr["cid"] is not None:
            claims[pr["cid"]].append(p)
    plan, n = {}, Counter()
    for p, ln in lines.items():
        g = {str(gi): round(float(std), 2) for gi, std in ln["g"].items() if std and std >= min_std}
        if not g:
            n["no line dear enough"] += 1
            continue
        pr = prof.get(p)
        if not pr or not pr["n"]:
            n["no titles on file"] += 1
        elif pr["cid"] is None:
            n["titles do not read as one card"] += 1
        elif len(claims[pr["cid"]]) > 1:
            n["two pages read as the same card"] += 1
        else:
            plan[str(pr["cid"])] = {"p": p, "c": sorted(ln["c"]), "w": pr["w"], "g": g}
            n["planned"] += 1
            n["lines"] += len(g)
    return plan, dict(n)


# ---- the sign: copies sit unsold under the price ----
# A copy listed at a fixed price well under what the slab is said to sell for, by a seller with a record, and still
# there after a week, says the price is not one a buyer pays: at that price it would have been bought. Counted per line:
#   ask at or under ASK_UNDER x the standard price (and not under ASK_LOW x it: another item), listed ASK_AGED_D days or
#   more, seller with ASK_FB_MIN ratings and ASK_PCT_MIN % positive, at or above 0.8 x the low end (lower quartile) of
#   what the line itself sold at in the year before the standard's window (a level it did not sell at is another item,
#   or a fall the newest sales will show by themselves - sign nl).
# ASK_STRONG such copies from as many different sellers take the slab out ("ak"); two are a note ("aw"), and so is any
# number when the line has no year of its own sales to hold them against. NOT TESTED ON HISTORY: the asks have only been
# collected since 2026-12-09 (the collector files a copy every week so that it can be).
ASK_UNDER, ASK_AGED_D, ASK_FB_MIN, ASK_PCT_MIN, ASK_STRONG, ASK_STALE_D = 0.75, 7, 50, 98.0, 3, 10


def judge(std, line, today, prior_low, day_no):
    """line = [copies listed within reach of the price, the cheapest of them [[item, total, best offer, seller,
    feedback, percent, listed day, title]]]; today = day number; prior_low = the low end of the line's sales in the year
    before the window (cl_sales.prior_low; None: under 3 sales there); day_no = the caller's date -> day number. -> the sign
    ["ak" | "aw", copies, sellers, cheapest, dearest of them, copies listed in all, 1 when held against the line's own
    year else 0] or None."""
    if not line or not std:
        return None
    n, rows = line
    good = {}
    for iid, total, bo, seller, fb, pct, day, title in rows:
        if total > ASK_UNDER * std or total < ASK_LOW * std or not seller or not day:
            continue
        if fb is None or fb < ASK_FB_MIN or (pct is not None and pct < ASK_PCT_MIN):
            continue
        try:
            if today - day_no(day) < ASK_AGED_D:
                continue
        except Exception:
            continue
        if prior_low is not None and total < 0.8 * prior_low:
            continue
        good.setdefault(seller, []).append(total)
    k = len(good)
    if k < 2:
        return None
    tot = sorted(t for v in good.values() for t in v)
    return ["ak" if k >= ASK_STRONG and prior_low is not None else "aw", len(tot), k, round(tot[0], 2), round(tot[-1], 2), int(n), 1 if prior_low is not None else 0]
