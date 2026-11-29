import express from "express";
import {
    getAnalytics,
    getDailyAnalytics,
    getHabitPerformance,
    getStreakAnalytics
} from "../controllers/habit.controller.js";
import protectRoute from "../middleware/protectRoute.js";

const router = express.Router();

router.use(protectRoute);
router.get("/daily", getDailyAnalytics);
router.get("/weekly", (req, res) => {
    req.params.period = "weekly";
    return getAnalytics(req, res);
});
router.get("/monthly", (req, res) => {
    req.params.period = "monthly";
    return getAnalytics(req, res);
});
router.get("/streaks", getStreakAnalytics);
router.get("/habit-performance", getHabitPerformance);

export default router;
