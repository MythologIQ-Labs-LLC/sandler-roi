/* Sandler ROI Workbench calculation engine. No network, dependencies, or hidden business rules. */
export const DEFAULT_INPUTS = {
  prospect: "Sample customer", consultant: "Marin advisory representative",
  monthlyFee: 6600, programMonths: 12, setupFee: 0, participantCount: 12,
  costMode: "fees",
  yearOneInvestment: "", yearOneBenefitPct: "", yearTwoInvestment: "", yearTwoBenefitPct: "",
  businessChallenges: "", businessObjectives: "",
  trainingHoursPerPerson: "", participantHourlyCost: "", additionalMonthlyCost: "",
  travelCost: "", technologyCost: "", adminCost: "", otherCost: "",
  discountedRevenue: 8000000, priceProfitFlowPct: 100,
  annualProposals: 250, baselineWinRatePct: 25, avgDealValue: 30000,
  grossMarginPct: 40, newAccountsAnnualValue: 300000,
  newHires: 4, rampMonths: 6, annualSellerRevenue: 750000,
  baselineRenewalRatePct: "", annualRenewalEligibleRevenue: "", renewalMarginPct: "",
  quotaAttainmentPct: "", pipelineStage10: "", pipelineStage30: "", pipelineStage60: "", pipelineStage85: "",
  pipelineValue: "", pipelinePeriodWeeks: "", pipelineRevenueConversionPct: "", pipelineAttributionPct: "",
  notes: "Illustrative values only. Replace all assumptions with customer-specific data."
};
export const SCENARIOS = {
  conservative: { label: "Conservative", targetAnnualProposals: "", targetAvgDealValue: "", pricePoints: 0.25, priceCapturePct: 60, winPoints: 1, winCapturePct: 60, nationalAccounts: 0, accountFirstYearPct: 40, accountCapturePct: 60, rampMonthsSaved: 1, rampCapturePct: 30, renewalPoints: "", renewalCapturePct: 100, overlapPct: 10 },
  expected: { label: "Expected", targetAnnualProposals: "", targetAvgDealValue: "", pricePoints: 0.5, priceCapturePct: 70, winPoints: 2, winCapturePct: 70, nationalAccounts: 1, accountFirstYearPct: 50, accountCapturePct: 70, rampMonthsSaved: 2, rampCapturePct: 50, renewalPoints: "", renewalCapturePct: 100, overlapPct: 15 },
  upside: { label: "Upside", targetAnnualProposals: "", targetAvgDealValue: "", pricePoints: 1, priceCapturePct: 85, winPoints: 4, winCapturePct: 85, nationalAccounts: 2, accountFirstYearPct: 70, accountCapturePct: 80, rampMonthsSaved: 3, rampCapturePct: 65, renewalPoints: "", renewalCapturePct: 100, overlapPct: 20 }
};
export const DEFAULT_ACTIVE = { pricing: true, wins: true, accounts: true, ramp: true };
// Refuse totals above the shared model/cost bound instead of displaying
// imprecise dollar amounts after JavaScript Number loses integer precision.
const MAX_MODELED_DOLLARS=1e15;
const BOUNDS = {
  yearOneInvestment:[0,1e15],yearTwoInvestment:[0,1e15],yearOneBenefitPct:[0,100],yearTwoBenefitPct:[0,100],
  monthlyFee:[0,1e11], programMonths:[1,60], setupFee:[0,1e11], participantCount:[1,1e6],
  trainingHoursPerPerson:[0,10000], participantHourlyCost:[0,1e6], additionalMonthlyCost:[0,1e11],
  travelCost:[0,1e12], technologyCost:[0,1e12], adminCost:[0,1e12], otherCost:[0,1e12],
  discountedRevenue:[0,1e14], priceProfitFlowPct:[0,100],
  annualProposals:[0,1e9], baselineWinRatePct:[0,100], avgDealValue:[0,1e12],
  grossMarginPct:[0,100], newAccountsAnnualValue:[0,1e12],
  newHires:[0,1e7], rampMonths:[0,120], annualSellerRevenue:[0,1e12],
  quotaAttainmentPct:[0,100],pipelineStage10:[0,1e14],pipelineStage30:[0,1e14],pipelineStage60:[0,1e14],pipelineStage85:[0,1e14],
  pipelineValue:[0,1e14], pipelinePeriodWeeks:[1,520], pipelineRevenueConversionPct:[0,100], pipelineAttributionPct:[0,100],
  baselineRenewalRatePct:[0,100], annualRenewalEligibleRevenue:[0,1e12], renewalMarginPct:[0,100],
  renewalPoints:[0,100], renewalCapturePct:[0,100],
  targetAnnualProposals:[0,1e9], targetAvgDealValue:[0,1e12],
  pricePoints:[0,100], priceCapturePct:[0,100], winPoints:[0,100], winCapturePct:[0,100],
  nationalAccounts:[0,1e7], accountFirstYearPct:[0,100], accountCapturePct:[0,100],
  rampMonthsSaved:[0,120], rampCapturePct:[0,100], overlapPct:[0,100]
};
export function parseValue(raw, key) {
  if (raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "")) return { value:null, error:"Missing input" };
  if (typeof raw !== "string" && typeof raw !== "number") return { value:null, error:"Not a number" };
  const value = Number(raw);
  const bounds = BOUNDS[key] ?? [0,Number.MAX_SAFE_INTEGER];
  if (!Number.isFinite(value) || value < bounds[0] || value > bounds[1]) return { value:null, error:"Outside allowed range" };
  if (["programMonths","participantCount","annualProposals","targetAnnualProposals","newHires","nationalAccounts","pipelinePeriodWeeks"].includes(key) && !Number.isInteger(value)) return { value:null, error:"Must be a whole number" };
  return { value, error:null };
}
/**
 * Cost scope is explicit. Fee-only estimates retain legacy behavior.
 * Expanded estimates require every cost component to be entered, including
 * explicit zeroes. They are STILL user-declared, not finance-verified.
 */
