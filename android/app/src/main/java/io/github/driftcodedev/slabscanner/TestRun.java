package io.github.driftcodedev.slabscanner;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedWriter;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.zip.Deflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Everything one test leaves behind, and the file it is handed over as.
 *
 * slab-android-<version>-tNN-<date>-<time>.zip holds
 *   report.json   the test, the phone, what was set, the totals, every code (how often, when first, when counted, where
 *                 on the printed sheet), the events (every change of a setting, each step of a sweep, each fault);
 *   frames.json   one line for EVERY frame the camera gave (FIELDS says what each number is), and for every frame that
 *                 was read the codes found in it with their four corners;
 *   motion.json   the motion sensors, every reading with its time on the frames' clock;
 *   camera.json   what the phone says of all its cameras (the camera report), what was asked of the camera, and
 *                 everything the camera reported for the test's first and last frame, key by key;
 *   results.json  the same full report of the camera twice a second through the test (nothing it says is lost);
 *   view-NN-<ms>ms.jpg   a small picture (a quarter of the size each way) of what the camera saw, once a second;
 *   frame-NN-<ms>ms-<W>x<H>.y8d   a few frames exactly as the camera gave them: the grey plane, one byte a dot, W bytes
 *                 a row, H rows, no header, each byte stored as its difference from the byte to its left (the row's
 *                 first as it is; modulo 256: a running sum along each row gives the picture back) - to be read again
 *                 here with our own reader. The frame's line in frames.json names the file (keptAs).
 *
 *   full-<ms>ms-<W>x<H>-q<k>-at-<x>-<y>-<w>x<h>.y8m   full-sensor tests: the raw picture of the whole sensor, in four
 *                 quarters (q0 top left, q1 top right, q2 bottom left, q3 bottom right): the top 8 of each dot's 10 bits
 *                 in the sensor's colour pattern, each byte as its difference from the byte two to its left (the dot of
 *                 its own colour; the first two of a row as they are; modulo 256).
 *
 * Whole numbers in small units where it keeps the file small (microseconds, millimetres); a missing value is null.
 */
final class TestRun {

    /** One frame's line. Filled from three sides: the camera's report, the picture's measures, the reader. */
    static final class Rec {
        int n = -1;
        long ts;                    // the camera's time stamp, ns
        long arrivedNs = -1;        // when the picture reached the app (the same clock when the camera uses it)
        boolean copied, haveResult;
        // --- what the camera did
        long expNs = -1, frameNs = -1, skewNs = -1;
        int iso = -1, boost = -1, aeMode = -1, afMode = -1, lensState = -1, af = -1, ae = -1, awb = -1, flicker = -1, flash = -1, ois = -1;
        float focus = -1, focusNear = -1, focusFar = -1, focal = -1, aperture = -1, zoom = -1;
        String lens;                // the physical lens the frame came from
        String crop;
        int oisN = -1;
        float oisX, oisY;           // how far the stabilizer moved during the frame (its largest minus smallest shift), dots
        // --- the picture
        int sharp = -1, edge = -1, mean = -1, p1 = -1, p99 = -1, blown = -1, statMs = -1;
        float dx, dy, fit = -1;
        boolean moved;
        // --- the phone
        float tilt = -1, turn = -1, lux = -1;
        // --- the reading
        char kind;
        int readMs = -1, copyMs = -1, reader = -1, found = -1, certs = -1, newCounted;
        int[] codeIdx;              // which codes (index into the list of codes) and where
        int[][] corners;
        String keptAs;
        int step = -1;              // the plan's step (a shutter sweep) the frame was taken in
        float inches = -1;          // the distance by the codes' size
        Object[] vend;              // what the camera adds of its own (VENDOR, in that order), as it gave it
    }

    /**
     * Values the Pixel's camera reports with every frame beyond Android's standard list (found in round 1's files), by
     * the names the camera gives them: its laser range finder, its own estimate of the subject's distance, whether it
     * finds the subject too near, the sensor's temperature, the room lights' flicker, the lens stabilizer's angle at
     * seven moments of the frame, the sensor's binning, its motion statistics. A phone that lacks one reports nothing.
     */
    static final String[] VENDOR = {
            "com.google.pixel.experimental2024.afTofTargetDistancesMeter",
            "com.google.pixel.experimental2024.afEstimatedObjectDistanceDiopter",
            "com.google.internal.afObjectDistanceRangeDiopter",
            "com.google.pixel.experimental2018.af.bObjectTooClose",
            "com.google.internal.floatCISTemperature",
            "com.google.pixel.experimental2020.flickerFrequencyHighRes",
            "com.google.pixel.experimental2024.OisAngleTimestamps",
            "com.google.pixel.experimental2024.OisXAnglesDegree",
            "com.google.pixel.experimental2024.OisYAnglesDegree",
            "com.google.pixel.experimental2025.sensorBinningFactor",
            "com.google.pixel.experimental2017.stats.camera_motion_x",
            "com.google.pixel.experimental2017.stats.camera_motion_y",
            "com.google.pixel.experimental2017.stats.subject_motion",
            "android.lens.intrinsicCalibration"
    };
    static final int V_LASER = 0, V_OIS_T = 6;

    static final String[] FIELDS = {
            "ms: the camera's time for the frame, milliseconds since the test began",
            "arrivedMs: when the picture reached the app",
            "n: the frame's number since the camera started (a gap = frames the app never got)",
            "copied: 1 the app took the picture, 0 it had no buffer free (the readers were behind) and took only the camera's report",
            "exposureUs: shutter time, microseconds",
            "iso",
            "boost: digital gain after the sensor, percent (100 = none)",
            "frameUs: the time one frame took (33333 = 30 a second)",
            "focusDiopters: the lens's focus position, 1 / metres (0 = far away)",
            "focusNearDiopters, focusFarDiopters: the range the phone says is in focus",
            "",
            "lensState: 0 still, 1 moving",
            "afState: 0 inactive, 1 passive scan, 2 passive focused, 3 active scan, 4 focused locked, 5 not focused locked, 6 passive unfocused",
            "aeState: 0 inactive, 1 searching, 2 converged, 3 locked, 4 flash required, 5 precapture",
            "awbState",
            "aeMode: 0 off (the shutter is set by hand), 1 on",
            "afMode: 0 off (focus set by hand), 1 auto, 3 continuous video, 4 continuous picture",
            "focalMm",
            "aperture",
            "zoom: the zoom ratio the camera reports",
            "lens: the physical lens the frame came from",
            "flicker: the room lights' flicker the phone detects: 0 none, 1 50 Hz, 2 60 Hz",
            "skewUs: time between the frame's first and last row being read out (rolling shutter)",
            "flashState: 3 fired / lamp on",
            "oisMode: 1 the lens stabilizer is on",
            "oisSamples: readings of the stabilizer during the frame",
            "oisRangeX, oisRangeY: how far it moved during the frame, dots",
            "",
            "crop: the part of the sensor used",
            "sharp: variance of the Laplacian of a 512 x 512 patch (hundreds = sharp, tens = blurred)",
            "edge: mean change between neighbouring dots over the whole picture x 10",
            "mean, p1, p99: brightness 0-255, and the levels 1% / 99% of the dots lie under",
            "",
            "",
            "blown: dots at 250 or more, per thousand",
            "dx, dy: how far the picture moved since the frame before, dots (null: not measured)",
            "",
            "fit: how well that shift fits, 0 = perfectly .. 1 = no better than any other",
            "statMs: time the measures took",
            "tilt: degrees between the camera's line of sight and straight down (0 = flat over a table, 90 = looking level)",
            "turn: the gyroscope's size, rad/s x 1000",
            "lux: the light sensor",
            "read: how the frame was read - W whole, Q four quarters, N nine pieces; null = not read",
            "readMs: time the reading took (all pieces)",
            "copyMs: of that, cutting the pieces out",
            "reader: which reader thread",
            "found: codes of any kind the reader gave",
            "certs: of those, slab numbers",
            "newCounted: slab numbers that reached their count with this frame",
            "inches: the distance by the codes' size (PSA's code is 17.5 mm long, CGC's 18.4), an estimate",
            "keptAs: the lossless file of this frame",
            "step: the step of the test's sweep the frame was taken in",
            "laserMeters: the camera's laser range finder as it reports it (on the Pixel 11 Pro three numbers, the 2nd and 3rd distances in metres)",
            "subjectDiopters: the camera's own estimate of the subject's distance, 1 / metres",
            "subjectRangeDiopters: the camera's range for it",
            "tooClose: 1 = the camera finds the subject too near to focus",
            "sensorTempC: the camera sensor's temperature",
            "flickerHz: the room lights' flicker as the camera measures it",
            "oisUs: when the lens stabilizer's readings of this frame were taken, microseconds from the frame's time stamp",
            "oisXDeg, oisYDeg: the stabilizer's angle at each of those moments, degrees",
            "",
            "binning: the sensor's binning as the camera reports it",
            "cameraMotionX, cameraMotionY, subjectMotion: the camera's own motion statistics",
            "",
            "",
            "lensNow: the lens as the camera reports it for this frame - focal length in dots along x and y, where its axis meets the sensor (x, y), skew; in dots of the full sensor"
    };

