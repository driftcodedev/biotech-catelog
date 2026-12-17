package io.github.driftcodedev.slabscanner;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.ImageFormat;
import android.graphics.Rect;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureFailure;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.CaptureResult;
import android.hardware.camera2.TotalCaptureResult;
import android.hardware.camera2.params.OutputConfiguration;
import android.hardware.camera2.params.SessionConfiguration;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.Image;
import android.media.ImageReader;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.util.Range;
import android.util.Size;
import android.view.Surface;
import android.view.SurfaceHolder;

import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * The camera, driven by hand (Android's Camera2).
 *
 * WHAT IT DOES THAT A WEB PAGE CANNOT
 *   - picks the LENS: "auto" opens the phone's combined back camera and lets the phone choose the lens for the zoom
 *     asked for (each frame says which lens it came from); or the picture is bound to ONE physical lens (the 5x, say),
 *     so the phone cannot fall back to a crop of the main lens when it thinks the subject is too near;
 *   - sets the SHUTTER: a fixed exposure time, with the sensitivity (ISO) steered here so the picture stays as bright
 *     as the phone's own exposure had it (Android has no "no slower than" setting as the iPhone has, so with a fixed
 *     shutter the phone's automatic exposure is off and this class does its job: see the light loop below);
 *   - sets the FOCUS: continuous, held where it is, at a distance, or swept from far to near while every frame's
 *     sharpness is taken - which shows how near each lens really focuses and where a sheet at a known distance is sharp;
 *   - gets every frame's grey plane at full size (12 megapixels), uncompressed, with what the camera did for that very
 *     frame: exposure time, ISO, the lens's position and whether it was moving, the lens the frame came from, the
 *     stabilizer's movement during the frame, flicker of the room's lights, and more (see Rec).
 *
 * THE LIGHT LOOP. "light" = sensitivity x seconds the scene needs for the brightness the phone's own exposure chose
 * (its ISO x its exposure time, with the digital gain). While the exposure is automatic, light and the picture's mean
 * brightness are simply noted. With a fixed shutter the ISO asked for is light / shutter; every few frames the mean
 * brightness is compared with the noted one and light is corrected (gently: the exponent 0.6), so the picture follows
 * the room. Where the ISO needed is beyond the sensor's range the picture is darker - the frames' lines show it.
 *
 * Threads: "cam" owns the camera and every change of settings; "frames" takes the pictures off the camera as they
 * come and copies the grey plane into a pooled buffer. Everything is reported to the Sink; nothing here touches the
 * screen.
 */
final class Cam {

    interface Sink {
        /** frames thread: a frame arrived. f is held once for the sink (it releases it), or null when no buffer was free. */
        void image(long ts, int n, Frame f);

        /**
         * frames thread, full-sensor mode: the raw picture that was asked for with wantHold(), copied whole. It is held
         * once for the sink, which calls release() when it has finished; whoever else works on it (the reader's
         * threads, the writer of a kept frame) retains it first and releases it after. The camera copies the next one
         * only when nobody holds this one any more.
         */
        void held(Hold h);

        /** cam thread: what the camera did for one frame. phys = the bound lens's own report, when there is one. */
        void result(TotalCaptureResult r, CaptureResult phys);

        void event(String what, String detail);

        /** cam thread: the camera runs with these sizes. */
        void opened(Info info);

        void failed(String why);
    }

    /** What is asked of the camera. Lens and size need the camera set up again; the rest changes on the fly. */
    static final class Want {
        String lens;            // null = the combined camera, the phone chooses; else a physical lens's id
        float zoom = 1f;
        long shutterNs;         // 0 = the phone's own exposure
        int focus;              // FOCUS_AUTO, FOCUS_HOLD, FOCUS_AT, FOCUS_SWEEP
        float focusDiopters;    // for FOCUS_AT: 1 / metres
        int[] afRegion;         // FOCUS_AUTO in full-sensor mode: the part of the picture the phone's autofocus is to work on, {left, top, right, bottom} in dots of the full sensor (null: the phone's own choice)
        boolean lamp;
        boolean small;          // a picture of about 3 megapixels instead of 12
        boolean full;           // THE FULL SENSOR: the main camera's 50-megapixel raw picture (1x; lens, zoom and small do not apply)
        boolean minimal;        // as little of the phone's own noise smoothing and edge sharpening as it allows
        int sweepRun;           // a new number starts the focus sweep again

        Want copy() {
            Want w = new Want();
            w.lens = lens;
            w.zoom = zoom;
            w.shutterNs = shutterNs;
            w.focus = focus;
            w.focusDiopters = focusDiopters;
            w.afRegion = afRegion == null ? null : afRegion.clone();
            w.lamp = lamp;
            w.small = small;
            w.full = full;
            w.minimal = minimal;
            w.sweepRun = sweepRun;
            return w;
        }

        boolean sameSetup(Want o) {
            if (o == null || full != o.full) return false;
            if (full) return true;
            return small == o.small && (lens == null ? o.lens == null : lens.equals(o.lens));
        }
    }

    /**
     * One raw picture of the whole sensor, kept whole: the camera's own 10-bit bytes (every 4 dots in 5 bytes: the
     * first four are the dots' top 8 bits, the fifth their low bits), "stride" bytes a row, with the tables that turn
     * them into grey (Raw.Tone) as measured on this very picture.
     */
    static final class Hold {
        ByteBuffer buf;
        int w, h, stride, have, n, iso;
        long ts, expNs;
        Raw.Tone tone;
        private final java.util.concurrent.atomic.AtomicInteger users = new java.util.concurrent.atomic.AtomicInteger();

        void retain() {
            users.incrementAndGet();
        }

        void release() {
            users.decrementAndGet();
        }

        boolean free() {
            return users.get() <= 0;
        }
    }

    static final int FOCUS_AUTO = 0, FOCUS_HOLD = 1, FOCUS_AT = 2, FOCUS_SWEEP = 3;
    private static final int WARM_FRAMES = 12;

    static final class Info {
        String cameraId, lens;              // lens: the physical lens the picture is bound to, or null
        boolean bound;                      // the binding to the physical lens was accepted
        boolean previewBound;               // and the screen's picture comes from that lens too
        boolean full;                       // the full sensor: w x h is the picture read (each dot = 2 x 2 of the sensor's), fullW x fullH the sensor's
        int fullW, fullH;
        boolean screen = true;              // the screen shows the camera's picture
        int w, h, previewW, previewH, sensorOrientation;
        float focalMm, sensorWmm;           // of the bound lens, else of the combined camera (its 1x lens)
        float fxFull;                       // full-sensor mode: the lens's stated focal length in dots of the full sensor (0: not stated)
        float minFocusDiopters;
        boolean realtimeClock;              // frames carry the motion sensors' clock
        Range<Integer> iso;
        Range<Long> exposure;
        Range<Float> zoomRange;
        String note = "";
        Want want;                          // what the camera was set up for
    }

    private final Context ctx;
    private final Sink sink;
    private final CameraManager cm;
    private HandlerThread camT, frameT;
    private volatile Handler camH, frameH;
    private final Frame.Pool pool = new Frame.Pool(8);

    private CameraDevice device;
    private CameraCaptureSession session;
    private ImageReader reader;
    private Surface preview;
    private SurfaceHolder holder;
    private String cameraId;
    private CameraCharacteristics logical, active;     // active: the lens the picture comes from (the bound one, else logical)
    private Set<String> settable = new HashSet<>(), settablePhys = new HashSet<>();
    private Want want = new Want(), running;
    private Info info;
    private boolean bound, configuring, physKeys, noManual, closed = true;
    private int bindTry;                // binding to a lens: 0 the screen's picture and the read one, 1 the read one only, 2 given up
    private int fullTry;                // the full sensor: 0 with the screen's picture, 1 without it
    private boolean screenOn = true;    // the session has the screen's picture in it
    private volatile boolean holdAsked, holdForce;
    private volatile boolean holdOk = true;     // the picture is not smeared beyond reading just now (the sink says: holdOk())
    volatile int smearSkipped;                  // raw pictures asked for and not copied because of that
    // the lens set by the app (FOCUS_AT): a raw picture is not handed out while the lens is still on its way there
    private static final long LENS_WAIT_MS = 400;
    private volatile float askedFocus = -1;     // what the lens was last sent to, diopters (under 0: the phone focuses)
    private volatile long focusAskedMs;
    private volatile int lensThere = 10;        // frames in a row whose report says the lens stands where it was sent
    private volatile long focusFreedMs;         // when the phone's own focus was given the lens back
    private volatile int focusBack = 10;        // frames in a row since then whose report says its focus is settled
    volatile int lensSkipped;                   // raw pictures asked for and not copied because the lens was still moving
    private volatile long autoUntilMs;          // until then the phone's own exposure runs, though a shutter is fixed (meter())
    private volatile double lightSeen = -1;
    private final Hold hold = new Hold();
    private byte[] rowA, rowB;
    private volatile Raw.Tone tone;             // full-sensor mode: how the raw picture becomes grey (measured on the picture, Raw.java)
    private volatile float awbR, awbB;          // the camera's own white balance: red and blue against green
    private volatile int black10 = 64;          // the raw picture's black level, of 1023
    private int frameN;

    // the light loop
    private double light = -1;          // ISO x seconds (with the digital gain) the scene needs
    private double autoLight = -1;      // the same, as the phone's own exposure last had it
    private boolean atMax;              // the ISO asked for is beyond what the sensor gives: the picture is darker than wanted
    private int refMean = -1;           // the brightness the phone's own exposure settled on
    private int autoFrames;             // frames measured under the phone's own exposure since the camera was set up
    private int askedIso = -1, askedBoost = 100;
    private long lastLoopMs;
    private long lastExpNs = -1;
    private int lastIso = -1, lastBoost = 100;
    private volatile float lastFocus = -1;

    // the focus sweep
    private int sweepStep = -1, sweepSteps;
    private long sweepStepMs;
    private float[] sweepBest;
    private float sweepAt = -1;         // the position being held, diopters; -1 = none

    Cam(Context ctx, Sink sink) {
        this.ctx = ctx.getApplicationContext();
        this.sink = sink;
        this.cm = (CameraManager) ctx.getSystemService(Context.CAMERA_SERVICE);
    }

    // ------------------------------------------------------------------------------------------- choosing the camera

    /** The back camera an app opens: the combined ("logical") one when the phone has it, else the first back camera. */
    static String backCamera(Context ctx) {
        String first = null;
        for (CamInfo.Lens l : CamInfo.lenses(ctx)) {
            if (!l.back || l.parent != null) continue;
            if (l.logical) return l.id;
            if (first == null) first = l.id;
        }
        return first;
    }

    /** The physical lenses behind the back camera, widest first. */
    static List<CamInfo.Lens> physicalLenses(Context ctx) {
        String cam = backCamera(ctx);
        List<CamInfo.Lens> out = new ArrayList<>();
        for (CamInfo.Lens l : CamInfo.lenses(ctx)) if (l.back && l.parent != null && l.parent.equals(cam) && l.hfov > 0) out.add(l);
        Collections.sort(out, (a, b) -> Double.compare(b.hfov, a.hfov));
        return out;
    }

    /** How many times nearer a lens brings things than the combined camera's 1x (about 0.5, 1, 5). */
    static float zoomOf(Context ctx, CamInfo.Lens l) {
        String cam = backCamera(ctx);
        for (CamInfo.Lens c : CamInfo.lenses(ctx)) {
            if (c.id.equals(cam) && c.parent == null && c.hfov > 0 && l.hfov > 0)
                return (float) (Math.tan(Math.toRadians(c.hfov / 2)) / Math.tan(Math.toRadians(l.hfov / 2)));
        }
        return 1f;
    }

    /** A 4:3 preview size every back lens can give (the screen shows it; the reading uses the full-size picture). */
    static Size previewSize(Context ctx) {
        String cam = backCamera(ctx);
        List<Size> ok = null;
        for (CamInfo.Lens l : CamInfo.lenses(ctx)) {
            if (!l.back || !(l.id.equals(cam) || cam != null && cam.equals(l.parent))) continue;
            StreamConfigurationMap m = l.chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
            Size[] ss = m == null ? null : m.getOutputSizes(SurfaceHolder.class);
            if (ss == null) continue;
            List<Size> mine = new ArrayList<>();
            for (Size s : ss) if (s.getWidth() * 3 == s.getHeight() * 4 && s.getWidth() <= 1600) mine.add(s);
            if (ok == null) ok = mine;
            else ok.retainAll(mine);
        }
        // ...and, where the phone has a full-sensor mode, one that mode lists too (the same surface serves both)
        if (ok != null && Build.VERSION.SDK_INT >= 31) {
            for (CamInfo.Lens l : CamInfo.lenses(ctx)) {
                if (!l.id.equals(cam) || l.parent != null) continue;
                try {
                    StreamConfigurationMap mm = l.chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP_MAXIMUM_RESOLUTION);
                    Size[] ss = mm == null ? null : mm.getOutputSizes(SurfaceHolder.class);
                    if (ss != null && ss.length > 0) {
                        List<Size> both = new ArrayList<>(ok);
                        both.retainAll(java.util.Arrays.asList(ss));
                        if (!both.isEmpty()) ok = both;
                    }
                } catch (Throwable ignored) {
                }
            }
        }
        Size best = null;
        if (ok != null) for (Size s : ok) if (best == null || s.getWidth() > best.getWidth()) best = s;
        return best != null ? best : new Size(1280, 960);
    }

    // ------------------------------------------------------------------------------------------------------ running

    /** The preview's surface is ready (already at previewSize): open the camera with what is wanted. */
    void start(SurfaceHolder h, Want w) {
        if (camT == null) {
            camT = new HandlerThread("cam");
            camT.start();
            camH = new Handler(camT.getLooper());
            frameT = new HandlerThread("frames");
            frameT.start();
            frameH = new Handler(frameT.getLooper());
        }
        final Want ww = w.copy();
        camH.post(() -> {
            holder = h;
            preview = h.getSurface();
            want = ww;
            closed = false;
            open();
        });
    }

    /** A change of what is wanted. */
    void apply(Want w) {
        if (camH == null) return;
        final Want ww = w.copy();
        camH.post(() -> {
            Want old = want;
            want = ww;
            if (closed || device == null || configuring) return;       // picked up when the camera is ready
            if (session == null || !ww.sameSetup(running)) {
                bindTry = 0;
                fullTry = 0;
                openSession();
                return;
            }
            if (ww.focus == FOCUS_SWEEP && (old.focus != FOCUS_SWEEP || old.sweepRun != ww.sweepRun)) {
                sweepStep = -1;
                sweepAt = -1;
            }
            if (ww.focus != FOCUS_SWEEP) sweepAt = -1;
            if (ww.shutterNs != old.shutterNs) note("shutter", ww.shutterNs == 0 ? "the phone's own" : CamInfo.shutter(ww.shutterNs));
            request();
        });
    }

    void stop() {
        if (camH == null) return;
        final HandlerThread ct = camT, ft = frameT;
        camH.post(() -> {
            closed = true;
            closeAll();
            ct.quitSafely();
            ft.quitSafely();
        });
        camT = null;
        camH = null;
        frameT = null;
        frameH = null;
    }

    private void note(String what, String detail) {
        try {
            sink.event(what, detail);
        } catch (Throwable ignored) {
        }
    }

    private void closeAll() {
        try {
            if (session != null) session.close();
        } catch (Throwable ignored) {
        }
        session = null;
        try {
            if (device != null) device.close();
        } catch (Throwable ignored) {
        }
        device = null;
        try {
            if (reader != null) reader.close();
        } catch (Throwable ignored) {
        }
        reader = null;
    }

    @SuppressLint("MissingPermission")
    private void open() {
        try {
            cameraId = backCamera(ctx);
            if (cameraId == null) {
                sink.failed("this phone lists no back camera");
                return;
            }
            logical = cm.getCameraCharacteristics(cameraId);
            settable.clear();
            for (CaptureRequest.Key<?> k : logical.getAvailableCaptureRequestKeys()) settable.add(k.getName());
            settablePhys.clear();
            try {
                List<CaptureRequest.Key<?>> pk = logical.getAvailablePhysicalCameraRequestKeys();
                if (pk != null) for (CaptureRequest.Key<?> k : pk) settablePhys.add(k.getName());
            } catch (Throwable ignored) {
            }
            cm.openCamera(cameraId, new CameraDevice.StateCallback() {
                @Override
                public void onOpened(CameraDevice d) {
                    device = d;
                    if (closed) {
                        closeAll();
                        return;
                    }
                    bindTry = 0;
                fullTry = 0;
                    openSession();
                }

                @Override
                public void onDisconnected(CameraDevice d) {
                    note("camera-disconnected", "");
                    closeAll();
                    if (!closed) sink.failed("the camera was taken away (another app?)");
                }

                @Override
                public void onError(CameraDevice d, int error) {
                    note("camera-error", String.valueOf(error));
                    closeAll();
                    if (!closed) sink.failed("the camera reported error " + error);
                }
            }, camH);
        } catch (Throwable e) {
            sink.failed("the camera could not be opened: " + e);
        }
    }

    private static boolean has2(int[] a, int v) {
        return has(a, v);
    }

    private static boolean has(int[] a, int v) {
        if (a != null) for (int x : a) if (x == v) return true;
        return false;
    }

    private Size pictureSize(CameraCharacteristics c, boolean small) {
        StreamConfigurationMap m = c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
        Size[] ss = m == null ? null : m.getOutputSizes(ImageFormat.YUV_420_888);
        Size best = null;
        if (ss != null) {
            long cap = small ? 2100L * 1600 : 13500000L;
            for (int pass = 0; pass < 2 && best == null; pass++) {
                for (Size s : ss) {
                    long a = (long) s.getWidth() * s.getHeight();
                    if (a > cap) continue;
                    if (pass == 0 && s.getWidth() * 3 != s.getHeight() * 4) continue;       // 4:3 first: the whole sensor
                    try {
                        long d = m.getOutputMinFrameDuration(ImageFormat.YUV_420_888, s);
                        if (d > 45000000L) continue;                                        // slower than 22 a second
                    } catch (Throwable ignored) {
                    }
                    if (best == null || a > (long) best.getWidth() * best.getHeight()) best = s;
                }
            }
        }
        return best != null ? best : new Size(1920, 1440);
    }

    /** The full sensor's raw 10-bit picture, the largest listed; null where the phone gives an app none. */
    private Size fullSize() {
        if (Build.VERSION.SDK_INT < 31) return null;
        Size best = null;
        try {
            StreamConfigurationMap mm = logical.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP_MAXIMUM_RESOLUTION);
            if (mm == null) return null;
            Size[][] lists = {mm.getOutputSizes(ImageFormat.RAW10), mm.getHighResolutionOutputSizes(ImageFormat.RAW10)};
            for (Size[] ss : lists) {
                if (ss == null) continue;
                for (Size s : ss) if (best == null || (long) s.getWidth() * s.getHeight() > (long) best.getWidth() * best.getHeight()) best = s;
            }
        } catch (Throwable ignored) {
        }
        return best;
    }

    private boolean regionRefused;

    /** The distance the phone's own autofocus last reported, diopters (under 0: none yet). Not changed while the lens is set by hand. */
    float focusSeen() {
        return lastFocus;
    }

    /** Full-sensor mode: copy the next raw picture whole and hand it to the sink (when nobody holds the one before). */
    void wantHold() {
        holdAsked = true;
    }

    /** ...the next one whatever its smear (a frame kept for the file). */
    void wantHoldAnyway() {
        holdForce = true;
        holdAsked = true;
    }

    /** From the stats thread, every frame: false while the picture moves too far during its exposure to be read. */
    void holdOk(boolean ok) {
        holdOk = ok;
    }

    /**
     * With a fixed shutter: let the phone's own exposure run for a moment and take its measure of the light afresh
     * (the fixed shutter's sensitivity starts from it). Called while a test counts down - the phone is aimed by then;
     * the measure from when the screen opened may have been of the floor.
     */
    void meter(final int ms) {
        final Handler h = camH;
        if (h == null) return;
        h.post(() -> {
            if (closed || session == null || want.shutterNs <= 0) return;
            autoUntilMs = android.os.SystemClock.elapsedRealtime() + ms;
            note("metering", "the phone's own exposure for " + ms + " ms");
            request();
            h.postDelayed(() -> {
                if (!closed && session != null) request();
            }, ms + 30);
        });
    }

    /** ISO x seconds the phone's own exposure last settled on for this scene (-1: not yet). */
    double lightNow() {
        return lightSeen;
    }

    /** The sensitivity of the last frame the camera reported (-1 before the first). */
    int lastIso() {
        return lastIso;
    }

    Raw.Tone tone() {
        return tone;
    }

    private void openSession() {
        final Handler fh = frameH;
        final Handler h = camH;
        if (closed || fh == null || h == null || device == null) return;
        configuring = true;
        try {
            if (session != null) {
                try {
                    session.close();
                } catch (Throwable ignored) {
                }
                session = null;
            }
            if (reader != null) {
                final ImageReader old = reader;
                reader = null;
                fh.post(() -> {
                    try {
                        old.close();
                    } catch (Throwable ignored) {
                    }
                });
            }
            final Want w = want.copy();
            final boolean full = w.full;
            final String lens = full || bindTry >= 2 ? null : w.lens;
            final boolean bindPreview = lens != null && bindTry == 0;
            final boolean screen = !(full && fullTry > 0);
            CameraCharacteristics c = logical;
            if (lens != null) {
                try {
                    c = cm.getCameraCharacteristics(lens);
                } catch (Throwable e) {
                    note("lens-unknown", lens + ": " + e);
                }
            }
            active = c;
            final Size ps = full ? fullSize() : pictureSize(c, w.small);
            if (ps == null) {
                configuring = false;
                sink.failed("this phone gives an app no full-sensor picture");
                return;
            }
            final Size pv = previewSize(ctx);
            if (full) {
                reader = ImageReader.newInstance(ps.getWidth(), ps.getHeight(), ImageFormat.RAW10, 2);
                reader.setOnImageAvailableListener(this::onRaw, fh);
            } else {
                reader = ImageReader.newInstance(ps.getWidth(), ps.getHeight(), ImageFormat.YUV_420_888, 3);
                reader.setOnImageAvailableListener(this::onImage, fh);
            }
            List<OutputConfiguration> outs = new ArrayList<>();
            OutputConfiguration o1 = new OutputConfiguration(preview), o2 = new OutputConfiguration(reader.getSurface());
            if (lens != null) {
                if (bindPreview) o1.setPhysicalCameraId(lens);
                o2.setPhysicalCameraId(lens);
            }
            if (full && Build.VERSION.SDK_INT >= 31) {      // both pictures are used with the sensor in its full-size mode
                o1.addSensorPixelModeUsed(android.hardware.camera2.CameraMetadata.SENSOR_PIXEL_MODE_MAXIMUM_RESOLUTION);
                o2.addSensorPixelModeUsed(android.hardware.camera2.CameraMetadata.SENSOR_PIXEL_MODE_MAXIMUM_RESOLUTION);
            }
            if (screen) outs.add(o1);
            outs.add(o2);
            SessionConfiguration sc = new SessionConfiguration(SessionConfiguration.SESSION_REGULAR, outs, h::post, new CameraCaptureSession.StateCallback() {
                @Override
                public void onConfigured(CameraCaptureSession s) {
                    configuring = false;
                    if (closed || device == null) return;
                    session = s;
                    running = w;
                    bound = lens != null;
                    Info i = new Info();
                    i.want = w;
                    i.cameraId = cameraId;
                    i.lens = w.lens;
                    i.bound = bound;
                    i.full = full;
                    i.fullW = full ? ps.getWidth() : 0;
                    i.fullH = full ? ps.getHeight() : 0;
                    i.w = full ? ps.getWidth() / 2 : ps.getWidth();
                    i.h = full ? ps.getHeight() / 2 : ps.getHeight();
                    i.screen = screen;
                    screenOn = screen;
                    i.previewW = pv.getWidth();
                    i.previewH = pv.getHeight();
                    Integer so = logical.get(CameraCharacteristics.SENSOR_ORIENTATION);
                    i.sensorOrientation = so == null ? 90 : so;
                    float[] f = active.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS);
                    i.focalMm = f != null && f.length > 0 ? f[0] : 0;
                    android.util.SizeF sz = active.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE);
                    i.sensorWmm = sz == null ? 0 : Math.max(sz.getWidth(), sz.getHeight());
                    if (full) {
                        try {
                            float[] ic = Build.VERSION.SDK_INT >= 31 ? active.get(CameraCharacteristics.LENS_INTRINSIC_CALIBRATION_MAXIMUM_RESOLUTION) : null;
                            if (ic != null && ic.length > 0 && ic[0] > 0) i.fxFull = ic[0];
                            else {
                                ic = active.get(CameraCharacteristics.LENS_INTRINSIC_CALIBRATION);
                                android.util.Size pa = active.get(CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE);
                                if (ic != null && ic.length > 0 && ic[0] > 0 && pa != null && pa.getWidth() > 0) i.fxFull = ic[0] * Math.max(ps.getWidth(), ps.getHeight()) / Math.max(pa.getWidth(), pa.getHeight());
                            }
                        } catch (Throwable ignored) {
                        }
                    }
                    Float mf = active.get(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE);
                    i.minFocusDiopters = mf == null ? 0 : mf;
                    Integer ts = logical.get(CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE);
                    i.realtimeClock = ts != null && ts == CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE_REALTIME;
                    i.iso = active.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE);
                    i.exposure = active.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE);
                    if (Build.VERSION.SDK_INT >= 30) i.zoomRange = logical.get(CameraCharacteristics.CONTROL_ZOOM_RATIO_RANGE);
                    i.previewBound = bindPreview;
                    if (w.lens != null && !bound) i.note = "the phone refused a picture bound to lens " + w.lens + ": the combined camera is used, zoomed to that lens";
                    else if (bound && !bindPreview) i.note = "what is READ comes from lens " + lens + " alone; the screen shows the phone's own view (it refused to bind both)";
                    if (full && !screen) i.note = "full sensor: the phone gives no picture for the screen in this mode - the screen stays dark, the recording works";
                    info = i;
                    tone = null;
                    light = -1;
                    autoLight = -1;
                    lightSeen = -1;
                    refMean = -1;
                    autoFrames = 0;
                    askedIso = -1;
                    sweepStep = -1;
                    sweepAt = -1;
                    note("camera", "camera " + cameraId + (bound ? " lens " + lens : "") + (full ? " FULL SENSOR raw " + i.fullW + "x" + i.fullH + ", read as " : " ") + i.w + "x" + i.h + " preview " + i.previewW + "x" + i.previewH + (i.note.isEmpty() ? "" : " (" + i.note + ")"));
                    sink.opened(i);
                    if (!want.sameSetup(w)) {            // the lens or size wanted changed meanwhile
                        bindTry = 0;
                fullTry = 0;
                        openSession();
                        return;
                    }
                    request();
                }

                @Override
                public void onConfigureFailed(CameraCaptureSession s) {
                    configuring = false;
                    note("camera-setup-refused", full ? "full sensor " + ps.getWidth() + "x" + ps.getHeight() + (screen ? " with the screen's picture" : " alone") : lens != null ? "bound to lens " + lens + (bindPreview ? " (screen and read picture)" : " (read picture only)") : "combined camera");
                    if (full && fullTry == 0) {
                        fullTry = 1;
                        openSession();
                    } else if (lens != null && bindTry < 2) {
                        bindTry++;
                        openSession();
                    } else sink.failed(full ? "the camera refused its full-sensor picture" : "the camera refused the picture sizes asked for");
                }
            });
            device.createCaptureSession(sc);
        } catch (Throwable e) {
            configuring = false;
            note("camera-setup-failed", String.valueOf(e));
            if (want.full && fullTry == 0) {
                fullTry = 1;
                openSession();
            } else if (!want.full && want.lens != null && bindTry < 2) {
                bindTry++;
                openSession();
            } else sink.failed("the camera could not be set up: " + e);
        }
    }

    // ------------------------------------------------------------------------------------------------- the request

    private <T> void set(CaptureRequest.Builder b, CaptureRequest.Key<T> k, T v) {
        try {
            if (settable.contains(k.getName())) b.set(k, v);
            if (physKeys && settablePhys.contains(k.getName())) b.setPhysicalCameraKey(k, v, running.lens);
        } catch (Throwable e) {
            note("setting-refused", k.getName() + ": " + e);
        }
    }

    /** (Re)issues the repeating request from what is wanted and from where the loops stand. */
    private void request() {
        if (device == null || session == null || closed) return;
        try {
            Want w = want;
            CaptureRequest.Builder b = null;
            physKeys = false;
            if (bound && running.lens != null && !settablePhys.isEmpty()) {     // settings that can be given to the bound lens itself
                try {
                    b = device.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW, Collections.singleton(running.lens));
                    physKeys = true;
                } catch (Throwable ignored) {
                }
            }
            if (b == null) b = device.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
            if (screenOn) b.addTarget(preview);
            b.addTarget(reader.getSurface());
            if (running.full && Build.VERSION.SDK_INT >= 31) set(b, CaptureRequest.SENSOR_PIXEL_MODE, CaptureRequest.SENSOR_PIXEL_MODE_MAXIMUM_RESOLUTION);
            set(b, CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO);
            set(b, CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE, CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE_OFF);

            // zoom: as asked; a lens that could not be bound is reached by its zoom
            float zoom = running.full ? 1f : w.zoom;
            if (!running.full && w.lens != null && !bound) {
                for (CamInfo.Lens l : physicalLenses(ctx)) if (l.id.equals(w.lens)) zoom = Math.max(zoom, zoomOf(ctx, l));
            }
            if (Build.VERSION.SDK_INT >= 30) {
                Range<Float> zr = logical.get(CameraCharacteristics.CONTROL_ZOOM_RATIO_RANGE);
                if (zr != null) set(b, CaptureRequest.CONTROL_ZOOM_RATIO, Math.max(zr.getLower(), Math.min(zr.getUpper(), zoom)));
            }

            // exposure
            Range<Long> er = active.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE);
            Range<Integer> ir = active.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE);
            // a fixed shutter starts only once the phone's own exposure has been seen for a moment: its brightness is the aim
            boolean can = er != null && ir != null && has(logical.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_MODES), CaptureRequest.CONTROL_AE_MODE_OFF);
            if (w.shutterNs > 0 && !can && !noManual) {
                noManual = true;
                note("shutter-impossible", "this camera does not let an app set the shutter");
            }
            boolean manual = w.shutterNs > 0 && can && light > 0 && refMean > 0 && autoFrames >= WARM_FRAMES && android.os.SystemClock.elapsedRealtime() >= autoUntilMs;
            if (manual) {
                long exp = Math.max(er.getLower(), Math.min(er.getUpper(), w.shutterNs));
                double need = light / (exp / 1e9);
                Range<Integer> br = active.get(CameraCharacteristics.CONTROL_POST_RAW_SENSITIVITY_BOOST_RANGE);
                int iso = (int) Math.max(ir.getLower(), Math.min(ir.getUpper(), Math.round(need)));
                int boost = 100;
                if (br != null && need > iso) boost = (int) Math.max(br.getLower(), Math.min(br.getUpper(), Math.round(need / iso * 100)));
                atMax = need > iso * (boost / 100.0) * 1.05;
                askedIso = iso;
                askedBoost = boost;
                set(b, CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_OFF);
                set(b, CaptureRequest.SENSOR_EXPOSURE_TIME, exp);
                set(b, CaptureRequest.SENSOR_SENSITIVITY, iso);
                set(b, CaptureRequest.SENSOR_FRAME_DURATION, Math.max(exp, running.full ? 41666667L : 33333333L));
                if (br != null) set(b, CaptureRequest.CONTROL_POST_RAW_SENSITIVITY_BOOST, boost);
            } else {
                askedIso = -1;
                set(b, CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_ON);
                Range<Integer>[] fr = logical.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES);
                Range<Integer> pick = null;
                if (fr != null) {
                    for (Range<Integer> r : fr) {
                        if (r.getUpper() != 30) continue;
                        if (pick == null || r.getLower() < pick.getLower()) pick = r;
                    }
                }
                if (pick != null) set(b, CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, pick);
            }

            // focus
            int[] af = logical.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES);
            Float mf = active.get(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE);
            boolean canSet = mf != null && mf > 0 && has(af, CaptureRequest.CONTROL_AF_MODE_OFF);
            float at = -1;
            if (canSet) {
                if (w.focus == FOCUS_HOLD) at = lastFocus >= 0 ? lastFocus : -1;
                else if (w.focus == FOCUS_AT) at = Math.max(0, Math.min(mf, w.focusDiopters));
                else if (w.focus == FOCUS_SWEEP) at = sweepAt;
            }
            if (at >= 0 && w.focus == FOCUS_AT) {
                if (askedFocus < 0 || Math.abs(askedFocus - at) > 0.015f) {
                    focusAskedMs = SystemClock.elapsedRealtime();
                    lensThere = 0;
                }
                askedFocus = at;
            } else {
                if (askedFocus >= 0 && at < 0) {            // the phone's own focus has the lens again: it has to find its distance first
                    focusFreedMs = SystemClock.elapsedRealtime();
                    focusBack = 0;
                }
                askedFocus = -1;
            }
            if (at >= 0) {
                set(b, CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_OFF);
                set(b, CaptureRequest.LENS_FOCUS_DISTANCE, at);
            } else if (has(af, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE)) {
                set(b, CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE);
            } else if (has(af, CaptureRequest.CONTROL_AF_MODE_AUTO)) {
                set(b, CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_AUTO);
            }
            // where the phone's autofocus is to look (full-sensor mode: the raw picture's dots are the sensor's own)
            if (at < 0 && w.afRegion != null && w.afRegion.length == 4 && running.full) {
                try {
                    Integer maxAf = logical.get(CameraCharacteristics.CONTROL_MAX_REGIONS_AF);
                    android.graphics.Rect aa = Build.VERSION.SDK_INT >= 31 ? logical.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE_MAXIMUM_RESOLUTION) : null;
                    if (aa == null) aa = logical.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE);
                    if (maxAf != null && maxAf >= 1 && aa != null) {
                        int x0 = Math.max(0, Math.min(aa.width() - 2, w.afRegion[0] - aa.left)), y0 = Math.max(0, Math.min(aa.height() - 2, w.afRegion[1] - aa.top));
                        int x1 = Math.max(x0 + 1, Math.min(aa.width() - 1, w.afRegion[2] - aa.left)), y1 = Math.max(y0 + 1, Math.min(aa.height() - 1, w.afRegion[3] - aa.top));
                        set(b, CaptureRequest.CONTROL_AF_REGIONS, new android.hardware.camera2.params.MeteringRectangle[]{
                                new android.hardware.camera2.params.MeteringRectangle(x0, y0, x1 - x0, y1 - y0, android.hardware.camera2.params.MeteringRectangle.METERING_WEIGHT_MAX)});
                    } else if (!regionRefused) {
                        regionRefused = true;
                        note("focus-region-impossible", "this camera takes " + maxAf + " focus regions");
                    }
                } catch (Throwable e) {
                    if (!regionRefused) {
                        regionRefused = true;
                        note("focus-region-impossible", String.valueOf(e));
                    }
                }
            }

            // the lamp
            Boolean flash = logical.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
            if (flash != null && flash) set(b, CaptureRequest.FLASH_MODE, w.lamp ? CaptureRequest.FLASH_MODE_TORCH : CaptureRequest.FLASH_MODE_OFF);

            // the phone's own clean-up of the picture
            if (w.minimal) {
                int[] nr = logical.get(CameraCharacteristics.NOISE_REDUCTION_AVAILABLE_NOISE_REDUCTION_MODES);
                if (has(nr, CaptureRequest.NOISE_REDUCTION_MODE_MINIMAL)) set(b, CaptureRequest.NOISE_REDUCTION_MODE, CaptureRequest.NOISE_REDUCTION_MODE_MINIMAL);
                else if (has(nr, CaptureRequest.NOISE_REDUCTION_MODE_OFF)) set(b, CaptureRequest.NOISE_REDUCTION_MODE, CaptureRequest.NOISE_REDUCTION_MODE_OFF);
                int[] ed = logical.get(CameraCharacteristics.EDGE_AVAILABLE_EDGE_MODES);
                if (has(ed, CaptureRequest.EDGE_MODE_OFF)) set(b, CaptureRequest.EDGE_MODE, CaptureRequest.EDGE_MODE_OFF);
            }

            // the lens stabilizer on, and its movement reported with each frame
            if (has(active.get(CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION), CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE_ON))
                set(b, CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE, CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE_ON);
            if (has(logical.get(CameraCharacteristics.STATISTICS_INFO_AVAILABLE_OIS_DATA_MODES), CaptureRequest.STATISTICS_OIS_DATA_MODE_ON))
                set(b, CaptureRequest.STATISTICS_OIS_DATA_MODE, CaptureRequest.STATISTICS_OIS_DATA_MODE_ON);

            // the lens's shading map with every frame's report: what flattens a raw picture's brightness and colour across the field
            if (has2(logical.get(CameraCharacteristics.STATISTICS_INFO_AVAILABLE_LENS_SHADING_MAP_MODES), CaptureRequest.STATISTICS_LENS_SHADING_MAP_MODE_ON))
                set(b, CaptureRequest.STATISTICS_LENS_SHADING_MAP_MODE, CaptureRequest.STATISTICS_LENS_SHADING_MAP_MODE_ON);

            session.setRepeatingRequest(b.build(), capture, null);
            if (w.focus == FOCUS_SWEEP && sweepStep < 0) startSweep();
        } catch (CameraAccessException | IllegalStateException | IllegalArgumentException e) {
            note("request-failed", String.valueOf(e));
        }
    }

    private int failures;
    private final CameraCaptureSession.CaptureCallback capture = new CameraCaptureSession.CaptureCallback() {
        @Override
        public void onCaptureCompleted(CameraCaptureSession s, CaptureRequest req, TotalCaptureResult r) {
            CaptureResult phys = null;
            try {
                Map<String, CaptureResult> m = r.getPhysicalCameraResults();
                if (m != null && !m.isEmpty()) {
                    phys = running != null && running.lens != null ? m.get(running.lens) : null;
                    if (phys == null) phys = m.values().iterator().next();
                }
            } catch (Throwable ignored) {
            }
            CaptureResult src = phys != null ? phys : r;
            Long exp = src.get(CaptureResult.SENSOR_EXPOSURE_TIME);
            Integer iso = src.get(CaptureResult.SENSOR_SENSITIVITY);
            Integer boost = src.get(CaptureResult.CONTROL_POST_RAW_SENSITIVITY_BOOST);
            Float fd = src.get(CaptureResult.LENS_FOCUS_DISTANCE);
            if (exp != null) lastExpNs = exp;
            if (iso != null) lastIso = iso;
            if (running != null && running.full) {             // what the raw picture's grey needs: its black level and the camera's white balance
                try {
                    float[] bl = r.get(CaptureResult.SENSOR_DYNAMIC_BLACK_LEVEL);
                    Integer wl = r.get(CaptureResult.SENSOR_DYNAMIC_WHITE_LEVEL);
                    if (bl != null && bl.length > 0) {
                        float m = 0;
                        for (float x : bl) m += x / bl.length;
                        if (wl != null && wl > 0 && wl != 1023) m = m * 1023f / wl;
                        if (m >= 1 && m < 400) black10 = Math.round(m);
                    }
                    android.hardware.camera2.params.RggbChannelVector g = r.get(CaptureResult.COLOR_CORRECTION_GAINS);
                    if (g != null && g.getGreenEven() > 0) {
                        float ge = (g.getGreenEven() + g.getGreenOdd()) / 2;
                        awbR = g.getRed() / ge;
                        awbB = g.getBlue() / ge;
                    }
                } catch (Throwable ignored) {
                }
            }
            lastBoost = boost == null ? 100 : boost;
            Integer afMode = r.get(CaptureResult.CONTROL_AF_MODE);
            if (fd != null && (afMode == null || afMode != CaptureResult.CONTROL_AF_MODE_OFF)) lastFocus = fd;
            float sent = askedFocus;
            Integer ls = src.get(CaptureResult.LENS_STATE);
            if (sent >= 0) {
                // the lens's own steps are 0.042 diopter: within 0.03 of what was asked, and at rest
                boolean there = fd != null && Math.abs(fd - sent) < 0.03f && (ls == null || ls == CaptureResult.LENS_STATE_STATIONARY) && afMode != null && afMode == CaptureResult.CONTROL_AF_MODE_OFF;
                lensThere = there ? Math.min(10, lensThere + 1) : 0;
            } else if (focusBack < 10) {
                Integer afs = r.get(CaptureResult.CONTROL_AF_STATE);
                boolean back = afMode != null && afMode != CaptureResult.CONTROL_AF_MODE_OFF && afs != null && (afs == CaptureResult.CONTROL_AF_STATE_PASSIVE_FOCUSED || afs == CaptureResult.CONTROL_AF_STATE_FOCUSED_LOCKED) && (ls == null || ls == CaptureResult.LENS_STATE_STATIONARY);
                focusBack = back ? focusBack + 1 : 0;
            }
            Integer ae = r.get(CaptureResult.CONTROL_AE_MODE);
            if (exp != null && iso != null && ae != null && ae != CaptureResult.CONTROL_AE_MODE_OFF) {
                Integer st = r.get(CaptureResult.CONTROL_AE_STATE);
                if (st == null || st == CaptureResult.CONTROL_AE_STATE_CONVERGED || st == CaptureResult.CONTROL_AE_STATE_LOCKED || light < 0) {
                    light = iso * (lastBoost / 100.0) * (exp / 1e9);
                    autoLight = light;
                    lightSeen = light;
                }
            }
            try {
                sink.result(r, phys);
            } catch (Throwable ignored) {
            }
        }

        @Override
        public void onCaptureFailed(CameraCaptureSession s, CaptureRequest req, CaptureFailure f) {
            if (++failures <= 5 || failures % 50 == 0) note("frame-failed", "reason " + f.getReason() + " (" + failures + " so far)");
        }
    };

    // ---------------------------------------------------------------------------------------------- the two loops

    /** From the stats thread: one frame's mean brightness and sharpness, with the focus position it was taken at. */
    void measured(final int mean, final int sharp, final float focusDiopters, final boolean autoExposure) {
        Handler h = camH;
        if (h == null) return;
        h.post(() -> {
            if (closed || session == null) return;
            if (sweepStep >= 0 && sweepBest != null && focusDiopters >= 0 && info != null && info.minFocusDiopters > 0) {
                int k = Math.round(focusDiopters / info.minFocusDiopters * (sweepSteps - 1));
                if (k >= 0 && k < sweepSteps && sharp > sweepBest[k]) sweepBest[k] = sharp;
            }
            if (autoExposure) {
                refMean = refMean < 0 ? mean : (refMean * 7 + mean) / 8;
                autoFrames++;
                if (want.shutterNs > 0 && askedIso < 0 && !noManual && autoFrames >= WARM_FRAMES && light > 0 && refMean > 0 && android.os.SystemClock.elapsedRealtime() >= autoUntilMs) request();    // now the fixed shutter can start
                return;
            }
            if (want.shutterNs <= 0 || refMean <= 0 || light <= 0 || mean <= 0) return;
            if (running != null && running.full) return;       // the full sensor's exposure goes by the raw picture's white (whiteServo)
            long now = android.os.SystemClock.elapsedRealtime();
            if (now - lastLoopMs < 300) return;
            // only judge frames taken with what was asked for
            if (askedIso > 0 && lastIso > 0 && Math.abs(lastIso - askedIso) > askedIso * 0.08) return;
            double ratio = (double) refMean / mean;
            if (ratio > 0.93 && ratio < 1.07) return;
            if (ratio > 1 && atMax) return;                 // darker than wanted, and nothing left to give
            ratio = Math.max(0.5, Math.min(2.0, ratio));
            light *= Math.pow(ratio, 0.6);
            if (autoLight > 0) light = Math.max(autoLight / 4, Math.min(autoLight * 4, light));
            lastLoopMs = now;
            request();
        });
    }

    /**
     * Full-sensor mode with a fixed shutter: the sensitivity follows the RAW picture's white level (frames thread ->
     * camera thread). The grey picture cannot be used for it there: it is made from the raw one by dividing by that very
     * white (Raw), so its mean says nothing of the exposure - a6's loop went by it and ran away, to a quarter of the
     * light wanted in one test (white 124 of 959, the 1/250 step dark) and four times in another (white 959: blown).
     * White on a raw picture the phone's own exposure took reads 430-600. Down quickly when it nears the top, up
     * slowly when it is low and there is enough bright in view to judge by; never under a third of, nor more than 1.6
     * times, what the phone's own exposure last asked for (it is asked afresh while a test counts down: meter()).
     */
    private void whiteServo(final float white, final int cells) {
        Handler h = camH;
        if (h == null || askedIso <= 0) return;
        h.post(() -> {
            if (closed || session == null || running == null || !running.full || want.shutterNs <= 0 || askedIso <= 0 || light <= 0) return;
            long now = android.os.SystemClock.elapsedRealtime();
            if (now - lastLoopMs < 240) return;
            if (lastIso > 0 && Math.abs(lastIso - askedIso) > askedIso * 0.08) return;      // not yet a frame taken with what was asked
            double f = white > 780 ? 0.7 : white > 660 ? 0.87 : white < 340 && cells >= 1500 && !atMax ? 1.07 : 1;
            if (f == 1) return;
            double was = light;
            light *= f;
            if (autoLight > 0) light = Math.max(autoLight / 3, Math.min(autoLight * 1.6, light));
            if (light == was) return;
            lastLoopMs = now;
            request();
        });
    }

    private final Runnable sweepTick = this::stepSweep;

    private void startSweep() {
        Handler hh = camH;
        if (hh != null) hh.removeCallbacks(sweepTick);
        if (info == null || info.minFocusDiopters <= 0) {
            note("sweep-impossible", "this lens has a fixed focus");
            return;
        }
        sweepSteps = 25;
        sweepStepMs = 300;
        sweepBest = new float[sweepSteps];
        sweepStep = 0;
        note("sweep-start", sweepSteps + " positions from far (0) to the nearest (" + info.minFocusDiopters + " diopters = " + Math.round(1000 / info.minFocusDiopters) + " mm), " + sweepStepMs + " ms each");
        stepSweep();
    }

    private void stepSweep() {
        if (closed || session == null || want.focus != FOCUS_SWEEP || sweepStep < 0) return;
        if (sweepStep >= sweepSteps) {
            int best = 0;
            for (int i = 1; i < sweepSteps; i++) if (sweepBest[i] > sweepBest[best]) best = i;
            sweepAt = info.minFocusDiopters * best / (sweepSteps - 1);
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < sweepSteps; i++) sb.append(i > 0 ? " " : "").append(Math.round(sweepBest[i]));
            note("sweep-done", String.format(Locale.US, "sharpest at %.3f diopters (%s); sharpness by position: %s", sweepAt, sweepAt > 0 ? Math.round(1000 / sweepAt) + " mm" : "far", sb));
            sweepStep = sweepSteps + 1;      // finished: hold the sharpest
            request();
            return;
        }
        sweepAt = info.minFocusDiopters * sweepStep / (sweepSteps - 1);
        note("sweep-step", sweepStep + " " + String.format(Locale.US, "%.3f", sweepAt));
        sweepStep++;
        request();
        Handler h = camH;
        if (h != null) h.postDelayed(sweepTick, sweepStepMs);
    }

    // ------------------------------------------------------------------------------------------------- the frames

    private int lost;

    private void onImage(ImageReader r) {
        Image img = null;
        try {
            img = r.acquireNextImage();
            if (img == null) return;
            long ts = img.getTimestamp();
            Image.Plane p = img.getPlanes()[0];
            ByteBuffer buf = p.getBuffer();
            int stride = p.getRowStride(), w = img.getWidth(), h = img.getHeight();
            int need = buf.remaining();
            Frame f = pool.take(Math.max(need, stride * h));
            final int n = frameN++;
            if (f != null) {
                buf.get(f.y, 0, need);
                f.w = w;
                f.h = h;
                f.stride = stride;
                f.ts = ts;
                f.n = n;
            }
            img.close();
            img = null;
            sink.image(ts, n, f);
        } catch (Throwable e) {
            if (++lost <= 3) note("frame-lost", String.valueOf(e));
        } finally {
            if (img != null) {
                try {
                    img.close();
                } catch (Throwable ignored) {
                }
            }
        }
    }

    /**
     * Full-sensor mode: a raw 10-bit picture of the whole sensor (8160 x 6128 on the Pixel 11 Pro). What goes down the
     * usual road (measures, the screen's numbers, Google's reader) is that picture with every 2 x 2 dots added up and
     * made grey (Raw.bin): the same 12 megapixels as the ordinary mode. The raw picture itself is copied whole when
     * wantHold() asked for one - for our own reader, which reads it at its full size, and for a kept frame.
     */
    private void onRaw(ImageReader r) {
        Image img = null;
        try {
            img = r.acquireLatestImage();
            if (img == null) return;
            long ts = img.getTimestamp();
            Image.Plane p = img.getPlanes()[0];
            ByteBuffer buf = p.getBuffer();
            final int stride = p.getRowStride(), w = img.getWidth(), h = img.getHeight();
            final int n = frameN++;
            int rowBytes = w * 5 / 4, ow = w / 2, oh = h / 2, have = buf.remaining();
            Raw.Tone t = tone;
            Integer cfa = logical == null ? null : logical.get(CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT);
            if (t == null) t = Raw.assumed(black10, cfa == null ? 2 : cfa, true, awbR, awbB);
            boolean take = holdAsked && hold.free() && have >= (h - 1) * stride + rowBytes;
            if (take && !holdOk && !holdForce) {             // smeared beyond reading: not worth the copy, nor the reader's time
                take = false;
                smearSkipped++;
            }
            if (take && (askedFocus >= 0 ? lensThere < 2 && SystemClock.elapsedRealtime() - focusAskedMs < LENS_WAIT_MS : focusBack < 2 && SystemClock.elapsedRealtime() - focusFreedMs < LENS_WAIT_MS)) {
                take = false;                               // the lens is still on its way - to where the app sent it, or back to where the phone's own focus wants it: the next frame
                lensSkipped++;
            }
            if (take || n % (askedIso > 0 ? 6 : 12) == 0 || !t.measured) {
                try {
                    t = Raw.measure(buf, w, h, stride, black10, awbR, awbB, t);
                } catch (Throwable e) {
                    if (++lost <= 3) note("tone-failed", String.valueOf(e));
                }
                tone = t;
                if (t.measured) whiteServo(t.white, t.cells);
            }
            if (take) {
                if (hold.buf == null || hold.buf.capacity() < have) hold.buf = ByteBuffer.allocateDirect(have);
                hold.buf.clear();
                buf.position(0);
                hold.buf.put(buf);
                hold.buf.flip();
                buf.position(0);
                hold.w = w;
                hold.h = h;
                hold.stride = stride;
                hold.have = have;
                hold.ts = ts;
                hold.n = n;
                hold.iso = lastIso;
                hold.expNs = lastExpNs;
                hold.tone = t;
                holdAsked = false;
                holdForce = false;
                hold.retain();
            }
            Frame f = pool.take(ow * oh);
            if (f != null) {
                if (rowA == null || rowA.length < rowBytes) {
                    rowA = new byte[rowBytes];
                    rowB = new byte[rowBytes];
                }
                Raw.bin(buf, have, w, h, stride, t, f.y, rowA, rowB);
                f.w = ow;
                f.h = oh;
                f.stride = ow;
                f.ts = ts;
                f.n = n;
            }
            img.close();
            img = null;
            sink.image(ts, n, f);
            if (take) {
                try {
                    sink.held(hold);
                } catch (Throwable e) {
                    hold.release();
                    note("hold-failed", String.valueOf(e));
                }
            }
        } catch (Throwable e) {
            if (++lost <= 3) note("frame-lost", String.valueOf(e));
        } finally {
            if (img != null) {
                try {
                    img.close();
                } catch (Throwable ignored) {
                }
            }
        }
    }

    /** What the bound lens (or the combined camera) says of itself: for the report. */
    CameraCharacteristics activeCharacteristics() {
        return active;
    }

    static String rect(Rect r) {
        return r == null ? "" : r.left + "," + r.top + " " + r.width() + "x" + r.height();
    }
}
