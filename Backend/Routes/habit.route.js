import express from "express";
import {
    archiveHabit,
    createHabit,
    getAnalytics,
    getDaily,
    getHabit,
    getHabitPerformance,
    getHabits,
    getHistory,
    getStreakAnalytics,
    updateCompletion,
    updateHabit
} from "../controllers/habit.controller.js";
import protectRoute from "../middleware/protectRoute.js";

const router = express.Router();

router.use(protectRoute);
router.get("/", getHabits);
router.post("/", createHabit);
router.get("/daily", getDaily);
router.get("/history", getHistory);
router.get("/analytics/streaks", getStreakAnalytics);
router.get("/analytics/habit-performance", getHabitPerformance);
router.get("/analytics/:period", getAnalytics);
router.get("/:id", getHabit);
router.post("/:id/completion", updateCompletion);
router.put("/:id/completion", updateCompletion);
router.put("/:id", updateHabit);
router.delete("/:id", archiveHabit);

export default router;
