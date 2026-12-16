package io.github.driftcodedev.slabscanner;

import java.nio.ByteBuffer;
import java.util.Locale;

/**
 * The full sensor's raw picture -> grey (a6).
 *
 * WHAT THE RAW PICTURE IS (measured on Brett's first full-sensor files, 2026-12-16): the camera's 10-bit bytes, four dots
 * in five bytes (the first four are the dots' top 8 bits, the fifth their low 2 bits each, dot 0 lowest). The Pixel 11
 * Pro's 50-megapixel sensor gives its dots in a QUAD pattern - 2 x 2 dots of one colour, then 2 x 2 of the next (rows
 * 0-1: G G B B, rows 2-3: R R G G) - not the plain one-dot pattern, and on a black level of 64 of 1023. On white paper
 * green read 2.1 times red and 1.9 times blue.
 *
 * GREY AT THE FULL SIZE: a barcode is black on white - colourless - so every dot is a grey sample once it is divided by
 * what its own colour reads on white: (dot - black) x its colour's gain. No dots are mixed, nothing is made up between
 * them: the reader gets the sensor's own 50 million samples. The gains are taken from the picture itself (the bright
 * 4 x 4 cells: what is nearly white), held within 15% of the camera's own white balance so that a table full of yellow
 * cards cannot pull them away. Whether the pattern is quad or plain is told from the picture too.
 *
 * THE TONE: the reader was tuned on finished pictures, which are not linear in light (it undoes that itself with a power
 * of 1.6). So the grey is written as (linear) ^ 0.625, white paper at 215 of 255 before the power. On the nine raw frames
 * of 2026-12-16 the reader read 162 codes right from the linear grey and 217 from this one, none wrong either way.
 *
 * GRAIN: with a fast shutter in a dim room the sensor's gain is high and single dots are noisy. "smooth" writes each
 * dot as the mean of itself and its right, lower and lower-right neighbours (in linear light). Measured on those
 * frames: at ISO 500-1300 it brought 8-37 codes a frame to 34-47 at 19-23 inches, and cost a clean ISO-85 frame a few
 * (46 -> 39): so it is for high ISO only.
 *
 * Plain Java, no Android: the same code runs in the tests on the build machine.
 */
final class Raw {
    static final float GAMMA = 0.625f, PAPER = 215f;
    static final int R = 0, G = 1, B = 2;
    /** the colour of the four dots of a plain pattern, by Android's SENSOR_INFO_COLOR_FILTER_ARRANGEMENT: RGGB, GRBG, GBRG, BGGR */
    private static final int[][] CFA = {{R, G, G, B}, {G, R, B, G}, {G, B, R, G}, {B, G, G, R}};
    private static final byte[] GAM = new byte[4096];

    static {
        for (int i = 0; i < 4096; i++) GAM[i] = (byte) Math.round(255 * Math.pow(i / 4095.0, GAMMA));
    }

    /** How a raw frame becomes grey: the tables, and what they were made from. */
    static final class Tone {
        final short[][] lin = new short[16][1024];      // phase of the 4 x 4 pattern (row * 4 + column) -> 10-bit dot -> linear grey 0..4095
        final byte[][] bin = new byte[4][256];          // the 2 x 2 add-up: (row & 1) * 2 + (column & 1) of the added-up picture -> mean of its four dots' top 8 bits -> grey
        final float[] level = new float[3];             // what red, green, blue read on white (10-bit, less black)
        float white;                                    // green on white paper (10-bit, less black)
        float gr = 1, gb = 1;                           // green / red, green / blue
        float grain = -1;                               // the noise of one dot on white, as a share of white (-1: not measured)
        int black = 64, cfa = 2, cells;
        boolean quad = true, measured;

        String text() {
            return String.format(Locale.US, "%s pattern %d, black %d, white %.0f, gains R %.3f B %.3f, grain %.3f, %s (%d cells)", quad ? "quad" : "plain", cfa, black, white, gr, gb, grain, measured ? "measured" : "assumed", cells);
        }

