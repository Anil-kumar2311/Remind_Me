import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import toast, { Toaster } from "react-hot-toast";
import {
  FiBell,
  FiBarChart2,
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiChevronDown,
  FiClock,
  FiCloud,
  FiList,
  FiHome,
  FiLogOut,
  FiMail,
  FiMoon,
  FiPlus,
  FiRepeat,
  FiSettings,
  FiSun,
  FiTrash2,
  FiTarget,
  FiX
} from "react-icons/fi";
import { useTheme } from "./context/ThemeContext";
import "./App.css";

const HabitTracker = lazy(() => import("./HabitTracker"));

const entryPropType = PropTypes.shape({
  _id: PropTypes.string,
  title: PropTypes.string.isRequired,
  notes: PropTypes.string,
  dueAt: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]),
  recurrence: PropTypes.oneOf(["none", "hourly", "daily", "weekly", "monthly", "yearly"]),
  notifyApp: PropTypes.bool,
  notifyEmail: PropTypes.bool,
  completed: PropTypes.bool
});

const emptyForm = (kind, preferences) => ({
  title: "",
  notes: "",
  dueAt: "",
  recurrence: "none",
  notifyApp: kind === "reminder" && preferences.defaultNotifyApp,
  notifyEmail: kind === "reminder" && preferences.defaultNotifyEmail
});

async function readApiResponse(response) {
  const body = await response.text();
  if (!body) {
    if (!response.ok) {
      throw new Error("The Remind Me API is unavailable. Start it with `npm run server` and check that MongoDB is running.");
    }
    return {};
  }
  try {
    return JSON.parse(body);
  } catch {
    if (response.status >= 500) {
      throw new Error("The Remind Me API is unavailable. Start it with `npm run server` and check that MongoDB is running.");
    }
    throw new Error("The server returned an invalid response.");
  }
}

