package io.github.driftcodedev.slabscanner;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * OUR OWN READER in the app (a6): the website's reader itself - page/app's scan-worker.js, finder.js and zxing - run in
 * a web view nobody sees, on threads of its own, and fed the FULL SENSOR'S raw picture in pieces.
 *
 * WHY. Brett's first full-sensor files (2026-12-16) read with this reader on the build machine: one frame at the tape's
 * 2.5 ft gave 47 right codes and at 3 ft 33, none wrong - where the 12-megapixel picture gave 0 and Google's reader
 * (the only one in the app until now) read nothing in four tests. So the reader has to be in the app; and a moving
 * test can only be judged on the phone, since a raw frame is 33 MB packed and twenty attachments hold about ten.
 *
 * HOW. The web view loads reader.html from the app's own files (the address below is answered from the app's assets -
 * nothing goes over the network). That page starts N threads; each, when free, asks for /frame and gets a piece of the
 * newest raw picture as grey bytes (Raw.tile: every dot of the sensor a grey sample, toned as the reader expects,
 * smoothed when the sensitivity is high), reads it, and tells the app what it read (SlabApp.result, one line of JSON).
 * A picture is cut in 3 x 2 pieces overlapping by 320 dots (a code up to that long lies whole in one of them): on the
 * nine real frames six pieces read 234 codes against 217 for four, in less time. The camera's raw picture is copied
 * once (Cam.Hold) and the pieces are cut from the copy as the threads ask; the next picture is copied when the last
 * piece of this one has been cut.
 *
 * Every piece's answer carries its timings and every box the finder found, read or not (the reader's own log): they
 * go into the test's file as ours.json.
 */
final class OurReader {
    static final String HOST = "appassets.androidplatform.net";
    static final int COLS = 3, ROWS = 2, OVER = 320, HEAD = 32;
    /**
     * A picture is smoothed (Raw.tile) when its grain - the noise of one dot on white, as a share of white, measured on
     * the picture itself (Raw.measure) - is at least this. On Brett's frames: grain 0.025 (1/30 s in his room) read
     * better as it was (46 codes against 39 smoothed), 0.046 and up (1/125 s and faster) read better smoothed (9 -> 15,
     * 10 -> 24, at 0.08-0.09: 11 -> 34, 7 -> 38). The grain follows the light caught, not the ISO number: a6 went by the
     * ISO (250) and so left dark pictures at a low ISO unsmoothed.
     */
    static final float SMOOTH_GRAIN = 0.035f;
    /**
     * ...and smoothed TWICE (Raw.tile's 2) from this grain on: the fastest shutters in a dim room. From a clean frame
     * with grain added: at 0.12 once read 24 codes and twice 12, at 0.17 once 8 and twice 15, at 0.24 none and 3.
     * (Simulated; a7's tests compare the two on real pictures: SMOOTH_COMPARE smooths every other heavy-grain picture
     * once and the rest twice.)
     */
    static final float SMOOTH_HEAVY = 0.145f;
    /**
     * a7's FILES (round 3): at 1/2000 s (grain 0.16-0.17) a picture smoothed twice gave 17.4 / 12.2 / 16.5 right codes
     * (2.5 / 3 / 2 ft) against 5.0 / 4.6 / 3.8 smoothed once: SMOOTH_HEAVY stands. What stops a grainy picture is the
     * FINDER: of ~800 boxes it found, the lines of 130-160 were cut at 1/500 s, of 44-56 at 1/1000 s, of 10-14 (once)
     * and 36-47 (twice) at 1/2000 s - the rest refused because their rows did not agree (the finder's minFold 0.5,
     * set on clean pictures). THE NEW WAY for a picture with grain from FIND_GRAIN: its boxes are looked for in a more
     * smoothed picture than their lines are cut from (reader-worker.js makes it), and a box's rows need only agree to
     * FOLD_GRAINY %. Right codes in the three kept windows, old way -> new way: 1/1000 s 22 / 10 / 14 -> 32 / 14 / 31,
     * 1/2000 s 18 / 14 / 12 -> 21 / 20 / 30, 1/500 s (grain 0.09) 42 / 0 / 31 -> 43 / 0 / 32. Three windows a shutter
     * is little: a8's tests read every other grainy picture the old way (SMOOTH_COMPARE), so the phone itself says.
     */
    static final float FIND_GRAIN = 0.095f;
    static final int FOLD_GRAINY = 30;
    /**
     * A reading by the grey-line reader ALONE counts as strong only with a fit of B_FIT or a lead of B_LEAD over its
     * next best reading; otherwise it is faint (half a point, and never enough by itself). In rounds 2 and 3 (563
     * pictures) the reader gave 2,018 right readings and 8 wrong ones in that class: every wrong one had a fit under
     * 0.90 AND a lead under 0.20 (as 692 of the right ones). Two of them come again and again - the sheet's
     * 6250671575 read as 62501915 and 143338902 as 158018902 (their check symbols happen to agree) - and one reached
     * 1.5 of the 2 points a number needs. Replayed on both rounds the stricter class costs 0-3 of 115-184 counted
     * numbers a test and no time, and no wrong number gets past one point.
     */
    static final float B_FIT = 0.90f, B_LEAD = 0.20f;
    /**
     * SMALL CODES (the scanner, and a test that runs as the scanner, tell how long the codes they read are: codeLen;
     * the other tests leave it 0). Under SMALL_LEN dots a thin bar is about 1.6 dots or less and a second smoothing
     * takes the bars with the grain: such a picture is smoothed once however grainy, never twice.
     * THE 18 KEPT WINDOWS of rounds 3 to 5, all found the new way, right codes not smoothed / once / twice: 158 / 278 /
     * 229 in all. Small codes (a true 3 ft, a bar 1.4-1.5 dots) at grain 0.15: 4 / 6 / 1 and 3 / 4 / 2. Twice is the
     * better only for larger codes at grain 0.165 (1/2000 s in his room: 16 against 20, 18 against 21). NOT smoothing a
     * small code's picture (a9 did, from grain 0.095 to 0.13, on one window's 11 against 7) does not hold: 9 against
     * 10 and 5 against 8 on round 5's, and at his own 2.5 ft the codes are 146-171 dots long, on both sides of
     * SMALL_LEN, where a picture not smoothed read 8 codes against 29 and none against 22. Taken out in a10.
     */
    static final float SMALL_LEN = 155f;
    /** NEVER: every picture as it is. AUTO: the new way. COMPARE: pictures by turns the old way (a7's: 'A') and the new ('B'). */
    static final int SMOOTH_NEVER = 0, SMOOTH_AUTO = 1, SMOOTH_COMPARE = 2;