        int colour(int py, int px) {
            return quad ? CFA[cfa][((py >> 1) & 1) * 2 + ((px >> 1) & 1)] : CFA[cfa][(py & 1) * 2 + (px & 1)];
        }

        void build() {
            float g[] = {gr, 1f, gb};
            double s = PAPER / 255.0 * 4095.0 / Math.max(1f, white);
            for (int p = 0; p < 16; p++) {
                double k = g[colour(p >> 2, p & 3)] * s;
                short[] t = lin[p];
                for (int v = 0; v < 1024; v++) {
                    double x = (v - black) * k;
                    t[v] = (short) (x <= 0 ? 0 : x >= 4095 ? 4095 : Math.round(x));
                }
            }
            for (int q = 0; q < 4; q++) {
                // quad: an added-up dot is four dots of one colour; plain: one red, two green, one blue
                double k = quad ? g[CFA[cfa][q]] : 4.0 / (1.0 / gr + 2.0 + 1.0 / gb);
                for (int v = 0; v < 256; v++) {
                    double x = (v * 4 + 1.5 - black) * k * s;
                    bin[q][v] = GAM[x <= 0 ? 0 : x >= 4095 ? 4095 : (int) Math.round(x)];
                }
            }
        }
    }

    /** What is assumed before a picture has been measured. awbR, awbB: the camera's white-balance gains (0 = not known). */
    static Tone assumed(int black, int cfa, boolean quad, float awbR, float awbB) {
        Tone t = new Tone();
        t.black = black;
        t.cfa = cfa < 0 || cfa > 3 ? 2 : cfa;
        t.quad = quad;
        t.gr = awbR > 0 ? awbR : 2.1f;
        t.gb = awbB > 0 ? awbB : 1.9f;
        t.white = 480;
        t.build();
        return t;
    }

    private static int dot(ByteBuffer b, int at, int i) {
        return ((b.get(at + i) & 255) << 2) | (((b.get(at + 4) & 255) >> (2 * i)) & 3);
    }

