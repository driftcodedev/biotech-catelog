package io.github.driftcodedev.slabscanner;

/**
 * What can be measured of a frame without reading a code in it - a few milliseconds a frame, so EVERY frame gets it:
 *
 *   sharp  the variance of the Laplacian of a 512 x 512 patch (the same measure as the web app's and the iPhone app's:
 *          a sharp sheet of codes gives hundreds, a blurred one tens) - at the frame's middle, or where codes were found;
 *   edge   the mean change between neighbouring dots over the whole picture (x 10), every 4th dot: sharpness that does
 *          not depend on what is in the middle;
 *   mean, p1, p99  the brightness (0-255): the mean and the levels 1% / 99% of the dots lie under;
 *   blown  dots at 250 or more, per thousand (glare, or too long an exposure);
 *   dx, dy how far the picture moved since the frame before, in dots: each frame's column sums and row sums (every 8th
 *          dot) are slid over the previous frame's until they fit best (the iPhone app's Record.shiftOf; on its videos
 *          this agreed with the codes' own tracks to a few dots). fit says how good the best fit was against a bad one
 *          (0 = perfect, 1 = no better than anywhere else: a plain table moves "nowhere").
 *
 * One instance belongs to one thread (it keeps the previous frame's sums).
 */
final class FrameStats {
    private static final int STEP = 8, REACH = 64;      // profiles at every 8th dot; shifts up to 64 * 8 = 512 dots
    private final int[] hist = new int[256];
    private int[] col = new int[0], row = new int[0], pcol = new int[0], prow = new int[0];
    private int pw, ph;
    private boolean havePrev;
    private final float[] fitOut = new float[2];

    int sharp, edge, mean, p1, p99, blown;
    float dx, dy, fit;
    boolean moved;      // dx / dy hold a measurement

    void forget() {
        havePrev = false;
    }

    void measure(byte[] y, int w, int h, int stride, int cx, int cy) {
        // ---- sharpness of a patch
        int half = 256;
        if (cx < 0) cx = w / 2;
        if (cy < 0) cy = h / 2;
        int x0 = Math.max(1, Math.min(w - 2 * half - 1, cx - half)), y0 = Math.max(1, Math.min(h - 2 * half - 1, cy - half));
        int pwid = Math.min(2 * half, w - 2), phei = Math.min(2 * half, h - 2);
        long s = 0, s2 = 0;
        for (int yy = 0; yy < phei; yy++) {
            int i = (y0 + yy) * stride + x0;
            for (int xx = 0; xx < pwid; xx++, i++) {
                int l = 4 * (y[i] & 255) - (y[i - 1] & 255) - (y[i + 1] & 255) - (y[i - stride] & 255) - (y[i + stride] & 255);
                s += l;
                s2 += (long) l * l;
            }
        }
        long cnt = (long) pwid * phei;
        if (cnt > 0) {
            double m = (double) s / cnt;
            sharp = (int) Math.round((double) s2 / cnt - m * m);
        } else sharp = 0;

        // ---- the whole picture on a grid: change between neighbours, brightness, and the sums for the movement
        long e = 0, ecnt = 0;
        for (int yy = 4; yy < h - 4; yy += 4) {
            int i = yy * stride + 4;
            for (int xx = 4; xx < w - 4; xx += 4, i += 4) {
                int a = (y[i + 1] & 255) - (y[i - 1] & 255), b = (y[i + stride] & 255) - (y[i - stride] & 255);
                e += (a < 0 ? -a : a) + (b < 0 ? -b : b);
            }
            ecnt += (w - 8 + 3) / 4;
        }
        edge = ecnt > 0 ? (int) (e * 10 / ecnt) : 0;

        int cw = w / STEP, rh = h / STEP;
        if (col.length != cw || row.length != rh) {
            col = new int[cw];
            row = new int[rh];
            pcol = new int[cw];
            prow = new int[rh];
            havePrev = false;
        }
        java.util.Arrays.fill(hist, 0);
        java.util.Arrays.fill(col, 0);
        java.util.Arrays.fill(row, 0);
        long sum = 0;
        for (int r = 0; r < rh; r++) {
            int i = (r * STEP + STEP / 2) * stride + STEP / 2, rs = 0;
            for (int c = 0; c < cw; c++, i += STEP) {
                int v = y[i] & 255;
                hist[v]++;
                col[c] += v;
                rs += v;
            }
            row[r] = rs;
            sum += rs;
        }
        int total = cw * rh;
        mean = total > 0 ? (int) (sum / total) : 0;
        int acc = 0, lo = -1, hi = -1, t1 = total / 100, t99 = total - total / 100;
        for (int v = 0; v < 256; v++) {
            acc += hist[v];
            if (lo < 0 && acc > t1) lo = v;
            if (hi < 0 && acc >= t99) hi = v;
        }
        p1 = Math.max(lo, 0);
        p99 = hi < 0 ? 255 : hi;
        int bl = 0;
        for (int v = 250; v < 256; v++) bl += hist[v];
        blown = total > 0 ? (int) (bl * 1000L / total) : 0;

        // ---- how far the picture moved
        moved = false;
        dx = dy = 0;
        fit = 1;
        if (havePrev && pw == w && ph == h) {
            float fx = slide(pcol, col, cw), qx = fitOut[1];
            float fy = slide(prow, row, rh), qy = fitOut[1];
            dx = fx * STEP;
            dy = fy * STEP;
            fit = Math.max(qx, qy);
            moved = true;
        }
        int[] t = pcol;
        pcol = col;
        col = t;
        t = prow;
        prow = row;
        row = t;
        pw = w;
        ph = h;
        havePrev = true;
    }

    /** The shift of profile b against profile a (in profile steps, to a fraction); fitOut[1] = best error / mean error. */
    private float slide(int[] a, int[] b, int n) {
        int reach = Math.min(REACH, n / 3);
        long ma = 0, mb = 0;
        for (int i = 0; i < n; i++) {
            ma += a[i];
            mb += b[i];
        }
        int da = (int) (ma / n), db = (int) (mb / n);
        double best = Double.MAX_VALUE, all = 0;
        int bestS = 0;
        double[] err = new double[2 * reach + 1];
        for (int sft = -reach; sft <= reach; sft++) {
            int from = Math.max(0, -sft), to = Math.min(n, n - sft);
            long d = 0;
            for (int i = from; i < to; i++) {
                int v = (a[i] - da) - (b[i + sft] - db);
                d += v < 0 ? -v : v;
            }
            double m = (double) d / Math.max(1, to - from);
            err[sft + reach] = m;
            all += m;
            if (m < best) {
                best = m;
                bestS = sft;
            }
        }
        double mean = all / (2 * reach + 1);
        fitOut[1] = mean > 0 ? (float) (best / mean) : 1;
        float frac = 0;
        int k = bestS + reach;
        if (k > 0 && k < 2 * reach) {
            double l = err[k - 1], c = err[k], r = err[k + 1], den = l - 2 * c + r;
            if (den > 1e-9) frac = (float) (0.5 * (l - r) / den);
        }
        // b[i + s] fits a[i]: what was at i is now at i + s
        return bestS + frac;
    }
}
