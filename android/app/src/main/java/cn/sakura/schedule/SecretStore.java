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

/** AI API Key 的安全存储：用 Android Keystore 的 AES/GCM 加密后存 SharedPreferences。
 *  密钥本身留在系统密钥库（不可导出），密文 + IV 落 SharedPreferences。 */
public final class SecretStore {

    private static final String ANDROID_KEYSTORE = "AndroidKeyStore";
    private static final String ALIAS = "sakura_ai_key";
    private static final String PREFS = "sakura_secret";
    private static final String PREF_IV = "iv";
    private static final String PREF_CT = "ct";

    private SecretStore() {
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
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String iv = sp.getString(PREF_IV, null);
            String ct = sp.getString(PREF_CT, null);
            if (iv == null || ct == null) return "";
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
            return new String(c.doFinal(Base64.decode(ct, Base64.NO_WRAP)), StandardCharsets.UTF_8);
        } catch (Throwable e) {
            return "";
        }
    }

    public static boolean set(Context ctx, String plaintext) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            if (plaintext == null || plaintext.length() == 0) {
                sp.edit().remove(PREF_IV).remove(PREF_CT).apply();
                return true;
            }
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, getOrCreateKey());
            byte[] ct = c.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
            sp.edit()
                    .putString(PREF_IV, Base64.encodeToString(c.getIV(), Base64.NO_WRAP))
                    .putString(PREF_CT, Base64.encodeToString(ct, Base64.NO_WRAP))
                    .apply();
            return true;
        } catch (Throwable e) {
            return false;
        }
    }

    public static void delete(Context ctx) {
        try {
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                    .edit().remove(PREF_IV).remove(PREF_CT).apply();
        } catch (Throwable ignored) {
        }
    }
}
