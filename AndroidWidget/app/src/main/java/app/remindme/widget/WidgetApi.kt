package app.remindme.widget

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.nio.charset.StandardCharsets
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

data class WidgetTodo(val title: String, val dueAt: String?)

class WidgetAuthException(message: String) : IOException(message)

object WidgetApi {
    fun normalizeBaseUrl(value: String): String {
        val uri = try {
            URI(value.trim().trimEnd('/'))
        } catch (_: Exception) {
            throw IllegalArgumentException("Enter a valid Remind Me server URL.")
        }
        val scheme = uri.scheme?.lowercase(Locale.ROOT)
        val host = uri.host?.lowercase(Locale.ROOT)
        if (host == null) {
            throw IllegalArgumentException("Enter a valid Remind Me server URL.")
        }
        require(
            scheme != null &&
                scheme in setOf("https", "http") &&
                uri.userInfo == null &&
                uri.query == null &&
                uri.fragment == null &&
                uri.path in setOf("", "/")
        ) { "Enter the Remind Me server URL, without a path." }
        require(
            scheme == "https" || host in setOf("localhost", "10.0.2.2")
        ) { "Use HTTPS for the server URL." }
        return uri.toString().trimEnd('/')
    }

    fun login(baseUrl: String, username: String, password: String): String {
        val connection = openConnection("$baseUrl/api/auth/widget-login", "POST")
        connection.doOutput = true
        connection.setRequestProperty("Content-Type", "application/json")
        try {
            val body = JSONObject()
                .put("username", username)
                .put("password", password)
                .toString()
            connection.outputStream.use {
                it.write(body.toByteArray(StandardCharsets.UTF_8))
            }
            val response = readResponse(connection)
            return JSONObject(response).optString("token").takeIf { it.isNotBlank() }
                ?: throw IOException("The server did not return a widget sign-in token.")
        } finally {
            connection.disconnect()
        }
    }

    fun fetchTodos(baseUrl: String, token: String): List<WidgetTodo> {
        val connection = openConnection("$baseUrl/api/widget/todos", "GET")
        connection.setRequestProperty("Authorization", "Bearer $token")
        try {
            val response = readResponse(connection, tokenRequest = true)
            val items = JSONArray(response)
            return (0 until items.length()).map { index ->
                val item = items.getJSONObject(index)
                WidgetTodo(
                    title = item.optString("title", "Untitled to-do"),
                    dueAt = item.optString("dueAt").takeIf { it.isNotBlank() }
                )
            }
        } finally {
            connection.disconnect()
        }
    }

    fun formatDueAt(value: String): String? {
        return try {
            val date = Instant.parse(value).atZone(ZoneId.systemDefault())
            "Due ${date.format(DateTimeFormatter.ofPattern("MMM d, h:mm a", Locale.getDefault()))}"
        } catch (_: Exception) {
            null
        }
    }

    private fun openConnection(url: String, method: String): HttpURLConnection {
        return (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 60_000
            readTimeout = 60_000
            setRequestProperty("Accept", "application/json")
        }
    }

    private fun readResponse(
        connection: HttpURLConnection,
        tokenRequest: Boolean = false
    ): String {
        val status = connection.responseCode
        val stream = if (status in 200..299) connection.inputStream else connection.errorStream
        val body = stream?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() }.orEmpty()
        if (tokenRequest && status == HttpURLConnection.HTTP_UNAUTHORIZED) {
            throw WidgetAuthException("Your widget sign-in expired. Open the widget app to sign in again.")
        }
        if (status !in 200..299) {
            val message = try {
                JSONObject(body).optString("error").takeIf { it.isNotBlank() }
            } catch (_: Exception) {
                null
            }
            throw IOException(message ?: "The server could not load your to-dos (HTTP $status).")
        }
        return body
    }
}
