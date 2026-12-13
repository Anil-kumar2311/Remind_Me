import express from "express";
import { listWidgetTodos } from "../controllers/widget.controller.js";
import protectRoute from "../middleware/protectRoute.js";
import protectWidgetToken from "../middleware/protectWidgetToken.js";

const router = express.Router();

router.get("/todos", protectWidgetToken, listWidgetTodos);
router.get("/web-todos", protectRoute, listWidgetTodos);

export default router;
