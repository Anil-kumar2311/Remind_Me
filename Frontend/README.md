# Remind Me

Remind Me is a responsive React app that can be opened in Chrome or installed on Android as a Progressive Web App. Sign in to the same account on each device to sync reminders and to-dos through the MongoDB-backed API.

## Features

- One-time, hourly, daily, weekly, monthly, and yearly reminders.
- A separate to-do list, with optional due dates and notifications.
- App push notifications and email reminders.
- PWA installation and background push notifications.

## Run locally

1. Install dependencies from the project root with `npm install`.
2. Install frontend dependencies with `npm install --prefix Frontend`.
3. Copy `.env.example` to `.env` and set `MONGO_DB_URI` and a long, random `JWT_SECRET`.
4. Start the API with `npm run server` from the project root.
5. Start the web app with `npm run dev --prefix Frontend`.
6. Open `http://localhost:8000` in Chrome and create an account.

The browser dev server proxies `/api` requests to the backend on port 5000. MongoDB must be running and reachable for accounts and cross-device sync.

## Android to-do widget

The optional native Android companion lives in `AndroidWidget`. Open that folder in Android Studio with JDK 17 and Android SDK 35, build and install the app, enter the HTTPS base URL for your Remind Me server, and sign in with your Remind Me account. Then add **Remind Me Widget** from Android's home-screen widget picker. The widget shows up to five open to-dos and refreshes in the background about every 30 minutes; Android may defer background updates to save battery. Use its refresh button to request an update sooner. The companion uses a separate read-only widget token and stores it encrypted with the Android Keystore.

## Windows to-do widgets

- **Widgets Board:** Install Remind Me as a PWA from Microsoft Edge on Windows 11, sign in, then open the Widgets Board with **Win+W** and add **Remind Me to-dos**. It shows up to five open to-dos. Background refresh is requested hourly, but Windows and Edge may defer it.
- **Desktop overlay:** Install the .NET 10 SDK and run `dotnet run --project WindowsWidget/RemindMeDesktopWidget.csproj` from the repository root. Enter your HTTPS server URL and Remind Me credentials. The small always-on-top window refreshes every five minutes and can be dragged by its header. Its widget token is encrypted using Windows DPAPI.

The Windows Widgets Board integration uses PWA widget support in Microsoft Edge and requires Windows 11. Local widget development may also require Windows Developer Mode. The separate desktop overlay is a native WPF app; the web/PWA widget and Android widget continue to work independently.

## Reminder timing on deployment

The backend checks for due reminders every 30 seconds and sends web push from the server, so the app does not need to be open on the phone. The backend must stay running for those checks to happen. If your hosting provider puts the backend to sleep (including a sleeping Render web service), reminders cannot be sent while it is asleep; opening the app may wake it and cause overdue reminders to arrive late. Use an always-on backend instance or a separate always-on reminder worker for reliable delivery. Browser push delivery may also be delayed by the phone's battery and notification settings.

## Configure email reminders

Add SMTP settings to the root `.env` file: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`. For example, an SMTP provider may give you a host, port, username, and app-specific password. Keep these values private and never commit `.env`. Set `APP_URL` to the public URL of your deployed app so the email's **Open Remind Me** button takes users to the right place.

Email reminders are sent by the backend scheduler when a due date arrives. If SMTP is not configured, reminders remain saved, and email delivery is paused.

## Configure app notifications

Generate a VAPID key pair with `npx web-push generate-vapid-keys`, then put the public key in `VAPID_PUBLIC_KEY` and the private key in `VAPID_PRIVATE_KEY` in `.env`. Optionally set `VAPID_SUBJECT` to a `mailto:` contact address. Restart the backend, sign in, and choose **Enable alerts** in the app.

Browser push requires notification permission. Production deployments must use HTTPS and set `NODE_ENV=production` so sign-in cookies are secure. The server sends push notifications when a scheduled item is due, including when the PWA is closed, as long as the browser/device permits background notifications.

Push notifications include **Snooze 10 min** and **OK** actions where supported by the browser and operating system. Snoozing moves the reminder ten minutes later; choosing **OK** dismisses the notification. Desktop placement and whether action buttons are displayed are controlled by the operating system/browser. After updating the service worker, reload the app once so the new notification actions are installed.

Once **Notifications on** appears in the app, use **Test alert** to send a push notification to your subscribed devices immediately. If Windows does not show a popup, check **Settings → System → Notifications** for Google Chrome and make sure Do not disturb / Focus is off. Scheduled notifications are sent only for reminders with **App notification** enabled.

## Build

Run `npm run build --prefix Frontend` to create the frontend production bundle. The root server serves that bundle from `Frontend/dist` when it exists.

Chrome and Android PWA icons are served from `Frontend/public`. After changing icons, rebuild and redeploy the app. Existing installed copies can keep a cached shortcut icon; uninstall and reinstall the PWA to force the new icon to appear.
