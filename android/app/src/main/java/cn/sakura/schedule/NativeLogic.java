package cn.sakura.schedule;

/**
 * 安卓壳里不依赖 Android 框架的纯逻辑（仅用 JDK），供原生单元测试直接编译运行。
 * 这里被 {@link SakuraBridge} 与 {@link AlarmScheduler} 调用，行为与原私有方法保持一致。
 */
final class NativeLogic {

    private NativeLogic() { }

    /** 解析 HTTP Content-Range 响应头里的总长度（如 "bytes 100-199/1000" → 1000）；解析不了返回 -1 */
    static long parseContentRangeTotal(String header) {
        if (header == null) return -1;
        int slash = header.lastIndexOf('/');
        if (slash < 0 || slash >= header.length() - 1) return -1;
        String t = header.substring(slash + 1).trim();
        if ("*".equals(t)) return -1;
        try {
            return Long.parseLong(t);
        } catch (Exception e) {
            return -1;
        }
    }

    /** 是否 ZIP 本地文件头魔数 PK\x03\x04 */
    static boolean isZipMagic(byte[] b) {
        return b != null && b.length >= 4
                && (b[0] & 0xFF) == 0x50
                && (b[1] & 0xFF) == 0x4B
                && (b[2] & 0xFF) == 0x03
                && (b[3] & 0xFF) == 0x04;
    }

    /** 文件名清洗：去掉路径分隔与非法字符，防路径穿越（filename 来自 JS，不可信） */
    static String sanitizeFilename(String name) {
        if (name == null) return "导出";
        String s = name.replace('\\', '/');
        int slash = s.lastIndexOf('/');
        if (slash >= 0) s = s.substring(slash + 1);
        StringBuilder sb = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '/' || c == ':' || c == '*' || c == '?' || c == '"' ||
                    c == '<' || c == '>' || c == '|' || c < 0x20) continue;
            sb.append(c);
        }
        String out = sb.toString().replace("..", "").trim();
        if (out.isEmpty()) return "导出";
        if (out.length() > 100) out = out.substring(0, 100);
        return out;
    }

    /** 闹钟 PendingIntent 的 requestCode：由提醒 id 稳定换算（防 Integer.MIN_VALUE 取绝对值溢出为负数） */
    static int alarmRequestCode(String id) {
        if (id == null) return 0;
        int h = id.hashCode();
        return h == Integer.MIN_VALUE ? 0 : Math.abs(h);
    }
}