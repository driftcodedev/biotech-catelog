The site on a phone: a phone version of the graded data, and the tab row

Brett's iPhone closed the site about 20 seconds after it opened ("A problem repeatedly
occurred"): the graded data is ~135 MB of JSON once unpacked, ~800 MB of the page's memory.
graded_site.py now also writes graded_m.bin (only the rows with a Card Ladder standard and
their cards, without Review-only fields) and gdet/s<n>.bin (a card in whole, for Review).
On a phone the page reads graded_m.bin, draws 100 rows at a time, and Review loads the card
in whole first; "Load everything" reads the full data on a phone too. The tab row on a phone
is one sliding line with the Tabs button first, so the tab choice can be made and kept.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VsjbDzVu16FJqCintg9h7Q
