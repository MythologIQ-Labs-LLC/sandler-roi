import {spawn,spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {login} from '../netlify/functions/pilot-login.mjs';
import {logout} from '../netlify/functions/pilot-logout.mjs';
import {gate} from '../netlify/edge-functions/pilot-gate.js';
import {mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const output=resolve(root,'browser-evidence');
await mkdir(output,{recursive:true});
const candidates=[process.env.CHROME_BIN,'google-chrome','google-chrome-stable','chromium','chromium-browser'].filter(Boolean);
const chrome=candidates.find(name=>spawnSync(name,['--version'],{encoding:'utf8',timeout:3000}).status===0);
assert.ok(chrome,'Chrome or Chromium is required for real-browser acceptance');
const profile=await mkdtemp(join(tmpdir(),'sandler-browser-'));
const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'4174'},stdio:'ignore'});
const browser=spawn(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage',
 '--disable-gpu','--no-first-run','--no-default-browser-check',
 '--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',
 '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let ws,releaseServer;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,description,attempts=120){
 let last;
 for(let i=0;i<attempts;i++){
  try{const value=await fn();if(value)return value} catch(e){last=e}
  await sleep(100);
 }
 throw new Error('Timed out: '+description+(last?' ('+last.message+')':''));
}
try{
 await until(async()=>{const r=await fetch('http://127.0.0.1:4174/');return r.status===200},'preview server startup');
 const port=await until(async()=>{
  const d=await readFile(join(profile,'DevToolsActivePort'),'utf8');
  const p=Number(d.split('\n')[0]);return Number.isInteger(p)&&p>0?p:null;
 },'Chrome remote debugging startup');
 const page=await until(async()=>{
  const r=await fetch('http://127.0.0.1:'+port+'/json/list');
  const data=await r.json();return data.find(item=>item.type==='page'&&item.webSocketDebuggerUrl);
 },'Chrome page CDP endpoint');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{
  ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});
 });
 let seq=0;
 const pending=new Map(),exceptions=[];
 ws.addEventListener('message',event=>{
  const data=JSON.parse(String(event.data));
  if(data.method==='Runtime.exceptionThrown')exceptions.push(data.params?.exceptionDetails?.text||'Runtime exception');
  if(!data.id)return;
  const p=pending.get(data.id);if(!p)return;pending.delete(data.id);
  if(data.error)p.reject(new Error(data.error.message));else p.resolve(data.result);
 });
 function command(method,params={}){
  return new Promise((resolve,reject)=>{
   const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));
  });
 }
 async function evaluate(expression){
  const data=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(data.exceptionDetails)throw new Error(data.exceptionDetails.text||'Evaluation failed');
  return data.result?.value;
 }
 const visibleStage=()=>evaluate('(()=>{'+
  'const shown=sel=>{const el=document.querySelector(sel);return !!el&&el.getClientRects().length>0};'+
  'return {baseline:shown(".baseline-stage"),modelBehavior:shown("#model-behavior"),'+
  'review:shown(".validation-stage"),presentBehavior:shown("#present-behavior"),'+
  'scenario:shown("[data-scenario]"),benefit:shown("#benefit"),roi:shown("#roi"),'+
  'comparison:shown(".compare-stage"),'+
  'modelText:document.querySelector("#model-behavior")?.textContent||"",'+
  'winReveal:document.querySelector("#present-behavior")?.textContent||"",'+
  'gross:document.querySelector("#benefit")?.textContent||"",'+
  'paybackNote:document.querySelector("#payback-horizon-note")?.textContent||"",'+
  'overlap:document.querySelector("#present-driver-summary")?.textContent||"",'+
  'paybackRows:[...document.querySelectorAll("#scenario-table tr")].map(r=>r.lastElementChild?.textContent||""),'+
  'rows:document.querySelectorAll("#scenario-table tr").length,'+
  'firstMainVisible:[...document.querySelector(".main").children].find(el=>el.getClientRects().length>0)?.className||"",'+
  'revealTop:Math.round(document.querySelector(".reveal-stage").getBoundingClientRect().top),'+
  'pipelineExpanded:document.querySelector(".optional-analysis")?.open||false};})()');
 const customerLabels=()=>evaluate('(()=>{'+
  'const text=id=>document.getElementById(id)?.textContent||"";'+
  'return {heading:text("baseline-title"),budget:text("budget-title"),'+
  'intro:text("step-title"),performance:text("performance-title"),'+
  'model:text("model-ownership-title"),review:text("review-title"),'+
  'reveal:text("reveal-heading"),pitch:text("pitch-title"),'+
  'source:text("prospect-title"),evidence:text("baseline-confidence"),'+
  'customer:document.getElementById("field-prospect")?.value||"",'+
  'visibleCopy:document.body.innerText,'+
  'scenarioName:document.getElementById("scenario-table")?.getAttribute("aria-label")};})()');
 const sample=()=>evaluate('(()=>{'+
  'const panels=[...document.querySelectorAll("[data-discover-panel]")];'+
  'const visible=panels.filter(p=>!p.hidden&&getComputedStyle(p).display!=="none"&&p.getBoundingClientRect().height>0);'+
  'const nav=document.querySelector(".discover-switcher");'+
  'const shell=document.querySelector(".shell");'+
  'return {ready:document.readyState,stage:document.body.dataset.stage,'+
  'visiblePanels:visible.map(x=>x.dataset.discoverPanel),'+
  'hiddenPanels:panels.filter(x=>x.hidden).length,'+
  'activeTab:document.querySelector("[role=tab][aria-selected=true]")?.dataset.discoverTab,'+
  'tabColumns:getComputedStyle(nav).gridTemplateColumns.split(" ").filter(Boolean).length,'+
  'viewport:innerHeight,width:innerWidth,docHeight:document.documentElement.scrollHeight,'+
  'docWidth:document.documentElement.scrollWidth,'+
  'shellHeight:Math.round(shell.getBoundingClientRect().height),'+
  'panelHeight:Math.round(document.querySelector(".side").getBoundingClientRect().height),'+
  'tabbarInsideEditor:document.querySelector(".side").contains(document.querySelector(".discover-tabbar")),'+
  'panelNeedsScroll:(()=>{const p=document.querySelector("[data-discover-panel]:not([hidden])");return p.scrollHeight>p.clientHeight+2})(),'+
  'editorTop:Math.round(document.getElementById("field-prospect").getBoundingClientRect().top),'+
  'sideWidth:Math.round(document.querySelector(".side").getBoundingClientRect().width),'+
  'mainWidth:Math.round(document.querySelector(".main").getBoundingClientRect().width),'+
  'mainCards:[...document.querySelector(".main").children].map(el=>({stage:el.dataset.workbenchStep||"",h:Math.round(el.getBoundingClientRect().height),display:getComputedStyle(el).display})),'+
  'header:Math.round(document.querySelector(".top").getBoundingClientRect().height),'+
  'journeyHeight:Math.round(document.querySelector(".journey").getBoundingClientRect().height),'+
  'timeline:(()=>{const root=document.getElementById("journey-timeline");'+
  'const outer=root.getBoundingClientRect();const line=getComputedStyle(root,"::before");'+
  'return {stage:root.dataset.current,connectorPx:parseFloat(line.height),'+
  'lineStart:outer.left+parseFloat(line.left),lineEnd:outer.left+parseFloat(line.left)+parseFloat(line.width),'+
  'points:[...root.querySelectorAll(".journey-step")].map(el=>{'+
  'const node=el.querySelector(".journey-node").getBoundingClientRect();const hit=el.getBoundingClientRect();'+
  'return {key:el.dataset.workbenchNav,state:el.dataset.timelineState,'+
  'center:node.left+node.width/2,y:node.top+node.height/2,'+
  'hitHeight:Math.round(hit.height),current:el.getAttribute("aria-current")};})};})(),'+
  'introHeight:Math.round(document.querySelector(".stage-intro").getBoundingClientRect().height),'+
  'tabbarHeight:Math.round(document.querySelector(".discover-tabbar").getBoundingClientRect().height),'+
  'navVisible:getComputedStyle(document.querySelector(".journey")).display!=="none"};})()');
 await command('Page.enable');await command('Runtime.enable');
 await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await command('Page.navigate',{url:'http://127.0.0.1:4174/workbench.html?devFeedback=1'});
 await until(async()=>await evaluate('document.body.dataset.stage==="discover"&&document.getElementById("cost")?.textContent==="$79,200"')===true,
  'ROI Workbench app initialization');
 // Validate the approved palette in the actual rendered workbench, not a mockup.
 const palette=await evaluate('(()=>{const css=s=>getComputedStyle(document.querySelector(s));return {header:css(".top").backgroundImage,headerText:css(".top .brand-product").color,canvas:css("body").backgroundColor,card:css(".baseline-stage").backgroundColor,tile:css(".baseline-point").backgroundImage,input:css("#field-prospect").backgroundColor,selected:css("[role=tab][aria-selected=true]").backgroundImage,shadow:css(".baseline-stage").boxShadow,primary:css("#present").backgroundImage}})()');
 assert.match(palette.header,/rgb\(6, 43, 58\)/,'Marine toolbar gradient');
 assert.equal(palette.headerText,'rgb(255, 250, 240)');
 assert.notEqual(palette.canvas,palette.card,'Canvas and card must be visually distinct');
 assert.notEqual(palette.card,palette.input,'Editable controls must be distinct from card surfaces');
 assert.match(palette.tile,/rgb\(223, 232, 235\)/,'Cool inset KPI tile');
 assert.match(palette.selected,/rgb\(239, 210, 143\)/,'Champagne active tab');
 assert.notEqual(palette.shadow,'none','Cards must have depth');
 assert.match(palette.primary,/rgb\(230, 183, 92\)/,'Gold presentation action');
 console.log('Marine & Champagne appearance:',JSON.stringify(palette));
 let measurements=await sample();
 console.log('Desktop Discover initial:',JSON.stringify(measurements));
 const initialVisibility=await visibleStage();
 assert.equal(initialVisibility.baseline,true,'Discover must show buyer baseline');
 for(const key of ['scenario','roi','benefit','comparison','presentBehavior']){
  assert.equal(initialVisibility[key],false,'Premature financial reveal in Discover: '+key);
 }

 const initialShot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'discover-desktop.png'),Buffer.from(initialShot.data,'base64'));
 assert.deepEqual(measurements.visiblePanels,['engagement'],'Only Engagement may occupy layout space');
 assert.equal(measurements.tabbarInsideEditor,true,'Discover tabs must sit inside the editable pane');
 assert.equal(measurements.panelNeedsScroll,false,'Engagement panel should not scroll on 1440x900 desktop');
 assert.ok(measurements.editorTop<=370,'Editable prospect input still pushed down the screen: '+measurements.editorTop);
 assert.ok(measurements.sideWidth>measurements.mainWidth,'Editing surface must be wider than KPI summary');
 assert.ok(measurements.header<=68,'Header is still too tall: '+measurements.header);
 assert.ok(measurements.journeyHeight<=46,'Four-point timeline is too tall: '+measurements.journeyHeight);
 assert.equal(measurements.timeline.connectorPx,2,'Timeline connector must be a thin line');
 assert.equal(measurements.timeline.points.length,4);
 assert.equal(measurements.timeline.stage,"discover");
 assert.deepEqual(measurements.timeline.points.map(p=>p.state),
   ["current","upcoming","upcoming","upcoming"]);
 assert.ok(measurements.timeline.points.every(p=>p.hitHeight>=40),
   'Small markers still require full-size interaction hit targets');
 assert.ok(measurements.timeline.points.every(p=>Math.abs(p.y-(measurements.timeline.points[0].y))<=1),
   'Four stage markers must align on one literal timeline');
 for(let i=1;i<4;i++)assert.ok(measurements.timeline.points[i].center>measurements.timeline.points[i-1].center,
   'Stage markers must progress left to right');
 assert.equal(measurements.hiddenPanels,3,'Three tabs must be hidden in DOM');
 assert.equal(measurements.tabColumns,4,'Four Discover tabs must form a single row');
 assert.ok(measurements.docHeight<=measurements.viewport+180,
  'Desktop Discover is still a long document: '+JSON.stringify(measurements));
 const desktopHeight=measurements.docHeight;
 await command('Emulation.setDeviceMetricsOverride',{width:1698,height:900,deviceScaleFactor:1,mobile:false});
 await sleep(80);
 const wide=await sample();console.log('Wide desktop Discover:',JSON.stringify(wide));
 assert.equal(wide.tabbarInsideEditor,true);
 assert.equal(wide.panelNeedsScroll,false,'Engagement should not scroll at the supplied screenshot width');
 assert.ok(wide.editorTop<=370,'Editor too low on wide desktop');
 assert.ok(wide.docHeight<=wide.viewport+10,'Wide desktop should have no full-page scroll');
 await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await sleep(50);
 for(const tab of ['performance','pipeline','evidence','engagement']){
  await evaluate('document.querySelector('+JSON.stringify('[data-discover-tab="'+tab+'"]')+').click()');
  measurements=await sample();
  console.log('Desktop Discover '+tab+':',JSON.stringify(measurements));
  assert.deepEqual(measurements.visiblePanels,[tab]);
  assert.equal(measurements.activeTab,tab);
  assert.ok(measurements.docHeight<=desktopHeight+45,'Tab changes stretch page: '+tab);
 }
 const desktop=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'discover-desktop.png'),Buffer.from(desktop.data,'base64'));
 let owned=await customerLabels();
 assert.equal(owned.heading,"Sample customer’s starting point");
 assert.match(owned.source,/source status shown below/);
 assert.doesNotMatch(owned.visibleCopy,/\bprospect\b/i,"Visible UI should use customer language");
 await evaluate('(()=>{const input=document.getElementById("field-prospect");'+
  'input.value="John Doe";input.dispatchEvent(new Event("input",{bubbles:true}));})()');
 owned=await customerLabels();
 assert.equal(owned.heading,"John Doe’s starting point");
 assert.equal(owned.budget,"John Doe’s modeled program investment");
 assert.equal(owned.intro,"Start with John Doe’s numbers.");
 assert.match(owned.source,/Current baseline figures/);
 assert.doesNotMatch(owned.source,/John Doe/,"Do not repeat customer name in every supporting sentence");
 assert.match(owned.evidence,/Source status/);
 const namedImage=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'discover-john-doe.png'),Buffer.from(namedImage.data,'base64'));
 await evaluate('(()=>{const input=document.getElementById("field-prospect");'+
  'input.value="   ";input.dispatchEvent(new Event("input",{bubbles:true}));})()');
 owned=await customerLabels();
 assert.equal(owned.heading,"The customer’s starting point");
 assert.equal(owned.intro,"Start with the customer’s numbers.");
 await evaluate('(()=>{const input=document.getElementById("field-prospect");'+
  'input.value="John Doe";input.dispatchEvent(new Event("input",{bubbles:true}));})()');
 await evaluate('document.querySelector("[data-workbench-nav=model]").click()');
 let lineState=await sample();
 assert.equal(lineState.timeline.stage,"model");
 assert.deepEqual(lineState.timeline.points.map(p=>p.state),
   ["previous","current","upcoming","upcoming"]);
 let phase=await visibleStage();
 assert.equal(phase.modelBehavior,true,'Model must show operating hypotheses');
 owned=await customerLabels();
 assert.equal(owned.model,"What could improve for John Doe?");
 assert.match(owned.intro,/John Doe/);
 assert.doesNotMatch(owned.visibleCopy,/\bprospect\b/i);
 assert.match(phase.modelText,/Current baseline/);
 assert.match(phase.modelText,/26\.4%/);
 // Driver rows expose actionable controls and the exact assumption they edit.
 for(const [label,key] of [["Price retention","pricePoints"],["Better win rates","winPoints"],
   ["National / major accounts","nationalAccounts"],["Faster sales onboarding","rampMonthsSaved"],
   ["Customer renewals","renewalPoints"]]){
   const focused=await evaluate('(()=>{const label='+JSON.stringify("Edit assumptions: "+label)+';'+
    'Array.from(document.querySelectorAll("#levers button")).find(b=>b.getAttribute("aria-label")===label).click();'+
    'return document.activeElement.id;})()');
   assert.equal(focused,"field-"+key);
 }
 const editValue=async(key,value)=>evaluate('(()=>{const el=document.getElementById('+JSON.stringify("field-"+key)+');'+
  'el.value='+JSON.stringify(String(value))+';el.dispatchEvent(new Event("input",{bubbles:true}));})()');
 for(const [driver,key,changed,original] of [["pricing","pricePoints",1.5,0.5],["wins","winPoints",3,2],["accounts","nationalAccounts",2,1]]){
   const benefitBefore=await evaluate('document.getElementById("benefit").textContent');
   await editValue(key,changed);
   assert.notEqual(await evaluate('document.getElementById("benefit").textContent'),benefitBefore,
     driver+" edit must affect financial calculation");
   await editValue(key,original);
   await evaluate('document.getElementById('+JSON.stringify("include-driver-"+driver)+').click()');
   assert.equal(await evaluate('document.getElementById('+JSON.stringify("include-driver-"+driver)+').checked'),false);
   assert.notEqual(await evaluate('document.getElementById("benefit").textContent'),benefitBefore);
   await evaluate('document.getElementById('+JSON.stringify("include-driver-"+driver)+').click()');
   assert.equal(await evaluate('document.getElementById("benefit").textContent'),benefitBefore);
 }
 await evaluate('Array.from(document.querySelectorAll(".assumption-group>.edit-assumptions")).find(b=>b.textContent.includes("renewal baseline")).click()');
 assert.equal(await evaluate('document.body.dataset.stage'),"discover");
 assert.equal(await evaluate('document.activeElement.id'),"field-baselineRenewalRatePct");
 await editValue("baselineRenewalRatePct",80);
 await editValue("annualRenewalEligibleRevenue",1000000);
 await editValue("renewalMarginPct",40);
 await evaluate('document.querySelector("[data-workbench-nav=model]").click()');
 const aggregateBeforeRenewal=await evaluate('document.getElementById("benefit").textContent');
 await editValue("targetAnnualProposals",200);
 await editValue("targetAvgDealValue",40000);
 assert.equal(await evaluate('document.getElementById("present-proposal-panel").getClientRects().length'),0);
 await evaluate('document.querySelector("[data-workbench-nav=compare]").click()');
 assert.match(await evaluate('document.getElementById("compare-proposal-note").textContent'),/250 → 200/);
 await evaluate('document.querySelector("[data-workbench-nav=present]").click()');
 assert.equal(await evaluate('document.getElementById("proposal-current-revenue").textContent'),"$1,875,000");
 assert.equal(await evaluate('document.getElementById("proposal-future-revenue").textContent'),"$2,112,000");
 assert.equal(await evaluate('document.getElementById("benefit").textContent'),aggregateBeforeRenewal);
 await evaluate('document.querySelector("[data-workbench-nav=model]").click()');
 await editValue("targetAnnualProposals","");
 await editValue("targetAvgDealValue","");
 await editValue("renewalPoints",5);
 await editValue("renewalCapturePct",60);
 assert.match(await evaluate('document.getElementById("model-behavior").textContent'),/83\.0%/);
 assert.equal(await evaluate('document.getElementById("field-baselineRenewalRatePct").value'),"80");
 assert.equal(await evaluate('document.getElementById("present-renewal-panel").getClientRects().length'),0,
  'renewal financial values must remain hidden before Present');
 await evaluate('document.querySelector("[data-workbench-nav=compare]").click()');
 assert.match(await evaluate('document.getElementById("compare-behavior").textContent'),/83\.0%/);
 await evaluate('document.querySelector("[data-workbench-nav=present]").click()');
 assert.equal(await evaluate('document.getElementById("renewal-retained-revenue").textContent'),"$30,000");
 assert.equal(await evaluate('document.getElementById("renewal-contribution").textContent'),"$12,000");
 assert.equal(await evaluate('document.getElementById("benefit").textContent'),aggregateBeforeRenewal,
  'renewal sensitivity must not double count into aggregate ROI');
 await evaluate('document.querySelector("[data-workbench-nav=model]").click()');
 await editValue("renewalPoints",25);
 assert.match(await evaluate('document.getElementById("model-renewal-note").textContent'),/exceeds 100%/);
 await editValue("renewalPoints","");
 await editValue("renewalCapturePct",100);
 await evaluate('document.querySelector("[data-workbench-nav=discover]").click()');
 for(const key of ["baselineRenewalRatePct","annualRenewalEligibleRevenue","renewalMarginPct"])await editValue(key,"");
 // Restore the prior Discover tab so subsequent layout checks exercise Engagement.
 await evaluate('document.querySelector("[data-discover-tab=engagement]").click()');
 await evaluate('document.querySelector("[data-workbench-nav=model]").click()');
 phase=await visibleStage();

 for(const key of ['scenario','roi','benefit','comparison']){
  assert.equal(phase[key],false,'Model disclosed financial return too early: '+key);
 }
 await evaluate('document.querySelector("[data-workbench-nav=compare]").click()');
 lineState=await sample();
 assert.deepEqual(lineState.timeline.points.map(p=>p.state),
   ["previous","previous","current","upcoming"]);
 phase=await visibleStage();
 assert.equal(phase.review,true,'Compare must show customer validation');
 owned=await customerLabels();
 assert.equal(owned.review,"Review John Doe’s figures and assumptions");
 assert.match(owned.intro,/John Doe/);
 for(const key of ['scenario','roi','benefit','comparison']){
  assert.equal(phase[key],false,'Review disclosed full scenario comparison: '+key);
 }
 const reviewImage=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'review-desktop.png'),Buffer.from(reviewImage.data,'base64'));
 await evaluate('document.querySelector("[data-workbench-nav=present]").click()');
 const present=await sample();assert.equal(present.stage,'present');
 assert.deepEqual(present.timeline.points.map(p=>p.state),
   ["previous","previous","previous","current"]);
 assert.equal(present.navVisible,true,'Timeline must remain visible in Present');
 owned=await customerLabels();
 assert.equal(owned.reveal,"Where John Doe stands. What could change.");
 assert.equal(owned.pitch,"John Doe’s potential business case");
 assert.match(owned.scenarioName,/John Doe’s illustrative financial comparison/);
 assert.doesNotMatch(owned.visibleCopy,/\bprospect\b/i);
 phase=await visibleStage();
 for(const key of ['presentBehavior','scenario','roi','benefit','comparison']){
  assert.equal(phase[key],true,'Present must reveal the completed financial business case: '+key);
 }
 assert.match(phase.winReveal,/26\.4%/);
 assert.match(phase.gross,/\$/);
 assert.equal(phase.rows,3,'Present must include all three scenario rows');
 assert.match(phase.overlap,/Less: overlap between win-rate and major-account benefits/);
 assert.match(phase.overlap,/\$12,600/,'Expected scenario must show the dollar overlap deduction');
 assert.match(phase.paybackNote,/exceeds the 12-month evaluation/);
 assert.ok(phase.paybackRows.some(x=>x.includes('†')),
   'Conservative scenario extrapolates beyond the model term; visually flag it');
 assert.match(phase.firstMainVisible,/reveal-stage/,'Reveal must be the first visible Present panel');
 assert.ok(phase.revealTop<=320,'Main business case is below the fold: '+phase.revealTop);
 assert.equal(phase.pipelineExpanded,false,'Optional sensitivity should not preempt the reveal');

 // Export remains a primary workflow in the final customer-facing stage.
 const menuState=()=>evaluate('(()=>{'+
  'const menu=document.getElementById("file-menu");'+
  'const summary=menu.querySelector("summary");'+
  'const visible=el=>el.getClientRects().length>0&&getComputedStyle(el).display!=="none";'+
  'return {menuVisible:visible(menu),summaryVisible:visible(summary),'+
  'headerVisible:visible(document.querySelector(".top-actions")),'+
  'open:menu.open,items:[...menu.querySelectorAll("button")].map(b=>({id:b.id,visible:visible(b)})),'+
  'viewportWidth:innerWidth,documentWidth:document.documentElement.scrollWidth};})()');
 let menu=await menuState();
 assert.equal(menu.menuVisible,true,'Files & export must remain visible during Present');
 assert.equal(menu.summaryVisible,true,'Present export menu trigger must be visible');
 assert.equal(menu.headerVisible,true,'Present header actions must remain visible');
 await evaluate('document.querySelector("#file-menu > summary").click()');
 menu=await menuState();
 assert.equal(menu.open,true,'Files & export should expand during Present');
 for(const id of ['export-json','export-csv','print']){
  assert.ok(menu.items.some(x=>x.id===id&&x.visible),'Final stage action inaccessible: '+id);
 }
 const openMenuShot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'present-export-menu-desktop.png'),Buffer.from(openMenuShot.data,'base64'));
 const downloadDir=join(output,'present-export-downloads');
 await mkdir(downloadDir,{recursive:true});
 await command('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloadDir});
 await evaluate('document.getElementById("export-json").click()');
 await evaluate('document.getElementById("export-csv").click()');
 const downloaded=await until(async()=>{
  const entries=await readdir(downloadDir);
  return entries.some(x=>x.endsWith('.json'))&&entries.some(x=>x.endsWith('.csv'))?entries:null;
 },'JSON and CSV exports from Present');
 const jsonName=downloaded.find(x=>x.endsWith('.json')),csvName=downloaded.find(x=>x.endsWith('.csv'));
 assert.equal(jsonName,'sandler-roi-john-doe.json');
 assert.equal(csvName,'sandler-roi-john-doe.csv');
 const jsonData=JSON.parse(await readFile(join(downloadDir,jsonName),'utf8'));
 const csvData=await readFile(join(downloadDir,csvName),'utf8');
 assert.equal(jsonData.inputs.prospect,'John Doe','Saved JSON must retain the current customer identity');
 assert.equal(jsonData.selected,'expected','Saved JSON must match the currently selected presentation scenario');
 assert.match(csvData,/"Customer","John Doe"/,'CSV must contain the customer name');
 assert.match(csvData,/"Scenario","expected"/,'CSV must contain the current scenario');
 assert.match(csvData,/"Program cost","79200"/,'CSV must contain the computed investment');
 await evaluate('document.querySelector("#file-menu > summary").click()');
 await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await sleep(100);
 menu=await menuState();
 assert.equal(menu.menuVisible,true,'Files & export must remain accessible on narrow Present');
 assert.ok(menu.documentWidth<=menu.viewportWidth+2,
  'Present header causes horizontal overflow on mobile: '+JSON.stringify(menu));
 const mobileExportShot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'present-export-mobile.png'),Buffer.from(mobileExportShot.data,'base64'));
 await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await sleep(60);
 const presentImage=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'present-desktop.png'),Buffer.from(presentImage.data,'base64'));
 const beforeChange=phase.gross;
 await evaluate('document.querySelector("[data-scenario=upside]").click()');
 phase=await visibleStage();
 assert.notEqual(phase.gross,beforeChange,'Scenario selection must update financial reveal');
 assert.match(phase.winReveal,/28\.4%/);
 const upsideImage=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'present-upside-desktop.png'),Buffer.from(upsideImage.data,'base64'));
 await evaluate('document.querySelector("[data-workbench-nav=discover]").click()');
 phase=await visibleStage();
 assert.equal(phase.scenario,false,'Returning to Discover must hide scenario controls');
 await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await sleep(150);
 const mobile=await sample();console.log('Mobile Discover:',JSON.stringify(mobile));
 assert.deepEqual(mobile.visiblePanels,['engagement']);
 assert.equal(mobile.tabColumns,2,'Mobile tabs need two readable columns');
 assert.ok(mobile.docWidth<=mobile.width+2,'Mobile horizontal overflow: '+JSON.stringify(mobile));
 assert.ok(mobile.journeyHeight<=46,'Timeline grew into big cards on mobile');
 assert.equal(mobile.timeline.points.length,4);
 assert.ok(mobile.timeline.points.every(p=>p.hitHeight>=40),'Mobile timeline targets are too small');
 await evaluate('(()=>{const input=document.getElementById("field-prospect");'+
  'input.value="North Atlantic Regional Commercial Development and Training Partners International";'+
  'input.dispatchEvent(new Event("input",{bubbles:true}));})()');
 const longMobile=await sample();
 assert.ok(longMobile.docWidth<=longMobile.width+2,
  'Long customer name caused horizontal overflow: '+JSON.stringify(longMobile));
 await evaluate('(()=>{const input=document.getElementById("field-prospect");'+
  'input.value="John Doe";input.dispatchEvent(new Event("input",{bubbles:true}));})()');
 const mobileShot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'discover-mobile.png'),Buffer.from(mobileShot.data,'base64'));
 // From a later stage, Reset returns to the beginning of the customer's journey.
 await evaluate('document.querySelector("[data-discover-tab=evidence]").click()');
 await evaluate('document.querySelector("[data-workbench-nav=compare]").click()');
 await evaluate('window.confirm=()=>true;document.getElementById("reset").click()');
 const resetState=await evaluate('(()=>({stage:document.body.dataset.stage,'+
  'customer:document.getElementById("field-prospect").value,'+
  'cost:document.getElementById("cost").textContent,'+
  'active:document.querySelector("[data-discover-tab][aria-selected=true]")?.dataset.discoverTab,'+
  'timeline:document.getElementById("journey-timeline").dataset.current,'+
  'visible:[...document.querySelectorAll("[data-discover-panel]")].filter(p=>!p.hidden).map(p=>p.dataset.discoverPanel)}))()');
 assert.equal(resetState.stage,'discover');
 assert.equal(resetState.customer,'Sample customer');
 assert.equal(resetState.cost,'$79,200');
 assert.equal(resetState.active,'engagement');
 assert.equal(resetState.timeline,'discover');
 assert.deepEqual(resetState.visible,['engagement']);
 // Customer files: explicit directory connection, save, reopen, and JSON fallback.
 await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await evaluate('(()=>{const disk=new Map();window.__customerTestDisk=disk;const handle=name=>({kind:"file",name,'+
  'getFile:async()=>new File([disk.get(name)],name,{type:"application/json"}),'+
  'createWritable:async()=>({write:async data=>{disk.set(name,String(data))},close:async()=>{},abort:async()=>{}})});'+
  'window.showDirectoryPicker=async()=>({name:"Sandler Customer Files",'+
  'entries:async function*(){for(const name of disk.keys())yield [name,handle(name)]},'+
  'getFileHandle:async(name,options={})=>{if(!disk.has(name)&&!options.create)throw new DOMException("Missing","NotFoundError");return handle(name)},'+
  'removeEntry:async name=>{disk.delete(name)}});'+
  'document.getElementById("customer-folder-connect").disabled=false;'+
  'window.__customerTestPicker=window.showDirectoryPicker;})()');
 await evaluate('document.getElementById("customer-files-open").click()');
 // Denied and canceled permissions must leave folder save unavailable.
 await evaluate('(()=>{window.showDirectoryPicker=async()=>{throw new DOMException("No permission","NotAllowedError")};'+
  'document.getElementById("customer-folder-connect").click()})()');
 const folderDenied=await until(async()=>evaluate('document.getElementById("customer-files-status").textContent.includes("Unable to open folder")'),
   'folder permission denied');
 assert.equal(folderDenied,true);
 assert.equal(await evaluate('document.getElementById("customer-save").disabled'),true);
 await evaluate('(()=>{window.showDirectoryPicker=async()=>{throw new DOMException("Cancelled","AbortError")};'+
  'document.getElementById("customer-folder-connect").click()})()');
 assert.equal(await evaluate('document.getElementById("customer-save").disabled'),true);
 await evaluate('(()=>{window.showDirectoryPicker=window.__customerTestPicker;'+
  'document.getElementById("customer-folder-connect").click()})()');
 const folderReady=await until(async()=>evaluate('document.getElementById("customer-folder-hint").textContent.includes("Sandler Customer Files")'),
  'customer folder picker connected');
 assert.equal(folderReady,true);
 await evaluate('(()=>{const e=document.getElementById("field-prospect");e.value="Demo Customer";'+
  'e.dispatchEvent(new Event("input",{bubbles:true}));document.getElementById("customer-save").click()})()');
 const saved=await until(async()=>evaluate('document.getElementById("customer-saved-list").options.length===1'),
   'saved customer visible in selected folder');
 assert.equal(saved,true);
 const customerFileShot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'customer-files-desktop.png'),Buffer.from(customerFileShot.data,'base64'));
 await evaluate('(()=>{const e=document.getElementById("field-prospect");e.value="Changed In Browser";'+
  'e.dispatchEvent(new Event("input",{bubbles:true}));document.getElementById("customer-open").click()})()');
 const opened=await until(async()=>evaluate('document.getElementById("field-prospect").value==="Demo Customer"'),
  'saved customer reloaded');
 assert.equal(opened,true);
 assert.equal(await evaluate('document.body.dataset.stage'),"discover");
 await evaluate('document.getElementById("customer-files-open").click()');
 await evaluate('document.getElementById("customer-download-backup").click()');
 const backedUp=await until(async()=>{
   const entries=await readdir(downloadDir);return entries.includes('sandler-roi-demo-customer.json');
 },'JSON backup downloaded');
 assert.equal(backedUp,true);
 const originalCustomerJson=await evaluate('window.__customerTestDisk.get("sandler-roi-demo-customer.json")');
 await evaluate('(()=>{window.confirm=()=>false;document.getElementById("customer-save").click()})()');
 assert.equal(await evaluate('window.__customerTestDisk.get("sandler-roi-demo-customer.json")'),originalCustomerJson,
   'declined overwrite must preserve saved customer');
 await evaluate('document.getElementById("customer-remove").click()');
 assert.equal(await evaluate('window.__customerTestDisk.size'),1,'declined deletion must preserve customer');
 await evaluate('(()=>{window.confirm=()=>true;document.getElementById("customer-remove").click()})()');
 const removed=await until(async()=>evaluate('window.__customerTestDisk.size===0'), 'explicit deletion');
 assert.equal(removed,true);
 // Opt-in feedback contains only user-entered notes plus screen/scenario context.
 await evaluate('document.getElementById("customer-files-close").click()');
 await evaluate('document.getElementById("feedback-toggle").click()');
 assert.equal(await evaluate('document.getElementById("feedback-panel").hidden'),false);
 await evaluate('document.querySelector("[data-workbench-nav=compare]").click()');
 await evaluate('(()=>{const draft=document.getElementById("feedback-text");'+
  'draft.value="Clarify how scenarios compare";draft.dispatchEvent(new Event("input",{bubbles:true}));'+
  'document.getElementById("feedback-category").value="improvement";})()');
 await evaluate('document.querySelector("[data-workbench-nav=present]").click()');
 assert.match(await evaluate('document.getElementById("feedback-location").textContent'),/Draft from: compare/,
  'navigating mid-comment must not silently reassign note context');
 await evaluate('document.getElementById("feedback-add").click()');
 await evaluate('document.querySelector("[data-workbench-nav=compare]").click()');
 assert.equal(await evaluate('document.getElementById("feedback-count").textContent'),"1 captured");
 // Adversarial geometry check with feedback open at mobile, intermediate and desktop widths.
 for(const width of [390,851,1050,1199,1280,1440]){
   await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
   await sleep(80);
   const geometry=await evaluate('(()=>({viewport:document.documentElement.clientWidth,'+
     'scroll:document.documentElement.scrollWidth,'+
     'panelLeft:Math.round(document.getElementById("feedback-panel").getBoundingClientRect().left),'+
     'workRight:Math.round(document.querySelector(".main").getBoundingClientRect().right)}))()');
   assert.ok(geometry.scroll<=geometry.viewport+2,
     'feedback causes horizontal overflow at '+width+'px: '+JSON.stringify(geometry));
   if(width>=851)assert.ok(geometry.workRight<=geometry.panelLeft+3,
     'feedback obscures model content at '+width+'px: '+JSON.stringify(geometry));
 }
 const feedbackGeometry=await evaluate('(()=>({panelTop:document.getElementById("feedback-panel").getBoundingClientRect().top,'+
  'journeyBottom:document.querySelector(".journey").getBoundingClientRect().bottom}))()');
 assert.ok(feedbackGeometry.panelTop>=feedbackGeometry.journeyBottom-2,
  'feedback panel must not obscure stage navigation: '+JSON.stringify(feedbackGeometry));
 const feedbackShot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'development-feedback-desktop.png'),Buffer.from(feedbackShot.data,'base64'));
 // Chrome's synthetic microphone proves the opt-in recording and audio attachment path.
 await evaluate('document.getElementById("feedback-record").click()');
 const recording=await until(async()=>evaluate('!document.getElementById("feedback-stop").disabled'),
  'microphone started with explicit user action');
 assert.equal(recording,true);
 await sleep(650);
 await evaluate('document.getElementById("feedback-stop").click()');
 const audioReady=await until(async()=>evaluate('!document.getElementById("feedback-clear-audio").disabled'),
  'microphone stopped and audio blob available');
 assert.equal(audioReady,true);
 await evaluate('(()=>{document.getElementById("feedback-text").value="Voice comments work too";'+
  'document.getElementById("feedback-add").click()})()');
 assert.equal(await evaluate('document.getElementById("feedback-count").textContent'),"2 captured");
 await evaluate('document.getElementById("feedback-export").click()');
 const archiveName=await until(async()=>{
   const entries=await readdir(downloadDir);
   return entries.find(n=>/^sandler-development-feedback-\d{4}-\d{2}-\d{2}\.zip$/.test(n));
 },'feedback ZIP downloaded');
 const archive=await readFile(join(downloadDir,archiveName));
 assert.equal(archive.readUInt32LE(0),0x04034b50,'feedback export must be ZIP');
 const firstNameLength=archive.readUInt16LE(26);
 assert.equal(archive.subarray(30,30+firstNameLength).toString(),"feedback.json");
 const manifestLength=archive.readUInt32LE(18);
 const manifest=JSON.parse(archive.subarray(30+firstNameLength,30+firstNameLength+manifestLength).toString());
 assert.equal(manifest.notes.length,2);
 assert.equal(manifest.notes[0].text,"Clarify how scenarios compare");
 assert.equal(manifest.notes[0].context.stage,"compare");
 assert.equal(manifest.notes[1].text,"Voice comments work too");
 assert.match(manifest.notes[1].recording,/^voice-02\.(webm|m4a|ogg)$/);
 assert.ok(archive.includes(Buffer.from(manifest.notes[1].recording)),
   'voice file must be listed in the exported archive');
 assert.doesNotMatch(JSON.stringify(manifest),/Demo Customer|79200/,'feedback must not capture customer data');
 await evaluate('document.getElementById("feedback-exit").click()');
 // The normal customer URL must not expose development feedback controls.
 await command('Page.navigate',{url:'http://127.0.0.1:4174/workbench.html'});
 const hiddenByDefault=await until(async()=>evaluate('document.readyState==="complete"&&'+
   'document.getElementById("feedback-toggle")?.hidden===true'),"feedback hidden without development URL");
 assert.equal(hiddenByDefault,true);

 // Test the generated Netlify release document, not the credential-free static demo.
 const releaseBuild=spawnSync(process.execPath,['scripts/build-netlify.mjs'],{cwd:root,encoding:'utf8'});
 assert.equal(releaseBuild.status,0,releaseBuild.stderr);
 const releaseAssets=new Map([['/','index.html'],['/src/marin-entry.css','src/marin-entry.css'],['/src/marin-executive.css','src/marin-executive.css'],['/src/pilot-login.css','src/pilot-login.css']]);
 // Exercise actual browser form navigation against the production handlers.
 // Synthetic credential only; do not load hosting secrets into the test.
 const browserPassword='synthetic-browser-pilot';
 const browserEnv=name=>name==='MARIN_ADMIN_PASSWORD'?browserPassword:undefined;
 const netlifyConfig=await readFile(join(root,'netlify.toml'),'utf8');
 const staticReferrer=netlifyConfig.match(/Referrer-Policy = "([^"]+)"/)?.[1];
 assert.equal(staticReferrer,'same-origin');
 releaseServer=createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://127.0.0.1:'+releaseServer.address().port);
   if(['/login','/logout','/tools/','/workbench.html'].includes(url.pathname)){
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const request=new Request(url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})});
    const response=await gate(request,{next:()=>url.pathname==='/login'?login(request,browserEnv):url.pathname==='/logout'?logout(request,browserEnv):new Response('<!doctype html><title>Private test workspace</title><main id="qualified-workspace">Protected workspace</main><a href="/logout">Sign out</a>',{headers:{'Content-Type':'text/html; charset=utf-8'}})},browserEnv);
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
   }
   const path=releaseAssets.get(req.url);
   if(req.method!=='GET'||!path){res.writeHead(404);res.end();return;}
   const data=await readFile(join(root,'dist',path));
   res.writeHead(200,{'Content-Type':path.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':staticReferrer});res.end(data);
  }catch{res.writeHead(500);res.end();}
 });
 await new Promise((resolve,reject)=>{releaseServer.once('error',reject);releaseServer.listen(0,'127.0.0.1',resolve);});
 const releaseUrl='http://127.0.0.1:'+releaseServer.address().port+'/';
 const releaseGeometry=()=>evaluate('(()=>{const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x,r.y+scrollY,r.width,r.height].map(x=>Math.round(x*100)/100)};return {hero:rect(".hero"),exhibit:rect(".exhibit"),login:rect(".arrival-login"),survey:rect("#enter-workspace"),footer:rect(".site-footer"),height:document.documentElement.scrollHeight,width:document.documentElement.scrollWidth}})()');
 for(const [width,height] of [[1440,900],[1698,900],[1280,720],[1024,768],[768,1024],[390,844],[360,640]]){
  await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await command('Page.navigate',{url:releaseUrl});
  await until(()=>evaluate('document.readyState==="complete"&&!!document.querySelector(".arrival-login")'),'Netlify release arrival loaded');
  assert.equal(await evaluate('document.querySelector(".arrival-login").getAttribute("action")'),'/login');
  assert.equal(await evaluate('document.body.textContent.includes("$")'),false,'Hosted landing contains no sample currency amounts');
  assert.equal(await evaluate('document.querySelectorAll(".growth-chart .growth-trend").length'),1,'Hosted growth visual present');
  assert.equal(await evaluate('document.querySelectorAll(".exhibit-row").length'),0,'Hosted landing contains no scenario or investment rows');
  const before=await releaseGeometry();
  assert.ok(before.height<=height+2,'Release arrival requires page scrolling at '+width+'x'+height+': '+JSON.stringify(before));
  assert.ok(before.width<=width+2,'Release arrival horizontal overflow at '+width);
  await evaluate('document.querySelector(".data-toggle").click()');
  assert.equal(await evaluate('document.querySelector("#access-data-panel").matches(":popover-open")'),true);
  await sleep(50);
  assert.deepEqual(await releaseGeometry(),before,'Data overlay must not move surrounding layout at '+width);
  assert.ok(await evaluate('(()=>{const p=document.querySelector("#access-data-panel");const r=p.getBoundingClientRect();return p.scrollHeight<=p.clientHeight+1&&r.top>=0&&r.bottom<=innerHeight+1})()'),'Disclosure must fit without internal scrolling');
  const shot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(output,'marin-release-disclosure-'+width+'.png'),Buffer.from(shot.data,'base64'));
  await evaluate('document.querySelector("[popovertargetaction=hide]").click()');
  assert.equal(await evaluate('document.querySelector("#access-data-panel").matches(":popover-open")'),false);
  assert.deepEqual(await releaseGeometry(),before,'Closing disclosure must preserve geometry');
  if(width<=900){
   await evaluate('document.querySelector("label[for=arrival-example]").click()');
   assert.equal(await evaluate('document.querySelector(".access").getClientRects().length'),0);
   const example=await releaseGeometry();
   assert.ok(example.hero[3]>0&&example.exhibit[3]>0,'Example view is reachable');
   assert.ok(example.height<=height+2&&example.width<=width+2,'Example view must fit without scrolling at '+width);
   await evaluate('document.querySelector("label[for=arrival-access]").click()');
   assert.deepEqual(await releaseGeometry(),before,'Return to access preserves geometry');
  }
 }
 // Resize the same document without a reload, and verify reflow rather than clipping.
 await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await sleep(50);
 const resized=await releaseGeometry();
 assert.ok(resized.hero[3]>0&&resized.exhibit[3]>0&&resized.login[3]>0&&resized.height<=902);
 await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 await sleep(50);
 const compact=await releaseGeometry();
 assert.equal(compact.hero[3],0);
 assert.ok(compact.login[3]>0&&compact.height<=846);
 // Real navigation: first anonymous direct access, then invalid credentials,
 // then the actual welcome form, then logout and direct access denial again.
 await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await command('Page.navigate',{url:releaseUrl+'workbench.html'});
 await until(()=>evaluate('location.pathname==="/login"&&!!document.querySelector("form")'),'Anonymous Workbench redirects to login');
 const submitCredentials=async(selector,value)=>evaluate('(()=>{const form=document.querySelector('+JSON.stringify(selector)+');form.elements.username.value="advisor-preview";form.elements.password.value='+JSON.stringify(value)+';form.requestSubmit();})()');
 await submitCredentials('form','synthetic-wrong-password');
 await until(()=>evaluate('document.body.textContent.includes("Your username or password was not correct")'),'Actual browser login reaches credential check');
 await command('Page.navigate',{url:releaseUrl});
 await until(()=>evaluate('!!document.querySelector(".arrival-login")'),'Release welcome restored');
 await submitCredentials('.arrival-login',browserPassword);
 await until(()=>evaluate('location.pathname==="/tools/"&&!!document.getElementById("qualified-workspace")'),'Actual welcome form authenticates and enters protected workspace');
 await command('Page.navigate',{url:releaseUrl+'workbench.html'});
 await until(()=>evaluate('location.pathname==="/workbench.html"&&!!document.getElementById("qualified-workspace")'),'Signed session grants direct Workbench access');
 await command('Page.navigate',{url:releaseUrl+'logout'});
 await until(()=>evaluate('location.pathname==="/logout"&&!!document.querySelector("form")'),'Logout confirmation');
 await evaluate('document.querySelector("form").requestSubmit()');
 await until(()=>evaluate('!!document.querySelector(".arrival-login")'),'Actual browser logout');
 await command('Page.navigate',{url:releaseUrl+'workbench.html'});
 await until(()=>evaluate('location.pathname==="/login"&&!!document.querySelector("form")'),'Logged-out direct access denied');
  // Branded arrival and functional tool navigation; never a local credential form.
 for(const width of [1440,390]){
  await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===390});
  await command('Page.navigate',{url:'http://127.0.0.1:4174/'});
  await until(()=>evaluate('!!document.getElementById("enter-workspace")&&document.readyState==="complete"'),'Marin arrival loaded');
  assert.equal(await evaluate('document.querySelectorAll("form,input").length'),0);
  assert.equal(await evaluate('document.querySelector(".access-details").open'),false,'Data disclosure starts collapsed');
  assert.equal(await evaluate('document.querySelectorAll("#enter-workspace").length'),1,'Single primary arrival action');
  assert.equal(await evaluate('document.querySelectorAll(".reserve-art[role=img][aria-label]").length'),1,'Accessible illustrative financial exhibit');
  assert.equal(await evaluate('document.querySelectorAll(".growth-chart .growth-trend").length'),1,'Single conceptual growth trend');
  assert.equal(await evaluate('document.querySelectorAll(".exhibit-row").length'),0,'No financial scenario rows on public landing');
  assert.equal(await evaluate('document.body.textContent.includes("$")'),false,'No sample currency amounts on arrival');
  assert.equal(await evaluate('document.querySelector(".example").textContent'),"Illustrative only");
  assert.equal(await evaluate('document.querySelectorAll(".reserve-art a,.reserve-art script,.reserve-art foreignObject").length'),0,'Financial exhibit must be inert');
  await evaluate('document.querySelector(".access-details summary").click()');
  assert.equal(await evaluate('document.querySelector(".access-details").open'),true,'Data handling disclosure opens');
  await evaluate('document.querySelector(".access-details summary").click()');
  assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+2'),'arrival horizontal overflow');
  const shot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(output,'marin-arrival-'+width+'.png'),Buffer.from(shot.data,'base64'));
  await evaluate('document.getElementById("enter-workspace").click()');
  await until(()=>evaluate('document.querySelectorAll(".tool").length===2'),'arrival workspace link');
  assert.equal(await evaluate('document.querySelectorAll(".tool.featured").length'),1,'Exactly one primary tool');
  assert.equal(await evaluate('document.querySelectorAll(".tool-illustration svg[aria-hidden=true]").length'),2,'Both tools have local decorative vector art');
  assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth+2'),'workspace horizontal overflow');
  const workspaceShot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(output,'marin-workspace-'+width+'.png'),Buffer.from(workspaceShot.data,'base64'));
 }
 await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 // Toolkit selector is its own static entry point.
 await command('Page.navigate',{url:'http://127.0.0.1:4174/tools/'});
 const toolsReady=await until(async()=>evaluate('document.querySelectorAll(".tool").length===2'),
   'tool selector loaded');
 assert.equal(toolsReady,true);
 assert.equal(await evaluate('Array.from(document.querySelectorAll(".tool a")).some(a=>a.getAttribute("href")==="../survey/")'),true);
 assert.equal(await evaluate('Array.from(document.querySelectorAll(".tool a")).some(a=>a.getAttribute("href")==="../workbench.html")'),true);
 assert.equal(await evaluate('Array.from(document.querySelectorAll(".tool a")).some(a=>a.getAttribute("href")==="../workbench.html?start=manual")'),true);
 assert.equal(await evaluate('Array.from(document.querySelectorAll(".tool a")).some(a=>a.getAttribute("href")==="../workbench.html?start=import")'),true);
 const toolsScreenshot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'tool-selector-desktop.png'),Buffer.from(toolsScreenshot.data,'base64'));
 await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 const toolMetrics=await evaluate('(()=>({width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,columns:getComputedStyle(document.querySelector(".choices")).gridTemplateColumns}))()');
 assert.ok(toolMetrics.scrollWidth<=toolMetrics.width+2,
   'tool selector must not scroll horizontally on mobile: '+JSON.stringify(toolMetrics));
 await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 // Standalone product: launch a separate survey document and export canonical intake.
 await command('Page.navigate',{url:'http://127.0.0.1:4174/survey/'});
 const surveyLoaded=await until(async()=>evaluate('document.getElementById("step-title")?.textContent==="Business basics"'),
  'standalone survey entry point loaded');
 assert.equal(surveyLoaded,true);
 assert.equal(await evaluate('getComputedStyle(document.querySelector(".reference-detail")).display'),"none",
  'published-source inputs must not appear for unknown answers');
 await evaluate('(()=>{const row=document.querySelector(".field");const sel=row.querySelector("select");'+
   'sel.value="reference";sel.dispatchEvent(new Event("change",{bubbles:true}));})()');
 assert.equal(await evaluate('getComputedStyle(document.querySelector(".reference-detail")).display'),"grid",
  'source details should appear only when published-reference mode is selected');
 await evaluate('(()=>{const row=document.querySelector(".field");const sel=row.querySelector("select");'+
   'sel.value="unknown";sel.dispatchEvent(new Event("change",{bubbles:true}));})()');
 assert.equal(await evaluate('getComputedStyle(document.querySelector(".reference-detail")).display'),"none");
 await evaluate('(()=>{const set=(id,value)=>{const el=document.getElementById("intake-"+id);'+
  'const select=el.closest(".field").querySelector("select");select.value="provided";'+
  'select.dispatchEvent(new Event("change",{bubbles:true}));el.value=String(value);'+
  'el.dispatchEvent(new Event("input",{bubbles:true}));};'+
  'set("customerName","Example customer");set("averageDealValue",14000);set("grossMarginPct",35);})()');
 await evaluate('document.getElementById("next").click()');
 assert.equal(await evaluate('document.getElementById("step-title").textContent'),"Prospecting");
 await evaluate('document.getElementById("next").click()');
 await evaluate('document.querySelector("details.optional-questions").open=true');
 await evaluate('(()=>{const set=(id,value)=>{const el=document.getElementById("intake-"+id);'+
  'const select=el.closest(".field").querySelector("select");select.value="provided";'+
  'select.dispatchEvent(new Event("change",{bubbles:true}));el.value=String(value);'+
  'el.dispatchEvent(new Event("input",{bubbles:true}));};'+
  'set("annualProposals",120);set("proposalWinRatePct",25);set("meetingCloseRatePct",20);'+
  'const input=document.getElementById("intake-proposalWinRatePct");'+
  'const row=input.closest(".field");const sel=row.querySelector("select");'+
  'sel.value="reference";sel.dispatchEvent(new Event("change",{bubbles:true}));'+
  'for(const [name,value] of [["title","Example published research"],'+
   '["url","https://example.org/research"],'+
   '["population","Comparable proposal-stage sales "+"P".repeat(170)],'+
   '["notes","Applicable only to comparable proposals "+"N".repeat(350)+" END-OF-APPLICABILITY"]]){'+
  'const x=document.getElementById("intake-proposalWinRatePct-"+name);x.value=value;'+
  'x.dispatchEvent(new Event("input",{bubbles:true}));}})()');
 for(let n=0;n<3;n++)await evaluate('document.getElementById("next").click()');
 assert.equal(await evaluate('document.getElementById("step-title").textContent'),"Sales turnover");
 await evaluate('(()=>{const input=document.getElementById("intake-rampMonths");'+
   'const select=input.closest(".field").querySelector("select");select.value="provided";'+
   'select.dispatchEvent(new Event("change",{bubbles:true}));})()');
 // Intentionally leave an invalid answer on a later step and walk backwards.
 await evaluate('document.getElementById("back").click()');
 assert.equal(await evaluate('document.getElementById("step-title").textContent'),"Deal size");
 await evaluate('document.getElementById("next").click()');
 assert.equal(await evaluate('document.getElementById("step-title").textContent'),"Sales turnover",
   'a later invalid response must not trap navigation from an earlier step');
 await evaluate('(()=>{const input=document.getElementById("intake-rampMonths");'+
   'const select=input.closest(".field").querySelector("select");select.value="unknown";'+
   'select.dispatchEvent(new Event("change",{bubbles:true}));})()');
 await evaluate('document.getElementById("next").click()');
 assert.equal(await evaluate('document.getElementById("step-title").textContent'),"Review your discovery");
 await sleep(260); // Let progress-bar animation settle before visual inspection.
 const surveyShot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'standalone-survey-review.png'),Buffer.from(surveyShot.data,'base64'));
 await evaluate('document.getElementById("download-intake").click()');
 const surveyFileName="sales-growth-intake-example-customer.json";
 const surveyExported=await until(async()=> (await readdir(downloadDir)).includes(surveyFileName),
  'standalone survey JSON downloaded');
 assert.equal(surveyExported,true);
 const surveyJson=await readFile(join(downloadDir,surveyFileName),'utf8');
 const surveyRecord=JSON.parse(surveyJson);
 assert.equal(surveyRecord.schema,"sandler-discovery-intake/1");
 assert.equal(surveyRecord.responses.meetingCloseRatePct.value,20);
 assert.equal(surveyRecord.responses.annualProposals.value,120);
 assert.equal(surveyRecord.responses.salespeople.status,"unknown");
 assert.equal(surveyRecord.responses.proposalWinRatePct.status,"reference");
 // One-click same-origin handoff must open review, not silently replace inputs.
 await evaluate('document.getElementById("open-in-workbench").click()');
 const handoffReady=await until(async()=>evaluate('document.getElementById("intake-import-dialog")?.open===true'),
   'one-click Workbench import review');
 assert.equal(handoffReady,true);
 assert.equal(await evaluate('document.getElementById("cost").textContent'),"$79,200",
   'direct handoff must not overwrite demo model before confirmation');
 assert.equal(await evaluate('window.sessionStorage.getItem("sandler-discovery-handoff/1")'),null,
   'direct survey transfer must be consumed once');
 assert.equal(await evaluate('new URLSearchParams(location.search).has("intakeHandoff")'),false,
   'launch marker must be removed from URL');
 await evaluate('(()=>{window.confirm=()=>true;document.getElementById("intake-apply").click()})()');
 const directlyImported=await until(async()=>evaluate('document.getElementById("field-prospect")?.value==="Example customer"'),
  'one-click survey import applied');
 assert.equal(directlyImported,true);
 assert.equal(await evaluate('document.getElementById("field-monthlyFee").value'),"",
  'direct import must not inherit sample budget');
 assert.equal(await evaluate('document.getElementById("field-baselineWinRatePct").value'),"25");
 assert.equal(await evaluate('document.getElementById("baseline-source-win").textContent.includes("Published reference")'),true);
 await evaluate('document.querySelector("[data-workbench-nav=present]").click()');
 assert.match(await evaluate('document.getElementById("reveal-description").textContent'),/published references/i);
 assert.match(await evaluate('document.getElementById("present-evidence").textContent'),/published references/);
 assert.match(await evaluate('document.getElementById("present-reference-sources").textContent'),/https:\/\/example\.org\/research/);
 assert.match(await evaluate('document.getElementById("present-reference-sources").textContent'),/not measured customer outcomes/);
 assert.match(await evaluate('document.getElementById("present-reference-sources").textContent'),/END-OF-APPLICABILITY/,
   'full published reference applicability must remain visible in Present and printed output');
 assert.ok(await evaluate('Array.from(document.querySelectorAll("#evidence-register input")).some(el=>el.maxLength===2048)'),
   'Workbench source editor must retain complete published citation length');
 // Saved-file fallback is independent of session handoff.
 await command('Page.navigate',{url:'http://127.0.0.1:4174/workbench.html'});
 const workbenchReady=await until(async()=>evaluate('!!document.getElementById("import-intake-file")&&!!document.getElementById("field-prospect")'),
   'workbench ready for survey handoff');
 assert.equal(workbenchReady,true);
 const fileExpression='(()=>{const json='+JSON.stringify(surveyJson)+';'+
  'const file=new File([json],"customer-intake.json",{type:"application/json"});'+
  'const transfer=new DataTransfer();transfer.items.add(file);'+
  'const input=document.getElementById("import-intake-file");input.files=transfer.files;'+
  'input.dispatchEvent(new Event("change",{bubbles:true}));})()';
 await evaluate(fileExpression);
 const intakeDialogReady=await until(async()=>evaluate('document.getElementById("intake-import-dialog")?.open===true'),
   'canonical import review dialog');
 assert.equal(intakeDialogReady,true);
 assert.match(await evaluate('document.getElementById("intake-preview").textContent'),/meetingCloseRatePct/);
 assert.equal(await evaluate('document.getElementById("cost").textContent'),"$79,200",
  'preview must not replace the prior model before explicit confirmation');
 const importShot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 await writeFile(join(output,'standalone-survey-import-review.png'),Buffer.from(importShot.data,'base64'));
 await evaluate('(()=>{window.confirm=()=>true;document.getElementById("intake-apply").click()})()');
 const importedReady=await until(async()=>evaluate('document.getElementById("field-prospect")?.value==="Example customer"'),
  'imported survey customer');
 assert.equal(importedReady,true);
 assert.equal(await evaluate('document.getElementById("field-avgDealValue").value'),"14000");
 assert.equal(await evaluate('document.getElementById("field-annualProposals").value'),"120");
 assert.equal(await evaluate('document.getElementById("field-baselineWinRatePct").value'),"25");
 assert.equal(await evaluate('document.getElementById("field-monthlyFee").value'),"",
  'fictional monthly fee must never become a customer fact');
 assert.equal(await evaluate('document.getElementById("cost").textContent'),"Needs input");
 assert.equal(await evaluate('document.body.dataset.stage'),"discover");
 await evaluate('document.querySelector("[data-edit-baseline=avgDealValue]").click()');
 assert.equal(await evaluate('document.getElementById("tab-performance").getAttribute("aria-selected")'),"true");
 assert.equal(await evaluate('document.activeElement.id'),"field-avgDealValue");
 await evaluate('(()=>{const f=document.getElementById("field-avgDealValue");f.value="16000";f.dispatchEvent(new Event("input",{bubbles:true}))})()');
 assert.equal(await evaluate('document.getElementById("baseline-deal").textContent'),"$16,000");
 await evaluate('document.getElementById("export-json").click()');
 const modelFile="sandler-roi-example-customer.json";
 assert.equal(await until(async()=>(await readdir(downloadDir)).includes(modelFile),
   'workbench canonical v3 JSON export'),true);
 const savedModel=JSON.parse(await readFile(join(downloadDir,modelFile),'utf8'));
 assert.equal(savedModel.schema,"sandler-roi/3");
 assert.equal(savedModel.intake.responses.meetingCloseRatePct.value,20);
 assert.equal(savedModel.intake.responses.proposalWinRatePct.value,25);
 assert.equal(savedModel.intake.responses.averageDealValue.value,14000,
  'source survey remains preserved after the workbench override');
 assert.equal(savedModel.inputs.avgDealValue,"16000",
  'John can modify the working baseline after importing the survey');
 assert.equal(savedModel.evidence.avgDealValue.status,"unconfirmed",
  'revised baseline must not retain old customer confirmation');
 assert.equal(savedModel.inputs.monthlyFee,"");
 // VIP design review routes must remain separate from actual customer workflows.
 for(const width of [1440,390]){
  await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  await command('Page.navigate',{url:'http://127.0.0.1:4174/concepts/'});
  await until(()=>evaluate('document.querySelectorAll(".gallery-card").length===3'),'concept gallery');
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'gallery overflow');
  const galleryShot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(output,'vip-gallery-'+width+'.png'),Buffer.from(galleryShot.data,'base64'));
  for(const id of ['reserve','atelier','horizon']){
   await evaluate('location.hash='+JSON.stringify(id));
   await until(()=>evaluate('document.querySelector("#'+id+'").hidden===false'),'concept '+id);
   assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,id+' arrival overflow');
   assert.equal(await evaluate('document.querySelectorAll("input,form").length'),0,'preview must not accept credentials');
   await evaluate('document.querySelector(".skip").click()');
   assert.equal(await evaluate('location.hash'), '#'+id,'skip preserves selected concept');
   assert.equal(await evaluate('document.activeElement.id'),'main','skip moves focus');
   await sleep(300);
   const shot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
   await writeFile(join(output,'vip-'+id+'-arrival-'+width+'.png'),Buffer.from(shot.data,'base64'));
   await evaluate('document.querySelector("#'+id+' [data-open]").click()');
   assert.equal(await evaluate('document.querySelector("#'+id+' [data-view=workspace]").hidden'),false);
   assert.equal(await evaluate('document.querySelectorAll("#'+id+' .tool").length'),5);
   await evaluate('document.querySelector(".skip").click()');
   assert.equal(await evaluate('document.querySelector("#'+id+' [data-view=workspace]").hidden'),false,'skip preserves workspace');
   assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,id+' workspace overflow');
   await sleep(300);
   const workShot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
   await writeFile(join(output,'vip-'+id+'-workspace-'+width+'.png'),Buffer.from(workShot.data,'base64'));
   await evaluate('document.querySelector("#'+id+' [data-journey]").click()');
   await evaluate('document.querySelector("#'+id+' [data-next]").click()');
   assert.equal(await evaluate('document.querySelector("#'+id+' [data-stage-title]").textContent'),'Model');
   await evaluate('document.querySelector("#'+id+' [data-prev]").click()');
   assert.equal(await evaluate('document.querySelector("#'+id+' [data-stage-title]").textContent'),'Discover');
   await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
   assert.equal(await evaluate('getComputedStyle(document.querySelector("#'+id+' [data-progress]")).transitionDuration'),'0s');
   await command('Emulation.setEmulatedMedia',{features:[]});
   await evaluate('location.hash="gallery"');
   await until(()=>evaluate('document.querySelector("#gallery").hidden===false'),'back to gallery');
  }
 }
 assert.deepEqual(exceptions,[],'Unexpected browser JavaScript exceptions');
 console.log('REAL BROWSER ACCEPTANCE PASS: Chromium rendered geometry, 4 tabs, desktop scroll budget, mobile overflow, Present nav.');
}finally{
 if(ws&&ws.readyState===WebSocket.OPEN)ws.close();
 if(releaseServer)await new Promise(resolve=>releaseServer.close(resolve));
 server.kill('SIGTERM');
 browser.kill('SIGTERM');
 // Chrome still writes its user profile while closing; await termination
 // before removal, with bounded retries for asynchronous filesystem cleanup.
 if(browser.exitCode===null&&browser.signalCode===null){
  await Promise.race([
   new Promise(resolve=>browser.once('exit',resolve)),
   sleep(2000)
  ]);
 }
 await rm(profile,{recursive:true,force:true,maxRetries:12,retryDelay:100});
}
