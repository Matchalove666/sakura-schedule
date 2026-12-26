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

    static synchronized void sync(Context ctx, String json) {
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
                            o.optString("course", ""));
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

    /** 稍后提醒（5 分钟后再响）：独立排程一条单次闹钟，不覆盖已保存的课表闹钟列表 */
    static void scheduleSnooze(Context ctx, String id, long trigger, String head, String course,
                               String body, boolean vibrate,
                               String date, String session, String courseId) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        String sid = (id == null || id.length() == 0 ? "snooze" : id) + "|snooze";
        schedule(ctx, am, sid, trigger, head, course, body, 0, vibrate, false, 0L, date, session, courseId);
    }

    private static int code(String id) {
        return NativeLogic.alarmRequestCode(id);
    }

    private static void schedule(Context ctx, AlarmManager am, String id, long trigger,
                                 String head, String course, String body, int lead,
                                 boolean vibrate, boolean persistent, long end,
                                 String date, String session, String courseId) {
        Intent i = new Intent(ctx, ReminderReceiver.class);
        if (id != null && id.endsWith("|mute_on")) i.setAction(ReminderReceiver.ACTION_MUTE_START);
        else if (id != null && id.endsWith("|mute_off")) i.setAction(ReminderReceiver.ACTION_MUTE_END);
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
        /* 精确到点：有「闹钟和提醒」权限时，上课/稍后提醒优先走系统级 setAlarmClock
           （可穿透 Doze 深度休眠与国产 ROM 后台限制），失败再退回 setExactAndAllowWhileIdle，
           无权限时降级为 setAndAllowWhileIdle 保证至少能响。 */
        boolean useAlarmClock = id != null && !id.endsWith("|end") && !id.startsWith("digest|")
                && !id.endsWith("|island") && !id.endsWith("|mute_on") && !id.endsWith("|mute_off");
        if (exactAllowed(ctx)) {
            if (useAlarmClock && Build.VERSION.SDK_INT >= 21) {
                try {
                    Intent show = new Intent(ctx, MainActivity.class);
                    show.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    show.putExtra("sakura_open", "today");
                    PendingIntent showPi = PendingIntent.getActivity(ctx, code(id) ^ 0x2B2B, show,
                            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                    am.setAlarmClock(new AlarmManager.AlarmClockInfo(trigger, showPi), pi);
                    return;
                } catch (SecurityException ignored) {
                    /* 权限刚被撤销：走下方兜底 */
                } catch (Throwable ignored) {
                    /* 部分机型异常时回退 setExactAndAllowWhileIdle */
                }
            }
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
        if (id != null && id.endsWith("|mute_on")) i.setAction(ReminderReceiver.ACTION_MUTE_START);
        else if (id != null && id.endsWith("|mute_off")) i.setAction(ReminderReceiver.ACTION_MUTE_END);
        PendingIntent pi = PendingIntent.getBroadcast(ctx, code(id), i,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (pi != null) {
            am.cancel(pi);
            pi.cancel();
        }
    }
}
