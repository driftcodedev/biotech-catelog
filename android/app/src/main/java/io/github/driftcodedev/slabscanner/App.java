package io.github.driftcodedev.slabscanner;

import android.app.Application;

import java.io.File;
import java.io.FileOutputStream;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Nobody can watch this app run from the build machine, so a crash must not vanish: the stack is written to a file
 * and the next start shows it (MainActivity), with a button to copy it into the chat.
 */
public class App extends Application {
    static final String CRASH_FILE = "last-crash.txt";

    @Override
    public void onCreate() {
        super.onCreate();
        final Thread.UncaughtExceptionHandler before = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            try {
                StringWriter sw = new StringWriter();
                PrintWriter pw = new PrintWriter(sw);
                pw.println("Slab Scanner " + BuildConfig.SLAB_VERSION + " build " + BuildConfig.SLAB_BUILD);
                pw.println(new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date()) + " thread " + thread.getName());
                error.printStackTrace(pw);
                pw.flush();
                try (FileOutputStream os = new FileOutputStream(new File(getFilesDir(), CRASH_FILE))) {
                    os.write(sw.toString().getBytes(StandardCharsets.UTF_8));
                }
            } catch (Throwable ignored) {
            }
            if (before != null) before.uncaughtException(thread, error);
        });
    }
}