    /**
     * The tables for this picture, from the picture itself: every 8th 4 x 4 cell both ways; the cells nearly as bright as
     * the brightest percent (and not blown out) are taken for white. Fewer than 300 such cells: the tables before stay.
     */
    static Tone measure(ByteBuffer raw, int w, int h, int stride, int black, float awbR, float awbB, Tone before) {
        final int STEP = 8, cw = w / 4, ch = h / 4;
        int nx = (cw - 2) / STEP, ny = (ch - 2) / STEP;
        if (nx < 8 || ny < 8) return before;
        short[] cell = new short[nx * ny * 16];
        int[] hist = new int[1024];
        short[] mx = new short[nx * ny];
        for (int j = 0; j < ny; j++) {
            int cy = 1 + j * STEP;
            for (int i = 0; i < nx; i++) {
                int cx = 1 + i * STEP, o = (j * nx + i) * 16, m = 0;
                for (int r = 0; r < 4; r++) {
                    int at = (cy * 4 + r) * stride + cx * 5;
                    for (int k = 0; k < 4; k++) {
                        int v = dot(raw, at, k);
                        cell[o + r * 4 + k] = (short) v;
                        if (v > m) m = v;
                    }
                }
                mx[j * nx + i] = (short) m;
                hist[m]++;
            }
        }
        int total = nx * ny, need = total - total / 100, acc = 0, p99 = 1023;
        for (int v = 0; v < 1024; v++) {
            acc += hist[v];
            if (acc >= need) {
                p99 = v;
                break;
            }
        }
        float thr = black + 0.6f * (p99 - black);
        double[] sum = new double[16];
        int n = 0;
        for (int c = 0; c < total; c++) {
            if (mx[c] < thr || mx[c] >= 1000) continue;
            n++;
            int o = c * 16;
            for (int k = 0; k < 16; k++) sum[k] += cell[o + k];
        }
        Tone t = new Tone();
        t.black = black;
        t.cfa = before != null ? before.cfa : 2;
        t.quad = before == null || before.quad;
        t.cells = n;
        if (n < 300 || p99 - black < 24) {
            if (before == null) return assumed(black, t.cfa, t.quad, awbR, awbB);
            t.gr = before.gr;
            t.gb = before.gb;
            t.white = before.white;
            t.grain = before.grain;
            t.measured = false;
            t.build();
            return t;
        }
        double[] m = new double[16];
        double all = 0;
        for (int k = 0; k < 16; k++) {
            m[k] = Math.max(1, sum[k] / n - black);
            all += m[k] / 16;
        }
        // quad or plain? within a 2 x 2 cell of the quad pattern the four dots read alike, and the cells differ;
        // in the plain pattern dots two apart read alike
        double inQ = 0, inP = 0;
        double[] cq = new double[4], cp = new double[4];
        for (int c = 0; c < 4; c++) {
            double lo = 1e9, hi = 0, lo2 = 1e9, hi2 = 0, s = 0, s2 = 0;
            for (int k = 0; k < 4; k++) {
                double a = m[((c >> 1) * 2 + (k >> 1)) * 4 + (c & 1) * 2 + (k & 1)];            // the quad cell c
                double b = m[((c >> 1) + (k >> 1) * 2) * 4 + (c & 1) + (k & 1) * 2];            // the dots of parity c
                lo = Math.min(lo, a);
                hi = Math.max(hi, a);
                s += a / 4;
                lo2 = Math.min(lo2, b);
                hi2 = Math.max(hi2, b);
                s2 += b / 4;
            }
            inQ += (hi - lo) / s / 4;
            inP += (hi2 - lo2) / s2 / 4;
            cq[c] = s;
            cp[c] = s2;
        }
        double acQ = (Math.max(Math.max(cq[0], cq[1]), Math.max(cq[2], cq[3])) - Math.min(Math.min(cq[0], cq[1]), Math.min(cq[2], cq[3]))) / all;
        double acP = (Math.max(Math.max(cp[0], cp[1]), Math.max(cp[2], cp[3])) - Math.min(Math.min(cp[0], cp[1]), Math.min(cp[2], cp[3]))) / all;
        if (inQ < 0.06 && acQ > 0.15 && inQ < inP) t.quad = true;
        else if (inP < 0.06 && acP > 0.15 && inP < inQ) t.quad = false;
        double[] lv = new double[3];
        int[] cnt = new int[3];
        for (int k = 0; k < 16; k++) {
            int c = t.colour(k >> 2, k & 3);
            lv[c] += m[k];
            cnt[c]++;
        }
        for (int c = 0; c < 3; c++) {
            lv[c] /= Math.max(1, cnt[c]);
            t.level[c] = (float) lv[c];
        }
        float gr = (float) (lv[G] / lv[R]), gb = (float) (lv[G] / lv[B]);
        if (awbR > 0) gr = Math.max(awbR * 0.85f, Math.min(awbR * 1.15f, gr));
        if (awbB > 0) gb = Math.max(awbB * 0.85f, Math.min(awbB * 1.15f, gb));
        t.gr = gr;
        t.gb = gb;
        // the brightest percent of the cells' brightest dots is green on white with a little grain on top
        t.white = Math.max(24, p99 - black);
        // GRAIN: on white paper four green dots side by side should read alike; how far apart they are is the sensor's
        // noise (the middle value over the bright cells, so print and edges do not count). The spread of four samples
        // is 2.06 times their noise.
        int[] gp = new int[4];
        int ng = 0;
        for (int k = 0; k < 16 && ng < 4; k++) if (t.colour(k >> 2, k & 3) == G) gp[ng++] = k;
        if (ng == 4) {
            int[] rh = new int[1024];
            int rn = 0;
            for (int c = 0; c < total; c++) {
                if (mx[c] < thr || mx[c] >= 1000) continue;
                int o = c * 16, lo = 1023, hi = 0;
                for (int k = 0; k < 4; k++) {
                    int v = cell[o + gp[k]];
                    if (v < lo) lo = v;
                    if (v > hi) hi = v;
                }
                rh[hi - lo]++;
                rn++;
            }
            int half = rn / 2, a2 = 0, med = 0;
            for (int v = 0; v < 1024; v++) {
                a2 += rh[v];
                if (a2 > half) {
                    med = v;
                    break;
                }
            }
            t.grain = (float) ((med + 0.5) / 2.06 / Math.max(1.0, lv[G]));
        }
        t.measured = true;
        t.build();
        return t;
    }

