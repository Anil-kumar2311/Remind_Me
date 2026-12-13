import mongoose from "mongoose";
import Entry from "../models/entry.model.js";

const validRecurrences = new Set(["none", "hourly", "daily", "weekly", "monthly", "yearly"]);

function getEntryValues(body, kind) {
    const { title, notes = "", dueAt = null, recurrence = "none", notifyApp = true, notifyEmail = false } = body;

    if (typeof title !== "string" || !title.trim() || title.trim().length > 160) {
        return { error: "Enter a title of 1 to 160 characters." };
    }
    if (typeof notes !== "string" || notes.length > 1000) {
        return { error: "Notes must be 1000 characters or fewer." };
    }
    if (typeof notifyApp !== "boolean" || typeof notifyEmail !== "boolean") {
        return { error: "Notification preferences must be enabled or disabled." };
    }
    if (!validRecurrences.has(recurrence) || (kind === "todo" && recurrence !== "none")) {
        return { error: "Choose a supported recurrence for this item." };
    }

    let parsedDueAt = null;
    if (dueAt !== null && dueAt !== "") {
        parsedDueAt = new Date(dueAt);
        if (Number.isNaN(parsedDueAt.getTime())) {
            return { error: "Enter a valid reminder date and time." };
        }
    }
    if ((notifyApp || notifyEmail || recurrence !== "none") && !parsedDueAt) {
        return { error: "A date and time are required for reminders and recurring items." };
    }

    return {
        values: {
            title: title.trim(),
            notes: notes.trim(),
            dueAt: parsedDueAt,
            recurrence,
            recurrenceDay: parsedDueAt?.getDate() ?? null,
            recurrenceMonth: parsedDueAt?.getMonth() ?? null,
            notifyApp,
            notifyEmail
        }
    };
}

export async function listEntries(req, res) {
    const { kind } = req.query;
    if (kind !== "reminder" && kind !== "todo") {
        return res.status(400).json({ error: "Choose reminders or to-dos." });
    }
    try {
        const entries = await Entry.find({ userId: req.user._id, kind }).sort({ completed: 1, dueAt: 1, createdAt: -1 });
        return res.json(entries);
    } catch (error) {
        console.error("Error listing entries:", error.message);
        return res.status(500).json({ error: "Could not load your items." });
    }
}

export async function createEntry(req, res) {
    const { kind } = req.body;
    if (kind !== "reminder" && kind !== "todo") {
        return res.status(400).json({ error: "Choose reminders or to-dos." });
    }
    const result = getEntryValues(req.body, kind);
    if (result.error) return res.status(400).json({ error: result.error });

    try {
        const entry = await Entry.create({ ...result.values, userId: req.user._id, kind });
        return res.status(201).json(entry);
    } catch (error) {
        console.error("Error creating entry:", error.message);
        return res.status(500).json({ error: "Could not save this item." });
    }
}

export async function updateEntry(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ error: "Invalid item." });
    }
    try {
        const current = await Entry.findOne({ _id: req.params.id, userId: req.user._id });
        if (!current) return res.status(404).json({ error: "Item not found." });

        if (typeof req.body?.completed === "boolean") {
            current.completed = req.body.completed;
            await current.save();
            return res.json(current);
        }

        const result = getEntryValues(req.body ?? {}, current.kind);
        if (result.error) return res.status(400).json({ error: result.error });
        Object.assign(current, result.values, { appNotifiedFor: null, emailNotifiedFor: null });
        await current.save();
        return res.json(current);
    } catch (error) {
        console.error("Error updating entry:", error.message);
        return res.status(500).json({ error: "Could not update this item." });
    }
}

export async function snoozeEntry(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ error: "Invalid item." });
    }
    try {
        const entry = await Entry.findOne({
            _id: req.params.id,
            userId: req.user._id,
            completed: false,
            notifyApp: true,
            dueAt: { $ne: null }
        });
        if (!entry) return res.status(404).json({ error: "This reminder is no longer available to snooze." });

        const snoozedUntil = new Date(Date.now() + 10 * 60 * 1000);
        entry.dueAt = snoozedUntil;
        entry.appNotifiedFor = null;
        entry.emailNotifiedFor = snoozedUntil;
        await entry.save();
        return res.json({ message: "Snoozed for 10 minutes.", dueAt: snoozedUntil });
    } catch (error) {
        console.error("Error snoozing entry:", error.message);
        return res.status(500).json({ error: "Could not snooze this reminder." });
    }
}

export async function deleteEntry(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ error: "Invalid item." });
    }
    try {
        const entry = await Entry.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
        if (!entry) return res.status(404).json({ error: "Item not found." });
        return res.status(204).end();
    } catch (error) {
        console.error("Error deleting entry:", error.message);
        return res.status(500).json({ error: "Could not delete this item." });
    }
}
