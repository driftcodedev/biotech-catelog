package io.github.driftcodedev.slabscanner;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * WHEN A NUMBER COUNTS, for the scanner (the tests' own tally is TestActivity's; this is the same rule and one more).
 *
 * POINTS, as in the tests: of each picture a number's best reading gives 2 points when sure (class A: both readers), 1
 * when strong (B), half when weak or faint (C, D); a number counts at 2 points with at least one reading that is not
 * faint. In four rounds on the printed sheets (800 pictures, about 25,000 readings) no wrong number reached 2 points -
 * but two wrong numbers come again and again (the sheet's 6250671575 read as 62501915, 143338902 as 158018902: their
 * check symbols happen to agree), one of them got to 1.5 points in one 30-second test, and a scan at a show runs for
 * minutes.
 *
 * ONE PLACE HOLDS ONE CODE (the iPhone app's rule, made to work while the phone moves). A place cannot be told by where
 * a code lies in the picture - the picture moves - but by its NEIGHBOURS: every reading notes where it lies from each
 * other reading of the same picture (the step from the neighbour's middle to its own, in lengths of the neighbour's
 * code, in the picture's own directions - the phone is held the same way up during a scan). Two different numbers found
 * at the same step from the same neighbour, from at least two neighbours, are RIVALS for one place - unless they were
 * ever read in one picture at two different places, which shows they are two codes. Of rivals only the one with the
 * most points counts; a counted number whose rival passes twice its points is taken back (the page drops the slab).
 * A code read wrongly a few times beside the hundred times it is read rightly can then never count; a code that is
 * never read rightly is only held back by the points.
 */
final class Counter {
    /** two numbers are at the same place when their steps from a neighbour differ by less than this (lengths of the neighbour's code) */
    static final float SAME = 0.40f;
    /** ...and are two codes when read in one picture this far apart (lengths of the longer code) */
    static final float APART = 0.80f;
    /** a neighbour is a reading within this many of its own lengths */
    static final float REACH = 4.0f;
    static final float[] POINTS = {2f, 1f, 0.5f, 0.5f};

    static final class Code {
        String text, format;
        String[] cert;              // {"psa" | "cgc", number} - null: not a slab's number
        float points;
        boolean solid, counted, taken;
        int pictures, index;
        long firstMs, countedMs = -1;
        float len;                  // its length when last read, dots
        float cx, cy;               // where it was last read, dots of the full picture
        int[] xy = new int[8];
        final Map<Code, float[]> around = new HashMap<>();      // every code ever read near it: {mean step x, mean step y, times}
        final List<Code> rivals = new ArrayList<>(), notRivals = new ArrayList<>();
        char best = 'D';
    }

    /** One reading of a picture, as the reader gave it (the best class of each number in the picture). */
    static final class Seen {
        String text, format;
        char cls;
        int[] xy;
        Code code;
        float cx, cy, len;
    }

    static final class Result {
        final List<Code> counted = new ArrayList<>(), takenBack = new ArrayList<>();
    }

    final Map<String, Code> codes = new LinkedHashMap<>();
    int counted, heldByRival;

    private static int rank(char c) {
        return c == 'A' ? 0 : c == 'B' ? 1 : c == 'C' ? 2 : 3;
    }

    /**
     * One picture: every reading in it (several of one number are taken as its best one), ms = when it was taken.
     * Returns the numbers that count from now on, and those taken back.
     */
    Result add(List<Seen> seen, long ms) {
        Result out = new Result();
        // the best reading of each number
        Map<String, Seen> best = new LinkedHashMap<>();
        for (Seen s : seen) {
            if (s.text == null || s.xy == null) continue;
            String key = s.format + "|" + s.text;
            Seen have = best.get(key);
            if (have == null || rank(s.cls) < rank(have.cls)) best.put(key, s);
        }
        List<Seen> here = new ArrayList<>(best.values());
        for (Seen s : here) {
            int fmt = "Code128".equals(s.format) ? Certs.F_CODE128 : "ITF".equals(s.format) ? Certs.F_ITF : "QRCode".equals(s.format) ? Certs.F_QR : "DataMatrix".equals(s.format) ? Certs.F_DM : Certs.F_OTHER;
            String key = s.format + "|" + s.text;
            Code c = codes.get(key);
            if (c == null) {
                c = new Code();
                c.text = s.text;
                c.format = s.format;
                c.cert = Certs.certOf(s.text, fmt);
                c.index = codes.size();
                c.firstMs = ms;
                codes.put(key, c);
            }
            s.code = c;
            s.cx = (s.xy[0] + s.xy[2] + s.xy[4] + s.xy[6]) / 4f;
            s.cy = (s.xy[1] + s.xy[3] + s.xy[5] + s.xy[7]) / 4f;
            s.len = (float) Math.max(Math.hypot(s.xy[2] - s.xy[0], s.xy[3] - s.xy[1]), Math.hypot(s.xy[4] - s.xy[2], s.xy[5] - s.xy[3]));
            c.pictures++;
            c.points += POINTS[rank(s.cls)];
            if (s.cls != 'D') c.solid = true;
            if (rank(s.cls) < rank(c.best)) c.best = s.cls;
            c.len = s.len;
            c.cx = s.cx;
            c.cy = s.cy;
            System.arraycopy(s.xy, 0, c.xy, 0, 8);
        }
        // places: only slab numbers take part (a part of an ITF code read at a piece's edge is no rival and no neighbour)
        List<Seen> slabs = new ArrayList<>();
        for (Seen s : here) if (s.code.cert != null && s.len > 20) slabs.add(s);
        int n = slabs.size();
        for (int i = 0; i < n; i++) {
            Seen x = slabs.get(i);
            Map<Code, int[]> votes = null;         // rival candidate -> {neighbours that put it at x's place}
            for (int j = 0; j < n; j++) {
                if (j == i) continue;
                Seen nb = slabs.get(j);
                float dx = (x.cx - nb.cx) / nb.len, dy = (x.cy - nb.cy) / nb.len;
                float far = Math.max(x.len, nb.len);
                double apart = Math.hypot(x.cx - nb.cx, x.cy - nb.cy) / far;
                if (apart >= APART) {              // two codes, for good
                    if (!x.code.notRivals.contains(nb.code)) {
                        x.code.notRivals.add(nb.code);
                        nb.code.notRivals.add(x.code);
                        x.code.rivals.remove(nb.code);
                        nb.code.rivals.remove(x.code);
                    }
                } else if (apart < SAME && !x.code.notRivals.contains(nb.code) && !x.code.rivals.contains(nb.code)) {
                    x.code.rivals.add(nb.code);    // one box read two ways in one picture (two pieces overlap it)
                    nb.code.rivals.add(x.code);
                }
                if (dx * dx + dy * dy > REACH * REACH) continue;
                // who else has been read at this step from the neighbour?
                for (Map.Entry<Code, float[]> e : nb.code.around.entrySet()) {
                    Code y = e.getKey();
                    if (y == x.code) continue;
                    float[] o = e.getValue();
                    if (Math.hypot(o[0] - dx, o[1] - dy) < SAME) {
                        if (votes == null) votes = new HashMap<>();
                        int[] v = votes.get(y);
                        if (v == null) votes.put(y, v = new int[1]);
                        v[0]++;
                    }
                }
            }
            if (votes != null) for (Map.Entry<Code, int[]> e : votes.entrySet()) {
                Code y = e.getKey();
                if (e.getValue()[0] >= 2 && !x.code.notRivals.contains(y) && !x.code.rivals.contains(y)) {
                    x.code.rivals.add(y);
                    y.rivals.add(x.code);
                }
            }
        }
        // ...and note this picture's steps (after the votes: a number is no witness against itself)
        for (int j = 0; j < n; j++) {
            Seen nb = slabs.get(j);
            for (int i = 0; i < n; i++) {
                if (i == j) continue;
                Seen x = slabs.get(i);
                float dx = (x.cx - nb.cx) / nb.len, dy = (x.cy - nb.cy) / nb.len;
                if (dx * dx + dy * dy > REACH * REACH) continue;
                float[] o = nb.code.around.get(x.code);
                if (o == null) nb.code.around.put(x.code, new float[]{dx, dy, 1});
                else {
                    float k = Math.min(o[2], 7);   // a running mean that follows a slow change of view
                    o[0] = (o[0] * k + dx) / (k + 1);
                    o[1] = (o[1] * k + dy) / (k + 1);
                    o[2]++;
                }
            }
        }
        // who counts now
        for (Seen s : here) {
            Code c = s.code;
            if (c.cert == null) continue;
            consider(c, ms, out);
            for (int k = 0; k < c.rivals.size(); k++) consider(c.rivals.get(k), ms, out);
        }
        return out;
    }

    private void consider(Code c, long ms, Result out) {
        float top = 0;
        for (Code r : c.rivals) if (r.points > top) top = r.points;
        if (!c.counted) {
            if (c.cert != null && c.solid && c.points >= 2f && top < c.points) {
                c.counted = true;
                c.taken = false;
                c.countedMs = ms;
                counted++;
                out.takenBack.remove(c);
                if (!out.counted.contains(c)) out.counted.add(c);
            }
        } else if (top > 2 * c.points) {
            c.counted = false;
            c.taken = true;
            counted--;
            if (out.counted.remove(c)) return;      // counted and taken back in one picture: never said
            if (!out.takenBack.contains(c)) out.takenBack.add(c);
        }
    }
}
