import {publicRequest,inspectPilotConfig,validSession,privateHeaders} from "../lib/pilot-session.mjs";
export const config={path:"/*",onError:"fail"};
export async function gate(request,context,get){
 const url=new URL(request.url);
 if(publicRequest(request.method,url.pathname))return context.next();
 const {state,settings}=inspectPilotConfig(get);
 if(!settings)return new Response(state==="length"?"Advisor access is not configured: the saved password must contain 20 to 256 UTF-8 bytes.":"Advisor access is not configured: the password secret is unavailable to this deployment.",{status:503,headers:privateHeaders});
 if(!await validSession(settings,url.origin,request.headers.get("cookie"))){
   const pageRequest=["GET","HEAD"].includes(request.method)&&request.headers.get("accept")?.includes("text/html");
   return new Response(pageRequest?null:"Sign-in required",{status:pageRequest?303:401,headers:{...privateHeaders,...(pageRequest?{Location:"/login"}:{})}});
 }
 const response=await context.next(),headers=new Headers(response.headers);
 for(const [name,value] of Object.entries(privateHeaders))headers.set(name,value);
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
export default (request,context)=>gate(request,context,name=>Netlify.env.get(name));
