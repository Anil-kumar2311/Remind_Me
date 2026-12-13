import express from "express";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import path from 'path'

import authRoutes from './Routes/auth.route.js'
import entryRoutes from './Routes/entry.route.js'
import notificationRoutes from './Routes/notification.route.js'
import habitRoutes from './Routes/habit.route.js'
import analyticsRoutes from './Routes/analytics.route.js'
import widgetRoutes from './Routes/widget.route.js'

import connectToMongoDB from "./db/connectToMongoDB.js";
import { app, server } from "./socket/socket.js";
import { startReminderScheduler } from "./services/reminderScheduler.js";

dotenv.config();

const __dirname = path.resolve();

const PORT = process.env.PORT || 5000;

app.use(express.json())
app.use(cookieParser())

app.use('/api/auth',authRoutes)
app.use('/api/entries',entryRoutes)
app.use('/api/notifications',notificationRoutes)
app.use('/api/habits', habitRoutes)
app.use('/api/analytics', analyticsRoutes)
app.use('/api/widget', widgetRoutes)

app.use(express.static(path.join(__dirname, "/Frontend/dist")));

app.get("*", (req, res) => {
	res.sendFile(path.join(__dirname, "Frontend", "dist", "index.html"));
});

server.listen(PORT, async ()=> {
    try {
        await connectToMongoDB();
        startReminderScheduler();
        console.log(`Server running on port ${PORT}`)
    } catch (error) {
        console.error("Server could not connect to MongoDB:", error.message);
        process.exitCode = 1;
        server.close();
    }
})