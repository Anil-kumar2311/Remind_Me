import mongoose from "mongoose";
import Habit from "../models/habit.model.js";
import HabitCompletion from "../models/habitCompletion.model.js";
import {
    addDays,
    dateKeyInTimezone,
    daysBetween,
    getDateRange,
    getStreaks,
    isDateKey,
    isScheduledOn,
    statusIsValid,
    summarizeOccurrences
} from "../utils/habit.utils.js";

const DEFAULT_CATEGORIES = [
    "Fitness", "Health", "Food & Nutrition", "Personal Development",
    "Productivity", "Learning", "Sleep", "Other"
];
function validateTimezone(timezone) {
    if (typeof timezone !== "string" || timezone.length > 100) return false;
    try {
        new Intl.DateTimeFormat("en-US", { timeZone: timezone });
        return true;
    } catch {
        return false;
    }
}

function validateHabit(body) {
    const name = body?.name;
    const description = body?.description ?? "";
    const category = body?.category ?? "Other";
    const scheduleType = body?.scheduleType ?? "daily";
    const scheduledDays = body?.scheduledDays ?? [];
    const preferredTime = body?.preferredTime ?? "";
    const remindBeforeMinutes = body?.remindBeforeMinutes ?? 10;
    const timezone = body?.timezone ?? "UTC";
    const startDate = body?.startDate;
    const endDate = body?.endDate || null;
    const reminderEnabled = body?.reminderEnabled ?? false;
    const notifyApp = body?.notifyApp ?? true;
    const notifyEmail = body?.notifyEmail ?? false;
    const isActive = body?.isActive ?? true;

    if (typeof name !== "string" || !name.trim() || name.trim().length > 120) {
        return { error: "Enter a habit name of 1 to 120 characters." };
    }
    if (typeof description !== "string" || description.length > 1000) {
        return { error: "Description must be 1000 characters or fewer." };
    }
    if (typeof category !== "string" || !category.trim() || category.trim().length > 60) {
        return { error: "Enter a category of 1 to 60 characters." };
    }
    if (!["daily", "weekdays", "custom"].includes(scheduleType)) {
        return { error: "Choose a supported schedule." };
    }
    if (!Array.isArray(scheduledDays) || scheduledDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
        return { error: "Choose valid weekdays for this schedule." };
    }
    const uniqueDays = [...new Set(scheduledDays)];
    if ((scheduleType === "weekdays" && uniqueDays.length !== 5) ||
        (scheduleType === "custom" && uniqueDays.length === 0)) {
        return { error: "Select at least one valid day for this schedule." };
    }
    if (scheduleType === "daily" && uniqueDays.length) {
        return { error: "Daily schedules do not use selected weekdays." };
    }
    if (scheduleType === "weekdays" && uniqueDays.some((day) => ![1, 2, 3, 4, 5].includes(day))) {
        return { error: "Weekday schedules include Monday through Friday." };
    }
    if (typeof preferredTime !== "string" || (preferredTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredTime))) {
        return { error: "Enter a valid preferred time." };
    }
    if (![0, 5, 10, 15, 30, 60].includes(remindBeforeMinutes)) {
        return { error: "Choose a supported reminder lead time." };
    }
    if (!isDateKey(startDate) || (endDate && !isDateKey(endDate)) || (endDate && endDate < startDate)) {
        return { error: "Enter a valid start date and optional end date." };
    }
    if (!validateTimezone(timezone)) return { error: "Enter a valid timezone." };
    if (typeof reminderEnabled !== "boolean" || typeof notifyApp !== "boolean" ||
        typeof notifyEmail !== "boolean" || typeof isActive !== "boolean") {
        return { error: "Reminder settings must be enabled or disabled." };
    }
    if (reminderEnabled && !preferredTime) return { error: "Set a preferred time to enable habit reminders." };

    return {
        values: {
            name: name.trim(),
            description: description.trim(),
            category: category.trim(),
            scheduleType,
            scheduledDays: uniqueDays.sort(),
            preferredTime,
            remindBeforeMinutes,
            timezone,
            startDate,
            endDate,
            reminderEnabled,
            notifyApp,
            notifyEmail,
            isActive
        }
    };
}

function validDateParam(value) {
    return isDateKey(value);
}

