import {inspectPilotConfig,issueSession,sessionCookie,validSession,sameOrigin,privateHeaders} from "../lib/pilot-session.mjs";
import {verifyCredentials} from "../lib/pilot-password.mjs";
import {page,loginForm,redirect,credentials} from "../lib/pilot-http.mjs";
export const config={path:"/login",rateLimit:{action:"rate_limit",aggregateBy:["ip"],windowSize:60,windowLimit:8}};
export async function login(request,get){
 const {state,settings}=inspectPilotConfig(get),origin=new URL(request.url).origin;
 if(!settings){
   const message=state==="length"?"Advisor access is not configured: the saved password must contain 20 to 256 UTF-8 bytes.":"Advisor access is not configured: the password secret is unavailable to this deployment.";
   return page({title:"Advisor sign in",copy:message,form:loginForm,status:503});
 }
 if(request.method==="GET"||request.method==="HEAD"){
   if(await validSession(settings,origin,request.headers.get("cookie")))return redirect("/tools/");
   return page({title:"Welcome back.",copy:"Sign in to your private workspace.",form:loginForm});
 }
 if(request.method!=="POST")return new Response(null,{status:405,headers:{...privateHeaders,Allow:"GET, HEAD, POST"}});
 if(!sameOrigin(request))return page({title:"Sign in",copy:"This request could not be verified. Please try again.",status:403});
 try{
   const {username,password}=await credentials(request);
   if(await verifyCredentials(settings,username,password))return redirect("/tools/",sessionCookie(await issueSession(settings,origin)));
   return page({title:"Welcome back.",copy:"Your username or password was not correct. Please try again.",form:loginForm,status:401});
 }catch{return page({title:"Sign in",copy:"We could not complete your sign-in. Please try again.",form:loginForm,status:400});}
}
export default request=>login(request,name=>process.env[name]);
