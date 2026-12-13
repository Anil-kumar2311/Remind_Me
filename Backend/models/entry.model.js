import mongoose from "mongoose";

const entrySchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    kind: {
        type: String,
        enum: ["reminder", "todo"],
        required: true
    },
    title: {
        type: String,
        required: true,
        trim: true,
        maxlength: 160
    },
    notes: {
        type: String,
        trim: true,
        maxlength: 1000,
        default: ""
    },
    dueAt: {
        type: Date,
        default: null
    },
    recurrence: {
        type: String,
        enum: ["none", "hourly", "daily", "weekly", "monthly", "yearly"],
        default: "none"
    },
    recurrenceDay: {
        type: Number,
        min: 1,
        max: 31,
        default: null
    },
    recurrenceMonth: {
        type: Number,
        min: 0,
        max: 11,
        default: null
    },
    notifyApp: {
        type: Boolean,
        default: true
    },
    notifyEmail: {
        type: Boolean,
        default: false
    },
    completed: {
        type: Boolean,
        default: false
    },
    appNotifiedFor: {
        type: Date,
        default: null
    },
    emailNotifiedFor: {
        type: Date,
        default: null
    }
}, { timestamps: true });

entrySchema.index({ dueAt: 1, completed: 1 });

const Entry = mongoose.model("Entry", entrySchema);

export default Entry;
