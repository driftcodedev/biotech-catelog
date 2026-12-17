package io.github.driftcodedev.slabscanner;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * WHERE THE CAMERA SHOULD FOCUS (a11, 2026-12-17; Brett asked "Are you sure?" after being told the scanner was near
 * its best - it had not been looked at closely enough).
 *
 * WHAT THE RECORDINGS SHOW. Held as at a show - upright, angled down at a table - the codes lie at different
 * distances: across one printed sheet 0.25-0.3 diopters (55 to 65 cm). The lens is f/1.68 with a 6.9 mm focal
 * length: a code 0.1 diopter from the focused distance is blurred over 2.4 dots of the full sensor, and a thin bar
 * is 1.7 dots wide. Every sheet in every picture of five moving tests was laid out by its own readings (a homography
 * from the sheet's grid - it says a far row's length within 0.4% when fitted on the near rows alone - so the place
 * and the distance of every code is known, read or not). And the phone's own focus (the middle of the frame) sits on
 * the NEAR rows: of the sheet's ten rows the near six are read strongly in 60-69% of the pictures they are in, the
 * far three in 3%, 13% and 18%. In round 6's first test 23 of the 25 codes never counted lay in those three rows; at
 * a true 3 ft the far HALF of every sheet reads 3-14%. The four 2.5 ft tests in a line: with the phone's focus at
 * the middle code in view 161 were counted, 0.03 D farther than it 175, 0.09 farther 189 (0.12 farther, an older
 * build and nearer codes: 184).
 * The share read strongly against (the code's diopters by its size - the diopters the lens reports), 2.5 ft, all
 * places in the picture together (bins of 0.05 named by their lower edge): -0.15 4-10%, -0.10 12-18%, -0.05 34-41%,
 * 0 54-58%, +0.05 and +0.10 64-67%, +0.15 54-59%, +0.20 42%, +0.25 33-36% (distance by the lens's stated focal length,
 * 5,630 dots; the frame's own report of it at this focus is 4% longer).
 * BUT THE PLACE IN THE PICTURE COUNTS AS MUCH (found while a11 was being built): at the same distance from the focus
 * and the same size a code of the two far rows is read 22% of the time where one of rows 4-6 is read 63% (0 to +0.05
 * D; 12% against 54% just on the far side); they are alike only from +0.10 D. By bands of x (the far end of the
 * table is the low end): at x 3500-4500 the reading is best around 0 to +0.05 D and still 34-41% at -0.15; at x
 * 2500-3000 it is 2-5% there and has only reached 31% at +0.05. The codes' blur measured in 16 kept raw windows (the
 * soft edges of each code's band of bars, 634 codes; the session's px11/esf.py) grows with the distance from the
 * sharpest row about 9-10 dots of sigma a diopter, alike on both sides, where the lens's opening explains 6; and the
 * sharpest row lies anywhere from 0 to +0.20 D from what the lens reports, picture to picture (the phone itself
 * states +-0.08 for its focus). So across a table that recedes, one distance of the lens holds about 3-4 rows of a
 * sheet crisp and 5-6 readable in this light (grain bears little blur: a clean frame at 1/30 s once read 43 of a
 * sheet's 50) - NOT the whole sheet, wherever it is put. A sharp plane tilted against the table by about 0.1 D per
 * 1000 dots would explain all three (the lens or the sensor a third of a degree askew - or the lens hanging in its
 * springs while the phone looks down); not known. Colour is not it: on white paper the three colours keep their
 * ratios within 2% and the four dots of a colour group within 1% everywhere in the windows.
 *
 * WHAT FOLLOWS. (1) The far rows need pictures of their own: the lens at several distances BY TURNS, picture by
 * picture - at the price of each row being sharp in only some pictures. (2) If that tilt is fixed in the phone,
 * holding the phone UPSIDE DOWN turns it to the table's advantage (the sharp plane would then lean WITH the table,
 * and a whole sheet be sharp at once); if it comes from the lens hanging, nothing changes. a11's second test finds
 * out. (3) Where the lens must stand for a given code depends on the place as well as the distance, so a rule by
 * distance alone (below) is only a first step; the test's sweep measures the whole relation.
 *
 * WHAT THIS CLASS DOES - three ways a11's test tries, ten seconds each or twenty:
 * THE SWEEP (sweep): the phone's own focus is the anchor (looked at again every few seconds); the lens is set by
 * hand at that distance and two farther ones, one picture each, in turn. Blind to the codes - it is there to
 * MEASURE: which codes (size, place) are read at which lens distance, and to see the lens keep step with the reader.
 * BY THE CODES' SIZE (depths, lens): a code's length in the picture is its distance (diopters = length x 1000 /
 * (focal length in dots x 18.4 mm)), so the readings themselves say how far the nearest and the farthest codes
 * being read are - and the lens is set BEYOND diopters past the far edge of the codes read. Each picture then reads
 * a little farther, the far edge moves out (WALK while it does) until there are no farther codes. Nothing read for a
 * few pictures: the phone's own focus again. One distance only: it will trade the near rows for the far ones - it
 * is here to see the lens follow the readings, which whatever is built next will need.
 * BY THE PHONE'S AUTOFOCUS, AIMED (region): the readings tell which way is far (a plane fitted through the lengths
 * against the places) and how far the readable codes reach along that direction; the phone's autofocus is pointed
 * at a region at the far edge of that reach (Cam.Want.afRegion) and keeps following the distance by itself. Whether
 * the Pixel obeys a region while it gives the full sensor's raw picture, and how fast, is not known.
 * A FIXED place inside the reach ("a third in from the far end") does not work: the readable band reaches farther
 * on the near side, so the far third of what IS read is where the focus already stands - tried on the recordings,
 * the aim did not move. Hence the far edge, walked out.
 * A REPLAY on the five recordings with chances by size and distance only (px11/exact.py) had the by-size rule count
 * 197-199 of 200 at 2.5 ft and 102 / 55 at 3 ft (the phone's own focus, replayed: 186-199 and 79 / 46; really
 * 158-189 and 68 / 50) - but that replay knows nothing of the place in the picture and is too kind to both.
 *
 * Plain Java: it runs on the build machine's tests as it is.
 */
