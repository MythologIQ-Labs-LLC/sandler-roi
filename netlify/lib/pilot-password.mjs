import {scrypt as derive,randomBytes,timingSafeEqual,createHash} from "node:crypto";
import {promisify} from "node:util";
const scrypt=promisify(derive),opts={N:131072,r:8,p:1,maxmem:192*1024*1024};
export async function makePasswordHash(password){
 if(typeof password!=="string"||Buffer.byteLength(password)<16||Buffer.byteLength(password)>256)throw Error("Use a password of 16–256 bytes.");
 const salt=randomBytes(16);
 const hash=await scrypt(password,salt,32,opts);
 return "scrypt$"+salt.toString("hex")+"$"+hash.toString("hex");
}
export async function verifyCredentials(config,username,password){
 if(!config||typeof username!=="string"||typeof password!=="string"||Buffer.byteLength(username)>400||Buffer.byteLength(password)>256)return false;
 const [,salt,digest]=config.hash.split("$");
 const actual=await scrypt(password,Buffer.from(salt,"hex"),32,opts);
 const hashName=name=>createHash("sha256").update(name).digest();
 const userMatches=timingSafeEqual(hashName(config.username),hashName(username));
 const passwordMatches=timingSafeEqual(Buffer.from(digest,"hex"),actual);
 return userMatches&&passwordMatches;
}
