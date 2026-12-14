// One high-entropy shared secret, held only in Netlify's Functions secret store.
// Compare fixed-width, length-prefixed bytes in constant time. No password hash
// is stored or computed here; session signing is domain-separated in pilot-session.
import {timingSafeEqual} from "node:crypto";
export const PILOT_USERNAME="advisor-preview";
function encode(value){
 const raw=Buffer.from(value,"utf8");
 if(raw.length>256)return null;
 const fixed=Buffer.alloc(258);
 fixed.writeUInt16BE(raw.length,0);
 raw.copy(fixed,2);
 return fixed;
}
export function verifyCredentials(config,username,password){
 if(!config||typeof password!=="string"||typeof config.password!=="string")return false;
 const expected=encode(config.password),provided=encode(password);
 if(!expected||!provided)return false;
 const passwordMatches=timingSafeEqual(expected,provided);
 return username===PILOT_USERNAME&&passwordMatches;
}
