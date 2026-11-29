import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
fullName : {
    type :String,
    required :true
},
username :{
    type :String,
    required :true,
    unique: true
},
email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true
},
password :{
    type :String,
    required :true,
    minlength : 6
},
gender :{
    type :String,
    required :false,
    enum : ["male","female"]
},
profilePic:{
    type :String,
    default :""
},
pushSubscriptions: {
    type: [{
        endpoint: { type: String, required: true },
        keys: {
            p256dh: { type: String, required: true },
            auth: { type: String, required: true }
        }
    }],
    default: []
},
preferences: {
    theme: {
        type: String,
        enum: ["light", "dark"],
        default: "light"
    },
    defaultNotifyApp: {
        type: Boolean,
        default: true
    },
    defaultNotifyEmail: {
        type: Boolean,
        default: false
    }
}
}, {timestamps : true})

userSchema.index({ email: 1 }, {
    unique: true,
    partialFilterExpression: { email: { $type: "string" } }
});

const User = mongoose.model("User",userSchema)

export default User;