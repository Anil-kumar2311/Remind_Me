import { verifyWidgetToken } from "../utils/widgetToken.js";

export default function protectWidgetToken(req, res, next) {
    const authorization = req.get("authorization") || "";
    const match = /^Bearer\s+(.+)$/i.exec(authorization);
    if (!match) {
        return res.status(401).json({ error: "Sign in to connect the to-do widget." });
    }

    const userId = verifyWidgetToken(match[1], process.env.JWT_SECRET);
    if (!userId) {
        return res.status(401).json({ error: "The widget sign-in expired. Sign in again." });
    }

    req.widgetUserId = userId;
    return next();
}
