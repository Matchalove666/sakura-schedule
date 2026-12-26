package cn.sakura.schedule;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.CalendarContract;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.TimeZone;

/**
 * 把未来 8 周课表写进系统日历。
 * 优先建一个本地日历「樱花课程表」；建不了就退回主日历，只删除自己写的 [sakura] 事件。
 */
public final class CalendarSync {

    public interface Callback {
        void done(String json);
    }

    private CalendarSync() {}

    private static final Object SYNC_LOCK = new Object();

    public static void sync(Context ctx, String json, Callback cb) {
        new Thread(() -> {
            String result;
            synchronized (SYNC_LOCK) {
                try {
                    result = doSync(ctx, json);
                } catch (Exception e) {
                    result = "{\"ok\":false,\"message\":" +
                            JSONObject.quote("日历写入失败：" + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage())) + "}";
                }
            }
            cb.done(result);
        }).start();
    }

    private static String doSync(Context ctx, String json) throws Exception {
        if (Build.VERSION.SDK_INT >= 23) {
            if (ctx.checkSelfPermission(Manifest.permission.READ_CALENDAR) != PackageManager.PERMISSION_GRANTED ||
                    ctx.checkSelfPermission(Manifest.permission.WRITE_CALENDAR) != PackageManager.PERMISSION_GRANTED) {
                return "{\"ok\":false,\"message\":\"还没有日历权限\"}";
            }
        }
        ContentResolver cr = ctx.getContentResolver();
        SharedPreferences sp = ctx.getSharedPreferences("sakura", Context.MODE_PRIVATE);
        long calId = ensureCalendar(ctx, cr, sp);
        if (calId <= 0) {
            return "{\"ok\":false,\"message\":\"没有找到可写日历，去系统日历里建一个再来\"}";
        }
        boolean owned = sp.getBoolean("calendar_owned", false);

        if (owned) {
            cr.delete(CalendarContract.Events.CONTENT_URI,
                    CalendarContract.Events.CALENDAR_ID + "=?", new String[]{String.valueOf(calId)});
        } else {
            cr.delete(CalendarContract.Events.CONTENT_URI,
                    CalendarContract.Events.CALENDAR_ID + "=? AND " + CalendarContract.Events.DESCRIPTION + " LIKE ?",
                    new String[]{String.valueOf(calId), "[sakura]%"});
        }

        JSONArray arr = new JSONArray(json == null ? "[]" : json);
        String tz = TimeZone.getDefault().getID();
        int count = 0;
        for (int i = 0; i < arr.length(); i++) {
            try {
                JSONObject o = arr.getJSONObject(i);
                ContentValues cv = new ContentValues();
                cv.put(CalendarContract.Events.CALENDAR_ID, calId);
                cv.put(CalendarContract.Events.TITLE, o.optString("title", "课程"));
                cv.put(CalendarContract.Events.DTSTART, o.optLong("start"));
                cv.put(CalendarContract.Events.DTEND, o.optLong("end"));
                cv.put(CalendarContract.Events.EVENT_TIMEZONE, tz);
                cv.put(CalendarContract.Events.EVENT_LOCATION, o.optString("location", ""));
                cv.put(CalendarContract.Events.DESCRIPTION, o.optString("description", ""));
                cv.put(CalendarContract.Events.HAS_ALARM, 1);
                Uri uri = cr.insert(CalendarContract.Events.CONTENT_URI, cv);
                if (uri == null) continue;
                try {
                    long eventId = ContentUris.parseId(uri);
                    ContentValues reminder = new ContentValues();
                    reminder.put(CalendarContract.Reminders.EVENT_ID, eventId);
                    reminder.put(CalendarContract.Reminders.MINUTES, 10);
                    reminder.put(CalendarContract.Reminders.METHOD, CalendarContract.Reminders.METHOD_ALERT);
                    cr.insert(CalendarContract.Reminders.CONTENT_URI, reminder);
                } catch (Exception ignored) { }
                count++;
            } catch (Exception ignored) { }
        }

        JSONObject out = new JSONObject();
        out.put("ok", true);
        out.put("count", count);
        out.put("message", "已写入 " + count + " 个课表事件到系统日历");
        return out.toString();
    }

    private static long ensureCalendar(Context ctx, ContentResolver cr, SharedPreferences sp) {
        long saved = sp.getLong("calendar_id", -1);
        if (saved > 0 && exists(cr, saved)) return saved;

        long found = findCalendar(cr,
                CalendarContract.Calendars.ACCOUNT_TYPE + "=? AND " + CalendarContract.Calendars.NAME + "=?",
                new String[]{CalendarContract.ACCOUNT_TYPE_LOCAL, "樱花课程表"});
        if (found > 0) {
            sp.edit().putLong("calendar_id", found).putBoolean("calendar_owned", true).apply();
            return found;
        }

        try {
            ContentValues cv = new ContentValues();
            cv.put(CalendarContract.Calendars.ACCOUNT_NAME, "sakura.schedule");
            cv.put(CalendarContract.Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL);
            cv.put(CalendarContract.Calendars.NAME, "樱花课程表");
            cv.put(CalendarContract.Calendars.CALENDAR_DISPLAY_NAME, "樱花课程表");
            cv.put(CalendarContract.Calendars.CALENDAR_COLOR, 0xFF1D6573);
            cv.put(CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL, CalendarContract.Calendars.CAL_ACCESS_OWNER);
            cv.put(CalendarContract.Calendars.OWNER_ACCOUNT, "sakura.schedule");
            cv.put(CalendarContract.Calendars.CALENDAR_TIME_ZONE, TimeZone.getDefault().getID());
            cv.put(CalendarContract.Calendars.VISIBLE, 1);
            cv.put(CalendarContract.Calendars.SYNC_EVENTS, 1);

            Uri target = CalendarContract.Calendars.CONTENT_URI.buildUpon()
                    .appendQueryParameter(CalendarContract.CALLER_IS_SYNCADAPTER, "true")
                    .appendQueryParameter(CalendarContract.Calendars.ACCOUNT_NAME, "sakura.schedule")
                    .appendQueryParameter(CalendarContract.Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL)
                    .build();
            Uri uri = cr.insert(target, cv);
            if (uri != null) {
                long id = ContentUris.parseId(uri);
                sp.edit().putLong("calendar_id", id).putBoolean("calendar_owned", true).apply();
                return id;
            }
        } catch (Exception ignored) { }

        long primary = findCalendar(cr,
                CalendarContract.Calendars.IS_PRIMARY + "=1 AND " +
                        CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL + ">=500",
                null);
        if (primary <= 0) {
            primary = findCalendar(cr,
                    CalendarContract.Calendars.VISIBLE + "=1 AND " +
                            CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL + ">=500",
                    null);
        }
        if (primary > 0) {
            sp.edit().putLong("calendar_id", primary).putBoolean("calendar_owned", false).apply();
        }
        return primary;
    }

    private static long findCalendar(ContentResolver cr, String where, String[] args) {
        Cursor c = null;
        try {
            c = cr.query(CalendarContract.Calendars.CONTENT_URI,
                    new String[]{CalendarContract.Calendars._ID}, where, args, null);
            if (c != null && c.moveToFirst()) return c.getLong(0);
        } catch (Exception ignored) {
        } finally {
            if (c != null) c.close();
        }
        return -1;
    }

    private static boolean exists(ContentResolver cr, long id) {
        Cursor c = null;
        try {
            c = cr.query(ContentUris.withAppendedId(CalendarContract.Calendars.CONTENT_URI, id),
                    new String[]{CalendarContract.Calendars._ID}, null, null, null);
            return c != null && c.moveToFirst();
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.close();
        }
    }
}
