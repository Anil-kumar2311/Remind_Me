import express from "express";
import {
    getDeliveryStatus,
    getPublicKey,
    saveSubscription,
    sendTestNotification
} from "../controllers/notification.controller.js";
import protectRoute from "../middleware/protectRoute.js";

const router = express.Router();

router.get("/status", getDeliveryStatus);
router.get("/public-key", getPublicKey);
router.post("/subscribe", protectRoute, saveSubscription);
router.post("/test", protectRoute, sendTestNotification);

export default router;