    interface Out {
        /** a reader thread or the answering thread: one picture is through - every piece answered, or given up on after 6 s */
        void frame(RFrame f);

        void readerEvent(String what, String detail);
    }

    static final class Read {
        String text, format, by;
        char cls;                   // A sure, B strong, C weak, D faint (scan-worker.js)
        float fit = -1, gap = -1;
        int lines, piece;
        boolean demoted;            // the reader said strong; taken as faint here (B_FIT, B_LEAD)
        int[] xy = new int[8];      // the corners, dots of the full picture
    }

    static final class Piece {
        int id, k, x0, y0, w, h;
        int worker = -1, ms = -1, exp = -1, sm = -1, fetchMs = -1, waitMs = -1, makeMs = -1, sharp = -1;
        long handedNs, answeredNs;
        boolean answered;
        String t, err;              // t: the reader's own account of the piece (timings, every box), as it sent it
        final List<Read> reads = new ArrayList<>();
    }

    static final class RFrame {
        int seq, n, iso, w, h;
        float grain = -1, white = -1;
        long ts, expNs, heldNs, firstNs, doneNs;
        boolean smooth, delivered;
        int level;                  // 0 as it is, 1 smoothed, 2 smoothed twice
        int find;                   // 1: the boxes are looked for in a more smoothed picture than this
        int fold;                   // how well a box's rows must agree, % (0 = the finder's own 50)
        char rule = 'B';            // 'A' the old way (a7), 'B' the new
        boolean same;               // the two ways are the same for this picture (its grain is under FIND_GRAIN)
        String tone;
        Piece[] pieces;
        int handed, answered;
    }

    private final Activity act;
    private final Out out;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Object lock = new Object();
    private WebView web;
    private ViewGroup parent;
    private volatile boolean stopped = true, feed;
    private volatile Cam cam;
    volatile int smoothMode = SMOOTH_AUTO;
    /** how long the codes being read are in the picture, dots (0: not known) - the scanner sets it */
    volatile float codeLen;
    /** at least this long from one picture's start to the next: 0 while a test records; longer while the screen only waits (four threads reading without pause heat the phone) */
    volatile int gapMs = 1200;
    private volatile long lastStartMs;
    volatile int threads, hello, restarts;
    volatile String agent = "", lastError = "";
    volatile boolean pageUp;

