import express from "express";
import {
    createEntry,
    deleteEntry,
    listEntries,
    snoozeEntry,
    updateEntry
} from "../controllers/entry.controller.js";
import protectRoute from "../middleware/protectRoute.js";

const router = express.Router();

router.use(protectRoute);
router.get("/", listEntries);
router.post("/", createEntry);
router.post("/:id/snooze", snoozeEntry);
router.patch("/:id", updateEntry);
router.delete("/:id", deleteEntry);

export default router;