function listHabits(req, res) {
    const filter = { userId: req.user._id };
    if (req.query.includeArchived !== "true") filter.archivedAt = null;
    return Habit.find(filter).sort({ isActive: -1, createdAt: 1 })
        .then((habits) => res.json({ habits, categories: DEFAULT_CATEGORIES }))
        .catch((error) => {
            console.error("Error listing habits:", error.message);
            return res.status(500).json({ error: "Could not load your habits." });
        });
}

export async function createHabit(req, res) {
    const result = validateHabit(req.body);
    if (result.error) return res.status(400).json({ error: result.error });
    try {
        const values = result.values;
        const habit = await Habit.create({
            ...values,
            userId: req.user._id,
            scheduleHistory: [{
                effectiveFrom: values.startDate,
                scheduleType: values.scheduleType,
                scheduledDays: values.scheduledDays,
                startDate: values.startDate,
                endDate: values.endDate
            }],
            activityHistory: [{ effectiveFrom: values.startDate, isActive: true }]
        });
        return res.status(201).json(habit);
    } catch (error) {
        console.error("Error creating habit:", error.message);
        return res.status(500).json({ error: "Could not save this habit." });
    }
}

export async function getHabits(req, res) {
    return listHabits(req, res);
}

export async function getHabit(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid habit." });
    try {
        const habit = await Habit.findOne({ _id: req.params.id, userId: req.user._id });
        if (!habit) return res.status(404).json({ error: "Habit not found." });
        return res.json(habit);
    } catch (error) {
        console.error("Error loading habit:", error.message);
        return res.status(500).json({ error: "Could not load this habit." });
    }
}

export async function updateHabit(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid habit." });
    const result = validateHabit(req.body);
    if (result.error) return res.status(400).json({ error: result.error });
    try {
        const habit = await Habit.findOne({ _id: req.params.id, userId: req.user._id });
        if (!habit) return res.status(404).json({ error: "Habit not found." });

        const values = result.values;
        const activityChanged = habit.isActive !== values.isActive;
        const scheduleChanged = habit.scheduleType !== values.scheduleType ||
            JSON.stringify([...habit.scheduledDays].sort()) !== JSON.stringify(values.scheduledDays) ||
            habit.startDate !== values.startDate || habit.endDate !== values.endDate;
        Object.assign(habit, values);
        if (activityChanged) {
            const nextDay = addDays(dateKeyInTimezone(new Date(), habit.timezone), 1);
            const lastDay = habit.activityHistory.at(-1)?.effectiveFrom;
            const effectiveFrom = lastDay && lastDay > nextDay ? lastDay : nextDay;
            const historyIndex = habit.activityHistory.findIndex((version) => version.effectiveFrom === effectiveFrom);
            const activityVersion = { effectiveFrom, isActive: values.isActive };
            if (historyIndex === -1) habit.activityHistory.push(activityVersion);
            else Object.assign(habit.activityHistory[historyIndex], activityVersion);
        }
        if (values.isActive) habit.archivedAt = null;
        if (scheduleChanged) {
            const nextDay = addDays(dateKeyInTimezone(new Date(), habit.timezone), 1);
            const lastDay = habit.scheduleHistory.at(-1)?.effectiveFrom;
            const effectiveFrom = lastDay && lastDay > nextDay ? lastDay : nextDay;
            const nextVersion = {
                effectiveFrom,
                scheduleType: values.scheduleType,
                scheduledDays: values.scheduledDays,
                startDate: values.startDate > effectiveFrom ? values.startDate : effectiveFrom,
                endDate: values.endDate
            };
            const sameEffectiveVersion = habit.scheduleHistory.findIndex((version) => version.effectiveFrom === effectiveFrom);
            if (sameEffectiveVersion !== -1) {
                Object.assign(habit.scheduleHistory[sameEffectiveVersion], nextVersion);
            } else {
                habit.scheduleHistory.push(nextVersion);
            }
        }
        await habit.save();
        return res.json(habit);
    } catch (error) {
        console.error("Error updating habit:", error.message);
        return res.status(500).json({ error: "Could not update this habit." });
    }
}

export async function archiveHabit(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid habit." });
    try {
        const habit = await Habit.findOne({ _id: req.params.id, userId: req.user._id, archivedAt: null });
        if (!habit) return res.status(404).json({ error: "Habit not found." });
        habit.isActive = false;
        habit.archivedAt = dateKeyInTimezone(new Date(), habit.timezone);
        habit.reminderEnabled = false;
        await habit.save();
        return res.json({ message: "Habit archived." });
    } catch (error) {
        console.error("Error archiving habit:", error.message);
        return res.status(500).json({ error: "Could not archive this habit." });
    }
}

