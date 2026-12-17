package io.github.driftcodedev.slabscanner;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.camera2.CaptureResult;
import android.hardware.camera2.TotalCaptureResult;
import android.hardware.camera2.params.OisSample;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.text.InputType;
import android.util.Pair;
import android.util.Size;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * The test screen (a1): the camera's picture on top, the test to run under it.
 *
 * A test: the card says where to hold the phone; Record counts down from 3 (the camera is already set as the test
 * wants), records for the test's length and stops; the file is saved in Downloads/SlabScanner and can be sent at once
 * or with all the others at the end. While nothing is recorded the camera runs and reads all the same, so the numbers
 * on the picture help to aim: the lens in use, the shutter and ISO, where the lens is focused, the sharpness, the
 * codes in the last frame read and the distance their size gives.
 *
 * Who does what: Cam drives the camera; every frame goes frames thread -> the stats thread (FrameStats, the light
 * loop's and the focus sweep's measure, the choice of frames kept losslessly) -> the reader threads (Readers) -> the
 * tally here. One line a frame is kept in TestRun, which also writes the file.
 *
 * a6, FULL-SENSOR MODE: the raw picture is read at its full size by OUR OWN reader (OurReader: the website's reader in
 * a web view nobody sees). The camera copies a raw picture whole whenever the reader is free for one (held()); the
 * reader's threads read it in pieces and frame() gets what they found - that tally is the number on the screen, and
 * everything it did goes into the test's file as ours.json. Google's reader is left out of this mode (it read nothing
 * in the four full-sensor tests of 2026-12-16). A raw picture kept for the file is one the reader read, so the build
 * machine can read the very same dots.
 */
public class TestActivity extends Activity implements Cam.Sink, Readers.Out, OurReader.Out, SurfaceHolder.Callback {
    private static final int IDLE = 0, COUNTDOWN = 1, RECORDING = 2, SAVING = 3;
    private static final String[] SHUTTER_NAMES = {"Auto", "1/60", "1/125", "1/250", "1/500", "1/1000", "1/2000"};
    private static final long[] SHUTTERS = {0, TestPlan.sh(60), TestPlan.sh(125), TestPlan.sh(250), TestPlan.sh(500), TestPlan.sh(1000), TestPlan.sh(2000)};
    private static final float[] ZOOMS = {1f, 2f, 3f, 5f, 10f};

    private final Handler ui = new Handler(Looper.getMainLooper());
    private volatile Cam cam;
    private Motion motion;
    private Readers readers;
    private final FrameStats stats = new FrameStats();
    private ExecutorService statsX, diskX;
    private final AtomicInteger statsPending = new AtomicInteger(), diskPending = new AtomicInteger();
    private ToneGenerator tone;

    private Cam.Want want = new Cam.Want();
    private volatile Cam.Info info;
    private List<CamInfo.Lens> lenses = new ArrayList<>();
    private final List<String> lensNames = new ArrayList<>();
    private List<TestPlan.Test> plan;
    private int testIdx;
    private volatile int state = IDLE;
    private volatile TestRun run;
    private volatile boolean recOn;
    private volatile int curStep = -1;
    private long[] keepAt = new long[0];
    private int keepIdx;
    private TestRun lastRun;
    private final ArrayList<Uri> lastUris = new ArrayList<>();
    /** A part of a test's file stays under this size, so it can be attached in a chat. */
    private static final long PART_BYTES = 26L * 1024 * 1024;
    private static final int OUR_THREADS = 4, PICK_PHOTO = 71;

    private final Object recLock = new Object();
    private final LinkedHashMap<Long, TestRun.Rec> recent = new LinkedHashMap<Long, TestRun.Rec>() {
        @Override
        protected boolean removeEldestEntry(Map.Entry<Long, TestRun.Rec> e) {
            return size() > 240;
        }
    };
    private volatile TestRun.Rec last;
    private volatile CaptureResult lastTotal, lastPhys;
    private volatile java.util.Map<String, CaptureResult.Key<?>> vendorKeys;
    private long lastDumpTs, lastViewTs;
    private volatile long clockOffset;          // arrival time minus the frame's stamp, smallest seen
    private volatile int patchX = -1, patchY = -1;
    private volatile float liveInches = -1;
    private volatile int liveFound, liveCerts, liveReadMs;
    private volatile char liveKind;
    private final AtomicInteger camFrames = new AtomicInteger(), readFrames = new AtomicInteger(), notTaken = new AtomicInteger();
    private float camFps, readFps, oursFps;
    private OurReader ours;
    private FrameLayout stage;
    private volatile boolean keepNextHold;
    private int smearAtStart, lensAtStart;
    private final AtomicInteger oursFrames = new AtomicInteger();
    private volatile int oursRight, oursOther, oursWholeMs = -1, oursPieceMs = -1, oursIso;
    private volatile boolean oursSmooth;
    private volatile float oursGrain = -1;
    private volatile int oursLevel;
    private volatile char oursRule = 'B';
    private volatile boolean oursSame = true;
    private volatile float codeLen;             // how long the codes last read were in the picture, dots of the full sensor (0: none read yet)
    // a test that runs AS THE SCANNER (Test.pilot): the scanner's own shutter logic, asked as often as the scanner asks it
    private final Pilot pilot = new Pilot();
    private volatile boolean pilotOn;
    private volatile long lastReadMs;
    private String pilotHint = "";
    private TextView hintLine;
    // a focus test (Test.focusSteps): how the focus is set in the step running
    private final FocusAim aim = new FocusAim();
    private volatile int focusMode = TestPlan.FOCUS_PHONE;
    private int regionNotes, handNotes;
    // ...the sweep (three distances by turns): the phone's own focus is looked at now and then (the anchor), the lens set from it
    private volatile long afSettledAt;          // cam thread: since when the phone's own focus has reported itself focused and at rest (0: it is not)
    private boolean sweepLook;
    private long sweepLookMs, sweepRunMs;
    private float sweepAt = -1;
    private int sweepTurn, sweepNotes;
    private int[] aimNoted;
    private long aimNotedMs;
    private String regionSeen = "";
    private volatile int[] oursCentre;          // the middle of the codes our reader last read, dots of the full sensor
    private long rateAt;
    private boolean resumed, surfaceReady, camOn;
    private Size pv;
    private String problem = "";
    private long recStartMs;
    private int countdown;

    // views
    private SurfaceView surface;
    private Overlay overlay;
    private TextView hud, big, title, what, setFor, result;
    private Button rec, prev, next, send, sendAll;
    private Seg segLens, segZoom, segShutter, segFocus, segLamp, segSize, segClean;
    private EditText distance, note;
    private LinearLayout switches;

    int dp(float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    // ---------------------------------------------------------------------------------------------------- the screen

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        plan = TestPlan.plan();
        try {
            lenses = Cam.physicalLenses(this);
            for (CamInfo.Lens l : lenses) {
                float z = Cam.zoomOf(this, l);
                lensNames.add((z < 0.8f ? String.format(Locale.US, "%.1fx", z) : Math.round(z) + "x") + " lens");
            }
        } catch (Throwable ignored) {
        }
        pv = Cam.previewSize(this);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(16, 18, 22));
        root.setFitsSystemWindows(true);

