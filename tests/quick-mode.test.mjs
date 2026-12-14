import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_INPUTS,SCENARIOS,DEFAULT_ACTIVE,calculate,modelConfiguration,calculateConservativeOutlook} from "../src/roi.mjs";
const small={...DEFAULT_INPUTS,monthlyFee:500,programMonths:12,setupFee:0,annualProposals:100,baselineWinRatePct:20,avgDealValue:10000,grossMarginPct:40,discountedRevenue:"",newAccountsAnnualValue:"",newHires:"",rampMonths:"",annualSellerRevenue:""};
const scenario={...SCENARIOS.expected,winPoints:5,winCapturePct:100};
function quick(i=small,s=scenario,a=DEFAULT_ACTIVE){const c=modelConfiguration("quick",s,a);return calculate(i,c.scenario,c.enabled);}
test("small engagement: only win-rate benefit, no cross-driver deduction",()=>{
 const r=quick();assert.equal(r.complete,true);assert.equal(r.cost,6000);assert.equal(r.benefit,20000);assert.equal(r.net,14000);assert.equal(r.roi,14000/6000*100);assert.equal(r.deduction,0);
 assert.equal(r.parts.pricing.status,"excluded");assert.equal(r.parts.ramp.status,"excluded");
});
test("quick mode is a pure view; comprehensive flags and assumptions are preserved",()=>{
 const s={...scenario,overlapPct:25,renewalPoints:5,targetAvgDealValue:12000};const a={...DEFAULT_ACTIVE,wins:false};
 const c=modelConfiguration("quick",s,a);assert.equal(c.scenario.overlapPct,0);assert.equal(c.scenario.renewalPoints,"");assert.equal(c.enabled.wins,true);assert.equal(s.overlapPct,25);assert.equal(s.renewalPoints,5);assert.equal(a.wins,false);
 const full=modelConfiguration("comprehensive",s,a);assert.equal(full.scenario.overlapPct,25);assert.equal(full.enabled.wins,false);
});
test("unknown or invalid required fields suppress aggregate ROI",()=>{
 for(const i of [{...small,annualProposals:""},{...small,avgDealValue:""},{...small,monthlyFee:""},{...small,baselineWinRatePct:98},{...small,grossMarginPct:101}])assert.equal(quick(i).complete,false);
 assert.equal(quick(small,{...scenario,winPoints:""}).complete,false);
});
test("zero is distinct from unknown, and optional alternatives stay separate",()=>{
 assert.equal(quick({...small,annualProposals:0}).benefit,0);assert.equal(quick({...small,monthlyFee:0}).roi,null);
 const r=quick(small,{...scenario,targetAnnualProposals:80,targetAvgDealValue:12000});assert.equal(r.benefit,20000);assert.equal(r.proposal.complete,true);assert.equal(r.proposal.includesInRoi,false);
});
test("quick conservative horizon uses the same driver boundary",()=>{
 const c=modelConfiguration("quick",scenario,DEFAULT_ACTIVE);
 const r=calculateConservativeOutlook({...small,yearOneInvestment:6000,yearOneBenefitPct:50,yearTwoInvestment:6000,yearTwoBenefitPct:100},c.scenario,c.enabled);
 assert.equal(r.reference,20000);assert.equal(r.cumulative.net,18000);
});
test("comprehensive sample totals unchanged",()=>{
 for(const [k,v] of Object.entries({conservative:58200,expected:199400,upside:452120})){const c=modelConfiguration("comprehensive",SCENARIOS[k],DEFAULT_ACTIVE);assert.equal(calculate(DEFAULT_INPUTS,c.scenario,c.enabled).benefit,v);}
});