final class FocusAim {
    /** where along the readings' reach the far aim and the near aim lie (0 = the far edge, 1 = the near edge): a little inside, to stay on codes */
    static final float FAR = 0.1f, NEAR = 0.9f;
    /**
     * the region: SIDE dots of the full sensor deep along the far direction (five rows of a sheet), ACROSS times that
     * wide across it - on a table everything at one depth of the picture is at one distance, and a wide region still
     * lies on the codes when the phone has moved along the case since the picture it was worked out from
     */
    static final int SIDE = 900, ACROSS = 3;
    /** a picture tells nothing with fewer strong readings than this */
    static final int MIN = 6;
    /** the edges are those of this many pictures' readings (about a second and a half) */
    static final int EDGES = 4;
    /**
     * the lens by the codes' size: its reported distance is set this many diopters PAST the far edge of the codes
     * read (the farthest codes then sit at the start of the best band); WALK while that edge is still moving out
     */
    static final float BEYOND = 0.04f, WALK = 0.085f;
    /**
     * THREE DISTANCES BY TURNS, one picture each (the sweep): the phone's own focus (looked at again every
     * LOOK_EVERY_MS: the anchor), and the lens set this much and twice this much FARTHER than it, diopters. A look
     * lasts until the phone's focus has reported itself settled for SETTLED_MS (LOOK_MIN_MS at least, LOOK_MAX_MS at most).
     */
    static final float[] SWEEP = {0.13f, 0.26f, 0f};
    static final long LOOK_MIN_MS = 300, LOOK_MAX_MS = 1200, LOOK_EVERY_MS = 5000, SETTLED_MS = 120;

    /** The sweep's distance for the picture of this number, from the anchor (what the phone's own focus last reported). */
    static float sweep(float anchor, int turn) {
        return Math.max(0.3f, anchor - SWEEP[Math.floorMod(turn, SWEEP.length)]);
    }
    /** the lens is not sent to a new distance for less than this (its own steps are 0.042 diopter) */
    static final float LENS_STEP = 0.02f;

