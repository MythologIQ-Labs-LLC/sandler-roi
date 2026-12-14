import {pilotConfig,validSession,sameOrigin,clearSessionCookie,privateHeaders} from "../lib/pilot-session.mjs";
import {page,logoutForm,redirect} from "../lib/pilot-http.mjs";
export const config={path:"/logout"};
export async function logout(request,get){
 if(request.method==="GET"||request.method==="HEAD"){
   if(!await validSession(pilotConfig(get),new URL(request.url).origin,request.headers.get("cookie")))return redirect("/login");
   return page({title:"Sign out?",copy:"Save your work first. This will close your private session.",form:logoutForm});
 }
 if(request.method!=="POST")return new Response(null,{status:405,headers:{...privateHeaders,Allow:"GET, HEAD, POST"}});
 if(!sameOrigin(request))return new Response("Request not allowed",{status:403,headers:privateHeaders});
 return redirect("/",clearSessionCookie());
}
export default request=>logout(request,name=>Netlify.env.get(name));