    static final class Code {
        String text, kind;          // kind: psa / cgc / null (not a slab's number)
        int format, sheet = -1, index;
        int frames;
        long firstMs = -1, countedMs = -1;
        int minLen = Integer.MAX_VALUE, maxLen;
        int byW, byQ, byN;
        boolean counted;
        int[] lastXy;
        long lastSeenMs;
    }

    /** A code as OUR reader saw it (a6): how often, how surely, and whether it has counted. */
    static final class OCode {
        String text, format, kind;  // kind: psa / cgc / null (not a slab's number)
        int sheet = -1, index, frames;
        final int[] cls = new int[4];       // frames it was read in as A sure, B strong, C weak, D faint
        float points;
        boolean solid, counted;
        long firstMs = -1, countedMs = -1;
        int minLen = Integer.MAX_VALUE, maxLen;
        float bestFit = -1;
        int plain, smoothed;                // frames it was read in: as they are / smoothed
    }

    /** {A, B, C, D}: what a sighting of each class is worth; a number counts at 2 points with at least one that is not D (the web app's rule, page/app/app.js tally) */
    static final float[] POINTS = {2f, 1f, 0.5f, 0.5f};
    final Map<String, OCode> ourCodes = Collections.synchronizedMap(new LinkedHashMap<String, OCode>());
    final List<OCode> ourList = Collections.synchronizedList(new ArrayList<OCode>());
    /** Every picture our reader read during the test, with its pieces' answers. */
    final List<OurReader.RFrame> ourFrames = Collections.synchronizedList(new ArrayList<OurReader.RFrame>());
    /** For each picture of ourFrames: its step, and its readings as {index in ourList, class, piece} (guarded by ourCodes). */
    final Map<Integer, int[]> ourStep = new java.util.HashMap<>();
    final Map<Integer, java.util.Set<String>> ourStepCodes = new java.util.HashMap<>();
    String ourState = "not started", ourAgent = "";
    List<String> ourLog = new ArrayList<>();
    int ourThreads;
    boolean ourOn;                  // the test was read by our reader (full-sensor mode, the reader up)
    int smearSkipped;               // (a7: raw pictures not read for smear; the rule is off since a8)
    int lensSkipped;                // a focus test: camera frames passed over when the reader wanted a picture, because the lens was still moving (to where the app had sent it, or back to the phone's own focus)
    double ruleLight = -1;          // a shutter by rule (TestPlan.policy): the light it went by, ISO x seconds
    float ruleCodeLen;              //    ...and the codes' length, dots
    long ruleShutterNs;             //    ...and what it chose

    final TestPlan.Test test;
    final int number, of;
    final long t0;                  // the test's start on the frames' clock, ns
    final long realT0;              // the same moment on the phone's own clock (the motion sensors', the events')
    final long wallStart = System.currentTimeMillis();
    long t1;
    final List<Rec> frames = Collections.synchronizedList(new ArrayList<Rec>());
    final Map<String, Code> codes = Collections.synchronizedMap(new LinkedHashMap<String, Code>());
    final List<Code> codeList = Collections.synchronizedList(new ArrayList<Code>());
    final JSONArray events = new JSONArray();
    final List<File> kept = Collections.synchronizedList(new ArrayList<File>());
    /** A test with steps (a zoom ladder, a shutter sweep): the steps' names, and the slab numbers read in each (guarded by codes). */
    /** Everything the camera reported, key by key, twice a second: {ms, all, lens}. */
    final List<JSONObject> dumps = Collections.synchronizedList(new ArrayList<JSONObject>());
    /** The phone every two seconds: [ms, heat status, heat headroom, battery degrees, battery microamps, app memory MB, native memory MB]. */
    final JSONArray phoneLog = new JSONArray();
    /** A small picture of what the camera saw, once a second: {name, JPEG bytes}. */
    final List<Object[]> views = Collections.synchronizedList(new ArrayList<Object[]>());
    final List<String> stepNames = new ArrayList<>();
    final Map<Integer, java.util.Set<String>> stepCodes = new java.util.HashMap<>();
    Cam.Info info;
    String wantText = "", distanceMeasured = "", noteText = "", lensName = "";
    JSONObject firstResult, lastResult, firstPhys, lastPhys;
    int thermalStart = -1, thermalEnd = -1, batteryStart = -1, batteryEnd = -1;
    float batteryTempStart, batteryTempEnd;
    int dropped;                    // frames the app had no buffer for

    TestRun(TestPlan.Test test, int number, int of, long t0, long realT0) {
        this.test = test;
        this.number = number;
        this.of = of;
        this.t0 = t0;
        this.realT0 = realT0;
    }

    void event(long nowNs, String what, String detail) {
        JSONArray e = new JSONArray();
        e.put(Math.round((nowNs - realT0) / 1e5) / 10L);
        e.put(what);
        e.put(detail == null ? "" : detail);
        synchronized (events) {
            events.put(e);
        }
    }

    // --------------------------------------------------------------------------------------------------- the totals

    int counted() {
        int c = 0;
        synchronized (codes) {
            for (Code k : codes.values()) if (k.counted) c++;
        }
        return c;
    }

    /** {counted, on a sheet, not on any sheet, sighted but not counted, the sheet most of them are on} */
    int[] tally() {
        int counted = 0, on = 0, off = 0, sighted = 0;
        int[] per = new int[Certs.SHEETS.length + 1];
        synchronized (codes) {
            for (Code k : codes.values()) {
                if (k.kind == null) continue;
                if (!k.counted) {
                    sighted++;
                    continue;
                }
                counted++;
                if (k.sheet >= 0) {
                    on++;
                    per[k.sheet / 100]++;
                } else off++;
            }
        }
        int best = 0;
        for (int i = 1; i < per.length; i++) if (per[i] > per[best]) best = i;
        return new int[]{counted, on, off, sighted, best};
    }

