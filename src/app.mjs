import { DEFAULT_INPUTS, SCENARIOS, DEFAULT_ACTIVE, calculate, calculatePipelineBridge, calculateConservativeOutlook, modelConfiguration, calculateWeightedPipeline, PIPELINE_STAGES, parseValue, MONEY, PERCENT } from "./roi.mjs";
import { BASELINE_FIELDS, EVIDENCE_STATUSES, MAX_EVIDENCE_SOURCE_LENGTH, defaultEvidence, normalizeEvidence, requiredEvidenceKeys, assessEvidence } from "./evidence.mjs";
import { CSV_FIELDS, CSV_LABELS, CSV_TEMPLATE_HEADERS, prepareCSV, suggestMapping, mappedCSVPreview, buildCSVImport } from "./csv-import.mjs";
import {behaviorJourney} from "./story.mjs";
import {customerCopy} from "./customer-copy.mjs";
import {initCustomerFiles} from "./customer-files.mjs";
import {initDevelopmentFeedback} from "./feedback.mjs";
import {validateIntake} from "./intake-contract.mjs";
import {buildWorkbenchFromIntake} from "./intake-bridge.mjs";
import {consumeIntakeHandoff} from "./intake-handoff.mjs";

const clone = object => JSON.parse(JSON.stringify(object));
let inputs=clone(DEFAULT_INPUTS);
let evidence=defaultEvidence(inputs);
let scenarios=clone(SCENARIOS);
let active=clone(DEFAULT_ACTIVE);
let selected="expected";
let modelMode="comprehensive";
let intakePath="example";
const effective=(scenario)=>modelConfiguration(modelMode,scenario,active);
const modelResult=(scenario)=>{const c=effective(scenario);return calculate(inputs,c.scenario,c.enabled);};
const modelOutlook=()=>{const c=effective(scenarios.conservative);return calculateConservativeOutlook(inputs,c.scenario,c.enabled);};
const effectiveActive=()=>effective(scenarios[selected]).enabled;
let intakeRecord=null, pendingIntake=null;
let currentStep="discover", priorStep="compare", presentationSeen=false;
let discoveryPanel="engagement";
let pendingCSV=null, csvMapping={};
const $=id=>document.getElementById(id);
const JOURNEY={
  discover:{label:"01 / DISCOVER",title:"Start with the customer's numbers.",
    description:"Build the discussion around the customer's numbers, confirming each figure's source and assumptions.",
    next:"Model the opportunity"},
  model:{label:"02 / MODEL",title:"Explore changes in selling behavior.",
    description:"Test realistic changes to win rates, pricing discipline, accounts, onboarding, and renewals. The financial outcome comes at the end.",
    next:"Review the assumptions"},
  compare:{label:"03 / REVIEW",title:"Do the inputs and proposed changes make sense?",
    description:"Review baseline figures, source evidence, potential behavior changes, and investment before presenting the case.",
    next:"Reveal the business case"},
  present:{label:"04 / PRESENT",title:"Show the difference the changes could make.",
    description:"Connect current performance to modeled operating changes and the potential investment case. Nothing here is guaranteed.",
    next:"Return to modeling"}
};

const DISCOVERY_SECTIONS={
  engagement:"Define the engagement and program investment.",
  performance:"Check baseline pricing, proposal, account, onboarding and renewal metrics.",
  pipeline:"Optional pipeline modeling. These figures are not added to ROI.",
  evidence:"Inspect sources and confidence before presenting financial claims."
};
function setDiscoverPanel(key,{focusTab=false}={}){
  if(!Object.hasOwn(DISCOVERY_SECTIONS,key))return;
  discoveryPanel=key;
  let activeTab;
  document.querySelectorAll("[data-discover-tab]").forEach(button=>{
    const selected=button.dataset.discoverTab===key;
    button.setAttribute("aria-selected",String(selected));
    button.setAttribute("tabindex",selected?"0":"-1");
    if(selected)activeTab=button;
  });
  document.querySelectorAll("[data-discover-panel]").forEach(panel=>{
    const selected=panel.dataset.discoverPanel===key;
    panel.hidden=!selected;
    // Explicit DOM state, not a CSS-only hint: a non-active panel is removed
    // from both layout and keyboard accessibility, even before CSS loads.
    if(selected)panel.removeAttribute("hidden");
    else panel.setAttribute("hidden","");
  });
  put("discover-panel-hint",DISCOVERY_SECTIONS[key]);
  const aside=document.querySelector(".side");
  if(aside)aside.scrollTop=0;
  if(focusTab)activeTab?.focus();
}

function setStep(key){
  if(!Object.prototype.hasOwnProperty.call(JOURNEY,key))return;
  if(key==="present"&&currentStep!=="present")priorStep=currentStep;
  currentStep=key;
  if(key==="present")presentationSeen=true;
  document.body.dataset.stage=key;
  const step=JOURNEY[key];
  put("step-eyebrow",step.label);put("step-title",step.title);
  put("step-description",step.description);put("step-next",step.next);
  const stages=Object.keys(JOURNEY),currentIndex=stages.indexOf(key);
  $("journey-timeline").setAttribute("data-current",key);
  document.querySelectorAll("[data-workbench-nav]").forEach(button=>{
    const index=stages.indexOf(button.dataset.workbenchNav);
    button.setAttribute("data-timeline-state",index===currentIndex?"current":
      index<currentIndex?"previous":"upcoming");
    if(index===currentIndex)button.setAttribute("aria-current","step");
    else if(typeof button.removeAttribute==="function")button.removeAttribute("aria-current");
    else button.setAttribute("aria-current","false");
  });
  $("present").textContent=key==="present"?"Exit presentation":"Present case";
  $("present").setAttribute("aria-pressed",String(key==="present"));
  render();
}


const inputSpecs = {
  prospect:["Customer name or organization","text","Person or organization whose figures are being modeled"],
  consultant:["Advisory representative","text","Person presenting"],
  monthlyFee:["Monthly program fee","number","USD / month"],
  programMonths:["Evaluation period","number","Months; modeled benefits are prorated"],
  setupFee:["One-time implementation cost","number","USD"],
  participantCount:["People trained","number","For proposal context"],
  yearOneInvestment:["Year one total investment","number","USD, include applicable one-time and recurring costs"],
  yearOneBenefitPct:["Year one share of annual reference","number","0–100%; explicit realization assumption"],
  yearTwoInvestment:["Year two total investment","number","USD; include only costs applicable in year two"],
  yearTwoBenefitPct:["Year two share of annual reference","number","0–100%; do not assume continued benefits"],
  businessChallenges:["Business challenges","text","Customer-stated; optional"],
  businessObjectives:["Business objectives","text","Customer-stated; optional"],
  trainingHoursPerPerson:["Hours of training per person","number","Total paid hours during the modeled period"],
  participantHourlyCost:["Hourly employee cost","number","Loaded hourly rate in USD"],
  additionalMonthlyCost:["Other recurring monthly costs","number","Additional monthly program costs in USD"],
  travelCost:["Travel and logistics","number","USD total during modeled period"],
  technologyCost:["Technology and licenses","number","USD total during modeled period"],
  adminCost:["Coaching and administration","number","USD total during modeled period"],
  otherCost:["Other implementation costs","number","USD total during modeled period"],
  discountedRevenue:["Annual discount-affected revenue","number","USD / year"],
  priceProfitFlowPct:["Incremental price contribution","number","% flowing to profit; often high, but validate"],
  annualProposals:["Annual commercial proposals","number","Proposal count per year"],
  baselineWinRatePct:["Current win rate","number","% of proposals won"],
  avgDealValue:["Average deal revenue","number","USD per deal"],
  grossMarginPct:["Incremental gross margin","number","% contribution from added sales"],
  newAccountsAnnualValue:["One national-account annual value","number","USD / year per account"],
  newHires:["New sellers per year","number","Hires eligible for ramp acceleration"],
  rampMonths:["Current onboarding ramp","number","Months to full productivity"],
  annualSellerRevenue:["Annual sales per productive seller","number","USD / fully productive seller"],
  baselineRenewalRatePct:["Current revenue renewal rate","number","% of eligible renewal revenue retained, excluding expansion and price increases"],
  annualRenewalEligibleRevenue:["Annual revenue due for renewal","number","USD/year from existing contracts eligible to renew, before renewals or churn"],
  renewalMarginPct:["Renewal contribution margin","number","% incremental contribution on retained renewal revenue"],
  quotaAttainmentPct:["Sales reps hitting quota","number","% of salespeople achieving their quota; record period and definition in Evidence"],
  ...Object.fromEntries(PIPELINE_STAGES.map(stage=>[stage.key,[stage.label+" · "+Math.round(stage.weight*100)+"%","number","Aggregate open USD at this stage; no individual deal records"]])),
  pipelineValue:["Qualified pipeline amount","number","Customer-specific USD, not booked revenue"],
  pipelinePeriodWeeks:["Pipeline observation period","number","Weeks; not automatically annualized"],
  pipelineRevenueConversionPct:["Projected revenue realization","number","% of pipeline expected to close, not a case-study benchmark"],
  pipelineAttributionPct:["Scenario attribution factor","number","% allocated to this illustrative hypothesis; not proof of causality"]
};
const groups=[
  {title:"Pricing discipline", keys:["discountedRevenue","priceProfitFlowPct"]},
  {title:"Pipeline conversion", keys:["annualProposals","baselineWinRatePct","avgDealValue","grossMarginPct"]},
  {title:"National accounts", keys:["newAccountsAnnualValue"]},
  {title:"Sales onboarding", keys:["newHires","rampMonths","annualSellerRevenue"]},
  {title:"Customer renewals (optional)", keys:["baselineRenewalRatePct","annualRenewalEligibleRevenue","renewalMarginPct"]}
];
const assumptionSpecs={
  pricePoints:["Price improvement","Percentage points held"],
  priceCapturePct:["Price attribution / realization","% of modeled improvement realized"],
  winPoints:["Win-rate improvement","Percentage points gained"],
  winCapturePct:["Win-rate attribution / realization","% realized"],
  nationalAccounts:["Additional major accounts","Accounts signed"],
  accountFirstYearPct:["Account revenue capture","% of a full year's account revenue"],
  accountCapturePct:["Account attribution / realization","% realized"],
  rampMonthsSaved:["Faster new-hire ramp","Months saved per seller"],
  rampCapturePct:["Ramp attribution / realization","% realized"],
  renewalPoints:["Renewal-rate improvement","Percentage points added to the current rate; blank = not modeled"],
  renewalCapturePct:["Renewal improvement realization","% of proposed delta assumed achieved (not measured)"],
  targetAnnualProposals:["Future annual proposal count","Optional alternative; blank keeps current count"],
  targetAvgDealValue:["Future average order value","Optional USD per closed-won order; blank keeps current value"],
  overlapPct:["Overlapping sales outcomes","% deduction from combined win-rate + major-account value"]
};
const leverSpecs={
  pricing:["Price retention","Fewer unnecessary discounts"],
  wins:["Better win rates","More business from existing proposals"],
  accounts:["National / major accounts","Larger multi-site customer relationships"],
  ramp:["Faster sales onboarding","Productivity gained from shorter ramp"]
};

