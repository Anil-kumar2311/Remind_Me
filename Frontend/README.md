# Remind Me

Remind Me is a responsive React app that can be opened in Chrome or installed on Android as a Progressive Web App. Sign in to the same account on each device to sync reminders and to-dos through the MongoDB-backed API.

## Features

- One-time, monthly, and yearly reminders.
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
