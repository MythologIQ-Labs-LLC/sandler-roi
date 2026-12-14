import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {summarizeEffort} from "../scripts/effort-report.mjs";

const source=JSON.parse(await readFile(
  new URL("../docs/engagement/effort-ledger.json",import.meta.url),"utf8"));

test("effort ledger is valid and has a computed total rather than hand-maintained sums",()=>{
  const summary=summarizeEffort(source);
  assert.equal(summary.entryCount,source.entries.length);
  assert.equal(summary.totalTrackedHours,Math.round(source.entries.reduce((total,row)=>total+row.hours,0)*100)/100);
  assert.equal(summary.provisionalHours,summary.totalTrackedHours);
  assert.equal(summary.ownerConfirmedHours,0);
  assert.equal(summary.invoiceableHours,null);
});

test("effort ledger rejects duplicates and invented precision",()=>{
  const dup={...source,entries:[...source.entries,source.entries[0]]};
  assert.throws(()=>summarizeEffort(dup),/duplicate/);
  const bad={...source,entries:[{...source.entries[0],hours:Infinity}]};
  assert.throws(()=>summarizeEffort(bad),/finite/);
});

test("effort CLI produces a portable machine-readable report",()=>{
  const run=spawnSync(process.execPath,["scripts/effort-report.mjs","--json"],{
    cwd:new URL("..",import.meta.url),encoding:"utf8"
  });
  assert.equal(run.status,0,run.stderr);
  const output=JSON.parse(run.stdout);
  assert.equal(output.totalTrackedHours,summarizeEffort(source).totalTrackedHours);
  assert.equal(output.invoiceableHours,null);
});

test("unmeasured work is visible but never counted as zero or invented hours",()=>{
 const result=summarizeEffort(source);
 assert.equal(result.unmeasuredCount,source.unmeasured.length);
 assert.equal(result.unmeasuredWork.length,source.unmeasured.length);
 assert.equal(result.totalTrackedHours,summarizeEffort({...source,unmeasured:[]}).totalTrackedHours);
 assert.throws(()=>summarizeEffort({...source,unmeasured:[{...source.unmeasured[0],hours:0}]}),/unmeasured/);
 assert.throws(()=>summarizeEffort({...source,unmeasured:[{...source.unmeasured[0],id:source.entries[0].id}]}),/duplicate/);
});
