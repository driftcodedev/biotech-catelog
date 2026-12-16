package io.github.driftcodedev.slabscanner;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.HandlerThread;

import java.io.IOException;
import java.io.Writer;
import java.util.ArrayList;
import java.util.List;

/**
 * The phone's motion sensors, as fast as each one goes, each reading with its own time stamp. On a Pixel the camera's
 * frames carry time stamps of the same clock (SENSOR_INFO_TIMESTAMP_SOURCE = REALTIME), so a frame's exposure can be
 * laid over the gyroscope's readings exactly: how far the phone turned WHILE the shutter was open is the blur.
 *
 * Kept: gyroscope (turning, rad/s), accelerometer (m/s2, with gravity), gravity, linear acceleration (without
 * gravity), rotation vector and game rotation vector (the phone's attitude), magnetometer, light (lux), pressure,
 * proximity. Readings go into plain arrays that grow, and are written out as text at the end of a test.
 */
final class Motion implements SensorEventListener {
    static final class Track {
        final Sensor sensor;
        final String name;
        final int dims;
        long[] t = new long[2048];
        float[] v;
        int n;

        Track(Sensor s, String name, int dims) {
            this.sensor = s;
            this.name = name;
            this.dims = dims;
            this.v = new float[2048 * dims];
        }
    }

    private final SensorManager sm;
    private final List<Track> tracks = new ArrayList<>();
    private HandlerThread thread;
    private volatile boolean recording;

    // the newest readings, for the screen and for each frame's line
    volatile float gx, gy, gz;          // gravity
    volatile float turn;                // the gyroscope's size, rad/s
    volatile float lux = -1;
    volatile boolean haveGravity;

    Motion(Context ctx) {
        sm = (SensorManager) ctx.getSystemService(Context.SENSOR_SERVICE);
        if (sm == null) return;
        add(Sensor.TYPE_GYROSCOPE, "gyroscope", 3);
        add(Sensor.TYPE_ACCELEROMETER, "accelerometer", 3);
        add(Sensor.TYPE_GRAVITY, "gravity", 3);
        add(Sensor.TYPE_LINEAR_ACCELERATION, "linearAcceleration", 3);
        add(Sensor.TYPE_ROTATION_VECTOR, "rotationVector", 4);
        add(Sensor.TYPE_GAME_ROTATION_VECTOR, "gameRotationVector", 4);
        add(Sensor.TYPE_MAGNETIC_FIELD, "magnetometer", 3);
        add(Sensor.TYPE_LIGHT, "light", 1);
        add(Sensor.TYPE_PRESSURE, "pressure", 1);
        add(Sensor.TYPE_PROXIMITY, "proximity", 1);
        // the phone's own extra sensors, where it has them (the Pixel 11 Pro: a light sensor on the BACK - what the
        // camera looks at -, a colour sensor, the motion chip's temperature); their values are kept as they come
        try {
            for (Sensor s : sm.getSensorList(Sensor.TYPE_ALL)) {
                String t = s.getStringType();
                if (t == null) continue;
                if (t.equals("com.google.sensor.rear_light")) tracks.add(new Track(s, "rearLight", 6));
                else if (t.equals("com.google.sensor.color")) tracks.add(new Track(s, "colour", 6));
                else if (t.equals("com.google.sensor.gyro_temperature")) tracks.add(new Track(s, "motionChipTemperature", 1));
            }
        } catch (Throwable ignored) {
        }
    }

    private void add(int type, String name, int dims) {
        Sensor s = sm.getDefaultSensor(type);
        if (s != null) tracks.add(new Track(s, name, dims));
    }

    /** Sensors on. Called when the test screen shows; readings are kept only between begin() and end(). */
    void start() {
        if (sm == null || thread != null) return;
        thread = new HandlerThread("motion");
        thread.start();
        Handler h = new Handler(thread.getLooper());
        for (Track t : tracks) {
            try {
                sm.registerListener(this, t.sensor, SensorManager.SENSOR_DELAY_FASTEST, h);
            } catch (Throwable ignored) {
            }
        }
    }

    void stop() {
        if (sm == null || thread == null) return;
        try {
            sm.unregisterListener(this);
        } catch (Throwable ignored) {
        }
        thread.quitSafely();
        thread = null;
    }

    void begin() {
        for (Track t : tracks) {
            synchronized (t) {
                t.n = 0;
            }
        }
        recording = true;
    }

    void end() {
        recording = false;
    }

