package io.github.driftcodedev.slabscanner;

import java.util.ArrayList;
import java.util.List;

/**
 * The tests of this build, in order. Each one sets EVERY switch itself, counts down, records for its own length and
 * stops - so a test is: stand where the card says, tap Record, hold until it says done.
 *
 * BRETT'S REAL CONDITIONS ONLY (2026-12-15: "I am trying to avoid doing 5x. using the lowest zoom possible ... I'd
 * rather simulate the real experiments first"): printed sheets taped side by side on a table, the light left as it is,
 * he stands beside the table with the phone angled down at it, 2 to 3 feet from the top edge of the sheets to the phone
 * (a tape measure held toward the phone).
 *
 * a2, ROUND 1 (the zoom ladder 1x / 2x / 3x / 5x at 2, 2.5 and 3 ft) FOUND: zoom on the main lens is the 1x picture
 * enlarged - no more detail (the frames' spectrum stops where an enlarged picture's does); the phone goes to the long
 * lens only at 3 ft; 1x at 12 megapixels ends at about 18 inches even with our own reader; Google's reader needs the
 * frame in pieces and misreads ITF.
 *
 * a3, ROUND 1b - THE FULL SENSOR: the main camera gives an app its whole 50-megapixel sensor as a raw picture, 24 a
 * second (Cam's full mode): 1x's field with, on paper, twice the detail - 1.6 dots a thin bar at 2 ft, 1.3 at 2.5,
 * 1.1 at 3. IS THE DETAIL REAL, AND HOW FAR DOES IT READ? Three still recordings at 2, 2.5 and 3 ft; in each the
 * shutter goes the phone's own -> 1/250 -> 1/500 (three seconds each) and one raw frame is kept from each step (in
 * quarters, taken at a moment the gyroscope finds the phone still); they are read afterwards with our own reader - the
 * phone's on-screen count (Google's reader on the 12-megapixel picture) will be near nothing and does not matter.
 * (a4 / a5 added data to every file and the app's own update; the plan is a3's with the shutter steps.)
 */
final class TestPlan {
    static final String AUTO = "auto", WIDE = "wide", TELE = "tele", ULTRA = "ultra";

    static final class Test {
        String name, what;
        String lens = AUTO;             // AUTO: the phone chooses the lens for the zoom; WIDE / TELE / ULTRA: that lens alone
        float zoom = 1f;
        long shutterNs;                 // 0 = the phone's own exposure
        int focus = Cam.FOCUS_AUTO;
        boolean lamp, minimal, small;
        boolean full;                   // the full sensor (Cam's full mode): the main camera's 50-megapixel raw picture, 1x
        int fulls = 1;                  // raw pictures kept whole from a full-sensor test
        int seconds = 10;               // 0 = until Stop (60 s at most)
        long[] shutterSteps;            // a shutter sweep: each of these in turn (0 = the phone's own)
        float[] zoomSteps;              // a zoom ladder: each of these in turn
        int stepMs;
        boolean free;                   // the switches are the user's
        int keep = 2;                   // frames kept losslessly (with steps: one a step)
        String inches = "";             // the distance the card asks for, filled into the box

        int steps() {
            return zoomSteps != null ? zoomSteps.length : shutterSteps != null ? shutterSteps.length : 0;
        }

        String stepName(int k) {
            if (zoomSteps != null) return (zoomSteps[k] == Math.rint(zoomSteps[k]) ? String.valueOf((int) zoomSteps[k]) : String.valueOf(zoomSteps[k])) + "x";
            if (shutterSteps != null) return shutterSteps[k] == 0 ? "auto" : CamInfo.shutter(shutterSteps[k]);
            return "";
        }
    }

    static long sh(int oneOver) {
        return 1000000000L / oneOver;
    }

    private static final String SETUP = "The four sheets taped side by side, the light as it is. Stand as at a show, the phone angled down at the sheets. ";

    private static Test ladder(String feet, String inches) {
        Test t = new Test();
        t.name = feet + ", zoom ladder";
        t.what = SETUP + "Hold the phone " + feet + " from the TOP edge of the sheets (ruler toward the phone), aim at the middle of the four sheets and keep aiming there. The zoom changes by itself every 4 seconds: 1x, 2x, 3x, 5x - a beep each time. Keep still.";
        t.zoomSteps = new float[]{1f, 2f, 3f, 5f};
        t.stepMs = 4000;
        t.seconds = 16;
        t.keep = 4;
        t.inches = inches;
        return t;
    }

    private static Test fullTest(String feet, String inches) {
        Test t = new Test();
        t.name = feet + ", full sensor";
        t.what = SETUP + "Hold the phone " + feet + " from the TOP edge of the sheets (tape measure toward the phone), the sheets in the middle of the picture, and keep as still as you can for 9 seconds. The shutter changes twice (a beep each time; the picture may grow grainier). The count on the screen will be near zero - these pictures are read afterwards.";
        t.full = true;
        // the phone's own exposure here is 1/30-1/120 s: slow enough for a hand's tremble to cost the full sensor its
        // detail. So three shutters, a raw frame from each: the phone's own, 1/250, 1/500.
        t.shutterSteps = new long[]{0, sh(250), sh(500)};
        t.stepMs = 3000;
        t.seconds = 9;
        t.keep = 1;
        t.fulls = 3;
        t.inches = inches;
        return t;
    }

    static List<Test> plan() {
        List<Test> p = new ArrayList<>();
        p.add(fullTest("2 feet", "24"));
        p.add(fullTest("2.5 feet", "30"));
        p.add(fullTest("3 feet", "36"));

        Test t = new Test();
        t.name = "Your choice";
        t.what = "Set the switches below as you like, type what you did in the note, tap Record and tap Stop when done (it stops by itself after a minute).";
        t.free = true;
        t.seconds = 0;
        t.keep = 3;
        p.add(t);
        return p;
    }

    static String shutterName(long ns) {
        return ns <= 0 ? "the phone's own" : CamInfo.shutter(ns);
    }
}
