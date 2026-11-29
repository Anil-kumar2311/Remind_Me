import nodemailer from "nodemailer";
import webpush from "web-push";
import Entry from "../models/entry.model.js";
import Habit from "../models/habit.model.js";
import HabitCompletion from "../models/habitCompletion.model.js";
import User from "../models/user.model.js";
import { addDays, dateKeyInTimezone, isScheduledOn } from "../utils/habit.utils.js";

let smtpReady = false;
let vapidReady = false;
let mailer = null;

function configureDelivery() {
    smtpReady = Boolean(
        process.env.SMTP_HOST &&
        process.env.SMTP_PORT &&
        process.env.SMTP_USER &&
        process.env.SMTP_PASSWORD &&
        process.env.SMTP_FROM
    );
    vapidReady = Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

    if (vapidReady) {
        webpush.setVapidDetails(
            process.env.VAPID_SUBJECT || "mailto:notifications@remind-me.app",
            process.env.VAPID_PUBLIC_KEY,
            process.env.VAPID_PRIVATE_KEY
        );
    }

    mailer = smtpReady
        ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT),
        secure: process.env.SMTP_SECURE === "true",
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASSWORD
        }
    })
    : null;
}

function nextOccurrence(date, recurrence, recurrenceDay, recurrenceMonth) {
    const year = date.getFullYear() + (recurrence === "yearly" ? 1 : 0);
    const month = recurrence === "yearly" ? recurrenceMonth : date.getMonth() + 1;
    const next = new Date(year, month, 1, date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    next.setDate(Math.min(recurrenceDay, lastDay));
    return next;
}

function escapeHtml(value) {
    return value.replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function buildReminderEmail(entry, due) {
    const title = escapeHtml(entry.title);
    const notes = entry.notes
        ? `<tr><td style="padding:0 28px 22px;"><div style="padding:16px 18px;border-left:3px solid #d38b63;border-radius:4px;background:#fbf7f1;color:#53645a;font-size:15px;line-height:1.7;">${escapeHtml(entry.notes).replace(/\n/g, "<br>")}</div></td></tr>`
        : "";
    const recurrence = entry.recurrence !== "none"
        ? `<tr><td style="padding:0 28px 22px;color:#6b8275;font-size:13px;">↻&nbsp; Repeats ${entry.recurrence}</td></tr>`
        : "";
    const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, "");
    const button = appUrl
        ? `<tr><td align="center" style="padding:4px 28px 30px;"><a href="${escapeHtml(appUrl)}" style="display:inline-block;padding:14px 26px;border-radius:8px;background:#3e806c;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;">Open Remind Me&nbsp; →</a></td></tr>`
        : "";
    const preheader = `A little nudge for ${entry.title}`;

    return {
        text: `${entry.kind === "todo" ? "Your to-do is due" : "Your reminder is here"}: ${entry.title}${entry.notes ? `\n\n${entry.notes}` : ""}\n\nDue: ${due}${entry.recurrence !== "none" ? `\nRepeats ${entry.recurrence}` : ""}${appUrl ? `\n\nOpen Remind Me: ${appUrl}` : ""}`,
        html: `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><title>${title}</title></head>
<body style="margin:0;padding:0;background-color:#f3f6f2;font-family:Arial,Helvetica,sans-serif;color:#293a30;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f6f2;">
<tr><td align="center" style="padding:34px 14px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e6ece6;border-radius:14px;overflow:hidden;">
<tr><td style="padding:24px 28px;background-color:#326a57;background-image:linear-gradient(120deg,#326a57,#43836b);">
<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
<td align="center" valign="middle" width="38" height="38" style="width:38px;height:38px;border-radius:11px;background-color:#e7f0e8;color:#326a57;font-size:20px;">&#128276;</td>
<td style="padding-left:11px;color:#ffffff;font-size:20px;font-weight:700;letter-spacing:-.5px;">Remind Me</td>
</tr></table>
</td></tr>
<tr><td style="padding:30px 28px 8px;">
<div style="display:inline-block;padding:6px 10px;border-radius:20px;background-color:#edf4ef;color:#3e806c;font-size:11px;font-weight:700;letter-spacing:.7px;text-transform:uppercase;">${entry.kind === "todo" ? "A little nudge" : "Your reminder"}</div>
<h1 style="margin:17px 0 8px;color:#293a30;font-size:27px;line-height:1.25;letter-spacing:-.6px;">${title}</h1>
<p style="margin:0;color:#718078;font-size:15px;line-height:1.65;">${entry.kind === "todo" ? "This to-do is ready for you whenever you are." : "You asked us to remind you. Take a moment for the thing that matters."}</p>
</td></tr>
<tr><td style="padding:22px 28px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e6ece6;border-radius:10px;background-color:#f8faf7;">
<tr><td style="padding:17px 18px 5px;color:#8b9990;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;">${entry.kind === "todo" ? "DUE DATE" : "WHEN"}</td></tr>
<tr><td style="padding:0 18px 17px;color:#34483b;font-size:16px;font-weight:700;line-height:1.5;">&#128197;&nbsp; ${escapeHtml(due)}</td></tr>
</table>
</td></tr>
${notes}
${recurrence}
${button}
<tr><td style="padding:20px 28px;border-top:1px solid #edf1ed;background-color:#fbfcfa;color:#87958c;font-size:11px;line-height:1.7;text-align:center;">
Sent with care by <strong style="color:#547363;">Remind Me</strong><br>You received this because email reminders are enabled for this item.
</td></tr>
</table>
<p style="margin:18px 0 0;color:#9aa69e;font-size:11px;line-height:1.6;text-align:center;">A calmer way to keep life moving.</p>
</td></tr></table>
</body></html>`
    };
}

async function sendEmail(entry, user) {
    if (!mailer || !user.email) return false;
    const due = entry.dueAt.toLocaleString();
    const message = buildReminderEmail(entry, due);
    await mailer.sendMail({
        from: process.env.SMTP_FROM,
        to: user.email,
        subject: `${entry.kind === "todo" ? "✅ To-do" : "🔔 Reminder"}: ${entry.title}`,
        text: message.text,
        html: message.html
    });
    return true;
}

async function sendPush(entry, user) {
    if (!vapidReady || !user.pushSubscriptions?.length) return false;
    const payload = JSON.stringify({
        entryId: entry.habit ? null : entry._id.toString(),
        habit: Boolean(entry.habit),
        tag: entry.habit ? `habit-${entry._id}-${entry.reminderDate}` : undefined,
        title: entry.title,
        body: entry.notes || (entry.habit ? "Your habit is ready whenever you are." : entry.kind === "todo" ? "Your to-do is due." : "Your reminder is due."),
        url: "/"
    });
    let delivered = false;
    for (const subscription of user.pushSubscriptions) {
        try {
            await webpush.sendNotification(subscription.toObject(), payload);
            delivered = true;
        } catch (error) {
            if (error.statusCode === 404 || error.statusCode === 410) {
                await User.updateOne(
                    { _id: user._id },
                    { $pull: { pushSubscriptions: { endpoint: subscription.endpoint } } }
                );
            } else {
                console.error("Could not send app notification:", error.message);
            }
        }
    }
    return delivered;
}

function currentTimeInTimezone(date, timezone) {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    }).formatToParts(date);
    const hour = Number(parts.find((part) => part.type === "hour")?.value);
    const minute = Number(parts.find((part) => part.type === "minute")?.value);
    return hour * 60 + minute;
}

