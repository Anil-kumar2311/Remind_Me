import Entry from "../models/entry.model.js";

export async function listWidgetTodos(req, res) {
    const userId = req.widgetUserId ?? req.user?._id;
    if (!userId) {
        return res.status(401).json({ error: "Sign in to view your to-dos." });
    }

    try {
        const todos = await Entry.find({
            userId,
            kind: "todo",
            completed: false
        })
            .sort({ dueAt: 1, createdAt: -1 })
            .limit(5)
            .select("title dueAt")
            .lean();
        return res.json(todos);
    } catch (error) {
        console.error("Error loading widget to-dos:", error.message);
        return res.status(500).json({ error: "Could not load your to-dos." });
    }
}
