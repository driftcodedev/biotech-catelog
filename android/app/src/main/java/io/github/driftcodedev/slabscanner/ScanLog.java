package io.github.driftcodedev.slabscanner;

import java.io.BufferedWriter;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * WHAT THE SCANNER DID, kept for a look afterwards (a10; Brett: collect all the data needed to optimise).
 *
 * The tests write a file of everything; the scanner itself (ScanActivity) wrote nothing, so a recording at a show that
 * went badly could only be described. Now every recording of the scanner leaves one small zip in the app's own folder
 * (scanlog/, the newest KEEP): scan.json - every picture the reader read (shutter, ISO, grain, how it was smoothed, how
 * long it took) with every reading in it (text, kind, class, reader, fit, lead, corners), every number counted or
 * taken back and when, every change of shutter with the light and code size it went by, the hints shown, a line every
 * two seconds on the camera and the phone, and what the app's page did (loaded, errors, the commands it sent) - and a
 * small picture of what the camera saw every few seconds. No raw pictures: a minute is about 100 KB + the views.
 * The first screen's "Send the scanner's data" hands the zips over.
 *
 * Plain Java (no Android classes, JSON written by hand): it runs on the build machine's tests as it is.
 */
final class ScanLog {
    static final String DIR = "scanlog", PAGE_FILE = "page-last.json";
    static final int KEEP = 16, PAGE_MAX = 600, PICTURES_MAX = 9000, VIEWS_MAX = 60, EVENTS_MAX = 2000;

    private final String version, build, phone;
    private final long t0;                                      // the scanner screen opened, ms of the app's clock
    private final List<String> page = new ArrayList<>();
    private int pageDropped;
    private Rec rec;

    /** One recording (Record ... Stop). */
    private static final class Rec {
        String title;
        long startMs, wallStart;
        final List<String> events = new ArrayList<>(), pictures = new ArrayList<>(), counts = new ArrayList<>(), samples = new ArrayList<>();
        final List<Object[]> views = new ArrayList<>();        // {name, JPEG bytes}
        int nPictures, nCounted, nTaken, nRead, nReadings;
        long lastViewMs = -100000;
        String camera = "", reader = "";
    }

    ScanLog(String version, String build, String phone, long nowMs) {
        this.version = version;
        this.build = build;
        this.phone = phone;
        this.t0 = nowMs;
    }

