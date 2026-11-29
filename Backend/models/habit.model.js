import mongoose from "mongoose";

const scheduleVersionSchema = new mongoose.Schema({
    effectiveFrom: { type: String, required: true },
    scheduleType: { type: String, enum: ["daily", "weekdays", "custom"], required: true },
    scheduledDays: { type: [Number], default: [] },
    startDate: { type: String, required: true },
    endDate: { type: String, default: null }
}, { _id: false });

const activityVersionSchema = new mongoose.Schema({
    effectiveFrom: { type: String, required: true },
    isActive: { type: Boolean, required: true }
}, { _id: false });

const habitSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000, default: "" },
    category: { type: String, trim: true, maxlength: 60, default: "Other" },
    scheduleType: { type: String, enum: ["daily", "weekdays", "custom"], default: "daily" },
    scheduledDays: { type: [Number], default: [] },
    preferredTime: { type: String, default: "" },
    remindBeforeMinutes: { type: Number, enum: [0, 5, 10, 15, 30, 60], default: 10 },
    timezone: { type: String, default: "UTC" },
    startDate: { type: String, required: true },
    endDate: { type: String, default: null },
    scheduleHistory: { type: [scheduleVersionSchema], default: [] },
    activityHistory: { type: [activityVersionSchema], default: [] },
    reminderEnabled: { type: Boolean, default: false },
    notifyApp: { type: Boolean, default: true },
    notifyEmail: { type: Boolean, default: false },
    reminderSentFor: { type: String, default: null },
    isActive: { type: Boolean, default: true },
    archivedAt: { type: String, default: null }
}, { timestamps: true });

habitSchema.index({ userId: 1, isActive: 1, startDate: 1 });
habitSchema.index({ isActive: 1, reminderEnabled: 1, preferredTime: 1 });

const Habit = mongoose.model("Habit", habitSchema);

export default Habit;
