g78: the phone app's Review and Trend open the website's own pop-ups inside the app

Brett: "I want the buttons, when I click them, to reveal a pop-up that is the same as the website ... the same exact
functionality as the website" - for the sample show's slabs too; and of scanned slabs: "it just took me right to the
website".

- build_catalog.py writes public/rv.html: the website's page with no catalog and no key in it. The phone app runs it in
  a frame; it takes the app's key and card names from the app (window.sscShell) and opens the website's own Review or
  Trend of a card and grade. Not password-protected; opened by itself it shows nothing.
- page: shell mode (only the pop-ups are drawn, no live refresh, pictures' table read once, only a Review answer and a
  picture ask may be sent), grReviewOpen tells the framing app ready / opened / closed.
- page/app g20 (sw.js ssc-v41): every Review / Trend button opens the pop-up over the app (loader, Close, Back closes it,
  the frame kept ten minutes); a sample slab opens its real card; no hand-off to the native apps for this any more.
  When a send fails the app now says whether it is the signal or the message service refusing it.
- graded_site.py: app/data.bin carries each card's release date.
- CLAUDE.md: g78, and the finding that ntfy.sh takes no messages from other websites' pages since 2026-12-16.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VsjbDzVu16FJqCintg9h7Q
