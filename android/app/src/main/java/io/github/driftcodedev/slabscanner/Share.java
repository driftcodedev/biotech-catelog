package io.github.driftcodedev.slabscanner;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;

import java.io.OutputStream;

/**
 * Files the app hands over. Each one is written into the phone's Downloads/SlabScanner folder (so it can be found in
 * the Files app, attached in a chat or put on Drive) and can be sent through Android's share sheet. No storage
 * permission is needed for either on Android 10 and later.
 */
final class Share {
    static final String FOLDER = Environment.DIRECTORY_DOWNLOADS + "/SlabScanner";

    interface Writer {
        void write(OutputStream os) throws Exception;
    }

    /** Writes a new file into Downloads/SlabScanner and returns its address (null: it could not be written). */
    static Uri save(Activity a, String name, String mime, Writer w) throws Exception {
        ContentResolver cr = a.getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, FOLDER);
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        if (uri == null) throw new IllegalStateException("the phone gave no place in Downloads");
        try {
            try (OutputStream os = cr.openOutputStream(uri)) {
                if (os == null) throw new IllegalStateException("the file in Downloads could not be opened");
                w.write(os);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(uri, done, null, null);
            return uri;
        } catch (Exception e) {
            try {
                cr.delete(uri, null, null);
            } catch (Exception ignored) {
            }
            throw e;
        }
    }

    static void send(Activity a, Uri uri, String mime, String title) {
        Intent i = new Intent(Intent.ACTION_SEND);
        i.setType(mime);
        i.putExtra(Intent.EXTRA_STREAM, uri);
        i.setClipData(ClipData.newRawUri("", uri));
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        a.startActivity(Intent.createChooser(i, title));
    }
}