    /** Our reader: {counted, on a sheet, on no sheet, sighted but not counted, the sheet most are on} */
    int[] ourTally() {
        int counted = 0, on = 0, off = 0, sighted = 0;
        int[] per = new int[Certs.SHEETS.length + 1];
        synchronized (ourCodes) {
            for (OCode k : ourCodes.values()) {
                if (k.kind == null) continue;
                if (!k.counted) {
                    sighted++;
                    continue;
                }
                counted++;
                if (k.sheet >= 0) {
                    on++;
                    per[k.sheet / 100]++;
                } else off++;
            }
        }
        int best = 0;
        for (int i = 1; i < per.length; i++) if (per[i] > per[best]) best = i;
        return new int[]{counted, on, off, sighted, best};
    }

    /**
     * Our reader, step by step: {pictures read the old way, the new way, right codes a picture x10 the old way, the
     * new way (-1: none), distinct right, distinct on no sheet, pictures for which the two ways are the same (their
     * grain under OurReader.FIND_GRAIN), right codes a picture x10 over all, distinct right in the sheets' top three
     * rows (the far ones as he stands), in the middle four, in the bottom three}
     */
    int[][] ourSteps() {
        int n = Math.max(1, stepNames.size());
        int[][] o = new int[n][11];
        long[][] sums = new long[n][3];
        List<OurReader.RFrame> fr;
        synchronized (ourFrames) {
            fr = new ArrayList<>(ourFrames);
        }
        synchronized (ourCodes) {
            for (OurReader.RFrame f : fr) {
                int[] st = ourStep.get(f.seq);
                int k = st == null || st[0] < 0 || st[0] >= n ? 0 : st[0];
                int right = st == null ? 0 : st[1];
                sums[k][2] += right;
                if (f.same) {
                    o[k][6]++;
                    continue;
                }
                int w = f.rule == 'A' ? 0 : 1;
                o[k][w]++;
                sums[k][w] += right;
            }
            for (int k = 0; k < n; k++) {
                for (int w = 0; w < 2; w++) o[k][2 + w] = o[k][w] > 0 ? (int) (sums[k][w] * 10 / o[k][w]) : -1;
                int all = o[k][0] + o[k][1] + o[k][6];
                o[k][7] = all > 0 ? (int) (sums[k][2] * 10 / all) : -1;
                java.util.Set<String> set = ourStepCodes.get(stepNames.isEmpty() ? -1 : k);
                if (set != null) for (String c : set) {
                    int sh = Certs.sheetOf(c);
                    if (sh >= 0) {
                        o[k][4]++;
                        int row = sh % 100 / 5;         // of the sheet's ten rows: 0 the top one - the far one, as the sheets lie in his tests
                        o[k][row <= 2 ? 8 : row <= 6 ? 9 : 10]++;
                    } else o[k][5]++;
                }
            }
        }
        return o;
    }

    List<String> ourLines() {
        List<String> out = new ArrayList<>();
        if (!ourOn) return out;
        int[] t = ourTally();
        double secs = Math.max(0.001, (t1 - t0) / 1e9);
        int n = ourFrames.size();
        out.add(String.format(Locale.US, "OUR READER on the full sensor: %d slab numbers counted - %d on the printed sheets%s, %d on no sheet%s; %d pictures read (%.1f a second).", t[0], t[1], t[4] > 0 ? " (most on sheet " + t[4] + ")" : "", t[2], t[3] > 0 ? "; " + t[3] + " more sighted" : "", n, n / secs));
        int[][] st = ourSteps();
        for (int k = 0; k < st.length; k++) {
            String name = stepNames.isEmpty() ? "in all" : stepNames.get(k);
            int all = st[k][0] + st[k][1] + st[k][6];
            StringBuilder sb = new StringBuilder("  ").append(name).append(": ").append(st[k][4]).append(" right numbers seen");
            if (test.focusSteps != null) sb.append(" (far rows ").append(st[k][8]).append(", middle ").append(st[k][9]).append(", near ").append(st[k][10]).append(")");
            if (st[k][5] > 0) sb.append(", ").append(st[k][5]).append(" on no sheet");
            if (all > 0) sb.append(String.format(Locale.US, "; %d pictures, %.1f right a picture", all, st[k][7] / 10.0));
            if (st[k][0] > 0 || st[k][1] > 0) {
                sb.append(" (grainy ones:");
                if (st[k][0] > 0) sb.append(String.format(Locale.US, " %.1f the old way", st[k][2] / 10.0));
                if (st[k][1] > 0) sb.append(String.format(Locale.US, " %.1f the new way", st[k][3] / 10.0));
                sb.append(')');
            }
            out.add(sb.toString());
        }
        return out;
    }

    String summary() {
        int[] t = tally();
        double secs = Math.max(0.001, (t1 - t0) / 1e9);
        int read = 0, copied = 0;
        synchronized (frames) {
            for (Rec r : frames) {
                if (r.readMs >= 0) read++;
                if (r.copied) copied++;
            }
        }
        StringBuilder sb = new StringBuilder();
        sb.append("Test ").append(number).append(": ");
        if (ourOn) {
            for (String line : ourLines()) sb.append(line).append('\n');
            sb.append(String.format(Locale.US, "%.1f s, %d frames from the camera (%.1f a second)", secs, frames.size(), frames.size() / secs));
            if (dropped > 0) sb.append(", ").append(dropped).append(" not taken (no buffer free)");
            return sb.append('.').toString();
        }
        if (info != null && info.full) sb.append("(our reader did not run: ").append(ourState).append(")\n");
        sb.append(t[0]).append(" slab numbers counted");
        if (t[1] > 0 || t[2] > 0) sb.append(" - ").append(t[1]).append(" on the printed sheets").append(t[4] > 0 ? " (sheet " + t[4] + ")" : "").append(", ").append(t[2]).append(" on no sheet");
        if (t[3] > 0) sb.append("; ").append(t[3]).append(" more sighted but not surely enough to count");
        sb.append(String.format(Locale.US, ".\n%.1f s, %d frames from the camera (%.1f a second), %d read (%.1f a second)", secs, frames.size(), frames.size() / secs, read, read / secs));
        if (dropped > 0) sb.append(", ").append(dropped).append(" not taken (no buffer free)");
        sb.append('.');
        for (String line : stepLines()) sb.append('\n').append(line);
        return sb.toString();
    }

