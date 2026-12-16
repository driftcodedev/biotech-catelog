package io.github.driftcodedev.slabscanner;

import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.ImageFormat;
import android.graphics.Rect;
import android.hardware.Sensor;
import android.hardware.SensorManager;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.CaptureResult;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.MediaRecorder;
import android.os.BatteryManager;
import android.os.Build;
import android.os.PowerManager;
import android.util.DisplayMetrics;
import android.util.Range;
import android.util.Rational;
import android.util.Size;
import android.util.SizeF;
import android.view.SurfaceHolder;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.lang.reflect.Array;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Everything the phone says about its own cameras and sensors, as it says it. Android lets an app ASK for manual
 * shutter, a chosen lens, focus in real units and so on, but each phone decides what it reports - so this list, read
 * from the phone in hand, is the ground the scanner is built on (which lenses there are, how near each one focuses,
 * which sizes and rates the live picture has, what can be set by hand).
 *
 * Two outputs: json() is the whole list for a file; summary() is a page of plain lines to read on the phone or paste.
 */
final class CamInfo {

    /** One camera as the phone lists it: a "logical" camera (what an app opens) or one physical lens behind it. */
    static final class Lens {
        String id;                // the id to open (a logical camera) or to bind a picture to (a physical lens)
        String parent;            // for a physical lens: the logical camera it belongs to; null for a logical camera
        boolean back;
        boolean logical;          // made of several physical lenses
        String[] physical = new String[0];
        float focal;              // mm
        float aperture;
        float sensorW, sensorH;   // mm
        double hfov;              // degrees, across the sensor's long side
        float minFocusDiopters;   // 0 = fixed focus
        int focusCalibration = -1;
        int level = -1;
        boolean manualSensor, raw;
        CameraCharacteristics chars;
    }

    static String facingName(Integer f) {
        if (f == null) return "?";
        switch (f) {
            case CameraCharacteristics.LENS_FACING_BACK: return "back";
            case CameraCharacteristics.LENS_FACING_FRONT: return "front";
            case CameraCharacteristics.LENS_FACING_EXTERNAL: return "external";
            default: return "facing " + f;
        }
    }

    static String levelName(int l) {
        switch (l) {
            case CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_LEGACY: return "legacy";
            case CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_LIMITED: return "limited";
            case CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_FULL: return "full";
            case CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_3: return "level 3";
            case CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_EXTERNAL: return "external";
            default: return "level " + l;
        }
    }

    static String capabilityName(int c) {
        switch (c) {
            case 0: return "BACKWARD_COMPATIBLE";
            case 1: return "MANUAL_SENSOR";
            case 2: return "MANUAL_POST_PROCESSING";
            case 3: return "RAW";
            case 4: return "PRIVATE_REPROCESSING";
            case 5: return "READ_SENSOR_SETTINGS";
            case 6: return "BURST_CAPTURE";
            case 7: return "YUV_REPROCESSING";
            case 8: return "DEPTH_OUTPUT";
            case 9: return "CONSTRAINED_HIGH_SPEED_VIDEO";
            case 10: return "MOTION_TRACKING";
            case 11: return "LOGICAL_MULTI_CAMERA";
            case 12: return "MONOCHROME";
            case 13: return "SECURE_IMAGE_DATA";
            case 14: return "SYSTEM_CAMERA";
            case 15: return "OFFLINE_PROCESSING";
            case 16: return "ULTRA_HIGH_RESOLUTION_SENSOR";
            case 17: return "REMOSAIC_REPROCESSING";
            case 18: return "DYNAMIC_RANGE_TEN_BIT";
            case 19: return "STREAM_USE_CASE";
            case 20: return "COLOR_SPACE_PROFILES";
            default: return "capability " + c;
        }
    }

