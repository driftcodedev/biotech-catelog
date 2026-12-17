package io.github.driftcodedev.slabscanner;

/**
 * THE SCANNER'S SHUTTER WHILE IT RUNS - one piece of logic for the scanner (ScanActivity) and for the tests that run
 * "as the scanner" (TestActivity, Test.pilot), so that what a test measures is what the scanner does.
 *
 * Asked a few times a second with the light (ISO x seconds the phone's own exposure took for the scene; Cam.lightNow)
 * and the length of the codes being read:
 *   - the shutter by rule (TestPlan.policy); in LOW LIGHT - too little for a moving scan at any shutter - the clean
 *     shutter for a phone held still (TestPlan.still) and the hint to hold still. Low light is left only when the light
 *     is clearly enough again (TestPlan.LOW_OUT), so a light at the edge does not flip the shutter to and fro.
 *   - a change of one step is taken only after a few seconds (the codes' size wobbles as the phone moves), a bigger
 *     one at once;
 *   - nothing read for a while: the light may have changed - have it measured again (the phone's own exposure for half
 *     a second), not more often than every eight seconds.
 */
final class Pilot {
    static final int SHUTTER = 1, METER = 2;
    /** under this length (dots of the full sensor; a thin bar about 1.45 dots) half the codes or fewer are read: round 5 at 137 counted 94 of 200, at 146 it counted 189 */
    static final float HINT_LEN = 140f;
    static final long SETTLE_MS = 900, STEP_MS = 4000, QUIET_MS = 5000, METER_MS = 8000, FIRST_METER_MS = 3000;

    boolean lowLight;
    /** the shutter the camera should have, ns (0: none chosen yet - the phone's own exposure, which measures the light) */
    long shutterNs;
    /** what the last choice went by */
    double light;
    float codeLen;
    private long lastShutterMs, lastMeterMs;

    void reset() {
        lowLight = false;
        shutterNs = 0;
        light = 0;
        codeLen = 0;
        lastShutterMs = 0;
        lastMeterMs = 0;
    }

    /**
     * now, the moment the camera opened (or the test began) and the moment a slab number was last read: ms of one
     * clock. light <= 0: not measured yet. Returns SHUTTER (set shutterNs on the camera), METER (measure the light
     * again), both or 0.
     */
    int step(long now, long openedMs, long lastReadMs, double lightNow, float len) {
        int act = 0;
        if (lightNow > 0 && now - openedMs > SETTLE_MS) {
            boolean low = TestPlan.lowLight(lightNow, len, lowLight ? TestPlan.LOW_OUT : TestPlan.LOW);
            long ns = low ? TestPlan.still(lightNow) : TestPlan.policy(lightNow, len);
            int steps = shutterNs <= 0 ? 99 : Math.abs(TestPlan.stopsBetween(shutterNs, ns));
            if (steps >= 2 || low != lowLight && steps >= 1 || steps == 1 && now - lastShutterMs > STEP_MS) {
                shutterNs = ns;
                lastShutterMs = now;
                light = lightNow;
                codeLen = len;
                act |= SHUTTER;
            }
            lowLight = low;
        }
        if (shutterNs > 0 && now - lastReadMs > QUIET_MS && now - lastMeterMs > METER_MS && now - openedMs > FIRST_METER_MS) {
            lastMeterMs = now;
            act |= METER;
        }
        return act;
    }

    /**
     * How long the codes being read are: the running value after one more picture. lens = the lengths (dots of the
     * full sensor) of its sure and strong readings of slab numbers, a PSA code's scaled to a CGC code's 18.4 mm. Three
     * or more move the value (their median, six parts in ten); fewer leave it.
     */
    static float codeLen(float before, java.util.List<Float> lens) {
        if (lens == null || lens.size() < 3) return before;
        java.util.Collections.sort(lens);
        float m = lens.get(lens.size() / 2);
        return before > 0 ? before * 0.4f + m * 0.6f : m;
    }

    /** What to tell the user (empty: nothing). */
    String hint(float len) {
        return lowLight ? "Low light: hold the phone still over each group of slabs."
                : len > 60 && len < HINT_LEN ? "The codes are small from here: move a little closer."
                : "";
    }

    /** One line for a log: why the shutter is what it is. */
    String why() {
        return String.format(java.util.Locale.US, "light %.2f ISO-seconds, codes %.0f dots long%s -> %s%s", light, codeLen, codeLen > 60 ? "" : " (none read yet: 180 taken)", CamInfo.shutter(shutterNs), lowLight ? " (LOW LIGHT: the shutter for a phone held still)" : "");
    }
}