    /** For a test with steps: what each step read - "2x: 31 slab numbers (27 on the sheets), lens 2, 14 frames read". */
    List<String> stepLines() {
        List<String> out = new ArrayList<>();
        if (stepNames.isEmpty()) return out;
        List<Rec> fr;
        synchronized (frames) {
            fr = new ArrayList<>(frames);
        }
        for (int k = 0; k < stepNames.size(); k++) {
            int n = 0, on = 0, read = 0;
            synchronized (codes) {
                java.util.Set<String> set = stepCodes.get(k);
                if (set != null) {
                    n = set.size();
                    for (String c : set) if (Certs.sheetOf(c) >= 0) on++;
                }
            }
            Map<String, Integer> lens = new LinkedHashMap<>();
            float zoom = test.zoomSteps != null ? test.zoomSteps[k] : -1;
            for (Rec r : fr) {
                boolean mine = zoom > 0 && r.zoom > 0 ? Math.abs(r.zoom - zoom) < 0.03f * zoom : r.step == k;
                if (!mine) continue;
                if (r.readMs >= 0) read++;
                if (r.lens != null) lens.put(r.lens, lens.containsKey(r.lens) ? lens.get(r.lens) + 1 : 1);
            }
            String best = null;
            for (Map.Entry<String, Integer> e : lens.entrySet()) if (best == null || e.getValue() > lens.get(best)) best = e.getKey();
            out.add(stepNames.get(k) + ": " + n + " slab numbers" + (n > 0 ? " (" + on + " on the sheets)" : "") + (best != null ? ", lens " + best + (lens.size() > 1 ? " mostly" : "") : "") + ", " + read + " frames read");
        }
        return out;
    }

    // ------------------------------------------------------------------------------------------------------ the file

    private static Object nn(long v) {
        return v < 0 ? JSONObject.NULL : (Object) v;
    }

    private static Object nf(float v, int decimals) {
        if (v < 0 || Float.isNaN(v) || Float.isInfinite(v)) return JSONObject.NULL;
        double p = Math.pow(10, decimals);
        return Math.round(v * p) / p;
    }

    private static Object sf(float v, int decimals) {
        if (Float.isNaN(v) || Float.isInfinite(v)) return JSONObject.NULL;
        double p = Math.pow(10, decimals);
        return Math.round(v * p) / p;
    }

    private JSONArray row(Rec r) throws JSONException {
        JSONArray a = new JSONArray();
        a.put(Math.round((r.ts - t0) / 1e4) / 100.0);
        a.put(r.arrivedNs < 0 ? JSONObject.NULL : (Object) (Math.round((r.arrivedNs - t0) / 1e4) / 100.0));
        a.put(nn(r.n));
        a.put(r.copied ? 1 : 0);
        a.put(r.expNs < 0 ? JSONObject.NULL : (Object) (r.expNs / 1000));
        a.put(nn(r.iso));
        a.put(nn(r.boost));
        a.put(r.frameNs < 0 ? JSONObject.NULL : (Object) (r.frameNs / 1000));
        a.put(nf(r.focus, 4));
        a.put(nf(r.focusNear, 4));
        a.put(nf(r.focusFar, 4));
        a.put(nn(r.lensState));
        a.put(nn(r.af));
        a.put(nn(r.ae));
        a.put(nn(r.awb));
        a.put(nn(r.aeMode));
        a.put(nn(r.afMode));
        a.put(nf(r.focal, 3));
        a.put(nf(r.aperture, 2));
        a.put(nf(r.zoom, 3));
        a.put(r.lens == null ? JSONObject.NULL : r.lens);
        a.put(nn(r.flicker));
        a.put(r.skewNs < 0 ? JSONObject.NULL : (Object) (r.skewNs / 1000));
        a.put(nn(r.flash));
        a.put(nn(r.ois));
        a.put(nn(r.oisN));
        a.put(r.oisN > 0 ? sf(r.oisX, 2) : JSONObject.NULL);
        a.put(r.oisN > 0 ? sf(r.oisY, 2) : JSONObject.NULL);
        a.put(r.crop == null ? JSONObject.NULL : r.crop);
        a.put(nn(r.sharp));
        a.put(nn(r.edge));
        a.put(nn(r.mean));
        a.put(nn(r.p1));
        a.put(nn(r.p99));
        a.put(nn(r.blown));
        a.put(r.moved ? sf(r.dx, 1) : JSONObject.NULL);
        a.put(r.moved ? sf(r.dy, 1) : JSONObject.NULL);
        a.put(r.moved ? sf(r.fit, 3) : JSONObject.NULL);
        a.put(nn(r.statMs));
        a.put(nf(r.tilt, 1));
        a.put(r.turn < 0 ? JSONObject.NULL : (Object) Math.round(r.turn * 1000));
        a.put(nf(r.lux, 1));
        a.put(r.kind == 0 ? JSONObject.NULL : String.valueOf(r.kind));
        a.put(nn(r.readMs));
        a.put(nn(r.copyMs));
        a.put(nn(r.reader));
        a.put(nn(r.found));
        a.put(nn(r.certs));
        a.put(r.newCounted);
        a.put(nf(r.inches, 1));
        a.put(r.keptAs == null ? JSONObject.NULL : r.keptAs);
        a.put(nn(r.step));
        for (int k = 0; k < VENDOR.length; k++) {
            Object v = r.vend == null ? null : r.vend[k];
            try {
                if (v == null) a.put(JSONObject.NULL);
                else if (k == V_OIS_T && v instanceof long[]) {
                    JSONArray t = new JSONArray();
                    for (long x : (long[]) v) t.put((x - r.ts) / 1000);
                    a.put(t);
                } else if (v.getClass().isArray() && java.lang.reflect.Array.getLength(v) == 1) a.put(CamInfo.val(java.lang.reflect.Array.get(v, 0)));
                else a.put(CamInfo.val(v));
            } catch (Throwable e) {
                a.put(JSONObject.NULL);
            }
        }
        return a;
    }

    private static List<String> fieldNames() {
        List<String> out = new ArrayList<>();
        for (String f : FIELDS) {
            if (f.isEmpty()) continue;
            String head = f.contains(":") ? f.substring(0, f.indexOf(':')) : f;
            for (String p : head.split(",")) out.add(p.trim());
        }
        return out;
    }