    static String formatName(int f) {
        switch (f) {
            case ImageFormat.YUV_420_888: return "YUV_420_888";
            case ImageFormat.JPEG: return "JPEG";
            case ImageFormat.RAW_SENSOR: return "RAW_SENSOR";
            case ImageFormat.RAW10: return "RAW10";
            case ImageFormat.RAW12: return "RAW12";
            case ImageFormat.RAW_PRIVATE: return "RAW_PRIVATE";
            case ImageFormat.PRIVATE: return "PRIVATE";
            case ImageFormat.DEPTH16: return "DEPTH16";
            case ImageFormat.DEPTH_POINT_CLOUD: return "DEPTH_POINT_CLOUD";
            case ImageFormat.DEPTH_JPEG: return "DEPTH_JPEG";
            case ImageFormat.HEIC: return "HEIC";
            case ImageFormat.Y8: return "Y8";
            case ImageFormat.YCBCR_P010: return "YCBCR_P010";
            case ImageFormat.NV21: return "NV21";
            case ImageFormat.YV12: return "YV12";
            default: return "format 0x" + Integer.toHexString(f);
        }
    }

    /** Every lens on the back of the phone: the logical cameras first, then the physical lenses behind them. */
    static List<Lens> lenses(Context ctx) {
        List<Lens> out = new ArrayList<>();
        CameraManager cm = (CameraManager) ctx.getSystemService(Context.CAMERA_SERVICE);
        if (cm == null) return out;
        try {
            Set<String> seen = new LinkedHashSet<>();
            for (String id : cm.getCameraIdList()) {
                Lens l = lens(cm, id, null);
                if (l == null) continue;
                out.add(l);
                seen.add(id);
            }
            List<Lens> more = new ArrayList<>();
            for (Lens l : out) {
                for (String p : l.physical) {
                    if (seen.contains(p)) continue;
                    seen.add(p);
                    Lens pl = lens(cm, p, l.id);
                    if (pl != null) more.add(pl);
                }
            }
            out.addAll(more);
        } catch (Throwable ignored) {
        }
        return out;
    }