    private final double[][] edges = new double[EDGES][];       // of the last pictures: {far edge, near edge, middle across} as places along / across the far direction
    private int edgeAt, pictures;
    String why = "";
    /** the far direction last found (0, 0: none yet, or the codes lie at one distance) */
    float ux, uy;
    /** the region is deep along x (else along y) */
    boolean alongX = true;

    void reset() {
        java.util.Arrays.fill(edges, null);
        edgeAt = 0;
        pictures = 0;
        why = "";
        ux = uy = 0;
        resetDepths();
    }

    /**
     * One picture's strong readings of slab numbers, each {x of its middle, y, its length} in dots of the full
     * sensor (a PSA code's length scaled to a CGC code's); w, h: the picture; in: where along the reach to aim (FAR,
     * NEAR, or anything between). Returns the region to focus on as {left, top, right, bottom} - null when the
     * picture tells too little (the region before stays).
     */
    int[] region(List<float[]> rd, int w, int h, float in) {
        int n = rd == null ? 0 : rd.size();
        if (n < MIN) return null;
        double mx = 0, my = 0, ml = 0;
        for (float[] r : rd) {
            mx += r[0];
            my += r[1];
            ml += r[2];
        }
        mx /= n;
        my /= n;
        ml /= n;
        // the plane through the lengths: length = ml + a (x - mx) + b (y - my)
        double sxx = 0, sxy = 0, syy = 0, sxl = 0, syl = 0;
        for (float[] r : rd) {
            double dx = r[0] - mx, dy = r[1] - my, dl = r[2] - ml;
            sxx += dx * dx;
            sxy += dx * dy;
            syy += dy * dy;
            sxl += dx * dl;
            syl += dy * dl;
        }
        double det = sxx * syy - sxy * sxy, a = 0, b = 0;
        if (det > 1e-6 * Math.max(1, sxx * syy)) {
            a = (sxl * syy - syl * sxy) / det;
            b = (syl * sxx - sxl * sxy) / det;
        } else if (sxx > syy && sxx > 1) a = sxl / sxx;         // the readings lie in a line
        else if (syy > 1) b = syl / syy;
        double g = Math.hypot(a, b);
        double fx = 0, fy = 0;
        boolean depth = false;
        double near = 0, far = 0, change = 0;
        if (g > 1e-9) {
            fx = -a / g;                                        // far = where the codes get shorter
            fy = -b / g;
            double[] t = new double[n];
            for (int i = 0; i < n; i++) t[i] = rd.get(i)[0] * fx + rd.get(i)[1] * fy;
            Arrays.sort(t);
            near = t[(int) Math.floor((n - 1) * 0.1)];
            far = t[(int) Math.ceil((n - 1) * 0.9)];
            change = g * (far - near) / ml;
            depth = far - near >= 250 && change >= 0.03;        // the lengths change by 3% or more along it: the codes do lie at different distances
        }
        pictures++;
        if (!depth) {
            // codes at one distance (a sheet seen from straight above), or too few rows to tell: their middle, a square
            ux = uy = 0;
            java.util.Arrays.fill(edges, null);
            why = String.format(Locale.US, "%d readings at one distance (lengths within %.0f%%): aimed at their middle", n, change * 100);
            int half = Math.min(SIDE, Math.min(w, h) / 2 - 1);
            int cx = Math.max(half, Math.min(w - half, (int) Math.round(mx))), cy = Math.max(half, Math.min(h - half, (int) Math.round(my)));
            return new int[]{cx - half, cy - half, cx + half, cy + half};
        }
        boolean turned = ux * fx + uy * fy < 0.9;               // the far direction is another than before (the phone was turned): the old edges mean nothing
        if (turned) java.util.Arrays.fill(edges, null);
        ux = (float) fx;
        uy = (float) fy;
        alongX = Math.abs(fx) >= Math.abs(fy);
        double across = -mx * fy + my * fx;                     // the readings' middle, across the far direction
        edges[edgeAt] = new double[]{far, near, across};
        edgeAt = (edgeAt + 1) % EDGES;
        double eFar = far, eNear = near;
        int k = 0;
        for (double[] e : edges) {
            if (e == null) continue;
            eFar = Math.max(eFar, e[0]);
            eNear = Math.min(eNear, e[1]);
            k++;
        }
        double at = eFar - in * (eFar - eNear);
        // back to the picture: a place = at along (fx, fy) and across along (-fy, fx)
        double tx = at * fx - across * fy, ty = at * fy + across * fx;
        why = String.format(Locale.US, "%d readings; far is toward (%.2f, %.2f), the codes %.0f%% shorter over the %d dots they reach in this picture, %d dots over the last %d; aimed %s", n, fx, fy, change * 100, Math.round(far - near), Math.round(eFar - eNear), k,
                in <= 0.25f ? "at the far edge" : in >= 0.75f ? "at the near edge" : Math.round(in * 100) + "% in from the far edge");
        int hx = (alongX ? SIDE : SIDE * ACROSS) / 2, hy = (alongX ? SIDE * ACROSS : SIDE) / 2;
        hx = Math.min(hx, w / 2 - 1);
        hy = Math.min(hy, h / 2 - 1);
        int cx = Math.max(hx, Math.min(w - hx, (int) Math.round(tx))), cy = Math.max(hy, Math.min(h - hy, (int) Math.round(ty)));
        return new int[]{cx - hx, cy - hy, cx + hx, cy + hy};
    }

