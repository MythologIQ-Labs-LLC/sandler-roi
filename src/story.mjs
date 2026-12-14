/* Pure behavioral baselines versus hypothetical operating changes.
 * Never treat a projection as achieved or as evidence of training causation.
 */
import {parseValue,calculateRenewalSensitivity} from "./roi.mjs";

function value(source,key){
  const result=parseValue(source[key],key);
  return result.error?null:result.value;
}
function format(number,unit){
  return number===null||!Number.isFinite(number)?"Needs input":number.toFixed(1)+unit;
}
export function behaviorJourney(inputs,scenario,active){
  const rows=[];
  if(active.wins!==false){
    const baseline=value(inputs,"baselineWinRatePct");
    const uplift=value(scenario,"winPoints"),capture=value(scenario,"winCapturePct");
    const complete=baseline!==null&&uplift!==null&&capture!==null&&baseline+uplift<=100;
    const delta=complete?uplift*capture/100:null;
    rows.push({
      key:"wins",label:"Proposal win rate",current:format(baseline,"%"),
      possible:format(complete?baseline+delta:null,"%"),
      change:complete?"+"+delta.toFixed(1)+" percentage points":"Review win-rate inputs",
      complete
    });
  }
  if(active.ramp!==false){
    const baseline=value(inputs,"rampMonths");
    const saved=value(scenario,"rampMonthsSaved"),capture=value(scenario,"rampCapturePct");
    const complete=baseline!==null&&saved!==null&&capture!==null&&saved<=baseline;
    const delta=complete?saved*capture/100:null;
    rows.push({
      key:"ramp",label:"Seller ramp to productivity",current:format(baseline," months"),
      possible:format(complete?baseline-delta:null," months"),
      change:complete?delta.toFixed(1)+" months faster":"Review ramp assumptions",
      complete
    });
  }
  if(active.pricing!==false){
    const points=value(scenario,"pricePoints"),capture=value(scenario,"priceCapturePct");
    const complete=points!==null&&capture!==null&&value(inputs,"discountedRevenue")!==null&&value(inputs,"priceProfitFlowPct")!==null;
    rows.push({key:"pricing",label:"Price retention",current:"Current discount level not collected",
      possible:complete?(points*capture/100).toFixed(2)+" points of modeled improvement":"Needs input",
      change:complete?"Proposed "+points.toFixed(2)+" points; "+capture.toFixed(1)+"% modeled realization":"Review pricing inputs",complete});
  }
  if(active.accounts!==false){
    const count=value(scenario,"nationalAccounts"),firstYear=value(scenario,"accountFirstYearPct"),capture=value(scenario,"accountCapturePct");
    const complete=count!==null&&firstYear!==null&&capture!==null&&value(inputs,"newAccountsAnnualValue")!==null&&value(inputs,"grossMarginPct")!==null;
    rows.push({key:"accounts",label:"Major accounts",current:"Current account count not collected",
      possible:complete?count+" additional proposed account"+(count===1?"":"s"):"Needs input",
      change:complete?firstYear.toFixed(1)+"% first-year revenue capture; "+capture.toFixed(1)+"% modeled realization":"Review account assumptions",complete});
  }
  const renewal=calculateRenewalSensitivity(inputs,scenario);
  if(renewal.visible){
    rows.push({key:"renewal",label:"Revenue renewal rate",current:format(renewal.baseline,"%"),
      possible:format(renewal.possibleRate,"%"),
      change:renewal.operatingComplete?"+"+renewal.realizedPoints.toFixed(1)+" percentage points (modeled; "+renewal.proposedPoints.toFixed(1)+" proposed)":"Review renewal baseline and improvement",
      complete:renewal.operatingComplete});
  }
  return rows;
}
