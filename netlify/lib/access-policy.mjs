// Server-only policy, supplied with identity from a trusted, live provider adapter.
export function authorize({identity,action,origin,expectedOrigin,now=Date.now()}){
 const fail=(status,reason)=>({allowed:false,status,reason});
 if(!identity||identity.verified!==true||!identity.userId||identity.sessionActive!==true||!Number.isFinite(identity.expiresAt)||identity.expiresAt<=now)return fail(401,"Sign in again.");
 if(identity.accountStatus!=="active"||!["client","admin"].includes(identity.role))return fail(403,"Your account does not have access.");
 if(action==="workspace")return {allowed:true,status:200};
 if(!["admin:list","admin:invite","admin:suspend","admin:recover"].includes(action))return fail(403,"This action is not allowed.");
 if(identity.role!=="admin"||identity.aal!=="aal2"||!Number.isFinite(identity.mfaAt)||identity.mfaAt>now||now-identity.mfaAt>900000)return fail(403,"Verify your administrator session.");
 if(action!=="admin:list"&&(!expectedOrigin||origin!==expectedOrigin))return fail(403,"This request is not allowed.");
 return {allowed:true,status:200};
}
export function maySuspend(actor,target){return Boolean(actor?.role==="admin"&&target?.userId&&actor.userId!==target.userId&&target.role==="client");}
