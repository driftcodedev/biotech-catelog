package io.github.driftcodedev.slabscanner;

import java.util.ArrayDeque;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * One camera frame's grey plane (the Y of YUV: one byte a dot, row after row, each row "stride" bytes long of which the
 * first "w" are the picture). A 12-megapixel frame is 12 MB, thirty of them arrive a second, so the bytes live in a
 * small pool of buffers that are handed round: whoever holds a frame calls keep() for every further holder and
 * release() when done; the buffer goes back to the pool when nobody holds it.
 */
final class Frame {
    byte[] y;
    int w, h, stride;
    long ts;          // the camera's time stamp, nanoseconds
    int n;            // the frame's number since the camera started
    private final AtomicInteger holders = new AtomicInteger();
    private final Pool pool;

    private Frame(Pool pool) {
        this.pool = pool;
    }

    void keep() {
        holders.incrementAndGet();
    }

    void release() {
        if (holders.decrementAndGet() == 0) pool.back(this);
    }

    static final class Pool {
        private final ArrayDeque<Frame> free = new ArrayDeque<>();
        private final int max;
        private int made;

        Pool(int max) {
            this.max = max;
        }

        /** A buffer of at least "bytes" bytes held once by the caller, or null when all are in use. */
        synchronized Frame take(int bytes) {
            Frame f = free.poll();
            if (f == null) {
                if (made >= max) return null;
                made++;
                f = new Frame(this);
            }
            if (f.y == null || f.y.length < bytes) f.y = new byte[bytes];
            f.holders.set(1);
            return f;
        }

        private synchronized void back(Frame f) {
            free.add(f);
        }

        synchronized void clear() {
            free.clear();
            made = 0;
        }
    }
}