    private RFrame cur, fresh;
    private Cam.Hold curHold, freshHold;
    private int nextPiece, making, seq, ids;
    private final List<RFrame> open = new ArrayList<>();
    private final Map<Integer, Object[]> byId = new ConcurrentHashMap<>();
    private final ArrayDeque<byte[]> pool = new ArrayDeque<>();
    private int notes;

    OurReader(Activity act, Out out) {
        this.act = act;
        this.out = out;
    }

    /** What the reader said of itself since the screen opened (its start is before any test's recording): the first 40 lines. */
    final List<String> log = java.util.Collections.synchronizedList(new ArrayList<String>());
    private final long born = SystemClock.elapsedRealtime();

    private void note(String what, String detail) {
        if (log.size() < 40) log.add((SystemClock.elapsedRealtime() - born) + " ms: " + what + " " + detail);
        try {
            out.readerEvent(what, detail);
        } catch (Throwable ignored) {
        }
    }

    boolean ready() {
        return !stopped && hello > 0;
    }

    /** Whether the reader should ask the camera for raw pictures (full-sensor mode on, the camera running). */
    void feed(Cam c, boolean on) {
        cam = c;
        feed = on && c != null;
        if (feed && due()) c.wantHold();
        synchronized (lock) {
            lock.notifyAll();
        }
    }

    private boolean due() {
        return SystemClock.elapsedRealtime() - lastStartMs >= gapMs;
    }

    // ------------------------------------------------------------------------------------------------- the web view

