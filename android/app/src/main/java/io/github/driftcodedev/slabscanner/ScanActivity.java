package io.github.driftcodedev.slabscanner;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.hardware.camera2.CaptureResult;
import android.hardware.camera2.TotalCaptureResult;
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
import android.util.Size;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * THE SCANNER ITSELF (a9, 2026-12-16): the website's phone app in a web view - the same app as on the iPhone, with its
 * Show, Scan, tables and slab sheets - and, behind its Record button, this phone's own camera and reader.
 *
 * HOW THE TWO TALK. The page finds itself inside the app by the object "SscAndroid" (page/app/app.js: NATIVE) and then
 * behaves as in the iPhone app: Record posts {cmd: "scanStart", title} and the camera screen below opens; every slab
 * number the app COUNTS goes back as sscNativeIn.read(text, kind), one it takes back as sscNativeIn.unread; the page
 * sends its list of the slabs read ({cmd: "feed"}) for the camera screen to show; Stop calls sscNativeIn.stop(), the
 * page ends its recording and posts {cmd: "scanStop"}. a13: "Browse the app" on the camera screen makes it a small window
 * with the page in front (setMini: sscNativeIn.mini(true/false) to the page; {cmd: "scanFull"}, {cmd: "miniHide"} from it).
 * {cmd: "test"} opens the test recorder (TestActivity), {cmd: "tools"}
 * the app's first screen (a12: its update, the tests, the scanner's data), {cmd:
 * "review"} the website's own Review of a card in a second web view over the app.
 *
 * WHAT READS. The four test rounds settled it: the main camera's full sensor (50 megapixels raw, 1x: 2x's detail with
 * 1x's view, no aiming), our own reader on every picture it can take (OurReader: about 2.5 a second), the shutter by
 * rule from the light and the size of the codes (TestPlan.policy), grainy pictures read the new way, and a number
 * counted by points with one place holding one code (Counter). Counted at 2 and 2.5 ft while moving: 160-184 of 200
 * printed codes in 30 s, none wrong; at a true 3 ft (the codes 30-33 in from the lens, a thin bar 1.4 dots) 76.
 *
 * THE SHUTTER WHILE SCANNING. The phone's own exposure runs for the first second (that is the measure of the light);
 * then the rule's shutter, the sensitivity following the raw picture's white (Cam.whiteServo). When nothing has been
 * read for a while the light is measured again (Cam.meter). IN LOW LIGHT - where even ISO 5,000 would leave the
 * shutter much slower than the smear allows (his dim room, a tenth of his usual light: 15 codes counted while moving)
 * - a slow, clean shutter is taken instead and the screen says to hold still over each group. (a10: that conduct is
 * Pilot's, shared with the tests that run "as the scanner".)
 *
 * WHAT IT LEAVES BEHIND (a10). Every recording writes a small file of what happened (ScanLog: every picture read and
 * every reading in it, what counted and when, the shutter's changes, the hints, what the page did, small pictures of
 * the camera's view) into the app's own folder; the first screen's "Send the scanner's data" hands it over.
 */
public class ScanActivity extends Activity implements Cam.Sink, OurReader.Out, SurfaceHolder.Callback {
    static final String SITE = "https://driftcodedev.github.io/biotech-catelog/";
    static final String APP_URL = SITE + "app/";
    private static final int THREADS = 4, PICK_FILE = 72;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private FrameLayout root, scan, review;
    private WebView web, reviewWeb;
    private SurfaceView surface;
    private Overlay overlay;
    private TextView title, clock, count, hint, status, reviewTitle, miniBadge;
    private LinearLayout feedBox, topBar, bottomBar;
    private Button stop, browse;
    private boolean mini, miniOk;           // a13: the camera as a small window, the page in front (see setMini)
    private int fullW, fullH;
    private static final int MINI_W = 96, MINI_H = 128, MINI_EDGE = 2;
    private ToneGenerator tone;
    private ValueCallback<Uri[]> filePick;
    private View updateBar;
    private long updateLookMs;
    private boolean updateHidden;

    private Cam cam;
    private OurReader ours;
    private Cam.Want want = new Cam.Want();
    private volatile Cam.Info info;
    private ExecutorService statsX;
    private final AtomicInteger statsPending = new AtomicInteger();
    private final FrameStats stats = new FrameStats();
    private Size pv;
    private boolean resumed, surfaceReady, camOn, scanning, asking;
    private final Pilot pilot = new Pilot();
    private ScanLog log;
    private String lastHint = "";
    private long lastSampleMs;
    private int consoleLines;
    private volatile boolean aeOn = true;
    private volatile float focusNow = -1, codeLen;
    private volatile long expNow, lastReadMs, camOpenedMs;
    private volatile int isoNow, frameN;
    private volatile float sharpNow = -1, meanNow = -1;
    private long scanStartMs;
    private Counter counter = new Counter();
    private int pictures, lastRight;
    private float grainNow = -1;
    private String problem = "", scanTitle = "";

    int dp(float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    private TextView text(float sp, int color) {
        TextView t = new TextView(this);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        return t;
    }

    // --------------------------------------------------------------------------------------------------- the screen

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        log = new ScanLog(BuildConfig.SLAB_VERSION, BuildConfig.SLAB_BUILD, Build.MODEL + " (Android " + Build.VERSION.RELEASE + ")", SystemClock.elapsedRealtime());
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(16, 18, 22));
        root.setFitsSystemWindows(true);

        web = new WebView(this);
        setUp(web);
        web.addJavascriptInterface(new Bridge(), "SscAndroid");
        web.setWebChromeClient(chrome);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // ---- the camera screen, over the page while a table is recorded
        scan = new FrameLayout(this);
        scan.setBackgroundColor(Color.BLACK);
        scan.setClickable(true);
        scan.setVisibility(View.GONE);
        pv = Cam.previewSize(this);
        int sw = getResources().getDisplayMetrics().widthPixels;
        int pw = sw, ph = sw * 4 / 3;
        fullW = pw;
        fullH = ph;
        surface = new SurfaceView(this);
        surface.getHolder().setFixedSize(pv.getWidth(), pv.getHeight());
        surface.getHolder().addCallback(this);
        scan.addView(surface, new FrameLayout.LayoutParams(pw, ph, Gravity.TOP | Gravity.CENTER_HORIZONTAL));
        overlay = new Overlay(this);
        scan.addView(overlay, new FrameLayout.LayoutParams(pw, ph, Gravity.TOP | Gravity.CENTER_HORIZONTAL));

        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setBackgroundColor(Color.argb(150, 0, 0, 0));
        top.setPadding(dp(12), dp(8), dp(12), dp(8));
        LinearLayout tl = new LinearLayout(this);
        tl.setOrientation(LinearLayout.VERTICAL);
        title = text(16, Color.WHITE);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        tl.addView(title);
        clock = text(13, Color.rgb(255, 120, 120));
        tl.addView(clock);
        top.addView(tl, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        count = text(34, Color.WHITE);
        count.setTypeface(Typeface.DEFAULT_BOLD);
        top.addView(count);
        topBar = top;
        scan.addView(top, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP));

        hint = text(15, Color.rgb(20, 20, 20));
        hint.setTypeface(Typeface.DEFAULT_BOLD);
        hint.setBackgroundColor(Color.rgb(255, 214, 80));
        hint.setPadding(dp(12), dp(8), dp(12), dp(8));
        hint.setVisibility(View.GONE);
        FrameLayout.LayoutParams hl = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP);
        hl.topMargin = dp(70);
        scan.addView(hint, hl);

        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.VERTICAL);
        bottom.setBackgroundColor(Color.rgb(16, 18, 22));
        bottom.setPadding(dp(12), dp(8), dp(12), dp(14));
        status = text(11, Color.rgb(140, 148, 160));
        status.setTypeface(Typeface.MONOSPACE);
        bottom.addView(status);
        feedBox = new LinearLayout(this);
        feedBox.setOrientation(LinearLayout.VERTICAL);
        feedBox.setPadding(0, dp(4), 0, dp(8));
        bottom.addView(feedBox);
        // a13: "Browse the app" beside the button that ends the recording (shown when the page can be browsed meanwhile)
        LinearLayout btns = new LinearLayout(this);
        btns.setOrientation(LinearLayout.HORIZONTAL);
        browse = new Button(this);
        browse.setText("Browse the app");
        browse.setAllCaps(false);
        browse.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        browse.setVisibility(View.GONE);
        browse.setOnClickListener(v -> setMini(true, true));
        btns.addView(browse, new LinearLayout.LayoutParams(0, dp(58), 1));
        stop = new Button(this);
        stop.setText("Stop");
        stop.setAllCaps(false);
        stop.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        stop.setOnClickListener(v -> askStop());
        btns.addView(stop, new LinearLayout.LayoutParams(0, dp(58), 1));
        bottom.addView(btns, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        bottomBar = bottom;
        FrameLayout.LayoutParams bl = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM);
        scan.addView(bottom, bl);
        // the small window's line: how many slabs so far
        miniBadge = text(14, Color.WHITE);
        miniBadge.setTypeface(Typeface.DEFAULT_BOLD);
        miniBadge.setGravity(Gravity.CENTER);
        miniBadge.setBackgroundColor(Color.argb(170, 0, 0, 0));
        miniBadge.setPadding(0, dp(3), 0, dp(3));
        miniBadge.setText("0 read");
        miniBadge.setVisibility(View.GONE);
        scan.addView(miniBadge, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM));
        scan.setSoundEffectsEnabled(false);
        scan.setOnClickListener(v -> {
            if (mini) setMini(false, true);          // a tap on the small window: the camera full again
        });
        root.addView(scan, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // ---- the website's Review, over the app
        review = new FrameLayout(this);
        review.setBackgroundColor(Color.WHITE);
        review.setClickable(true);
        review.setVisibility(View.GONE);
        LinearLayout rbar = new LinearLayout(this);
        rbar.setOrientation(LinearLayout.HORIZONTAL);
        rbar.setGravity(Gravity.CENTER_VERTICAL);
        rbar.setBackgroundColor(Color.rgb(16, 18, 22));
        rbar.setPadding(dp(12), dp(6), dp(8), dp(6));
        reviewTitle = text(15, Color.WHITE);
        reviewTitle.setTypeface(Typeface.DEFAULT_BOLD);
        reviewTitle.setSingleLine(true);
        rbar.addView(reviewTitle, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        Button done = new Button(this);
        done.setText("Done");
        done.setAllCaps(false);
        done.setOnClickListener(v -> review.setVisibility(View.GONE));
        rbar.addView(done);
        review.addView(rbar, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(56), Gravity.TOP));
        root.addView(review, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(root);
        try {
            tone = new ToneGenerator(AudioManager.STREAM_MUSIC, 50);
        } catch (Throwable ignored) {
        }
        ours = new OurReader(this, this);
        ours.smoothMode = OurReader.SMOOTH_AUTO;
        want.full = true;
        want.focus = Cam.FOCUS_AUTO;
        note("open", APP_URL);
        web.loadUrl(APP_URL);
    }

    /** into the scanner's record: something the page did or said */
    private void note(String what, String detail) {
        ScanLog l = log;
        if (l != null) l.page(SystemClock.elapsedRealtime(), what, detail);
    }

    /** ...something of the recording under way */
    private void mark(String what, String detail) {
        ScanLog l = log;
        if (l != null) l.event(SystemClock.elapsedRealtime(), what, detail);
    }

    /** the page's file boxes ("Read a video") */
    private final WebChromeClient chrome = new WebChromeClient() {
        @Override
        public boolean onConsoleMessage(ConsoleMessage m) {
            // the page's errors and warnings go into the scanner's record (the first 150 of a visit)
            if (m != null && (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR || m.messageLevel() == ConsoleMessage.MessageLevel.WARNING) && consoleLines++ < 150) {
                String src = String.valueOf(m.sourceId());
                note(m.messageLevel() == ConsoleMessage.MessageLevel.ERROR ? "console-error" : "console-warning", m.message() + " (" + src.substring(src.lastIndexOf('/') + 1) + ":" + m.lineNumber() + ")");
            }
            return false;
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (filePick != null) filePick.onReceiveValue(null);
            filePick = cb;
            try {
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                String[] types = p == null ? null : p.getAcceptTypes();
                i.setType(types != null && types.length > 0 && types[0] != null && types[0].contains("/") ? types[0] : "*/*");
                startActivityForResult(i, PICK_FILE);
            } catch (Throwable e) {
                filePick = null;
                return false;
            }
            return true;
        }
    };

    @SuppressLint("SetJavaScriptEnabled")
    private void setUp(WebView w) {
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportMultipleWindows(false);
        s.setAllowFileAccess(false);
        w.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                String scheme = u.getScheme() == null ? "" : u.getScheme(), host = u.getHost() == null ? "" : u.getHost();
                boolean mine = host.equals("driftcodedev.github.io") && String.valueOf(u.getPath()).startsWith("/biotech-catelog");
                if (mine || scheme.equals("about") || scheme.equals("blob") || scheme.equals("data")) return false;
                if (!req.isForMainFrame()) return false;
                if (scheme.equals("http") || scheme.equals("https") || scheme.equals("mailto") || scheme.equals("tel")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, u));     // every other link: the phone's browser
                    } catch (Throwable ignored) {
                    }
                }
                return true;
            }

            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                if (v == web) note("load-started", plain(url));
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                if (v == web) note("load-finished", plain(url));
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                if (v == web && req != null && err != null) note(req.isForMainFrame() ? "load-error" : "part-error", err.getErrorCode() + " " + err.getDescription() + " " + plain(String.valueOf(req.getUrl())));
            }

            @Override
            public void onReceivedHttpError(WebView v, WebResourceRequest req, WebResourceResponse res) {
                if (v == web && req != null && res != null) note(req.isForMainFrame() ? "load-http-error" : "part-http-error", res.getStatusCode() + " " + plain(String.valueOf(req.getUrl())));
            }

            @Override
            public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) {
                // the pages' process ended (the phone took its memory, or it crashed): a web view cannot be used again - make it anew
                if (v == web) note("page-process-gone", d != null && d.didCrash() ? "it crashed" : "the phone ended it");
                ui.post(() -> pageGone(v));
                return true;
            }
        });
    }

    /** an address without what follows ? or # (nothing of the page's own data goes into the record) */
    private static String plain(String url) {
        if (url == null) return "";
        int a = url.indexOf('?'), b = url.indexOf('#');
        int cut = a < 0 ? b : b < 0 ? a : Math.min(a, b);
        return cut < 0 ? url : url.substring(0, cut);
    }

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    private void pageGone(WebView v) {
        try {
            if (v == reviewWeb) {
                review.removeView(v);
                review.setVisibility(View.GONE);
                reviewWeb = null;
                v.destroy();
                return;
            }
            if (v != web) return;
            if (scanning) closeScanner("the page's process ended");
            int at = root.indexOfChild(web);
            root.removeView(web);
            web.destroy();
            web = new WebView(this);
            setUp(web);
            web.addJavascriptInterface(new Bridge(), "SscAndroid");
            web.setWebChromeClient(chrome);
            root.addView(web, Math.max(0, at), new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            web.loadUrl(APP_URL);
            Toast.makeText(this, "The app's page was restarted.", Toast.LENGTH_LONG).show();
        } catch (Throwable ignored) {
        }
    }

    // ----------------------------------------------------------------------------------------------- page -> app

    private final class Bridge {
        @JavascriptInterface
        public void post(final String json) {
            ui.post(() -> {
                try {
                    JSONObject o = new JSONObject(json);
                    String cmd = o.optString("cmd");
                    if ("feed".equals(cmd)) mark("page-feed", "the page shows " + o.optInt("n") + " slabs" + (o.optString("dup").isEmpty() ? "" : " · " + o.optString("dup")));
                    else note("command", cmd + ("scanStart".equals(cmd) ? " \"" + o.optString("title") + "\"" : ""));
                    if ("scanStart".equals(cmd)) openScanner(o.optString("title"), o.optInt("mini") != 0);
                    else if ("scanStop".equals(cmd)) closeScanner("the page stopped it");
                    else if ("scanFull".equals(cmd)) setMini(false, false);
                    else if ("scanMini".equals(cmd)) setMini(true, false);
                    else if ("miniHide".equals(cmd)) miniAway(o.optBoolean("on"));
                    else if ("feed".equals(cmd)) showFeed(o);
                    else if ("test".equals(cmd)) {
                        if (!scanning) startActivity(new Intent(ScanActivity.this, TestActivity.class));
                    } else if ("tools".equals(cmd)) {
                        if (!scanning) openTools();
                    } else if ("review".equals(cmd)) openReview(o.optString("cid"), o.optString("gk"), o.optString("name"));
                } catch (Throwable e) {
                    note("command-failed", String.valueOf(e));
                }
            });
        }

        /** which app this is (the page may show it) */
        @JavascriptInterface
        public String version() {
            return BuildConfig.SLAB_VERSION + " build " + BuildConfig.SLAB_BUILD;
        }
    }

    // ------------------------------------------------------------------------- the first screen, and a newer build

    /** The first screen (the app's update, the tests, the scanner's data), brought up over the scanner; Back returns here. */
    private void openTools() {
        try {
            startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));
        } catch (Throwable e) {
            note("tools-failed", String.valueOf(e));
        }
    }

    /**
     * a12: the app opens straight into the scanner, so the first screen's "Build N is ready" would go unseen. The scanner
     * looks for a newer build itself (at most every half hour) and, when there is one, lays a bar over the top of the
     * page: a tap goes to the first screen with its Update button, the cross puts the bar away for this visit.
     */
    private void lookForUpdate() {
        long now = SystemClock.elapsedRealtime();
        if (updateHidden || updateBar != null || (updateLookMs != 0 && now - updateLookMs < 30 * 60 * 1000L)) return;
        updateLookMs = now;
        new Thread(() -> {
            try {
                final Updater.Latest l = Updater.latest();
                if (l.run > Updater.ownBuild() && "success".equals(l.status)) ui.post(() -> showUpdateBar(l.run));
            } catch (Throwable ignored) {       // no signal: the next look
            }
        }, "update-look").start();
    }

    private void showUpdateBar(int run) {
        if (updateBar != null || updateHidden || isFinishing()) return;
        try {
            LinearLayout bar = new LinearLayout(this);
            bar.setOrientation(LinearLayout.HORIZONTAL);
            bar.setGravity(Gravity.CENTER_VERTICAL);
            bar.setBackgroundColor(Color.rgb(36, 84, 190));
            TextView t = text(15, Color.WHITE);
            t.setTypeface(Typeface.DEFAULT_BOLD);
            t.setText("Build " + run + " of the app is ready - tap to update");
            t.setPadding(dp(14), dp(12), dp(8), dp(12));
            t.setOnClickListener(v -> openTools());
            bar.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
            TextView x = text(18, Color.WHITE);
            x.setText("✕");
            x.setPadding(dp(14), dp(10), dp(16), dp(10));
            x.setOnClickListener(v -> {
                updateHidden = true;
                if (updateBar != null) root.removeView(updateBar);
                updateBar = null;
            });
            bar.addView(x);
            // over the page, under the camera screen and the Review
            root.addView(bar, Math.max(0, root.indexOfChild(web)) + 1, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP));
            updateBar = bar;
            note("update-bar", "build " + run);
        } catch (Throwable e) {
            note("update-bar-failed", String.valueOf(e));
        }
    }

    private void js(String code) {
        try {
            web.evaluateJavascript(code, null);
        } catch (Throwable ignored) {
        }
    }

    /**
     * a13 - BROWSING THE APP WHILE A TABLE IS RECORDED (2026-12-19, Brett: "I want the camera on and scanning barcodes ...
     * navigate the app as I'm scanning ... when I'm ready, I can just go back and hit done recording"). "Browse the app"
     * shrinks this camera screen to a small window at the bottom right, over the page: the camera and the reader go on as
     * they were (the picture's surface keeps its size and is only shown smaller), the page comes to the front and is told
     * (sscNativeIn.mini(true)) - it shows its own red strip with Camera and Done. A tap on the small window, the page's
     * Camera ({cmd: "scanFull"}) or Back makes it full again. While a slab's sheet or a pop-up is open on the page
     * ({cmd: "miniHide"}) the small window is moved off the screen, never hidden: hiding it would end the camera.
     */
    private void layoutMini(boolean on) {
        mini = on;
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) scan.getLayoutParams();
        FrameLayout.LayoutParams sp = (FrameLayout.LayoutParams) surface.getLayoutParams();
        FrameLayout.LayoutParams op = (FrameLayout.LayoutParams) overlay.getLayoutParams();
        final int all = ViewGroup.LayoutParams.MATCH_PARENT;
        if (on) {
            lp.width = dp(MINI_W + 2 * MINI_EDGE);
            lp.height = dp(MINI_H + 2 * MINI_EDGE);
            lp.gravity = Gravity.BOTTOM | Gravity.END;
            lp.rightMargin = dp(10);
            lp.bottomMargin = dp(76);                   // above the page's row of tabs (64) and a little
            sp.width = op.width = all;
            sp.height = op.height = all;
            scan.setPadding(dp(MINI_EDGE), dp(MINI_EDGE), dp(MINI_EDGE), dp(MINI_EDGE));
            scan.setBackgroundColor(Color.rgb(61, 214, 140));
        } else {
            lp.width = all;
            lp.height = all;
            lp.gravity = Gravity.TOP | Gravity.START;
            lp.rightMargin = 0;
            lp.bottomMargin = 0;
            sp.width = op.width = fullW;
            sp.height = op.height = fullH;
            scan.setPadding(0, 0, 0, 0);
            scan.setBackgroundColor(Color.BLACK);
        }
        topBar.setVisibility(on ? View.GONE : View.VISIBLE);
        bottomBar.setVisibility(on ? View.GONE : View.VISIBLE);
        if (on) hint.setVisibility(View.GONE);
        miniBadge.setVisibility(on ? View.VISIBLE : View.GONE);
        scan.setTranslationX(0);
        scan.setLayoutParams(lp);
        surface.setLayoutParams(sp);
        overlay.setLayoutParams(op);
    }

    private void setMini(boolean on, boolean tellPage) {
        if (!scanning || mini == on || (on && !miniOk)) return;
        layoutMini(on);
        mark("mini", on ? "the camera is a small window: the page is in front" : "the camera is full again");
        if (tellPage) js("window.sscNativeIn&&sscNativeIn.mini&&sscNativeIn.mini(" + (on ? "true" : "false") + ")");
    }

    /** the page has a sheet or a pop-up open: the small window out of its way (moved, not hidden - the camera goes on) */
    private void miniAway(boolean away) {
        if (!scanning || !mini) return;
        scan.setTranslationX(away ? dp(4000) : 0);
    }

    private void openScanner(String t, boolean canMini) {
        if (scanning) return;
        scanning = true;
        miniOk = canMini;
        layoutMini(false);
        browse.setVisibility(canMini ? View.VISIBLE : View.GONE);
        stop.setText(canMini ? "Done" : "Stop");
        miniBadge.setText("0 read");
        scanTitle = t == null ? "" : t;
        counter = new Counter();
        pictures = 0;
        lastRight = 0;
        codeLen = 0;
        pilot.reset();
        lastHint = "";
        problem = "";
        scanStartMs = SystemClock.elapsedRealtime();
        lastReadMs = scanStartMs;
        lastSampleMs = 0;
        log.begin(scanStartMs, scanTitle);
        title.setText(scanTitle);
        count.setText("0");
        clock.setText("REC 0:00");
        hint.setVisibility(View.GONE);
        status.setText("opening the camera…");
        feedBox.removeAllViews();
        synchronized (overlay.boxes) {
            overlay.boxes.clear();
        }
        scan.setVisibility(View.VISIBLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            asking = true;                  // (Android's question pauses the app: that must not end the recording)
            mark("camera-permission", "asked");
            requestPermissions(new String[]{Manifest.permission.CAMERA}, 1);
        }
        maybeStart();
        ui.removeCallbacks(tick);
        ui.postDelayed(tick, 400);
    }

    /** Stop was tapped here: the page ends its recording (and then tells us to close). Should it not answer, close anyway. */
    private void askStop() {
        if (!scanning) return;
        mark("stop-tapped", "");
        js("window.sscNativeIn&&sscNativeIn.stop()");
        ui.postDelayed(() -> closeScanner("Stop (the page did not answer)"), 600);
    }

    private void closeScanner(final String why) {
        if (!scanning) return;
        scanning = false;
        ui.removeCallbacks(tick);
        halt();
        scan.setVisibility(View.GONE);
        layoutMini(false);                  // (the next recording begins full)
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // the recording's record, written off the screen's thread
        final ScanLog l = log;
        final long now = SystemClock.elapsedRealtime();
        final List<String> codes;
        synchronized (this) {
            codes = ScanLog.codeLines(counter.codes.values());
        }
        final ScanLog.Done done = l.close(now, codes, why);     // (taken now: the next recording may begin before this one is written)
        final File dir = new File(getFilesDir(), ScanLog.DIR);
        new Thread(() -> l.write(done, dir), "scanlog").start();
    }

    private void showFeed(JSONObject o) {
        if (!scanning) return;
        count.setText(String.valueOf(o.optInt("n")));
        miniBadge.setText(o.optInt("n") + " read");
        feedBox.removeAllViews();
        String dup = o.optString("dup");
        if (!dup.isEmpty()) {
            TextView d = text(13, Color.rgb(255, 214, 80));
            d.setText(dup);
            feedBox.addView(d);
        }
        JSONArray items = o.optJSONArray("items");
        for (int k = 0; items != null && k < items.length() && k < 5; k++) {
            JSONArray it = items.optJSONArray(k);
            if (it == null) continue;
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setPadding(0, dp(3), 0, dp(3));
            TextView a = text(14, k == 0 ? Color.WHITE : Color.rgb(200, 205, 214));
            a.setText("✓ " + it.optString(0));
            a.setSingleLine(true);
            row.addView(a, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
            TextView b = text(14, Color.rgb(140, 200, 255));
            b.setText(it.optString(1));
            b.setPadding(dp(8), 0, 0, 0);
            row.addView(b);
            feedBox.addView(row);
        }
    }

    // ------------------------------------------------------------------------------------------------ the Review

    @SuppressLint("SetJavaScriptEnabled")
    private void openReview(String cid, String gk, String name) {
        if (cid.isEmpty() || gk.isEmpty() || scanning) return;
        String[] g = gk.split("\\|");
        if (g.length < 2) return;
        String key = cid + "|" + g[0] + "|" + g[1], hash = "#review/" + cid + "/" + g[0] + "/" + g[1];
        reviewTitle.setText(name == null || name.isEmpty() ? "Review" : name);
        review.setVisibility(View.VISIBLE);
        if (reviewWeb != null) {
            // the website is open already: its Review straight away (or, while it still asks for its password, after that)
            reviewWeb.evaluateJavascript("(typeof grReviewOpen === 'function') ? (grReviewOpen(" + JSONObject.quote(key) + "), 1) : (location.hash = " + JSONObject.quote(hash) + ", 0)", null);
            return;
        }
        reviewWeb = new WebView(this);
        setUp(reviewWeb);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        lp.topMargin = dp(56);
        review.addView(reviewWeb, lp);
        reviewWeb.loadUrl(SITE + hash);
    }

    // ------------------------------------------------------------------------------------------- camera and reader

    private void maybeStart() {
        if (camOn || !scanning || !resumed || !surfaceReady) return;
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) return;
        camOn = true;
        info = null;
        aeOn = true;
        statsX = Executors.newSingleThreadExecutor();
        statsPending.set(0);
        stats.forget();
        want = new Cam.Want();
        want.full = true;
        want.focus = Cam.FOCUS_AUTO;
        want.shutterNs = 0;                 // the phone's own exposure first: it measures the light
        camOpenedMs = 0;
        pilot.reset();
        ours.gapMs = 0;
        ours.codeLen = 0;
        ours.start(root, THREADS);
        cam = new Cam(this, this);          // a fresh one each time: the one before may still be closing on its own thread
        cam.start(surface.getHolder(), want);
    }

    private void halt() {
        if (!camOn) return;
        camOn = false;
        try {
            ours.stop();
        } catch (Throwable ignored) {
        }
        try {
            cam.stop();
        } catch (Throwable ignored) {
        }
        try {
            statsX.shutdown();
        } catch (Throwable ignored) {
        }
        info = null;
    }

    @Override
    public void opened(Cam.Info i) {
        info = i;
        camOpenedMs = SystemClock.elapsedRealtime();
        stats.forget();
        if (!i.full) problem = "This phone's camera gave no full-sensor picture: the scanner needs it.";
        OurReader o = ours;
        if (o != null) o.feed(cam, i.full);
        String c = (i.full ? "the full sensor " + i.fullW + "x" + i.fullH + " raw (read as " + i.w + "x" + i.h + " for the screen)" : "NOT the full sensor: " + i.w + "x" + i.h) + ", camera " + i.cameraId + (i.lens == null ? "" : " lens " + i.lens) + ", turned " + i.sensorOrientation + (i.note == null || i.note.isEmpty() ? "" : " · " + i.note);
        mark("camera-opened", c);
        ScanLog l = log;
        if (l != null) l.set(c, o == null ? "" : (o.ready() ? "ready, " + o.hello + " of " + THREADS + " threads" : "not ready yet" + (o.lastError.isEmpty() ? "" : ": " + o.lastError)) + " · smoothed from grain " + OurReader.SMOOTH_GRAIN + ", twice from " + OurReader.SMOOTH_HEAVY + " (not for codes under " + OurReader.SMALL_LEN + " dots); from grain " + OurReader.FIND_GRAIN + " the boxes are looked for in a more smoothed picture, rows agree to " + OurReader.FOLD_GRAINY + "%");
    }

    @Override
    public void failed(String why) {
        problem = why;
        mark("camera-failed", why);
        ui.post(() -> Toast.makeText(this, why, Toast.LENGTH_LONG).show());
    }

    @Override
    public void event(String what, String detail) {
        if ("camera-setup-refused".equals(what) || "request-failed".equals(what)) problem = what + ": " + detail;
        mark("camera: " + what, detail);
    }

    @Override
    public void readerEvent(String what, String detail) {
        if ("our-reader-gone".equals(what)) problem = detail;
        mark("reader: " + what, detail);
    }

    @Override
    public void result(TotalCaptureResult r, CaptureResult phys) {
        Integer v = r.get(CaptureResult.CONTROL_AE_MODE);
        if (v != null) aeOn = v != CaptureResult.CONTROL_AE_MODE_OFF;
        Float f = r.get(CaptureResult.LENS_FOCUS_DISTANCE);
        if (f != null) focusNow = f;
        Long l = r.get(CaptureResult.SENSOR_EXPOSURE_TIME);
        if (l != null) expNow = l;
        v = r.get(CaptureResult.SENSOR_SENSITIVITY);
        if (v != null) isoNow = v;
    }

    /** frames thread: the added-up 12 MP picture of every frame. Every other one is measured (the camera's light loop needs it). */
    @Override
    public void image(long ts, int n, final Frame f) {
        frameN = n;
        if (f == null) return;
        if ((n & 1) == 1 || statsPending.get() >= 1) {
            f.release();
            return;
        }
        statsPending.incrementAndGet();
        final boolean ae = aeOn;
        final float focus = focusNow;
        try {
            statsX.execute(() -> {
                try {
                    stats.measure(f.y, f.w, f.h, f.stride, -1, -1);
                    Cam c = cam;
                    if (c != null && camOn) c.measured(stats.mean, stats.sharp, focus, ae);
                    sharpNow = stats.sharp;
                    meanNow = stats.mean;
                    ScanLog l = log;
                    long now = SystemClock.elapsedRealtime();
                    if (scanning && l != null && l.viewDue(now)) l.view(now, small(f));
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

    /** What the camera saw, small (every 8th dot each way), as a JPEG: where the phone was aimed. */
    private static byte[] small(Frame f) {
        int vw = (f.w / 8) & ~1, vh = (f.h / 8) & ~1;
        byte[] nv = new byte[vw * vh * 3 / 2];
        for (int y = 0; y < vh; y++) {
            int at = (y * 8 + 3) * f.stride + 3, to = y * vw;
            for (int x = 0; x < vw; x++, at += 8) nv[to + x] = f.y[at];
        }
        java.util.Arrays.fill(nv, vw * vh, nv.length, (byte) 128);
        java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream(40000);
        new android.graphics.YuvImage(nv, android.graphics.ImageFormat.NV21, vw, vh, null).compressToJpeg(new android.graphics.Rect(0, 0, vw, vh), 75, bo);
        return bo.toByteArray();
    }

    /** frames thread: a raw picture of the whole sensor, for the reader. */
    @Override
    public void held(Cam.Hold h) {
        try {
            OurReader o = ours;
            if (o != null && scanning) o.offer(h);
        } finally {
            h.release();
        }
    }

    /** a reader thread: one picture is through. */
    @Override
    public void frame(OurReader.RFrame f) {
        if (!scanning) return;
        final List<Counter.Seen> seen = new ArrayList<>();
        final List<Float> lens = new ArrayList<>();
        for (OurReader.Piece p : f.pieces) {
            for (OurReader.Read x : p.reads) {
                Counter.Seen s = new Counter.Seen();
                s.text = x.text;
                s.format = x.format;
                s.cls = x.cls;
                s.xy = x.xy;
                seen.add(s);
            }
        }
        final Counter.Result res;
        int right = 0;
        synchronized (this) {
            if (!scanning) return;
            res = counter.add(seen, SystemClock.elapsedRealtime() - scanStartMs);
            pictures++;
            ScanLog l = log;
            if (l != null) l.picture(SystemClock.elapsedRealtime(), f, res);
        }
        for (Counter.Seen s : seen) {
            if (s.code == null || s.code.cert == null) continue;
            if (s.cls == 'A' || s.cls == 'B') {
                right++;
                if (s.len > 0) lens.add(s.len * (s.code.cert[0].equals("psa") ? 18.4f / 17.5f : 1f));      // as if every code were CGC's 18.4 mm
            }
            int[] half = new int[8];
            for (int k = 0; k < 8; k++) half[k] = s.xy[k] / 2;          // the screen's boxes are drawn in the added-up picture's dots
            overlay.add(half, s.code.counted ? Color.rgb(60, 230, 110) : Color.rgb(255, 210, 60));
        }
        codeLen = Pilot.codeLen(codeLen, lens);
        ours.codeLen = codeLen;
        if (right > 0) lastReadMs = SystemClock.elapsedRealtime();
        final int fr = right;
        final float grain = f.grain;
        ui.post(() -> {
            if (!scanning) return;
            lastRight = fr;
            grainNow = grain;
            for (Counter.Code c : res.takenBack) js("window.sscNativeIn&&sscNativeIn.unread(" + JSONObject.quote(c.text) + "," + JSONObject.quote(c.format) + ")");
            for (Counter.Code c : res.counted) js("window.sscNativeIn&&sscNativeIn.read(" + JSONObject.quote(c.text) + "," + JSONObject.quote(c.format) + ")");
            if (!res.counted.isEmpty() && tone != null) {
                try {
                    tone.startTone(ToneGenerator.TONE_PROP_BEEP, 40);
                } catch (Throwable ignored) {
                }
            }
            overlay.postInvalidate();
        });
    }

    // ----------------------------------------------------------------------------- the shutter, the clock, the hints

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (!scanning) return;
            long now = SystemClock.elapsedRealtime();
            long s = (now - scanStartMs) / 1000;
            clock.setText(String.format(Locale.US, "REC %d:%02d", s / 60, s % 60));
            Cam c = cam;
            Cam.Info i = info;
            if (camOn && c != null && i != null && i.full && camOpenedMs > 0) {
                int act = pilot.step(now, camOpenedMs, lastReadMs, c.lightNow(), codeLen);
                if ((act & Pilot.SHUTTER) != 0) {
                    want.shutterNs = pilot.shutterNs;
                    c.apply(want);
                    mark("shutter", pilot.why());
                }
                if ((act & Pilot.METER) != 0) {
                    // nothing read for a while: the light may have changed - measure it again (the phone's own exposure for half a second)
                    c.meter(500);
                    mark("light-measured-again", "nothing read for " + (now - lastReadMs) / 1000 + " s");
                }
            }
            String h = !problem.isEmpty() ? problem : pilot.hint(codeLen);
            if (!h.equals(lastHint)) {
                lastHint = h;
                mark("hint", h.isEmpty() ? "(none)" : h);
            }
            if (now - lastSampleMs >= 2000) {
                lastSampleMs = now;
                ScanLog l = log;
                OurReader o = ours;
                float[] bt = battery();
                if (l != null) l.sample(now, "shutterSetUs", want.shutterNs / 1000, "shutterUs", expNow / 1000, "iso", isoNow, "light", c == null ? -1.0 : c.lightNow(), "codeLen", codeLen, "lowLight", pilot.lowLight,
                        "focusDiopters", focusNow, "sharp", sharpNow, "mean", meanNow, "frames", frameN, "pictures", pictures, "counted", counter.counted, "grain", grainNow, "readerReady", o != null && o.ready(),
                        "thermal", thermal(), "batteryPercent", (int) bt[0], "batteryDegrees", bt[1]);
            }
            hint.setText(h);
            hint.setVisibility(mini || h.isEmpty() ? View.GONE : View.VISIBLE);
            status.setText(i == null ? "opening the camera…" : String.format(Locale.US, "%s  ISO %d  %d read in the last picture  %d pictures%s%s", want.shutterNs > 0 ? CamInfo.shutter(expNow > 0 ? expNow : want.shutterNs) : "measuring the light", isoNow, lastRight, pictures, grainNow >= 0 ? String.format(Locale.US, "  grain %.2f", grainNow) : "", ours != null && !ours.ready() ? "  (the reader is starting)" : ""));
            overlay.postInvalidate();
            ui.postDelayed(this, 400);
        }
    };

    /** The boxes of what was read, over the camera's picture. */
    final class Overlay extends View {
        final List<int[]> boxes = new ArrayList<>();       // x0..y3 (the added-up picture's dots), colour, until (ms, low 31 bits)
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
            if (i == null || i.w <= 0 || i.h <= 0) return;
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

    // ------------------------------------------------------------------------------------------------- life cycle

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        web.onResume();
        maybeStart();
        lookForUpdate();
    }

    @Override
    protected void onPause() {
        resumed = false;
        if (scanning && !asking) {          // the app left the screen while a table was recorded: the recording ends
            js("window.sscNativeIn&&sscNativeIn.stop()");
            closeScanner("the app left the screen");
        }
        halt();
        if (!asking) {
            // what the page did, by itself: when the scanner was opened and no recording came of it, this is what there is to send
            note("left", "");
            final ScanLog l = log;
            final File dir = new File(getFilesDir(), ScanLog.DIR);
            new Thread(() -> {
                try {
                    if (dir.isDirectory() || dir.mkdirs()) java.nio.file.Files.write(new File(dir, ScanLog.PAGE_FILE).toPath(), l.pageJson("the scanner screen was left").getBytes(StandardCharsets.UTF_8));
                } catch (Throwable ignored) {
                }
            }, "scanlog-page").start();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        ui.removeCallbacksAndMessages(null);
        try {
            if (tone != null) tone.release();
        } catch (Throwable ignored) {
        }
        try {
            root.removeAllViews();
            web.destroy();
            if (reviewWeb != null) reviewWeb.destroy();
        } catch (Throwable ignored) {
        }
        super.onDestroy();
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

    @Override
    public void onBackPressed() {
        if (review.getVisibility() == View.VISIBLE) {
            review.setVisibility(View.GONE);
            return;
        }
        if (scanning && mini) {             // the page is in front: Back is the page's (its pop-up closes), else the camera comes back full
            if (web.canGoBack()) web.goBack();
            else setMini(false, true);
            return;
        }
        if (scanning) {
            askStop();
            return;
        }
        if (web.canGoBack()) {
            web.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_FILE) return;
        ValueCallback<Uri[]> cb = filePick;
        filePick = null;
        if (cb == null) return;
        cb.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[]{data.getData()} : null);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        asking = false;
        boolean ok = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        mark("camera-permission", ok ? "allowed" : "refused");
        if (scanning && !ok) {
            problem = "The scanner needs the camera: allow it in the phone's settings for Slab Scanner.";
        }
        maybeStart();
    }

    @Override
    public void surfaceCreated(SurfaceHolder h) {
    }

    @Override
    public void surfaceChanged(SurfaceHolder h, int format, int w, int hh) {
        surfaceReady = true;
        maybeStart();
    }

    @Override
    public void surfaceDestroyed(SurfaceHolder h) {
        surfaceReady = false;
        halt();
    }
}
