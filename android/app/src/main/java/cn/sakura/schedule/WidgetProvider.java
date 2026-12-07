package cn.sakura.schedule;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

/**
 * 桌面小组件：展示今天的课 / 下一节 / 节假日。
 * 数据由页面 JS 通过 SakuraBridge.setWidgetData 写入 SharedPreferences("sakura_widget")，
 * 颜色跟随 App 四种主题（暮砂 / 樱花 / 素雅 / 深色）。
 */
public class WidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) update(context, manager, id);
    }

    /** JS 更新数据后调用，刷新所有已放置的小组件实例 */
    public static void updateAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, WidgetProvider.class));
            for (int id : ids) update(context, mgr, id);
        } catch (Throwable ignored) {
        }
    }

    private static void update(Context context, AppWidgetManager mgr, int id) {
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_today);

        SharedPreferences sp = context.getSharedPreferences("sakura_widget", Context.MODE_PRIVATE);
        JSONObject o = parse(sp.getString("data", ""));
        int[] c = themeColors(o.optString("theme", "sakura"));

        rv.setInt(R.id.widget_root, "setBackgroundColor", c[0]);
        rv.setTextColor(R.id.w_title, c[1]);
        rv.setTextColor(R.id.w_date, c[2]);
        rv.setTextColor(R.id.w_summary, c[1]);
        rv.setTextColor(R.id.w_course, c[1]);
        rv.setTextColor(R.id.w_sub, c[2]);
        rv.setTextColor(R.id.w_meta, c[2]);

        rv.setTextViewText(R.id.w_title, o.optString("title", "樱花课程表"));
        rv.setTextViewText(R.id.w_date, o.optString("date", ""));
        rv.setTextViewText(R.id.w_summary, o.optString("summary", "今天没有课"));
        rv.setTextViewText(R.id.w_meta, o.optString("meta", ""));

        String course = o.optString("course", "");
        String sub = o.optString("sub", "");
        boolean hasCourse = course.length() > 0;
        rv.setTextViewText(R.id.w_course, course);
        rv.setTextViewText(R.id.w_sub, sub);
        rv.setViewVisibility(R.id.w_course, hasCourse ? View.VISIBLE : View.GONE);
        rv.setViewVisibility(R.id.w_sub, hasCourse ? View.VISIBLE : View.GONE);

        Intent intent = new Intent(context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(context, 0, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        rv.setOnClickPendingIntent(R.id.widget_root, pi);

        mgr.updateAppWidget(id, rv);
    }

    private static JSONObject parse(String raw) {
        try {
            return new JSONObject(raw == null || raw.length() == 0 ? "{}" : raw);
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    /** 主题 → { 背景, 主文字, 强调色 } */
    private static int[] themeColors(String theme) {
        switch (theme == null ? "" : theme) {
            case "dusk":   return new int[]{0xFFF7F0E6, 0xFF2B211A, 0xFFA45E3F};
            case "sakura": return new int[]{0xFFFBE9F2, 0xFF3A2530, 0xFFE15A95};
            case "light":  return new int[]{0xFFFFFFFF, 0xFF1C1C1E, 0xFF6C7A8D};
            case "night":  return new int[]{0xFF0E1418, 0xFFE4ECF1, 0xFF4FA8DC};
            default:       return new int[]{0xFFFBE9F2, 0xFF3A2530, 0xFFE15A95};
        }
    }
}
