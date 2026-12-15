// Shared Node/Edge session primitives; no client-side import.
const enc=new TextEncoder();
export const COOKIE="__Host-marin-session";
export const SESSION_SECONDS=7200;
// Non-sensitive configuration state only. Never expose or log the secret or its length.
export function inspectPilotConfig(get){
 const password=get("MARIN_ADMIN_PASSWORD");
 if(typeof password!=="string"||password.length===0)return {state:"missing",settings:null};
 const bytes=enc.encode(password).length;
 if(bytes<20||bytes>256)return {state:"length",settings:null};
 return {state:"ready",settings:{password}};
}
export function pilotConfig(get){return inspectPilotConfig(get).settings;}
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
const unhex=s=>Uint8Array.from(s.match(/../g)||[],v=>parseInt(v,16));
async function key(config){
 const material=await crypto.subtle.importKey("raw",enc.encode(config.password),"HKDF",false,["deriveKey"]);
 return crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:enc.encode("marin-vip-pilot"),info:enc.encode("session-signing/v2")},material,{name:"HMAC",hash:"SHA-256",length:256},false,["sign","verify"]);
}
function message(config,origin,token){return enc.encode(JSON.stringify(["marin-pilot/v2",origin,token]));}
export async function issueSession(config,origin,now=Date.now()){
 if(!config)throw Error("Configuration unavailable");
 const iat=Math.floor(now/1000),nonce=hex(crypto.getRandomValues(new Uint8Array(16)));
 const body=["v2",iat,iat+SESSION_SECONDS,nonce].join(".");
 return body+"."+hex(new Uint8Array(await crypto.subtle.sign("HMAC",await key(config),message(config,origin,body))));
}
export async function validSession(config,origin,cookieHeader,now=Date.now()){
 if(!config||typeof cookieHeader!=="string")return false;
 const cookies=cookieHeader.split(";").map(s=>s.trim()).filter(s=>s.startsWith(COOKIE+"="));
 if(cookies.length!==1)return false;
 const token=cookies[0].slice(COOKIE.length+1);
 if(!/^v2\.\d{1,12}\.\d{1,12}\.[0-9a-f]{32}\.[0-9a-f]{64}$/.test(token))return false;
 const [version,issued,expires,nonce,sig]=token.split(".");
 const at=Math.floor(now/1000),iat=Number(issued),exp=Number(expires);
 if(iat>at||exp<=at||exp-iat!==SESSION_SECONDS)return false;
 return crypto.subtle.verify("HMAC",await key(config),unhex(sig),message(config,origin,[version,issued,expires,nonce].join(".")));
}
export const sessionCookie=token=>COOKIE+"="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+SESSION_SECONDS;
export const clearSessionCookie=()=>COOKIE+"=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0";
export function sameOrigin(request){return request.headers.get("origin")===new URL(request.url).origin;}
const publicPaths=new Set(["/","/index.html","/survey","/survey/","/survey/index.html","/survey/survey.css","/survey/survey.mjs","/src/intake-contract.mjs","/src/intake-handoff.mjs","/src/marin-entry.css","/src/marin-executive.css","/src/pilot-login.css","/favicon.ico","/robots.txt"]);
export function publicRequest(method,path){
 if(path==="/api/discovery/submit")return ["GET","POST"].includes(method);
 if(path==="/login"||path==="/logout")return ["GET","HEAD","POST"].includes(method);
 return ["GET","HEAD"].includes(method)&&publicPaths.has(path);
}
export const privateHeaders={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"};
