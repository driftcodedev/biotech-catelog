g94: the phone sends its scans sooner and looks for their reads every 2 s (app g34)

Brett's first show with the scanner: about 90 s from a scan to its result. Most
of it was the collector looking once a minute (fixed in scans.py, 699ae303);
the phone's share is taken here:
- a slab read while the camera is on goes out 3 s after the last one (it was
  8 s; Stop still sends at once);
- while a slab scanned in the last four minutes waits for its read the app
  looks at the door every 2 s (it was 5); older ones every 5 s, else every 15.
Phone app g34, cache ssc-v55.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VsjbDzVu16FJqCintg9h7Q