async function processDueHabits() {
    const now = new Date();
    const habits = Habit.find({
        isActive: true,
        reminderEnabled: true,
        preferredTime: { $ne: "" }
    }).cursor();
    for await (const habit of habits) {
        try {
            const timezone = habit.timezone || "UTC";
            const date = dateKeyInTimezone(now, timezone);
            const tomorrow = addDays(date, 1);
            const currentMinutes = currentTimeInTimezone(now, timezone);
            const [hour, minute] = habit.preferredTime.split(":").map(Number);
            const reminderMinute = hour * 60 + minute - habit.remindBeforeMinutes;
            const activityDate = reminderMinute < 0 ? tomorrow : date;
            const targetMinute = reminderMinute < 0 ? reminderMinute + 1440 : reminderMinute;
            if (!isScheduledOn(habit, activityDate) || currentMinutes < targetMinute) continue;
            const completion = await HabitCompletion.findOne({
                userId: habit.userId,
                habitId: habit._id,
                date: activityDate
            }).select("status");
            if (completion?.status === "COMPLETED" || completion?.status === "MISSED") continue;

            const user = await User.findById(habit.userId);
            if (!user) continue;
            const canSendApp = habit.notifyApp && vapidReady && user.pushSubscriptions?.length;
            const canSendEmail = habit.notifyEmail && smtpReady && user.email;
            if (!canSendApp && !canSendEmail) continue;

            const claimed = await Habit.findOneAndUpdate(
                { _id: habit._id, isActive: true, reminderSentFor: { $ne: activityDate } },
                { $set: { reminderSentFor: activityDate } },
                { new: true }
            );
            if (!claimed) continue;

            const reminder = {
                _id: habit._id,
                habit: true,
                reminderDate: activityDate,
                title: `Time for ${habit.name}`,
                notes: `Scheduled for ${habit.preferredTime} on ${activityDate}.${habit.description ? ` ${habit.description}` : ""}`
            };
            if (canSendApp) await sendPush(reminder, user);
            if (canSendEmail) {
                await mailer.sendMail({
                    from: process.env.SMTP_FROM,
                    to: user.email,
                    subject: `🔔 Habit reminder: ${habit.name}`,
                    text: `Your habit ${habit.name} is scheduled for ${habit.preferredTime} on ${activityDate}.${habit.description ? `\n\n${habit.description}` : ""}\n\nOpen Remind Me to update the habit status.`,
                    html: `<p>Your habit <strong>${escapeHtml(habit.name)}</strong> is scheduled for ${habit.preferredTime} on ${activityDate}.</p>${habit.description ? `<p>${escapeHtml(habit.description)}</p>` : ""}<p>Open Remind Me to update the habit status.</p>`
                });
            }
        } catch (error) {
            console.error(`Could not process habit reminder ${habit._id}:`, error.message);
        }
    }
}

