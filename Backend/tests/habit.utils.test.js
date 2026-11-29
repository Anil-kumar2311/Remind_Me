import test from "node:test";
import assert from "node:assert/strict";
import {
    addDays,
    dateKeyInTimezone,
    getStreaks,
    isDateKey,
    isScheduledOn,
    summarizeOccurrences
} from "../utils/habit.utils.js";
import HabitCompletion from "../models/habitCompletion.model.js";

test("date keys validate calendar dates and shift across month boundaries", () => {
    assert.equal(isDateKey("2024-02-29"), true);
    assert.equal(isDateKey("2023-02-29"), false);
    assert.equal(addDays("2024-03-01", -1), "2024-02-29");
});

test("date keys use the requested timezone", () => {
    assert.equal(
        dateKeyInTimezone(new Date("2024-01-01T01:00:00.000Z"), "America/Los_Angeles"),
        "2023-12-31"
    );
});

test("schedule versions preserve dates before a later schedule change", () => {
    const habit = {
        startDate: "2024-01-01",
        isActive: true,
        scheduleType: "daily",
        scheduledDays: [],
        scheduleHistory: [
            { effectiveFrom: "2024-01-01", startDate: "2024-01-01", scheduleType: "daily", scheduledDays: [] },
            { effectiveFrom: "2024-01-03", startDate: "2024-01-03", scheduleType: "custom", scheduledDays: [1, 3, 5] }
        ],
        activityHistory: [{ effectiveFrom: "2024-01-01", isActive: true }]
    };

    assert.equal(isScheduledOn(habit, "2024-01-02"), true);
    assert.equal(isScheduledOn(habit, "2024-01-03"), true);
    assert.equal(isScheduledOn(habit, "2024-01-04"), false);
});

test("paused habits stop creating scheduled occurrences at their effective date", () => {
    const habit = {
        startDate: "2024-01-01",
        isActive: false,
        scheduleType: "daily",
        scheduledDays: [],
        scheduleHistory: [
            { effectiveFrom: "2024-01-01", startDate: "2024-01-01", scheduleType: "daily", scheduledDays: [] }
        ],
        activityHistory: [
            { effectiveFrom: "2024-01-01", isActive: true },
            { effectiveFrom: "2024-01-05", isActive: false }
        ]
    };

    assert.equal(isScheduledOn(habit, "2024-01-04"), true);
    assert.equal(isScheduledOn(habit, "2024-01-05"), false);
});

test("archiving keeps earlier occurrences and stops the archive date itself", () => {
    const habit = {
        startDate: "2024-01-01",
        archivedAt: "2024-01-05",
        isActive: false,
        scheduleType: "daily",
        scheduledDays: [],
        scheduleHistory: [{
            effectiveFrom: "2024-01-01",
            startDate: "2024-01-01",
            scheduleType: "daily",
            scheduledDays: []
        }],
        activityHistory: [{ effectiveFrom: "2024-01-01", isActive: true }]
    };

    assert.equal(isScheduledOn(habit, "2024-01-04"), true);
    assert.equal(isScheduledOn(habit, "2024-01-05"), false);
});

test("streaks ignore unscheduled days but break on missed or pending occurrences", () => {
    const dates = ["2024-01-01", "2024-01-02", "2024-01-03", "2024-01-04", "2024-01-05"];
    const statuses = new Map([
        ["2024-01-01", "COMPLETED"],
        ["2024-01-02", "COMPLETED"],
        ["2024-01-04", "COMPLETED"],
        ["2024-01-05", "MISSED"]
    ]);

    assert.deepEqual(getStreaks(dates, statuses), { current: 0, longest: 3 });
    statuses.set("2024-01-05", "PENDING");
    assert.deepEqual(getStreaks(dates, statuses), { current: 0, longest: 3 });
});

test("period summaries honor selected weekdays, manual statuses, and exclude future occurrences", () => {
    const habit = {
        _id: "habit-a",
        name: "Walk",
        category: "Fitness",
        startDate: "2024-01-31",
        isActive: true,
        scheduleType: "custom",
        scheduledDays: [3, 4, 5],
        scheduleHistory: [{
            effectiveFrom: "2024-01-31",
            startDate: "2024-01-31",
            scheduleType: "custom",
            scheduledDays: [3, 4, 5]
        }],
        activityHistory: [{ effectiveFrom: "2024-01-31", isActive: true }]
    };
    const records = [
        { habitId: "habit-a", date: "2024-01-31", status: "COMPLETED" },
        { habitId: "habit-a", date: "2024-02-01", status: "MISSED" }
    ];
    const summary = summarizeOccurrences(
        [habit],
        records,
        ["2024-01-31", "2024-02-01", "2024-02-02"],
        "2024-02-01"
    );

    assert.deepEqual(summary.days.map(({ total, completed, missed }) => ({ total, completed, missed })), [
        { total: 1, completed: 1, missed: 0 },
        { total: 1, completed: 0, missed: 1 },
        { total: 0, completed: 0, missed: 0 }
    ]);
    assert.equal(summary.total, 2);
    assert.equal(summary.percentage, 50);
    assert.equal(summary.habits[0].pending, 0);
});

test("completion schema enforces one record per user, habit, and calendar date", () => {
    const uniqueOccurrenceIndex = HabitCompletion.schema.indexes().find(([fields, options]) =>
        fields.userId === 1 && fields.habitId === 1 && fields.date === 1 && options.unique
    );
    assert.ok(uniqueOccurrenceIndex);
});