    /**
     * The picture with every 2 x 2 dots added up (w / 2 x h / 2, one byte a dot, rows of w / 2): what the measures, the
     * screen's numbers and Google's reader get in full-sensor mode. From the dots' top 8 bits (quick: every frame).
     */
    static void bin(ByteBuffer buf, int have, int w, int h, int stride, Tone t, byte[] o, byte[] a, byte[] c) {
        int rowBytes = w * 5 / 4, ow = w / 2, oh = h / 2;
        for (int y = 0; y < oh; y++) {
            int at = 2 * y * stride;
            if (at + stride + rowBytes > have) break;
            buf.position(at);
            buf.get(a, 0, rowBytes);
            buf.position(at + stride);
            buf.get(c, 0, rowBytes);
            byte[] t0 = t.bin[(y & 1) * 2], t1 = t.bin[(y & 1) * 2 + 1];
            int q = y * ow;
            for (int i = 0; i + 4 < rowBytes && q + 1 < o.length; i += 5, q += 2) {
                o[q] = t0[((a[i] & 255) + (a[i + 1] & 255) + (c[i] & 255) + (c[i + 1] & 255)) >> 2];
                o[q + 1] = t1[((a[i + 2] & 255) + (a[i + 3] & 255) + (c[i + 2] & 255) + (c[i + 3] & 255)) >> 2];
            }
        }
    }

    /**
     * A piece of the picture at its full size as grey: tw x th dots from (x0, y0) - x0, y0 and tw multiples of 4 - into
     * out from "off" on, one byte a dot. hold: the raw bytes (read through a copy of the buffer's position, so several
     * threads may cut pieces of one picture at once). smooth: 0 as it is; 1 every dot the mean of itself and its right,
     * lower and lower-right neighbours; 2 that mean taken twice (a 3 x 3 mean weighted to the middle) - for the grain
     * of the fastest shutters (a clean frame with grain added to 0.17 of white: 8 codes at 1, 15 at 2; at 0.12: 24 and
     * 12 - so 2 only where the grain is heavy).
     */
    static void tile(ByteBuffer hold, int w, int h, int stride, int x0, int y0, int tw, int th, Tone t, int smooth, byte[] out, int off) {
        ByteBuffer b = hold.duplicate();
        int groups = tw / 4, rowBytes = groups * 5;
        byte[] raw = new byte[rowBytes];
        short[] cur = new short[tw + 2], nxt = new short[tw + 2];
        if (smooth == 0) {
            for (int y = 0; y < th; y++) {
                int o = off + y * tw;
                row(b, stride, x0, y0 + y, groups, rowBytes, raw, t, cur);
                for (int x = 0; x < tw; x++) out[o + x] = GAM[cur[x]];
            }
            return;
        }
        row(b, stride, x0, y0, groups, rowBytes, raw, t, cur);
        if (smooth == 1) {
            for (int y = 0; y < th; y++) {
                int yy = y0 + y, o = off + y * tw;
                if (yy + 1 < h) row(b, stride, x0, yy + 1, groups, rowBytes, raw, t, nxt);
                else System.arraycopy(cur, 0, nxt, 0, tw + 2);
                for (int x = 0; x < tw; x++) out[o + x] = GAM[(cur[x] + cur[x + 1] + nxt[x] + nxt[x + 1] + 2) >> 2];
                short[] s = cur;
                cur = nxt;
                nxt = s;
            }
            return;
        }
        // twice: s0[x] = the sum of the 2 x 2 dots at (x, row), s1 the same one row down; a dot = the mean of 2 x 2 such sums
        short[] thr = new short[tw + 2];
        int[] s0 = new int[tw + 1], s1 = new int[tw + 1];
        if (y0 + 1 < h) row(b, stride, x0, y0 + 1, groups, rowBytes, raw, t, nxt);
        else System.arraycopy(cur, 0, nxt, 0, tw + 2);
        for (int x = 0; x <= tw; x++) s0[x] = cur[x] + cur[x + 1] + nxt[x] + nxt[x + 1];
        for (int y = 0; y < th; y++) {
            int yy = y0 + y, o = off + y * tw;
            if (yy + 2 < h) row(b, stride, x0, yy + 2, groups, rowBytes, raw, t, thr);
            else System.arraycopy(nxt, 0, thr, 0, tw + 2);
            for (int x = 0; x <= tw; x++) s1[x] = nxt[x] + nxt[x + 1] + thr[x] + thr[x + 1];
            for (int x = 0; x < tw; x++) out[o + x] = GAM[(s0[x] + s0[x + 1] + s1[x] + s1[x + 1] + 8) >> 4];
            short[] s = cur;
            cur = nxt;
            nxt = thr;
            thr = s;
            int[] q = s0;
            s0 = s1;
            s1 = q;
        }
    }