export function calculateCost(input) {
  const problems=[];
  const mode=input.costMode ?? "fees";
  if(mode!=="fees" && mode!=="expanded"){
    return {mode,feeCost:null,additionalCost:null,total:null,components:{},
      problems:[{field:"costMode",message:"Unknown cost scope"}]};
  }
  const components={};
  function need(key) {
    const r=parseValue(input[key],key);
    if(r.error)problems.push({field:key,message:r.error});
    components[key]=r.value;
    return r.value;
  }
  const monthly=need("monthlyFee"), months=need("programMonths"), setup=need("setupFee");
  const feeCost=[monthly,months,setup].includes(null)?null:monthly*months+setup;
  let additionalCost=0;
  if(mode==="expanded"){
    const participants=need("participantCount");
    const hours=need("trainingHoursPerPerson");
    const hourly=need("participantHourlyCost");
    const monthlyOther=need("additionalMonthlyCost");
    const travel=need("travelCost");
    const technology=need("technologyCost");
    const admin=need("adminCost");
    const other=need("otherCost");
    const extras=[participants,hours,hourly,monthlyOther,travel,technology,admin,other,months];
    if(extras.includes(null))additionalCost=null;
    else {
      const participantTime=participants*hours*hourly;
      const recurring=monthlyOther*months;
      components.participantTimeCost=participantTime;
      components.additionalRecurringCost=recurring;
      additionalCost=participantTime+recurring+travel+technology+admin+other;
    }
  }
  const total=feeCost===null||additionalCost===null?null:feeCost+additionalCost;
  if(total!==null && (!Number.isFinite(total)||total>MAX_MODELED_DOLLARS)){
    problems.push({field:"cost",message:"Combined investment exceeds supported range"});
    return {mode,feeCost,additionalCost:null,total:null,components,problems};
  }
  return {mode,feeCost,additionalCost,total,components,problems};
}

