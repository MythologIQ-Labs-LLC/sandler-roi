import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_INPUTS,SCENARIOS,DEFAULT_ACTIVE,calculate,calculateRenewalSensitivity} from "../src/roi.mjs";
import {behaviorJourney} from "../src/story.mjs";
import {emptyIntake} from "../src/intake-contract.mjs";
import {buildWorkbenchFromIntake} from "../src/intake-bridge.mjs";

const inputs={...DEFAULT_INPUTS,baselineRenewalRatePct:80,annualRenewalEligibleRevenue:1000000,renewalMarginPct:40};
const scenario={...SCENARIOS.expected,renewalPoints:5,renewalCapturePct:60};
test("renewal uses percentage-point delta, realization and revenue-weighted eligible pool",()=>{
 const result=calculateRenewalSensitivity(inputs,scenario);
 assert.equal(result.baseline,80);
 assert.equal(result.proposedPoints,5);
 assert.equal(result.realizedPoints,3);
 assert.equal(result.possibleRate,83);
 assert.equal(result.retainedRevenue,30000);
 assert.equal(result.contribution,12000);
 assert.equal(result.includesInRoi,false);
 assert.equal(calculate(inputs,scenario).benefit,199400);
 assert.equal(calculateRenewalSensitivity({...inputs,programMonths:6},scenario).contribution,6000);
});
test("renewal is optional; unknown values never become zero or invalidate unrelated ROI",()=>{
 assert.equal(calculateRenewalSensitivity(DEFAULT_INPUTS,SCENARIOS.expected).configured,false);
 const missing=calculateRenewalSensitivity({...inputs,annualRenewalEligibleRevenue:""},scenario);
 assert.equal(missing.operatingComplete,true);
 assert.equal(missing.complete,false);
 assert.equal(missing.contribution,null);
 assert.equal(calculate({...inputs,annualRenewalEligibleRevenue:""},scenario).complete,true);
 const unknown=calculateRenewalSensitivity({...inputs,baselineRenewalRatePct:""},scenario);
 assert.equal(unknown.possibleRate,null);
});
test("renewal improvement must be feasible even before realization; explicit zero is valid",()=>{
 const impossible=calculateRenewalSensitivity({...inputs,baselineRenewalRatePct:98},scenario);
 assert.equal(impossible.operatingComplete,false);
 assert.equal(impossible.contribution,null);
 assert.ok(impossible.problems.some(x=>x.field==="renewalPoints"));
 const zero=calculateRenewalSensitivity(inputs,{...scenario,renewalPoints:0});
 assert.equal(zero.complete,true);
 assert.equal(zero.possibleRate,80);
 assert.equal(zero.contribution,0);
 for(const patch of [{renewalPoints:-1},{renewalCapturePct:101},{renewalPoints:"invalid"}]){
   assert.equal(calculateRenewalSensitivity(inputs,{...scenario,...patch}).complete,false);
 }
});
test("Model, Compare and Present share the same hypothetical operating result",()=>{
 const row=behaviorJourney(inputs,scenario,DEFAULT_ACTIVE).find(x=>x.key==="renewal");
 assert.equal(row.current,"80.0%");
 assert.equal(row.possible,"83.0%");
 assert.match(row.change,/3.0 percentage points/);
 assert.equal(inputs.baselineRenewalRatePct,80);
});
test("intake carries renewal baselines only, never a scenario improvement",()=>{
 const intake=emptyIntake();
 for(const key of ["baselineRenewalRatePct","annualRenewalEligibleRevenue","renewalMarginPct"])
   intake.responses[key]={...intake.responses[key],status:"provided",value:inputs[key]};
 const imported=buildWorkbenchFromIntake(intake);
 assert.equal(imported.inputs.baselineRenewalRatePct,80);
 assert.equal(imported.inputs.annualRenewalEligibleRevenue,1000000);
 assert.equal(imported.evidence.baselineRenewalRatePct.status,"prospect-reported");
 assert.equal(Object.hasOwn(imported.inputs,"renewalPoints"),false);
});
