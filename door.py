#!/usr/bin/env python3
"""The collector's door (2026-12-19).

WHY. The website, the phone app and the two nightly run tabs talked to the collector through ntfy.sh: a page posted a
signed message to a private topic and the collector polled it. On 2026-12-16 ntfy.sh stopped accepting messages
published from web pages on other websites (an abuse measure, for everybody: HTTP 403 "blocked"), so nothing a page sent
arrived any more. ntfy's own advice: "have your web page call your own server". This is that server - Brett chose it on
2026-12-19 ("I'm okay with recommendation 1").

WHAT. A small mailbox that speaks the part of ntfy's HTTP interface the pages already used, so they only change the
address they talk to:

    POST | PUT  /<topic>                      a message (up to 4,096 bytes of text), or a file (a Filename header, or a
                                              longer body: up to ATTACH_MAX) -> the stored message as JSON
    GET         /<topic>[,<topic>...]/json?poll=1&since=<12h | 90s | unix time | message id | all>
                                              the stored messages, one JSON object a line, oldest first
    GET         /file/<id>                    a stored file
    GET         /v1/health                    {"healthy": true}

A topic is 16-90 letters, digits, "-" or "_": its name is the only key to it (as on ntfy), so every topic in use is a
long random one. The door keeps no secret and checks no signature: the collector verifies each message's signature as
before, and the run tabs' messages are encrypted by the tabs. It is a pipe that remembers for a while.

WHERE. On the droplet, as its own small service (pokemon-door, user collector, python3 with no packages), listening on
127.0.0.1:8787 only. Caddy stands in front of it with the certificate (door_setup.sh), so pages reach it at
https://165-22-191-104.sslip.io and https://165.22.191.104.nip.io. The collector talks to it on 127.0.0.1 directly.

KEPT: messages MSG_TTL (12 h, as ntfy), a message with a file FILE_TTL (48 h - ntfy kept a file 3 h), in DOOR_HOME
(msgs.jsonl + files/), so a restart loses nothing. LIMITS, so a stranger who finds the address cannot fill the disk or
push the real messages out quickly: per address a ration of publishes and reads and of bytes an hour; at most
MAX_TOPIC messages a topic, MAX_MSGS and MAX_FILE_BYTES in all (the oldest go first).

It restarts itself when this file changes on disk (the collector's git pull brings a new copy; systemd starts it again).
Log lines (journalctl -u pokemon-door) carry counts only - never a topic, never a message.
"""
import hashlib
import json
import os
import re
import secrets
import sys
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

HOME = os.environ.get("DOOR_HOME", "/opt/pokemon-collector/data/door")
BIND = os.environ.get("DOOR_BIND", "127.0.0.1")
PORT = int(os.environ.get("DOOR_PORT", "8787"))

MSG_MAX = 4096                       # a text message, in bytes (ntfy's figure: the pages already keep under it)
ATTACH_MAX = 6 * 1024 * 1024         # one file
MSG_TTL = 12 * 3600                  # seconds a message is kept
FILE_TTL = 48 * 3600                 # ... and a message that carries a file
MAX_TOPIC = 3000                     # messages kept for one topic
MAX_MSGS = 30000                     # ... and in all
MAX_FILE_BYTES = 600 * 1024 * 1024   # all files together
TOPIC_RE = re.compile(r"^[A-Za-z0-9_-]{16,90}$")
MAX_TOPICS_A_POLL = 8

# the ration of one address (a stranger's, or Brett's): publishes, reads, bytes
PUB_BURST, PUB_PER_S = 240, 2.0
GET_BURST, GET_PER_S = 600, 10.0
BYTES_AN_HOUR = 150 * 1024 * 1024

LOCK = threading.RLock()
MSGS = deque()                       # every message kept, oldest first: dicts with q (order), id, time, expires, topic, message, attachment
BY_TOPIC = {}                        # topic -> deque of the same dicts
BY_ID = {}                           # id -> q
SEQ = [0]
FILE_BYTES = [0]
BUCKETS = {}                         # address -> [publish tokens, read tokens, stamp, bytes this hour, hour]
STATS = {"pub": 0, "files": 0, "get": 0, "refused": 0, "bad": 0, "since": time.time()}
LOG_FH = [None]
LOG_LINES = [0]
STARTED = time.time()


def say(text):
    print(time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime()) + " " + text, flush=True)


def files_dir():
    return os.path.join(HOME, "files")


