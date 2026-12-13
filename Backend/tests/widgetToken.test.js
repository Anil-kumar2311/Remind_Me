import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { createWidgetToken, verifyWidgetToken } from "../utils/widgetToken.js";
import protectRoute from "../middleware/protectRoute.js";

const secret = "test-widget-token-secret";

test("widget token is limited to its intended audience and to-do read scope", () => {
    const token = createWidgetToken("user-123", secret);

    assert.equal(verifyWidgetToken(token, secret), "user-123");
    assert.equal(verifyWidgetToken(jwt.sign({ userId: "user-123" }, secret), secret), null);
});

test("widget token verification rejects another audience and expired tokens", () => {
    const otherAudience = jwt.sign(
        { userId: "user-123", scope: "todos:read" },
        secret,
        { audience: "another-client" }
    );
    const expired = jwt.sign(
        { userId: "user-123", scope: "todos:read" },
        secret,
        { audience: "remind-me-todo-widget", expiresIn: -1 }
    );

    assert.equal(verifyWidgetToken(otherAudience, secret), null);
    assert.equal(verifyWidgetToken(expired, secret), null);
    assert.equal(verifyWidgetToken("not-a-token", secret), null);
});

test("widget token cannot be used as a full web-app session cookie", async () => {
    const token = createWidgetToken("user-123", secret);
    const previousSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = secret;
    const response = {
        statusCode: null,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };

    try {
        await protectRoute(
            { cookies: { jwt: token } },
            response,
            () => assert.fail("Widget token must not pass web authentication.")
        );
    } finally {
        if (previousSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = previousSecret;
    }

    assert.equal(response.statusCode, 401);
});