export function calculate(input, scenario, enabled=DEFAULT_ACTIVE) {
  const costResult=calculateCost(input);
  const problems = [...costResult.problems];
  function need(field, source=input) {
    const v=parseValue(source[field], field);
    if (v.error) problems.push({field, message:v.error});
    return v.value;
  }
  const cost=costResult.total;
  const months=parseValue(input.programMonths,"programMonths").value;
  const scale=months===null ? null : months/12;
  const parts={};
  function lever(name, inputs, assumptions, formula) {
    if (!enabled[name]) { parts[name]={status:"excluded",value:0}; return; }
    const before=problems.length, a={}, b={};
    for(const key of inputs) a[key]=need(key);
    for(const key of assumptions) b[key]=need(key,scenario);
    if(before!==problems.length || scale===null) {parts[name]={status:"needs-input",value:null};return;}
    const output=formula(a,b);
    if(!Number.isFinite(output) || output<0 || output>MAX_MODELED_DOLLARS) {
      problems.push({field:name,message:"Financial contribution outside supported precision range"});
      parts[name]={status:"invalid",value:null};
    } else parts[name]={status:"ready",value:output};
  }
  lever("pricing",["discountedRevenue","priceProfitFlowPct"],["pricePoints","priceCapturePct"],
    (a,s)=>a.discountedRevenue*s.pricePoints/100*a.priceProfitFlowPct/100*s.priceCapturePct/100*scale);
  lever("wins",["annualProposals","baselineWinRatePct","avgDealValue","grossMarginPct"],["winPoints","winCapturePct"],
    (a,s)=>{
      if(a.baselineWinRatePct+s.winPoints>100) {problems.push({field:"winPoints",message:"Baseline win rate plus improvement exceeds 100%"});return NaN;}
      return a.annualProposals*s.winPoints/100*a.avgDealValue*a.grossMarginPct/100*s.winCapturePct/100*scale;
    });
  lever("accounts",["newAccountsAnnualValue","grossMarginPct"],["nationalAccounts","accountFirstYearPct","accountCapturePct"],
    (a,s)=>a.newAccountsAnnualValue*s.nationalAccounts*s.accountFirstYearPct/100*a.grossMarginPct/100*s.accountCapturePct/100*scale);
  lever("ramp",["newHires","rampMonths","annualSellerRevenue","grossMarginPct"],["rampMonthsSaved","rampCapturePct"],
    (a,s)=>{
      if(s.rampMonthsSaved>a.rampMonths) {problems.push({field:"rampMonthsSaved",message:"Months saved cannot exceed the current ramp"});return NaN;}
      return a.newHires*s.rampMonthsSaved/12*a.annualSellerRevenue*a.grossMarginPct/100*s.rampCapturePct/100*scale;
    });
  const overlap=need("overlapPct",scenario);
  const known=Object.values(parts).filter(v=>v.status==="ready").reduce((sum,v)=>sum+v.value,0);
  const totalWithinRange=Number.isFinite(known)&&known<=MAX_MODELED_DOLLARS;
  if(!totalWithinRange)problems.push({field:"benefit",message:"Combined benefit exceeds supported dollar precision"});
  const wins=parts.wins?.value??0, accounts=parts.accounts?.value??0;
  const deduction=overlap===null||!totalWithinRange?null:(wins+accounts)*overlap/100;
  let complete=cost!==null && overlap!==null && totalWithinRange &&
    Object.values(parts).every(v=>v.status==="ready" || v.status==="excluded");
  let benefit=complete?Math.max(0,known-deduction):null;
  let net=benefit===null?null:benefit-cost;
  let roi=net===null||cost===0?null:net/cost*100;
  let multiple=benefit===null||cost===0?null:benefit/cost;
  let simplePaybackMonths=benefit===null||benefit<=0||months===null?null:cost/(benefit/months);
  const derived=[benefit,net,roi,multiple,simplePaybackMonths].filter(v=>v!==null);
  if(complete&&derived.some(v=>!Number.isFinite(v))){
    problems.push({field:"financialResult",message:"Derived financial ratio outside supported numeric range"});
    complete=false;
    benefit=null;net=null;roi=null;multiple=null;simplePaybackMonths=null;
  }
  let breakEvenPricePoints=null,breakEvenStatus="not-applicable";
  if(complete && enabled.pricing && scale>0){
    const revenue=parseValue(input.discountedRevenue,"discountedRevenue").value;
    const flow=parseValue(input.priceProfitFlowPct,"priceProfitFlowPct").value;
    const capture=parseValue(scenario.priceCapturePct,"priceCapturePct").value;
    const denominator=revenue*flow/100*capture/100*scale;
    const others=(parts.wins.value??0)+(parts.accounts.value??0)+(parts.ramp.value??0)-deduction;
    const remaining=Math.max(0,cost-others);
    if(remaining===0){
      // Other benefits already cover investment, even if pricing revenue is zero.
      breakEvenPricePoints=0;
      breakEvenStatus="covered-by-other-drivers";
    }else if(denominator<=0){
      breakEvenStatus="no-eligible-pricing-revenue";
    }else{
      const points=remaining/denominator*100;
      if(!Number.isFinite(points)||points>BOUNDS.pricePoints[1]){
        breakEvenStatus="outside-supported-range";
      }else{
        breakEvenPricePoints=points;
        breakEvenStatus="within-range";
      }
    }
  }
  return {cost,costMode:costResult.mode,costBreakdown:costResult,parts,
    knownBenefit:overlap===null||!totalWithinRange?null:Math.max(0,known-deduction),
    deduction,benefit,net,roi,multiple,simplePaybackMonths,
    breakEvenPricePoints,breakEvenStatus,complete,problems,renewal:calculateRenewalSensitivity(input,scenario),proposal:calculateProposalSensitivity(input,scenario)};
}
/** Optional, non-additive sensitivity for the existing renewal-eligible revenue cohort.
 * Revenue-weighted renewal rate excludes price increases, expansion and new accounts.
 * No multi-year cohort compounding; the eligible annual pool is held constant.
 */