function toDateTimeInput(value) {
  if (!value) return "";
  const date = new Date(value);
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function formatDate(value) {
  if (!value) return "No due date";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

function isOverdue(value) {
  return value && new Date(value).getTime() < Date.now();
}

function toBase64UrlBytes(value) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(window.atob(base64), (character) => character.charCodeAt(0));
}

function Brand() {
  return (
    <a className="brand" href="/" aria-label="Remind Me home">
      <span className="brand-mark"><img src="/icon-192.png" alt="" /></span>
      <span>remind<span className="brand-accent">me</span></span>
    </a>
  );
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("signup");
  const [loading, setLoading] = useState(false);
  const [fields, setFields] = useState({
    fullName: "",
    username: "",
    email: "",
    password: "",
    confirmPassword: ""
  });

  const update = (key, value) => setFields((current) => ({ ...current, [key]: value }));

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    try {
      const isSignup = mode === "signup";
      const response = await fetch(`/api/auth/${isSignup ? "signup" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(isSignup
          ? {
              fullName: fields.fullName,
              username: fields.username,
              email: fields.email,
              password: fields.password,
              confirmpassword: fields.confirmPassword
            }
          : { username: fields.username, password: fields.password })
      });
      const data = await readApiResponse(response);
      if (!response.ok) throw new Error(data.error || "Could not sign in.");
      onAuthenticated(data);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-intro">
        <Brand />
        <div className="auth-copy">
          <span className="eyebrow">A little more room to breathe</span>
          <h1>Remember what matters. Leave the rest to us.</h1>
          <p>Keep your routines, important dates, and next steps together — on every device.</p>
          <div className="auth-feature"><FiCheckCircle /> Monthly bills and yearly milestones</div>
          <div className="auth-feature"><FiCloud /> Your list, in sync across devices</div>
          <div className="auth-feature"><FiMail /> A gentle nudge by app or email</div>
        </div>
        <span className="auth-footnote">A calmer way to keep life moving.</span>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <span className="eyebrow">{mode === "signup" ? "Your fresh start" : "Welcome back"}</span>
          <h2>{mode === "signup" ? "Create your space" : "Good to see you"}</h2>
          <p className="muted">{mode === "signup" ? "One account keeps everything in sync." : "Sign in to pick up right where you left off."}</p>
          <form onSubmit={handleSubmit} className="auth-form">
            {mode === "signup" && (
              <label>
                Your name
                <input required autoComplete="name" value={fields.fullName} onChange={(event) => update("fullName", event.target.value)} placeholder="Alex Morgan" />
              </label>
            )}
            <label>
              Username
              <input required autoComplete="username" value={fields.username} onChange={(event) => update("username", event.target.value)} placeholder={mode === "signup" ? "Choose a username" : "Your username or email"} />
            </label>
            {mode === "signup" && (
              <label>
                Email address
                <input required type="email" autoComplete="email" value={fields.email} onChange={(event) => update("email", event.target.value)} placeholder="you@example.com" />
                <span className="field-hint">Used only for the email reminders you choose.</span>
              </label>
            )}
            <label>
              Password
              <input required type="password" minLength={6} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={fields.password} onChange={(event) => update("password", event.target.value)} placeholder="At least 6 characters" />
            </label>
            {mode === "signup" && (
              <label>
                Confirm password
                <input required type="password" minLength={6} autoComplete="new-password" value={fields.confirmPassword} onChange={(event) => update("confirmPassword", event.target.value)} placeholder="Type it once more" />
              </label>
            )}
            <button className="button button-primary auth-submit" disabled={loading}>
              {loading ? "Please wait..." : mode === "signup" ? "Create account" : "Sign in"}
              {!loading && <FiChevronDown className="button-arrow" />}
            </button>
          </form>
          <p className="auth-switch">
            {mode === "signup" ? "Already have an account?" : "New to Remind Me?"}{" "}
            <button onClick={() => setMode(mode === "signup" ? "login" : "signup")}>
              {mode === "signup" ? "Sign in" : "Create an account"}
            </button>
          </p>
        </div>
      </section>
    </main>
  );
}

AuthScreen.propTypes = {
  onAuthenticated: PropTypes.func.isRequired
};

function EntryForm({ kind, entry, onClose, onSave, preferences }) {
  const [form, setForm] = useState(() => entry
    ? {
        title: entry.title,
        notes: entry.notes || "",
        dueAt: toDateTimeInput(entry.dueAt),
        recurrence: entry.recurrence || "none",
        notifyApp: entry.notifyApp,
        notifyEmail: entry.notifyEmail
      }
    : emptyForm(kind, preferences));
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await onSave({
        ...form,
        kind,
        dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : null
      }, entry?._id);
      onClose();
    } catch {
      // The parent displays the request error.
    } finally {
      setSaving(false);
    }
  }

  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const canNotify = Boolean(form.dueAt);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="entry-modal" role="dialog" aria-modal="true" aria-labelledby="entry-title">
        <div className="modal-heading">
          <div>
            <span className="eyebrow">{entry ? "Make it yours" : "A note to future you"}</span>
            <h2 id="entry-title">{entry ? "Edit item" : kind === "reminder" ? "New reminder" : "New to-do"}</h2>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close"><FiX /></button>
        </div>
        <form onSubmit={submit} className="entry-form">
          <label>
            What do you need to remember?
            <input autoFocus required maxLength={160} value={form.title} onChange={(event) => set("title", event.target.value)} placeholder={kind === "reminder" ? "e.g. Pay the car loan" : "e.g. Pick up the parcel"} />
          </label>
          <label>
            A few details <span className="optional-label">Optional</span>
            <textarea maxLength={1000} rows={3} value={form.notes} onChange={(event) => set("notes", event.target.value)} placeholder="Add a helpful note..." />
          </label>
          <label>
            <span>{kind === "reminder" ? "Remind me on" : "Due date"}</span>
            <input type="datetime-local" value={form.dueAt} onChange={(event) => set("dueAt", event.target.value)} />
            {kind === "todo" && <span className="field-hint">Leave blank if this to-do has no deadline.</span>}
          </label>
          {kind === "reminder" && (
            <label>
              Repeat
              <select value={form.recurrence} onChange={(event) => set("recurrence", event.target.value)}>
                <option value="none">Does not repeat</option>
                <option value="hourly">Every hour</option>
                <option value="daily">Every day</option>
                <option value="weekly">Every week</option>
                <option value="monthly">Every month</option>
                <option value="yearly">Every year</option>
              </select>
            </label>
          )}
          <div className={`delivery-options ${!canNotify ? "delivery-disabled" : ""}`}>
            <span className="delivery-title">How should we remind you?</span>
            <label className="toggle-row">
              <span><FiBell /> App notification</span>
              <input type="checkbox" disabled={!canNotify} checked={form.notifyApp} onChange={(event) => set("notifyApp", event.target.checked)} />
            </label>
            <label className="toggle-row">
              <span><FiMail /> Email <small>to your account email</small></span>
              <input type="checkbox" disabled={!canNotify} checked={form.notifyEmail} onChange={(event) => set("notifyEmail", event.target.checked)} />
            </label>
            {!canNotify && <span className="field-hint">Add a due date to enable reminders.</span>}
          </div>
          <div className="modal-actions">
            <button type="button" className="button button-quiet" onClick={onClose}>Cancel</button>
            <button className="button button-primary" disabled={saving}>{saving ? "Saving..." : entry ? "Save changes" : "Save item"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

EntryForm.propTypes = {
  kind: PropTypes.oneOf(["reminder", "todo"]).isRequired,
  entry: PropTypes.oneOfType([entryPropType, PropTypes.oneOf([null])]),
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  preferences: PropTypes.shape({
    defaultNotifyApp: PropTypes.bool.isRequired,
    defaultNotifyEmail: PropTypes.bool.isRequired
  }).isRequired
};

function EntryCard({ entry, kind, onEdit, onDelete, onToggle }) {
  const done = entry.completed;
  return (
    <article className={`entry-card ${done ? "entry-completed" : ""}`}>
      {kind === "todo" && (
        <button className={`entry-check ${done ? "checked" : ""}`} onClick={() => onToggle(entry)} aria-label={done ? "Mark as not done" : "Mark as done"}>
          {done && <FiCheck />}
        </button>
      )}
      <div className="entry-content">
        <div className="entry-title-row">
          <h3>{entry.title}</h3>
          {entry.recurrence !== "none" && <span className="repeat-badge"><FiRepeat /> {entry.recurrence}</span>}
        </div>
        {entry.notes && <p className="entry-notes">{entry.notes}</p>}
        <div className="entry-meta">
          {entry.dueAt && (
            <span className={isOverdue(entry.dueAt) && !done ? "meta-overdue" : ""}>
              {kind === "todo" ? <FiClock /> : <FiCalendar />} {formatDate(entry.dueAt)}
            </span>
          )}
          {entry.notifyEmail && <span title="Email reminder enabled"><FiMail /> Email</span>}
          {entry.notifyApp && entry.dueAt && <span title="App notification enabled"><FiBell /> App</span>}
          {!entry.dueAt && <span className="meta-no-date">Whenever you&apos;re ready</span>}
        </div>
      </div>
      <div className="entry-actions">
        <button className="icon-button" onClick={() => onEdit(entry)} aria-label={`Edit ${entry.title}`}><FiList /></button>
        <button className="icon-button delete-action" onClick={() => onDelete(entry)} aria-label={`Delete ${entry.title}`}><FiTrash2 /></button>
      </div>
    </article>
  );
}

EntryCard.propTypes = {
  entry: entryPropType.isRequired,
  kind: PropTypes.oneOf(["reminder", "todo"]).isRequired,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onToggle: PropTypes.func.isRequired
};

function Dashboard({ user, onUserUpdated, onSetTheme, onLogout, installPrompt, onInstallPromptConsumed }) {
  const [view, setView] = useState("dashboard");
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalEntry, setModalEntry] = useState(undefined);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [emailConfigured, setEmailConfigured] = useState(null);
  const [savingPreference, setSavingPreference] = useState(null);
  const preferences = {
    theme: "light",
    defaultNotifyApp: true,
    defaultNotifyEmail: false,
    ...user.preferences
  };
  const kind = view === "todo" ? "todo" : "reminder";

  const loadEntries = useCallback(async () => {
    const response = await fetch(`/api/entries?kind=${kind}`, { credentials: "same-origin" });
    const data = await readApiResponse(response);
    if (!response.ok) throw new Error(data.error || "Could not load your items.");
    return data;
  }, [kind]);

  useEffect(() => {
    let active = true;
    const refresh = () => loadEntries()
        .then((data) => active && setEntries(data))
        .catch((error) => toast.error(error.message));
    setLoading(true);
    refresh().finally(() => active && setLoading(false));
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [loadEntries]);

  useEffect(() => {
    let live = true;
    fetch("/api/notifications/status")
      .then(readApiResponse)
      .then((data) => {
        if (live) setEmailConfigured(data.emailConfigured);
      })
      .catch((error) => toast.error(error.message));
    return () => { live = false; };
  }, []);

  useEffect(() => {
    let live = true;
    async function checkSubscription() {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) return;
      const response = await fetch("/api/notifications/subscribe", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription)
      });
      const data = await readApiResponse(response);
      if (!response.ok) throw new Error(data.error || "Could not sync app notifications.");
      if (live) setPushEnabled(true);
    }
    checkSubscription().catch((error) => toast.error(error.message));
    return () => { live = false; };
  }, []);

  const upcoming = useMemo(
    () => entries.filter((entry) => !entry.completed && entry.dueAt && !isOverdue(entry.dueAt)).length,
    [entries]
  );
  const completed = useMemo(() => entries.filter((entry) => entry.completed).length, [entries]);

  async function saveEntry(values, id) {
    const response = await fetch(id ? `/api/entries/${id}` : "/api/entries", {
      method: id ? "PATCH" : "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values)
    });
    const data = response.status === 204 ? null : await readApiResponse(response);
    if (!response.ok) {
      toast.error(data?.error || "Could not save this item.");
      throw new Error(data?.error || "Could not save this item.");
    }
    setEntries(await loadEntries());
    toast.success(id ? "Changes saved." : kind === "reminder" ? "Reminder saved." : "To-do added.");
  }

  async function savePreference(name, value) {
    const previousValue = name === "theme" ? preferences.theme : preferences[name];
    setSavingPreference(name);
    if (name === "theme") onSetTheme(value);
    try {
      const response = await fetch("/api/auth/preferences", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [name]: value })
      });
      const data = await readApiResponse(response);
      if (!response.ok) throw new Error(data.error || "Could not save your settings.");
      onUserUpdated({
        ...user,
        preferences: { ...preferences, ...data.preferences }
      });
      toast.success("Setting saved.");
    } catch (error) {
      if (name === "theme") onSetTheme(previousValue);
      toast.error(error.message);
    } finally {
      setSavingPreference(null);
    }
  }

  async function updateEntry(entry, changes) {
    try {
      const response = await fetch(`/api/entries/${entry._id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes)
      });
      const data = await readApiResponse(response);
      if (!response.ok) throw new Error(data.error || "Could not update this item.");
      setEntries(await loadEntries());
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function deleteEntry(entry) {
    if (!window.confirm(`Delete "${entry.title}"?`)) return;
    try {
      const response = await fetch(`/api/entries/${entry._id}`, {
        method: "DELETE",
        credentials: "same-origin"
      });
      if (!response.ok) {
        const data = await readApiResponse(response);
        throw new Error(data.error || "Could not delete this item.");
      }
      setEntries((current) => current.filter((item) => item._id !== entry._id));
      toast.success("Item deleted.");
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function enablePush() {
    setPushBusy(true);
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        throw new Error("App notifications are not supported in this browser.");
      }
      const keyResponse = await fetch("/api/notifications/public-key");
      const keyData = await readApiResponse(keyResponse);
      if (!keyResponse.ok) throw new Error(keyData.error || "App notifications are not configured.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Allow notifications in your browser settings to enable app alerts.");
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: toBase64UrlBytes(keyData.publicKey)
      });
      const response = await fetch("/api/notifications/subscribe", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription)
      });
      const data = await readApiResponse(response);
      if (!response.ok) throw new Error(data.error || "Could not enable app notifications.");
      setPushEnabled(true);
      toast.success(data.message);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setPushBusy(false);
    }
  }

  async function sendTestNotification() {
    setPushBusy(true);
    try {
      const response = await fetch("/api/notifications/test", {
        method: "POST",
        credentials: "same-origin"
      });
      const data = await readApiResponse(response);
      if (!response.ok) throw new Error(data.error || "Could not send a test notification.");
      toast.success(data.message);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setPushBusy(false);
    }
  }

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    onInstallPromptConsumed();
  }

  const unfinished = entries.filter((entry) => !entry.completed);
  const completedEntries = entries.filter((entry) => entry.completed);
  const habitSection = view === "calendar" ? "monthly" : view;
  const habitViews = ["dashboard", "habits", "weekly", "monthly", "calendar"].includes(view);

  return (
    <div className="app-shell">
      <header className="topbar">
        <Brand />
        <div className="topbar-right">
          <span className="sync-status"><FiCloud /> Synced</span>
          {installPrompt && <button className="button button-install" onClick={installApp}>Install app</button>}
          <button className={`button ${pushEnabled ? "button-enabled" : "button-quiet"}`} onClick={enablePush} disabled={pushBusy || pushEnabled}>
            <FiBell /> {pushEnabled ? "Notifications on" : pushBusy ? "Enabling..." : "Enable alerts"}
          </button>
          {pushEnabled && <button className="button button-quiet test-alert-button" onClick={sendTestNotification} disabled={pushBusy}>Test alert</button>}
          <div className="user-menu">
            <img className="avatar-app-icon" src="/icon-192.png" alt="Remind Me app icon" />
            <span className="user-name">{user.fullName || user.username}</span>
            <button className="icon-button logout-button" aria-label="Sign out" title="Sign out" onClick={onLogout}><FiLogOut /></button>
          </div>
        </div>
      </header>

      <main className="dashboard">
        <section className="welcome-row">
          <div>
            <span className="eyebrow">{new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date())}</span>
            <h1>Good things, <span>{user.fullName?.split(" ")[0] || user.username}.</span></h1>
            <p className="muted">A little less to keep in your head today.</p>
          </div>
          <div className="summary-card">
            <div className="summary-icon"><FiCalendar /></div>
            <div><strong>{upcoming}</strong><span>upcoming {kind === "reminder" ? "reminders" : "to-dos"}</span></div>
          </div>
        </section>

        <section className="workspace">
          <aside className="sidebar">
            <span className="sidebar-label">YOUR SPACE</span>
            <button className={`nav-item ${view === "dashboard" ? "active" : ""}`} onClick={() => setView("dashboard")}>
              <FiHome /><span>Dashboard</span>
            </button>
            <button className={`nav-item ${view === "reminder" ? "active" : ""}`} onClick={() => setView("reminder")}>
              <FiBell /><span>My Reminders</span><span className="nav-count">{kind === "reminder" ? entries.length : ""}</span>
            </button>
            <button className={`nav-item ${view === "todo" ? "active" : ""}`} onClick={() => setView("todo")}>
              <FiList /><span>To-do list</span><span className="nav-count">{kind === "todo" ? entries.length : ""}</span>
            </button>
            <button className={`nav-item ${view === "habits" ? "active" : ""}`} onClick={() => setView("habits")}>
              <FiTarget /><span>Daily Habits</span>
            </button>
            <button className={`nav-item ${view === "calendar" ? "active" : ""}`} onClick={() => setView("calendar")}>
              <FiCalendar /><span>Calendar</span>
            </button>
            <button className={`nav-item ${view === "weekly" ? "active" : ""}`} onClick={() => setView("weekly")}>
              <FiBarChart2 /><span>Weekly Reports</span>
            </button>
            <button className={`nav-item ${view === "monthly" ? "active" : ""}`} onClick={() => setView("monthly")}>
              <FiBarChart2 /><span>Monthly Reports</span>
            </button>
            <button className={`nav-item ${view === "settings" ? "active" : ""}`} onClick={() => setView("settings")}>
              <FiSettings /><span>Settings</span>
            </button>
            <div className="sidebar-tip">
              <div className="tip-mark"><FiRepeat /></div>
              <strong>Make it a routine</strong>
              <p>Set a reminder to repeat monthly or yearly. We’ll keep it coming back.</p>
            </div>
            <div className={`email-note ${emailConfigured === false ? "email-note-warning" : ""}`}>
              <FiMail />
              <span>
                {emailConfigured === false
                  ? "Email reminders are paused. Configure SMTP on the server to send them."
                  : emailConfigured
                    ? <>Email alerts go to <strong>{user.email}</strong></>
                    : "Checking email delivery setup..."}
              </span>
            </div>
          </aside>

          <section className="list-panel">
            {habitViews ? (
              <Suspense fallback={<div className="list-empty"><span className="loader" />Loading your habit workspace...</div>}>
                <HabitTracker section={habitSection} onSectionChange={setView} notificationDefaults={preferences} />
              </Suspense>
            ) : view === "settings" ? (
              <div className="settings-view">
                <div className="list-heading settings-heading">
                  <div>
                    <span className="eyebrow">Make it feel like yours</span>
                    <h2>Settings</h2>
                    <p>Choose your appearance and the default delivery options for new reminders.</p>
                  </div>
                </div>
                <section className="settings-card" aria-labelledby="appearance-heading">
                  <div className="settings-card-heading">
                    <div className="settings-icon"><FiMoon /></div>
                    <div>
                      <h3 id="appearance-heading">Appearance</h3>
                      <p>Choose a light or dark look for Remind Me.</p>
                    </div>
                  </div>
                  <label className="settings-toggle">
                    <span><strong>{preferences.theme === "dark" ? "Dark theme" : "Light theme"}</strong><small>Use the {preferences.theme} color theme.</small></span>
                    <input
                      type="checkbox"
                      checked={preferences.theme === "dark"}
                      disabled={Boolean(savingPreference)}
                      onChange={(event) => savePreference("theme", event.target.checked ? "dark" : "light")}
                      aria-label="Enable dark theme"
                    />
                    {preferences.theme === "dark" ? <FiMoon /> : <FiSun />}
                  </label>
                </section>
                <section className="settings-card" aria-labelledby="delivery-heading">
                  <div className="settings-card-heading">
                    <div className="settings-icon"><FiBell /></div>
                    <div>
                      <h3 id="delivery-heading">New reminder defaults</h3>
                      <p>These are preselected when you create a reminder. You can still change them on each reminder.</p>
                    </div>
                  </div>
                  <label className="settings-toggle">
                    <span><strong>App notifications</strong><small>App alerts require notifications to be enabled in this browser.</small></span>
                    <input
                      type="checkbox"
                      checked={preferences.defaultNotifyApp}
                      disabled={Boolean(savingPreference)}
                      onChange={(event) => savePreference("defaultNotifyApp", event.target.checked)}
                    />
                  </label>
                  <label className="settings-toggle">
                    <span><strong>Email reminders</strong><small>Sent to {user.email || "your account email"} when email delivery is configured.</small></span>
                    <input
                      type="checkbox"
                      checked={preferences.defaultNotifyEmail}
                      disabled={Boolean(savingPreference)}
                      onChange={(event) => savePreference("defaultNotifyEmail", event.target.checked)}
                    />
                  </label>
                </section>
              </div>
            ) : (
              <>
            <div className="list-heading">
              <div>
                <span className="eyebrow">{kind === "reminder" ? "Keep the important things close" : "One step at a time"}</span>
                <h2>{kind === "reminder" ? "Your reminders" : "Your to-do list"}</h2>
                <p>{kind === "reminder" ? "The dates and routines you don't want to miss." : "Small steps count. Add a due date and reminder whenever you need one."}</p>
              </div>
              <button className="button button-primary add-button" onClick={() => setModalEntry(null)}><FiPlus /> Add {kind === "reminder" ? "reminder" : "to-do"}</button>
            </div>

            <div className="list-toolbar">
              <span>{unfinished.length} {unfinished.length === 1 ? "item" : "items"} to go</span>
              {completed > 0 && <span className="completed-label"><FiCheckCircle /> {completed} completed</span>}
            </div>

            {loading ? (
              <div className="list-empty"><span className="loader" />Loading your {kind === "reminder" ? "reminders" : "to-dos"}...</div>
            ) : unfinished.length === 0 ? (
              <div className="list-empty">
                <div className="empty-illustration">{kind === "reminder" ? <FiBell /> : <FiCheckCircle />}</div>
                <h3>{kind === "reminder" ? "Nothing on the calendar yet" : "A fresh, clear list"}</h3>
                <p>{kind === "reminder" ? "Add a one-time or repeating reminder and let your future self relax." : "Add a to-do to get started. You can add a reminder if it needs a deadline."}</p>
                <button className="button button-primary" onClick={() => setModalEntry(null)}><FiPlus /> Add your first {kind === "reminder" ? "reminder" : "to-do"}</button>
              </div>
            ) : (
              <div className="entry-list">
                {unfinished.map((entry) => (
                  <EntryCard key={entry._id} entry={entry} kind={kind} onEdit={setModalEntry} onDelete={deleteEntry} onToggle={(item) => updateEntry(item, { completed: true })} />
                ))}
              </div>
            )}

            {completedEntries.length > 0 && !loading && (
              <details className="completed-section">
                <summary><FiCheckCircle /> Completed <span>{completedEntries.length}</span></summary>
                <div className="entry-list">
                  {completedEntries.map((entry) => (
                    <EntryCard key={entry._id} entry={entry} kind={kind} onEdit={setModalEntry} onDelete={deleteEntry} onToggle={(item) => updateEntry(item, { completed: false })} />
                  ))}
                </div>
              </details>
            )}
              </>
            )}
          </section>
        </section>
        <footer className="dashboard-footer">Made for the things that matter to you.</footer>
      </main>
      {modalEntry !== undefined && <EntryForm kind={kind} entry={modalEntry} onClose={() => setModalEntry(undefined)} onSave={saveEntry} preferences={preferences} />}
    </div>
  );
}

