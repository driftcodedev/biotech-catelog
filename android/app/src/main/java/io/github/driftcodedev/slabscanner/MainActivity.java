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
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * The first screen: the way into the test recorder (TestActivity, a1), and the camera report (a0) - what the phone says
 * of its cameras and sensors (CamInfo), as a short page and, whole, as a file.
 */
public class MainActivity extends Activity {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private TextView page;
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
        title.setText("Slab Scanner · test build " + BuildConfig.SLAB_VERSION);
        title.setTextColor(Color.WHITE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        col.addView(title);

        TextView sub = new TextView(this);
        sub.setText("“Test the scanner” opens the camera with the tests to run. Below: what this phone says of its cameras (“Send the camera report” hands the whole list over as a file).");
        sub.setTextColor(Color.rgb(170, 176, 186));
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        sub.setPadding(0, dp(6), 0, dp(14));
        col.addView(sub);

        Button test = button("Test the scanner");
        test.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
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
        fill();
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

    @Override
    protected void onResume() {
        super.onResume();
        View v = getWindow().getDecorView();
        v.setKeepScreenOn(true);
    }
}
