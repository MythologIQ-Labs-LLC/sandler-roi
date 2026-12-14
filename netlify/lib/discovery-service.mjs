import {createHash} from "node:crypto";
import {validateIntake} from "../../src/intake-contract.mjs";
import {pilotConfig,validSession,sameOrigin,privateHeaders} from "./pilot-session.mjs";
export const CONSENT_VERSION="discovery-pilot/1";
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_BYTES=200000;
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...privateHeaders,"Content-Type":"application/json; charset=utf-8"}});
const error=(message,status)=>json({error:message},status);
export function discoveryMode(request,get){
 const mode=get("MARIN_DISCOVERY_MODE"),origin=get("MARIN_DISCOVERY_ORIGIN");
 if(!origin||new URL(request.url).origin!==origin)return "off";
 // Live acceptance remains intentionally disabled until retention, privacy and release approval.
 return mode==="preview"?"preview":"off";
}
async function readJSON(request){
 if(request.headers.get("content-type")?.split(";")[0]?.trim()!=="application/json"||!request.body)throw Error("Invalid request");
 const reader=request.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 let size=0,text="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw Error("Too large");}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
 finally{reader.releaseLock();}
 return JSON.parse(text);
}
function boundedText(v,max){return typeof v==="string"&&v.trim()&&v.trim().length<=max?v.trim():null;}
function cleanSubmission(body){
 if(!body||!ID.test(body.id??"")||body.consent!==true||body.consentVersion!==CONSENT_VERSION||body.synthetic!==true)throw Error("Consent or test mode missing");
 const name=boundedText(body.contactName,120),email=boundedText(body.contactEmail,254);
 if(!name||!email||!/^[^\s@]+@example\.(?:com|org|net)$/i.test(email))throw Error("Use synthetic contact information and an example.com, example.org or example.net address.");
 const intake=validateIntake(body.intake);
 if(intake.responses.customerName.status!=="provided")throw Error("Enter a sample business name.");
 if(!/^example\b/i.test(intake.responses.customerName.value))throw Error("Sample business names must start with Example.");
 intake.reviewed=false;
 return {id:body.id,contactName:name,contactEmail:email,intake,consentVersion:CONSENT_VERSION,synthetic:true};
}
export async function submit(request,get,storeFactory){
 if(request.method==="GET")return json({mode:discoveryMode(request,get),consentVersion:CONSENT_VERSION});
 if(request.method!=="POST")return error("This request is not allowed.",405);
 if(!sameOrigin(request))return error("This request could not be verified.",403);
 if(discoveryMode(request,get)!=="preview")return error("Online submission is not available. You can save your answers instead.",503);
 let clean;
 try{clean=cleanSubmission(await readJSON(request));}catch{return error("Check the sample business name, contact details and consent. Use fictional data only.",400);}
 const digest=createHash("sha256").update(JSON.stringify(clean)).digest("hex");
 const record={...clean,receivedAt:new Date().toISOString(),digest};
 try{
  const store=await storeFactory();
  const key="submission/"+clean.id;
  const saved=await store.setJSON(key,record,{onlyIfNew:true});
  if(!saved.modified){
   const existing=await store.get(key,{type:"json",consistency:"strong"});
   if(existing?.digest!==digest)return error("This submission could not be saved. Start a new submission or download your answers.",409);
  }
  return json({received:true,receipt:clean.id},saved.modified?201:200);
 }catch{return error("We could not save your answers. Please try again or download a copy.",503);}
}
export async function inbox(request,get,storeFactory){
 const url=new URL(request.url);
 if(!await validSession(pilotConfig(get),url.origin,request.headers.get("cookie")))return error("Sign in to review submissions.",401);
 if(discoveryMode(request,get)!=="preview")return error("The discovery inbox is not available yet.",503);
 if(!["GET","DELETE"].includes(request.method))return error("This request is not allowed.",405);
 if(request.method==="DELETE"&&!sameOrigin(request))return error("This request could not be verified.",403);
 const id=url.searchParams.get("id");
 if(id!==null&&!ID.test(id))return error("Invalid submission.",400);
 try{
  const store=await storeFactory();
  if(id){
   const key="submission/"+id,record=await store.get(key,{type:"json",consistency:"strong"});
   if(!record)return error("Submission not found.",404);
   if(request.method==="DELETE"){await store.delete(key);return json({deleted:true});}
   const {digest,...data}=record;return json({submission:data});
  }
  if(request.method!=="GET")return error("Choose a submission.",400);
  const offset=Number(url.searchParams.get("offset")??0);
  if(!Number.isSafeInteger(offset)||offset<0||offset%25!==0||offset>=1000)return error("Invalid page.",400);
  const keys=[];let truncated=false;
  for await(const page of store.list({prefix:"submission/",paginate:true})){
   for(const blob of page.blobs){if(keys.length>=1000){truncated=true;break;}if(ID.test(blob.key.slice("submission/".length)))keys.push(blob.key);}
   if(truncated)break;
  }
  keys.sort();
  const records=await Promise.all(keys.slice(offset,offset+25).map(key=>store.get(key,{type:"json",consistency:"strong"})));
  const submissions=records.filter(Boolean).map(r=>({id:r.id,receivedAt:r.receivedAt,business:r.intake.responses.customerName.value,contactName:r.contactName})).sort((a,b)=>b.receivedAt.localeCompare(a.receivedAt));
  return json({submissions,offset,hasMore:offset+25<keys.length,truncated,total:keys.length});
 }catch{return error("We could not load the inbox. Please try again.",503);}
}
