import jwt from "jsonwebtoken"
import User from "../models/user.model.js";
import { WIDGET_TOKEN_AUDIENCE } from "../utils/widgetToken.js";

const protectRoute = async (req,res,next) =>{
 try{
    const token =  req.cookies.jwt;

    if(!token){
        return res.status(401).json({error:"Unauthorized: No token provided"})
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET)

    if(!decoded){
        return res.status(401).json({error:"Unauthorized: No token provided"})
    }
    if (decoded.aud === WIDGET_TOKEN_AUDIENCE) {
        return res.status(401).json({ error: "This token cannot be used for web app access." });
    }
    const user = await User.findById(decoded.userId).select("-password");

    if(!user){
        return res.status(404).json({error:"User not found"})
    }
    req.user = user;

    next();

 }catch(error){
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
        return res.status(401).json({error:"Unauthorized: Invalid or expired token"});
    }
    console.log("Error in protectRoute middleware",error.message)
    return res.status(500).json({error:"Internal server error"})
 }
}

export default protectRoute;