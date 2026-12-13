import jwt from "jsonwebtoken";

export const WIDGET_TOKEN_AUDIENCE = "remind-me-todo-widget";
const WIDGET_SCOPE = "todos:read";

export function createWidgetToken(userId, secret) {
    return jwt.sign(
        { userId: userId.toString(), scope: WIDGET_SCOPE },
        secret,
        { expiresIn: "15d", audience: WIDGET_TOKEN_AUDIENCE }
    );
}

export function verifyWidgetToken(token, secret) {
    let payload;
    try {
        payload = jwt.verify(token, secret, { audience: WIDGET_TOKEN_AUDIENCE });
    } catch (error) {
        if (error instanceof jwt.JsonWebTokenError) return null;
        throw error;
    }

    if (
        typeof payload !== "object" ||
        !payload ||
        payload.scope !== WIDGET_SCOPE ||
        typeof payload.userId !== "string"
    ) {
        return null;
    }
    return payload.userId;
}
