Suspect prices 4: the grader's own record beside a scanned slab; PSA's own sales lists name the slab behind a sale

The last of the four steps of the price checks.

- PSA's cert pages list the recent sales of the card with the cert that sold and eBay's item number. Read from the
  pages on file (card-data certs/results.csv), that names the slab behind 141,389 eBay sales without reading a photo;
  where a photo was read too, the two agreed 6,834 times of 6,834. "The same slab sold again" (same cert, same
  seller, new pictures) is now known for those sales as well, and the phone's index of "this exact slab sold on eBay"
  takes PSA's sales in (cl_sales.load_psa_sales, load_photos; graded_site.py).
- The read of a scanned slab carries the grader's own pictures of the cert and the sales of that very cert from PSA's
  list (scans.py parse_read / compact: im, own). Nothing new is fetched: it is on the page the reader already read.
- Phone: a slab's sheet shows "PSA's own record of this cert" - the pictures to hold the slab beside, the card, grade,
  label, population, PSA's estimate and a link - above the price check; the slab's own sales from the read join the
  ones from the index (app.js graderCard, certSales; sw.js ssc-v33).
- CLAUDE.md: the note for step 4, and the first start of the asks sweep. The night's Card Ladder order (dear slabs on
  thin lines first) is in card-data 025a963.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VsjbDzVu16FJqCintg9h7Q
