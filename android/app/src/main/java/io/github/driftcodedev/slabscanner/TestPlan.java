package io.github.driftcodedev.slabscanner;

import java.util.ArrayList;
import java.util.List;

/**
 * The tests of this build (a1), in order. Each one sets EVERY switch itself, counts down, records for its own length
 * and stops - so a test is: put the phone where the card says, tap Record, hold until it says done.
 *
 * WHAT ROUND 1 IS TO FIND OUT ABOUT THIS PHONE (the Pixel's cameras are new to us):
 *   1  the 1x lens close up: the baseline, and how Google's reader takes a 12-megapixel frame (whole / 4 / 9 pieces);
 *   2  2x at 2 ft: does "2x" from the main lens carry real detail, or is it the 1x picture enlarged;
 *   3  5x at 2 ft, the phone choosing: which lens does it use that near (each frame says), does it focus;
 *   4  the 5x lens alone at 2 ft, its focus swept from far to near: how near does it really focus, where is it sharp;
 *   5  the 5x lens alone at 3 ft, shutter swept (the phone's own, then 1/60 ... 1/2000): what a fast shutter costs
 *      in this light - the iPhone's limit was the sensitivity's grain, not the shutter;
 *   6  the 5x lens at 3 ft with the phone moving gently, shutter 1/500: Brett's real use;
 *   7  the 5x lens at 4 ft: reach;
 *   8  his choice: the switches are his.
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
        int stepMs;
        boolean free;                   // the switches are the user's
        int keep = 2;                   // frames kept losslessly (each is 12 MB before packing: few, so the files stay small)
    }

    static long sh(int oneOver) {
        return 1000000000L / oneOver;
    }

    static List<Test> plan() {
        List<Test> p = new ArrayList<>();
        Test t = new Test();
        t.name = "1x lens, 12 inches";
        t.what = "One printed sheet flat on a table. Hold the phone about 12 inches straight above it, the whole sheet in the picture, and keep still.";
        t.lens = WIDE;
        p.add(t);

        t = new Test();
        t.name = "2x, 2 feet";
        t.what = "The same sheet. Hold the phone about 2 feet above it and keep still. (The phone chooses the lens; the zoom is 2x.)";
        t.zoom = 2f;
        p.add(t);

        t = new Test();
        t.name = "5x, 2 feet, the phone chooses the lens";
        t.what = "Still 2 feet above the sheet, keep still. At 5x only part of the sheet is in the picture: aim at its middle.";
        t.zoom = 5f;
        p.add(t);

        t = new Test();
        t.name = "5x lens alone, 2 feet, focus sweep";
        t.what = "Still 2 feet above the sheet, aim at its middle and keep still for the whole test. The lens runs its focus from far to near on its own - the picture goes blurred and sharp again; that is the test.";
        t.lens = TELE;
        t.focus = Cam.FOCUS_SWEEP;
        t.seconds = 12;
        t.keep = 5;
        p.add(t);

        t = new Test();
        t.name = "5x lens alone, 3 feet, shutter sweep";
        t.what = "Step back: about 3 feet from the sheet (standing over the table is fine). Aim at its middle and keep as still as you can. The shutter gets faster every 2.5 seconds; the picture may grow grainy or dark - that is the test.";
        t.lens = TELE;
        t.shutterSteps = new long[]{0, sh(60), sh(125), sh(250), sh(500), sh(1000), sh(2000)};
        t.stepMs = 2500;
        t.seconds = 18;
        t.keep = 7;
        p.add(t);

        t = new Test();
        t.name = "5x lens alone, 3 feet, moving gently";
        t.what = "About 3 feet from the sheet. Move the picture slowly across the sheet and back, as you would along a show case - about 2 inches a second.";
        t.lens = TELE;
        t.shutterNs = sh(500);
        t.seconds = 15;
        p.add(t);

        t = new Test();
        t.name = "5x lens alone, 4 feet";
        t.what = "About 4 feet from the sheet, aim at its middle and keep as still as you can.";
        t.lens = TELE;
        p.add(t);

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
