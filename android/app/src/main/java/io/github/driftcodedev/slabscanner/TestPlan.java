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
 *
 * a5's FILES ANSWERED IT (read with our own reader on the build machine): one raw frame at the tape's 2.5 ft gave 47
 * right codes, at 3 ft 33, none wrong, where the 12-megapixel picture gave 0 and Google's reader nothing at all; a fast
 * shutter cost codes through GRAIN (ISO 500-1300 in his room), most of which smoothing gave back up to 2.5 ft.
 *
 * a6, ROUND 2 - OUR READER IN THE APP, AND MOVING: the app now reads the full sensor itself (OurReader), so a test
 * shows its own count and a moving test can be judged at all. One still test at 2.5 ft (is the phone's reader as good
 * as the build machine's on the same frame - one raw frame is kept whole to check - and how many pictures a second
 * does it read), then THE REAL THING: moving along the sheets as at a show, at 2.5, 2 and 3 ft, the shutter going the
 * phone's own -> 1/125 -> 1/250 -> 1/500 (ten seconds each, a beep at each change) with every other picture smoothed
 * when the sensitivity is high - so one recording says which shutter and whether smoothing reads most while moving.
 * From each step one window of the raw picture is kept (a quarter of the sensor around the codes), to try changes to
 * the reader on moving frames afterwards. Four tests, two files each: well under the chat's twenty attachments.
 *
 * a6's FILES: the reader works on the phone (2.5 pictures a second; on the kept frame it read 33 codes where the build
 * machine read 32) and counted 173, 176 and 128 of the four sheets' 200 codes in the three moving tests, none wrong.
 * HE MOVES 1,000-2,700 dots of the full sensor a second: a picture taken at 1/30-1/125 s is smeared over 8-35 dots and
 * reads nothing (9% of such pictures had any code); at 1/500 s with smoothing a picture gave 19, 36 and 27 right codes
 * on average at 2.5, 2 and 3 ft (4, 6 and 9 unsmoothed). Two faults of a6 spoiled the 1/250 steps: the fixed shutter's
 * exposure ran away (it judged by the grey picture, which a6 had made independent of the exposure), and smoothing went
 * by the ISO number instead of the grain. And Brett: "Please stop with the your choice test."
 *
 * a7, ROUND 3 - HOW FAST A SHUTTER WHILE MOVING: three moving tests (2.5, 3 and 2 ft), the shutter 1/500 -> 1/1000 ->
 * 1/2000, ten seconds each; the exposure of a fixed shutter now follows the raw picture's white, the light is measured
 * afresh during the countdown, every grainy picture is smoothed, a picture smeared over 6 dots is not read. One raw
 * window is kept from each step. No "Your choice" test. Three tests, two files each.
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
        int fulls = 1;                  // raw pictures kept from a full-sensor test (with steps: one a step)
        boolean window;                 // ...as one window of a quarter of the sensor around the codes, not the whole picture
        int smooth = OurReader.SMOOTH_AUTO;     // our reader: smooth a picture when it is grainy / every other such picture / never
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

    private static final String SETUP2 = "The sheets taped side by side, the light as it is. Stand as at a show, the phone angled down at the sheets, held the way you would hold it there. ";

    private static Test still(String feet, String inches) {
        Test t = new Test();
        t.name = feet + ", held still";
        t.what = SETUP2 + "Hold the phone " + feet + " from the TOP edge of the sheets (tape measure toward the phone), the sheets in the middle of the picture, and keep as still as you can for 10 seconds. The big number on the picture is what OUR reader has counted.";
        t.full = true;
        t.seconds = 10;
        t.keep = 0;
        t.fulls = 1;
        t.inches = inches;
        return t;
    }

    private static Test moving(String feet, String inches) {
        Test t = new Test();
        t.name = feet + ", moving";
        t.what = SETUP2 + "Start " + feet + " from the TOP edge of the sheets (tape measure toward the phone), then move the phone along the sheets and back the way you would along a case at a show, at your usual speed, and keep going for the whole 40 seconds. The shutter changes every 10 seconds (a beep each time): nothing for you to do.";
        t.full = true;
        t.shutterSteps = new long[]{0, sh(125), sh(250), sh(500)};
        t.stepMs = 10000;
        t.seconds = 40;
        t.keep = 0;
        t.fulls = 4;
        t.window = true;
        t.smooth = OurReader.SMOOTH_COMPARE;
        t.inches = inches;
        return t;
    }

    private static Test fast(String feet, String inches) {
        Test t = new Test();
        t.name = feet + ", moving";
        t.what = SETUP2 + "Start " + feet + " from the TOP edge of the sheets (tape measure toward the phone), then move the phone along the sheets and back the way you would along a case at a show, at your usual speed, and keep going for the whole 30 seconds. The shutter changes every 10 seconds (a beep each time): nothing for you to do. The big number is what our reader has counted.";
        t.full = true;
        t.shutterSteps = new long[]{sh(500), sh(1000), sh(2000)};
        t.stepMs = 10000;
        t.seconds = 30;
        t.keep = 0;
        t.fulls = 3;
        t.window = true;
        t.smooth = OurReader.SMOOTH_COMPARE;
        t.inches = inches;
        return t;
    }

    static List<Test> plan() {
        List<Test> p = new ArrayList<>();
        p.add(fast("2.5 feet", "30"));
        p.add(fast("3 feet", "36"));
        p.add(fast("2 feet", "24"));
        return p;
    }

    static String shutterName(long ns) {
        return ns <= 0 ? "the phone's own" : CamInfo.shutter(ns);
    }
}
