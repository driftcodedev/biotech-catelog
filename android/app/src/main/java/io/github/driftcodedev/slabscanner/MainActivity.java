package io.github.driftcodedev.slabscanner;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;

/**
 * The first screen: the way into the scanner itself (ScanActivity, a9) and the test recorder (TestActivity, a1), the
 * app's own update, and the camera report (a0) - what the phone says of its cameras and sensors (CamInfo), as a short
 * page and, whole, as a file. a10: "Send the scanner's data" hands over what the scanner wrote of its recordings
 * (ScanLog) - those not sent before, eight at most; when all were sent, the newest again; when there is none, what
 * the scanner's page did the last time it was open.
 *
 * a12 (2026-12-19, Brett: "if I close out of the app and then go again to open it, the screen in the image is what is
 * shown. I'd rather it just go straight to the app"): a start from the phone's home screen goes STRAIGHT INTO THE
 * SCANNER (ScanActivity is opened on top of this screen at once). This screen stays behind it: the Back button in the
 * scanner brings it up, and so does the scanner's "Build N is ready" bar. Not when the app stopped the last time
 * (this screen then shows what happened), and not when Android comes back with the answer to an update.
 */
public class MainActivity extends Activity {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private TextView page, upText;
    private Button upButton, scanData;
    private View cover;                 // this screen, kept out of sight while the app goes straight into the scanner
    private volatile Updater.Latest latest;
    private boolean updating;
    private String pageText = "";

