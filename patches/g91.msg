g91: the thirteen kinds and the Kinds pop-up (website and phone app g31)

Brett, after the research round on slab-level measurements: "Sure" to the new kinds, and a Kinds button in
place of the chance bar and the minimum ROI - a pop-up with every kind, its chance, its ROI and how many slabs
of it sold last month, the two minimums at the top (55% and 15% by default) that tick the kinds by themselves,
or the kinds ticked by hand, and at the top how many slabs could be bought out of the total. On the mock-up:
the minimums typable, the Chance and the ROI labelled.

The model (graded_forecast.py, v3.1): "fails a rule" was two populations - a newer-era PSA line whose part of the
market ran 22%+ in 3 months (32-57% made money after an amber month) and a line that fails only its own rule,
extended or still falling (68%, close to the lines that pass). They are two kinds now, and CGC of the older eras
(66%) is apart from CGC of the newer ones (36%): thirteen kinds.

The pop-up (Your plan > Kinds on the website, Show > Kinds on the phone): slabs you could buy of your pool, four
bars (all sold last month, in the price range, with the sales minimums, in the kinds that are on), By minimums
(two typed boxes with - / +; a kind is on when it clears both; each slab is still judged at its own price) or By
hand (the ticked kinds; a slab qualifies at the plan's % under or better), each kind's slabs sold last month,
Chance of profit and Predicted ROI. Forecasting lists only the slabs of the kinds that are on; Recording, the
phone's buys, History's replay and How the model did follow; Sync from phone / website carry the mode, the ticks
and both minimums (collector.py GSET_KEYS).

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VsjbDzVu16FJqCintg9h7Q
