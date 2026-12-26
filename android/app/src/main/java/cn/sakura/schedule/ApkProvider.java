package cn.sakura.schedule;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * 极简 FileProvider：把 cache/apk/ 下的 APK 以 content:// 暴露给系统安装器。
 * 项目不用 Gradle / androidx，故手写等价实现，避免引入 androidx 依赖。
 */
public final class ApkProvider extends ContentProvider {

    private File apkDir;

    @Override
    public boolean onCreate() {
        apkDir = new File(getContext().getCacheDir(), "apk");
        if (!apkDir.exists()) apkDir.mkdirs();
        return true;
    }

    static Uri uriFor(Context context, File file) {
        return new Uri.Builder()
                .scheme("content")
                .authority("cn.sakura.schedule.fileprovider")
                .appendPath(file.getName())
                .build();
    }

    private File fileFor(Uri uri) throws FileNotFoundException {
        if (uri == null || apkDir == null) throw new FileNotFoundException("Invalid URI");
        String name = uri.getLastPathSegment();
        if (name == null || name.isEmpty() || name.contains("/") || name.contains("\\") || name.contains("..")) {
            throw new FileNotFoundException("Invalid filename");
        }
        try {
            File base = apkDir.getCanonicalFile();
            File f = new File(base, name).getCanonicalFile();
            String basePath = base.getPath();
            if (!f.getPath().startsWith(basePath + File.separator)) {
                throw new FileNotFoundException("Path outside apkDir");
            }
            return f;
        } catch (FileNotFoundException e) {
            throw e;
        } catch (Exception e) {
            throw new FileNotFoundException("Cannot resolve file");
        }
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File f = fileFor(uri);
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        if (projection == null) projection = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor c = new MatrixCursor(projection);
        File f;
        try {
            f = fileFor(uri);
        } catch (FileNotFoundException e) {
            return c;
        }
        if (!f.exists()) return c;
        Object[] row = new Object[projection.length];
        for (int i = 0; i < projection.length; i++) {
            String p = projection[i];
            if (OpenableColumns.DISPLAY_NAME.equals(p)) row[i] = f.getName();
            else if (OpenableColumns.SIZE.equals(p)) row[i] = f.length();
            else row[i] = null;
        }
        c.addRow(row);
        return c;
    }

    @Override
    public String getType(Uri uri) { return "application/vnd.android.package-archive"; }

    @Override
    public Uri insert(Uri uri, ContentValues values) { return null; }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) { return 0; }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) { return 0; }
}
