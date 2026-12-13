package app.remindme.widget

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private val executor = Executors.newSingleThreadExecutor()
    private lateinit var baseUrlInput: EditText
    private lateinit var usernameInput: EditText
    private lateinit var passwordInput: EditText
    private lateinit var statusText: TextView
    private lateinit var signInButton: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildScreen()
        statusText.text = if (WidgetCredentials.hasToken(this)) {
            "Widget connected. Your open to-dos refresh automatically."
        } else {
            "Sign in once to show your open to-dos on your home screen."
        }
    }

    override fun onDestroy() {
        executor.shutdown()
        super.onDestroy()
    }

    private fun buildScreen() {
        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(28), dp(24), dp(24))
        }
        val scroll = ScrollView(this).apply { addView(content) }
        setContentView(scroll)

        content.addView(text("Remind Me", 28, Color.rgb(36, 68, 55), true))
        content.addView(text("Connect your account to add the to-do widget.", 15, Color.DKGRAY))

        baseUrlInput = input("Server URL (for example https://your-app.onrender.com)")
        baseUrlInput.setText(WidgetCredentials.getBaseUrl(this).orEmpty())
        content.addView(label("Remind Me server URL"))
        content.addView(baseUrlInput)

        usernameInput = input("Username or email")
        usernameInput.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        content.addView(label("Account"))
        content.addView(usernameInput)

        passwordInput = input("Password")
        passwordInput.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        content.addView(label("Password"))
        content.addView(passwordInput)

        signInButton = Button(this).apply {
            text = "Sign in and connect widget"
            setOnClickListener { signIn() }
        }
        content.addView(signInButton, marginTopParams())

        statusText = text("", 14, Color.rgb(62, 92, 75))
        content.addView(statusText, marginTopParams())

        content.addView(Button(this).apply {
            text = "Refresh widget now"
            setOnClickListener {
                TodoWidgetWorker.enqueueImmediate(this@MainActivity)
                statusText.text = "Refreshing your widget…"
            }
        }, marginTopParams())

        content.addView(Button(this).apply {
            text = "Open Remind Me"
            setOnClickListener { openWebApp() }
        })

        content.addView(Button(this).apply {
            text = "Sign out of widget"
            setOnClickListener { signOut() }
        })

        content.addView(
            text(
                "Add the widget from your phone’s home-screen widget picker. Android refreshes widgets in the background, so updates may not be immediate.",
                12,
                Color.GRAY
            ),
            marginTopParams()
        )
    }

    private fun signIn() {
        val username = usernameInput.text.toString().trim()
        val password = passwordInput.text.toString()
        val baseUrl = try {
            WidgetApi.normalizeBaseUrl(baseUrlInput.text.toString())
        } catch (error: IllegalArgumentException) {
            statusText.text = error.message
            return
        }
        if (username.isBlank() || password.isBlank()) {
            statusText.text = "Enter your username or email and password."
            return
        }

        signInButton.isEnabled = false
        statusText.text = "Connecting securely…"
        executor.execute {
            try {
                val token = WidgetApi.login(baseUrl, username, password)
                WidgetCredentials.save(this, baseUrl, token)
                runOnUiThread {
                    if (isFinishing) return@runOnUiThread
                    passwordInput.text.clear()
                    statusText.text = "Widget connected. Your open to-dos will appear shortly."
                    signInButton.isEnabled = true
                    TodoWidgetWorker.enqueuePeriodic(this)
                    TodoWidgetWorker.enqueueImmediate(this)
                }
            } catch (error: Exception) {
                runOnUiThread {
                    if (isFinishing) return@runOnUiThread
                    statusText.text = error.message ?: "Could not connect the widget."
                    signInButton.isEnabled = true
                }
            }
        }
    }

    private fun signOut() {
        WidgetCredentials.clearToken(this)
        WidgetUpdater.renderAll(this, null, "Tap to connect your account.")
        statusText.text = "Widget signed out."
    }

    private fun openWebApp() {
        val baseUrl = try {
            WidgetApi.normalizeBaseUrl(
                WidgetCredentials.getBaseUrl(this) ?: baseUrlInput.text.toString()
            )
        } catch (error: IllegalArgumentException) {
            statusText.text = error.message
            return
        }
        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(baseUrl)))
    }

    private fun input(hintText: String) = EditText(this).apply {
        hint = hintText
        setSingleLine(true)
        setTextColor(Color.rgb(41, 58, 48))
        setHintTextColor(Color.GRAY)
        textSize = 16f
    }

    private fun label(value: String) =
        text(value, 13, Color.rgb(80, 103, 88), true).apply {
            setPadding(0, dp(18), 0, dp(4))
        }

    private fun text(
        value: String,
        size: Int,
        color: Int,
        bold: Boolean = false
    ) = TextView(this).apply {
        text = value
        textSize = size.toFloat()
        setTextColor(color)
        if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
    }

    private fun marginTopParams(): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply {
            topMargin = dp(12)
        }

    private fun dp(value: Int): Int =
        (value * resources.displayMetrics.density).toInt()
}