        int sw = getResources().getDisplayMetrics().widthPixels, sh = getResources().getDisplayMetrics().heightPixels;
        int stageH = Math.min(sw * 4 / 3, sh * 58 / 100), stageW = stageH * 3 / 4;
        stage = new FrameLayout(this);
        stage.setBackgroundColor(Color.BLACK);
        surface = new SurfaceView(this);
        surface.getHolder().setFixedSize(pv.getWidth(), pv.getHeight());
        surface.getHolder().addCallback(this);
        stage.addView(surface, new FrameLayout.LayoutParams(stageW, stageH, Gravity.CENTER_HORIZONTAL));
        overlay = new Overlay(this);
        stage.addView(overlay, new FrameLayout.LayoutParams(stageW, stageH, Gravity.CENTER_HORIZONTAL));
        hud = text(11, Color.WHITE);
        hud.setTypeface(Typeface.MONOSPACE);
        hud.setBackgroundColor(Color.argb(120, 0, 0, 0));
        hud.setPadding(dp(6), dp(4), dp(6), dp(4));
        stage.addView(hud, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP));
        big = text(30, Color.WHITE);
        big.setTypeface(Typeface.DEFAULT_BOLD);
        big.setShadowLayer(8, 0, 0, Color.BLACK);
        big.setGravity(Gravity.CENTER);
        stage.addView(big, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        hintLine = text(15, Color.rgb(20, 20, 20));         // the scanner's yellow line, in a test that runs as the scanner
        hintLine.setTypeface(Typeface.DEFAULT_BOLD);
        hintLine.setBackgroundColor(Color.rgb(255, 214, 80));
        hintLine.setPadding(dp(12), dp(8), dp(12), dp(8));
        hintLine.setVisibility(View.GONE);
        stage.addView(hintLine, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM));
        root.addView(stage, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, stageH));

        ScrollView scroll = new ScrollView(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(12), dp(8), dp(12), dp(28));
        scroll.addView(col);
        root.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        LinearLayout head = row();
        prev = small("◀");
        prev.setOnClickListener(v -> pick(testIdx - 1));
        next = small("▶");
        next.setOnClickListener(v -> pick(testIdx + 1));
        title = text(16, Color.WHITE);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        head.addView(prev, new LinearLayout.LayoutParams(dp(48), dp(40)));
        head.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        head.addView(next, new LinearLayout.LayoutParams(dp(48), dp(40)));
        col.addView(head);

        what = text(14, Color.rgb(222, 226, 232));
        what.setPadding(0, dp(4), 0, dp(4));
        col.addView(what);
        setFor = text(12, Color.rgb(140, 190, 255));
        setFor.setPadding(0, 0, 0, dp(8));
        col.addView(setFor);

        rec = new Button(this);
        rec.setAllCaps(false);
        rec.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        rec.setTextColor(Color.WHITE);
        rec.setOnClickListener(v -> tapRecord());
        col.addView(rec, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(54)));

        result = text(13, Color.rgb(200, 230, 200));
        result.setPadding(0, dp(8), 0, dp(4));
        result.setTextIsSelectable(true);
        col.addView(result);

        LinearLayout sends = row();
        send = small("Send this test");
        send.setOnClickListener(v -> {
            if (lastUris.size() == 1) Share.send(this, lastUris.get(0), "application/zip", "Send the test data");
            else if (lastUris.size() > 1) Share.sendMany(this, new ArrayList<>(lastUris), "application/zip", "Send the test data");
        });
        sendAll = small("Send all test files");
        sendAll.setOnClickListener(v -> sendAllFiles());
        sends.addView(send, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        lp.leftMargin = dp(8);
        sends.addView(sendAll, lp);
        col.addView(sends);
        Button forget = small("Start a new list of test files");
        forget.setOnClickListener(v -> {
            prefs().edit().remove("files").apply();
            refreshSend();
            Toast.makeText(this, "The files stay in Downloads/SlabScanner; the list to send is empty again", Toast.LENGTH_LONG).show();
        });
        col.addView(forget);
        Button photo = small("Add a Camera photo to the files (full size)");
        photo.setOnClickListener(v -> {
            if (state != IDLE) return;
            try {
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"), PICK_PHOTO);
            } catch (Throwable e) {
                Toast.makeText(this, "The phone's picker could not be opened: " + e, Toast.LENGTH_LONG).show();
            }
        });
        col.addView(photo);
        TextView ph = text(12, Color.rgb(140, 146, 156));
        ph.setText("A photo attached in a chat is shrunk on the way. This packs the photo you pick, untouched, into a file like the tests' files, and adds it to the list to send.");
        ph.setPadding(0, 0, 0, dp(4));
        col.addView(ph);

        LinearLayout meas = row();
        meas.setPadding(0, dp(10), 0, 0);
        distance = edit("Distance measured, inches", InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        note = edit("Note (light, glass, what you did)", InputType.TYPE_CLASS_TEXT);
        meas.addView(distance, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 2));
        meas.addView(note, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 3));
        col.addView(meas);

        TextView sh2 = text(13, Color.rgb(170, 176, 186));
        sh2.setText("The switches (a test sets them itself; they are yours in “Your choice”)");
        sh2.setPadding(0, dp(14), 0, dp(4));
        col.addView(sh2);
        switches = new LinearLayout(this);
        switches.setOrientation(LinearLayout.VERTICAL);
        col.addView(switches);
        List<String> ln = new ArrayList<>();
        ln.add("Auto");
        ln.addAll(lensNames);
        segLens = seg("Lens", ln.toArray(new String[0]), i -> {
            want.lens = i == 0 ? null : lenses.get(i - 1).id;
            changed();
        });
        segZoom = seg("Zoom", new String[]{"1x", "2x", "3x", "5x", "10x"}, i -> {
            want.zoom = ZOOMS[i];
            changed();
        });
        segShutter = seg("Shutter", SHUTTER_NAMES, i -> {
            want.shutterNs = SHUTTERS[i];
            changed();
        });
        segFocus = seg("Focus", new String[]{"Auto", "Hold", "Sweep"}, i -> {
            want.focus = i == 0 ? Cam.FOCUS_AUTO : i == 1 ? Cam.FOCUS_HOLD : Cam.FOCUS_SWEEP;
            if (i == 2) want.sweepRun++;
            changed();
        });
        segLamp = seg("Lamp", new String[]{"Off", "On"}, i -> {
            want.lamp = i == 1;
            changed();
        });
        segSize = seg("Picture", new String[]{"12 MP", "3 MP", "50 MP raw"}, i -> {
            want.small = i == 1;
            want.full = i == 2;
            changed();
        });
        segClean = seg("Clean-up", new String[]{"The phone's", "The least"}, i -> {
            want.minimal = i == 1;
            changed();
        });
        TextView help = text(12, Color.rgb(140, 146, 156));
        help.setText("Lens “Auto”: the phone picks the lens for the zoom. A named lens: the picture comes from that lens alone. Clean-up: how much the phone smooths and sharpens the picture itself. Hold: the focus stays where it is. Sweep: the focus runs from far to near once, then stays at the sharpest place.");
        help.setPadding(0, dp(8), 0, 0);
        col.addView(help);

        boolean anyFree = false;
        for (TestPlan.Test t : plan) anyFree |= t.free;
        if (!anyFree) {                      // every test sets the switches itself: they are only in the way
            sh2.setVisibility(View.GONE);
            switches.setVisibility(View.GONE);
            help.setVisibility(View.GONE);
        }
        setContentView(root);
        motion = new Motion(this);
        readers = new Readers(this);
        ours = new OurReader(this, this);
        try {
            tone = new ToneGenerator(AudioManager.STREAM_MUSIC, 50);
        } catch (Throwable ignored) {
        }
        // a new version: its plan from the first test, and an empty list of files to send (the files of the rounds before
        // stay in Downloads/SlabScanner; "Send all" must hold this round's only - a chat takes twenty attachments)
        if (!BuildConfig.SLAB_VERSION.equals(prefs().getString("plan", ""))) prefs().edit().putString("plan", BuildConfig.SLAB_VERSION).putInt("test", 0).remove("files").apply();
        testIdx = Math.max(0, Math.min(plan.size() - 1, prefs().getInt("test", 0)));
        pick(testIdx);
        refreshSend();
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.CAMERA}, 1);
        ui.post(tick);
    }

    private SharedPreferences prefs() {
        return getSharedPreferences("slab", Context.MODE_PRIVATE);
    }

    private TextView text(int sp, int color) {
        TextView t = new TextView(this);
        t.setTextColor(color);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        return t;
    }

    private LinearLayout row() {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        return r;
    }

    private Button small(String s) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        return b;
    }

    private EditText edit(String hint, int type) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setInputType(type);
        e.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        e.setTextColor(Color.WHITE);
        e.setHintTextColor(Color.rgb(120, 126, 136));
        e.setSingleLine(true);
        return e;
    }

    interface Pick {
        void picked(int i);
    }

    /** A row of choices of which one is lit. */
    final class Seg {
        final List<TextView> items = new ArrayList<>();
        int at;
        boolean enabled = true;

        void show(int i) {
            at = i;
            for (int k = 0; k < items.size(); k++) {
                TextView t = items.get(k);
                GradientDrawable g = new GradientDrawable();
                g.setCornerRadius(dp(6));
                g.setColor(k == i ? (enabled ? Color.rgb(52, 120, 246) : Color.rgb(60, 84, 130)) : Color.rgb(38, 42, 50));
                t.setBackground(g);
                t.setTextColor(k == i ? Color.WHITE : enabled ? Color.rgb(200, 204, 212) : Color.rgb(110, 114, 122));
            }
        }
    }

    private Seg seg(String label, String[] names, Pick p) {
        LinearLayout r = row();
        r.setPadding(0, dp(3), 0, dp(3));
        TextView l = text(12, Color.rgb(170, 176, 186));
        l.setText(label);
        r.addView(l, new LinearLayout.LayoutParams(dp(62), ViewGroup.LayoutParams.WRAP_CONTENT));
        final Seg s = new Seg();
        for (int i = 0; i < names.length; i++) {
            final int k = i;
            TextView t = text(names.length > 5 ? 11 : 13, Color.WHITE);
            t.setText(names[i]);
            t.setGravity(Gravity.CENTER);
            t.setPadding(dp(2), dp(9), dp(2), dp(9));
            t.setOnClickListener(v -> {
                if (!s.enabled || state != IDLE) return;
                s.show(k);
                p.picked(k);
            });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
            lp.leftMargin = dp(3);
            r.addView(t, lp);
            s.items.add(t);
        }
        s.show(0);
        switches.addView(r);
        return s;
    }

    /** Boxes round the codes of the last frames read, drawn over the picture. */
    final class Overlay extends View {
        final List<int[]> boxes = new ArrayList<>();       // x0..y3, colour, until (ms, low 31 bits)
        final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        final Path path = new Path();

        Overlay(Context c) {
            super(c);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(dp(2));
        }

        void add(int[] xy, int color) {
            int[] b = new int[10];
            System.arraycopy(xy, 0, b, 0, 8);
            b[8] = color;
            b[9] = (int) ((SystemClock.elapsedRealtime() + 900) & 0x7fffffff);
            synchronized (boxes) {
                if (boxes.size() > 400) boxes.remove(0);
                boxes.add(b);
            }
        }

        @Override
        protected void onDraw(Canvas c) {
            Cam.Info i = info;
            if (i == null || i.bound && !i.previewBound) return;        // the screen shows another view than the one read
            int now = (int) (SystemClock.elapsedRealtime() & 0x7fffffff);
            float vw = getWidth(), vh = getHeight();
            synchronized (boxes) {
                for (int k = boxes.size() - 1; k >= 0; k--) if (boxes.get(k)[9] - now < 0) boxes.remove(k);
                for (int[] b : boxes) {
                    path.reset();
                    for (int p = 0; p < 4; p++) {
                        float x = b[2 * p], y = b[2 * p + 1], sx, sy;
                        if (i.sensorOrientation == 270) {
                            sx = y / i.h * vw;
                            sy = (1 - x / i.w) * vh;
                        } else {
                            sx = (1 - y / i.h) * vw;
                            sy = x / i.w * vh;
                        }
                        if (p == 0) path.moveTo(sx, sy);
                        else path.lineTo(sx, sy);
                    }
                    path.close();
                    paint.setColor(b[8]);
                    c.drawPath(path, paint);
                }
            }
        }
    }

    // ------------------------------------------------------------------------------------------------ the test shown

    private String lensId(String sym) {
        if (TestPlan.AUTO.equals(sym) || lenses.isEmpty()) return null;
        CamInfo.Lens best = null;
        float bz = 0;
        for (CamInfo.Lens l : lenses) {
            float z = Cam.zoomOf(this, l);
            boolean better;
            if (best == null) better = true;
            else if (TestPlan.TELE.equals(sym)) better = z > bz;
            else if (TestPlan.ULTRA.equals(sym)) better = z < bz;
            else better = Math.abs(Math.log(z)) < Math.abs(Math.log(bz));
            if (better) {
                best = l;
                bz = z;
            }
        }
        return best == null ? null : best.id;
    }

    private String lensName(String id) {
        if (id == null) return "the phone chooses";
        for (int i = 0; i < lenses.size(); i++) if (lenses.get(i).id.equals(id)) return lensNames.get(i) + " alone (lens " + id + ")";
        return "lens " + id;
    }

    /** What a planned test asks of the camera while it waits (a sweep starts only with the recording). */
    private Cam.Want wantFor(TestPlan.Test t, boolean recording) {
        Cam.Want w = new Cam.Want();
        w.lens = lensId(t.lens);
        w.zoom = t.zoomSteps != null ? t.zoomSteps[0] : t.zoom;
        if (TestPlan.TELE.equals(t.lens) && w.lens == null) w.zoom = Math.max(w.zoom, 5f);     // a phone with no lens list: reach the long lens by zoom
        w.shutterNs = t.pilot || t.relSteps != null && !recording ? 0 : t.shutterSteps != null ? t.shutterSteps[0] : t.shutterNs;      // a shutter by rule: the phone's own exposure until the test starts (as the scanner: until its Pilot sets one)
        w.focus = t.focus == Cam.FOCUS_SWEEP && !recording ? Cam.FOCUS_AUTO : t.focus;
        w.lamp = t.lamp;
        w.small = t.small;
        w.full = t.full;
        w.minimal = t.minimal;
        w.sweepRun = want.sweepRun + (recording ? 1 : 0);
        return w;
    }

    private String wantText(Cam.Want w, TestPlan.Test t) {
        StringBuilder sb = new StringBuilder();
        sb.append("lens: ").append(lensName(w.lens));
        if (t != null && t.zoomSteps != null) {
            sb.append(" · zoom stepped:");
            for (int k = 0; k < t.steps(); k++) sb.append(' ').append(t.stepName(k));
        } else sb.append(String.format(Locale.US, " · zoom %.0fx", w.zoom));
        if (t != null && t.pilot) {
            sb.append(" · shutter: as the scanner sets it - by the light and the size of the codes, changed while it runs; in low light the one for a phone held still");
        } else if (t != null && t.relSteps != null) {
            sb.append(" · shutter: by the light and the size of the codes, then a stop faster, then a stop slower");
            if (t.stepLabels != null && w.shutterNs > 0) for (String s : t.stepLabels) sb.append(" · ").append(s);
        } else if (t != null && t.shutterSteps != null) {
            sb.append(" · shutter swept:");
            for (long s : t.shutterSteps) sb.append(' ').append(s == 0 ? "auto" : CamInfo.shutter(s));
        } else sb.append(" · shutter: ").append(TestPlan.shutterName(w.shutterNs));
        int f = t != null ? t.focus : w.focus;
        if (t != null && t.focusSteps != null) {
            sb.append(" · focus by turns:");
            for (int k = 0; k < t.steps(); k++) sb.append(k > 0 ? "," : "").append(' ').append(t.stepName(k));
        } else sb.append(" · focus: ").append(f == Cam.FOCUS_AUTO ? "automatic" : f == Cam.FOCUS_HOLD ? "held" : f == Cam.FOCUS_SWEEP ? "swept far to near" : "set");
        sb.append(" · lamp ").append(w.lamp ? "on" : "off").append(w.full ? " · FULL SENSOR (50 MP raw, 1x)" : w.small ? " · 3 MP" : " · 12 MP").append(w.minimal ? " · least clean-up" : "");
        return sb.toString();
    }

    private void pick(int i) {
        if (state != IDLE) return;
        testIdx = Math.max(0, Math.min(plan.size() - 1, i));
        prefs().edit().putInt("test", testIdx).apply();
        TestPlan.Test t = plan.get(testIdx);
        title.setText("Test " + (testIdx + 1) + " of " + plan.size() + ": " + t.name);
        what.setText(t.what);
        if (!t.free) {
            int sr = want.sweepRun;
            want = wantFor(t, false);
            want.sweepRun = sr;
            if (!t.inches.isEmpty()) distance.setText(t.inches);
        }
        showWant(t);
        if (camOn) cam.apply(want);
        rec.setText(t.seconds > 0 ? "Record (" + t.seconds + " s)" : "Record");
        paintRec();
    }

    private void showWant(TestPlan.Test t) {
        setFor.setText(t.free ? "Yours to set: the switches below." : "Set for you: " + wantText(want, t));
        boolean en = t.free;
        for (Seg s : new Seg[]{segLens, segZoom, segShutter, segFocus, segLamp, segSize, segClean}) s.enabled = en;
        int li = 0;
        for (int k = 0; k < lenses.size(); k++) if (lenses.get(k).id.equals(want.lens)) li = k + 1;
        segLens.show(li);
        int zi = 0;
        for (int k = 0; k < ZOOMS.length; k++) if (Math.abs(ZOOMS[k] - want.zoom) < 0.01f) zi = k;
        segZoom.show(zi);
        int si = 0;
        for (int k = 0; k < SHUTTERS.length; k++) if (SHUTTERS[k] == want.shutterNs) si = k;
        segShutter.show(si);
        segFocus.show(t.focus == Cam.FOCUS_SWEEP || want.focus == Cam.FOCUS_SWEEP ? 2 : want.focus == Cam.FOCUS_HOLD ? 1 : 0);
        segLamp.show(want.lamp ? 1 : 0);
        segSize.show(want.full ? 2 : want.small ? 1 : 0);
        segClean.show(want.minimal ? 1 : 0);
    }

    /** A switch was touched (only in "Your choice"). */
    private void changed() {
        setFor.setText("Yours to set: " + wantText(want, null));
        if (camOn) cam.apply(want);
    }

    private void paintRec() {
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(10));
        g.setColor(state == RECORDING ? Color.rgb(90, 96, 108) : state == IDLE ? Color.rgb(214, 48, 49) : Color.rgb(70, 74, 84));
        rec.setBackground(g);
        TestPlan.Test t = plan.get(testIdx);
        rec.setText(state == RECORDING ? "Stop" : state == COUNTDOWN ? "Cancel" : state == SAVING ? "Saving…" : t.seconds > 0 ? "Record (" + t.seconds + " s)" : "Record");
        rec.setEnabled(state != SAVING);
        prev.setEnabled(state == IDLE && testIdx > 0);
        next.setEnabled(state == IDLE && testIdx < plan.size() - 1);
    }

    // ----------------------------------------------------------------------------------------------- a test's course

    private void tapRecord() {
        if (state == IDLE) {
            if (!camOn || info == null) {
                Toast.makeText(this, problem.isEmpty() ? "The camera is not ready yet" : problem, Toast.LENGTH_LONG).show();
                return;
            }
            state = COUNTDOWN;
            countdown = 3;
            result.setText("");
            TestPlan.Test tp = plan.get(testIdx);
            Cam c = cam;
            if (c != null && (want.shutterNs > 0 || tp.shutterSteps != null)) c.meter(900);     // the light afresh, now that the phone is aimed
            paintRec();
            ui.post(count);
        } else if (state == COUNTDOWN) {
            ui.removeCallbacks(count);
            state = IDLE;
            big.setText("");
            paintRec();
        } else if (state == RECORDING) stopRun("stopped by hand");
    }

    private int waited;
    private final Runnable count = new Runnable() {
        @Override
        public void run() {
            if (state != COUNTDOWN) return;
            if (countdown > 0) {
                big.setText(String.valueOf(countdown));
                countdown--;
                waited = 0;
                ui.postDelayed(this, 1000);
                return;
            }
            Cam.Info i = info;
            if ((i == null || !want.sameSetup(i.want)) && waited < 30) {       // the camera is still changing lens
                waited++;
                big.setText("…");
                ui.postDelayed(this, 200);
                return;
            }
            begin();
        }
    };

    private void begin() {
        TestPlan.Test t = plan.get(testIdx);
        Cam.Info i = info;
        long now = SystemClock.elapsedRealtimeNanos();
        long camT0 = i != null && i.realtimeClock ? now : now - clockOffset;
        TestRun r = new TestRun(t, testIdx + 1, plan.size(), camT0, now);
        r.info = i;
        if (t.relSteps != null) {
            // the shutter by rule, from the light the phone's own exposure has just measured and the size of the codes last read
            double light = cam.lightNow();
            float len = codeLen;
            long base = TestPlan.policy(light, len);
            t.shutterSteps = new long[t.relSteps.length];
            t.stepLabels = new String[t.relSteps.length];
            for (int k = 0; k < t.relSteps.length; k++) {
                t.shutterSteps[k] = TestPlan.stop(base, t.relSteps[k]);
                t.stepLabels[k] = (t.relSteps[k] == 0 ? "by rule " : t.relSteps[k] > 0 ? "faster " : "slower ") + CamInfo.shutter(t.shutterSteps[k]);
            }
            r.event(now, "shutter-rule", String.format(Locale.US, "light %.2f ISO-seconds (ISO %.0f at 1/500 s), codes %.0f dots long (a thin bar %.2f dots)%s -> %s; then %s, %s", light, light * 500, len, (len > 60 ? len : 180) / 95.0, len > 60 ? "" : " - none read yet, 180 taken", CamInfo.shutter(base), t.stepLabels.length > 1 ? t.stepLabels[1] : "", t.stepLabels.length > 2 ? t.stepLabels[2] : ""));
            r.ruleLight = light;
            r.ruleCodeLen = len;
            r.ruleShutterNs = base;
        }
        if (!t.free) {
            want = wantFor(t, true);
            cam.apply(want);
        } else if (want.focus == Cam.FOCUS_SWEEP) {
            want.sweepRun++;
            cam.apply(want);
        }
        pilotOn = t.pilot && !t.free;
        pilotHint = "";
        lastReadMs = SystemClock.elapsedRealtime();
        if (pilotOn) {
            // as the scanner a second after its camera opened: the light is measured, the first shutter is chosen now
            pilot.reset();
            pilotStep(r);
            if (pilot.shutterNs > 0) {
                r.ruleLight = pilot.light;
                r.ruleCodeLen = pilot.codeLen;
                r.ruleShutterNs = pilot.shutterNs;
            }
            ui.postDelayed(pilotTick, 400);
        }
        r.wantText = wantText(want, t.free ? null : t);
        r.lensName = lensName(want.lens);
        r.thermalStart = thermal();
        float[] b = battery();
        r.batteryStart = (int) b[0];
        r.batteryTempStart = b[1];
        int len = t.seconds > 0 ? t.seconds : 60;
        int keep = Math.max(0, want.full ? t.keep : Math.max(1, t.keep));
        keepAt = new long[keep];
        if (t.steps() > 0 && keep >= t.steps()) for (int k = 0; k < keep; k++) keepAt[k] = (long) (t.stepMs * (k + 0.7));      // one a step, late in it
        else if (t.seconds > 0) for (int k = 0; k < keep; k++) keepAt[k] = keep == 1 ? 1000 : 1000 + (long) ((len * 1000L - 1600) * k / (double) (keep - 1));
        else for (int k = 0; k < keep; k++) keepAt[k] = 1000 + 4000L * k;
        keepIdx = 0;
        curStep = t.steps() > 0 ? 0 : -1;
        for (int k = 0; k < t.steps(); k++) r.stepNames.add(t.stepName(k));
        regionSeen = "";
        regionNotes = 0;
        handNotes = 0;
        sweepNotes = 0;
        if (t.focusSteps != null && !t.free) focusStep(t, 0);
        OurReader o = ours;
        if (o != null) {
            o.smoothMode = t.free ? OurReader.SMOOTH_AUTO : t.smooth;
            r.ourOn = want.full && i != null && i.full && o.ready();
            r.ourThreads = o.threads;
            r.ourAgent = o.agent;
            r.ourState = !want.full ? "not a full-sensor test" : o.ready() ? "ran on " + o.hello + " threads" : o.lastError.isEmpty() ? (o.pageUp ? "its threads did not start" : "its page did not start") : o.lastError;
            o.gapMs = 0;                // every picture the reader can take
            if (r.ourOn) o.feed(cam, true);
        }
        keepNextHold = false;
        smearAtStart = cam.smearSkipped;
        lensAtStart = cam.lensSkipped;
        motion.begin();
        r.event(now, "start", r.wantText + (want.full ? " · our reader: " + r.ourState + (r.ourOn ? ", pictures smoothed from grain " + OurReader.SMOOTH_GRAIN + ", twice from " + OurReader.SMOOTH_HEAVY + "; from grain " + OurReader.FIND_GRAIN + " the boxes are looked for in a more smoothed picture and their rows need agree to " + OurReader.FOLD_GRAINY + "% only" + (t.smooth == OurReader.SMOOTH_COMPARE && !t.free ? " (every other such picture the old way, to compare)" : "") : "") : ""));
        run = r;
        recOn = true;
        state = RECORDING;
        recStartMs = SystemClock.elapsedRealtime();
        big.setText("");
        paintRec();
        if (t.steps() > 0) ui.postDelayed(stepper, t.stepMs);
        lastDumpTs = 0;
        lastViewTs = 0;
        ui.post(phoneLogger);
        if (want.full) {
            int fulls = Math.max(1, t.fulls);
            if (t.steps() > 0) for (int k = 0; k < t.steps(); k++) ui.postDelayed(grabber, (long) (t.stepMs * (k + (t.focusSteps != null ? 0.7 : 0.5))));      // one from each step, once it has settled (a focus step walks its lens out first)
            else for (int k = 0; k < fulls; k++) ui.postDelayed(grabber, t.seconds > 0 ? (long) (len * 1000L * (k + 1) / (fulls + 1.0)) + 300 : 3000 + 5000L * k);
        }
        ui.postDelayed(ender, len * 1000L);
    }

    private final Runnable stepper = new Runnable() {
        @Override
        public void run() {
            TestPlan.Test t = plan.get(testIdx);
            TestRun r = run;
            if (state != RECORDING || r == null || t.steps() == 0) return;
            int k = curStep + 1;
            if (k >= t.steps()) return;
            curStep = k;
            if (t.zoomSteps != null) want.zoom = t.zoomSteps[k];
            else if (t.focusSteps != null) focusStep(t, k);
            else if (t.shutterSteps != null) want.shutterNs = t.shutterSteps[k];
            cam.apply(want);
            r.event(SystemClock.elapsedRealtimeNanos(), "step", k + (t.zoomSteps != null ? " zoom " : t.focusSteps != null ? " focus: " : " shutter ") + t.stepName(k));
            if (tone != null) {
                try {
                    tone.startTone(ToneGenerator.TONE_PROP_BEEP2, 150);
                } catch (Throwable ignored) {
                }
            }
            ui.postDelayed(this, t.stepMs);
        }
    };

    /** One asking of the scanner's shutter logic (a test that runs as the scanner): what it says is done and noted. */
    private void pilotStep(TestRun r) {
        Cam c = cam;
        if (c == null || !camOn) return;
        long now = SystemClock.elapsedRealtime(), ns = SystemClock.elapsedRealtimeNanos();
        int act = pilot.step(now, recStartMs > 0 && recOn ? recStartMs - 5000 : now - 5000, lastReadMs, c.lightNow(), codeLen);
        if ((act & Pilot.SHUTTER) != 0) {
            want.shutterNs = pilot.shutterNs;
            c.apply(want);
            r.event(ns, "pilot-shutter", pilot.why());
        }
        if ((act & Pilot.METER) != 0) {
            c.meter(500);
            r.event(ns, "pilot-light-measured-again", "nothing read for " + (now - lastReadMs) / 1000 + " s");
        }
        String h = pilot.hint(codeLen);
        if (!h.equals(pilotHint)) {
            pilotHint = h;
            boolean shown = r.test.focusSteps == null;      // a focus test keeps its distance: what the scanner would say is noted, not shown
            r.event(ns, "pilot-hint", (h.isEmpty() ? "(none)" : h) + (shown || h.isEmpty() ? "" : " (not shown: a focus test)"));
            if (shown) {
                hintLine.setText(h);
                hintLine.setVisibility(h.isEmpty() ? View.GONE : View.VISIBLE);
            }
        }
    }

    /** A step of a focus test begins: every step starts from the phone's own focus (the caller hands want to the camera). */
    private void focusStep(TestPlan.Test t, int k) {
        if (t.focusSteps[k] == TestPlan.FOCUS_SWEEP_ON && focusMode == TestPlan.FOCUS_SWEEP) return;        // the sweep goes on as it is
        focusMode = t.focusSteps[k] == TestPlan.FOCUS_SWEEP_ON ? TestPlan.FOCUS_SWEEP : t.focusSteps[k];
        synchronized (aim) {
            aim.reset();
        }
        aimNoted = null;
        want.focus = Cam.FOCUS_AUTO;
        want.afRegion = null;
        ui.removeCallbacks(sweepTick);
        if (focusMode == TestPlan.FOCUS_SWEEP) {
            sweepLook = true;
            sweepLookMs = SystemClock.elapsedRealtime();
            sweepAt = -1;
            sweepTurn = 0;
            afSettledAt = 0;
            ui.postDelayed(sweepTick, 50);
        }
    }

    /**
     * The sweep's clock: a look at the phone's own focus ends when that has reported itself settled (or after
     * FocusAim.LOOK_MAX_MS) - where it stands is the anchor; every FocusAim.LOOK_EVERY_MS another look.
     */
    private final Runnable sweepTick = new Runnable() {
        @Override
        public void run() {
            TestRun r = run;
            Cam c = cam;
            if (state != RECORDING || r == null || c == null || !pilotOn || focusMode != TestPlan.FOCUS_SWEEP) return;
            long now = SystemClock.elapsedRealtime(), ns = SystemClock.elapsedRealtimeNanos();
            if (sweepLook) {
                long looked = now - sweepLookMs, st = afSettledAt;
                float seen = c.focusSeen();
                boolean settled = st != 0 && now - st >= FocusAim.SETTLED_MS;
                if (seen >= 0 && (looked >= FocusAim.LOOK_MAX_MS || looked >= FocusAim.LOOK_MIN_MS && settled)) {
                    sweepLook = false;
                    sweepAt = seen;
                    sweepRunMs = now;
                    if (sweepNotes < 60) {
                        sweepNotes++;
                        r.event(ns, "focus-sweep", String.format(Locale.US, "the phone's own focus stands at %.3f D after %d ms (%s): the lens by turns %.2f D farther, %.2f D farther, there", seen, looked, settled ? "settled" : "not settled", FocusAim.SWEEP[0], FocusAim.SWEEP[1]));
                    }
                    sweepSet();
                }
            } else if (now - sweepRunMs >= FocusAim.LOOK_EVERY_MS) {
                sweepLook = true;
                sweepLookMs = now;
                afSettledAt = 0;
                want.focus = Cam.FOCUS_AUTO;
                want.afRegion = null;
                c.apply(want);
                if (sweepNotes < 60) {
                    sweepNotes++;
                    r.event(ns, "focus-sweep", "the phone's own focus again for a moment (where does it stand now)");
                }
            }
            ui.postDelayed(this, 50);
        }
    };

    /** The sweep: the lens to its next distance - called when a look has ended, and each time the reader has taken a picture. */
    private void sweepSet() {
        Cam c = cam;
        if (state != RECORDING || c == null || !pilotOn || focusMode != TestPlan.FOCUS_SWEEP || sweepLook || sweepAt < 0) return;
        float to = FocusAim.sweep(sweepAt, sweepTurn++);
        if (want.focus == Cam.FOCUS_AT && Math.abs(want.focusDiopters - to) < FocusAim.LENS_STEP) return;
        want.focus = Cam.FOCUS_AT;
        want.focusDiopters = to;
        want.afRegion = null;
        c.apply(want);
    }

    /**
     * The reader's picture said how far the codes lie (FocusAim.depths): the lens is set by the app - to, what it is
     * to report in diopters; under 0: too little was read, the phone's own focus again. step: the step it was worked
     * out in (a step that has ended since asks nothing).
     */
    private void lensTo(float to, String why, int step) {
        TestRun r = run;
        Cam c = cam;
        if (state != RECORDING || r == null || c == null || !pilotOn || step != curStep || focusMode != TestPlan.FOCUS_HAND) return;
        long ns = SystemClock.elapsedRealtimeNanos();
        if (to < 0) {
            if (want.focus != Cam.FOCUS_AUTO) {
                want.focus = Cam.FOCUS_AUTO;
                want.afRegion = null;
                c.apply(want);
                r.event(ns, "focus-by-hand", why + ": the phone's own focus again");
            }
            return;
        }
        if (want.focus == Cam.FOCUS_AT && Math.abs(want.focusDiopters - to) < FocusAim.LENS_STEP) return;
        want.focus = Cam.FOCUS_AT;
        want.focusDiopters = to;
        want.afRegion = null;
        c.apply(want);
        if (handNotes < 160) {
            handNotes++;
            r.event(ns, "focus-by-hand", String.format(Locale.US, "the lens to %.3f D (%.0f mm; the phone's own focus last stood at %.3f D) · %s", to, 1000 / to, c.focusSeen(), why));
        }
    }

    /** The reader's picture said where the far codes are (FocusAim): the phone's autofocus is pointed there. */
    private void aimAt(int[] reg, String why) {
        TestRun r = run;
        Cam c = cam;
        if (state != RECORDING || r == null || c == null || !pilotOn || focusMode != TestPlan.FOCUS_AIMED) return;
        synchronized (aim) {
            if (aim.same(want.afRegion, reg)) return;           // as good as where it is
        }
        want.focus = Cam.FOCUS_AUTO;
        want.afRegion = reg;
        c.apply(want);
        long now = SystemClock.elapsedRealtime();
        if (aimNoted == null || Math.abs(aimNoted[0] - reg[0]) > 200 || Math.abs(aimNoted[1] - reg[1]) > 200 || now - aimNotedMs > 2000) {
            aimNoted = reg;
            aimNotedMs = now;
            r.event(SystemClock.elapsedRealtimeNanos(), "focus-aimed", "the region " + reg[0] + "," + reg[1] + " " + (reg[2] - reg[0]) + "x" + (reg[3] - reg[1]) + " (the phone last focused at " + String.format(Locale.US, "%.3f", c.focusSeen()) + " D) · " + why);
        }
    }

    private final Runnable pilotTick = new Runnable() {
        @Override
        public void run() {
            TestRun r = run;
            if (state != RECORDING || r == null || !pilotOn) return;
            pilotStep(r);
            ui.postDelayed(this, 400);
        }
    };

    private void pilotOff() {
        ui.removeCallbacks(pilotTick);
        ui.removeCallbacks(sweepTick);
        pilotOn = false;
        focusMode = TestPlan.FOCUS_PHONE;
        pilotHint = "";
        if (hintLine != null) hintLine.setVisibility(View.GONE);
        OurReader o = ours;
        if (o != null) o.codeLen = 0;
    }

    private final Runnable ender = () -> stopRun("the test's time was up");

    /** Every two seconds of a test: how hot the phone is, what it draws, how much memory the app holds. */
    private final Runnable phoneLogger = new Runnable() {
        @Override
        public void run() {
            TestRun r = run;
            if (state != RECORDING || r == null) return;
            try {
                JSONArray a = new JSONArray();
                a.put((SystemClock.elapsedRealtimeNanos() - r.realT0) / 1000000);
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                a.put(pm == null ? -1 : pm.getCurrentThermalStatus());
                float head = pm != null && Build.VERSION.SDK_INT >= 30 ? pm.getThermalHeadroom(10) : Float.NaN;
                a.put(Float.isNaN(head) ? JSONObject.NULL : (Object) (Math.round(head * 1000) / 1000.0));
                a.put((double) battery()[1]);
                BatteryManager bm = (BatteryManager) getSystemService(Context.BATTERY_SERVICE);
                a.put(bm == null ? 0 : bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CURRENT_NOW));
                Runtime rt = Runtime.getRuntime();
                a.put((rt.totalMemory() - rt.freeMemory()) / 1048576);
                a.put(android.os.Debug.getNativeHeapAllocatedSize() / 1048576);
                synchronized (r.phoneLog) {
                    r.phoneLog.put(a);
                }
            } catch (Throwable ignored) {
            }
            ui.postDelayed(this, 2000);
        }
    };

    /** Full-sensor tests: ask the camera to keep its next raw picture whole. */
    private final Runnable grabber = new Runnable() {
        int waited;

        @Override
        public void run() {
            Cam c = cam;
            if (c == null || state != RECORDING) return;
            // at a still moment: the gyroscope under 0.025 rad/s within 0.6 s, else under 0.05 within 1.2 s, else now
            // (a moving test wants the frame as it comes)
            float turn = motion.turn;
            boolean moving = plan.get(testIdx).window;
            if (!moving && waited < 40 && turn > (waited < 20 ? 0.025f : 0.05f)) {
                waited++;
                ui.postDelayed(this, 30);
                return;
            }
            TestRun r = run;
            if (r != null) r.event(SystemClock.elapsedRealtimeNanos(), "full-frame-asked", String.format(Locale.US, moving ? "as it comes (turning %2$.3f rad/s)" : "after waiting %d ms for a still moment; turning %.3f rad/s", waited * 30, turn));
            waited = 0;
            keepNextHold = true;        // the next raw picture copied - the reader's next one, when it runs - is also written out
            c.wantHoldAnyway();
        }
    };

    private void stopRun(String why) {
        final TestRun r = run;
        if (state != RECORDING || r == null) return;
        ui.removeCallbacks(ender);
        ui.removeCallbacks(stepper);
        ui.removeCallbacks(grabber);
        ui.removeCallbacks(phoneLogger);
        long now = SystemClock.elapsedRealtimeNanos();
        r.event(now, "stop", why);
        recOn = false;
        pilotOff();
        if (r.test.focusSteps != null && cam != null && (want.focus != Cam.FOCUS_AUTO || want.afRegion != null)) {
            want.focus = Cam.FOCUS_AUTO;        // a focus test leaves the camera to its own focus again
            want.afRegion = null;
            cam.apply(want);
        }
        keepNextHold = false;
        if (ours != null) ours.gapMs = 1200;
        Cam.Info i = info;
        r.t1 = i != null && i.realtimeClock ? now : now - clockOffset;
        motion.end();
        state = SAVING;
        r.distanceMeasured = distance.getText().toString().trim();
        r.noteText = note.getText().toString().trim();
        r.thermalEnd = thermal();
        float[] b = battery();
        r.batteryEnd = (int) b[0];
        r.batteryTempEnd = b[1];
        r.lastResult = dump(lastTotal);
        r.lastPhys = dump(lastPhys);
        if (cam != null) r.smearSkipped = cam.smearSkipped - smearAtStart;
        if (cam != null) r.lensSkipped = cam.lensSkipped - lensAtStart;
        if (ours != null) {
            synchronized (ours.log) {
                r.ourLog = new ArrayList<>(ours.log);
            }
        }
        paintRec();
        big.setText("");
        result.setText("Saving the test…");
        // back to how the test waits (a sweep or a shutter step must not run on)
        TestPlan.Test t = plan.get(testIdx);
        if (!t.free) {
            int sr = want.sweepRun;
            want = wantFor(t, false);
            want.sweepRun = sr;
            cam.apply(want);
        }
        new Thread(() -> save(r), "save").start();
    }

    private void save(final TestRun r) {
        String err = null;
        final ArrayList<Uri> uris = new ArrayList<>();
        final ArrayList<String> names = new ArrayList<>();
        final ArrayList<Long> sizes = new ArrayList<>();
        String base = "slab-android-" + BuildConfig.SLAB_VERSION + String.format(Locale.US, "-t%02d-", r.number) + new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date(r.wallStart));
        try {
            for (int k = 0; k < 40 && (statsPending.get() > 0 || diskPending.get() > 0 || readers.busy() > 0); k++) Thread.sleep(100);
            // our reader's pictures taken before the stop are still being read: their answers belong to the test
            for (int k = 0; k < 40 && r.ourOn && oursUnread(r) > 0; k++) Thread.sleep(100);
            Thread.sleep(150);
            synchronized (r.frames) {
                Collections.sort(r.frames, (a, b) -> Long.compare(a.ts, b.ts));
            }
            final JSONObject camReport = CamInfo.json(this);
            int from = 0, part = 0, total = r.kept.size();
            do {
                final int f0 = from, p = part;
                final int[] took = {0};
                final long[] bytes = {0};
                String nm = base + (part == 0 ? "" : "-more" + part) + ".zip";
                Uri u = Share.save(this, nm, "application/zip", os -> {
                    Share.Counting c = new Share.Counting(os);
                    took[0] = r.write(this, c, motion, camReport, p, f0, PART_BYTES, s -> ui.post(() -> result.setText(s)));
                    c.flush();
                    bytes[0] = c.count;
                });
                uris.add(u);
                names.add(nm);
                sizes.add(bytes[0]);
                from += Math.max(took[0], part == 0 ? 0 : 1);
                part++;
            } while (from < total && part < 10);
        } catch (Throwable e) {
            err = String.valueOf(e);
        }
        r.deleteKept();
        final String e2 = err;
        ui.post(() -> {
            run = null;
            lastRun = r;
            state = IDLE;
            StringBuilder sb = new StringBuilder(r.summary());
            if (!uris.isEmpty()) {
                lastUris.clear();
                lastUris.addAll(uris);
                sb.append("\nSaved in Downloads/SlabScanner:");
                for (int k = 0; k < uris.size(); k++) {
                    remember(uris.get(k), names.get(k), sizes.get(k));
                    sb.append("\n  ").append(names.get(k)).append(String.format(Locale.US, " (%.1f MB)", sizes.get(k) / 1048576.0));
                }
            }
            if (e2 != null) sb.append("\nA FILE COULD NOT BE SAVED: ").append(e2);
            if (e2 == null && testIdx == plan.size() - 1) sb.append("\nThat was the last test: tap “Send all files”.");
            result.setText(sb);
            if (e2 == null && testIdx < plan.size() - 1 && !plan.get(testIdx).free) pick(testIdx + 1);
            paintRec();
            refreshSend();
        });
    }

    private void remember(Uri u, String name, long bytes) {
        try {
            JSONArray a = new JSONArray(prefs().getString("files", "[]"));
            JSONArray e = new JSONArray();
            e.put(u.toString());
            e.put(name);
            e.put(bytes);
            a.put(e);
            while (a.length() > 40) a.remove(0);
            prefs().edit().putString("files", a.toString()).apply();
        } catch (Throwable ignored) {
        }
    }

    private void refreshSend() {
        int n = 0;
        long bytes = 0;
        try {
            JSONArray a = new JSONArray(prefs().getString("files", "[]"));
            n = a.length();
            for (int i = 0; i < n; i++) bytes += a.getJSONArray(i).getLong(2);
        } catch (Throwable ignored) {
        }
        send.setEnabled(!lastUris.isEmpty());
        sendAll.setEnabled(n > 0);
        sendAll.setText(n > 0 ? String.format(Locale.US, "Send all %d files (%.0f MB)", n, bytes / 1048576.0) : "Send all test files");
    }

    private void sendAllFiles() {
        try {
            JSONArray a = new JSONArray(prefs().getString("files", "[]"));
            ArrayList<Uri> uris = new ArrayList<>();
            for (int i = 0; i < a.length(); i++) uris.add(Uri.parse(a.getJSONArray(i).getString(0)));
            if (uris.isEmpty()) return;
            if (uris.size() == 1) Share.send(this, uris.get(0), "application/zip", "Send the test data");
            else Share.sendMany(this, uris, "application/zip", "Send all the test data");
        } catch (Throwable e) {
            Toast.makeText(this, "Could not send: " + e, Toast.LENGTH_LONG).show();
        }
    }

    private int thermal() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            return pm == null ? -1 : pm.getCurrentThermalStatus();
        } catch (Throwable e) {
            return -1;
        }
    }

    private float[] battery() {
        try {
            Intent b = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (b != null) return new float[]{b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), b.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) / 10f};
        } catch (Throwable ignored) {
        }
        return new float[]{-1, 0};
    }

    static JSONObject dump(CaptureResult r) {
        if (r == null) return null;
        JSONObject o = new JSONObject();
        for (CaptureResult.Key<?> k : r.getKeys()) {
            try {
                o.put(k.getName(), CamInfo.val(r.get(k)));
            } catch (Throwable e) {
                try {
                    o.put(k.getName(), "could not be read: " + e);
                } catch (Throwable ignored) {
                }
            }
        }
        return o;
    }

    // ------------------------------------------------------------------------------------------ what the camera says

    private TestRun.Rec recFor(long ts) {
        synchronized (recLock) {
            TestRun.Rec rec = recent.get(ts);
            if (rec == null) {
                rec = new TestRun.Rec();
                rec.ts = ts;
                rec.step = curStep;
                recent.put(ts, rec);
                TestRun r = run;
                if (r != null && recOn && ts >= r.t0) r.frames.add(rec);
            }
            return rec;
        }
    }

    private TestRun.Rec recOf(long ts) {
        synchronized (recLock) {
            return recent.get(ts);
        }
    }

    @Override
    public void opened(Cam.Info i) {
        info = i;
        problem = "";
        vendorKeys = null;
        stats.forget();
        OurReader o = ours;
        if (o != null) o.feed(cam, i.full);
        TestRun r = run;
        if (r != null && recOn) {
            r.info = i;
            r.event(SystemClock.elapsedRealtimeNanos(), "camera-ready", i.w + "x" + i.h + (i.bound ? " lens " + i.lens : "") + (i.note.isEmpty() ? "" : " " + i.note));
        }
    }

    @Override
    public void failed(String why) {
        problem = why;
        ui.post(() -> Toast.makeText(this, why, Toast.LENGTH_LONG).show());
    }

    @Override
    public void event(String what, String detail) {
        TestRun r = run;
        if (r != null && (recOn || state == SAVING)) r.event(SystemClock.elapsedRealtimeNanos(), what, detail);
        if ("camera-setup-refused".equals(what) || "reader-failed".equals(what) || "request-failed".equals(what)) problem = what + ": " + detail;
    }

    @Override
    public void result(TotalCaptureResult r, CaptureResult phys) {
        Long ts = r.get(CaptureResult.SENSOR_TIMESTAMP);
        if (ts == null) return;
        TestRun.Rec rec = recFor(ts);
        CaptureResult s = phys != null ? phys : r;
        Long l = s.get(CaptureResult.SENSOR_EXPOSURE_TIME);
        if (l != null) rec.expNs = l;
        l = s.get(CaptureResult.SENSOR_FRAME_DURATION);
        if (l != null) rec.frameNs = l;
        l = s.get(CaptureResult.SENSOR_ROLLING_SHUTTER_SKEW);
        if (l != null) rec.skewNs = l;
        Integer v = s.get(CaptureResult.SENSOR_SENSITIVITY);
        if (v != null) rec.iso = v;
        v = s.get(CaptureResult.CONTROL_POST_RAW_SENSITIVITY_BOOST);
        if (v != null) rec.boost = v;
        v = r.get(CaptureResult.CONTROL_AE_MODE);
        if (v != null) rec.aeMode = v;
        v = r.get(CaptureResult.CONTROL_AF_MODE);
        if (v != null) rec.afMode = v;
        try {
            Integer afm = r.get(CaptureResult.CONTROL_AF_MODE), afs = r.get(CaptureResult.CONTROL_AF_STATE), lst = s.get(CaptureResult.LENS_STATE);
            boolean settled = afm != null && afm != CaptureResult.CONTROL_AF_MODE_OFF && afs != null && (afs == CaptureResult.CONTROL_AF_STATE_PASSIVE_FOCUSED || afs == CaptureResult.CONTROL_AF_STATE_FOCUSED_LOCKED) && (lst == null || lst == CaptureResult.LENS_STATE_STATIONARY);
            if (!settled) afSettledAt = 0;
            else if (afSettledAt == 0) afSettledAt = SystemClock.elapsedRealtime();
        } catch (Throwable ignored) {
        }
        if (pilotOn && recOn && regionNotes < 40) {
            // a focus test: the region the camera says its autofocus worked on, whenever that changes (does it take ours?)
            try {
                TestRun rr = run;
                android.hardware.camera2.params.MeteringRectangle[] mr = r.get(CaptureResult.CONTROL_AF_REGIONS);
                String g = mr == null || mr.length == 0 ? "none" : mr[0].getX() + "," + mr[0].getY() + " " + mr[0].getWidth() + "x" + mr[0].getHeight() + " weight " + mr[0].getMeteringWeight();
                if (rr != null && rr.test.focusSteps != null && !g.equals(regionSeen)) {
                    regionSeen = g;
                    regionNotes++;
                    rr.event(SystemClock.elapsedRealtimeNanos(), "focus-region-reported", g);
                }
            } catch (Throwable ignored) {
            }
        }
        v = s.get(CaptureResult.LENS_STATE);
        if (v != null) rec.lensState = v;
        v = r.get(CaptureResult.CONTROL_AF_STATE);
        if (v != null) rec.af = v;
        v = r.get(CaptureResult.CONTROL_AE_STATE);
        if (v != null) rec.ae = v;
        v = r.get(CaptureResult.CONTROL_AWB_STATE);
        if (v != null) rec.awb = v;
        v = s.get(CaptureResult.STATISTICS_SCENE_FLICKER);
        if (v != null) rec.flicker = v;
        v = r.get(CaptureResult.FLASH_STATE);
        if (v != null) rec.flash = v;
        v = s.get(CaptureResult.LENS_OPTICAL_STABILIZATION_MODE);
        if (v != null) rec.ois = v;
        Float f = s.get(CaptureResult.LENS_FOCUS_DISTANCE);
        if (f != null) rec.focus = f;
        f = s.get(CaptureResult.LENS_FOCAL_LENGTH);
        if (f != null) rec.focal = f;
        f = s.get(CaptureResult.LENS_APERTURE);
        if (f != null) rec.aperture = f;
        if (Build.VERSION.SDK_INT >= 30) {
            f = r.get(CaptureResult.CONTROL_ZOOM_RATIO);
            if (f != null) rec.zoom = f;
        }
        try {
            Pair<Float, Float> fr = s.get(CaptureResult.LENS_FOCUS_RANGE);
            if (fr != null) {
                rec.focusNear = fr.first;
                rec.focusFar = fr.second;
            }
        } catch (Throwable ignored) {
        }
        Cam.Info i = info;
        String act = r.get(CaptureResult.LOGICAL_MULTI_CAMERA_ACTIVE_PHYSICAL_ID);
        rec.lens = i != null && i.bound ? i.lens : act;
        rec.crop = Cam.rect(s.get(CaptureResult.SCALER_CROP_REGION));
        try {
            OisSample[] os = s.get(CaptureResult.STATISTICS_OIS_SAMPLES);
            if (os != null) {
                rec.oisN = os.length;
                float x0 = Float.MAX_VALUE, x1 = -Float.MAX_VALUE, y0 = Float.MAX_VALUE, y1 = -Float.MAX_VALUE;
                for (OisSample o : os) {
                    x0 = Math.min(x0, o.getXshift());
                    x1 = Math.max(x1, o.getXshift());
                    y0 = Math.min(y0, o.getYshift());
                    y1 = Math.max(y1, o.getYshift());
                }
                if (os.length > 0) {
                    rec.oisX = x1 - x0;
                    rec.oisY = y1 - y0;
                }
            }
        } catch (Throwable ignored) {
        }
        try {
            java.util.Map<String, CaptureResult.Key<?>> vk = vendorKeys;
            if (vk == null) {                                   // the camera's own keys, found by name among what it reports
                vk = new java.util.HashMap<>();
                for (CaptureResult.Key<?> k : r.getKeys()) for (String name : TestRun.VENDOR) if (name.equals(k.getName())) vk.put(name, k);
                if (phys != null) for (CaptureResult.Key<?> k : phys.getKeys()) for (String name : TestRun.VENDOR) if (name.equals(k.getName()) && !vk.containsKey(name)) vk.put(name, k);
                vendorKeys = vk;
            }
            if (!vk.isEmpty()) {
                Object[] own = new Object[TestRun.VENDOR.length];
                for (int k = 0; k < own.length; k++) {
                    CaptureResult.Key<?> key = vk.get(TestRun.VENDOR[k]);
                    if (key == null) continue;
                    Object x = null;
                    try {
                        x = s.get(key);
                    } catch (Throwable ignored) {
                    }
                    if (x == null && s != r) {
                        try {
                            x = r.get(key);
                        } catch (Throwable ignored) {
                        }
                    }
                    own[k] = x;
                }
                rec.vend = own;
            }
        } catch (Throwable ignored) {
        }
        rec.haveResult = true;
        lastTotal = r;
        lastPhys = phys;
        TestRun rr = run;
        if (rr != null && recOn && ts >= rr.t0) {
            if (rr.firstResult == null) {
                rr.firstResult = dump(r);
                rr.firstPhys = dump(phys);
            }
            if (ts - lastDumpTs >= 500000000L && rr.dumps.size() < 240) {      // everything the camera says, twice a second
                lastDumpTs = ts;
                try {
                    JSONObject d = new JSONObject();
                    d.put("ms", (ts - rr.t0) / 1000000);
                    d.put("all", dump(r));
                    if (phys != null) d.put("lens", dump(phys));
                    rr.dumps.add(d);
                } catch (Throwable ignored) {
                }
            }
        }
    }

    @Override
    public void image(long ts, int n, final Frame f) {
        long now = SystemClock.elapsedRealtimeNanos();
        long off = now - ts;
        if (clockOffset == 0 || off < clockOffset) clockOffset = off;
        camFrames.incrementAndGet();
        final TestRun.Rec rec = recFor(ts);
        rec.n = n;
        rec.arrivedNs = now;
        final TestRun r = run;
        if (f == null || statsPending.get() >= 2) {
            if (f != null) f.release();
            notTaken.incrementAndGet();
            if (r != null && recOn) r.dropped++;
            return;
        }
        rec.copied = true;
        statsPending.incrementAndGet();
        try {
            statsX.execute(() -> {
                try {
                    measure(f, rec, r);
                } catch (Throwable ignored) {
                } finally {
                    f.release();
                    statsPending.decrementAndGet();
                }
            });
        } catch (Throwable e) {                 // the screen is closing: the thread no longer takes work
            f.release();
            statsPending.decrementAndGet();
        }
    }

    /**
     * frames thread, full-sensor mode: the camera copied a raw picture whole. Our reader takes it (and reads it in
     * pieces); when a kept frame was asked for it is also written out - the whole picture as FOUR QUARTERS, or (a moving
     * test) one WINDOW of a quarter of the sensor around the codes the reader last read. .y8m = the top 8 of each dot's
     * 10 bits, row by row, as the sensor's colour pattern has them (no colour arithmetic), each byte stored as its
     * difference from the byte TWO to its left (modulo 256; the first two of a row as they are).
     */
    @Override
    public void held(final Cam.Hold h) {
        try {
            final TestRun r = run;
            OurReader o = ours;
            boolean took = o != null && o.offer(h);
            if (took && focusMode == TestPlan.FOCUS_SWEEP) ui.post(this::sweepSet);        // that picture is in hand: the lens to the next distance while it is read
            if (keepNextHold && r != null && recOn && h.ts >= r.t0) {
                keepNextHold = false;
                final TestRun.Rec rec = recFor(h.ts);
                final boolean window = r.test.window;
                final int[] centre = oursCentre;
                h.retain();
                diskPending.incrementAndGet();
                final Runnable job = () -> {
                    try {
                        writeRaw(h, r, rec, window, centre);
                    } catch (Throwable e) {
                        r.event(SystemClock.elapsedRealtimeNanos(), "full-frame-not-kept", String.valueOf(e));
                    } finally {
                        h.release();
                        diskPending.decrementAndGet();
                    }
                };
                try {
                    diskX.execute(job);
                } catch (Throwable e) {
                    h.release();
                    diskPending.decrementAndGet();
                }
                if (!took) r.event(SystemClock.elapsedRealtimeNanos(), "full-frame-unread", "the kept frame at " + (h.ts - r.t0) / 1000000 + " ms was not read by our reader");
            }
        } finally {
            h.release();
        }
    }

    /** disk thread: the raw picture (or a window of it) into the test's kept files. */
    private void writeRaw(Cam.Hold h, TestRun r, TestRun.Rec rec, boolean window, int[] centre) throws Exception {
        long ms = (h.ts - r.t0) / 1000000;
        int w = h.w, hh = h.h, qw = (w / 2) & ~3, qh = (hh / 2) & ~3;
        int[][] at;
        if (window) {
            int cx = centre != null ? centre[0] : w / 2, cy = centre != null ? centre[1] : hh / 2;
            at = new int[][]{{Math.max(0, Math.min(w - qw, cx - qw / 2)) & ~3, Math.max(0, Math.min(hh - qh, cy - qh / 2)) & ~3}};
        } else at = new int[][]{{0, 0}, {qw, 0}, {0, qh}, {qw, qh}};
        java.nio.ByteBuffer b = h.buf.duplicate();
        byte[] line = new byte[qw], raw = new byte[qw / 4 * 5];
        StringBuilder names = new StringBuilder();
        for (int q = 0; q < at.length; q++) {
            int x0 = at[q][0], y0 = at[q][1];
            String name = String.format(Locale.US, window ? "full-%dms-%dx%d-win-at-%d-%d-%dx%d.y8m" : "full-%dms-%dx%d-q" + q + "-at-%d-%d-%dx%d.y8m", ms, w, hh, x0, y0, qw, qh);
            File file = new File(getCacheDir(), name);
            try (OutputStream o = new BufferedOutputStream(new FileOutputStream(file), 1 << 16)) {
                for (int row = 0; row < qh; row++) {
                    b.position((y0 + row) * h.stride + x0 / 4 * 5);
                    b.get(raw, 0, raw.length);
                    for (int g = 0, x = 0, i = 0; x < qw; g++, x += 4, i += 5) {
                        line[x] = raw[i];
                        line[x + 1] = raw[i + 1];
                        line[x + 2] = raw[i + 2];
                        line[x + 3] = raw[i + 3];
                    }
                    for (int x = qw - 1; x >= 2; x--) line[x] = (byte) (line[x] - line[x - 2]);
                    o.write(line, 0, qw);
                }
            }
            r.kept.add(file);
            names.append(q > 0 ? " " : "").append(name);
        }
        rec.keptAs = rec.keptAs == null ? names.toString() : rec.keptAs + " " + names;
        r.event(SystemClock.elapsedRealtimeNanos(), "full-frame-kept", "the frame at " + ms + " ms (camera frame " + h.n + "), " + w + "x" + hh + (window ? ", a window at " + at[0][0] + "," + at[0][1] : ", in four quarters") + "; " + (h.tone == null ? "" : h.tone.text()));
    }

    /** stats thread: the frame's measures, the loops' food, the choice of frames kept, and on to the readers. */
    private void measure(final Frame f, final TestRun.Rec rec, final TestRun r) {
        long s0 = System.nanoTime();
        stats.measure(f.y, f.w, f.h, f.stride, patchX, patchY);
        rec.sharp = stats.sharp;
        rec.edge = stats.edge;
        rec.mean = stats.mean;
        rec.p1 = stats.p1;
        rec.p99 = stats.p99;
        rec.blown = stats.blown;
        rec.moved = stats.moved;
        rec.dx = stats.dx;
        rec.dy = stats.dy;
        rec.fit = stats.fit;
        rec.tilt = motion.tiltDegrees();
        rec.turn = motion.turn;
        rec.lux = motion.lux;
        rec.statMs = (int) ((System.nanoTime() - s0) / 1000000);
        Cam c = cam;
        if (c != null && rec.haveResult && rec.aeMode >= 0) c.measured(rec.mean, rec.sharp, rec.focus, rec.aeMode != CaptureResult.CONTROL_AE_MODE_OFF);
        boolean keep = false;
        if (r != null && recOn && run == r && f.ts >= r.t0 && keepIdx < keepAt.length && (f.ts - r.t0) / 1000000 >= keepAt[keepIdx]) {
            keepIdx++;
            keep = true;
        }
        if (keep) {
            f.keep();
            diskPending.incrementAndGet();
            final int k = keepIdx;
            final Runnable job = () -> {
                try {
                    // .y8d: the grey plane row by row, each byte as its difference from the byte to its left (the row's
                    // first byte as it is), modulo 256 - nothing is lost, and the zip packs it about a third smaller
                    String name = String.format(Locale.US, "frame-%02d-%dms-%dx%d.y8d", k, (f.ts - r.t0) / 1000000, f.w, f.h);
                    File file = new File(getCacheDir(), name);
                    byte[] line = new byte[f.w];
                    try (OutputStream o = new BufferedOutputStream(new FileOutputStream(file), 1 << 16)) {
                        for (int row = 0; row < f.h; row++) {
                            int at = row * f.stride;
                            line[0] = f.y[at];
                            for (int x = 1; x < f.w; x++) line[x] = (byte) (f.y[at + x] - f.y[at + x - 1]);
                            o.write(line, 0, f.w);
                        }
                    }
                    r.kept.add(file);
                    rec.keptAs = rec.keptAs == null ? name : rec.keptAs + " " + name;
                } catch (Throwable e) {
                    r.event(SystemClock.elapsedRealtimeNanos(), "frame-not-kept", String.valueOf(e));
                } finally {
                    f.release();
                    diskPending.decrementAndGet();
                }
            };
            try {
                diskX.execute(job);
            } catch (Throwable e) {
                f.release();
                diskPending.decrementAndGet();
            }
        }
        if (r != null && recOn && run == r && f.ts >= r.t0 && f.ts - lastViewTs >= 1000000000L && r.views.size() < 90) {
            lastViewTs = f.ts;
            try {
                // what the camera saw, small (every 4th dot each way), as a JPEG: to see where the phone was aimed through the test
                int vw = (f.w / 4) & ~1, vh = (f.h / 4) & ~1;
                byte[] nv = new byte[vw * vh * 3 / 2];
                for (int y = 0; y < vh; y++) {
                    int at = (y * 4 + 1) * f.stride + 1, to = y * vw;
                    for (int x = 0; x < vw; x++, at += 4) nv[to + x] = f.y[at];
                }
                java.util.Arrays.fill(nv, vw * vh, nv.length, (byte) 128);
                java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream(160000);
                new android.graphics.YuvImage(nv, android.graphics.ImageFormat.NV21, vw, vh, null).compressToJpeg(new android.graphics.Rect(0, 0, vw, vh), 80, bo);
                r.views.add(new Object[]{String.format(Locale.US, "view-%02d-%dms.jpg", r.views.size() + 1, (f.ts - r.t0) / 1000000), bo.toByteArray()});
            } catch (Throwable ignored) {
            }
        }
        OurReader o = ours;
        Cam.Info ci = info;
        if (!(ci != null && ci.full && o != null && o.ready())) readers.offer(f, keep);     // full-sensor mode is our reader's
        last = rec;
    }

    // ------------------------------------------------------------------------------------------- what the readers say

    @Override
    public void read(Readers.Result res) {
        readFrames.incrementAndGet();
        TestRun.Rec rec = recOf(res.ts);
        Cam.Info i = info;
        TestRun r = run;
        boolean in = r != null && rec != null && res.ts >= r.t0 && (res.ts <= r.t1 || r.t1 == 0) && r.frames.contains(rec);
        int certs = 0, newly = 0;
        long sx = 0, sy = 0;
        List<Float> lens = new ArrayList<>();
        int[] idx = new int[res.hits.size()];
        int[][] corners = new int[res.hits.size()][];
        long ms = r == null ? 0 : (res.ts - r.t0) / 1000000;
        int step = rec == null ? -1 : rec.step;
        if (in && r.test.zoomSteps != null && rec.zoom > 0) {           // the frames just after a change still carry the zoom before
            for (int k = 0; k < r.test.zoomSteps.length; k++) if (Math.abs(r.test.zoomSteps[k] - rec.zoom) < 0.03f * r.test.zoomSteps[k]) step = k;
        }
        for (int k = 0; k < res.hits.size(); k++) {
            GoogleReader.Hit h = res.hits.get(k);
            String[] cert = Certs.certOf(h.text, h.format);
            float len = 0;
            if (h.format == Certs.F_CODE128 || h.format == Certs.F_ITF) {
                double a = Math.hypot(h.xy[2] - h.xy[0], h.xy[3] - h.xy[1]), b = Math.hypot(h.xy[4] - h.xy[2], h.xy[5] - h.xy[3]);
                len = (float) Math.max(a, b);
            }
            boolean counted = false;
            if (cert != null) {
                certs++;
                sx += (h.xy[0] + h.xy[4]) / 2;
                sy += (h.xy[1] + h.xy[5]) / 2;
                if (len > 0) lens.add(len * (cert[0].equals("psa") ? 18.4f / 17.5f : 1f));       // as if every code were CGC's 18.4 mm
            }
            if (in) {
                synchronized (r.codes) {
                    if (cert != null && step >= 0) {
                        java.util.Set<String> set = r.stepCodes.get(step);
                        if (set == null) r.stepCodes.put(step, set = new java.util.HashSet<>());
                        set.add(cert[1]);
                    }
                    String key = h.format + ":" + h.text;
                    TestRun.Code c = r.codes.get(key);
                    if (c == null) {
                        c = new TestRun.Code();
                        c.text = cert != null ? cert[1] : h.text;
                        c.format = h.format;
                        c.kind = cert == null ? null : cert[0];
                        c.sheet = cert == null ? -1 : Certs.sheetOf(cert[1]);
                        c.index = r.codeList.size();
                        c.firstMs = ms;
                        r.codes.put(key, c);
                        r.codeList.add(c);
                    }
                    c.frames++;
                    if (res.kind == 'W') c.byW++;
                    else if (res.kind == 'Q') c.byQ++;
                    else c.byN++;
                    if (len > 0) {
                        c.minLen = Math.min(c.minLen, Math.round(len));
                        c.maxLen = Math.max(c.maxLen, Math.round(len));
                    }
                    if (!c.counted && c.kind != null && c.frames >= (h.format == Certs.F_ITF ? 3 : 2)) {
                        c.counted = true;
                        c.countedMs = ms;
                        newly++;
                    }
                    counted = c.counted;
                    idx[k] = c.index;
                    corners[k] = h.xy;
                }
            }
            overlay.add(h.xy, cert == null ? Color.rgb(255, 90, 90) : counted || !in ? Color.rgb(60, 230, 110) : Color.rgb(255, 210, 60));
        }
        float inches = -1;
        if (!lens.isEmpty() && i != null && i.focalMm > 0 && i.sensorWmm > 0) {
            Collections.sort(lens);
            float med = lens.get(lens.size() / 2);
            float zf = i.bound ? 1f : rec != null && rec.zoom > 0 ? rec.zoom : want.zoom;
            double fpx = i.focalMm * i.w / i.sensorWmm * zf;
            inches = (float) (fpx * 18.4 / med / 25.4);
        }
        if (certs > 0) {
            patchX = (int) (sx / certs);
            patchY = (int) (sy / certs);
        }
        liveFound = res.hits.size();
        liveCerts = certs;
        liveReadMs = res.ms;
        liveKind = res.kind;
        if (inches > 0) liveInches = inches;
        else if (certs == 0) liveInches = -1;
        if (rec != null) {
            rec.kind = res.kind;
            rec.readMs = res.ms;
            rec.copyMs = res.copyMs;
            rec.reader = res.reader;
            rec.found = res.hits.size();
            rec.certs = certs;
            rec.inches = inches;
            rec.newCounted = newly;
            if (in) {
                rec.codeIdx = idx;
                rec.corners = corners;
            }
        }
        if (newly > 0 && tone != null) {
            try {
                tone.startTone(ToneGenerator.TONE_PROP_BEEP, 40);
            } catch (Throwable ignored) {
            }
        }
        overlay.postInvalidate();
    }

    // ------------------------------------------------------------------------------------------ what OUR reader says

    private static int rank(char cls) {
        return cls == 'A' ? 4 : cls == 'B' ? 3 : cls == 'C' ? 2 : 1;
    }

    private int oursUnread(TestRun r) {
        OurReader o = ours;
        return o == null ? 0 : o.unread(r.t0, r.t1);
    }

    @Override
    public void readerEvent(String what, String detail) {
        TestRun r = run;
        if (r != null && (recOn || state == SAVING)) r.event(SystemClock.elapsedRealtimeNanos(), what, detail);
    }

    /** A reader thread: one raw picture is through. One entry a code (the pieces overlap), the surest reading. */
    @Override
    public void frame(OurReader.RFrame f) {
        oursFrames.incrementAndGet();
        Cam.Info i = info;
        TestRun r = run;
        TestRun.Rec rec = recOf(f.ts);
        boolean in = r != null && r.ourOn && f.ts >= r.t0 && (r.t1 == 0 || f.ts <= r.t1);
        LinkedHashMap<String, OurReader.Read> best = new LinkedHashMap<>();
        int pieceMs = 0, np = 0;
        for (OurReader.Piece p : f.pieces) {
            if (p.ms >= 0) {
                pieceMs += p.ms;
                np++;
            }
            for (OurReader.Read x : p.reads) {
                String key = x.format + "|" + x.text;
                OurReader.Read have = best.get(key);
                if (have == null || rank(x.cls) > rank(have.cls)) best.put(key, x);
            }
        }
        // the step: the one running when the frame came - or the one before, while its shutter is still the frame's
        int step = rec == null ? curStep : rec.step;
        long exp = rec != null && rec.expNs > 0 ? rec.expNs : f.expNs;
        if (in && r.test.shutterSteps != null && step > 0 && step < r.test.shutterSteps.length && exp > 0) {
            long mine = r.test.shutterSteps[step], before = r.test.shutterSteps[step - 1];
            boolean isMine = mine > 0 && Math.abs(exp - mine) < mine * 0.12, isBefore = before > 0 ? Math.abs(exp - before) < before * 0.12 : !isMine;
            if (!isMine && isBefore) step--;
        }
        int right = 0, other = 0, newly = 0, strong = 0;
        long sx = 0, sy = 0;
        int nc = 0;
        List<Float> lens = new ArrayList<>(), all = new ArrayList<>();      // the codes' lengths: of the sure and strong readings (the scanner's measure), of every reading (the distance shown)
        List<float[]> aimPts = new ArrayList<>();                           // ...and where those sure and strong readings lie: {x, y, length}
        for (OurReader.Read x : best.values()) {
            int fmt = "Code128".equals(x.format) ? Certs.F_CODE128 : "ITF".equals(x.format) ? Certs.F_ITF : "QRCode".equals(x.format) ? Certs.F_QR : "DataMatrix".equals(x.format) ? Certs.F_DM : Certs.F_OTHER;
            String[] cert = Certs.certOf(x.text, fmt);
            float len = 0;
            if (fmt == Certs.F_CODE128 || fmt == Certs.F_ITF) len = (float) Math.max(Math.hypot(x.xy[2] - x.xy[0], x.xy[3] - x.xy[1]), Math.hypot(x.xy[4] - x.xy[2], x.xy[5] - x.xy[3]));
            boolean solid = x.cls != 'D', sure = x.cls == 'A' || x.cls == 'B';
            int sheet = cert == null ? -1 : Certs.sheetOf(cert[1]);
            if (cert != null) {
                if (sheet >= 0) right++;
                else other++;
                sx += (x.xy[0] + x.xy[4]) / 2;
                sy += (x.xy[1] + x.xy[5]) / 2;
                nc++;
                if (len > 0) all.add(len * (cert[0].equals("psa") ? 18.4f / 17.5f : 1f));
                if (sure) {
                    strong++;
                    if (len > 0) {
                        float ln = len * (cert[0].equals("psa") ? 18.4f / 17.5f : 1f);
                        lens.add(ln);
                        aimPts.add(new float[]{(x.xy[0] + x.xy[2] + x.xy[4] + x.xy[6]) / 4f, (x.xy[1] + x.xy[3] + x.xy[5] + x.xy[7]) / 4f, ln});
                    }
                }
            }
            boolean counted = false;
            if (in) {
                synchronized (r.ourCodes) {
                    if (cert != null) {
                        int sk = r.stepNames.isEmpty() ? -1 : Math.max(0, step);
                        java.util.Set<String> set = r.ourStepCodes.get(sk);
                        if (set == null) r.ourStepCodes.put(sk, set = new java.util.HashSet<>());
                        set.add(cert[1]);
                    }
                    String key = x.format + "|" + x.text;
                    TestRun.OCode c = r.ourCodes.get(key);
                    if (c == null) {
                        c = new TestRun.OCode();
                        c.text = cert != null ? cert[1] : x.text;
                        c.format = x.format;
                        c.kind = cert == null ? null : cert[0];
                        c.sheet = sheet;
                        c.index = r.ourList.size();
                        c.firstMs = (f.ts - r.t0) / 1000000;
                        r.ourCodes.put(key, c);
                        r.ourList.add(c);
                    }
                    c.frames++;
                    c.cls[4 - rank(x.cls)]++;
                    if (f.smooth) c.smoothed++;
                    else c.plain++;
                    c.points += TestRun.POINTS[4 - rank(x.cls)];
                    if (solid) c.solid = true;
                    if (x.fit > c.bestFit) c.bestFit = x.fit;
                    if (len > 0) {
                        c.minLen = Math.min(c.minLen, Math.round(len));
                        c.maxLen = Math.max(c.maxLen, Math.round(len));
                    }
                    if (!c.counted && c.kind != null && c.solid && c.points >= 2f) {
                        c.counted = true;
                        c.countedMs = (f.ts - r.t0) / 1000000;
                        newly++;
                    }
                    counted = c.counted;
                }
            }
            int[] half = new int[8];
            for (int k = 0; k < 8; k++) half[k] = x.xy[k] / 2;          // the screen's boxes are drawn in the added-up picture's dots
            overlay.add(half, cert == null ? Color.rgb(255, 90, 90) : counted || !in && sure ? Color.rgb(60, 230, 110) : Color.rgb(255, 210, 60));
        }
        if (in) {
            synchronized (r.ourCodes) {
                r.ourStep.put(f.seq, new int[]{step, right});
            }
            r.ourFrames.add(f);
        }
        if (nc > 0) {
            oursCentre = new int[]{(int) (sx / nc), (int) (sy / nc)};
            patchX = (int) (sx / nc / 2);
            patchY = (int) (sy / nc / 2);
        }
        float inches = -1;
        if (!all.isEmpty() && i != null && i.focalMm > 0 && i.sensorWmm > 0 && f.w > 0) {
            Collections.sort(all);
            inches = (float) (i.focalMm * f.w / i.sensorWmm * 18.4 / all.get(all.size() / 2) / 25.4);
        }
        int fm = focusMode;
        if (in && pilotOn && fm == TestPlan.FOCUS_AIMED) {
            final int[] reg;
            final String why;
            synchronized (aim) {
                reg = aim.region(aimPts, f.w, f.h, FocusAim.FAR);
                why = aim.why;
            }
            if (reg != null) ui.post(() -> aimAt(reg, why));
        } else if (in && pilotOn && fm == TestPlan.FOCUS_HAND) {
            // the codes' distances by their size; what is asked now holds from the picture after the next (the next is being taken already)
            double fpx = i == null || f.w <= 0 ? 0 : i.fxFull > 0 && i.fullW > 0 ? (double) i.fxFull * f.w / i.fullW : i.focalMm > 0 && i.sensorWmm > 0 ? i.focalMm * f.w / i.sensorWmm : 0;
            final float to;
            final String why;
            final int stepNow = curStep;
            synchronized (aim) {
                aim.depths(lens, fpx > 0 ? (float) (1000 / (fpx * 18.4)) : 0);
                to = aim.lens();
                why = aim.depthWhy();
            }
            ui.postDelayed(() -> lensTo(to, why, stepNow), 60);        // after the reader's next picture has been taken (it asks for one the moment it is free): the lens then has that picture's reading time to move
        }
        codeLen = Pilot.codeLen(codeLen, lens);
        if (strong > 0) lastReadMs = SystemClock.elapsedRealtime();
        OurReader me = ours;
        if (me != null) me.codeLen = pilotOn ? codeLen : 0;         // the reader knows the codes' size only as the scanner
        if (inches > 0) liveInches = inches;
        else if (nc == 0) liveInches = -1;
        if (rec != null && inches > 0) rec.inches = inches;
        oursRight = right;
        oursOther = other;
        oursIso = f.iso;
        oursSmooth = f.smooth;
        oursGrain = f.grain;
        oursLevel = f.level;
        oursRule = f.rule;
        oursSame = f.same;
        oursWholeMs = f.doneNs > 0 && f.firstNs > 0 ? (int) ((f.doneNs - f.firstNs) / 1000000) : -1;
        oursPieceMs = np > 0 ? pieceMs / np : -1;
        if (newly > 0 && tone != null) {
            try {
                tone.startTone(ToneGenerator.TONE_PROP_BEEP, 40);
            } catch (Throwable ignored) {
            }
        }
        overlay.postInvalidate();
    }

    // ----------------------------------------------------------------------------------------- the numbers on screen

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            long now = SystemClock.elapsedRealtime();
            if (now - rateAt >= 1000) {
                double secs = (now - rateAt) / 1000.0;
                camFps = (float) (camFrames.getAndSet(0) / secs);
                readFps = (float) (readFrames.getAndSet(0) / secs);
                oursFps = oursFps * 0.5f + 0.5f * (float) (oursFrames.getAndSet(0) / secs);
                rateAt = now;
            }
            Cam.Info i = info;
            TestRun.Rec l = last;
            StringBuilder sb = new StringBuilder();
            if (!camOn) sb.append(checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED ? "Allow the camera to begin." : "Starting the camera…");
            else if (i == null) sb.append("Setting the camera up…");
            else {
                String lens = l != null && l.lens != null ? l.lens : i.lens;
                sb.append(i.full ? "FULL SENSOR " + i.fullW + "x" + i.fullH + " raw" : i.bound ? "lens " + i.lens + " alone" : "auto, now lens " + (lens == null ? "?" : lens)).append(String.format(Locale.US, " · %dx%d · %.0f f/s · read %.1f/s", i.w, i.h, camFps, readFps));
                if (l != null) {
                    sb.append('\n').append(l.expNs > 0 ? CamInfo.shutter(l.expNs) : "?").append(" ISO ").append(l.iso > 0 ? String.valueOf(l.iso) : "?")
                            .append(l.boost > 100 ? " +" + (l.boost - 100) + "%" : "").append(l.aeMode == 0 ? " (set)" : "");
                    if (l.focus >= 0) sb.append(l.focus > 0.01f ? String.format(Locale.US, " · focus %.2f m", 1 / l.focus) : " · focus far").append(l.lensState == 1 ? " moving" : "").append(l.afMode == 0 ? " (set)" : "");
                    if (l.zoom > 0) sb.append(String.format(Locale.US, " · %.1fx", l.zoom));
                    sb.append('\n').append("sharp ").append(l.sharp).append(" · bright ").append(l.mean);
                    if (l.blown > 4) sb.append(" · glare ").append(l.blown / 10.0).append('%');
                    if (l.moved) sb.append(String.format(Locale.US, " · moving %.0f", Math.hypot(l.dx, l.dy) * Math.max(1, camFps)));
                    if (l.tilt >= 0) sb.append(String.format(Locale.US, " · tilt %.0f°", l.tilt));
                    try {
                        Object lz = l.vend == null ? null : l.vend[TestRun.V_LASER];
                        if (lz instanceof float[] && ((float[]) lz).length >= 3 && ((float[]) lz)[1] > 0)
                            sb.append(String.format(Locale.US, " · laser %.0f-%.0f in", ((float[]) lz)[1] * 39.37f, ((float[]) lz)[2] * 39.37f));
                    } catch (Throwable ignored) {
                    }
                }
                OurReader o = ours;
                if (i.full && o != null && o.ready()) {
                    sb.append('\n').append(String.format(Locale.US, "OUR READER %.1f pictures/s", oursFps));
                    if (oursWholeMs >= 0) sb.append(String.format(Locale.US, " (%d ms a picture, %d a piece)", oursWholeMs, oursPieceMs));
                    sb.append(": ").append(oursRight).append(" on the sheets");
                    if (oursOther > 0) sb.append(" + ").append(oursOther).append(" other");
                    if (oursGrain >= 0) sb.append(String.format(Locale.US, " · grain %.3f", oursGrain));
                    if (oursLevel > 0) sb.append(oursLevel > 1 ? " smoothed twice" : " smoothed");
                    if (!oursSame) sb.append(oursRule == 'A' ? ", the old way" : ", the new way");
                } else {
                    if (i.full) sb.append('\n').append("our reader is not up").append(o == null || o.lastError.isEmpty() ? " yet" : ": " + o.lastError);
                    sb.append('\n').append("last read (").append(liveKind == 0 ? '-' : liveKind).append(", ").append(liveReadMs).append(" ms): ").append(liveCerts).append(" slab numbers");
                    if (liveFound > liveCerts) sb.append(" + ").append(liveFound - liveCerts).append(" other");
                }
                if (liveInches > 0) sb.append(String.format(Locale.US, " · about %.0f in", liveInches));
                if (notTaken.get() > 0 && state == RECORDING) sb.append(" · behind");
                if (!i.note.isEmpty()) sb.append('\n').append(i.note);
            }
            if (!problem.isEmpty()) sb.append('\n').append(problem);
            hud.setText(sb);
            TestRun r = run;
            if (state == RECORDING && r != null) {
                int[] t = r.ourOn ? r.ourTally() : r.tally();
                TestPlan.Test tp = plan.get(testIdx);
                double secs = (now - recStartMs) / 1000.0;
                int cs = curStep;
                big.setText(String.format(Locale.US, "REC %.0f%s · %s%d", secs, tp.seconds > 0 ? " / " + tp.seconds : "", cs >= 0 && cs < tp.steps() ? tp.stepName(cs) + " · " : "", t[0]) + (t[2] > 0 ? " (" + t[2] + " off-sheet)" : ""));
            }
            ui.postDelayed(this, 250);
        }
    };

    // ------------------------------------------------------------------------------------------------- coming, going

    private void maybeStart() {
        if (camOn || !resumed || !surfaceReady) return;
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) return;
        camOn = true;
        statsX = Executors.newSingleThreadExecutor();
        diskX = Executors.newSingleThreadExecutor();
        statsPending.set(0);
        diskPending.set(0);
        motion.start();
        readers.start(2);
        if (ours != null && stage != null) ours.start(stage, OUR_THREADS);
        cam = new Cam(this, this);          // a fresh one each time: the one before may still be closing on its own thread
        cam.start(surface.getHolder(), want);
    }

    private void halt() {
        if (!camOn) return;
        camOn = false;
        if (state == RECORDING || state == COUNTDOWN) {
            ui.removeCallbacks(ender);
            ui.removeCallbacks(stepper);
            ui.removeCallbacks(grabber);
            ui.removeCallbacks(phoneLogger);
            ui.removeCallbacks(count);
            recOn = false;
            pilotOff();
            if (ours != null) ours.gapMs = 1200;
            TestRun r = run;
            run = null;
            if (r != null) r.deleteKept();
            motion.end();
            state = IDLE;
            big.setText("");
            result.setText("The test was broken off (the app left the screen). Run it again.");
            paintRec();
        }
        if (ours != null) ours.stop();
        cam.stop();
        readers.stop();
        motion.stop();
        statsX.shutdown();
        diskX.shutdown();
        info = null;
        last = null;
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        maybeStart();
    }

    @Override
    protected void onPause() {
        resumed = false;
        halt();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        ui.removeCallbacksAndMessages(null);
        try {
            if (tone != null) tone.release();
        } catch (Throwable ignored) {
        }
        super.onDestroy();
    }

    /** The photo picked: packed untouched into a file (or several, each small enough for a chat) in Downloads/SlabScanner. */
    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_PHOTO || result != RESULT_OK || data == null || data.getData() == null) return;
        final Uri src = data.getData();
        this.result.setText("Packing the photo…");
        new Thread(() -> {
            String said;
            final ArrayList<Uri> uris = new ArrayList<>();
            final ArrayList<String> names = new ArrayList<>();
            final ArrayList<Long> sizes = new ArrayList<>();
            File tmp = new File(getCacheDir(), "photo.tmp");
            try {
                String orig = "photo.jpg";
                try (android.database.Cursor c = getContentResolver().query(src, new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                    if (c != null && c.moveToFirst() && c.getString(0) != null) orig = c.getString(0).replaceAll("[^A-Za-z0-9._-]", "_");
                } catch (Throwable ignored) {
                }
                long total = 0;
                byte[] buf = new byte[1 << 16];
                try (java.io.InputStream in = getContentResolver().openInputStream(src); OutputStream o = new FileOutputStream(tmp)) {
                    if (in == null) throw new IllegalStateException("the photo could not be opened");
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        o.write(buf, 0, n);
                        total += n;
                    }
                }
                final long part = PART_BYTES;
                final int parts = (int) Math.max(1, (total + part - 1) / part);
                String base = "slab-android-" + BuildConfig.SLAB_VERSION + "-photo-" + new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date());
                for (int k = 0; k < parts; k++) {
                    final long from = k * part, len = Math.min(part, total - from);
                    final String entry = parts == 1 ? orig : orig + ".part" + (k + 1) + "of" + parts;
                    String nm = base + (parts == 1 ? "" : "-" + (k + 1) + "of" + parts) + ".zip";
                    final long[] bytes = {0};
                    Uri u = Share.save(this, nm, "application/zip", os -> {
                        Share.Counting cnt = new Share.Counting(os);
                        java.util.zip.ZipOutputStream zip = new java.util.zip.ZipOutputStream(cnt);
                        zip.setLevel(java.util.zip.Deflater.NO_COMPRESSION);
                        zip.putNextEntry(new java.util.zip.ZipEntry(entry));
                        try (java.io.RandomAccessFile ra = new java.io.RandomAccessFile(tmp, "r")) {
                            ra.seek(from);
                            long left = len;
                            byte[] b2 = new byte[1 << 16];
                            while (left > 0) {
                                int n = ra.read(b2, 0, (int) Math.min(b2.length, left));
                                if (n <= 0) break;
                                zip.write(b2, 0, n);
                                left -= n;
                            }
                        }
                        zip.closeEntry();
                        zip.finish();
                        zip.flush();
                        cnt.flush();
                        bytes[0] = cnt.count;
                    });
                    uris.add(u);
                    names.add(nm);
                    sizes.add(bytes[0]);
                }
                said = String.format(Locale.US, "The photo %s (%.1f MB) is packed untouched and added to the list to send:", orig, total / 1048576.0);
            } catch (Throwable e) {
                said = "THE PHOTO COULD NOT BE PACKED: " + e;
            }
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            final String s2 = said;
            ui.post(() -> {
                StringBuilder sb = new StringBuilder(s2);
                for (int k = 0; k < uris.size(); k++) {
                    remember(uris.get(k), names.get(k), sizes.get(k));
                    sb.append("\n  ").append(names.get(k)).append(String.format(Locale.US, " (%.1f MB)", sizes.get(k) / 1048576.0));
                }
                this.result.setText(sb);
                refreshSend();
            });
        }, "photo").start();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        maybeStart();
    }

    @Override
    public void surfaceCreated(SurfaceHolder h) {
    }

    @Override
    public void surfaceChanged(SurfaceHolder h, int format, int w, int hh) {
        // the size was fixed before the surface was made, so this is it; should the phone hand over another size the
        // camera is started all the same (the picture may then look stretched) and the first screen's line says so
        if (w != pv.getWidth() || hh != pv.getHeight()) problem = "the screen's picture is " + w + "x" + hh + ", asked for " + pv.getWidth() + "x" + pv.getHeight();
        surfaceReady = true;
        maybeStart();
    }

    @Override
    public void surfaceDestroyed(SurfaceHolder h) {
        surfaceReady = false;
        halt();
    }
}
