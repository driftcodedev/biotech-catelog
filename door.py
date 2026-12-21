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

THE DIRECT LANE (2026-12-21) - the one part of the door that does keep a secret. Brett's scanned slabs are read by a
reader of his (another chat's work); it learned of a new slab from a file on GitHub and left its read in another repo
on GitHub, and the two commits and their fetches were about half of the 13 s between a scan and its read ("I want this
scans to be read as quickly as possible"). The two chats agreed on two addresses here, behind a secret sent as a
header over HTTPS (Caddy); the GitHub route stays as it is, as the record and the backup:

    GET  /lane/next[?wait=N]     -> {"links": ["https://www.psacard.com/cert/46790116/psa", ...]}: the slab links not
                                    handed out yet, each ONCE, written as in scans.csv; an empty list when there is none.
                                    wait=N (up to 25): the request stays open up to N seconds and answers the moment a
                                    link arrives, so the reader keeps one request open instead of asking again and again
    POST /lane/read              a finished read: the body is the same JSON as the file in scan-results/scans, the
                                    X-Filename header its file name (psa_46790116_1795182191580.json) -> {"ok": true};
                                    a name it already has: {"ok": true, "repeat": true}. Up to LANE_MAX bytes.
    both: header X-Lane-Key = the secret; 401 without it; 404 while no secret has been made (the lane is off)

The secret is a file beside the door's data (HOME/lane.key, the collector's user only):
    sudo -u collector python3 /opt/pokemon-collector/repo/door.py --lane-key
makes it once and shows it; Brett copies it into the reader's repo as a secret himself - it passes through no chat and
no log. The links and the reads are files in HOME/lane/ (links/, reads/): the collector's scans.py writes the first and
takes the second (the same disk, the same user), so the door stays a pipe. Links nobody fetched are dropped after
LANE_LINK_TTL (the reader then learns of the slab from scans.csv, as before), reads nobody took after LANE_READ_TTL.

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
LANE_MAX = 256 * 1024                # one read posted to the lane
LANE_WAIT_MAX = 25                   # seconds /lane/next may stay open
LANE_LINK_TTL = 600                  # a link nobody fetched
LANE_READ_TTL = 3600                 # a read the collector did not take
LANE_NAME_RE = re.compile(r"^(psa|cgc)_\d{7,13}_\d{12,14}\.json$")
LANE_HEADER = "X-Lane-Key"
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
STATS = {"pub": 0, "files": 0, "get": 0, "refused": 0, "bad": 0, "since": time.time(), "lane_links": 0, "lane_reads": 0, "lane_no": 0}
LANE_SEEN = {}                       # file names of reads taken lately (a repeat is answered, not stored again)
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


def lane_dir(sub=""):
    d = os.path.join(HOME, "lane", sub) if sub else os.path.join(HOME, "lane")
    os.makedirs(d, exist_ok=True)
    return d


def lane_key_path():
    return os.path.join(HOME, "lane.key")


def lane_key():
    """The lane's secret, or '' while none has been made (the lane is off)."""
    try:
        with open(lane_key_path(), "r", encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return ""


def lane_make_key():
    """door.py --lane-key: make the secret once (the collector's user only can read it) and return it."""
    os.makedirs(HOME, exist_ok=True)
    k = lane_key()
    if not k:
        k = secrets.token_urlsafe(32)
        p = lane_key_path()
        fd = os.open(p, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(k + "\n")
        try:                                                     # run as root by mistake: the file is the door's user's all the same
            st = os.stat(HOME)
            if os.geteuid() == 0 and st.st_uid != 0:
                os.chown(p, st.st_uid, st.st_gid)
                for sub in ("", "links", "reads", "tmp"):
                    os.chown(lane_dir(sub), st.st_uid, st.st_gid)
        except OSError:
            pass
    return k


def lane_links():
    """The links waiting in the lane, oldest first: each is handed out once (its file goes)."""
    d = lane_dir("links")
    out = []
    for name in sorted(os.listdir(d)):
        p = os.path.join(d, name)
        try:
            with open(p, "r", encoding="utf-8") as f:
                link = f.read().strip()
            os.remove(p)
        except OSError:
            continue                                             # (another request took it)
        if link:
            out.append(link)
    return out


def lane_sweep(now=None):
    now = now or time.time()
    for sub, ttl in (("links", LANE_LINK_TTL), ("reads", LANE_READ_TTL), ("tmp", 600)):
        d = os.path.join(HOME, "lane", sub)
        try:
            names = os.listdir(d)
        except OSError:
            continue
        for name in names:
            p = os.path.join(d, name)
            try:
                if now - os.path.getmtime(p) > ttl:
                    os.remove(p)
            except OSError:
                pass
    for k in [k for k, t in LANE_SEEN.items() if now - t > 6 * 3600]:
        LANE_SEEN.pop(k, None)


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

    def lane_ok(self):
        """The lane's secret header: True, or the refusal has been sent. 404 while the lane is off (no secret made)."""
        key = lane_key()
        if not key:
            self.refuse(404, "not found")
            return False
        got = self.headers.get(LANE_HEADER) or ""
        if not secrets.compare_digest(got.encode("utf-8", "replace"), key.encode()):
            STATS["lane_no"] += 1
            self.refuse(401, "the lane's key is missing or wrong")
            return False
        return True

    def lane_next(self, url):
        if self.command != "GET":                                # (a HEAD must not take the links)
            return self.refuse(405, "GET only")
        if not allow(self.caller(), "get"):
            return self.refuse(429, "too many requests")
        if not self.lane_ok():
            return
        try:
            wait = min(LANE_WAIT_MAX, max(0.0, float((parse_qs(url.query).get("wait") or ["0"])[0])))
        except ValueError:
            wait = 0.0
        end = time.time() + wait
        links = lane_links()
        while not links and time.time() < end:
            time.sleep(0.1)
            links = lane_links()
        STATS["lane_links"] += len(links)
        return self.send(200, {"links": links})

    def lane_read(self):
        try:
            n = int(self.headers.get("Content-Length") or "")
        except ValueError:
            return self.refuse(411, "a Content-Length is needed")
        if n <= 0 or n > LANE_MAX:
            left = n if 0 < n <= 4 * LANE_MAX else 0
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
        if not self.lane_ok():
            return
        name = self.headers.get("X-Filename") or self.headers.get("Filename") or ""
        if not LANE_NAME_RE.match(name):
            return self.refuse(400, "X-Filename must be the read's file name, as in scan-results/scans")
        try:
            if not isinstance(json.loads(body.decode("utf-8")), dict):
                raise ValueError
        except (UnicodeDecodeError, ValueError):
            return self.refuse(400, "the body must be the read's JSON")
        with LOCK:
            if name in LANE_SEEN:
                return self.send(200, {"ok": True, "repeat": True})
            LANE_SEEN[name] = time.time()
        tmp = os.path.join(lane_dir("tmp"), name + "." + secrets.token_hex(4))
        with open(tmp, "wb") as f:
            f.write(body)
        os.replace(tmp, os.path.join(lane_dir("reads"), name))   # (the collector never sees a half-written file)
        STATS["lane_reads"] += 1
        return self.send(200, {"ok": True})

    def do_GET(self):
        url = urlsplit(self.path)
        parts = [p for p in url.path.split("/") if p]
        if parts == ["v1", "health"]:
            return self.send(200, {"healthy": True, "door": 1})
        if parts == ["lane", "next"]:
            return self.lane_next(url)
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
        if parts == ["lane", "read"]:
            return self.lane_read()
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
            lane_sweep()
            now = time.time()
            if now - last_line >= 3600:
                with LOCK:
                    say("Door: %d messages and %d files (%.1f MB) kept on %d topics; this hour %d published (%d files), "
                        "%d reads, %d refused for the ration, %d bad requests; the lane (%s): %d links handed out, %d reads taken, "
                        "%d requests without its key" % (
                            len(MSGS), sum(1 for m in MSGS if m.get("attachment")), FILE_BYTES[0] / 1e6, len(BY_TOPIC),
                            STATS["pub"], STATS["files"], STATS["get"], STATS["refused"], STATS["bad"],
                            "on" if lane_key() else "off", STATS["lane_links"], STATS["lane_reads"], STATS["lane_no"]))
                    for k in ("pub", "files", "get", "refused", "bad", "lane_links", "lane_reads", "lane_no"):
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
    if "--lane-key" in sys.argv:                                 # make (once) and show the direct lane's secret - for Brett, on the machine
        k = lane_make_key()
        print("The direct lane's secret (header %s). Copy it into the reader's repo as a secret; it is shown nowhere else:" % LANE_HEADER)
        print(k)
        return
    n = load()
    srv = Server((BIND, PORT), Door)
    threading.Thread(target=keeper, args=(own_hash(),), daemon=True).start()
    say("Door: listening on %s:%d, %d messages kept from before; the direct lane is %s" % (BIND, PORT, n, "on" if lane_key() else "off"))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