function getRange(req, res, defaults) {
    const { from = defaults.from, to = defaults.to } = req.query;
    if (!validateTimezone(req.query.timezone || "UTC")) {
        res.status(400).json({ error: "Enter a valid timezone." });
        return null;
    }
    if (!validDateParam(from) || !validDateParam(to) || from > to || daysBetween(from, to) > 370) {
        res.status(400).json({ error: "Choose a valid date range of 371 days or fewer." });
        return null;
    }
    return { from, to };
}

async function loadAnalytics(req, from, to) {
    const userId = req.user._id;
    const [habits, completions] = await Promise.all([
        Habit.find({ userId }).lean(),
        HabitCompletion.find({ userId, date: { $gte: from, $lte: to } }).lean()
    ]);
    const dates = getDateRange(from, to);
    const today = dateKeyInTimezone(new Date(), req.query.timezone || "UTC");
    const summary = summarizeOccurrences(habits, completions, dates, today);
    return {
        ...summary,
        from,
        to,
        habitsForStreaks: habits
    };
}

function buildStreaks(habits, completionMap, to) {
    const start = habits.reduce((earliest, habit) => {
        const historyStart = habit.scheduleHistory?.reduce((date, version) =>
            version.effectiveFrom < date ? version.effectiveFrom : date, habit.startDate) || habit.startDate;
        return historyStart < earliest ? historyStart : earliest;
    }, to);
    const dates = getDateRange(start, to);
    const habitStreaks = habits.map((habit) => {
        const statuses = new Map();
        for (const date of dates) {
            if (isScheduledOn(habit, date)) {
                statuses.set(date, completionMap.get(`${habit._id}:${date}`)?.status || "PENDING");
            }
        }
        return { habitId: habit._id, name: habit.name, ...getStreaks(dates, statuses) };
    });
    const overallStatuses = new Map();
    for (const date of dates) {
        const scheduled = habits.filter((habit) => isScheduledOn(habit, date));
        if (!scheduled.length) continue;
        const allCompleted = scheduled.every((habit) =>
            completionMap.get(`${habit._id}:${date}`)?.status === "COMPLETED"
        );
        overallStatuses.set(date, allCompleted ? "COMPLETED" : "INCOMPLETE");
    }
    const overall = getStreaks(dates, overallStatuses);
    return {
        current: overall.current,
        longest: overall.longest,
        habits: habitStreaks,
        rule: "A missed or pending scheduled occurrence breaks a streak; unscheduled days do not."
    };
}

function getLongestStreakInRange(habits, completionMap, from, to) {
    const dates = getDateRange(from, to);
    return habits.reduce((longest, habit) => {
        const statuses = new Map();
        for (const date of dates) {
            if (isScheduledOn(habit, date)) {
                statuses.set(date, completionMap.get(`${habit._id}:${date}`)?.status || "PENDING");
            }
        }
        return Math.max(longest, getStreaks(dates, statuses).longest);
    }, 0);
}

export async function getDailyAnalytics(req, res) {
    const timezone = req.query.timezone || "UTC";
    if (!validateTimezone(timezone)) return res.status(400).json({ error: "Enter a valid timezone." });
    const today = dateKeyInTimezone(new Date(), timezone);
    try {
        const [analytics, habits, completions] = await Promise.all([
            loadAnalytics(req, today, today),
            Habit.find({ userId: req.user._id }).lean(),
            HabitCompletion.find({ userId: req.user._id, date: { $lte: today } }).lean()
        ]);
        const completionMap = new Map(completions.map((record) => [`${record.habitId}:${record.date}`, record]));
        return res.json({
            date: today,
            total: analytics.total,
            completed: analytics.completed,
            missed: analytics.missed,
            pending: analytics.pending,
            percentage: analytics.percentage,
            streaks: buildStreaks(habits, completionMap, today)
        });
    } catch (error) {
        console.error("Error calculating daily habit analytics:", error.message);
        return res.status(500).json({ error: "Could not calculate today's habit analytics." });
    }
}

