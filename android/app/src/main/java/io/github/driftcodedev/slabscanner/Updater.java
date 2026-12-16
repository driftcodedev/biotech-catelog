package io.github.driftcodedev.slabscanner;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * The app updates itself: no link to open, no file to find. (Brett, 2026-12-15: "it is weird to me that I have to click
 * a link to install it every time. Where with my iPhone, you could just install it for me.")
 *
 * Every build on GitHub leaves two things: the app's file on the release tagged "android", and status.json on the
 * android-build branch with the build's number and the file's SHA-256 fingerprint. The first screen asks for
 * status.json; when its number is higher than this app's own, an "Update" button appears. A tap downloads the file
 * straight into an Android install session (PackageInstaller), checks the fingerprint against the one announced, and
 * hands it to Android - which asks the user once to confirm (and, the first time, to allow this app to install apps).
 * Android itself refuses a file not signed with this app's key, so only builds of this repository can ever install.
 */
final class Updater {
    static final String STATUS = "https://raw.githubusercontent.com/driftcodedev/biotech-catelog/android-build/status.json";
    static final String APK = "https://github.com/driftcodedev/biotech-catelog/releases/download/android/slab-scanner.apk";
    static final String ACTION = "io.github.driftcodedev.slabscanner.UPDATE";

    static final class Latest {
        int run;
        String sha = "", status = "", at = "";
        long bytes;
    }

    interface Progress {
        void at(String what);
    }

    static int ownBuild() {
        try {
            return Integer.parseInt(BuildConfig.SLAB_BUILD);
        } catch (Exception e) {
            return 0;
        }
    }

    /** What the newest build is (blocks: call from a thread). */
    static Latest latest() throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(STATUS + "?t=" + System.currentTimeMillis() / 60000).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(8000);
        c.setUseCaches(false);
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            JSONObject o = new JSONObject(new String(bo.toByteArray(), StandardCharsets.UTF_8));
            Latest l = new Latest();
            l.run = o.optInt("run", 0);
            l.sha = o.optString("apkSha256", "");
            l.status = o.optString("status", "");
            l.at = o.optString("at", "");
            l.bytes = o.optLong("apkBytes", 0);
            return l;
        } finally {
            c.disconnect();
        }
    }

    /** Downloads the newest build, checks it, and hands it to Android to install (blocks: call from a thread). */
    static void install(Activity a, Latest l, Progress p) throws Exception {
        PackageInstaller pi = a.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(a.getPackageName());
        int id = pi.createSession(params);
        PackageInstaller.Session session = pi.openSession(id);
        boolean handed = false;
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(APK).openConnection();
            c.setConnectTimeout(10000);
            c.setReadTimeout(20000);
            c.setInstanceFollowRedirects(true);
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            long total = 0, told = 0;
            try (InputStream in = c.getInputStream(); OutputStream out = session.openWrite("slab-scanner", 0, -1)) {
                byte[] buf = new byte[1 << 16];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    md.update(buf, 0, n);
                    total += n;
                    if (total - told > 1500000) {
                        told = total;
                        p.at(String.format(java.util.Locale.US, "Downloading… %.0f of %.0f MB", total / 1048576.0, Math.max(l.bytes, total) / 1048576.0));
                    }
                }
                session.fsync(out);
            } finally {
                c.disconnect();
            }
            StringBuilder hex = new StringBuilder();
            for (byte b : md.digest()) hex.append(String.format("%02x", b & 255));
            if (!l.sha.isEmpty() && !l.sha.equalsIgnoreCase(hex.toString()))
                throw new IllegalStateException("the file downloaded is not the build that was announced (a newer one may be on its way): try again in a minute");
            p.at("Handing it to Android…");
            Intent back = new Intent(a, MainActivity.class).setAction(ACTION);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            session.commit(PendingIntent.getActivity(a, id, back, flags).getIntentSender());
            handed = true;
        } finally {
            if (!handed) {
                try {
                    session.abandon();
                } catch (Throwable ignored) {
                }
            }
            try {
                session.close();
            } catch (Throwable ignored) {
            }
        }
    }
}
