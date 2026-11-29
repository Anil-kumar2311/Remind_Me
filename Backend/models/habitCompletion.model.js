import mongoose from "mongoose";

const habitCompletionSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    habitId: { type: mongoose.Schema.Types.ObjectId, ref: "Habit", required: true },
    date: { type: String, required: true },
    status: { type: String, enum: ["COMPLETED", "MISSED", "PENDING"], required: true },
    completedAt: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 500, default: "" }
}, { timestamps: true });

habitCompletionSchema.index({ userId: 1, habitId: 1, date: 1 }, { unique: true });
habitCompletionSchema.index({ userId: 1, date: 1 });

const HabitCompletion = mongoose.model("HabitCompletion", habitCompletionSchema);

export default HabitCompletion;