// References are optional proxies, never measured customer figures or automatic inputs.
const STARTING_REFERENCES=Object.freeze({
 baselineWinRatePct:{value:21,label:"21% · published reference",source:"HubSpot 2024 Sales Trends Report (2023 results): average sales win rate 21%; broad survey, not sector-specific and denominator may differ from proposals. Use only as a rough proxy after checking fit. https://blog.hubspot.com/sales/sales-statistics"},
 quotaAttainmentPct:{value:16,label:"16% · historical survey reference",source:"Salesforce sixth State of Sales (July 2024): 84% of surveyed reps missed quota in the prior year, implying 16% met it. Broad survey, not a current customer or sector measure. https://www.salesforce.com/news/stories/sales-ai-statistics-2024/"}
});
function field(key,parent,source,update,descriptor) {
  const spec=descriptor[key];
  const wrap=document.createElement("div");wrap.className="field";
  const label=document.createElement("label");
  const id="field-"+key;label.htmlFor=id;label.textContent=spec[0];
  const input=document.createElement("input");input.id=id;input.type=spec[1]||"number";
  input.value=source[key]??"";
  if(input.type==="number"){input.step="any";input.min="0";}
  input.addEventListener("input",()=>{
    update(key,input.value);
    if(source===inputs && Object.prototype.hasOwnProperty.call(BASELINE_FIELDS,key)){
      evidence[key]={status:"unconfirmed",source:""};
      renderEvidenceEditor();
    }
    render();
  });
  const hint=document.createElement("div");hint.className="hint";hint.textContent=spec[2]||"";
  wrap.append(label,input,hint);
  const baseline=source===inputs?STARTING_REFERENCES[key]:null;
  const example=source===scenarios[selected]?SCENARIOS[selected][key]:undefined;
  const suggestion=baseline||((typeof example==="number"&&Number.isFinite(example))?{value:example,label:String(example)+" · example assumption",source:"Marin illustrative scenario assumption. Not an industry benchmark or a proven improvement."}:null);
  if(suggestion){
    input.placeholder=String(suggestion.value);
    const row=document.createElement("div");row.className="field-suggestion";
    const info=document.createElement("span");info.textContent=suggestion.label;
    const use=document.createElement("button");use.type="button";use.className="use-suggestion";use.textContent="Use "+suggestion.value;
    use.setAttribute("aria-label","Use suggested "+spec[0]+": "+suggestion.value);
    use.title=suggestion.source;
    const why=document.createElement("details");const summary=document.createElement("summary");summary.textContent="About this value";const explanation=document.createElement("p");explanation.textContent=suggestion.source;why.append(summary,explanation);
    use.addEventListener("click",()=>{
      input.value=String(suggestion.value);update(key,input.value);
      if(baseline){evidence[key]={status:"external-reference",source:suggestion.source};renderEvidenceEditor();}
      render();
    });
    row.append(info,use,why);wrap.append(row);
  }
  parent.append(wrap);
}

function renderEvidenceEditor(){
  const container=$("evidence-register");container.replaceChildren();
  const keys=requiredEvidenceKeys(inputs,effectiveActive());
  const pipelineKeys=["pipelineValue","pipelinePeriodWeeks","pipelineRevenueConversionPct","pipelineAttributionPct"];
  keys.push("quotaAttainmentPct");
  if(PIPELINE_STAGES.some(stage=>inputs[stage.key]!==""&&inputs[stage.key]!==null&&inputs[stage.key]!==undefined))keys.push(...PIPELINE_STAGES.map(stage=>stage.key));
  if(modelMode!=="quick"&&pipelineKeys.some(key=>inputs[key]!=="" && inputs[key]!==null))
    for(const key of pipelineKeys)keys.push(key);
  const renewalKeys=["baselineRenewalRatePct","annualRenewalEligibleRevenue","renewalMarginPct"];
  if(modelMode!=="quick"&&renewalKeys.some(key=>inputs[key]!==""&&inputs[key]!==null&&inputs[key]!==undefined))
    for(const key of renewalKeys)keys.push(key);
  for(const key of [...new Set(keys)]){
    const record=evidence[key]||{status:"unconfirmed",source:""};
    const row=document.createElement("div");row.className="field evidence-entry";
    const label=document.createElement("label");label.textContent=BASELINE_FIELDS[key]||key;
    const select=document.createElement("select");
    select.setAttribute("aria-label","Evidence status: "+label.textContent);
    for(const [status,name] of Object.entries(EVIDENCE_STATUSES)){
      const option=document.createElement("option");option.value=status;option.textContent=name;
      select.append(option);
    }
    select.value=record.status;
    const source=document.createElement("input");
    source.type="text";source.maxLength=MAX_EVIDENCE_SOURCE_LENGTH;source.value=record.source||"";
    source.placeholder="Source reference, date or owner (if any)";
    source.setAttribute("aria-label","Source reference: "+label.textContent);
    select.addEventListener("change",()=>{evidence[key]={...evidence[key],status:select.value};render();});
    source.addEventListener("input",()=>{evidence[key]={...evidence[key],source:source.value};render();});
    row.append(label,select,source);container.append(row);
  }
}
function renderCostMode(){
  const area=$("cost-mode");area.replaceChildren();
  const label=document.createElement("label");label.htmlFor="cost-mode-select";label.textContent="Investment basis";
  const select=document.createElement("select");select.id="cost-mode-select";
  for(const [value,name] of [["fees","Program fees only"],["expanded","Expanded cost estimate"]]){
    const option=document.createElement("option");option.value=value;option.textContent=name;select.append(option);
  }
  select.value=inputs.costMode;
  select.addEventListener("change",()=>{inputs.costMode=select.value;renderFields();render();});
  const note=document.createElement("div");note.className="hint";
  note.textContent="Expanded mode requires a value or explicit zero for each category. This cannot certify every real-world cost.";
  area.append(label,select,note);
  const extra=$("expanded-cost-fields");extra.replaceChildren();
  extra.classList.toggle("hidden",inputs.costMode!=="expanded");
  if(inputs.costMode==="expanded"){
    for(const key of ["trainingHoursPerPerson","participantHourlyCost","additionalMonthlyCost",
      "travelCost","technologyCost","adminCost","otherCost"])
      field(key,extra,inputs,(k,v)=>{inputs[k]=v;},inputSpecs);
  }
}

