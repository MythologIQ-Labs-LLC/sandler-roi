import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_INPUTS,DEFAULT_ACTIVE,SCENARIOS,calculate,calculateConservativeOutlook} from "../src/roi.mjs";
const input={...DEFAULT_INPUTS,yearOneInvestment:79200,yearOneBenefitPct:100,yearTwoInvestment:60000,yearTwoBenefitPct:80};
const run=(i=input,s=SCENARIOS.conservative,a=DEFAULT_ACTIVE)=>calculateConservativeOutlook(i,s,a);
test("separate year inputs and cumulative ROI reconcile",()=>{
 const r=run();assert.equal(r.reference,58200);
 assert.equal(r.yearOne.contribution,58200);assert.equal(r.yearOne.net,-21000);
 assert.equal(r.yearTwo.contribution,46560);assert.equal(r.yearTwo.net,-13440);
 assert.equal(r.cumulative.contribution,104760);assert.equal(r.cumulative.investment,139200);
 assert.equal(r.cumulative.net,-34440);assert.equal(r.cumulative.roi,-34440/139200*100);
 assert.equal(r.cumulative.foregoneContribution,104760);assert.equal(r.includesInSelectedRoi,false);
});
test("no year two assumptions are inferred",()=>{
 const r=run({...input,yearTwoInvestment:"",yearTwoBenefitPct:""});assert.equal(r.yearOne.complete,true);assert.equal(r.yearTwo.complete,false);assert.equal(r.cumulative.complete,false);assert.equal(r.cumulative.foregoneContribution,null);
});
test("missing and zero differ; zero investment ROI is undefined",()=>{
 const r=run({...input,yearOneInvestment:0,yearOneBenefitPct:0});assert.equal(r.yearOne.complete,true);assert.equal(r.yearOne.net,0);assert.equal(r.yearOne.roi,null);
 assert.equal(run({...input,yearOneBenefitPct:""}).yearOne.complete,false);
});
test("invalid realization and inputs fail closed",()=>{
 for(const v of [-1,101,"invalid",true])assert.equal(run({...input,yearTwoBenefitPct:v}).yearTwo.complete,false);
 assert.equal(run({...input,annualProposals:""}).reference,null);
});
test("horizon independent of selected term, cost and other sensitivities",()=>{
 const r=run({...input,programMonths:36,costMode:"expanded",monthlyFee:"",setupFee:""});
 assert.equal(r.reference,58200);assert.equal(r.cumulative.net,-34440);
 const separate=run(input,{...SCENARIOS.conservative,targetAnnualProposals:10,targetAvgDealValue:100,renewalPoints:10});
 assert.equal(separate.reference,58200);
 assert.equal(calculate(input,SCENARIOS.expected).benefit,199400);
});
test("all excluded drivers are explicitly zero",()=>{
 const r=run(input,SCENARIOS.conservative,{pricing:false,wins:false,accounts:false,ramp:false});assert.equal(r.reference,0);assert.equal(r.yearOne.roi,-100);
});
test("outlook rejects combined amount beyond supported range",()=>{
 const r=run({...input,yearOneInvestment:1e15,yearTwoInvestment:1e15});assert.equal(r.yearOne.complete,true);assert.equal(r.yearTwo.complete,true);assert.equal(r.cumulative.complete,false);
});