export function calculateRenewalSensitivity(input,scenario) {
  const keys=["baselineRenewalRatePct","renewalPoints","renewalCapturePct"];
  const moneyKeys=["annualRenewalEligibleRevenue","renewalMarginPct","programMonths"];
  const supplied=v=>v!==undefined&&v!==null&&String(v).trim()!=="";
  const configured=supplied(scenario.renewalPoints);
  const visible=configured||["baselineRenewalRatePct","annualRenewalEligibleRevenue","renewalMarginPct"].some(k=>supplied(input[k]));
  const problems=[],v={};
  for(const key of [...keys,...moneyKeys]){
    const parsed=parseValue(key==="renewalPoints"||key==="renewalCapturePct"?scenario[key]:input[key],key);
    v[key]=parsed.value;
    if(parsed.error&&configured)problems.push({field:key,message:parsed.error});
  }
  const baseline=v.baselineRenewalRatePct, proposed=v.renewalPoints, capture=v.renewalCapturePct;
  const feasible=baseline!==null&&proposed!==null&&baseline+proposed<=100;
  if(configured&&baseline!==null&&proposed!==null&&!feasible)
    problems.push({field:"renewalPoints",message:"Current renewal rate plus proposed improvement exceeds 100%"});
  const operatingComplete=configured&&feasible&&capture!==null;
  const realizedPoints=operatingComplete?proposed*capture/100:null;
  const possibleRate=realizedPoints===null?null:baseline+realizedPoints;
  const complete=operatingComplete&&moneyKeys.every(k=>v[k]!==null);
  const retainedRevenue=complete?v.annualRenewalEligibleRevenue*realizedPoints/100*v.programMonths/12:null;
  const contribution=retainedRevenue===null?null:retainedRevenue*v.renewalMarginPct/100;
  return {configured,visible,operatingComplete,complete,baseline,proposedPoints:proposed,
    realizedPoints,possibleRate,retainedRevenue,contribution,problems,includesInRoi:false};
}

/**
 * Optional customer-specific pipeline bridge.
 * Pipeline is NOT booked revenue or ROI; deliberately excluded from calculate().
 * The period in weeks labels the observation but is never silently annualized.
 */
