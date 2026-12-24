package cn.sakura.schedule;

/**
 * 安卓原生纯逻辑单元测试：不依赖 Android 框架与 JUnit，JDK 直接编译运行
 * （由 tools/android-test.mjs 调用，并接入 CI 的 Android job）。
 */
public final class NativeLogicTest {

    private static int pass = 0;
    private static int fail = 0;

    private static void check(String name, boolean cond, String detail) {
        if (cond) {
            pass++;
            System.out.println("  [PASS] " + name);
        } else {
            fail++;
            System.out.println("  [FAIL] " + name + (detail == null ? "" : "  => " + detail));
        }
    }

    public static void main(String[] args) {
        System.out.println("Android native logic tests");
        testParseContentRangeTotal();
        testIsZipMagic();
        testSanitizeFilename();
        testAlarmRequestCode();
        System.out.println("结果：" + pass + " 通过，" + fail + " 失败");
        if (fail > 0) System.exit(1);
    }

    private static void testParseContentRangeTotal() {
        check("Content-Range 解析总长度", NativeLogic.parseContentRangeTotal("bytes 100-199/1000") == 1000L, null);
        check("Content-Range 不限范围 bytes */500 → 500", NativeLogic.parseContentRangeTotal("bytes */500") == 500L, null);
        check("Content-Range 大文件 123456789", NativeLogic.parseContentRangeTotal("bytes 0-0/123456789") == 123456789L, null);
        check("Content-Range 未知总量 * → -1", NativeLogic.parseContentRangeTotal("bytes 0-10/*") == -1L, null);
        check("Content-Range null → -1", NativeLogic.parseContentRangeTotal(null) == -1L, null);
        check("Content-Range 空串/无斜杠 → -1", NativeLogic.parseContentRangeTotal("bytes 0-10") == -1L && NativeLogic.parseContentRangeTotal("") == -1L, null);
        check("Content-Range 非数字/溢出 → -1",
                NativeLogic.parseContentRangeTotal("bytes 0-1/abc") == -1L
                        && NativeLogic.parseContentRangeTotal("bytes 0-1/9999999999999999999999") == -1L, null);
    }

    private static void testIsZipMagic() {
        byte[] zip = new byte[] { 0x50, 0x4B, 0x03, 0x04, 0x14, 0x00 };
        check("ZIP 本地文件头 PK\\x03\\x04 识别为 ZIP", NativeLogic.isZipMagic(zip), null);
        check("ZIP 空归档 PK\\x05\\x06 不算本地文件头", !NativeLogic.isZipMagic(new byte[] { 0x50, 0x4B, 0x05, 0x06 }), null);
        check("普通文本不算 ZIP", !NativeLogic.isZipMagic("not zip".getBytes()), null);
        check("不足 4 字节/null 不算 ZIP",
                !NativeLogic.isZipMagic(new byte[] { 0x50, 0x4B, 0x03 }) && !NativeLogic.isZipMagic(null), null);
        check("高字节按无符号比较（0xB0 不应误判）", !NativeLogic.isZipMagic(new byte[] { (byte) 0xB0, 0x4B, 0x03, 0x04 }), null);
    }

    private static void testSanitizeFilename() {
        check("null → 默认名 导出", "导出".equals(NativeLogic.sanitizeFilename(null)), null);
        check("Unix 路径穿越 ../.. 只留文件名", "passwd".equals(NativeLogic.sanitizeFilename("../../etc/passwd")), NativeLogic.sanitizeFilename("../../etc/passwd"));
        check("Windows 路径只留文件名", "课表.json".equals(NativeLogic.sanitizeFilename("C:\\Users\\me\\课表.json")), NativeLogic.sanitizeFilename("C:\\Users\\me\\课表.json"));
        check("非法字符 < > : * ? \" | 被剔除", "abcdefgh.txt".equals(NativeLogic.sanitizeFilename("a<b>c:d*e?f\"g|h.txt")), NativeLogic.sanitizeFilename("a<b>c:d*e?f\"g|h.txt"));
        check("控制字符被剔除", "abc.txt".equals(NativeLogic.sanitizeFilename("a\u0001b\u001fc.txt")), NativeLogic.sanitizeFilename("a\u0001b\u001fc.txt"));
        check("只剩 .. 或空白 → 默认名", "导出".equals(NativeLogic.sanitizeFilename("..")) && "导出".equals(NativeLogic.sanitizeFilename("   ")), null);
        String longName = NativeLogic.sanitizeFilename("abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz0123456789.docx");
        check("超长文件名截断到 100 字符", longName.length() == 100, "len=" + longName.length());
    }

    private static void testAlarmRequestCode() {
        String id = "ses-123|2026-12-24";
        check("null id → requestCode 0", NativeLogic.alarmRequestCode(null) == 0, null);
        check("同一 id 的 requestCode 稳定可复现", NativeLogic.alarmRequestCode(id) == NativeLogic.alarmRequestCode(id), null);
        check("requestCode 等于 Math.abs(id.hashCode())", NativeLogic.alarmRequestCode(id) == Math.abs(id.hashCode()), null);
        check("不同 id 的 requestCode 不同", NativeLogic.alarmRequestCode("a|1") != NativeLogic.alarmRequestCode("b|2"), null);
    }
}