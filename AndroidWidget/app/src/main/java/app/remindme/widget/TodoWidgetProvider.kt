package app.remindme.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.concurrent.TimeUnit

class TodoWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        WidgetUpdater.render(context, appWidgetIds, null, "Tap to connect your account.")
        TodoWidgetWorker.enqueuePeriodic(context)
        TodoWidgetWorker.enqueueImmediate(context)
    }

    override fun onEnabled(context: Context) {
        TodoWidgetWorker.enqueuePeriodic(context)
    }

    override fun onDisabled(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork(TodoWidgetWorker.PERIODIC_WORK_NAME)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_REFRESH) {
            TodoWidgetWorker.enqueueImmediate(context)
        }
    }

    companion object {
        const val ACTION_REFRESH = "app.remindme.widget.REFRESH"
    }
}

object TodoWidgetWorker {
    const val PERIODIC_WORK_NAME = "remind-me-todo-widget-refresh"

    private fun networkConstraints() = Constraints.Builder()
        .setRequiredNetworkType(NetworkType.CONNECTED)
        .build()

    fun enqueuePeriodic(context: Context) {
        if (!hasWidgets(context)) return
        val request = PeriodicWorkRequestBuilder<TodoWidgetRefreshWorker>(30, TimeUnit.MINUTES)
            .setConstraints(networkConstraints())
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            PERIODIC_WORK_NAME,
            ExistingPeriodicWorkPolicy.UPDATE,
            request
        )
    }

    fun enqueueImmediate(context: Context) {
        if (!hasWidgets(context)) return
        val request = OneTimeWorkRequestBuilder<TodoWidgetRefreshWorker>()
            .setConstraints(networkConstraints())
            .build()
        WorkManager.getInstance(context).enqueue(request)
    }

    private fun hasWidgets(context: Context): Boolean {
        val component = ComponentName(context, TodoWidgetProvider::class.java)
        return AppWidgetManager.getInstance(context).getAppWidgetIds(component).isNotEmpty()
    }
}

object WidgetUpdater {
    fun renderAll(context: Context, todos: List<WidgetTodo>?, message: String) {
        val component = ComponentName(context, TodoWidgetProvider::class.java)
        val manager = AppWidgetManager.getInstance(context)
        render(context, manager.getAppWidgetIds(component), todos, message)
    }

    fun render(
        context: Context,
        widgetIds: IntArray,
        todos: List<WidgetTodo>?,
        message: String
    ) {
        if (widgetIds.isEmpty()) return
        val manager = AppWidgetManager.getInstance(context)
        for (widgetId in widgetIds) {
            val views = RemoteViews(context.packageName, R.layout.todo_widget)
            views.setTextViewText(R.id.widget_title, context.getString(R.string.widget_title))
            views.removeAllViews(R.id.todo_list)

            if (todos == null || todos.isEmpty()) {
                views.setTextViewText(
                    R.id.widget_count,
                    if (todos == null) "" else "0 open"
                )
                views.setViewVisibility(R.id.todo_list, android.view.View.GONE)
                views.setViewVisibility(R.id.widget_empty, android.view.View.VISIBLE)
                views.setTextViewText(
                    R.id.widget_empty,
                    if (todos == null) message else "You're all caught up."
                )
            } else {
                views.setTextViewText(R.id.widget_count, "${todos.size} shown")
                views.setViewVisibility(R.id.todo_list, android.view.View.VISIBLE)
                views.setViewVisibility(R.id.widget_empty, android.view.View.GONE)
                todos.forEach { todo ->
                    val row = RemoteViews(context.packageName, R.layout.todo_widget_row)
                    row.setTextViewText(R.id.todo_title, todo.title)
                    val dueText = todo.dueAt?.let(WidgetApi::formatDueAt)
                    if (dueText == null) {
                        row.setViewVisibility(R.id.todo_due, android.view.View.GONE)
                    } else {
                        row.setViewVisibility(R.id.todo_due, android.view.View.VISIBLE)
                        row.setTextViewText(R.id.todo_due, dueText)
                    }
                    views.addView(R.id.todo_list, row)
                }
            }

            views.setTextViewText(
                R.id.widget_updated,
                if (todos != null) "Updated ${currentTime()}" else ""
            )
            val openIntent = Intent(context, MainActivity::class.java)
            val openPendingIntent = PendingIntent.getActivity(
                context,
                widgetId,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_root, openPendingIntent)

            val refreshIntent = Intent(context, TodoWidgetProvider::class.java)
                .setAction(TodoWidgetProvider.ACTION_REFRESH)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
            val refreshPendingIntent = PendingIntent.getBroadcast(
                context,
                widgetId,
                refreshIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_refresh, refreshPendingIntent)
            manager.updateAppWidget(widgetId, views)
        }
    }

    private fun currentTime(): String =
        Instant.now().atZone(ZoneId.systemDefault())
            .format(DateTimeFormatter.ofPattern("h:mm a", Locale.getDefault()))
}