def log_path():
    return os.path.join(HOME, "msgs.jsonl")


def file_path(mid):
    return os.path.join(files_dir(), mid)


def new_id():
    alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
    while True:
        mid = "".join(secrets.choice(alphabet) for _ in range(12))
        if mid not in BY_ID:
            return mid


def _index(m):
    MSGS.append(m)
    BY_TOPIC.setdefault(m["topic"], deque()).append(m)
    BY_ID[m["id"]] = m["q"]
    if m.get("attachment"):
        FILE_BYTES[0] += int(m["attachment"].get("size") or 0)


def _forget(m):
    """Take one message out of the indexes (not out of MSGS: the caller does that) and delete its file."""
    BY_ID.pop(m["id"], None)
    dq = BY_TOPIC.get(m["topic"])
    if dq:
        try:
            dq.remove(m)
        except ValueError:
            pass
        if not dq:
            BY_TOPIC.pop(m["topic"], None)
    if m.get("attachment"):
        FILE_BYTES[0] -= int(m["attachment"].get("size") or 0)
        try:
            os.remove(file_path(m["id"]))
        except OSError:
            pass


def sweep(now=None):
    """Drop what has expired and what is over the limits. -> how many went."""
    now = now or time.time()
    gone = 0
    with LOCK:
        if any(m["expires"] <= now for m in MSGS):
            keep = deque()
            for m in MSGS:
                if m["expires"] <= now:
                    _forget(m)
                    gone += 1
                else:
                    keep.append(m)
            MSGS.clear()
            MSGS.extend(keep)
        while len(MSGS) > MAX_MSGS or (FILE_BYTES[0] > MAX_FILE_BYTES and MSGS):
            if FILE_BYTES[0] > MAX_FILE_BYTES:                     # over on files: the oldest message that carries one
                m = next((x for x in MSGS if x.get("attachment")), None)
                if m is None:
                    break
                MSGS.remove(m)
            else:
                m = MSGS.popleft()
            _forget(m)
            gone += 1
    return gone


def rewrite_log():
    """msgs.jsonl with only what is still kept (at the start, and when it has grown to twice that)."""
    with LOCK:
        tmp = log_path() + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            for m in MSGS:
                f.write(json.dumps(m, separators=(",", ":")) + "\n")
        if LOG_FH[0]:
            LOG_FH[0].close()
        os.replace(tmp, log_path())
        LOG_FH[0] = open(log_path(), "a", encoding="utf-8")
        LOG_LINES[0] = len(MSGS)


def load():
    os.makedirs(files_dir(), exist_ok=True)
    now = time.time()
    n = 0
    try:
        with open(log_path(), encoding="utf-8") as f:
            for line in f:
                try:
                    m = json.loads(line)
                    if m["expires"] <= now or not TOPIC_RE.match(m["topic"]) or m["id"] in BY_ID:
                        continue
                    if m.get("attachment") and not os.path.exists(file_path(m["id"])):
                        continue
                    SEQ[0] += 1
                    m["q"] = SEQ[0]
                    _index(m)
                    n += 1
                except Exception:
                    continue
    except FileNotFoundError:
        pass
    kept = {m["id"] for m in MSGS if m.get("attachment")}
    for name in os.listdir(files_dir()):                         # a file whose message is gone
        if name not in kept:
            try:
                os.remove(os.path.join(files_dir(), name))
            except OSError:
                pass
    sweep()
    rewrite_log()
    return n


def store(topic, text, blob=None, name=None, ctype=None):
    """Keep one message (and its file). -> the message."""
    now = int(time.time())
    with LOCK:
        mid = new_id()
        SEQ[0] += 1
        m = {"q": SEQ[0], "id": mid, "time": now, "expires": now + (FILE_TTL if blob is not None else MSG_TTL),
             "topic": topic, "message": text}
        if blob is not None:
            with open(file_path(mid), "wb") as f:
                f.write(blob)
            m["attachment"] = {"name": name or "file.bin", "type": ctype or "application/octet-stream", "size": len(blob),
                               "expires": m["expires"]}
        _index(m)
        dq = BY_TOPIC[topic]
        while len(dq) > MAX_TOPIC:                               # one topic may not push the others out
            old = dq[0]
            MSGS.remove(old)
            _forget(old)
        LOG_FH[0].write(json.dumps(m, separators=(",", ":")) + "\n")
        LOG_FH[0].flush()
        LOG_LINES[0] += 1
        sweep(now)
        if LOG_LINES[0] > 2 * len(MSGS) + 200:
            rewrite_log()
    return m


