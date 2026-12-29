# CLAUDE.md — Pokémon card catalog (repo: driftcodedev/biotech-catelog)

Read this first. It is the whole context; the owner (Brett) would rather not re-explain.

## What this is
A private, password-protected website for buying and reselling **raw (ungraded) Pokémon singles on eBay**.
Live at https://driftcodedev.github.io/biotech-catelog/ (GitHub Pages, encrypted with staticrypt).

THE ACCOUNT IS driftcodedev SINCE 2026-11-23 (Brett renamed BrettS600 -> driftcodedev; "i am not longer bretts600. i am
instead driftcodedev"). GitHub forwards the old owner name for git (clone / fetch / push), the API (301, 307 - also from a
browser with a CORS preflight, tested 2026-11-23) and raw.githubusercontent.com, until somebody takes the name BrettS600;
it does NOT forward GitHub Pages: https://bretts600.github.io/... is a 404. Secrets, deploy keys and tokens moved with the
repos (they belong to the repos / the account, not the name). Switched to driftcodedev the same day (g52): the iPhone
app's address (WebApp.swift - a reinstall from Xcode was needed), the collector's forecast.bin / scanidx.bin / hit.html
downloads and its push remote, scans.py's remotes and the scrap start signal, the phone app's SCAN_LIVE, the texts; the
four workflows' "repository: driftcodedev/card-data" through the Chrome editor. The droplet's clones (g53): at every
start collector.move_origins() points the code repo, the live and the archive checkouts' origin at driftcodedev (keeping
https / ssh as stored - read with `git config --get remote.origin.url`, which ignores insteadOf), and scans.py does the
same for its card-data checkout and the scan-results bare clone before each push / fetch. The scrap start signal had
been failing since the rename: urllib does not follow GitHub's 307 for a POST to the old name. The Card Ladder tab's
scripts: CLX.INBOX = 'driftcodedev/card-inbox' in card-data tools/clingest/browser/common.js, renewed in both run tabs'
clr-src-common the same evening (old kept as clr-src-common-prev). The bundle id io.github.bretts600.slabscanner
stays (changing it would make a new app). The website's saved browser settings are per address: the new address started
empty (unlock again, Your plan boxes, sync).
Everything runs on GitHub Actions; nothing runs on Brett's laptop. Never commit secrets or data.

The tabs (PriceCharting Catalog, eBay Catalog, eBay Raw Data, Forecast, Notification Settings, Transaction Report):
1. **PriceCharting Catalog** (default) — 43,891 English singles from PriceCharting's daily CSV, plus trend
   columns computed from this site's own daily snapshots (Δ7d/30d, 90-day range, volatility, Theil–Sen slope,
   volume drift) and a per-card Trend popup with a chart and a buy-gate table.
2. **eBay Catalog** — one row per card, numbers computed ONLY from eBay (PriceCharting is used just as the
   list of card identities). Four colored header bands: Observed (blue, independent inputs),
   Rates (green, from Observed), Decisions (amber: Anchor / Floor / Sell / P(sale in window) / Exp. days / Max buy /
   Net / Hot — depend on the two anchors and the Confidence, Window and Margin boxes),
   Trends (purple: the PriceCharting trend formulas applied to a 7-day median of raw sale totals, from the
   collector's per-card daily rollup kept 120 days; an eBay Trend popup shares the PriceCharting chart code).
3. **eBay Raw Data** — every matched raw listing first seen in the last 24 h, with the card's Anchor, this
   listing's own Sell $ / Max buy / Profit $ / ROI %, a PASS/reason verdict, Risk (scam-screen tier), Photos, Status and
   Time (h), plus PC ungraded $ and vs PC % (the PriceCharting price of the matched card and the listing's distance
   from it - the wrong-match rule, see "Is it the right card?"). Filters: Profit, ROI, "Listed within N h" (one
   number), a Condition chip (NM / LP / n/s), "Show suspects", "Too cheap only" (the mismatch-low list to check by
   hand). Listings with < 2 photos are left out; a "Scam screen" button shows the calibration table.

Top bar: Confidence (default 70%) and Window (default 48 h) — together the liquidity rule — "Only show hits"
(Raw Data → PASS rows only), Margin (default 10%), Buy tax (default 6.25%; Brett sets it to 0 the day eBay approves
his MA resale certificate — the machine's own figure is the BUY_TAX_PCT line in /etc/pokemon-collector.env, default 6.25,
and only affects the hourly log counts),
LP correction chips (read-only, three price tiers, see below), Calibration checkbox, README button (the
README modal contains the full method walkthrough — keep it in sync when the model changes).
Every table header has a `?` (help) and an eye (collapse the column to a thin strip; remembered per tab).

## Files
- `build_catalog.py` — daily build. Downloads PriceCharting CSV, filters, computes trend stats from
  snapshots, writes `site/index.html`. The page itself lives in `page/`: `style.css`, `body.html`
  (the three tabs' markup), `app.js` (the browser logic) and `help.js` (the README text and the column
  help), stitched into a shell template at build time — edit those, not the Python, for page changes.
  In `help.js`: every column has a `?` help entry in the `HELP` dict; the README text is the `README`
  constant; column dependencies are the `LINKS` dict. Keep each page file under ~90 KB so it can be
  pushed through the connector in one call.
  Decision columns are recomputed in the browser (`decide()`), mirroring `compute_stats()` in the
  collector — keep the two in step.
- `ebay_sweep.py` — the collector's statistics module (and the manual-only Actions fallback). Sweep (newly listed, Ungraded condition id 4000,
  category 183454, $25–500, fixed price, US) → title matching → tracking (hourly presence sweep +
  single `getItem` calls; batch getItems is partner-only) → per-card stats → `live/ebay_live.bin`.
  `api_get()` retries connection errors; a failed lookup in enrich/track skips that listing, never the run.
  Constants at the top: sweep band, tracking cadence, gate (fee, shipping, tax, margin), CONFIDENCE,
  DEPTH_CAP, UNDERCUT, BO_HAIRCUT, hot-card thresholds, calibration thresholds, DAILY_KEEP_D / MED_WINDOW_D
  for the trend rollup. `--dry-run` uses `fixtures/`.
- `.github/workflows/update_catalog.yml` — daily 10:00 UTC + manual. Downloads snapshots from the
  release, builds, staticrypts, deploys Pages, uploads new snapshots. Counts only `pc_catalog_*` assets.
- `.github/workflows/ebay_sweep.yml` — manual only (`workflow_dispatch`; the schedule was removed 2026-10-01 when the
  machine took over), concurrency group `ebay`. Runs the collector, then
  force-pushes `live/ebay_live.bin` to a one-commit `live` branch (the page fetches it via
  raw.githubusercontent.com, which allows CORS; release assets do not).
- `forecast.py` (the Forecast tab's model, run by the site workflow; VERSION 2 since 2026-10-24: the reversal rank, the
  corrected regime and the empirical chance tables, no sklearn), `forecast_math.py` (the tab's plan arithmetic in
  Python, a line-for-line mirror of app.js: `levels`, `plan`, `standard_plans`, `actual_net`; the collector and the
  replay import it), `forecast_calib.json` (the v2 tables as the replay's static fallback; `forecast.py --write-calib`
  refreshes it) and `forecast_hist.py` (the Forecast history replay, run by `.github/workflows/forecast_history.yml`
  on the 2nd of each month; writes forecast_hist.bin to the snapshots release, which the site build copies into the
  page). See THE FORECAST TAB, FORECAST HISTORY and THE FORECAST TAB, VERSION 2 below (version 2 wins where they differ).
- `data_archive.py` + `.github/workflows/data_archive.yml` — the data folder (`data/`, see THE DATA FOLDER below): PokeViews'
  feeds, the PriceCharting panel, the eBay Catalog of the day, committed to main by the workflow daily. `data/README.md` is
  the dictionary; read it before analyzing anything in there.
- `data/research/` — the forecast research log (round 1 2026-10-24, round 2 2026-10-26; see THE RESEARCH FOLDER and THE
  RESEARCH FOLDER, ROUND 2 below): `experiments.csv` (the
  registry), `FINDINGS.md` (what to build), `notes/`, `results/`, `scripts/` (rerun with `run_all.sh` or the
  `Research results` workflow), `ideas_backlog.csv`, `sources.md`. Read experiments.csv and FINDINGS.md before touching the
  Forecast model.
- `requirements.txt` — pandas, numpy, requests, cryptography, scikit-learn.

## Storage (git must stay small)
- Daily PriceCharting snapshots (`pc_catalog_YYYY-MM-DD.csv.gz.enc`, every PriceCharting column) and the
  collector state (`ebay_state.json.gz.enc`) are **release assets** on the release tagged `snapshots`,
  never committed. Encryption: AES-256-GCM, key from SITE_PASSWORD (PBKDF2), layout salt16|nonce12|ct.
- The eBay live file uses a deterministic key (PBKDF2 of SITE_PASSWORD with fixed salt
  `biotech-catalog-live-v1`) embedded in the page as `HKEY`; the history shards use the same key.
- The `live` branch is force-pushed every couple of minutes by the machine on purpose (no history growth).

## Secrets / variables (GitHub → Settings → Secrets and variables → Actions)
`PC_DOWNLOAD_URL` (PriceCharting CSV link or bare token), `SITE_PASSWORD`, `EBAY_CLIENT_ID` (App ID),
`EBAY_CLIENT_SECRET` (Cert ID), variable `BUYER_ZIP`. Production keyset; account-deletion exemption ticked.
eBay app token = client-credentials, scope `https://api.ebay.com/oauth/api_scope`. Budget 5,000 calls/day.
`lookup_budget()` reserves the day's remaining sweeps (8 calls each) and hourly presence walks (40) first and
spreads whatever is left over the remaining runs as getItem lookups (enrich gets 1/7, track the rest, capped at
6 / 35); it recomputes from actual usage every run, so sweeps never get skipped for budget. Hard stop at 4,950.

## Where it runs now (2026-09-30): a rented machine
The eBay side moved off GitHub Actions to a DigitalOcean droplet ("pokemon-collector", $6/mo, Ubuntu 24.04, NYC1)
running `collector.py` as a systemd service (`pokemon-collector`). Reasons: GitHub's terms don't cover an always-on
data collector, scheduled runs can't go under 5 min and get delayed, and 1-minute discovery needs a loop. Layout on
the machine: /opt/pokemon-collector/{repo,venv,data,.ssh}; secrets in /etc/pokemon-collector.env (only there — never
in the repo); state in data/ebay_state.json.gz.enc; results force-pushed to the `live` branch with a deploy key
(ebay_live.bin, collector.log, hourly state backup). `setup.sh` installs all of it (`curl … | bash` as root).
Operating it: the machine pulls `main` every 5 min and restarts itself when collector.py / ebay_sweep.py change, so
pushing to GitHub is still the whole deployment step; its log is `collector.log` on the `live` branch (read it with
the connector, ref=live); on the machine: `journalctl -u pokemon-collector -f`. Budget: eBay's own remaining-calls
figure (Developer Analytics `rate_limit`, read hourly) paces everything; discovery is reserved first, the rest is a
token bucket (`refill()` / `spend()`). Outcomes: hour windows by listing start date re-read with the search endpoint
(`itemStartDate` filter, $35–500 band; hourly for day 1, 6-hourly to day 3, daily to day 10), one getItem per
vanished listing, the 3 cheapest copies of every priced $40–500 card re-verified every 48 h, keyword-only listings
checked at day 1 and 3, open listings closed as stale at 30 d. A self-test on start proves the date-window filter
works before re-reads are enabled (`window_ok`). The Actions workflow `ebay_sweep.yml` is the fallback (manual only
once the machine is confirmed publishing); it must not run on a schedule at the same time, since both force-push
the `live` branch.
THE BOX TODAY (2026-10-23, after the memory incident below): 2 GB RAM / 1 vCPU / 25 GB disk ($12/mo; resized from
the $6 1 GB plan with "keep the storage size fixed" ticked, so it can be downsized again), plus a 2 GB swap file
(/swapfile, in /etc/fstab, vm.swappiness=10 in /etc/sysctl.d/99-swap.conf). Droplet id 605047934, IP 165.22.191.104.
Brett does not want his Mac used to reach it (he refused an ssh from device_bash): droplet work goes through the
DigitalOcean web console in his Chrome, https://cloud.digitalocean.com/droplets/605047934/terminal/ui/ (a root
shell; the repo on the box is owned by user `collector`, so `git` there wants `sudo -u collector` or
`safe.directory`). The service: `systemctl status/restart pokemon-collector`, `journalctl -u pokemon-collector -f`,
Restart=always / RestartSec=15, ExecStartPre `git pull --ff-only`. Between 2026-10-21 07:00 and 2026-10-23 15:17
the OOM killer killed the collector 839 times (every ~4.5 min, 18 s restart, never reaching a publish) on 1 GB with
no swap; the diet below plus the swap file brought the first publish back at 15:27 UTC, the resize followed.

## Is it the right card? (identity checks, added 2026-10-04 at Brett's request)
Brett's two fears: buying a card that was matched to the wrong (dearer) catalog row, and missing deals the matcher
refused. Nobody has measured the matcher's accuracy yet (see Roadmap 2). What guards identity now, all in `ebay_sweep.py`:
- `match_title()`: REJECT words -> ePID (only when the title agrees: `epid_match()` checks the card number, the printed
  total and the name; the old code trusted the ePID blindly) -> card number -> set, by its words in the title or its
  printed total -> the card's name must be in the title -> the printing (`resolve_variant()`: the most specific claimed
  variant wins, so "Master Ball reverse holo" is the Master Ball row). `unknown_printing()` / CLAIM_WORDS: a title that
  names a printing the catalog lacks for that card (reverse, 1st edition, shadowless, jumbo, Master/Poke Ball, staff,
  prerelease, cosmos) is unmatched ("printing not in catalog"), never filed under the plain card.
- Printed set totals come from the open Pokemon TCG dataset (`official_totals()`, cached on the Catalog as
  `cat.totals`; the same alias rules as `set_totals()` in build_catalog.py - keep the two in step). Sizes learned from
  titles (`state["denoms"]`) remain the fallback. Between two sets that both fit a title, the one whose total matches
  wins unless the other is named with more distinctive words ("4/130 Base" -> Base Set 2; "4/102 Celebrations" stays
  Celebrations). A match whose total contradicts the set reads "number+set (total differs)" in `how`.
- Price against PriceCharting (`pc_flag()`, stamped every cycle by `stamp_pc()` as `rec["pc"]`, `rec["pcm"]`): total
  under PC_LOW (40%) or over PC_HIGH (300%) of the card's PriceCharting ungraded price = a wrong match. Skipped when
  PriceCharting has under PC_MIN_SALES (20) sales/yr, when the set is under PC_NEW_SET_D (30) days old, and on the
  low side for MP/HP copies. Verdicts "mismatch: too cheap" / "mismatch: too high". Brett asked for this as a HARD
  rule (not a warning); the too-cheap ones stay visible on Raw Data behind the "Too cheap only" chip.
- Item specifics (`verify_hits()` -> `check_identity()`): a listing from the last 24 h that clears the price gate at
  any margin (liquidity ignored, review band included) gets ONE full getItem; card number, card name, set
  (`Catalog.set_fit()`), language, graded, card size and finish/features are compared with the matched card ->
  `rec["idv"]` = ok / conflict / none, `rec["idr"]` = what disagreed. A conflict turns PASS into "ID conflict". On the
  machine these lookups run first among the optional work (<= VERIFY_MAX_CALLS a minute, VERIFY_DAILY_MAX a day).
- The same lookup settles the PRINTING (2026-10-04, Brett's idea): Finish / Features / Card Size are read as title
  words (`printing_words()`) and matched to the bracketed printings the card has. If they name another row of the
  same card, the listing is re-filed there (`refile()`, `how` gets "+specifics") - but only when the title names no
  printing of its own and the listing's price fits the printing named (PRINT_FIT); a title that says otherwise, or a
  price that does not fit, makes it a conflict. A printing the catalog lacks is a conflict; a bare "Holo" or silence
  moves nothing. Lookups beyond the gate
  (ranks 3-6 in `verify_hits()`, one per PRINTING_EVERY_S, PRINTING_DAILY_MAX a day): unmatched "ambiguous variant"
  titles kept in `state["pending"]` (>= PENDING_MIN_TOTAL, PENDING_KEEP_H hours; `settle_pending()` files them with
  `how` = "specifics"), and mismatch-flagged listings that another printing's PriceCharting price fits (PRINT_FIT).
  Hourly log lines "Printing: ..." and "Unmatched this hour: ..." (by reason) show whether it earns its calls.
- Trial result (2026-10-04; `aspect_trial()` in collector.py, now off with TRIAL_RUNS = 0): eBay's filtered search
  works for values it knows - `aspect_filter` Finish:{Reverse Holo}, Features:{1st Edition}, Language:{Japanese} each
  returned listings whose own specifics said so (3 of 3 read back). A value it does not know is silently ignored and
  returns everything (Card Size:{Jumbo}; the real value is Oversized). The $25-500 band held 504,500 raw singles:
  Finish Holo 391k / Regular 65k / blank 30k / Reverse Holo 27k; Features blank 227k / Full Art 112k / Promo 78k /
  Unlimited 55k / 1st Edition 28k / Stamped 12k; Language English 421k / Japanese 58k / blank 23k / Chinese 5.6k /
  Korean 2.1k; Card Size Standard 305k / blank 198k / Oversized 1.9k. Of 174 tracked listings whose Finish says
  Reverse Holo, 14 sat under a non-reverse row; of 140 with Features 1st Edition, 60 sat under another row, but
  Features is keyword-stuffed (a title saying Unlimited carried it), so that claim is not trusted on its own. 4 of
  200 Japanese-language listings were tracked as English cards. NOT built yet (ask Brett): tagging sweeps for
  Reverse Holo / Oversized / non-English languages, roughly 4 filtered searches every 15-30 minutes.
- Unmatched reasons, first hour measured: no card number 68, rejected 55, no set/name agreement 30, ambiguous set 8,
  ambiguous variant 6, printing not in catalog 4 - titles with no card number are the biggest recall loss.
- First look at the real flagged listings (2026-10-04, read off the unlocked site through Chrome): of 224 too-cheap
  flags in 24 h about 80% were 30th Celebration Classic Collection reprints filed under the ORIGINAL card (Lugia
  149/147 -> Aquapolis: the reprints carry the original number and total), most of the rest scam-screen suspects, no
  real steals in the 75 read. Of 957 too-high flags most were plain overpricing (43% on cards PriceCharting values
  under $8.34, seen only because the sweep starts at $25), then NM vintage reverse holos, stamped / error printings
  and a few wrong cards. Fixed the same day (MATCH_VERSION 2, then 3): an anniversary word in the title ("30th", "25th",
  "Celebrations", "Classic Collection") sends the listing to the anniversary set's own row when it has one, and
  otherwise bars every card printed before that year (an undated row takes its set's date - PriceCharting leaves
  rows like Charizard [Black Dot Error] undated, and they slipped through at first); the name check goes by the first
  word that is not generic (`nkey`, GENERIC_NAME), so "Mega Mewtwo EX" is no longer Mega Lucario ex; "Non-Holo" no
  longer claims the [Holo] row; a lone [Jumbo] / [Staff] / [Prerelease] row is never the default; "Stage 2" is stripped so its 2 is not Base Set 2's; and `title_condition()` no longer
  reads hit points ("120 HP") as Heavily Played - that one had kept about 860 listings a day (9%) out of the
  statistics and the gate.
- `rematch()` and MATCH_VERSION: when the matcher changes, bump MATCH_VERSION. On its next start the collector runs
  the current matcher over every stored open and closed listing (moves it, drops it, re-reads the condition) and
  rebuilds the daily rollup, so an old mistake does not sit in the numbers for weeks.
- `wrong_card(rec)` (a mismatch flag or an ID conflict) keeps a listing out of `comparable()` and of every sold
  statistic: lambda, the anchor, the book, the daily rollup, the LP correction, the calibration tables.
- Live rows carry 27 pc, 28 pcm, 29 idv, 30 idr (appended, so an older page keeps working); the page mirrors the
  verdict in `verdictOf()` / `verdictCell()`. The hourly log line "Identity: ..." counts the flags.
- Tests used for this change (rebuild them the same way): a `fixtures/` folder with catalog.csv (id, console-name,
  product-name, epid, release-date, loose-price, sales-volume), sets.json (a copy of the dataset's sets/en.json),
  search.json, items.json (with localizedAspects), state.json; `match_title` cases for shared totals, reprints,
  variants, ePIDs and rejects; the page in jsdom.

Spare-call order since 2026-10-04 (`cycle()` step 3): identity lookups -> window re-reads -> one book check ->
confirmations -> keyword checks / enrich. Two starvation bugs led here: confirmations once took every token, so no
window was re-read for three days; then a 5-token reserve on confirmations plus unreserved book checks (34cf4e3) let
the book checks take everything - 0 windows and 0 confirmations an hour while about 650 listings an hour were
flagged as gone. The rules now: when a re-read is due and the bucket cannot pay for it yet, nothing after it spends
that minute (so the bucket reaches the price of a big window); book checks cover only copies the re-reads cannot see
(`rereadable()`), on cards with an anchor, one per cycle; confirmations get all the rest, in `confirm_queue()` order -
price band first, then the card's PriceCharting sales count (a where-to-look prior, never a model input: only a
fast-selling card can pass the gate, and its rate is only right if nearly all its sales are seen), newest flag first;
a listing flagged as gone leaves the book at once (`compute_stats`) and is dropped after VANISH_KEEP_D days if no
lookup reached it. The hourly "Waiting:" log line shows the three queues - read it before changing this again.

## Why there are almost no hits, and the three things added for it (2026-10-04)
Brett saw one PASS in a day and asked whether to drop the eBay model for PriceCharting prices. Measured on that
day's listings: 2,010 of ~9,000 could be judged (51 liquid anchored cards at his settings); 45 were 30%+ under the
anchor, nearly all "over max buy" because cheaper copies were already listed (prices of the new 30th Celebration set
were falling). A PriceCharting-only gate would have flagged ~140, mostly traps: stale prices on new sets (Mew ex SIR
$147.66 on PriceCharting, unsold copies at $83-101), vintage cards cheap for their condition, reprints, zero-feedback
sellers. The sales tracker had also been missing most sales since Oct 1 (see the spare-call order above). Decided:
- NOT PriceCharting-only. PriceCharting as a fallback anchor for cards with < ANCHOR_MIN eBay sales, capped by the
  cheapest believable live copy: verdict "LEAD" (`lead_decision()` / `leadDecide()`, LEAD_* constants; 49 that day).
  Leads get the item-specifics lookup (rank 2 in `verify_hits()`), a "Leads only" chip, and never count as a hit.
- Offer list (page only, `offerRows()` / `openOffers()`): open Best Offer listings from every card's book where an
  offer at that listing's Max buy is <= 30% under the ask. Brett sends offers by hand; no API can.
- Auction trial (`auction_read()` / `auction_finish()` in collector.py, log only, AUCTION_TRIAL_DAYS = 4, about 240
  calls a day outside the token bucket): the collector reads fixed-price listings only; this counts how many auctions
  on priceable cards close at or under max buy. Read the hourly "Auction trial:" line and the "closed UNDER max buy"
  lines, then decide whether to build an ending-soon list. Bidding stays with Brett (or a sniping service).
- A neural network was considered and rejected: no completed flips to learn from, and it cannot create mispricings.
- Phone alerts (2026-10-05): `alert_hits()` in collector.py pushes each new PASS once through ntfy (`push()`), in the
  same minute it is found (its item specifics are read first). The channel name is NTFY_TOPIC in
  /etc/pokemon-collector.env - Brett types it on the machine, never in chat; without it nothing is sent, and a one-time
  "Alerts are on" message confirms the wiring. The alert's link opens `page/hit.html` (published unencrypted next to
  the site by the workflow; it holds no data - the hit travels base64 in the link's # part, built by `hit_payload()`).
  The screen follows Brett's spec: the matched PriceCharting card (name with brackets, number / set total, printing,
  ungraded price, a button to PriceCharting's own page for its picture - their feed has no images and scraping them
  is not allowed) beside the eBay photos; Yes / No; then NM or LP with each one's Max buy, profit and ROI, LP locked
  under his margin; scam points with reasons on "watch" listings. NM / LP opens the listing in the eBay app: the
  purchase itself is always Brett's tap (eBay's 2026 user agreement bans automated buying). Not built yet: alerts for
  LEADs, the 10-minutes-before-the-end auction alerts (waiting on the auction trial), decision logging.
- `settings.json` (repo root) holds Brett's gate numbers - margin_pct, buy_tax_pct, confidence_pct, window_h.
  `apply_settings()` in collector.py re-reads it whenever it changes (no restart), and the collector's verdicts and the
  phone alerts follow it. The boxes on the site only change what the page shows in his browser; they never reach the
  machine. When he asks for different numbers for his alerts, edit this file.
- Alerts tab (2026-10-05, the fourth tab; `al*` functions at the end of app.js, `#p-al` in body.html): the numbers
  that decide what reaches the phone - margin, buy tax, confidence, sell window, minimum profit in dollars, buy price
  range, hits / leads / scam-watch switches, quiet hours - each with a `?` popup (HELP keys `al_*`). The boxes at the
  top of the page stay what they were: filters for the tables in Brett's browser. "Save alert settings" cannot write to
  the repo or the machine (the site is a static page), so it posts the settings to a private ntfy channel that
  `read_requests()` in collector.py polls every cycle. The channel name and the HMAC key that signs each message are
  both derived from the live key (`es.live_key(SITE_PASSWORD)`, the page's HKEY), so nothing had to be set up and a
  forged or replayed message is ignored. Accepted settings live in `state["vps"]["alert_cfg"]` and override
  settings.json (now only the starting values); `apply_settings()` puts them into the gate each cycle; `alert_hits()`
  applies the filters; `alert_status()` reports what is in force as `live["alert"]`, which the tab shows as "On the
  collector now" and uses to confirm a save. The tab's Preview re-judges the last 24 h of listings in the browser with
  the numbers typed in, saved or not. "Send test alert" asks the collector for one over the same channel. Hits push at
  priority 5, leads at 3, anything during quiet hours (America/New_York) at 2.
- Price drops and history (2026-10-05): a re-read that finds a LOWER price queues the listing in
  `state["vps"]["drops"]`; `alert_hits()` judges it with `es.verdict()` and alerts it as "Price drop: ..." (older
  listings are not in the live rows, so this is their only way in). Every alert is appended to
  `state["vps"]["alert_log"]` with a one-time token; the alert link carries the token and the request-channel name,
  and hit.html posts Brett's final tap back ({"dec": {i, tk, d: nm | lp | no}}, unsigned - the token vouches for
  it). `alert_status()` sends the last 40 as `live["alert"]["hist"]` with each listing's fate; the tab's History card
  shows them. His No taps are the running accuracy check on matching. Not built yet: the auction alerts.
- PriceCharting's picture on the check screen (2026-10-05): `pc_image()` reads the image address off the matched
  card's public page when an alert goes out (one page per card, remembered in `state["vps"]["pc_img"]`) and the link
  carries it as `pci`; hit.html shows it beside the eBay photo and falls back to the button. PriceCharting's API and
  CSV have no image field; their terms of service have no clause against automated access (the limits are on sharing
  Price Data with third parties) and robots.txt allows /game/ - both read through Brett's browser that day. An earlier
  note in this chat that it "needed their permission" was a guess and was wrong.
- Why the photo check matters: the one hit of Oct 4 (eBay 128114641633) had title AND item specifics for Charizard
  11/108 Evolutions while its photo showed a Charizard VMAX. No text check can catch that; only the picture does.
- Auction alerts (2026-10-05, Brett chose the single 10-minute ping over a 10 + 2 pair: he reviews the card, then
  watches the listing and bids by hand in the last seconds): `auction_alerts()` in collector.py runs every 5 minutes
  with one search for auctions ending 9-15 minutes out (`itemEndDate:[a..b]`, falling back to `[..b]`), keeps those on
  priceable cards whose bid + shipping + tax is still under Max buy and that clear the Alerts-tab filters (profit and
  price range are applied to the max bid), reads item specifics and photos for up to 4 a run, and pushes "Auction ends
  in N min · bid up to $X". The check screen shows the current bid, a countdown, and NM / LP with the max bid for each
  (`d.au`, 5th element of `nm` / `lp`). `auction_finish()` always reads the final price of an alerted auction and the
  History card shows it beside his max bid. The Auctions switch on the Alerts tab turns it off; with it on, this reader
  also feeds the trial's watch list and the trial's own 10-minute read is skipped. Expect many alerts and few wins:
  about 4% of the trial's first 69 auctions closed under Max buy, and most bids land in the final seconds.
- Tables (2026-10-05): every table row starts with a row-number cell that `makeTable` adds itself (`td.rn`, header
  "Row"; not part of the row data, so `data-k` indices are unchanged). Only the row of column names stays in view
  while scrolling: `.wrap` has NO overflow (with `overflow-x:auto` it became the sticky container and the header never
  stuck), the page itself scrolls both ways, and `th { position:sticky; top:0 }` pins the names to the top of the
  window; the group band on eBay Catalog is not sticky. A first version put each table in its own window-sized
  scrolling box - Brett rejected it the same day because the tabs, settings and filters then stayed on screen too.
  More rows load as the bottom of the page nears.
  Raw Data rows gained index 40 = PriceCharting sales per month (12-month count / 12) and 41 = eBay sales recorded in
  the 30-day window (`cs.k`); the order key stays the LAST element (`ordOf`). `cfg.inserted` is now a list of
  column insertions, each applied once to a saved hidden-column choice.
- LP correction tiers all showing one figure is by design, not a bug: a tier uses its own measurement only once it
  has LP_MIN_SALES (30) LP sales with a same-card reference; until then every tier falls back to the pooled figure
  (the chip now says "(pooled)").
- Revenue tab, step 1 of 2 (2026-10-05): Brett wants a tab of his OWN flips - purchase total (shipping and tax in),
  hours the listing had been up when he bought, sale total, hours it took to sell, net - plus card / set / number,
  purchase and sale dates, HOURS held (he asked for hours, not days), ROI, fees and shipping paid, source (hit, lead,
  offer, auction), predicted vs actual net, status, cash tied up; with a period picker (year, then a month range 1-12
  or a day range) showing total net, and the same picker on Raw Data for "what every hit would have netted" (sum the
  alert log; a ceiling). He chose automatic over a hand-kept sheet, so the data comes from his eBay account:
  `account.py` reads his sales (Sell Fulfillment `getOrders`) and purchases (Trading `GetOrders`, OrderRole Buyer)
  every half hour once EBAY_REFRESH_TOKEN is in /etc/pokemon-collector.env, and keeps them in `state["acct"]`
  (eBay only reaches back 90 days). Linking is his one-time act: he adds an eBay Redirect URL (RuName) in his
  developer account pointing at `link.html` on the site, approves on eBay, and runs `ebay_link.py` on the droplet with
  the code. The log gets counts only - it is public. Linked 2026-10-05 20:09 UTC (approval lasts ~547 days; his
  RuName is Brett_Schroyer-BrettSch-Cardca-yzzfsuzwm, accept / decline URLs left on eBay's defaults). The first pull
  succeeded and returned 0 purchases and 0 sales, so NOTHING in account.py has met a real order yet: the field names
  in `sale_rows()` / `buy_rows()` were written from memory of eBay's documentation - check them against the first
  real record.
- Revenue tab, step 2 (same day): `account.ledger()` builds one row per card bought, paired with its sale (exact when
  the sale's Custom label / SKU is the purchase's item number, else same matched card, oldest purchase first), plus
  sales with no purchase; `account.enrich()` finds when each listing went up (own records, else
  get_item_by_legacy_id). Net = sale total - actual eBay fee - SHIP_OUT - SUPPLIES (estimates; real label costs are
  not read yet) - paid. Rows ride in `live["acct"]["rows"]` (22 fields, see the docstring); the tab is table `rv` in
  app.js with `after: rvSummary`. `periodBar()` is the shared picker (year, then months a-b, or days a-b of one
  month); Revenue filters on the SALE date (purchase date for unsold cards). Raw Data's "if you had bought every
  hit" line sums `live["alert"]["all"]` (every logged alert: [when, promised profit, kind, answer]) over the same
  kind of period; hits only, with and without the ones he answered No to.
- Scam screen, first re-weighting (2026-10-06, from the popup's outcome table: 5,774 closed listings, "gone" 0.5%
  clean / 3.2% watch / 11.5% suspect): fb1 (seller 10-49 ratings), pct and ret no longer score (their listings were
  pulled no more than clean ones; the gate's seller bar is separate and unchanged); `dup` (photo also used by another
  seller: 8 of 16 gone, none sold) makes a listing suspect by itself. SCAM_POINTS holds the points for alert text.
  Brett chose to be ABLE to hear about suspects: Alerts-tab switch "Suspect listings" (cfg `suspects`, default off).
  With it on, `alert_hits()` re-judges a suspect with its tier set aside and, if it is a hit / lead, alerts it titled
  "SUSPECT: ..." with every reason and its points (`scam_words()`), reads its item specifics on the spot (suspects
  are not in the identity queue), and passes `risk` = [gone, closed] for the tier so the check screen can say how
  often such listings were pulled. A `dup` listing never alerts. Suspects stay out of all statistics. He turned down
  a separate, higher minimum profit for suspects. Auction alerts now carry the score's seller signals (fb0 / fbq /
  top / est) and respect the watch switch. The Alerts tab's checkboxes are drawn as on/off switches.
- THE 2-DAY RULE (2026-10-06; Brett: "I really only care about the cards that sell within 2 days"). Measured that
  day: 4,900 calls used of 5,000 (discovery + keyword page 1,730, re-reads 760, confirmations 1,370, auctions 420,
  identity / printing / enrichment 590), 3,270 listings flagged vanished a day, 13,300 waiting. Now a listing is
  followed for its first 2 days only (`es.FOLLOW_D`): re-reads every 3 h on day 1 and every 6 h to day 2.5
  (`REREAD_MAX_AGE_D`; the extra half day is what proves a listing was still up at 48 h), and `close_stale()` settles
  everything older than `STALE_D` = 2.6 days with no lookups: flagged inside its first 2 days -> stays in the
  confirmation queue; `survived()` (seen for sale at 48 h or later) -> `es.close_outlived()` = "stale"; never seen
  again after its last re-read -> removed, counted in nothing. Two exceptions he agreed to: a card's cheapest copies
  (its `cred` list and the first 3 of its `book`) stay open up to `RETAIN_MAX_D` 14 days and the existing book checks
  watch them on anchored cards; suspects get one lookup at `SUSPECT_LAST_D` 6 days (`suspect_queue`). A "stale"
  record is kept in full only when the listing carries a model stamp (ratio0 / p48_0) and only 31 days - 4,000 full
  records a day would not fit in the 1 GB droplet. The rest leave counts: `state["unsold"][card][first-seen day]`
  (feeds mu and the sell-through pool), `state["scam_stale"][day]` (the scam table's stale column; `scam_calib` adds
  it), `state["imgs"]` (photo -> seller, so a borrowed photo is still caught). CONSEQUENCE HANDLED IN THE GATE:
  `is_liquid` also required a 7-day sell-through >= 50%, which the data can no longer answer; sell-through is now the
  share sold within 48 h (pool: comparable listings first seen 3-33 days ago), and the bar is `ST_MIN` 0.25. It
  was first set to 0.20 (50% in 7 days at a steady selling rate = 18% in 2), then checked against the real listings
  at the switch (`st_translation`, logged as "Sell-through check"): of 79 fast cards with 7-day-old listings only 19
  passed the old bar, and on those same listings their 48-hour share ran 25% (lowest), 36% (lower quarter), 50%
  (middle) - sales come early, so 20% was too loose (it made 51 cards liquid against 39 under the old rule). 0.25
  keeps all 19 and admits nothing weaker than the weakest of them. HOT_MIN_SELLTHRU 0.80 -> 0.35 by the steady-rate
  formula, unchecked. The page mirrors the bar (`isLiquid`, st >= 25). The hourly "Liquidity:" log line counts the
  fast cards at 20 / 25 / 30 / 35% - the real test is the price calibration, once a month of 48-hour data exists.
  FIRST SETTLE (14:48 UTC): 13,252 outlived (4,869 full records), 769 lost sight of, 5,316 cheapest copies and 250
  suspects kept. The waiting queue still showed 11,573 "vanished inside 2 days", but most of those are the mass
  flags of Oct 4-5 (no `seen_open` yet then, so they cannot be told apart) and drop on Oct 7-8: the young / old
  split of the ~3,270 daily flags is therefore still NOT measured - read the hourly "flagged" count once those are
  gone before trusting any budget estimate. AT THE 25% BAR (15:00 UTC): 101 cards fast by sales rate; at 20 / 25 /
  30 / 35% the count passing was 50 / 31 / 20 / 12, so 31 liquid (39 that morning under the old rule, which had
  measured few cards yet and was heading for about 19 in 79). Listings passing the gate fell from 4-6 to 1. Two
  faults in that first figure were then fixed: the pool cut records by the hour and counts by the day (unsold
  counted, sold not, for part of a day - heavy while the pool is five days deep), and it counted
  vanished-but-not-yet-looked-up listings as unsold; the pool is now by first-seen calendar day on both sides and
  leaves unknown outcomes out. `st_translation` did its one job and was removed (its 7-day side decays now that
  nothing is followed past day 2; only its PRE-settle reading - 19 of 79, lowest 25% - is valid). Known costs he accepted:
  sales of copies older than 2 days go unrecorded (lambda, Sold 30d and the anchor lean to fast sales), price drops
  after day 2 are unseen, "Active / Listed now" = fresh copies + the retained cheapest. NOT built (he was offered
  them, did not ask): checking only cards with enough PriceCharting volume; waiting for a second miss before a lookup.
- RAW DATA AUCTION VIEW (2026-10-06, designed with Brett over several messages): the chip "Auctions sent to my
  phone" (`au-er`) swaps the Raw Data table to `LIVE.au` - every ordinary listing disappears - and shows four
  columns that exist only there (class `auc`; Item $ is class `fxc` and hides): Bid at alert $ (42), Sold for $ (43),
  Profit at final $ (44), ROI at final % (45); the order key moved to index 46. Rows are built by `auRows()` in the
  listing-row layout so sorts and filters work, and drawn by `auRow()`. HIS DECISIONS: reuse Max buy and Verdict, no
  new result column; the EXISTING Profit / ROI are the worst case if he wins (he pays his whole Max buy, so ROI =
  his margin on every row), the "at final" pair is the best case (the close with no bid from him); Max buy, both
  profits and the Verdict follow the SAVED Alerts-tab margin and buy tax - not the top boxes, which are disabled
  while the view is on - so changing the margin re-judges every past auction; only what selling brings in (`net`,
  NM and LP) is frozen at the alert. "Listed within" becomes "Alerted within" (hours since the ping). Collector:
  `v["au_hist"]` (60 days, `AU_HIST_KEEP_D`) gets a full record per auction alert, `auction_finish` writes fin / fb2
  / fst (sold | nobids | gone), `read_requests` copies his answer, `au_rows()` publishes them as
  `live["alert"]["au"]`; `au_backfill()` ran once for the 9 alerts sent before this existed (marked old: bid and
  shipping recovered from `auction_done`, net from the logged profit at 10% margin). Verdict: PASS = closed at or
  under Max buy, over max buy, no bids, not finished, no result. Caveat shown on the page: a final price is the
  price WITHOUT his bid; had he bid he would have lost or paid more.
- PHONE CHECK SCREEN, second layout (2026-10-06, Brett's list): the first question shows one fact per row with a line
  between rows, PriceCharting on the left and eBay across from it - Set / card number | Ungraded price vs Total
  price (card + shipping + tax, the tax being the Alerts-tab buy tax when the alert was SENT; a link already on the
  phone keeps its numbers) | Sales per month vs Sold this month | Seller. Gone at his request: the card name and the
  listing title in the columns, "Listed now", "regular printing", "item specifics agree". Kept on my advice, which
  he accepted: the printing tag when the matched card IS a special printing, a red line when the item specifics
  DISAGREE, the seller row. Tapping the eBay photo or its heading opens the listing. Under Yes / No there is "Next
  question", which shows the condition screen and records nothing; Yes now records `yes` ("same card", never
  replacing an nm / lp / no already given). A No on a listing the scam screen had not flagged is copied by
  `note_wrong()` into `v["wrong"]` (kept 365 days, `live["alert"]["wrong"]`) and listed as "Wrong matches" on the
  tab - the matcher's test cases; alert-log entries now carry `tr` (tier), `card`, `cs` for that. The ROI and tax
  on the screen were already taken from the settings in force when the alert is sent.
- TAB NAMES (same day): "Alerts" is shown as "Notification Settings" and "Revenue" as "Transaction Report". Only
  the labels and the visible wording changed: ids (`p-al`, `p-rv`), hashes (#alerts, #revenue), `TABLES.rv`, cfg
  keys and this file's older notes still say alerts / revenue.
- LAYOUT (2026-10-07, Brett's screenshot): the Confidence / Window / Only show hits / Margin / Buy tax boxes, the LP
  correction chips and Calibration left the tab row. They are `#gatebar`, the first thing inside the Raw Data panel,
  so they show under the tabs on that tab only; same ids, so `settings()` and everything else is untouched. They
  STILL drive the eBay Catalog's Decisions band (its note now says so) - he asked for them to be hidden there. The
  tab row keeps the tabs and README.
- README PER TAB (same day): `README` in help.js is now {pc, ec, er, al, rv}; the button opens the one for the
  tab in view (`curTab()`). The old single README's 16 sections were split between eBay Catalog and eBay Raw Data
  with cross-references rewritten; the PriceCharting, Notification Settings and Transaction Report ones were written
  new from the column help. Sections are numbered from 1 in each.
- THE PENCIL (same day): every "?" popup and every README has a pencil. A "?" edit is three plain-text boxes
  (formula, meaning, example); a README is edited in place (contenteditable, cleaned by `cleanHtml()`: structure
  tags and classes only). `sendEdit()` signs the text like the alert settings and posts it to the same private ntfy
  channel as base64 pieces of 2,400 characters (ntfy holds 4 KB a message); `help_edit()` in collector.py reassembles
  them into `v["help"]` ('h:<column key>' -> {f, m, e}, 'r:<tab>' -> html) and publishes `live["help"]` = {t, v}, so
  an edit shows on every device and survives rebuilds. Until the collector confirms (help.t >= the edit's time) the
  page shows it from `PEND`. "Restore the original" sends `del`. The public log names the key, never the text. The
  built-in wording in help.js stays the fallback - when help.js changes, an entry he has edited keeps HIS text.
- HIT TOTAL vs THE TABLE (2026-10-06 evening). Brett saw "$289.48 from 7 hits" over a table of 4. Both were right:
  the total counts every hit ALERTED in the period (`live["alert"]["all"]`), the table shows the last 24 hours judged
  as they stand NOW. Of that day's 7: 4 still passed, 2 had turned "not liquid" since their alert (Blastoise #2,
  Team Rocket's Mewtwo ex #231 at +$116 - most of the total, and probably a wrong match), 1 was first seen more than
  24 h earlier. The line now reads "$T = N hits from Buy It Now ($A) + X hits from auctions ($B, at the final
  price) · M left out as mismatches · Show them", and `openHits()` lists each with where it stands in the table now.
  Auction hits = alerted auctions whose close was at or under Max buy, valued at Profit at final.
- RARITY AND FINISH, FROM BOTH SIDES (2026-10-12, Brett: "most of the PriceCharting-to-eBay mismatches are finish
  and rarity mismatches"). PriceCharting states neither. cardfacts.py (new, shared by the build and the collector)
  fills them in during the daily build: `annotate(pc)` joins every row to TCGplayer's catalog through the tcg-id
  column (TCGCSV, tcgcsv.com/tcgplayer/3/<group>/products + /prices: Rarity and Number in extendedData, one price
  row per printing - Normal / Holofoil / Reverse Holofoil ...; ~84% of rows) and to the open Pokemon TCG dataset by
  set name + card number (the build's set aliases, plus Black Star promos by number prefix / release year; ~85%);
  the finish of the untagged row comes from TCGplayer's printings, else from the rarity (holo rarities holo,
  Common / Uncommon plain, a plain Rare plain before Scarlet & Violet and holo from it on), and the bracket tag
  overrides (tag_finish). New snapshot columns `rarity`, `finish`, `rf-source` (tcgplayer | dataset | tag), page
  rows DATA[14], DATA[15]. The vocabulary for comparing the two sides is coarse on purpose (rarity_tier C / U / R /
  H / X / P, rarity_agree same / near / far; finish_class reverse / holo / plain): "near" is seller imprecision,
  "far" is another card. CLASSIC COLLECTION (2026-10-13, the Crystal Lugia 149/147 hit): tier "K" = an old card
  reprinted with the anniversary stamp (Celebrations, 30th Celebration); TCGplayer lists it as its own rarity, apart
  from the set's own Secret Rares. K vs Secret / Holo / Rare = "near" (sellers reuse the ORIGINAL card's rarity
  word), K vs Common / Uncommon / promo = "far". The printed total decides: the reprint keeps its original number
  (149/147, 4/102), the set's own cards carry the set total (/128) - check_identity notes the first and calls the
  second a conflict on a Classic Collection row; compare_facts marks /<set total> on a K card "far". learn_facts
  falls back to the ePID memory's product record when the payload has no product block and the seller's words are
  all there is (src "memory"). The page mirrors tier K (rarityTier / rarityAgree, the amber tooltip), the number
  cell shows "149 cc" instead of 149/128 for a K card, hit.html says "numbered as the original card was".
  Brett also wanted EVERY photo on the Review / check screens: imgs keeps up to 24 (was 4). ut/test_classic.py. THE EBAY SIDE: a getItem with fieldgroups=PRODUCT (the product container comes ONLY with
  that field group - found the hard way on deploy day) carries eBay's catalog product (`product.aspectGroups` -
  the "About this product" block: Set, Rarity, Finish, Card Number, Card Name) and the seller's `localizedAspects`;
  es.ebay_facts(it) takes the product's word first -> rec["ef"] = {s, r, f, n, k, src, cmp} (es.learn_facts), kept
  on the closed record too. It is read at a listing's FIRST lookup: the collector's confirm() asks for
  fieldgroups=PRODUCT instead of COMPACT when the record has no "ef" (same one call, bigger reply - no extra API
  budget; the budget is fully spent and the confirm queue already starves), and the ID checks (verify_hits) ask
  for PRODUCT too.
  THE EPID MEMORY: state["epids"][epid] = the product's facts + votes {card id: n} for the catalog card its
  listings were filed under when the number named the card and nothing was "far"; es.match_title(..., mem=
  state["epids"]) tries memory_card() first (how = "epid"), checked by epid_match against the title;
  es.inherit_facts() (hourly, same log line) gives every open listing of a KNOWN product the product's facts with
  no call of its own (src "memory"; on deploy night 2,779 of 24,553 open listings qualified at once, 18,291 carry
  an epid, 5,126 distinct) - the only way the eBay Set / Rarity / Finish fill in faster than one call per listing
  while eBay's 5,000 calls a day are spent (discovery 1,440, confirms ~700 with a backlog, re-reads, ID checks).
  Brett wants them in days, not weeks and will NOT raise the eBay limit: he chose the BACKLOG PASS (same night):
  facts_backlog() lists cards with open listings and eBay's record on none (most listings first; per card the
  listing whose epid covers the most open listings, else the cheapest; a tried card waits FACTS_RETRY_D = 3 days),
  the cycle spends FACTS_MAX_PER_CYCLE = 1 token a minute on them (after the ID checks and window re-reads, before
  the book / confirm queues; confirm(..., "facts", cat) does the lookup, inherit_facts() right after), and while
  FACTS_BIG = 100 or more cards wait, discovery sits out every third cycle (refill()'s reserve shrinks to match).
  It returns to the normal rate BY ITSELF when the pile is below 100 ("Facts pass: ..." log lines mark both
  transitions); a new card still gets its one lookup. v["facts_done"], v["facts_back"], v["facts_tried"]; the hourly
  "Facts:" line reports the pass. ut/test_factspass.py.
  es.apply_epid_memory() (hourly, with the "Facts:" log line) moves open listings their product contradicts
  (>= 2 votes for another card, none for theirs, title agrees). CONFLICT RULES (check_identity): the product's
  aspects feed the number / name / set checks before the seller's; rarity "far" is a hard conflict; a finish
  "far" from the product record is a hard conflict only when the catalog's finish is TCGplayer-backed or a tag
  (`rfsrc`), otherwise a note; the product's Finish also drives the printing move (Reverse Holo -> the [Reverse
  Holo] row). LIVE FILE: listing row 34 = facts_row [set, rarity, finish, name, number, src, set cmp, rarity cmp,
  finish cmp] (None = not looked up, [] = nothing on it); live["ef"] = card_facts {card: [majority rarity,
  majority finish, n with facts, n far]}; live["epids"] = memory size. PAGE: cells4(r, mid, afterSet); PC
  Rarity/Finish after Set / Card on all three tabs (pc data-k 14, inserted {v:4, at:4, n:1}; ec row 46 text / 47
  facts / 48 sort text, inserted {v:5, at:4, n:2}, Card band colspan 8, Compact indexes +2); Raw Data: "Set" is
  "PC Set Name" (help er_pcset), "eBay Set Name" beside it (row 49), PC / eBay Rarity/Finish after Set / Card
  (rows 47 / 48 facts / 50), inserted {v:10, at:4, n:1}, {v:11, at:6, n:2}; cells red (td.rfbad) on "far", amber
  (td.rfnear) on "near"; "Disagrees only" switch (#dis-er, rfBad(r), count #ndis); auction and hit-history rows
  copy the facts from the live row of the same listing. Help: rf_pc, rf_ebay, er_pcset, er_eset. The workflow
  re-uploads the day's snapshot with --clobber when a later run the same day rebuilt it, and the collector's
  load_catalog() re-reads the newest snapshot whenever its bytes change (sha256 in vps.catalog_sha), not only when
  the name does. Coverage at the change (Oct 11 snapshot, dataset route only, TCGCSV unreachable from the
  container): rarity for 37,417 of 43,939 rows; the rest are Topps / Burger King / Dunkin / Artbox cards and old
  promos. Tests: ut/test_cardfacts.py, ut/test_facts.py, ut/test_confirm.py, t/test_ui5.js.
  LESSONS FROM THE FIRST LIVE HOURS (same day): (1) the stored verdict (ef["cmp"]) is written when the listing is
  looked up and never changed by itself, so a vocabulary fix showed on the page only for NEW lookups -
  es.refresh_facts(state, cat) now re-reads every record's verdict at startup, hourly (before apply_epid_memory;
  "... N verdicts re-read" on the Facts line) and whenever load_catalog() finds other bytes; the page's own
  rarityAgree / finishAgree are used only for the eBay Catalog's per-card cell, the Raw Data cells show the
  collector's verdict. (2) A bare "Rare" from a seller is the generic word for anything above Uncommon (a seller's
  "Rare" on a Special Illustration Rare is not another card): rarity_agree is never "far" when either side is tier
  R (cardfacts.py and app.js alike). (3) PriceCharting's one "Pokemon Promo" set has no counterpart in eBay's set
  words ("SM Black Star Promos", "Sun & Moon", just "SM"): for a promo card the set verdict is "same" when eBay's
  set says promo and None otherwise - the card number decides, never the set words. (4) "Futuristic Rare" and
  "Black White Rare" (Mega Evolution / Black Bolt - White Flare) are top-tier (X) rarities. The 13 "disagrees" of
  the first hour became 8, all real questions (a 151 card filed under 30th Celebration, a Triumphant original vs
  the Classic Collection reprint, "XY" on a Pitch Black card, a prerelease stamp the seller calls a Holo Rare).
- CHECK SCREEN ROWS (same evening, Brett: "three more lines - Set Name, Rarity, Finish - in each column for the
  eBay listing and the PriceCharting listing, so I can compare the two"): hit.html and the laptop's Review modal
  (openReview) show them right under "Set / card number". Left = the card's own words (hit_payload "rf" = [rarity,
  finish]; the set name with its "Pokemon " dropped, as the title line already did; "unknown" when the build has
  none). Right = eBay's record of the listing (hit_payload "ef" = es.facts_row(rec): None -> "not read", [] ->
  "not stated"), red (b.bad) when the collector's verdict is "far", amber on "near" - the same verdicts as the Raw
  Data cells, never recomputed on the page. So that the record is there when the alert goes out, every getItem
  before an alert now asks for fieldgroups=PRODUCT and calls learn_facts: the suspect path in alert_hits and the
  auction lookup in auction_alerts (the hit path already went through verify_hits). ONE LINE EACH (Brett: "if the
  set name is too long, decrease the font so it fits on its own line"): fitRows() shrinks b.fit cells from 16px to
  12px; if the name still overflows it drops eBay's era prefix up to the first ": " ("Scarlet & Violet: Obsidian
  Flames" -> "Obsidian Flames", "SWSH: Sword & Shield Promo Cards" -> "Sword & Shield Promo Cards") and shrinks
  again to 9px; a name no shrink fits (the Topps sets, 1.6% of cards) wraps at 11px rather than being clipped.
  Measured at 360px wide (Playwright, t/hit/test_hit.py): the column is 155px, "Special Illustration Rare" sits
  at 13.5px, everything else at 16px. t/test_review.js opens the modal in jsdom. The build log now names rarity
  words the tier vocabulary cannot place ("Rarity words the vocabulary does not know"), so a new era's rarity is
  caught the day it appears.
- PRICECHARTING'S OWN CHART, PER CARD (2026-10-12 evening, Brett: "I want the exact graph that shows the ungraded
  price and total volume per month on PriceCharting since the card was released. There must be a way"). THE WAY: the
  chart on a card's PriceCharting page is drawn by their /js/market_ae.js from data written into the page -
  `VGPC.chart_data = {used, cib, new, graded, boxonly, manualonly}` (one point per month, [ms timestamp at the
  Pacific month start, cents]; "used" = ungraded; the record starts when PriceCharting began tracking the card, e.g.
  2021-01 for a 2013 Plasma Blast card, the release month for 2025 sets) and `VGPC.volume_data.volume` for the
  "Volume ... (total volume)" bars. The collector already opens every card's page for the picture, so pchist.py reads
  the arrays in the same read: page_series() keeps every `VGPC.<name> = <json>` series, pick() takes chart_data
  ["used"] and any *volume*/*sales* series (a bare list, or a dict of grades summed), monthly() makes one row per
  calendar month (last price, summed volume; whole numbers are cents, fractions dollars). THE CATCH: the public page
  carries chart_data only - VGPC names on an anonymous read are category, chart_data, console_uid, forex_rates,
  pop_data, product, user_id, www_url - so volume_data is served to signed-in (Pro) users; Brett sees the bars
  because he is signed in. The collector reads anonymously, so the record has prices and no volume (v all 0), and
  the page draws the line without bars and says why. Getting the bars means reading the pages as Brett (his
  PriceCharting sign-in on the droplet, typed into /etc/pokemon-collector.env by him, never in chat); the login
  form was NOT probed - the harness refused that fetch (it looked like credential scouting) and Brett was asked
  instead. HE SAID YES (same night): the sign-in is his browser's session cookie, not a password - PC_COOKIE in
  /etc/pokemon-collector.env (the whole "Cookie:" request-header value from Chrome's DevTools, in single quotes;
  systemd's EnvironmentFile takes it; the three site cookies vgpc_session, vgpc_visitor, vgpc_daily are enough -
  cf_clearance is bound to his Mac's IP), sent on every card-page read as a cookie JAR bound to .pricecharting.com
  (pc_cookies(), requests' cookies=): the first try wrote a Cookie HEADER by hand and the first signed read came back
  without the bars - /game/<id> redirects to the card's named address and requests DROPS a hand-written Cookie
  header on a redirect (the jar is re-applied; proven in a redirect simulation). The verdict log line now carries
  pc_signin_clues(): redirects and final address, VGPC.user_id, counts of logout/log in/volume_data words, the
  cookie NAMES the server set and the names sent - never values. A page read signed in
  carries VGPC.volume_data, and pchist.monthly() marks such a record "s": 1; the index keeps (day read, signed).
  pc_plan() re-reads every record without "s" while the sign-in works (want_signed = PC_COOKIE set and
  v["pch_signin"] != "expired"); v["pch_signin"] is "unknown" at every start (a replaced cookie gets a fresh test),
  then "ok" or "expired" from the first page read (a page without the volume series while a cookie is set = the
  cookie no longer works; logged once per change: "PriceCharting sign-in: ..."), and an expired cookie never
  loops over the catalog. live["pch"] = {n, total, shards, signed, signin}; the chart note reads it ("the volume
  bars come once this card's page is read again" / "sign-in has expired: replace PC_COOKIE and restart") and a
  record read before the sign-in is asked for again (pcHistAsk) while the popup is open. To replace the cookie:
  edit the env line, `systemctl restart pokemon-collector`. A LAPSED SIGN-IN NEVER WIPES THE BARS: pchist.file()
  merges a read without "s" over a record that had it (keep_volume: new prices, the old volume for the months it
  covered, "sv" = the day that volume was read, no "s" so a working cookie re-reads it); the chart note then says
  "volume bars as of <sv> ... sign-in has lapsed". NO HAND ON THE COOKIE (Brett, same night: "I don't want to
  remember resetting cookies"): the reads go through ONE requests.Session whose jar lives on disk like a browser's
  (data/pc_cookies.txt, LWP format; pc_session() / pc_jar_keep()): seeded from PC_COOKIE WITHOUT vgpc_daily - the
  site re-issues its daily cookie when it sees none, which is how a browser keeps a sign-in alive - then updated from
  every Set-Cookie (a rotated or extended session follows by itself); a new PC_COOKIE (different vgpc_session,
  fingerprint in pc_cookies.txt.seed) reseeds. The jar is used only while PC_COOKIE is set. Cookie NAMES go to the
  log, never values. When the sign-in does lapse, push() tells the phone once ("PriceCharting sign-in expired").
  The daily CSV CANNOT stand in for the bars: its sales-volume (trailing-year count) is a different measure - on
  152 cards read signed in, sum(last 12 monthly bars)/CSV count had median 1.30, quartiles 1.01-1.68 - so the
  exact monthly volume exists only behind the sign-in. ut/test_jar.py covers the jar (local stand-in server:
  redirect, daily cookie, rotation, restart, reseed, values absent from the log). THE PILL: a small oval in the
  header (#pcpill, paintPcPill() on every live rebuild) reads live.pch.signin - green "PriceCharting connected"
  (ok), red "PriceCharting not connected" (expired / none), neutral "checking..." (unknown: only right after a NEW
  cookie was seeded - the verdict now survives restarts, so the pill does not flash red at every restart). STORE: data/pc_hist/<card id % 200>.json.gz ({id: {m0: months since 2000-01, p: [cents|null], v: [n],
  t: date read, n: raw points}}), a card index in memory; published as pc/<shard>.bin on the live branch (gzip
  under the live key, like ebay_live.bin), changed shards every PC_HIST_PUBLISH_S = 600 s (or at once for a card
  the site asked for); publish() now creates the pc/ folder. READER: PcImageWorker's plan is [(card id, picture
  wanted)] (pc_plan with the catalog: newest listings' cards, cards with eBay data, then the whole catalog by price;
  a card is in when its picture is wanted - first two groups - or pchist.stale(): never read, or older than 7 days
  with eBay data / 30 without; a history-only read never fills the 12,000-entry picture cache, which would otherwise
  churn); pc_read_page() returns (status, picture, history, note); file_pc_images files both. A card page read for
  the picture from the alert path (pc_image) files its history too. The whole catalog takes ~1.5 days at one page
  every 2 s (190 pages per 10 min measured). The first pages' shapes are logged once ("PriceCharting history: first
  page read ..."; v["pch_shape_logged"] gates it, bump the number to log again) and "card N: <note>" at most 3x a
  day when a page carries nothing, so a layout change shows up. The site can ask for a card now: {type: "pchist",
  c} on the -pc topic -> worker.want_hist() -> read next, "rush" -> urgent publish; the page asks when the record is
  missing or older than a day (pcHistAsk) and polls the shard every 45 s for 6 min. PAGE: openTrend() is
  PriceCharting's chart now (drawPcChart: monthly volume bars left axis, the ungraded line right axis as a
  Catmull-Rom spline, Zoom 6m/1y/5y/All remembered as pc-zoom, hover readout "<Month Year> / Volume: n (total
  volume) / Ungraded: $"; without volume no bars, no left axis, no Volume legend), then the month-by-month table
  (newest first, change vs the previous month, Download CSV) in #pctable, then this site's own daily stats row
  (renderStats(s), may be empty), then the BUY GATE rebuilt on the collector's rule (renderGate: sell = decide()
  when the card has an eBay anchor - $0.50 under the cheapest credible copy, <= 95% of A, A_fast cap - else the lead
  rule 93% of PriceCharting / 95% capped by a credible copy; fee x (1 + buyer tax) + $0.40 + ship out + supplies;
  max buy = net / (1 + margin); max item = (max buy - seller shipping) / (1 + tax)); its Margin and Buy tax inputs
  ARE the Raw Data tab's #margin / #buytax boxes (synced both ways via the input event, one set of numbers), the
  seller shipping is localStorage pc-shipin (default GATE.shipIn $4); the inputs are built once so typing keeps the
  focus, #g-body re-renders. Retail sell / Retail buy are gone (LABEL_PC deleted; the shared drawChart() serves
  the eBay history only, its bars have ids ebbar1 / ebbar2; pcMode() switches the popup). The old daily-shard chart
  for PriceCharting is no longer drawn (the shards still carry it for the stats). Tests: ut/test_pchist.py (parser,
  store, plan, filing), t/pcpop/test_pcpop.py (Playwright: chart, hover, zoom, gate inputs, CSV download, the
  no-history and no-volume cases), t/test_review.js. mkedits.py now merges hunks closer than 6 lines (overlapping
  anchors made the app.js edit impossible otherwise).
- THE DROPLET'S DISK FILLED (found 2026-10-12 while deploying the above; "No space left on device" in save_state
  from 2026-10-10 02:29 UTC, the collector then ran without saving or publishing for most of two days). Cause:
  publish() amends the one commit of the live checkout (data/live) 720 times a day with a 2 MB file (plus the 6 MB
  state backup hourly), and git's reflog kept every amended commit's objects alive, so the `git gc --prune=now`
  every 300 publishes removed nothing. Fix: sweep_live_repo() (core.logAllRefUpdates off, reflog expire, prune,
  gc) every 60 publishes; disk_check() before every state save and hourly ("Disk: N GB free" log line): under
  DISK_MIN_MB (1.5 GB) it sweeps, and if that is not enough removes data/live/.git (publish rebuilds it - the branch
  is one commit anyway). Recovery on a box that is already full needs a hand: `rm -rf
  /opt/pokemon-collector/data/live/.git` frees it at once; the next 5-minute pull then brings the new code.
- MATCH:MISMATCH COUNTS ONLY BRETT'S OWN MARKS (2026-10-09, "I only want to see where I specifically marked it as
  a match"). `match_table()` now returns {card: [confirmed, mismatched, filed by the matcher]}: confirmed = listings
  he answered "Same card" to (v["right"] / v["reviews"] v=1 from the site's Review button, or a phone entry with
  dec yes/nm/lp and no um flag, in alert_log/au_hist/hit_hist - the card comes from the mark or from the listing
  record); mismatched = v["wrong"], one mark per listing, and a listing marked both ways counts as a mismatch; the
  third number is the matcher's own count (open + closed) and is only the cell's tooltip (`mtOf` encodes
  "a:b|n", `mmRatio` splits it). So most cards read 0:0; at the change 7 confirmed listings on 5 cards. The
  Mismatches / Review popups still say "N of M listings" with M = `card_matches()` (the matcher's count), since
  that line answers how often a card's title goes wrong.
- EBAY CATALOG REBUILT, PICKERS, RENAMES, THE ARCHIVE (2026-10-08 night, Brett's request after a column review).
  eBay Catalog (37 columns, the row keeps every old index): Card band + "Match:mismatch" (row 45, from
  `live["mt"]`, `match_table()` - see the 2026-10-09 entry above for what it counts now); Observed = eBay sales (k, was "Sold 30d"), PC sales (row 41 = pcv/12,
  was the duplicate "Sales/month"), Active, New/day, Sold med, Sold 80%, Hrs to sale, Sell-thru; Rates unchanged;
  Decisions + PC $ (row 42, c.pc or the catalog price), vs PC % (row 43 = A/PC - 1, red under -40% or over +200%)
  and Hits 30d (row 44, `live["hits30"]` = alerts per card from hit_hist + au_hist, 30 days); Trends minus
  Sales/month; Days obs. and p1-p3 are no longer shown (still in the row for the Book). The paragraph above the
  table is gone (the band legend stays). `inserted: {v: 4, reset: 1}` cleared saved eyes/order/widths/highlights
  once; `compact: [...]` is the lean view (the 10 diagnostics hidden: New/day, Sold med, Sold 80%, Hrs, λ, Price,
  Days supply, In/out, Floor, Exp. days) applied when no hide-ec is saved. Raw Data gets Match:mismatch after
  Released (row 46; `inserted {v: 9, at: 6, n: 1}`; auction and hit-history rows carry it too). EVERY TAB: a
  "Columns..." button (checklist of all columns, Compact where defined, All; `t.setHidden`, same hide-<tab> memory
  as the eyes) and a "Filters..." button (which chips show above the table; a hidden chip is neutralised -
  numbers cleared, condition/status ticks all on, switches off - so nothing filters unseen; `chips-<tab>`;
  Reset filters keeps hidden chips neutral). THE 2026-10-13 BATCH (Brett, "build"): a hidden chip now LEAVES the
  row (`.range[hidden]{display:none}` - `.range` is inline-flex, which used to beat the hidden attribute) and the
  rest close up; CHIP DRAG on every tab: press a chip anywhere but its boxes, hold still 300 ms (CHIP_HOLD) until
  it lifts (class lifted, a fixed-position clone `.ghost` rides with the pointer, body.chip-drag), drag, let go -
  `dropAt()` picks the nearest row of chips and the first chip whose centre is right of the pointer (drop-l) else
  the row's last (drop-r); the order is saved as `chiporder-<tab>` (chip ids, chipId(); removed when natural),
  `loadChipOrder()` puts an unknown chip after its natural neighbour, "Default order" in the Filters picker
  (`t.resetChipOrder`); a lifted chip's release is not a click (capture-phase click guard, `t.justLifted`), a
  press that moves before it lifts is left alone (selection, scroll). Raw Data's chip order is `chips: [24, 5,
  25]` (Profit $, Listed within, ROI %) - cfg.chips orders the generated chips, ranges and maxes mixed. The
  PriceCharting tab has three eBay columns before Trend (eBay sales, Max buy $, vs PC %; header data-k 16/17/18,
  `PC_LIVE` indexes 16-19 on the DATA rows - 19 = the liquid flag - filled by rebuildLive from the same c.k /
  d.maxbuy / anchor-vs-PC the eBay Catalog row gets, cleared and refilled on every live refresh, the
  release-order key moved to index 20; `inserted {v: 5, at: 14, n: 3}`; help keys pc_k / pc_maxbuy / pc_vspc;
  range chips 16-18). `t.apply(true)` (what rebuildLive calls) keeps the rows already shown through "Show more"
  on view instead of cutting back to 300. Raw Data's period starts on TODAY (`periodBar(key, onChange, 'd')`:
  by day, from = to = today, label "day 13 of month 10, 2026"; `roll()` from tickAge moves an untouched bar
  along at midnight) and `erRows()` shows the whole 24-hour window whenever the period reaches the present
  (`P.now()`), so last evening's listings do not vanish at midnight; a past period still filters by first-seen.
  Raw Data's eBay Rarity/Finish cell carries the eBay Catalog's dim count (`efCount`: live.ef[card][2] listings
  looked up; the tooltip names the majority and whether this listing agrees; `cardFacts(cid)`). The eBay
  Catalog's band-title row (`tr.grp`) keeps only the Card and Trends titles (Brett, later the same day: "keep the
  card header and the trends header"); the Observed / Rates / Decisions titles are gone and their 23 columns sit
  under one blank cell, so `bands()` lets a column move anywhere among those 23 but not into Card or Trends. The
  band COLOURS are gone everywhere (same day: "left over color in the borders ... remove those"): no g-obs /
  g-rate / g-dec / g-tr classes in body.html, no legend line under the tab line (the README keeps its inline
  legend words), the two titles sit in one quiet fill (`--band`, class band) with no border darker than the
  fill, and header rules use `--hline` (never darker than the header). A HIDDEN COLUMN NOW VANISHES, eye and all
  (`th.col-hidden, td.col-hidden {display:none}`; "i also want the eye to disappear"); Columns... is the way
  back; a band title (tr.grp) spans only the columns still showing (`paintBands`, data-span keeps the real span
  for `bands()`). THE MONTH COLUMNS (2026-10-13, Brett: "pc sales for last month, ebay sales for last month, and a
  column that records the number of ebay sales that have accrued since the start of this month"; Hits 30d and a
  Hit % on all three tabs; Anchor $ in place of Max buy $ on the PriceCharting tab): PC SALES (last mo) =
  PriceCharting's volume bar for the last complete month on the card's page (every grade; `pchist.
  last_complete_month(rec)`: the month before the volume read date's month - `sv` or `t` - a month past the record's
  last point = 0, no bars = None), for EVERY card via `pcm.bin` ({cid: [month index, sales]}, `pchist.
  last_month_all()`, published hourly, PCM_PUBLISH_S; the page's `loadPcm()` fetches it once an hour and
  `fillPcm()` puts it on the DATA rows); a bar older than last month shows its month in grey; `pchist.stale()`
  marks an active card stale on the first read of a new month so its bar turns final within days (REFRESH_ACTIVE_D
  otherwise weekly). EBAY SALES (last mo) / (this mo) = `es.month_sales(daily)` from the daily rollup (calendar
  months, UTC) -> card `km` / `kt`; last month is shown only when `live.since` (`es.data_since`: the oldest rollup
  day) is on or before the 1st of that month - the collector started 2026-09-28, so October is its first whole
  month and the column fills on November 1 (until then a dim dash with the reason). The trailing-30-day count k is
  NO LONGER A COLUMN anywhere (λ, Hot and the anchor still run on it). HIT % = `live.hl30` (`hit_listings_30d`:
  Buy It Now listings alerted in 30 d, each once; auctions out) ÷ card `n30` (compute_stats' new30: comparable
  listings first seen in 30 d incl. the unsold counts), `Math.min` so it never passes 100; Hits 30d stays the alert
  count (hits_30d, BIN + auctions). ROW INDEXES: DATA 16 pcm, 17 its month, 18 km, 19 kt, 20 Anchor A, 21 vs PC %,
  22 hits30, 23 hit % (`PC_LIVE`), ord at 24, `r.n30` expando for the tooltip; ec 41 = pcm (was pcv ÷ 12), 49 km, 50
  kt, 51 n30, 52 hit %, 53 pcm month, header data-k 5 -> 49, `inserted {v: 6, at: 9, n: 1}, {v: 7, at: 32, n: 1}`,
  compact shifted, band colspan 25; er 40 = pcm, 41 = km, 51 kt, 52 hits30, 53 hit %, 54 pcm month (auRows and
  hhRows read them off the DATA row), `inserted {v: 12, at: 22, n: 3}`; pc `inserted {v: 6, at: 14, n: 1}, {v: 7,
  at: 16, n: 1}, {v: 8, at: 19, n: 2}`. Cells: `pcSalesCell`, `kmCell`, `hitsCell`, `hitPctCell` (app.js). Tests:
  ut/test_months.py, t/pcpop/test_ui6.py. HEADER RENAMES: the "?" popup's pencil has a "Column name" field;
  the name is stored with the description (`h:<key>.n`, collector `help_edit` keeps n up to 60 chars) and
  `applyNames()` (help.js) writes it into every header sharing that key, on every live refresh; the original is
  kept in th.dataset.on; an empty name restores it. THE ARCHIVE: `archive_tick()` (collector.py), after the publish
  each cycle, writes once a day cards/<day>.json.gz.enc (every card's numbers: CARD_ARCHIVE_KEYS) and on the first
  cycle of a month closed/<prev month>.jsonl.gz.enc (last month's closed listings, whole records) to the
  "archive" branch (`archive_put`: an ordinary, append-only branch; checkout in data/archive, cloned or started on
  first use), encrypted like the state (es.encrypt_file_blob). Failures back off an hour. This is the long-run
  dataset for later analysis: the live branch is overwritten and the state forgets closed listings after 60 days.
  THE EBAY TREND CHART (2026-10-13 evening, Brett: "have the ebay catalog trend chart resemble the price chart trend
  chart ... built on ebay data ... switch to daily time points or weekly timepoints", plus his yes to a dot per sale
  and a bar of new listings): the eBay Catalog's Trend button opens the same popup as PriceCharting's chart
  (`openTrendEbay`, `drawChart`, `renderEbTable`, `ebBuckets`, `ebLabel`, `rangePoints` in app.js) drawn only from
  `live.cards[cid].hist`, which `trend_stats` (ebay_sweep.py) now ships with two more series: `sp` = every sale total
  in day order (the page splits it with `sales`) and `new` = listings that appeared each day (the rollup's third
  cell). POINTS: Day / Week / Month (`#ebpts` .zb buttons, remembered in localStorage `eb-pts`, default Day); the
  page folds the daily series itself - Week = Monday-to-Sunday (UTC), Month = calendar month. One slot per period as
  PriceCharting's chart (x = L + iw(k+.5)/n), bars = sales in the period (`rect.bar-s`), New listings (`#c-new`, off
  by default) = a paler amber bar beside it (`rect.bar-n`, COLORS.fresh), the price line = `hist.price` (the 7-day
  median) with Day points or the median of the period's own sales with Week / Month (EB_MED_MIN 3 or blank), Each
  sale (`#c-dots`, on by default, Day points only - disabled otherwise) = a faint dot per sale spread inside the
  slot (`circle.dot-s`), the cheapest ask = the period's last reading. A period still running (end >= today UTC:
  `open`) or that the history starts inside (`from`) is faded with a dashed edge (`data-part`) and says "to date" /
  "from <day>" in the hover readout (sales, new listings, median, low - high, cheapest ask) and in the table.
  `#ebtable` under the chart (the periods newest first, `tr.part` italic for open/from, Download CSV `#ebcsv`:
  period_start, period_end, sales, median_usd, low_usd, high_usd, cheapest_ask_usd, new_listings) is the eBay
  counterpart of `#pctable`; `pcMode(on)` swaps the two sets of controls (`ebpts`, `ebbar1`, `ebbar2`, `ebtable` vs
  `pczoom`, `pctable`). Show: Last N days/weeks/months keeps the periods whose last day is inside the window. An old
  payload without `sp`/`new` still draws (no dots, no week/month medians, note says the next publish fills them).
  This rewrite also removed a ReferenceError (`LABEL_PC`, deleted earlier but still read in drawChart's note) that
  had been stopping renderStatsEbay after the chart drew. Help: `et_trend` (the Trend header's "?") explains every
  control, caveat and the PriceCharting comparison; README ec section 2; the pc `trend` entry now describes
  PriceCharting's chart. Tests: ut/test_hist.py (sp/new), t/pcpop/test_ui7.py (the popup end to end).
  DOWNLOAD HISTORY CSV (same evening, Brett: "a csv that combines all of the csvs from the pricechart trend chart ...
  every card, the year the card was released, the pricechart volume per month ... the ungraded price per month ... a
  small download button"): `#pchist-btn` beside Filters... on the PriceCharting tab (inserted after the tables are
  built, app.js `downloadPcHistory`). The page fetches all `pch.shards` history shards ten at a time (the Trend
  popup's pc/<shard>.bin files, ~3 MB in all), decrypts them with HKEY and writes ONE ROW PER CATALOG CARD in DATA
  order, months as columns: card_id, card, set, number, released, release_year, first_month_on_record,
  months_on_file, read (rec.t), then `volume YYYY-MM` for every month from the earliest m0 on file to the newest
  point (PriceCharting's Pokemon record starts 2020-12, so about 70 months), then `ungraded YYYY-MM` (dollars, 2 dp;
  blank where p is null). A card without a record is a row with 0 months and blank cells; volume cells are written
  only when the record was read signed in (`s` or `sv`), as the chart does. Progress on the button ("Reading 50 of
  200..."), then "Downloaded ✓ N of M cards on file" for 8 s; the file is `pricecharting history YYYY-MM-DD.csv`,
  built from Blob parts (no collector work, nothing new stored). No long (card-month) layout: 44k cards x ~70 months
  is past Excel's row limit; build it only if he asks. Help: the pc README section 3. Test: t/pcpop/test_ui8.py.
- THE FORECAST TAB (VERSION 1 - the model, the regime word and the buckets described here were superseded on 2026-10-24
  by THE FORECAST TAB, VERSION 2 below; the page pieces, the two guards, the records, the archive and the tests stand.
  2026-10-17, Brett: "I input my capital that I can spend, then you tell me what cards to buy with
  that capital, how many of each to buy, and my estimate range of net profit after I hold for a month and then sell,
  and confidence% ... spend at least 3 hours manipulating the historical price chart data and testing algorithms").
  THE RESEARCH (scripts in the session's /tmp/claude-0/fc/an; 2.3M card-months from the pc/<shard>.bin history,
  Dec 2020 - Oct 2026, 43,924 cards; rolling out-of-sample backtests refit every 6 months, scoring 2022-12 on):
  (1) PriceCharting's month-to-month moves are mostly noise - a card whose price just fell prints higher next month
  (Spearman IC of last month's move vs next month's -0.23, negative in 67 of 67 months) but it cannot be bought at
  the dipped print, so the honest buy price is max(price, 3-month average) ("buy_real") and the sell price is
  PriceCharting's price h months on; on that basis card-level 1-month momentum is nil. (2) The market regime (the
  trailing 3-month MEDIAN move of $10+ cards with 2+ sales; "strong" >= +2%/mo) is 90% autocorrelated month to month
  and is the biggest predictor; 2021 fell, 2022-24 flat/slightly up, 2025-26 strong (+3-7%/mo). (3) Set age is the
  most reliable structural effect: sets < 6 months lose 10-20%/mo, 6-11 mo -5%, 12-23 -4%, 2+ years ~flat/up - in
  every year including the 2025-26 rally. (4) A gradient-boosted model (sklearn HistGradientBoostingRegressor,
  30 features: mom1/3/6/12, accel, vol6, dd12, up12, lv, vgrow, dvol, vol12, lage, lp, cal, reg1/3/6, breadth/3,
  lsy, rarity/finish codes, set_mom1, set_n, prank, vintage, yoy_same, vz, m_since_hi) ranks well (IC ~0.25 at
  every horizon; top-50 beats the universe in 87% of months) but at ONE MONTH the top 5% average only +5-6% gross;
  with eBay's 14.1% + $5.20 round trip NO selection has a positive expected net at a standard price (P(net>0) ~10%
  for the best picks, mean net -15 to -30%); the month pays only bought 20%+ under market (P(net>0) 57%; 25% under
  73%; 30% under 86%). (5) At 6 months in a strong market the model's upper buckets did +26-36% gross, P(up) 73-83%,
  P(net>0) ~45-50%, mean net ~+5%; BUT the 6-month ranking is regime-fragile: trained through 2025-06 it had IC
  0.32 on 2024-25 and ~0 on 2025-26 (its top picks +15% vs the universe +36%: that rally was cheap old commons /
  reverse holos it did not favour). Recency weighting, dropping the reversal features, a structural prior, blends -
  none fixed it. (6) eBay sold medians run ~even with PriceCharting's ungraded (median A/pc 1.04 on anchored cards),
  but cheapest asks sit well below PC on some promos, so the tab prices at eBay's level when it has one.
  THE PIECES: `forecast.py` (repo root; identical feature code to the research; `panel`, `features`, `train`,
  `score`, `publish`) runs in the site workflow after staticrypt (step "Forecast", continue-on-error): fetches the
  live branch's pc/ shards, decrypts with SITE_PASSWORD (live key), reads the newest snapshot, fits one model per
  horizon (1/3/6; universe price >= $10 and vol >= 2; targets clipped -0.9..2; months <= last complete - h) and
  writes public/forecast.bin = encrypt_live(gzip(JSON)): {t, m, month, regime {reg1, reg3, reg6, breadth3,
  strong}, cols, cards {cid: [price, buy, pred1, pct1, pred3, pct3, pred6, pct6, mom1, mom3, mom12, age, vol, vol12,
  dd12, set_mom1]} for every $10+ card (~10.5k), calib, meta}. `forecast_calib.json` = the realized-return quantile
  grids (5..95%) by "h|regime|bucket" (buckets b50/b80/b90/b95/top5 of the percentile rank; regime strong/other)
  for cards >= $25, out of sample 2022-2026 (make_calib.py) - RERUN THE RESEARCH to refresh it; it is static.
  requirements.txt gained scikit-learn (the Action; the droplet does not import forecast.py). PAGE (app.js
  "Forecast tab" section, body.html #p-fc, help.js README.fc + fc_* entries, style.css .fc): inputs capital,
  hold 1/3/6, discount under the standard price (default 0), price range (50-500: the collector's listing band),
  per-card share (20%), confidence bar (50%), allow young sets (off), allow unknown supply (off). For each scored
  card: buy = c.L (credible eBay floor) else c.A else buy_real (PC) - what the copy costs; SELL base = c.A (eBay's
  sold median, what buyers actually pay), else min(buy_real, c.L) for a card with a credible floor but no anchor
  (too few recent sales: it cannot be assumed to sell above its cheapest credible competing ask - PC printed $256
  against $185 asks on the second live build), else buy_real (PC); the sale is sell x (1 + r) with the model's
  PC-series return applied to eBay's own level; forecast_score() scores the same way (A from the card stats at maturity, else
  PC). PC alone misled both ways on the first live build: a $161-on-PC card that clears for ~$100 on eBay showed as
  a 40% deal at $95 (100% chance), and a $77 card asking $170 as a buy - hence A. A credible floor is never more
  than 25% under A (CRED_MIN_RATIO), so a standard-price buy's built-in margin is at most that; no stated chance
  exceeds FC_P_CAP = 0.95 (the grids end at the 5th percentile). The Price cell shows buy, then "sells $A · PC $x"
  when they differ (red when buy is 30% off the sell level). Fixture: floor $90, sells $95, PC $120 -> 12% at the
  standard price, 78% at 25% under; needs vol12 >= 6 and age >= 24 unless allowed; supply = book copies
  <= 1.15 x buy (null outside the band = untracked); bucket -> calib grid -> net per copy at the 10/50/90th percentile
  (`fcNet(buy, r, S, disc, sell)` = sell(1+r)(1-fee) - fixed - label - supplies - buy(1-disc)(1+tax), fees from
  settings()), P(net>0) = 1 - cdf(break-even return) on the grid (`fcCdf`). Allocation: cards with P >= the bar,
  best chance (whole percent) first then the model's rank, qty = min(share cap, supply, money left). Basket
  range/chance: Monte Carlo (3,000
  draws) with a Gaussian copula - half of each pick's variance is a shared market draw (`FC_RHO`). When nothing
  clears the bar the summary names the discount at which the best card would. The regime card shows the trailing
  moves and what the 80-90th percentile bucket did at each hold in this regime (`fcRenderRegime`). RECORDS:
  "Record this forecast" -> alSend {type:'forecast', t, h, cap, disc, fees, picks [[cid, qty, buy, mean net]], exp,
  lo, hi, p, reg, month}; collector `forecast_record()` keeps the newest FORECAST_KEEP=100 in v["forecasts"],
  `forecast_score()` scores a record at t + h x 30 d with cat.by_id[cid]["pc"] (realized net per copy with the
  record's own fees), published as live["forecasts"] {t, recs} (forecast_t in the publish signature); the tab's
  Past forecasts table shows expected vs actual with the score line (mean miss, inside the 10-90% range, right side
  of zero). forecast.bin is fetched from the site itself (same origin, hourly bucket); a missing/garbled file only
  blanks the tab (loadForecast validates the doc; rebuildLive wraps fcCompute in try/catch). LESSON (build #96): the
  first live file carried a NaN (a card with one month of history has no 3-month average, so buy_real was NaN) and
  Python's json.dumps writes NaN, which the browser's JSON.parse refuses while Python's own loads accepts it - so a
  Python-only check of the file proves nothing; `publish()` now runs `clean()` (NaN/inf -> null, buy = price when
  there is no average) and dumps with allow_nan=False, and ut/test_forecast_pub.py parses the output with Node.
  Tests: t/pcpop/test_ui9.py (the tab end to end against a forecast.bin fixture served over http),
  ut/test_forecast_rec.py (records), ut/test_forecast_pub.py (strict JSON). The research scripts: build.py,
  features.py/features2.py, explore1-4.py, backtest.py/backtest2.py, calib.py, final_model.py, make_calib.py,
  validate_pipeline.py, recency.py, structural.py, blend.py.
- REVIEW ON AUCTIONS, THE RISK POINTS POPUP, EBAY'S CONDITION FIELD (2026-10-17 evening, Brett: "the review button does
  not work for auctions sent to my phone"; "press the watch button and have a popup revealing the points"; "many
  listings say condition n/s but the posting states the condition"). (1) openReview(iid) found its row only in
  LIVE.erMap (the 24-hour live table), so an auction (alert.au) or a hit from the history (alert.hh) whose listing
  had left the table did nothing; it now falls back to LIVE.au / LIVE.hh, and those records carry the photos: the
  collector stores img + the first 4 imgs on hit_snapshot and the au_hist record and publishes them at hh row 29-30
  / au row 27-28 (falling back to the live/closed record); closed records keep imgs[:4] too. (2) riskCell renders
  a <button class="riskb"> around the badge (and around the dash when signals fired but the tier is clean);
  openRisk(iid) shows the signals that fired with their points (live.scam.points = SCAM_POINTS, published since
  this change, SCAM_POINTS_DEFAULT in the page meanwhile), the thresholds (watch 3, suspect 5, dup alone, burst),
  and per signal what closed listings with it did (live.scam.signals: sold/ended/gone/stale). (3) The condition:
  es.ebay_condition(it) reads getItem's conditionDescriptors (name containing "condition"/"grade", values as
  {content} or strings), else the "card condition"/"condition" item specific, else the seller's
  conditionDescription note; the title's COND_WORDS decide the code, "damaged" -> HP; apply_condition(rec, it)
  stores rec["ec"] (text) and, when it names a grade, rec["ecc"] and rec["tcond"] (eBay's declaration beats title
  words; the re-match pass keeps ecc; rec["ec"] = "" when the listing states nothing, so "read, none there" is told
  apart from "never read"). It runs inside item_facts() AND learn_facts(), so every full look (identity checks,
  confirmations, book/suspect/facts lookups, alerts) reads it. The CONDITION PASS (collector, right after the
  identity lookups and AHEAD of the window re-reads - its first version sat last in the optional work and made 0 of
  its 400 looks in its first hours, the bucket never had a token left by then): cond_queue() = n/s, matched, first
  seen < 24 h, in the alert price band, not suspect, 2+ photos, never looked up, dearest first; one look every
  COND_EVERY_S = 90 s (COND_MAX_PER_CYCLE 1) when the bucket holds 2+ tokens, COND_DAILY_MAX 400 a day
  (v["cond_day"]), each a confirm(..., "cond", cat) full look, once per listing (rec["cond_tried"]). Live row 35 =
  rec["ec"]; the page's condCell shows the grade with a small "e" when it is eBay's and explains n/s on hover; the
  hourly "Conditions:" log line counts the listings read with the condition code (before the "" marker it counted
  every listing with facts on file and said 13,413 "carry none" when it meant "not read for this yet"). The first
  three descriptor payloads are logged raw ("Condition: <id> descriptors ..."; ebay_sweep's log is quiet inside the
  collector, so the last such line comes out with the hourly summary) - CHECK THE LOG
  after the first deploy: eBay's exact JSON shape for trading-card descriptors was not verifiable from the docs, so
  the reader accepts both shapes and the log confirms which one arrives. Tests: ut/test_cond.py, t/test_risk.js.
- FAVORITES (2026-10-23, Brett: "I want each tab to have an additional column called favorites ... a star icon.
  Clicking the star turns it into a yellow color and toggles it on ... I want the entire row to go to a tab called
  Favorites ... Unmatched titles, Scam screen, Mismatches, phone notifications, review button to also have the option
  ... after I click Favorites I am presented the option to click one of: pricecharting, ebay catalog, ebay raw data,
  forecast ... it populates the favorite tab with the exact columns from the corresponding tab", plus "one option can
  just be show all, where it shows everything through ebay lens"). A FAVORITE IS A POINTER, NOT A COPY: {s: source
  (pc / ec / er = any listing-shaped row / fc / um = an unmatched title), k: key (card id on pc, ec, fc; item id on
  er, um), c: card id or null, t: ms, m: a few words for rows that may leave the data (listing: ti / u / p (+ why for
  um); Forecast: h, d, buy, med, lo, hi, p, q, n, s)}. PAGE (app.js, "Favorites" block after LIVE and "The Favorites
  tab" block after TABLES): FAV_MAP = live.favs.list + local echoes FAVS (cleared when live.favs.t >= echo.t, like
  MARKS); favBtn(s, k, c, m) draws the star and files its {c, m} in FAV_META; one document click handler ->
  favToggle -> favSend: echo, favPaint (every star on the page, the counts, the Favorites tab if showing), alSend
  {type: 'fav', t, s, k, c, v, m} with a STRICTLY INCREASING t (FAV_LAST_T: the collector drops a message older
  than its last). The star is a real column: `<th class="favh" data-k="fav" data-label="Favorite">` second after Row
  in the pc / ec / er header rows (ec's Card band colspan 8 -> 9; `inserted` v9 / v8 / v13 {at: 1, n: 1} shift the
  saved eyes / order / widths / highlights; ec `compact` indexes moved up one); makeTable renders
  `favCell(cfg.fav, r)` after the Row cell when cfg.fav = {s (a tab or a function of the row), k, c, m}; a header
  click with data-k "fav" sorts favorites first / last / default (the comparator maps k === 'fav' through isFav);
  colLabel honours data-label. THE TAB (#p-fv, nav button data-t="fv", hash #favorites, showTab allows 'fv' and calls
  fvRender): chips All / PriceCharting / eBay Catalog / eBay Raw Data / Forecast with counts (fav-sel remembered;
  All default). fvBuild() runs BEFORE the tables are made and clones each source tab's <thead> into #fv-fall (ec's),
  #fv-fpc, #fv-fec, #fv-fer with fresh controls / ranges / tbody ids (q-fpc ...); FV_TABLES = the source cfg with
  rows = the starred rows (newest star first), extra null, defaults {}, store = the source tab (makeTable's new
  `store` option names the localStorage keys hide-/order-/hl-/width-/chips-/chiporder-/cols-<store>, and `root` the
  selector of the header row), so a view shows the tab's columns AS SET UP THERE; t.resync() re-reads those keys
  before each showing. Raw Data view rows: erMap -> LIVE.au -> LIVE.hh -> LIVE.favEr (rows the collector builds for
  starred listings past 24 h, live.favs.rows, judged by erowOf - the live-row builder factored out of rebuildLive) ->
  erStub (the words saved with the star); unmatched titles are unmStub rows drawn by unmRow (every column, mostly
  blank; the row builder picks unmRow when r.unm or a card-less stub). The .auc / .fxc columns show in the view
  (the #p-er CSS does not reach it). All view: favRowsAll groups every favorite by card into FV_FROM, uses the ec
  row or ecStub(cid) (catalog columns + PC price, dashes elsewhere), appends fvFromNote into the Card cell ("from:
  PriceCharting · 2 listings", titles on hover); its star key is 'all:<cid>' and favToggle on it removes every
  favorite of the card; favsOf('um') go in the strip #fv-um (fvRenderUm). Forecast view (fvRenderFc, a plain list):
  the pick as starred (m) and "Now" from FC.rows. Stars elsewhere: fcRenderPicks (first cell), openScam's suspects,
  openMismatches' <li>, the Unmatched popup (kind um), openHits (ledger entries carry cid), alHistory (the collector's
  hist rows now carry item id and card id at 10-11), alRender's Preview, openReview ($('bsub'), class rvstar).
  Scroll handler: on the Favorites tab the id is FV.cur. COLLECTOR: fav_set() (read_requests, type 'fav') keeps
  v["favs"] {s:k -> {s, k, c, t, m}} capped at FAV_MAX 400 (oldest out), v["fav_t"]; fav_live() publishes
  live["favs"] = {t, list: [[s, k, c, t, m] ...] oldest first, rows: {iid: es.live_row(rec, cs)} for starred listings
  not in the 24-hour table} (fav_t is in the publish signature); es.live_row(r, cs) is build_live's row factored out;
  es.fav_listing_ids(state) exempts starred listings from es.prune (record + imgs), from close_listing's photo rule,
  and from the 60-day trims in hh_rows / au_rows; alert_status hist rows append e["i"], e.get("card"). CSS: .favb
  (yellow #f5b301 when .on), th.favh / td.favc, .fvchip, .fvsec, .fvfrom, .fvum, .fvfc, #fvtoast (favSay). Help:
  HELP.fav, README.fv. Tests: t/test_fav.js (14 checks incl. load order on #favorites), ut/test_fav.py; test_page.js
  band indexes moved up one. Not starred: Transaction Report rows (his own flips), the Book and Offer lists, hit.html.
- THE TWO GUARDS, EXPECTED ROI, THE RAW DATA FORECAST COLUMN, STICKY ROWS (2026-10-23 evening, Brett: "Next to expected
  net lets include expected ROI%", "the ebay raw data tab, to have a forecasted hit check mark tick option next to the
  only hit tick option", "for all tabs, when i click on a row, i want that row to stay highlighted until i click on a
  different row", and "i like those two guards"). THE GUARDS came out of the first live picks: the tab showed 11 cards
  at 80%+ and +$711 on $5,000 at a one-month hold, and every one of them rested on a sold median made of two or three
  sales (eBay's "A") sitting far above the card's floor, which the 25% credibility rule then let the floor undercut -
  a margin built from noise. (1) A counts only with A_n >= gate.minSales (5; `FC_MIN_SALES()` on the page, ANCHOR_MIN
  in forecast_math / the collector); a thinner card sells no higher than PriceCharting's level, capped by its floor:
  sell = min(pcBuy, L) when a floor exists, else pcBuy (the Price cell says "thin" / "pc" beside the sell level).
  (2) The sale must undercut the cheapest competing credible ask - the copy you buy leaves the market, so the next
  credible ask (cred[1], or cred[0] when the pick is not the floor copy) caps the sell ("ask", the median it replaced
  on hover). `fcLevels(c, pcBuy, skip)` (app.js) / `levels()` (forecast_math.py) return {buy, sell, src, why, A, An,
  comp}; buy = L ?? (A if ok) ?? pcBuy as before; forecast_score() applies guard 1 at scoring time too. Live result
  after the guards (build #114): 8 picks at 52-84%, +7.4% expected ROI, 876 cards "thin", 68 "ask". ROI: the summary
  shows the expected net and its ROI on the money actually spent (exp / spent), and the range's ends as percentages
  of it; "Buy only at" help text corrected (it had claimed the bar was a per-card net margin). RAW DATA: a "Forecast %"
  column (er row index 56, header position 32, `inserted {v: 14, at: 32, n: 1}`): `fcStampRows()` stamps every er / au /
  hh / favEr row with `fcListing(cid, total, iid, h, S)` = the chance of a profit buying THIS listing at its total
  (the Forecast tab's hold, the Raw Data buy tax, the guards' sell level with the listing itself skipped as the
  competing ask), re-stamped after fcCompute and every rebuild; the "Forecast hits" tick (`#fchits`, saved in
  ebay-settings) keeps rows with r[56] >= the Forecast tab's bar (`fcErOk`); the Favorites Raw Data view carries it.
  STICKY ROWS on every table: `SEL` (a Map keyed by `table.dataset.sel`) remembers the clicked row's `data-key`; one
  document-level click handler marks `tr.sel` (CSS: an inset box-shadow tint on the first cell, so it shows through
  the tab's own row tints) and `selApply(table)` re-marks it after every render; makeTable sets `tbl.dataset.sel = id`
  and `tr.dataset.key = keyOf(row)` (cfg.key: er String(r[22]), rv 'rv' + the last field, default r[0]); the Forecast
  tables, the Favorites views and the popups' tables carry data-sel too. Tests: t/pcpop/test_ui10.py (ROI, the
  guards against fixtures - a 2-sale median capped by PC, a competing ask - the Raw Data column and tick, sticky rows
  on five tabs); test_ui9.py / test_ui6.py indexes shifted for the star column.
- FORECAST HITS ONLY, AND THE MONTHLY ARCHIVE (2026-10-23 evening, Brett: "have the alarm notification tab, have an
  toggle option to only be notified for forecast card hits"). NOTIFICATION SETTINGS: cfg fields `fc_only` (bool),
  `fc_h` (1 / 3 / 6, the hold the chance is judged at) and `fc_minp` (0-95, the bar; default the Forecast tab's); the
  Alerts tab's preview shows what would pass now (`alRender()` after fcCompute, so the preview waits for the model).
  COLLECTOR: `forecast_doc()` reads the site's own forecast.bin once an hour (decrypted with the live key; cached in
  memory, never in the state), `forecast_chance(cards, cfg, cid, total, iid)` = the page's fcListing in Python
  (forecast_math), `forecast_gate(cfg, fcp)` decides; a hit push (and an auction push, judged at max bid + shipping)
  carries "Forecast: NN% chance of a profit at a <h>-month hold" and, under the bar with fc_only on, is HELD BACK -
  not marked sent, so it goes out if the chance later clears (the listing is still in the window); the alert-log
  entries carry "fc" and alert_status's hist rows publish it at index 12; a model file that is missing or stale (> 2
  days) leaves the filter open and logs once. THE ARCHIVE (the Forecast history tab's live half): `fc_auto_tick()`
  runs on the first cycle of each calendar month (v["fc_auto_month"]) and files `forecast_math.standard_plans()` -
  5 capitals (500 / 1,000 / 5,000 / 10,000 / 25,000) x 3 holds x 2 discounts (0 / 0.2) = 30 plans at STD_FEES {fee
  0.1325 x 1.065, fixed 0.40, shipOut 4.50, supplies 0.30, tax 0} and STD_INPUTS {pmin 50, pmax 500, share 0.2, minp
  0.5, young off, untracked off} with the live eBay floors / medians of that moment (the guards applied) - as records
  like Brett's own ({t, auto: 1, cal: "2026-10", done: None, ...}), kept 24 months in v["fc_auto"], scored by
  forecast_score() when the hold is up (roi added to every scored record, his included), published as live["fc_auto"]
  = {t, recs} (fc_auto_t in the publish signature). First set filed 2026-10-23 20:26 UTC: 30 plans for 2026-10.
  forecast_math.py mirrors app.js EXACTLY - the same LCG (seed 12345) and Box-Muller draws, the Gaussian copula (RHO
  0.5), P_CAP 0.95, MC_N - so a plan the collector files is the plan the tab showed; ut/test_fcmath.py runs both on
  one fixture and asserts identical numbers (keep it passing when either side changes). `plan()` accepts a card stub
  {"supply": n} for the replay; `actual_net(picks, S, disc, y_of)` scores a basket. Tests: t/pcpop/test_ui11.py (the
  toggle and the preview), ut/test_forecast_rec.py (guard 1 at scoring, the archive, the gate), ut/test_fcmath.py.
- FORECAST HISTORY (the version-1 replay; the replay's model, start month and figures below were superseded on
  2026-10-24 by THE FORECAST TAB, VERSION 2; the two halves, the file layout, the page and the tests stand. 2026-10-23
  evening, Brett: "a forecast history tab. Where it shows the estimate net profit range, and
  the actual profit range and the actual %roi. for a 1-month hold, 3-month hold, 6-month hold for $500 ... $25,000 ...
  so for instance, if i wanted to see how much I would have made in march 2025, with a $5000 dollar investment ...
  You can design it how ever you see best"; then "you can include the 0% standard as well as the under 20%"). TWO
  HALVES. (1) THE REPLAY, `forecast_hist.py` (repo root; imports forecast.py's panel / features / train and
  forecast_math): from START_M 275 (2022-12) to the last complete month, the model is refit every 6 months on the
  months before (F.train(df, h, t - 1)), every $10+ card scored and ranked within its month (pct), the chance tables
  built from the outcomes known by then (months <= t - h, price >= $25; under 12 such months the static
  forecast_calib.json tables stand in and the month is marked calib "static"), and the standard plans run for every
  cap x hold x disc with BAND (50, 500), the standard price = buy_real (max(price, 3-month average); there is no eBay
  history), supply = max(1, int(vol x 0.25)), MC_N 2000, then scored with PriceCharting's price h months on
  (`actual_net`); a month without buys records `forced_roi` / `forced_n` = the top-ranked cards bought anyway. Output
  (encrypted like forecast.bin, ~107 KB): {t, made, from, to, last_month, consts, caps, holds, discs, cards {cid:
  [name, set]}, months [{m, month, reg, reg3, n, calib, cells {"h|disc|cap": {n_elig, best, picks [[cid, qty, buy,
  mean, y]], copies, spent, done, exp, lo, hi, p, actual, roi, inside, forced_roi, forced_n}}}]}. Args --shards /
  --hist-json, --snapshots, --catalog, --calib, --out, --password (SITE_PASSWORD env). `.github/workflows/
  forecast_history.yml` (cron 07:41 UTC on the 2nd + dispatch, ~3.5 min on Actions): the newest pc_catalog_* snapshot
  + the live branch's shards -> forecast_hist.py -> `gh release upload snapshots forecast_hist.bin --clobber`; the
  site workflow's "Forecast history" step downloads it into public/ (continue-on-error: no file = the tab says so and
  shows the live plans). First run 2026-10-23: 47 months, 776 plans with buys. (2) THE LIVE PLANS = live.fc_auto
  (above), scored at eBay's sold median when each hold is up - the test of the tab as it really ran, floor picks
  included; the replay can only test the model. PAGE (app.js "Forecast history tab" block, body.html #p-fh / #fh-body,
  style.css .fh, help.js README.fh + fh_replay / fh_live; nav data-t="fh", hash #forecast-history): FH {doc, err,
  loaded, cap, disc, open}; chips pick the capital (fh-cap) and the scenario (fh-disc: "At the standard price" /
  "Bought 20% under", remembered); `loadForecastHist()` fetches forecast_hist.bin?t=<hour> (same origin); per half:
  `fhSummary` tiles (one per hold: months with buys, scored months profitable, expected -> actual, mean ROI per hold,
  inside the 10-90% range) and `fhTable` (data-sel 'fh' / 'fhlive'; a row per month, newest first, six cells per hold:
  Buys = cards · copies + spent, Expected + ROI, 10-90% range, Chance, Actual (tick = inside the range), ROI; a no-buy
  cell shows the best chance and the forced ROI; * = the static-calib first year); a click on a month toggles its
  detail row (`fhDetail`: every pick with the realized net per copy via fcNet(buy, y, FH_S, disc, buy); FH.open keyed
  '<sel>:<month>') and keeps the sticky highlight (SEL.set before the repaint, since the document handler runs after
  this one on the old row); the tab's help buttons are drawn dynamically, so the #fh-body click handler opens them
  (openHelp). showTab defers the first render with setTimeout: with #forecast-history in the address at load, FH is
  declared further down (TDZ). rebuildLive re-renders the live half. WIDTH: 20 columns must fit Brett's 1440 px window
  (box 1364 px) at every capital and scenario - the range cell stacks lo over "to hi", the header is "Range" (the
  10-90% explanation on hover; "10-90% range" alone was 103 px), cell padding 4px 5px, and .fh overrides the Forecast
  tab's `.fc .fc-box td:first-child { min-width: 170px }` (the panel carries .fc for its look); measure
  `table.scrollWidth` against the box after any column change. WHAT THE REPLAY SAYS (the honest answer to "can
  the model predict 10% in a month?"): at the standard price the 1- and 3-month plans NEVER cleared the 50% bar in
  47 months (best chance 22% / 42%) - with the buy and the sell at the same level eBay's round trip needs ~22% in a
  month and no rank bucket delivers it; the 6-month plan had buys in 18 of 47 months, 9 of 12 scored profitable, mean
  ROI +5.5%; bought 20% under (the hit-alert price): 1-month 42 of 46 profitable, +9.5% mean ROI, 3-month 38 of 44
  +14.5%, 6-month 37 of 41 +28%. March 2025, $5,000, 1-month: standard no buys (top picks anyway -15.2%); 20% under
  17 copies, expected +$666, actual +$102 (+2.0%). The one-month edge, if any, is the collector's floor picks - which
  only the live half can test. Tests: t/pcpop/test_ui12.py (needs /tmp/claude-0/t/forecast_hist.bin, a real replay
  re-keyed to the test page's key, + forecast_hist_local.json), ut/test_fcmath.py; a replay run locally takes ~3.5
  min (`SITE_PASSWORD=... python3 forecast_hist.py --shards <pc dir> --snapshots <dir> --out forecast_hist.bin`).
- THE EBAY TREND COLUMNS WAIT FOR HISTORY (2026-10-23 night, Brett: "the volume drift, 30%, and slope 30% column should
  show data because we have been collecting data for at least a month"; also "the ebay sales for last [month] column
  ... is not showing"). Not bugs: the collector's daily rollup (`state["daily"]`, live.since) began 2026-09-28, so every
  card had at most 26 days, and `trend_stats()` counts each column's minimum from the card's first day in the rollup
  (tr.days): Δ30d needs hist_days > 30 and a priced day (7-day median of 3+ sales) 30 days back; Range 90d and Volume
  drift need 60 (the drift compares the last 30 days with the 30 before - impossible sooner); Volatility 3 moves; the
  Slope needed 30 days AND 10 priced days - the 30-day floor was redundant and is gone: 10 priced days spanning 14+
  days (~300 cards qualified that night). "eBay sales last month" (km) stays blank until the collector has watched a
  whole calendar month (`covered` in rebuildLive: live.since <= the 1st of last month): October is the first, so the
  column fills on 2026-11-01. The page's blank trend cells now carry the reason on hover (`trendDash(trDays(cid), need,
  why)`, the card's own day count and live.since; Trend popup notes match). Expect Δ30d and Slope to fill from ~10-28,
  Range and drift from ~11-27 - say so instead of lowering a minimum.
- THE RESEARCH FOLDER (2026-10-24, Brett: "Spend 3-hours, analyzing all of that data you saved in data/ ... store what you
  learned in the data folder: storing mathematical models that you tried and failed, things that worked ... store it as
  data ... Do not update the website. Do not apply your findings to the forecast tab"). Twenty-five experiments (E01-E25)
  on the committed data/ folder, recorded in `data/research/` as a registry (experiments.csv), one note per experiment,
  result tables, reproducible scripts (common.py loader, xs.py cross-sectional engine, e##_*.py), a backlog and a sources
  file; `FINDINGS.md` is the synthesis. THE FINDINGS, in short: (1) fees are the first-order problem - a +22% move is
  needed at $100 to break even and no selection clears that at the standard price within 1-3 months (base-rate P(net>0)
  6-18%); (2) the one large robust card signal is REVERSAL toward the card's own 6-12-month level (dev12 bottom decile
  +10.5% in 3 months vs +3.7% for the band, +24% in strong markets; past winners lose at every horizon; volume /
  volatility are not buy signals; the GBM ranks (IC 0.26) but does not beat the single reversal decile); (3) set-level
  momentum is an ARTIFACT of PriceCharting's monthly averaging (E11: PokeViews' daily set index has zero forward power) -
  never rank on it; the market regime's persistence is real (daily PV index confirms); (4) the regime gate (trailing
  3-month market median move > 0, reg3; reg1 as the fast confirm) calls the next quarter's sign right 91% of the time
  and removes essentially every losing cycle in the simulation; Google Trends web-search change improves the level
  forecast but not the gate; PokeViews gauges add nothing yet; (5) the DISCOUNT is the business: each point of buy
  discount ~1.3 points of net; with realistic availability (12% of band cards have a credible floor >=20% under the sold
  median, 25% >=15%, 40% >=10% - E07) the 3-month hold x dev12 x sets>=24 months x 20% under compounds $5k at +31%/yr
  ungated / +28% gated with 0 losing cycles (E10, 2022-2026; the profit is all 2024-26, 2022 lost 12%/yr even at 20%
  under, which is what the gate avoids); 15% under: +22%/+20%; 10% under: only gated 3-mo positive; 1-month holds need
  the full 20%; (6) hold 2-3 months with >=20 cards: picks are nearly uncorrelated (market explains 3-6% of pick variance)
  so 20 positions cut the basket loss probability from 40% to 15% at 3 months (E12); 6 months only for near-standard
  buys; (7) execution edges: patient selling at the 80th percentile of sold prices +9-11%, buyer-pays-shipping ~5 points,
  Store rate ~1 point (E07/E08); deep floors are mildly adversely selected (-4% median drift in 14 days, E13). THE SECOND
  ROUND (E17-E22): the reversal's per-month rate peaks at a 2-4-month hold (E17); its excess over the band is +6 to +10
  pts per quarter in EVERY year 2022-26, 53/55 months (E18); DILUTION - with $5k and 12% discount availability the pure
  decile deploys ~15% of the money, the simulated 31%/yr is the return of the best discounted HALF of the dev12 ranking
  (E17); cap/band grid (E19) CORRECTS the first draft: keep the 20% per-card cap (never below 10%) and the whole $50-500
  band - narrowing to $50-250 / $100-250 costs 6-10 CAGR points through under-deployment; E20 is an EMPIRICAL CHANCE TABLE
  (results/E20_chance_table.csv: regime x hold x discount x dev12 rank bucket -> P(net>0), mean, p10/p50/p90; e.g.
  3-mo, up regime, 20% under, bottom decile 74% / +23%; out-of-sample error ~5 pts) meant to replace the standard-price
  classifier probabilities; Fama-MacBeth regressions (E21) show dev12 survives every control (12-1 momentum, 12-mo-high
  distance, volatility, price, liquidity, set age, market beta) and the reversal portfolio's excess is ALPHA NOT BETA
  (+7%/quarter over the band, t 12, beta -0.2; wider in down months) - cards have no 12-1 momentum premium; in a down
  market a card that dropped last month keeps dropping another month (mom1 +3.8 pts, t 5.5); S&P/gold/BTC do not lead
  the card market (E22); EXIT RULES (E23-E25): stop-losses HURT a reversal trade (E23); a take-profit listing at the
  card's 12-month mean looked like the biggest improvement of the study (E23/E24: 47%/yr vs 29%, positive every year)
  and was WITHDRAWN the same day by the stress test (E25) - the back-test sold at the exit month's average price, the
  very number that had triggered the exit; paid at the listing price the rule is break-even per position and compounds
  at 6%/yr, BELOW the fixed 3-month hold. The exit stays "sell at market after 2-4 months, 3 by default" with the gate.
  THE LESSON, binding for every future rule: never let a rule both condition on and transact at the same PriceCharting
  monthly average (the same trap as the set-momentum artifact, E11). THE
  REGIME BUG: computing the regime from cards priced $10+ in the current month biases it up (2022 looked flat-positive);
  use last month's price (xs.py). APPLIED TO THE SITE THE SAME DAY (Brett: "can you just do it for me? and the build?") -
  see THE FORECAST TAB, VERSION 2 below; of FINDINGS.md's build list only the fee options (Store rate, buyer-pays-shipping
  as plan options) are not built. The dry run that preceded the build is `scripts/dryrun_today.py` +
  `notes/DRYRUN_2026-10-24.md` + `results/DRYRUN_2026-10-24_*.csv` (not in the registry: a check, not an experiment).
- THE RESEARCH FOLDER, ROUND 2 (2026-10-26, Brett: "may you see if buying graded cards and reselling is better than raw
  cards. also is it better to to buy from retail and then sell on ebay ... Spend 1-hours, analyzing all of that data you
  saved in data/ ... store what you learned in the data folder ... Do not update the website. Do not apply your findings
  to the forecast tab ... In the next prompt, I will have you apply your findings"). Seventeen experiments E26-E42
  (registry rows incl. b-e variants), same conventions as round 1; `FINDINGS.md` now OPENS with a round-2 section (round 1
  below it still stands except where round 2 says otherwise); notes E26_E28_graded_market, E27_psa10_raw_ratio,
  E29_E30_grading_and_buy_channels, E31_E35_risk_and_pc_lag, E33_relative_reversal, E41_reprint_event; new loader
  `scripts/daily_panel.py` (rebuilds every day of data/pricecharting/daily from full_ + changes_ files: graded columns,
  dealer prices, volume); backlog B15-B21. ANSWERS: graded (PSA 10) indexes outran raw in every era 2022-26 and net
  better in % (no fixed-cost bite on $1.5k+ slabs) but $2-10k buys 1-5 slabs (no diversification) at an unprecedented
  graded extreme - do NOT switch to slabs (E26); grading raw cards yourself fails the 1-3-month goal (PSA Regular $79.99,
  70-80 business days, Value tiers paused; modern bought raw: 12% of liquid cards EV>0, median -48%) (E29); buying at
  retail (shop sells 1.10x market) to resell on eBay loses 23-41% before any move - the money is in the buy: deep eBay
  floors and private / collection purchases at or near shop-buy levels (+29-72% before any move) (E30). FOR THE NEXT BUILD
  (FINDINGS.md round 2 "What to build"): (1) replace dev12 with the RELATIVE REVERSAL rel_combo = mean of rank(setdev =
  dev12 minus the set's median dev12) and rank(peerdev = dev12 minus the mean dev12 of the same Pokemon's other
  printings, needs >= 2 others; setdev alone otherwise) - beats dev12 every year / regime / horizon (3-mo excess +9.6 vs
  +7.5 pts, P(net>0 at 20% under) 69% vs 66%) and in 100% of paired simulation draws (+$780-1,566 on $5k) (E33, E33b,
  E37); the reversal is entirely idiosyncratic - group (set / name) moves carry none (E38); setdev24 >= setdev12 (E39);
  (2) the E40 chance table (results/E40_chance_table_rel.csv, E20's cells on rel_combo; 3-mo up 20% under bottom decile
  76% / +27%); (3) the PSA 10 / raw ratio (manual-only-price / loose-price) as a tilt + displayed fact: IC 0.25 on PC's
  next 28 days, independent of dev12, every week, and 0.37 on eBay's own sold medians - but ONE month inside the record
  graded rally, so re-test monthly (B16) (E27-E27e, E32); (4) keep the reg3>0 gate; show last month's Top 250 Graded
  move beside it (best new 1-month timing input, OOS R2 0.42 -> 0.55) - as a gate it did not raise the simulated
  bankroll (E28, E36, E26b, E42); (5) holds: 2 months for 20%-under buys, 3 for 15%-under (E37); (6) warn when a pick's
  eBay median is already well above PC: E33c RED FLAG - in October, for 290 eBay-liquid cards the reversal pointed the
  WRONG way on eBay prices (hot cards +25% on eBay vs +2.7% on PC: PC can lag eBay for fast movers; no market-level lag,
  E35); validating the reversal on eBay transactions (B04/B15) is the most important open question. FAILED (do not
  repeat without new data): volatility-managed exposure, dispersion gate, era rotation (E31); OU / z-score / MAX
  reversal variants (E33); Trends image / news / shopping / YouTube (E28); PC dealer prices and sales pace as signals
  (E27, E32); "buy the post-reprint dip" (E41: Celebrations originals rose into the announcement, lagged after). The
  `Research results` workflow's loop and `scripts/run_all.sh` include e26-e42 (research.yml timeout 120 min).
- THE FORECAST TAB, VERSION 2 (2026-10-24, Brett: "before updating the forcast tab and forcast history, i wanted to ask if
  you needed more time to look at the data" - no; then "can you just do it for me? and the build? like the number of ebay
  sales and the mis-listed copies obviouslyt need to be considered. wouldnt want the forcast telling me to buy a card,
  when there is no supply for it"). THE DRY RUN FIRST (the research's rules on that day's data, before any code moved):
  market up (reg3 +1.7%/mo, reg1 +2.2%), 2,045 band cards with a rank, eBay supply and a chance; 25 cleared 50% at a
  3-month hold (15 at one month, 282 at six), every one a card whose credible floor sat 15-24% under a sold median with
  5+ sales (Armored Mewtwo SM228 88%, Umbreon & Darkrai GX SM241 84%, Sabrina's Gengar 84%, M Charizard EX #69/#101
  76%...), one copy each $2,888 for an expected +$511. It caught three things the research's averages could not: the
  top of the RAW ranking is junk (prints crashed on one odd sale, promos with one listing and no sales), the v1
  allocation (20% of the capital per card, capped only by the supply) bought 11 copies of Sabrina's Gengar and 23 of a
  Charizard at $10,000, and non-credible asks (under 75% of A) must not cap the sell level. Hence, on top of FINDINGS:
  ONE COPY PER CARD by default (an input, 1-5), a card needs a comparable eBay sale in the collector's 30-day window
  (c.k >= 1; an input, on by default), and the list is shown in BUY ORDER (chance to the whole percent, then rank).
  THE MODEL (forecast.py, VERSION "v2 reversal 2026-10-24"; no sklearn, 36 s locally): `features()` adds m12 (the
  card's own rolling 12-month mean, min 12 months) and dev12 = price / m12 - 1, and the MARKET from cards priced $10+
  LAST month with 2+ sales this month (price_lag1 >= MIN_PRICE: the research's regime fix - filtering on this month's
  price let the month's winners define the month); `rank()`: pct = the percentile of -dev12 within the month among
  cards >= RANK_MIN_PRICE $25 with vol12 >= RANK_MIN_VOL12 6 (deepest below the mean = 1.0; NaN outside - the same
  rank for every hold, pct1 = pct3 = pct6); `bucket_of`: top10 (>= .9) / b90 (>= .75) / b75 (>= .5) / b50; the regime
  doc {reg1, reg3, reg6, breadth3, n, up: reg3 > 0, confirm: reg1 > 0, strong, threshold} (strong kept only for the
  old records' word); `calib()` = THE CHANCE TABLES, rebuilt EVERY RUN from the data: for h in 1/3/6, decision months
  2022-01 (CALIB_START_M 264) .. last complete - h, y = price_{t+h} / buy_real - 1 clipped (-0.95, 5), cells
  "h|up/down|bucket" (the regime = the sign of reg3 at the decision month; MIN_CELL 30) plus "h|all|all", each {n,
  mean, q (5..95%), p_up} - 27 cells. `publish()`: every $10+ card (10,587) with pred{h} = the table mean for its
  (h, regime, bucket) or null, pct{h}, the 16 old columns + dev12 + m12 (COLS), doc {model, rank_min_price,
  rank_min_vol12, n_ranked (4,704 on the first live build), calib (the whole tables), meta {model, rank, regime, calib_months, last_complete,
  research}}; --write-calib writes forecast_calib.json (v2 content on main; the replay's fallback for its first year).
  `clean()` + allow_nan=False as before. forecast_math.py: BUCKETS, `bucket()`, `regime_word(doc)` (up / down; a
  version-1 file still reads as strong / other), `table()` keys on it, STD_INPUTS gains copies 1, recent True, gate
  True; `plan()` caps the quantity at I["copies"], skips a card without an eBay sale in the window unless it is a
  replay stub ("supply" set), sorts the rows in buy order, and when gate is on and the file says the market is down
  (a v1 file is never gated) allocates nothing and returns gated=True; standard_plans' records carry reg (the word),
  model and gated. forecast_hist.py: START_M 264 (2022-01), NO REFITS (the rank needs none), `calib_tables()` = the
  expanding tables per regime x bucket from the ranked card-months whose outcome is known (static forecast_calib.json
  under 12 months; a v1 calib file is rebuilt with F.calib), per month a doc with the regime, every cell carries
  "gated", a gated month records forced_roi / forced_n = THE SAME PLAN WITHOUT THE GATE (an ungated no-buy month: the
  top-ranked cards with no bar, as before), months carry reg / reg3 / reg1 / calib. Replay of 2026-10-24: 58 months,
  33 gated (all of 2022-2023 and Feb-Oct 2024: the corrected regime reads those years as falling), 455 plans with
  buys, 149 KB, 3 min on Actions. WHAT IT SAYS ($5,000): at the standard price the 1- and 3-month plans never clear
  the bar (unchanged from v1), the 6-month plan bought in 18 months, 12 scored, 12 profitable, mean ROI +15.4%; bought
  20% under: 1-month 24 of 24 scored profitable, +10.8%; 3-month 22 of 22, +21.1% (every month of 2025 +8 to +50%);
  6-month 18 of 18, +39.7%; ranges held 20-22 of 22-24. THE GATE'S COST, read off the gated months' forced plans: at
  20% under / 3 months the 33 gated months would have averaged +9.5% (28 positive; the losers Aug-Nov 2022 and Apr
  2023) - with the 50% bar at 20% under the plan already keeps to the deepest dips, so the gate mostly costs in this
  replay (the research's losing 2022 was the whole decile with no bar). It stays ON by default as the research's
  rule and is one click to override; the tab shows the counterfactual. CAVEAT: every ungated month is a boom month
  (2024-01, 2024-11 onward), so the profitable rows are the boom. PAGE: app.js fcBucket / FC_BUCKET_WORDS (deepest
  10% / top 25% / upper half / lower half), `fcRegimeWord()` (reads a v2 or a v1 file), fcTable keys on it; fcInputs
  adds copies (fc-copies, 1-5, default 1), recent (fc-recent, checked), gate (fc-gate, checked); hold default 3
  (fc-h option 3 selected; fcStampRows / fcErCell default 3); fcCompute: the recent rule, rows carry k / dev12 / m12 /
  be (the breakeven), rows sorted in buy order, `gated = I.gate && 'up' in doc.regime && !doc.regime.up` allocates
  nothing, q = min(share cap, I.copies, supply, money left), FC.gated; fcRenderRegime = a LIGHT (`.fc-light-green`
  rising + last month up / `-amber` rising but last month down / `-red` falling) with the 95% / 12% persistence
  sentence and the top10 table; fcWhy = "N% under its 12-mo mean of $X · needs +Y% to break even · age · last month ·
  PC sales / 12 mo · eBay sales / 30 d"; fcRenderPicks: a gated summary ("Nothing to buy: the market is falling ...
  untick the box to override"), an IDLE-MONEY note when more than 10% of the capital is left ("only N cards clear your
  bar today at 1 copy each - the supply of discounted copies, not the capital, is the limit"); fcRecord adds reg (the
  word) and model; the Forecast history tab's no-buy cell says "gate: falling market · the plan without the gate: +x%";
  meta-fc / the replay paragraph reworded; body.html the three inputs; style.css .fc-light*; help.js README.fc section
  2 rewritten as the v2 story (fees, the one signal, the regime, the hold, the tables, supply), README.fh's replay
  paragraph, entries fc_copies / fc_gate / fc_recent, fc_hold / fc_regime / fc_picks / fh_replay reworded. DEPLOYED
  2026-10-24 20:07 UTC: the model files by MCP push (b93dff2), the page files through the editor (app.js 62b185c7,
  body.html 4c45cc88, help.js ee0e5836, style.css 5c88e372), Forecast history run #2 (58 months, 33 gated, 455 plans
  with buys, identical to the local run), site build #121 (10,587 cards, 4,704 ranked); the live tab at $1,000 said
  9 cards / 9 copies / $957, 84% basket chance, Armored Mewtwo SM228 first at 87%; at $5,000 34 cards and $872 idle
  with the note; the history tab's tiles matched the local summary and both tables fit 1364 px exactly. TESTS (all
  ported to v2, .v1 copies kept beside them in the session's /tmp/claude-0/t and /ut): ut/test_fcmath.py (page =
  Python on one v2 fixture, incl. the gate: equal pick counts), t/pcpop/test_ui9 / 10 / 11 (the one-month fixtures
  set the hold to 1 now that 3 is the default; ui11's rounding tolerance 0.51 for Python's half-even vs JS), test_ui12
  (the v2 replay fixture), ut/test_forecast_pub.py (the new columns / signature), ut/test_forecast_rec.py (fixture
  cards carry k). The droplet: forecast_math.py changed on main -> the collector's 5-minute pull restarts it; the
  monthly archive and the alert filter read the v2 file through the same functions (pct the same at every hold, the
  tables keyed by the regime word). requirements.txt still lists scikit-learn (harmless; nothing imports it now).
- THE WARNINGS BUTTON, THE UNDER-ANCHOR CHIP, TREND AND BOOK ON RAW DATA (2026-10-24 night, Brett: "For the ntfy ...
  when there is a warning, may you have it show a warning button, and when i click it, i can see the what warnings it
  received and how many points it recieved, similar to the way on the website itself. also may you capital the H in
  forcast history tab name ... in the ebay raw data tab, can you add a % buy under filter. may you also add the trend
  column that is in the ebay catelogue tab to the ebay raw data tab ... and also, next to the book column"; the Forecast
  tab's own "% buy under" input already existed - "I buy at __% under" - so nothing was added there). (1) THE PHONE: a
  watch / suspect hit alert (and a watch-tier auction alert) carries an ntfy ACTION BUTTON "Warnings" (`push(...,
  actions=[{"action": "view", "label": WARN_LABEL, "url": link + ".w"}])`; ntfy shows up to three; the plain tap still
  opens the check screen as before). `warnings_payload(state, rec)` adds to the alert's payload d["scs"] = {signal code:
  [sold, ended, gone, outlived 2 days]} for the fired codes, from es.scam_calib(state)["signals"] (a code with no closed
  listings yet is left out), and d["sct"] = [SCAM_WATCH, SCAM_SUSPECT]. hit.html reads an optional flag after a dot in
  the hash (`#<base64>.w`; base64url never contains a dot) and, for a watch / suspect alert, draws the scam box as a
  header line + a "Warnings" button that swaps the plain-language list (#wlist) for the site's table (#wtab, class wt):
  Signal (the site's SCAM_LABELS wording, copied into hit.html as LAB, with the code) | Points | Listings with this
  signal ("18,664 closed: 3,287 sold (18%), 1,818 ended, 173 gone (1%), 13,386 outlived 2 days", or "no closed listings
  with this signal yet") | a Total row ("watch: 3 to 4" / "suspect: at or over 5, or the shared photo alone / the
  seller burst") | the Risk popup's footer sentence; with the ".w" flag the table is open on arrival and scrolled to. The
  "So far eBay has pulled N of M" line stays. (2) "Forecast History": the tab button, the meta line, README_TITLE.fh,
  the replay-file error message in app.js. (3) RAW DATA "Under anchor %" chip: makeTable accepts cfg.get = {key: r =>
  value} for a chip that reads a DERIVED value - the er cfg's ranges / chips gain the string key 'ua' with get.ua = r =>
  -r[12] (vs anchor % with the sign flipped), labels.ua 'Under anchor %', so "20" keeps listings at least 20% under the
  sold median; chip id 'rua' in chips-er / chiporder-er; the Favorites Raw Data view inherits it. (4) RAW DATA Trend and
  Book: two header cells at the end of #p-er's header (positions 43-44; `inserted {v: 15, at: 43, n: 2}` keeps saved
  orders / eyes / widths valid), `erTrendBook(r)` appended by the listing row, auRow and unmRow (dashes without a card):
  `<button class="tbtn ebtn" data-id=cid>Trend</button>` and `<button class="tbtn bbtn" data-id=cid data-iid=item
  id>Book</button>`; the click handler for .ebtn / .bbtn moved from $('rows-ec') to the DOCUMENT, so the eBay Catalog,
  Raw Data and the Favorites views (whose buttons were dead before) all work; `openBook(cid, iid)` marks the row's own
  listing in the card's book (tr.mine, "this one", the sub says "the listing you came from is marked"; a note when the
  listing is not among the ranked copies). Deployed 2026-10-24 ~21:45 UTC through the editor (app.js a0e5faad,
  body.html 7a9060c7, help.js 6b91508f, style.css 70616f1a, hit.html 0826ce16, collector.py 3c730c27), site build #122;
  the droplet pulls collector.py on its 5-minute cycle. Tests: ut/test_warn.py (the payload and the ntfy body),
  t/hit/test_warn.py (the check screen's table, folded / open / the flag / a suspect), t/pcpop/test_ui13.py (the chip,
  the two columns on every row, the Book marker, the Trend popup, the Catalog's buttons), test_ui6 / test_ui12 ported
  (the chip order gains 'rua'; the README title).
- THE CARD POPUP, THE + AND THE PLANNING VIEW (2026-10-24 late, Brett: "when i click on a card in the forcast tab, i
  would like to see a popup with the available listing ... all of the ebay raw data tab column, but ... a column toggle
  button ... on the forcast button page itself ... the available listings with the buy under X% of anchor ... a
  forcasting button and planning button ... a column with a plus sign button, when i click the plus sign, it goes to
  the planning button ... planning button to have the same columns as the forcast button [and] the 'Expected net profit
  ...' ... these numbers will be adjusated with each additional lisring that i add ... i would like collector so it
  follows from labtop to phone ... a star column in popup for adding it to favorites"). (1) THE POPUP (#lov, class
  modal.listings): a clone of #p-er's header row made before makeTable decorates it (fclBuild, like the Favorites
  views) run by makeTable('fcl', FCL_TABLE) = TABLES.er with rows () => FCL.rows, extra fclOk (status open, and vs
  anchor % <= -FCL.ua), no ranges / chips, store 'fc' (hide-fc, order-fc, width-fc, hl-fc: ITS OWN column choices, so
  "Listing columns..." (#fc-cols -> tables.fcl.openColumns()) on the Forecast bar sets every card's popup at once and
  leaves the Raw Data tab alone), root '#lov'. Rows (fclRowsFor): the 24-hour table's rows for the card + LIVE.favEr +
  live.plan.rows + live/fc_rows.bin, deduped by item id, cheapest first (sortKey 9 unless a header was clicked), r[56]
  stamped with fcListing. live/fc_rows.bin (collector fc_rows_file, every 10 minutes, FC_ROWS_LIMIT 1.15): the Raw Data
  row (es.live_row) of every book copy within 15% of the card's standard price (L, else A, else price) that the 24-hour
  table does not carry, keyed by card id; the page fetches it in 10-minute buckets when a popup opens (fclLoad). The
  card's name and its Supply figure open it (a.fcl-open; the PriceCharting link moved to a small arrow); the sub says
  anchor, credible floor, open copies, the under-anchor filter in force. "Listings at least __% under the anchor"
  (#fc-ua, localStorage fc-ua) is the popup's "% buy under". (2) THE + (Planning): a column after the star on the Raw
  Data header (th.plh data-k="plan"; `inserted {v: 16, at: 2, n: 1}` keeps saved orders / eyes / widths valid), so it is
  on every Raw Data row, the Favorites Raw Data view and the popup (cfg.plan = {k: item id, c: card id, m: favMetaEr}
  -> planCell; the header sorts planned rows first like the star). The plan is a list of LISTINGS kept on the
  collector exactly like the favorites: a click sends {type: 'plan', t, i: item id, c: card id, v: 1/0, m: {ti, u, p}}
  over the signed channel (planSend / alSend), shows at once from PLANS (the echo), and live.plan {t, list [[i, c, t,
  m], ...] oldest first, rows {item id: live_row for a planned listing past the 24-hour table}} confirms it (rebuildLive
  clears an echo once live.plan.t >= its t; planIndex -> PLAN_MAP; planPaint repaints every button.plb and the count on
  the Planning chip). Collector: plan_set (v["plan"] = {i: {i, c, t, m}}, PLAN_MAX 200 oldest-out, v["plan_t"] in the
  publish-at-once signature), plan_live; ebay_sweep.fav_listing_ids returns the planned ids too, so a planned listing
  survives the prune. (3) FORECASTING / PLANNING (#fc-modes, FC.mode, localStorage fc-mode): Forecasting is the tab as
  it was (#fc-main); Planning (#fc-plan) is plRender: one row per planned listing (plRows: the row from LIVE.erMap /
  favEr / live.plan.rows / fc_rows.bin, else a stub from the click's m), priced like a Forecast pick AT THE LISTING'S
  OWN PRICE with disc 0 (fcTable(h, bucket) -> fcLevels(cs, pcBuy, iid) -> fcDist(total, tab, S, 0, lv.sell)), Buy = 1
  while open, Cost = total x (1 + tax); the same four tiles from fcMonteCarlo(picks, S, 0) and the "Spend $X of $cap on
  N cards (M listings), hold h months" line, recomputed on every + / - and on every input change (fcCompute ends with
  plRender when the mode is pl); a sold / ended listing stays listed, greyed, out of the totals; "Record this plan"
  (plRecord) sends a forecast record with disc 0, picks [cid, 1, total, mean], plan: 1 and iids, which the collector
  scores like any record and the Past forecasts table labels "plan". Help: plan, fc_modes, fc_ua, fc_plan; the Forecast
  README's "From a card to a listing" paragraph; the Raw Data README's + sentence. Deployed 2026-10-24 ~23:00 UTC
  through the editor (ebay_sweep.py 83332502, collector.py 66d0d3c1, style.css 85b302e0, body.html 77e62177, help.js
  2d8d5e22, app.js e77d8994), site build #123; the droplet picked the collector up on its 5-minute pull (live.plan and
  fc_rows.bin were live by 22:51 UTC: 7,460 copies on 3,960 cards). Checked live: the popup (Armored Mewtwo, 8 open
  copies), a + confirmed by the collector within two minutes, the Planning view's figures, the - again. Tests:
  ut/test_plan.py (plan_set / cap / removal, the prune, plan_live's rows for a 40-day-old record, the plan flag,
  fc_rows_file's rule), t/pcpop/test_ui14.py (46 Raw Data headers with + at index 2, the popup's rows from the table and
  from a fake fc_rows.bin, the under-anchor filter, the column picker's store 'fc', the + message, the Planning
  summary and chance, Record this plan, the live confirmation, the -, the Raw Data + and its sort, the Favorites view),
  test_ui10 / test_ui13 ported (the Forecast % header is index 33 now, the card cell children[4]). NOT done: the phone
  check screen (hit.html) has no + yet.
- SUPPLY AT YOUR PRICE, THE REVIEW POPUP'S WARNINGS AND CONDITION QUESTION, A "NO" HIDES THE LISTING EVERYWHERE
  (2026-10-25, Brett: "says the supply is 3 (from $65.00). even though it says 3 listings it only shows 1. and idk
  what (from $65.00) even means. shouldnt it be like under instead of from? like if i say buy at 20% under ...
  if it says 3, then it shows 3 listing, with the one closest to 20%=< ... as 1 of the 3, and then remaining 2
  listings are marked as a price below"; "that warning button you added to ntfy, need to also be added to the pc
  review button"; "needs to show the conditions underneath the 'finish' section. i want to see the ebay sellers
  reported condition, and then in the next question, i can answer the condition based on my thoughts of the images";
  "if i answer 'no' ... then that listing should dissapear from all tabs, and reappear in the mismatch button popup
  ... a column that says restore"). Before: Supply counted book copies within 15% ABOVE the standard price (so "3
  (from $65)" for Garchomp & Giratina GX: $65, $75.43 and $76.61 against a $74.44 floor x 1.15), while the popup
  filtered by the separate under-the-anchor box - two different rules, so the count and the rows disagreed. Now:
  (A) Supply = the open copies in the collector's book whose effective price - a Best Offer ask at 90%
  (BO_HAIRCUT), an LP copy at its NM-equivalent (the card's lpd), the floor's own basis - is at or under the PLAN'S
  price for the card, buy x (1 - "I buy at"): fcSupplyAt / fcBookEff on the page, forecast_math.supply_at / book_eff
  in Python (ASK_LIMIT is gone; test_fcmath still holds parity). The cell reads "3 (up to $65.00)" - the dearest
  of the counted copies - or "0 (cheapest $76.61)"; a card with supply 0 stays on the list in buy order but is not
  bought (qty 0), and the summary says "Nothing listed at your price" when the bar is cleared but no copy is listed
  that cheap, or "N more clear it with nothing listed that cheap" beside the idle money. At 20% under most cards
  show 0 - that is the honest answer (nothing is listed that cheap today), and the alerts are what catch such a
  copy. The card popup opens on EXACTLY those copies: chips above the rows (#fcl-mode) "At your price <= $T (N)" |
  "All open copies (M)" (FCL.mode, localStorage fcl-mode; FCL.at = fclPlanAt(cid, cs) = fcLevels buy x (1 - disc) +
  fcSupplyAt), refreshed by fcCompute (the discount box) and rebuildLive; the "Listings at least N% under the anchor"
  box (fc-ua, help fc_ua) is gone. Rows the floor would not count as credible are greyed (tr.nocred via fcCredWhy:
  watch/suspect, seller under 50 ratings or under the bar, condition not NM/LP/n.s, eff under 75% of A, sat longer
  than min(7, max(1, 1.6/lam)) days) - still buyable, which is where Review and its Warnings matter. (B) The Review
  popup carries the phone's scam block (reviewScamHtml: tier + points, a Warnings button that unfolds riskTableHtml,
  the table openRisk now shares; a clean listing with no signal gets one dim line). (C) The condition: a row under
  Finish - "Condition . seller" (eBay's condition field, else the title; r[58]) and "Condition . you" (r[57]) - and
  under the two buttons the second question "What condition is it, from the photos?" NM / LP / MP / HP / DMG (+
  "back to the seller's"), sent as {type: 'cond', t, i, v} (CONDS echoes until live.alert.cond_t; live.alert.conds
  carries them all). His grade outranks the seller's everywhere: erowOf / auRows / hhRows put it in r[15] (the
  verdict follows: "condition MP"), condCell marks it "you" with the seller's on hover; the collector's cond_set sets
  rec tcond + bc (and the alert records' bc), None goes back to es.seller_cond (ecc, else the title); ebay_sweep's
  apply_condition and rematch leave a graded listing alone; live_row adds 36 = bc and 37 = the seller's basis when
  graded; hit_payload carries tc / ec (None = never read) / bc. The phone's check screen: the same row under Finish,
  the second question says what the seller claims, and a third button "Worse than lightly played" tells 'mp' (the
  collector files MP; nm / lp file NM / LP now too) and opens nothing. (D) "Not the same card" (the Review popup, the
  phone's No) takes the listing out of EVERY tab: TABLES.er extra (!r.um; the hits view no longer keeps marked rows),
  fclOk, favRowsEr / favRowsAll / fvCounts / fvRenderFl (favHidden), plRows (hidden count, a note in the Planning
  summary). The Mismatches popup lists the listings behind a card as a table with a Restore column
  (restoreListing: REVIEWS[iid] = {v: null}, MARKS[iid] = {v: 0}, type 'review' v null; the collector's
  review_listing(None) also clears a phone 'no' and sets review_t) and hides restored ones (mmRestored) until the
  collector's list catches up. A phone No on a watch / suspect listing used to be dropped ("may mean scam"); now
  note_wrong keeps it with sc: 1 - hidden and restorable like any other, shown in the popup as "watch/suspect: no
  lesson for the matcher" (wrong_rows index 9) - and learn_tables / bad_titles skip it; mm_counts and match_table
  still count it as his mark. Deployed 2026-10-25 ~01:30 UTC through the editor (collector.py 6343d495, ebay_sweep.py
  840f56e0, forecast_math.py 4e0ce0a8, body.html 79204fe9, style.css 04509b8d, hit.html 48529054, help.js 93cbb07a,
  app.js d15409f5), site build #127. Tests: t/pcpop/test_ui17.py (the cell at 0 / 20 / 40% under, the popup's chips
  and rows, the greying reasons, the Review scam block and its table, the condition rows, grading X1 MP -> the
  message, the popup, the Cond cell, the verdict; back to the seller's; a grade from the live file on an fc_rows copy;
  a No hides X1 from the popup, Raw Data, Favorites and Planning; the Mismatches table with the sc note; Restore),
  t/hit/test_cond.py (the row under Finish in four states, the second question, 'mp', the No message),
  ut/test_cond2.py (cond_set round trip, the sweep leaving bc alone, live_row 36-37, the payload, a watch No's sc flag
  and what learns from it, Restore clearing the phone's No, supply_at / book_eff); test_page (hidden + Restore),
  test_ui9 / test_ui10 / test_ui14 / test_ui16 and ut/test_forecast_rec ported to the new supply rule (a cheap copy
  added to their books so the discount lever still finds one).
- THE PC GAP HOLD AND THE FLAGS ARCHIVE, "?" CONDITIONS, THE SUPPLY SWITCHES, THE PLANNING FILTERS (2026-10-25, Brett:
  "My one concern about the forecast tab, occurs when the ebay anchor differs alot from pc charting ... scammers
  deliberately influence pricecharting ... a threshold ... the removal of the listings that exceed the difference must
  be stored in a button similar to matches button but called 'PC% High' ... the same columns as the popup/ebay-raw-data
  tab ... mark it as such [set mismatch, name mismatch, condition, unknown, fraud, unmarked as the first column] ... a
  description box, where i can type in my reasoning ... stored for permanent archive ... '2 of 10' ... underneath
  'sells $305.75 . PC $333.70', there should be text that states the PC%"; the Gyarados EX whose Cond said n/s while
  eBay's field said Lightly Played: "This is a big problem ... the most recently posted cards rather than the old
  cards"; "the ? conditions listings probably shouldnt even be shown in the forcast tab or forcast history tab. nor
  should they go to high PC% differences archive, at not until their condition is actually read"; "i would like the
  newest listings to go to PC% High and then the other older ones can back fill"; "the forecast button and planning
  button should have their own respective filters ... 'warning' ... their stated condition"; "for the default state you
  can have it not show watch and suspect"). (1) THE "?": es.cond_known(r) = a grade in the title or eBay's condition
  field read ("ec" in rec, even ""); live_row 35 is None until then (was "" for both), erowOf keeps null, condUnread(r)
  on the page = UNK + r[55] null + no grade of Brett's -> the Cond cell shows "?" (not "n/s"), the Review row says
  "not read yet ... being read now" and openReview asks the collector for the read (readAsk, as for a missing photo);
  the card popup lists "N copies at the price not read yet (reading...)" and asks up to 6 reads at once (fclAskReads,
  READ_ONLY_ASKED). Until read, a copy counts in NOTHING on the Forecast tab: book rows carry [11] cond_known and [12]
  the scam tier; copy_ok / fcCopyOk refuse b[11] = 0; flags_update skips UNK-and-unread live rows; the Forecast
  History tab lists cards, not listings, so nothing to exclude there. WHY THE GYARADOS HAPPENED: cond_queue counted a
  listing as read when "ef" was present - and the ePID memory gives the facts (set / rarity / finish) WITHOUT reading
  the copy, so inherited listings were never queued; and only the last 24 h were queued, dearest first. Now
  cond_queue(state, cfg, cards): every unknown-condition listing, tiers plan (0) / a card's cheapest copies at or
  under its floor (1, not pcm) / alerted (2) / the rest in the band (3), newest first inside each tier, no age cutoff;
  COND_DAILY_MAX 400 -> 600 (12% of the budget; still one read every 90 s). (2) THE GAP HOLD: es.card_gap(state, cid,
  A, A_n, pc) -> (gap %, hold): a card with a backed anchor (ANCHOR_MIN sales) whose anchor and PriceCharting price are
  GAP_HOLD_PCT = 30%+ apart is HELD - verdict "PC gap" (no hits, no leads; compute_stats cs.gap / cs.gap_hold),
  forecast_math.levels why "gap" projects the sale from the LOWER of the two (pc_buy when under the sell), plan() gives
  a held card no money (elig excludes hold; rows carry gap / hold), the page mirrors it (fcLevels / fcCompute, the row
  greyed tr.fc-held, Buy cell "held", "+80% vs PC" in red under "sells . PC" via fcRenderPicks' gapNote - every row shows
  its gap, red at 30%+ -, the summary "N cards are held ... see Flags"). A card verdict in Flags (any state but
  unknown / unmarked) releases the card for GAP_RELEASE_D = 30 days (vps.gap_marks[cid] = {state, note, t, mt}). Brett
  chose the hold over a mere flag ("im okay with holding flagged cards from both buys and hits until reviewed"); the
  threshold is mine ("for the gap, you would know what is best"). (3) THE FLAGS ARCHIVE (he named it "PC% High"; the
  button is "Flags N" on the Raw Data and Forecast tabs, N = unmarked): collector.flags_update after each build files a
  snapshot (flag_snapshot: the listing's words, prices, seller, condition, photos, facts; the card's A / A_n / pc / L /
  gap; vspc; status; verdict; state "unmarked", note "", mt) of every live row whose verdict is "PC gap" (kind gap),
  "mismatch: too cheap" / "too high" (pclow / pchigh), "review" (under 45% of the anchor) - condition known only - plus,
  once per hold (vps.gap_flagged), up to GAP_SOLD_MAX = 20 of the sales behind a held card's anchor (st "sold", v "sold
  behind the anchor"); FLAGS_NEW_MAX 300 a pass, FLAGS_KEEP 5000 newest in vps.flags, the month's entries to
  flags/<YYYY-MM>.jsonl.gz.enc on the archive branch (archive_tick). live/flags.bin = flags_file (every entry newest
  first, gap_marks, held = [[cid, gap, A, A_n, pc, L]], the state lists), published every 10 min or at once after a
  mark (vps.flag_t != flag_pub_t); live.alert.flag_n = {total, unmarked, held, t} and live.alert.gap_marks. Marks:
  'flag' {t, i, state, note} -> flag_mark (set / name mismatch also answers "not the same card" through review_listing;
  fraud sets rec.fraud and adds the seller to vps.fraud_sellers - score_listings gives "fsl" +5 = suspect to the listing
  and the seller's others; condition / pc stale / unknown just record), 'gapmark' {t, c, state, note} -> gap_mark. The
  page (app.js "The Flags archive" block, store 'fg', FG_TABLE = TABLES.er with State and Note as the first columns after
  Row / star / +; fgBuild clones the Raw Data header): #fov overlay (z 44, under the card popup) with the held-card strip
  (fgHeld: gap, "eBay $A (n sales) vs PC $pc . floor", card verdict select + note + Save -> gapMark, GAPM echo; released
  cards for 30 days), chips State x Kind with counts (fgChips), a day filter, sortable / pickable columns like Raw Data,
  the State cell "fraud / 1 of 2" (its share of the reviewed listings; click = openReview, which puts the Flag section
  first: why it was flagged, the six states, the note, "Save the mark" -> flagMark, FLAGM echo until flag_n.t), the Note
  cell's icon opens the note (#hov), Download CSV (fgCsv, what is shown with the marks). fgRowOf takes the live row
  while there is one, else a row built from the snapshot (erStub + the saved fields), so a listing long gone from eBay
  still shows its words, prices and photos; openReview falls back to FG.rows. (4) THE SWITCHES: "Supply counts copies
  that are..." under the Forecast inputs (#fc-sup: NM / LP / n/s, "no watch / suspect copies" ON by default, "seller >=
  N ratings"; FC_SUP_DEFAULT, inputs.sup -> fcCopyOk / fcSupplyAt and forecast_math.copy_ok / supply_at(c, price, sup);
  STD_INPUTS.sup for the collector's standard plan; test_fcmath holds parity). The popup's "At your price" chip follows
  the same rule, so the count and the rows agree. (5) THE PLANNING FILTERS (#pl-filt, PL_F in localStorage pl-filt):
  "no watch / suspect" (on by default), NM / LP / n/s / other condition; plRows drops what they exclude and the summary
  says "N planned listings left out by the filters above" (the money is unchanged: a planned copy is a buy). Help:
  fc_sup, fc_nowatch, fc_minfb, pl_filt, fg; er_cond ("?" and the order of the reads), er_verdict ("PC gap"); the
  Forecast README's Supply paragraph; the Raw Data README's Flags bullet. Tests: ut/test_flags.py (cond_known /
  cond_queue tiers and order / card_gap release / flags_update's kinds, the condition rule, the sold entries once per
  hold, the cap / flag_mark's three side effects / gap_mark / flags_file / the live counts), ut/test_cond.py ported to
  the new order, t/pcpop/test_ui18.py (the switches and the cell, the popup's chips, "?" and the read request, the
  Review row, the held row and summary, the "PC gap" verdict, the Flags popup: counts, chips, day filter, note popup,
  a fraud mark from Review with its message, the card verdict, a name-mismatch mark hiding the listing, the CSV, the
  Planning filters), t/test_risk.js (the "?" cell). Pre-existing, unrelated failures left as they were: ut/test_classic
  (photo count), ut/test_pc2 (FakeRequests headers), ut/test_cardfacts (needs PW), t/test_pcask.js (the process
  lingers on jsdom timers; its checks pass). Deployed 2026-10-25 ~03:30 UTC through the editor (collector.py 48f079d2,
  ebay_sweep.py 17177b99, forecast_math.py 3599d919, body.html 5f388b10, style.css f85c702b, help.js af21a4da, app.js
  fe47cdc3); the droplet picks the collector up on its 5-minute pull. FIRST LIVE LOOK (03:30 UTC, site build #128):
  the collector had filed 1,080 entries in two passes (331 gap - 70 open copies + 261 sales behind the anchors of 39
  held cards -, 703 "too high vs PC", 46 "too cheap"); 13 of the 1,380 Forecast rows held; the 24-hour table 57% "?"
  (4,003 of 7,059 rows unread; 41% of the 15,087 book copies known, the cheapest copy known on 1,810 of 4,677 cards -
  the Forecast tab's Supply is thinner until the reads catch up at 600 a day, tier 1 first). Three things fixed in
  the follow-up (r41b, ~03:55 UTC): (a) the gap figure is measured against PriceCharting's price TODAY (cs.pc, the
  catalog's loose price) while the row's "PC $" is the forecast doc's figure (this month's average so far, the
  model's series) - "sells $172.74 . PC $170.79 . -11% vs PC" read as a contradiction (the daily price was $194.99),
  so the row now says "-11% vs PC today $194.99" when the two differ (fcCompute row.pcNow, the tooltip names both);
  (b) the Flags button's count is the cards HELD (what wants his verdict; a verdict echoed through GAPM lowers it at
  once), the listing counts are on hover - 1,080 unmarked listings read as a to-do list and most are the collector's
  own "too high vs PC" wrong matches; (c) a card verdict "pc stale" also stands the per-listing PriceCharting rule
  down for the card for 30 days (es.pc_stale_cards, stamp_pc leaves pcm "") - the top held cards were 30th
  Celebration singles PriceCharting lists at $1.99 (eBay $55.72 on 20 sales, +2700%), and without this a release
  would still leave every copy "mismatch: too high"; a fraud mark on a SALE now takes it out of the anchor
  (wrong_card includes rec.fraud), so marking the inflated sales behind a held card brings its anchor back. Also the
  Planning view with every listing filtered out says so instead of "Nothing on your plan yet" (his one planned
  listing is a watch copy, hidden by the default filter), and its listing line shows "?" and the watch / suspect
  tier. Tests extended: ut/test_flags (wrong_card fraud, stamp_pc under the three verdict states), t/pcpop/test_ui18
  (the badge = held, "vs PC today", the empty Planning text, the tier on the line). r41c (~04:10 UTC, app.js only):
  the popup's batch of read requests reached the collector but ONLY THE FIRST WAS SERVED - read_requests drops a
  message whose t is not newer than the last one acted on (the replay guard), and fclAskReads stamped the six with
  Date.now() in one loop (equal t) and posted them concurrently (out of order). Now nextT() hands out strictly
  increasing stamps and alSend posts one message at a time in the order made (AL_CHAIN); readAsk and fclAskReads use
  nextT. Seen live: of five reads asked for Mewtwo & Mew GX #SM191 one came back (LP, "Lightly played (Excellent)" -
  the Gyarados case caught), the log showed one "Site read" per cycle. test_ui18 asks two and checks both arrive in
  order. Confirmed live at 04:12 UTC: five reads asked for Blastoise #2's cheap "?" copies, all five served (two came
  back MP, the rest left the book the same cycle - a $70 Base Set Blastoise is damaged or not the card). COMMIT ORDER
  LESSON: the droplet pulled collector.py (03:25) a few minutes before ebay_sweep.py landed and two cycles failed
  ("module 'ebay_sweep' has no attribute 'cond_known'") until the next pull - when collector.py starts using a new
  ebay_sweep / forecast_math name, commit THOSE first and collector.py last (the loop catches the exception and
  carries on, so nothing was lost, but the live file stood still for the gap).
- FLAGS ON EVERY LISTING, THE STATE COLUMN, "PC INACCURACY" AS THE CARD'S VERDICT, PHOTOS -> SUSPECT, THE "?" SWITCH
  (2026-10-25 evening, round 3 stage 1; Brett's note: "there should be a column next to the (+) column, called 'flag'
  ... each cell has a flag icon that i can toggle on or off ... the listing will appear in the flags button ... i
  should not receive any hits for flagged listings ... a state column ... 'No Flag' ... a number, specifying what
  number of the same pokemon card has received that same flag state"; "if i flag one of them [in a card's popup], then
  i want it to disappear from forecast tab because it means that card isnt even an option to buy. but it doesnt have
  to disappear in ebay raw data tab. also, it will reappear in flags tab"; "Listing with fewer than 2 photos should
  never be shown, and always be labeled suspect"; "next to Supply counts copies that are... i would also like to have a
  question mark toggle"; the Review flag box "for all review buttons"; the card verdict should be "PC Inaccuracy ...
  not listing specific, but rather pokemon card generalized"). (1) FLAG + STATE COLUMNS after the + on Raw Data (TABLES.er
  flag = {k: item id, c: card id}, inserted v17 at 3 n 2 so saved column choices shift; the sort keys 'flag' and
  'state'), the card popup (FCL_TABLE = Raw Data's columns), the Flags popup (it clones the header) and the Planning
  table (flagCells({k: iid, c: cid})); flagCells renders button.flb (grey = no flag, amber .auto = the collector's own
  gap / pclow / pchigh / review entry with no reason of yours, red .on = your reason) and td.fls = the state + a badge
  with how many listings of the card carry the same state (flCounts from live.alert.fl, the FLAGM echo first), "No
  Flag" in grey. A grey / amber flag opens #flpop (z 70): the reasons FLAG_REASONS = set mismatch / name mismatch /
  condition / fraud / unknown, a note box, "Open Review"; a red flag comes off at once ('unmarked'). flagMark(iid,
  state, note, cid) echoes in FLAGM (with c), REVIEWS v:0 for a mismatch (v:null when a mismatch flag comes off),
  rebuildLive, alSend {type:'flag', t: nextT(), i, state, note}. The Review popup's Flag section is on EVERY listing
  (openReview builds a virtual entry {i, k:'manual', state:'unmarked', virtual:1} when the archive has none; class
  'off' until flagged; "Flag it" / "Save the change" / "Take the flag off"). (2) WHAT A FLAG DOES: ebay_sweep.wrong_card
  includes rec.fl, so a flagged listing is out of comparable(), every statistic, the anchor and the floor; verdict()
  says "flagged: <reason>" (after the um check; the page's verdictOf agrees through flaggedBy); the lead path skips it;
  auction_alerts and alert_hits skip it (no hits); fcCopyOk / forecast_math.copy_ok (b[11] = fl) drop it from Supply
  and "At your price"; fclOk hides it from the popup's plan mode (greyed on 'all'); plRows marks it "flagged: <reason>"
  with qty 0 (no money); it STAYS on Raw Data (grey row) and sits in Flags as kind "your flag" (manual). Collector:
  FLAG_STATES = unmarked / set mismatch / name mismatch / condition / fraud / unknown; flag_mark(state, cat, cards,
  iid, st, note, t) creates a kind-"manual" entry (flag_snapshot of the open / closed record or the alert history via
  hist_rec, verdict "flagged by you") when the archive has none, sets / pops rec["fl"], a mismatch also answers "not
  the same card" (review_listing False; None when it comes off), fraud sets rec.fraud + vps.fraud_sellers (cleared
  when the flag comes off and the seller has no other fraud record), 'unmarked' on a manual entry deletes it;
  flag_states_live -> live.alert.fl = {iid: [kind, state, cid]} (the page's counts and the "flagged:" verdicts);
  read_requests(state, cat, cards) so the 'flag' handler has the catalog. (3) THE CARD'S VERDICT is one of
  CARD_STATES = unmarked / "pc inaccuracy" / "pc fine" (gap_mark maps the old "pc stale" to "pc inaccuracy"; the held
  strip's select shows FG_CARD_WORDS); PC_WRONG_STATES = ("pc inaccuracy", "pc stale") stands the per-listing
  PriceCharting rule down (pc_stale_cards) and releases the hold (card_gap) for GAP_RELEASE_D; "pc fine" keeps the hold
  (the badge counts both verdicts as a card that wants nothing more). The automatic detector (the spread of
  PriceCharting's posted sales) is stage 2. (4) THE SALES BEHIND THE ANCHOR in the popup: fc_rows.bin carries sales =
  {cid: [live_row(sale)...]} from ebay_sweep.anchor_sales_all (the 20 newest comparable sales of the window per card,
  um / fl / fraud-marked ones included so a mark can be undone); the popup's chip "Sales behind the anchor N" lists
  them (r.sale rows, FCL.mode 'sales', not persisted; the note "anchor $A on N sales . K marked out by you . flag an
  odd sale..."), so a fraud / mismatch flag on an inflated sale brings the anchor back by itself (wrong_card). (5)
  PHOTOS: score_listings tiers "img" (fewer than 2 photos) as suspect outright, like dup / fsl, so such a copy never
  counts and never shows in the popup's plan mode. (6) THE "?" SWITCH (#fc-sup-q, FC_SUP_DEFAULT.q = false,
  STD_INPUTS.sup.q False): unread copies count in Supply / At your price only when it is on (fcCopyOk / copy_ok: b[11]
  flagged -> never; unread -> sup.q); the Supply cell says ". N ?" for the unread copies left out. CSS: .flb / .fls /
  #flpop / .rvflag.off; the Forecast boxes' card cell has its own class (td.cardc) because the old "td.favc + td"
  wrap rule hit the new Flag cell and the Planning table overflowed (test_ui15 caught it: 1904 vs 1364 px). Help:
  er_flag, er_state, fc_sup ("?"), fg (two ways out of a hold, the columns, "your flag"), er_verdict ("flagged:").
  Tests: ut/test_flags.py (flag_mark's manual entry / unflag / history flag / flag_states_live, photos -> suspect,
  anchor_sales_all, fc_rows sales, the card states incl. "pc fine" keeping the hold), t/pcpop/test_ui18.py (the fl map,
  the sales fixture, the "?" switch -> Supply 5, the Raw Data flag flow "unknown 2", the plan's spent 0, the popup's
  chips, the sales chip + a flag / unflag on a sale, the Flags popup's 49 heads with Flag / State / Note, marks through
  "Open Review" and directly, the card verdict options, "pc fine" keeping the badge), test_ui10 / 13 / 14 / 15 ported
  to the two new columns (Forecast % index 35, Planning cells shifted by 2, td.cardc). Deployed 2026-10-25 ~18:45 UTC
  through the editor in dependency order (ebay_sweep.py 0179b004 and forecast_math.py 4e5a4fbc BEFORE collector.py
  46630d94; then style.css 668fbdf6, body.html 644f94fd, help.js 67a9e573, app.js d6b04933). Stage 2 (next): the
  phone's Q1 condition row + "No" -> reason + note -> flag_mark, Q2 one condition's figures (red over the max, still
  clickable), hit vs forecast hit details, a test alert; auctions under the Supply cell ("3 (up to $X) auction",
  visibility and alerts only, no effect on the figures); the automatic PC-inaccuracy detector (a measurement pass over
  PriceCharting's posted sales first); more Forecast filters.
- THE PHONE'S CHECK SCREEN TALKS BACK WITH REASONS; THE PUSH IN THE BACKGROUND (2026-10-25 evening, round 3 stage 2a;
  Brett: "if it asks is this the same card, and i select 'no', then a popup will appear and i select the reason why,
  and provide a text response, that is saved and archived ... question 1 ask for the condition ... if i select LP,
  then go to second question, i want it to only show the lightly played max bid, profit, roi ... if changing the
  condition ... causes bid to be over your max, then the light played should appear as the color red instead of
  color green. Even if it is red, i would still like it to be clickable ... question 2 should specify if it is a hit
  or forecast hit. If it is a forecast hit, then the 1 3 and 6 month holds should be specified, as well as the other
  input variables. I would also like the hits, to have variables such as confidence and margin ... Please send ntfy
  test example to phone so that i can confirm"). page/hit.html: Q1 carries the condition row (NM / LP / MP / HP / DMG,
  button.cb; a tap tells nm / lp / mp / hp / dmg at once and pre-selects from d.bc); No opens the reason panel
  (#nopanel: set mismatch / name mismatch / condition / fraud / unknown, a note, Send -> tell({d: 'no', st, note}),
  Cancel); Yes -> Q2. Q2: "The numbers" + the kind badge (Hit / Forecast hit when d.fc.on / Lead / Auction / Test),
  the condition row again (synced), ONE figure block for the chosen grade (figBtn: green .yes = a buy, red .over =
  over the max buy or under the ROI, both open the listing through go(); MP / HP / DMG = .nobuy "Not a buy at this
  grade" with "Open the listing anyway"; no grade yet = both NM and LP), "How the max buy is computed" (#how: the sell
  level for the grade, the anchor + fast-sale median, the floor other than this copy, confidence within the window,
  the rate and sell-through, margin, fees, all-in vs the max), the Forecast section (#fcb, when d.fc: the filter's
  state, a table of the 1 / 3 / 6-month chance of a profit at this price + the card's rank + expected move, the
  projected sale and why, the standard price and 12-month mean, model month, market, fees). tell() takes an object.
  Collector: PHONE_GRADES / PHONE_ANSWERS; the dec handler takes st + note with a No -> flag_mark (a mismatch reason is
  the old "not the same card", fraud marks the seller, the rest flag the listing), an old plain No keeps the old
  note_wrong path, the side effects run once per listing even when it sits in two histories; hit_payload adds conf,
  win, L (the floor other than this copy), af, lpd, fee [pct, fixed], lam, stt; forecast_block(cards, cfg, cid, total,
  iid) = {h, on, bar, q{1,3,6}, pct{}, pred{}, sell, why, comp, std, m12, month, reg, fees} rides as d["fc"] on hit and
  auction alerts (the auction's at the max bid + shipping); test_hit(state, cat, cards) sends a sample check screen
  with the test alert on the best-looking open listing (a PASS, else a LEAD, else the cheapest judged copy; never
  watch / suspect / um / fl), d["test"] = 1, logged kind "test-hit" and never counted as the listing's alert. The
  Alerts tab names the new answers (ans: mp / hp / dmg, "No (the reason is on its flag)"); help: the test alert's
  sample. THE PUSH: since 12:56 UTC every other push to the live branch timed out at 120 s (88 "Publish failed" in six
  hours, each stalling the loop two minutes; the live file was 5-25 min stale). publish() now writes and commits,
  then push_live() force-pushes in a daemon thread (PUSH_TIMEOUT_S 600); a publish under a running push is skipped
  (the next carries everything); slow pushes (> 90 s) and skips are logged every 30 min at most with the size; git()
  takes a timeout; the repo sweep never runs under a push. fc_rows.bin doubled with the sales behind the anchors
  (864 -> 1,832 KB every 10 min) - watch the push log line. Tests: t/hit/test_cond.py rewritten (the condition row,
  Q2 with no grade / LP red but a link / MP not a buy, the forecast hit's badge, table and inputs, No -> fraud with
  a note -> {d, st, note}, name mismatch -> "Rejected", Cancel), ut/test_phone.py (the dec stream through a fake poll:
  fraud / name mismatch / an old No / hp + dmg / a wrong token; the payload's inputs; forecast_block on a tiny model
  file; test_hit's pick, link, log entry and its skipping of flagged copies), ut/test_push.py. Deployed 2026-10-25
  ~19:25 UTC: collector.py 894e4a59 then fb656e2a (the push), hit.html 9e122544, app.js 9429782c, help.js 9e062c61;
  site build #133.
- AUCTIONS UNDER SUPPLY, FORECAST AUCTION ALERTS, THE AUTOMATIC PC INACCURACY, THE FORECAST FILTERS (2026-10-25 evening,
  round 3 stages 2b-2d; Brett: "there is an at your price, but maybe should another option for at your price auction
  ... 3 (up to $91.61) auction underneath it ... auctions shouldnt affect forecast numbers or modeling, its really
  just there for visibility and alerts ... forecast auction hits should alert my phone as well"; "when you open
  price chart for a card, you see that there are many listings with radically different values ... measure the
  variance ... set a threshold ... automatically gets flagged ... PC Inaccuracy"; "I would prefer to have some more
  filters in the forecast tab"). (1) AUCTIONS: collector.auction_supply every AUCTION_SUPPLY_EVERY_S = 1200 reads up
  to AUCTION_SUPPLY_PAGES = 4 pages (800) of raw-single auctions ending soonest (the trial's search, one call a
  page), matches each title to a card (MP / HP titles and flagged ids out) -> state["au_open"] = {t, until, read,
  rows}; au_open_live publishes the running ones as live.au_open rows [id, card, bid, ship, bids, end, title, url,
  tcond, fb, pct, photos, img]. Page: auByCard() (ended / flagged out; AU_BY_CARD reset on every live file and flag),
  fcAuctionsAt(cid, price, sup) on the Supply switches' conditions and seller bar; fcCompute rows carry au = {n, dear,
  soon}; the Supply cell's second line "N (up to $X) auctions" (span.fc-au, the tooltip explains); the summary's
  fc-aunote (how many, the read's size and time); the popup's "Auctions N . K at your price" chip (mode 'au', not
  persisted; fclAuRender draws #fcl-au above the hidden main table: ends in, Flag / State, bid, + ship, bids,
  condition, seller, photos, title; green = at your price; flagCells so an auction can be flagged - collector.au_rec
  builds its record for flag_mark). Nothing enters Supply, the odds or the plan. FORECAST AUCTION ALERTS:
  forecast_auction(cards, cfg, cid, bid, ship, iid) = the card's standard buy price T (forecast_math.levels: the
  floor, else the anchor, else PriceCharting; the plan's universe: $50-500, 6 PC sales a year, 2 years old), bid +
  ship <= T, the chance at T for the Alerts tab's hold at or over its bar (fc_minp) -> {T, p, h, sell, why, nm, lp}
  with [sell, T, net - T, ROI, max bid = (T - ship) / (1 + tax)] on the Forecast fee arithmetic (the LP side at the
  LP discount). auction_alerts: the gate's hits / leads first; what they do not qualify, and cards only the model
  prices (basis "fc"), go through forecast_auction -> kind "fcau", title "Forecast auction ends in N min . bid up to
  $X", kd "auction-forecast" (the page labels it ", forecast"), d["kd"] = "fcau" on the check screen ("Auction .
  forecast" badge, the max bid's basis named). hit_payload's side() returns blanks for a card without gate numbers;
  auction_finish prices a forecast auction's close against the max bid it was sent with. NOTE: at the standard price
  the chance is usually ~35% (buy = sell = the floor, the model's expected move alone), so with the default 50% bar
  few auctions qualify - the bar is the Alerts tab's; lower it there for more. (2) THE AUTOMATIC PC INACCURACY:
  pchist.sales_table(html) parses the card page's "Ungraded Sold Listings" table (div.completed-auctions-used >
  table > tr#ebay-N: td.date YYYY-MM-DD, td.image, td.title "[eBay] <a>TITLE</a>", td.numeric > span.js-price
  "$482.81", td.numeric.listed-price, td.thumb-down - the structure read from a live page in Brett's Chrome on
  2026-10-25; the page is server-rendered, so the worker's existing read carries it); pchist.spread(sales) over the
  sales of the last SPREAD_WINDOW_D = 90 days (SPREAD_MIN_N = 6): {n, med (cents), iqr = (q3 - q1) / median, out =
  the share outside 60-140% of the median, lo, hi, d}; extract() keeps "sl" (the last SALES_KEEP = 20 [date, cents,
  title]) and "sp" on the record (the data disk); publish_files drops "sl" from the published shard (the push is
  heavy enough), keeps "sp"; spreads_all() reads every shard. collector.pc_spread_tick every PC_SPREAD_EVERY_S = 6 h:
  a card with iqr >= PC_SPREAD_BAR (0.5 at first, 0.7 since 2026-10-26) gets gap_marks[cid] = {state "pc inaccuracy", auto 1, sp [n, iqr, med], note
  "PriceCharting's last N ungraded sales (90 days) spread +-X% around $M ($lo to $hi)...", t refreshed} - released
  from the gap hold and its per-listing PriceCharting rule down (PC_WRONG_STATES) -, withdrawn when it falls under
  the bar or the spread leaves the file; a verdict Brett gave by hand (no auto) is never touched; the distribution
  is logged each pass ("PC spread: N cards measured; iqr/median p50 .. p95; K at or over the 0.7 bar") - THE BAR WAS
  TUNED 0.5 -> 0.7 on 2026-10-26 (the scheduled check after a day of reads): 766 cards judged, iqr/median p50 0.43 /
  p75 0.65 / p90 0.85 / p95 0.99, so 0.5 flagged 43%. Checked against the collector's own eBay sold anchor (205 cards
  with 5+ comparable sales): the share 25%+ apart from PriceCharting rises with the spread (<0.3: 2%, 0.3-0.5: ~15%,
  0.5-0.6: 17%, 0.6-0.8: 32%, 0.8+: 40%; Spearman 0.39), but many wide-spread cards are vintage WOTC holos whose
  posted "ungraded" sales mix played and near-mint copies while PriceCharting's price equals eBay's anchor (Base Set
  Blastoise iqr 0.77, PC $103.99 vs anchor $104.40 on 91 sales; Team Rocket Dark Charizard 0.75, $219.99 vs $213.00).
  0.7 flags ~20% (153 of 766), 43% of the flagged eBay-anchored cards sit 25%+ from the anchor (28% at 0.5), and it
  still releases 5 of the 15 cards 30%+ apart (8 at 0.5; the other gap cards stay held for review in Flags, which is
  what a hold is for), while the per-listing PriceCharting rule stays on for twice as many cards. The measure's
  blind spot, not fixed by any bar: PriceCharting LAGGING a fast mover (research E33c) - of the 7 cards 30%+ apart that
  even 0.5 missed, 4 are 30th Celebration cards with tight posted sales and an eBay anchor 34-67% above PC (a new
  set rising faster than PC's 90-day window); a lag measure (PC's price vs the median of its own last ~30 days of
  posted sales, from the "sl" kept on the data disk) would catch those. The pages are re-read weekly for active cards,
  monthly otherwise, so the measure keeps filling in. live.alert.gap_marks carry auto + sp. Page: fgHeld lists
  the automatic verdicts apart (div.fgauto: "PriceCharting unreliable for N cards (automatic)", each with "+-X%
  around $M on n sales", widest first, 12 then "+ N more"; they are not "released" rows); the Forecast row's price
  cell says "PC unreliable" (span.fc-pcbad) with the figures. (3) THE FORECAST FILTERS (#fc-filt above the picks,
  FC_F in localStorage fc-filt): set / rarity / finish selects (fcFiltOptions fills them from the scored cards after
  the model loads), the four rank buckets, "a copy at my price" (Supply >= 1), "an auction at my price", "not held",
  "PriceCharting trusted" (no automatic verdict), floors on PC sales / yr (vol12) and eBay sales / 30 d (c.k); they
  narrow the candidates IN fcCompute (FC.filtered counts the cards left out; the summary's fc-filtnote), so the plan
  follows; Reset. Help: fc_supply (the auction line), al_fc (forecast auctions), fg (the automatic verdict), fc_filt.
  Tests: ut/test_auctions.py (auction_supply's pages / matches / flagged ids, au_open_live, forecast_auction's
  qualification and figures, a flag on an auction), ut/test_pcsales.py (the parser on the page structure, spread,
  extract, the published shard without "sl", spreads_all, pc_spread_tick's verdicts / his verdict kept / withdrawal /
  the release and the PC rule), t/pcpop/test_ui19.py (the Supply line, the n/s switch, the summary note, the popup's
  Auctions chip and table, a flag from it, the automatic verdict's word and list, the filters: options, set, not
  held, PC trusted, a bucket, remembered across a reload, Reset, auction, eBay sales), t/hit/test_cond.py. Deployed
  2026-10-25: ~20:00 UTC collector.py 42dd4393 (the auctions; its first read at 19:54 found 585 open auctions on
  known cards among the 800 ending soonest, published as live.au_open) then the page (app.js 43941d6d, style.css
  483c9198, help.js 8ac936a4, hit.html 2d0d0666; site build #134); ~20:25 UTC pchist.py b8240911 (9f2ee3e) BEFORE
  collector.py 827b7b8e (0ea7a59; the droplet restarted on both at 20:24:37 - the unit's ExecStartPre pull took the
  second commit made 20 s earlier), then the page (app.js a387247b, body.html e0b79981, style.css e5fbc3a0, help.js
  3b2b9211; site build #135). The first "PC spread:" line comes once pages have been re-read with the new parser (the
  tick at start found no spread on file; the next is 6 h later). The push after the fix: 91 s for 25.7 MB, no timeouts.
  FIRST LOOK (21:25 UTC, the shards decrypted locally - the key from the password in an env var, never a file): 13 of
  the ~52 pages read since the restart carried a spread (the parser works on the worker's pages; no "sl" leaked), but
  the widest were penny cards (a $0.06 card: 36 sales from $0.01 to $2.13, iqr/median 4.4 - eBay's price steps, not
  PriceCharting's error). So PC_SPREAD_MIN_MED = 1000 (cents): a card whose median sale is under $10 is never judged
  (an earlier automatic verdict on it is withdrawn) and the distribution line counts the cards from $10 only, naming
  the cheaper ones left out; the Flags note and help say "cards from $10". Deployed ~22:13 UTC: collector.py c2049b5e,
  app.js 8035ae29, help.js b52888dc (site build #136). The bar itself (0.5) is still to be judged from the log line.
  Round 3 is complete bar the bar-tuning note above.
- THE CARD POPUP'S BUTTONS AND ITS STAR (2026-10-25, Brett: "In the popup for forecast button and planning button in forecast
  tab, the four buttons do not work: reset, reset columns, columns, and filters ... the review button does not work. The
  trend button works. The book button does not work. Also, the star favorites button works ... however in the favorites
  tab, it gets stored as ebay raw data, when it should be stored in the forecast"). (1) Review, Book, Columns and
  Filters all open #bov, which comes BEFORE #lov in the DOM at the same z-index (50), so they opened BEHIND the popup
  (Trend uses #ov, after #lov: it worked). `#lov { z-index:45 }`. (2) openReview also finds a popup row (FCL.rows) and
  its compact row for the photos in live.plan.rows / fc_rows.bin, so Review works for a copy the 24-hour table does not
  carry; rebuildLive refreshes an open popup (a Review answered, a copy sold). The popup has no filter chips, so its
  "Filters..." button is removed after makeTable; "Reset" (the search box) and "Reset columns" were working. (3) A new
  favorite kind, fl = a listing starred on the Forecast tab: FCL_TABLE.fav = {s: 'fl', k: item id, c: card id, m:
  favMetaFl} and the Planning view's star use it; favMetaFl keeps the words (ti, u, p) plus h (the hold), c (the chance
  at its price), lo / med / hi (the net per copy) and sell (the level the sale is projected from) at that moment. The
  Favorites tab counts fl under the Forecast chip (fvCounts), the Forecast view shows "Listings starred on the Forecast
  tab" above the cards (fvRenderFl: the figures then, and Now = status + the chance at the current hold, via flRowOf =
  the 24-hour row / live.favs.rows / live.plan.rows / fc_rows.bin), the All view's note says "from: Forecast · N
  listings"; the Raw Data view does not list them. Collector: FAV_SRC accepts fl, fav_live builds a row for an fl star
  past the 24-hour table like an er star, ebay_sweep.fav_listing_ids keeps it from the prune. Help: fav, the Forecast
  README's popup paragraph, the Favorites README's Forecast view. Deployed 2026-10-25 ~00:35 UTC (ebay_sweep.py
  08328562, collector.py ba1ee177, style.css fa18c77c, help.js b12de7c0, app.js f03a1e5f), site build #126. Tests:
  t/pcpop/test_ui16.py (the z-order, Columns... from the popup, Reset / Reset columns, no Filters..., Book with the row
  marked, Review for X1 and for L1 (fc_rows.bin only), the star's fl message with the figures from the popup and from
  the plan, the Favorites chips (Forecast 2, Raw Data 0), the Forecast view's listing rows, the All view's note, the
  live confirmation with the collector's row), ut/test_fav.py (an fl star: the live block's list and row, the prune).
- THE INPUTS CARD FOLDS AWAY (2026-10-24 late, Brett: "have the your plans variable pane, on the left ... collapsible,
  so that the other side ... will enlarge, so that way, i dont have to right scroll to the right to see all of the
  column. do this for both the planning and forcast buttons"). "Hide" (button.fc-fold, #fc-fold) in the header of the
  inputs card (#fc-side, the left column of #fc-al) sets FC.fold (localStorage fc-fold): .al.fc.folded makes the grid
  one column and hides #fc-side, so #fc-main (Forecasting) or #fc-plan (Planning) takes the whole width - at 1440 px
  the Planning table fits with no sideways scroll (t/pcpop/test_ui15.py measures scrollWidth == clientWidth); the bar
  shows "Inputs" (#fc-unfold, hidden otherwise) with the settings in a few words ("$1,000 · 3 mo · 20% under",
  refreshed by fcCompute) to bring the card back. Help: fc_modes and the Forecast README. Deployed 2026-10-25 ~00:05
  UTC (body.html f2cc7e73, style.css 840b306a, app.js 7a8151bc, help.js fb167c9d), site build #125.
- THE FORECAST HISTORY TAB'S TWO FREE VARIABLES (2026-10-24 late, Brett: "would it be possible to have this as a variable
  ['Bought 20% under'] ... also if it possible to have the investment, as well as the bought under, as a variable").
  forecast_hist.py FORMAT 2: besides the 30 standard cells, every month carries its INGREDIENTS - cards {id, buy, pct,
  sup, y1, y3, y6} (the candidate cards of the plan: in the band, vol12 >= 6, age >= 24 - MIN_AGE - in ascending id;
  the buy to the cent, the rank to four decimals, the realized return per hold to four decimals or null) and tables
  {"h|bucket", "h|all"} (the month's chance tables for its regime) - plus format, m_last, free {cap [100, 1000000], disc
  [0, 0.6]} and consts.quantiles / min_vol12 / min_age / p_cap / rho; the standard cells are computed from the SAME
  rounded figures (20 of 1,740 cells changed picks against the unrounded run, the biggest by $234 of expected net), so
  the page's recomputation of a standard cell equals the file's. The file grew from 149 KB to 879 KB (47,027 candidate
  card-months); the tab fetches it once an hour. Page (app.js, the Forecast History block): FH.cap and FH.disc are any
  number (fhSet clamps to FH_FREE, localStorage fh-cap / fh-disc); two boxes (#fh-cap, #fh-disc, label.fh-in, on
  'change' - every keystroke would rerun 170 plans) beside the chips, which are presets now; with a format-2 file
  (fhFree) every cell is the page's own: fhPlan = forecast_math.plan on the month's ingredients (fcDist at the buy less
  the discount, sell = buy; the buy order by fhRound = Python's half-to-even round of p x 100, then the rank; the
  greedy allocation under share 0.2, one copy, the supply cap, the money left; a 'down' month buys nothing with the
  gate), fhCompute = the cell (fcMonteCarlo with the file's mc_n 2000 - fcCdf / fcDraw / fcDist now take fcQs(): the
  model file's quantiles, else FC_QS, the standard 5..95 grid, so the tab runs without forecast.bin -, fhActual when
  the hold is up (m + h <= m_last), the forced plan of a month with no buys), cached per "cap|disc" (12 settings, then
  cleared), run a few cells at a time between frames by fhRun with a "Running the plans for $X, bought Y% under... n of
  174" line (a $25,000 20%-under run is ~3.5 s of arithmetic; a box being typed in survives the redraw; FH.committing
  skips that on a commit so a clamped value shows). An older (format-1) file still works: the chips only, the boxes
  hidden, the settings snapped to the nearest standard. The live half (the collector's archive) exists only at the
  standard settings, so it shows the nearest archived capital (ties to the lower) and discount (>= 10% -> 20%) and says
  so. Help: the fh README (the boxes, how the page runs the replay, the nearest note), fh_replay, fh_live. Deployed
  2026-10-24 ~23:40 UTC (forecast_hist.py 2f589f79, style.css b8ca283c, help.js 162d946f, app.js 479e57a3); Forecast
  history run #3 (3m 36s, the format-2 file on the snapshots release), site build #124. Tests: t/pcpop/test_fh2.py
  (every standard preset's 174 cells equal the file's Python cells - picks, spent, expected / range / chance, actual /
  ROI / inside, the forced figures; a custom $3,000 / 15% cell against forecast_math on the same ingredients; the
  boxes, the clamp, the progress line, typing during a run, the nearest-archive note, README and help), test_ui12
  ported (the format-2 fixture t/fh2_local.json from a local run of forecast_hist.py on fc/data/hist.json; waits for
  the run). The local replay: `cd cur && SITE_PASSWORD=<any> python3 forecast_hist.py --hist-json
  /tmp/claude-0/fc/data/hist.json --catalog /tmp/claude-0/fc/data/catalog.csv --calib forecast_calib.json --out
  /tmp/claude-0/t/fh2_local.bin` (~3 minutes), decrypted with forecast.decrypt_live(blob, <the same password>).
- THE DATA FOLDER (2026-10-23 night, Brett: "save the data, because if I want you to analyze the data in the future, then
  you will have it saved and at your quick and easy disposal ... store the data from the ungraded price and the sales
  volume per month since December 2020 ... all of the data from the ebay catalog data tab ... google trend data ...
  save it in a data folder in github"). `data/` on main, four sub-folders, `data/README.md` = the dictionary (every file,
  every column, PokeViews' own descriptions as Brett pasted them). (1) `data/pokeviews/`: PokeViews' charts are
  TradingView-style canvases fed by public JSON files at storage.googleapis.com/pokeviews-prod/<feed>/<feed>.json.gz
  (found via performance.getEntriesByType('resource') in his Chrome; the page fetches them from the browser, so the
  sandbox cannot - the egress allowlist refuses the host). Feeds: top100_index, top250_index (+ constituents_table,
  series_composition), bull_bear_indicator (= Hot & Cold), mms (Market Momentum), new_highs_lows, asset_comparison (+
  asset_correlation/correlation_matrix), trend_exhaustion (= Trend Extension), pc_era_index, pc_series_index (+
  constituents), pc_set_index_<series slug> x 15 (+ constituents; slug = lower, & -> and, spaces -> _, hyphens kept:
  "e-card"). data_archive.py writes every column of every feed to CSV (gzipped over 1.5 MB), one row per day (or per
  day x series / set), plus manifest.json. Checked against the charts: every Top 100 right-axis label equals the feed's
  last row and the 30-day EMA recomputes from index_value to 6e-7; the Hot & Cold page shows the `gauge` column, not
  `display_score`. (2) `data/pricecharting/`: pc_monthly_<year>.csv.gz (card_id, month, price $, sales) from the live
  branch's pc/ shards - 2,309,526 card-months, 2020-12..2026-10, 43,955 cards - split by year so a monthly refresh
  rewrites ~2 MB, not 10; cards.csv.gz from the newest snapshot. (3) `data/ebay/catalog/<date>.csv.gz` daily (~385 KB:
  every live.cards scalar, tr.* flattened, today's rollup cell, names from the snapshot) and `daily_rollup.csv.gz`
  monthly (card, date, sales, sold totals, 7-day median, cheapest ask, new listings). (4) `data/google_trends/`: Brett's
  five Google Trends exports for "pokemon cards" (web from 2004, image / news / shopping / YouTube from 2008, each 0-100
  on its own peak) + pokemon_cards_interest.csv side by side - manual, he downloads them. THE WORKFLOW runs daily 10:41
  UTC (+ dispatch with full = true; the 2nd of the month is full) on GitHub's machine - it can reach the feeds, the live
  branch and the snapshot release, decrypts with SITE_PASSWORD, and `git push`es to main with the GITHUB_TOKEN (rebase
  and retry when main moved). First run 2026-10-23 22:44 UTC: 25 s, ~17 MB. Growth: ~140 MB/yr of daily eBay files +
  ~25 MB/yr of panel rewrites - watch `git count-objects -vH`; move old daily files to a release if it ever matters.
  FROM THE SANDBOX: `git fetch --depth 1 origin main && git archive FETCH_HEAD data | tar -x -C <dir>` - the whole folder
  in seconds; pandas reads the .csv.gz directly. HOW IT GOT THERE (the routes, for next time): no push access from the
  sandbox (add_repo: "link your GitHub account"), so text files <= ~40 KB went through the connector's push_files (byte-
  identical, verified by blob sha - the only change was a trailing newline on files that lacked one), the workflow file
  through the editor, and every big or binary file through the workflow itself. That division is the rule now: data is
  built on GitHub, never typed through a tool call.
- THE DATA FOLDER, ROUND 2: GRADED DATA (2026-10-26, Brett: "could you add all of that data [the PriceCharting CSV columns the
  site does not use] to the /data file on github, as well as the 'grading' opportunity heat map data, as well as the graded
  index graph data from pokeviews? along with a description of what it so that you know, for when we analyze the data in
  the future ... dont add the data to the website though"). Nothing on the site changed. (1) POKEVIEWS: six more feeds in
  data_archive.FEEDS, found the old way (performance.getEntriesByType('resource') on pokeviews.com/graded_index and
  /grading_opportunity in his Chrome): graded_index/graded_index(.json.gz) (Top 250 Graded, PSA 10, daily from
  2022-01-01, index base 100, change_*_pct in PERCENT) + _constituents_table (250) + _series_composition;
  graded_index_by_era/graded_index_by_era (4 eras x daily; returns are FRACTIONS) + _constituents_table (200);
  grading/grading_opportunity (the 96-cell heatmap: raw_price_bucket x ratio_bucket, one card each, ungraded and PSA 10
  price, ratio, grading_profit = psa10 - raw - $25, annual PSA 10 sales, date). The heatmap feed only ever holds today,
  so SNAPSHOT_FEEDS + keep_history() add each run's rows to pokeviews/grading_opportunity_history.csv (the same day
  replaced, registered in the manifest so the stale-file sweep keeps it). Checked against the page: era ranks 1647.53 /
  890.70 / 838.71 / 566.57, Top 250 Graded 673.78, 30-day returns = return_30d x 100; the heatmap's prices equal that
  day's snapshot loose-price / manual-only-price. (2) PRICECHARTING, EVERY COLUMN: pc_daily() writes
  data/pricecharting/daily/ from the pc_catalog snapshots (2026-09-28 on): full_<date>.csv.gz on each month's first
  snapshot day (every column of the download, prices in dollars; ~1.6 MB), changes_<date>.csv.gz otherwise (date,
  card_id, status changed / new / removed, the card's 18 numbers; 5-13K cards a day, ~0.25 MB). Columns for a card
  (PriceCharting's API mapping): loose = ungraded, cib = 7/7.5, new = 8/8.5, graded = 9, box-only = 9.5, manual-only =
  PSA 10, bgs-10, condition-17 = CGC 10, condition-18 = SGC 10, retail-{loose,cib,new}-{buy,sell} = PriceCharting's
  suggested dealer buy / sell, sales-volume; gamestop-*, upc, asin, epid always empty. Growth ~9 MB a month (~110 MB a
  year, beside the eBay files' ~140) - watch it. The workflow's snapshot step now downloads the newest snapshot + the last
  archived day's + every later day (all 29 on the first run). Checked locally on all 29 snapshots: full + changes
  rebuild every day exactly (README's pc_day()). data/README.md describes every new file and column and carries
  PokeViews' own text for the Graded Indexes and Grading Opportunity (Brett pasted it). Deployed 2026-10-26 ~21:00 UTC:
  data_archive.py 2cdc2adc, .github/workflows/data_archive.yml 146ce7ec, data/README.md 7218f3ba. Data archive run #5
  (dispatch, daily mode, 1 min 28 s) committed 547cae1: all 29 daily files (byte-identical to the local run that was
  checked), the six feeds (graded_index 1,759 rows, graded_index_by_era 7,036, heatmap 96 + its history from 2026-10-25).
- THE GRADED DATA ON THE CARD PAGES (2026-10-26/27, Brett: "So how did Poke Views get the grading index ... are you sure
  there's no other sources ... to get PSA or CGC data" -> "Yes, please do"). PokeViews' graded indexes are PriceCharting's
  PSA 10 prices (their methodology: "non-PSA graded cards" excluded, "based on PriceCharting data"). What a card page
  carries, read in Brett's Chrome on 2026-10-26 (Base Set Charizard 630417, Mega Charizard X ex 11069001): chart_data =
  {used, cib, new, graded, boxonly, manualonly} monthly lines (ungraded, 7, 8, 9, 9.5, PSA 10; 71 points); volume_data =
  {volume: [...]} ONE series - the bars are every grade summed, there are NO per-grade monthly counts; VGPC.pop_data =
  {"psa": [grade 1..10], "cgc": [grade 1..10]} (the population report; also on anonymous reads); and a sold-listings
  table per grade: select#completed-auctions-condition options "completed-auctions-<key>" -> "PSA 10 (30)" (keys: used
  = Ungraded (up to 60: 30 eBay + 30 TCGplayer), manual-only = PSA 10, grade-seventeen = CGC 10, grade-nineteen = CGC 10
  Prist., loose-and-box = BGS 10, grade-twenty = BGS 10 Black, grade-eighteen = SGC 10, grade-twenty-one = TAG 10,
  grade-twenty-two = ACE 10, box-only = Grade 9.5, graded = 9, new = 8, cib = 7, grade-six .. grade-three,
  box-and-manual = 2, loose-and-manual = 1), each div class="completed-auctions-<key>" style=... > table.hoverable-rows
  > tbody > tr id="<source>-<id>" (ebay / goldin / pwcc / heritage / tcgplayer): td.date, td.image, td.title, td.numeric
  (a best offer: span.js-price title="best offer accepted price" first, then the list price), td.numeric.listed-price,
  td.thumb-down. AT MOST 30 ROWS PER GRADE: the hot card's PSA 10 table spanned 1 day, its CGC 10 two months. Titles name
  the grader for the blended grade tables (all but 2 of 318 rows); some rows are filed under the wrong card (a
  Celebrations Classic Collection reprint in the original Charizard's CGC 10 table) - filter on titles. PriceCharting's
  download's non-PSA 10 prices are mostly FORMULAS (2026-10-26, 21,342 cards with PSA 10 >= $50): BGS 10 = 1.30 x PSA 10
  for 97%, SGC 10 = 0.60 x for 93%, CGC 10 = 0.40 x for 50%. THE COLLECTOR NOW KEEPS IT (pchist, same page read, no eBay
  call): extract() adds rec["g"] = {g7, g8, g9, g95, psa10} (cents per month on the record's months, a line with no price
  left out; graded_series), rec["pop"] (pop_report), the graded sold listings (graded_tables: the 10s with the grader
  from the label - "10P" = CGC 10 Pristine, "10B" = BGS 10 Black - and grades 7/8/9/9.5 with the grader read off the title
  (grader_of: PSA CGC BGS/BECKETT SGC TAG ACE AGS PCG ...); every grade kept since 2026-11-03 (GS_MIN_GRADE 1, was 7 - see
  GRADES 1-6 below); rows [row id, date, cents,
  grade, grader, best offer, title70]), rec["gv"] = GRADED_VERSION 1 and rec["gdue"] = graded_due(): a full (30-row) table
  spanning under ~10 days asks for the next read after 70% of its span (1-6 days; stale() takes min(normal refresh,
  gdue)). file() -> keep_graded(): merges the sales with the card's file in <store>/gs/<card id % 1000>.json.gz (dedupe by
  row id, newest first, GS_KEEP_D 400 days, GS_KEEP_N 1,500), queues the rows not seen before (_gq + pcg_queue.jsonl,
  reloaded at start); a read without the graded parse keeps the old graded fields. pc_plan asks stale(want_graded=True):
  every record without gv is re-read once - a full pass over the ~44,000 pages at one page every 2 s (~1 day from
  2026-10-27). PUBLISHING: pc/<shard>.bin (the page's) is unchanged (PAGE_DROP keeps sl / gs / g / pop / gv / gdue off it);
  the graded lines + population go out as pcgh/<shard>.bin ({m0, g, pop, t} per card with any; publish_graded_hist,
  every PCGH_PUBLISH_S = 6 h - not with the 10-minute shard publish, which would push ~20 MB every ten minutes during the
  pass); the new sales go out as pcg/<YYYYmmdd-HHMMSS>.bin chunks ({cols: GS_COLS, rows}) written straight into the live
  checkout by write_graded_chunk (the next publish commits them; chunks older than PCG_KEEP_D 10 days dropped). Log:
  "PriceCharting graded: ..." hourly (pchist.graded_summary: cards read with the graded parser, re-read early, today's
  new graded sales by grade, queue) and on each chunk. THE ARCHIVE: data_archive.pc_graded (daily, after pc_daily):
  pcg chunks -> data/pricecharting/graded_sales/graded_sales_<YYYY-MM>.csv.gz by sale month (card_id, date, grade, grader,
  price, best_offer, source, row_id, title; dedupe on card_id + row_id); pcgh -> pop/pop_<YYYY-MM>.csv.gz (card_id,
  read_date, psa_1..10, cgc_1..10; the month's file rewritten daily); full runs -> pc_graded_monthly_<year>.csv.gz
  (card_id, month, grade_7, grade_8, grade_9, grade_9_5, psa_10). The workflow fetch step adds pcg / pcgh when the live
  branch has them. data/README.md documents all three and the formula finding. COUNTS UNDERCOUNT BUSY GRADES (30 rows
  per table between reads); prices are fine. NEXT (promised to Brett): once the pass is through, run the archive with
  full = true and test the Forecast's ranking / chance table / reinvesting simulation on PSA 10 and grade 9 history
  (data/research, round 3) - does it pick slabs that beat the graded average? Tests: ut/test_graded.py (a page built on
  the live structure: tables, best offer, Goldin / PWCC / Heritage rows, labels, pop, series, due, merge / dedupe /
  retention / queue / restart, stale, pcgh, chunk), ut/test_archive_graded.py.
  FIX 2026-10-27 03:31 (pchist GRADED_VERSION 2): the grader was read off the 70-character cut title - the first two
  chunks (25,785 rows on 278 cards) had 11% of the rows without one. Now grader_of() reads the whole title, _plain()
  also strips a trailing "[eBay]" (18% of the titles), and keep_graded() mends a filed row without a grader when a re-read
  names one and queues it again (data_archive keeps the later copy: drop_duplicates keep="last"); the v1 cards are
  re-read during the pass. First chunk after the fix: 12 of 8,856 rows without a grader.
- THE DATA FOLDER MOVED TO THE PRIVATE REPO driftcodedev/card-data (2026-10-27). biotech-catelog is PUBLIC (verified signed
  out; it has to be: the page loads its live files from raw.githubusercontent.com), so data/ - PriceCharting's prices,
  graded sales, pop, PokeViews' feeds, the eBay figures, the research - was readable by anyone, against PriceCharting's
  terms ("not for external display or redistribution"; internal business use needs a current Legendary subscription).
  Brett created card-data (private, made in his Chrome) and a fine-grained token on card-data only (Contents read and
  write), stored as the Actions secret DATA_REPO_TOKEN in biotech-catelog. data_archive.yml checks card-data out at
  ./card-data (actions/checkout, repository: driftcodedev/card-data, token: DATA_REPO_TOKEN), runs data_archive.py --out
  card-data/data and pushes there; its first run copied the old data/ over, then git rm'd data/ here. research.yml runs
  in card-data/data/research/scripts and pushes the results there. Same layout (data/...), so every path in
  data/README.md and the research scripts holds. The old files are still in this repo's git HISTORY (scrubbing them
  means rewriting main, which would break the droplet's --ff-only pull - not done). Anything bought later (Card Hedge,
  GemRate, PokemonPriceTracker...) goes to card-data only. PokemonPriceTracker's licensing forbids subscribing for a
  month to bulk-download history and cancelling ("not a bulk sweep of the catalogue on your way out the door").
- THE GRADED VIEW ON THE PRICECHARTING TAB, AND THE CARD LADDER PIPELINE (2026-10-27/28, Brett: "an option to toggle to
  only show graded cards, and one that only shows raw cards ... If I deselect both, then price chart populates the list
  to include both"; "read the barcode from the picture ... compare against tcg player ... then the bracketed portion of
  the pricechart name"; "try to get cgc barcode link access a different way ... its important"). THE PAGE:
  page/graded.js + page/graded_help.js (stitched after help.js; app.js only got `root: '#pcv-raw'` on TABLES.pc, because
  makeTable binds `root + ' th[data-k]'` and the new tables live inside #p-pc too). body.html: the mode bar #gmode (Only
  show raw / Only show graded, one or the other, neither = both; Grading popup = grade x grader ticks, localStorage
  pcg-grades, default PSA 10 / PSA 9 / CGC 10 / CGC 10 Pristine), #pcv-raw (the old table), #pcv-g (graded, store pcg),
  #pcv-a (raw + graded, store pca; a card's graded rows sort under its raw row: order key ord*64 + 1 + grade index), the
  Trend popup #gov (PC and CL lines, three at most, gtr-sel / gtr-src / gtr-zoom). One row per card x grade; rows with
  neither a price nor a sale on either side are dropped. Renamed headers: PC Set / PC Card Name / PC Set/Card No. / PC
  Release, PC Graded (latest) (PriceCharting's price where it names the grader - PSA 10 - else the median of the sales
  of that exact grade and grader it recorded, 90 days else a year, >= 3, marked *; its CGC 10 is often 0.40 x PSA 10,
  detected and replaced), $eBay Anchor, eBay to PC Difference, PSA Trend; new CL columns from the Card Ladder profile;
  GemRate columns (graded this month, number graded, sales : graded ratio) show - until GemRate data exists; eBay
  columns show - (the collector follows raw listings only). A renamed header now renames its filter chip on every tab
  (grSyncChips wraps applyNames). Review popup (PriceCharting beside Card Ladder, Same / Not the same, Flag with a
  reason) answers go to localStorage gmarks and out through alSend as type 'gmark'; the collector keeps them and the site
  workflow files them into card-data/data/ids/marks.csv (see THE PAGE'S ANSWERS below).
  THE DATA: graded_site.py, run by the site workflow after staticrypt (card-data checked out sparse with
  DATA_REPO_TOKEN; continue-on-error), joins card-data/data/ids/card_ids.csv + data/cardladder/profiles/*.jsonl.gz with
  PriceCharting's prices (pricecharting.csv), graded sold listings (data/pricecharting/graded_sales), population
  (data/pricecharting/pop) and the daily snapshots (Δ7d etc. on the grade's PriceCharting price), and writes
  public/graded.bin + public/gtrend/s<n>.bin (HKEY; 300 cards a trend file, cards[id].sh). PriceCharting's tables show
  only the latest 30 sales a grade, so "PC sales (last mo)" is - when the recorded sales do not reach back to the start
  of last month.
  THE READS (Brett's Chrome, 8 pm - 7 am Eastern only, first ten of each stage at half speed, every stage stops itself
  at the first warning page, non-200 answer, toast or sign-in): (1) PriceCharting tab: /game/<id> fetched same-origin,
  the graded-sale photos (i.ebayimg.com allows CORS) scanned with Chrome's BarcodeDetector -> PSA certs (ITF 8 digits,
  code_128 8-9, QR psacard.com/cert/<n>) and CGC certs (code_128 10 digits, or 13 starting 1401), 12 s a card. (2) PSA
  tab: /cert/<n>/psa (server-rendered dt/dd: Item Grade, Year, Brand/Title, Subject, Card Number, Variety/Pedigree; the
  spec from the a[href*="/spec/psa/"] link - the spec page itself needs a PSA login, so the cert page is the public
  link), 15 s, two certs a card when they agree. PSA ANSWERED 403 TO THESE ON 2026-10-28: do not retry PSA's site; PSA
  certs now go through Card Ladder's cert lookup (graderInput 'psa' -> profileId psa-<spec> and PSA's label, which
  build_ids.py turns into a psa_pages entry). (1b) the slab pass: one cert per grade x grader from the PriceCharting
  page's grade tables ("Grade 7/8/9/9.5", "PSA 10", "CGC 10" ...) -> cards[id].certs {grade key: cert} and .imgs, so the
  ID column shows a slab OF THAT GRADE and the Review popup that slab's photo (Brett, row 14: "all of the cgc have same
  id ... the id between psa and cgc is different" - the first version used one card-level cert).
  (3) Card Ladder tab: CGC certs through Card Ladder's own "Enter Graded Card Cert" (the global modal
  'collection-edit-card-modal' -> its child with addCardFromCert, graderInput 'cgc'; the callable
  httpbuildcollectioncard returns profileId cgc-<n>, grade, CGC's set/player/number; closeModal, NEVER submit - nothing
  is saved), and profile reads (router.push('/profiles/psa-<spec>') -> matched-<spec>; the 'profile-profile' component's
  $data.profile: graders with population and CL value per grade, and every sale - kept as monthly [n, average, auction /
  best offer / fixed counts] per grade plus the eBay items of the last 120 days, 60 a grade), 15 s. CGC's own site
  (cgccards.com certlookup) sits behind a Cloudflare check: never automated.
  THE HAND-OFF: a tab cannot write to GitHub and the sandbox reaches neither ntfy nor the tabs, so the Card Ladder tab
  gzips + AES-GCM-encrypts each batch of records (key and channel in card-data tools/clingest/transport.json - the repo
  is private and already holds the data) and PUTs it as an attachment to ntfy (2 MB a file, attachments kept 3 h, 250
  messages a day per address on ntfy.sh - batch, never one message a card). card-data's "Card Ladder ingest" workflow
  (hourly at :07 + dispatch) runs tools/clingest/cl_ingest.py (decrypt, append data/cardladder/profiles|matches/
  cl_<day>.jsonl.gz, ack the batch ids on <channel>-ack; the browser re-sends unacknowledged batches after 3 h) and
  tools/clingest/build_ids.py (status per card: confirmed when a PSA or CGC slab of the card - barcode -> cert -> label
  passes cardmatch.structure against PriceCharting's name / set / number / [brackets] - names the profile's own spec /
  CGC number, or >= 3 of PriceCharting's recent sold listings are the profile's own sales (and a quarter of them: eBay
  item ids are unique, so this is the strongest check; Umbreon VMAX TG23 shared 81 of 86); likely / review / no_match
  otherwise) -> data/ids/card_ids.csv. Not counted against a match: a slab whose label is in another language, carries
  another card number (other digits; SWSH141 = 141) or another number and name (a sale PriceCharting filed under the
  wrong card - noted), Master Ball / Poke Ball vs Card Ladder's "Reverse", a CGC slab on a separate CGC-only profile
  (Card Ladder keeps some cards' CGC slabs apart; recorded as the CGC id), and number / set / name spelling differences
  (SWSH141 vs 141, "_____'s Pikachu") when >= half of PriceCharting's sales are the profile's. The CL Rarity/Finish
  column: see THE GRADED VIEW'S COLUMNS below. THE HOURLY SCHEDULE DID NOT FIRE ON ITS FIRST NIGHT: after a reading session dispatch "Card Ladder ingest"
  by hand (then the site workflow), since ntfy keeps attachments only 3 hours.
  THE FIRST 100 (2026-10-27/28): 98 had PSA certs in the photos, 86 CGC; 93 confirmed, 7 review (variant words: League
  Season 4, Shining Legends Pin Collection / Cosmos, Prerelease, Sea & Sky Premium Collection, a CGC copyright line, a
  Topps Chrome "stamped", and Charizard #4 Celebrations matched to the Ultra-Premium Collection profile - 13 of 122
  sales shared), 1 no_match (no slab photos). About 67 s a card over all stages; Card Ladder's cert lookup slowed from
  ~5 s to ~40 s median through the night; profile reads 3-4 s.
  Reading large text out of a tab: put it in localStorage, open a same-origin static URL (e.g.
  app.cardladder.com/favicon.ico) in a second tab, write it into a <pre> and read it with get_page_text (the JavaScript
  tool returns only ~1 KB; blob: URLs cannot be opened).
- THE GRADED VIEW'S COLUMNS, WORD BUTTONS AND DICTIONARY (2026-10-28, Brett: "pc data has to come from pc or tcg link
  that embeds pc. cl has to come from cl. if something is not there, then it should none"). Each side shows only its own
  source; missing = "none". Illustrator: PC = the "Artist" on TCGplayer's product page (tcg_details.py, below; "not
  read" until read, "none" when TCGplayer shows none), CL "none" (Card Ladder does not record it). PC Set/Card No. = TCGplayer's number (TCGCSV extendedData Number, kept only when it
  matches PriceCharting's; cardfacts.tcg_facts -> tcg_facts.json.gz, written by build_catalog.py, read by graded_site.py)
  else PriceCharting's; CL Set/Card No. = the profile's number + the total from Card Ladder's CGC cert lookup, else
  "49/none". Rarity/Finish = "rarity · finish[ · special]", "none" where a side says nothing: PC rarity = TCGplayer's,
  else the dictionary words in PriceCharting's [brackets]; PC finish = brackets, else TCGplayer's printings (only
  Holofoil -> Holo, only Normal -> Non-Holo); CL = dictionary words in Card Ladder's variation, subject, set and its cert
  lookups' labels. Series / Era: one column each, blank unless a side's text names one (set strings also match the
  set-only short names EX, SM, SWSH, Base, Gym ...; "A ≠ B" when the sides disagree) - UNTIL 2026-11-20: the two
  columns are Card Ladder's alone now, see SERIES AND ERA FROM CARD LADDER below. The ratio column is gone. The four
  new columns went in with makeTable cfg.inserted {v: 2, at: 14, n: 4}, so Brett's saved order / hidden / widths stay on
  the same columns (tested on his real layout). Review popup: a top bar (Trend, Number graded last month, PC to CL %),
  then both sides: release, set, name, card / set number, rarity · finish, illustrator, series, era, sales, price, cert
  (PC: the slab of this grade from a PriceCharting photo; CL: the cert Card Ladder's lookup tied to the card) - certs
  link to psacard.com/cert/<n>/psa and cgccards.com/certlookup/<n>/ (Brett signs in there); red = the sides disagree,
  amber = one side says nothing.
  WORD BUTTONS (#gm-terms, graded.js grOpenTerms): Rarity, Finish, Special (1st Edition, Shadowless, stamps ...),
  Series, Era, Unidentified, each with its term count; the popup lists every term with PC x / CL x / catalog x counts
  and where it was read, a "(none)" row, every term toggleable (untick = hide those cards), any / all inside a button,
  side either / PC / CL / both agree, and all / any across buttons (localStorage gterms). Unidentified = bracket /
  variation phrases the dictionary does not know (the whole phrase), for Brett to sort.
  THE DICTIONARY: card-data/data/dictionary/terms.csv (term, same_as, category Rarity / Finish / Special / Series / Era /
  Meaningless / Unidentified, confidence confirmed / likely / uncertain, basis, where any / set / exact, note, changed),
  sets.csv (set -> series / era, the open card database's id, release, printed total) and README.md; seeded from
  PokeViews' filter lists, the open Pokemon TCG card database, DexTCG and Bulbapedia; Gym and Base fold into Original
  (Brett). graded_terms.py matches: lowercase, é -> e, ☆ -> star, & -> and, longest match wins; a "?" after a term on
  the page = not confirmed. Each build writes card-data/data/dictionary/term_counts.csv and data/ids/field_checks.csv
  (number, total, rarity, finish, special, series, era, release, illustrator: match / mismatch / pc_none / cl_none /
  both_none / not_read) and the site workflow commits them back.
  THE PAGE'S ANSWERS (2026-10-28, built the same day): every word-button row has a Sort control (the word - for an
  Unidentified phrase its unknown words, editable -, the category Rarity / Finish / Special / Series / Era /
  Meaningless / Unsorted, "same as" another word with suggestions from doc.canon, where it may match, a note). Saved in
  localStorage gtdec (echoed as a tag until graded.bin's dect passes it) and sent as type 'gterm'; Review answers go as
  'gmark'. The collector (gmark_set / gterm_set) keeps the newest per card x grade / per word in v["gmarks"] /
  v["gterms"] and publishes live/graded_marks.bin (live key) at once after an answer and every 6 h. The site workflow
  (step "The graded view's answers ...") runs graded_answers.py before graded_site.py: marks merged into
  ids/marks.csv (newest per card x grade), each NEW word decision applied once to dictionary/terms.csv (confirmed,
  basis "Brett (site)") and logged in dictionary/decisions.csv - the log is the guard, so a hand edit of terms.csv is
  never overwritten by an old decision. The save step commits marks.csv, terms.csv, decisions.csv, details.csv,
  term_counts.csv and field_checks.csv. A sorted word takes effect at the next site build (daily 10:00 UTC, or a
  dispatch).
  TCGPLAYER ARTIST: TCGplayer's product page fills its details box from mp-search-api.tcgplayer.com/v1/product/<id>/
  details (formattedAttributes.Artist; found 2026-10-28 in Brett's Chrome: Alakazam 42346 = Ken Sugimori). The site
  workflow's step "TCGplayer product pages ..." runs tcg_details.py: the graded view's tcgplayer_ids not on file, at
  most 400 a run, one every 1.5 s, an honest user agent, cached forever in card-data/data/tcgplayer/details.csv
  (tcgplayer_id, status ok / gone / error, artist, number, rarity, product, set, read). Any 401 / 403 / 429 / 5xx or a
  non-JSON answer STOPS the run - nothing retried or disguised; the rest stay "not read". graded_terms.pc_side uses
  the artist only when that product's number matches PriceCharting's.
  NUMBER GRADED: the pop month files (data_archive.py) now keep each card's first and latest read of the month (they
  kept only the latest), so last month's count = month-end population minus the month before; until two reads exist
  the popup says "not yet".
  THE AUTH COLUMNS AND THE CERT LOOKUPS (2026-10-29, Brett: "the cgc and psa should be one column but of course, the
  rows will be specific to either psa or cgc ... "Auth Set" or "Auth Name""; "we should add that data to /data folder
  for safe keeping. in fact we might as well add all of the psa data to /data"). A third side beside PC and CL: what
  the GRADER says. Columns (graded.js row 56-66, after CL Release; Auth Illustrator after CL Illustrator; layout
  versions v3 / v4 keep Brett's saved order): Auth Name, Set, Set/Card No. (graders print no set size: "1/none"),
  Rarity/Finish, Release, Language (graders write it only for non-English cards, so none written = English), Grade,
  Label, Pop, Pop Higher, Illustrator (always none - PSA and CGC do not record it); "PSA or CGC ID" was renamed Auth
  Cert (same cert, the slab the lookups read). Cell words: not read (cert known, not looked up yet), none (no slab of
  this card for this grader), not found, not given (the source does not carry it). Series / Era take Auth as a third
  source ("Original ≠ Neo"); the word buttons' Side has Auth and "all agree" (key 'both'); Review has a third panel.
  SOURCES, each kept in its own card-data folder by cert_lookups.py (site workflow step "Cert lookups", before the
  graded view; a source without its secret is skipped): PSA's Public API (secret PSA_API_TOKEN, Brett's PSA login,
  GET api.psacard.com/publicapi/cert/GetByCertNumber/<cert>, "Authorization: bearer") -> data/psa/raw/<YYYY-MM>.jsonl.gz
  (every response as sent), certs.csv (PSA's record per cert: spec_id, year, brand, card_number, subject, variety,
  label_type, grade_description, total_population, population_higher ...), pop_history.csv (a row whenever a cert's
  population numbers change - the growth history); Card Hedge (secret CARDHEDGE_API_KEY, POST
  api.cardhedger.com/v1/cards/details-by-certs {certs, grader}, X-API-Key) -> data/cardhedge/raw, certs.csv (the cert
  as GemRate records it: grade + ONE description line; Card Hedge's own matched card: player, set, number, variant,
  image; card_source gemrate_id = direct ID link, card_match = AI guess from the description with match_confidence),
  check.csv (Card Hedge's card vs our PC <-> CL match and vs the description: the accuracy check Brett asked for before
  scanning slabs with his phone). WHAT CARD HEDGE DOES NOT GIVE (its API docs, read 2026-10-29): no PSA label type, no
  population - population-by-cert needs an Enterprise key AND the customer's own GemRate contract (403 otherwise). So
  a PSA row's Auth comes from PSA's record when there is one (graded_site.auth_rec), else from GemRate's description
  (graded_terms.parse_description: "1999 Pokemon Game #1 Alakazam-Holo" -> year, set, number, name); CGC rows only
  from Card Hedge. PSA's spec number (in PSA's record, not in Card Hedge's) is the exact link for Brett's
  scan-a-slab plan: Card Ladder profiles are psa-<spec> / matched-<spec>, and ids/card_ids.csv maps 99 of 101 specs to
  PC cards. LIMITS: Card Hedge base tier 10 requests/min and 5,000/day, ONE UNIT PER CERT even in a batch, 1,000
  first-time cert lookups/day (cached certs are free of that), a batch that does not fit is refused whole - so batches
  of 10, one per UTC minute, at most CH_MINUTES (15) a run, stop on 401/403/5xx/quota; failures re-read after a week.
  PSA's API: a daily cap for free use, PSA_MAX (100) a run, stop on 401/403/429/500 (500 = bad token per PSA's docs);
  PSA records re-read after 30 days for the population. GemRate's own API (api.gemrate.com, key on request, price not
  published) has cert lookups for PSA/CGC/BGS/SGC WITH population and population history - the option for CGC Pop and
  the "Graded This Past Month" columns if Brett buys it.
  PC GRADED / CL GRADED ARE LAST MONTH'S PRICE (2026-10-29, Brett: "i thought those were suppose to be grade for last
  month. not most recent sale"; "is cl the median as well" - no: Card Ladder gives the monthly AVERAGE and count, not
  each sale). So both are averages: CL = Card Ladder's average of last month's sales of the grade (row x[9]); PC = the
  average of last month's sales of that grade AND grader PriceCharting recorded (row x[18] = [avg, n, "sales"]), else
  its monthly chart value ("chart" for PSA 10, "chart_mixed" for 9 / 9.5 / 8 / 7, which blend graders - marked *).
  PC to CL % compares the two. Today's figures (PriceCharting's price, Card Ladder's value) are in the hovers (r[67],
  r[68]) and in Review.
  SPECIAL: SILENCE COUNTS (2026-10-29, Brett: "u can do #8"; found on Charizard #4 Celebrations PSA 10, PC $500 vs CL
  $17,682: Card Ladder's profile is the Celebrations Ultra-Premium Collection metal Charizard). graded_terms.compare
  marks a Special word that only one side names as a MISMATCH (not pc_none / cl_none) - the silent side is the regular
  printing; DEFAULT_SPECIAL (Unlimited) counts as silence. The PC set name now contributes Special words too (CL's set
  names always did). graded.js reds the CL Rarity/Finish cell on it. On the 100 matched cards it flagged 4 rows
  (Charizard UPC, Latias SWSH171 Prerelease, Pichu League, Rapidash Pokemon Center), 3 already "review"; the 7 other
  former pc_none were Unlimited only. "Ultra Premium Collection" and "Metal" are Special in terms.csv (Brett).
  ROUND 5 (2026-10-29, Brett: "why havent u done this yet"): (1) Auth Pop / Auth Pop Higher REMOVED (Card Hedge needs
  Enterprise + a GemRate contract for population; layout versions v5 / v6 drop them from saved orders; the data fields
  stay null in the row). (2) PC Graded (last month) = the HODGES-LEHMANN estimate (graded_site.hodges_lehmann: median
  of the Walsh averages) of last month's recorded sales of the grade + grader (pc1 source "hl"), else the chart value;
  the Trend's PC-sales points (tr["ps"]) use it too. CL stays Card Ladder's monthly AVERAGE - switching CL waits until
  Card Ladder's single sales are saved and the read is timed (Brett: "it will have to be tested in the future but not
  now"). (3) pchist.graded_due: a full graded table (30 rows) is re-read after 70% of its span whenever that beats the
  normal refresh (GDUE_MAX_D = REFRESH_OTHER_D = 30; it was 7, so tables spanning 10-43 days on cards without eBay data
  waited a month and lost sales - Charizard #4 Celebrations had only October's 30 PSA 10 sales). The new due dates
  take effect as cards are re-read (within a month); the reader's pace (30 pages a minute) has room. (4) Unsure matches:
  a row whose card_ids.csv status is "review" and that Brett has not answered is tinted (rowClass grunsure) with an
  "unsure match" tag - "review" only means a person should check it (Brett did not know what it meant). (5) The graded
  Flag is its OWN thing (Brett: "should have its own flag button that is separate from the other tabs. i dont want it
  to combine its flags with the other flags"): the Flag column opens a reason menu (grFlagPop, #gflpop); it no longer
  opens Review, no longer sets v = 0, and Review has no flag box (only a note when the row is flagged); the "⚑ Flags (n)"
  button beside the word buttons shows only flagged rows (GFLAGONLY, localStorage gflagonly). Still sent as 'gmark'
  (reason, note; v unchanged) and filed in ids/marks.csv - never in the eBay Flags archive. (6) Every word button's list
  and the Grading list have a search box and Select all / Deselect all at the top (acting on the rows shown). (7) The
  line under the tabs (#meta-pc) describes the graded data in the graded and both views (grMeta: built date, graded
  rows, cards matched to Card Ladder, the raw total) and goes back to the PriceCharting line in the raw view (Brett: "it
  says 43 thousand cards but only see 1000 graded so far" - graded rows exist only for cards matched to Card Ladder).
  (8) Grading, the word buttons and Flags are hold-and-drag reorderable like the filter chips (data-mv keys, order in
  localStorage gm-order, gmOrder() slots in buttons a saved order lacks); the live #gm-grades node is lifted out before
  #gm-terms is redrawn and put back into its slot, so its click listener survives; the click that ends a drag opens
  nothing.
  (9) Review's CL cert (2026-10-29, Brett: "the cl cert id often times doesnt match the pc cert id with respect to the
  grade ... its confusing"): Card Ladder needed ONE slab to find a card's page (card_ids.csv psa_cert / cgc_cert, always
  one of PriceCharting's photo slabs, of one grade), so on the 100 cards it matched the row's PC cert on 152 rows and
  differed on 570. Prices were never affected (all 503 CL last-month prices = Card Ladder's own sales of the row's
  grade). The CL cert now shows only on its own grade's row; other rows say "no <grade> slab looked up" and name the
  slab the page was found with. Looking up every grade's slab on Card Ladder (~1,000 lookups for 100 cards) waits for
  the next Card Ladder run.
  (10) PC GRADE AND CL GRADE (2026-10-29, Brett: "we should have two grade columns ... CL grade and PC grade"; "the
  grade for CL is derived from the CL website"; "The grade of a PSA 7 should not match the grade of a PSA 10, nor should
  the price ... This problem must be avoided in the future"; the picture, its cert and its link too). Each row's doc
  entry x[20] = [PC grade, where from, CL grade, where from] (graded_site.pc_grade / cl_grade): CL = Card Ladder's own
  label on the card's page ("CGC 10 Pristine"), or a grade it recorded sales of, else none; PC = the grade PriceCharting's
  price is for: its recorded sales of the grade + grader, its PSA 10 line, its own column, its population - BUT its
  Grade 9 / 8 / 7 / 9.5 chart lines blend every grader, so a row priced from one says "Grade 9 (any grader)", which is
  not "PSA 9" (on the live data 410 rows' PC Graded (last month) came from a blended line; 97 of them were being
  compared with Card Ladder's PSA / CGC price). The old Grade column is now PC Grade (data-k 24, still sorts by grade);
  CL Grade (data-k 72) follows it (cfg.inserted v7 at 3). Page row r[71] PC grade, r[72] CL grade, r[73] / r[74] their
  sources. PC to CL % (r[36]) only when the two grades are the same (grSameGrade); otherwise the cell says "≠ grade"
  (red) and both grade cells are red. Review: each side's own grade, red when they differ; the CL picture is ONLY Card
  Ladder's picture of a slab of this grade (c.imgs[gk]) - no fallback to the page's main picture (it was a CGC
  Authentic slab on Alakazam) - and clicking it opens it full size. Two slabs of the same grade carry different certs
  (each slab has its own), so Card Ladder's picture shows another copy's cert: same grade is what must match. The build
  log counts the rows whose grades differ.
  (11) ONLY GRADER-SPECIFIC PRICECHARTING FIGURES (2026-10-29, Brett: keep LAST MONTH - "if we dont have last month data
  then blank it or not read it"; no "today" comparison; "for data analysis in /data we should make a note to not
  analyze the data for pc grade 9.5 or below"). PriceCharting's Grade 1 - 9.5 prices blend every grader (live: 410 rows'
  PC Graded (last month) came from those blended chart lines, 97 compared with Card Ladder). graded_site: a row's PC
  price is its recorded sales of the exact grade + grader (else PSA 10's own line / column); blended "mixed" and the CGC
  10 "formula" prices are dropped (pc_price None), the Δ7d / Δ30d / range / volatility / slope stats only for PSA 10 and
  CGC 10 columns (col_ok), the Trend's PC chart line only PSA 10; pc1 kinds now hl / chart (PSA 10) / "none" (our sales
  record covers last month, no such sale) / "not_read" (it does not reach back to the start of last month yet). Rows
  that had nothing but a blended price are gone (1291 -> 1187 on the test data). Page: PC Graded (last month) shows "not
  read" / "none". pc_grade lost its "Grade 9 (any grader)" branch, so ≠ grade should not occur any more. THE FULL PRICE
  GUIDE: pchist.price_guide reads PriceCharting's "Full Price Guide" table (div#full-prices: Ungraded, Grade 1 ... 9.5,
  TAG / ACE / SGC / CGC / PSA / BGS 10, BGS 10 Black, CGC 10 Pristine) on every page read -> rec["guide"] {column: cents
  | None} + rec["guide_t"] (its read day; a page that lost the table keeps the old one and its day), off the page's pc/
  files (PAGE_DROP), out in pcgh/ -> data_archive.pc_guide -> card-data/data/pricecharting/guide/guide_<YYYY-MM>.csv.gz
  (one row per card per read day, dollars, "other" = JSON of unknown rows). No GRADED_VERSION bump: it fills in as the
  pages are re-read (monthly, busy cards sooner). Not shown on the page. card-data's data/README.md carries the warning.
  (12) ROUND 6 (2026-10-29, Brett: "u may build code now"). CARD ANSWERS: Review's Same card / Not the same card is now
  about the WHOLE card - sent as gmark g "card" (collector GK_RE accepts it), filed as gk "card" in ids/marks.csv,
  carried as cards[id].ma {v, t, note}; grMatchV(cid) = the newer of that and this browser's GMARKS[cid|card]. Not the
  same card HIDES all the card's rows (grNot; nothing deleted - Brett: "dont delete them ... but they should not be
  shown"); the "Not the same (n)" button shows them greyed so an answer can be changed. Only a card answer hides; an
  older per-grade answer still only colours its Review button. Charizard #4 Celebrations (2618172, Card Ladder's
  matched-5973485 = the Ultra-Premium Collection metal Charizard) was recorded as Not the same card by hand in
  card-data ids/marks.csv (Brett asked). THE NEXT CARD LADDER RUN must treat a card-level v = 0 as "this profile is
  rejected - find the card's real page" (not built yet: Card Ladder runs are on hold). LABELS: amber "unsure match" =
  matcher status review and no answer (never hidden by the price check - Brett: "dont hide the unsure match warning
  label"); red "likely wrong match" = the MATCH CHECK (graded_site.match_pairs / match_level / fit_match): every month x
  grade both sides priced (PC = Hodges-Lehmann of its recorded sales of the exact grade + grader, PSA 10 also its
  monthly line; CL = its monthly average; CGC 10 Pristine / Perfect left out - Brett: "the match check label should
  not be applied to pristine", and Pristine rows never show the red label), log(CL / PC) -> cards[id].mc {n, r =
  typical ratio, far = share of months > 1.5x apart, lv wrong / mixed / agree / thin}; wrong = r >= 2 (or <= 0.5) and
  far >= 0.8 over >= 6 months; thin under 6. fit_match refits the two thresholds to Brett's card answers once there are
  20 (3+ of each kind), best balanced accuracy, the most conservative on a tie; doc.mcfit says which. Every card's
  check and answer go to card-data ids/match_checks.csv (the learning record; the site workflow's save step must list
  it). On the live data Charizard's PSA 10 ran ~14x PriceCharting's in 55 of 55 months; the other 5 "review" cards
  ~1.0x. The label sits in the PC Grade cell and in a box at the top of Review (with the reasons and a ? = g_match);
  the PC to CL % is greyed (td.gdoubt) while a match is in doubt; the "Unsure (n cards)" button shows only those rows.
  PRISTINE FILING: gk_of_sale moves a CGC "10" sale whose title says Pristine / Prist... (a cut title) / Gold Label to CGC
  10 Pristine, and "Perfect 10" / "10 Perfect" / Black Label to CGC 10 Perfect - never "Perfect Order" (a 2026 set: 199 of
  205 "perfect" titles); not the reverse (41% of PriceCharting's own Pristine-table sales do not say Pristine). Aug-Oct:
  196 of 16,059 CGC 10 sales moved to Pristine, 7 to Perfect; they sold at ~2x the card's other CGC 10s. The saved
  sales are untouched (card-data README notes the rule). HELP: ? popups for Inside this button (g_within), Side
  (g_side), Across buttons (g_across) and the answers / labels (g_match), drawn into #bbody / #gm-terms and opened by
  delegated handlers (help.js binds only the static ones). TREND: the PC lines are PSA 10's monthly line and each
  grade's own recorded sales (PSA and CGC; the blended grade 9 / 8 / 7 lines are gone); a dashed vertical line follows
  the cursor with every line's value and sales that month (gtHover, #gt-hover / #gt-hit).
  (13) THE CARD LADDER RUN (2026-10-30, Brett: "turn on CL collection" - store ALL data of each listing; "we dont do raw
  cards... only graded psa and cgc"; pictures as links only). CODE: card-data tools/clingest/browser/ (common.js - window
  8 pm - 7 am Eastern, Worker-timed pauses because Chrome throttles a background tab's timers, the encrypted ntfy hand-off
  with unacknowledged batches kept in IndexedDB; pc_tab.js - a www.pricecharting.com tab: each card's page, slab barcodes
  off the PSA / CGC sold-listing photos, one slab per grade, certs handed to the Card Ladder tab on the side channel
  <topic>-s1 (encrypted message bodies under 4 KB, acknowledged on -s1ack; at most 120 cards ahead); cl_tab.js - an
  app.cardladder.com tab: Card Ladder's cert lookup (dialog closed, never saved; PSA certs first, stop at the first page
  Brett has not rejected), then the card's page via $router.push - the 'profile-profile' component's $data.profile holds
  EVERY sale (newest 10,000 at most: "capped") with Card Ladder's fields id, itemId, title, seller, image, thumbnail,
  platform, listingType, price, date, url, cardId, memberVerified, grader, grade, hasQualifier, hasAutographGrade). One
  Card Ladder action every 15 s at most; stops at a warning toast / sign-in / two pages that do not load. State in each
  tab's localStorage (clr-pcq, clr-pc, clr-cl), so a reload needs only the scripts pasted again and loop() called; each
  tab keeps running night after night while Chrome stays open. ORDER: tools/clingest/make_queue.py -> data/cardladder/
  queue.csv (built by the ingest when missing; the 30 days to 2026-10-29): group 1 = a PSA or CGC slab sold for $50 -
  $2,000 in the last 30 days (11,363 cards), most PSA + CGC sales in those 30 days first (a table of PriceCharting's
  latest 30 that does not reach back 30 days is scaled by its pace); group 2 = the rest, same order; job p = page known
  (re-read for the full sales), f = the full chain. FILING (cl_ingest.py): "profile_raw" -> data/cardladder/sales/<YYYY-
  MM>/cl_sales_<run>.jsonl.gz (everything, a new file each run), its summary (monthly / graders / ids / imgs - the old
  browser format, "full": true) -> profiles/; "timing" -> timing/timing_<YYYY-MM>.csv and progress.md (per night: cards,
  seconds a card, sales and MB saved, capped pages; the projection). data/cardladder/README.md says where everything is.
  First pages: ~61 bytes a sale compressed, 1-4 s a page. REJECTED PAGES: a card-level "Not the same card" in marks.csv
  (its profile) is passed to the Card Ladder tab (queue.csv "rejected"), build_ids.py never lets that page displace
  another, and graded_site applies a card answer only while the card's page is the one it was given for (graded.js keeps
  the page with its own answer, GMARKS[cid|card].p) - Charizard #4 Celebrations' CGC cert led to cgc-634819, not the
  rejected Ultra-Premium page, so it may come back as a new match for Brett to answer.
  THE HAND-OFF SINCE 2026-10-30 EVENING (Brett weighed a paid ntfy plan, then chose the free GitHub inbox): the Card
  Ladder tab PUTs each encrypted batch into the private repo driftcodedev/card-inbox (batches/<id>.bin) with a fine-grained
  key that can write only there (Contents read/write; Brett made it and pasted it into the tab's key box, localStorage
  clr-inbox-key; the same key is card-data's Actions secret INBOX_TOKEN); ntfy only when that fails. card-data's ingest
  reads card-inbox, writes, pushes, and only then empties card-inbox (one fresh empty commit, so the blobs drop out of
  history) and acknowledges. No 3-hour expiry and no 20 MB cap: ~1,300 cards a night instead of ~300. Tested end to end
  2026-10-30 18:30 UTC (an empty test batch, then a real 10-card batch from night 1 that ntfy had let expire). The
  card-data checkouts must leave data/cardladder/sales/ out (it grows ~350 MB a night).
  (14) EVERY PRICECHARTING GRADED CARD IN THE GRADED VIEW (2026-10-30, Brett: "As we wait to get the CL data ... fill out
  the rest of the website to get all of the PC graded data ... the CL rows will be blank until we get the data"; he
  agreed to: all ~44,000 cards in the Card Ladder queue's order, "pending" + a CL Status column, ~ estimates for busy
  cards). graded_site.py now starts from card-data cardladder/queue.csv (every PriceCharting card, rank order) instead
  of ids/card_ids.csv; matched cards are built exactly as before (checked: rows, card meta and trends identical to the
  old build for all 366), the others get rows wherever PriceCharting has a PSA / CGC price or sale (on 2026-10-30 data:
  156,228 rows over 39,903 cards; graded.bin 3.3 MB gzip, ~31 MB JSON; 134 trend files, 13 MB; build ~100 s, ~2 GB)
  and a slim card entry (the PC side, the slab certs the PriceCharting tab read, cls, qr - no CL fields, no field checks,
  no match check, no population history). cards[id].cls: read (profile read) / pending / nomatch (load_cl_runs: the
  newest cardladder/timing row for the card says no page from the certs / only the rejected page, or the PriceCharting
  step found no PSA / CGC cert); cards[id].qr = queue rank; doc.cls = the counts. Row column 21 pcn1e (est_last_month):
  when 30+ sales of the grade are recorded and they do not reach back to the start of last month, last month's count at
  the pace they came (over the part of last month they cover, else since they start) - the page shows it as ~N in PC
  sales (last mo) and sorts on it. Daily snapshots: only the PSA 10 / CGC 10 columns are read (SNAP_COLS; the other
  columns blend graders and were never shown), column-wise; series_stats' slope is numpy (same numbers, checked on 3,000
  random series). The PC words are tallied for every card with rows (the word buttons cover the whole view); CL / Auth
  words, field_checks.csv and match_checks.csv stay matched-only. PAGE: row 75 = CL Status word (read / pending / no
  match; an older graded.bin without cls: read when the card has a profile), 76 = the PC sales figure is an estimate; a
  pending card's CL cells say "pending" (a hover gives its place in the queue) where a read card says none, and it has
  no Review button (nothing to compare yet); CL Status column after CL Grade (cfg.inserted v8 at 4; tested on a saved
  layout); the meta line gives Card Ladder read / pending / no match counts; the graded view's unsorted order is the
  queue's (graded_site emits rows in rank order). app.js's text sort uses one Intl.Collator (SORT_COLL, the same order
  as localeCompare(..., {numeric: true})): sorting 88,000 rows by a text column took 6.5 s, now ~1 s. Page tests
  (Playwright on the built page, test key): ready in ~2.6 s, ~200 MB heap, search ~0.7 s, no errors, header and cell
  counts equal in both views. TCGplayer's Artist (tcg_details.py, 400 a build, card_ids.csv order) still covers only the
  scanned cards: the rest say "not read".
  (15) THE CERT PAGES BRETT OPENS FILL THE AUTH COLUMNS (2026-11-02, Brett: "whenever I manually open a CGC page or a PSA
  page, the results are automatically stored in the results CSV on GitHub. And then the columns are automatically
  filled out ... we would be filling out the auth columns on the site"). Brett opens PSA / CGC cert pages himself (the
  Auth Cert links, a show ...); his Cert Reader Chrome extension (his own code, kept by him - not in this repo) reads the
  page he opened (no requests to PSA / CGC; every <dt>/<dd> label, PSA's summary numbers and Sales of Similar Items,
  CGC's population lines, picture links), keeps a local Downloads/cert-reader/results.csv and leaves each read in
  card-inbox certs/<grader>_<cert>_<ms>.json with the card-inbox-only key. card-data's hourly Card Ladder ingest takes
  them (tools/certs/cert_ingest.py) into data/certs/results.csv - ONE row per cert, PSA and CGC together, shared columns
  first (grader, cert, card_name, year, set, card_number, variety, grade, pop_this_grade, pop_higher, price_estimate,
  grade_date, language, picture_front/back, recent_sales, title, page_url, read_at), every other label its own column
  ("PSA Label Type", "CGC Game" ...; a new label adds a column) - plus data/certs/pages/*.jsonl.gz (every read). The
  site workflow checks out data/certs/; graded_site.load_page_certs reads results.csv and auth_rec takes a cert page
  Brett opened FIRST (src "pg"), then PSA's API, then Card Hedge; cards[id].a[g].src "pg", its Side from PSA's own
  fields (graded_terms.auth_side src psa, page=True) or CGC's (new branch src cgc: card name, set, number, Variant 1
  through the dictionary, Language as written). The row's auth list gains [9] PSA's estimate. PAGE: Auth Pop (64) and
  Auth Pop Higher (65) are back after Auth Label (removed 2026-10-29 because Card Hedge cannot give them) and Auth
  Estimate (row 77, before the order key) is new - cfg.inserted v9 at 24, n 3; grRawCells has 11 Auth dashes; a value
  the source does not carry says "not given" (Card Hedge: label, population; CGC's page: label, estimate). Tested on
  the 2026-10-30 card-data snapshot with Brett's two real reads (row 1, Mega Charizard X ex #23: its PSA 10 slab
  165743122 and CGC 10 slab 6114181246 are the certs he opened): PSA 10 row GEM MT 10 · w/ Fugitive Ink Technology ·
  63,064 · 0 · $126.00; CGC 10 row GEM MINT 10 · not given · 12,035 · 5,446 · not given; other slabs "not read";
  header and cell counts equal in both views; no page errors. AUTH READ button (2026-11-02, Brett: "an auth read toggle
  ... to only see listings that have had their pages read"): beside Unsure (GM_KEYS 'authread', grAuthRead = the row's own
  slab record r[70] is ok), on = only those rows; remembered (gauthread).
- GRADES 1-6 AND THE BUSY-CARD RE-READS (2026-11-03, Brett: "fix the psa problem for all cards"; "stales ones don't need
  to be read daily, but when they turn, we can turn them on daily"; "the last thing I want is to pay more money to digital
  ocean"). The collector kept only PriceCharting's Grade 7-10 tables (GS_MIN_GRADE 7), so every PSA / CGC 1-6 row showed 0
  PriceCharting sales although the page lists them (Eevee 1st Edition Jungle: 3 PSA 1 sales in October). Now
  GS_MIN_GRADE = 1. graded_due() judges every table with 3+ sales by its pace (full or not; over the table, or over the
  last 30 days when faster - a grade turning busy): the next read comes after 70% of the days 30 new sales would take
  (1-29 days), so no sale scrolls off PriceCharting's 30-row table between reads; slower tables leave it to the normal
  refresh. The reader (PcImageWorker) caps planned reads at PC_DAY_CAP 2,500 a UTC
  day (pages asked for from the site are not counted; before: ~1,300 a day) and pc_plan puts the busy cards (gdue, the
  shortest first) right after the newest listings' cards. The server on 2026-11-03 (read-only look): 2 GB, collector 1.0 GB
  (peak 1.4 GB), 805 MB available, swap 30 MB used; disk 8.6 of 24 GB used; load ~0.9 on its one CPU (mostly eBay);
  pc_hist/gs 21 MB. No GRADED_VERSION bump (that would re-read all 44k cards at once): grades 1-6 arrive as each card is
  re-read on its own schedule; the site says "not read" for them until then (graded_site.py LOW_FROM).
- THE GRADED VIEW, 2026-11-03 (Brett): (1) GRADES 1-6 "not read": graded_site.py LOW_FROM "2026-11-04" - a card whose
  PriceCharting page was last read before it (load_pc_read: the population files' read_date) has no grade 1-6 sale on
  record, so its grade 1-6 rows' PC sales / price last month say not read (pc_n1 None) instead of 0; read after it, a
  short table (<30) counts as complete. Checked on the Oct 30 snapshot with test rows: Eevee 1st Edition PSA 1 -> 3 sales,
  $79.99 (read 11-04); a card read 11-02 -> not read. (2) NOT THE SAME CARD NO LONGER HIDES: grBuildRow() gives a card
  answered Not the same card (grMatchV 0) no Card Ladder side - CL Status "no match" (tip: you said not the same), the CL
  cells "no match", no PC-to-CL difference; a Review answer rebuilds the card's rows (grRebuildCard). The Not the same
  button is gone. (3) CL READ and CL TO PC MATCH buttons (GM_KEYS clread / clmatch), each click both -> one side -> the
  other -> both: CL read = read only (looked at: read or no match) / pending only, label "CL read: both | 5.8k of 156k";
  CL To PC Match = matched only (CL Status read - unsure and likely-wrong count) / no match only, counted among the read
  rows ("| 5.8k of 5.8k read"). Only the CL / PC pairing - the Auth columns play no part ("it should not be for auth
  columns"). (4) TREND: GT_MAX 4 lines (a 4th colour); the grades in two dropdowns (details.gdd, "PC PSA grades (n on)" /
  CGC, the open one kept across redraws, GT_OPEN); opening a row's Trend selects that row's grade on both sides (the ones
  with points); the price axis fits the lines shown in the window (it always did); a Log button (GT_LOG, gtr-log) - log
  price axis with 1 / 2 / 5 ticks (gtLogTicks). Ids/marks: Eevee [1st Edition] #51 Jungle (643351) answered Not the same
  card for Card Ladder's matched-544219 (the Unlimited Eevee). The Card Ladder queue is built once (cl_ingest
  ensure_queue), so a rejected card is not looked at again by itself - that waits for the 1st Edition matching fix.
  Follow-up the same day (seen on the live site): every Card Ladder cell of a no-match row says "no match" (CL Grade,
  card number, rarity / finish, price, sales - they said none before), and the PC sales (last month) cell says "not read"
  like the PC price cell when the record does not reach back (pc1 not_read) - it showed "-".
  TREND % CHANGE (2026-11-03, Brett: "a delta % increase in value toggle ... We can still keep log toggle"): the % change
  button (GT_PCT, gtr-pct) plots each line divided by its own first price in the window (gtDraw base / val), so every line
  starts at 0% and the window buttons set the starting month; axis in % (gtNiceTicks, 0% dashed), the hover, the circle
  tips and the month table add the %, and each chip shows the line's change over the window (.groi, first -> last month
  in the tip). With Log on: log of the ratio. gtLogTicks falls back to round linear steps when a range is too narrow.
  A card answered Not the same card draws no Card Ladder lines in its Trend (grOpenTrend empties curTr.cl; the cache keeps
  them for a later Same card) and the Trend's header says Card Ladder: no match - it drew the rejected page's lines before.
- THE $50 CARDS AND THE NEW CARD LADDER ORDER (2026-11-03 evening, Brett: "only look for cards $50 to max"; "prioritize
  all cards with more than 10 sales last month, starting the highest price and ending with the lowest price ($50). then
  all other cards within the price range ... just do highest sales in the last month"; group 3 "by PriceCharting's PSA 10
  price, highest first"; "typical price ... basically price charts estimated value"; "last month, rather than last 30
  days"; rebuild weekly). SITE: graded_site.py MIN_CARD_VALUE 50 - a card is listed when the highest PriceCharting value
  of any of its grades (row x[2], else x[18][0]) is $50+, every grade of it then stays; applied after write_card_data
  (match_checks keeps every answer). Live 2026-11-03: 22,184 of 39,997 cards. RUN ORDER (eligible = that same rule, not
  read / no match yet): group 1 = more than 10 PSA + CGC PriceCharting sales last calendar month (the site's PC sales
  (last mo), every grade) by the highest grade value; group 2 = 1-10 sales by sales count (ties: the old rank); group 3 =
  no sales by the PSA 10 value. 165 / 9,575 / 8,943 cards. Computed in the site page (Brett's Chrome) and written into the
  two tabs' localStorage by hand that evening, as rank KEYS that keep that order: group 1 = 1000 + position, group 2 =
  1e6 + (10 - sales) * 1e5 + old rank, group 3 = 2e6 + position. The Card Ladder tab sorts ready by r every loop
  (cl_tab.js), and the PriceCharting tab hands each card over with its pcq rank, so the keys order everything. CL tab:
  clr-cl.ready re-keyed (4,919 kept; old rank in r0; 160 cards under $50 dropped -> clr-cl-dropped-20261103; whole old
  state clr-cl-backup-20261103). PC tab: clr-pcq = 4,866 cards (groups 1 and 2 not scanned yet, plus the 50 cards of last
  night's unacknowledged hand-off, re-scanned), qi 0; old list clr-pcq-backup-20261103 / clr-pc-backup-20261103. NOT DONE
  YET: group 3's 8,848 unscanned cards are not in the PC tab's list (it says "queue finished" after ~2 nights); the weekly
  rebuild (card-data make_queue with these rules + a way for the tabs to load a new list without a hand copy);
  data/cardladder/queue.csv still holds the old order (progress.md's "group 1 left" and the old c.qr ranks follow it - the
  CL Status tip no longer quotes the old line number).
- THE FORECAST TAB'S FOUR PAGES, FORECAST HISTORY'S TWO (2026-11-04, Brett: "the forecasting and planning options should
  subordinate one of two categories raw card or graded card. each of the four options should have their own page"; "by
  page, i dont mean pane ... i want it to take up the whole screen"; the raw pages "just make sure to keep it the same. i
  dont want it looking different"; "for the forecast history tab, i want to be able to switch between raw cards and
  graded cards. for the graded cards, you can keep it blank"). A first row (Raw cards / Graded cards, .kindbar / .kb in
  style.css, #fc-kind and #fh-kind in body.html) sits on top of each tab; the Forecasting / Planning buttons stay where
  they were (#fc-modes in the bar). Raw = the tab exactly as before (nothing in it moved). Graded = #p-fc.graded /
  #p-fh.graded: the raw parts are hidden by CSS (meta-fc, fc-al, the bar's tools, #npl; meta-fh, .fh) and a blank
  (.gblank #fc-graded / #fh-graded) shows. app.js NAV (declared beside TAB_HASH, ahead of FC, because the address is
  read at load): fc raw|graded, rm = the raw Forecasting/Planning (FC.mode = NAV.rm; localStorage fc-mode as before), gm
  = the graded one (fc-gmode), fh (fh-kind). Addresses #forecast/<raw|graded>/<forecasting|planning> and
  #forecast-history/<raw|graded> (replaceState like the other tabs; a bare #forecast opens the page used last). Help:
  fc_kind; a paragraph in the fc and fh READMEs. The graded pages are blank until Brett approves what they should do.
- GRADED CARDS > FORECASTING (2026-11-04, Brett: "i plan to go to card vendor, scan graded card links, then sell them on
  ebay ... we assume all cards are available for purchase"; "lets just use the same predictive model but on the graded
  cards ... its okay if its flawed"; "shipping is factored into buy price"; "i will only buy cards that are least 14.1%
  under"). (THE MODEL WAS REPLACED ON 2026-11-23 - see "THE GRADED FORECAST'S MODEL SINCE 2026-11-23" near the end of
  these notes; what follows describes the dip-rank model, which only History's replay still runs.)
  MODEL graded_forecast.py (called by graded_site.py -> graded.bin doc.fc; ~10 s, ~1 GB): the raw v2 method on
  card-data pricecharting/pc_graded_monthly_*.csv.gz (PSA 10, Grade 9.5 / 9 / 8 / 7 lines, monthly since 2021): rank =
  percentile of -dev12 among lines $25+ with 12 months of prices, TEN groups (raw: 4); odds tables h = 1..6 x regime x
  group, quantile grid 1..99%, mean, p_up, buying at max(price, 3-mo avg); pct per (listed card, line) as 0..1000. ONE
  DEVIATION: the market is the MEAN monthly move (clipped +-50%) of lines $10+ - the median was 0 every month (4 lines in
  10 do not move in a month), which made the regime always "down"; measured since 2022: 3-mo mean > 0 -> next quarter up
  79% (28 months), < 0 -> 26% (27). PAGE page/graded_fc.js (stitched after graded.js; build_catalog.py) + #fcg in
  body.html: rows = every graded row (not raw) whose standard (PC r[67] today else r[6]; CL r[68] else r[35], only when
  CL Status read) is in the price band; line by grade (FCG_LINE: psa g10 -> psa_10, g9_5/g9/g8/g7 -> the blended
  lines, else no score). Buy price = std x (1 - d) - ship; net = std x ((1 + r)(1 - fee) - (1 - d)) (the shipping
  cancels; at d = fee a flat price nets 0); Chance = 1 - CDF(break-even) with a tie-aware CDF (flat mass counts whole),
  capped 95%; Net = the group's MEAN return (the raw tab's Net too - pulled up by a few big jumps; the summary's range
  shows the median); ROI = net / buy. Values live as properties on the GR.rows arrays (r.fcS ...), so makeTable sorts /
  filters them and pcg is untouched. Allocation in cfg.after over the rows on view (the filters steer the money), then
  the rows are drawn again. The chips: graded.js state moved into per-view objects GF.pc / GF.fc (grFilters; fc keys
  behind "fcg-"); every chip function takes F. + = localStorage fcg-plan (Graded Planning to come; count on #npl-g).
  Defaults: 14.1% under, $5.20 shipping, $50-$5,000, 3 months, gate on, Grading PSA 10/9/8/7 + CGC 9.5/9/8/7. The table
  scrolls in its own box (#fcg .wrap, sticky header inside; more rows on the box's scroll). Header sort keys that are
  words ('fcS' ...) sort by that row property since 2026-11-04 (makeTable used +th.dataset.k, so they sorted as NaN).
- GRADED RECORDING / PLANNING / FORECAST HISTORY (2026-11-04, Brett; one build). NAV.gm = 'fc' | 'rc' | 'pl', addresses
  #forecast/graded/forecasting|recording|planning; #fc-rc (Recording chip) only on graded; #p-fc gets gm-fc / gm-rc /
  gm-pl (graded_fc.js fcgModeClass). ONE #fcg: one plan pane (#fcg-side) + three cards #fcg-main / #fcr-main / #fcp-main;
  the filter-button bar #fcg-gmode MOVES into the card showing (fcgMoveChips); fcg's makeTable root is '#fcg-main' (with
  '#fcg' it bound the other tables' headers). The pane's % under: FCG_IN.disc = Forecasting's, FCG_IN.rdisc = Recording's
  start for new rows, hidden on Planning; fcgInputs().disc is always Forecasting's. Search, set and the range chips are
  copied across fcg / fcr / fcp on input (fcgSyncFrom); the chip buttons are GF.fc for all three. graded_rec.js:
  records in localStorage 'fcg-rec' [{id, c, gk, d, pur null/1/0, smp, t, and on Yes std, stdc, ship, paid, pt}] (no
  scanning yet; 50 samples made once while 'fcg-rec' is null - affordable rows of fcgRows, 5 of 10 random cheapest bought
  at 14.1-20% under); a row = GR row .slice() + fcgCalc at the record's d (a Yes row at its stored prices); green =
  fcrAllocate (cap - Yes paid, best chance first among open rows on view, share, copies across the same card x grade);
  Yes/No on the row (.fcr-pu), % under box input.fcr-d. + (fcgPlusToggle) = 'fcg-plan' = Recording's Looking for list.
  grMark / grMarkCard wrapped to redraw. Record plan (Planning) -> alSend {type 'gplan', t, id, k, n, s: 20 slabs per
  part [cid, gk, d x1000, std, stdc, paid, chance x10, net, rank x1000]; part 0 + h, cap, disc, ship, fee, month, reg,
  spent, model, smp, holds [[exp, lo, hi, p] x 6]} (each part its own nextT() t: the collector drops t <= its last);
  collector.gplan_record assembles parts -> v["gplans"] (100) -> live["gplans"] {t, recs}; {type 'gplan_del', id}
  removes. The page echoes a sent plan ('fcg-gplan-echo', 2 days) until live has it. graded_fh.js: replay from
  graded_hist.bin (graded_forecast.build_hist, written by graded_site.py; ~17 s, ~0.8 MB gz): per month since 2022 the
  odds known then (pairs decided >= h months before; < 30 cases or 2022 -> the whole period, first[] = 1), 19-point
  grids [mean, q5..q95] per hold x group in that month's regime, and candidates per group x line (24 deepest in groups
  6-10, 8 in 1-5) in $50-$5,000: [cid, line, std, rank x1000, y1..y6 x1000 | null]. The page runs Graded Forecasting's
  boxes + Grading ticks (lines via FCG_LINE) on each month, 1,000-draw baskets, in slices (fhgRun); makeTable 'fhg' with
  a tr.grp band; hold cards = mean ROI (scored months) and mean chance (months with buys). Recorded plans: makeTable
  'fhr' over live.gplans + echo; Actual per hold = sum of slabs at PriceCharting's price of the month the hold ends
  (gtSeries 'pc|gk' point of that month, today's price while it is the newest) x (1 - fee) - ship - paid; trends loaded
  on demand (grTrendData). Opened rows insert tr.fhx (td data-ci="x", content in a sticky .fhx-in) after makeTable
  draws; CSS keeps col-hidden / widths off them. ONLY HITS (same day): #fcg-hits, first in the GF.fc button row
  (grPaintTerms wrapped to keep it out of the redraw), localStorage 'fcg-hits', one switch for fcg and fcr (hidden on
  Planning); fcgHitsView cuts t.view to the green rows AFTER the allocation ran on every row on view.
- HISTORY IS A FORECAST-TAB BUTTON (2026-11-04 evening, Brett: "instead of having a forcase history tab ... another button
  next to the others ... called history"). No p-fh panel, no top tab: NAV.rm 'fc'|'pl'|'hi', NAV.gm 'fc'|'rc'|'pl'|'hi'
  (no NAV.fh), #forecast/raw|graded/history; an old #forecast-history[/raw|/graded] address and showTab('fh') open it.
  #p-fc gets .hist; raw History = #meta-fh + #fh-raw (#fh-body, fhRender unchanged, its own capital / % under chips)
  in place of #fc-al (FC.mode stays 'fc'/'pl'; fhRawOn() replaces the old p-fh checks); graded History = #fhg-main, a
  fourth card in #fcg beside the plan pane (the % under box shows Forecasting's; a pane change reruns the replay).
  README on History = the old 'fh' README (curTab).
- GRADED PAGES' COLUMNS (same evening, Brett: "the same columns toggle buttomn as the pc tab ... make sure you have them
  off"; no eBay columns; "shared on those 3 in addition to history"). graded_fc.js: FCG_PCX = the grRow cells added
  (all but PC Card Name, the PC / CL sales already in Sold, the six eBay, Review, Flag), headers CLONED from #pcv-g's
  (eye / ring / handle stripped, data-col 'pc:<n>', class pcx; refused if that header is not 55 columns), cells cut out
  of grRow(r) via a <template> (fcgPcx), appended after each page's own columns (fcgAddPcHeads, before makeTable; a
  saved order gets the new indexes appended). ONE visibility choice for fcg / fcr / fcp and History's slab lists:
  localStorage 'fcg-cols' {key: 1 hidden / 0 shown}, key = data-col | 'k:'+data-k | 'l:'+label | 'row'; 'pc:' keys
  hidden until ticked; makeTable got cfg.onCols(hiddenSet) (toggleCol / setHidden) -> fcgColsTake; fcgColsApply on show;
  seeded once from hide-fcg. History's slab lists (FHR_COLS) render only the shown columns, the plan's own figures
  tinted blue (fhr-h), with their own Columns… picker on the same choice.
- THE GRADED PANE ON A REFRESH (same night, Brett): only Capital to spend and Hold (and the Hide fold) survive a refresh
  ('fcg-in' holds just {cap, h, fold}: FCG_KEEP / fcgInSave); every other box comes back at FCG_IN_DEFAULT. Within a visit
  all of them stay shared by the four graded buttons (FCG_IN in memory).
- THE GRADED CONTROL TEST (2026-11-05, Brett asked for every pane box, filter and button tested against every column,
  the market box and the summary boxes on the four graded buttons). Three fixes came out of it: (1) "Card price
  between" did nothing on Recording / Planning - fcrInBand (FCR.band, set in fcrRows) now leaves out a slab whose
  standard price (a bought one's at purchase) is outside the band, like Forecasting; its money stays spent. (2)
  Planning's Expected / Likely range / Chance ignored every filter - fcpFigures now runs the basket on the rows on view
  (spentV), the capital left still counts every bought slab; Recording's basket is likewise the bought slabs on view +
  the green (boughtV). (3) The Looking for list did not follow the pane's % under / shipping - fcrApplyAll repaints it.
  Expected no-effects, by design: the gate while the market rises; % under on Recording rows (each keeps its own);
  shipping on bought slabs; share / bar / copies on Planning; hold on History (all six shown); the word / flag / CL
  buttons and the filters on History (the replay reads PriceCharting lines and the Grading ticks only).
- THE GRADED + WENT; ONE FLAG EVERYWHERE; HISTORY'S HOLDS; TREND OVER REVIEW (2026-11-05, Brett). (1) The + column and
  Recording's Looking for list are gone from graded Forecasting / Recording / Planning ("okay we can remove the + column";
  the raw cards keep theirs); makeTable's inserted {v: 'noplus', at: 2, n: -1} moves saved orders / widths / highlights;
  'fcg-plan' is no longer read. (2) grMark calls grPaintAllTerms at once, so the ⚑ Flags (and Unsure) counts follow a
  flag - one number everywhere: every flagged graded row (GR.rows r[42]); "if i flag something in pricecharting graded,
  and that listing appears in forcast, then it should also have the red flag" (one r[42] per card x grade); History's
  slab lists have a Flag column (FHR_COLS 'k:42', grFlagPop from #rows-fhr; a grMark wrapper redraws them). (3) History's
  hold bands: an eye on each band header (fhhInit), Holds… (fhhOpen) with each hold and its columns; ONE choice for the
  replay and the recorded plans ("if i hide something in one, then it hides in the other"), by column key b|e|lo|p|a|r +
  hold in 'fhg-hcols' (FHH; fhhTake from either table's onCols, fhhApply onto both; other columns keep each table's own
  eyes). The pane's Hold tints its hold: #fhg[data-hold] + .fhh-h1..6 on headers and cells (box-shadow, over fhr-on);
  fhgKey ignores h, so a Hold change does not rerun the replay. (4) Review's Trend opens over Review (#gov after #bov);
  ✕ / backdrop / Esc close Trend alone (a capture-phase Esc handler on window).
- THE GRADED STATS FROM PRICECHARTING ONLY; TREND HOVER; GRADING BUTTONS (2026-11-05, Brett: "for the stats, i am thinking
  we just use pc for all of them"; "i want to stop using cl in the futre and just use pc"). PriceCharting has a daily price
  of its own only for PSA 10 and CGC 10 (manual-only-price / condition-17-price, the site's snapshots since 2026-09-28);
  those rows keep series_stats (d7 d30 pos vol ts). Every other grade - and a CGC 10 that is the 0.40 x PSA 10 formula -
  gets sales_stats(ps_list, asof) from PriceCharting's recorded sales of that grade and grader, as of the card's last page
  read (pc_read): Δ7d / Δ30d = median of the last 7 / 30 days vs the 7 / 30 before (5+ / 3+ sales each), ts = Theil-Sen
  through the last 90 days' sales (5+ over 30+ days); pos and vol stay None for them (no daily price: one-off copies).
  Volume drift for every grade: sales_drift = [last 30 days, the 30 before, asof] only when cover (the row's existing
  complete-from date) is 60+ days back - PriceCharting lists 30 sales a grade, and the collector's graded_due re-reads a
  busy grade before any scroll off (since 2026-11-03 for all grades), so busy grades fill as the record grows. Row
  columns vd (x[22]) and sx (x[23] = [asof, n7, n7 before, n30, n30 before, n90], 0 = none in 90 days, absent = daily).
  Page: grBuildRow sets r[10] (%) / r[11] (difference) from vd, r.vd, r.sx; grStatCells draws the six cells with the
  reason of every blank in its hover. The Trend chart's button is "% Change From First Month" (base: each line's first
  month on the chart, as before); its hover adds each line's change from the month before (green up, red down). The
  Grading popup has a Select all / Deselect all button under the PSA and the CGC list (on the grades shown).
- GRADED: PURCHASES, ONE PRICE, BEST TO BUY / BEST CHANCE, HISTORY'S THREE WINDOWS, PRE-SALES SPOTCHECK, LAID-OUT ? POPUPS
  (2026-11-05, Brett). Graded side only (the raw side's Planning is untouched): the Planning chip reads "Purchases"
  (#forecast/graded/purchases; 'planning' still opens it), Record plan is "Record Purchases", History's recorded plans
  are "Recorded Purchases". RECORDING / PURCHASES PRICES: one price paid (r.fcPx) and the % Under (PC) are linked -
  price = PC standard x (1 - d) - shipping; whichever was typed last is kept (rec.px = a typed price, its d follows
  today's standard; a typed % deletes rec.px; a Yes keeps rec.paid with the standard prices of that moment, still
  editable); Card Ladder's side is the same dollars against its value (r.fcDc shown read-only, its Net/ROI at that %);
  money spent counts fcPx. Only the PC % moves the Chance (the model's history is PriceCharting's). RECORDING ORDER:
  open + Yes rows in buy order (fcgOrder), No rows last ("marking no moves it to the very bottom; yes leaves it as is").
  fcgPlaces(rows): fcBB = place in buy order (Chance to the whole %, then rank, then price), fcBC = place by Chance alone
  with ties shared (fcBCn), over every row of the page (not the filters); columns Best to Buy / Best Chance on
  Forecasting (inserted v 'best' at 10) and Recording (at 12). Help: the tile is "Chance the plan profits", the column
  "Chance (this slab)", the pane row "Buy only slabs with a chance of at least __%". HISTORY: #fhg data-win rp / rec /
  sc (fhg-win in this browser): Forecasting Replay / Recorded Purchases / Pre-Sales Spotcheck; the hold eyes and
  Holds… are one choice for the three (FHH_ROOT / FHH_IDS). PRE-SALES SPOTCHECK: "Add to Pre-Sales Spotcheck" (beside
  Only Hits, Forecasting and Recording) sends the green rows like Record Purchases (type 'gspot', parts of 20, + src,
  minp, gate); the collector's gplan_record(v, msg, t, "gspot") keeps v["gspots"] -> live.gspots ('gspot_del' removes).
  The page looks each slab back (fhsSlab): its own line from the trend file (PSA 10 = tr.pc['psa|g10']; the blended
  Grade 9.5 / 9 / 8 / 7 lines are new in the trend files as tr.pm {line: [first YYYY-MM, [price|null a month]]},
  graded_site.pm_lines), a full year of prices and $25+ to rank, the rank from graded_hist.bin's new rq (each month's
  1st..99th percentile of -dev12 x 10000, rqs grid, rqn counts; checked against the replay's candidates: 0.3
  percentile points at most, no group differs), the odds known that month (tab), chance at the slab's % under, bought
  = chance >= the set's bar and (gate off or market up), actual = PriceCharting's price when the hold was up (bought
  at max(price, 3-month average), the replay's rules). THE ? POPUPS: an entry with md: 1 keeps markup in m (help.js
  helpMd: "> " summary, "## " heading, "1. " / "- " steps with indented continuation, `formula` lines, | tables,
  **bold**); now() is the live "Right now" line; the pencil edits the markup as plain text (f / e stay empty). Laid
  out: fcg_regime, fcg_chance, fcg_mc, fcg_conf, fcg_bb, fcg_bc, fcg_spot, fcr_rank, fcr_disc / fcr_buy / fcp_disc /
  fcp_paid, fhs_spot. Test page: built locally with a test key (graded_site.build + the page assembled as
  build_catalog does) and real pc_graded_monthly files; ntfy stubbed.
- THE GRADED FORECAST README (2026-11-05, Brett: "a README button that's shared between all of them ... resizable ...
  similar to like Word or like Google Docs ... Command B for bold, Command U for underline, maybe adjust the size of the
  text"): a README button beside the graded Forecast chips (#fcg-readme, graded side only) opens #gdov, one README for
  Forecasting / Recording / Purchases / History, always editable: toolbar (B I U, A- / A+, Normal / Heading /
  Subheading, bullet / numbered lists, Clear) and ⌘B ⌘I ⌘U, ⌘⇧. / ⌘⇧, (size), ⌘⇧8 / ⌘⇧7 (lists), ⌘\ (clear), ⌘S
  (save), Esc (close). Saved through the collector as help key r:fcg (HELP_KEY now allows it; live.help), so every
  device shows it; unsaved typing stays in this browser (fcg-readme-draft) and comes back next time. Sizes: edited as
  <font size=1-7> (the browser's own size command; gdSizeNow reads the current one from the DOM - queryCommandValue
  maps computed px and is wrong here), stored as <span class="fs-N"> (cleanHtml keeps classes only; 3 = normal, not
  stored). The box is CSS resize: both; its size is kept in fcg-readme-size. The original text: README_FCG.
- CARD LADDER IS THE GRADED PRICE SOURCE (2026-11-05/06, g9; Brett: "Moving forward card ladder will be used as the
  primary reference point, and PC will be there to confirm matching"; "we need to change statistics to be based on card
  ladder, the stats columns"; "id rather keep PC out completely of forcast, but only as it applies to the calculations.
  i still want to see the pc price and sales in the rows"; "I also cant stop collecting from CL, we must continue").
  DECISIONS (2026-11-05): (1) the standard price = the Hodges-Lehmann middle of Card Ladder's sales of the grade in the
  30 days to the card's Card Ladder read, 3 sales, else 60, else 90 days, else none; Card Ladder's value is shown beside
  it (≠CLV when 25%+ apart; at confidence 5 the value is the last sale: within 2% of it 78% of the time); (2) a card
  Card Ladder has not read is off Forecasting entirely - no PriceCharting fallback and no "scout" reordering of the run;
  (3) no match-status rules (review cards buyable as before; Not the same card has no CL side, so it drops out); (4)
  every PSA and CGC grade is a line; Brett adds a Card Ladder min-sales filter later - the odds are already measured at
  3+ (the floor), 6+, 12+, 24+ sales in the last 12 months (doc.fc.tables / tiers["6"|"12"|"24"]; rows carry r[81]).
  DATA: card-data data/cardladder/lines/ (card-data tools/clingest/cl_lines.py): every page read cut to [minutes as
  gaps, price, kind] per grader|grade + Card Ladder's value per grade per read; base_0..3 made once from sales/ (4.4M
  sales, 4,549 pages, 22 MB), then cl_ingest.py files each run's pages there with ONLY the sales not on file (and keeps
  them out of the full pages in sales/ too: known_sales = rows left out; any failure files the full page whole). The
  site's sparse checkout already holds data/cardladder/ minus sales/, so lines/ comes with it. cl_sales.py here reads it
  (keep load() in step with cl_lines.py). ~49 cards read on Oct 27/28 (the browser summarised them; no full pages) have
  no lines until re-read.
  BUILD (graded_site.py): each matched card's page (cl_page: matched-<spec> = psa-<spec>) -> per row x[24] [standard,
  window days, sales in it, read], x[25] sales in the 12 months to the read, x[26] Card Ladder's value confidence;
  x[8] / x[9] = last month's CL sales count / Hodges-Lehmann (was CL's average); x[11..15] d7 / d30 / pos / vol / ts and
  x[22] / x[23] (drift, counts) from Card Ladder's sales (cl_sales.stats; pos = the standard's place among the weekly
  30-day prices of 90 days; vol = the median log distance of a sale from the median sale, 90 days); PriceCharting's stats
  are no longer computed. Trend shards: cl = cl_sales.monthly [YYYY-MM, n, HL]; cf[gk] = the model's own month-by-month
  [first YYYY-MM, price then, buy, month's median, sales] (add_cf) for Spotcheck and Recorded Purchases. The $50 listing
  rule counts Card Ladder's standard / value too. doc.stats = "cl".
  MODEL (graded_forecast.py v2): lines = (card, gk) of read, linked cards; per month: price then = HL of the month's sales
  (3+), else 2, else 3 months; buy = max(that, the 3-month HL); W = the month's median; L12 = median of W over 12 months
  (3+ sales in them = FLOOR); dev12 = price / L12 - 1; rank among lines $25+; market = mean clipped move of lines with 3+
  sales both months, $10+; odds h = 1..6 by market x group, 2022-01 on; months after a page's read are unknown, not
  empty. Today's rank = the live standard (as of the read) against L12 at the read month. pct is sparse {cid: {line
  index: pct x 1000}}. First run (4,660 cards): 20,678 lines ranked; next-quarter-up after up / down readings 76% / 73%
  (PriceCharting's was 79% / 26%); groups 6-9 beat the deepest 10% (3 mo, up market, 14.1% under: 65-67% vs 59%). The
  read cards are the busiest ones, so the odds run high until quieter cards are read (told Brett).
  PAGE: fcgStd = [Card Ladder standard r[79] (read cards only), PriceCharting price (reference)]; fcgRows lists only rows
  with a standard; fcS / fcB / fcN / fcR are Card Ladder's; fcSc = PriceCharting's price (reference); fcBc / fcNc / fcRc
  gone. Cells: Standard and Sold two-line (CL on top, PC reference under); Buy / Net / ROI CL only (fcg1). FCG_LINE(gk) =
  gk. The Grading default ticks every PSA / CGC grade (a browser holding the old 8-grade default is reset). Recording /
  Purchases: % Under (CL) is the box, PC % under read-only (fcDc); a Yes stores sb: 'cl' (std = CL standard, stdc = PC);
  an older Yes is read the other way round (fcrFrozen). History: Recorded Purchases tells a plan's basis by its model
  string (fhrBasis: /Card Ladder/); Actual and Spotcheck read cf (fhCf). Stats cells (grStatCells) are Card Ladder's;
  r[5] Sales/yr = r[81]; pending / no match cards show none.
  RUN (still to do when the first pass ends, ~44 nights): the refresh loop (recorded / spotchecked slabs, green rows,
  busiest lines, rotation, within 900 a night) needs a refresh list the Card Ladder tab can read (card-inbox) and a
  cl_tab.js change applied in a daytime restart; the ~49 cards without lines go first.
- PC CERT AND CL CERT COLUMNS (2026-11-10, Brett: "all of the auth columns are derived from auth cert ... we could label
  all of those columns, to say PC Cert ... then we add a copy of each column, but have it start with CL Cert ... the cl
  cert number can be found in the images. when you hit the review button for each, the cl listings have an image. on
  that image their is a cert number. if we compare the reads of the pc certs, and the cgc certs, then we will know
  exactly what matches"; then "just prepare the columns for now and only fill out the column for cl cert. we can remove
  the illustrator column. do not include verdict coliumn"). (1) RENAMED: the Auth columns are the PC Cert columns (Auth
  Cert -> PC Cert, Auth Name -> PC Cert Name ... Auth Estimate -> PC Cert Estimate; the Auth read button -> PC Cert
  read, Review's side "(PC Cert)", the Side button's "PC Cert"); the slab is the one read off PriceCharting's photo and
  the lookups are unchanged. Auth Illustrator (row 66, always none) is gone. (2) CL CERT (row 83, link row 84) after CL
  Release: the cert number on Card Ladder's picture of the row's grade (the picture Review shows), linked to PSA's /
  CGC's cert page; otherwise a word - not read (not read yet, or a failed download to be tried again), none (Card Ladder
  has no picture of that grade), unreadable, two slabs (two certs on one picture, neither taken), picture gone (failed
  three times), pending / no match as the other CL cells. Searchable. (3) THE ELEVEN CL CERT COLUMNS (rows 85-95) after
  PC Cert Estimate: CL Cert Name, Set, Set/Card No., Rarity/Finish, Release, Language, Grade, Label, Pop, Pop Higher,
  Estimate - only prepared: a row with a CL cert says "not looked up" (no lookups yet, as Brett asked), else the CL Cert
  word. No verdict column. cfg.inserted v10 (at 29, n -1), v11 (at 16, n 1), v12 (at 28, n 11); grRawCells 7 + 22 + 2
  + 2 dashes; help g_clcert / g_ccx. THE READER: cl_certs.js (its header has everything) reads each PSA / CGC picture
  once with the scanner's own zxing build and finder (page/app), PSA / CGC cert rules as the PriceCharting slab pass,
  writes card-data data/cardladder/pic_certs/reads_<YYYY-MM>.csv; graded_site.load_pic_certs -> cards[id].clc {gk:
  [status, cert]} ("wait" = not read). .github/workflows/cl_certs.yml runs it every two hours (40 minutes, 3 downloads
  a second; ~89,000 pictures, about a day for the first pass), commits the reads to card-data; the site build's
  checkout of data/cardladder/ (but sales/) already holds them. Trial: 200 random pictures read in a browser with this
  code - 186 certs (93%), 12 unreadable, 2 did not download, no wrong or double readings; one card (844639 PSA 9)
  shows the same cert on both sides. Page tested (Playwright, the 2026-11-10 card-data copy with those 200 reads plus a
  made-up two slabs / picture gone / failed-once row): header and cell counts equal in both views (66), the words and
  links right, a cert found by search, a layout saved on the old page (a moved column, four hidden ones incl. Auth
  Illustrator) kept on the new one with the new columns in place, no page errors.
  FIRST RUN (2026-11-10 21:55 UTC): 28 of the first 200 pictures failed, most because one in eight of Card Ladder's own
  copies is PNG or WebP (the browser trial decoded them; jpeg-js does not). cl_certs.js now decodes those with sharp
  (0.33.5, libvips; the workflow installs it); the first run's "not a JPEG" rows are read again at once and count as no
  try (cl_certs.js loadReads, graded_site.load_pic_certs). Tested: the 60 test pictures as PNG / lossy WebP read as the
  JPEGs on 59 (one WebP lost a weak reading).
  THE LIST OF CL CERTS (2026-11-17, Brett: "create a CSV file ... put all of the card ladder cert numbers and have them
  hyperlinked ... in the same format as the scans.csv file ... continuously updated"; "Name the CSV card ladder cert"):
  card-data data/cardladder/pic_certs/card_ladder_cert.csv - every cert read off Card Ladder's pictures so far (status
  ok, newest row of each picture, each grader + cert once), scans.py's row() format exactly ("Cert ID" header, one
  =HYPERLINK cell a cert: PSA .../cert/<n>/psa, CGC .../certlookup/<n>/), oldest read first so new certs land at the
  bottom. cl_certs.js writeCertList() rebuilds it whole at the end of every run (also when there is nothing to read) and
  writes only on a change; cl_certs.yml's `git add -- data/cardladder/pic_certs` commits it with the reads (no workflow
  change). Kept out of data/scans on purpose: it is a list only, nothing opens those pages (scrap is started for
  scans.csv alone). First build: 98,619 certs (64,024 PSA, 34,595 CGC) from 104,814 pictures, 7.6 MB.
  THE PRICECHARTING CERTS ON THE LIST TOO (2026-11-20, Brett: "make sure that all of the certs from PC and from CL are
  in that sheet so I can read them. Please add the rest now"; before that: the PriceCharting photos "that don't have a
  results yet should be included", "differentiating the certs results from card ladder and from PC", and matching
  works across grades - a card's name on the site is the same for every grade). card-data tools/clingest/pc_certs.py
  (called at the end of build_ids.py in each Card Ladder ingest - no workflow change) appends to
  data/cardladder/pic_certs/pc_certs.csv (added_at, grader, cert, pc, gk) every PriceCharting cert - the newest slab of
  each grade in matches "slabs", Card Ladder's lookups ("cl_cert") and card_ids.csv psa_cert / cgc_cert - that is not on
  the list as a Card Ladder cert and has no page yet (certs/results.csv or cardladder/cert_pages/); a row stays once
  added. cl_certs.js writeCertList() adds them (cl_certs.yml already checks out pic_certs/), and since then KEEPS THE
  ROWS ALREADY ON THE LIST IN PLACE and puts new ones (Card Ladder reads and PriceCharting certs alike) below, oldest
  first - so a run overlapping the ingest cannot slip an older read above newer rows. The list's format is unchanged
  (one "Cert ID" column - Brett's reader reads it as before). Results: his reader's pages still come back through
  scan-results/cardladder -> clcerts.py -> cert_pages/ (clcerts.py files every read there, no filter); graded_site.py
  list_pages() turns them into certs/results.csv's shape and merges them under Brett's own pages (results.csv first)
  for the PC Cert side (auth_rec, the move to the grader's grade, the scan index) - so a PriceCharting cert's page
  shows under the PC Cert columns and a Card Ladder cert's under the CL Cert columns (a slab on both: both). Which
  side a cert is: reads_*.csv = Card Ladder, pc_certs.csv = PriceCharting. Not on the list: the other slabs read off
  PriceCharting's photos (matches "barcodes", ~23,000 not read yet) that the site does not show. First run: 100,653
  PriceCharting certs on file - 23,022 on the list already as Card Ladder certs, 46,238 read already, 31,393 added
  (16,995 PSA, 14,398 CGC): the list went from 110,927 to 142,320 certs, the old rows unchanged.
  REVIEW'S CL CERT COLUMN (2026-11-20, Brett, on the Review window's PriceCharting · Card Ladder · PSA (PC Cert)
  columns: "May we add an additional column, but this time for CL cert. Some of the CL certs have yet to be read, as
  well as the PSA, so they have to be updated accordingly after they're read and the results are in"). graded.js
  grOpenReview: a fourth side "<grader> (CL Cert)" (the slab on Card Ladder's picture of this grade, r[83] / r[84]:
  a box to open its cert page and when its page was read) and a fourth cell on every row (.rrow.r4; the modal widens
  to 1080px when it has them): release year, set, card name + language, number, rarity / finish, series, era (clx[17]
  / clx[18], added to graded_site.py's clx for this), grade on the slab + label type, population / graded higher /
  PSA's estimate, the CL cert link, and PC Cert vs CL Cert (r[96]) on the last row - red where cert_check found the
  field differs. Until the page is read each cell says why not in the CL Cert column's own words (not read / none /
  unreadable / two slabs / picture gone / not looked up / pending / no match); the site build fills them as Brett's
  reads come in (clcerts.py, daily). Also fixed in Review: a PC Cert record from a cert page Brett read (src "pg")
  said "GemRate's description via Card Hedge" / "Card Hedge's record" - now "<grader>'s own cert page, as you read
  it", with PSA's label type.
  SERIES AND ERA FROM CARD LADDER (2026-11-20, Brett: "To build the mathematical model for the forecast for graded
  cards, we will be using card ladder data ... would it be possible to fill out the ... columns for series and ...
  era? ... I would only like to reference ... cert data specified from card ladder, or alternatively, what card
  ladder said on its website itself"; then "it doesn't need to be matched to PC because we're just using CL. So we
  can technically fill in all the blanks for card ladder. Also, if the cert isn't read yet for CL, it may not
  matter"; asked about the sets whose Card Ladder name leaves the series out he chose "Table of CL set names", and
  for the era "Era from the series"). graded_terms.cl_fill, for every card with a Card Ladder page, in this order:
  (1) card-data dictionary/cl_set_series.csv (cl_set, year, series, confidence, note - Card Ladder's set name, and
  the year on its page for yearly products, -> series; a blank series = in none, e.g. "Topps ... Series 3 Pop-Up"
  is not POP; likely rows show a "?": promos and yearly products placed by when they came out, Japanese sets by
  their English counterpart); (2) the series Card Ladder's own words name (cl_side - where they name two, the one in
  the page's own set name); (3) the series on the page of the card's CL cert (none needed it so far). The era is the
  series' era from dictionary/sets.csv (gt.load_series_era - PokeViews': E-Card is Classic there, not Vintage as the
  question's preview had it; Brett was told). cards[id].ser[1] / .era[1] carry them and .sf where the series came from
  (t / w / c); c.t.cl and doc.terms too, so the Series and Era filter buttons count them. The PC-vs-CL field checks
  (gt.compare, field_checks.csv) are made BEFORE the fill, on the words alone, so nothing new is flagged. Page:
  columns 53 / 54 show Card Ladder's value only (no "A ≠ B", no red; pending / no match like the other CL cells;
  none = Card Ladder's set is in no series), hover says where it came from (grSerFrom); Review's Card Ladder column
  the same, and its CL Cert column's Era is the era of the series the cert page names. PriceCharting's and the PC
  Cert's Series / Era in Review are still only what their text names. First build: 13,821 cards with a Card Ladder
  page - 13,112 with a series (4,750 through the table, 8,364 from Card Ladder's words; 597 with a "?"), 709 none
  (Topps, Burger King ... and 12 unplaced promos). A new Card Ladder set whose name leaves the series out needs a
  row in cl_set_series.csv; the build log's "CL Series / Era" line counts the nones.
  THE CL CERT COLUMNS FILLED, AND PC/CL CERT MATCH (2026-11-17, Brett: "results for the card ladders certs will be
  stored here: .../scan-results/tree/main/cardladder ... only retrieve results from this file. please update the card
  ladder columns with all of the results in the files once per day ... if the text from pc cert matches the text from
  the cl cert, then we know they are same the card"; on the reads: "i have special api access to psa and cgc"; on a
  mismatch he chose "Flag it, you review"; "scan-results/scans file is okay to read"). clcerts.py (collector's fast
  tick, once a UTC day from 08:00 UTC, its own thread): scan-results/cardladder/ ALONE -> card-data
  data/cardladder/cert_pages/cert_pages_<YYYY-MM>.csv (one row a cert read, appended; the file name is kept, so a file
  is read once; the newest read of a cert wins), pushed with card-data's key from a sparse checkout of that folder.
  graded_site.load_cl_pages -> cards[id].clx[gk] (auth_side over the CL cert page, as PC Cert) -> the eleven CL Cert
  columns (85-95) and the new PC/CL Cert Match (96, page column v13 after CL Cert Estimate): cert_check() of the PC
  Cert (best[g] of the row's grader, else the other's) against the CL Cert - same grader in its own fields: name, set,
  number (same_number), variety, year (+ CGC language); PSA vs CGC or a GemRate description: name (one's words inside
  the other's), number, year. Words: match / match (PC PSA · CL CGC) / mismatch: <fields> (RED) / PC Cert not read / no
  PC Cert / not looked up / the CL Cert words. Nothing is re-paired; "mismatch" in the search box lists them. First
  check (the 388 reads of the evening): 380 rows match, 6 do not - all real (Celebrations Ultra-Premium vs Classic
  Collection Charizard, a Japanese Start Deck vs English Ascended Heroes Mega Charizard Y, Shadowless vs unlimited
  Blastoise, a Reverse Holo vs Pokemon Day Collection Pikachu).
  ONE FOLDER AT A TIME (scans.py, same day): a checkout of scan-results - sparse or not - downloads every folder's
  listing on each fetch (git sends all trees), and cardladder/ heads for ~100,000 files while scans/ was fetched every
  15 s. Both readers now keep a bare, tree-less clone (--filter=tree:0) and fetch BY ID the root listing, their one
  folder's listing and its new files, each alone (sr_folder / sr_blobs; an object asked for by id comes without its
  subtrees). Never let git fetch a missing tree by itself: its automatic fetch is blob:none and brings every tree
  under it. Tested on GitHub (this repo over https) and on a local copy with 20,000 files.
- THE TABS BUTTON, THE KIND ROW ON PRICECHARTING, ALERTS OFF, AND RAW CARDS GRADED-STYLE (2026-11-17, g24). Brett: "I'm
  not going to be buying from eBay anymore. I'm going to just be selling on eBay"; a raw card scanner comes later.
  (1) TABS (top right, before Phone app): a box per tab; an unticked tab's button is hidden (localStorage tabs-hidden,
  this browser) - its page, data and stars stay; the last tab showing cannot be hidden; hiding the tab on view opens
  the first one showing. He hides eBay Catalog, eBay Raw Data and Notification Settings ("wherever you see fit").
  (2) The PriceCharting tab's Only raw / Only graded pills are the Forecast tab's kind row (#pc-kind, .kindbar): "Raw
  cards" / "Graded cards", underlined when on; clicking the lit one again shows both, as the pills did (grShowMode).
  (3) NOTIFICATIONS OFF ("Just turn them all off" - collecting goes on: "keep collecting with alerts off ... It doesn't
  hurt"): saved from the website's Notification Settings with every send box unticked; the collector confirmed
  (hits, leads, scam-watch, suspects, auctions, forecast hits only, quiet hours all off). Nothing in the code changed;
  ticking them again turns them back on.
  (4) RAW CARDS GRADED-STYLE (page/raw_fc.js, stitched last): "when you select raw cards, it show forecasting, planning,
  recording, and purchases, and behaves in the same way. As the graded cards portion"; his answers: Forecasting
  graded-style, Planning replaced with Purchases. Forecasting: every catalog card with a PriceCharting raw price in the
  band (default $50-$500, the replay's) assumed buyable at the pane's % under (14.1%) and sold on eBay; Buy = price x (1
  - % under) - shipping, net = price x ((1 + return) x (1 - fee) - (1 - % under)) - graded_fc.js's money and helpers
  (fcgCdf / fcgOrder / fcgPlaces / fcgMonteCarlo) on the raw model (forecast.bin: pct1/3/6 -> the four rank buckets,
  calib tables h|up|bucket; holds 1, 3, 6). The eBay supply, floors, sold medians, the recent-sale and unknown-supply
  switches are gone from it; "Allow cards from sets under 2 years old" stays (off). Same pane, summary, market box,
  Only Hits, table machinery (makeTable 'rfc'; columns Name, Rarity / Finish, Release, Standard, Buy, Sold, Rank,
  Chance, Best to Buy, Best Chance, QTY, Net, ROI, Trend). Cap, hold and the fold survive a refresh (rfc-in), as on
  the graded side. Recording ("we'll hold off ... until the scanner gets built for the raw cards") and Purchases are
  blank cards; the old eBay Planning basket (PLAN_MAP) is kept in the browser and named on Purchases. History keeps
  the raw replay and live plans as its Forecasting Replay window, with Recorded Purchases / Pre-Sales Spotcheck blank.
  Addresses #forecast/raw/forecasting|recording|purchases|history (an old .../raw/planning opens Purchases); NAV.rm
  takes 'rc'; rm-fc / rm-rc / rm-pl on #p-fc. The old raw page (#fc-al: fcCompute, plRender, Record this forecast,
  Flags / Listing columns) stays in the page, HIDDEN, because the Raw Data tab's Forecast % column and its Forecast
  hits tick read its boxes (fc-h, fc-minp); the collector's monthly live plans (fc_auto) are untouched.
- NTFY RATIONS REQUESTS PER ADDRESS, AND THE PICTURE WORKER WAS EATING THE RATION (found 2026-10-23 while testing the
  first star): the message sat on the channel, signed and valid, for ten minutes while the collector saw nothing.
  From the droplet, `since=<id>` polls (what read_requests sends) came back 429 while `since=12h` came back 200 a
  second earlier. ntfy.sh's per-visitor request bucket (about 60, one back every few seconds) was drained by the
  picture worker polling `<channel>-pc` every 4 s, so the main channel's once-a-cycle poll was refused most of the
  time - and read_requests treated any non-200 as "no messages", silently. That is why marks, reviews, forecast
  records and reads arrived minutes late (or only when a restart paused the worker). Fix: PC_POLL_S = 20 for the
  worker; read_requests counts refused polls in v["req_bad"] and logs "Requests: ntfy answered 429 ..." once an hour.
  RULE: everything that talks to ntfy.sh from the droplet shares ONE ration - add no poller faster than ~20 s, and
  never let a non-200 pass in silence. (A poll with an unknown `since` id also returns nothing: a req_since older
  than ntfy's 12-hour cache would blind the channel until a restart; not seen yet, but worth knowing.)
- REVIEW READS THE LISTING ON DEMAND; ALERT HISTORIES KEEP THEIR FACTS (2026-10-23, Brett: "some of the ebay auction
  pictures are not showing in the review button", "a lot of the set names and raritys say not read??? why", "many
  cards that are 'read' report n/s but the item specifics report the condition"). Why "not read": a full look is one
  of the 5,000 eBay calls a day and discovery / re-reads / confirmations come first, so most listings never get one
  (17K of 27K open listings had facts on 2026-10-21, inherited mostly); the auction and hit alerts DID read the
  listing (identity check with PRODUCT) but threw the facts away, so every auction row said "not read". Now: (1)
  au_hist / hit_snapshot records keep "ec" and "ef" (only when the rec has it - None must stay "not read", [] is
  "nothing on the listing"); au_rows publishes facts row + ec at 29-30, hh_rows at 31-32; the page's histFacts()
  fills row 48/49/50/55 from them when the listing is not in the live table. (2) site_read(state, cat, iid)
  (collector): a {type: "read", i} request from the page (main channel; queued in v["site_read_q"] by read_requests,
  run at the top of cycle()) does ONE getItem with PRODUCT for an open listing (item_facts + learn_facts, a sold
  one closes), a closed record, or a history entry (a probe dict with the card), fills photos / condition / facts on
  whatever holds the listing, answers on the reply topic (site_reply, same signature as the picture answers) and
  publishes this cycle (v["read_t"] in the publish signature); SITE_READS_PER_HOUR 60. PAGE: openReview() asks
  (readAsk, once per 5 min per listing, READ_DONE remembers an answer) when the eBay side is incomplete - no photo,
  ef == null, or n/s with no eBay condition text - and shows the "being read now" note; readWait() polls -pcr every
  5 s for up to 3 min while the popup stays on that listing; applyRead() patches the live row (x[19/33/34/35/13]),
  the au entry (27-30, 9) and the hh entry (29-32, 9), rebuilds, and the popup re-renders. Tests: ut/test_siteread.py,
  t/test_read.js (+ test_risk.js, test_page.js, test_tabs.js, test_review.js, test_ui5.js still pass).
- THE DROPLET RAN OUT OF MEMORY (found 2026-10-23: the collector died every ~40 minutes through the night of
  2026-10-20/21 - "Collector starting" with no "Cycle failed" or "Restarting on the new code" before it, process lives
  shrinking from 4 h to 40 min as the state grew - and stopped publishing altogether at 07:13 UTC on the 21st; the
  state backup had reached 14 MB gzipped / 86 MB of JSON, 27K open + 56K closed records). Measured on a copy of that
  state: 191 MB as Python objects (open 70, closed 78), the catalog 45 MB, the libraries 60 MB - and json.dumps()
  of the state, run EVERY CYCLE by save_state, peaked at +171 MB of transient string, with the live file's dump on
  top: enough to hit the 1 GB droplet's ceiling. THE DIET: es.json_gz(obj) gzips the JSON piecewise (a top-level
  list element by element, a big top-level dict entry by entry; +19 MB transient, same bytes back), used for the
  state and the live file; the state is saved every SAVE_EVERY_S (180 s) and before a restart, not every minute
  (the hourly backup saves on its own turn); KEEP_CLOSED_D 60 -> 35 (the statistics reach 30 + 3 days, the archive
  takes last month's rows on the 1st); IMGS_KEEP = 4 photos per listing (discovery had kept all 24 eBay allows -
  46 MB of JSON across the open listings; every screen shows four); closed records keep imgs only for listings in
  v["alerted"] (the hit / auction history falls back to them); es.prune() trims what older records already carry.
  Recovery needs a hand on the droplet (DigitalOcean power cycle, or `systemctl restart pokemon-collector`; the
  unit's ExecStartPre pulls main first, so the new code runs from the first start); a swap file or the 2 GB size
  is the safety net the box lacks. Tests: ut/test_cond.py (json_gz round trip, prune, close_listing).
- RAW DATA TIDY-UP, COLUMN WIDTHS AND HIGHLIGHTS (2026-10-08 evening, Brett's request). Every tab: a header's right
  edge is a drag handle (`.rsz`) - the width is pinned as width/min/max on the header and every cell of the column
  (`th.sized, td.sized` clip with an ellipsis), remembered per tab in localStorage `width-<tab>` {original index: px};
  double-click the handle to let the column size itself; the click that ends a resize is swallowed so it is not a
  sort. The small ring beside the eye (`.hlb`) paints the header neon green (`th.hl`, #39ff14), remembered in
  `hl-<tab>`; "Reset columns" now resets order, widths and highlights. Raw Data: the Photos column is gone (the
  filter "at least 2 photos" stays; `inserted` got `{v: 8, at: 28, n: -1}` and the makeTable migration handles n < 0:
  the removed index is dropped and later ones shift, for hide-, order-, hl- and width-); a Status chip (open / sold /
  ended / gone / stale, `statOk`, remembered as `stat-er`); the explanatory paragraph above the table is gone and its
  five tools are buttons (`.actbar .actbtn`); the "a ceiling: ..." sentence after the every-hit total is gone; the
  "Too cheap only" counter has its own span `#ncheap` (it shared `#nmm` with the Mismatches button and never
  updated). Mismatches: `live["alert"]["mm"]` carries a 4th number, listings matched to the card (`card_matches()`,
  open + closed), shown as "N of M listings (x%)" in the Mismatches popup and on the Review popup's "Mismatched
  before" row.
- REVIEWER COLUMN AND DRAGGABLE COLUMNS (2026-10-08, Brett's request, "so that I may check card identity on my
  laptop website, just like my phone"). The Mismatch tick became the "Reviewer" column (`umCell` -> a `button.rvb`):
  "Review" opens `openReview()` in the book modal - a copy of the phone's first question: PriceCharting's picture
  (click -> their page) beside the eBay photos with thumbnails (click -> the listing; row field 33 carries the
  listing's other photos, kept from the search's additionalImages in `summary_record`), the facts row by row, then
  "Not the same card" / "Same card" / "Withdraw my answer". Answers go over the signed channel as
  `{type: "review", i, v: 1 | 0 | null}`; `review_listing()` in collector.py: 0 = `mark_listing(on)` (the old tick,
  same flag, same learning), 1 = mark off + `v["right"]` (confirmed matches; `learn_tables` reads their titles as
  good words) + `dec: "yes"` on any alert entry, null = withdrawn. `v["reviews"]` (item -> {v, t}) is published as
  `live["alert"]["reviews"]` with `review_t`; the page shows ✓ same / ✗ mismatch from `REVIEWS` until confirmed.
  THE PICTURE IS READY LIKE ON THE PHONE: `PcImageWorker` (collector.py), a daemon thread started in main(), reads
  PriceCharting card pages in the background, one every PC_PREFETCH_GAP_S = 2 s while there is a backlog (the
  first version read 5 a minute inside the cycle; after 40 minutes only 137 of the 2,769 cards listed that day had
  a picture and Brett saw the button instead - 2026-10-08 evening). Order (`pc_plan()`, handed to the thread every
  cycle): the newest listings' cards first (the top of the Raw Data tab), then every card with eBay data; cards
  with a picture, or whose page gave none this week, are skipped. A card Brett presses Review on without a picture
  goes first: the page posts `{type: "pcimg", c}` (signed as usual) to the channel's side topic `<topic>-pc`
  (`pcAsk()`, once per 5 min per card); the thread polls that topic every 4 s (`poll_requests`), reads the page and
  posts the signed answer `{c, code | null}` to `<topic>-pcr` (`answer`); the page polls `-pcr` every 4 s for 2.5
  minutes (`pcWait()`), verifies the signature, keeps the code in `PCIMG_KNOWN` and swaps the picture into the open
  popup (`reviewPicRefresh()`, the `.rvbox[data-pc]` placeholder) - typically 5-15 s after the click. The live file
  carries it too (an urgent result -> sched["publish"] = 0 and `changed`), but raw.githubusercontent holds the live
  file up to 5 min (cache-control: max-age=300) and the page polls it once a minute, so the live file alone was too
  slow: Brett still saw the button (2026-10-08). `read_requests` on the main topic accepts `pcimg` as well. THE
  THREAD NEVER WRITES THE STATE: results go through
  `worker.results` and `file_pc_images()` files them on the main thread into `v["pc_img"]` (the cache `pc_image()`
  already uses for alerts, cap 12,000) and `v["pc_miss"]` (retried after PC_IMG_FAIL_RETRY_D = 7 days). Backoff: a
  page that cannot be read pauses the thread a minute, five in a row a quarter of an hour. `pc_read_image()` is the
  one HTTP read (404 = none). The whole table travels as `live["pcimg"]` = {card id: the unique part of the
  address} (`pc_image_table()`; the page rebuilds https://storage.googleapis.com/images.pricecharting.com/<code>/
  1600.jpg). PriceCharting page reads, not eBay calls. Hourly log line "Pictures: ... still to read".
  DRAGGABLE COLUMNS, all five tabs (makeTable): headers are draggable; a drop reorders the header row and every
  row's cells; the order is `localStorage['order-' + id]` (a permutation of ORIGINAL indexes); every cell carries
  `data-ci` = its original index (`t.stampRow`, called in renderMore), so the eyes (`cellOf`), sorts (`data-k`) and
  the row builders are untouched; "Reset columns" beside Reset filters restores it. On the eBay Catalog a column
  moves only inside its band (the `tr.grp` colspans). Drags cannot start on the eye or the "?" buttons.
- MISMATCH MARKS (same evening, his request). Raw Data has a "Mismatch" column after Row (`umCell`); ticking sends a
  signed `{type: "mark", i, v}`; `mark_listing()` sets `rec["um"]` and the same flag on the alert-log and au_hist
  entries, and files the listing in `v["wrong"]` (forced, whatever the scam tier). `um` makes `wrong_card()` true -
  out of the book, sold prices, lambda, trends - and `verdict()` returns "mismatch: marked by you" first of all.
  The row stays, tinted (`tr.umm`), and shows even under "Only show hits". Live row fields 31 (um) and 32 (lrn).
  The page shows a tick at once from `MARKS` until `live["alert"]["mark_t"]` passes it. A phone "No" on a clean
  listing does the same through `note_wrong(v, e, state)`.
- THE MATCHER LEARNS FROM THOSE MARKS (ebay_sweep.py, "learning" block), three rules, narrow to broad:
  (1) the marked listing itself; (2) `bad_titles()` - the SAME SELLER's same title is never filed under that card
  again (checked in `sweep()`, it goes to the unmatched list as "learned: ..."), and the same seller's other
  listings of that card get `rec["lrn"]`. The title rule was any-seller for a few hours and Brett had it narrowed
  (2026-10-06): eBay's listing tool writes many titles from the item specifics, so a genuine copy from another
  seller can carry the very words of a mislabelled one. A mark with no seller on record (auctions) teaches no title.
  A phone "No" now stores the listing's whole title, not the alert log's first 70 characters; (3) warning words - a word in >= LEARN_MIN (3) of his mismatches, not among the matched card's own
  name / set words, in no title he confirmed as right, in <= 2% of all titles on file and >= 10x as common among his
  mismatches as overall. `apply_learning()` stamps `rec["lrn"]` each cycle on the last day's open listings and
  `verdict()` returns "learned" (never a hit; statistics untouched). `live["alert"]["learned"]` shows the counts on
  the Wrong matches card. HONEST LIMITS told to him: a mismatch whose title was right and whose photo was wrong
  (the Charizard 11/108 one) teaches rules 1-2 only; rule 3 needs three marks sharing a rare word, so it is slow by
  design; there is no button yet to drop a learned word other than unticking the marks behind it.
- ANNIVERSARY REPRINTS (2026-10-06 night; the 30th Celebration Charizard that printed 4/102 and was sold as "Base
  Set"). `es.reprint_twins(cat)`: for a card outside the Celebrations sets (REPRINT_SETS = /celebration/), the cards
  in those sets with the same name and number, later, worth <= 75% of it, 20+ PC sales/yr - and only for the DEAREST
  namesake's set when several old cards share the name and number (the reprint copies the famous one: Base Set
  Charizard, not Crystal Guardians #4; POP 5 Umbreon, not Delta Species #17 - "earliest" got Umbreon wrong) -> `tw` =
  [cut, [[set, price, id], ...]] with cut = sqrt(original's PC price x dearest reprint's). `verdict()` (and the
  page's verdictOf) answer "reprint?" for a listing under the cut: never a hit, statistics untouched. Every alert on
  such a card carries `rp` (hit_payload + `alert_extras()` adds the reprint's picture) -> a "Reprint check" box on
  the phone and a line in the push text; that is all an auction can get, its price saying nothing before the close.
  WHY ONLY THOSE SETS: in Brett's catalog 138 in-range cards share name+number with a cheaper card in a later set,
  but only ~25 are true reprints - the rest are coincidences the printed set size already separates. He approved
  the narrow version. The reprint's own listings (title says 30th / Celebrations) match the reprint's row as before.
- MISMATCHES BY CARD (same night). "Mismatches (N)" beside Scam screen on Raw Data opens `openMismatches()`: one row
  per PriceCharting card he has marked a listing against, count, "x of y alerts", search box, click a row for the
  listings. Collector: `mm_counts(v)` -> {card: [marked, of those alerts, alerts sent]}, `v["card_alerts"]` counts
  alerts per card from now on (seeded once by `mm_seed()` from the alerts still on record), wrong entries carry `al`
  (was it an alert). Published as `live["alert"]["mm"]`; each alert carries `mm` when the card has >= 1 mark and the
  phone shows "Mismatched before: 1 of 2 alerts" in the eBay column, only then (he asked for it there).
- THE TABLE FOLLOWS THE PERIOD (2026-10-06 late; Brett: "I selected day 6 to day 6, yet I only see 2 listings
  instead of all 7"). The live rows are a rolling 24 h judged as they stand NOW, so by evening a morning hit has aged
  out or lost its verdict (that day: 2 still passed, 2 had turned "not liquid", 3 were older than 24 h). Now the
  Year / month / day picker chooses the Raw Data table's rows as well as the total: `erRows()`. Only show hits ON ->
  every Buy It Now hit ALERTED in the period, from `live["alert"]["hh"]` (collector `v["hit_hist"]`, a snapshot taken
  by `hit_snapshot()` when the alert goes out, kept 60 days, 29 fields via `hh_rows()`), drawn with the numbers the
  alert promised; `hhNote()` adds "alerted ... · still passes / now: not liquid / older than 24 h, sold" under the
  verdict; a live row that passes now without an alert is added and labelled; a marked row stays. Only show hits OFF
  -> live rows first seen in the period, with `#per-note` saying how many of the 24 h fall outside it. The hit total
  reads the same snapshots, so the Profit column of the rows adds up to the line above. `hh_backfill()` rebuilt the
  hits alerted before this from the alert log (marked old: Max buy worked back from the promised profit, no sell
  price). Phone answers and Mismatch ticks are written to hit_hist entries too (same loops as alert_log / au_hist).
- Auction trial sampling: the final-price lookups are capped per hour (AUCTION_LOOKUPS_PER_HOUR), newest finished
  first. The first day's 69 results all came from 8-10 PM Eastern because a daily cap ran out by then.
- The check screen also shows demand and supply from both sources: PriceCharting sales per month (its 12-month count
  / 12, all grades) on the matched-card side; on the eBay side the sales this collector has recorded in its 30-day
  window with the days it has tracked the card, and the copies listed now.

## Capacity (measured 2026-09-30 on the Actions design; the machine design above is the answer to it)
Real volume: ~9,500 matched listings/day, ~11,400 open after 2.5 days, 7,327 lookups due vs ~2,700/day possible.
Following every listing to its outcome (checks at day 3/10/30) is ~11x over budget and can never catch up; the
hourly presence walk (8,000 newest aspect-query items) reaches only ~11 h of listing age. Consequences: sales
after ~11 h are found late or never (λ biased low, safe direction), and sold copies linger in the book as
phantom competitors (p1 too low, N too high) until a check reaches them. The queue order is therefore the policy
(`check_value()`): presence-flagged listings first, then calibration listings (rank0 ≤ 3), then listings ≥ $40,
then the rest. Next step (not built): targeted book verification — re-check the 3 cheapest open copies of every
card that has a λ and a price in $40–200 every ~48 h (~1,200 calls/day) so the book and the hot-card confirmations
stay honest, and drop the day-10/30 checks for cheap listings. State growth (open listings never reaching their
day-30 check are never closed as stale) also needs a rule.

## The model (short) — the two-anchor version (2026-10-01; see README sections 3–9 for the worked example)
- λ = raw sales/day = 25th percentile of Gamma(k + ½, D), k = comparable sales in 30 d, D = days observed.
  No PriceCharting prior (decision: eBay-only). λ is NOT calibrated — the PRICE is (below).
- Anchor A (`anchor()`): the card's comparable sales in 30 d (60 d if < ANCHOR_MIN = 5), LP lifted to NM-equivalent,
  trimmed (Tukey fences ∩ median/4..×4), recency-weighted (half-life 10 d), centred with a weighted median under
  8 sales and weighted Hodges–Lehmann from 8 (`robust_center()`). A_fast = median of sales that sold within 48 h of
  listing when there are ≥ 8 of them. The gate is shut while A_n < 5 ("too few sales").
- Floor L (`credible()`): cheapest open comparable copy (BO at 90%, LP lifted) that is not watch/suspect, not from a
  seller under 50 ratings or under the feedback bar, not under 75% of A, and not older than 1.6/λ days (1..7).
  Top 5 credible copies travel in the live file (`cred`) so the page can judge a listing with itself left out.
- Sell S (`sell_price()`): min(L − $0.50, 0.95 × A), capped by A_fast, rounded down to .99; 0.93 × A with no floor.
  The old P₂₄/P₄₈ = pₙ − $1 depth rule is gone (it let the worst listing in the book set the price and assumed
  strictly cheapest-first buying); do not bring it back.
- Liquidity (`is_liquid()`): λ ≥ −ln(1 − Confidence) / (Window/24) and, once measured, sell-through ≥ 50%. The
  Confidence and Window boxes on the page set this; 48 h at 80% needs λ ≥ 0.8 (~24 sales/month), 72 h at 70% needs
  0.4. This is Brett's choice and the biggest lever on how many cards are eligible — it is exposed, not hidden.
- Gate (`verdict()` / `listing_decision()`, mirrored by `verdictOf()` / `listingDecide()` on the page): photos ≥ 2,
  not suspect, A present, A_n ≥ 5, liquid, comparable condition, seller bar, then "review" if the listing is under
  45% of A, else PASS when all-in (item + shipping + 6.25% tax) ≤ Max buy where
  net = S × (1 − 0.1325 × 1.065) − 0.40 − 4.50 − 0.30 and Max buy = net ÷ (1 + margin), margin default 10%.
  Each listing's S is computed with its own floor = the cheapest credible copy OTHER than itself. LP listings are
  judged at the LP-discounted S. Verdict strings: PASS, review, over max buy, not liquid, too few sales (n),
  no sales yet, suspect, fewer than 2 photos, condition X, seller < N%.
- Measurement: every new listing is stamped with ratio0 = price / A; `deal_calib()` tabulates closed listings by
  that ratio with how fast they sold (shown in the Scam screen modal as "How fast cheap listings go"). This is
  the data that decides whether new-listing scanning can produce hits at all; the next sourcing step (a daily
  Best Offer list on aged listings of liquid cards, auctions, resurfacing price drops on Raw Data) waits on it.
- All eBay prices are buyer totals (item + shipping). Brett lists with FREE shipping at S, Best Offer on with
  auto-accept ~3% under; unsold at 36–48 h → 0.90 × A.
- Hot card = 5 checks, then confirmed by the next 3 listings selling within 48 h.
- Condition: NM, LP and not-stated count in every COUNT (demand and supply are condition-blind); every LP
  PRICE is lifted to NM-equivalent (total ÷ (1 − LP discount)) before the book, sold median/80th, P₄₈ and
  the daily rollup, so Catalog prices are NM prices. On Raw Data a listing that says LP has its sell price
  cut by the discount → lower Max buy / Profit / ROI (hover Max buy shows the NM figure); not-stated = NM
  (Brett's decision); MP/HP excluded from everything but still listed with a "condition" verdict.
  The LP discount is measured in `lp_correction()`: per LP sale, total ÷ median of the same card's
  NM/unstated sales within ±7 d; 1 − median(ratio), pooled across cards, per NM-price tier (<100, 100–150,
  150+). Ladder: tier (≥ 30 LP sales) → global (≥ 30) → 12% default. Published in the live file as `lp`;
  the page shows the three tiers read-only next to Margin.
- Price calibration: each new listing is stamped with the model's P₄₈/P₂₄ for its card and its offset from
  it; realized 48 h / 24 h sell-through by offset bucket gives the shift where the curve crosses 70%;
  applied once ≥ 150 outcomes with ≥ 25 in the two buckets around the crossing.
- Scam screen (`score_listings()` in the collector, constants SCAM_*): every open listing gets a points
  score — price vs the card's price (from last run's `price_cache`, else the 2nd-cheapest open ask;
  <50% +4, 50–65% +2, 65–75% +1, bands +5 on $100+ cards), seller feedback count (<10 +3, 10–49 +1,
  unknown +1), count-aware feedback % (`seller_bar()`: 100+ need 98%, 20–99 need 95%, <20 ignored; fail +2),
  one photo +1, 3+ copies of a $75+ card +2, photo id reused by another seller +3, no returns and <65% +1,
  delivery window >10 d +1, Top Rated Plus −2, 500+ feedback at 99%+ −1. ≥5 = suspect, 3–4 = watch;
  a watch listing in a same-day burst of 5+ $75+ listings from an unseen seller becomes suspect.
  Suspect → out of every statistic (`comparable()`, sold, daily rollup) and hidden on Raw Data behind
  "Show suspects"; watch → in the statistics but never alone at p₁. Quantity/returns come from `enrich()`
  (≤ 6 full getItem lookups per run for cheap or thin-seller listings). Closed listings keep their stamp;
  `scam_calib()` tabulates outcomes by tier and signal (gone = pulled early ≈ scam) for hand-tuning.
- Raw Data leaves out listings with fewer than 2 photos (Brett needs front + back); the Catalog keeps them.

## Decisions already made (don't relitigate)
- eBay only for the eBay tabs; PriceCharting is the identity list. One exception (Brett, 2026-10-04): PriceCharting's
  ungraded price is the wrong-match check (under 40% / over 300% = mismatch) and a Raw Data column - never a pricing
  input. Default filter = card's eBay price
  $50–500 (adjustable; raised from $150 on 2026-10-01 when Brett asked for $500 cards); collector sweeps $25–500
  (deals sit below the band). The three tabs show card numbers as number/printed set size ("36/123"), header "Set / Card"
  at Brett's request. The size comes from the open Pokemon TCG dataset (PokemonTCG/pokemon-tcg-data, sets/en.json),
  fetched by build_catalog.py each morning and matched to PriceCharting's set names (`set_totals()`, aliases in
  SET_NAME_ALIASES; the build log prints the unmatched names - add aliases there); unmatched sets fall back to
  `set_sizes()` in the live file (learned from eBay titles, plain numbers only, 5 sightings), then the bare number.
- Retail buy/sell columns removed. Free shipping when selling. 48 h is the planned sell window, not 24.
- Rate stays as measured; calibrate the price. Don't change the model before data can check it.
- The sell price is anchored on sold comps (A) with the credible floor (L) as the undercut target; the fee wedge
  (~24% of a sale) is why hits need ~31% off at a 10% margin — explain that before touching the gate again.
- Housekeeping Brett should do: verify the real label cost; register as a MA vendor and file an ST-4 resale certificate
  with eBay's tax-exemption program (removes the 6.25% buying tax — breakeven 24% → <19%; then Buy tax box → 0 and
  BUY_TAX_PCT=0 on the machine); confirm eBay payout timing.
- Keep it simple; don't over-build. Brett prefers fewer, larger flips; ≥15% margin, ≥$5 per flip.
- The Forecast tab's sell level obeys the two guards (a sold median needs 5 sales; the sale undercuts the next
  credible ask) - Brett approved them 2026-10-23 after the thin-median picks; the Forecast history replay prices at
  PriceCharting with no eBay history and shows both the standard price and 20% under (his choice, same day).

## Roadmap (in order)
0. Sourcing, once the deal-speed table has two weeks of data: a daily Best Offer list (aged listings of liquid
   cards, offer at this listing's Max buy), an auction watch (liquid cards ending at off-hours), and resurfacing
   price drops / relists on Raw Data (they never appear as "new"). eBay's API cannot send offers or bids: the
   site produces the list, Brett clicks.
1. After 2–3 weeks: compare Hot cards' λ with ln 2 ÷ (median hours to sale ÷ 24); if consistently higher,
   use the waiting-time λ when Sell-thru ≥ 80% and Days supply < 3 (supply-capped demand).
2. Measure the matcher, then tune it. Brett hand-checks ~150 of the cheapest-looking matches (Raw Data sorted by
   vs PC % ascending): the share that are really the card in the first columns is the first accuracy number, and the
   checked listings become the gold set for every later matcher change. Then tune from that and from the Unmatched
   list (`SET_ALIASES`, `VARIANT_WORDS`, `CLAIM_WORDS`, `REJECT`, and the PC_* cutoffs).
3. Deal alerts (e.g. open a GitHub issue when a listing PASSes) — optional, off by default.
4. Make history shards incremental once a year of snapshots makes the daily rebuild slow.
5. A flip ledger (card, buy, list, sold, hours) as the real calibration set.

## How changes get pushed
Brett works from claude.ai chat. The GitHub connector (custom MCP, api.githubcopilot.com) can push files
directly (`push_files`); the workflow is then triggered by clicking "Run workflow" through the Claude in
Chrome extension (the connector has no Actions tools). Verify a push by comparing the blob SHA
(`sha1("blob <size>\0" + bytes)`) with the directory listing. Claude Code (desktop) is the faster route
for larger changes; Brett has not adopted it yet.
Files too big to type through the connector (`collector.py` 165 KB, `ebay_sweep.py`, `page/app.js`, `CLAUDE.md`: one
tool call cannot carry them) go through Claude in Chrome: open github.com/driftcodedev/biotech-catelog/edit/main/<path>
(the CodeMirror editor), inject two helpers with the JavaScript tool - `__sha()` (git blob SHA of the editor text) and
`__applySeq(ops, want)` (each op {a: a unique anchor string, b: its replacement}, applied with `view.dispatch`, returning
OK <sha> / MISMATCH / ANCHOR PROBLEM) - generate the ops from the tested local copy (`mkedits.py old new ops.json`
widens each hunk to a unique anchor and prints both SHAs), then "Commit changes..." with the message and the two
attribution lines in the description. Verify any commit with `git fetch --depth 1 origin main && git ls-tree FETCH_HEAD
<path>` (only git reaches GitHub from the sandbox; api.github.com and github.io do not).
WHEN CHROME IS NOT CONNECTED (2026-10-17: the extension dropped mid-session): the "Apply patch" workflow
(.github/workflows/apply_patch.yml). Commit `patches/<name>.diff` (plain `git diff` output, a/ b/ paths, any number of
files) and `patches/<name>.msg` (the commit message, attribution lines included) to main through the connector
(`create_or_update_file`, content as-is, and compare the returned blob sha with `git hash-object` of the local file);
the push triggers the workflow, which `git apply --check`s and applies the diff, commits with that message, removes the
patch files, pushes, and starts the site workflow when page/, the build scripts, the forecast or requirements.txt
changed. A diff that does not apply fails the run and stays in patches/ untouched. Build the diff in a scratch repo
whose first commit is main's blobs (`git show FETCH_HEAD:<path>`), copy the tested files over and `git diff`; test it
with the same script the workflow runs (ut/test_applypatch.sh [branch]). The connector's token CANNOT create or
change workflow files (403 Forbidden): those need the editor. First real run 2026-10-23 (CLAUDE.md + collector.py +
page/app.js, 22 KB diff): applied and committed 7 s after the push, site build dispatched. Two lessons: content
pushed through the connector has backslash-u escapes UNESCAPED (`\u2019` in a JS string arrived as the character
itself - harmless there, but the blob sha differs from the local file, so compare and re-align the local copy), and
long lines with non-ASCII characters (help.js) are safer through the editor, where the ops are small.

## SLAB SHOW SCANNER - THE PHONE APP (2026-11-09, g10; the scanner upgrade and scans.csv: g11)
Brett: "I walk into a vendor show ... I press a video record button ... the bardcodes of the graded slabs are read ...
records categorized as table 1 ... I record the 13% number ... I see a summary of which cards to buy and at which table".
Designed first as a Design-canvas prototype (claude.ai artifact "Slab Show Scanner", 2026-11-06), approved 2026-11-09 with
four changes: the % box typable like the $ box; the Review button where the recent-sales chart was; "min sales last mo"
on the Show tab (default 5, variable); Record purchases sending to History. Built as a HOME-SCREEN WEB APP (Brett's pick:
no Apple account, no Xcode), "everything now", the sample show kept.
- On the website (Brett: "have it as like a button that's clickable, and then it'll just pop up ... when I ... add to home
  screen ... I'd rather it just go straight to the mobile app"): a "Phone app" button beside README (body.html #app-btn)
  opens #appov, a phone-sized iframe of app/ (allow camera) with "Open on its own" and the Add to Home Screen hint; on a
  phone-width screen the button goes to app/ itself. The home-screen icon is made from app/ (its manifest start_url ./),
  so it opens straight into the app, never the website (and skips the site's staticrypt page). iOS keeps a home-screen
  app's storage apart from Safari's: the password and the PSA token are entered once inside the icon's app.
- Where: page/app/ (index.html, app.css, app.js, scan-worker.js, finder.js (g13: the barcode finder and the grey-line
  Code 128 reader), sw.js, manifest.webmanifest, icons, zxing/ = zxing-wasm 3.1.6 reader
  build, vendored so a show hall without signal still scans). build_catalog.py copies page/app to public/app as it is
  (NOT staticrypted: it holds no data and no key). URL: https://driftcodedev.github.io/biotech-catelog/app/ - Safari's
  Share > Add to Home Screen. sw.js keeps the app on the phone (cached first, refreshed behind) and data.bin (network
  first, the cached copy after 6 s).
- Data: graded_site.py app_doc() -> public/app/data.bin (HKEY, written right after graded.bin): cards {pc id: [PC name,
  PC set, PC number, PSA spec, CGC id, CL page, CL label, CL image, CL status, Review answer]}, rows [[pc id, grade
  index, CL standard, window days, window sales, CL sales/yr, CL confidence, CL sales last month, PC price, PC sales last
  month, CL value]], fc {model, month, qs, lines, regime, tables {key: [mean, q]}, pct}. The app asks for the SITE
  PASSWORD once and derives HKEY itself (PBKDF2-SHA256 600,000, salt biotech-catalog-live-v1), kept in localStorage
  ssc-key; a wrong password = the AES-GCM decrypt fails.
- Money: the website's Recording math exactly (graded_fc.js fcgCalc / fcgCdf / fcgDraw / fcgMonteCarlo): standard =
  Card Ladder's, chance off the odds table at the hold and today's rank group, fee 13.25% x 1.065, shipping in the buy
  price; typed $ -> % under = 1 - (price + shipping) / standard. Plan: bought first; then chance to the whole percent,
  rank, price; per-slab share; capital; chance bar; MIN SALES LAST MO = Card Ladder sales last month (row col 7, the
  website's "Sold CL (last mo)", graded.bin x[8]) - below it a slab stays on its table dimmed, never in Buys; the market
  gate (Show: "Buy only when the market is rising", on by default as on the website) holds real slabs back when the
  regime is down. A slab whose card is only guessed ("Check it") stays out of Buys until confirmed in Review.
- Scanning (g10; g11's upgrade below replaced the 1600 px / 220 ms path): getUserMedia (back camera) -> canvas (<= 1600 px) -> ZXingWASM.readBarcodes (QRCode, Code128, ITF,
  DataMatrix; 16 a frame) every 220 ms; certOf() = card-data pc_tab.js S1.kind (PSA: QR psacard.com/cert/<n>, 8-9
  digits; CGC: 10 digits Code128 starting 3-9, 13 starting 1401) plus CGC's QR cgccards.com/certlookup/<n>. One slab
  per cert per table. No camera + no data = the prototype's simulated reads; "Add a slab by its cert number" on a table.
- Lookups: PSA certs through PSA's Public API FROM THE PHONE (CORS is open; Brett pastes his token on the Show tab -
  localStorage ssc-psa-token, never anywhere else; 100 a day per PSA's gateway, shared with cert_lookups.py's nightly
  PSA_MAX; ssc-psa-day counts, a 429 stops for the day). SpecID -> the catalog card through card_ids' psa_spec (and the
  CL page psa-/matched-<spec>); no spec match -> a guess by card number + name words ("Check it" + candidates); nothing
  -> "Find the card" (search the catalog by name / set / number, pick the grade). CGC certs: found by name until the Card
  Hedge step (Card Hedge's API refuses browsers - CORS - so it has to go through the collector, with CARDHEDGE_API_KEY
  added to /etc/pokemon-collector.env by Brett).
- To the website: Record purchases = the website's Purchases button: alSend {type 'gplan', id, k, n, s: [[cid, gk, %
  under x1000, CL standard, PC price, paid, chance x1000/100 (= the page's fcP x 10), net, rank x1000]], part 0 + h, cap,
  disc, ship, fee, month, reg, spent, model, smp 0, holds} on the HKEY channel (ntfy, HMAC) -> History > Recorded
  Purchases. Sample slabs are never sent. Review's Same card / Not the same card = {type 'gmark', g 'card'} as on the site.
- Tests (local): serve a copy of page/app with a test data.bin (site2 harness mk3.py, password testpw) on 127.0.0.1;
  Playwright iPhone 13; ntfy.sh and api.psacard.com ROUTED to stubs (never the real channel); a fake camera:
  Chromium --use-file-for-fake-video-capture=<y4m of slab labels made with zxing's writer> read all four kinds in ~6 s.
- THE SCANNER UPGRADE (2026-11-09, g11; Brett: "I want to maximize my depth for actually reading the barcode scanners ...
  different angles ... lighting ... a little bit of glare ... glass paneled showcase box"; Scandit is "super expensive",
  so our own reader first, compared with Scandit's free trial on his Staples test sheets before paying for anything).
  DEPTH IS DETAIL: zxing needs about 2 camera dots per thin bar (1.5 is the edge). The old path asked for 1080p and shrank
  frames to 1600 px; now getUserMedia asks for 3840x2160 (iOS gives what the lens can) and EVERY FRAME IS READ WHOLE AT
  FULL SIZE in scan-worker.js (importScripts zxing/reader.js; an ImageBitmap drawn on an OffscreenCanvas there, else the
  raw pixels; no worker = the page's own thread). Options: slab formats only (any format in Test mode), 32 a frame,
  tryHarder, tryRotate, tryInvert off, binarizer LocalAverage / GlobalHistogram BY TURNS (glare and uneven light). On a
  4K test frame of 40 slabs at 2.4 / 2.0 / 1.7 / 1.45 dots per bar (blur, noise, a glare patch): old path 5 of 40, new
  28 of 40 (every row down to 1.7 read; 1.45 is past the limit) at ~130 ms a frame on the build box.
  Lenses: after the first camera grant, enumerateDevices names the iPhone's lenses ("Back Camera", "Back Telephoto
  Camera", ...); the app opens "Back Camera" (no automatic lens switching) or, on the 3x button, the telephoto
  (S.settings.lens 'main' / 'tele'; elsewhere a 2x zoom when the track offers zoom - never on iOS, where digital zoom adds
  nothing over reading the full frame). Continuous focus where offered. The preview is object-fit: contain (what you see
  is what is read); green boxes on every code read (zxing's position, fading over 1.4 s); a beep per new slab (Show:
  "Beep for each new slab read", WebAudio made on the record tap; iOS's silent switch mutes it); navigator.wakeLock while
  recording or reading a video (a sweep has no taps; iOS would lock the screen and end the camera).
  READ A VIDEO: a clip from the Camera app (its focus, steadying, 4K) picked with <input type=file accept=video/*>, seeked
  6 frames a second and read like the camera, into a new table; the rec button stops it.
  TEST MODE (Scan tab): nothing saved, looked up (no PSA quota) or sent; every distinct code with its format and the
  finest detail it was still read at - detailOf(): the code's length in the frame / its modules (Code 128: 11 x (chars + 2)
  + 13, numeric = pairs; ITF 9 x digits + 9; QR 17 + 4 x version per side) = "dots/bar"; plus the camera size, lens and
  frames read a second. Brett's Staples sheets: test with these, then the K&F magnetic polarizer (6.7" MagSafe mount, 67 mm
  CPL - covers all three lenses) once it ships.
  BRETT'S FIRST SHEET TEST (2026-11-09, iPhone 13 Pro Max, the badge said 4K): sheets in plastic sleeves, true slab sizes
  (PSA 9-digit Code 128 / 8-digit ITF 17.5 x 3.2 mm, CGC 10-digit Code 128 18.4 x 2.0 mm - bars ~0.2 mm); about a foot
  straight down: 40 of the sheet's 50 in 33 s; at 45 degrees: 23 in 37 s, all in the nearer rows ("results weren't that
  great"). Why: at a foot the main lens in 4K gives ~9 dots per mm, so ~1.7-1.9 dots per bar - the reader's edge; at 45
  degrees the far rows are farther and squashed. ENLARGED READS (g11e): scan-worker.js draws a piece of the frame 1.5x
  bigger (OffscreenCanvas, imageSmoothingQuality 'high') before reading it and maps positions back (so Test mode's
  dots/bar still means the camera's detail). Plans from the page: live, livePlan(k) - even frames the whole frame, odd
  frames one enlarged piece: the middle (0.2/0.2/0.6/0.6) every second time, the four overlapping corners (0.56 square)
  in turn; binarizer by (k >> 2) & 1. Video, videoPlan(k): the whole frame AND one piece (middle, then the corners) every
  frame, binarizer k & 1. Only when the worker has the ImageBitmap (OffscreenCanvas); raw pixels / no worker = whole
  frames as before. Measured: PIL bicubic 1.5x took a 1.45 dots/bar row from 0/10 to 9/10 (2x: 7/10); in Chromium on a
  simulated sheet at a foot (Brett's layout, true sizes, blur, noise, glare): straight 36 -> 50 of 50 in 12 s, 45 degrees
  30 -> 39; the 40-slab 4K frame 27 -> 38 of 40; no misreads. Next on the phone: the same runs, 3x at ~2 ft, a video.
  BRETT'S SECOND TEST (2026-11-09, g11e on the phone): 1x about a foot straight down, 38 of 50 in 65 s; 3x held at ABOUT
  A FOOT over a few codes, 2-6 codes - the screenshots are badly out of focus: the 3x telephoto cannot focus that close
  (the Camera app quietly switches to the main lens when too close; a web page that opened "Back Telephoto Camera" can't),
  and most 1x frames were blurry too (hand movement, indoor light). Blur, not just detail, is now the limit - enlarging
  can't fix blur. g11f: the 3x button toasts "hold about 2 feet away" and the rec hint says so while on 3x;
  scan-worker.js scores every frame's sharpness (variance of the Laplacian of a 512 x 512 middle patch; on the simulated
  sheet sharp ~770, blurred ~6) and marks codes found in the enlarged piece (up: true); TEST AND ITS REPORT: Test mode
  keeps frames, read times and sharpness; after a run "Copy report for Claude" copies a JSON for the chat (version,
  phone, mode, camera, lens, seconds, frames, framesPerSecond, msPerRead, sharpness low/median/high, codes, onlyEnlarged,
  list [format, text, dots/bar, reads, first second, whole/enlarged]); Clear resets it all. On the simulated sheet 14 of
  the 50 were found only by the enlarged reads. Scandit (asked 2026-11-09): reads the live camera video too, many codes a
  frame with tracking (MatrixScan); its native SDK controls the camera (focus, lens), its web SDK is a browser like ours.
  OTHER READERS BRETT FOUND (2026-11-09), tried on the simulated pictures: tapirscan (npm 1.5.0, Rust/WASM, MIT/Apache,
  EAN-13-first; Code 128 / ITF selectable) - per picture, straight sheet 48 vs our 50 (whole + enlarged pieces), 45
  degrees 4-19 vs our 30.5, 40-slab 4K frame 39 vs our 38, blurred 0 vs 0; 530 ms a 4K pass vs zxing-cpp's 61; both
  together added at most one code - not adopted. react-native-qr-camera-pro: a React Native module (needs a native app);
  its iOS code is AVCaptureMetadataOutput on the plain wide camera, FIRST code per frame only, 500 ms throttle - built for
  one QR at a time; not useful. Test harness: /tmp/claude-0/ga/tapirbench (bench*.mjs, vid.mjs).
  BRETT'S THIRD TEST (2026-11-09): 1x about a foot, 38 of 50 in 54 s; 3x at ~2.5 ft (whole sheet in view) 0 - blurry (the
  3x at that distance has no more detail than 1x at a foot, and shake is magnified). He felt the Camera app's video was
  "far better ... in terms of how clear it was" and attached one (IMG_0518.mov): 1080p HEVC HDR (his Camera app records
  1080p, not 4K), sheet ~85 px per barcode = ~1 dot per bar - ZERO codes with zxing (whole, pieces, 2x) and tapirscan:
  it looks clear because the printed numbers are big and Apple's processing is clean, but the bars aren't resolved.
  The two levers are DISTANCE (slab barcodes need ~8-10 in with 1x in 4K) and MOTION BLUR. g11g: WANT frameRate ideal 60
  (a frame can't be exposed longer than its duration; if 4K60 isn't offered the browser keeps 4K30 - fitness distance
  0.5 vs 1.0 for 1080p60); a "Light" button when the track offers torch (WebKit bug 280970: torch works on iOS 17/18;
  kept across lens changes, off at Stop - camOff); the vf hint and Test note say 8-10 inches; the report gains
  cameraDetails (device label, width/height, frameRate, light, zoom, zoomRange, lightAvailable, maxFrameRate,
  focusModes, lenses = every camera label) so the next test shows what Safari actually gives on his phone. The camera
  label (size, lens, fps) moved to the bottom-left of the picture. Recordings in the app are never saved anywhere.
  g11h (2026-11-09, a code review before Brett's fourth test): readerOpts maxNumberOfSymbols 32 -> 255. With the whole
  50-code sheet in view each pass stopped at its first 32 codes, the same ones every frame (simulated straight sheet: 32
  a pass before, 35-37 after, same time) - part of why his runs stalled at 38. Also looked at (not adopted):
  Yukaii/barbarcode (Quagga 0.12, 640x480, half-sampled, one code a frame, types into a computer over a WebSocket) and
  bau70/claude-camera (a Claude skill: photos shrunk to 1600 px or one frame every 3-10 s for Claude to look at; its
  live view is the same browser camera). The Camera app's own video already has a way in: "Read a video" (4K 60).
  g11i (2026-11-09, Brett: "are you sure thats only patch that is required ... is there anything else we can do to improve
  it? if so then please adjust the build/code"). What the review measured, and what changed:
  - SMEAR IS THE LIMIT, AND ITS DIRECTION DECIDES (/tmp/claude-0/ga/blur: a 4K frame of 40 codes at 2.4/2.0/1.7/1.45 dots
    per bar, box-smeared). ACROSS the bars: 2 dots -> 28 of 35 read, 3 -> 16, 4 dots (two bars' width) -> NOTHING, at
    every detail level. ALONG the bars: up to 12 dots -> 34-35 of 35. In real units a readable frame needs the phone to
    move less than ~0.2-0.4 mm across the bars during the exposure, whatever the distance: at 1/60 s that is 12-24 mm a
    second, so a hand sweeping sideways only reads in the moments it pauses. Levers a web page has: the Light (a shorter
    exposure - a page cannot set shutter speed; WebKit offers no exposure constraint), 60 fps (caps it at 1/60), and how
    the phone is moved: hold still over each group, or move the way the bars point. A native app's one real advantage
    is a fixed fast shutter (1/500 or so).
  - THE READ PLAN (app.js liveTiles / scanFrame, scan-worker.js): every frame is read whole AND as enlarged quarters
    (QUADS, 0.56 of each side, 1.5x), where before a corner got an enlarged look once in 16 frames. One simulated frame
    of the straight sheet now gives all 50 (whole + middle before: 43-46); time to every code on the fake cameras:
    straight 50 in 1.0 s (was 4.5), 45 degrees 39 in 2-2.5 s (was 5.0), 40 slabs in 4K 37 in 1.5 s (was 35 after 4 s; the
    38th, a small QR, comes with the middle piece, 1.5-4.5 s). Facts behind
    it: zxing reads LINEAR codes identically with either binarizer (linear-only pass 33 ms, either one; with QR + Data
    Matrix 82-118 ms LocalAverage, 34-73 GlobalHistogram); a QR needs LocalAverage (QR read in 8 frames of 8 against 3 of
    8) and a small one needs an enlarged piece (15 of 16 against 1 of 8 whole). So: quarters = LINEAR_FORMATS; whole pass
    = SLAB_FORMATS with GlobalHistogram two frames in three, LocalAverage every third; every sixth frame the MIDDLE piece
    replaces the quarters and gets LocalAverage + SLAB_FORMATS (and Test mode's whole pass looks for any format only
    then - "any" doubles a pass). The dear part of a quarter is drawing it bigger (desktop Chromium: draw ~46 ms, read
    back ~15, zxing ~30); imageSmoothingQuality 'high' is needed ('medium'/'low' lost 2-8 codes), widening only (x 1.5,
    y 1) lost 4-6, 1.75x and 2x were far worse than 1.5x, and a 1-dot shift of a piece changes which marginal codes
    read (sampling phase) - a hand's own movement varies that. BUDGET_MS = 220: the worker reports t.full and t.up and
    the page reads 4, 2 (diagonal pairs by turns) or 1 quarter a frame to fit; tune it from Brett's report (timing:
    wholeMs, quarterMs, quartersPerFrame, framesPerSecond). A video file: whole + all four quarters every frame.
  - (REMOVED in g11l - on his phone it blacked out the live picture and its photo read nothing.) TEST MODE'S "PHOTO
    TEST" BUTTON (photoTest): one tap reads a video frame, a still photo (ImageCapture.takePhoto) and,
    when the camera offers a bigger one, a still at the largest size - each whole + four quarters - and notes the counts
    (report: photoTests). Why: Brett keeps asking to use "my actual ios camera". A page cannot reach the Camera app;
    WebKit's ImageCapture (UnifiedWebPreferences ImageCaptureEnabled: stable, on for Cocoa) takes a real still through
    AVCapturePhotoOutput (JPEG, quality 1); with no size asked it uses the active video format's smallest
    supportedMaxPhotoDimensions and the stream keeps running; with imageWidth/imageHeight bigger than the current preset
    it MUTES the track, switches preset, takes the photo and switches back (RealtimeVideoCaptureSource
    dispatchNextOperation). Expect a shutter sound. If stills read clearly more than frames, the next step is an
    automatic still every second or so; if not, stills are ruled out and the web app's limit is the exposure.
  - The report also gains mostCodesInOneFrame and cameraDetails maxSize / closestFocusMeters (WebKit gives
    focusDistance.min) / photoButton / photoSizes. A line on the picture after 3 s with nothing read: "Nothing readable -
    hold still, 8-10 inches away". Hints say to pause over each group.
  - "Read a video" on an iPhone: the input is accept="video/*", so WebKit's picker asks Photos for the "compatible"
    representation (WKFileUploadPanel _preferredAssetRepresentationMode) - an HEVC clip is transcoded on the way in, and
    a recorded clip is compressed twice where the live camera's frames are not compressed at all. "Choose File" (the
    Files app) hands over the original. The label on the picture shows the size that arrived.
  - Not done, waiting for his report: choosing the sharpest of several frames; measuring movement to say "too fast";
    requiring two sightings of an ITF code (no checksum) before a table takes it - check every code in his report
    against the PDF's list first; keeping the Light on between recordings.
  g11j (same day): A SMEARED FRAME IS DROPPED EARLY. A simulated hand that only pauses (/tmp/claude-0/ga/move/pause.y4m:
  1 camera frame in 5 sharp, the rest smeared 8 dots sideways), three runs each: g11h 45 codes at 1.25-1.75 s and never
  all 50; g11i 45 at 0.75 s but all 50 only at 5.25-8.25 s (fewer frames a second = fewer sharp moments caught); g11j 45
  at 0.75-1.5 s and all 50 at 2-3 s. The rule (scanFrame gate, the worker's plan.gate): while a whole-frame pass has read
  a code within GATE_MS (2.5 s), a whole pass that reads nothing skips that frame's quarters (t.skipped) - at most
  GATE_RUN (3) frames in a row, so a place with only the smallest codes still gets them. The report gains
  framesWithNoCode and framesDroppedEarly. along.y4m (the same smear along the bars): every version reads 49-50 at once.
  The answer key of Brett's printed sheets (400 codes, 8 sheets of 50; thin bar 0.173 mm PSA Code 128, 0.204 CGC, 0.273
  PSA ITF) is slab-barcode-test-key.csv, sent with the PDF on 2026-11-05 - check a pasted report's codes against it.
  g11k (2026-11-10 00:15 UTC): g11j's site build was fine but its Pages DEPLOY job failed ("Timeout reached, aborting!"
  after 10 min - GitHub's side; run 203), so the site stayed on g11i. A failed deploy is retried with "Re-run failed jobs"
  on the run's page (signed in) or, as here, by the next patch that touches page/. This one: the nothing-readable line
  says "hold still, or try the Light" while the camera has a light that is off. /home/claude/check_report.py checks a
  pasted report against the answer key (rewrite it from this note if the session's files are gone).
  g11l (2026-11-10): BRETT'S FOURTH TEST CAME AS 12 SCREENSHOTS, not the pasted report ("Can i just record my screen
  next time" - yes; the screenshots are how the cause was found). What they show: Safari gives the camera at 4K, 1x,
  30 fps (not the 60 asked for); three runs on sheet 2 stopped at 37, 37 and 36 of 50. RUN 1 (Light off): THE CODES
  NEVER READ ARE THE ONES IN THE SHADOW OF HIS PHONE AND HAND (lower-left: columns 1-2, rows 4-10), fat-barred ITF
  among them - so not detail, not blur - plus two or three under a room light's glare on the sheet's plastic sleeve.
  Measured in the screenshots: lit paper 200-210, shaded paper 78-98 (38-47%), the black mat 16-25 (10%), glare
  245-250. RUNS 2-3 (Light on): the shaded codes read, but the torch's glare on the sleeve wipes out the middle-right,
  the paper falls off to 136-165 on the left, and the mat rises to 23-44. THE PHOTO TEST (ImageCapture.takePhoto,
  g11i-g11k) LEFT THE LIVE PICTURE BLACK AND 144 x 192, and its 2160 x 3840 photo read no code: a page cannot use
  stills on an iPhone - the Photo test is removed (button, report fields), and camWatch() (once a second while
  recording) stops and starts the camera when its track has ended or the picture is under a quarter of its best size,
  three times a recording at most.
  THE FIX - THE LIGHT IS EVENED BEFORE A FRAME IS READ (scan-worker.js evenLight; its header has the reasoning and the
  numbers). zxing reads a linear code with one threshold for a whole row of the picture, about 2/3 of the way from the
  row's dark group of dots to its white group: shaded paper becomes the dark group. Each part of the frame is divided
  by the white level around it: shrink to 1/16 by halving four times (a mean of 2 x 2 each time - a sparse sample made
  a blotchy map that lost codes), the white level = a CLOSING of that map (the brightest block within REACH 2, then
  the darkest within the same reach: bars and print are filled with the white around them, while the edge of a shadow,
  of glare, of the sheet stays where it is - brightest-only read 176 codes of 200 under a hard-edged shadow, the
  closing 200), a 3 x 3 smooth, then the canvas's "color-dodge" blend (picture / (1 - layer)) of the small map drawn
  back over the frame. WHAT IS NOT PAPER IS LEFT ALONE - blocks under DARK0 (17%) of the picture's own white (the level
  1 block in 100 is brighter than) keep their brightness, a ramp to DARK1 (25%): a mat lifted halfway raises the row's
  dark group and the threshold with it (45 degrees fell from 123 codes to 91). RELATIVE cut-offs, not fixed levels:
  with 40/60 a dim scene read 157 of 200 where it read 183 untouched; relative, 200. Nothing bright in the picture
  (white under 64): left as it is. dodgeWorks() tries the blend (100 under 128 must give 201) and the halving (a
  black-and-white board must come out grey; SMOOTH = the first smoothing setting that does) once; where either fails
  the frames are read as before and the report says lightEvened false.
  Simulated, four frames of 50 codes, whole pass + quarters (the whole pass alone in brackets), as it is -> evened:
  his depth of shadow at 9 inches 186 (120) -> 200 (199); a hard-edged shadow 183 -> 200; a table sharing the rows
  with the sheet (a foot away): mat 158 -> 191, grey felt 87 -> 183, wood 107 -> 190; a dim scene 183 -> 200; the
  plain sheet 190 -> 193; 45 degrees 123 -> 133; slabs in 4K 104 (72) -> 105 (89). HIS OWN SCREENSHOT through the
  same code (apptest3/realeven.py) comes out with the shadow gone - the before/after picture he was sent.
  THE BOOSTED FRAMES (plan.boost 0.7): the reader's threshold 2/3 of the way to white suits crisp print; in a small or
  tilted code the thin white gaps no longer reach white and are called black. Where there is print (a block's own mean
  under its white level) the divisor becomes white^(1-boost) x mean^boost: 45 degrees 133 -> 171, the plain sheet's
  whole pass 146 -> 174 - but at 9 inches one code of 200 is lost to it, so it is one kind of frame among three.
  THREE KINDS OF FRAME BY TURNS (app.js scanFrame, k % 3): evened; evened + boosted; the LocalAverage frame AS IT IS
  (the safety net if evening hurts in a light no test picture had; a QR never needed it). In the app on the simulated
  cameras, g11k -> g11l: his shadow at 30% 28 of 40 -> 40; 45 degrees 39 -> 46; a foot away with the shadow 46 -> 50;
  far 47 -> 50; the plain sheet, the slabs (38) and the pausing hand unchanged; ~4.5-5 frames a second as before.
  Test mode counts the whole-frame pass's codes on each kind (report wholePassCodesPerFrame {evened, boosted, plain})
  and remembers for every code which kinds ever read it (the report list's 7th field: letters E, B, P). THOSE NUMBERS
  FROM HIS PHONE SAY WHAT EACH KIND IS WORTH THERE - read them first, then set the turn (drop the plain frames to one
  in six, more or fewer boosted). The simulation is EASIER than his table: at his depth of shadow (43%) g11k still read
  all 40 codes in view within a second and only stalled (28 of 40) at 30% - real frames are harder than simulated
  ones, and only his test counts.
  GLARE cannot be evened (the dots are 255): the worker counts the blocks blown out (t.glare), and while codes are
  read but no NEW one has come for 4 s and over 1.2% of the picture is blown out, the picture says "Glare - shift or
  tilt the phone a little" (not once a whole test sheet is read).
  THE MAP OF THE SHEET (app.js sheetCard, TEST_SHEETS = the 400 numbers of slab-barcode-test-key.csv, checked against
  it): with a printed sheet in view Test mode shows "N of 50 read on sheet S", the counts by kind, the sheet as a
  5 x 10 grid (green with the second a code was first read, OUTLINED if no plain frame ever read it, red if never; C =
  CGC, P = PSA Code 128, I = PSA ITF) and nine short lines of numbers (version, size, lens, fps, light; seconds,
  frames, most codes in a frame; whole / quarter / evening ms; codes a frame even / boost / plain; frame counts;
  never plain / boost only / plain only; sharpness, glare %, only enlarged; seconds to 10/25/40/45/50 codes; codes not
  on a sheet). After Stop the page scrolls to it: ONE SCREENSHOT carries what the pasted report did. Copy report still
  works (/home/claude/check_report.py reads it; rewrite it from this note if the session's files are gone).
  Known limits: a code under glare waits until the glare moves; the white level is a 16-dot-block map, so a code right
  on a razor-sharp shadow edge can still fail in that frame. Test pictures: /tmp/claude-0/ga/bc5 (gen.py NAME BG DIM
  SHADE [x|-] [dots per mm] [t]; EDGE=12 for a hard shadow edge) on mats, felt, wood, dim scenes, close up, straight
  and tilted; apptest3/shade_bench.py runs the worker's OWN evenLight() on them (VARIANTS: "W" as shipped, "W0"
  brightest-only, "R1"/"R3" other reaches, "B0.7" a boost), realeven.py runs it on his screenshots, card.py records a
  Test run at phone size and screenshots the map, camwatch.py / camwatch2.py end or shrink the camera's picture under
  the app, glare.py watches the glare hint.
  HOW g11l WAS PUBLISHED - THE ROUTE FOR A BIG PATCH: its diff was 54 KB, too long to type into the GitHub connector's
  push_files without a slip (every byte passes through the model; an added line with a typo still applies). The two
  files, written as /home/claude/g11l.diff and g11l.msg, were UPLOADED BYTE FOR BYTE through Brett's signed-in Chrome:
  a new tab at github.com/driftcodedev/biotech-catelog/upload/main/patches, the Claude-in-Chrome file_upload tool on the
  page's file input (it takes files under the session's working directory /home/claude; /mnt/user-data/outputs was
  refused), the commit summary "patches: <name> (apply)", "Commit directly to the main branch", Commit changes. The
  apply workflow ran as for any push, and the uploaded blobs' hashes equalled git hash-object of the local files. Tell
  Brett when this route was used. (The container's own git cannot push: its proxy holds no credential for the repo.)
  The site run that followed (#205) built fine and its DEPLOY job failed again ("Deployment failed, try again later" -
  GitHub's side, as with g11j); "Re-run jobs > Re-run failed jobs" on the run's page in the same signed-in Chrome
  published it in 1m 18s - quicker than another patch. Live at 02:07 UTC, the four app files byte-identical to the tested.
  g12 (2026-11-10, the same evening) - THE BUILD THAT COLLECTS DATA. Brett's plan: "I'm going to try it two more times" -
  this build, his test, a second build from what the test shows, then "I'll probably test it against Scandit". "I feel
  as if the previous builds have not been effective enough because the data that was collected from the test runs was
  insufficient ... if there's any stuff you can add to the build for collecting data, then please do so on the video
  side." He would like a screen recording to be enough; he has NO real slabs (only the Staples sheets); he opens the
  scanner from its Home Screen icon; he AirDrops files to the Mac and drags them into ~/Pokemon (the folder connected to
  the session: device_list_dir / device_stage_files there - never ask for Downloads). And: "this is just one lighting
  condition ... the angles are going to be different. Everything is going to be different ... I want this test to
  translate across other conditions." A screen recording has a third of the camera's detail - the bars are not in it -
  so until now the reader was tuned on simulated pictures only. g12 (the reader itself is g11l's, unchanged):
  - THE TESTS TO RUN (app.js TEST_PLAN, 8 of them; localStorage ssc-test-step): Test mode names the next test under the
    record button and in its card (arrows to go back/on): sleeve + room light at 9 in; Light on; bare paper; as far as it
    reads; tilted 45 degrees; a steady sweep; another light (dim / a side lamp); his choice. Every recording is a test of
    its own now (no "tap Clear"), and Stop moves on to the next one.
  - ON SCREEN FOR A SCREEN RECORDING (paintLive, beside the Stop button, every frame): frames a second and the kind of
    the frame just read (E/B/P), sharpness, glare, the whole pass's last count on each kind, seconds since a new code,
    pictures kept; and a 5 x 10 map of the sheet - bright = read in the frame just read, dim = earlier, dark = never.
  - "SAVE TEST DATA" (buildTestZip / zipStore / saveTestData; made at Stop so the tap can open the share sheet at once;
    navigator.share with the file, else a download): scanner-test-g12-t<N>-<date>-<time>.zip =
      report.json: the old report + test {number, of, what}, browser, homeScreenApp, codes[] (every code, numbered),
        frameFields + frameLog (one line a frame: ms since start, kind, deep, sharpness, glare per mille, whole-pass
        codes, reading / evening / whole / quarter ms, cut, picture kept, the codes read), pictures[] (file, when, read
        as which kind, sharpness, glare, the camera's settings, every code read in it with its four corners),
        evenedPictures[], keepSettings;
      frame-NN-<s>s-<ev|bo|pl>.jpg: up to 10 frames AS THE CAMERA GAVE THEM (JPEG 0.92, made in the worker before the
        evening: plan.keep): the first a second after the first frame, then every 1.5 s; past 10, every other one goes
        and the gap doubles - so the file is ~25 MB at 4K however long the test runs;
      frame-01-middle-lossless.png (640 x 640): what the JPEG costs, how grainy the camera is;
      evened-<ev|bo>-frame<N>-quarter-size.jpg: the evened picture as the phone made it - compare it with our own
        evening of the same frame (does Safari's blend equal Chromium's?).
    A reminder if the last test's file was not saved when the next recording starts (a second tap goes on).
    g12a (20 minutes later): under the button, "...or share them as N separate files" (saveTestData(true): the same
    pictures and report.json as files of their own, named <zip name>-<file>) - for a phone whose share sheet refuses a ZIP.
  - WHAT TO DO WITH THE FILES: copy the frames into a real-picture set (/tmp/claude-0/ga/real/<test>/), run them
    through the worker's own evenLight + the reader (apptest3/shade_bench.py takes any pictures) as plain / evened /
    boosted, compare with what the phone read in that frame (pictures[].reads) and over the run (frameLog by kind);
    then put the REAL frames through extra shadows, tilt, blur, dimming and glare here, so build 2 is tuned on a spread
    of conditions and not on one table under one lamp. Check the report's "not on a sheet" codes (misreads) too.
  - Not tried on an iPhone: convertToBlob in the worker (the hello message says: SCAN.blobOk; without it the file holds
    the numbers only) and sharing a .zip from a Home Screen app (the note under the button says what happened).
  - Tests: apptest3/zipcheck.py (records, saves, opens the file), longrun.py (thinning, the reminder).
  CARD LADDER THAT EVENING: the evening check came 1.5 h late (the long publishing turn held the session) and the loop
  had read 6 pages since 8 pm; restarted at 02:11 UTC it ran about 2 pages a minute. Brett: the Mac is awake and plugged
  in from 8 pm to 7 am, so it was NOT sleep, and he wants no keep-awake. What was seen: nothing read from 01:00 until the
  Chrome extension was first used (the first card-inbox batch at 01:53:06, the minute a tab was created). Cause not
  established - compare pages_today with the clock at every check, and during long turns check the tab by hand.
  g13 (2026-11-10, in the night after g12a) - THE LAST BUILD OF THE SCANNER: THE CODES ARE FOUND FIRST, AND READ WITHOUT
  DECIDING BLACK OR WHITE. Brett ran seven of g12a's eight tests (not "bare paper": "I do not have the barcodes in bare
  print form. I only have them in laminated form") and AirDropped the seven files to ~/scan-test on the Mac (a second
  connected folder, for these files only). His words: "the whole light on thing, I don't think we should be testing that
  because I'm not going to be able to put my light on at a vendor show ... I don't want to" (so: no advice about the
  Light anywhere any more; the button stays). "The moving while scanning wasn't that effective, and ... most
  importantly, depth is very much limited ... in step 8, I got 1 read, and depth is one of my biggest concerns. I want
  to be able to read codes more than 2 feet, or at least 2 feet instead of 1 foot away." "If you come across something
  that has a lot of potential, then go through with it. If you don't ... we don't have to go through the build. But if
  you do go through with the next build, it will be the last build to the scanner app. And after that, I will try to
  use and compare it to Scandit's free trial ... do the best you possibly can." And: look first for what others have
  built ("maybe try seeing if there's a GitHub code already around").
  - WHAT THE SEVEN FILES SHOWED (all sheet 2, 1x, 4K 2160 x 3840 at 30 fps, iOS 18.7; /tmp/claude-0/ga/real/t1..t8,
    gt.json = every frame registered against the sheet's PDF, so each code's place and number is known): codes read
    over the whole test 37/50 (+1 wrong), 47 (+2), 33, 38 (+1), 2 (moving), 23 (+1, dim), 1 (two feet). His phone read
    2.5-2.9 frames a second: 343 ms a frame, 139 of them the evening. Detail (camera dots per millimetre -> dots per
    thinnest bar): 9 in 12.0 -> 2.1 (PSA Code 128) / 2.5 (CGC) / 3.3 (ITF); 13 in 8.1 -> 1.4 / 1.65 / 2.2; dim room 10.5;
    two feet 4.7 -> 0.8 / 0.96 / 1.3: UNDER ONE DOT A BAR, which no reader reads - with the 1x lens. The moving test's
    frames were smeared (sharpness 38 against 200-400). In ONE frame g12a read 49% of the codes in view at 9 in, 69% in
    the second test, 22% at 13 in, 15% tilted, 7% in the dim room. Why: zxing looks at one row in seven of a 3840-high
    picture (rowStep = height / 512), decides black or white with one threshold a row, and measures run lengths - at
    1.4-2 dots a bar the runs come out wrong, and sometimes wrong in a way the check symbol accepts (the 5 wrong numbers).
  - WHAT WAS LOOKED FOR FIRST (2026-11-10): no open-source reader for the web does better at this detail - zxing-wasm
    3.1.6 (what the app has) is the newest zxing-cpp; ZBar-wasm, rxing/wascan and Quagga are not better on bars under
    two dots; Safari's own BarcodeDetector is switched off (a feature flag) on iOS 17-26. The paid SDKs (Scandit, STRICH,
    Dynamsoft) win by finding the code first, cleaning its picture and using decoders of their own. The method taken
    from the literature: Gallo & Manduchi 2011, "Reading 1-D barcodes with mobile phones using deformable templates" -
    compare the grey line with every pattern as blurred, never binarize. (Brett's earlier Reddit / GitHub links were in
    a part of the conversation that could not be read back; nothing of them was used.)
  - HOW g13 READS A FRAME (scan-worker.js -> finder.js, which is two files in one: /tmp/claude-0/ga/fx/finder.js and
    tdec.js, concatenated; under Node they run on the real frames):
    1. FIND (SlabFinder.find): per 8 x 8 block, how much the green changes across, how much down, and whether the two
       change TOGETHER. Bars standing upright: much across, little down (findBoxes side 0; on its side: side 1; each
       within about 25 degrees). Bars ASLANT: both, and in step - the products of the two changes summed over a block
       and its eight neighbours are at least DIAG.rho 0.6 of what they could be (findSlant; print has both but not in
       step). Blocks join into patches (aslant: only blocks pointing the same way within 12 degrees, and across gaps of
       up to 4 blocks along the code); a patch that is long and thin (2.2 to 1, 80 dots or more) is a box. LINES ARE
       NOT CODES (dropLines): a label's border or a case's edge a few millimetres from the code is a "bar" as far as
       a block can tell, and the patch became a code with a fence post through it - thrown out (on Brett's frames with a
       line drawn 1.5-2.5 mm from each code's ends: 4 of 47 read, 1 of 50, 0 of 50; now 36, 39, 37 - as without lines;
       found because the old simulated slab video read 6 codes of 36: his sheets have no borders, real labels do).
       Blocks in a run of 6 or more ACROSS the code with nothing beside them along it go before patches are made; a
       patch with columns much taller than its code rows are many is cut down to the code (patches: core rows, line
       columns). The biggest 110 patches are cut (none over 1,600 dots long or 200 thick), until 80 hold bars.
    2. CUT (prepare): a straight box by SHEARING (shearPatch: every column of the patch is one column of the picture -
       no blending along the code - and climb() follows the code if the cut is not quite along it); a slanted box by
       TURNING (turnPatch: cubic, each row a third of a dot further along than the one above, so the rows hold the code
       at three places between the dots). barRows finds the rows with bars; lean() the lean of the bars that folds the
       rows crispest; rows that do not agree with each other (minFold 0.5) are print and dropped.
    3. LINES (lines): the rows folded into lines of brightness at 3 samples a dot (2 or 1 for a code filling the
       picture) - the two halves and four quarters of the rows, each evened (the white level along the line: a closing,
       then smoothed; its darkest 2% = black) plain and sharpened two ways: 18 lines a box, stacked as one small grey
       picture for zxing (formats Code 128 + ITF, GlobalHistogram, minLineCount 1, no turning, every row looked at).
       And the whole fold, evened, in LINEAR light (grey ^ 1.6), for:
    4. THE GREY-LINE CODE 128 READER (SlabC128.decode, tdec.js): the 103 patterns as they look blurred by 0.22-0.8 of
       a module, each symbol of the line correlated against all of them (the 16 best again a third of a module either
       side), and by dynamic programming over the running check sum the best reading WHOSE CHECK SYMBOL AGREES - with
       its fit (mean resemblance) and its gap (how far ahead of the next best). Lengths 7 to 13 symbols (8 digits and
       up: a dashed line read as "2525" once, strongly); the code is the widest GROUP of bars in the line (no white
       wider than 6% of the code inside: a border beside the code is a group of its own); read left to right and,
       unless strong already, right to left (a slab lies any way round; the way that read strongly last goes first).
    5. HOW SURE (decide; then scan-worker's add()): A sure = the grey-line reader and zxing read the same Code 128
       (or a QR / Data Matrix from the whole pass); B strong = the grey-line reader alone with fit >= 0.86 and gap >=
       0.11 (0.2 when the blur is 0.66 of a module or more), or zxing's ITF on 4 lines or more; C weak = fit >= 0.84
       and gap >= 0.08 not blurred, zxing alone on 2 lines where the grey-line reader sees no Code 128, or a linear
       code only the whole-frame pass read. app.js sighted(): a number COUNTS at NEED 2 points - A 2, B 1, C half - the
       same rule at a show and in Test mode (testRead). Every recording starts the tally anew.
    6. THE WHOLE-FRAME PASS (plan.full, one frame in four; every eighth for any code at all in Test mode): zxing on the
       frame as it is - the QR codes, and a net under the finder. (zxing on his frames as they are gave 562 linear
       readings, none wrong: g12's wrong numbers came from the evened / boosted / enlarged passes, which are gone -
       and with them 139 ms a frame.)
  - WHAT IT DOES ON HIS FRAMES (fx/bench5.js; sure + strong per frame against g12a's whole pipeline per frame): 9 in
    83% (49%), second test 91% (69%), 13 in 64% (22%), tilted 44% (15%), dim 74% (7%), moving 0 (0), two feet 0-1 code
    (0). The same with the frames turned a quarter and upside down (bench6.js), turned by 3-80 degrees (bench7.js;
    before findSlant: nothing between 25 and 65 degrees), and with border lines drawn in (bench8.js). Wrong numbers
    among sure and strong readings: none, over all of those (gstat.js: 2,330 grey-line readings, 574 of them wrong;
    1,523 strong, none of the strong wrong - every wrong one was ahead of its runner-up by under 0.08). Node here: 85-175 ms a frame with 50 codes in view (find 25-45, cut 4-20,
    lines 10-45, zxing 4-17, grey-line 30-55); his phone ran g12's zxing about 1.7 times slower than this machine.
    In the app, in Chromium, on a fake camera made of his frames (apptest4/run.py; the frames loop, so a test is 5
    frames seen many times): 9 in 49 of 50 counted in 12 s, 40 of them in the first second; dim room 49; 13 in (a part
    view) 39; tilted + upside down 40; turned 30 degrees 43; with border lines 41 - and no number that is not on the
    sheet. g12a's own totals for those tests on his phone: 37, 23, 33, 38.
  - DEPTH. Two feet with 1x is under one dot a bar: g13 moves 1x from "9-10 inches" to about 13-14, not to 24. Two
    feet and more is the 3x lens (the 1x | 3x buttons on the picture; "Back Telephoto Camera" is in his phone's list):
    3x at 2 feet shows a code as 1x does at 8 inches, at 3 feet as at 12. When the codes the finder sees are under
    SMALL_LEN 125 dots long and nothing new has counted for 4 seconds the picture says "Too far for 1x - move closer,
    or tap 3x" (paintScan; "Too far for 3x - move closer" on 3x; "Nothing readable - hold still, about a foot away"
    as before when nothing is seen at all).
  - TEST MODE (TEST_PLAN, 8 tests, localStorage ssc-test-step13): 9 in 1x; 14 in 1x; 2 feet 3x; 3 feet 3x; tilted;
    the sheet turned (side, upside down, aslant); moving with pauses; his choice. The map: green = counted (outlined:
    by the grey-line reader alone), AMBER = sighted but never surely enough to count, red = never. The numbers beside
    the Stop button: frames a second, sharpness, glare, boxes kept / found, this frame's A B C, seconds since a new
    code, pictures. report.json: timing {pixels, find, lines, zxing on lines, grey-line, whole pass}, perFrame {boxes,
    sure, strong, weak}, codes counted and "sightedButNotCounted", countedBy, the list with each code's A/B/C
    sightings and readers (g / z / w), the frame log (LOG_FIELDS), pictures with every reading's class, readers, fit and
    gap; and lines-frameN.png: the first kept frame's lines as zxing got them.
  - NOT TRIED ON AN IPHONE (nothing here can be): how long a frame takes there (the report's timing says), the 3x
    lens with the finder, the lines picture (a PNG made in the worker). So there is a net: should the finder throw
    there, the frame goes to the whole-frame pass instead (its linear codes then strong: two sightings count), and
    Test mode's numbers end in "FINDER ERROR: ..." (report.json finderError) - tried here with a finder made to throw:
    24 of 50 counted where the finder gives 49, which is also what g13 adds over zxing alone on those frames.
  - Tools: /tmp/claude-0/ga/fx (finder.js, tdec.js, zx.js = the app's zxing under Node, bench5-8.js, gstat.js),
    realtools (rf.py registration, mkrot.py turned frames, mklines.py border lines), apptest4 (mkcam.py: a .y4m fake
    camera from the real frames; run.py Test mode end to end + the file; real.py a real table with PSA and ntfy
    stubbed; video.py a video file + the offline cache; hint.py the words on the picture).
  - WHAT TO REMEMBER: (1) simulated pictures were too easy and the printed sheet has no borders - try every change on
    REAL frames, and on real frames with what a real slab has around its code; (2) a check symbol is one chance in 103:
    a reader that tries hundreds of times a minute needs a second witness (another reader, or another frame) before a
    number counts; (3) a phone held still shows the same misreading again and again - the weak class had to be made
    stricter after a looping test counted one four times.
  g13a (the same night, an hour after g13 went up; found by going on trying REAL frames in ways his seven tests had
  not - each of these would have been a bad surprise on real slabs):
  - A LINE BESIDE A CODE THAT LIES ASLANT, AND TWO LINES SIDE BY SIDE. dropLines stepped in whole blocks and asked for
    exactly one block's width: a border beside a code turned 30 degrees crosses the blocks in a staircase and stayed
    (3 codes of 47 read, 1 of 50), two lines side by side stayed at any slant (8 of 47). Now: at most LINE_WIDE 3 blocks
    in a row along the code - counting only blocks at least half as strong as the block itself - and LINE_MIN 6 or more
    across it, stepped in the code's own direction; and a slanted-stripe block must itself be a quarter as strong as
    its strongest neighbour (the "in step" test pools the neighbours, so faint blocks beside a line borrowed it and
    made the line a band). Now 29-33 of 47 and 34-40 of 50 (bench7.js on real/rot/xt*: the border-line frames turned
    30 and 45 degrees), about as without the lines (32-33, 38-40).
  - CODES SEEN FROM CLOSE BY. A real frame's middle enlarged (real/scale, bench9.js): 1.5 times (as from 6 inches)
    13 codes of 32 read, twice 6 of 18, three times none - bars many dots wide leave a block of 8 with one edge or
    none, and the patch falls to pieces. blockSums now also keeps COARSE sums (16 x 16 blocks, changes over 4 dots, at
    two dots of each block row; the same rules with nr doubled), find() takes the coarse level's boxes of coarseMin
    280 dots or longer and drops the fine pieces lying on them (unless a fine box is the whole code): 21 of 32, 14 of
    18, 4 of 4. Nothing changes for smaller codes.
  - A FAINT CODE (a label behind glass, haze, a frosted case). A real frame at 45% of its contrast (real/deg "flat",
    bench10.js) gave NO BOX AT ALL: 0 codes of 47 and 0 of 50 - the stripe threshold T was 0.22 of a block's
    brightness. T is 0.08 now: 33 and 36 (the readers even the light themselves, so once a code is found its contrast
    hardly matters), and the full-contrast frames read a little better too (9 inches 86%, tilted 46%). More patches
    pass, so the caps (110 cut, 80 kept) are reached on a full sheet: about a sixth more time a frame there.
    bench10.js also holds grain (fine), blur (0.8 dots fine; 1.3 dots: half at 9 inches, hardly any at 13), a dark
    picture (fine), a strong lean (fine).
  - THE FAINT CLASS D. The grey-line reader's weak readings (fit >= 0.84, ahead by 0.08) are class D now, apart from
    C: over all 106 test frames (as they are, turned, with lines, enlarged, made worse: 3,985 grey-line readings,
    1,071 of them wrong) the strong ones were 2,479 right and none wrong, the faint ones 87 right and 1 wrong - and
    a fake camera that looped one blurred frame showed that wrong one four times, so it counted. A D sighting is
    half a point as C is, but a number counts only with at least one SOLID point (A, B or C): app.js tally().
  - blockSums' inner loop is written out dot by dot for inner blocks (the same sums to the bit, a fifth quicker).
  - In Chromium on fake cameras (apptest4): close views 25 and 21 counted; faint frames 46; a mix of grainy, blurred,
    dark and leaning frames 50 with the wrong one only "sighted"; the earlier views 48-50, 41, 42. No number that is
    not on the sheet counted anywhere. sw.js: ssc-v14; the app says g13a.
  g13b (half an hour later) - A PICTURE FULL OF TEXTURE THAT RUNS ONE WAY (a wooden table's grain, a woven cloth; made
  up here: real/tex, bench12.js - nothing is ever "read" in them, but with T at 0.08 a slanted fine grain gave 100
  slanted patches and took 150 ms to cut, 290 ms a frame). Patches are now cut in order of PROMISE - area x contrast
  squared (each box's .con: its blocks' change across the stripes against their brightness: bars 0.2-0.4, print
  0.1-0.2, grain 0.09) instead of by size alone, and the cutting stops for the frame after cutMs 120 ms: 200 ms, and
  a real sheet laid over that grain reads as on a plain table (39 codes counted in Chromium, none wrong). Every other
  suite reads as with g13a. The app says g13b; sw.js: ssc-v15.
  THE NUMBERS TO QUOTE (final, fx/bench5.js, sure + strong per frame, g12a in brackets): 9 in 86% (49%), light-on test
  91% (69%), 13 in 63% (22%), tilted 47% (15%), dim 74% (7%); quarter turns and upside down the same; any angle the
  same; with border lines the same; a faint frame 70-75%; from close by 65-80%.
  CARD LADDER THAT NIGHT: restarted by hand at 03:47 and 05:24 UTC (each time the loop had done 180 pages), now always
  with KEEP - a Web Lock ("clrun-keepalive") held for good and a watcher that logs freeze / resume / visibility to
  localStorage clr-freeze-log; the topic and key are carried over the reload in sessionStorage (and removed), so they are
  never read out. With it the hidden tab ran 110-119 pages an hour for hours and the log shows no freeze: 233 pages at
  04:13, 295 at 04:44, 332 at 05:03, 370 at 05:24.
  g14 (2026-11-10, the same day; Brett after reading g13b's report: "the speed at which they were scanned ... matters
  too", "is there a way to incorporate depth data?", "is it possible to collect motion data. i want you have access to
  literally all data during the barcode test experiments so that we can successfully optimize its reading abilities",
  then "yes do that ... i want to be on par with scandit"; his K&F polarizer arrives that day - TESTS WAIT FOR IT).
  The reading itself (finder.js, the grey-line reader, the classes, NEED) is g13b's to the letter: finder.js gained
  only what the log needs (decide(lay, zres, dbg) -> every box's grey-line and zxing readings; job.why[ci] = why a box
  was not cut: [1] over a limit, [2, rows], [3, rows, fold]) and reads the 138 real test pictures exactly as before
  (4,043 readings, g14t/dump.js). What changed is WHICH frames are read, how many, and what a test leaves behind.
  WHAT THE SEVEN FILES SAID ABOUT SPEED (g12a, on his phone; each frame's time is in report.json's frameLog): held
  still at 9 inches, 11 codes in the first second, 33 by 3 s, 36 by 4 s, the 37th at 11 s; at 13 inches 6 / 21 by 3 s /
  33 by 14 s; tilted 15 / 32 / 38; dim 4 / 5 / 23 at 13 s; moving 2 at 6 s; 2 feet 1 at 9 s. So close and still, what
  could be read was read in 2-3 s (the misses were codes it could not read, not time); at 13 inches and in dim light
  the codes trickled in - there a frame's yield is the speed. AND: in every test the blurrier half of the frames gave
  about half the codes of the sharper half (plain frames at 9 in: 11.6 against 23.0 codes a frame; 13 in: 5.4 against
  10.7; tilted 7.2 against 15.0) - a hand trembles and the focus hunts even when "holding still" (sharpness 197-627 in
  one test).
  THE SCANNER, THREE CHANGES (all three also at a show, not only in Test mode):
  1. TWO READER THREADS (app.js: SCAN.pool, newReader, workerReady, readerFree; readImage picks a free one). Each is
     scan-worker.js with its own zxing and finder; frames go to whichever is free; results come back in any order (the
     tally does not mind). readersWanted(): 2 when Fast reading is on, unless navigator.hardwareConcurrency says 1 (an
     iPhone's Safari may own up to only 2 of its 6 cores; report.json's platform.cores will say); localStorage
     'ssc-readers' = N forces N. A reader that stops takes only its own frames; with none left the page reads, as
     before. readersNow(): with Fast reading off for one test (TEST.old) the second reader sits it out.
  2. THE PICK OF THE SHARP FRAMES (app.js: FW, probe, pick, fwArm/fwStart/fwStop/fwWatch, scanFrame). The camera's
     frames come through requestVideoFrameCallback (a 50 ms timer asks instead where a browser has none or it falls
     silent for 250 ms). When a reader is free the page takes the frame as a bitmap (createImageBitmap - what a reader
     is handed anyway), draws 320 x 320 dots of it - where the codes were last found (the worker's t.cen, moved only
     when it is 160 dots elsewhere, and then the looks so far are forgotten) - into a small canvas and takes the
     variance of their Laplacian. The frame goes to the reader if that is >= GATE.hi (0.6) of the sharpest look of the
     last 1.5 s; after GATE.soft (150 ms) of waiting GATE.lo (0.4) will do; after GATE.hard (300 ms) anything goes.
     Every fourth frame read is not judged at all (so nothing can be passed over for good - found with a fake camera
     that loops different views: without this a close-up test counted 16 codes instead of 20). When the looks of the
     last 1.5 s are all within GATE.calm (0.88) of each other there is no looking for 600 ms (a phone on a stand). If
     taking and looking costs over GATE.slow (70 ms) a frame on average, the pick switches itself off for the recording
     (event 'pick-off'). THE LOOK IS TAKEN OF THE BITMAP: looking at the <video> and then taking the bitmap gave, in
     Chromium, the NEXT frame in about 3 frames of 100. On a fake camera whose frames are sharp, sharp, half-blurred
     and three times blurred by turns (apptest4/jitter.y4m): g13b's way read 59 readings a second, two readers 102,
     the pick with one reader 99, both 120-138 - and of the frames read 20-26 of ~33 were the sharp ones instead of 3
     of 39. Whether a real hand's frames differ as much as his seven files say will show in the next files (every
     frame's look is in the log; the video holds every frame).
  3. THE WHOLE PASS MAY NOT CONTRADICT THE FINDER'S READERS (scan-worker.js: claims, given, t.clash). Found by a
     replay: with Fast reading off, the 13-inch camera counted 530231271720 - zxing on the whole frame misread the
     code 150231577 (check symbol agreeing) each time the looped frame came round, four weak sightings = counted; the
     grey-line reader read that very box right and strongly every time. g13b had this hole. Now a LINEAR reading of
     the whole pass is dropped when it lies on a box (its middle within 0.6 of the box's length) where the finder's
     readers gave ANOTHER reading class A or B; never when the finder's readers gave that same reading a class
     anywhere in the frame. (A first version also let the grey-line reader's unclassed readings of fit 0.8+ stand in
     the way: wrong - on poor frames those are wrong more often than zxing, and a camera of grainy, blurred, dark
     frames counted 44 instead of 49-50.) On all 136 real pictures (g14t/clash.js): 685 linear whole-pass readings,
     the one wrong one dropped, no right one; the 15 right ones only the whole pass had all stay (the net under the
     finder is whole). report.json: wholePassReadingsDropped {count, texts}.
  Also: detailOf counted a 9-digit Code 128 as 90 modules; it is 101 (an odd digit costs two symbols) - Test mode's
  dots/bar for PSA's 9-digit codes was 12% high.
  DEPTH, AS FAR AS A PAGE CAN HAVE IT. No web page gets an iPhone's LiDAR (Safari has no WebXR, no depth stream), nor
  the Measure app's numbers, nor a live focus distance (getCapabilities gives only focusDistance.min, 0.15 m). But the
  codes are rulers: PSA's are 17.5 mm long, CGC's 18.4, modules 0.173 / 0.204 mm. His ruler distances and the grey-line
  reader's dots per module (g14t/calib.js) give the camera's scale at 4K: FPX 2,750-2,800 at both 9 and 13.4 inches
  (2,775 used; the finder's boxes run long: FPX_BOX 2,900; 3x = x 77/26). app.js inchBox (a frame's median box) and
  inchCode (each reading): Test mode shows "~11 in" live and logs it per frame and per code - within a few percent on
  his own tests.
  WHAT A TEST'S FILE HOLDS NOW (buildTestZip; scanner-test-g14-t<N>[-pol]-<date>.zip, 50-100 MB with the video):
  - report.json: as before, plus conditions {polarizer, distanceMeasuredInches, note} (Test mode's switch and two
    boxes), app {fastReading, readers, framePick, framesPassedOver, waitedMsMedian, lookMsMedian, cameraFramesSeen,
    video}, timing.copyMs / drawMs / roundTripMs, distanceByCodeSizeInches, tiltDegrees, motion (the permission's
    answer), clock {startedAt, firstResultMs} (frameLog's first column counts from the first frame READ; everything
    new counts from the record tap), events [[ms, what, detail]] (start, camera, video, motion, lens, light, pick-off,
    camera-restarted, app to the background, stop), cameraRaw (every camera opening: getSettings, getCapabilities,
    getSupportedConstraints, the lenses), platform (at Stop: is there VideoFrame / MediaStreamTrackProcessor here and
    in the worker, a frame's format and size as a VideoFrame, ms to copy all of it and a 320 x 320 piece - for a path
    that hands frames to the readers without the bitmap), video [{file, type, bitsPerSecondAsked, megabitsPerSecond,
    startedMs, endedMs}], frameLog with 16 more columns (LOG_FIELDS: taken ms, camera frame number, reader thread, the
    pick's look, ms waited, copy / round trip / draw ms, zoom, brightness mean / 1% / 99%, blown out %, grain,
    distance, tilt), list with first-sighted and counted ms and nearest / farthest inches.
  - frames.json: boxes[i] for frameLog[i] - EVERY box the finder found, read or not (BOX_FIELDS: place, length,
    thickness, angle, contrast, kind, cut or why not, rows, agreement, blown-out %, brightness, the grey-line reader's
    fit / lead / blur / symbols / dots a module / text even when it was given no class, zxing's format / lines / text,
    the class); cameraFrames: every frame the camera showed [ms, media time, number, capture time, the look, handed
    over].
  - motion.json: devicemotion 60 times a second [ms, acceleration x y z, with gravity x y z, turning alpha beta
    gamma] and deviceorientation. An iPhone asks once ("Motion & Orientation"), on the record tap (motionStart is
    called before anything is awaited); TEST.tilt = degrees from lying flat.
  - video-1.mp4 (-2 after a lens change): MediaRecorder on the camera's own stream, H.264 MP4 asked at 4.8 bits a dot
    (40 Mbit/s at 4K), a piece a second, stopped at VID_MAX 200 MB. The kept JPEGs stay (they are what the reader saw;
    the video is a second encoding of it).
  - zipStore takes the CRC 8 MB at a time (crcOf).
  TEST MODE: three switches - Polarizer (set by the plan's step, to be corrected by hand; in the file and its name),
  Video (S.settings.tvideo), Fast reading (S.settings.fast: off = one reader, no pick, as g13b; readersReset) - and
  two boxes (distance measured, a note). The plan is 18 tests ('ssc-test-step14'): 9 in, 14 in, 18 in, 2 ft with 1x
  (3 and 4 are for reading further with 1x - see below), 2 ft and 3 ft with 3x, tilted, turned, moving with pauses,
  glare, his choice; 12: 14 in again read THE OLD WAY (the app itself switches Fast reading off for that test,
  planOld / TEST.old - so the phone says what the two changes are worth); then through the polarizer (13-18): 9 in,
  2 ft 3x, tilted, moving, glare, his choice.
  TESTED (apptest4/run14.py <camera> <secs> <name> [readers=2 video=0 fast=0 motion=1 perm=granted|denied norvfc=1
  nomr=1 noworker=1 nomotion=1 pol=1 note=x], gate.py, real14.py, video14.py; Chromium, 2 cores, so two readers gain
  less than on a phone): the replay cameras count as g13b did - 9 in 48, 13 in 43, tilted 43, dim 50, turned 30
  degrees 43, with lines 41, close 25 and 20, faint 46, made worse 49-50 (the wrong one only sighted), on wood 39, a
  table 48 slabs, a video file 37 - and nothing not on the sheet. Without the frame callback, without MediaRecorder,
  motion allowed / refused / absent, without workers: all run, the file says what was missing. This Chromium records
  H.264 MP4 too (ffprobe: h264 3840 x 2160; ffmpeg cuts frames from it). NOT TESTABLE HERE: an iPhone's cost of the
  bitmap and the look (the file's copyMs, lookMsMedian, 'pick-off'), two readers on its cores and memory, its
  MediaRecorder's real bitrate at 4K, the motion prompt.
  WHAT THE NEXT FILES ARE FOR (the road towards the paid scanners, in the order the data must decide):
  - FURTHER WITH 1x. At 2 feet (0.82-0.97 dots a module, t8's 5 frames, g14t/far.js) the grey-line reader made 45
    readings: 22 right, 23 wrong; of those fitting 0.86+ 17 right and 1 wrong - but nearly all are refused, the lead
    being small at that blur. Right readings came back in other frames (4 codes in 2-3 of 5), wrong ones never did
    (at 13 in: 34 of 36 right texts in 3+ frames of 5, 7 of 72 wrong ones in 2). A rule "the same fitting reading in
    N frames counts" could carry 1x towards 18-24 inches - but a phone held still can show one wrong reading again and
    again, so it needs hundreds of frames with known answers to set N: tests 3 and 4 with their videos. At 2 feet the
    finder cuts ~104 boxes of 250 codes (the 444 it throws out are print, not codes): finding is the other half.
  - MOVING: the gyro against each frame's smear gives the exposure time and how fast a sweep may be; then a "slow
    down" hint and the pick by the sensor instead of by looking.
  - SPEED: if platform says a VideoFrame can be copied in a few ms on the phone, frames can go to the readers as
    they are (no bitmap, no canvas, only the brightness plane) - then every frame could be looked at, or read.
  - THE POLARIZER: glare % and each box's blown-out % with and without, against the light it costs (grain, smear).
  sw.js: ssc-v16; the app says g14.
  CARD LADDER, 2026-11-10 14:39 UTC (Brett: "keep it permanant"): the keep-alive Web Lock and the freeze log are now
  in card-data tools/clingest/browser/common.js (commit e7bf811, blob 846b4a81d02a98d80284d03d5379cbba946504ae; no
  second lock or watcher when the file is pasted again) and both run tabs' cached clr-src-common were renewed to it
  (sha checked in the tab; the old copy kept as clr-src-common-prev). The night of Nov 10: 900 pages, 110-119 an
  hour at every check, no freeze logged; restarts at 02:11, 03:47, 05:24, 07:02, 08:32 UTC.
- SCANS.CSV (2026-11-09, Brett: "when I scan a barcode, the link will appear in the CSV file"): driftcodedev/card-data
  (private), data/scans/scans.csv - each slab once, IN LINKS.CSV'S FORMAT (Brett's screenshot of it, 2026-11-09: "the links
  should populate in the format like this csv"): a "Cert ID" header, then one CSV-quoted HYPERLINK cell a slab -
    Cert ID
    "=HYPERLINK(""https://www.psacard.com/cert/46790116/psa"",""46790116"")"
    "=HYPERLINK(""https://www.cgccards.com/certlookup/6153192005/"",""6153192005"")"
  (PSA's link ends in /psa, CGC's in a slash; scans.row(); dedupe by (grader, cert) read out of the file with scans.slabs_in,
  so any link spelling counts). Don't look for links.csv in his repos or Downloads. Every real slab put on a table (read
  or typed; never sample slabs, never Test mode) is queued on the phone (localStorage ssc-scan-q; ssc-scan-n = sent) and
  sent {type 'scan', t, c: [[grader, cert], ...]} (80 a message) 8 s after the last read, at Stop, after an unlock, on
  'online', at start; no signal = again in 30 s. THE SERVER SIDE IS ITS OWN FILE, scans.py (top level, next to collector.py;
  Brett 2026-11-09: "take the scans part of the code out of collector.py, and put it into a new py ... scans py ... perform
  the same functions"): collector.py only imports it, sets scans.log / scans.DRY_RUN, hands {type 'scan'} messages to
  scans.record() (-> v["scan_q"], links, saved with the state) and calls scans.flush() every cycle, which starts
  scans.push() in a thread: a sparse (data/scans), shallow, blob-less clone at
  data/card-data-scans, fetch + reset to origin/main, add the links not in the file, commit "scans: N slab link(s) from
  Slab Show Scanner", push (3 tries; the other card-data writers - data_archive.yml, research.yml, update_catalog.yml -
  all pull --rebase before pushing, and this touches only scans.csv). card-data is reached with ITS OWN DEPLOY KEY,
  /opt/pokemon-collector/.ssh/card_data_ed25519 (owned by collector; made by Brett in the DO console on 2026-11-09 with
  `sudo -u collector ssh-keygen -t ed25519 -N "" -C "pokemon-collector card-data" -f ...`, its .pub added at card-data >
  Settings > Deploy keys "pokemon-collector (scans)", Allow write access; setup.sh makes and prints it too). No key =
  the links wait (logged hourly); a failed try waits 10 minutes. ONCE A START the collector tries the key even with
  nothing waiting: it writes the Cert ID header if the file lacks one (a real push), else a `git push --dry-run` - the
  log says "Scans: card-data's key works (read and write) ..." or why not (collector.log on the live branch). Tested
  against a local bare repo (file:// remote, uploadpack.allowfilter): header, format, duplicates skipped, a concurrent
  push rebased over, no key = waiting. (page/app/app.js scanLink() is display-only and unused; the collector makes the
  links.)

### RECORD SCANS, THE READS OF THE SCANS, SYNC, HALF GRADES (2026-11-14, g16)
Brett, 2026-11-13/14: a Record scans button under Record purchases sends the show to History > Pre-Sales Spotcheck,
named "Show N" by default (editable; every tap a new set with everything scanned so far; "have it be unlimited"); Start a
new show asks "are you sure" and erases scans.csv at once (the last show's waiting slabs go first); the cert pages he
opens from scans.csv land in the private repo driftcodedev/scan-results, folder scans/ ("only want you to have access to
this file" - never card-inbox/scans, never driftcodedev/scrap; scan-results keeps ONE commit, replaced on every save: never
pull, fetch + reset) and must show on the website and in the app "immediately" (a minute is fine, faster better);
"Sync from phone" on the website and "Sync from website" in the app, the synced boxes reset at midnight ("only sync
values reset"); unmatched certs (not $50+ cards of ours) left out and listed behind a button; CGC half grades: Card
Ladder's exact grade drives the money, a thin half grade is priced one grade DOWN ("rounding down would be safer"), the
PriceCharting columns round half grades down with a symbol, and a cert moves to the grade its grader's page shows.
- scans.py (Brett gave access 2026-11-14 for this): clear() for {type: 'scan_clear'} (a generation number keeps a
  running push from dropping the new show's queue); reads_tick() every 15 s fetches scan-results/scans with this
  machine's OWN read-only key (BASE/.ssh/scan_results_ed25519, made on first run by ssh-keygen; Brett adds the .pub as a
  read-only deploy key on scan-results - the website shows it while sr_ok is false; the private half never leaves the
  droplet), parses each page (parse_read: the same shape as card-data data/certs pages), newest read per cert, and
  match()es it with the site's index: the cert itself, else PSA's own "Sales of Similar Items" certs on the page, else
  words_key (how the grader names the card: PSA year|brand|number|subject|variety, CGC name|set|number|variant|language);
  grade always the page's (grade_key). why: no card / several / no grade data / no grade / not pokemon / wait.
  start_scan_run (Brett's scrap start signal) left exactly as he wrote it.
- collector.py: fast_tick() every FAST_S = 15 s between cycles (and at each cycle's start): read_requests, scans.flush,
  scans.reads_tick; changed reads and "cleared" go out at once on <channel>-scr (signed like the main channel; GitHub's
  raw CDN holds live-branch files up to 5 min even with a query string - measured 2026-11-14), and scan.bin (reads, key
  status, last erase asked/done, each side's plan) + spots.bin (every Spotcheck set) on the live branch. live.gspots now
  only {t, n, file}. gspot sets from the phone (src 'ph'): no slab cap (GSPOT_PARTS 5000 parts), slabs may carry
  null card/grade plus [grader, cert]; head has name, day, minsales, share, nall. gset ({src: ph|web, v: {capital, hold,
  under, ship, bar, share, gate, minSales}}) kept in v["gsets"]. scan_idx() reads scanidx.bin hourly like forecast.bin.
- graded_site.py: scanidx.bin (certs -> [card, grade index or -1], words -> card or 0 = ambiguous, rows -> grades with
  figures; PSA "recent_sales" certs on Brett's pages added); a PC-photo cert whose page (certs/results.csv) shows another
  grade moves to that row (82% of CGC certs agreed on 2026-11-13, nearly all the rest were CGC x.5 filed under x by
  PriceCharting; PSA 99.5%); a half-grade row with no PriceCharting price of its own shows the grade below's: src
  "down:<gk>:<n>:<days>", pc1 [hl, n, "down", gk], PC grade "PSA 8 ↓" - the page draws a ↓ (display only).
- page/graded_fh.js: SCAN hub (scan.bin, spots.bin, the channel every 15 s while Pre-Sales Spotcheck shows), phone sets
  with Name and "Not in our data" columns (pop-up of hyperlinked certs by reason), each phone slab resolved by its read
  (fhsRes), a half grade without its own line looked back one grade down, the key box. page/graded_fc.js: Sync from
  phone (FCG_SYNC in localStorage fcg-sync {day, vals, prev}; a hand-changed synced box is dropped from it; fcgInSave
  keeps the pre-sync capital/hold), the website's plan sent on every change and once a day.
- page/app (g16): READS (scan.bin + the channel every 15 s while open, unlocked and holding real slabs) identify slabs
  (look 'ok', how 'read'; a card you picked/confirmed stays), sl.rdWhy on the link rows; calc prices a thin half grade
  one grade down (x.down, "priced as PSA 8 ↓"); Record scans (pop-up, parts of 40, waits and retries on a refused
  part); Start a new show pop-up puts ['__clear__', t] in the scan queue (sendScans sends in order); Sync from website
  (SYNC_STORE ssc-sync {day, vals, prev}); WKWebView shows no prompt()/confirm(), so the app draws its own pop-ups (#modal).

### SHOW'S TYPED BOXES, RECORD WITH A NAME, NO PSA TOKEN BOX (2026-11-18, g17; sw.js ssc-v20)
Brett, 2026-11-18: % under, the chance bar, at most per slab and min sales "variable ... press it into the box and then
like type the number ... leave the pluses and minus signs ... kind of like how I did with capital"; Record scans AND
Record purchases open a pop-up whose name defaults to Show's name, editable, Enter sends; "remove the PSA API token section
... I do have API, but I don't need to do it through the app".
- page/app: mini() is now − [input data-in="num:<k>"] +; SET_LIM {under [0,60] 0.1, bar [5,95] 0.1, share [5,100] 0.1,
  minSales [0,999] whole} shared by the steppers and typing (setClamp); typing keeps the clamped number at once (the box is
  not redrawn under the finger), leaving the box shows it tidied (setTxt), focus selects it, Enter closes the keyboard.
- recName() = Show's name (else "Show N"). 'record' runs purchasesReady() first (its warnings as before), then #modal kind
  'recpur'; 'recscans' warns first when nothing / locked, then kind 'recscans'; both: "Show name" box (#recname), Enter =
  Record, Cancel sends nothing. gplan part 0 carries name; collector.gplan_record keeps head["name"] for kind gplan;
  graded_fh.js Recorded Purchases shows the name above the date and in the slab list's heading.
- The PSA token box and its Remove link are gone from Show (a token saved before still works for Look slabs up; WHY.token
  now says the slab is named when its cert page is read). Heading "Card data".
- CHECKED HERE (Chromium, synthetic data.bin with 1-6 month tables): every hold 1-6 changes every chance; at most per slab
  10% of $10,000 moved the $1,099 and $1,283 slabs to "Just missed" and 20% brought them back (it bites only on a slab whose
  pay is over capital x share - none of his were at 20%); bar 70 -> no buys, bar typed 3 -> kept at 5; min sales 11 ->
  12 slabs left out; % under 20.5 -> higher chances. The real app/data.bin holds tables for all six holds (126 keys); at a
  1-month hold the real chances run ~40-50% (most slabs under a 50% bar), 3 months ~46-68%, 6 months ~53-76%.

## THE NATIVE TRIAL APP - "Slab Scanner" for the iPhone (2026-11-10, n1; ios/SlabScanner)
WHY. Brett ran 16 tests with the web app g14 on 2026-11-10 (sheet 2: 50 codes; files in his ~/scan-test). What they said:
- the reader got through 5-9 of the camera's ~25 frames a second (125-275 ms a frame with two readers);
- a quarter to two thirds of the frames of every test were blurred (sharp frames 30-76%), worst with 3x;
- Safari on his iPhone (13 Pro Max, iOS 26.6 - Safari's user agent says "18_7") offers zoom, torch, white balance and
  frame rate only: no shutter, exposure or focus control (cameraRaw.capabilities / supportedConstraints in the files);
- right codes of 50: 9 in 50 (half by 2.4 s), 14 in 45, 18 in 34, 2 ft with 1x 3 (1.0 dots a module), 2 ft 3x 41 (+2
  wrong), 3 ft 3x 38, tilted 46 (+1 wrong), turned 44, dim room 44, the old way (test 12) 42 against 45 for test 2;
- five wrong numbers counted in four tests: ITF parts "2517" and "341005", "62501915", "157210701524" twice (the
  cert-format rule below refuses all but "62501915"; not yet fixed in the web app);
- THE POLARIZER (Brett: "if I have to adjust the polarizer every time I change depth or angle, then I don't want to
  use it ... if the polarizer barely makes a difference, then I don't want to use it"): 9 in 50 / 50, 2 ft 3x 41 / 35,
  tilted 46 / 44, dim room 44 / 18 (the picture half as bright); no test had glare in it (glare 0-0.7% of the picture,
  tests 10 and 17 skipped). Its ring must be turned again whenever the phone's angle to the light changes. Verdict: off.
Brett then chose a native app ("it looks like I want to use the app"), THE FREE ROUTE FIRST (a free Apple account:
the app runs 7 days, then is installed again from the Mac; $99 a year for the Developer Program only if the trial is
clearly better - Apple sells no monthly plan), asked for every kind of data ("include any means of collecting data into
the build, so that we can optimize") and for the scanner and the test to be optimized on what the 16 files said.
WHAT IS BUILT (n1, a test reader - not yet the website's lookups / scans.csv; the plan for the full app is a thin shell
around page/app with only camera and reading native):
- ios/SlabScanner/SlabScanner/*.swift (SwiftUI, iOS 17+; ~2,000 lines; the headers of Engine.swift and EngineFiles.swift
  say what and why): the shutter cap (activeMaxExposureDuration: the camera may not choose a slower shutter - "Smart" =
  1/250 with 1x, 1/500 with 3x, one step slower when more than 1 EV too dark at the highest ISO; Auto; fixed caps),
  4032 x 3024 at 30 a second or 4K at 60, focus continuous (not smooth) or locked, Apple's Vision barcode reader on
  every frame it can take, two at a time, in turn on the whole picture (W), four overlapping tiles (Q) and nine (N);
  a code counts when it looks like a cert (slabCert: PSA Code 128 of 8-9 digits or ITF of exactly 8, CGC Code 128 of
  10, or 13 starting 1401) and was read in 2 frames (ITF 3); the LiDAR depth sensor (only with 1x - it is paired with
  that lens; distance at the centre + a 5 x 5 grid ~15 times a second); per frame the shutter, ISO, focus position,
  focus / exposure moving, exposure offset, brightness, sharpness; movement 100 times a second; heat and battery;
  video of every frame (HEVC 24 Mbit/s); up to six lossless frames (the grey plane as .y8) - TO READ THEM AGAIN HERE
  WITH THE WEB APP'S OWN READER (finder + zxing + grey line) and so compare Apple's reader with ours on the same dots;
  Snap = a full photograph read once. TestPlan.swift: 15 tests that set the switches themselves and stop by themselves
  (9 in, 14 in, 14 in without the depth sensor, 2 ft 1x, 2 ft 3x, 3 ft 3x, a shutter sweep at 3x and at 1x - auto,
  1/60 ... 1/2000, 3 s each -, focus locked, moving at 12MP and at 4K60, dim 1x and 3x, snap, his choice).
  The file: slab-native-n1-tNN-<date>-<time>.zip (report.json, frames.json, motion.json, depth.json, camera.json,
  video.mov, frame-NN-WxH.y8, snap-NN.jpg) - Save test data (share sheet, AirDrop), or Files > On My iPhone > Slab
  Scanner > tests. Whole numbers in small units; every file names its fields.
- ios/SlabScanner/SlabScanner.xcodeproj: WRITTEN BY HAND (objectVersion 77, a "synchronized folder": every file in
  SlabScanner/ belongs to the target, the project file never lists sources). Bundle id io.github.bretts600.slabscanner,
  automatic signing; the team (his Personal Team) is in the copy on the Mac only. Debug builds are optimized (-O).
  project.xcworkspace/xcuserdata/brettschroyer.xcuserdatad/WorkspaceSettings.xcsettings puts DerivedData inside the
  project folder - so THE BUILD LOG CAN BE READ from the Mac's shell:
    gunzip -c DerivedData/SlabScanner/Logs/Build/<newest>.xcactivitylog | tr '\r' '\n' | grep -aoE "[A-Za-z]+\.swift:[0-9]+:[0-9]+: (error|warning): [^\"]{0,300}"
HOW IT IS BUILT AND INSTALLED (no shell on the Mac itself: device_bash is a Linux VM that sees the connected folders):
- the project lives on the Mac at ~/scan-test/SlabScannerApp (files put there with device_commit_files from
  /mnt/user-data/outputs/slabscanner; never recommit project.pbxproj - Xcode wrote the team into it);
- Xcode (16.4 on macOS 15.5; it installs on his iOS 26.6 phone) is reached by computer use at tier "click": left
  clicks only - no typing, no keys, NO MENUS (File > Open and Product > Run are refused), no dropdowns. Brett opened the
  project (double-click in Finder), chose the team and the iPhone as the destination - once. A build + install + start
  = one click on the Run arrow (at 245, 18 of the 1400 x 797 window; app_click on com.apple.dt.Xcode, in the
  BACKGROUND - not full control, which would hide Chrome and its Card Ladder tab). Finder would not take background
  clicks while his screen was a full-screen app.
- first time on the phone: "Untrusted Developer" until Settings > General > VPN & Device Management > Trust.
- THE APP ICON (2026-11-23; Brett asked for Deoxys - a Pokemon character, which is not drawn - and chose "A" of three
  original space designs: a graded slab with a gold 10 label and a scan beam in a nebula): SlabScanner/Assets.xcassets/
  AppIcon.appiconset/icon-1024.png (one 1024 px RGB picture, no transparency; Xcode makes the sizes) and
  ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon in both configurations. On the Mac the line went into project.pbxproj in
  place (sed; the team stays) and Xcode asked "Read From Disk / Keep Xcode Version" - Read From Disk. The source is
  ios/SlabScanner/AppIcon.svg (outside the synchronized folder, so not in the app); the web app's icon-180 / 192 /
  512.png are the same picture (sw.js ssc-v24; a home-screen web app keeps its old icon until it is added again).
- A PHONE NEWER THAN XCODE (2026-11-23, Sarthak's iPhone 18 Pro Max on iOS 27.2.1; the Mac is on macOS Sequoia 15.5
  with Xcode 16.4, iOS 18.5 SDK, about 15 GB free - Xcode 27 needs macOS Tahoe 26.6, so no update): Xcode lists the phone
  as "(unsupported architecture)" and its Devices window fails to prepare it ("developer disk image could not be mounted ...
  kAMDMobileImageMounterPersonalizedBundleMissingVariantError"); Run and Installed Apps "+" both refuse
  (com.apple.dt.deviceprep). What worked: once the phone was paired (cable, Trust This Computer), Xcode's automatic
  signing had already put it into the free team profile (ProvisionedDevices 2, made 01:38 UTC Nov 24, expires Dec 1);
  Brett chose Product > Destination > Any iOS Device (arm64) and pressed Cmd-B (menus need tier "full", Xcode is "click");
  the .app was zipped as Payload/SlabScanner.app into ~/scan-test/SlabScanner-Sarthak.ipa; Brett ran in Terminal
  `brew install ideviceinstaller` (1.2.0, libimobiledevice) and
  `ideviceinstaller -u 00008160-000E38322150000A install ~/scan-test/SlabScanner-Sarthak.ipa` -> InstallComplete; then
  Developer Mode on, Trust the developer, open. Test files reach the Mac by AirDrop as before (no Xcode needed). To renew:
  build Any iOS Device again (fresh 7-day profile), re-zip, the same command.
- THE THREE ROUNDS ON SARTHAK'S PHONE (2026-11-23; Brett: "we are going to a vendor show in different light conditions,
  different depths, and different angles, and different motions. i plan on doing 3 builds in total ... an exp test with
  bar code scanners that we printed at staples, show the results, and do it 3 times in summary"; then, of the first plan
  b1 - nine tests that all had the same switches: "they're not automatically changed when I switch from test to test ...
  if you may have any better ideas to design the experiment. This has to be executed flawlessly"). n4's six tests and
  b1's nine were never run; ONE 10-second b1 file came (slab-native-b1-t01-20261123-222806.zip, uploaded to the chat),
  and its camera.json is THE 18 PRO MAX'S CAMERAS (iPhone19,3, iOS 27.2.1):
    main "Back Camera": focuses from 0.2 m, f/1.48 (variable on this phone - not settable from the iOS 18.5 SDK; the
      report logs it at a test's start and end), 4032x3024 at 30 = 70.7 degrees (2,840 dots of focal length; 5,680 with
      the 2x taken from the middle of the 48 MP sensor), photographs 8064x6048;
    TELEPHOTO: FOCUSES FROM 1.16 m (3.8 ft) ONLY, 18.9 degrees (12,100 dots; 24,200 with its 2x), photographs 48 MP;
    the largest video picture of any camera is 4224x3024 - no video above 12 MP.
  A PSA code's thin bar (0.173 mm): main 2x 1.5 dots at 2 ft, 1.3 at 2.5 ft, 1.0 at 3.3 ft; telephoto 1.7 at 4 ft, 1.4
  at 5 ft (double with its 2x). A read needs 1.2-1.5: BETWEEN ABOUT 2.7 AND 3.8 FT THIS PHONE HAS NO CAMERA THAT READS A
  SLAB (the main too coarse, the telephoto out of focus - 2 inches inside its closest focus the blur is already 3
  dots). The 1x at 13 in read 47 of 50 in 10 s there (1.46 dots a bar), Apple's reader 169 frames, ours 242 of 308.
  Blur by movement, in bars, does not depend on the lens: speed along the case x shutter / bar width (2 in a second at
  1/250 = 1.2 bars).
  v1 = ROUND 1 (TestPlan.swift; files slab-native-v1-tNN): every test sets every switch (lens, 12MP, Smart shutter, Auto
  focus, lamp off, video kept, no reading outside the test - loadPlan), shown as "Set for you: ..."; the switches are
  folded away. Lens has four values: 1x, 2x (wide2: the main camera, videoZoomFactor = the format's
  secondaryNativeResolutionZoomFactors), Zoom (the telephoto), Zoom 2x (tele2). THE SET-UP, the same for all three
  rounds: sheets 1-4 flat on a table in a row, near edges 6 in from the table's edge; floor lines - 1 at the table, 2 one
  foot back, 3 44 in back, 4 56 in back; phone at chest height (about 2 ft at 75 degrees, 2.5 ft at 55, 4.4 ft at 27,
  5.4 ft at 22; the files say what it was - the codes' size, gravity in motion.json). A PASS: the screen shows four
  boxes, the sheet to aim at green (slow: 16 s from sheet 1 to 4 = 2 in a second; quicker: 8 s). A count of three before
  a test records. 21 tests: A (every light on) - pilot 1 main-2x still line 1, 2 telephoto still line 3; 3-6 main 2x
  (slow there and back, quicker, phone at belt height, line 2); 7-8 telephoto line 3 (slow there and back, quicker);
  9-11 telephoto 2x (still and slow at line 3, slow at line 4); B (main light only) - 12 main 2x and 13 telephoto slow,
  14 and 15 their shutter sweeps (a lossless frame for every step); C (dim) - 16, 17 slow; GLARE (glass or sleeve over
  sheets 2-3, a light reflecting) - 18, 19 slow; PHOTOS last - 20 main 1x and 21 telephoto, two 48 MP photographs each
  by themselves (snapQ reads one at a time; the JPEG is written at once). Lossless frames are spread over the whole
  test. The phone keeps 80 files (it was ten) and "Send all N test files" hands them over in one AirDrop.
  THE REAL SCANNER (ScannerView) has 1x / 2x / Zoom now (the 2x choice kept in UserDefaults "ssc-main-2x"; the page
  still knows main / tele).
- FOR A BORROWED PHONE (2026-11-23; Brett will run the tests on a friend's iPhone 18 Pro Max, whose owner asked about his
  storage and his iCloud): Documents/tests (Engine.testsFolder) is marked isExcludedFromBackup - nothing of the tests goes
  into the owner's iCloud or computer backup - and the test screen shows "On this phone: N test files, X MB" with a
  "Delete all test files" button (a confirmation first; refreshTests / deleteTests in EngineFiles.swift). A test file is
  51-128 MB (the video, HEVC 24 Mbit/s); prune() already keeps the ten newest. Normal scanning writes nothing.
- WHICH IPHONE FOR 2-3 FT (2026-12-08; Brett weighed buying a 14 / 15 / 17 Pro Max instead of borrowing the 18 - "I cant
  imagine being further than 3 feet"; of his own and Sarthak's test results he said "Please don't use my iPhone 13 Pro
  Max data or iPhone 18 Pro Max data ... in these data estimates", then allowed the phones' own lens figures: "do the
  thing that would settle it"). Each phone's camera list (camera.json in any test file: closestFocusMm, and the field
  of view of the 4032 x 3024 format) says: 13 Pro Max (n3 files) - main focuses from 150 mm, 67.8 degrees (3,000 dots
  of focal length); 3x TELEPHOTO FROM 600 mm (23.6 in), 25.2 degrees (9,020 dots). 18 Pro Max (b1 file) - main from
  200 mm, 70.7 degrees (2,840; 5,680 with its 2x); 4x telephoto from 1,160 mm (45.7 in = 3.8 ft), 18.9 degrees
  (12,110). Dots on a PSA thin bar (0.173 mm) at 2 / 2.5 / 3 ft: 13 Pro Max 3x 2.6 / 2.1 / 1.7; 18 Pro Max 2x 1.6 /
  1.3 / 1.1, its 4x not in focus anywhere under 3.8 ft (1.7 at 4 ft). So AT 2-3 FT THE 13 PRO MAX'S 3x IS THE BEST
  LENS OF THE TWO PHONES, and a 14 Pro Max / 15 Pro (the same 3x lens by their specifications - not read from one)
  would only equal it there, adding the main camera's 2x for the gap under 2 ft (1.5 ft: 2.2 dots; the 13 has 1.1).
  The 17 Pro Max's 4x is reported as the 18's lens (reviewers measured 85-130 cm; the 18 itself says 116 cm): very
  likely the same gap; not read from a 17. Megapixels do not enter: the live picture is 12 MP on every one of them.
  Published closest-focus figures disagreed by up to 45 cm for one lens - read a phone's own camera.json instead.
- A PIXEL INSTEAD? (2026-12-08, not decided; Brett: "before i purchase a pixel pro 11 XL we must cofirm that we can make
  an app that can do all of this ... collect all of the data and run experiments like the iphone can"). His 13 Pro Max's
  own tests at 2-3 ft: 3x at 2 ft 50 of 50 (0.6 s still, 8.1 s on a slow pan); 3x at 3 ft 9 of 50 still and 21 of 50
  moving (soft at ISO 2000), nothing with 1x. A deep-research run named the Pixel 11 Pro / Pro XL (the same cameras:
  5x, 48 MP, f/2.8, 1/1.95" sensor, about 105 mm; a reviewer measured its closest manual focus at 32 cm) as the best
  phone a US buyer can get: on paper +38% dots on a bar and about 5 times the light of the 13's 3x. Better lenses
  exist on phones not sold in the US (Xiaomi 17 Ultra, vivo X500 Pro Max, Oppo Find X10 Pro Max), whose makers often
  keep the zoom lens from other apps. The plain Pixel 11's 5x is a small camera (10.8 MP, f/3.1, 1/3.2"): about 1.5
  times the light only. NOT CONFIRMED BY ANY PUBLIC SOURCE, and to be checked on a Pixel 11 Pro in hand before
  relying on it: (1) another app gets the 5x lens's live picture at full size, (2) it stays on the 5x at 2 ft (Google's
  camera on the 10 Pro fell back to a crop of the main camera at about 57 cm), (3) the shutter can be forced fast.
  What IS documented: Android lets an app take frames from one chosen lens of the group, set shutter / ISO / focus by
  hand and read them back per frame; Blackmagic's camera app lists the Pixel 6-11 with lens choice and manual
  shutter, ISO and focus. An Android app would be a new build of the camera screen and Test mode (the page - plan,
  prices, records - is shared); Apple's reader would be replaced by Google's, ours carries over; no 7-day expiry. Used
  prices seen: about $700 (Pro), $890 (Pro XL) asked on Facebook Marketplace; new $749-849 on sale; the longest
  returns found: Amazon Renewed 90 days (one Pro XL listing; some listings 30 days), Costco none listed.
- THE 7-DAY RENEWAL WORKS OVER WI-FI: reinstalled 2026-11-18 00:59 UTC with no cable (phone unlocked, on the same Wi-Fi;
  a LOCKED phone gives "iPhone is not available because the Developer Disk Image is not mounted" and Xcode waits, then
  goes on by itself once it is unlocked). Run, then Stop. Runs to about Nov 25.
- 2026-11-10: built with no error and no warning at the first try and installed (01:38 UTC Nov 11).
THE FIRST TWO NATIVE FILES (n1, tests 1 and 2, 2026-11-11 02:00 UTC; the files held everything - 79 MB each):
- 9 inches (8.4 by the codes' size): 47 right of 50, none wrong, 45 of them within 0.5 s (the web app: 50, half by
  2.4 s); 14 inches (12.6): 48 right, none wrong, 42 within 0.5 s (web: 45). The codes missed lay under the room
  light's reflection in the sleeve (2-29, 2-30; 2-25) or in the phone's shadow (2-41, 2-21).
- 17-19 frames read a second of 30; shutter 1/250 at ISO 250-320 (room light: a faster cap would cost nothing);
  focus still (459-576 per mille, never moving); heat 0.
- THE WHOLE PICTURE (W) FOUND NOTHING: 0 codes a frame against 58 (Q) and 61 (N). A region costs ~15 ms whatever its
  size (W 91 ms, Q 62, N 123): Vision reduces each region to a working size of its own. At 14 inches the fine CGC codes
  were read in 44-71 of 96 Q frames and 92-96 of 96 N frames. -> n2: tiles only, Q N S(16) Q N T(36), three readers.
- Vision reads PARTS of ITF codes with full confidence ("251739", "194922", "173985", "646197") and now and then a
  wrong Code 128 ("18562322", confidence 0.40, once; "WN"): the cert format + two frames kept all of them out; n2 also
  counts no read under confidence 0.5.
- THE DEPTH SENSOR SAID 2.07 m AND 1.94 m (smoothed) with the sheet at 213 and 320 mm - wrong; n2 takes its unsmoothed
  numbers with their quality flags, and shows / reports THE DISTANCE BY THE CODES' SIZE (focal length in dots x 17.5 mm
  (PSA) or 18.4 mm (CGC) / the code's long side), which agreed with the picture's geometry.
- a bug: frames from before the record tap were read into the test ("first read" of 4,934,590 ms); n2 leaves them out.
n2 was built and installed at 02:09 UTC (one click on Run; then Stop, so the app is not tied to Xcode's debugger -
he opens it from the home screen).
BRETT'S 15 n2 TESTS (2026-11-11 02:32-02:57 UTC; zips in his ~/scan-test, 51-128 MB each; their JSONs unpacked on the
Mac's VM at $HOME/n2 with key.py / sum.py / mot.py / sweep.py / shift.py). Right of 50 / wrong:
   1  9 in, 1x            47 / 0  (44 within 0.5 s; 1/250 at ISO 1000; codes 223 dots long)
   2  14 in, 1x           42 / 0  (39 within 0.5 s; codes 151 dots)
   3  14 in, depth off    44 / 0  AND NOT ONE FRAME DROPPED (453 delivered; with the depth sensor 301-401 of ~450)
   4  2 ft, 1x             0      codes ~86 dots = 0.85 of a dot a bar: too small for any reader (the web app: 3)
   5  2 ft, 3x            44 / 0  (codes 275 dots; 1/120 at ISO 1600; the lens at 0.231 of its travel)
   6  3 ft, 3x             0      OUT OF FOCUS all test (lens 0.239, never moved; the saved frame: plain defocus)
   7  sweep, 3x, 2 ft     50 / 0  first 3 s out of focus (lens 0.369), the change of shutter made the lens search:
                                  1/60 17 codes a frame, 1/125 54 (lens 0.196), 1/250 9 (hunting, dark), 1/500+ 0
   8  sweep, 1x, 14 in    45 / 0  codes a frame: 1/60 54 (ISO 250), 1/125 52 (ISO 500), 1/250 42 (ISO 1250), 1/500 17
                                  (ISO 2500), 1/1000 4 (ISO 5000), 1/2000 0 (ISO 8000): IN A STILL HAND THE SENSITIVITY
                                  (its grain, and the camera's smoothing of it) DECIDES, NOT THE SHUTTER
   9  focus lock, 3x       0      the lens stood at 0.486 from the first frame - out of focus - and was locked there
  10  moving, 12MP        50 / 0  all by 3.7 s. The picture moved ~800 dots a second (median); codes a frame at 1/250:
                                  34 at rest, 32 at 400-600 dots/s, 26 at 600-800, 22 at 800-1000, 8 above 1000
  11  moving, 4K at 60    50 / 0  all by 3.7 s (no better: the reader, not the camera, sets the pace)
  12  dim, 1 ft, 1x        0      Smart held 1/250 -> ISO 5000: smeared (the web app, on the camera's own exposure: 44)
  13  dim, 2 ft, 3x        0      1/30 at ISO 2500: blurred by the hand
  14  snap, 2 ft, 1x       0      live and in the one photograph (4032 x 3024 - a Snap has no more dots than a frame).
                                  The file is ...-t14-20261110-215604.zip: the app saved it as test 15 (the plan had
                                  moved on after his first try), Brett renamed the zip; report.json inside says 15.
  15  his room, glare     37 / 0  "my room glare 18 inches" (his note, forgotten in the app: it is in
                                  ~/scan-test/slab-native-n2-notes.txt; 16.3 in by the codes' size). The 13 codes
                                  under the lamp's reflection (13 per mille of the picture blown out) were never read.
  17 native tests, NOT ONE WRONG NUMBER. Heat "serious" from test 11 on. Reading with three frames at once: Q ~200 ms,
  N ~220, S ~400, T ~650 -> 8-9 frames a second. Codes a frame by tile kind: 223-dot codes Q 44 N 45 S 45 T 34;
  151 dots: 24 33 36 36; 124 dots: 3 16 19 19; 275 dots (3x): 28 30 29 28. The depth sensor: 920-2270 mm for 230-610.
  Brett: "moving and dim lighting conditions and glare ... it does matter, because at a vendor show, the conditions are
  going to be chaotic. So all conditions need to be accounted for." (He remembered moving as bad; both moving tests
  read all 50 - where they fell off was above ~1000 dots a second.)
THE MEGAPIXEL QUESTION (Brett: the 13 Pro Max has 12 MP, 48 MP came with the 14 Pro - "how much is this going to affect
me?"; answered before n3 was built, as he asked). A read needs ~1.2-1.5 dots a bar (a slab's code: ~17.5 mm, ~100
bars): codes 223 dots long 47 right, 151 42-45, 124 37, 86 (2 ft, 1x) 0, 270 (2 ft, 3x) 44-50 - 12 MP at 1x ends at
about 16 inches. 48 MP is twice the dots each way, but (as far as could be found - Apple does not say it outright) only
in still photographs: the live picture stays 12 MP, plus a "2x" from the middle of the sensor. Scandit's default is
1080p, its top preset 4K. His 3x lens gives three times the dots, live. So it costs him nothing scanning by hand, and
costs the one-photo-of-a-whole-table-from-2-3-ft case (a 1x view at 14 in holds ~12 slabs; a 48 MP still four times
that). A 48 MP phone later = the same app + a finer tile grid for the Snap, a 2x button, one round of tests to re-tune.
n3 (built with no error and no warning at the first try, installed 03:40 UTC Nov 11):
- THE SHUTTER BY THE LIGHT AND THE MOVEMENT (Engine.smart). The light = ISO x seconds the camera needs (his room 4.2
  with 1x and 13 with 3x; his dim room 20 and 83). Still: the shutter that keeps ISO 500 (1x) / 1600 (3x) - 1/120 in his
  room, 1/60 in his dim room (ISO 1200, not 5000). Moving (the picture shifts more than 400 dots a second): the shutter
  that holds the blur to one bar, as far as ISO 1600 / 2200 allows. Between 1/60 (1/30) and 1/500 (3x: 1/250).
- THE PICTURE'S MOVEMENT, every frame: the frame summed along its columns and rows (every 8th dot), slid over the frame
  before (Record.shiftOf). Checked on n2's videos before n3 went out (shift.py): against the codes' own tracks
  correlation 0.96, 79 dots a second apart on average; smoothed, a still hand is above 400 in 3% of its frames, a
  gliding one in 83%.
- THE FOCUS HELPER (Engine.focusHelper; Focus: Auto = with it, Plain = the camera's own, Lock): no code for 0.8 s with
  3x (1x: 1.5 s AND a plainly blurred picture) -> one fresh focus run; no read after it -> the lens to 15 positions in
  turn (0.13 s each), the sharpest held; let go when nothing is read and the picture is no longer sharp. The 3x lens
  also gets the "near" focus range.
- GLARE HELP: while more than 5 per mille of the picture is blown out, 0.6 s as the camera wants and 0.5 s darker by
  1.5 EV, in turn; a yellow note on the picture ("Glare: tilt or move the phone a little").
- THE LAMP: Off / Auto / On. Auto: on when 1/120 would need more than ISO 1440 with 1x (4800 with 3x) and the phone is
  in a hand (it turns; lying on a table it does not); off when the reading stops or the phone has lain still 3 s. Half
  power with 1x, full with 3x.
- READING: the nine tiles (N), the sixteen (S) every third frame while the codes are under 150 dots or none is read,
  the four (Q) now and then while none is read; T gone. Up to 3 frames at once, 2 when the phone's heat is "serious",
  1 when "critical". The depth sensor is off unless switched on.
- frames.json also holds, per frame: the picture's movement, the exposure bias, lamp on, the focus helper's state, the
  light, the readers under way. The events tell every change of shutter (with the light and the movement behind it),
  every step of the focus helper (with the sharpness at each position tried) and every switch of the lamp.
- TestPlan n3, 16 tests: 9 / 14 / 18 in with 1x; 2 / 3 / 4 ft with 3x; moving slowly, moving fast, panning with 3x; dim
  1 ft 1x (lamp off), dim moving (lamp auto), dim 2 ft 3x (lamp auto); glare held still with and without the glare
  help, glare moving; his choice (real slabs).
- After a test the app moves on to the next by itself (the line under the switches now says: tap < first to do one
  again).
THE WEB READER AGAINST APPLE'S ON THE SAME FRAMES (2026-11-11, after n3 went out). Nine lossless frames of n2, read
with page/app's own reader (finder + zxing rows + grey line) in Node on the Mac's VM
(~/scan-test/SlabScannerApp/analysis/reader/readcmp.js, the frames turned upright). Right codes of 50 in the one
frame, ours / Apple's nine tiles in the frames within 0.25 s of it - neither read a wrong one:
   9 in 49 / 46;  14 in 40 / 23-34;  16 in with glare 27 / 17 (S 16, T 27);  2 ft with 3x 45 / 27-32;
   dim at ISO 5000 5 / 0;  moving 4 / 0-3;  2 ft with 1x, 3 ft out of focus, dim 3x: 0 / 0.
   (zxing on the whole picture alone: 0-5.) Ours took 140-570 ms a 12 MP frame on one thread of the VM.
So OUR READER FINDS MORE in every frame that can be read at all, most where the codes are small (which is also what
stretches a 12 MP camera's reach). The step after n3's tests: our reader inside the app, beside Apple's, on the
phone - its JS + wasm in a web view fed by the native camera (the "thin shell around page/app"), or zxing-cpp natively
with the finder ported - and measure its speed there.
Dropping the thirty-six tiles cost nothing: every code counted in n2's tests 2, 3 and 15 (and all but one in 8) was
read twice by N or S alone.
BRETT'S 16 n3 TESTS (2026-11-11 04:02-04:28 UTC; zips in ~/scan-test, JSONs on the Mac's VM at $HOME/n3 with sum.py).
Right of 50 / wrong (n2 in brackets):
   1  9 in, 1x             50 / 0  (47)   49 within 1 s; 1/120-1/160 at ISO 640
   2  14 in, 1x            43 / 0  (42-45)
   3  18 in, 1x            26 / 0         codes 118 dots; Apple's reader 5-12 a frame, ours 23 on the saved frame
   4  2 ft, 3x             50 / 0  (44)   all within 1 s
   5  3 ft, 3x              9 / 0  (0)    in focus now (the helper: asked, lens 0.584 -> 0.294, held), codes 178 dots, but
                                          only 2.4 codes a frame: ISO 2000 at 1/120, a soft picture. Ours: 7-11 a frame.
   6  4 ft, 3x              1 / 0         codes 133 dots at ISO 2500: past this lens in this light (ours 0-1)
   7  moving slowly, 1x    50 / 0  (50)   48 by 5 s; 1/320-1/400 at ISO 1600; the picture ~820 dots a second
   8  moving fast, 1x      42 / 0         ~2,860 dots a second
   9  panning 3x, 2 ft     50 / 0         40 by 5 s - though the light rule had slowed the shutter to 1/60-1/80: codes a
                                          frame 13 under 300 dots/s, 9 at 300-600, 2 at 600-900, ~0 above
  10  dim, 1 ft, 1x, no lamp  26 / 0 (0)  1/60 at ISO 1250 (ours on the saved frame: 28 against 3-18)
  11  dim, moving, lamp auto  50 / 0      the lamp came on after 0.6 s
  12  dim, 2 ft, 3x, lamp auto 48 / 0 (0) 46 by 3 s
  13  glare, held still, glare help  30 / 1 WRONG: 02361231 (Code 128, 6 frames, confidence 0.43-0.79) at the place of
                                          4054449650, which was read there in 20 frames - THE FIRST WRONG NUMBER of 33
                                          native tests: a small washed-out code misread the same way again and again by
                                          Apple's reader while the phone stood still (two frames do not guard against that)
  14  glare, no glare help    29 / 0      the darker frames found nothing more (10.9 codes a frame against 10.2; one
                                          code seen only in them; the reflection stayed blown out at -1.5 EV)
  15  glare, tilting and moving  44 / 0   moving the reflection off the codes is what helps
  16  his choice: 3 ft, 45 degrees, 3x, moving - HIS REAL USE: 21 / 0 in 30 s. The picture moved ~2,650 dots a second;
      498 of 661 frames read were above 1,800 and found nothing (3.5 codes a frame under 300). The focus helper hunted
      all test (853 of 902 frames; its sharpness curves flat - a moving picture is blurred at every lens position).
BRETT'S REAL USE (2026-11-11, his words): at a show he will stand "2 to 3 feet away at a 45 degree angle in well lit
conditions", the slabs in a glass-panelled case the height of a nightstand, glare likely; "I'll probably like move the
camera back and forth, like slightly"; he will not hold the phone over the case at a foot. And: the rounds of 15-16
tests "take forever" - he hopes to be done after 5 builds (n2 = 1, n3 = 2). ANSWERED before n4 (as he asked): three
more builds should reach what the 13 Pro Max can do IF the rounds are his real use only and short (5-6 tests): n4 =
our reader inside, the 3x shutter while moving, the too-fast note, the focus fixed; the next = real slabs in a case;
the last = tuning. The limit told to him: at 3 ft and 45 degrees the 3x lens puts 1.3-1.8 dots on a bar; 2-2.5 ft
with a slow sweep should work well, 3 ft with a slow steady pass, fast waving at 3 ft will not read on this phone
(about 2 inches a second across the case in his room's light; more light = faster). Hooking the scanner to the
website is separate work, not in the five.
n4 (built with no error and no warning at the first try, installed 04:52 UTC Nov 11):
- OUR OWN READER INSIDE THE APP (WebReader.swift + reader_page.html): two web views nobody sees run page/app's
  finder.js + zxing on frames the app hands them - the page asks slab://app/frame, the app answers with 16 bytes
  (frame number, width, height, 0) + the grey plane when it has a frame to be read; readings come back as a message.
  finder_js.txt / zxing_js.txt / zxing_wasm.dat ARE COPIES of page/app/finder.js, page/app/zxing/reader.js and
  zxing_reader.wasm (text / data names so Xcode copies them and compiles nothing; the same git blobs - copy them
  again when page/app changes). The page was run in Chromium here against two saved frames with a stand-in for
  the app (47 and 23 codes, 150-420 ms a frame) BEFORE it went to the phone; on the phone Xcode's console showed the
  two page processes start - whether they read there is in the next files (report.json "ourReader", the status line
  "ours 2/2"). Apple's reader stays, two frames at once.
- COUNTING (CodeInfo.enough + Engine.absorb): Apple's reader in 2 frames (ITF 3), or ours surely / strongly in 2, or
  both once each - AND ONE PLACE HOLDS ONE CODE: two slab numbers read within 0.35 s at the same place of a still
  picture are rivals; one counts only while no rival was read as often, and a counted one is taken back when its rival
  is read more than twice as often.
- 3x WHILE MOVING: up to one stop under, never slower than 1/120, as fast as 1/400. TOO FAST: over 2 bars of blur for
  0.4 s -> the yellow note "Too fast to read: move slower"; over 7 dots of blur the frame is not read at all.
- THE FOCUS HELPER asks and tries nothing while the picture moves; the positions are tried only when the picture is
  plainly blurred and still.
- GLARE: the darker frames are gone; only the note. Apple's reader: 2 frames at once, 1 when hot, 0 when "critical".
- TestPlan n4, 6 tests, all 3x: 2 ft at 45 degrees held still; 3 ft; 2-3 ft moving slightly; the same with glare;
  real slabs; his choice.
- NOT SEEN FROM HERE: Xcode showed "Launching SlabScanner is taking longer than expected" over the window and the
  box could not be clicked (his screen was a full-screen app) - Brett was asked to click Stop in it and to tell
  whether the status line says "ours 2/2".
NOT DONE YET: the web app's wrong-number fix; then the $99.
THE FULL APP (n5 + the web app's g15, 2026-11-11). Brett, before testing n4 ("I will proceed with ... the experiments once
I get more fable data"): "I intend to use the native app rather than the browser app ... make the native app look
identical to the browser app, but with a few exceptions. Keep the testing part for the barcode scanner ... because we are
still optimizing it", and on a slab's sheet "remove that part [Review: is it the right card?] and replace it with the
review button that we have on the site". Asked, he chose: the website's OWN Review (not a copy in the app; it needs signal
and the site password once), and the old screen's two other jobs kept as small buttons beside it.
- THE NATIVE APP NOW SHOWS THE WEBSITE'S APP ITSELF (ios/SlabScanner/SlabScanner/WebApp.swift): a WKWebView on
  https://driftcodedev.github.io/biotech-catelog/app/, live - identical by construction, and page/app changes reach the
  phone without a reinstall. Its storage is the app's own: the site password typed once on the Show tab, the PSA token
  pasted once (the home-screen web app's tables do not carry over). No service worker in a WKWebView without App-Bound
  Domains (not used: they would switch off script messages on our reader's slab:// pages), so the app needs signal to
  OPEN - opened once before walking in, the page and its card data stay loaded while the app runs.
- page/app/app.js (g15; sw.js ssc-v17) finds itself inside (NATIVE = window.webkit.messageHandlers.sscNative) and differs
  in three places only: startRec posts scanStart and the app's camera screen (ScannerView.swift: the table's name, REC
  time and count, the hint, 1x / 3x - saved back to the page's lens setting -, Light auto / on / off, the page's own feed
  of the slabs as they are looked up, Stop) films and reads with both readers; each number the app COUNTS (Engine
  forward/outbox -> tick -> onCode) comes back as sscNativeIn.read(text, kind) -> certOf -> addScan, one TAKEN BACK as
  sscNativeIn.unread (the slab, its feed line and its scans.csv entry dropped while still new); Stop ->
  sscNativeIn.stop() -> stopRec -> the table opens. Test mode posts 'test' and the app's test screen (ContentView, the
  n4 plan unchanged) slides over the page with a Close button. On a slab's sheet nativeReviewHtml replaces "Review: is it
  the right card?": the website's blue Review button (button.rvb, its same / not-the-same colours from the app's marks)
  posts 'review' (card, grade) and, beside it, "Yes, this card / No - find it" when PSA's label was only a best guess
  (look 'check') and "Wrong card? Find the right one" (the app's own search). Sample slabs keep the old button.
- THE WEBSITE'S REVIEW IN THE APP: a sheet with a second web view on https://driftcodedev.github.io/biotech-catelog/#review/
  <card>/<grader>/<grade>; kept for the next time (then grReviewOpen(key) straight away). page/app.js keeps START_HASH
  before showTab rewrites the address; page/graded.js grReviewOpen loads the graded data and opens grOpenReview(key) -
  or says the graded view has no such row / its data did not load; a MutationObserver on #bov tells the app (sscReview
  'closed') and the sheet closes. The site asks for its password once in that web view (staticrypt, "Remember me").
  Links that leave the website open in Safari.
- Native structure: MainView (SlabScannerApp.swift) = the page + ScannerView / ContentView laid OVER it (not presented:
  the page and our reader's two web views - now hosted in the page's container - must stay in the window while the
  camera runs) + the Review sheet. One Engine: openCamera(scan: lens | nil = the test plan) / closeCamera (camera, lamp
  and reading off, the screen may sleep again).
- Checked here: the page in Chromium with a stand-in for the app (scanStart, the feed, read / unread / stop, Test,
  the Review block's look - a screenshot); the Swift by a syntax parser. Built with no error or warning and installed
  2026-11-11 18:12 UTC (runs to about Nov 18); the site with g15 live 18:11 UTC.
- LINKS ONLY (g15b, sw.js ssc-v18; Brett, 2026-11-11: "instead of doing the test ... let's try to use the record button
  and scan the codes. Duplicates obviously shouldn't be recorded. There's a file called scans.csv. And the scans should go
  in there. I don't want these scans to be the things to be read yet ... just show the links and they're hyperlinked, the
  same format, and then they just go into scans.csv. I'll open scans.csv and verify that they are correct"): Show's new
  switch "Look slabs up (PSA, card, prices)", OFF BY DEFAULT (settings.lookup) - pumpLookups does nothing, a slab read
  stays 'queued' and its table lists it under "Cert links · scans.csv" as scans.csv's own link (scanLink now ends PSA's in
  /psa as the collector does) with the cert as the text, and "waiting to send" / "unlock to send" / "sent to scans.csv"
  (its place in ssc-scan-q); the app's camera screen shows "PSA 43194922 · to scans.csv / sent". Turning it on looks the
  waiting ones up. A CERT IS READ ONCE A SHOW now (addScan: any table, "Already read at Table N"). Sending still needs the
  app unlocked once (the messages are signed with the site key); the collector writes the file. scans.csv held 48 of
  sheet 2's 50 codes from the 2026-11-09 tests (not 172100519 and 119103691) - scanning sheet 2 adds only those two.

- THE NIGHTLY CARD LADDER REFRESH (2026-11-19, Brett: "After that we will need to collect data on the cards that are
  changing in price every night, because the price data will update for the cards that are being sold"; on cards that
  start selling and new releases, "i like your recommendations"; laptop off: DigitalOcean only priced for him - about
  +$12/month (resize to 4 GB, $24) or a second $12-18 droplet - plus the flag risk of reading from a data-center address;
  nothing decided, the run stays in his Chrome). The first pass was to end the night of 2026-11-19/20 (Brett: "lets just
  start now" - the UTC day's 900 were used, so it started at 7 pm Eastern that night: RUNX.H0 = 19 set by hand in the
  running loop; any restart before 01:00 UTC must set it again after evaluating common.js). PIECES: (1) card-data
  tools/clingest/make_refresh.py, run by the hourly ingest (cl_ingest.py calls make_refresh.maybe(): the first run from
  13:00 UTC makes the coming night's lists once - GitHub runs the "hourly" ingest only every 6-9 hours at times, so a
  check can start it by hand: gh api -X POST repos/driftcodedev/card-data/actions/workflows/cl_ingest.yml/dispatches -f
  ref=main; no workflow of its own - workflow files are edited only through Chrome):
  the Card Ladder list (at most 1,000; the tab still stops at 900 a UTC day) = matched cards with no read on file (49 at
  the start: the first 100 summarised in the browser) and the cards of recorded / Spotcheck slabs (watch.csv) first
  (r 3,000,000+), then cards with new PSA / CGC PriceCharting sales since their last read (lines/ or a timing "read"),
  by min(new sales, 30) x days since the read (r 5,000,000+), then the rotation: no such sale, read 14+ days ago, oldest
  first (r 5,500,000+); the PriceCharting list (at most 1,500) = cards with no Card Ladder page, worth $50+ (highest PC
  value of any grade: guide / monthly chart / catalog, or a $50+ PSA / CGC sale), PSA / CGC sales in the last 30 days,
  not scanned in 14 days (r 4,000,000+, most sales first), then never-scanned $50+ cards ("group 3", r 6,000,000+, PSA 10
  value first - behind every re-read, so spare pages only). Record: card-data data/cardladder/refresh/refresh.json and
  .csv (why each card is there). Delivery, sealed with the run's key: refresh.bin on card-inbox's branch "refresh" (one
  fresh commit a night, force-pushed; the ingest's clean-up only touches main) for the Card Ladder tab (its card-inbox
  key); the PriceCharting list on the side channel <topic>-s2 in parts of 250 (ntfy keeps 12 h; that tab has no
  card-inbox key). First numbers (2026-11-19): 13,005 known pages, 4,220 with new sales, 1,204 selling cards without a
  page, 9,841 group 3. (2) cl_tab.js (blob 672a15b8...): C.refresh() every 30 min loads a new list (lid), drops the
  unread rf jobs and adds jobs k 'p' rf 1 (a done card is read again); a job put back after a restart loses rf (kept
  across lists); takeHandoff takes a card again when the hand-off says again 1; ready empty = "waiting for the next list";
  C.status() adds ready_rf, ready_first, rf (the list loaded), rf_last. (3) pc_tab.js (blob 3c0fc309...): S1.list()
  every 30 min takes the newest complete -s2 list into clr-pcq ([rank, pc, 1]), hands its cards over with again 1, and
  waits for the next list instead of stopping ("list finished - waiting for the next one"). (4) biotech-catelog: the
  collector re-reads a card worth $50+ on PriceCharting every REFRESH_WORTH_D = 14 days (was 30; ebay_sweep Catalog
  "top" = the highest of the CSV's grade prices; pc_plan's rest goes by top, highest first; PC_DAY_CAP unchanged);
  data_archive.py writes card-data data/cardladder/watch.csv daily (recorded plans from the live file, Spotcheck sets
  from spots.bin, a phone slab's card from its cert's read in scan.bin). Checked on stand-ins: the Card Ladder tab in
  Chromium on a fake Card Ladder app (first-pass jobs first, the day cap, a new list replacing the old, again
  hand-offs), the PriceCharting tab with a fake page and barcode reader, the publish into a local card-inbox and ntfy.
  DEPLOYED 2026-11-19 ~18:15-18:30 UTC: the ingest (started by hand) made the Nov 20 list (1,000 pages; 1,500 for the
  PriceCharting tab) and pushed card-inbox's "refresh" branch (INBOX_TOKEN can); the Card Ladder tab read it in a
  read-only test (200, 1,000 entries); its cached clr-src-cl is the new code (old kept as clr-src-cl-prev /
  clr-src-cl-prev-sha d06b5fd5... for a rollback), evaluated at the 7 pm restart; a PriceCharting tab
  (www.pricecharting.com, Brett signed in) runs the new pc_tab.js again (clr-src-pc-prev kept), list loaded, waiting
  for 8 pm. From now on the run goes on every night (the evening check restarts both tabs).
  THE FIRST NIGHT (Nov 19/20) AND THE PRICECHARTING TAB'S BATCHES: Card Ladder 900 pages (first pass finished; of the
  refresh list only the 49 "first" cards - the PriceCharting tab's hand-offs, rank 4e6, sit ahead of the changed cards,
  5e6; Brett was asked whether to swap them and has not answered). The PriceCharting tab scanned its 1,500 cards
  (slab certs on 1,439; 674 got a Card Ladder page the same night) - but NONE of its 15 batches reached card-data:
  that tab has no card-inbox key and no ntfy token (localStorage is per site; Brett's keys sit on the Card Ladder
  tab), so its batches go over ntfy's free tier, which keeps a file 3 hours, and the "hourly" ingest ran at 03:04 and
  11:26 UTC. The tab sends unacknowledged batches again only inside its loop (CLX.acks), which does not turn while it
  waits for the next list or for 8 pm. So the list for Nov 21 (made 19:48 UTC) held the same cards again. Fixed on
  2026-11-20 ~21:45 UTC: CLX.acks() run by hand in the tab (15 re-sent, no page read), an ingest started (12 batches:
  2,794 match records, 1,429 scans; 4,614 more PriceCharting certs joined Brett's cert list), and
  make_refresh.maybe(new_scans) now MAKES THE LIST AGAIN when a run files PriceCharting scans after the coming
  night's list was made (before 7 pm Eastern only; done that run: 1,089 selling without a page, 8,682 never scanned).
  THE NIGHT CHECKS START AN INGEST RUN AT EVERY CHECK (gh api ... cl_ingest.yml/dispatches) so the batches are taken
  inside the 3 hours; the evening check and the morning summary look at the tab's waiting batches (CLX.pendAll(): count
  and ages) and run CLX.acks() first when any is older than 3 hours - the morning one before 13:00 UTC, when the next
  list is made. Still open (would end the dependence on the checks): the tab sending again while it waits, or Brett's
  card-inbox key pasted on the PriceCharting tab too.
  THE GAP OF NOV 25 - DEC 7 AND THE CATCH-UP (2026-12-08). The run was off for 13 nights. On the evening of Nov 24
  (ET) Chrome had been closed, so the tabs had lost the run's key (CLX.topic / keyHex live in memory; the restarts carry
  them in sessionStorage, which goes with Chrome); the evening check wanted to copy them from card-data's
  tools/clingest/transport.json into the tab and Brett stopped that step. Nothing was scheduled after it - THE EVENING
  CHECK SCHEDULES THE NIGHT'S CHECKS AND THE NEXT EVENING, so a check that is cut short ends the whole chain: when that
  happens, say so at once and again at the next message. It was found on Dec 7 only because a History question showed
  no card with a Card Ladder read after Nov 24 (the site's graded rows, r[80][2]). THE KEY, HIS WAY: "i would prefer to
  paste in chat" - he opened transport.json on GitHub IN CHROME (Edge is not signed in to GitHub: a private repo is a
  404 there) and pasted it; it went into both tabs and into nothing else. Never read it from the repo, never write it
  (or the ntfy topic) into output, task texts or files; when the tabs have lost it, one push asks him to paste it again.
  Restarted 00:14 UTC Dec 8 in two NEW tabs (the session's old tab group was gone: a new group and new tab ids; the
  cached scripts were the repo's blobs 1dba5371 / 672a15b8 / 3c0fc309; the card-inbox key was still in the tab). A
  session that has lost its tab group can only LOOK from a fresh tab (the lock 'clrun-keepalive' and localStorage
  clr-cl-beat / clr-cl-day are per site, not per tab) - it can neither stop nor restart the old tabs' loops.
  THE ORDER, UNTIL CAUGHT UP: on the last night before the gap new cards had taken ~590 of the 900 pages and re-reads
  ~300; the Dec 7 list counted 9,116 cards with new sales since their last read (16,596 known pages). Asked whether
  re-reads should go first until it has caught up, Brett: "Sure, whatever you think is best". card-data
  tools/clingest/make_refresh.py (9517864): a card with new sales whose last read is from before 2026-12-08
  (BEHIND_BEFORE) ranks at 3,500,000+ (R_BEHIND) - after the recorded / Spotcheck cards (3,000,000+), ahead of the
  PriceCharting tab's new cards (4,000,000+). The set only shrinks, so Brett's order of Nov 22 is back by itself when
  refresh.json counts["behind"] is 0 (about ten nights at 900 pages); the morning summary reports that count and
  counts the 3,500,000 band with the changed cards. The list already loaded that evening (made Dec 6) was re-keyed in
  the tab by hand (916 jobs, 5,000,000+ -> 3,500,000+; the loop was waiting for 8 pm, so its state in localStorage
  clr-cl could be changed safely - it reads it again when the window opens).
  THE LAPTOP (Brett asked the same evening): only the two tabs need it - Card Ladder's pages and the slab-cert scan
  of PriceCharting's photos - from 8 pm to 7 am Eastern, awake, Chrome open. PriceCharting's prices and card pages,
  the ingest, the lists and the site build run on the server and on GitHub. By day the Mac may sleep; quitting
  Chrome or closing the two tabs loses the key.
  WHAT THE GAP DID TO THE SITE: November is only partly on file (each card's sales stop at its last read, Nov 1-24),
  so History's newest month with a result (decided August 2026, sold November) had a price for 1,151 of 4,216
  qualifying lines on Dec 7 and read badly (38% at or above the range's low end) - not to be judged until re-read.
  HOW MANY SLABS LAND IN OR ABOVE THEIR RANGE (Brett, Dec 7, of History's replay at $20,000, 2 months, 14.1% under,
  chance 50%+, 5+ sales, gate on: "21 of 27 months" is the PLAN inside its range; he wanted the cards). Nothing was
  built; it was counted in the unlocked site's own tab: the plan's slabs with fhgPlan; "every card, whatever the
  money" with every trend shard loaded (grTrendData once per shard: 135 files in 5 s) and each line's cf walked by
  fhLook's rules, one line per Card Ladder page (cards[id].pid) and grade - all 879 of the replay file's July
  candidates were found again with the same price, cell and sales. The July 2026 plan (22 slabs, sold October): 5
  inside, 17 above, 0 below. With a 10% minimum predicted ROI and no capital limit: July 2026 1,159 lines, 1,100 with
  a result, 92% at or above (621 inside, 393 above, 86 below), 78% profitable; all 27 months 32,679 lines, 27,187
  with a result, 88% at or above (21,230 inside, 2,750 above, 3,207 below), 74% profitable; by month mostly 85-97%,
  Aug / Sep 2025 56% / 58%, Jul 2024 75%. The range is the kind's 10% to 90%, so ~90% at or above is what an exact
  range gives - and these odds were partly built from the same months (an upper bound).

- PRICECHARTING WITHOUT THE SUBSCRIPTION (2026-11-19, Brett: "Its not for business use and I read their terms ... ill stop
  the subscription today and we can update the build so that it functions without a subscription. my price charting
  susbription ... repurchased for the month yesterday" - it runs to about 2026-12-18; "test to see if we will be able to get
  the prices for all the recent sold cards and the number sales volume sold ... even if sales volume doesnt show ... we can
  also just look at the number of listings that we sold on the site"; then "for the listings that exceed the max amount
  shown, should be reread more often, so we get an accurate sales volume count. so yeah you can build this and run it side
  by side"). TESTED SIGNED OUT (his Chrome, credentials: 'omit'): card pages carry every sold-listings table (Base Set
  Charizard: 421 rows, the same as signed in), the Full Price Guide, chart_data (monthly prices), pop_data, the details
  (release date, ePID); NOT volume_data (signed-in subscribers only). /category/pokemon-cards lists 304 Pokemon sets (160
  English by the build's NON_ENGLISH rule); /console/<set>?format=json gives 150 cards a request (id, productName, consoleUri,
  price1 = ungraded, price2 = PSA 10, price3 = Grade 9 - note the order - and the next page's cursor). VGPC.user_id is ""
  signed out, a string signed in. THE VOLUME = THE SOLD LISTINGS: October's bar against the listings on the page (ungraded
  + every grade) on 14 cards: 12/13, 37/36, 2/3, 38/38, 25/18, 12/8, 37/38, 29/33, 33/35, 72/74, 39/37, 89/56, 82/88, 153/88
  - within a few wherever the tables still held all of October; the shortfalls are busy cards whose tables had rolled. The
  ungraded table holds the latest 30 OF EACH SOURCE ("Ungraded (60)" = eBay 30 + TCGplayer 30, mixed by date). BUILT:
  (1) pchist: ungraded_rows() puts the ungraded table's sales beside the graded ones (grade "U", grader "", row id kept),
  merged by row id across reads in the same gs store (GS_KEEP_N 1,500 -> 4,000) and queued to the pcg chunks;
  graded_due() paces the ungraded table per source (table_key: ("U", "ebay")), UG_FULL 30, and now measures a table's pace
  from its oldest sale TO TODAY (it was to the newest sale: 30 old sales on one day looked busy forever) - so a table is
  re-read before 30 new sales can pile up (daily for the busiest); count_volume(): vc = the sales on file per month, and
  without the bars ("s") v = max(the bars last read, the count), so the subscription's months keep its numbers and later
  months get the count; vcheck(): while the bars last, every read with them compares the whole months the page showed all
  sales of (visible_months: a full table's oldest month and earlier are not whole) - the hourly log's "volume check" line
  and live.pch.vcheck; details(): rd (release date), ep (ePID); _uid marks a signed-in read. (2) collector: the daily
  set-page walk (PC_FREE_HOUR 8 UTC, in the PriceCharting reader between card pages, site requests first; pc_free_step /
  pc_free_finish; ~400 requests, not counted in PC_DAY_CAP) -> pc_free.bin on the live branch: the download's columns
  (PC_FREE_COLS), the other grades from each card's own guide, sales-volume = the last 12 months of v, rd / ep, genre;
  "complete" unless a set was skipped or fewer than PC_FREE_MIN_ROWS (30,000) cards; live.pch.free = its stats. The sign-in
  verdict: a read signed in (_uid) without the bars = "free" (not "expired": no push, no re-read loop for the bars; the pill
  stays green, its tip says so; the chart note says the bars are PriceCharting's up to sv, then counted). (3) data_archive:
  the "U" rows go to card-data data/pricecharting/ungraded_sales/ungraded_sales_<YYYY-MM>.csv.gz (card_id, date, price,
  best_offer, source, row_id, title), the graded files stay graded only. (4) build_catalog: free_catalog() reads
  pc_free.bin; while the download works free_compare() prints the "Side by side (no subscription)" lines (who is where,
  names, every price column's exact / within-2% share, the sales-volume ratio); when the download fails and the walk is
  complete and at most FREE_MAX_AGE_D = 2 days old, the build uses it (free_filled: blanks - TCGplayer id, retail, prices
  a card's page has not given yet - from the newest snapshot) and archives the day's snapshot as usual (FREE_USED); with no
  download link at all, the same. Expected after the subscription ends: grades 7 / 8 / 9.5 / CGC / BGS / SGC 10 move only
  as each card's page is re-read (busy daily, $50+ every two weeks, the rest monthly); ungraded, Grade 9 and PSA 10 stay
  daily; sales-volume is the counted measure (a different number from the download's trailing-year count). Tests on
  stand-ins: t_pchist (merge, counts, bars kept, the check, pacing), t_walk (two sets, a Japanese one skipped, cursor, a
  retry, the fill), t_build (decode, compare, fill), t_worker (walk before plan cards, verdict "free"), t_archive.
  FIRST REAL RUNS (2026-11-19 ~19:45 UTC): the walk read 43,118 English cards from 160 sets in 376 requests (15.3 min, no
  failure; 41,057 had a card page on file). The build's side by side: all 43,118 in the download, names 100% equal;
  ungraded the same price on 95.7% (within 2%: 96.6%), Grade 9 97.3% (98.8%), PSA 10 97.2% (99.0%) - the rest is the
  hours between the two reads; the card-page grades (7, 8, 9.5, CGC / BGS / SGC 10) on 9.5k-12.9k of 15k-38k cards (only
  the cards read since the guide parser began, 2026-10-29), 67-76% equal, 79-86% within 2% (older reads) - they fill in as
  the cards are re-read before the subscription ends; sales-volume a median 1.29x the download's. 3,270 singles (plus 325
  other products) were only in the download: 89 sets the category page does not link (2000 Topps Movie 213, 2003 Topps
  Advanced 178, 2004 Topps Advanced Challenge 175, 2001 Topps Johto 126, 2000 Dunkin Boomer 92, 2022 Battle Academy 84,
  Artbox Flipz Series 1 80, the World Championships decks ...) though they answer at their address. So (g27c) the walk adds
  every set the catalog knows (pc_free_slug: lower case, ':' ',' '.' dropped, spaces to '-', apostrophe kept, "pokemon-" in
  front - the rule held for 286 of the category page's 304 links, the rest being non-English names), a 404 is "missing"
  (noted, not partial), category names get "Pokemon " in front as the download writes them; free_filled() keeps the
  snapshot's cards of sets the walk did not reach (a card gone from a walked set is dropped). g27d: the walk waits for the
  main loop's first plan after a restart (PC_REST_ORDER["cat"]) - started at once it had no catalog and read 160 sets again.
- THE GRADED DATA FOLDER: PSA'S POPULATION, MONTH BY MONTH (2026-11-20, Brett: "We should make a new data folder for
  the graded cards data ... for a given card at a specific grade, I want to store the data for how many cards of that
  grade and card type were graded across every month dating back to 2017. We do not need to include this data on the
  website ... Each card specified in CL should be associated with the monthly historical values"; the source another
  chat had named: PokemonPrice.com). Card-data data/graded/psa_pop/ (its README: data/graded/README.md). The site's
  card pages carry, behind the "Population" chart, PSA's population of grades 1-10 on each date it looked
  ({"id", "card_id", "pop1".."pop10", "date_checked"} in the page's embedded data): 2017-09-26 on, ~every 5 days to
  2020, thin after, the last June 2024; English sets to mid 2024, 30,472 pages (sitemap.xml). BRETT WAS ASKED ABOUT
  THE SITE'S RULES FIRST (terms of 8 Jan 2025: "personal, non-commercial purposes only", "Do not copy, modify, or
  distribute any content without prior written consent"; robots.txt: User-agent * allowed, ai-train=no, AI crawlers
  shut out by name) and chose "Go ahead, personal use": one slow pass over the pages that may be his Card Ladder
  cards, kept in the private card-data only. HOW: (1) pp_pop.py on the collector (collector.py's fast tick calls
  pp_pop.tick(v); its own thread; card-data's deploy key, a sparse checkout of data/graded/psa_pop; the same
  User-Agent as the PriceCharting reads) files catalog.csv.gz once, then reads the pages on todo.csv, one every 4 s,
  set by set, into snapshots/<set>.csv.gz and pages.csv (a set is pushed when all its pages are read; its rows wait in
  the collector's data/pp_pop_work till then); a 403 / 429 / check page stops it for a day - nothing gets around
  one; five failed reads in a row, half an hour. (2) card-data tools/graded/pp_match.py makes todo.csv from the
  catalog and data/ids/card_ids.csv (set by PriceCharting's set name, the Wizards sets by edition, promos in every
  promo set; the same card number; shared name words; the kind in the page's ending): 11,402 of 13,821 cards, 10,622
  pages. (3) tools/graded/pp_monthly.py (run by hand once the read is through) settles which page is which card BY
  THE NUMBERS (the page's last population must be able to have grown into the PSA population on the card's Card
  Ladder page) -> cards.csv, and writes monthly/psa_pop_<year>.csv.gz: card x month, pop1..pop10 at the month's end
  (a straight line between two looks), new1..new10 graded in the month, looks, span. NOT STORED: CGC ("assume the CGC
  graded per month is the same as the PSA" stays an assumption for the model; Brett agreed), anything after June
  2024 (data/pricecharting/pop has PSA and CGC from 2026-10-28). The pane / WebFetch could not be used for the pass
  (no way to get the rows out; WebFetch is refused on card pages); the collector's plain requests are answered.
  STARTED 2026-11-20 23:12 UTC (about 12 hours). FIRST SET (Base Set 1st Edition, 100 pages: 98 with rows): 83 fit
  Card Ladder's population, 18 do not - THE SITE FILES SOME SERIES UNDER THE WRONG PRINTING (Poliwrath / Alakazam 1st
  Edition pages hold fewer PSA 10s and more PSA 8s than Card Ladder's 1st Edition: the Shadowless numbers, it seems;
  Zapdos / Hitmonchan a far bigger series; Machamp, Mewtwo, Blastoise ... a small one that starts in 2020-21). So
  todo.csv also lists a Wizards card's pages in the set's other printings (rank 6 and up, 270 more pages), and
  pp_monthly.py must choose by the numbers among all of a card's rows, one page to one card, judging mainly on PSA 9
  and PSA 10 (the low grades grew much faster 2024-2026: Nidorino 1st Edition PSA 10 385 -> 395, PSA 7 156 -> 251).
  FINISHED 2026-11-21 (the read was through at 11:57 UTC, never refused: 10,892 pages - 8,204 with numbers, 2,686
  without, 2 gone). What the full read showed, and what pp_monthly.py does about it: (a) ~340 pages hold MORE THAN
  ONE RUN of numbers (to May 2018 the site filed every card of one name under each of them - the nine Arceus, Totodile
  80 and 81; later second runs; switches) -> a page's rows are split into series by continuity (split / stitch) and
  only a series that reaches 2021 is used. (b) THE WRONG PRINTING OR KIND is common, not only in Base Set: Neo Genesis
  / Fossil / Jungle "Unlimited" holo pages hold the 1st Edition's numbers, Vivid Voltage Dialga 121 and Shining
  Legends Latios 41 have plain and Reverse Holo swapped, Dragon Flygon 15's "Reverse Holo" page holds the Cosmos
  Holo's -> pp_match.py also lists the card's OTHER KINDS in its own set (rank 8 and up), and every card is tried
  against every series of all its pages. (c) THE FIT: no grade above Card Ladder's today (3% + 2 slabs), and PSA 10 /
  PSA 9 not grown beyond what cards of that age do - measured on the data itself (bands.csv: the cards whose words
  name one page with one run that no other card names; by release and by the year of the page's last look; a card
  from 2010 or before, last look 2024: PSA 10 x1.1, PSA 9 x1.3, all grades x1.6; the limit = the 95th percentile x
  1.25). The whole is a limit only where PSA 9 and 10 are too few. Up to twice beyond the limit the card's OWN page is
  kept as "unsure" (Umbreon Prime, the Tag Teams really did outgrow the rest). Best fit first, the own page ahead by
  1.0, one series to one PSA population (cards of one PSA spec share); another page (or a second series) only with 40
  slabs or more at its last look (OTHER_MIN - added in the evening: a small series fits almost any card, e.g. both
  Evolving Skies Dialgas took a 23-slab series off the Reverse Holo page). cards.csv: check (ok / ok, other printing's
  page / ok, other kind's page / unsure / no fit / no rows / not read / no page), sure (high = own page and an
  ordinary growth; medium; low = unsure), fit, next, note. The list grew by 2,557 pages at midday (pp_match.py's other
  kinds, rank 8 and up, and 398 own pages that were missing); all 13,449 read by 20:51 UTC, never refused (9,578 with
  numbers). FINAL RESULT 2026-11-21 evening, 14,657 cards with a Card Ladder page: 8,164 with months (ok 7,444 - 6,863
  of them sure high; other printing's page 118; other kind's page 301; unsure 301), 515,793 card-months; no fit 1,485,
  no rows 2,288, no page 2,720 (midday, before the extra pages: 7,939 / 6,740 sure high). The other kinds showed that
  many Sword & Shield holo rares have plain and Reverse Holo swapped on the site (Rebel Clash Gyarados 40: plain page
  32 slabs, "Reverse Holo" page 133, Card Ladder's holo today 159). Checked by eye: Neo Genesis 1st Edition Lugia 9
  (PSA 10: 32 in Sept 2017, 44 in June 2024, 45 today). KEPT UP BY ITSELF since 2026-11-22 (Brett: "Should cards that
  get a card ladder page later have their PSA history added as part of the daily run? Yes."): card-data
  tools/graded/daily.py runs at the end of build_ids.py in every ingest - pp_match.py makes todo.csv again, the
  collector reads the new pages at its six-hourly look, and pp_monthly.py remakes cards.csv / bands.csv / monthly/
  when todo.csv or pages.csv changed (made_from.txt = their fingerprint; otherwise it logs "left as they are"). On
  Actions daily.py stages data/graded itself (git add), so cl_ingest.yml's Commit step - whose git add names only
  data/cardladder, data/ids, data/certs - takes it along; no workflow change was needed.
- **CERT MATCH: THE GRADERS' CERT PAGES DECIDE WHETHER THE CARD LADDER PAGE IS THE CARD (2026-11-22).** Brett: "we
  should try matching what we had ... matching CL to PC. So if CL has the same PSA or CGC reads as the PC, then we
  know that it is a match ... the reads for different grades of the same card are going to be the same", "we don't
  have to be completely strict if PSA, for instance, changes the spelling a little bit", "I don't really want to have
  to do the whole review thing", "current mismatches should see if another mismatch carries their match". card-data
  tools/clingest/cert_match.py (its docstring has the rules), run by build_ids.py's `__main__` in every ingest, writes
  data/ids/cert_match.csv and adjusts card_ids.csv. PER CARD AND PER GRADER, never per grade (checked: a card's certs
  carry the same words at every grade - 12,802 of 12,850 cards PSA, 5,074 of 5,103 CGC): what most of the page's
  picture certs say against what the PriceCharting photo certs say; PSA only against PSA, CGC against CGC. "The same"
  is forgiving (case, punctuation, 039 = 39, SPCL = SPECIAL, a year one off, a variety that repeats the set) but
  another finish / printing / stamp is another card. Results per grader: same / photo other / page other / differ;
  per card: match / wrong page / differ / waiting. WHAT THE DATA SHOWED: (1) THE MISMATCHES ARE NOT SWAPS - of 99
  cards that do not match, none carries another's match (`partner` is empty); 79 sit on the page of another VERSION
  (reverse foil's page for the plain card, 1st Edition's, a stamped promo's) whose right page is on file under no
  card, 20 cannot be told. (2) "THE CERTS AGREE" IS NOT INDEPENDENT: a pairing is often found THROUGH the photo's cert
  (Card Ladder's cert lookup; 25,511 certs sit on both sides), so a reverse foil's sale filed under the plain card on
  PriceCharting leads to the reverse foil's page and both sides agree on the wrong card. So a "same" is also held
  against the PriceCharting card's own listing (build_ids.check, with PSA's REV.FOIL / JMB spelled out - the checker
  did not know them): something hard against it (number, variant, bracket word, language) = "both name a card the
  listing does not", status left as build_ids set it (706 cards stay in review); a name or set written another way
  is not held against it. (3) STATUS: match with nothing hard against it -> "certs agree (PSA 7 of 7 CL / 2 PC)"
  joins confirmed_by and review becomes confirmed (315); wrong page -> review (2 were confirmed). First run: 15,146
  paired cards - 12,790 match, 79 wrong page, 20 differ, 2,257 waiting (1,230 Card Ladder certs not read yet by
  Brett's reader, 462 no Card Ladder cert, 337 PriceCharting cert not read, 227 PSA on one side / CGC on the other).
  NOTHING IS RE-PAIRED and nothing is asked of Brett. NOT DONE (offered to Brett): making the nightly run look up a
  new page for the 79 wrong-page cards (reject the page, cert lookup again) - make_refresh.py takes its rejections
  from the old queue.csv only, so that needs work there. The site still shows its own row-by-row "PC/CL Cert Match"
  (graded_site.py cert_check, 2026-11-17); the card-level verdict reaches the site through the status and
  confirmed_by / note only.
- **THE GRADED FORECAST'S DATA KIT: card-data data/graded/ (2026-11-22).** Brett sent the graded forecast's brief
  (build the model from Card Ladder's prices and monthly sales volumes; $2,000-10,000 of capital, holds of 1 to 3
  months, profit reinvested, diversified; look for patterns, record everything tried in the data folder for later
  runs and for other models; do not touch the website) with the instruction: "Simply read the following prompt, but
  please do not perform it yet. First, collect the data ... and store all the data so we have it readily available
  for analysis. After having collected and stored the data, please let me know what you collected and stored, and
  then I will determine whether or not we should proceed with analysis." So only the gathering is done. card-data
  tools/graded/build_dataset.py (a snapshot, run by hand, ~8 minutes) writes data/graded/: cards.csv.gz (23,003
  cards, 15,146 with a Card Ladder page: both sides' words, release, series / era, pairing status, cert verdict);
  cl/ (every Card Ladder sale - 5,361,620, by year -, the months, Card Ladder's values per read, grades, pages);
  pc/ (pc_graded_tab.csv.gz = the site's PriceCharting graded tab with every column, REBUILT LOCALLY WITH
  graded_site.py: PriceCharting's daily tables are put together again from card-data pricecharting/daily, the build
  runs with no password and writes nothing; the three files the build rewrites in card-data are put back; TCGplayer
  facts are missing there because tcgcsv.com is not reachable from the session, so PC rarity comes from the catalog
  columns; plus PriceCharting's graded monthly, graded and ungraded sales, raw monthly, daily prices, pop, guide,
  catalog for those cards); psa_pop/ (as before); market/ (copies of data/pokeviews and data/google_trends);
  reference/ (the dictionary, the raw-card research's notes); site/graded_forecast_now.json.gz (the Forecast tab's
  current graded model output, doc.fc); README.md (what each file is, how they join, what to know before analysing)
  and manifest.csv. 216 MB. WHAT THE GATHERING SHOWED: Card Ladder's sales on file are thin before 2022 (2021: 96
  thousand, 2022: 516, 2025: 1,443, 2026: 1,890 thousand), each page stops at its own last read, PriceCharting's
  graded sales only reach back to September 2025, Google Trends ends at October 2026. The analysis's own notes are
  to go in data/graded/research/ (the layout of data/research). The analysis: round 1 done 2026-11-22, next note.
- GRADED FORECAST RESEARCH, ROUND 1 (2026-11-22, Brett: "Do not update the website. Do not apply your findings to the
  forecast tab ... Just perform the statistical analysis"; assumptions: bought at a vendor show 14% under, sold on eBay,
  $5.20 shipping, hold 1-3 months). RESEARCH ONLY - NOTHING OF IT IS IN THE SITE; graded_forecast.py is unchanged.
  Where: card-data data/graded/research/ - FINDINGS.md (its first paragraph is the whole result), experiments.csv
  (about 120 experiments, the failures too - look an idea up there before trying it), rules_v0.json (the rules that came
  out, as data), notes/ (01_protocol_and_pitfalls.md first), results/, scripts/, ideas_backlog.csv, sources.md.
  THE RESULT IN ONE LINE: a slab bought 14% under and sold on eBay 3 months later breaks even if the market stands
  still; each point the market moves over the hold adds or takes about 1.2 points; a clean, older, dearer line adds 2-5
  points, an extended one takes 5 away. WHAT HELD UP: (1) the market's state - own index (median monthly move of lines
  12+ months old, chained) above its own 12-month average: gated lines +14.7% net over 3 months, below it -4.2%; the
  tab's current rule (3-month move above zero) separates much worse (+8.3% / +1.1%); (2) age - a slab under 6 months
  since release loses 20-33% in the next 3 months, every year; no drift under 2 years; (3) the cost arithmetic - under
  $100 the shipping eats the trade, a 1-month flip loses at the median, 3 months is the best of 1-3; (4) CGC lost to
  PSA every year; (5) do not buy what is extended (up 15%+ in a month) or still falling, nor a line whose segment (era
  x PSA 10 / below 10) rose 20%+ in 3 months; (6) auctions close 9% under fixed-price sales; one point of buying
  discount = 1.25 points of ROI. WHAT FAILED: the dip rank as the tab has it (+7.1 points from the dip month's own
  price, -1.9 from a price one could really pay - the bounce of a noisy month; a quarter to a third of the deepest dips
  are new releases); momentum; set / Pokemon / era rotation; machine learning as the selector (12 variants); take-profit
  at the target; chance tables built in one market state. THE PROTOCOL every test used: signals from months <= t, entry
  = month t+1's median, exit = month t+1+h (never the signal month's own price). CAUTIONS: one falling market (2022-23)
  and one rising one (2024-26); every rule was chosen on the history it was tested on - the past numbers are upper
  bounds. THE FORWARD TEST: results/E24_forward_test_2026-10.csv holds every gated line with its flags as of 2026-10;
  scripts/score_forward_tests.py scores it once later months are in (from February 2027) - do that first in the next
  round. A LESSON KEPT: a level compared over time from a median over whichever lines trade is not like for like (the
  PSA 10 / PSA 9 ratio "doubled" by mix alone) - chain the same lines, as the market index does.
  LATER IN THE SAME ROUND (E61-E91, same folder): (a) hold 3 months - 1, 2 and 3 months earn alike at 14% under, but at
  10% under with an auction exit the 1-month hold lost 53% of the account and the 3-month hold made +125%; (b) the bet
  is in or out by the market's state, not a dial, and "market not hot" is a note, not a rule, once the line and segment
  rules are in; (c) the one line-level ranking that survived every control: catch-up across grades + cheap against the
  raw card + a clean month, ranked inside month x segment, nothing fitted - top over bottom fifth in 50 of 55 months,
  at holds of 1-6 months, on lines outside the gates; worth about 3 points of chance either side of a table row, good
  for a quarter; (d) of the spread of trade results a third is the month, a fifth the segment, under 1% the line, nearly
  half the card's own luck - an expected ROI per slab missed by 22 points on held-out years, so show a chance band;
  results/E74_roi_selector_table.csv is the one table for the "pick your ROI" feature (hold x market state x kind of
  line x target -> chance, range, discount needed); (e) "segment up 20%+" meant losses only in Contemporary (about half
  the usual result elsewhere) and "extended" / "still falling" are clear only in the newer eras; (f) the going price is
  the median of the month's SECOND HALF (the whole month is stale when a line moves), and auctions move first by
  weeks; (g) every move and threshold in that folder is a LOG change (0.20 = +22%); (h) results/F02_predictions_2026-10.csv
  holds eleven dated predictions for the forward test - score them first (scripts/score_forward_tests.py measures them);
  a first, thin look at November 2026 (E77) went their way: the older eras' October spike was coming back within weeks;
  (i) THE MARKET IN THREE LEVELS (E107-E120) - red: index below its 12-month average (gated lines -4% over 3 months);
  amber: above it, but hot (heat score 0.70+, E93) or under 40% of gated lines pass the three line filters (+5.5%;
  only the passing lines dependable, +12%); green: above, not hot, 40%+ pass (+34%, never a losing month). The order
  survived past-only thresholds, a threshold grid and a placebo; built from that round's own filters on four or five
  waves, so forward-test it first. Amber is not "stay out": it is "only what passes". 2026-10 read amber on both counts.
- **THE GRADED FORECAST'S MODEL SINCE 2026-11-23 (v3: the market's level, the kind of line, the hold).** Brett, after
  the research round, asked whether the dip rank and the Chance should come off the site; the answer given (rank off
  as a buy ranking, its far-above end kept as an "extended" warning; Chance kept but rebuilt on the level / the rules /
  the era / the hold, shown with a range, capped well under 95%; Best to Buy reworked; the raw tab untouched) he took
  with "first we make those changes". WHAT IS BUILT (graded_forecast.py, VERSION "graded v3 ..."): _prep also returns
  SD (the spread of the month's sales), H (second half of the month over the first), page, first_m, era, relm (the
  card's Card Ladder era and its release month: graded_site.fc_meta - cards[id].era[1], PriceCharting's release date
  of the card, else dictionary/sets.csv by the set's name; a date only, no PriceCharting price). _model(P) follows
  the research's definitions on the site's own lines (checked: the levels of 54 of 55 months equal the research's
  E112 - 2026-03 sits on the 0.70 heat line -, and the extended / still-falling / segment flags of all 2,273 gated
  lines of 2026-10 equal its forward-test file): the index (median monthly log move of lines 12+ months past
  release, 5+ sales both months, $50+, one line per Card Ladder page and grade, chained from 2021-01); red = at or
  below the average of its 12 months before; amber = above, but heat score 0.70+ (four gauges ranked against the
  months up to then: scatter of the moves, share at a 12-month high, sales against their 12-month average, the
  index's own move) or under 40% of the busy seasoned PSA lines ($100+, 10+ sales) pass the three rules; green
  otherwise. THE CELLS (CELLS, doc.fc.cells): np_b / np_t = Modern / Contemporary PSA that passes (not extended: up
  over 0.15 log in the month or 0.25 over its 6-month average; not still falling: down over 0.07 or H under -0.07;
  its segment - era x PSA 10 / below 10 - not up 0.20+ in 3 months), busy (10+ sales in the month) / thin; nf_b /
  nf_t = fails one; vin_b / vin_t = Vintage PSA, cm_b / cm_t = Classic / Mid Era PSA (in the older eras the rules
  did not separate anything; the two are apart because Classic and Mid Era moved about twice as far as Vintage in
  the rise - amber, 3 months, thin lines: Vintage median +14%, Classic / Mid Era +30-35% - so one pooled "older"
  cell overstated a Vintage slab's Net; the page and the phone app name the cells by CELLS' order);
  new = under 12 months since release (any grader; with no release date: an era that ended years ago counts as
  seasoned, else 12+ months of sales on file); cgc; unk = PSA with no era (read from the level's pooled table).
  Busy and thin are apart because the "fails" cell differs a lot by it (amber, 3 months: busy 44%, thin 61%).
  THE ODDS (doc.fc.tables["hold|level|cell"], "hold|level|all" = the level's seasoned PSA lines pooled, "hold|all|all"):
  decision month j, bought at month j+1's median (3+ sales; NEVER month j's own - that is what flattered the dip),
  sold at the median h months later, lines $50+ with a price in month j; n, nm (decision months), mean (returns
  clipped to -80% .. +170%), p_up, q (1..99%), lo / hi (the 5% / 95% of each grid point over 200 resamples of the
  cell's months, seed fixed: the Chance's range). A cell needs 30 cases over 4 months AND half of its level's
  months, else the pooled table is read (CGC's red months are all from the last year of the fall: on its own it read
  59-66% in a red market). doc.fc.level = {now, month, above, vs12, mom1, mom3 (fractions), heat, hot, share, few,
  n_gated, n_pass, n_index, months (count per level since 2022), last (12 months), segs (each segment's 3-month
  move), beyond ([era, its run, the largest past run] for eras beyond the history), th}; doc.fc.sig = {card id: {line index:
  code}} for lines with a standard price, code = tie-breaker x 1000 (1023 none) + 1024 x cell + 16384 x flags
  (F_EXT 1, F_FALL 2, F_SEG 4, F_NEW 8, F_THIN 16, F_NOPRICE 32, F_PROXY 64, F_PREV 128, F_BEYOND 256); the line's own reading is
  of the last complete month, else the month before (F_PREV), else none (F_NOPRICE: in the newer eras counted with
  the failing lines - never "passes" without a reading). doc.fc.cap = 0.85. NO CHANCE BEYOND THE HISTORY (F_BEYOND,
  added while testing, NOT in the answer Brett took - told to him): an era's run = the larger 3-month move of its
  two PSA segments; when it is larger than the largest run any era of its side (older / newer) had in the decision
  months behind the odds, every line of that era (PSA and CGC, not "new") shows "beyond history" and gets no Chance,
  no place and no money. On the first build: Classic +122% and Mid Era +136% against +66% - about 10,800 of 39,600
  lines; the older cell would have shown them 80% and put them at the top of Best to Buy, in a state the history
  has never seen and that the research's first look at November saw coming back. It lifts by itself. THE TIE-BREAKER (_tb): rank inside
  month x segment (era x grader x 10 / below) of "the card's other grades rose more than this one over 3 months"
  minus the rank of the month's own spread - TWO of the research's three terms; the third (slab cheap against the
  raw card) needs PriceCharting's raw price and Brett keeps PriceCharting out of the forecast's calculations, so it
  is left out - and nothing is lost by it: on the research's own gated trades the two terms do as well as the three
  (+5.9 against +5.8 points of net ROI, +4.9 against +4.9 of price move; the site's two terms are the research's number
  for number - card-data data/graded/research E144, E145). With the PAGE's ranking (among every line of the segment)
  the top fifth beats the bottom fifth by 3.9 points of price move on gated lines, 43 of 54 months; 2.0 on thin lines
  (E137; an earlier version of this note set that beside E66's +5.8 as 'a third smaller' - not like for like, wrong).
  That folder's notes/08 and E134-E145 hold everything measured while this was built - the History replay written out
  month by month too (E143) - and notes/08 ends with what a second reader should doubt first; scripts/site_model_checks.py
  and scripts/site_replay_dump.py rerun it. doc.fc.regime ({up: level != red ...}) and an empty doc.fc.pct stay only so a page or phone app
  from before the change shows "no score" instead of failing; tiers / tier_levels are gone (never used by the page).
  THE PAGE (graded_fc.js): fcgDoc() wants level + sig; fcgTab keys on fcgReg(D) = the level (the raw model: up /
  down - raw_fc.js runs fcgTab, fcgCdf, fcgOrder, fcgPlaces, fcgMonteCarlo unchanged); fcgSig / fcgSigOf decode a
  code; fcgChance3 -> [chance, low, high] capped; r.fcPct is now the tie-breaker (so fcgOrder and Best to Buy are:
  Chance to the whole percent, tie-breaker, price), r.fcG the cell, r.fcF the flags, r.fcV the code, r.fcPl / fcPh
  the range. The Chance cell: the percent, its range under it (.fcg-rng; "the most shown" when even the low end is
  at the cap; "beyond history" instead of a percent for F_BEYOND), "extended" (.fcg-warn) on a flagged
  line of any era (it enters the Chance only in the newer eras); the tooltip names the kind of line, its flags, the
  cases and months. The market box: the level and why, the index against its 12-month average, the heat score, the
  share passing, the newer segments' 3-month moves, and a table of every kind of line at the pane's hold (middle
  move; Chance at the % under with its range). The gate is "Buy only when the market is green or amber" (closes on
  red; same box, id fcg-gate, same phone sync key). The bar stops at 85 (body.html max, fcgInputs clamp).
  Recording / Purchases: the Rank column is Line (same header key fcPct, so saved layouts hold; it sorts by the
  tie-breaker): fcgLineCell - the kind in words, busy / thin, "tie NN", the warning. A recorded plan or a Spotcheck
  set files the code in the slab's 9th figure (the collector keeps 9 figures, an int there) and the level in reg;
  History tells a v3 record from an older one (the dip rank x 1000) by /\bv3\b/ in the record's model. Net / ROI
  are still the cell's mean return (now said in the help: an average, off by ~22 points on a single trade in the
  research - trust the Chance and its range more). PHONE APP (page/app/app.js, sw.js cache ssc-v21): same data
  (app/data.bin fc: level, cells, cap, sig, tables as [mean, q, lo, hi, n, nm]), same chance / cap / gate / order;
  the slab card's "Rank" is "Line" (lineCard); the bar's limit is 85. An app still cached from before shows no
  score for one start, then fetches the new one. HISTORY ON THE SAME MODEL (the same day, a second patch): graded_forecast.build_hist
  -> graded_hist.bin v3 = {v: 3, months, lv (each month's level as it read then), up (1 unless red), vs12, first
  (1: the 3-month hold ran on the whole period's odds - too few outcomes at that level were over yet; 18 of 58
  months, among them most green ones: hindsight, starred on the page), tab[month][hold - 1][cell] = [mean, 5% ..
  95% grid] from the decisions of that level whose hold was over by then (30 cases over 4 months and half of the
  level's months so far, else the level's pooled seasoned PSA lines known then, else the whole period's), cands[month]
  = the month's lines $50+ with a price that month AND the next, one per page and grade, the HIST_K = 16 best by
  tie-breaker of each cell and grade: [card id, line index, the price bought at - the NEXT month's median; the
  month's own for the newest month -, code as doc.fc.sig (F_BEYOND as it read then), the return 1..6 months after
  the buy x 1000, sales that month], cap}. A hold decided in month m is over at month m + 1 + h (fhgDone). "Beyond
  the history" then (beyond_then): the era's run is a run at all (0.20+) and larger than any run an era of its side
  had had up to two months before - so the first big run of a side is beyond by definition (Contemporary 2024-05,
  Modern 2025-02 / 03, Vintage 2025-09 ...); beyond() for today carries the same 0.20 floor. THE TREND FILES: cf[gk]
  has a sixth array, the line's reading month by month (graded_forecast.month_codes: cell + 16 x (1 extended, 2 still
  falling, 4 segment ran, 8 beyond then), -1 none); Pre-Sales Spotcheck (fhsSlab) places a slab in each past month
  from it - no rank, no cut points (rq is gone) -, reads the odds of that cell at that month's level from tab, buys
  the month after at that month's median (3+ sales) and sells at the median the hold later; a month counts when the
  line had a price in it and in the next. graded_fh.js needs doc.v === 3 (an older file: "arrives with the next site
  build"). On the first build, default boxes, gate on: buys in the 29 green / amber months only; mean ROI of the
  months' plans +9% (1 month), +34% (3), +55% (6) with a mean stated chance of 83-85% - in-sample by construction
  (levels and rules chosen on these months, whole-period odds in 18 of them): upper bounds, and the 1-month holds of
  mid 2026 came in at -7% to 0% against a stated 72-85%. The model before this one (the dip rank: _pairs, rq, HIST_K
  per group) is out of graded_forecast.py; _prep still makes Pn / buy / dev12 / pct for the trend files' older
  arrays. STILL OPEN FOR BRETT:
  whether Net / ROI should become a middle outcome with a range. (The raw-card term in the tie-breaker: settled - it
  would add nothing, card-data research E144 / E145.) All of it rests on one fall and one rise: the help says to read
  the figures as upper bounds.
- **THE MINIMUM ROI AND NET PER SLAB, AND HISTORY ON ONE PATTERN (2026-11-23, later the same day).** Brett: "for the
  minimum net and ROI, that wouldn't be for the plan ... it would be card specific. So if I say 10% that I would only want
  to see cards, that would give me 10% ROI. And if I have it set to 1 month hold, maybe there's nothing. But then if I
  change it to 3 month hold, then maybe some of them will pop up"; on both the website and the phone. Your plan has two
  boxes under the chance bar, Min predicted ROI per slab (%) and Min predicted net per slab ($), 0 = none (FCG_IN minroi /
  minnet; fcgInputs gives minroi as a fraction): a slab's Net and ROI % at the pane's hold against them (fcgMinOk /
  fcgRowMinOk; a slab with no prediction clears no minimum). Forecasting LISTS only the slabs that clear them (tables.fcg
  extra); Recording keeps every row but gives money only to those (like the bar); the History replay's plans buy only
  those (fhgPlan). The phone app (Show tab: Min expected ROI / net per slab, settings minRoi / minNet, SET_LIM, plan().low)
  keeps such a slab on its table, dimmed, out of the buys, with the reason on its sheet; Sync from phone / website carry
  both (FCG_SYNC_MAP minRoi / minNet, PLAN_KEYS); sw.js ssc-v22 - the phone's part went out in its own patch after the
  website's (Brett was away from Wi-Fi). HISTORY (Brett: "the only things that I really care about
  is the predicted ROI as a column, the predicted net as a column, and then the actual ROI, and then the actual net"; "I
  want them to be kind of similar in terms of format, similar columns"; "maybe when I click on a card and I see it by
  month, I see a pop up of it"; he approved pictures first): the three windows show ONE hold at a time - History's Hold
  buttons (#fhg-hold) set Your plan's Hold for (fhSetHold) - with the same columns, Predicted Net / ROI / Range and Actual
  Net / ROI (fhCells; "in range" / "outside" beside the actual), four boxes above each table (fhStats: how many with a
  result, the predicted and actual on average, how often inside the range), a row opened lists its cards with the same
  columns (fhCardTable), and a card's name opens a pop-up (#fhc-pop, fhcPaint) with its months: fhLook = the old
  fhsSlab without the bar and gate, plus each month's net and 10% / 90% range from its kind's grid (grid[2] / grid[18]).
  The replay runs only the shown hold (fhgRun; picks carry lo / hi); Recorded Purchases' rows are rec.holds[h - 1] and
  fhrActual, a slab's prediction is its recorded net for the recorded hold, else its kind's odds of rec.month from the
  replay file; Pre-Sales Spotcheck buys the whole set in EVERY month it had a price (no bar, no gate - Brett wants the
  model's accuracy), each month's basket through fcgMonteCarlo, the row = the average month with a result (fhsSet). The
  Holds… picker, the hold eyes (FHH) and the slab lists' Columns… / flags / Review in History are gone (still on the other
  pages). Also fixed: fhrBasis read a v3 record as PriceCharting's (its model name no longer says Card Ladder).
  MIN CARD LADDER SALES LAST MONTH (the same evening, Brett: "on the mobile app ... we have the min sales per month. I would
  like to also include this feature on the website ... if I ... type in 10, then it will only show me cards that have had ten
  sales within the past month. Though for the forecasting replay ... it would be month specific"): Your plan's third box
  (FCG_IN minsales, 5 by default as on the phone; 0 = none) against the row's r[37] (Card Ladder's sales of the grade last
  calendar month - the phone's "sold"), inside fcgRowMinOk, so it acts where the two minimums do (Forecasting lists only,
  Recording no money, the replay); the replay checks each candidate's sales in ITS month (cands[month][k][10], fhgPlan).
  The phone's Sync from website carries it (PLAN_KEYS minSales; ssc-v23). On the first build: 5 hides 16,802 of 25,195
  Forecasting rows; in the replay (3 months, $1,000) the plans' predicted vs actual mean ROI read +41.6 / +33.9% at 0,
  +39.4 / +34.2% at 5, +30.2 / +29.7% at 10, +27.5 / +26.8% at 20 - the busier the lines, the closer the prediction.
- **HISTORY'S ARCHIVE AND SHOW NAMES (2026-11-23, late).** Brett: "May you provide me the option to remove saved files or
  saved reports. And then if I remove it, maybe it can go into a folder, like an archive button ... and have the option
  to restore it"; "on the website next to the date, I also want the it to show the show name". Recorded Purchases and
  Pre-Sales Spotcheck: each row's first line is the date, then the show name (the phone's name for the record / set; a
  record made on the website has none: "+ show name" gives one, ✎ changes it, Enter saves, Escape cancels); each row has
  an Archive button (and "Archive this record / set" when opened), and the Archive chip beside the search (count of
  archived) lists the archived ones with Restore and Delete forever (two clicks; the old Remove - the collector's
  '_del'). The collector keeps both on the record: {type 'gplan_arch' | 'gspot_arch', t, id, on: 1 | 0} sets rec.arch (the
  time) or clears it, {type 'gplan_name' | 'gspot_name', t, id, name} sets rec.name (gplan_record; published as before in
  live.gplans / spots.bin, kind_t moved). The page (graded_fh.js FHA, localStorage 'fh-over') shows its own change at once
  and keeps it until the collector's copy agrees, asking again every 5 minutes while it does not (a lost message, or a
  collector still on older code) and dropping it after 3 days. The windows' counts leave the archived out; the boxes
  above the table are hidden in the Archive. Nothing on the phone changed.
- **THE EXPECTED NET IS THE NET COLUMN ADDED UP; A CARD LADDER LINE IS BOUGHT ONCE (2026-12-08, g60).** Brett, of graded
  Forecasting at $20,000: "how is min card sale 6 a lower expected profit then min card sale 5. that makes no sense" - the
  tile said $11,628 at a minimum of 5 sales and $12,331 at 6, though 5 allows every slab 6 does. Reproduced on the live
  page to the dollar; the cause was the tile itself: it was the AVERAGE OF 2,000 DRAWS, which moves by a few hundred dollars
  whenever the list of slabs changes (the same two plans with 150,000 draws: $11,830 and $11,729), and it ran about 17%
  above the slabs' Net added up ($10,095 / $10,013), because a draw is read off the percentiles as they are (the cell's
  99th percentile was +406%) while a slab's Net counts each past return between -80% and +170%. Two fixes he asked for
  ("yes.... please fix"): (1) graded_fc.js `fcgBasket(D, picks, I, fee, n, tab)` = fcgMonteCarlo's range, median and chance
  with `mean` = the picks' predicted nets added up (q x fcgNet(std, table mean, % under, fee) - the Net column; `sim` keeps
  the draws' average; a table without a mean leaves the simulated one). Every graded caller uses it: Forecasting
  (fcgAllocate), Recording and Purchases (graded_rec.js), the six holds of a recorded plan, History's replay and
  Spotcheck (graded_fh.js); the phone app's basket() (the holds it sends with Record purchases) the same way (sw.js
  ssc-v26). THE RAW TAB CALLS fcgMonteCarlo ITSELF AND IS AS IT WAS. So History's Predicted Net / ROI come out a little
  lower than before (the capped means), and a record made before this keeps the figures it was sent with. (2)
  `fcgLineKey(r)` = the card's Card Ladder page (matched-<spec> and psa-<spec> one page; a card without a page by its own
  id) + the grade; fcgAllocate gives money to the first row of a line in buy order and none to a later one (r.fcDup = the
  row that holds it; "=" under QTY with the reason on hover; FCG.dup and a line in the summary). Why: two PriceCharting
  names matched to one Card Ladder page ("Umbreon [Cracked Ice Holo] #10" and "Umbreon #10", the two Lickitung #37, the
  two Blastoise EX #104) show the same Card Ladder price at each grade and were bought as two slabs - 5 of his 22. Only
  Forecasting: on Recording / Purchases / the phone every row is a slab he scanned. On the live data after both: 23 slabs
  and $10,065 at 5, 16 and $10,055 at 6, 38 and $10,155 at 0 - but a looser filter is still not BOUND to give more, since
  the plan buys by chance, not by profit. Not done (not asked): more draws for the range, whose ends still move a few
  percent when the list changes; choosing which of two names is the right card (Review shows it). Test:
  /tmp scratch t_g60/t.js (node, the functions cut out of graded_fc.js: the line key, the allocation with copies / a
  filtered view / a red market, the exact mean against the Net column, the range untouched) and a dry run in the live
  page with the functions under other names.
- **THE GRADED BUY ORDER IS THE MONEY (2026-12-08, g61).** Brett: "is the forecast sorted by chance ... I would prefer to
  have it sorted by what's going to make the most money, being that I already have the chance filter in place". It was
  Chance first (to the whole percent), then the tie-breaker, then the price. Now graded_fc.js `fcgMoney(r)` = Net / (the
  price paid + the shipping) = fcN / (fcS x (1 - fcD)), and `fcgOrderMoney` = that to 0.1% first, then fcgOrder (Chance,
  tie-breaker, price): the most money from a fixed capital is the best return on each dollar first. Not the ROI column
  (it leaves the $5.20 out of the denominator, so it favoured the cheapest slabs: 72 slabs at $20,000) and not the Net in
  dollars (every slab of one kind at one % under is predicted the same percent, so dollars-first only buys the dearest:
  6 slabs, $9,922, a wider range). Used by Forecasting (fcgRows, fcgAllocate), Recording / Purchases (graded_rec.js),
  History's replay (fhgPlan: en / (buy + ship)) and the phone app's plan() (sw.js ssc-v27); THE RAW TAB KEEPS fcgOrder.
  fcgPlaces numbers Best to Buy in the given order and Best Chance from a copy sorted by Chance (it had assumed the rows
  came in Chance order; the raw tab's numbers are unchanged). On the day it changed almost nothing at his settings
  ($20,000, 3 months, amber, 14.1% under, bar 50%, 5+ sales): 30 slabs, $9,975 against $9,973 - one kind, Classic / Mid
  Era lines with 3-9 sales (cell 7, 177 lines worth $181k), has both the top chance (85%, the cap) and the top return
  (+49.6%). The orders part when a kind with a lower chance is predicted more (that day: Classic / Mid 10+ at 77% and
  +32% against Vintage 10+ at 79% and +15%), and on Recording / the phone, where each slab has its own % under.
- **NO HOLD, AND THE ROI ON ALL THE MONEY (2026-12-08, g62).** Brett checked the arithmetic: "if I buy a card at 14.1% under,
  then I would be selling that same card on eBay ... if I were to sell them immediately ... I would break even ... if I
  chose 10% ROI, then those shouldn't be available options if I assumed that my hold time was 0 ... I would like there to
  also be a no hold option on the control panel, so that I can make sure that everything works", then "Yes pleasse do
  both" to the two changes offered. It already was so: Net = Card Ladder's price x (1 + the hold's expected move) x
  (1 - 14.11%) - the price paid - $5.20, and a 10% minimum let cards through at 14.1% under only because of the expected
  rise. (1) NO HOLD: Hold for "No hold" (value 0, body.html #fcg-h; fcgInputs parses 0); graded_fc.js `fcgHold0(D)` = a
  table {mean 0, q all 0, h0: 1}, given by fcgTab(D, 0, g) and by fcgCalc to every slab with a standard price (no line,
  no beyond-history needed); fcgChance3 returns 100% or 0% for it (no 85% cap: nothing is forecast), fcgBasket's chance
  1 or 0; the summary, the market box (one sentence instead of the odds table), the Chance cell ("no hold"), the help
  and the minimum's wording know it (fcgUnit, fcgHoldWord). Checked: 14.1% under nets -$0.11 on $1,000 and shows 0%; 22%
  gives a 10.1% ROI and 100%; 24.1% 13.2% (Brett had guessed 24.1% for about 10%: each point under 14.1% adds about
  1.3 points of ROI, since it is measured on the smaller amount paid). History has no no-hold view: fhH() = at least
  1 month (fhgSettings, the Hold bar says so). The phone app the same (tabFor(fc, 0) = hold0, a "None" button on Show,
  Sync carries 0 both ways; sw.js ssc-v28). (2) THE ROI COUNTS THE SHIPPING: r.fcR = Net / (std x (1 - % under)) =
  Net / (the buy price + the shipping) - the ROI column, the minimum ROI, the plan tile's %, Recording / Purchases'
  tiles (fcrOut: their rows' prices + shipping), History's replay, records, slabs and Spotcheck (c.out, fhrOut, paid +
  ship), the replay's minimum (en / (buy + ship)) and the phone (net / (pay + ship)). It was Net / the buy price, which
  left the $5.20 out (a $50 slab at 24.1% under showed 15.3%, really 13.2%). The raw tab is untouched. The $5.20 is
  $4.50 label + $0.30 supplies + eBay's $0.40 per order (so the $0.40 IS in it); sales of $750+ need signature
  confirmation (eBay seller protection), a few dollars the $5.20 does not cover. Tests: scratch t_g60/t2.js (the
  website's functions: no hold at 14.1 / 22 / 24.1%, a $50 slab, the baskets, the cap kept for forecasts) and t3.js
  (the phone's tabFor / basket).
  G62 BROKE THE GRADED PAGES FOR ABOUT 20 MINUTES: the new `h:` in fcgInputs() ended with a `// 0 = no hold` comment
  and disc was on the same line, so disc was commented out - every slab showed no chance, the summary "NaN% under".
  The syntax check and the function tests passed (their I carried its own disc). g63 put the comment above the function;
  t_g60/t4.js runs fcgInputs() against a fake form and lists any key that is missing. RULE: never add a // comment in the
  middle of a line, and run the page's own input reader before a deploy.
- **SUSPECT PRICES, STEP 1A: THE SIGNS, THE BUTTON, THE PHONE (2026-12-09, g64).** Brett: sellers "post a listing on eBay ...
  then they'll have a different account ... purchase the card. So they literally sell their own card and then buy their own
  card. And they'll do it like 5 times ... So that card ladder and price charting consequently overestimates the value";
  "I don't want to be a victim of scams"; then: "I think that we should just automatically exclude them, and we'll put
  them in a button ... so I can take a look at them"; and with the go-ahead for every step: "if you find that they ...
  remove listings that were formerly thought to be fraudulent, but were actually true, then don't remove them"; "do
  everything that you think is best to stop the possibility of me purchasing fraudulent listings for cards that have very
  few sales"; "I'm okay with the graded search taking over the calls for the raw card collection". THE PLAN he approved:
  (1) tested warning signs + a Suspect prices list on the site and the phone, (2) cert numbers read off sale photos (the
  same slab sold again, even with new photos; "this slab sold before" on the phone), (3) eBay's unsold graded listings
  (copies sitting unsold under the price), (4) the grader's own photo and record beside a scanned slab; plus sales Card
  Ladder later removes dropped from ours, and the plan's slabs re-read first each night. This entry is step 1a.
  WHAT WAS MEASURED FIRST (scratch: fraud/; to be filed in card-data data/graded/research notes/09): every Card Ladder
  sale with its seller and photo (card-data cardladder/sales, 5.6M PSA / CGC sales, 15,808 pages) -> each line's standard
  price at each month end 2023-01..2026-08 as cl_sales.standard makes it, against the median of its sales 2-4 months
  later (259,000 line-months). Base: fell 25%+ in 3-7% of cases, ended under the standard in 19-32%. Few sales is NOT
  where the big drops were ($1,000+ lines with under 10 sales a month fell 25%+ in 3-4%; with 20+ in 19%: new releases).
  2-4% of sales are followed by the same photos selling again within 60 days, mostly consignment auctions relisted after
  an unpaid sale (probstein, zandgemporium, dcsports87), the second sale lower (median 0.93-1.00x; 10-22% of them 25%+
  lower). 65 pages read twice a day or two apart: 11 of 13,310 recent sales had been REMOVED by Card Ladder in between,
  among them $10,850-$23,400 sales - ours are never removed (step 1b). The Hodges-Lehmann middle is NOT safe against two
  fake sales in five: [500, 500, 500, 1500, 1500] gives $1,000.
  THE SIGNS (cl_sales.py PRICE CHECKS has every threshold and each sign's own numbers; window = the standard's own 30 /
  60 / 90 days): STRONG, one removes - nl the two newest sales' median <= 0.8x the standard; l2 a window of 3-9 sales
  with 2+ sales (and a tenth of them) <= 0.7x; an the standard >= 1.05x the next grade up's (same card and grader);
  ra rose 2.7x more than the card's other grades over the year. WEAK, one = a "check" tag, two remove - h2 2+ sales and
  a fifth of the window >= 1.3x the standard (the self-bought-copies mark: alone the middle mostly held, with real
  sales under it l2 fires too); lb a busy window (10+) with a tenth <= 0.7x; fh / fl one sale 2.5x above / below in a
  window of 3-9; rw rose 1.8-2.7x more than the other grades; rl the same slab sold again 15%+ lower (step 1b; its
  first sale also leaves the price). Reserved: ak (eBay asks, step 3), cr (cert, step 2). LEFT OUT because they did
  nothing: one seller making most sales, no auctions, the same slab resold at the same price, one far sale among many.
  A FIRST DRAFT IGNORED THE NUMBER OF SALES and removed 20%: two sales 30% above the middle are ordinary among 280
  sales (Psyduck #226 PSA 10) and telling only among 5 - hence the window sizes. RESULT in the history: removed lines
  (5-8%) fell 25%+ in 18-21% and ended under in 37-50%, every year 2023-2026; warned (10-13%) 7-9% / 31-38%; $500+
  with under 10 sales: 5.4% removed, fell 19% against 3.3%. The removed hold a fifth to a quarter of all 25%+ falls -
  the rest carry no mark. This autumn about one slab in six is out (nl 3% -> 7%, l2 2% -> 6%: October's jump coming
  back). Chosen and tested on the same history: expect less.
  BUILD: graded_site.py row x[27] = [tier 2 | 1, [[sign, figures...]], the window's sales newest first [[day, price,
  kind]] up to 24] ("an" carries the next grade's index); cl_sales.load keeps each sale's minute and kind (P["m"],
  P["k"]); the phone's row[11] = [tier, signs]; build log "graded: price checks - ...". PAGE (graded.js r.pk;
  graded_fc.js SUSPECT PRICES block): fcgSus(r) = tier 2 and not put back -> not listed on Forecasting (fcgRows), no
  money on Forecasting / Recording (the elig filters), tagged "suspect" under the Standard price (fcgPkTag; "check" for
  tier 1, "put back" for yours; "N d old" when Card Ladder's read is 14+ days old - the run was off Nov 24-Dec 7, so many
  are); the Suspect prices (n) button beside Only Hits (#fcg-susb, Forecasting only) lists them and nothing else, no
  money planned; a tag opens #bov with the reasons in sentences, the sales behind the price and "Looks fine - put it
  back" (FCG_OK, localStorage fcg-priceok {card|grade: {t, s, c}} - THIS BROWSER ONLY, and only while no new sign has
  appeared and the standard is within 15% of what it was). Help fcg_sus. The History replay does not apply the signs
  (not computed for past months). PHONE (app.js, sw.js ssc-v29): susOf(sl, x) - a suspect slab stays on its table,
  dimmed, tagged "Suspect price", never in the buys; its sheet's pkCard says why; "Price looks fine - count it" keeps
  sl.pkOk on that slab (same expiry). Bought slabs are his decision and are recorded as before.
  TESTS (scratch fraud/site): mk.py = a local build with a TEST key (SUB=4: a quarter of the matched cards - the full
  build needs over 6 GB and this machine's shell is killed at about that; GitHub's runner has 16) + the page assembled
  as build_catalog does; t1.js (the list, tags, pop-up, put back), t2.js (the phone), t3.js (Recording); t_g60/t.js now
  cuts the FCG_OK block too.
  LIVE 2026-12-09 01:00 UTC (first build): of 39,615 rows with a Card Ladder standard price 7,029 (17.7%) are out and
  2,681 (6.8%) carry a "check" tag; the button read "Suspect prices (4,124)" (the ones in the pane's price band). Signs:
  nl 2,878, h2 2,747, l2 2,428, an 1,842, fl 1,024, lb 932, rw 764, fh 578, ra 232. Asked afterwards whether nl is
  fair on a busy line (Zacian V #GG48 PSA 10: 46 sales, the two newest $86 and $110 against $125): it is strongest
  there - windows of 25+ sales with nl alone fell 25%+ in 42% of cases against 11% without (10-24 sales: 24% / 7%).
- **SUSPECT PRICES, STEP 1B: THE SAME SLAB SOLD TWICE, SALES CARD LADDER TAKES BACK, THE LINKS (2026-12-09, g65).**
  CARD-DATA (commit b9392ca, pushed BEFORE the site patch - the build reads it): (1) tools/clingest/cl_photos.py +
  data/cardladder/photos/ - which photo, seller and listing each PSA / CGC sale of $35+ had (lines/ has no room for
  it): base_0..3.jsonl.gz made once from sales/ (the 200 days to 2026-12-09: 936,212 sales of 15,840 pages, 27 MB;
  `python3 tools/clingest/cl_photos.py backfill 200`), then <YYYY-MM>/cl_photos_<run>.jsonl.gz from every ingest
  (cl_ingest.py calls cl_photos.add right after cl_lines.add, with the sales known BEFORE the run, so only new sales are
  written; a failure there is logged and never stops the ingest). One line a page read: {pid, t, r: {grader|grade:
  [[minutes since 2000, price, photo, seller, listing]]}}; photo e<id> = eBay's picture id, f<name> = Card Ladder's own
  copy, u<address> = other; listing = the eBay item number. (2) cl_lines.py: a record may carry x = {grader|grade:
  [[minutes, price]]} - sales on file that THIS full read of the page no longer shows (gone_of: only inside the span
  the page still covers - a page capped at 10,000 sales covers back to its oldest -, and never more than 5 sales or
  3% of the span in one read, so a broken read cannot wipe a page); known() and load() drop them for every record
  before it (file-name order = time order). No workflow change was needed: the ingest's commit step already adds
  data/cardladder, and the site build's checkout takes data/cardladder/ but sales/.
  SITE: cl_sales.load honours x (a sale named there is gone when it was filed by an earlier record); cl_sales.
  load_photos(photos_dir, cl_page) -> per page and grade gh {(minute, cents): [next minute, next price, same seller]} =
  the sales whose photo comes back in a LATER sale of the same line within RESOLD_DAYS 60 under another listing, and it
  {(minute, cents): eBay item}. graded_site.py takes the gh sales OUT of a row's sales before the standard price, the
  stats and the counts (the model's history keeps every sale - dropping them there would use what was only known
  later); a dropped sale that stood in the window 15%+ above the sale that followed (RESOLD_DROP 0.85) gives the weak
  sign rl = ["rl", first price, next price, first day, next day, how many]; x[27]'s sales rows gained a 4th field, the
  eBay item, and the pop-up a "Check it" column linking each sale to its eBay listing (photos, and on an auction the
  bid history - the one place a self-bought sale can show; no API gives the bidders). Build log: "graded: sale photos of
  N pages - M sales whose slab sold again ..." and "graded: N sales whose slab sold again were left out of the prices
  of M rows". Phone: the rl sentence only (sw.js ssc-v30).
  MEASURED (card-data data/graded/research notes/09, E146-E151, scripts/suspect_prices, results S00-S03 - THE STUDY IS
  FILED THERE; its numbers replace the rougher ones in the 1A entry above): of 3.69M PSA / CGC sales of $35+, 2.1% are
  followed by the same photo selling again within 60 days (median 13 days later, 97% the same seller); $1,000+ sales
  3.2%, of which 30% came back 15%+ lower (under $1,000: 20%); a third come back within 5% of the first price - an
  everyday relist, which is why "resold at the same price" is no sign. A seller using ONE stock photo for several
  copies under separate listings reads the same way (one sale too few counted, the price hardly moves). On the test
  build Brett's Vaporeon Gold Star PSA 1 now reads $1,515 with the rl note ($2,375 on
  Oct 15, the same slab $1,250 on Nov 6); Plasma Storm Lugia EX PSA 6 reads $859 with no sign (the price has come
  down by itself); Crystal Guardians Charizard reverse holo PSA 1 stays out (priced above PSA 2).
  LIMITS: the same photos only - new photos of the same slab need the cert number read off the picture (step 2); the
  photo store reaches back 200 days. Tests: fraud/t1b/t_gone.py (taken-back sales, the guards, a corrected price),
  fraud/site t4.js (the three slabs above, the links).
- **SUSPECT PRICES, STEP 2: THE CERT NUMBER ON A SALE'S PHOTO (2026-12-09, g66).** What it is for: the same photo only
  catches a relist with the same pictures; the cert number is the slab's own number, so a slab photographed again (or
  sold by another account) is still known, and a slab scanned at a show can be shown its own eBay sales.
  THE READER: cl_certs.js (its header: THE SALE PHOTOS) - when its Card Ladder picture pass is done, the rest of the
  run's 40 minutes reads the photos of Card Ladder's SALES from card-data cardladder/photos: lines (page x grader x
  grade) whose sales of their last 90 days have a middle price of $50+ and number 15 or fewer (SALE_MIN / SALE_THIN /
  SALE_DAYS), every photo of such a line in the store; order: $200+ with 9 sales or fewer, then $100+, then the rest,
  dearest line first; a photo is read once (same zxing + finder, same cert rules as the picture pass), one the picture
  pass already read is not read again (Card Ladder's picture of a grade IS one of its sales' photos: eb:<id> = e<id>,
  fb:sales%2F<name> = f<name>). Reads: card-data cardladder/pic_certs/salecerts_<YYYY-MM>.csv (read_at, grader, pic =
  the store's photo key, status ok / none / many / err, cert, how, v). NOT put on card_ladder_cert.csv (that is the
  list Brett's reader opens pages from). About 250,000 photos qualify; at 3 downloads a second, 40 minutes every two
  hours, that is roughly three days for the first pass, then each night's new sales. The picture pass's own yield on
  such photos: 129,180 of 137,071 read (94%). THE WORKFLOW cl_certs.yml got one line through the Chrome editor
  (commit 85de37f, blob d19a4ddf...): data/cardladder/photos/ in its sparse checkout of card-data; its save step
  already commits pic_certs/. (GitHub's editor has moved: the CodeMirror view is document.querySelector('.cm-content')
  .cmTile.view now, not .cmView.view; and its commit dialog pre-fills a Copilot description - clear the box before
  typing.) Without the photo store in the checkout the pass logs "skipped".
  THE SITE: cl_sales.load_sale_certs(pic_certs) = {(grader, photo key): cert} from salecerts_*.csv and the picture
  pass's reads_*.csv (so 48,445 sales had a cert on day one); load_photos(..., certs) - THE SAME SLAB is the same photo
  (any seller), or the same cert from the SAME seller with a new photo, within 60 days under another listing; the
  same cert from ANOTHER seller (or an unknown one - auction houses) is a slab bought and sold on: two real sales,
  both kept (Brett: do not remove true ones). gh entries carry a 4th value (1 = known by the cert), "ce" maps a sale
  to its cert; the rl sign carries it as q[6] ("the same cert number, photographed again"); x[27]'s sales rows carry
  the cert as a 5th field (rows end at their last non-empty field) and the Suspect prices pop-up shows a "Slab
  (cert)" column linked to PSA's / CGC's cert page, with "same slab xN" where one cert sits on two listings (two
  sales under ONE listing - several copies, one photo - are not counted as one slab twice). No new sign: a cert
  match has no history to be tested on, so it feeds the tested rl / the price (step 1's "cr" stays reserved and
  unused). Build log: "graded: sale photos ... (N known by the cert number); M sales with the cert read off the
  photo". On the certs read so far 396 certs sit on two or more sales: 230 the same photo and seller within 60 days
  (already caught), 120 a NEW photo by the same seller within 60 days (what this step adds), 16 by another seller.
  THE PHONE: graded_site.py writes app/certsales.bin (the page's key): {gk, certs: {"p<PSA cert>" | "c<CGC cert>":
  [[day, price, eBay item, card id, grade index]]}} oldest first, one sale a listing; sw.js (ssc-v31) serves it like
  data.bin (network first, the phone's copy after 6 s); app.js loads it after the card data (CS, loadCertSales) and
  shows, for a scanned slab whose cert is in it: a line on its row and on its cert-link row ("this slab sold $750
  Nov 23 (2 sales)" - soldHint) and on its sheet the card "This exact slab on eBay" (csCard: every sale with its
  date, price and listing link; two prices in a short time explained; "what the slab last went for is the nearest
  thing to what it cost the vendor"). Works for a slab not identified yet (it needs only grader + cert).
  Tests: fraud/t2 (the reader on generated slab pictures with a stand-in for the downloads: thin dear lines read,
  busy / cheap ones not, nothing read twice, no store = skipped), fraud/t2/u (the same-slab rules), fraud/site t5.js
  (the phone card, hints, the site's cert column).
- **SUSPECT PRICES, STEP 3: EBAY'S UNSOLD GRADED LISTINGS, THE ASKS (2026-12-09, g67).** Brett: "if there's a whole
  bunch of cards that are on eBay ... and they haven't been sold and they're at $500, and then at the same time there's
  like 5 cards that were sold for $1,500, then that would also be a clue"; "I'm okay with the graded search taking over
  the calls for the raw card collection uses."
  THE PIECES. graded_asks.py (no network; the collector and the site build both import it): parse_grade(title) -> one
  grader with one grade, PSA or CGC, the site's key ("psa|g10", "cgc|g10pristine"; no qualifier, not authentic /
  signed; another grader named without a grade is a search word); strip_grade + SHORT ("1ST ED", "REV.FOIL", "NAT'L
  CHAMPS") -> ebay_sweep.match_title (the raw matcher rejects "PSA"), with a bare-number fallback ("Trapinch EX Dragon
  78"); page_profile / fits / build_plan (below); judge (the sign). gasks.py (the collector's sweep; its header says
  everything). card-data tools/clingest/cl_titles.py + data/cardladder/titles/ (commit 20adc9b): up to 10 of each
  page's newest eBay sale titles (base.jsonl.gz: 15,294 pages, 123,396 titles; each ingest adds its pages').
  WHICH PAGE A LISTING BELONGS WITH - LIKE FOR LIKE. Card Ladder keeps stamps, promos, editions and reverse foils on
  pages of their own, and a page is not always paired with the PriceCharting row of the same printing (the title
  reader put 81% of 35,582 labelled sale titles on their page's paired card, 3-4% on another - mostly special
  printings). So a listing is NOT filed by the card it reads as alone. The site's build reads every page's own sale
  titles with the same reader and catalog (the newest daily snapshot, as on the collector) and plans a page only when
  most of its titles read as one card (3+ and 60%) that no other page's titles read as; the listing's printing words
  (PRINT_WORDS) must agree with the page's titles (a word they never use, or lack one they always use = left out).
  On 10,224 sale titles held back from the profiles: 98.9% of the ones filed went to their own page, 69% were filed.
  Grade reading: 99.5% agree with Card Ladder's label (most of the rest are Card Ladder's own slips), 96% parsed.
  THE PLAN: graded_site.py asks_plan() -> public/asks_plan.bin (the page's key): {floor 40, top, low 0.4, gk, plan:
  {card id as the reader reads it: {p: page, c: the site's card ids, w: printing-word shares, g: {grade index:
  standard}}}} for lines of $100+ (ASK_MIN_STD; the floor is ASK_LOW x that). The collector re-reads it hourly.
  THE SWEEP (gasks.py, called once a cycle from collector.cycle step 2b; never raises, a failure waits 10 minutes):
  every US fixed-price listing with eBay's Graded condition (conditionIds 2750, category 183454, Game Pokemon TCG) from
  the floor up, newest first, in price bands (first 12% wide each) - a band with more than eBay's 10,000 results a
  query is cut in two and the bands a sweep ends with start the next. Each title is read; a listing on a planned line
  priced 40%-130% of its standard is counted and the cheapest KEEP 8 kept ([item, total, best offer, seller, feedback,
  percent, listed day, title]). One sweep a day at most (SWEEP_EVERY_H 24 from the last START). CALLS: PER_MIN 1.5 a
  minute while a sweep is under way (2,160 a day at most; collector.refill reserves them, so the raw optional work -
  re-reads, confirmations - drops from ~2.3 to ~0.8 calls a minute meanwhile; raw discovery is untouched), none
  between sweeps, nothing when under 300 calls are left. The store is its own file (data/gasks.json.gz, saved every 10
  minutes and before a restart: a sweep goes on where it stopped). Published as live/gasks.bin at most every half
  hour (the lines the sweep under way has walked already replace the last sweep's); once a week a finished sweep goes
  to the archive branch (gasks/<day>.json.gz.enc) - the history the sign will be tested on. Hourly log line "Graded
  asks: ..." (counts only). NOT KNOWN UNTIL THE FIRST SWEEP FINISHES: how many graded listings there are from $40 up,
  so how many calls a sweep costs (the log's "sweep 1 finished in ... calls"); if one takes much over a day, raise
  graded_asks.ASK_MIN_STD (the floor follows) - a site patch, the collector follows the plan.
  THE SIGN (graded_asks.judge, in the site build): copies at or under 75% of the standard (ASK_UNDER), listed 7+ days
  (ASK_AGED_D), seller with 50+ ratings and 98%+ (ASK_FB_MIN / ASK_PCT_MIN), and at or above 0.8 x the LOWER QUARTILE
  of what the line itself sold at in the year before the window (cl_sales.prior_low - the lowest sale was tried and
  let nearly everything through; a level the line did not sell at is another item). Three such sellers = "ak", strong,
  the slab is out; two = "aw", a weak sign; with under 3 sales in that year only "aw". gasks.bin older than 10 days
  (ASK_STALE_D) is ignored. UNTESTED ON HISTORY and said so on the page (the asks exist only from now); its ground is
  the logic - at that price for a week, it would have been bought if the price were real.
  PAGE: x[27] gains a 4th element [copies in all, [[item, total, best offer, feedback, percent, listed, title]],
  read]; the pop-up shows "Listed on eBay now" (first, when the asks sign is there) with each listing linked; when the
  asks sign is the only one the evidence line says it is new and untested; help fcg_sus. Phone: the two sentences
  (sw.js ssc-v32).
  TESTS: fraud/asks ev.py / ev3.py (the reader against 36,828 labelled sale titles; --strict holds them out of the
  profiles), t_sweep.py (the sweep against a made-up eBay of 59,000 listings: bands, a band of 12,400 split, 10,300
  at one price, a restart in the middle, the same lines and counts as a direct pass, the next sweep from the learned
  bands, tick's pace, the low-calls stop, an error swallowed), fraud/site t6.js (eight ask patterns -> the signs they
  may give; the pop-up; the phone). The collector was imported in dry-run and refill checked with and without a
  sweep; no fixtures were at hand for a dry-run cycle.
  FIRST START (02:20 UTC Dec 9): the collector restarted cleanly on g67 and logged "Graded asks: the site's plan could
  not be read (404 ...); the sweep waits for it" - right: the plan is written by the site build that the same patch
  started; the collector tries again every few minutes and logs "the site's plan of ... read" and "sweep 1 started".
- **SUSPECT PRICES, STEP 4: THE GRADER'S OWN RECORD BESIDE A SCANNED SLAB, PSA'S OWN SALES LISTS, THE NIGHT'S ORDER
  (2026-12-09, g68).** The last of the four steps Brett ordered.
  (a) PSA'S OWN "SALES OF SIMILAR ITEMS" IS A SECOND SOURCE OF CERT NUMBERS FOR SALES. Every PSA cert page Brett's
  reader opened (card-data data/certs/results.csv, column recent_sales: "$4,750.00 10/16/26 eBay BestOffer PSA 10
  45950608 Lot # 117467032713" - price, day, where, grade, the CERT, eBay's item number) names the slab behind each
  recent sale of the card. cl_sales.load_psa_sales(certs_dir) -> ({eBay item: cert}, [[cert, day, price, lot, where]]):
  141,389 eBay items with a cert on the first build. Where a sale's photo was also read (step 2) the two agreed 6,834
  times of 6,834. load_photos(photos_dir, page_of, certs, item_certs) takes the photo's cert first, else PSA's - so
  "the same slab sold again" (the same cert from the same seller with new pictures) is known for many more sales
  with no picture read at all. The phone's index (app/certsales.bin) also takes PSA's sales as they are ([day, price,
  lot, None, -1]: no card or grade of ours tied to them; one a photo read already holds - same lot, or same day and
  price within 2% - is not added twice). It grew from ~750 KB to ~2.7 MB gzip (about 158,000 slabs); the phone
  fetches it with a conditional request, so only when a build changed it.
  (b) THE READ OF A SCANNED SLAB CARRIES THE GRADER'S PICTURES AND THE SLAB'S OWN SALES. scans.parse_read: rd["im"] =
  the page's first two https picture links (PSA: front and back on its image host; CGC likewise; 25,678 of the 56,639
  pages on file have them - PSA photographs newer certs only), rd["own"] = the rows of PSA's list whose cert is THIS
  cert ([day, price, where, eBay item or ""], 4 at most; 31,696 pages had one). compact() passes both on (largest
  read on file 657 bytes; the scan topic's messages are cut at 2,800). Nothing new is fetched from PSA or CGC: it is
  all on the page his reader read.
  (c) THE PHONE (page/app/app.js; sw.js ssc-v33): graderCard(sl) on a slab's sheet, above the price check - "<PSA /
  CGC>'s own record of this cert": the two pictures (tap = full size; loaded with no referrer), "Hold the slab beside
  PSA's picture. The same card, the same label, the card sitting the same way in its case, the same marks on it. A
  slab that does not look like its picture is not this cert.", then Card / Grade / Label / Population / PSA's
  estimate and a link to the cert page. No picture on the page: it says so and to check the label against the
  record. It shows as soon as the read arrives (also on a cert-link row not yet named). WHY: a re-cased or
  relabelled slab carries a real cert number - the number checks out everywhere, the card inside is not that cert's
  card. certSales(sl) adds the read's own sales to the index's ("This exact slab on eBay"; the row hint "this slab
  sold $X <day>").
  (d) THE NIGHT'S CARD LADDER ORDER (card-data 025a963, tools/clingest/make_refresh.py; its header has the
  numbers). The list was "most new sales x days first", which starves a slab that sells once in a while: on Dec 9 the
  cut of the night's 1,000 pages was at 30 sales x 15 days - one new sale would have waited over a year - and 3,978
  cards had a new sale of $200+ on a line (grader + grade) that sells at most 4 times a month, last read 34 days ago
  at the median. Those are the prices one sale moves most, and the signs can judge a new sale only once the page is
  read again. Two capped slices now go ahead of the catching-up cards: R_DEAR 3,200,000+ (such a card; highest sale
  price, counted to $5,000, x days first; DEAR_N 200 a night) and R_DEARROT 3,300,000+ (cards worth $1,000+ with no
  new sale, not read for 14 days, oldest read first; DEAR_ROT_N 50 a night - a sale Card Ladder takes back shows only
  at a re-read, and the ordinary rotation gets no page while cards with new sales fill the night). What does not fit
  keeps its ordinary place; recorded / Spotcheck slabs stay first of all. The busy cards' catching up takes about
  three nights longer. First used for the list made on Dec 9 from 13:00 UTC (the night of Dec 9/10).
  NOT BUILT, AND WHY: re-reading the FLAGGED lines first - a flagged slab is out of the recommendations already, new
  eBay sales bring its card onto the list by themselves, and the site's flags are not in card-data; a sign for "the
  cert was sold by another seller shortly before" - that is an ordinary resale (the study's `cr`, left unused).
  TESTS: fraud/site t7.js (the record card: pictures, the words, the label facts, an http or script link left out,
  the read's own sale added once, a link row, a read without pictures, no read), t5.js (the index with PSA's sales),
  t1-t6 again; scans.parse_read over all 56,639 real pages; t_rf/test_dear.py + test_behind.py (the two slices, the
  caps, nobody lost, the old order with the caps at 0).
- **"AT MOST PER CARD" TAKES ANY SHARE FROM 0.1% (2026-12-08, g69).** Brett set it to 1% on $20,000 and the plan still
  bought 42 slabs averaging $476: fcgInputs clamped the share to 5% at least (and the box said min 5), so 1% was read as
  5% = $1,000 a slab. Now 0.1%-100% (graded_fc.js fcgInputs, FCG_IN keeps a tenth; body.html fcg-share min 0.1 step any;
  the phone's "At most per slab" SET_LIM share [0.1, 100], its - / + in steps of 1 under 5%; sw.js ssc-v34). fcgAllocate
  counts the slabs that clear the bar but cost more than the share (FCG.dear) and the summary says so ("N slabs ... cost
  more than 1% of the capital ($200) and get no money"; with none bought: "Nothing to buy: every slab that clears your bar
  costs more than ..."). On the local test data: $20,000 at 1% -> 162 slabs, none over $200, 2,080 kept out by the share.
  NOT CHANGED: the raw cards' Forecasting box (raw_fc.js rfc-share) and the old raw page's (fc-share) still stop at 5%.
  Test: fraud/site t8.js.
- **GRADED NET AND ROI ARE THE MIDDLE OUTCOME, WITH A CONFIDENCE INTERVAL (2026-12-09, g70).** Brett sorted Forecasting by ROI
  and saw +38.3% on every top row, then +19.1%, +14.4%: "why are the roi so similar ... something must be wrong". Not a bug:
  the model gives one prediction per KIND of line (11 cells x the market's level x the hold), and at 14.1% under - equal to
  eBay's fee - ROI is exactly the kind's return, whatever the slab costs. But the figure was the kind's AVERAGE past return,
  which a few big jumps pull up (amber, 2 months, Classic / Mid Era thin lines: average +38.3%, middle +21.2%; the three
  +14.4% kinds were 14.39 / 14.42 / 14.44%). He chose "suggestion 1 but not 2" (the middle with a range; no tie-breaker
  nudge to make slabs of a kind differ) and "maybe we should do confidence interval". Now: graded_fc.js fcgMid(D, t) = the
  table's 50% point (fcgDraw(D, t, 0.5); the hold-0 table's mean 0), fcgMidCI(D, t) = the same point on t.lo / t.hi (the 5% /
  95% of each grid point over the 200 resamplings of the kind's months - the drawing the Chance's range comes from), held
  around the middle. fcgCalc: r.fcN / r.fcR at the middle, r.fcNl / fcNh / fcRl / fcRh the interval (drawn under the Net
  and ROI cells as .fcg-rng, fcgRngS / fcgCiTip). fcgBasket: mc.mean = the slabs' middle nets added up (any table with a q
  grid), mc.cl / mc.ch = the ends of their intervals added up (only when every table has lo / hi) - the "Predicted net profit"
  tile (was "Expected") on Forecasting, Recording and Purchases (graded_rec.js fcrStats) says so. The minimum ROI / net, the
  buy order (fcgMoney) and a recorded plan's holds follow the middle. History: the replay's pick (fhgPlan, fcgMid on the 5-95%
  grid), a card's months (fhLook: grid[10]) and a recorded slab at another hold use the middle; a plan recorded before Dec 9
  carries the average of its day (README fh says so). Phone (app.js midOf / midCI, calc x.net / netLo / netHi / roiLo / roiHi,
  basket; "Predicted net (middle)" + "confidence a to b" on the slab sheet; sw.js ssc-v35). On the local test data (amber, 2
  months): Classic thin +20.8% (interval +12.5% to +37.4%), Vintage thin +8.9% (+6.9 to +11.5), CGC 0%. Slabs of one kind
  still show one % - by design; the help (fcg_net / fcg_roi) says why and that the interval is how sure the middle is, not
  one slab's spread (the plan's Likely range is that). Tests: fraud/site t9.js; t_g60/t.js updated (t.v68.js = before).

- **THE PHONE VERSION OF THE GRADED DATA, AND THE TAB ROW ON A PHONE (2026-12-09, g71).** Brett: on his iPhone, in Chrome
  or Safari, the site opened and "after 20 secs" Safari said "A problem repeatedly occurred on .../#forecast/graded/
  forecasting"; and hidden tabs came back after a refresh. CAUSE: graded.bin (19.6 MB gzip) unpacks to ~135 MB of JSON and
  the live page held ~800 MB of JS heap with it (cards 84 MB of JSON - clx 21, a 14, pg 12, imgs 6 ...; 189,567 rows; built
  rows 97 cells each; 147,698 DOM nodes): iOS kills the tab, reloads it, kills it again. The tab choice itself was saved
  (localStorage tabs-hidden; his Mac's Chrome holds ["ec","er","al"]), but on the phone the page died, and the tab row ran
  off the screen (the page 825 px wide on a 390 px phone, the Tabs button at x 744). FIX: graded_site.write_phone (after
  graded.bin) writes graded_m.bin = only the rows with a Card Ladder standard (x[24] - what the graded Forecast pages list)
  and their cards without Review-only fields (pg, by, note; imgs as 1 = a picture exists; clx / clc / certs / a cut to those
  rows' grades), doc.slim = {rows, cards (the full counts), shm: {card id: trend shard} for cards left out}; and
  gdet/s<sh>.bin = {card id: {c: the full card, rows: every row of it}} (the trend files' shards). PAGE: app.js PHONE (an
  iPhone / iPod / Android user agent, or an iPad = Macintosh with touch points); PAGE = 100 on a phone (300 on a computer);
  graded.js grLoad reads graded_m.bin on a phone (a 404 falls back to graded.bin), GR.slim; grDetail(cid) puts a card in whole
  (the full card, its missing rows into GR.doc.rows / GR.rows, grRebuildCard) - grOpenReview shows "Loading this card's
  details…" first (a failure opens Review with what it has and a warning), and the iPhone app's #review route
  (grReviewOpen) does it before looking for the row; grShardOf (slim.shm) finds the trend file of a card left out; the note
  under the graded buttons says "Phone version: the N rows with a Card Ladder price, of M" with "Load everything"
  (localStorage gr-full = 1, then a reload; "go back to the phone version" undoes it) and the meta line says it too;
  GR_CL_IMG takes only strings. style.css @media (max-width:700px): the tab row on one line that slides sideways, Tabs /
  Phone app / README first, the Tabs list position:fixed under the row; showTab slides the open tab into view. MEASURED
  (Chromium as an iPhone 13; half the cards, SUB=2): JS heap 98 MB with the phone version against 245 MB with everything
  (graded_m.bin 3.7 of 9.8 MB gzip, 19,623 of 85,643 rows, 5,331 of 8,434 cards; 33 detail files 9.5 MB gzip in all); so on
  the live data about 7.5 MB gzip and ~40,000 rows. Not tried on a real iPhone (Safari publishes no limit). THE SANDBOX
  CAN NO LONGER BUILD ALL CARDS: mk.py data without SUB is killed at 7 GB (exit 137); use SUB=2 or 4 (mk.py OUT= writes to
  another folder). Tests: fraud/site t11.js (computer: the whole data; phone: phone version, 100 rows drawn, Review puts a
  card in whole, #review on a card left out, its trend, the note, hidden tabs after a reload, Load everything and back),
  m2.js (the memory), shot11.js (the tab row at phone size).
- **CHANCE OF PROFIT, THE SLAB'S OWN RANGE, BUY FIRST, HOW THE MODEL DID (2026-12-10, g72; graded side and the phone app - the raw
  tab untouched).** Brett, after several rounds of questions ("i never asked that you integrate a/2, so we will probably have to remove
  that"; "the range should reflect the predictive math model"; "rather having predicted value and predicted range column for price and
  roi, we could simply have them as one column"; "two numbers would be best"; "I type in 30 ... how successful the model was across
  those previous months"; "in the control panel ... sort on the basis of either what is most likely to make the most money, as well
  as ... the best chance"; "incorporate these changes into the iPhone app"). (1) "Chance" is "Chance of profit" everywhere on the
  graded pages and the phone (column "Chance of profit (this slab)", the bar "Buy only slabs with a chance of profit of at least"); it
  is unchanged in meaning (the share of the kind's past cases at break-even or better; its small range under it stays). (2) THE
  SLAB'S OWN RANGE replaces the confidence interval of the middle (g70): under each Net and ROI, the low end = the (1 - c) point of
  the kind's past returns, the top = the c point, c = Your plan's new "Range covers" (#fcg-rng: 60/70/75/80/85/90/95%, default 90 -
  5% steps because History's replay grids are 5% steps; graded_fc.js fcgRng / FCG_RNG_OPTS / fcgRngWord / fcgRngTip; fcgMidCI is
  gone). Above the top is a win, never a miss; "covers 90%" = 90% did at least the low end. The figure on top stays the middle
  (fcgMid). (3) THE PLAN'S TOTAL IS THE AVERAGE: fcgBasket's mean = the slabs' t.mean nets added up (the kind's mean return,
  clipped -80%..+170%), mc.cl / mc.ch are gone; fcgMonteCarlo's lo / hi are at 1 - I.rng / I.rng (I without rng, the raw tab: 10% /
  90%). The Likely range tile says "covers N%". (4) BUY FIRST (#fcg-order: Most money = fcgOrderMoney, the default; Best chance of
  profit = fcgOrder, the order before 2026-12-08): fcgOrderBy(I) in fcgRows, fcgAllocate, graded_rec.js (Recording / Purchases
  sort and money), History's replay (fhgPlan's sort by S.order), the phone (plan()). fcgOrderWord in the summary and History's
  note. Order and range are kept through a refresh (FCG_KEEP) and in the sync (FCG_SYNC_MAP / fcgPlanOut / the phone's PLAN_KEYS +
  planOut; collector GSET_KEYS now also keeps minRoi, minNet, rng, order - it had been dropping minRoi / minNet). (5) HISTORY: four
  cells (fhCells: Predicted Net and ROI each with its range under it - P.base = the money spent -, Actual Net with "above the top" /
  "in range" / "below", Actual ROI); the Range columns (data-k lo) are gone (FHT_NEW 'merged-2026-12-10' resets saved layouts);
  fhStats' fourth box = "Actual at or above the predicted low end"; fhLook / fhrDetail / fhsSet ranges at fhRngC(); fhgCell sets
  c.atAbove / c.above (c.inside gone). Record Purchases now sends rng (the collector keeps head.rng); a record without it shows
  "recorded before Dec 10: range 10-90%". (6) HOW THE MODEL DID (graded_fh.js FCK / fckStats / fcgCheckPaint; body.html
  details#fcg-check between #fcg-summary and #fcg-gmode on Forecasting, open by default on a computer, closed at first on a phone, fcg-check-open / fcg-check-n in
  localStorage): History's replay cells (FHG.cells - the same plans as Forecasting Replay at the pane's settings and hold, 1 month
  for No hold) over the last N decision months (3-60, default 30): plans at or above their low end (of the months with a result;
  above the top counted apart), slabs at or above their own low end, Chance of profit checked (share of bought slabs that made a
  profit vs the average stated chance), predicted -> actual average month; counts of red / no-buy / still-holding / no-price months
  and the * months; the month list opens to its slabs (fhgRow / fhgDetail). fcgSummary is wrapped to repaint it; fhgRun and fhgLoad
  call it at their end. (7) THE PHONE (page/app/app.js; sw.js ssc-v36): settings order / rng (Show: two segmented rows), rngOf /
  rngC, plan() order, basket() mean = the average and lo / hi at rng, the slab sheet's range ("covers N%"), the labels, Record
  purchases' rng, and its own "How the model did" card on the Buys tab (HMD / hmdLoad fetches ../graded_hist.bin with the app's
  key, hmdPlan / hmdBasket / hmdRun = graded_fh.js fhgPlan / fhgCell with Show's plan, every grade, the file's $50-$5,000, one copy;
  on the test data the phone and the website gave the same counts at the same plan). Tests: fraud/site t12.js (new), t9.js updated;
  t_g60/t.js, t3.js, t4.js updated (old copies *.v71.js).
  g73 (the same day, found on the live site at Brett's $2e20 capital): FCG.spent and fhgPlan's spent are the buys ADDED UP, not
  capital - money left - at a capital of 1e20 the subtraction lost the cents (spent $0, the replay box's predicted ROI +998%).
  Test fraud/site t13.js. The raw tab still subtracts (app.js FC.spent, raw_fc.js RFC.spent) - untouched.
- **THE EBAY SELLER CHECK AND "REAL OR FAKE?" (2026-12-10, g74; Brett asked how to protect against a fake slab carrying a real
  cert's barcode, then: "keep in mind we're not treating this as an average person, but rather a big-time seller ... These are
  people who most likely have eBay accounts and who have a lot of sales"; "add it to the website as well ... wherever you think is
  best. And then ... the phone app where I enter the username for their eBay account. And then it'll tell me whether or not
  they're trusted or not ... a description for why. I like the credit card idea. I like your other recommendations").
  seller_check.py (new, top level; its docstring and RULES hold the design): {type 'seller', t, u, n (nonce), p (the slab's price
  or 0), src ph | web, force} on the signed main channel -> enqueue (v["seller_q"], name cleaned, NAME_RE, deduped) -> tick() in
  collector.fast_tick (every 15 s; 2 a tick, 30 an hour, a name checked within 6 h answered from the record unless force) ->
  check(): eBay's OFFICIAL APIs only - GetUser + GetFeedback (FeedbackReceivedAsSeller, newest 200) through Brett's eBay sign-in
  (account.user_token, X-EBAY-API-IAF-TOKEN; skipped when account.linked() is false) and a Browse search of the seller's live
  Pokemon singles (category 183454, filter sellers:{name}, the app token); judge() against a BIG SELLER of graded slabs: red =
  missing / suspended / closed account, not in good standing, eBay's new-account flag, under 100 ratings, under 98%, under a year old, renamed in the last 90 days, no seller
  feedback in 12 months; amber = under 500 ratings (1,000 for a $2,000+ slab), under 99.5%, under 3 years, renamed within a year,
  fewer than 50 seller feedbacks in 12 months, 3+ negatives in 30 days or 2%+ negative, nothing Pokemon live or in recent sales,
  feedback private (score from the listings then); green notes for Top Rated, a Store, graded slabs among sales / listings ->
  v "green" Trusted seller / "amber" Be careful / "red" Not trusted, a [level, text] per fact. The answer goes out at once on
  <channel>-scr (scan_post("seller", r=...)) and stays in v["sellers"] (last 60) published in scan.bin (fast_tick's sig has
  seller_t), so both devices see every check. The public log says "Seller check: <verdict> (N reasons)" - NEVER the name. The
  figures are judgement, not measured; real eBay answers were not seen before the first use (no eBay call from the sandbox):
  GetUser may withhold the score (-99) - the listings' score stands in; an account eBay does not know comes back red.
  PHONE (app.js, sw.js ssc-v37): a table's "Vendor's eBay username" box (t.ebay) + Check (sellerBox / sellerAsk: p = the
  dearest slab on the table; waits up to 90 s polling readsPoll every 3 s; answers kept by name in localStorage ssc-sellers,
  sellerPut from scan.bin and the channel); the result card (sellerResultHtml: verdict, reasons with coloured dots, "Is it
  really their account?" - ask them to open the eBay app signed in and show this profile - the profile link
  ebay.com/usr/<name>, "This checks the seller, not the slab"); the tables list shows the tag. A slab's sheet opens with
  "Real or fake?" (realCard): the table's seller verdict (see why -> the table), a red flag when the vendor's price is 35%+
  under the standard (amber 25%+), the grader's own photo (the read's pictures below, else the cert link), a checklist kept on
  the slab (sl.chk: holo, the case, the label print, the photo, UV; "see" PSA only) and "Pay by credit card (not Zelle, cash
  app or a wire): a card payment can be disputed if the slab turns out fake". The sheet keeps its scroll when re-drawn.
  WEBSITE: "Check a seller" beside README on the graded Forecast pages (#fcg-seller, graded_fh.js sellerWebOpen in #bov: name,
  price, Check / Check again, the result, "Checked lately" from scan.bin; help g_seller). Tests: g72/ut/test_seller.py (judge's
  rules on made-up accounts, enqueue, the cache / force / hour cap, a result under 2.5 KB), fraud/site t14.js (both UIs with
  the answer played back signed on the scan topic).
  g75 (2026-12-11, Brett: "The small '80-85' under each Chance ... if you think it is best to remove it then please proceed"): the
  CHANCE'S OWN RANGE IS NO LONGER SHOWN - not under the Chance cell (Forecasting / Recording / Purchases; "the most shown"
  stays in the tooltip when a chance sits at the 85% cap), not in its tooltip ("with those months drawn again it ran from ..."),
  not beside each kind in The market now's table or the fcg_chance help's live line, not on the phone's Line card (", range
  70-78%"; sw.js ssc-v38). The help's step 6 (The range) went; step 5 points to How the model did (Chance of profit, checked),
  which is the check on the chances. Still computed and unused: r.fcPl / r.fcPh (fcgChance3), the phone's x.lo / x.hi. The Net and
  ROI ranges (Range covers) are untouched. THE CHANCE BAR, MEASURED the night before (replay, open months, holds 1-3; a group = one
  kind of line in one month, 5+ slabs): groups shown under 55% made money about half the time (under 40%: 22 of 58; 40-49%: 42 of
  72; 50-54%: 13 of 28), from 55% up eight or nine in ten (55-59%: 34 of 42; 60-69%: 133 of 151; 70-79%: 163 of 181; 80-85%: 178
  of 193); at $5,000 / $20,000 the plan is the same slabs at any bar from 40 to 60 (the money runs out on the top of the list
  first) and a bar of 75-80 only sits out months. Brett was told 55% (60% for 1-month holds) and asked whether the built-in
  default (FCG_IN_DEFAULT.minp 50, the phone's DEFAULTS.bar 50) should become 55 - NOT changed until he says. Test fraud/site
  t15.js.

- **THE CHANCE BAR AGAIN: 55, FOR SHOWS (2026-12-19; research only, nothing on the site changed).** Brett, after asking what the
  Chance and the "How the model did" box mean (answered with the site's model rerun on the day's card-data: a case = one slab
  line in one decision month, bought the month after, sold the hold later; busy Vintage PSA, amber, 2 months: 4,561 cases, 73%):
  whether to drop the bar and the "Chance the plan profits" box - at 0 his list had 4,178 slabs and +17% predicted, at 50 2,797
  and +21.6%, "there's a lot more options, and it doesn't really impact the predicted net ROI much", and a show only has some
  slabs - then: "please research and play around with, and tell me what is the best ... i will use it for every coming month,
  when i go to card shows". DONE ON EVERY PAST CASE (not the replay's 16 candidates a kind): card-data data/graded/research
  E152, notes/10_chance_bar_2026-12-19.md, scripts/chance_bar/ (capture_inputs.py saves what graded_site.build hands
  graded_forecast._prep - the full build runs out of memory here at the forecast step, so the model is run alone on the saved
  inputs; extract.py; lib.py = the page's chance on each month's known-then grid). RESULT: a cliff at 55. Slabs shown 50-55%
  made a profit 40% of the time at 2 months (-1.9% mean; 3 months 31.5%, -6.0%): they are CGC lines and busy newer PSA lines
  that fail a rule in the months their number drifted up (2025-10, 2026-03..07); slabs shown 55-60% 62% (+15.1%). In the 18
  amber months the weak kinds never showed over 54.7% (2 months) / 52.7% (3), the next kind up (thin newer lines that fail a
  rule) never under 55.0% / 57.1%. Amber months, 2 / 3-month hold, every qualifying slab: bar 0 +6.4% / +7.9% mean ROI, 50
  +13.8% / +13.2%, 55 +14.5% / +17.7%, 60 +14.7% / +17.4%, 70 +15.7% / +15.9% (90 / 48-57 / 46 / 38-41 / 27-31% of slabs
  qualify). A SHOW (40 slabs of our kind on the tables, 20 buys at most, best chance first, idle money earns nothing; amber
  months): 55 +11.0% / +14.0% on all the money with 14.5% / 11.7% of shows losing; 50 +11.1% / +13.2% (14.2% / 14.5%); 60 +9.9%
  / +12.8%; 70 +7.7% / +9.8%; 0 +10.0% / +13.1% (20.1% / 16.9%). With 120+ slabs on the tables every bar up to 65 buys the
  same 20 (best first): the bar only matters when the good slabs run out. Red months with the gate off: at 55 nothing qualified
  in 30 / 27 of 31. Green months: nearly every kind shows 59%+, the bar does nothing. One-month hold: nothing under ~70 worth
  buying. So 55 again (the same number as on Dec 10, from a second method). His other ideas of that evening, answered and NOT
  built: one constant instead of the box (fine - today only about ten different chances exist at a hold, so the bar is a
  choice of kinds); "Chance the plan profits" off Forecasting (fine there, keep it where the basket is real: the phone's
  buys, Recording, Purchases); Chance as a column (it is one already); and my suggestion - fix the chance and show a "pay up
  to" price per slab (the % under each kind needs for the target: for 60% at 2 months, newer PSA that passes 7%, Vintage
  10.5%, fails-busy and CGC 20%, a card under a year old 30%), to be mocked up on the design canvas first if he wants it.
  The default: answered the same day - 55 on both, next bullet.
- **g77: THE BAR STARTS AT 55; REVIEW AND TREND FOR EVERY SLAB, WEBSITE AND PHONE (2026-12-19).** Brett: "when i refresh the
  page, i want it defaulted to 55 as the built in starting on mobile app and website. moreover, in the phone app, and website,
  i want the review button and trend button for each slab available for me to click and review. idk why you removed them but
  please add them back." WHAT HAD GONE: (a) on Forecasting / Recording / Purchases the only Trend was "PSA Trend", one of the
  PriceCharting tab's columns borrowed under Columns... (off until ticked) - and the borrowing went by a fixed count of that
  tab's columns (FCG_PCN 53): when its header grew to 67 (the CL Cert columns, Nov 10-17) the count no longer fitted and
  graded_fc.js quietly added none of them (a console warning only); (b) History's slab lists lost their Review with the
  2026-11-23 redesign and never had a Trend; (c) the phone showed Review low on a slab's sheet, only for an identified slab,
  and had no Trend. WHAT IS BUILT. WEBSITE: FCG_IN_DEFAULT.minp 55 (the box, fcgInputs' fallback, the help's example and a
  line on why 55); a **Trend** column of its own right after Review on fcg / fcr / fcp (fcgCells().trend, button.tbtn.gtbtn
  with the row's key - the handlers were already there; makeTable `inserted` {v: 'trend', at: 4, n: 1} keeps saved orders,
  widths and eyes on their columns, and fcgAddPcHeads allows for a saved order that is one short until that has run); the
  borrowed PriceCharting columns are back, now BY THE HEADER AS IT IS (FCG_PCH: every #pcv-g header with a data-k but PC Card
  Name, the PC / CL sales, the eBay six and Flag - Review and PSA Trend have no data-k and the pages have their own; keys
  'pc:k<data-k>' in fcg-cols, so a later column in that header cannot shift them; fcgPcx gives dashes if a row's cells and
  the header ever disagree); History: fhRvTr(cid, gk) = Review + Trend for a slab, as a last column of every slab list
  (fhCardRow / fhCardTable: Forecasting Replay's month, Recorded Purchases, Pre-Sales Spotcheck, and the month lists of How
  the model did) and beside the Hold buttons in a card's pop-up; a slab that is no row of the graded view now shows a dash;
  #fhc-pop sits at z-index 46 so Review (#bov) and Trend (#gov) open over it, and Esc closes the top one only (FHC_OVER).
  THE PHONE (page/app g19, sw.js ssc-v40): DEFAULTS.bar 55 and, once per phone (ssc-bar55), the saved bar set to 55 (a Sync
  from website in force that day goes back to 55 at midnight too) - his to change after; rtBarHtml(): **Review | Trend** as
  the first thing on a slab's sheet (greyed, with the reason, while the slab's card is not known; the old lower Review
  button is gone, the "Wrong card? Find the right one" link and the Yes / No of a guessed card stay); rtMini() the same two
  under every slab of How the model did. Review inside the apps = the website's Review as before (in a browser: the app's own
  Review screen). TREND ON THE PHONE NEEDED NO APP UPDATE: both apps pass the grade through as it is when they open the
  website's Review (#review/<card>/<grader>/<grade>, or grReviewOpen(key)), so the page sends the grade + "_trend" and the
  website's grReviewOpen opens the slab's Trend instead (graded.js; a half grade without a row of its own: the grade it is
  priced as); closing a Trend opened by itself tells the iPhone app 'closed' like a Review; in a browser the Trend opens in a
  new tab. ONLY THE REVIEW OR THE TREND ON A PHONE'S SCREEN: opened this way (GR_SHEET) the page behind an open #bov / #gov
  is not drawn (html.ovsolo) and the box fills the screen - the page is several times a phone's width, and a phone browser
  that can zoom out (Chromium's phone emulation here; Chrome on Android) laid the overlay out over that whole width, the box
  off the screen; the two window scroll handlers stand still meanwhile. NOT TRIED ON A REAL PHONE (nothing here can be): the
  Trend inside the iPhone and Android sheets - checked in Chromium at phone size with the apps' message objects stubbed.
  Tests ($S/g77: web1.js the three tables, the saved-layout move, a PC column ticked; web2.js History, the pop-up, Esc, How
  the model did, the _trend address at phone size; ph1.js the phone app). Two old checks now differ on purpose (t12.js: the
  bar after a refresh is 55; a month's slab list has the "Review · Trend" column).
  DEPLOYED 2026-12-19 02:49 UTC as patch g77 (commit f580477; the eleven files' blobs equal the tested ones), site build #300
  (success, 11 min), live 03:00 UTC. Looked at on the live site in a tab of mine (read-only, closed after): the bar box 55,
  Trend beside Review on 21,121 rows, the 53 borrowed columns back (hidden until ticked), a Trend opened from a row and by
  grReviewOpen(key + '_trend'), a month of How the model did with Review / Trend on 21 of its 23 slabs (the other two are
  no rows of the graded view now: a dash). The phone app's file on the site says g19. Brett was told: the phone picks it
  up at its next start (an Android web view keeps the last copy and fetches the new one behind it: a second start).
- **g78: THE PHONE APP'S REVIEW AND TREND ARE THE WEBSITE'S OWN POP-UPS, INSIDE THE APP (2026-12-19).** Brett, after g77:
  "it doesn't work for the sample show on the mobile app ... I want the buttons, when I click them, to reveal a pop-up that
  is the same as the website ... the same exact functionality as the website", and for slabs he scanned: "it just took me
  right to the website" (he runs the Android app, build 18, on the Pixel 11 Pro). Before: the phone apps opened the WHOLE
  website in a sheet of their own (its password asked again in that web view, the site showing before any pop-up), a
  browser opened a new tab, and a sample slab had only the app's old Review screen and no Trend.
  THE SHELL, rv.html (build_catalog.py, written unencrypted to public/rv.html at the site's root, so graded_m.bin / gdet /
  gtrend resolve as on the site): the website's own page - style.css, body.html, every script, stitched as index.html is -
  with NO catalog and NO key in it (__DATA__ and '__HKEY__' become reads of window.__SHELL; SETS [] / SET_TOTALS {}; the
  build asserts the key is not in the file; a failure only prints a line and never stops the build). SHELL_BOOT, a small
  script ahead of the page's own, asks the page that framed it (same origin) for window.sscShell() = {key, cards} - the
  app's key and its cards' names - and makes the 16-column DATA rows the graded view reads (id, name, set, number, release
  = cards[id][10], which graded_site.app_doc now adds); opened by itself it shows two lines and nothing else. In the
  page: `const SHELL = !!window.__SHELL` -> class shell on <html> (style.css: only the .ov overlays are drawn, a pop-up
  fills the screen); loadLive() and its timers do not start; shellPictures() reads the live file ONCE for the
  PriceCharting pictures' table alone (a Review opened before it arrives is drawn again when it does: GR_RV_KEY); grLoad
  reads the phone file (graded_m.bin) and grReviewOpen the card's detail, as on a phone; alSend lets only a Review answer
  ('gmark') and a picture ask ('-pc') out - no plan, stars or flags from a frame. graded.js: GR_TELL('ready' | 'opened' |
  'closed') to the framing page's window.sscRvMsg (the iPhone app's old sheet still hears only 'closed'); 'opened' is
  told by the #bov / #gov watcher when the first pop-up comes up and by grReviewOpen itself when one was up already;
  grSheetClose() shuts both.
  THE PHONE APP (page/app g20, sw.js ssc-v41): RV + rvOpen / rvHide / rvMsg - a full-screen #rvov over the app with a
  loader ("Opening the Review of ...", after 20 s "it needs signal", a Close button) and an iframe on ../rv.html?b=<data's
  day>; when the frame says ready the app calls its grReviewOpen(card|grader|grade[_trend]); 'opened' hides the loader;
  the pop-up's own X ('closed'), the app's Close or the phone's Back (a history entry is pushed; popstate) take the overlay
  away, and an answer given in the pop-up (grMatchV) colours the app's Review button; the frame is kept for the next slab
  (41-56 ms the second time here) and dropped ten minutes after the last. Needs signal and the app unlocked. Every Review /
  Trend button uses it - the sheet's Review | Trend (data-a sitereview / sitetrend), How the model did (siteopen) - in the
  Android app, the iPhone app and a browser alike: nothing is handed to the native apps for this any more (their own
  Review sheets and the 'review' message stay in the builds, unused; NO APP UPDATE NEEDED). A SAMPLE SLAB opens its REAL
  card: demoTarget() = guessCards by the sample's number / name / set, the best by a row of its grade, the set's words, the
  shorter set name; no row of that grade -> the card's first grade (on the live data of 2026-12-19 all 34 sample cards are
  found, 32 with a row of their grade). The app's own Review screen (reviewHtml) is no longer reached from a button; the
  "Yes, this card / No - find it" of a guessed card and "Wrong card? Find the right one" show on every platform.
  NOT TRIED ON A REAL PHONE (nothing here can be): the frame inside the Android WebView and the iPhone's WKWebView (both
  allow frames of the site's own address; links in the pop-up are target=_blank and go to the phone's browser as before).
  Tests ($S/g78): ph2.js (the overlay, the frame in shell mode, Trend over Review, X / Back, Same card -> gmark and the
  green button, what the frame fetches and sends, a sample slab, a locked app), ph3.js (the picture from the live file's
  table, one fetch), ph1.js (the buttons everywhere; nothing posted to the apps), ph4.js (below), web1 / web2 / web5 and
  t11-t15 as after g77.
  DEPLOYED 2026-12-19 04:01 UTC as patch g78 (commit 18d30de; the nine files' blobs equal the tested ones), site build #301
  (success, 13 min), live 04:15 UTC: app/app.js says g20, rv.html is there (1,288 KB) and does not hold the page's key.
  LIVE CHECK, read-only, in a tab of mine on the unlocked site (the same address as the app, so it can stand in for it:
  window.sscShell handing out the page's key and app/data.bin's cards, a frame on rv.html): ready in 0.5 s, the Review of
  Lugia V #186 Silver Tempest PSA 10 - the sample slab of Brett's screenshot - up 9.5 s after that the first time (the
  graded phone file, the card's detail, the live file's pictures table), both pictures, the four columns, 13 rows, Trend /
  Same card / Not the same card; its Trend by grReviewOpen(key + '_trend') in 0.24 s; messages ready, opened, closed,
  opened. app/data.bin carries a release date for 21,420 of 23,486 cards. The frame was removed after.
- **NTFY.SH TAKES NO MESSAGES FROM OTHER WEBSITES' PAGES SINCE 2026-12-16 - NOTHING THE SITE OR THE PHONE APP SENDS REACHES
  THE COLLECTOR (found 2026-12-19).** Brett: "when I try to like check a eBay seller name ... it says the collector isn't
  working ... can you get the collector back on and working?" The collector was running all along (publishing every few
  minutes; one failed cycle, a git fetch, Dec 18 20:03 UTC). What does not work is the way IN: ntfy.sh announced
  (blog.ntfy.sh/2026/12/16/abuse-cross-site-publishing; issue binwiederhier/ntfy #2324) that it now refuses PUBLISHING
  from web pages on other websites - an abuse measure, for everybody, tokens included, "a first step" with more to come.
  Measured in Brett's Chrome on Dec 19: a POST / PUT / GET-publish to any topic from driftcodedev.github.io and from
  www.pricecharting.com -> 403 {"code":40399,"error":"blocked","origin":"ntlb"} with no CORS header (fetch throws "Failed
  to fetch"; a no-cors POST is sent and never arrives); the same requests from a page OF ntfy.sh -> 200; reading (GET
  .../json?poll=1) from any page -> 200. So it is NOT his address and mobile data does not help (a first note to him said
  his address was blocked - corrected the same hour). Publishing from a server, a script or curl still works: the
  collector's own posts (reads on -scr, picture answers on -pcr, pushes to his phone) and the card-data workflows' (the
  nightly lists on -s2, the acks) are fine, and every page can still READ them. DEAD SINCE DEC 16-17, on the website and in
  the phone app (home-screen, Android, iPhone - all are web pages): seller checks, scans -> scans.csv, Record scans /
  Record purchases, Sync from phone / website (gset), stars, plans, flags, Review answers, help edits, alert settings,
  read / picture asks, archive / name changes. The collector's channel had no message for 12 hours and its log no "Seller
  check:" line. THE NIGHTLY RUN: the Card Ladder tab is unaffected for its batches (card-inbox over GitHub) but its
  hand-off acks (-s1ack) are refused; the PriceCharting tab could deliver NOTHING (fixed the same night: the door) - its batches (ntfy attachments; that tab
  has no card-inbox key) and its hand-offs to the Card Ladder tab (-s1) are refused (Dec 19: 5 batches waiting with no
  route, handed_not_taken 80), so new cards get no cert lookups and the PriceCharting scans are lost unless the tab stays
  open until a route exists. page/app g20 at least says so: sendWhy() (after a failed send: is ntfy.sh reachable?) ->
  "the message service is refusing what the app sends (it is not your signal)" instead of "no signal?" (ph4.js).
  THE WAYS BACK IN (Brett was asked on Dec 19 and chose the first: BUILT THE SAME NIGHT, see THE COLLECTOR'S DOOR below): (1) the collector's own door - a small HTTPS endpoint
  on the droplet (Caddy for the certificate in front of a local listener in collector.py; the same signed {m, s} body, so
  no key or token on any device; answers keep coming over ntfy, which pages can still read) - needs root work on the
  droplet through the DigitalOcean console and ports 80 / 443 open, no extra cost; this is what ntfy's own post recommends
  ("have your web page call your own server"); (2) GitHub as the mailbox - pages PUT each signed message into card-inbox
  as the Card Ladder tab does its batches, the collector fetches it every 15 s with a read key - needs the card-inbox key
  pasted once into every device (or one Actions secret in this repo so the build can hand it out encrypted) and a deploy
  key for the droplet; (3) native code in the two phone apps posting for the page (works for ntfy today, needs new app
  builds, leaves the website and the run tabs out, and ntfy says more limits are coming).
- **THE COLLECTOR'S DOOR (2026-12-19; Brett: "I'm okay with recommendation 1").** What a page sends no longer goes to
  ntfy.sh but to a small mailbox on the droplet, and the pages read the answers there too.
  door.py (repo root; stdlib only, no secrets, checks no signature - the collector verifies as before, the run tabs'
  messages are encrypted by the tabs): the part of ntfy's interface the pages used - POST | PUT /<topic> (text up to
  4,096 bytes; a Filename header or a longer body = a file, up to 6 MB), GET /<topic>[,<topic>...]/json?poll=1&since=<12h |
  unix time | message id | all> (one JSON object a line, ntfy's shape, a file's address in "attachment.url"), GET
  /file/<id>, GET /v1/health; CORS open. A topic is 16-90 letters / digits / - / _ and its name is its only key. Kept
  in /opt/pokemon-collector/data/door (msgs.jsonl + files/) across restarts: a message 12 h, one with a file 48 h (ntfy:
  3 h - the "ingest within 3 hours" worry is gone); at most 3,000 messages a topic, 30,000 and 600 MB in all, the oldest
  go first; a ration per address (240 publishes at once then 2 a second, reads 600 / 10 a second, 150 MB an hour; 429
  with the CORS header) - the collector's own calls on 127.0.0.1 have none. No request line, topic or message ever in
  its journal; one line of counts an hour. It stops itself when door.py changes on disk (the collector's pull brings
  the new file; systemd starts it again within seconds; nothing is lost).
  ON THE DROPLET (door_setup.sh, run once as root in the DigitalOcean web console on 2026-12-19 04:46 UTC - `bash
  /opt/pokemon-collector/repo/door_setup.sh`, safe to run again, its output in /root/door_setup.log): service
  pokemon-door (user collector, /usr/bin/python3 door.py on 127.0.0.1:8787, Restart=always, MemoryMax 300M) and CADDY
  2.6.2 from apt in front of it (/etc/caddy/Caddyfile: the two names, request bodies up to 8 MB, reverse_proxy
  127.0.0.1:8787; it gets and renews the certificates by itself; ports 80 and 443 now listen). THE DOOR'S TWO NAMES - two
  free address services for the droplet's one address, either may be down, the pages try them in turn and keep the one
  that answered: https://165-22-191-104.sslip.io and https://165.22.191.104.nip.io (both certificates were issued within
  a minute). ufw was and is off; there is no DigitalOcean cloud firewall in the way. After setup: 800 MB available, the
  door 21 MB, Caddy 38 MB. If the droplet's address ever changes, the names change with it (door_setup.sh refuses to
  run on another address): the pages, hit.html, card-data's common.js, cl_ingest.py and make_refresh.py all carry them.
  THE COLLECTOR (collector.py): DOOR_URL (http://127.0.0.1:8787); read_requests reads ntfy as before AND the door's
  copy of the main topic (each with its own place: req_since / door_since; one replay guard for both; ntfy out of
  reach no longer stops the function); the picture worker reads the door's -pc topic every DOOR_POLL_S = 4 s (ntfy's
  every 20 s as before); every answer (scan_post -> -scr, site_reply and the picture answer -> -pcr) goes to the door
  and to ntfy. Hourly log line "Door: N messages from the website and the phone app this hour"; "Door: no answer on
  ..." once an hour while it is down (systemctl status pokemon-door). The pushes to Brett's phone (alerts) stay on ntfy.
  THE PAGES (g79): page/app.js DOORS + doorFetch(path, opt) (the two names in turn, 12 s each, a 5xx or a network error
  moves on, the one that answered goes first next time); alSend, the Review's two waits (-pcr) and graded_fh.js's
  scanPoll (-scr + the main topic) use it. page/app (g21, sw.js ssc-v42): the same doorFetch; alSend and readsPoll use
  it; sendWhy(e) after a failed send - "your collector's door refused it (too many messages at once)" on a 429, "you
  have signal, but your collector did not answer (its machine may be restarting)" when the site itself answers, else
  "no signal". page/hit.html: the check screen's answers go to the door (first name, then the second). Nothing in a
  page talks to ntfy.sh any more.
  CHECKED: ut-style tests in $S/g79 - t_door.py (the door over real HTTP: the since forms, several topics, files,
  CORS, what is refused, the ration, the limits, expiry, a restart, the self-update), t_coll.py (collector.py against a
  real door and a second door standing in for ntfy), e2e.js (the built website and phone app -> a real door.py -> the
  collector's own read_requests / scan_post and back: a plan, a seller check answered within seconds, Sync both ways,
  the first name down, the door down), ph4.js (the three failure lines), and the g78 tests with their stubs moved to the
  door's names. LIVE from Brett's Chrome on the site's own address (04:48 UTC): both names - health 200, a POST 200 in
  46-69 ms, the poll, a 200 KB file up and back, a short topic 400.
  THE NIGHTLY RUN TABS (card-data 89887f9, the same night): tools/clingest/browser/common.js - CLX.DOORS / CLX.df (the
  door's two names in turn) and CLX.lines (reads a path from the door AND from ntfy.sh, each as far as it answers); what
  a tab SENDS goes to the door (a batch without a card-inbox key as a file: via 'door', kept 48 h, so CLX.room and
  ntfy's 20 MB / 3 hours are gone; the hand-offs on -s1 and their acks on -s1ack; pc_tab.js's S1.hand), what it READS
  (-ack, -s1, -s1ack, the nightly list on -s2) it reads from both. cl_ingest.py reads the channel on ntfy and at the
  door (since=all there) and acknowledges on both; make_refresh.py posts the PriceCharting list to both. The Card Ladder
  tab's batches still go to card-inbox first (it has the key). Test: $S/g79/t_tabs.js (common.js in Chromium against a
  real door.py, ntfy.sh refusing publishes as it does now, cl_ingest's own functions reading and acknowledging).
  HOW THE NEW SCRIPTS GOT INTO THE TWO RUNNING TABS WITHOUT A RESTART OR THE KEY: (1) a file into a tab, byte for byte:
  a temporary <input type=file id=__clrup> made in the page, the Chrome extension's file_upload on it (files under
  /home/claude), the page reads the file, checks its git-blob sha against the committed blob (common eeb7753c, pc_tab
  5a905d6c; cl_tab unchanged 672a15b8) and only then stores it as clr-src-common / clr-src-pc (the old kept as -prev:
  1dba5371 / 3c0fc309), the input removed; (2) a HOT PATCH: (0, eval) of the new common.js and pc_tab.js in the running
  tab - both files only (re)define functions on the existing RUNX / CLX / S1 objects (topic, key, queue place, lock,
  pending batches all stay), and the running loop calls them by name, so it went on with the new transport at once.
  (Not for a change to the loop's own body: that still needs the restart.) RESULT (04:51-04:56 UTC): the PriceCharting
  tab's 7 waiting batches went to the door, its three unacknowledged hand-offs (80 cards) were posted again there,
  ingest #229 (started by hand) took the batches off the door - 1,147 PriceCharting timing rows for the night in
  card-data - and its acknowledgement at the door cleared them in the tab (pending 0). The Card Ladder tab was patched
  while paused at its 900 pages; it takes the hand-offs when it runs again.
  DEPLOYED 2026-12-19: the collector's side as a1d5e10 (pushed 04:39 UTC; the droplet pulled it at 04:42 and the
  collector restarted 04:43 - its log: "Door: no answer" 04:43:49, "Door: answering again" 04:46:09 once the setup had
  run, "Door: 0 messages ... this hour" 04:52); the pages as patch g79 (commit d530574, the six files' blobs equal the
  tested ones), site build #302, live 05:02 UTC (app/app.js g21, sw.js ssc-v42, hit.html with the door's names).
  LIVE, END TO END (05:03 UTC, the unlocked site in Brett's Chrome, nothing made up): opened on the graded Forecast the
  page sent its once-a-day plan by itself (its last successful send, 'fcg-gset-day', had stood at 2026-12-11 - Chrome
  was shut Dec 11-18); the message was at the door 4 s later and in the collector's scan.bin (sync.web) within 52 s. The
  phone's plan on file there was 72 hours old - its last send before ntfy shut the way. NOT TRIED: the phone app g21 on
  the Pixel (nothing here can; it picks the update up at its second start).
  SEEN ON THE DROPLET, NOT TOUCHED (told Brett): Ubuntu says "System restart required" (running kernel 6.8.0-147, 155
  installed) and 39 updates can be applied. The droplet costs $12.00 a month (2 GB; Brett had $6 in mind - it was
  resized on 2026-10-23); the door adds nothing. DigitalOcean's web console needs Brett signed in to DigitalOcean in the
  Chrome window with the run tabs (he signed in on 2026-12-19; the address .../droplets/605047934/terminal/ui/ then
  opens a root shell directly).

- **WILL IT SELL? (2026-12-19, g80; the phone app g22).** Brett: "one of the things that concerns me is buying $20,000 worth
  of cards, putting them on eBay, and then not getting any sales on eBay ... Maybe we can have the collector prioritize all
  of the cards that are in the forecasting list for a given month ... see how many of them sold at or above my selling
  price, as well as how many did not ... Some of the cards in the list have only like 5 sales in the past month. Now that may
  just be because they're rare cards, or alternatively, maybe nobody wants them". The research first (card-data
  data/graded/research notes/11_will_it_sell_2026-12-19.md, E153 / E154, results/T01, scripts/sell_through/st_buyers.py):
  on 220,212 line-months 2022-2026 ($100-5,000), a buyer at the going price or more within 30 / 60 / 90 days: 1-2 sales in
  the month 51 / 70 / 80%, 3-4 64 / 81 / 88%, 5-9 83 / 93 / 96%, 10-19 95 / 98 / 98%; with 5-9 in the month, by the
  year's sales: under 24 66 / 82 / 87%, 24-47 80 / 92 / 96%, 48-95 90 / 97 / 98% (the same in 2022 alone); with 48+ a year,
  last month's count hardly mattered (1-5 sales: 84-88% in 30 days). The eBay sweep of that day: 87% of 5-9-sales lines had
  no copy listed at or under the going price. Brett's list that day (19 slabs, $19,966): all 5-9 sales last month, ten
  exactly 5 - the odds favour thin older lines, so the list filled from the thinnest the filter allowed. Brett then asked
  for items 1-3 ("have it accomdate the website and mobile app"), the default min sales a year 48 ("and for the min sales
  for last month.... please choose whatever default you htink is best": 3 - the sales the standard price rests on; 5
  before), and the answer as a README page ("dont put the readme notes on the mobile app").
  WHAT WAS BUILT: (1) MIN CARD LADDER SALES IN THE LAST 12 MONTHS (Your plan #fcg-minsales12, FCG_IN minsales12 48, not
  kept through a refresh like the other boxes; fcgSales12Ok on r[81] inside fcgRowMinOk; the replay checks each candidate's
  12 months to its month, cands[11]; the phone: Show "Min sales a year (Card Ladder)", S.settings.minSales12 48, plan()
  few12 dims the slab with the reason, hmdPlan the same; Sync both ways (FCG_SYNC_MAP / PLAN_KEYS minSales12, collector
  GSET_KEYS); the phone's Record scans part 0 minsales12). Last month's default 3 everywhere; a phone still at 5 goes to 3
  once (ssc-ms1219). (2) TWO COLUMNS after Sold on graded Forecasting / Recording / Purchases (inserted {v: 'sell'}: fcg
  at 10, fcr / fcp at 12; fcgAddPcHeads now subtracts every pending `inserted` entry, not only Trend's): BUYER WITHIN HOLD
  (r.fcST, %) = graded_forecast.sell_table -> doc.fc.st {lm [0,1,3,5,10,20], yr [0,12,24,48,96], min_n 200, cells
  "level|i|k": [[cases, share x1000] for holds 1-6]}: every line-month 2022 on whose months after are complete on the page,
  going price = Pn, $50+, a buyer = any month j+1..j+h whose dearest sale (new _prep matrix MX) reaches it, one line per
  page and grade (uniq), by the market level as it read then ("all" = every month); the page takes the level's cell with
  200+ cases else "all" (30+); No hold reads 1 month (fcgStCell / fcgSell / fcgStCellHtml; dimmer under 80%: .fcg-stlow).
  EBAY COPIES AT OR UNDER (r.fcAK) = graded_site.ask_counts -> x[28] = [at or under the standard, counted up to 1.3x, the
  cheapest, kept, sweep t1, 1 = every kept copy at or under (shown "N+")]; [0, 0, None, 0, t, 0] = walked, none; None = a
  line the sweep does not walk (under $100, or not in the plan) -> "-". The asks plan is now built BEFORE graded.bin is
  written (asks_plan returns the plan; with no key it writes nothing). graded.js r.ak = x[28]; graded_rec.js copies it.
  The phone: data.bin row [12] = x[28][:3], fc.st; the slab sheet's Prices card: "Buyer within N mo" and "eBay copies at
  or under" (sellKv / stOf). Help: fcg_minsales12, fcg_st, fcg_ak (and fcg_minsales's why-3). (3) THE MONTH'S LIST,
  FOLLOWED: graded Forecasting sends its list once a day per hold (fcg-gwatch-day = day|hold): the rows of FCG.rows (buy
  order) that clear the bar and fcgRowMinOk, grPass (Grading ticks, filter buttons), no suspect price, not beyond the
  history, one per Card Ladder line (fcgLineKey), up to 400, in parts of 40 ({type: 'gwatch', t, m: local YYYY-MM, h, id,
  k, n, s: [[card id, grade index, grade key, going price, chance x1000, CL sales last month, in 12 months, buyer within
  hold x1000, Best to Buy place]]}; under 2.2 KB a message). Collector gwatch_record: v["gwatch"][month] = {t0, t, h, lines:
  {"cid|gi": [price, chance, lm, yr, first t, last t, st, place, grade key]}} - a line keeps its FIRST day's figures, union
  over the month, 600 a month, 24 months; published as live/gwatch.bin by fast_tick (gwatch_t / gwatch_pub_t).
  gwatch_lines(v) = the lines of the last 3 months' lists + slabs recorded as bought in 180 days -> gasks.WATCH each cycle:
  a watched line keeps KEEP_W 40 asks (not 8) and every copy within 0.4-1.3x is FOLLOWED in the gasks store's "wt"
  {"cid|gi": {item: [first seen, last seen, first total, last total, best offer, listed day, gone]}} (seconds; WT_MAX 150
  a line); at a sweep's end (_gone) a copy of a planned line not seen in that sweep is gone; seen again = up again; gone
  copies kept WT_KEEP_D 150 days; live_doc publishes wt / watch / keep_w; the sweep's log line adds "the Forecasting list:
  N lines watched, M copies followed, K found gone". No extra eBay calls. data_archive.watch adds the list's cards to
  cardladder/watch.csv (kind "list", 3 months); card-data make_refresh.watched() -> {pc: kind}: recorded first, then
  "forecast list", same rule (sold since or 7 days). THE SCORE: graded_site.sell_check(gwatch.bin, asks wt, the watched
  lines' Card Ladder sales + their eBay items from the photo store) -> graded.bin doc.sell {v, t, wins [30,60,90,180],
  read_after 3, months newest first [{m, h, t0, t, sum {lines, dec[], yes[], st, cp, le, le_s, le_e, le_w, le_u, wait,
  nwait}, lines [{c, g, s, p, lm, yr, st, r, d0, t1, rd, n, b[] (1 / 0 / null), fb [day, price], cp [[item, first
  total, last total, bo, listed, first seen, last seen, status s / e / w / u, ...]]}]}]}: a buyer = a Card Ladder sale at
  the list price or more within the window after the line's first day (null while the page has not been read that long
  after); a copy gone is "sold" when its eBay item number is among the line's Card Ladder sales, "ended" when the page was
  read 3+ days after it went and it is not, "w" (to judge) otherwise. HISTORY › SELL CHECK (4th window, data-w "sl",
  #fhg-sl, count #nfhl = the newest list's lines): four boxes and a table of months (Lines, Expected = the list's average
  Buyer within hold, the four windows "x of y known", eBay copies at or under: followed / sold (middle days) / ended / still
  up); a month opens to its lines (price and day, sales, chance, expected, the windows ✓ ✗ …, first buyer, sold / ended /
  up, Review · Trend; a <details> lists each copy with its eBay link). Help fhl_sell. THE REPLAY: graded_hist.bin
  candidates gained [11] the 12 months' sales and [12] the months after the buy month to the first Card Ladder sale at or
  above the price bought at (1..6; else minus the months known - _first_buyer); fhgCell c.sold (fhSold), each month's
  line "N of M found a buyer at or above their price within h mo", a fifth box over the months, each slab's line in the
  opened month (fhSoldOne). On the local test data: 253 of 253 of the replay's 3-month picks found one - the deepest
  candidates are busy lines. (4) THE README'S SECOND PAGE: #gdov has page buttons (#gdpages, GD_PAGES main r:fcg / sell
  r:fcgsell, own draft keys, fcg-readme-page); "Will it sell?" = README_FCG_SELL (the answer of that day with its tables
  and what was built); collector HELP_KEY allows r:fcgsell. Not on the phone app.
  TESTED (scratchpad fraud/site; a SUB=5 build of the 2026-12-08 card-data copy with fixtures: sellt/gwatch_t.bin = two
  month lists, 40 lines; sellt/gasks_t.bin = asks + followed copies, two of each line real Card Ladder sale items): g80_t1.js
  (defaults, the columns on three pages, an old saved order keeps its swap and gets the new columns after Sold, the filter,
  Buyer within hold = its cell, eBay copies cell, the list sent in parts under 4 KB and once a day, the replay's box and
  lines, Sell check's months / lines / copies / boxes, README pages and drafts, the new ? popups, no page errors);
  g80_ph.js (phone: 5 -> 3 once, the 48 box, the sheet's two lines, a slab under 48 a year out of the buys with the reason,
  gset carries minSales12); sellt/t_watch.py (gwatch through the door, refusing a bad month, GSET_KEYS, gwatch_lines,
  KEEP_W, following, gone at the sweep's end, a line out of the plan not marked gone, back again, live_doc, gwatch.bin
  published once, HELP_KEY, the log names counts only); the earlier suites (g79 t11-t15, ph1/ph2/ph4, web2, t_coll.py)
  pass but for web1's and t12's hard-coded column layouts and the known by-design t12 two.
  DEPLOYED 2026-12-19: the Python side 2e553c7 (the collector restarted on it 06:23 UTC), page patch g80 (ba501b4, site
  build #303), card-data make_refresh 6410e24; then g81 (1eb3db6): Sell check's month rows may wrap and an opened month
  scrolls inside the table (#fhl-body .fhx-in contain:inline-size) - before, the window was 1,043 px wide beside Your
  plan's 928 px box and opening a month made it 1,340. LIVE CHECK 06:45 UTC (Brett's Chrome, the site already unlocked):
  boxes 3 / 48, the two columns after Sold on 4,118 slabs on view (Buyer within hold on all, median 97.8%; eBay copies on
  2,622, at least one at or under the price on 591), the list sent once for 2026-12-19 at a 2-month hold and gwatch.bin
  on the live branch 6.5 KB a minute later; History > Sell check says "No Forecasting list yet" until a build scores it
  (the daily 10:00 UTC one); README's two pages. TESTING NOTE: setting location.hash from a script does not change NAV
  (the page has no hashchange handler) - click #fc-modes [data-m="hi"] instead, or the History card stays hidden and
  looks empty.
  The collector logged "Forecasting list 2026-12: 40 line(s) added ... 400 on it" at 06:39 UTC; site build #304 (06:35-07:05,
  25 min: TCGplayer's 400 reads took 10m 47s, the graded view 9m 10s) scored it: Sell check 2026-12, hold 2, 400 lines,
  Expected 98% within 2 months, nothing known yet (first day). g82: History's window stayed on "Loading the graded data"
  when the page was opened straight on History with Sell check remembered (fhg-win) and another page had started grLoad -
  fhgRender only waited for a load it started itself (`!GR.loading`); now it waits on grLoad's promise either way
  (FHG.grWait). Test g81_t2.js (graded.bin delayed 6 s, fhg-win "sl" stored): failed before, passes after.
- **THE TCGPLAYER STORE CHECK (2026-12-19, g83; the phone app g23, sw.js ssc-v44).** Brett: "I really like ... on the mobile app
  where you can check the eBay username. However, in some cases, vendors may be using TCG Player instead of eBay ... set up
  something in the same exact way as we did for eBay username"; then "Don't build yet. First, give me a simulation demo ... in
  the chat that I can interact with and click" (an inline widget: a table's store box -> open the store -> type what the page
  shows -> verdict; the fake store was "Hunter's Cards"); then "i like it! please integrate".
  WHY IT IS NOT THE EBAY WAY: TCGplayer's developer page says no new API access is granted (and a Sept 2026 post tightens the
  access existing users have); its Terms of Service (last updated 2023-09-27) say not to crawl, scrape or spider its websites
  without express permission. So NOTHING ASKS TCGPLAYER ANYTHING: Brett opens the store's page himself and types in what it
  shows; the phone app / the website judge it on the spot. (The same clause arguably covers the site build's TCGplayer Artist
  read, tcg_details.py - 400 product reads a build, the slowest step, 10m 47s of 25 in build #304. Brett was told and offered
  to have it switched off; no answer yet - leave it as it is until he says.)
  WHAT A STORE PAGE SHOWS (one look in Brett's Chrome, 2026-12-19, www.tcgplayer.com/sellers/<Store-Name>/<8-character key>;
  the old shop.tcgplayer.com/sellerfeedback/<key> redirects there; there is no page by name alone): the name with badge icons
  (TCGplayer Direct, Certified Hobby Shop, Gold Star Seller, Wizards Play Network), the city, and one line - "100% positive
  rating | 50000+ sales | 10 years on TCGplayer"; a Feedback tab with the last 12 months' star counts. Gold Star = 99.5%+
  positive and 100+ orders in the last 90 days, checked daily; Certified Hobby Shop = a licensed reseller with a physical
  store, verified by TCGplayer; "Newly Launched" / "No recent ratings" stand where the rating would be; an order nobody rates
  counts as 5 stars after five days (TCGplayer's help pages). Graded cards are sold there only through Listings with Photos.
  THE CORE (one block of text, the same in page/app/app.js and page/graded_fh.js between "TCG CORE >>>" and "<<< TCG CORE";
  tcg/t_core.js runs it and the page test compares the two copies - change both together): TCG_RULE {pctOk 99.5, pctRed 98,
  salesOk 1000, salesRed 100, yrsOk 3, yrsRed 1}; tcgKey (a store's key: its name, spaces squeezed, lower case); tcgName(raw)
  -> {s, u} (the box holds a name, or the store's link: the name is read off the link); tcgLink(raw) = the store's link, else
  a web search for 'tcgplayer.com sellers "<name>"'; tcgFacts(typed) -> {pct, sales, sp (the page said "N+"), yrs, gold,
  hobby, label none | new | stale} or {err}; tcgJudge(facts) -> {v green | amber | red, why [[level, text]]}: red = Newly
  Launched, No recent ratings, under 98%, under 100 sales, under a year; amber = 98-99.4%, 100-999 sales, 1-2 years or years
  not typed, neither badge, a Gold Star tick with under 99.5% ("check what you typed"); else green. The figures are judgement
  (the demo's, which he liked, plus years on TCGplayer - a fact the real page shows and the demo lacked); Direct and WPN do
  not count. Verdict words and colours are the eBay check's (SELLER_WORD / SELW_WORD).
  PHONE: a table's second card "Vendor's TCGplayer store" under the eBay one (tcgBox: T.tcg = the box, T.tcgf = the form's
  typed values, UI.tcgForm / UI.tcgErr; actions tcgopen (data-again fills the boxes from the record), tcgtog, tcglabel,
  tcgcancel, tcgcheck; inputs data-in tableTcg and tcgf:pct|sales|yrs). The verdict shows at once and WITHOUT SIGNAL; the
  record {s, t, pct, sales, sp, yrs, gold, hobby, label, src, u?} is kept by store name (localStorage ssc-tcg, 80 newest) and
  queued (ssc-tcg-unsent) for tcgFlush: {type 'tcgseller', t: nextT(), at: the record's t, ...facts, src 'ph'} over the
  door, retried in 30 s, on 'online', at start and after an unlock; the result says "it reaches the website when there is
  signal" while it waits. The tables list carries "TCGplayer <store> <verdict>"; a slab's Real or fake? names the TCGplayer
  verdict beside (or instead of) eBay's.
  WEBSITE: Check a seller (#fcg-seller) has an eBay | TCGplayer switch (#selw-kind, sellerWebKind, remembered as selw-kind);
  the TCGplayer side (#selw-tcg: #selt-s name or link, #selt-open, #selt-pct / -sales / -yrs, #selt-label, #selt-gold /
  -hobby, #selt-go, #selt-out) judges at once (tcgWebCheck) and sends the same message with src 'web' ("Shown here only" when
  the collector cannot be reached); "Checked lately" lists both kinds, newest first, each marked eBay / TCGplayer (a TCGplayer
  row fills the boxes again). Help g_seller has "A vendor on TCGplayer instead".
  COLLECTOR: seller_check.tcg_record(v, msg) cleans the facts and keeps the newest of each store (by lower-case name; an older
  check than the one on file is dropped) in v["tcg_sellers"] (TCG_KEEP 60; TCG_URL_RE lets only TCGplayer's own store
  addresses through), v["tcg_t"]; read_requests posts it at once on the scan topic ({type 'tcg', r}) and logs "TCGplayer
  store check filed (from the phone | website)" - NEVER the store's name (the log is public); scan.bin carries "tcg" (fast_tick's
  sig has tcg_t). The collector does not judge: each device judges from the facts, so a change of the rules re-judges every
  check on file alike.
  TESTS (scratchpad): tcg/t_core.js (the core on either file: the real page's line, the cut-offs, bad input, links),
  tcg/t_tcg.py (through a local door: cleaning, one record a store, older dropped, the scan topic, scan.bin, the log without
  the name), fraud/site/g83_t1.js (website: the switch, the link, nothing typed, the verdict and the message, the list, a
  phone check arriving signed and a forged one refused, a row filling the boxes, a store link, Newly Launched, the collector
  unreachable, the eBay side as before, the help; phone: the box, the form, what is missing, the verdict with no signal, sent
  once when signal is back, the list tag, Real or fake?, Again, a website check arriving); the eBay suites as before (g79_t14,
  g72/ut/test_seller.py, g79/t_coll.py, sellt/t_watch.py) and the phone / website suites pass.
  DEPLOYED 2026-12-19: the collector's part 03cf801 (restarted on it 08:07 UTC), page patch g83 (8718c4e, blobs equal the
  tested; site build #306, 13m 25s). Live check 08:30 UTC, read-only (no check was sent to the real collector - never make a
  real one as a test): Check a seller has the switch and the TCGplayer boxes, the page's tcgJudge gives green with five
  reasons for the real page's line, app/app.js says g23 and sw.js ssc-v44. Nothing of it has been used on a real phone or
  against a real vendor yet: the first check Brett makes is the test (collector.log then says "TCGplayer store check filed").
  g84 (the same morning; phone app g24, ssc-v45), Brett: "When I type in the name, can't you just have it? So I ask for their
  store name ... I type it in, and then I hit like submit, and it opens up the link. If yes, then please integrate." YES, THROUGH
  A FIRST-RESULT SEARCH: TCGplayer has no address by name (www.tcgplayer.com/sellers/<Name> without the key is an empty
  page) and nothing of ours may ask TCGplayer for the key, but DuckDuckGo's leading backslash jumps straight to the first
  result - tcgLink(name) = https://duckduckgo.com/?q=\site:tcgplayer.com/sellers "<name>" (URL-encoded; a pasted store
  link still opens directly). Tried by hand in Brett's Chrome: "Paradigm Games" and "game on circleville" (lower case) each
  landed on the store's own page (the second reads "99.9% positive rating | 10000+ sales | 5 years on TCGplayer"); a made-up
  name stays on DuckDuckGo's "No results found" page with its "retry without quotes" link. tcgSearch(name) = the plain
  Google search, offered beside it. PHONE: Check (and Again) is now a LINK (a#tcg-go, target _blank - the route the eBay
  profile links take, so the installed iPhone / Android shells hand it to the phone's browser) that also carries
  data-a="tcgopen": one tap opens the store AND the boxes; its address follows the name as it is typed; Enter in the name box
  taps it; with no name it has no address and only says to type one. The form's step 1 reads "Their store just opened ... check
  that the name at the top is theirs" with "Open it again" / "search the web for it". WEBSITE: "Open the store" (a#selt-open,
  a button now) and "or search the web" (a#selt-search) beside the name box; Enter in the name box opens the store, Enter in a
  figure's box gets the verdict. It leans on DuckDuckGo keeping the backslash and knowing the store: when it does not, the
  tap lands on a search page, which is the old behaviour. Test fraud/site/g84_t1.js (g83's, with the pages a tap opens).
  Deployed 2026-12-19 08:40 UTC (481c897, blobs equal the tested; site build #307, 14 min); live, read-only: the website's
  "Open the store" for "game on circleville" is the very address tried by hand; app/app.js g24, sw.js ssc-v45. The tap itself
  has not been tried on a real phone (Safari, the home-screen app, the installed iPhone and Android apps): Brett's first is the test.
- **A SCANNED TABLE'S CARDS WITHOUT RESTARTING THE APP (2026-12-19, g85; phone app g25, sw.js ssc-v46).** Brett: "Sometimes after
  I scan a table, I have to, like, before opening the cards on the table, I have to close out of the app and then reopen it
  to see it. Is there a way to fix this?" WHAT HAPPENS AFTER A SCAN (Look slabs up is off, the default): the slabs are listed
  as cert links; they turn into cards only when the READS arrive - the links go to scans.csv, his reader opens the cert
  pages, the collector matches each read and posts it on the scan topic (collector.log that night: links added 07:37:13,
  the reads 07:39:12 to 07:42:17 in six lots; 08:33:04 -> 08:34:02 to 08:36:47) - and the phone looked for them every 15 s
  (readsTick: scan.bin, then the channel). THE FLAW FOUND (reproduced: fraud/site/g85_repro.js hang): readsTick waited on
  scan.bin's request with NO TIME LIMIT while holding READS.busy; a request left pending for good (a phone back from sleep or
  on another network - WebKit and Android web views both do this at times) stopped every later look, the channel's too, until
  the app was started again (a start asks afresh). Whether that is what he hit was NOT PROVEN at the time, and it was not: see g86, the next entry. He was not asked
  which phone or what the screen showed; if it comes back, ask that first (the links list never changing? a blank or frozen
  screen? the table missing? iPhone app, Pixel app or home-screen app?). FIXED / CHANGED in page/app/app.js: fetchT (a
  fetch given up after 10 s, body included) for scan.bin; the channel's body read inside 12 s; readsTick asks THE CHANNEL
  FIRST (seconds) and then the file, lets a look that never came back give way after 45 s (READS.busy is a time now),
  runs every 5 s while reads are on the way (readsDue: a link scanned in the last 20 minutes with no read yet), else every
  15; a look AT ONCE when the app comes back to the front (visibilitychange, pageshow), when signal returns (online) and
  1.2 s after Stop; finishTable applies the reads already on the phone before it draws (the same cert at an earlier show is
  a card at once); the redraw waits while a box is being typed in or a pop-up is open (readsRedraw / READS.redraw, drawn on
  focusout) - before, a read arriving took the keyboard away; the links card says "Waiting for their cert pages to be read
  ... Each one turns into a card here by itself; no need to close the app" (or, when every link is read but not a card of
  ours, that) and has a Refresh button (readsNow: a look now; says how many more were read, "nothing new yet", or that the
  collector could not be reached). Test fraud/site/g85_t1.js (scan.bin never answering, the 5 s looks, typing, background
  and back, Refresh with the door down and up, the same slabs at a new show, the 45 s, a read that is no card of ours).
  The same waiting-on-scan.bin exists on the website's Pre-Sales Spotcheck (graded_fh.js scanFileLoad / scanPoll) - not
  touched: nobody reported it there.
  Deployed 2026-12-19 09:23 UTC (d4ed7c4, blobs equal the tested; site build #308); live: app/app.js g25 with fetchT, the
  Refresh and the 5 s looks, sw.js ssc-v46. Not seen on a real phone yet.
- **THE TABLE THAT WOULD NOT OPEN: THE APP'S START STOPPED HALF-WAY (2026-12-19, g86; phone app g26, sw.js ssc-v47).** g85 did
  not fix what Brett meant. He sent two Pixel screenshots (the Tables list, "Table 1 · 24 slabs · 0 to buy"; in one the Buys
  tab lit up over that same list): "I started a new show and then scanned ... After I scanned, if I go to tables or
  alternatively buys, the buys screen is the same as the table screen. Moreover, I can't click on the table to open it up and
  see the cards. Basically frozen like that until I close the app and then reopen it". THE CAUSE (reproduced step for step on
  g25: fraud/site/g86_old.js): app.js's start - `loadData(KEY)` and the first `render()` - stood ABOVE the code added since
  (How the model did, the eBay seller check, the TCGplayer store check, Real or fake), whose `const` / `let` values exist
  only once the file has run down to them. An app STARTED while a table of the show held a vendor's eBay username (tablesHtml
  -> sellerTag) or a TCGplayer store that had been checked (tcgOf) threw "Cannot access 'sellerTag' before initialization"
  in that first render, and the rest of the file never ran. For the rest of that visit: the start screen blank, every table
  unopenable (tableHtml -> sellerBox -> sellerOf), Buys undrawable once How the model did was open (hmdQ), the store checks
  unsent (TCG_SENDING) - while scanning, the Tables list of tables without a username, Show and Start a new show all still
  worked, which is why it looked like "after a scan". A restart only helped once no table held a username (his new show). So
  it began with the seller check (a table with a username) and got likelier with g83 / g84 (a store checked; the Check opens
  the phone's browser, and Android may restart the app's page behind it). render() was called from async code, so the fault
  was silent: the tabs lit up and the old screen stayed. LESSON: I guessed at g85 without asking what the screen showed; the
  screenshots settled it in minutes. FIXED in page/app/app.js: (1) the start is THE LAST BLOCK OF THE FILE ("Nothing may be
  declared below this block" - new code goes above it; the test reads the file for that); (2) render() draws each part on
  its own (top, screen, slab sheet, pop-up) and a screen that cannot be put together shows a box in its place - what went
  wrong, the app's version, "Your scans are safe on this phone", a Reload button (action appreload: saves, then
  location.reload()) - so a fault can never again leave a stale screen with nothing to tell it by (drawErrHtml, mainHtml);
  (3) Start a new show also lets go of the old show's open slab, store form and typed cert. Tests: fraud/site/g86_t1.js
  (the three starts - a username, a checked store, How the model did open -, his order new show -> scan 24 -> the table ->
  Buys, a made-up fault showing the box while the other tabs work, Reload keeping the show, the file's last block),
  g86_old.js (the old code doing exactly what his screenshots show). g85_t1's two timing checks were loosened (with
  scan.bin left hanging on purpose a read can take ~15 s; they allowed 12 - they failed about 1 run in 6 on g25 too). NOT
  CHECKED: the website's own pages for the same kind of ordering (its start is deferred where this was met before:
  showTab). The phone needs the app opened twice to take g26.
  Deployed 2026-12-19 10:20 UTC (f519a07, blobs equal the tested); live 10:33 UTC (site build about 13 min): app/app.js
  g26 (91de1594...), the start its last block with nothing declared under it, drawErrHtml and appreload in it; sw.js
  ssc-v47. Not seen on his Pixel yet.
  (Brett, an hour later: "Great, it worked.")
- **A LINK TO AN EBAY LISTING SHOWS THE LISTING ITSELF (2026-12-19, g87; phone app g27, sw.js ssc-v48).** Brett scanned a
  PSA 10 Alakazam EX #25 Fates Collide (cert 128066727); its sheet's "This exact slab on eBay" said Oct 22, 2026 · $850 ·
  listing, and the link showed him a PSA 7 at $36: "I don't know where you got that number because the eBay link is
  incorrect". THE NUMBER WAS RIGHT, THE LINK WAS NOT: the sale is in PSA's own list on the cert page (the read's "own")
  and in Card Ladder's PSA 10 sales of the card (card 959882, page matched-2297263: 2026-10-22 02:14, $850, Best Offer,
  seller "psa" = the PSA Vault's store, eBay item 117479214726, title "... ALAKAZAM EX PSA 10"). eBay sends a plain
  ebay.com/itm/<number> link to an ENDED listing on to its PRODUCT page (ebay.com/p/10043375632, "25+ Alakazam EX 25/124
  ... for sale"), which shows whatever copy is listed today - the PSA 7. With ?nordt=true&orig_cvip=true eBay shows the
  listing itself (seen in his Chrome on that item: "In the PSA Vault ... PSA 10 ... US $850.00 or Best Offer"). So
  every link built from an eBay item number goes through ebayItem(id) now: the phone's csCard; the website's
  Transaction Report (two), the price check's "sales behind the price" and its asks (graded_fc.js), the Sell check's
  asks (graded_fh.js). No grade was mixed up: Card Ladder files each sale under its grade (PSA 7s of this card: $14-30,
  their own line). WHAT THE CARD ITSELF SHOWS (his "the trend chart looks fishy"): PSA 10 sold $180-260 to September,
  $300-400 in early October, then $660, $650, $1,000, $800, $850, $1,007 (Oct 10-27), then auctions at $658, $367,
  $305, $305 (Nov 1-23); Card Ladder's value $287 on Dec 18. A spike that did not hold - the app had it as a SUSPECT
  PRICE (out of the buys: "two prices at once", "sales well under the price") and its line "fails a rule: extended;
  still falling". Whether the October sales were real demand or sales that propped the price is not known. Test:
  fraud/site/g87_t1.js.
  Deployed 2026-12-19 11:18 UTC (585683b, blobs equal the tested); live 11:30 UTC: app/app.js g27 (8d17c31f...),
  sw.js ssc-v48.
  HIS OTHER POINTS THAT DAY, ANSWERED, NOT BUILT (he asked for thoughts): (1) "does read a video perform just as well as
  tap to record?" - no: on the Pixel, Record is the phone's main camera at its full 50 megapixels with the shutter
  and reader the test rounds settled; Read a video is the page's reader on a compressed video of 8 megapixels or
  fewer, six frames a second - good only close up, never tried on the Pixel. (2) His plan: drop the Scan tab; "New
  table" on Tables offers record or a video; Test mode on Show above Load sample show. Told him: yes to both, with New
  table going straight to Record (one tap a table) and "read a video instead" as a small second button, no pop-up.
  (His yes came an hour later, with the icon and the $850 link confirmed on the Pixel: g88, next entry.)
- **THREE TABS, NEW TABLE ON TABLES, THE SEARCH, TEST MODE ON SHOW (2026-12-19, g88; phone app g28, sw.js ssc-v49).** Brett:
  "The app icon worked. And the link now shows 850 ... yes, you can go straight to the build. I like your suggestions",
  and one more: "say if I scanned like 2,000 cards ... what was that one? Oh yeah, it was a Mewtwo. Oh, what table was
  it? I forget ... a little search option to search by text for the scans". WHAT CHANGED in page/app (app.js, app.css):
  (1) TABS: Tables · Buys · Show (renderTabs; three grid columns, set from the script too so an old cached style sheet
  cannot leave a gap). The camera's screen (scanHtml / paintScan, UI.tab 'scan') has NO TAB: it shows only while a
  table is recorded, a video is read, or in Test mode - render() sends an idle 'scan' back to Tables; a tab tapped
  while recording says "Stop recording first". The app starts on Tables always. (2) TABLES (tablesHtml ->
  tablesBodyHtml): "New table" (action newtable -> startRec(null): recording at once; on the phones the app's camera
  opens) and under it the small "or read a video instead" (the file box #vid-in moved here; readVideo as before). The
  vendor's name is typed on the table after the scan (the box before the scan is gone; newTable has no vendor). After
  Stop the table opens as before; a recording or a video that read nothing adds no table and says so in a toast
  (finishTable; UI.scanMsg is no longer shown anywhere). NO CAMERA on a real, unlocked show (a desktop, a refused
  permission): startRec stops at once and the new table opens EMPTY with "No camera ... Type certs on the table
  instead" - before, the empty table was dropped; locked (sample mode) it still shows sample reads. (3) THE SEARCH: a
  box on top of Tables (once the show has a slab; UI.find, input data-in "find"): every word typed must be in the
  slab's words - the card's name, set and number, the grader and grade, the cert, what the grader's page calls it,
  the table's vendor and "table N" (findRows; letters match anywhere, a number of 1-4 digits only as a whole word -
  a card's number, a grade, a table - a longer one also inside a cert). The slabs found are listed under their
  tables, newest table first (findHtml; 80 at most, "type more to narrow it down"): a tap on a slab opens its sheet,
  a tap on the table's line ("N found · open ›") opens the table, Back returns to what was found; ✕ clears. While
  typing only #tables-body is drawn again, never the box, so the keyboard stays. A slab still a link is found by
  its cert. Start a new show empties the box. (4) SHOW: "Test mode" above Load the sample show - in the phone apps
  it asks the app for its test recorder ({cmd: 'test'}, as the old Scan button did); in a browser it opens the
  camera's screen in Test mode, where "Read a video" and "Leave Test mode" are (action testoff; any tab leaves it
  too). On the Pixel from build 19 (ANDROID_BUILD, read from SscAndroid.version()) also "App tools & updates" ->
  {cmd: 'tools'} = the app's first page. The last line of Show names the page's version and the app's build.
  Tests: fraud/site/g88_t1.js (30 checks: inside the Android app at build 19 and 18, a browser with no camera, with
  a made-up camera, locked), shot88.js (g88_tables.png, g88_find.png, g88_show.png); g85 - g87 and the g79 phone
  suites pass (their version checks loosened). NOT TRIED ON A PHONE: "or read a video instead" inside the Android
  app (its file picker has never been used there), and the look of the search with the Pixel's keyboard up.
  Deployed 2026-12-19 11:58 UTC (b79bd16, blobs equal the tested); live 12:10 UTC: app/app.js g28 (5fa69db8...),
  app.css 088aefd1..., sw.js ssc-v49.
- **REMOVE TABLE (2026-12-19, g89; phone app g29, sw.js ssc-v50).** Brett: "In case I accidentally start a new table,
  maybe I want to just redo it. Can you give me the option to remove the table if I want to from the mobile app?" A
  table's page has a red "Remove table" link at the top right, beside the time (#rm-table, action rmtable - where the
  table opens after Stop; nothing while a recording or a video read runs). It asks first in the app's own pop-up
  (renderModal kind 'rmtable' {id}: "Remove Table N?", how many slabs, how many of them marked bought, Cancel / "Yes,
  remove it"); rmtablego deletes the table's slabs from S.slabs and the table from S.tables, saves, goes back to
  Tables and says "Table N removed with its M slabs." ON THIS PHONE ONLY, like "Remove this slab": nothing is sent,
  the slabs' links stay in scans.csv (and in the waiting queue if not sent yet; the collector files a link once), a
  purchase already recorded on the website stays recorded there. The redo: New table takes one past the highest
  number left, so a removed last table's number is used again and a removed middle one leaves a gap; the same slabs
  can be scanned again (addScan only refuses a cert that is still on a table) and are named at once when their reads
  are already in (READS.map is not touched). An empty recording still adds no table at all (g88). Tests:
  fraud/site/g89_t1.js (17 checks: the Android app at build 19 - the link, Cancel, a tap beside the pop-up, the
  removal, the search, the redo, a bought slab, a middle table, saved over a restart, nothing during a recording,
  nothing sent - and the sample show in a browser), shot89.js (g89_table.png, g89_modal.png). Deployed 2026-12-19
  16:39 UTC (e40e36c, blobs equal the tested); live 16:52 UTC: app/app.js g29 (53784e28...), sw.js ssc-v50
  (401c6dd0...). The site tab left open that morning (1400454114) was already gone from the Chrome group.
- **BROWSING THE APP WHILE A TABLE IS RECORDED (2026-12-19, g90; phone app g30, sw.js ssc-v51; Android a13).** Brett:
  "sometimes I'll be doing the recordings for a while, and I would still kind of like to have access to my other
  buttons ... review Pokemon cards that have already been recorded as I'm doing the recording myself. So I want the
  camera on and scanning barcodes ... navigate the app as I'm scanning ... when I'm ready, I can just go back and hit
  done recording"; he was shown a clickable mock-up in the chat first ("I like it. Please proceed with build").
  ON THE PIXEL ONLY (the iPhone app and a browser record as before: camera in front, tabs say "Stop recording
  first"). THE APP (ScanActivity, a13): the camera screen's bottom row is "Browse the app" | "Done" (Done = the old
  Stop; an older page gets "Stop" alone). Browse the app -> setMini(true): the whole camera layer (scan) becomes a
  100 x 132 dp window with a green edge at the bottom right, 76 dp up (over the page's tabs), its top bar, hints and
  bottom row gone, a line "N read" in it; THE CAMERA AND THE READER ARE NOT TOUCHED - the SurfaceView keeps its
  fixed-size surface and is only laid out smaller (never set invisible: that would destroy the surface and stop the
  camera, surfaceDestroyed -> halt). The page is told sscNativeIn.mini(true). A tap on the small window, the page's
  {cmd: 'scanFull'} or Back (when the page has no pop-up to close: web.canGoBack) makes it full again
  (sscNativeIn.mini(false)); {cmd: 'miniHide', on} moves the window off the screen (translationX) while the page has a
  slab's sheet, a pop-up or the Review open. Leaving the app still ends the recording (onPause) - so does a tapped
  cert / eBay link, which opens the phone's browser. THE PAGE (app.js): scanStart carries mini: 1 (the app shows
  Browse only then); UI.recMini; sscNativeIn.mini(on) - the first time the table being recorded opens (UI.tab 'scan'
  -> tables + openTable = recTable), later the page is where it was left (it stays put under the full camera).
  paintRecBar(): the red strip #recbar under the top line (made and styled in JS, so an older index.html / app.css
  shows it right): "Table N · m:ss · K slabs", Camera (action recfull), Done (recdone = stopRec); every .rec-live
  element gets the same words each second (the strip and the line "Still recording · ..." on a slab's sheet, which
  covers the strip). recDraw() replaces the paintScan() calls made when a slab is read / taken back / sent: on the
  camera's own screen paintScan as before, else nativeFeed() (the app's list and count: cut out of paintScan, so the
  camera screen and the small window's "N read" follow whatever the page shows), the strip, and liveDraw() - the page
  drawn again 350 ms later, never under a finger that is down, a box being typed in, a sheet or a pop-up (then when
  that is over), keeping the row at the top of the screen where it was (the first [data-id] element in view; link
  rows carry data-id="lk-<slab>" for that). readsRedraw runs while browsing, so links turn into cards on the table
  still being recorded. While it records: the tabs work; Tables shows "Table N is being recorded - New table is back
  when you tap Done" in place of New table / read a video, and a Recording tag on that table's card and page (no
  Remove table, no Scan more there; another table can still be removed); Start a new show, Load the sample show,
  Test mode and App tools & updates say "Tap Done on Table N first" (recBusy). #mini-gap (150 px) ends the page so
  the last rows scroll clear of the window. Done from the strip, from the camera screen or by leaving the app all
  end in finishTable (the table opens, recMini off, the strip gone). Tests: fraud/site/g90_t1.js (25 checks, the
  Android app stood in for: the strip, the live table, reads while the list / the search box / a sheet is up, the
  scroll held, what waits for Done, Camera and back, Done three ways), shot90.js (g90_live / tables / sheet.png);
  g79 - g89 phone suites pass. THE APP'S SIDE HAS NOT RUN ANYWHERE (check.sh type-checks it): the first try on his
  Pixel is the test - if the small window is black, frozen or the camera stops when Browse is tapped, the SurfaceView
  did not take the resize: ask for "Send the scanner's data" (the record has "mini" marks) and fall back to scaling
  the layer (setScaleX / Y) or a TextureView.
  Deployed 2026-12-19 17:31 UTC (5089a71 = the app + the patch; 9cffc3d = the page applied, blobs equal the tested):
  ANDROID BUILD 20 (a13, 2026-12-19T17:32:27Z, 15,046,683 bytes, sha256 d0a77062...d47a; the APK downloaded and
  checked - "Browse the app", miniHide, scanFull in classes.dex); the page live 17:46 UTC: app/app.js g30
  (8e3a6e08...), sw.js ssc-v51 (3f208816...). He needs both: the update bar in the scanner ("Build 20 of the app is
  ready") and the app opened twice for g30 (Show's last line: "This page is g30, the app build 20").
- **GRADED FORECAST RESEARCH, ROUND 2: THE SLAB'S OWN HISTORY INSIDE THE KINDS (2026-12-20; research only, nothing on the
  site changed).** Brett: "I'm slightly concerned about doing it on 11 kinds ... it's not like slab specific ... You would
  think that the trend, whether it be the sales volume, the price per month, all in relation to the market of Pokemon,
  would somehow provide predictive power ... is there anything that we failed to consider? ... which model would give
  me the most amount of return across like 30 months ... I don't want to not use the 11 kinds." Where: card-data
  data/graded/research notes/12_slab_level_round2_2026-12-20.md, E155-E165, F04, scripts/round2/ (they run the SITE's
  graded_forecast.py on data/cardladder/lines with the build's own inputs - scripts/chance_bar/capture_inputs.py - so
  kinds, levels, flags and the replay's odds are the site's; 92,910 trades at a 3-month hold, decided at the end of month
  j, bought at month j+1's median, sold 3 months later). WHAT CAME OUT: (1) a slab's own measurements (48 tried: its
  price move over 1-12 months, the same against the market, beta, sales trend, volatility, distance from highs and
  lows, auctions against fixed price ...) say next to nothing once the kind and the month are known: fitted on the past
  only, the best nudge sorts slabs a little inside a kind (+5 to +6 points, top against bottom fifth) but takes what the
  site explains of a trade from 17.5% to 17.9%, leaves the Chance no truer (Brier 0.2066 -> 0.2065) and the plan no
  richer (24.9% a slab -> 22.9-24.3%). Two thirds of a trade's result is inside its kind and month; under 1% of that is
  measurable. (2) Fourteen other ways of cutting the kinds (young cards, PSA 10, hard-to-gem, Modern / Contemporary ...)
  did not replay better than the eleven. (3) ONE THING DID, AND IT IS NOT BUILT: "fails a rule" is two populations. A
  newer-era slab whose SEGMENT ran 20%+ in 3 months won 41% in amber months (+5% ROI, 3 months); one that fails only its
  OWN rule (extended / still falling) in a segment that has not run won 60-76% (2.5 points of ROI under "passes" in the
  same month). The site shows both about 48% (busy) / 62% (thin). TWELVE KINDS (the new one: newer era, PSA, 12+ months,
  fails only its own rule; nf_b / nf_t keep the slabs whose segment ran) read truer on the replay at 1, 2 and 3 months
  (Brier 0.2048 against 0.2075 at 3; own-rule slabs shown 67%, won 67%, where the site showed 53%; segment-ran busy
  shown 38%, won 30%, site 48%) and buy more slabs that paid (+3% to +9% profit at a 55% bar, t 0.6-1.4; +9% at 50%,
  t 2.6). AS OF 2026-11 (amber) all 2,151 newer-era "fails" lines fail only their own rule (no newer segment has run):
  the site shows the busy ones 43% and -3.6% middle ROI at 3 months, the twelve 67% and +9.9%. The same pooling in CGC
  (E165): older-era CGC slabs won 65% in amber, newer-era 35%, both shown 42% - a thirteenth kind. Found on this
  history (about 25 schemes tried; 12-14 amber months, one rising market): Brett decides. If yes: CELLS gets the new
  kind(s) in graded_forecast.py (cell 2 / 3 and the segment's move under SEG_RUN -> the new one), the page and the
  phone app name the kinds by CELLS' order, then note 08's checks again; forward test results/F04_forward_test_2026-11.csv
  (score from March 2027). (4) The gem rate of PSA 10s (share of 10s among the card's PSA slabs) is the one slab-level
  trait that separated the slabs the plan bought: hard-to-gem third +11 points over 3 months against the easy third, 25
  of 26 months, next to population, price, age and the tie-breaker - but nothing in the falling market once the gem
  rate is taken as it stood then (data/graded/psa_pop; today's figure had some hindsight in it), and leaving the easy
  ones out does not raise the plan's return: an order, not a filter (E161; backlog B28). (5) The last 30 decision
  months (2024-02 .. 2026-07, 3 months, Brett's plan): today's model +24.9% a slab (78% won, worst month -6.5%), every
  slab every month +15.5% (65%), the model before 2026-11-23 on honest prices +14.0% (62%) - no better than buying
  everything. The room left is the month (inside amber one kind's share that won ran from 13% to 92%), not the slab.
- **THE THIRTEEN KINDS AND THE KINDS POP-UP (2026-12-20, g91; phone app g31, sw.js ssc-v52; no Android rebuild).** Brett,
  after research round 2: "Sure" to the new kinds, and: "it would make more sense to have the chance and ROI specific to
  the kind ... we could remove the ROI variable and the chance input variable. And then we can have a button called kind.
  And then it will show a pop-up with all 12 kinds. Next to each kind, it will show the chance for that kind as well as the
  ROI for that kind And the number of cards. At the very top ... the ROI variable and the min chance variable. By default,
  we will have the one at 55 and the other at 15% ... it will just automatically toggle the sum of the 12 kinds that meet
  those variables. If I don't want to use those variables ... select or deselect which of the 12 kinds I want to include
  in the model ... At the top, I would like to see how many cards I could potentially buy. Out of the total ... add up all
  of the sales for that lineage that occurred last month ... dependent on some of the other variables" (price range, the
  two sales minimums). A clickable phone mock-up came first (in chat); on it: "make sure that it's typable ... click on the
  box and then type in my number", "I didn't know that the 72% was chance, and ... the plus 12% was ROI ... make that a
  little bit more apparent", "you don't have to draft up a mock for me for the web ... Please proceed."
  THE MODEL (graded_forecast.py, VERSION "graded v3.1 (market level, thirteen kinds of line) 2026-12-20" - "v3" stays in
  the name, History tells a v3 record by /\bv3\b/; /\bv3\.1\b/ = thirteen kinds): CELLS gains "nfo" (11, C_OWN) and
  "cgc_o" (12, C_CGO); the first eleven keep their indexes. nf_b / nf_t (2, 3) now hold only the newer-era PSA lines whose
  segment ran 22%+ in 3 months (seg_run); a line that does not pass and whose segment did NOT run (extended, still
  falling, or no reading) is nfo - one kind, busy and thin together. CGC of Vintage / Classic / Mid Era is cgc_o; "cgc" (9)
  is the newer eras' (and CGC of no known era). Neither new kind is in a level's pooled table ("h|level|all" excludes
  C_NEW, C_CGC, C_CGO; _tables3 and build_hist). _model's cell matrix, _today's codes, month_codes and the replay follow;
  the sig code still has room (cell < 16). On the site's inputs of 2026-12-20 (amber, 3 months, 14.1% under; chance /
  middle ROI): passes busy 73% / +12.3, thin 74% / +12.8; fails only its own rule 68% / +10.1 (6,834 cases, 12 amber
  months); its part of the market ran busy 32% / -7.9, thin 57% / +5.0; Vintage 80 / +11.1 and 77 / +14.1; Classic / Mid
  Era 79 / +24.3 and 85 / +35.3; new 24 / -18.5; CGC newer 36 / -8.1; CGC older 66 / +7.4; no era 70 / +18.2 - the
  research's figures (E158 / E159 / E165) to a point. In a green or red month nf_b / nf_t have no table of their own (the
  segment ran in 2 green months only, where such lines won 81-84%) and read the level's pooled one, as any thin cell.
  Today's lines by kind: nfo 7,835, nf_b / nf_t 0 (no newer segment has run), cgc 5,044, cgc_o 4,508.
  THE POP-UP, both sides: a kind's Chance and ROI are its odds table at the plan's hold and the market's level for a slab
  bought at the plan's % under - what every slab of the kind shows; its slabs = Card Ladder's sales LAST MONTH of its
  lines (once per Card Ladder line; r[37] on the site, row [7] on the phone) among the pool: a standard price inside the
  price range (the phone has no such box: $50-$5,000, KBAND), the site's Grading ticks, both sales minimums, no suspect
  price; lines beyond the history are not counted. The top: "Slabs you could buy: X of pool (Y%)" and four bars (all
  sold last month -> in the price range -> with the sales minimums -> in the kinds that are on). BY MINIMUMS (the start:
  chance 55%, ROI 15%; typed boxes with - / +, chance in 5s, ROI in 1s): a kind is on when it clears both; each slab is
  still judged at its own price (Recording, the phone), exactly as the bar and the minimum ROI did - so by minimums
  nothing in the money changed but the defaults. BY HAND: the ticked kinds; a slab qualifies when its kind is ticked AND
  its price is at the plan's % under or better (0.05 of a point of slack; Recording: its own % under box) - no minimum
  chance or ROI. Going from By minimums to By hand (the switch, or a tick) starts from the kinds the minimums picked.
  A slab with no Chance is never bought. On 2026-12-20's full data 55 / 15 leaves 3 kinds and ~4% of the pool, 55 / 10
  37%, 55 / 9 81% (told to Brett before he chose 15).
  WEBSITE (page/graded_fc.js): FCG_KIND / FCG_KIND_11 (a build from before: "fails a rule", "CGC") / FCG_KIND_ORDER /
  fcgKindDef / fcgCellWord / fcgCellLong / fcgBusy / fcgKindList (the page names a kind by doc.fc.cells' KEY, not its
  index); FCG_IN gains kmode ('min' | 'hand') and kt (a bit per kind), both kept through a refresh (FCG_KEEP) - the two
  minimums (FCG_IN.minp 55, minroi 15) start again on a refresh, as the bar did; the pane's two boxes (fcg-minp,
  fcg-minroi) are gone, in their place the Kinds button (#fcg-kinds-btn "5 of 13 on") and a line (#fcg-kinds-note).
  fcgInputs(): minp / minroi are 0 by hand, kminp / kminroi the stored ones, kd the pane's % under (Recording's rdisc
  there); fcgKindOk(g, d, I) sits inside fcgRowMinOk, so Forecasting's list, the plan, Recording, the month's list to the
  collector follow; fcgBarOk / fcgListOk: FORECASTING NOW LISTS ONLY THE SLABS OF THE KINDS THAT ARE ON (the bar used to
  leave the rows listed without money). fcgKindCount (cached) / fcgKindStats / fcgKindsPaint / fcgKindsOpen / fcgKindsDraw
  (the two typed boxes are never redrawn while typed in) / fcgKindsSet; the pop-up lives in #bov (.fcgk). History's replay
  (graded_fh.js fhgPlan) buys only the ticked kinds by hand, as each line read that month; a record made before v3.1 whose
  "fails a rule" slab had no segment flag is read as nfo. Help: fcg_kinds (was fcg_conf), fcg_min is the net only.
  PHONE (page/app/app.js g31): KIND / KIND_11 / kindList / cellWord / cellNote; settings kmode, kinds; minRoi 15 put in
  once (flag ssc-kinds1); Show's Kinds row (kindsRowHtml) replaces the bar and minimum ROI steppers; the pop-up is #modal
  kind 'kinds' (kindsShell once, kindsFill every render; miniBox = the typed stepper); plan(): by hand offk[id] = 'kind' |
  'price' (dimmed on its table, planLine says which); a sample slab has no kind - by hand only its price counts; hmdPlan
  follows. SYNC: gset carries kmode and kinds (collector.py GSET_KEYS; kinds an int bitmask), bar and minRoi as before.
  Tests (the session's harness): g91_t1.js (website, 39 checks), g91_t2.js (phone, 30 checks), the older suites against a
  build of main before the change (out_base) and after: the same results but for the wording and boxes this change
  moved (stub.js stubs the collector's door for every test: node -r ./stub.js).
  DEPLOYED 2026-12-20: pushed 21:06 UTC (cdaec55: the patch, graded_forecast.py 033cda3d, collector.py fcd0e4d5), applied
  by the Apply patch workflow in 15 s (e75cee8), site build #316 (22 minutes), live 21:28 UTC - app.js a1bc0bf1, sw.js
  f7170dda, app.css aa8b2bfd checked against the tested blobs in a Chrome tab; the collector restarted on the new code at
  21:10 UTC. On the live site (Brett's browser: $20,000, a 2-month hold): model v3.1, lines by kind nfo 7,827, cgc
  5,039, cgc_o 4,508, nf_b / nf_t 0; pool 75,177 slabs sold last month of 173,457; at 55% / 15% ONE kind is on
  (Classic / Mid Era thin, 81% / +21.7%: 875 slabs, 1% of the pool; 160 rows listed, 26 bought); 55 / 10 would leave 5
  kinds and 20% of the pool, 55 / 5 nine kinds and 82% - told to Brett. The phone must be opened twice for g31.
  card-data research: notes/12 ("Built on 2026-12-20"), FINDINGS and backlog B27 say it is built (f1a6691).

- **A TEST LIST OF 250 REAL CERTS NOT READ BEFORE (2026-12-20).** Brett: "may you provide a 25 page list with each page
  containing real cert barcodes for cgc that i can scan and 5 real cert barcodes for psa that i can, specifically barcodes
  that i have not read yet. I plan on running some tests" (read as 5 CGC + 5 PSA a page; he was told so). Sent as two PDFs
  of the same 25 pages - real-certs-not-read-yet-true-size.pdf (PSA 17.5 x 3.2 mm, CGC 18.4 x 2.0 mm, to print at 100%) and
  real-certs-not-read-yet-large.pdf (three times that, for a screen) - and real-certs-not-read-yet-key.csv. The numbers are
  certs read off the photos of Card Ladder's SALES (card-data pic_certs/salecerts_*.csv): real slabs that are never put on
  card_ladder_cert.csv, so his reader does not open their pages until he scans them. Left out: everything on his cert
  list or pc_certs.csv, with a page on file, named in PSA's "Sales of Similar Items", read off PriceCharting's photos,
  ever in scans.csv, on the printed sheets or on November's two real-cert sheets. Each page: 5 CGC (Code 128; ten of the
  125 are 13-digit 1401... numbers), 3 PSA of 9 digits (Code 128), 2 PSA of 8 digits (ITF, taken only when two sale photos
  gave the same number - ITF has no check digit); one cert a card; the card, grade, the slab's own sale and the line's
  sales are in the key. Both PDFs were read back page by page with zxing (250 of 250, right kind, right place). WHEN
  THESE CERTS SHOW UP in scans.csv, a Spotcheck set or the cert pages, they are from this test, not from a show: the
  keys of every such list (also November's two) are in card-data data/testlists/, its README says how the list was made,
  and tools/testlists/ (pool.py, select.py, make.py, verify.py) makes another one that repeats none of them.
- **SLABS TO BUY, THE MIDDLES ADDED UP, AND HISTORY "AS FOUND" (2026-12-21, g92; phone app g32, sw.js ssc-v53; no Android
  rebuild).** It came out of a day of questions from Brett about what the numbers mean ("how is the history even made?
  ... which cards are selected for the plan?"; "it operates under the assumption that all cards will be available"; "we
  can do median"; "Shouldnt chance be specific to the number of cards I purchase given my capital ... Diversifying
  portfolio is less risky"; "I want to keep my current shows tab like pretty much the same ... we can just add the slabs
  to buy section to the shows tab"; "When I select bought, the number should automatically update"; of a line on the
  Buys card: "Just shows only"; "you may proceed with build") and four first looks at the data (card-data
  data/graded/research notes/13, experiments E166-E170). FIVE CHANGES:
  (1) THE PLAN'S TOTAL IS THE MIDDLES ADDED UP (graded_fc.js fcgBasket; the phone's basket()): Predicted net profit =
  each green slab's middle outcome added up - the Net column itself - so a plan never shows more than its best kind.
  From 2026-12-10 (g72) it was the slabs' AVERAGES added up, a figure the plan usually fell short of at short holds
  (History, 2 months, kinds by minimums: predicted +33.0% on averages, +23.9% on middles, actual +18.1%; the actual
  beat the averages in 3 of 19 months, the middles in 10 of 19 - E167). mc.sim still keeps the draws' average.
  (2) "CHANCE YOUR N SLABS PROFIT TOGETHER" (fcgTogether; it was "Chance the plan profits" - Brett: "it can be a little
  bit confusing ... named something else so that I know the chances on the basis of diversifying"): N = the slabs
  counted (mc.n), and the slabs now share 70% of their swing, FCG_RHO = 0.7 (the phone's FC_RHO; the RAW tab keeps
  FC_RHO 0.5, fcgMonteCarlo takes rho as its last argument). At 0.5 the plan's low end held in 68% of History's 2-month
  months where 90% was promised (0.7: 79%; 3 months 81% -> 88%; E170), and baskets of one kind lost 14% of the time
  with ten slabs where the simulation said 10% (E169).
  (3) SLABS TO BUY TOOK THE PLACE OF "AT MOST PER CARD (% OF THE CAPITAL)" AND "MIN PREDICTED NET PER SLAB" (Brett:
  "maybe we don't need the min number of cards to buy or the % capital variable"; "we can probably just remove ... the
  min net per slab"; no dollar twin for the minimum ROI either - Kinds keeps its two minimums). ONE RULE: no single
  slab over twice the average, most per slab = capital x 2 / slabs (10 slabs = the old 20%), so I.share = min(1, 2 /
  slabs) and every place that read the share works as before (fcgInputs; I.minnet is always 0). Website: #fcg-slabs
  (FCG_IN.slabs, 1-999, kept over a refresh with the capital and the hold) with "recommended: at least N" beside it
  (fcgSlabsRec: 10, more when ten slabs would each be over the price range's top, never more than the capital buys at
  the range's bottom; amber "fewer adds risk" under it); the messages name the cap as "$X (twice the average for N
  slabs)" (fcgCapWord). It is a guide, not a count: the plan still buys down its list until the money is gone. The
  sync carries slabs (FCG_SYNC_MAP, the phone's PLAN_KEYS, collector GSET_KEYS; share / minNet from an older page are
  ignored). The raw tab's At most per card is untouched.
  (4) THE PHONE'S SHOW TAB: everything as it was, minus the two rows, plus a SLABS TO BUY SECTION right under Kinds
  (app.js slabsHtml / slabsBody / slabsStats, repainted by slabsPaint while a box is typed in): the typed / stepped
  number, "Recommended: at least N · no slab over $X (twice the average)", "Bought 2 for $1,240 · $8,760 left · 8 to
  go, about $1,095 each" (before anything is bought: "10 to buy, about $1,000 each"), and four figures - Chance your N
  slabs profit together, Typical result (+$ and ROI), Bad month (1 in 10), Good month (1 in 10). They are for the slabs
  marked BOUGHT (each with its own kind and the price paid) plus the slabs STILL TO GO: the money left split evenly
  over them, each at the ask, of the kinds that are on in the mix those kinds sold in last month (kindStats' sold; a
  to-go slab's kind is drawn anew in each of up to 2,000 draws, 70% of each swing shared). Typical = the middles added
  up; bad / good = the 10% and 90% points; the chance never above the cap (85%). They follow every box of Show, the
  Kinds pop-up and the Bought marks with no button (Agreed takes no money; a Bought taken back undoes it; more bought
  than the number: "none to go", the figures are the bought slabs'; a bought slab with no price or odds on file counts
  as money only; no kind on, a red market with the gate, or the card data locked: no figures and a line saying why).
  The buys' cap is plan().per = capital x min(1, 2 / slabs); a dearer slab's line says so. NOTHING of it on the Buys tab.
  WHAT THE FIGURES SHOW (test data): 1 slab -$1,116 bad month / 78% chance, 3 slabs -$734 / 81%, 10 -$726 / 82%, 40
  -$633 / 84% at the same typical result - more slabs help most up to about five, as E169 found.
  (5) HISTORY MEASURES EVERY SLAB THAT QUALIFIED, BOUGHT AS FOUND (graded_fh.js fhgRows / fhgCell; the phone's hmdRows
  / hmdCell, the same seeds and loops - the two agree month for month, tested). graded_forecast.py HIST_K = 0: the
  replay file holds EVERY candidate of every month (139,295 against 32,073 at 16 a kind and grade; 2.8 MB gzipped
  against 0.75; the phone's How the model did loads it only when opened). A month: the slabs that passed the boxes
  (c.n, c.picks - all of them, in buy order); 200 baskets (FHG_B) bought in a RANDOM order, one copy each, no slab
  over the cap, until the money is gone; Actual = the average basket, with an unlucky and a lucky basket under it (the
  10% / 90% points: alo / ahi, rlo / rhi); Predicted = the average basket's middles added up; the range and the plan's
  chance = fcgBasket (500 draws) on the first four baskets, averaged. Why not the top of the list any more: at a show
  he buys what is there, not the model's sixteen best - and it barely matters where the kinds are picked by minimums
  (one top-of-list basket +18.1% against every qualifying slab +17.8%), but with all kinds ticked the top of the list
  flattered (+16.4% against +12.1%; E168). THREE CHECKS above the table (fhgCards' extra boxes) and under each month:
  Chance of profit, checked (the share of the qualifying slabs that made money beside the Chance they were shown);
  The middle slab, checked (its ROI beside the predicted middle); Your slabs together, checked (the share of baskets
  that profited beside the plan's chance). A month opened lists its first 200 qualifying slabs. Recorded Purchases and
  Pre-Sales Spotcheck are as they were (their predictions are middles now, through fcgBasket). Also: the Hold bar is
  not redrawn when nothing changed (fhgHoldPaint) - a click on a Hold button right after typing in a pane box used to
  be lost (the box's change event redrew the bar between mouse-down and mouse-up; found by the test).
  NOT IN THIS BUILD, promised to Brett after it: a correction for the optimism left where kinds are chosen by
  minimums (to be tested on older months and checked on newer ones, reported before any number changes - research
  backlog B32); availability and vendors' real prices once he has scanned three or four shows (B31; "I suppose we
  wont really know the outcome on availability and typical asking price until we start scanning at shows").
  Tests (the session's harness): g92_t1.js (website, 28 checks, among them "with money for everything a month's basket
  is every qualifying slab" and the phone equals the website month for month), g92_t2.js (phone, 39 checks), the older
  suites ported where they named the removed boxes (g79_t12_s, g80_t1_s, g91_t1_s, g91_t2_s, t9_s; t8 tested the share
  box and is retired). g79_t14's phone part is flaky on its own (a re-render between its fill and its click, at the
  build before this one too).
  LIVE 2026-12-21 01:37 UTC (commits 0501d029 model + collector, 66e42f7d the page patch; the collector restarted on the
  new code at 01:26; app.js fc6f48c0, sw.js fdb44134, app.css 8cb844b7). VERIFY THE APP'S FILES FROM A PAGE OUTSIDE
  /app/ (hit.html, fetching app/app.js): Brett's Chrome has the phone app's service worker, and a tab inside /app/ is
  handed the worker's saved copy first - the old app.js with the new HEAD headers, which looked like a half deploy.
  WHAT HISTORY SHOWS NOW on the full data ($20,000, 14.1% under; read off the live site): kinds BY MINIMUMS 55 / 15,
  most money first - 2 months: 19 months with a result, predicted +22.3% -> actual +17.9%, 77% of the 7,802 qualifying
  slabs made money (Chance shown 84%), the middle slab +16.7% (predicted +22.3%), 80% of baskets profited (the plan's
  chance 85%), 66 slabs a basket; 3 months: 26 months, +27.5% -> +29.1%, 85% made money (82% shown), 81% of baskets
  (84%). ALL 13 KINDS BY HAND, best chance first (Brett's setting that evening) - 2 months: 27 months, predicted +7.8%
  -> actual +12.1% (before this build the top of the list: +20.1% -> +16.4%), 62% of 50,923 slabs made money (64%
  shown), the middle slab +7.1% (+7.2%), 82% of baskets (69%), ~100 slabs a basket; 3 months: +13.0% -> +18.0%. So
  the middles added up run UNDER the actual where nothing is selected (a basket of 100 lands near the slabs' average,
  which a few winners lift above their middle) and OVER it where kinds are chosen by minimums at 2 months (the chosen
  kinds' luck does not repeat in full) - both are what the correction study (B32) is for. A month with all kinds on
  has up to 4,567 qualifying slabs; the 59 months run in about 2 seconds in Chrome.
  ALSO THAT EVENING, Brett asked why History's boxes and Forecasting's How the model did differ ("why aren't they the
  same?"): the same replay, but How the model did counts only the last 30 months (its "The last __ months" box) and
  History all 59 - one older month with a result made the difference (27 against 26). He was told to type 59, and
  offered a default of every month (not changed).
- **THE PHONE'S SLABS TO BUY COUNTS WHAT THE MONEY REALLY BUYS (2026-12-21, g93; phone app g33, sw.js ssc-v54; page only).**
  Brett, within the hour of g92: he marked two slabs Bought for $421 of $20,000 and Show said "8 to go, about $2,447
  each" - "if I have $19,000 left and it's saying that I should buy 8, well, that's incorrect. Right? The recommended
  number of cards is specific to the price. The 2 cards that I bought total was $421. It wasn't $2,447 each. So I don't
  know why it's not recommending it on that basis." g92 had taken the number typed as an EXACT count (to go = number -
  bought, the money left split evenly over them). Now (app.js slabsStats / slabsBody) the number typed is only the start
  and the cap (no slab over capital x 2 / number), and the section counts: (1) the slabs BOUGHT; (2) the slabs IN YOUR
  BUYS - plan().chosen, what the plan would buy next from the scanned tables, at their own prices and kinds - so the
  section agrees with the Buys tab; (3) as many MORE as the money left buys at the average price of (1) and (2),
  never over the cap (at most 1,000 counted). With nothing bought or picked it is as before: the number typed, at
  capital / number each. The lines: "Bought 2 for $421 · $19,579 left · room for about 93 more at about $211 each",
  with "N in your buys for $X" between when the plan has picks, then "That makes about 95 slabs in all at these
  prices." - in amber with "under the recommended 10: fewer adds risk" when the count is under the recommended least
  (one $1,900 slab of $10,000: about 5 in all), or "fewer than the 30 you set". The four figures are for those slabs
  ((1) and (2) each with its own kind and price, (3) at the ask in the kinds-that-are-on mix): "Chance your 95 slabs
  profit together". Locked (no card data): the bought and picked sample slabs have figures, the rest is not counted
  and a line says to unlock. Test: g93_t2.js (39 checks; g92_t2 with its Bought part rewritten, Brett's case among
  them). THE SAME EVENING he asked whether the market level and the kinds' chances and ROIs keep up with new data:
  yes - every site build (daily 10:00 UTC, and after every patch) rebuilds the level, the odds tables, each line's
  kind and standard price, the replay file and the phone's data.bin from all the Card Ladder sales on file, which
  grow each night; an outcome enters the odds when its hold is over; what does NOT move by itself is the rules (the
  level's thresholds, the kinds' definitions, the 85% cap, the 70% shared swing, the 55 / 15 start) - those wait for
  the forward test (card-data research, from February 2027) and the correction study (B32).
  LIVE 2026-12-21 02:28 UTC (patch commit 46d89da7; app.js 934c25f9, sw.js a6494394 - checked from hit.html, outside the
  app's service worker).
- **NO CORRECTION FOR THE KINDS CHOSEN BY MINIMUMS (2026-12-21, research only, card-data E171 / notes/14; backlog B32
  closed).** Brett, on the live History after g92 (2 months, kinds by minimums: predicted +22.3%, actual +17.9%; 84%
  shown, 77% made money): "Does anything need to be fine-tuned?" - offered a correction tested on older months and
  checked on newer ones, nothing changed before he sees it; "run it". Result: none. On the months whose odds were truly
  known then (History's starred months left out: they ran on whole-period odds) the 2-month figure is worse than the
  page shows - +22.9% predicted, +10.1% actual middle, 65% made money, 9 months with buys - but it is FOUR MONTHS
  (decisions of 2025-08, -09, -10 and 2026-08) in which the whole market fell and the kinds the bar did not pick lost
  too; the other five months read +22.7% -> +23.2%. The same stretch (2025-07..10) is the miss at 3 and 4 months;
  outside it 3 months was beaten (+25.2% -> +32.0%). The group made money in 53 of 61 hold-months (87%; the plan's
  chance shows 85%). Tried: a kind using its own odds only with 6 / 8 / 10 / 12 months behind them (MIN_MONTHS; no
  difference where both have odds known then - a first "gain" was hindsight tables leaking in for the months the
  stricter rule could not cover), a pull toward the level's pooled odds (slightly worse), a flat shave (no better),
  the gap learned on older months and subtracted (the newer months' miss 11.0 -> 21.9 points at 3 months, 9.0 -> 26.8
  at 4: the gap changes sign between mid-late 2025 and 2026). With the minimum ROI at 0 the model is 1-4 points high at
  every hold. Two side findings: the stricter the bar for the hold, the bigger the shortfall (2 months: -1 at 0%, -13
  at 15%, -19 at 25%); at 2 months the 15% bar bought no better slabs (+8.9% without, +10.1% with), at 3+ months it
  did. NOT done on purpose: a rule fitted to those five turn months (backlog B33: a forward test only). To rerun:
  card-data data/graded/research/scripts/correction/ (tabs.py rebuilds the odds "known then" under any rule from the
  model's raw outcomes and equals the replay file's tables).
- **THE SCANS' FAST PATH: FROM ~100 s TO ABOUT 25-30 s BETWEEN A SCAN AND ITS RESULT (2026-12-21; collector 699ae303, page
  g94 = phone app g34 / ssc-v55).** Brett, after his first card show with the scanner (2026-12-20): "everything worked
  perfectly. Unfortunately ... the mobile app could not populate the phone with the card results as fast as I'd like ... I
  had to wait around 90 seconds"; he split it in three - getting the scan (into scans.csv), reading it (his OTHER chat's
  reader, with the graders' APIs), putting the read on the app - "Steps 1 and 3 ... is your job. Step 2 ... the other
  chats job", and restated the scans path's permissions: I write card-data data/scans/scans.csv; I read scan-results
  scans/; NOT card-inbox scans/; NOT driftcodedev/scrap (no files, logs or reports) except the start signal already sent
  to its 15.yml - "Keep sending it and change nothing else there". MEASURED on that show (collector.log beside the reads'
  own save times, the 13-digit numbers in scan-results/scans' file names; 16:23-17:08 UTC, ten batches): the READER is
  quick - its first read is saved 13-17 s after my start signal, then one about every 3 s (14 slabs done at +60 s); twice
  that evening the first read took 64 and 85 s (a slow start on their side). THIS MACHINE was the wait: the phone's
  messages and scan-results were only looked at on collector.py's fast tick, and FAST_S = 15 never meant every 15 s - the
  tick runs only between cycles, a cycle takes about 45 of its 60 s (the first one after a restart: seven minutes), so it
  came through once or twice a MINUTE. A scan sat in the door up to 46 s before it was seen (several messages were often
  queued at once); a saved read waited 25-69 s to be fetched (a fetch started at one tick was only settled at the next)
  and passed on; then the phone's own look every 5 s. Of ~100 s about 70-80 were this machine waiting to look, 15-25 the
  reader, 8 the phone's send delay. WHAT CHANGED: (1) scans.py THE FAST PATH - fast_start() runs a thread of the scans'
  own: every FAST_STEP_S = 0.5 s the phone's scan / scan_clear messages straight from the door (its own place in it,
  scan_door, and its own newest-message guard, scan_msg_t), scans.csv, the start signal, the reads and their way to the
  phone (scan_post). It works on ITS OWN copy of the scans' state (the SCAN_KEYS; never the collector's state, which the
  main loop walks and dumps); fast_sync() copies it back at each fast tick and inside save_state (for the state file and
  scan.bin); read_requests leaves the two message types to it (one that came by ntfy is handed over: fast_take); without
  the thread (a dry run) the old way runs. scan-results is fetched every SR_HOT_S = 2 s while reads are EXPECTED (hot():
  slabs written to scans.csv in the last HOT_S = 300 s with no read yet), else every 15 s as before; a fetch whose commit
  is the one read last asks for no listing (one connection, not four); the write to card-data goes first on top of the
  main the checkout last saw (no fetch: a connection less; card-data refuses it when someone else pushed, then the usual
  fetch-and-write-again; "nothing to add" is only ever said after a fetch); a failed write or look is tried again after
  15 / 10 s three times before the long wait (a hiccup at a show cost ten minutes before). (2) The phone (g34): a slab
  read while the camera is on goes out 3 s after the last one (8 s before; Stop sends at once, as always), and the app
  looks at the door every 2 s while a slab scanned in the last four minutes waits for its read (readsHot / readsEvery;
  older ones every 5 s, else 15). THE LOG NOW TIMES EVERY STEP - read the next show off collector.log: "N slab link(s)
  added to card-data ... (X s after they reached this machine)", "asked scrap to open ...", "N new read(s) from
  scan-results - saved A to B s ago". First start on the droplet 04:03:04 UTC ("Scans: the fast path is on"); g94 live 04:19:38 UTC (app.js 6bb38e71, sw.js 6a839af6). WHAT IS LEFT
  IS MOSTLY THE READER'S (for the other chat, through Brett): its 13-17 s start per batch; one slab after another at ~3 s
  each; and it reads the same certs again and again (most of that show's certs were saved 3-6 times, a whole pass about
  every half hour that evening). NOT DONE, on purpose: sending slabs WHILE the camera is still on in rolling batches (the
  reader could then work during the scanning and most results would be there at Stop) - every batch is a start signal,
  and I may not look at how scrap takes several starts a minute, so that waits for a yes from the other chat; one shared
  SSH connection for the git calls (could not be tried against GitHub from here); a waiting (long-poll) read on the
  door. The eBay seller check and the other messages still wait for the fast tick. Tests (scratch, session only):
  fast/t_fast.py + t_fast2.py (stand-in door, two local bare repositories, a reader started by the signal: 23 + 3 checks
  - under 1 s to scans.csv, each read passed on ~1 s after its save, the erase, a restart, a main loop that dumps its
  state all the time), fast/t_coll.py (the real door.py and the collector's own read_requests / fast_tick / save_state:
  15 checks, and 6 for the old way), fraud/site/g94_t1.js (the phone's paces, 11 checks).
- **SLABS GO OUT WHILE THE CAMERA IS ON; THE NEWEST FILE OF A CERT; ONE SSH CONNECTION PER KEY (2026-12-21, the same night;
  collector f83451d6 + 1908587e, page g95 = phone app g35 / ssc-v56).** Brett, with his other chat's answer to my
  question: "Yes, send slabs while the camera is still on, as often as you like. Once the reader is open it checks
  scans.csv itself every 1-2 seconds and opens new links straight away, also while earlier ones are still being read. A
  start signal that arrives while it is open just waits in line; GitHub keeps only the newest one waiting and drops the
  older ones, so several a minute do no harm. Keep sending the signal with each batch (or at most once a minute, either
  works). It only matters when no reader is open." And he asked: "when a cert has more than one file in
  scan-results/scans, does it use the newest one (the highest number at the end of the file name)?" (1) THE PHONE (g35):
  a slab is sent SCAN_SEND_MS = 1 s after it was read (slabs read together travel together) and never later than
  SCAN_SEND_MAX_MS = 2.5 s after the first one still waiting (SCAN_FIRST) - before, "3 s (8 s) after the LAST slab"
  meant, during a steady sweep, at Stop; and the camera's list (readsRedraw -> recDraw, the native apps' feed too) turns
  a slab's link into its card - name, grade, chance - as soon as its read is in, while the table is still being
  recorded. (2) THE START SIGNAL (scans.py signal / signal_due): with a write, but no closer together than
  SIGNAL_EVERY_S = 5 s; a write inside that time gets ONE more signal when it is over, so the last slabs written always
  have a signal at or after them (a dozen a minute at most - GitHub rations calls that start things). Nothing else about
  the signal changed. (3) THE NEWEST FILE: yes - and now to the letter: a read's "at" IS the number at the end of the
  file's name (when the reader saved it; read_at inside the file, a second or two earlier, only stands in for a name
  without a number); the collector, the website and the phone all keep the read with the later "at". Looking at it
  showed something else: about half of the reader's repeat reads of a cert come with "images": [] (the same page
  otherwise), and whenever such a file was the newest the grader's pictures of the slab vanished from the phone -
  keep_pictures(): the read that counts keeps the pictures an earlier read of the same cert had. More than 100 changed
  reads at once (the first look after a start re-stamps them all) go by scan.bin only. (4) THE FIRST REAL SCAN ON THE FAST
  PATH (05:01 UTC, 10 slabs, read off collector.log as planned): seen at once, written 5 s after it arrived (the first
  write after card-data's main had moved is refused once and made again), the reader's first read saved ~16 s after the
  signal, each read passed on 5-9 s after it was saved - all ten in the phone's reach 42 s after the scan arrived, the
  first after 29 s (at the show: 55-120 s). Those 5-9 s were SSH: a look that finds new reads is four git calls, each
  opening its own connection to GitHub, about a second apiece. So (5) ONE SSH CONNECTION PER KEY (scans.git_run,
  ControlMaster; sockets in /opt/pokemon-collector/.ssh/cm, 'sr-' and 'cd-' apart so the two keys never borrow each
  other's connection; it closes itself MUX_PERSIST_S = 120 s after the last call): every call that talks to GitHub
  (fetch / push / clone) goes through it; one that fails the way a connection does (_MUX_ERR; never a refused push:
  _NOT_MUX), or runs out of time, is made again at once on a connection of its own and the sharing rests 15 minutes - a
  day after three in a row - so the worst case is what was there before. clcerts.py and pp_pop.py go through the same
  two functions (scans.git / sr_run). Tried here against a real sshd (openssh installs in the sandbox with apt-get
  update first): 21 connections without, 2 with; a killed master, a stale socket, a refused push, a server that takes
  one session a connection - all go on working. GitHub takes it: collector.log 05:24:55 UTC "the git calls share one SSH
  connection per key now" (a failure would read "a git call over the shared SSH connection failed (...)"); g95 live
  05:32:59 UTC (app.js 8a7eaa28, sw.js 44212d57). The next real scan's lines in collector.log give the new timing. TESTS (scratch): fast/t_fast.py
  32 checks (the stream of slabs, the signal's spacing, the newest file, the pictures), t_coll.py 15 + 6, t_mux.py 11,
  fraud/site/g95_t1.js 17 (the phone's sends during a sweep, the camera's list becoming cards).
- THE PHONE NEVER WAITS FOR A SLAB'S PICTURES; WHAT "DID NOT SHOW" WAS (2026-12-21, Brett, from his other chat: "the two that
  didn't show on the phone were the only two with `images` filled ... Does it wait for the pictures before showing the slab?").
  The ten reads of his 05:01 UTC scan (page 6 of his test sheets), as the door still held them: eight named a card and had no
  pictures; psa 172654917 (Shining Raichu, Neo Destiny #111, PSA 5; two picture links) went out as why "several", no card;
  psa 169913118 (Politoed 1st Edition, Neo Discovery #8, PSA 7; two picture links) went out as card 2158463, psa|g7, how
  "sales" - a card in app/data.bin with a row for that grade ($316.31). WHAT THE PICTURES DO: scans.parse_read keeps up to two
  https links as `im`; the phone uses them in ONE place, the slab's own sheet (graderCard: two lazy <img>, and realCard's
  sentence); the table, the camera's list and readsApply never look at them. Tested with the picture host never answering
  (fraud/site/q_im.js, on g35 and on g34 as it was at 05:01): the Politoed's slab is a card on the table within 3 s of its
  read reaching the door, no picture is asked for until its sheet is opened, the sheet opens with the pictures still loading.
  So the Raichu did not become a card because of "several", not its pictures: graded_site.scan_index sets a grader's wording
  to 0 as soon as ONE slab with that wording sits under another of our cards (words[key] = cid if words.get(key, cid) == cid
  else 0) - PSA's plain "2002 Pokemon Neo Destiny #111 Shining Raichu" is on slabs under both Shining Raichu #111 (762642,
  49 certs in the index) and its [1st Edition] (2183382, 9 certs; which slab carries the plain wording there was not looked up), and none of the
  four other slabs in PSA's sales list on its page is ours. On the phone such a slab stays under "Cert links" with "Read: the
  grader's name fits more than one of our cards - find it by name". Offered to Brett, NOT built: a majority rule for the
  wording (the card nearly all its slabs sit under). The Politoed: nothing found that would keep it from showing - Brett was
  told so and asked what its row says. By 05:52 the reader had read all ten again and every one carries pictures now.
  ALSO MEASURED, the first real scans with the rolling sends and the shared SSH connection (06:03 and 06:04 UTC, 6 and 7
  slabs): in scans.csv 1-4 s after reaching the collector, the first read passed on after 10-13 s, the last after 16-18 s
  (05:01: 29 s and 42 s; at the show about 90 s); each read was passed on 4-6 s after the reader saved it.
- A SCANNED SLAB'S NAME GOES TO THE CARD WHOSE LISTING AGREES WITH IT - NOT TO WHERE A SALE WAS FILED (2026-12-21, Brett,
  after page 9 of his test sheets left PSA 159808076 "2006 Pokemon EX Holon Phantoms #26 Rayquaza-Rev.Foil" unmatched
  ("Read: the grader's name fits more than one of our cards") as the Shining Raichu on page 6 had been: "We should have
  precise name matches already ... It's not as if we can have 1 out of 10 cards not be read and correctly matched. I
  don't want to guess match ... I bet you on the PSA website there is some sort of text that says that one of them is
  first edition"). HE WAS RIGHT, AND THE FAULT WAS OURS: PSA's page says it (1ST EDITION in the variety, REV.FOIL after
  the name; CGC: the variant) and PriceCharting says the same in the card's [brackets] - but the scan index never read
  either. graded_site.scan_index gave a grader's name to a card when every slab on file with that name sat under that
  card, and wrote 0 ("several") as soon as ONE such slab sat under a second card. The slabs on file are the ones in
  PriceCharting's sale photos and Card Ladder's pictures, and 2.9% of them (6,553 of 228,079 on cards with three or more
  read) sit under a card whose other slabs say something else - a sale filed under the other printing. So 4,396 of 39,714
  names (11%: his "1 out of 10") read "several": the plain Shining Raichu because 1 slab with that name sits under
  Shining Raichu [1st Edition] beside 10 under Shining Raichu; the Rayquaza because PriceCharting lists that card twice
  ([Reverse Holo], 9 slabs, and [Stamped], 3). And a name whose only slab on file was a misfiled one went to the wrong
  card with no warning.
  WHAT DECIDES NOW: card-data tools/clingest/card_words.py (each Card Ladder ingest, after cert_match.py; its header has
  the rule in full) writes data/ids/card_words.csv - per grader's name, the card. (1) How a card's LISTING takes a name
  (fit_of, built on cardmatch.structure): agrees (every word accounted for) / spelling (only the name or set written
  another way) / unsure (words the checker cannot read: "SVI PC ETB", "CR ICE HOLO", "NO SET SYMBOL") / ANOTHER CARD -
  only where it is sure: another card number or language; the listing is the 1st Edition / Shadowless / reverse foil /
  Staff / Jumbo / Master Ball / Poke Ball printing and the name reads, in full, as a card without it; or the name says
  one of those and the listing does not (reverse foil, 1st Edition, Shadowless: where PriceCharting lists that printing
  apart). ANOTHER never gets the name, however many slabs sit under it. (2) A card CARRIES the names its listing agrees
  with, what most of its slabs say among the names not ruled out, and any other such name on two or more of its slabs; a
  single slab with a name of its own is a stray sale. (3) The name goes to the best fit among the cards that carry it and
  the other printings of those cards in PriceCharting's catalog whose listing "agrees" (so "Zygarde-Rev.Foil" finds
  Zygarde [Reverse Holo] although its one slab on file sits under the plain Zygarde). Equal fits: the one that carries
  it; else the one the grader's own words name (holo / foil / non-holo; the listing whose bracket words the name carries:
  "POKEMON CTR ETB" = [Pokemon Center]); else "several" with its candidates. NO COUNT OF SLABS DECIDES BETWEEN TWO CARDS
  (a "two slabs beat one" tie-break was built and taken out again: it gave Team Rocket's Tyranitar "Prerelease" to the
  [Staff] card). A name no card may take is not written: that slab reads "not a card in our data", not a card it is not.
  ON THE DATA OF 2026-12-21 (245,339 read slabs, 39,971 names): 38,358 names -> one card (the old rule 35,318), 486
  several (4,396), 1,127 not written. Against the old rule: 33,898 names keep their card, 3,884 of the "several" get one,
  268 MOVE to another card (40 + 34 read through: the printing the words say - REV.FOIL to [Reverse Holo], plain to
  plain, "Pokemon League" to [League Promo], "Poke Ball Reverse Holo" to [Poke Ball] where the old rule said [Master
  Ball]), 1,143 lose their card (their slabs sat under a listing that says another card: Japanese cards under English
  ones, other numbers, staff promos under the plain card, a Tiger Woods golf card under Koffing). Of the one-card names
  31,268 "agree" with the listing, 1,520 differ in spelling, 5,579 rest on the slabs alone ("unsure": 1,347 of them on
  one slab) - those are the weakest and are marked in the file (fit, slabs).
  THE SITE BUILD: graded_site.load_card_words + scan_index(..., table): words {key: card | 0}, amb {key: the candidates
  of a "several"}, "v": 2. THE CERTS FOLLOW THE NAMES: a cert whose page has been read goes to the card its words name
  (5,635 moved on the local run) and is left out when they name no card of ours (1,358); the slabs in PSA's list of
  similar sales on a page go to the card that page's words name. A cert with no page read stays where its sale was
  filed. No card_words.csv = the old rule (the build log says which). scans.match: THE WORDS COME FIRST (they came after
  the cert and PSA's similar sales): the name's card; a "several" name may be settled by this cert's own card or the
  similar sales only among its candidates; only a name the index does not know goes by the cert / the similar sales.
  scans._norm reads CGC's "Pok^mon" as pokemon (keep card_words.py's copy of the key alike). reads_tick: a new index
  matches every read again (its key made again) and sends on only the reads whose card changed - so the phone turns such
  a slab into its card by itself ("... changes the card of N read(s) on file" in the log). collector.scan_idx looks at
  the index's stamp every 5 minutes (a HEAD request; it was a download an hour) in a thread of its own after the first
  read. THE ORDER THAT MATTERS: card-data's card_words.csv first, then a site build (the Apply patch workflow does NOT
  start one for graded_site.py: Run workflow by hand), then the collector's next look. Tests: fast/t_words.py 23 (the
  index from a table, the certs, match's order, a new index), fast/t_fast.py 32, t_coll.py 15, t_fast2.py 2; wm/
  (scratch) holds the comparison of the old and new rule on the real data. LIVE 2026-12-21 07:58:41 UTC (card-data
  f095c08 at 07:35, the collector on 76eb5442 at 07:38, site build #321 started by hand at 07:37, its index stamped
  07:54:23Z): "the site's match index ... read - 242,869 certs, 38,844 names (486 fitting several cards)" and "the site's
  new match index changes the card of 24 read(s) on file", 20 minutes after the push with nothing done on the phone. On
  Brett's 283 scans on file (scan.bin, before -> after): a card 227 -> 249, several 21 -> 0, not in our data 17 -> 16
  (the World Championships deck Mew found its card), not Pokemon 17, no figures for the grade 1. The 24: the "several"
  ones (Shining Raichu 172654917 -> Shining Raichu #111 Neo Destiny; Rayquaza-Rev.Foil 159808076 -> Rayquaza [Reverse
  Holo] #26 Holon Phantoms; Base Set Alakazam / Charizard / Zapdos, the Legendary Collection reverse foils, Machoke and
  Hypno 1st Edition, Milotic C Pokemon League ...), the Mew, and TWO THAT HAD BEEN MATCHED TO THE WRONG PRINTING by the
  old rule's cert route and nobody had noticed: CGC 6135608044 (Wartortle 75/132 Secret Wonders, variant Reverse Holo)
  sat under the plain Wartortle #75 and PSA 56132349 (Reshiram & Charizard GX SM201, "Promo-Figure Collection") under
  the [Jumbo] card - both now under the card their words say. Every later Card Ladder ingest refreshes card_words.csv
  and every site build takes it. NOT DONE: showing a "several" slab's candidates on the phone to pick from; a note on
  the phone where a match rests on one slab alone.
- PRICECHARTING LOCKS THE PHOTOS OF COMPLETED SALES WITHOUT THE SUBSCRIPTION - THE PRICECHARTING TAB READS NO SLAB CERTS
  ANY MORE (found 2026-12-21 at the Card Ladder morning summary; three nights late). The November test "signed out, card
  pages carry every sold-listings table" was right about the TABLES (dates, titles, prices - the collector's sales
  record is not affected) and never looked at the photos: they are PriceCharting's "Time Warp", a subscriber feature.
  Since Brett's subscription ran out (~Dec 18) every `td.image img` of a sold listing is `/images/lock.gif` (20 x 20,
  title "Click to learn about TimeWarp", "Time Warp shows photos of completed sales") - seen WITHOUT a new page read:
  in the PriceCharting run tab, `fetch('/game/<id>', {cache: 'only-if-cached', mode: 'same-origin'})` answers from the
  browser's cache (ids of the last cards in S1.log): the page read 06:02 UTC Dec 21 had 31 of 31 photos locked, Brett
  signed in, no volume bars. pc_tab.js fetches that gif, finds no barcode and files the card as scanned with no certs:
  the nights of Dec 18, 19, 20 = 4,500 cards (492 selling without a Card Ladder page, 4,008 never-scanned $50+ cards;
  2,694 of them with sale photos), 0 certs; before the lock 1,000-1,250 of 1,500 cards gave certs a night
  (data/cardladder/matches: 1,750-3,300 PSA and 420-1,330 CGC codes a night on Dec 8-11). The sign in the timing file:
  a photo scan took 0.3 s (median) before and 0.03 s since; psa_certs / cgc_certs 0 on every pc row. (No run on the
  nights of Dec 11-17.) WHAT IT COSTS: no new PriceCharting-photo certs - so no Card Ladder page for a card that has
  none yet (new releases, cards that start selling: the cert lookup needs a cert), no new PC Cert rows; the 4,500 cards
  count as scanned (the selling ones are tried again after 14 days, the never-scanned ones not at all) and the site
  says "no match" for those with rows where "pending" is true. NOT AFFECTED: the Card Ladder tab's 900 re-reads a
  night, Card Ladder's own pictures and their certs (cl_certs.js), the scans' name table (card_words.csv), prices and
  sales. Brett was told (push + chat, 13:00 UTC) and asked: subscribe again, or leave the PriceCharting tab off. Until
  he answers the tab is held from the evening of Dec 21 (S1.run = false, the tab left as it is so the run key stays in
  it) - the night routine file has it. OFFERED, NOT DONE: voiding the three nights' empty scans (make_refresh.py and
  the site's "no match" status treating cards scanned on the nights of 2026-12-18..20 as not scanned); a guard in
  pc_tab.js that stops the tab when a page's photos are all the lock ("PriceCharting shows locks in place of the sale
  photos") instead of filing empty scans; the morning summary now also counts the pc rows' certs, so this cannot go
  unseen for three nights again. BRETT'S DECISION (15:10 UTC Dec 21): "I'll leave it off for now" (no subscription);
  "Let's still collect from price charting, but we don't need the image of the photo" - the collector's PriceCharting
  collection (prices, the sold-listings tables, the guide, the population; 2,267 new sales on file that day) goes on
  untouched, and the Chrome tab's photo scan is OFF: S1.run = false set ~15:16 UTC (the tab left as it is, key in it);
  the evening routine no longer restarts it. In Review he opens PriceCharting's page by its link and compares with
  Card Ladder's picture; the slab photos already saved stay. He also wants the 8 pm Card Ladder start to need no tap
  from him: it does not - the tab's loop is alive and waits for 8 pm by itself; the evening check only freshens it.
- WHAT STILL DOES NOT MATCH ON A SCAN, MEASURED (2026-12-21 afternoon, after Brett: "we have the exact same text read
  and compared to what we currently have ... you're saying that there's no matches for some of these. And this to me
  does not make any sense ... I want everything to be precisely matched, and I want this scans to be read as quickly as
  possible"). The scan IS his cert method: the scanned slab's PSA / CGC words are looked up among the words of the
  247,405 slabs whose cert pages are read (PriceCharting's sale photos + Card Ladder's pictures - the same certs that
  paired the two sites). HIS 283 SCANS ON FILE: 250 are our cards (one without figures for its grade, CGC 7.5 Lum
  Berry), 16 are Japanese / Korean / One Piece / Naruto, 17 are sports cards (certs on the test sheets that came off
  sale photos) - no English Pokemon slab is left unmatched. BY SALES (PSA / CGC sales of the last 30 days on cards
  whose slabs sell at $50+, card-data graded_sales): a PSA slab's card has a PSA name on file for 98.2% of sales
  (7,238 of 7,562 cards), a CGC slab's for 96.9% (3,393 of 3,591). THE REST, PSA: 180 cards (1.1% of sales) whose
  name is "several" or went to no card - special printings (Umbreon ex #60 "Surprise Box Exclusive" 64 sales a month,
  Mimikyu #75 "Paldean Fates ETB" 47, Dark Dragonite [Holo] #5, Surfing Pikachu #28, Mewtwo #3 "The First Movie");
  144 cards (0.7%) with no PSA slab read at all (new sets: 30th Celebration Lapras #131, 40 sales). The cert list is
  read (200,473 of 202,330), so reading more of it adds almost nothing: 2 of those cards have an unread cert waiting.
  TRIED AND NOT USED: giving a name that sits between two listings to the one most of its slabs are under, or to the
  one whose slabs agree on both sites - wrong too often on exactly these cards (card-data card_words.py's notes:
  Blissey #153, Umbreon ex #60, Ho-Oh #52 crossed). USED (card-data 1aa9bfc, 12 names: Pikachu #58 "Yellow Cheeks",
  Ho-Oh / Rapidash "Nintendo Power November", Dark Persian, Snorlax #51, the GX / Tag Team promos beside their
  [Jumbo], prerelease promos beside their [Staff]): a listing that is named in the grader's own words elsewhere does
  not also own the name without them; 486 -> 474 "several". The reader's files carry no PSA spec number (name, set,
  number, variety, year, grade, label, pop, estimate): with it a PSA slab could go spec -> Card Ladder page -> card
  with no words at all, also for a card no slab of which is read - a thing to ask the other chat for. SPEED, from the
  log: a slab reaches scans.csv 2-3 s after the phone sends it; the first read is back 13-15 s after the scan; then
  ONE READ EVERY ~1.9 s (the 49 slabs of 07:02 UTC: first 07:02:17, 47th 07:03:43, last 07:04:23) - the reader opens
  the cert pages one after another, so a table of 40 takes over a minute whatever this side does; a read is seen here
  4-7 s after the reader stamps it (its own save, then four git round trips of ours). Offered to Brett: the phone
  showing a "several" slab's two or three candidates to tap (and keeping his answer for that name); asking the other
  chat to read several certs at once and to save PSA's spec number.
- THE INVESTIGATION BEFORE THE NEXT BUILD (2026-12-21 evening; Brett: is the special printing not on PSA's / CGC's
  site? did the other chat drop text when it sped up? "all new cards from new sets ... need to be read"; "Before doing
  the build, please investigate, research, and bring me back what your plan is"). NOTHING BELOW IS BUILT except the
  one correction at the end; scratch scripts in the session's wm/ (lab1-5, gap1-6, repair, show1-2, newsets).
  (1) THE READER'S FILES (scan-results/scans, 859 files; cardladder/ the same shape): PSA = info {Brand/Title, Card
  Number, Category, Cert Number, Item Grade, Label Type, Reverse Cert/Barcode, Subject, Variety/Pedigree, Year}, other
  {Set Registry}, sales (PSA's five similar sales: cert, eBay lot, price), title, top {grade, estimate, pop, pop
  higher}, images, url - every line of PSA's page; the special printing IS there (Variety/Pedigree, and -HOLO /
  -REV.FOIL in the Subject). NO SPEC NUMBER (the page links to /spec/psa/<n>; Card Ladder's pages are psa-<spec>).
  CGC = info {Card Name, Card Number, Card Set, Cert #, Game, Grade, Grade Date, Language, Variant 1, and "Variant 2"
  / error lines when the page has them}, pop, images, url. THE OTHER CHAT DROPPED NO TEXT: since Dec 20 CGC's
  "images" is empty (it held the slab's two pictures; files went from ~680 to ~450 bytes) and "Grade Date" became
  "Grade Date (YYYY-MM-DD)" - neither is used for matching. WHAT IS DROPPED IS ON OUR SIDE: scans.parse_read, clcerts.py
  (cert_pages has no column for it) and card_words take CGC's Variant 1 ONLY. On Brett's own 20,421 CGC reads
  (certs/results.csv keeps "CGC Variant 2" / "CGC Error Type"): a second line on 23% (mostly "Holo"), and 43 names
  whose slabs differ in a real printing word there (Prerelease + Staff, Cosmos Holo against Galaxy Star Holo on the
  Aerodactyl prerelease, Red Cheeks, Error Illustrator against Corrected). TO DO: the second variant and the error
  line into the CGC name on both sides (the table and the scan), cert_pages re-read once for the new columns.
  (2) THE PAIRING IS WHERE A SPECIAL PRINTING GOES WRONG, NOT THE SCAN. Checked for every paired card with the name
  table: do the slabs pictured on its Card Ladder page say the card's own name (the name its LISTING takes)? PSA:
  14,904 of 16,631 cards yes (96% of PSA sales); 580 cards (66 confirmed, 514 review; 1.1% of sales) sit on ANOTHER of
  our cards' page - Blastoise [Shadowless] #2 on the unlimited Blastoise's page, Eevee [1st Edition] Jungle on the
  unlimited's, Chansey #3 Base Set on Base Set 2's (confirmed), Mewtwo GX #31 Hidden Fates on Battle Academy's
  (confirmed), Gengar #13 Expedition on the reverse foil's - so the row and the phone show the other printing's Card
  Ladder prices; 244 say a name left between cards, 114 a name given to no card, 789 have no picture cert read. CGC:
  5,598 yes, 168 another card's, 10,771 no CGC picture cert read. Both graders together: 910 cards (5.5% of the
  paired, 1.9% of graded sales; 785 review, 125 confirmed); for 667 the true owner is already on that same page (751
  pages are paired with two or more of our cards), for 168 the owner has no page and would get this one; 781 of the
  910 have one of their OWN certs on file to look their right page up (Card Ladder's cert lookup), 25 have it on file
  already. AT THE REAL SHOW (Dec 20, 88 slabs: 83 PSA, 5 CGC; scans.csv at card-data 611232d): 80 are our cards now
  (6 of them read "several" on the day), 6 are Japanese / Korean Pokemon (not carried), 1 Naruto, 1 Topsun; of the 80,
  79 sit on a verified page and 1 (Tyranitar #17 Mysterious Treasures PSA 8) on the reverse foil's page. Only 4 of the
  88 certs had ever been read by us, so answering from our own archive before the read comes is not worth building.
  (3) THE 477 NAMES BETWEEN LISTINGS, BY PAGE: for 141 (the busiest: Umbreon ex #60 and Umbreon ex [Stamped] #60 are
  both paired with matched-12761757, whose Card Ladder label is "Surprise Box Exclusive") every candidate shares ONE
  Card Ladder page - the Card Ladder figures are the same whichever listing; for 150 exactly one candidate's page has
  slabs that say the name (Eevee / Flareon / Sylveon / Espeon ex "Surprise Box Exclusive" -> the [Stamped] listing's
  page); 132 none; 49 no candidate has a page. So the page can settle about 290 of them; the rest (about 0.3% of
  sales) need a person looking at the card. Card Ladder's own label is PSA's description written out ("Full Art /",
  "Reverse Foil") - cert_match.same() calls it the same as PSA's words for only 81% of well-read names, so labels
  are not a ready key; the slabs pictured on the page are.
  (4) NEW SETS (cards whose slabs sell at $50+): 30th Celebration (Oct 2) 81 cards, 77 paired but only 35 on a PSA
  page (the rest on a CGC-only page: the pairing was found through a CGC slab, Card Ladder's page says hasMatches
  false) - PSA names for 40 of 79; Delta Reign (Nov 6) 18 cards, 2 paired; Ascended Heroes 54 of 71 paired. With
  PriceCharting's photos locked no new cert reaches us. SOURCES LEFT: Card Ladder's own sale records (every sale has
  the listing's picture link; cl_certs.js reads ONE picture a grade) for cards that have a page; eBay's official
  Browse API - a graded listing's conditionDescriptors carry Professional Grader 27501, Grade 27502 and the seller's
  Certification Number 27503 (optional free text; category 183454) - for cards with no page; the slabs Brett scans
  (each cert whose card has no verified page handed to the night's Card Ladder lookup); PSA's spec number from the
  reader (psa-<spec> IS the page); or PriceCharting's subscription back for a month.
  (5) SPEED: this side's hops are already lean (the phone waits 1 s, scans.csv 2-3 s with no fetch first, the reads
  four git round trips, the phone looks every 2 s) - 1.5-2 s more can come out alone. The big ones need the other
  chat: several cert pages at once (49 slabs: 2 min 20 s -> about 30 s), and a direct lane through the door (the
  reader takes new certs from, and posts each read to, an address of the door's; scans.csv and scan-results stay as
  the record and the check) - about 14 s -> 4 s a slab.
  THE ONE THING CHANGED TODAY (card-data 2c4dab7): three of the afternoon's 12 names were taken back - Ho-Oh #52 and
  Rapidash #51 "Nintendo Power November" (their cards' pages' slabs say POKEMON CENTER NY) and Kyogre #SM129
  "Prerelease" (its page's slabs say STAFF): the right listing, on the dearer printing's page. card_words now refuses
  to settle a name onto a listing whose page's slabs say other names and none says this one; 477 "several".
- THE PAGE CHECK, CGC'S SECOND LINE, THE TAP, THE DIRECT LANE (2026-12-21 evening; card-data de6f5d5, biotech-catelog
  34f9a546 + patches g96 and g97, phone app g37 / ssc-v58). Brett, after the plan: "Yeah, we can probably just forget the group
  that card ladder doesn't cover ... Build steps 1-3 and my speed trim? sure you can can do the tap screen" (so: no
  eBay lookups, no Card Ladder search - cards with no Card Ladder page stay without one).
  (1) THE PAGE CHECK (card-data tools/clingest/card_words.py, in every ingest after cert_match; data/ids/page_check.csv):
  for every paired card and grader, what the slabs PICTURED ON THE CARD'S CARD LADDER PAGE say (the top group of slabs
  naming one card; CGC by its first line) is looked up in the name table. Per grader: own / other:<card> (2+ slabs) /
  one slab / between / no card / tie / unread; per card: own / wrong page / mixed (one grader's slabs are another
  card's) / unsure / unread / "given the page". It runs in passes: a card on a wrong page stops counting that page's
  slabs as its own, until nothing changes (2 passes). First run, 16,631 paired cards: 15,449 own, 870 WRONG PAGE (109
  had been "confirmed", 760 "review"; about 1,579 PSA + CGC sales in 30 days), 48 mixed, 213 unsure, 51 unread. Of the
  870: 632 share the page with its real owner, 163 owners had no page (they are GIVEN it: status confirmed,
  confirmed_by "page check: the slabs pictured on ...", the Card Ladder columns copied; 153 given), 36 owners sit on
  another page. A wrong-page card gets card_ids.csv status "wrong_page" (note "page check (was <status>): ...") -
  not confirmed / likely / review, so the site, the forecast, pp_match and the queue drop its Card Ladder side by
  themselves; recomputed every run and taken back when the page's slabs change. cert_match.load_cl_certs now counts
  a picture's cert for every card paired with the page that shows it.
  (2) THE NAME TABLE (same file, data/ids/card_words.csv; 41,459 grader names from 253,660 read slabs): how "page" (76:
  the listing whose own page's slabs say the name, every other tied listing verified on a different page), "shared"
  (72: tied listings on ONE Card Ladder page - column shares; the page's other grader's slabs name one of them, else
  a sharer that owns its own plain name the page does not show is out, else the confirmed pairing, then the lower
  id), "base" (9: a CGC name with a second line takes its first line's card unless a listing accounts for the second
  line better). 306 names still fit several listings: those are the tap's. CGC'S SECOND LINE: variety2 = Variant 2
  + Error Type (Brett's results.csv "CGC Variant 2" / "CGC Error Type"; cert_pages gets a variety2 column - clcerts.py
  reads the CGC files once more for it at its next daily run, 08:00 UTC, streaming, a month file at a time).
  (3) THE NIGHTLY LOOKUPS (make_refresh.py lookups()): up to 100 wrong-page cards a night that have a cert of their
  own (712 do; rank 3,400,000+, most sales first) are handed to the Card Ladder tab as sealed hand-offs on the side
  channel -s1 - the format the PriceCharting tab uses ({sid, cards: [{pc, psa, cgc, r, again: 1, rej}]}; job "f": cert
  lookup, the rejected page left out) - no new code in the tab; tried again after 30 days when a lookup found no
  page. Wrong-page cards are not "known pages" and not on the PriceCharting list. First list: after 13:00 UTC Dec 22;
  refresh.json counts lookups / lookups_waiting; the morning summary counts their results in timing_<month>.csv.
  (4) THE SITE BUILD (graded_site.py load_page_check; graded_forecast._prep off=): a wrong-page card is cls "nomatch"
  with wp = [page, owner id, owner name] (CL Status tip: "The Card Ladder page that was found for this card ... is
  another card's"); a mixed card loses the off grader's Card Ladder lines (site rows, trend, forecast); an owner given
  a page takes the page's newest read (prof_page). scanidx.bin: the name key carries the second line; "shr" = {name:
  the other listings on the same page}; "v2" = {first-line name: every card a second line there may be} (23 names).
  (5) THE COLLECTOR (scans.py): match(rd, idx, picks) - the second line (wk2; one we have no slab of falls back to the
  first line, except where v2 says a second line tells cards apart: then "several" among those), shared pages (the
  table's listing, the others as alt, sh 1), and BRETT'S TAP: the phone sends signed {type 'npick', t, g, c, cid};
  pick() stores v["name_picks"][name key] = card (only a listing the name may be - tried with a match first; cid 0
  takes it back; 3,000 names kept), the reads with that name are matched again and re-sent (how 'pick'). compact()
  adds vr2, alt (up to 6), sh. The fast thread takes 'npick' off the door itself; SR_HOT_S 1 (it was 2).
  (6) THE PHONE (g36; g37 = the link row wraps, so the read's note and the button get lines of their own): a link row whose read says "several" with alt has "Choose the card (N)"; the pop-up ("Which
  card is it?") lists the listings with their Card Ladder / PriceCharting price for the slab's grade; a tap makes the
  slab that card at once (how 'pick'), patches the phone's copy of the read and sends npick; a card with alt shows a
  note on its sheet (shared page: "the Card Ladder price is the same whichever it is") with Choose. A slab is sent
  0.3 s after it is read, 1.5 s at the latest (1 s / 2.5 s before); the app looks for reads every second while a
  fresh scan waits (2 s before).
  (7) THE DIRECT LANE (door.py; the reader's chat asked for it): GET https://165-22-191-104.sslip.io/lane/next
  [?wait=N, N up to 25: a long poll] -> {"links": [...]} as in scans.csv, each handed out once; POST .../lane/read,
  body = the read's JSON, header X-Filename = its file name in scan-results/scans (psa|cgc_<cert>_<ms>.json) ->
  {"ok": true} (a repeat too); both need the header X-Lane-Key; 404 while there is no key (the lane is off), 401 wrong
  key, 405 HEAD, 413 over 256 KB, 400 a bad name or JSON. The key lives in the door's home as lane.key (0600) and is
  made / shown ONLY by Brett in the droplet's console: `sudo -u collector python3
  /opt/pokemon-collector/repo/door.py --lane-key` - it passes through no chat and no log; he stores the two
  addresses, the header name and the key as secrets in the reader's repo. scans.py: record() writes each new link
  into the door's lane/links (lane_put), reads_tick() takes lane/reads every half second (lane_take: the same
  parse_read, the same "at"; the file name is remembered so the GitHub copy is not fetched again); the door sweeps
  links after 10 minutes and reads after an hour. scan-results stays the backup and the record. parse_read keeps a
  PSA read's "spec" when the reader attaches it (not used yet).
  Tests (stand-ins; never the real collector): $S/fast t_lane 32, t_match2 19, t_clc 9, t_fast 32, t_fast2, t_coll
  15, t_mux 11 (a killed run leaves its sshd on the port: the next run then fails on the host key - kill it first),
  t_words, t_sidx; fraud/site g96_t1 (the tap, the speeds: 27) and g96_t2 (the tip: 6); card-data: the chain run
  twice, byte-identical. OPEN: the 306 "several" names (the tap), 2 names that wait for the cert pages' second line,
  PSA's spec number and CGC's data answer (the reader's chat decides how they arrive), the lane's key (Brett).
  LIVE 2026-12-21 21:03-21:10 UTC: the collector restarted on the new code at 21:03:18 ("the direct lane is off (no key
  yet: door.py --lane-key)"; scan-results every 1 s); the door answers 405 to a HEAD on /lane/next (the new door) and
  404 to the lane without a key; site build #325 (12 min): scanidx.bin of 21:07 - 244,049 certs, 40,200 names, 306
  fitting several (477 that afternoon), 72 shared, 23 second-line splits; graded.bin - 821 listed cards on another
  card's page (cls nomatch, none of them on Forecasting); the app's files g36 / ssc-v57, then g37 / ssc-v58 with g97.
  The collector keeps its hourly look for the site's index, so it matched on the old index until about 22:04.
  THE READER'S SIDE, AS ITS CHAT REPORTED IT AND AS CHECKED IN scan-results/scans (2026-12-21 ~21:45 UTC): (a) a PSA
  read carries "spec" (text) since 19:50 UTC - psa_179660423 -> 17428715 = Card Ladder psa-17428715 (Jirachi ex #155,
  30th Celebration), psa_172984922 -> 2671116 = matched-2671116 (Professor Elm's Lecture #213): the spec IS the page's
  number; parse_read keeps it. (b) a CGC read may carry "data" {links, pictures, attributes, scripts}, ~4,900
  characters (cgc_6148294013 at 20:25 UTC): CGC'S CARD NUMBER IS THE populationID OF THE PAGE'S population-report
  LINK (/population-report/tcg/.../?populationID=491799; also ng-init=$popctrl.init('00491799', ...)) = card_ids.csv
  cgc_id / cl_cgc_profile_id cgc-491799 (Gardevoir EX #116 Steam Siege). The reader was asked to trim "data" to the
  population-report links alone. parse_read ignores "data" today. (c) the reader's lane: secrets LANE_LINKS_URL,
  LANE_READS_URL, LANE_HEADER, LANE_SECRET in the reader's repo; one request open at a time with ?wait=25; one POST a
  read with X-Filename before its GitHub save, 4 s, no retry; any failure or redirect = lane off, one try every 5
  minutes; it takes a link only when it equals the one in scans.csv character for character (the lane hands out
  scans.link(): PSA .../cert/<n>/psa, CGC .../certlookup/<n>/). NOT BUILT, OFFERED TO BRETT: matching by these numbers
  (index maps spec -> card and CGC number -> card where the number names one card whose page passed the page check;
  the name still comes first; the number picks among a name's listings, matches a wording never seen, and a
  disagreement between name and number is asked on the phone, never guessed). Measured on the 306 open names: in 137
  (94 PSA, 43 CGC) at least one listing has a number of its own; in 163 none has (no Card Ladder page at all); 6 mixed.
  THE LANE IS ON (2026-12-21 21:55 UTC): Brett made the key on the droplet and stored the four secrets; the reader's
  first request to /lane/next got 200, and from outside both lane addresses answer 401 without the key (404 before).
  No link or read had gone over it yet - the first real scan shows in collector.log as "...; N put in the direct
  lane" and "N new read(s) by the direct lane - saved X s ago". The reader posts reads in the order they finish, skips
  one that waited over 15 s (GitHub has it), rests 30 s on a 429 and 5 minutes on any other failure; its "data" is
  trimmed to {"links": [the population-report links]} since 21:55 UTC. It was told the door's ration is a BURST of
  240 posts (600 requests) per address refilled at 2 (10) a second - not a ceiling of 2 a second - so it may drop its
  0.55 s spacing between posts.
- THE GRADERS' OWN CARD NUMBERS CHECK EVERY MATCH (2026-12-21 night; biotech-catelog c5894a3d + patch g98, phone app g38
  / ssc-v59). Brett, after an explanation with the Jirachi ex #155 he had scanned (cert 179660423 = that one slab; spec
  17428715 = every PSA slab of that card, and Card Ladder's page is psa-17428715): "Build it."
  THE DATA: PSA's spec is rd["spec"] (the reader's "spec"); CGC's number is rd["pid"] = the populationID of the cert
  page's population-report link, which the reader attaches as "data": {"links": [...]} (trimmed to those links since
  21:55 UTC; the first, 4,900-character form is read too). graded_site.number_maps(cd) puts "spec" {PSA spec: card} and
  "pop" {CGC number: card} into scanidx.bin (v 3) from card_ids.csv psa_spec / cgc_id - ONLY for a paired card whose
  page check verdict is own / given the page / mixed AND whose slabs of that grader on the page say "own" or are
  unread; a number that listings on one page share -> the list (confirmed pairing first, then the lower id). 15,324
  PSA specs and 5,719 CGC numbers, 75 shared.
  THE RULE (scans.match; the name still comes first): the number agrees with the name's card or a listing on its page
  -> m["nu"] 1, a second proof; the number names one of the listings a name fits, or is all there is for a wording
  never seen -> that card, how 'spec', nu 2 (it beats a remembered tap and the cert's filing); the number names ANOTHER
  card than the name -> nothing is guessed: why 'several', alt = both, nu 3, and neither the cert's filing nor PSA's
  similar sales decide; a tap then settles it for the name (how 'pick', nu stays 3). compact() sends nu; a read parsed
  before gets its pid on the next restart (same "at", pid differs -> replaced); a new index re-matches and logs "N
  read(s) on file carry the grader's own card number - a agree, b found, c name another card, d not in the index";
  new reads log "the grader's own card number on N of these M read(s) ...".
  WHAT IT DOES NOT DO - AND WHAT BRETT WAS TOLD WRONGLY FIRST: he was told the number would settle 137 of the 306
  names that fit several listings (names where at least one listing has a number on file). It settles almost none:
  where a name's listing has a page, that page's slabs carry the very name, so the page check left it open ("between")
  and it is not in the maps. Letting such a page's number choose its paired listing was tried on the 141,298 slabs
  pictured on our cards' pages that have a read cert page ($S/num sim.py, sim2.py): it settled 701 slabs - "MEWTWO ...
  THE FIRST MOVIE" rightly onto Mewtwo #3 (not the Inverted Stamp Error), but "HO-OH ... NINTENDO POWER NOVEMBER" onto
  Ho-oh [Pokemon Center NY] and "BULBASAUR ... BEST BUY EXCLUSIVE" onto the plain Bulbasaur #1. The number says which
  PAGE a slab is, never which of two listings a page belongs to - that pairing is the open question there, so those
  names stay with the tap (Brett: "I don't want to guess match"). What would settle them is the name table knowing
  that BEST BUY EXCLUSIVE = [Stamped], PIN COLLECTION = [Cosmos Holo] and the like (card_words / cardmatch), or
  Brett's taps fed back into the pairing - neither built. The same trial with the shipped rule: 139,794 slabs agree,
  51 differ (mostly sale pictures that show another card), 28 "found" (all pictures of another item) - on real scans
  the number is the slab's own, so both should be rarer.
  THE PHONE (g38): readsApply keeps sl.nu; a card's sheet says "✓ The name and PSA's own card number both point to
  this card." (nu 1) or "✓ Matched by PSA's own card number for this card." (nu 2) - #sh-nu, only for a card the read
  set; a link row with nu 3 says "the name on the slab and the grader's own card number point to different cards -
  choose the one in your hand" with Choose the card (N); the pop-up says nothing is assumed; after the tap the sheet
  keeps "You chose this listing. The slab's name and the grader's own card number point to different listings."
  Tests: $S/fast t_num 33 (new), t_match2 19, t_fast 32, t_coll 15, t_mux 11, t_lane 32, t_clc 9, t_words (the index
  is v 3 now), t_sidx; fraud/site g98_t1 36; tonight's three real reads agree (nu 1) on the locally built index.
  LATER, NOT BUILT: cert_pages does not keep "spec" / the CGC number of the cardladder list's reads yet (the files in
  scan-results/cardladder hold them from the list's next run): with them every PICTURED slab's own number is known,
  which would test the page check directly; a slab whose number is unknown but whose name's card has ANOTHER number
  is not flagged (PSA has two specs for some cards).
  LIVE 2026-12-21 22:32-22:43 UTC: the collector restarted at 22:32:08 (its log now says "the direct lane is on"); site
  build #327 -> scanidx.bin of 22:39:52Z, v 3, 15,324 spec + 5,719 pop numbers; app files g38 / ssc-v59; scan.bin of
  22:42:41: the three reads on file that carry a number (Jirachi ex 179660423, Professor Elm's Lecture 172984922,
  Gardevoir EX 6148294013) all read nu 1. The reader dropped its spacing at 22:08 UTC (up to 8 posts at once).
  THE LANE'S FIRST REAL TEST (Brett, 2026-12-21 22:52-22:54 UTC, from the 25-page PDF; "I read like 50 in a minute, and
  I read 8 in 15 seconds, so I think we're good"): 53 new slabs (29 PSA, 24 CGC), every link put in the direct lane,
  every read back BY the lane (none first seen in scan-results), each "saved 0-1 s ago" when the collector took it.
  Run 1: 45 slabs scanned in 41 s - all 45 read 80 s after the first link (39 s after the last); a slab took a
  median 20 s (PSA 29 s, CGC 16 s; 9 in 10 within 42 s, the slowest 55 s) - the reader's twelve browsers were the
  queue. Run 2: 8 slabs sent together - all read within 12 s (7-11 s each). (Measured as the read's save time minus
  the time its link was written to scans.csv less 2 s.) Before the lane the reader's chat had measured 49 slabs in 2
  min 20 s, and at the show Brett waited about 90 s. 52 of the 53 matched by their words, 46 of them with the
  grader's number agreeing (nu 1), none disagreeing; 3 PSA reads came without pictures. THE ONE NOT MATCHED ("on
  table 11, there was one slab that didn't get read properly"): CGC 6225384100, "Arcanine G | Supreme Victors |
  15/147 | Pokémon League" - why 'several' among Arcanine G #15 (1287062), [Crosshatch Pokemon League] #15 (7465399)
  and [Holo] #15 (13016621): the phone shows Choose the card (3). Its CGC number is the Crosshatch listing's page,
  which the page check left "between" - the case the number is deliberately not used for; "Pokémon League" =
  [Crosshatch Pokemon League] is the kind of pair the offered equivalence list would settle.

- **THE WORDS SETTLE 69 MORE NAMES LEFT BETWEEN LISTINGS; HOW FAR THE MATCHING CAN BE TRUSTED (2026-12-21 night).**
  Brett, after his 53-slab test left one slab unnamed (CGC 6225384100 "Arcanine G | Supreme Victors | 15/147 | Pokémon
  League", between the plain card, [Holo] and [Crosshatch Pokemon League]): "Solve it. Do whatever you think is best.
  Tell me after you're done. Tell me like how good the matching is and like if I can trust it. Because when I go and
  see a card, I need to be able to trust that we successfully matched". All 306 "several" names were read by eye
  first (scratch: sev/several.txt), then card-data tools/clingest/card_words.py got settle() and reads_of() (commit
  8c6482d; their docstrings hold the rules). Each reading is a statement about the WORDS on the label and on the
  listings, never a count of slabs and never "the plain one by default", in this order: (1) the year in a listing's
  set name against the label's year ("WORLD CHAMP-EEVEELUTIONS" 2006 is World Championships 2006, not 2007;
  McDonald's 2015 not 2019; Celebrations 2021 not the World Championships 2011 deck; Topps TV 1999 not 2000); (2) a
  letter after the number (SM103a, 105a, 75a); (3) NAMED: the name carries every bracket word that says WHICH
  printing of exactly one listing and no other printing of the card in the catalog has such words carried ("Pokémon
  League" = [Crosshatch Pokemon League], "BURGER KING COLL.2008" = [Burger King], "Double" Holo = [Double Holo
  Error], DITTO = [Ditto], TOP 16 = [Top Sixteen], "Pokémon Center New York" = [Pokemon Center NY], [2026 Pokemon
  Day] on a 2026 label); two listings named: the one whose words include the other's (SEMI-FINALIST is not
  [Finalist]), or the set the label names; (4) PRODUCT: the product name TCGplayer gives a listing (PriceCharting's
  own tcg-id link + card-data data/tcgplayer/details.csv; a TCGplayer product tied to two listings says nothing) says
  what the label says, both ways ("BEST BUY EXCLUSIVE" = the [Stamped] listing TCGplayer calls "(Best Buy
  Exclusive)"; PSA's "PRERELEASE" = the one it calls "(Prerelease)"); (5) the finish where every word is read
  (PSA's "-FOIL" is [Foil], not [Rainbow Foil]; no finish on a PSA label = the listing without one); (6) PSA only:
  the other listing is the error / Jumbo / Staff printing, the label says nothing of it, and the card has no third
  printing. THE VOCABULARY BEHIND (5) AND (6), measured on the names already given: PSA writes RAINBOW on 202 of 205
  names of rainbow foils, JUMBO on 106 of 108 names of jumbo cards, STAFF / STF. / SF. on all 207 of staff cards;
  "SER.1 CHARACTER CARDS-FOIL" exists beside "SER. 1 CHARACTER CARDS". TWO THINGS CAUGHT WHILE TRYING THE RULES
  OFFLINE: "Championships" must not carry [Champion] (a bracket word is carried by the SAME word, a SHORTER one - PSA
  shortens, a listing never does -, or one with an ending; the card's own name is not asked), and a plain "the
  label's set agrees" rule was wrong (PSA's "DRAGON-SCRYE" Bagon is the Scrye promo PriceCharting spells [Scyre], not
  the Dragon set's Bagon; "RETAIL PURCHASE BONUS" is not the plain card) - the set only decides between listings
  whose brackets say the same thing. CGC WITHOUT A SECOND LINE: a read from before the reader kept CGC's "Variant 2"
  may have lost a Staff / Holo / error there, so for such names only readings that find a word ON the label count;
  the collector's 08:00 UTC re-read of the CGC pages (variety2) will split those names by itself.
  RESULT (the ingest's whole chain, run twice, identical files): 306 several -> 237 (the names of ~550 of the 1,916
  slabs that sat under them); 39,968 of 40,205 names go to one card. Because a name now belongs to the right
  listing, the page check found 38 more cards on another card's page (870 -> 908: the plain Bulbasaur #1 of 151 was
  paired with the Best Buy stamped card's Card Ladder page, Espeon #86 likewise, Kingdra [Prerelease Staff] with the
  plain prerelease's, Champions Festival [Champion] XY27 with the Staff card's, ten Topps foil / plain / rainbow
  pairs, seven [Jumbo] listings sitting on the regular promo's page) and gave 11 more pages to their owners (164).
  Site build #328 started by hand (Chrome route) carried the table to the phone. LIVE 23:50 UTC: the index of
  23:43:39Z (40,205 names, 237 between listings, 15,354 PSA and 5,724 CGC numbers); the Arcanine G read turned
  into card 7465399 ([Crosshatch Pokemon League]) by itself, its name and CGC's own number agreeing (nu 1) - all 53
  slabs of the test named, 47 of them proved twice.
  WHAT IS STILL "SEVERAL" (237, the phone asks and remembers the tap): a product on the label (a tin, a blister, a
  collection box) against a look in the brackets ([Cosmos Holo], [Stamped], [Cracked Ice], [Holo]) where TCGplayer's
  name does not say the product either - most of them; CGC names without a second line (Prerelease that may be the
  Staff copy, World Championships promos); cards PriceCharting lists twice with nothing between them (#286 and
  #SWSH286); CGC's "First Print" Topps cards; PSA abbreviations nobody can read for sure ("ANIM.S.3
  ORNG.ISLNDS.-FL.", "DEX-CRSHTCH-1ST PL."). Do not settle these by counts (tried before: wrong too often).
  HOW GOOD THE MATCHING IS (told to Brett the same night, figures of this build): three links. (a) slab -> the
  grader's own words and number: read off PSA's / CGC's page, exact. (b) words / number -> our card: 99.4% of the
  40,205 names on file go to one card; 34,057 of them (85%, and 85% of the slabs) word for word, 5,911 with words on
  the label the listing does not explain (a product name, an abbreviation) - given because the slabs with that name
  sit under that one card, 1,355 of those on a single slab (the weakest: "PROMO-TSAREENA GX BOX" given to the
  [Jumbo] listing on one sale picture); the grader's own number is the second, independent proof (PSA spec = the
  Card Ladder page's spec; in the index for 15,324 PSA and 5,719 CGC numbers) - in his test 46 of 53 slabs showed
  it (the phone's ✓ line), 6 were by name alone, 1 asked, none disagreed. (c) Card Ladder page <-> PriceCharting
  listing: the page check - 15,441 own, 908 wrong page (no Card Ladder figures shown until the night's cert lookup
  finds the real page), 164 given the page, 48 mixed, 183 unsure, 51 unread. THE RULE OF THUMB GIVEN TO BRETT: the ✓
  line = name and the grader's number both point to the card: trust it; no ✓ = by name alone: right in nearly every
  case, glance at the picture when the label has a product name; "Choose the card" = it is not known and nothing is
  assumed. STILL OPEN ON THE READER'S SIDE: 5 of the test's 29 PSA reads came with no "spec" at all (certs 131614404,
  82151304, 170322516, 54639020, 151970973 - each file says "This cert does not appear in any sets."), so those
  could not be proved twice; Brett was given the question for the reader's chat. NOT BUILT (offered): a label on the
  phone for name-only matches whose words were not all read.

- **HISTORY'S FORECASTING REPLAY WENT INTO "HOW THE MODEL DID" (2026-12-22, g99; phone app g39 / ssc-v60).** Brett:
  "having the history and forecasting replay is a little bit redundant. I wonder if we should remove the forecasting
  replay ... there are some components that we should probably transfer ... the slabs with a buyer at or above their
  price. And your slabs together checked ... we should just specify the number of months ... 82 out of 100 months
  profited"; the middle slab: "you can move that over too". GRADED ONLY: raw History keeps its own Replay (raw
  Forecasting has no such box). (1) History (#fhg) has three windows, rec / sc / sl, and opens on Recorded Purchases (a
  stored 'rp' counts as 'rec'); #fhg-rp, #fhg-cards, #fhg-note, tables.fhg, fhgCards, fhgRowsData, fhgNote, fhgPaint and
  the help fhg_replay are gone. (2) THE RUN STAYS in graded_fh.js: graded_hist.bin -> FHG.doc (also read by Pre-Sales
  Spotcheck and the cards' months), fhgRows / fhgCell / fhgRun -> FHG.cells, fhgRow / fhgDetail; only fcgCheckPaint
  draws it now. (3) The box (#fcg-check, FCK, fckStats) in two groups. "Your slabs together, month by month": Your
  slabs together, checked = months with a result whose average basket made money ("20 of 24 months profited"; under it
  the share of all baskets, 200 a month, beside the plan's chance) / Predicted -> actual / Months at or above their low
  end. "The slabs, one by one": Chance of profit, checked / The middle slab, checked / Slabs at or above their own low
  end / Slabs with a buyer at or above their price. The figures are the Replay's own (g99_t1.js holds the old
  arithmetic against the new boxes). (4) The last N months has no cap at 60: FCK.n = 'all' (the All N button, or a
  number past the file) grows with the file; the month list sorts by its columns; its words wrap so Predicted and
  Actual both fit beside the pane; closed, the line beside the name shows only while the run on file is this plan's.
  (5) The phone's card (hmdRun / hmdHtml) has the same two groups and boxes, and the test holds the two equal on one
  plan. WHY MONTHS BEAT SLABS (asked by Brett, in the ?): winners average +35%, losers -9.5% (2-month hold, his
  settings of that day: 26 months with a result, 22 in which practically every basket profited, 3 in which none did,
  1 between; 83% of slabs win in a winning month, 38% in a losing one).
- **IS A SLAB FOUND ON EBAY BY ITS CERT NUMBER? THE TRIAL (2026-12-22, cert_trial() in collector.py; nothing on the
  phone is built).** Brett wants on a slab's sheet whether that cert is on eBay, with store, asking price and link - to
  catch a vendor who denies having a store, and to buy at the price he asks there - "automatic for every scan", by the
  cert, not by a store name. Run 1 read the item specifics (the wrong place). RUN 2 (01:07-01:29 UTC; 120 graded
  Pokemon listings, $50-$5,000, US; PSA and CGC, half newly listed, half in eBay's own order): eBay keeps the number in
  the CONDITION DESCRIPTORS ("Certification Number", beside "Professional Grader" and "Grade") - 99 of 120 listings
  carry it (PSA 55 of 60, CGC 44 of 60). A SEARCH FOR THE NUMBER BRINGS THE LISTING BACK ON 44 OF THOSE 99: 33 plainly,
  11 more with searchInDescription (17 also wrote it in the description). PSA 27 of 55, CGC 17 of 44; newly listed 21
  of 55, eBay's own order 23 of 44. So of the slabs that ARE on eBay, the cert search alone finds about 37% (44 of
  120). A hit is alone in 27 of 33 plain hits (up to 12 listings came back: compare the number before showing one). The
  item-specific filter is ignored (37.9 million back). getItem shows the number on 99 of 120, so THE SURE ROUTE is: search
  the card and grade, open its listings (a call each), compare the numbers - too dear for every scan (a busy card has
  hundreds of copies, and the collector's own work uses nearly all of the day's 5,000 calls), right for one slab on a tap. Proposed to Brett:
  the cert search automatic on every scan and typed cert, "Look harder" on a tap; a miss says "not found by cert", never
  "not on eBay". Also told him: 14.1% is the SELLER's fee (a $200 ask leaves him about $167 after fee and shipping), not
  a tax a buyer pays; TCGplayer has no cert to search. He dropped the "last sold" line (vendors do not buy on eBay).
  PSA READS WITHOUT A SPEC: the reader's chat confirmed that a cert "not in any set" has no spec number on its page
  (nothing to fix there). OFFERED, NOT BUILT: the ✓ from PSA's list of similar sales (another slab of the same card
  already on file under the card) - it would cover three of the five test slabs.
- **THE CERT TRIAL, RUN 3, AND WHETHER ANYTHING ELSE FINDS A LISTING BY ITS CERT (2026-12-22 02:20-02:31 UTC,
  cert_trial3() in collector.py; still nothing built on the phone).** Brett: "Is the look harder 4 and 10, or is the
  automatic 4 and 10? ... Are you sure there's no other means to find this? Maybe someone has already created a website
  with a better search feature ... investigate, research, and confirm that there's no other way to improve it."
  ANSWERED: the AUTOMATIC cert search is the 4 in 10; Look harder is the other. LOOKED AT AND RULED OUT (eBay's own
  documentation and the sites' own help pages, read that night): the Browse search's filters (29 of them: none on the
  grading details; the aspect filter is ignored, as run 2 measured); eBay's bulk tools - the Feed API (every listing of
  a category as a file) and getItems (20 listings a call) are "Limited Release", for approved partners only (eBay
  Partner Network account, an application with mock-ups, contracts; "acceptance ... is based on the proposed business
  model"), and the feed's record has no grading details anyway; PSA and CGC cert pages (the record only - eBay checks a
  seller's PSA number against PSA's database, one way); Alt (searches listings across marketplaces by card, $100+, no
  cert search), GoCollect (a cert lookup that shows the PAST sales it recorded of that very cert, CGC and PSA Pokemon -
  not live listings), Card Ladder / 130point (sales by card or title); web search engines hold only some of eBay's
  listing pages, days late (not measured). Nobody offers a search of live eBay listings by cert number: the number lives
  only in eBay's grading details and eBay opens that field to a search for no one. RUN 3 (36 graded listings: 4 or so of
  each of 10 sellers taken from the top of eBay's results - so bigger sellers; 19 PSA, 17 CGC; about 190 calls): a
  number in the grading details on 23 of 36. THE CERT SEARCH FOUND 14 OF 23 (10 plainly, 4 more with descriptions; the
  card category with every buying option added nothing) - with run 2, 58 of 122, about half. IT GOES BY SELLER: of 6
  sellers with 2+ numbered listings, every listing was found for 3, none for 2, some for 1 (of 8 sellers with any
  numbered listing, at least one found for 6). Age said nothing (20 of 23 were under 3 days old: 13 found). LOOK HARDER,
  MEASURED (card name + grader + grade searched, graded only, every buying option, 200 a page): the listing was in the
  first 200 results for 33 of 36, in the next 200 for 1, not there for 2; such a search returns a median of 332 listings
  (one in ten over 3,363, the most 31,625), and after keeping only the titles that carry the card's number a median of 15
  are left to read one by one (nine in ten under 62, the most 91; the listing itself was still among them for 28 of 30).
  TOGETHER: of 23 numbered listings the cert search found 14 and Look harder reached 8 of the 9 it missed - 22 of 23.
  Over both runs 122 of 156 graded listings state their number (78%); the rest can be found by no cert route. WHAT THIS
  CHANGES IN THE PROPOSAL (told to Brett, not built): a table is one vendor, and a hit names the seller - so after the
  first slab of a table is found (by the automatic search, or by one Look harder), read that seller's own graded
  listings (the sellers filter, 200 a call - the trial drew its sample with it) and match the table's other slabs
  there by card and grade, confirming each by its number (a call each); a listing of the same card and grade in that
  store with no number stated can be shown as "same card and grade in this store, no cert stated". Look harder costs
  about 15 calls a slab (sometimes 60+), so it stays on a tap; a show day needs calls set aside (the collector uses
  nearly all 5,000). CAVEATS: small samples; sellers from the top of eBay's results; the store step is not measured.
  RUN 4, THE TIMING (02:41 UTC, cert_trial4(), 46 calls in one step; Brett: "Before building, may you please share with
  me how long the hard search takes if I were to click that button?"): from the droplet a 200-result search takes 0.9 s
  (its next page 1.0 s); one listing read a median 0.43 s (0.37-0.52; 8 in a row 3.5 s); 16 listings read 4 at a time
  4.0 s, 8 at a time 2.7 s - eBay let 8 run at once, none of 40 reads failed; a cert number on 31 of the 40; the short
  form of a listing (fieldgroups=COMPACT) does NOT carry the number (0 of 4), so every read is a full one. LOOK HARDER
  THEREFORE, reading 8 at a time: a typical slab (15 listings) about 3.5 s on the server, a busy card (60+) about 12 s,
  the most seen (91) about 17 s - plus the trip to and from the phone (a second or two on the door's direct path, up to
  15 s more if it waited for the collector's 15-second tick: build it on the direct path); one at a time it would be
  7.5 / 29 / 41 s. Measured once, on one card, at 9:40 pm Eastern. Told to Brett: time is no reason to keep it on a tap -
  the calls are (about 17 a slab, sometimes 60-90, of 5,000 a day). CERT_TRIAL_RUN stays 4 (done, no more calls).
- **THE EBAY CHECK ON THE PHONE - THE DESIGN BRETT APPROVED (2026-12-22 ~03:10 UTC: "That works."). BUILT THE
  SAME NIGHT (g100, the next bullet); this was the build brief.** Measured facts behind it: the three bullets above (runs 2-4). Build exactly this, no more:
  (1) SHOW TAB: "Check eBay", three positions, OFF BY DEFAULT - Off (nothing is looked up or sent: tests and his printed
  test sheets, which carry real cert numbers, cost nothing) / Quick only / Quick + buys. Never for sample slabs or Test
  mode. Under it: "eBay lookups today: N of 1,500". (2) QUICK SEARCH, automatic for every real slab scanned or typed
  while the switch is on, once per cert per eBay day (the answer is kept; a re-scan costs nothing): Browse search
  q=<cert number> with buyingOptions:{FIXED_PRICE|AUCTION|BEST_OFFER}; on a miss once more with searchInDescription:true
  added. A search hit is NOT yet the slab (a hit returned up to 12 listings): read the listing (getItem) and show it only
  when its condition descriptor "Certification Number" (digits only) equals the cert. (3) LOOK HARDER: Browse search
  q="<card name, 3 words at most> <grader> <grade>", category 183454, conditionIds:{2750}, every buying option, 200 a
  page, 2 pages at most; keep the titles that carry the card's number (as a whole number among the title's digit groups;
  no number on the card = keep all); read at most 100 of them, 8 at a time, each in full (the COMPACT form has no cert
  number); stop at the listing whose Certification Number equals the cert. Answers: found (price, shipping, store,
  link, buying options) / "Not found by cert" among N listings read, K of them stating no number (NEVER "not on eBay") /
  "Checked the first 100 listings" when the cap cut it. It runs (a) on a tap of the button every slab's sheet has, and
  (b) by itself, once per slab, in position "Quick + buys" for a slab on the Buys list (the plan says buy; not marked
  bought) whose quick search found nothing. (4) THE CEILING: 1,500 lookups an eBay day (it turns at 08:00 UTC) for the
  phone's checks, counted on the collector; at the ceiling the automatic parts stop and the phone says so, the button
  still works. While the switch is on the collector leaves that room (the raw collection's optional work shrinks - Brett
  agreed earlier that graded work may take the raw collection's calls); eBay's 5,000 a day is never raised. (5) THE
  SHEET: one line - "On eBay: $ask (+ $shipping) - store NAME - open" with, under it, what the seller would keep at that
  ask (ask x (1 - 14.1%) - about $5 shipping; the 14.1% is the SELLER's fee, not a buyer's tax) and a "use as my price"
  button; a small "eBay" tag on a found slab in the table's list. Nothing else added: he asked for it not to look
  cluttered. (6) THE PATH: the request goes through the door's direct path as the scans do (not the 15-second tick),
  signed like every message; the answer comes back on the encrypted scan channel and is kept in scan.bin so a reopened
  app has it. Expect about 5 s for a typical Look harder, about 15 s for a busy card. (7) PRIVACY AND RULES: eBay's
  official API only; the public collector.log gets counts only - no store name, item number or cert number; nothing is
  bought, offered or messaged. (8) TESTS on a stand-in for eBay and for the door only - never a real seller check, scan
  or plan (fast/t_certtrial*.py show the stand-in). (9) HOUSEKEEPING: set CERT_TRIAL_RUN = 0; next patch g100, phone app
  g40 / sw.js ssc-v61; commit a module the collector imports before collector.py. LEFT OUT ON PURPOSE (offered, not in
  what he approved - ask before adding): reading the found seller's whole store to match the rest of that table; the
  eBay Partner application for the 20-listings-a-call lookup; anything for TCGplayer.
- **THE EBAY CHECK IS BUILT (2026-12-22, g100; phone app g40 / ssc-v61; cert_ebay.py on the collector).** As the brief
  above says; what to know beyond it. COLLECTOR: cert_ebay.py (its docstring has the messages) has its own three
  workers, eight reads at once and a sender every 0.4 s; scans.py's fast thread hands it every {type: 'ebay'} message
  (scans.EBAY = cert_ebay.take); the main loop skips that type before its req_t guard. sync() in fast_tick is the only
  place that touches the state: calls booked into state["calls"] / recent_calls, answers in vps.ebay_ck, scan.bin
  "ebay" {d, n, r}. room(): refill() reserves what is left of the 1,500 while the phone's switch is on and it was heard
  from in the last 6 hours (the phone repeats its mode every 2 h while open). The ceiling stops only asks with a = 1;
  a tap goes on until eBay itself has KEEP_LEFT 40 left. Answers go out on the door only (not ntfy.sh). Every call counts,
  failed ones too. PHONE: the block at the end of app.js (EB, ebTake, ebScan, ebAuto, ebAsk, ebBox, ebShowHtml),
  settings.ebay, localStorage ssc-ebay; a slab scanned while the switch was off is not checked later by itself (its sheet
  has the button once the switch is on); with the switch off the button is hidden and a kept answer still shows.
  The price button puts the ASK in as the vendor's price; an auction shows its bid and no button. SELF-TEST on real
  eBay listings at the first start (03:20 UTC, counts only): 8 listings that state their cert - quick found 6, Look
  harder 7, together 13 hits, all the very listing, none wrong, price + seller + link on all 13; quick 1.5 s (most
  4.3), Look harder 2.9 s (most 3.9), about 4 listings read. (SELFTEST = 1 is done; raise it to run again.) Not yet used
  by a real scan: at the next show look for the hourly "eBay check: ..." line. Tests: fast/t_ebck.py (stand-in eBay +
  a real local door), fraud/site/g100_t1.js. CERT_TRIAL_RUN = 0.
- **THE % UNDER STARTS AT 10% AND IS TAKEN OFF CARD LADDER'S VALUE (2026-12-22, g101; phone app g41 / ssc-v62).** Brett,
  back from a show: "Vendors sell at card shows instead of eBay to avoid the eBay buy tax ... The most generous of vendors
  will maybe sell at a maximum of 10% under ... change the mobile app and the website so that its default is 10% instead
  of 14.1% ... if I refresh the web page, then it should revert to 10%"; and "vendors sell at card ladder's value ...
  vendors don't know the median ... the whole 10% under thing ... it should be under card ladder's value for that card"
  (the model staying on the Card Ladder price "is okay"). BUILT: (1) DEFAULTS - website FCG_IN_DEFAULT disc / rdisc 10
  (only capital and hold survive a refresh, so it comes back to 10), body.html's boxes, the raw page's RFC_IN_DEFAULT 10
  too; phone DEFAULTS.under 10, a phone still at 14.1 moved once ('ssc-under10'; a number he chose stays). eBay's fee
  stays 14.1%: the two are no longer the same number, so a flat price now LOSES about 4%. (2) THE VALUE - the buy price
  = Card Ladder's value (website r[68], phone row[10]; the standard / CL price where there is none) x (1 - % under) -
  shipping. THE MODEL STAYS ON THE STANDARD PRICE: that buy price is put against it (website fcgUnderStd -> r.fcD, with
  r.fcDv = the % under the value and r.fcVal = the value; phone x.d with x.dv / x.val / x.onVal) and the chance, net and
  ROI are read there - so everything that used r.fcD / x.d (the basket, the order, the minimums, what Record Purchases
  and Record scans file: % under the standard price, the standard, the price paid) is unchanged, and History needs
  nothing. Recording: rec.d is under the value; a Yes keeps rec.val; a Yes from before (no rec.val) reads against its
  standard as it was. By hand (Kinds), "price at your ask or better" compares the % under the value. Shown: the pane's
  label "% Under Card Ladder's Value", "CLV $x" under each Buy price with both figures on hover, Recording's % box tip;
  on the phone "10.0% under CL value" under You pay and one line under the price box ("Card Ladder value $112 - $95.15
  is 19.7% under the CL price of $125 - the chance goes by that"). NOT CHANGED, AND SAID SO IN THE HELP: History's replay
  and How the model did buy at the % under each month's going price (the value's history starts 2026-10-29); the market
  box and the Kinds figures are for a slab whose value equals its price. WHAT IT DOES TO THE LIST (live data of
  2026-12-22, amber, 3 months, his filters 3 / 48 sales, 55% / 15%): the value is within 10% of the standard price on 48%
  of 4,635 busy lines (5% tails 0.69 and 1.25; under it on 60%; confidence 5 on 93%), so the slabs that qualify go from
  272 (14.1% under the price) / 248 (10% under the price) to 1,469 of 4,093 not-suspect lines - 1,111 of them with a
  value 10%+ under the recent sales; where the value is within 3% only 51 of 820 qualify. IS THAT REAL? card-data research
  E172 (notes/15): with a month's last sale standing in for the value, a fifth of the gap was news and four fifths noise
  (slope 0.17-0.20); bought 10% under the last sale and sold 3 months on, a last sale 13% under the median made a median
  +11% and money 68% of the time, 21% under +19% / 78%, within 3% +1% / 53%, 15% over -8% / 36%. So the site overstates
  such slabs by about a fifth of the gap. OFFERED TO BRETT, NOT BUILT: lean the going price a fifth toward the value
  (standard^0.8 x value^0.2; 1,469 -> 1,341 qualify); and chips on the phone's slab sheet that start under 10% (they
  are 10-20% now). The far ends (value under half or over twice the price) are mostly lines the price check already
  calls suspect. Tests: fraud/site/g101_t1.js (out101).
- THE CARDS TAB (g103 + g104, 2026-12-22; phone only: page/app/app.js "THE CARDS TAB" block, app.css, sw.js; phone app g43 /
  ssc-v64).
  Brett: "On the left of Tables, I would like to add an additional tab called Cards ... all of the cards that I could
  potentially buy in accordance to the parameters that I set in the Shows tab"; "as I wait for my scanner to scan, I can go to
  this cards tab and maybe type in a card that I see on the table"; "the option to add it to one of our specific tables";
  "towards the very top, I see a single image of what the card looks like"; "Don't change the review button at all". Approved
  from a clickable mock in the chat; built from a brief by Opus. Cards · Tables · Buys · Show; the app still opens on Tables.
  THE LIST: one row per card with a Card Ladder price at some grade, its priced grades as tags (green = could be bought), the
  best chance and the lowest price to pay. Could buy (default) / All cards, a grader and a grade select, a search. WITH WORDS
  TYPED every matching card is listed, buy or not (greyed, "not a buy"). The words go to name + set + number first and to
  Card Ladder's label only when they find nothing; "4/102" and "#215" are card numbers; "sabrinas" finds Sabrina's.
  Order: Show's Buy first on each card's best grade, then the rest by name. 60 rows at a time.
  COULD BUY = whyNot(calc(cardSlab(cid, gk))) === '': plan()'s tests in plan()'s order without what only a table decides (the
  money left, the most one slab may take, a slab's status). IF plan() GAINS A TEST, whyNot (and, for a plain reason, rowOut -
  the quick look at the row that spares most grades the pricing) MUST GAIN IT TOO: g103_t1.js holds every priced grade of the
  test data against plan() under seven settings.
  AND $50 TO $5,000 (g104, offBand / KBAND, as Show's Kinds and the website's Forecasting list): not in the mock. On the real
  data (10,165 cards with a price, 36,870 grades) 30 of the first 60 cards were slabs under $50 "to buy" for a dollar or two -
  their price less the shipping. The list and the ✓ keep to the range; a slab on a table is judged as before, and a card's
  sheet outside it says "Clears your minimums, but it is priced under $50".
  MEASURED ON THE REAL DATA: the list is built in 0.14 s in Chrome (0.04 s after a setting changes), a search takes 2 ms; a
  Card Ladder picture is 160 KB to 1.3 MB, about 340 KB as a rule, and may not be kept by the browser (max-age 0).
  THE LIST IS LEFT STANDING: render() on the Cards tab skips the redraw while cardsSig() is unchanged (a slab read during a
  recording must not reload pictures or take the keyboard) - anything new the list shows must go into cardsSig().
  A CARD'S SHEET is a slab's sheet for a slab on no table (UI.card, UI.cardSl; openSl() = the open slab or card, in place of
  S.slabs[UI.sheet]); saved nowhere, so its price box is a what-if. priceCard / pricesCard are shared with slabHtml.
  ADDED BY NAME (cardAddTo): a slab with cert '', byName 1, how 'name', the what-if price along. No cert: not in scans.csv, no
  cert page, no eBay box, left out of Record scans (it says how many); Record purchases takes it. From a table: "Add a card by
  name" (UI.cardAdd, a strip on Cards, back to the table at the new slab).
  ONE SLAB, NOT TWO (mergeNamed): a scanned slab with the same card and grade ON THE SAME TABLE takes the by-name one's price and
  status, once (tookName); not when the scanned one is already bought, declined or recorded; a second copy stays a second slab.
  Run after a read, a lookup, a card picked or confirmed, and at once when a card is added whose slab was scanned there already.
  THE PICTURE (picHtml, clImg = graded.js GR_CL_IMG): Card Ladder's one picture of the card, first on every known slab's and
  card's sheet, a tap makes it big. In the list a row's picture is asked for once the row has stood on the screen 0.18 s
  (IntersectionObserver; the browser's own lazy loading fetches screens ahead, and most of these pictures come in one size,
  the full one). One that fails is not asked for again for a minute.
  FIXED ON THE WAY (left over from g41, the % under the VALUE): the − / + buttons of a slab's price box and leaving the box went
  by the % under the CL price, so the number jumped where the two differ; a price above the value read "-4% under" (now "4%
  over"); "#SM158/none" lost its "/none".
  ASK BEFORE ADDING: a picture per grade, pictures on Tables' rows, saved filters, Cards in the sample show.
- CGC'S SECOND LINE ON THE OLD PAGES, AND THE CELEBRATIONS REPRINTS (2026-12-22). The 08:00 UTC re-read put the second line on
  17,787 of 71,269 CGC cert pages; the next ingest's name table: 40,440 names, 186 "several" (237 the night before), no card of
  the page check worse off - except that seven Classic Collection names ("Cleffa | Celebrations - Classic Coll. | 20/111 | Neo
  Genesis | Holo") had gone to the ORIGINAL card: the reprint carries the original's name and number, the checker takes the
  original's listing for the better fit, and one sale filed under it was enough. card_words.fit_of (card-data): a grader's SET
  that says Celebrations / 30th Celebration rules out every listing in another set. Found and fixed before any site build used
  that table. AFTER ANY CHANGE TO THE CERT PAGES OR THE NAME RULES compare card_words.csv with the version before: a name that
  kept its wording and changed its card is the thing to look at (10 of 40,000 that day, 8 of them wrong).
- THE GOING PRICE (2026-12-22, g105; phone app g44 / ssc-v65; card-data research E173, E174, notes/16 and 17). Brett, after the
  buy price moved to Card Ladder's value: "cards that have a super low card ladder value, but very high card ladder price is
  something that we could maybe exploit"; of the price check, "i would like to have it marked, but not kept out of buys"; "with 3
  sales seen, it can be off by 20% ... I could potentially purchase a card that is 20% overpriced"; "quick buttons we can use. 6,
  8, 10, 12, 14"; first "Please do not do the build yet ... devise the best plan", then, the plan explained with a dollar example
  (you pay off the value, the resale estimate comes from the Hodges-Lehmann price): "yes please build". FOUND (E174: 145,616
  line-months 2023-01..2026-07, the last sale of the month standing in for Card Ladder's value, a slab bought 10% under it and
  sold at the median of months t+2..t+4): the price check had been tested for a buy 14% under the PRICE; bought under the VALUE
  its lines were good buys when bought deep (outlay 35%+ under the price: 83-89% made money), but at the same depth a suspect
  does worse than a clean line and later sells about a tenth lower - far lower where a few high sales hold the price up. Three
  sales are not the weak spot (79% made money; the price was 20%+ too high in 17% of such buys - a too-high price is what makes
  a slab look a bargain - but the slab sold under 80% of the OUTLAY in 2.7%); the busiest lines (20+ sales a month) are: +9%
  typical, 62% made money. E173: with 3 sales the Hodges-Lehmann price misses by 4.7% typically and is 20%+ off in 5%; the last
  sale alone (what Card Ladder's value mostly is) by 8-9% and 17-20%.
  THE RULE, the same code on the site (graded_fc.js fcgGoing / fcgMark / fcgSusMark / fcgSus) and the phone (app.js goingOf /
  markOf / susMark / susOf / pkOut):
  - THE GOING PRICE = what a slab is assumed to sell for today. No mark: the price moved a quarter of the way to the value
    where the value is lower. A recent-sales-lower mark (any of nl l2 lb fl, and no high one): the same, then 8% off. A
    few-high-sales mark (any of an fh h2 ra rw): halfway - three quarters when the value is under 0.4 of the price - then 5%
    off. "Of the way" is on the ratio: price x (value / price) ^ w, w = 0.25 / 0.5 / 0.75. A value at or above the price moves
    nothing up; the 8% / 5% apply whatever the value. Any row with such a sign carries the mark, a one-sign "check" row too.
    Examples: price $125, value $100, no mark -> $118.22; $125 / $112 with a low mark -> $111.89, with a high mark -> $112.41;
    $100 / $30 with a high mark -> $38.51.
  - WHAT YOU PAY DOES NOT CHANGE (value x (1 - % under) - shipping). The Chance, the Net and the ROI are read against the
    going price: a row's fcGo, fcDg (the % the outlay is under it; outlay = std x (1 - fcD) = fcGo x (1 - fcDg)), fcMk ('' |
    'lo' | 'hi'); the phone's x.go, x.dg, x.mark. fcS / fcD (x.std / x.d: the price and the % under it) stay what Record
    Purchases, Record scans and the Spotcheck file. The baskets (fcgMonteCarlo / fcgBasket, the phone's basket and Slabs to buy)
    draw each pick at its going price; a pick without one (the raw tab's, History's) at its price as before.
  - A SUSPECT (tier 2) IS A RED TAG AND STAYS IN: listed on Forecasting, money on Recording, in the phone's buys and Cards list,
    in the Kinds pool. Only a suspect one of whose signs has no history to test (ak aw: copies unsold on eBay under the price;
    cr rl: the same cert / slab sold again for less) is KEPT OUT as every suspect was - the site's button beside Only Hits is
    "Kept out (n)" (it was "Suspect prices"), the phone's row tag "Kept out".
  - LOOKS FINE (the tag's pop-up on the site: FCG_OK in this browser; "Price looks fine - count it [as it is]" on the phone's
    sheet: sl.pkOk) counts the price as it is: no mark's cut (the quarter of the way stays), and back in if kept out. It is now
    offered on every row with a mark, not only on suspects; undone by itself on a new sign or a 15% move, or by the button
    ("Undo - mark it again"). A card's sheet on the Cards tab has no such button (nothing of it is saved).
  WHERE IT SHOWS. Site: "sells ~$X" under the standard price from 2% under it (a smaller step is in the tooltips only); the
  Buy / Net / Chance tooltips name the going price; tags suspect (red) / check (amber) / kept out / price ok / put back; the
  Standard Price ? has the rule, the Suspect prices ? ("Suspect prices and Kept out") the test. Phone: "Expected to sell for"
  in a slab's Prices card with the reason under it, the line under the vendor's price ("expected to sell for about $X (CL price
  $Y) - the chance goes by that"), " - suspect price" on a marked slab's row, a note on Buys counting the marked buys, and THE
  QUICK BUTTONS ARE 6, 8, 10, 12, 14% (one row of five). The month's list to the collector (fcgWatchList) sends the going
  price - what the slab is expected to sell at, so Sell check scores against that from the lines first listed after g105.
  NOT CHANGED: min sales 3 a month / 48 a year; the price band and the phone's $50-$5,000 are still on the PRICE, so a slab
  whose going price is under $50 can be listed (8 of 192 qualifying slabs on the test data); History's replay and How the model
  did (no past values or signs: they buy and sell at each month's price); the Kinds figures and the market box (a slab whose
  value equals its price).
  THE TEST (E174): now-rule 31,748 buys, +21.9% typical, 78.3% made money, 6.7% lost 20%+; suspects in at the price as it is
  36,933, +22.6%, 78.0%, 7.3%; the going price 28,697, +26.3%, 80.5%, 6.7% - better than the old rule in each of 2023-2026. Its
  limits, told to Brett: the last sale stood in for the value; the rule was chosen on the months it was tested on; a vendor who
  knows the recent sales may not sell at 10% under a low value, so fewer such slabs at a table than the list shows; the busiest
  lines stay the weak group. SEEN ON THE TEST DATA: the top of Most money is now slabs whose value is far under their price,
  and a line with three sales of $9.50, $14.28 and $1,700 (Grimsley's Move PSA 9: price $434.51, value $13) gets a going price
  of $29.69 - still twice its true worth; the sales minimums keep such lines out of the buys, the rule alone does not.
  TESTS: $S/fraud/site/g105_t1.js (49 checks: every Forecasting row against the rule written out again; tags, pop-up, Looks
  fine and undo, Kept out, the Kinds pool, the watch list, Recording; the phone against the website line by line on 2,194
  lines - going price, pay, chance, net, ROI; a slab of every case, its row, sheet, buttons, the Buys note, Record purchases,
  the Cards tab, the sample show); g101_t1 and g103_t1 brought in line with the rule (g103's picture check counts distinct
  pictures: a redraw after a settings change asks for the same ones again). Older suites: only the failures they had before,
  plus three checks that asserted the old rule (g92_t1's "nothing can be bought", g92_t2 / g93_t2's basket built without x.go).
  LIVE 19:15 UTC Dec 22 (the patch applied 19:01, commit 7a379fd1; checked from a Chrome tab on the real data): the phone's
  files are the tested ones (app.js blob 188edbe8, app.css 39779455, sw.js c24e6445); all 23,524 listed rows follow the rule
  written out again (going price, buy price, net); 3,802 rows tagged suspect are in the list, 287 are kept out - and the
  phone's data.bin holds the same 287 (its row[11] shapes all good; signs ak 5, aw 18, rl 753 among them). By minimums (55% /
  15% / 3 / 48, 10% under): at 3 months 1,481 buys before -> 1,461 now (241 suspects in, 261 of the old buys out, 40 kept
  out - as estimated), at 2 months 1,185 -> 1,101. Brett's own pane that day was BY HAND (3 kinds ticked, 2 months, $20,000):
  697 slabs qualify, 79 of them suspects that were kept out before - by hand the kind and the % under decide what qualifies,
  so there the going price only moves the Chance / Net / ROI shown and the buy order. NOT RUN ON A PHONE, and not in his
  Chrome's copy of the app either: that copy is locked and holds an old table of scans - unlocking it could send them to the
  collector. Next patch g106; next phone g45 / ssc-v66.

- A SALE WITHIN A WEEK, THE EBAY QUEUE, HOW MANY SLABS - RESEARCH ONLY, NOTHING BUILT (2026-12-22; card-data research E175,
  E176, E177, notes/18). Brett, of How the model did's "slabs with a buyer at or above their price 100% (7,459 of 7,489)
  within the hold": "I just find it hard to believe ... what I'm really looking for is a sale within a week ... if a card has a
  minimum of 3 sales per month, am I guaranteed to sell it within a week?"; he wants "how many cards are on eBay currently
  that are below our CL price that haven't sold, and for how long", and of the app's "recommended: at least 10" slabs: "it
  says so regardless of capital and regardless of the other parameters ... there's likely a formula that people use for
  stocks ... Please research and investigate". FOUND: (1) the 100% is a 2-3 month figure for SOME copy. With his minimums
  (3+ sales last month, 48+ a year) a buyer at or above the going price within 7 / 14 / 30 days: 3 sales in the month 42 / 63
  / 83%, 6-9 54 / 76 / 92%, 10-19 73 / 89 / 97%, 20-49 90 / 97 / 99%, 50+ 97%; two buyers within a week (one cheaper copy
  listed) 14 / 24 / 44 / 75 / 92%; listing 5% under adds about 6 points to the week, 10% under about 11; the price band makes
  no difference. Weighted by the day's lines: two slabs in three within a week, 93% within a month. (2) eBay (the sweep of Dec
  21, PSA $100-5,000 at his minimums): no copy at or under the going price on about 80% of lines (51% at 50+ sales a month);
  December's list: the 187 copies at or under the price still listed had been up a middle of 6 days, the copies above it 20
  days; how long the ones under the price took to SELL needs more weeks of the Sell check (3 sold so far). (3) The stock
  formula: basket variance = one position's x (rho + (1 - rho) / N) - capital is not in it, which is why 10 shows at every
  capital. On the going-price plan's past buys the month's share of a slab's result is 0.04-0.16, so spreading works:
  baskets that lost money 18% (1 slab), 8% (3), 4% (5), 1.2% (10), 0.2% (20). THE SITE'S 0.7 (FCG_RHO, E170) IS A
  CORRECTION FOR ROSY ODDS, NOT A MEASURED CO-MOVEMENT: with it "Chance your N slabs profit together" hardly moves with N.
  OFFERED, HIS CALL: a "buyer within a week" figure per slab (the table above + the copies listed under the price), Min
  sales last month as the lever (10 for about 3 in 4, 20 for 9 in 10; 48% and 22% of the lines at his minimums remain), the
  recommended-slabs line with what each number bought, the days-listed of the eBay copies. Also the same day (asked, no
  build): a CGC slab of a card whose Card Ladder page is PSA-only (9,310 of 16,795 matched cards - psa-<spec> pages carry
  no CGC sales; this is why a scanned CGC 9 Rayquaza #16 Holon Phantoms showed no trend) has no Card Ladder price; a nightly
  CGC-cert lookup to find those cards' CGC pages was offered and Brett declined ("I don't think it's necessary") - the model's
  CGC kinds are far under his minimums anyway (10% under, 3 months, amber: CGC newer eras 34% / -10.6%, older 50% / +0.5%).

- A BUYER WITHIN A WEEK, WITHIN A MONTH: THE PHONE'S "WILL IT SELL?" CARD (2026-12-22, g106; phone app g45, sw.js ssc-v66).
  Brett, of the research above (E175-E177): "Yeah, we could do within a week and then also within a month ... maybe show a mock";
  of the mock shown in chat (a slab's sheet with two figures, a Quick / Fair / Slow tag, the typical wait and a line on the
  eBay copies ahead): "we don't need to add the min chance of buyer within a week box to the plan. But yeah, I do like this,
  the way that you have it set up ... We'll add that to the mobile app. Please proceed." So: THE PHONE ONLY, no minimum box;
  the website keeps its two columns (Buyer within hold, eBay copies at or under) - offered again, not built.
  THE TABLE (graded_forecast.py: _month_ends, _wk_line inside _prep's loop, week_table -> P["wk"] -> doc.fc.wk in graded.bin
  and fc.wk in app/data.bin, graded_site.app_doc; +8 s in _prep, 3 KB): every month from 2022-01 in which a line had a price
  then (Pn: the middle of the month's sales, 3+, else of two or three months') of $50 or more and whose 60 days after the
  month's end are on file (the page was read that much later); one line per Card Ladder page and grade; the BUYERS = that
  line's sales at Pn or more in the 60 days after the month's end. Per case: how many within 7 days, within 30, and the day
  of the 1st .. 4th. By the line's sales in the month (WK_LM: 0, 1-2, 3, 4, 5, 6-9, 10-19, 20-49, 50+) and in the 12 months
  to it (WK_YR: under 12, 12-23, 24-47, 48-95, 96+): cells "<i>|<y>" = [cases, [share with 1 .. 4 buyers within a week x
  1000], [the same within a month], [the middle day of the k-th buyer, 61 = later or never]]; "<i>|*" = every year together.
  A cell under min_n 30 cases is not read: the nearest year group of the same month's sales, the lower one first (on the
  day only "no sales in the month, 96+ in the year", 5 cases). On 2026-12-22 (every matched card: 416,590 cases on 88,564
  lines), a first buyer within a week / within a month, and the middle wait: 3 sales in the month - 13% / 39% at under 12 a
  year, 20% / 56% at 12-23, 30% / 70% at 24-47, 40% / 81% (10 days) at 48-95, 47% / 86% at 96+; 6-9 sales - 51% / 90% (7
  days) at 48-95, 61% / 94% at 96+; 10-19 - 63% / 95% and 75% / 98%; 20-49 at 96+ - 91% / 99% (2 days); 50+ - 97% / 99%. The
  SECOND buyer (one copy ahead) for 6-9 sales at 48-95 a year: 21% / 75%, 16 days. They agree with E175, which pooled 48+
  a year and used the month's median where this uses Pn; the year's sales matter about as much as the month's, which the
  mock (month only) did not show.
  THE PHONE (page/app/app.js): sellCard(sl, x) follows pricesCard on a slab's sheet and on a card's (Cards tab); the Prices
  card lost its two rows "Buyer within N mo" and "eBay copies at or under" (sellKv, stOf gone; fc.st is still in data.bin
  for the website's column and for an app not yet updated). wkCell(fc, sales last month, sales a year) picks the cell;
  wkAhead(x) = the copies ahead: row[12][0], the copies listed on eBay at or under the slab's Card Ladder price at the
  collector's last sweep - NONE when the cheapest of them (row[12][2]) is above what the slab is expected to sell for
  (x.go, a marked or value-pulled slab); a slab the sweep does not follow (under $100, titles it cannot tell apart) is
  figured as if none were listed, and the card says so; wkOf reads buyer k + 1 (3 or more copies = the 4th, "read these as
  the best case"). The card: the tag (Quick = a week buyer in 70%+ of cases, Fair 40-69%, Slow under 40%), two tiles
  "Buyer within a week" / "Buyer within a month" with a bar each, "Typical wait about N days" (over 60 days when the
  middle case had none), the eBay line (wkAheadLine), and "Of N past months of lines like it: 6-9 Card Ladder sales in the
  month, 48-95 in the 12 months to it" (+ "the nearest group with enough cases" when another year group was read). Card
  data from before this build: "The week and month figures come with the next update of the card data on this phone." A
  sample slab has no card. WHAT IT IS NOT (told to Brett): a buyer of SOME copy at the line's price, so an upper bound
  for his own; it assumes cheaper copies sell first; it is measured against the price then, not the lower going price of
  a marked slab (so slightly cautious there); the eBay count is the sweep's (about 4 in 10 listings read, no auctions).
  At Brett's minimums a 3-sale month with 48-95 a year reads 40% - "Slow" by a hair.
  Tests: fraud/site/g106_t1.js on a local build with the table (18 checks: the table's shape and that every cell falls
  with the buyer number and a month holds at least a week; every priced line against the rule written out again; slabs
  with none / one / two / five copies ahead, the cheapest copy above the going price, a slab under $100, a thin cell, 60
  sales in the month; the eBay count changing; a card's sheet; old card data; a sample slab); g105_t1 / t2, g103_t1 and
  g101_t1 pass on the new app. STILL OFFERED, NOT BUILT: the two figures as website columns; Min sales last month 10 / 20;
  the recommended slabs by past loss odds; days listed beside the eBay copies.
  CHECKED LIVE 21:12 UTC (a Chrome tab of mine, read-only; the site build started by the patch at 20:57): app/app.js g45,
  sw.js ssc-v66, the three files byte-identical to the tested ones; graded.bin and app/data.bin (built 2026-12-22, 188,944
  rows) carry the table - 415,900 cases, 50 cells. Of the 4,663 lines at Brett's minimums ($50-5,000, 3+ sales last month,
  48+ a year): Quick 1,736 (37%), Fair 2,342 (50%), Slow 585 (13%); on average a buyer within a week in 61% and within a
  month in 91%; the sweep's eBay count is known for 2,934 of them and puts 0 copies ahead on 4,017 (the unswept counted as
  0), 1 on 410, 2 on 106, 3 or more on 130.

- BUYER WITHIN A WEEK / WITHIN A MONTH ON THE WEBSITE (2026-12-22, g107; Brett, of the card above: "You can apply it to the website
  as well"). Forecasting, Recording and Purchases (graded): two columns, data-k fcBW and fcBM, after Sold in place of Buyer
  within hold; makeTable's inserted {v: 'week'} at 11 (fcg) / 13 (fcr, fcp) carries saved orders and widths over. Week cell:
  the % with Quick / Fair / Slow under it; month cell: the % with the typical wait; both hovers give the group, the cases and
  the eBay copies ahead. graded_fc.js fcgWkCell / fcgWkAhead / fcgWeek mirror the phone's wkCell / wkAhead / wkOf - KEEP THE
  TWO IN STEP (fraud/site/g107_t1.js compares them line by line: 3,019 lines, 0 to 3+ copies ahead, none apart). Each has a
  filter chip; one ? (fcg_st) explains both. r.fcST (within the hold, doc.fc.st) has no column any more but is still worked
  out: the month's watch list to the collector carries it and History > Sell check's "Expected" is that figure. README "Will
  it sell?" and the minimums' help reworded. The phone app is unchanged (g45).

- BASKET SIZE AND RISK - RESEARCH ONLY, NOTHING BUILT (2026-12-22; card-data research E178, notes/19). Brett: a riskier
  (low-chance) kind should call for more slabs ("instead of saying buy at least 10, it says buy at least 15"); History's
  baskets hold 40-some slabs while he may buy 10 ("play around with the basket size and see if those estimated ROIs still
  hold"); and on the phone Range covers does not change the Slabs box's Bad month / Good month (1 in 10) - "I don't know why
  it's even there ... Don't proceed with build yet." MEASURED on the replay of every matched card (26-27 green / amber
  months 2024-2026, 10% under the price): for the plan's picks (chance 55%+, predicted ROI 15%+) at 3 months the baskets
  that lost were 25% with 1 slab, 24% with 10, 21% with 40, the 1-in-10 bad result -15% / -9% / -12% - a month's slabs move
  together, so the count trims the bad end up to about 10 and then stops. Low-chance slabs (45-55%) keep gaining to about
  30 (39% -> 12-15% lost). The prediction is as good at 10 slabs as at 40 (typical miss 9.2 against 8.9 points). The app's
  "Chance your N slabs profit together" staying flat with N (shared part 0.7) is true to that history (said 81-83%, did
  77-80% at every N; rosy at 2 months: did 63-70%) - this CORRECTS what E176 / the note above said about 10 slabs cutting
  the losing baskets to 1% (a different set of buys). What spreads the risk: time (N slabs a month for 6 months in a row:
  0-3% of runs lost), eras (Vintage and the newer kinds' months correlate only 0.2-0.5), and money (one slab at 30% of
  the money makes 10 count as 6.9). RANGE COVERS ON THE PHONE: it changes the range under a slab's Predicted net, the
  ranges of the phone's How the model did and of a recorded plan; the Slabs box is fixed at 1 in 10 by design. PROPOSED TO
  BRETT, WAITING: (1) remove the phone's Range covers and fix everything there at 1 in 10 (= 90%); (2) "recommended" counted
  by money (what the slabs count as, how many more keep the spread of 10), about double for kinds under a 55% chance;
  (3) a line saying one month's buys lose together about 1 time in 4-5 (3 months) / 1 in 3 (2 months) and that buying
  over several months is what brings it down.

- SLABS TO BUY BY RISK AND BY MONEY; NO RANGE COVERS ON THE PHONE (2026-12-22, g108; phone app g46, sw.js ssc-v67). Brett, of
  the three proposals above: "We don't have to add that one line ... but everything else works. Please proceed with the
  build" - so NOT the line about one month's buys losing together. BUILT, PHONE (page/app/app.js): (1) THE RECOMMENDED
  LEAST: slabsRec(cap, low) = 20, not 10, when the kinds that are on have a chance under KLOW 55% - kindsChance(st): their
  average, each kind weighed by the slabs it sold last month (the mix the box draws from); the old bounds stay (more when
  the capital is too large for ten slabs under the band's top, never more than the capital buys at its bottom). The line
  reads "Recommended: at least 20 (your kinds' chance is 48%, under 55%: riskier kinds need about double)". By minimums
  with the bar at 55 it can never trigger; it does By hand or with a lower bar. (2) THE COUNT BY MONEY: effOf(A, Q, m,
  each) = the money squared over the sum of each slab's money squared, over the slabs bought, the ones in the buys and the
  m more the money left buys at the average paid (one $2,000 slab of $10,000 and four more like it count as 5; a $3,000
  slab among eight of $500 with three more as 6.8 of 12). When that is under the recommended least the amber line says
  how to mend it - needOf(A, Q, left, rec): the fewest further slabs, the money left split evenly, that bring the count
  to rec ("To keep the spread of 10, split the $8,000 left over at least 11 more slabs (about $727 each or less)"), or "No
  number of further slabs evens that out: one slab holds too much of the money" (from about 32% of the capital in one
  slab), or that the money left is too little (under $50 a slab), or "Fewer adds risk" with nothing left. "; by money
  they count as N" is said only when under the least or a fifth and more off the head count. The four figures and the
  draws are as they were (shared part 0.7). (3) RANGE COVERS IS GONE FROM THE PHONE: rngC() is 0.9 whatever an older
  setting says; the selector, its Sync key and its place in the plan sent to the website went (PLAN_KEYS, planOut - so the
  website's Sync from phone leaves the website's own Range covers alone); a slab's range reads "1 in 10 did worse, 1 in 10
  better". WEBSITE (page/graded_fc.js): the same recommended least - fcgKindsChance / fcgSlabsLow / fcgSlabsRec(I, low),
  "recommended: at least 20 (riskier kinds)" with the why on hover and in the ? (fcg_slabs); fcgKindsPaint repaints it. The
  website's Range covers and its plan are untouched. KEEP kindsChance / slabsRec (phone) AND fcgKindsChance / fcgSlabsRec
  (website) IN STEP. Tests: fraud/site/g108_t1.js (phone, 22 checks: the selector gone and an older 70% not used, a
  slab's range at the 10% and 90% points, the least for low / high / mixed kinds and a low bar, the arithmetic of effOf /
  needOf, five bought-slab cases with their exact lines, the plan sent without rng, Sync from website ignoring one),
  g108_t2.js (website, 7 checks); g105_t1 / t2, g103_t1, g101_t1, g106_t1, g107_t1 pass; g93_t2's one line reworded.
  CHECKED LIVE 22:50 UTC (a Chrome tab of mine, read-only): app/app.js g46, sw.js ssc-v67, no Range covers selector in it,
  the published files byte-identical to the tested ones; the website has the new rule. Brett's pane that evening (By
  hand, 3 kinds, 2-month hold): his kinds' chance 67% - recommended stays 10. The kinds under 55% at 2 months then: new
  cards 23%, CGC newer eras 35%, CGC older eras 53%, the newer-era PSA lines that fail a rule 54%; those alone would read
  46% - recommended 20.

- SHOW CLEANED UP; THE CARD DATA REFRESHES BY ITSELF (2026-12-22, g109; phone app g47, sw.js ssc-v68). Brett circled the parts on
  screenshots and approved the list. GONE from the phone's Show tab: the note under the four figures, the long "Chance of
  profit = ..." paragraph, the Beep switch (the scanner is always silent; the beep code went), the Look slabs up switch and
  the phone's own PSA API code (a slab is named by the reader's read of its cert page, as it was with the switch off), the
  Card data box and Refresh, the CGC and scans.csv notes, App tools & updates (the app's first screen is still there: Back
  from the scanner, and the "Build N is ready" bar), Lock, the two paragraphs at the bottom. Old beep / lookup / rng
  settings are deleted at start. CHANGED: Bad month / Good month are "Bad result (1 in 10)" / "Good result (1 in 10)" (the
  figures are for the whole hold), each with its % of all the money put in (slabs + eBay shipping, as Typical result).
  ADDED: dataTick - every minute on view, on coming back to the app and on signal back, once the data was read 3 h ago
  (DATA_OLD_MS), data.bin is asked for again; the same ETag = not read, asked an hour later; a new one is swapped in with
  certsales.bin only while nothing is scanned, typed or open on top (dataIdle), the scroll kept; no signal = the old copy
  stays; a start that failed is tried every minute. Warnings only when something is wrong, at the TOP of Show: locked (with
  Unlock), data not loaded (with Try again), N scanned slabs waiting to be sent (SCAN_STUCK: the last send failed, or
  locked); #sb-why under the four figures only for a missing figure's reason or a bought slab without a price. The foot is
  one grey line (#app-ver): "Card data Dec 22 · g47 · build 20". Test: fraud/site/g109_t1.js (26 checks).

- **BUYS CLEANED UP, RECORD SHOW, THE HISTORY TAB, THE RANGE BOX, A FAST START (2026-12-23, g110; phone g48, sw.js ssc-v69).**
  Designed with Brett over three clickable mocks ("this is good for now ... proceed with build"); the brief and the mocks are in
  the session's /home/claude/brief-g110. UPDATE 1 OF 2: opening a record comes next (below). (g109 was checked live 2026-12-22
  23:44 UTC, byte-identical.) FAST START ("the top takes a while to actually populate"): the app waited up to 6 s for data.bin
  from the network before its own copy; now the start asks data.bin?c=1 (and certsales.bin?c=1) and sw.js answers from the
  phone's copy at once, marked x-ssc-kept (DATA.kept, DATA.at = 0); 2.5 s later dataTick asks plainly for the newer file (the
  same ETag: nothing is read again). A new sw.js version carries both files over from the old cache (it used to start with
  none). While the data is on its way Buys / Show / tables say "Loading card data...", never $0.00 (dataWait). BUYS: the
  texts he circled red are gone; the top card counts bought + still to buy; three boxes - Slabs, Predicted ($ and ROI on price
  + eBay shipping, as every ROI in the app), Avg chance; bought slabs name their table; one button, Record Show. The red
  market and the kept-out suspect price still warn. Every tab opens at its top (Cards keeps its place). SHOW: Range is a
  typed box above the four figures (S.settings.rng 55-95, 90 at first; rngC / rngLo / rngOdds: "1 in 10", "worst 15%"),
  behind every range on the phone; not synced with the website's Range covers. Sync from website stands right above Test
  mode, no text under it. FIVE TABS: Cards, Tables, Buys, History, Show. RECORD SHOW (recordShow, S.rec): one record a show, a
  second tap updates it (the same id); on the phone in IndexedDB "ssc" - store recs (tables, slabs, Show's variables, the
  data's rows and codes of its cards, certsales and reads of its slabs) and store fc (that day's odds, shared by data build):
  enough to work the show out again as of that day (tested) - with an index in localStorage ssc-recs; the website gets it as
  before, gspot (every slab with a cert -> Pre-Sales Spotcheck) and gplan (bought -> Recorded Purchases; gplan_del when
  nothing is bought any more), both under the record's id; what cannot be sent waits in ssc-rec-q and goes by itself.
  collector.gplan_record: a first part starts the record over, so an update never mixes with a try that broke off. Start a
  new show offers "Record Show and start new" when the show is unrecorded or changed since. Sample slabs are never recorded.
  HISTORY: two fold-downs. Records: a row a show - name, day, scanned / bought, hold and days left, predicted -> "so far"
  (the bought slabs sold today at the app's own going price less eBay's fee, shipping and the price paid; so a fresh record
  starts well under its prediction). How the model did: follows Show's variables; Months to look back typed; five boxes (Months
  that profited; Predicted to actual ROI; Chance the plan profits; Slabs that profited, one by one; Inside or above range);
  a row a month (name only, the year as a divider) with the range band, predicted line, actual dot and both %; the actual is
  green whenever it is a profit, "below" then in amber; a tap lists every slab of the month (10, then Show all). The middle
  slab, A buyer at or above their price and How this is worked out went; the figures equal g47's on the full replay. Tests:
  g110_t1 (the app), g110_t2 (the real service worker on a slow / changed / dead network), g110_t3 (320 and 360 px, locked),
  t_gplan110.py. NEXT (update 2): a tap on a record opens Tables, Buys and Show as they were, read-only, with "Everything
  recommended" (Show's CURRENT variables, no capital limit: every qualifying slab plus what was bought) and "What you
  bought", each predicted vs actual at the hold's end, and "Use this show's settings" / "Put mine back".
  (Built differently in g49, below: at the SHOW'S OWN variables, not Show's current ones; no settings buttons.)

- **RECORDS THAT OPEN, HOW THE MODEL PERFORMS (2026-12-23, g111; phone g49, sw.js ssc-v70).** Designed with Brett over three
  mocks in the chat ("please proceed with build"). RECORDS: a show has two lines - To buy ("we assume infinite money and that
  all of the top buys were purchased": plan(true), the show's own variables and data, no capital, no most-per-slab, the bought
  slabs judged like the rest, so a slab can be in both, tagged "bought"; No deal slabs stay out) and Bought - each with
  Predicted, So far and Net (So far = itemNow, as g48's: today's going price less the fee, the shipping, the price paid). A
  line opens to its slabs, a slab to the Tables tab's sheet, drawn with the recorded show standing in for the app's (inRec
  swaps S, D, IDX and READS.map while a function runs, never across an await; outRec goes back for today's prices). UI.sheet
  is then 'rec:<record>:<slab>' (recOn). Left off that sheet: the eBay check, Find the card, Remove (the record's data holds
  the show's own cards only). A price or status changed there (recAct, recType -> recEdited -> recKeep) goes into the record:
  the list at once, IndexedDB after 0.5 s, the website about 4 s after the last change under the same id; when the show is
  still on Tables the same slab there is changed too, else the next Record Show would put the old price back. The two lists
  sit in ssc-recs (buy, got: recItem); a g48 record gets them the first time History is opened (recUpgrade). SAMPLE RECORD:
  while sample slabs are on the phone, a "Sample show" of three weeks before (ssc-rec-demo; invented prices moved by
  demoDrift), changeable, never sent, gone with the sample show. HOW THE MODEL PERFORMS (was How the model did; the website's
  box keeps its name): a line saying it uses Show's settings, the months box, months profited with a bar, a table predicted /
  actual, the symbols, one line a month ("Jun 26": predicted, range, actual). No in range / below tags: the dot is green for a
  profit, yellow for a loss inside the range, red for a loss below it. The notes on a whole plan and on hindsight and the stars
  went. The scale is drawn for the widest Range (95%: wlo / whi), so it stands still when Range changes. Both sections and
  the records' lines remember open or shut (ssc-hist-open). FIXED: after typing in a box on Show the first tap on a tab was
  lost (leaving the box redrew the tab bar between the finger's down and up); renderTabs now redraws only on a change. Test:
  45 checks in a phone-sized Chromium on invented data (the replay's figures equal g48's; a record made by g48 opened by g49).

- **SHOW IN CAPITALS, ONE LINE EACH, PREDICTED NET PROFIT, ONE RANGE (2026-12-24, g112; phone app g50, sw.js ssc-v71; the
  phone app's Show tab only).** Brett, on three screenshots with a red circle: "I really don't like when the first letter of
  each word is not capital where it makes sense. Also I really don't like when everything is not on the same line ...
  Instead of it saying typical we can have it say Predicted Net Profit. And instead of bad one in ten and good one in ten
  ... Let's just have a field that shows range. And that range will be dependent on the range variable"; after the mock:
  "No just the show tab. But yeah I still want to keep our current design and format". So only words, sizes and one row
  changed. RULES FOR SHOW FROM NOW ON: every word starts with a capital but a, in, of, to, for, by, the, or ("eBay" stays);
  nothing takes a second line - short texts first, and oneLine() (called by render, slabsPaint, the lookups count and the
  scans line) writes a line that still runs over a little smaller, down to 10 px. slabsBody: "Recommended: At Least 10 ·
  No Slab Over $200" ("(Riskier Kinds)" when the least is 20), "Bought 1 for $251 · $749 Left · Room for 3 More" (bought AND
  still in the buys = two lines), "About 4 Slabs in All · Under the Recommended 10" ("(6.8 by Money)" as before), and only
  when money left can still even it out "To Fix: 11 or More Slabs at $74 Each or Less" (one slab too big: "One Slab Holds
  Too Much of the Money"). Figures: Chance Your N Slabs Profit Together, Predicted Net Profit (o.mid with its %), Range (N%)
  = o.bad to o.good, each end in its own colour, one figure when both are the same (no hold); rngOdds ("1 in 10") lives on
  only on a slab's sheet. The sync's word is "Website Plan of Dec 23, 6:14 PM · Until Midnight". The other tabs, the Kinds
  pop-up and the website keep their wording (the Buys' red-market box names the switch as Show does). Tests g112_t1.js
  (440 / 412 / 393 / 360 / 320 px, every state), and the other tabs compared with g49 word for word and box for box.
- **THE CARD'S PAGE CUT DOWN, SPECIFICATIONS, CL VALUE ON TOP; THE SAMPLE SHOW FROM TODAY'S CARD DATA (2026-12-24, g113; phone
  app g51, sw.js ssc-v72).** Brett, on screenshots of a slab's page: remove "the real or fake part" and "the psa's own record of
  this cert part"; "For the prices section, we can rename it to say Specifications. We can remove the line part ... and just
  show the line name in specifications. Along with line chance and roi"; "I want the chance of profit to instead show CL value"
  (the middle box on top); "the picture at the top has to stay"; "remove description under expected to sell for"; "capitalize
  the first letter of each word"; the note under the % buttons too; "apply the same changes to all Pokemon cards even the ones
  on the cards tab". So the page is the same from Tables, Buys, Cards and History's records: picture, Review | Trend, CL Price /
  CL Value / You Pay (kpisHtml; kpisFit keeps their small lines on one line), eBay check, the vendor's price (the chance is
  here), SPECIFICATIONS (pricesCard + lineRows: Line with a warning as a small tag - Extended, Still Falling, Segment Ran, Too
  Few Sales, Beyond History -, Line Chance of Profit, Line ROI = the Kinds pop-up's own figures at Show's % under and hold,
  one function for both: kindFig), Will It Sell?, price check, this exact slab on eBay. Gone with their code: realCard,
  graderCard (the reads still carry the grader's pictures, rd.im; nothing shows them), lineCard, valLine, goWhy, flagWords,
  sl.chk. The seller check is on the table's page only. capW capitalizes the short lines (labels, boxes, buttons, tags, the
  plan line); whole sentences (Will It Sell's and the price check's explanations) stay sentences.
  THE SAMPLE SHOW ("please adjust the sample show accordingly. It's outdated"): with the card data on the phone a sample slab
  carries its real card and grade (sl.cid / sl.gk, demoFit; without a price at its grade, the best sold grade that has one) and
  calc prices it as a real slab, so its page, the plan's rules, Show's figures and the sample record are those of real cards
  that day; vendors, tables and asks stay made up, and up to five slabs his settings would buy are added (demoBuys, off the
  Cards tab's list). x.inv = a sample still on the invented prices (locked, or a card not in the data): the old "sample"
  exceptions now hang on x.inv, not sl.demo (which still means: never sent, never recorded). S.demoV / DEMO_V: a phone's older
  sample is made again once when the card data comes (demoFresh; his own tables, slabs and numbers are left alone); raise
  DEMO_V when the sample changes. The sample record is v 2 (real), its So Far still moved by demoDrift.
  Tests: 41 checks (t3.js, a stand-in data file) and the 45 of g49.
- **A MONTH OPENED IN HOW THE MODEL PERFORMS (2026-12-24, g114; phone app g52, sw.js ssc-v73).** Brett, of Jul 26: "Why does ...
  this month only show 43 slabs? ... how is the roi mathematically computed?", then "can you provide a mock of how we can
  make that description look better?" and "Yes plz build". The two grey sentences under an opened month became (hmdMonth):
  one line on how it was measured ("200 Random Baskets of $10,000 · About 10 Slabs Each": HMD_B, the capital, the average
  basket's slabs); a table Predicted / Actual - Net Profit (the average basket's, r.exp / r.act), Chance the Plan Profits,
  Slabs That Profited (each slab on its own), Range (N%); a box "Why N Slabs" with four bars, how many were left after each of
  Show's settings - Priced $50 to $5,000 That Month (every slab of the replay file that month: HIST_BAND, a price then and
  the month after), Met Your Sales Minimums, Not Beyond History, In Your Kinds (= the month's slabs) - counted in hmdRows
  (fun); and, only when there are any, "k of the N Cost Over $X a Slab · Not Bought" (c.over / c.per: over capital x 2 /
  Slabs to Buy, so in no basket, though still among the slabs judged one by one). A month still held shows a dash for each
  actual. The section's short lines are in capitals now (Records keeps its wording). NOTHING IN THE ARITHMETIC CHANGED: the
  run equals g48's on the same data. The website's How the model did is as it was. Tests: t4.js, 30 checks on made-up data (the
  bars counted again from the file under five settings, every figure against the run, one line each at 412 / 390 / 360 px).

- **THE SLAB'S PAGE, EASIER TO READ: THE VENDOR'S PRICE, ON EBAY WITH ITS MATH AND STORE, KIND, WILL IT SELL, TWO BUTTONS (2026-12-24, g115;
  phone app g53, sw.js ssc-v74; the phone app only).** Three mocks Brett approved one by one, then "You may proceed with the full build".
  (1) THE VENDOR'S PRICE (resultHtml): You Pay / Chance of Profit / Predicted Net Profit (with its ROI) / Range (N%), one line each, the names
  of Show; the Range is Show's Range box (rngC), each end in its own colour; the ROI range went; a note names the hold. "Your Ask Is 10.0%" and
  Reset to My Ask sit under the % chips (askHtml). Under the status buttons ONE COLOURED STRIP (stripHtml): In Your Buys (green), Not in Your
  Buys · a few words (amber), Bought / No Deal. planCut(sl, x) = [colour, word, why] took planLine's place; cutWord(key, x) is the one list of
  reasons, for a slab (planCut, plan()'s order) and for a card's page (whyNot, cardVerdict).
  (2) ON EBAY (ebBox): "their asking price on eBay minus percent eBay ... minus shipping and whatever that equals will be an option to use that
  as price". ebMath: (price + the shipping they charge) - 14.1% (FEE) - Show's eBay Shipping (it was a flat $5) = They'd Keep, to the cent
  ($190 -> $157.99); both that and the asking price can be made the vendor's price ('ebprice', data-v keep | ask). An auction shows its bid, no
  math. THE STORE: Check This Store ('ebstore') puts it in the table's Vendor's eBay Account and asks (sellerAsk); once checked the button reads
  "Be Careful · See Why" and opens the table at the reasons. The table's card offers the stores found on its slabs (storesOn, 'usestore'); a
  name already in the box is replaced with a word on what it was. The reasons are one line each: sellerShort maps every sentence of
  seller_check.judge to a few words (a sentence it does not know shows as it came - ADD A LINE THERE WHEN judge() GETS A NEW SENTENCE; the test
  makes judge() say all 44). eBay's raw error words ("GetUser: No ItemId exists.") show only when nothing could be checked.
  (3) KIND, NOT LINE ("People don't know what line means"): Kind / Kind's Chance of Profit / Kind's Typical ROI; the tags say what the price did:
  Price Jumped (extended), Price Still Falling, both = Jumped, Now Falling, Its Group Ran Up (left out when the kind says it), Too Few Sales.
  (4) WILL IT SELL?: the two chances, then Typical Wait, Selling Price Used, Cheaper Copies on eBay (0 · You're Next ... You're 4th or Later,
  Not Tracked), Copies Priced Just Above (the sweep's 1.3x count less the cheaper ones), Based On N Similar Cases; "How Is This Worked Out?"
  opens the plain words (sellHow; open or closed is remembered while the app is open). The figures are g45's, unchanged.
  (5) THE END OF THE PAGE (sheetFoot): Wrong Card? and Remove Slab, two buttons side by side; Remove takes a second tap within 5 seconds.
  oneLine / kpisFit now also fit the one-line rows of a sheet and of a table's page. Tests g115_t1.js (440 / 412 / 393 / 360 px, every state,
  every kind with its tags); the older tests give the same results as on g52 but for the changed words.
- **THE BUYS TAB IN CAPITALS (2026-12-24, g116; phone app g54, sw.js ssc-v75).** Brett: "in the buys tab... Please have it so every
  first letter of each word is capitalized". Your Buys, Still to Buy, Avg Chance, Just Missed · "Over the Money Left or the Most for One
  Slab"; the three notes became short lines in capitals (the red market: "The Graded Market Is Red · N Qualifying Slabs Left Out" + the
  switch's name; a suspect price: "N Slabs Kept Out for a Suspect Price" + "Open It on Its Table ..."; nothing yet: "Nothing Clears Your
  Minimums Yet" / "Nothing Qualifies Yet" + what to do); Record Show's answers ("Recorded · It Is in History", "Record Updated", ...). A
  slab's row (rowHtml: the same row on a table's page) reads "At Your 10.0% · Pay $200", "Vendor 12.0% Under", "Suspect Price", "N Sold
  Last Mo", "Added by Name", "This Slab Sold ...". Test g116_t1.js (it lists every word on the tab that starts small; only a, in, of, to,
  for, by, or, the, at, on, and, from, as may). SHOW'S SLABS TO BUY came next (g118, below). ALSO TOLD: with Kinds picked by hand a slab is in the buys whatever its chance or predicted loss
  (plan(): no minimums by hand) - his Mew EX at 28% / -9.5%; offered an amber "Predicted Loss" on the strip, not built.
- **A RECORD CAN BE REMOVED; RECORDS AS BOXES; THE RED MINUS; A MONTH'S SLAB OPENS ITS CARD (2026-12-23, g117; phone app g55, sw.js
  ssc-v76).** Brett: "We need a remove record option. And a pop-up that says are you sure"; after the mock: "different records look
  congregated together", "the remove button takes up way too much space ... red negative sign circle at the top right", "make the
  remove table option look better", and of the website's Archive: "no we don't need to move it to archives after removal". (1) THE RED
  MINUS (ICON.minus, button.rmx: 22 px drawn, 44 px to tap) at the top right of every record (rmrec -> pop-up -> rmrecgo) and of a
  table's page (#rm-table, was the words "Remove table"); the two pop-ups have one form (a line of what it is, "Are you sure?", Cancel |
  Yes, Remove It). (2) recRemove(id): THIS PHONE ONLY - the list (ssc-recs), IndexedDB recs (and that day's fc once no other record needs
  it), RW / RECMEM, and the wait to be sent (ssc-rec-q); NOTHING IS SENT, the website's copy stays (its own Archive / Delete are there). The
  show still on Tables stays and counts as not recorded; S.recWas keeps its id, so recording it again replaces the website's copy
  instead of adding a second. The sample record: ssc-rec-demo = {off: 1} until the sample show is loaded again. (3) Each record is a
  bordered box (.recrow) with its name, date and the minus on a lighter strip (.rechead); Predicted / So Far / Net only where a line has
  slabs; Records in capitals. (4) CARDS: the line is "691 Cards · 1,170 Grades" ("55 Cards · 43 Could Buy (191 Grades)" on All Cards, "...
  Found ..." on a search); the list itself always followed Show (whyNot) and the fixed $50-$5,000. (5) HOW THE MODEL PERFORMS, a month
  opened: a slab is one row (button.hsl, hmdcard) that opens the card's page on that grade, as from the Cards tab - today's prices, not
  that month's; rtMini and siteopen are gone (Review and Trend are on the page). Test t5.js (51 checks, stand-in data).
- **SHOW'S SLABS TO BUY IS A CARD, AND THE NUMBER TYPED IS THE PLAN (2026-12-24, g118; phone app g56, sw.js ssc-v77; the phone only).**
  Brett, the section circled red: "This part is ugly too. And idk what it means and how those numbers were even arrived it ... when I
  change the number to buy.... It doesnt even change my predicted chance .. predicted roi and range. I thought it would"; of the mock:
  "please integrate into the build, it looks good". THE CARD (slabsBody, .card.sbuy): a bar and "2 of 10 Found · $7,853 Left"; Bought,
  In Your Buys, Still to Find "8 · About $982 Each", Most for One Slab; an amber strip "Recommended: 20 or More" with Set to 20
  ('setslabs'), only while the number typed is under it; Show's Range box; the three figures; How Is This Worked Out? (slabsHow, plain
  words with this moment's numbers, 'slabshow'). THE RULE (slabsStats): still to find = the number typed less the slabs bought and in the
  buys; the money left split over them, never over the most one slab may take (P.per), never under $50 where the odds start (o.tight:
  then as many as the money buys at $50). Until g55 it was "the money left / the average price so far", so the number typed did
  nothing once a slab was in. g93 HAD ITS REASON (two slabs for $421 of $20,000 and "8 to go, about $2,447 each": "that's incorrect"):
  so "At Your $211 Average · Room for 93 More" shows whenever what the money buys at the average so far is 1.5x off the number still to
  find. Other lines, only when so: "1 Slab Left Out · $1,329 Is Over $1,000" (P.missed over the most for one), "$1,186 Stays Unspent ·
  Add Slabs to Use It", "Slabs Run $50 and Up · Set Fewer". GONE: the count by money (effOf, needOf), "by Money", "To Fix". The figures
  still move little with the number (39% at 5 and at 15 slabs, 36% at 30 on the test data; FC_RHO 0.7) - said in the explanation and to
  him. NOT BUILT, offered: an amber "Predicted Loss" on a slab's strip when kinds are picked by hand. Tests: g117_t1.js (440 - 320 px,
  every state); g108_t1's and five of g112_t1's checks are of the section as it was.
  (It was pushed first as a second patches/g117 on g54, minutes after another chat's g117 / g55 went out: it did not apply and changed
  nothing. TWO CHATS PUBLISH THIS APP: pull and run git apply --check right before the push, and stop when it fails.)
- **HISTORY'S "AVERAGE MONTH'S ROI" IS NOW "AVERAGE ROI PER 2-MONTH HOLD" (2026-12-24, g119; phone app g57, sw.js ssc-v78; the phone
  only).** Brett read it as a return per month ("my roi for next month says 8.5 percent but I have a two month hold set. And history says
  average per month roi is 14.7 percent ... ud think a 2 month hold would be higher"). It never was: it is the ROI over the WHOLE hold,
  averaged over the past months with buys and a result. The label carries the plan's hold (o.h; a hold of None is replayed as 1). WHY
  SHOW'S FIGURE SITS UNDER HISTORY'S AVERAGE: the average mixes green and amber months, today's odds are today's level. His settings on the
  test data (Passes, busy by hand, 2 months, $20,000, 20 slabs, 40 months): 22 months, +11.7% predicted / +14.6% actual = 9 green (+18.3 /
  +23.2) and 13 amber (+7.0 / +8.6). A green / amber split in History was offered, not asked for. #hmd-boxes shrinks as a block on
  narrow phones (400 / 375 / 345 px) so every row stays on one line. The website's "average month" boxes are as they were.

- **A CARD'S PAGE: ITS THREE SECTIONS TOLD APART BY COLOUR (2026-12-24, g120; phone app g58, sw.js ssc-v79; the phone only).** Brett, on
  three screenshots of a slab's page: "Each section will it sell, specifications, the vendor price is kind of hard to distinguish them.
  Maybe we can add a light tint of color ... give me 3 mocks and I'll choose one. Nothing to vibrant or loud"; of the three (tinted title
  bars / tinted boxes / a coloured left edge): "option number 1 but with options 3 left side border"; then "Yes plz build". app.css .sec
  (its last block): each of the three boxes has its name on a softly tinted bar across the top (.sechead, 13%) and a 4 px line of the same
  colour down the left (.sec::before) - .sec-price blue, .sec-spec violet, .sec-sell teal (--sc the colour, --sl the name's) - on every
  page that shows them (Tables, Buys, Cards, History's records and months). The box itself keeps the plain background. NOT coloured: On
  eBay, This Exact Slab, the record's box (he was told; ask before adding a colour; Price Check has its own since g60). .sec is overflow:hidden inside the
  sheet's flex column, so it needs flex:none - without it the boxes are squeezed flat. No word or figure changed (compared with g57).
- **THE PRICE CHECK IS A SECTION TOO (2026-12-24, g122; phone app g60, sw.js ssc-v81; the phone only).** Brett, of a slab with one weak
  sign: "Whats the price section mean", then "make this section look better and follow the design as the other sections"; after four mock
  pictures "Please build". pkCard: an amber title bar and left edge (.sec-pk) with a tag - Mild (one weaker sign) / Suspect / Kept Out /
  You Counted It -, two boxes (Warning Signs with Strong / Weaker; Expected to Sell For = x.go: "Lowered From $X" when a mark lowers it,
  "CL Value Is Lower" when only the value does, else "Not Lowered"), Effect on Your Buys in one row, a small box of facts for each sign
  (pkFacts: every sign cl_sales.py / graded_asks.py can write - ADD A LINE THERE FOR A NEW ONE), and "What Does This Mean?" (pkHow, data-a
  "pkhow"; open or closed is remembered while the app is open). NOT ONE RULE OR FIGURE CHANGED; Price Looks Fine / Undo show where they did
  (not on a card's page from Cards). pkWords went. The explanation no longer says the slab sold on eBay (Card Ladder has other sites'
  sales too). The website's pop-up is as it was. Test t8.js: every sign, the four tags, a record's slab, 440 - 320 px, the rest of the page
  word for word as g59.
- **CL PRICE ABOVE CL VALUE - RESEARCH ONLY, NOTHING BUILT (2026-12-24; card-data research E179, notes/20).** Brett, after asking
  why the Cards list does not seem to reorder (it does: every row shows only its chance, the top rows all at the 85% cap, the ROI it
  sorts by is not on the row): "I'm considering the addition of an ROI element specific to the slab"; vendors price from CL value, he
  trusts CL price - "maybe ... the percent under has to pass for both CL value and CL price ... something toggleable"; "evaluate once
  more in historical months if it would be more profitable to focus on cards where the CL price is above the CL value ... buying at
  10% under the CL value, and then selling the card after a 2-month hold at the CL price"; "how many cards of my kinds, of the 13 kinds,
  actually have it so their CL price is above their CL value"; "share your findings ... show a table ... then ... I'll have you show a
  mock". FOUND (the month's last sale standing in for the value - at his minimums the real value is within 2% of the last sale on 84%
  of confidence-5 lines, 97% of reads; his minimums 3 / 48, $50-5,000, PSA + CGC, the gate on = 28 months from 2024-01, sold at the
  HL of month t+2 less 14.11%): price 20%+ above the value +27% median ROI, 85% made money; 10-20% above +11%, 70%; 3-10% above +5%,
  60%; within 3% +1%, 52%; value 3-10% above -3%, 43%; 10-20% above -8%, 33%; 20%+ above -21%, 18%. "10% under both" (price at or
  above the value): 46% of slabs, +9.1%, 67%, against -0.2%, 50% for every slab; the 10%+-above group beat within-3% in 28 of 28
  months. His kinds (Passes busy + thin), amber months: every slab +8.5% / 64%, 10% under both +18.1% / 75%, value 10%+ above -0.6% /
  49%. About a sixth of the gap is given back (slope 0.15). Card Ladder's REAL values (first reads Oct 29 - Nov 8, 2-6 weeks on,
  prices falling 10%): the same order (+6% / 55% against -13% / 14% within 3%). TODAY (the model run straight on card-data -
  gf._prep / _model / build with kit_meta; a full graded_site build no longer fits this workspace's memory and is killed): 4,785
  lines / 87,601 slabs at his minimums; price 3%+ above the value on 50% of slabs, within 3% 24%, value 3%+ above 26%; Passes busy
  13,214 slabs 46 / 28 / 27, Passes thin 1,535 47 / 21 / 33. WHAT THE APP ALREADY DOES: pays 10% under the VALUE (g101), and each
  slab's own chance / net / ROI are read at where that outlay sits under its going price (g105) - the gap is in every slab's ROI;
  the Kinds figures, Show's still-to-find figures and History assume value = price, and by hand a slab whose value is above its
  price is in the buys with a predicted loss (his Mew EX question). OPTIONS PUT TO HIM (mock first, none built): a switch "must also
  be N% under the CL price"; each row showing its own ROI and its % under the CL price; the Kinds page counting the slabs priced
  above their value. Work files: /home/claude/work/clv (panel.py, model.py, hist.py, real.py, today.py).

- **KINDS BY HAND ONLY, A MIN ROI ON SHOW, EVERY ROW ITS TOTAL ROI (2026-12-24, patch g121 = phone g59, ssc-v80).** What came
  of E179 (the entry above) and a Design-canvas mock. Brett: "for the listings themselves on the cards tab ... maybe we can just
  show the total ROI"; "in the specifications, we can list the kind ROI we will also list the CL percent under or above ROI.
  And then the total ROI"; "the toggle option ... in the shows tab is probably unnecessary ... the percent under ... will be
  specific to card value. But in terms of the ROI, we're taking CL price into account"; "by default cl value is selected but I
  have the option to choos cl price. If I click it then percent vendors price section ... switches to that number ... the
  chosen one cl value or cl price will turn green"; then "For the kinds I say we just have a hand pick. Then in the shows tab
  we can have min roi option", and of the selling price moved a quarter of the way to a lower value: "I'd keep that more
  careful figure. It makes sense." PHONE ONLY: page/app/app.js, app.css, sw.js. The website's Kinds pop-up keeps By minimums
  and By hand; nothing of graded_fc.js changed.
  THE RULE (app.js KINDS AND THE MINIMUM ROI, at kHand; settings.rule = 2 marks it): a slab is a buy when its kind is ticked
  and its own TOTAL ROI is at or over Show's "Min ROI (Per Slab)" (0% to start: a predicted loss is never a buy; steps of 1,
  typed to a tenth). Total ROI = x.roi as before: what the slab is expected to sell for (x.go, THE GOING PRICE of g44) after
  the hold and eBay's fee, over what is paid (the ask under the CL VALUE unless a price is typed). It splits into Kind ROI (a
  typical slab of the kind bought at this slab's %) and "CL Price vs Value" (the rest): Total = (going price / value) x (1 +
  Kind ROI) - 1. Worked example given to Brett (2-month hold, kind +8.5%, CL price $125, CL value $100, ask 10%): pay $84.80 +
  $5.20, going price $118.22, Total +28.3% = Kind +8.5% and CL Price vs Value +19.8%; the other way round (price $100, value
  $110) Total -1.4%, not a buy. GONE under this rule: By minimums (the chance bar on each slab), and by hand's test "its price
  is at your ask or better" - a typed vendor's price is judged on its ROI. roiLow / minRoiOf / roiTest are the one place.
  A SHOW RECORDED BEFORE carries no mark and is judged as it was (kmode 'min': bar + minimum ROI; kmode 'hand': kind + price at
  the ask, no minimum ROI) - plan() and whyNot() keep both; DEFAULTS still say kmode 'min' / minRoi 15 because a record's
  settings are laid over them. Put in once ('ssc-rule2'): a phone by hand (Brett's) gets Min ROI 0; one by minimums keeps its
  minimum ROI and has its kinds ticked from its two minimums once the odds are loaded (settings.kpend, done in kindStats /
  kMask); a new phone gets Min ROI 0 and the kinds 55% / 15% pick.
  WHERE IT SHOWS: (1) Show: the Min ROI box under the Ask; the Kinds row counts the slabs that clear it. (2) Kinds: ticks, All
  and None only; five steps down to "That Clear Your Min ROI of N%"; each kind "723 Sold · 495 Clear Min ROI" (kindCount keeps
  each kind's lines sorted by going price over value with running sums, kindPass is one look-up: a line clears when that ratio
  is at or over (1 + Min ROI) / (1 + Kind ROI)); its lines are written smaller, then in a short form (data-short, kindsFit)
  before they would break. (3) Rows on Tables, Buys and Cards: the pill is the Total ROI (it was the chance): green at or over
  the minimum, blue a profit under it, grey a loss; a card's pill is its best grade's; a table's Best First goes by it.
  (4) A slab's or card's page: the three boxes - CL Price and CL Value are buttons, the green one is what this slab's % is
  measured on (sl.basis 'price'; calc's x.base / x.db; x.dv stays the % under the value, x.d under the price; kept with the
  slab, with a card onto a table, and in a record - REC_KEYS); Show's ask is always under the value. Specifications ends with
  Kind ROI, CL Price vs Value, Total ROI - the middle one is written as the difference of the two as shown, so they add up on
  the screen; with CL Price green the Kind ROI is at the % under the price and the middle line is what the lower value takes.
  (5) Slabs to Buy: the slabs still to find are the ones that clear the Min ROI, each standing over or under its value as one
  of them does (kindRho draws one) - so Show's Predicted Net Profit is higher than the kind's ROI alone, and with no hold the
  Range is two figures (which slabs you find). (6) History's replay applies the Min ROI to the kind's ROI (the replay file
  holds no Card Ladder values); at 0% his figures are as before (Passes busy by hand: 1 mo 15 of 23 +4.7%, 2 mo 16 of 22
  +14.6%, 3 mo 18 of 21 +23.1%), at 15% 10 months at 2 mo. (7) Sync From Website: never the mode; a plan By hand brings its
  ticks and not its (unused) minimum ROI, one By minimums its minimum ROI and the kinds its minimums pick.
  NOT CHANGED, AND SAID TO BRETT: nothing was asked of the website. Not touched though it now shows more often: the strip
  "<Kind> Is Off in Kinds" is written at 11-13 px on a 412-428 px phone for the longest kind names.
  TESTS (site/, test data of Dec 8): g121_t1 (88 checks: the one-time change on three kinds of phone, the money worked out
  apart from calc, the rule, the boxes and the three lines, Kinds counted row by row, Slabs to Buy against a sum by hand,
  Cards, records recorded before, Sync, History, 320-440 px), g121_t2 = g117's Slabs to Buy suite under the new rule (36).
  The older suites' new failures are all expectations from By minimums or the chance pill; g119_t1 and g110_t3 as on g58.

- **THE SAMPLE SHOW AND ITS RECORD ON THE RULE SINCE g59; DOES THE GAP LAST? (2026-12-24, patch g123 = phone g61, ssc-v82;
  card-data research E180).** Brett, on reading that shows recorded before g59 are still judged the old way: "for shows that
  are already recorded, we don't need them. It's fine. We can remove them. We just need to update the load sample so that the
  sample shows it." BUILT: DEMO_V 3 (a phone's sample show on Tables is made again at its next start with the card data, so its
  five "would buy now" slabs are picked by the new rule) and the sample record v 3: settings rule 2, kmode hand, every kind
  ticked (8191), Min ROI 5%, 3-month hold, 12% under - its To Buy and Bought are slabs whose Total ROI clears 5% (on the test
  data 16 and 7 of 32). NOT DONE, ASKED FIRST: his own recorded shows are still on the phone and still open the old way
  (plan() keeps both rules); clearing them from the phone cannot be undone there (the website keeps its copies), so he was
  asked before a build does it - each can also be taken off in History (Remove). When he says yes: a one-time removal of the
  records without settings.rule 2, and the old rule's branches can go.
  HIS QUESTIONS, ANSWERED FROM E180 (card-data research notes/21, results/E180_gap_dynamics.csv; nothing built): (1) "do we
  not have all of the CL values?" - Card Ladder's page gives today's value only; our own real values start 2026-10-29 (15,969
  pages, 54% with one read, 37 days between reads), but the value is nearly always the latest sale, so "a month's last sale"
  rebuilds it for every month back to 2022 from the sales on file - nothing to collect. (2) "if I buy it for 10% under card
  ladder value ... will I be able to sell it for card ladder price?" - 97,121 line-months at his minimums: the gap has no
  memory (correlation with next month's 0.015); the VALUE closes 0.82 of it, the price gives back 0.16. Price 20%+ above the
  value: the price two months on -2.7% at the median (lines within 3%: +3.9%), a latest sale back at today's price within
  three months in 73%. Value under price: the price gives back 14-16% of the gap; value over price: it gains 2-7%. So the
  phone's going price (a quarter of the way down, nothing up) is on the careful side. As a timing rule ("sell when the value
  is back over the price") the gap explains 2-4% of the next months' price: weak. (3) ASKED, NOT BUILT: both lines on a
  card's Trend chart (CL price by month = the monthly Hodges-Lehmann it already draws; CL value by month = the month's last
  sale, Card Ladder's own where a read gave one) as a switch - a mock first, as he does it. It needs graded_site.py's trend
  shards (a line more per grade) and graded.js; the full site build no longer fits this workspace's memory, so the build
  side is tested on the forecast / trend parts alone.
  TESTS: site/g123_t1 (89: g121's, the sample record under the new rule, an older sample made again), g123_t2 (36).

- **DETAILS: SHOW'S NOTES, PAGE BY PAGE (2026-12-24, g124; phone app g62, sw.js ssc-v83; the phone only).** Brett: "In the Shows tab above
  the Sync Website button, I would like to have a Details button ... different sections, kind of like different pages on OneNote ...
  condensed and clear. I would rather not have too much detail and too much fluff"; he describes the pages one at a time ("if it looks
  good, then we can move forward and describe the next section"). app.js, the DETAILS block: DETAILS = the pages in order ({k, t, s, c,
  html()}) - A NEW PAGE IS ONE MORE ENTRY; UI.det = null | 'list' | a page's key; Android's Back goes page -> list -> Show (DET.n history
  entries, taken out again when a tab is tapped); render() leaves a page standing (data-dg), so a read arriving does not move it. Blue is
  the CL Price and amber the CL Value throughout (.dt --p / --v, checked for colour blindness).
  PAGE 1, CL PRICE VS CL VALUE (dtPrice): the two on one made-up example of five sales ($96, $100, $104, $110, $150: CL Price $105, plain
  average $112, CL Value $153 with the index up 2%), why the price is more accurate, both formulas worked out, how the number of sales
  matters. WHERE ITS FACTS COME FROM: the formula = cl_sales.py standard() / hl(); the accuracy figures = card-data research E173
  (notes/16: a few of a busy month's sales against the whole month's, the last sale standing in for the value) and E180 (notes/21: the
  value does ~82% of the moving when the two differ); the CL Value = Card Ladder's own help pages, in our words: latest sale x index
  today / index on the sale's day; confidence 5 = sold within 2 weeks, 4 a month, 3 three months, 2 six, 1 older - recency only; cards
  without a "Ladder Profile" get outliers dropped first. IF THE CL PRICE'S RULE CHANGES (windows, 3 sales, 60 sales), CHANGE THE PAGE TOO.
  Test t11.js: 28 checks, 440 - 320 px, the other tabs word for word as g61.
- **A CERT TYPED ON A TABLE SAYS WHAT BECAME OF IT (2026-12-24, g125; phone app g63, sw.js ssc-v84; the phone only).** Brett, with cert
  148700680 in the box: "Previously, I could add the following cert number, but now it's not letting me". It had been added at 21:36 UTC,
  four minutes before his screenshot (collector.log): the slab was listed at the top of the table, out of sight from the box at the
  bottom, with no word; typed again it was a duplicate (a slab counts once a show) and addScan returned it without a word, the number
  left in the box. certAdd now ends every Add with a message - added to Table N / already on this table (brought into view, .hit) /
  already on Table N -, empties the box, turns a slab read before into its card at once, takes in a slab whose own table is gone, and
  Enter adds. The once-a-show rule and the camera's own duplicates are as they were. Test t12.js (19 checks).

- **IS THE CL PRICE THE RIGHT ONE OF THE TWO? (2026-12-24; card-data research E181, notes/22; nothing built).** Brett: "Do we
  know with certainty that CL price is more accurate than CL value? ... Would it be profitable and also increase my chances to
  simply buy when CL price is above CL value, and to also sell when CL value is above CL price?" MEASURED, at his minimums: on
  Card Ladder's real values (first read of 4,819 lines, 2026-10-29 .. 12-11) the next sale missed the price by 15.0% and the
  value by 17.3% (typical), the price closer in 56%; the middle of the next three sales 12.1% against 15.4%. On the history
  (value = the month's last sale, 87,741 line-months) next month's middle price: 9.3% against 12.6%, the price closer in 58% -
  and where the two differ by 10%+ the price is closer in 62-71% with the value's miss about double. Best weight on the value
  0.17-0.23 (the phone's going price takes a quarter where the value is lower). BUYING BY THE GAP PAYS (0.9 x value paid,
  2-month hold, every month and kind, no gate): price 10%+ above the value +16.0% median ROI and 77% made money; every slab
  -1.4%, 48%; value 10%+ above the price -15.6%, 22%. SELLING BY IT ADDS NOTHING: sold the month after the value stood at or
  over the price +17.1% / 77.0% against +16.8% / 76.6% for the opposite rule; with the value 10%+ over the price the next sale
  came in 3.6% over the price and 17.1% under the value - the price is what a sale brings. Told to Brett: buy by the gap, sell
  on the hold; the rule of g59 needs no change. Still open from the turn before: the CL Value switch on the Trend chart
  ("say build") and whether a build may clear the shows recorded before g59 from the phone (asked, not answered).
- **THE EBAY HARD SEARCH ASKS FOR THE SET FIRST, LOOK AGAIN, THE CERT NUMBER IN SPECIFICATIONS (2026-12-24, patch g126 = phone app g64,
  sw.js ssc-v85; cert_ebay.py on the collector).** Brett, of PSA 148700680 (Charizard #3 Legendary Collection PSA 4): "I did a try eBay hard
  search, and yesterday it found it. Today it didn't. It only lets me do the hard search once ... it is on eBay and is not sold. Also ... we
  should add the cert number to the specifications"; of the build: "make sure that ... the format and design is akin to the other sections".
  WHY IT MISSED (most likely - his own search was not seen): "Charizard PSA 4" brings up 8,300+ listings and only the first 400 are looked
  through, in eBay's Best Match order, which changes; with the set's name in front it was 48. NOW hard() (1) searches name + set (four words at
  most) + grader + grade first and there also reads the titles that carry no card number, then the search as it was; 100 listings read at
  most over both; (2) before either, the listing the slab was found on before is read again (one lookup: the phone sends its item number, kept
  as r.li through a later miss) and shown only when it still states this cert and is live. MESSAGES: the phone's cards are [grader, cert,
  name, grade, number, set, item]; f: 1 = LOOK AGAIN, which runs the hard search afresh although today's miss is kept (as often as he likes;
  20-50 lookups as a rule, about 100 at most, of the 1,500). An older phone's messages still work. After 90 s with no answer the box says so.
  THE PAGE: Cert Number is Specifications' first row (certRow; the number opens the grader's page; no link on a sample slab, no row on a card's
  page or a slab added by name). ON EBAY AND THIS EXACT SLAB ON EBAY ARE SECTIONS LIKE THE REST: .sec-eb, one rose colour for eBay, the button in
  the title bar (ebHead), rows in place of sentences (Hard Search / Listings Read / Without a Cert Number; a miss still never says "not on
  eBay"). Tests on stand-ins: t_eb.py (the collector's side, 19), t13.js (the phone, 27), s13.js (every state at 412 - 320 px). Not tried on
  the real eBay before it went out.
- **THE TREND CHART'S NEW LOOK, CL VALUE ON IT, THE LARGE GRAPH (2026-12-24, patch g127; the website's pop-up, so the phone apps have it
  too; phone app g65, sw.js ssc-v86).** Brett, with a phone picture of Pikachu #SWSH020's Trend: remove the paragraph about PriceCharting's
  blended lines; "instead of having a separate toggle for 9, 8, and 7 ... just have one toggle"; "when I just tap my finger on the
  graph, it'll just automatically pop up. and become larger. But I still want it to be interactable"; "for the top part where the
  buttons are, I would prefer if those were designed better"; "incorporate the ... CL price value versus CL price"; the graph and the
  table "looks good as it is". Mock first (artifact "Trend chart mock"), then "Looks good. Please incorporate."
  THE POP-UP (page/graded.js "the Trend pop-up", body.html #gov, style.css .gt-* / .gp-* / .gb-*): the name, then set · PSA id · Card
  Ladder link; the lines (chips with ✕) + "+ Add Line"; the range 6M 1Y 2Y 5Y All; CL Value / Log Scale / % Change; the small graph as
  it was (860 x 340); the table, with a CL Value column. + Add Line opens a sheet (#gpick): Card Ladder PSA, Card Ladder CGC (grades
  with sales only), PriceCharting (the 10s, and "9.5, 9, 8, 7"). GT_SEL keys as before plus 'pc|mix' = the four blended lines (tr.pm),
  shades of one colour, counted as one of the four lines. PriceCharting has no monthly line under Grade 7 (so 1 and 3 are not in it);
  a lower or half grade's recorded sales are offered only for the grade the pop-up was opened on. A 9.5 / 9 / 8 / 7 opens on Card
  Ladder's line alone (with PriceCharting's toggle it would open on five lines); every other grade on both sides as before.
  CL VALUE (GT_VAL, on at first, localStorage gtr-val): a dashed line beside each CL line. The figure is a 4th element of the trend
  files' cl months (cl_sales.monthly(days, prices, own) -> [YYYY-MM, n, price, value]): the month's last sale - Card Ladder's value
  follows it (research E180) -, or Card Ladder's own value when a read of that month came after the last sale (own_values; on file
  since 2026-10-29). Left out when the month has one sale and the value is that sale: the page then reads the price; a month of more
  sales without it has no value (gtValPts). 5% more bytes. In % Change the value is divided by the PRICE's first month, so the gap stays.
  THE LARGE GRAPH (#gbig, inside #gov; GT_BIG '' | 'big' | 'side', GT_AT = the month read): a tap or click on the small one (a drag still
  reads it: pointer events, touch-action pan-y), drawn at the screen's own size (gtPlot big), the month's figures above it with "CL Price
  Is 10.4% Over CL Value"; Turn Sideways = a CSS quarter turn on an upright phone (months then run down the screen: gtBigMove uses
  clientY); a wide screen gets the wide layout by itself. Esc, and Back in the phone app (app.js popstate -> the frame's gtStepBack()),
  shut the sheet, then the large graph, then the pop-up. Checks: work/site/g126_t1.js (39), older website tests unchanged.

- **PRICECHARTING REFUSES THE SET LISTS; THE DAY'S PRICES COME FROM THE CARD PAGES (2026-12-24; collector.py, build_catalog.py).** Brett: "The
  price charting needs to be fixed regardless." WHAT IT WAS (I had first told him PriceCharting refused all page reads - wrong): since
  2026-12-22 `/console/<set>?format=json`, the machine-readable set list behind the daily walk, answers 403 (WebFetch is refused there too);
  the category page, the ordinary set pages and the card pages answer, robots.txt allows them and the terms page has no clause on automated
  reading. The collector's own fault made it worse: a refused walk stayed "in progress" (a try every 15 min, 249 sets x 3 tries) and the reader
  takes no card page during a walk, so from 08:00 UTC on nothing was read until midnight or a restart (Dec 22: 1,700 pages, Dec 24: 1,915). The site's raw /
  PSA 10 / Grade 9 prices stood at Dec 21 (the snapshots of Dec 22 and 23 are that walk again; none on Dec 24). NOW: 3 refusals in a row end the
  day's walk (PC_FREE_REFUSED; also a walk over 3 h, or a partial one), the card pages go on, the list is asked again once the next morning
  - if they open it again the walk is back by itself. pc_free_from_pages(): pc_free.bin = the last complete walk (kept in
  data/pc_free_base.json.gz) with every card read since at the prices on its own page (its guide_t day); stats src "pages", walk_day, newer.
  The site build takes it as before. SO: a card's price is as old as its last page read (busy cards daily, eBay ones weekly, $50+ two weeks, the rest
  monthly; 2,500 pages a day), a day's change on a card not read that day is 0, and CARDS ADDED TO PRICECHARTING AFTER DEC 21 ARE NOT IN IT. Nothing
  gets around the refusal and nothing should. The download link answers 410 (the subscription ended). TOLD HIM: PriceCharting's API page says data
  gathered from the API or CSV "must be purged after your subscription has ended" - his call, nothing deleted. Also: the list waits when a push is
  running (publish() drops what it is given then). Test on a stand-in PriceCharting: 19 checks, and the old code shown stuck as the log had it.
- **THE TREND CHART TAKES ANY NUMBER OF MONTHS (2026-12-24, patch g128; phone app g66, sw.js ssc-v87).** Brett: "I would also like the option to
  enter the number of months as a variable. Make sure it's inclusion looks aesthetic." A box (.gt-mon, "Months" while empty, "18M" once
  typed) at the end of the range row, in the pop-up and on the large graph. GT_ZOOM = 'all' or a number of months as a string; GT_MON
  (localStorage gtr-mon) = the number last typed: it stays in the box, unlit, when 6M ... All is pressed, and stepping into the box brings
  it back; a number that is one of the presets lights the preset. Drawn 450 ms after the last key (so 18 is not first drawn as 1), at once
  on Enter or on leaving; 1 to 999. The range row and the switches are now made once and only their states change (gtSync), and the
  large graph keeps its frame while a number is being typed (a phone's keyboard changes the screen's height, and a rebuilt box would
  lose the keyboard). On an iPhone the box's words are 16 px: smaller ones make Safari zoom the page. Checks: g128_t1.js (22), g126_t1.js.
- **DETAILS: "USING THE GAP" UNDER CL PRICE VS CL VALUE (2026-12-24, patch g129; phone app g67, sw.js ssc-v88; the phone only).** Brett:
  "add to this section so it describes the differences between CL price and CL value ... I don't know how many cards of our pool have a
  CL value below CL price or vice versa ... buy cards when the CL price is way above the CL value. Well, then should I also sell when
  the CL value is super high ... should I apply it to all kinds ... if the number of cards that have been sold matters ... if I'll be
  able to sell it at the CL price after a 2-month hold ... show any math that's involved, show the tables ... but don't change that
  which is already there" (the ROI page is to be its own section, not this one). app.js dtUse(), appended to the page (DETAILS
  html: dtPrice() + dtUse(); dtPrice untouched - the test compares its words with g66's): a heading, then nine sections - Your Pool
  Today (LIVE: dtGapNow() = kindCount's pool with a value on file, slabs sold last month by ln(price / value) against ln 1.1, for the
  pool and for the ticked kinds; the page is drawn again when new card data arrives: detSig in render's dg), Which Predicts the Next
  Sale (E181 A / B), Why the Gap Pays (ROI = CL Price x (1 - fee) / (CL Value x 0.9) - 1; no gap = -4.6%, break-even 4.8%), Buying by
  the Gap (E181 C + the eight steps), Selling at CL Price, Selling When Value Is Higher (no gain), Kind by Kind, Thin or Busy Slabs,
  What to Do. THE NEW FIGURES = card-data research E182 (notes/23), on E181 C's base (73,205 buys 2022-01 on, every month and kind,
  0.9 x the value paid, sold 2 months on less the fee): price 10%+ above the value made money in 85-91% of Passes / Vintage / Classic
  / CGC older, 78% Fails only its own rule, 69% CGC newer, 65% Market ran, 44% NEW (still a loss: -3.3%); by the month's sales 81 / 83
  / 77 / 59% (the 30+ lines are 47% New / Market ran; without those 79%); the sale 2 months on: -1.3% against the CL price of the buy
  day, 47% at or over it, 70% within 10% under, 84% over the value. Nothing in the buying rule changed. Checks: g129_t1.js (29).
- **DETAILS: WHAT A MISS IS AND WHEN IT IS MEASURED (2026-12-24, patch g130; phone app g68, sw.js ssc-v89; the phone only).** Brett, on "Which
  Predicts the Next Sale": "How were the predict next sale numbers calculated?", then "please fix that part of the details section and
  maybe try to explain it just a little better. Like I didn't know the hold was after month to measure a miss or next sale or what". The
  table had mixed two tests (its first row the very next sale, the rest next month's price). Now "Which Predicts Better" (dtUse's acc()):
  what was done in two sentences, "Nothing is bought or held here", a worked example (Pikachu #SWSH020 PSA 10, September against
  October 2026: 3.5% and 14.2%), Test 1 the very next sale (2 days later at the median; 15.0 / 17.3%, price 10%+ above 17.1 / 21.0,
  value 10%+ above 17.0 / 24.0, closer 56 / 43%), Test 2 one month later (9.3 / 12.6, 9.9 / 20.0, 11.0 / 17.6, 58 / 39%). Selling When
  Value Is Higher says which slabs (price 10%+ above) and when they were sold (2 to 3 months on). RULE FOR THE NEXT PAGES OF DETAILS: a
  table of figures says what was measured, against what and how long after. Checks: g130_t1.js.
- **DETAILS, PAGE 2: DETECTING FRAUD (2026-12-24, patch g131; phone app g69, sw.js ssc-v90; the phone only).** Brett: "add a page called
  detecting fraud. For what the psa and cgc recommends on how they look for fake graded slabs. And what the price checker does, and how
  the thresholds are determined ... and eBay store lookup, tcg store lookup, eBay cert lookup and anything else we do to protect against
  fraud." app.js dtFraud() (its header names every source), one entry more in DETAILS: a table of what can go wrong and who catches it
  (you / the app); The Slab (a real cert number is not proof; PSA's and CGC's own advice in our words, with links); The Price (an example
  of 2 fake sales in 5, the three results, the 12 signs with their limits and how often each fell 25%+, how the limits were set); The
  Seller (both store lookups' limits as tables, the cert lookup's trial); Always On; At the Table. IF A LIMIT CHANGES IN cl_sales.py,
  graded_asks.py, seller_check.py OR TCG_RULE, CHANGE THE PAGE TOO (TCGplayer's are read from TCG_RULE; the rest are written out). The
  figures of the test = card-data research S01 (260,094 cases, each sign alone; the three groups weighted over the price bands: fell 25%+
  in 6 / 8 / 20%, at all in 29 / 37 / 49% of No Sign / Mild / Suspect). Said on the page: the store limits are our judgment and not
  tested; a sign is not proof; 7 in 10 big falls had no sign; the app cannot tell a good fake case from a real one. dtPkNow() counts
  today's slabs by result, live. (A class named "app" is the whole app's own box: never use it inside a page.) Test t14.js (31).

- **DETAILS, PAGE 3: THE 13 KINDS (2026-12-24, patch g132; phone app g70, sw.js ssc-v91; the phone only).** Brett: "do a new page for
  what the 13 kinds are and what roi and chance means and range and why roi is built on 14.1 percent tax and shipping, call the page The
  13 Kinds". app.js dtKinds(), dtDots(), DTK (the kinds in the Kinds list's order, grouped; two keys = Busy and Thin); one entry more in
  DETAILS. How a Slab Gets Its Kind (4 questions, the eras, what breaks a rule: the limits come from fc.level.th); The 13 Kinds, LIVE: each
  kind's Chance and ROI (kindFig - the Kinds pop-up's figures) and Range (rngOf, as ROI) at Show's hold, % under and Range; no hold = 2
  months, and it says so. Chance, ROI and Range: which past slabs count (kind, hold, market level), and the first ticked kind's past
  results as 100 dots with break even, ROI and the two ends (over the 85% cap it says so). How ROI Is Worked Out: one sale to the cent
  ($100, 10% under, sold for $115). Why 14.1% and Shipping: 13.25% x 1.065 (eBay takes its fee on the buyer's sales tax too; the 6.5% is
  our assumption, BUYER_TAX), $4.50 + $0.30 + $0.40; it is eBay's fee, not a tax he pays. Kind ROI and Total ROI. RANGE IN WORDS: at 90%,
  1 in 10 lands under the low end and 1 in 10 over the high end, so 80% land between - not 90%. IF THE RULES, THE KINDS OR THE FEE
  CHANGE, CHANGE THE PAGE TOO. detSig follows this page's settings. Test t15.js (70), on the day's real odds: graded_forecast.py runs here
  on card-data's lines/ alone in 2 minutes (_prep(CD, None, day), build(..., P=P)).

- **HISTORY COUNTS THE CL PRICE - CL VALUE GAP (2026-12-25, patch g133; phone app g71, sw.js ssc-v92; the website's box too).** Brett: "is
  this total roi change incorporated into history yet. If not can we have it so". It was in Records (every show recorded since
  g59 is judged and predicted by Total ROI) but not in How The Model Performs: the replay file held no values, so a month was
  bought at your % under the CL PRICE and Min ROI was held against the kind's ROI. (1) THE FILE: graded_hist.bin's candidates
  carry two more figures, c[13] = the last sale of the month the slab is bought in over that month's price x 1000 - where
  Card Ladder's value stood (its own values are on file since 2026-10-29 only; on 4,819 reads the last sale has the same
  spread as the real value and is within 2% of it in 8 of 10; under 0.3 of the price it is no value: 1000, VALUE_JUNK) - and
  c[14] = the price check's mark on that month's own sales (0 none, 1 recent sales lower, 2 a few high sales:
  cl_sales.signs_of / mark_of; the signs that need sellers, slabs or eBay are not in it). _prep keeps VL and MK. 2.9 -> 3.2 MB.
  (2) THE PHONE: hmdBuy / hmdReal: outlay = value x (1 - your %), chance, net and ROI read from the going price (goingOf), Min
  ROI on the slab's TOTAL ROI, the result = the slab's price a hold later less the fee, on that same outlay. An opened month
  says "All Paid 10% Under CL Value That Month", and Why N Slabs has the kinds and "Total ROI 0% or More" as two steps. An
  older replay file runs as before (value = price). (3) THE WEBSITE: graded_fh.js fhgRows / fhgCell the same way (both agree to
  the cent on the same plan). (4) WHAT IT CHANGED on the real data (10% under, 2-month hold, every kind, Min ROI 0, 3 / 48
  sales, all 27 months with a result): months profited 19 -> 25 of 27; average ROI predicted 6.6 -> 10.3%, actual 9.8 ->
  14.2%; slabs that profited predicted 64 -> 70%, actual 62 -> 70%. At Min ROI 10%: predicted 16.4 -> 19.1%, actual 12.2 ->
  22.8% (the old way promised more than came). Read as upper bounds: the going price's weights were chosen on these months, and
  a vendor who knows the recent sales will not always sell under a low value. Show needed nothing (Total ROI there since g59).

- **DETAILS, PAGE 4: ROI PER SLAB (2026-12-24, patch g134; phone app g72, sw.js ssc-v93; the phone only).** Brett: "add ROI Per Slab. Explain
  which variables the card ROI is dependent on. Then show two numerical examples ... explain how that correction factor is applied, why we
  use it ... Feel free to make interactive ... explain ebay tax, tcg tax, and why we chose 10% by default instead of 14.1% ... looking up a
  cert and seeing if its on ebay, and then demanding a 14.1%". HE KEEPS THE HISTORY TAB FOR A PAGE OF ITS OWN: nothing of it is here.
  app.js dtRoiPage(), one entry more in DETAILS ('roi'). What ROI Depends On (and what only chooses slabs: capital, slabs to buy, min sales,
  buy first, min ROI; shipping cancels out at a % ask, since it comes off the offer). Two real slabs that STAND STILL (DTI: Roaring Moon ex
  #162 PSA 10, price $592.24 / value $496, and Tyranitar V #155 PSA 10, $603.78 / $650, Card Ladder's reads of 12-20 and 12-22; Passes busy,
  2 months, amber: +13.68%, 2,907 cases, chances 85% and 51% from that day's odds): +23.9% and +0.8% at his settings ($20,000, 20 slabs,
  10%, min ROI 5%). The Correction (goingOf) on his $125 / $100 example, with card-data research E183 for why. Try It Yourself and When to
  Ask for 14.1%: sliders (DTR, dtKnob, dtKnobs, dtTap; data-rr / act 'roistep' 'roiset' 'roiwarn'); a slider is never redrawn, only what
  it comes to; nothing touches Show's settings and nothing is sent. The offer rule: 14.1% off the vendor's eBay price beats 10% under the
  CL value while that price is under 1.048 x the value (0.9 / 0.859). Fees checked 2026-12-25: eBay 13.25% + $0.40, on the sales tax too;
  TCGplayer 10.75% (at most $75 a card) + 2.5% of the order with tax + $0.30. IF goingOf, FEE, THE DEFAULT ASK, ebMath OR A FEE CHANGES,
  CHANGE THE PAGE TOO. Test site/g134_t1.js (30): every line by hand and through calc(), the other pages to the letter, 320-430 px.

- **DETAILS, PAGE 5: DIVERSIFYING PORTFOLIO (2026-12-24, patch g135; phone app g73, sw.js ssc-v94; the phone only).** Brett: "make a page
  called Diversifying Portfolio. How do we diversify our card purchases? The more slabs for a given plan, the less risky? And etc." app.js
  DTM (the figures), dtCols (a column chart in HTML), dtMix(), one entry more in DETAILS ('mix'). Measured for it: card-data research E184
  (notes/24) on today's buying rule (10% under the CL value, Total ROI 5%+, 2-month hold, 26 green / amber months). Plans that lost money: 1
  slab 23%, 5 8%, 10 5%, 40 3%; 5 slabs that clear 10% lost as rarely as 20 that clear 5%; one slab with half the money 9% against 5%; two
  grades of one card move together 48%, same set 13%; older eras 3%, newer 7%; the same 12 slabs over 1 / 2 / 3 / 6 shows 7 / 5 / 3 / 1%.
  LIVE: capital and Slabs to Buy (the most for one slab, about how much each, the money a show). Show's How Is This Worked Out said slabs
  "mostly rise and fall together"; they do not on this rule (about a quarter of the swing is the month's), so it now says the app is
  careful and counts it so. OPEN, BRETT IS ASKED: FC_RHO 0.7 makes "Chance Your N Slabs Profit Together" say 84% at 10 slabs where 94%
  profited; 0.3 fits (backlog B34). IF THE CAP, slabsRec OR FC_RHO CHANGES, CHANGE THE PAGE TOO. Test t16.js (44).

- **DETAILS, PAGE 6: MODEL PERFORMANCE (2026-12-25, patch g136; phone app g74, sw.js ssc-v95; the phone only).** Brett: "the last page we
  need is for the history ... name it model performance ... I circled some things that should be made known and specified ... how the
  months profited differs from the chance the plan profits ... what variables on the shows tab that the history is dependent on and how
  those variables might affect it". app.js dtPerf(), DTP (the figures, standing still), DTPS (the toy's plans, the setting on view), one entry
  more in DETAILS ('perf'); act 'mpdot' / 'mppre' / 'mpset' draw only their own box. The History tab's code is untouched. His own screen
  line by line (6-month hold, 40 months back: 23 finished, 7 still holding, 10 red). MONTHS PROFITED = months whose average of 200 plans made
  money (one yes or no a month); CHANCE (actual) = the share of all the plans that did; real months to show it: 2026-08 +1.3% on average with
  127 of 200 plans winning, 2025-08 -2.7% with 32 of 200. CHANGE ONE SETTING = hmdRun on the replay file of 2026-12-24, all 59 months, one
  setting changed from $20,000 / 20 slabs / 10% / 2 months / Min ROI 5% / 3 and 48 sales / every kind / gate on (site/g136_run.js): Min ROI is the
  strongest (0 / 5 / 10 / 20%: +13.9 / 17.8 / 22.6 / 35.5%); shipping and Buy First change nothing. TWO THINGS IT SHOWED, both told to Brett:
  (1) a replay plan does not stop at Slabs to Buy, it fills the capital - about 112 slabs at $20,000 -, so its Chance is that of a big plan (page
  5: a 20-slab plan loses more often); (2) with the market switch off all 29 red months profited too (+24% on average, about 70 slabs passing
  a month). Neither is changed. IF THE REPLAY'S RULES CHANGE, CHANGE THE PAGE TOO. Test site/g136_t1.js.

- **DETAILS, PAGE 7: LIKELIHOOD TO SELL (2026-12-25, patch g137; phone app g75, sw.js ssc-v96; the phone only).** Brett: "add page with why we
  chose min sales last month as 3. And why we chose 48 sales min for past year. And discuss the will it sell section ... call the new page
  Likelihood To Sell". app.js dtSell(), DTL (the figures, standing still), DTLS (Try It Yourself), dtSellNow (live: the priced slabs your minimums
  leave), dtSellBox (the box drawn as sellCard draws it), act 'lkset', one entry more in DETAILS ('sell'); detSig follows the two minimums.
  Measured for it: card-data research E185 (notes/25), 416,665 cases. 48 DOES THE WORK: with 3 sales last month a buyer at the CL price came
  within a month in 39 / 56 / 70 / 80 / 86% (0-11 / 12-23 / 24-47 / 48-95 / 96+ sales a year); a minimum of 24 / 48 / 96 = 87 / 93 / 98%, with
  73 / 46 / 24% of the slabs left. 3 IS A LIGHT CHECK: beside 48 it drops 1 slab in 20; 10 instead of 3 = 82% within a week against 66%, half the
  slabs. A slab that just clears both still reads Slow (39% in a week). IF THE DEFAULTS, wkTag's LIMITS OR THE BOX'S ROWS CHANGE, CHANGE THE PAGE
  TOO. Test t17.js (48).

- **THE CL PRICE IS THE AVERAGE OF THE LAST 5 SALES, AND LAST 5 SALES ON EVERY SLAB (2026-12-25, patch g138; phone app g76, sw.js ssc-v97; the
  phone only - the website keeps the 30-day Hodges-Lehmann price).** Brett: a vendor who opens a card on Card Ladder sees its 5 newest sales, so the
  app should show them, let him switch each one on or off, and give the ROI at the average of the ones left on. His plan at a table: first 10%
  under the CL value (nearly the latest sale); when the vendor points at the other sales, 10% under the average of some of them. An AVERAGE, not
  the Hodges-Lehmann middle: "they're not going to know what that is, nor are they going to know how to calculate it" (measured: 9.6% off the
  next month against 9.5%; the latest sale 12.7%). One Min ROI only; no limit on the % under in History "until we get enough data in field".
  DATA: card-data data/cardladder/recent/ (tools/clingest/cl_recent.py: base.jsonl.gz once, then the ingest files each run's new sales with their
  names); cl_sales.py last_sales / wrong_grade / recent_avg / load_recent_names (RECENT_N 5, RECENT_DAYS 90). data.bin row 13 = [days before the
  read, price, ...] newest first, a MINUS price = its name says another grade (never counted); a card's 12th field = the day its page was read;
  row 12's cheap copies are counted against that average; names in app/names/n<card id % 128>.bin, fetched when a slab is opened. graded_hist.bin
  candidates c[15..18] = the average of the last 2, 3, 4, 5 sales at the end of the buy month / the price bought at x 1000 (c[13] the last one).
  PHONE: Show > Sales in CL Price (settings.recent, 1-5, default 5): recentApply writes the average over r[2] / r[4] (the file's own price stays in
  r[14]), so Cards, Kinds, Slabs to Buy, Will It Sell? and History (hmdBuy) follow it. The model's kinds and odds and the price check are still
  read on the monthly / 30-day price ("30-Day Price" on the Price Check). THE GOING PRICE: a recent-sales-lower mark takes nothing off any more
  (those sales are in the price); a few high sales still 5%. Section Last 5 Sales (salesCard, sl.soff = what was switched by hand, sl.basis 'sales'
  = Use for the Vendor's Price; what it sells for stays the CL price), See the Full Names sideways (salesZoom), As Of the page's read. Not on
  recorded shows' slabs or invented samples. Old files (no row 13, no c[15..18]) still work.
  DETAILS, every figure on the CL price measured again: card-data research E186 (notes/26). Page 1 rewritten where the rule changed, new box
  Bargaining With a Vendor; page 6 When It Buys, a CL Price button under Change One Setting, all figures from the replay of 2026-12-25; page 2, 4
  and 7 only the sentences and figures that became false (page 4's two slabs now at their 5-sale averages, $545.40 and $586.76). The same Min ROI
  lets more slabs through (762 a month against 656), so the replay's average reads a little lower: +16.9% against +17.8% (Min ROI 5%, 2 months).
  IF RECENT_N, RECENT_DAYS OR THE AVERAGE CHANGES, CHANGE cl_sales.py, app.js AND PAGES 1, 4, 6 TOGETHER. Still open: whether the website's CL
  price should follow; Card Ladder's reading order so that the newest sales come in sooner (Brett will ask for it later). Test site/g138_t1.js.

- **THE CL PRICE IS THE 30-DAY HODGES-LEHMANN AGAIN; THE LAST SALES ARE WHAT YOUR ASK IS UNDER (2026-12-25 evening, patch g139; phone app g77,
  sw.js ssc-v98).** The bullet above had it wrong: g76 put the average of the last 5 sales in the CL price's place. Brett: "I hope you didn't
  change cl price calculations. That should have stayed the same with hodges ... Vendors may rely on the average of the most 5 recent sales. I
  am hoping the 5 is ... under priced relative to hodges CL price so that I may get a good deal, and then sell at cl price in the future".
  NEVER CHANGE THE CL PRICE'S RULE WITHOUT HIS WORD. Now: r[2] is never written over (recentApply is gone), the going price and both price-check
  marks are as in g74, row 12's copies are counted against the CL price again (graded_site.ask_counts). Show > Recent Sales to Use
  (settings.recent, 1-5, default 5): 1 = the ask is under the CL Value, exactly g74 (test site/g139_same.js: 18,578 slabs and 29 History / Kinds
  settings, no difference); 2-5 = under the average of that many last sales (calc: x.mid, x.mn, basis 'sales' as the start; rowAvg; rowRho; hmdBuy
  c[13 + nr]). The Ask row names it (askOn). A tap on the CL Value or CL Price box, or the button under Last 5 Sales, sets one slab (sl.basis; the
  start's own value is stored as none). A bought slab keeps what it was bought under (stSet: sl.basis, sl.nr); slabs bought or given a % before
  g77 stay under the value ('ssc-avg77'). Records: settings without `recent` read as 1; a record made on g76 (r[14]) stays under the value.
  DETAILS: pages 1, 2, 4, 6, 7 are back to their g75 text and figures; added: page 1 The Vendor's Last 5 Sales and Bargaining, page 6 When It Buys
  and the Sales Used button. WHAT THE DATA SAYS (card-data research E187, notes/27): the average of 5 is within 5% of the CL price 55% of the time
  and 10%+ under it only 6% - and then the price has dropped to it (sold 9.9% under the CL price 2 months on, 50% made money); one low latest
  sale is luck (22% of the time; 1.6% under, 78%). Moving the 5 sales by the market index changes 1% and predicts no better. Test g139_t1.js.

- **MOST YOU CAN PAY, BESIDE YOU PAY (2026-12-25 night, patch g140; phone app g78, sw.js ssc-v99).** Brett: "Yes, you can add the most you can pay. Add
  it next to the you pay box. And the most you can pay will be whatever the shows tab says." A fourth price box on a slab's and a card's page
  (kpisHtml -> mostHtml, mostPay): the vendor's price at which the slab's Total ROI is exactly Show's Min ROI at Show's hold ("For 10% Min ROI";
  Min ROI 0: "To Break Even"), rounded down so that the price shown clears; the same whatever the ask is under and whatever price is typed. Green
  while You Pay is at or under it, red over it; a dash without odds. The boxes stand two by two now (four in a row would not fit a phone).
  Example: Mewtwo GX #78 PSA 8, 2 months: $612 at 10%, $674 at 0. Test site/g140_t1.js.

- **THE DETAILS NOTES FOLLOW THE RULE (2026-12-26, g141; phone app g79, ssc-v100).** Brett: "I suppose all things are
  dependent now on my min ROI ... please update the notes accordingly in the details section". HIS RULE, as confirmed:
  the Ask (10% under) is only the opening offer; Min ROI is the only price limit. ROI Per Slab got a part "Your Offer
  and Your Limit" with two boxes: What Your Offer Is Based On (Recent Sales to Use: 1 = CL Value, the latest sale with
  Card Ladder's index; 2 to 5 = the plain average of that many sales, no index; Total ROI = (1 + Kind ROI) x expected
  price / what the offer is based on - 1; Roaring Moon ex: +23.9% from its CL Value $496, +12.7% from the average of
  its last 5, $545.40 = DTI.a5) and Most You Can Pay (money back / (1 + Min ROI) - shipping: $547 to break even, $521
  at 5%, $497 at 10%, $455 at 20%). Page 1's Bargaining step 3 points at Most You Can Pay. The WEBSITE's Forecast page
  is unchanged: it still asks under CL Value only, has no Recent Sales to Use and no Most You Can Pay (offered).

- **HISTORY'S OWN SWITCH: YOUR ASK IS UNDER (2026-12-25, g142; phone app g80, ssc-v101).** Brett: "a toggle for basing the model
  off of CL values versus CL price ... I wouldn't use it in the field. But it would be nice to see and compare how the model
  performs"; on where: "having the toggle on history would make sense" (on Show it would move the offers: his Mewtwo $582 ->
  $692). PHONE ONLY. History > How The Model Performs has CL Value | Avg of N | CL Price (N = Show's Recent Sales to Use, else
  5) and a table Side by Side (Avg ROI, Months, Chance: what really happened, the one on view marked). It starts at Show's own;
  a tap changes History alone, nothing is saved, and it goes back to Show's when Recent Sales to Use changes or the app is
  opened again (HMD.ask, HMD.askN, hmdAsk). P.nr: 1 value, 2-5 average, 0 CL price; the expected price (goingOf) is the same
  under each. HMD.runs keeps the three runs until a setting changes (fam); the other two are worked out after the one on view
  (hmdCmpNext). A month's "All Paid 10% Under ..." now names what was used (it said CL Value for an average too). His settings:
  value 23 of 26 months, +21.5%, 90%; average of 5 21 of 26, +18.2%, 81%; CL price 12 of 19, +14.7%, 68%.
  THE 25% STAYS (Brett: "Leave the 25% as it is"): 0.18 of the gap was tested (card-data research E188, notes/28) - the same
  slabs qualify, Most You Can Pay goes up about 1%, and slabs bought at that limit did worse (+6.4% against +7.8%). NOTES:
  Model Performance has a box Your Ask Is Under (DTP.ask) and a CL Price row under Sales Used; ROI Per Slab says 25% of the gap,
  not of the price (dollars would give $118.75, percent $118.22), why not less, and that Most You Can Pay is a last resort (the
  same 664 slabs: +27.2% and 88% at the ask, +7.8% and 65% at the limit).

- **DETAILS, PAGE 8: INVESTING (2026-12-25, patch g143; phone app g81, sw.js ssc-v102; the phone only).** Brett: "I can choose 2 options. I'll
  describe the first option now ... how much I choose to invest, and then how many cycles ... reference the Shows tab parameters ... it would
  assume reinvesting ... loan instead of my own capital ... additional loans ... add another 5,000 ... Do whatever you think is best". THE SECOND
  OPTION IS NOT DESCRIBED YET: its switch goes on top of the page. app.js block 8: ivPlan (kept on the phone, ssc-invest: months, all / part / none
  of the profit reinvested, up to 12 pieces of money, each his own or a loan with a month, a yearly rate and a term), ivRoi (one cycle's ROI =
  Show's Predicted Net Profit % for slabs still to find - IF slabsStats' G / goNet CHANGES, CHANGE ivRoi), ivRun (month by month: sell at Show's
  hold, pay the loans, take profit out, add new money, buy with all cash less the payments due before the next sale; money added between two buys
  waits; a buy only if it sells by the end), ivEven (the ROI at which the plan breaks even). Net profit = what is left once the loans are paid
  off, less his own money = the cycles' profits less the interest. If It Goes Differently runs the same plan at half the ROI, with a month to
  resell, with half the cycles, at 0%. It says how many slabs the last cycle needs (Capital / Slabs to Buy on Show) beside how many like them sold
  last month: the compounding outgrows what can be found long before the arithmetic does. Hold None: it asks for a hold. The red months it names
  (January 2022 to April 2024) are the replay file's levels. Test t18.js (93): against a second ledger on 3,000 made-up plans.

- **THE 3 RULES ARE WARNINGS, AND WHAT A GROUP IS (2026-12-25, g144; phone app g82, ssc-v103).** Brett: "I didn't know that these
  were warnings. And for a price jump, I was confused and thinking that was maybe a good sign". Details > The 13 Kinds: "What
  Breaks a Rule" left the first box for two of its own - The 3 Rules (each a warning, a $100 example, what slabs did 2 months
  later: DTK3, card-data research E189, it stands still) and What a Group Is (one era split into PSA 10 and below; the four groups
  of the newer eras with their 3-month change, live from doc.fc.level.segs). HONEST PART: Price Jumped and Still Falling are mild
  (those slabs still rose, about 3% less than Passes in the same month), Group Ran Up is the strong one (-3.3%, 33% made money).
  THE KINDS STAY BUILT ON SALE PRICES (each month's middle sale, close to the CL price), not on CL values: "I wanted it to be built
  on CL price ... we can keep that as is".
- **THE VENDOR'S PRICE ABOVE LAST 5 SALES, ONE LINK TO CARD LADDER (2026-12-26, patch g145; phone app g83, sw.js ssc-v104; the phone only).** Brett: "move it so
  that the vendor's price section is above the last 5 sales section"; "not for each of the 5 sales, but rather the link that kind of brings up the page and it shows
  the 5 sales for that card". On a slab's page and a card's (slabHtml, cardSheetHtml): priceCard, then salesCard; nothing else moved, no figure changed. In Last 5
  Sales, beside See the Full Names: See on Card Ladder (slBtns / clPage) = https://app.cardladder.com/profiles/<the card's page on file, data.bin card [5]>, the
  website's own link (grClUrl). The address names the CARD, not a grade: no way to open it on one grade is known. No page on file = no link. A "Market Check"
  line on Show (share of slabs sold 5%+ under their CL price, card-data research E191) was offered and Brett said no: do not build it. Test t19.js (28).

- **AVERAGE OR MEDIAN OF THE LAST SALES, AND CARD LADDER'S INDEX (2026-12-26, patch g146; phone app g84, sw.js ssc-v105; the phone only).** Brett, over a
  Kingdra EX PSA 9: "select and toggle for the median, or alternatively the average ... a toggle to apply the index"; "instead of saying CL value, it would say CL
  median of 3"; Show as the default for every card, a slab's page for that one card, History to compare. "Please proceed with all three."
  ON A SLAB (Last 5 Sales): Sales to Use 1-5, a sale on or off by hand, Average | Median with both prices, Adjust by Index, Use Show's Default. What is picked IS the
  CL box (CL Median of 3, the real CL Value in small print) and what the % under is under; the button Use for the Vendor's Price is gone. ONE SALE = THE CL VALUE,
  always. Slab fields nr (how many), smed, sidx, soff; calc(): x.med, x.ix, x.sn, x.sel ('sales' | 'value'). ON SHOW: Average or Median, Adjust Sales by Index
  (settings rmed, ridx, both off to start), only with 2+ Recent Sales to Use. ON HISTORY: Your Ask Is Under = CL Value | Avg of 5 | Median of 5 | CL Price, and its own
  Adjust Sales by Index; nothing on Show moves. CL PRICE, the 25% cut and the kinds are unchanged (compared figure by figure with the build before).
  THE INDEX (card-data research E190, notes/29): Card Ladder's value is the last sale for 14 days, then that sale x its Pokemon's own index. cl_sales.fit_index reads
  the indexes back from its values on file (152,356 values, 2,246 Pokemon; typical miss 1.4% on lines left out); index_factors = 1.0 up to 14 days, 0 = no index
  known (the sale then counts as it sold). data.bin rows: r[15] = a factor x 100000 per sale of r[13] (absent: nothing to move); graded_hist.bin candidates:
  c[19..23] the last five sales over the price x 1000, c[24..28] their factors x 1000 (older files still work, without the median). OFF TO START because it did
  not make the sales a better teller: on sales spread over 22-45 days 26.3% off against 23.0%. It is for a vendor who talks in CL values.
  HISTORY at his settings (59 months, 10 slabs, min ROI 10%, 2-month hold): CL Value +21.5%, 23 of 26 months; Median of 5 +20.5%, 21 of 26; Avg of 5 +18.2%, 21 of
  26; CL Price +14.7%, 12 of 19; with the index: median +19.3%, average +16.3%. Details: page 1 Bargaining and Average, Median and Index; page 4; page 6.
  Tests g145_t1.js / g145_t2.js.

- **ROI STEP BY STEP, AND THE CORRECTION FOLLOWS THE PICK (2026-12-26, patch g147; phone app g85, sw.js ssc-v106; the phone only).** Brett, over a Gengar #94 PSA 9 (CL price
  $388, last sale $163, median of 5 $356) whose Specifications said "CL Price vs Median -20.7%": "wouldn't the CL price versus CL median only consider the 356 and the 388";
  then "show it step by step ... the percents as well as the numbers", three mocks ("start with card ladder price ... the plus or minus is relative to card ladder price";
  "show how the 13.84 figure was derived"), "That's perfect. Please integrate these changes".
  (1) THE CORRECTION: the expected sale (x.go, goingOf) moves a quarter of the way toward WHAT THE CL BOX SHOWS (x.tw: the average or median picked, else the CL value) - it was
  the CL value whatever the pick. Same quarter, same warning cuts, CL PRICE UNTOUCHED; with one sale every slab is as before (tested on all). So Expected to Sell For, the
  chance, Total ROI, Most You Can Pay, the Cards list, Kinds (rowRho) and History (hmdBuy) follow the pick. settings.cut 2 marks the rule; a show recorded before is read
  with cut 1 (toward the value) and a record's line carries its pick (recItem [7]) for So Far. Why (card-data research E192, notes/31): 757 past cases like the Gengar sold 3.6% under
  the CL price; toward the last sale the app expected 21.7% under, toward the median 8.0%. No gain for the plan: History at his settings Median of 5 +19.7%, 20 of 26 (was
  +20.5%, 21), Avg of 5 +17.8%, 20 (was +18.2%, 21); CL value and CL price unchanged. He was told before he said build.
  (2) stepsCard, a section under Last 5 Sales on a slab's, a card's and a recorded slab's page: What You Get Back (CL price, Correction, Warning Cut, Kind's Price Move, eBay Fee,
  Fee on State Tax, Shipping), What You Pay (CL price, "<the pick> Is Lower", "Your N% Under" - both titles follow Show and the slab), Your Profit, Total ROI. Every % is a share
  of the CL price; a step that changes nothing is left out; the dollars add up to the cent. A minus under What You Pay is green.
  (3) SPECIFICATIONS stays as it is ("let's just keep specifications as it is") less CL Price vs Value and Total ROI; Kind ROI says "(At 10% Under)".
  Details: The 13 Kinds, ROI Per Slab (a box ROI Step by Step, the offer, the limit, the correction), Model Performance (its average and median rows measured again). Test g147_t1.js.

- SALES FAR FROM THE CL PRICE, OUT OF THE FORECAST ALONE (2026-12-26, patch g148, phone g86, ssc-v107). Brett saw Show predict +$3,678
  under Median of 5 and +$3,305 under the CL Value, while History has the CL Value ahead. Cause: Still to Find uses the average of every slab
  that passes, and one line (Charizard #11 Evolutions PSA 9: CL price $176.25, last sales $204, $12, $12, $8, $8; 138 sold last month) stood
  there at +624%; without it the median's average is 15.0%, not 20.1% (the CL Value's 19.3%). His word: "I would only like it applied to the
  history as well as the predicted net in the shows tab. I do not want it applied to the [to-]buys and the cards themselves, because I
  still may be able to purchase them at the card show for a good deal". So a sale under a quarter of the CL price or over 4 times it
  (FAR, farSale) is passed over, the next one taking its place (fewer than two left: the CL value), in rowRho (Kinds' counts, Still to Find,
  Investing; there a CL value under a quarter of the price is no gap either) and in hmdMid (History; its CL value had that guard already,
  graded_forecast VALUE_JUNK). calc() - a slab's page, the Cards list, tables, buys, recorded shows - is unchanged, and a FOUND slab counts in
  Predicted Net at its own figures. History, his kinds: Avg of 5 +17.8 -> +16.8%, Median +19.7 -> +18.0%, CL Value +21.5% as before
  (DTP.ask / DTP.set.recent re-measured). The website is unchanged. Test: site/g148_t1.js; the full pool: e190/full_pred.py.

- **14.1% AS THE LAST QUICK BUTTON; HOW MANY SALES THE CL PRICE NEEDS; WHAT CARD LADDER'S INDEX IS (2026-12-26, patch g149; phone app g87, sw.js ssc-v108; the
  phone only).** Brett: "The 14 should be, I believe, 14.1%"; "I'm not sure what the index means or how that number is gathered. Is it specific to set or era or what, or
  the market?"; "How many sales does Hodges require? ... there should be like a table showing like the one that that has been chosen is enough". (1) chipsHtml: 6, 8, 10,
  12, 14.1 - eBay's 13.25% taken on the buyer's 6.5% sales tax too (FEE); at 14.1% under, a sale at the same price breaks even. He calls it "state tax and eBay tax". (2)
  Details page 1, two new boxes: How Many Sales It Needs (DT_NEED, card-data research E194, notes/33: 1 / 2 / 3 / 4 / 5 / 10 / 20 sales miss by 7.7 / 5.7 / 4.7 / 4.0 / 3.6 / 2.4
  / 1.4%, off by 20%+ in 16.5 / 8.9 / 5.2 / 2.9 / 1.9 / 0.4 / 0.1%; the row of 3 marked Minimum; one odd sale still pulls a 3-sale price, not a 4-sale one; live: dtRest, the
  share of his pool resting on 5+ / 3 sales, about 84% / 7%), in place of How the Number of Sales Matters; and What the Index Is (one per Pokemon, all its cards of every set,
  era and grade; Card Ladder's white paper in our words; DT_IX: three Charizards and a Pikachu valued on Dec 20 off sales of Nov 30). THE CL PRICE'S RULE IS UNCHANGED (3
  sales; 30, 60, 90 days): IF IT EVER CHANGES, CHANGE THE PAGE TOO. The first box's 0.3% became 0.4% (the larger run). Test t20.js (42).

- DEEP DISCOUNT ON A SLAB'S PAGE, AND WHAT THE ASK IS UNDER AGAINST THE CL PRICE (2026-12-26, patch g150, phone g88, ssc-v109). Brett: "Now that we
  are purposely looking for cards where CL value is well under CL price do we need to revise our fraud detections and limits"; of the answer
  (card-data research E194: bought under the CL value, the deeper under the CL price the better the slab did - 70% made money paid under
  15% below, 95% at 35-50% - and marked slabs did no worse, 88-89% against 79%; what no sale can show is the slab itself): "Sure but we are
  buying below cl value or cl median 5 or cl mean 5. And selling with respect to cl price". MEASURED FOR EACH BASE (E195; every kind, Min ROI
  10%, 2 months, the vendor's price 35%+ under the CL price): CL value 93% made money, the CL price fell 20%+ in 14%; average of 3 83% / 22%;
  median of 5 78% / 27%; average of 5 70% / 29% (1 in 20 otherwise). HOW MUCH OF THE GAP THE CL PRICE LATER GAVE UP toward the base (unmarked
  slabs, against the month's level slabs): one sale 17% (the app takes a quarter), average of 2 38%, of 3 53% (median 44%), of 4 73% (67%),
  of 5 87% (median 65%) - the app takes a quarter whatever the base (goWay). PROPOSED TO BRETT, NOT BUILT: the share growing with the number of
  sales (0.4 / 0.5 / 0.7 / 0.75, average of 5 0.85); tried in History it moves little (his kinds, median of 5: +18.0 -> +22.4%, 20 of 26
  months and 79% either way) - it would mostly lower Total ROI and Most You Can Pay where several sales are low. BUILT, on his "Sure":
  deepHtml (app.js, DEEP 0.35, DEEP_FELL) - under You Pay (#sh-deep, in priceCard; paintSheet keeps it in step while typing), once the price is
  the VENDOR'S (typed in as a price or a %, or the slab marked Agreed or Bought) and 35%+ under the CL price: "Deep Discount · Check the
  Slab", four checks behind a button (photo, edges, flex, light), and where the base is 25%+ under the CL price how often the price then fell
  20%+ (1 in 7 / 6 / 5 / 4 / 4 by the number of sales). NOT at the app's own ask: a third of all slabs, and a fifth of what the rule buys,
  stand that deep under the CL value before a vendor has said a word (the first draft showed it there). Changes no figure, keeps nothing
  out; not on a sample, not in a recorded show. Details > Detecting Fraud: Deep Discounts. Tests: site/g150_t1.js; measurements
  site/e194_marks.js, e195_bases.js, e195_slope.js, e195_weights.js (card-data research scripts).

- **THE SPIKE CHECK, PART 1: THE CALCULATION IN THE SITE BUILD (2026-12-28; spike_check.py, graded_site.py; the phone's screens came as g152 / g90, next entry but one).**
  Brett, over a Lapras EX #99 PSA 9 (Most You Can Pay $1,757, last sale $1,325): "I thought we were protecting against this ... We need a
  protective measure, not just against Lapras, but all cards"; he wants spikes caught on the way up and down, and not too much blocked.
  Researched in four passes (card-data research E196 - E201, notes 35 - 40), explained to him as three questions and three lights; then:
  "That makes sense please integrate this change into the build and details. Will opus be able to carry this build out? As to save data."
  Answered: partly - the calculation (this entry) by Fable, the screens and the Details page from a written brief (/home/claude/brief-g151).
  spike_check.py (its docstring has the rules, number for number note 40's): for every PSA / CGC line of every Card Ladder page, AS OF THE
  PAGE'S READ DAY and at eight weekly looks before it: (1) DID THE PRICE JUMP - run = the CL price over the middle of its sales of 3 - 6
  months before; 1.5x = a spike; (2) DID ITS PEERS JUMP TOO - the card's other grades, its set, its Pokemon, its era (each "last 60 days
  against 3 - 6 months before"; the middle of the four = its peers); (3) IS IT PROVEN - 3+ sales at 1.4x the old level, the first over 30
  days ago, the newest 3 sales at 90%+ of the CL price, not priced at or above the next grade up. RED: 2x its other grades, or 2x its
  peers, or doubled with the newest 3 sales under 95%, or 3+ warning signs, or not proven and 1.5x beyond its peers; and the SET RULE in the
  newer eras' kinds (up 1.3x while the other cards of its set fell 5%+ last month). AMBER: 1.5x beyond its peers or other grades, not
  proven and 1.25x beyond, newest 3 sales under 90%; WAS RED at one of its last eight weekly looks; an EARLY JUMP (25%+ on the month before
  and beyond its peers' month, a high sale under 30 days old); the set rule in the older eras' kinds. The Pokemon is the card's name on its
  Card Ladder page (cl_sales.poke_name; the research had Card Ladder's index id for under half the pages - measured: 1% of past line-dates
  change level, the results are the same). graded_site.spike_fields (inside try / except, about a minute) settles the set rule with each
  row's kind (doc.fc.sig) and app_doc writes it into app/data.bin: ROW FIELD 16 = [level 0 / 1 / 2, why (bits: spike_check.WHY), the run
  x100, its peers' run x100, other grades, set, Pokemon, era (x100), the newest 3 sales over the CL price x100, high sales in 90 days,
  days since the first, the CL price over the month before x100, its set's last month x100, weeks since it was last red, halfway back to
  its peers over the CL price x1000, the average of its last 4 sales over the CL price x1000] (a clear line that is no spike: the first
  three; no field: not judged), and the doc's "spk" = {t, wave {n, red, share, on}, n [clear, amber, red rows]}. THE WAVE: of the priced
  lines ($50 - 5,000) on pages read in the last 21 days, the share red for a spike reason; 9%+ (1,000+ lines) = on. Build log: "spike
  check: ...". CHECKED: on the weekly grid the module gives the research panel's level on all 15,173 comparable lines (plus 95 more
  "was red" ambers the panel's sampling could not see); on card-data of 23 Dec at his minimums 236 red and 711 amber of 4,718 lines read
  since 3 Dec (the research: 233 / 691 of 4,783); the wave reads 12.5% - ON, as on every weekly date since October. THE PHONE (page/app,
  not published yet): spikeGo lowers what a slab is expected to sell for - amber 10%; red the lowest of 15% lower, halfway back to its
  peers and the average of its last 4 sales with the kind's rise taken out - so the Chance, Total ROI and Most You Can Pay follow (the
  Lapras: about $1,210 at a 10% Min ROI); in a wave a red slab is no buy at any price unless "Count It at the Lower Limit" is tapped on it
  (sl.spOk). WHAT THE RESEARCH MEASURED (34,587 past would-be buys): at his ask red made money 37%, amber 56%, clear 69%; at each
  level's own limit 70 / 65 / 61%; forward test (dates nothing was tuned on): red 69% fell 25%+ in a month, amber 29%, clear 7.5%; 93%
  of collapses were flagged at or before their peak, 15% of the spikes that held were ever red. NOT DONE: History's replay does not use
  the levels (the replay file holds none); the website's Forecast page is unchanged. A phone app from before g90 ignores the new field.

- **DETAILS > THE 13 KINDS: BEYOND HISTORY (g151, phone g89 / ssc-v110, 2026-12-27).** Brett asked what "Not Beyond History" is and why it is there,
  had the rule measured (card-data research E202, note 41: keep it - his plan at 2 months +19.0% with it, +18.5% without; at 3 months +27.0 / +30.7%;
  October 2026, the one top: 158 slabs left out, -13.8% so far against -3.2% for the kept), then: "add this in the details to the 13 Kinds section.
  Explaining what not beyond history means and why it should be included". A box before How ROI Is Worked Out (dtKinds): the rule, what it does on a slab
  and in History, the eras beyond history today (fc.level.beyond, live), why, October as the example, what it cost. DTK4 stands still: re-score
  October 2026 once January 2027's sales are in (E202's scripts) and change it there. The rule itself is unchanged; a narrower one ("the era about
  doubled") would have kept only October out, but that is one case - not built.
- **THE SPIKE CHECK, PART 2: THE SCREENS AND THE DETAILS PAGE (2026-12-28, patch g152; phone app g90, sw.js ssc-v111; the phone only).**
  Built by Opus from /home/claude/brief-g151/BRIEF.md (Brett: "build from the brief"; another chat had taken g151 / g89 meanwhile). As
  briefed: red is no buy while spikes are widespread, with the button. app.js THE SPIKE CHECK block (spOf, spLevel, spWave, spikeGo, spOk,
  spOut, SP_AMBER 0.90, SP_RED 0.85; calc: x.sp, x.spl, x.go0 = the expected sale before the check, x.spK = the kind's middle rise, x.go
  lowered) and its screens: spFacts (the field read out; for red which of the three prices won: a 15% lower, b halfway back, c its last 4
  with the rise taken out), spStep, spHow (the plain-words explanation, one sentence per reason bit set), spCard = the section "Spike Check"
  (.sec-sp, coral; only amber and red, not on invented sample prices): tag Amber / Red / Red · No Buy Now / You Counted It; tiles CL Price
  Jump and Expected to Sell For; three boxes - Did the Price Jump? (Yes / A Little / No + the multiple; CL Price Now, 3-6 Months Ago), Did
  Similar Cards Jump Too? (No / Partly / Yes / In Step; Beyond Similar Cards or Beyond Its Other Grades, then This Grade, Its Other Grades,
  Its Set, Its Pokemon, Its Era, Similar Cards (Middle) - a figure not known is left out), Is the New Price Proven? (Newest 3 Sales · Needs
  90%+, High Sales in 90 Days · Needs 3+, First High Sale · Needs 30+, Next Grade Up when priced at or above it); Other Warnings (was red N
  weeks ago, jumped X% on the month before, up 1.3x while its set fell); Effect on Your Buys; "Judged as of <day> · N Days Ago" when the
  card's page was read 14+ days ago; What Does This Mean? (UI.spHow); Count It at the Lower Limit / Undo (sl.spOk, only red in a wave,
  never on a card's page from Cards). spRow = Specifications' line for a clear slab ("Not Judged · Too Few Sales", "Clear · 1.10x in 3-6
  Months", "Clear · 1.98x, With Similar Cards", "Clear · 1.83x, Proven"; none when the card data predates the check). Also: Price Check's
  tile and explanation name the spike cut apart from its own; ROI Step by Step has a step "Spike Check (Red | Amber)" (the steps still add
  to the cent); a row on Tables / Buys says "Spike · Red | Amber" (a red one in a wave: "Kept Out", dimmed); the Cards list's grade tags a
  "Spike"; Buys "N Slabs Kept Out · Red Spike"; the strip "Not in Your Buys · Red Spike"; records keep spOk (REC_KEYS) and 'spok' works on
  a recorded slab. DETAILS, page 3 "Price Spikes" (dtSpike, after Detecting Fraud): The Problem (the Lapras), The Three Questions, The
  Three Lights, What Red Does to the Price (the Lapras's real field through goingOf / spikeGo with no rise: $2,102.71 expected before,
  15% lower $1,787.30, halfway back $1,900.80, last 4 $1,557.43 -> Most You Can Pay $1,210, DTS_EX), How It Did on Past Buys, Tested on New
  Dates, Caught Before the Fall, When Spikes Are Widespread (LIVE: D.spk.wave and dtSpNow - your pool by light, each card x grade once,
  $50-5,000, your sales minimums), What It Cannot Do. Corrections elsewhere: Detecting Fraud (a row "Price Lifted by High Sales · Spike
  Check" and a link to the page), ROI Per Slab (one sentence: the Spike Check lowers the expected price first), Model Performance (What Does
  Not Change It: past months have no lights). NOT CHANGED, as briefed: the CL price's rule, the 25%, History's replay, the website. "What
  the Index Is" (page 1) still says one index per Pokemon - Card Ladder has ~190; still open. IF spike_check.py's RULES OR spikeGo's CUTS
  CHANGE, CHANGE spHow, spCard's answers AND THE DETAILS PAGE TOO. TESTS (stand-in data and door, nothing sent): /home/claude/work/g89t
  t_core.js (19: the arithmetic; without the field every figure as g89) and t_scr.js (70: without the field every slab page, tab and
  Details page as g89 word for word but for the three corrections; every light and bit on real fields; the wave, the button, the strip,
  Buys; ROI steps to the cent; Details' figures from the app's own code and the live lines at two settings; one-line rows, the strip and
  the Details page at 440 / 412 / 393 / 360 / 320 px; capitals). Screenshots there: sp_*.png, b_*.png, dts_*.png.

- **CL.CSV, THE CARD LADDER PAGES TO READ EVERY DAY (2026-12-28; card-data only, nothing on the site or the phone).** Brett
  is getting a reader of his own from another chat (about 3,000 pages a day) and decided: "we don't even need the card ladder
  prioritization button ... We can simply have it evaluate all 13 kinds. Every day. All 13 kinds that meet our 50 to 5,000
  range and our sold last month, sold last year range. So please update the CSV to include links to those ... reference price
  charting ... new cards that reach our sales minimum ... go into that CSV automatically". card-data data/cl/cl.csv is that
  list (3,216 pages that day), first column exactly scans.csv's ("Cert ID", one =HYPERLINK cell to
  app.cardladder.com/profiles/<pid>), then card, pricecharting_id, why, slabs, sales_12m, last_read, pc_sales_since_read; rows
  in READING ORDER: why "pool" 2,648 (a PSA / CGC grade with CL price $50 - 5,000, 48+ sales in the 12 months to the page's
  last read, 3+ "last month" read three ways - no kind, market or ROI rule; most new PriceCharting sales since the read
  first), "pricecharting" 154 (not in the pool at its last read, but Card Ladder's count + 1.5 x PriceCharting's PSA / CGC
  sales since >= 44 a year, a new sale needed), "near" 414 (the net: a grade with 36+ a year, page read 14+ days ago; ~900
  pages, each back every 14 days), "new" 0 (a card never read, or with no page but a known PSA number -> /profiles/psa-<spec>;
  PriceCharting alone, 3+ last month, 24+ a year). MADE ONCE A DAY BY ITSELF: card-data tools/cl/cl_daily.py maybe(), called at
  the end of tools/clingest/build_ids.py in every Card Ladder ingest, first run from 11:00 UTC; it stages data/cl itself on
  Actions (no workflow change); data/cl/cl_made.json = the day and the counts. THE TEST (card-data
  data/cardladder/priority/newrule_test*.py, README section 9): PriceCharting alone finds 55 - 70% of the pages that newly meet
  the rule with one flag in eight right (its record holds about a third of Card Ladder's yearly sales of a slab); the built
  rule 70 - 86% with a third right; nearly all it misses are "near" pages. data/cl/cl_all.csv = every page on file (15,969;
  it was cl.csv for a day; tools/cl/cl_links.py, by hand, needs data/cardladder/sales/); cl_public_key.csv = Card Ladder's
  public ids (about one in six on our sales is another card's - read its check column). WHAT TO KNOW: a page's last_read
  moves only when a read of it is filed in card-data data/cardladder/lines/ (today only the nightly run through card-inbox
  and the ingest) - reads that do not reach card-data leave the list and the app's prices as they are; where Brett's new
  reader leaves its results was asked and is open. The nightly run in his Chrome keeps its own list (make_refresh.py) and
  does not read cl.csv. The research before it (the funnel, staleness, the kinds over a 2-month hold on CL value and CL
  price, why Min ROI should not steer collection): card-data data/cardladder/priority/README.md.
  THE SAME EVENING THE LIST'S MINIMUM PRICE BECAME $100 (Brett, to bring a day's reading under 2,000 pages: "I say we raise
  minimum to $100"; he had first asked about leaving out negative-ROI slabs - about 1,850 pages would stay, but a negative
  page has a positive slab within a week 52% of the time -, about dropping the kinds that lose at 10% under CL price - New and
  CGC Newer, 2,428 pages left, since only 3 pages hold CGC Newer alone -, and about $75 - 2,228). All 13 kinds stay: 1,963
  pages by the phone's count, 2,043 by the list's own (cl_daily.py BAND 100 - 5,000; the flag's and the net's lower ends 90
  and 80). The phone's Show range is its own setting and was not touched. Because the list runs a little over 2,000 rows a
  day (2,603 that evening with weeks-old reads; about 2,100 once read daily), its rows are in this order: pool pages with a
  new PriceCharting sale since their read (most first), "pricecharting", "new", "near", and LAST the pool pages with no
  PriceCharting sale since their read (oldest read first, so they take turns). card-data priority README sections 10 and 11.
  A CARD'S CGC ID IS NOT A SECOND PAGE (settled the same night; I had told Brett the cards' cl_cgc_profile_id were "5,604
  CGC-only side pages, never read" - wrong). A matched-<spec> page is Card Ladder's ONE page of the card for PSA, CGC,
  Beckett and SGC, and its CGC section carries that CGC id (5,772 of the 5,800 cards with both ids); /profiles/cgc-<n> opens
  the same page - Brett opened both for Blastoise Shadowless #2 (matched-702181, cgc-470772) and sent screenshots: the same
  populations, values and sales. Only 29 cards keep their CGC slabs on a page not read (20 of them on PSA-only psa-<spec>
  pages), none with a CGC grade near the rule. Nothing to add to the list for CGC.

- **DETAILS > CARD LADDER COLLECTOR (g153, 2026-12-28; phone app g91, ssc-v112).** Brett: "In the details section of the app,
  please create a new page called Card Ladder Collector. In there, specify what range we're collecting, say how we're collecting
  on all of the different kinds, estimate how many pages we have to scan ... every page has all of the CGC and PSA recent sales
  for all grades ... card ladder current parameters ... like the time that we collect and then how quickly we collect ... where
  we're going to put our links at, the file and the folder path". Page 10 of DETAILS (key clc, app.js dtCollector): What We
  Collect, What One Page Holds, How Many Pages, All 13 Kinds (counted on the phone, dtClcKinds), Why Read Them Every Day
  (card-data priority README section 2, every kind), How New Cards Get In, The Reading Order, How We Collect Now, Card Ladder's
  Limit, Where the Links Are, What to Know. ITS FIGURES ARE LIVE: card-data tools/cl/cl_daily.py collector() writes
  data/cardladder/collector.json with the daily list (the run's settings are read off tools/clingest/browser's own code),
  graded_site.py load_collector() puts it into app/data.bin as "clc". The limit section's rows and text are in cl_daily.py
  LIMIT, in the private repo, because page/app is public: CHANGE THEM THERE, and keep them out of this file. Without D.clc the
  counts say they come with the next update; locked, that the app must be unlocked. Changing the list's price range or minimums
  in cl_daily.py changes the page by itself.

- **CL-READER, A CHROME EXTENSION (2026-12-28; card-data data/cl/cl-reader/, no README in it - Brett had it removed; see data/cl/README.md).** Brett: "build a An
  extension folder named cl-reader that reads the new site's pages. It keeps its reads the same way cert-reader does: one
  record per page under "records" in the extension's local storage. Each record needs: name ... read_at ... If a page fills in
  later, update the same record. If a page has nothing to read, still leave a record that says so. Let's make sure that we
  keep all reads, no matter what." It keeps everything an open Card Ladder card page holds (the page's own data, as cl_tab.js
  read it); opens nothing, requests nothing. records = {name: record}, always whole; a copy of every read for good under
  keep:<name>, re-reads of a card as changes from the read before (checked before use); no Clear button. open_reads.py opens
  reads outside Chrome; a page opens as cl_ingest.py's "profile_raw". Nothing takes its records into card-data yet.
  FIRST TEST (2026-12-28 23:17 UTC): another chat of Brett's opens the pages and uploads each record as one file to
  driftcodedev/scan-results, folder cl/ (<record name>_<upload ms>.json, 42-747 KB). Five of five were good reads (right cards,
  sales to that day, 30 s apart) and went through card-data's cl_lines.add on a scratch copy: last read Dec 7/9 -> Dec 28,
  2,293 new PSA / CGC sales. Card Ladder's cut-off now lands just under 10,000 sales (9,893, 9,851), so "capped" (>= 10,000)
  says false on a cut-off page - fixed with the intake (next note but one). The copy of the extension in
  driftcodedev/results-links (top-level cl-reader, his one-time yes) is updated only after asking him again.

- **THE NIGHTLY CARD LADDER RUN IN THE BROWSER IS PAUSED SINCE 2026-12-28.** Brett: "let's just not run our card ladder through
  browser at this moment anymore. We'll just put it on pause. Don't remove the files." He is collecting another way now. No
  evening / night / morning checks, no restarts of the two tabs until he asks. All the code stays (card-data tools/clingest);
  the hourly ingest keeps running, because it also makes data/cl/cl.csv every morning.

- **THE CL-READER READS REACH CARD-DATA BY THEMSELVES (2026-12-29).** Brett, asked whether to build "the daily step that
  takes the reads from scan-results -> cl/ into card-data, so the app's prices update. That means reading that folder
  regularly, which needs your OK": "yes please proceed with all that". So scan-results/cl/ may be read regularly, for this
  only, and it is never written (the key is read-only; nothing here deletes there).
  THE WAY IN, with nothing for Brett to do: (1) clreads.py (new; collector.py's fast tick calls clreads.tick(v), its own
  thread, a pass every 10 minutes): scan-results' cl/ ALONE is fetched (scans.sr_repo / sr_folder / sr_get: its own bare,
  tree-less clone, data/scan-results-cl), each new file's bytes go into a small bare repository (data/clreads/box.git)
  and the box's one commit - README.md + reads/<every file waiting> - is force-pushed to CARD-DATA'S BRANCH cl-inbox with
  card-data's deploy key (only the droplet writes that branch; a push sends only the files it did not hold). (2) card-data
  tools/clingest/cl_reads.py, called at the end of cl_ingest.py's main() inside try/except (no workflow change): fetches
  the branch (--no-filter: the checkout is a partial clone), takes every file with no row yet, oldest read first, and
  files each page through cl_ingest.file_pages - the page filing of the nightly run, now a function (lines/, sales/,
  photos/, titles/, recent/, a summary in profiles/ per PriceCharting card of the page) - 5 minutes a run at most. (3)
  Every file taken gets a row in card-data data/cardladder/reads/<YYYY-MM>/reads_<run>.csv (a new file each run): the
  receipt. clreads.py reads the receipts (a bare, tree-less clone of card-data, the five folder listings and the new
  receipts fetched by id) and drops a file from the branch only on its receipt - card-data offline or the ingest failing
  for days loses nothing. Statuses: read / nothing (with the record's reason) / bad (kept whole in reads/bad/) / again.
  A page's card: card_ids.csv cl_profile_id (matched-<n> = psa-<n>: the spelling on file is kept), else the one card
  with that psa_spec; a page of no card is filed without a summary. CAPPED FROM 9,500 SALES (cl_reads.CAP_FROM; cl-reader
  1.1.1 says so too - the results-links copy is still 1.1.0 until Brett says to update it).
  The droplet keeps its notes in data/clreads/state.json (not in the collector's state); the scan-results clone is made
  anew past 300 MB (a partial clone's fetched files are never pruned), the box stops fetching at 1.5 GB. Log lines
  "CL reads: N new read(s) ... passed on ...; M taken there since the last look; K waiting" - counts only, a failure
  said once an hour. THE PRICES FOLLOW at the next site build (10:00 UTC) after the hourly ingest, which GitHub runs
  late at times. Tested on stand-ins (a scan-results whose one commit is replaced, a card-data copy): the five real
  reads + a nothing record + a broken file, new files, lost notes, a lost box, either repository unreachable, 40 files
  in parts, files deleted from scan-results while waiting, a full box; 150 pages filed in 17 s, 262 MB.
  KNOWN: after a gap of weeks a page can show over 3% of its sales on file as taken back, and cl_lines.gone_of then
  drops none ("too many ... none dropped") until new sales bring the share under 3% - seen on 2 of the 5 first reads.
  scan-results/cl/ GROWS by ~150-200 MB a day at 2,000 pages and its listing is fetched whole on every change: the other
  chat should delete files there once they are a few days old (a file with a row in card-data's reads/ is safe to delete).

- **SHOW'S CARD LADDER COLLECTOR BUTTON; THE PAGE OPENS ON WHAT IS ON THE LIST (g154, phone app g92, sw.js ssc-v113; 2026-12-29).**
  Brett, over the mock of 2026-12-28 (a button under Details; "Use Current Show Settings"; his Show's 551 pages first): "Even
  though I previously had different intentions for the card ladder collector button. I think we should still include it. I
  don't want it to reference the parameters that I have set on the shows tab. But I would like to be able to see the number of
  card ladder pages, the number of them in our price range, the number of them in our sales volume range, the not beyond
  history, how many are in the kinds, and then the spike check and price check ... so I know exactly what's being scanned and
  collected." BUILT: Show has a "Card Ladder Collector" button between Details and Sync From Website (data-a "clc", id clc-open)
  that opens the Details page of that name straight from Show - DET.direct: its Back and the phone's Back go to Show and to the
  button, not to the Details list (opened from the list it goes back to the list). No switch, nothing of Show's settings. The
  page now STARTS with: two tiles (Pages on the List = collector.json pages; Slabs That Fit), "What Is on the List" (Step |
  Slabs | Pages: All Card Ladder Pages, Price $100 to $5,000, 3+ a Month 48+ a Year in green = the rule, Not Beyond History),
  "By Kind" (the 13 kinds as Show's Kinds counts them - a slab beyond the history is in no kind - then a Beyond History row and
  All That Fit), "Spike Check" and "Price Check" as one bar each with COUNTS (he asked for slabs, not percents). dtClcNow(band,
  mn) counts on the phone by the list's own rule (collector.json band / min): each card at each grade once, "3+ a month" = last
  calendar month OR the 30 days before the page's read (a row priced on a 30-day window with 3+ sales) - with that the phone's
  pages were 670 of the list's 678 in a third of the cards (646 before), none besides. The old "All 13 Kinds" section went into
  By Kind (dtClcKinds is gone).
  HOW WE COLLECT NOW was the paused browser run (8 PM - 7 AM, 900 a day, "in Chrome on your Mac"): it shows collector.json's
  "how" (rows + text, written in card-data cl_daily.HOW - the public code names no accounts) and "last_run" (cl_daily.last_run():
  the newest run measured from the reads' receipts - from, to, pages read, nothing to read by reason, new sales; runs are told
  apart by a gap of 3 hours), times in Eastern. LIMIT there now says two accounts read, 925 to 950 each.
  FROM THE OTHER CHAT (through Brett, 2026-12-28): about 1,900 pages a night; the list is split in two, a link always belongs to
  the same account, each account reads its half from the top; the run reads down the list until the night's number and stops
  when the list ends; a no-card page leaves a record in cl/, a page that gave nothing or a stop (limit, sign-in, warning) leaves
  none; no link is opened twice within 12 hours; after two pages in a row that gave nothing it stops, saves the two links in
  scan-results cl-stops/ (NOT read by us), mails Brett and leaves them alone for 3 days. Brett plans 2 AM - 10:30 AM Eastern.
  ANSWERED: every row of cl.csv is a page we want read and the rows are in order of need - nothing on it is "not due"; with
  ~2,600 rows and ~1,900 a night the run never gets past the wanted pages, so the list stays whole. card-data: cl_daily.maybe()
  makes the list again after every ingest that filed reads (a page read last night goes to the bottom; replayed on December's
  sales, 0% of a 950-page night read twice in a row against up to 93% with the once-a-day list), a no-card page is left off 14
  days (3 when we have its sales), cl_reads.MAX_S 480 s (the rest of the ingest takes about 3 of its 15 minutes).
  WHEN CARD LADDER UPDATES (asked 2026-12-28): continuously - of 9,407 PSA grades with a sale in the 48 h before a saved read,
  lastSold was the newest sale on 99%; a sale shows 1-3 h after it happens; 40% of a day's sales fall 9 PM - midnight Eastern.
  THE SITE BUILD IS SET FOR 10:00 UTC BUT LANDS 10:30 AM - 3:30 PM EASTERN (every day Dec 16-28), and the "hourly" ingest 2-5
  times a day: a night's reads reach the app the same day about 3 in 4 times at 950 pages, a bit over half at 1,900. Brett
  turned down a change to the site build for it ("No, I'll just change the time that it runs").
  Tests (site/g154_t1.js, Playwright on a third of the cards with a test key): the nine other Details pages and Show unchanged
  but for the button, the steps only narrow, kinds + beyond = the slabs that fit = each bar's total, Show's settings change
  nothing, both ways in and out, 430 / 390 / 360 / 320 px.

- **THE CLEAN-UP OF scan-results cl/ GOES BY AGE, SO cl.csv IS ONLY MADE AGAIN WHILE THE READS GET THROUGH (2026-12-29;
  biotech-catelog b83e252f, card-data b519519).** The reader's chat, through Brett: "The clean-up of cl/ will go by age,
  without looking at taken/: a file is deleted from cl/ 7 days after it was written. Deletion pauses whenever cl.csv has not
  been re-made for 3 nights. A read that was never filed is deleted after 7 days too, so its page should stay due on the list
  until a read of it is filed." And: new reads go to scan-results cl/ only; nothing new goes to card-inbox cl/ (10 test reads
  of Dec 28 are left there - copies of reads we hold; Brett was asked whether to delete them).
  WHAT THAT ASKS OF US: (1) a page stays due until a read of it is FILED - already so (the list goes by lines/ and the
  receipts, never by what was opened). (2) "cl.csv re-made" must MEAN the reads reach card-data. It did not: the list was
  made every day by the clock, also with the droplet's relay down and every read stuck in scan-results - after 3 quiet-
  looking nights nothing would have paused and unfiled reads would have been deleted at 7 days (Brett: "Let's make sure that
  we keep all reads, no matter what"). card-data cannot see scan-results; it can see the cl-inbox branch. So:
  - clreads.py HEART_S = 6 h: a pass that went through whole (scan-results listed, receipts read, new files boxed) makes
    the branch's commit ANEW at least every 6 hours though nothing changed (st["beat"]); a failed pass makes none. The
    commit's date is the relay's sign of life.
  - card-data cl_reads.fetch() leaves the branch as it found it in the local ref refs/cl-inbox/seen (never pushed);
    cl_daily.filing(now), asked in maybe() before EACH making (the daily one and the one after new reads): that ref exists
    (this job's reads step reached the branch), its commit is under RELAY_MAX_H 24 hours old, and no read on the branch
    was made over STUCK_H 30 hours ago and still has no receipt. If one fails, cl.csv / cl_made.json / collector.json stay
    byte for byte ("cl.csv: NOT made again - the reads are not getting through (why)" in the ingest's log) and the next run
    asks again. Worst case from the first unfiled read: bad at 30 h, the reader pauses 3 nights later - before day 7.
    A frozen list costs nothing extra: a list made without the reads would put the same pages on top.
  NOT BUILT: nothing tells Brett's phone when the list freezes (offered). cl_reads.run still stops at a chunk that fails
  to file (it waits for the next run): a page that can never be filed would freeze the list until someone looks.
  THE NAMES FOLDER: card-data data/cardladder/reads/taken/<day>/<same name as in cl/> (empty files; 0b9ec43) was built the
  same day for a clean-up by file name and taken out again in b519519 when the clean-up went by age - nothing reads it.
  Tests: /home/claude/work/clr/t_filing.py (filing() and the gate on a throw-away repository), e2e/run_pass.py with the
  beat set back (new commit at 7 h, none at 5.9 h, none when scan-results cannot be reached), a checkout made as the
  workflow makes it (shallow, blob:none, sparse). On the droplet: the branch's commit went from 01:42 to 02:48 UTC a few
  minutes after the push. THE HOURLY INGEST ALSO MAKES A SHALLOW CLONE OF ALL OF card-inbox's main each run and
  clean_inbox removes only the batches/ and certs/ files it took - nothing large may be left to pile up there.

- **THE LIST IS LONGER THAN A NIGHT, ON PURPOSE (g155, phone app g93, sw.js ssc-v114; card-data f340b33; 2026-12-29).** Brett,
  reading the new Card Ladder Collector page: "it says that there's 2,612 pages on the list ... I didn't know like which ones
  would be a good ones to remove. To get down to get below 2,000 pages because we can only read 2,000 per day", and of the By
  Kind line ("The list does not pick kinds. Whichever ones you turn on in Show, it covers them"): "previously I thought that the
  shows tab didn't have control over which ones are on there". ANSWERED: nothing is removed. 2,612 = 2,043 pages that fit the
  rule (the "about 2,000" from the $100 minimum) + 172 PriceCharting's new sales flag + 397 near the rule and due a re-read. The
  list is in order of need and a night (about 1,900) reads it from the top: that night rows 1 - 1,722 were pool pages with a new
  PriceCharting sale since their read, 1,723 - 1,894 the flagged ones, 1,895 - 2,291 the near ones, 2,292 - 2,612 pool pages
  with no new sale. The 172 and 397 are a backlog of the two weeks nothing was read; once read the list settles near 2,100
  (EXPECT). MEASURED: on a day of Dec 1 - 20 a median 965 of the 2,043 pool pages had a PriceCharting PSA / CGC sale (830 to
  1,235), 1,333 over two days - so a night reads every page that sold and most of the rest, and a quiet page waits one extra
  night at worst. Dropping pages would leave them stale for good (the alternative told to him if he ever wants every page
  every night: a higher minimum price, to be measured first). Show has no control over the list - he had it right.
  THE PAGE: the By Kind line reads "The list covers all 13 kinds, always. Show's settings do not change what is on it."; a
  note under the two tiles ("A night reads about 1,900 of them, starting with the pages that sold. The rest move up the next
  night, so nothing has to come off the list."); How Many Pages ends with Tonight's Order (1. Sold Since Last Read, 2. Newly
  Qualifying and Brand-New, 3. Close to Qualifying, 4. No New Sale Since Last Read, A Night Reads) and says the list settles
  near 2,100. The night's number comes from collector.json "night" (cl_daily.NIGHT = 1900), "moved" was there already; the
  number is not in page/app (the test checks). "Every page at least every other night" is only said while the list is at
  most 1.4 nights long. Test: site/g155_t1.js (data without night / moved, a list shorter than a night, one far longer).

- **FLAGGED SLABS IN HISTORY AND IN SHOW'S ESTIMATE: SPIKE LIGHTS OUT, PRICE MARKS KEEP THEIR CUT (2026-12-29; card-data research
  E204, notes/43; the research - what was built of it the same day is the next entry).** Brett: "For history should we include or omit cards with penalty suppositions:
  fraud suspects and peak suspects ... the penalties that we impose are unlikely to be agreed by the dealer", then "do whatever
  you think is best, whatever is most representative of the history ... run as many tests ... do it offline. We don't have to
  change the build or the app yet." FIRST, WHAT IS TRUE TODAY: neither Show's estimate nor History assumes a dealer gives extra - a
  flagged slab is costed at the same ask (x.pay; hmdBuy's out), the penalty lowers what it is expected to SELL for (x.go) and it
  counts only if its Total ROI still clears Min ROI; History applies the price check's mark (replay field 14) and NO spike check
  (the replay holds no lights). MEASURED with the app's own History code (hmdBuy / hmdRows patched, as E202) on the full replay
  /home/claude/work/hist6.json (59 months, 142,096 slab-months), every candidate given the price check's tier on the buy month's
  sales and the spike check's level from spike_check.py run AS OF 119 past dates (the day before the buy month, its 15th - used -
  and its last day): at his ask (every kind, 30,064 slabs) clear 64.5% made money, amber 53.7%, red 41.6%; no mark 63.0%, recent
  sales lower 58.0%, a few high sales 68.0%. PRICE MARKS: after their own cut the marked slabs still a buy did as well as clean
  ones (his plan 106 slabs: 71.7%, typical +13.5%, against 74.9%, +13.3%); leaving them out costs (ask under the CL value +33.8%
  -> +25.8%; Min ROI 15% +22.4 -> +20.9). SPIKE LIGHTS: no cut mends them - his plan, amber after a 10% cut 43.8% made money (32
  slabs), 15% 44.4%; at 3 months amber cut 20 / 25 / 30%: 44 / 33 / 25% against 90.3% clean - for a lit slab the predicted ROI
  means nothing (under the median of 5 the ask itself is at the spike's level). The wave month (October 2026's buys, one month
  on): red 0 of 10 made money, typical -39.7%. HIS HISTORY ($20,000, 10 slabs, 10% under the median of 5, 3+ / 48+, Min ROI 10%,
  np_b cm_b cm_t): 2 months as now +19.0% (23 of 29 months up) -> marks cut, spike lights out +19.8% (25 of 29); 1 month worst
  -17.2% -> -8.1%; 3 months +27.0 -> +27.7%; every flagged slab out +19.6%; both cut as Buys does today +19.8%. VERDICT TOLD TO
  HIM: spike lights (amber AND red) out of Buys, Show's estimate and History, with the slab's "Count It at the Lower Limit" as
  the way back (today that is red in a wave only: spOut); price marks as now; History needs the past lights. A quick look given
  to him before the run (a third of the cards, 22 marked slabs, "59% against 82%") pointed the wrong way for the marks - told.
  Harness: /home/claude/work/flags (spikes_past.py,
  flags_build.py, flags_run.js + serve/ with a test key, an_*.py), copied to card-data research scripts/flags_in_history/.

- **HISTORY AND SHOW'S ESTIMATE LEAVE SPIKE-FLAGGED SLABS OUT; YOUR BUYS KEEPS THEM (2026-12-29, g156; phone app g94, ssc-v115).**
  Brett, on the verdict above: "I like all your suggestions, but as for the spike rules, or as for spike flag slabs, I would like
  to leave them in buys. When I click on the listing, I'll be able to see that it was flagged anyways. But yes, I'm okay with the
  other things. Please do that and then update the history notes accordingly. Also, please update the history page in the details
  section." SO: Your Buys is untouched (plan(): the light's cut, spOut for a red one in a wave), the Price Check is untouched,
  and three things were built.
  (1) THE PAST LIGHTS ON FILE - spike_past.py (new, repo root; spike_check.py itself is NOT changed, only called). The replay
  decides in month m and buys in m + 1; a candidate's light is the module's own AS OF THE 15TH OF THE BUY MONTH (the build day
  while that is ahead): compute() cuts every page's sales at that day, takes every page as read that day and runs
  spike_check.run. One file a decision month in card-data, data/cardladder/spike_past/<YYYY-MM>.json.gz {v, month, asof, made,
  final, n, counts, wave, lit: {page: {grade key: [level before the set rule, set rule 0/1, why]}}} (only the lit lines; gzip
  without a time stamp, so the same record gives the same bytes). final = made 10+ days after the 15th (FINAL_AFTER_D): never
  worked out again - History stays as it was measured, though a page read later can bring older sales; to make a month again,
  delete its file. Past(store, pages, meta, today).month(m) reads a final month, works out a missing or not final one (the newest
  first, MAX_NEW 3 a build - in the ordinary run the newest month alone, 10 - 45 s), and done() stages what it wrote with `git
  add`, so THE SITE WORKFLOW'S OWN SAVE STEP COMMITS IT (its `git commit` takes whatever is staged; the folder is inside the
  build's sparse checkout of data/cardladder/; no workflow change). The 59 months 2022-01..2026-11 were made on 2026-12-29 with
  `python spike_past.py /home/claude/card-data/data 2026-12-29` (two processes, ~12 min) and committed by hand (card-data
  b57e7ce, 964 KB): line for line the research's "B" runs (181,799 lit lines, none differs). The CLI takes the pages' eras from
  the data kit, the site build from its own cards (spike_past.meta_of, as spike_fields): on a part build 0.5 - 0.8% of a
  month's lit lines differed. IN JANUARY the site build makes 2026-12 for the first time (as of the build day until Jan 15, final
  from Jan 25): look for "graded replay: spike lights as of the 15th of each buy month - N months on file, 1 worked out now" in
  the build log, and for the file in card-data.
  (2) THE REPLAY: graded_forecast.build_hist(..., spikes=Past) appends to every candidate field 29 = its light with the set rule
  settled by the kind it had that month (spike_past.level: 0 clear or not judged, 1 amber, 2 red; null: no lights on file for
  that month) and doc.spk {v, day 15, asof [a month], final, lit}. Without spikes (a run of the file on its own): 29 fields as
  before. A failure in that step is caught: the replay then carries no lights (never no replay). graded_site.py hands it the
  store, the pages (clk) and the meta. The website's own History (graded_fh.js) reads by position and is unchanged.
  (3) THE PHONE (page/app/app.js): hmdRows skips a candidate with c[29] > 0 after the kinds test (fun has a fifth count; a
  month opened lists "No Spike Light"; "No Spike Lights on File for This Month" where a month has none; the top note adds
  "Spike-flagged slabs are left out."); hmdHasSpk(). slabsStats: item() returns false for a real slab with x.spl > 0 (o.lit; the
  line "N Spike-Flagged Slab(s) Not Counted", id sb-lit) - bought or in the buys -, and the slabs still to find come from
  kindStats(true) -> kindCount(true): the same counts without the rows with a light (its own cache, KST.key2 / cnt2); the
  recommended number of slabs still reads kindStats(). ivRoi (Details > Investment) takes its ROI from kindStats(true) too, its
  slab count from kindStats(). A lit slab's Spike Check card: "Show's Estimate and History · Not Counted" (#sh-sp-est). Details >
  Model Performance: step 3, a Flagged Slabs box (DTP.flag: E204's shares - clear 75%, amber 57%, red 40%, amber after a 10% cut
  44%; no warning 75%, warning with the price lowered 72%), "What Does Not Change It" lost its Spike Check row; Price Spikes: a
  Buys, Estimate and History box, its "History: not yet" row gone. ALL OF DTP.set / ask / mo / two WERE MEASURED AGAIN with the
  new rule on the replay of 2026-12-29 (card-data research scripts/flags_in_history/dtp_jobs.py + dtp_run.js; base: +17.8%, 25
  of 27, chance 93%, 571 slabs passing a month - 656 before; run without the lights the same jobs give the page's old figures,
  so the jobs are the old ones and what moved is the rule), DTK4.cost too (+19.8% / +19.3% at 2 months, +27.7% / +30.8% at 3;
  DTK4.after is still E202's, to be redone with the re-score). DTP.you is still his screen of 2026-12-24.
  CHECKED: the built app's History on the research replay with the STORED lights = E204's "marks cut, spike lights out" month by
  month, 59 of 59 in all twelve combinations of plan, ask and hold (e204_check.js); on today's replay his plan reads +19.8% and
  25 of 29 at 2 months. g156_t1.js (37 checks: History with lights / without / a month without; Show's figures against the build
  before; Your Buys word for word as before; the Kinds pop-up's counts as before; the Details pages at 320 - 430), t_spike_past.py
  (23), t_hist_spk.py (6), a part site build with the two newest months taken out of a copy of the store (worked out by the build,
  70 s). NOT CHECKABLE FROM HERE: the live replay file (encrypted with the real key) - the build log's line above is the sign.
  IF BRETT LATER WANTS A LIT SLAB COUNTED IN SHOW'S ESTIMATE: item() in slabsStats is the one place. Test folders:
  /home/claude/work/g156 (e204, h7, h7old, h7none, g93: `python3 -m http.server 8769` there).

- **A "CHANCE + ROI" BUY FIRST BUTTON WOULD NOT HELP; THE BUTTONS DO NOT STEER HISTORY (2026-12-29, research E205 - nothing
  built).** Brett: "Should we some how include roi and chance as a weight ... I want to corroborate with you that these
  buttons work on history ... another button ... Chance plus ROI ... only if it improves our model ... It may only work
  when we have the button set to CL value ... Please don't do anything to the build." card-data data/graded/research
  notes/44, results/E205_*, scripts/chance_plus_roi/. (A) History's baskets are bought in a random order whatever Buy First
  says (hmdCell; hmdRows sorts by the button "for the list only"): the same slabs qualify in 59 of 59 months, his plan
  +19.79% against +19.75%, 25 of 29 both - the hundredths differ only because the 200 baskets are shuffled, with a fixed
  seed, from a list that arrives sorted by the button (noise, no preference; do not "fix" it without being asked). In Your
  Buys and on Cards the buttons do decide who gets the money when it runs out (54 slabs, $3,000: 15 against 14 slabs, 13
  in both). (B) 13 orders against Most Money on every slab History would buy (the app's own hmdRows; his kinds and every
  kind; under the CL value, the median and average of 5, the CL price; 1 to 3 months): the two buttons, Chance then ROI,
  the Chance without its 85% cap, Chance x ROI, rank blends at 25 / 50 / 75%, ROI at the kind's 25% and 10% outcome, at its
  mean, log growth, ROI over spread. THE TEST THAT COUNTS is a show where the money is the limit (300 shows a month, 40
  qualifying slabs found, $5,000, at most $1,000 a slab): over 16 settings the edge on Most Money was Chance x ROI -0.07
  points of ROI, blend 25% -0.05, Chance then ROI -0.34, Best Chance -0.47, as found -1.22; no blend clearly ahead
  anywhere, nor safer (shows that made money, the worst show in ten: equal to about a point); under the CL value, where he
  thought it might work, the blends were level or a little behind. WHY: the app's Chance and its predicted ROI come from
  the same two things - the kind's table and the slab's discount - so inside a kind they are one order (rank correlation
  1.00), across a month 0.86-0.99; under the CL value 55-84% of his qualifying slabs sit at the Chance's 85% cap, so Best
  Chance cannot tell them apart (its first ten made +30% where Most Money's made +44%). A Chance requirement beside Min
  ROI did no better than a slightly higher Min ROI. So: NO NEW BUTTON; Most Money is the better of the two; a second
  opinion on a slab would need something its ROI does not know (the tie-breaker, the sales count and the price were tried:
  nothing). Whether to keep Best Chance is Brett's call - not asked, nothing changed.
- **AUGUST 2026, THE FIRST GREEN MONTH THAT LOST - A DIAGNOSIS, NOTHING BUILT (2026-12-29, research E206).** Brett, over
  History's "Aug 26" (predicted +19.2%, real -0.9%, 1,723 slabs passed): "Does the 1,723 slabs mean like different cards and
  different grades? ... why did this month not perform well? The market was green and we had 1,723 available options. It
  makes me think something is off in the model." card-data data/graded/research notes/45, results/E206_*,
  scripts/aug_2026_green_month/, backlog B36. A SLAB = a card at a grade (1,307 slabs on the local copy were 957 cards).
  NO BUG - the month rebuilds the same way (his screen: 20 slabs, 3+ / 48+ sales, every kind but new and newer CGC, median
  of 5 with the index; the local copy fits its odds on every linked card, the site on the listed ones, so its last funnel
  line reads 1,307 and -3.6% where his reads 1,723 and -0.9%) - BUT A BLIND SPOT: THE MODEL CANNOT SEE A TOP. 88% of the
  slabs that passed were Modern / Contemporary PSA; at a 10% ask they were ~12% under the CL price and needed +2% of price
  to break even (had prices stood still: -1.4%); green's table said +20% in 2 months; they fell 5-8% (33% made money; the
  older eras +7%, 71%). Modern had run ~+50% February -> June 2026 and slipped every month but one since. WHY THEY WERE
  LET IN: "its segment ran 22%+ in 3 months" (nf_b / nf_t) held every modern line out in May and June; it looks back 3
  months; in August all ~2,000 came back at once, which lifted the share passing 19% -> 43.2% (green from 40%; September
  39.8%) - one lapse both released the lines and made the month green. Record at those settings: green 8 of 9 months up,
  amber 16 of 18; the three losers (2025-08, 2025-09, 2026-08) were all bought near the top of a modern run. TRIED, all on
  every month: the green months with the amber odds known then (August 2026 still -4.6%; more per dollar, less money to
  work); a falling segment as a warning (no - in green months it did better: the dip to buy); a longer memory for "ran"
  (August 2026 -> +11.0%, but 27 months +14.4% -> +15.9% with the months up unchanged and the dollars -7% to +5%: not
  enough to build on one month). A large count in a green month is one bet, not many: 30-160 slabs pass in an amber
  month, 800-1,700 in a green one. If Brett asks for a guard, start from B36 (the model's own segment run over 4-6
  months; a green by under 5 points of share as amber; a warning on Show) and test it on every month first.
- **A GUARD FOR TOPS? NONE EARNS A BUILD (2026-12-29, research E207 - nothing built).** Brett's "Yes, please." to researching
  a guard before any build. card-data data/graded/research notes/46, results/E207_*, scripts/top_guards/ (a research copy
  of graded_forecast.py with ONE hook - the segment's run as the rule sees it; hook off = the site's replay to the last
  figure; the repo's file is untouched), backlog B36 done, B37 open. (1) THE EVIDENCE, the model's own segments: in the
  month right AFTER a Modern / Contemporary segment stops running its lines did as badly as during the run (2 months on:
  +0.7% at the middle, 42% of segment-months above the +2% break-even, against +0.5% / 45% during it; 12 segment-months,
  4 run endings); from the second month on the dip was the one to buy (+8%, +20%, +27%). The older eras show nothing of
  the kind (during a run +10.9%, 95%). A falling segment is no warning (down 10%+: +17%). (2) THIRTEEN GUARDS THROUGH THE
  WHOLE MODEL (cells, share, level, odds tables rebuilt; the phone app's own History; four plans, holds 1-3): memory +1
  month = steadier-looking months (July 2024 and August 2026 turn amber, 1,307 -> 214 slabs) but the same dollars (-6% to
  +15% by plan and hold) and August 2026 still loses (-4.5%: the slabs that fell most were two months past their run);
  memory +2 turns August 2026 to +11.9% but its second month rests on that month alone (section 1 says +8%, 88% there)
  and it costs 8-10% of the dollars at 3 months; memory +3, green from 45-50% passing, a 6-month run, the rule for
  Contemporary alone: worse. None moves the 2025 losses (they hit every era). (3) No reading of the market marks a top;
  the one tendency: months with the index 25%+ above its 12-month average made +9.7% against +18.1%. (4) What fell in
  August 2026 was the CONTEMPORARY era: 62% of the slabs that passed, ROI -11.1%, 26% made money (Modern -0.7%, the
  older eras up); Contemporary alone is up in 17 of 23 months, the other eras 22-25 of 24-27; the app has no era switch.
  (5) THE GUARD THAT WORKS IS THE ASK: 15% under the median of 5 instead of 10% -> 25 of 27 months up, worst -10.3%,
  dollars +52%, August 2026 +3.2%; 20% -> 26 of 27, worst -5.4%. Raising Min ROI instead does nothing. IF BRETT ASKS TO
  BUILD: memory +1 is the only defensible rule change (one line in _model: the segment "ran" this month or last) and it
  needs every Details figure re-measured; before that, score the months decided 2026-09 to 2026-11 under it (B37, from
  February 2027). Ideas not tested: "if prices stand still" beside the predicted profit; an era switch among the kinds.
## THE ANDROID APP - "Slab Scanner" for the Pixel (2026-12-16, a0 / a1; android/)
Brett bought a Pixel 11 Pro (Dec 15) and asked what a native app could record that the web link cannot ("if we can collect
the most data as we possibly can, it may assist in our building of the barcode scanner"), then: "YES PLEASE build ... get
this app to record all of the data". Built the same evening. NOTHING OF IT HAS RUN ON A PHONE HERE (no Android device or
emulator on this side): the first run on his Pixel is the test - read his first files and messages with that in mind.
- WHERE: android/ (Gradle project, plain Java on the Android framework, no AndroidX / Kotlin / Compose in our own code;
  app id io.github.driftcodedev.slabscanner; minSdk 29, target / compile 35; AGP 8.7.3, Gradle 8.11.1, JDK 17).
  The one library: Google's ML Kit barcode reader (com.google.mlkit:barcode-scanning:17.3.0, model packed in), touched
  only by GoogleReader.java. arm64 only (abiFilters). The version is slabVersion in android/app/build.gradle (a1) -
  raise it with every build that changes what the app does; it is in every file name and report.
- HOW IT IS BUILT AND INSTALLED: .github/workflows/android.yml ("Android app": a push to main under android/, or
  dispatch) builds on GitHub, publishes slab-scanner.apk on the release tagged "android" -
  https://github.com/driftcodedev/biotech-catelog/releases/download/android/slab-scanner.apk (public; Brett opens the link
  on the Pixel, Install / Update) - and force-pushes build.log + status.json {run, status, commit, at, apkBytes,
  apkSha256} to the one-commit branch android-build (`git fetch origin android-build; git show FETCH_HEAD:status.json`
  / `:build.log`). About a minute a build. THE SIGNING KEY was made by the first build and is kept in the PRIVATE repo
  card-data, tools/android/slabscanner.keystore (checked out with the existing secret DATA_REPO_TOKEN); every build
  signs with it, so an update installs over the app - if that file is lost, the app must be removed from the phone
  before a new one installs. versionCode = the workflow's run number. The workflow file went in through the signed-in
  Chrome's upload page (the only route for workflow files); everything under android/ is pushed from the sandbox
  (`git push origin HEAD:main` works there; gh does not).
- CHECKING HERE BEFORE A PUSH: the sandbox cannot reach Google's Maven or the Android SDK (the proxy refuses them), so
  there is no Gradle build here. $S/android/check.sh type-checks every Java file but GoogleReader.java against
  android.jar of API 35 (a sparse clone of github.com/Sable/android-platforms, android-35/android.jar) with javac
  -source 8, a stand-in LambdaMetafactory and stand-ins for BuildConfig and GoogleReader ($S/android/stub). Write Java 8
  level code and only the framework's API; GoogleReader.java is compiled for the first time on GitHub, so keep it tiny.
  Pure-Java pieces (FrameStats, Certs, Motion.fixed) are run on the JVM here (android/jt in the scratchpad): the
  picture's movement is measured to a dot on shifted made-up pictures, 2.5 ms a 12-megapixel frame.
- a0 (MainActivity, CamInfo, Share, App): the camera report - every key the phone gives for every camera and physical
  lens, sizes and rates, sensors - as a page ("Copy this page") and a file ("Send the camera report",
  Downloads/SlabScanner/slab-android-a0-camera-<time>.json). A crash is written to files/last-crash.txt and shown on
  the first screen at the next start.
- a1 (TestActivity + Cam, Frame, FrameStats, Motion, Readers, GoogleReader, Certs, TestPlan, TestRun): THE TEST RECORDER.
  Cam (Camera2): opens the combined back camera; "Auto" lets the phone choose the lens for the zoom (each frame says
  which, LOGICAL_MULTI_CAMERA_ACTIVE_PHYSICAL_ID), a named lens BINDS the preview and the 12 MP grey picture to that
  physical lens (OutputConfiguration.setPhysicalCameraId; refused -> the combined camera zoomed to that lens, noted);
  shutter by hand = AE off with a LIGHT LOOP of our own (light = ISO x seconds the phone's own exposure settled on; with
  a fixed shutter ISO = light / shutter, corrected gently toward the brightness the phone's exposure had; it waits 12
  frames of the phone's own exposure first; Android has no "no slower than" as the iPhone has); focus automatic / held
  / swept (25 positions far -> nearest, 300 ms each, then the sharpest held; the sharpness by position is an event);
  lamp; "least clean-up" (noise reduction minimal / off, edge off). Every frame: the grey plane copied into a pooled
  buffer (8 x 12 MB), FrameStats on EVERY frame (Laplacian sharpness of a 512 patch where the codes were, mean change,
  brightness mean / 1% / 99%, blown-out per mille, the picture's shift by column / row sums), then two reader threads
  (Readers): Google's reader on the whole frame (W), four quarters (Q), nine pieces (N) in turn - which of the three a
  12 MP frame needs is one of the questions. A slab number (Certs.certOf = the web app's and iPhone app's rule)
  counts at 2 frames (ITF 3); the printed sheets' 400 numbers are in Certs.SHEETS, so a test says how many it read right
  and how many are on no sheet. Motion: gyroscope, accelerometer, gravity, linear acceleration, rotation vectors,
  magnetometer, light, pressure, proximity at SENSOR_DELAY_FASTEST (HIGH_SAMPLING_RATE_SENSORS), time-stamped on the
  frames' clock. TestPlan a1, 8 tests that set every switch themselves (3-2-1, record, stop, save, next): 1x lens
  12 in; 2x at 2 ft (phone chooses); 5x at 2 ft (phone chooses: which lens, does it focus); 5x lens alone at 2 ft with a
  focus sweep; 5x lens alone at 3 ft with a shutter sweep (auto, 1/60 ... 1/2000, 2.5 s each); 5x lens alone 3 ft moving
  at 1/500; 5x lens alone 4 ft; his choice (the switches are his).
- THE FILES (TestRun; Downloads/SlabScanner via MediaStore, no permission needed): slab-android-a1-tNN-<date>-<time>.zip
  = report.json (totals, every code with its place on the sheet, reading by way W / Q / N, events), frames.json (52
  fields a frame - "fields" / "fieldNotes" say what each is - and the codes of each frame read with their corners),
  motion.json, camera.json (the camera report + everything the camera reported for the first and last frame), and
  frames as the camera gave them: frame-NN-<ms>ms-<W>x<H>.y8d = the grey plane row by row, each byte as its difference
  from the byte to its left (first byte of a row as it is, modulo 256: a running sum along each row gives the picture
  back). A PART STAYS UNDER 24 MB (so Brett can attach it in the chat from the Pixel: + > Files > Downloads >
  SlabScanner; the chat's limit is 30 MB a file): frames that do not fit go into ...-more1.zip, -more2.zip. A bigger
  binary cannot come through the Google Drive connector (it returns base64 into the conversation); the other route is
  Drive -> downloaded on the Mac into ~/scan-test.
- a2 = ROUND 1 ON BRETT'S REAL CONDITIONS (2026-12-15 evening, after the app installed: "i am trying to avoid doing 5x.
  using the lowest zoom possible. That way I can capture everything without even really aiming my phone like a sniper";
  "I would prefer to not do random experiments that don't fit my interests"; "I'd rather simulate the real experiments
  first ... then different lighting conditions, maybe glares"). HIS SET-UP, the same for every test until it reads well:
  four printed sheets (laminated, glare slight) taped side by side on a table a little under waist height; the light left
  as it is; he stands beside the table (6 ft tall) with the phone angled down, "45 degree-ish" - the app logs the tilt, so
  it need not be exact; 2 to 3 feet measured with a ruler FROM THE TOP EDGE OF THE SHEETS toward where the phone is held;
  when asked to pan he moves as he would along a show case (one natural speed). 1 ft is easy and needs little testing.
  What he was told first: 1x at 12 MP cannot read at 2-3 ft (about 0.8 / 0.65 / 0.55 dots a thin bar at 2 / 2.5 / 3 ft
  if the main lens is like the iPhone's; a read needs 1.2-1.5), 2x from the main sensor's centre would give 1.6 / 1.3 /
  1.1 IF the phone gives real detail at 2x, the 5x lens 2.7 at 3 ft; and the main camera at its full 50 MP would be 1x's
  field with 2x's detail (no aiming) if the phone hands that to an app - the camera report says (he was asked for the
  file). TestPlan a2: (1) 1 ft, 1x, still, 8 s; (2-4) THE ZOOM LADDER at 2, 2.5 and 3 ft, held still on the middle of the
  four sheets: the phone chooses the lens, zoom 1x / 2x / 3x / 5x for 4 s each (Test.zoomSteps, a beep at each change, one
  lossless frame a step); (5) his choice. A reading belongs to the step whose zoom the frame itself reports
  (TestRun.stepCodes); the result on screen and report.json ("bySteps", "slabNumbersReadByStep") say what each zoom
  read and from which lens. The distance box is pre-filled per test (Test.inches). ROUND 2, after these files are read:
  panning at his show speed at the zoom that won for each distance, the shutter changing each pass (and more frames
  kept, as JPEG); then other light and glare. The a1 tests of the 5x lens alone are out of the plan (the switches still
  do them).
- ROUND 1'S FILES (a2 build 7, five zips attached in the chat 2026-12-15 20:43-20:47 Eastern; unpacked in the session's
  $S/px/t01..t05, tools $S/px/an: rep.py the reports, fr.py per zoom step, cam.py the camera report, own.py our reader
  against Google's on each kept frame, spec.py a frame's fine detail by band, y8.py .y8d -> PNG; $S/px/rd/read.js =
  page/app's finder.js + zxing under Node on a .y8d - CAPS=1 lifts the finder's phone limits). THE RECORDER WORKED AT THE
  FIRST RUN: 4032x3024 at 29.8 a second, no frame lost, 8-11 frames a second read, sensors at 400 a second, a 16-second
  test with four lossless frames = 21 MB (the .y8d frames pack to ~5 MB each).
  THE PIXEL 11 PRO'S CAMERAS (camera.json; Android 17, API 37, Tensor G6, 512 MB heap): camera 0 = lenses 2 / 3 / 4.
  MAIN (2): 6.9 mm f/1.68, sensor 9.79 x 7.35 mm, 8160x6128 at full size, 4080x3064 binned, focal length 2,815 dots
  binned (5,630 full), focuses from 105 mm, ISO 24-6023 (analog to 376), OIS. LONG (4): 19.5 mm f/2.84 = 4.39x,
  8064x6048 full, 12,348 dots binned, FOCUSES FROM 300 mm (the iPhone 18's long lens: 1.16 m), OIS. WIDE (3): 2.0 mm.
  Live YUV up to 4032x3024 at 30 (16:9 sizes at 60); NO full-size YUV, but RAW10 AT FULL SIZE, 8160x6128, 24 A SECOND
  (the maximum-resolution stream map; android.sensor.pixelMode can be set); zoom 0.5-30x; per-lens settings an app may
  give: zoom, focus distance, exposure time, ISO. Frames on the motion sensors' clock. The camera also reports, as
  vendor keys in every result, a LASER DISTANCE (com.google.pixel.experimental2024.afTofTargetDistancesMeter,
  afEstimatedObjectDistanceDiopter) and the lights' flicker (120 Hz) - not yet logged per frame.
  WHAT ROUND 1 FOUND: (1) ZOOM ON THE MAIN LENS IS ENLARGEMENT: at 2 and 2.5 ft the phone stayed on lens 2 for 2x, 3x
  and 5x, and the frames' spectrum falls off exactly at 1/2, 1/3, 1/5 of the 1x frame's limit - no detail gained.
  (2) The phone chose the long lens only at 3 ft (5x); one such frame holds ~45 codes of a sheet (about one sheet in
  view: aiming). (3) GOOGLE'S READER: a whole 12 MP frame reads NOTHING (it shrinks its input; 25-40 ms), 4 pieces 5.5
  codes a frame, 9 pieces 26 (430 ms) at 9 inches; it needs codes ~175+ dots long; and it MISREADS ITF - every wrong
  number was ITF (first digit pairs wrong: 47474703, 90474703 for 96474703), 5 counted in the close test and 8 in the
  60-second one although each needed 3 frames. OUR READER on the same kept frames: 41 right against 6 (9 in, 1x), 29
  against 17 + 2 wrong (3 ft, long lens, 1/40 s), 9 against 0 (1x, codes 96-112 dots long, ~18 in), NO wrong number in
  any frame; ~0.45 s a frame under Node. So our reader goes into the app; Google's stays as a second witness at most.
  (4) His distances: with the tape at 2 and 2.5 ft from the top of the paper the codes read were 18-22 in from the lens
  (the near rows), at 3 ft ~29 in; tilt 27-43 degrees from straight down; the phone's own exposure 1/30-1/120 at ISO
  45-260 (bright room, 120 Hz flicker seen); a hand held "still" moved the picture 0.5-5 dots a frame at 1x. (5) 1x at
  12 MP ends near 18 in even with our reader. (6) "Aim at the middle of the sheets" put the zoomed views on the gap
  between two sheets - say "a sheet in the middle" next time. He taped sheets 8, 2, 5, 4.
- a3 = ROUND 1b, THE FULL SENSOR (Cam's full mode; Want.full, the Picture switch "50 MP raw"): a session of the screen's
  picture + RAW10 at the largest maximum-resolution size, both outputs marked for the sensor's full-size mode
  (addSensorPixelModeUsed), every request with SENSOR_PIXEL_MODE = MAXIMUM_RESOLUTION, zoom 1 (refused with the screen's
  picture -> tried without: the screen stays dark, the recording works). Each raw frame is added up 2 x 2 (one red, two
  green, one blue dot: grey with no colour arithmetic) and toned -> the usual 12 MP road (measures, Google's reader,
  the numbers on screen). grabFull() keeps the next raw picture WHOLE: TestActivity.full writes it as four quarters,
  full-<ms>ms-8160x6128-q<k>-at-<x>-<y>-4080x3064.y8m = the top 8 of each dot's 10 bits in the sensor's colour pattern,
  each byte as its difference from the byte two to its left (its own colour); the pattern, black level (255.8 of 1023)
  and colour gains (R 1.94, B 2.00) are in camera.json. TestPlan a3: 2, 2.5 and 3 ft, 6 s each, held still, two raw
  frames kept from each; the on-screen count does not matter - the frames are read here. THE QUESTION: is the detail
  real (on paper 1.6 / 1.3 / 1.1 dots a thin bar at 2 / 2.5 / 3 ft, the 1x field), i.e. can he stand 2-2.5 ft back and
  have everything in view read with no zoom and no aiming. If yes: our reader on the raw picture (find the codes in the
  added-up picture, read them in the full one). If no: the long lens bound by hand (it focuses from 1 ft) and a pan.
  The raw arithmetic was checked on the JVM on made-up data (android/jt/T4.java in the scratchpad).
- a4 = MORE DATA IN EVERY TEST'S FILE (same evening, before he ran a3; Brett: "are we able to collect all of the data that
  we need? Is there any other data that we could possibly collect to assist us in building this barcode scanner? If yes,
  then please add them"). The plan is a3's (the full sensor at 2, 2.5, 3 ft). Added, all found in round 1's own files:
  (1) with EVERY frame the Pixel's own values, taken by name from what the camera reports (TestRun.VENDOR; 13 more
  fields at the end of a frames.json row): the LASER range finder (afTofTargetDistancesMeter - three numbers, the 2nd and
  3rd metres; also on the screen as "laser 28-31 in"), the camera's own estimate of the subject's distance and its range,
  "too close", the sensor's temperature, the lights' flicker in Hz, the lens stabilizer's angle at seven moments of the
  frame (with their times), the binning, its motion statistics; (2) results.json: EVERYTHING the camera reports, key by
  key, twice a second (so a value nobody thought of is still there) - with the lens shading map switched on in every
  request (what flattens a raw picture's brightness and colour across the field); (3) view-NN-<ms>ms.jpg: a quarter-size
  picture of what the camera saw, once a second (round 1's aim onto the gap between sheets was only found in the kept
  frames); (4) report.json phoneLog: heat status and headroom, battery degrees and current, app and native memory every
  two seconds (the full sensor at 24 a second is the heaviest thing asked of the phone so far); (5) motion.json: the
  phone's own sensors too - the light sensor on the BACK (com.google.sensor.rear_light: the light the camera looks at),
  the colour sensor, the motion chip's temperature. STILL NOT COLLECTED, told to him: what OUR reader makes of every
  frame (every box it finds with its grey line - the data its decoder is tuned on); that needs our reader in the app.
- a5 (same evening; Brett: "it is weird to me that I have to click a link to install it every time. Where with my
  iPhone, you could just install it for me"): THE APP UPDATES ITSELF (Updater.java, the first screen). It asks
  raw.githubusercontent.com/.../android-build/status.json for the newest build's number; when higher than its own
  (BuildConfig.SLAB_BUILD = the workflow's run number) an "Update to build N" button shows; a tap downloads the release's
  file straight into an Android install session (PackageInstaller), checks its SHA-256 against status.json's, and
  commits - Android asks him to confirm (the first time also to allow Slab Scanner to install apps), and refuses any
  file not signed with the app's key. Permissions INTERNET and REQUEST_INSTALL_PACKAGES; MainActivity is singleTop and
  takes Android's answer in onNewIntent. The link is needed ONCE more (to get a5 on); after that: open the app, tap
  Update. (There is no equivalent of the iPhone route here: that was Xcode on his Mac pushing to the phone at one click;
  Android's would be adb from the Mac, which needs developer mode on the phone and tools on the Mac.) ALSO IN a5: the
  full-sensor tests step the shutter - the phone's own, 1/250, 1/500, three seconds each (9 s a test) - with ONE raw
  frame from each step, taken at a still moment (the gyroscope under 0.025 rad/s within 0.6 s, else under 0.05 within
  1.2 s, else at once; event "full-frame-asked"): round 1's exposures were 1/30-1/120 s, where a hand's tremble of
  0.035-0.07 rad/s is 3-7 dots of the full sensor uncorrected - the test must not fail on blur. He was also asked for ONE
  50-megapixel photo from the Pixel's own Camera app at 2.5 ft: the ceiling of what that sensor resolves, and the
  answer even if the raw mode should not open.
- a5'S FILES: THE FULL SENSOR READS WHERE 12 MP READS NOTHING (2026-12-16 02:26-02:28 UTC, tests 1-3 whole, test 4 only
  its first part; Brett: "I can only add 20 attachments at most ... Make sure that it's not more than 20 attachments
  next time" - a test with three raw frames was 4-5 files, so the round was 15+; and "please wait for the next build
  until I've sent the picture" - the 50 MP Camera-app photo, to be sent when asked for). THE MODE WORKS: the session
  opened with the screen, 8160 x 6128 RAW10 at 25.7 frames a second, none lost, 10 ms a frame to copy and add up, heat
  status 0 (the sensor 40 -> 47 C, the battery 28 -> 35 C over four tests in three minutes: watch it on long runs). THE
  RAW FRAME IS QUAD-BAYER, NOT A PLAIN BAYER: 2 x 2 dots of one colour (rows 0-1: G G B B, rows 2-3: R R G G), black
  level 64 of 1023 = 16 OF 255 (camera.json's 256 is of the 12-bit 4095; the frame's own dynamicBlackLevel says 64), on
  white paper green 2.1 times red and 1.9 times blue. A GREY PICTURE AT THE FULL SIZE: (dot - 16) x its colour's gain
  (taken from the paper itself: bright 4 x 4 cells, median green / red and green / blue) - black print on white paper
  is colourless, so every dot is then a grey sample. A BUG THIS SHOWED: Cam.java's tone table takes 64 off (not 16) and
  adds up 2 x 2 dots without the gains, so the phone's own picture in this mode (screen, view-*.jpg, what Google's
  reader got) is too dark and chequered; the kept raw frames are untouched. TO FIX IN THE NEXT BUILD. OUR READER
  (finder.js + zxing under Node, 0.5-1.0 s a 50 MP frame here) ON ONE FRAME, right codes / wrong, sheet 2 whole and
  part of sheet 8 in view; by the codes' size the phone was 19, 23 and 29 inches away at the tape's 24, 30 and 36 (the
  tape runs from the sheet's FAR edge; tilt 28-38 degrees from straight down):
    tape 2 ft   own shutter 1/30 ISO 87: 3 (taken while the phone turned 0.36 rad/s and the lens refocused)
                1/250 ISO 500: 17, smoothed 38     1/500 ISO 1053: 2, smoothed 33     (12 MP: 2, 7, 13)
    tape 2.5 ft 1/30 ISO 85: 47 (43 of sheet 2's 50)   1/250 ISO 615: 27, smoothed 43   1/500 ISO 1235: 8, smoothed 30
                (12 MP: 0, 1, 0)
    tape 3 ft   1/30 ISO 82: 33     1/250 ISO 500: 19, smoothed 20     1/500 ISO 1109: 9, smoothed 9     (12 MP: 0, 0, 0)
  No wrong number among the sure and strong readings of any unsmoothed frame. "Smoothed" = a 2 x 2 mean or a Gaussian of
  0.7 dots before reading (the better of the two): GRAIN, not blur, is what the fast shutter costs in his room (the
  paper's grain 5 of 215 at ISO 85, 14 at ISO 500-600, 18 at ISO 1100-1300); smoothing hurts the clean 1/30 frame (47 ->
  34) and a Gaussian of 1.0 dots once made a wrong reading STRONG (6250188380), so smoothing must follow the ISO and
  two witnesses stay the rule. His room is dim (1/30 at ISO 85 at f/1.68, the phone's light sensor 55-160 lux); a show
  hall should allow 1/125-1/250 at a few hundred ISO. THE OTHER LIMIT IS DEPTH OF FIELD: in every frame the misses on
  sheet 2 are the rows at its near edge (focus sat an inch or two behind the middle) - the lens opening is 4.1 mm, so a
  point 4% nearer or farther than the focus is already smeared over one thin bar; a deep case seen at an angle will
  want the focus stepped through its depth, frame by frame (not built, not yet measured). Google's reader read nothing
  in any of the four tests. Vendor values in this mode: the laser distance and the stabilizer's path come back EMPTY,
  the subject distance and sensor temperature are there. He held the phone upright, so the SHORT side of the picture
  ran along the row of sheets (21 in wide at 19 in, two sheets); sideways it would be 33 in at 23 in. Tools (the
  session's $S/px/an, to be written again from this note if gone): full.py (quarters -> mosaic: per row a running sum
  of every second byte, modulo 256), grey.py (the grey picture, and its 2 x 2 mean as the 12 MP comparison), den.py
  (smoothed copies, the grain), own5.py (read.js on each, scored against app.js TEST_SHEETS), crop.py.
- THE 50 MP PHOTO NEVER ARRIVED AS ONE: Brett attached it in the chat and it came as 1661 x 2212 (the app shrinks
  photos; no EXIF) - useless for the bars, good for seeing his set-up: sheets 8 and 2 on a wood-grain table, black tape
  at the edges, the tape measure from sheet 2's far edge. A photo for analysis has to come inside a file: a6's
  "Add a Camera photo to the files (full size)" button packs the picked photo untouched into a zip in
  Downloads/SlabScanner (several of 26 MB when it is bigger: <name>.partKofN, to be joined) and puts it on the list.
- a6 (2026-12-16; Brett had asked for the build to wait for the photo, then sent it): OUR OWN READER IN THE APP, ON THE
  FULL SENSOR, AND ROUND 2 (moving).
  WHAT WAS SETTLED ON THE NINE REAL FRAMES FIRST (the build machine, no wrong number in any of it):
  (1) THE TONE: the reader was tuned on finished pictures and undoes their curve itself (x ^ 1.6); fed the raw
  picture's linear grey it read 162 codes over the nine frames, fed (linear) ^ 0.625 - white paper at 215 before the
  power - 217 (0.5: 223, 0.4: 218, 0.75: 198). (2) PIECES: the picture cut in 3 x 2 pieces overlapping 320 dots
  (2936 x 3224 each) read 234 against 217 for 2 x 2 (4240 x 3224), in less time - the finder's limits bind less with a
  wood-grain table in view; limits in the app: 160 patches cut, 120 kept, 400 ms of cutting a piece. (3) GRAIN: a
  2 x 2 mean before reading (in linear light) at ISO 500-1300: 33 -> 38, 37 -> 47, 8 -> 34, 15 -> 36 codes at 19-23 in,
  25 -> 24 and 9 -> 14 at 29 in; at ISO 85 it costs (46 -> 39, 36 -> 22): so from ISO 250 (OurReader.SMOOTH_ISO) only.
  With all three the nine frames read about 290 where the first pass read 162.
  THE CODE: Raw.java (plain Java, tested on the build machine on a real frame: 46 codes from its pieces, 37 from the
  grainy frame smoothed against 19 not; 11-17 ms a piece there) - Raw.measure: the 16 phases of the 4 x 4 colour
  pattern on the nearly-white cells of every 8th cell -> quad or plain pattern told from the picture, the gains held
  within 15% of the camera's own white balance (COLOR_CORRECTION_GAINS), black from SENSOR_DYNAMIC_BLACK_LEVEL;
  Raw.tile: a piece as grey from all 10 bits (two tables: phase -> linear 0..4095, then the tone), smoothed or not;
  Raw.bin: the 2 x 2 add-up with the same grey (the dark-picture bug is gone: the phone's own picture in this mode
  shows the whole scene again). Cam: onRaw measures the tone (every 12th frame and each copied one), wantHold() ->
  the next raw frame is copied whole into ONE direct buffer (Cam.Hold, 62 MB, reference-counted: copied again only
  when nobody holds it) -> Sink.held(). OurReader.java: a WebView of 2 x 2 dots in the test screen's picture area
  loads https://appassets.androidplatform.net/app/reader.html?n=4 - every address answered by shouldInterceptRequest
  from the app's assets (nothing on the network); the page (android/app/src/main/assets/reader.html) starts 4 threads
  of reader-worker.js, which importScripts the WEBSITE'S OWN scan-worker.js (finder.js, zxing): PAGE/APP IS AN ASSET
  FOLDER OF THE APP (build.gradle: assets.srcDirs += ['../../page/app']) - one copy of the reader for the website and
  the app, and the app has it at whatever page/app holds WHEN IT IS BUILT (the Android workflow runs on changes under
  android/ only: after a change to page/app's reader raise slabVersion to rebuild). A free thread GETs /frame: the app
  answers with 32 bytes (little-endian ints: piece id, width, height, flags - 1 = log every box, 8 = stop -, x0, y0,
  picture, piece) + the grey bytes, cut when the stream is first read (waits 250 ms for a picture, else the numbers
  alone); the answer comes back through the JavaScript interface SlabApp.result (JSON: the readings with class A sure /
  B strong / C weak / D faint, the timings, every box). A picture is "through" when its six pieces are answered
  (given up after 6 s); TestActivity.frame() tallies: one reading a code a picture, A 2 points, B 1, C and D a half,
  counted at 2 with one not D (the web app's rule). While no test records the reader takes a picture every 1.2 s only
  (gapMs; four threads without pause heat the phone); recording: every picture it can. Google's reader gets no frames
  in full-sensor mode while ours is up. Tested here: the page in Chromium against a stand-in for the app
  ($S/android/rt serve.py + page_test.py: 46 codes, as under Node), the hand-out of pieces with stand-in threads
  ($S/android/jt6/T6.java with three fake android.os classes: every piece once, pictures in order, the copy free after
  stop, the idle gap). NOT TESTABLE HERE: the WebView itself on the phone (do its threads' requests reach
  shouldInterceptRequest; how long a piece takes there - Node: 140-690 ms a piece, 0.7-1.4 s a picture on one thread).
  When it does not start the test still records (Google's reader, the kept raw frames) and report.json says why
  (ourReader.state, startLog).
  THE FILE: report.json ourReader {ran, state, threads, browser, startLog, counted, onThePrintedSheets, onNoSheet,
  timing (a piece's read / cut / hand-over ms, a picture's whole ms), bySteps (pictures, right codes a picture as it is
  and smoothed, right numbers seen), list}; ours.json: every picture read - iso, shutter, smooth, step, tone - with
  its pieces (thread, ms, the readings with corners, t = the reader's own account with every box: the web app's
  BOX_FIELDS, positions in the piece); a kept raw picture is one the reader read (event "full-frame-kept ... camera
  frame N" = ours.json n): four quarters, or - a moving test - ONE WINDOW of a quarter of the sensor around the codes
  last read (full-<ms>ms-8160x6128-win-at-<x>-<y>-4080x3064.y8m). No 12 MP frame is kept in this mode. Parts of 26 MB.
  ROUND 2 (TestPlan a6; Brett's set-up as before): 1 "2.5 feet, held still" 10 s, one whole raw frame kept (the phone's
  reader against the build machine's on the same dots; pictures a second); 2-4 "2.5 / 2 / 3 feet, moving" 40 s each:
  he moves along the sheets as at a show while the shutter goes own -> 1/125 -> 1/250 -> 1/500 (10 s each, a beep),
  every other picture smoothed from ISO 250 (SMOOTH_EVERY_OTHER), one raw window kept a step; 5 your choice. Two files
  a test: 8 + the photo's = 9 attachments (his limit is 20; a5's round was 15 for three tests).
  BUILT: run 11 (commit db1037f, 14.8 MB) at the first try; the APK was downloaded here (the release link answers
  through the session's proxy) and checked: assets finder.js, scan-worker.js, zxing/reader.js, zxing/zxing_reader.wasm
  byte for byte page/app's, reader.html and reader-worker.js in, OurReader and Raw in the code. Run 12: a new version
  also empties the list of files to send ("Send all" then holds this round only; the old files stay in Downloads).
  STILL OPEN: the real scanner (a WebView on page/app with a bridge, as the iPhone app's WebApp.swift / sscNative);
  focus stepped through a deep case; find on the added-up picture and cut at full size (speed); video.
- a6'S FILES, ROUND 2 (2026-12-16 ~03:10 UTC, ten zips, build 12; Brett: "Please stop with the your choice test"): OUR
  READER RUNS ON THE PHONE AND COUNTS WHILE HE MOVES - AT A FAST SHUTTER. Its four threads were up 0.37 s after the
  screen opened. On the kept still frame the phone read 33 right codes and the build machine 32 from the same raw dots:
  the pipeline on the phone is the one tested here. Counted (two sightings; none wrong in any test; nine wrong sightings
  in 321 pictures, two of them class B, none seen twice): held still at 2.5 ft 49 (one sheet and its neighbours' edges
  in view), 40 of them by 1.4 s; MOVING along the four sheets (200 codes) at 2.5 ft 173, at 2 ft 176, at 3 ft 128;
  "your choice" (3 ft, stillish) 38. Time: 2.5 pictures a second - a picture ~600 ms: copy and cut 35 ms a piece, hand
  to the page 86, grey to four bytes 24, read 105 (find 50, grey-line 34).
  HIS SPEED: the picture moves 1,000-2,700 dots of the full sensor a second while he walks the phone along (median
  1,000-1,200, a tenth of the time over 2,200-2,700). A picture is smeared by speed x shutter: at 1/30-1/125 s that is
  8-35 dots and 9% of such pictures had any code. Right codes a picture by smear (dots): 0-1: 20 as it is / 32
  smoothed; 1-2: 12 / 28; 3-5: ~12; 5-8: 8 / 3; over 8: ~1. Even "held still" at 1/30 a picture smeared over 2.5 dots
  read 3-7 codes where one under 1.5 read 33-41. AT 1/500 s WITH SMOOTHING a picture gave 19 / 36 / 27 right codes
  (2.5 / 2 / 3 ft) against 4 / 6 / 9 as it is - the grain of a fast shutter in his room (1/30 s at ISO 71-90 is what
  the phone's own exposure takes there) is the cost, and the 2 x 2 mean pays it.
  TWO FAULTS OF a6 spoiled the 1/250 steps: (1) THE FIXED SHUTTER'S EXPOSURE RAN AWAY - Cam's loop holds the grey
  picture's mean at what the phone's own exposure gave, and a6 made the grey picture by dividing by the raw picture's
  own white, so its mean no longer says anything of the exposure: white 108-209 of 959 (dark) in two tests' 1/250
  step, 959 (blown out, ISO to 2,962) in the third; (2) smoothing went by ISO >= 250, and a dark picture at a low ISO
  number is as grainy as a bright one at a high one. HEAT: battery 26.7 -> 37.5 C over the round, thermal status 1
  from the third test's end; pictures a second 2.8 -> 1.85 -> 1.4, a piece's read 73 -> 119 -> 200 ms.
  OFFLINE on the twelve kept windows: the app's 2 x 2 mean was best or equal best of six smoothings (1/500 windows: as
  it is 11 / 7 / 3 right codes, 2 x 2 mean 34 / 38 / 11, 3 x 3 added up 32 / 38 / 10, 3 x 3 mean 31 / 35 / 4).
  GRAIN (Raw.measure, new): the spread of the four green dots of a cell on white paper, as a share of white - 0.025
  at 1/30 ISO 85, 0.045-0.048 at 1/120, 0.064-0.073 at 1/250, 0.080-0.093 at 1/500 in his room; smoothing helps from
  about 0.035 (it cost the clean frame 32 -> 27). With grain ADDED to the clean frame (a simulation): at 0.085 as it
  is 13 / once 26 / twice 16; 0.12 (about 1/1000): 0 / 24 / 12; 0.17 (about 1/2000): 0 / 8 / 15; 0.24: 0 / 0 / 3.
  Analysis tools in the session's scratchpad (px/an/ours.py one line a picture, win.py the kept windows).
- a7 (2026-12-16), ROUND 3: HOW FAST A SHUTTER WHILE MOVING. (1) Smoothing goes by the picture's GRAIN:
  OurReader.SMOOTH_GRAIN 0.035 -> Raw.tile level 1 (the 2 x 2 mean), SMOOTH_HEAVY 0.145 -> level 2 (that mean twice: a
  3 x 3 mean weighted to the middle; exact against a plain version on a real frame, jt/T9, 17 ms a piece); a test's
  SMOOTH_COMPARE reads every other heavy-grain picture at level 1 so the two are compared on real pictures (the 0.145
  comes from the simulation only). RFrame.level; ours.json pictures carry smooth 0 / 1 / 2, grain and white. (2) A
  fixed shutter's exposure in full-sensor mode follows the RAW picture's white (Cam.whiteServo: x0.7 over 780, x0.87
  over 660, x1.07 under 340, never under a third of nor over 1.6 times what the phone's own exposure last asked for;
  the tone is measured every 6th frame then); the mean loop is off there; Cam.meter(900) lets the phone's own exposure
  run during a test's countdown, when the phone is aimed. NOTE: the post-raw sensitivity boost does not reach a raw
  picture - past the sensor's top ISO the raw picture is simply darker and grainier (the tone evens it). (3) A
  picture that moved over SMEAR_MAX 6 full-sensor dots during its exposure (the shift between two frames x 2 x
  exposure / frame time) is not copied nor read (Cam.holdOk; report picturesNotReadForSmear); a frame kept for the
  file is taken whatever its smear (wantHoldAnyway). (4) TestPlan a7: THREE tests, "2.5 / 3 / 2 feet, moving", 30 s
  each, shutter 1/500 -> 1/1000 -> 1/2000 (10 s each, a beep), one raw window kept a step, two files a test = 6
  attachments; NO "Your choice" test (the switches are hidden when no test is free; after the last test the screen
  says to tap Send all files). Checked here: compile, T9 (the levels), T6 (hand-out, the level rule), T5 / T8.
  WHAT ROUND 3 SHOULD SAY: right codes a picture at each shutter against smear and grain (is 1/1000 better than 1/500
  at his speed? is 1/2000 past what the light allows?), once against twice smoothed at 1/2000, whether the exposure
  holds (white 340-660), how many were counted of 200 in 30 s. Then the scanner's shutter rule (probably: as fast as
  the grain allows, by the light), other light, glare, and the real scanner.
  BUILT: run 13 (commit 5d6ce59, 03:40 UTC) at the first try; the APK downloaded here and checked (sha as status.json,
  version a7 and the new texts in the code).
- a7'S FILES, ROUND 3 (2026-12-16 03:42-03:44 UTC, six zips, build 13): COUNTED IN 30 SECONDS, NONE WRONG - 184 of
  the four sheets' 200 at 2.5 ft, 115 at 3 ft, 179 at 2 ft (100 codes by 4.5 / 13.8 / 5.2 s). The exposure held at
  every shutter (white 422-672 of 959; ISO 1,176 at 1/500, 2,050-2,530 at 1/1000, 4,100-5,070 at 1/2000; grain 0.087-
  0.092, 0.12, 0.16-0.17: grain = 0.00254 x the root of the ISO). Right codes a picture at 1/500 | 1/1000 | 1/2000 s
  (smoothed twice; once in brackets): 2.5 ft 41 | 26 | 17 (5); 3 ft 12 | 20 | 12 (5); 2 ft 35 | 23 | 17 (4). So twice
  at heavy grain is right, and 1/2000 is past what his room's light gives.
  THE SHIFT MEASURE IS WRONG ON HIS TABLE: FrameStats' dx / dy (column and row sums slid over the frame before) gave a
  third of the picture's true movement (the same codes' places in two pictures read 0.4 s apart: px/an/track.py) -
  a wood-grain table and a regular grid of codes. Every speed and smear quoted for round 2 was too low by that
  much, and a7's "smeared: not read" rule never fired. TRUE SPEED while he scans: median 800-1,000 dots of the full
  sensor a second, a tenth of the time over 1,600-2,000 (he crosses the four sheets in 4-7 s). By TRUE smear at
  1/500 s, 2.5 ft: under 1.6 dots 57 right codes a picture, 1.6-2.4 dots 41, 2.4-3.6 dots 23; at 1/1000 s 22-27 at
  any speed up to 1,800 - there the grain is the limit. At 3 ft (a thin bar ~1.4 dots; 2.0 at 2.5 ft, 2.3 at 2 ft)
  1/500 s gave 20 under 1.6 dots of smear and 11 over, 1/1000 s 21-22: what counts is the smear IN BARS.
  WHY GRAIN COSTS: the FINDER. Of ~800 boxes a picture (most of them wood grain) the lines of 130-160 were cut at
  1/500 s, 44-56 at 1/1000 s, 10-14 (36-47 smoothed twice) at 1/2000 s - the rest refused at "rows do not agree"
  (minFold 0.5, set on clean pictures); about half of the cut ones are read at any grain. On the nine kept windows
  (px/an/win.py, variants "find>cut:{settings}" and "@flags"): cutting the lines from the UNSMOOTHED picture reads far
  fewer (the cut's own steps need the smoothing); lower minFold alone helps (1/2000: 44 -> 62 codes over three
  windows); looking for the boxes in a MORE smoothed picture than the lines are cut from + minFold 0.3 is best:
  1/1000 s 22 / 10 / 14 -> 32 / 14 / 31, 1/2000 s 18 / 14 / 12 -> 21 / 20 / 30, no change at 1/500 s (42 / 0 / 31 ->
  43 / 0 / 32; nor on round 2's twelve windows). Three windows a shutter: to be confirmed on the phone.
  WRONG SIGHTINGS (px/an/wrong.py, gstat.py, rule.py): the grey-line reader's class B alone = 2,018 right and 8 wrong
  over rounds 2 and 3, EVERY wrong one with fit under 0.90 and lead under 0.20. Two are systematic - sheet 2's
  6250671575 read as 62501915 (the fifth pair 75 happens to be the check symbol of the first four once 67 is read as
  19; the web app's old wrong number too) and 143338902 as 158018902 - and the second reached 1.5 of 2 points in one
  test. Parts of ITF codes at a piece's edge ("8257", "452198") are read strongly but are no slab's number.
- a8 (2026-12-16), ROUND 4 - OTHER LIGHT, THE SHUTTER BY RULE, GRAIN READ A NEW WAY. (1) page/app/finder.js has ONE
  new line: prepare() looks for the boxes in o.findIn when given (DEF.findIn null: nothing changes for the website's
  app; the iPhone app's copies finder_js.txt are the older file and need no change). android reader-worker.js, per
  piece, from the piece's flags (bits 4-5: make the more smoothed picture; bits 8-15: minFold %): the 1-2-1 mean each
  way of the grey piece is written into the BLUE of the four bytes a dot and the finder gets the same bytes one byte
  on (its green is that blue) - no second picture; +20 ms a 9.5-million-dot piece here. OurReader: FIND_GRAIN 0.095,
  FOLD_GRAINY 30; RFrame.rule 'A' (a7's way) / 'B' (new), .same (grain under FIND_GRAIN: the two are one), .find,
  .fold; SMOOTH_COMPARE = pictures by turns A and B. Checked: Node on the nine windows (as above), the page in
  Chromium (22 -> 32 and 14 -> 28 right codes on two windows), T6 (flags, the turn). (2) THE STRICTER CLASS:
  OurReader.B_FIT 0.90 / B_LEAD 0.20 - a strong reading by the grey-line reader alone under both becomes faint
  (Read.demoted, "d" in ours.json); replayed on both rounds it costs 0-3 counted numbers a test, no time, and no
  wrong number passes one point. (3) THE SHUTTER RULE, TestPlan.policy(light, code length): the smear's shutter =
  0.75 of a thin bar (code length / 95) at 1,100 dots a second; the light's shutter = light / ISO 1,200 (grain 0.09
  costs nothing); the light's when it is the faster, else the smear's as far as ISO 5,000 allows; one of the half
  stops 1/60 .. 1/4000. His room (light 2.35 ISO-seconds): 1/700 at 2-2.5 ft, 1/1000 at 3 ft. Light = what the
  phone's own exposure settled on (Cam.lightNow), code length = the median of the sure readings, kept while the
  screen waits (TestActivity.codeLen). (4) the smear gate is off (Cam.holdOk stays true). (5) TestPlan a8, FIVE
  tests of 30 s, moving: usual light 2.5 ft, usual light 3 ft, brighter, dimmer, glare (2.5 ft). Each: the rule's
  shutter, one stop faster, one stop slower, 10 s each (Test.relSteps {0, 2, -2}; begin() fills shutterSteps and
  stepLabels "by rule 1/700" ...; the phone's own exposure runs until the test starts), every other grainy picture
  the old way, one raw window a step. Two files a test = ten attachments. report.json ourReader.shutterByRule,
  bySteps (old way / new way), ours.json way / find / fold / smoothMs.
  WHAT ROUND 4 SHOULD SAY: does the rule's step read most in every light (else move SMEAR / ISO_FREE / ISO_MOST);
  new way against old on 40+ pictures a test; glare (codes under the patch - the reader has nothing for it yet);
  counted of 200 in dim and bright light. Then: the scanner itself (the rule running all the time - the light
  measured again as it changes, not only at a test's start -, the WebView on page/app with a bridge).
  BUILT: run 14 (commit 2cb384e, 04:13 UTC) at the first try; the APK downloaded here and checked (sha as
  status.json; its finder.js is page/app's new one, reader-worker.js and reader.html the new ones, version a8).
  BUILD 15, still a8: Brett - "I can do the same brightness and I can do dimmer. I can't do brighter." The
  "Brighter" test is out: FOUR tests (usual light 2.5 ft, usual light 3 ft, dimmer, glare), eight attachments. The
  rule in more light than his room (it then takes the faster shutter ISO 1,200 allows) waits for daylight or a show.
- a8'S FILES, ROUND 4 (2026-12-16 04:26-04:29 UTC, six zips, build 15; Brett: "I can't do glare either" - so three
  tests: usual light at 2.5 and 3 ft, dimmer). Counted in 30 s, none wrong: 161 / 76 / 15 of 200.
  USUAL LIGHT, 2.5 ft (light 2.71 ISO-seconds, codes 171 dots long): the rule took 1/700 s (ISO 1,435, grain 0.094):
  34.2 right codes a picture; a stop faster (1/1400, grain 0.128) 27.2; a stop slower (1/350) 19.1 (smear) - THE
  RULE'S STEP READ MOST. THE NEW WAY AGAINST THE OLD, picture by picture: 39.3 against 29.0 at 1/700 (6 each), 33.2
  against 21.2 at 1/1400 (12 each); in the dim room 5.6 against 2.5; at 3 ft no difference (4.8 / 5.2, 5.1 / 4.5).
  It costs a piece 115-145 ms instead of 78-102 (three to four times the boxes pass the rows test). Kept.
  USUAL LIGHT, "3 ft": this time he stood further - the codes 30-33 in from the lens (focus 1.20-1.33 dioptres, tilt
  36-38 degrees, a thin bar 1.37-1.5 dots) where round 3's "3 ft" test had them at 24-27 in (a bar 1.75 dots; the
  2.5 ft tests: 22-23 in). 5.0 right codes a picture at the rule's 1/1000, 4.7 at 1/2000 (smoothed twice: wrong for
  small codes), 13.4 at 1/500. THE REACH OF 1x ON THE FULL SENSOR IS ABOUT 2.5 FT ON HIS TAPE; at a true 3 ft a third
  to a half is counted. On that test's three windows: smoothed twice 1-5 right codes, once 6-14, cut UNSMOOTHED and
  found the new way 4-13 (best at grain 0.11: 11 against 7) - small codes lose their bars to the smoothing.
  DIMMER: a tenth of his usual light (light 23.9 ISO-seconds; the front sensor 10 lux against 189). The rule's 1/180
  at ISO 4,300 (grain 0.20) 3.9 a picture, a stop faster (ISO 6,021 = the sensor's top, the raw picture darker, grain
  0.30) and a stop slower (1/90: smeared) none. A moving scan does not work in that light.
  ONE NEW STRONG MISREADING (sheet 8's 122863127 read as 12284212, fit 0.92, lead 0.19: past the stricter class).
  True speed again 800-1,000 dots a second at the median (p90 1,650); the shift measure again 0.4 of it.
  The battery went 28.9 -> 37.1 C over the three tests, pictures a second 2.43 -> 1.9.
  HIS ZOOM QUESTION, answered: the main lens holds real detail up to 2x (the full sensor = 2x's detail at 1x's view,
  which the app takes); past 2x zoom on it only enlarges (round 1, measured); the long lens is 4.39x, focuses from
  300 mm, is chosen by the phone only from about 3 ft, and sees about one sheet (aiming). The tests he can do are
  done ("I can do the same brightness and I can do dimmer. I can't do brighter", "I can't do glare either").
- a9 (2026-12-16): THE SCANNER ITSELF. ScanActivity = the website's phone app (https://driftcodedev.github.io/
  biotech-catelog/app/) in a web view + this phone's camera and reader behind its Record button - the iPhone app's
  arrangement. THE BRIDGE: the web view hands the page the object SscAndroid (post(json), version()); page/app/app.js
  NATIVE takes it when there is no window.webkit.messageHandlers.sscNative (patch g76, sw.js ssc-v39 - the ONLY change
  to the page; tested in Chromium with a stand-in: scanStart / feed / scanStop posted, sscNativeIn.read with zxing's
  format names "Code128" / "ITF" / "QRCode", unread, stop). Messages as on the iPhone: scanStart {title} opens the
  camera screen (the table's name, REC clock, the page's count and its last five slabs, a hint line, Stop); the app
  calls sscNativeIn.read(text, format) for every number it COUNTS and unread for one it takes back; Stop ->
  sscNativeIn.stop() -> the page posts scanStop; "test" opens TestActivity; "review" {cid, gk, name} opens the
  website at #review/<card>/<grader>/<grade> in a second web view under a Done bar (grReviewOpen when it is open
  already). Links off the site open in the phone's browser; the page's file boxes work (onShowFileChooser); a web
  view whose process died is made anew. MainActivity (the launcher still: the update button lives there) has "Open
  the scanner" first.
  WHAT READS: Cam in full-sensor mode, OurReader (4 threads, SMOOTH_AUTO = the new way), every other frame measured
  for the camera's light loop. THE SHUTTER: the phone's own exposure for the first second, then TestPlan.policy(light,
  code length) (a change of one half stop only after 4 s, more at once); nothing read for 5 s -> Cam.meter(500),
  at most every 8 s. LOW LIGHT (TestPlan.lowLight: at ISO 5,000 the shutter would still be 1.6 times slower than the
  smear's - light over ~10.7 ISO-seconds at 2.5 ft): the clean shutter TestPlan.still (ISO 2,000, 1/60 at slowest)
  and the hint "Low light: hold the phone still over each group of slabs." Codes under 150 dots long: "The codes are
  small from here: move a little closer." SMALL CODES in the reader (OurReader.codeLen, set by the scanner only;
  SMALL_LEN 155, SMALL_HEAVY 0.13): cut unsmoothed from grain 0.095 to 0.13, once above, never twice.
  WHEN A NUMBER COUNTS: Counter.java - the tests' points (A 2, B 1, C / D a half; 2 points, one not faint) and ONE
  PLACE HOLDS ONE CODE while the phone moves: each reading notes its step from every other reading of the picture
  (in lengths of the neighbour's code); two numbers at the same step (within 0.40) from the same neighbour, for two
  neighbours - or read 0.40 apart or less in one picture - are rivals, unless ever read 0.80 apart in one picture; of
  rivals only the one with the most points counts, a counted one is taken back when a rival has twice its points.
  REPLAYED on every picture of rounds 2-4 (android/jt/T11 on px/an/dump.py's text; 763 pictures): the same 1,285
  numbers counted as by points alone, none wrong, NO pair of right numbers taken for rivals, and every wrong number
  that came more than once tied to its true code (62501915 - 6250671575, 158018902 - 143338902, 12284212 -
  122863127, 28005589 - 28005519 ...). Each test replayed six times over (a three-minute scan): points alone count
  two wrong numbers, the rule none, and holds no right one back.
  NOT TRIED ON THE PHONE (nothing here can): the camera screen itself, the page inside Android's web view, the low-
  light shutter, the re-metering. Not built: the long lens for 3 ft and beyond (Brett was asked whether he would
  aim it), glare help, a lamp switch, the app opening straight into the scanner.
  BUILT AND PUBLISHED: build 16 (commit 1c744c6 / 0a50125, 04:49 UTC; the APK checked: ScanActivity in it, the
  manifest lists it); g76 went through the patch route (pushed as patches/g76.diff + .msg, applied as 3a06ad6) and
  the site build it started was live ~05:05 UTC (sw.js ssc-v39 and the new finder.js seen through WebFetch; the
  site cannot be fetched from the session's shell).
- a9'S FILES, ROUND 5 (2026-12-16 23:54-23:57 UTC, six zips; Brett asked "So are we ready for the next experiment?",
  was told the next experiment was the real scanner, and ran build 16's TESTS again - tests 1, 2 and 4 - with: "I said
  previously my lighting conditions do no afford a glare experiment option". THE GLARE TEST HAD BEEN LEFT IN BUILD 16'S
  LIST - my miss; his file named Glare was taken in his dimmer light, 21.75 ISO-seconds). Files in the session's
  px9/t01, t02, t04. Counted in 30 s, none wrong (the scanner's Counter replayed: the same): usual light 2.5 ft 189 of
  200 (100 by 5.6 s), 3 ft 94, dim 11. At "2.5 ft" the codes were 146 dots long this time (171 in round 4), so the
  rule took 1/1000 s (ISO 2,060, grain 0.108): 33.4 right codes a picture (old way 31.3, new way 35.7); 1/2000 s 24.0
  (18.2 / 29.7); 1/500 s 32.3. 3 ft (137 dots, a bar 1.44): 11.5 / 3.8 / 11.6. Dim: 0.6 a picture at 1/250 s ISO
  5,400 (grain 0.24), 1.6 at 1/125 s. THE 18 KEPT WINDOWS of rounds 3-5 read offline, all found the new way, right
  codes NOT smoothed / once / twice: 158 / 278 / 229 - a9's "small codes are cut unsmoothed" (one window's 11 v 7) does
  not hold (9 v 10, 5 v 8; and at his own 2.5 ft the codes sit on both sides of the 155-dot line, where unsmoothed read
  8 v 29 and 0 v 22): TAKEN OUT. Kept: a small code's picture is never smoothed twice (grain 0.15: once 6 and 4, twice
  1 and 2). The views show bands across the picture at 1/1000 s (his lamps flicker); the reader evens them out.
- a10 = BUILD 17 (2026-12-17): THE SCANNER TESTED AS ITSELF, AND ITS OWN RECORD. Nothing is left for three-shutter
  tests to say in his two lights (he can do neither brighter nor glare). (1) Pilot.java = the scanner's shutter conduct,
  one class for ScanActivity and the tests: the rule's shutter a second after the camera opens, a one-step change
  only after 4 s, low light -> TestPlan.still and the hint (left only under LOW_OUT 1.2: no flapping at the edge),
  nothing read for 5 s -> Cam.meter(500) at most every 8 s; hint "move a little closer" under HINT_LEN 140 dots (150
  showed at his usual distance: at 146 dots he counted 189); Pilot.codeLen = the codes' running length (sure and
  strong readings only, in both places now). (2) TestPlan: Test.pilot - a test run AS THE SCANNER (TestActivity
  pilotStep / pilotTick every 400 ms, events pilot-shutter / pilot-light-measured-again / pilot-hint, the yellow line
  on the picture, the reader told the codes' size, SMOOTH_AUTO). The plan is two tests, 30 s, three windows each:
  "As the scanner: usual light, moving" and "As the scanner: dimmer light, pausing" (hold still ~3 s over each sheet:
  the low-light path, never run on a phone). No glare, no brighter, no "Your choice", no shutter steps. (3) ScanLog.java
  (plain Java, JSON by hand): every recording of the real scanner writes files/scanlog/slab-android-a10-scan-<date>.zip
  (newest 16 kept): scan.json = events (camera, shutter with the light and code size it went by, hints, the light
  measured again, the page's feed counts), a sample every 2 s (shutter, ISO, light, codeLen, focus, sharpness, heat,
  battery), pictureList (one line a picture: ms, numbers, shutter, ISO, grain, white, smoothing, ms, every reading
  with class / reader / fit / lead / corners), counts (+1 / -1 with ms), codes (the Counter's numbers at the end with
  rivals), page (loads, load and console errors, the bridge's commands; addresses cut at ? and #) + a small view every
  2 s (6 s after the first minute, 60 at most). No raw pictures: ~20 KB zipped for 48 s without the views. The
  scanner screen left with no recording writes page-last.json. MainActivity: "Send the scanner's data" = the zips not
  sent before (8 at most; all sent: the newest again; none: the page file), saved to Downloads/SlabScanner and shared.
  (4) OurReader: the level rule as above. Off-phone tests: T13 (Pilot walked through a recording), T14 (ScanLog's zip
  parsed back), T6 / T10 / T11 / T12 as before. NOT TRIED ON A PHONE: all of (1)-(3), as ScanActivity itself.
  To read a scanner zip: scan.json's pictureList is ours.json's content in short; the Counter replay (T11) takes "P ms"
  / "R kind class 8 corners text" lines made from it.
  BUILT AND PUBLISHED: build 17 (commit 8e3bc23, 2026-12-17 00:15:58 UTC, 14,852,807 bytes, sha256 3772f234...; the
  APK checked: both test names, Pilot, ScanLog and the send button in it, no Glare test, the reader's files the same
  as the repository's).
- a10'S FILES, ROUND 6 (2026-12-17 00:22-00:23 UTC, four zips: the two tests; NO scanner recording sent yet - the
  real scanner is still untried). Files in the session's px10/t01, t02 (pp.py there: one line a picture with the gyro
  and the true speed). (1) AS THE SCANNER, USUAL LIGHT, MOVING (200 lux by the phone's sensor, light 1.98, codes 169
  dots): Pilot took 1/700 s at the start and never changed it, no hint; 175 of 200 counted in 30 s, none wrong (100 by
  7.2 s), 31.9 right codes a picture, 2.43 pictures a second, his speed 934 dots a second at the median. The scanner's
  conduct works on the phone as the three-shutter tests said it would. (2) AS THE SCANNER, DIMMER, "PAUSING" (8.5 lux,
  light 25.6-28.4): low light from the start, the hint shown, 1/90 s (ISO 2,300, grain 0.14-0.17, white only 340-430);
  nothing read for 5 s -> the light measured again at 12.4 s -> 1/60 s (ISO 1,700, grain 0.125). Counted 57, none
  wrong (11 and 15 when moving in that light), 1.93 pictures a second. 47 of 58 pictures read NOTHING and the kept
  windows show why: smeared over 15-30 dots - he was not still (the gyroscope 0.1-0.6 rad/s all through, as in the
  moving test; the frame-to-frame shift even larger than in test 1). The picture taken at a truly still moment read
  41 codes, another 29. WHAT WAS LOOKED AT AND NOT BUILT: (a) a faster "still" shutter - at 8.5 lux 1/125 s means
  grain ~0.18 (12-17 codes a sharp picture against 30-40 at 1/60): twice the tolerance, half the yield, no gain; (b)
  reading only still frames (Cam.holdOk from the frame-to-frame shift, which DOES tell here: pictures whose shift and
  the next frame's were under 150 dots/s as measured read 35 codes, 300-600 read 10, above 600 about 1): simulated on
  this recording the gate takes 23 pictures instead of 58 with 16 instead of 10 under 600 and 3 instead of 2 really
  still - only 3% of the camera's frames were still, a gate cannot make more; (c) the 12 MP "sharp" number does not
  tell a smeared dim picture from a sharp one (grain rules it); the gyroscope does not tell the picture's speed (he
  moves the phone sideways: parallax, not turning); focus was steady. SO: at 8.5 lux the limit is the light; what
  helps is really holding still (or the lamp, which Brett ruled out in the iPhone days). BY THE SAME PHOTONS, his
  usual light at 1/2000 s (29.7 codes a picture the new way) is 70 lux at 1/700 s: a hall a third as bright as his
  room should read at about nine tenths; the low-light line appears under about 45 lux. Not measured directly.
  No build followed: nothing in the files asks for a change. STILL OPEN: one recording with the real scanner and
  "Send the scanner's data".
- "ARE YOU SURE?" - THE FOCUS, AND a11 = BUILD 18 (2026-12-17). Told after round 6 that this was "close to what the
  Pixel can do", Brett asked "Are you sure?". It was not: nobody had looked at WHERE in the picture the misses lie.
  (Round 6's "focus was steady" is true and beside the point - it stood steadily on the near rows.)
  WHAT THE OLD FILES SHOW (tools in the session's px10: defocus.py lays every sheet of every picture out by its own
  readings - a homography of the 5 x 10 grid, which says a far row's length within 0.4% when fitted on the near rows
  alone - so every code's place and distance is known, read or not; rows.py; and px11: resid.py, resid2.py, extrap.py,
  sim2.py, exact.py, esf.py, fitcurv.py, shade.py, quad.py, crops.py): by ROW of the sheet (0 = far), share of
  pictures in which a code in view was read strongly, round 6 test 1: 3, 13, 18, 32, 45, 68, 68, 63, 69, 60%; 23 of
  the 25 codes never counted were in rows 0-2; the same in rounds 3-5, and at 3 ft rows 0-4 read 3-14%. The four
  2.5 ft tests in a line: phone's focus at the middle code in view 161 counted, 0.03 D farther 175, 0.09 farther 189
  (0.12 farther, a7 with nearer codes: 184). TWO THINGS LIE BEHIND IT. (1) DEFOCUS: a sheet spans 0.25-0.3 diopters
  (55-65 cm), the lens (f/1.68, 6.9 mm) blurs 2.4 dots per 0.1 D and a thin bar is 1.7 dots; the phone's autofocus
  sits on the near rows. (2) THE PLACE IN THE PICTURE: at the same computed distance from the focus and the same size
  a code of rows 0-1 is read 22% where one of rows 4-6 is read 63% (alike only from +0.10 D); by x (far = low): at x
  3500-4500 best around 0..+0.05 D and still 34-41% at -0.15, at x 2500-3000 2-5% there. Each code's blur measured
  in 16 kept raw windows (esf.py: the soft edges of the code's band of bars, a top hat blurred by a Gaussian; 634
  codes with a clean fit, rounds 2-6) grows with the distance from the sharpest row 9-10 dots of sigma a diopter, alike on both sides,
  where the lens's opening explains 6; the sharpest row lies 0 to +0.20 D from what the lens reports, picture to
  picture (the phone states +-0.08). So one distance of the lens holds 3-4 rows of a sheet crisp, 5-6 readable in
  this light - not the sheet, wherever it is put. A sharp plane tilted AGAINST the table by ~0.1 D per 1000 dots
  would explain it (lens / sensor a third of a degree askew, or the lens hanging in its springs when the phone looks
  down): NOT KNOWN. Ruled out: the lay-out's distances (0.4%); colour (green/red and green/blue within 2% across the
  windows, the four dots of a colour group within 1%: no checker pattern); lens distortion (0.2% at that radius).
  A replay with chances by size and distance only (exact.py) says a single far distance counts 197-199 - it knows
  nothing of the place and is too kind; do not quote it.
  a11 (FocusAim.java has all of the above in its header): THREE TESTS OF 50 s, run as the scanner, moving as ever -
  "Focus: 2.5 feet", "Focus: 2.5 feet, the phone UPSIDE DOWN" (a tilt fixed in the phone would then lean WITH the
  table and a whole sheet be sharp at once; a hanging lens would change nothing - 50 seconds settle it), "Focus: 3
  feet". Every 10 s (a beep) another way of focusing (TestPlan.Test.focusSteps): the phone's own; 20 s of THE SWEEP -
  the phone's focus is the anchor (looked at every 5 s until it reports itself settled), the lens by hand at that
  distance and 0.13 / 0.26 D farther, one picture each in turn, moved on the moment the reader has taken a picture
  (TestActivity.held -> sweepSet); the lens BY THE CODES' SIZE (FocusAim.depths / lens: diopters = length x 1000 /
  (5,630 x 18.4 mm), the lens 0.04 D past the far edge of the codes read, 0.085 while that edge walks out; nothing
  read for four pictures: the phone's own focus again); the phone's autofocus AIMED at a region on the far edge of
  the codes read (FocusAim.region -> Cam.Want.afRegion -> CONTROL_AF_REGIONS in the full sensor's coordinates;
  maxRegionsAf is 1). Cam: FOCUS_AT hands out no raw picture until two frames in a row report the lens where it was
  sent (within 0.03 D, at rest; 400 ms at most), and after the lens is given back to the phone's focus none until
  that reports itself settled (lensSkipped counts the frames passed over); Info.fxFull = the lens's stated focal
  length at the full sensor's size. The report's bySteps gain rightNumbersSeenFarRows / MiddleRows / NearRows (rows
  0-2 / 3-6 / 7-9; the screen's lines too); frames.json gains lensNow (the frame's own focal length and optical
  centre); events: step, focus-sweep, focus-by-hand, focus-aimed, focus-region-reported. One raw window a step (at
  0.7 of it): five a test, three parts a test. THE REAL SCANNER IS UNCHANGED (the phone's own focus).
  WHAT THE FILES ARE FOR: (a) does the lens obey by hand in this mode, how fast (frames.json focusDiopters /
  lensState / afMode by frame; framesPassedOverWhileTheLensMoved); (b) the share read by row for every step and
  posture (defocus.py takes the step from ours.json's pictures) and by (code D - lens D) x place: the sweep gives
  three lens distances - fit where the lens must stand for a code at a given distance and place; (c) upside down:
  are the far rows sharp with the phone's own focus; (d) does the by-size loop follow; (e) does the autofocus take a
  region. THEN build the scanner's focus conduct (most likely: distances by turns, as many as the depth read asks,
  placed by what the sweep measures - or one distance if upside down does it, with the screen turned) and try it
  with one scanner recording + "Send the scanner's data" (ScanLog must then log the lens by picture).
  BUILT AND PUBLISHED: build 18 (commit 248a33f, 2026-12-17T02:43:49Z, 14,869,191 bytes, sha256 8945aa7f...d09),
  the APK downloaded and checked (the three test names, FocusAim, the new report fields, the a10 tests gone, the
  reader's assets byte for byte page/app's).
  Off-phone tests: T15 (FocusAim on the readings of six recordings, px11/aim/*.txt made by px11/mkaim.py, and made-up
  cases), T16 (the plan as the phone shows it); T6, T10-T14 as before. WHAT TO REMEMBER: (1) before saying "this is the phone's limit", ask where in the
  picture, at what distance and size the misses are - the by-row table would have shown this in round 3; (2) a
  replay whose chances are pooled over the picture flatters every focus rule; (3) grain, not blur alone, sets the
  depth that reads: the same lens read 43 of a sheet's 50 in one clean frame at 1/30 s.
- a12 = STRAIGHT INTO THE SCANNER, THE WHOLE ICON (2026-12-19; Brett, with a screenshot of the first screen and of the
  home screen: "if I close out of the app and then go again to open it, the screen in the image is what is shown. I'd
  rather it just go straight to the app. Moreover, my phone app icon doesn't fill out the entire space. It did for my
  iPhone"). (1) MainActivity, on a fresh start from the home screen (saved == null, the intent's action MAIN, no
  last-crash.txt waiting), opens ScanActivity over itself at once, its own page kept out of sight meanwhile (cover;
  shown again in onRestart, or after 2 s should the scanner not have come up). THE FIRST SCREEN IS STILL THERE, behind
  the scanner: the Back button at the scanner's first level brings it up (update, Send the scanner's data, Test the
  scanner, the camera report); its "Open the scanner" brings the same scanner back (FLAG_ACTIVITY_REORDER_TO_FRONT).
  Not forwarded: a start after the app stopped (the first screen shows what happened), Android's answer to an update.
  (2) THE UPDATE WOULD GO UNSEEN, so the scanner looks itself (ScanActivity.lookForUpdate, on every return to the
  screen, at most every half hour) and lays a blue bar over the top of the page - "Build N of the app is ready - tap
  to update" (the first screen with its Update button) and a cross (away for this visit). (3) The page can ask for
  the first screen: {cmd: "tools"} (Bridge; nothing on the page uses it yet - for a Show-tab button when the tabs are
  redone; SscAndroid.version() says "a12 build N", so the page can tell an app that knows it). (4) THE ICON: one flat
  192-dot picture had Android draw it small inside a white circle. Now two layers of 432 dots (108 dp at xxxhdpi),
  res/mipmap-anydpi-v26/ic_launcher.xml (adaptive-icon) + mipmap-xxxhdpi/ic_launcher_background.png (the sky) and
  ic_launcher_foreground.png (the slab and the beam at 80% of the iPhone icon's size, inside the 66 dp circle every
  launcher shape keeps), made from ios/SlabScanner/AppIcon.svg in the scratchpad (icon/render.js: Chromium draws the
  two halves of the SVG; preview.png shows them under a circle and a rounded square). The old ic_launcher.png stays
  (unused from Android 8 on). check.sh passes; NOTHING OF IT HAS RUN ON A PHONE - the first start of build 19 is
  the test (if the app shows a blank dark screen for two seconds and then the first screen, the scanner did not
  come up: ask for "Send the scanner's data").
  BUILT AND PUBLISHED: build 19 (commit 863ad1e, 2026-12-19T11:18:01Z, 15,043,459 bytes, sha256 9d44dea9...33fe); the
  APK downloaded and checked (the bar's and the first screen's new words in classes.dex, an adaptive-icon XML and the
  two layers among its resources, the old picture still there). He updates from build 18's first screen ("Build 19
  is ready" - Update); from build 19 on the scanner's own bar tells him.
- a13 = BROWSE THE APP WHILE RECORDING (2026-12-19): the camera screen as a small window with the page in front -
  layoutMini / setMini / miniAway in ScanActivity, described under "BROWSING THE APP WHILE A TABLE IS RECORDED" (g90)
  in the phone app's notes above. Not run on a phone here.
- OPEN QUESTIONS THE FIRST FILES ANSWER (the three points of "A PIXEL INSTEAD?"): is the 5x lens given at full size to
  an app; does a picture bound to it stay on it at 2 ft and how near does it focus (the sweep); can the shutter be
  forced fast, and what does it cost in this light; plus: does zoom 2x from the main lens carry real detail; W / Q / N.

## Testing before pushing
- `collector.py --dry-run --once` (with COLLECTOR_HOME pointing at a scratch folder) runs one loop cycle on the
  fixtures with no network and no git; the jsdom refresh test (test_refresh.js in the harness) needs
  `pretendToBeVisual: true` and an explicit process.exit because the page now runs timers.
- `python -c "import ast; ast.parse(open('build_catalog.py').read())"` and same for `ebay_sweep.py`.
- `python ebay_sweep.py --dry-run` with a `fixtures/` folder (catalog.csv, search.json, items.json,
  optional state.json) exercises matching, tracking and stats offline.
- The page can be exercised with jsdom (inject WebCrypto, DecompressionStream, fetch stub for the live file).
- After pushing: `gh workflow run "Update Pokemon catalog site"` and/or `gh workflow run "eBay sweep"`,
  then `gh run watch`; hard-refresh the site (Cmd+Shift+R; Pages caches ~10 min).

## Style
Plain language in replies; explain formulas with a worked example; no unrequested features.
