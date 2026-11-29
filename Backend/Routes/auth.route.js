import express, { Router } from 'express';
import {signup,login,logout,update,currentUser,updatePreferences} from '../controllers/auth.controller.js'
import protectRoute from '../middleware/protectRoute.js'

const router = express.Router();

router.post("/signup",signup)

router.post("/login",login)

router.post("/logout",logout)

router.post("/update",update)
router.get("/me",protectRoute,currentUser)
router.patch("/preferences",protectRoute,updatePreferences)


export default router;