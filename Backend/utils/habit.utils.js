const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const VALID_STATUSES = new Set(["COMPLETED", "MISSED", "PENDING"]);

export function isDateKey(value) {
    if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function dateKeyInTimezone(date = new Date(), timezone = "UTC") {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(date);
}

export function weekdayForDate(dateKey) {
    return new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
}

export function daysBetween(from, to) {
    const start = new Date(`${from}T00:00:00.000Z`);
    const end = new Date(`${to}T00:00:00.000Z`);
    return Math.floor((end.getTime() - start.getTime()) / 86_400_000);
}

export function addDays(dateKey, amount) {
    const date = new Date(`${dateKey}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() + amount);
    return date.toISOString().slice(0, 10);
}

export function getScheduleForDate(habit, dateKey) {
    const versions = habit.scheduleHistory?.length
        ? habit.scheduleHistory
        : [{
            effectiveFrom: habit.startDate,
            scheduleType: habit.scheduleType,
            scheduledDays: habit.scheduledDays,
            startDate: habit.startDate,
            endDate: habit.endDate
        }];
    return versions
        .filter((version) => version.effectiveFrom <= dateKey)
        .sort((left, right) => left.effectiveFrom.localeCompare(right.effectiveFrom))
        .at(-1);
}

export function isActiveOn(habit, dateKey) {
    if (habit.archivedAt && dateKey >= habit.archivedAt) return false;
    if (!habit.activityHistory?.length) return habit.isActive !== false;
    const activity = habit.activityHistory
        .filter((version) => version.effectiveFrom <= dateKey)
        .sort((left, right) => left.effectiveFrom.localeCompare(right.effectiveFrom))
        .at(-1);
    return activity ? activity.isActive : false;
}

export function isScheduledOn(habit, dateKey) {
    if (!isDateKey(dateKey)) return false;
    if (!isActiveOn(habit, dateKey)) return false;
    const schedule = getScheduleForDate(habit, dateKey);
    if (!schedule || dateKey < schedule.effectiveFrom || dateKey < schedule.startDate) return false;
    if (schedule.endDate && dateKey > schedule.endDate) return false;
    if (schedule.scheduleType === "daily") return true;
    return schedule.scheduledDays?.includes(weekdayForDate(dateKey)) ?? false;
}

export function getDateRange(from, to) {
    const dates = [];
    for (let date = from; date <= to; date = addDays(date, 1)) dates.push(date);
    return dates;
}

export function summarizeOccurrences(habits, completions, dates, today) {
    const completionMap = new Map(
        completions.map((record) => [`${record.habitId}:${record.date}`, record])
    );
    const days = dates.map((date) => {
        const scheduled = date <= today
            ? habits.filter((habit) => isScheduledOn(habit, date))
            : [];
        const completed = scheduled.filter((habit) =>
            completionMap.get(`${habit._id}:${date}`)?.status === "COMPLETED"
        ).length;
        const missed = scheduled.filter((habit) =>
            completionMap.get(`${habit._id}:${date}`)?.status === "MISSED"
        ).length;
        return {
            date,
            total: scheduled.length,
            completed,
            missed,
            pending: scheduled.length - completed - missed,
            percentage: scheduled.length ? Math.round((completed / scheduled.length) * 100) : 0
        };
    });
    const performance = habits.map((habit) => {
        const occurrences = dates.filter((date) => date <= today && isScheduledOn(habit, date));
        const completed = occurrences.filter((date) =>
            completionMap.get(`${habit._id}:${date}`)?.status === "COMPLETED"
        ).length;
        const missed = occurrences.filter((date) =>
            completionMap.get(`${habit._id}:${date}`)?.status === "MISSED"
        ).length;
        return {
            habitId: habit._id,
            name: habit.name,
            category: habit.category,
            total: occurrences.length,
            completed,
            missed,
            pending: occurrences.length - completed - missed,
            percentage: occurrences.length ? Math.round(completed / occurrences.length * 100) : 0
        };
    }).filter((habit) => habit.total > 0);
    const total = days.reduce((sum, day) => sum + day.total, 0);
    const completed = days.reduce((sum, day) => sum + day.completed, 0);
    const missed = days.reduce((sum, day) => sum + day.missed, 0);
    const daysWithOccurrences = days.filter((day) => day.total > 0);
    const sortedHabits = [...performance].sort((left, right) => right.percentage - left.percentage);

    return {
        days,
        habits: performance,
        total,
        completed,
        missed,
        pending: total - completed - missed,
        percentage: total ? Math.round(completed / total * 100) : 0,
        bestDay: [...daysWithOccurrences].sort((left, right) => right.percentage - left.percentage)[0] ?? null,
        worstDay: [...daysWithOccurrences].sort((left, right) => left.percentage - right.percentage)[0] ?? null,
        bestHabit: sortedHabits[0] ?? null,
        lowestHabit: sortedHabits.at(-1) ?? null,
        completionMap
    };
}

export function getStreaks(dates, scheduledByDate) {
    let longest = 0;
    let run = 0;
    for (const date of dates) {
        const status = scheduledByDate.get(date);
        if (status === "COMPLETED") {
            run += 1;
            longest = Math.max(longest, run);
        } else if (status) {
            run = 0;
        }
    }

    let current = 0;
    for (const date of [...dates].reverse()) {
        const status = scheduledByDate.get(date);
        if (!status) continue;
        if (status !== "COMPLETED") break;
        current += 1;
    }
    return { current, longest };
}

export function statusIsValid(status) {
    return VALID_STATUSES.has(status);
}