    static String q(String s) {
        if (s == null) return "\"\"";
        StringBuilder b = new StringBuilder(s.length() + 8).append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c == '\n') b.append("\\n");
            else if (c == '\r') b.append("\\r");
            else if (c == '\t') b.append("\\t");
            else if (c < 0x20 || c == 0x2028 || c == 0x2029) b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }

    private static String cut(String s, int n) {
        return s == null ? "" : s.length() <= n ? s : s.substring(0, n) + "…";
    }

    // ------------------------------------------------------------------------------------------------- the page

    /** Something the app's page did or said (a load, an error, a command to the app). */
    synchronized void page(long nowMs, String what, String detail) {
        if (page.size() >= PAGE_MAX) {
            page.remove(0);
            pageDropped++;
        }
        page.add("[" + (nowMs - t0) + "," + q(what) + "," + q(cut(detail, 400)) + "]");
        Rec r = rec;
        if (r != null && r.events.size() < EVENTS_MAX) r.events.add("[" + (nowMs - r.startMs) + "," + q("page: " + what) + "," + q(cut(detail, 400)) + "]");
    }

    // -------------------------------------------------------------------------------------------- one recording

    synchronized void begin(long nowMs, String title) {
        Rec r = new Rec();
        r.title = title == null ? "" : title;
        r.startMs = nowMs;
        r.wallStart = System.currentTimeMillis();
        rec = r;
    }

    synchronized boolean recording() {
        return rec != null;
    }

    synchronized void set(String camera, String reader) {
        Rec r = rec;
        if (r == null) return;
        if (camera != null) r.camera = camera;
        if (reader != null) r.reader = reader;
    }

    /** The camera opened, the shutter changed, a hint appeared, ... */
    synchronized void event(long nowMs, String what, String detail) {
        Rec r = rec;
        if (r == null || r.events.size() >= EVENTS_MAX) return;
        r.events.add("[" + (nowMs - r.startMs) + "," + q(what) + "," + q(cut(detail, 400)) + "]");
    }

    /** Every two seconds: {name, value, name, value, ...} written as they come (numbers and true / false bare, anything else quoted). */
    synchronized void sample(long nowMs, Object... kv) {
        Rec r = rec;
        if (r == null || r.samples.size() >= 3000) return;
        StringBuilder b = new StringBuilder("{\"ms\":").append(nowMs - r.startMs);
        for (int k = 0; k + 1 < kv.length; k += 2) {
            Object v = kv[k + 1];
            b.append(',').append(q(String.valueOf(kv[k]))).append(':');
            if (v instanceof Float || v instanceof Double) {
                double d = ((Number) v).doubleValue();
                b.append(Double.isNaN(d) || Double.isInfinite(d) ? "null" : String.format(Locale.US, "%.3f", d));
            } else if (v instanceof Number || v instanceof Boolean) b.append(v);
            else b.append(v == null ? "null" : q(String.valueOf(v)));
        }
        r.samples.add(b.append('}').toString());
    }

    /** One picture the reader read: f as it came back, res = what counted or was taken back with it. */
    synchronized void picture(long nowMs, OurReader.RFrame f, Counter.Result res) {
        Rec r = rec;
        if (r == null) return;
        r.nPictures++;
        int pieceMs = 0, answered = 0;
        StringBuilder rd = new StringBuilder();
        int n = 0;
        if (f.pieces != null) {
            for (OurReader.Piece p : f.pieces) {
                if (p == null) continue;
                if (p.answered) answered++;
                if (p.ms > 0) pieceMs += p.ms;
                for (OurReader.Read x : p.reads) {
                    if (n++ > 0) rd.append(',');
                    rd.append('[').append(q(x.text)).append(',').append(q(x.format)).append(',').append(q(String.valueOf(x.demoted ? 'd' : x.cls))).append(',').append(q(x.by))
                            .append(',').append(x.fit < 0 ? "null" : String.valueOf(Math.round(x.fit * 100))).append(',').append(x.gap < 0 ? "null" : String.valueOf(Math.round(x.gap * 100)))
                            .append(',').append(x.lines);
                    for (int k = 0; k < 8; k++) rd.append(',').append(x.xy == null ? 0 : x.xy[k]);
                    rd.append(']');
                }
            }
        }
        r.nReadings += n;
        if (n > 0) r.nRead++;
        if (r.pictures.size() < PICTURES_MAX) {
            r.pictures.add("[" + (nowMs - r.startMs) + "," + f.seq + "," + f.n + "," + f.expNs / 1000 + "," + f.iso + "," + Math.round(f.grain * 1000) + "," + Math.round(f.white)
                    + "," + f.level + "," + f.find + "," + f.fold + "," + (f.doneNs > 0 && f.heldNs > 0 ? (f.doneNs - f.heldNs) / 1000000 : -1) + "," + answered + "," + (f.pieces == null ? 0 : f.pieces.length) + "," + pieceMs
                    + ",[" + rd + "]]");
        }
        if (res != null) {
            for (Counter.Code c : res.takenBack) {
                r.nTaken++;
                r.counts.add("[" + (nowMs - r.startMs) + ",-1," + q(c.text) + "," + q(c.format) + "," + c.points + "," + c.pictures + "]");
            }
            for (Counter.Code c : res.counted) {
                r.nCounted++;
                r.counts.add("[" + (nowMs - r.startMs) + ",1," + q(c.text) + "," + q(c.format) + "," + c.points + "," + c.pictures + "]");
            }
        }
    }

    /** Is a small picture of the camera's view due? (every 2 s in the first minute, every 6 s after) */
    synchronized boolean viewDue(long nowMs) {
        Rec r = rec;
        if (r == null || r.views.size() >= VIEWS_MAX) return false;
        return nowMs - r.lastViewMs >= (nowMs - r.startMs < 60000 ? 2000 : 6000);
    }

    synchronized void view(long nowMs, byte[] jpeg) {
        Rec r = rec;
        if (r == null || jpeg == null || r.views.size() >= VIEWS_MAX) return;
        r.lastViewMs = nowMs;
        r.views.add(new Object[]{String.format(Locale.US, "view-%02d-%dms.jpg", r.views.size() + 1, nowMs - r.startMs), jpeg});
    }

    /** The counter's numbers as lines of the file (made while the counter is not at work; see codeFields in end()). */
    static List<String> codeLines(java.util.Collection<Counter.Code> codes) {
        List<String> cl = new ArrayList<>();
        if (codes == null) return cl;
        for (Counter.Code c : codes) {
            StringBuilder rv = new StringBuilder();
            for (Counter.Code o : c.rivals) rv.append(rv.length() > 0 ? "," : "").append(q(o.text));
            cl.add("[" + q(c.text) + "," + q(c.format) + "," + (c.cert == null ? "null" : q(c.cert[0])) + "," + c.points + "," + c.pictures + "," + q(String.valueOf(c.best)) + "," + c.counted + "," + c.taken
                    + "," + c.firstMs + "," + c.countedMs + "," + Math.round(c.len) + ",[" + rv + "]]");
        }
        return cl;
    }

    /** A recording that is over, ready to be written (close() makes it at once; write() may take its time on another thread). */
    static final class Done {
        private Rec r;
        private List<String> page, codes;
        private int dropped;
        private long nowMs;
        private String why;
    }

    /**
     * The recording is over (null: none was under way). From here on a new one may begin; this one is written with
     * write(). codes: codeLines() of the counter's numbers at the end.
     */
    synchronized Done close(long nowMs, List<String> codes, String why) {
        if (rec == null) return null;
        Done d = new Done();
        d.r = rec;
        rec = null;
        d.page = new ArrayList<>(page);
        d.dropped = pageDropped;
        d.nowMs = nowMs;
        d.codes = codes;
        d.why = why;
        return d;
    }

    /** close() and write() in one. */
    File end(long nowMs, File dir, List<String> codes, String why) {
        return write(close(nowMs, codes, why), dir);
    }

    /**
     * The recording's zip, written into dir (made if missing; the oldest beyond KEEP are deleted) and returned - null
     * when there was none or it could not be written.
     */
    File write(Done d, File dir) {
        if (d == null) return null;
        final Rec r = d.r;
        final List<String> pg = d.page, codes = d.codes;
        final int dropped = d.dropped;
        final long nowMs = d.nowMs;
        final String why = d.why;
        try {
            if (!dir.isDirectory() && !dir.mkdirs()) return null;
            String name = "slab-android-" + version + "-scan-" + new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new Date(r.wallStart)) + ".zip";
            File out = new File(dir, name);
            for (int k = 2; out.exists() && k < 50; k++) out = new File(dir, name.replace(".zip", "-" + k + ".zip"));      // (two recordings begun in one second)
            File tmp = new File(dir, out.getName() + ".part");
            try (ZipOutputStream z = new ZipOutputStream(new FileOutputStream(tmp))) {
                z.putNextEntry(new ZipEntry("scan.json"));
                BufferedWriter w = new BufferedWriter(new OutputStreamWriter(z, StandardCharsets.UTF_8), 1 << 16);
                w.write("{\"report\":\"Slab Scanner (Android): one recording of the scanner itself\",\n");
                w.write("\"version\":" + q(version) + ",\"build\":" + q(build) + ",\"phone\":" + q(phone) + ",\n");
                w.write("\"startedAt\":" + q(new SimpleDateFormat("yyyy-MM-dd HH:mm:ss Z", Locale.US).format(new Date(r.wallStart))) + ",\"title\":" + q(r.title) + ",\"ended\":" + q(why) + ",\n");
                w.write("\"seconds\":" + String.format(Locale.US, "%.1f", (nowMs - r.startMs) / 1000.0) + ",\"pictures\":" + r.nPictures + ",\"picturesWithAReading\":" + r.nRead + ",\"readings\":" + r.nReadings + ",\"counted\":" + r.nCounted + ",\"takenBack\":" + r.nTaken + ",\n");
                w.write("\"camera\":" + q(r.camera) + ",\n\"reader\":" + q(r.reader) + ",\n");
                w.write("\"rule\":\"a number counts at 2 points (a sure reading 2, a strong one 1, a weak or faint one a half; one reading a picture; at least one not faint), and of two numbers found at one place only the one with the more points (Counter)\",\n");
                w.write("\"eventFields\":\"ms since Record, what, detail\",\n\"events\":[\n");
                lines(w, r.events);
                w.write("],\n\"sampleNote\":\"every two seconds\",\n\"samples\":[\n");
                lines(w, r.samples);
                w.write("],\n\"countFields\":\"ms, 1 counted / -1 taken back, text, kind of code, its points then, pictures it was read in\",\n\"counts\":[\n");
                lines(w, r.counts);
                w.write("],\n\"codeFields\":\"text, kind of code, psa / cgc (null: not a slab's number), points, pictures read in, best class, counted, taken back, first read ms, counted ms, length in dots when last read, its rivals for one place\",\n\"codes\":[\n");
                lines(w, codes == null ? new ArrayList<String>() : codes);
                w.write("],\n\"pictureFields\":\"ms since Record when its answer came, the reader's picture number, the camera's frame number, shutter microseconds, ISO, grain x1000, white (of 959), smoothed 0 / 1 / 2 times, boxes looked for in a more smoothed picture, rows must agree %, ms from the camera to the answer, pieces answered, pieces, ms of reading summed over the pieces, its readings\",\n");
                w.write("\"readFields\":\"text, kind of code, class (A sure, B strong, C weak, D faint; d = the reader said strong, taken as faint), by (g grey-line reader, z zxing on the lines, w zxing on the piece), fit x100, lead x100, lines, the four corners x0 y0 .. x3 y3 in dots of the full sensor\",\n\"picturesKept\":" + r.pictures.size() + ",\n\"pictureList\":[\n");
                lines(w, r.pictures);
                w.write("],\n\"pageFields\":\"ms since the scanner screen opened, what, detail\",\"pageEventsDropped\":" + dropped + ",\"recordStartedAtPageMs\":" + (r.startMs - t0) + ",\n\"page\":[\n");
                lines(w, pg);
                w.write("]}\n");
                w.flush();
                z.closeEntry();
                for (Object[] v : r.views) {
                    z.putNextEntry(new ZipEntry((String) v[0]));
                    z.write((byte[]) v[1]);
                    z.closeEntry();
                }
            }
            if (!tmp.renameTo(out)) return null;
            prune(dir);
            return out;
        } catch (Throwable e) {
            return null;
        }
    }

    private static void lines(BufferedWriter w, List<String> l) throws java.io.IOException {
        for (int k = 0; k < l.size(); k++) {
            w.write(l.get(k));
            w.write(k + 1 < l.size() ? ",\n" : "\n");
        }
    }

    /** What the page did, alone (the scanner was opened and closed without a recording - it may be why). */
    synchronized String pageJson(String why) {
        StringBuilder b = new StringBuilder("{\"report\":\"Slab Scanner (Android): the scanner's page, no recording\",\"version\":" + q(version) + ",\"build\":" + q(build) + ",\"phone\":" + q(phone)
                + ",\"note\":" + q(why) + ",\"pageFields\":\"ms since the scanner screen opened, what, detail\",\"pageEventsDropped\":" + pageDropped + ",\n\"page\":[\n");
        for (int k = 0; k < page.size(); k++) b.append(page.get(k)).append(k + 1 < page.size() ? ",\n" : "\n");
        return b.append("]}\n").toString();
    }

    /** The recordings' zips in dir, newest first. */
    static File[] files(File dir) {
        File[] f = dir.listFiles((d, n) -> n.startsWith("slab-android-") && n.endsWith(".zip"));
        if (f == null) return new File[0];
        Arrays.sort(f, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        return f;
    }

    private static void prune(File dir) {
        File[] f = files(dir);
        for (int k = KEEP; k < f.length; k++) {
            //noinspection ResultOfMethodCallIgnored
            f[k].delete();
        }
        File[] parts = dir.listFiles((d, n) -> n.endsWith(".part"));
        if (parts != null) for (File p : parts) if (System.currentTimeMillis() - p.lastModified() > 600000) {
            //noinspection ResultOfMethodCallIgnored
            p.delete();
        }
    }
}