export async function getDaily(req, res) {
    const timezone = req.query.timezone || "UTC";
    if (!validateTimezone(timezone)) return res.status(400).json({ error: "Enter a valid timezone." });
    const today = dateKeyInTimezone(new Date(), timezone);
    const date = req.query.date || today;
    if (!validDateParam(date)) return res.status(400).json({ error: "Enter a valid date (YYYY-MM-DD)." });
    try {
        const [habits, records] = await Promise.all([
            Habit.find({ userId: req.user._id }).sort({ preferredTime: 1, createdAt: 1 }).lean(),
            HabitCompletion.find({ userId: req.user._id, date }).lean()
        ]);
        const recordMap = new Map(records.map((record) => [record.habitId.toString(), record]));
        const scheduled = habits.filter((habit) => isScheduledOn(habit, date)).map((habit) => {
            const record = recordMap.get(habit._id.toString());
            const habitToday = dateKeyInTimezone(new Date(), habit.timezone || timezone);
            const status = date > habitToday
                ? "PENDING"
                : record?.status || "PENDING";
            return { ...habit, status, completionId: record?._id || null, completedAt: record?.completedAt || null };
        });
        const completed = scheduled.filter((habit) => habit.status === "COMPLETED").length;
        const missed = scheduled.filter((habit) => habit.status === "MISSED").length;
        const pending = scheduled.length - completed - missed;
        return res.json({
            date,
            habits: scheduled,
            counts: { total: scheduled.length, completed, missed, pending },
            percentage: scheduled.length ? Math.round(completed / scheduled.length * 100) : 0,
            policy: "Missed status is set manually; scheduled time passing never changes status."
        });
    } catch (error) {
        console.error("Error loading daily habits:", error.message);
        return res.status(500).json({ error: "Could not load this day's habits." });
    }
}