    static Lens lens(CameraManager cm, String id, String parent) {
        try {
            CameraCharacteristics c = cm.getCameraCharacteristics(id);
            Lens l = new Lens();
            l.id = id;
            l.parent = parent;
            l.chars = c;
            Integer facing = c.get(CameraCharacteristics.LENS_FACING);
            l.back = facing != null && facing == CameraCharacteristics.LENS_FACING_BACK;
            int[] caps = c.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES);
            if (caps != null) {
                for (int cap : caps) {
                    if (cap == CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_LOGICAL_MULTI_CAMERA) l.logical = true;
                    if (cap == CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_MANUAL_SENSOR) l.manualSensor = true;
                    if (cap == CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_RAW) l.raw = true;
                }
            }
            try {
                Set<String> ph = c.getPhysicalCameraIds();
                l.physical = ph.toArray(new String[0]);
            } catch (Throwable ignored) {
            }
            float[] f = c.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS);
            if (f != null && f.length > 0) l.focal = f[0];
            float[] ap = c.get(CameraCharacteristics.LENS_INFO_AVAILABLE_APERTURES);
            if (ap != null && ap.length > 0) l.aperture = ap[0];
            SizeF ps = c.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE);
            if (ps != null) {
                l.sensorW = Math.max(ps.getWidth(), ps.getHeight());
                l.sensorH = Math.min(ps.getWidth(), ps.getHeight());
            }
            if (l.focal > 0 && l.sensorW > 0) l.hfov = Math.toDegrees(2 * Math.atan(l.sensorW / (2 * l.focal)));
            Float mf = c.get(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE);
            if (mf != null) l.minFocusDiopters = mf;
            Integer cal = c.get(CameraCharacteristics.LENS_INFO_FOCUS_DISTANCE_CALIBRATION);
            if (cal != null) l.focusCalibration = cal;
            Integer lvl = c.get(CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL);
            if (lvl != null) l.level = lvl;
            return l;
        } catch (Throwable e) {
            return null;
        }
    }

    // ------------------------------------------------------------------------------------------------- the whole list

    static JSONObject json(Context ctx) {
        JSONObject o = new JSONObject();
        try {
            o.put("report", "Slab Scanner for Android: what this phone says of its cameras and sensors");
            o.put("version", BuildConfig.SLAB_VERSION);
            o.put("build", BuildConfig.SLAB_BUILD);
            o.put("at", new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssZ", Locale.US).format(new java.util.Date()));
            o.put("phone", phone(ctx));
            JSONArray cams = new JSONArray();
            JSONArray errors = new JSONArray();
            CameraManager cm = (CameraManager) ctx.getSystemService(Context.CAMERA_SERVICE);
            if (cm != null) {
                try {
                    JSONArray ids = new JSONArray();
                    for (String id : cm.getCameraIdList()) ids.put(id);
                    o.put("cameraIdList", ids);
                } catch (Throwable e) {
                    errors.put("cameraIdList: " + e);
                }
                if (Build.VERSION.SDK_INT >= 30) {
                    try {
                        JSONArray sets = new JSONArray();
                        for (Set<String> s : cm.getConcurrentCameraIds()) sets.put(new JSONArray(s));
                        o.put("concurrentCameraIds", sets);
                    } catch (Throwable e) {
                        errors.put("concurrentCameraIds: " + e);
                    }
                }
                for (Lens l : lenses(ctx)) {
                    try {
                        cams.put(camera(l));
                    } catch (Throwable e) {
                        errors.put("camera " + l.id + ": " + e);
                    }
                }
            }
            o.put("cameras", cams);
            o.put("sensors", sensors(ctx));
            if (errors.length() > 0) o.put("errors", errors);
            o.put("summary", new JSONArray(summary(ctx)));
        } catch (JSONException ignored) {
        }
        return o;
    }

    static JSONObject phone(Context ctx) throws JSONException {
        JSONObject p = new JSONObject();
        p.put("manufacturer", Build.MANUFACTURER);
        p.put("model", Build.MODEL);
        p.put("device", Build.DEVICE);
        p.put("product", Build.PRODUCT);
        p.put("hardware", Build.HARDWARE);
        p.put("android", Build.VERSION.RELEASE);
        p.put("sdk", Build.VERSION.SDK_INT);
        p.put("securityPatch", Build.VERSION.SECURITY_PATCH);
        p.put("buildId", Build.ID);
        if (Build.VERSION.SDK_INT >= 31) {
            p.put("socMaker", Build.SOC_MANUFACTURER);
            p.put("socModel", Build.SOC_MODEL);
        }
        p.put("cores", Runtime.getRuntime().availableProcessors());
        p.put("maxHeapMb", Runtime.getRuntime().maxMemory() / (1024 * 1024));
        try {
            DisplayMetrics dm = ctx.getResources().getDisplayMetrics();
            p.put("screen", dm.widthPixels + "x" + dm.heightPixels + " at " + dm.densityDpi + " dpi");
        } catch (Throwable ignored) {
        }
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                p.put("thermalStatus", pm.getCurrentThermalStatus());
                if (Build.VERSION.SDK_INT >= 30) p.put("thermalHeadroom10s", num(pm.getThermalHeadroom(10)));
            }
        } catch (Throwable ignored) {
        }
        try {
            Intent b = ctx.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (b != null) {
                p.put("batteryPercent", b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1));
                p.put("batteryTempC", b.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) / 10.0);
            }
        } catch (Throwable ignored) {
        }
        return p;
    }

    static JSONObject camera(Lens l) throws JSONException {
        CameraCharacteristics c = l.chars;
        JSONObject o = new JSONObject();
        o.put("id", l.id);
        if (l.parent != null) o.put("physicalLensOf", l.parent);
        o.put("facing", facingName(c.get(CameraCharacteristics.LENS_FACING)));
        o.put("level", levelName(l.level));
        o.put("logicalMultiCamera", l.logical);
        o.put("physicalIds", new JSONArray(java.util.Arrays.asList(l.physical)));
        JSONArray caps = new JSONArray();
        int[] cv = c.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES);
        if (cv != null) for (int x : cv) caps.put(capabilityName(x));
        o.put("capabilities", caps);
        o.put("focalMm", num(l.focal));
        o.put("aperture", num(l.aperture));
        o.put("sensorMm", num(l.sensorW) + " x " + num(l.sensorH));
        o.put("fieldOfViewDegrees", Math.round(l.hfov * 10) / 10.0);
        o.put("closestFocusMm", l.minFocusDiopters > 0 ? Math.round(1000.0 / l.minFocusDiopters) : 0);

        JSONObject keys = new JSONObject();
        for (CameraCharacteristics.Key<?> k : c.getKeys()) {
            try {
                keys.put(k.getName(), val(c.get(k)));
            } catch (Throwable e) {
                keys.put(k.getName(), "could not be read: " + e);
            }
        }
        o.put("says", keys);

        o.put("canBeSet", names(c.getAvailableCaptureRequestKeys()));
        o.put("reportsPerFrame", names(c.getAvailableCaptureResultKeys()));
        try {
            o.put("sessionKeys", names(c.getAvailableSessionKeys()));
        } catch (Throwable ignored) {
        }
        try {
            o.put("canBeSetPerPhysicalLens", names(c.getAvailablePhysicalCameraRequestKeys()));
        } catch (Throwable ignored) {
        }
        return o;
    }

    static JSONArray names(List<?> keys) {
        JSONArray a = new JSONArray();
        if (keys == null) return a;
        List<String> n = new ArrayList<>();
        for (Object k : keys) {
            if (k instanceof CaptureRequest.Key) n.add(((CaptureRequest.Key<?>) k).getName());
            else if (k instanceof CaptureResult.Key) n.add(((CaptureResult.Key<?>) k).getName());
            else n.add(String.valueOf(k));
        }
        Collections.sort(n);
        for (String s : n) a.put(s);
        return a;
    }

    static Object num(double d) {
        if (Double.isNaN(d) || Double.isInfinite(d)) return String.valueOf(d);
        return Math.round(d * 10000) / 10000.0;
    }

    /** A value of any kind the camera hands over, as something JSON can hold. */
    static Object val(Object v) throws JSONException {
        if (v == null) return JSONObject.NULL;
        if (v instanceof Boolean || v instanceof Integer || v instanceof Long || v instanceof String) return v;
        if (v instanceof Float) return num((Float) v);
        if (v instanceof Double) return num((Double) v);
        if (v instanceof Number) return ((Number) v).longValue();
        if (v instanceof StreamConfigurationMap) return streams((StreamConfigurationMap) v);
        if (v instanceof Range) {
            Range<?> r = (Range<?>) v;
            JSONArray a = new JSONArray();
            a.put(val(r.getLower()));
            a.put(val(r.getUpper()));
            return a;
        }
        if (v instanceof Size) return ((Size) v).getWidth() + "x" + ((Size) v).getHeight();
        if (v instanceof SizeF) return num(((SizeF) v).getWidth()) + " x " + num(((SizeF) v).getHeight());
        if (v instanceof Rational) return v.toString();
        if (v instanceof Rect) {
            Rect r = (Rect) v;
            return r.left + "," + r.top + " " + r.width() + "x" + r.height();
        }
        if (v.getClass().isArray()) {
            JSONArray a = new JSONArray();
            int n = Array.getLength(v);
            for (int i = 0; i < n && i < 600; i++) a.put(val(Array.get(v, i)));
            if (n > 600) a.put("... " + n + " in all");
            return a;
        }
        return String.valueOf(v);
    }

    /** The picture sizes of one camera: each kind of picture, each size, and how many a second it can give. */
    static JSONObject streams(StreamConfigurationMap m) throws JSONException {
        JSONObject o = new JSONObject();
        int[] formats = m.getOutputFormats();
        if (formats != null) {
            for (int f : formats) {
                JSONObject fo = new JSONObject();
                fo.put("sizes", sizes(m, f, m.getOutputSizes(f)));
                try {
                    Size[] hi = m.getHighResolutionOutputSizes(f);
                    if (hi != null && hi.length > 0) fo.put("slowLargeSizes", sizes(m, f, hi));
                } catch (Throwable ignored) {
                }
                o.put(formatName(f), fo);
            }
        }
        try {
            Size[] hs = m.getHighSpeedVideoSizes();
            if (hs != null && hs.length > 0) {
                JSONArray a = new JSONArray();
                for (Size s : hs) {
                    StringBuilder sb = new StringBuilder(s.getWidth() + "x" + s.getHeight() + ":");
                    for (Range<Integer> r : m.getHighSpeedVideoFpsRangesFor(s)) sb.append(' ').append(r.getLower()).append('-').append(r.getUpper());
                    a.put(sb.toString());
                }
                o.put("highSpeedVideo", a);
            }
        } catch (Throwable ignored) {
        }
        try {
            o.put("forThePreview", plain(m.getOutputSizes(SurfaceHolder.class)));
            o.put("forTheRecorder", plain(m.getOutputSizes(MediaRecorder.class)));
        } catch (Throwable ignored) {
        }
        return o;
    }

    static JSONArray plain(Size[] ss) {
        JSONArray a = new JSONArray();
        if (ss != null) for (Size s : ss) a.put(s.getWidth() + "x" + s.getHeight());
        return a;
    }

    static JSONArray sizes(StreamConfigurationMap m, int format, Size[] ss) {
        JSONArray a = new JSONArray();
        if (ss == null) return a;
        for (Size s : ss) {
            String line = s.getWidth() + "x" + s.getHeight();
            try {
                long d = m.getOutputMinFrameDuration(format, s);
                if (d > 0) line += " " + (Math.round(1e10 / d) / 10.0) + "/s";
                long st = m.getOutputStallDuration(format, s);
                if (st > 0) line += " stall " + Math.round(st / 1e6) + "ms";
            } catch (Throwable ignored) {
            }
            a.put(line);
        }
        return a;
    }

    static JSONArray sensors(Context ctx) throws JSONException {
        JSONArray a = new JSONArray();
        SensorManager sm = (SensorManager) ctx.getSystemService(Context.SENSOR_SERVICE);
        if (sm == null) return a;
        for (Sensor s : sm.getSensorList(Sensor.TYPE_ALL)) {
            JSONObject o = new JSONObject();
            o.put("type", s.getStringType());
            o.put("name", s.getName());
            o.put("maker", s.getVendor());
            int min = s.getMinDelay();
            o.put("fastestPerSecond", min > 0 ? Math.round(1e6 / min) : 0);
            o.put("range", num(s.getMaximumRange()));
            o.put("step", num(s.getResolution()));
            o.put("wakeUp", s.isWakeUpSensor());
            a.put(o);
        }
        return a;
    }

    // ------------------------------------------------------------------------------------------------ the short page

    /** Lines to read on the phone: each back lens with what matters for reading slabs. */
    static List<String> summary(Context ctx) {
        List<String> out = new ArrayList<>();
        out.add("Slab Scanner " + BuildConfig.SLAB_VERSION + " (build " + BuildConfig.SLAB_BUILD + ") on " + Build.MANUFACTURER + " " + Build.MODEL + ", Android " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")");
        List<Lens> all = lenses(ctx);
        Lens widest = null;
        for (Lens l : all) if (l.back && !l.logical && l.hfov > 0 && l.hfov < 100 && (widest == null || Math.abs(l.hfov - 80) < Math.abs(widest.hfov - 80))) widest = l;
        int back = 0;
        for (Lens l : all) {
            if (!l.back) continue;
            back++;
            CameraCharacteristics c = l.chars;
            StringBuilder sb = new StringBuilder();
            sb.append(l.parent != null ? "LENS " + l.id + " (behind camera " + l.parent + ")" : "CAMERA " + l.id);
            if (l.logical) sb.append(" = lenses ").append(String.join(", ", l.physical));
            sb.append("\n  ").append(String.format(Locale.US, "%.1f mm f/%.2f, %.0f degrees", l.focal, l.aperture, l.hfov));
            if (widest != null && widest.hfov > 0 && l.hfov > 0) {
                double zoom = Math.tan(Math.toRadians(widest.hfov / 2)) / Math.tan(Math.toRadians(l.hfov / 2));
                sb.append(String.format(Locale.US, " (about %.1fx)", zoom));
            }
            sb.append(String.format(Locale.US, ", sensor %.1f x %.1f mm", l.sensorW, l.sensorH));
            sb.append("\n  closest focus: ");
            if (l.minFocusDiopters > 0) sb.append(String.format(Locale.US, "%.0f mm (%.1f in)", 1000 / l.minFocusDiopters, 1000 / l.minFocusDiopters / 25.4));
            else sb.append("fixed focus");
            sb.append(l.focusCalibration == 2 ? ", distances calibrated" : l.focusCalibration == 1 ? ", distances approximate" : l.focusCalibration == 0 ? ", distances NOT in real units" : "");
            Range<Long> exp = c.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE);
            Range<Integer> iso = c.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE);
            sb.append("\n  by hand: ").append(l.manualSensor ? "shutter, ISO and focus can be set" : "NO manual shutter / ISO");
            if (exp != null) sb.append(", shutter ").append(shutter(exp.getLower())).append(" to ").append(shutter(exp.getUpper()));
            if (iso != null) sb.append(", ISO ").append(iso.getLower()).append("-").append(iso.getUpper());
            if (Build.VERSION.SDK_INT >= 30) {
                Range<Float> z = c.get(CameraCharacteristics.CONTROL_ZOOM_RATIO_RANGE);
                if (z != null) sb.append(String.format(Locale.US, "\n  zoom %.1fx to %.1fx", z.getLower(), z.getUpper()));
            }
            StreamConfigurationMap m = c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
            if (m != null) {
                Size best = null;
                Size[] ys = m.getOutputSizes(ImageFormat.YUV_420_888);
                if (ys != null) for (Size s : ys) if (best == null || (long) s.getWidth() * s.getHeight() > (long) best.getWidth() * best.getHeight()) best = s;
                if (best != null) {
                    sb.append("\n  live picture up to ").append(best.getWidth()).append("x").append(best.getHeight());
                    try {
                        long d = m.getOutputMinFrameDuration(ImageFormat.YUV_420_888, best);
                        if (d > 0) sb.append(" at ").append(Math.round(1e9 / d)).append(" a second");
                    } catch (Throwable ignored) {
                    }
                }
            }
            int[] ois = c.get(CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION);
            boolean hasOis = false;
            if (ois != null) for (int x : ois) if (x == CameraCharacteristics.LENS_OPTICAL_STABILIZATION_MODE_ON) hasOis = true;
            Integer ts = c.get(CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE);
            sb.append("\n  ").append(levelName(l.level)).append(hasOis ? ", stabilized lens" : ", no lens stabilizer").append(l.raw ? ", raw" : "")
                    .append(ts != null && ts == CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE_REALTIME ? ", frames on the motion sensors' clock" : ", frames on a clock of their own");
            out.add(sb.toString());
        }
        if (back == 0) out.add("No back camera was listed.");
        try {
            SensorManager sm = (SensorManager) ctx.getSystemService(Context.SENSOR_SERVICE);
            StringBuilder sb = new StringBuilder("MOTION SENSORS");
            int[] types = {Sensor.TYPE_GYROSCOPE, Sensor.TYPE_ACCELEROMETER, Sensor.TYPE_GRAVITY, Sensor.TYPE_ROTATION_VECTOR, Sensor.TYPE_MAGNETIC_FIELD, Sensor.TYPE_LIGHT, Sensor.TYPE_PRESSURE};
            String[] names = {"gyroscope", "accelerometer", "gravity", "rotation", "compass", "light", "barometer"};
            for (int i = 0; i < types.length; i++) {
                Sensor s = sm == null ? null : sm.getDefaultSensor(types[i]);
                sb.append("\n  ").append(names[i]).append(": ");
                if (s == null) sb.append("none");
                else sb.append(s.getMinDelay() > 0 ? "up to " + Math.round(1e6 / s.getMinDelay()) + " a second" : "on change");
            }
            out.add(sb.toString());
        } catch (Throwable ignored) {
        }
        return out;
    }

    static String shutter(long ns) {
        if (ns <= 0) return "?";
        double s = ns / 1e9;
        if (s >= 0.5) return String.format(Locale.US, "%.1f s", s);
        return "1/" + Math.round(1 / s);
    }
}