    JSONObject report(android.content.Context ctx, Motion motion) throws JSONException {
        JSONObject o = new JSONObject();
        o.put("report", "Slab Scanner for Android: one test");
        o.put("version", BuildConfig.SLAB_VERSION);
        o.put("build", BuildConfig.SLAB_BUILD);
        JSONObject t = new JSONObject();
        t.put("number", number);
        t.put("of", of);
        t.put("name", test.name);
        t.put("what", test.what);
        t.put("setForYou", wantText);
        o.put("test", t);
        JSONObject c = new JSONObject();
        c.put("distanceMeasuredInches", distanceMeasured);
        c.put("note", noteText);
        o.put("conditions", c);
        o.put("phone", CamInfo.phone(ctx));
        o.put("startedAt", new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSSZ", Locale.US).format(new java.util.Date(wallStart)));
        double secs = Math.max(0.001, (t1 - t0) / 1e9);
        o.put("seconds", Math.round(secs * 100) / 100.0);
        if (info != null) {
            JSONObject cam = new JSONObject();
            cam.put("camera", info.cameraId);
            cam.put("lens", info.lens == null ? "the phone chooses" : info.lens);
            cam.put("lensName", lensName);
            cam.put("boundToLens", info.bound);
            cam.put("screenBoundToLens", info.previewBound);
            cam.put("picture", info.w + "x" + info.h);
            if (info.full) {
                cam.put("fullSensor", info.fullW + "x" + info.fullH);
                cam.put("fullSensorNote", "the camera gives its raw 10-bit picture of the whole sensor; 'picture' is that with every 2 x 2 dots added up and made grey (what the measures and Google's reader saw); OUR reader reads the raw picture at its full size, in pieces (ours.json); a raw picture kept is in the full-*.y8m files");
                cam.put("screenShowsTheCamera", info.screen);
            }
            cam.put("preview", info.previewW + "x" + info.previewH);
            cam.put("sensorTurnedDegrees", info.sensorOrientation);
            cam.put("focalMm", CamInfo.num(info.focalMm));
            cam.put("sensorWidthMm", CamInfo.num(info.sensorWmm));
            cam.put("closestFocusDiopters", CamInfo.num(info.minFocusDiopters));
            cam.put("framesOnTheMotionSensorsClock", info.realtimeClock);
            if (!info.note.isEmpty()) cam.put("note", info.note);
            o.put("camera", cam);
        }

        // frames
        int read = 0, copied = 0;
        Map<Character, int[]> by = new LinkedHashMap<>();          // kind -> {frames, codes found, certs, ms}
        List<Integer> sharps = new ArrayList<>();
        long expMin = Long.MAX_VALUE, expMax = -1;
        int isoMin = Integer.MAX_VALUE, isoMax = -1;
        Map<String, Integer> lenses = new LinkedHashMap<>();
        List<Rec> fr;
        synchronized (frames) {
            fr = new ArrayList<>(frames);
        }
        for (Rec r : fr) {
            if (r.copied) copied++;
            if (r.sharp >= 0) sharps.add(r.sharp);
            if (r.expNs > 0) {
                expMin = Math.min(expMin, r.expNs);
                expMax = Math.max(expMax, r.expNs);
            }
            if (r.iso > 0) {
                isoMin = Math.min(isoMin, r.iso);
                isoMax = Math.max(isoMax, r.iso);
            }
            if (r.lens != null) lenses.put(r.lens, lenses.containsKey(r.lens) ? lenses.get(r.lens) + 1 : 1);
            if (r.readMs < 0) continue;
            read++;
            int[] k = by.get(r.kind);
            if (k == null) by.put(r.kind, k = new int[4]);
            k[0]++;
            k[1] += Math.max(0, r.found);
            k[2] += Math.max(0, r.certs);
            k[3] += r.readMs;
        }
        JSONObject f = new JSONObject();
        f.put("fromTheCamera", fr.size());
        f.put("perSecond", Math.round(fr.size() / secs * 10) / 10.0);
        f.put("taken", copied);
        f.put("notTaken", dropped);
        f.put("read", read);
        f.put("readPerSecond", Math.round(read / secs * 10) / 10.0);
        Collections.sort(sharps);
        if (!sharps.isEmpty()) f.put("sharpnessLowMedianHigh", new JSONArray().put(sharps.get(sharps.size() / 20)).put(sharps.get(sharps.size() / 2)).put(sharps.get(sharps.size() - 1 - sharps.size() / 20)));
        if (expMax > 0) f.put("shutterFastestSlowest", new JSONArray().put(CamInfo.shutter(expMin)).put(CamInfo.shutter(expMax)));
        if (isoMax > 0) f.put("isoLowestHighest", new JSONArray().put(isoMin).put(isoMax));
        JSONObject ln = new JSONObject();
        for (Map.Entry<String, Integer> e : lenses.entrySet()) ln.put(e.getKey(), e.getValue());
        f.put("framesByLens", ln);
        o.put("frames", f);
        JSONObject rk = new JSONObject();
        for (Map.Entry<Character, int[]> e : by.entrySet()) {
            int[] k = e.getValue();
            JSONObject x = new JSONObject();
            x.put("frames", k[0]);
            x.put("codesAFrame", Math.round(k[1] * 10.0 / k[0]) / 10.0);
            x.put("slabNumbersAFrame", Math.round(k[2] * 10.0 / k[0]) / 10.0);
            x.put("msAFrame", k[3] / k[0]);
            rk.put(String.valueOf(e.getKey()), x);
        }
        o.put("readingByWay", rk);
        if (!stepNames.isEmpty()) {
            o.put("steps", new JSONArray(stepNames));
            o.put("bySteps", new JSONArray(stepLines()));
            JSONObject sc = new JSONObject();
            synchronized (codes) {
                for (Map.Entry<Integer, java.util.Set<String>> e : stepCodes.entrySet()) {
                    List<String> l = new ArrayList<>(e.getValue());
                    Collections.sort(l);
                    sc.put(e.getKey() >= 0 && e.getKey() < stepNames.size() ? stepNames.get(e.getKey()) : String.valueOf(e.getKey()), new JSONArray(l));
                }
            }
            o.put("slabNumbersReadByStep", sc);
            o.put("stepsNote", "a reading belongs to the step whose zoom the frame itself reports; a number is listed for a step when it was read in at least one frame of it");
        }
        o.put("ways", "W = the whole frame in one piece, Q = four overlapping quarters, N = nine overlapping pieces; taken in turn");

        // codes
        int[] tl = tally();
        JSONObject cs = new JSONObject();
        cs.put("counted", tl[0]);
        cs.put("onThePrintedSheets", tl[1]);
        cs.put("onNoSheet", tl[2]);
        cs.put("sightedButNotCounted", tl[3]);
        cs.put("sheet", tl[4]);
        cs.put("rule", "a slab number counts when it was read in 2 frames (ITF: 3)");
        JSONArray list = new JSONArray();
        List<Long> times = new ArrayList<>();
        synchronized (codes) {
            for (Code k : codeList) {
                JSONArray a = new JSONArray();
                a.put(k.text);
                a.put(Certs.FORMAT[k.format]);
                a.put(k.kind == null ? JSONObject.NULL : k.kind);
                a.put(k.counted ? 1 : 0);
                a.put(k.sheet < 0 ? JSONObject.NULL : (Object) (k.sheet / 100));
                a.put(k.sheet < 0 ? JSONObject.NULL : (Object) (k.sheet % 100));
                a.put(k.frames);
                a.put(k.firstMs);
                a.put(k.countedMs < 0 ? JSONObject.NULL : (Object) k.countedMs);
                a.put(k.minLen == Integer.MAX_VALUE ? JSONObject.NULL : (Object) k.minLen);
                a.put(k.maxLen);
                a.put(k.byW);
                a.put(k.byQ);
                a.put(k.byN);
                list.put(a);
                if (k.counted && k.kind != null) times.add(k.countedMs);
            }
        }
        cs.put("listFields", "text, kind of code, psa / cgc (null = not a slab's number), counted, sheet, place on the sheet (0-49, row by row), frames read in, first read ms, counted ms, shortest and longest length in dots, frames by way W / Q / N");
        cs.put("list", list);
        Collections.sort(times);
        JSONObject tt = new JSONObject();
        for (int n : new int[]{1, 10, 25, 40, 45, 50}) if (times.size() >= n) tt.put(String.valueOf(n), Math.round(times.get(n - 1) / 100.0) / 10.0);
        cs.put("secondsToCodes", tt);
        o.put("codes", cs);

        // our own reader
        JSONObject ou = new JSONObject();
        ou.put("ran", ourOn);
        ou.put("state", ourState);
        ou.put("threads", ourThreads);
        ou.put("browser", ourAgent);
        ou.put("startLog", new JSONArray(ourLog));
        if (ourOn) {
            int[] ot = ourTally();
            ou.put("counted", ot[0]);
            ou.put("onThePrintedSheets", ot[1]);
            ou.put("onNoSheet", ot[2]);
            ou.put("sightedButNotCounted", ot[3]);
            ou.put("rule", "a number counts at 2 points: a sure reading (A) is 2, a strong one (B) 1, a weak (C) or faint (D) one a half, and at least one of them is not faint; one reading a picture");
            List<OurReader.RFrame> ofr;
            synchronized (ourFrames) {
                ofr = new ArrayList<>(ourFrames);
            }
            ou.put("pictures", ofr.size());
            if (ruleShutterNs > 0) {
                JSONObject ru = new JSONObject();
                ru.put("lightIsoSeconds", Math.round(ruleLight * 1000) / 1000.0);
                ru.put("codesDotsLong", Math.round(ruleCodeLen));
                ru.put("shutter", CamInfo.shutter(ruleShutterNs));
                ru.put("how", "TestPlan.policy: smear under " + TestPlan.SMEAR + " of a thin bar at " + (int) TestPlan.SPEED + " dots a second, as far as ISO " + (int) TestPlan.ISO_MOST + " allows; faster when the light gives it under ISO " + (int) TestPlan.ISO_FREE);
                ou.put("shutterByRule", ru);
            }
            ou.put("theTwoWays", "a picture with grain from " + OurReader.FIND_GRAIN + ": old way (A) = boxes looked for in the picture as cut, rows must agree to 50%; new way (B) = looked for in a more smoothed picture, rows to " + OurReader.FOLD_GRAINY + "%. A reading by the grey-line reader alone is strong only with fit " + OurReader.B_FIT + " or lead " + OurReader.B_LEAD + " (else faint).");
            ou.put("picturesPerSecond", Math.round(ofr.size() / secs * 100) / 100.0);
            List<Integer> pm = new ArrayList<>(), cut = new ArrayList<>(), fe = new ArrayList<>(), ex = new ArrayList<>(), whole = new ArrayList<>(), wait = new ArrayList<>();
            int errs = 0, unanswered = 0;
            for (OurReader.RFrame of2 : ofr) {
                if (of2.doneNs > 0 && of2.firstNs > 0) whole.add((int) ((of2.doneNs - of2.firstNs) / 1000000));
                if (of2.firstNs > 0 && of2.heldNs > 0) wait.add((int) ((of2.firstNs - of2.heldNs) / 1000000));
                for (OurReader.Piece p : of2.pieces) {
                    if (!p.answered) unanswered++;
                    if (p.err != null) errs++;
                    if (p.ms >= 0) pm.add(p.ms);
                    if (p.makeMs >= 0) cut.add(p.makeMs);
                    if (p.fetchMs >= 0) fe.add(p.fetchMs);
                    if (p.exp >= 0) ex.add(p.exp);
                }
            }
            JSONObject tm = new JSONObject();
            tm.put("aPieceReadMsLowMedianHigh", lmh(pm));
            tm.put("aPieceCutMs", lmh(cut));
            tm.put("aPieceHandedOverMs", lmh(fe));
            tm.put("aPieceToFourBytesADotMs", lmh(ex));
            tm.put("aPictureFirstPieceToLastAnswerMs", lmh(whole));
            tm.put("aPictureWaitedForAThreadMs", lmh(wait));
            tm.put("piecesWithAnError", errs);
            tm.put("piecesNeverAnswered", unanswered);
            ou.put("timing", tm);
            int[][] st = ourSteps();
            JSONArray sa = new JSONArray();
            for (int k = 0; k < st.length; k++) {
                JSONObject x = new JSONObject();
                x.put("step", stepNames.isEmpty() ? "all" : stepNames.get(k));
                x.put("pictures", st[k][0] + st[k][1] + st[k][6]);
                x.put("rightCodesAPicture", st[k][7] < 0 ? JSONObject.NULL : (Object) (st[k][7] / 10.0));
                x.put("grainyPicturesTheOldWay", st[k][0]);
                x.put("grainyPicturesTheNewWay", st[k][1]);
                x.put("rightCodesAPictureTheOldWay", st[k][2] < 0 ? JSONObject.NULL : (Object) (st[k][2] / 10.0));
                x.put("rightCodesAPictureTheNewWay", st[k][3] < 0 ? JSONObject.NULL : (Object) (st[k][3] / 10.0));
                x.put("rightNumbersSeen", st[k][4]);
                x.put("rightNumbersSeenFarRows", st[k][8]);
                x.put("rightNumbersSeenMiddleRows", st[k][9]);
                x.put("rightNumbersSeenNearRows", st[k][10]);
                x.put("numbersOnNoSheet", st[k][5]);
                sa.put(x);
            }
            ou.put("bySteps", sa);
            ou.put("byStepsNote", "rightNumbersSeen: read in at least one picture of the step; far / middle / near rows = the sheet's top three rows, its middle four, its bottom three (the top is the far end as the sheets lie in his tests)");
            ou.put("framesPassedOverWhileTheLensMoved", lensSkipped);
            JSONArray ol = new JSONArray();
            List<Long> otimes = new ArrayList<>();
            synchronized (ourCodes) {
                for (OCode k : ourList) {
                    JSONArray a = new JSONArray();
                    a.put(k.text);
                    a.put(k.format);
                    a.put(k.kind == null ? JSONObject.NULL : k.kind);
                    a.put(k.counted ? 1 : 0);
                    a.put(k.sheet < 0 ? JSONObject.NULL : (Object) (k.sheet / 100));
                    a.put(k.sheet < 0 ? JSONObject.NULL : (Object) (k.sheet % 100));
                    a.put(k.frames);
                    a.put(k.cls[0]);
                    a.put(k.cls[1]);
                    a.put(k.cls[2]);
                    a.put(k.cls[3]);
                    a.put(k.plain);
                    a.put(k.smoothed);
                    a.put(k.firstMs);
                    a.put(k.countedMs < 0 ? JSONObject.NULL : (Object) k.countedMs);
                    a.put(k.minLen == Integer.MAX_VALUE ? JSONObject.NULL : (Object) k.minLen);
                    a.put(k.maxLen);
                    a.put(k.bestFit < 0 ? JSONObject.NULL : (Object) (Math.round(k.bestFit * 100) / 100.0));
                    ol.put(a);
                    if (k.counted && k.kind != null) otimes.add(k.countedMs);
                }
            }
            ou.put("listFields", "text, kind of code, psa / cgc (null = not a slab's number), counted, sheet, place on the sheet (0-49), pictures read in, of those as A sure / B strong / C weak / D faint, pictures as they are / smoothed, first read ms, counted ms, shortest and longest length in dots of the full sensor, the grey-line reader's best fit");
            ou.put("list", ol);
            Collections.sort(otimes);
            JSONObject ott = new JSONObject();
            for (int n : new int[]{1, 10, 25, 40, 45, 50, 75, 100}) if (otimes.size() >= n) ott.put(String.valueOf(n), Math.round(otimes.get(n - 1) / 100.0) / 10.0);
            ou.put("secondsToCodes", ott);
            ou.put("file", "ours.json: every picture our reader read - its pieces, their timings, their readings, and every box the finder found in them");
        }
        o.put("ourReader", ou);

        JSONObject ph = new JSONObject();
        ph.put("thermalStart", thermalStart);
        ph.put("thermalEnd", thermalEnd);
        ph.put("thermalScale", "0 none, 1 light, 2 moderate, 3 severe, 4 critical");
        ph.put("batteryPercentStartEnd", new JSONArray().put(batteryStart).put(batteryEnd));
        ph.put("batteryDegreesStartEnd", new JSONArray().put(batteryTempStart).put(batteryTempEnd));
        if (motion != null) ph.put("motionSensors", motion.rates(t0, t1));
        o.put("duringTheTest", ph);
        synchronized (phoneLog) {
            o.put("phoneLog", new JSONArray(phoneLog.toString()));
        }
        o.put("phoneLogFields", "ms since the test began, heat status (0 none .. 4 critical), heat headroom (1.0 = the phone would slow down within 10 s), battery degrees C, battery current microamps (negative = draining), app memory MB, native memory MB");
        o.put("eventFields", "ms since the test began, what, detail");
        synchronized (events) {
            o.put("events", new JSONArray(events.toString()));
        }
        o.put("files", "frames.json: every frame; results.json: everything the camera reported, key by key, twice a second; view-*.jpg: a small picture of what the camera saw, once a second; motion.json: the motion sensors; camera.json: the phone's cameras and the camera's full report of the first and last frame; frame-*.y8d: frames as the camera gave them (grey, one byte a dot, row by row, each byte as its difference from the byte to its left, modulo 256); full-*.y8m: the full sensor's raw picture - in four quarters (q0..q3), or one window of it (win) - as top 8 bits of each dot, in the sensor's colour pattern (camera.json; the Pixel 11 Pro: 2 x 2 dots of one colour, rows 0-1 G G B B, rows 2-3 R R G G, black 16 of 255), each byte as its difference from the byte two to its left, modulo 256; ours.json: what our own reader made of every picture it read");
        return o;
    }

    private static JSONArray lmh(List<Integer> v) {
        JSONArray a = new JSONArray();
        if (v.isEmpty()) return a;
        Collections.sort(v);
        a.put(v.get(v.size() / 20)).put(v.get(v.size() / 2)).put(v.get(v.size() - 1 - v.size() / 20));
        return a;
    }

    /** ours.json: every picture our reader read. */
    private void writeOurs(BufferedWriter w) throws Exception {
        w.write("{\"what\":\"OUR READER (the website's finder + zxing + grey-line reader, in the app) on the full sensor's raw picture. One entry a picture read: it is cut in pieces that overlap, each read by a thread of its own. x and y are dots of the full sensor's picture.\",\n");
        w.write("\"pictureFields\":\"seq (the reader's count), n (the camera's frame number, as in frames.json), ms since the test began, iso, shutterUs, smooth (0 as it is; 1: every dot written as the mean of itself and three neighbours before reading; 2: that done twice), way (A the old way, B the new, = the same for this picture), find (1: boxes looked for in a more smoothed picture), fold (how well a box's rows must agree, %; 0 = 50), grain (the noise of one dot on white, as a share of white), white (green on white paper in the raw picture, of 959), step, tone (how the raw picture became grey), waitedMs (copied -> first piece asked for), wholeMs (first piece asked for -> last answer)\",\n");
        w.write("\"pieceFields\":\"k, x0, y0, w, h, thread, ms (the reading), expandMs (grey to four bytes a dot, with the more smoothed picture when one is made), smoothMs (0: none was made; else the same as expandMs), fetchMs (asked -> bytes in the page), waitMs (asked -> answer), cutMs (the app cutting it from the raw picture), sharp, err, reads, t (the reader's own account: its timings; st = boxes found / kept / lines / read; boxes = every box, see boxFields; img = the piece's brightness and grain)\",\n");
        w.write("\"readFields\":\"index in report.json ourReader.list, class (A sure, B strong, C weak, D faint; d = the reader said strong, taken as faint: fit and lead too small), by (g grey-line reader, z zxing on the lines, w zxing on the whole piece), fit x100, lead x100, lines, the four corners x0 y0 .. x3 y3\",\n");
        w.write("\"boxFields\":[\"x of its middle (in the piece: add x0)\",\"y of its middle (add y0)\",\"length, dots\",\"thickness, dots\",\"angle, degrees\",\"contrast x100\",\"kind: 1 on its side + 2 aslant + 4 found on the coarse level\",\"not cut: 0 = lines were cut from it, 1 over a limit (too many boxes, too big, out of time), 2 too few rows of bars, 3 its rows do not agree (print, or too little detail)\",\"rows of bars\",\"how well its rows agree x100\",\"blown out % of its rows\",\"brightness of its rows\",\"grey-line reader: fit x100 (null: no start and stop found)\",\"its lead over the next best reading x100\",\"blur it read at, modules x100\",\"symbols\",\"dots a module x100\",\"its text (any reading whose check symbol agrees - right or wrong)\",\"zxing on its lines: C Code 128, I ITF\",\"lines it read it on\",\"its text\",\"class given: A sure, B strong, C weak, D faint, empty: none\"],\n");
        w.write("\"pictures\":[");
        List<OurReader.RFrame> fr;
        synchronized (ourFrames) {
            fr = new ArrayList<>(ourFrames);
        }
        Collections.sort(fr, (a, b) -> Integer.compare(a.seq, b.seq));
        boolean first = true;
        for (OurReader.RFrame f : fr) {
            int[] st;
            synchronized (ourCodes) {
                st = ourStep.get(f.seq);
            }
            JSONObject o = new JSONObject();
            o.put("seq", f.seq);
            o.put("n", f.n);
            o.put("ms", (f.ts - t0) / 1000000);
            o.put("iso", f.iso);
            o.put("shutterUs", f.expNs / 1000);
            o.put("smooth", f.level);
            o.put("way", f.same ? "=" : String.valueOf(f.rule));
            o.put("find", f.find);
            o.put("fold", f.fold);
            o.put("grain", f.grain < 0 ? JSONObject.NULL : (Object) (Math.round(f.grain * 1000) / 1000.0));
            o.put("white", f.white < 0 ? JSONObject.NULL : (Object) Math.round(f.white));
            o.put("step", st == null ? -1 : st[0]);
            o.put("tone", f.tone);
            o.put("waitedMs", f.firstNs > 0 && f.heldNs > 0 ? (f.firstNs - f.heldNs) / 1000000 : -1);
            o.put("wholeMs", f.doneNs > 0 && f.firstNs > 0 ? (f.doneNs - f.firstNs) / 1000000 : -1);
            String head = o.toString();
            w.write(first ? "\n" : ",\n");
            first = false;
            w.write(head, 0, head.length() - 1);
            w.write(",\"pieces\":[");
            int at = 2;
            for (int k = 0; k < f.pieces.length; k++) {
                OurReader.Piece p = f.pieces[k];
                JSONObject q = new JSONObject();
                q.put("k", p.k);
                q.put("x0", p.x0);
                q.put("y0", p.y0);
                q.put("w", p.w);
                q.put("h", p.h);
                q.put("thread", p.worker);
                q.put("ms", p.ms);
                q.put("expandMs", p.exp);
                q.put("smoothMs", p.sm);
                q.put("fetchMs", p.fetchMs);
                q.put("waitMs", p.waitMs);
                q.put("cutMs", p.makeMs);
                q.put("sharp", p.sharp);
                q.put("err", p.err == null ? JSONObject.NULL : p.err);
                JSONArray rs = new JSONArray();
                for (int i = 0; i < p.reads.size(); i++) {
                    OurReader.Read x = p.reads.get(i);
                    JSONArray a = new JSONArray();
                    int idx = -1;
                    synchronized (ourCodes) {
                        OCode c = ourCodes.get(x.format + "|" + x.text);
                        if (c != null) idx = c.index;
                    }
                    a.put(idx);
                    a.put(x.demoted ? "d" : String.valueOf(x.cls));
                    a.put(x.by);
                    a.put(x.fit < 0 ? JSONObject.NULL : (Object) Math.round(x.fit * 100));
                    a.put(x.gap < 0 ? JSONObject.NULL : (Object) Math.round(x.gap * 100));
                    a.put(x.lines);
                    for (int v : x.xy) a.put(v);
                    rs.put(a);
                }
                q.put("reads", rs);
                String qs = q.toString();
                w.write(k == 0 ? "\n " : ",\n ");
                if (p.t != null) {
                    w.write(qs, 0, qs.length() - 1);
                    w.write(",\"t\":");
                    w.write(p.t);
                    w.write("}");
                } else w.write(qs);
            }
            w.write("]}");
        }
        w.write("\n]}\n");
    }

    /**
     * One part of the test's file. Part 0 holds the four JSON files and then as many of the kept frames as fit under
     * "budget" bytes; a later part (…-more1.zip) holds the next frames. A part stays small enough to be attached in a
     * chat. Returns how many frames this part took.
     */
    int write(android.content.Context ctx, Share.Counting os, Motion motion, JSONObject cameraReport, int part, int fromFrame, long budget, Share.Progress progress) throws Exception {
        ZipOutputStream zip = new ZipOutputStream(os);
        zip.setLevel(Deflater.DEFAULT_COMPRESSION);
        List<File> ks;
        synchronized (kept) {
            ks = new ArrayList<>(kept);
        }
        if (part == 0) {
            zip.putNextEntry(new ZipEntry("report.json"));
            JSONObject rep = report(ctx, motion);
            JSONArray names = new JSONArray();
            for (File k : ks) names.put(k.getName());
            rep.put("keptFrames", names);
            rep.put("keptFramesNote", "the frames that did not fit in this file are in the files named ...-more1.zip, -more2.zip beside it");
            zip.write(rep.toString(1).getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();

            zip.putNextEntry(new ZipEntry("frames.json"));
            BufferedWriter w = new BufferedWriter(new OutputStreamWriter(zip, StandardCharsets.UTF_8), 1 << 16);
            w.write("{\"what\":\"One row for every frame the camera gave during the test; reads: the codes found in each frame that was read.\",\n\"fields\":");
            w.write(new JSONArray(fieldNames()).toString());
            w.write(",\n\"fieldNotes\":");
            JSONArray notes = new JSONArray();
            for (String s : FIELDS) if (!s.isEmpty()) notes.put(s);
            w.write(notes.toString());
            w.write(",\n\"rows\":[");
            List<Rec> fr;
            synchronized (frames) {
                fr = new ArrayList<>(frames);
            }
            for (int i = 0; i < fr.size(); i++) {
                w.write(i == 0 ? "\n" : ",\n");
                w.write(row(fr.get(i)).toString());
            }
            w.write("\n],\n\"readFields\":\"row (index into rows), then for each code: its index in report.json codes.list, x0, y0, x1, y1, x2, y2, x3, y3 (the corners, dots of the full picture)\",\n\"reads\":[");
            boolean first = true;
            for (int i = 0; i < fr.size(); i++) {
                Rec r = fr.get(i);
                if (r.codeIdx == null || r.codeIdx.length == 0) continue;
                JSONArray a = new JSONArray();
                a.put(i);
                for (int k = 0; k < r.codeIdx.length; k++) {
                    JSONArray c = new JSONArray();
                    c.put(r.codeIdx[k]);
                    for (int v : r.corners[k]) c.put(v);
                    a.put(c);
                }
                w.write(first ? "\n" : ",\n");
                first = false;
                w.write(a.toString());
            }
            w.write("\n]}\n");
            w.flush();
            zip.closeEntry();

            zip.putNextEntry(new ZipEntry("motion.json"));
            w = new BufferedWriter(new OutputStreamWriter(zip, StandardCharsets.UTF_8), 1 << 16);
            if (motion != null) motion.write(w, realT0);
            else w.write("{}");
            w.flush();
            zip.closeEntry();

            zip.putNextEntry(new ZipEntry("camera.json"));
            JSONObject cam = new JSONObject();
            cam.put("asked", wantText);
            cam.put("firstFrame", firstResult == null ? JSONObject.NULL : firstResult);
            cam.put("lastFrame", lastResult == null ? JSONObject.NULL : lastResult);
            cam.put("firstFrameBoundLens", firstPhys == null ? JSONObject.NULL : firstPhys);
            cam.put("lastFrameBoundLens", lastPhys == null ? JSONObject.NULL : lastPhys);
            cam.put("phone", cameraReport == null ? JSONObject.NULL : cameraReport);
            zip.write(cam.toString(1).getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();

            zip.putNextEntry(new ZipEntry("results.json"));
            w = new BufferedWriter(new OutputStreamWriter(zip, StandardCharsets.UTF_8), 1 << 16);
            w.write("{\"what\":\"Everything the camera reported for a frame, key by key (Android's names; com.google.* are the Pixel's own), twice a second. ms = the frame's time since the test began; all = the camera's report; lens = the bound lens's own report when there is one.\",\n\"dumps\":[");
            List<JSONObject> ds;
            synchronized (dumps) {
                ds = new ArrayList<>(dumps);
            }
            for (int i = 0; i < ds.size(); i++) {
                w.write(i == 0 ? "\n" : ",\n");
                w.write(ds.get(i).toString());
            }
            w.write("\n]}\n");
            w.flush();
            zip.closeEntry();

            if (ourOn) {
                zip.putNextEntry(new ZipEntry("ours.json"));
                w = new BufferedWriter(new OutputStreamWriter(zip, StandardCharsets.UTF_8), 1 << 16);
                writeOurs(w);
                w.flush();
                zip.closeEntry();
            }

            zip.setLevel(Deflater.NO_COMPRESSION);
            List<Object[]> vs;
            synchronized (views) {
                vs = new ArrayList<>(views);
            }
            for (Object[] v : vs) {
                zip.putNextEntry(new ZipEntry((String) v[0]));
                zip.write((byte[]) v[1]);
                zip.closeEntry();
            }
            zip.flush();
        }

        zip.setLevel(Deflater.BEST_SPEED);
        byte[] buf = new byte[1 << 16];
        int took = 0;
        for (int at = fromFrame; at < ks.size(); at++) {
            File k = ks.get(at);
            // a frame packs to somewhat over half its size at worst: stop before the part outgrows its budget
            if ((took > 0 || part == 0) && os.count + k.length() * 68 / 100 > budget) break;
            if (progress != null) progress.at("Packing frame " + (at + 1) + " of " + ks.size());
            took++;
            if (!k.exists()) continue;
            zip.putNextEntry(new ZipEntry(k.getName()));
            try (InputStream in = new FileInputStream(k)) {
                int n;
                while ((n = in.read(buf)) > 0) zip.write(buf, 0, n);
            }
            zip.closeEntry();
            zip.flush();
        }
        zip.finish();
        zip.flush();
        return took;
    }

    void deleteKept() {
        synchronized (kept) {
            for (File k : kept) {
                try {
                    //noinspection ResultOfMethodCallIgnored
                    k.delete();
                } catch (Throwable ignored) {
                }
            }
        }
    }

    static void writeAll(File f, byte[] b, int off, int len) throws IOException {
        try (OutputStream o = new java.io.FileOutputStream(f)) {
            o.write(b, off, len);
        }
    }
}