function renderFields(){
  $("identity-fields").replaceChildren();
  $("cost-fields").replaceChildren();
  $("baseline-fields").replaceChildren();
  for(const key of ["prospect","consultant"]) field(key,$("identity-fields"),inputs,(k,v)=>{inputs[k]=v;},inputSpecs);
  for(const key of ["monthlyFee","programMonths","setupFee","participantCount"]) field(key,$("cost-fields"),inputs,(k,v)=>{inputs[k]=v;},inputSpecs);
  renderCostMode();
  $("outlook-fields").replaceChildren();$("decision-context-fields").replaceChildren();
  for(const key of ["yearOneInvestment","yearOneBenefitPct","yearTwoInvestment","yearTwoBenefitPct"])field(key,$("outlook-fields"),inputs,(k,v)=>{inputs[k]=v;},inputSpecs);
  for(const key of ["businessChallenges","businessObjectives"])field(key,$("decision-context-fields"),inputs,(k,v)=>{inputs[k]=v;},inputSpecs);
  for(const group of groups){
    const det=document.createElement("details");det.open=group.title===(modelMode==="quick"?"Pipeline conversion":"Pricing discipline");
    det.hidden=modelMode==="quick"&&group.title!=="Pipeline conversion";
    const summary=document.createElement("summary");summary.textContent=group.title;
    const inside=document.createElement("div");inside.className="inside";
    for(const key of group.keys) field(key,inside,inputs,(k,v)=>{inputs[k]=v;},inputSpecs);
    det.append(summary,inside);$("baseline-fields").append(det);
  }
  $("quota-fields").replaceChildren();
  field("quotaAttainmentPct",$("quota-fields"),inputs,(k,v)=>{inputs[k]=v;},inputSpecs);
  $("weighted-pipeline-fields").replaceChildren();
  for(const stage of PIPELINE_STAGES)field(stage.key,$("weighted-pipeline-fields"),inputs,(k,v)=>{inputs[k]=v;},inputSpecs);
  $("pipeline-fields").replaceChildren();
  for(const key of ["pipelineValue","pipelinePeriodWeeks","pipelineRevenueConversionPct","pipelineAttributionPct"])
    field(key,$("pipeline-fields"),inputs,(k,v)=>{inputs[k]=v;},inputSpecs);
  $("evidence-notes").value=inputs.notes||"";
  renderEvidenceEditor();
}
function renderAssumptions(){
  const target=$("assumptions");target.replaceChildren();
  const sections=[
    ["Price realization",["pricePoints","priceCapturePct"]],
    ["Proposal conversion",["winPoints","winCapturePct"]],
    ["Major accounts",["nationalAccounts","accountFirstYearPct","accountCapturePct"]],
    ["Seller ramp",["rampMonthsSaved","rampCapturePct"]],
    ["Customer renewal improvement (optional)",["renewalPoints","renewalCapturePct"]],
    ["Proposal efficiency (separate sensitivity)",["targetAnnualProposals","targetAvgDealValue"]],
    ["Overlap adjustment",["overlapPct"]]
  ];
  for(const [name,keys] of sections){
    const group=document.createElement("fieldset");group.className="assumption-group";
    group.hidden=modelMode==="quick"&&!keys.includes("winPoints")&&!keys.includes("targetAnnualProposals");
    const title=document.createElement("legend");title.textContent=name;group.append(title);
    if(keys.includes("renewalPoints")){
      const note=document.createElement("p");note.className="section-note";note.id="model-renewal-baseline";
      const edit=document.createElement("button");edit.type="button";edit.className="edit-assumptions";
      edit.textContent="Edit current renewal baseline in Discover";
      edit.addEventListener("click",()=>focusBaseline("baselineRenewalRatePct"));
      group.append(note,edit);
    }
    for(const key of keys){
      const descriptor={[key]:[assumptionSpecs[key][0],"number",assumptionSpecs[key][1]]};
      field(key,group,scenarios[selected],(k,v)=>{scenarios[selected][k]=v;},descriptor);
    }
    target.append(group);
  }
}
const DRIVER_ASSUMPTIONS={pricing:["pricePoints","priceCapturePct"],wins:["winPoints","winCapturePct"],accounts:["nationalAccounts","accountFirstYearPct","accountCapturePct"],ramp:["rampMonthsSaved","rampCapturePct"],renewal:["renewalPoints","renewalCapturePct"]};
function focusAssumption(name){
  const field=$("field-"+DRIVER_ASSUMPTIONS[name][0]);
  if(!field)return;
  field.focus();
  field.scrollIntoView?.({block:"center",behavior:"smooth"});
}
function editAssumptionsButton(name,label){
  const button=document.createElement("button");button.type="button";button.className="edit-assumptions";
  button.textContent="Edit assumptions";button.setAttribute("aria-label","Edit assumptions: "+label);
  button.addEventListener("click",()=>focusAssumption(name));
  return button;
}
function assumptionSummary(name){
  const scenario=scenarios[selected];
  return DRIVER_ASSUMPTIONS[name].map(key=>assumptionSpecs[key][0]+": "+(scenario[key]===""?"Not set":scenario[key])+
    (scenario[key]===""?"":key.endsWith("Pct")?"%":key.endsWith("Points")?" pts":key==="rampMonthsSaved"?" months":"")).join(" · ");
}
function item(name,value,enabled){
  const row=document.createElement("div");row.className="lever";
  const checkWrap=document.createElement("label");checkWrap.className="toggle";
  const check=document.createElement("input");check.type="checkbox";check.checked=enabled;
  check.id="include-driver-"+name;
  check.setAttribute("aria-label","Include "+leverSpecs[name][0]);
  check.addEventListener("change",()=>{active[name]=check.checked;renderEvidenceEditor();render();$("include-driver-"+name)?.focus();});
  const checkLabel=document.createElement("span");checkLabel.className="driver-check-label";checkLabel.textContent=enabled?"Included":"Excluded";
  checkWrap.append(check,checkLabel);
  const description=document.createElement("div");
  const head=document.createElement("div");head.className="lever-title";head.textContent=leverSpecs[name][0];
  const sub=document.createElement("div");sub.className="lever-sub";sub.textContent=leverSpecs[name][1];
  description.append(head,sub);
  const amount=document.createElement("div");amount.style.textAlign="right";
  const m=document.createElement("div");m.className="money";m.textContent=!enabled?"Excluded":value.status==="ready"?"Ready to model":"Needs input";
  const state=document.createElement("div");state.className="status";
  if(value.status==="needs-input"||value.status==="invalid")state.textContent="Check assumptions and inputs";
  const summary=document.createElement("div");summary.className="lever-assumption-summary";summary.textContent=assumptionSummary(name);
  description.append(summary);
  amount.append(m,state,editAssumptionsButton(name,leverSpecs[name][0]));row.append(checkWrap,description,amount);return row;
}
function put(id,text){$(id).textContent=text;}
const baselineText=(key,format=value=>String(value))=>{
  const checked=parseValue(inputs[key],key);
  return checked.error?"Needs input":format(checked.value);
};
function renderBehavior(id,rows){
  const container=$(id);container.replaceChildren();
  if(!rows.length){
    const note=document.createElement("p");note.className="section-note";
    note.textContent="No operating hypotheses selected.";
    container.append(note);return;
  }
  for(const item of rows){
    const card=document.createElement("div");card.className="behavior-item";
    const title=document.createElement("h3");title.textContent=item.label;
    const flow=document.createElement("div");flow.className="behavior-flow";
    const before=document.createElement("div");before.className="behavior-state";
    const previousLabel=document.createElement("span");previousLabel.textContent="Current baseline";
    const previous=document.createElement("strong");previous.textContent=item.current;
    before.append(previousLabel,previous);
    const arrow=document.createElement("span");arrow.className="behavior-arrow";
    arrow.textContent="→";arrow.setAttribute("aria-hidden","true");
    const future=document.createElement("div");future.className="behavior-state future";
    const futureLabel=document.createElement("span");futureLabel.textContent="If assumptions hold";
    const outcome=document.createElement("strong");outcome.textContent=item.possible;
    future.append(futureLabel,outcome);
    flow.append(before,arrow,future);
    const delta=document.createElement("p");delta.className="behavior-delta";
    delta.textContent=item.complete?item.change:"Missing or invalid input; no change assumed.";
    card.append(title,flow,delta);container.append(card);
  }
}

function simplePaybackDisplay(months,horizon,{compact=false}={}){
  if(months===null || !Number.isFinite(months))return "N/A";
  const suffix=Number.isFinite(Number(horizon)) && months>Number(horizon)+1e-9?"†":"";
  return months.toFixed(1)+(compact?" mo":" months")+suffix;
}
function breakEvenDisplay(result){
  if(result.breakEvenPricePoints!==null)return result.breakEvenPricePoints.toFixed(3)+" pts";
  switch(result.breakEvenStatus){
    case "outside-supported-range":return "Above 100 pts";
    case "no-eligible-pricing-revenue":return "No pricing base";
    default:return "N/A";
  }
}