    /** Is the region b as good as a (so the camera need not be told)? It may slide far across, but only a little in depth. */
    boolean same(int[] a, int[] b) {
        if (a == null || b == null) return false;
        int dx = Math.abs((a[0] + a[2]) - (b[0] + b[2])) / 2, dy = Math.abs((a[1] + a[3]) - (b[1] + b[3])) / 2;
        return (a[2] - a[0]) == (b[2] - b[0]) && (alongX ? dx < 100 && dy < 700 : dy < 100 && dx < 700);
    }

    // ---- by the codes' size ----
    private final float[][] depth = new float[EDGES][];         // of the last pictures: {far, near} in diopters; null: the picture told too little
    private int depthAt;
    private float lastFar = -1;
    /** the codes read in the last pictures lie from far to near, diopters (under 0: not known) */
    float far = -1, near = -1;
    /** the far edge moved out with the last picture */
    boolean walking;

    void resetDepths() {
        java.util.Arrays.fill(depth, null);
        depthAt = 0;
        lastFar = -1;
        far = near = -1;
        walking = false;
    }

    /**
     * One picture's strong readings of slab numbers: their lengths in dots (a PSA code's scaled to a CGC code's);
     * kd = diopters for a dot of length = 1000 / (the lens's focal length in dots x 18.4 mm). Returns whether the
     * edges are known (from this picture or the few before it).
     */
    boolean depths(List<Float> lens, float kd) {
        float[] e = null;
        int n = lens == null ? 0 : lens.size();
        if (n >= MIN && kd > 0) {
            float[] d = new float[n];
            for (int i = 0; i < n; i++) d[i] = lens.get(i) * kd;
            Arrays.sort(d);
            e = new float[]{d[(int) Math.floor((n - 1) * 0.1)], d[(int) Math.ceil((n - 1) * 0.9)]};
        }
        depth[depthAt] = e;
        depthAt = (depthAt + 1) % EDGES;
        float f = -1, nr = -1;
        for (float[] x : depth) {
            if (x == null) continue;
            f = f < 0 ? x[0] : Math.min(f, x[0]);
            nr = Math.max(nr, x[1]);
        }
        if (f < 0) {
            far = near = lastFar = -1;
            walking = false;
            return false;
        }
        walking = lastFar >= 0 && f < lastFar - 0.02f;
        lastFar = lastFar < 0 || f < lastFar ? f : 0.5f * (f + lastFar);
        far = f;
        near = nr;
        return true;
    }

    /** The distance to set the lens to (what it reports, diopters) - under 0: not known, the phone's own focus. */
    float lens() {
        if (far < 0) return -1;
        return Math.max(0.3f, Math.min(6f, far - (walking ? WALK : BEYOND)));
    }

    String depthWhy() {
        return far < 0 ? "too few codes read in the last pictures" : String.format(Locale.US, "the codes read lie %.2f to %.2f D (%.0f to %.0f mm)%s", far, near, 1000 / far, 1000 / near, walking ? ", the far edge still moving out" : "");
    }
}