async function processEntry(entry) {
    const dueAt = entry.dueAt;
    const dueTimestamp = dueAt.getTime();
    const user = await User.findById(entry.userId);
    if (!user) {
        entry.completed = true;
        await entry.save();
        return;
    }

    if (entry.notifyApp && entry.appNotifiedFor?.getTime() !== dueTimestamp) {
        if (await sendPush(entry, user)) {
            entry.appNotifiedFor = dueAt;
            await entry.save();
        }
    }
    if (entry.notifyEmail && entry.emailNotifiedFor?.getTime() !== dueTimestamp) {
        if (await sendEmail(entry, user)) {
            entry.emailNotifiedFor = dueAt;
            await entry.save();
        }
    }

    const appDelivered = !entry.notifyApp || entry.appNotifiedFor?.getTime() === dueTimestamp;
    const emailDelivered = !entry.notifyEmail || entry.emailNotifiedFor?.getTime() === dueTimestamp;
    if (appDelivered && emailDelivered && entry.recurrence !== "none") {
        const recurrenceDay = entry.recurrenceDay ?? dueAt.getDate();
        const recurrenceMonth = entry.recurrenceMonth ?? dueAt.getMonth();
        let nextDue = nextOccurrence(dueAt, entry.recurrence, recurrenceDay, recurrenceMonth);
        while (nextDue <= new Date()) {
            nextDue = nextOccurrence(nextDue, entry.recurrence, recurrenceDay, recurrenceMonth);
        }
        entry.dueAt = nextDue;
        entry.appNotifiedFor = null;
        entry.emailNotifiedFor = null;
    }
    await entry.save();
}

let processing = false;

async function processDueEntries() {
    if (processing) return;
    processing = true;
    try {
        const dueEntries = await Entry.find({
            completed: false,
            dueAt: { $lte: new Date() },
            $or: [
                { notifyApp: true, $expr: { $ne: ["$appNotifiedFor", "$dueAt"] } },
                { notifyEmail: true, $expr: { $ne: ["$emailNotifiedFor", "$dueAt"] } },
                { notifyApp: false, notifyEmail: false, recurrence: { $ne: "none" } }
            ]
        }).limit(100);
        for (const entry of dueEntries) {
            try {
                await processEntry(entry);
            } catch (error) {
                console.error(`Could not process reminder ${entry._id}:`, error.message);
            }
        }
        await processDueHabits();
    } catch (error) {
        console.error("Could not check due reminders:", error.message);
    } finally {
        processing = false;
    }
}

export function startReminderScheduler() {
    configureDelivery();
    if (!smtpReady) console.warn("Email reminders are paused: SMTP settings are missing.");
    if (!vapidReady) console.warn("App notifications are paused: VAPID settings are missing.");
    void processDueEntries();
    setInterval(processDueEntries, 30_000);
}