function render(){
  document.querySelectorAll("[data-scenario]").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.scenario===selected)));
  const config=effective(scenarios[selected]),scenario=config.scenario,result=modelResult(scenarios[selected]);
  const selectedDrivers=config.enabled;
  document.body.dataset.modelMode=modelMode;
  $("model-mode").value=modelMode;
  $("quick-start").hidden=modelMode!=="quick";
  put("intake-path-label",({example:"Example · not customer data",manual:"Manual entry · your figures",file:"Saved file · check your figures",survey:"Discovery answers · check missing figures",csv:"Spreadsheet · check imported figures"})[intakePath]);
  put("mode-notice",modelMode==="quick"?"Quick business case: only proposal win-rate contribution enters ROI. Optional volume and order-value sensitivity is separate. Advanced assumptions are preserved.":"Comprehensive analysis: include relevant drivers and review overlap before presenting.");
  put("report-mode",modelMode==="quick"?"Quick business case · Win-rate contribution only":"Comprehensive analysis · Selected value drivers");
  const customer=customerCopy(inputs.prospect);
  put("step-title",{
    discover:"Start with "+customer.possessive+" numbers.",
    model:"Explore what could change for "+customer.subject+".",
    compare:"Review "+customer.possessive+" figures and assumptions.",
    present:"Present "+customer.possessive+" potential business case."
  }[currentStep]);
  put("baseline-title",customer.leadPossessive+" starting point");
  put("prospect-title","Current baseline figures · source status shown below");
  put("baseline-description","Confirm the sources of these figures before treating them as established performance.");
  put("budget-title",customer.leadPossessive+" modeled program investment");
  put("performance-title",customer.leadPossessive+" current performance");
  put("pipeline-input-title",customer.leadPossessive+" pipeline context");
  put("evidence-title","04 · Evidence and confidence for "+customer.subject);
  put("model-ownership-title","What could improve for "+customer.subject+"?");
  put("review-title","Review "+customer.possessive+" figures and assumptions");
  put("review-description","Confirm the current figures, proposed improvements and investment with the customer before reviewing modeled financial results.");
  put("reveal-heading","Where "+customer.subject+" stands. What could change.");
  const requiredReferenceKeys=requiredEvidenceKeys(inputs,selectedDrivers).filter(key=>evidence[key]?.status==="external-reference");
  const referenceCount=requiredReferenceKeys.length;
  put("reveal-description",referenceCount
    ? "Some baselines use published references, not this customer's measured results. Modeled future outcomes are hypotheses, not achieved results."
    : "Current values are customer-entered or explicitly illustrative; possible future results are modeled hypotheses, not achieved outcomes.");
  put("scenario-owner-heading",customer.leadPossessive+" modeled financial outcomes");
  put("present-driver-heading","What could create value for "+customer.subject+"?");
  put("pitch-title",customer.leadPossessive+" potential business case");
  $("scenario-table").setAttribute("aria-label",
    customer.leadPossessive+" illustrative financial comparison of three scenarios");
  put("baseline-win",baselineText("baselineWinRatePct",v=>v.toFixed(1)+"%"));
  put("baseline-proposals",baselineText("annualProposals",v=>new Intl.NumberFormat("en-US").format(v)));
  put("baseline-deal",baselineText("avgDealValue",MONEY));
  put("baseline-ramp",baselineText("rampMonths",v=>v.toFixed(1)+" months"));
  const provenanceLabel=key=>{
    const record=evidence[key]||{};
    switch(record.status){
      case "external-reference":return "Published reference · inspect source in Evidence";
      case "prospect-reported":return "Customer-reported · not independently verified";
      case "finance-reviewed":return "Finance-reviewed (user-declared)";
      case "document-cited":return "Document cited (user-declared)";
      case "illustrative":return "Illustrative example";
      case "conservative-estimate":return "Conservative estimate · inspect rationale in Evidence";
      default:return "Unconfirmed";
    }
  };
  put("baseline-source-win",provenanceLabel("baselineWinRatePct"));
  put("baseline-source-proposals",provenanceLabel("annualProposals"));
  put("baseline-source-deal",provenanceLabel("avgDealValue"));
  put("baseline-source-ramp",provenanceLabel("rampMonths"));
  put("baseline-quota",baselineText("quotaAttainmentPct",v=>v.toFixed(1)+"%"));
  put("baseline-source-quota",provenanceLabel("quotaAttainmentPct"));
  put("brief-quota",baselineText("quotaAttainmentPct",v=>v.toFixed(1)+"%")+" · "+provenanceLabel("quotaAttainmentPct"));
  const renewal=result.renewal;
  put("baseline-renewal",baselineText("baselineRenewalRatePct",v=>v.toFixed(1)+"%"));
  put("baseline-source-renewal",provenanceLabel("baselineRenewalRatePct"));
  $("baseline-renewal-card").hidden=modelMode==="quick"||!renewal.visible;
  put("model-renewal-baseline","Current revenue renewal rate (Discover): "+baselineText("baselineRenewalRatePct",v=>v.toFixed(1)+"%")+
    ". "+provenanceLabel("baselineRenewalRatePct")+". This is not a scenario assumption.");
  const renewalProblems=renewal.problems.map(p=>(inputSpecs[p.field]?.[0]||assumptionSpecs[p.field]?.[0]||p.field)+": "+p.message);
  const renewalNotice=renewal.configured
    ? (renewal.complete?"Renewal sensitivity is ready; its financial impact appears separately in Present, excluded from total ROI.":"Renewal sensitivity needs input: "+renewalProblems.join("; ")+". The existing ROI model is unaffected.")
    : "Optional renewal improvement is not modeled. Enter a percentage-point delta in Model to explore it.";
  put("model-renewal-note",renewalNotice);
  put("compare-renewal-note",renewal.visible?renewalNotice:"");
  $("present-renewal-panel").hidden=!renewal.configured;
  put("renewal-retained-revenue",renewal.complete?MONEY(renewal.retainedRevenue):"Needs input");
  put("renewal-contribution",renewal.complete?MONEY(renewal.contribution):"Needs input");
  put("renewal-warning",renewalNotice+" Existing renewable revenue only; assumes a constant annual eligible pool, with no compounding, expansion or price uplift. Not added to ROI until overlap is reconciled.");
  put("renewal-source-notes",renewal.configured?["baselineRenewalRatePct","annualRenewalEligibleRevenue","renewalMarginPct"].map(key=>
    BASELINE_FIELDS[key]+": "+provenanceLabel(key)+(evidence[key]?.source?" · "+evidence[key].source:"")).join(" | "):"");
  const proposal=result.proposal;
  const proposalNote=!proposal.configured?"Optional proposal efficiency is not modeled.":proposal.complete
    ?"Alternative volume, order value and modeled win rate; compare separately from ROI."
    :"Proposal efficiency needs input: "+proposal.problems.map(p=>(inputSpecs[p.field]?.[0]||assumptionSpecs[p.field]?.[0]||p.field)+": "+p.message).join("; ");
  const quantity=v=>v===null?"Needs input":new Intl.NumberFormat("en-US",{maximumFractionDigits:1}).format(v);
  put("model-proposal-note",proposalNote);
  put("compare-proposal-note",proposal.configured?proposalNote+" Annual proposals: "+quantity(proposal.baselineProposals)+" → "+quantity(proposal.targetProposals)+"; expected annual wins: "+quantity(proposal.baselineWins)+" → "+quantity(proposal.targetWins)+".":"");
  $("present-proposal-panel").hidden=!proposal.configured;
  put("proposal-current-revenue",MONEY(proposal.baselineRevenue));
  put("proposal-future-revenue",MONEY(proposal.targetRevenue));
  put("proposal-revenue-delta",MONEY(proposal.revenueDelta));
  put("proposal-profit-delta",MONEY(proposal.contributionDelta));
  put("proposal-present-note",proposalNote+" Signed difference at unchanged gross margin, over the selected evaluation period. No time savings assumed; never added to total ROI because it overlaps the win-rate and pricing drivers.");
  put("print-scenario",scenario.label);
  put("roi",result.complete?(result.roi===null?"N/A":PERCENT(result.roi)):"Incomplete");
  put("net",result.complete?MONEY(result.net):"Incomplete");
  put("benefit",result.complete?MONEY(result.benefit):"Incomplete");
  put("cost",MONEY(result.cost));
  put("compare-cost",MONEY(result.cost));
  put("present-cost",MONEY(result.cost));
  put("cost-basis",result.costMode==="fees"?"Fee-only estimate":"Expanded user-declared estimate");
  put("compare-cost-basis",result.costMode==="fees"?"Fee-only cost; other training expenses excluded.":"Expanded user-declared cost; confirm sources.");
  put("present-cost-basis",result.costMode==="fees"?"Fee-only investment; other training expenses excluded.":"Expanded user-declared investment; not independently verified.");
  put("cost-extras",result.costMode==="fees"?"Other training costs are excluded.":
    "Fees: "+MONEY(result.costBreakdown.feeCost)+" + other modeled costs: "+MONEY(result.costBreakdown.additionalCost)+".");
  const proof=assessEvidence(inputs,evidence,selectedDrivers);
  const publishedReferenceCount=Object.values(evidence).filter(record=>record.status==="external-reference").length;
  put("evidence-summary",proof.requiredCount+" required inputs: "+proof.illustrative.length+" illustrative, "+proof.unconfirmed.length+
    " unconfirmed, "+proof.missingSources.length+" citations missing a reference. Not independently verified.");
  put("baseline-confidence","Source status: "+proof.illustrative.length+" illustrative, "+proof.unconfirmed.length+" unconfirmed, "+publishedReferenceCount+" published references (not customer facts). Review with the customer.");
  put("compare-evidence","Source status: "+proof.illustrative.length+" illustrative, "+proof.unconfirmed.length+
    " unconfirmed, "+proof.missingSources.length+" missing references, "+publishedReferenceCount+" published references (not customer facts). Status is user-declared.");
  put("present-evidence","Input confidence: "+proof.illustrative.length+" illustrative, "+proof.unconfirmed.length+
    " unconfirmed, "+proof.missingSources.length+" citations without a source reference, "+referenceCount+
    " published references (not customer facts). None independently verified.");
  put("present-reference-sources",referenceCount
    ? "Published references used in this scenario (not measured customer outcomes): "+requiredReferenceKeys.map(key=>
        (BASELINE_FIELDS[key]||key)+" — "+(evidence[key].source||"Source not supplied")).join(" | ")
    : "");
  const warning=$("warnings");
  if(result.problems.length){
    warning.classList.add("visible");
    const names=[...new Set(result.problems.map(p=>{
      const label=inputSpecs[p.field]?.[0]||assumptionSpecs[p.field]?.[0]||p.field;
      return label+": "+p.message;
    }))];
    warning.textContent="Missing or invalid inputs. Results are partial until corrected: "+names.join("; ");
  } else warning.classList.remove("visible");
  const issueLabels=[...new Set(result.problems.map(p=>
    (inputSpecs[p.field]?.[0]||assumptionSpecs[p.field]?.[0]||p.field)+": "+p.message))];
  put("compare-warning",issueLabels.length
    ?"Before presenting, review missing or invalid fields: "+issueLabels.join("; ")
    :"Inputs passed arithmetic checks. Confirm evidence, budget and decision process before presenting.");
  put("reveal-warning",issueLabels.length
    ?"Financial outcome incomplete: "+issueLabels.join("; ")
    :"Scenario outputs are illustrative. Review the underlying sources and assumptions before making claims.");
  const behavioralChanges=behaviorJourney(inputs,scenario,selectedDrivers).filter(row=>modelMode!=="quick"||row.key==="wins");
  renderBehavior("model-behavior",behavioralChanges);
  renderBehavior("compare-behavior",behavioralChanges);
  renderBehavior("present-behavior",behavioralChanges);
  put("model-scenario-note",presentationSeen
    ?"Editing "+scenario.label.toLowerCase()+" scenario assumptions"
    :"Editable working hypothesis; alternatives appear in Present");
  const levers=$("levers");levers.replaceChildren();
  if(modelMode!=="quick")for(const name of Object.keys(leverSpecs))levers.append(item(name,result.parts[name],selectedDrivers[name]));
  const renewalRow=document.createElement("div");renewalRow.className="lever renewal-lever";
  const renewalBadge=document.createElement("span");renewalBadge.className="pill";renewalBadge.textContent="Optional";
  const renewalDescription=document.createElement("div");
  const renewalTitle=document.createElement("div");renewalTitle.className="lever-title";renewalTitle.textContent="Customer renewals";
  const renewalSub=document.createElement("div");renewalSub.className="lever-sub";renewalSub.textContent="Revenue retained from existing customers · separate sensitivity";
  const renewalSummary=document.createElement("div");renewalSummary.className="lever-assumption-summary";renewalSummary.textContent=assumptionSummary("renewal");
  renewalDescription.append(renewalTitle,renewalSub,renewalSummary);
  const renewalAction=document.createElement("div");
  const renewalStatus=document.createElement("div");renewalStatus.className="status";renewalStatus.textContent=renewal.configured?(renewal.operatingComplete?"Rate hypothesis ready":"Needs input"):"Not modeled";
  renewalAction.append(renewalStatus,editAssumptionsButton("renewal","Customer renewals"));
  renewalRow.append(renewalBadge,renewalDescription,renewalAction);if(modelMode!=="quick")levers.append(renewalRow);
  const presentDrivers=$("present-driver-summary");presentDrivers.replaceChildren();
  for(const [name,part] of Object.entries(result.parts)){
    if(part.status==="excluded")continue;
    const entry=document.createElement("div");entry.className="present-driver";
    const label=document.createElement("span");label.className="name";label.textContent=leverSpecs[name][0];
    const amount=document.createElement("strong");amount.className="amount";
    amount.textContent=part.status==="ready"?MONEY(part.value):"Needs input";
    entry.append(label,amount);presentDrivers.append(entry);
  }
  if(result.deduction!==null && result.deduction>0){
    const overlap=document.createElement("div");overlap.className="present-driver";
    const title=document.createElement("span");title.className="name";
    title.textContent="Less: overlap between win-rate and major-account benefits";
    const amount=document.createElement("strong");amount.className="amount";
    amount.textContent="−"+MONEY(result.deduction);
    overlap.append(title,amount);presentDrivers.append(overlap);
  }
  const bars=$("scenario-bars");bars.replaceChildren();
  const variants=Object.entries(scenarios).map(([key,s])=>({key,label:s.label,result:modelResult(s)}));
  const max=Math.max(result.cost??0,...variants.map(x=>x.result.benefit??0),1);
  const comparison=$("scenario-table");comparison.replaceChildren();
  for(const entry of variants){
    const row=document.createElement("div");row.className="bar-row"+(entry.key===selected?" active":"");
    const label=document.createElement("span");label.textContent=entry.label;
    const track=document.createElement("div");track.className="bar-track";
    track.setAttribute("role","img");
    track.setAttribute("aria-label",entry.label+": "+(entry.result.complete?MONEY(entry.result.benefit):"incomplete"));
    const fill=document.createElement("div");fill.className="bar-fill";
    fill.style.width=(entry.result.complete?entry.result.benefit/max*100:0)+"%";
    track.append(fill);
    const total=document.createElement("strong");total.textContent=entry.result.complete?MONEY(entry.result.benefit):"—";
    row.append(label,track,total);bars.append(row);
    const tr=document.createElement("tr");
    if(entry.key===selected)tr.className="current";
    const cells=[
      entry.label,
      entry.result.complete?MONEY(entry.result.benefit):"Incomplete",
      entry.result.complete?MONEY(entry.result.net):"Incomplete",
      entry.result.complete?(entry.result.roi===null?"N/A":PERCENT(entry.result.roi)):"Incomplete",
      simplePaybackDisplay(entry.result.simplePaybackMonths,inputs.programMonths)
    ];
    for(const [index,value] of cells.entries()){
      const cell=document.createElement(index===0?"th":"td");
      if(index===0)cell.setAttribute("scope","row");
      cell.textContent=value;tr.append(cell);
    }
    comparison.append(tr);
  }
  const ref=document.createElement("div");ref.className="bar-row investment-row";
  const label=document.createElement("span");label.textContent="Investment";
  const track=document.createElement("div");track.className="bar-track";
  const fill=document.createElement("div");fill.className="bar-fill";fill.style.width=(result.cost===null?0:result.cost/max*100)+"%";track.setAttribute("role","img");track.setAttribute("aria-label","Program investment: "+(result.cost===null?"unknown":MONEY(result.cost)));track.append(fill);
  const total=document.createElement("strong");total.textContent=MONEY(result.cost);
  ref.append(label,track,total);bars.append(ref);
  put("payback",simplePaybackDisplay(result.simplePaybackMonths,inputs.programMonths,{compact:true}));
  const exceeds=variants.some(entry=>entry.result.simplePaybackMonths!==null &&
    entry.result.simplePaybackMonths>Number(inputs.programMonths)+1e-9);
  put("payback-horizon-note",exceeds
    ?"† The simple extrapolated payback exceeds the "+inputs.programMonths+
      "-month evaluation for at least one scenario. It assumes benefits continue beyond the modeled period at the same monthly rate; actual payback is not established."
    :"Simple payback assumes uniform monthly benefits rather than actual cash-flow timing.");
  put("multiple",result.multiple===null?"N/A":result.multiple.toFixed(2)+"×");
  put("breakeven",breakEvenDisplay(result));

  const weighted=calculateWeightedPipeline(inputs);
  for(const prefix of ["discover","present"]){
    put(prefix+"-pipeline-total",weighted.complete?MONEY(weighted.total):"Needs input");
    put(prefix+"-pipeline-weighted",weighted.complete?MONEY(weighted.weighted):"Needs input");
    put(prefix+"-pipeline-status",weighted.complete?"Aggregate weighted snapshot. Not booked revenue or additive ROI.":"Enter all four stage totals, including explicit zeros. Missing stages are unknown.");
  }
  const stageRows=$("weighted-pipeline-rows");stageRows.replaceChildren();
  for(const row of weighted.rows){
    const tr=document.createElement("tr");
    for(const [i,value] of [row.label,Math.round(row.weight*100)+"%",row.amount===null?"Needs input":MONEY(row.amount),row.weighted===null?"Needs input":MONEY(row.weighted)].entries()){
      const td=document.createElement(i===0?"th":"td");if(i===0)td.setAttribute("scope","row");td.textContent=value;tr.append(td);
    }stageRows.append(tr);
  }
  put("weighted-pipeline-provenance",weighted.rows.map(row=>row.label+": "+provenanceLabel(row.key)+(evidence[row.key]?.source?" · "+evidence[row.key].source:"")).join(" | "));
  const pipeline=calculatePipelineBridge(inputs);
  put("pipeline-revenue",pipeline.complete?MONEY(pipeline.modeledClosedRevenue):"Needs input");
  put("pipeline-profit",pipeline.complete?MONEY(pipeline.modeledGrossProfit):"Needs input");
  put("pipeline-allocated",pipeline.complete?MONEY(pipeline.scenarioAllocatedProfit):"Needs input");
  put("pipeline-period",pipeline.complete?"Over "+pipeline.periodWeeks+" weeks; no annualization.":"Optional inputs not yet complete.");
  const pipelineWarning=$("pipeline-warning");
  if(!pipeline.complete){
    const missing=pipeline.problems.map(p=>(inputSpecs[p.field]?.[0]||p.field)+": "+p.message);
    pipelineWarning.textContent="Pipeline projection unavailable: "+missing.join("; ")+". Existing ROI is unaffected.";
  } else {
    pipelineWarning.textContent="Sensitivity analysis only. Not added to ROI: potential overlap with win-rate, pricing and major-account drivers. Scenario allocation is not verified attribution.";
  }

  const client=customer.subject;
  put("pitch-text",result.complete
    ? "For "+client+", the "+scenario.label.toLowerCase()+" scenario models "+MONEY(result.benefit)+" of financial value over "+inputs.programMonths+" months, against a "+MONEY(result.cost)+" "+(result.costMode==="fees"?"program-fee-only":"expanded user-declared")+" investment. That implies "+MONEY(result.net)+" in net modeled value and "+(result.roi===null?"an undefined ROI because cost is zero":PERCENT(result.roi)+" ROI")+". These are discussion assumptions, not historical performance."
    : "Enter the missing financial baselines and assumptions to build a complete, customer-specific ROI comparison. No total ROI is presented while an included driver remains unverified.");
  const outlook=modelOutlook();
  const outlookMoney=v=>v===null?"Needs input":MONEY(v);
  const outlookRoi=row=>!row.complete?"Needs input":row.roi===null?"N/A (zero investment)":PERCENT(row.roi);
  put("outlook-reference",outlookMoney(outlook.reference));
  put("brief-challenges",typeof inputs.businessChallenges==="string"&&inputs.businessChallenges.trim()?inputs.businessChallenges.trim():"Not recorded");
  put("brief-objectives",typeof inputs.businessObjectives==="string"&&inputs.businessObjectives.trim()?inputs.businessObjectives.trim():"Not recorded");
  for(const [key,row] of [["y1",outlook.yearOne],["y2",outlook.yearTwo],["total",outlook.cumulative]]){
    for(const field of ["contribution","investment","net"])put("outlook-"+key+"-"+field,outlookMoney(row[field]));
    put("outlook-"+key+"-roi",outlookRoi(row));
  }
  put("inaction-y1",outlookMoney(outlook.yearOne.foregoneContribution));
  put("inaction-total",outlookMoney(outlook.cumulative.foregoneContribution));
  put("outlook-status",outlook.cumulative.complete?"Both years modeled using separately entered assumptions.":"Incomplete outlook: "+outlook.problems.map(p=>(inputSpecs[p.field]?.[0]||p.field)+": "+p.message).join("; "));
  put("brief-estimates",proof.estimates.length+" required inputs use estimates; "+proof.references.length+" use published references. These are not measured customer figures. Scenario improvements are assumptions, not proven outcomes. Review their fit before making a decision.");
  put("brief-decision",!result.complete?"Confirm missing operating assumptions and investment before evaluating the business case.":(!proof.declarationsComplete||proof.estimates.length||proof.references.length)?"Review illustrative, estimated or unconfirmed inputs before making an investment decision.":"Review the proposed investment, assumptions and unresolved overlap with the customer. A decision remains with the customer.");
  put("pitch-caveat","Use customer-confirmed baselines. "+proof.illustrative.length+" inputs illustrative and "+proof.unconfirmed.length+
    " unconfirmed. Evidence classifications are user-declared, never independently verified. Training outcomes depend on adoption and external conditions. "+(modelMode==="quick"?"No cross-driver overlap deduction: only win-rate contribution is included.":"Deduction for overlapping win-rate and major-account value: "+scenario.overlapPct+"%.")+" Evidence notes: "+(inputs.notes||"Not provided."));
}

