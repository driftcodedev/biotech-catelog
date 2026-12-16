package io.github.driftcodedev.slabscanner;

import android.graphics.Point;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.barcode.BarcodeScanner;
import com.google.mlkit.vision.barcode.BarcodeScannerOptions;
import com.google.mlkit.vision.barcode.BarcodeScanning;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.common.InputImage;

import java.util.ArrayList;
import java.util.List;

/**
 * Google's barcode reader (ML Kit, the model packed into the app so it works with no signal). The only file that
 * touches Google's library: everything else sees Hit - the text, the kind of code, and its four corners in the dots of
 * the picture handed in.
 *
 * read() takes a grey picture in the camera's own layout (NV21: w x h grey bytes, then w x h / 2 bytes of colour,
 * which are all 128 = no colour) and blocks until the reader answers, so it is called from a reader thread.
 */
final class GoogleReader {
    static final class Hit {
        String text;
        int format;             // Certs.F_*
        int[] xy = new int[8];  // the corners: x0, y0, x1, y1, x2, y2, x3, y3
    }

    private final BarcodeScanner scanner;

    GoogleReader() {
        scanner = BarcodeScanning.getClient(new BarcodeScannerOptions.Builder()
                .setBarcodeFormats(Barcode.FORMAT_CODE_128, Barcode.FORMAT_ITF, Barcode.FORMAT_QR_CODE, Barcode.FORMAT_DATA_MATRIX)
                .build());
    }

    List<Hit> read(byte[] nv21, int w, int h) throws Exception {
        InputImage img = InputImage.fromByteArray(nv21, w, h, 0, InputImage.IMAGE_FORMAT_NV21);
        List<Barcode> found = Tasks.await(scanner.process(img));
        List<Hit> out = new ArrayList<>();
        if (found == null) return out;
        for (Barcode b : found) {
            String t = b.getRawValue();
            if (t == null) continue;
            Hit hit = new Hit();
            hit.text = t;
            int f = b.getFormat();
            hit.format = f == Barcode.FORMAT_CODE_128 ? Certs.F_CODE128 : f == Barcode.FORMAT_ITF ? Certs.F_ITF
                    : f == Barcode.FORMAT_QR_CODE ? Certs.F_QR : f == Barcode.FORMAT_DATA_MATRIX ? Certs.F_DM : Certs.F_OTHER;
            Point[] c = b.getCornerPoints();
            if (c != null && c.length >= 4) {
                for (int i = 0; i < 4; i++) {
                    hit.xy[2 * i] = c[i].x;
                    hit.xy[2 * i + 1] = c[i].y;
                }
            } else if (b.getBoundingBox() != null) {
                android.graphics.Rect r = b.getBoundingBox();
                hit.xy = new int[]{r.left, r.top, r.right, r.top, r.right, r.bottom, r.left, r.bottom};
            }
            out.add(hit);
        }
        return out;
    }

    void close() {
        try {
            scanner.close();
        } catch (Throwable ignored) {
        }
    }
}
