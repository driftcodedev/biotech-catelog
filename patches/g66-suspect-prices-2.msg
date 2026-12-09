Suspect prices 2: the cert number on a sale's photo - the same slab known when photographed again; the phone shows a scanned slab its own sales

- cl_certs.js: after its Card Ladder picture pass, the run's remaining minutes read the cert number off the photos of
  Card Ladder's sales (card-data cardladder/photos; thin, dear lines first) into pic_certs/salecerts_<YYYY-MM>.csv.
- cl_sales.py: load_sale_certs(); load_photos() tells the same slab by the photo, or by the cert from the same seller
  with a new photo; the same cert from another seller is a real resale and both sales are kept.
- graded_site.py: certs in the Suspect prices rows; app/certsales.bin (cert -> that slab's sales) for the phone.
- page/graded_fc.js, style.css: a "Slab (cert)" column in the pop-up, "same slab" where one cert sits on two listings.
- page/app: "This exact slab on eBay" on a scanned slab's sheet, a line on its row; sw.js ssc-v31.
- CLAUDE.md: the note for step 2.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VsjbDzVu16FJqCintg9h7Q
