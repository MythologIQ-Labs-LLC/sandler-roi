import {INTAKE_SECTIONS,validateIntake} from "/src/intake-contract.mjs";
import {stageIntakeHandoff} from "/src/intake-handoff.mjs";
const $=id=>document.getElementById(id);
let offset=0,selected=null,busy=false;
const status=text=>{$("inbox-status").textContent=text;};
const api=async (query="",method="GET")=>{
 const response=await fetch("/api/discovery/inbox"+query,{method,credentials:"same-origin",cache:"no-store"});
 if(response.status===401){window.location.assign("/login");throw Error("Please sign in again.");}
 const body=await response.json();if(!response.ok)throw Error(body.error||"Unable to complete your request.");return body;
};
const text=(tag,value,cls)=>{const node=document.createElement(tag);node.textContent=value;if(cls)node.className=cls;return node;};
async function load(){
 if(busy)return;busy=true;status("Loading surveys…");$("refresh").disabled=true;$("previous").disabled=true;$("next-page").disabled=true;
 try{
 const result=await api("?offset="+offset),list=$("submissions");list.replaceChildren();
 for(const item of result.submissions){const b=text("button",item.business+" · "+item.contactName+" · "+new Date(item.receivedAt).toLocaleString(),"inbox-row");b.type="button";b.addEventListener("click",()=>review(item.id));list.append(b);}
 if(!result.submissions.length)list.append(text("p","No surveys on this page."));
 $("previous").disabled=offset===0;$("next-page").disabled=!result.hasMore;
 status(result.total+" submissions"+(result.truncated?" · preview listing limit reached.":" · select one to review."));
 }catch(e){status(e.message);}finally{busy=false;$("refresh").disabled=false;}
}
async function review(id){
 if(busy)return;busy=true;status("Loading answers…");selected=null;$("detail").hidden=true;
 try{
 const data=(await api("?id="+encodeURIComponent(id))).submission;
 data.intake=validateIntake(data.intake);selected=data;
 $("contact").textContent=data.contactName+" · "+data.contactEmail+" · "+new Date(data.receivedAt).toLocaleString();
 const target=$("answers");target.replaceChildren();
 for(const group of INTAKE_SECTIONS){
 target.append(text("h3",group.title));
 for(const [key,label] of group.questions){const a=data.intake.responses[key],row=text("div","","inbox-answer");row.append(text("strong",label),text("p",a.status==="unknown"?"Not supplied":String(a.value)+" "+a.unit),text("small",a.status==="reference"?"Published reference: "+a.source.title+" · "+a.source.url+" · "+a.source.population:a.status==="provided"?"Customer-reported":"Unknown"));target.append(row);}
 }
 target.append(text("h3","Additional observations"),text("p",data.intake.notes||"None"));
 $("detail").hidden=false;status("Answers ready for review.");$("detail-heading").scrollIntoView({block:"start"});
 }catch(e){status(e.message);}finally{busy=false;}
}
$("refresh").addEventListener("click",load);
$("previous").addEventListener("click",()=>{if(!busy){offset=Math.max(0,offset-25);load();}});
$("next-page").addEventListener("click",()=>{if(!busy){offset+=25;load();}});
$("create-case").addEventListener("click",()=>{if(!selected||busy)return;try{stageIntakeHandoff(sessionStorage,selected.intake);location.assign("/workbench.html?intakeHandoff=1");}catch(e){status(e.message);}});
$("download").addEventListener("click",()=>{if(!selected||busy)return;const url=URL.createObjectURL(new Blob([JSON.stringify(selected.intake,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download="marin-discovery-"+selected.id+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);});
$("delete").addEventListener("click",async()=>{if(!selected||busy||!confirm("Delete this saved submission? This cannot be undone."))return;busy=true;try{const result=await api("?id="+encodeURIComponent(selected.id),"DELETE");if(result.deleted!==true)throw Error("Deletion not confirmed.");selected=null;$("detail").hidden=true;$("answers").replaceChildren();$("contact").textContent="";status("Submission deleted.");offset=0;}catch(e){status(e.message);busy=false;return;}busy=false;await load();});
load();