def since_of(text, now=None):
    """ntfy's since: "12h" / "90s" / "all" / a unix time / a message id -> (after which q, from which time)."""
    now = now or time.time()
    s = str(text or "all").strip()
    if s in ("all", ""):
        return 0, 0
    m = re.match(r"^(\d+)([smhd])$", s)
    if m:
        return 0, now - int(m.group(1)) * {"s": 1, "m": 60, "h": 3600, "d": 86400}[m.group(2)]
    if re.match(r"^\d{9,11}$", s):
        return 0, int(s)
    return BY_ID.get(s, 0), 0                                    # an id the door no longer has: everything it kept


def read(topics, since):
    with LOCK:
        q0, t0 = since_of(since)
        out = []
        for t in topics:
            for m in BY_TOPIC.get(t, ()):
                if m["q"] > q0 and m["time"] >= t0:
                    out.append(m)
        out.sort(key=lambda m: m["q"])
        return list(out)


def allow(addr, kind, nbytes=0):
    """The ration of one address. kind: 'pub' | 'get'. The collector itself (127.0.0.1, no proxy header) has none."""
    if addr is None:
        return True
    now = time.time()
    with LOCK:
        b = BUCKETS.get(addr)
        if b is None:
            if len(BUCKETS) > 20000:
                BUCKETS.clear()
            b = BUCKETS[addr] = [PUB_BURST, GET_BURST, now, 0, int(now // 3600)]
        dt = now - b[2]
        b[0] = min(PUB_BURST, b[0] + dt * PUB_PER_S)
        b[1] = min(GET_BURST, b[1] + dt * GET_PER_S)
        b[2] = now
        if b[4] != int(now // 3600):
            b[3], b[4] = 0, int(now // 3600)
        i = 0 if kind == "pub" else 1
        if b[i] < 1 or b[3] + nbytes > BYTES_AN_HOUR:
            return False
        b[i] -= 1
        b[3] += nbytes
        return True


def public(m, base):
    """A stored message as the pages get it (ntfy's shape)."""
    o = {"id": m["id"], "time": m["time"], "expires": m["expires"], "event": "message", "topic": m["topic"],
         "message": m["message"]}
    if m.get("attachment"):
        o["attachment"] = dict(m["attachment"], url=base + "/file/" + m["id"])
    return o


class Door(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "door"
    sys_version = ""
    timeout = 30

    def log_message(self, fmt, *args):                           # no request lines in the journal (they would hold topics)
        pass

    def caller(self):
        """The address a request came from: Caddy's X-Forwarded-For when it came through Caddy; None for the collector."""
        peer = self.client_address[0]
        fwd = self.headers.get("X-Forwarded-For")
        if peer in ("127.0.0.1", "::1"):
            return fwd.split(",")[-1].strip() if fwd else None
        return peer

    def base(self):
        host = self.headers.get("X-Forwarded-Host") or self.headers.get("Host") or ("%s:%d" % (BIND, PORT))
        proto = self.headers.get("X-Forwarded-Proto") or "http"
        return proto + "://" + host

    def send(self, code, body=b"", ctype="application/json", extra=None):
        if isinstance(body, (dict, list)):
            body = (json.dumps(body, separators=(",", ":")) + "\n").encode()
        self.send_response(code)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Max-Age", "86400")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def refuse(self, code, text):
        STATS["refused" if code == 429 else "bad"] += 1
        self.close_connection = True                             # (a body may be left unread)
        self.send(code, {"code": code, "error": text})

    def do_OPTIONS(self):
        self.send(204)

    def do_GET(self):
        url = urlsplit(self.path)
        parts = [p for p in url.path.split("/") if p]
        if parts == ["v1", "health"]:
            return self.send(200, {"healthy": True, "door": 1})
        if not allow(self.caller(), "get"):
            return self.refuse(429, "too many requests")
        if len(parts) == 2 and parts[0] == "file":
            mid = parts[1].split(".")[0]
            with LOCK:
                q = BY_ID.get(mid)
                m = next((x for x in MSGS if x["q"] == q), None) if q else None
            if not m or not m.get("attachment"):
                return self.refuse(404, "no such file")
            try:
                with open(file_path(mid), "rb") as f:
                    blob = f.read()
            except OSError:
                return self.refuse(404, "no such file")
            STATS["get"] += 1
            return self.send(200, blob, m["attachment"].get("type") or "application/octet-stream")
        if len(parts) == 2 and parts[1] == "json":
            topics = [unquote(t) for t in parts[0].split(",") if t]
            if not topics or len(topics) > MAX_TOPICS_A_POLL or not all(TOPIC_RE.match(t) for t in topics):
                return self.refuse(400, "bad topic")
            qs = parse_qs(url.query)
            base = self.base()
            lines = [json.dumps(public(m, base), separators=(",", ":")) for m in read(topics, (qs.get("since") or ["all"])[0])]
            STATS["get"] += 1
            return self.send(200, ("\n".join(lines) + ("\n" if lines else "")).encode(), "application/x-ndjson; charset=utf-8")
        return self.refuse(404, "not found")

    do_HEAD = do_GET

    def publish(self):
        url = urlsplit(self.path)
        parts = [p for p in url.path.split("/") if p]
        if len(parts) != 1 or not TOPIC_RE.match(unquote(parts[0])):
            return self.refuse(400, "bad topic")
        topic = unquote(parts[0])
        try:
            n = int(self.headers.get("Content-Length") or "")
        except ValueError:
            return self.refuse(411, "a Content-Length is needed")
        if n < 0 or n > ATTACH_MAX:
            left = n if 0 < n <= 4 * ATTACH_MAX else 0           # (read it off the line first, so the sender gets the answer and not a broken pipe)
            while left > 0:
                chunk = self.rfile.read(min(65536, left))
                if not chunk:
                    break
                left -= len(chunk)
            return self.refuse(413, "too large")
        if not allow(self.caller(), "pub", n):
            return self.refuse(429, "too many requests")
        body = b""
        while len(body) < n:
            chunk = self.rfile.read(min(65536, n - len(body)))
            if not chunk:
                return self.refuse(400, "the body stopped short")
            body += chunk
        qs = parse_qs(url.query)
        name = self.headers.get("X-Filename") or self.headers.get("Filename") or (qs.get("filename") or qs.get("f") or [None])[0]
        if name is None and n <= MSG_MAX:
            try:
                text = body.decode("utf-8")
            except UnicodeDecodeError:
                text = None
            if text is not None:
                m = store(topic, text)
                STATS["pub"] += 1
                return self.send(200, public(m, self.base()))
        name = re.sub(r"[^A-Za-z0-9._-]", "_", str(name or "attachment.bin"))[:80] or "attachment.bin"
        m = store(topic, "You received a file: " + name, body, name, self.headers.get("Content-Type"))
        STATS["pub"] += 1
        STATS["files"] += 1
        return self.send(200, public(m, self.base()))

    do_POST = publish
    do_PUT = publish


def own_hash():
    try:
        with open(os.path.abspath(__file__), "rb") as f:
            return hashlib.sha256(f.read()).hexdigest()
    except OSError:
        return ""


def keeper(first_hash):
    """Once a minute: expiry; once an hour: one line of counts; a new door.py on disk: stop, so systemd starts the new one."""
    last_line = time.time()
    while True:
        time.sleep(60)
        try:
            sweep()
            now = time.time()
            if now - last_line >= 3600:
                with LOCK:
                    say("Door: %d messages and %d files (%.1f MB) kept on %d topics; this hour %d published (%d files), "
                        "%d reads, %d refused for the ration, %d bad requests" % (
                            len(MSGS), sum(1 for m in MSGS if m.get("attachment")), FILE_BYTES[0] / 1e6, len(BY_TOPIC),
                            STATS["pub"], STATS["files"], STATS["get"], STATS["refused"], STATS["bad"]))
                    for k in ("pub", "files", "get", "refused", "bad"):
                        STATS[k] = 0
                last_line = now
            h = own_hash()
            if h and first_hash and h != first_hash:
                say("Door: door.py changed on disk - stopping, to start again on the new code")
                with LOCK:
                    if LOG_FH[0]:
                        LOG_FH[0].flush()
                os._exit(0)
        except Exception as e:                                   # the keeper must not die
            say("Door: keeper: " + type(e).__name__)


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 64

    def handle_error(self, request, client_address):             # one short line, never the request
        say("Door: a request failed: " + type(sys.exc_info()[1]).__name__)


def main():
    n = load()
    srv = Server((BIND, PORT), Door)
    threading.Thread(target=keeper, args=(own_hash(),), daemon=True).start()
    say("Door: listening on %s:%d, %d messages kept from before" % (BIND, PORT, n))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
