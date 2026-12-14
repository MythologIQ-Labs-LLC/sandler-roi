// Single-advisor pilot only: password is a high-entropy server secret, not a user database.
import {timingSafeEqual,createHash} from "node:crypto";
export const PILOT_USERNAME="advisor-preview";
export function verifyCredentials(config,username,password){
 if(!config||typeof password!=="string"||Buffer.byteLength(password)>256)return false;
 const digest=value=>createHash("sha256").update(value).digest();
 const passwordMatches=timingSafeEqual(digest(config.password),digest(password));
 return username===PILOT_USERNAME&&passwordMatches;
}
