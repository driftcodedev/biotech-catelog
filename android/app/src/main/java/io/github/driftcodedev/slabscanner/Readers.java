package io.github.driftcodedev.slabscanner;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * The reader threads. Each takes the newest frame on offer, cuts it the way whose turn it is, and hands every piece to
 * Google's reader:
 *
 *   W  the whole frame as it is (12 megapixels in one piece);
 *   Q  four overlapping quarters (each 0.56 of the frame's width and height);
 *   N  nine overlapping pieces (each 0.4).
 *
 * WHY THREE WAYS: on the iPhone, Apple's reader found NOTHING in a whole 12-megapixel frame of small codes and nearly
 * all of them in nine pieces - a reader shrinks what it is given to a working size of its own. Whether Google's does
 * the same on this phone is not written anywhere; the three ways taken in turn, with the codes each found and the time
 * each took in every frame's line, measure it.
 *
 * A frame is read by one thread in one way. Frames that must be read (the ones kept losslessly, so that our own reader
 * can later be run on the very same dots) wait in a short queue; all others are "newest wins": while the readers are
 * busy, a newer frame replaces the waiting one.
 */
final class Readers {
    interface Out {
        void read(Result r);

        void event(String what, String detail);
    }

    static final class Result {
        int n;
        long ts;
        char kind;
        int ms, copyMs, reader, tiles;
        List<GoogleReader.Hit> hits = new ArrayList<>();
        String error;
    }

    private static final float[][] W = {{0, 0, 1, 1}};
    private static final float[][] Q = {{0, 0, .56f, .56f}, {.44f, 0, .56f, .56f}, {0, .44f, .56f, .56f}, {.44f, .44f, .56f, .56f}};
    private static final float[][] N = {
            {0, 0, .4f, .4f}, {.3f, 0, .4f, .4f}, {.6f, 0, .4f, .4f},
            {0, .3f, .4f, .4f}, {.3f, .3f, .4f, .4f}, {.6f, .3f, .4f, .4f},
            {0, .6f, .4f, .4f}, {.3f, .6f, .4f, .4f}, {.6f, .6f, .4f, .4f}};

    private final Out out;
    private final Object lock = new Object();
    private Frame newest;
    private final ArrayDeque<Frame> must = new ArrayDeque<>();
    private Thread[] threads;
    private volatile boolean on;
    private final AtomicInteger turn = new AtomicInteger(), busy = new AtomicInteger();
    /** The ways taken in turn, e.g. "WQN" or "N". */
    volatile String kinds = "WQN";

    Readers(Out out) {
        this.out = out;
    }

    void start(int n) {
        if (threads != null) return;
        on = true;
        threads = new Thread[n];
        for (int i = 0; i < n; i++) {
            final int id = i;
            threads[i] = new Thread(() -> run(id), "reader-" + i);
            threads[i].setPriority(Thread.NORM_PRIORITY - 1);
            threads[i].start();
        }
    }

    void stop() {
        on = false;
        synchronized (lock) {
            if (newest != null) newest.release();
            newest = null;
            for (Frame f : must) f.release();
            must.clear();
            lock.notifyAll();
        }
        threads = null;
    }

    int busy() {
        return busy.get();
    }

    /** A frame on offer. The readers take their own hold of it; the caller keeps (and releases) its own. */
    void offer(Frame f, boolean mustRead) {
        if (!on) return;
        f.keep();
        synchronized (lock) {
            if (mustRead && must.size() < 3) must.add(f);
            else {
                if (newest != null) newest.release();
                newest = f;
            }
            lock.notify();
        }
    }

    private void run(int id) {
        GoogleReader g;
        try {
            g = new GoogleReader();
        } catch (Throwable e) {
            out.event("reader-failed", "Google's reader could not be started: " + e);
            return;
        }
        HashMap<Integer, byte[]> bufs = new HashMap<>();
        int errors = 0;
        while (on) {
            Frame f;
            synchronized (lock) {
                while (on && newest == null && must.isEmpty()) {
                    try {
                        lock.wait(500);
                    } catch (InterruptedException e) {
                        break;
                    }
                }
                if (!on) break;
                f = must.poll();
                if (f == null) {
                    f = newest;
                    newest = null;
                }
            }
            if (f == null) continue;
            busy.incrementAndGet();
            Result r = new Result();
            r.n = f.n;
            r.ts = f.ts;
            r.reader = id;
            try {
                String ks = kinds;
                r.kind = ks.isEmpty() ? 'N' : ks.charAt(Math.floorMod(turn.getAndIncrement(), ks.length()));
                float[][] tiles = r.kind == 'W' ? W : r.kind == 'Q' ? Q : N;
                r.tiles = tiles.length;
                long t0 = System.nanoTime(), copy = 0;
                for (float[] t : tiles) {
                    // every piece of one way has the same size (so its buffer is made once); the last ones are pushed inside
                    int tw = Math.min(f.w, (int) (t[2] * f.w)) & ~1, th = Math.min(f.h, (int) (t[3] * f.h)) & ~1;
                    int x = Math.min(((int) (t[0] * f.w)) & ~1, f.w - tw), y = Math.min(((int) (t[1] * f.h)) & ~1, f.h - th);
                    if (tw < 64 || th < 64) continue;
                    long c0 = System.nanoTime();
                    int key = tw * 16384 + th;
                    byte[] b = bufs.get(key);
                    if (b == null) {
                        if (bufs.size() > 6) bufs.clear();
                        b = new byte[tw * th * 3 / 2];
                        java.util.Arrays.fill(b, tw * th, b.length, (byte) 128);
                        bufs.put(key, b);
                    }
                    for (int row = 0; row < th; row++) System.arraycopy(f.y, (y + row) * f.stride + x, b, row * tw, tw);
                    copy += System.nanoTime() - c0;
                    List<GoogleReader.Hit> hits = g.read(b, tw, th);
                    for (GoogleReader.Hit h : hits) {
                        boolean dup = false;
                        for (GoogleReader.Hit o : r.hits) {
                            if (o.format == h.format && o.text.equals(h.text)) {
                                dup = true;
                                break;
                            }
                        }
                        if (dup) continue;
                        for (int i = 0; i < 8; i += 2) {
                            h.xy[i] += x;
                            h.xy[i + 1] += y;
                        }
                        r.hits.add(h);
                    }
                }
                r.ms = (int) ((System.nanoTime() - t0) / 1000000);
                r.copyMs = (int) (copy / 1000000);
            } catch (Throwable e) {
                r.error = String.valueOf(e);
                if (++errors <= 3) out.event("reader-error", r.error);
            } finally {
                f.release();
                busy.decrementAndGet();
            }
            try {
                out.read(r);
            } catch (Throwable ignored) {
            }
        }
        g.close();
    }
}
