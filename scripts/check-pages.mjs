import {readFile,stat} from "node:fs/promises";
import assert from "node:assert/strict";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const assets=["concepts/index.html","concepts/concepts.css","concepts/concepts.mjs",".nojekyll","index.html","workbench.html","src/marin-entry.css","src/marin-executive.css","src/app.mjs","src/roi.mjs","src/evidence.mjs","src/csv-import.mjs","src/story.mjs","src/customer-copy.mjs","src/customer-files.mjs","src/feedback.mjs","src/feedback-archive.mjs","src/workbench.css","src/intake-contract.mjs","src/intake-bridge.mjs","src/intake-handoff.mjs","tools/index.html","tools/tools.css","survey/index.html","survey/survey.css","survey/survey.mjs"];
for(const name of assets){
  const info=await stat(join(root,name));
  assert.ok(info.isFile(),"Pages asset must exist: "+name);
}
const [html,app]=await Promise.all([
  readFile(join(root,"workbench.html"),"utf8"),
  readFile(join(root,"src/app.mjs"),"utf8")
]);
assert.match(html,/<script\s+type="module"\s+src="\.\/src\/app\.mjs"/,
  "HTML must load the project-relative app module");
assert.match(html,/<link\s+rel="stylesheet"\s+href="\.\/src\/workbench\.css"/,
  "HTML must load project-relative styles");
assert.match(html,/<meta\s+http-equiv="Content-Security-Policy"/,
  "Static Pages must declare its browser-side CSP");
assert.match(app,/from "\.\/roi\.mjs"/,"Missing relative ROI engine import");
assert.match(app,/from "\.\/evidence\.mjs"/,"Missing relative evidence import");
assert.match(app,/from "\.\/csv-import\.mjs"/,"Missing relative CSV import module");
assert.match(app,/from "\.\/story\.mjs"/,"Missing relative story module");
assert.match(app,/from "\.\/customer-copy\.mjs"/,"Missing relative customer copy module");
for(const asset of ["src/app.mjs","src/workbench.css"]){
  assert.ok(!html.includes('src="/'+asset+'"')&&!html.includes('href="/'+asset+'"'),
    "Absolute root URL would break Pages subpath: "+asset);
}
const entry=await readFile(join(root,"index.html"),"utf8");
assert.match(entry,/href="\.\/tools\/"/);assert.match(entry,/href="\.\/workbench\.html\?start=manual"/);
assert.doesNotMatch(entry,/<(?:form|input|script)\b/i,"Arrival is not a credential collector");
assert.doesNotMatch(html,/go\.nextlevel\.sandler\.com|<img[^>]+alt="Sandler"/i,"Remove remote legacy branding");
console.log("GitHub Pages static preflight: PASS (assets, relative imports, CSP, no-Jekyll)");

// The public exhibit is intentionally independent of financial model assumptions.
const exhibit=entry.match(/<section class="exhibit"[\s\S]*?<\/section>/)?.[0]??"";
assert.match(exhibit,/Potential growth/);
assert.match(exhibit,/Illustrative only/);
assert.match(exhibit,/class="growth-trend"/);
assert.match(exhibit,/Today/);
assert.match(exhibit,/Future potential/);
assert.match(exhibit,/not a forecast or guarantee of results/);
assert.doesNotMatch(entry,/\$\s*\d|\b(?:79,200|199,400|452,120|58,200)\b/,"Public landing must not disclose sample financial values");
assert.doesNotMatch(exhibit,/\b(?:conservative|expected scenario|upside|investment|incremental contribution)\b/i,"Public chart must not reveal financial model details");
assert.doesNotMatch(exhibit,/<(?:script|a|foreignObject)\b/i,"Growth visual must remain inert");
console.log("Marin welcome exhibit: qualitative growth and financial disclosure boundary verified");

// Shared visual system must ship on all customer-facing documents.
for(const [path,href] of [["index.html","./src/marin-executive.css"],["workbench.html","./src/marin-executive.css"],["tools/index.html","../src/marin-executive.css"],["survey/index.html","../src/marin-executive.css"]]){
 const content=await readFile(join(root,path),"utf8");assert.ok(content.includes('href="'+href+'"'),"Missing executive stylesheet: "+path);
}
console.log("Executive visual system: all four customer-facing documents linked");
