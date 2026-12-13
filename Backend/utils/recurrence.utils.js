export function nextOccurrence(date, recurrence, recurrenceDay, recurrenceMonth) {
    if (recurrence === "hourly") {
        return new Date(date.getTime() + 60 * 60 * 1000);
    }
    if (recurrence === "daily") {
        const next = new Date(date);
        next.setDate(next.getDate() + 1);
        return next;
    }
    if (recurrence === "weekly") {
        const next = new Date(date);
        next.setDate(next.getDate() + 7);
        return next;
    }

    const year = date.getFullYear() + (recurrence === "yearly" ? 1 : 0);
    const month = recurrence === "yearly" ? recurrenceMonth : date.getMonth() + 1;
    const next = new Date(year, month, 1, date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    next.setDate(Math.min(recurrenceDay, lastDay));
    return next;
}
