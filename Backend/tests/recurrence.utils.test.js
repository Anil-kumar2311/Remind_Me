import test from "node:test";
import assert from "node:assert/strict";
import { nextOccurrence } from "../utils/recurrence.utils.js";

test("hourly, daily, and weekly reminders advance by their requested interval", () => {
    const dueAt = new Date("2024-01-31T09:30:00.000Z");

    assert.equal(nextOccurrence(dueAt, "hourly").toISOString(), "2024-01-31T10:30:00.000Z");
    assert.equal(nextOccurrence(dueAt, "daily").toISOString(), "2024-02-01T09:30:00.000Z");
    assert.equal(nextOccurrence(dueAt, "weekly").toISOString(), "2024-02-07T09:30:00.000Z");
});

test("monthly reminders preserve the original day when possible and clamp short months", () => {
    const dueAt = new Date(2024, 0, 31, 9, 30);
    const next = nextOccurrence(dueAt, "monthly", 31, 0);

    assert.equal(next.getMonth(), 1);
    assert.equal(next.getDate(), 29);
    assert.equal(next.getHours(), 9);
    assert.equal(next.getMinutes(), 30);
});

test("yearly reminders retain the original month and day", () => {
    const dueAt = new Date(2024, 5, 15, 9, 30);
    const next = nextOccurrence(dueAt, "yearly", 15, 5);

    assert.equal(next.getFullYear(), 2025);
    assert.equal(next.getMonth(), 5);
    assert.equal(next.getDate(), 15);
});