    int dp(float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.rgb(16, 18, 22));
        scroll.setFillViewport(true);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(16), dp(40), dp(16), dp(32));
        scroll.addView(col, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView title = new TextView(this);
        title.setText("Slab Scanner · build " + BuildConfig.SLAB_BUILD + " (" + BuildConfig.SLAB_VERSION + ")");
        title.setTextColor(Color.WHITE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        col.addView(title);

        TextView sub = new TextView(this);
        sub.setText("The app opens straight into the scanner; this page sits behind it (the Back button there brings you here). “Open the scanner” goes back to it. After recording, “Send the scanner's data” hands over what it did. “Test the scanner” opens the camera with the tests. Below: what this phone says of its cameras.");
        sub.setTextColor(Color.rgb(170, 176, 186));
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        sub.setPadding(0, dp(6), 0, dp(14));
        col.addView(sub);

        // the app's own update: "Build 12 is ready" and a button, when GitHub has a newer build than this one
        upText = new TextView(this);
        upText.setTextColor(Color.rgb(140, 190, 255));
        upText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        upText.setText("This is build " + BuildConfig.SLAB_BUILD + ". Looking for a newer one…");
        upText.setPadding(0, 0, 0, dp(6));
        upText.setOnClickListener(v -> checkUpdate());
        col.addView(upText);
        upButton = button("Update the app");
        upButton.setVisibility(View.GONE);
        upButton.setOnClickListener(v -> doUpdate());
        LinearLayout.LayoutParams ulp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52));
        ulp.bottomMargin = dp(10);
        col.addView(upButton, ulp);

        Button open = button("Open the scanner");
        open.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        // (the scanner already open behind this screen comes back as it is; otherwise it is opened)
        open.setOnClickListener(v -> startActivity(new android.content.Intent(this, ScanActivity.class).addFlags(android.content.Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)));
        LinearLayout.LayoutParams olp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(68));
        olp.bottomMargin = dp(10);
        col.addView(open, olp);

        scanData = button("Send the scanner's data");
        scanData.setOnClickListener(v -> sendScans());
        LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52));
        dlp.bottomMargin = dp(18);
        col.addView(scanData, dlp);

        Button test = button("Test the scanner");
        test.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        test.setOnClickListener(v -> startActivity(new android.content.Intent(this, TestActivity.class)));
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(58));
        tlp.bottomMargin = dp(10);
        col.addView(test, tlp);

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        Button send = button("Send the camera report");
        send.setOnClickListener(v -> sendReport());
        row.addView(send, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        Button copy = button("Copy this page");
        copy.setOnClickListener(v -> copyPage());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        lp.leftMargin = dp(10);
        row.addView(copy, lp);
        col.addView(row);

        page = new TextView(this);
        page.setTextColor(Color.rgb(222, 226, 232));
        page.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        page.setTypeface(Typeface.MONOSPACE);
        page.setTextIsSelectable(true);
        page.setPadding(0, dp(18), 0, 0);
        page.setLineSpacing(dp(2), 1f);
        col.addView(page);

        setContentView(scroll);
        // (looked at before fill(), which shows the note of a stop and removes it)
        boolean stopped = false;
        try {
            stopped = new File(getFilesDir(), App.CRASH_FILE).exists();
        } catch (Throwable ignored) {
        }
        fill();
        answer(getIntent());
        // straight into the scanner: a fresh start from the home screen, nothing to show here first
        android.content.Intent in = getIntent();
        if (saved == null && !stopped && in != null && android.content.Intent.ACTION_MAIN.equals(in.getAction())) {
            try {
                scroll.setVisibility(View.INVISIBLE);       // no flash of this screen on the way in
                cover = scroll;
                startActivity(new android.content.Intent(this, ScanActivity.class));
                overridePendingTransition(0, 0);
                ui.postDelayed(() -> {                      // (should the scanner not have come up, this screen is not left blank)
                    if (hasWindowFocus()) uncover();
                }, 2000);
            } catch (Throwable e) {
                scroll.setVisibility(View.VISIBLE);
                cover = null;
            }
        }
    }

    /** Back from the scanner (or brought up by its update bar): this screen is shown again. */
    @Override
    protected void onRestart() {
        super.onRestart();
        uncover();
    }

    private void uncover() {
        if (cover != null) cover.setVisibility(View.VISIBLE);
        cover = null;
    }

    Button button(String text) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        return b;
    }

    void fill() {
        page.setText("Reading the cameras…");
        new Thread(() -> {
            StringBuilder sb = new StringBuilder();
            try {
                File crash = new File(getFilesDir(), App.CRASH_FILE);
                if (crash.exists()) {
                    sb.append("THE APP STOPPED LAST TIME - please send this to Claude:\n")
                            .append(new String(Files.readAllBytes(crash.toPath()), StandardCharsets.UTF_8)).append("\n\n");
                    //noinspection ResultOfMethodCallIgnored
                    crash.delete();
                }
            } catch (Throwable ignored) {
            }
            try {
                List<String> lines = CamInfo.summary(this);
                for (String l : lines) sb.append(l).append("\n\n");
            } catch (Throwable e) {
                sb.append("The cameras could not be read: ").append(e).append('\n');
            }
            final String text = sb.toString();
            ui.post(() -> {
                pageText = text;
                page.setText(text);
            });
        }, "caminfo").start();
    }

    void copyPage() {
        ClipboardManager cb = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (cb != null) cb.setPrimaryClip(ClipData.newPlainText("Slab Scanner camera report", pageText));
        Toast.makeText(this, "Copied - paste it in the chat", Toast.LENGTH_SHORT).show();
    }

    void sendReport() {
        Toast.makeText(this, "Making the report…", Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            try {
                final byte[] bytes = CamInfo.json(this).toString(1).getBytes(StandardCharsets.UTF_8);
                String name = "slab-android-" + BuildConfig.SLAB_VERSION + "-camera-" + new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date()) + ".json";
                final Uri uri = Share.save(this, name, "application/json", os -> os.write(bytes));
                ui.post(() -> {
                    Toast.makeText(this, "Saved in Downloads/SlabScanner", Toast.LENGTH_LONG).show();
                    Share.send(this, uri, "application/json", "Send the camera report");
                });
            } catch (Throwable e) {
                ui.post(() -> {
                    page.setText("The report could not be made: " + e + "\n\n" + pageText);
                    Toast.makeText(this, "The report could not be made", Toast.LENGTH_LONG).show();
                });
            }
        }, "report").start();
    }

    // ----------------------------------------------------------------------------------------- the scanner's data

    private File scanDir() {
        return new File(getFilesDir(), ScanLog.DIR);
    }

    private java.util.Set<String> sentScans() {
        return new HashSet<>(getSharedPreferences("scanlog", MODE_PRIVATE).getStringSet("sent", new HashSet<String>()));
    }

    private void paintScanData() {
        try {
            File[] all = ScanLog.files(scanDir());
            java.util.Set<String> sent = sentScans();
            int fresh = 0;
            for (File f : all) if (!sent.contains(f.getName())) fresh++;
            scanData.setText(fresh > 0 ? "Send the scanner's data (" + fresh + (fresh == 1 ? " recording)" : " recordings)")
                    : all.length > 0 ? "Send the scanner's data (the last recording again)"
                    : "Send the scanner's data (no recording yet)");
        } catch (Throwable ignored) {
        }
    }

    void sendScans() {
        Toast.makeText(this, "Getting the scanner's data…", Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            try {
                File dir = scanDir();
                File[] all = ScanLog.files(dir);
                java.util.Set<String> sent = sentScans();
                List<File> pick = new ArrayList<>();
                for (File f : all) if (!sent.contains(f.getName()) && pick.size() < 8) pick.add(f);
                if (pick.isEmpty() && all.length > 0) pick.add(all[0]);
                final ArrayList<Uri> uris = new ArrayList<>();
                String mime = "application/zip";
                for (File f : pick) {
                    final byte[] b = Files.readAllBytes(f.toPath());
                    uris.add(Share.save(this, f.getName(), mime, os -> os.write(b)));
                    sent.add(f.getName());
                }
                if (pick.isEmpty()) {
                    File pg = new File(dir, ScanLog.PAGE_FILE);
                    if (!pg.exists()) {
                        ui.post(() -> Toast.makeText(this, "The scanner has not been opened yet: there is nothing to send.", Toast.LENGTH_LONG).show());
                        return;
                    }
                    final byte[] b = Files.readAllBytes(pg.toPath());
                    mime = "application/json";
                    uris.add(Share.save(this, "slab-android-" + BuildConfig.SLAB_VERSION + "-scanner-page-" + new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date(pg.lastModified())) + ".json", mime, os -> os.write(b)));
                }
                getSharedPreferences("scanlog", MODE_PRIVATE).edit().putStringSet("sent", sent).apply();
                final String fm = mime;
                final int n = pick.size();
                ui.post(() -> {
                    paintScanData();
                    Toast.makeText(this, (n == 0 ? "No recording yet: what the scanner's page did. " : "") + "Saved in Downloads/SlabScanner", Toast.LENGTH_LONG).show();
                    if (uris.size() == 1) Share.send(this, uris.get(0), fm, "Send the scanner's data");
                    else Share.sendMany(this, uris, fm, "Send the scanner's data");
                });
            } catch (Throwable e) {
                ui.post(() -> Toast.makeText(this, "The scanner's data could not be got: " + e, Toast.LENGTH_LONG).show());
            }
        }, "scan-data").start();
    }

    // --------------------------------------------------------------------------------------------- the app's update

    private void checkUpdate() {
        if (updating) return;
        new Thread(() -> {
            String text;
            Updater.Latest l = null;
            try {
                l = Updater.latest();
                int own = Updater.ownBuild();
                if (l.run > own && "success".equals(l.status)) text = "Build " + l.run + " is ready (this is build " + own + ").";
                else text = "This is build " + BuildConfig.SLAB_BUILD + " - the newest. (Tap to look again.)";
            } catch (Throwable e) {
                text = "This is build " + BuildConfig.SLAB_BUILD + ". Could not look for a newer one (no signal?). Tap to try again.";
            }
            final Updater.Latest fl = l;
            final String ft = text;
            ui.post(() -> {
                if (updating) return;
                latest = fl;
                upText.setText(ft);
                boolean newer = fl != null && fl.run > Updater.ownBuild() && "success".equals(fl.status);
                upButton.setText(newer ? "Update to build " + fl.run : "Update the app");
                upButton.setVisibility(newer ? View.VISIBLE : View.GONE);
            });
        }, "update-check").start();
    }

    private void doUpdate() {
        final Updater.Latest l = latest;
        if (l == null || updating) return;
        updating = true;
        upButton.setEnabled(false);
        upText.setText("Downloading build " + l.run + "…");
        new Thread(() -> {
            String err = null;
            try {
                Updater.install(this, l, s -> ui.post(() -> upText.setText(s)));
            } catch (Throwable e) {
                err = String.valueOf(e.getMessage() == null ? e : e.getMessage());
            }
            final String fe = err;
            ui.post(() -> {
                updating = false;
                upButton.setEnabled(true);
                if (fe != null) upText.setText("The update did not go through: " + fe + " (Tap the button to try again.)");
                else upText.setText("Android is asking to install build " + l.run + " - tap Update / Install there.");
            });
        }, "update").start();
    }

    /** Android's answer to the install: it wants the user's confirmation, or it is done, or it failed. */
    @Override
    protected void onNewIntent(android.content.Intent intent) {
        super.onNewIntent(intent);
        uncover();
        answer(intent);
    }

    private void answer(android.content.Intent intent) {
        if (intent == null || !Updater.ACTION.equals(intent.getAction())) return;
        int status = intent.getIntExtra(android.content.pm.PackageInstaller.EXTRA_STATUS, -99);
        if (status == android.content.pm.PackageInstaller.STATUS_PENDING_USER_ACTION) {
            try {
                android.content.Intent confirm = intent.getParcelableExtra(android.content.Intent.EXTRA_INTENT);
                if (confirm != null) startActivity(confirm);
            } catch (Throwable e) {
                upText.setText("Android could not show its install question: " + e);
            }
        } else if (status == android.content.pm.PackageInstaller.STATUS_SUCCESS) {
            upText.setText("Updated.");
        } else if (status != -99) {
            String msg = intent.getStringExtra(android.content.pm.PackageInstaller.EXTRA_STATUS_MESSAGE);
            upText.setText("The update did not install" + (msg == null ? "" : ": " + msg) + " (status " + status + "). Tap the button to try again.");
            upButton.setEnabled(true);
        }
        intent.setAction(null);
    }

    @Override
    protected void onResume() {
        super.onResume();
        View v = getWindow().getDecorView();
        v.setKeepScreenOn(true);
        paintScanData();
        ui.postDelayed(this::paintScanData, 1500);      // a recording just ended is still being written
        checkUpdate();
    }
}