    /** one row of the picture as linear grey (0..4095); line[tw] repeats the last dot */
    private static void row(ByteBuffer b, int stride, int x0, int yy, int groups, int rowBytes, byte[] raw, Tone t, short[] line) {
        b.position(yy * stride + x0 / 4 * 5);
        b.get(raw, 0, rowBytes);
        int p = (yy & 3) * 4;
        short[] l0 = t.lin[p], l1 = t.lin[p + 1], l2 = t.lin[p + 2], l3 = t.lin[p + 3];
        for (int g = 0, i = 0, x = 0; g < groups; g++, i += 5, x += 4) {
            int low = raw[i + 4] & 255;
            line[x] = l0[((raw[i] & 255) << 2) | (low & 3)];
            line[x + 1] = l1[((raw[i + 1] & 255) << 2) | ((low >> 2) & 3)];
            line[x + 2] = l2[((raw[i + 2] & 255) << 2) | ((low >> 4) & 3)];
            line[x + 3] = l3[((raw[i + 3] & 255) << 2) | (low >> 6)];
        }
        line[groups * 4] = line[groups * 4 - 1];
        line[groups * 4 + 1] = line[groups * 4 - 1];
    }

    /** The pieces a w x h picture is read in: {x0, y0} of each, and their size - cols x rows pieces overlapping by "over" dots. */
    static int[][] grid(int w, int h, int cols, int rows, int over, int[] size) {
        int tw = cols == 1 ? w & ~3 : (int) Math.ceil((w + (cols - 1) * over) / (double) cols / 4) * 4;
        int th = rows == 1 ? h : (int) Math.ceil((h + (rows - 1) * over) / (double) rows / 4) * 4;
        tw = Math.min(tw, w & ~3);
        th = Math.min(th, h);
        size[0] = tw;
        size[1] = th;
        int[][] at = new int[cols * rows][2];
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                at[r * cols + c][0] = cols == 1 ? 0 : Math.min((w - tw) & ~3, (int) Math.round(c * (w - tw) / (double) (cols - 1) / 4) * 4);
                at[r * cols + c][1] = rows == 1 ? 0 : Math.min(h - th, (int) Math.round(r * (h - th) / (double) (rows - 1) / 4) * 4);
            }
        return at;
    }
}
