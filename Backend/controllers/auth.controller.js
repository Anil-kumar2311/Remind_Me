import User from "../models/user.model.js";
import bcrypt from "bcryptjs"
import { createWidgetToken } from "../utils/widgetToken.js";
import generateTokenAndSetCookie from "../utils/generateToken.js";

function getPreferences(user) {
    return {
        theme: user.preferences?.theme ?? "light",
        defaultNotifyApp: user.preferences?.defaultNotifyApp ?? true,
        defaultNotifyEmail: user.preferences?.defaultNotifyEmail ?? false
    };
}

export const signup = async (req,res) => {
    try{
        const {fullName, username, email, password, confirmpassword} = req.body ?? {};

            if(password !== confirmpassword){
                return res.status(400).json({error:"Password and confirm password do not match!!"})
            }
            const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
            if (typeof fullName !== "string" || !fullName.trim() || typeof username !== "string" || !username.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
                return res.status(400).json({error:"Enter your name, username, and a valid email address."})
            }
            const user = await User.findOne({$or: [{username: username.trim()}, {email: normalizedEmail}]})
            if(user){
                return res.status(400).json({error:"That username or email is already registered."})
                        }
            if (typeof password !== "string" || password.length < 6) {
                return res.status(400).json({error:"Password must be at least 6 characters."})
            }

            //Hash password
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(password,salt)

            const newUser = new User({
                fullName: fullName.trim(),
                username: username.trim(),
                email: normalizedEmail,
                password:hashedPassword,
            })
            if(newUser){
                generateTokenAndSetCookie(newUser._id, res);
                await newUser.save();
            res.status(201).json({
                _id: newUser._id,
                fullName: newUser.fullName,
                username: newUser.username,
                email: newUser.email,
                profilePic: newUser.profilePic,
                preferences: getPreferences(newUser)
            });
            }else{
                res.status(400).json({error:"Invaild user data"})
            }

    }catch(error){
        console.log("Error in signup controller",error.message)
        return res.status(500).json({error:"Internal server error"})
    }
}

export const login = async (req,res) => {
    try{
        const {username, password} = req.body ?? {};
        const identifier = typeof username === "string" ? username.trim() : "";
        if (!identifier || typeof password !== "string") {
            return res.status(400).json({error:"Enter your username or email and password."})
        }
        const user = await User.findOne({$or: [{username: identifier}, {email: identifier.toLowerCase()}]})
        const isPasswordCorrect = await bcrypt.compare(password, user?.password || "")

        if(!user || !isPasswordCorrect ){
            return res.status(404).json({error:"Invalid Username or password"})
        }

        generateTokenAndSetCookie(user._id, res);

        res.status(200).json({
            _id: user._id,
            fullName: user.fullName,
            username: user.username,
            email: user.email,
            profilePic: user.profilePic,
            preferences: getPreferences(user)
        })
    }
    catch(error){
        console.log("Error in login controller",error.message)
        return res.status(500).json({error:"Internal server error"})
    }
}

export const widgetLogin = async (req, res) => {
    try {
        const { username, password } = req.body ?? {};
        const identifier = typeof username === "string" ? username.trim() : "";
        if (!identifier || typeof password !== "string") {
            return res.status(400).json({ error: "Enter your username or email and password." });
        }

        const user = await User.findOne({
            $or: [{ username: identifier }, { email: identifier.toLowerCase() }]
        });
        const passwordIsCorrect = await bcrypt.compare(password, user?.password || "");
        if (!user || !passwordIsCorrect) {
            return res.status(401).json({ error: "Invalid username or password." });
        }

        return res.json({ token: createWidgetToken(user._id, process.env.JWT_SECRET) });
    } catch (error) {
        console.error("Error signing in the to-do widget:", error.message);
        return res.status(500).json({ error: "Could not sign in the to-do widget." });
    }
};

export const currentUser = async (req, res) => {
    return res.json({
        _id: req.user._id,
        fullName: req.user.fullName,
        username: req.user.username,
        email: req.user.email,
        profilePic: req.user.profilePic,
        preferences: getPreferences(req.user)
    });
}

export const updatePreferences = async (req, res) => {
    const body = req.body ?? {};
    const updates = {};

    if (Object.hasOwn(body, "theme")) {
        if (body.theme !== "light" && body.theme !== "dark") {
            return res.status(400).json({ error: "Choose a supported theme." });
        }
        updates["preferences.theme"] = body.theme;
    }
    if (Object.hasOwn(body, "defaultNotifyApp")) {
        if (typeof body.defaultNotifyApp !== "boolean") {
            return res.status(400).json({ error: "App notification default must be enabled or disabled." });
        }
        updates["preferences.defaultNotifyApp"] = body.defaultNotifyApp;
    }
    if (Object.hasOwn(body, "defaultNotifyEmail")) {
        if (typeof body.defaultNotifyEmail !== "boolean") {
            return res.status(400).json({ error: "Email notification default must be enabled or disabled." });
        }
        updates["preferences.defaultNotifyEmail"] = body.defaultNotifyEmail;
    }
    if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: "Choose a preference to update." });
    }

    try {
        const user = await User.findByIdAndUpdate(
            req.user._id,
            { $set: updates },
            { new: true, runValidators: true }
        );
        if (!user) return res.status(404).json({ error: "User not found." });
        return res.json({ preferences: getPreferences(user) });
    } catch (error) {
        console.error("Error updating user preferences:", error.message);
        return res.status(500).json({ error: "Could not save your settings." });
    }
};

export const logout = (req,res) => {
    try{
        res.cookie("jwt","",{maxAge : 0})
        res.status(200).json({message: "Logged out succesfully"})
    }catch(error){
        console.log("Error in logout controller",error.message)
        return res.status(500).json({error:"Internal server error"})
    }
}

export const update = async (req,res) => {
    const { fullName, password, profilePic } = req.body;
    const userId = req.user.id;
  
    try {
      // Update the user's profile in the database
      const updatedUser = await User.findByIdAndUpdate(
        userId,
        { fullName, password, profilePic },
        { new: true } // Return the updated document
      );
  
      res.status(200).json(updatedUser);
    } catch (error) {
      res.status(500).json({ message: "Failed to update profile", error });
    }
}