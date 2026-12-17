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
 *
 * a7's FILES: counted in 30 s, none wrong: 184 of 200 at 2.5 ft, 115 at 3 ft, 179 at 2 ft. The exposure held (white
 * 422-672 of 959 at every shutter). Right codes a picture at 1/500, 1/1000, 1/2000 s: 2.5 ft 41 / 26 / 17 (5 smoothed
 * once), 3 ft 12 / 20 / 12, 2 ft 35 / 23 / 17. THE PICTURE'S TRUE SPEED (the codes' own movement from one read picture
 * to the next) is 800-1,000 dots of the full sensor a second at the median and 1,600-2,000 a tenth of the time - the
 * frame-to-frame shift measure (FrameStats) gives a third of that on his table and is not to be trusted: every speed
 * and smear quoted before a7's files was too low by that much, and the "smeared: not read" rule built on it is off.
 * By true smear at 1/500 s and 2.5 ft: under 1.6 dots 57 right codes a picture, 1.6-2.4 dots 41, 2.4-3.6 dots 23; at
 * 1/1000 s 22-27 whatever the speed: there the GRAIN is the limit, not the smear. A code's thin bar is 2.0 dots wide
 * at 2.5 ft, 2.3 at 2 ft, about 1.4 at 3 ft (which is why 3 ft wanted 1/1000 s): what counts is the smear in bars.
 *
 * a8, ROUND 4 - OTHER LIGHT, AND THE SHUTTER CHOSEN BY RULE (policy()): the shutter that keeps the smear under
 * three quarters of a bar at his speed, as long as the light allows it without more grain than can be read; in good
 * light as fast as costs no grain. Every test runs the rule's shutter, then one stop faster, then one stop slower
 * (10 s each): if the rule is right its step reads most, in every light. And every other grainy picture is read the
 * old way (OurReader.SMOOTH_COMPARE): the phone says what the new way of finding codes in grain is worth. Four
 * tests: his usual light at 2.5 and 3 ft, dimmer, glare. Two files each: eight attachments. (Build 14 had a fifth,
 * "Brighter"; Brett: "I can do the same brightness and I can do dimmer. I can't do brighter." - taken out in build 15.
 * In more light the rule only takes the faster shutter that ISO_FREE allows: to be looked at in daylight or at a show.)
 *
 * a8's FILES (round 4) and a9's (round 5: Brett ran build 16's tests again, 2026-12-16), counted in 30 s, none wrong:
 * usual light 2.5 ft 161 and 189 of 200, 3 ft 76 and 94, dim (light 22-24 ISO-seconds against 2.4-2.7) 15 and 11.
 * The rule's shutter read as much as any (round 5, 2.5 ft: 1/1000 s 33.4 right codes a picture, 1/500 s 32.3, 1/2000 s
 * 24.0), the new way of finding codes in grain more than the old (35.7 against 31.3 at 1/1000 s, 29.7 against 18.2 at
 * 1/2000 s). Moving in the dim light reads next to nothing at any shutter. Build 16 still listed a "Glare" test though
 * Brett had said "I can't do glare either" - his round-5 file of that name was taken in the dim light.
 *
 * a10, ROUND 6 - THE SCANNER ITSELF. Nothing is left for the three-shutter tests to tell in his two lights. What has
 * not run on a phone is the scanner's own conduct (Pilot: the shutter set and changed while it runs, low light -> the
 * still shutter and "hold still", nothing read -> the light measured again), so the tests now run AS THE SCANNER
 * (Test.pilot): the same Pilot, the reader's scanner settings, the counting rule's data in the file. Two tests: usual
 * light moving, dimmer light pausing over each sheet. No glare test, no brighter light, no "Your choice". The real
 * scanner (ScanActivity) writes its own record of every recording (ScanLog) for the first screen to send.
 *
 * a10's FILES (round 6): as the scanner, usual light, 175 of 200 counted, none wrong - the scanner's conduct works as
 * the earlier tests said; dimmer light (8.5 lux) pausing 57, 47 of 58 pictures smeared: the light's limit.
 *
 * a11, ROUND 7 - THE FOCUS. Told that this was near the phone's best, Brett asked "Are you sure?" - and looking at
 * WHERE in the picture codes are lost showed it was not: the far three rows of every sheet are read in 3-18% of the
 * pictures they are in, the near six in 60-69% - the phone focuses on the near rows, and one distance of the lens
 * holds only 5-6 rows of a sheet readable across a receding table (FocusAim has the measurements, and the open
 * question of a tilted sharp plane). Three tests of 50 seconds, moving as ever, run as the scanner: 2.5 ft; 2.5 ft
 * with the phone UPSIDE DOWN (does a tilt turn to the table's advantage?); 3 ft. In each, every 10 seconds the focus
 * is set another way: the phone's own (as until now); for twenty seconds the lens by turns at the phone's distance
 * and two farther ones, a picture each (the sweep: what is read where at which lens distance); the lens set by the
 * app from the codes' own sizes, just past the farthest read; the phone's autofocus aimed at the far edge of the
 * codes read. One raw window a step. What counts is the share of each row read in each step and posture, and where
 * the lens really stood (frames.json has it frame by frame; the events say what was asked and what the camera
 * reported). The camera hands out no picture while the lens is still on its way (Cam.lensSkipped counts the waits).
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
        int[] relSteps;                 // ...or: half stops from the shutter the rule chooses when the test starts (0 itself, 2 one stop faster, -2 slower);
        String[] stepLabels;            //    shutterSteps and these names are then filled in at the start (TestActivity.begin)
        float[] zoomSteps;              // a zoom ladder: each of these in turn
        int stepMs;
        boolean free;                   // the switches are the user's
        boolean pilot;                  // run as the scanner does: the shutter by Pilot all through, the reader told the codes' size
        int[] focusSteps;               // how the focus is set, each of these in turn: FOCUS_PHONE, FOCUS_SWEEP, FOCUS_HAND, FOCUS_AIMED
        int keep = 2;                   // frames kept losslessly (with steps: one a step)
        String inches = "";             // the distance the card asks for, filled into the box

        int steps() {
            return zoomSteps != null ? zoomSteps.length : relSteps != null ? relSteps.length : shutterSteps != null ? shutterSteps.length : focusSteps != null ? focusSteps.length : 0;
        }

        String stepName(int k) {
            if (zoomSteps != null) return (zoomSteps[k] == Math.rint(zoomSteps[k]) ? String.valueOf((int) zoomSteps[k]) : String.valueOf(zoomSteps[k])) + "x";
            if (relSteps != null) return stepLabels != null && k < stepLabels.length ? stepLabels[k] : relSteps[k] == 0 ? "by rule" : relSteps[k] > 0 ? "faster" : "slower";
            if (shutterSteps != null) return shutterSteps[k] == 0 ? "auto" : CamInfo.shutter(shutterSteps[k]);
            if (focusSteps != null) return FOCUS_NAMES[focusSteps[k]];
            return "";
        }
    }

    /**
     * How a step of a focus test sets the focus: the phone's own autofocus as ever; its autofocus aimed at the far
     * edge of the codes being read (FocusAim.region); the lens set by the app from the codes' sizes, just past the
     * farthest read (FocusAim.depths / lens); the lens at three distances by turns, one picture each - the phone's
     * own focus and two farther (FocusAim.sweep; _ON: the same going on through the next step).
     */
    static final int FOCUS_PHONE = 0, FOCUS_AIMED = 1, FOCUS_HAND = 2, FOCUS_SWEEP = 3, FOCUS_SWEEP_ON = 4;
    static final String[] FOCUS_NAMES = {"the phone's focus", "the phone's focus aimed at the far codes", "the lens set by the codes' size", "three distances by turns", "three distances by turns, second half"};

    static long sh(int oneOver) {
        return 1000000000L / oneOver;
    }

    // ------------------------------------------------------------------------------- the shutter for a moving scan
    /** the sensitivity up to which a picture reads as well as a clean one, smoothed once (grain 0.09: 1/500 s in Brett's room) */
    static final double ISO_FREE = 1200;
    /** ...and past which too little is read (grain 0.18; at ISO 4,100-4,700 a picture still gave 12-17 right codes) */
    static final double ISO_MOST = 5000;
    /** how fast the picture moves when he scans, dots of the full sensor a second (between his median and his fast quarter) */
    static final double SPEED = 1100;
    /** the smear allowed, in thin bars of the code */
    static final double SMEAR = 0.75;
    static final int[] STOPS = {60, 90, 125, 180, 250, 350, 500, 700, 1000, 1400, 2000, 2800, 4000};

    /**
     * light: ISO x seconds the phone's own exposure takes for the scene; codeLen: how long the codes are in the
     * picture, dots of the full sensor (0 = not known: taken as 180). Returns the shutter, ns, one of STOPS.
     *   the smear's shutter = SMEAR x a bar's width / SPEED      (2.5 ft: bars 2.0 dots -> 1/730 s; 3 ft, 1.4 -> 1/1050)
     *   the light's shutter = light / ISO_FREE                   (his room: 1/510 s; four times the light: 1/2000)
     * If the light's is the faster, take it - nothing is lost by it. Else the smear's, as far as ISO_MOST allows.
     */
    static long policy(double light, float codeLen) {
        double bar = (codeLen > 60 ? codeLen : 180) / 95.0;
        double tSmear = SMEAR * bar / SPEED, t = tSmear;
        if (light > 0) {
            double tFree = light / ISO_FREE, tMost = light / ISO_MOST;
            t = tFree <= tSmear ? tFree : Math.max(tSmear, tMost);
        }
        return nearest(t);
    }

    /** The one of STOPS nearest to so many seconds. */
    static long nearest(double seconds) {
        return sh(STOPS[index(seconds)]);
    }

    private static int index(double seconds) {
        int best = 0;
        for (int k = 1; k < STOPS.length; k++) if (Math.abs(Math.log(seconds * STOPS[k])) < Math.abs(Math.log(seconds * STOPS[best]))) best = k;
        return best;
    }

    /** How many half stops b is faster than a (slower: negative). */
    static int stopsBetween(long a, long b) {
        return index(b / 1e9) - index(a / 1e9);
    }

    /**
     * LOW LIGHT: even at ISO_MOST the shutter would be LOW times slower than the smear allows - a scan while moving
     * reads next to nothing whatever is chosen (round 4's dim room, light 23.9 against 2.3-2.7 usual: 15 codes
     * counted in 30 s; the rule's 1/180 s at ISO 4,300 gave 4 a picture, a stop faster or slower none). The scanner
     * then takes the clean shutter still() and says to hold still over each group.
     */
    static final double LOW = 1.6, ISO_STILL = 2000;

    static boolean lowLight(double light, float codeLen) {
        return lowLight(light, codeLen, LOW);
    }

    /** ...with the factor given: the scanner leaves low light only at LOW_OUT, so a light at the edge does not flip the shutter to and fro. */
    static final double LOW_OUT = 1.2;

    static boolean lowLight(double light, float codeLen, double factor) {
        if (light <= 0) return false;
        double bar = (codeLen > 60 ? codeLen : 180) / 95.0;
        return light / ISO_MOST > factor * SMEAR * bar / SPEED;
    }

    /** The shutter for a phone held still in low light: the one that needs ISO_STILL (grain 0.11), not slower than 1/60 s. */
    static long still(double light) {
        return nearest(light / ISO_STILL);
    }

    /** The shutter so many half stops faster (slower: negative) than one of STOPS. */
    static long stop(long ns, int halfStops) {
        int at = 0;
        for (int k = 1; k < STOPS.length; k++) if (Math.abs(sh(STOPS[k]) - ns) < Math.abs(sh(STOPS[at]) - ns)) at = k;
        return sh(STOPS[Math.max(0, Math.min(STOPS.length - 1, at + halfStops))]);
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

    private static final String MOVE = " Stand as at a show, the phone angled down at the sheets, held the way you would hold it there. Start %s from the TOP edge of the sheets (tape measure toward the phone), then move the phone along the sheets and back the way you would along a case at a show, at your usual speed, and keep going for the whole 30 seconds. The app picks the shutter for the light, then tries one faster and one slower (a beep each time): nothing for you to do. The big number is what our reader has counted.";

    private static Test light(String name, String light, String feet, String inches) {
        Test t = new Test();
        t.name = name;
        t.what = "The sheets taped side by side. " + light + String.format(MOVE, feet);
        t.full = true;
        t.relSteps = new int[]{0, 2, -2};
        t.stepMs = 10000;
        t.seconds = 30;
        t.keep = 0;
        t.fulls = 3;
        t.window = true;
        t.smooth = OurReader.SMOOTH_COMPARE;
        t.inches = inches;
        return t;
    }

    private static final String AS = " The app runs exactly as the scanner will at a show: it sets the shutter itself and may change it while you scan (no beeps). If a yellow line appears on the picture, do what it says. The big number is what our reader has counted.";

    private static Test scanner(String name, String what, String inches) {
        Test t = new Test();
        t.name = name;
        t.what = "The sheets taped side by side. " + what + AS;
        t.full = true;
        t.pilot = true;
        t.seconds = 30;
        t.keep = 0;
        t.fulls = 3;
        t.window = true;
        t.smooth = OurReader.SMOOTH_AUTO;
        t.inches = inches;
        return t;
    }

    private static Test focus(String name, String how, String inches) {
        Test t = scanner(name, "", inches);
        t.what = "The sheets taped side by side. " + how + " Move the phone along the sheets and back the way you would along a case at a show, at your usual speed, for the whole 50 seconds, and keep your distance. Every 10 seconds (a beep) the app changes how it FOCUSES: nothing for you to do. The shutter it sets itself, as the scanner will at a show. The big number is what our reader has counted.";
        t.focusSteps = new int[]{FOCUS_PHONE, FOCUS_SWEEP, FOCUS_SWEEP_ON, FOCUS_HAND, FOCUS_AIMED};
        t.stepMs = 10000;
        t.seconds = 50;
        t.fulls = 5;
        return t;
    }

    static List<Test> plan() {
        List<Test> p = new ArrayList<>();
        String usual = "YOUR USUAL LIGHT. Stand as at a show, the phone angled down at the sheets, held the way you would hold it there. Start ";
        p.add(focus("Focus: 2.5 feet", usual + "2.5 feet from the TOP edge of the sheets (tape measure toward the phone).", "30"));
        p.add(focus("Focus: 2.5 feet, the phone UPSIDE DOWN", "The same place and light as the test before - but with the phone UPSIDE DOWN for the whole test: the charging port at the TOP, the cameras at the bottom, the screen still toward you, angled down at the sheets as before. Turn it over FIRST, then tap Record (the screen is upside down to you then - that does not matter). Keep your fingers off the cameras. 2.5 feet from the TOP edge of the sheets. (Why: the lens may sit a little tilted in the phone; this finds out whether turning the phone turns that to your advantage.)", "30"));
        p.add(focus("Focus: 3 feet", usual + "3 feet from the TOP edge of the sheets (tape measure toward the phone). The phone the right way up again.", "36"));
        return p;
    }

    static String shutterName(long ns) {
        return ns <= 0 ? "the phone's own" : CamInfo.shutter(ns);
    }
}