    /** UI thread. */
    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    void start(ViewGroup into, int n) {
        parent = into;
        threads = n;
        synchronized (lock) {
            cur = null;
            curHold = null;
            fresh = null;
            freshHold = null;
            nextPiece = 0;
            making = 0;
            open.clear();
        }
        byId.clear();
        stopped = false;
        hello = 0;
        pageUp = false;
        try {
            web = new WebView(act);
            if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
            WebSettings s = web.getSettings();
            s.setJavaScriptEnabled(true);
            s.setAllowFileAccess(false);
            s.setAllowContentAccess(false);
            s.setCacheMode(WebSettings.LOAD_NO_CACHE);
            web.addJavascriptInterface(new Bridge(), "SlabApp");
            web.setWebViewClient(new WebViewClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                    return answer(req.getUrl());
                }

                @Override
                public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                    String how = Build.VERSION.SDK_INT >= 26 && d != null && d.didCrash() ? "crashed" : "was ended by the phone (memory?)";
                    lastError = "our reader's page " + how;
                    note("our-reader-gone", lastError);
                    ui.post(() -> {
                        boolean again = !stopped && restarts < 2;
                        ViewGroup p = parent;
                        int nn = Math.max(1, threads - 1);
                        closeWeb();
                        if (again && p != null) {
                            restarts++;
                            start(p, nn);          // once more, with a thread fewer
                        }
                    });
                    return true;
                }
            });
            web.setWebChromeClient(new WebChromeClient() {
                @Override
                public boolean onConsoleMessage(ConsoleMessage m) {
                    if (notes++ < 12) note("our-reader-says", m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                    return true;
                }
            });
            into.addView(web, new ViewGroup.LayoutParams(2, 2));       // in the window (a page off the window is slowed down), too small to see
            web.loadUrl("https://" + HOST + "/app/reader.html?n=" + n);
            note("our-reader-start", n + " threads asked for");
        } catch (Throwable e) {
            lastError = "our reader could not start: " + e;
            note("our-reader-failed", lastError);
            stopped = true;
        }
    }

    private void closeWeb() {
        WebView w = web;
        web = null;
        if (w == null) return;
        try {
            if (parent != null) parent.removeView(w);
        } catch (Throwable ignored) {
        }
        try {
            w.destroy();
        } catch (Throwable ignored) {
        }
    }

    /** UI thread. */
    void stop() {
        stopped = true;
        feed = false;
        synchronized (lock) {
            if (curHold != null && making == 0) {
                curHold.release();
                curHold = null;
                cur = null;
            }
            if (freshHold != null) {
                freshHold.release();
                freshHold = null;
                fresh = null;
            }
            lock.notifyAll();
        }
        closeWeb();
        hello = 0;
        pageUp = false;
    }

    private static String mime(String path) {
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".wasm")) return "application/wasm";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".json") || path.endsWith(".webmanifest")) return "application/json";
        return "application/octet-stream";
    }

    /** Any of the web view's own threads: every address the page asks for is answered here, from the app. */
    private WebResourceResponse answer(Uri u) {
        Map<String, String> hd = new HashMap<>();
        hd.put("Cache-Control", "no-store");
        try {
            String path = u.getPath() == null ? "" : u.getPath();
            if (HOST.equals(u.getHost())) {
                if (path.equals("/frame")) return new WebResourceResponse("application/octet-stream", null, 200, "OK", hd, new PieceStream());
                if (path.startsWith("/app/") && !path.contains("..")) {
                    String file = path.substring(5);
                    String m = mime(file);
                    InputStream in = act.getAssets().open(file);
                    return new WebResourceResponse(m, m.startsWith("text/") || m.endsWith("json") ? "utf-8" : null, 200, "OK", hd, in);
                }
            }
        } catch (Throwable e) {
            if (notes++ < 12) note("our-reader-file", u + ": " + e);
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", hd, new ByteArrayInputStream(new byte[0]));
    }

    // ---------------------------------------------------------------------------------------------- pictures in

    /** frames thread: a raw picture the camera copied. True when the reader took it (it retains it). */
    boolean offer(Cam.Hold h) {
        synchronized (lock) {
            if (stopped || !feed || freshHold != null || hello == 0 || !due()) return false;
            RFrame f = new RFrame();
            f.seq = seq++;
            f.n = h.n;
            f.ts = h.ts;
            f.iso = h.iso;
            f.expNs = h.expNs;
            f.w = h.w;
            f.h = h.h;
            f.heldNs = SystemClock.elapsedRealtimeNanos();
            int sm = smoothMode;
            f.grain = h.tone == null ? -1 : h.tone.grain;
            f.white = h.tone == null ? -1 : h.tone.white;
            boolean grainy = sm != SMOOTH_NEVER && f.grain >= FIND_GRAIN;
            float cl = codeLen;
            boolean small = cl > 60 && cl < SMALL_LEN;
            f.level = sm == SMOOTH_NEVER || f.grain < SMOOTH_GRAIN ? 0 : f.grain < SMOOTH_HEAVY || small ? 1 : 2;
            f.rule = sm == SMOOTH_COMPARE && (f.seq & 1) == 0 ? 'A' : 'B';
            f.same = !grainy;
            f.find = grainy && f.rule == 'B' ? 1 : 0;
            f.fold = grainy && f.rule == 'B' ? FOLD_GRAINY : 0;
            f.smooth = f.level > 0;
            f.tone = h.tone == null ? "" : h.tone.text();
            int[] size = new int[2];
            int[][] at = Raw.grid(h.w, h.h, COLS, ROWS, OVER, size);
            f.pieces = new Piece[at.length];
            for (int k = 0; k < at.length; k++) {
                Piece p = new Piece();
                p.id = ++ids;
                p.k = k;
                p.x0 = at[k][0];
                p.y0 = at[k][1];
                p.w = size[0];
                p.h = size[1];
                f.pieces[k] = p;
            }
            h.retain();
            fresh = f;
            freshHold = h;
            lock.notifyAll();
            return true;
        }
    }

    private static void put(byte[] b, int at, int v) {
        b[at] = (byte) v;
        b[at + 1] = (byte) (v >> 8);
        b[at + 2] = (byte) (v >> 16);
        b[at + 3] = (byte) (v >> 24);
    }

    private static byte[] head(int flags) {
        byte[] b = new byte[HEAD];
        put(b, 12, flags);
        return b;
    }

    /** One of the web view's threads, for a reader thread that is free: the next piece (waits a quarter of a second for one). */
    private byte[] next() {
        Piece pc;
        RFrame f;
        Cam.Hold h;
        List<RFrame> late = null;
        synchronized (lock) {
            long now = SystemClock.elapsedRealtime(), until = now + 250;
            for (; ; ) {
                if (stopped) return head(8);
                if (cur != null && nextPiece < cur.pieces.length) break;
                if (cur == null && freshHold != null) {
                    cur = fresh;
                    curHold = freshHold;
                    fresh = null;
                    freshHold = null;
                    nextPiece = 0;
                    lastStartMs = SystemClock.elapsedRealtime();
                    cur.firstNs = SystemClock.elapsedRealtimeNanos();
                    open.add(cur);
                    continue;
                }
                Cam c = cam;
                if (feed && c != null && cur == null && due()) c.wantHold();
                long left = until - SystemClock.elapsedRealtime();
                if (left <= 0) return head(0);
                try {
                    lock.wait(left);
                } catch (InterruptedException e) {
                    return head(0);
                }
            }
            f = cur;
            h = curHold;
            pc = f.pieces[nextPiece++];
            making++;
            f.handed++;
            pc.handedNs = SystemClock.elapsedRealtimeNanos();
            byId.put(pc.id, new Object[]{f, pc});
            // a picture whose pieces were never all answered (a thread died) is handed on as it is after 6 s
            for (int i = open.size() - 1; i >= 0; i--) {
                RFrame o = open.get(i);
                if (o.delivered) open.remove(i);
                else if (o != f && pc.handedNs - o.firstNs > 6000000000L) {
                    o.delivered = true;
                    o.doneNs = pc.handedNs;
                    open.remove(i);
                    if (late == null) late = new ArrayList<>();
                    late.add(o);
                }
            }
        }
        if (late != null) for (RFrame o : late) out.frame(o);
        int need = HEAD + pc.w * pc.h;
        byte[] b = null;
        synchronized (pool) {
            while (!pool.isEmpty() && b == null) {
                byte[] x = pool.poll();
                if (x.length == need) b = x;
            }
        }
        try {
            if (b == null) b = new byte[need];
            long t0 = System.nanoTime();
            Raw.tile(h.buf, h.w, h.h, h.stride, pc.x0, pc.y0, pc.w, pc.h, h.tone, f.level, b, HEAD);
            pc.makeMs = (int) ((System.nanoTime() - t0) / 1000000);
            put(b, 0, pc.id);
            put(b, 4, pc.w);
            put(b, 8, pc.h);
            put(b, 12, 1 | (f.find << 4) | (f.fold << 8));     // 1: the reader's log of every box with its answer; how to look for the boxes
            put(b, 16, pc.x0);
            put(b, 20, pc.y0);
            put(b, 24, f.seq);
            put(b, 28, pc.k);
        } catch (Throwable e) {
            lastError = "a piece could not be cut: " + e;
            if (notes++ < 12) note("our-reader-piece", lastError);
            b = head(0);
            byId.remove(pc.id);
            answered(f, pc, "not cut: " + e);
        } finally {
            synchronized (lock) {
                making--;
                if (cur == f && making == 0 && (nextPiece >= f.pieces.length || stopped)) {      // the last piece is cut: the copy is free for the next picture
                    h.release();
                    curHold = null;
                    cur = null;
                    Cam c = cam;
                    if (feed && c != null && !stopped && due()) c.wantHold();
                }
                lock.notifyAll();
            }
        }
        return b;
    }

    /** What the web view reads a piece from: the piece is cut when the first byte is asked for. */
    private final class PieceStream extends InputStream {
        private byte[] data;
        private int pos;
        private boolean made;

        private void make() {
            if (made) return;
            made = true;
            try {
                data = next();
            } catch (Throwable e) {
                data = head(0);
            }
        }

        @Override
        public int read() {
            make();
            return data != null && pos < data.length ? data[pos++] & 255 : -1;
        }

        @Override
        public int read(byte[] b, int off, int len) {
            make();
            if (data == null || pos >= data.length) return -1;
            int k = Math.min(len, data.length - pos);
            System.arraycopy(data, pos, b, off, k);
            pos += k;
            return k;
        }

        @Override
        public int available() {
            make();
            return data == null ? 0 : data.length - pos;
        }

        @Override
        public void close() {
            byte[] d = data;
            data = null;
            if (d != null && d.length > HEAD) {
                synchronized (pool) {
                    if (pool.size() < 8) pool.add(d);
                }
            }
        }
    }

    // --------------------------------------------------------------------------------------------- answers back

    /** Pieces handed to a thread and not answered yet, of pictures taken between two moments of the camera's clock (t1 0 = no end). */
    int unread(long t0, long t1) {
        int n = 0;
        for (Object[] fp : byId.values()) {
            RFrame f = (RFrame) fp[0];
            if (f.ts >= t0 && (t1 == 0 || f.ts <= t1)) n++;
        }
        synchronized (lock) {           // and the pieces of such a picture not handed to a thread yet
            if (cur != null && cur.ts >= t0 && (t1 == 0 || cur.ts <= t1)) n += cur.pieces.length - nextPiece;
            if (fresh != null && fresh.ts >= t0 && (t1 == 0 || fresh.ts <= t1)) n += fresh.pieces.length;
        }
        return n;
    }

    private void answered(RFrame f, Piece pc, String err) {
        boolean done;
        synchronized (lock) {
            if (pc.answered) return;
            pc.answered = true;
            pc.err = err;
            pc.answeredNs = SystemClock.elapsedRealtimeNanos();
            f.answered++;
            done = f.answered >= f.pieces.length && !f.delivered;
            if (done) {
                f.delivered = true;
                f.doneNs = pc.answeredNs;
            }
        }
        if (done) out.frame(f);
    }

    private final class Bridge {
        @JavascriptInterface
        public void result(String json) {
            try {
                JSONObject o = new JSONObject(json);
                String kind = o.optString("kind");
                if ("tile".equals(kind)) {
                    Object[] fp = byId.remove(o.optInt("id"));
                    if (fp == null) return;
                    RFrame f = (RFrame) fp[0];
                    Piece pc = (Piece) fp[1];
                    pc.worker = o.optInt("worker", -1);
                    pc.ms = o.optInt("ms", -1);
                    pc.exp = o.optInt("exp", -1);
                    pc.sm = o.optInt("sm", -1);
                    pc.fetchMs = o.optInt("fetchMs", -1);
                    pc.waitMs = o.optInt("waitMs", -1);
                    pc.sharp = o.optInt("sharp", -1);
                    JSONObject t = o.optJSONObject("t");
                    pc.t = t == null ? null : t.toString();
                    JSONArray res = o.optJSONArray("res");
                    if (res != null) {
                        for (int i = 0; i < res.length(); i++) {
                            JSONObject r = res.getJSONObject(i);
                            Read x = new Read();
                            x.text = r.optString("text");
                            x.format = r.optString("format");
                            x.by = r.optString("by");
                            String c = r.optString("cls");
                            x.cls = c.isEmpty() ? 'C' : c.charAt(0);
                            x.fit = r.isNull("fit") ? -1 : (float) r.optDouble("fit", -1);
                            x.gap = r.isNull("gap") ? -1 : (float) r.optDouble("gap", -1);
                            x.lines = r.optInt("lines");
                            x.piece = pc.k;
                            if (x.cls == 'B' && "g".equals(x.by) && x.fit >= 0 && x.fit < B_FIT && x.gap < B_LEAD) {
                                x.cls = 'D';
                                x.demoted = true;
                            }
                            JSONObject p = r.optJSONObject("pos");
                            if (p != null) {
                                String[] cn = {"topLeft", "topRight", "bottomRight", "bottomLeft"};
                                for (int k = 0; k < 4; k++) {
                                    JSONObject q = p.optJSONObject(cn[k]);
                                    if (q == null) continue;
                                    x.xy[2 * k] = (int) Math.round(q.optDouble("x")) + pc.x0;
                                    x.xy[2 * k + 1] = (int) Math.round(q.optDouble("y")) + pc.y0;
                                }
                            }
                            pc.reads.add(x);
                        }
                    }
                    String err = o.has("err") ? o.optString("err") : null;
                    if (err != null) lastError = "our reader: " + err;
                    answered(f, pc, err);
                } else if ("hello".equals(kind)) {
                    hello++;
                    note("our-reader-thread", String.format(Locale.US, "thread %d is up (finder %s)", o.optInt("worker"), o.optBoolean("finder")));
                    Cam c = cam;
                    if (feed && c != null && due()) c.wantHold();
                } else if ("page".equals(kind)) {
                    pageUp = true;
                    agent = o.optString("agent");
                    note("our-reader-page", o.optInt("threads") + " threads asked for, the page sees " + o.optInt("cores") + " cores; " + agent);
                } else if ("error".equals(kind)) {
                    lastError = "our reader's thread " + o.optInt("worker") + ": " + o.optString("err");
                    if (notes++ < 12) note("our-reader-error", lastError);
                }
            } catch (Throwable e) {
                if (notes++ < 12) note("our-reader-answer", String.valueOf(e));
            }
        }
    }
}
