g79: the website, the phone app and the check screen talk to the collector through its own door

ntfy.sh takes no messages published from web pages since 2026-12-16, so nothing these pages sent reached the collector.
Brett: "I'm okay with recommendation 1" - the collector's own door (door.py on the droplet behind Caddy, set up
2026-12-19 04:46 UTC; https://165-22-191-104.sslip.io and https://165.22.191.104.nip.io).

- page/app.js: DOORS + doorFetch (the door's two names in turn); alSend, the Review's waits and the scan poll use it.
- page/app (g21, sw.js ssc-v42): the same; a failed send says whether it is the signal or the collector not answering.
- page/hit.html: the check screen's answers go to the door.
- CLAUDE.md: the door - what it is, how it was set up, how it was checked.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VsjbDzVu16FJqCintg9h7Q
