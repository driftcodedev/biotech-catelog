package io.github.driftcodedev.slabscanner;

import java.util.ArrayList;
import java.util.List;

/**
 * The tests of this build, in order. Each one sets EVERY switch itself, counts down, records for its own length and
 * stops - so a test is: stand where the card says, tap Record, hold until it says done.
 *
 * a2, ROUND 1 - BRETT'S REAL CONDITIONS ONLY (2026-12-15: "I am trying to avoid doing 5x. using the lowest zoom
 * possible ... I'd rather simulate the real experiments first"): four printed sheets taped side by side on a table,
 * the light left as it is, he stands beside the table with the phone angled down at it, 2 to 3 feet from the top edge
 * of the sheets to the phone (by a ruler held toward the phone). The question of round 1: WHAT IS THE LOWEST ZOOM THAT
 * READS at 2, 2.5 and 3 feet? By the arithmetic 1x cannot (0.8 dots a bar at 2 ft, a reader needs 1.2-1.5), 2x should
 * at 2 ft if the phone gives the main sensor's real detail at 2x, and 3 ft may need the long lens.
 *   1  1 ft, 1x, still: the easy one - proves the recorder on this phone;
 *   2-4  at 2, 2.5 and 3 ft, held still on the middle of the four sheets: THE ZOOM LADDER - the phone chooses the lens,
 *      the zoom goes 1x, 2x, 3x, 5x, four seconds each (a beep at each change). Every frame says which lens it came
 *      from; the result names the codes each zoom read.
 *   5  his choice.
 * Round 2 (after these files are read): panning at his show speed at the zoom that won, the shutter changing each pass.
 * The a1 tests about the 5x lens alone (focus sweep, shutter sweep) are not in this plan; the switches can still do them.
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

    static List<Test> plan() {
        List<Test> p = new ArrayList<>();
        Test t = new Test();
        t.name = "1 foot, 1x";
        t.what = SETUP + "For this one only, come close: about 1 foot from the sheets, as many codes in the picture as fit, and keep still.";
        t.seconds = 8;
        t.inches = "12";
        p.add(t);

        p.add(ladder("2 feet", "24"));
        p.add(ladder("2.5 feet", "30"));
        p.add(ladder("3 feet", "36"));

        t = new Test();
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