function closeCSVDialog(){
  const dialog=$("csv-map-dialog");
  if(typeof dialog.close==="function")dialog.close();
  else dialog.removeAttribute("open");
}
function openCSVDialog(){
  const dialog=$("csv-map-dialog");
  if(typeof dialog.showModal==="function")dialog.showModal();
  else dialog.setAttribute("open","");
}
function csvSelectedRow(){
  return Number($("csv-record").value||0);
}
function validateCSVMapping(){
  if(!pendingCSV)return null;
  try{
    const preview=mappedCSVPreview(pendingCSV,csvSelectedRow(),csvMapping,pendingCSV.filename);
    const names=preview.entries.map(entry=>CSV_LABELS[entry.field]);
    put("csv-map-preview",preview.entries.length+" mapped values. "+
      (names.slice(0,5).join(", ")||"None")+
      (names.length>5?", and "+(names.length-5)+" more.":".")+
      " Unmapped fields will be blank; all imported sources start unconfirmed.");
    $("csv-apply").disabled=false;
    return preview;
  }catch(err){
    put("csv-map-preview",err.message);
    $("csv-apply").disabled=true;
    return null;
  }
}
function drawCSVMapping(){
  const target=$("csv-map-fields");target.replaceChildren();
  const selector=$("csv-record");selector.replaceChildren();
  for(const [i,row] of pendingCSV.rows.entries()){
    const option=document.createElement("option");option.value=String(i);
    option.textContent="Row "+(i+2)+(row[0]?" · "+row[0].slice(0,70):"");
    selector.append(option);
  }
  selector.value="0";
  for(const key of CSV_FIELDS){
    const block=document.createElement("div");block.className="field";
    const label=document.createElement("label");label.textContent=CSV_LABELS[key]||key;
    const select=document.createElement("select");
    select.setAttribute("aria-label","CSV column for "+(CSV_LABELS[key]||key));
    const no=document.createElement("option");no.value="";no.textContent="Not mapped";select.append(no);
    pendingCSV.headers.forEach((header,index)=>{
      const option=document.createElement("option");
      option.value=String(index);option.textContent=header.slice(0,90);select.append(option);
    });
    select.value=csvMapping[key]===undefined?"":String(csvMapping[key]);
    select.addEventListener("change",()=>{
      csvMapping[key]=select.value===""?null:Number(select.value);
      validateCSVMapping();
    });
    block.append(label,select);target.append(block);
  }
  validateCSVMapping();
}

