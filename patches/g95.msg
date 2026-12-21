g95: slabs go out while the camera is still on; the camera's list fills in with the cards (app g35)

Brett: "Yes, send slabs while the camera is still on, as often as you like" -
the reader, once open, checks scans.csv every 1-2 s and opens new links at once.
- a slab is sent 1 s after it was read (slabs read together travel together)
  and never later than 2.5 s after the first one still waiting, however fast
  the next ones follow (it was: 3 s after the LAST one - during a steady sweep
  that meant at Stop);
- while a table is being recorded, the camera's list turns a slab's link into
  its card (name, grade, chance) as soon as its read is in.
Phone app g35, cache ssc-v56.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VsjbDzVu16FJqCintg9h7Q
