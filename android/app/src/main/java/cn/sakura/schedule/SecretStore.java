package cn.sakura.schedule;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** 敏感信息的安全存储（AI API Key / WebDAV 应用密码）：用 Android Keystore 的 AES/GCM 加密后存 SharedPreferences。
 *  密钥本身留在系统密钥库（不可导出），密文 + IV 落 SharedPreferences；不同 slot 用不同偏好文件与键。 */
public final class SecretStore {

    private static final String ANDROID_KEYSTORE = "AndroidKeyStore";
    private static final String ALIAS = "sakura_ai_key";
    private static final String PREFS = "sakura_secret";

    private SecretStore() {
    }

    private static String prefsOf(String slot) {
        return "ai".equals(slot) ? PREFS : PREFS + "_" + slot;
    }

    private static String ivKey(String slot) {
        return "ai".equals(slot) ? "iv" : slot + "_iv";
    }

    private static String ctKey(String slot) {
        return "ai".equals(slot) ? "ct" : slot + "_ct";
    }

    private static SecretKey getOrCreateKey() throws Exception {
        KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
        ks.load(null);
        SecretKey key = (SecretKey) ks.getKey(ALIAS, null);
        if (key != null) return key;
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE);
        kg.init(new KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build());
        return kg.generateKey();
    }

    public static String get(Context ctx) {
        return getSlot(ctx, "ai");
    }

    public static String getSlot(Context ctx, String slot) {
        try {
            if (slot == null || slot.isEmpty()) slot = "ai";
            SharedPreferences sp = ctx.getSharedPreferences(prefsOf(slot), Context.MODE_PRIVATE);
            String iv = sp.getString(ivKey(slot), null);
            String ct = sp.getString(ctKey(slot), null);
            if (iv == null || ct == null) return "";
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
            return new String(c.doFinal(Base64.decode(ct, Base64.NO_WRAP)), StandardCharsets.UTF_8);
        } catch (Throwable e) {
            return "";
        }
    }

    public static boolean set(Context ctx, String plaintext) {
        return setSlot(ctx, "ai", plaintext);
    }

    public static boolean setSlot(Context ctx, String slot, String plaintext) {
        try {
            if (slot == null || slot.isEmpty()) slot = "ai";
            SharedPreferences sp = ctx.getSharedPreferences(prefsOf(slot), Context.MODE_PRIVATE);
            if (plaintext == null || plaintext.length() == 0) {
                sp.edit().remove(ivKey(slot)).remove(ctKey(slot)).apply();
                return true;
            }
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            try {
                c.init(Cipher.ENCRYPT_MODE, getOrCreateKey());
            } catch (Throwable keyErr) {
                /* 密钥在系统升级或 OEM Keystore 异常后永久失效时重建别名再试一次 */
                KeyStore ks = KeyStore.getInstance(ANDROID_KEYSTORE);
                ks.load(null);
                if (ks.containsAlias(ALIAS)) ks.deleteEntry(ALIAS);
                c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.ENCRYPT_MODE, getOrCreateKey());
            }
            byte[] ct = c.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
            sp.edit()
                    .putString(ivKey(slot), Base64.encodeToString(c.getIV(), Base64.NO_WRAP))
                    .putString(ctKey(slot), Base64.encodeToString(ct, Base64.NO_WRAP))
                    .apply();
            return true;
        } catch (Throwable e) {
            return false;
        }
    }

    public static void delete(Context ctx) {
        deleteSlot(ctx, "ai");
    }

    public static void deleteSlot(Context ctx, String slot) {
        try {
            if (slot == null || slot.isEmpty()) slot = "ai";
            ctx.getSharedPreferences(prefsOf(slot), Context.MODE_PRIVATE)
                    .edit().remove(ivKey(slot)).remove(ctKey(slot)).apply();
        } catch (Throwable ignored) {
        }
    }
}
