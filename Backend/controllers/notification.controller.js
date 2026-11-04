import User from "../models/user.model.js";
import webpush from "web-push";

export function getDeliveryStatus(_req, res) {
    return res.json({
        emailConfigured: Boolean(
            process.env.SMTP_HOST &&
            process.env.SMTP_PORT &&
            process.env.SMTP_USER &&
            process.env.SMTP_PASSWORD &&
            process.env.SMTP_FROM
        )
    });
}

export function getPublicKey(_req, res) {
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    if (!publicKey) {
        return res.status(503).json({ error: "App notifications are not configured on the server yet." });
    }
    return res.json({ publicKey });
}

export async function saveSubscription(req, res) {
    const { endpoint, keys } = req.body ?? {};
    if (
        typeof endpoint !== "string" ||
        typeof keys?.p256dh !== "string" ||
        typeof keys?.auth !== "string"
    ) {
        return res.status(400).json({ error: "A valid notification subscription is required." });
    }

    try {
        await User.updateMany(
            { "pushSubscriptions.endpoint": endpoint },
            {
                $pull: { pushSubscriptions: { endpoint } }
            }
        );
        await User.updateOne(
            { _id: req.user._id },
            { $push: { pushSubscriptions: { endpoint, keys } } }
        );
        return res.status(201).json({ message: "App notifications are enabled." });
    } catch (error) {
        console.error("Error saving notification subscription:", error.message);
        return res.status(500).json({ error: "Could not enable app notifications." });
    }
}

export async function sendTestNotification(req, res) {
    if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
        return res.status(503).json({ error: "App notifications are not configured on the server yet." });
    }

    try {
        webpush.setVapidDetails(
            process.env.VAPID_SUBJECT || "mailto:notifications@remind-me.app",
            process.env.VAPID_PUBLIC_KEY,
            process.env.VAPID_PRIVATE_KEY
        );

        const user = await User.findById(req.user._id).select("pushSubscriptions");
        if (!user?.pushSubscriptions?.length) {
            return res.status(400).json({ error: "This device is not subscribed yet. Enable alerts in this installed app first." });
        }

        const payload = JSON.stringify({
            title: "Remind Me test",
            body: "App notifications are reaching this device.",
            url: "/",
            test: true
        });
        let delivered = 0;

        for (const subscription of user.pushSubscriptions) {
            try {
                await webpush.sendNotification(subscription.toObject(), payload);
                delivered += 1;
            } catch (error) {
                if (error.statusCode === 404 || error.statusCode === 410) {
                    await User.updateOne(
                        { _id: user._id },
                        { $pull: { pushSubscriptions: { endpoint: subscription.endpoint } } }
                    );
                } else {
                    console.error("Could not send test app notification:", error.message);
                }
            }
        }

        if (!delivered) {
            return res.status(502).json({ error: "The push service could not deliver the test. Re-enable alerts on this device and try again." });
        }
        return res.json({ message: "Test notification sent. Check your Windows notification center if it did not pop up." });
    } catch (error) {
        console.error("Error sending test notification:", error.message);
        return res.status(500).json({ error: "Could not send a test notification." });
    }
}