Dashboard.propTypes = {
  user: PropTypes.shape({
    fullName: PropTypes.string,
    username: PropTypes.string.isRequired,
    email: PropTypes.string,
    preferences: PropTypes.shape({
      theme: PropTypes.oneOf(["light", "dark"]),
      defaultNotifyApp: PropTypes.bool,
      defaultNotifyEmail: PropTypes.bool
    })
  }).isRequired,
  onUserUpdated: PropTypes.func.isRequired,
  onSetTheme: PropTypes.func.isRequired,
  onLogout: PropTypes.func.isRequired,
  installPrompt: PropTypes.object,
  onInstallPromptConsumed: PropTypes.func.isRequired
};

function App() {
  const { setTheme } = useTheme();
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then(async (response) => {
        if (response.status === 401 || response.status === 404) return null;
        const data = await readApiResponse(response);
        if (!response.ok) throw new Error(data.error || "Could not check your session.");
        return data;
      })
      .then((data) => {
        if (!active) return;
        if (data?.preferences?.theme) setTheme(data.preferences.theme);
        setUser(data);
      })
      .catch((error) => toast.error(error.message))
      .finally(() => { if (active) setCheckingSession(false); });
    return () => { active = false; };
  }, [setTheme]);

  useEffect(() => {
    const onInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onInstallPrompt);
  }, []);

  async function logout() {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      if (!response.ok) throw new Error("Could not sign out.");
      setUser(null);
    } catch (error) {
      toast.error(error.message);
    }
  }

  function authenticate(data) {
    if (data.preferences?.theme) setTheme(data.preferences.theme);
    setUser(data);
  }

  if (checkingSession) {
    return <><div className="full-page-loading"><span className="loader" />Getting your space ready...</div><Toaster position="top-center" /></>;
  }
  return <>{user ? <Dashboard user={user} onUserUpdated={setUser} onSetTheme={setTheme} onLogout={logout} installPrompt={installPrompt} onInstallPromptConsumed={() => setInstallPrompt(null)} /> : <AuthScreen onAuthenticated={authenticate} />}<Toaster position="top-center" toastOptions={{ duration: 3500 }} /></>;
}

export default App;
