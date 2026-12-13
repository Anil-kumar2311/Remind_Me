package app.remindme.widget

import android.content.Context
import android.util.Base64
import java.nio.ByteBuffer
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties

object WidgetCredentials {
    private const val PREFERENCES = "remind_me_widget"
    private const val TOKEN = "encrypted_token"
    private const val BASE_URL = "base_url"
    private const val KEY_ALIAS = "remind_me_widget_token_key"

    fun save(context: Context, baseUrl: String, token: String) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val encrypted = cipher.doFinal(token.toByteArray(StandardCharsets.UTF_8))
        val stored = ByteBuffer.allocate(4 + cipher.iv.size + encrypted.size)
            .putInt(cipher.iv.size)
            .put(cipher.iv)
            .put(encrypted)
            .array()
        val saved = preferences(context).edit()
            .putString(BASE_URL, baseUrl)
            .putString(TOKEN, Base64.encodeToString(stored, Base64.NO_WRAP))
            .commit()
        check(saved) { "Could not securely save the widget sign-in." }
    }

    fun getToken(context: Context): String? {
        val encoded = preferences(context).getString(TOKEN, null) ?: return null
        val input = ByteBuffer.wrap(Base64.decode(encoded, Base64.NO_WRAP))
        val ivLength = input.int
        require(ivLength in 12..16 && ivLength <= input.remaining()) {
            "The saved widget sign-in is invalid."
        }
        val iv = ByteArray(ivLength)
        input.get(iv)
        val encrypted = ByteArray(input.remaining())
        input.get(encrypted)

        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
        return String(cipher.doFinal(encrypted), StandardCharsets.UTF_8)
    }

    fun getBaseUrl(context: Context): String? =
        preferences(context).getString(BASE_URL, null)

    fun hasToken(context: Context): Boolean =
        preferences(context).contains(TOKEN)

    fun clearToken(context: Context) {
        preferences(context).edit().remove(TOKEN).apply()
    }

    private fun preferences(context: Context) =
        context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        if (keyStore.containsAlias(KEY_ALIAS)) {
            return keyStore.getKey(KEY_ALIAS, null) as? SecretKey
                ?: throw IllegalStateException("Could not load the widget encryption key.")
        }

        val generator = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES,
            "AndroidKeyStore"
        )
        generator.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build()
        )
        return generator.generateKey()
    }
}
