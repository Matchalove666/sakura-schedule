package cn.sakura.schedule;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.drawable.Icon;
import android.os.Build;

/** 到点弹通知（高优先级渠道，会以横幅出现在锁屏/其他应用之上） */
public class ReminderReceiver extends BroadcastReceiver {

    /** 通知上的「关闭提醒」按钮：取消这条通知 */
    public static final String ACTION_CLOSE = "cn.sakura.schedule.CLOSE_REMINDER";
    /** 通知上的「5 分钟后再提醒」按钮：取消当前通知并临时排一条 5 分钟后的提醒 */
    public static final String ACTION_SNOOZE = "cn.sakura.schedule.SNOOZE_REMINDER";
    /** 上课自动静音 / 下课自动恢复（需系统勿扰权限） */
    public static final String ACTION_MUTE_START = "cn.sakura.schedule.MUTE_START";
    public static final String ACTION_MUTE_END = "cn.sakura.schedule.MUTE_END";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (intent == null) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (ACTION_MUTE_START.equals(intent.getAction())) {
            try {
                if (nm != null && nm.isNotificationPolicyAccessGranted()) {
                    android.content.SharedPreferences sp = ctx.getSharedPreferences("sakura", Context.MODE_PRIVATE);
                    if (!sp.contains("prev_dnd_filter")) {
                        sp.edit().putInt("prev_dnd_filter", nm.getCurrentInterruptionFilter()).apply();
                    }
                    nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALARMS);
                }
            } catch (Throwable ignored) { }
            return;
        }
        if (ACTION_MUTE_END.equals(intent.getAction())) {
            try {
                if (nm != null && nm.isNotificationPolicyAccessGranted()) {
                    android.content.SharedPreferences sp = ctx.getSharedPreferences("sakura", Context.MODE_PRIVATE);
                    int prev = sp.getInt("prev_dnd_filter", NotificationManager.INTERRUPTION_FILTER_ALL);
                    sp.edit().remove("prev_dnd_filter").apply();
                    nm.setInterruptionFilter(prev);
                }
            } catch (Throwable ignored) { }
            return;
        }
        if (ACTION_CLOSE.equals(intent.getAction())) {
            try {
                int closeId = intent.getIntExtra("notifId", 0);
                if (nm != null && closeId != 0) nm.cancel(closeId);
            } catch (Throwable ignored) { }
            return;
        }
        if (ACTION_SNOOZE.equals(intent.getAction())) {
            try {
                int closeId = intent.getIntExtra("notifId", 0);
                if (nm != null && closeId != 0) nm.cancel(closeId);
            } catch (Throwable ignored) { }
            long trigger = System.currentTimeMillis() + 5 * 60000L;
            String origId = safe(intent.getStringExtra("id"));
            String origHead = safe(intent.getStringExtra("head"));
            String snoozeHead = origId.startsWith("exam|")
                    ? Lang.tr(ctx, "稍后提醒 · 考试提醒", "Snoozed · Exam reminder")
                    : origId.startsWith("memo|")
                    ? Lang.tr(ctx, "稍后提醒 · 任务提醒", "Snoozed · Task reminder")
                    : (!origHead.isEmpty() ? Lang.tr(ctx, "稍后提醒 · ", "Snoozed · ") + origHead
                    : Lang.tr(ctx, "稍后提醒 · 上课了", "Snoozed · Class time"));
            AlarmScheduler.scheduleSnooze(
                    ctx,
                    origId,
                    trigger,
                    snoozeHead,
                    safe(intent.getStringExtra("course")),
                    safe(intent.getStringExtra("body")),
                    intent.getBooleanExtra("vibrate", true),
                    safe(intent.getStringExtra("date")),
                    safe(intent.getStringExtra("session")),
                    safe(intent.getStringExtra("courseId"))
            );
            try {
                android.widget.Toast.makeText(ctx,
                        Lang.tr(ctx, "已设为 5 分钟后再提醒", "Snoozed for 5 minutes"),
                        android.widget.Toast.LENGTH_SHORT).show();
            } catch (Throwable ignored) { }
            return;
        }
        if (Build.VERSION.SDK_INT >= 33 &&
                ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        Notifications.ensureChannel(ctx);

        String course = intent.getStringExtra("course");
        String body = intent.getStringExtra("body");
        int lead = intent.getIntExtra("lead", 0);
        String head = intent.getStringExtra("head");
        if (head == null || head.length() == 0) {
            head = lead > 0
                    ? (Lang.isEn(ctx) ? "In " + lead + " min" : "还有 " + lead + " 分钟上课")
                    : Lang.tr(ctx, "上课了", "Class time");
        }
        boolean vibrate = intent.getBooleanExtra("vibrate", true);
        boolean persistent = intent.getBooleanExtra("persistent", false);
        long end = intent.getLongExtra("end", 0);
        String line = (course == null ? Lang.tr(ctx, "上课", "Class") : course) +
                (body == null || body.length() == 0 ? "" : " · " + body);

        String alarmId = intent.getStringExtra("id");
        String date = safe(intent.getStringExtra("date"));
        String session = safe(intent.getStringExtra("session"));
        String courseId = safe(intent.getStringExtra("courseId"));
        /* 同一节课（相同 date + session）复用稳定 notifId：提前提醒 / 上课常驻 / 下课提醒自动平滑更新，不在通知栏堆叠 */
        String groupKey = (!date.isEmpty() && !session.isEmpty())
                ? (date + "|" + session)
                : (alarmId != null && !alarmId.isEmpty() ? alarmId : String.valueOf(System.currentTimeMillis()));
        int notifId = (groupKey.hashCode() & 0x7fffffff);
        if (notifId == 0) notifId = 1;

        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        /* 点通知直达「今日」页，并告诉页面是哪天、哪节课（「详情」按钮共用同一个 PendingIntent） */
        open.putExtra("sakura_open", "today");
        open.putExtra("sakura_date", date);
        open.putExtra("sakura_session", session);
        open.putExtra("sakura_course", courseId);
        open.putExtra("sakura_alarm", safe(alarmId));
        /* 每条通知用各自的 requestCode：否则 FLAG_UPDATE_CURRENT 会把旧通知的 extras 覆盖成最新一条 */
        int reqCode = alarmId == null || alarmId.length() == 0 ? notifId : alarmId.hashCode();
        PendingIntent pi = PendingIntent.getActivity(ctx, reqCode, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        /* 「关闭提醒」按钮：通知上直接关掉 */
        Intent close = new Intent(ctx, ReminderReceiver.class);
        close.setAction(ACTION_CLOSE);
        close.putExtra("notifId", notifId);
        PendingIntent closePi = PendingIntent.getBroadcast(ctx, reqCode ^ 0x5A5A, close,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        /* 「5 分钟后再提醒」按钮：非下课、非早报提醒时提供 */
        boolean canSnooze = alarmId == null || (!alarmId.endsWith("|end") && !alarmId.startsWith("digest|"));
        Intent snooze = new Intent(ctx, ReminderReceiver.class);
        snooze.setAction(ACTION_SNOOZE);
        snooze.putExtra("notifId", notifId);
        snooze.putExtra("id", safe(alarmId));
        snooze.putExtra("head", safe(head));
        snooze.putExtra("course", safe(course));
        snooze.putExtra("body", safe(body));
        snooze.putExtra("vibrate", vibrate);
        snooze.putExtra("date", date);
        snooze.putExtra("session", session);
        snooze.putExtra("courseId", courseId);
        PendingIntent snoozePi = PendingIntent.getBroadcast(ctx, reqCode ^ 0x6D6D, snooze,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            b = new Notification.Builder(ctx, vibrate ? Notifications.CHANNEL : Notifications.CHANNEL_NO_VIB);
        } else {
            b = new Notification.Builder(ctx);
        }

        b.setSmallIcon(R.drawable.ic_stat_sakura)
                .setContentTitle(head)
                .setContentText(line)
                .setStyle(new Notification.BigTextStyle().bigText(
                        (course == null ? Lang.tr(ctx, "上课", "Class") : course) + "\n" + (body == null ? "" : body)))
                .setWhen(System.currentTimeMillis())
                .setShowWhen(true)
                .setAutoCancel(!persistent)
                .setOngoing(persistent)
                .setCategory(Notification.CATEGORY_ALARM)
                .setPriority(Notification.PRIORITY_MAX)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(pi);

        /* 常驻提醒：到下课时间自动消失 */
        if (persistent && end > System.currentTimeMillis() && Build.VERSION.SDK_INT >= 26) {
            b.setTimeoutAfter(end - System.currentTimeMillis());
        }

        /* 注意：不再携带 vivo 原子通知（notification.superx.*）extras。
         * 该能力需要应用上架 vivo 商店并通过原子通知白名单准入，本应用未接入；
         * 之前硬塞 superx 字段（缺 infos / scene 未注册）在部分 OriginOS 版本上会被系统当成
         * 原子通知处理而不回落成普通通知，导致「测试通知能弹、上课提醒却看不到」。
         * 这里保持与「发送测试通知」完全一致的标准通知路径，最稳妥。 */

        /* 操作按钮：「关闭提醒」+「5 分钟后再提醒」（上课提醒）+「详情 / 打开课表」 */
        if (Build.VERSION.SDK_INT >= 23) {
            b.addAction(new Notification.Action.Builder(
                    Icon.createWithResource(ctx, R.drawable.ic_stat_sakura), Lang.tr(ctx, "关闭提醒", "Dismiss"), closePi).build());
            if (canSnooze) {
                b.addAction(new Notification.Action.Builder(
                        Icon.createWithResource(ctx, R.drawable.ic_stat_sakura), Lang.tr(ctx, "5 分钟后再提醒", "Snooze 5m"), snoozePi).build());
            }
            b.addAction(new Notification.Action.Builder(
                    Icon.createWithResource(ctx, R.drawable.ic_stat_sakura), Lang.tr(ctx, "详情", "Details"), pi).build());
        } else {
            b.addAction(R.drawable.ic_stat_sakura, "关闭", closePi);
            if (canSnooze) b.addAction(R.drawable.ic_stat_sakura, "稍后5分", snoozePi);
            b.addAction(R.drawable.ic_stat_sakura, "详情", pi);
        }

        if (Build.VERSION.SDK_INT < 26) {
            b.setDefaults(vibrate ? Notification.DEFAULT_ALL : Notification.DEFAULT_SOUND);
            if (!vibrate) b.setVibrate(new long[]{0});
        } else if (!vibrate) {
            b.setVibrate(new long[]{0});
        }

        if (nm != null) nm.notify(notifId, b.build());
    }

    private static String safe(String s) {
        return s == null ? "" : s;
    }
}