    /** Degrees between the phone's back (the camera's line of sight) and straight down: 0 = held flat over a table. */
    float tiltDegrees() {
        if (!haveGravity) return -1;
        float g = (float) Math.sqrt(gx * gx + gy * gy + gz * gz);
        if (g < 1) return -1;
        return (float) Math.toDegrees(Math.acos(Math.max(-1, Math.min(1, gz / g))));
    }

    @Override
    public void onSensorChanged(SensorEvent e) {
        int type = e.sensor.getType();
        if (type == Sensor.TYPE_GRAVITY) {
            gx = e.values[0];
            gy = e.values[1];
            gz = e.values[2];
            haveGravity = true;
        } else if (type == Sensor.TYPE_GYROSCOPE) {
            turn = (float) Math.sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2]);
        } else if (type == Sensor.TYPE_LIGHT) {
            lux = e.values[0];
        }
        if (!recording) return;
        for (Track t : tracks) {
            if (t.sensor != e.sensor) continue;
            synchronized (t) {
                if (t.n == t.t.length) {
                    if (t.n >= 400000) return;           // a runaway test: stop keeping, never run out of memory
                    t.t = java.util.Arrays.copyOf(t.t, t.n * 2);
                    t.v = java.util.Arrays.copyOf(t.v, t.n * 2 * t.dims);
                }
                t.t[t.n] = e.timestamp;
                for (int i = 0; i < t.dims; i++) t.v[t.n * t.dims + i] = i < e.values.length ? e.values[i] : Float.NaN;
                t.n++;
            }
            break;
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
    }

    /** One line a sensor for the report: how many readings a second it gave. */
    String rates(long t0, long t1) {
        StringBuilder sb = new StringBuilder();
        double secs = Math.max(0.001, (t1 - t0) / 1e9);
        for (Track t : tracks) {
            if (sb.length() > 0) sb.append(", ");
            sb.append(t.name).append(' ').append(Math.round(t.n / secs)).append("/s");
        }
        return sb.toString();
    }

    /**
     * motion.json, written as text straight into the file: for each sensor its name, the part's own name and maker,
     * and rows [milliseconds since the test began, values...]. Times are on the clock the camera's frames use.
     */
    void write(Writer w, long t0) throws IOException {
        w.write("{\"what\":\"The phone's motion sensors during the test. rows: [ms since the test began (the camera frames' clock), values]. gyroscope rad/s; accelerometer, gravity, linearAcceleration m/s2; rotation vectors x,y,z,w; magnetometer microtesla; light lux (the sensor on the FRONT); pressure hPa; proximity cm; rearLight, colour, motionChipTemperature: the phone's own sensors, values as they come (null = not given). Axes: x to the phone's right, y to its top, z out of the screen.\",\n\"sensors\":[");
        boolean first = true;
        for (Track t : tracks) {
            synchronized (t) {
                if (!first) w.write(",");
                first = false;
                w.write("\n{\"sensor\":\"" + t.name + "\",\"part\":\"" + esc(t.sensor.getName()) + "\",\"maker\":\"" + esc(t.sensor.getVendor()) + "\",\"readings\":" + t.n + ",\"rows\":[");
                StringBuilder sb = new StringBuilder(64);
                for (int i = 0; i < t.n; i++) {
                    sb.setLength(0);
                    if (i > 0) sb.append(',');
                    sb.append('[');
                    fixed(sb, (t.t[i] - t0) / 1e6, 2);
                    for (int k = 0; k < t.dims; k++) {
                        sb.append(',');
                        fixed(sb, t.v[i * t.dims + k], 4);
                    }
                    sb.append(']');
                    w.write(sb.toString());
                }
                w.write("]}");
            }
        }
        w.write("\n]}\n");
    }

    /** A number with at most "decimals" decimals, written without String.format (a test has 100,000s of them). */
    static void fixed(StringBuilder sb, double v, int decimals) {
        if (Double.isNaN(v) || Double.isInfinite(v) || Math.abs(v) > 1e15) {
            sb.append("null");
            return;
        }
        long scale = 1;
        for (int i = 0; i < decimals; i++) scale *= 10;
        long r = Math.round(v * scale);
        if (r < 0) {
            sb.append('-');
            r = -r;
        }
        sb.append(r / scale);
        long frac = r % scale;
        if (frac == 0) return;
        sb.append('.');
        String s = Long.toString(frac);
        for (int i = s.length(); i < decimals; i++) sb.append('0');
        int end = s.length();
        while (end > 0 && s.charAt(end - 1) == '0') end--;
        sb.append(s, 0, end);
    }

    private static String esc(String s) {
        return s == null ? "" : s.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
