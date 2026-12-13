package app.remindme.widget

import android.content.Context
import android.util.Log
import androidx.work.Worker
import androidx.work.WorkerParameters

class TodoWidgetRefreshWorker(
    context: Context,
    params: WorkerParameters
) : Worker(context, params) {
    override fun doWork(): Result {
        val baseUrl = WidgetCredentials.getBaseUrl(applicationContext)
        val token = WidgetCredentials.getToken(applicationContext)
        if (baseUrl.isNullOrBlank() || token.isNullOrBlank()) {
            WidgetUpdater.renderAll(
                applicationContext,
                null,
                "Tap to connect your account."
            )
            return Result.success()
        }

        return try {
            val todos = WidgetApi.fetchTodos(baseUrl, token)
            WidgetUpdater.renderAll(applicationContext, todos, "")
            Result.success()
        } catch (error: WidgetAuthException) {
            WidgetUpdater.renderAll(
                applicationContext,
                null,
                "Sign-in expired. Tap to sign in again."
            )
            Result.success()
        } catch (error: Exception) {
            Log.e("TodoWidgetRefresh", "Could not refresh the home-screen widget.", error)
            WidgetUpdater.renderAll(
                applicationContext,
                null,
                "Couldn't refresh. Check your connection and try again."
            )
            Result.retry()
        }
    }
}