export function calculatePipelineBridge(input) {
  const keys=["pipelineValue","pipelinePeriodWeeks","pipelineRevenueConversionPct","grossMarginPct","pipelineAttributionPct"];
  const values={};
  const problems=[];
  for(const key of keys){
    const parsed=parseValue(input[key],key);
    values[key]=parsed.value;
    if(parsed.error)problems.push({field:key,message:parsed.error});
  }
  if(problems.length) return {
    complete:false,problems,periodWeeks:values.pipelinePeriodWeeks,
    pipelineValue:values.pipelineValue,modeledClosedRevenue:null,
    modeledGrossProfit:null,scenarioAllocatedProfit:null,includesInRoi:false
  };
  const modeledClosedRevenue=values.pipelineValue*values.pipelineRevenueConversionPct/100;
  const modeledGrossProfit=modeledClosedRevenue*values.grossMarginPct/100;
  const scenarioAllocatedProfit=modeledGrossProfit*values.pipelineAttributionPct/100;
  if(![modeledClosedRevenue,modeledGrossProfit,scenarioAllocatedProfit].every(Number.isFinite)) return {
    complete:false,problems:[{field:"pipeline",message:"Non-finite projected outcome"}],
    periodWeeks:values.pipelinePeriodWeeks,pipelineValue:values.pipelineValue,
    modeledClosedRevenue:null,modeledGrossProfit:null,scenarioAllocatedProfit:null,includesInRoi:false
  };
  return {complete:true,problems:[],periodWeeks:values.pipelinePeriodWeeks,
    pipelineValue:values.pipelineValue,modeledClosedRevenue,
    modeledGrossProfit,scenarioAllocatedProfit,includesInRoi:false};
}

/** Independent proposal-volume / average-order-value sensitivity.
 * Blank targets mean unchanged baseline. Signed differences are preserved;
 * this alternative replaces neither the core win driver nor the ROI total.
 * Expected deal counts may be fractional; no time savings or attribution is inferred.
 */
export function calculateProposalSensitivity(input,scenario){
  const supplied=v=>v!==null&&v!==undefined&&String(v).trim()!=="";
  const configured=supplied(scenario.targetAnnualProposals)||supplied(scenario.targetAvgDealValue);
  const empty={configured,complete:false,baselineProposals:null,targetProposals:null,baselineWins:null,targetWins:null,baselineDealValue:null,targetDealValue:null,baselineRevenue:null,targetRevenue:null,revenueDelta:null,contributionDelta:null,includesInRoi:false};
  if(!configured)return {...empty,problems:[]};
  const problems=[],v={};
  for(const key of ["annualProposals","baselineWinRatePct","avgDealValue","grossMarginPct","programMonths","winPoints","winCapturePct","targetAnnualProposals","targetAvgDealValue"]){
    const source=["winPoints","winCapturePct","targetAnnualProposals","targetAvgDealValue"].includes(key)?scenario:input;
    const raw=key==="targetAnnualProposals"&&!supplied(source[key])?input.annualProposals:key==="targetAvgDealValue"&&!supplied(source[key])?input.avgDealValue:source[key];
    const parsed=parseValue(raw,key);v[key]=parsed.value;
    if(parsed.error)problems.push({field:key,message:parsed.error});
  }
  if(v.baselineWinRatePct!==null&&v.winPoints!==null&&v.baselineWinRatePct+v.winPoints>100)
    problems.push({field:"winPoints",message:"Baseline win rate plus improvement exceeds 100%"});
  if(problems.length)return {...empty,problems};
  const baselineWins=v.annualProposals*v.baselineWinRatePct/100;
  const targetWins=v.targetAnnualProposals*(v.baselineWinRatePct+v.winPoints*v.winCapturePct/100)/100;
  const scale=v.programMonths/12;
  const baselineRevenue=baselineWins*v.avgDealValue*scale;
  const targetRevenue=targetWins*v.targetAvgDealValue*scale;
  const revenueDelta=targetRevenue-baselineRevenue;
  const contributionDelta=revenueDelta*v.grossMarginPct/100;
  if([baselineRevenue,targetRevenue,revenueDelta,contributionDelta].some(n=>!Number.isFinite(n)||Math.abs(n)>MAX_MODELED_DOLLARS))
    return {...empty,problems:[{field:"proposalSensitivity",message:"Financial result exceeds supported precision range"}]};
  return {...empty,complete:true,problems,baselineProposals:v.annualProposals,targetProposals:v.targetAnnualProposals,
    baselineWins,targetWins,baselineDealValue:v.avgDealValue,targetDealValue:v.targetAvgDealValue,
    baselineRevenue,targetRevenue,revenueDelta,contributionDelta};
}

export const MONEY = value=>value===null?"Needs input":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(value);
export const PERCENT = value=>value===null?"Needs input":value.toFixed(1)+"%";

/** Independent conservative horizon exhibit. Annual core contribution is a reference
 * run rate, not a year-two forecast. Each year uses an explicit user-entered
 * fraction of that reference and total investment; no carryover or compounding.
 * Foregone contribution is a hypothetical alternative, not an observed loss.
 * Never added to the selected-period ROI or separate sensitivities.
 */
