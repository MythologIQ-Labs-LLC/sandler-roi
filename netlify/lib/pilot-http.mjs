import {privateHeaders} from "./pilot-session.mjs";
const csp="default-src 'none'; style-src 'self'; img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'";
export function page({title,copy,form="",status=200}){
 // All callers pass constant authored strings, never credential or query values.
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Marin Sales Advisory VIP | '+title+'</title><link rel="stylesheet" href="/src/marin-entry.css"><link rel="stylesheet" href="/src/marin-executive.css"><link rel="stylesheet" href="/src/pilot-login.css"></head><body class="marin-entry"><main class="pilot-shell"><section class="pilot-welcome"><div class="pilot-brand">MARIN<small>SALES ADVISORY · VIP</small></div><h1>A stronger business case for sales growth.</h1><p>Your private advisory workspace.</p></section><section class="pilot-access"><p class="access-label">ADVISOR ACCESS</p><h2>'+title+'</h2><p role="status">'+copy+'</p>'+form+'<a class="pilot-back" href="/">Back to welcome</a></section></main></body></html>';
 return new Response(html,{status,headers:{...privateHeaders,"Referrer-Policy":"same-origin","Content-Type":"text/html; charset=utf-8","Content-Security-Policy":csp}});
}
export const loginForm='<form method="post" action="/login"><label for="username">Username</label><input id="username" name="username" autocomplete="username" required maxlength="100"><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required maxlength="256"><button type="submit">Sign in</button></form>';
export const logoutForm='<form method="post" action="/logout"><button type="submit">Sign out</button></form>';
export function redirect(location,cookie){return new Response(null,{status:303,headers:{...privateHeaders,Location:location,...(cookie?{"Set-Cookie":cookie}:{})}});}
export async function credentials(request){
 if(!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")||!request.body)throw Error("Invalid request");
 const reader=request.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let size=0,body="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();throw Error("Request too large");}body+=decoder.decode(value,{stream:true});}body+=decoder.decode();}
 finally{reader.releaseLock();}
 const p=new URLSearchParams(body);if(p.getAll("username").length!==1||p.getAll("password").length!==1)throw Error("Invalid fields");
 return {username:p.get("username"),password:p.get("password")};
}