export async function updateCompletion(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Invalid habit." });
    const { date, status, notes = "" } = req.body ?? {};
    if (!isDateKey(date) || !statusIsValid(status) || typeof notes !== "string" || notes.length > 500) {
        return res.status(400).json({ error: "Enter a valid date, status, and note (500 characters or fewer)." });
    }
    const timezone = req.body.timezone || "UTC";
    if (!validateTimezone(timezone)) return res.status(400).json({ error: "Enter a valid timezone." });

    try {
        const habit = await Habit.findOne({ _id: req.params.id, userId: req.user._id });
        if (!habit) return res.status(404).json({ error: "Habit not found." });
        if (date > dateKeyInTimezone(new Date(), habit.timezone || timezone) && status !== "PENDING") {
            return res.status(400).json({ error: "Future habit occurrences cannot be completed or missed." });
        }
        if (!isScheduledOn(habit, date)) {
            return res.status(400).json({ error: "This habit is not scheduled for that date." });
        }
        const completion = await HabitCompletion.findOneAndUpdate(
            { userId: req.user._id, habitId: habit._id, date },
            {
                $set: {
                    status,
                    completedAt: status === "COMPLETED" ? new Date() : null,
                    notes: notes.trim()
                }
            },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        return res.json(completion);
    } catch (error) {
        if (error.code === 11000) {
            try {
                const completion = await HabitCompletion.findOneAndUpdate(
                    { userId: req.user._id, habitId: req.params.id, date },
                    { $set: { status, completedAt: status === "COMPLETED" ? new Date() : null, notes: notes.trim() } },
                    { new: true, runValidators: true }
                );
                return res.json(completion);
            } catch (retryError) {
                console.error("Error retrying habit completion:", retryError.message);
            }
        } else {
            console.error("Error updating habit completion:", error.message);
        }
        return res.status(500).json({ error: "Could not save this habit's status." });
    }
}

export async function getHistory(req, res) {
    const timezone = req.query.timezone || "UTC";
    if (!validateTimezone(timezone)) return res.status(400).json({ error: "Enter a valid timezone." });
    const today = dateKeyInTimezone(new Date(), timezone);
    const range = getRange(req, res, { from: addDays(today, -30), to: today });
    if (!range) return;
    try {
        const [habits, completions] = await Promise.all([
            Habit.find({ userId: req.user._id }).lean(),
            HabitCompletion.find({ userId: req.user._id, date: { $gte: range.from, $lte: range.to } }).sort({ date: 1 }).lean()
        ]);
        return res.json({ ...range, habits, completions });
    } catch (error) {
        console.error("Error loading habit history:", error.message);
        return res.status(500).json({ error: "Could not load your habit history." });
    }
}

export async function getAnalytics(req, res) {
    if (!["weekly", "monthly"].includes(req.params.period)) {
        return res.status(400).json({ error: "Choose weekly or monthly analytics." });
    }
    const timezone = req.query.timezone || "UTC";
    if (!validateTimezone(timezone)) return res.status(400).json({ error: "Enter a valid timezone." });
    const today = dateKeyInTimezone(new Date(), timezone);
    let defaults;
    if (req.params.period === "weekly") {
        const weekday = new Date(`${today}T00:00:00.000Z`).getUTCDay();
        const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
        const monday = addDays(today, mondayOffset);
        defaults = { from: monday, to: addDays(monday, 6) };
    } else {
        const month = /^\d{4}-\d{2}$/.test(req.query.month || "") ? req.query.month : today.slice(0, 7);
        const [year, monthNumber] = month.split("-").map(Number);
        defaults = {
            from: `${month}-01`,
            to: new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10)
        };
    }
    const range = getRange(req, res, defaults);
    if (!range) return;
    try {
        const analytics = await loadAnalytics(req, range.from, range.to);
        const history = await HabitCompletion.find({ userId: req.user._id, date: { $lte: today } }).lean();
        const streakMap = new Map(history.map((record) => [`${record.habitId}:${record.date}`, record]));
        const streaks = buildStreaks(analytics.habitsForStreaks, streakMap, today);
        const calendar = analytics.days.map((day) => {
            if (day.date > today) {
                const total = analytics.habitsForStreaks.filter((habit) =>
                    isScheduledOn(habit, day.date)
                ).length;
                return { ...day, total, pending: total, state: total ? "PENDING" : "EMPTY" };
            }
            return {
                ...day,
                state: day.total === 0 ? "EMPTY" :
                    day.missed > 0 ? "MISSED" :
                        day.pending > 0 ? "PENDING" : "COMPLETED"
            };
        });
        return res.json({
            period: req.params.period,
            from: range.from,
            to: range.to,
            days: analytics.days,
            calendar,
            habits: analytics.habits,
            total: analytics.total,
            completed: analytics.completed,
            missed: analytics.missed,
            pending: analytics.pending,
            percentage: analytics.percentage,
            bestDay: analytics.bestDay,
            worstDay: analytics.worstDay,
            bestHabit: analytics.bestHabit,
            lowestHabit: analytics.lowestHabit,
            periodLongestStreak: getLongestStreakInRange(
                analytics.habitsForStreaks,
                analytics.completionMap,
                range.from,
                range.to
            ),
            streaks
        });
    } catch (error) {
        console.error("Error calculating habit analytics:", error.message);
        return res.status(500).json({ error: "Could not calculate your habit analytics." });
    }
}

export async function getStreakAnalytics(req, res) {
    const timezone = req.query.timezone || "UTC";
    if (!validateTimezone(timezone)) return res.status(400).json({ error: "Enter a valid timezone." });
    const today = dateKeyInTimezone(new Date(), timezone);
    try {
        const [habits, completions] = await Promise.all([
            Habit.find({ userId: req.user._id }).lean(),
            HabitCompletion.find({ userId: req.user._id, date: { $lte: today } }).lean()
        ]);
        const completionMap = new Map(completions.map((record) => [`${record.habitId}:${record.date}`, record]));
        return res.json(buildStreaks(habits, completionMap, today));
    } catch (error) {
        console.error("Error calculating habit streaks:", error.message);
        return res.status(500).json({ error: "Could not calculate your streaks." });
    }
}

export async function getHabitPerformance(req, res) {
    const timezone = req.query.timezone || "UTC";
    if (!validateTimezone(timezone)) return res.status(400).json({ error: "Enter a valid timezone." });
    const today = dateKeyInTimezone(new Date(), timezone);
    const range = getRange(req, res, { from: addDays(today, -30), to: today });
    if (!range) return;
    try {
        const analytics = await loadAnalytics(req, range.from, range.to);
        return res.json({ from: range.from, to: range.to, habits: analytics.habits });
    } catch (error) {
        console.error("Error calculating habit performance:", error.message);
        return res.status(500).json({ error: "Could not calculate habit performance." });
    }
}
