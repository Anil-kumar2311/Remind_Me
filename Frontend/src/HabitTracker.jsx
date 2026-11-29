import { useCallback, useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import toast from "react-hot-toast";
import {
  FiActivity,
  FiBarChart2,
  FiCheck,
  FiChevronLeft,
  FiChevronRight,
  FiClock,
  FiEdit2,
  FiPlus,
  FiTarget,
  FiTrash2,
  FiX,
  FiZap
} from "react-icons/fi";

const categories = [
  "Fitness", "Health", "Food & Nutrition", "Personal Development",
  "Productivity", "Learning", "Sleep", "Other"
];
const weekdays = [
  { value: 1, label: "Mon" }, { value: 2, label: "Tue" },
  { value: 3, label: "Wed" }, { value: 4, label: "Thu" },
  { value: 5, label: "Fri" }, { value: 6, label: "Sat" },
  { value: 0, label: "Sun" }
];

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function mondayFor(dateKey) {
  const date = new Date(`${dateKey}T00:00:00`);
  const day = date.getDay();
  date.setDate(date.getDate() + (day === 0 ? -6 : 1 - day));
  return localDateKey(date);
}

function shiftDate(dateKey, amount) {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setDate(date.getDate() + amount);
  return localDateKey(date);
}

async function readResponse(response) {
  const body = await response.text();
  if (!body) {
    if (!response.ok) throw new Error("The habit service is unavailable.");
    return {};
  }
  try {
    return JSON.parse(body);
  } catch {
    throw new Error("The server returned an invalid response.");
  }
}

function percentage(value) {
  return `${Math.max(0, Math.min(100, value || 0))}%`;
}

function formatDay(dateKey, options = { weekday: "short", month: "short", day: "numeric" }) {
  return new Intl.DateTimeFormat(undefined, options).format(new Date(`${dateKey}T12:00:00`));
}

function HabitForm({ habit, onClose, onSaved, timezone, notificationDefaults }) {
  const initial = habit || {};
  const [form, setForm] = useState({
    name: initial.name || "",
    description: initial.description || "",
    category: initial.category || "Fitness",
    customCategory: categories.includes(initial.category) ? "" : (initial.category || ""),
    scheduleType: initial.scheduleType || "daily",
    scheduledDays: initial.scheduledDays || [],
    preferredTime: initial.preferredTime || "",
    remindBeforeMinutes: initial.remindBeforeMinutes ?? 10,
    startDate: initial.startDate || localDateKey(),
    endDate: initial.endDate || "",
    timezone: initial.timezone || timezone,
    reminderEnabled: initial.reminderEnabled || false,
    notifyApp: initial.notifyApp ?? notificationDefaults.defaultNotifyApp,
    notifyEmail: initial.notifyEmail ?? notificationDefaults.defaultNotifyEmail,
    isActive: initial.isActive !== false
  });
  const [saving, setSaving] = useState(false);

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function toggleDay(day) {
    set("scheduledDays", form.scheduledDays.includes(day)
      ? form.scheduledDays.filter((selected) => selected !== day)
      : [...form.scheduledDays, day]);
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const body = {
        ...form,
        category: form.category === "Other" && form.customCategory.trim()
          ? form.customCategory.trim()
          : form.category,
        scheduledDays: form.scheduleType === "daily" ? [] :
          form.scheduleType === "weekdays" ? [1, 2, 3, 4, 5] : form.scheduledDays,
        endDate: form.endDate || null
      };
      const response = await fetch(habit ? `/api/habits/${habit._id}` : "/api/habits", {
        method: habit ? "PUT" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const data = await readResponse(response);
      if (!response.ok) throw new Error(data.error || "Could not save this habit.");
      await onSaved();
      toast.success(habit ? "Habit updated." : "Habit added.");
      onClose();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="entry-modal habit-modal" role="dialog" aria-modal="true" aria-labelledby="habit-form-title">
        <div className="modal-heading">
          <div>
            <span className="eyebrow">Build a rhythm that works for you</span>
            <h2 id="habit-form-title">{habit ? "Edit habit" : "New habit"}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close"><FiX /></button>
        </div>
        <form className="entry-form habit-form" onSubmit={submit}>
          <label>
            Habit name
            <input autoFocus required maxLength={120} value={form.name} onChange={(event) => set("name", event.target.value)} placeholder="e.g. Read for 20 minutes" />
          </label>
          <label>
            Description <span className="optional-label">Optional</span>
            <textarea maxLength={1000} value={form.description} onChange={(event) => set("description", event.target.value)} placeholder="A small note to help you stay on track" />
          </label>
          <label>
            Category
            <select value={categories.includes(form.category) ? form.category : "Other"} onChange={(event) => set("category", event.target.value)}>
              {categories.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          {(form.category === "Other" || !categories.includes(form.category)) && (
            <label>
              Custom category <span className="optional-label">Optional</span>
              <input maxLength={60} value={form.customCategory} onChange={(event) => set("customCategory", event.target.value)} placeholder="Add your own category" />
            </label>
          )}
          <label>
            Schedule
            <select value={form.scheduleType} onChange={(event) => set("scheduleType", event.target.value)}>
              <option value="daily">Every day</option>
              <option value="weekdays">Monday to Friday</option>
              <option value="custom">Choose weekdays</option>
            </select>
            {habit && <span className="field-hint">Schedule changes and pauses take effect tomorrow. Past history stays unchanged.</span>}
          </label>
          {form.scheduleType === "custom" && (
            <fieldset className="habit-days">
              <legend>Repeat on</legend>
              {weekdays.map((day) => (
                <label key={day.value} className={form.scheduledDays.includes(day.value) ? "selected" : ""}>
                  <input type="checkbox" checked={form.scheduledDays.includes(day.value)} onChange={() => toggleDay(day.value)} />
                  {day.label}
                </label>
              ))}
            </fieldset>
          )}
          <div className="habit-date-fields">
            <label>Starts<input required type="date" value={form.startDate} onChange={(event) => set("startDate", event.target.value)} /></label>
            <label>Ends <span className="optional-label">Optional</span><input type="date" value={form.endDate} onChange={(event) => set("endDate", event.target.value)} /></label>
          </div>
          <label>
            Preferred time <span className="optional-label">Optional</span>
            <input type="time" value={form.preferredTime} onChange={(event) => set("preferredTime", event.target.value)} />
          </label>
          <div className="delivery-options">
            <span className="delivery-title">Habit reminders</span>
            <label className="toggle-row"><span>Enable this habit reminder</span><input type="checkbox" checked={form.reminderEnabled} onChange={(event) => set("reminderEnabled", event.target.checked)} /></label>
            <label className="toggle-row">
              <span>Advance notice</span>
              <select value={form.remindBeforeMinutes} onChange={(event) => set("remindBeforeMinutes", Number(event.target.value))}>
                <option value={0}>At the preferred time</option>
                <option value={5}>5 minutes before</option>
                <option value={10}>10 minutes before</option>
                <option value={15}>15 minutes before</option>
                <option value={30}>30 minutes before</option>
                <option value={60}>1 hour before</option>
              </select>
            </label>
            <label className="toggle-row"><span>App notification</span><input type="checkbox" checked={form.notifyApp} onChange={(event) => set("notifyApp", event.target.checked)} /></label>
            <label className="toggle-row"><span>Email notification</span><input type="checkbox" checked={form.notifyEmail} onChange={(event) => set("notifyEmail", event.target.checked)} /></label>
            {form.reminderEnabled && !form.preferredTime && <span className="field-hint">Choose a preferred time to enable this reminder.</span>}
          </div>
          <div className="modal-actions">
            <button type="button" className="button button-quiet" onClick={onClose}>Cancel</button>
            <button className="button button-primary" disabled={saving}>{saving ? "Saving..." : habit ? "Save changes" : "Add habit"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

HabitForm.propTypes = {
  habit: PropTypes.object,
  onClose: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
  timezone: PropTypes.string.isRequired,
  notificationDefaults: PropTypes.shape({
    defaultNotifyApp: PropTypes.bool.isRequired,
    defaultNotifyEmail: PropTypes.bool.isRequired
  }).isRequired
};

function MetricCard({ label, value, icon, tone }) {
  return (
    <article className={`habit-metric ${tone || ""}`}>
      <span className="habit-metric-icon">{icon}</span>
      <strong>{value}</strong>
      <span>{label}</span>
    </article>
  );
}

MetricCard.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  icon: PropTypes.node.isRequired,
  tone: PropTypes.string
};

function HabitTracker({ section, onSectionChange, notificationDefaults }) {
  const timezone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", []);
  const today = useMemo(() => localDateKey(), []);
  const [selectedDate, setSelectedDate] = useState(today);
  const [weekStart, setWeekStart] = useState(mondayFor(today));
  const [month, setMonth] = useState(today.slice(0, 7));
  const [daily, setDaily] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [streaks, setStreaks] = useState(null);
  const [habits, setHabits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyHabit, setBusyHabit] = useState("");
  const [editingHabit, setEditingHabit] = useState(undefined);
  const [showArchived, setShowArchived] = useState(false);

  const isReport = section === "weekly" || section === "monthly" || section === "calendar";
  const reportPeriod = section === "weekly" ? "weekly" : "monthly";

  const loadHabits = useCallback(async () => {
    const response = await fetch(`/api/habits${showArchived ? "?includeArchived=true" : ""}`, { credentials: "same-origin" });
    const data = await readResponse(response);
    if (!response.ok) throw new Error(data.error || "Could not load your habits.");
    setHabits(data.habits || []);
  }, [showArchived]);

  const loadDaily = useCallback(async () => {
    const query = new URLSearchParams({ date: selectedDate, timezone });
    const response = await fetch(`/api/habits/daily?${query}`, { credentials: "same-origin" });
    const data = await readResponse(response);
    if (!response.ok) throw new Error(data.error || "Could not load today's habits.");
    setDaily(data);
  }, [selectedDate, timezone]);

  const loadStreaks = useCallback(async () => {
    const query = new URLSearchParams({ timezone });
    const response = await fetch(`/api/analytics/streaks?${query}`, { credentials: "same-origin" });
    const data = await readResponse(response);
    if (!response.ok) throw new Error(data.error || "Could not load your streaks.");
    setStreaks(data);
  }, [timezone]);

  const loadAnalytics = useCallback(async () => {
    const query = new URLSearchParams({ timezone });
    if (reportPeriod === "weekly") {
      query.set("from", weekStart);
      query.set("to", shiftDate(weekStart, 6));
    } else {
      query.set("month", month);
    }
    const response = await fetch(`/api/analytics/${reportPeriod}?${query}`, { credentials: "same-origin" });
    const data = await readResponse(response);
    if (!response.ok) throw new Error(data.error || "Could not load your report.");
    setAnalytics(data);
  }, [month, reportPeriod, timezone, weekStart]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([loadDaily(), loadHabits(), loadStreaks()])
      .catch((error) => { if (active) toast.error(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadDaily, loadHabits, loadStreaks]);

  useEffect(() => {
    if (!isReport) return undefined;
    let active = true;
    setLoading(true);
    loadAnalytics()
      .catch((error) => { if (active) toast.error(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isReport, loadAnalytics]);

  async function changeStatus(habit, status) {
    setBusyHabit(habit._id);
    try {
      const response = await fetch(`/api/habits/${habit._id}/completion`, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: selectedDate, status, timezone })
      });
      const data = await readResponse(response);
      if (!response.ok) throw new Error(data.error || "Could not save this status.");
      await Promise.all([loadDaily(), loadStreaks()]);
      toast.success(status === "COMPLETED" ? "Nice work. Habit completed." : status === "MISSED" ? "Marked as missed." : "Status reset to pending.");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyHabit("");
    }
  }

  async function archiveHabit(habit) {
    if (!window.confirm(`Archive "${habit.name}"? Its history will be kept.`)) return;
    try {
      const response = await fetch(`/api/habits/${habit._id}`, { method: "DELETE", credentials: "same-origin" });
      const data = response.status === 204 ? {} : await readResponse(response);
      if (!response.ok) throw new Error(data.error || "Could not archive this habit.");
      await Promise.all([loadHabits(), loadDaily()]);
      toast.success("Habit archived. Its historical records are preserved.");
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function toggleActive(habit) {
    try {
      const response = await fetch(`/api/habits/${habit._id}`, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...habit, isActive: !habit.isActive })
      });
      const data = await readResponse(response);
      if (!response.ok) throw new Error(data.error || "Could not update this habit.");
      await Promise.all([loadHabits(), loadDaily()]);
    } catch (error) {
      toast.error(error.message);
    }
  }

  function moveMonth(amount) {
    const [year, monthNumber] = month.split("-").map(Number);
    const next = new Date(year, monthNumber - 1 + amount, 1);
    setMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`);
  }

  const visibleHabits = (daily?.habits || []);
  const motivational = !daily
    ? ""
    : daily.counts.total === 0
      ? "A clear day. Add a habit when you're ready."
      : daily.percentage === 100
        ? "Every promise kept. That's something to be proud of."
        : daily.percentage >= 70
          ? "You're building real momentum. Keep it going."
          : daily.percentage >= 35
            ? "Small steps still move you forward."
            : "Start with one small win. You can do this.";

  const calendarCells = useMemo(() => {
    if (!analytics || reportPeriod !== "monthly") return [];
    const first = new Date(`${analytics.from}T00:00:00`);
    const offset = (first.getDay() + 6) % 7;
    return [...Array(offset).fill(null), ...analytics.calendar];
  }, [analytics, reportPeriod]);

  return (
    <section className="habit-module">
      <div className="habit-module-heading">
        <div>
          <span className="eyebrow">{section === "weekly" ? "Your progress, week by week" : section === "monthly" || section === "calendar" ? "Zoom out and see the journey" : "A little consistency goes a long way"}</span>
          <h2>{section === "weekly" ? "Weekly report" : section === "monthly" || section === "calendar" ? "Monthly report" : section === "habits" ? "Daily habits" : "Today's dashboard"}</h2>
          <p>{section === "weekly" ? "A clear picture of how your habits are adding up." : section === "monthly" || section === "calendar" ? "Review the small wins that made up your month." : "Your routines, your pace. Progress over perfection."}</p>
        </div>
        {(section === "habits" || section === "dashboard") && (
          <button className="button button-primary" onClick={() => setEditingHabit(null)}><FiPlus /> Add habit</button>
        )}
      </div>

      <div className="habit-section-tabs" role="tablist" aria-label="Habit views">
        <button className={section === "dashboard" ? "active" : ""} onClick={() => onSectionChange("dashboard")}><FiActivity /> Dashboard</button>
        <button className={section === "habits" ? "active" : ""} onClick={() => onSectionChange("habits")}><FiTarget /> Daily habits</button>
        <button className={section === "weekly" ? "active" : ""} onClick={() => onSectionChange("weekly")}><FiBarChart2 /> Weekly</button>
        <button className={section === "monthly" || section === "calendar" ? "active" : ""} onClick={() => onSectionChange("monthly")}><FiZap /> Monthly</button>
      </div>

      {loading ? (
        <div className="list-empty"><span className="loader" />Loading your habit data...</div>
      ) : isReport ? (
        <div className="habit-report">
          <div className="habit-period-picker">
            <button className="icon-button" aria-label="Previous period" onClick={() => reportPeriod === "weekly" ? setWeekStart(shiftDate(weekStart, -7)) : moveMonth(-1)}><FiChevronLeft /></button>
            <strong>{reportPeriod === "weekly"
              ? `${formatDay(weekStart)} – ${formatDay(shiftDate(weekStart, 6))}`
              : new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(new Date(`${month}-15T12:00:00`))}</strong>
            <button className="icon-button" aria-label="Next period" onClick={() => reportPeriod === "weekly" ? setWeekStart(shiftDate(weekStart, 7)) : moveMonth(1)}><FiChevronRight /></button>
            {reportPeriod === "monthly" && <input aria-label="Choose month" type="month" value={month} onChange={(event) => event.target.value && setMonth(event.target.value)} />}
          </div>

          {!analytics || (analytics.total === 0 && !analytics.calendar.some((day) => day.total > 0)) ? (
            <div className="list-empty"><div className="empty-illustration"><FiBarChart2 /></div><h3>No completed-period data yet</h3><p>Scheduled occurrences and their statuses will appear here as you use your habits.</p></div>
          ) : (
            <>
              <div className="habit-metrics">
                <MetricCard label={`${reportPeriod === "weekly" ? "Weekly" : "Monthly"} completion`} value={`${analytics.percentage}%`} icon={<FiTarget />} tone="green" />
                <MetricCard label="Scheduled occurrences" value={analytics.total} icon={<FiActivity />} />
                <MetricCard label="Completed" value={analytics.completed} icon={<FiCheck />} tone="green" />
                <MetricCard label="Marked missed" value={analytics.missed} icon={<FiClock />} tone="orange" />
              </div>
              <section className="habit-report-card">
                <div className="habit-card-title"><div><h3>Daily completion</h3><p>Only scheduled occurrences through today are counted.</p></div></div>
                <div className="habit-bars">
                  {analytics.days.map((day) => (
                    <div className="habit-bar-column" key={day.date} title={`${formatDay(day.date)}: ${day.completed}/${day.total}`}>
                      <span className="habit-bar-value">{day.total ? `${day.percentage}%` : "—"}</span>
                      <div className="habit-bar-track"><span style={{ height: percentage(day.percentage) }} /></div>
                      <span className="habit-bar-label">{formatDay(day.date, reportPeriod === "weekly" ? { weekday: "short" } : { day: "numeric" })}</span>
                    </div>
                  ))}
                </div>
              </section>
              {reportPeriod === "monthly" && (
                <section className="habit-report-card">
                  <div className="habit-card-title"><div><h3>Habit calendar</h3><p>Green: all complete · Red: marked missed · Grey: pending · Empty: not scheduled</p></div></div>
                  <div className="habit-calendar">
                    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span className="habit-weekday" key={day}>{day}</span>)}
                    {calendarCells.map((day, index) => day ? (
                      <div className={`habit-calendar-day ${day.state.toLowerCase()}`} key={day.date} title={`${formatDay(day.date)} · ${day.total ? `${day.completed}/${day.total} complete` : "No habits scheduled"}`}>
                        <span>{Number(day.date.slice(-2))}</span>{day.total > 0 && <small>{day.completed}/{day.total}</small>}
                      </div>
                    ) : <span className="habit-calendar-spacer" key={`spacer-${index}`} />)}
                  </div>
                </section>
              )}
              <section className="habit-report-card">
                <div className="habit-card-title"><div><h3>Habit performance</h3><p>Completed occurrences compared with scheduled occurrences.</p></div></div>
                {analytics.habits.length ? (
                  <div className="habit-performance-list">
                    {analytics.habits.map((habit) => (
                      <div className="habit-performance-row" key={habit.habitId}>
                        <div><strong>{habit.name}</strong><span>{habit.completed} of {habit.total} · {habit.category}{streaks?.habits?.find((item) => item.habitId === habit.habitId) ? ` · ${streaks.habits.find((item) => item.habitId === habit.habitId).current} current / ${streaks.habits.find((item) => item.habitId === habit.habitId).longest} best streak` : ""}</span></div>
                        <div className="habit-performance-meter"><span style={{ width: percentage(habit.percentage) }} /></div>
                        <b>{habit.percentage}%</b>
                      </div>
                    ))}
                  </div>
                ) : <p className="muted">No scheduled habits in this period.</p>}
              </section>
              <div className="habit-highlights">
                <div><span>Best day</span><strong>{analytics.bestDay ? `${formatDay(analytics.bestDay.date)} · ${analytics.bestDay.percentage}%` : "—"}</strong></div>
                <div><span>Lowest day</span><strong>{analytics.worstDay ? `${formatDay(analytics.worstDay.date)} · ${analytics.worstDay.percentage}%` : "—"}</strong></div>
                {reportPeriod === "weekly" && <>
                  <div><span>Current consistency streak</span><strong>{analytics.streaks.current} scheduled days</strong></div>
                  <div><span>Longest consistency streak</span><strong>{analytics.streaks.longest} scheduled days</strong></div>
                </>}
                {reportPeriod === "monthly" && <>
                  <div><span>Best-performing habit</span><strong>{analytics.bestHabit?.name || "—"}</strong></div>
                  <div><span>Lowest-performing habit</span><strong>{analytics.lowestHabit?.name || "—"}</strong></div>
                  <div><span>Longest streak this month</span><strong>{analytics.periodLongestStreak} scheduled days</strong></div>
                </>}
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="habit-day-picker">
            <button className="icon-button" aria-label="Previous day" onClick={() => setSelectedDate(shiftDate(selectedDate, -1))}><FiChevronLeft /></button>
            <input aria-label="Choose date" type="date" value={selectedDate} onChange={(event) => event.target.value && setSelectedDate(event.target.value)} />
            <button className="icon-button" aria-label="Next day" onClick={() => setSelectedDate(shiftDate(selectedDate, 1))}><FiChevronRight /></button>
            <span>{selectedDate === today ? "Today" : formatDay(selectedDate, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span>
          </div>
          <div className="habit-metrics">
            <MetricCard label="Scheduled today" value={daily?.counts.total || 0} icon={<FiActivity />} />
            <MetricCard label="Completed" value={daily?.counts.completed || 0} icon={<FiCheck />} tone="green" />
            <MetricCard label="Marked missed" value={daily?.counts.missed || 0} icon={<FiClock />} tone="orange" />
            <MetricCard label="Pending" value={daily?.counts.pending || 0} icon={<FiTarget />} />
          </div>
          <section className="habit-report-card habit-today-progress">
            <div className="habit-progress-copy"><div><span className="eyebrow">Your daily progress</span><h3>{daily?.percentage || 0}% complete</h3><p>{motivational}</p><small className="habit-streak-rule">Streaks skip unscheduled days; any pending or missed scheduled day breaks them.</small></div><strong>{streaks?.current || 0}<small> day streak</small></strong></div>
            <div className="habit-progress-track"><span style={{ width: percentage(daily?.percentage) }} /></div>
          </section>

          {section === "habits" && (
            <section className="habit-report-card">
              <div className="habit-card-title">
                <div><h3>Manage your habits</h3><p>Schedule, adjust, pause, or archive your routines.</p></div>
                <label className="habit-archived-toggle"><input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} /> Include archived</label>
              </div>
              {habits.length ? (
                <div className="habit-manage-list">
                  {habits.map((habit) => (
                    <article className={`habit-manage-card ${!habit.isActive ? "paused" : ""}`} key={habit._id}>
                      <div className="habit-icon"><FiTarget /></div>
                      <div className="habit-manage-copy">
                        <strong>{habit.name}{habit.archivedAt && <span className="habit-archived-badge">Archived</span>}</strong>
                        <span>{habit.category} · {habit.scheduleType === "daily" ? "Every day" : habit.scheduleType === "weekdays" ? "Weekdays" : habit.scheduledDays.map((day) => weekdays.find((item) => item.value === day)?.label).join(", ")}</span>
                        {habit.description && <p>{habit.description}</p>}
                      </div>
                      {!habit.archivedAt && <>
                        <label className="habit-active-switch" title={habit.isActive ? "Pause habit" : "Enable habit"}><input type="checkbox" checked={habit.isActive} onChange={() => toggleActive(habit)} /><span>{habit.isActive ? "On" : "Paused"}</span></label>
                        <button className="icon-button" aria-label={`Edit ${habit.name}`} onClick={() => setEditingHabit(habit)}><FiEdit2 /></button>
                        <button className="icon-button delete-action" aria-label={`Archive ${habit.name}`} onClick={() => archiveHabit(habit)}><FiTrash2 /></button>
                      </>}
                    </article>
                  ))}
                </div>
              ) : <div className="list-empty"><h3>No habits yet</h3><p>Add a habit to create a routine that feels right for you.</p><button className="button button-primary" onClick={() => setEditingHabit(null)}><FiPlus /> Add your first habit</button></div>}
            </section>
          )}

          <section className="habit-report-card">
            <div className="habit-card-title"><div><h3>{selectedDate === today ? "Today's checklist" : "Habit checklist"}</h3><p>Nothing is marked missed automatically. Update statuses whenever you need to.</p></div></div>
            {visibleHabits.length ? (
              <div className="habit-checklist">
                {visibleHabits.map((habit) => (
                  <article className={`habit-check-row status-${habit.status.toLowerCase()}`} key={habit._id}>
                    <button className={`habit-complete-check ${habit.status === "COMPLETED" ? "checked" : ""}`} disabled={busyHabit === habit._id || selectedDate > today} aria-label={`Mark ${habit.name} completed`} onClick={() => changeStatus(habit, habit.status === "COMPLETED" ? "PENDING" : "COMPLETED")}>
                      {habit.status === "COMPLETED" && <FiCheck />}
                    </button>
                    <div className="habit-check-copy">
                      <strong>{habit.name}</strong>
                      <span>{habit.category}{habit.preferredTime ? <> · <FiClock /> {habit.preferredTime}</> : ""}</span>
                    </div>
                    <span className={`habit-status-badge ${habit.status.toLowerCase()}`}>{habit.status.toLowerCase()}</span>
                    <select aria-label={`Set ${habit.name} status`} value={habit.status} disabled={busyHabit === habit._id || selectedDate > today} onChange={(event) => changeStatus(habit, event.target.value)}>
                      <option value="PENDING">Pending</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="MISSED">Missed</option>
                    </select>
                  </article>
                ))}
              </div>
            ) : (
              <div className="list-empty"><div className="empty-illustration"><FiTarget /></div><h3>No habits scheduled</h3><p>Take a breather—or add a habit on your Daily Habits page.</p>{section !== "habits" && <button className="button button-primary" onClick={() => onSectionChange("habits")}><FiPlus /> Explore habits</button>}</div>
            )}
          </section>
        </>
      )}
      {editingHabit !== undefined && <HabitForm habit={editingHabit} onClose={() => setEditingHabit(undefined)} onSaved={() => Promise.all([loadHabits(), loadDaily()])} timezone={timezone} notificationDefaults={notificationDefaults} />}
    </section>
  );
}

HabitTracker.propTypes = {
  section: PropTypes.oneOf(["dashboard", "habits", "weekly", "monthly", "calendar"]).isRequired,
  onSectionChange: PropTypes.func.isRequired,
  notificationDefaults: PropTypes.shape({
    defaultNotifyApp: PropTypes.bool.isRequired,
    defaultNotifyEmail: PropTypes.bool.isRequired
  }).isRequired
};

export default HabitTracker;
