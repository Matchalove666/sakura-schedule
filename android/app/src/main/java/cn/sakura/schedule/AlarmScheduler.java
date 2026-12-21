package cn.sakura.schedule;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;
/** 精确闹钟排程：页面每次保存课表都会把未来 30 天的提醒重新交过来；无精确权限时降级为「闹钟时钟」 */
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
                try {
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
                            o.optString("course", ""),
                            o.optBoolean("full", false));
                } catch (Exception ignored) {
                    /* 单条失败（数据异常 / 权限变化）不影响其余闹钟 */
                }
            }
        } catch (Exception ignored) { }
    }

    /** Android 12+ 是否已允许「闹钟和提醒」（精确闹钟）特殊访问权限；低版本恒为 true */
    static boolean exactAllowed(Context ctx) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    private static int code(String id) {
        return id == null ? 0 : Math.abs(id.hashCode());
    }

    private static void schedule(Context ctx, AlarmManager am, String id, long trigger,
                                 String head, String course, String body, int lead,
                                 boolean vibrate, boolean persistent, long end,
                                 String date, String session, String courseId, boolean full) {
        Intent i = new Intent(ctx, ReminderReceiver.class);
        i.putExtra("id", id);
        i.putExtra("head", head);
        i.putExtra("course", course);
        i.putExtra("body", body);
        i.putExtra("lead", lead);
        i.putExtra("vibrate", vibrate);
        i.putExtra("persistent", persistent);
        i.putExtra("end", end);
        /* 全屏提醒：到点由通知的 fullScreenIntent 拉起 ReminderActivity（锁屏/熄屏时直接全屏） */
        i.putExtra("full", full);
        /* 点通知直达「今日」页时用来定位那门课 */
        i.putExtra("date", date);
        i.putExtra("session", session);
        i.putExtra("courseId", courseId);
        PendingIntent pi = PendingIntent.getBroadcast(ctx, code(id), i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        /* 精确到点：Android 12+ 需要「闹钟和提醒」特殊访问权限（SCHEDULE_EXACT_ALARM）。
           没有权限时 setExactAndAllowWhileIdle 与 setAlarmClock 都会抛 SecurityException
           （Android 14 起 setAlarmClock 也要该权限，之前在这里降级成 setAlarmClock 反而
           导致整批闹钟都排不上），所以这里降级为不需要权限的 setAndAllowWhileIdle：
           可能晚几分钟，但至少能响。用户在设置里开启精确闹钟后会自动恢复精确到点。 */
        if (exactAllowed(ctx)) {
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pi);
                return;
            } catch (SecurityException ignored) {
                /* 权限刚好被撤销：继续走下面的非精确兜底 */
            }
        }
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
