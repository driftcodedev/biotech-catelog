Suspect prices 3: eBay's open graded listings (the asks) - copies that sit unsold under a slab's price

- graded_asks.py (new): reads a graded listing's title (grader, grade, card); files a listing with a Card Ladder page
  only when the page's own sale titles read as the same card and printing; the plan for the sweep; the sign.
- gasks.py (new) + collector.py: the collector walks every US fixed-price graded Pokemon listing from the plan's floor
  up, in price bands, once a day at most, with 1.5 calls a minute of its own while a sweep runs (the raw optional work
  gives them up); keeps each planned line's count and cheapest asks; live/gasks.bin; a weekly copy on the archive.
- graded_site.py: asks_plan.bin for the collector; reads gasks.bin; the sign ak (three sellers with a copy listed a
  week or more at 25%+ under the price: the slab is out) / aw (two: a note); the listings in the row.
- cl_sales.py: prior_low (the low end of a line's own year), aw among the weak signs.
- page/graded_fc.js: the sign's sentences, "Listed on eBay now" in the Suspect prices pop-up, the help.
- page/app: the sentences; sw.js ssc-v32.
- CLAUDE.md: the note for step 3.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VsjbDzVu16FJqCintg9h7Q
