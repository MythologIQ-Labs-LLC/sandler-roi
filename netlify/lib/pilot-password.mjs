// Single-advisor pilot only: password is a high-entropy server secret, not a user database.
import {timingSafeEqual,createHash} from "node:crypto";
export function verifyCredentials(config,password){
 if(!config||typeof password!=="string"||Buffer.byteLength(password)>256)return false;
 const digest=value=>createHash("sha256").update(value).digest();
 return timingSafeEqual(digest(config.password),digest(password));
}