export function calculateConservativeOutlook(input,conservative,enabled=DEFAULT_ACTIVE){
  const annual=calculate({...input,programMonths:12,costMode:"fees",monthlyFee:0,setupFee:0},conservative,enabled);
  const reference=annual.complete?annual.benefit:null;
  const problems=[];
  if(reference===null)problems.push({field:"annualReference",message:"Complete the conservative operating assumptions"});
  function year(n){
    const prefix=n===1?"yearOne":"yearTwo";
    const investment=parseValue(input[prefix+"Investment"],prefix+"Investment");
    const fraction=parseValue(input[prefix+"BenefitPct"],prefix+"BenefitPct");
    for(const [key,value] of [[prefix+"Investment",investment],[prefix+"BenefitPct",fraction]])if(value.error)problems.push({field:key,message:value.error});
    const contribution=reference===null||fraction.value===null?null:reference*fraction.value/100;
    return outcome(contribution,investment.value);
  }
  function outcome(contribution,investment){
    const complete=contribution!==null&&investment!==null&&[contribution,investment].every(n=>Number.isFinite(n)&&n>=0&&n<=MAX_MODELED_DOLLARS);
    if(!complete)return {complete:false,contribution:null,investment,net:null,roi:null,foregoneContribution:null};
    const net=contribution-investment;
    const roi=investment===0?null:net/investment*100;
    if(roi!==null&&!Number.isFinite(roi))return {complete:false,contribution:null,investment,net:null,roi:null,foregoneContribution:null};
    return {complete:true,contribution,investment,net,roi,foregoneContribution:contribution};
  }
  const yearOne=year(1),yearTwo=year(2);
  const cumulative=yearOne.complete&&yearTwo.complete?outcome(yearOne.contribution+yearTwo.contribution,yearOne.investment+yearTwo.investment):outcome(null,null);
  if(yearOne.complete&&yearTwo.complete&&!cumulative.complete)problems.push({field:"cumulative",message:"Combined outlook exceeds supported precision range"});
  return {reference,yearOne,yearTwo,cumulative,problems,includesInSelectedRoi:false};
}

/** Quick case is a reversible view of the same customer and scenario.
 * Only the win-rate driver participates; pricing, accounts and ramp are
 * excluded, and the cross-driver overlap deduction is not applicable.
 * Optional volume/order-value analysis remains separate, never additive.
 */
export function modelConfiguration(mode,scenario,enabled=DEFAULT_ACTIVE){
  if(mode!=="quick")return {scenario:{...scenario},enabled:{...enabled}};
  return {scenario:{...scenario,overlapPct:0,renewalPoints:""},
    enabled:{pricing:false,wins:true,accounts:false,ramp:false}};
}

/** John's aggregate-only pipeline convention (questionnaire Q09–11).
 * Dollar values are mutually exclusive open stage totals, not deal records.
 * Blank is unknown, explicit zero means no open value in that stage.
 * This is a weighted snapshot, neither booked revenue nor an ROI benefit.
 */
export const PIPELINE_STAGES=Object.freeze([
  Object.freeze({key:"pipelineStage10",label:"Confirmed meeting with qualified opportunity",weight:0.10}),
  Object.freeze({key:"pipelineStage30",label:"Next stage (name to confirm)",weight:0.30}),
  Object.freeze({key:"pipelineStage60",label:"Proposal delivered",weight:0.60}),
  Object.freeze({key:"pipelineStage85",label:"Verbal received",weight:0.85})
]);
export function calculateWeightedPipeline(input){
  const problems=[];
  const rows=PIPELINE_STAGES.map(stage=>{
    const parsed=parseValue(input[stage.key],stage.key);
    if(parsed.error)problems.push({field:stage.key,message:parsed.error});
    return {...stage,amount:parsed.value,weighted:parsed.value===null?null:parsed.value*stage.weight};
  });
  const complete=problems.length===0;
  const total=complete?rows.reduce((sum,row)=>sum+row.amount,0):null;
  const weighted=complete?rows.reduce((sum,row)=>sum+row.weighted,0):null;
  return {rows,complete,total,weighted,problems,includesInRoi:false};
}
