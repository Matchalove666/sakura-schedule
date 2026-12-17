package cn.sakura.schedule;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;
/** 非精确闹钟排程：页面每次保存课表都会把未来 30 天的提醒重新交过来 */
public final class AlarmScheduler {

    static final String PREFS = "sakura";
    static final String KEY = "alarms";

    private AlarmScheduler() {}

    static String saved(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]");
    }

    static void sync(Context ctx, String json) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        if (json == null || json.length() == 0) json = "[]";

        // 取消上一批
        try {
            JSONArray old = new JSONArray(sp.getString(KEY, "[]"));
            for (int i = 0; i < old.length(); i++) {
                JSONObject o = old.optJSONObject(i);
                if (o != null) cancel(ctx, am, o.optString("id", ""));
            }
        } catch (Exception ignored) { }

        sp.edit().putString(KEY, json).apply();

        try {
            JSONArray arr = new JSONArray(json);
            long now = System.currentTimeMillis();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                long at = o.optLong("at", 0L);
                int lead = Math.max(0, o.optInt("lead", 0));
                long trigger = at - lead * 60000L;
                if (trigger <= now) continue;
                schedule(ctx, am,
                        o.optString("id", "class-" + i + "-" + at),
                        trigger,
                        o.optString("head", ""),
                        o.optString("title", Lang.tr(ctx, "上课", "Class")),
                        o.optString("body", ""),
                        lead,
                        o.optBoolean("vibrate", true),
                        o.optBoolean("persistent", false),
                        o.optLong("end", 0L),
                        o.optString("date", ""),
                        o.optString("session", ""),
                        o.optString("course", ""));
            }
        } catch (Exception ignored) { }
    }

    private static int code(String id) {
        return id == null ? 0 : Math.abs(id.hashCode());
    }

    private static void schedule(Context ctx, AlarmManager am, String id, long trigger,
                                 String head, String course, String body, int lead,
                                 boolean vibrate, boolean persistent, long end,
                                 String date, String session, String courseId) {
        Intent i = new Intent(ctx, ReminderReceiver.class);
        i.putExtra("id", id);
        i.putExtra("head", head);
        i.putExtra("course", course);
        i.putExtra("body", body);
        i.putExtra("lead", lead);
        i.putExtra("vibrate", vibrate);
        i.putExtra("persistent", persistent);
        i.putExtra("end", end);
        /* 点通知直达「今日」页时用来定位那门课 */
        i.putExtra("date", date);
        i.putExtra("session", session);
        i.putExtra("courseId", courseId);
        PendingIntent pi = PendingIntent.getBroadcast(ctx, code(id), i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        /* 不要求精确闹钟权限，统一用非精确调度（可能晚几分钟，但无需 SCHEDULE_EXACT_ALARM） */
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pi);
    }

    private static void cancel(Context ctx, AlarmManager am, String id) {
        Intent i = new Intent(ctx, ReminderReceiver.class);
        PendingIntent pi = PendingIntent.getBroadcast(ctx, code(id), i,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (pi != null) {
            am.cancel(pi);
            pi.cancel();
        }
    }
}