function snapshot(){
  const result=modelResult(scenarios[selected]);
  return {schema:"sandler-roi/3",savedAt:new Date().toISOString(),selected,modelMode,inputs,scenarios,active,evidence,intake:intakeRecord,calculated:result,outlook:modelOutlook(),weightedPipeline:calculateWeightedPipeline(inputs)};
}
function download(filename,content,type){
  const blob=new Blob([content],{type}),url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function safeSlug(str){return String(str||"customer").trim().toLowerCase().replace(/[^a-z0-9-]+/g,"-").slice(0,60)||"customer";}
function csvCell(value){
  const raw=String(value??"");
  // Excel/Sheets interpret certain user-provided strings as spreadsheet formulas.
  const safe=typeof value==="string"&&/^[\s\u0000-\u001f]*[=+\-@]/.test(raw)?"'"+raw:raw;
  return '"'+safe.replace(/"/g,'""')+'"';
}
$("model-mode").addEventListener("change",event=>{
  modelMode=event.target.value==="quick"?"quick":"comprehensive";
  renderFields();renderAssumptions();render();
});
function beginBlankCase(mode){
 inputs=Object.fromEntries(Object.keys(DEFAULT_INPUTS).map(k=>[k,""]));inputs.costMode="fees";evidence=defaultEvidence(inputs);intakeRecord=null;
 scenarios=Object.fromEntries(Object.entries(SCENARIOS).map(([k,s])=>[k,Object.fromEntries(Object.entries(s).map(([field,v])=>[field,field==="label"?v:""]))]));
 active=clone(DEFAULT_ACTIVE);selected="expected";modelMode=mode;intakePath="manual";presentationSeen=false;priorStep="compare";
 renderFields();renderAssumptions();setDiscoverPanel("engagement");setStep("discover");
}
function openStartDialog(){const d=$("start-case-dialog");if(typeof d.showModal==="function")d.showModal();else d.setAttribute("open","");}
function closeStartDialog(){const d=$("start-case-dialog");if(typeof d.close==="function")d.close();else d.removeAttribute("open");}
function newCase(mode){if(!window.confirm("Start a new case? Save your work first. This replaces the current case."))return;closeStartDialog();beginBlankCase(mode);}
$("quick-start").addEventListener("click",()=>newCase("quick"));
$("start-case").addEventListener("click",openStartDialog);
$("start-close").addEventListener("click",closeStartDialog);
$("start-manual").addEventListener("click",()=>newCase("quick"));
$("start-full").addEventListener("click",()=>newCase("comprehensive"));
for(const [button,input] of [["start-backup","import-file"],["start-csv","import-csv-file"],["start-intake","import-intake-file"]])$(button).addEventListener("click",()=>{closeStartDialog();$(input).click();});
$("evidence-notes").addEventListener("input",event=>{inputs.notes=event.target.value;render();});
document.querySelectorAll("[data-scenario]").forEach(button=>button.addEventListener("click",()=>{
  selected=button.dataset.scenario;renderAssumptions();render();
}));
$("export-json").addEventListener("click",()=>download("sandler-roi-"+safeSlug(inputs.prospect)+".json",JSON.stringify(snapshot(),null,2),"application/json"));
$("export-csv").addEventListener("click",()=>{
  const r=modelResult(scenarios[selected]);
  const rows=[["Metric","Value"],["Customer",inputs.prospect],["Representative",inputs.consultant],["Scenario",selected],["Model mode",modelMode],["Effective overlap deduction percent",effective(scenarios[selected]).scenario.overlapPct],["Complete",r.complete],["Cost scope",r.costMode],["Program fee cost",r.costBreakdown.feeCost],["Additional modeled costs",r.costBreakdown.additionalCost],["Program cost",r.cost],["Benefit",r.benefit],["Net benefit",r.net],["ROI percent",r.roi],["Simple payback months",r.simplePaybackMonths],["Break-even price points",r.breakEvenPricePoints],["Source notes",inputs.notes]];
  for(const [name,part] of Object.entries(r.parts))rows.push([name+" value",part.value], [name+" status",part.status]);
  rows.push(["Renewal included in ROI",false],["Renewal modeled rate percent",r.renewal.possibleRate],["Incremental retained revenue",r.renewal.retainedRevenue],["Renewal contribution (separate)",r.renewal.contribution]);
  rows.push(["Proposal sensitivity included in ROI",false],["Proposal sensitivity baseline revenue",r.proposal.baselineRevenue],["Proposal sensitivity modeled revenue",r.proposal.targetRevenue],["Proposal sensitivity revenue change",r.proposal.revenueDelta],["Proposal sensitivity contribution change",r.proposal.contributionDelta]);
  const outlook=modelOutlook();
  rows.push(["Conservative annual reference contribution",outlook.reference],["Outlook included in selected ROI",false]);
  for(const [name,row] of [["Year one",outlook.yearOne],["Year two",outlook.yearTwo],["Cumulative two-year",outlook.cumulative]])
    for(const [key,value] of Object.entries(row))rows.push([name+" "+key,value]);
  const weighted=calculateWeightedPipeline(inputs);
  rows.push(["Weighted pipeline included in ROI",false],["Aggregate open pipeline",weighted.total],["Weighted pipeline snapshot",weighted.weighted]);
  for(const stage of weighted.rows)rows.push([stage.label+" stage weight",stage.weight],[stage.label+" open value",stage.amount],[stage.label+" weighted value",stage.weighted]);
  for(const [name,value] of Object.entries(scenarios[selected]))rows.push(["Assumption "+name,value]);
  for(const [name,value] of Object.entries(inputs))rows.push(["Input "+(name==="prospect"?"customer":name),value]);
  for(const [name,record] of Object.entries(evidence)){
    rows.push(["Evidence "+name+" status",record.status],["Evidence "+name+" source",record.source]);
  }
  rows.push(["Evidence independently verified",false],["Model type","hypothetical projection"]);
  download("sandler-roi-"+safeSlug(inputs.prospect)+".csv",rows.map(r=>r.map(csvCell).join(",")).join("\r\n"),"text/csv");
});
document.querySelectorAll("[data-workbench-nav]").forEach(button=>{
  button.addEventListener("click",()=>setStep(button.dataset.workbenchNav));
  button.addEventListener("keydown",event=>{
    const keys=Object.keys(JOURNEY),index=keys.indexOf(button.dataset.workbenchNav);
    let next;
    if(event.key==="ArrowRight")next=keys[(index+1)%keys.length];
    else if(event.key==="ArrowLeft")next=keys[(index+keys.length-1)%keys.length];
    else if(event.key==="Home")next=keys[0];
    else if(event.key==="End")next=keys[keys.length-1];
    if(next){
      event.preventDefault();
      setStep(next);
      Array.from(document.querySelectorAll("[data-workbench-nav]"))
        .find(target=>target.dataset.workbenchNav===next)?.focus();
    }
  });
});
document.querySelectorAll("[data-discover-tab]").forEach(button=>{
  button.addEventListener("click",()=>setDiscoverPanel(button.dataset.discoverTab));
  button.addEventListener("keydown",event=>{
    const names=Object.keys(DISCOVERY_SECTIONS);
    const current=names.indexOf(button.dataset.discoverTab);
    let next;
    if(event.key==="ArrowRight")next=names[(current+1)%names.length];
    else if(event.key==="ArrowLeft")next=names[(current-1+names.length)%names.length];
    else if(event.key==="Home")next=names[0];
    else if(event.key==="End")next=names[names.length-1];
    if(next){
      event.preventDefault();
      setDiscoverPanel(next,{focusTab:true});
    }
  });
});
$("step-next").addEventListener("click",()=>{
  const steps=["discover","model","compare","present"];
  setStep(currentStep==="present"?"model":steps[Math.min(3,steps.indexOf(currentStep)+1)]);
});
$("present").addEventListener("click",()=>setStep(currentStep==="present"?priorStep:"present"));
$("print").addEventListener("click",()=>{setStep("present");window.print();});
$("reset").addEventListener("click",()=>{
  if(!window.confirm("Replace all current inputs and assumptions with the illustrative example?"))return;
  inputs=clone(DEFAULT_INPUTS);evidence=defaultEvidence(inputs);intakeRecord=null;scenarios=clone(SCENARIOS);active=clone(DEFAULT_ACTIVE);selected="expected";modelMode="comprehensive";intakePath="example";
  presentationSeen=false;
  priorStep="compare";
  renderFields();
  renderAssumptions();
  setDiscoverPanel("engagement");
  setStep("discover");
});
$("import").addEventListener("click",()=>$("import-file").click());
$("import-csv").addEventListener("click",()=>$("import-csv-file").click());
$("csv-template").addEventListener("click",()=>{
  download("sandler-roi-blank-import-template.csv",
    CSV_TEMPLATE_HEADERS.map(csvCell).join(",")+"\r\n","text/csv");
});
$("csv-close").addEventListener("click",closeCSVDialog);
$("csv-record").addEventListener("change",validateCSVMapping);
$("csv-apply").addEventListener("click",()=>{
  const preview=validateCSVMapping();
  if(!preview)return;
  const imported=buildCSVImport(preview);
  inputs=imported.inputs;
  intakePath="csv";presentationSeen=false;priorStep="compare";intakeRecord=null;
  evidence=normalizeEvidence(imported.evidence,inputs);
  scenarios=clone(SCENARIOS);active=clone(DEFAULT_ACTIVE);selected="expected";modelMode="comprehensive";
  closeCSVDialog();
  pendingCSV=null;csvMapping={};
  renderFields();renderAssumptions();setDiscoverPanel("engagement");setStep("discover");
});
$("import-csv-file").addEventListener("change",async event=>{
  const file=event.target.files?.[0];event.target.value="";if(!file)return;
  if(file.size>2_000_000){window.alert("CSV file exceeds 2 MB.");return;}
  try{
    const prepared=prepareCSV(await file.text());
    pendingCSV={...prepared,filename:file.name||"import.csv"};
    csvMapping=suggestMapping(prepared.headers);
    drawCSVMapping();
    openCSVDialog();
  }catch(err){pendingCSV=null;window.alert("CSV could not be read: "+err.message);}
});

function loadSavedCustomer(data){
  if(!data||!["sandler-roi/1","sandler-roi/2","sandler-roi/3"].includes(data.schema)||
      !data.inputs||typeof data.inputs!=="object"||Array.isArray(data.inputs)||
      !data.scenarios||typeof data.scenarios!=="object"||Array.isArray(data.scenarios)||
      !data.active||typeof data.active!=="object"||Array.isArray(data.active))
    throw Error("Unsupported model format");
  // Validate and construct the new state before replacing the current customer.
  const cleanInputs=Object.fromEntries(Object.keys(DEFAULT_INPUTS).map(k=>[k,""]));
  cleanInputs.costMode="fees";
  for(const key of Object.keys(cleanInputs))
    if(Object.prototype.hasOwnProperty.call(data.inputs,key))cleanInputs[key]=data.inputs[key];
  const cleanScenarios=Object.fromEntries(Object.entries(SCENARIOS).map(([k,s])=>[k,Object.fromEntries(Object.entries(s).map(([field,v])=>[field,field==="label"?v:""]))]));
  for(const key of Object.keys(cleanScenarios)){
    if(!data.scenarios[key]||typeof data.scenarios[key]!=="object"||Array.isArray(data.scenarios[key]))continue;
    for(const field of Object.keys(cleanScenarios[key]))
      if(field!=="label"&&Object.prototype.hasOwnProperty.call(data.scenarios[key],field))
        cleanScenarios[key][field]=data.scenarios[key][field];
  }
  if(data.schema==="sandler-roi/1")cleanInputs.costMode="fees";
  const cleanEvidence=data.schema!=="sandler-roi/1"?
    normalizeEvidence(data.evidence,cleanInputs):defaultEvidence(cleanInputs);
  const cleanActive=Object.fromEntries(
    Object.keys(DEFAULT_ACTIVE).map(key=>[key,data.active[key]===false?false:true]));
  const cleanSelected=Object.prototype.hasOwnProperty.call(SCENARIOS,data.selected)?data.selected:"expected";
  const restoredIntake=data.schema==="sandler-roi/3"&&data.intake?validateIntake(data.intake):null;
  inputs=cleanInputs;scenarios=cleanScenarios;evidence=cleanEvidence;intakeRecord=restoredIntake;intakePath="file";
  active=cleanActive;selected=cleanSelected;modelMode=data.schema==="sandler-roi/3"&&data.modelMode==="quick"?"quick":"comprehensive";
  // Start at the customer's baseline, not a previous customer's financial reveal.
  presentationSeen=false;priorStep="compare";
  renderFields();renderAssumptions();setDiscoverPanel("engagement");setStep("discover");
}
$("import-file").addEventListener("change",async event=>{
  const file=event.target.files?.[0];event.target.value="";if(!file)return;
  if(file.size>2_000_000){window.alert("JSON file exceeds 2 MB.");return;}
  if(!window.confirm("Open this saved customer? Unsaved changes to the current workbench will be lost."))return;
  try{loadSavedCustomer(JSON.parse(await file.text()));}
  catch(err){window.alert("Could not open customer file: "+err.message);}
});
/* Canonical intake is a separate product and only imports by explicit local file handoff. */
function closeIntakeDialog(){
 const dialog=$("intake-import-dialog");
 if(typeof dialog.close==="function")dialog.close();
 else dialog.removeAttribute("open");
}
$("import-intake").addEventListener("click",()=>{$("import-intake-file").click();});
$("intake-close").addEventListener("click",closeIntakeDialog);
$("intake-cancel").addEventListener("click",closeIntakeDialog);
function openIntakePreview(candidate){
 try{
  pendingIntake=validateIntake(candidate);
  const plan=buildWorkbenchFromIntake(pendingIntake);
  const area=$("intake-preview");area.replaceChildren();
  const summary=document.createElement("p");summary.className="small";
  summary.textContent=plan.mapped.length+" fields ready to map, "+plan.unmapped.length+
    " discovery-only answers, "+plan.unknown.length+" unanswered. New model investment and other missing inputs remain blank.";
  area.append(summary);
  for(const entry of plan.mapped){
   const line=document.createElement("p");line.className="section-note";
   const meta=entry.status==="reference"?"Published reference, not customer data":"Customer-reported";
   line.textContent=(inputSpecs[entry.target]?.[0]||entry.target)+": "+entry.value+" ("+meta+")"+
     (entry.status==="reference"?" · "+entry.source.title+" · "+entry.source.url:"");
   area.append(line);
  }
  const list=document.createElement("p");list.className="section-note";
  list.textContent="Unmapped answers (preserved, not added to ROI): "+
    (plan.unmapped.map(x=>x.key).join(", ")||"none");
  area.append(list);
  $("intake-status").textContent="Check these answers before using them in your business case.";
  const dialog=$("intake-import-dialog");
  if(typeof dialog.showModal==="function")dialog.showModal();
  else dialog.setAttribute("open","");
 }catch(err){pendingIntake=null;window.alert("Invalid discovery intake: "+err.message);}
}
$("import-intake-file").addEventListener("change",async event=>{
 const file=event.target.files?.[0];event.target.value="";if(!file)return;
 if(file.size>500_000){window.alert("Discovery intake exceeds 500 KB.");return;}
 try{openIntakePreview(JSON.parse(await file.text()));}
 catch(err){pendingIntake=null;window.alert("Could not open discovery intake: "+err.message);}
});
// Explicit one-time handoff is only read from the same-origin browser session.
// Unlike JSON file selection, this opens the review dialog automatically, never applies values.
if(new URLSearchParams(window.location?.search||"").get("intakeHandoff")==="1"){
 try{openIntakePreview(consumeIntakeHandoff(window.sessionStorage));}
 catch(err){window.alert("Survey transfer unavailable: "+err.message);}
 finally{
  // Remove the launch marker so refresh never replays an expired transfer.
  if(window.history?.replaceState&&window.location?.href){
   const url=new URL(window.location.href);
   url.searchParams.delete("intakeHandoff");
   window.history.replaceState(null,"",url.pathname+url.search+url.hash);
  }
 }
}

$("intake-apply").addEventListener("click",()=>{
 if(!pendingIntake)return;
 if(!window.confirm("Create a new customer model from this intake? Current unsaved work will be replaced."))return;
 try{
  const plan=buildWorkbenchFromIntake(pendingIntake);
  inputs=plan.inputs;evidence=normalizeEvidence(plan.evidence,inputs);intakePath="survey";
  intakeRecord=plan.intake;
  scenarios=clone(SCENARIOS);active=clone(DEFAULT_ACTIVE);selected="expected";modelMode="comprehensive";
  presentationSeen=false;priorStep="compare";pendingIntake=null;
  renderFields();renderAssumptions();setDiscoverPanel("engagement");setStep("discover");
  closeIntakeDialog();
  const note=$("intake-status");
  note.textContent="Intake applied. Review published references and complete missing values before presenting ROI.";
 }catch(err){$("intake-status").textContent="Could not apply intake: "+err.message;}
});
function focusBaseline(key){
 setStep("discover");setDiscoverPanel("performance");
 const field=$("field-"+key);
 if(!field)return;
 const details=field.closest("details");
 if(details)details.open=true;
 field.focus();
 field.scrollIntoView?.({block:"center",behavior:"smooth"});
}
document.querySelectorAll("[data-edit-baseline]").forEach(button=>button.addEventListener("click",()=>focusBaseline(button.dataset.editBaseline)));
initCustomerFiles({
  makeSnapshot:snapshot,
  loadSnapshot:loadSavedCustomer,
  downloadBackup:()=>download("sandler-roi-"+safeSlug(inputs.prospect)+".json",
    JSON.stringify(snapshot(),null,2),"application/json")
});
initDevelopmentFeedback(()=>({
  stage:currentStep,
  panel:currentStep==="discover"?discoveryPanel:null,
  scenario:currentStep==="present"?selected:null
}));

renderFields();renderAssumptions();setDiscoverPanel("engagement");setStep("discover");

const startRoute=new URLSearchParams(window.location?.search||"").get("start");
if(["manual","full","import"].includes(startRoute)){beginBlankCase(startRoute==="full"?"comprehensive":"quick");if(startRoute==="import")openStartDialog();}
