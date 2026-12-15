package cn.sakura.schedule;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.Locale;

/**
 * 原生侧最简语言判断。
 * 页面（JS）在启动和切换语言时会通过 AndroidSakura.setLang() 把 ui_lang 写进来，
 * 这样原生 Toast / 通知按钮就能跟界面语言一致，而不是固定中文。
 */
final class Lang {
    private Lang() {}

    static String get(Context ctx) {
        String l = "";
        try {
            SharedPreferences sp = ctx.getSharedPreferences("sakura", Context.MODE_PRIVATE);
            l = sp.getString("ui_lang", "");
        } catch (Exception e) { /* 读取失败按系统语言 */ }
        if (l == null || l.length() == 0) l = Locale.getDefault().getLanguage();
        return l == null ? "zh" : l;
    }

    static boolean isEn(Context ctx) {
        return get(ctx).toLowerCase(Locale.ROOT).startsWith("en");
    }

    static String tr(Context ctx, String zh, String en) {
        return isEn(ctx) ? en : zh;
    }
}
