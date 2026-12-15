import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_INPUTS,SCENARIOS,calculate,calculateProposalSensitivity} from "../src/roi.mjs";
const inputs={...DEFAULT_INPUTS,annualProposals:100,baselineWinRatePct:20,avgDealValue:10000,grossMarginPct:40};
const scenario={...SCENARIOS.expected,winPoints:10,winCapturePct:100,targetAnnualProposals:80,targetAvgDealValue:12000};
test("fewer proposals and higher order value can increase revenue without double counting",()=>{
 const r=calculateProposalSensitivity(inputs,scenario);
 assert.equal(r.complete,true);assert.equal(r.baselineWins,20);assert.equal(r.targetWins,24);
 assert.equal(r.baselineRevenue,200000);assert.equal(r.targetRevenue,288000);
 assert.equal(r.revenueDelta,88000);assert.equal(r.contributionDelta,35200);assert.equal(r.includesInRoi,false);
 assert.equal(calculate(inputs,scenario).benefit,calculate(inputs,{...scenario,targetAnnualProposals:"",targetAvgDealValue:""}).benefit);
});
test("negative changes remain negative; zero is not missing",()=>{
 const r=calculateProposalSensitivity(inputs,{...scenario,targetAnnualProposals:0});
 assert.equal(r.complete,true);assert.equal(r.revenueDelta,-200000);assert.equal(r.contributionDelta,-80000);
});
test("optional targets use unchanged baselines, but unknown and invalid inputs are not zero",()=>{
 assert.equal(calculateProposalSensitivity(inputs,{...scenario,targetAnnualProposals:"",targetAvgDealValue:""}).configured,false);
 assert.equal(calculateProposalSensitivity(inputs,{...scenario,targetAnnualProposals:""}).targetProposals,100);
 for(const [i,s] of [[{...inputs,avgDealValue:""},scenario],[inputs,{...scenario,targetAnnualProposals:2.5}],[inputs,{...scenario,winPoints:90}],[inputs,{...scenario,targetAvgDealValue:-1}]]){
  const r=calculateProposalSensitivity(i,s);assert.equal(r.complete,false);assert.equal(r.revenueDelta,null);
 }
});
test("term scales revenue only; extreme amounts are refused",()=>{
 assert.equal(calculateProposalSensitivity({...inputs,programMonths:24},scenario).revenueDelta,176000);
 assert.equal(calculateProposalSensitivity({...inputs,annualProposals:1e9,avgDealValue:1e12},scenario).complete,false);
});
